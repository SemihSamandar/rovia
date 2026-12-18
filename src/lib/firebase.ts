import AsyncStorage from '@react-native-async-storage/async-storage';
// `firebase/auth` dışa aktarımında "react-native" koşulu yok; Metro onu tarayıcı
// derlemesine çözer ve getReactNativePersistence gelmez. Bu yüzden auth her yerde
// doğrudan `@firebase/auth`tan alınır (tek modül örneği kalsın diye).
import { getAuth, getReactNativePersistence, initializeAuth, type Auth } from '@firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from '@firebase/firestore';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = !!(config.apiKey && config.projectId && config.appId);

const app: FirebaseApp | null = firebaseConfigured ? (getApps()[0] ?? initializeApp(config)) : null;

// Hızlı yenilemede modül yeniden çalışır; ikinci initialize* hata verir, mevcut örneği al.
function once<T>(init: () => T, existing: () => T): T {
  try {
    return init();
  } catch {
    return existing();
  }
}

/** Firebase yapılandırılmadıysa null: uygulama açılır ama giriş yapılamaz. */
export const auth: Auth | null = app
  ? once(
      () => initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }),
      () => getAuth(app),
    )
  : null;

/**
 * Kullanıcı tercihleri (ör. dil) için Firestore. React Native'de akış
 * bağlantısı sorun çıkarabildiği için uzun yoklamaya (long polling) zorlanır.
 */
export const db: Firestore | null = app
  ? once(
      () => initializeFirestore(app, { experimentalForceLongPolling: true }),
      () => getFirestore(app),
    )
  : null;

/** Firebase konsolunda ChatGPT için tanımlanan OIDC sağlayıcısının kimliği. */
export const CHATGPT_FIREBASE_PROVIDER = process.env.EXPO_PUBLIC_FIREBASE_CHATGPT_PROVIDER_ID ?? 'oidc.chatgpt';
