import { getCachedMatchScoreDetails, getMatchScoreDetails } from '@/api/match-scores';
import { MatchInfo, SupportedYear } from '@/api/utils/types';
import FieldPreview from '@/components/field/FieldPreview';
import { webTransition } from '@/components/shared/motion';
import { TeamPill } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MatchScoreBreakdown from './MatchScoreBreakdown';
import type { Stage } from './event-match-list';
import type { PublishedMatch } from '@/components/scouting/publishedSchedule';
import type { MatchForecast } from '@/components/scouting/matchForecast';
import { formatScheduleTime } from '@/components/scouting/match-watch/nextUpModel';

const RED = { light: '#DC2626', dark: '#F87171' };
const BLUE = { light: '#2563EB', dark: '#60A5FA' };

type Props = {
  match: MatchInfo;
  seasonYear: SupportedYear;
  showFieldDetails?: boolean;
  eventCode?: string;
  /** team number ringed inside the alliance pills (controlled by the parent) */
  highlightTeam?: number;
  compact?: boolean;
  first?: boolean;
  last?: boolean;
  /** deep-link target: start expanded and scroll into view */
  defaultOpen?: boolean;
  /** parent decides: first tap highlights, a tap on the already-highlighted team navigates */
  onTeam?: (n: number) => void;
};

export default function MatchResultRow({ match, seasonYear, eventCode, showFieldDetails, highlightTeam, compact, first, last, defaultOpen, onTeam }: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const stack = compact || width < 640;

  const [open, setOpen] = useState(!!defaultOpen);
  const wrapRef = useRef<any>(null);

  useEffect(() => {
    if (!defaultOpen || Platform.OS !== 'web') return;
    const id = setTimeout(() => {
      const node: any = wrapRef.current;
      node?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }, 250);
    return () => clearTimeout(id);
  }, [defaultOpen]);
  const [detailsResult, setDetailsResult] = useState<{ key: string; score: unknown } | null>(null);
  const level = match.matchType === 'PLAYOFF' ? 'playoff' : match.matchType === 'PRACTICE' ? 'practice' : 'qual';
  const detailsKey = `${seasonYear}:${eventCode ?? ''}:${level}:${match.matchNumber}`;
  const resolvedKey = detailsResult?.key;
  const details = resolvedKey === detailsKey ? detailsResult?.score : null;
  const loadingDetails = Boolean(open && eventCode && resolvedKey !== detailsKey);

  useEffect(() => {
    if (!open || !eventCode || resolvedKey === detailsKey) return;
    let live = true;
    getCachedMatchScoreDetails(seasonYear, eventCode, level, match.matchNumber)
      .then((score) => {
        if (live) setDetailsResult({ key: detailsKey, score });
      })
      .catch((err: unknown) => {
        if (!live) return;
        console.error('match breakdown:', err);
        setDetailsResult({ key: detailsKey, score: null });
      });
    return () => { live = false; };
  }, [detailsKey, eventCode, level, match.matchNumber, open, resolvedKey, seasonYear]);

  const redScore = match.redAlliance.totalPoints ?? 0;
  const blueScore = match.blueAlliance.totalPoints ?? 0;
  const redC = t.isDark ? RED.dark : RED.light;
  const blueC = t.isDark ? BLUE.dark : BLUE.light;

  const toggle = () => {
    if (!open && details == null) setDetailsResult(null);
    setOpen(!open);
  };

  const teamNumbers = (alliance: MatchInfo['redAlliance']) =>
    [alliance.team_1?.teamNumber, alliance.team_2?.teamNumber].filter((n): n is number => n != null);
  const idBlock = <MatchId code={String(match.matchNumber)} stage={match.matchType} />;
  const scoreBlock = <MatchScore red={redScore} blue={blueScore} />;

  const chevron = (
    <Feather
      name="chevron-down"
      size={16}
      color={open ? t.c.accent : t.c.textFaint}
      style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
    />
  );

  return (
    <View ref={wrapRef} style={!(last && !open) ? { borderBottomWidth: 1, borderBottomColor: t.c.border } : undefined}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        aria-expanded={open}
        style={({ hovered }: any) => [
          styles.row,
          compact && styles.compactRow,
          webTransition('background-color'),
          (open || hovered) && { backgroundColor: t.c.rowHover },
          Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null,
        ]}
      >
        <MatchRowLayout compact={compact} stack={stack} id={idBlock} score={scoreBlock} trailing={chevron}
          red={teamNumbers(match.redAlliance)} blue={teamNumbers(match.blueAlliance)}
          highlightTeam={highlightTeam} onTeam={onTeam} />
      </Pressable>

      {open && (
        <View style={[styles.breakdown, { backgroundColor: t.c.bg, borderTopColor: t.c.hairline }]}>
          {!(seasonYear === 2026 && level !== 'practice' && eventCode && !loadingDetails) && <View style={styles.breakdownHead}>
            <Text style={[styles.breakdownLabel, { color: t.c.textMuted }]}>Score breakdown</Text>
            <View style={styles.breakdownTotals}>
              <Text style={[styles.btNum, { color: redC }]}>{redScore}</Text>
              <Text style={{ color: t.c.textFaint, fontSize: 12 }}>vs</Text>
              <Text style={[styles.btNum, { color: blueC }]}>{blueScore}</Text>
            </View>
          </View>}
          {!eventCode ? (
            <Text style={{ color: t.c.textFaint, fontSize: 12, paddingVertical: 10 }}>
              Score breakdown isn&apos;t available for this match.
            </Text>
          ) : (
            <MatchScoreBreakdown match={match} seasonYear={seasonYear} matchScoreDetails={details} loadingScores={loadingDetails} />
          )}
          {level !== 'practice' && (
            <FieldPreview key={detailsKey} seasonYear={seasonYear} showFieldDetails={showFieldDetails} match={{ label: String(match.matchNumber), rawScore: details, loading: loadingDetails }} />
          )}
        </View>
      )}
    </View>
  );
}

