import type { SupportedYear } from '@/api/utils/types';
import type { WatchEvent, WatchResult } from './model';

export type TabWatchTarget = { key: string; year: SupportedYear; event: WatchEvent };
type Change = { added: number; corrected: number };
type Alerts = 'off' | 'on' | 'unavailable';
export type TabWatchState = {
  target: TabWatchTarget;
  session: number;
  rows: WatchResult[];
  checkedAt: number | null;
  checking: boolean;
  failures: number;
  update: Change | null;
  alerts: Alerts;
  ended: boolean;
} | null;

const BASE_DELAY_MS = 60_000;

type Dependencies = {
  now: () => number;
  canPoll: (event: WatchEvent, now: number) => boolean;
  load: (target: TabWatchTarget) => Promise<WatchResult[]>;
  changes: (before: WatchResult[], after: WatchResult[]) => Change;
  notify: (target: TabWatchTarget, change: Change) => boolean;
  schedule: (fn: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel: (timer: ReturnType<typeof setTimeout>) => void;
};

export function createTabWatch(deps: Dependencies) {
  let state: TabWatchState = null;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dueAt: number | null = null;
  const listeners = new Set<() => void>();

  const clear = () => {
    if (timer !== null) deps.cancel(timer);
    timer = null;
    dueAt = null;
  };
  const update = (next: TabWatchState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  function schedule() {
    clear();
    if (!state || state.checking || state.ended || state.failures >= 3) return;
    const delay = BASE_DELAY_MS * 2 ** state.failures;
    dueAt = deps.now() + delay;
    timer = deps.schedule(() => { void check(); }, delay);
  }

  async function check() {
    if (!state || state.checking) return;
    clear();
    if (!deps.canPoll(state.target.event, deps.now())) {
      update({ ...state, ended: true });
      return;
    }
    const target = state.target;
    const current = revision;
    update({ ...state, checking: true });
    try {
      const rows = await deps.load(target);
      if (current !== revision || !state) return;
      const change = state.checkedAt === null ? null : deps.changes(state.rows, rows);
      const changed = change !== null && !!(change.added || change.corrected);
      let alerts = state.alerts;
      if (changed && alerts === 'on' && !deps.notify(target, change)) alerts = 'unavailable';
      update({
        ...state, rows, alerts, update: changed ? change : state.update, checkedAt: deps.now(), checking: false, failures: 0,
      });
    } catch {
      if (current === revision && state) update({ ...state, checking: false, failures: state.failures + 1 });
    } finally {
      if (current === revision) schedule();
    }
  }

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    start: (target: TabWatchTarget, snapshot?: { rows: WatchResult[]; checkedAt: number | null }) => {
      if (state?.target.key === target.key || !deps.canPoll(target.event, deps.now())) return;
      revision += 1;
      clear();
      update({
        target, session: revision, rows: snapshot?.rows ?? [], checkedAt: snapshot?.checkedAt ?? null, checking: false,
        failures: 0, update: null, alerts: 'off', ended: false,
      });
      // Use the on-page snapshot as a baseline rather than reloading it immediately.
      if (snapshot?.checkedAt) schedule();
      else void check();
    },
    stop: () => {
      revision += 1;
      clear();
      update(null);
    },
    check,
    catchUp: () => {
      if (dueAt !== null && deps.now() >= dueAt) void check();
    },
    setAlerts: (key: string, alerts: Alerts, session?: number) => {
      if (state?.target.key === key && (session === undefined || session === state.session)) update({ ...state, alerts });
    },
    dismissUpdate: () => {
      if (state) update({ ...state, update: null });
    },
  };
}
