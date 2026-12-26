// Wallet, Power-Up Inventory, Stage Records, Shop Catalog,
// Feature-Flagged Ad Service (AdMob / AdSense H5), and Play Billing abstraction.

import { FEATURE_FLAGS } from './config.js';
import { getAdComplianceParams } from './compliance.js';

const WALLET_KEY = 'mochi_wallet_coins';
const INV_KEY = 'mochi_inventory';
const RECORDS_KEY = 'mochi_stage_records';
const ADS_REMOVED_KEY = 'mochi_ads_removed';

export const COIN_SHOP_ITEMS = [
  {
    id: 'giant',
    name: 'Solar Blade',
    icon: '⚔️',
    cost: 60,
    desc: 'Giant golden sword & 2x damage for 10s',
    color: '#ffe8b3',
  },
  {
    id: 'shield',
    name: 'Star Shield',
    icon: '🛡️',
    cost: 70,
    desc: 'Glowing bubble blocks 1 hit for 13s',
    color: '#d4f7ff',
  },
  {
    id: 'turbo',
    name: 'Turbo Berry',
    icon: '⚡',
    cost: 55,
    desc: 'Speed boost & higher jump for 10s',
    color: '#ffdbe5',
  },
  {
    id: 'magnet',
    name: 'Coin Magnet',
    icon: '🧲',
    cost: 50,
    desc: 'Pull nearby coins & stars for 13s',
    color: '#e8e0ff',
  },
  {
    id: 'heart',
    name: 'Heart Potion',
    icon: '💖',
    cost: 45,
    desc: 'Restore +1 HP anytime during a stage',
    color: '#ffe0ea',
  },
];

export const STORE_PACKS = [
  {
    id: 'remove_ads',
    sku: FEATURE_FLAGS.skus.removeAds,
    name: 'Remove Ads',
    icon: '🚫',
    priceLabel: '$2.99',
    type: 'non_consumable',
    desc: 'Removes all banner & between-stage ads permanently',
  },
  {
    id: 'starter_pack',
    sku: FEATURE_FLAGS.skus.starterPack,
    name: 'Hero Starter Pack',
    icon: '🎁',
    priceLabel: '$1.99',
    type: 'consumable',
    desc: '500 Star Coins + 2x Solar Blade + 2x Star Shield',
  },
  {
    id: 'coins_500',
    sku: FEATURE_FLAGS.skus.coinsSmall,
    name: '500 Star Coins',
    icon: '🪙',
    priceLabel: '$0.99',
    type: 'consumable',
    desc: 'Stock up on power-ups in the Mochi Shop',
  },
];

class StoreService {
  constructor() {
    this.walletCoins = Number(localStorage.getItem(WALLET_KEY) || 100); // Starter 100 coins!
    this.adsRemoved = localStorage.getItem(ADS_REMOVED_KEY) === 'true';
    this.inventory = this._loadJson(INV_KEY, {
      giant: 1,
      shield: 1,
      turbo: 0,
      magnet: 0,
      heart: 1,
    });
    this.stageRecords = this._loadJson(RECORDS_KEY, {});
    this.lastInterstitialAt = 0;
  }

