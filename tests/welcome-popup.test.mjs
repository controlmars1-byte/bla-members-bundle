import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { coinsPerUnit, reviewOnlyPrompt, normalizeAiPrompt, COIN_SETUP_MAX, UNIT_PCT_CHOICES, welcomeEligible, welcomeSeen, markWelcomeSeen, sizingLine, connectPhoneHref, welcomePopupHtml, WELCOME_SEEN_KEY } from "../site/court-kings/welcome-popup.mjs";

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("shows once, only for new signed-in members", () => {
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: false }), true);
  assert.equal(welcomeEligible({ guest: true, onboardingCompleted: false, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: true, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: true }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: true, seen: false, setupDone: false }), true);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: false, setupDone: true }), false);
  const s = mem();
  assert.equal(welcomeSeen(s), false);
  markWelcomeSeen(s);
  assert.equal(welcomeSeen(s), true);
  assert.match(WELCOME_SEEN_KEY, /^ck\./, "ck.* keys are synced to the account");
});

test("read-only unit line: percentage and Coins per unit", () => {
  assert.match(sizingLine(500, 5), /1% of 500 play Coins = 5 play Coins per unit/);
  assert.match(sizingLine(500, 10), /2% of 500 play Coins = 10 play Coins per unit/);
  assert.equal(sizingLine(0, 5), "");
  assert.equal(sizingLine(500, NaN), "");
});

test("phone enters the TV code; desktop shows the TV page with the QR", () => {
  assert.equal(connectPhoneHref(true), "/tv-connect");
  assert.equal(connectPhoneHref(false), "/live?tv=1");
});

test("setup overlay asks for username, AI prompt, Play Coins bankroll, and 1-5% allocation", () => {
  const one = welcomePopupHtml({ isPhone: true });
  for (const t of ["Finish your setup", "data-wp-username", "data-wp-prompt", "AI prompt", "Starting bankroll in Play Coins", "100 to 10,000", "Bankroll percentage allocation", "2% recommended", "Save &amp; Start", "welcome-save", "is-sheet", "Play Coins only", "no cash value", "Profile, Settings, and AI"]) assert.ok(one.includes(t), t);
  for (const p of [1, 2, 3, 4, 5]) assert.ok(one.includes(`data-wp-pct="${p}"`), "pct " + p);
  assert.match(one, /data-wp-pct="2"[^>]*class="is-on"/);
  assert.equal((one.match(/data-act="welcome-save"/g) || []).length, 1);
  assert.doesNotMatch(one, /Skip for now|STEP \d OF|email|guaranteed|sure win|proven/i);
  assert.match(welcomePopupHtml({ isPhone: false }), /is-modal/);
  assert.doesNotMatch(one, /<img|<canvas|qr/i);
  assert.match(one, /<textarea[^>]*data-wp-prompt/);
  assert.doesNotMatch(one, /<textarea[^>]*readonly/);
  assert.equal(normalizeAiPrompt("short"), "");
  assert.ok(normalizeAiPrompt(reviewOnlyPrompt({ coins: 500, pct: 2 })).length >= 12);
});

test("settings keeps a permanent pairing shortcut", async () => {
  const html = await readFile(new URL("../site/settings.html", import.meta.url), "utf8");
  assert.match(html, /settings-tv-pairing[\s\S]*href="\/live\?tv=1"[\s\S]*href="\/tv-connect"/);
  assert.doesNotMatch(html, /data-testid="settings-saved-prompt"|data-testid="settings-saved-setup"/);
});

test("preview math with synthetic values: 1-5% of up to 10,000; nothing out of range", () => {
  assert.equal(COIN_SETUP_MAX, 10000);
  assert.deepEqual(UNIT_PCT_CHOICES, [1, 2, 3, 4, 5]);
  assert.equal(coinsPerUnit(500, 1), 5);
  assert.equal(coinsPerUnit(10000, 5), 500);
  assert.equal(coinsPerUnit(333, 3), 9.99);
  assert.equal(coinsPerUnit(10001, 2), null);
  assert.equal(coinsPerUnit(99, 2), null);
  assert.equal(coinsPerUnit(100, 3), 3);
  assert.equal(coinsPerUnit(0, 2), null);
  assert.equal(coinsPerUnit(500, 6), null);
});

test('the popup offers one four-step prompt and no separate news or provider prompts', () => {
  const text = reviewOnlyPrompt();
  assert.equal(reviewOnlyPrompt({mode:'many'}),text);
  assert.equal(reviewOnlyPrompt({mode:'one'}),text);
  assert.deepEqual(text.match(/^[1-9]\./gm),['1.','2.','3.','4.']);
  assert.doesNotMatch(text,/\b(ping|bell|chime)\b/i);
  assert.ok(text.indexOf('After setup, create only') > text.indexOf('4. Open'));
  const html=welcomePopupHtml({isPhone:false});
  assert.equal(html.match(/data-act="welcome-copy"/g)?.length,1);
  assert.doesNotMatch(html,/data-wp-mode|ck-welcome-copy-news/);
});

test("overlay loads setup state, saves through welcome-setup and stake-cap, and stays dismissed after completion", async () => {
  const board = await readFile(new URL("../site/court-kings/board.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../site/court-kings/board.css", import.meta.url), "utf8");
  const setupJs = await readFile(new URL("../site/gemini/profile-setup.js", import.meta.url), "utf8");
  assert.match(board, /account\/welcome-setup/);
  assert.match(board, /account\/stake-cap/);
  assert.match(board, /aiPrompt: prompt/);
  assert.match(board, /welcomeSetupDone = true/);
  assert.match(css, /backdrop-filter:blur\(16px\)/);
  assert.match(css, /cks-wp-setup/);
  assert.match(setupJs, /setup\.done !== true/);
  const profile = await readFile(new URL("../site/profile.html", import.meta.url), "utf8");
  const ai = await readFile(new URL("../site/court-kings/ai-hub-ui.js", import.meta.url), "utf8");
  assert.match(profile, /data-testid="profile-saved-prompt"/);
  assert.match(ai, /data-testid="ckai-grok-textarea"/);
  assert.doesNotMatch(ai, /ckai-saved-prompt|grokConnected: true|Prompt Synced/);
});

