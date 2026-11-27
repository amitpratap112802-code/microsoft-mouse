import * as T from 'three';
import { createMouse } from './mouse-model.js?v=ms1';

const clamp = T.MathUtils.clamp, damp = T.MathUtils.damp, deg = Math.PI / 180;
const smooth = (x, a = 0, b = 1) => T.MathUtils.smoothstep(x, a, b);
const smoother = (x, a = 0, b = 1) => T.MathUtils.smootherstep(x, a, b);
// where in each chapter the camera begins to travel to the next shot (earlier = longer, gentler move)
const SHOT_START = [.08, .5, .38, .55, .5, .42, .5], SHOT_START_MOBILE = [.3, .55, .5, .6, .55, .5, .55];
const paper = new T.Color('#eef0f3'), dark = new T.Color('#0b0d0f');
// Which chapters are shot dark (charcoal studio) and which in the clean light room.
const DARK = [1, 1, 1, 1, 0, 1, 0];
const mixc = (a, b, t) => a + (b - a) * t;
// A studio built from light shapes: one broad softbox, one narrow warm strip behind, a cool kicker.
function studioEnvironment(renderer) {
  const s = new T.Scene(), add = (geo, color, k, pos, look = [0, 0, 0]) => {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...pos); m.lookAt(...look); s.add(m); return m;
  };
  add(new T.BoxGeometry(80, 50, 80), 0x1a1b19, 1, [0, 8, 0]).material.side = T.BackSide;
  add(new T.PlaneGeometry(30, 18), 0xfff8f0, 4.2, [-15, 22, 13]);      // broad softbox, upper left front
  add(new T.PlaneGeometry(40, 10), 0xfff8f0, .9, [0, 30, 0], [0, 0, 0]); // faint overhead fill
  add(new T.PlaneGeometry(2.2, 26), 0x7fb6ff, 7, [19, 9, -17]);          // narrow cool rim strip, back right
  add(new T.PlaneGeometry(2, 18), 0xb9ccff, 1.4, [-24, 5, -4]);          // cool kicker, far left
  add(new T.PlaneGeometry(60, 60), 0x2a2b28, .5, [0, -9, 0], [0, 0, 0]); // dim bounce from the floor
  const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(s, .03); pm.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt;
}

// ---- camera model -------------------------------------------------------------------------
// The mouse stays grounded and turns on its own centre (azimuth `az`, optional flip), while the
// orthographic camera orbits at a fixed distance (elevation `el`). Every pose is a handful of
// numbers, so camera position, target, rotation and zoom all transition together.
export const ANGLES = {
  front:  { az: 0,         el: 13 * deg, flip: 0 },
  three:  { az: -38 * deg, el: 27 * deg, flip: 0 },
  side:   { az: -90 * deg, el: 9 * deg,  flip: 0 },
  rear:   { az: 180 * deg, el: 17 * deg, flip: 0 },
  under:  { az: 8 * deg,   el: 50 * deg, flip: Math.PI },
  top:    { az: 0,         el: 84 * deg, flip: 0 }
};
export const HOTSPOTS = [
  { id: 'click', anchor: 'click', title: 'Primary buttons', text: 'Two independent plates, 10-million-click rated, with a narrow, even seam against the shell.', view: { az: -22 * deg, el: 40 * deg, flip: 0, fit: { groups: ['clicks'] } } },
  { id: 'wheel', anchor: 'wheel', title: 'Scroll wheel', text: 'A rubber tread on a metal axle, with 24 detents per turn and a tilt for horizontal scroll.', view: { az: -28 * deg, el: 32 * deg, flip: 0, fit: { sphere: ['wheel', 1.25] } } },
  { id: 'thumb', anchor: 'thumb', title: 'Side buttons', text: 'Back and forward, set into a shallow recess on the left wall, right under your thumb.', view: { az: -88 * deg, el: 10 * deg, flip: 0, fit: { sphere: ['thumb', 1.7] } } },
  { id: 'usb', anchor: 'usb', title: 'USB-C charging', text: 'Charges over USB-C in about two hours and gives up to 12 months of use.', view: { az: -8 * deg, el: 16 * deg, flip: 0, fit: { sphere: ['usb', 1.55] } } },
  { id: 'sensor', anchor: 'sensor', title: 'BlueTrack sensor', text: 'Tracks at 1,000 DPI on glass, wood and fabric, set between the front and rear glide pads.', view: { az: 8 * deg, el: 58 * deg, flip: Math.PI, fit: { sphere: ['sensor', 1.9] } } }
];
export const MATERIALS = [
  { id: 'shell', label: 'Shell', note: 'Soft-touch polymer', text: 'One continuous palm shell in the finish you choose. A fine surface grain keeps the highlight broad and soft.', view: { az: -34 * deg, el: 34 * deg, flip: 0, fit: { groups: ['shell', 'clicks'] } } },
  { id: 'wheel', label: 'Wheel', note: 'Rubber and aluminium', text: 'A moulded rubber tread over an aluminium hub, carried on a metal axle between two supports.', view: { az: -22 * deg, el: 30 * deg, flip: 0, fit: { sphere: ['wheel', 1.1] } } },
  { id: 'side', label: 'Side buttons', note: 'Satin polymer', text: 'Two satin buttons with fine grip ribs, set into a shallow recess so they sit just proud of the wall.', view: { az: -86 * deg, el: 8 * deg, flip: 0, fit: { sphere: ['thumb', 1.55] } } },
  { id: 'logo', label: 'Microsoft logo', note: 'Embossed metal', text: 'Four raised squares set into the palm rest, built in layers for real depth and finished in soft satin metal.', view: { az: 168 * deg, el: 50 * deg, flip: 0, fit: { sphere: ['logo', 1.9] } } },
  { id: 'under', label: 'Underside', note: 'Glide pads and glass', text: 'Four glide pads, a glass sensor lens in a dark collar, recessed screws and a slide power switch.', view: { az: 8 * deg, el: 56 * deg, flip: Math.PI, fit: { groups: ['base'] } } }
];
export const STUDIO_VIEWS = [
  { id: 'signature', label: 'Signature', view: { ...ANGLES.three, roll: 0, fit: { groups: null } } },
  { id: 'profile', label: 'Profile', view: { ...ANGLES.side, roll: 0, fit: { groups: null } } },
  { id: 'overhead', label: 'Overhead', view: { az: 0, el: 80 * deg, flip: 0, roll: 0, fit: { groups: null } } },
  { id: 'wheel', label: 'Wheel detail', view: { az: -26 * deg, el: 30 * deg, flip: 0, roll: 0, fit: { sphere: ['wheel', 1.35] } } },
  { id: 'exploded', label: 'Exploded', view: { az: -34 * deg, el: 22 * deg, flip: 0, roll: 0, explode: .92, fit: { groups: null } } },
  { id: 'underside', label: 'Underside', view: { ...ANGLES.under, roll: 0, fit: { groups: null } } }
];
export const STUDIO_FRAMES = { square: { w: 2400, h: 2400, r: 1 }, portrait: { w: 2160, h: 2700, r: .8 }, landscape: { w: 3200, h: 1800, r: 16 / 9 } };
export const STUDIO_BG = { transparent: null, light: '#f6f7f9', dark: '#0c0e10' };

