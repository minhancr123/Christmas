import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCharacter } from './character.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function ss(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------- little noises -------------------------- */

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
function fbm(x, y) {
  return vnoise(x, y) * 0.58 + vnoise(x * 2.07 + 5.2, y * 2.07 + 1.3) * 0.28 + vnoise(x * 4.1 + 9.1, y * 4.1 + 3.7) * 0.14;
}

/** Terrain height. Flattened around the little stage, rolling into the distance. */
function groundHeight(x, z) {
  const r = Math.hypot(x, z + 2);
  const rolling = fbm(x * 0.05 + 2.3, z * 0.05 + 7.1);
  const far = ss(9, 32, r);
  const hills = far * (0.5 + rolling * 3.4);
  const drift = (fbm(x * 0.42 + 11.3, z * 0.42 + 4.1) - 0.5) * 0.11 * ss(2.4, 6, r);
  const backRise = ss(6, 40, Math.max(0, -z)) * 0.9;
  return hills + drift + backRise - 0.015;
}

/* --------------------------- canvas helpers ------------------------- */

function makeGlowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.24)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.06)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFlareTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const glow = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(0.18, 'rgba(255,255,255,0.35)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.globalCompositeOperation = 'lighter';
  const drawRay = (len, thick, alpha, angle) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.46, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.54, `rgba(255,255,255,${alpha * 0.6})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, thick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawRay(cx * 0.96, size * 0.02, 0.85, 0);
  drawRay(cx * 0.96, size * 0.02, 0.85, Math.PI / 2);
  drawRay(cx * 0.62, size * 0.012, 0.42, Math.PI / 4);
  drawRay(cx * 0.62, size * 0.012, 0.42, -Math.PI / 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSnowTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9f0ff';
  ctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(77);
  // soft blue wind-packed patches
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 22 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.45;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.20)' : 'rgba(150,175,225,0.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // sparkly crystals
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(150,175,225,0.25)';
    const s = rnd() * 1.7 + 0.4;
    ctx.fillRect(x, y, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(26, 26);
  t.anisotropy = 8;
  return t;
}

/* ---------------------------- sky pieces ---------------------------- */

function createSky() {
  const geo = new THREE.SphereGeometry(150, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x02040f) },
      uMid: { value: new THREE.Color(0x0b1637) },
      uHorizon: { value: new THREE.Color(0x32235a) },
      uGlow: { value: new THREE.Color(0x7d3c6e) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.18, 0.72, h));
        // faint warm aurora of town lights near the horizon
        float hz = exp(-abs(h - 0.03) * 16.0);
        float lobe = 0.5 + 0.5 * sin(d.x * 2.4 + 0.8);
        col += uGlow * hz * (0.18 + 0.14 * lobe);
        // slightly lift the lower hemisphere so the fog blends
        col = mix(col, uHorizon * 0.7, smoothstep(0.0, -0.2, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

function createStars() {
  const rnd = mulberry32(123);
  const count = 1500;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const palette = [new THREE.Color(0xffffff), new THREE.Color(0xdfe8ff), new THREE.Color(0xfff0d2), new THREE.Color(0xc7d8ff), new THREE.Color(0xffe1f0)];
  for (let i = 0; i < count; i++) {
    const theta = rnd() * TAU;
    const phi = Math.acos(lerp(0.02, 1.0, Math.pow(rnd(), 0.75)));
    const R = 100 + rnd() * 22;
    const sp = Math.sin(phi);
    positions[i * 3] = Math.cos(theta) * sp * R;
    positions[i * 3 + 1] = Math.cos(phi) * R * 0.92 + 2;
    positions[i * 3 + 2] = Math.sin(theta) * sp * R;
    const big = Math.pow(rnd(), 7);
    sizes[i] = 0.055 + big * 0.3 + rnd() * 0.045;
    phases[i] = rnd() * TAU;
    const c = palette[Math.floor(rnd() * palette.length)];
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uViewScale: { value: 1500 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase; attribute vec3 aColor;
      uniform float uTime; uniform float uViewScale;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vColor = aColor;
        vTw = 0.62 + 0.38 * sin(uTime * (0.5 + fract(aPhase) * 1.4) + aPhase * 3.0);
        gl_PointSize = aSize * uViewScale / max(10.0, -mv.z) * (0.72 + 0.42 * vTw);
        gl_PointSize = max(gl_PointSize, 1.4);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vTw;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 9.0);
        float cross = smoothstep(0.045, 0.0, abs(q.x)) * smoothstep(0.5, 0.05, abs(q.y))
                    + smoothstep(0.045, 0.0, abs(q.y)) * smoothstep(0.5, 0.05, abs(q.x));
        float a = clamp(core + cross * 0.35, 0.0, 1.0) * (0.55 + 0.45 * vTw);
        gl_FragColor = vec4(vColor * (0.9 + 0.6 * core), a);
      }
    `,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = -8;
  return points;
}

function createMoon() {
  const geo = new THREE.PlaneGeometry(17, 17);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float R = 0.235;

        // slightly waning moon: a soft shadow bites the top-left
        float shade = smoothstep(R * 0.95, R * 0.78, length(p - vec2(-0.105, 0.065)));
        float disc = smoothstep(R, R - 0.007, r);
        disc *= 1.0 - 0.86 * shade;

        // gentle crater mottling
        float m = noise(p * 22.0 + 3.0) * 0.55 + noise(p * 47.0 + 8.0) * 0.45;
        vec3 moonColor = mix(vec3(1.0, 0.89, 0.69), vec3(1.0, 0.97, 0.87), smoothstep(0.25, 0.8, m));
        moonColor *= 1.25;
        // limb darkening / limb glow
        float limb = smoothstep(R, R - 0.05, r) * 0.22;
        vec3 col = moonColor * disc * (0.78 + 0.22 * (1.0 - limb)) ;

        // halo
        float glow1 = exp(-r * 4.4) * 0.32;
        float glow2 = exp(-r * 11.0) * 0.42;
        vec3 glowColor = mix(vec3(0.48, 0.55, 0.98), vec3(1.0, 0.85, 0.68), smoothstep(0.0, 0.35, r));
        col += glowColor * (glow1 + glow2);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(-10.6, 15.4, -43);
  mesh.renderOrder = -7;
  return mesh;
}

