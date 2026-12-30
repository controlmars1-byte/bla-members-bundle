// Public, crawlable NBA player stat pages and the self-updating sitemap (SEO).
// Pure functions: no I/O. Data comes from the NBA.com season totals already
// cached by getPlayerStats(). Only official season stats are shown: no picks,
// odds, lines or advice, so these pages are safe to leave fully public.
import { meshyHeadFor } from "./site/court-kings/meshy-heads.mjs";

export const SITE_ORIGIN = "https://court-kingz.com";
export const MIN_GAMES = 10;
export const MIN_MPG = 12;
export const MAX_PLAYER_PAGES = 300;

const GA_TAG = `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-TBKPG534"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());</script>`;

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function slugify(name) {
  return String(name || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "player";
}

export function playerPath(p) {
  return `/nba/player/${p.id}-${slugify(p.name)}`;
}

// "123456-some-name" -> 123456 (null when malformed)
export function playerIdFromSlug(seg) {
  const m = /^(\d{1,9})(?:-[a-z0-9-]*)?$/.exec(String(seg || ""));
  return m ? Number(m[1]) : null;
}

const perGame = (total, gp) => (Number.isFinite(total) && gp > 0 ? total / gp : null);
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : "n/a");

export function eligiblePlayers(stats) {
  const rows = Array.isArray(stats?.players) ? stats.players : [];
  return rows
    .filter((p) => p && Number.isSafeInteger(p.id) && p.name && p.GP >= MIN_GAMES && p.MIN / p.GP >= MIN_MPG)
    .sort((a, b) => (b.PTS / b.GP) - (a.PTS / a.GP) || a.name.localeCompare(b.name))
    .slice(0, MAX_PLAYER_PAGES);
}

export function seasonLabel(stats) {
  return String(stats?.season || "").trim() || "this season";
}

export function updatedIso(stats) {
  return Number.isFinite(stats?.updated) ? new Date(stats.updated).toISOString() : null;
}

const CSS = `*{box-sizing:border-box}body{margin:0;background:#0b1a12;color:#f4f7f5;font:16px/1.55 Inter,system-ui,sans-serif}
a{color:#7ee2a8}main{max-width:860px;margin:0 auto;padding:24px 16px 64px}
header.top{background:#08130d;border-bottom:1px solid #1f3a2b}header.top div{max-width:860px;margin:0 auto;padding:12px 16px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header.top b{color:#f5c542;letter-spacing:.08em}h1{font-size:1.7rem;line-height:1.2;margin:.2em 0}h2{font-size:1.15rem;color:#f5c542;margin-top:1.6em}
.card{background:#12271b;border:1px solid #1f3a2b;border-radius:14px;padding:16px;margin:14px 0}
.head{display:flex;gap:16px;align-items:center}.head img{width:96px;height:96px;border-radius:14px;object-fit:cover;background:#0d3b24}
table{width:100%;border-collapse:collapse}th,td{padding:8px 6px;text-align:right;border-bottom:1px solid #1f3a2b}th:first-child,td:first-child{text-align:left}
.small{color:#b8c9bf;font-size:.9rem}ul.cols{columns:2;padding-left:18px}@media(max-width:560px){ul.cols{columns:1}}
.cta{display:inline-block;background:#1fa463;color:#fff;font-weight:800;padding:12px 18px;border-radius:12px;text-decoration:none;margin-top:8px}`;

// Only illustrations already used on public stat cards belong here. Names alone
// can collide, and other portraits are scoped to specific member surfaces.
function publicPortrait(p) {
  const id = meshyHeadFor(p.name);
  if (!id || !Number.isSafeInteger(p.id) || id !== String(p.id)) return null;
  const path = `/court-kings/heads/${id}.webp`;
  return { path, url: SITE_ORIGIN + path, alt: `Illustrated portrait of ${p.name}` };
}

function playerIdentity(p) {
  const url = SITE_ORIGIN + playerPath(p);
  return {
    "@type": "Person", "@id": url + "#player", name: p.name, url,
    identifier: { "@type": "PropertyValue", propertyID: "NBA player ID", value: String(p.id) },
  };
}

