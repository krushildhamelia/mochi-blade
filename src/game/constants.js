// Core physics tuning, biome palettes, power-ups, upgrades, and seeded PRNG

export const PHYSICS = {
  FIXED_DT: 1 / 60,
  MAX_ACCUM: 0.08,
  GRAVITY: 34,
  MAX_FALL: -36,
  PLAYER_RADIUS: 0.46,
  PLAYER_HEIGHT: 1.18,
  BASE_RUN_SPEED: 8.6,
  BASE_JUMP_VEL: 13.6,
  DOUBLE_JUMP_VEL: 12.4,
  COYOTE_TIME: 0.13,
  JUMP_BUFFER: 0.14,
  BOUNCE_VEL: 20.5,
  DASH_SPEED: 20.5,
  DASH_DURATION: 0.18,
  BASE_DASH_CD: 1.35,
  STEP_UP_HEIGHT: 0.22,
  SUBSTEP_MAX_DISP: 0.22, // Max displacement per physics substep to prevent tunneling
  GROUND_ACCEL: 54,
  GROUND_DECEL: 46,
  AIR_ACCEL: 30,
  AIR_DECEL: 14,
  STOMP_BOUNCE_VEL: 12.6,
  KILL_Y_OFFSET: -15,
};

// Derived theoretical jump bounds used by procedural stage generator
export function getJumpMetrics(runSpeed = PHYSICS.BASE_RUN_SPEED, jumpVel = PHYSICS.BASE_JUMP_VEL) {
  const g = PHYSICS.GRAVITY;
  const singleHeight = (jumpVel * jumpVel) / (2 * g);
  const singleAirTime = (2 * jumpVel) / g;
  const doubleHeight = singleHeight + (PHYSICS.DOUBLE_JUMP_VEL * PHYSICS.DOUBLE_JUMP_VEL) / (2 * g);
  const singleDistance = runSpeed * singleAirTime;
  const safeGap = singleDistance * 0.62;
  const safeDoubleGap = singleDistance * 1.12;
  const safeStepUp = singleHeight * 0.72;
  return { singleHeight, doubleHeight, singleDistance, safeGap, safeDoubleGap, safeStepUp };
}

export const BIOMES = [
  {
    id: 'meadow',
    name: 'Sunlit Meadow',
    skyTop: '#4aa3f0',
    skyHorizon: '#dff5ff',
    fogColor: '#cfefff',
    grassTop: '#56c76d',
    grassSide: '#3aa856',
    cliff: '#c98a5b',
    cliffDark: '#9d643d',
    stone: '#c9c2b8',
    pillar: '#a89f94',
    accent: '#ffd166',
    leaf: '#ff8fb1',
    ambient: '#fff8ec',
    sun: '#fff2cf',
    particleColor: '#ffffff',
  },
  {
    id: 'autumn',
    name: 'Amber Grove',
    skyTop: '#e38d62',
    skyHorizon: '#ffe7be',
    fogColor: '#ffdcb2',
    grassTop: '#e08e3a',
    grassSide: '#b86825',
    cliff: '#8c5340',
    cliffDark: '#63372a',
    stone: '#c4b1a3',
    pillar: '#998273',
    accent: '#ffcf56',
    leaf: '#ff5d47',
    ambient: '#fff1db',
    sun: '#ffd89e',
    particleColor: '#ff7b3b',
  },
  {
    id: 'frost',
    name: 'Mint Frost Peaks',
    skyTop: '#4b8fe2',
    skyHorizon: '#e4f8ff',
    fogColor: '#d7f1ff',
    grassTop: '#eef9ff',
    grassSide: '#a5e1f5',
    cliff: '#6d8ca8',
    cliffDark: '#4a647d',
    stone: '#b8d4e3',
    pillar: '#8aaec4',
    accent: '#7cf2e2',
    leaf: '#b5f3ff',
    ambient: '#f0faff',
    sun: '#f7fbff',
    particleColor: '#ffffff',
  },
  {
    id: 'sakura',
    name: 'Sakura Lanterns',
    skyTop: '#c471b8',
    skyHorizon: '#ffe0e8',
    fogColor: '#ffdbe6',
    grassTop: '#6ec47f',
    grassSide: '#49a35c',
    cliff: '#b57b7f',
    cliffDark: '#825256',
    stone: '#e6d3d6',
    pillar: '#c4aab0',
    accent: '#ff85b3',
    leaf: '#ffb3d1',
    ambient: '#fff0f5',
    sun: '#ffe0ea',
    particleColor: '#ffb7d5',
  },
  {
    id: 'starlight',
    name: 'Starlight Ruins',
    skyTop: '#314275',
    skyHorizon: '#8ca1d4',
    fogColor: '#6d83bd',
    grassTop: '#4ec4a8',
    grassSide: '#2b947c',
    cliff: '#9e846b',
    cliffDark: '#6b5543',
    stone: '#d9c5a0',
    pillar: '#b09a76',
    accent: '#ffe066',
    leaf: '#8ef5e4',
    ambient: '#c8d6ff',
    sun: '#ffdfa0',
    particleColor: '#fff0a6',
  },
];

export const POWERUPS = {
  giant: {
    id: 'giant',
    name: 'Solar Blade',
    icon: '⚔️',
    duration: 10,
    color: 0xffb830,
  },
  shield: {
    id: 'shield',
    name: 'Star Shield',
    icon: '🛡️',
    duration: 13,
    color: 0x56f0ff,
  },
  turbo: {
    id: 'turbo',
    name: 'Turbo Berry',
    icon: '⚡',
    duration: 10,
    color: 0xff5f87,
  },
  magnet: {
    id: 'magnet',
    name: 'Coin Magnet',
    icon: '🧲',
    duration: 13,
    color: 0x9b72ff,
  },
};

export const UPGRADES = [
  {
    id: 'speed',
    title: 'Swift Paws',
    desc: '+12% run speed & snappier turns',
    icon: '🐾',
    bg: '#e3f9f6',
  },
  {
    id: 'jump',
    title: 'Sky Hopper',
    desc: '+10% jump height & air lift',
    icon: '🪶',
    bg: '#e7f4ff',
  },
  {
    id: 'blade',
    title: 'Cloudblade Edge',
    desc: '+1 sword damage & wider arc',
    icon: '⚔️',
    bg: '#ffeae6',
  },
  {
    id: 'heart',
    title: 'Iron Heart',
    desc: '+1 max heart & full heal',
    icon: '💖',
    bg: '#ffe6f0',
  },
  {
    id: 'magnet',
    title: 'Star Magnet',
    desc: '+60% coin & XP pull radius',
    icon: '✨',
    bg: '#fff6d6',
  },
  {
    id: 'dash',
    title: 'Quick Dash',
    desc: '-20% dash cooldown time',
    icon: '💨',
    bg: '#edf0ff',
  },
];

// Deterministic fast PRNG for reproducible infinite stages
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function randInt(rng, min, max) {
  return Math.floor(randRange(rng, min, max + 1));
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
