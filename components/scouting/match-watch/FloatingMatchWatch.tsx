import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import React, { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  FLOATING_DOCK_HEIGHT, FLOATING_DOCK_WIDTH, FLOATING_GUTTER, FLOATING_WIDTH, canDockFloatingWatch, canEmbedFloatingWatch, constrainFloatingPoint,
  constrainFloatingWidth, dockedFloatingPoint, nearestFloatingDockEdge, type FloatingDockEdge, type FloatingPoint, type FloatingViewport,
} from './floatingWatchPosition';
import { officialPostLabel, type WatchResult } from './model';
import { officialMatchVideo, videoTimeLabel, type MatchVideo } from './officialStream';
import { useTabMatchWatch, watchKey } from './useTabMatchWatch';

const OfficialStreamPlayer = lazy(() => import('./OfficialStreamPlayer'));

export type FloatingWatchVideo = {
  videoId: string;
  code: string;
  year: SupportedYear;
  eventName: string;
  timezone: string | null;
  replay: boolean;
  live: boolean;
  broadcastId: string | null;
  matchLabel?: string;
  offset?: number | null;
  results: readonly WatchResult[];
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

const screenReaderOnly: React.CSSProperties = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap', border: 0,
};

function FloatingAllianceScore({ label, alliance, otherScore, onTeams }: {
  label: 'Red' | 'Blue'; alliance: WatchResult['red']; otherScore: number;
  onTeams: (anchor: HTMLElement | null, text?: string) => void;
}) {
  const { c } = useTheme();
  const won = alliance.score > otherScore;
  const teams = alliance.teams.length ? alliance.teams.join(', ') : undefined;
  const Weight = won ? 'strong' : 'span';
  return (
    <Weight data-alliance={label} title="" style={{ color: won ? c.text : undefined, fontVariantNumeric: 'tabular-nums' }}
      onPointerEnter={(event) => {
        if (teams && event.pointerType !== 'touch') onTeams(event.currentTarget, teams);
      }}
      onPointerLeave={() => onTeams(null)}>
      {label} {alliance.score}
      {(won || teams) && <span style={screenReaderOnly}>{won ? ', winner' : ''}{teams ? `. Team numbers: ${teams}` : ''}</span>}
    </Weight>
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
  const [preferredWidth, setPreferredWidth] = useState(FLOATING_WIDTH);
  const [dock, setDock] = useState<{ edge: FloatingDockEdge; top: number } | null>(null);
  const [panelHeight, setPanelHeight] = useState(254);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const minimizeButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const grip = useRef<{ id: number; x: number; width: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const scoreViewport = useRef<HTMLDivElement>(null);
  const teamAnchor = useRef<{ anchor: HTMLElement; text: string } | null>(null);
  const [teamTip, setTeamTip] = useState<{ text: string; left: number; top: number; width: number; height: number } | null>(null);
  const showTeams = (anchor: HTMLElement | null, text?: string) => {
    const container = panel.current?.getBoundingClientRect();
    const list = scoreViewport.current?.getBoundingClientRect();
    if (!anchor || !text || !container || !list) { teamAnchor.current = null; setTeamTip(null); return; }
    const point = anchor.getBoundingClientRect();
    if (!anchor.isConnected || point.bottom <= list.top || point.top >= list.bottom) {
      teamAnchor.current = null;
      setTeamTip(null);
      return;
    }
    teamAnchor.current = { anchor, text };
    const width = Math.min(list.width - 8, 16 + text.length * 8);
    const left = Math.max(list.left + 4, Math.min(list.right - width - 4, point.right - width));
    const height = Math.min(23, list.height - 2);
    if (height < 17) { setTeamTip(null); return; }
    const above = point.top - height - 1;
    const top = above >= list.top + 1 ? above : Math.max(list.top + 1, Math.min(list.bottom - height - 1, point.bottom + 1));
    setTeamTip({ text, left: left - container.left, top: top - container.top, width, height });
  };
  const drag = useRef<{ id: number; x: number; y: number; rect: DOMRect } | null>(null);
  const [moving, setMoving] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  const playbackOffsetRef = useRef<(() => number | null) | null>(null);
  const [playback, setPlayback] = useState(() => ({
    videoId: video.videoId, offset: video.offset, matchLabel: video.matchLabel, seekRevision: 0, jumpLiveRevision: 0,
  }));
  const liveBroadcast = video.live && !video.replay ? video.broadcastId : null;
  const openMatch = (source: MatchVideo, label: string) => {
    if (source.videoId !== playback.videoId) setAutoplay(true);
    setPlayback((previous) => {
      const sameVideo = source.videoId === previous.videoId;
      return { videoId: source.videoId, offset: source.startSeconds, matchLabel: label,
        seekRevision: sameVideo ? previous.seekRevision + 1 : previous.seekRevision, jumpLiveRevision: previous.jumpLiveRevision };
    });
  };
  const jumpLive = () => {
    if (!liveBroadcast) return;
    if (liveBroadcast !== playback.videoId) setAutoplay(true);
    setPlayback((previous) => ({
      videoId: liveBroadcast, offset: null, matchLabel: undefined,
      seekRevision: previous.seekRevision, jumpLiveRevision: previous.jumpLiveRevision + 1,
    }));
  };
  const sameEvent = state?.target.key === watchKey(video.year, video.code) ? state : null;
  const watching = sameEvent !== null && !sameEvent.ended;
  const rows = watching && sameEvent.checkedAt !== null ? sameEvent.rows : video.results;
  const latest = rows[0];

  useEffect(() => {
    const fit = () => {
      const environment = viewport();
      setScreen(environment);
      const rect = panel.current?.getBoundingClientRect();
      if (rect && !dock) {
        setPanelHeight(rect.height);
        setPosition((previous) => previous ? constrainFloatingPoint(previous, rect, environment) : null);
      }
      if (dock && !canDockFloatingWatch(environment)) setDock(null);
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
  }, [dock]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    const target = dock ? restoreButton.current : minimizeButton.current;
    target?.focus({ preventScroll: true });
  }, [dock]);

  const minimize = () => {
    const area = viewport();
    const rect = panel.current?.getBoundingClientRect();
    if (!rect || !canDockFloatingWatch(area)) return;
    const savedOffset = playbackOffsetRef.current?.();
    if (savedOffset != null) setPlayback((previous) => ({ ...previous, offset: savedOffset }));
    moveFocus.current = true;
    showTeams(null);
    // Removing the iframe ends playback even when the provider API is unavailable.
    setAutoplay(false);
    setDock({ edge: nearestFloatingDockEdge(rect, area), top: rect.top });
  };
  const restore = () => {
    moveFocus.current = true;
    if (liveBroadcast) {
      setAutoplay(true);
      setPlayback((previous) => ({ ...previous, videoId: liveBroadcast, offset: null, matchLabel: undefined }));
    }
    setDock(null);
  };
  const buttonStyle: React.CSSProperties = {
    flexShrink: 0, background: 'transparent', color: t.c.accentText, border: 0, borderRadius: 5,
    minHeight: screen.height < 420 ? 36 : 44, minWidth: 44, padding: 0, display: 'grid', placeItems: 'center',
  };
  const canEmbed = canEmbedFloatingWatch(screen);
  const edgeToEdge = screen.width < 232;
  const width = dock ? FLOATING_DOCK_WIDTH : edgeToEdge ? screen.width : constrainFloatingWidth(preferredWidth, screen);
  const playerHeight = Math.max(200, screen.height - 215);
  const visiblePosition = dock ? dockedFloatingPoint(dock.edge, dock.top, screen) : position;
  const directVideo = `https://www.youtube.com/watch?v=${playback.videoId}${playback.offset == null ? '' : `&t=${playback.offset}s`}`;
  const resizeTo = (requested: number) => {
    showTeams(null);
    const rect = panel.current?.getBoundingClientRect();
    const area = viewport();
    const nextWidth = constrainFloatingWidth(requested, area);
    setPreferredWidth(nextWidth);
    // The grip is at the top-left. Keep the other edge steady on a floating
    // window that was previously moved; the default anchor stays bottom-right.
    if (rect) setPosition((previous) => previous ? constrainFloatingPoint(
      { left: rect.right - nextWidth, top: previous.top }, { width: nextWidth, height: rect.height }, area,
    ) : null);
  };
  const right = Math.max(FLOATING_GUTTER, window.innerWidth - screen.left - screen.width + FLOATING_GUTTER);
  const bottom = Math.max(FLOATING_GUTTER, window.innerHeight - screen.top - screen.height + FLOATING_GUTTER);
  return (
    <section ref={panel} aria-label="Floating Match Watch" style={{
      position: 'fixed', zIndex: 9000, left: dock ? visiblePosition?.left : edgeToEdge ? screen.left : visiblePosition?.left, top: visiblePosition?.top,
      right: visiblePosition || edgeToEdge ? undefined : right, bottom: visiblePosition ? undefined : bottom,
      boxSizing: 'border-box', width, height: dock ? FLOATING_DOCK_HEIGHT : undefined, maxHeight: Math.max(0, screen.height - 2 * FLOATING_GUTTER),
      display: 'flex', flexDirection: 'column', color: t.c.text, backgroundColor: t.c.raised,
      borderRadius: dock ? dock.edge === 'left' ? '0 10px 10px 0' : '10px 0 0 10px' : 12, border: `1px solid ${t.c.border}`, boxShadow: '0 8px 34px rgba(7, 12, 22, 0.24)', overflow: 'hidden',
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.stopPropagation();
      close();
    }}>
      <header style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0,
        paddingInlineStart: dock ? 0 : 28, flexDirection: dock ? 'column' : 'row',
        height: dock ? '100%' : undefined, borderBottom: dock ? undefined : `1px solid ${t.c.hairline}` }}>
        {dock ? (
          <button ref={restoreButton} type="button" aria-label="Restore floating Match Watch" title={`Restore ${video.eventName}`}
            style={{
              ...buttonStyle, flex: 1, width: '100%', minHeight: 0, cursor: 'pointer', display: 'flex', gap: 7,
              flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingBlock: 9,
              outlineOffset: -3,
            }} onClick={restore}>
            <Feather name="maximize-2" size={14} color={t.c.accentText} aria-hidden />
            <span style={{
              writingMode: 'vertical-rl', minHeight: 0, overflow: 'hidden', textOverflow: 'ellipsis',
              whiteSpace: 'nowrap', fontSize: 12, color: t.c.textMuted,
            }}><strong style={{ color: t.c.accentText }}>Restore</strong> · {video.eventName}</span>
          </button>
        ) : <>
        <button type="button" aria-label="Resize floating player. Left or Up makes it larger; Right or Down makes it smaller; Home resets size."
          title="Drag to resize" style={{
            position: 'absolute', top: 0, left: 0, width: 28, height: screen.height < 420 ? 36 : 44,
            border: 0, padding: 0, borderRadius: 6, background: 'transparent',
            color: t.c.textMuted, cursor: 'nwse-resize', touchAction: 'none',
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !panel.current) return;
            grip.current = { id: event.pointerId, x: event.clientX, width: panel.current.getBoundingClientRect().width };
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            const handle = grip.current;
            if (handle?.id === event.pointerId) resizeTo(handle.width + handle.x - event.clientX);
          }}
          onLostPointerCapture={() => { grip.current = null; }}
          onPointerUp={() => { grip.current = null; }}
          onPointerCancel={() => { grip.current = null; }}
          onKeyDown={(event) => {
            if (event.key === 'Home') { event.preventDefault(); resizeTo(FLOATING_WIDTH); return; }
            const grow = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
            const shrink = event.key === 'ArrowRight' || event.key === 'ArrowDown';
            if (!grow && !shrink) return;
            event.preventDefault();
            resizeTo(width + (grow ? 1 : -1) * (event.shiftKey ? 48 : 16));
          }}>
          <svg aria-hidden="true" data-testid="floating-resize-grip" width="13" height="13" viewBox="0 0 13 13"
            style={{ position: 'absolute', top: 6, left: 5, pointerEvents: 'none' }}>
            <path d="M2 7 7 2M2 11 11 2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" aria-label="Move floating player. Use arrow keys. Home returns it to the lower right."
          style={{
            ...buttonStyle, flex: 1, gridAutoFlow: 'column', gridTemplateColumns: 'auto minmax(0, 1fr)', justifyItems: 'start',
            gap: 8, paddingInline: 1, minWidth: 0, cursor: moving ? 'grabbing' : 'grab', touchAction: 'none',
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
        {canDockFloatingWatch(screen) && <button ref={minimizeButton} type="button" aria-label="Minimize floating Match Watch" title="Minimize"
          style={{ ...buttonStyle, cursor: 'pointer' }} onClick={minimize}>
          <Feather name="minus" size={17} color={t.c.accentText} aria-hidden />
        </button>}
        </>}
        <button type="button" aria-label="Close floating Match Watch" style={{ ...buttonStyle, cursor: 'pointer', outlineOffset: -3, borderTop: dock ? `1px solid ${t.c.hairline}` : undefined }} onClick={close}>
          <Feather name="x" size={17} color={t.c.accentText} aria-hidden />
        </button>
      </header>
      {!dock && <div style={{ flexShrink: 0, padding: edgeToEdge ? '7px 0 0' : screen.height < 420 ? '4px 7px 0' : '7px 7px 0' }}>
        {canEmbed ? <Suspense fallback={<span role="status" style={{ fontSize: 12 }}>Loading official video…</span>}>
          <OfficialStreamPlayer key={playback.videoId} videoId={playback.videoId} replay={video.replay} startSeconds={playback.offset}
            matchLabel={playback.matchLabel} seekRevision={playback.seekRevision} jumpLiveRevision={playback.jumpLiveRevision}
            compact showExternalLink={false} autoplay={autoplay} playbackOffsetRef={playbackOffsetRef} maxPlayerHeight={playerHeight} />
        </Suspense> : <div style={{ padding: 8, color: t.c.textMuted, fontSize: 12, lineHeight: 1.35 }}>
          The video needs more room here. <a href={directVideo} target="_blank" rel="noopener noreferrer" style={{ color: t.c.accentText }}>Open on YouTube</a>.
        </div>}
      </div>}
      {!dock && <><div style={{
        borderTop: `1px solid ${t.c.hairline}`, padding: '5px 9px', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px 8px', color: t.c.textMuted, fontSize: 11, lineHeight: 1.35,
      }}>
        <span>{latest ? watching ? 'Posted scores' : `Last posted · ${officialPostLabel(latest, video.timezone)}` : 'No scores in this snapshot'}{liveBroadcast && rows.length > 2 ? ' · Scroll for earlier' : ''}</span>
        {liveBroadcast ? (
          <button type="button" onClick={jumpLive} style={{
            margin: '-5px 0', border: 0, background: 'transparent', color: t.c.accentText, padding: '5px 0 5px 4px',
            minHeight: screen.height < 420 ? 30 : 36, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer',
          }}>Jump to live</button>
        ) : rows.length > 2 && <span>Scroll for earlier</span>}
      </div>
      {rows.length > 0 && <div ref={scoreViewport} role="region" aria-label="Posted match scores" tabIndex={0}
        onScroll={() => { const active = teamAnchor.current; if (active) showTeams(active.anchor, active.text); }} style={{
        minHeight: 0, maxHeight: 93, flex: '0 1 auto', overflowY: 'auto', overscrollBehavior: 'contain', touchAction: 'pan-y',
        outlineOffset: -2, color: t.c.textMuted, fontSize: 12, lineHeight: 1.35,
      }}>
        <ul style={{ listStyle: 'none', margin: 0, padding: '0 9px' }}>
          {rows.map((match) => {
            const source = officialMatchVideo(match.videoURL, video.broadcastId);
            const cue = source?.startSeconds != null ? videoTimeLabel(source.startSeconds) : null;
            const cells = <>
              <strong title={match.label} style={{
                color: source ? t.c.accentText : t.c.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {source && <span style={screenReaderOnly}>Watch </span>}{match.label}
                {source && <span style={{ fontSize: 10.5, fontWeight: 500, marginInlineStart: 5 }} aria-hidden>· {cue ?? 'Clip'}</span>}
                {source && cue && <span style={screenReaderOnly}> at {cue}</span>}
              </strong>
              <FloatingAllianceScore label="Red" alliance={match.red} otherScore={match.blue.score} onTeams={showTeams} />
              <FloatingAllianceScore label="Blue" alliance={match.blue} otherScore={match.red.score} onTeams={showTeams} />
            </>;
            const row: React.CSSProperties = {
              display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', alignItems: 'center', gap: 8,
              padding: '6px 0', minHeight: 31, boxSizing: 'border-box',
            };
            return (
              <li key={match.id} style={{ borderTop: `1px solid ${t.c.hairline}` }}>
                {source ? <button type="button" onClick={() => openMatch(source, match.label)}
                  title={cue ? `Watch ${match.label} at ${cue}` : `Watch ${match.label} clip`} style={{
                    ...row, width: '100%', border: 0, background: 'transparent', font: 'inherit', outlineOffset: -1,
                    color: 'inherit', textAlign: 'left', cursor: 'pointer',
                  }}>{cells}</button> : <div style={row}>{cells}</div>}
              </li>
            );
          })}
        </ul>
      </div>}</>}
      {!dock && teamTip && <span aria-hidden="true" data-testid="floating-alliance-tooltip" style={{
        position: 'absolute', top: teamTip.top, left: teamTip.left, width: teamTip.width, height: teamTip.height,
        pointerEvents: 'none', zIndex: 2, display: 'flex', alignItems: 'center', boxSizing: 'border-box',
        paddingInline: 6, fontSize: 11, lineHeight: '15px', borderRadius: 5, border: `1px solid ${t.c.borderStrong}`,
        color: t.c.text, backgroundColor: t.c.raised, boxShadow: '0 3px 12px rgba(7, 12, 22, 0.18)',
      }}><span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{teamTip.text}</span></span>}
    </section>
  );
}
