import './styles.css';
import { POWERUPS } from './game/constants.js';
import { sound } from './game/audio.js';
import { MochiGameEngine } from './game/engine.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const hud = $('hud');
const touchLayer = $('touch-layer');
const titleScreen = $('title-screen');
const tipsModal = $('tips-modal');
const levelupModal = $('levelup-modal');
const pauseModal = $('pause-modal');
const gameoverModal = $('gameover-modal');
const stageBanner = $('stage-banner');
const floatLayer = $('floating-text-layer');
const dashCdCircle = $('dash-cd-circle');

const engine = new MochiGameEngine(canvas, {
  onModeChange(mode) {
    titleScreen.classList.toggle('hidden', mode !== 'title');
    pauseModal.classList.toggle('hidden', mode !== 'paused');
    gameoverModal.classList.toggle('hidden', mode !== 'gameover');
    levelupModal.classList.toggle('hidden', mode !== 'levelup');
    const inGame = mode === 'playing' || mode === 'stageclear' || mode === 'levelup' || mode === 'paused';
    hud.classList.toggle('hidden', !inGame);
    touchLayer.classList.toggle('hidden', mode !== 'playing');
  },

  onStageLoad(_stageNum, _biomeName, _isBoss, bestStage, bestScore) {
    $('best-stage').textContent = String(bestStage ?? 1);
    $('best-score').textContent = String(bestScore ?? 0);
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
    // Hearts bar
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
      if (i < s.hp) {
        sp.className = shieldOn ? 'heart full shielded' : 'heart full';
      } else {
        sp.className = 'heart empty';
      }
    }

    $('hud-level').textContent = `LV ${s.level}`;
    $('hud-stage').textContent = `STAGE ${s.stage}`;
    $('xp-fill').style.width = `${Math.min(100, (s.xp / s.xpNeeded) * 100)}%`;
    $('hud-score').textContent = String(s.score);
    $('hud-ko').textContent = String(s.kos);

    // Pause stats sync
    $('p-stage').textContent = String(s.stage);
    $('p-level').textContent = String(s.level);
    $('p-score').textContent = String(s.score);

    // Active buffs strip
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

    // Boss HP bar
    const bossHud = $('boss-hud');
    if (s.boss) {
      bossHud.classList.remove('hidden');
      $('boss-name-text').textContent = s.boss.name;
      $('boss-hp-fill').style.width = `${Math.max(0, (s.boss.hp / s.boss.maxHp) * 100)}%`;
    } else {
      bossHud.classList.add('hidden');
    }

    // Dash cooldown ring
    const circum = 283;
    dashCdCircle.style.strokeDashoffset = String(circum * s.dashCdRatio);

    // Goal compass
    $('goal-arrow').style.transform = `rotate(${s.goalArrowDeg.toFixed(1)}deg)`;
    $('goal-dist').textContent = s.goalLocked ? 'BOSS!' : `${s.goalDist}m`;
  },
});

// Wire initial best scores
$('best-stage').textContent = String(engine.bestStage);
$('best-score').textContent = String(engine.bestScore);

// UI Buttons
$('btn-play').addEventListener('click', () => engine.startNewRun());
$('btn-concept').addEventListener('click', () => tipsModal.classList.remove('hidden'));
$('btn-close-tips').addEventListener('click', () => tipsModal.classList.add('hidden'));
$('btn-pause').addEventListener('click', () => engine.setPaused(true));
$('btn-resume').addEventListener('click', () => engine.setPaused(false));
$('btn-restart-stage').addEventListener('click', () => engine.restartCurrentStage());
$('btn-new-run').addEventListener('click', () => engine.startNewRun());
$('btn-retry').addEventListener('click', () => engine.startNewRun());

$('btn-mute').addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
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
