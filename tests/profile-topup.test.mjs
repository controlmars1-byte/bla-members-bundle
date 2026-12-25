import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('site/profile.html'), script = read('site/gemini/profile-topup.js');
const section = html.match(/<section[^>]*id="profile-topup"[\s\S]*?<\/section>/)[0];

async function run(coins, onPost) {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const page = await b.newPage();
  await page.route('http://t.test/**', async r => {
    const u = r.request().url();
    if (u.endsWith('/api/account/my-coins')) return r.fulfill({ json: coins });
    if (u.endsWith('/api/account/coin-add')) { onPost && onPost(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); }
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>' + section + '</body></html>' });
  });
  await page.goto('http://t.test/profile');
  await page.addScriptTag({ content: script });
  await page.waitForFunction(() => !document.getElementById('profile-topup').hidden);
  return { page, b };
}
test('profile page has the top-up card and loads its script', () => {
  assert.match(html, /id="profile-topup"/);
  assert.match(html, /profile-topup\.js/);
});
test('monthly member sees the 10,000 limit and a pay button until a payment is in', async () => {
  const { page, b } = await run({ balance: 500, inPlay: 0, maxCoins: 10000, add: { enabled: true, can: true, max: 9500, paid: false } });
  const t = await page.locator('#profile-topup').innerText();
  assert.match(t, /up to 10,000 Coins/); assert.match(t, /9,500/); assert.match(t, /Top up with Whop/);
  await b.close();
});
test('after payment the member tops up and the server gets the amount', async () => {
  let posted; const { page, b } = await run({ balance: 500, inPlay: 0, maxCoins: 10000, add: { enabled: true, can: true, max: 9500, paid: true } }, x => { posted = x; });
  page.on('dialog', d => d.accept());
  await page.fill('input[name=coins]', '2000'); await page.click('button[type=submit]');
  await page.waitForFunction(() => /2,000 Coins are in your balance/.test(document.body.innerText));
  assert.deepEqual(posted, { coins: 2000 }); await b.close();
});
test('yearly members are told there is no limit; switched-off top-ups say so', async () => {
  let r = await run({ balance: 1, maxCoins: 10000000, add: { enabled: true, can: true, max: 99999, paid: false } });
  assert.match(await r.page.locator('#profile-topup').innerText(), /no top-up limit/); await r.b.close();
  r = await run({ balance: 1, maxCoins: 10000, add: { enabled: false } });
  assert.match(await r.page.locator('#profile-topup').innerText(), /aren't open yet/); await r.b.close();
});
