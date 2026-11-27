import * as T from 'three';

// FORM M1 charging cable — real geometry: a USB-C plug (hollow metal shell, insulator, contacts,
// moulded body, strain relief) and a braided sleeve built as a tube along a flexible curve.
// Coordinates are model-local centimetres, like the mouse. The plug points +Z (into the port).
// update(plug, reveal): plug 0 = held clear of the port, 1 = fully seated; reveal 0 = out of frame.
const clamp = T.MathUtils.clamp;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rr = (w, h, r) => {
  const s = new T.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s;
};

export function createCable({ port, floorY, parent }) {
  const root = new T.Group(); root.name = 'USB-C cable'; parent.add(root);
  const R = .15;                       // cable radius (about 2.8 mm across)
  const SHELL_L = .8, BODY_L = 1.5, RELIEF_L = 1.1, PLUG_L = SHELL_L + BODY_L + RELIEF_L;
  const SEATED = .5;                    // how far the tip sits inside the receptacle
  const lite = innerWidth < 761;        // phones: fewer rings and sides keep the cable cheap to re-lay
  const NSEG = lite ? 56 : 84, NRAD = lite ? 8 : 12;

  const reveal = { value: 1 };          // shared fade uniform
  const fadeable = [];                  // materials that follow the reveal fade
  const mk = (m, fade = true) => { m.transparent = true; if (fade) fadeable.push(m); return m; };
  const mShell = mk(new T.MeshStandardMaterial({ color: 0xc4c9cb, roughness: .27, metalness: 1 }));
  const mBore = mk(new T.MeshStandardMaterial({ color: 0x55595b, roughness: .5, metalness: 1, side: T.DoubleSide }));
  const mInsul = mk(new T.MeshStandardMaterial({ color: 0x15191a, roughness: .6 }));
  const mCopper = mk(new T.MeshStandardMaterial({ color: 0xc19a58, roughness: .32, metalness: .85 }));
  const mBody = mk(new T.MeshStandardMaterial({ color: 0x34393b, roughness: .46, metalness: .05 }));
  const mRelief = mk(new T.MeshStandardMaterial({ color: 0x2b2f31, roughness: .7, metalness: 0 }));
  const mBand = mk(new T.MeshStandardMaterial({ color: 0xee5a24, roughness: .48 }));

  // braid texture: diagonal weave, used as a bump map so the sleeve reads as fabric, not a rod
  const weave = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64); g.lineWidth = 6;
    for (const [col, dir] of [['#b4b4b4', 1], ['#4a4a4a', -1]]) {
      g.strokeStyle = col;
      for (let k = -64; k <= 128; k += 16) { g.beginPath(); g.moveTo(k, dir > 0 ? 0 : 64); g.lineTo(k + 64, dir > 0 ? 64 : 0); g.stroke(); }
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const powerU = { value: 0 }, pulseU = { value: 2 };
  const mSleeve = new T.MeshStandardMaterial({ color: 0xcfd0cb, roughness: .86, metalness: 0, bumpMap: weave, bumpScale: .5, transparent: true });
  mSleeve.onBeforeCompile = sh => {
    sh.uniforms.uReveal = reveal; sh.uniforms.uPower = powerU; sh.uniforms.uPulse = pulseU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;\nvarying float vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade; vT = uv.y / 26.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;\nvarying float vT;\nuniform float uReveal;\nuniform float uPower;\nuniform float uPulse;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade * uReveal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float ph = fract(vT * 2.2 - uPulse); float band = smoothstep(0.34, 0.0, ph) * smoothstep(1.0, 0.7, ph); float lead = smoothstep(0.06, 0.0, ph); totalEmissiveRadiance += vec3(1.0, 0.4, 0.12) * (band * 1.6 + lead * 2.4) * uPower * smoothstep(0.9, 0.05, vT); }');
  };

  // shadow caster that thins out with the fade (dithered), so the shadow follows the cable in and out
  const depthMat = fade => {
    const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    m.onBeforeCompile = sh => {
      sh.uniforms.uReveal = reveal;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (fade ? 'attribute float aFade;\n' : '') + 'varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = ' + (fade ? 'aFade' : '1.0') + ';');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;\nuniform float uReveal;').replace('void main() {', 'void main() {\n if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > vFade * uReveal) discard;');
    };
    return m;
  };
  const depthPlug = depthMat(false), depthSleeve = depthMat(true);
  const add = (geo, mat, g, name, z = 0, x = 0, y = 0) => { const m = new T.Mesh(geo, mat); m.name = name; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthPlug; m.position.set(x, y, z); g.add(m); return m; };
  const extrude = (shape, depth, bevel = 0) => {
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
    return g;
  };

  // ---------- plug (tip at local z = 0, body trailing toward -Z) ----------
  const plug = new T.Group(); plug.name = 'USB-C plug'; root.add(plug);
  {
    const outer = rr(.8, .16, .075); outer.holes.push(new T.Path(rr(.72, .1, .045).getPoints(10).reverse()));
    const sg = extrude(outer, SHELL_L); sg.translate(0, 0, -SHELL_L); add(sg, mShell, plug, 'Plug shell');
    // insulator tongue inside the shell, with contacts on both faces
    add(new T.BoxGeometry(.62, .05, .5), mInsul, plug, 'Plug insulator', -.46);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) add(new T.BoxGeometry(.03, .012, .22), mCopper, plug, 'Plug contact', -.3, (k - 2.5) * .075, s * .031);
    // moulded body: rounded, slightly fuller at the grip, with a thin Signal ring at its front
    const bodyShape = rr(1.22, .64, .24);
    const bg = extrude(bodyShape, BODY_L - .24, .12); bg.translate(0, 0, -SHELL_L - BODY_L + .12);
    add(bg, mBody, plug, 'Plug body');
    const ring = extrude((() => { const s = rr(1.28, .7, .27); s.holes.push(new T.Path(rr(1.18, .6, .22).getPoints(10).reverse())); return s; })(), .07);
    ring.translate(0, 0, -SHELL_L - .09); add(ring, mBand, plug, 'Plug ring');
    // polished collar between shell and body, side detents on the shell, fine grip ribs on the body
    const collar = extrude((() => { const c = rr(1.0, .3, .12); c.holes.push(new T.Path(rr(.8, .17, .07).getPoints(10).reverse())); return c; })(), .1, .02);
    collar.translate(0, 0, -SHELL_L - .02); add(collar, mShell, plug, 'Plug collar');
    for (const sx of [-1, 1]) add(new T.CylinderGeometry(.028, .028, .02, 12), mBore, plug, 'Plug detent', -.5, sx * .4, 0).rotation.z = Math.PI / 2;
    for (let k = 0; k < 6; k++) for (const sy of [-1, 1]) add(new T.BoxGeometry(.9, .012, .07), mRelief, plug, 'Plug grip rib', -SHELL_L - .55 - k * .15, 0, sy * .322);
    for (const sx of [-1, 1]) add(new T.BoxGeometry(.012, .3, .9), mRelief, plug, 'Plug side grip', -SHELL_L - BODY_L / 2 - .05, sx * .612, 0);
    // tapered strain relief with fine ribs where the cable leaves the body
    const rl = new T.CylinderGeometry(R * 1.15, .27, RELIEF_L, 20, 6, true); rl.rotateX(Math.PI / 2); rl.scale(1.45, 1, 1);
    const pos = rl.attributes.position; for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); const rib = .012 * Math.sin(z * 26); const sx = pos.getX(i), sy = pos.getY(i), l = Math.hypot(sx / 1.45, sy) || 1; pos.setX(i, sx + (sx / 1.45 / l) * rib * 1.45); pos.setY(i, sy + (sy / l) * rib); }
    rl.computeVertexNormals(); add(rl, mRelief, plug, 'Strain relief', -SHELL_L - BODY_L - RELIEF_L / 2);
    const cap = new T.CircleGeometry(.27, 24); cap.scale(1.45, 1, 1); add(cap, mRelief, plug, 'Relief cap', -SHELL_L - BODY_L + .004).rotation.y = Math.PI;
  }

  // ---------- braided sleeve: a tube whose rings are re-laid along the curve when it moves ----------
  const ringCount = NSEG + 1, vCount = ringCount * (NRAD + 1);
  const geo = new T.BufferGeometry();
  const P = new Float32Array(vCount * 3), N = new Float32Array(vCount * 3), UV = new Float32Array(vCount * 2), FADE = new Float32Array(vCount), idx = [];
  for (let i = 0; i < ringCount; i++) for (let j = 0; j <= NRAD; j++) {
    const k = i * (NRAD + 1) + j; UV[k * 2] = j / NRAD * 3; UV[k * 2 + 1] = i / NSEG * 26;
    const v = i / NSEG; FADE[k] = 1 - sstep(.58, .98, v);
    if (i < NSEG && j < NRAD) { const a = k, b = k + NRAD + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(N, 3));
  geo.setAttribute('uv', new T.BufferAttribute(UV, 2)); geo.setAttribute('aFade', new T.BufferAttribute(FADE, 1)); geo.setIndex(idx);
  const sleeve = new T.Mesh(geo, mSleeve); sleeve.name = 'Cable sleeve'; sleeve.castShadow = sleeve.receiveShadow = true; sleeve.frustumCulled = false; sleeve.customDepthMaterial = depthSleeve; root.add(sleeve);

  // path control points, relative to where the cable leaves the strain relief (z negative = away from the mouse)
  const base = [[0, 0, 0], [0, 0, -.9], [.12, 0, -1.9], [.7, 0, -3.0], [1.9, 0, -3.9], [3.7, 0, -4.4], [5.4, 0, -3.7], [6.4, 0, -2.0], [6.5, 0, .3], [6.0, 0, 2.6], [5.4, 0, 4.4]];
  const outPts = base.map(() => new T.Vector3());
  const curve = new T.CatmullRomCurve3(outPts, false, 'centripetal');
  const pt = new T.Vector3(), tan = new T.Vector3(), nrm = new T.Vector3(), bin = new T.Vector3(), up = new T.Vector3(0, 1, 0), prevN = new T.Vector3(), tmp = new T.Vector3();
  const startZ = z => port.z + SEATED - z;
  let last = { u: -1, r: -1 };

  function layPath(u, r) {
    const g = (1 - u) * (PLUG_L + .1);                 // how far the plug is pulled out of the port
    const lift = .42 * sstep(1.0, 3.6, g);               // hovers a little while it approaches, level for the last centimetre
    const ox = (1 - r) * 4.2, oz = -(1 - r) * 2.4;
    const tipZ = port.z + SEATED - g + oz, tipX = port.x + ox, tipY = port.y + lift;
    plug.position.set(tipX, tipY, tipZ);
    const sx = tipX, sy = tipY, sz = tipZ - PLUG_L;
    const floor = floorY + R + .005;
    base.forEach((b, i) => outPts[i].set(sx + b[0], floor, sz + b[2]));
    // after the first points the curve settles onto the table; keep the descent smooth
    outPts[0].y = sy; outPts[1].y = sy - (sy - floor) * .02;
    outPts[2].y = sy - (sy - floor) * .25; outPts[3].y = sy - (sy - floor) * .68; outPts[4].y = sy - (sy - floor) * .94;
    for (let i = 5; i < outPts.length; i++) outPts[i].y = floor;
  }
  function layTube() {
    prevN.set(1, 0, 0);
    for (let i = 0; i < ringCount; i++) {
      const t = i / NSEG; curve.getPoint(t, pt); curve.getTangent(t, tan).normalize();
      nrm.crossVectors(up, tan); if (nrm.lengthSq() < 1e-4) nrm.copy(prevN); nrm.normalize(); bin.crossVectors(tan, nrm).normalize(); prevN.copy(nrm);
      const rad = R * (1 + .06 * Math.sin(i * 2.9));    // slight sleeve unevenness
      for (let j = 0; j <= NRAD; j++) {
        const a = j / NRAD * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (i * (NRAD + 1) + j) * 3;
        tmp.copy(nrm).multiplyScalar(c).addScaledVector(bin, s);
        N[k] = tmp.x; N[k + 1] = tmp.y; N[k + 2] = tmp.z;
        P[k] = pt.x + tmp.x * rad; P[k + 1] = pt.y + tmp.y * rad; P[k + 2] = pt.z + tmp.z * rad;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
  }

  // power-on: an orange pulse runs down the braid into the plug, the plug ring and contacts warm up,
  // and a soft light washes the nose of the mouse while the cable is seated.
  const haloMat = new T.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const haloShape = (() => { const o = rr(1.28, .7, .3); o.holes.push(new T.Path(rr(1.0, .44, .2).getPoints(10).reverse())); return o; })();
  const halo = new T.Mesh(new T.ShapeGeometry(haloShape, 12), haloMat); halo.position.set(port.x, port.y, port.z - .03); halo.rotation.y = Math.PI; halo.visible = false; halo.renderOrder = 5; parent.add(halo);
  const shock = new T.Mesh(new T.ShapeGeometry(haloShape, 12), haloMat.clone()); shock.position.copy(halo.position); shock.rotation.y = Math.PI; shock.visible = false; shock.renderOrder = 5; parent.add(shock);
  let seatedAt = -1;
  const glow = new T.PointLight(0xff6a2a, 0, 7, 2); glow.position.set(port.x, port.y + .15, port.z + 1.1); parent.add(glow);
  const emis = new T.Color(0xff5a1a);
  mBand.emissive = emis; mCopper.emissive = emis.clone();
  function setPower(p, time) {
    p = clamp(p, 0, 1); const was = powerU.value > .002 || glow.intensity > .002;
    const k = sstep(.55, 1, p); powerU.value = k;
    const cyc = (time * .9) % 1; pulseU.value = k > .002 ? cyc : 2;
    const beat = .7 + .3 * Math.sin(time * 4);
    if (p > .97) { if (seatedAt < 0) seatedAt = time; } else seatedAt = -1;
    const sa = seatedAt < 0 ? 9 : time - seatedAt, burst = Math.exp(-sa * 2.6) * (sa < 3 ? 1 : 0);
    mBand.emissiveIntensity = k * (1.6 + .8 * beat) + burst * 3; mCopper.emissiveIntensity = k * .9 + burst * 1.5;
    glow.intensity = k * (3.4 + 1.2 * beat) + burst * 9; glow.distance = 9;
    halo.visible = k > .01; haloMat.opacity = k * (.45 + .25 * beat) + burst * .5;
    const sw = seatedAt >= 0 && sa < 1.1; shock.visible = sw;
    if (sw) { const q = sa / 1.1, e = 1 - Math.pow(1 - q, 3); shock.scale.set(1 + e * .9, 1 + e * 1.4, 1); shock.material.opacity = (1 - q) * .8; }
    return k > .002 || was || shock.visible;
  }
  function update(u, r) {
    u = clamp(u, 0, 1); r = clamp(r, 0, 1);
    if (Math.abs(u - last.u) < 1e-4 && Math.abs(r - last.r) < 1e-4) return false;
    last = { u, r }; root.visible = r > .002;
    reveal.value = r; for (const m of fadeable) m.opacity = r;
    if (!root.visible) return true;
    layPath(u, r); layTube(); return true;
  }

  // sample points (model-local) used to frame the camera on the seated, fully shown cable
  const sampleLocal = [];
  update(1, 1);
  for (let i = 0; i <= 24; i++) { curve.getPoint(i / 24 * .82, pt); sampleLocal.push(pt.x, pt.y + R, pt.z); sampleLocal.push(pt.x, pt.y - R, pt.z); }
  for (const x of [-.64, .64]) for (const y of [-.34, .34]) for (const z of [0, -PLUG_L]) sampleLocal.push(port.x + x, port.y + y, port.z + SEATED + z);
  root.visible = false; last = { u: -1, r: -1 };
  return { root, plug, update, setPower, samples: new Float32Array(sampleLocal), seatedTipZ: port.z + SEATED };
}
