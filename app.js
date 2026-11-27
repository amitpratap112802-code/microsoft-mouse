import { ProductScene, ANGLES, HOTSPOTS, MATERIALS, STUDIO_VIEWS, STUDIO_FRAMES } from './scene.js?v=ms1';
const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
const iconPaths = {
  arrow: '<path d="M3 9h12m-5-5 5 5-5 5"/>', down: '<path d="M9 3v12m-5-5 5 5 5-5"/>', up: '<path d="M9 15V3m-5 5 5-5 5 5"/>', plus: '<path d="M3 9h12M9 3v12"/>',
  reset: '<path d="M3 7a6 6 0 1 1 0 5M3 2v5h5"/>', download: '<path d="M9 2v9m-4-4 4 4 4-4M3 12v4h12v-4"/>', rotate: '<path d="M15 9a6 6 0 1 1-2-4.5M15 2v4h-4"/>', spinner: '<path d="M9 2a7 7 0 1 0 7 7"/>', check: '<path d="m3 9 4 4 8-8"/>'
};
const icon = n => '<svg viewBox="0 0 18 18" aria-hidden="true">' + iconPaths[n] + '</svg>';
all('svg[data-icon]').forEach(svg => { svg.setAttribute('viewBox', '0 0 18 18'); svg.setAttribute('aria-hidden', 'true'); svg.innerHTML = iconPaths[svg.dataset.icon] || iconPaths.arrow; });
const FIN = {
  platinum: { name: 'Platinum', number: '01' }, black: { name: 'Matte Black', number: '02' },
  sandstone: { name: 'Sandstone', number: '03' }, sage: { name: 'Sage', number: '04' },
  cobalt: { name: 'Cobalt', number: '05' }, poppy: { name: 'Poppy', number: '06' }
};
const FINISH_COUNT = Object.keys(FIN).length;
const BG_LABEL = { transparent: 'transparent background', light: 'light background', dark: 'dark background' };
const ANGLE_LABEL = { front: 'front', three: 'three-quarter', side: 'side', rear: 'rear', under: 'underside' };
let autoFeature = null, scene, finish = 'platinum', selectedFeature = 'click', motionPaused = false, toastTimer, scrollDirty = true, activeHotspot = null;
const studio = { viewId: 'signature', angle: null, bg: 'transparent', frame: 'square', turned: false };
history.scrollRestoration = 'manual';
addEventListener('pageshow', () => { const target = location.hash && document.getElementById(location.hash.slice(1)); if (target) target.scrollIntoView({ behavior: 'instant' }); });
const chapters = all('.chapter'), rail = all('.chapter-rail a'), reduceMotion = matchMedia('(prefers-reduced-motion:reduce)');
let offsets = [];
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }

// ---------- layout + scroll ----------
function measure(ch, head) {
  const inner = ch.querySelector('.chapter-inner'), ir = inner.getBoundingClientRect();
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  const copy = vis(ch.querySelector('.copy'));
  const tops = [...ch.querySelectorAll('.dock, .hero-bottom, .views, .viewer-toolbar, .hotspot-card')].map(vis).filter(Boolean).map(r => r.top - ir.top);
  return { top: head + (copy ? copy.bottom - ir.top : 0) + 12, bottom: head + (tops.length ? Math.min(...tops) : ir.height) - 10 };
}
function layout() {
  const header = $('.header').offsetHeight;
  offsets = chapters.map((chapter, i) => ({ start: i ? chapter.offsetTop - header : 0, height: chapter.offsetHeight }));
  if (scene) { scene.headerHeight = header; scene.mobileBounds = chapters.map(ch => measure(ch, header)); positionFrame(); scene.dirty = 6; }
  scrollDirty = true;
}
let lastY = scrollY, logoShown = false;
function updateScroll() {
  const y = scrollY; if (scene && lastY !== y) { const idx = offsets.length ? (y < (offsets[2]?.start ?? 1e9) - 24 ? 1 : 2) : 1; if (idx === 1) scene.scrollSpin(y - lastY); } lastY = y; let index = 0; for (let i = 0; i < offsets.length; i++) if (y >= offsets[i].start - 24) index = i;
  const end = offsets[index + 1]?.start ?? offsets[index].start + offsets[index].height, p = Math.min(1, Math.max(0, (y - offsets[index].start) / (end - offsets[index].start)));
  if (index === 1 && !scene?.mobile) { const f = p < .3 ? 'click' : p < .56 ? 'wheel' : 'thumb'; if (f !== autoFeature) { autoFeature = f; if (f !== selectedFeature) feature(f); } } else if (index !== 1) autoFeature = null;
  if (index === 4 && !scene?.mobile) { if (p > .45 && !logoShown) { logoShown = true; material('logo'); } } else if (index !== 4) logoShown = false;
  scene?.setScroll(index, p); rail.forEach((a, i) => a.setAttribute('aria-current', String(index === i)));
  document.body.classList.toggle('is-dark', index === 5); document.body.classList.toggle('is-studio', index === 6);
  $('#mobile-chapter').textContent = String(index + 1).padStart(2, '0') + ' / 07';
  $('.chapter-rail').classList.toggle('at-end', $('footer').getBoundingClientRect().top < innerHeight * .75);
  scrollDirty = false;
}

