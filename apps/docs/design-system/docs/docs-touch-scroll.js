/* =========================================================================
   docs-touch-scroll — make a nested scroll container answer a finger, on any
   browser, by owning the gesture instead of asking the browser to route it.
   -------------------------------------------------------------------------
   WHY THIS EXISTS. Two places in the docs have a scroll container the browser
   will not scroll by touch, and they failed for the same underlying reason:
   something else claimed the gesture first.

     · an example inside an iframe — the chapter page is scrollable, so a phone
       gives a drag over the frame to the CHAPTER. Working in the full-screen
       modal and nowhere else is the signature: the modal's only relevant
       difference is that it sets `overflow: hidden` on the host body.
     · the mobile nav's menu card — a scroll container inside a fixed panel
       while the page behind it is locked.

   WHAT WAS TRIED FIRST, so nobody re-treads it:
     1. `overscroll-behavior: contain` inside the iframe. Fixed nothing — the
        frame never received the gesture, so there was nothing to contain.
     2. `touch-action` on the iframe ELEMENT, per-direction (`pan-down` at the
        top, `none` mid-way, `pan-up` at the end). Measured perfectly in
        Chrome's phone emulation and is invisible to WebKit, which does not
        consult the parent's iframe-element touch-action for a scroll starting
        inside the child document.
     3. Splitting the nav's scroller off its animated card, but leaving
        `will-change: transform` on the card — which promotes it and makes it a
        containing block exactly as a real transform does, so the split gained
        nothing. (That line is fixed in docs-nav-v2.css and is still worth
        keeping fixed; this file is the belt to it.)

   Each of those asked a browser to route a gesture a particular way. This does
   not ask: a NON-PASSIVE touchmove listener calls preventDefault, which cancels
   the default pan for that gesture — including an ancestor's scroll, across an
   iframe boundary — and then this code moves scrollTop itself. Nothing here is
   browser-specific, which is the point: the designer, 23 Aug 2026, "this needs to work
   on both ios and android."

   IT DECLINES RATHER THAN FORWARDING. When the container has no room left in
   the direction of travel, it does not call preventDefault, so the PAGE scrolls
   natively and keeps its flick momentum. The page is the thing a reader flicks;
   a page scrolled by hand would feel worse than the problem.

   AND IT CARRIES ITS OWN MOMENTUM. The designer, 23 Aug 2026: "the scroll seems a bit
   odd. it doesnt work as nicley as in the modal where it is more fluid." The
   first version was strictly 1:1 with the finger, which reads as sticky next to
   a native scroller, because a native one glides after release. So velocity is
   sampled over the last few moves and decayed after lift — see glide().
   ========================================================================= */
