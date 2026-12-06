import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { eventOptions, officialPostLabel, validEventCode, type WatchEvent } from './model';
import { officialStreamId } from './officialStream';
import OfficialStreamPlayer from './OfficialStreamPlayer';
import { useMatchWatch } from './useMatchWatch';
import WatchFreshness from './WatchFreshness';
import { canWatchInTab, enableBrowserAlerts, supportsBrowserAlerts, useTabMatchWatch, watchKey } from './useTabMatchWatch';

const api = new ApiClient();
const isWeb = Platform.OS === 'web';
const focusLabel = 'Match Watch';

type Props = {
  visible: boolean;
  replay?: boolean;
  eventCode: string;
  year: SupportedYear;
  eventName?: string;
  onClose: () => void;
};

/**
 * An event-context overlay, not a route. Mount its resource-loading subtree
 * only while open, and leave an explicitly enabled same-tab watch untouched.
 */
export default function EventMatchWatchModal({ visible, replay = false, eventCode, eventName, year, onClose }: Props) {
  const t = useTheme();
  const { height, width } = useWindowDimensions();
  const code = validEventCode(eventCode);
  const title = replay ? 'Event replay' : focusLabel;
  const panelHeight = Math.min(820, Math.max(140, height - 24));
  const wide = width >= 1000 || (width >= 620 && height <= 570);
  useEffect(() => {
    if (!isWeb || !visible || !code || typeof document === 'undefined') return;
    const launcher = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      if (launcher instanceof HTMLElement && launcher !== document.body && launcher.isConnected) {
        requestAnimationFrame(() => {
          if (launcher.isConnected && document.activeElement === document.body) launcher.focus({ preventScroll: true });
        });
      }
    };
  }, [visible, code]);

  if (!visible || !code) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} accessibilityLabel={title}>
      <View style={styles.overlay}>
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.backdrop, isWeb && webBlur]} />
        <View style={[styles.panel, { height: panelHeight, borderColor: t.c.border, backgroundColor: t.c.raised }]}>
          <View style={[styles.header, { borderBottomColor: t.c.border }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text accessibilityRole="header" style={[styles.title, { color: t.c.text }]}>{title}</Text>
              <Text style={[styles.sub, { color: t.c.textMuted }]}>{eventName || code} · {year}</Text>
            </View>
            <ModalButton label="Close" icon="x" onPress={onClose} />
          </View>
          <View style={styles.body}>
            <EventUpdate key={watchKey(year, code)} code={code} year={year}
              wide={wide} replay={replay} onClose={onClose}
              videoHeight={Math.max(200, Math.floor(panelHeight * (wide ? 0.65 : 0.38)))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function EventUpdate({ code, year, wide, replay, videoHeight, onClose }: {
  code: string; year: SupportedYear; wide: boolean; replay: boolean; videoHeight: number; onClose: () => void;
}) {
  const t = useTheme();
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ event: WatchEvent; stream: string | null } | null>();
  useEffect(() => {
    let active = true;
    void api.fetchEvents(year, code).then((response: unknown) => {
      const event = eventOptions(response).find((item) => item.code.toUpperCase() === code.toUpperCase());
      if (active) setResult(event ? { event, stream: officialStreamId(response, code) } : null);
    }).catch(() => { if (active) setResult(null); });
    return () => { active = false; };
  }, [attempt, code, year]);

  if (result === undefined) return <ActivityIndicator accessibilityLabel="Checking event details" color={t.c.accentText} />;
  if (result === null) return (
    <View style={styles.block}>
      <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: t.c.textMuted }]}>Couldn’t verify the event details.</Text>
      <ModalButton label="Try again" icon="rotate-cw" onPress={() => { setResult(undefined); retry((n) => n + 1); }} />
    </View>
  );
  return (
    <View style={[styles.content, wide && !!result.stream && styles.split]}>
      {result.stream && <View style={[styles.column, wide && styles.videoWide]}>
        <OfficialStreamPlayer key={result.stream} videoId={result.stream} replay={replay} maxPlayerHeight={videoHeight} />
      </View>}
      <ScrollView accessibilityLabel="Match results" focusable style={[styles.scoreScroll, wide && !!result.stream && styles.scoresWide]}
        contentContainerStyle={styles.scoreBody} keyboardShouldPersistTaps="handled">
        {replay
          ? <ReplayScores year={year} event={result.event} hasVideo={!!result.stream} />
          : <EventScores year={year} event={result.event} />}
        {!replay && <Link
          href={{ pathname: '/scouting/MatchWatch', params: { year: String(year), eventCode: code } }}
          onPress={onClose}
          style={[styles.link, { color: t.c.accentText }]}
        >
          Open full Match Watch
        </Link>}
      </ScrollView>
    </View>
  );
}

