// BL-26 (Grok 4.7): the Solo entry page declared no icon, so every real
// browser load requested /favicon.ico and logged a 404 on the game route.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

test("Solo game page points the browser at the site's existing favicon", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const link = html.match(/<link rel="icon"[^>]*href="([^"]+)"/);
  assert.ok(link, "icon link present in <head>");
  assert.ok(html.indexOf(link[0]) < html.indexOf("</head>"));
  assert.match(link[1], /^\/icons\//);
  assert.ok(existsSync(new URL("../../" + link[1].slice(1), import.meta.url)), link[1] + " is shipped in site/");
});
