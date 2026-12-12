export const RUNS = [
  { key: 'recent', label: 'Recent events', schedule: 'Every 15 min' },
  { key: 'full', label: 'Full season', schedule: 'Daily around 04:00 UTC' },
] as const;

export const OBSERVATION_MAX_AGE_MS = 90_000;
export const ORACLE_RELEASES = 'https://github.com/ares-hq/ares';
export type JobKey = typeof RUNS[number]['key'];
export type JobState = 'idle' | 'running' | 'waiting' | 'failed' | 'unknown';
export const PROGRESS_LABEL = {
  starting: 'Preparing the run',
  solving: 'Calculating event OPR',
  prior: 'Checking earlier events',
  verifying: 'Verifying results',
  publishing: 'Publishing results',
  completed: 'Event calculations complete',
  failed: 'Run stopped',
} as const;
export type ProgressPhase = keyof typeof PROGRESS_LABEL;
export type OprProgress = {
  phase: ProgressPhase; attempted: number; total: number; solved: number; skipped: number;
};
export type OracleJob = {
  job: JobKey;
  state: JobState;
  observedAt: number;
  nextRunAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  lastResult: 'success' | 'failed' | null;
  expectedSeconds: number | null;
  releaseTag: string | null;
  releaseCommit: string | null;
  installedAt: number | null;
  progress: OprProgress | null;
};

function timestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value)) return null;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : null;
}

function parseProgress(row: Record<string, unknown>): OprProgress | null {
  const { progress_phase: phase, events_attempted: attempted, events_total: total,
    events_solved: solved, events_skipped: skipped } = row;
  const validCount = (v: unknown): v is number =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 10_000;
  if (typeof phase !== 'string' || !Object.hasOwn(PROGRESS_LABEL, phase) ||
      !validCount(attempted) || !validCount(total) || !validCount(solved) || !validCount(skipped) ||
      attempted > total || attempted !== solved + skipped) return null;
  return { phase: phase as ProgressPhase, attempted, total, solved, skipped };
}

export function parseOracleJobs(raw: unknown): Partial<Record<JobKey, OracleJob>> {
  const out: Partial<Record<JobKey, OracleJob>> = {};
  if (!Array.isArray(raw)) return out;
  for (const row of raw) {
    if (!row || (row.job !== 'recent' && row.job !== 'full')) continue;
    const job: JobKey = row.job;
    const observedAt = timestamp(row.observed_at);
    if (observedAt === null || (out[job]?.observedAt ?? -1) >= observedAt) continue;
    const state: JobState = ['idle', 'running', 'waiting', 'failed'].includes(row.state) ? row.state : 'unknown';
    const estimate = row.expected_seconds;
    out[job] = {
      job, observedAt, state,
      nextRunAt: timestamp(row.next_run_at),
      startedAt: timestamp(row.started_at),
      finishedAt: timestamp(row.finished_at),
      lastResult: row.last_result === 'success' || row.last_result === 'failed' ? row.last_result : null,
      expectedSeconds: Number.isInteger(estimate) && estimate >= 5 && estimate <= 3600 ? estimate : null,
      releaseTag: typeof row.release_tag === 'string' && /^build-\d{1,12}$/.test(row.release_tag) ? row.release_tag : null,
      releaseCommit: typeof row.release_commit === 'string' && /^[a-f0-9]{40}$/.test(row.release_commit) ? row.release_commit : null,
      installedAt: timestamp(row.installed_at),
      progress: parseProgress(row),
    };
  }
  return out;
}

export function isFresh(row: OracleJob, now: number) {
  const age = now - row.observedAt;
  return age >= -15_000 && age < OBSERVATION_MAX_AGE_MS;
}

export function estimatedProgress(row: OracleJob, now: number) {
  if (!isFresh(row, now) || row.state !== 'running') return null;
  if (!row.startedAt || !row.expectedSeconds || row.startedAt > now) return null;
  const elapsed = (now - row.startedAt) / 1000;
  return {
    percent: Math.min(95, Math.floor(elapsed / row.expectedSeconds * 100)),
    remaining: Math.max(0, Math.ceil(row.expectedSeconds - elapsed)),
  };
}

export function shortDuration(seconds: number) {
  const n = Math.max(0, Math.ceil(seconds));
  const min = Math.floor(n / 60);
  if (n >= 3600) return `${Math.floor(min / 60)}h ${min % 60}m`;
  return min ? `${min}m ${n % 60}s` : `${n}s`;
}
