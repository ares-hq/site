import { SupportedYear } from "./types";
import { fetchWithRetry } from "./utils";

const getHeaders = () => ({
  apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
});

// Qualification details power the event summary and the on-demand field
// heat map. Share the same public response briefly without caching failures.
const qualReads = new Map<string, { startedAt: number; result: Promise<any> }>();
function readQualificationScores(season: SupportedYear, eventCode: string) {
  const code = eventCode.toUpperCase();
  const key = `${season}:${code}`;
  const now = Date.now();
  const previous = qualReads.get(key);
  if (previous && now - previous.startedAt < 30_000) return previous.result;
  if (qualReads.size >= 24) qualReads.delete(qualReads.keys().next().value ?? '');
  const url = `https://api.ares-bot.com/functions/v1/first/${season}/scores/${code}/qual`;
  const result = fetchWithRetry(url, getHeaders()).then((raw) => {
    if (!raw || !Array.isArray(raw.matchScores)) throw new Error('Invalid qualification score response');
    return raw;
  }).catch((error: unknown) => {
    if (qualReads.get(key)?.result === result) qualReads.delete(key);
    throw error;
  });
  qualReads.set(key, { startedAt: now, result });
  return result;
}

export class ApiClient {
  async fetchEvents(season: SupportedYear, eventCode?: string, teamNumber?: number) {
    const params = new URLSearchParams();
    if (eventCode) params.append('eventCode', eventCode);
    if (teamNumber) params.append('teamNumber', teamNumber.toString());
    
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/events${params.toString() ? '?' + params : ''}`;
    return fetchWithRetry(url, getHeaders());
  }

  /** Event-wide FIRST qualification standings, only requested in the recap. */
  async fetchEventStandings(season: SupportedYear, eventCode: string, signal: AbortSignal) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/rankings/${encodeURIComponent(eventCode)}`;
    const response = await fetch(url, { headers: getHeaders(), signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as unknown;
  }

  async fetchRankings(season: SupportedYear, eventCode: string, teamNumber: number) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/rankings/${eventCode}?teamNumber=${teamNumber}`;
    return fetchWithRetry(url, getHeaders());
  }

  async fetchAwards(season: SupportedYear, eventCode: string, teamNumber: number) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/awards/${teamNumber}?eventCode=${eventCode}`;
    return fetchWithRetry(url, getHeaders());
  }

  async fetchMatches(season: SupportedYear, eventCode: string) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/matches/${eventCode}`;
    return fetchWithRetry(url, getHeaders()).catch(err => {
      console.error(`Matches fetch failed for ${eventCode}:`, err);
      return [];
    });
  }

  async fetchQualScores(season: SupportedYear, eventCode: string) {
    return readQualificationScores(season, eventCode).catch(err => {
      console.error(`Qual scores fetch failed for ${eventCode}:`, err);
      return { matchScores: [] };
    });
  }

  async fetchPlayoffScores(season: SupportedYear, eventCode: string) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/scores/${eventCode}/playoff`;
    return fetchWithRetry(url, getHeaders()).catch(err => {
      console.error(`Playoff scores fetch failed for ${eventCode}:`, err);
      return { matchScores: [] };
    });
  }

  async fetchTeamEvents(season: SupportedYear, teamNumber: number) {
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/teams/${teamNumber}/events`;
    return fetchWithRetry(url, getHeaders());
  }

  async fetchTeams(season: SupportedYear, eventCode: string) {
    const params = new URLSearchParams({ eventCode });
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/teams?${params}`;
    return fetchWithRetry(url, getHeaders()).catch(() => ({ teams: [] }));
  }

  /** Preserve transport failure separately from a valid empty FIRST roster. */
  async fetchEventRosterPage(season: SupportedYear, eventCode: string, page?: number, timeoutMs = 4500) {
    const params = new URLSearchParams({ eventCode });
    if (page !== undefined) params.set('page', String(page));
    const url = `https://api.ares-bot.com/functions/v1/first/${season}/teams?${params}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { headers: getHeaders(), signal: controller.signal });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchMatchScores(season: SupportedYear, eventCode: string, tournamentLevel: "qual" | "playoff" | "practice", matchNumber?: number) {
    if (tournamentLevel === "practice") {
      const matchesResponse = await this.fetchMatches(season, eventCode);
      const matchesArray = matchesResponse?.matches || [];
      const practiceMatches = Array.isArray(matchesArray) ? matchesArray.filter((match: any) => match.tournamentLevel === 'PRACTICE') : [];

      // Filter by specific match number if provided
      const filteredMatches = matchNumber !== undefined 
        ? practiceMatches.filter((match: any) => match.matchNumber === matchNumber)
        : practiceMatches;

      const transformedMatches = filteredMatches.map((match: any) => ({
        ...match,
        alliances: [
          {
            // Blue alliance (index 0)
            totalPoints: match.scoreBlueFinal || 0,
            foulPointsCommitted: match.scoreBlueFoul || 0,
            alliance: 'blue'
          },
          {
            // Red alliance (index 1)  
            totalPoints: match.scoreRedFinal || 0,
            foulPointsCommitted: match.scoreRedFoul || 0,
            alliance: 'red'
          }
        ]
      }));
      
      return { matchScores: transformedMatches };
    }
    
    if (tournamentLevel === 'qual' && matchNumber === undefined) return readQualificationScores(season, eventCode);
    let url = `https://api.ares-bot.com/functions/v1/first/${season}/scores/${eventCode}/${tournamentLevel}`;
    if (matchNumber !== undefined) {
      const paramName = tournamentLevel === "playoff" ? "matchSeries" : "matchNumber";
      url += `?${paramName}=${matchNumber}`;
    }
    return fetchWithRetry(url, getHeaders());
  }
}
