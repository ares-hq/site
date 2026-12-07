import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { videoTimeLabel } from './officialStream';

type Player = {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  getVolume(): number;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(videoId: string): void;
  destroy(): void;
};
type Youtube = {
  Player: new (iframe: HTMLIFrameElement, options: { events: {
    onReady(event: { target: Player }): void;
    onStateChange(event: { data: number }): void;
    onAutoplayBlocked(): void;
    onError(): void;
  } }) => Player;
};
type Browser = Window & { YT?: Youtube; onYouTubeIframeAPIReady?: () => void };

let loadingApi: Promise<Youtube> | undefined;
function loadApi(): Promise<Youtube> {
  const browser = window as Browser;
  if (browser.YT?.Player) return Promise.resolve(browser.YT);
  if (loadingApi) return loadingApi;
  loadingApi = new Promise<Youtube>((resolve, reject) => {
    const previous = browser.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    let timer: number;
    const finish = (api?: Youtube) => {
      window.clearTimeout(timer);
      if (browser.onYouTubeIframeAPIReady === ready) browser.onYouTubeIframeAPIReady = previous;
      script.onerror = null;
      if (api) resolve(api);
      else {
        script.remove();
        reject(new Error('YouTube player API unavailable'));
      }
    };
    const ready = () => {
      try { previous?.(); } finally { finish(browser.YT?.Player ? browser.YT : undefined); }
    };
    browser.onYouTubeIframeAPIReady = ready;
    timer = window.setTimeout(() => finish(), 7000);
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => finish();
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loadingApi = undefined;
    throw error;
  });
  return loadingApi;
}

