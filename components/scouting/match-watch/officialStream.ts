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
