import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { changedResults, eventWindow, localCalendarDay, postedResults, type WatchEvent } from './model';
import { createTabWatch } from './tabWatchCore';

const api = new ApiClient();
const onWeb = Platform.OS === 'web';

export function supportsBrowserAlerts() {
  return onWeb && typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window;
}

export function canWatchInTab(event: WatchEvent, now = Date.now()) {
  if (!event.timezone) return false;
  try {
    // Do not label an event live using the user's timezone as a fallback.
    new Intl.DateTimeFormat('en', { timeZone: event.timezone });
    return eventWindow(event, localCalendarDay(new Date(now), event.timezone)) === 'scheduled now';
  } catch {
    return false;
  }
}

export function watchKey(year: SupportedYear, code: string) {
  return `${year}:${code.toUpperCase()}`;
}

const watch = createTabWatch({
  now: () => Date.now(),
  canPoll: canWatchInTab,
  load: async ({ event, year }) => postedResults(await api.fetchMatches(year, encodeURIComponent(event.code))),
  changes: changedResults,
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
  if (!document.hidden) watch.catchUp();
}
function startWatching(...args: Parameters<typeof watch.start>) {
  if (!onWeb || typeof document === 'undefined') return;
  watch.start(...args);
  if (watch.getSnapshot() && !observing) {
    document.addEventListener('visibilitychange', visibilityChanged);
    observing = true;
  }
}
function stopWatching() {
  watch.stop();
  if (observing) {
    document.removeEventListener('visibilitychange', visibilityChanged);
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