export default function OfficialStreamPlayer({ videoId, replay = false, maxPlayerHeight, startSeconds, seekRevision = 0, jumpLiveRevision = 0, matchLabel, onReturn, returnLabel, compact = false, playbackOffsetRef, onPopOut, showExternalLink = true, autoplay = true }: {
  videoId: string; replay?: boolean; maxPlayerHeight?: number; startSeconds?: number | null; seekRevision?: number; jumpLiveRevision?: number; matchLabel?: string;
  onReturn?: () => void; returnLabel?: string; compact?: boolean; playbackOffsetRef?: RefObject<(() => number | null) | null>; onPopOut?: () => void; showExternalLink?: boolean; autoplay?: boolean;
}) {
  const t = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const current = useRef<Player | null>(null);
  useEffect(() => {
    if (!playbackOffsetRef) return;
    playbackOffsetRef.current = () => {
      try {
        const time = current.current?.getCurrentTime();
        return typeof time === 'number' && Number.isFinite(time) && time >= 0 && time <= 86400 ? Math.floor(time) : null;
      } catch { return null; }
    };
    return () => { playbackOffsetRef.current = null; };
  }, [playbackOffsetRef]);
  const [mode, setMode] = useState<'connecting' | 'custom' | 'native'>('connecting');
  const [playing, setPlaying] = useState(false);
  const [media, setMedia] = useState({ time: 0, duration: 0, volume: 100, muted: false });
  const [draft, setDraft] = useState<number | null>(null);
  const draggingSeek = useRef(false);
  const pointerIntent = useRef(false);
  const [pointing, setPointing] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touch, setTouch] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const readMedia = useCallback(() => {
    const active = current.current;
    if (!active || typeof document === 'undefined' || document.visibilityState === 'hidden') return;
    // IFrame API may have delivered onReady before media metadata.
    try {
      const time = active.getCurrentTime();
      const duration = active.getDuration();
      const volume = active.getVolume();
      const muted = active.isMuted();
      setMedia((prior) => {
        const next = {
          time: Number.isFinite(time) ? Math.max(0, Math.floor(time)) : prior.time,
          duration: Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : prior.duration,
          volume: Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : prior.volume,
          muted: typeof muted === 'boolean' ? muted : prior.muted,
        };
        return prior.time === next.time && prior.duration === next.duration && prior.volume === next.volume && prior.muted === next.muted ? prior : next;
      });
    } catch { /* A later provider state change may expose media metadata. */ }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const coarse = window.matchMedia('(hover: none), (pointer: coarse)');
    const syncTouch = () => setTouch(coarse.matches);
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === shell.current);
    syncTouch();
    setCanFullscreen(Boolean(document.fullscreenEnabled && shell.current?.requestFullscreen));
    coarse.addEventListener('change', syncTouch);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => {
      coarse.removeEventListener('change', syncTouch);
      document.removeEventListener('fullscreenchange', syncFullscreen);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'custom') return;
    readMedia();
    const pulse = playing ? window.setInterval(readMedia, 750) : undefined;
    document.addEventListener('visibilitychange', readMedia);
    return () => {
      window.clearInterval(pulse);
      document.removeEventListener('visibilitychange', readMedia);
    };
  }, [mode, playing, readMedia]);
  const [blocked, setBlocked] = useState(false);
  const [stalled, setStalled] = useState(false);
  const playTimer = useRef<number | undefined>(undefined);
  const requestedOffset = useRef(startSeconds);
  const handledRevision = useRef(seekRevision);
  const handledLiveRevision = useRef(jumpLiveRevision);
  const playbackCommand = useRef<((seconds: number | null) => void) | null>(null);
  const liveCommand = useRef<(() => void) | null>(null);
  const stopPlayTimer = useCallback(() => { window.clearTimeout(playTimer.current); playTimer.current = undefined; }, []);
  const startPlayTimer = useCallback(() => {
    stopPlayTimer();
    setStalled(false);
    playTimer.current = window.setTimeout(() => setStalled(true), 8500);
  }, [stopPlayTimer]);
  const direct = `https://www.youtube.com/watch?v=${videoId}${startSeconds == null ? '' : `&t=${startSeconds}s`}`;

  useEffect(() => {
    const element = host.current;
    if (!element || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return;
    setMode('connecting');
    setPlaying(false);
    setDraft(null);
    setBlocked(false);
    setStalled(false);
    let disposed = false;
    let observer: IntersectionObserver | undefined;
    let latestVisibility = 0;
    let autoplayTried = false;
    let fellBack = false;
    let player: Player | undefined;
    let handshake: number | undefined;
    const iframe = document.createElement('iframe');
    iframe.title = replay ? 'Official FTC event broadcast on YouTube' : 'Official FTC event stream on YouTube';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.sandbox.add('allow-scripts', 'allow-same-origin', 'allow-presentation');
    iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    Object.assign(iframe.style, { display: 'block', border: '0', width: '100%', height: '100%' });
    const source = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
    const embedParams = new URLSearchParams({ enablejsapi: '1', controls: '0', playsinline: '1', origin: window.location.origin });
    if (requestedOffset.current != null) embedParams.set('start', String(requestedOffset.current));
    source.search = embedParams.toString();
    iframe.src = source.href;
    element.appendChild(iframe);

    const attemptAutoplay = () => {
      if (!autoplay || disposed || autoplayTried || !current.current || document.visibilityState !== 'visible' || latestVisibility <= 0.5) return;
      autoplayTried = true;
      observer?.disconnect();
      startPlayTimer();
      current.current.playVideo();
    };
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(([entry]) => {
        latestVisibility = entry?.intersectionRatio ?? 0;
        attemptAutoplay();
      }, { threshold: [0, 0.5, 0.51, 1] });
      observer.observe(iframe);
    }
    document.addEventListener('visibilitychange', attemptAutoplay);

    function setFallbackSource(autoplay = false) {
      const params = new URLSearchParams({ controls: '1', playsinline: '1' });
      if (autoplay) params.set('autoplay', '1');
      if (requestedOffset.current != null) params.set('start', String(requestedOffset.current));
      source.search = params.toString();
      iframe.src = source.href;
    }
    const jump = (seconds: number) => {
      current.current?.seekTo(seconds, true);
      setMedia((previous) => ({ ...previous, time: Math.floor(seconds) }));
    };
    const jumpLive = () => {
      if (!current.current) return;
      autoplayTried = true;
      observer?.disconnect();
      startPlayTimer();
      current.current.loadVideoById(videoId);
    };
    let queued: number | 'live' | null = null;
    playbackCommand.current = (seconds) => {
      requestedOffset.current = seconds;
      if (fellBack) setFallbackSource();
      else if (current.current) jump(seconds ?? 0);
      else queued = seconds ?? 0;
    };

    liveCommand.current = () => {
      requestedOffset.current = null;
      if (fellBack) setFallbackSource(true);
      else if (current.current) jumpLive();
      else queued = 'live';
    };

    const fallback = () => {
      if (disposed || fellBack) return;
      fellBack = true;
      stopPlayTimer();
      current.current = null;
      autoplayTried = true;
      observer?.disconnect();
      if (queued === null && player) {
        try {
          const time = player.getCurrentTime();
          if (Number.isFinite(time) && time > 0 && time <= 86400) requestedOffset.current = Math.floor(time);
        } catch { /* Fall back to the last requested official offset. */ }
      }
      // Make the provider's own controls available rather than presenting inactive ARES controls.
      setFallbackSource(queued === 'live');
      setPlaying(false);
      setMode('native');
    };
    void loadApi().then((youtube) => {
      if (disposed) return;
      handshake = window.setTimeout(fallback, 6500);
      player = new youtube.Player(iframe, { events: {
        onReady: ({ target }) => {
          if (disposed || fellBack) return;
          window.clearTimeout(handshake);
          current.current = target;
          setMode('custom');
          target.setVolume(100);
          target.unMute();
          readMedia();
          if (queued === 'live') jumpLive();
          else if (queued !== null) jump(queued);
          queued = null;
          attemptAutoplay();
        },
        onStateChange: ({ data }) => {
          if (disposed || !current.current) return;
          if (data === 1 || data === 3 || data === 0 || data === 2 || data === 5 || data === -1) setPlaying(data === 1 || data === 3);
          readMedia();
          if (data === 1) {
            autoplayTried = true;
            stopPlayTimer();
            setStalled(false);
            setBlocked(false);
          } else if (data === 3) {
            if (playTimer.current === undefined) startPlayTimer();
          } else if (data === 0 || data === 2) {
            stopPlayTimer();
            setStalled(false);
          }
        },
        onAutoplayBlocked: () => {
          if (!disposed && current.current) { stopPlayTimer(); setStalled(false); setBlocked(true); }
        },
        onError: () => {
          if (!disposed) { window.clearTimeout(handshake); fallback(); setBlocked(false); setStalled(true); }
        },
      } });
    }).catch(fallback);

    return () => {
      disposed = true;
      stopPlayTimer();
      playbackCommand.current = null;
      liveCommand.current = null;
      current.current = null;
      window.clearTimeout(handshake);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', attemptAutoplay);
      try { player?.destroy(); } finally { iframe.remove(); }
    };
  }, [videoId, replay, autoplay, readMedia, startPlayTimer, stopPlayTimer]);

  useEffect(() => {
    const frame = host.current?.querySelector('iframe');
    if (frame) frame.title = matchLabel ? `${matchLabel} video on YouTube`
      : replay ? 'Official FTC event broadcast on YouTube' : 'Official FTC event stream on YouTube';
  }, [matchLabel, replay, videoId]);

  useEffect(() => {
    if (seekRevision === handledRevision.current) return;
    handledRevision.current = seekRevision;
    playbackCommand.current?.(startSeconds ?? null);
  }, [seekRevision, startSeconds]);

  useEffect(() => {
    if (jumpLiveRevision === handledLiveRevision.current) return;
    handledLiveRevision.current = jumpLiveRevision;
    liveCommand.current?.();
  }, [jumpLiveRevision]);

  if (Platform.OS !== 'web') return (
    <View style={styles.controls}>
      <Text accessibilityRole="link" onPress={() => { void Linking.openURL(direct).catch(() => {}); }}
        style={[styles.link, { color: t.c.accentText }]}>Open on YouTube</Text>
      {onReturn && <Text accessibilityRole="button" onPress={onReturn} style={[styles.link, { color: t.c.accentText }]}>{returnLabel}</Text>}
    </View>
  );
  const showCaption = !compact || !!matchLabel;
  const showActions = showExternalLink || !!onReturn || !!onPopOut;
  return (
    <View style={styles.stream}>
      <div ref={shell} data-testid="official-stream-surface" style={{
        display: 'flex', flexDirection: 'column', minWidth: 0, borderRadius: 8, overflow: 'hidden', backgroundColor: '#111',
      }}
        onPointerEnter={(event) => { if (event.pointerType === 'touch') setTouch(true); else setPointing(true); }}
        onPointerLeave={() => setPointing(false)}
        onPointerDownCapture={(event) => {
          pointerIntent.current = true;
          setFocused(false);
          if (event.pointerType === 'touch') setTouch(true);
        }}
        onPointerUpCapture={() => { pointerIntent.current = false; }}
        onPointerCancelCapture={() => { pointerIntent.current = false; }}
        onKeyDownCapture={(event) => {
          pointerIntent.current = false;
          if (event.target instanceof HTMLElement && event.target.closest('[data-testid="ares-video-controls"]')) setFocused(true);
        }}
        onFocusCapture={(event) => {
          // A pointer click or the iframe's own focus must not pin ARES controls.
          if (!pointerIntent.current && event.target instanceof HTMLElement && event.target.matches(':focus-visible') &&
            event.target.closest('[data-testid="ares-video-controls"]')) setFocused(true);
        }}
        onBlurCapture={(event) => {
          if (!(event.relatedTarget instanceof HTMLElement) || !event.relatedTarget.closest('[data-testid="ares-video-controls"]')) setFocused(false);
        }}>
        <div ref={host} style={{
          width: '100%', minHeight: 200, maxHeight: fullscreen ? undefined : maxPlayerHeight,
          aspectRatio: fullscreen ? undefined : '16 / 9', flex: fullscreen ? '1 1 auto' : '0 0 auto', backgroundColor: '#111',
        }} />
        {mode !== 'native' && <div data-testid="ares-video-controls" role="group" aria-label="Video controls" style={{
          flexShrink: 0, boxSizing: 'border-box', height: 44, color: '#fff', backgroundColor: '#151515', padding: '0 5px',
          opacity: mode === 'custom' && (pointing || focused || touch) ? 1 : 0,
          pointerEvents: mode === 'custom' && (pointing || focused || touch) ? 'auto' : 'none',
        }}>
          <input type="range" aria-label="Video position" aria-valuetext={`${videoTimeLabel(draft ?? media.time)} of ${videoTimeLabel(media.duration)}`}
            min={0} max={Math.max(1, media.duration)} step={1} value={Math.min(media.duration, draft ?? media.time)}
            disabled={mode !== 'custom' || media.duration < 1}
            onPointerDown={(event) => {
              draggingSeek.current = true;
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
            onChange={(event) => {
              const time = Number(event.currentTarget.value);
              if (draggingSeek.current) setDraft(time);
              else playbackCommand.current?.(time);
            }}
            onPointerUp={(event) => {
              if (draggingSeek.current) playbackCommand.current?.(Number(event.currentTarget.value));
              draggingSeek.current = false;
              setDraft(null);
            }}
            onPointerCancel={() => { draggingSeek.current = false; setDraft(null); }}
            onBlur={() => { draggingSeek.current = false; setDraft(null); }}
            style={{ display: 'block', width: '100%', height: 12, margin: 0, accentColor: '#ff0033', cursor: 'pointer' }} />
          <div style={{ display: 'flex', height: 32, minWidth: 0, alignItems: 'center', gap: 1 }}>
            <StreamButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} disabled={mode !== 'custom'}
              onPress={() => {
                const active = current.current;
                if (!active) return;
                if (playing) active.pauseVideo();
                else { startPlayTimer(); active.playVideo(); }
              }} />
            <StreamButton icon={media.muted || media.volume === 0 ? 'volume-x' : 'volume-2'}
              label={media.muted || media.volume === 0 ? 'Unmute' : 'Mute'} disabled={mode !== 'custom'}
              onPress={() => {
                const active = current.current;
                if (!active) return;
                if (media.muted || media.volume === 0) {
                  if (media.volume === 0) active.setVolume(100);
                  active.unMute();
                  setMedia((previous) => ({ ...previous, volume: previous.volume || 100, muted: false }));
                } else {
                  active.mute();
                  setMedia((previous) => ({ ...previous, muted: true }));
                }
              }} />
            <input type="range" aria-label="Volume" min={0} max={100} step={1} value={media.muted ? 0 : media.volume} disabled={mode !== 'custom'}
              onChange={(event) => {
                const volume = Number(event.currentTarget.value);
                if (!current.current || !Number.isFinite(volume)) return;
                current.current.setVolume(volume);
                if (volume > 0) current.current.unMute();
                setMedia((previous) => ({ ...previous, volume, muted: false }));
              }}
              style={{ flex: '0 1 55px', minWidth: 21, height: 18, margin: '0 4px 0 0', accentColor: '#fff', cursor: 'pointer' }} />
            <span style={{
              minWidth: 0, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 11,
              color: '#eee', fontVariantNumeric: 'tabular-nums',
            }}>
              {media.duration > 0 ? `${videoTimeLabel(draft ?? media.time)} / ${videoTimeLabel(media.duration)}` : '—'}
            </span>
            {canFullscreen && <StreamButton icon={fullscreen ? 'minimize' : 'maximize'} label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              disabled={mode !== 'custom'} onPress={() => {
                if (document.fullscreenElement === shell.current) void document.exitFullscreen?.().catch(() => {});
                else void shell.current?.requestFullscreen?.().catch(() => {});
              }} />}
          </div>
        </div>}
      </div>
      {(showCaption || showActions) && <View style={styles.caption}>
        {showCaption && <Text style={[styles.note, { color: t.c.textMuted }]}>{matchLabel ?? (replay ? 'Event broadcast' : 'Official FIRST broadcast')}</Text>}
        {showActions && <View style={styles.controls}>
          {showExternalLink && <a href={direct} rel="noopener noreferrer" target="_blank" style={{ color: t.c.accentText, fontSize: 13, fontWeight: 600, paddingBlock: 7 }}>Open on YouTube</a>}
          {onReturn && <button type="button" onClick={onReturn} style={{
            border: 0, background: 'transparent', color: t.c.accentText,
            textDecoration: 'underline', fontSize: 13, fontWeight: 700, paddingBlock: 7, paddingInline: 2,
          }}>{returnLabel}</button>}
          {onPopOut && <button type="button" aria-label="Pop out" onClick={onPopOut} style={{
            border: 0, background: 'transparent', color: t.c.accentText,
            fontSize: 13, fontWeight: 700, paddingBlock: 7, paddingInline: 3, display: 'inline-flex', alignItems: 'center', gap: 5,
          }}><Feather name="external-link" size={14} color={t.c.accentText} aria-hidden />Pop out</button>}
        </View>}
      </View>}
      {stalled && !blocked && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>
        {showExternalLink ? 'The video hasn’t started. Press Play or open it on YouTube.' : 'The video hasn’t started. Press Play.'}
      </Text>}
      {blocked && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>Press Play to start the video.</Text>}
    </View>
  );
}

function StreamButton({ icon, label, onPress, disabled }: {
  icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void; disabled: boolean;
}) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onPress} style={{
      display: 'grid', placeItems: 'center', flex: '0 0 31px', width: 31, height: 32,
      padding: 0, border: 0, borderRadius: 4, background: 'transparent', color: '#fff', cursor: 'pointer',
    }}><Feather name={icon} size={17} color="#fff" aria-hidden /></button>
  );
}

const styles = StyleSheet.create({
  stream: { gap: 4 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  note: { fontSize: 12, lineHeight: 18 },
  link: { fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
