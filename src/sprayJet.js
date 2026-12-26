import * as THREE from 'three';
import { createMistTexture } from './materials.js';

// colors: mist at the nozzle, halfway and as it fades
export function createSprayJetSystem(nozzleWorldOrigin, colors = [0xff4292, 0xde45ff, 0xa652ff]) {
  const group = new THREE.Group();
  const mistTexture = createMistTexture();
  const particleCount = 85;
  const particles = [];

  const [colorStart, colorMid, colorEnd] = colors.map((c) => new THREE.Color(c));

  for (let i = 0; i < particleCount; i += 1) {
    const mat = new THREE.SpriteMaterial({
      map: mistTexture,
      color: colorStart.clone(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    group.add(sprite);

    particles.push({
      sprite,
      mat,
      age: (i / particleCount) * 1.6,
      life: 1.2 + Math.random() * 0.7,
      vel: new THREE.Vector3(),
      rotSpeed: (Math.random() - 0.5) * 1.6,
      baseScale: 0.22 + Math.random() * 0.14,
    });
  }

  function respawn(p, initialAge = 0) {
    p.age = initialAge;
    p.life = 1.15 + Math.random() * 0.65;
    p.sprite.position.copy(nozzleWorldOrigin).add(
      new THREE.Vector3(
        (Math.random() - 0.5) * 0.08,
        (Math.random() - 0.5) * 0.08,
        (Math.random() - 0.5) * 0.06
      )
    );
    p.vel.set(
      (Math.random() - 0.5) * 0.42,
      0.32 + Math.random() * 0.28,
      -(2.25 + Math.random() * 0.85)
    );
    p.mat.rotation = Math.random() * Math.PI * 2;
  }

  // Pre-warm particles
  for (const p of particles) {
    respawn(p, Math.random() * 1.2);
  }

  function update(dt, enabled, bodyOffsetY = 0) {
    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) {
        if (enabled) {
          respawn(p, 0);
          p.sprite.position.y += bodyOffsetY;
          p.sprite.visible = true;
        } else {
          p.sprite.visible = false;
          p.mat.opacity = 0;
          continue;
        }
      }

      if (!p.sprite.visible && !enabled) continue;

      const t = Math.min(1, p.age / p.life);
      p.sprite.visible = true;

      // Velocity damping & upward curl
      p.vel.multiplyScalar(Math.pow(0.45, dt));
      p.vel.y += 0.38 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);

      // Grow into fluffy plume
      const scale = p.baseScale + t * 1.38;
      p.sprite.scale.set(scale, scale, 1);
      p.mat.rotation += p.rotSpeed * dt;

      // Fade in quickly, fade out smoothly
      const fadeIn = Math.min(1, t * 7);
      const fadeOut = Math.pow(1 - t, 1.45);
      p.mat.opacity = fadeIn * fadeOut * (enabled ? 0.58 : 0.35);

      if (t < 0.45) {
        p.mat.color.copy(colorStart).lerp(colorMid, t / 0.45);
      } else {
        p.mat.color.copy(colorMid).lerp(colorEnd, (t - 0.45) / 0.55);
      }
    }
  }

  return { group, update };
}
