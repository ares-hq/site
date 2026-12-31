import {
  advancementRules, bestPriorPoints, officialAdvancement, officialPointSnapshot, planPriorReports, listedDestinationTeams, publishedIncomingTeams,
  PRIOR_REPORT_LIMIT, PRIOR_ROSTER_LIMIT, regionalAllocation,
} from '@/api/event-advancement';
import { supabase } from '@/api/dashboardInfo';
import { supabaseAnonKey, supabaseUrl } from '@/api/publicSupabase';
import type { EventRegistration } from '@/api/event-registration-roster';
import { loadEventSeasonCatalog, verifiedDestinationCode } from '@/api/event-season-availability';
import { Link } from 'expo-router';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection, TextButton } from '@/components/shared/ui';
import { Cell, HeadCell, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

const first = (year: SupportedYear, code: string, suffix = '') =>
  `https://ftc-events.firstinspires.org/${year}/${encodeURIComponent(code)}${suffix}`;

async function getSource(year: SupportedYear, code: string | null, suffix: string, signal: AbortSignal) {
  const path = code ? '/' + encodeURIComponent(code) : '';
  const response = await fetch(`${supabaseUrl}/functions/v1/first/${year}/advancement${path}${suffix}`,
    { signal, headers: { apikey: supabaseAnonKey } });
  return response.ok ? response.json() : null;
}

type Result = {
  official: ReturnType<typeof officialAdvancement>;
  points: ReturnType<typeof officialPointSnapshot>;
  allocation: ReturnType<typeof regionalAllocation>;
};

async function trackedPoints(year: SupportedYear, code: string, roster: EventRegistration, signal: AbortSignal) {
  const teams = roster.teams.slice(0, PRIOR_ROSTER_LIMIT);
  const { data, error } = await supabase.from(`season_${year}`)
    .select('teamNumber,eventsAttended').in('teamNumber', teams.map(team => team.number)).abortSignal(signal);
  if (error || !Array.isArray(data)) throw new Error('Could not check tracked event history');
  const plan = planPriorReports(data, teams, code);
  const wanted = [...plan.keys()].slice(0, PRIOR_REPORT_LIMIT);
  const reports = new Map<string, NonNullable<ReturnType<typeof officialPointSnapshot>>>();
  // A single team history read and at most 20 deduplicated FIRST reports,
  // never a per-team fan-out, and only when the visitor asks to see them.
  for (let i = 0; i < wanted.length && !signal.aborted; i += 4) {
    await Promise.all(wanted.slice(i, i + 4).map(async (eventCode) => {
      const points = await getSource(year, eventCode, '/points', signal).then(officialPointSnapshot).catch(() => null);
      if (points) reports.set(eventCode, points);
    }));
  }
  return { rows: bestPriorPoints(teams, plan, reports), reports: reports.size,
    tracked: plan.size, bounded: roster.teams.length > teams.length, completeRoster: roster.status === 'listed' };
}

function PriorRosterPoints({ year, code, roster }: { year: SupportedYear; code: string; roster: EventRegistration }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Awaited<ReturnType<typeof trackedPoints>> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!expanded || data || failed) return;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 14_000);
    void trackedPoints(year, code, roster, controller.signal).then((value) => {
      if (active) setData(value);
    }, () => {
      if (active) setFailed(true);
    }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt, code, data, expanded, failed, roster, year]);
  const small = { color: t.c.textMuted, fontSize: 12, lineHeight: 17 } as const;
  return <View style={{ gap: 7 }}>
    <TextButton label={expanded ? 'Hide prior event points' : 'Show prior event points'} icon={expanded ? 'chevron-up' : 'chevron-down'} expanded={expanded}
      onPress={() => setExpanded((value) => !value)} />
    {expanded && <>
      <Text style={small}>Best published FIRST advancement points from a tracked earlier event, sorted by points. They do not carry into this event.</Text>
      {failed ? <><Text style={small}>Couldn’t load earlier reports.</Text>
        <TextButton label="Try again" icon="refresh-cw" onPress={() => { setFailed(false); setAttempt((value) => value + 1); }} />
      </> : !data ? <Text accessibilityLiveRegion="polite" style={small}>Checking earlier reports…</Text> : <>
        <Text style={small}>{data.tracked ? `Checked ${data.reports} of ${data.tracked} tracked event reports.` : 'No earlier tracked events for these teams.'}
          {!data.completeRoster ? ' Registration list is partial.' : ''}
          {data.bounded ? ` Showing the first ${PRIOR_ROSTER_LIMIT} registered teams.` : ''}</Text>
        <TableShell>
          <TableHead><HeadCell label="Registered team" flex={1} /><HeadCell label="Points" width={58} align="right" /><HeadCell label="Prior event" width={104} align="right" /></TableHead>
          {data.rows.map((row, i) => <TableRow key={row.number} first={i === 0} last={i === data.rows.length - 1}>
            <Cell flex={1}>{row.number} · {row.name}</Cell>
            <Cell width={58} align="right" numeric>{row.best?.points ?? '—'}</Cell>
            <Cell width={104} align="right" tone="muted">{row.best?.code ?? '—'}</Cell>
          </TableRow>)}
        </TableShell>
      </>}
    </>}
  </View>;
}