// ---------- tabs (controls + materials) ----------
function wireTabs(selector, key, select) {
  const tabs = all(selector);
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => select(b.dataset[key]));
    b.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return; e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1) + tabs.length) % tabs.length;
      select(tabs[n].dataset[key], true);
    });
  });
  return tabs;
}
const featureCopy = { click: 'Two sculpted plates with a quiet, precise click — rated to 10 million presses.', wheel: 'A metal-core wheel with 24 detents per turn. Tilt it sideways for horizontal scroll.', thumb: 'Two side buttons for back and forward, sitting right under your thumb.' };
const featureTabs = wireTabs('[data-feature]', 'feature', (name, focus) => feature(name, focus));
function feature(name, focus = false) {
  selectedFeature = name; scene?.setFeature(name); $('#feature-text').textContent = featureCopy[name]; $('#feature-description').setAttribute('aria-labelledby', 'feature-' + name);
  $('#try-control').innerHTML = (name === 'wheel' ? 'Turn the wheel' : name === 'thumb' ? 'Press a side button' : 'Try the click') + icon('arrow');
  featureTabs.forEach(b => { b.setAttribute('aria-selected', String(b.dataset.feature === name)); b.tabIndex = b.dataset.feature === name ? 0 : -1; if (focus && b.dataset.feature === name) b.focus(); });
}
$('#try-control').addEventListener('click', () => { scene?.tryControl(); toast(selectedFeature === 'wheel' ? 'Wheel turned' : selectedFeature === 'thumb' ? 'Side buttons pressed' : 'Primary buttons pressed'); });
const materialTabs = wireTabs('[data-material]', 'material', (id, focus) => material(id, focus));
function material(id, focus = false) {
  const m = MATERIALS.find(x => x.id === id); scene?.setMaterial(id); $('#material-text').textContent = m.text; $('#material-panel').setAttribute('aria-labelledby', 'material-' + id);
  materialTabs.forEach(b => { b.setAttribute('aria-selected', String(b.dataset.material === id)); b.tabIndex = b.dataset.material === id ? 0 : -1; if (focus && b.dataset.material === id) b.focus(); });
}

// ---------- assembly slider ----------
const range = $('#assembly-range'), release = $('#assembly-release');
range.addEventListener('input', () => { const v = +range.value; scene?.setAssembly(v / 100); release.hidden = false; setPercent(v); });
release.addEventListener('click', () => { scene?.setAssembly(null); release.hidden = true; syncAssembly(true); });
function setPercent(v) { $('#explode-percent').textContent = v + '%'; range.setAttribute('aria-valuetext', v === 0 ? 'Assembled' : v >= 99 ? 'Fully exploded' : v + '% exploded'); }
function syncAssembly(force) {
  if (!scene) return; if (scene.assembly !== null && !force) return;
  const v = Math.round(scene.explodeShown * 100); if (+range.value !== v) range.value = v; setPercent(v);
  const e = scene.explodeShown, on = (n, c) => $('[data-part=' + n + ']')?.classList.toggle('active', c);
  on('shell', e > .12); on('wheel', e > .3); on('board', e > .5); on('base', e > .88);
}

