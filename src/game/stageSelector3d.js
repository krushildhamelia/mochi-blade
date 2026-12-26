// Interactive 3D Stage Selector Diorama Carousel
// Renders floating miniature biome islands with trees, lanterns, boss crowns,
// star rings, and translucent crystal locks directly inside the single WebGL scene.

import * as THREE from 'three';
import { BIOMES } from './constants.js';

export function buildStageDiorama(stageNum, unlocked, stars = 0) {
  const biome = BIOMES[(stageNum - 1) % BIOMES.length];
  const isBoss = stageNum % 3 === 0;
  const g = new THREE.Group();

  const grassMat = new THREE.MeshStandardMaterial({
    color: unlocked ? biome.grassTop : '#8d96a8',
    roughness: 0.68,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: unlocked ? biome.grassSide : '#6c7487',
    roughness: 0.78,
  });
  const cliffMat = new THREE.MeshStandardMaterial({
    color: unlocked ? biome.cliff : '#5b6273',
    roughness: 0.85,
  });
  const cliffDarkMat = new THREE.MeshStandardMaterial({
    color: unlocked ? biome.cliffDark : '#3f4554',
    roughness: 0.9,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: unlocked ? biome.accent : '#b6becc',
    emissive: unlocked ? biome.accent : '#000000',
    emissiveIntensity: unlocked ? 0.3 : 0,
    roughness: 0.35,
  });

  // Layered floating island disk
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.82, 0.36, 7), grassMat);
  topCap.position.y = 0.25;
  topCap.castShadow = true;
  topCap.receiveShadow = true;
  g.add(topCap);

  const lip = new THREE.Mesh(new THREE.CylinderGeometry(1.76, 1.62, 0.24, 7), lipMat);
  lip.position.y = -0.02;
  g.add(lip);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.12, 0.95, 7), cliffMat);
  body.position.y = -0.58;
  body.castShadow = true;
  g.add(body);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.25, 7), cliffDarkMat);
  tip.rotation.x = Math.PI;
  tip.position.y = -1.65;
  g.add(tip);

  // Biome-themed mini landmark in center
  const trunkMat = new THREE.MeshStandardMaterial({ color: unlocked ? 0x7a5138 : 0x5c606c, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: unlocked ? biome.leaf : 0x9aa2b2, roughness: 0.65 });

  // Mini Shrine arch (signature stage landmark!)
  const archMat = new THREE.MeshStandardMaterial({ color: unlocked ? 0xfff5e4 : 0xaab2c0, roughness: 0.5 });
  const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.15, 8), archMat);
  pL.position.set(-0.5, 0.98, -0.35);
  const pR = pL.clone();
  pR.position.x = 0.5;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.26), accentMat);
  beam.position.set(0, 1.56, -0.35);
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({
      color: unlocked ? (isBoss ? 0xff4d6d : 0x5ef2d6) : 0x7a8396,
      transparent: true,
      opacity: unlocked ? 0.8 : 0.4,
      side: THREE.DoubleSide,
    })
  );
  portal.position.set(0, 0.98, -0.35);
  g.add(pL, pR, beam, portal);

  // Cute mini tree
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.55, 7), trunkMat);
  trunk.position.y = 0.27;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), leafMat);
  crown.position.y = 0.68;
  tree.add(trunk, crown);
  tree.position.set(-0.95, 0.4, 0.45);
  g.add(tree);

  // Mini bounce mushroom or glowing crystal
  const prop = isBoss
    ? new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.5, 6),
        new THREE.MeshStandardMaterial({
          color: unlocked ? 0xff4d6d : 0x8d95a6,
          emissive: unlocked ? 0xff2244 : 0x000000,
          emissiveIntensity: 0.45,
        })
      )
    : new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
          color: unlocked ? 0x7ef7ff : 0x8d95a6,
          emissive: unlocked ? 0x2ec4b6 : 0x000000,
          emissiveIntensity: 0.5,
        })
      );
  prop.position.set(0.95, 0.72, 0.48);
  g.add(prop);

  // Floating Golden Crown above every 3rd Boss Stage!
  let crownGroup = null;
  if (isBoss) {
    crownGroup = new THREE.Group();
    const crownMat = new THREE.MeshStandardMaterial({
      color: unlocked ? 0xffd166 : 0x9aa2b2,
      emissive: unlocked ? 0xffa500 : 0x000000,
      emissiveIntensity: unlocked ? 0.45 : 0,
      metalness: 0.65,
      roughness: 0.25,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.2, 8), crownMat);
    crownGroup.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tipMesh = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 5), crownMat);
      tipMesh.position.set(Math.cos(a) * 0.27, 0.16, Math.sin(a) * 0.27);
      crownGroup.add(tipMesh);
    }
    crownGroup.position.set(0, 2.2, -0.35);
    g.add(crownGroup);
  }

  // Orbiting earned Star Gems (1..3)
  const starsGroup = new THREE.Group();
  const starGeo = new THREE.OctahedronGeometry(0.16, 0);
  for (let i = 0; i < 3; i++) {
    const earned = i < stars;
    const sMat = new THREE.MeshStandardMaterial({
      color: earned ? 0xffd166 : 0x565d70,
      emissive: earned ? 0xffaa00 : 0x000000,
      emissiveIntensity: earned ? 0.65 : 0,
      roughness: 0.25,
      metalness: 0.45,
      transparent: !earned,
      opacity: earned ? 1 : 0.35,
    });
    const sm = new THREE.Mesh(starGeo, sMat);
    sm.position.set((i - 1) * 0.56, 1.92 + (i === 1 ? 0.18 : 0), 0.72);
    starsGroup.add(sm);
  }
  g.add(starsGroup);

  // Translucent crystal cage + lock emblem for locked future stages
  let lockObj = null;
  if (!unlocked) {
    lockObj = new THREE.Group();
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.05, 0),
      new THREE.MeshBasicMaterial({
        color: 0xb9d8ff,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );
    cage.position.y = 0.65;
    lockObj.add(cage);

    const padMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      metalness: 0.55,
      roughness: 0.3,
    });
    const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.18), padMat);
    lockBody.position.set(0, 0.9, 1.75);
    const shackle = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.055, 8, 16, Math.PI),
      padMat
    );
    shackle.position.set(0, 1.09, 1.75);
    lockObj.add(lockBody, shackle);
    g.add(lockObj);
  }

  return { group: g, biome, isBoss, unlocked, stars, crownGroup, starsGroup, prop, lockObj };
}
