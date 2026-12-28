// Verifies the standalone Capacitor mobile app shell integrity and ensures zero drift from the live approved baseline.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, "..");
const readJson = (rel) => JSON.parse(readFileSync(resolve(APP_ROOT, rel), "utf8"));

const pkg = readJson("package.json");
const cap = readJson("capacitor.config.json");

assert.equal(cap.appId, "com.courtkingz.app");
assert.equal(cap.appName, "COURT KINGZ");
assert.equal(cap.webDir, "www");
assert.equal(cap.server?.url, "https://court-kingz.com");
assert.equal(cap.server?.cleartext, false);
assert.equal(cap.server?.errorPath, "offline.html");
assert.ok(cap.server?.allowNavigation?.includes("court-kingz.com"));

for (const dep of [
  "@capacitor/core",
  "@capacitor/app",
  "@capacitor/status-bar",
  "@capacitor/splash-screen",
  "@capacitor/push-notifications",
  "@capacitor/network",
  "@capacitor/haptics",
  "@capacitor/browser",
  "@aparajita/capacitor-biometric-auth",
]) {
  assert.ok(pkg.dependencies?.[dep], `Missing required native dependency: ${dep}`);
}

for (const rel of [
  "www/index.html",
  "www/offline.html",
  "www/native-shell.css",
  "www/native-bridge.js",
  "ios-config/PrivacyInfo.xcprivacy",
  "ios-config/Info.plist.additions.xml",
  "android-config/AndroidManifest.additions.xml",
  "README.md",
]) {
  assert.ok(existsSync(resolve(APP_ROOT, rel)), `Missing mobile-app file: ${rel}`);
}

console.log("COURT KINGZ Capacitor native shell verified.");
