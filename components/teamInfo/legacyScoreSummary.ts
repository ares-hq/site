/** Published subtotals only. Never add up component counts or infer a missing score. */
export function legacyScoreSummary(season: number, category: string): readonly string[] {
  if (category === 'Autonomous') return ['autoPoints'];
  if (category === 'Teleoperated') return season === 2022
    ? ['dcPoints', 'teleopPoints', 'driverControlledPoints']
    : ['teleopPoints', 'dcPoints', 'driverControlledPoints'];
  if (category === 'Endgame') return ['endgamePoints', 'endGamePoints'];
  if (category === 'Penalties & Fouls') return season >= 2022 && season <= 2025
    ? ['foulPointsCommitted', 'penaltyPointsCommitted']
    : ['penaltyPoints'];
  return [];
}

export function readPostedPoints(sources: unknown[], keys: readonly string[]): number | null {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of keys) {
      const value = (source as Record<string, unknown>)[key];
      if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
    }
  }
  return null;
}

/** Awarded points are supplied by the opposing alliance's published committed total. */
export function legacyPenaltyAward(redSources: unknown[], blueSources: unknown[]) {
  const keys = ['foulPointsCommitted', 'penaltyPointsCommitted'];
  return {
    red: readPostedPoints(blueSources, keys),
    blue: readPostedPoints(redSources, keys),
  };
}
