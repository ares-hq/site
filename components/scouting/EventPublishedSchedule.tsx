import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Link, type Href } from 'expo-router';
import type { EventInfo, EventSchedule, SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { dashboardEventWindow } from './match-watch/model';
import EventMatchCard from '@/components/teamInfo/eventMatchCard';
import { readPublishedSchedule, withPostedMatches, type PublishedMatch } from './publishedSchedule';

const BASE = 'https://api.ares-bot.com/functions/v1/first';
type FeedState = { rows: PublishedMatch[] | null; failed: boolean };
const initial: FeedState = { rows: null, failed: false };

export function EventPublishedSchedule({ code, year, schedule, event, focusMatch, resultStatus, initialPractice, stream }: {
  code: string; year: SupportedYear; schedule: EventSchedule; event: EventInfo; focusMatch?: string;
  resultStatus: 'posted' | 'awaiting' | 'unavailable';
  initialPractice: PublishedMatch[]; stream: string | null;
}) {
  const t = useTheme();
  const [practiceResults, setPracticeResults] = useState(initialPractice);
  const [qual, setQual] = useState(initial);
  const [playoff, setPlayoff] = useState(initial);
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
    async function refresh() {
      if (request || stop || !visible()) return;
      if (timer) clearTimeout(timer);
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
          const currentKeys = new Set(incoming?.filter((row) => row.score).map((row) => row.resultKey || row.key));
          const knownFinals = last.rows?.filter((row) => row.score && !currentKeys.has(row.resultKey || row.key)) ?? [];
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
        if (!stop && phase() === 'scheduled now' && visible()) timer = setTimeout(() => { timer = undefined; void refresh(); }, 60_000 * 2 ** failures);
      });
    }
    const resumed = () => { if (phase() === 'scheduled now' && visible() && !timer) void refresh(); };
    if (phase() !== 'past') void refresh();
    if (onWeb) {
      document.addEventListener('visibilitychange', resumed);
      window.addEventListener('online', resumed);
    }
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
      request?.abort();
      if (onWeb) {
        document.removeEventListener('visibilitychange', resumed);
        window.removeEventListener('online', resumed);
      }
    };
  }, [code, year, dateStart, dateEnd, timezone]);

  const past = dashboardEventWindow(schedule) === 'past';
  const empty = resultStatus === 'unavailable' || qual.failed
    ? 'Couldn’t check all matches. See FIRST for the official schedule.'
    : !past && !qual.rows ? 'Checking for published matches…' : 'No matches have been published.';
  return <View>
    {!!stream && <Link href={stream as Href} target="_blank" rel="noopener noreferrer"
      style={[t.font.small, { color: t.c.accentText, paddingVertical: 8 }]}>Watch official broadcast ↗</Link>}
    <EventMatchCard eventData={event} seasonYear={year} focusMatch={focusMatch} published={{
      practice: practiceResults, qual: qual.rows ?? [], playoff: playoff.rows ?? [], timezone, empty,
    }} />
    {(qual.failed || playoff.failed) && (!!qual.rows?.length || !!playoff.rows?.length) && (
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>A schedule feed didn’t respond. Existing matches are still shown.</Text>
    )}
    <Link href={`https://ftc-events.firstinspires.org/${year}/${code}/practice` as Href} asChild>
      <Pressable accessibilityRole="link" style={{ minHeight: 42, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={[t.font.small, { color: t.c.accentText }]}>Official FIRST practice schedule ↗</Text>
      </Pressable>
    </Link>
    <Link href={`https://ftc-events.firstinspires.org/${year}/${code}/qualifications` as Href} asChild>
      <Pressable accessibilityRole="link" style={{ minHeight: 42, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={[t.font.small, { color: t.c.accentText }]}>Official FIRST schedule ↗</Text>
      </Pressable>
    </Link>
  </View>;
}