// ---------- viewer toolbar + hotspots ----------
const presetButtons = all('[data-preset]'), autoBtn = $('#auto-rotate'), card = $('#hotspot-card'), layer = $('#hotspots');
function pressPreset(name) { presetButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === name))); }
presetButtons.forEach(b => b.addEventListener('click', () => { closeHotspot(true); scene?.setPreset(b.dataset.preset); pressPreset(b.dataset.preset); }));
autoBtn.addEventListener('click', () => { const on = autoBtn.getAttribute('aria-pressed') !== 'true'; autoBtn.setAttribute('aria-pressed', String(on)); scene?.setAuto(on); });
$('#reset-view').addEventListener('click', () => { closeHotspot(true); scene?.resetView(); pressPreset('under'); autoBtn.setAttribute('aria-pressed', 'false'); toast('Underside view restored'); });
$('.viewer-toolbar').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const items = all('.viewer-toolbar button'), i = items.indexOf(document.activeElement); if (i < 0) return;
  e.preventDefault(); items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length].focus();
});
const hotspotEls = HOTSPOTS.map(h => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'hotspot'; b.setAttribute('aria-label', h.title); b.setAttribute('aria-pressed', 'false'); b.dataset.hidden = 'true'; b.tabIndex = -1;
  b.innerHTML = '<span class="hotspot-label">' + h.title + '</span>'; b.addEventListener('click', () => (activeHotspot === h.id ? closeHotspot() : openHotspot(h.id))); layer.append(b); return { h, el: b };
});
function openHotspot(id) {
  const h = HOTSPOTS.find(x => x.id === id); activeHotspot = id; scene?.focusHotspot(id); pressPreset(null);
  $('#hotspot-title').textContent = h.title; $('#hotspot-text').textContent = h.text; card.hidden = false;
  hotspotEls.forEach(x => x.el.setAttribute('aria-pressed', String(x.h.id === id))); requestAnimationFrame(layout);
}
function closeHotspot(silent) {
  if (!activeHotspot && card.hidden) return; activeHotspot = null; card.hidden = true; hotspotEls.forEach(x => x.el.setAttribute('aria-pressed', 'false'));
  if (!silent) { scene?.focusHotspot(null); pressPreset(scene?.viewer.preset); } requestAnimationFrame(layout);
}
$('#hotspot-close').addEventListener('click', () => closeHotspot());
addEventListener('keydown', e => { if (e.key === 'Escape' && activeHotspot) closeHotspot(); });
function updateHotspots() {
  if (!scene) return; const settled = scene.index === 3 && Math.abs(scene.current - 3) < .03;
  layer.dataset.state = settled ? 'shown' : 'hidden'; if (!settled) { hotspotEls.forEach(x => { x.el.tabIndex = -1; }); return; }
  const pos = scene.hotspotScreen(), W = innerWidth, H = innerHeight, head = scene.headerHeight || 64, placed = [];
  const order = pos.map((p, i) => ({ p, i })).sort((a, b) => (hotspotEls[b.i].h.id === activeHotspot) - (hotspotEls[a.i].h.id === activeHotspot));
  for (const { p, i } of order) {
    const x = hotspotEls[i], active = x.h.id === activeHotspot;
    let show = p.facing > .2 && p.x > 24 && p.x < W - 24 && p.y > head + 16 && p.y < H - 70;
    if (show && !active && placed.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 34)) show = false;
    if (show) placed.push(p);
    x.el.dataset.hidden = String(!show); x.el.tabIndex = show ? 0 : -1; x.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0)'; x.el.classList.toggle('flip', p.x > W * .7);
  }
}

