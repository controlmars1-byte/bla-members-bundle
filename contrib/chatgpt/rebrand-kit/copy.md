# COURT KINGZ brand copy map

Apply these replacements in the app shell and compiled app only during Claude's integration. Do not edit those files in this art-only contribution.

| Location | From (current) | To |
|---|---|---|
| Primary brand / app name | `Black Label Ai` | `COURT KINGZ` |
| Hero strapline | `DAILY NBA PROPS` | `EVERY GAME HAS A KING` |
| HTML page title | `Black Label Ai · Daily NBA props` | `COURT KINGZ · Every Game Has A King` |
| `application-name` | `Black Label Ai` | `COURT KINGZ` |
| Web app manifest `name` | `Black Label Ai` | `COURT KINGZ` |
| Web app manifest `short_name` | `Black Label Ai` | `COURT KINGZ` |
| HTML meta description | `Black Label Ai: daily NBA props, live progress, and your own bankroll and P&L tracker. The site never places bets.` | `COURT KINGZ: Every Game Has A King. Explore NBA props, live progress, and bankroll and P&L tracking. The site never places bets.` |
| Manifest description | `Black Label Ai: daily NBA props, live tracking and P&L. The app never places bets.` | `COURT KINGZ: Every Game Has A King. NBA props, live tracking and P&L. The app never places bets.` |
| Open Graph title | `Black Label Ai` | `COURT KINGZ` |
| Apple web app title | `Black Label Ai` | `COURT KINGZ` |
| Login screen brand line | Existing `Black Label Ai` brand line (locate in app UI) | `COURT KINGZ` |
| Login screen supporting line | Existing login tagline / brand strapline (locate in app UI) | `EVERY GAME HAS A KING` |

## Preserve exactly

Do not rename or rewrite these feature names:
- `Ai Watching`
- `Today's props`
- `Middling Hub`
- `Ladder Challenge`
- `Tiffany_AI`

Do not change betting maths, odds, stats, research logic, data feeds, selection rules, balances, permissions, or any copy relating to the separate Grok trading desk. Preserve the existing no-bets-placed disclaimer in the descriptions.

## Integration notes

- The exact login strings live in the compiled React app, not in `site/index.html`; Claude should locate the current visible login copy before applying the two login replacements.
- Update icon paths only as part of a separately reviewed integration. The filenames in this kit are contribution assets, not a request to alter the manifest or live `site/` files.
