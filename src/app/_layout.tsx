import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/ui';
import { AppStateProvider } from '../state/AppState';

export default function RootLayout() {
  return (
    <AppStateProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.ink,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ title: '' }} />
        <Stack.Screen name="plan" options={{ title: '' }} />
        <Stack.Screen name="walk" options={{ title: '' }} />
        <Stack.Screen name="sofra" options={{ title: '', presentation: 'modal' }} />
      </Stack>
    </AppStateProvider>
  );
}
