import * as THREE from 'three';
import { WORLD } from '../config.js';
import { ZONES, zoneObstacles } from './zones.js';
import { STAGES, BOSS_MAP } from './maps/index.js';
import { generateMap } from './mapGen.js';
import { buildStage, indexColliders, addFlowField } from './mapBuilder.js';
import { worldMaterial, glowMaterial } from './worldMaterial.js';

const unitBox = new THREE.BoxGeometry(1, 1, 1);

// Zones with a real 3D map (src/world/maps). Other zones still use the gray-box data.
const STAGE_MAPS = { stage1: STAGES[0], stage2: STAGES[1], stage3: STAGES[2], theater: BOSS_MAP };

/** Real stage map: merged chunk meshes, same return shape as the gray-box path. */
function buildMapZone(scene, zoneId, zone) {
  const map = generateMap(STAGE_MAPS[zoneId]);
  const group = new THREE.Group();
  group.name = `zone:${zoneId}`;
  const stage = buildStage(scene, group, map);

  // Exit candidates: dim pads (stage system lights 1 of them up in Phase 7).
  const padGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.08, 20);
  const exitMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 1 });
  const exitMarkers = map.exits.map(({ x, z }) => {
    const pad = new THREE.Mesh(padGeo, exitMat.clone());
    pad.position.set(x, 0.05, z);
    group.add(pad);
    return pad;
  });
  scene.add(group);

  function dispose() {
    stage.occlusion?.dispose();
    scene.remove(group);
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== worldMaterial && o.material !== glowMaterial) {
        if (o.material.map && o.name === 'ground') o.material.map.dispose(); // per-stage painted texture
        o.material.dispose();
      }
    });
  }

  const half = map.size / 2;
  // grid query + enemy flow field (room layouts have walls to path around)
  const colliders = addFlowField(indexColliders(map.colliders, map.size), map.size);
  colliders.retarget(map.spawn.x, map.spawn.z);
  return {
    id: zoneId,
    zone: { ...zone, spawn: [map.spawn.x, map.spawn.z], exits: map.exits.map((e) => [e.x, e.z]) },
    map,
    colliders,
    spawn: new THREE.Vector3(map.spawn.x, 0, map.spawn.z),
    exits: map.exits.map((e) => new THREE.Vector3(e.x, 0, e.z)),
    exitMarkers,
    bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half },
    setActiveExit: stage.setActiveExit,
    occlusion: stage.occlusion, // building fade state (debug / tests)
    blowPaper: stage.blowPaper, // a skill's blast throws the paper scraps round it (world/windPaper.js)
    boss: map.boss, // boss zone: where the boss stands + fight area (null on stages)
    update(dt, target, camera, renderer, fadeRing) {
      colliders.retarget(target.x, target.z);
      stage.update(dt, target, camera, renderer, fadeRing);
    },
    stats: stage.stats,
    get renderInfo() {
      return stage.renderInfo;
    },
    dispose,
  };
}

/**
 * Build a zone. stage1-3 use the real maps; other zones use gray-box data (zones.js).
 * Returns everything gameplay needs; call dispose() before building the next zone.
 */
export function buildZone(scene, zoneId) {
  const zone = ZONES[zoneId];
  if (!zone) throw new Error(`Unknown zone: ${zoneId}`);
  if (STAGE_MAPS[zoneId]) return buildMapZone(scene, zoneId, zone);
  const [W, D] = zone.size;
  const group = new THREE.Group();
  group.name = `zone:${zoneId}`;
  const colliders = [];

  scene.background = new THREE.Color(zone.theme.background);
  scene.fog = new THREE.Fog(zone.theme.background, zone.theme.fogNear, zone.theme.fogFar);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 60, D + 60),
    new THREE.MeshStandardMaterial({ color: WORLD.grayGround, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const buildingMat = new THREE.MeshStandardMaterial({ color: WORLD.grayBuilding, roughness: 0.95 });
  const addBox = (x, z, w, d, h, mat) => {
    const box = new THREE.Mesh(unitBox, mat);
    box.scale.set(w, h, d);
    box.position.set(x, h / 2, z);
    box.castShadow = h > 2;
    box.receiveShadow = true;
    group.add(box);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };

  for (const [x, z, w, d, h] of zoneObstacles(zone)) addBox(x, z, w, d, h, buildingMat);

  // Map edge walls so the kid can't walk into the fog forever.
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x5a5a5d, roughness: 1 });
  const T = 1;
  addBox(-W / 2 - T / 2, 0, T, D + 2 * T, 2.5, edgeMat);
  addBox(W / 2 + T / 2, 0, T, D + 2 * T, 2.5, edgeMat);
  addBox(0, -D / 2 - T / 2, W, T, 2.5, edgeMat);
  addBox(0, D / 2 + T / 2, W, T, 2.5, edgeMat);

  // Exit candidates: dim pads for now (stage system lights 1 of them up in Phase 7).
  const exitMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 1 });
  const exitMarkers = zone.exits.map(([x, z]) => {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.08, 24), exitMat.clone());
    pad.position.set(x, 0.04, z);
    group.add(pad);
    return pad;
  });

  scene.add(group);

  function dispose() {
    stage.occlusion?.dispose();
    scene.remove(group);
    group.traverse((o) => {
      if (o.geometry && o.geometry !== unitBox) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  return {
    id: zoneId,
    zone,
    colliders,
    spawn: new THREE.Vector3(zone.spawn[0], 0, zone.spawn[1]),
    exits: zone.exits.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    exitMarkers,
    bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 },
    dispose,
  };
}

/** Push a circle (x, z, r) out of axis-aligned boxes. Mutates and returns pos. */
export function resolveCircleVsBoxes(pos, r, colliders) {
  // Indexed collider sets (real maps) only test the boxes around the point.
  const list = colliders.near && r <= 1.9 ? colliders.near(pos.x, pos.z) : colliders;
  for (const c of list) {
    const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      pos.x = cx + (dx / d) * r;
      pos.z = cz + (dz / d) * r;
    } else {
      // Center is inside the box: push out along the shallowest axis.
      const pushes = [
        [c.minX - r - pos.x, 0],
        [c.maxX + r - pos.x, 0],
        [0, c.minZ - r - pos.z],
        [0, c.maxZ + r - pos.z],
      ];
      pushes.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
      pos.x += pushes[0][0];
      pos.z += pushes[0][1];
    }
  }
  return pos;
}

/** True if point is inside any collider expanded by r. */
export function pointBlocked(x, z, r, colliders) {
  const list = colliders.near && r <= 1.9 ? colliders.near(x, z) : colliders;
  // room layouts: spots behind walls / in sealed pockets count as blocked (no stuck spawns)
  if (colliders.reachable && !colliders.reachable(x, z)) return true;
  return list.some((c) => x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r);
}