function createAurora() {
  const group = new THREE.Group();
  const make = (w, h, x, y, z, rotZ, intensity, seed) => {
    const geo = new THREE.PlaneGeometry(w, h, 80, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: intensity },
        uSeed: { value: seed },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uSeed;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(p.x * 0.13 + uTime * 0.1 + uSeed) * 0.7 + sin(p.x * 0.27 - uTime * 0.07) * 0.3;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uIntensity; uniform float uSeed;
        varying vec2 vUv;
        void main() {
          float x = vUv.x; float y = vUv.y;
          float curtain = pow(0.5 + 0.5 * sin(x * 27.0 + sin(x * 6.5 + uTime * 0.2 + uSeed) * 2.8 + uTime * 0.15), 2.2);
          float rays = pow(0.5 + 0.5 * sin(x * 71.0 + sin(x * 13.0 - uTime * 0.19) * 3.0 + 1.4), 3.0);
          float band = smoothstep(0.02, 0.22, y) * (1.0 - smoothstep(0.55, 0.98, y));
          float ends = smoothstep(0.0, 0.14, x) * smoothstep(1.0, 0.86, x);
          float a = band * ends * (0.24 + 0.76 * curtain) * (0.62 + 0.38 * rays) * uIntensity;
          vec3 teal = vec3(0.10, 0.82, 0.62);
          vec3 violet = vec3(0.42, 0.32, 0.95);
          vec3 pink = vec3(0.96, 0.32, 0.68);
          vec3 col = mix(teal, violet, smoothstep(0.12, 0.62, y));
          col = mix(col, pink, smoothstep(0.5, 0.95, y) * 0.55 + 0.1 * curtain);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotZ;
    mesh.renderOrder = -6;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mat;
  };
  const mats = [
    make(58, 13, -4, 17.5, -58, 0.07, 0.34, 0.0),
    make(46, 11, 9, 18.5, -64, -0.12, 0.26, 2.1),
  ];
  return { group, mats };
}

/* --------------------------- snow particles ------------------------- */

function createSnow(count) {
  const rnd = mulberry32(2025);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sways = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rnd() - 0.5) * 34;
    positions[i * 3 + 1] = rnd() * 16;
    positions[i * 3 + 2] = -7 + rnd() * 17;
    const big = Math.pow(rnd(), 3.2);
    sizes[i] = 0.028 + big * 0.1 + rnd() * 0.02;
    phases[i] = rnd() * TAU;
    speeds[i] = 0.65 + rnd() * 1.1;
    sways[i] = 0.25 + rnd() * 0.75;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  g.setAttribute('aSway', new THREE.BufferAttribute(sways, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uViewScale: { value: 1500 },
      uDpr: { value: 1.5 },
      uColor: { value: new THREE.Color(0xf2f6ff) },
      uWind: { value: 0.6 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase; attribute float aSpeed; attribute float aSway;
      uniform float uTime; uniform float uViewScale; uniform float uDpr; uniform float uWind;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float fall = mod(p.y - uTime * aSpeed, 16.0);
        p.y = fall - 1.5;
        p.x += sin(uTime * 0.55 + aPhase) * aSway + sin(uTime * 0.21 + aPhase * 1.7) * aSway * 0.6 + uTime * 0.12 * uWind;
        p.x = mod(p.x + 17.0, 34.0) - 17.0;
        p.z += cos(uTime * 0.47 + aPhase * 1.3) * aSway * 0.55;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = max(1.4, -mv.z);
        float size = aSize * uViewScale / depth;
        gl_PointSize = clamp(size, 1.2, 52.0 * uDpr);
        float fadeNear = smoothstep(0.9, 2.8, depth);
        float fadeTop = 1.0 - smoothstep(13.2, 14.5, fall);
        float fadeBottom = smoothstep(0.0, 0.8, fall);
        vAlpha = fadeNear * fadeTop * fadeBottom * (0.7 + 0.3 * sin(aPhase * 5.0 + uTime * 0.4));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        if (d > 1.0) discard;
        float a = smoothstep(1.0, 0.1, d);
        a *= a;
        gl_FragColor = vec4(uColor, a * vAlpha);
      }
    `,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 8;
  return points;
}

function createMotes(count = 70) {
  const rnd = mulberry32(555);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rnd() - 0.5) * 18;
    positions[i * 3 + 1] = rnd() * 8;
    positions[i * 3 + 2] = -5 + rnd() * 8;
    sizes[i] = 0.05 + Math.pow(rnd(), 2.5) * 0.12;
    phases[i] = rnd() * TAU;
    speeds[i] = 0.06 + rnd() * 0.14;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 }, uViewScale: { value: 1500 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase; attribute float aSpeed;
      uniform float uTime; uniform float uViewScale;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * aSpeed, 8.0) + 0.25;
        p.x += sin(uTime * 0.32 + aPhase * 2.0 + p.y) * 0.55;
        p.z += cos(uTime * 0.27 + aPhase) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.45 + 0.55 * sin(uTime * (0.8 + fract(aSpeed * 7.0)) + aPhase * 4.0);
        vFade = smoothstep(0.0, 0.5, p.y - 0.25) * (1.0 - smoothstep(7.2, 8.25, p.y)) * (0.35 + 0.65 * tw);
        gl_PointSize = clamp(aSize * uViewScale / max(1.0, -mv.z), 1.5, 48.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vFade;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 7.0);
        float a = core * vFade;
        vec3 col = mix(vec3(1.0, 0.68, 0.32), vec3(1.0, 0.9, 0.66), core);
        gl_FragColor = vec4(col * (1.0 + core), a);
      }
    `,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

/* ------------------------------ ground ------------------------------ */

function createGround() {
  const geo = new THREE.PlaneGeometry(260, 260, 170, 170);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: makeSnowTexture(),
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/* ------------------------------ pine forest ------------------------- */

function createForest() {
  const rnd = mulberry32(4242);
  const trees = [];
  // hand-placed framing pines
  const fixed = [
    [-10.4, -8.2, 6.0, 0.4], [-7.8, -13.5, 6.8, 1.2], [-13.0, -3.4, 5.0, 2.2],
    [11.2, -10.2, 6.2, 0.8], [13.4, -4.8, 5.6, 1.6], [15.2, -14.0, 7.0, 2.6],
    [-16.0, -11.0, 7.0, 0.2], [10.0, -17.5, 7.2, 1.1], [-6.0, -20.0, 6.8, 2.3],
    [17.5, -1.8, 5.2, 0.5], [-18.5, 1.2, 4.8, 1.9],
  ];
  for (const [x, z, h, rot] of fixed) trees.push({ x, z, h, rot });
  for (let i = 0; i < 44; i++) {
    const ang = rnd() * TAU;
    let r = 16 + rnd() * 26;
    let x = Math.cos(ang) * r;
    let z = Math.sin(ang) * r - 4;
    if (z > 0.5) z -= 7; // keep the stage and camera corridor open
    if (Math.hypot(x - 1.6, z + 4.0) < 7.0) continue;
    const h = 4.2 + rnd() * 3.8;
    trees.push({ x, z, h, rot: rnd() * TAU });
  }

  const layers = [
    { R: 0.36, H: 0.5, by: 0.13 },
    { R: 0.285, H: 0.43, by: 0.36 },
    { R: 0.205, H: 0.35, by: 0.58 },
    { R: 0.13, H: 0.27, by: 0.78 },
  ];
  const N = trees.length;

  const trunkGeo = new THREE.CylinderGeometry(0.05, 0.085, 0.38, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2e1f1b, roughness: 0.95 });
  const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, N);

  const dummy = new THREE.Object3D();
  trees.forEach((t, i) => {
    const gy = groundHeight(t.x, t.z);
    dummy.position.set(t.x, gy + 0.12 * t.h, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.h * 0.95, t.h, t.h * 0.95);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
  });

  const greenMats = [0x0a332b, 0x0e3f34, 0x125040, 0x17614b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, flatShading: true }));
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xd6e4fb, roughness: 0.84, flatShading: true });
  const group = new THREE.Group();
  group.add(trunk);

  layers.forEach((L, li) => {
    const geo = new THREE.ConeGeometry(1, 1, 8, 2);
    const foliage = new THREE.InstancedMesh(geo, greenMats[li], N);
    const snowGeo = new THREE.ConeGeometry(1, 1, 8, 1);
    const snow = new THREE.InstancedMesh(snowGeo, snowMat, N);
    trees.forEach((t, i) => {
      const gy = groundHeight(t.x, t.z);
      const R = L.R * t.h;
      const H = L.H * t.h;
      const baseY = gy + L.by * t.h;
      dummy.position.set(t.x, baseY + H / 2, t.z);
      dummy.rotation.set(0, t.rot * 1.7, 0);
      dummy.scale.set(R, H, R);
      dummy.updateMatrix();
      foliage.setMatrixAt(i, dummy.matrix);

      const sh = H * 0.3;
      dummy.position.set(t.x, baseY + H - sh / 2 + 0.015 * H, t.z);
      dummy.rotation.set(0, t.rot * 1.7, 0);
      dummy.scale.set(R * 0.72, sh, R * 0.72);
      dummy.updateMatrix();
      snow.setMatrixAt(i, dummy.matrix);
    });
    foliage.castShadow = false;
    foliage.receiveShadow = false;
    snow.castShadow = false;
    group.add(foliage, snow);
  });
  return group;
}

