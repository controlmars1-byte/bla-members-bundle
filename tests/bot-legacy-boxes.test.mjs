import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('site/bot.html'), js = read('site/gemini/bot.js');

test('Bot page: the old Tiffany header and parlay box are gone, the rest stays', () => {
  assert.doesNotMatch(html, /Current AI Level|Ai_Tiffany|Two-Leg Parlay|data-follow-bet="tiffany_ai"|bot-level-row/);
  assert.doesNotMatch(js, /getElementById\("tiffany-(level|parlay)"\)/, 'nothing writes to a box that no longer exists');
  for (const id of ['panel-tiffany', 'panel-member', 'rocket-active-climbers', 'rocket-all-time-finishers', 'bot-rocket-lb', 'bot-pro-lb', 'member-drawer', 'follow-bet-panel']) assert.ok(html.includes(`id="${id}"`), id);
});

test('Alerts box starts hidden and only a pick waiting for Accept opens it', async () => {
  assert.match(html, /id="member-alerts"[^>]* hidden>/);
  const src = js.slice(js.indexOf('  async function loadAlerts()'), js.indexOf('  async function boot()'));
  const run = async response => {
    const node = () => ({ kids: [], append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; } });
    const box = { hidden: true }, host = node(), sent = [];
    const document = { getElementById: id => (id === 'member-alerts' ? box : host), createElement: node };
    const api = async (...a) => { sent.push(a); return a[1] === 'POST' ? { ok: true, json: {} } : response; };
    await new Function('document', 'api', src + '; return loadAlerts();')(document, api);
    return { box, host, sent };
  };
  assert.equal((await run({ ok: true, json: { alerts: [] } })).box.hidden, true);
  assert.equal((await run({ ok: false, status: 401, json: {} })).box.hidden, true);
  assert.equal((await run({ ok: true, json: { alerts: [{ id: 'a', accepted: true }] } })).box.hidden, true);
  const open = await run({ ok: true, json: { alerts: [{ id: 'a7', player: 'Test Player', accepted: false }] } });
  assert.equal(open.box.hidden, false);
  await open.host.kids[0].kids[2].onclick();
  assert.deepEqual(open.sent[1], ['/api/ladder/follow', 'POST', { action: 'accept-alert', id: 'a7' }]);
});
