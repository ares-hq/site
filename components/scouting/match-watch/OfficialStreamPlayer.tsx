import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

type Player = {
  playVideo(): void;
  unMute(): void;
  setVolume(volume: number): void;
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
    const embedParams = new URLSearchParams({ enablejsapi: '1', controls: '1', playsinline: '1', origin: window.location.origin });
    if (requestedOffset.current != null) embedParams.set('start', String(requestedOffset.current));
    source.search = embedParams.toString();
    iframe.src = source.href;
    element.appendChild(iframe);

    const attemptAutoplay = () => {
      if (!autoplay || disposed || autoplayTried || !current.current || document.visibilityState !== 'visible' || latestVisibility <= 0.5) return;
      autoplayTried = true;
      observer?.disconnect();
      current.current.setVolume(100);
      current.current.unMute();
      startPlayTimer();
      current.current.playVideo();
    };
    if (autoplay && typeof IntersectionObserver !== 'undefined') {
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
    const jump = (seconds: number) => current.current?.seekTo(seconds, true);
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
      // YouTube controls are present from first paint. Don't reload a viewer
      // who already started playback merely because the API handshake failed.
      if (queued !== null) setFallbackSource(queued === 'live');
    };
    void loadApi().then((youtube) => {
      if (disposed) return;
      handshake = window.setTimeout(fallback, 6500);
      player = new youtube.Player(iframe, { events: {
        onReady: ({ target }) => {
          if (disposed || fellBack) return;
          window.clearTimeout(handshake);
          current.current = target;
          if (queued === 'live') jumpLive();
          else if (queued !== null) jump(queued);
          queued = null;
          attemptAutoplay();
        },
        onStateChange: ({ data }) => {
          if (disposed || !current.current) return;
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
  }, [videoId, replay, autoplay, startPlayTimer, stopPlayTimer]);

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
      <div ref={host} style={{ width: '100%', minHeight: 200, maxHeight: maxPlayerHeight, aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 8, backgroundColor: '#111' }} />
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
        {showExternalLink ? 'The video hasn’t started. Try playing in the video, or open it on YouTube.' : 'The video hasn’t started. Press play in the video.'}
      </Text>}
      {blocked && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>Press play in the video to start.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  stream: { gap: 4 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  note: { fontSize: 12, lineHeight: 18 },
  link: { fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
