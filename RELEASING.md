# Commit, Push & Release Guide — Mochi Blade

This guide covers everyday git commits, pushing updates to the live iPad/web game, triggering Android APK builds, bumping versions, and preparing for a Google Play Store production release.

---

## 1. Everyday Commit & Push (Auto-Deploys Web / iPad)

Every push to `main` automatically runs **Deploy to GitHub Pages** (`.github/workflows/pages.yml`) and updates:
<https://krushildhamelia.github.io/mochi-blade/>

### Direct push to `main` (quick solo updates)

```bash
# 1. Check what changed
git status
git diff

# 2. Build & verify locally before pushing
npm run build

# 3. Stage, commit, and push
git add .
git commit -m "feat: describe your change"
git push origin main
```

### Feature branch + Pull Request (safer once you add branch protection)

```bash
git checkout -b feat/my-feature
npm run build
git add .
git commit -m "feat: add new power-up"
git push -u origin feat/my-feature

# Open a PR via GitHub CLI
gh pr create --base main --head feat/my-feature --title "feat: add new power-up" --body "Summary of changes"
```

### Recommended commit prefixes

| Prefix | When to use | Suggested version bump |
| :--- | :--- | :--- |
| `fix:` | Bug fix (physics, UI, camera, audio) | `patch` (`1.0.0` → `1.0.1`) |
| `feat:` | New feature, enemy, biome, power-up | `minor` (`1.0.0` → `1.1.0`) |
| `perf:` | Performance / frame-rate improvements | `patch` |
| `docs:` | README or documentation updates | none needed |
| `chore:` | Dependencies, CI, build scripts | none / `patch` |
| `feat!:` | Breaking save format / major overhaul | `major` (`1.0.0` → `2.0.0`) |

> **Tip:** Never commit `node_modules/`, `dist/`, `android/.gradle/`, `android/app/build/`, or `*.keystore` / `*.jks` files — these are already listed in `.gitignore`.

---

## 2. Syncing Web Changes to Android Locally

When you change web code (`src/`, `index.html`) or `package.json`, run these before opening Android Studio locally:

```bash
npm run build
npx cap sync android
```

*(You do **not** need to commit `dist/` — GitHub Actions rebuilds `dist/` automatically before compiling the APK.)*

---

## 3. Manual Android APK Build (On Demand)

Workflow: **`.github/workflows/build-apk.yml`**

### Option A — GitHub Web UI (2 clicks)
1. Open **Actions** → **Build & Release Android APK**.
2. Click **Run workflow**.
3. Choose:
   - `create_release`: `true` to attach the APK to a GitHub Release (or `false` for artifact only).
   - `tag_name`: leave blank to use `v<version from package.json>`.
   - `release_type`: `debug` (installable immediately without keystore secrets) or `release` (requires signing secrets below).
4. Once complete, download the APK from the **Releases** page or the run's **Artifacts** section.

### Option B — GitHub CLI
```bash
gh workflow run build-apk.yml \
  -R krushildhamelia/mochi-blade \
  --ref main \
  -f create_release=true \
  -f release_type=debug
```

To watch the run:
```bash
gh run list -R krushildhamelia/mochi-blade --workflow build-apk.yml --limit 3
gh run watch <run-id> -R krushildhamelia/mochi-blade
```

---

## 4. Bump Version & Create a Release

Workflow: **`.github/workflows/bump-and-release.yml`**

This workflow keeps `package.json`, `package-lock.json`, and `android/app/build.gradle` (`versionCode` + `versionName`) in sync automatically.

### Option A — GitHub Web UI
1. Open **Actions** → **Bump Version & Release**.
2. Click **Run workflow**.
3. Choose:
   - `bump`: `patch`, `minor`, or `major`.
   - `build_apk`: `true` (automatically chains into `build-apk.yml` and attaches the APK).
   - `release_type`: `debug` (default) or `release` (once signing secrets are added).
   - `release_notes`: optional notes shown on the GitHub Release page.

### What it does automatically
1. Runs `npm version <bump> --no-git-tag-version`.
2. Increments `versionCode` by `+1` and updates `versionName` in `android/app/build.gradle`.
3. Commits `package.json`, `package-lock.json`, and `android/app/build.gradle` with `chore(release): vX.Y.Z`.
4. Creates and pushes tag `vX.Y.Z` to `main`.
5. Creates the GitHub Release with auto-generated notes (+ your custom notes).
6. If `build_apk` is `true`, calls `build-apk.yml` to build and attach `mochi-blade-vX.Y.Z*.apk` directly to that release.

