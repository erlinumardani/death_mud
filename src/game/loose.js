// Cones, crates, drums and tyres on the verge. For show only: they never slow a car down.
import * as THREE from 'three';

const rnd = (k) => (Math.random() - 0.5) * k;
const matrix = new THREE.Matrix4();
const step = new THREE.Quaternion();
const axis = new THREE.Vector3();
const place = new THREE.Vector3();
const scale = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class LooseProps {
  constructor(world, fx) {
    this.meshes = world.looseMeshes;
    this.fx = fx;
    this.onHit = null; // (prop, speed) => void, for the sound
    this.items = world.loose.map((o) => ({
      ...o, y: o.h, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion().setFromAxisAngle(UP, o.turn), spin: new THREE.Vector3(), awake: false, gone: false,
    }));
  }

  kick(o, vx, vy, vz) {
    Object.assign(o, { vx: vx / o.mass, vy, vz: vz / o.mass, awake: true });
    o.spin.set(rnd(16), rnd(10), rnd(16));
  }

  blast(x, z, reach) {
    for (const o of this.items) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (o.gone || d > reach) continue;
      const power = 1 - (d / reach) * 0.7;
      this.kick(o, ((o.x - x) / (d + 0.1)) * 17 * power, 11 * power + rnd(3), ((o.z - z) / (d + 0.1)) * 17 * power);
    }
  }

  update(dt, cars) {
    for (const c of cars) {
      const speed = Math.hypot(c.vx, c.vz);
      if (speed < 2 || c.y > 1.6) continue;
      for (const o of this.items) {
        if (o.gone || o.y > 2.2) continue;
        // From the nearest point of the car's centre line, so that bumpers count too
        const along = Math.max(-1.05, Math.min(1.05, (o.x - c.x) * Math.sin(c.h) + (o.z - c.z) * Math.cos(c.h)));
        const dx = o.x - c.x - Math.sin(c.h) * along;
        const dz = o.z - c.z - Math.cos(c.h) * along;
        const d = Math.hypot(dx, dz);
        if (d > 1.55 + o.r) continue;
        // Crates break at any speed: one that slides along would look like a supply nobody can pick up
        if (o.kind === 'crate') {
          o.gone = true;
          this.onHit?.(o, speed);
          this.fx.splinters(o.x, o.y, o.z, c.vx * 0.7, c.vz * 0.7, ['#8a6742', '#6a4c30', '#a98457']);
          this.fx.dust(o.x, 0.6, o.z, 1.4, '#cdbb98');
          this.write(o);
          continue;
        }
        if (Math.hypot(o.vx, o.vz) < 4) this.onHit?.(o, speed);
        const push = 4 + speed * 0.25;
        this.kick(o, c.vx * 1.05 + (dx / (d + 0.01)) * push, 3 + speed * 0.22 + Math.random() * 3, c.vz * 1.05 + (dz / (d + 0.01)) * push);
      }
    }
    for (const o of this.items) if (o.awake && !o.gone) this.move(o, dt);
  }

  move(o, dt) {
    o.vy -= 26 * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.z += o.vz * dt;
    const turn = o.spin.length();
    if (turn > 0.01) o.q.premultiply(step.setFromAxisAngle(axis.copy(o.spin).divideScalar(turn), turn * dt));
    const upright = Math.abs(place.copy(UP).applyQuaternion(o.q).y);
    const floor = upright * o.h + (1 - upright) * o.r * 0.85;
    if (o.y <= floor) {
      o.y = floor;
      o.vy = o.vy < -3 ? -o.vy * 0.38 : 0;
      const rub = Math.exp(-dt * (o.vy ? 14 : 4.5));
      o.vx *= rub;
      o.vz *= rub;
      o.spin.multiplyScalar(Math.exp(-dt * 6));
      if (!o.vy && Math.hypot(o.vx, o.vz) < 0.3 && turn < 0.5) o.awake = false;
    }
    this.write(o);
  }

  write(o) {
    const mesh = this.meshes[o.kind];
    mesh.setMatrixAt(o.slot, matrix.compose(place.set(o.x, o.y, o.z), o.q, scale.setScalar(o.gone ? 0 : 1)));
    mesh.instanceMatrix.needsUpdate = true;
  }
}