function DestinationRoster({ year, code, destination, roster }: {
  year: SupportedYear; code: string; destination: string; roster: EventRegistration;
}) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [source, setSource] = useState<{ raw: unknown } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!expanded || source || failed) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);
    let active = true;
    void getSource(year, destination, '/source', controller.signal).then(raw => {
      if (!Array.isArray(raw)) throw new Error('Destination report unavailable');
      if (active) setSource({ raw });
    }).catch(() => { if (active) setFailed(true); }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [attempt, destination, expanded, failed, source, year]);
  const listed = source ? listedDestinationTeams(source.raw, roster.teams, code) : null;
  const small = { color: t.c.textMuted, fontSize: 12, lineHeight: 17 } as const;
  return <View style={{ gap: 7 }}>
    <TextButton label={expanded ? 'Hide already-listed teams' : 'Show already-listed teams'} icon={expanded ? 'chevron-up' : 'chevron-down'}
      expanded={expanded} onPress={() => setExpanded(value => !value)} />
    {expanded && <>
      <Text style={small}>Registered teams with a published non-declined advancement from another event to {destination}. Other teams’ eligibility is not established by this report. All teams remain scoutable.</Text>
      {failed ? <><Text style={small}>Couldn’t load the destination report.</Text>
        <TextButton label="Retry destination report" icon="refresh-cw" onPress={() => { setFailed(false); setAttempt(n => n + 1); }} />
      </> : !listed ? <Text accessibilityLiveRegion="polite" style={small}>Checking the FIRST destination report…</Text>
        : <>
          <Text accessibilityLiveRegion="polite" style={small}>{listed.length} of {roster.teams.length} listed teams already appear in the destination report.{roster.status === 'partial' ? ' Registration list is partial.' : ''}</Text>
          {listed.length > 0 && <TableShell minTableWidth={290}>
            <TableHead><HeadCell label="Registered team" flex={1} /><HeadCell label="Advancing from" width={112} align="right" /></TableHead>
            {listed.map((team, i) => <TableRow key={team.number} first={i === 0} last={i === listed.length - 1}>
              <Cell flex={1}>{team.number} · {team.name}</Cell>
              <Cell width={112} align="right" tone="muted">{team.sources.join(', ')}</Cell>
            </TableRow>)}
          </TableShell>}
        </>}
      <Link href={first(year, destination, '/advancement') as `https://${string}`} target="_blank" rel="noopener noreferrer"
        style={{ ...small, color: t.c.accentText }}>View destination report on FIRST ↗</Link>
    </>}
  </View>;
}

