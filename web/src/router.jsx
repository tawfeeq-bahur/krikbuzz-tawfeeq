// Tiny client router: real URLs (/matches/123), back/forward, no dependency.
import { useEffect, useState } from 'react';

const listeners = new Set();
export function navigate(to, { replace = false } = {}) {
  if (to === location.pathname + location.search) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  listeners.forEach((l) => l());
  window.scrollTo({ top: 0 });
}

export function useRoute() {
  const read = () => {
    // Old links: /#real and /?match=demo
    if (location.hash === '#real') history.replaceState(null, '', '/matches');
    const path = location.pathname.replace(/\/+$/, '') || '/';
    return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(location.search) };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    listeners.add(on);
    window.addEventListener('popstate', on);
    return () => { listeners.delete(on); window.removeEventListener('popstate', on); };
  }, []);
  return route;
}

export function Link({ to, children, onClick, ...rest }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
