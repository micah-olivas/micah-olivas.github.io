// "Show personal" toggle for the project grids (projects page + about page).
//
// Personal cards sit in the same grid as the work cards, after them, hidden
// (display: none) until opened. The button lives in its own row under the
// grid, so it never moves sideways when the cards appear or go.
//
// Open: cards drop into the layout, then fade + rise in with a short stagger.
// Close: cards fade out together, then leave the layout; the page scrolls by
// however much the grid shrank so the button stays under the pointer instead
// of jumping up the page.

(function () {
  var IN_MS = 320, OUT_MS = 160, STAGGER_MS = 45;
  var EASE_OUT = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

  function setup(btn) {
    var grid = document.querySelector(btn.getAttribute('data-target'));
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.js-personal'));
    var label = btn.querySelector('.toggle-label');
    var running = [];

    function stopAll() {
      running.forEach(function (a) { a.cancel(); });
      running = [];
    }

    function reduced() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function setOpen(open) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (label) label.textContent = open ? label.getAttribute('data-hide') : label.getAttribute('data-show');
    }

    function open() {
      stopAll();
      setOpen(true);
      grid.classList.add('personal-open');
      if (reduced() || !cards.length || typeof cards[0].animate !== 'function') return;
      running = cards.map(function (card, i) {
        return card.animate(
          [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
          { duration: IN_MS, delay: i * STAGGER_MS, easing: EASE_OUT, fill: 'backwards' }
        );
      });
    }

    function collapse() {
      // Keep the button where it is on screen as the grid above it shrinks.
      var before = btn.getBoundingClientRect().top;
      grid.classList.remove('personal-open');
      var shift = btn.getBoundingClientRect().top - before;
      if (shift) window.scrollBy(0, shift);
    }

    function close() {
      stopAll();
      setOpen(false);
      if (reduced() || !cards.length || typeof cards[0].animate !== 'function') { collapse(); return; }
      running = cards.map(function (card) {
        return card.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: OUT_MS, easing: 'ease-in', fill: 'forwards' }
        );
      });
      var mine = running;
      running[running.length - 1].finished.then(function () {
        if (running !== mine) return; // re-opened mid-fade
        collapse();
        stopAll();
      }, function () { /* cancelled by a re-open */ });
    }

    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-expanded') === 'true') close(); else open();
    });
  }

  function init() {
    document.querySelectorAll('[data-personal-toggle]').forEach(setup);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
