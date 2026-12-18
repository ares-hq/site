import type { SupportedYear } from '@/api/utils/types';
import type { WatchEvent, WatchLedger, WatchResult } from './model';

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
  available: () => boolean;
  canPoll: (event: WatchEvent, now: number) => boolean;
  load: (target: TabWatchTarget) => Promise<WatchResult[]>;
  reconcile: (before: WatchLedger, after: WatchResult[]) => {rows:WatchResult[];ledger:WatchLedger;update:Change};
  pausedRead: (error: unknown) => boolean;
  notify: (target: TabWatchTarget, change: Change) => boolean;
  schedule: (fn: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel: (timer: ReturnType<typeof setTimeout>) => void;
};

export function createTabWatch(deps: Dependencies) {
  let state: TabWatchState = null;
  let ledger: WatchLedger = new Map();
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dueAt: number | null = null;
  const listeners = new Set<() => void>();

  const cancelTimer = () => {
    if (timer !== null) deps.cancel(timer);
    timer = null;
  };
  const clear = () => {
    cancelTimer();
    dueAt = null;
  };
  const update = (next: TabWatchState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  function syncAvailability() {
    cancelTimer();
    if (!state || state.checking || state.ended || dueAt === null || !deps.available()) return;
    if (!deps.canPoll(state.target.event, deps.now())) {
      clear();
      update({ ...state, ended:true });
      return;
    }
    const wait = dueAt - deps.now();
    if (wait <= 0) void check();
    else timer = deps.schedule(() => {
      timer = null;
      if (deps.available()) void check();
    },wait);
  }

  function schedule(immediate = false) {
    clear();
    if (!state || state.checking || state.ended || state.failures >= 3) return;
    dueAt = deps.now() + (immediate ? 0 : BASE_DELAY_MS * 2 ** state.failures);
    syncAvailability();
  }

  async function check() {
    if (!state || state.checking || !deps.available()) return;
    clear();
    if (!deps.canPoll(state.target.event, deps.now())) {
      update({ ...state, ended: true });
      return;
    }
    const target = state.target;
    const current = revision;
    let paused = false;
    update({ ...state, checking: true });
    try {
      const incoming = await deps.load(target);
      if (current !== revision || !state) return;
      if (!deps.available()) {
        paused = true;
        update({ ...state, checking:false });
        return;
      }
      const { rows, ledger: nextLedger, update: change } = deps.reconcile(ledger,incoming);
      ledger = nextLedger;
      const changed = state.checkedAt !== null && !!(change.added || change.corrected);
      const shouldNotify = changed && state.alerts === 'on';
      update({ ...state, rows, update: changed ? change : state.update, checkedAt: deps.now(), checking: false, failures: 0 });
      // Store the visible update first; this is only a browser-local mirror,
      // never a background push service or an independent notification poll.
      if (shouldNotify && state && revision === current && deps.available() && !deps.notify(target,change)) {
        update({ ...state, alerts:'unavailable' });
      }
    } catch (error) {
      if (current !== revision || !state) return;
      paused = deps.pausedRead(error) || !deps.available();
      update({ ...state, checking: false, failures: state.failures + (paused ? 0 : 1) });
    } finally {
      // A reconnect may have arrived while the interrupted read was still settling.
      if (current === revision) schedule(paused);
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
      const rows = snapshot?.rows ?? [];
      ledger = new Map(rows.map((row) => [row.id,row]));
      update({
        target, session: revision, rows, checkedAt: snapshot?.checkedAt ?? null, checking: false,
        failures: 0, update: null, alerts: 'off', ended: false,
      });
      // Preserve an existing snapshot as baseline to avoid redundant reads.
      schedule(snapshot?.checkedAt == null);
    },
    stop: () => {
      revision += 1;
      clear();
      ledger = new Map();
      update(null);
    },
    check,
    syncAvailability,
    setAlerts: (key: string, alerts: Alerts, session?: number) => {
      if (state?.target.key === key && (session === undefined || session === state.session)) update({ ...state, alerts });
    },
    dismissUpdate: () => {
      if (state) update({ ...state, update: null });
    },
  };
}
