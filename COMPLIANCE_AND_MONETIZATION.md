# Ads, In-App Store & Child-Safety Compliance Guide

> **Disclaimer:** This guide provides technical implementation guidance for developers, not formal legal advice. Always verify your final privacy policy, age rating, and ad console settings against current **Google Play**, **AdMob/AdSense**, and local laws (COPPA, GDPR-K, PIPEDA, etc.) before publishing commercially.

---

## 1. Important: AdSense vs. AdMob (Web vs. Android APK)

- **Web / GitHub Pages (`https://krushildhamelia.github.io/mochi-blade/`)** → Google uses **AdSense / H5 Games Ads** (`window.adBreak`).
- **Android APK / Google Play Store (`com.krushildhamelia.mochiblade`)** → Google **does not permit standard AdSense inside native/Capacitor apps**. You must use **Google AdMob** (via `@capacitor-community/admob`), which is **Google Play Families Self-Certified**.

Both are wired behind a single safe adapter in [`src/game/monetization.js`](./src/game/monetization.js) and controlled from [`src/game/config.js`](./src/game/config.js).

---

## 2. Turning Ads ON via Feature Flag (After Approval)

By default, **`adsEnabled: false`** and **`adProvider: 'none'`**. While `false`, **zero external ad scripts are loaded**, ad buttons stay clearly disabled, and post-stage interstitial hooks are complete no-ops.

### Once Google approves your account

Edit [`src/game/config.js`](./src/game/config.js):

#### For Android App (AdMob — Recommended for Play Store)
1. Install the plugin and sync:
   ```bash
   npm install @capacitor-community/admob
   npx cap sync android
   ```
2. Add your AdMob **App ID** (`com.google.android.gms.ads.APPLICATION_ID`) inside `android/app/src/main/AndroidManifest.xml` `<application>` tag.
3. Update `src/game/config.js`:
   ```js
   adsEnabled: true,
   adProvider: 'admob',
   adsTestMode: true,          // Keep true during QA! Set false ONLY for production release.
   forceChildSafeAds: true,    // Locks ALL requests to G-rated, non-personalized ads
   admob: {
     androidAppId: 'ca-app-pub-XXXX~YYYY',
     interstitialUnitId: 'ca-app-pub-XXXX/ZZZZ',
     rewardedUnitId: 'ca-app-pub-XXXX/WWWW',
   },
   ```
4. **Never click your own live ads** (Google will ban accounts for invalid traffic). Use `adsTestMode: true` and Google's official test device IDs during testing.

#### For Web / GitHub Pages (AdSense H5 Games Ads)
1. Add your approved AdSense H5 Games Ads `<script>` tag to `index.html` (only once approved!).
2. Update `src/game/config.js`:
   ```js
   adsEnabled: true,
   adProvider: 'adsense_h5',
   adsTestMode: true,
   forceChildSafeAds: true,
   adsenseClientId: 'ca-pub-XXXX',
   ```

---

## 3. How to Prevent Wrong Ads from Showing to Children

Because **Mochi Blade** looks cute and appeals to all ages / children, regulators (**COPPA** in the US, **GDPR-K** in the EU/UK, **PIPEDA** in Canada, and **Google Play Families Policy**) treat it as **child-directed or mixed-audience**. You must implement **all four layers** below:

### Layer 1 — Neutral Age Screen (Built In)
- Implemented in [`src/game/compliance.js`](./src/game/compliance.js) and `#age-modal`.
- Asks age group neutrally (`Under 13`, `13 – 17`, `18 or Older`) with **equal-sized buttons and no nudging**.
- **Fails safe:** If no age is saved yet, `getAdComplianceParams()` defaults strictly to `'under13'` (most protective mode).
- Stored **locally on device only** (`mochi_age_bracket`) — never transmits a child's birthdate to any server.

### Layer 2 — Code-Level Ad Request Flags (Built In)
Every ad request reads [`getAdComplianceParams()`](./src/game/compliance.js):

| Setting | Under 13 (`COPPA`) | 13–17 (`GDPR-K / PIPEDA`) | 18+ (`forceChildSafeAds: true`) |
| :--- | :--- | :--- | :--- |
| `tagForChildDirectedTreatment` (TFCD) | `true` | `true` if forced | `true` if forced |
| `tagForUnderAgeOfConsent` (TFUA) | `true` | `true` | `true` if forced |
| `maxAdContentRating` | **`'G'`** | **`'G'`** | **`'G'`** *(or `'PG'` if unforced)* |
| `nonPersonalizedAdsOnly` (`npa`) | **`true`** | **`true`** | **`true`** if forced |