// ---------- finish ----------
function chooseFinish(value) {
  finish = value; scene?.setFinish(value); const f = FIN[value];
  $('#finish-label').textContent = f.name; $('#finish-number').textContent = f.number + ' / ' + String(FINISH_COUNT).padStart(2, '0'); $('#chosen-finish').textContent = f.name;
  all('[name=finish]').forEach(i => { i.checked = i.value === value; });
  all('[data-finish]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.finish === value)));
  try { localStorage.setItem('ms-mouse-finish', value); } catch {}
  if (thumbsReady) queueThumbs();
}
all('[name=finish]').forEach(input => input.addEventListener('change', () => chooseFinish(input.value)));
all('[data-finish]').forEach(b => b.addEventListener('click', () => chooseFinish(b.dataset.finish)));
all('[data-finish]').forEach((b, i, list) => b.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { e.preventDefault(); const n = list[(i + (/Right|Down/.test(e.key) ? 1 : -1) + list.length) % list.length]; n.focus(); chooseFinish(n.dataset.finish); } }));

// ---------- image studio ----------
const frameEl = $('#studio-frame'), note = $('#save-note');
function positionFrame() {
  if (!scene) return; const r = scene.frameRect();
  frameEl.style.left = r.x0 + 'px'; frameEl.style.top = r.y0 + 'px'; frameEl.style.width = (r.x1 - r.x0) + 'px'; frameEl.style.height = (r.y1 - r.y0) + 'px';
  frameEl.className = 'bg-' + studio.bg;
}
function studioLabel() { const base = studio.viewId ? STUDIO_VIEWS.find(v => v.id === studio.viewId).label.toLowerCase() + ' view' : ANGLE_LABEL[studio.angle] + ' angle'; return base + (studio.turned ? ', turned' : ''); }
function describe() { const f = STUDIO_FRAMES[studio.frame]; note.className = 'save-note'; note.textContent = f.w + ' × ' + f.h + ' px · ' + BG_LABEL[studio.bg] + ' · ' + studioLabel(); }
function syncStudioUI() {
  all('[data-angle]').forEach(b => b.setAttribute('aria-pressed', String(!studio.viewId && b.dataset.angle === studio.angle)));
  all('[data-bg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bg === studio.bg)));
  all('[data-frame]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.frame === studio.frame)));
  all('.view-card').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === studio.viewId)));
  positionFrame(); describe();
}
all('[data-angle]').forEach(b => b.addEventListener('click', () => { studio.viewId = null; studio.turned = false; studio.angle = b.dataset.angle; scene?.setStudio({ viewId: null, view: { ...ANGLES[studio.angle], roll: 0, fit: { groups: null } }, yaw: 0, pitch: 0 }); syncStudioUI(); }));
all('[data-bg]').forEach(b => b.addEventListener('click', () => { studio.bg = b.dataset.bg; scene?.setStudio({ bg: studio.bg }); syncStudioUI(); }));
all('[data-frame]').forEach(b => b.addEventListener('click', () => { studio.frame = b.dataset.frame; scene?.setStudio({ frame: studio.frame }); syncStudioUI(); }));
$('#adjust-shot').addEventListener('click', () => { const open = $('#adjust-shot').getAttribute('aria-expanded') !== 'true'; $('#adjust-shot').setAttribute('aria-expanded', String(open)); $('#shot-panel').hidden = !open; $('#adjust-shot svg').style.transform = open ? 'rotate(45deg)' : ''; requestAnimationFrame(layout); });
const viewsRow = $('.views-row'), thumbUrls = {};
STUDIO_VIEWS.forEach(v => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'view-card'; b.dataset.view = v.id; b.setAttribute('aria-pressed', String(v.id === studio.viewId));
  b.innerHTML = '<span class="thumb"><img alt="" width="84" height="68" decoding="async"></span><span>' + v.label + '</span>'; b.setAttribute('aria-label', v.label + ' view');
  b.addEventListener('click', () => { studio.viewId = v.id; studio.angle = null; studio.turned = false; scene?.setStudio({ viewId: v.id, view: v.view, yaw: 0, pitch: 0 }); syncStudioUI(); }); viewsRow.append(b);
});
// serialised renders so previews and exports never overlap
let renderQueue = Promise.resolve(), thumbsReady = false, thumbTimer;
function queueThumbs() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => {
    renderQueue = renderQueue.then(async () => {
      for (const v of STUDIO_VIEWS) {
        try { const url = await scene.thumbnail(v.view); const img = viewsRow.querySelector('[data-view=' + v.id + '] img'); if (img) { if (thumbUrls[v.id]) URL.revokeObjectURL(thumbUrls[v.id]); thumbUrls[v.id] = url; img.src = url; } } catch (err) { console.warn('preview failed', err); }
        await new Promise(r => setTimeout(r, 30));
      }
      thumbsReady = true;
    });
  }, 250);
}
$('#save-image').addEventListener('click', () => {
  if (!scene) return; const button = $('#save-image'), label = 'Save PNG';
  button.classList.add('is-busy'); button.setAttribute('aria-busy', 'true'); button.innerHTML = 'Rendering…' + icon('spinner'); note.className = 'save-note'; note.textContent = 'Rendering your ' + FIN[finish].name + ' mouse…';
  renderQueue = renderQueue.then(async () => {
    try {
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
      const res = await scene.capture(); if (!res.blob || res.blob.size < 1000) throw new Error('The render came back empty.');
      const url = URL.createObjectURL(res.blob), a = document.createElement('a'); a.href = url; a.download = ['Microsoft-Mouse', finish, studio.viewId || studio.angle, studio.frame, studio.bg].join('-') + '.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      note.className = 'save-note is-ok'; note.textContent = 'Saved ' + res.width + ' × ' + res.height + ' px PNG · ' + FIN[finish].name + ' · ' + BG_LABEL[studio.bg]; toast('Image saved: ' + res.width + ' × ' + res.height + ' px'); window.__lastExport = { width: res.width, height: res.height, bytes: res.blob.size, bg: res.bg, name: a.download };
    } catch (error) {
      console.error(error); note.className = 'save-note is-error'; note.textContent = 'The image could not be saved. ' + (error.message || '') + ' Try again.';
    } finally { button.classList.remove('is-busy'); button.removeAttribute('aria-busy'); button.innerHTML = label + icon('download'); }
  });
});

