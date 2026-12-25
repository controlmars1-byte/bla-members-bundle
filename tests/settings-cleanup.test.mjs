import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('site/assets/index-e710ec1d32.js'), html = read('site/index.html'), hub = read('site/court-kings/ai-hub-ui.js');
const settings = app.slice(app.indexOf("function blaSettingsHub("), app.indexOf("function blaSettingsHub(") + 9000);

test('dashboard Settings: old style pickers stay removed; exactly three site styles, odds and currency remain', () => {
  assert.doesNotMatch(app, /Display & Viewing|APPEARANCE & PREFERENCES|settings-theme-engine|Classic Styles|applyCkTheme/);
  const picker = app.slice(app.indexOf('function blaSiteStylePicker('), app.indexOf('function blaSettingsHub('));
  assert.deepEqual(JSON.parse(picker.match(/const options=(\[.*?\]);/)[1]), [['green','Black and green'],['red','Red and black'],['black','Black']]);
  assert.ok(settings.includes('a.jsx(blaSiteStylePicker,{})'));
  for (const keep of ['["tools","Tools & Account"],["info","Help & Info"]', 'settings-odds-currency', 'Notification settings', 'Calculators', 'lolnba-nav']) assert.ok(settings.includes(keep), keep);
  assert.ok(settings.includes('a.jsx(blaOddsSetting,{})') && settings.includes('a.jsx(Tb,{})'));
});

test('My Tracker and TV Mode moved to the top of Bot Setup, with the same links and the same member checks', () => {
  const card = app.slice(app.indexOf('function blaLiveViewing('), app.indexOf('function blaSettingsHub('));
  assert.match(card, /u&&!u\.community\?a\.jsx\("a",\{className:"ckx-set-link-btn",href:ckTrackerPage/);
  assert.match(card, /!blaComm\.v\?a\.jsxs\("a",\{className:"ckx-set-link-btn",href:wg/);
  assert.match(app, /wg="\/live\?tv=1&layout=5&style=f#\/live\?tv=1"/, 'TV Mode address unchanged');
  assert.match(app, /case"bot":case"bot-setup":return a\.jsxs\(a\.Fragment,\{children:\[a\.jsx\(blaLiveViewing,\{home:i\}\),a\.jsx\(BlaCourtKingzAiHub,[\s\S]{0,140}?a\.jsx\(Vk,\{home:i\}\)\]\}\)/, 'every old Bot link still opens the full page, bot record included');
});

test('member site ignores legacy style preferences; TV Mode still reads its own style', () => {
  const script = html.slice(html.indexOf('(function () {\n        try {'), html.indexOf('})();', html.indexOf('npb.ck.theme')) + 5);
  const boot = (search, hash, store) => {
    const at = {};
    vm.runInNewContext(script, { URLSearchParams, location: { search, hash }, localStorage: { getItem: k => store[k] ?? null }, document: { documentElement: { setAttribute: (k, v) => { at[k] = v; } } } });
    return [at['data-mb-style'], at['data-mb-palette'], at['data-ck-theme'] ?? null];
  };
  const stale = { 'npb.mb.style': 'n', 'npb.mb.palette': 'blue', 'npb.ck.theme': 'legacy' };
  assert.deepEqual(boot('', '#/?member=settings', stale), ['g', 'violet', null]);
  assert.deepEqual(boot('?style=c&palette=blue', '', {}), ['g', 'violet', null]);
  for (const s of ['c', 'd', 'f']) assert.equal(boot(`?tv=1&layout=5&style=${s}`, '#/live?tv=1', stale)[0], s);
  assert.deepEqual(boot('', '#/live?tv=1', stale), ['n', 'blue', 'legacy']);
  assert.match(app, /bc="npb\.tv\.style"/, 'TV Mode has its own saved style');
});

test('bot page: six steps under the new name, notifications and saved data kept, performance tab gone', () => {
  assert.doesNotMatch(hub, /Performance &amp; Challenges|data-ckai-tab="dashboard"|7-Step/);
  assert.match(hub, /<h3>Six-Step Bot Setup<\/h3>/);
  for (const n of [1, 4, 5, 6]) assert.ok(hub.includes(`>Step ${n}</span>`), `step ${n}`);
  assert.match(hub, /Steps 2 &amp; 3<\/span>/);
  for (const keep of ['ckai-copy-grok', 'ckai-notifications-panel']) assert.ok(hub.includes(keep), keep);
});

test('the AI hub starts with its existing tabs and has no marketing hero or empty wrapper', () => {
  assert.match(hub, /data-testid="court-kingz-ai-hub">\s*<!-- Tab switcher -->\s*<div class="ckai-tabs"/);
  assert.doesNotMatch(hub, /Research like a pro\. Powered by AI\.|class="ckai-hero"|COURT KINGZ AI · GROK BOT POWERED/);
  for (const keep of ['ckai-tab-onboarding', 'ckai-tab-alerts', 'ckai-onboarding-wizard']) assert.ok(hub.includes(keep), keep);
});

test('Step 1 no longer displays the sportsbook picker but retains the format controls', () => {
  assert.doesNotMatch(hub, /data-ckai-input="sportsbookId"|<span>Independent sportsbook<\/span>/);
  assert.match(hub, /data-ckai-check="supportsAltLines"/);
  assert.match(hub, /data-testid="ckai-format-status"/);
  for (const keep of ['two_leg_alt_parlay', 'single_leg', 'ckai-tab-onboarding']) assert.ok(hub.includes(keep), keep);
});

test('Step 7 performance card is absent without removing stored decisions or notification handlers', () => {
  assert.doesNotMatch(hub, /<span class="ckai-step-num">Step 7<\/span>|data-testid="ckai-track-step"|data-testid="ckai-performance-grid"/);
  for (const keep of ['loadAiDecisions', 'addAiDecision', 'settleAiDecision', 'ckai-notifications-panel']) assert.ok(hub.includes(keep), keep);
});

test('Bot Setup hides headline and all-time graphs, but preserves history and My Progress', () => {
  const bot = app.slice(app.indexOf("function Vk({home:e})"), app.indexOf("function Yk("));
  assert.doesNotMatch(bot, /bot-headline|bot-chart|bot-alltime|Bankroll growth|W \/ L · pending/);
  assert.match(bot, /data-testid":"bot-history"/);
  assert.match(bot, /data-testid":"bot-history-empty"/);
  assert.match(app, /data-testid":"my-progress"/);
  assert.match(app, /my-bankroll-chart/);
});
