import type { EventSchedule, SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  asTeamNumber, formatScheduleTime, inspectSchedule, nextUp, scheduleChange, scheduleTeams, type ScheduledMatch,
} from './nextUpModel';
import { canShowNextMatch } from './model';

type Props = { code: string; season: SupportedYear; eventName?: string; teamNumber?: number; schedule: EventSchedule; shared?: { feed: Feed; loading: boolean; qualFailed: boolean; playoffFailed: boolean; refresh: () => void } };
type Feed = {
  qual: ScheduledMatch[] | null;
  playoff: ScheduledMatch[] | null;
  timezone: string | null;
};
const BASE = 'https://api.ares-bot.com/functions/v1/first';
const INITIAL_LOAD = { scope: '', feed: null, loading: false } as {
  scope: string; feed: Feed | null; loading: boolean; qualFailed?: boolean; playoffFailed?: boolean;
};

function getStorage() {
  try {
    return Platform.OS === 'web' && typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

async function loadFeed(code: string, season: SupportedYear, timezone: string | null, signal: AbortSignal): Promise<Feed> {
  const raw = async (path: string): Promise<unknown> => {
    try {
      const apiKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      const headers = apiKey ? { apikey: apiKey } : undefined;
      const res = await fetch(`${BASE}/${season}/${path}`, { signal, headers });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };
  const [qual, playoff] = await Promise.all([
    raw(`schedule/${encodeURIComponent(code)}/qual/hybrid`),
    raw(`schedule/${encodeURIComponent(code)}/playoff/hybrid`),
  ]);
  return { qual: inspectSchedule(qual, 'qual'), playoff: inspectSchedule(playoff, 'playoff'), timezone };
}

export function EventNextUp({ code: rawCode, season, eventName, teamNumber, schedule, shared }: Props) {
  const t = useTheme();
  const code = rawCode.trim().toUpperCase();
  const validCode = /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code);
  const timezone = typeof schedule.timezone === 'string' ? schedule.timezone : null;
  const scope = `${season}:${code}`;
  const storageKey = `ares:next-up:v1:${scope}`;
  const [expanded, setExpanded] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(Date.now);
  const available = validCode && canShowNextMatch(schedule, new Date(now));
  const [data, setData] = useState(INITIAL_LOAD);
  const [draft, setDraft] = useState('');
  const [follow, setFollow] = useState<{ scope: string; number: number | null }>({ scope: '', number: null });
  const fixedTeam = asTeamNumber(teamNumber);
  const followed = fixedTeam ?? (follow.scope === scope ? follow.number : null);
  const feed = shared ? shared.feed : data.scope === scope ? data.feed : null;
  const loading = expanded && (shared ? shared.loading : data.scope !== scope || data.loading);
  const usingShared = !!shared;

  useEffect(() => {
    if (!available || fixedTeam) return;
    const storage = getStorage();
    let saved: number | null = null;
    try { saved = asTeamNumber(storage?.getItem(storageKey)); } catch { /* private storage can deny reads */ }
    setFollow({ scope, number: saved });
    setDraft('');
  }, [available, scope, storageKey, fixedTeam]);

  useEffect(() => {
    if (usingShared || !expanded || !available) return;
    let ignore = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14_000);
    setData((previous) => ({ scope, feed: previous.scope === scope ? previous.feed : null, loading: true }));
    void loadFeed(code, season, timezone, controller.signal).then((next) => {
      if (!ignore) setData(previous => ({ scope, feed: {
        ...next, qual: next.qual ?? (previous.scope === scope ? previous.feed?.qual ?? null : null),
        playoff: next.playoff ?? (previous.scope === scope ? previous.feed?.playoff ?? null : null),
      }, loading: false, qualFailed: next.qual === null, playoffFailed: next.playoff === null }));
    }).finally(() => clearTimeout(timeout));
    return () => {
      ignore = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [available, code, expanded, refresh, scope, season, timezone, usingShared]);

  useEffect(() => {
    if (!available) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [available]);

  const matches = useMemo(() => [...(feed?.qual ?? []), ...(feed?.playoff ?? [])], [feed]);
  const teams = useMemo(() => scheduleTeams(matches), [matches]);
  const choices = useMemo(() => {
    const q = draft.trim().toLowerCase();
    if (!q) return [];
    return teams.filter((team) => team.name.toLowerCase().includes(q) || String(team.number).includes(q)).slice(0, 6);
  }, [draft, teams]);
  const selected = followed ? teams.find((team) => team.number === followed) : null;
  const result = followed ? nextUp(matches, followed, feed?.timezone ?? null, now) : null;
  const scheduleSnapshot = useRef<{ scope: string; match: ScheduledMatch } | null>(null);
  const [change, setChange] = useState<{ scope: string; matchKey: string; from: string } | null>(null);
  const followScope = `${scope}:${followed ?? ''}`;
  const currentMatch = result && 'match' in result ? result.match : null;
  useEffect(() => {
    // Compare on successful schedule reads, not timer ticks or transient loading.
    if (!expanded || loading || !feed || !currentMatch) return;
    const previous = scheduleSnapshot.current;
    if (previous?.scope === followScope) {
      const delta = scheduleChange(previous.match, currentMatch, feed.timezone);
      if (delta?.from) setChange({ scope: followScope, matchKey: currentMatch.key, from: delta.from });
      else if (previous.match.key !== currentMatch.key) setChange(null);
    }
    scheduleSnapshot.current = { scope: followScope, match: currentMatch };
  }, [currentMatch, expanded, feed, followScope, loading]);

  const anyFeed = feed && (feed.qual !== null || feed.playoff !== null);
  const missing = feed ? (feed.qual === null || (shared ? shared.qualFailed : data.qualFailed) ? 'Qualification' : feed.playoff === null || (shared ? shared.playoffFailed : data.playoffFailed) ? 'Playoff' : null) : null;
  const canFollow = asTeamNumber(draft);
  const setTeam = (team: number | null) => {
    setFollow({ scope, number: team });
    const storage = getStorage();
    try {
      if (team == null) storage?.removeItem(storageKey);
      else storage?.setItem(storageKey, String(team));
    } catch { /* Keep the in-page selection when storage is unavailable. */ }
    setDraft('');
  };

  if (!available) return null;
  const buttonTitle = fixedTeam ? `Team ${fixedTeam}` : followed ? `Following ${followed}` : 'Choose team';
  const eventContext = eventName ? ` at ${eventName}` : '';
  return (
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} accessibilityLabel={`Next match${eventContext}: ${buttonTitle}`}
        onPress={() => setExpanded((value) => !value)}
        style={({ pressed }) => [styles.titleButton, { backgroundColor: pressed ? t.c.surfaceHover : t.c.surface }]}>
        <Feather name="clock" size={15} color={t.c.textMuted} />
        <Text style={[t.font.bodyStrong, styles.flex, { color: t.c.text }]}>Next match</Text>
        <Text style={[t.font.caption, { color: t.c.accentText }]}>{buttonTitle}</Text>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={t.c.textMuted} />
      </Pressable>

      {expanded && (
        <View style={[styles.body, { borderTopColor: t.c.hairline }]}>
          {!!followed && (
            <View style={styles.controlRow}>
              <Text style={[t.font.bodyStrong, styles.flex, { color: t.c.text }]} numberOfLines={1}>
                Team {followed}{selected?.name ? ` · ${selected.name}` : ''}
              </Text>
              {!fixedTeam && <Pressable accessibilityRole="button" onPress={() => setTeam(null)} style={styles.textBtn}>
                <Text style={[t.font.caption, { color: t.c.accentText }]}>Unfollow</Text>
              </Pressable>}
            </View>
          )}
          <View accessibilityLiveRegion="polite" style={styles.status}>
            {loading && !anyFeed ? (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>Loading official schedules…</Text>
            ) : !anyFeed ? (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>The schedule feed is unavailable. Try refreshing.</Text>
            ) : !matches.length ? (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>No matches have been published for this event yet.</Text>
            ) : result == null ? (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>Choose a team.</Text>
            ) : 'match' in result ? (
              <>
                <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{result.match.label}</Text>
                {result.match.scheduled ? (
                  <Text style={[t.font.small, { color: t.c.textMuted }]}>
                    Scheduled: {formatScheduleTime(result.match.scheduled, feed?.timezone ?? null)}
                  </Text>
                ) : <Text style={[t.font.small, { color: t.c.textMuted }]}>Start time hasn’t been posted.</Text>}
                {change?.scope === followScope && change.matchKey === result.match.key && (
                  <Text style={[t.font.small, { color: t.c.textMuted }]}>Schedule updated · previously {change.from}</Text>
                )}
                {result.kind === 'scheduled-time-passed' && (
                  <Text style={[t.font.small, { color: t.c.textMuted }]}>Scheduled time passed; no start or result is posted.</Text>
                )}
                {result.kind === 'time-unverified' && result.match.scheduled && (
                  <Text style={[t.font.small, { color: t.c.textMuted }]}>The venue time couldn’t be compared to the current time.</Text>
                )}
              </>
            ) : (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>
                {result.kind === 'unknown-team' ? 'This team isn’t on the published schedules.' : 'No upcoming matches on the published schedules.'}
              </Text>
            )}
          </View>
          {anyFeed && !!missing && (
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>{missing} schedule unavailable; results may be incomplete.</Text>
          )}

          <View style={styles.controlRow}>
            {!fixedTeam && <><TextInput accessibilityLabel={followed ? 'Change followed team' : 'Team to follow'} value={draft}
              placeholder={followed ? 'Change team' : 'Team number or name'} placeholderTextColor={t.c.textFaint}
              onChangeText={setDraft} maxLength={55}
              onSubmitEditing={() => { if (canFollow) setTeam(canFollow); }}
              style={[t.font.small, styles.input, { color: t.c.text, borderColor: t.c.border, backgroundColor: t.c.field }]}
            />
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canFollow }}
              disabled={!canFollow} onPress={() => { if (canFollow) setTeam(canFollow); }}
              style={[styles.action, { borderColor: t.c.border, opacity: canFollow ? 1 : 0.5 }]}>
              <Text style={[t.font.caption, { color: t.c.accentText }]}>Set team</Text>
            </Pressable></>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading }}
              accessibilityLabel="Refresh schedule" onPress={() => shared ? shared.refresh() : setRefresh((value) => value + 1)}
              disabled={loading} style={[styles.action, { borderColor: t.c.border, opacity: loading ? 0.5 : 1 }]}>
              <Feather name="refresh-cw" size={14} color={t.c.accentText} />
            </Pressable>
          </View>
          {!fixedTeam && choices.map((team) => (
            <Pressable key={team.number} accessibilityRole="button" onPress={() => setTeam(team.number)}
              style={[styles.choice, { borderColor: t.c.hairline }]}>
              <Text style={[t.font.small, { color: t.c.text }]} numberOfLines={1}>
                {team.number}{team.name ? ` · ${team.name}` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default EventNextUp;

const styles = StyleSheet.create({
  panel: { marginBottom: 10, borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  titleButton: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 10 },
  body: { padding: 9, borderTopWidth: 1, gap: 7 },
  status: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, minWidth: 0, minHeight: 38, borderWidth: 1, borderRadius: 6, paddingHorizontal: 7 },
  action: { minHeight: 38, minWidth: 38, borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, justifyContent: 'center', alignItems: 'center' },
  textBtn: { minHeight: 36, paddingHorizontal: 7, justifyContent: 'center' },
  choice: { borderTopWidth: 1, minHeight: 35, justifyContent: 'center', paddingHorizontal: 3 },
});
