// Google's own button. Its script loads only when the sign-in window opens.
import { useEffect, useRef, useState } from 'react';

let loading = null;
const load = () => {
  loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok;
    s.onerror = () => { loading = null; s.remove(); no(new Error('blocked')); };
    document.head.append(s);
  });
  return loading;
};

export default function GoogleButton({ clientId, onCredential }) {
  const box = useRef(null);
  const cb = useRef(onCredential); cb.current = onCredential;
  const [state, setState] = useState('loading'); // loading | slow | ready | failed
  useEffect(() => {
    let off = false;
    const slow = setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), 8000);
    load().then(() => {
      if (off || !box.current) return;
      const g = window.google.accounts.id;
      g.initialize({ client_id: clientId, callback: (r) => cb.current(r.credential) });
      g.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(400, box.current.clientWidth) });
      setState('ready');
    }).catch(() => !off && setState('failed'));
    return () => { off = true; clearTimeout(slow); };
  }, [clientId]);
  return (
    <div className="gbx">
      {state !== 'failed' && <div className="gbtn" ref={box} data-state={state} />}
      {(state === 'loading' || state === 'slow') && <p className="gbtn__wait" role="status">{state === 'slow' ? 'Google is slow to answer. Still trying.' : 'Loading Google sign-in'}</p>}
      {state === 'failed' && <p className="muted">Google sign-in couldn't load. An ad blocker may be stopping it. Email works below.</p>}
    </div>
  );
}
