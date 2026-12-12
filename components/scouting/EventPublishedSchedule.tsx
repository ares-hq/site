import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Link, type Href } from 'expo-router';
import type { EventSchedule, SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { dashboardEventWindow } from './match-watch/model';
import { PublishedMatchSchedule } from './PublishedMatchSchedule';
import { readPublishedSchedule, type PublishedMatch } from './publishedSchedule';

const BASE = 'https://api.ares-bot.com/functions/v1/first';
type FeedState = { rows: PublishedMatch[] | null; failed: boolean };
const initial: FeedState = { rows: null, failed: false };

export function EventPublishedSchedule({ code, year, schedule }: { code: string; year: SupportedYear; schedule: EventSchedule }) {
  const t = useTheme();
  const [qual, setQual] = useState(initial);
  const [playoff, setPlayoff] = useState(initial);
  const timezone = typeof schedule.timezone === 'string' ? schedule.timezone : null;
  const { dateStart, dateEnd } = schedule;
  useEffect(() => {
    let stop = false;
    let failures = 0;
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
      const read = async (kind: 'qual' | 'playoff') => {
        try {
          const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
          const response = await fetch(`${BASE}/${year}/schedule/${encodeURIComponent(code)}/${kind}/hybrid`, {
            signal: controller.signal, headers: key ? { apikey: key } : undefined,
          });
          return response.ok ? readPublishedSchedule((await response.json())?.schedule, kind) : null;
        } catch {
          return null;
        }
      };
      await Promise.all([read('qual'), read('playoff')]).then(([q, p]) => {
        if (stop) return;
        if (q) setQual({ rows: q, failed: false });
        else setQual((last) => ({ ...last, failed: true }));
        if (p) setPlayoff({ rows: p, failed: false });
        else setPlayoff((last) => ({ ...last, failed: true }));
        failures = q || p ? 0 : Math.min(failures + 1, 2);
      }).finally(() => {
        request = null;
        clearTimeout(timeout);
        if (!stop && phase() === 'scheduled now' && visible()) timer = setTimeout(() => { timer = undefined; void refresh(); }, 60_000 * 2 ** failures);
      });
    }
    const resumed = () => { if (phase() === 'scheduled now' && visible() && !timer) void refresh(); };
    void refresh();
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

  return <View>
    {!!qual.rows?.length && <PublishedMatchSchedule title="Qualification schedule" rows={qual.rows} timezone={timezone} stale={qual.failed} initiallyOpen={!qual.rows.some((row) => row.score)} />}
    {!!playoff.rows?.length && <PublishedMatchSchedule title="Playoff schedule" rows={playoff.rows} timezone={timezone} stale={playoff.failed} />}
    {!qual.rows?.length && (
      <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>
        {qual.failed ? 'Qualification schedule unavailable here.' : qual.rows ? 'FIRST hasn’t published the qualification schedule.' : 'Checking for the qualification schedule…'}
      </Text>
    )}
    <Link href={`https://ftc-events.firstinspires.org/${year}/${code}/qualifications` as Href} asChild>
      <Pressable accessibilityRole="link" style={{ minHeight: 42, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={[t.font.small, { color: t.c.accentText }]}>Official FIRST schedule ↗</Text>
      </Pressable>
    </Link>
  </View>;
}
