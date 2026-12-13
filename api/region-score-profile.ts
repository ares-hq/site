import type { TeamInfo } from './utils/types';
import { localMetric, type LocalMetric } from './local-rankings';

export function regionScoreProfile(teams: TeamInfo[], phase: LocalMetric) {
  const field = localMetric(phase);
  const numbers = teams.flatMap(team => {
    const rank = team[field.rank], score = team[field.opr];
    return typeof rank === 'number' && rank > 0 && typeof score === 'number' && Number.isFinite(score) ? [score] : [];
  }).sort((a, b) => a - b);
  if (!numbers.length) return null;
  const quantile = (p: number) => {
    const i = (numbers.length - 1) * p;
    const low = Math.floor(i);
    return numbers[low] + (numbers[Math.ceil(i)] - numbers[low]) * (i - low);
  };
  const min = numbers[0], max = numbers[numbers.length - 1];
  // Only chart a distribution if there is enough data for its shape to matter.
  const width = Math.max(1, Math.ceil((max - min) / 5));
  const start = Math.floor(min);
  const count = Math.min(6, Math.floor((max - start) / width) + 1);
  const bins = numbers.length >= 5 && min !== max
    ? Array.from({ length: count }, (_, i) => ({ low: start + i * width, high: start + (i + 1) * width, count: 0 }))
    : [];
  if (bins.length) for (const value of numbers) bins[Math.min(bins.length - 1, Math.floor((value - start) / width))].count++;
  return {
    teams: numbers.length, mean: numbers.reduce((sum, n) => sum + n, 0) / numbers.length,
    median: quantile(0.5), upperQuartile: numbers.length >= 5 ? quantile(0.75) : null, bins,
  };
}
