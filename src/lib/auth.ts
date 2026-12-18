import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithCredential,
  signOut as firebaseSignOut,
  updateProfile,
  type AuthCredential,
  type User,
} from '@firebase/auth';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import { CHATGPT_FIREBASE_PROVIDER, auth } from './firebase';

export type AuthProvider = 'apple' | 'google' | 'chatgpt';

export interface Session {
  provider: AuthProvider | null;
  /** Firebase kullanıcı kimliği. */
  uid: string;
  name: string | null;
  email: string | null;
}

/** Kullanıcı giriş penceresini kapattı: hata gösterilmez. */
export class AuthCancelled extends Error {}
/** Firebase ya da sağlayıcının istemci kimliği ortam değişkenlerinde yok. */
export class AuthNotConfigured extends Error {}

const PROVIDER_IDS: Record<string, AuthProvider> = {
  'apple.com': 'apple',
  'google.com': 'google',
  [CHATGPT_FIREBASE_PROVIDER]: 'chatgpt',
};

export function toSession(user: User): Session {
  const providerId = user.providerData[0]?.providerId;
  return {
    provider: (providerId && PROVIDER_IDS[providerId]) || null,
    uid: user.uid,
    name: user.displayName,
    email: user.email,
  };
}

function requireAuth() {
  if (!auth) throw new AuthNotConfigured();
  return auth;
}

async function firebaseSignIn(credential: AuthCredential): Promise<User> {
  const { user } = await signInWithCredential(requireAuth(), credential);
  return user;
}

export async function signOut(): Promise<void> {
  if (auth?.currentUser?.providerData.some((p) => p.providerId === 'google.com')) {
    await GoogleSignin.signOut().catch(() => undefined);
  }
  if (auth) await firebaseSignOut(auth);
}

// ── Apple ────────────────────────────────────────────────────────────────

export const isAppleAvailable = () => AppleAuthentication.isAvailableAsync();

export async function signInWithApple(): Promise<void> {
  requireAuth();
  // Firebase ham nonce'u, Apple ise onun SHA-256 (hex) özetini ister.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let c: AppleAuthentication.AppleAuthenticationCredential;
  try {
    c = await AppleAuthentication.signInAsync({
      nonce: hashedNonce,
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
  } catch (e) {
    if (isErrorWithCode(e) && e.code === 'ERR_REQUEST_CANCELED') throw new AuthCancelled();
    throw e;
  }
  if (!c.identityToken) throw new Error('Apple identity token missing');
  const user = await firebaseSignIn(
    new OAuthProvider('apple.com').credential({ idToken: c.identityToken, rawNonce }),
  );
  // Apple adı yalnızca ilk girişte verir; Firebase profiline yaz.
  const name = c.fullName ? AppleAuthentication.formatFullName(c.fullName) : '';
  if (name && !user.displayName) await updateProfile(user, { displayName: name });
}

// ── Google ───────────────────────────────────────────────────────────────

// Firebase'in Google sağlayıcısını açınca oluşturduğu "Web client" kimliği.
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
let googleConfigured = false;

export async function signInWithGoogle(): Promise<void> {
  requireAuth();
  if (!GOOGLE_WEB_CLIENT_ID) throw new AuthNotConfigured();
  if (!googleConfigured) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
    googleConfigured = true;
  }
  let idToken: string | null;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) throw new AuthCancelled();
    idToken = res.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) throw new AuthCancelled();
    throw e;
  }
  if (!idToken) throw new Error('Google ID token missing');
  await firebaseSignIn(GoogleAuthProvider.credential(idToken));
}

// ── ChatGPT (OpenAI hesabı, OIDC + PKCE → Firebase OIDC sağlayıcısı) ─────

export const CHATGPT_ISSUER = 'https://auth.openai.com';
export const CHATGPT_CLIENT_ID = process.env.EXPO_PUBLIC_CHATGPT_CLIENT_ID ?? '';
export const CHATGPT_SCOPES = ['openid', 'profile', 'email'];
export const chatGPTRedirectUri = () => AuthSession.makeRedirectUri({ scheme: 'rovia', path: 'oauth/chatgpt' });

/** `useAuthRequest` yanıtındaki yetki kodunu kimlik belirtecine çevirip Firebase'e giriş yapar. */
export async function completeChatGPTSignIn(
  request: AuthSession.AuthRequest,
  code: string,
  discovery: AuthSession.DiscoveryDocument,
): Promise<void> {
  requireAuth();
  const tokens = await AuthSession.exchangeCodeAsync(
    {
      clientId: CHATGPT_CLIENT_ID,
      code,
      redirectUri: request.redirectUri,
      extraParams: request.codeVerifier ? { code_verifier: request.codeVerifier } : undefined,
    },
    discovery,
  );
  if (!tokens.idToken) throw new Error('ChatGPT ID token missing');
  await firebaseSignIn(new OAuthProvider(CHATGPT_FIREBASE_PROVIDER).credential({ idToken: tokens.idToken }));
}
