(function () {
  var host = document.querySelector('.mobile-nav-host');
  if (!host) return;
  var trigger = host.querySelector('button');
  if (!trigger) return;

  var sheet = null;

  function close() {
    if (!sheet) return;
    sheet.remove();
    sheet = null;
    trigger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  function open() {
    if (sheet) return;
    sheet = document.createElement('div');
    sheet.id = 'mobile-nav-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:55', 'padding:22px var(--gutter) 40px',
      'display:flex', 'flex-direction:column', 'gap:4px'
    ].join(';');

    var top = document.createElement('div');
    top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;height:58px';
    var mark = document.createElement('a');
    mark.href = '#product';
    mark.setAttribute('aria-label', 'Microsoft home');
    mark.style.cssText = 'font-size:20px;font-weight:600;letter-spacing:-.02em;display:inline-flex;align-items:center;gap:9px';
    mark.innerHTML = '<span class="ms-logo" aria-hidden="true" style="display:grid;grid-template-columns:repeat(2,9px);grid-template-rows:repeat(2,9px);gap:1.5px"><i style="background:#f25022"></i><i style="background:#7fba00"></i><i style="background:#00a4ef"></i><i style="background:#ffb900"></i></span><span>Microsoft</span>';
    mark.addEventListener('click', close);

    var shut = document.createElement('button');
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Close navigation menu');
    shut.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px';
    shut.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    shut.addEventListener('click', close);

    top.appendChild(mark);
    top.appendChild(shut);
    sheet.appendChild(top);

    var list = document.createElement('nav');
    list.setAttribute('aria-label', 'Mobile');
    list.style.cssText = 'display:flex;flex-direction:column;margin-top:26px';
    [['Product', '#product'], ['Inside', '#inside'], ['Materials', '#materials'], ['Studio', '#studio'], ['Specs', '#specs'], ['Choose finish', '#finish']].forEach(function (item) {
      var a = document.createElement('a');
      a.href = item[1];
      a.textContent = item[0];
      a.style.cssText = 'font-size:30px;line-height:1.5;letter-spacing:-.04em;padding:12px 0;border-bottom:1px solid var(--line);min-height:56px;display:flex;align-items:center';
      a.addEventListener('click', close);
      list.appendChild(a);
    });

    sheet.appendChild(list);
    document.body.appendChild(sheet);
    document.body.style.overflow = 'hidden';
    trigger.setAttribute('aria-expanded', 'true');
    shut.focus();
  }

  trigger.addEventListener('click', function () {
    if (sheet) close(); else open();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth > 760) close();
  });
})();
