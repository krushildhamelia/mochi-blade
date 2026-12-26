import './styles.css';
import { POWERUPS } from './game/constants.js';
import { sound } from './game/audio.js';
import { MochiGameEngine } from './game/engine.js';
import { COIN_SHOP_ITEMS, STORE_PACKS, store } from './game/monetization.js';
import {
  createParentalGateChallenge,
  hasCompletedAgeScreen,
  setSavedAgeBracket,
} from './game/compliance.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const hud = $('hud');
const touchLayer = $('touch-layer');
const titleScreen = $('title-screen');
const stageSelectOverlay = $('stage-select-overlay');
const shopModal = $('shop-modal');
const ageModal = $('age-modal');
const parentalGateModal = $('parental-gate-modal');
const privacyModal = $('privacy-modal');
const tipsModal = $('tips-modal');
const levelupModal = $('levelup-modal');
const pauseModal = $('pause-modal');
const gameoverModal = $('gameover-modal');
const stageBanner = $('stage-banner');
const floatLayer = $('floating-text-layer');
const dashCdCircle = $('dash-cd-circle');

let currentSelectorState = null;
let shopReturnPause = false;
let pendingParentalAction = null;
let currentGateAnswer = null;
let pendingAgeAction = null;
let activeShopTab = 'coins';

function syncWalletLabels() {
  const w = String(Math.floor(store.walletCoins));
  $('title-wallet').textContent = w;
  $('ss-wallet').textContent = w;
  $('shop-wallet').textContent = w;
}

function showShopToast(msg) {
  const el = $('shop-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.__shopToastTimer);
  window.__shopToastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function ensureAgeScreenThen(fn) {
  if (hasCompletedAgeScreen()) {
    fn();
    return;
  }
  pendingAgeAction = fn;
  ageModal.classList.remove('hidden');
}

function requireParentalGate(fn) {
  const ch = createParentalGateChallenge();
  currentGateAnswer = ch.answer;
  pendingParentalAction = fn;
  $('pg-question').textContent = ch.prompt;
  $('pg-input').value = '';
  $('pg-error').classList.add('hidden');
  parentalGateModal.classList.remove('hidden');
  setTimeout(() => $('pg-input').focus(), 60);
}

function renderShop() {
  syncWalletLabels();

  // Tab 1: Coin Power-Ups
  const coinList = $('shop-panel-coins');
  coinList.innerHTML = '';
  for (const item of COIN_SHOP_ITEMS) {
    const owned = store.inventory[item.id] || 0;
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.innerHTML = `
      <div class="shop-icon" style="background:${item.color}">${item.icon}</div>
      <div class="shop-info">
        <div class="shop-name">${item.name} <span style="opacity:0.65;font-size:12px;">(${owned} owned)</span></div>
        <div class="shop-desc">${item.desc}</div>
      </div>
      <button class="shop-buy-btn" type="button" ${store.walletCoins < item.cost ? 'disabled' : ''}>
        ${item.cost} 🪙
      </button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      sound.unlock();
      const res = store.buyWithCoins(item.id);
      if (res.ok) {
        sound.powerup();
        showShopToast(`Bought ${item.name}! Tap it in your HUD pouch during a stage.`);
        renderShop();
      } else {
        showShopToast(res.reason);
      }
    });
    coinList.appendChild(row);
  }

  // Tab 2: Store & Remove Ads
  $('ad-status-pill').textContent = `Ad Mode: ${store.getAdStatusSummary()}`;
  const packList = $('store-packs-list');
  packList.innerHTML = '';
  for (const pack of STORE_PACKS) {
    const ownedRemoveAds = pack.id === 'remove_ads' && store.adsRemoved;
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.innerHTML = `
      <div class="shop-icon">${pack.icon}</div>
      <div class="shop-info">
        <div class="shop-name">${pack.name}</div>
        <div class="shop-desc">${pack.desc}</div>
      </div>
      <button class="shop-buy-btn" type="button" ${ownedRemoveAds ? 'disabled' : ''}>
        ${ownedRemoveAds ? 'OWNED' : pack.priceLabel}
      </button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      requireParentalGate(async () => {
        const res = await store.purchasePack(pack.id);
        if (res.ok) {
          sound.levelUp();
          showShopToast(`${pack.name} unlocked!`);
          renderShop();
        } else {
          showShopToast(res.reason);
        }
      });
    });
    packList.appendChild(row);
  }

  const rwBtn = $('btn-rewarded-coins');
  rwBtn.disabled = !store.canOfferRewardedAd();
  rwBtn.textContent = store.canOfferRewardedAd()
    ? 'Watch Optional Ad (+50 🪙)'
    : 'Optional Ad Reward (OFF until approved)';
}

