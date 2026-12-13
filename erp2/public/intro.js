// Netflix-style "Tudum" ribbon & spectrum beam intro for College ERP (PC + Mobile 60fps)
(function () {
  if (!document.documentElement.classList.contains('intro') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.remove('intro');
    return;
  }

  var overlay = document.createElement('div');
  overlay.id = 'introOverlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML =
    '<canvas id="introCanvas"></canvas>' +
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

  // Synthesized Netflix-style "Ta-dum" low cinematic pulse
  function playTudum() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
      if (ctx.state === 'suspended') return;
      var now = ctx.currentTime;
      function hit(t, fStart, fEnd, dur, gainVal) {
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(fStart, t);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(gainVal, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
      }
      hit(now + 0.04, 112, 52, 0.25, 0.22);
      hit(now + 0.22, 148, 46, 0.78, 0.28);
    } catch (e) {}
  }

  function makeBeamSprite(color) {
    var c = document.createElement('canvas');
    c.width = 16; c.height = 192;
    var g = c.getContext('2d');
    var lg = g.createLinearGradient(0, 0, 0, c.height);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.24, color);
    lg.addColorStop(0.5, 'rgba(255,255,255,0.68)');
    lg.addColorStop(0.76, color);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function startSequence() {
    var canvas = document.getElementById('introCanvas');
    var ctx = canvas.getContext('2d', { alpha: true });
    var skipBtn = document.getElementById('introSkip');
    var done = false, raf = 0;

    var W = 0, H = 0, dpr = 1;
    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, W <= 820 ? 1.25 : 1.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    var PALETTE = ['#e50914', '#ff2a3c', '#f6c453', '#ff7b00', '#5b8cff', '#a855f7', '#ffd978'];
    var sprites = PALETTE.map(makeBeamSprite);
    var beamCount = W <= 820 ? 28 : 48;
    var ribbons = Array.from({ length: beamCount }, function (_, i) {
      var side = (i / (beamCount - 1)) * 2 - 1;
      return {
        pos: side + (Math.random() - 0.5) * 0.04,
        width: (W <= 820 ? 4 : 6) + Math.random() * (W <= 820 ? 14 : 18),
        delay: Math.abs(side) * 0.45 + Math.random() * 0.16,
        sprite: sprites[i % sprites.length],
        alpha: 0.28 + Math.random() * 0.55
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
      }, 460);
    }

    function onKey(e) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') finish();
    }
    document.addEventListener('keydown', onKey);
    skipBtn.addEventListener('click', finish);

    var imgs = Array.from(overlay.querySelectorAll('img'));
    var ready = Promise.all(imgs.map(function (im) {
      if (im.complete) return Promise.resolve();
      return new Promise(function (res) {
        im.addEventListener('load', res, { once: true });
        im.addEventListener('error', res, { once: true });
        setTimeout(res, 650);
      });
    }));

    ready.then(function () {
      if (done) return;
      overlay.classList.add('play');
      playTudum();

      var t0 = performance.now();
      var TOTAL_MS = 2650;

      function draw(now) {
        if (done) return;
        var elapsed = now - t0;
        var p = Math.min(1, elapsed / TOTAL_MS);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // Phase 1: Iconic Netflix-style 3-bar ribbon fold sweep behind emblem (0.0 -> 0.50)
        if (p < 0.52) {
          var swT = Math.min(1, p / 0.34);
          var swFade = p > 0.34 ? Math.max(0, 1 - (p - 0.34) / 0.18) : 1;
          var rw = Math.min(44, Math.max(20, W * 0.042)), rh = Math.min(340, H * 0.48);
          var cx = W * 0.5, cy = H * 0.5;
          var gap = rw * 1.95;
          ctx.globalAlpha = 0.48 * swFade;
          ctx.drawImage(sprites[0], cx - gap - rw * 0.5, cy + rh * (0.5 - swT), rw, rh * swT);
          ctx.drawImage(sprites[2], cx + gap - rw * 0.5, cy - rh * 0.5, rw, rh * swT);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-0.42);
          ctx.drawImage(sprites[1], -rw * 0.55, -rh * 0.64, rw * 1.1, rh * 1.28 * swT);
          ctx.restore();
          ctx.globalAlpha = 1;
        }

        // Phase 2: Full-width vertical spectrum light-beam zoom (0.34 -> 1.0)
        var burstT = Math.max(0, (p - 0.34) / 0.66);
        if (burstT > 0) {
          var zoomScale = 1 + Math.pow(burstT, 2.0) * 3.6;
          var fadeOut = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;

          for (var i = 0; i < ribbons.length; i++) {
            var r = ribbons[i];
            var lt = Math.max(0, burstT * 1.38 - r.delay * 0.42);
            if (lt <= 0) continue;
            var spread = r.pos * (W * 0.45) * zoomScale * (0.42 + lt * 0.85);
            var rx = W * 0.5 + spread;
            if (rx < -90 || rx > W + 90) continue;
            var bw = r.width * (0.65 + lt * 1.7) * (1 + burstT * 1.15);
            var bh = H * Math.min(1.22, lt * 1.65);
            var ry = (H - bh) * 0.5;
            var centerDamp = 0.24 + 0.76 * Math.min(1, Math.abs(r.pos) * 2.1);

            ctx.globalAlpha = r.alpha * centerDamp * Math.min(1, lt * 2.3) * fadeOut;
            ctx.drawImage(r.sprite, rx - bw * 0.5, ry, bw, bh);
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