function MatchId({ code, stage }: { code: string; stage: string }) {
  const t = useTheme();
  return <View style={styles.idRow}>
    <Text style={[styles.code, { color: t.c.text }]} numberOfLines={1}>{code}</Text>
    <View style={[styles.badge, { borderColor: t.c.border }]}>
      <Text style={[styles.badgeText, { color: t.c.textFaint }]}>
        {stage === 'PRACTICE' ? 'Practice' : stage === 'PLAYOFF' ? 'Playoff' : 'Qual'}
      </Text>
    </View>
  </View>;
}

function MatchScore({ red, blue }: { red: number; blue: number }) {
  const t = useTheme();
  const tie = red === blue;
  const redC = t.isDark ? RED.dark : RED.light;
  const blueC = t.isDark ? BLUE.dark : BLUE.light;
  return <View style={styles.scoreCol}>
    <Text style={[styles.score, { color: red > blue ? redC : tie ? t.c.text : t.c.textFaint, fontWeight: red > blue ? '800' : '600' }]}>{red}</Text>
    <Text style={[styles.sep, { color: t.c.textFaint }]}>–</Text>
    <Text style={[styles.score, { color: blue > red ? blueC : tie ? t.c.text : t.c.textFaint, fontWeight: blue > red ? '800' : '600' }]}>{blue}</Text>
  </View>;
}

function MatchRowLayout({ stack, compact, id, score, trailing, red, blue, highlightTeam, onTeam }: {
  stack: boolean; compact?: boolean; id: React.ReactNode; score: React.ReactNode; trailing: React.ReactNode;
  red: number[]; blue: number[]; highlightTeam?: number; onTeam?: (n: number) => void;
}) {
  const t = useTheme();
  const redC = t.isDark ? RED.dark : RED.light;
  const blueC = t.isDark ? BLUE.dark : BLUE.light;
  const pills = (teams: number[], side: 'red' | 'blue') => teams.map((number) =>
    <TeamPill key={number} teamNumber={number} side={side} highlight={highlightTeam === number}
      onPress={onTeam ? () => onTeam(number) : undefined} />
  );
  return stack ? (
    <View style={[styles.stack, compact && styles.stackCompact]}>
      <View style={[styles.stackTop, compact && styles.stackTopCompact]}>
        {compact ? <View style={styles.stackId}>{id}</View> : id}
        {score}{trailing}
      </View>
      <View style={styles.allianceStacked}>
        <View style={[styles.sideTag, { backgroundColor: redC }]}><Text style={styles.sideTagText}>R</Text></View>
        <View style={styles.pillWrap}>{pills(red, 'red')}</View>
      </View>
      <View style={styles.allianceStacked}>
        <View style={[styles.sideTag, { backgroundColor: blueC }]}><Text style={styles.sideTagText}>B</Text></View>
        <View style={styles.pillWrap}>{pills(blue, 'blue')}</View>
      </View>
    </View>
  ) : (
    <>
      <View style={styles.idColWide}>{id}</View>
      <View style={[styles.pillWrap, styles.redSide]}>{pills(red, 'red')}</View>
      {score}
      <View style={[styles.pillWrap, styles.blueSide]}>{pills(blue, 'blue')}</View>
      <View style={{ marginLeft: 4 }}>{trailing}</View>
    </>
  );
}