function setShopTab(tab) {
  activeShopTab = tab;
  $('tab-coins').classList.toggle('active', tab === 'coins');
  $('tab-store').classList.toggle('active', tab === 'store');
  $('shop-panel-coins').classList.toggle('hidden', tab !== 'coins');
  $('shop-panel-store').classList.toggle('hidden', tab !== 'store');
  renderShop();
}

function openShop(fromPause = false) {
  sound.unlock();
  ensureAgeScreenThen(() => {
    shopReturnPause = fromPause;
    if (fromPause) pauseModal.classList.add('hidden');
    setShopTab(activeShopTab);
    shopModal.classList.remove('hidden');
  });
}

function renderInventoryBar(inventory) {
  const bar = $('inventory-bar');
  const keys = ['giant', 'shield', 'turbo', 'magnet', 'heart'];
  const icons = {
    giant: '⚔️',
    shield: '🛡️',
    turbo: '⚡',
    magnet: '🧲',
    heart: '💖',
  };
  const signature = keys.map((k) => `${k}:${inventory[k] || 0}`).join('|');
  if (bar.dataset.sig === signature) return;
  bar.dataset.sig = signature;
  bar.innerHTML = '';
  for (const k of keys) {
    const count = inventory[k] || 0;
    if (count <= 0) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-chip';
    btn.innerHTML = `<span>${icons[k]}</span><span class="inv-count">${count}</span>`;
    btn.setAttribute('aria-label', `Use ${k}`);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      engine.useInventoryItem(k);
    });
    bar.appendChild(btn);
  }
}

