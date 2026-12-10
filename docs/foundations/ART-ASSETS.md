# Website foundation artwork handoff

The new screens are in `site/foundations/`. They are plain HTML, CSS and ES modules; the compiled members application is unchanged. Serve the existing repository with `node server.mjs` and open `/foundations/index.html` to review. This is a presentation foundation, not a new wallet, entitlement service or checkout.

## Replaceable artwork

`site/foundations/assets.js` is the website manifest. `null` means an asset has not been supplied or approved. The garage reads the ten `AVATAR_SLOTS` entries. Alien 51 is labelled a proposed character; the other nine names are undecided. These slots do not assign prices, unlock levels, game rewards or ownership.

For a reviewed 2D avatar image:

1. Put the PNG, JPEG or WebP in `site/foundations/art/`, using a versioned filename such as `alien-51-v1.webp`.
2. Set that slot's `image` to `./art/alien-51-v1.webp` and update `imageAlt`.
3. Verify the garage at phone and desktop sizes. Transparent or square artwork works well; the display contains the whole image.

`reviewedImageUrl()` accepts same-directory `./art/` image paths only, rejects parent traversal, and keeps pending images as CSS placeholders. Failed image loads retain the placeholder.

`LEGENDARY_ART_SLOTS` and `SITE_ART` reserve names for later integration. They do not yet drive the Trophy Room or homepage artwork: the Trophy Room deliberately shows ten locked CSS silhouettes, and the homepage uses CSS court geometry. Wiring these manifest sections is a later explicit change, after artwork and card metadata are approved. Filling a manifest field must never mint a card or create a winner.

## GLB heads use the existing game loader

The website preview does not render GLB models. The game already has a reviewed loader and contract documented in `site/game/graphics/HEAD_ASSETS.md`.

Its current slots are **bloop, rimble, pogo, zippa, munch, bonk, wobbles, sprocket**. The website's ten planned avatar slots are not automatically mapped to those eight game slots. `gameHeadSlot` and `glb` remain `null` until an explicit mapping is chosen. Do not rename the game's existing characters as part of an artwork swap.

The current game contract requires a static, self-contained binary glTF 2.0 head-only `.glb` with +Y up and the face toward +Z. Keep it at or below 2 MiB, six mesh primitives and 6,000 triangles, with embedded PNG/JPEG textures. No animation, rigs, cameras, lights, external files, compression or extensions. The documented loader keeps the procedural head when a model is missing or invalid.

Reviewed model files belong in `site/game/graphics/head-models/`; approved filenames are configured through `site/game/graphics/head-slots.js`. Follow that document and its tests before enabling any model. A PNG is a design reference, not a replacement 3D head.

## Creator Studio draft behaviour

The studio accepts an optional PNG/JPEG/WebP preview up to **5 MiB**. It checks type and size and decodes the image before showing it. Object URLs are revoked on replacement and when leaving the screen. Files are not uploaded, submitted, or stored in localStorage.

Only title, artist credit, design category, description and the rights checkbox are saved under `ck.foundation.creator-draft.v1`. The form explicitly says the draft stays on this device. Clearing a draft removes that entry. No creator payment, public gallery, community vote, Pinterest connection or submission endpoint is represented as active.

## Screen modules

- `index.html`: shared navigation, stylesheet links, accessible main region and preview status.
- `app.js`: hash routing, module cleanup, creator drafts and the display-only garage.
- `styles.css`: shared shell and foundation page styles.
- `challenges.js` / `challenges.css`: the recovered challenge specification layouts.
- `trophy-room.js` / `trophy-room.css`: museum, card placeholders, optional tour and ceremony preference.

The Trophy Room module saves only the local opt-in preference `ck.foundation.trophy.announcement-consent`. No award ceremony can play without a future verified entitlement. Its optional voice tour is a device speech voice, not a cloned or recorded Tiffany voice.

Before publishing, verify all five routes on phone and desktop, the challenge disclosures, keyboard dialog focus, draft save/restore/clear, valid and invalid image previews, and reduced motion. Backend-connected claims must be tested against actual data; these screens must never fabricate odds, stats, winners or balances.
