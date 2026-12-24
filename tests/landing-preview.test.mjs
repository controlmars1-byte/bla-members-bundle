import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const siteDir = resolve(root, "site");
const readSite = (rel) => readFileSync(resolve(siteDir, rel), "utf8");

const html = readSite("landing-preview.html");
const css = readSite("landing-preview.css");

const ART_FILES = [
  "art/landing-preview/crown-rating.webp",
  "art/landing-preview/player-analytics.webp",
  "art/landing-preview/smart-signals.webp",
  "art/landing-preview/play-coins-50.webp",
];

test("landing preview contains exact Astra 6.3 headline, subhead, 3 feature cards, and 50 Play Coins module", () => {
  assert.match(html, /KNOW THE GAME\s*<span>BETTER\.<\/span>/);
  assert.match(html, /NBA player stats, matchup insights and interactive challenges\. All in one place\./);

  assert.match(html, /<h2>Crown Rating<\/h2>/);
  assert.match(html, /Player form and matchups in one easy-to-read score\./);

  assert.match(html, /<h2>Player Analytics<\/h2>/);
  assert.match(html, /Explore NBA props and historical hit rates\./);

  assert.match(html, /<h2>Smart Signals<\/h2>/);
  assert.match(html, /Find scoring, rebound and defensive categories faster\./);

  assert.match(html, /50 PLAY COINS/);
  assert.match(html, /PLAY YOUR WAY/);
  assert.match(html, /Ladder Challenge/);
  assert.match(html, /Pro Bettor/);
  assert.match(html, /simulated and non-redeemable, with no cash value or real wagers/i);
});

test("landing preview preserves exact verified Whop checkout, sign-in, and compact essential legal links", () => {
  const joinMatches = html.match(/data-testid="preview-join-cta"/g) || [];
  assert.equal(joinMatches.length, 1, "exactly one primary JOIN COURT KINGZ CTA");
  assert.match(html, /href="\/membership\/checkout\/monthly"[^>]*data-whop-checkout="monthly"/);
  assert.match(html, /JOIN COURT KINGZ/);
  assert.match(html, /href="\/sign-in"/);
  assert.match(html, /href="#terms"/);
  assert.match(html, /href="#privacy"/);
  assert.match(html, /href="#support"/);
  assert.match(html, /id="terms"/);
  assert.match(html, /id="privacy"/);
  assert.match(html, /id="support"/);
});

test("landing preview excludes unverified pricing/trial claims, dollar-coin conflation, and profit guarantees", () => {
  assert.doesNotMatch(html, /9\.99|3-day|free trial|A\$/i);
  assert.doesNotMatch(html, /coins into dollars|turn .*coins into (cash|money|dollars)/i);
  assert.doesNotMatch(html, /guaranteed (profit|win|return)/i);
  assert.doesNotMatch(html, /\b(LeBron|Curry|Luka|Jokic|Tatum|Doncic)\b/i, "no fabricated/stock player stats");
});

test("landing preview keeps promotional copy concise (~100 words)", () => {
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  assert.ok(mainMatch, "main landmark exists");
  const textOnly = mainMatch[1]
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/·|→/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = textOnly.split(" ").filter(Boolean);
  assert.ok(words.length >= 75 && words.length <= 135, `expected ~100 words of main copy, got ${words.length}`);
});