/** Keep the same row when the posted result arrives before the detailed feed. */
export function ScheduledMatchRow({ match, stage, timezone, last, compact, highlightTeam, onTeam, eventCode, seasonYear, forecast }: {
  match: PublishedMatch; stage: Stage; timezone: string | null; last?: boolean; compact?: boolean;
  eventCode: string; seasonYear: SupportedYear; forecast?: MatchForecast;
  highlightTeam?: number; onTeam?: (n: number) => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const code = stage === 'PRACTICE' ? `Pr-${match.number}` : match.resultKey ??
    (stage === 'QUALIFICATION' ? `Q-${match.number}` : `P-${match.series || 'F'}-${match.number}`);
  const when = match.timeLabel ?? (match.time && formatScheduleTime(match.time, timezone));
  const compactTime = when?.match(/\b\d{1,2}:\d{2}\s*[AP]M\b/i)?.[0] ?? undefined;
  const status = when ? (match.timeKind === 'actual' ? 'Started at' : 'Scheduled at') : 'Time not posted';
  const scheduleTime = <Text accessibilityLabel={when ? `${status} ${when}` : status}
    style={[styles.scheduleText, { color: t.c.textMuted }]}>
    {status}{compactTime ? ' ' + compactTime.replace(/\s+/g, ' ') : ''}
  </Text>;
  const score = match.score ? <MatchScore red={match.score.red} blue={match.score.blue} /> :
    <View style={styles.scheduleCol}>
      {forecast && (
        <View style={styles.forecastCol}>
          <Text style={[styles.forecastBadge, { color: t.c.textMuted, borderColor: t.c.border }]}>PRED</Text>
          <Text accessibilityLabel={`Predicted before opponent penalties: Red ${forecast.red}, Blue ${forecast.blue}`}
            style={[styles.forecastScore, { color: t.c.textMuted }]}>
            {forecast.red} – {forecast.blue}
          </Text>
        </View>
      )}
      {scheduleTime}
    </View>;
  const [open, setOpen] = useState(false);
  const [attempt, retry] = useState(0);
  const [report, setReport] = useState<{ key: string; data: unknown } | null>(null);
  const red = match.score?.red;
  const blue = match.score?.blue;
  const practice = stage === 'PRACTICE';
  const hasScore = red !== undefined && blue !== undefined;
  const expandable = practice || hasScore;
  const key = `${eventCode}:${seasonYear}:${code}:${red}:${blue}:${attempt}`;
  const details = report?.key === key ? report.data : null;
  const loading = open && !practice && hasScore && !!eventCode && report?.key !== key;

  useEffect(() => {
    if (!open || practice || red === undefined || blue === undefined || !eventCode || report?.key === key) return;
    let active = true;
    const level = stage === 'PLAYOFF' ? 'playoff' : 'qual';
    const series = level === 'playoff' ? Number(code.split('-')[1]) || 0 : undefined;
    void getMatchScoreDetails(seasonYear, eventCode, level, series, match.number, true).then((raw: unknown) => {
      const row = raw as { matchNumber?: number; alliances?: { alliance?: string; totalPoints?: number }[] } | null;
      const alliances = Array.isArray(row?.alliances) ? row.alliances : [];
      const verified = row?.matchNumber === match.number && alliances.length === 2 &&
        alliances.some((a) => (typeof a?.alliance === 'string' ? a.alliance.trim().toLowerCase() : '') === 'red' && a.totalPoints === red) &&
        alliances.some((a) => (typeof a?.alliance === 'string' ? a.alliance.trim().toLowerCase() : '') === 'blue' && a.totalPoints === blue);
      if (active) setReport({ key, data: verified ? raw : null });
    }).catch(() => { if (active) setReport({ key, data: null }); });
    return () => { active = false; };
  }, [open, practice, red, blue, eventCode, report?.key, key, stage, code, seasonYear, match.number]);

  useEffect(() => {
    if (!open || attempt !== 0 || report?.key !== key || report.data) return;
    const timer = setTimeout(() => {
      if (Platform.OS !== 'web' || (!document.hidden && navigator.onLine !== false)) retry(1);
    }, 12_000);
    return () => clearTimeout(timer);
  }, [open, attempt, report, key]);

  const layout = <MatchRowLayout compact={compact} stack={compact || width < 640} id={<MatchId code={code} stage={stage} />} score={score}
    trailing={expandable ? <Feather name="chevron-down" size={16} color={open ? t.c.accent : t.c.textFaint}
      style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} /> : <View style={styles.chevronSpace} />}
    red={match.red} blue={match.blue} highlightTeam={highlightTeam} onTeam={onTeam} />;
  return <View style={!(last && !open) ? { borderBottomWidth: 1, borderBottomColor: t.c.border } : undefined}>
    {expandable ? (
      <Pressable accessibilityRole="button" aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ hovered }: any) => [styles.row, compact && styles.compactRow, webTransition('background-color'),
          (open || hovered) && { backgroundColor: t.c.rowHover }]}>
        {layout}
      </Pressable>
    ) : <View style={[styles.row, compact && styles.compactRow]}>{layout}</View>}
    {open && expandable && (
      <View style={[styles.breakdown, { backgroundColor: t.c.bg, borderTopColor: t.c.hairline }]}>
        {practice ? (
          <>
            <Text style={[styles.breakdownLabel, { color: t.c.textMuted }]}>Practice details</Text>
            <Text style={[t.font.small, { color: t.c.text }]}>{when ? `${status} ${when}` : status}</Text>
            {match.score ? <PracticeScoreBreakdown match={match.score} seasonYear={seasonYear} />
              : <Text style={[t.font.small, { color: t.c.textMuted }]}>No practice score posted yet.</Text>}
          </>
        ) : red !== undefined && blue !== undefined && (
          <>
            <View style={styles.breakdownHead}>
              <Text style={[styles.breakdownLabel, { color: t.c.textMuted }]}>Score breakdown</Text>
              <MatchScore red={red} blue={blue} />
            </View>
            <MatchScoreBreakdown seasonYear={seasonYear} matchScoreDetails={details} loadingScores={false}
              match={{ date: match.score?.postedAt ?? '', matchType: stage,
                redAlliance: { totalPoints: red }, blueAlliance: { totalPoints: blue } }} />
            {loading ? (
              <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>Checking for detailed scoring…</Text>
            ) : details ? (
              <FieldPreview key={key} seasonYear={seasonYear} showFieldDetails={false}
                match={{ label: code, rawScore: details, loading: false }} />
            ) : (
              <View style={styles.detailsActions}>
                <Text style={[t.font.small, { color: t.c.textMuted }]}>Detailed scoring isn’t available yet.</Text>
                {!!eventCode && <Pressable accessibilityRole="button" onPress={() => retry((n) => n + 1)}>
                  <Text style={[t.font.small, { color: t.c.accentText }]}>Retry breakdown</Text>
                </Pressable>}
              </View>
            )}
          </>
        )}
      </View>
    )}
  </View>;
}

