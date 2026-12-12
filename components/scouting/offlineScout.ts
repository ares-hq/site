import type { EventRegistration } from '../../api/event-registration-roster';

export type OfflineScheduleRow = { number: number; time: string | null; red: number[]; blue: number[] };
export type OfflineScoutSnapshot = {
  year: number; code: string; name: string; savedAt: number;
  registration: EventRegistration; schedule: OfflineScheduleRow[] | null;
};

const STORE = 'ares:scout-offline:v1';
const CODE = /^[A-Z0-9_-]{1,32}$/;
const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function normalizeOfflineSchedule(value: unknown): OfflineScheduleRow[] | null {
  if (!Array.isArray(value) || value.length > 350) return null;
  const rows = new Map<number, OfflineScheduleRow>();
  for (const entry of value) {
    const row = object(entry);
    if (!row || !integer(row.matchNumber) || rows.has(row.matchNumber) || !Array.isArray(row.teams)) return null;
    const time = typeof row.startTime === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(row.startTime) ? row.startTime.slice(0, 16) : null;
    const red: number[] = [], blue: number[] = [];
    for (const team of row.teams) {
      const t = object(team);
      if (!t || !integer(t.teamNumber) || typeof t.station !== 'string') continue;
      if (/^red[1-3]$/i.test(t.station)) red.push(t.teamNumber);
      else if (/^blue[1-3]$/i.test(t.station)) blue.push(t.teamNumber);
    }
    rows.set(row.matchNumber, { number: row.matchNumber, time, red, blue });
  }
  return [...rows.values()].sort((a, b) => a.number - b.number);
}

export function decodeOfflineScout(raw: unknown): OfflineScoutSnapshot | null {
  const v = object(raw), reg = object(v?.registration);
  if (!v || !integer(v.year) || v.year < 2019 || v.year > 2099 || typeof v.code !== 'string' || !CODE.test(v.code) ||
    typeof v.name !== 'string' || !v.name.trim() || v.name.length > 250 || !integer(v.savedAt) ||
    !reg || reg.status !== 'listed' || !Array.isArray(reg.teams) || !reg.teams.length || reg.teams.length > 500 ||
    reg.total !== reg.teams.length) return null;
  const seen = new Set<number>();
  const teams: EventRegistration['teams'] = [];
  for (const r of reg.teams) {
    const t = object(r);
    if (!t || !integer(t.number) || seen.has(t.number) || typeof t.name !== 'string' || !t.name || t.name.length > 300) return null;
    seen.add(t.number);
    teams.push({ number: t.number, name: t.name });
  }
  let schedule: OfflineScheduleRow[] | null = null;
  if (Array.isArray(v.schedule) && v.schedule.length <= 350) {
    const nums = new Set<number>();
    const matches: OfflineScheduleRow[] = [];
    for (const r of v.schedule) {
      const m = object(r);
      if (!m || !integer(m.number) || nums.has(m.number) || !Array.isArray(m.red) || !Array.isArray(m.blue) ||
        m.red.length > 3 || m.blue.length > 3 || !m.red.every(integer) || !m.blue.every(integer) ||
        (m.time !== null && (typeof m.time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(m.time)))) return null;
      nums.add(m.number);
      matches.push({ number: m.number, time: m.time as string | null, red: m.red, blue: m.blue });
    }
    schedule = matches;
  } else if (v.schedule !== null) return null;
  return { year: v.year, code: v.code, name: v.name, savedAt: v.savedAt, registration: { status: 'listed', total: teams.length, teams }, schedule };
}

export function canSaveOfflineScout() {
  return typeof window !== 'undefined' &&
    ['ares-bot.com', 'dot.ares-bot.com', 'localhost', '127.0.0.1'].includes(window.location.hostname) &&
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof MessageChannel !== 'undefined';
}
export function readOfflineScout(year: number, code: string) {
  if (!canSaveOfflineScout()) return null;
  try {
    const data = decodeOfflineScout(JSON.parse(window.localStorage.getItem(STORE) ?? 'null'));
    return data?.year === year && data?.code === code.toUpperCase() ? data : null;
  } catch { return null; }
}
export const scoutOfflineHref = (year: number, code: string) =>
  '/scouting/ScoutSheet?' + new URLSearchParams({ season: String(year), eventCode: code }).toString();

async function sendOffline(action: 'save' | 'clear', url?: string) {
  if (!canSaveOfflineScout()) throw new Error('Offline mode is unavailable here.');
  const registration = await navigator.serviceWorker.register('/ares-scout-offline.js', { scope: '/scouting/' });
  const deadline = Date.now() + 5_000;
  while (!registration.active || registration.active.state !== 'activated') {
    if (Date.now() >= deadline) throw new Error('The offline browser worker did not start.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const cleanup = () => { channel.port1.close(); clearTimeout(timer); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('The offline copy did not finish.')); }, 28_000);
    channel.port1.onmessage = (event) => {
      cleanup();
      if (event.data === 'ok') resolve();
      else reject(new Error('The offline copy could not be saved.'));
    };
    registration.active!.postMessage({ action, url }, [channel.port2]);
  });
}
export async function storeOfflineScout(candidate: OfflineScoutSnapshot) {
  const snapshot = decodeOfflineScout(candidate);
  if (!snapshot) throw new Error('A complete verified roster is required.');
  await sendOffline('save', scoutOfflineHref(snapshot.year, snapshot.code));
  window.localStorage.setItem(STORE, JSON.stringify(snapshot));
  return snapshot;
}
export async function removeOfflineScout() {
  // Keep the separate alliance shortlist and pit notes intact.
  await sendOffline('clear');
  window.localStorage.removeItem(STORE);
}
