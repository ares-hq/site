import { supabaseAnonKey, supabaseUrl } from '../../api/publicSupabase.js';

const STUDIO = 'https://studio.ares-bot.com/';
const LIMIT = 1024;
const TIMEOUT = 5200;

function result(health, detail, started) {
  return { health, detail, responseMs: started == null ? null : Math.max(0, Math.round(performance.now() - started)) };
}

async function withTimeout(check) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      check(controller.signal),
      new Promise(resolve => {
        timer = setTimeout(() => {
          resolve(result('unknown', 'Server-side check timed out', null));
          controller.abort();
        }, TIMEOUT);
      }),
    ]);
  } catch {
    return result('unknown', 'Could not verify from the status checker', null);
  } finally {
    clearTimeout(timer);
  }
}

async function readSmallJson(response) {
  if (!response.body || !response.headers.get('content-type')?.includes('application/json')) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let body = '', bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      bytes += value.byteLength;
      if (bytes > LIMIT) return null;
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function reachable(start, detail) {
  const ms = Math.round(performance.now() - start);
  return { health: ms > 4_000 ? 'degraded' : 'operational', detail: ms > 4_000 ? detail + ' (slow)' : detail, responseMs: ms };
}

export async function checkApi(transport = fetch, clock = new Date()) {
  const start = performance.now();
  return withTimeout(async signal => {
    // Align with the backend season boundary (August) without accepting a URL or year from callers.
    const year = clock.getUTCFullYear() - (clock.getUTCMonth() < 7 ? 1 : 0);
    const url = new URL('/rest/v1/season_' + year + '?select=teamNumber&limit=1', supabaseUrl);
    const response = await transport(url.href, {
      method: 'GET', signal, redirect: 'manual', cache: 'no-store',
      headers: { apikey: supabaseAnonKey, authorization: 'Bearer ' + supabaseAnonKey, accept: 'application/json' },
    });
    if (response.status >= 500) return result('down', 'API query returned HTTP ' + response.status, start);
    if (response.status === 401 || response.status === 403) return result('unknown', 'Public API probe was denied', start);
    if (!response.ok) return result('unknown', 'API query returned HTTP ' + response.status, start);
    const rows = await readSmallJson(response);
    if (!Array.isArray(rows) || rows.length !== 1 || !Number.isSafeInteger(rows[0]?.teamNumber) || rows[0].teamNumber <= 0)
      return result('unknown', 'Expected public team record was not returned', start);
    return reachable(start, 'Read a public team record');
  });
}

function accessRedirect(location) {
  try {
    if (!location) return false;
    const url = new URL(location, STUDIO);
    return url.protocol === 'https:' &&
      (url.hostname.endsWith('.cloudflareaccess.com') || url.origin === new URL(STUDIO).origin) &&
      url.pathname.startsWith('/cdn-cgi/access/');
  } catch {
    return false;
  }
}

export async function checkStudio(transport = fetch) {
  const start = performance.now();
  return withTimeout(async signal => {
    const response = await transport(STUDIO, { method: 'GET', signal, redirect: 'manual', cache: 'no-store' });
    void response.body?.cancel().catch(() => {});
    if (response.status >= 500) return result('down', 'Studio host returned HTTP ' + response.status, start);
    if (response.status === 401 || response.status === 403 ||
        (response.status >= 300 && response.status < 400 && accessRedirect(response.headers.get('location'))))
      return reachable(start, 'Sign-in gateway responded; Studio requires access');
    if (response.ok) return reachable(start, 'Studio host responded; sign-in not checked');
    return result('unknown', 'Unexpected Studio response (HTTP ' + response.status + ')', start);
  });
}

export async function onRequest({ request }) {
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, allow: 'GET' } });
  const [api, studio] = await Promise.all([checkApi(), checkStudio()]);
  return Response.json({ version: 1, api, studio }, { headers });
}
