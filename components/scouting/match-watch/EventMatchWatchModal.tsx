import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { eventOptions, validEventCode, type WatchEvent } from './model';
import { officialStreamId } from './officialStream';
import { useMatchWatch } from './useMatchWatch';
import { canWatchInTab, enableBrowserAlerts, supportsBrowserAlerts, useTabMatchWatch, watchKey } from './useTabMatchWatch';

const api = new ApiClient();
const isWeb = Platform.OS === 'web';
const focusLabel = 'Match Watch';

type Props = {
  visible: boolean;
  eventCode: string;
  year: SupportedYear;
  eventName?: string;
  onClose: () => void;
};

/**
 * An event-context overlay, not a route. Mount its resource-loading subtree
 * only while open, and leave an explicitly enabled same-tab watch untouched.
 */
export default function EventMatchWatchModal({ visible, eventCode, eventName, year, onClose }: Props) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  const code = validEventCode(eventCode);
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
    <Modal transparent visible animationType="none" onRequestClose={onClose} accessibilityLabel={focusLabel}>
      <View style={styles.overlay}>
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.backdrop, isWeb && webBlur]} />
        <View style={[styles.panel, { maxHeight: Math.min(700, Math.max(200, height - 40)), borderColor: t.c.border, backgroundColor: t.c.raised }]}>
          <View style={[styles.header, { borderBottomColor: t.c.border }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text accessibilityRole="header" style={[styles.title, { color: t.c.text }]}>{focusLabel}</Text>
              <Text style={[styles.sub, { color: t.c.textMuted }]}>{eventName || code} · {year}</Text>
            </View>
            <ModalButton label="Close" icon="x" onPress={onClose} />
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <EventUpdate key={watchKey(year, code)} code={code} year={year} />
            <Link
              href={{ pathname: '/scouting/MatchWatch', params: { year: String(year), eventCode: code } }}
              onPress={onClose}
              style={[styles.link, { color: t.c.accentText }]}
            >
              Open full Match Watch
            </Link>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function EventUpdate({ code, year }: { code: string; year: SupportedYear }) {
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
    <>
      <EventScores year={year} event={result.event} />
      {result.stream && <OfficialPlayer key={result.stream} videoId={result.stream} />}
    </>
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
      <Text style={[styles.sub, { color: t.c.textMuted }]} accessibilityLiveRegion="polite">
        {checkedAt === null ? 'Not checked yet' : `Last checked ${new Date(checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
        {' · Official posted scores'}
      </Text>
      <View style={styles.actions}>
        <ModalButton label={fetching ? 'Checking…' : 'Refresh scores'} icon="rotate-cw" disabled={fetching} onPress={() => { void check(); }} />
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
        {ongoing.alerts === 'on' ? 'Browser alerts on. ' : ongoing.alerts === 'unavailable' ? 'Browser alerts unavailable. ' : ''}
        Following while this tab is open, even after closing this panel. Background checks may be delayed.
      </Text>}
      {failures > 0 && (
        <Text style={[styles.sub, { color: t.c.textMuted }]} accessibilityLiveRegion="polite">
          {checkedAt ? 'Feed delayed. Showing the last scores received.' : 'Couldn’t load scores. Try refreshing.'}
          {failures >= 3 ? ' Automatic checks paused; refresh to resume.' : ''}
        </Text>
      )}
      {!!update && <Text style={[styles.label, { color: t.c.accentText }]} accessibilityLiveRegion="polite">
        {[update.added > 0 ? `${update.added} new` : '', update.corrected > 0 ? `${update.corrected} corrected` : ''].filter(Boolean).join(' · ')} {update.added + update.corrected === 1 ? 'result' : 'results'}
      </Text>}
      {rows.slice(0, 5).map((match) => (
        <View key={match.id} style={[styles.result, { borderTopColor: t.c.border }]}>
          <Text style={[styles.label, { color: t.c.text }]}>{match.label}</Text>
          <Text style={[styles.sub, { color: t.c.textMuted }]}>Red {match.red.score} · Blue {match.blue.score}</Text>
        </View>
      ))}
      {rows.length === 0 && !fetching && checkedAt !== null && (
        <Text style={[styles.sub, { color: t.c.textMuted }]}>No qualification or playoff scores have been posted yet.</Text>
      )}
    </View>
  );
}

function OfficialPlayer({ videoId }: { videoId: string }) {
  const t = useTheme();
  const [loaded, setLoaded] = useState(false);
  const direct = `https://www.youtube.com/watch?v=${videoId}`;
  if (!isWeb) return <ModalButton label="Official stream on YouTube" icon="external-link" onPress={() => { void Linking.openURL(direct).catch(() => {}); }} />;
  return (
    <View style={[styles.stream, { borderTopColor: t.c.border }]}>
      <Text style={[styles.label, { color: t.c.text }]}>Official event stream</Text>
      <Text style={[styles.sub, { color: t.c.textMuted }]}>Listed by FIRST. It may be offline or show a recording.</Text>
      {loaded ? (
        <View style={styles.player}>
          <iframe
            title="Official FTC event stream on YouTube"
            src={`https://www.youtube-nocookie.com/embed/${videoId}`}
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            style={{ border: 0, width: '100%', height: '100%' }}
          />
        </View>
      ) : (
        <ModalButton label="Load YouTube player" icon="play" onPress={() => setLoaded(true)} />
      )}
      <a href={direct} rel="noopener noreferrer" target="_blank" style={{ color: t.c.accentText, fontSize: 13, fontWeight: 600, paddingBlock: 6 }}>Open on YouTube</a>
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
        backgroundColor: focus ? t.c.accentSoft : t.c.bgSubtle, borderColor: focus ? t.c.accent : t.c.border, opacity: pressed || disabled ? 0.65 : 1,
      }]}>
      <Feather name={icon} size={15} color={t.c.accentText} />
      <Text style={[styles.label, { color: t.c.text }]}>{label}</Text>
    </Pressable>
  );
}

const webBlur = { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as ViewStyle;
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  backdrop: { backgroundColor: 'rgba(7, 12, 22, 0.63)' },
  panel: { width: '100%', maxWidth: 610, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderBottomWidth: 1 },
  title: { fontSize: 20, lineHeight: 24, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 18 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { padding: 14, gap: 10 },
  block: { gap: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  button: { minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: 6, borderRadius: 9, borderWidth: 1, paddingHorizontal: 9 },
  result: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'baseline', borderTopWidth: 1, paddingTop: 6, gap: 5 },
  link: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', paddingVertical: 7 },
  stream: { borderTopWidth: 1, gap: 6, paddingTop: 9 },
  player: { width: '100%', maxWidth: 420, aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: 8, backgroundColor: '#111111' },
});