const CHAPTER = [
  { az: -36 * deg, el: 15 * deg, flip: 0, roll: -.025, fit: { groups: null } },  // 0 hero: low three-quarter
  null,                                                                    // 1 controls (depends on feature)
  { az: -40 * deg, el: 20 * deg, flip: 0, roll: 0, fit: { groups: null }, live: true }, // 2 inside
  null,                                                                    // 3 inspect (viewer)
  null,                                                                    // 4 materials
  { az: -20 * deg, el: 15 * deg, flip: 0, roll: -.01, fit: { groups: null, cable: true } }, // 5 finishes: low front, cable meets the port
  null                                                                     // 6 studio
];
const FEATURE_VIEW = {
  click: { az: -24 * deg, el: 42 * deg, flip: 0, roll: 0, fit: { groups: ['clicks'] } },
  wheel: { az: -30 * deg, el: 30 * deg, flip: 0, roll: 0, fit: { sphere: ['wheel', 1.3] } },
  thumb: { az: -86 * deg, el: 10 * deg, flip: 0, roll: 0, fit: { sphere: ['thumb', 1.75] } }
};

export class ProductScene {
  constructor(canvas) {
    this.maxDt = /[?&]fast/.test(location.search) ? 1 : .05; this.D = this.maxDt === 1 ? 1 : 6;
    this.live = /[?&]live/.test(location.search); // preview/debug: keep rendering every frame
    this.canvas = canvas; this.index = 0; this.progress = 0; this.current = 0;
    this.feature = 'click'; this.paused = false; this.captureBusy = false; this.visible = true;
    this.pointer = { x: 0, y: 0 };
    this.viewer = { preset: 'under', yaw: 0, pitch: 0, focus: null, auto: false };
    this.material = 'shell';
    this.studio = { view: STUDIO_VIEWS[0].view, viewId: 'signature', yaw: 0, pitch: 0, bg: 'transparent', frame: 'square' };
    this.assembly = null; this.explodeShown = 0;
    this.press = { l: 0, r: 0, lv: 0, rv: 0, lt: 0, rt: 0 }; this.thumb = { a: 0, b: 0, av: 0, bv: 0 }; this.demo = null;
    this.wheelAngle = 0; this.wheelSpeed = 0;
    this.mobileBounds = []; this.layoutMode = 'desktop'; this.dirty = this.D; this.idle = 0;
    this.reduced = matchMedia('(prefers-reduced-motion:reduce)');
    this.listeners = new Set();
    this.mobileQuery = matchMedia('(max-width:760px) and (orientation:portrait)');
    this.lite = innerWidth < 761 || matchMedia('(pointer:coarse)').matches || /[?&]lite/.test(location.search); this.frameTimes = [];
    this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: this.lite ? 'default' : 'high-performance' });
    this.renderer.setClearColor(0, 0); this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.NeutralToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = this.lite ? T.PCFShadowMap : T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-10, 10, 10, -10, 1, 120);
    this.group = new T.Group(); this.scene.add(this.group);
    this.mouse = createMouse(); this.group.add(this.mouse.root);
    this.buf = new Float32Array(this.mouse.maxPoints + 3);
    this.environment = studioEnvironment(this.renderer); this.scene.environment = this.environment.texture; this.scene.environmentIntensity = .8;
    // soft studio: one broad key from the front-left, a gentle fill, a restrained rim
    this.key = new T.DirectionalLight(0xfff6ea, 1.42); this.key.position.set(-9, 15, 11); this.key.castShadow = true;
    const sc = this.key.shadow; sc.mapSize.set(this.lite ? 1024 : 2048, this.lite ? 1024 : 2048); sc.camera.left = -16; sc.camera.right = 16; sc.camera.top = 16; sc.camera.bottom = -16; sc.camera.near = 1; sc.camera.far = 60; sc.normalBias = .03; sc.bias = -.0002; sc.radius = 5;
    this.scene.add(this.key);
    this.rim = new T.DirectionalLight(0xe6ecf6, .62); this.rim.position.set(10, 6, -12); this.scene.add(this.rim);
    this.hemi = new T.HemisphereLight(0xf4f4ee, 0x4f524b, .36); this.scene.add(this.hemi);
    this.floor = new T.Mesh(new T.PlaneGeometry(200, 200), new T.ShadowMaterial({ color: 0x2a2e33, opacity: .15 })); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshLambertMaterial({ color: 0x4a4f55, alphaMap: this.poolTexture(), transparent: true, opacity: 0, depthWrite: false }));
    this.pool.rotation.x = -Math.PI / 2; this.pool.receiveShadow = true; this.pool.castShadow = false; this.pool.renderOrder = -3; this.pool.visible = false; this.scene.add(this.pool);
    this.blob2 = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: this.blobTexture(), transparent: true, depthWrite: false, opacity: .5, color: 0x000000 })); this.blob2.rotation.x = -Math.PI / 2; this.blob2.renderOrder = -1; this.scene.add(this.blob2);
    this.blob = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: this.blobTexture(), transparent: true, depthWrite: false, opacity: .3, color: 0x2c2e28 }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.renderOrder = -1; this.scene.add(this.blob);
    this.tone = DARK[0]; this.applyRig(this.tone);
    this.state = null; this.vq = new T.Quaternion();
    this.resize(); this.bind(); this.previous = performance.now();
    this.renderer.setAnimationLoop(t => this.tick(t));
    document.addEventListener('visibilitychange', () => { this.visible = !document.hidden; this.previous = performance.now(); this.dirty = this.D; });
  }
  poolTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, 1], [.2, .96], [.38, .66], [.58, .3], [.78, .08], [1, 0]].forEach(([o, a]) => { const v = Math.round(255 * a); grd.addColorStop(o, 'rgb(' + v + ',' + v + ',' + v + ')'); });
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = grd; g.fillRect(0, 0, 256, 256); const t = new T.CanvasTexture(c); return t;
  }
  // Lighting set for a tone (1 = charcoal studio, 0 = clean light room).
  applyRig(t) {
    this.key.intensity = mixc(1.3, 2.4, t); this.key.color.setHex(t > .5 ? 0xfff8f0 : 0xfff6ea);
    this.rim.color.lerpColors(new T.Color(0xe6ecf6), new T.Color(0x8fbcff), t); this.rim.intensity = mixc(.5, 1.25, t); this.rim.position.set(mixc(10, 12, t), mixc(6, 9, t), mixc(-12, -15, t));
    this.hemi.intensity = mixc(.36, .12, t); this.scene.environmentIntensity = mixc(.78, .66, t); this.renderer.toneMappingExposure = mixc(1, 1.06, t);
    this.floor.material.opacity = mixc(.17, .1, t); this.pool.material.opacity = t; this.pool.visible = t > .01;
    this.blob.material.color.setHex(t > .5 ? 0x000000 : 0x24272b);
    this.rigTone = t;
  }
  blobTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62); grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(.55, 'rgba(0,0,0,.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  on(fn) { this.listeners.add(fn); }
  get mobile() { return this.mobileQuery.matches; }
  resize() {
    const px = +(location.search.match(/[?&]px=([\d.]+)/)?.[1] || 0); // preview/debug: render scale
    this.renderer.setPixelRatio(px || Math.min(devicePixelRatio || 1, this.dprCap || (innerWidth < 761 ? 1.25 : 2)));
    this.width = this.canvas.clientWidth || innerWidth; this.height = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(this.width, this.height, false); this.dirty = this.D;
  }

  // ---- public controls -------------------------------------------------------------------
  syncTone() { const on = this.tone > .5; if (on !== this.toneOn) { this.toneOn = on; document.body.classList.toggle('theme-dark', on); } }
  setScroll(index, progress) {
    if (index !== this.index && this.index === 2 && this.assembly !== null) { this.assembly = null; this.emit('assembly-release'); }
    const at = location.search.match(/[?&]at=(\d)\.?(\d*)/); if (at) { index = +at[1]; progress = at[2] ? +('0.' + at[2]) : 0; } // preview/debug: pin a shot
    this.index = index; this.progress = progress; this.canvas.classList.toggle('orbit-enabled', index === 3 || index === 6); this.canvas.tabIndex = index === 3 ? 0 : -1;
    if (!this.hasScroll) { this.current = index; this.hasScroll = true; }
  }
  setFinish(key) { this.finish = key; this.mouse.setFinish(key); this.dirty = this.D; }
  setFeature(name) { this.feature = name; this.demo = null; this.dirty = this.D; }
  setPaused(v) { this.paused = v; this.dirty = this.D; }
  setAssembly(v) { this.assembly = v; this.dirty = this.D; }
  setPreset(name) { this.viewer.preset = name; this.viewer.yaw = 0; this.viewer.pitch = 0; this.viewer.focus = null; this.dirty = this.D; }
  resetView() { this.setPreset('under'); this.viewer.auto = false; }
  setAuto(v) { this.viewer.auto = v; this.dirty = this.D; }
  focusHotspot(id) { this.viewer.focus = id; this.viewer.yaw = 0; this.viewer.pitch = 0; this.dirty = this.D; }
  setMaterial(id) { this.material = id; this.dirty = this.D; }
  setStudio(p) { Object.assign(this.studio, p); this.dirty = this.D; }
  tryControl() {
    if (this.feature === 'wheel') { this.wheelSpeed = 16; }
    else this.demo = { type: this.feature, t: 0 };
  }

  // ---- poses ------------------------------------------------------------------------------
  viewerPose() {
    const v = this.viewer;
    if (v.focus) { const h = HOTSPOTS.find(h => h.id === v.focus); return { ...h.view, az: h.view.az + v.yaw, el: clamp(h.view.el + v.pitch, -8 * deg, 86 * deg), roll: 0 }; }
    const a = ANGLES[v.preset] || ANGLES.three;
    return { az: a.az + v.yaw, el: clamp(a.el + v.pitch, -8 * deg, 86 * deg), flip: a.flip, roll: 0, fit: { groups: null } };
  }
  poseFor(i) {
    if (this.mobile) { const m = this.mobilePose(i); if (m) return m; }
    if (i === 1) return FEATURE_VIEW[this.feature];
    if (i === 6) { const s = this.studioPose(); return this.studio.viewId === 'signature' && !this.studio.yaw ? { ...s, el: Math.max(s.el, 22 * deg) } : s; }
    if (i === 2 && !this.mobile) { const e = clamp(this.explodeShown / .92, 0, 1); return { az: (-52 + 18 * e) * deg, el: (13 + 17 * e) * deg, flip: 0, roll: 0, fit: { groups: null }, live: true }; }
    if (i === 3) return this.viewerPose();
    if (i === 4) return { ...MATERIALS.find(m => m.id === this.material).view, roll: 0 };
    if (i === 6) return this.studioPose();
    return CHAPTER[i];
  }
  // Portrait phones get their own compositions: the mouse stands on the long axis of the screen.
  mobilePose(i) {
    if (i === 0) return { az: -38 * deg, el: 24 * deg, flip: 0, roll: -.03, fit: { groups: null } };
    if (i === 1) { const f = FEATURE_VIEW[this.feature]; return { ...f, el: Math.max(f.el, this.feature === 'thumb' ? 16 * deg : 50 * deg) }; }
    if (i === 2) { const e = clamp(this.explodeShown / .92, 0, 1); return { az: (-44 + 10 * e) * deg, el: (22 + 14 * e) * deg, flip: 0, roll: 0, fit: { groups: null }, live: true }; }
    if (i === 5) return { az: -20 * deg, el: 30 * deg, flip: 0, roll: 0, fit: { groups: null, cable: true } };
    return null;
  }
  studioPose() {
    const s = this.studio, base = s.view;
    return { ...base, az: base.az + (s.yaw || 0), el: clamp(base.el + (s.pitch || 0), -8 * deg, 86 * deg) };
  }
  frameRect() {
    const r = this.regionRect(6), a = STUDIO_FRAMES[this.studio.frame].r;
    let w = r.x1 - r.x0, h = r.y1 - r.y0; if (w / h > a) w = h * a; else h = w / a;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2; return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
  }
  regionRect(i) {
    const W = this.width, H = this.height, head = this.headerHeight || 64;
    if (this.mobile) {
      const b = this.mobileBounds[i] || { top: .3 * H, bottom: .72 * H };
      const wide = i === 0 || i === 5 ? .005 : .03;
      return { x0: W * wide, x1: W * (1 - wide), y0: Math.max(head + 6, b.top), y1: Math.max(b.top + 150, Math.min(H - 8, b.bottom)) };
    }
    const compact = H < 560;
    let y1 = H - (compact ? 14 : .1 * H); if (i === 3) y1 = H - (compact ? 56 : 96); if (i === 6) y1 = H - (compact ? 14 : 132);
    if (i === 0) return { x0: W * (compact ? .36 : .27), x1: W * .955, y0: head + .2 * H, y1: H - (compact ? 10 : .075 * H) };
    return { x0: W * (compact ? .44 : .40), x1: W * .94, y0: head + (compact ? 8 : .04 * H), y1 };
  }

  // Solve the camera for a pose and a target rectangle (px). fit.groups null = whole mouse.
  solve(pose, W, H, rect, pad = .05, explode = this.explodeShown) {
    const el = pose.el, ro = pose.roll || 0, psi = pose.az + Math.PI, flip = pose.flip || 0;
    const e = pose.explode ?? explode;
    const ex0 = new T.Vector3(1, 0, 0), ey0 = new T.Vector3(0, Math.cos(el), -Math.sin(el)), ez = new T.Vector3(0, Math.sin(el), Math.cos(el));
    const ex = ex0.clone().multiplyScalar(Math.cos(ro)).addScaledVector(ey0, Math.sin(ro)), ey = ey0.clone().multiplyScalar(Math.cos(ro)).addScaledVector(ex0, -Math.sin(ro));
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), flip).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), psi));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const fit = pose.fit || { groups: null }, v = new T.Vector3(), qi = q.clone().invert();
    if (fit.sphere) {
      this.mouse.anchorPos(fit.sphere[0], e, v).applyQuaternion(q);
      const cx = v.dot(ex), cy = v.dot(ey), r = fit.sphere[1]; x0 = cx - r; x1 = cx + r; y0 = cy - r; y1 = cy + r;
    } else {
      const names = fit.cable ? [...(fit.groups || this.mouse.allNames), 'cable'] : (fit.groups || this.mouse.allNames);
      const n = this.mouse.fillPoints(names, e, this.buf), a = ex.clone().applyQuaternion(qi), b = ey.clone().applyQuaternion(qi), B = this.buf;
      for (let k = 0; k < n; k += 3) { const X = B[k], Y = B[k + 1], Z = B[k + 2], px = X * a.x + Y * a.y + Z * a.z, py = X * b.x + Y * b.y + Z * b.z; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    }
    const rw = (rect.x1 - rect.x0) * (1 - pad * 2), rh = (rect.y1 - rect.y0) * (1 - pad * 2), s = Math.min(rw / Math.max(.01, x1 - x0), rh / Math.max(.01, y1 - y0));
    const bcx = (x0 + x1) / 2, bcy = (y0 + y1) / 2, rcx = (rect.x0 + rect.x1) / 2, rcy = (rect.y0 + rect.y1) / 2;
    const L = bcx - rcx / s, Tt = bcy + rcy / s;
    return { psi: pose.az + Math.PI, flip, el, roll: ro, ls: Math.log(s), fx: L + W / (2 * s), fy: Tt - H / (2 * s) };
  }
  blend(a, b, t) { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; }

  applyState(st, W, H, e, camera = this.camera) {
    const s = Math.exp(st.ls);
    this.vq.setFromAxisAngle(new T.Vector3(1, 0, 0), st.flip).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), st.psi));
    this.group.quaternion.copy(this.vq);
    this.mouse.setExplode(e);
    this.group.updateMatrixWorld(true);
    // camera basis
    const el = st.el, ro = st.roll;
    const ex0 = new T.Vector3(1, 0, 0), ey0 = new T.Vector3(0, Math.cos(el), -Math.sin(el)), ez = new T.Vector3(0, Math.sin(el), Math.cos(el));
    const ex = ex0.clone().multiplyScalar(Math.cos(ro)).addScaledVector(ey0, Math.sin(ro)), ey = ey0.clone().multiplyScalar(Math.cos(ro)).addScaledVector(ex0, -Math.sin(ro));
    camera.position.copy(ez).multiplyScalar(50); camera.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(ex, ey, ez));
    camera.left = st.fx - W / (2 * s); camera.right = st.fx + W / (2 * s); camera.top = st.fy + H / (2 * s); camera.bottom = st.fy - H / (2 * s); camera.near = 1; camera.far = 120;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    // floor + contact shadow follow the lowest point of the posed product
    const n = this.mouse.fillPoints(this.mouse.allNames, e, this.buf);
    const qi = this.vq.clone().invert(), ux = new T.Vector3(1, 0, 0).applyQuaternion(qi), uy = new T.Vector3(0, 1, 0).applyQuaternion(qi), uz = new T.Vector3(0, 0, 1).applyQuaternion(qi), B = this.buf;
    let lo = Infinity, xa = Infinity, xb = -Infinity, za = Infinity, zb = -Infinity;
    for (let k = 0; k < n; k += 3) { const X = B[k], Y = B[k + 1], Z = B[k + 2], wy = X * uy.x + Y * uy.y + Z * uy.z; if (wy < lo) lo = wy; }
    for (let k = 0; k < n; k += 3) { const X = B[k], Y = B[k + 1], Z = B[k + 2], wy = X * uy.x + Y * uy.y + Z * uy.z; if (wy < lo + .6) { const wx = X * ux.x + Y * ux.y + Z * ux.z, wz = X * uz.x + Y * uz.y + Z * uz.z; if (wx < xa) xa = wx; if (wx > xb) xb = wx; if (wz < za) za = wz; if (wz > zb) zb = wz; } }
    this.floor.position.y = lo - .02; this.blob.position.set((xa + xb) / 2, lo - .015, (za + zb) / 2);
    const bw = (xb - xa) * 1.18 + 1.2, bd = (zb - za) * 1.18 + 1.2, fade = 1 - .75 * smooth(e, 0, .5), tn = this.rigTone || 0;
    this.blob.scale.set(bw, bd, 1); this.blob.material.opacity = (.46 + .2 * tn) * fade;
    this.blob2.position.set((xa + xb) / 2, lo - .012, (za + zb) / 2); this.blob2.scale.set((xb - xa) * .86 + .5, (zb - za) * .8 + .5, 1); this.blob2.material.opacity = (.34 + .3 * tn) * fade;
    const pr = Math.max(xb - xa, zb - za) * 5.2 + 10; this.pool.position.set((xa + xb) / 2 + (xb - xa) * .06, lo - .03, (za + zb) / 2 - 2.4); this.pool.scale.set(pr, pr * .92, 1);
    this.camState = { ex, ey, ez, s, W, H, fx: st.fx, fy: st.fy };
  }
  project(world, out = { x: 0, y: 0 }) {
    const c = this.camState; if (!c) return out;
    out.x = (world.dot(c.ex) - (c.fx - c.W / (2 * c.s))) * c.s; out.y = ((c.fy + c.H / (2 * c.s)) - world.dot(c.ey)) * c.s; return out;
  }
  hotspotScreen() {
    const out = [], p = new T.Vector3(), nrm = new T.Vector3(), q = new T.Quaternion();
    for (const h of HOTSPOTS) {
      const a = this.mouse.anchors[h.anchor]; a.getWorldPosition(p); a.getWorldQuaternion(q);
      nrm.copy(a.userData.normal).applyQuaternion(q); const facing = nrm.dot(this.camState.ez);
      const s = this.project(p, {}); out.push({ id: h.id, x: s.x, y: s.y, facing });
    }
    return out;
  }

  // hero only: click/tap on the real click plates or wheel to depress them briefly
  pickPart(e) {
    const r = this.canvas.getBoundingClientRect(); if (!r.width) return null;
    this.ray = this.ray || new T.Raycaster(); this.ndc = this.ndc || new T.Vector2();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hit = this.ray.intersectObject(this.mouse.root, true).find(h => h.object.visible);
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      const n = o.name || '';
      const part = n === 'Left click plate' ? 'l' : n === 'Right click plate' ? 'r' : n === 'wheel' ? 'w' : n === 'Thumb button (forward)' ? 'a' : n === 'Thumb button (back)' ? 'b' : null;
      if (part) return part;
      if (o === this.mouse.root) break;
    }
    return null;
  }
  tapPart(e) { const part = this.pickPart(e); if (part) this.pressTap(part); }
  // hero only: turn the wheel with the mouse wheel while hovering it (the page keeps scrolling normally)
  wheelOver(e) {
    if (this.index !== 0 || this.current >= .3 || this.captureBusy || e.ctrlKey) return;
    if (this.pickPart(e) !== 'w') return;
    const d = clamp(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, -120, 120);
    this.wheelAngle += d * .014; this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
  }
  pressTap(part) {
    const mkp = () => ({ x: 0, v: 0, held: false, t: 0 }), tp = this.tapState = this.tapState || { l: mkp(), r: mkp(), w: mkp(), a: mkp(), b: mkp() };
    const p = tp[part]; if (p.held) return;
    p.held = true; p.t = 0; this.tapDown = part; if (part === 'w') this.wheelAngle += .26; this.dirty = Math.max(this.dirty, 2);
    this.clickSound(part, true);
  }
  releaseTap() {
    const tp = this.tapState; if (!tp) return;
    for (const k of ['l', 'r', 'w', 'a', 'b']) if (tp[k].held) tp[k].release = true;
    this.tapDown = null; this.dirty = Math.max(this.dirty, 2);
  }
  // Synthesised once (no files, no autoplay): created on the first user gesture.
  unlockAudio() {
    if (this.audio) { if (this.audio.ctx.state === 'suspended') this.audio.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    let ctx; try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const sr = ctx.sampleRate, mk = (dur, f) => { const n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = Math.random() * 2 - 1, hp = w - last; last = w; d[i] = f(t, hp); } const fade = Math.floor(sr * .002); for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade; return b; };
    const down = mk(.05, (t, hp) => hp * Math.exp(-t / .0035) * .55 + Math.sin(2 * Math.PI * 1500 * t) * Math.exp(-t / .004) * .25 + Math.sin(2 * Math.PI * 170 * t) * Math.exp(-t / .012) * .5);
    const up = mk(.035, (t, hp) => hp * Math.exp(-t / .0025) * .4 + Math.sin(2 * Math.PI * 2100 * t) * Math.exp(-t / .003) * .2 + Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t / .008) * .2);
    const tick = mk(.04, (t, hp) => hp * Math.exp(-t / .0025) * .05 + Math.sin(2 * Math.PI * 620 * t) * Math.exp(-t / .006) * .2 + Math.sin(2 * Math.PI * 240 * t) * Math.exp(-t / .012) * .22);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = .001; comp.release.value = .06;
    const master = ctx.createGain(); master.gain.value = .55; comp.connect(master); master.connect(ctx.destination);
    this.audio = { ctx, down, up, tick, comp, last: 0, lastTick: 0 };
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  scrollSpin(d) { this.wheelAngle += clamp(d, -200, 200) * .012; this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1); }
  setMuted(v) { this.muted = v; }
  tickSound() {
    const a = this.audio; if (this.muted || !a || a.ctx.state !== 'running') return;
    const now = a.ctx.currentTime; if (now - a.lastTick < .05) return; a.lastTick = now;
    const src = a.ctx.createBufferSource(), g = a.ctx.createGain();
    src.buffer = a.tick; src.playbackRate.value = 1 + (Math.random() - .5) * .05; g.gain.value = .3; src.connect(g); g.connect(a.comp); src.start(now);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }
  clickSound(part, isDown) {
    this.unlockAudio(); const a = this.audio; if (this.muted || !a || a.ctx.state !== 'running') return;
    const now = a.ctx.currentTime; if (now - a.last < .018) return; a.last = now;
    const src = a.ctx.createBufferSource(), g = a.ctx.createGain();
    src.buffer = isDown ? a.down : a.up; src.playbackRate.value = (part === 'w' ? .78 : part === 'a' || part === 'b' ? 1.18 : 1) * (1 + (Math.random() - .5) * .06);
    g.gain.value = (isDown ? 1 : .42) * (part === 'w' ? .7 : part === 'a' || part === 'b' ? .75 : 1); src.connect(g); g.connect(a.comp); src.start(now);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }

  // ---- input ---------------------------------------------------------------------------------
  bind() {
    let drag = null;
    const orbitTarget = () => (this.index === 6 ? this.studio : this.viewer);
    this.canvas.addEventListener('pointerdown', e => {
      if (this.index === 0 && this.current < .3 && !this.captureBusy) { this.unlockAudio(); this.tapPart(e); }
      if (this.index !== 3 && this.index !== 6) return;
      const t = orbitTarget(); drag = { x: e.clientX, y: e.clientY, yaw: t.yaw || 0, pitch: t.pitch || 0, type: e.pointerType };
      this.canvas.classList.add('dragging'); if (e.pointerType === 'mouse') this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      const r = this.canvas.getBoundingClientRect(); this.pointer.x = (e.clientX - r.left) / r.width - .5; this.pointer.y = (e.clientY - r.top) / r.height - .5;
      if (!drag) return; const t = orbitTarget();
      t.yaw = drag.yaw + (e.clientX - drag.x) * .0085; if (drag.type === 'mouse') t.pitch = clamp(drag.pitch - (e.clientY - drag.y) * .006, -50 * deg, 50 * deg);
      this.dirty = this.D; this.emit('orbit');
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) this.canvas.addEventListener(ev, () => { this.releaseTap(); drag = null; this.canvas.classList.remove('dragging'); });
    this.canvas.addEventListener('keydown', e => {
      if (this.index !== 3) return; const v = this.viewer;
      const map = { ArrowLeft: () => v.yaw -= .12, ArrowRight: () => v.yaw += .12, ArrowUp: () => v.pitch = clamp(v.pitch + .08, -50 * deg, 50 * deg), ArrowDown: () => v.pitch = clamp(v.pitch - .08, -50 * deg, 50 * deg), Home: () => this.resetView() };
      if (map[e.key]) { e.preventDefault(); map[e.key](); this.dirty = this.D; this.emit('orbit'); }
    });
    addEventListener('pointerup', () => this.releaseTap()); addEventListener('pointercancel', () => this.releaseTap()); addEventListener('blur', () => this.releaseTap());
    addEventListener('resize', () => this.resize());
  }
  emit(type) { for (const fn of this.listeners) fn(type); }

  // ---- frame -------------------------------------------------------------------------------------
  tick(now) {
    if (this.captureBusy || !this.visible) return;
    const raw = now - this.previous;
    if (this.lite && this.dirty > 0 && raw > 0 && raw < 500 && !this.dprCap) { this.frameTimes.push(raw); if (this.frameTimes.length >= 40) { const avg = this.frameTimes.reduce((a, b) => a + b, 0) / 40; this.frameTimes.length = 0; if (avg > 30) { this.dprCap = 1; this.resize(); } } }
    const dt = clamp(raw / 1000, .001, this.maxDt); this.previous = now;
    const reduced = this.reduced.matches || this.paused || /[?&]snap/.test(location.search);
    this.mouse.setTime(now / 1000);
    if (!reduced && (this.index === 4 || this.index === 6 || this.index === 0) && now - (this.lastRgb || 0) > 40) { this.lastRgb = now; this.dirty = Math.max(this.dirty, 1); }
    const START = this.mobile ? SHOT_START_MOBILE : SHOT_START, ss0 = START[this.index] ?? .55;
    const target = this.index + (this.mobile ? smooth : smoother)(this.progress, ss0, 1);
    this.current = reduced ? target : damp(this.current, target, this.mobile ? 6 : 4.4, dt);
    // charcoal studio vs. light room: a short dissolve when the shot changes
    const toneT = DARK[Math.min(6, Math.round(this.current))];
    this.syncTone(); const prevTone = this.tone; this.tone = reduced ? toneT : damp(this.tone, toneT, 5.5, dt); if (Math.abs(this.tone - toneT) < .003) this.tone = toneT;
    if (Math.abs(this.tone - this.rigTone) > .002 || (this.tone !== prevTone)) { this.applyRig(this.tone); this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1); this.syncTone(); }
    // exploded assembly: scroll-driven unless the slider has taken over
    let eTarget;
    if (this.assembly !== null) eTarget = this.assembly;
    else if (this.index === 6 || (this.index === 5 && this.progress > .69)) eTarget = this.studioPose().explode ?? 0;
    else eTarget = this.index === 2 ? smooth(this.progress, 0, .36) * (1 - smooth(this.progress, .56, .82)) * .92 : 0;
    const prevE = this.explodeShown; this.explodeShown = reduced ? eTarget : damp(this.explodeShown, eTarget, 7, dt); if (Math.abs(this.explodeShown - eTarget) < 5e-4) this.explodeShown = eTarget;
    if (this.viewer.auto && this.index === 3 && !reduced) { this.viewer.yaw += .42 * dt; this.dirty = Math.min(this.D, 2); this.emit('orbit-tick'); }
    // demos: click plates, thumb buttons (spring back), wheel (gradual deceleration)
    this.runDemos(dt, reduced);
    this.runCable(dt, reduced);
    const a = Math.min(6, Math.floor(this.current)), b = Math.min(6, a + 1), p = smooth(this.current - a);
    const W = this.width, H = this.height;
    const A = this.solve(this.poseFor(a), W, H, this.regionRect(a)), B = a === b || p < .0005 ? A : this.solve(this.poseFor(b), W, H, this.regionRect(b));
    let desired = p < .0005 ? A : this.blend(A, B, p);
    // gentle pointer response on the hero only
    const pw = reduced ? 0 : 1 - smooth(this.current, 0, .6);
    if (pw > 0) { desired = { ...desired, psi: desired.psi + this.pointer.x * .05 * pw, el: desired.el - this.pointer.y * .03 * pw }; }
    // slow, restrained push-in while the hero and controls chapters scroll by
    // (a slow dolly within each shot: rises and settles to zero so it never hops at a cut)
    if (!reduced) { const bump = Math.sin(Math.PI * clamp(this.progress, 0, 1)); desired = { ...desired, ls: desired.ls + (this.mobile ? .02 : [.07, .045, .03, 0, .03, .04, 0][this.index]) * bump * (1 - Math.abs(this.current - this.index)) }; }
    const cur = this.state;
    if (!cur) this.state = { ...desired };
    else {
      const k = reduced ? 1 : 1 - Math.exp(-dt * 5); let moved = 0;
      for (const key in desired) { const d = desired[key] - cur[key]; cur[key] += d * k; moved += Math.abs(d); }
      if (moved > 2e-4) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
    }
    if (Math.abs(prevE - this.explodeShown) > 1e-5 || Math.abs(this.wheelSpeed) > .01 || this.demo) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
    // page backdrop follows the tone of the shot
    if (Math.abs(this.tone - (this.bgT ?? -1)) > .002) { this.bgT = this.tone; const c = paper.clone().lerp(dark, this.tone); document.querySelector('#render-stage').style.background = '#' + c.getHexString(); }
    this.canvas.style.opacity = '1';
    if (this.live) this.dirty = Math.max(this.dirty, 2);
    if (this.dirty <= 0) { this.emit('idle'); return; }
    this.dirty--;
    { const tp = this.tapState; this.mouse.press(this.press.l + (tp ? tp.l.x : 0), this.press.r + (tp ? tp.r.x : 0)); this.mouse.pressWheel(tp ? tp.w.x : 0); this.mouse.pressThumb(this.thumb.a + (tp ? tp.a.x : 0), this.thumb.b + (tp ? tp.b.x : 0)); } this.mouse.spinWheel(this.wheelAngle);
    this.applyState(this.state, W, H, this.explodeShown);
    this.renderer.render(this.scene, this.camera);
    this.emit('frame');
  }
  // Cable: slides in at the end of Materials, seats into the port during Finishes, unplugs and
  // retracts on the way to the Studio. Everything is a function of scroll position, so scrolling
  // back up runs the same motion in reverse.
  runCable(dt, reduced) {
    const S = this.index + this.progress;
    this.cableS = this.cableS === undefined || reduced ? S : damp(this.cableS, S, 6, dt);
    const c = this.cableS, ss = (a, b, x) => smooth(x, a, b);
    const reveal = ss(4.9, 5.3, c) * (1 - ss(5.92, 6.25, c));
    const plug = ss(5.24, 5.64, c) * (1 - ss(5.74, 5.98, c));
    if (this.mouse.cable.update(plug, reveal)) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
    this.cableShown = reveal; this.cablePlug = plug;
    if (this.mouse.cable.setPower(plug * reveal, performance.now() / 1000)) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
  }
  runDemos(dt, reduced) {
    const pr = this.press, th = this.thumb, spring = (x, v, target) => { const f = 480 * (target - x) - 30 * v; v += f * dt; return [x + v * dt, v]; };
    let tl = 0, tr = 0, ta = 0, tb = 0;
    if (this.demo) {
      this.demo.t += dt; const t = this.demo.t, hold = (t0) => (t > t0 && t < t0 + .62) ? 1 : 0;
      if (this.demo.type === 'click') { tl = hold(.15); tr = hold(1.15); } else if (this.demo.type === 'thumb') { ta = hold(.15); tb = hold(1.15); }
      if (t > 2.2) this.demo = null;
    }
    const tp = this.tapState;
    if (tp) {
      const h = Math.min(dt, .033); let live = false;
      for (const k of ['l', 'r', 'w', 'a', 'b']) {
        const p = tp[k]; if (p.held) p.t += dt;
        if (p.held && p.release && p.t >= .07) { p.held = false; p.release = false; this.clickSound(k, false); }
        const target = p.held ? 1 : 0, kk = p.held ? 1400 : 650, c = 2 * Math.sqrt(kk); // critically damped: no bounce
        p.v += (kk * (target - p.x) - c * p.v) * h; p.x += p.v * h; if (p.x < 0) { p.x = 0; p.v = 0; }
        if (p.held || Math.abs(p.x) > .002 || Math.abs(p.v) > .01) live = true; else { p.x = 0; p.v = 0; }
      }
      if (live) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
    }
    [pr.l, pr.lv] = spring(pr.l, pr.lv, tl); [pr.r, pr.rv] = spring(pr.r, pr.rv, tr); [th.a, th.av] = spring(th.a, th.av, ta); [th.b, th.bv] = spring(th.b, th.bv, tb);
    if (Math.abs(pr.l) + Math.abs(pr.r) + Math.abs(th.a) + Math.abs(th.b) + Math.abs(pr.lv) + Math.abs(pr.rv) > .002) this.dirty = Math.max(this.dirty, this.D > 1 ? 2 : 1);
    this.wheelAngle += this.wheelSpeed * dt; { const dn = Math.floor(this.wheelAngle / .2618); if (this.lastDetent !== undefined && dn !== this.lastDetent && this.index <= 1) this.tickSound(); this.lastDetent = dn; } this.wheelSpeed = Math.abs(this.wheelSpeed) < .005 ? 0 : this.wheelSpeed * Math.exp(-dt * (reduced ? 6 : 1.15));
  }

  // ---- export --------------------------------------------------------------------------------------
  // Renders the studio composition at full size with the same lights and materials as the viewer.
  async capture(opts = {}) {
    this.captureBusy = true;
    const r = this.renderer, gl = r.getContext(), saved = { ratio: r.getPixelRatio(), size: r.getSize(new T.Vector2()), press: { ...this.press }, thumb: { ...this.thumb } };
    let promise, meta;
    try {
      const f = STUDIO_FRAMES[opts.frame || this.studio.frame], max = Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      const k = Math.min(1, (opts.maxDim || 4096) / Math.max(f.w, f.h), max / Math.max(f.w, f.h)); const w = Math.round(f.w * k), h = Math.round(f.h * k);
      const pose = opts.pose || this.studioPose(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 120);
      const st = this.solve(pose, w, h, { x0: 0, y0: 0, x1: w, y1: h }, .06, pose.explode ?? 0);
      this.mouse.press(0, 0); this.mouse.pressWheel(0); this.mouse.pressThumb(0, 0); this.mouse.spinWheel(this.wheelAngle);
      this.mouse.cable.root.visible = false; // exports show the product alone
      this.applyRig(0);
      this.applyState(st, w, h, pose.explode ?? 0, cam);
      const bgKey = opts.bg || this.studio.bg, col = STUDIO_BG[bgKey];
      r.setPixelRatio(1); r.setSize(w, h, false);
      if (col) r.setClearColor(col, 1); else r.setClearColor(0x000000, 0);
      r.render(this.scene, cam);
      // snapshot now (same task as the render), encode asynchronously
      promise = new Promise((res, rej) => r.domElement.toBlob(b => b ? res(b) : rej(new Error('The image could not be encoded.')), 'image/png'));
      meta = { width: w, height: h, bg: bgKey };
    } finally {
      // put the live view back immediately so a stretched export frame is never shown
      this.applyRig(this.tone); r.setClearColor(0, 0); r.setPixelRatio(saved.ratio); r.setSize(saved.size.x, saved.size.y, false);
      this.mouse.cable.root.visible = (this.cableShown || 0) > .002;
      this.press = saved.press; this.thumb = saved.thumb; this.captureBusy = false; this.previous = performance.now(); this.dirty = this.D;
      if (this.state) { this.mouse.press(this.press.l, this.press.r); this.mouse.pressThumb(this.thumb.a, this.thumb.b); this.applyState(this.state, this.width, this.height, this.explodeShown); r.render(this.scene, this.camera); }
    }
    const blob = await promise;
    return { blob, ...meta };
  }
  // Small preview renders for the saved-views gallery (same scene, same pipeline).
  async thumbnail(view, size = 360) {
    const res = await this.capture({ pose: view, frame: 'square', bg: 'transparent', maxDim: size });
    return URL.createObjectURL(res.blob);
  }
}
