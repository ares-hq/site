import type { StreamAudioPlayer } from './multiEventWatchModel';

export type MultiPlayer = StreamAudioPlayer & { playVideo(): void; destroy(): void };
type Youtube = {
  Player: new (iframe: HTMLIFrameElement, options: { events: {
    onReady(event: { target: MultiPlayer }): void;
    onStateChange(event: { data: number }): void;
    onError(): void;
    onAutoplayBlocked(): void;
  } }) => MultiPlayer;
};
type Browser = Window & { YT?: Youtube; onYouTubeIframeAPIReady?: () => void };

const SCRIPT = 'https://www.youtube.com/iframe_api';
let pending: Promise<Youtube> | undefined;

/** One request for all tiles, reusing an already-loaded API or upstream script. */
export function loadMultiEventYouTube(): Promise<Youtube> {
  const browser = window as Browser;
  if (browser.YT?.Player) return Promise.resolve(browser.YT);
  if (pending) return pending;
  pending = new Promise<Youtube>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const script = existing ?? document.createElement('script');
    const previous = browser.onYouTubeIframeAPIReady;
    const finish = (api?: Youtube) => {
      window.clearTimeout(timer);
      script.removeEventListener('error', fail);
      if (browser.onYouTubeIframeAPIReady === ready) browser.onYouTubeIframeAPIReady = previous;
      if (api) resolve(api);
      else {
        if (!existing) script.remove();
        reject(new Error('YouTube API unavailable'));
      }
    };
    const fail = () => finish();
    const ready = () => {
      try { previous?.(); } finally { finish(browser.YT?.Player ? browser.YT : undefined); }
    };
    const timer = window.setTimeout(fail, 7000);
    browser.onYouTubeIframeAPIReady = ready;
    script.addEventListener('error', fail);
    if (!existing) {
      script.async = true;
      script.src = SCRIPT;
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
