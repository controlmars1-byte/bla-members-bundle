// Syncs approved COURT KINGZ brand icons from ../site/ into mobile-app/resources/ and mobile-app/www/assets/
// so @capacitor/assets generate builds iOS AppIcon.appiconset & Android mipmap icons from a single source of truth.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, "..");
const SITE_ROOT = resolve(APP_ROOT, "../site");

const PAIRS = [
  ["icons/icon-512.png", "resources/icon-only.png"],
  ["icons/icon-512-maskable.png", "resources/icon-foreground.png"],
  ["icons/icon-512.png", "resources/icon.png"],
  ["brand/ck-logo.png", "resources/splash.png"],
  ["brand/ck-logo.png", "resources/splash-dark.png"],
  ["icons/icon-192.png", "www/assets/icon-192.png"],
  ["brand/ck-logo.png", "www/assets/ck-logo.png"],
];

for (const [srcRel, dstRel] of PAIRS) {
  const src = resolve(SITE_ROOT, srcRel);
  if (!existsSync(src)) {
    throw new Error(`Missing approved COURT KINGZ source asset: ${src}`);
  }
  const dst = resolve(APP_ROOT, dstRel);
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
}

console.log(`Synced ${PAIRS.length} approved COURT KINGZ brand assets into mobile-app/resources and mobile-app/www/assets.`);
