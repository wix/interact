/* ===============================================================================================
   CHAPTER HEADERS — ONE RIG, TWO VARIATIONS, NO OTHERS

   The designer, 17 Aug 2026: "i want header behaviour to act the same in ALL CHAPTERS. there are only two
   variations, with shrink and sticky, and without. thats it. i do not want to edit this again in
   the future."

   That last sentence is why this file exists. The morph used to be an 80-line IIFE pasted into
   every chapter that had a header — five copies in chapters/, five more in chapters-v2/. They were
   behaviourally identical except for ONE line: chapters/config-object.html still computed its
   banner height as `flow.offsetWidth * 0.625` while the other nine used the height law below. That
   is a difference you can only see by resizing the window, and it is the entire bug she reported.
   Ten copies of one behaviour is a machine for producing exactly that. There is now one copy.

   ── THE TWO VARIATIONS ────────────────────────────────────────────────────────────────────────

   A. MORPH — shrink + sticky.  Needs this file.
      A full-width banner drawn over an empty scroll runway at the top of the chapter. Scrolling
      through the runway retracts the banner's RIGHT edge toward a static top-left corner and eases
      its height down until it is the 1:1 square of the left rail; it then pins beside the article
      and releases top-aligned to a named anchor. Markup: .ch-runway + .sticky-section >
      .sticky-demo > .tg-preview, then one mountChapterHeader() call.
      Used by: viewenter, viewprogress, click-hover, pointermove, config-object.

   B. STATIC — a wide banner that scrolls away with the article. Needs NO JavaScript at all.
      Markup: .ch-banner > .tg-preview. Height comes from --doc-hero-h in CSS, so it is correct
      on first paint with no script running. Do not add one.
      Used by: what-is-a-trigger.

   Both variations take their height from the SAME declaration — --doc-hero-h in
   docs-chapter.css. Below 1280 (the grid collapse) A BECOMES B — there is no left rail to shrink
   into, so the morph parks and the header is a static wide banner — and below 820 both become a
   3:4 portrait (--doc-hero-mobile-ar). Two variations, two breakpoints; see the header block at the end of
   docs-chapter.css for why those are not the same number. If a header ever needs to look
   different, it is one of these two and the difference belongs in the example, not in the rig.

   ── WHAT "RESPONSIVE" MEANS FOR A HEADER ──────────────────────────────────────────────────────

   The designer, 16 Aug 2026: "responsive meaning not scaling down in height. not a jump in size, a fluid
   change in width."

   THE BANNER HOLDS ITS HEIGHT AND ONLY ITS WIDTH FOLLOWS THE WINDOW. It must never scale down as
   a whole. That is the property --doc-hero-h exists to guarantee: three terms and no breakpoints,
   with the only width-dependent term inert above ~975px. Reading it here rather than recomputing
   it is deliberate — a JS copy of the formula is the drift this file removes.
   =============================================================================================== */
