# Bot page preview (not live)

Outside `site/`, so no public address serves it. Read-only: it can only make GET requests.

- Tiffany: `GET /api/ladder/official`
- Member (signed in only): `GET /api/ladder/personal?mode=member-game`, `GET /api/props/picks` (`auto: true` picks count; hand-marked ones do not)

Gaps to close before release:
1. Member Ladder keeps only the latest pick, so there is no fair Ladder history to compare.
2. Tiffany has no published Pro Bettor results feed.
3. No Coins profit or loss figure is published for either side.
4. Pro picks expose the day they were placed, not the game day, so a slate filter can be a day out.
