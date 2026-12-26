// Damage on a car's body: dents where it was hit, scratched paint, cracked glass, soot and char.
// Every car carries its own set of values; the shaders behind them are shared.
import * as THREE from 'three';
import { stageOf } from './damage.js';

const DENTS = 8;
const { lerp, clamp, smoothstep } = THREE.MathUtils;

const HEAD = /* glsl */ `
  uniform mat4 uToCar;
  uniform vec4 uDent[${DENTS}]; // place and radius
  uniform vec4 uPush[${DENTS}]; // direction and depth
  varying vec3 vCar;
  varying vec3 vCarNormal;`;

const VERTEX = /* glsl */ `
  #include <begin_vertex>
  mat4 toCar = uToCar * modelMatrix;
  #ifdef USE_INSTANCING
    toCar = toCar * instanceMatrix;
  #endif
  vCar = (toCar * vec4(transformed, 1.0)).xyz;
  vCarNormal = normalize(mat3(toCar) * normal);
  vec3 dented = vec3(0.0);
  for (int i = 0; i < ${DENTS}; i++) {
    float k = clamp(1.0 - distance(vCar, uDent[i].xyz) / uDent[i].w, 0.0, 1.0);
    dented += uPush[i].xyz * uPush[i].w * k * k * (3.0 - 2.0 * k) * (0.8 + 0.4 * sin(dot(vCar, vec3(23.0, 31.0, 19.0))));
  }
  if (dot(dented, dented) > 1e-7) transformed += inverse(mat3(toCar)) * dented;`;

const TOOLS = /* glsl */ `
  uniform float uScratch;
  uniform float uSoot;
  uniform float uChar;
  uniform float uHeat;
  uniform float uGlow;
  uniform float uSeed;
  uniform vec2 uLamps;
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + uSeed) * 43758.5453); }
  float wNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
  }
  // Distance to the nearest crack, and a random number for the splinter
  vec2 wCracks(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float a = 9.0, b = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      vec2 o = g + vec2(wHash(i + g), wHash(i + g + 7.7)) - f;
      float d = dot(o, o);
      if (d < a) { b = a; a = d; id = wHash(i + g + 3.1); } else if (d < b) b = d;
    }
    return vec2(sqrt(b) - sqrt(a), id);
  }`;

const COLOR = /* glsl */ `
  #include <color_fragment>
  float wBare = 0.0, wBlack = 0.0, wHeight = 0.0, wNear = 0.0;
  {
    vec3 an = abs(vCarNormal);
    // Unfolded so that scratches run along the car
    vec2 at = an.y > max(an.x, an.z) ? vCar.zx : an.x > an.z ? vCar.zy : vCar.xy;
    for (int i = 0; i < ${DENTS}; i++) {
      float k = clamp(1.0 - distance(vCar, uDent[i].xyz) / uDent[i].w, 0.0, 1.0);
      k = k * k * (3.0 - 2.0 * k);
      wNear += k * min(1.0, uPush[i].w * 7.0);
      wHeight -= k * uPush[i].w;
    }
    wNear = min(wNear, 1.4);
    if (uScratch + wNear > 0.001) {
      float big = wNoise(at * 2.3 + 3.0) * 0.6 + wNoise(at * 6.1) * 0.4;
      float fine = wNoise(at * 21.0);
      // Folded sheet metal around a dent
      wHeight -= wNear * abs(wNoise(at * 5.0 + 9.0) - 0.5) * 0.16 + uScratch * smoothstep(0.62, 0.95, wNoise(at * 3.4 + 20.0)) * 0.05;
      #ifdef WEAR_GLASS
        vec2 crack = wCracks(at * 3.6);
        float broken = clamp(uScratch * 1.5 - 0.35 + wNear * 0.8, 0.0, 1.4) * smoothstep(0.25, 0.5, big + wNear * 0.4 + uScratch * 0.3);
        if (crack.y < broken - 0.62) discard;
        float line = (1.0 - smoothstep(0.012, 0.055, crack.x)) * min(1.0, broken * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.92, 0.95), line);
        diffuseColor.a = mix(diffuseColor.a, 0.9, line);
      #else
        float chip = smoothstep(0.0, 0.05, big + fine * 0.13 - (1.04 - uScratch * 0.4 - wNear * 0.3));
        float rim = smoothstep(-0.05, 0.0, big + fine * 0.13 - (1.04 - uScratch * 0.4 - wNear * 0.3)) - chip;
        float line = smoothstep(0.8 - uScratch * 0.16, 0.9, wNoise(at * vec2(1.7, 34.0) + 5.0)) * smoothstep(0.66 - uScratch * 0.42, 0.8, wNoise(at * 1.3 + 40.0) + wNear * 0.3);
        wBare = clamp(max(chip, line * 0.75 * smoothstep(0.0, 0.12, uScratch)), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - 0.45 * uScratch * wNoise(at * 1.9 + 60.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.055, 0.025), rim * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.35, 0.34) * (0.6 + 0.5 * fine), wBare);
      #endif
      // Soot settles from the engine bay backwards
      wBlack = uSoot * smoothstep(-0.2, 1.1, vCar.z * 0.62 + big * 1.5 - 0.7 + uSoot * 0.75);
    }
    #ifdef WEAR_LAMP
      diffuseColor.rgb *= mix(0.12, 1.0, vCar.x > 0.0 ? uLamps.x : uLamps.y);
    #endif
    float ash = wNoise(at * 9.0) * wNoise(at * 2.0 + 11.0);
    wBlack = max(wBlack * 0.93, uChar);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.017, 0.015) + 0.16 * uChar * ash, wBlack);
  }`;

