// Axis-separated swept AABB physics with sub-stepping and MTV depenetration.
// Guarantees players & enemies never sink into or pass through solid objects.

import { PHYSICS } from './constants.js';

export function makeBox(cx, bottomY, cz, w, h, d, extra = {}) {
  return {
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: bottomY,
    maxY: bottomY + h,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    cx,
    cy: bottomY + h / 2,
    cz,
    w,
    h,
    d,
    dx: 0,
    dy: 0,
    dz: 0,
    active: true,
    ...extra,
  };
}

export function setBoxCenter(box, cx, bottomY, cz) {
  box.dx = cx - box.cx;
  box.dy = bottomY - box.minY;
  box.dz = cz - box.cz;
  box.cx = cx;
  box.minX = cx - box.w / 2;
  box.maxX = cx + box.w / 2;
  box.minY = bottomY;
  box.maxY = bottomY + box.h;
  box.cy = bottomY + box.h / 2;
  box.cz = cz;
  box.minZ = cz - box.d / 2;
  box.maxZ = cz + box.d / 2;
}

export function overlapsAABB(aMinX, aMaxX, aMinY, aMaxY, aMinZ, aMaxZ, b) {
  return (
    aMaxX > b.minX &&
    aMinX < b.maxX &&
    aMaxY > b.minY &&
    aMinY < b.maxY &&
    aMaxZ > b.minZ &&
    aMinZ < b.maxZ
  );
}

/**
 * Moves a cylindrical/box entity (origin at bottom center: x, y, z) through
 * a list of solid AABB boxes with sub-stepping and axis-separated resolution.
 * Never lets the entity penetrate solid geometry.
 */
