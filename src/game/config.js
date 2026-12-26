// Central Feature Flags & Monetization Configuration
// Toggle flags ONLY after Google approves your AdMob / AdSense H5 / Play Billing accounts.

export const FEATURE_FLAGS = {
  // Master switch for ALL ads. Keep false until account approval!
  // Zero external ad scripts are loaded while this is false.
  adsEnabled: false,

  // Choose active ad provider once approved:
  //   'none'       -> disabled (safe default)
  //   'admob'      -> Android APK / Google Play (recommended for Play Store!)
  //   'adsense_h5' -> Web / GitHub Pages (AdSense H5 Games Ads beta)
  adProvider: 'none',

  // Always keep true during development / QA so you never click live ads.
  adsTestMode: true,

  // Strict child-safe baseline: enforces G-rated, non-personalized ads
  // (tagForChildDirectedTreatment=true, maxAdContentRating='G', npa=1).
  // Set false ONLY if you configure mixed-audience age gating & privacy review.
  forceChildSafeAds: true,

  // Minimum cooldown between post-stage interstitial ads (seconds).
  interstitialCooldownSec: 120,
  // Never show an interstitial before this stage number.
  interstitialMinStage: 2,

  // Master switch for real-money In-App Purchases (Google Play Billing).
  // Keep false until SKUs are configured in Google Play Console.
  // In-game Star Coin power-up shop works immediately regardless of this flag!
  billingEnabled: false,

  // Set true ONLY for local testing of the Remove Ads / IAP flow.
  billingSandboxMode: false,

  // Public client IDs (fill in AFTER approval — never commit secret keys!)
  adsenseClientId: '', // e.g., 'ca-pub-0000000000000000'
  admob: {
    androidAppId: '', // e.g., 'ca-app-pub-0000000000000000~0000000000'
    interstitialUnitId: '', // Android AdMob interstitial unit ID
    rewardedUnitId: '', // Android AdMob rewarded unit ID
  },

  // Google Play Store SKU IDs (configure identical IDs in Play Console)
  skus: {
    removeAds: 'mochi_blade_remove_ads',
    coinsSmall: 'mochi_blade_coins_500',
    starterPack: 'mochi_blade_starter_pack',
  },

  // Replace with your hosted Privacy Policy URL before Play Store submission
  privacyPolicyUrl: 'https://krushildhamelia.github.io/mochi-blade/#privacy',
};
