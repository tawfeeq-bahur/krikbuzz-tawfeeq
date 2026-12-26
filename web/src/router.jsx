// Tiny client router: real URLs (/matches/123), back/forward, no dependency.
import { useEffect, useState } from 'react';

const listeners = new Set();
export function navigate(to, { replace = false } = {}) {
  if (to === location.pathname + location.search) return;
  const from = location.pathname;
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  listeners.forEach((l) => l());
  // A new page starts at the top. A tab or filter on the same page keeps your place.
  if (new URL(to, location.href).pathname !== from) window.scrollTo({ top: 0 });
}

export function useRoute() {
  const read = () => {
    // Old links: /#real, /chat and /?match=demo
    if (location.hash === '#real') history.replaceState(null, '', '/matches');
    if (/^\/chat\/?$/.test(location.pathname)) history.replaceState(null, '', '/?tab=chat');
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
