# Keeping the site fast

The pages open two to three times faster since 29 Dec 2026. These are the rules that keep it that way. `tests/site-speed.test.mjs` checks most of them.

**Every page goes through `site/site-speed.mjs` on its way out.** It gives each script, stylesheet and font an address with its fingerprint (`?h=...`), so phones keep the files for good and still get every update at once. Write addresses in pages and scripts the way you always did. Do not add `?h=` yourself.

**A new Tailwind class** in a page or a script: run the line below and commit `site/theme/tailwind.css`. The builder from cdn.tailwindcss.com is no longer sent to visitors. Write class names out in full, not in pieces.

    npx --yes tailwindcss@3.4.17 -c scripts/tailwind.config.cjs -i scripts/tailwind.in.css -o site/theme/tailwind.css

**A new or changed picture** goes out as it is. To give it a small copy for phones, run `python3 scripts/fast-images.py` and commit `site/_fast`. The originals are never changed. The 58 approved portraits always go out exactly as approved.

**No `:has()` on `html` or `body`** in the styles of the Props page. With one such rule a phone works out every style again after each tap. Mark the page from a script instead (`header-mode.js` does this for Top Prop Results).

**Player cards far down the list are not drawn until they come near the screen** (`site/gemini/props-early.js`, end of `site/court-kings/board.css`). Nothing may stick out of a card, or it is cut off.

**The Props page asks for its prices before its scripts have arrived** (`site/gemini/props-early.js`). If the address of the prop list changes, change it there too.
