import { useCallback, useEffect, useRef, useState } from 'react';

// Keep transient navigation choices in this tab, not in the URL or account.
const memory = new Map<string, unknown>();
const PREFIX = 'ares:view:v1:';
const LIMIT = 80;

export function useTabViewState<T>(key: string, fallback: T, decode: (raw: unknown, fallback: T) => T) {
  const defaults = useRef({ fallback, decode });
  defaults.current = { fallback, decode };
  const current = useRef<{ key: string; value: T } | null>(null);
  const [snapshot, setSnapshot] = useState<{ key: string; value: T } | null>(null);

  useEffect(() => {
    if (current.current?.key === key) return;
    const initial = defaults.current;
    let raw = memory.get(key);
    if (raw === undefined && typeof window !== 'undefined') {
      try {
        const stored = window.sessionStorage.getItem(PREFIX + key);
        if (stored !== null) raw = JSON.parse(stored);
      } catch { /* Storage isn't available in every browser mode. */ }
    }
    current.current = { key, value: initial.decode(raw, initial.fallback) };
    setSnapshot(current.current);
  }, [key]);

  const setValue = useCallback((update: T | ((previous: T) => T)) => {
    const previous = current.current?.key === key ? current.current.value : defaults.current.fallback;
    const value = typeof update === 'function' ? (update as (previous: T) => T)(previous) : update;
    current.current = { key, value };
    if (!memory.has(key) && memory.size >= LIMIT) {
      const oldest = memory.keys().next().value;
      if (oldest !== undefined) memory.delete(oldest);
    }
    memory.set(key, value);
    if (typeof window !== 'undefined') {
      try { window.sessionStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* in-memory fallback */ }
    }
    setSnapshot(current.current);
  }, [key]);
  const restored = snapshot?.key === key;
  return [restored ? snapshot.value : fallback, setValue, restored] as const;
}
