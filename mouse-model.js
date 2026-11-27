import * as T from 'three';
import { createCable } from './cable.js?v=ms1';

// Microsoft Mouse — industrial design study, modelled parametrically. Centimetres; front is -Z, up is +Y.
// Every surface is built from one shared "skin" function so the shell, click plates and
// carrier follow the same compound curves, and walls are offset along the surface normal
// so thickness stays consistent.
const clamp = T.MathUtils.clamp;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smoothBox = (x, a, b, soft) => sstep(a - soft, a + soft, x) * (1 - sstep(b - soft, b + soft, x));
const cosmap = t => .5 - .5 * Math.cos(Math.PI * t);
const ease5 = x => x * x * x * (x * (x * 6 - 15) + 10);

function monotone(pts) {
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]), d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  const f = z => {
    if (z <= x[0]) return y[0]; if (z >= x[n - 1]) return y[n - 1];
    let i = 0; while (z > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (z - x[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
  const N = 2048, lut = new Float32Array(N + 1), x0 = x[0], span = x[n - 1] - x[0];
  for (let k = 0; k <= N; k++) lut[k] = f(x0 + span * k / N);
  return z => { const u = (z - x0) / span * N; if (u <= 0) return lut[0]; if (u >= N) return lut[N]; const k = u | 0, t = u - k; return lut[k] + (lut[k + 1] - lut[k]) * t; };
}

const LOW = .93;              // parting line between lower body and upper shell
const BOT = .22;              // flat underside
const W = monotone([[-6.13, .92], [-6.10, 1.32], [-6.02, 1.80], [-5.85, 2.24], [-5.55, 2.62], [-5.0, 2.86], [-4.0, 2.95], [-2.5, 3.03], [-1.0, 3.09], [.4, 3.15], [2.0, 3.11], [3.4, 2.93], [4.6, 2.49], [5.4, 1.86], [5.85, 1.20], [6.05, .56], [6.13, .02]]);
const HC = monotone([[-6.13, .93], [-6.0, 1.16], [-5.6, 1.80], [-4.9, 2.24], [-3.6, 2.78], [-2.1, 3.24], [-1.0, 3.46], [.2, 3.70], [1.3, 3.80], [2.5, 3.64], [3.6, 3.22], [4.6, 2.70], [5.4, 2.02], [5.9, 1.40], [6.08, 1.0], [6.13, .93]]);
const Q2 = .84;
const palm = z => sstep(-1.5, 1.2, z) * (1 - sstep(3.8, 5.5, z));
const thumbBand = z => smoothBox(z, -2.5, -.3, .35);

// Outer skin of the upper body. th: 0 = right rim, PI/2 = crown, PI = left rim.
function skin(z, th, wOff = 0, hOff = 0, dent = true) {
  const c = Math.cos(th), s = Math.max(0, Math.sin(th));
  const w = Math.max(.02, W(z) - wOff), yf = Math.pow(s, Q2);
  const span = (HC(z) - hOff - LOW) * (1 + .045 * palm(z) * c);
  let x = w * c;
  if (dent && c < 0) x += .15 * thumbBand(z) * sstep(.07, .2, yf) * (1 - sstep(.5, .78, yf)) * sstep(0, .35, -c);
  return [x, LOW + span * yf];
}

export function createMouse() {
  const model = new T.Group(); model.name = 'Microsoft Mouse model';
  const pivot = new T.Group(); pivot.name = 'Microsoft Mouse'; pivot.add(model);
  const parts = {};
  const group = name => { const g = new T.Group(); g.name = name; model.add(g); parts[name] = g; return g; };

  // ---------- materials ----------
  const noise = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 128 + (Math.random() - .5) * 90; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); g.filter = 'blur(.6px)'; g.drawImage(c, 0, 0); g.filter = 'none'; g.globalAlpha = .35; for (let k = 0; k < 900; k++) { const x = Math.random() * 256, y = Math.random() * 256, r = 1 + Math.random() * 2.5; g.fillStyle = Math.random() > .5 ? '#9a9a9a' : '#666'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); } g.globalAlpha = 1;
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const FINISH = {
    platinum:  { color: '#d9dce0', roughness: .5,  clearcoat: .18, clearcoatRoughness: .44, bump: .3 },
    black:     { color: '#2b2e31', roughness: .42, clearcoat: .26, clearcoatRoughness: .38, bump: .26 },
    sandstone: { color: '#cdb79c', roughness: .48, clearcoat: .18, clearcoatRoughness: .44, bump: .32 },
    sage:      { color: '#a3ad9c', roughness: .48, clearcoat: .18, clearcoatRoughness: .44, bump: .32 },
    cobalt:    { color: '#3d6ea8', roughness: .46, clearcoat: .2,  clearcoatRoughness: .42, bump: .3 },
    poppy:     { color: '#bd4a35', roughness: .46, clearcoat: .2,  clearcoatRoughness: .42, bump: .3 }
  };
  const polymer = new T.MeshPhysicalMaterial({ color: FINISH.platinum.color, roughness: .5, clearcoat: .18, clearcoatRoughness: .44, metalness: 0, bumpMap: noise, bumpScale: .3, side: T.DoubleSide });
  const dark = new T.MeshStandardMaterial({ color: 0x1b1e1f, roughness: .62, metalness: .04, side: T.DoubleSide, bumpMap: noise, bumpScale: .28 });
  const darkSatin = new T.MeshStandardMaterial({ color: 0x1a1d1e, roughness: .55, metalness: .05, bumpMap: noise, bumpScale: .22 });
  const seam = new T.MeshStandardMaterial({ color: 0x090b0c, roughness: .8, side: T.DoubleSide });
  const rubber = new T.MeshStandardMaterial({ color: 0x1a1c1d, roughness: .96, metalness: 0, bumpMap: noise, bumpScale: .7 });
  const metal = new T.MeshStandardMaterial({ color: 0xaeb4b6, roughness: .3, metalness: 1, bumpMap: noise, bumpScale: .06 });
  const metalDark = new T.MeshStandardMaterial({ color: 0x80878a, roughness: .42, metalness: 1 });
  const orange = new T.MeshStandardMaterial({ color: 0x1f6fb2, roughness: .45, metalness: .1 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x0b1416, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, ior: 1.5, reflectivity: .6 });
  const ptfe = new T.MeshStandardMaterial({ color: 0xd9dcd4, roughness: .42, metalness: 0 });
  const copper = new T.MeshStandardMaterial({ color: 0xc19a58, roughness: .32, metalness: .85 });
  const battMat = new T.MeshStandardMaterial({ color: 0x2f3739, roughness: .5, metalness: .3 });
  const pcbTex = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1800; const g = c.getContext('2d');
    g.fillStyle = '#1c4a3b'; g.fillRect(0, 0, c.width, c.height);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 150; i++) { g.strokeStyle = rnd() > .5 ? '#2f6a54' : '#276049'; g.lineWidth = 3 + rnd() * 5; g.beginPath(); let x = rnd() * 1024, y = rnd() * 1800; g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (rnd() > .5) x += (rnd() - .5) * 340; else y += (rnd() - .5) * 340; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 220; i++) { g.fillStyle = rnd() > .3 ? '#b99a5a' : '#8a9a88'; const r = 3 + rnd() * 5; g.beginPath(); g.arc(rnd() * 1024, rnd() * 1800, r, 0, 7); g.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const pcbMat = new T.MeshStandardMaterial({ color: 0xffffff, map: pcbTex, roughness: .5, metalness: .1 });

  const mats = { polymer, dark, rubber, metal, glass };
  const mesh = (geo, mat, parent, name) => { const m = new T.Mesh(geo, mat); m.name = name || ''; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (parent, x, y, z, sx, sy, sz, mat, name) => { const m = mesh(new T.BoxGeometry(sx, sy, sz), mat, parent, name); m.position.set(x, y, z); return m; };
  const cyl = (parent, x, y, z, r, len, mat, axis = 'y', seg = 40, name) => { const m = mesh(new T.CylinderGeometry(r, r, len, seg), mat, parent, name); m.position.set(x, y, z); if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; return m; };
  function rrShape(w, h, r) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s;
  }
  // rounded plate lying flat: footprint w (x) by d (z), thickness h, soft bevel.
  function slab(parent, w, d, h, r, mat, x, y, z, name, bev) {
    const b = Math.min(bev ?? .03, h * .3, r * .9);
    const geo = new T.ExtrudeGeometry(rrShape(w - 2 * b, d - 2 * b, Math.max(.01, r - b)), { depth: Math.max(.002, h - 2 * b), bevelEnabled: true, bevelSegments: 2, bevelSize: b, bevelThickness: b, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, -(h - 2 * b) / 2, 0);
    const m = mesh(geo, mat, parent, name); m.position.set(x, y, z); return m;
  }

  // ---------- generic lofted patch with filleted edges and a normal-offset inner wall ----------
  // sAt(z, s) -> [x, y] on the outer surface, s in 0..1 across the patch.
  function patch(o) {
    const { nz, ns, zr, sAt, thick = .1, bev = {}, material, parent, name, outward = [0, 1, 0], zShrink } = o;
    const J = nz + 1, I = ns + 1, P = new Array(J * I);
    for (let j = 0; j < J; j++) {
      const z = zr[0] + (zr[1] - zr[0]) * cosmap(j / nz);
      for (let i = 0; i < I; i++) { const [x, y] = sAt(z, cosmap(i / ns)); P[j * I + i] = new T.Vector3(x, y, z); }
    }
    if (zShrink) for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const p = P[j * I + i]; p.z = zShrink(p, j / nz, i / ns); }
    const nrm = new Array(J * I), arcI = new Float32Array(J * I), arcJ = new Float32Array(J * I);
    const tmpA = new T.Vector3(), tmpB = new T.Vector3();
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
      const a = P[j * I + Math.min(i + 1, I - 1)], b = P[j * I + Math.max(i - 1, 0)], c = P[Math.min(j + 1, J - 1) * I + i], d = P[Math.max(j - 1, 0) * I + i];
      const n = tmpA.subVectors(a, b).cross(tmpB.subVectors(c, d)); nrm[j * I + i] = n.lengthSq() < 1e-14 ? new T.Vector3(0, 1, 0) : n.clone().normalize();
      if (i) arcI[j * I + i] = arcI[j * I + i - 1] + P[j * I + i].distanceTo(P[j * I + i - 1]);
      if (j) arcJ[j * I + i] = arcJ[(j - 1) * I + i] + P[j * I + i].distanceTo(P[(j - 1) * I + i]);
    }
    const mid = Math.floor(J / 2) * I + Math.floor(I / 2), fl = nrm[mid].dot(new T.Vector3(...outward)) < 0 ? -1 : 1;
    for (const n of nrm) n.multiplyScalar(fl);
    const fil = (d, r) => (r > 0 && d < r) ? r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) : 0;
    const out = [], inn = [], uv = [], uvi = [];
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
      const k = j * I + i, A = arcI[j * I + I - 1], B = arcJ[(J - 1) * I + i];
      const drop = Math.max(fil(arcI[k], bev.s0 || 0), fil(A - arcI[k], bev.s1 || 0), fil(arcJ[k], bev.t0 || 0), fil(B - arcJ[k], bev.t1 || 0));
      const p = P[k].clone().addScaledVector(nrm[k], -drop);
      out.push(p.x, p.y, p.z); uv.push(arcI[k] * .11 - A * .055, arcJ[k] * .11);
      const te = thick * (typeof o.thickAt === 'function' ? o.thickAt(P[k].z) : 1);
      const q = p.clone().addScaledVector(nrm[k], -te); inn.push(q.x, q.y, q.z); uvi.push(arcI[k] * .11, arcJ[k] * .11);
    }
    const idx = [], idxIn = [], base = J * I;
    for (let j = 0; j < J - 1; j++) for (let i = 0; i < I - 1; i++) {
      const a = j * I + i, b = a + 1, c = a + I, d = c + 1;
      // di x dj is the (flipped) outward normal; wind so the outer face looks outward
      if (fl > 0) { idx.push(a, c, b, b, c, d); idxIn.push(base + a, base + b, base + c, base + b, base + d, base + c); }
      else { idx.push(a, b, c, b, d, c); idxIn.push(base + a, base + c, base + b, base + b, base + c, base + d); }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([...out, ...inn], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([...uv, ...uvi], 2));
    geo.setIndex([...idx, ...idxIn]); geo.computeVertexNormals();
    const m = mesh(geo, material, parent, name);
    // flat rim strips (edges of the wall) in their own geometry so they shade crisply
    const rp = [], ri = [];
    const strip = (list) => { // list of [outerIndex] along the edge
      const s0 = rp.length / 3;
      for (const k of list) { rp.push(out[k * 3], out[k * 3 + 1], out[k * 3 + 2]); rp.push(inn[k * 3], inn[k * 3 + 1], inn[k * 3 + 2]); }
      for (let q = 0; q < list.length - 1; q++) { const a = s0 + q * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    };
    const col0 = [], col1 = [], row0 = [], row1 = [];
    for (let j = 0; j < J; j++) { col0.push(j * I); col1.push(j * I + I - 1); }
    for (let i = 0; i < I; i++) { row0.push(i); row1.push((J - 1) * I + i); }
    if (!o.skipRims) { strip(col0); strip(col1); strip(row0); strip(row1); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    const rm = mesh(rg, o.rimMaterial || material, parent, name + ' rim'); rm.material.side = T.DoubleSide;
    return { mesh: m, rim: rm, outer: out, P, I, J };
  }

  const base = group('base'), shell = group('shell'), clicks = group('clicks'), wheel = group('wheel'), pcb = group('pcb'), battery = group('battery'), chassis = group('chassis'), side = group('side');
  const Z0 = -.96; // shell front edge
  const anchors = {};
  const anchor = (name, parent, x, y, z, nx, ny, nz) => { const o = new T.Object3D(); o.position.set(x, y, z); o.userData.normal = new T.Vector3(nx, ny, nz); o.name = 'anchor:' + name; parent.add(o); anchors[name] = o; return o; };

  // ---------- upper shell (hollow, open underneath) ----------
  patch({
    nz: 90, ns: 64, zr: [Z0, 6.13], thick: .11, material: polymer, parent: shell, name: 'Palm shell', outward: [0, 1, 0],
    bev: { s0: .035, s1: .035, t0: .05 }, thickAt: z => Math.min(1, W(z) / .6),
    sAt: (z, s) => skin(z, Math.PI * (1 - s)), rimMaterial: polymer
  });

  // ---------- Microsoft mark on the palm rest: four raised squares with real layered depth ----------
  const logoU = { value: 0 }, logoMasks = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 256); g.fillStyle = '#fff';
    const sq = 66, gap = 9, ox = 256 - sq - gap / 2, oy = 128 - sq - gap / 2;
    [[0, 0], [sq + gap, 0], [0, sq + gap], [sq + gap, sq + gap]].forEach(([dx, dy]) => g.fillRect(ox + dx, oy + dy, sq, sq));
    const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
  })();
  {
    const zc = 3.45, hl = .62, hw = 1.2, NU = 28, NV = 20, pos = [], uvs = [], ind = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = (i / NU - .5) * 2 * hw, z = zc + (j / NV - .5) * 2 * hl, th = Math.acos(clamp(u / W(z), -1, 1)), p = skin(z, th, 0, 0, false);
      pos.push(p[0], p[1], z); uvs.push(i / NU, 1 - j / NV);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; ind.push(a, b, a + 1, b, b + 1, a + 1); }
    const base0 = new T.BufferGeometry(); base0.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); base0.setIndex(ind); base0.computeVertexNormals();
    const nrm = base0.attributes.normal, p0 = base0.attributes.position;
    const layer = (off) => { const g = new T.BufferGeometry(), a = new Float32Array(p0.array.length); for (let k = 0; k < p0.count; k++) { const nx = nrm.getX(k), ny = nrm.getY(k), nz = nrm.getZ(k); a[k*3] = p0.getX(k) + nx*off; a[k*3+1] = p0.getY(k) + ny*off; a[k*3+2] = p0.getZ(k) + nz*off; } g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(ind); g.computeVertexNormals(); return g; };
    const wallMat = new T.MeshStandardMaterial({ color: 0x2a2f34, roughness: .55, metalness: .25, map: logoMasks, alphaTest: .5, side: T.DoubleSide });
    const topMat = new T.MeshStandardMaterial({ color: 0xe9edf1, roughness: .3, metalness: .45, map: logoMasks, alphaTest: .5, side: T.DoubleSide });
    [[.010, wallMat], [.020, wallMat], [.030, wallMat], [.040, topMat]].forEach(([o, m], k) => { const lm = mesh(layer(o), m, shell, 'Microsoft logo layer ' + k); lm.castShadow = k < 3; lm.receiveShadow = false; });
    anchor('logo', shell, 0, skin(zc, Math.PI / 2, 0, 0, false)[1] + .04, zc, 0, 1, 0);
  }

  // ---------- front carrier: dark hollow body under the plates and nose lid ----------
    patch({
    nz: 64, ns: 96, zr: [-6.08, Z0 + .04], thick: .1, material: dark, parent: chassis, name: 'Front carrier', outward: [0, 1, 0],
    bev: { t0: .05, s0: .02, s1: .02 }, thickAt: z => Math.min(1, W(z) / .6),
    sAt: (z, s) => {
      const th = Math.PI * (1 - s), [x, y0] = skin(z, th, .13, .27, false);
      let y = Math.max(LOW + .12 + .02 * (1 - Math.abs(Math.cos(th))), y0);
      const ax = Math.abs(x);
      // trough that cradles the wheel
      const tr = smoothBox(z, -4.3, -2.66, .12) * (1 - sstep(.46, .7, ax));
      y -= tr * .8;
      return [x, y];
    }
  });
  // ---------- click plates ----------
  const GAP = .04, WHEELHALF = .5;
  const innerX = z => GAP + (WHEELHALF - GAP) * smoothBox(z, -4.3, -2.66, .1);
  const PLATE_Z0 = -5.86, PLATE_Z1 = Z0 - .08;
  function clickPlate(sideSign) {
    const pivotG = new T.Group(); pivotG.userData = {}; pivotG.name = sideSign < 0 ? 'Left click plate' : 'Right click plate'; pivotG.position.set(0, 2.8, Z0 - .08); clicks.add(pivotG);
    const inner = new T.Group(); inner.position.set(0, -2.8, -(Z0 - .08)); pivotG.add(inner); pivotG.userData.inner = inner;
    const R = .5;
    patch({
      nz: 56, ns: 36, zr: [PLATE_Z0, PLATE_Z1], thick: .13, material: polymer, parent: inner, name: pivotG.name, outward: [0, 1, 0],
      bev: { s0: .05, t0: .05, t1: .035, s1: .0 },
      sAt: (z, s) => {
        const xi = innerX(z), thI = Math.acos(clamp(xi / W(z), -.9995, .9995)), thO = .035;
        const th = thI + (thO - thI) * s;
        return skin(z, sideSign > 0 ? th : Math.PI - th);
      },
      zShrink: (p, tj, ti) => {
        const xi = innerX(p.z), xo = W(p.z), ax = Math.abs(p.x), din = Math.max(0, ax - xi), dout = Math.max(0, xo - ax);
        const fc = (d, r) => d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) : 0;
        const k = Math.max(fc(din, .16), fc(dout, R));
        const tt = (p.z - PLATE_Z0) / (PLATE_Z1 - PLATE_Z0);
        return (PLATE_Z0 + k) + ((PLATE_Z1 - k) - (PLATE_Z0 + k)) * tt;
      }
    });
    return pivotG;
  }
  const left = clickPlate(-1), right = clickPlate(1);

  // ---------- lower body (hollow tray with USB-C opening) ----------
  const botAt = z => BOT + .34 * sstep(4.4, 6.1, z) + .1 * sstep(-4.6, -6.1, z);
  const trayZ0 = -6.13, trayZ1 = 6.13;
  const tray = patch({
    nz: 72, ns: 60, zr: [trayZ0, trayZ1], thick: .12, material: dark, parent: base, name: 'Lower body', outward: [0, -1, 0],
    bev: { s0: .05, s1: .05, t0: .08 }, thickAt: z => Math.min(1, W(z) / .6),
    sAt: (z, s) => { const th = Math.PI * s, c = Math.cos(th), sn = Math.max(0, Math.sin(th)), b = botAt(z); return [W(z) * c, LOW - (LOW - b) * Math.pow(sn, .2)]; }
  });
  // front face with a real USB-C opening
  {
    const { P, I } = tray, outer = tray.outer, row = [];
    for (let i = 0; i < I; i++) row.push([outer[i * 3], outer[i * 3 + 1], outer[i * 3 + 2]]);
    const zc = row.reduce((a, r) => a + r[2], 0) / row.length;
    const contour = row.map(r => new T.Vector2(r[0], r[1]));
    const hole = []; const hw = .44, hh = .115, hr = .11, cy = .6;
    const hs = rrShape(hw * 2, hh * 2, hr).getPoints(10).map(p => new T.Vector2(p.x, p.y + cy)).reverse();
    const tri = T.ShapeUtils.triangulateShape(contour, [hs]);
    const verts = [...row.map(r => new T.Vector3(r[0], r[1], r[2])), ...hs.map(p => new T.Vector3(p.x, p.y, zc))];
    const pos = []; verts.forEach(v => pos.push(v.x, v.y, v.z));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(tri.flat().map(i => i)); g.computeVertexNormals();
    mesh(g, dark, base, 'Nose face with USB-C opening');
    // receptacle: a metal liner behind the opening, dark pocket, tongue and contacts
    const liner = rrShape(hw * 2 + .12, hh * 2 + .12, hr + .06); liner.holes.push(new T.Path(rrShape(hw * 2 - .04, hh * 2 - .04, hr - .02).getPoints(10).reverse()));
    const lg = new T.ExtrudeGeometry(liner, { depth: .5, bevelEnabled: false, curveSegments: 10 }); lg.translate(0, cy, zc + .02);
    mesh(lg, metal, base, 'USB-C receptacle liner');
    box(base, 0, cy, zc + .56, hw * 2 + .1, hh * 2 + .1, .04, seam, 'USB-C pocket');
    box(base, 0, cy, zc + .34, .62, .05, .5, ptfe.clone(), 'USB-C tongue').material.color.set(0x15191a);
    for (let k = 0; k < 6; k++) { box(base, (k - 2.5) * .075, cy + .03, zc + .24, .03, .012, .26, copper, 'USB-C contact'); box(base, (k - 2.5) * .075, cy - .03, zc + .24, .03, .012, .26, copper, 'USB-C contact'); }
    anchor('usb', base, 0, cy, zc - .05, 0, 0, -1);
  }
  // tail: closed cap so nothing reads as an opening
  // (the skin converges to a point at z = 6.13)

  // ---------- scroll wheel ----------
  const WZ = -3.48, WR = .62, plateTopAtWheel = LOW + (HC(WZ) - LOW) * Math.pow(Math.sqrt(1 - (WHEELHALF / W(WZ)) ** 2), Q2);
  const WY = plateTopAtWheel - .22;
  wheel.position.set(0, WY, WZ);
  const rotor = new T.Group(); wheel.add(rotor); parts.wheelRotor = rotor;
  {
    const prof = [[.4, -.33], [.52, -.33], [.585, -.315], [.61, -.27], [.62, -.2], [.62, .2], [.61, .27], [.585, .315], [.52, .33], [.4, .33]].map(p => new T.Vector2(p[0], p[1]));
    const lg = new T.LatheGeometry(prof, 96); lg.rotateZ(Math.PI / 2); // axis along X
    mesh(lg, rubber, rotor, 'Rubber tyre');
    const lug = new T.BoxGeometry(.2, .06, .075), N = 44, inst = new T.InstancedMesh(lug, rubber, N * 2); inst.castShadow = inst.receiveShadow = true; inst.name = 'Rubber tread lugs';
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(1, 1, 1);
    for (let k = 0; k < N; k++) for (const sgn of [-1, 1]) {
      const a = (k + (sgn > 0 ? .5 : 0)) / N * Math.PI * 2;
      const qa = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
      const qy = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), sgn * .62);
      q.copy(qa).multiply(qy); v.set(sgn * .115, 0, 0).add(new T.Vector3(0, WR + .012, 0).applyQuaternion(qa));
      m4.compose(v, q, sc); inst.setMatrixAt(k * 2 + (sgn > 0 ? 1 : 0), m4);
    }
    rotor.add(inst);
    cyl(rotor, 0, 0, 0, .405, .6, darkSatin, 'x', 64, 'Wheel hub');
    for (const s of [-1, 1]) {
      cyl(rotor, s * .31, 0, 0, .335, .03, metalDark, 'x', 64, 'Hub plate');
      const tor = mesh(new T.TorusGeometry(.36, .02, 10, 64), darkSatin, rotor, 'Hub ring'); tor.rotation.y = Math.PI / 2; tor.position.x = s * .3;
      cyl(rotor, s * .325, 0, 0, .075, .03, orange, 'x', 32, 'Hub accent');
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; const c = cyl(rotor, s * .33, .21 * Math.cos(a), .21 * Math.sin(a), .06, .03, seam, 'x', 20, 'Hub recess'); }
    }
  }
  cyl(wheel, 0, 0, 0, .065, 1.16, metal, 'x', 28, 'Wheel axle');
  anchor('wheel', wheel, 0, WR + .02, 0, 0, 1, 0);
  // axle supports sit in the carrier trough, below the plate edges
  for (const s of [-1, 1]) {
    const top = WY - .02, bot = 1.6;
    box(chassis, s * .415, (top + bot) / 2, WZ, .11, top - bot, .9, dark, 'Wheel axle support');
    cyl(chassis, s * .36, WY, WZ, .13, .04, metal, 'x', 28, 'Axle bushing');
  }

  // ---------- thumb controls in a shallow recess ----------
  parts.thumbs = [];
  const wallAt = (z, yT) => { let lo = Math.PI * .5, hi = Math.PI; for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (skin(z, m)[1] > yT) lo = m; else hi = m; } const a = skin(z, hi), b = skin(z, hi - .02); return { x: a[0], y: a[1], slope: (b[0] - a[0]) / Math.max(1e-4, (b[1] - a[1])) }; };
  for (const [z, label] of [[-.62, 'forward'], [-1.78, 'back']]) {
    const w = wallAt(z, 1.82), len = 1.0, hgt = .46, depth = .22;
    const g = new T.ExtrudeGeometry(rrShape(len, hgt, .22), { depth: depth - .06, bevelEnabled: true, bevelSegments: 3, bevelSize: .03, bevelThickness: .03, curveSegments: 10 });
    g.rotateY(Math.PI / 2); g.translate(-.03, 0, 0);
    const m = mesh(g, darkSatin, side, 'Thumb button (' + label + ')'); m.position.set(w.x - .05, w.y, z);
    m.rotation.z = -Math.atan(w.slope);
    for (let k = -2; k <= 2; k++) box(m, -.035, 0, k * .13, .02, .24, .035, seam, 'Thumb grip rib');
    for (const sz of [-1, 1]) box(m, -.012, 0, sz * .5, .03, .3, .05, metalDark, 'Thumb button end cap');
    const dimple = cyl(m, -.05, 0, 0, .045, .02, seam, 'x', 20, 'Thumb tactile dot'); dimple.position.y = .17;
    parts.thumbs.push({ mesh: m, x: m.position.x });
  }
  anchor('thumb', side, parts.thumbs[0].x - .12, 1.82, -1.2, -1, 0, 0);

  // ---------- underside ----------
  const U = BOT - .0;
  slab(base, 3.8, .86, .09, .36, ptfe, 0, U - .02, -4.65, 'Glide pad (front)', .02);
  slab(base, 3.4, 1.1, .09, .4, ptfe, 0, U - .02, 4.2, 'Glide pad (rear)', .02);
  slab(base, 1.16, 1.42, .06, .22, seam, 0, U - .015, .15, 'Sensor collar', .02);
  slab(base, .9, 1.12, .05, .18, darkSatin, 0, U - .035, .15, 'Sensor recess', .01);
  {
    const lens = mesh(new T.CylinderGeometry(.27, .27, .05, 40), glass, base, 'Optical sensor lens'); lens.position.set(0, U - .075, .15);
    const rim = mesh(new T.TorusGeometry(.28, .022, 10, 40), metalDark, base, 'Lens ring'); rim.rotation.x = Math.PI / 2; rim.position.set(0, U - .06, .15);
    const led = cyl(base, 0, U - .082, .5, .05, .02, glass, 'y', 16, 'Sensor illuminator');
  }
  // star (hexalobe) screw recesses
  const star = (r1, r2) => { const s = new T.Shape(); const n = 6; for (let i = 0; i <= n * 12; i++) { const a = i / (n * 12) * Math.PI * 2, rr = r1 + (r2 - r1) * (0.5 + .5 * Math.cos(a * n)); const x = rr * Math.cos(a), y = rr * Math.sin(a); i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; };
  for (const [x, z] of [[-1.85, -3.55], [1.85, -3.55], [-1.85, 3.4], [1.85, 3.4]]) {
    const ring = mesh(new T.TorusGeometry(.13, .026, 10, 28), seam, base, 'Screw recess ring'); ring.rotation.x = Math.PI / 2; ring.position.set(x, U - .02, z);
    cyl(base, x, U - .02, z, .115, .035, metalDark, 'y', 28, 'Screw head');
    const st = mesh(new T.ExtrudeGeometry(star(.028, .05), { depth: .02, bevelEnabled: false }), seam, base, 'Torx recess'); st.rotation.x = Math.PI / 2; st.position.set(x, U - .035, z);
  }
  // slide power switch
  slab(base, .34, .84, .04, .12, seam, 1.62, U - .01, 1.55, 'Power switch slot', .01);
  slab(base, .22, .38, .075, .08, orange, 1.62, U - .035, 1.4, 'Power switch slider', .02);
  anchor('sensor', base, 0, U - .09, .15, 0, -1, 0);
  // restrained manufacturing mark (laser etched, underside)
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 256); g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = '600 40px Poppins, Arial'; g.fillText('MICROSOFT', 256, 92); g.font = '500 20px Poppins, Arial'; g.fillText('MOUSE  /  MODEL 1929', 256, 134); g.font = '400 15px Poppins, Arial'; g.fillText('DESIGNED IN REDMOND', 256, 172);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const mk = mesh(new T.PlaneGeometry(1.9, .95), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: .42, depthWrite: false, color: 0xaeb4b2, polygonOffset: true, polygonOffsetFactor: -2 }), base, 'Microsoft manufacturing mark');
    mk.castShadow = false; mk.rotation.x = Math.PI / 2; mk.rotation.z = Math.PI; mk.position.set(0, U - .004, -2.15);
  }
  // rear registration notch
  slab(base, .5, .1, .07, .04, orange, 0, .86, 6.06, 'Microsoft registration notch', .01).rotation.x = Math.PI / 2.4;

  // ---------- internals ----------
  const PCBY = 1.10;
  const pcbGeo = new T.ExtrudeGeometry(rrShape(4.5, 8.1, .7), { depth: .08, bevelEnabled: true, bevelSegments: 2, bevelSize: .012, bevelThickness: .012, curveSegments: 14 });
  pcbGeo.rotateX(-Math.PI / 2); { const uvs = pcbGeo.attributes.uv; const pa = pcbGeo.attributes.position; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, pa.getX(i) / 4.5 + .5, -pa.getZ(i) / 8.1 + .5); }
  const board = mesh(pcbGeo, pcbMat, pcb, 'Printed circuit board'); board.position.set(0, PCBY - .04, -.6);
  for (const x of [-1.31, 1.31]) {
    slab(pcb, .6, 1.2, .38, .06, dark, x, PCBY + .27, -4.12, 'Click switch', .02);
    box(pcb, x, PCBY + .5, -4.12, .3, .1, .24, orange, 'Switch plunger');
    for (const z of [-4.5, -4.2, -3.9]) for (const s of [-1, 1]) box(pcb, x + s * .33, PCBY + .04, z, .1, .03, .08, metal, 'Switch pin');
  }
  for (const [x, z, w, d] of [[0, -.5, 1.05, 1.12], [-1.25, .72, .68, .8], [1.12, -1.9, .55, .65]]) {
    slab(pcb, w, d, .17, .07, dark, x, PCBY + .125, z, 'Controller / radio IC', .015);
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) box(pcb, x + s * (w / 2 + .04), PCBY + .03, z - d * .38 + k * d * .125, .09, .025, .034, metal, 'IC terminal');
  }
  for (let i = 0; i < 23; i++) { const x = (i % 4 - 1.5) * .91, z = -2.8 + Math.floor(i / 4) * .63; slab(pcb, .16, .29, .07, .025, i % 3 === 0 ? copper : dark, x, PCBY + .075, z, 'SMD component', .008); }
  const posts = [[-1.8, -2.7], [1.8, -2.7], [-1.8, 2.5], [1.8, 2.5]];
  for (const [x, z] of posts) { cyl(base, x, (BOT + .12 + PCBY - .05) / 2, z, .17, PCBY - .05 - (BOT + .12), dark, 'y', 24, 'PCB standoff'); cyl(pcb, x, PCBY + .08, z, .085, .04, metal, 'y', 20, 'PCB screw'); }
  const batt = slab(battery, 3.28, 3.23, .54, .28, battMat, 0, 1.61, 2.1, 'Rechargeable cell', .04);
  slab(battery, 3.0, 2.9, .012, .2, darkSatin, 0, 1.89, 2.1, 'Cell wrap', .003);
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#b4bab8'; g.textAlign = 'center';
    g.font = '600 38px Poppins, Arial'; g.fillText('MICROSOFT', 256, 88); g.font = '500 18px Poppins, Arial'; g.fillText('2 x AA  /  12 MONTHS', 256, 136);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const lab = mesh(new T.PlaneGeometry(2.3, 1.15), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: .8 }), battery, 'Cell label'); lab.castShadow = false; lab.rotation.x = -Math.PI / 2; lab.position.set(0, 1.9, 2.1);
  }
  const cable = new T.CatmullRomCurve3([new T.Vector3(1.25, 1.62, .5), new T.Vector3(1.75, 1.4, .15), new T.Vector3(1.57, 1.22, -.4)]);
  mesh(new T.TubeGeometry(cable, 24, .032, 8, false), orange, battery, 'Cell cable');
  slab(pcb, .5, .22, .12, .03, dark, 1.57, PCBY + .1, -.5, 'Cell connector', .01);

  // ---------- anchors for the click plates ----------
  anchor('click', right.userData.inner, 1.35, 2.68, -3.95, 0, 1, 0);
  anchor('shell', shell, 1.2, 3.8, 2.2, 0, 1, 0);

  // ---------- centre the model on its bounding box so rotations pivot on the product ----------
  model.updateMatrixWorld(true);
  const box3 = new T.Box3().setFromObject(model), centre = box3.getCenter(new T.Vector3());
  const floorY = box3.min.y, ap = anchors.usb.position;
  const usbCable = createCable({ port: { x: ap.x, y: ap.y, z: ap.z + .05 }, floorY, parent: model });
  model.position.copy(centre).negate(); pivot.updateMatrixWorld(true);
  // collect sample points per group, in pivot space (assembled)
  const samples = {};
  const tmp = new T.Vector3();
  for (const [name, g] of Object.entries(parts)) {
    if (!(g instanceof T.Group) || name === 'wheelRotor') continue;
    const arr = [];
    g.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || o.geometry.attributes.position === undefined) return;
      const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 200));
      for (let i = 0; i < pos.count; i += step) { tmp.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); arr.push(tmp.x, tmp.y, tmp.z); }
    });
    samples[name] = new Float32Array(arr);
  }
  samples.cable = Float32Array.from(usbCable.samples, (v, i) => v + model.position.getComponent(i % 3));
  const maxPoints = Object.values(samples).reduce((a, s) => a + s.length, 0);
  const anchorGroup = { click: 'clicks', wheel: 'wheel', thumb: 'side', usb: 'base', sensor: 'base', shell: 'shell', logo: 'shell' };
  const anchorHomePos = {}; for (const [k, o] of Object.entries(anchors)) anchorHomePos[k] = o.getWorldPosition(new T.Vector3());
  const anchorPos = (name, e, out = new T.Vector3()) => out.copy(anchorHomePos[name]).add(offsetOf(anchorGroup[name], e, new T.Vector3()));
  const anchorHome = new Map(); for (const g of [base, shell, clicks, wheel, pcb, battery, chassis, side]) anchorHome.set(g, g.position.clone());
  const leftHome = left.position.clone(), rightHome = right.position.clone();
  const thumbHome = parts.thumbs.map(t => t.x);

  // ---------- exploded assembly: staggered, per-part direction, exact return ----------
  const EX = {
    shell:   { d: [0, 10.2, 0],   w: [0, .56] },
    clicks:  { d: [0, 8.0, -.2],  w: [.1, .64] },
    wheel:   { d: [0, 6.3, -.4],  w: [.2, .76] },
    chassis: { d: [0, 4.7, 0],    w: [.3, .86] },
    side:    { d: [-2.2, 4.7, 0], w: [.3, .86] },
    battery: { d: [0, 3.5, 1.9],  w: [.4, .94] },
    pcb:     { d: [0, 1.8, 0],    w: [.5, 1] },
    base:    { d: [0, 0, 0],      w: [0, 1] },
    cable:   { d: [0, 0, 0],      w: [0, 1] }
  };
  const progress = (name, e) => { const w = EX[name].w; return ease5(clamp((e - w[0]) / (w[1] - w[0]), 0, 1)); };
  const offsetOf = (name, e, out = new T.Vector3()) => { const d = EX[name].d, p = progress(name, e); return out.set(d[0] * p, d[1] * p, d[2] * p); };
  let exploded = 0;
  function setExplode(t = 0) {
    exploded = clamp(t, 0, 1);
    for (const g of [base, shell, clicks, wheel, pcb, battery, chassis, side]) {
      const home = anchorHome.get(g); g.position.copy(home);
      if (exploded > 0) g.position.add(offsetOf(g.name, exploded, tmp));
    }
    const pc = progress('clicks', exploded);
    left.position.x = leftHome.x - .35 * pc; right.position.x = rightHome.x + .35 * pc;
    if (exploded === 0) { left.position.copy(leftHome); right.position.copy(rightHome); }
    pivot.userData.explode = exploded;
  }
  function setFinish(key) { const f = FINISH[key] || FINISH.platinum; polymer.color.set(f.color); polymer.roughness = f.roughness; polymer.clearcoat = f.clearcoat; polymer.clearcoatRoughness = f.clearcoatRoughness; polymer.bumpScale = f.bump; polymer.needsUpdate = true; pivot.userData.finish = key; }
  const press = (l = 0, r = l) => { l = clamp(l, -.15, 1.1); r = clamp(r, -.15, 1.1); left.rotation.x = -l * .02; right.rotation.x = -r * .02; left.position.y = leftHome.y - l * .005; right.position.y = rightHome.y - r * .005; };
  const spinWheel = a => { rotor.rotation.x = a; };
  const pressWheel = (p = 0) => { rotor.position.y = -.025 * p; };
  const pressThumb = (a = 0, b = a) => { parts.thumbs[0].mesh.position.x = parts.thumbs[0].x + clamp(a, -.1, 1.05) * .016; parts.thumbs[1].mesh.position.x = parts.thumbs[1].x + clamp(b, -.1, 1.05) * .016; };
  function fillPoints(names, e, out) { // writes assembled+exploded positions into out (array), returns count*3
    let n = 0;
    for (const name of names) { const s = samples[name]; if (!s) continue; const o = offsetOf(name, e, tmp); for (let i = 0; i < s.length; i += 3) { out[n++] = s[i] + o.x; out[n++] = s[i + 1] + o.y; out[n++] = s[i + 2] + o.z; } }
    return n;
  }
  const allNames = ['base', 'shell', 'clicks', 'wheel', 'pcb', 'battery', 'chassis', 'side'];
  pivot.userData = { brand: 'Microsoft', model: 'Mouse', frontAxis: '-Z', units: 'centimetres', dimensions: { width: 6.3, length: 12.3, height: 3.8 }, explode: 0 };
  pivot.updateMatrixWorld(true);
  const setTime = t => { logoU.value = t; };
  return { setTime, root: pivot, model, parts, cable: usbCable, anchors, anchorPos, maxPoints, setExplode, setFinish, press, pressWheel, spinWheel, pressThumb, fillPoints, allNames, offsetOf, finishes: FINISH, mats };
}
