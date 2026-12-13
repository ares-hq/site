import type { RankingRegion } from './local-rankings';

export function regionPercentile(regions: readonly RankingRegion[], target: Pick<RankingRegion, 'country' | 'subdivision'>) {
  const eligible = regions.filter(region => region.rank != null && Number.isFinite(region.averageOpr));
  const region = eligible.find(item => item.country.toLowerCase() === target.country.toLowerCase()
    && item.subdivision.toLowerCase() === target.subdivision.toLowerCase());
  if (!region || eligible.length < 5) return null;
  const values = eligible.map(item => item.averageOpr);
  const count = values.length;
  const score = region.averageOpr;
  const lower = values.filter(value => value < score).length;
  const tied = values.filter(value => value === score).length;
  // Midrank handles ties. Only observed ranked regions contribute.
  const percentile = Math.min(99, Math.floor(100 * (lower + 0.5 * tied) / count));
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count);
  const min = Math.min(...values), max = Math.max(...values);
  const roughStep = Math.max(1, (max - min) / 9);
  const scale = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 2.5, 5, 10].find(n => n * scale >= roughStep) ?? 10) * scale;
  const start = Math.floor(min / step) * step;
  const length = Math.max(2, Math.ceil((max - start) / step));
  const end = start + length * step;
  const bins = Array.from({ length }, (_, i) => ({ start: start + i * step, end: start + (i + 1) * step, count: 0 }));
  const binIndex = (value: number) => Math.max(0, Math.min(bins.length - 1, Math.floor((value - start) / step)));
  for (const value of values) bins[binIndex(value)].count++;
  // The bell curve is a fitted reference; never use it to calculate percentile.
  const curve = count >= 10 && deviation > 0 ? Array.from({ length: 51 }, (_, i) => {
    const x = start + (end - start) * i / 50;
    return { x, y: count * step / (deviation * Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * ((x - mean) / deviation) ** 2) };
  }) : [];
  return { score, percentile, count, rank: region.rank, start, end, bins, curve, selectedBin: binIndex(score) };
}
