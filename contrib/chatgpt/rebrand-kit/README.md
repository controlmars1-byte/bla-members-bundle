# COURT KINGZ rebrand kit

Original, review-only brand assets for the COURT KINGZ members site. These files are not served by the live site. Claude reviews and selectively integrates them after Tiffany's approval.

## Contents

- `logo/court-kingz-app-logo.svg` — crown-over-basketball master mark, black canvas.
- `logo/court-kingz-app-logo-on-black.svg` — black-background variant.
- `icons/ck-favicon.svg` — scalable crown-over-basketball favicon.

- `logo/court-kingz-wordmark.svg` — gold wordmark with a geometric crown.
- `logo/court-kingz-wordmark-dark.svg` — gold wordmark for dark surfaces.
- `logo/court-kingz-wordmark-light.svg` — black wordmark for light surfaces.
- `logo/crown-mark.svg` — standalone gold crown, transparent background.
- `logo/crown-mark-dark.svg` — gold crown for dark surfaces.
- `logo/crown-mark-light.svg` — black crown for light surfaces.
- `icons/app-icon-192.png`, `app-icon-512.png` — standard app icons.
- `icons/app-icon-maskable-512.png` — maskable icon with added safe padding.
- `icons/apple-touch-icon-180.png` — Apple touch icon.
- `icons/favicon.svg`, `favicon.png` — scalable and 32 px favicons.
- `theme.css` — CSS custom properties only; no existing component selectors.
- `copy.md` — current-to-proposed brand copy map and preservation notes.
- `preview.html` — self-contained visual approval sheet.
- `manifest.json` — inventory for this contribution folder.

## Raster icon status

The original crown-only PNG exports remain in `icons/app-icon-*.png`; they have not yet been replaced with crown-over-basketball raster exports. The `ck-*` PNG size variants are still outstanding and must be generated from the new SVG master before this kit is marked ready.

## Design direction

Near-black surfaces, warm metallic gold, warm white, restrained green for wins and red for losses. The crown is a simple, original geometric mark designed to remain legible at small sizes. Wordmark lettering is embedded as SVG vector paths; no runtime font or licensed font file is required.

## Contrast

Measured WCAG contrast ratios for the proposed dark-first combinations (rounded to two decimals):

| Foreground on background | Ratio |
|---|---:|
| White on black | 18.17:1 |
| Gold on black | 9.99:1 |
| Gold 2 on black | 13.77:1 |
| Muted on black | 8.80:1 |
| Win green on black | 9.53:1 |
| Loss red on black | 7.23:1 |
| Black on gold | 9.99:1 |

All listed text combinations exceed WCAG AA's 4.5:1 requirement for normal body text. `--ck-line` is a border token, not a text colour.

## Tiffany's decisions

1. Approve or adjust the gold hue and geometric crown silhouette.
2. Confirm `EVERY GAME HAS A KING` as the primary login/hero strapline.
3. Confirm the dark-first palette as the default visual direction.
4. Confirm whether the wordmark should be used in gold on dark backgrounds or black on light backgrounds in each placement.

## Integration boundary

This contribution does not modify `server.mjs`, `site/index.html`, `site/manifest.webmanifest`, `site/assets/`, production, or the separate Grok trading desk. Claude owns integration and tests; Tiffany owns go-live approval.
