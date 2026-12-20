/* =========================================================================
   @wix/interact — DOCUMENTATION navigation menu behavior — V2 (candidate)
   Same interaction model as v1 (hover-revealed chapter panel), plus a sliding
   rectangle in the rail that marks the current section and glides between
   sections on hover — driven exactly like the page sub-nav pill indicator
   (spring transition on transform/width/height, .init guard, resize reposition).

   The sidebar template renders all sections and chapter links at build time.
   Icons: Iconoir (https://iconoir.com), MIT-licensed.
   ========================================================================= */
(function (global) {
  'use strict';

  global.mountDocsNavV2 = function mountDocsNavV2(mount) {
    if (!mount) return;

    /* ---- mobile menu behavior: toggle open/close, scrim + Escape, scroll-lock ---- */
    (function () {
      var mobileEl = mount.querySelector('.docs-nav-mobile');
      if (!mobileEl) return;
      var toggle = mobileEl.querySelector('.dnm-toggle');
      var scrim  = mobileEl.querySelector('.dnm-scrim');
      var root   = document.documentElement;
      var hideTimer = null;

      /* THE CARD'S LIST IS SCROLLED BY JS, NOT BY THE BROWSER. The designer, 23 Aug 2026: "nav menu still
         doesnt scroll" — after two CSS fixes that were each correct in Chrome and each did nothing
         on her phone (moving the scroller off the animated card, then dropping the `will-change`
         that kept the card promoted anyway). Both are still in docs-nav-v2.css and still right;
         neither was sufficient.

         So this uses the mechanism that IS confirmed working on her device: the same one the example
         iframes now use, where a non-passive touchmove listener owns the gesture and moves scrollTop
         itself. `element()` rather than `document()` scopes it to this card alone, so the page keeps
         native scrolling — with its momentum — everywhere else. See docs-touch-scroll.js.

         Wired once at mount rather than on open: the listeners ignore any gesture outside the card,
         and the card is `visibility: hidden` when closed, so there is nothing to gate. */
      var panelInner = mobileEl.querySelector('.dnm-panel-inner');
      if (panelInner && window.docsTouchScroll) window.docsTouchScroll.element(panelInner);
      function openMenu() {
        clearTimeout(hideTimer);
        scrim.hidden = false;
        mobileEl.classList.add('open');
        toggle.setAttribute('aria-expanded', 'true');
        root.classList.add('dnm-lock');
      }
      function closeMenu() {
        mobileEl.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        root.classList.remove('dnm-lock');
        hideTimer = setTimeout(function () {
          if (!mobileEl.classList.contains('open')) scrim.hidden = true;
        }, 400);
      }
      toggle.addEventListener('click', function () {
        if (mobileEl.classList.contains('open')) closeMenu(); else openMenu();
      });
      scrim.addEventListener('click', closeMenu);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mobileEl.classList.contains('open')) closeMenu();
      });
    })();

    var nav     = mount.querySelector('.docs-nav-v2');
    var railEl  = mount.querySelector('.docs-nav-rail');
    var panelEl = mount.querySelector('.docs-nav-panel');
    var indicator = mount.querySelector('.rail-indicator');
    var items   = Array.prototype.slice.call(railEl.querySelectorAll('.rail-item'));
    var activeItem = railEl.querySelector('.rail-item[aria-current="true"]') || items[0];
    var shown = activeItem.dataset.section;
    var closeTimer = null;

    /* sliding rectangle — identical mechanics to the sub-nav pill indicator */
    function moveIndicator(item) {
      if (!indicator || !item) return;
      indicator.style.width  = item.offsetWidth + 'px';
      indicator.style.height = item.offsetHeight + 'px';
      indicator.style.transform = 'translate(' + item.offsetLeft + 'px,' + item.offsetTop + 'px)';
      indicator.classList.add('on');
    }

    /* place the floating card next to the hovered icon (clamped inside the rail height) */
    function positionPanel(item) {
      if (!item) return;
      var navH = nav.clientHeight || railEl.clientHeight;
      var ph = panelEl.offsetHeight;
      var desired = item.offsetTop - railEl.scrollTop + item.offsetHeight / 2 - ph / 2;   // centre the card on the icon
      var maxTop = Math.max(8, navH - ph - 8);
      panelEl.style.top = Math.min(Math.max(8, desired), maxTop) + 'px';
    }

    function show(id, item) {
      if (id !== shown) {
        panelEl.querySelectorAll('.panel-inner').forEach(function (panel) {
          panel.hidden = panel.dataset.section !== id;
        });
        shown = id;
      }
      positionPanel(item || railEl.querySelector('.rail-item[data-section="' + id + '"]'));
      clearTimeout(closeTimer);
      nav.classList.add('open');
    }
    function scheduleClose() {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(function () {
        nav.classList.remove('open');
        moveIndicator(activeItem);   // slide back to the current chapter only once the floating panel vanishes
      }, 180);
    }

    items.forEach(function (item) {
      var id = item.getAttribute('data-section');
      item.addEventListener('mouseenter', function () { show(id, item); moveIndicator(item); });   // glide to hovered
      item.addEventListener('focus', function () { show(id, item); moveIndicator(item); });
      item.addEventListener('click', function (e) {
        if (item.getAttribute('href') === '#') { e.preventDefault(); show(id); }
      });
    });

    // stays open while the pointer is over the rail OR the panel; on leave, glide back to current
    nav.addEventListener('mouseenter', function () { clearTimeout(closeTimer); });
    nav.addEventListener('mouseleave', scheduleClose);   // rectangle stays put until the panel actually closes
    nav.addEventListener('focusout', function (e) {
      if (!nav.contains(e.relatedTarget)) { nav.classList.remove('open'); moveIndicator(activeItem); }
    });

    // place the rectangle under the current section without a slide, then enable sliding;
    // pre-position the (hidden) card next to the current icon so its first reveal is local
    requestAnimationFrame(function () {
      moveIndicator(activeItem);
      positionPanel(activeItem);
      requestAnimationFrame(function () { if (indicator) indicator.classList.remove('init'); });
    });
    window.addEventListener('resize', function () {
      var target = nav.classList.contains('open') ? (railEl.querySelector('.rail-item[data-section="' + shown + '"]') || activeItem) : activeItem;
      var wasInit = indicator && indicator.classList.contains('init');
      if (indicator) indicator.classList.add('init');   // reposition without a slide on resize
      moveIndicator(target);
      positionPanel(target);
      if (!wasInit) requestAnimationFrame(function () { if (indicator) indicator.classList.remove('init'); });
    }, { passive: true });
  };

})(window);
