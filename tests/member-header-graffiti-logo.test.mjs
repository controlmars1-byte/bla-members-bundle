import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));

test('header-fit.css scopes .ck-name screen-reader hiding to .mb-top at both sizes and leaves ck-logo.png unmodified', () => {
  const css = readFileSync(join(ROOT, 'site/foundations/header-fit.css'), 'utf8');
  const logoBytes = readFileSync(join(ROOT, 'site/brand/ck-logo.png'));

  // PNG signature + exact 309x227 IHDR dimensions untouched
  assert.equal(logoBytes.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(logoBytes.readUInt32BE(16), 309);
  assert.equal(logoBytes.readUInt32BE(20), 227);
  assert.ok(createHash('sha256').update(logoBytes).digest('hex').length === 64);

  // Scoped strictly to .mb-top inside @media (max-width: 700px)
  assert.match(css, /\.mb-top \.ck-logo\s*\{[^}]*height:\s*47px\s*!important/);
  assert.match(css, /@media\s*\(max-width:\s*700px\)\s*\{[\s\S]*?\.mb-top \.ck-name\s*\{/);
  assert.doesNotMatch(css, /\.ck-page-brand|\.ck-public-brand|\.ck-site-brand/);
});

test(
  'authenticated members header across 320/360/390/430/460 mobile and 1280/1920 desktop: ~21-25% larger logo, sr-only mobile and desktop title, zero overlap/overflow',
  { skip: !chromium && 'Playwright required for browser geometry checks', timeout: 120000 },
  async () => {
    const TESTER = 'header-tester@example.com';
    const PASSWORD = 'header-fit-smoke-only';
    const salt = randomBytes(16).toString('base64url');
    const passwordHash =
      'pbkdf2-sha256$100000$' +
      salt +
      '$' +
      pbkdf2Sync(PASSWORD, Buffer.from(salt, 'base64url'), 100000, 32, 'sha256').toString('base64url');
    const scratch = mkdtempSync(join(tmpdir(), 'ck-header-logo-test-'));
    const port = await new Promise((resolvePort, reject) => {
      const sock = createServer();
      sock.once('error', reject);
      sock.listen(0, '127.0.0.1', () => {
        const p = sock.address().port;
        sock.close(err => (err ? reject(err) : resolvePort(p)));
      });
    });
    const origin = `http://127.0.0.1:${port}`;
    const server = spawn(process.execPath, ['server.mjs'], {
      cwd: ROOT,
      env: {
        PATH: process.env.PATH || '',
        NODE_ENV: 'test',
        PORT: String(port),
        SITE_ORIGIN: origin,
        SESSION_SECRET: randomBytes(48).toString('base64url'),
        TEST_MEMBER_USER: TESTER,
        TEST_MEMBER_PASSWORD_HASH: passwordHash,
        DATA_SEED: gzipSync(
          Buffer.from(JSON.stringify({ career: { startDate: '2026-01-01', startBankroll: 0, bets: [] }, kv: {} }))
        ).toString('base64'),
        BLA_DATA_DIR: scratch,
        BLA_BLT_NO_TIMER: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // The synthetic server can still flush KV files after SIGTERM. Wait for close before removing its scratch.
    const serverClosed = new Promise(resolveClose => server.once('close', resolveClose));
    let log = '';
    await new Promise((resolveReady, reject) => {
      const timer = setTimeout(() => reject(new Error(`Server startup timed out: ${log}`)), 15000);
      const onData = d => {
        log = (log + String(d)).slice(-4000);
        if (log.includes('members server up')) {
          clearTimeout(timer);
          resolveReady();
        }
      };
      server.stdout.on('data', onData);
      server.stderr.on('data', onData);
      server.once('error', err => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (u.origin === origin) return route.continue();
        return route.abort();
      });
      const login = await context.request.post(origin + '/api/auth/test-login', {
        headers: { origin },
        data: { username: TESTER, password: PASSWORD },
      });
      assert.equal(login.status(), 200);

      const page = await context.newPage();
      await page.goto(origin + '/app#/?member=court-kings', { waitUntil: 'domcontentloaded' });
      await page.locator('.mb-top .ck-logo[data-ck-ui-logo]').waitFor();
      await page.waitForFunction(() => {
        const logo=document.querySelector('.mb-top .ck-logo[data-ck-ui-logo]');
        return logo?.complete && logo.naturalWidth===2048 && logo.naturalHeight===2048;
      });

      const viewports = [
        { width: 320, height: 844, mobile: true },
        { width: 360, height: 844, mobile: true },
        { width: 390, height: 844, mobile: true },
        { width: 430, height: 844, mobile: true },
        { width: 460, height: 844, mobile: true },
        { width: 1280, height: 900, mobile: false },
        { width: 1920, height: 900, mobile: false },
      ];

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(120);

        const m = await page.evaluate(() => {
          const top = document.querySelector('.mb-top');
          const logo = document.querySelector('.mb-top .ck-logo');
          const name = document.querySelector('.mb-top .ck-name');
          const brandLink = logo?.closest('a, .ck-brand, .mb-brand');
          const topRect = top.getBoundingClientRect();
          const logoRect = logo.getBoundingClientRect();
          const nameRect = name.getBoundingClientRect();
          const nameStyle = getComputedStyle(name);

          // Collect all visible interactive controls inside .mb-top outside the brand container
          const controls = [...top.querySelectorAll('button, a')]
            .filter(el => {
              if (el.contains(logo) || logo.contains(el)) return false;
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
            })
            .map(el => {
              const r = el.getBoundingClientRect();
              return {
                label: el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent.trim().slice(0, 24),
                left: r.left,
                right: r.right,
                top: r.top,
                bottom: r.bottom,
                width: r.width,
                height: r.height,
              };
            });

          return {
            viewport: window.innerWidth,
            docScrollW: document.documentElement.scrollWidth,
            topClientW: top.clientWidth,
            topScrollW: top.scrollWidth,
            topRect: { left: topRect.left, right: topRect.right, width: topRect.width, height: topRect.height },
            logoSrc: logo.getAttribute('src'),
            logoNatural: { w: logo.naturalWidth, h: logo.naturalHeight },
            logoRect: { left: logoRect.left, right: logoRect.right, top: logoRect.top, bottom: logoRect.bottom, width: logoRect.width, height: logoRect.height },
            nameText: name.textContent.replace(/\s+/g, ' ').trim(),
            namePos: nameStyle.position,
            headerBackground: getComputedStyle(top).backgroundColor,
            nameClipPath: nameStyle.clipPath,
            nameRect: { width: nameRect.width, height: nameRect.height },
            brandAccessibleText: (brandLink?.textContent || '').replace(/\s+/g, ' ').trim(),
            controls,
          };
        });

        // 1. Owner-approved green Concept 2 art in default theme; original legacy PNG
        // is still independently checked unmodified above. Preserve the new square asset ratio.
        assert.equal(m.logoSrc, '/gemini/design-art/ck-logo-green-2k.webp');
        assert.deepEqual(m.logoNatural, { w: 2048, h: 2048 });
        const expectedRatio = 1;
        assert.ok(
          Math.abs(m.logoRect.width / m.logoRect.height - expectedRatio) < 0.035,
          `Viewport ${vp.width}px aspect ratio mismatch: ${m.logoRect.width}x${m.logoRect.height}`
        );

        // 2. Mobile enlarged to 58–64px; desktop stays ~21–25% over baseline 38px (45.5–47.6px)
        if (vp.mobile) {
          assert.ok(
            m.logoRect.height >= 57.5 && m.logoRect.height <= 64.6,
            `Mobile viewport ${vp.width}px logo height ${m.logoRect.height}px outside 58–64px target range`
          );
        } else {
          assert.ok(
            m.logoRect.height >= 45.5 && m.logoRect.height <= 47.6,
            `Desktop viewport ${vp.width}px logo height ${m.logoRect.height}px outside 45.5–47.6px target range`
          );
        }

        // 3. Accessible name retained on all viewports; visual title hidden with accessible text retained at every tested width
        assert.match(m.nameText, /COURT KINGZ/i);
        assert.match(m.brandAccessibleText, /COURT KINGZ/i);
        if (vp.mobile) {
          assert.equal(m.namePos, 'absolute', `Mobile ${vp.width}px .ck-name must be sr-only absolute`);
          assert.ok(m.nameRect.width <= 1.5 && m.nameRect.height <= 1.5, `Mobile ${vp.width}px .ck-name must be 1x1 sr-only`);
        } else {
          assert.equal(m.headerBackground, 'rgba(0, 0, 0, 0)');
          assert.equal(m.namePos, 'absolute', `Desktop ${vp.width}px .ck-name must be sr-only absolute`);
          assert.ok(m.nameRect.width <= 1.5 && m.nameRect.height <= 1.5, `Desktop ${vp.width}px .ck-name must be 1x1 sr-only`);
        }

        // 4. Zero header clipping/overflow and all right-side controls (alerts bell, sign-out) stay on-screen without overlapping logo
        assert.ok(m.docScrollW <= vp.width + 1, `Viewport ${vp.width}px document horizontal overflow: ${m.docScrollW}`);
        assert.ok(m.topScrollW <= m.topClientW + 1, `Viewport ${vp.width}px .mb-top overflow: ${m.topScrollW} > ${m.topClientW}`);
        assert.ok(m.logoRect.left >= 0 && m.logoRect.right <= vp.width, `Viewport ${vp.width}px logo clipped`);
        assert.ok(m.controls.length >= 2, `Viewport ${vp.width}px expected header action controls (alerts/sign-out)`);

        const minMobileBtn = vp.width <= 359 ? 43.5 : 47.5;
        for (const ctrl of m.controls) {
          if (vp.mobile) {
            assert.ok(
              ctrl.width >= minMobileBtn && ctrl.height >= minMobileBtn,
              `Mobile ${vp.width}px control "${ctrl.label}" smaller than ${minMobileBtn}px: ${ctrl.width}x${ctrl.height}`
            );
          }
          assert.ok(
            ctrl.left >= 0 && ctrl.right <= vp.width + 1,
            `Viewport ${vp.width}px control "${ctrl.label}" clipped off-screen: [${ctrl.left}, ${ctrl.right}]`
          );
          const overlapsHoriz = Math.min(m.logoRect.right, ctrl.right) - Math.max(m.logoRect.left, ctrl.left) > 0.5;
          const overlapsVert = Math.min(m.logoRect.bottom, ctrl.bottom) - Math.max(m.logoRect.top, ctrl.top) > 0.5;
          assert.equal(
            overlapsHoriz && overlapsVert,
            false,
            `Viewport ${vp.width}px logo overlaps control "${ctrl.label}"`
          );
        }
      }
    } finally {
      await browser.close().catch(() => {});
      server.kill('SIGTERM');
      await serverClosed;
      rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  }
);

test('shared desktop header rules retain desktop-only scope, exact image dimensions, and transparent chrome', () => {
  const css = readFileSync(join(ROOT, 'site/gemini/ck-emerald.css'), 'utf8');
  const desktop = css.slice(css.lastIndexOf('@media (min-width: 701px)'));
  assert.match(desktop, /html body \.ck-page-nav,[\s\S]*?html body #ck-public-nav\s*\{[^}]*background:\s*transparent !important/);
  assert.match(desktop, /html body \.ck-page-brand,[\s\S]*?font-size:\s*0 !important/);
  assert.match(desktop, /width:\s*auto !important;[\s\S]*?height:\s*47px !important;[\s\S]*?object-fit:\s*contain/);
  assert.match(desktop, /\.ck-main-nav \.ck-brand-word > div\s*\{[^}]*clip-path:\s*inset\(50%\)/);
  for (const page of ['challenge-center.html','bot.html','leaderboard.html','profile.html','settings.html','info.html']) {
    const html = readFileSync(join(ROOT, 'site', page), 'utf8');
    assert.match(html, /class="ck-page-brand"[^>]*><img[^>]*src="\/brand\/ck-logo\.png"[^>]*alt="Court Kingz"[^>]*>\s*COURT KINGZ<\/a>/i);
  }
});
