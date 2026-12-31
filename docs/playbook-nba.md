# Playbook Today NBA feeds

Read-only public NBA data for the Playbook Today Webflow site.

- Staging: `https://playbook-today.webflow.io`
- Production: `https://playbooktoday.app`

These feeds cover **player stats, player cards/portraits, and props/lines**. Court Kingz results and the Queen Alt scorecard are single-leg records and are **not** Playbook Today results.

Base URL: `https://court-kingz.com`

## CORS

Browser reads are allowed only from:

- `https://playbook-today.webflow.io`
- `https://playbooktoday.app`
- `https://www.playbooktoday.app`

The API echoes that request `Origin` in `Access-Control-Allow-Origin`, sets `Vary: Origin`, and does **not** send `Access-Control-Allow-Credentials`. Other origins still receive the JSON, without CORS headers. Only `GET` / `HEAD` / `OPTIONS` are supported. Cookies are ignored; every answer is the guest-safe public projection.

## Endpoints

### `GET /api/playbook/nba`

Index of the public NBA feeds.

```json
{
  "ok": true,
  "guest": true,
  "sport": "nba",
  "endpoints": {
    "players": "/api/playbook/nba/players",
    "player": "/api/playbook/nba/players?id={nbaPlayerId}",
    "props": "/api/playbook/nba/props",
    "portraits": "/api/playbook/nba/portraits?id={espnPlayerId}"
  }
}
```

### `GET /api/playbook/nba/players`

Season totals from the same NBA.com Traditional snapshot as `GET /api/court-kings/player-stats`, projected to public card fields.

Query: `id` optional NBA person id.

Player fields: `nbaPlayerId`, `espnPlayerId`, `name`, `team`, `traded`, `gp`, `min`, `pts`, `reb`, `ast`, `fg3m`, `fg3a`, `fg3Pct`, `stl`, `blk`, `ppg`, `rpg`, `apg`, `last5Mpg`, `last5Games`, `last5Complete`, `last10Ra`, `last10Games`, `portraitPath`, `headshotPath`, `nbaHeadshotUrl`.

`ppg` / `rpg` / `apg` are season totals divided by games played. Missing upstream numbers stay `null`. Nothing is invented.

### `GET /api/playbook/nba/props`

Public NBA props and lines from the same guest slate as `GET /api/court-kings/slate`. Private research cards, AI Watching, Tiffany cards, and member lists are excluded. Queen Alt lines appear only when the public slate already includes them.

Prop fields: `id`, `player`, `team`, `opp`, `game`, `gameKey`, `espnGameId`, `espnPlayerId`, `market`, `marketLabel`, `side`, `line`, `decimalOdds`, `americanOdds`, `bookmaker`, `tipISO`, `position`, `logs`, portrait paths. `queenAltLine` is included only when that public quote is already on the guest slate.

### `GET /api/playbook/nba/portraits?id={espnPlayerId}`

ESPN NBA headshot bytes for a numeric ESPN player id. Same source as `GET /api/court-kings/headshot`. Local Court Kingz portraits remain at `portraitPath` on the player/prop rows (`/court-kings/heads/...`).

## Webflow embed

```html
<div data-playbook-nba="players" data-limit="24"></div>
<div data-playbook-nba="props" data-team="LAL"></div>
<script src="https://court-kingz.com/embeds/playbook-nba.js" defer></script>
```

Optional attributes:

- `data-api` on the script tag to point at another Court Kingz host
- `data-limit` to cap cards
- `data-team` to keep one club

The script uses `credentials: 'omit'` and renders only the public JSON. It does not load Court Kingz results.
