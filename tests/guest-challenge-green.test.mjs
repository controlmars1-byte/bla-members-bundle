import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("challenge-red.css applies obsidian green-black across /challenge-center for both members and guests", () => {
  const css = read("site/gemini/challenge-red.css");
  assert.doesNotMatch(css, /paint-red|frame-red|prop-row-red|#a3172a|#ff3b4d|#ff4a5b|#c81e36|#b3152b|#6d1320/i);
  assert.match(css, /html body\.ck-challenge-court/);
  assert.match(css, /#00ff88/);
  assert.match(css, /frame-neutral\.webp/);
  assert.match(css, /prop-row\.webp/);
  assert.match(css, /var\(--ck-ui-court-art/);
});

test("ck-ui-theme.js returns green-black on /challenge-center for both guests and signed-in members", () => {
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
    assert.equal(makePick("/challenge-center", false)(saved), "green-black");
    assert.equal(makePick("/dashboard", true, true)(saved), saved);
    assert.equal(makePick("/leaderboard", true)(saved), "green-black");
  }
});

test("public-shell.js keeps /challenge-center in green-black with the green logo for both guests and members", () => {
  const shell = read("site/public-shell.js");
  const hideFn = shell.match(/function hideGuestUi\(\) \{[\s\S]*?\n  \}/);
  const showFn = shell.match(/function showMemberUi\(\) \{[\s\S]*?\n  \}/);
  assert.ok(hideFn && showFn);
  assert.match(hideFn[0], /PATH === "\/challenge-center"/);
  assert.match(hideFn[0], /setAttribute\("data-ck-ui-theme",\s*"green-black"\)/);
  assert.match(hideFn[0], /setAttribute\("data-ck-page-look",\s*"green-black"\)/);
  assert.match(hideFn[0], /ck-logo-green-2k\.webp/);
  assert.match(showFn[0], /PATH === "\/challenge-center"/);
  assert.match(showFn[0], /setAttribute\("data-ck-ui-theme",\s*"green-black"\)/);
  assert.match(showFn[0], /setAttribute\("data-ck-page-look",\s*"green-black"\)/);
  assert.match(showFn[0], /ck-logo-green-2k\.webp/);
});

test("challenge-center.js applies green-black and green logo for both guests and signed-in members", () => {
  const cc = read("site/gemini/challenge-center.js");
  assert.match(cc, /applyChallengeGuestTheme\(isGuest\)/);
  assert.match(cc, /const look = "green-black"/);
  assert.match(cc, /ck-logo-green-2k\.webp/);
  assert.doesNotMatch(cc, /ck-logo-red-2k\.webp/);
  assert.match(cc, /root\.classList\.toggle\("ck-guest",\s*isGuest\)/);
});
