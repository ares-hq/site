const PREFIX = 'ares:scoutsheet:shortlist:v1:';
export const SHORTLIST_NOTE_LIMIT = 180;
export const SHORTLIST_LIMIT = 24;

export type ShortlistEntry = { teamNumber: number; note: string };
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