function PracticeScoreBreakdown({ match, seasonYear }: {
  match: NonNullable<PublishedMatch['score']>; seasonYear: SupportedYear;
}) {
  // FIRST's practice result combines driver control and endgame. As in the
  // bot, subtract auto and the opponent's foul points from the final score.
  const driver = (total: number, auto?: number, opponentFouls?: number) => {
    if (auto === undefined || opponentFouls === undefined) return undefined;
    const points = total - auto - opponentFouls;
    return points >= 0 ? points : undefined;
  };
  return <MatchScoreBreakdown seasonYear={seasonYear} matchScoreDetails={null} loadingScores={false}
    match={{ date: match.postedAt, matchType: 'PRACTICE',
      redAlliance: { totalPoints: match.red, autoPoints: match.redAuto, foulPointsCommitted: match.redFouls,
        practiceDriverPoints: driver(match.red, match.redAuto, match.blueFouls) },
      blueAlliance: { totalPoints: match.blue, autoPoints: match.blueAuto, foulPointsCommitted: match.blueFouls,
        practiceDriverPoints: driver(match.blue, match.blueAuto, match.redFouls) } }} />;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  compactRow: { paddingHorizontal: 12, paddingVertical: 9 },
  stack: { flex: 1, minWidth: 0, gap: 9 },
  stackCompact: { gap: 5 },
  stackTopCompact: { gap: 6 },
  stackId: { flex: 1, minWidth: 0 },
  stackTop: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between' },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  idColWide: { width: 150 },
  code: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'], flexShrink: 0 },
  badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, borderWidth: 1, flexShrink: 0 },
  badgeText: { fontSize: 9.5, fontWeight: '700' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  redSide: { flex: 1, justifyContent: 'flex-end' },
  blueSide: { flex: 1, justifyContent: 'flex-start' },
  allianceStacked: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideTag: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  sideTagText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  scoreCol: { width: 108, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 9 },
  scheduleCol: { width: 108, alignItems: 'center' },
  forecastCol: { alignItems: 'center', gap: 1, marginBottom: 2 },
  forecastBadge: { borderWidth: 1, borderRadius: 3, fontSize: 8, lineHeight: 11, fontWeight: '700', paddingHorizontal: 4 },
  forecastScore: { fontSize: 15, lineHeight: 19, fontWeight: '600', fontVariant: ['tabular-nums'],
    ...Platform.select({ web: { filter: 'blur(0.2px)' } as any, default: {} }) },
  scheduleText: { textAlign: 'center', fontSize: 11, lineHeight: 14 },
  chevronSpace: { width: 16 },
  score: { fontSize: 18, fontVariant: ['tabular-nums'] },
  sep: { fontSize: 13 },
  breakdown: { borderTopWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
  detailsActions: { paddingTop: 8, gap: 8, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  breakdownHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  breakdownLabel: { fontSize: 12, fontWeight: '700' },
  breakdownTotals: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  btNum: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});

