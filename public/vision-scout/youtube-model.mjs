const ID = /^[A-Za-z0-9_-]{11}$/;
const ACTIONS = ['Pickup', 'Scoring attempt', 'Handoff', 'Defense', 'Camera cut', 'Other'];
export { ACTIONS };
export const MAX_REVIEW_END = 43200;
export const MAX_REPLAY_START = 86400;
export function proposedReviewWindow(at) {
  return Number.isSafeInteger(at) && at >= 0 && at <= MAX_REVIEW_END - 5
    ? {start:at,end:Math.min(MAX_REVIEW_END,at+150)} : null;
}

export function youtubeSource(value) {
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const path = url.pathname.split('/').filter(Boolean);
    const web = ['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname);
    const id = url.hostname === 'youtu.be' && path.length === 1 ? path[0]
      : web && path.length === 1 && path[0] === 'watch' && url.searchParams.getAll('v').length === 1 ? url.searchParams.get('v')
      : web && path.length === 2 && ['live','shorts','embed'].includes(path[0]) ? path[1] : null;
    if (!ID.test(id ?? '')) return null;
    const ts = url.searchParams.get('t') ?? url.searchParams.get('start') ?? '';
    const parts = ts.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    const start = parts ? Number(parts[1] ?? 0)*3600 + Number(parts[2] ?? 0)*60 + Number(parts[3] ?? 0) : 0;
    return { id, url:'https://www.youtube.com/watch?v=' + id, start:Number.isSafeInteger(start) && start <= MAX_REPLAY_START ? start : 0 };
  } catch { return null; }
}
export function reviewInput(data) {
  const source = youtubeSource(data?.url);
  const { start, end } = data ?? {};
  if (!source || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 0 || end > MAX_REVIEW_END || end-start < 5 || end-start > 180) return null;
  return { source, start, end };
}
export function verifiedShape(response, bounds) {
  if (response?.status && response.status !== 'completed') return null;
  const output = response?.steps?.filter(s=>s?.type==='model_output').at(-1)?.content;
  const body = Array.isArray(output) ? output.filter(s=>s?.type==='text' && typeof s.text==='string').map(s=>s.text).join('').trim()
    : typeof response?.output_text==='string' ? response.output_text.trim() : '';
  if (!body || body.length>20000) return null;
  try {
    const result=JSON.parse(body);
    if (!['clear','partial','not_visible'].includes(result.visibility) || !Array.isArray(result.moments)) return null;
    const notes = result.visibility==='not_visible' ? [] : result.moments.slice(0,18).flatMap(m=>{
      if (!Number.isSafeInteger(m?.offset) || m.offset<0 || m.offset>bounds.end-bounds.start ||
        !ACTIONS.includes(m.action) || !['Red','Blue','Unknown'].includes(m.alliance) ||
        typeof m.evidence!=='string' || !m.evidence.trim() || m.evidence.length>180) return [];
      return [{ at:bounds.start+m.offset, action:m.action, alliance:m.alliance, evidence:m.evidence.trim() }];
    }).sort((a,b)=>a.at-b.at);
    return { visibility:result.visibility, notes:notes.filter((m,i)=>!notes.slice(0,i).some(n=>m.at===n.at&&m.action===n.action&&m.alliance===n.alliance)) };
  } catch { return null; }
}
