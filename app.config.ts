import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json'u genişletir. Google ile giriş eklentisi, iOS URL şeması istemci
 * kimliğinden türetildiği için yalnızca EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
 * tanımlıysa eklenir (tanımsızken prebuild hata vermesin diye).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (iosClientId) {
    const id = iosClientId.replace(/\.apps\.googleusercontent\.com$/, '');
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: `com.googleusercontent.apps.${id}` }]);
  }
  return { ...config, name: config.name ?? 'ROVIA', slug: config.slug ?? 'rovia', plugins };
};
