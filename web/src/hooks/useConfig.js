// What this server has switched on (Google sign-in, reset emails). Asked for once.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

let got = null;
export function useConfig(want = true) {
  const [cfg, setCfg] = useState(got);
  useEffect(() => {
    if (!want || got) return undefined;
    let off = false;
    api('/config').then((c) => { got = c; if (!off) setCfg(c); }).catch(() => {});
    return () => { off = true; };
  }, [want]);
  return cfg || {};
}
