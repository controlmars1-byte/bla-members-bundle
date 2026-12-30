// Makes the pages open faster without changing how they look. Every page passes through here on its way out.
//
// 1. Every stylesheet and script a page uses gets a fingerprint in its address (?h=...). The browser keeps such a file for good,
//    and an updated file has a new fingerprint, so nobody ever sees an old one. Scripts that are loaded by other scripts get the
//    same through the page's import map.
// 2. The browser hears about all the scripts it needs at once, instead of finding them one by one.
// 3. Tailwind and the fonts come from this site, ready made (site/theme/tailwind.css, site/fonts/site-fonts.css). Pages used to fetch
//    Tailwind's whole builder from another site and make the styles on the phone, on every visit.
// 4. Google's tag loads once the page is up.
// 5. Big pictures have a small copy (site/_fast, made by scripts/fast-images.py), which goes out only while its original is unchanged.
// 6. The prop list has a name made from what is in it. An open page asks for the list again several times a minute; as long as it is still the
//    list the page has, it gets a few bytes instead of all of it (site/court-kings/fresh-list.mjs is the page's half).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { brotliCompress, constants, gzip } from 'node:zlib';

const GTM = '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-TBKPG534"></script>';
const GTM_LATER = '<script>(function(){function go(){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtm.js?id=GTM-TBKPG534";document.head.appendChild(s)}function soon(){setTimeout(function(){window.requestIdleCallback?requestIdleCallback(go,{timeout:2500}):go()},1500)}document.readyState==="complete"?soon():addEventListener("load",soon)})();</script>';
const TAILWIND = /[ \t]*<script src="https:\/\/cdn\.tailwindcss\.com\/?"><\/script>\n?/, GOOGLE_FONTS = /[ \t]*<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\n?/g;
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', THREE_SMALL = THREE.replace('.module.js', '.module.min.js');
// The main pages start loading when a finger or the mouse goes to their link.
const AHEAD = '<script type="speculationrules">{"prefetch":[{"where":{"href_matches":["/","/props","/challenge-center","/leaderboard","/dashboard","/bot","/profile","/settings","/info","/sign-in","/signup"]},"eagerness":"moderate"}]}</script>';
const INTER = '/assets/inter-latin-wght-normal-Dx4kXJAl.woff2', CHARSET = /<meta charset="[^"]*"\s*\/?>/i;
const TEXT = /\.(?:html|css|js|mjs|json|svg|txt|xml|webmanifest)$/i, CODE = /\.m?js$/i, KEEP = /\.(?:css|js|mjs|webp|png|jpe?g|gif|svg|ico|woff2?)$/i;
// Pictures in a stylesheet that a page or a script shows as well, under their plain address. They keep the plain address in the stylesheet too, or a phone would fetch them twice.
export const SHOWN_PLAIN = new Set(['/art/graffiti/minutes-increasing.webp', '/art/graffiti/role-falling.webp', '/art/ladder/money-ball.webp', '/art/ladder/token-chest.webp', '/court-kings/court-art/Graffiti-Numerals-Sprite.webp']);
const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

export function squeeze(bytes, enc, quality = 9) {
  return new Promise((ok, no) => enc === 'br' ? brotliCompress(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }, (e, out) => e ? no(e) : ok(out)) : gzip(bytes, { level: quality }, (e, out) => e ? no(e) : ok(out)));
}

