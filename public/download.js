// "Get the app" buttons: Google Play, App Store, Windows.
// 1) Put your links in LINKS below. 2) Add  <div id="getapp"></div>  where the buttons should appear
// 3) Add  <script src="download.js"></script>  to the page. Any page can also call  openAppDownload('win'|'play'|'ios')
(function () {
  var LINKS = {
    play: '',        // Google Play page, e.g. 'https://play.google.com/store/apps/details?id=edu.jeppiaar.collegeerp'
    apk: '',         // optional direct Android file, e.g. '/downloads/College-ERP.apk'  (used while Play is not live)
    appStore: '',    // App Store page, e.g. 'https://apps.apple.com/app/idXXXXXXXXXX'
    windows: '/downloads/College-ERP-Setup.exe'   // installer file (or a GitHub Releases link)
  };
  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#34d399" d="M4 3l9 9-9 9z"/><path fill="#5b8cff" d="M4 3l12 7-3 2z"/><path fill="#f6c453" d="M16 14l-3-2 3-2 4 2z"/><path fill="#ff7ab6" d="M4 21l12-7-3-2z"/></svg>',
    ios: '<span style="font-size:22px;line-height:1">🍎</span>',
    win: '<svg viewBox="0 0 24 24" width="22" height="22" fill="#5b8cff"><path d="M3 5.5l8-1.1v7H3zM12 4.3l9-1.3v8.4h-9zM3 12.6h8v7l-8-1.1zM12 12.6h9V21l-9-1.3z"/></svg>'
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var host = document.getElementById('getapp');

  function tile(key, small, big, href, n) {
    return '<a class="ga-b" data-k="' + key + '" style="--n:' + n + '" href="' + (href || '#') + '"' +
      (href && key !== 'win' ? ' target="_blank" rel="noopener"' : '') + '>' + ICON[key] +
      '<span><small>' + small + '</small><b>' + big + '</b></span></a>';
  }
  if (host) {
    host.innerHTML = '<p class="ga-t">Get the app</p><div class="ga-row">' +
      tile('play', 'Get it on', 'Google Play', LINKS.play, 0) +
      tile('ios', 'Download on the', 'App Store', LINKS.appStore, 1) +
      tile('win', 'Download for', 'Windows', '', 2) + '</div>';
    host.addEventListener('click', function (e) {
      var a = e.target.closest('.ga-b'); if (!a) return;
      var k = a.dataset.k;
      if ((k === 'play' && LINKS.play) || (k === 'ios' && LINKS.appStore)) return;   // real store link: let the browser open it
      e.preventDefault(); show(k);
    });
  }

  function steps(list) { return '<ol class="steps"><li>' + list.join('</li><li>') + '</li></ol>'; }
  function btn(href, label, dl) { return '<a class="btn" style="margin-bottom:14px" href="' + href + '"' + (dl ? ' download' : ' target="_blank" rel="noopener"') + '><span>' + label + '</span></a>'; }

  function content(k, installerOk) {
    var site = location.origin;
    if (k === 'win') {
      if (installerOk) return { t: 'Install on Windows', s: 'Takes about 2 minutes. Follow these steps:', h:
        btn(LINKS.windows, '⬇ Download for Windows', true) +
        steps(['Click the <b>Download for Windows</b> button above. Wait for the file <b>College-ERP-Setup.exe</b> to finish downloading.',
          'Open your <b>Downloads</b> folder and double-click <b>College-ERP-Setup.exe</b>.',
          'If Windows says <b>"Windows protected your PC"</b>, click <b>More info</b>, then <b>Run anyway</b>. (This only appears because the app is new.)',
          'Click <b>Install</b> and wait a few seconds. The app opens by itself.',
          'Next time, open <b>College ERP</b> from your Desktop or Start menu.']) +
        '<p class="note2">Prefer no download? Open this site in Chrome or Edge and click the install icon ⊕ at the right end of the address bar.</p>' };
      return { t: 'Install on Windows', s: 'The Windows installer is coming soon. You can already install the app from your browser:', h:
        steps(['Open <b>' + site + '</b> in <b>Microsoft Edge</b> or <b>Google Chrome</b>.',
          'Click the <b>install icon ⊕</b> at the right end of the address bar (or the <b>Install app</b> button on this page).',
          'Click <b>Install</b>.',
          '<b>College ERP</b> now opens in its own window and appears on your Desktop and Start menu.']) };
    }
    if (k === 'play') {
      return { t: 'Install on Android', s: 'Our Google Play page is coming soon. Install the app right now like this:', h:
        (LINKS.apk ? btn(LINKS.apk, '⬇ Download Android app (APK)', true) + steps(['Tap the button above to download the file.', 'Open the downloaded file. If Android asks, allow <b>Install from this source</b>.', 'Tap <b>Install</b>, then <b>Open</b>.']) +
          '<p class="note2"><b>Or install from your browser:</b></p>' : '') +
        steps(['Open <b>' + site + '</b> in <b>Chrome</b> on your phone.', 'Tap the <b>⋮ menu</b> (top right).', 'Tap <b>Install app</b> (or <b>Add to Home screen</b>), then <b>Install</b>.', 'Open <b>College ERP</b> from your home screen.']) };
    }
    return { t: 'Install on iPhone / iPad', s: 'Our App Store page is coming soon. Install the app right now like this:', h:
      steps(['Open <b>' + site + '</b> in <b>Safari</b> (it must be Safari).', 'Tap the <b>Share</b> button (square with an arrow) at the bottom.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. Open <b>College ERP</b> from your home screen.']) };
  }

  function show(k) {
    var go = function (ok) {
      var c = content(k, ok), m = document.createElement('div');
      m.className = 'modal'; m.id = 'dlm';
      m.innerHTML = '<div class="sheet"><div class="grab"></div><div class="mh"><h2>' + c.t + '</h2><button class="iconbtn" aria-label="Close">✕</button></div><p class="note2" style="margin-bottom:6px">' + c.s + '</p>' + c.h + '</div>';
      function close() { m.remove(); document.body.classList.remove('lock'); document.removeEventListener('keydown', esc); }
      function esc(e) { if (e.key === 'Escape') close(); }
      m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('.iconbtn')) close(); });
      document.addEventListener('keydown', esc);
      document.body.appendChild(m); document.body.classList.add('lock');
    };
    if (k !== 'win' || !LINKS.windows) return go(false);
    fetch(LINKS.windows, { method: 'HEAD' }).then(function (r) { go(r.ok); }).catch(function () { go(false); });   // only show "download" if the file really exists
  }
  window.openAppDownload = function (k) { show(k || 'win'); };
})();
