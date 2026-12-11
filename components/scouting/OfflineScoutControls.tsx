import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Link, type Href } from 'expo-router';
import { useTheme } from '@/components/shared/theme';
import type { EventRegistration } from '@/api/event-registration-roster';
import {
  canSaveOfflineScout, normalizeOfflineSchedule, readOfflineScout, removeOfflineScout,
  scoutOfflineHref, storeOfflineScout,
} from './offlineScout';

type Props = {
  year: number; code: string; name: string; registration: EventRegistration;
  readingSaved?: boolean; online: boolean;
};

export function OfflineScoutControls(props: Props) {
  if (Platform.OS !== 'web' || !canSaveOfflineScout()) return null;
  return <OfflineScoutActions key={props.year + ':' + props.code} {...props} />;
}

function OfflineScoutActions({ year, code, name, registration, readingSaved = false, online }: Props) {
  const t = useTheme();
  const [saved, setSaved] = useState(() => readOfflineScout(year, code));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [shown, setShown] = useState(12);
  const snapshot = saved ?? (readingSaved ? readOfflineScout(year, code) : null);
  const available = registration.status === 'listed' && registration.teams.length > 0;

  async function save() {
    if (!online || busy || !available) return;
    setBusy(true);
    setNotice('');
    try {
      // On-demand. Schedule publication is independent of roster publication.
      const schedule = await fetch(`https://api.ares-bot.com/functions/v1/first/${year}/schedule/${encodeURIComponent(code)}/qual/hybrid`, {
        headers: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ? { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY } : undefined,
        signal: AbortSignal.timeout(7_000),
      }).then(async (response) => response.ok ? normalizeOfflineSchedule((await response.json())?.schedule) : null).catch(() => null);
      const stored = await storeOfflineScout({ year, code, name, registration, schedule, savedAt: Date.now() });
      setSaved(stored);
      setNotice('Saved on this device. Bookmark the saved event to open it offline.');
    } catch {
      setNotice('Couldn’t save an offline copy. Your picks and notes are unchanged.');
    } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    setNotice('');
    try {
      await removeOfflineScout();
      setSaved(null);
      setScheduleOpen(false);
      setNotice('Offline copy removed. Your picks and notes are unchanged.');
    } catch { setNotice('Couldn’t remove the offline copy.'); }
    finally { setBusy(false); }
  }

  return (
    <View style={[styles.section, { borderTopColor: t.c.hairline }]}>
      <View style={styles.actions}>
        {available && online && !readingSaved && (
          <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy}
            onPress={() => void save()} style={styles.action}>
            <Feather name="download" size={13} color={t.c.accentText} />
            <Text style={[t.font.small, { color: t.c.accentText }]}>
              {busy ? 'Saving…' : snapshot ? 'Update offline copy' : 'Save event offline'}
            </Text>
          </Pressable>
        )}
        {snapshot && online && (
          <Link href={scoutOfflineHref(year, code) as Href} asChild>
            <Pressable accessibilityRole="link" style={styles.action}>
              <Text style={[t.font.small, { color: t.c.accentText }]}>Open saved event</Text>
            </Pressable>
          </Link>
        )}
        {snapshot && online && !readingSaved && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void remove()} style={styles.action}>
            <Text style={[t.font.small, { color: t.c.textMuted }]}>Remove offline copy</Text>
          </Pressable>
        )}
      </View>
      {snapshot && (
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          {readingSaved ? 'Offline copy' : 'Saved offline'} · {new Date(snapshot.savedAt).toLocaleString()}
          {snapshot.schedule?.length ? '' : ' · No schedule saved'}
        </Text>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>{notice}</Text>}
      {!!snapshot?.schedule?.length && (
        <View>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: scheduleOpen }}
            onPress={() => setScheduleOpen(!scheduleOpen)} style={styles.action}>
            <Feather name={scheduleOpen ? 'chevron-down' : 'chevron-right'} size={14} color={t.c.textMuted} />
            <Text style={[t.font.small, { color: t.c.text }]}>Saved qualification schedule ({snapshot.schedule.length})</Text>
          </Pressable>
          {scheduleOpen && (
            <View>
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>Scheduled venue time. Scores aren’t saved.</Text>
              {snapshot.schedule.slice(0, shown).map((row) => (
                <View key={row.number} style={[styles.row, { borderColor: t.c.hairline }]}>
                  <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Q-{row.number}</Text>
                  <Text style={[t.font.caption, { color: t.c.textMuted }]}>{row.time ? row.time.replace('T', ' ') : 'Time not posted'}</Text>
                  <Text style={[t.font.small, { color: t.c.text }]}>Red {row.red.join(', ') || '—'}</Text>
                  <Text style={[t.font.small, { color: t.c.text }]}>Blue {row.blue.join(', ') || '—'}</Text>
                </View>
              ))}
              {shown < snapshot.schedule.length && (
                <Pressable accessibilityRole="button" onPress={() => setShown(shown + 12)} style={styles.action}>
                  <Text style={[t.font.small, { color: t.c.accentText }]}>Show more matches</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, marginTop: 5, paddingTop: 3, gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 14 },
  action: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, borderTopWidth: 1, alignItems: 'center', paddingVertical: 6 },
});
