import { createContext, useContext, type ReactNode } from 'react';
import { useMe, type Me } from './useMe.js';

interface MeCtx {
  me: Me | null | undefined;
  reload: () => void;
}

const Ctx = createContext<MeCtx>({ me: undefined, reload: () => {} });

/** Fetches /api/me once at the app root; every screen reads the same session. */
export function MeProvider({ children }: { children: ReactNode }) {
  const value = useMe();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMeContext(): MeCtx {
  return useContext(Ctx);
}
