import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

type Preference = 'desktop-visible' | 'teams-expanded' | 'matches-expanded' | 'events-expanded';

// Preserve choices through shell remounts even when web storage is disabled or
// the app is running natively. Only explicit choices are saved.
const session = new Map<Preference, boolean>();

export function useSidebarPreference(key: Preference, fallback: boolean) {
  const [stored, setStored] = useState<boolean>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let value = session.get(key);
    if (Platform.OS === 'web') {
      try {
        const saved = window.localStorage.getItem('ares:sidebar:' + key);
        if (saved === 'true' || saved === 'false') value = saved === 'true';
      } catch {
        // The current tab still remembers the choice when storage is blocked.
      }
    }
    setStored(value);
    setReady(true);
  }, [key]);

  const save = useCallback((value: boolean) => {
    session.set(key, value);
    setStored(value);
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem('ares:sidebar:' + key, String(value));
      } catch {
        // A session-only choice is still usable.
      }
    }
  }, [key]);

  return [stored ?? fallback, save, ready] as const;
}
