/* Microsoft Mouse — extras: compare strip, buy sync, button mapping */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function toast(text) {
    var t = $('#toast'); if (!t) return;
    t.textContent = text; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  /* ---------------- compare strip ---------------- */
  var row = $('#compare-row');
  var inputs = all('#finish input[name=finish]');
  var cards = [];

  if (row && inputs.length) {
    inputs.forEach(function (input) {
      var label = input.parentElement.textContent.trim();
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'compare-card';
      b.setAttribute('aria-pressed', String(input.checked));
      b.setAttribute('aria-label', label + ' finish');
      b.innerHTML = '<span class="thumb"><span class="swatch ' + input.value + '"></span><img alt="" width="54" height="42" decoding="async"></span><span>' + label + '</span>';
      b.addEventListener('click', function () { input.click(); });
      row.appendChild(b);
      cards.push({ key: input.value, el: b, img: b.querySelector('img'), input: input });
    });

    document.addEventListener('change', function (e) {
      if (e.target && e.target.name === 'finish') {
        cards.forEach(function (c) { c.el.setAttribute('aria-pressed', String(c.input.checked)); });
      }
    });

    var drawn = false;
    function renderThumbs() {
      if (drawn) return;
      var scene = window.MS_MOUSE;
      if (!scene || !scene.thumbnail) { setTimeout(renderThumbs, 900); return; }
      drawn = true;
      if (scene.lite) return;
      var view = { az: -38 * Math.PI / 180, el: 27 * Math.PI / 180, flip: 0, fit: { groups: null } };
      var saved = scene.finish;
      var queue = Promise.resolve();
      cards.forEach(function (card, i) {
        queue = queue.then(function () {
          scene.setFinish(card.key);
          return scene.thumbnail(view, 240).then(function (url) {
            card.img.src = url;
            card.el.classList.add('has-thumb');
          }).catch(function () {});
        }).then(function () { return new Promise(function (r) { setTimeout(r, 90); }); });
      });
      queue.then(function () { scene.setFinish(saved); });
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { renderThumbs(); io.disconnect(); } });
      }, { rootMargin: '200px' });
      io.observe(row);
    } else {
      setTimeout(renderThumbs, 2500);
    }
  }

  /* ---------------- keep chrome light over the specs band ---------------- */
  var band = $('#specs'), rail = document.querySelector('.chapter-rail');
  if (band && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        document.body.classList.toggle('at-specs', en.isIntersecting);
        if (rail) rail.classList.toggle('rail-hidden', en.isIntersecting);
      });
    }, { threshold: 0.12 }).observe(band);
  }

  /* ---------------- buy card follows the chosen finish ---------------- */
  var chosen = $('#chosen-finish'), buy = $('#buy-finish');
  if (chosen && buy) {
    var sync = function () { buy.textContent = chosen.textContent; };
    sync();
    new MutationObserver(sync).observe(chosen, { childList: true, characterData: true, subtree: true });
  }

  /* ---------------- side-button mapping ---------------- */
  var a = $('#map-a'), b = $('#map-b'), KEY = 'ms-mouse-mapping';
  function defaults() { return { a: 'Back', b: 'Forward' }; }
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || defaults(); } catch (e) { return defaults(); }
  }
  function apply(map) {
    if (a) a.value = map.a;
    if (b) b.value = map.b;
  }
  if (a && b) {
    apply(read());
    var save = $('#map-save'), reset = $('#map-reset');
    if (save) save.addEventListener('click', function () {
      var map = { a: a.value, b: b.value };
      try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {}
      toast('Mapping saved — upper ' + a.value + ', lower ' + b.value);
    });
    if (reset) reset.addEventListener('click', function () {
      var d = defaults(); apply(d);
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
      toast('Mapping reset to Back and Forward');
    });
  }
})();