// ---------- motion toggle + events ----------
$('#motion-toggle').addEventListener('click', () => { motionPaused = !motionPaused; scene?.setPaused(motionPaused); $('#motion-toggle').textContent = motionPaused ? 'Resume motion' : 'Pause motion'; $('#motion-toggle').setAttribute('aria-pressed', String(motionPaused)); });
addEventListener('resize', () => { layout(); });
addEventListener('scroll', () => { scrollDirty = true; }, { passive: true });
function tick() { if (scrollDirty) updateScroll(); requestAnimationFrame(tick); }
layout(); tick();
try { const saved = localStorage.getItem('ms-mouse-finish'); if (FIN[saved]) finish = saved; } catch {}
feature('click'); material('shell'); syncStudioUI();
try {
  await document.fonts.ready;
  scene = new ProductScene($('#product-canvas')); window.MS_MOUSE = scene;
  scene.on(type => {
    if (type === 'frame' || type === 'orbit-tick') { updateHotspots(); syncAssembly(); }
    if (type === 'orbit') { if (scene.index === 6) { studio.turned = true; describe(); } else pressPreset(null); }
    if (type === 'assembly-release') { release.hidden = true; }
  });
  scene.on(function once(type) { if (type === 'frame') { $('#loading').hidden = true; scene.listeners.delete(once); } });
  scene.setStudio({ viewId: studio.viewId, view: STUDIO_VIEWS[0].view, bg: studio.bg, frame: studio.frame });
  chooseFinish(finish); feature('click'); material('shell'); layout(); updateScroll(); pressPreset('under');
  if (!/nothumbs/.test(location.search)) setTimeout(() => queueThumbs(), 900);
} catch (error) { console.error(error); $('#loading').hidden = true; $('#render-error').hidden = false; $('#save-image').disabled = true; }

// ---------- sound on/off ----------
{
  let muted = false; const b = document.getElementById('sound-toggle');
  const icons = { on: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>', off: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>' };
  const sync = () => { b.innerHTML = muted ? icons.off : icons.on; b.setAttribute('aria-pressed', String(muted)); b.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); b.title = muted ? 'Sound off' : 'Sound on'; };
  b.addEventListener('click', () => { muted = !muted; scene?.setMuted(muted); sync(); }); sync();
  addEventListener('pointerdown', () => scene?.unlockAudio(), { passive: true });
  addEventListener('keydown', () => scene?.unlockAudio(), { passive: true });
}
