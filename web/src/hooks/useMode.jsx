// Which data the app shows: 'live' (real matches, needs an account) or 'demo' (the simulator).
// Starts on the simulator, so a new visitor sees cricket straight away. Also remembers the real match in focus.
import { createContext, useContext, useMemo, useState } from 'react';

/** Simulator matches have short fixed ids; real ones come from CricketData. */
export const isDemoId = (id) => /^(demo|[df]\d\d)$/.test(id || '');
const linkedDemo = () => { const id = location.pathname.match(/^\/(?:matches|scorecard)\/([^/]+)/)?.[1]; return isDemoId(id) ? id : null; };
const Ctx = createContext(null);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };

export function ModeProvider({ children }) {
  const [mode, setModeState] = useState(() => (read('kb.mode') === 'live' && !linkedDemo() ? 'live' : 'demo'));
  const [focusId, setFocusState] = useState(() => read('kb.focus'));
  // Which of the simulator's matches the fan is watching.
  const [demoId, setDemoState] = useState(() => linkedDemo() || read('kb.demo') || 'demo');
  const value = useMemo(() => ({
    demoId,
    setDemoId: (id) => { write('kb.demo', id); setDemoState(id || 'demo'); },
    mode,
    setMode: (m) => { write('kb.mode', m); setModeState(m); },
    focusId,
    setFocusId: (id) => { write('kb.focus', id); setFocusState(id); },
  }), [mode, focusId, demoId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useMode = () => useContext(Ctx);
