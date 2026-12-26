// Age-gating, COPPA / GDPR-K / PIPEDA / Google Play Families ad compliance helpers,
// and a simple randomized Parental Gate for store/external actions.

import { FEATURE_FLAGS } from './config.js';

const AGE_KEY = 'mochi_age_bracket';

/**
 * Valid age brackets collected via a NEUTRAL age screen:
 *   'under13'   -> Child (COPPA / Play Families strict protection)
 *   'teen13_17' -> Minor (GDPR-K / PIPEDA protective mode)
 *   'adult18'   -> Adult (still G-rated if forceChildSafeAds is true)
 */
export function getSavedAgeBracket() {
  const val = localStorage.getItem(AGE_KEY);
  if (val === 'under13' || val === 'teen13_17' || val === 'adult18') return val;
  return null;
}

export function setSavedAgeBracket(bracket) {
  if (bracket === 'under13' || bracket === 'teen13_17' || bracket === 'adult18') {
    localStorage.setItem(AGE_KEY, bracket);
  }
}

export function hasCompletedAgeScreen() {
  return getSavedAgeBracket() !== null;
}

/**
 * Computes exact ad request compliance parameters for Google AdMob / AdSense H5
 * based on the user's age bracket and the global forceChildSafeAds flag.
 *
 * Never allows personalized ads or mature content for children or teens!
 */
export function getAdComplianceParams() {
  const bracket = getSavedAgeBracket() || 'under13'; // Fail-safe to strictest mode!
  const isChild = bracket === 'under13';
  const isMinor = isChild || bracket === 'teen13_17';
  const strict = FEATURE_FLAGS.forceChildSafeAds || isChild || isMinor;

  return {
    bracket,
    isChild,
    isMinor,
    // Google AdMob RequestConfiguration fields
    tagForChildDirectedTreatment: isChild || FEATURE_FLAGS.forceChildSafeAds, // COPPA (TFCD)
    tagForUnderAgeOfConsent: isMinor || FEATURE_FLAGS.forceChildSafeAds, // GDPR-K (TFUA)
    maxAdContentRating: strict ? 'G' : 'PG', // Never 'T' or 'MA' for an all-ages game
    nonPersonalizedAdsOnly: strict, // npa=1 / disable behavioral targeting & AAID ads
    // AdSense / H5 Games Ads tag mapping
    adsenseTags: {
      tfcd: isChild || FEATURE_FLAGS.forceChildSafeAds ? 1 : 0,
      tfua: isMinor || FEATURE_FLAGS.forceChildSafeAds ? 1 : 0,
      npa: strict ? 1 : 0,
      maxAdContentRating: strict ? 'G' : 'PG',
    },
  };
}

/**
 * Generates a simple arithmetic Parental Gate challenge required before
 * real-money purchases, Remove Ads, or external privacy/store links.
 */
export function createParentalGateChallenge() {
  const a = 7 + Math.floor(Math.random() * 12); // 7..18
  const b = 6 + Math.floor(Math.random() * 9); // 6..14
  const op = Math.random() < 0.65 ? '+' : '×';
  const x = op === '×' ? 3 + Math.floor(Math.random() * 6) : a;
  const y = op === '×' ? 4 + Math.floor(Math.random() * 6) : b;
  const answer = op === '×' ? x * y : x + y;
  return {
    prompt: `Ask a grown-up: What is ${x} ${op} ${y}?`,
    answer,
  };
}
