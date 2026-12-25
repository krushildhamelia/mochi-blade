// Procedural cute 3D Mochi hero, Cloudblade sword + slash arc, and enemy meshes.

import * as THREE from 'three';

function makeToonMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

export function createMochiHero() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const creamMat = makeToonMat(0xfff5e4, { roughness: 0.58 });
  const tummyMat = makeToonMat(0xffffff, { roughness: 0.65 });
  const earInnerMat = makeToonMat(0xffa6b8, { roughness: 0.6 });
  const cheekMat = makeToonMat(0xff8fa3, { roughness: 0.5, emissive: 0xff6b8b, emissiveIntensity: 0.12 });
  const eyeMat = makeToonMat(0x211b2e, { roughness: 0.18, metalness: 0.25 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const footMat = makeToonMat(0x523c35, { roughness: 0.72 });
  const scarfMat = makeToonMat(0xff5e6c, { roughness: 0.65 });
  const scarfGoldMat = makeToonMat(0xffd166, { roughness: 0.45, metalness: 0.3 });
  const leafMat = makeToonMat(0x4fd17b, { roughness: 0.55 });
  const stemMat = makeToonMat(0x6e4f3a, { roughness: 0.8 });

  // Soft plump rounded body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 18), creamMat);
  torso.scale.set(1.02, 0.94, 0.96);
  torso.position.y = 0.54;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Cute round belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 14), tummyMat);
  belly.scale.set(1.0, 0.88, 0.5);
  belly.position.set(0, 0.45, 0.31);
  bodyPivot.add(belly);

  // Head / ears crown slight puff
  const earGroupL = new THREE.Group();
  earGroupL.position.set(-0.27, 0.88, 0.02);
  earGroupL.rotation.z = 0.36;
  const earOuterL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 14), creamMat);
  earOuterL.position.y = 0.12;
  earOuterL.castShadow = true;
  const earInnerL = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.21, 10), earInnerMat);
  earInnerL.position.set(0, 0.1, 0.07);
  earGroupL.add(earOuterL, earInnerL);
  bodyPivot.add(earGroupL);

  const earGroupR = new THREE.Group();
  earGroupR.position.set(0.27, 0.88, 0.02);
  earGroupR.rotation.z = -0.36;
  const earOuterR = earOuterL.clone();
  const earInnerR = earInnerL.clone();
  earGroupR.add(earOuterR, earInnerR);
  bodyPivot.add(earGroupR);

  // Cute sprouting leaf on top of Mochi's head!
  const leafGroup = new THREE.Group();
  leafGroup.position.set(0, 0.96, 0);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.18, 8), stemMat);
  stem.position.y = 0.08;
  stem.rotation.z = -0.14;
  const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), leafMat);
  leaf1.scale.set(1.35, 0.32, 0.72);
  leaf1.position.set(0.11, 0.17, 0);
  leaf1.rotation.z = 0.28;
  leaf1.castShadow = true;
  const leaf2 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), leafMat);
  leaf2.scale.set(1.2, 0.3, 0.68);
  leaf2.position.set(-0.08, 0.14, 0.03);
  leaf2.rotation.z = -0.35;
  leafGroup.add(stem, leaf1, leaf2);
  bodyPivot.add(leafGroup);

  // Glossy expressive eyes + catchlights
  const eyeGeo = new THREE.SphereGeometry(0.072, 12, 10);
  const shineGeo = new THREE.SphereGeometry(0.026, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.16, 0.63, 0.4);
  eyeL.scale.set(0.95, 1.15, 0.65);
  const shineL = new THREE.Mesh(shineGeo, shineMat);
  shineL.position.set(-0.02, 0.028, 0.055);
  eyeL.add(shineL);

  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.16, 0.63, 0.4);
  eyeR.scale.set(0.95, 1.15, 0.65);
  const shineR = new THREE.Mesh(shineGeo, shineMat);
  shineR.position.set(-0.02, 0.028, 0.055);
  eyeR.add(shineR);
  bodyPivot.add(eyeL, eyeR);

  // Tiny happy cat smile (torus arc) & tiny dot nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), cheekMat);
  nose.scale.set(1.2, 0.85, 0.7);
  nose.position.set(0, 0.56, 0.435);
  bodyPivot.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.015, 8, 14, Math.PI),
    eyeMat
  );
  smile.position.set(0, 0.535, 0.425);
  smile.rotation.x = Math.PI;
  bodyPivot.add(smile);

  // Rosy cheeks
  const cheekGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
  cheekL.scale.set(1.2, 0.72, 0.42);
  cheekL.position.set(-0.27, 0.54, 0.34);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.27;
  bodyPivot.add(cheekL, cheekR);

  // Cozy coral scarf + clasp + swaying tail ribbon
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.08, 10, 22), scarfMat);
  scarfRing.rotation.x = Math.PI / 2 + 0.08;
  scarfRing.position.set(0, 0.36, 0.02);
  scarfRing.castShadow = true;
  bodyPivot.add(scarfRing);

  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), scarfGoldMat);
  clasp.position.set(0, 0.35, 0.39);
  bodyPivot.add(clasp);

  const scarfTail1 = new THREE.Group();
  scarfTail1.position.set(-0.08, 0.35, -0.36);
  const tailSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.3), scarfMat);
  tailSeg1.position.set(0, 0, -0.14);
  tailSeg1.castShadow = true;
  const scarfTail2 = new THREE.Group();
  scarfTail2.position.set(0, 0, -0.26);
  const tailSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.28), scarfMat);
  tailSeg2.position.set(0, -0.02, -0.13);
  tailSeg2.castShadow = true;
  scarfTail2.add(tailSeg2);
  scarfTail1.add(tailSeg1, scarfTail2);
  bodyPivot.add(scarfTail1);

  // Tiny fluffy tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), creamMat);
  tail.position.set(0, 0.32, -0.44);
  bodyPivot.add(tail);

  // Stubby animated feet
  const footGeo = new THREE.SphereGeometry(0.13, 12, 10);
  const footL = new THREE.Mesh(footGeo, footMat);
  footL.scale.set(0.95, 0.72, 1.32);
  footL.position.set(-0.18, 0.1, 0.05);
  footL.castShadow = true;
  const footR = footL.clone();
  footR.position.x = 0.18;
  bodyPivot.add(footL, footR);

  // Stubby animated arms
  const armGeo = new THREE.SphereGeometry(0.125, 12, 10);
  const armL = new THREE.Mesh(armGeo, creamMat);
  armL.scale.set(0.95, 0.85, 1.25);
  armL.position.set(-0.46, 0.44, 0.05);
  armL.castShadow = true;
  bodyPivot.add(armL);

  const armRGroup = new THREE.Group();
  armRGroup.position.set(0.46, 0.44, 0.05);
  const armR = new THREE.Mesh(armGeo, creamMat);
  armR.scale.set(0.95, 0.85, 1.25);
  armR.castShadow = true;
  armRGroup.add(armR);

  // Cute Cloudblade Sword held in right hand!
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.08, 0.04, 0.08);
  swordPivot.rotation.set(0.35, 0.15, -0.25);

  const hiltMat = makeToonMat(0x6e4736, { roughness: 0.7 });
  const guardMat = makeToonMat(0xffd166, { roughness: 0.35, metalness: 0.45 });
  const bladeMat = makeToonMat(0xe8fbff, {
    roughness: 0.2,
    metalness: 0.55,
    emissive: 0x62e8ff,
    emissiveIntensity: 0.38,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.26, 8), hiltMat);
  handle.rotation.x = Math.PI / 2;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), guardMat);
  pommel.position.z = -0.14;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.075), guardMat);
  guard.position.z = 0.14;
  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.78), bladeMat);
  bladeBody.position.z = 0.54;
  bladeBody.castShadow = true;
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), bladeMat);
  bladeTip.rotation.x = Math.PI / 2;
  bladeTip.rotation.y = Math.PI / 4;
  bladeTip.scale.set(1.0, 1.0, 0.38);
  bladeTip.position.z = 1.05;
  bladeTip.castShadow = true;

  swordPivot.add(handle, pommel, guard, bladeBody, bladeTip);
  armRGroup.add(swordPivot);
  bodyPivot.add(armRGroup);

  // Luminous slash arc ribbon (visible during attack swing)
  const slashGeo = new THREE.RingGeometry(0.75, 1.78, 22, 1, -Math.PI * 0.62, Math.PI * 1.24);
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0x9cf7ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.set(0, 0.56, 0.35);
  root.add(slashArc);

  // Orbiting Star Shield bubble (shown when shield power-up is active)
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.84, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0x62f5ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  shieldBubble.position.y = 0.58;
  shieldBubble.visible = false;
  root.add(shieldBubble);

  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.04, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
    })
  );
  shieldRing.rotation.x = Math.PI / 2.6;
  shieldBubble.add(shieldRing);

  // Blob ground contact shadow ring for super crisp depth perception during jumps!
  const shadowRing = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 20),
    new THREE.MeshBasicMaterial({
      color: 0x1b1530,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  shadowRing.rotation.x = -Math.PI / 2;

  let blinkTimer = 2.4;
  let blinkActive = 0;

  return {
    root,
    bodyPivot,
    shadowRing,
    slashArc,
    slashMat,
    bladeMat,
    swordPivot,
    shieldBubble,
    shieldRing,
    updateVisual(state, time, dt) {
      const {
        speedRatio,
        grounded,
        vy,
        squashY,
        squashXZ,
        slashTimer,
        slashDuration,
        comboStep,
        giantActive,
        shieldActive,
        turboActive,
        invulnTimer,
      } = state;

      // Invulnerability blink
      if (invulnTimer > 0) {
        bodyPivot.visible = Math.floor(invulnTimer * 18) % 2 === 0;
      } else {
        bodyPivot.visible = true;
      }

      // Squash & stretch spring
      bodyPivot.scale.set(squashXZ, squashY, squashXZ);

      // Cute eye blinking
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkActive = 0.13;
        blinkTimer = 2.2 + Math.random() * 2.8;
      }
      if (blinkActive > 0) {
        blinkActive -= dt;
        eyeL.scale.y = 0.18;
        eyeR.scale.y = 0.18;
      } else {
        const wide = !grounded && Math.abs(vy) > 4 ? 1.28 : 1.15;
        eyeL.scale.y = wide;
        eyeR.scale.y = wide;
      }

      // Run cycle / idle bounce
      if (grounded && speedRatio > 0.08) {
        const freq = 14 + (turboActive ? 5 : 0);
        const phase = time * freq;
        const bob = Math.abs(Math.sin(phase)) * 0.1 * speedRatio;
        bodyPivot.position.y = bob;
        footL.position.z = Math.sin(phase) * 0.24 * speedRatio;
        footL.position.y = 0.1 + Math.max(0, Math.cos(phase)) * 0.09 * speedRatio;
        footR.position.z = -Math.sin(phase) * 0.24 * speedRatio;
        footR.position.y = 0.1 + Math.max(0, -Math.cos(phase)) * 0.09 * speedRatio;
        armL.position.z = -Math.sin(phase) * 0.18 * speedRatio;
        bodyPivot.rotation.x = 0.12 * speedRatio;
        bodyPivot.rotation.z = Math.sin(phase * 0.5) * 0.07 * speedRatio;
        earGroupL.rotation.x = -0.2 * speedRatio + Math.sin(phase * 2) * 0.08;
        earGroupR.rotation.x = -0.2 * speedRatio - Math.sin(phase * 2) * 0.08;
        scarfTail1.rotation.x = 0.25 + 0.35 * speedRatio + Math.sin(phase) * 0.18;
        scarfTail2.rotation.x = Math.sin(phase - 0.8) * 0.26;
      } else if (!grounded) {
        bodyPivot.position.y = 0;
        footL.position.z = vy > 0 ? -0.1 : 0.12;
        footR.position.z = vy > 0 ? 0.12 : -0.1;
        footL.position.y = 0.08;
        footR.position.y = 0.08;
        bodyPivot.rotation.x = Math.max(-0.22, Math.min(0.22, -vy * 0.015));
        bodyPivot.rotation.z = 0;
        earGroupL.rotation.x = vy > 0 ? -0.35 : 0.25;
        earGroupR.rotation.x = vy > 0 ? -0.35 : 0.25;
        scarfTail1.rotation.x = vy > 0 ? -0.35 : 0.55;
        scarfTail2.rotation.x = vy > 0 ? -0.2 : 0.3;
      } else {
        // Cozy breathing idle
        bodyPivot.position.y = Math.sin(time * 3.2) * 0.025;
        footL.position.z = 0.05;
        footR.position.z = 0.05;
        footL.position.y = 0.1;
        footR.position.y = 0.1;
        armL.position.z = 0.05;
        bodyPivot.rotation.x = 0;
        bodyPivot.rotation.z = 0;
        earGroupL.rotation.x = Math.sin(time * 2.5) * 0.05;
        earGroupR.rotation.x = -Math.sin(time * 2.5) * 0.05;
        scarfTail1.rotation.x = 0.1 + Math.sin(time * 2.8) * 0.1;
        scarfTail2.rotation.x = Math.sin(time * 2.8 - 0.6) * 0.12;
      }

      leafGroup.rotation.z = Math.sin(time * 4.2) * 0.09;

      // Solar Blade power-up scaling & glow
      const swordScale = giantActive ? 1.85 : 1.0;
      swordPivot.scale.setScalar(swordScale);
      bladeMat.emissive.setHex(giantActive ? 0xffaa00 : 0x62e8ff);
      bladeMat.emissiveIntensity = giantActive ? 0.95 : 0.38;

      // Sword swing animation + slash arc ribbon
      if (slashTimer > 0) {
        const p = 1 - slashTimer / slashDuration;
        const swingDir = comboStep % 2 === 0 ? 1 : -1;
        const angle = (-1.7 + p * 3.4) * swingDir;
        armRGroup.rotation.y = angle;
        armRGroup.rotation.x = -0.35 + Math.sin(p * Math.PI) * 0.25;
        swordPivot.rotation.set(0.05, 0, -Math.PI * 0.1);
        slashArc.scale.setScalar(giantActive ? 1.55 : 1.08);
        slashArc.rotation.z = -angle * 0.35 + Math.PI * 0.5;
        slashMat.color.setHex(giantActive ? 0xffd166 : 0x9cf7ff);
        slashMat.opacity = Math.sin(p * Math.PI) * 0.85;
      } else {
        armRGroup.rotation.y = 0.1 + Math.sin(time * 3.2) * 0.05;
        armRGroup.rotation.x = 0;
        swordPivot.rotation.set(0.35, 0.15, -0.25);
        slashMat.opacity = 0;
      }

      // Shield bubble animation
      shieldBubble.visible = shieldActive;
      if (shieldActive) {
        shieldBubble.rotation.y = time * 1.4;
        shieldRing.rotation.z = time * 2.2;
        const pulse = 1 + Math.sin(time * 6) * 0.04;
        shieldBubble.scale.setScalar(pulse);
      }
    },
  };
}

