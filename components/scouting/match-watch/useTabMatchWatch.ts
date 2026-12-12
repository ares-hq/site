import type { SupportedYear } from '@/api/utils/types';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { reconcileWatchResults, venueWindow, type WatchEvent } from './model';
import { canReadWatchSource, PausedWatchRead, readWatchMatches } from './matchWatchSource';
import { createTabWatch } from './tabWatchCore';

const onWeb = Platform.OS === 'web';

export function supportsBrowserAlerts() {
  return onWeb && typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window;
}

export function canWatchInTab(event: WatchEvent, now = Date.now()) {
  return venueWindow(event,new Date(now)) === 'scheduled now';
}

export function watchKey(year: SupportedYear, code: string) {
  return `${year}:${code.toUpperCase()}`;
}

const watch = createTabWatch({
  now: () => Date.now(),
  available: canReadWatchSource,
  canPoll: canWatchInTab,
  load: ({ event, year }) => readWatchMatches(year,event.code),
  reconcile: reconcileWatchResults,
  pausedRead: (error) => error instanceof PausedWatchRead,
  schedule: setTimeout,
  cancel: clearTimeout,
  notify: ({ event, key }, { added, corrected }) => {
    if (!supportsBrowserAlerts() || Notification.permission !== 'granted') return false;
    const details = [
      added > 0 ? `${added} new result${added === 1 ? '' : 's'}` : '',
      corrected > 0 ? `${corrected} score correction${corrected === 1 ? '' : 's'}` : '',
    ].filter(Boolean).join(' · ');
    try {
      // One notification per batch; an unread alert for the same event can be replaced.
      const notification = new Notification(event.name, { body: details, tag: `ares-match-watch:${key}` });
      notification.onclick = () => window.focus();
      return true;
    } catch {
      // Many mobile browsers expose Notification but require a service worker.
      return false;
    }
  },
});

// An in-memory watcher intentionally outlives the route, not the document.
// The listener is only attached when the user starts explicitly following.
let observing = false;
function visibilityChanged() {
  watch.syncAvailability();
}
function startWatching(...args: Parameters<typeof watch.start>) {
  if (!onWeb || typeof document === 'undefined') return;
  watch.start(...args);
  if (watch.getSnapshot() && !observing) {
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('online',visibilityChanged);
    window.addEventListener('offline',visibilityChanged);
    observing = true;
  }
}
function stopWatching() {
  watch.stop();
  if (observing) {
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('online',visibilityChanged);
    window.removeEventListener('offline',visibilityChanged);
    observing = false;
  }
}

export async function enableBrowserAlerts(key: string) {
  const state = watch.getSnapshot();
  if (state?.target.key !== key) return;
  if (!supportsBrowserAlerts()) { watch.setAlerts(key, 'unavailable', state.session); return; }
  try {
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    watch.setAlerts(key, permission === 'granted' ? 'on' : 'unavailable', state.session);
  } catch {
    watch.setAlerts(key, 'unavailable', state.session);
  }
}

const serverSnapshot = () => null;
export function useTabMatchWatch() {
  return {
    state: useSyncExternalStore(watch.subscribe, watch.getSnapshot, serverSnapshot),
    startWatching,
    stopWatching,
    refresh: watch.check,
    dismissUpdate: watch.dismissUpdate,
    disableAlerts: (key: string) => watch.setAlerts(key, 'off'),
  };
}
