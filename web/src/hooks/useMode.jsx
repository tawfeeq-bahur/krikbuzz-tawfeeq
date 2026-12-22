// Which data the app shows: 'live' (real matches, needs an account) or 'demo' (the simulator).
// null until the fan picks on the welcome screen. Also remembers the real match in focus.
import { createContext, useContext, useMemo, useState } from 'react';

const Ctx = createContext(null);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };

export function ModeProvider({ children }) {
  const [mode, setModeState] = useState(() => { const m = read('kb.mode'); return m === 'live' || m === 'demo' ? m : null; });
  const [focusId, setFocusState] = useState(() => read('kb.focus'));
  const value = useMemo(() => ({
    mode,
    setMode: (m) => { write('kb.mode', m); setModeState(m); },
    focusId,
    setFocusId: (id) => { write('kb.focus', id); setFocusState(id); },
  }), [mode, focusId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useMode = () => useContext(Ctx);
