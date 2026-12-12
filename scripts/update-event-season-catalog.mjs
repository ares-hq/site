// Manual refresh: node scripts/update-event-season-catalog.mjs
// This is deliberately not run at install, build, or by a visitor's browser.
import { execFile } from 'node:child_process';
import { writeFile, rename } from 'node:fs/promises';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const source = 'https://api.ares-bot.com/functions/v1/first';
const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const codes = new Map(), totals = {};
const curl = promisify(execFile);
const jobs = years.entries();
const failures = [];
await Promise.all(Array.from({ length: 2 }, async () => {
  for (const [bit, year] of jobs) {
    try {
      const { stdout } = await curl('curl', [
        '--fail', '--silent', '--show-error', '--max-time', '12',
        `${source}/${year}/events`,
      ], { maxBuffer: 6 * 1024 * 1024 });
      const { eventCount, events } = JSON.parse(stdout);
      if (!Array.isArray(events) || eventCount !== events.length || events.length === 0) {
        throw new Error('incomplete event listing');
      }
      const found = new Set(events.map((event) => event?.code?.trim().toUpperCase()));
      if ([...found].some((code) => typeof code !== 'string' || !/^[\p{L}\p{N}_.!'() -]{1,40}$/u.test(code))) {
        throw new Error('invalid event code in listing');
      }
      for (const code of found) codes.set(code, (codes.get(code) ?? 0) | (1 << bit));
      totals[year] = found.size;
      console.log(`${year}: ${found.size} exact event codes`);
    } catch (error) {
      failures.push(year);
      console.error(`${year}: ${error.message}`);
    }
  }
}));
if (failures.length && !process.argv.includes('--allow-partial')) {
  throw new Error(`Catalog left untouched; failed seasons: ${failures.sort().join(', ')}`);
}
if (!codes.size) throw new Error('Catalog left untouched: no usable listings');
const catalog = {
  schema: 1,
  source,
  generatedAt: new Date().toISOString(),
  years,
  totals,
  codes: Object.fromEntries([...codes].sort(([a], [b]) => a.localeCompare(b, 'en'))),
};
const path = fileURLToPath(new URL('../public/event-season-catalog.json', import.meta.url));
await writeFile(`${path}.new`, JSON.stringify(catalog) + '\n');
await rename(`${path}.new`, path);
console.log(`${codes.size} unique exact event codes saved`);
