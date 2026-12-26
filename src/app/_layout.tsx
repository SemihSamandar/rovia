import { Literata_600SemiBold, useFonts } from '@expo-google-fonts/literata';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/ui';
import { AppStateProvider, useApp } from '../state/AppState';
import { AuthProvider, useAuth } from '../state/Auth';
import { DeviceProvider } from '../state/Device';
import { useLangSync } from '../state/useLangSync';

export default function RootLayout() {
  return (
    <AppStateProvider>
      <AuthProvider>
        <DeviceProvider>
          <StatusBar style="dark" />
          <RootStack />
        </DeviceProvider>
      </AuthProvider>
    </AppStateProvider>
  );
}

/**
 * Akış: giriş → seyahat adımları (tarih, ilgi, konaklama) → rota → Damla'yı bağla → Bugün →
 * yürüyüş. Girişe bağlı ekranlar `Stack.Protected` içinde; koşul değişince ilk erişilebilir
 * ekrana kendiliğinden geçilir.
 */
function RootStack() {
  const { ready } = useApp();
  const { ready: authReady, session } = useAuth();
  // Dili hesapla arka planda eşitler; ekranları bekletmez.
  useLangSync(authReady ? (session?.uid ?? null) : null, ready && authReady);
  // Başlık yazı tipi; yüklenemezse sistem yazı tipiyle devam edilir.
  const [fontsLoaded, fontError] = useFonts({ Literata_600SemiBold });
  if (!ready || !authReady || (!fontsLoaded && !fontError)) return null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // Geri dönmek için ekranın herhangi bir yerinden sağa kaydırmak yeter (yalnız kenardan değil).
        fullScreenGestureEnabled: true,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      {/* Hep erişilebilir: girişsizken açılış, girişliyken Bugün'e ya da tarihlere yönlendirme. */}
      <Stack.Screen name="index" options={{ animation: 'none' }} />

      <Stack.Protected guard={!!session}>
        <Stack.Screen name="trip" />
        <Stack.Screen name="plan" />
        <Stack.Screen name="today" />
        <Stack.Screen name="device/connect" />
        <Stack.Screen name="device/index" />
        {/* Tam ekran harita: kaydırmak haritayı oynatır, ekranı kapatmaz. */}
        <Stack.Screen name="walk" options={{ gestureEnabled: false }} />
        <Stack.Screen name="sofra" options={{ presentation: 'modal' }} />
        <Stack.Screen name="map-style" options={{ presentation: 'modal' }} />
      </Stack.Protected>

      <Stack.Screen name="oauth/chatgpt" options={{ animation: 'none' }} />
    </Stack>
  );
}
