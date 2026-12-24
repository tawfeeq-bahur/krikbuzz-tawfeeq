// Share a match, a call, a result or a league: WhatsApp, copy, or the phone's own list.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Link2, MessageCircle, MoreHorizontal, X } from 'lucide-react';
import { useToast } from './ui.jsx';

function ShareSheet({ title, text, path, onClose }) {
  const toast = useToast();
  const ref = useRef(null);
  const url = location.origin + path;
  const all = `${text}\n${url}`;
  useEffect(() => {
    const back = document.activeElement;
    ref.current?.querySelector('a, .shr button')?.focus();
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const f = [...ref.current.querySelectorAll('button, a')];
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); back?.focus?.(); };
  }, [onClose]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied', 'ok'); onClose(); } catch { toast('Copying is blocked here. Press and hold the link instead.', 'warn'); }
  };
  const more = async () => { try { await navigator.share({ title, text, url }); onClose(); } catch { /* closed without sharing */ } };
  return createPortal(
    <div className="scrim scrim--center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet__head shr__h"><h2>{title}</h2><button type="button" className="iconbtn" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button></div>
        <div className="sheet__body">
          <p className="shr__t">{text}<span>{url.replace(/^https?:\/\//, '')}</span></p>
          <div className="shr">
            <a href={`https://wa.me/?text=${encodeURIComponent(all)}`} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(onClose, 300)}><MessageCircle size={24} aria-hidden="true" />WhatsApp</a>
            <button type="button" onClick={copy}><Link2 size={24} aria-hidden="true" />Copy link</button>
            {navigator.share && <button type="button" onClick={more}><MoreHorizontal size={24} aria-hidden="true" />Other apps</button>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function ShareButton({ title, text, path, label = 'Share', className = 'btn btn--secondary btn--sm' }) {
  const [open, setOpen] = useState(false);
  const close = useRef(() => setOpen(false)).current;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Share2 size={16} aria-hidden="true" />{label}</button>
      {open && <ShareSheet title={title} text={text} path={path} onClose={close} />}
    </>
  );
}
