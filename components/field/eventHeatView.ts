import type { EventFieldActivity } from './eventFieldActivity';

export type HeatPhase = 'autonomous' | 'driver' | 'endgame';
export type HeatUnit = 'count' | 'points';

export function phaseUnits(activity: EventFieldActivity | null, phase: HeatPhase): HeatUnit[] {
  const slice = activity?.phases[phase];
  if (!slice) return [];
  return (['count', 'points'] as const).filter((unit) =>
    slice.areas.some((row) => row.unit === unit) || (unit === 'count' && slice.junctionMatches > 0));
}

export function projectEventHeat(activity: EventFieldActivity | null, phase: HeatPhase, unit: HeatUnit) {
  const slice = activity?.phases[phase];
  const byArea = new Map<string, { fieldArea: string; side: 'red' | 'blue'; value: number }>();
  const metrics: { id: string; fieldArea: string; label: string; average: number; samples: number }[] = [];
  for (const row of slice?.areas ?? []) {
    if (row.unit !== unit) continue;
    const samples = (row.red?.matches ?? 0) + (row.blue?.matches ?? 0);
    if (!samples) continue;
    const average = ((row.red?.total ?? 0) + (row.blue?.total ?? 0)) / samples;
    // One mechanism can have several overlapping metrics. Keep the
    // strongest mean on each alliance's known side instead of double-counting.
    for (const side of ['red', 'blue'] as const) {
      const observation = row[side];
      if (!observation?.matches) continue;
      const value = observation.total / observation.matches;
      const key = `${row.fieldArea}:${side}`;
      if (!byArea.has(key) || value > byArea.get(key)!.value) byArea.set(key, { fieldArea: row.fieldArea, side, value });
    }
    metrics.push({ id: row.id, fieldArea: row.fieldArea, label: row.label, average, samples });
  }
  const junctions = unit === 'count' ? (slice?.junctions ?? []).flatMap(({ row, col, red, blue, observedMatches }) =>
    observedMatches > 0 ? [{ row, col, value: (red + blue) / observedMatches }] : []
  ) : [];
  if (junctions.length) { byArea.delete('junction:red'); byArea.delete('junction:blue'); }
  const areas = [...byArea.values()];
  metrics.sort((a, b) => b.average - a.average);
  const sampleCount = slice?.matches ?? 0;
  return {
    heat: { phase, unit, sampleCount, areas, junctions },
    metrics,
    hasValues: !!(areas.length || junctions.length),
    hasActivity: areas.some((area) => area.value > 0) || junctions.some((cell) => cell.value > 0),
    junctionMatches: unit === 'count' ? slice?.junctionMatches ?? 0 : 0,
  };
}
