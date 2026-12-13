/* =============================================================================
   vx-host — tells an example whether the SITE is in its mobile layout.
   -----------------------------------------------------------------------------
   The designer, 18 Aug 2026: "this messege should appear only on the mobile brekpoint
   and not on desktop."

   ⚠ AN EXAMPLE CANNOT ANSWER THAT FROM ITS OWN WIDTH, and this is the whole
   reason this file exists rather than a media query. An example is an iframe, so
   `innerWidth` inside it is the DEMO's width, not the device's — and the two
   ranges overlap almost exactly: a demo beside a desktop article is 340–480px,
   and a phone frame is 320–720px. A width query inside the example would fire on
   a desktop reader's header and stay silent on a large phone. The only viewport
   that knows which layout the site is in is the HOST page's.

   So: read the parent's width, and set `vx-mobile` on <html> below the site's
   phone breakpoint. Anything that should only appear on a phone hangs off that
   class — see .vx-hint--mobile in visual-example.css.

   820 is the site's PHONE breakpoint, the one the designer names "mobile" ("in mobile …
   the header ratio on mobile should be square"): below it a chapter header is a
   1:1 square and the page is a phone layout. It is deliberately NOT 1280 — that
   is where the docs merely drop to one column, which a desktop reader with a
   narrow window is also in. Kept in step with docs-chapter.css by hand; there is
   one number here and it is this one.

   Opened standalone (the example's own "Full screen"), `parent === window` and it
   falls back to its own width, which is then the real viewport and correct.
   ============================================================================= */
(function () {
  'use strict';

  var MOBILE = 820;

  /* null means "the host is unreadable", which is NOT the same as "there is no
     host" — see apply(). Standalone (Full screen, or the file opened directly)
     parent === window and our own width IS the viewport, which is the right
     answer. */
  function hostWidth() {
    try {
      return window.parent !== window ? window.parent.innerWidth : window.innerWidth;
    } catch (e) {
      return null;          // cross-origin — see the file:// note in apply()
    }
  }

  /* ⚠ THE file:// FALLBACK IS NOT OPTIONAL, and getting it wrong is silent.
     Chrome gives every file:// document its own opaque origin unless it is run
     with --allow-file-access-from-files, so a chapter opened by double-clicking
     it CANNOT read `parent.innerWidth` from inside an example — it throws. The
     first version of this file caught that and fell back to `window.innerWidth`,
     which is the DEMO's width, i.e. precisely the number this file exists to
     avoid trusting: a 393px demo beside a 1440px desktop article would have read
     as "mobile" and printed the message on a desktop.

     So when the host is unreadable, fall back to the DEVICE rather than to a
     meaningless width. `(hover: none)` is the honest proxy — it is exactly the
     phones-and-tablets set, and it is never true on the desktop the width test
     was there to exclude. The two rules then agree everywhere that matters and
     differ only where the host is unreadable anyway.

     Served over http:// (a dev server, or the real site) the parent is
     same-origin and the breakpoint is used as intended. */
  /* Anything that reads the class ONCE — a JS-built composition, an interact config assembled at
     load — is stale the moment the breakpoint is crossed. So a flip is announced, and an example
     that cannot rebuild itself in place can listen and reload.

     The designer, 18 Aug 2026: "when i resize the browser window from mobile to desktop, the viewenter
     specifically does not change to the desktop version and keep having the same small path. same
     from desktop to mobile resize." The CSS half switched correctly; the creature's route, its band
     and the dropped interactions did not, because all three are decided in script at boot. */
  var last = null;

  function apply() {
    var w = hostWidth();
    var mobile = (w !== null)
      ? w <= MOBILE
      : !window.matchMedia('(hover: hover)').matches;
    document.documentElement.classList.toggle('vx-mobile', mobile);
    if (last !== null && mobile !== last) {
      window.dispatchEvent(new CustomEvent('vx-breakpoint', { detail: { mobile: mobile } }));
    }
    last = mobile;
  }

  apply();
  /* The iframe is width:100% of its column, so it resizes whenever the host does —
     our own resize event is the reliable signal. The parent listener is a belt for
     the case where the host changes layout without changing our box. */
  window.addEventListener('resize', apply, { passive: true });
  try {
    if (window.parent !== window) {
      window.parent.addEventListener('resize', apply, { passive: true });
    }
  } catch (e) { /* cross-origin — our own resize is enough */ }
})();