export function moveEntityWithCollisions(entity, solids, dt, options = {}) {
  const r = entity.radius;
  const h = entity.height;
  const allowStepUp = options.stepUp ?? PHYSICS.STEP_UP_HEIGHT;
  const eps = 0.001;

  // Carry entity along with the moving platform it stood on last frame
  if (entity.groundSolid && entity.groundSolid.active) {
    entity.x += entity.groundSolid.dx || 0;
    entity.y += entity.groundSolid.dy || 0;
    entity.z += entity.groundSolid.dz || 0;
  }

  const totalDx = entity.vx * dt;
  const totalDy = entity.vy * dt;
  const totalDz = entity.vz * dt;
  const maxDisp = Math.max(Math.abs(totalDx), Math.abs(totalDy), Math.abs(totalDz));
  const steps = Math.max(1, Math.min(8, Math.ceil(maxDisp / PHYSICS.SUBSTEP_MAX_DISP)));
  const sdx = totalDx / steps;
  const sdy = totalDy / steps;
  const sdz = totalDz / steps;

  let grounded = false;
  let hitCeiling = false;
  let hitWall = false;
  let groundSolid = null;
  let lastWallNormalX = 0;
  let lastWallNormalZ = 0;

  for (let s = 0; s < steps; s++) {
    // --- 1. Resolve Y axis first ---
    entity.y += sdy;
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (!b.active) continue;
      if (
        entity.x + r > b.minX + eps &&
        entity.x - r < b.maxX - eps &&
        entity.z + r > b.minZ + eps &&
        entity.z - r < b.maxZ - eps &&
        entity.y + h > b.minY &&
        entity.y < b.maxY
      ) {
        if (sdy <= 0 && entity.y - sdy >= b.maxY - 0.18) {
          entity.y = b.maxY;
          if (entity.vy < 0) entity.vy = 0;
          grounded = true;
          groundSolid = b;
        } else if (sdy > 0 && entity.y + h - sdy <= b.minY + 0.18) {
          entity.y = b.minY - h;
          if (entity.vy > 0) entity.vy = 0;
          hitCeiling = true;
        }
      }
    }

    // --- 2. Resolve X axis ---
    entity.x += sdx;
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (!b.active) continue;
      if (
        entity.y + h > b.minY + eps &&
        entity.y < b.maxY - eps &&
        entity.z + r > b.minZ + eps &&
        entity.z - r < b.maxZ - eps &&
        entity.x + r > b.minX &&
        entity.x - r < b.maxX
      ) {
        // Gentle auto step-up for tiny ledges when grounded
        const lip = b.maxY - entity.y;
        if (grounded && lip > 0 && lip <= allowStepUp && isHeadClear(entity.x, b.maxY, entity.z, r, h, solids, b)) {
          entity.y = b.maxY;
          groundSolid = b;
          continue;
        }
        if (sdx > 0) {
          entity.x = b.minX - r - eps;
          lastWallNormalX = -1;
        } else if (sdx < 0) {
          entity.x = b.maxX + r + eps;
          lastWallNormalX = 1;
        }
        hitWall = true;
      }
    }

    // --- 3. Resolve Z axis ---
    entity.z += sdz;
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (!b.active) continue;
      if (
        entity.y + h > b.minY + eps &&
        entity.y < b.maxY - eps &&
        entity.x + r > b.minX + eps &&
        entity.x - r < b.maxX - eps &&
        entity.z + r > b.minZ &&
        entity.z - r < b.maxZ
      ) {
        const lip = b.maxY - entity.y;
        if (grounded && lip > 0 && lip <= allowStepUp && isHeadClear(entity.x, b.maxY, entity.z, r, h, solids, b)) {
          entity.y = b.maxY;
          groundSolid = b;
          continue;
        }
        if (sdz > 0) {
          entity.z = b.minZ - r - eps;
          lastWallNormalZ = -1;
        } else if (sdz < 0) {
          entity.z = b.maxZ + r + eps;
          lastWallNormalZ = 1;
        }
        hitWall = true;
      }
    }
  }

  // --- 4. MTV depenetration safety pass (handles moving platforms pushing entity) ---
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (!b.active) continue;
      if (
        entity.x + r > b.minX &&
        entity.x - r < b.maxX &&
        entity.y + h > b.minY &&
        entity.y < b.maxY &&
        entity.z + r > b.minZ &&
        entity.z - r < b.maxZ
      ) {
        const penLeft = entity.x + r - b.minX;
        const penRight = b.maxX - (entity.x - r);
        const penDown = entity.y + h - b.minY;
        const penUp = b.maxY - entity.y;
        const penBack = entity.z + r - b.minZ;
        const penFront = b.maxZ - (entity.z - r);
        const minPen = Math.min(penLeft, penRight, penUp, penDown, penBack, penFront);
        if (minPen === penUp) {
          entity.y = b.maxY;
          if (entity.vy < 0) entity.vy = 0;
          grounded = true;
          groundSolid = b;
        } else if (minPen === penDown) {
          entity.y = b.minY - h;
          if (entity.vy > 0) entity.vy = 0;
          hitCeiling = true;
        } else if (minPen === penLeft) {
          entity.x = b.minX - r - eps;
          hitWall = true;
          lastWallNormalX = -1;
        } else if (minPen === penRight) {
          entity.x = b.maxX + r + eps;
          hitWall = true;
          lastWallNormalX = 1;
        } else if (minPen === penBack) {
          entity.z = b.minZ - r - eps;
          hitWall = true;
          lastWallNormalZ = -1;
        } else {
          entity.z = b.maxZ + r + eps;
          hitWall = true;
          lastWallNormalZ = 1;
        }
      }
    }
  }

  // Slight ground stickiness check so walking off moving/flat surfaces stays solid
  if (!grounded && entity.vy <= 0.05) {
    const probe = 0.06;
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (!b.active) continue;
      if (
        entity.x + r > b.minX + eps &&
        entity.x - r < b.maxX - eps &&
        entity.z + r > b.minZ + eps &&
        entity.z - r < b.maxZ - eps &&
        entity.y >= b.maxY - 0.04 &&
        entity.y <= b.maxY + probe
      ) {
        entity.y = b.maxY;
        entity.vy = 0;
        grounded = true;
        groundSolid = b;
        break;
      }
    }
  }

  entity.grounded = grounded;
  entity.groundSolid = groundSolid;
  return { grounded, hitCeiling, hitWall, groundSolid, lastWallNormalX, lastWallNormalZ };
}

function isHeadClear(x, baseY, z, r, h, solids, ignoreBox) {
  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    if (!b.active || b === ignoreBox) continue;
    if (
      x + r > b.minX &&
      x - r < b.maxX &&
      baseY + h > b.minY &&
      baseY < b.maxY &&
      z + r > b.minZ &&
      z - r < b.maxZ
    ) {
      return false;
    }
  }
  return true;
}

export function sphereIntersectsAABB(sx, sy, sz, sr, b) {
  const cx = Math.max(b.minX, Math.min(sx, b.maxX));
  const cy = Math.max(b.minY, Math.min(sy, b.maxY));
  const cz = Math.max(b.minZ, Math.min(sz, b.maxZ));
  const dx = sx - cx;
  const dy = sy - cy;
  const dz = sz - cz;
  return dx * dx + dy * dy + dz * dz <= sr * sr;
}