### Layer 3 — AdMob / AdSense Console Blocking (CRITICAL — Do This Manually!)
Code flags alone are not enough — you must ALSO lock content filters in your **Google AdMob Console** (*Blocking controls → Sensitive categories & Ad content rating*):
1. Set **Maximum ad content rating** to **`G` (General Audiences)**.
2. **Block sensitive categories:** Gambling & betting, Dating, Alcohol, Tobacco/Vaping, Weapons, Horror/Graphic violence, Politics, Weight loss/Cosmetic procedures, Mature games, Financial lending/Crypto.
3. Under **AdMob → App settings → Designed for Families**, opt into Families-compliant ad serving so **only Play-certified child-safe SDKs** and non-behavioral creatives run.
4. Keep `interstitialCooldownSec >= 120` and `interstitialMinStage >= 2` so ads never spam young players.

### Layer 4 — Ad UX Rules (Play Families Policy)
- **Never** place ads during active jumping/running/combat.
- **Never** mimic game UI buttons (ads must be clearly distinguishable).
- **Never** show unskippable back-to-back ads or block the close button.
- Rewarded ads are **strictly opt-in** (tapped deliberately by the player for `+50 Star Coins`).

---

## 4. In-Game Shop, Remove Ads & Parental Gate

### Already Built In
- **Star Coin Shop** ([`src/game/monetization.js`](./src/game/monetization.js)): Players earn Star Coins freely during stages and buy consumable power-ups (*Solar Blade*, *Star Shield*, *Turbo Berry*, *Coin Magnet*, *Heart Potion*), usable mid-run from the HUD quick-use pouch.
- **Remove Ads & Store Packs** (behind `FEATURE_FLAGS.billingEnabled`):
  - `mochi_blade_remove_ads` (non-consumable — permanently sets `adsRemoved = true`)
  - `mochi_blade_starter_pack` (consumable)
  - `mochi_blade_coins_500` (consumable)
- **Parental Gate** (`#parental-gate-modal`): Randomized arithmetic check required before **any** real-money purchase, Remove Ads tap, or Restore Purchases tap.
- **No dark patterns:** No loot boxes/gacha odds, no countdown FOMO timers, no deceptive free-to-paid buttons.

### Enabling Google Play Billing Later
1. Create matching In-App Products in **Google Play Console → Monetize → Products → In-app products** using the exact SKUs in `FEATURE_FLAGS.skus`.
2. Install a Play Billing Capacitor plugin (e.g., `cordova-plugin-purchase` or `@capgo/native-purchases`).
3. Replace the sandbox block inside `store.purchasePack()` and `store.restorePurchases()` in [`src/game/monetization.js`](./src/game/monetization.js) with real Play Billing purchase & acknowledgment calls (verify receipts server-side for high-value production apps!).
4. Keep the **Restore Purchases** button visible (required by both Play Store and Apple App Store!).
5. Set `billingEnabled: true` in `src/game/config.js`.

---

## 5. Privacy Policy & Play Store Checklist

Before submitting to **Google Play Console**:

- [ ] Host a plain-language **Privacy Policy** page matching `FEATURE_FLAGS.privacyPolicyUrl` explaining:
  - What local data stays on device (progress, coins, inventory, age group).
  - What third-party SDKs are included (e.g., Google AdMob, Google Play Billing — **only list SDKs actually enabled!**).
  - How parents can contact you and request data deletion.
- [ ] Complete **Google Play Console → App content**:
  - **Target audience & content** (e.g., ages 6–8, 9–12, 13+ — if under 13 is selected, you must comply with the **Families Policy**!).
  - **Data safety form** (declare AdMob device/ad identifiers if AdMob is enabled; declare zero personal data collected by your own backend if serverless).
  - **Ads declaration** (`Yes, my app contains ads` once `adsEnabled: true`).
  - **In-app purchases declaration** (`Yes` once `billingEnabled: true`).
- [ ] **Canada / PIPEDA & Quebec Law 25 note:** Collect the minimum data necessary (our local-only design avoids server-side personal data collection for minors completely!), provide a clear Privacy notice, and disable behavioral ad tracking for minors.
- [ ] Remember to verify `webContentsDebuggingEnabled: false` in `capacitor.config.json` and sign production releases with your upload keystore (see [`RELEASING.md`](./RELEASING.md)).
