import type { QualificationLineup } from './schedule-strength';

export type FoulLuck = {
  played: number;
  checked: number;
  helped: number[];
  hurt: number[];
  direction: 'up' | 'down' | 'even' | 'unknown';
};

/** Descriptive result changes, not a statement about who deserved to win.
 * Subtract both awarded penalty totals from the posted score. Count each
 * win/tie/loss transition once; don't attribute an alliance's fouls to a robot. */
export function foulLuck(lineups: readonly QualificationLineup[]) {
  const totals = new Map<number, FoulLuck>();
  for (const { number, red, blue, foulScores } of lineups) {
    const change = foulScores
      ? Math.sign(foulScores.redFinal - foulScores.blueFinal) -
        Math.sign((foulScores.redFinal - foulScores.redAwarded) -
          (foulScores.blueFinal - foulScores.blueAwarded))
      : 0;
    for (const [team, sign] of [...red.map(team => [team, 1] as const),
      ...blue.map(team => [team, -1] as const)]) {
      if (team.surrogate) continue;
      const row = totals.get(team.number) ?? { played: 0, checked: 0, helped: [], hurt: [], direction: 'unknown' };
      row.played++;
      if (foulScores) {
        row.checked++;
        if (change * sign > 0) row.helped.push(number);
        if (change * sign < 0) row.hurt.push(number);
      }
      totals.set(team.number, row);
    }
  }
  for (const row of totals.values()) {
    if (row.checked < 3 || row.checked / row.played < 0.75) continue;
    const net = row.helped.length - row.hurt.length;
    const missing = row.played - row.checked;
    // With partial coverage, show an arrow only when missing games could not
    // change its direction. Never label a partial sample as even.
    if (net > missing) row.direction = 'up';
    else if (net < -missing) row.direction = 'down';
    else if (missing === 0) row.direction = 'even';
  }
  return totals;
}
