import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { officialTeamAvatar, TEAM_AVATAR_CATALOG_PATH } from '@/api/team-avatars';

let catalog: unknown = null;
let pending: Promise<void> | null = null;
let retryAfter = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => catalog;
const serverSnapshot = () => null;

function loadCatalog() {
  if (catalog || pending || Date.now() < retryAfter) return;
  pending = fetch(TEAM_AVATAR_CATALOG_PATH, { credentials: 'same-origin', signal: AbortSignal.timeout(7000) })
    .then(response => { if (!response.ok) throw new Error('Team avatars unavailable'); return response.json(); })
    .then(value => { catalog = value; listeners.forEach(listener => listener()); })
    .catch(() => { retryAfter = Date.now() + 5 * 60 * 1000; })
    .finally(() => { pending = null; });
}

/** Decorative next to the team name/number. Missing or broken artwork occupies no space. */
export function TeamAvatar({ teamNumber, size = 20, marginEnd = 0 }: { teamNumber?: number | null; size?: number; marginEnd?: number }) {
  const index = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [failed, setFailed] = useState<string | null>(null);
  const uri = officialTeamAvatar(index, teamNumber);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof teamNumber === 'number' && Number.isSafeInteger(teamNumber) && teamNumber > 0) loadCatalog();
  }, [teamNumber]);
  if (Platform.OS !== 'web' || !uri || uri === failed) return null;
  return <img src={uri} alt="" aria-hidden="true" data-team-avatar={teamNumber} width={size} height={size}
    loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false}
    onError={() => setFailed(uri)} style={{ display: 'block', flexShrink: 0, objectFit: 'contain', marginInlineEnd: marginEnd }} />;
}
