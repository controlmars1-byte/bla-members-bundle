import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE_ORIGIN, playerPath, renderIndexPage, renderPlayerPage, renderSitemap } from "../seo-pages.mjs";
import { MESHY_HEADS } from "../site/court-kings/meshy-heads.mjs";

const read = path => readFileSync(new URL("../site" + path, import.meta.url), "utf8");
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
const images = xml => [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m => m[1]);
const stats = { season: "2026-27" };
const player = { id: 1629029, name: "Luka Dončić", team: "LAL", GP: 25, MIN: 800, PTS: 900, REB: 160, AST: 195 };

test("the directory and public card identify the same NBA player and verified illustration", () => {
  const url = SITE_ORIGIN + playerPath(player);
  const portrait = SITE_ORIGIN + "/court-kings/heads/1629029.webp";
  const html = renderPlayerPage(player, stats);
  const [page, person] = graph(html);
  const list = graph(renderIndexPage([player], stats))[0].mainEntity;
  const item = list.itemListElement[0].item;
  assert.equal(item["@id"], person["@id"]);
  assert.equal(page.mainEntity["@id"], item["@id"]);
  assert.equal(item.url, url);
  assert.equal(item.name, player.name);
  assert.equal(item.identifier.value, String(player.id));
  assert.deepEqual(item.identifier, person.identifier);
  assert.equal(person.image["@type"], "ImageObject");
  assert.equal(person.image.contentUrl, portrait);
  assert.equal(page.primaryImageOfPage["@id"], person.image["@id"]);
  assert.match(html, /aria-labelledby="player-name".*<h1 id="player-name">Luka Dončić/);
  assert.match(html, /src="\/court-kings\/heads\/1629029\.webp" alt="Illustrated portrait of Luka Dončić"/);
  for (const tag of ["og:image", "twitter:image"]) {
    assert.ok(html.includes(tag + '" content="' + portrait + '"'));
    assert.ok(html.includes(tag + ':alt" content="' + person.image.caption + '"'));
  }
  assert.ok(html.includes("max-image-preview:large"));
  assert.deepEqual(images(renderSitemap([player], stats)).filter(src => src.includes("/heads/")), [portrait]);
});

test("missing or conflicting public identities never promote a fallback or a member image", () => {
  for (const p of [
    { ...player, id: 201939 }, { ...player, name: "Unknown" },
    { ...player, name: "Stephen Curry", id: 201939 },
    { ...player, id: [player.id] },
  ]) {
    const html = renderPlayerPage(p, stats);
    const [page, person] = graph(html);
    assert.ok(!person.image && !page.primaryImageOfPage);
    assert.doesNotMatch(html, /<img |og:image|twitter:image|\/heads\//);
    assert.doesNotMatch(renderSitemap([p], stats), /\/heads\//);
  }
});

test("the public renderer escapes data and never serializes private row fields", () => {
  const p = { ...player, name: 'A "B" </script><script>oops', team: "TOT", pick: "PRIVATE_VALUE", odds: "PRIVATE_VALUE" };
  for (const html of [renderPlayerPage(p, stats), renderIndexPage([p], stats)]) {
    assert.doesNotMatch(html, /<script>oops|PRIVATE_VALUE/);
    assert.ok(JSON.stringify(graph(html)).includes("oops"));
  }
  assert.ok(!graph(renderPlayerPage(p, stats))[1].memberOf);
});

test("all mapped public WebPs exist and use the declared square dimensions", () => {
  for (const id of Object.values(MESHY_HEADS)) {
    const bytes = readFileSync(new URL("../site/court-kings/heads/" + id + ".webp", import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", id);
    const format = bytes.toString("ascii", 12, 16);
    const size = format === "VP8 " ? [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]
      : format === "VP8X" ? [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]
      : [(bytes.readUInt32LE(21) & 0x3fff) + 1, ((bytes.readUInt32LE(21) >>> 14) & 0x3fff) + 1];
    assert.deepEqual(size, [256, 256], id);
  }
});

test("fallback sitemap mirrors the public content images and excludes utility and private routes", () => {
  const xml = renderSitemap([], null);
  assert.equal(xml, read("/sitemap.xml"));
  assert.match(xml, /xmlns:image="http:\/\/www.google.com\/schemas\/sitemap-image\/1.1"/);
  assert.doesNotMatch(xml, /\/(?:api|props|dashboard|leaderboard|challenge-center|install\/qr\.svg)(?:[\/<]|$)|image:(?:title|caption|license)/);
  for (const [path, file] of [["/signup", "/install.html"], ["/what-is-an-nba-player-prop.html", "/what-is-an-nba-player-prop.html"]]) {
    const html = read(file);
    const block = xml.split("<url>").find(x => x.startsWith("<loc>" + SITE_ORIGIN + path + "</loc>"));
    const srcs = new Set();
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(img, /alt="[^"]+"/);
      const src = img.match(/src="([^"]+)"/)[1];
      if (src !== "/install/qr.svg") srcs.add(SITE_ORIGIN + src);
    }
    assert.deepEqual(images(block), [...srcs]);
    const ld = graph(html).find(node => node.image);
    for (const img of [ld.image].flat()) {
      assert.ok(srcs.has(img.contentUrl) && img.caption);
      assert.ok(readFileSync(new URL("../site" + new URL(img.contentUrl).pathname, import.meta.url)).length);
    }
    for (const tag of ["og:image", "twitter:image"]) assert.ok(html.includes(tag + ':alt" content="'));
  }
});

test("the signup and app social previews reuse images already visible to guests", () => {
  for (const path of ["/home.html", "/get-the-app.html"]) {
    const html = read(path);
    const url = html.match(/property="og:image" content="([^"]+)"/)[1];
    const alt = html.match(/property="og:image:alt" content="([^"]+)"/)[1];
    assert.equal(new URL(url).origin, SITE_ORIGIN);
    assert.ok(html.includes('src="' + new URL(url).pathname + '"'));
    assert.ok(html.includes('name="twitter:image" content="' + url + '"'));
    assert.ok(html.includes('name="twitter:image:alt" content="' + alt + '"'));
    assert.doesNotMatch(html, /<img\b(?![^>]*alt="[^"]+")[^>]*>/);
    assert.ok(!renderSitemap([], null).includes(url));
  }
});
