// Interactive 3D Animated Visuals for CampusERP (zero external dependencies, works offline/LAN)
(function () {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function isLite() {
    return reduce || root.classList.contains('lite');
  }

  // 3D math helpers
  function rotPoint(x, y, z, rx, ry) {
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y2 = y * cx - z1 * sx;
    const z2 = y * sx + z1 * cx;
    return [x1, y2, z2];
  }

  function project(x, y, z, cx, cy, fov, camDist) {
    const dz = camDist + z;
    if (dz <= 20) return null;
    const s = fov / dz;
    return { x: cx + x * s, y: cy + y * s, s, z: dz };
  }

  // Build geodesic icosahedron vertices & edges
  function makeIco(radius) {
    const phi = (1 + Math.sqrt(5)) / 2;
    const raw = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ];
    const verts = raw.map(([x, y, z]) => {
      const l = Math.hypot(x, y, z);
      return [x / l * radius, y / l * radius, z / l * radius];
    });
    const faces = [
      [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
      [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
      [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
      [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
    ];
    const edgeSet = new Set();
    const edges = [];
    for (const [a, b, c] of faces) {
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const k = u < v ? u + ',' + v : v + ',' + u;
        if (!edgeSet.has(k)) { edgeSet.add(k); edges.push([u, v]); }
      }
    }
    return { verts, edges, faces };
  }

  // =========================================================================
  // 1. Full-page 3D Ambient Canvas (Login Hologram / Dashboard Space Lattice)
  // =========================================================================
  function initAmbient3D() {
    if (document.getElementById('bg3d') || isLite()) return;
    if (window.innerWidth <= 820 || matchMedia('(hover: none) and (pointer: coarse)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'bg3d';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLogin = !!document.querySelector('.auth');
    let W = 0, H = 0, dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const ico = makeIco(isLogin ? 135 : 105);
    const stars = Array.from({ length: isLogin ? 90 : 55 }, (_, i) => ({
      x: (Math.random() - 0.5) * 1400,
      y: (Math.random() - 0.5) * 900,
      z: Math.random() * 900 - 200,
      r: 1 + Math.random() * 1.8,
      c: i % 3 === 0 ? '#f6c453' : i % 3 === 1 ? '#5b8cff' : '#a78bfa'
    }));

    let mx = 0, my = 0, tx = 0, ty = 0;
    window.addEventListener('pointermove', e => {
      tx = (e.clientX / (W || 1) - 0.5) * 2;
      ty = (e.clientY / (H || 1) - 0.5) * 2;
    }, { passive: true });

    let t = 0, last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || root.classList.contains('paused') || W <= 820 || isLite()) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!isLite()) t += dt;
      mx = lerp(mx, tx, 0.05);
      my = lerp(my, ty, 0.05);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cx = isLogin && W > 820 ? W * 0.29 : W * 0.52;
      const cy = isLogin && W > 820 ? H * 0.5 : H * 0.46;
      const fov = 540, camDist = 470;
      const rx = t * 0.22 + my * 0.35;
      const ry = t * 0.34 + mx * 0.45;

      // 3D Starfield
      for (const s of stars) {
        if (!isLite()) {
          s.z -= dt * 32;
          if (s.z < -260) s.z = 700;
        }
        const p = project(s.x - mx * 60, s.y - my * 40, s.z, W * 0.5, H * 0.5, fov, camDist);
        if (!p) continue;
        const alpha = clamp(1 - p.z / 1150, 0.08, isLogin ? 0.65 : 0.35);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(s.r * p.s, 0.6, 3.2), 0, TAU);
        ctx.fill();
      }

      if (isLite()) return;

      // Geodesic wireframe core
      const alphaScale = isLogin ? (W > 820 ? 0.34 : 0.18) : 0.12;
      const projVerts = ico.verts.map(([vx, vy, vz]) => {
        const [x, y, z] = rotPoint(vx, vy, vz, rx, ry);
        return project(x, y, z, cx, cy, fov, camDist);
      });

      ctx.lineWidth = 1.1;
      for (const [a, b] of ico.edges) {
        const pa = projVerts[a], pb = projVerts[b];
        if (!pa || !pb) continue;
        const depth = clamp(1 - ((pa.z + pb.z) * 0.5 - 300) / 340, 0.15, 1);
        ctx.globalAlpha = alphaScale * depth;
        ctx.strokeStyle = (a + b) % 2 === 0 ? '#5b8cff' : '#f6c453';
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Orbiting rings on login
      if (isLogin) {
        for (let r = 0; r < 2; r++) {
          const rad = r === 0 ? 185 : 225;
          const tiltX = (r === 0 ? 1.05 : -0.9) + my * 0.25;
          const tiltY = t * (r === 0 ? 0.28 : -0.22) + mx * 0.3;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= 64; i++) {
            const ang = (i / 64) * TAU;
            const [px0, py0, pz0] = [Math.cos(ang) * rad, 0, Math.sin(ang) * rad];
            const [x, y, z] = rotPoint(px0, py0, pz0, tiltX, tiltY);
            const p = project(x, y, z, cx, cy, fov, camDist);
            if (!p) continue;
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          }
          ctx.globalAlpha = r === 0 ? 0.26 : 0.18;
          ctx.strokeStyle = r === 0 ? '#f6c453' : '#7c5cff';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }

      // Glowing vertices
      for (let i = 0; i < projVerts.length; i++) {
        const p = projVerts[i];
        if (!p) continue;
        ctx.globalAlpha = alphaScale * 1.4;
        ctx.fillStyle = i % 3 === 0 ? '#f6c453' : '#8ab4ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(2.6 * p.s, 1.2, 4.5), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }

  // =========================================================================
  // 2. Interactive 3D Card Tilt (hover devices, non-lite)
  // =========================================================================
  function initTilt3D() {
    if (reduce || !matchMedia('(hover: hover)').matches) return;
    const selector = '.stat, .tile, .fcards > div, .login';
    document.addEventListener('pointermove', e => {
      if (isLite()) return;
      const el = e.target.closest && e.target.closest(selector);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const maxDeg = el.classList.contains('login') ? 4.5 : 9;
      el.style.setProperty('--rx', (-ny * maxDeg).toFixed(2) + 'deg');
      el.style.setProperty('--ry', (nx * maxDeg).toFixed(2) + 'deg');
      el.classList.add('tilt3d-active');
    }, { passive: true });

    document.addEventListener('pointerout', e => {
      const el = e.target.closest && e.target.closest(selector);
      if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
      el.classList.remove('tilt3d-active');
    }, { passive: true });
  }

  // =========================================================================
  // 3. Dashboard Interactive 3D Campus Hologram Hub
  // =========================================================================
  let activeCleanup = null;

  window.mountCampus3D = function (container, payload) {
    if (activeCleanup) { activeCleanup(); activeCleanup = null; }
    if (!container) return;

    const isStaff = payload && payload.role !== 'student';
    const students = (payload && payload.students) || [];
    const users = (payload && payload.users) || [];

    // Aggregate real cohort stats
    const yearMap = { 2: { A: 0, B: 0, C: 0, total: 0 }, 3: { A: 0, B: 0, C: 0, total: 0 }, 4: { A: 0, B: 0, C: 0, total: 0 } };
    const stayMap = { 'Day Scholar': 0, 'PG Stay': 0, 'Hostel': 0, 'Other': 0 };
    for (const s of students) {
      if (yearMap[s.year]) {
        yearMap[s.year].total++;
        if (yearMap[s.year][s.section] !== undefined) yearMap[s.year][s.section]++;
      }
      if (s.stay === 'Day Scholar' || s.stay === 'PG Stay' || s.stay === 'Hostel') stayMap[s.stay]++;
      else stayMap['Other']++;
    }

    const modes = isStaff
      ? [
          { id: 'orbit', label: '🌐 3D Campus Orbit' },
          { id: 'towers', label: '🏙️ Year & Section 3D' },
          { id: 'stay', label: '🏠 Stay Distribution' }
        ]
      : [
          { id: 'student', label: '🎓 3D Academic Orbit' },
          { id: 'pulse', label: '⚡ Performance Prism' }
        ];

    let mode = modes[0].id;
    let autoSpin = !reduce;

    container.innerHTML = `
      <div class="card card3d">
        <div class="cardhead">
          <div>
            <h2>✨ Interactive 3D Campus Visual</h2>
            <small class="sub3d">Drag to rotate 360° · Hover nodes to inspect live data</small>
          </div>
          <div class="ctrl3d">
            <div class="pills3d" role="tablist">
              ${modes.map((m, i) => `<button type="button" class="pill3d${i === 0 ? ' active' : ''}" data-mode="${m.id}">${m.label}</button>`).join('')}
            </div>
            <button type="button" class="iconbtn btn3d-toggle" id="spin3d" title="Toggle auto-rotate">${autoSpin ? '⏸' : '▶'}</button>
            <button type="button" class="iconbtn btn3d-toggle" id="reset3d" title="Reset 3D view">⟲</button>
          </div>
        </div>
        <div class="stage3d">
          <canvas id="campus3dCanvas"></canvas>
          <div class="tip3d" id="tip3d" hidden></div>
          <div class="legend3d" id="legend3d"></div>
        </div>
      </div>`;

    const canvas = container.querySelector('#campus3dCanvas');
    const tip = container.querySelector('#tip3d');
    const legend = container.querySelector('#legend3d');
    const spinBtn = container.querySelector('#spin3d');
    const resetBtn = container.querySelector('#reset3d');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0, dpr = 1;
    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(280, rect.width);
      H = Math.max(280, rect.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);

    // Camera & drag state
    let rx = 0.42, ry = -0.55, targetRx = 0.42, targetRy = -0.55;
    let zoom = 1, targetZoom = 1;
    let vx = 0, vy = 0, dragging = false, lastX = 0, lastY = 0;
    let hoverX = -9999, hoverY = -9999;
    let riseProgress = 0;

    function updateLegend() {
      if (mode === 'orbit') {
        legend.innerHTML = `
          <span><i style="background:#f6c453"></i>II Year (${yearMap[2].total})</span>
          <span><i style="background:#5b8cff"></i>III Year (${yearMap[3].total})</span>
          <span><i style="background:#34d399"></i>IV Year (${yearMap[4].total})</span>
          <span><i style="background:#ff7ab6"></i>Staff (${users.filter(u => u.role !== 'student').length})</span>`;
      } else if (mode === 'towers') {
        legend.innerHTML = `
          <span><i style="background:#f6c453"></i>Sec A</span>
          <span><i style="background:#5b8cff"></i>Sec B</span>
          <span><i style="background:#a78bfa"></i>Sec C</span>
          <span>Total: ${students.length} CSE Students</span>`;
      } else if (mode === 'stay') {
        legend.innerHTML = `
          <span><i style="background:#34d399"></i>Day Scholar (${stayMap['Day Scholar']})</span>
          <span><i style="background:#f6c453"></i>PG Stay (${stayMap['PG Stay']})</span>
          <span><i style="background:#5b8cff"></i>Hostel (${stayMap['Hostel']})</span>
          <span><i style="background:#94a3b8"></i>Unspecified (${stayMap['Other']})</span>`;
      } else {
        legend.innerHTML = `
          <span><i style="background:#f6c453"></i>Attendance 92%</span>
          <span><i style="background:#5b8cff"></i>Avg Marks 78%</span>
          <span><i style="background:#34d399"></i>Courses 6</span>
          <span><i style="background:#ff7ab6"></i>Notices 3</span>`;
      }
    }
    updateLegend();

    container.querySelectorAll('.pill3d').forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        riseProgress = 0;
        container.querySelectorAll('.pill3d').forEach(b => b.classList.toggle('active', b === btn));
        updateLegend();
      });
    });

    spinBtn.addEventListener('click', () => {
      autoSpin = !autoSpin;
      spinBtn.textContent = autoSpin ? '⏸' : '▶';
    });

    resetBtn.addEventListener('click', () => {
      targetRx = 0.42; targetRy = -0.55; targetZoom = 1; vx = 0; vy = 0; riseProgress = 0;
    });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      targetZoom = clamp(targetZoom - e.deltaY * 0.0008, 0.72, 1.45);
    }, { passive: false });

    canvas.addEventListener('pointerdown', e => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      const rect = canvas.getBoundingClientRect();
      hoverX = e.clientX - rect.left;
      hoverY = e.clientY - rect.top;
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      vy = dx * 0.008;
      vx = dy * 0.008;
      targetRy += vy;
      targetRx = clamp(targetRx + vx, -1.25, 1.25);
    });
    const endDrag = () => { dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => { hoverX = -9999; hoverY = -9999; tip.hidden = true; });

    const coreIco = makeIco(42);
    let t = 0, last = performance.now(), alive = true;

    function drawFloorGrid(cx, cy, fov, camDist) {
      const size = 160, step = 40;
      ctx.lineWidth = 1;
      for (let g = -size; g <= size; g += step) {
        const pts1 = [];
        const pts2 = [];
        for (let k = -size; k <= size; k += step) {
          const [x1, y1, z1] = rotPoint(g, 76, k, rx, ry);
          pts1.push(project(x1, y1, z1, cx, cy, fov, camDist));
          const [x2, y2, z2] = rotPoint(k, 76, g, rx, ry);
          pts2.push(project(x2, y2, z2, cx, cy, fov, camDist));
        }
        ctx.strokeStyle = g === 0 ? 'rgba(246,196,83,0.18)' : 'rgba(91,140,255,0.10)';
        ctx.beginPath();
        pts1.forEach((p, idx) => p && (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.beginPath();
        pts2.forEach((p, idx) => p && (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }
    }

    function drawBox3D(bx, by, bz, bw, bh, bd, colorTop, colorFront, colorSide, cx, cy, fov, camDist, label, value) {
      const hx = bw / 2, hz = bd / 2;
      const yTop = by - bh, yBot = by;
      const corners = [
        [bx - hx, yTop, bz - hz], [bx + hx, yTop, bz - hz],
        [bx + hx, yTop, bz + hz], [bx - hx, yTop, bz + hz],
        [bx - hx, yBot, bz - hz], [bx + hx, yBot, bz - hz],
        [bx + hx, yBot, bz + hz], [bx - hx, yBot, bz + hz]
      ];
      const rotated = corners.map(([x, y, z]) => rotPoint(x, y, z, rx, ry));
      const proj = rotated.map(([x, y, z]) => project(x, y, z, cx, cy, fov, camDist));
      if (proj.some(p => !p)) return null;

      const faces = [
        { idx: [0, 1, 2, 3], col: colorTop },
        { idx: [4, 5, 6, 7], col: colorSide },
        { idx: [3, 2, 6, 7], col: colorFront },
        { idx: [1, 5, 6, 2], col: colorSide },
        { idx: [0, 4, 5, 1], col: colorFront },
        { idx: [0, 3, 7, 4], col: colorSide }
      ];
      const centerZ = rotated.reduce((s, v) => s + v[2], 0) / 8;

      const draw = (hovered) => {
        // glowing floor base pad
        ctx.beginPath();
        [4, 5, 6, 7].forEach((vi, k) => k === 0 ? ctx.moveTo(proj[vi].x, proj[vi].y) : ctx.lineTo(proj[vi].x, proj[vi].y));
        ctx.closePath();
        ctx.fillStyle = colorTop;
        ctx.globalAlpha = hovered ? 0.32 : 0.14;
        ctx.fill();

        // sort faces painter's algorithm
        const sorted = faces.map(f => ({
          ...f,
          z: f.idx.reduce((s, i) => s + rotated[i][2], 0) / 4
        })).sort((a, b) => b.z - a.z);

        for (const f of sorted) {
          ctx.beginPath();
          f.idx.forEach((vi, k) => k === 0 ? ctx.moveTo(proj[vi].x, proj[vi].y) : ctx.lineTo(proj[vi].x, proj[vi].y));
          ctx.closePath();
          ctx.fillStyle = f.col;
          ctx.globalAlpha = hovered ? 0.97 : 0.84;
          ctx.fill();
          ctx.globalAlpha = hovered ? 0.92 : 0.36;
          ctx.strokeStyle = hovered ? '#ffffff' : colorTop;
          ctx.lineWidth = hovered ? 1.6 : 0.9;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const topCenter = proj[0] && proj[2]
          ? { x: (proj[0].x + proj[2].x) / 2, y: (proj[0].y + proj[2].y) / 2 }
          : proj[0];
        ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = hovered ? '#ffffff' : '#eaf0ff';
        ctx.fillText(String(value), topCenter.x, topCenter.y - 7);
      };

      const xs = proj.map(p => p.x), ys = proj.map(p => p.y);
      const hitBox = {
        minX: Math.min(...xs), maxX: Math.max(...xs),
        minY: Math.min(...ys), maxY: Math.max(...ys),
        label, value
      };
      return { z: centerZ, draw, hitBox };
    }

    function drawBoxesWithSingleHover(boxes) {
      let hoveredIdx = -1;
      for (let i = boxes.length - 1; i >= 0; i--) {
        const hb = boxes[i].hitBox;
        if (hoverX >= hb.minX && hoverX <= hb.maxX && hoverY >= hb.minY && hoverY <= hb.maxY) {
          hoveredIdx = i;
          break;
        }
      }
      let hoveredTip = null;
      boxes.forEach((b, i) => {
        const hovered = i === hoveredIdx;
        if (hovered) {
          const hb = b.hitBox;
          hoveredTip = { x: (hb.minX + hb.maxX) / 2, y: hb.minY, text: `${hb.label}: ${hb.value}` };
        }
        b.draw(hovered);
      });
      return hoveredTip;
    }

    function drawFloorLabel(text, wx, wy, wz, color, cx, cy, fov, camDist) {
      const [x, y, z] = rotPoint(wx, wy, wz, rx, ry);
      const p = project(x, y, z, cx, cy, fov, camDist);
      if (!p) return;
      ctx.globalAlpha = 0.85;
      ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(text, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    function drawOrbitScene(cx, cy, fov, camDist, nodes) {
      const hitItems = [];
      const drawables = [];

      // Core wireframe geodesic + pulsing aura
      const pCore = coreIco.verts.map(([vx, vy, vz]) => {
        const [x0, y0, z0] = rotPoint(vx, vy, vz, t * 0.4, t * 0.6);
        const [x, y, z] = rotPoint(x0, y0, z0, rx, ry);
        return project(x, y, z, cx, cy, fov, camDist);
      });

      drawables.push({
        z: 0,
        draw: () => {
          const pulseR = 36 + Math.sin(t * 2.4) * 5;
          const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, pulseR * 1.4);
          aura.addColorStop(0, 'rgba(91,140,255,0.28)');
          aura.addColorStop(0.55, 'rgba(246,196,83,0.12)');
          aura.addColorStop(1, 'rgba(6,10,28,0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(cx, cy, pulseR * 1.4, 0, TAU);
          ctx.fill();

          ctx.lineWidth = 1.2;
          for (const [a, b] of coreIco.edges) {
            const pa = pCore[a], pb = pCore[b];
            if (!pa || !pb) continue;
            ctx.globalAlpha = 0.56;
            ctx.strokeStyle = (a + b) % 2 === 0 ? '#5b8cff' : '#f6c453';
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.font = '800 13px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fff';
          ctx.fillText(isStaff ? `${students.length}` : 'CSE', cx, cy - 2);
          ctx.font = '600 10px "DM Sans", sans-serif';
          ctx.fillStyle = '#f6c453';
          ctx.fillText(isStaff ? 'STUDENTS' : 'PORTAL', cx, cy + 12);
        }
      });

      // Rings + animated orbital pulses + satellite nodes
      nodes.forEach((n, idx) => {
        const rad = n.rad;
        const tilt = n.tilt;
        // Ring path
        const ringPts = [];
        for (let i = 0; i <= 56; i++) {
          const ang = (i / 56) * TAU;
          const [x0, y0, z0] = [Math.cos(ang) * rad, Math.sin(ang) * rad * Math.sin(tilt), Math.sin(ang) * rad * Math.cos(tilt)];
          const [x, y, z] = rotPoint(x0, y0, z0, rx, ry);
          ringPts.push(project(x, y, z, cx, cy, fov, camDist));
        }
        drawables.push({
          z: 5,
          draw: () => {
            ctx.beginPath();
            ringPts.forEach((p, k) => p && (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.globalAlpha = 0.28;
            ctx.strokeStyle = n.color;
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        });

        // Trailing data pulse particle along the ring
        const pAng = t * n.speed + idx * 1.6 - 0.55 * Math.sign(n.speed);
        const [px0, py0, pz0] = [Math.cos(pAng) * rad, Math.sin(pAng) * rad * Math.sin(tilt), Math.sin(pAng) * rad * Math.cos(tilt)];
        const [px1, py1, pz1] = rotPoint(px0, py0, pz0, rx, ry);
        const pp = project(px1, py1, pz1, cx, cy, fov, camDist);
        if (pp) {
          drawables.push({
            z: pz1,
            draw: () => {
              ctx.globalAlpha = 0.7;
              ctx.fillStyle = n.color;
              ctx.beginPath();
              ctx.arc(pp.x, pp.y, 2.4, 0, TAU);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          });
        }

        // Orbiting node sphere + beam to core
        const ang = t * n.speed + idx * 1.6;
        const [sx0, sy0, sz0] = [Math.cos(ang) * rad, Math.sin(ang) * rad * Math.sin(tilt), Math.sin(ang) * rad * Math.cos(tilt)];
        const [sx, sy, sz] = rotPoint(sx0, sy0, sz0, rx, ry);
        const sp = project(sx, sy, sz, cx, cy, fov, camDist);
        if (sp) {
          const rPx = clamp((n.size || 13) * sp.s, 7, 24);
          hitItems.push({ x: sp.x, y: sp.y, r: rPx + 8, label: n.label, value: n.detail });
          drawables.push({
            z: sz,
            draw: (hovered) => {
              ctx.save();
              ctx.setLineDash([4, 5]);
              ctx.globalAlpha = hovered ? 0.55 : 0.16;
              ctx.strokeStyle = n.color;
              ctx.lineWidth = hovered ? 1.5 : 1;
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.lineTo(sp.x, sp.y);
              ctx.stroke();
              ctx.restore();

              const g = ctx.createRadialGradient(sp.x - rPx * 0.3, sp.y - rPx * 0.3, 1, sp.x, sp.y, rPx * 1.5);
              g.addColorStop(0, '#ffffff');
              g.addColorStop(0.35, n.color);
              g.addColorStop(1, 'rgba(6,10,28,0)');
              ctx.globalAlpha = hovered ? 1 : 0.92;
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(sp.x, sp.y, rPx * (hovered ? 1.38 : 1.15), 0, TAU);
              ctx.fill();

              ctx.globalAlpha = 1;
              ctx.font = '700 11px "DM Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = hovered ? '#ffffff' : '#eaf0ff';
              ctx.fillText(n.short, sp.x, sp.y - rPx - 6);
            },
            hitIdx: hitItems.length - 1
          });
        }
      });

      drawables.sort((a, b) => b.z - a.z);
      let hoveredHitIdx = -1;
      for (let i = drawables.length - 1; i >= 0; i--) {
        const d = drawables[i];
        if (d.hitIdx !== undefined) {
          const h = hitItems[d.hitIdx];
          if (Math.hypot(hoverX - h.x, hoverY - h.y) <= h.r) {
            hoveredHitIdx = d.hitIdx;
            break;
          }
        }
      }
      let hoveredTip = null;
      for (const d of drawables) {
        const hovered = d.hitIdx !== undefined && d.hitIdx === hoveredHitIdx;
        if (hovered) {
          const h = hitItems[d.hitIdx];
          hoveredTip = { x: h.x, y: h.y, text: `${h.label}: ${h.value}` };
        }
        d.draw(hovered);
      }
      return hoveredTip;
    }

    function render(now) {
      if (!alive) return;
      requestAnimationFrame(render);
      if (document.hidden || root.classList.contains('paused')) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!isLite()) {
        t += dt;
        riseProgress = Math.min(1, riseProgress + dt * 1.4);
        if (autoSpin && !dragging) targetRy += dt * 0.28;
      } else {
        riseProgress = 1;
      }

      if (!dragging) {
        vx *= 0.92;
        vy *= 0.92;
        targetRy += vy;
        targetRx = clamp(targetRx + vx, -1.25, 1.25);
      }
      rx = lerp(rx, targetRx, 0.12);
      ry = lerp(ry, targetRy, 0.12);
      zoom = lerp(zoom, targetZoom, 0.14);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cx = W * 0.5, cy = H * 0.52;
      const fov = Math.min(W, H) * 1.25 * zoom;
      const camDist = 360;
      const easeRise = 1 - Math.pow(1 - riseProgress, 3);

      drawFloorGrid(cx, cy, fov, camDist);

      let hoveredTip = null;

      if (mode === 'orbit') {
        const staffCount = users.filter(u => u.role !== 'student').length;
        hoveredTip = drawOrbitScene(cx, cy, fov, camDist, [
          { rad: 88, tilt: 0.45, speed: 0.55, color: '#f6c453', size: 15, short: `II Yr · ${yearMap[2].total}`, label: 'II Year CSE', detail: `${yearMap[2].total} students (A:${yearMap[2].A}, B:${yearMap[2].B}, C:${yearMap[2].C})` },
          { rad: 112, tilt: -0.55, speed: -0.42, color: '#5b8cff', size: 15, short: `III Yr · ${yearMap[3].total}`, label: 'III Year CSE', detail: `${yearMap[3].total} students (A:${yearMap[3].A}, B:${yearMap[3].B}, C:${yearMap[3].C})` },
          { rad: 136, tilt: 0.25, speed: 0.34, color: '#34d399', size: 14, short: `IV Yr · ${yearMap[4].total}`, label: 'IV Year CSE', detail: `${yearMap[4].total} students (A:${yearMap[4].A}, B:${yearMap[4].B}, C:${yearMap[4].C})` },
          { rad: 68, tilt: -0.95, speed: 0.72, color: '#ff7ab6', size: 11, short: `Staff · ${staffCount}`, label: 'Staff Members', detail: `${staffCount} visible staff accounts` }
        ]);
      } else if (mode === 'towers') {
        const years = [2, 3, 4], secs = ['A', 'B', 'C'];
        const cols = {
          A: ['#ffd978', '#e9a92b', '#b87d14'],
          B: ['#8ab4ff', '#5b8cff', '#3b5bdb'],
          C: ['#c4b5fd', '#7c5cff', '#5b3cc4']
        };
        const boxes = [];
        years.forEach((yr, yi) => {
          const wave = isLite() ? 0 : Math.sin(t * 2 + yi * 0.8) * 2.5;
          secs.forEach((sec, si) => {
            const val = yearMap[yr][sec] || 0;
            const h = Math.max(10, (val / 75) * 115 * easeRise + (val > 0 ? wave : 0));
            const bx = (yi - 1) * 76;
            const bz = (si - 1) * 62;
            const b = drawBox3D(bx, 76, bz, 36, h, 36, cols[sec][0], cols[sec][1], cols[sec][2], cx, cy, fov, camDist, `${yr === 2 ? 'II' : yr === 3 ? 'III' : 'IV'} CSE ${sec}`, `${val} students`);
            if (b) boxes.push(b);
          });
        });
        boxes.sort((a, b) => b.z - a.z);
        hoveredTip = drawBoxesWithSingleHover(boxes);
        ['II Yr', 'III Yr', 'IV Yr'].forEach((lbl, yi) => drawFloorLabel(lbl, (yi - 1) * 76, 84, 114, '#f6c453', cx, cy, fov, camDist));
        ['Sec A', 'Sec B', 'Sec C'].forEach((lbl, si) => drawFloorLabel(lbl, -138, 84, (si - 1) * 62, '#8ab4ff', cx, cy, fov, camDist));
      } else if (mode === 'stay') {
        const items = [
          { key: 'Day Scholar', val: stayMap['Day Scholar'], x: -90, z: -30, c: ['#6ee7b7', '#34d399', '#059669'] },
          { key: 'PG Stay', val: stayMap['PG Stay'], x: -30, z: 45, c: ['#ffd978', '#f6c453', '#b87d14'] },
          { key: 'Hostel', val: stayMap['Hostel'], x: 35, z: -35, c: ['#8ab4ff', '#5b8cff', '#3b5bdb'] },
          { key: 'Unspecified', val: stayMap['Other'], x: 92, z: 35, c: ['#cbd5e1', '#94a3b8', '#475569'] }
        ];
        const boxes = items.map((it, idx) => {
          const wave = isLite() ? 0 : Math.sin(t * 2.1 + idx) * 2.5;
          const h = Math.max(14, (it.val / 280) * 130 * easeRise + wave);
          return drawBox3D(it.x, 76, it.z, 42, h, 42, it.c[0], it.c[1], it.c[2], cx, cy, fov, camDist, it.key, `${it.val} students`);
        }).filter(Boolean).sort((a, b) => b.z - a.z);
        hoveredTip = drawBoxesWithSingleHover(boxes);
        items.forEach(it => drawFloorLabel(it.key, it.x, 86, it.z + 34, it.c[0], cx, cy, fov, camDist));
      } else if (mode === 'student') {
        hoveredTip = drawOrbitScene(cx, cy, fov, camDist, [
          { rad: 82, tilt: 0.5, speed: 0.6, color: '#f6c453', size: 15, short: '92% Att.', label: 'Attendance', detail: '92% overall' },
          { rad: 108, tilt: -0.5, speed: -0.45, color: '#5b8cff', size: 15, short: '78% Avg', label: 'Average Marks', detail: '78% across courses' },
          { rad: 132, tilt: 0.25, speed: 0.35, color: '#34d399', size: 13, short: '6 Courses', label: 'Active Courses', detail: '6 enrolled subjects' },
          { rad: 64, tilt: -0.9, speed: 0.78, color: '#ff7ab6', size: 11, short: '3 Notices', label: 'Notice Board', detail: '3 recent circulars' }
        ]);
      } else {
        const metrics = [
          { label: 'Attendance', val: 92, x: -78, z: -20, c: ['#ffd978', '#f6c453', '#b87d14'] },
          { label: 'Avg Marks', val: 78, x: -24, z: 36, c: ['#8ab4ff', '#5b8cff', '#3b5bdb'] },
          { label: 'Library', val: 85, x: 30, z: -28, c: ['#6ee7b7', '#34d399', '#059669'] },
          { label: 'CIA Prep', val: 88, x: 82, z: 24, c: ['#f9a8d4', '#ff7ab6', '#be185d'] }
        ];
        const boxes = metrics.map((it, idx) => {
          const wave = isLite() ? 0 : Math.sin(t * 2 + idx * 0.9) * 2.2;
          const h = (it.val / 100) * 120 * easeRise + wave;
          return drawBox3D(it.x, 76, it.z, 38, h, 38, it.c[0], it.c[1], it.c[2], cx, cy, fov, camDist, it.label, `${it.val}%`);
        }).filter(Boolean).sort((a, b) => b.z - a.z);
        hoveredTip = drawBoxesWithSingleHover(boxes);
        metrics.forEach(it => drawFloorLabel(it.label, it.x, 86, it.z + 32, it.c[0], cx, cy, fov, camDist));
      }

      if (hoveredTip) {
        tip.hidden = false;
        tip.textContent = hoveredTip.text;
        tip.style.left = clamp(hoveredTip.x, 70, W - 70) + 'px';
        tip.style.top = Math.max(24, hoveredTip.y - 12) + 'px';
        canvas.style.cursor = 'pointer';
      } else {
        tip.hidden = true;
        canvas.style.cursor = dragging ? 'grabbing' : 'grab';
      }
    }
    requestAnimationFrame(render);

    activeCleanup = () => {
      alive = false;
      ro.disconnect();
    };
  };

  initAmbient3D();
  initTilt3D();
})();