const NORMAL = /* glsl */ `
  #include <normal_fragment_maps>
  if (wHeight != 0.0) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 slope = sign(det) * (dFdx(wHeight) * r1 + dFdy(wHeight) * r2);
    normal = normalize(abs(det) * normal - slope);
  }`;

function patch(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${HEAD}`).replace('#include <begin_vertex>', VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${HEAD}${TOOLS}`)
    .replace('#include <color_fragment>', COLOR)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.5, wBare), 0.96, wBlack);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(mix(metalnessFactor, 0.65, wBare), 0.0, wBlack);')
    .replace('#include <normal_fragment_maps>', NORMAL)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= uGlow * (vCar.x > 0.0 ? uLamps.x : uLamps.y);
      totalEmissiveRadiance += vec3(1.6, 0.34, 0.05) * uHeat * smoothstep(0.5, 0.85, wNoise(vCar.xz * 5.0 + vCar.y * 4.0)) * smoothstep(0.7, 1.7, vCar.z) * wBlack;`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= (1.0 - wBare) * (1.0 - wBlack) * (1.0 - 0.6 * uScratch);
      #endif`);
}

export class Wear {
  // size: half width and distance to the nose, to keep dents on the body
  constructor(seed = 1) {
    this.size = { x: 0.85, z: 2 };
    this.list = Array.from({ length: DENTS }, () => ({ depth: 0 }));
    this.u = {
      uToCar: { value: new THREE.Matrix4() },
      uDent: { value: Array.from({ length: DENTS }, () => new THREE.Vector4(0, -50, 0, 1)) },
      uPush: { value: Array.from({ length: DENTS }, () => new THREE.Vector4()) },
      uScratch: { value: 0 }, uSoot: { value: 0 }, uChar: { value: 0 }, uHeat: { value: 0 }, uSeed: { value: seed % 10 },
      uLamps: { value: new THREE.Vector2(1, 1) }, uGlow: { value: 1 }, // uGlow: light switch
    };
    this.clones = new Map();
    this.heal = 1;
    this.cold = false; // parked cars do not glow
    this.time = seed;
  }

  // The worn twin of a material
  material(base) {
    let m = this.clones.get(base);
    if (m) return m;
    m = base.clone();
    const glass = base.transparent && !base.map;
    const lamp = base.emissiveIntensity > 0.2 && base.emissive?.getHex() !== 0;
    if (glass) m.defines = { ...m.defines, WEAR_GLASS: 1 };
    else if (lamp) m.defines = { ...m.defines, WEAR_LAMP: 1 };
    m.onBeforeCompile = (shader) => patch(shader, this.u);
    m.customProgramCacheKey = () => (glass ? 'wear-glass' : lamp ? 'wear-lamp' : 'wear');
    this.clones.set(base, m);
    return m;
  }