  _loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
    } catch {
      return { ...fallback };
    }
  }

  _save() {
    localStorage.setItem(WALLET_KEY, String(Math.floor(this.walletCoins)));
    localStorage.setItem(INV_KEY, JSON.stringify(this.inventory));
    localStorage.setItem(RECORDS_KEY, JSON.stringify(this.stageRecords));
    localStorage.setItem(ADS_REMOVED_KEY, String(this.adsRemoved));
  }

  addCoins(amount) {
    if (amount <= 0) return;
    this.walletCoins += Math.floor(amount);
    this._save();
  }

  buyWithCoins(itemId) {
    const item = COIN_SHOP_ITEMS.find((x) => x.id === itemId);
    if (!item) return { ok: false, reason: 'Item not found' };
    if (this.walletCoins < item.cost) return { ok: false, reason: 'Not enough Star Coins!' };
    this.walletCoins -= item.cost;
    this.inventory[itemId] = (this.inventory[itemId] || 0) + 1;
    this._save();
    return { ok: true, item, count: this.inventory[itemId] };
  }

  consumeItem(itemId) {
    const cur = this.inventory[itemId] || 0;
    if (cur <= 0) return false;
    this.inventory[itemId] = cur - 1;
    this._save();
    return true;
  }

  recordStageClear(stageNum, score, stars) {
    const prev = this.stageRecords[stageNum] || { bestScore: 0, stars: 0 };
    this.stageRecords[stageNum] = {
      bestScore: Math.max(prev.bestScore, score),
      stars: Math.max(prev.stars, stars),
    };
    this._save();
  }

  getStageRecord(stageNum) {
    return this.stageRecords[stageNum] || { bestScore: 0, stars: 0 };
  }

  /**
   * Real-money store purchase hook (Play Billing on Android).
   * Locked behind FEATURE_FLAGS.billingEnabled until Play Console SKUs are live.
   */
  async purchasePack(packId) {
    const pack = STORE_PACKS.find((p) => p.id === packId);
    if (!pack) return { ok: false, reason: 'Unknown product.' };

    if (!FEATURE_FLAGS.billingEnabled && !FEATURE_FLAGS.billingSandboxMode) {
      return {
        ok: false,
        comingSoon: true,
        reason:
          'Google Play Store purchases are not turned on yet. Enable billingEnabled after configuring SKUs in Play Console.',
      };
    }

    // Production hook: replace this sandbox block with Play Billing plugin call
    // (e.g., cordova-plugin-purchase / @capgo/native-purchases) and verify receipts server-side.
    if (pack.id === 'remove_ads') {
      this.adsRemoved = true;
    } else if (pack.id === 'starter_pack') {
      this.walletCoins += 500;
      this.inventory.giant = (this.inventory.giant || 0) + 2;
      this.inventory.shield = (this.inventory.shield || 0) + 2;
    } else if (pack.id === 'coins_500') {
      this.walletCoins += 500;
    }
    this._save();
    return { ok: true, pack };
  }

  async restorePurchases() {
    if (!FEATURE_FLAGS.billingEnabled && !FEATURE_FLAGS.billingSandboxMode) {
      return {
        ok: false,
        reason: 'Restore Purchases activates once Google Play Billing is connected.',
      };
    }
    return { ok: true, adsRemoved: this.adsRemoved };
  }

  // --- Feature-Flagged Age-Compliant Ad Adapter ---

  canShowAds() {
    return (
      FEATURE_FLAGS.adsEnabled &&
      FEATURE_FLAGS.adProvider !== 'none' &&
      !this.adsRemoved
    );
  }

  canOfferRewardedAd() {
    return FEATURE_FLAGS.adsEnabled && FEATURE_FLAGS.adProvider !== 'none';
  }

  getAdStatusSummary() {
    const compliance = getAdComplianceParams();
    if (this.adsRemoved) return 'Ads Removed';
    if (!FEATURE_FLAGS.adsEnabled || FEATURE_FLAGS.adProvider === 'none') {
      return 'Ads OFF (waiting approval)';
    }
    const mode = compliance.nonPersonalizedAdsOnly ? 'Child-Safe G / Non-Personalized' : 'PG / Standard';
    return `${FEATURE_FLAGS.adProvider} • ${mode}`;
  }

  /**
   * Called strictly AFTER a stage clear (never mid-gameplay!).
   * Enforces feature flag, adsRemoved, cooldown, and age compliance flags.
   */
  async maybeShowInterstitial(stageCleared) {
    if (!this.canShowAds()) return false;
    if (stageCleared < FEATURE_FLAGS.interstitialMinStage) return false;
    const now = Date.now();
    if (now - this.lastInterstitialAt < FEATURE_FLAGS.interstitialCooldownSec * 1000) {
      return false;
    }
    const compliance = getAdComplianceParams();
    this.lastInterstitialAt = now;

    if (FEATURE_FLAGS.adProvider === 'admob' && window.Capacitor?.Plugins?.AdMob) {
      try {
        const AdMob = window.Capacitor.Plugins.AdMob;
        await AdMob.initialize({
          tagForChildDirectedTreatment: compliance.tagForChildDirectedTreatment,
          tagForUnderAgeOfConsent: compliance.tagForUnderAgeOfConsent,
          maxAdContentRating: compliance.maxAdContentRating,
        });
        await AdMob.prepareInterstitial({
          adId: FEATURE_FLAGS.admob.interstitialUnitId,
          isTesting: FEATURE_FLAGS.adsTestMode,
          npa: compliance.nonPersonalizedAdsOnly,
        });
        await AdMob.showInterstitial();
        return true;
      } catch (err) {
        console.warn('[AdMob] Interstitial skipped:', err);
      }
    }

    if (FEATURE_FLAGS.adProvider === 'adsense_h5' && typeof window.adBreak === 'function') {
      window.adBreak({
        type: 'next',
        name: `stage_${stageCleared}`,
      });
      return true;
    }

    return false;
  }

  /**
   * Opt-in rewarded ad hook (e.g., Shop "+50 Star Coins" button).
   * Returns { rewarded: boolean, reason?: string }.
   */
  async showRewardedBonus() {
    if (!this.canOfferRewardedAd()) {
      return {
        rewarded: false,
        reason: 'Rewarded ads are currently off until ad approval is enabled.',
      };
    }
    const compliance = getAdComplianceParams();

    if (FEATURE_FLAGS.adProvider === 'admob' && window.Capacitor?.Plugins?.AdMob) {
      try {
        const AdMob = window.Capacitor.Plugins.AdMob;
        await AdMob.initialize({
          tagForChildDirectedTreatment: compliance.tagForChildDirectedTreatment,
          tagForUnderAgeOfConsent: compliance.tagForUnderAgeOfConsent,
          maxAdContentRating: compliance.maxAdContentRating,
        });
        await AdMob.prepareRewardVideoAd({
          adId: FEATURE_FLAGS.admob.rewardedUnitId,
          isTesting: FEATURE_FLAGS.adsTestMode,
          npa: compliance.nonPersonalizedAdsOnly,
        });
        await AdMob.showRewardVideoAd();
        return { rewarded: true };
      } catch (err) {
        return { rewarded: false, reason: 'Ad unavailable right now.' };
      }
    }

    if (FEATURE_FLAGS.adProvider === 'adsense_h5' && typeof window.adBreak === 'function') {
      return new Promise((resolve) => {
        let granted = false;
        window.adBreak({
          type: 'reward',
          name: 'shop_coins',
          beforeReward: (showAdFn) => showAdFn(),
          adViewed: () => {
            granted = true;
          },
          adBreakDone: () => resolve({ rewarded: granted }),
        });
      });
    }

    return { rewarded: false, reason: 'Ad SDK not initialized.' };
  }
}

export const store = new StoreService();
