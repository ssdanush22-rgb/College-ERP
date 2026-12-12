// Netflix-style cinematic loading intro for College ERP login page
// Uses intro-emblem.png + intro-name.png with 3D vertical spectrum ribbons & light flare
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.remove('intro');
    return;
  }

  // Build full-screen intro overlay immediately so login screen waits behind curtain
  var overlay = document.createElement('div');
  overlay.id = 'introOverlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML =
    '<canvas id="introCanvas"></canvas>' +
    '<div class="intro-glow"></div>' +
    '<div class="intro-stage">' +
      '<div class="intro-emblem-wrap">' +
        '<img class="intro-emblem" src="intro-emblem.png" alt="Jeppiaar Engineering College Emblem">' +
        '<div class="intro-flare"></div>' +
      '</div>' +
      '<div class="intro-name-wrap">' +
        '<img class="intro-name" src="intro-name.png" alt="Jeppiaar Engineering College">' +
      '</div>' +
      '<div class="intro-meta">' +
        '<span class="intro-tag">CAMPUS ERP · CHENNAI</span>' +
        '<div class="intro-bar"><i></i></div>' +
      '</div>' +
    '</div>' +
    '<button type="button" class="intro-skip" id="introSkip">Skip ›</button>';

  function mount() {
    if (!document.body || document.getElementById('introOverlay')) return;
    document.body.appendChild(overlay);
    startSequence();
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);

  // Subtle synthesized Netflix-style "Ta-dum" low cinematic pulse (safe, no external audio file)
  function playTudum() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      if (ctx.state === 'suspended') return; // respect autoplay policy silently
      var now = ctx.currentTime;
      function hit(t, fStart, fEnd, dur, gainVal) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(fStart, t);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(gainVal, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
      }
      hit(now + 0.05, 110, 52, 0.28, 0.22);
      hit(now + 0.24, 150, 48, 0.85, 0.28);
    } catch (e) {}
  }

  function startSequence() {
    var canvas = document.getElementById('introCanvas');
    var ctx = canvas.getContext('2d');
    var skipBtn = document.getElementById('introSkip');
    var done = false;
    var raf = 0;

    var W = 0, H = 0, dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Netflix-style vertical spectrum ribbons (crimson, gold, amber, azure, violet)
    var PALETTE = ['#e50914', '#f6c453', '#ff7b00', '#5b8cff', '#ff4d6d', '#ffd978', '#7c5cff'];
    var ribbons = Array.from({ length: 44 }, function (_, i) {
      var side = (i / 43) * 2 - 1; // -1 to +1 across screen
      return {
        pos: side + (Math.random() - 0.5) * 0.04,
        width: 3 + Math.random() * 14,
        speed: 0.7 + Math.random() * 1.4,
        delay: Math.abs(side) * 0.55 + Math.random() * 0.18,
        color: PALETTE[i % PALETTE.length],
        alpha: 0.22 + Math.random() * 0.55
      };
    });

    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('out');
      document.documentElement.classList.remove('intro');
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 650);
    }

    function onKey(e) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') finish();
    }
    document.addEventListener('keydown', onKey);
    skipBtn.addEventListener('click', finish);

    // Preload both images before kicking off animations
    var imgs = Array.from(overlay.querySelectorAll('img'));
    var ready = Promise.all(imgs.map(function (im) {
      if (im.complete) return Promise.resolve();
      return new Promise(function (res) {
        im.addEventListener('load', res, { once: true });
        im.addEventListener('error', res, { once: true });
        setTimeout(res, 800);
      });
    }));

    ready.then(function () {
      if (done) return;
      overlay.classList.add('play');
      playTudum();

      var t0 = performance.now();
      var TOTAL_MS = 3900;

      function draw(now) {
        if (done) return;
        var elapsed = now - t0;
        var p = Math.min(1, elapsed / TOTAL_MS);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // Deep theatrical vignette
        var bg = ctx.createRadialGradient(W * 0.5, H * 0.48, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
        var glowBoost = Math.sin(Math.min(1, p * 1.4) * Math.PI);
        bg.addColorStop(0, 'rgba(28, 12, 24, ' + (0.45 * glowBoost) + ')');
        bg.addColorStop(0.5, 'rgba(10, 14, 34, 0.55)');
        bg.addColorStop(1, 'rgba(2, 3, 10, 0.96)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Netflix vertical ribbon burst phase (peaks between 0.35 and 0.85)
        var burstT = Math.max(0, (p - 0.32) / 0.68);
        if (burstT > 0) {
          var zoomScale = 1 + Math.pow(burstT, 2.2) * 3.4;
          var fadeOut = p > 0.80 ? Math.max(0, 1 - (p - 0.80) / 0.20) : 1;

          for (var i = 0; i < ribbons.length; i++) {
            var r = ribbons[i];
            var lt = Math.max(0, burstT * 1.35 - r.delay * 0.45);
            if (lt <= 0) continue;
            var spread = r.pos * (W * 0.44) * zoomScale * (0.45 + lt * 0.85);
            var rx = W * 0.5 + spread;
            if (rx < -80 || rx > W + 80) continue;
            var rw = r.width * (0.6 + lt * 1.8) * (1 + burstT * 1.2);
            var rh = H * Math.min(1.2, lt * 1.6);
            var ry = (H - rh) * 0.5;

            var grad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
            grad.addColorStop(0, 'rgba(0,0,0,0)');
            grad.addColorStop(0.25, r.color);
            grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
            grad.addColorStop(0.75, r.color);
            grad.addColorStop(1, 'rgba(0,0,0,0)');

            var centerDamp = 0.22 + 0.78 * Math.min(1, Math.abs(r.pos) * 2.1);
            ctx.globalAlpha = r.alpha * centerDamp * Math.min(1, lt * 2.2) * fadeOut;
            ctx.fillStyle = grad;
            ctx.fillRect(rx - rw * 0.5, ry, rw, rh);
          }
          ctx.globalAlpha = 1;
        }

        if (elapsed >= TOTAL_MS) {
          finish();
          return;
        }
        raf = requestAnimationFrame(draw);
      }
      raf = requestAnimationFrame(draw);
    });
  }
})();
