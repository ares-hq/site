const VIDEO = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const EMBED_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);

export function youtubeVideoId(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 1024) return null;
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname;
  let videoId: string | null = null;
  if (host === 'youtu.be') {
    videoId = url.pathname.match(/^\/([a-z\d_-]{11})\/?$/i)?.[1] ?? null;
  } else if (YOUTUBE.has(host)) {
    if (url.pathname === '/watch' && url.searchParams.getAll('v').length === 1) videoId = url.searchParams.get('v');
    else videoId = url.pathname.match(/^\/(?:live|embed)\/([a-z\d_-]{11})\/?$/i)?.[1] ?? null;
  } else if (EMBED_HOSTS.has(host)) {
    videoId = url.pathname.match(/^\/embed\/([a-z\d_-]{11})\/?$/i)?.[1] ?? null;
  }
  return videoId && VIDEO.test(videoId) ? videoId : null;
}

export function videoTimeLabel(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  const h = Math.floor(n / 3600);
  const m = Math.floor(n / 60) % 60;
  const s = String(n % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export type MatchVideo = { videoId: string; startSeconds: number | null };

/** A FIRST match video may be its own clip, or a link to an exact point in the event broadcast. */
export function officialMatchVideo(input: unknown, broadcastId: string | null): MatchVideo | null {
  const videoId = youtubeVideoId(input);
  if (videoId === null || typeof input !== 'string') return null;
  const url = new URL(input);
  const offsets = [...url.searchParams.getAll('t'), ...url.searchParams.getAll('start')];
  const hashTime = new URLSearchParams(url.hash.slice(1)).getAll('t');
  offsets.push(...hashTime);
  if (offsets.length > 1) return null;
  let startSeconds: number | null = null;
  if (offsets.length === 1) {
    const time = offsets[0];
    const units = /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,5})s)?$/.exec(time);
    if (/^\d{1,5}$/.test(time)) startSeconds = Number(time);
    else if (time && units) startSeconds = 3600 * Number(units[1] ?? 0) + 60 * Number(units[2] ?? 0) + Number(units[3] ?? 0);
    if (startSeconds === null || startSeconds > 86400) return null;
  }
  // An unmarked link to the event's whole broadcast doesn't identify the match.
  if (videoId === broadcastId && startSeconds === null) return null;
  return { videoId, startSeconds };
}

type Row = Record<string, unknown>;
const row = (value: unknown): Row | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Row : null;

/** Accept specific video URLs from the exact FIRST event record, never its
 * website, a channel URL, a hand-entered string, or an arbitrary embed. */
export function officialStreamId(response: unknown, eventCode: string): string | null {
  const events = row(response)?.events;
  if (!Array.isArray(events)) return null;
  const event = events.map(row).find((item) =>
    typeof item?.code === 'string' && item.code.toUpperCase() === eventCode.toUpperCase());
  if (!event) return null;
  const main = youtubeVideoId(event.liveStreamUrl);
  if (main !== null) return main;
  if (!Array.isArray(event.webcasts)) return null;
  for (const value of event.webcasts) {
    const entry = row(value);
    const link = youtubeVideoId(typeof value === 'string' ? value : entry?.url);
    if (link !== null) return link;
  }
  return null;
}
