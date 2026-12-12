const ORIGINS = new Set(['https://dot.ares-bot.com', 'https://ares-dot-preview-git.pages.dev']);
const KINDS = new Set(['idea', 'bug', 'feedback']);
const MAX_BYTES = 8192;
const MAX_MESSAGE = 2000;
const DAY = 86400000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(status, error) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (status === 405) headers.Allow = 'POST';
  if (status === 429) headers['Retry-After'] = '60';
  return new Response(JSON.stringify(error ? { error } : { received: true }), { status, headers });
}

async function readSubmission(request) {
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return { overflow: true };
  if (!request.body) return {};
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });
  let size = 0, text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        return { overflow: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { value: JSON.parse(text + decoder.decode()) };
  } catch {
    return {};
  } finally { reader.releaseLock(); }
}

export async function onRequest({ request, env, allowedOrigins = ORIGINS }) {
  if (request.method !== 'POST') return reply(405, 'Method not allowed.');
  const origin = new URL(request.url).origin;
  if (!allowedOrigins.has(origin) || request.headers.get('origin') !== origin) return reply(403, 'This form only accepts feedback from ARES.');
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return reply(415, 'Use the ARES feedback form to submit.');
  const body = await readSubmission(request);
  if (body.overflow) return reply(413, 'Keep feedback under 2,000 characters.');
  const { id, category, message, website } = body.value ?? {};
  if (typeof id !== 'string' || !UUID.test(id) || !KINDS.has(category) || typeof message !== 'string' ||
      message.trim().length < 8 || message.trim().length > MAX_MESSAGE || website !== '') {
    return reply(400, 'Choose a category and enter 8 to 2,000 characters.');
  }
  if (!env?.ARES_FEEDBACK) return reply(503, 'Couldn’t confirm receipt. Your text is still here; try again.');
  const text = message.trim();
  const now = Date.now();
  try {
    const result = await env.ARES_FEEDBACK.prepare(`
      INSERT INTO feedback (id, category, message, received_ms)
      SELECT ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM (SELECT 1 FROM feedback WHERE received_ms >= ? LIMIT 12)) < 12
        AND (SELECT COUNT(*) FROM (SELECT 1 FROM feedback WHERE received_ms >= ? LIMIT 200)) < 200
      ON CONFLICT(id) DO NOTHING
    `).bind(id, category, text, now, now - 60000, now - DAY).run();
    if (result.meta.changes === 1) return reply(201);
    const prior = await env.ARES_FEEDBACK.prepare('SELECT category, message FROM feedback WHERE id = ? LIMIT 1').bind(id).first();
    if (prior?.category === category && prior?.message === text) return reply(200);
    if (prior) return reply(409, 'This submission ID was already used. Edit the text and try again.');
    return reply(429, 'The feedback inbox is busy. Try again later.');
  } catch {
    return reply(503, 'Couldn’t confirm receipt. Your text is still here; try again.');
  }
}
