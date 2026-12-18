import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { ActivityIndicator } from 'react-native';
import { Screen, colors } from '../../components/ui';

WebBrowser.maybeCompleteAuthSession();

/**
 * `rovia://oauth/chatgpt` yönlendirmesi uygulamayı açtığında (özellikle Android)
 * Expo Router bu adresi bir ekran olarak açar. Kod, giriş ekranındaki
 * `useAuthRequest` tarafından işlenir; burada yalnızca geri dönülür.
 */
export default function ChatGPTRedirect() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
  }, []);
  return (
    <Screen style={{ justifyContent: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </Screen>
  );
}
