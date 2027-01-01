import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Link, type Href } from 'expo-router';
import type { EventInfo, EventSchedule, SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { dashboardEventWindow } from './match-watch/model';
import { EventNextUp } from './match-watch/EventNextUp';
import { nextMatchRows, scheduleInstant } from './match-watch/nextUpModel';
import EventMatchCard from '@/components/teamInfo/eventMatchCard';
import { useEventPracticeSchedule } from './EventPracticeSchedule';
import type { MatchForecastRatings } from './matchForecast';
import { readPublishedSchedule, withPostedMatches, type PublishedMatch } from './publishedSchedule';

const BASE = 'https://api.ares-bot.com/functions/v1/first';
type FeedState = { rows: PublishedMatch[] | null; failed: boolean };
const initial: FeedState = { rows: null, failed: false };

export function EventPublishedSchedule({ code, year, schedule, event, focusMatch, resultStatus, initialPractice, initialQual, initialPlayoff, forecastRatings }: {
  code: string; year: SupportedYear; schedule: EventSchedule; event: EventInfo; focusMatch?: string;
  resultStatus: 'posted' | 'awaiting' | 'unavailable';
  initialPractice: PublishedMatch[];
  initialQual: PublishedMatch[]; initialPlayoff: PublishedMatch[];
  forecastRatings?: MatchForecastRatings;
}) {
  const t = useTheme();
  const practice = useEventPracticeSchedule(code, year);
  const [practiceResults, setPracticeResults] = useState(initialPractice);
  const [qual, setQual] = useState<FeedState>(() => initialQual.length ? { rows: initialQual, failed: false } : initial);
  const [playoff, setPlayoff] = useState<FeedState>(() => initialPlayoff.length ? { rows: initialPlayoff, failed: false } : initial);
  const [loading, setLoading] = useState(true);
  const refreshCurrent = useRef<() => void>(() => {});
  useEffect(() => {
    // Reuse the dashboard's direct results if it refreshes while this section remains mounted.
    setQual(last => initialQual.length ? { ...last, rows: withPostedMatches(last.rows ?? [], initialQual) } : last);
    setPlayoff(last => initialPlayoff.length ? { ...last, rows: withPostedMatches(last.rows ?? [], initialPlayoff) } : last);
  }, [initialQual, initialPlayoff]);
  const timezone = typeof schedule.timezone === 'string' ? schedule.timezone : null;
  const { dateStart, dateEnd } = schedule;
  useEffect(() => {
    let stop = false;
    let failures = 0;
    let alreadyChecked = false;
    let request: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const phase = () => dashboardEventWindow({ dateStart, dateEnd, timezone });
    const onWeb = Platform.OS === 'web' && typeof document !== 'undefined';
    const visible = () => !onWeb || (!document.hidden && navigator.onLine !== false);
    const cancelTimer = () => { if (timer) clearTimeout(timer); timer = undefined; };
    const scheduleNext = () => {
      cancelTimer();
      if (stop || !visible()) return;
      const current = phase();
      if (current === 'scheduled now') {
        timer = setTimeout(() => { timer = undefined; void refresh(); }, 60_000 * 2 ** failures);
      } else if (current === 'upcoming' && typeof dateStart === 'string') {
        // Do not poll future events. Wake once at venue midnight, even if the page stays open.
        const start = scheduleInstant(`${dateStart.slice(0, 10)}T00:00:00`, timezone);
        if (start !== null && start > Date.now()) timer = setTimeout(() => {
          timer = undefined;
          if (phase() === 'scheduled now') void refresh(); else scheduleNext();
        }, Math.min(start - Date.now() + 50, 2_147_000_000));
      }
    };
    async function refresh() {
      if (request || stop || !visible() || phase() === 'past') return;
      cancelTimer();
      setLoading(true);
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 8000);
      const raw = async (path: string) => {
        try {
          const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
          const response = await fetch(`${BASE}/${year}/${path}`, {
            signal: controller.signal, headers: key ? { apikey: key } : undefined, cache: 'no-store',
          });
          return response.ok ? await response.json() : null;
        } catch {
          return null;
        }
      };
      const id = encodeURIComponent(code);
      // The dashboard already reads /matches on initial load. Subsequent
      // checks follow the bot's posted-score source as well as the schedules.
      const direct = alreadyChecked && phase() === 'scheduled now' ? raw(`matches/${id}`) : Promise.resolve(null);
      alreadyChecked = true;
      await Promise.all([raw(`schedule/${id}/qual/hybrid`), raw(`schedule/${id}/playoff/hybrid`), direct]).then(([qr, pr, mr]) => {
        if (stop) return;
        const q = readPublishedSchedule(qr?.schedule, 'qual');
        const p = readPublishedSchedule(pr?.schedule, 'playoff');
        const qFinal = readPublishedSchedule(mr?.matches, 'qual') ?? [];
        const pFinal = readPublishedSchedule(mr?.matches, 'playoff') ?? [];
        const merge = (last: FeedState, incoming: PublishedMatch[] | null, official: PublishedMatch[]) => {
          const currentFinals = new Map(incoming?.filter((row) => row.score).map((row) => [row.resultKey || row.key, row.score!]));
          const knownFinals = last.rows?.filter(row => {
            const current = currentFinals.get(row.resultKey || row.key);
            return (row.score || row.resultPending || row.started) && (!current || (row.score && Date.parse(row.score.postedAt) > Date.parse(current.postedAt)));
          }) ?? [];
          const fresh = withPostedMatches(incoming ?? last.rows ?? [], knownFinals);
          const rows = withPostedMatches(fresh, official);
          return { rows: rows.length || incoming !== null ? rows : last.rows, failed: incoming === null };
        };
        const currentPractice = readPublishedSchedule(mr?.matches, 'practice');
        if (currentPractice?.length) setPracticeResults((previous) => withPostedMatches(previous, currentPractice));
        setQual((last) => merge(last, q, qFinal));
        setPlayoff((last) => merge(last, p, pFinal));
        failures = q || p || mr ? 0 : Math.min(failures + 1, 2);
      }).finally(() => {
        request = null;
        clearTimeout(timeout);
        if (!stop) { setLoading(false); scheduleNext(); }
      });
    }
    refreshCurrent.current = () => { void refresh(); };
    const resumed = () => {
      if (!visible()) { cancelTimer(); return; }
      if (phase() === 'scheduled now' || !alreadyChecked) void refresh(); else scheduleNext();
    };
    if (phase() !== 'past' && visible()) void refresh(); else setLoading(false);
    if (onWeb) {
      document.addEventListener('visibilitychange', resumed);
      window.addEventListener('online', resumed);
      window.addEventListener('offline', resumed);
    }
    return () => {
      stop = true;
      cancelTimer();
      refreshCurrent.current = () => {};
      request?.abort();
      if (onWeb) {
        document.removeEventListener('visibilitychange', resumed);
        window.removeEventListener('online', resumed);
        window.removeEventListener('offline', resumed);
      }
    };
  }, [code, year, dateStart, dateEnd, timezone]);

  const feed = useMemo(() => ({ qual: nextMatchRows(qual.rows), playoff: nextMatchRows(playoff.rows), timezone }), [qual.rows, playoff.rows, timezone]);
  const past = dashboardEventWindow(schedule) === 'past';
  const empty = resultStatus === 'unavailable' || qual.failed
    ? 'Couldn’t check all matches. See FIRST for the official schedule.'
    : !past && !qual.rows ? 'Checking for published matches…' : 'No matches have been published.';
  return <View>
    <EventNextUp code={code} season={year} eventName={event.name} schedule={schedule}
      shared={{ feed, loading, qualFailed: qual.failed, playoffFailed: playoff.failed, refresh: () => refreshCurrent.current() }} />
    <EventMatchCard eventData={event} seasonYear={year} focusMatch={focusMatch} forecastRatings={past ? undefined : forecastRatings} published={{
      practice: withPostedMatches(practice ?? [], practiceResults), qual: qual.rows ?? [], playoff: playoff.rows ?? [], timezone, empty,
    }} />
    {(qual.failed || playoff.failed) && (!!qual.rows?.length || !!playoff.rows?.length) && (
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>A schedule feed didn’t respond. Existing matches are still shown.</Text>
    )}
    <Link href={`https://ftc-events.firstinspires.org/${year}/${code}/qualifications` as Href} asChild>
      <Pressable accessibilityRole="link" style={{ minHeight: 42, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={[t.font.small, { color: t.c.accentText }]}>Official FIRST schedule ↗</Text>
      </Pressable>
    </Link>
  </View>;
}
