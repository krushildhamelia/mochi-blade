// Mochi Blade 3D Game Engine
// Three.js rendering, fixed-timestep non-penetrating physics, combat, VFX,
// procedural stage building, and Android-first touch + desktop input.

import * as THREE from 'three';
import {
  BIOMES,
  PHYSICS,
  POWERUPS,
  UPGRADES,
  clamp,
  lerp,
  pick,
} from './constants.js';
import { sound } from './audio.js';
import {
  moveEntityWithCollisions,
  setBoxCenter,
  sphereIntersectsAABB,
} from './physics.js';
import { createEnemyMesh, createMochiHero } from './character.js';
import { generateStage } from './stageGenerator.js';
import { buildStageDiorama } from './stageSelector3d.js';
import { store } from './monetization.js';

export class MochiGameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'levelup' | 'gameover' | 'stageclear'
    this.time = 0;
    this.accum = 0;
    this.lastFrame = 0;
    this.hitStopTimer = 0;
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.stageClearTimer = 0;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#cfefff', 26, 92);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.2, 220);
    this.camYaw = 0;
    this.camYawTarget = 0;
    this.camPos = new THREE.Vector3(0, 6, 12);
    this.camLook = new THREE.Vector3(0, 1, 0);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#fff8ec', '#67a6d6', 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2cf', 1.35);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 80;
    const sc = 22;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#b5e8ff', 0.45);
    this.rimLight.position.set(-14, 10, -20);
    this.scene.add(this.rimLight);

    // Sky Dome
    this._createSkyDome();

    // Stage container
    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    // 3D Stage Selector Carousel container (reuses single WebGL context!)
    this.selectorGroup = new THREE.Group();
    this.selectorGroup.visible = false;
    this.scene.add(this.selectorGroup);
    this.selectorDioramas = [];
    this.selectedStage = 1;
    this.selectorScroll = 0;
    this.selectorMaxShown = 6;
    this.stageKos = 0;

    // Ambient biome drifting particles
    this.ambientParticles = null;

    // Fluffy floating background clouds
    this.cloudsGroup = new THREE.Group();
    this.scene.add(this.cloudsGroup);
    this._createClouds();

    // Burst particle pool
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.11, 6, 6);

    // Dynamic projectile list (enemy seeds + boss shockwaves)
    this.projectiles = [];
    this.shockwaves = [];

    // Hero character
    this.hero = createMochiHero();
    this.scene.add(this.hero.root);
    this.scene.add(this.hero.shadowRing);

    // Player stats & state
    this.resetRunState();

    // Stage data
    this.stage = null;
    this.goalVisual = null;
    this.crateMeshes = [];
    this.mushroomMeshes = [];
    this.pickupItems = [];
    this.hazardItems = [];
    this.switchItems = [];
    this.enemyItems = [];
    this.platformMeshes = [];

    // Input state
    this.input = {
      moveX: 0,
      moveZ: 0,
      keys: new Set(),
      joyActive: false,
      joyX: 0,
      joyY: 0,
      jumpBuffer: 0,
      slashQueued: false,
      dashQueued: false,
    };

    // High score persistence
    this.bestStage = Number(localStorage.getItem('mochi_best_stage') || 1);
    this.bestScore = Number(localStorage.getItem('mochi_best_score') || 0);

    // Load Stage 1 immediately for the live 3D title screen showcase!
    this.loadStage(1, true);
    this.resize();
    this._bindEvents();
    this.lastFrame = performance.now();
    this._raf = requestAnimationFrame(this._loop);
  }

  _createSkyDome() {
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 4;
    this.skyCanvas.height = 128;
    this.skyCtx = this.skyCanvas.getContext('2d');
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = new THREE.SphereGeometry(140, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);
  }

  _updateSkyPalette(biome) {
    const grad = this.skyCtx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, biome.skyTop);
    grad.addColorStop(0.48, biome.skyHorizon);
    grad.addColorStop(0.62, biome.fogColor);
    grad.addColorStop(1.0, biome.skyTop);
    this.skyCtx.fillStyle = grad;
    this.skyCtx.fillRect(0, 0, 4, 128);
    this.skyTexture.needsUpdate = true;
    this.scene.fog.color.set(biome.fogColor);
    this.hemiLight.color.set(biome.ambient);
    this.sunLight.color.set(biome.sun);
    this.renderer.setClearColor(biome.fogColor, 1);
  }

  _createClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0,
      transparent: true,
      opacity: 0.92,
    });
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group();
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(1.6 + Math.random() * 1.4, 10, 8),
          cloudMat
        );
        m.position.set((p - puffs / 2) * 1.8, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.1);
        m.scale.set(1.25, 0.72, 1.0);
        g.add(m);
      }
      const side = Math.random() < 0.5 ? -1 : 1;
      const cx = side * (22 + Math.random() * 44);
      const cy = Math.random() < 0.45 ? -10 - Math.random() * 12 : 17 + Math.random() * 18;
      g.position.set(
        cx,
        cy,
        -Math.random() * 150 + 25
      );
      g.userData.speed = 0.25 + Math.random() * 0.65;
      g.userData.side = side;
      this.cloudsGroup.add(g);
    }
  }

  _createAmbientParticles(biome) {
    if (this.ambientParticles) {
      this.scene.remove(this.ambientParticles);
      this.ambientParticles.geometry.dispose();
      this.ambientParticles.material.dispose();
    }
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 18 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: biome.particleColor,
      size: 0.24,
      transparent: true,
      opacity: 0.78,
    });
    this.ambientParticles = new THREE.Points(geo, mat);
    this.scene.add(this.ambientParticles);
  }

  resetRunState() {
    this.stageNum = 1;
    this.score = 0;
    this.kos = 0;
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 100;

    this.stats = {
      maxHp: 5,
      hp: 5,
      runSpeed: PHYSICS.BASE_RUN_SPEED,
      jumpVel: PHYSICS.BASE_JUMP_VEL,
      swordDmg: 1,
      swordRange: 2.35,
      magnetRadius: 2.3,
      dashCooldown: PHYSICS.BASE_DASH_CD,
    };

    this.buffs = {
      giant: 0,
      shield: 0,
      turbo: 0,
      magnet: 0,
    };

    this.player = {
      x: 0,
      y: 0.2,
      z: 2.2,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: PHYSICS.PLAYER_RADIUS,
      height: PHYSICS.PLAYER_HEIGHT,
      yaw: Math.PI, // Facing -Z down the course
      grounded: false,
      groundSolid: null,
      coyoteTimer: 0,
      jumpsUsed: 0,
      invulnTimer: 0,
      dashTimer: 0,
      dashCdTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
      slashTimer: 0,
      slashDuration: 0.24,
      slashCdTimer: 0,
      slashHitSet: new Set(),
      comboStep: 0,
      squashY: 1,
      squashXZ: 1,
      respawnFreezeTimer: 0,
      lastSafeX: 0,
      lastSafeY: 0,
      lastSafeZ: 2.2,
    };
  }

  startNewRun() {
    this.startFromStage(1);
  }

  startFromStage(stageNum) {
    sound.unlock();
    const target = Math.max(1, Math.min(stageNum, this.bestStage));
    this.resetRunState();
    this.stageKos = 0;

    // Fair starter level scaling when launching directly into a higher unlocked stage!
    if (target > 1) {
      const bonusLevels = Math.floor((target - 1) / 2);
      this.level = 1 + bonusLevels;
      this.xpNeeded = Math.round(100 * Math.pow(1.22, bonusLevels));
      this.stats.maxHp = Math.min(9, 5 + Math.floor(bonusLevels / 2));
      this.stats.hp = this.stats.maxHp;
      this.stats.swordDmg = 1 + Math.floor(bonusLevels / 2);
      this.stats.swordRange = 2.35 + Math.min(1.2, bonusLevels * 0.16);
      this.stats.runSpeed = PHYSICS.BASE_RUN_SPEED * (1 + Math.min(0.45, bonusLevels * 0.06));
      this.stats.jumpVel = PHYSICS.BASE_JUMP_VEL * (1 + Math.min(0.28, bonusLevels * 0.04));
      this.stats.magnetRadius = 2.3 * (1 + Math.min(1.2, bonusLevels * 0.2));
    }

    this._setSceneVisibilityForMode('playing');
    this.loadStage(target, false);
    this.mode = 'playing';
    this.cb.onModeChange?.('playing');
    this._emitHud();
    this._showStageBanner();
  }

  _setSceneVisibilityForMode(mode) {
    const inSelector = mode === 'stageselect';
    this.selectorGroup.visible = inSelector;
    this.stageGroup.visible = !inSelector;
    this.hero.root.visible = !inSelector;
    this.hero.shadowRing.visible = !inSelector;
  }

  openStageSelector() {
    sound.unlock();
    while (this.selectorGroup.children.length > 0) {
      this.selectorGroup.remove(this.selectorGroup.children[0]);
    }
    this.selectorDioramas = [];
    this.selectorMaxShown = Math.max(this.bestStage + 2, 6);
    this.selectedStage = Math.min(Math.max(1, this.selectedStage), this.bestStage);
    this.selectorScroll = this.selectedStage - 1;

    for (let s = 1; s <= this.selectorMaxShown; s++) {
      const unlocked = s <= this.bestStage;
      const rec = store.getStageRecord(s);
      const diorama = buildStageDiorama(s, unlocked, rec.stars);
      diorama.stageNum = s;
      diorama.bestScore = rec.bestScore;
      this.selectorGroup.add(diorama.group);
      this.selectorDioramas.push(diorama);
    }

    this._setSceneVisibilityForMode('stageselect');
    this.mode = 'stageselect';
    this._updateSkyPalette(BIOMES[(this.selectedStage - 1) % BIOMES.length]);
    this.cb.onModeChange?.('stageselect');
    this._emitSelectorChange();
  }

  closeStageSelector() {
    this._setSceneVisibilityForMode('title');
    this.mode = 'title';
    this._updateSkyPalette(BIOMES[(this.stageNum - 1) % BIOMES.length]);
    this.cb.onModeChange?.('title');
  }

  shiftSelectedStage(delta) {
    this.setSelectedStage(this.selectedStage + delta);
  }

  setSelectedStage(stageNum) {
    const clamped = clamp(stageNum, 1, this.selectorMaxShown);
    if (clamped === this.selectedStage) return;
    this.selectedStage = clamped;
    sound.coin();
    this._updateSkyPalette(BIOMES[(this.selectedStage - 1) % BIOMES.length]);
    this._emitSelectorChange();
  }

  _emitSelectorChange() {
    const d = this.selectorDioramas[this.selectedStage - 1];
    if (!d) return;
    this.cb.onStageSelectChange?.({
      stageNum: d.stageNum,
      biomeName: d.biome.name,
      isBoss: d.isBoss,
      unlocked: d.unlocked,
      stars: d.stars,
      bestScore: d.bestScore,
      totalShown: this.selectorMaxShown,
      bestStage: this.bestStage,
    });
  }

  useInventoryItem(itemId) {
    if (this.mode !== 'playing') return false;
    if (!store.consumeItem(itemId)) return false;
    sound.unlock();
    sound.powerup();
    if (itemId === 'heart') {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 1);
      this._spawnBurst(this.player.x, this.player.y + 0.8, this.player.z, 0xff5e7e, 14, 5.0);
      this._popText(this.player.x, this.player.y + 1.8, this.player.z, '+1 HP', 'heal');
    } else if (POWERUPS[itemId]) {
      const info = POWERUPS[itemId];
      this.buffs[info.id] = Math.max(this.buffs[info.id], info.duration);
      this._spawnBurst(this.player.x, this.player.y + 0.9, this.player.z, info.color, 18, 6.0);
      this._popText(this.player.x, this.player.y + 1.9, this.player.z, `${info.name.toUpperCase()}!`, 'big');
    }
    this._emitHud();
    return true;
  }

  restartCurrentStage() {
    sound.unlock();
    this.stageKos = 0;
    this.stats.hp = Math.max(2, this.stats.hp);
    this._setSceneVisibilityForMode('playing');
    this.loadStage(this.stageNum, false);
    this.mode = 'playing';
    this.cb.onModeChange?.('playing');
    this._emitHud();
    this._showStageBanner();
  }

  setPaused(paused) {
    if (paused && this.mode === 'playing') {
      this.mode = 'paused';
      this.cb.onModeChange?.('paused');
    } else if (!paused && this.mode === 'paused') {
      this.mode = 'playing';
      this.cb.onModeChange?.('playing');
      this.lastFrame = performance.now();
    }
  }

  applyUpgrade(upgradeId) {
    sound.unlock();
    sound.powerup();
    if (upgradeId === 'speed') this.stats.runSpeed *= 1.12;
    else if (upgradeId === 'jump') this.stats.jumpVel *= 1.1;
    else if (upgradeId === 'blade') {
      this.stats.swordDmg += 1;
      this.stats.swordRange += 0.35;
    } else if (upgradeId === 'heart') {
      this.stats.maxHp += 1;
      this.stats.hp = this.stats.maxHp;
    } else if (upgradeId === 'magnet') {
      this.stats.magnetRadius *= 1.6;
    } else if (upgradeId === 'dash') {
      this.stats.dashCooldown *= 0.8;
    }
    this._spawnBurst(this.player.x, this.player.y + 0.8, this.player.z, 0xffe066, 18, 6);
    this.mode = 'playing';
    this.cb.onModeChange?.('playing');
    this._emitHud();
  }

  loadStage(stageNum, isTitlePreview = false) {
    this.stageNum = stageNum;
    if (stageNum > this.bestStage) {
      this.bestStage = stageNum;
      localStorage.setItem('mochi_best_stage', String(this.bestStage));
    }

    // Clear previous stage geometry & projectiles
    while (this.stageGroup.children.length > 0) {
      const child = this.stageGroup.children[0];
      this.stageGroup.remove(child);
    }
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    this.shockwaves.forEach((s) => this.scene.remove(s.mesh));
    this.shockwaves = [];

    this.stage = generateStage(stageNum, this.stats);
    const biome = this.stage.biome;
    this._updateSkyPalette(biome);
    this._createAmbientParticles(biome);

    // Materials cached per stage
    const grassMat = new THREE.MeshStandardMaterial({ color: biome.grassTop, roughness: 0.72 });
    const grassSideMat = new THREE.MeshStandardMaterial({ color: biome.grassSide, roughness: 0.78 });
    const cliffMat = new THREE.MeshStandardMaterial({ color: biome.cliff, roughness: 0.85 });
    const cliffDarkMat = new THREE.MeshStandardMaterial({ color: biome.cliffDark, roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: biome.stone, roughness: 0.75 });
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: biome.accent,
      roughness: 0.45,
      emissive: biome.accent,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.96,
    });

    // Build Platforms
    this.platformMeshes = [];
    for (const plat of this.stage.platforms) {
      const g = new THREE.Group();
      const { w, d, thickness, topY, cx, cz, kind } = plat;

      if (kind === 'moving') {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(w, thickness, d),
          new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.45, metalness: 0.12 })
        );
        deck.receiveShadow = true;
        deck.castShadow = true;
        g.add(deck);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.24, d + 0.16), grassMat);
        cap.position.y = thickness / 2 - 0.1;
        cap.receiveShadow = true;
        g.add(cap);
        g.position.set(cx, topY - thickness / 2, cz);
      } else if (kind === 'bridge') {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), bridgeMat);
        deck.receiveShadow = true;
        deck.castShadow = true;
        g.add(deck);
        g.position.set(cx, topY - thickness / 2, cz);
        g.visible = false;
      } else {
        // Cozy layered floating island (grass top cap + grass overhang + terracotta cliff + rocky base)
        const cliff = new THREE.Mesh(
          new THREE.BoxGeometry(w - 0.18, thickness - 0.35, d - 0.18),
          cliffMat
        );
        cliff.position.y = -0.18;
        cliff.receiveShadow = true;
        cliff.castShadow = true;
        g.add(cliff);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.44, d + 0.12), grassMat);
        cap.position.y = thickness / 2 - 0.2;
        cap.receiveShadow = true;
        cap.castShadow = true;
        g.add(cap);

        const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.22, d + 0.04), grassSideMat);
        lip.position.y = thickness / 2 - 0.46;
        g.add(lip);

        // Floating rocky island under-cone for sky-island silhouette
        const taper = new THREE.Mesh(
          new THREE.ConeGeometry(Math.min(w, d) * 0.56, 2.2, 6),
          cliffDarkMat
        );
        taper.rotation.x = Math.PI;
        taper.position.y = -thickness / 2 - 0.95;
        g.add(taper);

        g.position.set(cx, topY - thickness / 2, cz);
      }

      this.stageGroup.add(g);
      this.platformMeshes.push({ plat, mesh: g });
    }

    // Build Decorations & Solid Wall Obstacles
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5138, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: biome.leaf, roughness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: biome.accent,
      roughness: 0.4,
      emissive: biome.accent,
      emissiveIntensity: 0.22,
    });
    for (const dec of this.stage.decorations) {
      if (dec.type === 'wall') {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(dec.w, dec.h, dec.d),
          stoneMat
        );
        wall.position.set(dec.x, dec.y + dec.h / 2, dec.z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.stageGroup.add(wall);
        // Trim cap on top of solid wall for readability
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(dec.w + 0.14, 0.22, dec.d + 0.14),
          accentMat
        );
        cap.position.set(dec.x, dec.y + dec.h - 0.08, dec.z);
        cap.castShadow = true;
        this.stageGroup.add(cap);
      } else if (dec.type === 'tree') {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.3, 8), trunkMat);
        trunk.position.y = 0.65;
        trunk.castShadow = true;
        const crown1 = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), leafMat);
        crown1.position.y = 1.55;
        crown1.castShadow = true;
        const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), leafMat);
        crown2.position.set(0.35, 1.35, 0.15);
        tree.add(trunk, crown1, crown2);
        tree.position.set(dec.x, dec.y, dec.z);
        tree.scale.setScalar(dec.scale);
        this.stageGroup.add(tree);
      } else if (dec.type === 'lantern') {
        const lan = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 8), stoneMat);
        post.position.y = 0.6;
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.42, 0.42),
          new THREE.MeshStandardMaterial({
            color: 0xffe08a,
            emissive: 0xffaa2b,
            emissiveIntensity: 0.7,
            roughness: 0.3,
          })
        );
        glow.position.y = 1.35;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.32, 4), stoneMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 1.7;
        lan.add(post, glow, roof);
        lan.position.set(dec.x, dec.y, dec.z);
        this.stageGroup.add(lan);
      } else if (dec.type === 'flower') {
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 8, 6),
          accentMat
        );
        fl.scale.set(1.2, 0.55, 1.2);
        fl.position.set(dec.x, dec.y + 0.05, dec.z);
        this.stageGroup.add(fl);
      }
    }

    // Build Breakable Wooden Crates
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xc98842, roughness: 0.78 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.8 });
    this.crateMeshes = [];
    for (const c of this.stage.crates) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(c.size, c.size, c.size), woodMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const strapH = new THREE.Mesh(new THREE.BoxGeometry(c.size + 0.06, 0.14, c.size + 0.06), strapMat);
      const strapV = new THREE.Mesh(new THREE.BoxGeometry(c.size + 0.06, c.size + 0.04, 0.14), strapMat);
      g.add(body, strapH, strapV);
      if (c.reward.startsWith('powerup')) {
        // Golden question pip on top so players spot special crates!
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 0.55 })
        );
        gem.position.y = c.size / 2 + 0.25;
        g.add(gem);
      }
      g.position.set(c.x, c.y + c.size / 2, c.z);
      this.stageGroup.add(g);
      this.crateMeshes.push({ crate: c, mesh: g });
    }

    // Build Bouncy Mushroom Pads
    const mushCapMat = new THREE.MeshStandardMaterial({
      color: 0xff4d6d,
      roughness: 0.4,
      emissive: 0xff2b55,
      emissiveIntensity: 0.16,
    });
    const spotMat = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
    this.mushroomMeshes = [];
    for (const m of this.stage.mushrooms) {
      const g = new THREE.Group();
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.42, 0.48, 12),
        new THREE.MeshStandardMaterial({ color: 0xfff0dc, roughness: 0.7 })
      );
      stalk.position.y = 0.24;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mushCapMat);
      cap.position.y = 0.32;
      cap.castShadow = true;
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2;
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), spotMat);
        spot.position.set(Math.cos(a) * 0.46, 0.72, Math.sin(a) * 0.46);
        g.add(spot);
      }
      g.add(stalk, cap);
      g.position.set(m.x, m.y, m.z);
      this.stageGroup.add(g);
      this.mushroomMeshes.push({ data: m, mesh: g, bounceAnim: 0 });
    }

    // Build Pressure Switches
    this.switchItems = [];
    for (const sw of this.stage.switches) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.94, 0.16, 16),
        stoneMat
      );
      base.position.y = 0.08;
      const btnMat = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffa800,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.22, 16), btnMat);
      btn.position.y = 0.22;
      g.add(base, btn);
      g.position.set(sw.x, sw.y, sw.z);
      this.stageGroup.add(g);
      this.switchItems.push({ sw, mesh: g, btn, btnMat });
    }

    // Build Hazards (Spinning bumper logs & pop-up spike tiles)
    this.hazardItems = [];
    for (const hz of this.stage.hazards) {
      if (hz.type === 'spinner') {
        const g = new THREE.Group();
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 0.95, 10),
          new THREE.MeshStandardMaterial({ color: 0x3b3047, roughness: 0.5 })
        );
        post.position.y = 0.48;
        post.castShadow = true;
        const barPivot = new THREE.Group();
        barPivot.position.y = 0.52;
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.2, hz.length, 10),
          new THREE.MeshStandardMaterial({
            color: 0xff595e,
            emissive: 0xff2233,
            emissiveIntensity: 0.25,
            roughness: 0.45,
          })
        );
        bar.rotation.z = Math.PI / 2;
        bar.castShadow = true;
        barPivot.add(bar);
        for (const end of [-1, 1]) {
          const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.25, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.35 })
          );
          cap.position.x = end * (hz.length / 2);
          barPivot.add(cap);
        }
        g.add(post, barPivot);
        g.position.set(hz.x, hz.y, hz.z);
        this.stageGroup.add(g);
        this.hazardItems.push({ hz, mesh: g, barPivot });
      } else if (hz.type === 'spikes') {
        const g = new THREE.Group();
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x453d54,
          roughness: 0.65,
          emissive: 0x000000,
          emissiveIntensity: 0,
        });
        const plate = new THREE.Mesh(new THREE.BoxGeometry(hz.size, 0.14, hz.size), plateMat);
        plate.position.y = 0.07;
        plate.receiveShadow = true;
        const spikesGroup = new THREE.Group();
        const spikeMat = new THREE.MeshStandardMaterial({
          color: 0xffe5e8,
          metalness: 0.45,
          roughness: 0.25,
          emissive: 0xff4d6d,
          emissiveIntensity: 0.25,
        });
        for (const sx of [-0.45, 0.45]) {
          for (const sz of [-0.45, 0.45]) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 6), spikeMat);
            cone.position.set(sx, 0.42, sz);
            spikesGroup.add(cone);
          }
        }
        spikesGroup.position.y = -0.6;
        g.add(plate, spikesGroup);
        g.position.set(hz.x, hz.y, hz.z);
        this.stageGroup.add(g);
        this.hazardItems.push({ hz, mesh: g, plateMat, spikesGroup, active: false });
      }
    }

    // Build Pickups
    this.pickupItems = [];
    for (const p of this.stage.pickups) {
      this._spawnPickupMesh(p);
    }

    // Build Enemies (anti-players!)
    this.enemyItems = [];
    for (const e of this.stage.enemies) {
      const visual = createEnemyMesh(e.type);
      visual.root.position.set(e.x, e.y, e.z);
      this.stageGroup.add(visual.root);
      this.enemyItems.push({
        ...e,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: e.type === 'boss' ? 1.05 : 0.48,
        height: e.type === 'boss' ? 2.1 : 0.95,
        hp: e.maxHp,
        alive: true,
        hitFlash: 0,
        dir: Math.random() < 0.5 ? 1 : -1,
        hopTimer: 0.5 + Math.random() * 1.1,
        shootTimer: 1.5 + Math.random() * 1.5,
        bossTimer: 2.2,
        grounded: false,
        groundSolid: null,
        visual,
      });
    }

    // Build Glowing Goal Shrine Arch
    this._createGoalShrine(this.stage.goal, biome);

    // Place Hero at spawn
    this.player.x = this.stage.spawn.x;
    this.player.y = this.stage.spawn.y;
    this.player.z = this.stage.spawn.z;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.yaw = Math.PI;
    this.player.lastSafeX = this.stage.spawn.x;
    this.player.lastSafeY = 0;
    this.player.lastSafeZ = this.stage.spawn.z;
    this.player.respawnFreezeTimer = 0;
    this.hero.root.position.set(this.player.x, this.player.y, this.player.z);

    if (isTitlePreview) {
      this.camYaw = 0.25;
      this.camYawTarget = 0.25;
    } else {
      this.camYaw = 0;
      this.camYawTarget = 0;
    }
    this.cb.onStageLoad?.(
      this.stageNum,
      biome.name,
      this.stage.isBossStage,
      this.bestStage,
      this.bestScore
    );
    this._emitHud();
  }

  _spawnPickupMesh(data) {
    let mesh;
    if (data.type === 'coin') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          metalness: 0.55,
          roughness: 0.25,
          emissive: 0xff9f1c,
          emissiveIntensity: 0.28,
        })
      );
      mesh.rotation.z = Math.PI / 2;
    } else if (data.type === 'star') {
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 0),
        new THREE.MeshStandardMaterial({
          color: 0x7ef7ff,
          emissive: 0x2ec4b6,
          emissiveIntensity: 0.5,
          roughness: 0.2,
          metalness: 0.35,
        })
      );
    } else if (data.type === 'heart') {
      mesh = new THREE.Group();
      const hMat = new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xff2b55,
        emissiveIntensity: 0.4,
        roughness: 0.28,
      });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), hMat);
      b1.position.set(-0.13, 0.12, 0);
      const b2 = b1.clone();
      b2.position.x = 0.13;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.38, 10), hMat);
      tip.rotation.x = Math.PI;
      tip.position.y = -0.1;
      mesh.add(b1, b2, tip);
    } else if (data.type === 'powerup') {
      const info = POWERUPS[data.powerId] || POWERUPS.giant;
      mesh = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({
          color: info.color,
          emissive: info.color,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.045, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
      );
      mesh.add(core, ring);
    }
    mesh.position.set(data.x, data.y, data.z);
    this.stageGroup.add(mesh);
    this.pickupItems.push({
      ...data,
      baseY: data.y,
      bobOffset: Math.random() * Math.PI * 2,
      collected: false,
      mesh,
    });
  }

  _createGoalShrine(goal, biome) {
    const g = new THREE.Group();
    const archMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.5 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      metalness: 0.45,
      roughness: 0.3,
    });

    const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 3.2, 10), archMat);
    pillarL.position.set(-1.35, 1.6, 0);
    pillarL.castShadow = true;
    const pillarR = pillarL.clone();
    pillarR.position.x = 1.35;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.42, 0.55), trimMat);
    topBeam.position.set(0, 3.3, 0);
    topBeam.castShadow = true;

    const portalMat = new THREE.MeshBasicMaterial({
      color: goal.lockedByBoss ? 0xff4d6d : 0x5ef2d6,
      transparent: true,
      opacity: goal.lockedByBoss ? 0.38 : 0.72,
      side: THREE.DoubleSide,
    });
    const portalDisc = new THREE.Mesh(new THREE.CircleGeometry(1.22, 24), portalMat);
    portalDisc.position.set(0, 1.55, 0);

    const ringMat = new THREE.MeshBasicMaterial({
      color: goal.lockedByBoss ? 0xff99a8 : 0xffe066,
      side: THREE.DoubleSide,
    });
    const swirlRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.08, 8, 28), ringMat);
    swirlRing.position.set(0, 1.55, 0);

    g.add(pillarL, pillarR, topBeam, portalDisc, swirlRing);
    g.position.set(goal.x, goal.y, goal.z);
    this.stageGroup.add(g);

    this.goalVisual = { group: g, portalDisc, portalMat, swirlRing, ringMat };
  }

  _bindEvents() {
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    // Optional mouse drag on canvas top half to gently orbit camera on desktop
    this._dragPointerId = null;
    this._lastDragX = 0;
    this.canvas.addEventListener('pointerdown', this._onCanvasDown);
    window.addEventListener('pointermove', this._onCanvasMove);
    window.addEventListener('pointerup', this._onCanvasUp);
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointerdown', this._onCanvasDown);
    window.removeEventListener('pointermove', this._onCanvasMove);
    window.removeEventListener('pointerup', this._onCanvasUp);
  }

  _onResize = () => this.resize();

  resize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // Slightly widen FOV on narrow portrait Android screens for better spatial sightlines!
    this.camera.fov = w < h ? 62 : 50;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _onKeyDown = (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.input.keys.add(code);
    if (this.mode !== 'playing') return;
    sound.unlock();
    if (code === 'Space') this.triggerJump();
    if (code === 'KeyJ' || code === 'KeyZ' || code === 'KeyF') this.triggerSlash();
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK' || code === 'KeyX') {
      this.triggerDash();
    }
    if (code === 'KeyQ') this.camYawTarget -= 0.55;
    if (code === 'KeyE') this.camYawTarget += 0.55;
    if (code === 'Escape' || code === 'KeyP') this.setPaused(true);
  };

  _onKeyUp = (e) => {
    this.input.keys.delete(e.code);
  };

  _onCanvasDown = (e) => {
    if (this.mode !== 'playing') return;
    sound.unlock();
    if (e.button === 0 && e.pointerType === 'mouse') {
      // Desktop left-click slashes! Right drag or alt drag orbits.
      if (e.altKey || e.shiftKey) {
        this._dragPointerId = e.pointerId;
        this._lastDragX = e.clientX;
      } else {
        this.triggerSlash();
      }
      return;
    }
    // Touch drag on top region orbits camera gently
    if (e.clientY < window.innerHeight * 0.42) {
      this._dragPointerId = e.pointerId;
      this._lastDragX = e.clientX;
    }
  };

  _onCanvasMove = (e) => {
    if (this._dragPointerId !== e.pointerId) return;
    const dx = e.clientX - this._lastDragX;
    this._lastDragX = e.clientX;
    this.camYawTarget -= dx * 0.005;
  };

  _onCanvasUp = (e) => {
    if (this._dragPointerId === e.pointerId) {
      this._dragPointerId = null;
    }
  };

  // Public touch-control hooks
  setJoystick(x, y, active) {
    this.input.joyX = x;
    this.input.joyY = y;
    this.input.joyActive = active;
  }

  triggerJump() {
    sound.unlock();
    if (this.mode === 'playing') this.input.jumpBuffer = PHYSICS.JUMP_BUFFER;
  }

  triggerSlash() {
    sound.unlock();
    if (this.mode === 'playing') this.input.slashQueued = true;
  }

  triggerDash() {
    sound.unlock();
    if (this.mode === 'playing') this.input.dashQueued = true;
  }

  _getMoveVector() {
    let x = 0;
    let y = 0;
    if (this.input.joyActive) {
      x = this.input.joyX;
      y = this.input.joyY;
    }
    if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) x -= 1;
    if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) x += 1;
    if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) y -= 1;
    if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) y += 1;

    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    // Transform input relative to camera yaw
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    return {
      dx: x * cosY + y * sinY,
      dz: -x * sinY + y * cosY,
      mag: Math.min(1, mag),
    };
  }

  _spawnBurst(x, y, z, colorHex, count = 10, speed = 5) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        this.particleGeo,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * speed * 0.9,
        vz: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.28,
        maxLife: 0.6,
      });
    }
  }

  _popText(worldX, worldY, worldZ, text, kind = '') {
    const v = new THREE.Vector3(worldX, worldY, worldZ);
    v.project(this.camera);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (-v.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;
    this.cb.onFloatText?.(sx, sy, text, kind);
  }

  _addShake(amp, dur = 0.14) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  _grantXp(amount) {
    this.xp += amount;
    if (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level += 1;
      this.xpNeeded = Math.round(this.xpNeeded * 1.28 + 30);
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 1);
      sound.levelUp();
      this._spawnBurst(this.player.x, this.player.y + 0.9, this.player.z, 0xffe066, 24, 7.5);
      this._popText(this.player.x, this.player.y + 2.1, this.player.z, `LEVEL ${this.level}!`, 'big');

      // Pick 3 random distinct upgrade cards
      const pool = [...UPGRADES].sort(() => Math.random() - 0.5).slice(0, 3);
      this.mode = 'levelup';
      this.cb.onLevelUp?.(this.level, pool);
    }
  }

  _addScore(pts) {
    this.score += pts;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('mochi_best_score', String(this.bestScore));
    }
  }

  _isSafeRespawnSpot(x, y, z) {
    if (!this.stage) return false;
    const r = PHYSICS.PLAYER_RADIUS + 0.12;
    const h = PHYSICS.PLAYER_HEIGHT;
    // Ensure spot has solid floor directly underneath and no solid wall/crate blocking head/body
    let hasFloor = false;
    for (let i = 0; i < this.stage.solids.length; i++) {
      const b = this.stage.solids[i];
      if (!b.active) continue;
      if (b.kind === 'crate' || b.kind === 'wall') {
        if (
          x + r > b.minX &&
          x - r < b.maxX &&
          y + h > b.minY + 0.15 &&
          y + 0.15 < b.maxY &&
          z + r > b.minZ &&
          z - r < b.maxZ
        ) {
          return false;
        }
      } else if (
        x >= b.minX + 0.35 &&
        x <= b.maxX - 0.35 &&
        z >= b.minZ + 0.35 &&
        z <= b.maxZ - 0.35 &&
        Math.abs(b.maxY - y) < 0.35
      ) {
        hasFloor = true;
      }
    }
    if (!hasFloor) return false;

    // Keep respawn spot clear of spinners and spike tiles
    for (let i = 0; i < this.stage.hazards.length; i++) {
      const hz = this.stage.hazards[i];
      if (Math.abs(hz.y - y) > 1.2) continue;
      const safeDist = hz.type === 'spinner' ? hz.length * 0.5 + 0.85 : hz.size * 0.5 + 0.75;
      if (Math.hypot(x - hz.x, z - hz.z) < safeDist) {
        return false;
      }
    }
    return true;
  }

  _respawnFromVoid() {
    const p = this.player;
    // Always deduct 1 heart on a void fall (prevents infinite invulnerable fall loops!)
    this.stats.hp = Math.max(0, this.stats.hp - 1);
    sound.hurt();
    this._addShake(0.28, 0.18);

    if (this.stats.hp <= 0) {
      this.mode = 'gameover';
      this.cb.onGameOver?.(this.stageNum, this.score, this.kos);
      this._emitHud();
      return;
    }

    // Verify lastSafe spot is still solid; otherwise fall back to stage spawn!
    let rx = p.lastSafeX;
    let ry = p.lastSafeY;
    let rz = p.lastSafeZ;
    if (!this._isSafeRespawnSpot(rx, ry, rz)) {
      rx = this.stage.spawn.x;
      ry = this.stage.spawn.y;
      rz = this.stage.spawn.z;
    }

    p.x = rx;
    p.y = ry + 0.28;
    p.z = rz;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.dashTimer = 0;
    p.groundSolid = null;
    p.grounded = false;
    p.jumpsUsed = 0;
    p.invulnTimer = 1.6;
    p.respawnFreezeTimer = 0.38; // Brief calm settle so holding joystick won't walk right off again!
    p.squashY = 1.22;
    p.squashXZ = 0.84;

    this.input.jumpBuffer = 0;
    this.input.dashQueued = false;
    this.input.slashQueued = false;

    this._spawnBurst(p.x, p.y + 0.6, p.z, 0x7ef7ff, 18, 4.8);
    this._popText(p.x, p.y + 1.85, p.z, '-1', 'hurt');
    this._emitHud();
  }

  _damagePlayer(amount, knockX = 0, knockZ = 0) {
    if (this.player.invulnTimer > 0 || this.player.dashTimer > 0 || this.mode !== 'playing') return;

    if (this.buffs.shield > 0) {
      this.buffs.shield = 0;
      this.player.invulnTimer = 1.0;
      sound.shieldBreak();
      this._spawnBurst(this.player.x, this.player.y + 0.8, this.player.z, 0x62f5ff, 18, 6.5);
      this._popText(this.player.x, this.player.y + 1.8, this.player.z, 'BLOCKED!', 'gold');
      this._addShake(0.22, 0.16);
      this._emitHud();
      return;
    }

    this.stats.hp = Math.max(0, this.stats.hp - amount);
    this.player.invulnTimer = 1.25;
    this.player.vy = 8.2;
    this.player.vx = knockX * 7.5;
    this.player.vz = knockZ * 7.5;
    this.player.squashY = 0.72;
    this.player.squashXZ = 1.28;
    sound.hurt();
    this._addShake(0.32, 0.22);
    this._spawnBurst(this.player.x, this.player.y + 0.7, this.player.z, 0xff5e7e, 14, 5.5);
    this._popText(this.player.x, this.player.y + 1.8, this.player.z, `-${amount}`, 'hurt');

    if (this.stats.hp <= 0) {
      this.mode = 'gameover';
      this.cb.onGameOver?.(this.stageNum, this.score, this.kos);
    }
    this._emitHud();
  }

  _stepSimulation(dt) {
    this.time += dt;

    // Gentle cloud drift
    for (const c of this.cloudsGroup.children) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 65) c.position.x = -65;
    }

    // Drift ambient particles around player
    if (this.ambientParticles) {
      const pos = this.ambientParticles.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 1.15;
        let x = pos.getX(i) + Math.sin(this.time + i) * dt * 0.45;
        if (y < -3) y = 16;
        if (x > 22) x = -22;
        if (x < -22) x = 22;
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
      this.ambientParticles.position.set(this.player.x, this.player.y, this.player.z);
    }

    // Title showcase turntable animation
    if (this.mode === 'title') {
      this.camYaw = Math.sin(this.time * 0.28) * 0.45 + 0.25;
      this.hero.root.position.set(0, 0, 2.2);
      this.hero.root.rotation.y = Math.sin(this.time * 0.65) * 0.55;
      this.hero.shadowRing.position.set(0, 0.03, 2.2);
      this.hero.updateVisual(
        {
          speedRatio: 0,
          grounded: true,
          vy: 0,
          squashY: 1 + Math.sin(this.time * 3) * 0.03,
          squashXZ: 1 - Math.sin(this.time * 3) * 0.02,
          slashTimer: 0,
          slashDuration: 0.24,
          comboStep: 0,
          giantActive: false,
          shieldActive: false,
          turboActive: false,
          invulnTimer: 0,
        },
        this.time,
        dt
      );
      this._updatePickupsVisual(dt);
      this._updateGoalVisual(dt);
      return;
    }

    // 3D Stage Selector diorama carousel animation
    if (this.mode === 'stageselect') {
      const targetScroll = this.selectedStage - 1;
      this.selectorScroll = lerp(this.selectorScroll, targetScroll, clamp(8.5 * dt, 0, 1));
      const spacing = 5.4;
      for (let i = 0; i < this.selectorDioramas.length; i++) {
        const d = this.selectorDioramas[i];
        const offset = i - this.selectorScroll;
        const absOff = Math.abs(offset);
        d.group.position.set(
          offset * spacing,
          Math.sin(this.time * 2.1 + i * 0.9) * 0.22 - Math.min(1.4, absOff * 0.45),
          -absOff * 2.2
        );
        const s = clamp(1.18 - absOff * 0.28, 0.56, 1.18);
        d.group.scale.setScalar(s);
        d.group.rotation.y = this.time * (i === targetScroll ? 0.52 : 0.18) + i * 0.3;
        if (d.crownGroup) {
          d.crownGroup.position.y = 2.2 + Math.sin(this.time * 3.5 + i) * 0.12;
          d.crownGroup.rotation.y = -this.time * 1.1;
        }
        if (d.starsGroup) {
          d.starsGroup.rotation.y = Math.sin(this.time * 1.4 + i) * 0.18;
        }
        if (d.lockObj) {
          d.lockObj.rotation.y = this.time * 0.45;
        }
        if (d.prop) {
          d.prop.rotation.y = this.time * 1.6;
        }
      }
      return;
    }

    // Hit-stop freeze frame for juicy sword hits!
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.mode === 'stageclear') {
      this.stageClearTimer -= dt;
      this._updateParticles(dt);
      if (this.stageClearTimer <= 0) {
        this.loadStage(this.stageNum + 1, false);
        this.mode = 'playing';
        this._showStageBanner();
      }
      return;
    }

    if (this.mode !== 'playing') return;

    // Timers & active buffs
    for (const key of ['giant', 'shield', 'turbo', 'magnet']) {
      if (this.buffs[key] > 0) this.buffs[key] = Math.max(0, this.buffs[key] - dt);
    }

    // --- 1. Update Moving Platforms first (computes dx/dy/dz for carrier physics!) ---
    for (const { plat, mesh } of this.platformMeshes) {
      if (plat.kind === 'moving' && plat.box.active) {
        const offset = Math.sin(this.time * plat.moveSpeed + plat.movePhase) * plat.moveAmp;
        const nx = plat.moveAxis === 'x' ? plat.originX + offset : plat.originX;
        const nby = plat.moveAxis === 'y' ? plat.originBottomY + offset * 0.65 : plat.originBottomY;
        setBoxCenter(plat.box, nx, nby, plat.originZ);
        mesh.position.set(plat.box.cx, plat.box.cy, plat.box.cz);
      } else {
        plat.box.dx = 0;
        plat.box.dy = 0;
        plat.box.dz = 0;
      }
    }

    // --- 2. Update Player Controls, Jump, Dash & Sword Slash ---
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashCdTimer = Math.max(0, p.dashCdTimer - dt);
    p.slashCdTimer = Math.max(0, p.slashCdTimer - dt);
    p.respawnFreezeTimer = Math.max(0, (p.respawnFreezeTimer || 0) - dt);
    this.input.jumpBuffer = Math.max(0, this.input.jumpBuffer - dt);

    const rawMv = this._getMoveVector();
    const mv = p.respawnFreezeTimer > 0 ? { dx: 0, dz: 0, mag: 0 } : rawMv;
    if (p.respawnFreezeTimer > 0) {
      this.input.jumpBuffer = 0;
      this.input.dashQueued = false;
    }
    const speedMult = this.buffs.turbo > 0 ? 1.38 : 1.0;
    const targetSpeed = this.stats.runSpeed * speedMult;

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * PHYSICS.DASH_SPEED;
      p.vz = p.dashDirZ * PHYSICS.DASH_SPEED;
      p.vy = Math.max(0, p.vy * 0.6);
      if (Math.random() < 0.7) {
        this._spawnBurst(p.x, p.y + 0.45, p.z, 0xfff0a6, 1, 1.5);
      }
    } else {
      const accel = p.grounded
        ? mv.mag > 0.05 ? PHYSICS.GROUND_ACCEL : PHYSICS.GROUND_DECEL
        : mv.mag > 0.05 ? PHYSICS.AIR_ACCEL : PHYSICS.AIR_DECEL;
      p.vx = lerp(p.vx, mv.dx * targetSpeed, clamp(accel * dt, 0, 1));
      p.vz = lerp(p.vz, mv.dz * targetSpeed, clamp(accel * dt, 0, 1));
    }

    // Smooth facing rotation toward movement direction
    if (mv.mag > 0.08 && p.dashTimer <= 0) {
      const desiredYaw = Math.atan2(mv.dx, mv.dz);
      let diff = desiredYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * clamp(14 * dt, 0, 1);
    }

    // Dash trigger
    if (this.input.dashQueued) {
      this.input.dashQueued = false;
      if (p.dashCdTimer <= 0) {
        p.dashTimer = PHYSICS.DASH_DURATION;
        p.dashCdTimer = this.stats.dashCooldown;
        p.dashDirX = mv.mag > 0.1 ? mv.dx : Math.sin(p.yaw);
        p.dashDirZ = mv.mag > 0.1 ? mv.dz : Math.cos(p.yaw);
        p.squashY = 0.78;
        p.squashXZ = 1.24;
        sound.dash();
        this._spawnBurst(p.x, p.y + 0.5, p.z, 0xffffff, 8, 3.8);
      }
    }

    // Slash trigger
    if (this.input.slashQueued) {
      this.input.slashQueued = false;
      if (p.slashCdTimer <= 0) {
        p.slashTimer = p.slashDuration;
        p.slashCdTimer = 0.28;
        p.slashHitSet.clear();
        p.comboStep = (p.comboStep + 1) % 2;
        const giant = this.buffs.giant > 0;
        sound.slash(giant);
        // Snappy forward micro-lunge makes sword combat feel super crisp!
        p.vx += Math.sin(p.yaw) * 3.8;
        p.vz += Math.cos(p.yaw) * 3.8;
        p.squashY = 0.88;
        p.squashXZ = 1.15;
      }
    }

    if (p.slashTimer > 0) {
      p.slashTimer = Math.max(0, p.slashTimer - dt);
      this._checkSwordHits();
    }

    // Coyote time & jump buffer
    if (p.grounded) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
      p.jumpsUsed = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.input.jumpBuffer > 0) {
      const jumpMult = this.buffs.turbo > 0 ? 1.18 : 1.0;
      if (p.coyoteTimer > 0) {
        p.vy = this.stats.jumpVel * jumpMult;
        p.grounded = false;
        p.groundSolid = null;
        p.coyoteTimer = 0;
        p.jumpsUsed = 1;
        p.squashY = 1.32;
        p.squashXZ = 0.78;
        this.input.jumpBuffer = 0;
        sound.jump();
        this._spawnBurst(p.x, p.y + 0.08, p.z, 0xffffff, 6, 2.8);
      } else if (p.jumpsUsed < 2) {
        p.vy = PHYSICS.DOUBLE_JUMP_VEL * jumpMult;
        p.jumpsUsed = 2;
        p.squashY = 1.28;
        p.squashXZ = 0.8;
        this.input.jumpBuffer = 0;
        sound.doubleJump();
        this._spawnBurst(p.x, p.y + 0.12, p.z, 0x9cf7ff, 10, 3.6);
      }
    }

    // Gravity
    p.vy = Math.max(PHYSICS.MAX_FALL, p.vy - PHYSICS.GRAVITY * dt);

    const wasGrounded = p.grounded;
    const preVy = p.vy;

    // --- 3. Axis-Separated Sub-Stepped Solid Collision Resolution ---
    const col = moveEntityWithCollisions(p, this.stage.solids, dt);

    // Landing squash & dust puff
    if (!wasGrounded && col.grounded && preVy < -5) {
      p.squashY = 0.68;
      p.squashXZ = 1.3;
      this._spawnBurst(p.x, p.y + 0.05, p.z, 0xffffff, 7, 2.6);
    }

    // Save safe grounded checkpoint strictly INSIDE a static island (never on edges, crates, or moving ferries!)
    if (
      col.grounded &&
      col.groundSolid &&
      (col.groundSolid.kind === 'platform' ||
        col.groundSolid.kind === 'start' ||
        col.groundSolid.kind === 'goal' ||
        col.groundSolid.kind === 'bonus')
    ) {
      const b = col.groundSolid;
      const edgePad = Math.min(1.35, Math.min(b.w, b.d) * 0.28);
      const sx = clamp(p.x, b.minX + edgePad, b.maxX - edgePad);
      const sz = clamp(p.z, b.minZ + edgePad, b.maxZ - edgePad);
      if (this._isSafeRespawnSpot(sx, b.maxY, sz)) {
        p.lastSafeX = sx;
        p.lastSafeY = b.maxY;
        p.lastSafeZ = sz;
      } else {
        // Fallback to the island's safe entry spot (back center toward start)
        const entryZ = b.maxZ - Math.min(1.9, b.d * 0.24);
        if (this._isSafeRespawnSpot(b.cx, b.maxY, entryZ)) {
          p.lastSafeX = b.cx;
          p.lastSafeY = b.maxY;
          p.lastSafeZ = entryZ;
        }
      }
    }

    // Stomp check on breakable crates
    if (!wasGrounded && col.grounded && col.groundSolid && col.groundSolid.kind === 'crate' && preVy < -7) {
      const hitCrate = this.crateMeshes.find((c) => c.crate.box === col.groundSolid && c.crate.alive);
      if (hitCrate) {
        this._breakCrate(hitCrate);
        p.vy = 10.5;
      }
    }

    // Void fall check: trigger promptly below either stage floor or last safe island
    const dynamicKillY = Math.max(this.stage.killY, p.lastSafeY - 12);
    if (p.y < dynamicKillY) {
      // Deduct 1 heart (shield does NOT save from void falls), then drop cleanly onto safe interior ground!
      this._respawnFromVoid();
    }

    // Relax squash-and-stretch spring smoothly back to (1,1)
    p.squashY = lerp(p.squashY, 1, clamp(13 * dt, 0, 1));
    p.squashXZ = lerp(p.squashXZ, 1, clamp(13 * dt, 0, 1));

    // Update Hero Visuals & Ground Shadow projection
    this.hero.root.position.set(p.x, p.y, p.z);
    this.hero.root.rotation.y = p.yaw;
    this._updateHeroShadow();
    this.hero.updateVisual(
      {
        speedRatio: clamp(Math.hypot(p.vx, p.vz) / this.stats.runSpeed, 0, 1.3),
        grounded: p.grounded,
        vy: p.vy,
        squashY: p.squashY,
        squashXZ: p.squashXZ,
        slashTimer: p.slashTimer,
        slashDuration: p.slashDuration,
        comboStep: p.comboStep,
        giantActive: this.buffs.giant > 0,
        shieldActive: this.buffs.shield > 0,
        turboActive: this.buffs.turbo > 0,
        invulnTimer: p.invulnTimer,
      },
      this.time,
      dt
    );

    // --- 4. Interactive Environment ---
    this._updateMushrooms(dt);
    this._updateSwitches();
    this._updateHazards(dt);
    this._updatePickups(dt);
    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updateParticles(dt);
    this._updateGoalVisual(dt);
    this._checkGoalReached();
  }

  _updateHeroShadow() {
    const p = this.player;
    let bestY = -999;
    for (let i = 0; i < this.stage.solids.length; i++) {
      const b = this.stage.solids[i];
      if (!b.active) continue;
      if (p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ && b.maxY <= p.y + 0.08) {
        if (b.maxY > bestY) bestY = b.maxY;
      }
    }
    if (bestY > -500) {
      this.hero.shadowRing.visible = true;
      const dist = clamp(p.y - bestY, 0, 6);
      this.hero.shadowRing.position.set(p.x, bestY + 0.03, p.z);
      const s = 1 - dist * 0.1;
      this.hero.shadowRing.scale.setScalar(Math.max(0.35, s));
      this.hero.shadowRing.material.opacity = clamp(0.34 - dist * 0.045, 0.08, 0.34);
    } else {
      this.hero.shadowRing.visible = false;
    }
  }

  _checkSwordHits() {
    const p = this.player;
    const giant = this.buffs.giant > 0;
    const reach = this.stats.swordRange * (giant ? 1.48 : 1.0);
    const dmg = this.stats.swordDmg * (giant ? 2 : 1);
    const forwardX = Math.sin(p.yaw);
    const forwardZ = Math.cos(p.yaw);
    const hitCx = p.x + forwardX * (reach * 0.55);
    const hitCy = p.y + 0.6;
    const hitCz = p.z + forwardZ * (reach * 0.55);
    const hitRadius = reach * 0.78;

    // Hit enemies
    for (const e of this.enemyItems) {
      if (!e.alive || p.slashHitSet.has(e)) continue;
      const dist = Math.hypot(e.x - hitCx, e.z - hitCz);
      const dy = Math.abs(e.y + e.height * 0.45 - hitCy);
      if (dist <= hitRadius + e.radius && dy <= 1.7) {
        p.slashHitSet.add(e);
        this._hitEnemy(e, dmg, forwardX, forwardZ);
      }
    }

    // Break crates
    for (const item of this.crateMeshes) {
      const c = item.crate;
      if (!c.alive || p.slashHitSet.has(c)) continue;
      if (sphereIntersectsAABB(hitCx, hitCy, hitCz, hitRadius * 0.9, c.box)) {
        p.slashHitSet.add(c);
        this._breakCrate(item);
      }
    }
  }

  _breakCrate(item) {
    const c = item.crate;
    c.alive = false;
    c.box.active = false;
    item.mesh.visible = false;
    sound.crateBreak();
    this._spawnBurst(c.x, c.y + 0.55, c.z, 0xc98842, 12, 5.2);
    this._addShake(0.12, 0.08);
    this._addScore(25);
    this._grantXp(14);

    if (c.reward === 'heart') {
      this._spawnPickupMesh({ type: 'heart', x: c.x, y: c.y + 0.75, z: c.z, xp: 15 });
    } else if (c.reward === 'powerup_giant') {
      this._spawnPickupMesh({ type: 'powerup', powerId: 'giant', x: c.x, y: c.y + 0.85, z: c.z, xp: 25 });
    } else if (c.reward === 'powerup_shield') {
      this._spawnPickupMesh({ type: 'powerup', powerId: 'shield', x: c.x, y: c.y + 0.85, z: c.z, xp: 25 });
    } else if (c.reward === 'powerup') {
      const powerId = pick(Math.random, Object.keys(POWERUPS));
      this._spawnPickupMesh({ type: 'powerup', powerId, x: c.x, y: c.y + 0.85, z: c.z, xp: 25 });
    } else {
      for (let i = 0; i < 2; i++) {
        this._spawnPickupMesh({
          type: 'coin',
          x: c.x + (i === 0 ? -0.35 : 0.35),
          y: c.y + 0.85,
          z: c.z,
          value: 15,
          xp: 12,
        });
      }
    }
  }

  _hitEnemy(e, dmg, knockX, knockZ, fromStomp = false) {
    e.hp -= dmg;
    e.hitFlash = 0.16;
    e.vx = knockX * (e.type === 'boss' ? 4.5 : 8.5);
    e.vz = knockZ * (e.type === 'boss' ? 4.5 : 8.5);
    if (e.type !== 'imp') e.vy = Math.max(e.vy, 5.2);

    this.hitStopTimer = fromStomp ? 0.035 : 0.045;
    this._addShake(e.hp <= 0 ? 0.22 : 0.14, 0.12);
    this._popText(e.x, e.y + e.height + 0.5, e.z, `${dmg}`, 'gold');

    if (fromStomp) sound.stomp();
    else sound.hitEnemy();

    if (e.hp <= 0) {
      e.alive = false;
      e.visual.root.visible = false;
      this.kos += 1;
      this.stageKos += 1;
      store.addCoins(e.type === 'boss' ? 25 : 5);
      this._addScore(e.score);
      this._grantXp(e.xp);
      this._spawnBurst(e.x, e.y + e.height * 0.5, e.z, e.type === 'boss' ? 0xffd166 : 0xff7eb3, e.type === 'boss' ? 30 : 16, 6.8);
      this._popText(e.x, e.y + e.height + 0.9, e.z, `+${e.score}`, 'big');

      // Unlock goal shrine when boss is defeated!
      if (e.type === 'boss') {
        this.stage.goal.lockedByBoss = false;
        this.goalVisual.portalMat.color.setHex(0x5ef2d6);
        this.goalVisual.portalMat.opacity = 0.78;
        this.goalVisual.ringMat.color.setHex(0xffe066);
        sound.stageClear();
        this._spawnPickupMesh({ type: 'heart', x: e.x, y: e.y + 1.0, z: e.z, xp: 20 });
      } else if (Math.random() < 0.45) {
        this._spawnPickupMesh({ type: 'coin', x: e.x, y: e.y + 0.7, z: e.z, value: 15, xp: 10 });
      }
      this._emitHud();
    } else {
      this._spawnBurst(e.x, e.y + e.height * 0.5, e.z, 0xffffff, 7, 4.0);
    }
  }

  _updateMushrooms(dt) {
    const p = this.player;
    for (const item of this.mushroomMeshes) {
      const m = item.data;
      if (item.bounceAnim > 0) {
        item.bounceAnim = Math.max(0, item.bounceAnim - dt * 3.5);
        const s = 1 + Math.sin(item.bounceAnim * Math.PI * 2) * 0.25 * item.bounceAnim;
        item.mesh.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      } else {
        item.mesh.scale.set(1, 1, 1);
      }

      const d = Math.hypot(p.x - m.x, p.z - m.z);
      if (d < m.radius + p.radius * 0.6 && p.y >= m.y - 0.1 && p.y <= m.y + 1.05 && p.vy <= 1.5) {
        p.vy = PHYSICS.BOUNCE_VEL;
        p.grounded = false;
        p.jumpsUsed = 1;
        p.squashY = 1.42;
        p.squashXZ = 0.72;
        item.bounceAnim = 1;
        sound.bounce();
        this._spawnBurst(m.x, m.y + 0.9, m.z, 0xffd166, 12, 4.6);
      }
    }
  }

  _updateSwitches() {
    const p = this.player;
    for (const item of this.switchItems) {
      if (item.sw.pressed) continue;
      const d = Math.hypot(p.x - item.sw.x, p.z - item.sw.z);
      if (d < item.sw.radius + p.radius * 0.5 && Math.abs(p.y - item.sw.y) < 0.7) {
        item.sw.pressed = true;
        item.btn.position.y = 0.08;
        item.btnMat.color.setHex(0x5ef2d6);
        item.btnMat.emissive.setHex(0x2ec4b6);
        sound.switchClick();
        this._spawnBurst(item.sw.x, item.sw.y + 0.4, item.sw.z, 0x5ef2d6, 16, 5.2);
        this._popText(item.sw.x, item.sw.y + 1.4, item.sw.z, 'BRIDGE OPEN!', 'gold');

        // Reveal hidden shortcut bridge platform!
        for (const pm of this.platformMeshes) {
          if (pm.plat.hiddenBySwitchId === item.sw.id) {
            pm.plat.box.active = true;
            pm.mesh.visible = true;
            this._spawnBurst(pm.plat.cx, pm.plat.topY + 0.3, pm.plat.cz, 0xffe066, 16, 5.0);
          }
        }
      }
    }
  }

  _updateHazards(dt) {
    const p = this.player;
    for (const item of this.hazardItems) {
      const hz = item.hz;
      if (hz.type === 'spinner') {
        hz.angle += hz.speed * dt;
        item.barPivot.rotation.y = hz.angle;
        // Distance from player to spinning bar line segment
        const bx = Math.cos(hz.angle);
        const bz = -Math.sin(hz.angle);
        const relX = p.x - hz.x;
        const relZ = p.z - hz.z;
        const proj = clamp(relX * bx + relZ * bz, -hz.length / 2, hz.length / 2);
        const cx = hz.x + bx * proj;
        const cz = hz.z + bz * proj;
        const dist = Math.hypot(p.x - cx, p.z - cz);
        if (dist < p.radius + 0.24 && p.y < hz.y + 0.92 && p.y + p.height > hz.y + 0.15) {
          const len = Math.max(0.01, Math.hypot(relX, relZ));
          this._damagePlayer(1, relX / len, relZ / len);
        }
      } else if (hz.type === 'spikes') {
        const cycle = (this.time + hz.phase) % 3.2;
        let spikeY = -0.6;
        let warn = 0;
        item.active = false;
        if (cycle > 1.3 && cycle <= 1.85) {
          warn = 0.55; // Yellow telegraph!
          spikeY = -0.45;
        } else if (cycle > 1.85 && cycle <= 2.65) {
          spikeY = 0;
          item.active = true;
          warn = 0.8;
        }
        item.spikesGroup.position.y = lerp(item.spikesGroup.position.y, spikeY, clamp(18 * dt, 0, 1));
        item.plateMat.emissive.setHex(item.active ? 0xff3344 : 0xffaa00);
        item.plateMat.emissiveIntensity = warn;

        if (item.active) {
          const half = hz.size / 2 + p.radius * 0.4;
          if (
            Math.abs(p.x - hz.x) < half &&
            Math.abs(p.z - hz.z) < half &&
            p.y < hz.y + 0.8 &&
            p.y + p.height > hz.y
          ) {
            const dx = p.x - hz.x;
            const dz = p.z - hz.z;
            const len = Math.max(0.01, Math.hypot(dx, dz));
            this._damagePlayer(1, dx / len, dz / len);
          }
        }
      }
    }
  }

  _updatePickupsVisual(dt) {
    for (const item of this.pickupItems) {
      if (item.collected) continue;
      item.mesh.rotation.y += dt * (item.type === 'powerup' ? 2.1 : 2.6);
      item.mesh.position.y = item.baseY + Math.sin(this.time * 3.1 + item.bobOffset) * 0.2;
    }
  }

  _updatePickups(dt) {
    const p = this.player;
    const magnetR = this.buffs.magnet > 0 ? Math.max(7.8, this.stats.magnetRadius * 2.4) : this.stats.magnetRadius;

    for (const item of this.pickupItems) {
      if (item.collected) continue;
      item.mesh.rotation.y += dt * (item.type === 'powerup' ? 2.2 : 2.7);
      const bob = Math.sin(this.time * 3.2 + item.bobOffset) * 0.2;
      item.mesh.position.y = item.baseY + bob;

      const dx = p.x - item.x;
      const dy = p.y + 0.6 - item.mesh.position.y;
      const dz = p.z - item.z;
      const dist = Math.hypot(dx, dy, dz);

      if ((item.type === 'coin' || item.type === 'star') && dist < magnetR) {
        const pull = clamp(12 * dt, 0, 1);
        item.x = lerp(item.x, p.x, pull);
        item.baseY = lerp(item.baseY, p.y + 0.65, pull);
        item.z = lerp(item.z, p.z, pull);
        item.mesh.position.set(item.x, item.baseY, item.z);
      }

      if (dist < 1.05) {
        item.collected = true;
        item.mesh.visible = false;
        if (item.type === 'coin') {
          sound.coin();
          store.addCoins(1);
          this._addScore(item.value);
          this._grantXp(item.xp);
          this._spawnBurst(item.x, item.mesh.position.y, item.z, 0xffe066, 6, 3.2);
        } else if (item.type === 'star') {
          sound.coin();
          store.addCoins(5);
          this._addScore(item.value);
          this._grantXp(item.xp);
          this._spawnBurst(item.x, item.mesh.position.y, item.z, 0x7ef7ff, 12, 4.6);
          this._popText(item.x, item.mesh.position.y + 0.7, item.z, `+${item.value}`, 'gold');
        } else if (item.type === 'heart') {
          sound.powerup();
          this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 1);
          this._grantXp(item.xp);
          this._spawnBurst(item.x, item.mesh.position.y, item.z, 0xff5e7e, 12, 4.4);
          this._popText(item.x, item.mesh.position.y + 0.7, item.z, '+1 HP', 'heal');
        } else if (item.type === 'powerup') {
          const info = POWERUPS[item.powerId] || POWERUPS.giant;
          this.buffs[info.id] = info.duration;
          sound.powerup();
          this._grantXp(item.xp);
          this._addScore(75);
          this._spawnBurst(item.x, item.mesh.position.y, item.z, info.color, 18, 6.0);
          this._popText(item.x, item.mesh.position.y + 0.9, item.z, info.name.toUpperCase() + '!', 'big');
        }
        this._emitHud();
      }
    }
  }

  _updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemyItems) {
      if (!e.alive) continue;

      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.visual.mat.emissive.setHex(0xffffff);
        e.visual.mat.emissiveIntensity = 0.75;
      } else {
        e.visual.mat.emissiveIntensity = 0;
      }

      const toPx = p.x - e.x;
      const toPz = p.z - e.z;
      const distXZ = Math.hypot(toPx, toPz);

      if (e.type === 'imp') {
        // Floating winged imp hovers & fires dodgeable seeds at Stage 3+
        e.x += Math.sin(this.time * 1.4 + e.homeY) * dt * 2.2;
        e.y = e.homeY + Math.sin(this.time * 3.1 + e.patrolMinX) * 0.42;
        e.x = clamp(e.x, e.patrolMinX, e.patrolMaxX);
        if (e.visual.wingL && e.visual.wingR) {
          const flap = Math.sin(this.time * 18) * 0.55;
          e.visual.wingL.rotation.z = flap;
          e.visual.wingR.rotation.z = -flap;
        }
        e.visual.root.rotation.y = Math.atan2(toPx, toPz);
        if (e.canShoot && distXZ < 13) {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) {
            e.shootTimer = 2.6;
            const len = Math.max(0.01, distXZ);
            this._spawnProjectile(e.x, e.y + 0.35, e.z, (toPx / len) * 6.5, (p.y + 0.5 - e.y) * 0.5, (toPz / len) * 6.5);
          }
        }
      } else {
        // Grounded enemies use full solid AABB physics so they never go through walls!
        const chaseRange = e.type === 'boss' ? 14 : 6.8;
        let moveSpeed = e.type === 'beetle' ? 3.2 : e.type === 'boss' ? 2.6 : 2.3;
        if (distXZ < chaseRange && Math.abs(p.y - e.y) < 3.5) {
          const len = Math.max(0.01, distXZ);
          e.vx = lerp(e.vx, (toPx / len) * moveSpeed, clamp(5 * dt, 0, 1));
          e.vz = lerp(e.vz, (toPz / len) * moveSpeed, clamp(5 * dt, 0, 1));
          e.visual.root.rotation.y = Math.atan2(toPx, toPz);
        } else {
          e.vx = lerp(e.vx, e.dir * 2.0, clamp(4 * dt, 0, 1));
          e.vz = lerp(e.vz, 0, clamp(4 * dt, 0, 1));
          if (e.x <= e.patrolMinX) e.dir = 1;
          if (e.x >= e.patrolMaxX) e.dir = -1;
          e.visual.root.rotation.y = e.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }

        // Cute angry hop!
        e.hopTimer -= dt;
        if (e.grounded && e.hopTimer <= 0) {
          e.vy = e.type === 'boss' ? 9.5 : 6.2;
          e.hopTimer = e.type === 'boss' ? 2.2 : 1.1 + Math.random() * 0.8;
        }

        e.vy = Math.max(PHYSICS.MAX_FALL, e.vy - PHYSICS.GRAVITY * dt);
        moveEntityWithCollisions(e, this.stage.solids, dt, { stepUp: 0.1 });

        // Clamp strictly inside home island patrol bounds so they don't suicide off ledges
        e.x = clamp(e.x, e.patrolMinX, e.patrolMaxX);
        e.z = clamp(e.z, e.patrolMinZ, e.patrolMaxZ);

        // Mini-boss shockwave ring when slamming down!
        if (e.type === 'boss') {
          e.bossTimer -= dt;
          if (e.bossTimer <= 0 && e.grounded) {
            e.bossTimer = 3.2;
            this._spawnShockwave(e.x, e.y + 0.12, e.z);
          }
        }
      }

      e.visual.root.position.set(e.x, e.y, e.z);
      const bobScale = 1 + Math.sin(this.time * 8 + e.homeY) * 0.06;
      e.visual.body.scale.set(1 / Math.sqrt(bobScale), bobScale, 1 / Math.sqrt(bobScale));

      // Check Player vs Enemy interaction (Stomp KO OR Hurt Player!)
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      const minDist = p.radius + e.radius;
      if (d < minDist && p.y < e.y + e.height && p.y + p.height > e.y) {
        const isStomp = p.vy < -0.5 && p.y >= e.y + e.height * 0.42;
        if (isStomp) {
          p.vy = PHYSICS.STOMP_BOUNCE_VEL;
          p.jumpsUsed = 1;
          p.squashY = 1.32;
          p.squashXZ = 0.78;
          this._hitEnemy(e, e.type === 'boss' ? 2 : Math.max(1, this.stats.swordDmg), 0, 0, true);
        } else {
          const len = Math.max(0.01, d);
          this._damagePlayer(e.damage, (p.x - e.x) / len, (p.z - e.z) / len);
        }
      }
    }
  }

  _spawnProjectile(x, y, z, vx, vy, vz) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xff2244,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.projectiles.push({ x, y, z, vx, vy, vz, life: 3.5, mesh });
  }

  _spawnShockwave(x, y, z) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff595e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.05, 28), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.shockwaves.push({ x, y, z, r: 0.8, speed: 6.2, maxR: 7.5, mesh, mat, hit: false });
    this._addShake(0.25, 0.2);
  }

  _updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      if (Math.hypot(p.x - pr.x, p.y + 0.6 - pr.y, p.z - pr.z) < 0.7) {
        this._damagePlayer(1, Math.sign(pr.vx), Math.sign(pr.vz));
        pr.life = 0;
      }
      if (pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += sw.speed * dt;
      sw.mesh.scale.setScalar(sw.r);
      sw.mat.opacity = clamp(1 - sw.r / sw.maxR, 0, 0.9);
      const d = Math.hypot(p.x - sw.x, p.z - sw.z);
      if (!sw.hit && Math.abs(d - sw.r) < 0.55 && p.y < sw.y + 0.65) {
        sw.hit = true;
        this._damagePlayer(1, (p.x - sw.x) / Math.max(0.1, d), (p.z - sw.z) / Math.max(0.1, d));
      }
      if (sw.r >= sw.maxR) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.material.opacity = clamp(pt.life / pt.maxLife, 0, 1);
      pt.mesh.scale.setScalar(clamp(pt.life / pt.maxLife, 0.1, 1));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  _updateGoalVisual(dt) {
    if (!this.goalVisual) return;
    this.goalVisual.swirlRing.rotation.z += dt * 1.4;
    const pulse = 1 + Math.sin(this.time * 4) * 0.04;
    this.goalVisual.portalDisc.scale.setScalar(pulse);
  }

  _checkGoalReached() {
    const g = this.stage.goal;
    if (g.lockedByBoss) return;
    const p = this.player;
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < g.radius && Math.abs(p.y - g.y) < 2.2) {
      sound.stageClear();
      const bonus = 150 + this.stageNum * 50;
      const coinBonus = 20 + this.stageNum * 5;
      const stars =
        1 + (this.stats.hp >= this.stats.maxHp ? 1 : 0) + (this.stageKos >= 2 ? 1 : 0);
      store.addCoins(coinBonus);
      store.recordStageClear(this.stageNum, this.score + bonus, Math.min(3, stars));
      this.stageKos = 0;

      this._addScore(bonus);
      this._grantXp(55 + this.stageNum * 12);
      this._spawnBurst(g.x, g.y + 1.6, g.z, 0xffe066, 28, 7.5);
      this._popText(g.x, g.y + 2.7, g.z, `STAGE CLEAR +${coinBonus}🪙`, 'big');
      // Age-compliant post-stage interstitial hook (no-op while adsEnabled is false or adsRemoved)
      store.maybeShowInterstitial(this.stageNum).catch(() => {});
      if (this.mode === 'playing') {
        this.mode = 'stageclear';
        this.stageClearTimer = 1.25;
      }
      this._emitHud();
    }
  }

  _showStageBanner() {
    this.cb.onBanner?.(this.stageNum, this.stage.biome.name, this.stage.isBossStage);
  }

  _emitHud() {
    const boss = this.enemyItems.find((e) => e.type === 'boss' && e.alive) || null;
    const p = this.player;
    const g = this.stage.goal;
    const distM = Math.max(0, Math.round(Math.hypot(g.x - p.x, g.z - p.z)));
    const goalAngleWorld = Math.atan2(g.x - p.x, -(g.z - p.z));
    const goalArrowDeg = ((goalAngleWorld + this.camYaw) * 180) / Math.PI;

    this.cb.onHudUpdate?.({
      hp: this.stats.hp,
      maxHp: this.stats.maxHp,
      level: this.level,
      xp: this.xp,
      xpNeeded: this.xpNeeded,
      stage: this.stageNum,
      score: this.score,
      kos: this.kos,
      walletCoins: store.walletCoins,
      inventory: { ...store.inventory },
      buffs: { ...this.buffs },
      dashCdRatio: clamp(p.dashCdTimer / this.stats.dashCooldown, 0, 1),
      boss: boss ? { name: boss.name, hp: boss.hp, maxHp: boss.maxHp } : null,
      goalDist: distM,
      goalArrowDeg,
      goalLocked: g.lockedByBoss,
      bestStage: this.bestStage,
      bestScore: this.bestScore,
    });
  }

  _updateCamera(dt) {
    this.camYaw = lerp(this.camYaw, this.camYawTarget, clamp(8 * dt, 0, 1));
    const p = this.player;

    if (this.mode === 'stageselect') {
      const portrait = this.camera.aspect < 0.85;
      const targetPos = new THREE.Vector3(0, portrait ? 3.2 : 2.6, portrait ? 10.6 : 8.4);
      this.camPos.lerp(targetPos, clamp(6 * dt, 0, 1));
      this.camLook.lerp(new THREE.Vector3(0, 0.25, 0), clamp(7 * dt, 0, 1));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.sunLight.position.set(10, 18, 12);
      this.sunLight.target.position.set(0, 0, 0);
      this.skyMesh.position.copy(this.camera.position);
      return;
    }

    if (this.mode === 'title') {
      const dist = 5.4;
      const targetPos = new THREE.Vector3(
        Math.sin(this.camYaw) * dist,
        2.05,
        2.2 + Math.cos(this.camYaw) * dist
      );
      this.camPos.lerp(targetPos, clamp(4 * dt, 0, 1));
      // Frame Mochi cleanly in the upper-middle viewport above the bottom title card!
      this.camLook.lerp(new THREE.Vector3(0, -0.68, 2.0), clamp(5 * dt, 0, 1));
    } else {
      const portrait = this.camera.aspect < 0.85;
      const dist = portrait ? 11.4 : 10.2;
      const height = portrait ? 8.2 : 7.2;
      const desiredPos = new THREE.Vector3(
        p.x + Math.sin(this.camYaw) * dist,
        p.y + height,
        p.z + Math.cos(this.camYaw) * dist
      );
      const desiredLook = new THREE.Vector3(
        p.x - Math.sin(this.camYaw) * 1.4,
        p.y + 1.05,
        p.z - Math.cos(this.camYaw) * 1.4
      );

      // Camera anti-occlusion: lift above any solid island wall between camera and player!
      if (this.stage) {
        const margin = 0.75;
        for (let i = 0; i < this.stage.solids.length; i++) {
          const b = this.stage.solids[i];
          if (!b.active) continue;
          if (
            desiredPos.x > b.minX - margin &&
            desiredPos.x < b.maxX + margin &&
            desiredPos.z > b.minZ - margin &&
            desiredPos.z < b.maxZ + margin &&
            desiredPos.y > b.minY - margin &&
            desiredPos.y < b.maxY + 1.35
          ) {
            desiredPos.y = b.maxY + 2.1;
          }
        }
      }

      this.camPos.lerp(desiredPos, clamp(7.5 * dt, 0, 1));
      this.camLook.lerp(desiredLook, clamp(9.5 * dt, 0, 1));
    }

    // Apply subtle impact screen shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() - 0.5) * 2 * this.shakeAmp;
      sy = (Math.random() - 0.5) * 2 * this.shakeAmp;
    } else {
      this.shakeAmp = 0;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    // Keep shadow frustum locked smoothly around Mochi for crisp mobile shadows!
    this.sunLight.position.set(p.x + 14, p.y + 24, p.z + 14);
    this.sunLight.target.position.set(p.x, p.y, p.z);
    this.skyMesh.position.copy(this.camera.position);
  }

  _loop = (now) => {
    const rawDt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.accum = Math.min(PHYSICS.MAX_ACCUM, this.accum + rawDt);
    while (this.accum >= PHYSICS.FIXED_DT) {
      this._stepSimulation(PHYSICS.FIXED_DT);
      this.accum -= PHYSICS.FIXED_DT;
    }

    this._updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);

    // Throttle HUD DOM updates slightly for silky Android frame pacing
    if (this.mode === 'playing' && (!this._lastHud || now - this._lastHud > 75)) {
      this._lastHud = now;
      this._emitHud();
    }

    this._raf = requestAnimationFrame(this._loop);
  };
}