(function (global) {
  'use strict';

  /* ── the shape of the motion. One set of numbers for the whole site. ────────────────────────
     RUNWAY_RATIO  runway height = header height × this. It is the shrink DISTANCE: longer ⇒ the
                   morph reads slower for the same scroll speed.
     WIDTH_STAGE   the width finishes retracting this far into the runway. Well under 1 so the
                   square forms while the article is still below the banner and is never covered.
     GAP           the article's resting gap below the banner while it is still wide.
     MOBILE_Q      THE ONE-COLUMN BREAKPOINT FROM docs-chapter.css, and it must stay equal to it.
                   Below it there is no left rail to shrink INTO, so there is no morph — see
                   park(). It was 820 while the grid collapsed there; it moved to 1279 with the
                   grid on 18 Aug 2026. If the collapse ever moves again, this moves with it —
                   they are one number written twice, and the CSS cannot be read from here
                   because a media query is not a custom property. */
  var RUNWAY_RATIO = 1.6;
  var WIDTH_STAGE  = 0.30;
  var GAP          = 40;
  var MOBILE_Q     = '(max-width: 1279px)';

  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* THE HEIGHT LAW, RESOLVED FROM CSS — not reimplemented here.
     --doc-hero-h is a clamp() of viewport units, so getComputedStyle would hand back the
     unresolved token string. A throwaway element with that height resolves it exactly, which keeps
     docs-chapter.css the single place the header height is defined. Called on load / resize /
     breakpoint change only — never from the scroll handler. */
  function headerHeight() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:0;left:-9999px;width:0;visibility:hidden;' +
                          'pointer-events:none;height:var(--doc-hero-h)';
    document.body.appendChild(probe);
    var h = probe.getBoundingClientRect().height;
    probe.parentNode.removeChild(probe);
    if (h < 1) {
      // Only reachable if docs-chapter.css did not load, in which case the page has no styling at
      // all. Say so rather than silently mirroring the formula and letting the two drift apart.
      console.warn('[chapter-header] --doc-hero-h is not defined; is docs-chapter.css loaded?');
      return 400;
    }
    return h;
  }

  function el(ref) {
    return typeof ref === 'string' ? document.getElementById(ref) : ref;
  }

  /* ── mount ──────────────────────────────────────────────────────────────────────────────────
     opts.preview   id of the .tg-preview that holds the example iframe   (required)
     opts.home      id of the .sticky-demo it settles into                (required)
     opts.section   id of the .sticky-section wrapping demo + article     (required)
     opts.runway    id of the empty .ch-runway above the section          (required)
     opts.release   id of the block the square releases top-aligned to. This is an editorial
                    choice, the one thing that legitimately differs per chapter: it is where the
                    prose takes over from the demo. Pin it by ID, never positionally — a
                    querySelector('table') grabs whichever table happens to come first and a later
                    content edit silently moves the release point.
     opts.fallback  optional selector, used only if opts.release is missing from the DOM. Defaults
                    to the section's bottom.
     Returns { refit, measure } so a caller can force a re-measure (e.g. after a modal closes). */
  global.mountChapterHeader = function (opts) {
    opts = opts || {};
    var preview = el(opts.preview);
    var home    = el(opts.home);
    var section = el(opts.section);
    var runway  = el(opts.runway);
    if (!preview || !home || !section || !runway) return null;

    var flow = section.querySelector('.flow') || document.querySelector('.flow');
    if (!flow) return null;

    var release = el(opts.release) ||
                  (opts.fallback ? section.querySelector(opts.fallback) : null);

    // Constants measured ONCE (load + resize). The scroll handler never reads the DOM.
    var C = null;

    function measure() {
      flow.style.transform = 'none';                  // measure the UNtransformed layout
      var y = global.pageYOffset;
      var H0 = headerHeight();
      var RH = Math.round(H0 * RUNWAY_RATIO);
      runway.style.height = RH + 'px';                // set ONCE — no scroll-linked reflow
      var sr = section.getBoundingClientRect();
      var hr = home.getBoundingClientRect();
      var rr = runway.getBoundingClientRect();
      C = {
        Wf: sr.width,                                 // full banner width (all 12 columns)
        Ws: hr.width,                                 // settled square side (left column width)
        left: sr.left,                                // STATIC left edge (content-left)
        top: rr.top + y,                              // STATIC top (runway top, below the sub-nav)
        H0: H0,
        RH: RH,
        release: (release ? release.getBoundingClientRect().top : sr.bottom) + y
      };
      update();
    }

    function update() {
      if (!C || preview.parentElement !== home) return;   // skip while expanded in the modal
      var y = global.pageYOffset;
      var p = clamp(y / C.RH, 0, 1);
      // WIDTH retracts over the first stage so the square forms while the article is still below
      // it; HEIGHT eases down across the whole runway. Both land on Ws → a 1:1 square.
      var w = C.Wf + (C.Ws - C.Wf) * ease(clamp(p / WIDTH_STAGE, 0, 1));
      var h = C.H0 + (C.Ws - C.H0) * ease(p);
      var top = Math.min(C.top, C.release - y);           // pinned, then TOP-aligned to the anchor
      preview.classList.add('ch-fixed');
      preview.style.left   = C.left + 'px';
      preview.style.top    = top + 'px';
      preview.style.width  = w + 'px';
      preview.style.height = h + 'px';
      // Keep the article tracking JUST BELOW the banner instead of sitting at the far bottom of the
      // runway — that closes the top gap while keeping the shrink slow. It settles beside the square
      // exactly at the runway's end (offset 0 ⇒ no permanent shift, no jump).
      var wanted  = (C.H0 + GAP) * (1 - p * p);
      var natural = C.RH * (1 - p);
      var D = (y < C.RH) ? (wanted - natural) : 0;         // 0 past the runway → normal scroll
      flow.style.transform = 'translateY(' + D + 'px)';
    }

    /* ── BELOW THE COLLAPSE: NO MORPH ─────────────────────────────────────────────────────────
       The designer, 16 Aug 2026: "in mobile, we dont need the acroll resize animation for the header since
       the design is one column. the header ratio on mobile should be square, no scroll animation."

       The reason is the layout, not the device, so the rule follows the layout: it applies from
       the one-column breakpoint down, and it is the CSS — not this file — that then decides
       whether the parked header is a wide banner (≤1279) or 3:4 portrait (≤820).

       At the one-column breakpoint there is no left rail for the banner to shrink INTO, so the
       morph has nowhere to travel and its full-width start is the wrong shape for a phone. park()
       undoes everything a wider layout applied — including flow's inline transform, which the
       !important rules in docs-chapter.css cannot reach, so the guard has to live here as well as
       there. The media query is watched alongside resize so rotating a device lands correctly. */
    var MOBILE = global.matchMedia(MOBILE_Q);
    function park() {
      preview.classList.remove('ch-fixed');
      preview.style.cssText = '';
      runway.style.height = '0px';
      flow.style.transform = '';
    }
    function refit() { if (MOBILE.matches) { park(); return; } measure(); }

    var ticking = false;
    global.addEventListener('scroll', function () {
      if (MOBILE.matches || ticking) return;
      ticking = true;
      global.requestAnimationFrame(function () { update(); ticking = false; });
    }, { passive: true });
    global.addEventListener('resize', refit, { passive: true });
    global.addEventListener('load', refit);            // re-measure after fonts/layout settle
    MOBILE.addEventListener('change', refit);
    refit();

    /* Exposed so the geometry can be measured without waiting on a rAF — the scroll handler is
       rAF-throttled, and a headless browser will not reliably run rAF in a background frame, which
       makes "did the morph run?" untestable otherwise. refit() re-measures and repaints at the
       current scroll offset, exactly as a resize does. Also handy from the console. */
    var api = { refit: refit, measure: measure };
    global.__chapterHeader = api;
    return api;
  };
})(window);
