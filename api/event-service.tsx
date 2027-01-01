import { readPublishedSchedule, type PublishedMatch } from '@/components/scouting/publishedSchedule';
import { rememberEventRegistrations } from "./registration-rankings";
import { readEventRegistration, type EventRegistration } from "./event-registration-roster";
import { readEventScoringModel, type EventScoringData } from "./event-scoring-model";
import { isPostedEventResult } from "./event-results-state";
import { qualificationLineups, type QualificationLineup } from "./algorithms/schedule-strength";
import { calculateTeamOPR } from "./algorithms/calcOPR";
import { extractTeamNumbers, processMatches } from "./match-processor";
import { ApiClient } from "./utils/api-client";
import { EventInfo, EventSchedule, SupportedYear } from "./utils/types";
import { formatOrdinal } from "./utils/utils";

/**
 * Merges match schedules with detailed score data.
 * Prioritizes score data over schedule data when conflicts occur.
 */
function mergeMatchData(schedule: any[], qualScores: any[], playoffScores: any[]) {
  const matchMap = new Map();
  // Helper to create a truly unique key for playoffs vs quals
  const getMatchKey = (m: any) => {
    const level = m.tournamentLevel || m.matchLevel || 'UNKNOWN';
    const matchNum = m.matchNumber;
    const series = m.series || 0; // Use actual series number for playoffs
    return `${level}-${matchNum}-${series}`;
  };

  schedule.forEach(m => matchMap.set(getMatchKey(m), m));

  [...qualScores, ...playoffScores].forEach(m => {
    const key = getMatchKey(m);
    if (matchMap.has(key)) {
      const existing = matchMap.get(key);
      // Merge the two, ensuring score data from the score-endpoints wins
      matchMap.set(key, { ...existing, ...m });
    }
  });

  return Array.from(matchMap.values());
}
/**
 * Calculates win/loss/tie record and average scores for a specific team.
 */
function calculateTeamStats(matches: any[], team: number) {
  let wins = 0, ties = 0, totalScore = 0;
  const teamMatches = matches.filter(m => m.matchType !== 'PRACTICE');

  teamMatches.forEach(m => {
    const isRed = m.redAlliance.team_1?.teamNumber === team || m.redAlliance.team_2?.teamNumber === team;
    const myScore = isRed ? m.redAlliance.totalPoints : m.blueAlliance.totalPoints;
    const oppScore = isRed ? m.blueAlliance.totalPoints : m.redAlliance.totalPoints;

    if (myScore > oppScore) wins++;
    else if (myScore === oppScore) ties++;
    totalScore += myScore;
  });

  const count = teamMatches.length;
  return {
    winRate: count ? Number(((wins / count) * 100).toFixed(1)) : 0,
    averageScore: count ? Number((totalScore / count).toFixed(2)) : 0,
    record: `${wins}-${count - wins - ties}-${ties}`
  };
}

// --- Main Exported Functions ---

const loadEventSources = (eventCode: string, season: SupportedYear, dashboardApi?: ApiClient) => {
  const api = dashboardApi ?? new ApiClient();
  return Promise.all([
    api.fetchEvents(season, eventCode),
    api.fetchMatches(season, eventCode),
    api.fetchQualScores(season, eventCode),
    api.fetchPlayoffScores(season, eventCode),
    dashboardApi ? api.fetchEventRosterPage(season, eventCode) : api.fetchTeams(season, eventCode),
  ]);
};

type EventSources = Awaited<ReturnType<typeof loadEventSources>>;
function buildEvent(eventCode: string, season: SupportedYear, sources: EventSources, postedOnly = false): EventInfo {
  const [eventRes, matchesRes, qualRes, playoffRes, teamsRes] = sources;
  const sourceMatches = Array.isArray(matchesRes?.matches) ? matchesRes.matches : [];
  const allMatches = mergeMatchData(postedOnly ? sourceMatches.filter(isPostedEventResult) : sourceMatches,
    qualRes.matchScores || [], playoffRes.matchScores || []);
  const teams = Array.isArray(teamsRes?.teams) ? teamsRes.teams : [];
  const teamNameMap = new Map<number, string>(teams.map((t: any) => [t.teamNumber as number, t.nameShort as string]));
  const event = eventRes.events?.find((row: any) => typeof row?.code === 'string' && row.code.toUpperCase() === eventCode.toUpperCase());

  return {
    name: event?.name || eventCode,
    date: event?.dateStart ? new Date(event.dateStart).toLocaleDateString() : 'Unknown',
    location: [event?.city, event?.stateprov].filter(Boolean).join(', '),
    eventCode,
    type: typeof event?.type === 'string' ? event.type : undefined,
    teamCount: (postedOnly && teamNameMap.size) || extractTeamNumbers(allMatches).size,
    winRate: 0, OPR: 0, averageScore: 0, place: '', record: '', achievements: '',
    matches: processMatches(allMatches, season, teamNameMap),
  };
}

export async function getEventData(eventCode: string, season: SupportedYear): Promise<EventInfo> {
  return buildEvent(eventCode, season, await loadEventSources(eventCode, season));
}

