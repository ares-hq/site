const ORIGIN = 'https://ftc-events.firstinspires.org';
const LIMIT = 800_000;

function hasClass(attributes, name) {
  const attr = /\bclass\s*=\s*["']([^"']*)["']/i.exec(attributes);
  return !!attr?.[1].split(/\s+/).includes(name);
}

export function parsePracticePage(html, year) {
  if (typeof html !== 'string' || html.length > LIMIT) return null;
  const table = /<tbody\b[^>]*\bid=["']match-results["'][^>]*>([\s\S]*?)<\/tbody>/i.exec(html);
  if (!table) {
    // FIRST also renders a dedicated no-schedule page without its table.
    return /has not yet reported any Practice schedule or match result data|no Practice match(es| schedule) (have been|has been) (scheduled|published)/i.test(html) ? [] : null;
  }
  const seen = new Set(), matches = [];
  for (const [, content] of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...content.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
    const head = cells.find(([, attrs]) => hasClass(attrs, 'match-number-link'))?.[2];
    const match = head && /^\s*Practice\s+(\d{1,4})(?=\s|<)/i.exec(head);
    if (!match) continue;
    const number = Number(match[1]);
    if (!number || seen.has(number) || matches.length >= 350) return null;
    seen.add(number);
    const text = head.replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|#x[aA]0|#160);/gi, ' ').replace(/\s+/g, ' ');
    const timeLabel = /\b(?:1[0-2]|[1-9]):[0-5][0-9] [AP]M\b/i.exec(text)?.[0].toUpperCase() ?? null;
    const dateLabel = /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?:1[0-2]|[1-9])\/(?:3[01]|[12]\d|[1-9])\b/.exec(text)?.[0];
    const teams = { red: [], blue: [] };
    for (const [, attrs, body] of cells) {
      const color = hasClass(attrs, 'lightred') ? 'red' : hasClass(attrs, 'lightblue') ? 'blue' : null;
      const link = /\bhref=["']\/(\d{4})\/team\/(\d{1,8})["']/i.exec(body);
      if (!color || !link || link[1] !== String(year)) continue;
      const team = Number(link[2]);
      if (team > 0 && teams[color].length < 3 && !teams[color].includes(team)) teams[color].push(team);
    }
    matches.push({ number, timeKind: /\bactual-start-time\b/i.test(head) ? 'actual' : 'scheduled', timeLabel: timeLabel ? [dateLabel, timeLabel].filter(Boolean).join(' · ') : null, ...teams });
  }
  if (!matches.length && /match-number-link/i.test(table[1])) return null;
  return matches.sort((a, b) => a.number - b.number);
}

async function boundedHtml(response) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, html = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return html + decoder.decode();
      size += value.byteLength;
      if (size > LIMIT) return null;
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

const json = (status, value, cache = 'no-store') => Response.json(value, {
  status, headers: { 'cache-control': cache, 'x-content-type-options': 'nosniff' },
});
export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  const code = params.get('code');
  const year = params.get('year');
  if (!code || !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code) ||
      !year || !/^20(?:19|[2-9]\d)$/.test(year)) return json(400, { error: 'Invalid event' });
  const timer = new AbortController();
  const timeout = setTimeout(() => timer.abort(), 6500);
  try {
    const response = await fetch(`${ORIGIN}/${year}/${code}/practice`, {
      signal: timer.signal, redirect: 'manual', headers: { accept: 'text/html' },
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 60, '300-599': 0 } },
    });
    if (response.status === 404) return json(200, { matches: [] }, 'public, max-age=60');
    const html = await boundedHtml(response);
    const matches = html === null ? null : parsePracticePage(html, year);
    return matches === null ? json(502, { error: 'Practice schedule unavailable' }) :
      json(200, { matches }, 'public, max-age=60');
  } catch {
    return json(502, { error: 'Practice schedule unavailable' });
  } finally {
    clearTimeout(timeout);
  }
}
