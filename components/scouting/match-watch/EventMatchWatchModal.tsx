import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { eventOptions, officialPostLabel, validEventCode, venueWindow, type WatchEvent, type WatchResult } from './model';
import { officialExternalBroadcast, officialMatchVideo, officialStreamId, videoTimeLabel, type MatchVideo } from './officialStream';
import OfficialStreamPlayer from './OfficialStreamPlayer';
import { useFloatingMatchWatch } from './FloatingMatchWatch';
import { useMatchWatch } from './useMatchWatch';
import WatchFreshness from './WatchFreshness';
import { canWatchInTab, enableBrowserAlerts, supportsBrowserAlerts, useTabMatchWatch, watchKey } from './useTabMatchWatch';

const api = new ApiClient();
const isWeb = Platform.OS === 'web';
const focusLabel = 'Match Watch';
type ChosenVideo = MatchVideo & { id: string; label: string };
type ClipActions = {
  broadcastId: string | null;
  selectedId?: string;
  selectClip: (clip: ChosenVideo) => void;
};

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
  const short = height < 480;
  const panelHeight = Math.min(780, Math.max(140, height - (short ? 12 : 24)));
  const wide = width >= 920 || (width >= 620 && height <= 570);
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
  const compactToolbar = short && width >= 620;
  const watchLinks = !replay && (
    <View role="group" accessibilityLabel="Watch options"
    style={[styles.watchLinks, compactToolbar ? styles.inlineWatchLinks : { borderBottomColor: t.c.hairline }]}>
    <Link href={{ pathname: '/scouting/MatchWatch', params: { year: String(year), eventCode: code } }}
      onPress={onClose} style={[styles.watchLink, { color: t.c.accentText }]}>Full Match Watch</Link>
    {isWeb && (
      <Link href={{ pathname: '/scouting/MatchWatch', params: { year: String(year), eventCode: code, view: 'multi' } }}
        onPress={onClose} style={[styles.watchLink, { color: t.c.accentText }]}>
        <Feather name="grid" size={13} color={t.c.accentText} aria-hidden /> Multiview
      </Link>
    )}
    </View>

  );
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} accessibilityLabel={title}>
      <View style={[styles.overlay, short && styles.shortOverlay]}>
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.backdrop, isWeb && webBlur]} />
        <View style={[styles.panel, { height: panelHeight, borderColor: t.c.border, backgroundColor: t.c.raised }]}>
          <View style={[styles.header, short && styles.shortHeader, { borderBottomColor: t.c.border }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text accessibilityRole="header" style={[styles.title, { color: t.c.text }]}>{title}</Text>
              <Text style={[styles.sub, { color: t.c.textMuted }]}>{eventName || code} · {year}</Text>
            </View>
            {compactToolbar && watchLinks}
            <ModalButton label="Close" icon="x" iconOnly onPress={onClose} />
          </View>
          {!compactToolbar && watchLinks}
          <View style={[styles.body, short && styles.shortBody]}>
            <EventUpdate key={watchKey(year, code)} code={code} year={year}
              wide={wide} replay={replay} onClose={onClose} compact={short}
              videoHeight={Math.max(200, Math.floor(wide ? Math.min(panelHeight * 0.65, panelHeight - (replay || compactToolbar ? 208 : 252)) : panelHeight * 0.38))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function EventUpdate({ code, year, wide, replay, videoHeight, onClose, compact }: {
  code: string; year: SupportedYear; wide: boolean; replay: boolean; videoHeight: number; compact: boolean; onClose: () => void;
}) {
  const t = useTheme();
  const [attempt, retry] = useState(0);
  const floating = useFloatingMatchWatch();
  const playbackOffsetRef = useRef<(() => number | null) | null>(null);
  const scoreSnapshot = useRef<readonly WatchResult[]>([]);
  const rememberScores = useCallback((rows: readonly WatchResult[]) => { scoreSnapshot.current = rows; }, []);
  const [selection, setSelection] = useState<{ clip: ChosenVideo | null; revision: number }>({ clip: null, revision: 0 });
  const selected = selection.clip;
  const selectClip = (clip: ChosenVideo | null) => setSelection((current) => ({ clip, revision: current.revision + 1 }));
  const [result, setResult] = useState<{ event: WatchEvent; stream: string | null; external: string | null } | null>();
  useEffect(() => {
    let active = true;
    void api.fetchEvents(year, code).then((response: unknown) => {
      const event = eventOptions(response).find((item) => item.code.toUpperCase() === code.toUpperCase());
      if (active) setResult(event ? { event, stream: officialStreamId(response, code, year), external: officialExternalBroadcast(response, code) } : null);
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
  const videoId = selected?.videoId ?? result.stream;
  const clips: ClipActions = { broadcastId: result.stream, selectedId: selected?.id, selectClip };
  return (
    <View style={[styles.content, wide && !!videoId && styles.split]}>
      {videoId && <View style={[styles.column, wide && styles.videoWide]}>
        {floating.active ? (
          <View style={styles.floatingNotice}>
            <Text style={[styles.sub, { color: t.c.textMuted }]}>Video is in the floating window.</Text>
            <ModalButton label="Show video here" icon="corner-up-left" onPress={floating.close} />
          </View>
        ) : (
          <>
            <OfficialStreamPlayer key={replay ? videoId : selected?.id ?? 'event-broadcast'} videoId={videoId} replay={replay}
              startSeconds={selected?.startSeconds} seekRevision={selection.revision} matchLabel={selected?.label} maxPlayerHeight={videoHeight} compact={compact}
              playbackOffsetRef={playbackOffsetRef} onReturn={selected ? () => selectClip(null) : undefined}
              returnLabel={result.stream ? replay ? 'Back to broadcast' : 'Back to live feed' : 'Close video'}
              onPopOut={isWeb ? () => {
                floating.open({
                  videoId, code, year, eventName: result.event.name, timezone: result.event.timezone, replay, matchLabel: selected?.label,
                  broadcastId: result.stream, live: !replay && venueWindow(result.event) === 'scheduled now',
                  offset: replay || selected ? playbackOffsetRef.current?.() ?? selected?.startSeconds : undefined,
                  results: scoreSnapshot.current,
                });
                onClose();
              } : undefined} />
          </>
        )}
      </View>}
      {!videoId && (result.external ? (
        <Link href={result.external as `https://${string}`} target="_blank" rel="noopener noreferrer"
          style={[styles.link, { color: t.c.accentText }]}>Open official broadcast ↗</Link>
      ) : !replay && <Text style={[styles.sub, { color: t.c.textMuted }]}>
        No broadcast link found for this event. Check the organizer’s channel; match videos appear here when available.
      </Text>)}
      <ScrollView accessibilityLabel="Match results" focusable style={[styles.scoreScroll, wide && !!videoId
        ? [styles.scoresWide, { borderLeftColor: t.c.hairline }]
        : videoId ? [styles.scoresStacked, { borderTopColor: t.c.hairline }] : null]}
        contentContainerStyle={styles.scoreBody} keyboardShouldPersistTaps="handled">
        {replay
          ? <ReplayScores year={year} event={result.event} clips={clips} onScores={rememberScores} />
          : <EventScores year={year} event={result.event} clips={clips} onScores={rememberScores} />}
      </ScrollView>
    </View>
  );
}

function ReplayScores({ year, event, clips, onScores }: { year: SupportedYear; event: WatchEvent; clips: ClipActions; onScores: (rows: readonly WatchResult[]) => void }) {
  const t = useTheme();
  const { feed, online } = useMatchWatch(year, event);
  useEffect(() => { onScores(feed.rows); }, [feed.rows, onScores]);
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[styles.label, { color: t.c.text }]}>Final match results</Text>
      {!clips.broadcastId && <Text style={[styles.sub, { color: t.c.textMuted }]}>No event broadcast listed. Match videos appear where FIRST provides them.</Text>}
      {clips.broadcastId && feed.rows.length > 0 && !feed.rows.some((match) => officialMatchVideo(match.videoURL, clips.broadcastId)) &&
        <Text style={[styles.sub, { color: t.c.textMuted }]}>No per-match video links were published. Use the broadcast timeline to skip ahead.</Text>}
      {feed.rows.length > 0 ? <ScoreRows rows={feed.rows} timezone={event.timezone} clips={clips} replay />
        : feed.failureCount || !online ? (
          <Text style={[styles.sub, { color: t.c.textMuted }]}>{online ? 'Couldn’t load final match results.' : 'Final match results are unavailable offline.'}</Text>
        ) : feed.checkedAt !== null ? (
          <Text style={[styles.sub, { color: t.c.textMuted }]}>No official match results were posted.</Text>
        ) : <ActivityIndicator accessibilityLabel="Loading final match results" color={t.c.accentText} />}
    </View>
  );
}

function EventScores({ year, event, clips, onScores }: { year: SupportedYear; event: WatchEvent; clips: ClipActions; onScores: (rows: readonly WatchResult[]) => void }) {
  const t = useTheme();
  const watch = useTabMatchWatch();
  const key = watchKey(year, event.code);
  const ongoing = watch.state?.target.key === key && !watch.state.ended ? watch.state : null;
  const local = useMatchWatch(year, event, ongoing === null);
  const [asking, setAsking] = useState(false);
  const rows = ongoing?.rows ?? local.feed.rows;
  useEffect(() => { onScores(rows); }, [rows, onScores]);
  const checkedAt = ongoing ? ongoing.checkedAt : local.feed.checkedAt;
  const failures = ongoing?.failures ?? local.feed.failureCount;
  const fetching = ongoing?.checking ?? local.fetching;
  const update = ongoing?.update ?? local.feed.update;
  const check = ongoing ? watch.refresh : local.check;
  const available = isWeb && local.window === 'scheduled now' && canWatchInTab(event);
  const canNotify = Boolean(ongoing && supportsBrowserAlerts() && ongoing.alerts !== 'unavailable');
  return (
    <View style={styles.block}>
      <View style={styles.scoreTitleRow}>
        <Text accessibilityRole="header" style={[styles.scoreTitle, { color: t.c.text }]}>Match results</Text>
        <ModalButton label={fetching ? 'Checking…' : 'Refresh scores'} icon="rotate-cw" iconOnly disabled={fetching || !local.online} onPress={() => { void check(); }} />
      </View>
      <WatchFreshness compact rows={rows} checkedAt={checkedAt} timezone={event.timezone}
        failures={failures} online={local.online} visible={local.visible} following={!!ongoing} />
      <View style={styles.actions}>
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
      {rows.length > 0 && <ScoreRows rows={rows} timezone={event.timezone} clips={clips} />}
      {rows.length === 0 && !fetching && checkedAt !== null && local.online && !failures && (
        <Text style={[styles.sub, { color: t.c.textMuted }]}>No qualification or playoff scores have been posted yet.</Text>
      )}
    </View>
  );
}

function ScoreRows({ rows, timezone, clips, replay = false }: {
  rows: WatchResult[]; timezone: string | null; clips: ClipActions; replay?: boolean;
}) {
  const t = useTheme();
  return (
    <View>
        <View style={styles.result}>
          <Text style={[styles.matchCell, styles.heading, { color: t.c.textMuted }]}>Match</Text>
          <Text style={[styles.postedCell, styles.heading, { color: t.c.textMuted }]}>{timezone ? 'Posted (event time)' : 'Posted'}</Text>
          <Text style={[styles.scoreCell, styles.heading, { color: t.c.textMuted }]}>Red</Text>
          <Text style={[styles.scoreCell, styles.heading, { color: t.c.textMuted }]}>Blue</Text>
        </View>
        {rows.map((match) => {
          const video = officialMatchVideo(match.videoURL, clips.broadcastId);
          const selected = match.id === clips.selectedId;
          const timestamp = video?.startSeconds == null ? null : videoTimeLabel(video.startSeconds);
          const redTeams = match.red.teams.join(' · ');
          const blueTeams = match.blue.teams.join(' · ');
          const cells = <>
            <View style={styles.result}>
              <View style={styles.matchCell}>
                <Text style={[styles.label, { color: video && !replay ? t.c.accentText : t.c.text, textDecorationLine: video && !replay ? 'underline' : 'none' }]}>{match.label}</Text>
                {replay && video && <View style={styles.replayTime}>
                  <Feather name="play" size={10} color={t.c.accentText} />
                  <Text style={[styles.posted, { color: t.c.accentText, textDecorationLine: 'underline' }]}>{timestamp ?? 'Play clip'}</Text>
                </View>}
              </View>
              <Text style={[styles.postedCell, styles.posted, { color: t.c.textMuted }]}>{officialPostLabel(match, timezone, true).replace(/ event time$/, '')}</Text>
              <Text accessibilityLabel={`Red ${match.red.score}`} style={[styles.scoreCell, styles.label, { color: t.c.text }]}>{match.red.score}</Text>
              <Text accessibilityLabel={`Blue ${match.blue.score}`} style={[styles.scoreCell, styles.label, { color: t.c.text }]}>{match.blue.score}</Text>
            </View>
            {(!!redTeams || !!blueTeams) && (
              <View style={styles.alliances}>
                {!!redTeams && <Text style={[styles.allianceTeams, { color: t.c.textMuted }]}>Red {redTeams}</Text>}
                {!!blueTeams && <Text style={[styles.allianceTeams, { color: t.c.textMuted }]}>Blue {blueTeams}</Text>}
              </View>
            )}
          </>;
          const border = { borderTopColor: t.c.border };
          const teamsLabel = [
            redTeams && `red teams ${match.red.teams.join(', ')}`,
            blueTeams && `blue teams ${match.blue.teams.join(', ')}`,
          ].filter(Boolean).join('; ');
          return video ? (
            <Pressable key={match.id} accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={`Watch ${match.label}${replay && timestamp ? ` at ${timestamp}` : ''}, red ${match.red.score}, blue ${match.blue.score}${teamsLabel ? `; ${teamsLabel}` : ''}`}
              onPress={() => clips.selectClip({ ...video, id: match.id, label: match.label })}
              style={({ pressed }) => [styles.resultRow, styles.replayRow, border, { backgroundColor: selected || pressed ? t.c.surfaceHover : 'transparent' }]}>
              {cells}
            </Pressable>
          ) : <View key={match.id} style={[styles.resultRow, border]}>{cells}</View>;
        })}
    </View>
  );
}

function ModalButton({ label, icon, onPress, disabled = false, iconOnly = false }: {
  label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; disabled?: boolean; iconOnly?: boolean;
}) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={({ pressed }) => [styles.button, {
        backgroundColor: focus ? t.c.accentSoft : 'transparent', borderColor: focus ? t.c.accent : 'transparent', opacity: pressed || disabled ? 0.65 : 1,
      }]}>
      <Feather name={icon} size={iconOnly ? 17 : 14} color={t.c.accentText} />
      {!iconOnly && <Text style={[styles.label, { color: t.c.accentText }]}>{label}</Text>}
    </Pressable>
  );
}

const webBlur = { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as ViewStyle;
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  shortOverlay: { padding: 6 },
  shortHeader: { paddingVertical: 4 },
  shortBody: { padding: 8 },
  backdrop: { backgroundColor: 'rgba(7, 12, 22, 0.63)' },
  panel: { width: '100%', maxWidth: 1120, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1 },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 18 },
  body: { padding: 14, flex: 1, minHeight: 0 },
  content: { gap: 12, flex: 1, minHeight: 0 },
  split: { flexDirection: 'row', alignItems: 'stretch', gap: 22 },
  column: { minWidth: 0, flexShrink: 0 },
  videoWide: { flex: 1.65 },
  scoresWide: { flex: 1, borderLeftWidth: 1, paddingLeft: 14 },
  scoresStacked: { borderTopWidth: 1, paddingTop: 4 },
  scoreTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  scoreTitle: { fontSize: 15, fontWeight: '700' },
  scoreScroll: { flex: 1, minWidth: 0, minHeight: 0 },
  scoreBody: { gap: 10, paddingBottom: 4 },
  block: { gap: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 7 },
  floatingNotice: { alignItems: 'flex-start', gap: 4 },
  button: { minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: 6, minWidth: 44, justifyContent: 'center', borderRadius: 4, borderWidth: 1, paddingHorizontal: 5 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  replayRow: { minHeight: 44 },
  replayTime: { alignItems: 'center', flexDirection: 'row', gap: 3, marginTop: 3 },
  resultRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 5 },
  alliances: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  allianceTeams: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  heading: { fontSize: 10, fontWeight: '700' },
  matchCell: { flex: 0.95, minWidth: 0 },
  postedCell: { flex: 1.25, minWidth: 0 },
  posted: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  scoreCell: { width: 33, textAlign: 'right', fontVariant: ['tabular-nums'] },
  watchLinks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  inlineWatchLinks: { paddingHorizontal: 0, borderBottomWidth: 0, flexShrink: 0 },
  watchLink: { fontSize: 13, fontWeight: '700', paddingVertical: 12, minHeight: 44 },
  link: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', paddingVertical: 7 },
});