const engine = new MochiGameEngine(canvas, {
  onModeChange(mode) {
    titleScreen.classList.toggle('hidden', mode !== 'title');
    stageSelectOverlay.classList.toggle('hidden', mode !== 'stageselect');
    pauseModal.classList.toggle('hidden', mode !== 'paused');
    gameoverModal.classList.toggle('hidden', mode !== 'gameover');
    levelupModal.classList.toggle('hidden', mode !== 'levelup');
    const inGame =
      mode === 'playing' || mode === 'stageclear' || mode === 'levelup' || mode === 'paused';
    hud.classList.toggle('hidden', !inGame);
    touchLayer.classList.toggle('hidden', mode !== 'playing');
    syncWalletLabels();
  },

  onStageLoad(_stageNum, _biomeName, _isBoss, bestStage, bestScore) {
    $('best-stage').textContent = String(bestStage ?? 1);
    $('best-score').textContent = String(bestScore ?? 0);
    syncWalletLabels();
  },

  onStageSelectChange(info) {
    currentSelectorState = info;
    $('ss-stage-badge').textContent = `STAGE ${info.stageNum}`;
    $('ss-biome-name').textContent = info.biomeName;
    $('ss-boss-tag').classList.toggle('hidden', !info.isBoss);
    const starsStr = '★'.repeat(info.stars) + '☆'.repeat(3 - info.stars);
    $('ss-stars').textContent = info.unlocked ? starsStr : '🔒';
    const startLvl = 1 + Math.floor((info.stageNum - 1) / 2);
    $('ss-detail').textContent = info.unlocked
      ? `Best Score: ${info.bestScore} • Starts at LV ${startLvl}`
      : `Clear Stage ${info.stageNum - 1} to unlock!`;
    const playBtn = $('btn-ss-play');
    playBtn.disabled = !info.unlocked;
    playBtn.textContent = info.unlocked ? `PLAY STAGE ${info.stageNum}` : 'LOCKED';
    $('btn-ss-prev').disabled = info.stageNum <= 1;
    $('btn-ss-next').disabled = info.stageNum >= info.totalShown;
    syncWalletLabels();
  },

  onBanner(stageNum, biomeName, isBoss) {
    $('stage-banner-sub').textContent = isBoss
      ? `STAGE ${stageNum} • BOSS ISLAND`
      : `STAGE ${stageNum}`;
    $('stage-banner-title').textContent = biomeName;
    stageBanner.classList.add('hidden');
    void stageBanner.offsetWidth;
    stageBanner.classList.remove('hidden');
    clearTimeout(window.__bannerTimer);
    window.__bannerTimer = setTimeout(() => stageBanner.classList.add('hidden'), 2450);
  },

  onFloatText(x, y, text, kind) {
    const el = document.createElement('div');
    el.className = `float-pop ${kind || ''}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 880);
  },

  onLevelUp(level, options) {
    $('lvlup-heading').textContent = `Level ${level} — Pick a Blessing`;
    const grid = $('upgrade-cards');
    grid.innerHTML = '';
    for (const u of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upgrade-card';
      btn.innerHTML = `
        <div class="upgrade-icon" style="background:${u.bg}">${u.icon}</div>
        <div class="upgrade-text">
          <div class="upgrade-title">${u.title}</div>
          <div class="upgrade-desc">${u.desc}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        levelupModal.classList.add('hidden');
        engine.applyUpgrade(u.id);
      });
      grid.appendChild(btn);
    }
    hud.classList.remove('hidden');
    touchLayer.classList.add('hidden');
    levelupModal.classList.remove('hidden');
  },

  onGameOver(stage, score, kos) {
    $('go-stage').textContent = String(stage);
    $('go-score').textContent = String(score);
    $('go-ko').textContent = String(kos);
    touchLayer.classList.add('hidden');
    gameoverModal.classList.remove('hidden');
  },

  onHudUpdate(s) {
    const hpBar = $('hp-bar');
    if (hpBar.childElementCount !== s.maxHp) {
      hpBar.innerHTML = '';
      for (let i = 0; i < s.maxHp; i++) {
        const sp = document.createElement('span');
        sp.className = 'heart';
        sp.textContent = '❤';
        hpBar.appendChild(sp);
      }
    }
    const shieldOn = s.buffs.shield > 0;
    for (let i = 0; i < s.maxHp; i++) {
      const sp = hpBar.children[i];
      if (i < s.hp) sp.className = shieldOn ? 'heart full shielded' : 'heart full';
      else sp.className = 'heart empty';
    }

    $('hud-level').textContent = `LV ${s.level}`;
    $('hud-stage').textContent = `STAGE ${s.stage}`;
    $('xp-fill').style.width = `${Math.min(100, (s.xp / s.xpNeeded) * 100)}%`;
    $('hud-score').textContent = String(s.score);
    $('hud-ko').textContent = String(s.kos);

    $('p-stage').textContent = String(s.stage);
    $('p-level').textContent = String(s.level);
    $('p-score').textContent = String(s.score);

    const buffStrip = $('buff-strip');
    const activeHtml = [];
    for (const key of ['giant', 'shield', 'turbo', 'magnet']) {
      if (s.buffs[key] > 0) {
        const info = POWERUPS[key];
        activeHtml.push(
          `<div class="buff-chip"><span>${info.icon}</span><span>${info.name}</span><span class="buff-time">${Math.ceil(s.buffs[key])}s</span></div>`
        );
      }
    }
    const nextHtml = activeHtml.join('');
    if (buffStrip.innerHTML !== nextHtml) buffStrip.innerHTML = nextHtml;

    if (s.inventory) renderInventoryBar(s.inventory);
    if (typeof s.walletCoins === 'number') {
      $('title-wallet').textContent = String(Math.floor(s.walletCoins));
    }

    const bossHud = $('boss-hud');
    if (s.boss) {
      bossHud.classList.remove('hidden');
      $('boss-name-text').textContent = s.boss.name;
      $('boss-hp-fill').style.width = `${Math.max(0, (s.boss.hp / s.boss.maxHp) * 100)}%`;
    } else {
      bossHud.classList.add('hidden');
    }

    const circum = 283;
    dashCdCircle.style.strokeDashoffset = String(circum * s.dashCdRatio);

    $('goal-arrow').style.transform = `rotate(${s.goalArrowDeg.toFixed(1)}deg)`;
    $('goal-dist').textContent = s.goalLocked ? 'BOSS!' : `${s.goalDist}m`;
  },
});

