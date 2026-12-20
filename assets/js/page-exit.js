// Page exit animation: mirror of page-load.js, running in reverse on
// internal link clicks. The browser commits to a new page the instant we
// call location.href, tearing down the current DOM — so we delay navigation
// until a short fade-out finishes (with a safety timer in case it doesn't).
//
// The fade runs through the Web Animations API, not a CSS class. A class
// can't win here: page-load.js pins `animation: none` inline on <main> once
// the entrance settles (to release the compositor layer), and the in-session
// entrance rule (html.nav-seen body.page-loaded …) out-specifies any simple
// exit selector — between them the CSS exit never ran, and every click just
// froze for the fallback delay before cutting to the next page. element.animate()
// is unaffected by either and sits above CSS animations in the cascade.
//
// Navbar is intentionally NOT animated out — matches the "navbar is
// preserved across in-session navigation" feel from page-load.js
// (html.nav-seen suppresses its re-entrance).

(function () {
  var EXIT_MS = 220;        // fade-out length (page-focus-quick enters in 0.24s)
  var REDUCED_MS = 100;     // prefers-reduced-motion: quick plain fade
  var FALLBACK_MS = 360;    // never block navigation longer than this
  var RECOVER_MS = 4000;    // still here after navigating? (stopped load, odd link)
  var exiting = false;
  var fade = null;          // the running exit Animation, so it can be cancelled

  // Expose for swipe-nav.js (and anything else that programmatically routes
  // to an internal URL) so the exit animation plays for that path too.
  window.__pageExit = exitTo;

  function isHomeUrl(url) {
    try {
      var u = new URL(url, location.href);
      var p = u.pathname.replace(/\/+$/, '') || '/';
      return p === '/';
    } catch (err) { return false; }
  }

  // Put the page back as it was: used when the browser restores this page
  // from the back/forward cache, and when a navigation never unloads us.
  function restore() {
    exiting = false;
    if (fade) { fade.cancel(); fade = null; }
    document.body.classList.remove('page-exiting');
    document.body.classList.remove('brand-exiting');
    var main = document.querySelector('.container[role="main"]');
    if (main) main.style.willChange = '';
  }

  function exitTo(url) {
    // A second click while the first navigation is still loading: go there
    // now rather than ignoring it (which made links feel dead on slow loads).
    if (exiting) { location.href = url; return; }
    exiting = true;

    var body = document.body;
    var main = document.querySelector('.container[role="main"]');

    // No main element, or no Web Animations support? Just navigate.
    if (!main || typeof main.animate !== 'function') { location.href = url; return; }

    // Going home? The destination has no navbar-brand, so fade the brand
    // out alongside the main content instead of letting it snap away when
    // the new page lands. Non-home → non-home keeps the brand static.
    if (isHomeUrl(url) && document.querySelector('.navbar-brand')) {
      body.classList.add('brand-exiting');
    }
    body.classList.add('page-exiting');   // state hook; the fade itself is below

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // CV page: plain opacity, no blur — pdf.js canvases make a blur over the
    // whole multi-page container drop frames (same as its entrance).
    var blur = !reduce && !document.querySelector('.cv-pages');
    main.style.willChange = blur ? 'opacity, filter' : 'opacity';
    fade = main.animate(
      blur
        ? [{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(6px)' }]
        : [{ opacity: 1 }, { opacity: 0 }],
      {
        duration: reduce ? REDUCED_MS : EXIT_MS,
        easing: reduce ? 'linear' : 'cubic-bezier(0.4, 0.0, 1, 1)',
        fill: 'forwards'
      }
    );

    var navigated = false;
    function go() {
      if (navigated) return;
      navigated = true;
      location.href = url;
      // If this page is still showing a while later, the navigation didn't
      // replace it (the link was a download, or the load was stopped). Don't
      // leave the content faded out.
      setTimeout(function () {
        if (document.visibilityState === 'visible') restore();
      }, RECOVER_MS);
    }
    fade.finished.then(go, go);
    // Hard cap — if the animation never finishes (background tab, dropped
    // frames), still navigate.
    setTimeout(go, FALLBACK_MS);
  }

  // Files the browser may download or hand to a viewer rather than render as
  // a page: open them directly, no fade (a download would never unload us).
  var FILE_RE = /\.(pdf|png|jpe?g|gif|webp|svg|zip|gz|bib|txt|csv|mp4|mp3|docx?|pptx?|xlsx?)$/i;

  function shouldIntercept(a, e) {
    if (!a || !a.getAttribute('href')) return false;
    if (e.defaultPrevented) return false;
    if (e.button !== 0) return false;                               // left click only
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false; // new-tab modifiers
    if (a.hasAttribute('download')) return false;
    // target="_blank" etc. → browser handles in a new context, don't intercept
    var tgt = a.getAttribute('target');
    if (tgt && tgt !== '' && tgt !== '_self') return false;
    // rel="external" opt-out
    if ((a.getAttribute('rel') || '').split(/\s+/).indexOf('external') !== -1) return false;

    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return false; }
    if (url.origin !== location.origin) return false;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (FILE_RE.test(url.pathname)) return false;

    // Same-page hash link: let the browser handle it natively (smooth scroll
    // or jump) — we don't want to fade out the page for an in-page jump.
    if (url.pathname === location.pathname
        && url.search === location.search
        && url.hash) {
      return false;
    }
    // Link back to the exact same URL — no-op, don't animate.
    if (url.href === location.href) return false;

    return true;
  }

  document.addEventListener('click', function (e) {
    // closest() handles clicks on nested elements inside the anchor.
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (!shouldIntercept(a, e)) return;
    e.preventDefault();
    exitTo(a.href);
  });

  // Back/forward cache: the page comes back exactly as we left it — faded
  // out by the finished (filled) exit animation. Undo it so the page is
  // usable, and reset the guard so future clicks animate again.
  window.addEventListener('pageshow', restore);
})();
