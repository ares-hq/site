import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { eventOptions, type WatchEvent } from './model';
import { useMatchWatch } from './useMatchWatch';

const api = new ApiClient();

export default function InlineMatchWatch({ season, code }: { season: SupportedYear; code: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card style={styles.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={styles.row}
      >
        <Feather name="activity" size={16} color={t.c.accentText} />
        <Text style={[styles.label, { flex: 1, color: t.c.text }]}>Match Watch scores</Text>
        <Text style={[styles.sub, { color: t.c.textMuted }]}>{open ? 'Hide' : 'Show'}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={t.c.textMuted} />
      </Pressable>
      {open && <LoadEvent season={season} code={code} />}
    </Card>
  );
}

function LoadEvent({ season, code }: { season: SupportedYear; code: string }) {
  const t = useTheme();
  const [event, setEvent] = useState<WatchEvent | null | undefined>();
  useEffect(() => {
    let active = true;
    void api.fetchEvents(season, code).then(eventOptions).then((events) => {
      if (!active) return;
      const selected = events.find((item) => item.code.toUpperCase() === code.toUpperCase());
      if (!selected?.timezone || !selected.start || !selected.end) { setEvent(null); return; }
      // Don't infer live status from the browser's timezone on an event with missing metadata.
      new Intl.DateTimeFormat('en', { timeZone: selected.timezone });
      setEvent(selected);
    }).catch(() => { if (active) setEvent(null); });
    return () => { active = false; };
  }, [season, code]);

  if (event === undefined) return <Text accessibilityLiveRegion="polite" style={{ color: t.c.textMuted }}>Checking event details…</Text>;
  if (event === null) return <Text accessibilityLiveRegion="polite" style={{ color: t.c.textMuted }}>Event timing couldn’t be verified. Use the Match Watch link above.</Text>;
  return <ScoreFeed event={event} season={season} />;
}

function ScoreFeed({ season, event }: { season: SupportedYear; event: WatchEvent }) {
  const t = useTheme();
  const { feed, fetching, following, window, visible, check, setFollowing } = useMatchWatch(season, event);
  const followAvailable = window === 'scheduled now';
  const updateCount = feed.update?.added ?? 0;
  const corrected = feed.update?.corrected ?? 0;
  const followingNow = followAvailable && following && visible && feed.failureCount < 3;
  return (
    <View style={styles.feed}>
      <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: t.c.textMuted }]}>
        {followingNow ? 'Following in this tab · ' : ''}
        {feed.checkedAt === null ? 'No successful check yet' : `Last checked ${new Date(feed.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`}
        {' · Official posted scores only'}
      </Text>
      <View style={styles.actions}>
        <Action name={fetching ? 'Checking…' : 'Refresh scores'} disabled={fetching} onPress={() => { void check(); }} />
        {followAvailable && <Action name={following ? 'Pause follow' : 'Follow this event'} onPress={() => setFollowing((value) => !value)} />}
      </View>
      {feed.failureCount > 0 && <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: t.c.textMuted }]}>
        {feed.checkedAt === null ? 'The feed couldn’t load.' : 'Feed delayed; showing the last scores received.'}
        {feed.failureCount >= 3 ? ' Automatic checks paused. Refresh to resume.' : ''}
      </Text>}
      {updateCount + corrected > 0 && (
        <Text accessibilityLiveRegion="polite" style={[styles.label, { color: t.c.accentText }]}>
          {[updateCount > 0 ? `${updateCount} new` : '', corrected > 0 ? `${corrected} corrected` : ''].filter(Boolean).join(' · ')} {updateCount + corrected === 1 ? 'result' : 'results'}
        </Text>
      )}
      {feed.rows.length === 0 && feed.checkedAt !== null && (
        <Text style={[styles.sub, { color: t.c.textMuted }]}>No official qualification or playoff scores have been posted yet.</Text>
      )}
      {feed.rows.slice(0, 3).map((match) => (
        <View key={match.id} style={[styles.result, { borderTopColor: t.c.border }]}>
          <Text style={[styles.label, { color: t.c.text }]}>{match.label}</Text>
          <Text style={[styles.sub, { color: t.c.textMuted }]}>Red {match.red.score} · Blue {match.blue.score}</Text>
        </View>
      ))}
    </View>
  );
}

function Action({ name, onPress, disabled = false }: { name: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onPress={onPress}
      style={({ pressed }) => [styles.action, { borderColor: focus ? t.c.accent : t.c.border, backgroundColor: focus ? t.c.accentSoft : t.c.bgSubtle, opacity: disabled || pressed ? 0.7 : 1 }]}>
      <Text style={[styles.label, { color: t.c.accentText }]}>{name}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { marginBottom: 12, paddingVertical: 5, gap: 8 },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 13, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 17 },
  feed: { gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 9, borderWidth: 1, paddingHorizontal: 10 },
  result: { borderTopWidth: 1, paddingTop: 7, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 5 },
});
