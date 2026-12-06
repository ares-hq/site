import { useTheme } from '@/components/shared/theme';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

type Player = {
  playVideo(): void;
  pauseVideo(): void;
  unMute(): void;
  setVolume(volume: number): void;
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

export default function OfficialStreamPlayer({ videoId, replay = false, maxPlayerHeight }: { videoId: string; replay?: boolean; maxPlayerHeight?: number }) {
  const t = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const current = useRef<Player | null>(null);
  const [state, setState] = useState<Playback>('loading');
  const [blocked, setBlocked] = useState(false);
  const [focus, setFocus] = useState(false);
  const direct = `https://www.youtube.com/watch?v=${videoId}`;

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
    source.search = new URLSearchParams({ enablejsapi: '1', controls: '0', playsinline: '1', origin: window.location.origin }).toString();
    iframe.src = source.href;
    element.appendChild(iframe);

    const attemptAutoplay = () => {
      if (disposed || autoplayTried || !current.current || document.visibilityState !== 'visible' || latestVisibility <= 0.5) return;
      autoplayTried = true;
      observer?.disconnect();
      current.current.setVolume(100);
      current.current.unMute();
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

    const fallback = () => {
      if (disposed || fellBack) return;
      fellBack = true;
      current.current = null;
      autoplayTried = true;
      observer?.disconnect();
      // The fallback keeps the provider's own controls, without claiming ARES can control playback.
      source.search = 'controls=1&playsinline=1';
      iframe.src = source.href;
      setState('fallback');
    };
    void loadApi().then((youtube) => {
      if (disposed) return;
      handshake = window.setTimeout(fallback, 6500);
      player = new youtube.Player(iframe, { events: {
        onReady: ({ target }) => {
          if (disposed || fellBack) return;
          window.clearTimeout(handshake);
          current.current = target;
          setState('ready');
          attemptAutoplay();
        },
        onStateChange: ({ data }) => {
          if (disposed || !current.current) return;
          if (data === 1) {
            autoplayTried = true;
            setBlocked(false);
            setState('playing');
          } else if (data === 3) setState('buffering');
          else if (data === 0 || data === 2 || data === 5 || data === -1) setState('ready');
        },
        onAutoplayBlocked: () => {
          if (!disposed && current.current) { setBlocked(true); setState('ready'); }
        },
        onError: () => {
          if (!disposed) { window.clearTimeout(handshake); fallback(); }
        },
      } });
    }).catch(fallback);

    return () => {
      disposed = true;
      current.current = null;
      window.clearTimeout(handshake);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', attemptAutoplay);
      try { player?.destroy(); } finally { iframe.remove(); }
    };
  }, [videoId, replay]);

  if (Platform.OS !== 'web') return (
    <Text accessibilityRole="link" onPress={() => { void Linking.openURL(direct).catch(() => {}); }}
      style={[styles.link, { color: t.c.accentText }]}>{replay ? 'Open event broadcast on YouTube' : 'Open official stream on YouTube'}</Text>
  );
  const playing = state === 'playing';
  const pause = playing || state === 'buffering';
  return (
    <View style={styles.stream}>
      <div ref={host} style={{ width: '100%', minHeight: 200, maxHeight: maxPlayerHeight, aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 8, backgroundColor: '#111' }} />
      <View style={styles.caption}>
        <Text style={[styles.note, { color: t.c.textMuted }]}>{replay ? 'Event broadcast · Recording availability varies' : 'Official FIRST stream · May be offline or a replay'}</Text>
        <a href={direct} rel="noopener noreferrer" target="_blank" style={{ color: t.c.accentText, fontSize: 13, fontWeight: 600, paddingBlock: 6 }}>Open on YouTube</a>
      </View>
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
            current.current?.playVideo();
          }
        }}>
          {state === 'loading' ? 'Loading video…' : pause ? 'Pause' : 'Play with sound'}
        </button>
      )}
      {blocked && state === 'ready' && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: t.c.textMuted }]}>Autoplay was blocked. Choose Play with sound to start.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  stream: { gap: 4 },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 },
  note: { fontSize: 12, lineHeight: 18 },
  link: { fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