(function (global) {
  'use strict';

  var SLOP     = 4;      /* px of movement before committing to a direction. Deciding on the first
                            touchmove reads sub-pixel jitter as intent. */
  var EDGE     = 2;      /* px. scrollTop is fractional under a device pixel ratio, so an exact
                            comparison reports "not at the end" half a pixel short, and the
                            container would never release the page. */
  var TAU      = 230;    /* ms — momentum decay time constant. Tuned to sit close to a native
                            flick: 230 glides roughly a third of a second and stops cleanly. */
  var V_MIN    = 0.02;   /* px/ms — below this the glide is invisible, so stop and save the frames. */
  var V_MAX    = 4.5;    /* px/ms — a fast flick on a small element can sample absurdly high and
                            throw the content a screenful; clamp rather than trust the sample. */
  var SAMPLE_W = 90;     /* ms — velocity is averaged over this window, not over the whole gesture:
                            what matters is the speed the finger LEFT at. */

  function canScroll(el) {
    return el.scrollHeight - el.clientHeight > EDGE;
  }

  /* Room in the direction of travel. dy > 0 means the finger moved up, which increases scrollTop. */
  function hasRoom(el, dy) {
    if (!canScroll(el)) return false;
    return dy > 0 ? el.scrollTop < el.scrollHeight - el.clientHeight - EDGE
                  : el.scrollTop > EDGE;
  }

  /* NEAREST scrollable ancestor of the touch target, which is what native scroll chaining does —
     and "biggest scrollable element in the document" is what this used to do instead. That was
     wrong the moment an example had more than one: `combo what is trigger` has three, so a drag
     over one panel moved whichever panel happened to be largest, i.e. usually nothing the reader
     was touching. The designer, 23 Aug 2026: "what is trigger example doent scroll either." */
  function nearestScrollable(node, dy, opts) {
    var doc = opts.doc, se = doc.scrollingElement;
    var el = node && node.nodeType === 3 ? node.parentElement : node;
    while (el && el.nodeType === 1) {
      if (el === se || el === doc.body || el === doc.documentElement) break;
      var oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && hasRoom(el, dy)) return el;
      el = el.parentElement;
    }
    /* The document itself, but only where claiming it is wanted. Inside an iframe it is: the
       alternative is the host page stealing the gesture, which is the whole bug. On the host page
       it is NOT — the page must keep native scrolling and its momentum. */
    if (opts.claimDocument && se && hasRoom(se, dy)) return se;

    /* LAST RESORT: the biggest scroller in the document, even though the finger is not inside it.
       Not a guess — `combo what is trigger` needs it. Its chrome is laid OVER its scroller with
       `pointer-events: none`, so the element under the finger (.sc-tile) sits in a different
       subtree and the ancestor walk above legitimately finds nothing. Measured: the walk returned
       NONE while the composition had 254px of travel sitting right there.

       Confined to claimDocument, i.e. to an example's own frame, where there is one composition and
       taking its scroll is unambiguously what the reader meant. It is deliberately NOT allowed on
       the host page, where "some scroller elsewhere in the document" would be a wild guess. */
    if (opts.claimDocument) {
      var all = doc.querySelectorAll('*'), best = null, bestArea = -1;
      for (var i = 0; i < all.length; i++) {
        var n = all[i], o = getComputedStyle(n).overflowY;
        if ((o !== 'auto' && o !== 'scroll') || !hasRoom(n, dy)) continue;
        var area = n.clientWidth * n.clientHeight;
        if (area > bestArea) { bestArea = area; best = n; }
      }
      if (best) return best;
    }
    return null;
  }

  /* Move a scroller by `dy`, and pass whatever it could not absorb OUTWARDS.
     THE EXAMPLE OUTRANKS THE PAGE, AND THEN THE PAGE CONTINUES — in the SAME gesture. The designer,
     23 Aug 2026: "the scroll of the examples should be higher in hirarchy than the entire page -
     meaning visual example scroll should finish and then the page keeps going."

     This is the whole reason the leftover is computed rather than discarded. Once preventDefault has
     been called the browser will not start a native page scroll for that gesture, so absorbing the
     remainder and stopping would strand the reader mid-swipe and make them lift and swipe again.
     Applying the remainder to the outer scroller by hand is what makes one continuous gesture run
     the example to its end and then carry on down the page.

     Returns the distance actually consumed, so a glide knows when everything has stopped. */
  /* INSTANT, EXPLICITLY, BECAUSE A CSS `scroll-behavior: smooth` WOULD ANIMATE EVERY ASSIGNMENT.
     The designer, 23 Aug 2026: "on mobile, the viewenter header example scroll is working horibbly."
     viewenter-triangles.html:69 sets `scroll-behavior: smooth` so ITS scroll-to buttons glide — a
     good reason, and none of this code's business. But a finger-tracking scroll writes a new
     position every frame, and under `smooth` each write starts an animation the next write
     interrupts, so the content crawls along behind the finger: measured, 101px of finger produced
     39px of scroll, against 1:1 in the examples that do not set it.

     It also caused the page drift. `scrollTop` read straight after a smooth assignment is still the
     OLD value, so the movement looked unabsorbed and leaked outwards to the page — see apply().

     The fix is an INLINE `scroll-behavior: auto` around the write. Inline beats the stylesheet, a
     scrollTop assignment is synchronous, and the previous value is put back immediately — so the
     example's own scroll-to buttons stay smooth and only this write is instant. Chosen over
     `scrollTo({ behavior: 'instant' })` because a browser that does not know the 'instant' keyword
     silently falls back to 'auto', which honours the CSS smooth — failing in exactly the way this
     is meant to prevent, and without throwing anything to catch. */
  function setTop(el, v) {
    var prev = el.style.scrollBehavior;
    el.style.scrollBehavior = 'auto';
    el.scrollTop = v;
    el.style.scrollBehavior = prev;
  }

  /* `acc` carries a sub-pixel remainder ACROSS calls, and it is what stops the page creeping.
     The designer, 23 Aug 2026: "when i scroll an iframe the main scroll drifts a small amount during the
     scrolling of the iframe." A browser rounds scrollTop, so a fractional finger delta is always
     absorbed slightly short; treating that shortfall as "the example is full" chained a fraction of
     every frame to the page, and a few dozen frames of it is a visible drift. So the shortfall is
     only passed outwards when the scroller genuinely has NO room left that way — otherwise it is
     held here and added to the next frame, where it lands. */
  function apply(el, dy, chain, acc) {
    var want = dy + (acc ? acc.r : 0);
    if (acc) acc.r = 0;
    var before = el.scrollTop;
    setTop(el, before + want);
    var used = el.scrollTop - before;
    var left = want - used;
    if (!left) return used;
    if (hasRoom(el, left)) { if (acc) acc.r = left; return used; }   /* rounding, not an edge */
    if (chain) return used + chain(left);
    return used;
  }

  /* Momentum. Not a physics model — an exponential decay, which is what a native flick is close
     enough to, integrated per frame so the distance does not depend on frame rate. */
  function glide(el, v0, chain, cancelled) {
    var v = Math.max(-V_MAX, Math.min(V_MAX, v0));
    if (Math.abs(v) < V_MIN) return;
    var last = null;
    var acc = { r: 0 };   /* the glide needs its own remainder: v * dt is fractional every frame */
    var step = function (now) {
      if (cancelled()) return;
      if (last === null) { last = now; requestAnimationFrame(step); return; }
      var dt = Math.min(now - last, 40);   /* a dropped frame must not teleport the content */
      last = now;
      /* The glide chains too, so a flick that finishes the example flows on into the page instead
         of stopping dead at the boundary. */
      if (Math.abs(apply(el, v * dt, chain, acc)) < 0.5) return;   /* nothing moved: all at an end */
      v *= Math.exp(-dt / TAU);
      if (Math.abs(v) < V_MIN) return;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* opts.claimDocument — may the document's own scroller be taken over? See nearestScrollable.
     opts.only          — an element to confine this to; a gesture outside it is ignored entirely.
                          The nav uses it so the helper cannot touch anything else on the page. */
  function attach(doc, opts) {
    opts = opts || {};
    opts.doc = doc;

    var target = null;      /* the scroller this gesture owns, or null while undecided/declined */
    var acc = { r: 0 };     /* sub-pixel remainder for THIS gesture — see apply() */
    var decided = false;
    var lastY = 0;
    var samples = [];       /* {t, y} over the last SAMPLE_W ms */
    var gesture = 0;        /* bumped on every touchstart, so an in-flight glide can see it is stale */

    doc.addEventListener('touchstart', function (e) {
      gesture++;            /* cancels any glide from the previous gesture — a finger down must stop
                               the content dead, the way every native scroller behaves */
      target = null; decided = false; samples.length = 0; acc.r = 0;
      if (e.touches.length !== 1) { decided = true; return; }   /* a pinch is never a scroll */
      if (opts.only && !opts.only.contains(e.target)) { decided = true; return; }
      lastY = e.touches[0].clientY;
      samples.push({ t: e.timeStamp, y: lastY });
    }, { passive: true });

    /* NON-PASSIVE, and that is the entire point: a passive listener may not call preventDefault,
       so it would have no authority over the gesture and this file would be decoration. */
    doc.addEventListener('touchmove', function (e) {
      if (e.touches.length !== 1) return;
      var y = e.touches[0].clientY, dy = lastY - y;

      if (!decided) {
        if (Math.abs(samples.length ? samples[0].y - y : dy) < SLOP) return;
        decided = true;
        target = nearestScrollable(e.target, samples.length ? samples[0].y - y : dy, opts);
        /* Declined: no scrollable ancestor with room that way, so say nothing and let the page
           scroll natively, with its momentum intact. */
        if (!target) return;
      }
      if (!target) return;

      e.preventDefault();
      apply(target, dy, opts.chain, acc);
      lastY = y;

      samples.push({ t: e.timeStamp, y: y });
      while (samples.length > 2 && e.timeStamp - samples[0].t > SAMPLE_W) samples.shift();
    }, { passive: false });

    var end = function (e) {
      var el = target;
      target = null; decided = false;
      if (!el || samples.length < 2) return;
      var a = samples[0], b = samples[samples.length - 1];
      var dt = b.t - a.t;
      if (dt <= 0) return;
      /* +v must increase scrollTop, and y DEcreases as the finger moves up, hence the sign flip. */
      var v = (a.y - b.y) / dt;
      var mine = gesture;
      glide(el, v, opts.chain, function () { return gesture !== mine; });
    };
    doc.addEventListener('touchend', end, { passive: true });
    doc.addEventListener('touchcancel', function () {
      target = null; decided = false; samples.length = 0;
    }, { passive: true });
  }

  global.docsTouchScroll = {
    /* A whole document — used on an example's iframe, where the document's own scroller is fair
       game because the alternative is the host page taking the gesture.
       Its chain is the HOST page: whatever the example cannot absorb scrolls the chapter, so one
       swipe runs the example out and then keeps reading. Same-origin only, and a cross-origin host
       simply means no chaining rather than an error. */
    document: function (doc, o) {
      var win = doc.defaultView, host = null;
      /* o.chain === false for a frame whose host cannot scroll anyway — the modal, which locks the
         page behind it. Chaining there would move a page the reader cannot see. */
      if (!o || o.chain !== false) {
        try { if (win.parent !== win && win.parent.document) host = win.parent; } catch (e) { host = null; }
      }
      attach(doc, {
        claimDocument: true,
        chain: host ? function (d) {
          var before = host.scrollY;
          host.scrollBy(0, d);
          return host.scrollY - before;
        } : null
      });
    },
    /* One element and nothing else — used for the nav card, so the page keeps native scrolling
       everywhere outside it. NO chain, deliberately: the page behind an open menu is locked, and
       spilling a flick from the menu into it would scroll what the reader cannot even see. */
    element: function (el) { attach(el.ownerDocument, { claimDocument: false, only: el, chain: null }); }
  };
})(window);
