import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STRINGS } from '../i18n/strings';
import type { DayPlan, Lang, Profile } from '../lib/types';

const KEY = 'rovia/state/v1';

interface Persisted {
  profile: Profile;
  plan: DayPlan[];
}

const defaultProfile: Profile = {
  lang: 'tr',
  arrival: new Date().toISOString().slice(0, 10),
  days: 1,
  stayArea: 'Sultanahmet',
  interests: ['history', 'food'],
};

interface Ctx extends Persisted {
  ready: boolean;
  t: (typeof STRINGS)[Lang];
  setLang: (l: Lang) => void;
  setProfile: (p: Profile) => void;
  setPlan: (p: DayPlan[]) => void;
  approveDay: (day: number) => void;
}

const AppContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Persisted>({ profile: defaultProfile, plan: [] });

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setState(JSON.parse(raw) as Persisted))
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
      setProfile: (profile) => setState((s) => ({ ...s, profile })),
      setPlan: (plan) => setState((s) => ({ ...s, plan })),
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