/* ---------------------------- little gifts -------------------------- */

function makeGift({ w, h, d, color, ribbon, snow = true }) {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.02 });
  const ribbonMat = new THREE.MeshPhysicalMaterial({ color: ribbon, roughness: 0.36, metalness: 0.25, clearcoat: 0.35, clearcoatRoughness: 0.3, sheen: 0.6, sheenColor: new THREE.Color(0xfff3dc) });
  const box = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.07), boxMat);
  box.position.y = h / 2;
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const bandA = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.012, d * 1.014), ribbonMat);
  bandA.position.y = h / 2;
  bandA.castShadow = false;
  group.add(bandA);
  const bandB = new THREE.Mesh(new THREE.BoxGeometry(w * 1.014, h * 1.012, d * 0.16), ribbonMat);
  bandB.position.y = h / 2;
  group.add(bandB);

  // bow on top
  const bow = new THREE.Group();
  bow.position.y = h + 0.03;
  const loopGeo = new THREE.TorusGeometry(Math.min(w, d) * 0.21, Math.min(w, d) * 0.065, 10, 28);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, ribbonMat);
    loop.position.set(s * Math.min(w, d) * 0.24, 0.06, 0);
    loop.rotation.x = Math.PI / 2;
    loop.rotation.y = s * 0.35;
    loop.rotation.z = s * 0.25;
    loop.scale.set(1.15, 0.8, 0.75);
    loop.castShadow = true;
    bow.add(loop);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.11, 0.025, Math.min(w, d) * 0.5), ribbonMat);
    tail.position.set(s * Math.min(w, d) * 0.16, 0.025, Math.min(w, d) * 0.27);
    tail.rotation.y = s * 0.35;
    tail.castShadow = true;
    bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.11, 16, 12), ribbonMat);
  knot.position.y = 0.085;
  knot.scale.y = 0.72;
  bow.add(knot);
  group.add(bow);

  if (snow) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe4edff, roughness: 0.86 }));
    cap.scale.set(w * 0.3, h * 0.1, d * 0.26);
    cap.position.set(-w * 0.24, h + 0.005, d * 0.17);
    group.add(cap);
  }
  return group;
}

/* ----------------------------- the big tree ------------------------- */

const TREE_TIERS = [
  { by: 0.95, R: 2.72, H: 2.65 },
  { by: 2.30, R: 2.38, H: 2.5 },
  { by: 3.68, R: 2.02, H: 2.36 },
  { by: 5.02, R: 1.64, H: 2.18 },
  { by: 6.30, R: 1.24, H: 2.02 },
  { by: 7.48, R: 0.86, H: 1.95 },
];

function treeEnvelope(y) {
  let r = 0;
  for (const t of TREE_TIERS) {
    if (y >= t.by && y <= t.by + t.H) r = Math.max(r, t.R * (1 - (y - t.by) / t.H));
  }
  return r;
}

