// Smooth page loading: hold the page at opacity 0 until it's truly ready to
// reveal so no reflow/decoding jitter happens under the fade. We wait for:
//   1. DOM parsed
//   2. Web fonts ready (any swap must happen before the reveal)
//   3. Eager above-the-fold images decoded (so raster pops don't land mid-fade)
// We also size body.padding-top to the actual navbar height BEFORE revealing,
// so the al-folio progress bar's late (window.onload) padding override no
// longer causes a visible shift under the fade.
// Capped at 600ms so slow networks don't block the reveal indefinitely, and a
// 1500ms safety net guarantees we always reveal.

(function () {
  var revealed = false;

  function syncBodyPaddingToNavbar() {
    var nav = document.getElementById('navbar');
    if (!nav) return;
    var h = nav.getBoundingClientRect().height;
    if (h > 0) {
      document.body.style.paddingTop = h + 'px';
      try { sessionStorage.setItem('nav-h:' + (innerWidth <= 576), h + 'px'); } catch (e) {}
    }
  }

  function showPage() {
    if (revealed) return;
    revealed = true;
    // Sync padding synchronously before committing the reveal so the fade
    // runs over the final layout.
    syncBodyPaddingToNavbar();

    // Hint the compositor that opacity + filter are about to animate, but
    // ONLY for the duration of the animation. Leaving will-change on forever
    // pins a GPU layer that becomes expensive on pages whose content grows
    // after load (notably the CV page after pdf.js renders).
    var main = document.querySelector('.container[role="main"]');
    if (main) {
      // CV page uses a plain opacity fade (see _custom.scss — blur is scoped
      // out because pdf.js fights the main thread during reveal). Don't hint
      // `filter` there or we pin a GPU layer over the entire multi-thousand-
      // pixel-tall container for an animation that never runs.
      var isCv = !!document.querySelector('.cv-pages');
      main.style.willChange = isCv ? 'opacity' : 'opacity, filter';
      main.addEventListener('animationend', function onDone(e) {
        if (e.target !== main) return; // ignore descendant animations
        main.removeEventListener('animationend', onDone);
        main.style.willChange = 'auto';
        // The animation's `forwards` fill outranks inline styles, so a
        // leftover blur(0) would keep the page on a composited layer and
        // rasterize thin rounded borders grainy. Drop the animation and pin
        // the resting state so the layer is released.
        main.style.animation = 'none';
        main.style.opacity = '1';
        main.style.filter = 'none';
      });
    }

    // Two rAFs so the browser is guaranteed to have committed a paint at
    // opacity 0 before the animation keyframe application — belt and
    // braces for the mobile Safari paint batcher.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        document.body.classList.add('page-loaded');
      });
    });
  }

  function whenParsed(cb) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', cb, { once: true });
    } else {
      cb();
    }
  }

  function eagerImagesReady() {
    var imgs = Array.prototype.slice.call(
      document.querySelectorAll('img:not([loading="lazy"])')
    );
    if (!imgs.length) return Promise.resolve();
    return Promise.all(imgs.map(function (img) {
      if (typeof img.decode === 'function') {
        return img.decode().catch(function () { /* broken image, ignore */ });
      }
      if (img.complete) return Promise.resolve();
      return new Promise(function (r) {
        img.addEventListener('load', r, { once: true });
        img.addEventListener('error', r, { once: true });
      });
    }));
  }

  // Later pages in a visit show as soon as they paint: no waiting for fonts or
  // images, no fade (CSS: html.nav-seen). The browser cross-fades between pages
  // itself where it can (@view-transition in _custom.scss).
  if (document.documentElement.classList.contains('nav-seen')) {
    revealed = true;
    whenParsed(function () {
      syncBodyPaddingToNavbar();
      document.body.classList.add('page-loaded');
    });
    window.addEventListener('resize', syncBodyPaddingToNavbar);
    return;
  }

  whenParsed(function () {
    var fontsReady = (document.fonts && document.fonts.ready)
      ? document.fonts.ready
      : Promise.resolve();
    var cap = new Promise(function (r) { setTimeout(r, 600); });
    Promise.race([
      Promise.all([fontsReady, eagerImagesReady()]),
      cap,
    ]).then(showPage);
  });

  // Keep padding in sync on viewport resize (URL bar collapse, rotation)
  window.addEventListener('resize', syncBodyPaddingToNavbar);

  // Safety net in case something prevents the above from firing
  setTimeout(showPage, 1500);
})();
