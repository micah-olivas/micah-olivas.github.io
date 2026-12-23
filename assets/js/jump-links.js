// Bio links that point at something further down the page, e.g.
//   [uSort-M](#olivas2025usortm)
// Glide to the element, then give it one soft highlight on arrival so it's
// clear what the link meant. Without JS they're plain anchor links.

(function () {
  var intro = document.querySelector('.about-intro');
  if (!intro) return;
  var run = 0; // latest click wins

  // Resolve once the target has stopped moving (or after 1.5s regardless).
  // Watching its position works everywhere; `scrollend` doesn't.
  function settled(el, done) {
    var last = null, still = 0, start = performance.now();
    (function tick(now) {
      var top = Math.round(el.getBoundingClientRect().top);
      still = top === last ? still + 1 : 0;
      last = top;
      if (still > 6 || now - start > 1500) done();
      else requestAnimationFrame(tick);
    })(start);
  }

  // The highlight itself is CSS (.jump-flash in _custom.scss).
  function flash(el) {
    el.classList.remove('jump-flash');
    void el.offsetWidth; // restart it if it's already running
    el.classList.add('jump-flash');
    el.addEventListener('animationend', function done(e) {
      if (e.animationName !== 'jump-flash') return;
      el.removeEventListener('animationend', done);
      el.classList.remove('jump-flash');
    });
  }

  intro.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var target = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!target) return;
    e.preventDefault();

    var mine = ++run;
    if (location.hash !== a.hash) history.pushState(null, '', a.hash); // so Back returns to the bio
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    target.setAttribute('tabindex', '-1'); // keyboard and screen readers follow along
    target.focus({ preventScroll: true });
    settled(target, function () {
      if (mine === run) flash(target.querySelector('.pub-row') || target);
    });
  });
})();
