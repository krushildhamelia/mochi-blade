// Infinite deterministic procedural stage generator.
// Enforces physics reachability bounds so every gap, terrace, and obstacle is completable.

import {
  BIOMES,
  POWERUPS,
  getJumpMetrics,
  mulberry32,
  pick,
  randInt,
  randRange,
} from './constants.js';
import { makeBox } from './physics.js';

export function generateStage(stageNum, playerStats = {}) {
  const seed = (stageNum * 2654435761 + 1013904223) >>> 0;
  const rng = mulberry32(seed);
  const biome = BIOMES[(stageNum - 1) % BIOMES.length];
  const isBossStage = stageNum % 3 === 0;

  const metrics = getJumpMetrics(playerStats.runSpeed, playerStats.jumpVel);
  const scale = 1 + (stageNum - 1) * 0.14;
  const segmentCount = Math.min(13, 6 + Math.floor(stageNum * 0.9));

  const solids = []; // solid AABBs for physics + rendering
  const platforms = []; // visual metadata + moving platform configs
  const crates = [];
  const mushrooms = [];
  const pickups = [];
  const hazards = [];
  const switches = [];
  const enemies = [];
  const decorations = [];

  let cursorX = 0;
  let cursorY = 0;
  let cursorZ = 0;
  let minY = 0;

  function addPlatform(cx, topY, cz, w, d, opts = {}) {
    const thickness = opts.thickness ?? 2.4;
    const bottomY = topY - thickness;
    const box = makeBox(cx, bottomY, cz, w, thickness, d, {
      kind: opts.kind ?? 'platform',
      platformId: platforms.length,
    });
    solids.push(box);
    const plat = {
      id: platforms.length,
      box,
      cx,
      topY,
      cz,
      w,
      d,
      thickness,
      kind: opts.kind ?? 'platform',
      moveAxis: opts.moveAxis ?? null,
      moveAmp: opts.moveAmp ?? 0,
      moveSpeed: opts.moveSpeed ?? 1,
      movePhase: opts.movePhase ?? 0,
      originX: cx,
      originBottomY: bottomY,
      originZ: cz,
      hiddenBySwitchId: opts.hiddenBySwitchId ?? null,
    };
    if (plat.hiddenBySwitchId !== null) {
      box.active = false;
    }
    platforms.push(plat);
    minY = Math.min(minY, bottomY);
    return plat;
  }

  function addCoinArc(startX, startY, startZ, endX, endY, endZ, count = 4, arcH = 1.6) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      pickups.push({
        type: 'coin',
        x: startX + (endX - startX) * t,
        y: startY + (endY - startY) * t + Math.sin(t * Math.PI) * arcH,
        z: startZ + (endZ - startZ) * t,
        value: 10 + stageNum * 2,
        xp: 12,
      });
    }
  }

  function addCrate(x, y, z, reward = 'coin') {
    const size = 1.05;
    const box = makeBox(x, y, z, size, size, size, { kind: 'crate' });
    solids.push(box);
    crates.push({
      x,
      y,
      z,
      size,
      box,
      reward,
      alive: true,
    });
  }

  function addWallObstacle(x, y, z, w, h, d) {
    const box = makeBox(x, y, z, w, h, d, { kind: 'wall' });
    solids.push(box);
    decorations.push({ type: 'wall', x, y, z, w, h, d });
  }

  function addPowerupOrb(x, y, z, forcedType = null) {
    const keys = Object.keys(POWERUPS);
    const id = forcedType || pick(rng, keys);
    pickups.push({
      type: 'powerup',
      powerId: id,
      x,
      y,
      z,
      xp: 25,
    });
  }

  function decorateIslandEdges(plat) {
    const hw = plat.w / 2 - 0.65;
    const hd = plat.d / 2 - 0.65;
    if (hw < 1.2 || hd < 1.2) return;
    // Fluffy low-poly trees or lanterns in corners (non-blocking visual charm)
    const count = randInt(rng, 1, Math.min(3, Math.floor((plat.w * plat.d) / 18)));
    for (let i = 0; i < count; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const tx = plat.cx + side * randRange(rng, hw * 0.65, hw * 0.92);
      const tz = plat.cz + randRange(rng, -hd * 0.72, hd * 0.72);
      decorations.push({
        type: rng() < 0.25 ? 'lantern' : 'tree',
        x: tx,
        y: plat.topY,
        z: tz,
        scale: randRange(rng, 0.78, 1.18),
      });
    }
    // Tiny flowers/grass tufts
    const flowerCount = randInt(rng, 2, 5);
    for (let i = 0; i < flowerCount; i++) {
      decorations.push({
        type: 'flower',
        x: plat.cx + randRange(rng, -hw, hw),
        y: plat.topY,
        z: plat.cz + randRange(rng, -hd, hd),
      });
    }
  }

  // --- 1. Start Safe Meadow Island ---
  const startW = 10.5;
  const startD = 10.5;
  const startPlat = addPlatform(0, 0, 0, startW, startD, { kind: 'start' });
  decorateIslandEdges(startPlat);

  // Welcome trail of coins + one friendly breakable crate with a powerup on Stage 1!
  addCoinArc(0, 1.1, -1.8, 0, 1.1, -4.4, 3, 0.6);
  addCrate(-3.0, 0, -2.5, stageNum === 1 ? 'powerup_giant' : 'powerup');
  addCrate(3.0, 0, -2.5, 'coin');

  cursorZ = -startD / 2;

  // --- 2. Chain of Validated Procedural Segments ---
  let prevPlat = startPlat;

  for (let i = 0; i < segmentCount; i++) {
    const roll = rng();
    // Safe physics-bounded gap along -Z
    const isStepping = i > 0 && roll < 0.2;
    const isMoving = i > 0 && roll >= 0.2 && roll < 0.36;
    const isSwitchBonus = i === Math.floor(segmentCount / 2) || (i > 1 && roll >= 0.36 && roll < 0.48);
    const isElevated = roll >= 0.48 && roll < 0.65;

    const lateralShift = i === 0 ? 0 : randRange(rng, -3.2, 3.2);
    const gap = randRange(
      rng,
      2.0,
      Math.min(isStepping ? metrics.safeGap * 0.85 : metrics.safeGap, 4.4)
    );
    let stepY = randRange(rng, -1.2, Math.min(metrics.safeStepUp, 1.7));

    if (isElevated) {
      stepY = randRange(rng, 1.9, 3.4); // Always accompanied by a bouncy mushroom!
      mushrooms.push({
        x: prevPlat.cx,
        y: prevPlat.topY,
        z: prevPlat.cz - prevPlat.d / 2 + 1.15,
        radius: 0.92,
      });
    }

    const nextW = isStepping ? randRange(rng, 4.2, 5.4) : randRange(rng, 7.2, 10.6);
    const nextD = isStepping ? randRange(rng, 4.2, 5.2) : randRange(rng, 7.5, 11.2);
    const nextX = prevPlat.cx + lateralShift * (isMoving ? 0.45 : 0.75);
    const nextY = Math.max(-4, Math.min(10, prevPlat.topY + stepY));
    const nextZ = cursorZ - gap - nextD / 2;

    // Coin arc guiding the player naturally across every jump!
    addCoinArc(
      prevPlat.cx,
      prevPlat.topY + 1.0,
      prevPlat.cz - prevPlat.d / 2 + 0.3,
      nextX,
      nextY + 1.0,
      nextZ + nextD / 2 - 0.3,
      isElevated ? 5 : 4,
      isElevated ? 3.1 : 1.7
    );

    let plat;
    if (isMoving) {
      plat = addPlatform(nextX, nextY, nextZ, Math.min(nextW, 5.6), Math.min(nextD, 5.6), {
        kind: 'moving',
        thickness: 1.0,
        moveAxis: rng() < 0.65 ? 'x' : 'y',
        moveAmp: randRange(rng, 1.8, 3.2),
        moveSpeed: randRange(rng, 0.95, 1.45 + Math.min(0.6, stageNum * 0.08)),
        movePhase: rng() * Math.PI * 2,
      });
    } else {
      plat = addPlatform(nextX, nextY, nextZ, nextW, nextD);
      decorateIslandEdges(plat);
    }

    // Populate non-moving platforms with interactive gameplay elements
    if (!isMoving && !isStepping) {
      // Optional solid waist/jumpable wall hurdle in middle (leaving wide side paths!)
      if (rng() < 0.45 && nextW >= 7.8) {
        const wallW = randRange(rng, 2.2, 3.4);
        const wallH = randRange(rng, 1.15, 1.9);
        const wallX = nextX + randRange(rng, -1.2, 1.2);
        addWallObstacle(wallX, nextY, nextZ, wallW, wallH, 1.1);
        pickups.push({
          type: 'star',
          x: wallX,
          y: nextY + wallH + 1.15,
          z: nextZ,
          value: 35 + stageNum * 5,
          xp: 28,
        });
      }

      // Breakable crates
      const crateCount = randInt(rng, 1, 2);
      for (let c = 0; c < crateCount; c++) {
        const side = c === 0 ? -1 : 1;
        const cx = nextX + side * (nextW * 0.3);
        const cz = nextZ + randRange(rng, -nextD * 0.25, nextD * 0.25);
        const rewardRoll = rng();
        const reward =
          rewardRoll < 0.28 ? 'powerup' : rewardRoll < 0.44 ? 'heart' : 'coin';
        addCrate(cx, nextY, cz, reward);
      }

      // Hazards (scale up gently with stage)
      if (i >= 1 && rng() < Math.min(0.75, 0.3 + stageNum * 0.08)) {
        if (rng() < 0.55) {
          // Spinning striped bumper log
          hazards.push({
            type: 'spinner',
            x: nextX + randRange(rng, -1.4, 1.4),
            y: nextY,
            z: nextZ + randRange(rng, -1.2, 1.2),
            length: randRange(rng, 2.6, 3.6),
            speed: randRange(rng, 1.5, 2.3) * (rng() < 0.5 ? 1 : -1) * Math.min(1.5, 0.9 + stageNum * 0.07),
            angle: rng() * Math.PI * 2,
          });
        } else {
          // Telegraphed pop-up spike tile
          hazards.push({
            type: 'spikes',
            x: nextX + randRange(rng, -1.6, 1.6),
            y: nextY,
            z: nextZ + randRange(rng, -1.4, 1.4),
            size: 1.8,
            phase: rng() * Math.PI * 2,
          });
        }
      }

      // Enemies (anti-players!)
      const enemyCount = Math.min(3, 1 + Math.floor((stageNum + i) / 4));
      for (let e = 0; e < enemyCount; e++) {
        const er = rng();
        let etype = 'blob';
        if (stageNum >= 2 && er > 0.56 && er <= 0.82) etype = 'beetle';
        else if (stageNum >= 2 && er > 0.82) etype = 'imp';
        const ex = nextX + randRange(rng, -nextW * 0.28, nextW * 0.28);
        const ez = nextZ + randRange(rng, -nextD * 0.24, nextD * 0.24);
        enemies.push({
          type: etype,
          x: ex,
          y: etype === 'imp' ? nextY + 2.1 : nextY,
          z: ez,
          patrolMinX: nextX - nextW / 2 + 0.9,
          patrolMaxX: nextX + nextW / 2 - 0.9,
          patrolMinZ: nextZ - nextD / 2 + 0.9,
          patrolMaxZ: nextZ + nextD / 2 - 0.9,
          homeY: etype === 'imp' ? nextY + 2.1 : nextY,
          maxHp:
            etype === 'beetle'
              ? Math.round(2 * Math.min(2.2, 0.85 + scale * 0.25))
              : Math.round(1 + Math.floor((stageNum - 1) / 3)),
          damage: 1,
          xp: etype === 'beetle' ? 42 : etype === 'imp' ? 48 : 28,
          score: etype === 'beetle' ? 90 : etype === 'imp' ? 110 : 60,
          canShoot: etype === 'imp' && stageNum >= 3,
        });
      }

      // Optional Pressure Switch + Secret Treasure Bridge!
      if (isSwitchBonus) {
        const switchId = switches.length;
        const side = rng() < 0.5 ? -1 : 1;
        switches.push({
          id: switchId,
          x: nextX + side * (nextW * 0.32),
          y: nextY,
          z: nextZ + nextD * 0.16,
          pressed: false,
          radius: 0.72,
        });
        const bridgeX = nextX + side * (nextW / 2 + 2.1);
        addPlatform(bridgeX, nextY, nextZ, 3.8, 2.8, {
          kind: 'bridge',
          thickness: 0.7,
          hiddenBySwitchId: switchId,
        });
        const treasureX = bridgeX + side * 4.4;
        const treasurePlat = addPlatform(treasureX, nextY + 0.4, nextZ, 5.2, 5.2, {
          kind: 'bonus',
        });
        addPowerupOrb(treasurePlat.cx, treasurePlat.topY + 1.1, treasurePlat.cz);
        addCoinArc(
          treasurePlat.cx - 1.4,
          treasurePlat.topY + 1.0,
          treasurePlat.cz - 1.4,
          treasurePlat.cx + 1.4,
          treasurePlat.topY + 1.0,
          treasurePlat.cz + 1.4,
          3,
          0.9
        );
      }
    } else if (isStepping) {
      // Stepping island gets a sweet star crystal reward
      pickups.push({
        type: 'star',
        x: nextX,
        y: nextY + 1.25,
        z: nextZ,
        value: 25 + stageNum * 4,
        xp: 22,
      });
    }

    prevPlat = plat;
    cursorX = nextX;
    cursorY = nextY;
    cursorZ = nextZ - nextD / 2;
  }

  // --- 3. Final Goal Shrine Courtyard (with Mini-Boss every 3rd stage!) ---
  const finalGap = 2.8;
  const finalW = isBossStage ? 14.5 : 10.5;
  const finalD = isBossStage ? 14.5 : 10.5;
  const finalX = prevPlat.cx;
  const finalY = prevPlat.topY;
  const finalZ = cursorZ - finalGap - finalD / 2;

  addCoinArc(
    prevPlat.cx,
    prevPlat.topY + 1.0,
    prevPlat.cz - prevPlat.d / 2 + 0.3,
    finalX,
    finalY + 1.1,
    finalZ + finalD / 2 - 0.5,
    4,
    1.6
  );

  const goalPlat = addPlatform(finalX, finalY, finalZ, finalW, finalD, { kind: 'goal' });
  decorateIslandEdges(goalPlat);

  if (isBossStage) {
    // Mini-boss King Grump guards the Shrine Portal!
    enemies.push({
      type: 'boss',
      name: `King Grump ${Math.floor(stageNum / 3)}`,
      x: finalX,
      y: finalY,
      z: finalZ + 1.4,
      patrolMinX: finalX - finalW / 2 + 1.8,
      patrolMaxX: finalX + finalW / 2 - 1.8,
      patrolMinZ: finalZ - finalD / 2 + 1.8,
      patrolMaxZ: finalZ + finalD / 2 - 1.8,
      homeY: finalY,
      maxHp: 5 + Math.floor(stageNum * 1.1),
      damage: 1,
      xp: 160 + stageNum * 25,
      score: 450 + stageNum * 80,
      canShoot: false,
    });
    // Helpful heart & powerup crate in arena corners
    addCrate(finalX - 4.8, finalY, finalZ + 4.2, 'heart');
    addCrate(finalX + 4.8, finalY, finalZ + 4.2, 'powerup_shield');
  }

  const goal = {
    x: finalX,
    y: finalY,
    z: finalZ - finalD * 0.25,
    radius: 1.55,
    lockedByBoss: isBossStage,
  };

  return {
    stageNum,
    biome,
    isBossStage,
    spawn: { x: 0, y: 0.2, z: 2.2 },
    killY: minY - 11,
    solids,
    platforms,
    crates,
    mushrooms,
    pickups,
    hazards,
    switches,
    enemies,
    decorations,
    goal,
  };
}
