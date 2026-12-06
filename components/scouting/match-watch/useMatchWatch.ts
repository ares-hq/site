import type { SupportedYear } from '@/api/utils/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { pollDelay, reconcileWatchResults, venueWindow, type WatchEvent, type WatchLedger, type WatchResult } from './model';
import { PausedWatchRead, readWatchMatches, watchNetworkOnline, watchPageVisible } from './matchWatchSource';

type Feed = {
  rows: WatchResult[];
  checkedAt: number | null;
  failureCount: number;
  update: { added: number; corrected: number } | null;
  ledger: WatchLedger;
};

const unseen: Feed = { rows: [], checkedAt: null, failureCount: 0, update: null, ledger:new Map() };

function isVisible() {
  return Platform.OS === 'web' ? watchPageVisible() : AppState.currentState === 'active';
}

export function useMatchWatch(year: SupportedYear, event: WatchEvent, enabled = true) {
  const [feed, setFeed] = useState<Feed>(unseen);
  const [fetching, setFetching] = useState(false);
  const [visible, setVisible] = useState(isVisible);
  const [online, setOnline] = useState(watchNetworkOnline);
  const [following, setFollowing] = useState(false);
  const [window, setWindow] = useState(() => venueWindow(event));
  const active = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    active.current = true;
    const availabilityChanged = () => {
      setVisible(isVisible());
      setOnline(watchNetworkOnline());
      setWindow(venueWindow(event));
    };
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange',availabilityChanged);
      globalThis.window.addEventListener('online',availabilityChanged);
      globalThis.window.addEventListener('offline',availabilityChanged);
      return () => {
        active.current = false;
        document.removeEventListener('visibilitychange',availabilityChanged);
        globalThis.window.removeEventListener('online',availabilityChanged);
        globalThis.window.removeEventListener('offline',availabilityChanged);
      };
    }
    const sub = AppState.addEventListener('change',availabilityChanged);
    return () => { active.current = false; sub.remove(); };
  }, [event]);

  const check = useCallback(async () => {
    if (pending.current || !active.current || !isVisible() || !watchNetworkOnline()) return;
    pending.current = true;
    setFetching(true);
    setWindow(venueWindow(event));
    try {
      const next = await readWatchMatches(year,event.code);
      if (!active.current || !isVisible()) return;
      setFeed((previous) => {
        const { rows,ledger,update:change } = reconcileWatchResults(previous.ledger,next);
        const update = previous.checkedAt !== null && (change.added || change.corrected) ? change : previous.update;
        return { rows, ledger, checkedAt: Date.now(), failureCount: 0, update };
      });
    } catch (error) {
      if (active.current && !(error instanceof PausedWatchRead)) {
        setFeed((previous) => ({ ...previous, failureCount:previous.failureCount+1 }));
      }
    } finally {
      pending.current = false;
      if (active.current) setFetching(false);
    }
  }, [year,event]);

  useEffect(() => {
    // Opening a snapshot performs one visible read. Only an opted-in watch
    // polls on its event window; refocusing a historical result isn't a poll.
    if (enabled && visible && online && !fetching && feed.checkedAt === null && !feed.failureCount) void check();
  }, [check,enabled,feed.checkedAt,feed.failureCount,fetching,online,visible]);

  const nextDelay = pollDelay(feed.failureCount);
  useEffect(() => {
    if (!enabled || !following || !visible || !online || window !== 'scheduled now' || fetching || nextDelay === null) return;
    const timer = setTimeout(() => {
      const current = venueWindow(event);
      setWindow(current);
      if (isVisible() && watchNetworkOnline() && current === 'scheduled now') void check();
    },nextDelay);
    return () => clearTimeout(timer);
  }, [check,enabled,event,following,fetching,nextDelay,online,visible,window]);

  return {
    feed, fetching, following, window, visible, online, check, setFollowing,
    dismissUpdate: () => setFeed((previous) => ({ ...previous, update:null })),
  };
}
