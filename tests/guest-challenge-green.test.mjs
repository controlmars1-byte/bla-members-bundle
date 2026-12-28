import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("challenge-red.css keeps red-black for signed-in members and applies obsidian green-black for non-member guests", () => {
  const css = read("site/gemini/challenge-red.css");
  const lines = css
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("/*") && !l.startsWith("*") && !l.endsWith("*/"));

  const redLines = lines.filter((l) => /paint-red|frame-red|prop-row-red|#a3172a|#ff3b4d|#ff4a5b|#c81e36|#b3152b|#6d1320/i.test(l));
  assert.ok(redLines.length >= 15, "expected member red-black rules to stay present");
  for (const line of redLines) {
    assert.match(line, /^html:not\(\.ck-guest\)/, `member red rule must be scoped to html:not(.ck-guest): ${line}`);
  }

  assert.match(css, /html\.ck-guest body\.ck-challenge-court/);
  assert.match(css, /html\.ck-guest[\s\S]*#00ff88/);
  assert.match(css, /html\.ck-guest[\s\S]*frame-neutral\.webp/);
  assert.match(css, /html\.ck-guest[\s\S]*prop-row\.webp/);
});

test("ck-ui-theme.js returns green-black on /challenge-center for guests and red-black for members", () => {
  const js = read("site/gemini/ck-ui-theme.js");
  assert.match(js, /attributeFilter:\['aria-current','src','class'\]/);

  const match = js.match(/const pageTheme = [\s\S]*?;\n/);
  assert.ok(match, "pageTheme helper present");
  const makePick = (pathname, isGuest, isSettings = false) =>
    new Function("location", "document", "normalize", match[0] + "return pageTheme;")(
      { pathname },
      {
        documentElement: {
          classList: { contains: (c) => c === "ck-guest" && isGuest },
          getAttribute: (a) => (a === "data-ck-settings-route" && isSettings ? "" : null),
        },
      },
      (t) => t
    );

  for (const saved of ["green-black", "red-black", "black-white"]) {
    assert.equal(makePick("/challenge-center", true)(saved), "green-black");
    assert.equal(makePick("/challenge-center", false)(saved), "red-black");
    assert.equal(makePick("/dashboard", true, true)(saved), saved);
    assert.equal(makePick("/leaderboard", true)(saved), "green-black");
  }
});

test("public-shell.js switches /challenge-center to green-black for guests and restores red-black for members", () => {
  const shell = read("site/public-shell.js");
  const hideFn = shell.match(/function hideGuestUi\(\) \{[\s\S]*?\n  \}/);
  const showFn = shell.match(/function showMemberUi\(\) \{[\s\S]*?\n  \}/);
  assert.ok(hideFn && showFn);
  assert.match(hideFn[0], /PATH === "\/challenge-center"/);
  assert.match(hideFn[0], /setAttribute\("data-ck-ui-theme",\s*"green-black"\)/);
  assert.match(hideFn[0], /setAttribute\("data-ck-page-look",\s*"green-black"\)/);
  assert.match(hideFn[0], /ck-logo-green-2k\.webp/);
  assert.match(showFn[0], /PATH === "\/challenge-center"/);
  assert.match(showFn[0], /setAttribute\("data-ck-ui-theme",\s*"red-black"\)/);
  assert.match(showFn[0], /setAttribute\("data-ck-page-look",\s*"red-black"\)/);
  assert.match(showFn[0], /ck-logo-red-2k\.webp/);
});

test("challenge-center.js applies green-black for signed-out guests and red-black for signed-in members", () => {
  const cc = read("site/gemini/challenge-center.js");
  assert.match(cc, /applyChallengeGuestTheme\(isGuest\)/);
  assert.match(cc, /ck-logo-green-2k\.webp/);
  assert.match(cc, /ck-logo-red-2k\.webp/);
  assert.match(cc, /root\.classList\.toggle\("ck-guest",\s*isGuest\)/);
});
