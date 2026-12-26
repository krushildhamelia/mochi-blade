# Mochi Blade — Infinite Sky Isles

A cute, touch-friendly 3D infinite-stage action platformer built with **Three.js**, **Vite**, and **Capacitor Android**.

## Play Online (iPad, Phone & Desktop)

**Live GitHub Pages:** https://krushildhamelia.github.io/mochi-blade/

- **Touch Controls (iPad / Android):** Drag the left thumbstick to move, tap **JUMP** (double-jump!), **SLASH** (Cloudblade combo), and **DASH**.
- **Desktop Controls:** `WASD` / Arrows to move, `Space` to jump, `J` / `Z` / Click to slash, `Shift` / `K` to dash, `Q` / `E` to rotate camera, `Esc` / `P` to pause.

## Features

- **Cute 3D Hero (Mochi):** Blinking glossy eyes, rosy cheeks, swaying ears, leaf sprout, trailing coral scarf, squash-and-stretch animations, contact shadow ring, and glowing Cloudblade sword.
- **Non-Penetrating Physics:** Fixed-timestep sub-stepped axis-separated AABB collision resolution (`Y -> X -> Z`), moving platform carrying, ledge step-up, and MTV depenetration.
- **Infinite Procedural Stages:** Deterministic seeded stages rotating across 5 biomes (*Sunlit Meadow*, *Amber Grove*, *Mint Frost Peaks*, *Sakura Lanterns*, *Starlight Ruins*) with math-bounded jump reachability.
- **Interactive Environment:** Breakable crates, bouncy mushroom pads, golden pressure switches + secret treasure bridges, spinning bumper logs, and telegraphed pop-up spike tiles.
- **Enemies & Mini-Bosses:** Grump Blobs, Spiky Beetles, Sky Imps (shoot dodgeable seeds at Stage 3+), and crowned **King Grump** mini-bosses every 3rd stage.
- **Power-Ups & Level-Up System:** Collect *Solar Blade*, *Star Shield*, *Turbo Berry*, and *Coin Magnet* orbs; gain XP to choose 1 of 3 upgrade blessings on each level up.
- **Zero-Asset Web Audio SFX:** All sound effects synthesized procedurally with the Web Audio API.

## GitHub Actions Workflows

1. **Deploy to GitHub Pages** (`.github/workflows/pages.yml`)
   - Runs automatically on every push to `main` (and manually via `workflow_dispatch`).
   - Builds the single-file bundle (`dist/index.html`) and deploys to GitHub Pages.

2. **Build & Release Android APK** (`.github/workflows/build-apk.yml`)
   - Trigger manually from the **Actions** tab → **Build & Release Android APK** → **Run workflow**.
   - Builds the Capacitor Android project (`android/`) into an installable APK, uploads it as a workflow artifact, and attaches it to a GitHub Release.
   - Works out-of-the-box using the debug APK variant. To build a signed release APK, add these repository secrets under *Settings → Secrets and variables → Actions*:
     - `ANDROID_KEYSTORE_BASE64`
     - `ANDROID_KEYSTORE_PASSWORD`
     - `ANDROID_KEY_ALIAS`
     - `ANDROID_KEY_PASSWORD`

3. **Bump Version & Release** (`.github/workflows/bump-and-release.yml`)
   - Trigger manually from the **Actions** tab → **Bump Version & Release** → **Run workflow**.
   - Choose `patch`, `minor`, or `major`, optionally add extra release notes, and toggle automatic APK attachment.
   - Automatically bumps `package.json`, increments `versionCode` and updates `versionName` in `android/app/build.gradle`, commits & pushes tag `vX.Y.Z`, creates the GitHub Release, and chains into `build-apk.yml` to attach the APK.

- **3D Stage Selector Carousel:** Interactive floating miniature biome islands with earned 1–3 star gems, Boss crowns (`♛`), locked previews, swipe controls, and fair starter level scaling when jumping ahead.
- **Mochi Shop, Remove Ads & All-Ages Compliance:** Spend earned Star Coins on consumable power-ups (usable mid-run from your HUD pouch), plus feature-flagged AdMob / AdSense H5 ad hooks (`adsEnabled: false` by default), Play Billing stubs (`remove_ads`), a Neutral Age Screen, and a Parental Gate.

## Documentation

- **[RELEASING.md](./RELEASING.md)** — Commit, push, version bumping, APK builds, Android release signing, and Play Store checklist.
- **[COMPLIANCE_AND_MONETIZATION.md](./COMPLIANCE_AND_MONETIZATION.md)** — AdMob vs AdSense H5, flipping feature flags after approval, child-safe ad filtering (COPPA, GDPR-K, PIPEDA, Play Families), and Remove Ads setup.

## Commit, Push & Release (Quick Reference)

Full step-by-step instructions, Android release signing setup, Play Store checklist, and troubleshooting are in **[RELEASING.md](./RELEASING.md)**.

```bash
# Everyday update (auto-deploys to GitHub Pages on push to main)
npm run build
git add .
git commit -m "feat: describe your change"
git push origin main

# Sync web changes into the local Capacitor Android project
npx cap sync android
```

### Trigger Releases from CLI (or GitHub Actions tab)

```bash
# Build & attach an Android APK for the current version
gh workflow run build-apk.yml -R krushildhamelia/mochi-blade --ref main -f create_release=true -f release_type=debug

# Bump version (patch | minor | major), sync Android versionCode/versionName, tag, release & attach APK
gh workflow run bump-and-release.yml -R krushildhamelia/mochi-blade --ref main -f bump=patch -f build_apk=true
```

## Local Development

```bash
npm install
npm run dev      # Start dev server
npm run build    # Build single-file bundle -> dist/index.html
npx cap sync android
```
