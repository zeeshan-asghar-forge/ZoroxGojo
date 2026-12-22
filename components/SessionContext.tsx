'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { PersonId } from '@/lib/types';

interface SessionContextValue {
  personId: PersonId | null;
  /** Set the session locally after a successful PIN login. */
  setPersonId: (id: PersonId | null) => void;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  children,
  initialPersonId = null,
}: {
  children: React.ReactNode;
  initialPersonId?: PersonId | null;
}) {
  const [personId, setPersonId] = useState<PersonId | null>(initialPersonId);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { personId: PersonId | null };
      setPersonId(data.personId);
    } catch {
      // Transient network errors are ignored; state stays as-is.
    }
  }, []);

  useEffect(() => {
    const boot = setTimeout(() => void refresh(), 0);
    const onAuthChange = () => refresh();
    window.addEventListener('zxg-auth-changed', onAuthChange);
    return () => {
      clearTimeout(boot);
      window.removeEventListener('zxg-auth-changed', onAuthChange);
    };
  }, [refresh]);

  return (
    <SessionContext.Provider value={{ personId, setPersonId, refresh }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return ctx;
}
