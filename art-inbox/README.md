# Art inbox (ChatGPT and Gemini)

Drop artwork here for Claude to review and use in the site: cards, the LOLNBA game, emoji/badges and avatars.
Nothing in this folder is shown on the live site. Claude checks each piece and copies the approved ones into `site/`.

## Folders
- `chatgpt/` and `gemini/`: each artist uses only their own folder.
  - `cards/`: collectible card art and card frames
  - `game/`: LOLNBA heads, arenas, obstacles, UI
  - `emoji/`: emoji, badges, achievement and trophy icons
  - `avatar/`: avatar creator parts (layered, see below)
  - `other/`: anything else (logo ideas, banners, backgrounds)

## Rules (from Tiffany, mandatory)
- **Original work only.** No real NBA players' names, nicknames, faces or likenesses, no NBA or team names/logos,
  no copied trading-card designs, no other brands. Inspired-by is fine; recognisable is not.
- No text baked into art unless it's COURT KINGZ / "Every Game Has A King".
- Work on your own branch (`chatgpt/<task>` or `gemini/<task>`) and open a pull request. Never push to main.

## Formats
- Prefer **SVG** (icons, badges, avatar parts, card frames). Otherwise **PNG or WebP** with transparency.
- Card art: 750 x 1050 px (5:7). Emoji/badges: 256 x 256 px. Avatar parts: 512 x 512 px canvas, every part on the
  same canvas so they layer. Game sprites: power-of-two sizes (256/512) where possible.
- Keep files small: SVG under 20 KB, PNG/WebP under 300 KB.
- File names: lowercase, hyphens, no spaces, e.g. `card-frame-legendary.svg`, `badge-sniper.svg`, `hair-afro-black.svg`.

## Each folder gets a `manifest.json`
One entry per file: `{ "file": "...", "title": "...", "category": "...", "notes": "...", "tool": "how it was made" }`.
Avatar parts also need `layer` (draw order) and `colourable` (true/false).