function ReplayScores({ year, event, hasVideo }: { year: SupportedYear; event: WatchEvent; hasVideo: boolean }) {
  const t = useTheme();
  const { feed, online } = useMatchWatch(year, event);
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[styles.label, { color: t.c.text }]}>Final match results</Text>
      {!hasVideo && <Text style={[styles.sub, { color: t.c.textMuted }]}>FIRST didn’t list a supported replay video for this event.</Text>}
      {feed.rows.length > 0 ? <ScoreRows rows={feed.rows} timezone={event.timezone} />
        : feed.failureCount || !online ? (
          <Text style={[styles.sub, { color: t.c.textMuted }]}>{online ? 'Couldn’t load final match results.' : 'Final match results are unavailable offline.'}</Text>
        ) : feed.checkedAt !== null ? (
          <Text style={[styles.sub, { color: t.c.textMuted }]}>No official match results were posted.</Text>
        ) : <ActivityIndicator accessibilityLabel="Loading final match results" color={t.c.accentText} />}
    </View>
  );
}

function EventScores({ year, event }: { year: SupportedYear; event: WatchEvent }) {
  const t = useTheme();
  const watch = useTabMatchWatch();
  const key = watchKey(year, event.code);
  const ongoing = watch.state?.target.key === key && !watch.state.ended ? watch.state : null;
  const local = useMatchWatch(year, event, ongoing === null);
  const [asking, setAsking] = useState(false);
  const rows = ongoing?.rows ?? local.feed.rows;
  const checkedAt = ongoing ? ongoing.checkedAt : local.feed.checkedAt;
  const failures = ongoing?.failures ?? local.feed.failureCount;
  const fetching = ongoing?.checking ?? local.fetching;
  const update = ongoing?.update ?? local.feed.update;
  const check = ongoing ? watch.refresh : local.check;
  const available = isWeb && local.window === 'scheduled now' && canWatchInTab(event);
  const canNotify = Boolean(ongoing && supportsBrowserAlerts() && ongoing.alerts !== 'unavailable');
  return (
    <View style={styles.block}>
      <WatchFreshness rows={rows} checkedAt={checkedAt} timezone={event.timezone}
        failures={failures} online={local.online} visible={local.visible} following={!!ongoing} />
      <View style={styles.actions}>
        <ModalButton label={fetching ? 'Checking…' : 'Refresh scores'} icon="rotate-cw" disabled={fetching || !local.online} onPress={() => { void check(); }} />
        {ongoing ? <ModalButton label="Stop watch" icon="square" onPress={watch.stopWatching} /> : available && (
          <ModalButton label={watch.state ? 'Watch this instead' : 'Follow this event'} icon="activity" onPress={() => {
            watch.startWatching({ key, year, event }, { rows: local.feed.rows, checkedAt: local.feed.checkedAt });
          }} />
        )}
        {canNotify && ongoing && (
          <ModalButton label={ongoing.alerts === 'on' ? 'Turn off browser alerts' : asking ? 'Waiting for browser…' : 'Enable browser alerts'}
            icon={ongoing.alerts === 'on' ? 'bell-off' : 'bell'} disabled={asking}
            onPress={() => {
              if (ongoing.alerts === 'on') watch.disableAlerts(key);
              else {
                setAsking(true);
                void enableBrowserAlerts(key).finally(() => setAsking(false));
              }
            }} />
        )}
      </View>
      {ongoing && <Text style={[styles.sub, { color: t.c.textMuted }]}>
        {ongoing.alerts === 'on' ? 'Browser alerts mirror visible updates. ' : ongoing.alerts === 'unavailable' ? 'Browser alerts unavailable. ' : ''}
        Following while this tab is visible and online, even after closing this panel. Checks pause when the tab is hidden.
      </Text>}
      {!!update && <Text style={[styles.label, { color: t.c.accentText }]} accessibilityLiveRegion="polite">
        {[update.added > 0 ? `${update.added} new` : '', update.corrected > 0 ? `${update.corrected} corrected` : ''].filter(Boolean).join(' · ')} {update.added + update.corrected === 1 ? 'result' : 'results'}
      </Text>}
      {rows.length > 0 && <ScoreRows rows={rows} timezone={event.timezone} />}
      {rows.length === 0 && !fetching && checkedAt !== null && local.online && !failures && (
        <Text style={[styles.sub, { color: t.c.textMuted }]}>No qualification or playoff scores have been posted yet.</Text>
      )}
    </View>
  );
}

