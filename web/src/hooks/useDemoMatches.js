// Every match the simulator is running, refreshed while the fan is in demo mode.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

export function useDemoMatches(on, everyMs = 3000) {
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    if (!on) return undefined;
    let stopped = false;
    const load = () => {
      if (document.hidden) return;
      api('/matches').then((r) => { if (!stopped) setMatches(r.matches); }).catch(() => {});
    };
    load();
    const t = setInterval(load, everyMs);
    return () => { stopped = true; clearInterval(t); };
  }, [on, everyMs]);
  return matches;
}
