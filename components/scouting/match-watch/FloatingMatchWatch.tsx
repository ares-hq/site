import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import React, { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { FLOATING_GUTTER, FLOATING_WIDTH, constrainFloatingPoint, type FloatingPoint, type FloatingViewport } from './floatingWatchPosition';
import { officialPostLabel, type WatchResult } from './model';
import { useTabMatchWatch, watchKey } from './useTabMatchWatch';

const OfficialStreamPlayer = lazy(() => import('./OfficialStreamPlayer'));

export type FloatingWatchVideo = {
  videoId: string;
  code: string;
  year: SupportedYear;
  eventName: string;
  timezone: string | null;
  replay: boolean;
  matchLabel?: string;
  offset?: number | null;
  latest?: WatchResult;
};

type FloatingContext = {
  active: boolean;
  open(video: FloatingWatchVideo): void;
  close(): void;
};
const FloatingWatchContext = createContext<FloatingContext>({ active: false, open: () => {}, close: () => {} });

export function useFloatingMatchWatch() {
  return useContext(FloatingWatchContext);
}

export function FloatingMatchWatchProvider({ children }: { children: React.ReactNode }) {
  const [video, setVideo] = useState<FloatingWatchVideo | null>(null);
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ view?: string }>();
  // Multiview explicitly handles its own players. Release the floating embed
  // on that route instead of auditioning both surfaces at the same time.
  const inMultiview = /\/scouting\/matchwatch\/?$/i.test(pathname) && params.view === 'multi';
  const active = video !== null && !inMultiview;
  return (
    <FloatingWatchContext.Provider value={{
      active,
      open: (input) => { if (Platform.OS === 'web' && /^[\w-]{11}$/.test(input.videoId)) setVideo(input); },
      close: () => setVideo(null),
    }}>
      {children}
      {video && active && typeof document !== 'undefined' &&
        <FloatingWatchWindow key={`${video.year}:${video.code}:${video.videoId}`} video={video} close={() => setVideo(null)} />}
    </FloatingWatchContext.Provider>
  );
}

function viewport(): FloatingViewport {
  const visible = window.visualViewport;
  return { left: visible?.offsetLeft ?? 0, top: visible?.offsetTop ?? 0, width: visible?.width ?? window.innerWidth, height: visible?.height ?? window.innerHeight };
}