test('the shared provider prompt keeps credentials out of chat and delegates private sign-in', () => {
  const one = reviewOnlyPrompt({ mode: 'one' });
  const many = reviewOnlyPrompt({ mode: 'many' });
  assert.equal(one,many);
  assert.match(one, /one sportsbook or several/i);
  assert.match(many, /how many existing sportsbooks/);
  assert.match(many, /one name at a time/);
  assert.match(many, /three or fewer are primary and which are fallbacks/);
  assert.match(many, /fallbacks only for gaps/);
  assert.match(many, /draft costs by provider against my limits/);
  assert.match(many, /Reuse approved settings without repeating setup questions/);
  const prompt = one;
  assert.equal(normalizeAiPrompt(prompt),prompt);
  for(const term of ['Sign in myself (default)','Approve once','Always approve','revocable read-only access','Ask again on the next logout','After every sign-in attempt','No login approval authorizes transactions','Copying this prompt is never consent']) assert.ok(prompt.includes(term),term);
  assert.match(prompt, /NEVER ENTER PASSWORDS OR CODES/);
  assert.match(prompt, /stop, do not use them/);
  assert.match(prompt, /outside the shared session/);
  assert.match(prompt, /Never invent results, register accounts, handle money or place bets/);
  const html = welcomePopupHtml({isPhone:true});
  assert.equal(html.match(/data-testid="ck-welcome-copy"/g)?.length,1);
  assert.ok(html.includes('Never paste passwords'));
  assert.ok(html.includes('>'+many+'</textarea>'));
  assert.doesNotMatch(html,/type="password"/);
});

test('landing, standalone and embedded settings mount the same picker',async()=>{
  for(const file of ['index','settings','install']){
    const html=await readFile(new URL('../site/'+file+'.html',import.meta.url),'utf8');
    if(file!=='settings') assert.match(html,/provider-picker\.js/);
    if(file!=='index')assert.equal(html.match(/<ck-provider-picker>/g)?.length,1);
  }
});

test('offer checks are optional, scoped to selected providers and confirmed before scheduling', () => {
  const prompt = reviewOnlyPrompt({mode:'many'});
  for (const text of ['notifications about bonus bets and special offers', 'For one company, use its name', 'skip offer checks and continue to question 3', 'start date', 'how often', 'Only enable confirmed, supported alerts',
    'time and time zone', 'Save the selected provider list', 'On every run check all selected providers', 'before scheduling',
    'Never claim or activate offers', 'Verify each saved trigger or next run', 'pause or cancel']) {
    assert.ok(prompt.includes(text), text);
  }
});

test('voice fallback, NBA setup and member alerts are independent of offer scheduling', () => {
  const prompt = reviewOnlyPrompt({mode:'one'});
  for (const text of ['only if supported and already authorized', 'continue by message',
    'NBA only.', 'the member you copy places a bet',
    'immediate alert, one reminder before the game, or neither', 'verified live event feed',
    'look up tip-off', 'I recommend 30 minutes', '45, 60', 'at least 30 minutes',
    'schedule one reminder per pick', 'Subtract that interval from tip-off', 'without another confirmation', 'reminder time has passed', 'Never repeat it or send a late reminder']) {
    assert.ok(prompt.includes(text),text);
  }
});

test('Court Kingz setup keeps enrollment private and requires evidence for immediate alerts',()=>{
  const prompt = reviewOnlyPrompt({mode:'one'});
  assert.ok(prompt.indexOf('4. Open https://court-kingz.com/dashboard') > prompt.indexOf('3. “When'));
  for(const text of ['https://court-kingz.com/sign-in','https://court-kingz.com/signup',
    'complete membership myself','Verify member access','Leave the dashboard tab open',
    'If neither, skip alerts','For a reminder only','For immediate alerts only',
    'verify agent receipt and delivery','If unsupported or unverified','Never promise background monitoring']){
    assert.ok(prompt.includes(text),text);
  }
  assert.equal(normalizeAiPrompt(prompt),prompt);
});

test('the dedicated chat and draft permission are distinct from alert preferences',()=>{
  const prompt=reviewOnlyPrompt();
  for(const term of ['Create or reuse a private chat named Court Kingz Agent','privately if supported',
    'On each new pick, read the latest preference','Deduplicate by member and pick ID',
    'Update that reminder if tip-off changes','turn on phone notifications',
    'Approve or decline draft slips for review only','Until approved or if declined, alerts only',
    'Never submit a slip']) assert.ok(prompt.includes(term),term);
});

test('optional NBA research comes last and stays within the saved prompt limit',()=>{
  const prompt = reviewOnlyPrompt();
  const last = prompt.split('\n\n').at(-1);
  for(const term of ['regardless of draft approval','daily NBA briefing','player props, news and recent injuries','If yes, ask only what time',
    'daily starting tomorrow','local time zone','10 minutes','Claude Fable 5.2','GPT Astra 6.3 High',
    'Gemini Carbon High','Grok bot','restore prior settings','No extra spend']) assert.ok(last.includes(term),term);
  assert.match(prompt,/offer daily checks/);
  assert.doesNotMatch(prompt,/banking|deposits?|withdrawals?|PayID/i);
  assert.doesNotMatch(prompt,/other sports/i);
  assert.ok(prompt.length <= 4000);
});
