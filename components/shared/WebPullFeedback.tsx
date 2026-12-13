import React, { useEffect, useState } from 'react';
import { idlePullFeedback, installPullToRefresh } from './pullToRefresh';

export default function WebPullFeedback({ color, background, border }: { color: string; background: string; border: string }) {
  const [pull, setPull] = useState(idlePullFeedback);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!(navigator.maxTouchPoints > 0 || 'ontouchstart' in window)) return;
    const surface = document.querySelector<HTMLElement>('[data-testid="ares-page-scroll"]');
    if (!surface) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReduced(motion.matches);
    syncMotion();
    motion.addEventListener?.('change', syncMotion);
    let frame = 0;
    let latest = idlePullFeedback;
    const detach = installPullToRefresh(surface, (next) => {
      latest = next;
      if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; setPull(latest); });
    });
    return () => {
      detach();
      if (frame) window.cancelAnimationFrame(frame);
      motion.removeEventListener?.('change', syncMotion);
    };
  }, []);

  const { phase, distance } = pull;
  const visible = phase !== 'idle';
  const dragging = phase === 'pull' || phase === 'ready';
  const offset = (reduced ? 42 : distance) - 36;
  return (
    <div aria-hidden="true" data-testid="ares-pull-feedback" data-phase={phase}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, pointerEvents: 'none', display: 'flex',
        justifyContent: 'center', opacity: visible ? 1 : 0, transform: `translate3d(0, ${offset}px, 0)`,
        transition: reduced || dragging ? 'none' : 'transform 170ms ease-out, opacity 170ms ease-out' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 31, paddingInline: 10,
        boxSizing: 'border-box', border: `1px solid ${border}`, borderRadius: 16, background, color,
        fontSize: 13, fontWeight: 600, lineHeight: '18px' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: reduced ? undefined : `rotate(${phase === 'ready' || phase === 'refreshing' ? 180 : distance * 3}deg)` }}>
          <path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6" />
        </svg>
        {phase === 'refreshing' ? 'Refreshing…' : phase === 'ready' ? 'Release to refresh' : phase === 'pull' ? 'Pull to refresh' : null}
      </div>
    </div>
  );
}
