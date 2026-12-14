// Extract explicit, team-owned FIRST avatar entries, not the generic fallback.
import { writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const HOST = 'https://event-portal.firstinspires.org';
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';

export function parseTeamAvatars(css, portalYear) {
  if (!Number.isInteger(portalYear) || portalYear < 2025 || portalYear > 2100 ||
      typeof css !== 'string' || css.length > 2_000_000) throw new Error('Invalid avatar feed');
  const teams = {};
  const target = new RegExp('^\\s*background-image:\\s*url\\("/ftc/' + portalYear +
    '/avatars/composed/(\\d+)_(' + UUID + ')"\\);\\s*$', 'i');
  for (const [, team, rule] of css.matchAll(/(?:^|\n)\.team-([1-9]\d{0,7})\s*\{([^}]+)\}/g)) {
    const match = target.exec(rule);
    if (!match || match[1] !== team || Object.hasOwn(teams, team)) throw new Error('Unexpected FIRST avatar rule: ' + team);
    teams[team] = match[2].toLowerCase();
  }
  return { portalYear, teams };
}

async function main() {
  const year = Number(process.argv[2]);
  if (!Number.isInteger(year) || year < 2025 || year > 2100) throw new Error('Pass the FIRST portal year (FTC season start + 1).');
  const url = HOST + '/ftc/' + year + '/avatars/composed.css';
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/css')) throw new Error('FIRST avatar index unavailable');
  const catalog = parseTeamAvatars(await response.text(), year);
  const count = Object.keys(catalog.teams).length;
  if (count < 500 || count > 20_000) throw new Error('Unexpected avatar coverage: ' + count);
  const file = new URL('../public/data/team-avatars.json', import.meta.url);
  const temporary = new URL(file.href + '.tmp-' + process.pid);
  await writeFile(temporary, JSON.stringify(catalog) + '\n');
  await rename(temporary, file);
  console.log('Saved ' + count + ' official FIRST team avatars.');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
