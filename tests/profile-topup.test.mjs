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
test('the input and an Add Coin button on its right are always there; monthly cap is 10,000', async () => {
  const { page, b } = await run({ balance: 500, inPlay: 0, maxCoins: 10000, add: { enabled: true, can: true, max: 9500, paid: false } });
  assert.match(await page.locator('#profile-topup').innerText(), /Add more Coins to your bankroll\. Max 10,000 on monthly\./);
  const i = await page.locator('input[name=coins]').boundingBox(), t = await page.locator('button:has-text("Add Coin")').boundingBox();
  assert.ok(t.x > i.x + i.width - 1 && Math.abs((t.y + t.height / 2) - (i.y + i.height / 2)) < 40);
  assert.equal(await page.locator('input[name=coins]').getAttribute('max'), '9500');
  await page.fill('input[name=coins]', '20000'); await page.click('button:has-text("Add Coin")');
  assert.match(await page.locator('[data-topup-status]').innerText(), /most you can add/); await b.close();
});
test('after payment the member tops up and the server gets the amount', async () => {
  let posted; const { page, b } = await run({ balance: 500, inPlay: 0, maxCoins: 10000, add: { enabled: true, can: true, max: 9500, paid: true } }, x => { posted = x; });
  page.on('dialog', d => d.accept());
  await page.fill('input[name=coins]', '2000'); await page.click('button:has-text("Add Coin")');
  await page.waitForFunction(() => /2,000 Coins are in your balance/.test(document.body.innerText));
  assert.deepEqual(posted, { coins: 2000 }); await b.close();
});
test('yearly has no limit; switched-off top-ups say so on press', async () => {
  let r = await run({ balance: 1, maxCoins: 10000000, add: { enabled: true, can: true, max: 99999, paid: true } });
  assert.match(await r.page.locator('#profile-topup').innerText(), /How many Coins\?/);
  assert.doesNotMatch(await r.page.locator('#profile-topup').innerText(), /Your balance|plan holds|yearly plan|Top up/);
  assert.equal(await r.page.locator('input[name=coins]').getAttribute('max'), null); await r.b.close();
  r = await run({ balance: 1, maxCoins: 10000, add: { enabled: false } });
  await r.page.fill('input[name=coins]', '500'); await r.page.click('button:has-text("Add Coin")');
  assert.match(await r.page.locator('[data-topup-status]').innerText(), /isn't open right now/); await r.b.close();
});