test("landing preview coordinates #476 unboxed transparent logo and dark-emerald street-luxury palette", () => {
  assert.match(html, /src="\/brand\/ck-logo\.png"[^>]*width="309"[^>]*height="227"/);
  assert.match(css, /--ck-bg:\s*#040B09/i);
  assert.match(css, /--ck-surface:\s*#0B1915/i);
  assert.match(css, /--ck-accent:\s*#00E89A/i);
  assert.match(css, /--ck-text:\s*#F5FAF7/i);
  assert.match(css, /--ck-muted:\s*#ADBCB5/i);
  assert.match(css, /--ck-crown:\s*#F4C968/i);
  assert.match(css, /\.ck-hero-logo\s*\{[\s\S]*?border:\s*0;[\s\S]*?border-radius:\s*0;[\s\S]*?background:\s*transparent;[\s\S]*?box-shadow:\s*none;/);
});

test("landing preview performance: zero external CDNs, lightweight WebP modular art, explicit image dimensions", () => {
  assert.doesNotMatch(html, /https?:\/\/cdn\.|fonts\.googleapis\.com|three(\.module)?\.js|<script\b/i);
  assert.doesNotMatch(css, /https?:\/\//i);

  let totalArtBytes = 0;
  for (const rel of ART_FILES) {
    const abs = resolve(siteDir, rel);
    assert.ok(existsSync(abs), `${rel} exists`);
    const buf = readFileSync(abs);
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${rel} is valid WebP RIFF`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${rel} has WEBP header`);
    totalArtBytes += statSync(abs).size;
    assert.match(html, new RegExp(`src="/${rel}"[^>]*width="320"[^>]*height="320"`));
  }

  const totalPageAndArtBytes =
    statSync(resolve(siteDir, "landing-preview.html")).size +
    statSync(resolve(siteDir, "landing-preview.css")).size +
    totalArtBytes;

  assert.ok(totalArtBytes < 90_000, `4 WebP art assets stay lightweight (${totalArtBytes} bytes)`);
  assert.ok(totalPageAndArtBytes < 120_000, `HTML+CSS+art budget stays under 120KB (${totalPageAndArtBytes} bytes)`);
});

test("landing preview is isolated (noindex) and server.mjs preserves production landing & checkout routes", () => {
  assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i);
  const serverCode = readFileSync(resolve(root, "server.mjs"), "utf8");
  assert.match(serverCode, /clean === "\/" \|\| clean === "\/home" \|\| clean === "\/landing" \|\| clean === "\/landing\.html"/);
  assert.match(serverCode, /serveStatic\("\/landing\.html"/);
  assert.match(serverCode, /clean === "\/landing-preview" \|\| clean === "\/landing-preview\.html"/);
  assert.match(serverCode, /serveStatic\("\/landing-preview\.html"/);
  assert.match(serverCode, /clean === "\/membership\/checkout" \|\| clean === "\/membership\/checkout\/monthly"/);
  assert.ok(!readSite("sitemap.xml").includes("landing-preview"), "preview is excluded from sitemap.xml");
});

const { chromium } = await import("playwright").catch(() => ({}));

test("rendered layout check at mobile (390px) and desktop (1440px): zero overflow, 2-3 mobile screens, images loaded", { skip: !chromium }, async () => {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
  };
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    const rel = pathname === "/landing-preview" ? "/landing-preview.html" : pathname;
    const p = resolve(siteDir, "." + rel);
    if (!p.startsWith(siteDir + "/") || !existsSync(p)) {
      res.statusCode = 404;
      return res.end("not found");
    }
    res.setHeader("Content-Type", mime[extname(p)] || "application/octet-stream");
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    args: ["--no-sandbox"],
  });

  try {
    for (const vp of [
      { name: "mobile", width: 390, height: 844 },
      { name: "desktop", width: 1440, height: 900 },
    ]) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      await page.goto(`${origin}/landing-preview`, { waitUntil: "networkidle" });
      const metrics = await page.evaluate(() => {
        const imgs = [...document.querySelectorAll("img")].map((img) => ({
          src: img.getAttribute("src"),
          loaded: img.complete && img.naturalWidth > 0,
        }));
        const logo = document.querySelector('[data-testid="preview-hero-logo"]');
        const logoStyle = getComputedStyle(logo);
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          scrollHeight: document.documentElement.scrollHeight,
          imgs,
          logoBorder: logoStyle.borderTopWidth,
          logoBg: logoStyle.backgroundColor,
          logoRadius: logoStyle.borderTopLeftRadius,
          logoShadow: logoStyle.boxShadow,
        };
      });
      assert.ok(metrics.scrollWidth <= metrics.innerWidth, `${vp.name}: no horizontal overflow`);
      for (const img of metrics.imgs) {
        assert.equal(img.loaded, true, `${vp.name}: ${img.src} loaded`);
      }
      assert.equal(metrics.logoBorder, "0px");
      assert.equal(metrics.logoBg, "rgba(0, 0, 0, 0)");
      assert.equal(metrics.logoRadius, "0px");
      assert.equal(metrics.logoShadow, "none");
      if (vp.name === "mobile") {
        const screens = metrics.scrollHeight / vp.height;
        assert.ok(screens >= 1.4 && screens <= 3.2, `mobile height should be ~2-3 screens, got ${screens.toFixed(2)}`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});