// Only the times do not count for the name: when the list was made (the first two things in it), and how long the King Props in it hold (`until`, which
// goes along in a header).
export function namedList(list, text = JSON.stringify(list)) {
  const until = Number(list?.kingProps?.until) || 0, bytes = Buffer.from(text), kings = (end) => `"kingProps":${JSON.stringify({ ...list.kingProps, until: end })}`;
  const inside = until ? Buffer.from(text.replace(kings(list.kingProps.until), () => kings(0))) : bytes, times = /^\{(?:"(?:generatedAt|fetchedAt)":"[^"]*",)*/.exec(inside.toString('latin1', 0, 200))?.[0].length ?? 0;
  return { bytes, name: `W/"list-${createHash('sha256').update(inside.subarray(times)).digest('hex').slice(0, 16)}"`, until };
}
const bare = (name) => String(name ?? '').trim().replace(/^W\//, '');
export const hasList = (asked, name) => String(asked ?? '').split(',').some((one) => bare(one) === bare(name));

// Big jobs stop for a moment between their parts, so that everybody else, and the race, gets an answer in the meantime.
export const breathe = () => new Promise((go) => setImmediate(go));
// The same text as JSON.stringify(list), a few hundred rows at a time.
export async function listText(list, pause = breathe) {
  if (!Array.isArray(list?.props) || list.props.length <= 200) return JSON.stringify(list); const parts = [], here = '<the rows go here>';
  for (let i = 0; i < list.props.length; i += 200) { parts.push(JSON.stringify(list.props.slice(i, i + 200)).slice(1, -1)); await pause(); }
  const [before, after] = JSON.stringify({ ...list, props: here }).split(JSON.stringify(here)); return `${before}[${parts.join()}]${after}`;
}

// One list for everybody of the same kind. Making it takes the server a second or more, and nobody else gets an answer in the meantime. So it is made
// again only when something in it may have changed: on news (changed), or after a while, because some of it depends on the time. `build` can say that
// its list is not a good one (nobody answered, for example); then it is made again soon.
export function createLists({ keep = {}, usual = 45_000, late = 110_000, now = Date.now, wait = (ms) => new Promise((go) => setTimeout(go, ms)), pack = (bytes) => squeeze(bytes, 'br', 5) } = {}) {
  const lists = new Map(); let news = 0;
  function get(kind, build) {
    const hit = lists.get(kind), age = hit?.body ? now() - hit.at : Infinity, long = hit?.long ?? usual; if (age < long) return Promise.resolve(hit.body);
    const ready = age < long + late; // It goes out at once. The new one is made a moment later, so that it does not hold up the page that is just opening.
    const run = hit?.run || (async () => {
      if (ready) await wait(1500); let hold = keep[kind] ?? usual; const from = news, list = await build(() => { hold = usual; }); const made = namedList(list, await listText(list)), was = lists.get(kind)?.body;
      // Still the same list: what was squeezed before goes out again. (King Props carry their own end, so that list is always the new one.)
      const body = was?.name === made.name && !made.until ? was : made; if (!body.br && !body.until) { body.br = pack(body.bytes); body.br.catch(() => { delete body.br; }); } // (that one is squeezed when somebody needs all of it)
      lists.set(kind, { at: from === news ? now() : now() - hold, long: hold, body }); return body; // news came while it was made: good enough for now, and made again next time
    })().catch((e) => { lists.delete(kind); throw e; });
    lists.set(kind, { ...hit, run }); if (!ready) return run; run.catch(() => {}); return Promise.resolve(hit.body);
  }
  return { get, changed(kind) { news++; if (kind) lists.delete(kind); else lists.clear(); } };
}
export const lists = createLists({ keep: { public: 300_000 } }); // The visitors' list holds nothing that depends on the time. The members' lists do: open pages ask every minute, and get a new one.
// Some things are saved every minute or two with nothing new in them but the time. Open pages do not have to look at everything again for that.
export const onlyNewTime = (was, is) => Boolean(was?.updatedAt && is?.updatedAt) && JSON.stringify({ ...was, updatedAt: 0 }) === JSON.stringify({ ...is, updatedAt: 0 });

export function createSiteSpeed({ root, transform = {}, pages = {}, recheckMs = process.env.RENDER ? 3600_000 : 1000 }) {
  let small = {}; try { small = JSON.parse(readFileSync(path.join(root, '_fast/manifest.json'), 'utf8')); } catch { /* no small copies */ }
  const files = new Map(), made = new Map(), packs = new Map(), scans = new Map();

  // A file as it is on disk, looked at again only when it has changed. Pictures are read when they are sent, not kept in memory.
  async function own(address) {
    const file = path.join(root, address), hit = files.get(address), now = Date.now(); if (!file.startsWith(root + path.sep)) return null;
    if (hit && now - hit.seen < recheckMs) return hit.value;
    const info = await stat(file).catch(() => null); if (!info?.isFile()) { files.delete(address); return null; }
    const stamp = `${info.size}:${info.mtimeMs}`; if (hit?.stamp === stamp) { hit.seen = now; return hit.value; }
    const value = readFile(file).then((bytes) => ({ address, file, size: info.size, stamp, hash: hashOf(bytes), bytes: TEXT.test(address) ? bytes : null }));
    files.set(address, { stamp, seen: now, value }); value.catch(() => files.delete(address)); return value;
  }
  // What goes out for an address: pages and stylesheets with fingerprints in them, a small copy for a big picture, everything else as it is.
  async function out(address) {
    const mine = await own(address); if (!mine) return null;
    if (small[address]?.[0] === mine.hash) return await own('/_fast/' + small[address][1]) ?? mine;
    const html = address.endsWith('.html'), css = address.endsWith('.css'); if (!html && !css && !transform[address]) return mine;
    const hit = made.get(address); if (hit && hit.stamp === mine.stamp && Date.now() - hit.at < recheckMs) return hit.value;
    const value = (async () => {
      let text = mine.bytes.toString('utf8'); if (transform[address]) text = transform[address](text); if (html) text = await page(address, text); if (css) text = await style(address, text);
      const bytes = Buffer.from(text); return { ...mine, bytes, size: bytes.length, hash: hashOf(bytes) };
    })();
    made.set(address, { stamp: mine.stamp, at: Date.now(), value }); value.catch(() => made.delete(address)); return value;
  }
  // Squeezed once, then sent from memory.
  function packed(file, enc) {
    const key = enc + file.hash; if (packs.has(key)) return packs.get(key);
    const body = squeeze(file.bytes, enc); body.catch(() => packs.delete(key)); if (packs.size > 900) packs.clear(); packs.set(key, body); return body;
  }

  async function swap(text, pattern, make) { const parts = []; let at = 0; for (const m of text.matchAll(pattern)) { parts.push(text.slice(at, m.index), await make(m)); at = m.index + m[0].length; } return parts.join('') + text.slice(at); }
  // An address as written in a page or a stylesheet, with its fingerprint. Whatever is not a file of this site stays as it is.
  async function stamped(written, base) {
    const m = /^((?:\/(?!\/)|\.{1,2}\/)[^?#"'\s]*)(\?[^#]*)?(#.*)?$/.exec(written); if (!m || !KEEP.test(m[1]) || /[?&]h=/.test(m[2] ?? '')) return written;
    const address = path.posix.resolve(path.posix.dirname(base), m[1]); if (SHOWN_PLAIN.has(address)) return written;
    const file = await out(address).catch(() => null); return file ? `${m[1]}${m[2] ? m[2] + '&' : '?'}h=${file.hash}${m[3] ?? ''}` : written;
  }
  const style = (address, text) => swap(text, /url\(\s*(["']?)([^"')]+)\1\s*\)/g, async (m) => { const was = m[2].trim(), to = await stamped(was, address); return to === was ? m[0] : `url(${m[1]}${to}${m[1]})`; });

  function imports(key, text) {
    if (scans.has(key)) return scans.get(key); const list = [], at = '((?:\\.{1,2}\\/|\\/(?!\\/))[^"\'`\\s$]+\\.m?js(?:\\?[^"\'`\\s$]*)?)';
    for (const m of text.matchAll(new RegExp(`(?:^|[\\s;}/])(?:import|export)(?:[\\s{*][^"'\`;()]{0,4000}?from)?\\s*["']${at}["']`, 'g'))) list.push([m[1], true]);
    for (const m of text.matchAll(new RegExp(`\\bimport\\(\\s*["'\`]${at}["'\`]\\s*\\)`, 'g'))) list.push([m[1], false]);
    scans.set(key, list); return list;
  }
  // Every script module a page can load, found by following the imports: the address as the code asks for it, and the same with its
  // fingerprint. `now` are the ones it needs before it can show anything.
  async function modules(first, soon, tags) {
    const found = new Map(), now = new Set();
    const take = async (asked, needed) => {
      if (needed ? now.has(asked) : found.has(asked)) return; const [address, query] = asked.split('?'), file = CODE.test(address) ? await own(address) : null; if (!file) return;
      if (needed) now.add(asked);
      // One address for a file, however the scripts write it (?v=2 or not), so it is loaded once and run once. A script the page starts itself keeps the address in its tag.
      found.set(asked, `${address}?${query && tags.has(asked) ? query + '&' : ''}h=${(await out(address)).hash}`);
      for (const [spec, fixed] of imports(file.hash, file.bytes.toString('utf8'))) await take(new URL(spec, 'http://x' + address).href.slice(8), needed && fixed);
    };
    for (const one of first) await take(one, true); for (const one of [...found.keys()]) if (soon.some((s) => one.split('?')[0] === s)) await take(one, true); return { found, now };
  }

  async function page(address, text) {
    if (!CHARSET.test(text)) return text;
    const extra = pages[address] ?? {}, top = [], here = path.posix.dirname(address), local = (src) => /^(?:\/(?!\/)|\.{1,2}\/)/.test(src);
    text = text.replace(GTM, GTM_LATER).replaceAll(THREE, THREE_SMALL);
    let last = ''; const fonts = /https:\/\/fonts\.googleapis\.com/.test(text), tailwind = TAILWIND.test(text);
    if (fonts) { text = text.replace(GOOGLE_FONTS, ''); last += `<style>${await style('/fonts/site-fonts.css', (await own('/fonts/site-fonts.css')).bytes.toString('utf8').replace(/\/\*[\s\S]*?\*\/|\n/g, ''))}</style>\n`; }
    if (tailwind) { text = text.replace(TAILWIND, ''); last += '<link rel="stylesheet" href="/theme/tailwind.css">\n'; } // last, where Tailwind's builder used to put its styles
    // Fonts for words that come later: ready before those words are, or the whole page would be laid out a second time.
    const words = (extra.fonts ?? []).map(([, face]) => face).filter(Boolean); if (words.length) last += `<script>addEventListener("DOMContentLoaded",function(){${JSON.stringify(words)}.forEach(function(f){document.fonts&&document.fonts.load(f).catch(function(){})})})</script>\n`;
    if (last) text = text.replace('</head>', () => last + '</head>');

    const first = [], tags = new Set(); for (const m of text.matchAll(/<script\b([^>]*\btype="module"[^>]*)>([\s\S]*?)<\/script>/g)) {
      const src = /\bsrc="([^"]+)"/.exec(m[1])?.[1]; for (const one of src ? [src] : imports(hashOf(m[2]), m[2]).map(([spec]) => spec)) if (local(one)) { const asked = new URL(one, 'http://x' + address).href.slice(8); first.push(asked); if (src) tags.add(asked); } }
    const { found, now } = await modules(first, extra.soon ?? [], tags), map = Object.fromEntries(found);
    if (/three@0\.170\.0|\/ck-nav\.js|\/gemini\/profile\.js/.test(text)) map[THREE] = THREE_SMALL;

    text = await swap(text, /<(?:script|link)\b[^>]*>/g, async (tag) => {
      if (/\brel="(?:manifest|canonical|alternate|icon|shortcut icon|apple-touch-icon)"/.test(tag[0])) return tag[0]; const was = /\b(?:src|href)="([^"]+)"/.exec(tag[0])?.[1];
      if (!was || !local(was) || /\bas="image"/.test(tag[0]) && text.includes(`src="${was}"`)) return tag[0]; // a picture the page shows under its plain address
      const next = tag[0].replace(`="${was}"`, `="${await stamped(was, address)}"`);
      // Browsers fetch scripts that wait for the page after all pictures. Then the menu came seconds late on a slow connection.
      return /^<script\b/.test(next) && /\bdefer\b|type="module"/.test(next) && !/fetchpriority/.test(next) ? next.replace(/>$/, ' fetchpriority="high">') : next;
    });
    text = await swap(text, /<style\b[^>]*>[\s\S]*?<\/style>/g, (m) => style(address, m[0]));

    for (const [font] of extra.fonts ?? []) top.push(`<link rel="preload" as="font" type="font/woff2" crossorigin href="${await stamped(font, address)}">`);
    if (extra.inline) top.push(`<script>${(await own(extra.inline)).bytes.toString('utf8').replace(/^\/\/.*\n/gm, '')}</script>`);
    if (fonts || /index-W7tjwyKc\.css/.test(text)) top.push(`<link rel="preload" as="font" type="font/woff2" crossorigin href="${await stamped(INTER, address)}">`);
    // The page's own import map counts first. A page has one map, and it has to come before the first script.
    const had = /[ \t]*<script type="importmap">([\s\S]*?)<\/script>\n?/.exec(text), theirs = had ? JSON.parse(had[1]) : {}, wanted = {}; if (had) text = text.replace(had[0], '');
    for (const [key, to] of Object.entries(theirs.imports ?? {})) { theirs.imports[key] = await stamped(to, address); if (local(key)) { delete map[path.posix.resolve(here, key)]; wanted[path.posix.resolve(here, key)] = theirs.imports[key]; } }
    if (Object.keys(map).length || had) top.push(`<script type="importmap">${JSON.stringify({ ...theirs, imports: { ...map, ...theirs.imports } })}</script>`);
    for (const asked of now) if (wanted[asked] ?? map[asked]) top.push(`<link rel="modulepreload" href="${wanted[asked] ?? map[asked]}">`);
    top.push(AHEAD);
    return text.replace(CHARSET, (m) => `${m}\n${top.join('\n')}`);
  }
  // Gets pages and everything they load ready to go, so that the first visitor after an update does not wait for it.
  async function ready(list) {
    try { for (const one of list) await out(one); for (const one of [...files.keys()]) { const file = TEXT.test(one) ? await out(one) : null; if (file?.size > 1024) await packed(file, 'br'); } } catch (e) { console.error('[speed] warm-up', e?.message); }
  }
  return { out, packed, ready };
}
