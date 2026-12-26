import { useAuthRequest, useAutoDiscovery } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Image, Platform, StyleSheet, Text, View } from 'react-native';
import {
  AuthCancelled,
  AuthNotConfigured,
  CHATGPT_CLIENT_ID,
  CHATGPT_ISSUER,
  CHATGPT_SCOPES,
  chatGPTRedirectUri,
  completeChatGPTSignIn,
  isAppleAvailable,
  signInWithApple,
  signInWithGoogle,
  type AuthProvider,
} from '../lib/auth';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/Auth';
import { Button } from './ui';

WebBrowser.maybeCompleteAuthSession();

// Google'ın resmi çok renkli "G" logosu (marka yönergelerindeki SVG'den üretildi).
const GOOGLE_G = require('../../assets/google-g.png');

/** Giriş yöntemleri: Apple (yalnız iOS), Google ve ChatGPT. */
export function SignInButtons() {
  const { t } = useApp();
  const { refresh, devSignIn } = useAuth();
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [apple, setApple] = useState(false);

  const discovery = useAutoDiscovery(CHATGPT_ISSUER);
  const [request, response, promptAsync] = useAuthRequest(
    { clientId: CHATGPT_CLIENT_ID, scopes: CHATGPT_SCOPES, redirectUri: chatGPTRedirectUri() },
    discovery,
  );

  useEffect(() => {
    isAppleAvailable().then(setApple).catch(() => setApple(false));
  }, []);

  const fail = (e: unknown) => {
    if (e instanceof AuthCancelled) return;
    const msg = e instanceof AuthNotConfigured ? t.notConfigured : e instanceof Error ? e.message : String(e);
    Alert.alert(t.signInFailed, msg);
  };

  const run = async (provider: AuthProvider, fn: () => Promise<void>) => {
    setBusy(provider);
    try {
      await fn();
      refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  // ChatGPT: tarayıcıdan dönen yetki kodunu işle.
  useEffect(() => {
    if (!response || !request || !discovery) return;
    if (response.type === 'success') {
      run('chatgpt', () => completeChatGPTSignIn(request, response.params.code, discovery));
    } else {
      if (response.type === 'error') fail(response.error ?? new Error(response.params.error));
      setBusy(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  const chatGPT = async () => {
    if (!CHATGPT_CLIENT_ID) return fail(new AuthNotConfigured());
    setBusy('chatgpt');
    try {
      const res = await promptAsync();
      if (res.type !== 'success') setBusy(null);
    } catch (e) {
      setBusy(null);
      fail(e);
    }
  };

  return (
    <View style={styles.buttons}>
      {Platform.OS === 'ios' && apple && (
        // Native Apple düğmesinin yazı tipi değiştirilemiyor; Google ile aynı
        // görünsün diye kendi düğmemiz (HIG: Apple logosu + "Apple ile devam et").
        <Button
          variant="dark"
          label={t.withApple}
          icon={<Text style={styles.appleLogo}>{'\uF8FF'}</Text>}
          loading={busy === 'apple'}
          disabled={!!busy}
          onPress={() => run('apple', signInWithApple)}
        />
      )}

      <Button
        variant="light"
        label={t.withGoogle}
        icon={<Image source={GOOGLE_G} style={styles.googleG} accessibilityIgnoresInvertColors />}
        loading={busy === 'google'}
        disabled={!!busy}
        onPress={() => run('google', signInWithGoogle)}
      />

      {/* OpenAI istemci kimliği (.env.local) gelene kadar ChatGPT girişi gizli. */}
      {!!CHATGPT_CLIENT_ID && (
        <Button
          variant="dark"
          label={t.withChatGPT}
          icon={<ChatGPTMark />}
          loading={busy === 'chatgpt'}
          disabled={!!busy || !request}
          onPress={chatGPT}
        />
      )}

      {/* Yalnız geliştirme derlemesinde, Firebase anahtarları yokken görünür. */}
      {devSignIn && <Button variant="light" label="Test girişi" disabled={!!busy} onPress={devSignIn} />}
    </View>
  );
}

/** Sade, marka dışı bir işaret: OpenAI logosu yerine nötr bir düğüm simgesi. */
function ChatGPTMark() {
  return (
    <View style={styles.gptMark}>
      <View style={styles.gptDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  appleLogo: { fontSize: 22, color: '#fff', marginTop: -3 },
  googleG: { width: 20, height: 20 },
  gptMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gptDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
});
