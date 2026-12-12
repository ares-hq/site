import { supabase } from '@/api/dashboardInfo';
import { useTheme } from '@/components/shared/theme';
import {
  estimatedProgress, isFresh, ORACLE_RELEASES, parseOracleJobs, PROGRESS_LABEL, RUNS, shortDuration,
  type JobKey, type OracleJob,
} from '@/components/shared/oracleStatus';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

const JOB_LABEL = { idle: 'Idle', running: 'Running', waiting: 'Waiting', failed: 'Last run failed', unknown: 'Unavailable' };
const PROGRESS_FIELDS = 'progress_phase,events_attempted,events_total,events_solved,events_skipped';
const FIELDS = 'job,state,observed_at,next_run_at,started_at,finished_at,last_result,expected_seconds,release_tag,release_commit,installed_at';
type Snapshot = Partial<Record<JobKey, OracleJob>>;

export function OracleStatusPanel({ now }: { now: number }) {
  const t = useTheme();
  const [snapshot, setSnapshot] = useState<Snapshot>({});
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    let request: AbortController | null = null;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let retryProgressAt = 0;
    const hidden = () => Platform.OS === 'web' && typeof document !== 'undefined' && document.hidden;
    const poll = async () => {
      if (!current || request || hidden()) return;
      const controller = new AbortController();
      request = controller;
      timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const read = (fields: string) => supabase.from('oracle_pipeline_status')
          .select(fields).in('job', ['recent', 'full']).limit(2).abortSignal(controller.signal);
        const includeProgress = Date.now() >= retryProgressAt;
        let result = await read(includeProgress ? `${FIELDS},${PROGRESS_FIELDS}` : FIELDS);
        if (includeProgress && (result.error?.code === '42703' || result.error?.code === 'PGRST204')) {
          // The status feed can deploy before the optional counters migration.
          retryProgressAt = Date.now() + 60_000;
          result = await read(FIELDS);
        }
        if (current && !result.error) setSnapshot(parseOracleJobs(result.data));
      } catch {
        // Keep the last observation; the display explicitly marks it stale.
      } finally {
        clearTimeout(timeout);
        request = null;
        if (current) setLoading(false);
      }
    };
    void poll();
    const timer = setInterval(poll, 15_000);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', poll);
    }
    return () => {
      current = false;
      request?.abort();
      clearTimeout(timeout);
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', poll);
      }
    };
  }, []);

  const jobs = Object.values(snapshot).sort((a, b) => b.observedAt - a.observedAt);
  const latest = jobs[0];
  const link = latest?.releaseCommit ? `${ORACLE_RELEASES}/commit/${latest.releaseCommit}`
    : latest?.releaseTag ? `${ORACLE_RELEASES}/releases/tag/${latest.releaseTag}` : null;
  const installed = latest?.releaseTag
    ? `${latest.releaseTag}${latest.releaseCommit ? ` · ${latest.releaseCommit.slice(0, 7)}` : ''}`
    : 'Unavailable';

  const fmt = (time: number) => new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(time);

  return (
    <View style={[s.panel, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
      <View style={s.header}>
        <Text style={[s.heading, { color: t.c.text }]}>DB refreshes</Text>
        <Text style={[s.meta, { color: t.c.textFaint }]}>
          {loading ? 'Checking…' : latest ? `DB reported ${shortDuration((now - latest.observedAt) / 1000)} ago` : 'Live telemetry unavailable'}
        </Text>
      </View>
      {RUNS.map(({ key, label, schedule }) => {
        const job = snapshot[key];
        const fresh = !!job && isFresh(job, now);
        const estimate = job ? estimatedProgress(job, now) : null;
        const counts = job?.progress ?? null;
        const percent = counts && counts.total > 0 ? Math.round(counts.attempted / counts.total * 100) : null;
        const active = fresh && job.state === 'running';
        const last = job?.finishedAt ? `${job.lastResult === 'failed' ? 'Last failed' : job.lastResult === 'success' ? 'Last completed' : 'Last ended'} ${fmt(job.finishedAt)}` : null;
        const next = fresh && job.nextRunAt !== null ? job.nextRunAt : null;
        return (
          <View key={key} style={[s.row, { borderColor: t.c.hairline }]}>
            <View style={s.rowTop}>
              <Text style={[s.label, { color: t.c.text }]}>{label}</Text>
              <Text style={[s.label, { color: fresh && job.state === 'failed' ? t.c.danger : t.c.textMuted }]}>
                {fresh ? JOB_LABEL[job.state] : job ? 'Stale' : 'Unavailable'}
              </Text>
            </View>
            {active && <View style={s.run}>
              {counts && <>
                <Text style={[s.meta, { color: t.c.textMuted }]}>{PROGRESS_LABEL[counts.phase]}</Text>
                {percent !== null && <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={`${label}, OPR events checked`}
                  accessibilityValue={{ min: 0, max: counts.total, now: counts.attempted }}
                  aria-valuemin={0}
                  aria-valuemax={counts.total}
                  aria-valuenow={counts.attempted}
                  style={[s.track, { backgroundColor: t.c.hairline }]}
                >
                  <View style={[s.bar, { backgroundColor: t.c.accentText, width: `${percent}%` }]} />
                </View>}
                {counts.total > 0 && <Text style={[s.meta, { color: t.c.textMuted }]}>
                  {counts.attempted} of {counts.total} events checked · {counts.solved} solved · {counts.skipped} skipped
                </Text>}
              </>}
              <Text style={[s.meta, { color: t.c.textFaint }]}>
                {estimate ? estimate.remaining > 0 ? `Est. ${shortDuration(estimate.remaining)} left` : 'Still running · past the time estimate' :
                  job.startedAt ? `Elapsed ${shortDuration((now - job.startedAt) / 1000)}` : 'Starting'}
              </Text>
            </View>}
            <View style={s.details}>
              <Text style={[s.meta, { color: t.c.textMuted }]}>
                {next ? next > now ? `Next in ${shortDuration((next - now) / 1000)} · ${fmt(next)}` : 'Next run due · waiting for the DB' : `Scheduled: ${schedule}`}
              </Text>
              {last && <Text style={[s.meta, { color: t.c.textFaint }]}>{last}</Text>}
            </View>
          </View>
        );
      })}
      <View style={[s.row, s.release, { borderColor: t.c.hairline }]}>
        <Text style={[s.meta, { color: t.c.textFaint }]}>{latest && !isFresh(latest, now) ? 'Last reported release' : 'Installed release'}</Text>
        {link ? <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(link); }}>
          <Text style={[s.label, { color: t.c.accentText }]}>{installed} ↗</Text>
        </Pressable> : <Text style={[s.label, { color: t.c.textMuted }]}>{installed}</Text>}
        {!!latest?.installedAt && <Text style={[s.meta, { color: t.c.textFaint }]}>Updated {fmt(latest.installedAt)}</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, marginBottom: 16 },
  header: { paddingVertical: 13, flexDirection: 'row', flexWrap: 'wrap', gap: 7, justifyContent: 'space-between', alignItems: 'baseline' },
  heading: { fontSize: 16, fontWeight: '700' },
  row: { paddingVertical: 10, gap: 4, borderTopWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  meta: { fontSize: 12, fontVariant: ['tabular-nums'] },
  details: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 3 },
  run: { gap: 4, paddingVertical: 3 },
  track: { height: 5, overflow: 'hidden', borderRadius: 3 },
  bar: { height: '100%', borderRadius: 3 },
  release: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
});
