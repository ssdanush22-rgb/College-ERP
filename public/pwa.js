// Makes the website installable (PC + phone) with Google Play, App Store & Windows install area.
(function () {
  var h = document.head;
  function add(t, a) { var e = document.createElement(t); for (var k in a) e.setAttribute(k, a[k]); h.appendChild(e); }
  if (!document.querySelector('link[rel=manifest]')) add('link', { rel: 'manifest', href: '/manifest.json' });
  add('link', { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'College ERP' });
  add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost'))
    addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });

  var standalone = matchMedia('(display-mode:standalone)').matches || navigator.standalone;

  var ICONS = {
    play: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<path fill="#00d2ff" d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2l-.1.1z"/>' +
      '<path fill="#00f076" d="M16.1 15.6l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2.1-.1-.1z"/>' +
      '<path fill="#ff3a44" d="M16.2 15.5L13 12.3 3.6 21.7c.3.4.9.4 1.6 0l11-6.2z"/>' +
      '<path fill="#ffc900" d="M16.2 8.5L5.2 2.3c-.7-.4-1.3-.3-1.6 0L13 11.7l3.2-3.2z"/>' +
      '</svg>',
    apple: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<defs><linearGradient id="asg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs>' +
      '<rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="url(#asg)"/>' +
      '<path fill="#fff" d="M12 5.4l3.9 7.1h1.6a.8.8 0 010 1.6h-.7l.9 1.7a.85.85 0 01-1.5.8L15 14.1H9l-1.2 2.5a.85.85 0 01-1.5-.8l.9-1.7h-.7a.8.8 0 010-1.6h1.6L12 5.4zm0 3.1L9.9 12.5h4.2L12 8.5z"/>' +
      '</svg>',
    windows: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<path fill="#38bdf8" d="M2.5 4.2l8.6-1.2v8.2H2.5V4.2zm9.8-1.4L21.5 1.5v9.7h-9.2V2.8zM2.5 12.5h8.6v8.3l-8.6-1.2v-7.1zm9.8 0h9.2v9.7l-9.2-1.3v-8.4z"/>' +
      '</svg>'
  };

  var dp = null;

  function openGuide(platform) {
    var old = document.getElementById('pwaModal');
    if (old) old.remove();

    var info = {
      play: {
        title: 'Google Play Store · Android',
        icon: ICONS.play,
        badge: 'Android App (PWA)',
        steps: [
          'Open this portal in <b>Google Chrome</b> on your Android phone.',
          'Tap the <b>⋮ Menu</b> at the top-right corner.',
          'Tap <b>Install app</b> or <b>Add to Home screen</b> to get the CampusERP icon.'
        ],
        note: 'Works offline and launches full-screen like a Play Store app.'
      },
      apple: {
        title: 'App Store · iPhone & iPad',
        icon: ICONS.apple,
        badge: 'iOS Home Screen App',
        steps: [
          'Open this portal in <b>Safari</b> on your iPhone or iPad.',
          'Tap the <b>Share</b> button (<code style="padding:1px 6px;border-radius:6px;background:#ffffff14">□↑</code>) at the bottom.',
          'Scroll down and tap <b>Add to Home Screen</b>, then tap <b>Add</b>.'
        ],
        note: 'Installs directly onto your iOS Home Screen with the JEC app icon.'
      },
      windows: {
        title: 'Windows Downloads · Desktop',
        icon: ICONS.windows,
        badge: 'Windows 10 / 11 App',
        steps: [
          'Open this portal in <b>Microsoft Edge</b> or <b>Google Chrome</b> on Windows.',
          'Click the <b>Install (⊕)</b> icon in the right side of the address bar.',
          'Click <b>Install</b> to pin <b>College ERP</b> to your Desktop & Start Menu.'
        ],
        note: 'Opens in its own standalone window with instant offline cache.'
      }
    }[platform];

    var m = document.createElement('div');
    m.className = 'modal';
    m.id = 'pwaModal';
    m.innerHTML =
      '<div class="sheet pwa-sheet" role="dialog" aria-modal="true">' +
        '<div class="grab"></div>' +
        '<div class="mh">' +
          '<div class="pwa-mhead"><span class="pwa-mico">' + info.icon + '</span><div><h2>' + info.title + '</h2><small class="pwa-mbadge">' + info.badge + '</small></div></div>' +
          '<button class="iconbtn" id="pwaMx" aria-label="Close">✕</button>' +
        '</div>' +
        '<ol class="pwa-steps">' + info.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' +
        '<p class="pwa-mnote">' + info.note + '</p>' +
        '<div class="mf">' +
          (dp ? '<button type="button" class="btn btn-sm" id="pwaNow">⬇ Install Now</button>' : '') +
          '<button type="button" class="btn btn-ghost btn-sm" id="pwaDone">Got it</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);
    document.body.classList.add('lock');

    function close() { m.remove(); document.body.classList.remove('lock'); }
    m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
    m.querySelector('#pwaMx').addEventListener('click', close);
    m.querySelector('#pwaDone').addEventListener('click', close);
    var nowBtn = m.querySelector('#pwaNow');
    if (nowBtn) {
      nowBtn.addEventListener('click', function () {
        if (!dp) return;
        dp.prompt();
        dp.userChoice.then(function () { dp = null; close(); mountAll(); });
      });
    }
  }

  function handlePlatformClick(platform) {
    if ((platform === 'play' || platform === 'windows') && dp) {
      dp.prompt();
      dp.userChoice.then(function () {
        dp = null;
        var b = document.getElementById('pwaBtn');
        if (b) b.remove();
        mountAll();
      });
      return;
    }
    openGuide(platform);
  }

  function renderArea(host) {
    host.dataset.pwaMounted = '1';
    host.classList.add('pwa-area');
    var statusText = standalone ? 'App Installed' : (dp ? '1-Click Ready' : 'Get the App');
    host.innerHTML =
      '<div class="pwa-head">' +
        '<span class="pwa-title">📲 Installation &amp; Downloads</span>' +
        '<span class="pwa-status">' + statusText + '</span>' +
      '</div>' +
      '<div class="pwa-stores">' +
        '<button type="button" class="pwa-store" data-platform="play" title="Install on Android (Google Play)">' +
          '<span class="pwa-ico">' + ICONS.play + '</span>' +
          '<span class="pwa-txt"><small>GET IT ON</small><b>Google Play</b></span>' +
        '</button>' +
        '<button type="button" class="pwa-store" data-platform="apple" title="Install on iPhone / iPad (App Store)">' +
          '<span class="pwa-ico">' + ICONS.apple + '</span>' +
          '<span class="pwa-txt"><small>INSTALL ON</small><b>App Store</b></span>' +
        '</button>' +
        '<button type="button" class="pwa-store" data-platform="windows" title="Download / Install for Windows PC">' +
          '<span class="pwa-ico">' + ICONS.windows + '</span>' +
          '<span class="pwa-txt"><small>DOWNLOAD FOR</small><b>Windows</b></span>' +
        '</button>' +
      '</div>';

    host.querySelectorAll('.pwa-store').forEach(function (b) {
      b.addEventListener('click', function () { handlePlatformClick(b.dataset.platform); });
    });
  }

  function mountAll() {
    document.querySelectorAll('[data-pwa-area]').forEach(function (el) {
      renderArea(el);
    });
  }
  window.mountPwaArea = mountAll;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
  new MutationObserver(function () {
    document.querySelectorAll('[data-pwa-area]:not([data-pwa-mounted])').forEach(renderArea);
  }).observe(document.documentElement, { childList: true, subtree: true });

  if (standalone) return;

  function showFloatBtn(label, fn) {
    if (document.querySelector('.app') || document.getElementById('pwaBtn')) return;
    var b = document.createElement('button');
    b.id = 'pwaBtn';
    b.innerHTML = '<span class="pwa-mini-icons">' + ICONS.play + ICONS.apple + ICONS.windows + '</span><span>' + label + '</span>';
    b.onclick = function () { fn(b); };
    document.body.appendChild(b);
  }

  addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    dp = e;
    mountAll();
    showFloatBtn('Install App', function (b) {
      dp.prompt();
      dp.userChoice.then(function () { b.remove(); dp = null; mountAll(); });
    });
  });

  addEventListener('appinstalled', function () {
    standalone = true;
    var b = document.getElementById('pwaBtn');
    if (b) b.remove();
    mountAll();
  });

  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    addEventListener('load', function () {
      setTimeout(function () {
        showFloatBtn('Install App', function () { openGuide('apple'); });
      }, 2500);
    });
  }
})();