// Wire initial stats
$('best-stage').textContent = String(engine.bestStage);
$('best-score').textContent = String(engine.bestScore);
syncWalletLabels();

// Main UI Buttons
$('btn-play').addEventListener('click', () => engine.startNewRun());
$('btn-stages').addEventListener('click', () => engine.openStageSelector());
$('btn-shop').addEventListener('click', () => openShop(false));
$('btn-concept').addEventListener('click', () => tipsModal.classList.remove('hidden'));
$('btn-close-tips').addEventListener('click', () => tipsModal.classList.add('hidden'));
$('btn-privacy').addEventListener('click', () => privacyModal.classList.remove('hidden'));
$('btn-close-privacy').addEventListener('click', () => privacyModal.classList.add('hidden'));
$('btn-change-age').addEventListener('click', () => {
  privacyModal.classList.add('hidden');
  pendingAgeAction = null;
  ageModal.classList.remove('hidden');
});

$('btn-pause').addEventListener('click', () => engine.setPaused(true));
$('btn-resume').addEventListener('click', () => engine.setPaused(false));
$('btn-pause-shop').addEventListener('click', () => openShop(true));
$('btn-pause-stages').addEventListener('click', () => {
  pauseModal.classList.add('hidden');
  engine.openStageSelector();
});
$('btn-restart-stage').addEventListener('click', () => engine.restartCurrentStage());
$('btn-new-run').addEventListener('click', () => engine.startNewRun());
$('btn-retry').addEventListener('click', () => engine.startNewRun());
$('btn-go-stages').addEventListener('click', () => {
  gameoverModal.classList.add('hidden');
  engine.openStageSelector();
});

$('btn-mute').addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
});

// 3D Stage Selector controls
$('btn-ss-back').addEventListener('click', () => engine.closeStageSelector());
$('btn-ss-prev').addEventListener('click', () => engine.shiftSelectedStage(-1));
$('btn-ss-next').addEventListener('click', () => engine.shiftSelectedStage(1));
$('btn-ss-play').addEventListener('click', () => {
  if (currentSelectorState && currentSelectorState.unlocked) {
    engine.startFromStage(currentSelectorState.stageNum);
  }
});

// Swipe left/right on 3D Stage Selector
let swipeStartX = null;
stageSelectOverlay.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  swipeStartX = e.clientX;
});
stageSelectOverlay.addEventListener('pointerup', (e) => {
  if (swipeStartX === null) return;
  const dx = e.clientX - swipeStartX;
  swipeStartX = null;
  if (dx < -45) engine.shiftSelectedStage(1);
  else if (dx > 45) engine.shiftSelectedStage(-1);
});

window.addEventListener('keydown', (e) => {
  if (engine.mode !== 'stageselect') return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') engine.shiftSelectedStage(-1);
  if (e.code === 'ArrowRight' || e.code === 'KeyD') engine.shiftSelectedStage(1);
  if (e.code === 'Enter' && currentSelectorState?.unlocked) {
    engine.startFromStage(currentSelectorState.stageNum);
  }
  if (e.code === 'Escape') engine.closeStageSelector();
});

// Shop Modal controls
$('tab-coins').addEventListener('click', () => setShopTab('coins'));
$('tab-store').addEventListener('click', () => setShopTab('store'));
$('btn-close-shop').addEventListener('click', () => {
  shopModal.classList.add('hidden');
  if (shopReturnPause) {
    shopReturnPause = false;
    pauseModal.classList.remove('hidden');
  }
});
$('btn-rewarded-coins').addEventListener('click', async () => {
  const res = await store.showRewardedBonus();
  if (res.rewarded) {
    store.addCoins(50);
    sound.powerup();
    showShopToast('+50 Star Coins awarded!');
    renderShop();
  } else {
    showShopToast(res.reason || 'Ad not available right now.');
  }
});
$('btn-restore-purchases').addEventListener('click', () => {
  requireParentalGate(async () => {
    const res = await store.restorePurchases();
    showShopToast(res.ok ? 'Purchases restored!' : res.reason);
    renderShop();
  });
});

// Neutral Age Screen
document.querySelectorAll('.age-choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const bracket = btn.dataset.age;
    setSavedAgeBracket(bracket);
    ageModal.classList.add('hidden');
    if (pendingAgeAction) {
      const fn = pendingAgeAction;
      pendingAgeAction = null;
      fn();
    }
  });
});

