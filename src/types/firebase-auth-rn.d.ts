import type { Persistence, ReactNativeAsyncStorage } from '@firebase/auth';

// `@firebase/auth` tür tanımlarının üstteki "types" alanı tarayıcı API'sini
// gösterir; çalışma anında Metro "react-native" koşulunu seçer ve bu fonksiyon
// oradan gelir. Türünü burada ekliyoruz.
declare module '@firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