function shell({ title, description, canonicalPath, body, jsonLd, portrait }) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
${GA_TAG}
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE_ORIGIN}${esc(canonicalPath)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="COURT KINGZ">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE_ORIGIN}${esc(canonicalPath)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${portrait ? `<meta property="og:image" content="${esc(portrait.url)}">
<meta property="og:image:type" content="image/webp">
<meta property="og:image:width" content="256">
<meta property="og:image:height" content="256">
<meta property="og:image:alt" content="${esc(portrait.alt)}">
<meta name="twitter:image" content="${esc(portrait.url)}">
<meta name="twitter:image:alt" content="${esc(portrait.alt)}">` : ""}
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : ""}
<style>${CSS}</style></head><body>
<header class="top"><div><b>COURT KINGZ</b><a href="/">Home</a><a href="/nba/players">NBA player stats</a><a href="/nba-props-guides-faq.html">Guides &amp; FAQ</a><a href="/nba-last-10-hit-rate-guide.html">Hit-rate guide</a></div></header>
<main>${body}</main>
<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a");if(!a)return;var t=a.classList.contains("cta")?"cta_click":((a.getAttribute("href")||"").startsWith("/nba/player/")?"player_page_click":"");if(t){window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:t,link_url:a.getAttribute("href"),page_path:location.pathname});}});</script></body></html>`;
}

function crumbs(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE_ORIGIN + path })),
  };
}

