type Row = Record<string, unknown>;
const readObject = (r: unknown): Row | null =>
  typeof r === 'object' && r !== null && !Array.isArray(r) ? r as Row : null;

/** Posted finals require both scores and FIRST's commit time. */
export function isPostedMatchScore(value: unknown) {
  const row = readObject(value);
  return !!row &&
    typeof row.scoreRedFinal === 'number' && Number.isFinite(row.scoreRedFinal) && row.scoreRedFinal >= 0
    && typeof row.scoreBlueFinal === 'number' && Number.isFinite(row.scoreBlueFinal) && row.scoreBlueFinal >= 0
    && typeof row.postResultTime === 'string' && Number.isFinite(Date.parse(row.postResultTime))
    && Date.parse(row.postResultTime) > 0;
}

/** Ranked results deliberately exclude practice, even with a posted score. */
export function isPostedEventResult(value: unknown) {
  const row = readObject(value);
  const level = typeof row?.tournamentLevel === 'string' ? row.tournamentLevel.toUpperCase() : '';
  return ['QUALIFICATION', 'PLAYOFF', 'SEMIFINAL', 'FINAL', 'FINALS', 'QUARTERFINAL'].includes(level) && isPostedMatchScore(row);
}
