import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STRINGS } from '../i18n/strings';
import type { MapLight, MapStyle } from '../lib/compass';
import type { DayPlan, Lang, Profile } from '../lib/types';

const KEY = 'rovia/state/v1';

interface Persisted {
  profile: Profile;
  plan: DayPlan[];
  /**
   * Dili hangi girişte onayladı (Firebase uid). Her yeni girişten sonra dil
   * listesi bir kez gösterilir; çıkışta sıfırlanır, uygulama yeniden
   * açıldığında aynı oturum için tekrar sorulmaz.
   */
  langConfirmedFor: string | null;
  /** Pusula kartında çizilecek harita (harita seçim ekranı). */
  mapStyle: MapStyle;
  /** Kart haritasının ışığı: saate göre, gündüz ya da gece. */
  mapLight: MapLight;
}

const defaultProfile: Profile = {
  lang: 'tr',
  arrival: new Date().toISOString().slice(0, 10),
  days: 1,
  stayArea: 'sultanahmet',
  interests: ['history', 'food'],
};

interface Ctx extends Persisted {
  ready: boolean;
  t: (typeof STRINGS)[Lang];
  /** Yalnızca arayüz dilini değiştirir (ör. tanıtım ekranındaki TR/EN). */
  setLang: (l: Lang) => void;
  /** Dil ekranındaki onay: dil kaydedilir, bu oturumda bir daha sorulmaz. */
  confirmLang: (l: Lang, uid: string) => void;
  /** Çıkışta çağrılır: bir sonraki girişte dil listesi yine gösterilir. */
  resetLangConfirm: () => void;
  setProfile: (p: Profile) => void;
  setPlan: (p: DayPlan[]) => void;
  setMapStyle: (m: MapStyle) => void;
  setMapLight: (l: MapLight) => void;
  approveDay: (day: number) => void;
}

const AppContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Persisted>({
    profile: defaultProfile,
    plan: [],
    langConfirmedFor: null,
    mapStyle: 'normal',
    mapLight: 'auto',
  });

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Persisted>;
        setState((s) => ({
          profile: { ...s.profile, ...saved.profile },
          plan: saved.plan ?? [],
          langConfirmedFor: saved.langConfirmedFor ?? null,
          mapStyle: saved.mapStyle === 'solen' ? 'solen' : 'normal',
          mapLight: saved.mapLight === 'day' || saved.mapLight === 'night' ? saved.mapLight : 'auto',
        }));
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state, ready]);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      ready,
      t: STRINGS[state.profile.lang],
      setLang: (lang) => setState((s) => ({ ...s, profile: { ...s.profile, lang } })),
      confirmLang: (lang, uid) => setState((s) => ({ ...s, langConfirmedFor: uid, profile: { ...s.profile, lang } })),
      resetLangConfirm: () => setState((s) => ({ ...s, langConfirmedFor: null })),
      setProfile: (profile) => setState((s) => ({ ...s, profile })),
      setPlan: (plan) => setState((s) => ({ ...s, plan })),
      setMapStyle: (mapStyle) => setState((s) => ({ ...s, mapStyle })),
      setMapLight: (mapLight) => setState((s) => ({ ...s, mapLight })),
      approveDay: (day) =>
        setState((s) => ({ ...s, plan: s.plan.map((d) => (d.day === day ? { ...d, approved: true } : d)) })),
    }),
    [state, ready],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppStateProvider');
  return ctx;
}
