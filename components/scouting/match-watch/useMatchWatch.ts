import { ApiClient } from '@/api/utils/api-client';
import { SupportedYear } from '@/api/utils/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { changedResults, eventWindow, localCalendarDay, pollDelay, postedResults, WatchEvent, WatchResult } from './model';

const api = new ApiClient();

type Feed = {
  rows: WatchResult[];
  checkedAt: number | null;
  failureCount: number;
  update: { added: number; corrected: number } | null;
};

const unseen: Feed = { rows: [], checkedAt: null, failureCount: 0, update: null };

function isVisible() {
  if (Platform.OS === 'web') return typeof document !== 'undefined' && !document.hidden;
  return AppState.currentState === 'active';
}

export function useMatchWatch(year: SupportedYear, event: WatchEvent, enabled = true) {
  // The screen keys this hook by year and event. A separate sequence object
  // additionally ensures an unmounted request can never set state.
  const [feed, setFeed] = useState<Feed>(unseen);
  const [fetching, setFetching] = useState(false);
  const [visible, setVisible] = useState(isVisible);
  const [following, setFollowing] = useState(false);
  const [calendarDay, setCalendarDay] = useState(() => localCalendarDay(new Date(), event.timezone));
  const active = useRef(false);
  const pending = useRef(false);
  const window = eventWindow(event, calendarDay);

  useEffect(() => {
    active.current = true;
    const visibilityChanged = () => {
      setVisible(isVisible());
      setCalendarDay(localCalendarDay(new Date(), event.timezone));
    };
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', visibilityChanged);
      return () => { active.current = false; document.removeEventListener('visibilitychange', visibilityChanged); };
    }
    const sub = AppState.addEventListener('change', visibilityChanged);
    return () => { active.current = false; sub.remove(); };
  }, [event.timezone]);

  const check = useCallback(async () => {
    if (pending.current || !active.current) return;
    pending.current = true;
    setFetching(true);
    setCalendarDay(localCalendarDay(new Date(), event.timezone));
    try {
      const next = postedResults(await api.fetchMatches(year, encodeURIComponent(event.code)));
      if (!active.current) return;
      setFeed((previous) => {
        const change = previous.checkedAt === null ? null : changedResults(previous.rows, next);
        const update = change && (change.added || change.corrected) ? change : previous.update;
        return { rows: next, checkedAt: Date.now(), failureCount: 0, update };
      });
    } catch {
      if (active.current) setFeed((previous) => ({ ...previous, failureCount: previous.failureCount + 1 }));
    } finally {
      pending.current = false;
      if (active.current) setFetching(false);
    }
  }, [year, event.code, event.timezone]);

  useEffect(() => { if (enabled) void check(); }, [check, enabled]);

  const nextDelay = pollDelay(feed.failureCount);
  useEffect(() => {
    if (!enabled || !following || !visible || window !== 'scheduled now' || fetching || nextDelay === null) return;
    const timer = setTimeout(() => {
      const today = localCalendarDay(new Date(), event.timezone);
      setCalendarDay(today);
      if (isVisible() && eventWindow(event, today) === 'scheduled now') void check();
    }, nextDelay);
    return () => clearTimeout(timer);
  }, [check, enabled, event, following, fetching, nextDelay, visible, window]);

  return {
    feed, fetching, following, window, visible, check, setFollowing,
    dismissUpdate: () => setFeed((previous) => ({ ...previous, update: null })),
  };
}
