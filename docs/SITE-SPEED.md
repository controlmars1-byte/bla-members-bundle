# Keeping the site fast

The pages open two to three times faster since 29 Dec 2026. These are the rules that keep it that way. `tests/site-speed.test.mjs` checks most of them.

**Every page goes through `site/site-speed.mjs` on its way out.** It gives each script, stylesheet and font an address with its fingerprint (`?h=...`), so phones keep the files for good and still get every update at once. Write addresses in pages and scripts the way you always did. Do not add `?h=` yourself.

**A new Tailwind class** in a page or a script: run the line below and commit `site/theme/tailwind.css`. The builder from cdn.tailwindcss.com is no longer sent to visitors. Write class names out in full, not in pieces.

    npx --yes tailwindcss@3.4.17 -c scripts/tailwind.config.cjs -i scripts/tailwind.in.css -o site/theme/tailwind.css

**A new or changed picture** goes out as it is. To give it a small copy for phones, run `python3 scripts/fast-images.py` and commit `site/_fast`. The originals are never changed. The 58 approved portraits always go out exactly as approved.

**No `:has()` on `html` or `body`** in the styles of the Props page. With one such rule a phone works out every style again after each tap. Mark the page from a script instead (`header-mode.js` does this for Top Prop Results).

**Player cards far down the list are not drawn until they come near the screen** (`site/gemini/props-early.js`, end of `site/court-kings/board.css`). Nothing may stick out of a card, or it is cut off.

**The Props page asks for its prices before its scripts have arrived** (`site/gemini/props-early.js`). If the address of the prop list changes, change it there too. If the page itself gets a new address, add it there as well: when it moved from `/props` to the homepage on 29 Dec, the first cards came two seconds later until that was done.

**An open page stays quiet while nothing changes.** Every bit of news from the server makes every open page look again, several times a minute. So:

- The prop list has a name made from what is in it (its ETag). The page asks with the name it has, and gets a few bytes when that is still the list (`site/court-kings/fresh-list.mjs`, `namedList` in `site/site-speed.mjs`). It used to be 200 KB and a frozen moment each time.
- Draw again only when an answer differs from what the page shows.
- Sign up with `CKLiveRefresh.register` once, not once now and once more when the page is ready.

**The server makes the prop list only when something in it may have changed** (`createLists` in `site/site-speed.mjs`), because nobody else gets an answer while it does. If something new goes into the list, call `lists.changed()` when it is saved.

**One heavy job holds up everybody, and every race.** The server does one thing at a time, and Render's free size gives it a seventh of a processor: a job that takes a computer a quarter of a second takes that server two. So a big job pauses between its parts (`await breathe()`), and nothing that needs the whole prop list runs once per member. The next tip-off was looked up that way for everybody on a ladder: two seconds of standstill every minute with 15 members. No timer on the server runs faster than it has to: the race clock looks 50 times a second only while a race is on or coming up.

**One file, one address.** A script is loaded and run once, however the others write its address. A picture that a stylesheet and a page both show belongs in `SHOWN_PLAIN` in `site/site-speed.mjs`.
