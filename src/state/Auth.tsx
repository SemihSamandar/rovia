import { onAuthStateChanged } from '@firebase/auth';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { signOut, toSession, type Session } from '../lib/auth';
import { auth } from '../lib/firebase';

interface AuthCtx {
  ready: boolean;
  session: Session | null;
  /** Profil güncellemesinden (ör. Apple adı) sonra oturumu yeniden okur. */
  refresh: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

/** Oturumun tek kaynağı Firebase: kalıcılık AsyncStorage üzerinden Firebase'de. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!auth);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => {
      setSession(user ? toSession(user) : null);
      setReady(true);
    });
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      ready,
      session,
      refresh: () => setSession(auth?.currentUser ? toSession(auth.currentUser) : null),
      signOut,
    }),
    [ready, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
