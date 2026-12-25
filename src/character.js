import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  A little love letter, modelled by hand.
 *  Stylised full-body 3D portrait of "her": round silver glasses,
 *  sleek tied-back hair with a low ponytail, a blue striped shirt
 *  with a white lace collar and ribbon bow, wide cream trousers
 *  and chunky white sneakers — both hands making finger hearts.
 * ------------------------------------------------------------------ */

const SKIN = 0xefb795;
const SKIN_WARM = 0xe39b7a;
const lerp = THREE.MathUtils.lerp;

function mat(params) {
  return new THREE.MeshPhysicalMaterial(params);
}

function cloth(params) {
  return new THREE.MeshStandardMaterial(params);
}

function mesh(geometry, material, cast = true, receive = false) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** Soft ellipsoid built from a high-res sphere. */
function ellipsoid(sx, sy, sz, material, ws = 32, hs = 24) {
  const m = mesh(new THREE.SphereGeometry(1, ws, hs), material);
  m.scale.set(sx, sy, sz);
  return m;
}

/** Capsule stretched between two points. */
function capsuleBetween(a, b, radius, material, radial = 20) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const m = mesh(new THREE.CapsuleGeometry(radius, len, 8, radial), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Tube with a radius that changes along its length. */
function taperedTube(points, radiusFn, tubularSegments = 36, radialSegments = 12, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const r = radiusFn(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      N.copy(n).multiplyScalar(cos).addScaledVector(b, sin);
      B.set(0, 0, 0);
      positions.push(P.x + N.x * r, P.y + N.y * r, P.z + N.z * r);
      normals.push(N.x, N.y, N.z);
      uvs.push(j / radialSegments, t);
    }
  }
  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = a + row;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

function bentPlane(w, h, material, kx = 0.8, ky = 0.1, segX = 14, segY = 6) {
  const g = new THREE.PlaneGeometry(w, h, segX, segY);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, -kx * x * x - ky * y * y);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return mesh(g, material, false, false);
}

/* ----------------------------- textures ---------------------------- */

