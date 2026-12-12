// Cloudflare Worker, scoped to three exact paths on the production host.
import { onRequest as status } from '../functions/api/service-status.js';
import { onRequestGet as practice } from '../functions/api/practice-schedule.js';
import { onRequest as feedback } from '../functions/api/feedback.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== 'https://ares-bot.com') return new Response(null, {status: 404});
    if (url.pathname === '/api/service-status') return status({request});
    if (url.pathname === '/api/practice-schedule') {
      if (request.method !== 'GET') return new Response(null, {status: 405, headers: {allow: 'GET'}});
      return practice({request});
    }
    if (url.pathname === '/api/feedback') {
      if (request.method === 'HEAD') {
        const headers = {'cache-control': 'no-store'};
        try {
          await env.ARES_FEEDBACK.prepare('SELECT id FROM feedback LIMIT 0').all();
          return new Response(null, {status: 204, headers: {...headers, 'x-ares-feedback': 'ready'}});
        } catch {
          return new Response(null, {status: 503, headers});
        }
      }
      return feedback({request, env, allowedOrigins: new Set(['https://ares-bot.com'])});
    }
    // Cloudflare's practice route must accept a query string; suffixes keep going to Pages.
    return fetch(request);
  },
};
