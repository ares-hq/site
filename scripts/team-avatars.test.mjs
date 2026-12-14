import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { officialTeamAvatar } from '../api/team-avatars.ts';
import { parseTeamAvatars } from './update-team-avatars.mjs';

const uuid = 'f89a4b71-2329-49a2-b081-faef90fe624c';
const path = '/ftc/2027/avatars/composed/14584_' + uuid;
const rule = '.team-14584 { background-image: url("' + path + '"); }';

test('only explicitly published FIRST avatars have a URL', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../public/data/team-avatars.json', import.meta.url), 'utf8'));
  assert.ok(Object.keys(snapshot.teams).length >= 500);
  assert.equal(officialTeamAvatar(snapshot, 14584), 'https://event-portal.firstinspires.org' + path);
  assert.equal(officialTeamAvatar(snapshot, 1), null);
  assert.equal(officialTeamAvatar(snapshot, undefined), null);
  assert.equal(officialTeamAvatar({ ...snapshot, teams:{14584:'https://other.example/image.png'} }, 14584), null);
});

test('ignores generic placeholders and fails closed on mismatched mappings', () => {
  const css = '.team-avatar { background-image: url("data:image/png;base64,abc"); }\n' + rule;
  assert.deepEqual(parseTeamAvatars(css,2027).teams, {14584:uuid});
  assert.throws(() => parseTeamAvatars(css.replace('/14584_', '/14585_'),2027));
  assert.throws(() => parseTeamAvatars(css + '\n' + rule,2027));
  assert.throws(() => parseTeamAvatars(css.replace('/ftc/2027/', '//other.example/'),2027));
  assert.throws(() => parseTeamAvatars(css,2026));
});