export function createEnemyMesh(type) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (type === 'blob') {
    // Grumpy plum jelly hopper
    const mat = makeToonMat(0x7c4dff, { roughness: 0.42 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), mat);
    mesh.scale.set(1.08, 0.86, 1.02);
    mesh.position.y = 0.4;
    mesh.castShadow = true;
    body.add(mesh);

    // Angry brows + glowing eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
    const browMat = makeToonMat(0x2a1442, { roughness: 0.6 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMat);
    eyeL.position.set(-0.16, 0.46, 0.42);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.06), browMat);
    browL.position.set(-0.16, 0.56, 0.44);
    browL.rotation.z = -0.35;
    const browR = browL.clone();
    browR.position.x = 0.16;
    browR.rotation.z = 0.35;
    body.add(eyeL, eyeR, browL, browR);
    return { root, body, mat };
  }

  if (type === 'beetle') {
    // Armored spiky beetle
    const shellMat = makeToonMat(0x3a405a, { roughness: 0.45, metalness: 0.35 });
    const hornMat = makeToonMat(0xff6b6b, { roughness: 0.35, emissive: 0xff3344, emissiveIntensity: 0.25 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), shellMat);
    shell.scale.set(1.0, 0.78, 1.24);
    shell.position.y = 0.36;
    shell.castShadow = true;
    body.add(shell);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 10), hornMat);
    horn.position.set(0, 0.52, 0.54);
    horn.rotation.x = 0.9;
    horn.castShadow = true;
    body.add(horn);

    // Back spikes
    for (const sx of [-0.2, 0.2]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 8), hornMat);
      spike.position.set(sx, 0.72, -0.05);
      body.add(spike);
    }

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eyeL.position.set(-0.2, 0.38, 0.46);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2;
    body.add(eyeL, eyeR);
    return { root, body, mat: shellMat };
  }

  if (type === 'imp') {
    // Floating winged Sky Imp
    const mat = makeToonMat(0xff5e7e, { roughness: 0.48 });
    const wingMat = makeToonMat(0xffe0ec, { roughness: 0.55 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), mat);
    sphere.position.y = 0.44;
    sphere.castShadow = true;
    body.add(sphere);

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.28), wingMat);
    wingL.position.set(-0.48, 0.5, -0.05);
    wingL.castShadow = true;
    const wingR = wingL.clone();
    wingR.position.x = 0.48;
    body.add(wingL, wingR);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22162b });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eyeL.position.set(-0.14, 0.48, 0.34);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    body.add(eyeL, eyeR);
    return { root, body, mat, wingL, wingR };
  }

  // Mini-Boss: King Grump
  const mat = makeToonMat(0xd6336c, { roughness: 0.4, metalness: 0.1 });
  const crownMat = makeToonMat(0xffd166, { roughness: 0.28, metalness: 0.65, emissive: 0xffa500, emissiveIntensity: 0.2 });
  const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(1.02, 22, 18), mat);
  bodyMesh.scale.set(1.12, 0.92, 1.06);
  bodyMesh.position.y = 0.92;
  bodyMesh.castShadow = true;
  body.add(bodyMesh);

  // Golden crown
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.44, 0.26, 8), crownMat);
  crownBase.position.y = 1.88;
  body.add(crownBase);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), crownMat);
    tip.position.set(Math.cos(a) * 0.42, 2.1, Math.sin(a) * 0.42);
    body.add(tip);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const browMat = makeToonMat(0x2b1024, { roughness: 0.6 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), eyeMat);
  eyeL.position.set(-0.32, 1.05, 0.95);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.32;
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.1), browMat);
  browL.position.set(-0.32, 1.28, 0.98);
  browL.rotation.z = -0.35;
  const browR = browL.clone();
  browR.position.x = 0.32;
  browR.rotation.z = 0.35;
  body.add(eyeL, eyeR, browL, browR);
  return { root, body, mat };
}