  // Impact at a point in the car's own space; force 0..1
  dent(x, y, z, force) {
    x = clamp(x, -this.size.x, this.size.x);
    z = clamp(z, -this.size.z, this.size.z);
    // Blows close together deepen one dent
    let d = this.list.find((o) => o.depth && Math.hypot(o.x - x, o.y - y, o.z - z) < 0.45);
    if (d) {
      d.depth = Math.min(0.34, d.depth + force * 0.09);
      d.radius = Math.min(1.25, d.radius + force * 0.12);
      return;
    }
    d = this.list.reduce((a, b) => (b.depth < a.depth ? b : a));
    if (d.depth > 0.04 + force * 0.24) return;
    const l = Math.hypot(x * 1.3, 0.35, z * 0.55);
    Object.assign(d, { x, y, z, radius: 0.4 + force * 0.75, depth: 0.04 + force * 0.24, dx: (-x * 1.3) / l, dy: -0.35 / l, dz: (-z * 0.55) / l });
  }

  // Marks of earlier fights on a car that starts damaged
  preset(hp, random = Math.random) {
    this.list.forEach((d) => { d.depth = 0; });
    const count = Math.min(DENTS, Math.ceil((92 - hp) / 11));
    const spots = [[0.7, 0.95, 1.7], [-0.8, 1.05, -0.3], [0.8, 1.05, -1.4], [-0.6, 1.25, 1.3], [0.8, 1.1, 0.4], [0.1, 1.95, -0.6], [-0.7, 1, -1.7], [0, 1, 2]];
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = spots[i];
      this.dent(x + (random() - 0.5) * 0.3, y, z + (random() - 0.5) * 0.4, 0.35 + random() * 0.55);
    }
  }

  burnOut() {
    this.dead = true;
  }

  // body is the object whose space the dents live in
  update(dt, hp, body, instant = false) {
    const { u } = this;
    const k = instant ? 1 : 1 - Math.exp(-dt * 5);
    const stage = stageOf(hp);
    const lost = 1 - clamp(hp, 0, 100) / 100;
    this.time += dt;
    const ease = (key, to) => { u[key].value = Math.abs(u[key].value - to) < 0.002 ? to : lerp(u[key].value, to, k); };
    ease('uScratch', stage ? clamp(lost ** 0.8 * 1.15, 0, 1) : 0);
    ease('uSoot', [0, 0, 0, 0.18, 0.45, 0.75, 1][stage]);
    ease('uChar', this.dead ? 1 : 0);
    u.uHeat.value = this.cold ? 0 : this.dead ? 0.5 + 0.3 * Math.sin(this.time * 7) : stage >= 5 ? (stage - 4) * (0.35 + 0.15 * Math.sin(this.time * 11)) : 0;
    // One headlight dies early, the other flickers near the end
    const flicker = Math.sin(this.time * 23) + Math.sin(this.time * 37) > 0.4 ? 1 : 0.12;
    u.uLamps.value.set(this.dead || stage >= 2 ? 0 : 1, this.dead || stage >= 6 ? 0 : stage >= 4 ? flicker : 1);
    this.heal = lerp(this.heal, smoothstep(lost, 0.02, 0.3), k);
    this.list.forEach((d, i) => {
      if (!d.depth) {
        u.uPush.value[i].w = 0;
        return;
      }
      u.uDent.value[i].set(d.x, d.y, d.z, d.radius);
      u.uPush.value[i].set(d.dx, d.dy, d.dz, d.depth * this.heal);
    });
    if (stage === 0 && this.heal < 0.02) this.list.forEach((d) => { d.depth = 0; });
    this.follow(body);
  }

  // Call after the body has moved, before drawing
  follow(body) {
    body.updateWorldMatrix(true, false);
    this.u.uToCar.value.copy(body.matrixWorld).invert();
  }

  dispose() {
    for (const m of this.clones.values()) m.dispose();
    this.clones.clear();
  }
}