export function renderPlayerPage(p, stats, neighbours = []) {
  const season = seasonLabel(stats);
  const gp = p.GP;
  const ppg = perGame(p.PTS, gp), rpg = perGame(p.REB, gp), apg = perGame(p.AST, gp);
  const praTotal = [p.PTS, p.REB, p.AST].every(Number.isFinite) ? p.PTS + p.REB + p.AST : null;
  const pra = perGame(praTotal, gp);
  const spg = perGame(p.STL, gp), bpg = perGame(p.BLK, gp), tpg = perGame(p.FG3M, gp), mpg = perGame(p.MIN, gp);
  const team = p.team === "TOT" ? "multiple teams" : p.team;
  const updated = updatedIso(stats);
  const title = `${p.name} Stats ${season}: ${fmt(ppg)} PPG, ${fmt(rpg)} RPG, ${fmt(apg)} APG | COURT KINGZ`;
  const description = `${p.name} (${team}) ${season} NBA player stats: ${fmt(ppg)} points, ${fmt(rpg)} rebounds, ${fmt(apg)} assists and ${fmt(mpg)} minutes per game across ${gp} games. Season totals and recent form when available.`;
  const path = playerPath(p);
  const portrait = publicPortrait(p);
  const img = portrait ? `<img src="${esc(portrait.path)}" alt="${esc(portrait.alt)}" width="96" height="96" decoding="async">` : "";
  const image = portrait && {
    "@type": "ImageObject", "@id": SITE_ORIGIN + path + "#portrait",
    url: portrait.url, contentUrl: portrait.url, caption: portrait.alt,
    encodingFormat: "image/webp", width: 256, height: 256,
  };
  const l10 = Number.isFinite(p.last10Ra) && p.last10Games === 10
    ? `<p>Over his last 10 appearances, ${esc(p.name)} averaged <strong>${fmt(p.last10Ra)}</strong> rebounds plus assists per game, compared with <strong>${fmt(perGame(p.REB + p.AST, gp))}</strong> across the ${gp} games played this season.</p>`
    : `<p class="small">A last-10 rebounds-plus-assists figure appears once ${esc(p.name)} has ten verified appearances.</p>`;
  const l5 = Number.isFinite(p.last5Mpg) && p.last5Complete
    ? `<p>Minutes trend: <strong>${fmt(p.last5Mpg)}</strong> minutes per game over the last 5 games versus <strong>${fmt(mpg)}</strong> for the season.</p>`
    : "";
  const more = neighbours.length
    ? `<h2>More NBA player stats</h2><ul class="cols">${neighbours.map((n) => `<li><a href="${esc(playerPath(n))}">${esc(n.name)}</a></li>`).join("")}</ul>`
    : "";
  const body = `<nav class="small"><a href="/">Home</a> › <a href="/nba/players">NBA player stats</a> › ${esc(p.name)}</nav>
<div class="card head" role="group" aria-labelledby="player-name">${img}<div><h1 id="player-name">${esc(p.name)} ${esc(season)} stats</h1><div class="small">${esc(team)} · ${gp} games played · ${fmt(mpg)} minutes per game</div></div></div>
<div class="card"><h2 style="margin-top:0">Per-game averages and season totals</h2>
<table><thead><tr><th>Stat</th><th>Per game</th><th>Season total</th></tr></thead><tbody>
<tr><td>Points</td><td>${fmt(ppg)}</td><td>${esc(p.PTS)}</td></tr>
<tr><td>Rebounds</td><td>${fmt(rpg)}</td><td>${esc(p.REB)}</td></tr>
<tr><td>Assists</td><td>${fmt(apg)}</td><td>${esc(p.AST)}</td></tr>
${Number.isFinite(pra) ? `<tr><td>Points + rebounds + assists (PRA)</td><td>${fmt(pra)}</td><td>${esc(praTotal)}</td></tr>` : ""}
<tr><td>3-pointers made</td><td>${fmt(tpg)}</td><td>${esc(p.FG3M)}</td></tr>
<tr><td>Steals</td><td>${fmt(spg)}</td><td>${esc(p.STL)}</td></tr>
<tr><td>Blocks</td><td>${fmt(bpg)}</td><td>${esc(p.BLK)}</td></tr>
${Number.isFinite(p.FG3_PCT) ? `<tr><td>3-point %</td><td>${fmt(p.FG3_PCT * 100)}%</td><td>${esc(p.FG3M)}/${esc(p.FG3A)}</td></tr>` : ""}
</tbody></table></div>
<p class="small">PRA is the sum of points, rebounds and assists; the season figure uses the same games as the individual averages. <a href="/nba-props-guides-faq.html">Read the NBA stats FAQ</a>.</p>
<h2>Recent form: last 10 and last 5 games</h2>${updated ? `<p class="small">Stats refreshed <time datetime="${esc(updated.slice(0, 10))}">${esc(updated.slice(0, 10))}</time> (data snapshot, not last game date).</p>` : ""}${l10}${l5 || `<p class="small">Five-game minutes are shown when five verified appearances are available.</p>`}
<h2>How to use these numbers</h2>
<p>Season averages show a player's typical output; the last-10 and last-5 figures show whether recent games are running above or below that. Compare them with the thresholds you follow, and check minutes and role changes before drawing conclusions. Past results do not predict future games. Read our <a href="/nba-last-10-hit-rate-guide.html">last-10 hit-rate guide</a> and our guides to <a href="/nba-points-props-guide.html">points</a>, <a href="/nba-rebound-props-guide.html">rebounds</a> and <a href="/nba-assist-props-guide.html">assists</a>.</p>
<div class="card"><strong>Play the free Court Kingz ladder challenge</strong><p class="small">Climb ten levels using virtual play coins. Coins are play-only: they cannot be bought, sold or cashed out and have no real-world value.</p><a class="cta" href="/join">Join free</a><p class="small">Email only, no card required; <a href="/challenge-center">view the Challenge Center</a>.</p></div>
${more}
<p class="small">Source: official NBA.com ${esc(season)} regular-season statistics${updated ? `, refreshed ${esc(updated.slice(0, 10))}` : ""}. This page is general information, not betting advice.</p>`;
  return shell({
    title, description, canonicalPath: path, body, portrait,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage", "@id": SITE_ORIGIN + path + "#page", name: title, description, url: SITE_ORIGIN + path,
          ...(updated ? { dateModified: updated } : {}), inLanguage: "en",
          mainEntity: { "@id": SITE_ORIGIN + path + "#player" },
          ...(image ? { primaryImageOfPage: { "@id": image["@id"] } } : {}),
          breadcrumb: { "@id": SITE_ORIGIN + path + "#crumbs" },
          isPartOf: { "@type": "WebSite", name: "COURT KINGZ", url: SITE_ORIGIN },
        },
        {
          ...playerIdentity(p), jobTitle: "NBA basketball player",
          ...(image ? { image } : {}),
          ...(p.team && p.team !== "TOT" ? { memberOf: { "@type": "SportsTeam", name: p.team, sport: "Basketball" } } : {}),
        },
        { ...crumbs([["Home", "/"], ["NBA player stats", "/nba/players"], [p.name, path]]), "@id": SITE_ORIGIN + path + "#crumbs" },
      ],
    },
  });
}

