import { Anton_400Regular, useFonts } from '@expo-google-fonts/anton';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/ui';
import { AppStateProvider, useApp } from '../state/AppState';
import { AuthProvider, useAuth } from '../state/Auth';
import { useLangSync } from '../state/useLangSync';

// Girişli kullanıcının yığınının en altında dil listesi dursun: takvimden sağa
// kaydırınca dile dönülür. Belirtilmezse Expo Router alfabetik ilkini (plan) seçer.
export const unstable_settings = { anchor: 'language' };

export default function RootLayout() {
  return (
    <AppStateProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootStack />
      </AuthProvider>
    </AppStateProvider>
  );
}

/**
 * Akış: tanıtım + giriş → dil listesi → tarihler (takvim) → ilgi alanları → rota.
 * Her aşamanın ekranları bir `Stack.Protected` içinde; koşul değişince
 * ilk erişilebilir ekrana otomatik geçilir.
 */
function RootStack() {
  const { ready, langConfirmedFor } = useApp();
  const { ready: authReady, session } = useAuth();
  const uid = session?.uid ?? null;
  // Hesaptaki dili arka planda getirir; ekranları bekletmez.
  useLangSync(authReady ? uid : null, ready && authReady);
  // Başlık yazı tipi; yüklenemezse sistem yazı tipiyle devam edilir.
  const [fontsLoaded, fontError] = useFonts({ Anton_400Regular });
  if (!ready || !authReady || (!fontsLoaded && !fontError)) return null;
  // Her girişten sonra önce dil listesi; onaylanınca seyahat adımları.
  const langConfirmed = !!uid && langConfirmedFor === uid;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        // Geri dönmek için ekranın herhangi bir yerinden sağa kaydırmak yeter (yalnız kenardan değil).
        fullScreenGestureEnabled: true,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      {/* Girişsiz kullanıcı onboarding'i görür; giriş yöntemleri onun üzerinde. */}
      <Stack.Protected guard={!session}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Girişten sonra dil listesi. Onaydan sonra da yığında kalır; takvim
          onun üstüne açılır, sağa kaydırınca listeye dönülür. */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="language" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={langConfirmed}>
        <Stack.Screen name="trip" options={{ headerShown: false }} />
        <Stack.Screen name="plan" options={{ title: '' }} />
        <Stack.Screen name="walk" options={{ title: '' }} />
        <Stack.Screen name="sofra" options={{ title: '', presentation: 'modal' }} />
        <Stack.Screen name="map-style" options={{ title: '', presentation: 'modal' }} />
      </Stack.Protected>

      <Stack.Screen name="oauth/chatgpt" options={{ headerShown: false, animation: 'none' }} />
    </Stack>
  );
}
