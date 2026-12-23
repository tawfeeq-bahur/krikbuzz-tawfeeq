// A windowed list: only the rows inside the scroll box (plus a small overscan) are in the DOM.
// Rows can have different heights; each one is measured once it renders and the offsets
// are rebuilt from those measurements, so live updates never re-render the whole feed.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

export default function VirtualList({
  items, getKey, renderItem, estimate = 64, overscan = 6, height, className = '', stickToBottom = false,
  onScrollState, label, role = 'list', itemRole = 'listitem', emptyState = null, live, boxRef,
}) {
  const box = useRef(null);
  const setBox = (n) => { box.current = n; if (boxRef) boxRef.current = n; };
  const sizes = useRef(new Map());
  const [ver, setVer] = useState(0);
  const [view, setView] = useState({ top: 0, h: typeof height === 'number' ? height : 480 });
  const stick = useRef(true);

  const offsets = useMemo(() => {
    const out = new Array(items.length + 1);
    out[0] = 0;
    for (let i = 0; i < items.length; i += 1) out[i + 1] = out[i] + (sizes.current.get(String(getKey(items[i], i))) ?? estimate);
    return out;
    // ver changes when a row is measured
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, ver, estimate]);
  const total = offsets[items.length];

  // first and last row that touch the viewport
  let start = 0;
  let lo = 0; let hi = items.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (offsets[mid + 1] <= view.top) lo = mid + 1; else hi = mid; }
  start = Math.max(0, lo - overscan);
  let end = lo;
  while (end < items.length && offsets[end] < view.top + view.h) end += 1;
  end = Math.min(items.length, end + overscan);

  const ro = useRef(null);
  const nodes = useRef(new Map());
  useEffect(() => {
    ro.current = new ResizeObserver((entries) => {
      let changed = false;
      for (const e of entries) {
        const k = e.target.dataset.vkey;
        const h = Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? e.target.getBoundingClientRect().height);
        if (h && sizes.current.get(k) !== h) { sizes.current.set(k, h); changed = true; }
      }
      if (changed) setVer((x) => x + 1);
    });
    nodes.current.forEach((n) => ro.current.observe(n));
    return () => ro.current?.disconnect();
  }, []);
  const measure = useCallback((key) => (n) => {
    const prev = nodes.current.get(key);
    if (prev && prev !== n) ro.current?.unobserve(prev);
    if (n) { n.dataset.vkey = key; nodes.current.set(key, n); ro.current?.observe(n); } else nodes.current.delete(key);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const r = new ResizeObserver(() => setView((v) => ({ ...v, h: el.clientHeight })));
    r.observe(el);
    return () => r.disconnect();
  }, []);

  // keep the newest message in view while the reader is at the bottom
  useLayoutEffect(() => {
    const el = box.current;
    if (stickToBottom && el && stick.current) el.scrollTop = el.scrollHeight;
  }, [stickToBottom, total, items.length]);

  const onScroll = (e) => {
    const el = e.currentTarget;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    setView({ top: el.scrollTop, h: el.clientHeight });
    onScrollState?.({ atBottom: stick.current, atTop: el.scrollTop < 8 });
  };

  if (!items.length) return emptyState;
  const style = typeof height === 'number' ? { height } : undefined;
  return (
    <div ref={setBox} className={`vlist ${className}`} style={style} onScroll={onScroll} role={role} aria-label={label} aria-live={live}>
      <div className="vlist__pad" style={{ height: total }}>
        {items.slice(start, end).map((it, k) => {
          const i = start + k;
          const key = String(getKey(it, i));
          return (
            <div key={key} ref={measure(key)} className="vlist__row" role={itemRole} style={{ transform: `translateY(${offsets[i]}px)` }}>
              {renderItem(it, i)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Imperative helper: scroll a VirtualList container to the bottom. */
export const scrollToEnd = (el) => { if (el) el.scrollTop = el.scrollHeight; };