### Option B — GitHub CLI
```bash
gh workflow run bump-and-release.yml \
  -R krushildhamelia/mochi-blade \
  --ref main \
  -f bump=patch \
  -f build_apk=true \
  -f release_type=debug \
  -f release_notes="Gameplay & touch control polish"
```

---

## 5. Setting Up Android Release Signing (Required for Production APK / Play Store)

Out of the box, `build-apk.yml` builds an installable **debug-signed APK** so you can sideload and test immediately. Before shipping publicly:

### Step 1 — Generate an upload keystore locally
```bash
keytool -genkeypair -v \
  -keystore mochi-release.keystore \
  -alias mochi-blade \
  -keyalg RSA -keysize 2048 -validity 10000
```
**Back up `mochi-release.keystore` and its passwords safely** — losing it prevents publishing updates to the same Play Store app.

### Step 2 — Base64-encode the keystore
```bash
# macOS / Linux
base64 -w 0 mochi-release.keystore > keystore.b64
# (on macOS without -w: base64 -i mochi-release.keystore | tr -d '\n' > keystore.b64)
```

### Step 3 — Add 4 Repository Secrets on GitHub
Go to **Settings → Secrets and variables → Actions → New repository secret**:

| Secret name | Value |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Contents of `keystore.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | Your keystore password |
| `ANDROID_KEY_ALIAS` | `mochi-blade` (or the alias you chose) |
| `ANDROID_KEY_PASSWORD` | Your key password |

Delete `keystore.b64` from your computer afterward and never commit `.keystore` files.

---

## 6. Production Readiness Checklist

### Already Ready (Beta / Sideload / Web)
- Playable 3D hero, non-penetrating swept AABB physics, infinite seeded stages, 5 biomes, mini-boss every 3rd stage, level-up upgrades, power-ups, Web Audio SFX.
- Zero console errors verified on desktop browser; auto-deploys cleanly to GitHub Pages.
- Responsive touch controls (floating thumbstick + multi-touch buttons) & auto-pause on `visibilitychange`.
- Standalone iPad/mobile Home Screen meta tags (`apple-mobile-web-app-capable`, inline touch icon).
- `webContentsDebuggingEnabled: false` in `capacitor.config.json`.
- Automated versioning + APK build & GitHub Release workflows.

### Still Needed Before Google Play Store Submission
- [ ] **Test-run `Build & Release Android APK` once** to verify the CI Gradle build passes end-to-end (Gradle 8.14 / SDK 36).
- [ ] **Configure release signing secrets** (Section 5) and test on a physical Android phone + iPad.
- [ ] **Replace default Capacitor app icon & splash screen** under `android/app/src/main/res/` with custom Mochi Blade artwork (e.g., via `@capacitor/assets`).
- [ ] **Generate an Android App Bundle (`.aab`)** for Google Play (`./gradlew bundleRelease` instead of only `assembleRelease`).
- [ ] **Add a Privacy Policy URL** (required by Play Console; even if you collect zero data, host a simple page stating so).
- [ ] **Optional native polish:** Lock landscape or test orientation switches on real Android devices, hide system status/nav bars (immersive sticky mode), and add optional haptics (`@capacitor/haptics`) on slash/jump/hit.
- [ ] **Optional gameplay QA:** Automated unit test job in CI (testing `stageGenerator.js` and `physics.js` invariants on every push/PR).

---

## 7. Troubleshooting

- **`npm ci` fails in GitHub Actions:** Run `npm install` locally to regenerate `package-lock.json`, commit it, and push.
- **`bump-and-release.yml` fails to push to `main`:** If you enable branch protection on `main`, the default `GITHUB_TOKEN` cannot push directly. Either allow the GitHub Actions app to bypass protection or switch that workflow to open a release PR / use a scoped Personal Access Token secret.
- **No sound on iPad/iPhone:** Audio unlocks on the first tap inside the game; make sure the device isn't in Silent Mode and the HUD speaker icon isn't muted.
- **Android "App blocked" when sideloading debug APK:** Expected for non-Play-Store debug APKs — allow *Install unknown apps* for your browser/files app on the device.
- **Updating an installed APK fails with signature mismatch:** A debug-signed APK cannot upgrade over a release-signed APK (or vice versa). Uninstall the old build first when switching signing keys.
