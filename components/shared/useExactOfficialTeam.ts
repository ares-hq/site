import { exactTeamNumber, getOfficialTeam, type OfficialTeam } from '@/api/official-team';
import type { SupportedYear, TeamInfo } from '@/api/utils/types';
import { useEffect, useState } from 'react';

export function useExactOfficialTeam(year: SupportedYear, query: string, enabled: boolean, indexed: TeamInfo[] | null) {
  const number = enabled ? exactTeamNumber(query) : null;
  const needsLookup = number !== null && !indexed?.some((team) => team.teamNumber === number);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ year: SupportedYear; number: number; attempt: number; team: OfficialTeam | null; error: boolean } | null>(null);
  const current = needsLookup && result?.year === year && result.number === number && result.attempt === attempt ? result : null;

  useEffect(() => {
    if (!needsLookup || number === null || current) return;
    let active = true;
    // Typing intermediate digits must not generate a series of official requests.
    const timer = setTimeout(() => {
      void getOfficialTeam(year, number).then(
        (team) => { if (active) setResult({ year, number, attempt, team, error: false }); },
        () => { if (active) setResult({ year, number, attempt, team: null, error: true }); },
      );
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [year, number, needsLookup, current, attempt]);

  return { team: current?.team ?? null, loading: needsLookup && !current, hasError: Boolean(current?.error),
    retry: () => { if (current?.error) setAttempt((previous) => previous + 1); } };
}
