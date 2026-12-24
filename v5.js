(() => {
  'use strict';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealTargets = document.querySelectorAll('[data-reveal]');

  if (!reduceMotion && 'IntersectionObserver' in window) {
    document.body.classList.add('has-motion');
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });
    revealTargets.forEach((node) => observer.observe(node));
  }

  const ticker = document.querySelector('.ticker-viewport');
  if (ticker) {
    ticker.addEventListener('mouseenter', () => ticker.classList.add('is-paused'));
    ticker.addEventListener('mouseleave', () => ticker.classList.remove('is-paused'));
    ticker.addEventListener('focusin', () => ticker.classList.add('is-paused'));
    ticker.addEventListener('focusout', () => ticker.classList.remove('is-paused'));
  }

  const topButton = document.getElementById('backToTop');
  if (topButton) {
    const updateTopButton = () => topButton.classList.toggle('visible', window.scrollY > 520);
    window.addEventListener('scroll', updateTopButton, { passive: true });
    updateTopButton();
    topButton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));
  }

  document.querySelectorAll('.btn, .nav-admin, .contact-cta, .announcement-link').forEach((button) => {
    button.addEventListener('pointerdown', () => button.classList.add('is-pressed'));
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((eventName) => {
      button.addEventListener(eventName, () => button.classList.remove('is-pressed'));
    });
  });
})();