function ScoreRows({ rows, timezone }: { rows: ReturnType<typeof useMatchWatch>['feed']['rows']; timezone: string | null }) {
  const t = useTheme();
  return (
    <View>
        <View style={styles.result}>
          <Text style={[styles.matchCell, styles.heading, { color: t.c.textMuted }]}>Match</Text>
          <Text style={[styles.postedCell, styles.heading, { color: t.c.textMuted }]}>{timezone ? 'Posted (event time)' : 'Posted'}</Text>
          <Text style={[styles.scoreCell, styles.heading, { color: t.c.textMuted }]}>Red</Text>
          <Text style={[styles.scoreCell, styles.heading, { color: t.c.textMuted }]}>Blue</Text>
        </View>
        {rows.map((match) => (
          <View key={match.id} style={[styles.result, styles.resultRow, { borderTopColor: t.c.border }]}>
            <Text style={[styles.matchCell, styles.label, { color: t.c.text }]}>{match.label}</Text>
            <Text style={[styles.postedCell, styles.posted, { color: t.c.textMuted }]}>{officialPostLabel(match, timezone, true).replace(/ event time$/, '')}</Text>
            <Text accessibilityLabel={`Red ${match.red.score}`} style={[styles.scoreCell, styles.label, { color: t.c.text }]}>{match.red.score}</Text>
            <Text accessibilityLabel={`Blue ${match.blue.score}`} style={[styles.scoreCell, styles.label, { color: t.c.text }]}>{match.blue.score}</Text>
          </View>
        ))}
    </View>
  );
}

function ModalButton({ label, icon, onPress, disabled = false }: {
  label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; disabled?: boolean;
}) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={({ pressed }) => [styles.button, {
        backgroundColor: focus ? t.c.accentSoft : 'transparent', borderColor: focus ? t.c.accent : 'transparent', opacity: pressed || disabled ? 0.65 : 1,
      }]}>
      <Feather name={icon} size={14} color={t.c.accentText} />
      <Text style={[styles.label, { color: t.c.text }]}>{label}</Text>
    </Pressable>
  );
}

const webBlur = { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as ViewStyle;
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  backdrop: { backgroundColor: 'rgba(7, 12, 22, 0.63)' },
  panel: { width: '100%', maxWidth: 1260, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderBottomWidth: 1 },
  title: { fontSize: 20, lineHeight: 24, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 18 },
  body: { padding: 14, flex: 1, minHeight: 0 },
  content: { gap: 12, flex: 1, minHeight: 0 },
  split: { flexDirection: 'row', alignItems: 'stretch', gap: 22 },
  column: { minWidth: 0, flexShrink: 0 },
  videoWide: { flex: 1.65 },
  scoresWide: { flex: 1 },
  scoreScroll: { flex: 1, minWidth: 0, minHeight: 0 },
  scoreBody: { gap: 10, paddingBottom: 4 },
  block: { gap: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 7 },
  button: { minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: 6, minWidth: 44, justifyContent: 'center', borderRadius: 4, borderWidth: 1, paddingHorizontal: 5 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  resultRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 5 },
  heading: { fontSize: 10, fontWeight: '700' },
  matchCell: { flex: 0.95, minWidth: 0 },
  postedCell: { flex: 1.25, minWidth: 0 },
  posted: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  scoreCell: { width: 33, textAlign: 'right', fontVariant: ['tabular-nums'] },
  link: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
