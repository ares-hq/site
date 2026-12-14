/** Published subtotals only. Never add up component counts or infer a missing score. */
export function legacyScoreSummary(season: number, category: string): readonly string[] {
  if (category === 'Autonomous') return ['autoPoints'];
  if (category === 'Teleoperated') return season === 2022
    ? ['dcPoints', 'teleopPoints', 'driverControlledPoints']
    : ['teleopPoints', 'dcPoints', 'driverControlledPoints'];
  if (category === 'Endgame') return ['endgamePoints', 'endGamePoints'];
  if (category === 'Penalties & Fouls') return ['foulPointsCommitted', 'penaltyPointsCommitted', 'penaltyPoints'];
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
