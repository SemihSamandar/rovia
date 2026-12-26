import { useEffect, useRef } from 'react';
import { loadUserLang, saveUserLang } from '../lib/userPrefs';
import { useApp } from './AppState';

/**
 * Girişte dili hesapla eşitler. Kullanıcı bu telefonda kendisi dil seçtiyse o seçim hesaba
 * yazılır; seçmediyse hesapta (Firestore) kayıtlı dile geçilir. Akışı bekletmez; Firestore'a
 * ulaşılamazsa telefondaki dille devam edilir.
 */
export function useLangSync(uid: string | null, appReady: boolean): void {
  const { langPicked, profile, setLang } = useApp();
  // Etki yalnız kullanıcı değişince çalışsın; güncel değerleri ref'ten oku.
  const latest = useRef({ langPicked, lang: profile.lang, setLang });
  useEffect(() => {
    latest.current = { langPicked, lang: profile.lang, setLang };
  });

  useEffect(() => {
    if (!uid || !appReady) return;
    let cancelled = false;
    (async () => {
      try {
        if (latest.current.langPicked) {
          await saveUserLang(uid, latest.current.lang);
          return;
        }
        const remote = await loadUserLang(uid);
        // Sorgu sürerken kullanıcı kendisi dil seçtiyse onun seçimi geçerli.
        if (!cancelled && remote && !latest.current.langPicked) latest.current.setLang(remote);
      } catch (e) {
        console.warn('Hesaptaki dil eşitlenemedi:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, appReady]);
}