function FloatingWatchWindow({ video, close }: { video: FloatingWatchVideo; close: () => void }) {
  const t = useTheme();
  const { state } = useTabMatchWatch();
  const [screen, setScreen] = useState(viewport);
  const [position, setPosition] = useState<FloatingPoint | null>(null);
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; rect: DOMRect } | null>(null);
  const [moving, setMoving] = useState(false);
  const sameEvent = state?.target.key === watchKey(video.year, video.code) ? state : null;
  const current = sameEvent?.rows[0];
  const latest = current && (!video.latest || current.postedAt >= video.latest.postedAt) ? current : video.latest;

  useEffect(() => {
    const fit = () => {
      const environment = viewport();
      setScreen(environment);
      const rect = panel.current?.getBoundingClientRect();
      if (rect) setPosition((previous) => previous ? constrainFloatingPoint(previous, rect, environment) : null);
    };
    const visible = window.visualViewport;
    window.addEventListener('resize', fit);
    visible?.addEventListener('resize', fit);
    visible?.addEventListener('scroll', fit);
    const sizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (panel.current) sizeObserver?.observe(panel.current);
    return () => {
      window.removeEventListener('resize', fit);
      visible?.removeEventListener('resize', fit);
      visible?.removeEventListener('scroll', fit);
      sizeObserver?.disconnect();
    };
  }, []);

  const buttonStyle: React.CSSProperties = {
    flexShrink: 0, background: 'transparent', color: t.c.accentText, border: 0, borderRadius: 5,
    minHeight: 44, minWidth: 44, padding: 0, display: 'grid', placeItems: 'center',
  };
  const width = Math.max(0, Math.min(FLOATING_WIDTH, screen.width - 2 * FLOATING_GUTTER));
  const right = Math.max(FLOATING_GUTTER, window.innerWidth - screen.left - screen.width + FLOATING_GUTTER);
  const bottom = Math.max(FLOATING_GUTTER, window.innerHeight - screen.top - screen.height + FLOATING_GUTTER);
  return (
    <section ref={panel} aria-label="Floating Match Watch" style={{
      position: 'fixed', zIndex: 9000, left: position?.left, top: position?.top,
      right: position ? undefined : right, bottom: position ? undefined : bottom,
      boxSizing: 'border-box', width, maxHeight: Math.max(0, screen.height - 2 * FLOATING_GUTTER),
      display: 'flex', flexDirection: 'column', color: t.c.text, backgroundColor: t.c.raised,
      borderRadius: 12, border: `1px solid ${t.c.border}`, boxShadow: '0 8px 34px rgba(7, 12, 22, 0.24)', overflow: 'hidden',
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.stopPropagation();
      close();
    }}>
      <header style={{ display: 'flex', alignItems: 'center', flexShrink: 0, borderBottom: `1px solid ${t.c.hairline}` }}>
        <button type="button" aria-label="Move floating player. Use arrow keys. Home returns it to the lower right."
          style={{
            ...buttonStyle, flex: 1, gridAutoFlow: 'column', gridTemplateColumns: 'auto minmax(0, 1fr)', justifyItems: 'start',
            gap: 8, paddingInline: 10, minWidth: 0, cursor: moving ? 'grabbing' : 'grab', touchAction: 'none',
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !panel.current) return;
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rect: panel.current.getBoundingClientRect() };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setMoving(true);
          }}
          onPointerMove={(event) => {
            const grab = drag.current;
            if (grab?.id !== event.pointerId) return;
            setPosition(constrainFloatingPoint({ left: grab.rect.left + event.clientX - grab.x, top: grab.rect.top + event.clientY - grab.y }, grab.rect, viewport()));
          }}
          onLostPointerCapture={() => { drag.current = null; setMoving(false); }}
          onPointerUp={() => { drag.current = null; setMoving(false); }}
          onPointerCancel={() => { drag.current = null; setMoving(false); }}
          onKeyDown={(event) => {
            if (event.key === 'Home') { event.preventDefault(); setPosition(null); return; }
            const delta = event.shiftKey ? 48 : 14;
            const direction = ({ ArrowLeft: [-delta, 0], ArrowRight: [delta, 0], ArrowUp: [0, -delta], ArrowDown: [0, delta] } as Record<string, number[]>)[event.key];
            const rect = panel.current?.getBoundingClientRect();
            if (!direction || !rect) return;
            event.preventDefault();
            setPosition(constrainFloatingPoint({ left: rect.left + direction[0], top: rect.top + direction[1] }, rect, viewport()));
          }}>
          <Feather name="move" size={14} color={t.c.accentText} aria-hidden />
          <span title={video.eventName} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 700, color: t.c.text }}>
            {video.eventName}
          </span>
        </button>
        <button type="button" aria-label="Close floating Match Watch" style={{ ...buttonStyle, cursor: 'pointer' }} onClick={close}>
          <Feather name="x" size={17} color={t.c.accentText} aria-hidden />
        </button>
      </header>
      <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0, padding: 7 }}>
        <Suspense fallback={<span role="status" style={{ fontSize: 12 }}>Loading official video…</span>}>
          <OfficialStreamPlayer videoId={video.videoId} replay={video.replay} startSeconds={video.offset} matchLabel={video.matchLabel}
            compact maxPlayerHeight={210} />
        </Suspense>
        <div style={{ borderTop: `1px solid ${t.c.hairline}`, padding: '6px 2px 1px', color: t.c.textMuted, fontSize: 12, lineHeight: 1.4 }}>
          {latest ? <>
            <span style={{ display: 'block' }}>{sameEvent && !sameEvent.ended ? 'Latest posted score' : `Last posted · ${officialPostLabel(latest, video.timezone)}`}</span>
            <strong style={{ color: t.c.text }}>{latest.label}</strong> · Red {latest.red.score} · Blue {latest.blue.score}
          </> : 'No score in this snapshot'}
        </div>
      </div>
    </section>
  );
}