// Parental Gate
$('btn-pg-cancel').addEventListener('click', () => {
  pendingParentalAction = null;
  parentalGateModal.classList.add('hidden');
});
$('btn-pg-submit').addEventListener('click', () => {
  const val = Number($('pg-input').value.trim());
  if (val === currentGateAnswer) {
    parentalGateModal.classList.add('hidden');
    const fn = pendingParentalAction;
    pendingParentalAction = null;
    fn?.();
  } else {
    $('pg-error').classList.remove('hidden');
  }
});

// --- Android Multi-Touch Virtual Floating Joystick ---
const joyZone = $('joystick-zone');
const joyBase = $('joystick-base');
const joyKnob = $('joystick-knob');

let joyPointerId = null;
let joyOriginX = 0;
let joyOriginY = 0;
const maxJoyRadius = 40;

joyZone.addEventListener('pointerdown', (e) => {
  if (joyPointerId !== null) return;
  e.preventDefault();
  sound.unlock();
  joyPointerId = e.pointerId;
  joyZone.setPointerCapture(e.pointerId);

  const zoneRect = joyZone.getBoundingClientRect();
  joyOriginX = e.clientX;
  joyOriginY = e.clientY;
  const localX = Math.max(56, Math.min(zoneRect.width - 56, e.clientX - zoneRect.left));
  const localY = Math.max(56, Math.min(zoneRect.height - 56, e.clientY - zoneRect.top));
  joyBase.style.left = `${localX - joyBase.offsetWidth / 2}px`;
  joyBase.style.bottom = `${zoneRect.height - localY - joyBase.offsetHeight / 2}px`;
  joyBase.classList.add('active');
  joyKnob.style.transform = 'translate(0px, 0px)';
  engine.setJoystick(0, 0, true);
});

joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.preventDefault();
  let dx = e.clientX - joyOriginX;
  let dy = e.clientY - joyOriginY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxJoyRadius) {
    dx = (dx / dist) * maxJoyRadius;
    dy = (dy / dist) * maxJoyRadius;
  }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  engine.setJoystick(dx / maxJoyRadius, dy / maxJoyRadius, true);
});

function releaseJoystick(e) {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  joyBase.classList.remove('active');
  joyKnob.style.transform = 'translate(0px, 0px)';
  joyBase.style.left = '';
  joyBase.style.bottom = '';
  engine.setJoystick(0, 0, false);
}

joyZone.addEventListener('pointerup', releaseJoystick);
joyZone.addEventListener('pointercancel', releaseJoystick);

// --- Multi-Touch Action Buttons (Jump, Slash, Dash) ---
function bindTouchButton(id, onPress) {
  const btn = $(id);
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    btn.classList.add('pressed');
    onPress();
  });
  const release = () => btn.classList.remove('pressed');
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
}

bindTouchButton('btn-jump', () => engine.triggerJump());
bindTouchButton('btn-slash', () => engine.triggerSlash());
bindTouchButton('btn-dash', () => engine.triggerDash());

// Auto-pause when switching apps, minimizing, or locking iPad/Android
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    engine.setPaused(true);
  }
});

// Prevent iPadOS / iOS Safari pinch-zoom and rapid double-tap zoom during gameplay
const gameRoot = $('game-root');

['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
  document.addEventListener(
    evt,
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
});

document.addEventListener(
  'touchmove',
  (e) => {
    // Block pinch-to-zoom anywhere, and block scroll-bounce outside scrollable modals
    if (e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    if (!e.target.closest('.shop-card')) {
      e.preventDefault();
    }
  },
  { passive: false }
);

let lastTouchEndAt = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    // Allow normal focus on number input in Parental Gate
    if (e.target.closest('input, textarea, select')) {
      lastTouchEndAt = now;
      return;
    }
    if (now - lastTouchEndAt <= 320) {
      e.preventDefault();
      // Preserve crisp rapid taps on action buttons & UI buttons without triggering browser zoom
      const btn = e.target.closest('button');
      if (btn && !btn.disabled && !btn.classList.contains('touch-btn')) {
        btn.click();
      }
    }
    lastTouchEndAt = now;
  },
  { passive: false }
);

gameRoot.addEventListener('dblclick', (e) => {
  e.preventDefault();
});
