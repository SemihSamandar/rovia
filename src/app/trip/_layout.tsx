import { Stack } from 'expo-router';
import { colors } from '../../components/ui';

// Akış her zaman ilk adımdan (tarihler) başlar.
export const unstable_settings = { anchor: 'dates' };

/** Seyahat tercihleri: her soru kendi ekranında, adım adım. */
export default function TripLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        // Ekranın ortasından sağa kaydırınca önceki adıma dönülür.
        fullScreenGestureEnabled: true,
      }}
    >
      <Stack.Screen name="dates" />
      <Stack.Screen name="districts" />
      <Stack.Screen name="interests" />
      <Stack.Screen name="area" />
    </Stack>
  );
}