/** Fetch only FIRST's published roster while qualification scores are pending. */
export async function getEventRoster(eventCode: string, season: SupportedYear, firstTimeoutMs = 4500): Promise<EventRegistration> {
  const api = new ApiClient();
  return readEventRegistration(await api.fetchEventRosterPage(season, eventCode, undefined, firstTimeoutMs),
    (page) => api.fetchEventRosterPage(season, eventCode, page));
}

/** ScoutSheet already verified this edition and started its roster read.
 * Fetch only qualification details and match results for the scoring view. */
export async function getScoutEventData(eventCode: string, season: SupportedYear,
  metadata: Record<string, unknown>, knownRoster: Promise<EventRegistration | null>) {
  const api = new ApiClient();
  const [registration, matches, qual] = await Promise.all([
    knownRoster, api.fetchMatches(season, eventCode), api.fetchQualScores(season, eventCode),
  ]);
  return buildEvent(eventCode, season, [
    { events: [metadata] }, matches, qual, { matchScores: [] },
    { teams: registration?.teams.map((team) => ({ teamNumber: team.number, nameShort: team.name })) ?? [] },
  ]);
}

export type EventDashboardData =
  | { kind: 'event'; event: EventInfo; roster: EventRegistration; schedule: EventSchedule; scoringModel: EventScoringData; qualificationLineups: QualificationLineup[]; practiceResults: PublishedMatch[]; initialQual: PublishedMatch[]; initialPlayoff: PublishedMatch[]; results: 'posted' | 'awaiting' | 'unavailable' }
  | { kind: 'not-found' | 'unavailable' };

export async function getEventDashboardData(eventCode: string, season: SupportedYear): Promise<EventDashboardData> {
  const api = new ApiClient();
  const sources = await loadEventSources(eventCode, season, api);
  const [eventRes, matchesRes, qualRes, , teamsRes] = sources;
  if (!Array.isArray(eventRes?.events)) return { kind: 'unavailable' };
  const metadata = eventRes.events.find((row: any) => typeof row?.code === 'string' && row.code.toUpperCase() === eventCode.toUpperCase());
  if (!metadata) {
    return { kind: 'not-found' };
  }
  const event = buildEvent(eventCode, season, sources, true);
  const results = !Array.isArray(matchesRes?.matches) ? 'unavailable' : event.matches.length ? 'posted' : 'awaiting';
  const roster = await readEventRegistration(teamsRes, (page) => api.fetchEventRosterPage(season, eventCode, page));
  rememberEventRegistrations(season, roster.teams);
  return { kind: 'event', event, roster, qualificationLineups: qualificationLineups(matchesRes?.matches, isPostedEventResult), practiceResults: readPublishedSchedule(matchesRes?.matches, 'practice') ?? [], initialQual: (readPublishedSchedule(matchesRes?.matches, 'qual') ?? []).filter(row => row.score || row.started), initialPlayoff: (readPublishedSchedule(matchesRes?.matches, 'playoff') ?? []).filter(row => row.score || row.started), scoringModel: readEventScoringModel(matchesRes?.matches, qualRes?.matchScores, season), schedule: { dateStart: metadata.dateStart, dateEnd: metadata.dateEnd, timezone: metadata.timezone }, results };
}

export async function getFirstAPI(events: string[], team: number, season: SupportedYear): Promise<EventInfo[]> {
  const api = new ApiClient();
  
  const results = await Promise.all(events.map(async (code) => {
    const [eventR, rankR, awardR, qualR, playR, matchR, teamR] = await Promise.all([
      api.fetchEvents(season, code),
      api.fetchRankings(season, code, team),
      api.fetchAwards(season, code, team),
      api.fetchQualScores(season, code),
      api.fetchPlayoffScores(season, code),
      api.fetchMatches(season, code),
      api.fetchTeams(season, code)
    ]);

    const allMatches = mergeMatchData(matchR.matches || [], qualR.matchScores || [], playR.matchScores || []);
    const teamNameMap = new Map<number, string>(teamR.teams?.map((t: any) => [t.teamNumber as number, t.nameShort as string]));
    const allProcessed = processMatches(allMatches, season, teamNameMap);
    
    // Filter matches involving the specific team
    const teamMatches = allProcessed.filter(m => 
      [m.redAlliance, m.blueAlliance].some(a => a.team_1?.teamNumber === team || a.team_2?.teamNumber === team)
    );

    const stats = calculateTeamStats(teamMatches, team);
    const opr = calculateTeamOPR(allProcessed.filter(m => m.matchType === 'QUALIFICATION'), team);
    
    const metadata = eventR.events?.find((row: any) => typeof row?.code === 'string' && row.code.toUpperCase() === code.toUpperCase());
    return {
      ...stats,
      OPR: opr,
      name: metadata?.name ?? code,
      date: new Date(metadata?.dateStart).toDateString(),
      schedule: metadata ? { dateStart: metadata.dateStart, dateEnd: metadata.dateEnd, timezone: metadata.timezone } : undefined,
      place: formatOrdinal(rankR.rankings?.[0]?.rank),
      achievements: awardR.awards?.map((a: any) => a.name).join(' • ') || 'None',
      matches: teamMatches,
      scoringModel: readEventScoringModel(matchR?.matches, qualR?.matchScores, season),
      eventCode: code,
      teamCount: extractTeamNumbers(allMatches).size,
      location: metadata?.venue
    } as EventInfo;
  }));

  return results.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}