export function renderIndexPage(players, stats) {
  const season = seasonLabel(stats);
  const updated = updatedIso(stats);
  const title = `NBA Player Stats ${season}: Points, Rebounds & Assists Per Game | COURT KINGZ`;
  const description = `Browse ${season} NBA player stats for ${players.length} rotation players: points, rebounds and assists per game from NBA.com, with season totals and recent form when available.`;
  const rows = players.map((p) => `<tr><td><a href="${esc(playerPath(p))}">${esc(p.name)}</a></td><td>${esc(p.team === "TOT" ? "-" : p.team)}</td><td>${fmt(perGame(p.PTS, p.GP))}</td><td>${fmt(perGame(p.REB, p.GP))}</td><td>${fmt(perGame(p.AST, p.GP))}</td></tr>`).join("");
  const body = `<nav class="small"><a href="/">Home</a> › NBA player stats</nav>
<h1>NBA player stats ${esc(season)}</h1>
<p>Per-game points, rebounds and assists for ${players.length} rotation players, taken from official NBA.com statistics${updated ? ` and refreshed ${esc(updated.slice(0, 10))}` : ""}. Open a player for season totals, points + rebounds + assists (PRA), last-10 form and minutes trends when available.</p>
<div class="card"><h2 style="margin-top:0">NBA individual stats and per-game averages</h2><table><caption class="small">Regular-season player averages; PPG = points, RPG = rebounds, APG = assists per game.</caption><thead><tr><th scope="col">Player</th><th scope="col">Team</th><th scope="col">PPG</th><th scope="col">RPG</th><th scope="col">APG</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>Learn how <a href="/nba-last-10-hit-rate-guide.html">last-10 hit rates</a> describe past game samples, or browse the <a href="/nba-rebound-props-guide.html">rebound statistics guide</a> and <a href="/nba-ladder-challenge-guide.html">NBA ladder challenge guide</a>.</p>
<p>Interested in the ten-level virtual-coin game? <a href="/join">Join free</a> (email only, no card), or <a href="/challenge-center">view the Challenge Center</a>. These public statistics remain available without registration.</p>
<p class="small">General information, not betting advice. Players need ${MIN_GAMES}+ games and ${MIN_MPG}+ minutes per game to be listed.</p>`;
  return shell({
    title, description, canonicalPath: "/nba/players", body,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [{
        "@type": "CollectionPage", name: title, description, url: SITE_ORIGIN + "/nba/players", inLanguage: "en",
        mainEntity: {
          "@type": "ItemList", numberOfItems: players.length,
          itemListElement: players.map((p, i) => ({
            "@type": "ListItem", position: i + 1, item: playerIdentity(p),
          })),
        },
      }, crumbs([["Home", "/"], ["NBA player stats", "/nba/players"]])],
    },
  });
}