function createTree() {
  const group = new THREE.Group();
  const rnd = mulberry32(909);

  // trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.48, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x3a241c, roughness: 0.95 })
  );
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // layered, snowy, slightly low-poly boughs
  const greens = [0x0a352d, 0x0d3f33, 0x10493a, 0x125342, 0x155c48, 0x196650];
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdbe8ff, roughness: 0.82, flatShading: true, envMapIntensity: 0.25 });
  TREE_TIERS.forEach((t, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.R, t.H, 11, 1), new THREE.MeshStandardMaterial({ color: greens[i], roughness: 0.86, flatShading: true }));
    cone.position.set(0, t.by + t.H / 2, 0);
    cone.rotation.y = i * 0.55 + 0.2;
    cone.scale.set(1, 1, 0.94);
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    const snow = new THREE.Mesh(new THREE.ConeGeometry(t.R * 0.8, t.H * 0.34, 11, 1), snowMat);
    snow.position.set(0, t.by + t.H - (t.H * 0.34) / 2 + 0.035, 0);
    snow.rotation.y = cone.rotation.y;
    snow.scale.set(1, 1, 0.94);
    snow.castShadow = true;
    group.add(snow);
  });

  // golden bead garland spiralling down the tree
  {
    const pts = [];
    const N = 420;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const y = lerp(1.25, 9.15, t);
      const th = t * Math.PI * 2 * 4.25 + 1.1;
      const r = treeEnvelope(y) + 0.07;
      pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r * 0.94));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2c067, metalness: 1, roughness: 0.28, emissive: 0x422500, emissiveIntensity: 0.45, envMapIntensity: 1.2 });
    const garland = new THREE.Mesh(new THREE.TubeGeometry(curve, 800, 0.036, 5, false), goldMat);
    garland.castShadow = false;
    group.add(garland);
  }

  // baubles
  {
    const palette = [0xc7293a, 0xe8b453, 0xf4ecdf, 0x1a8b75, 0xd76b8a, 0x3f6bd0, 0xf0a23c];
    const count = 46;
    const geo = new THREE.SphereGeometry(1, 20, 14);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.82, envMapIntensity: 1.5, emissive: 0x140b06, emissiveIntensity: 0.5 });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    const colors = palette.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      const y = 1.2 + Math.pow(rnd(), 0.85) * 7.7;
      const th = rnd() * TAU;
      const r = treeEnvelope(y) * (0.84 + rnd() * 0.1) + 0.12;
      const size = 0.15 + rnd() * 0.1;
      dummy.position.set(Math.cos(th) * r, y, Math.sin(th) * r * 0.94);
      dummy.scale.setScalar(size);
      dummy.rotation.set(0, rnd() * TAU, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, colors[Math.floor(rnd() * colors.length)]);
    }
    inst.castShadow = false;
    inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  // twinkling fairy lights wrapped around the boughs
  const lightsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uViewScale: { value: 1500 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase; attribute vec3 aColor;
      uniform float uTime; uniform float uViewScale;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vColor = aColor;
        vTw = 0.62 + 0.38 * sin(uTime * 2.1 + aPhase * 6.283);
        gl_PointSize = aSize * uViewScale / max(1.0, -mv.z) * (0.78 + 0.38 * vTw);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vTw;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 11.0);
        float halo = exp(-d * d * 2.8) * 0.34;
        float arms = smoothstep(0.07, 0.0, abs(q.x)) * smoothstep(0.5, 0.06, abs(q.y))
                   + smoothstep(0.07, 0.0, abs(q.y)) * smoothstep(0.5, 0.06, abs(q.x));
        float a = clamp(core + halo + arms * 0.35, 0.0, 1.0);
        gl_FragColor = vec4(vColor * (1.2 + vTw * 1.5), a);
      }
    `,
  });
  {
    const N = 210;
    const positions = [];
    const sizes = [];
    const phases = [];
    const colors = [];
    const palette = [
      [new THREE.Color(0xffcf7a), 0.58],
      [new THREE.Color(0xff6f61), 0.14],
      [new THREE.Color(0x8bf5df), 0.12],
      [new THREE.Color(0xffa3d4), 0.09],
      [new THREE.Color(0xfff0c9), 0.07],
    ];
    const pick = () => {
      let r = rnd();
      for (const [c, w] of palette) { if (r < w) return c; r -= w; }
      return palette[0][0];
    };
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const y = lerp(1.15, 9.08, Math.pow(t, 0.96)) + (rnd() - 0.5) * 0.16;
      const th = t * Math.PI * 2 * 6.1 + 0.7 + (rnd() - 0.5) * 0.12;
      const r = treeEnvelope(Math.min(9.35, y)) + 0.13 + rnd() * 0.06;
      positions.push(Math.cos(th) * r, y, Math.sin(th) * r * 0.94);
      sizes.push(0.07 + rnd() * 0.085);
      phases.push(rnd());
      const c = pick();
      colors.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
    const points = new THREE.Points(g, lightsMat);
    points.frustumCulled = false;
    points.renderOrder = 4;
    group.add(points);
  }

  // star topper
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 9.88, 0.02);
  group.add(starGroup);
  {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.7 : 0.3;
      const a = (i / 10) * TAU + Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.055, bevelSegments: 3, curveSegments: 4 });
    geo.center();
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffcf6d, metalness: 0.75, roughness: 0.18, emissive: 0xffad3a, emissiveIntensity: 2.3, envMapIntensity: 1.2 });
    const star = new THREE.Mesh(geo, starMat);
    star.castShadow = false;
    starGroup.add(star);
    starGroup.userData.star = star;
  }
  const flareTex = makeFlareTexture();
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.7 }));
  flare.scale.set(4.6, 4.6, 1);
  flare.position.set(0, 0.0, -0.1);
  starGroup.add(flare);
  starGroup.userData.flare = flare;

  const starHit = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  starHit.position.set(0, 0.0, 0.1);
  starHit.userData.starHit = true;
  starGroup.add(starHit);

  return { group, starGroup, starHit, lightsMat, flare };
}

/* ----------------------------- snowman ------------------------------ */

function createSnowman() {
  const g = new THREE.Group();
  const snow = new THREE.MeshStandardMaterial({ color: 0xe9f0ff, roughness: 0.82, envMapIntensity: 0.25 });
  const body = (r, y, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), snow);
    m.position.y = y;
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  body(0.55, 0.5, 1.05, 0.95, 1.0);
  body(0.4, 1.15, 1.0, 0.98, 1.0);
  body(0.29, 1.63, 1.0, 1.0, 0.96);

  const coal = new THREE.MeshStandardMaterial({ color: 0x15141b, roughness: 0.5 });
  // eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), coal);
    eye.position.set(s * 0.095, 1.7, 0.258);
    g.add(eye);
  }
  // carrot nose
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0xef7f2e, roughness: 0.6 }));
  carrot.rotation.x = Math.PI / 2;
  carrot.position.set(0.02, 1.62, 0.41);
  carrot.castShadow = true;
  g.add(carrot);
  // smile of coals
  for (let i = 0; i < 5; i++) {
    const a = lerp(-0.65, 0.65, i / 4);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), coal);
    dot.position.set(Math.sin(a) * 0.16, 1.53 - Math.cos(a * 1.2) * 0.025 + (1 - Math.cos(a)) * 0.02, 0.235 + Math.cos(a) * 0.04);
    g.add(dot);
  }
  // buttons
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), coal);
    b.position.set(0.0, 0.98 - i * 0.24, 0.385 + i * 0.025);
    b.scale.z = 0.5;
    g.add(b);
  }
  // scarf
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb32637, roughness: 0.8 });
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 12, 36), scarfMat);
  scarf.position.set(0, 1.36, 0.0);
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(1.0, 0.92, 1.0);
  scarf.castShadow = true;
  g.add(scarf);
  const tail = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.52, 0.07, 3, 0.03), scarfMat);
  tail.position.set(0.21, 1.1, 0.36);
  tail.rotation.z = -0.16;
  tail.rotation.x = -0.12;
  tail.castShadow = true;
  g.add(tail);
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: 0xf3e7cf, roughness: 0.8 }));
  tailTip.position.set(0.25, 0.86, 0.385);
  tailTip.rotation.z = -0.16;
  g.add(tailTip);
  // top hat
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x1b1a29, roughness: 0.55, metalness: 0.1 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.38, 0.055, 28), hatMat);
  brim.position.set(0, 1.895, 0);
  brim.rotation.z = 0.09;
  brim.castShadow = true;
  g.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.25, 0.4, 28), hatMat);
  crown.position.set(-0.02, 2.11, 0);
  crown.rotation.z = 0.09;
  crown.castShadow = true;
  g.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.254, 0.26, 0.085, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xb32637, roughness: 0.7, side: THREE.DoubleSide }));
  band.position.set(-0.006, 1.975, 0);
  band.rotation.z = 0.09;
  g.add(band);
  // twig arms
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x3a251c, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.62, 6), twigMat);
    arm.position.set(s * 0.55, 1.28, 0.02);
    arm.rotation.z = s * 1.05;
    arm.castShadow = true;
    g.add(arm);
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.24, 6), twigMat);
    twig.position.set(s * 0.8, 1.37, 0.04);
    twig.rotation.z = s * 0.35;
    g.add(twig);
  }
  return g;
}

/* ============================== WORLD =============================== */

export class ChristmasWorld {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.entered = false;
    this.interactive = true;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.isTouch = window.matchMedia('(pointer: coarse)').matches;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050816);
    this.scene.fog = new THREE.FogExp2(0x0b1230, 0.019);

    this.camera = new THREE.PerspectiveCamera(36, this.w / this.h, 0.1, 320);

    // studio reflections for glasses, baubles, gold and hair
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.2;
    pmrem.dispose();

    this._lastTime = performance.now() / 1000;
    this._elapsed = 0;
    this.viewScale = 1500;
    this.baseDist = 12;
    this.targetZoom = 1;
    this.zoom = 1;
    this.introOffset = 1.14;
    this.pointerX = 0;
    this.pointerY = 0;
    this.smoothX = 0;
    this.smoothY = 0;

    // character rotation controls
    this.yaw = 0;
    this.targetYaw = 0;
    this.lastInteraction = performance.now();
    this.pointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.hoverChar = false;
    this.hoverStar = false;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    this.shootingStars = [];
    this.shootingTimer = 4;
    this.starSpawnCounter = 0;

    this.buildScene();
    this.buildComposer();
    this.bindEvents();
    this.resize();
  }

  /* ------------------------------- build ------------------------------ */

  buildScene() {
    const scene = this.scene;

    this.moon = createMoon();
    scene.add(this.moon);
    this.sky = createSky();
    scene.add(this.sky);
    this.stars = createStars();
    scene.add(this.stars);
    this.aurora = createAurora();
    scene.add(this.aurora.group);
    this.ground = createGround();
    scene.add(this.ground);

    // distant mountains
    {
      const mountainMat = new THREE.MeshStandardMaterial({ color: 0x46578f, roughness: 0.95, flatShading: true });
      const peakMat = new THREE.MeshStandardMaterial({ color: 0xb9c9ef, roughness: 0.9, flatShading: true });
      const defs = [
        [-38, -88, 23, 30, 0.3], [-15, -104, 27, 36, 1.0], [17, -96, 25, 33, 2.1], [43, -86, 21, 28, 2.8], [-65, -80, 21, 27, 1.6], [68, -74, 22, 28, 0.7],
      ];
      for (const [x, z, R, H, rot] of defs) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(R, H, 6, 2), mountainMat);
        m.position.set(x, H / 2 - 3, z);
        m.rotation.y = rot;
        scene.add(m);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(R * 0.55, H * 0.42, 6, 1), peakMat);
        cap.position.set(x, H - (H * 0.42) / 2 - 3 + 0.1, z);
        cap.rotation.y = rot;
        scene.add(cap);
      }
    }

    this.forest = createForest();
    scene.add(this.forest);

    // main tree
    this.tree = createTree();
    this.tree.group.scale.setScalar(0.68);
    scene.add(this.tree.group);

    // snow blanket under the tree
    this.treeBase = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xe3edff, roughness: 0.86 })
    );
    this.treeBase.scale.set(2.5, 0.34, 2.05);
    this.treeBase.position.set(0, -0.04, 0.25);
    this.treeBase.receiveShadow = true;
    scene.add(this.treeBase);

    // gifts
    const giftDefs = [
      { dx: -1.28, dz: 1.62, w: 1.0, h: 0.8, d: 0.88, color: 0xa61f37, ribbon: 0xf1c56d, rot: 0.28 },
      { dx: 0.7, dz: 1.72, w: 0.72, h: 0.62, d: 0.7, color: 0xf2e8d4, ribbon: 0xb2243c, rot: -0.3 },
      { dx: 1.38, dz: 1.05, w: 0.7, h: 0.92, d: 0.68, color: 0x105e49, ribbon: 0xf5e7c8, rot: 0.12 },
      { dx: -1.85, dz: 0.85, w: 0.8, h: 0.56, d: 0.74, color: 0xd98a94, ribbon: 0xfff4df, rot: -0.18 },
      { dx: -0.25, dz: 2.22, w: 0.5, h: 0.44, d: 0.5, color: 0x1e3370, ribbon: 0xf1c56d, rot: 0.5 },
      { dx: 1.5, dz: 0.2, w: 0.64, h: 0.52, d: 0.6, color: 0x9e1d35, ribbon: 0xf5e7c8, rot: 0.6 },
    ];
    this.gifts = giftDefs.map((def) => {
      const g = makeGift(def);
      g.rotation.y = def.rot;
      g.userData.def = def;
      scene.add(g);
      return g;
    });

    // a lone present in the snow near her
    this.looseGift = makeGift({ w: 0.56, h: 0.46, d: 0.52, color: 0xa61f37, ribbon: 0xf1c56d, rot: 0 });
    this.looseGift.position.set(-2.35, groundHeight(-2.35, 1.55) - 0.01, 1.55);
    this.looseGift.rotation.y = 0.5;
    scene.add(this.looseGift);

    // snowman
    this.snowman = createSnowman();
    scene.add(this.snowman);

    // lights
    this.hemi = new THREE.HemisphereLight(0x8ea7ff, 0x1b1a3a, 0.32);
    scene.add(this.hemi);

    this.moonLight = new THREE.DirectionalLight(0xc3d8ff, 1.05);
    this.moonLight.position.set(-7, 12, 8);
    this.moonLight.target.position.set(0, 2.6, 0);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(2048, 2048);
    this.moonLight.shadow.camera.left = -8;
    this.moonLight.shadow.camera.right = 8;
    this.moonLight.shadow.camera.top = 9;
    this.moonLight.shadow.camera.bottom = -3;
    this.moonLight.shadow.camera.near = 1;
    this.moonLight.shadow.camera.far = 34;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.025;
    scene.add(this.moonLight, this.moonLight.target);

    this.rimLight = new THREE.DirectionalLight(0xffad6e, 0.85);
    this.rimLight.position.set(5.5, 5.5, -6.5);
    this.rimLight.target.position.set(0, 3, 0);
    scene.add(this.rimLight, this.rimLight.target);

    this.warmKey = new THREE.PointLight(0xffcf9e, 11, 22, 2);
    this.warmKey.position.set(4.2, 4.9, 5.4);
    scene.add(this.warmKey);

    this.coolFill = new THREE.PointLight(0x6f92ff, 6.5, 20, 2);
    this.coolFill.position.set(-4.6, 4.0, 4.4);
    scene.add(this.coolFill);

    this.treeWarm = new THREE.PointLight(0xffad5c, 8, 12, 2);
    this.treeWarm.position.set(2.4, 2.6, -2.2);
    scene.add(this.treeWarm);

    this.starLight = new THREE.PointLight(0xffc466, 4.5, 9, 2);
    scene.add(this.starLight);

    // her
    this.character = createCharacter();
    this.charBaseScale = 0.94;
    this.charBaseY = 0.41;
    this.character.root.position.set(0, this.charBaseY, 0.36);
    this.character.root.scale.setScalar(this.charBaseScale);
    scene.add(this.character.root);

    // snow mound stage with a halo of fairy lights
    this.mound = new THREE.Mesh(
      new THREE.SphereGeometry(1, 56, 28, 0, TAU, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xeaf1ff, roughness: 0.84, envMapIntensity: 0.3 })
    );
    this.mound.scale.set(2.15, 0.44, 1.7);
    this.mound.position.set(0, -0.015, 0.42);
    this.mound.receiveShadow = true;
    scene.add(this.mound);

    // a soft ring of glowing bulbs circling her little snow stage
    {
      const glowTex = makeGlowTexture();
      const N = 26;
      const pos = [];
      const coreGeo = new THREE.SphereGeometry(0.032, 10, 8);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffdda0 });
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU;
        const x = Math.cos(a) * 2.28;
        const z = 0.42 + Math.sin(a) * 1.84;
        const y = groundHeight(x, z) + 0.075 + Math.max(0, Math.sin(a)) * 0.025;
        pos.push(x, y, z);
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.set(x, y, z);
        scene.add(core);
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const ringGlow = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex, color: 0xffc77d, size: 0.62, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
      ringGlow.renderOrder = 5;
      scene.add(ringGlow);
    }

    // soft footprints wandering up to the stage
    {
      const printMat = new THREE.MeshStandardMaterial({ color: 0xaebfe0, roughness: 0.9, transparent: true, opacity: 0.72, depthWrite: false });
      const prints = [
        [-1.38, 4.55, -0.1, 0.55], [-0.94, 4.35, 0.14, 0.55],
        [-1.08, 3.92, -0.15, 0.5], [-0.66, 3.73, 0.12, 0.5],
        [-0.82, 3.3, -0.14, 0.5], [-0.42, 3.1, 0.04, 0.5],
      ];
      for (const [x, z, off, ry] of prints) {
        const p = new THREE.Mesh(new THREE.CircleGeometry(0.115, 18), printMat);
        p.rotation.x = -Math.PI / 2;
        p.rotation.z = ry;
        p.scale.set(1, 1.65, 1);
        p.position.set(x + off, groundHeight(x, z) + 0.016, z);
        p.renderOrder = 1;
        scene.add(p);
      }
    }

    // snowflakes & drifting golden motes
    const snowCount = this.isTouch ? 700 : 1200;
    this.snow = createSnow(snowCount);
    scene.add(this.snow);
    this.motes = createMotes(this.isTouch ? 46 : 70);
    scene.add(this.motes);

    // dreamy background bokeh
    {
      const glowTex = makeGlowTexture();
      const rnd = mulberry32(314);
      const cols = [0xffc36e, 0xff7f8e, 0x8fe7ff, 0xffe0a8, 0xbf9cff];
      this.bokeh = [];
      for (let i = 0; i < 16; i++) {
        const m = new THREE.SpriteMaterial({ map: glowTex, color: cols[i % cols.length], transparent: true, opacity: 0.1 + rnd() * 0.15, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
        const s = new THREE.Sprite(m);
        const x = (rnd() - 0.5) * 34;
        const y = 0.8 + rnd() * 5.5;
        const z = -18 + rnd() * 11;
        s.position.set(x, y, z);
        const sc = 0.9 + rnd() * 1.8;
        s.scale.set(sc, sc, 1);
        s.userData = { baseY: y, phase: rnd() * TAU, speed: 0.2 + rnd() * 0.3, baseO: m.opacity };
        scene.add(s);
        this.bokeh.push(s);
      }
    }

    // shooting stars
    this.initShootingStars();
  }

  initShootingStars() {
    const mat = (opacity) => new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; varying vec2 vUv;
        void main(){
          float across = smoothstep(0.5, 0.06, abs(vUv.y - 0.5));
          float along = pow(vUv.x, 2.6) * smoothstep(0.0, 0.12, vUv.x);
          float head = pow(vUv.x, 22.0);
          float a = (along * across * 0.8 + head * across) * uOpacity;
          vec3 col = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.94, 0.82), vUv.x);
          gl_FragColor = vec4(col * (1.2 + head * 2.0), a);
        }
      `,
    });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(0));
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = -3;
      this.scene.add(m);
      this.shootingStars.push({ mesh: m, active: false, t: 0, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), len: 7, width: 0.16, bend: 0.6 });
    }
  }

  spawnShootingStar(forced = false) {
    const s = this.shootingStars.find((x) => !x.active);
    if (!s) return;
    const rnd = Math.random;
    const sx = 7 + rnd() * 13;
    const sy = 13 + rnd() * 7;
    s.from.set(sx, sy, -28 - rnd() * 8);
    s.to.set(sx - (7 + rnd() * 5), sy - (2.2 + rnd() * 2.2), s.from.z);
    s.len = 5.5 + rnd() * 3.5;
    s.width = 0.14 + rnd() * 0.1;
    s.bend = (rnd() - 0.5) * 1.6;
    s.dur = 0.9 + rnd() * 0.7;
    s.t = 0;
    s.active = true;
    s.mesh.visible = true;
  }

  buildComposer() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.w, this.h), 0.3, 0.48, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  /* ----------------------------- layout ------------------------------- */

  resize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    const aspect = this.w / this.h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.isTouch ? 1.55 : 1.8);
    this.dpr = dpr;

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(this.w, this.h);
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.viewScale = (this.h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));

    // responsive composition
    const sWide = ss(0.55, 1.35, aspect);
    const fitW = lerp(5.95, 13.3, ss(0.46, 1.35, aspect));
    const fitH = 8.5;
    const visH = Math.max(fitH, fitW / aspect);
    this.baseDist = visH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.visH = visH;

    this.camTargetX = lerp(0.4, 0.58, sWide);
    this.camTargetY = lerp(3.36, 3.56, sWide);
    this.camLift = lerp(1.36, 0.92, sWide);

    const treeX = lerp(1.42, 2.38, sWide);
    const treeZ = lerp(-4.55, -3.85, sWide);
    this.treeX = treeX;
    this.treeZ = treeZ;
    this.tree.group.position.set(treeX, 0, treeZ);
    this.tree.group.scale.setScalar(0.68);
    this.treeBase.position.set(treeX, -0.05, treeZ + 0.2);
    this.treeWarm.position.set(treeX, 2.7, treeZ + 1.9);
    this.starLight.position.set(treeX, 6.6, treeZ + 0.4);

    // keep the moon in frame on narrow phones
    const moonShift = 1 - ss(0.46, 0.74, aspect);
    this.moon.position.set(lerp(-10.6, -6.75, moonShift), 15.4, -43);

    for (const g of this.gifts) {
      const { dx, dz } = g.userData.def;
      const x = treeX + dx * 0.96;
      const z = treeZ + dz;
      g.position.set(x, groundHeight(x, z) - 0.02, z);
    }

    // snowman moves behind her on narrow screens
    this.snowman.position.set(lerp(-2.95, -1.85, 1 - sWide), groundHeight(lerp(-2.95, -1.85, 1 - sWide), lerp(-2.7, -4.9, 1 - sWide)) - 0.04, lerp(-2.7, -4.9, 1 - sWide));
    this.snowman.scale.setScalar(lerp(1.0, 0.9, 1 - sWide));
    this.snowman.rotation.y = lerp(0.35, 0.15, sWide);

    // shadows follow the tree & stage
    this.moonLight.shadow.camera.updateProjectionMatrix();

    // shader scale uniforms
    this.stars.material.uniforms.uViewScale.value = this.viewScale;
    this.snow.material.uniforms.uViewScale.value = this.viewScale;
    this.snow.material.uniforms.uDpr.value = dpr;
    this.motes.material.uniforms.uViewScale.value = this.viewScale;
    this.tree.lightsMat.uniforms.uViewScale.value = this.viewScale;
  }

  /* ------------------------------ input ------------------------------- */

  bindEvents() {
    const el = this.canvas;

    this.onPointerDown = (e) => {
      if (!this.interactive) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      el.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.lastInteraction = performance.now();
      if (this.pointers.size === 1) {
        this.drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, startTime: performance.now(), startYaw: this.targetYaw, moved: false, type: e.pointerType };
        el.classList.add('is-grabbing');
      } else if (this.pointers.size === 2) {
        const p = [...this.pointers.values()];
        this.pinch = { startDist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), startZoom: this.targetZoom };
        this.drag = null;
        el.classList.remove('is-grabbing');
      }
    };

    this.onPointerMove = (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pinch && this.pointers.size >= 2) {
        const p = [...this.pointers.values()];
        const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        this.targetZoom = clamp(this.pinch.startZoom * (this.pinch.startDist / Math.max(40, dist)), 0.82, 1.34);
        this.lastInteraction = performance.now();
        return;
      }
      if (this.drag && this.drag.id === e.pointerId) {
        const dx = e.clientX - this.drag.lastX;
        const dy = e.clientY - this.drag.lastY;
        if (!this.drag.moved && Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) > 6) {
          this.drag.moved = true;
        }
        if (this.drag.moved) {
          this.targetYaw += dx * 0.0088;
          this.lastInteraction = performance.now();
        }
        this.drag.lastX = e.clientX;
        this.drag.lastY = e.clientY;
        return;
      }
      if (e.pointerType === 'mouse' && this.interactive) this.updateHover(e.clientX, e.clientY);
    };

    this.onPointerUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.drag && this.drag.id === e.pointerId) {
        const drag = this.drag;
        this.drag = null;
        el.classList.remove('is-grabbing');
        const quick = performance.now() - drag.startTime < 650;
        if (!drag.moved && quick && this.interactive) this.handleClick(e.clientX, e.clientY);
        this.lastInteraction = performance.now();
      }
    };

    this.onPointerCancel = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.drag && this.drag.id === e.pointerId) {
        this.drag = null;
        el.classList.remove('is-grabbing');
      }
      if (this.pointers.size < 2) this.pinch = null;
    };

    this.onWheel = (e) => {
      if (!this.interactive) return;
      e.preventDefault();
      this.targetZoom = clamp(this.targetZoom - e.deltaY * 0.00085, 0.82, 1.34);
      this.lastInteraction = performance.now();
    };

    this.onWindowPointerMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      this.pointerX = (e.clientX / this.w) * 2 - 1;
      this.pointerY = (e.clientY / this.h) * 2 - 1;
    };
    this.onPointerLeave = () => {
      if (this.hoverChar || this.hoverStar) {
        this.hoverChar = false;
        this.hoverStar = false;
        this.character.setHover(false);
        el.classList.remove('is-pointing');
        this.callbacks.onHoverChange?.(false);
      }
    };

    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerCancel);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', this.onWindowPointerMove);
  }

  raycast(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const charHits = this.raycaster.intersectObject(this.character.root, true);
    const starHits = this.raycaster.intersectObject(this.tree.starHit, false);
    return { char: charHits.length > 0, star: starHits.length > 0 };
  }

  updateHover(x, y) {
    const hit = this.raycast(x, y);
    if (hit.char !== this.hoverChar) {
      this.hoverChar = hit.char;
      this.character.setHover(hit.char);
    }
    this.hoverStar = hit.star;
    const pointing = hit.char || hit.star;
    this.canvas.classList.toggle('is-pointing', pointing);
    this.callbacks.onHoverChange?.(pointing);
  }

  handleClick(x, y) {
    const hit = this.raycast(x, y);
    if (hit.char) {
      this.character.triggerPop();
      this.callbacks.onCharacterClick?.();
    } else if (hit.star) {
      this.callbacks.onStarClick?.();
    }
  }

  /* --------------------------- public controls ------------------------ */

  enter() {
    this.entered = true;
    this.lastInteraction = performance.now();
    this.spawnShootingStar(true);
    setTimeout(() => this.spawnShootingStar(true), 420);
  }

  setInteractive(value) {
    this.interactive = value;
    if (!value) {
      this.drag = null;
      this.pinch = null;
      this.pointers.clear();
      this.canvas.classList.remove('is-grabbing');
      if (this.hoverChar || this.hoverStar) {
        this.hoverChar = false;
        this.hoverStar = false;
        this.character.setHover(false);
        this.canvas.classList.remove('is-pointing');
      }
    } else {
      this.lastInteraction = performance.now();
    }
  }

  /** Make a little wish: a flurry of shooting stars. */
  wish() {
    for (let i = 0; i < 3; i++) {
      setTimeout(() => this.spawnShootingStar(true), i * 130);
    }
  }

  /** Screen-space point just above her head, used to anchor the speech bubble. */
  getBubbleAnchor() {
    const v = new THREE.Vector3(0, this.charBaseY + 5.72 * this.charBaseScale, 0.36);
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.w,
      y: (-v.y * 0.5 + 0.5) * this.h,
      visible: v.z < 1,
    };
  }

  /** Screen-space point around her heart, used to launch little hearts. */
  getHeartOrigin() {
    const v = new THREE.Vector3(0, this.charBaseY + 3.4 * this.charBaseScale, 0.36).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.w,
      y: (-v.y * 0.5 + 0.5) * this.h,
    };
  }

  /* ------------------------------ frame ------------------------------- */

  update() {
    const now = performance.now() / 1000;
    const dt = Math.min(Math.max(now - this._lastTime, 0), 0.05);
    this._lastTime = now;
    this._elapsed += dt;
    const t = this._elapsed;

    // intro dolly
    const introTarget = this.entered ? 1.0 : 1.14;
    this.introOffset += (introTarget - this.introOffset) * (1 - Math.exp(-dt * (this.entered ? 1.7 : 0.8)));
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 5));

    // idle drift back to face the viewer
    if (!this.drag && !this.pinch && this.interactive) {
      const idleFor = (performance.now() - this.lastInteraction) / 1000;
      if (idleFor > 3.6) {
        const nearest = Math.round(this.targetYaw / TAU) * TAU;
        this.targetYaw += (nearest - this.targetYaw) * (1 - Math.exp(-dt * 1.05));
      }
    }
    this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-dt * 9));
    const idleSway = Math.sin(t * 0.5) * 0.028 + (this.drag?.moved ? 0 : 0);
    this.character.root.rotation.y = this.yaw + idleSway;

    this.smoothX += (this.pointerX - this.smoothX) * (1 - Math.exp(-dt * 2.4));
    this.smoothY += (this.pointerY - this.smoothY) * (1 - Math.exp(-dt * 2.4));

    // camera
    const aspect = this.w / this.h;
    const parallax = aspect < 0.8 ? 0.25 : 0.55;
    const camZ = this.baseDist * this.zoom * this.introOffset;
    const camX = this.camTargetX + this.smoothX * parallax + Math.sin(t * 0.13) * 0.12;
    const camY = this.camTargetY + this.camLift + this.smoothY * -0.15 + Math.sin(t * 0.17) * 0.06;
    this.camera.position.set(camX, camY, camZ + 0.36);
    this.camera.lookAt(this.camTargetX + this.smoothX * 0.12, this.camTargetY + 0.06, 0.36);

    // character
    this.character.update(t, dt);

    // twinkles
    this.stars.material.uniforms.uTime.value = t;
    this.moon.material.uniforms.uTime.value = t;
    this.snow.material.uniforms.uTime.value = t;
    this.motes.material.uniforms.uTime.value = t;
    this.tree.lightsMat.uniforms.uTime.value = t;
    this.aurora.mats.forEach((m) => { m.uniforms.uTime.value = t; });

    // tree star breathing
    const star = this.tree.starGroup;
    star.rotation.y = Math.sin(t * 0.55) * 0.28;
    star.rotation.z = Math.sin(t * 0.4 + 0.5) * 0.05;
    star.position.y = 9.88 + Math.sin(t * 1.3) * 0.035;
    const pulse = 0.88 + 0.12 * Math.sin(t * 1.7);
    this.tree.flare.material.opacity = 0.62 * pulse;
    this.tree.flare.scale.setScalar(4.6 + Math.sin(t * 1.7) * 0.3);
    this.starLight.intensity = 4.2 + Math.sin(t * 1.7) * 1.0;

    // bokeh float
    for (const b of this.bokeh) {
      const u = b.userData;
      b.position.y = u.baseY + Math.sin(t * u.speed + u.phase) * 0.28;
      b.material.opacity = u.baseO * (0.72 + 0.28 * Math.sin(t * u.speed * 1.6 + u.phase));
    }

    // shooting stars
    this.shootingTimer -= dt;
    if (this.entered && this.shootingTimer <= 0) {
      this.shootingTimer = 4.5 + Math.random() * 5.5;
      this.spawnShootingStar();
    }
    for (const s of this.shootingStars) {
      if (!s.active) continue;
      s.t += dt / s.dur;
      const p = s.t;
      if (p >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const e = p * p * (3 - 2 * p) * 0.35 + p * 0.65;
      const x = lerp(s.from.x, s.to.x, e);
      const y = lerp(s.from.y, s.to.y, e) + Math.sin(p * Math.PI) * s.bend;
      s.mesh.position.set(x, y, s.from.z);
      const ang = Math.atan2(s.to.y - s.from.y + Math.cos(p * Math.PI) * s.bend * 0.5, s.to.x - s.from.x);
      s.mesh.rotation.z = ang;
      const fade = Math.sin(Math.min(1, p * 1.25) * Math.PI);
      s.mesh.scale.set(s.len * (0.55 + 0.45 * Math.sin(p * Math.PI)), s.width, 1);
      s.mesh.material.uniforms.uOpacity.value = clamp(fade * 1.25, 0, 1);
    }

    this.composer.render(dt);
  }

  start() {
    this._lastTime = performance.now() / 1000;
    this.renderer.setAnimationLoop(() => this.update());
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    const el = this.canvas;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('wheel', this.onWheel);
    this.envTex?.dispose();
    this.composer?.dispose?.();
    this.renderer.dispose();
  }
}
