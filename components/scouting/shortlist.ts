const PREFIX = 'ares:scoutsheet:shortlist:v1:';
export const SHORTLIST_NOTE_LIMIT = 180;
export const SHORTLIST_LIMIT = 24;

export type ShortlistEntry = { teamNumber: number; note: string; unavailable?: boolean };
export type ShortlistStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function shortlistKey(season: number, eventCode: string) {
  return PREFIX + season + ':' + encodeURIComponent(eventCode.trim().toUpperCase());
}

export function readShortlist(storage: ShortlistStorage | null, key: string): ShortlistEntry[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(key) ?? '[]');
    if (!Array.isArray(value)) return [];
    const seen = new Set<number>();
    const valid: ShortlistEntry[] = [];
    for (const entry of value) {
      if (entry && typeof entry === 'object' && Number.isSafeInteger(entry.teamNumber) &&
          entry.teamNumber > 0 && !seen.has(entry.teamNumber)) {
        seen.add(entry.teamNumber);
        valid.push({
          teamNumber: entry.teamNumber,
          note: typeof entry.note === 'string' ? entry.note.slice(0, SHORTLIST_NOTE_LIMIT) : '',
          ...(entry.unavailable === true ? { unavailable: true } : {}),
        });
        if (valid.length === SHORTLIST_LIMIT) break;
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveShortlist(storage: ShortlistStorage | null, key: string, entries: ShortlistEntry[]) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function moveShortlistEntry(entries: ShortlistEntry[], teamNumber: number, direction: -1 | 1) {
  const from = entries.findIndex((entry) => entry.teamNumber === teamNumber);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= entries.length) return entries;
  const reordered = [...entries];
  [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
  return reordered;
}

export function setShortlistAvailability(entries: ShortlistEntry[], teamNumber: number, unavailable: boolean) {
  return entries.map((entry) => entry.teamNumber === teamNumber ? { ...entry, unavailable } : entry);
}

export type ShortlistExportRow = ShortlistEntry & { teamName?: string };

function csvField(value: string | number = '') {
  const text = String(value);
  // Spreadsheet apps can interpret user/team-supplied text as a formula
  // even when the CSV field is quoted.
  const safe = /^(?:\s*[=+\-@]|[\t\r\n])/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function shortlistCsv(rows: ShortlistExportRow[], { season, eventCode }: { season: number; eventCode: string }) {
  const header = ['Season', 'Event', 'Pick', 'Team', 'Name', 'Availability', 'Note'];
  const records = rows.map((entry, i) => [
    season, eventCode, i + 1, entry.teamNumber, entry.teamName ?? '',
    entry.unavailable ? 'Unavailable' : 'Available', entry.note,
  ]);
  return [header, ...records].map((fields) => fields.map(csvField).join(',')).join('\r\n') + '\r\n';
}
