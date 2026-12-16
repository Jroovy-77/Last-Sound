import * as THREE from 'three';

// Short-lived flat ground effects for the 4 shapes, tinted by instrument color.
// Geometry lies in XZ; rotation.y aims local +Z along the attack direction.

const Y = 0.06; // just above the ground to avoid z-fighting

const lineGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2); // spans z 0..1
const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
const sparkGeo = new THREE.RingGeometry(0.5, 1, 20).rotateX(-Math.PI / 2);
const coneGeos = new Map();
function coneGeo(angleDeg) {
  if (!coneGeos.has(angleDeg)) {
    const a = (angleDeg * Math.PI) / 180;
    // Circle sector in XY centered on +Y, then rotate so +Y → +Z.
    coneGeos.set(angleDeg, new THREE.CircleGeometry(1, 32, Math.PI / 2 - a / 2, a).rotateX(Math.PI / 2));
  }
  return coneGeos.get(angleDeg);
}

function fxMaterial(color, opacity = 0.85) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}

export function createVfx(scene) {
  const active = [];

  function add(mesh, life, opts = {}) {
    scene.add(mesh);
    active.push({ mesh, life, max: life, baseOpacity: mesh.material.opacity, ...opts });
  }

  const yawOf = (dir) => Math.atan2(dir.x, dir.z);

  return {
    line(origin, dir, range, width, color) {
      const m = new THREE.Mesh(lineGeo, fxMaterial(color));
      m.position.set(origin.x, Y, origin.z);
      m.rotation.y = yawOf(dir);
      m.scale.set(width, 1, range);
      add(m, 0.22);
    },

    cone(origin, dir, range, angle, color) {
      const m = new THREE.Mesh(coneGeo(angle), fxMaterial(color, 0.6));
      m.position.set(origin.x, Y, origin.z);
      m.rotation.y = yawOf(dir);
      m.scale.setScalar(range);
      add(m, 0.25, { grow: { from: range * 0.4, to: range } });
    },

    ring(origin, radius, color) {
      const m = new THREE.Mesh(ringGeo, fxMaterial(color));
      m.position.set(origin.x, Y, origin.z);
      add(m, 0.3, { grow: { from: radius * 0.25, to: radius } });
    },

    spark(pos, color) {
      const m = new THREE.Mesh(sparkGeo, fxMaterial(color, 0.9));
      m.position.set(pos.x, Y + 0.02, pos.z);
      add(m, 0.18, { grow: { from: 0.2, to: 0.8 } });
    },

    /** Persistent mesh owned by a projectile; caller removes it via removeMesh. */
    projectileMesh(color, radius) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 8),
        new THREE.MeshBasicMaterial({ color, fog: false }),
      );
      scene.add(m);
      return m;
    },

    removeMesh(m) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    },

    update(dt) {
      for (let i = active.length - 1; i >= 0; i--) {
        const fx = active[i];
        fx.life -= dt;
        const t = 1 - Math.max(0, fx.life) / fx.max; // 0 → 1
        fx.mesh.material.opacity = fx.baseOpacity * (1 - t * t);
        if (fx.grow) fx.mesh.scale.setScalar(fx.grow.from + (fx.grow.to - fx.grow.from) * Math.min(1, t * 1.6));
        if (fx.life <= 0) {
          scene.remove(fx.mesh);
          fx.mesh.material.dispose();
          active.splice(i, 1);
        }
      }
    },
  };
}
