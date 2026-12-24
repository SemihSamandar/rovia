import { useEffect, useRef } from 'react';
import { loadUserLang } from '../lib/userPrefs';
import { useApp } from './AppState';

/**
 * Giriş/çıkışa göre dil durumunu hazırlar:
 * - Yeni girişte hesapta (Firestore) kayıtlı dil varsa, dil listesinde o
 *   önceden seçili gelir. Liste yine gösterilir; onay kullanıcıdadır.
 * - Çıkışta dil onayı sıfırlanır; sonraki girişte liste yine açılır.
 * Akışı hiç bekletmez: dil listesi hemen açılır, kayıtlı dil gelince seçili
 * olur. Kullanıcı o arada kendisi bir dil seçtiyse dokunulmaz.
 * Firestore'a ulaşılamazsa cihazdaki dille devam edilir.
 */
export function useLangSync(uid: string | null, appReady: boolean): void {
  const { langConfirmedFor, profile, setLang, resetLangConfirm } = useApp();
  // Etkiler yalnız kullanıcı değişince çalışsın; güncel değerleri ref'ten oku.
  const latest = useRef({ langConfirmedFor, lang: profile.lang, setLang, resetLangConfirm });
  useEffect(() => {
    latest.current = { langConfirmedFor, lang: profile.lang, setLang, resetLangConfirm };
  });

  // Çıkış yapıldıysa (ya da başka hesap girdiyse) önceki onay geçersiz.
  useEffect(() => {
    if (!appReady) return;
    const confirmed = latest.current.langConfirmedFor;
    if (confirmed && confirmed !== uid) latest.current.resetLangConfirm();
  }, [uid, appReady]);

  useEffect(() => {
    if (!uid || !appReady) return;
    // Bu oturumda dil zaten onaylandıysa (uygulama yeniden açıldı) sorgu gerekmez.
    if (latest.current.langConfirmedFor === uid) return;
    const langAtStart = latest.current.lang;
    let cancelled = false;
    (async () => {
      try {
        const remote = await loadUserLang(uid);
        const cur = latest.current;
        // Sorgu sürerken kullanıcı dil seçtiyse ya da onayladıysa onun seçimi geçerli.
        if (cancelled || !remote || cur.langConfirmedFor === uid || cur.lang !== langAtStart) return;
        cur.setLang(remote);
      } catch (e) {
        console.warn('Hesaptaki dil okunamadı:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, appReady]);
}