function IncomingAdvancement({ year, code }: { year: SupportedYear; code: string }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [teams, setTeams] = useState<ReturnType<typeof publishedIncomingTeams>>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!expanded || teams || failed) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);
    let active = true;
    void getSource(year, code, '/source', controller.signal).then(raw => {
      const rows = publishedIncomingTeams(raw, code);
      if (!rows) throw new Error('Incoming advancement report unavailable');
      if (active) setTeams(rows);
    }).catch(() => { if (active) setFailed(true); }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [attempt, code, expanded, failed, teams, year]);
  const small = { color: t.c.textMuted, fontSize: 12, lineHeight: 17 } as const;
  return <View style={{ gap: 7 }}>
    <TextButton label={expanded ? 'Hide incoming advancement' : 'Show incoming advancement'} icon={expanded ? 'chevron-up' : 'chevron-down'} expanded={expanded} onPress={() => setExpanded(v => !v)} />
    {expanded && <>
      <Text style={small}>FIRST’s published, non-declined advancement entries from feeder events. Not the official event roster; more teams may be added.</Text>
      {failed ? <><Text style={small}>Couldn’t load incoming advancement.</Text><TextButton label="Retry incoming report" icon="refresh-cw" onPress={() => { setFailed(false); setAttempt(n => n + 1); }} /></>
        : !teams ? <Text style={small} accessibilityLiveRegion="polite">Checking incoming advancement…</Text>
        : <>
          <Text style={small} accessibilityLiveRegion="polite">{teams.length ? `${teams.length} teams appear in published feeder reports.` : 'No positive advancement entries reported yet.'}</Text>
          {teams.length > 0 && <TableShell minTableWidth={260}>
            <TableHead><HeadCell label="Team" flex={1} /><HeadCell label="Advancing from" width={130} align="right" /></TableHead>
            {teams.map((team, i) => <TableRow key={team.number} first={i === 0} last={i === teams.length - 1}>
              <Cell flex={1}>{team.number}</Cell><Cell width={130} align="right" tone="muted">{team.sources.join(', ')}</Cell>
            </TableRow>)}
          </TableShell>}
        </>}
      <Link href={first(year, code, '/advancement') as `https://${string}`} target="_blank" rel="noopener noreferrer" style={{ ...small, color: t.c.accentText }}>View incoming report on FIRST ↗</Link>
    </>}
  </View>;
}

