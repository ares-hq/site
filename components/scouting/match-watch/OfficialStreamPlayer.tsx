import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { videoTimeLabel } from './officialStream';

type Player = {
  playVideo(): void;
  pauseVideo(): void;
  unMute(): void;
  setVolume(volume: number): void;
  getDuration(): number;
  getCurrentTime(): number;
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
type Playback = 'loading' | 'ready' | 'playing' | 'buffering' | 'fallback';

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

export default function OfficialStreamPlayer({ videoId, replay = false, maxPlayerHeight, startSeconds, seekRevision = 0, matchLabel, onReturn, returnLabel, compact = false, playbackOffsetRef, onPopOut }: {
  videoId: string; replay?: boolean; maxPlayerHeight?: number; startSeconds?: number | null; seekRevision?: number; matchLabel?: string;
  onReturn?: () => void; returnLabel?: string; compact?: boolean; playbackOffsetRef?: RefObject<(() => number | null) | null>; onPopOut?: () => void;
}) {
  const t = useTheme();
  const host = useRef<HTMLDivElement>(null);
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
  const [state, setState] = useState<Playback>('loading');
  const [blocked, setBlocked] = useState(false);
  const [stalled, setStalled] = useState(false);
  const playTimer = useRef<number | undefined>(undefined);
  const useNativeControls = useRef<(() => void) | null>(null);
  const requestedOffset = useRef(startSeconds);
  const handledRevision = useRef(seekRevision);
  const playbackCommand = useRef<((seconds: number | null) => void) | null>(null);
  const stopPlayTimer = useCallback(() => { window.clearTimeout(playTimer.current); playTimer.current = undefined; }, []);
  const startPlayTimer = useCallback(() => {
    stopPlayTimer();
    setStalled(false);
    playTimer.current = window.setTimeout(() => setStalled(true), 8500);
  }, [stopPlayTimer]);
  const [focus, setFocus] = useState(false);
  const [timeline, setTimeline] = useState({ current: 0, duration: 0 });
  const draft = useRef<number | null>(null);
  const [scrubbed, setScrubbed] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const direct = `https://www.youtube.com/watch?v=${videoId}${startSeconds == null ? '' : `&t=${startSeconds}s`}`;

  useEffect(() => {
    const element = host.current;
    if (!element || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return;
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
      if (disposed || autoplayTried || !current.current || document.visibilityState !== 'visible' || latestVisibility <= 0.5) return;
      autoplayTried = true;
      observer?.disconnect();
      current.current.setVolume(100);
      current.current.unMute();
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

    function setFallbackSource() {
      const params = new URLSearchParams({ controls: '1', playsinline: '1' });
      if (requestedOffset.current != null) params.set('start', String(requestedOffset.current));
      source.search = params.toString();
      iframe.src = source.href;
    }
    const jump = (seconds: number) => {
      current.current?.seekTo(seconds, true);
      draft.current = null;
      setScrubbing(false);
      setTimeline((previous) => ({ ...previous, current: previous.duration > 0 ? Math.min(previous.duration, seconds) : seconds }));
    };
    let queued: number | null = null;
    playbackCommand.current = (seconds) => {
      requestedOffset.current = seconds;
      if (fellBack) setFallbackSource();
      else if (current.current) jump(seconds ?? 0);
      else queued = seconds ?? 0;
    };

    const fallback = () => {
      if (disposed || fellBack) return;
      fellBack = true;
      stopPlayTimer();
      setStalled(false);
      current.current = null;
      autoplayTried = true;
      observer?.disconnect();
      // The fallback keeps the provider's own controls, without claiming ARES can control playback.
      setFallbackSource();
      setState('fallback');
    };
    useNativeControls.current = fallback;
    void loadApi().then((youtube) => {
      if (disposed) return;
      handshake = window.setTimeout(fallback, 6500);
      player = new youtube.Player(iframe, { events: {
        onReady: ({ target }) => {
          if (disposed || fellBack) return;
          window.clearTimeout(handshake);
          current.current = target;
          setState('ready');
          if (queued !== null) { jump(queued); queued = null; }
          attemptAutoplay();
        },
        onStateChange: ({ data }) => {
          if (disposed || !current.current) return;
          if (data === 1) {
            autoplayTried = true;
            stopPlayTimer();
            setStalled(false);
            setBlocked(false);
            setState('playing');
          } else if (data === 3) {
            if (playTimer.current === undefined) startPlayTimer();
            setState('buffering');
          } else if (data === 0 || data === 2) {
            stopPlayTimer();
            setStalled(false);
            setState('ready');
          } else if (data === 5 || data === -1) setState('ready');
        },
        onAutoplayBlocked: () => {
          if (!disposed && current.current) { stopPlayTimer(); setStalled(false); setBlocked(true); setState('ready'); }
        },
        onError: () => {
          if (!disposed) { window.clearTimeout(handshake); fallback(); }
        },
      } });
    }).catch(fallback);

    return () => {
      disposed = true;
      stopPlayTimer();
      useNativeControls.current = null;
      playbackCommand.current = null;
      current.current = null;
      window.clearTimeout(handshake);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', attemptAutoplay);
      try { player?.destroy(); } finally { iframe.remove(); }
    };
  }, [videoId, replay, startPlayTimer, stopPlayTimer]);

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
    if (state === 'loading' || state === 'fallback') return;
    const update = () => {
      if (!current.current || document.visibilityState !== 'visible' || draft.current !== null) return;
      const duration = current.current.getDuration();
      const seconds = current.current.getCurrentTime();
      if (!Number.isFinite(duration) || duration < 1 || !Number.isFinite(seconds)) return;
      setTimeline((prev) => {
        const next = { duration: Math.floor(duration), current: Math.max(0, Math.min(Math.floor(duration), Math.floor(seconds))) };
        return prev.duration === next.duration && prev.current === next.current ? prev : next;
      });
    };
    update();
    const tick = state === 'playing' || state === 'buffering' ? window.setInterval(update, 1000) : undefined;
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(tick); document.removeEventListener('visibilitychange', update); };
  }, [state, videoId]);
  function seek(seconds: number) {
    if (!current.current || !Number.isFinite(seconds) || timeline.duration < 1) return;
    const next = Math.max(0, Math.min(timeline.duration, seconds));
    current.current.seekTo(next, true);
    setTimeline((previous) => ({ ...previous, current: next }));
    setScrubbed(true);
  }

  if (Platform.OS !== 'web') return (
    <View style={styles.controls}>
      <Text accessibilityRole="link" onPress={() => { void Linking.openURL(direct).catch(() => {}); }}
        style={[styles.link, { color: t.c.accentText }]}>Open on YouTube</Text>
      {onReturn && <Text accessibilityRole="button" onPress={onReturn} style={[styles.link, { color: t.c.accentText }]}>{returnLabel}</Text>}
    </View>
  );
  const playing = state === 'playing';
  const pause = playing || state === 'buffering';
  return (
    <View style={styles.stream}>
      <div ref={host} style={{ width: '100%', minHeight: 200, maxHeight: maxPlayerHeight, aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 8, backgroundColor: '#111' }} />
      <View style={styles.caption}>
        {(!compact || matchLabel) && <Text style={[styles.note, { color: t.c.textMuted }]}>{matchLabel ?? (replay ? 'Event broadcast' : 'Official FIRST broadcast')}</Text>}
        <a href={direct} rel="noopener noreferrer" target="_blank" style={{ color: t.c.accentText, fontSize: 13, fontWeight: 600, paddingBlock: 6 }}>Open on YouTube</a>
      </View>
      {state !== 'fallback' && timeline.duration > 0 && (
        <View style={styles.scrubber}>
          <input type="range" aria-label="Video position" aria-valuetext={`${videoTimeLabel(timeline.current)} of ${videoTimeLabel(timeline.duration)}`}
            min={0} max={timeline.duration} step={1} value={timeline.current}
            onPointerDown={(event) => {
              draft.current = Number(event.currentTarget.value);
              event.currentTarget.setPointerCapture?.(event.pointerId);
              setScrubbing(true);
            }}
            onChange={(event) => {
              const value = Number(event.currentTarget.value);
              if (draft.current !== null) {
                draft.current = value;
                setTimeline((previous) => ({ ...previous, current: value }));
              } else seek(value);
            }}
            onPointerUp={(event) => {
              if (draft.current === null) return;
              draft.current = null;
              setScrubbing(false);
              seek(Number(event.currentTarget.value));
            }}
            onPointerCancel={() => {
              draft.current = null;
              setScrubbing(false);
              const seconds = current.current?.getCurrentTime();
              if (typeof seconds === 'number' && Number.isFinite(seconds)) {
                setTimeline((previous) => ({ ...previous, current: Math.max(0, Math.min(previous.duration, Math.floor(seconds))) }));
              }
            }}
            style={{ flex: 1, minWidth: 90, height: 26, margin: 0, accentColor: '#d93545', cursor: scrubbing ? 'grabbing' : 'pointer' }} />
          <Text style={[styles.note, { color: t.c.textMuted, fontVariant: ['tabular-nums'] }]}>
            {videoTimeLabel(timeline.current)} / {videoTimeLabel(timeline.duration)}
          </Text>
        </View>
      )}
      <View style={styles.controls}>
      {state !== 'fallback' && (
        <button type="button" disabled={state === 'loading'} style={{
          alignSelf: 'flex-start', minHeight: 44, minWidth: 44, paddingInline: 6,
          border: `1px solid ${focus ? t.c.accent : 'transparent'}`,
          backgroundColor: focus ? t.c.accentSoft : 'transparent', color: t.c.accentText,
          borderRadius: 4, fontWeight: 700, fontSize: 13, opacity: state === 'loading' ? 0.65 : 1,
        }} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onClick={() => {
          if (pause) current.current?.pauseVideo();
          else {
            current.current?.setVolume(100);
            current.current?.unMute();
            startPlayTimer();
            current.current?.playVideo();
          }
        }}>
          {state === 'loading' ? 'Loading video…' : pause ? 'Pause' : 'Play with sound'}
        </button>
      )}
      {(onReturn || (!matchLabel && !replay && scrubbed)) && <button type="button" onClick={onReturn ?? (() => {
        current.current?.loadVideoById(videoId);
        setScrubbed(false);
      })} style={{
        minHeight: 44, border: 0, background: 'transparent', color: t.c.accentText,
        textDecoration: 'underline', fontSize: 13, fontWeight: 700, paddingInline: 6,
      }}>{onReturn ? returnLabel : 'Back to live feed'}</button>}
      {onPopOut && <button type="button" aria-label="Pop out" onClick={onPopOut} style={{
        minHeight: 44, minWidth: 44, border: 0, background: 'transparent', color: t.c.accentText,
        fontSize: 13, fontWeight: 700, paddingInline: 6, display: 'inline-flex', alignItems: 'center', gap: 5,
      }}><Feather name="external-link" size={14} color={t.c.accentText} aria-hidden />Pop out</button>}
      </View>
      {stalled && !blocked && (
        <View style={styles.caption}>
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>The video hasn’t started. You can open it on YouTube instead.</Text>
          <button type="button" onClick={() => useNativeControls.current?.()} style={{
            border: 0, background: 'transparent', color: t.c.accentText,
            minHeight: 30, paddingInline: 5, fontSize: 12, textDecoration: 'underline',
          }}>Use YouTube controls</button>
        </View>
      )}
      {state === 'fallback' && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>Using YouTube’s player. If the video is unavailable here, open it on YouTube.</Text>}
      {blocked && state === 'ready' && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>Autoplay was blocked. Choose Play with sound to start.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  stream: { gap: 4 },
  scrubber: { flexDirection: 'row', columnGap: 8, alignItems: 'center' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  note: { fontSize: 12, lineHeight: 18 },
  link: { fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
