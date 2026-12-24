// Prefetch internal destinations on hover/touchstart so navigation feels
// instant. The browser loads the target HTML into the HTTP cache before
// the click fires — by the time the click lands, the new
// page is already sitting in cache waiting to parse.
//
// Scope: same-origin HTML pages only. Skips hashes, downloads, explicit
// target=_blank, rel=external, and anything already prefetched.

(function () {
  var prefetched = new Set();
  var origin = location.origin;

  function shouldPrefetch(a) {
    if (!a || !a.href) return false;
    // Skip links marked as external or opening new tabs
    if (a.target && a.target !== '' && a.target !== '_self') return false;
    if (a.hasAttribute('download')) return false;
    var rel = (a.getAttribute('rel') || '').toLowerCase();
    if (rel.indexOf('external') >= 0 || rel.indexOf('noreferrer') >= 0) return false;

    var url;
    try { url = new URL(a.href, location.href); } catch (e) { return false; }

    if (url.origin !== origin) return false;
    // Already on this page (or just a fragment jump) — nothing to fetch
    if (url.pathname === location.pathname && url.search === location.search) return false;
    if (prefetched.has(url.href)) return false;
    // Skip obvious asset URLs — prefetch is meant for HTML documents
    if (/\.(pdf|png|jpe?g|gif|webp|svg|zip|gz|mp4|mp3)$/i.test(url.pathname)) return false;
    return true;
  }

  function prefetch(a) {
    if (!shouldPrefetch(a)) return;
    var url = new URL(a.href, location.href).href;
    prefetched.add(url);
    download(url);
  }

  // Safari ignores <link rel="prefetch">, so there a plain low-priority fetch
  // puts the page in the HTTP cache instead (GitHub Pages lets it be reused for
  // 10 minutes), and the tap that follows loads from there.
  var hint = document.createElement('link');
  var canHint = !!(hint.relList && hint.relList.supports && hint.relList.supports('prefetch'));

  function download(url) {
    if (!canHint) {
      fetch(url, { priority: 'low', credentials: 'same-origin' })
        .then(function (r) { return r.arrayBuffer(); })
        .catch(function () { /* the real navigation will try again */ });
      return;
    }
    var link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = url;
    // `as=document` helps browsers pick the right cache partition so the
    // subsequent navigation actually uses the prefetched response.
    if (/\/$|\.html$/.test(url)) link.as = 'document';
    document.head.appendChild(link);
  }

  // Delegate so newly-inserted links (e.g. via DOM updates) are covered too.
  function onPointer(e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a) prefetch(a);
  }

  // mouseover fires when the cursor enters the link bounds — gives us the
  // ~100-300ms between "aiming at link" and "clicking" to prefetch.
  document.addEventListener('mouseover', onPointer, { passive: true });
  // touchstart is the mobile equivalent: fingers down → prefetch before lift.
  document.addEventListener('touchstart', onPointer, { passive: true });
  // focusin covers keyboard navigation.
  document.addEventListener('focusin', onPointer);

  // Viewport prefetch: any internal link scrolled into view gets prefetched
  // during browser idle time. For a small personal site this effectively
  // preloads the whole navbar (always visible) plus any in-page links
  // before the user even thinks about clicking. Idle-gated so it never
  // competes with real work; respects Save-Data and slow-connection hints
  // so we don't burn mobile data.
  //
  // This is the quicklink.js / Astro / Next.js pattern — widely used
  // because it nails the balance: navigation feels instant, data cost is
  // bounded (each HTML page is a few KB), and the browser already
  // de-duplicates requests.
  var conn = navigator.connection || {};
  if (conn.saveData) return;
  if (conn.effectiveType && /2g/.test(conn.effectiveType)) return;
  if (!('IntersectionObserver' in window)) return;

  var idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 1); };

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      idle(function () { prefetch(entry.target); }, { timeout: 2000 });
    });
  }, { rootMargin: '200px' });

  // The CV page also needs the PDF viewer and the PDF. Get them once this page
  // has gone quiet, so the CV draws right away.
  var cvFiles = (document.currentScript && document.currentScript.getAttribute('data-cv-files')) || '';
  function warmCv() {
    if (document.querySelector('.cv-pages')) return;
    try {
      if (sessionStorage.getItem('cv-warm')) return;
      sessionStorage.setItem('cv-warm', '1');
    } catch (e) {}
    cvFiles.split(/\s+/).filter(Boolean).forEach(function (f) { fetch(f, { priority: 'low' }).then(function (r) { return r.arrayBuffer(); }).catch(function () {}); });
  }

  function observeLinks() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      if (shouldPrefetch(links[i])) io.observe(links[i]);
    }
  }

  // Wait for the page to finish loading before starting — the initial
  // render + its own asset fetches get priority.
  function start() {
    idle(observeLinks);
    setTimeout(warmCv, 1500);
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
