(() => {
  'use strict';

  const root = document.documentElement;
  const toggle = document.getElementById('themeToggle');
  const progress = document.getElementById('scrollProgress');
  const header = document.querySelector('.site-header');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const readTheme = () => {
    try {
      const saved = localStorage.getItem('hassuuri-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) { /* Storage may be disabled; use the system preference. */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };

  const updateThemeButton = (theme) => {
    if (!toggle) return;
    const isDark = theme === 'dark';
    toggle.innerHTML = isDark
      ? '<span class="theme-toggle-icon" aria-hidden="true">☀</span><span class="theme-toggle-label">Гэрэлтэй</span>'
      : '<span class="theme-toggle-icon" aria-hidden="true">☾</span><span class="theme-toggle-label">Харанхуй</span>';
    toggle.setAttribute('aria-label', isDark ? 'Гэрэлтэй горимд шилжих' : 'Харанхуй горимд шилжих');
    toggle.setAttribute('aria-pressed', String(isDark));
    toggle.title = isDark ? 'Гэрэлтэй горимд шилжих' : 'Харанхуй горимд шилжих';
  };

  const setTheme = (theme, save = true) => {
    const safeTheme = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = safeTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', safeTheme === 'dark' ? '#071b18' : '#f6f8f3');
    updateThemeButton(safeTheme);
    if (save) {
      try { localStorage.setItem('hassuuri-theme', safeTheme); } catch (_) { /* Theme still works for this visit. */ }
    }
  };

  setTheme(readTheme(), false);
  toggle?.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  let ticking = false;
  const updateScrollUI = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    if (progress) progress.style.transform = `scaleX(${ratio})`;
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(updateScrollUI);
      ticking = true;
    }
  }, { passive: true });
  updateScrollUI();

  // Close the mobile menu after a theme change or navigation.
  document.querySelectorAll('#mainNav a').forEach((link) => {
    link.addEventListener('click', () => {
      const nav = document.getElementById('mainNav');
      const menuToggle = document.getElementById('menuToggle');
      nav?.classList.remove('open');
      menuToggle?.setAttribute('aria-expanded', 'false');
    });
  });

  // Give the active section a subtle nav indicator without hijacking scrolling.
  if ('IntersectionObserver' in window && !reducedMotion) {
    const links = [...document.querySelectorAll('.main-nav a[href^="#"]')];
    const sections = links.map((link) => document.querySelector(link.getAttribute('href'))).filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => {
          const active = link.getAttribute('href') === `#${entry.target.id}`;
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }
})();