function AdvancementSources({ year, code, upcoming, roster, catalog, eventType }: {
  year: SupportedYear; code: string; upcoming: boolean; roster?: EventRegistration; eventType?: string;
  catalog: Awaited<ReturnType<typeof loadEventSeasonCatalog>> | null;
}) {
  const t = useTheme();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [showPoints, setShowPoints] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);
    let active = true;
    const query = (key: string | null, suffix = '') => getSource(year, key, suffix, controller.signal).catch(() => null);
    void (async () => {
      const pointYears = advancementRules(year).points;
      const [officialRaw, pointsRaw] = await Promise.all([query(code), pointYears ? query(code, '/points') : null]);
      const official = officialAdvancement(officialRaw);
      const fallback = pointYears && official?.slots == null ? await query(null) : null;
      const allocation = official?.slots != null ? { slots: official.slots, reserved: official.reserved ?? 0 }
        : regionalAllocation(fallback, code);
      if (active) setResult({ official, points: officialPointSnapshot(pointsRaw), allocation });
    })().finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [attempt, code, year]);

  const small = { color: t.c.textMuted, fontSize: 12, lineHeight: 17 } as const;
  const destination = verifiedDestinationCode(catalog, year, code, result?.official?.destination ?? null);
  const capstone = upcoming && year === 2026 && eventType === '6';
  return <View style={{ gap: 7 }}>
    {!result ? <Text accessibilityLiveRegion="polite" style={small}>Checking FIRST’s published advancement data…</Text> : <>
      {capstone ? <>
        <Text style={small}>FIRST publishes combined Championship and Premier allocations. These are not assignments to this event.</Text>
        <Link href={first(year, code, '/advancement') as `https://${string}`} target="_blank" rel="noopener noreferrer" style={{ ...small, color: t.c.accentText }}>View regional allocations on FIRST ↗</Link>
      </> : result.allocation
        ? <Text style={{ ...small, color: t.c.text, fontWeight: '600' }}>{result.allocation.slots} allocated {result.allocation.slots === 1 ? 'slot' : 'slots'}
          {result.allocation.reserved > 0 ? ` · ${result.allocation.reserved} reserved for FIRST Championship` : ''}</Text>
        : <Text style={small}>{result.official ? 'FIRST hasn’t published a slot count for this event.' : 'Couldn’t verify the slot count from FIRST.'}</Text>}
      {!!result.official?.destination && <Text style={small}>Destination: {result.official.destination}</Text>}
      {!!result.official?.rows.length && <>
        <Text style={small}>Rows follow FIRST’s criteria order. An eligible appearance is not confirmation of an invitation.</Text>
        <TableShell>
          <TableHead><HeadCell label="Team" width={72} /><HeadCell label="Criterion" flex={1} /><HeadCell label="Status" flex={1} /></TableHead>
          {result.official.rows.map((row, index) => <TableRow key={`${row.order}:${row.team}:${index}`} first={index===0} last={index===result.official!.rows.length-1}>
            <Cell width={72}>{row.team ?? '—'}</Cell><Cell flex={1}>{row.criteria ?? '—'}</Cell><Cell flex={1}>{row.status}</Cell>
          </TableRow>)}
        </TableShell>
      </>}
      {!!result.points?.length && <>
        <TextButton label={showPoints ? 'Hide this event’s points' : 'Show this event’s points'} icon={showPoints ? 'chevron-up' : 'chevron-down'} expanded={showPoints}
          onPress={() => setShowPoints((value) => !value)} />
        {showPoints && <><Text style={small}>Posted points may change. This is not an advancement prediction.</Text><TableShell>
          <TableHead><HeadCell label="Team" flex={1} /><HeadCell label="Points" width={80} align="right" /></TableHead>
          {result.points.map((item, index) => <TableRow key={item.team} first={index===0} last={index===result.points!.length-1}>
            <Cell flex={1}>{item.team}</Cell><Cell width={80} align="right" numeric>{item.total}</Cell>
          </TableRow>)}
        </TableShell></>}
      </>}
      {upcoming && year === 2026 && eventType === '4' && roster?.status === 'empty' &&
        <IncomingAdvancement year={year} code={code} />}
      {upcoming && destination && roster && roster.teams.length > 0 &&
        <DestinationRoster key={`${year}:${code}:${destination}`} year={year} code={code} destination={destination} roster={roster} />}
      {upcoming && advancementRules(year).points && roster && roster.teams.length > 0 &&
        <PriorRosterPoints year={year} code={code} roster={roster} />}
      {!capstone && !result.official && !result.allocation && !result.points?.length &&
        <TextButton label="Check again" icon="refresh-cw" onPress={() => { setResult(null); setAttempt((n) => n + 1); }} />}
    </>}
    <TextButton label="Event on FIRST" icon="external-link"
      onPress={() => { void Linking.openURL(first(year, code)).catch(() => {}); }} />
  </View>;
}

export default function EventAdvancement({ year, code, upcoming = false, roster, catalog = null, eventType }: {
  year: SupportedYear; code: string; upcoming?: boolean; roster?: EventRegistration; eventType?: string;
  catalog?: Awaited<ReturnType<typeof loadEventSeasonCatalog>> | null;
}) {
  if (!advancementRules(year).criteria || !/^[a-z0-9][a-z0-9_-]{1,31}$/i.test(code)) return null;
  return <CollapsibleSection key={`${year}:${code}:${upcoming}`} title="Official advancement" defaultCollapsed={!upcoming}>
    <AdvancementSources year={year} code={code} upcoming={upcoming} roster={roster} catalog={catalog} eventType={eventType} />
  </CollapsibleSection>;
}
