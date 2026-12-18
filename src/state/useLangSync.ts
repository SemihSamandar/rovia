import { useEffect, useRef, useState } from 'react';
import { loadUserLang } from '../lib/userPrefs';
import { useApp } from './AppState';

/**
 * Giriş/çıkışa göre dil durumunu hazırlar:
 * - Yeni girişte hesapta (Firestore) kayıtlı dil varsa, dil listesinde o
 *   önceden seçili gelir. Liste yine gösterilir; onay kullanıcıdadır.
 * - Çıkışta dil onayı sıfırlanır; sonraki girişte liste yine açılır.
 * Firestore'a ulaşılamazsa akışı bekletmez; cihazdaki dille devam eder.
 *
 * Hazırlık bitene kadar false döner (o arada açılış ekranı gösterilir).
 */
export function useLangSync(uid: string | null, appReady: boolean): boolean {
  const { langConfirmedFor, setLang, resetLangConfirm } = useApp();
  const [syncedUid, setSyncedUid] = useState<string | null>(null);
  // Etkiler yalnız kullanıcı değişince çalışsın; güncel değerleri ref'ten oku.
  const latest = useRef({ langConfirmedFor, setLang, resetLangConfirm });
  useEffect(() => {
    latest.current = { langConfirmedFor, setLang, resetLangConfirm };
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
    if (latest.current.langConfirmedFor === uid) {
      setSyncedUid(uid);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const remote = await loadUserLang(uid);
        if (!cancelled && remote) latest.current.setLang(remote);
      } catch (e) {
        console.warn('Hesaptaki dil okunamadı:', e);
      }
      if (!cancelled) setSyncedUid(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, appReady]);

  return !uid || syncedUid === uid;
}
