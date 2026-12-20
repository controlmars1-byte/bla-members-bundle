// The owner removed the Follow / Copy Bet card from the leaderboard page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("leaderboard no longer renders the Follow / Copy Bet panel", () => {
  const html = read("site/leaderboard.html");
  assert.doesNotMatch(html, /data-follow-panel/);
  assert.doesNotMatch(html, /Follow \/ Copy Bet/);
  assert.doesNotMatch(html, /id="lb-follow-tiffany"/);
  assert.doesNotMatch(html, /id="lb-unfollow"/);
});
