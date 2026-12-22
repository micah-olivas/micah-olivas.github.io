// Click a paper picture to enlarge it.
//
// The enlarged picture is laid out at its real size and only *starts* scaled down
// to the thumbnail. Zooming the thumbnail up instead (what medium-zoom does) makes
// the browser stretch the small version, which looks blurry on high-density screens.
//
// A picture can carry:
//   data-zoom-src    a larger file, loaded only on click
//   data-zoom-still  a light, sharp still of its first frame, shown while that file loads
//   data-zoom-note   a short line under the enlarged picture
(function () {
  const MAX_SIDE = 640; // px on screen, so a 1280 px file stays sharp at 2x
  const TIMING = { duration: 300, easing: "cubic-bezier(0.2, 0, 0.2, 1)" };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const NOTE_SPACE = 44; // px kept free under the picture for its note
  const SCROLL_SLACK = 40; // px the page may still drift (a scroll settling) before the picture closes
  let close = null;

  // Fetch the stills once the page has settled, so a click never shows a stretched thumbnail.
  const stills = new Map();
  function still(url) {
    if (!stills.has(url)) {
      const image = new Image();
      image.src = url;
      stills.set(url, image);
    }
    return stills.get(url);
  }
  addEventListener("load", () => {
    for (const thumb of document.querySelectorAll("[data-zoom-still]")) still(thumb.dataset.zoomStill);
  });

  // Where the picture itself sits inside its (square) thumbnail box.
  function pictureBox(thumb) {
    const box = thumb.getBoundingClientRect();
    const scale = Math.min(box.width / thumb.naturalWidth, box.height / thumb.naturalHeight);
    const width = thumb.naturalWidth * scale;
    const height = thumb.naturalHeight * scale;
    return { width, height, left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2 };
  }

  function open(thumb) {
    if (close || !thumb.naturalWidth) return;

    const overlay = document.createElement("div");
    overlay.className = "zoom-overlay";
    const backdrop = document.createElement("div");
    backdrop.className = "zoom-backdrop";
    const picture = document.createElement("img");
    picture.className = "zoom-picture";
    picture.alt = thumb.alt;
    picture.src = thumb.currentSrc || thumb.src;
    picture.style.filter = getComputedStyle(thumb).filter; // keeps the dark mode invert

    const noteSpace = thumb.dataset.zoomNote ? NOTE_SPACE : 0;
    const space = Math.min((innerWidth * 0.92) / thumb.naturalWidth, (innerHeight * 0.88 - noteSpace) / thumb.naturalHeight);
    const scale = Math.min(space, MAX_SIDE / Math.max(thumb.naturalWidth, thumb.naturalHeight));
    const width = Math.round(thumb.naturalWidth * scale);
    const height = Math.round(thumb.naturalHeight * scale);
    const left = Math.round((innerWidth - width) / 2);
    const top = Math.round((innerHeight - height - noteSpace) / 2);
    Object.assign(picture.style, { width: width + "px", height: height + "px", left: left + "px", top: top + "px" });

    // Sharpest file so far: thumbnail, then the still, then the large file.
    let sharpness = 0;
    const show = (image, level) => {
      const use = () => {
        if (level > sharpness) { sharpness = level; picture.src = image.src; }
      };
      if (image.complete && image.naturalWidth) use();
      else image.addEventListener("load", use, { once: true });
    };
    if (thumb.dataset.zoomStill) show(still(thumb.dataset.zoomStill), 1);
    if (thumb.dataset.zoomSrc) {
      const large = new Image();
      large.src = thumb.dataset.zoomSrc;
      show(large, 2);
    }

    const asThumbnail = () => {
      const from = pictureBox(thumb);
      return `translate(${from.left - left}px, ${from.top - top}px) scale(${from.width / width})`;
    };
    const timing = Object.assign({}, TIMING, reducedMotion.matches ? { duration: 0 } : {});

    overlay.append(backdrop, picture);
    let note = null;
    if (thumb.dataset.zoomNote) {
      note = document.createElement("p");
      note.className = "zoom-note";
      note.textContent = thumb.dataset.zoomNote;
      note.style.top = top + height + 12 + "px";
      overlay.append(note);
      note.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    }
    document.body.append(overlay);
    thumb.style.visibility = "hidden";
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    picture.animate([{ transform: asThumbnail() }, { transform: "none" }], timing);

    const onKey = (event) => event.key === "Escape" && close();
    const startY = scrollY;
    const startWidth = innerWidth;
    const onScroll = () => {
      if (Math.abs(scrollY - startY) > SCROLL_SLACK) close();
    };
    // Phones resize the page when their toolbar slides away, so only a new width counts.
    const onResize = () => {
      if (innerWidth !== startWidth) close();
    };
    close = () => {
      close = () => {};
      removeEventListener("keydown", onKey);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
      const closing = Object.assign({ fill: "forwards" }, timing);
      backdrop.animate([{ opacity: 1 }, { opacity: 0 }], closing);
      if (note) note.animate([{ opacity: 1 }, { opacity: 0 }], closing);
      picture.animate([{ transform: "none" }, { transform: asThumbnail() }], closing).onfinish = () => {
        thumb.style.visibility = "";
        overlay.remove();
        close = null;
      };
    };
    overlay.addEventListener("click", () => close());
    addEventListener("keydown", onKey);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
  }

  document.addEventListener("click", (event) => {
    const thumb = event.target.closest("[data-zoomable]");
    if (thumb) open(thumb);
  });
})();