function makeShirtTexture() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');

  // soft white shirting
  ctx.fillStyle = '#f6f5ef';
  ctx.fillRect(0, 0, S, S);

  // vertical blue ticking stripes (the texture wraps once around the torso)
  const pairs = 30;
  const pw = S / pairs;
  for (let i = 0; i < pairs; i++) {
    const x = i * pw + pw * 0.34;
    const grad = ctx.createLinearGradient(x, 0, x + pw * 0.34, 0);
    grad.addColorStop(0, '#9dbde0');
    grad.addColorStop(0.5, '#b3cfea');
    grad.addColorStop(1, '#96b7dc');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, pw * 0.34, S);
    // faint woven thread lines
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + pw * 0.15, 0, 1.5, S);
    ctx.fillStyle = 'rgba(70,105,160,0.10)';
    ctx.fillRect(x, 0, 1.5, S);
  }

  // tiny fabric grain
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,60,100,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  // centre placket (front of torso is at the middle of the texture)
  const px = S * 0.5;
  const placketW = 76;
  const pg = ctx.createLinearGradient(px - placketW / 2, 0, px + placketW / 2, 0);
  pg.addColorStop(0, '#e7e3d8');
  pg.addColorStop(0.08, '#fbfaf5');
  pg.addColorStop(0.5, '#fefdf9');
  pg.addColorStop(0.92, '#fbfaf5');
  pg.addColorStop(1, '#ddd8cc');
  ctx.fillStyle = pg;
  ctx.fillRect(px - placketW / 2, 0, placketW, S);
  ctx.strokeStyle = 'rgba(90,110,145,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - placketW / 2 - 5, 0);
  ctx.lineTo(px - placketW / 2 - 5, S);
  ctx.moveTo(px + placketW / 2 + 5, 0);
  ctx.lineTo(px + placketW / 2 + 5, S);
  ctx.stroke();

  // pearl buttons (texture v=0 is the hem, so canvas y runs top -> bottom)
  const buttonY = [0.075, 0.25, 0.45, 0.67, 0.9];
  for (const f of buttonY) {
    const by = S * (1 - f);
    const r = 13;
    const g = ctx.createRadialGradient(px - 4, by - 5, 2, px, by, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#f4eee1');
    g.addColorStop(1, '#c7bca8');
    ctx.fillStyle = 'rgba(60,50,40,0.16)';
    ctx.beginPath();
    ctx.ellipse(px + 2, by + 3, r * 1.05, r * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(110,95,75,0.55)';
    ctx.beginPath();
    ctx.arc(px - 3.5, by, 1.9, 0, Math.PI * 2);
    ctx.arc(px + 3.5, by, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeSleeveTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f5ef';
  ctx.fillRect(0, 0, S, S);
  const pairs = 14;
  const pw = S / pairs;
  for (let i = 0; i < pairs; i++) {
    const x = i * pw + pw * 0.34;
    const g = ctx.createLinearGradient(x, 0, x + pw * 0.34, 0);
    g.addColorStop(0, '#9dbde0');
    g.addColorStop(0.5, '#b5d0ea');
    g.addColorStop(1, '#96b7dc');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw * 0.34, S);
  }
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,60,100,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeIrisTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;

  // warm amber ring toward the bottom of the iris
  const g = ctx.createRadialGradient(cx, cy, 14, cx, cy, 112);
  g.addColorStop(0, '#160c08');
  g.addColorStop(0.34, '#2c1710');
  g.addColorStop(0.52, '#3c2014');
  g.addColorStop(0.72, '#63381f');
  g.addColorStop(0.88, '#8a562f');
  g.addColorStop(0.96, '#3c2116');
  g.addColorStop(1.0, 'rgba(28,14,10,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.fill();

  // iris fibres
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 100, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + Math.random() * 0.1;
    ctx.strokeStyle = i % 2 ? 'rgba(255,196,128,0.16)' : 'rgba(20,9,6,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.lineTo(cx + Math.cos(a) * (92 + Math.random() * 8), cy + Math.sin(a) * (92 + Math.random() * 8));
    ctx.stroke();
  }
  // amber crescent low in the iris
  const amber = ctx.createRadialGradient(cx, cy + 46, 4, cx, cy + 46, 62);
  amber.addColorStop(0, 'rgba(255,170,96,0.26)');
  amber.addColorStop(1, 'rgba(255,188,112,0)');
  ctx.fillStyle = amber;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();

  // pupil
  ctx.fillStyle = '#0b0707';
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  // limbal ring
  ctx.strokeStyle = 'rgba(24,12,9,0.85)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  // catchlights — big soft one upper-left, tiny one lower-right
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy - 34, 18, 21, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.beginPath();
  ctx.arc(cx + 38, cy + 36, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,236,208,0.55)';
  ctx.beginPath();
  ctx.arc(cx - 8, cy + 62, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeMouthTexture() {
  const W = 640;
  const H = 320;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // open, bright smile
  const mouthPath = new Path2D();
  mouthPath.moveTo(70, 122);
  mouthPath.bezierCurveTo(140, 145, 200, 158, 262, 152);
  mouthPath.bezierCurveTo(292, 148, 308, 138, 320, 138);
  mouthPath.bezierCurveTo(332, 138, 348, 148, 378, 152);
  mouthPath.bezierCurveTo(440, 158, 500, 145, 570, 122);
  mouthPath.bezierCurveTo(548, 196, 486, 252, 414, 276);
  mouthPath.bezierCurveTo(368, 290, 272, 290, 226, 276);
  mouthPath.bezierCurveTo(154, 252, 92, 196, 70, 122);
  mouthPath.closePath();

  ctx.save();
  ctx.fillStyle = '#4a1820';
  ctx.fill(mouthPath);
  ctx.clip(mouthPath);

  // teeth
  const teeth = ctx.createLinearGradient(0, 130, 0, 198);
  teeth.addColorStop(0, '#e7dfd3');
  teeth.addColorStop(0.2, '#fff9ef');
  teeth.addColorStop(0.8, '#f4eee4');
  teeth.addColorStop(1, '#cfc6b9');
  ctx.fillStyle = teeth;
  ctx.beginPath();
  ctx.moveTo(148, 100);
  ctx.lineTo(492, 100);
  ctx.lineTo(486, 184);
  ctx.bezierCurveTo(445, 198, 388, 204, 320, 204);
  ctx.bezierCurveTo(252, 204, 195, 198, 154, 184);
  ctx.closePath();
  ctx.fill();
  // a little depth under the upper teeth
  const teethShade = ctx.createLinearGradient(0, 186, 0, 228);
  teethShade.addColorStop(0, 'rgba(36,8,14,0)');
  teethShade.addColorStop(1, 'rgba(36,8,14,0.6)');
  ctx.fillStyle = teethShade;
  ctx.fillRect(0, 186, W, 60);

  // tooth separations, very soft
  ctx.strokeStyle = 'rgba(120,100,95,0.18)';
  ctx.lineWidth = 3;
  for (const x of [256, 320, 384]) {
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.lineTo(x, 203);
    ctx.stroke();
  }
  // shadow at corners of the mouth
  const cornerL = ctx.createRadialGradient(70, 128, 5, 70, 128, 92);
  cornerL.addColorStop(0, 'rgba(36,8,14,0.65)');
  cornerL.addColorStop(1, 'rgba(36,8,14,0)');
  ctx.fillStyle = cornerL;
  ctx.fillRect(0, 60, 190, 200);
  const cornerR = ctx.createRadialGradient(570, 128, 5, 570, 128, 92);
  cornerR.addColorStop(0, 'rgba(36,8,14,0.65)');
  cornerR.addColorStop(1, 'rgba(36,8,14,0)');
  ctx.fillStyle = cornerR;
  ctx.fillRect(450, 60, 190, 200);
  // soft shade under the upper lip
  const lipShade = ctx.createLinearGradient(0, 128, 0, 158);
  lipShade.addColorStop(0, 'rgba(38,10,15,0.55)');
  lipShade.addColorStop(1, 'rgba(38,10,15,0)');
  ctx.fillStyle = lipShade;
  ctx.fillRect(0, 120, W, 50);
  // warm tongue hint low in the smile
  const tongue = ctx.createRadialGradient(320, 286, 8, 320, 286, 110);
  tongue.addColorStop(0, 'rgba(206,92,102,0.85)');
  tongue.addColorStop(1, 'rgba(140,46,62,0)');
  ctx.fillStyle = tongue;
  ctx.fillRect(180, 228, 280, 80);
  ctx.restore();

  // lips
  const lipColor = (y0, y1) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#e08588');
    g.addColorStop(0.55, '#d16f78');
    g.addColorStop(1, '#dc8a8d');
    return g;
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // upper lip
  ctx.strokeStyle = lipColor(118, 160);
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(72, 122);
  ctx.bezierCurveTo(140, 143, 200, 154, 262, 148);
  ctx.bezierCurveTo(292, 144, 308, 134, 320, 134);
  ctx.bezierCurveTo(332, 134, 348, 144, 378, 148);
  ctx.bezierCurveTo(440, 154, 500, 143, 568, 122);
  ctx.stroke();

  // lower lip
  const low = ctx.createLinearGradient(0, 250, 0, 310);
  low.addColorStop(0, '#dd8a8f');
  low.addColorStop(0.45, '#f0a4a4');
  low.addColorStop(1, '#d07179');
  ctx.strokeStyle = low;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(96, 214);
  ctx.bezierCurveTo(160, 262, 238, 291, 320, 291);
  ctx.bezierCurveTo(402, 291, 480, 262, 544, 214);
  ctx.stroke();

  // glossy highlight on the lower lip
  ctx.fillStyle = 'rgba(255,236,230,0.42)';
  ctx.beginPath();
  ctx.ellipse(320, 284, 58, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(300, 279, 20, 4, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // corners + dimples
  for (const [x, dir] of [[71, -1], [569, 1]]) {
    ctx.fillStyle = '#b85f68';
    ctx.beginPath();
    ctx.arc(x, 122, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,82,86,0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x + dir * 10, 112);
    ctx.quadraticCurveTo(x + dir * 22, 104, x + dir * 24, 90);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBlushTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,116,112,0.56)');
  g.addColorStop(0.45, 'rgba(255,128,122,0.3)');
  g.addColorStop(1, 'rgba(255,140,130,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFrecklesTexture() {
  const W = 512;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const dots = [
    [190, 56, 2.5], [214, 70, 2], [236, 58, 2.2], [258, 74, 1.8], [276, 62, 2.2], [298, 72, 1.8],
    [322, 60, 2.4], [344, 76, 1.9], [132, 68, 2.1], [156, 82, 1.7], [112, 56, 1.7],
    [382, 70, 2.4], [402, 58, 1.8], [428, 76, 2.0], [458, 64, 1.6], [478, 80, 1.8],
    [70, 68, 1.6], [88, 86, 1.4], [244, 88, 1.6], [282, 92, 1.5], [356, 90, 1.6],
  ];
  for (const [x, y, r] of dots) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8);
    g.addColorStop(0, 'rgba(118,66,46,0.72)');
    g.addColorStop(1, 'rgba(124,74,52,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------ shapes ----------------------------- */

function starShape(outer = 1, inner = 0.42) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function starMesh(outer, depth, material) {
  const geo = new THREE.ExtrudeGeometry(starShape(outer, outer * 0.43), {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: outer * 0.07,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.center();
  return mesh(geo, material);
}

/* --------------------------- skirted torso ------------------------- */

function makeTorsoGeometry(radialSegments = 72, rows = 56) {
  const keys = [
    new THREE.Vector3(0.615, 2.22, 0.415),
    new THREE.Vector3(0.568, 2.36, 0.378),
    new THREE.Vector3(0.50, 2.52, 0.328),
    new THREE.Vector3(0.418, 2.72, 0.268),
    new THREE.Vector3(0.398, 2.95, 0.254),
    new THREE.Vector3(0.418, 3.2, 0.268),
    new THREE.Vector3(0.44, 3.42, 0.268),
    new THREE.Vector3(0.43, 3.57, 0.25),
    new THREE.Vector3(0.335, 3.69, 0.212),
    new THREE.Vector3(0.25, 3.75, 0.19),
  ];
  const curve = new THREE.CatmullRomCurve3(keys, false, 'catmullrom', 0.5);
  const samples = [];
  for (let i = 0; i <= rows; i++) samples.push(curve.getPointAt(i / rows));

  const positions = [];
  const uvs = [];
  const indices = [];
  const cols = radialSegments + 1;
  for (let i = 0; i <= rows; i++) {
    const { x: rx, y, z: rz } = samples[i];
    for (let j = 0; j < cols; j++) {
      const u = j / radialSegments;
      const theta = (u - 0.5) * Math.PI * 2;
      positions.push(rx * Math.sin(theta), y, rz * Math.cos(theta));
      uvs.push(u, i / rows);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return { geometry: g, samples };
}

function torsoRadiusAt(samples, y) {
  let best = samples[0];
  let bestD = 1e9;
  for (const s of samples) {
    const d = Math.abs(s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/* ------------------------------ builder ---------------------------- */

export function createCharacter() {
  const root = new THREE.Group();
  root.name = 'her';

  const rig = new THREE.Group();
  root.add(rig);

  /* materials */
  const shirtTex = makeShirtTexture();
  const sleeveTex = makeSleeveTexture();

  const M = {
    skin: mat({ color: SKIN, roughness: 0.56, clearcoat: 0.08, clearcoatRoughness: 0.6, sheen: 0.35, sheenColor: new THREE.Color(0xffd2b8), sheenRoughness: 0.7 }),
    skinWarm: mat({ color: SKIN_WARM, roughness: 0.58, sheen: 0.3, sheenColor: new THREE.Color(0xffc7ae), sheenRoughness: 0.7 }),
    nail: mat({ color: 0xfbd0be, roughness: 0.22, clearcoat: 0.85, clearcoatRoughness: 0.18, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) }),
    hair: new THREE.MeshStandardMaterial({ color: 0x090911, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.0 }),
    hairSoft: new THREE.MeshStandardMaterial({ color: 0x181826, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.0 }),
    eyeWhite: mat({ color: 0xfffbf5, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06 }),
    lash: cloth({ color: 0x1b1211, roughness: 0.55 }),
    brow: cloth({ color: 0x35231e, roughness: 0.66 }),
    lid: cloth({ color: 0x9c6458, roughness: 0.72 }),
    shirt: cloth({ map: shirtTex, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }),
    sleeve: cloth({ map: sleeveTex, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }),
    white: cloth({ color: 0xfbf8f1, roughness: 0.78 }),
    lace: cloth({ color: 0xfffcf6, roughness: 0.62, emissive: 0x2a2620, emissiveIntensity: 0.18 }),
    ribbon: mat({ color: 0xfbf4e8, roughness: 0.34, metalness: 0.05, clearcoat: 0.4, clearcoatRoughness: 0.35, sheen: 0.8, sheenColor: new THREE.Color(0xfff0d8) }),
    pants: cloth({ color: 0xf0e9db, roughness: 0.94 }),
    pantsShade: cloth({ color: 0xe2d9c8, roughness: 0.94 }),
    shoe: cloth({ color: 0xf3ecdf, roughness: 0.62 }),
    sole: cloth({ color: 0xfbf8f2, roughness: 0.78 }),
    metal: cloth({ color: 0xe4e7ec, metalness: 1, roughness: 0.18 }),
    gold: cloth({ color: 0xf2be62, metalness: 1, roughness: 0.22, emissive: 0x3d2400, emissiveIntensity: 0.5 }),
    pearl: mat({ color: 0xfff4e0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.5, sheenColor: new THREE.Color(0xffffff) }),
    lens: mat({ color: 0xcfe6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 }),
  };
  M.metal.envMapIntensity = 1.35;
  M.gold.envMapIntensity = 1.3;
  M.hair.envMapIntensity = 0.0;
  M.hairSoft.envMapIntensity = 0.0;
  M.pearl.envMapIntensity = 0.9;

  /* ---------------------------- shoes ----------------------------- */
  for (const side of [-1, 1]) {
    const foot = new THREE.Group();
    foot.position.set(side * 0.345, 0, 0.03);
    foot.rotation.y = side * -0.07;

    const sole = ellipsoid(0.195, 0.075, 0.375, M.sole, 28, 16);
    sole.position.set(0, 0.078, 0.1);
    foot.add(sole);

    const upper = ellipsoid(0.18, 0.13, 0.335, M.shoe, 28, 18);
    upper.position.set(0, 0.155, 0.115);
    foot.add(upper);

    const toe = ellipsoid(0.162, 0.085, 0.13, M.sole, 24, 14);
    toe.position.set(0.012, 0.122, 0.35);
    foot.add(toe);

    const tongue = ellipsoid(0.09, 0.07, 0.12, M.shoe, 20, 12);
    tongue.position.set(0, 0.24, 0.13);
    foot.add(tongue);

    // laces
    for (let i = 0; i < 3; i++) {
      const lace = capsuleBetween(
        new THREE.Vector3(-0.085, 0.248 - i * 0.013, 0.2 + i * 0.055),
        new THREE.Vector3(0.085, 0.248 - i * 0.013, 0.2 + i * 0.055),
        0.015,
        M.sole,
        10
      );
      foot.add(lace);
    }
    // little heel tab
    const heel = ellipsoid(0.075, 0.075, 0.035, M.sole, 16, 12);
    heel.position.set(0, 0.225, -0.19);
    foot.add(heel);

    rig.add(foot);
  }

  /* ------------------------- wide trousers ------------------------ */
  // hip / pelvis volume
  const hips = ellipsoid(0.64, 0.27, 0.246, M.pants, 40, 24);
  hips.position.set(0, 2.5, 0.0);
  rig.add(hips);

  for (const side of [-1, 1]) {
    const profile = [
      [0.0, 0.255], [0.30, 0.255], [0.345, 0.285], [0.36, 0.42], [0.35, 0.82],
      [0.352, 1.25], [0.36, 1.65], [0.352, 2.02], [0.335, 2.28], [0.325, 2.44], [0.29, 2.58], [0.0, 2.58],
    ];
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 44);
    const leg = mesh(geo, M.pants);
    leg.position.set(side * 0.345, 0, 0.035);
    leg.scale.set(1, 1, 1.06);
    rig.add(leg);

    // turned-up hem / crease ring
    const cuffGeo = new THREE.TorusGeometry(0.344, 0.024, 12, 48);
    const cuff = mesh(cuffGeo, M.pantsShade);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.345, 0.31, 0.035);
    cuff.scale.set(1, 1.06, 1);
    rig.add(cuff);

    // soft vertical crease down the front
    const crease = capsuleBetween(
      new THREE.Vector3(side * 0.345, 0.43, 0.405),
      new THREE.Vector3(side * 0.345, 2.25, 0.375),
      0.011,
      M.pantsShade,
      8
    );
    crease.castShadow = false;
    rig.add(crease);
  }

  /* ----------------------------- torso ---------------------------- */
  const torsoData = makeTorsoGeometry();
  const torso = mesh(torsoData.geometry, M.shirt);
  torso.receiveShadow = true;
  rig.add(torso);

  // soft folded hem of the oversized shirt
  const hem = mesh(new THREE.TorusGeometry(0.612, 0.03, 12, 72), M.white);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1, 0.68, 1);
  hem.position.y = 2.232;
  rig.add(hem);

  // neck
  const neck = mesh(new THREE.CylinderGeometry(0.155, 0.19, 0.4, 28), M.skin);
  neck.position.set(0, 3.94, 0.0);
  rig.add(neck);

  // white mandarin collar + lace edge
  const collarGeo = new THREE.CylinderGeometry(0.242, 0.292, 0.175, 40, 1, true);
  const collar = mesh(collarGeo, M.white);
  collar.position.set(0, 3.77, 0.0);
  collar.scale.set(1, 1, 0.84);
  collar.material.side = THREE.DoubleSide;
  rig.add(collar);

  const collarTop = mesh(new THREE.TorusGeometry(0.242, 0.026, 12, 56), M.white);
  collarTop.rotation.x = Math.PI / 2;
  collarTop.scale.set(1, 0.84, 1);
  collarTop.position.y = 3.855;
  rig.add(collarTop);

  const collarBottom = mesh(new THREE.TorusGeometry(0.292, 0.024, 12, 56), M.white);
  collarBottom.rotation.x = Math.PI / 2;
  collarBottom.scale.set(1, 0.84, 1);
  collarBottom.position.y = 3.69;
  rig.add(collarBottom);

  // scalloped lace trim: tiny loops around the top edge
  const laceGeo = new THREE.SphereGeometry(0.036, 12, 10);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const bead = mesh(laceGeo, M.lace);
    bead.position.set(Math.sin(a) * 0.25, 3.884 + Math.sin(i * 2.4) * 0.006, Math.cos(a) * 0.25 * 0.84);
    bead.scale.set(1.25, 0.62, 1.25);
    rig.add(bead);
  }

  // ribbon bow on the chest
  const bow = new THREE.Group();
  const bowY = 3.27;
  const torsoAtBow = torsoRadiusAt(torsoData.samples, bowY);
  bow.position.set(0, bowY, torsoAtBow.z + 0.035);
  rig.add(bow);

  for (const side of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.125, 0.042, 12, 32), M.ribbon);
    loop.scale.set(1.18, 0.72, 0.46);
    loop.position.set(side * 0.155, 0.055, 0.012);
    loop.rotation.z = side * -0.32;
    loop.rotation.y = side * -0.1;
    bow.add(loop);

    const tail = capsuleBetween(
      new THREE.Vector3(side * 0.03, -0.03, 0.02),
      new THREE.Vector3(side * 0.17, -0.33, -0.035),
      0.047,
      M.ribbon,
      12
    );
    tail.scale.z = 0.38;
    // scale is in local space before rotation; flatten by rebuilding scale on mesh after orientation
    tail.geometry.scale(1, 1, 1);
    const tailHolder = new THREE.Group();
    tailHolder.add(tail);
    tail.scale.set(1, 1, 0.42);
    bow.add(tailHolder);
  }
  const knot = ellipsoid(0.07, 0.072, 0.055, M.ribbon, 20, 14);
  knot.position.set(0, 0.02, 0.035);
  bow.add(knot);

  /* ------------------------- striped sleeves ---------------------- */
  const handGroups = [];

  const arms = {
    [1]: { S: new THREE.Vector3(0.405, 3.55, 0.0), E: new THREE.Vector3(0.80, 3.03, 0.09), W: new THREE.Vector3(0.985, 3.6, 0.36), raise: 0.02 },
    [-1]: { S: new THREE.Vector3(-0.405, 3.55, 0.0), E: new THREE.Vector3(-0.82, 2.97, 0.09), W: new THREE.Vector3(-1.0, 3.52, 0.35), raise: -0.01 },
  };

  for (const side of [-1, 1]) {
    const { S, E, W } = arms[side];

    // shoulder cap tucks the sleeve into the torso
    const shoulder = ellipsoid(0.225, 0.225, 0.235, M.sleeve, 24, 18);
    shoulder.position.copy(S).add(new THREE.Vector3(side * 0.03, 0.01, 0));
    rig.add(shoulder);

    const upper = capsuleBetween(S, E, 0.218, M.sleeve, 24);
    rig.add(upper);

    const elbow = ellipsoid(0.228, 0.228, 0.228, M.sleeve, 24, 18);
    elbow.position.copy(E);
    rig.add(elbow);

    const fore = capsuleBetween(E, W, 0.232, M.sleeve, 24);
    rig.add(fore);

    const dir = W.clone().sub(E).normalize();
    const cuffPos = W.clone().addScaledVector(dir, -0.015);
    const cuff = mesh(new THREE.CylinderGeometry(0.242, 0.252, 0.2, 28), M.white);
    cuff.position.copy(cuffPos);
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    rig.add(cuff);

    const cuffRim = mesh(new THREE.TorusGeometry(0.244, 0.02, 10, 32), M.white);
    cuffRim.position.copy(W.clone().addScaledVector(dir, 0.085));
    cuffRim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    rig.add(cuffRim);

    // tiny pearl cufflink on the outer side
    const cuffButtonPos = cuffPos.clone().add(new THREE.Vector3(side * 0.035, 0.012, 0.248));
    const cuffButton = ellipsoid(0.03, 0.03, 0.025, M.pearl, 16, 12);
    cuffButton.position.copy(cuffButtonPos);
    rig.add(cuffButton);

    /* ---- hand: palm + fingers making a little finger heart ---- */
    const hand = new THREE.Group();
    const handPos = W.clone().addScaledVector(dir, 0.155);
    hand.position.copy(handPos);
    hand.scale.setScalar(1.16);
    hand.rotation.set(-0.13, -side * 0.3, -side * 0.17);
    rig.add(hand);
    handGroups.push(hand);

    const X = (x) => x * side; // "outer" side of this hand
    const P = (x, y, z) => new THREE.Vector3(X(x), y, z);

    const wrist = ellipsoid(0.09, 0.1, 0.076, M.skin, 20, 14);
    wrist.position.set(0, 0.015, 0);
    hand.add(wrist);

    const palm = ellipsoid(0.152, 0.158, 0.084, M.skin, 28, 20);
    palm.position.set(0, 0.13, 0.005);
    hand.add(palm);

    // soft mound at the base of the thumb
    const pad = ellipsoid(0.064, 0.07, 0.026, M.skin, 16, 12);
    pad.position.set(X(-0.052), 0.125, 0.058);
    pad.castShadow = false;
    hand.add(pad);

    /* a two-segment finger: knuckle at the bend, soft tip, small nail on the tip */
    const addFinger = (a, b, c, rA, rB, nailNormal = null) => {
      hand.add(capsuleBetween(a, b, rA, M.skin, 18));
      hand.add(capsuleBetween(b, c, rB, M.skin, 18));

      const knuckle = ellipsoid(rA * 1.02, rA * 1.02, rA * 1.02, M.skin, 18, 14);
      knuckle.position.copy(b);
      hand.add(knuckle);

      const tipDir = c.clone().sub(b).normalize();
      const tipCap = ellipsoid(rB * 1.04, rB * 1.04, rB * 1.04, M.skinWarm, 18, 14);
      tipCap.position.copy(c);
      hand.add(tipCap);

      if (nailNormal) {
        const n = nailNormal.clone().normalize();
        const u = tipDir.clone().addScaledVector(n, -tipDir.dot(n));
        if (u.lengthSq() < 1e-4) u.set(0, 1, 0).addScaledVector(n, -n.y);
        u.normalize();
        const w = new THREE.Vector3().crossVectors(u, n).normalize();
        const nail = ellipsoid(rB * 0.64, rB * 0.86, rB * 0.22, M.nail, 16, 12);
        nail.position.copy(c).addScaledVector(n, rB * 0.86).addScaledVector(tipDir, -rB * 0.1);
        nail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(w, u, n));
        nail.castShadow = false;
        hand.add(nail);
      }
    };

    // thumb: rises from the inner side of the palm, flat against it, and crosses the index
    addFinger(
      P(-0.106, 0.112, 0.046),
      P(-0.068, 0.248, 0.056),
      P(0.03, 0.362, 0.062),
      0.043,
      0.036,
      new THREE.Vector3(-0.35 * side, 0.35, 1)
    );

    // index: comes up from the outer edge and bends across in front of the thumb
    addFinger(
      P(0.098, 0.228, 0.04),
      P(0.06, 0.322, 0.104),
      P(-0.052, 0.378, 0.136),
      0.038,
      0.033,
      new THREE.Vector3(0.18 * side, 0.3, 1)
    );

    // middle, ring and little fingers folded onto the palm — each a distinct bent finger
    addFinger(P(0.1, 0.258, 0.042), P(0.101, 0.222, 0.108), P(0.093, 0.15, 0.1), 0.031, 0.028);
    addFinger(P(0.06, 0.25, 0.042), P(0.062, 0.215, 0.104), P(0.055, 0.145, 0.097), 0.029, 0.027);
    addFinger(P(0.024, 0.238, 0.042), P(0.026, 0.205, 0.095), P(0.02, 0.15, 0.09), 0.026, 0.024);
  }

  /* ------------------------------ head ---------------------------- */
  const headScale = { x: 0.69, y: 0.77, z: 0.66 };
  const head = new THREE.Group();
  head.position.set(0, 4.63, 0.03);
  head.rotation.set(-0.03, 0.015, 0.035);
  rig.add(head);

  const faceZ = (x, y, lift = 0.02) => {
    const v = 1 - (x / headScale.x) ** 2 - (y / headScale.y) ** 2;
    return Math.sqrt(Math.max(0.05, v)) * headScale.z + lift;
  };

  // head: a sphere gently tapered towards the chin
  {
    const geo = new THREE.SphereGeometry(1, 72, 56);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const lower = Math.max(0, -y);
      const taper = 1 - 0.22 * lower ** 2.0;
      const front = Math.max(0, z);
      // cheeks a touch fuller, chin gently pointed
      x *= headScale.x * taper * (1 + 0.025 * front * Math.exp(-((y + 0.18) ** 2) / 0.07));
      z *= headScale.z * (1 - 0.1 * lower ** 2);
      y *= headScale.y;
      p.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const skull = mesh(geo, M.skin, true, true);
    head.add(skull);
  }

  // ears + little gold hoops
  for (const side of [-1, 1]) {
    const ear = ellipsoid(0.082, 0.138, 0.062, M.skin, 24, 18);
    ear.position.set(side * 0.672, -0.035, -0.01);
    ear.rotation.y = side * -0.25;
    head.add(ear);
    const inner = ellipsoid(0.04, 0.075, 0.03, M.skinWarm, 16, 12);
    inner.position.set(side * 0.69, -0.035, 0.028);
    inner.rotation.y = side * -0.25;
    head.add(inner);
    const hoop = mesh(new THREE.TorusGeometry(0.05, 0.011, 10, 28), M.gold);
    hoop.position.set(side * 0.7, -0.175, 0.015);
    hoop.rotation.y = side * -0.2;
    head.add(hoop);
  }

  /* eyes */
  const irisTex = makeIrisTexture();
  const irisMat = new THREE.MeshBasicMaterial({ map: irisTex, transparent: true, depthWrite: false, toneMapped: false });
  const eyeGroups = [];
  const irises = [];

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.252, 0.105, faceZ(0.252, 0.105, 0.0));
    head.add(eye);
    eyeGroups.push(eye);

    const white = ellipsoid(0.158, 0.078, 0.045, M.eyeWhite, 36, 24);
    white.castShadow = false;
    eye.add(white);

    const iris = mesh(new THREE.PlaneGeometry(0.168, 0.158), irisMat, false, false);
    iris.position.set(0, -0.003, 0.05);
    iris.renderOrder = 3;
    eye.add(iris);
    irises.push(iris);

    // soft lower lid line
    const lowerLid = taperedTube(
      [
        new THREE.Vector3(-0.148, -0.045, 0.048),
        new THREE.Vector3(-0.075, -0.069, 0.055),
        new THREE.Vector3(0.0, -0.071, 0.057),
        new THREE.Vector3(0.075, -0.069, 0.055),
        new THREE.Vector3(0.148, -0.045, 0.048),
      ],
      (t) => 0.003 + 0.006 * Math.sin(Math.PI * t),
      20,
      8
    );
    const lower = mesh(lowerLid, M.lid, false, false);
    eye.add(lower);

    // winged upper lash line
    const lashGeo = taperedTube(
      [
        new THREE.Vector3(-side * 0.156, 0.008, 0.058),
        new THREE.Vector3(-side * 0.095, 0.058, 0.07),
        new THREE.Vector3(-side * 0.01, 0.086, 0.074),
        new THREE.Vector3(side * 0.085, 0.074, 0.07),
        new THREE.Vector3(side * 0.152, 0.028, 0.06),
        new THREE.Vector3(side * 0.192, 0.048, 0.055),
      ],
      (t) => 0.005 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.7,
      36,
      10
    );
    const lash = mesh(lashGeo, M.lash, false, false);
    eye.add(lash);

    // two tiny lashes at the outer corner
    for (let k = 0; k < 2; k++) {
      const a = capsuleBetween(
        new THREE.Vector3(side * (0.142 + k * 0.018), 0.038 + k * 0.004, 0.052),
        new THREE.Vector3(side * (0.182 + k * 0.024), 0.068 + k * 0.017, 0.042 - k * 0.006),
        0.0065,
        M.lash,
        8
      );
      lash.add(a);
    }
  }

  // eyebrows
  for (const side of [-1, 1]) {
    const pts = [
      new THREE.Vector3(side * 0.108, 0.348, 0.61),
      new THREE.Vector3(side * 0.185, 0.385, 0.588),
      new THREE.Vector3(side * 0.275, 0.398, 0.548),
      new THREE.Vector3(side * 0.36, 0.368, 0.497),
    ];
    const browGeo = taperedTube(pts, (t) => 0.004 + 0.0095 * Math.sin(Math.PI * (0.14 + 0.72 * t)) ** 0.7, 26, 8);
    const brow = mesh(browGeo, M.brow, false, false);
    head.add(brow);
  }

  // button nose
  const bridge = capsuleBetween(
    new THREE.Vector3(0, 0.07, 0.6),
    new THREE.Vector3(0, -0.055, 0.664),
    0.03,
    M.skin,
    16
  );
  bridge.castShadow = false;
  head.add(bridge);
  const nose = ellipsoid(0.068, 0.058, 0.066, M.skinWarm, 24, 18);
  nose.position.set(0, -0.082, 0.666);
  head.add(nose);
  const noseTip = ellipsoid(0.042, 0.03, 0.035, M.skin, 18, 12);
  noseTip.position.set(-0.008, -0.068, 0.714);
  noseTip.castShadow = false;
  head.add(noseTip);
  // tiny nostrils
  for (const side of [-1, 1]) {
    const n = ellipsoid(0.017, 0.011, 0.012, M.lash, 10, 8);
    n.position.set(side * 0.036, -0.112, 0.69);
    n.rotation.z = side * 0.35;
    head.add(n);
  }

  // smiling mouth (painted decal that follows the curve of the face)
  const mouthMat = new THREE.MeshStandardMaterial({
    map: makeMouthTexture(),
    transparent: true,
    depthWrite: false,
    roughness: 0.5,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: true,
  });
  const mouth = bentPlane(0.53, 0.265, mouthMat, 0.92, 0.25, 16, 6);
  mouth.position.set(0, -0.255, 0.642);
  mouth.renderOrder = 4;
  head.add(mouth);

  // rosy cheeks
  const blushTex = makeBlushTexture();
  for (const side of [-1, 1]) {
    const m = new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false, opacity: 0.95, toneMapped: true });
    const cheek = bentPlane(0.34, 0.2, m, 0.5, 0.3, 10, 6);
    cheek.position.set(side * 0.365, -0.115, 0.575);
    cheek.rotation.z = -side * 0.08;
    cheek.renderOrder = 2;
    head.add(cheek);
  }

  // freckles across the nose bridge and cheeks
  const frecklesMat = new THREE.MeshBasicMaterial({ map: makeFrecklesTexture(), transparent: true, depthWrite: false, opacity: 0.95, toneMapped: true });
  const freckles = bentPlane(0.58, 0.145, frecklesMat, 0.78, 0.2, 14, 4);
  freckles.position.set(0, -0.16, 0.668);
  freckles.renderOrder = 3;
  head.add(freckles);

  /* hair: sleek pulled-back cap with a sculpted hairline */
  {
    const hc = new THREE.Vector3(0, 0.028, -0.018);
    const rx = 0.734, ry = 0.808, rz = 0.708;
    const cols = 112, rows = 30;
    const thetaMax = (phi) => {
      // phi = 0 is the front; ±π is the back.
      // A higher centre hairline and lower temples = sleek hair pulled back from the face.
      const a = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi)));
      if (a <= Math.PI / 2) {
        const k = THREE.MathUtils.smoothstep(a, 0, Math.PI / 2);
        return 0.86 + (1.47 - 0.86) * Math.pow(k, 1.35);
      }
      return THREE.MathUtils.lerp(1.47, 2.55, THREE.MathUtils.smoothstep(a, Math.PI / 2, Math.PI));
    };
    const capPoint = (phi, theta, lift = 1.004) => new THREE.Vector3(
      hc.x + rx * Math.sin(theta) * Math.sin(phi) * lift,
      hc.y + ry * Math.cos(theta) * lift,
      hc.z + rz * Math.sin(theta) * Math.cos(phi) * lift
    );
    const positions = [];
    const indices = [];
    const uvs = [];
    for (let i = 0; i <= rows; i++) {
      const v = i / rows;
      for (let j = 0; j <= cols; j++) {
        const phi = -Math.PI + (j / cols) * Math.PI * 2;
        const theta = v * thetaMax(phi);
        positions.push(
          hc.x + rx * Math.sin(theta) * Math.sin(phi),
          hc.y + ry * Math.cos(theta),
          hc.z + rz * Math.sin(theta) * Math.cos(phi)
        );
        uvs.push(j / cols, 1 - v);
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * (cols + 1) + j;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const hairMat = M.hair.clone();
    hairMat.side = THREE.DoubleSide;
    const cap = mesh(g, hairMat);
    head.add(cap);

    // rolled, glossy hairline following the edge of the cap
    const edge = [];
    for (let j = 0; j < 120; j++) {
      const phi = -Math.PI + (j / 120) * Math.PI * 2;
      const theta = thetaMax(phi);
      edge.push(new THREE.Vector3(
        hc.x + rx * Math.sin(theta) * Math.sin(phi),
        hc.y + ry * Math.cos(theta),
        hc.z + rz * Math.sin(theta) * Math.cos(phi)
      ));
    }
    const edgeCurve = new THREE.CatmullRomCurve3(edge, true, 'catmullrom', 0.5);
    const edgeGeo = new THREE.TubeGeometry(edgeCurve, 180, 0.013, 8, true);
    const edgeMesh = mesh(edgeGeo, M.hair);
    head.add(edgeMesh);

    // combed-back ridges sweeping from the hairline over the crown to the ponytail
    const ridge = (path, radius) => {
      const pts = path.map(([phi, th]) => capPoint(phi, th, 1.004));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
      const smooth = curve.getPoints(40);
      // resample evenly-ish so the taper wraps the whole curve
      const resampled = [];
      for (let i = 0; i <= 28; i++) resampled.push(curve.getPointAt(i / 28));
      return mesh(taperedTube(resampled, (t) => Math.max(0.003, radius * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.55), 40, 8), M.hairSoft);
    };
    // combed back from the front hairline, over the crown, down to the nape
    head.add(ridge([[0.0, 0.835], [0.0, 0.62], [0.0, 0.4], [0.0, 0.18], [Math.PI, 0.2], [Math.PI, 0.5], [Math.PI, 0.95], [Math.PI, 1.45], [Math.PI, 1.98], [Math.PI, 2.46]], 0.012));
    head.add(ridge([[0.5, 0.9], [0.66, 0.62], [0.9, 0.36], [1.35, 0.18], [1.9, 0.26], [2.45, 0.55], [2.62, 0.95], [2.61, 1.4], [2.58, 1.85], [2.56, 2.4]], 0.009));
    head.add(ridge([[-0.5, 0.9], [-0.66, 0.62], [-0.9, 0.36], [-1.35, 0.18], [-1.9, 0.26], [-2.45, 0.55], [-2.62, 0.95], [-2.61, 1.4], [-2.58, 1.85], [-2.56, 2.4]], 0.009));
    head.add(ridge([[0.95, 0.96], [1.05, 0.65], [1.25, 0.38], [1.65, 0.22], [2.1, 0.34], [2.48, 0.7], [2.62, 1.08], [2.62, 1.5], [2.58, 1.88], [2.55, 2.36]], 0.007));
    head.add(ridge([[-0.95, 0.96], [-1.05, 0.65], [-1.25, 0.38], [-1.65, 0.22], [-2.1, 0.34], [-2.48, 0.7], [-2.62, 1.08], [-2.62, 1.5], [-2.58, 1.88], [-2.55, 2.36]], 0.007));

    // two sleek sideburn strands in front of the ears
    for (const side of [-1, 1]) {
      const pts = [
        new THREE.Vector3(side * 0.655, 0.235, 0.18),
        new THREE.Vector3(side * 0.69, 0.08, 0.205),
        new THREE.Vector3(side * 0.678, -0.075, 0.16),
        new THREE.Vector3(side * 0.635, -0.185, 0.075),
      ];
      const strand = mesh(taperedTube(pts, (t) => 0.045 * (1 - t) ** 0.8 + 0.008, 22, 10), M.hairSoft);
      head.add(strand);
    }

    // tiny wispy strands at the crown
    const wisps = [
      [[-0.12, 0.815, 0.06], [-0.2, 0.86, 0.08], [-0.27, 0.855, 0.15]],
      [[0.16, 0.815, 0.02], [0.25, 0.855, 0.06], [0.3, 0.83, 0.14]],
    ];
    for (const w of wisps) {
      const wisp = mesh(taperedTube(w.map((p) => new THREE.Vector3(...p)), (t) => 0.012 * (1 - t) + 0.002, 14, 6), M.hairSoft);
      head.add(wisp);
    }
  }

  // a trio of little gold star pins tucked into her hair
  {
    const pinA = starMesh(0.072, 0.012, M.gold);
    pinA.position.set(0.47, 0.37, 0.455);
    pinA.rotation.set(-0.1, 0.5, -0.25);
    head.add(pinA);
    const pinB = starMesh(0.042, 0.01, M.gold);
    pinB.position.set(0.575, 0.31, 0.37);
    pinB.rotation.set(-0.1, 0.55, 0.2);
    head.add(pinB);
    const pinC = starMesh(0.034, 0.01, M.gold);
    pinC.position.set(0.395, 0.455, 0.47);
    pinC.rotation.set(-0.1, 0.5, 0.3);
    head.add(pinC);
  }

  /* round silver glasses */
  const glasses = new THREE.Group();
  head.add(glasses);
  const lensGeo = new THREE.CircleGeometry(0.217, 48);
  for (const side of [-1, 1]) {
    const gx = side * 0.294;
    const gy = 0.112;
    const gz = 0.752;
    const rim = mesh(new THREE.TorusGeometry(0.228, 0.0115, 12, 64), M.metal);
    rim.position.set(gx, gy, gz);
    rim.scale.set(1.04, 0.97, 1);
    glasses.add(rim);

    const lens = mesh(lensGeo, M.lens, false, false);
    lens.position.set(gx, gy, gz - 0.003);
    lens.scale.set(1.04, 0.97, 1);
    lens.renderOrder = 6;
    glasses.add(lens);

    // small highlight glint on each lens
    const glint = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glint.position.set(gx - 0.07, gy + 0.095, gz + 0.004);
    glint.rotation.z = -0.65;
    glint.renderOrder = 7;
    glasses.add(glint);

    // nose pad
    const pad = ellipsoid(0.022, 0.034, 0.018, M.lens, 12, 8);
    pad.position.set(side * 0.093, gy - 0.045, gz - 0.035);
    glasses.add(pad);

    // temple arm sweeping back to the ear
    const hinge = new THREE.Vector3(side * 0.54, gy + 0.018, gz - 0.012);
    const armCurve = new THREE.CatmullRomCurve3([
      hinge,
      new THREE.Vector3(side * 0.635, gy + 0.02, 0.62),
      new THREE.Vector3(side * 0.688, gy + 0.005, 0.38),
      new THREE.Vector3(side * 0.694, gy - 0.05, 0.13),
    ]);
    const arm = mesh(new THREE.TubeGeometry(armCurve, 24, 0.0105, 8, false), M.metal);
    glasses.add(arm);
  }
  // bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.078, 0.145, 0.752),
    new THREE.Vector3(-0.04, 0.168, 0.758),
    new THREE.Vector3(0, 0.172, 0.76),
    new THREE.Vector3(0.04, 0.168, 0.758),
    new THREE.Vector3(0.078, 0.145, 0.752),
  ]);
  glasses.add(mesh(new THREE.TubeGeometry(bridgeCurve, 24, 0.0115, 8, false), M.metal));

  /* ----------------------------- ponytail -------------------------- */
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 4.38, -0.52);
  rig.add(tailPivot);

  {
    const pts = [
      new THREE.Vector3(0.0, 0.03, -0.02),
      new THREE.Vector3(0.03, -0.24, -0.16),
      new THREE.Vector3(0.1, -0.66, -0.23),
      new THREE.Vector3(0.065, -1.18, -0.2),
      new THREE.Vector3(-0.035, -1.63, -0.13),
      new THREE.Vector3(-0.015, -1.96, -0.05),
    ];
    const main = mesh(taperedTube(pts, (t) => {
      const r = 0.14 + 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.65)) ** 1.1 * (1 - t * 0.3);
      return Math.max(0.016, r * (1 - t ** 2.6));
    }, 60, 20), M.hair);
    tailPivot.add(main);

    // side locks to give the ponytail a sculpted, layered look
    const locks = [
      [
        [new THREE.Vector3(-0.11, -0.04, 0.01), new THREE.Vector3(-0.19, -0.4, -0.08), new THREE.Vector3(-0.2, -0.9, -0.11), new THREE.Vector3(-0.09, -1.42, -0.06)],
        0.062,
      ],
      [
        [new THREE.Vector3(0.13, -0.08, 0.0), new THREE.Vector3(0.246, -0.48, -0.11), new THREE.Vector3(0.22, -0.98, -0.14), new THREE.Vector3(0.08, -1.5, -0.07)],
        0.058,
      ],
      [
        [new THREE.Vector3(0.02, -0.25, 0.12), new THREE.Vector3(0.045, -0.7, 0.06), new THREE.Vector3(0.0, -1.2, 0.07), new THREE.Vector3(-0.06, -1.72, 0.02)],
        0.05,
      ],
    ];
    for (const [p, r0] of locks) {
      const lock = mesh(taperedTube(p, (t) => Math.max(0.008, r0 * Math.sin(Math.PI * (0.18 + 0.7 * t)) * (1 - 0.35 * t)), 36, 10), M.hairSoft);
      tailPivot.add(lock);
    }

    // cream satin hair tie
    const tie = mesh(new THREE.TorusGeometry(0.178, 0.052, 16, 40), M.ribbon);
    tie.position.set(0.008, 0.0, -0.06);
    const tangent = new THREE.Vector3(0.04, -0.92, -0.38).normalize();
    tie.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    tailPivot.add(tie);

    const tieKnot = ellipsoid(0.075, 0.062, 0.052, M.ribbon, 18, 12);
    tieKnot.position.set(0.038, -0.01, -0.235);
    tailPivot.add(tieKnot);
    for (const side of [-1, 1]) {
      const ear = ellipsoid(0.065, 0.042, 0.03, M.ribbon, 16, 12);
      ear.position.set(0.038 + side * 0.07, 0.008, -0.25);
      ear.rotation.z = side * 0.45;
      tailPivot.add(ear);
    }
  }

  /* ---------------------------- animation -------------------------- */
  let blinkTimer = 2.2;
  let blinkValue = 0;
  let pop = 0;
  let hover = 0;
  let hoverTarget = 0;

  function update(time, dt) {
    const d = Math.min(dt || 0.016, 0.05);
    const t = time;

    // gentle breathing & head sway
    rig.position.y = Math.sin(t * 1.35) * 0.012;
    rig.rotation.z = Math.sin(t * 0.75) * 0.007;
    head.rotation.z = 0.035 + Math.sin(t * 0.9 + 0.4) * 0.018;
    head.rotation.x = -0.03 + Math.sin(t * 1.1) * 0.012;
    head.position.y = 4.63 + Math.sin(t * 1.35 + 0.3) * 0.008;

    tailPivot.rotation.z = 0.035 + Math.sin(t * 1.15) * 0.045;
    tailPivot.rotation.x = Math.sin(t * 0.85 + 0.6) * 0.022;

    // blinking
    blinkTimer -= d;
    if (blinkTimer <= 0) {
      const period = 2.6 + Math.random() * 3.0;
      blinkTimer = period;
    }
    const since = blinkTimer;
    let targetBlink = 0;
    if (since < 0.16) {
      const p = since / 0.16;
      targetBlink = Math.sin(p * Math.PI); // 0 -> 1 -> 0
    }
    blinkValue += (targetBlink - blinkValue) * Math.min(1, d * 28);
    for (const eye of eyeGroups) eye.scale.y = 1 - 0.92 * blinkValue;

    // tiny eye darts to keep her gaze alive
    const gaze = Math.sin(t * 0.45) * 0.008 + Math.sin(t * 1.3 + 1.0) * 0.004;
    for (const iris of irises) iris.position.x = gaze;

    // hover / tap response
    hover += (hoverTarget - hover) * Math.min(1, d * 10);
    pop = Math.max(0, pop - d * 2.6);
    const popScale = 1 + Math.sin(pop * Math.PI) * 0.018 + hover * 0.006;
    rig.scale.setScalar(popScale);

    // tiny happy hand wiggle when tapped
    if (handGroups.length === 2) {
      const wave = pop * Math.sin((1 - pop) * Math.PI * 3) * 0.1;
      handGroups[0].rotation.z = 0.17 + wave * 0.7;
      handGroups[1].rotation.z = -0.17 - wave * 0.7;
    }
  }

  function triggerPop() {
    pop = 1;
  }

  function setHover(isHovering) {
    hoverTarget = isHovering ? 1 : 0;
  }

  // mark all meshes so raycasting can include them
  root.traverse((o) => {
    if (o.isMesh) o.userData.character = true;
  });

  return { root, rig, head, glasses, tailPivot, handGroups, update, triggerPop, setHover };
}