// An isolated guest presentation of exactly the same five publicly listed fields.
// No member shell, private stat sources, account or dashboard script.
export function renderFreeStatsPage(players, stats) {
  // Use the same public eligibility and ordering, even if called with an unfiltered list.
  const listed = eligiblePlayers({ players });
  const season = seasonLabel(stats);
  const updated = updatedIso(stats);
  const rows = listed.map(p => `<tr><th scope="row">${esc(p.name)}</th><td>${esc(p.team === "TOT" ? "-" : p.team)}</td><td>${fmt(perGame(p.PTS,p.GP))}</td><td>${fmt(perGame(p.REB,p.GP))}</td><td>${fmt(perGame(p.AST,p.GP))}</td></tr>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Free NBA Stats | COURT KINGZ</title>
<meta name="description" content="Free NBA season per-game points, rebounds and assists.">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${SITE_ORIGIN}/nba/players">
<link rel="icon" href="/icons/favicon-32.png">
<link rel="stylesheet" href="/free-nba-stats.css">
</head><body><main class="free-stats">
<header class="free-stats__hero">
<img class="free-stats__brand" src="/brand/ck-logo.png" alt="COURT KINGZ" width="96" height="96">
<div><span class="free-stats__eyebrow">FREE NBA STATS</span><h1>KNOW THE GAME BETTER</h1><p>Season ${esc(season)} · Regular-season per-game averages</p></div>
</header>
${listed.length ? `<section class="free-stats__panel" aria-labelledby="free-stats-heading"><div class="free-stats__toolbar"><div><h2 id="free-stats-heading">Player stats</h2><p>Points · Rebounds · Assists</p></div><div class="free-stats__search" hidden data-free-search><label for="free-player-search"><img src="/art/graffiti/search-players.webp" alt="Search players"></label><input id="free-player-search" type="search" autocomplete="off" placeholder="Player name"></div></div>
<p class="free-stats__count" role="status" data-free-count>${listed.length} ${listed.length === 1 ? "player" : "players"}</p>
<table><caption class="free-stats__sr">Published NBA per-game season averages</caption><thead><tr><th scope="col">Player</th><th scope="col">Team</th><th scope="col"><abbr title="Points per game">PPG</abbr></th><th scope="col"><abbr title="Rebounds per game">RPG</abbr></th><th scope="col"><abbr title="Assists per game">APG</abbr></th></tr></thead><tbody data-free-rows>${rows}</tbody></table><p class="free-stats__empty" data-free-empty hidden>No matching players.</p></section>` : `<section class="free-stats__panel"><h2>Stats temporarily unavailable</h2><p>NBA statistics are updating. Please try again shortly.</p></section>`}
<footer>Source: official NBA.com regular-season statistics${updated ? `, refreshed ${esc(updated.slice(0,10))}` : ""}. General information only.</footer>
</main><script src="/free-nba-stats.js" defer></script></body></html>`;
}

// Only pages guests can read. /challenge-center and /leaderboard serve a noindex
// members-only page to guests (and to Google), so they stay out of the sitemap.
const STATIC_URLS = [
  ["/", "daily", "1.0"],
  ["/signup", "weekly", "0.8", [
    "/art/install/ck-logo-clean.webp?v=alpha1",
    "/art/install/approved-shot-charts-baseline.webp",
    "/art/install/approved-props-baseline.webp",
    "/art/install/approved-queen-results-baseline.webp",
    "/art/install/approved-my-progress-baseline.webp",
    "/art/install/approved-tv-mode-wide.webp",
  ]],
  ["/nba/players", "daily", "0.8"],
  ["/nba-props-guides-faq.html", "monthly", "0.7"],
  ["/what-is-an-nba-player-prop.html", "monthly", "0.5", ["/art/install/approved-props-baseline.webp"]],
  ["/nba-points-props-guide.html", "monthly", "0.5"],
  ["/nba-rebound-props-guide.html", "monthly", "0.5"],
  ["/nba-assist-props-guide.html", "monthly", "0.5"],
  ["/nba-steals-blocks-props-guide.html", "monthly", "0.5"],
  ["/nba-last-10-hit-rate-guide.html", "monthly", "0.5"],
  ["/nba-ladder-challenge-guide.html", "monthly", "0.5"],
];

export function renderSitemap(players, stats) {
  const lastmod = updatedIso(stats);
  const mod = lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : "";
  const url = (path, freq, pri, withMod, images = []) => {
    const tags = images.map((src) => `<image:image><image:loc>${SITE_ORIGIN}${esc(src)}</image:loc></image:image>`).join("");
    return `  <url><loc>${SITE_ORIGIN}${esc(path)}</loc>${withMod ? mod : ""}<changefreq>${freq}</changefreq><priority>${pri}</priority>${tags}</url>`;
  };
  const lines = [
    ...STATIC_URLS.map(([p, f, pr, images]) => url(p, f, pr, p === "/nba/players", images)),
    ...players.map((p) => {
      const portrait = publicPortrait(p);
      return url(playerPath(p), "daily", "0.6", true, portrait ? [portrait.path] : []);
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${lines.join("\n")}\n</urlset>\n`;
}
