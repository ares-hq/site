import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet, parsePracticePage } from '../functions/api/practice-schedule.js';

const table = `<tbody id="match-results"><tr id="match3a">
<td class="match-number-link">Practice 3<br><span class="match-start-time"><span>Sat 12/12 - </span>9:10&#xA0;AM</span></td>
<td class="lightred Result_False"><a href="/2026/team/31117">31117</a></td>
<td class="lightred Result_False"><a href="/2026/team/21579">21579</a></td>
<td class="lightblue Result_False"><a href="/2026/team/14584">14584</a></td>
<td class="lightblue Result_False"><s><a href="/2026/team/20679">20679</a></s></td>
</tr></tbody>`;

test('returns only known FIRST practice labels, numeric alliances and safe venue-local time text', () => {
  assert.deepEqual(parsePracticePage(table, '2026'), [{
    number: 3, timeKind: 'scheduled', timeLabel: 'Sat 12/12 · 9:10 AM', red: [31117, 21579], blue: [14584, 20679],
  }]);
});
test('fails closed on malformed practice pages, duplicates, and unexpected result rows', () => {
  assert.equal(parsePracticePage('<body>Upstream error</body>', '2026'), null);
  assert.equal(parsePracticePage(table.replace('Practice 3', 'Qualification 3'), '2026'), null);
  assert.equal(parsePracticePage(table.replace('</tbody>', table.match(/<tr[^>]*>[\s\S]*<\/tr>/)[0] + '</tbody>'), '2026'), null);
  assert.deepEqual(parsePracticePage('<tbody id="match-results"></tbody>', '2026'), []);
});
test('fixed route rejects non-event codes and fetches only the canonical public FIRST practice page', async () => {
  const orig = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([url, options.redirect]);
    return new Response(table, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  try {
    const blocked = await onRequestGet({ request: new Request('https://dot.ares-bot.com/api/practice-schedule?year=2026&code=https%3A%2F%2Fbad.example') });
    assert.equal(blocked.status, 400);
    assert.deepEqual(calls, []);
    const valid = await onRequestGet({ request: new Request('https://dot.ares-bot.com/api/practice-schedule?year=2026&code=USAZTUQ') });
    assert.equal(valid.status, 200);
    assert.deepEqual(calls, [['https://ftc-events.firstinspires.org/2026/USAZTUQ/practice', 'manual']]);
    assert.equal((await valid.json()).matches[0].number, 3);
  } finally { globalThis.fetch = orig; }
});
