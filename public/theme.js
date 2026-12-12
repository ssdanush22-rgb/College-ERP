(() => {
  const THEMES = [
    { id: 'indigo', label: 'Indigo', c1: '#4f46e5', c2: '#2563eb' },
    { id: 'jec', label: 'JEC Gold', c1: '#b45309', c2: '#d97706' },
    { id: 'emerald', label: 'Emerald', c1: '#059669', c2: '#0d9488' },
    { id: 'crimson', label: 'Crimson', c1: '#be123c', c2: '#e11d48' },
    { id: 'violet', label: 'Violet', c1: '#7c3aed', c2: '#9333ea' }
  ];
  const IDS = new Set(THEMES.map(t => t.id));
  const root = document.documentElement;

  const getMode = () => (localStorage.getItem('erp-theme') === 'dark' ? 'dark' : 'light');
  const getColor = () => {
    const c = localStorage.getItem('erp-color');
    return IDS.has(c) ? c : 'indigo';
  };

  function applyTheme(mode = getMode(), color = getColor()) {
    root.dataset.theme = mode;
    root.dataset.color = color;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const t = THEMES.find(x => x.id === color) || THEMES[0];
      meta.content = mode === 'dark' ? '#0b1120' : t.c1;
    }
    document.querySelectorAll('[data-theme-mode]').forEach(b => {
      const dark = mode === 'dark';
      b.textContent = dark ? '☀️' : '🌙';
      b.title = dark ? 'Switch to Light mode' : 'Switch to Dark mode';
      b.setAttribute('aria-label', b.title);
    });
    document.querySelectorAll('[data-swatch]').forEach(s => {
      const active = s.dataset.swatch === color;
      s.classList.toggle('active', active);
      s.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-mode-opt]').forEach(b => {
      b.classList.toggle('active', b.dataset.modeOpt === mode);
    });
  }

  function mountThemeControls() {
    document.querySelectorAll('[data-theme-mount]').forEach(host => {
      if (host.dataset.mounted) return;
      host.dataset.mounted = '1';
      host.classList.add('theme-ctrl');
      host.innerHTML = `
        <button type="button" class="iconbtn theme-btn" data-theme-mode aria-label="Toggle dark mode"></button>
        <div class="theme-wrap">
          <button type="button" class="iconbtn theme-btn" data-theme-menu aria-label="Choose color theme" aria-expanded="false" title="Theme & Colors">🎨</button>
          <div class="theme-pop" role="dialog" aria-label="Theme settings">
            <div class="tp-sec">Appearance</div>
            <div class="tp-modes">
              <button type="button" data-mode-opt="light">☀️ Light</button>
              <button type="button" data-mode-opt="dark">🌙 Dark</button>
            </div>
            <div class="tp-sec">Accent Theme</div>
            <div class="tp-swatches">
              ${THEMES.map(t => `<button type="button" class="tp-sw" data-swatch="${t.id}" aria-pressed="false">
                <span class="sw-dot" style="background:linear-gradient(135deg,${t.c1},${t.c2})"></span>
                <span>${t.label}</span>
              </button>`).join('')}
            </div>
          </div>
        </div>`;

      const menuBtn = host.querySelector('[data-theme-menu]');
      const pop = host.querySelector('.theme-pop');
      const setOpen = open => {
        pop.classList.toggle('open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
      };

      host.querySelector('[data-theme-mode]').addEventListener('click', () => {
        const next = getMode() === 'dark' ? 'light' : 'dark';
        localStorage.setItem('erp-theme', next);
        applyTheme(next, getColor());
      });

      menuBtn.addEventListener('click', e => {
        e.stopPropagation();
        const open = !pop.classList.contains('open');
        document.querySelectorAll('.theme-pop.open').forEach(p => p.classList.remove('open'));
        setOpen(open);
      });

      host.querySelectorAll('[data-mode-opt]').forEach(b => b.addEventListener('click', () => {
        const next = b.dataset.modeOpt;
        localStorage.setItem('erp-theme', next);
        applyTheme(next, getColor());
      }));

      host.querySelectorAll('[data-swatch]').forEach(b => b.addEventListener('click', () => {
        const next = b.dataset.swatch;
        localStorage.setItem('erp-color', next);
        applyTheme(getMode(), next);
      }));

      pop.addEventListener('click', e => e.stopPropagation());
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.theme-pop.open').forEach(p => {
        p.classList.remove('open');
        const btn = p.parentElement && p.parentElement.querySelector('[data-theme-menu]');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.theme-pop.open').forEach(p => {
          p.classList.remove('open');
          const btn = p.parentElement && p.parentElement.querySelector('[data-theme-menu]');
          if (btn) btn.setAttribute('aria-expanded', 'false');
        });
      }
    });

    applyTheme();
  }

  window.addEventListener('storage', e => {
    if (e.key === 'erp-theme' || e.key === 'erp-color') applyTheme();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountThemeControls);
  } else {
    mountThemeControls();
  }
})();
