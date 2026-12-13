import React, { useEffect, useState } from 'react';
import { idlePullFeedback, installPullToRefresh } from './pullToRefresh';

export default function WebPullFeedback({ color }: { color: string }) {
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
  const active = phase !== 'idle';
  const dragging = phase === 'pull' || phase === 'ready';
  const height = active ? (reduced ? 38 : distance) : 0;
  const opacity = !active ? 0 : reduced ? 1 : Math.min(1, Math.max(0, (distance - 9) / 24));
  // This stays in normal flow: the scrollable page moves down and reveals
  // the status above its title, rather than drawing over the page.
  return (
    <div aria-hidden="true" data-testid="ares-pull-feedback" data-phase={phase}
      style={{ height, flexShrink: 0, width: '100%', boxSizing: 'border-box', overflow: 'hidden',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center', pointerEvents: 'none',
        transition: reduced || dragging ? 'none' : 'height 170ms ease-out' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 30, color,
        opacity, transition: reduced || dragging ? 'none' : 'opacity 120ms ease-out',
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
