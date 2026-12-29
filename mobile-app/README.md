# COURT KINGZ — Native Mobile App Shell (Capacitor iOS & Android)

This directory contains the standalone **Capacitor 6** native iOS and Android wrapper for **COURT KINGZ** (`com.courtkingz.app`).

## Hard Architectural Guarantee

- **Zero changes to the live website layout:** `capacitor.config.json` points `server.url` directly at `https://court-kingz.com`.
- **100% Approved Layout Baseline:** Every screen in the mobile app (Props Dashboard, 3D spinning basketballs, 3D Straight Shot arena, interactive 3D wind compass, 10-Level Ladder Challenge, Leaderboard, Bot, and Profile Card) renders the exact approved `court-kingz.com` frontend untouched.
- **Instant Live Web Installer:** Members and visitors can also install COURT KINGZ directly from `https://court-kingz.com/install` on iPhone, iPad, Android, and Desktop with zero App Store wait.

## Native Capabilities Included

1. **Dark-Emerald Native Chrome (`@capacitor/status-bar` & `@capacitor/splash-screen`)** — Edge-to-edge `#040B09` court launch without browser address bars.
2. **Offline Resilience (`www/offline.html` + `@capacitor/network`)** — Satisfies Apple App Store Guideline 4.2 by displaying a branded COURT KINGZ offline screen when network drops and auto-reconnecting as soon as signal returns.
3. **Native Push Notifications (`@capacitor/push-notifications`)** — APNs (iOS) & FCM (Android) registration bridge via `window.CKNativeShell.enablePushNotifications(...)` for AI Watching and copied-bet alerts.
4. **Biometric Unlock (`@aparajita/capacitor-biometric-auth`)** — Face ID, Touch ID, and Android BiometricPrompt helper via `window.CKNativeShell.authenticateBiometric()`.
5. **Tactile Haptics & Hardware Back Navigation (`@capacitor/haptics` & `@capacitor/app`)** — Native impact feedback, Android hardware Back navigation, Universal Links (`https://court-kingz.com/...` & `courtkingz://`), and safe external browser sheets (`@capacitor/browser`).

## Quick Start (iOS & Android Store Builds)

```bash
cd mobile-app
npm install

# 1. Sync approved COURT KINGZ icons & verify shell config
npm run sync:assets
npm run verify

# 2. Generate native iOS & Android projects
npm run cap:add:ios
npm run cap:add:android

# 3. Generate all iOS AppIcon.appiconset & Android adaptive mipmap sizes
npm run assets:generate
npm run cap:sync
```

### iOS (Xcode / TestFlight / App Store)

1. Copy `ios-config/PrivacyInfo.xcprivacy` into `ios/App/App/PrivacyInfo.xcprivacy` and merge the keys from `ios-config/Info.plist.additions.xml` into `ios/App/App/Info.plist`.
2. Run `npm run cap:open:ios`, select your Apple Developer Team under **Signing & Capabilities**, add **Push Notifications** and **Associated Domains** (`applinks:court-kingz.com`), and choose **Product → Archive** to upload to TestFlight.

### Android (Android Studio / Google Play)

1. Merge the permissions and App Link `<intent-filter>` entries from `android-config/AndroidManifest.additions.xml` into `android/app/src/main/AndroidManifest.xml`.
2. Run `npm run cap:open:android` and select **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)** for Google Play Console upload.

> **App Store Compliance Note:** Keep the native store binary configured as a **companion app for existing COURT KINGZ accounts** (signing in via `/sign-in` without external payment checkout links inside the native binary), or pair external membership tiers with Apple/Google In-App Purchases if offering in-app plan upgrades.
