/* Explicit user opt-in only. This worker never caches API traffic, accounts,
 * third-party URLs, other event pages or telemetry. */
const origin = self.location.origin;
const indexName = 'ares-scout-offline-index-v1';
const prefix = 'ares-scout-offline-assets-v1-';
const indexRequest = origin + '/scouting/__offline-index';
const supported = ['ares-bot.com', 'dot.ares-bot.com', 'localhost', '127.0.0.1'].includes(self.location.hostname);
const assetPath = /^\/(?:_expo\/static\/js\/web\/[\w.-]+-[a-f0-9]{16,}\.js|assets\/[\w@./-]+\.[a-f0-9]{16,}\.(?:ttf|woff2?|png))$/i;
const fontPath = /\/assets\/[\w@./-]+\/(?:Feather|Ionicons|MaterialCommunityIcons)\.[a-f0-9]{16,}\.ttf/gi;
const htmlScript = /src=["'](\/_expo\/static\/js\/web\/entry-[a-f0-9]{16,}\.js)["']/i;
const route = (value) => {
  const url = new URL(value, origin);
  if (url.origin !== origin || !/^\/scouting\/ScoutSheet\/?$/.test(url.pathname)) return null;
  const code = url.searchParams.get('eventCode'), year = url.searchParams.get('season');
  return code && /^[A-Z0-9_-]{1,32}$/.test(code) && year && /^20[1-9][0-9]$/.test(year) ? { code, year, url } : null;
};
const index = async () => {
  const cache = await caches.open(indexName);
  const res = await cache.match(indexRequest);
  return res ? await res.json() : null;
};

async function fetchPublic(url, mime) {
  const response = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(12_000) });
  if (!response.ok || new URL(response.url).origin !== origin ||
    !mime.test(response.headers.get('content-type') ?? '')) throw new Error('Unexpected offline resource');
  return response;
}
async function save(value) {
  const incoming = route(value);
  if (!incoming) throw new Error('Invalid offline event');
  const page = await fetchPublic(incoming.url, /^text\/html\b/i);
  const html = await page.clone().text();
  const scriptPath = html.match(htmlScript)?.[1];
  if (!scriptPath || !assetPath.test(scriptPath)) throw new Error('Could not identify preview script');
  const script = await fetchPublic(origin + scriptPath, /javascript/i);
  const bundle = await script.clone().text();
  const fonts = Array.from(new Set(bundle.match(fontPath) ?? []))
    .filter((path) => assetPath.test(path)).slice(0, 3);
  const name = prefix + crypto.randomUUID();
  const cache = await caches.open(name);
  try {
    await Promise.all([cache.put(incoming.url, page), cache.put(origin + scriptPath, script)]);
    // Fonts are a presentation fallback, never a prerequisite for data.
    await Promise.allSettled(fonts.map(async (path) => {
      const font = await fetchPublic(origin + path, /font|octet-stream/i);
      await cache.put(origin + path, font);
    }));
    const published = await caches.open(indexName);
    await published.put(indexRequest, new Response(JSON.stringify({ name, code: incoming.code, year: incoming.year, page: incoming.url.href })));
  } catch (err) {
    await caches.delete(name);
    throw err;
  }
  // Only one event per origin. Do not touch any unrelated cache.
  await Promise.allSettled((await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name).map((key) => caches.delete(key)));
}
let pending = Promise.resolve();
if (supported) {
  self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
  self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
  self.addEventListener('message', (event) => {
    if (!event.source?.url || !event.ports[0]) return;
    const client = new URL(event.source.url);
    if (client.origin !== origin || !/^\/scouting\/ScoutSheet\/?$/.test(client.pathname)) return;
    const data = event.data;
    if (data?.action !== 'save' && data?.action !== 'clear') return;
    const task = pending.then(async () => {
      if (data.action === 'save') {
        await save(data.url);
      } else {
        await caches.delete(indexName);
        await Promise.allSettled((await caches.keys()).filter((key) => key.startsWith(prefix)).map((key) => caches.delete(key)));
      }
    });
    pending = task.catch(() => {});
    event.waitUntil(task.then(() => event.ports[0].postMessage('ok'), () => event.ports[0].postMessage('error')));
  });
  self.addEventListener('fetch', (event) => {
    const req = event.request, url = new URL(req.url);
    if (url.origin !== origin || req.method !== 'GET') return;
    const nav = req.mode === 'navigate' ? route(req.url) : null;
    if (!nav && !assetPath.test(url.pathname)) return;
    event.respondWith((async () => {
      try {
        const network = await fetch(req);
        if (network.ok || network.status < 500) return network;
        throw new Error('Unreachable');
      } catch (err) {
        const current = await index().catch(() => null);
        if (current?.name?.startsWith(prefix)) {
          const cache = await caches.open(current.name);
          if (nav) {
            if (nav.code === current.code && nav.year === current.year) {
              const saved = await cache.match(current.page);
              if (saved) return saved;
            }
          } else {
            const saved = await cache.match(req);
            if (saved) return saved;
          }
        }
        if (!nav) return Response.error();
        return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ScoutSheet offline</title><h1>ScoutSheet unavailable offline</h1><p>Reconnect or open the event you saved on this device.</p></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
  });
}
