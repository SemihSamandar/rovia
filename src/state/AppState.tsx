import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getLocales } from 'expo-localization';
import { LANG_CODES } from '../i18n/langs';
import { STRINGS } from '../i18n/strings';
import type { MapLight } from '../lib/compass';
import type { DayPlan, Lang, Profile } from '../lib/types';

const KEY = 'rovia/state/v1';

interface Persisted {
  profile: Profile;
  plan: DayPlan[];
  /**
   * Dili kullanıcı bu telefonda kendisi mi seçti? Seçmediyse telefonun dili geçerlidir ve
   * girişte hesapta kayıtlı dil varsa ona geçilir (bkz. useLangSync).
   */
  langPicked: boolean;
  /** Kart haritasının ışığı: saate göre, gündüz ya da gece. */
  mapLight: MapLight;
}

/** Telefonun dillerinden uygulamada olan ilki; hiçbiri yoksa İngilizce. */
function phoneLang(): Lang {
  for (const { languageCode } of getLocales()) {
    const hit = LANG_CODES.find((l) => l === languageCode);
    if (hit) return hit;
  }
  return 'en';
}

const defaultProfile: Profile = {
  lang: phoneLang(),
  arrival: new Date().toISOString().slice(0, 10),
  days: 1,
  stayArea: 'sultanahmet',
  interests: ['history', 'food'],
};

interface Ctx extends Persisted {
  ready: boolean;
  t: (typeof STRINGS)[Lang];
  /** Hesaptan gelen dil: kullanıcının bu telefondaki seçimi sayılmaz. */
  setLang: (l: Lang) => void;
  /** Kullanıcının kendi seçtiği dil. */
  pickLang: (l: Lang) => void;
  setProfile: (p: Profile) => void;
  setPlan: (p: DayPlan[]) => void;
  setMapLight: (l: MapLight) => void;
  /** Bütün günler onaylanır; bundan sonra ana ekran Bugün olur. */
  approvePlan: () => void;
}

const AppContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Persisted>({
    profile: defaultProfile,
    plan: [],
    langPicked: false,
    mapLight: 'auto',
  });

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        // langConfirmedFor: önceki sürümde dil ekranında onaylayan kullanıcı.
        const saved = JSON.parse(raw) as Partial<Persisted> & { langConfirmedFor?: string | null };
        const oldPick = saved.langPicked === undefined;
        setState((s) => ({
          profile: {
            ...s.profile,
            ...saved.profile,
            // Eski sürüm dili sormadan Türkçe başlatıyordu: onaylanmadıysa telefonun dili geçerli.
            ...(oldPick && !saved.langConfirmedFor && { lang: s.profile.lang }),
          },
          plan: saved.plan ?? [],
          langPicked: saved.langPicked ?? !!saved.langConfirmedFor,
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
      pickLang: (lang) => setState((s) => ({ ...s, langPicked: true, profile: { ...s.profile, lang } })),
      setProfile: (profile) => setState((s) => ({ ...s, profile })),
      setPlan: (plan) => setState((s) => ({ ...s, plan })),
      setMapLight: (mapLight) => setState((s) => ({ ...s, mapLight })),
      approvePlan: () => setState((s) => ({ ...s, plan: s.plan.map((d) => ({ ...d, approved: true })) })),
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
