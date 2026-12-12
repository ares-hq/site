const VALID_ZONES = new Map<string, Intl.DateTimeFormat>();
const iso = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,7}))?)?(Z|[+-]\d\d:\d\d)?$/i;
function zoneClock(zone: string) {
  if (VALID_ZONES.has(zone)) return VALID_ZONES.get(zone) ?? null;
  try {
    const clock = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      second: '2-digit', hourCycle: 'h23',
    });
    if (VALID_ZONES.size < 32) VALID_ZONES.set(zone, clock);
    return clock;
  } catch {
    return null;
  }
}

function parseTime(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = iso.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, h, min, sec = '00', frac = '', offset] = match;
  const [year, month, day, hour, minute, second] = [y,m,d,h,min,sec].map(Number);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(wall).getUTCDate() !== day) return null;
  const offsetInstant = offset ? Date.parse(`${y}-${m}-${d}T${h}:${min}:${sec}.${frac.padEnd(3, '0').slice(0, 3)}${offset}`) : null;
  if (offsetInstant != null && !Number.isFinite(offsetInstant)) return null;
  return { wall, offset, instant: offsetInstant };
}

export function formatScheduleTime(value: string, timezone: string | null) {
  const parsed = parseTime(value);
  if (!parsed) return null;
  const options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  if (parsed.instant != null && timezone && zoneClock(timezone)) {
    return new Intl.DateTimeFormat('en', { ...options, timeZone: timezone, timeZoneName: 'short' }).format(new Date(parsed.instant));
  }
  const time = new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(parsed.wall));
  return `${time} · ${parsed.offset ? (parsed.offset.toUpperCase() === 'Z' ? 'UTC' : 'UTC' + parsed.offset) : 'event local time'}`;
}

