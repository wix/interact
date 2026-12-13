/* =========================================================================
   @wix/interact — DOCUMENTATION navigation menu behavior — V2 (candidate)
   Same interaction model as v1 (hover-revealed chapter panel), plus a sliding
   rectangle in the rail that marks the current section and glides between
   sections on hover — driven exactly like the page sub-nav pill indicator
   (spring transition on transform/width/height, .init guard, resize reposition).

   Usage:
     <div id="docsNav"></div>
     <script src="docs-nav-v2.js"></script>
     <script>mountDocsNavV2(document.getElementById('docsNav'),
       { activeSection: 'configuration', activeChapter: 'what-is-a-trigger' });</script>
   Icons: Iconoir (https://iconoir.com), MIT-licensed.
   ========================================================================= */
(function (global) {
  'use strict';

  var SVG = 'width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-width="1.5" xmlns="http://www.w3.org/2000/svg"';
  var ICON = {
    book:    '<svg ' + SVG + '><path d="M4 19V5C4 3.89543 4.89543 3 6 3H19.4C19.7314 3 20 3.26863 20 3.6V16.7143" stroke="currentColor" stroke-linecap="round"/><path d="M6 17L20 17" stroke="currentColor" stroke-linecap="round"/><path d="M6 21L20 21" stroke="currentColor" stroke-linecap="round"/><path d="M6 21C4.89543 21 4 20.1046 4 19C4 17.8954 4.89543 17 6 17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 7L15 7" stroke="currentColor" stroke-linecap="round"/></svg>',
    rocket:  '<svg ' + SVG + '><path d="M16.0614 10.4037L14 17L10 17L7.93865 10.4037C7.35085 8.52273 7.72417 6.47307 8.93738 4.92015L11.5272 1.6052C11.7674 1.29772 12.2326 1.29772 12.4728 1.6052L15.0626 4.92015C16.2758 6.47307 16.6491 8.52273 16.0614 10.4037Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 20C10 22 12 23 12 23C12 23 14 22 14 20" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 12.5C5 15 7 19 7 19L10 17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M15.9312 12.5C19.4312 15 17.4312 19 17.4312 19L14.4312 17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 11C10.8954 11 10 10.1046 10 9C10 7.89543 10.8954 7 12 7C13.1046 7 14 7.89543 14 9C14 10.1046 13.1046 11 12 11Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    settings:'<svg ' + SVG + '><path d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.6224 10.3954L18.5247 7.7448L20 6L18 4L16.2647 5.48295L13.5578 4.36974L12.9353 2H10.981L10.3491 4.40113L7.70441 5.51596L6 4L4 6L5.45337 7.78885L4.3725 10.4463L2 11V13L4.40111 13.6555L5.51575 16.2997L4 18L6 20L7.79116 18.5403L10.397 19.6123L11 22H13L13.6045 19.6132L16.2551 18.5155C16.6969 18.8313 18 20 18 20L20 18L18.5159 16.2494L19.6139 13.598L21.9999 12.9772L22 11L19.6224 10.3954Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sparks:  '<svg ' + SVG + '><path d="M8 15C12.8747 15 15 12.949 15 8C15 12.949 17.1104 15 22 15C17.1104 15 15 17.1104 15 22C15 17.1104 12.8747 15 8 15Z" stroke="currentColor" stroke-linejoin="round"/><path d="M2 6.5C5.13376 6.5 6.5 5.18153 6.5 2C6.5 5.18153 7.85669 6.5 11 6.5C7.85669 6.5 6.5 7.85669 6.5 11C6.5 7.85669 5.13376 6.5 2 6.5Z" stroke="currentColor" stroke-linejoin="round"/></svg>',
    fork:    '<svg ' + SVG + '><path d="M17 7C18.1046 7 19 6.10457 19 5C19 3.89543 18.1046 3 17 3C15.8954 3 15 3.89543 15 5C15 6.10457 15.8954 7 17 7Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 7C8.10457 7 9 6.10457 9 5C9 3.89543 8.10457 3 7 3C5.89543 3 5 3.89543 5 5C5 6.10457 5.89543 7 7 7Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 21C8.10457 21 9 20.1046 9 19C9 17.8954 8.10457 17 7 17C5.89543 17 5 17.8954 5 19C5 20.1046 5.89543 21 7 21Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 7V17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 7V8C17 10.5 15 11 15 11L9 13C9 13 7 13.5 7 16V17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    list:    '<svg ' + SVG + '><path d="M8 6L20 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 6.01L4.01 5.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 12.01L4.01 11.9989" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 18.01L4.01 17.9989" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 12L20 12" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 18L20 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flask:   '<svg ' + SVG + '><path d="M18.5 15L5.5 15" stroke="currentColor" stroke-linejoin="round"/><path d="M16 4L8 4" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 4.5L9 10.2602C9 10.7376 8.82922 11.1992 8.51851 11.5617L3.48149 17.4383C3.17078 17.8008 3 18.2624 3 18.7398V19C3 20.1046 3.89543 21 5 21L19 21C20.1046 21 21 20.1046 21 19V18.7398C21 18.2624 20.8292 17.8008 20.5185 17.4383L15.4815 11.5617C15.1708 11.1992 15 10.7376 15 10.2602L15 4.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 9.01L12.01 8.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 2.01L11.01 1.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check:   '<svg ' + SVG + '><path d="M7 12.5L10 15.5L17 8.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flash:   '<svg ' + SVG + '><path d="M13 2L4.09344 12.6879C3.74463 13.1064 3.57023 13.3157 3.56756 13.4925C3.56524 13.6461 3.63372 13.7923 3.75324 13.8889C3.89073 14 4.16316 14 4.70802 14H12L11 22L19.9066 11.3121C20.2554 10.8936 20.4298 10.6843 20.4324 10.5075C20.4348 10.3539 20.3663 10.2077 20.2468 10.1111C20.1093 10 19.8368 10 19.292 10H12L13 2Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cursor:  '<svg ' + SVG + '><path d="M21 11L15 13L13 19L10 8L21 11Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 4V2" stroke="currentColor" stroke-linecap="round"/><path d="M4 7H2" stroke="currentColor" stroke-linecap="round"/><path d="M4.6 4.6L3.2 3.2" stroke="currentColor" stroke-linecap="round"/><path d="M9 3.2L7.6 4.6" stroke="currentColor" stroke-linecap="round"/><path d="M3.2 9L4.6 7.6" stroke="currentColor" stroke-linecap="round"/></svg>'
  };

  /* --- real documentation structure (mirrors the doc; edit here) ---
     hrefs are relative to a chapter page inside /chapters/, so they are just
     "<chapter-id>.html". Sections are in doc order. */
  var SECTIONS = [
    { id: 'introduction', label: 'Introduction', icon: ICON.book, chapters: [
      { id: 'introduction', title: 'Introduction', href: 'introduction.html' }
    ]},
    { id: 'getting-started', label: 'getting started', icon: ICON.rocket, chapters: [
      { id: 'installation',       title: 'Installation & entry points', href: 'installation.html' },
      { id: 'first-interaction',  title: 'My first interaction',        href: 'first-interaction.html' },
      { id: 'html-integration',   title: 'HTML integration',            href: 'html-integration.html' },
      { id: 'final-result',       title: 'The final result + examples', href: 'final-result.html' }
    ]},
    { id: 'configuration', label: 'Configuration', icon: ICON.settings, chapters: [
      { id: 'config-object',          title: 'The config object',                href: 'config-object.html' }
    ]},
    { id: 'triggers', label: 'triggers', icon: ICON.flash, chapters: [
      { id: 'what-is-a-trigger',      title: 'What is a trigger?',               href: 'what-is-a-trigger.html' },
      { id: 'viewenter',              title: 'viewEnter',                        href: 'viewenter.html' },
      { id: 'click-hover',            title: 'click & hover',                    href: 'click-hover.html' },
      { id: 'viewprogress',           title: 'viewProgress',                     href: 'viewprogress.html' },
      { id: 'pointermove',            title: 'pointerMove',                      href: 'pointermove.html' },
      { id: 'animationend',           title: 'animationEnd',                     href: 'animationend.html' }
    ]},
    { id: 'effects', label: 'effects', icon: ICON.sparks, chapters: [
      { id: 'what-are-effects',   title: 'What are effects?',    href: 'what-are-effects.html' },
      { id: 'named-effects',      title: 'Named effects',        href: 'named-effects.html' },
      { id: 'keyframe-effects',   title: 'Keyframe effects',     href: 'keyframe-effects.html' },
      { id: 'transition-effects', title: 'Transition effects',   href: 'transition-effects.html' },
      { id: 'custom-effects',     title: 'Custom effects',       href: 'custom-effects.html' },
      /* New in the rewritten doc: it has no page under chapters/, only chapters-v2/. Safe to list
         here because docs-v2-canonical.js rewrites the href to ../chapters-v2/plugins.html on any
         v1 page — see its MIGRATED list. */
      { id: 'plugins',            title: 'Plugins',              href: 'plugins.html' }
    ]},
    { id: 'interactions', label: 'interactions', icon: ICON.cursor, chapters: [
      { id: 'what-is-an-interaction', title: 'What is an interaction?',           href: 'what-is-an-interaction.html' },
      { id: 'source-target',          title: 'Source & target resolving',        href: 'source-target.html' },
      { id: 'effects-array',          title: 'Effects array & cascading logic',  href: 'effects-array.html' },
      { id: 'multi-interaction',      title: 'Multi-interaction compositions',   href: 'multi-interaction.html' }
    ]},
    { id: 'conditions', label: 'conditions', icon: ICON.fork, chapters: [
      { id: 'understanding-conditions', title: 'Understanding conditions',     href: 'understanding-conditions.html' },
      { id: 'responsive-design',        title: 'Responsive animation design',  href: 'responsive-design.html' }
    ]},
    { id: 'sequences-lists', label: 'sequences and lists', icon: ICON.list, chapters: [
      { id: 'what-is-a-list',     title: 'What is a list?',     href: 'what-is-a-list.html' },
      { id: 'using-lists',        title: 'Using lists',         href: 'using-lists.html' },
      { id: 'what-is-a-sequence', title: 'What is a sequence?', href: 'what-is-a-sequence.html' },
      { id: 'using-sequences',    title: 'Using sequences',     href: 'using-sequences.html' }
    ]},
    { id: 'advanced', label: 'Advanced topics', icon: ICON.flask, chapters: [
      { id: 'advanced-topics', title: 'Advanced topics', href: 'advanced-topics.html' }
    ]},
    { id: 'best-practices', label: 'best practices', icon: ICON.check, chapters: [
      { id: 'common-patterns', title: 'Common patterns, best practices & examples', href: 'common-patterns.html' }
    ]}
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function byId(id) { return SECTIONS.filter(function (s) { return s.id === id; })[0] || SECTIONS[0]; }

  function renderPanel(section, activeChapter) {
    var items = section.chapters.map(function (ch, i) {
      var cur = ch.id === activeChapter ? ' aria-current="page"' : '';
      return '<li style="--i:' + i + '"><a class="panel-link" href="' + esc(ch.href) + '"' + cur + '>' + esc(ch.title) + '</a></li>';
    }).join('');
    return '<div class="panel-inner">' +
      '<div class="panel-header">' + esc(section.label) + '</div>' +
      '<ul class="panel-list">' + items + '</ul>' +
    '</div>';
  }

  /* leading glyphs for the mobile top bar (Iconoir, MIT) */
  var M_MENU  = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg>';
  var M_CLOSE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg>';
  var M_CHEV  = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

  /* full table of contents for the mobile menu — every section with all of its
     chapter names as NON-clickable text (a read-only overview, not links) */
  function renderMobileMenu(activeSection, activeChapter) {
    var idx = 0;   // running index across ALL chapters → one continuous staggered cascade
    return SECTIONS.map(function (s, si) {
      var secCur = s.id === activeSection ? ' data-current="true"' : '';
      var items = s.chapters.map(function (ch) {
        var cur = ch.id === activeChapter ? ' aria-current="page"' : '';
        /* A LINK, not a label. This list was built as read-only text — "the chapter names as
           NON-clickable text (a read-only overview, not links)" — which left the mobile menu with no
           way to reach any page: the designer, 16 Aug 2026, "the navigation on mobile does not work for some
           reason, the pages are not clickable." Every chapter already carries its own href for the
           desktop rail, so the fix is to use it. aria-current stays on the <li> so the styling hook
           is unchanged. */
        return '<li class="dnm-item" style="--i:' + (idx++) + '"' + cur + '>' +
                 '<a class="dnm-link" href="' + ch.href + '">' + esc(ch.title) + '</a>' +
               '</li>';
      }).join('');
      return '<section class="dnm-section" style="--i:' + si + '"' + secCur + '>' +
        '<div class="dnm-shead">' +
          '<span class="dnm-sico" aria-hidden="true">' + s.icon + '</span>' +
          '<span class="dnm-slabel">' + esc(s.label) + '</span>' +
        '</div>' +
        '<ul class="dnm-list">' + items + '</ul>' +
      '</section>';
    }).join('');
  }

  global.mountDocsNavV2 = function mountDocsNavV2(mount, opts) {
    if (!mount) return;
    opts = opts || {};
    var activeSection = opts.activeSection || SECTIONS[0].id;
    var activeChapter = opts.activeChapter || null;

    var rail = SECTIONS.map(function (s) {
      var cur = s.id === activeSection ? ' aria-current="true"' : '';
      var href = (s.chapters[0] && s.chapters[0].href) || '#';
      return '<a class="rail-item" href="' + esc(href) + '" data-section="' + s.id + '"' + cur + '>' +
        '<span class="rail-icon" aria-hidden="true">' + s.icon + '</span>' +
        '<span class="rail-label">' + esc(s.label) + '</span>' +
      '</a>';
    }).join('');

    /* label the mobile bar with the current chapter (fallback: section label) */
    var curTitle = '';
    SECTIONS.forEach(function (s) {
      s.chapters.forEach(function (ch) { if (ch.id === activeChapter) curTitle = ch.title; });
    });
    if (!curTitle) curTitle = byId(activeSection).label;

    mount.innerHTML =
      '<nav class="docs-nav-v2" aria-label="Documentation">' +
        '<div class="docs-nav-rail">' +
          '<span class="rail-indicator init" aria-hidden="true"><span class="rail-indicator-fill"></span></span>' +
          rail +
        '</div>' +
        '<div class="docs-nav-panel">' + renderPanel(byId(activeSection), activeChapter) + '</div>' +
      '</nav>' +
      '<div class="docs-nav-mobile">' +
        '<button class="dnm-toggle" type="button" aria-expanded="false" aria-controls="dnmPanel">' +
          '<span class="dnm-tico" aria-hidden="true"><span class="i-menu">' + M_MENU + '</span><span class="i-close">' + M_CLOSE + '</span></span>' +
          '<span class="dnm-current">' + esc(curTitle) + '</span>' +
          '<span class="dnm-chev" aria-hidden="true">' + M_CHEV + '</span>' +
        '</button>' +
        '<div class="dnm-scrim" hidden></div>' +
        '<nav class="dnm-panel" id="dnmPanel" aria-label="All documentation pages">' +
          '<div class="dnm-panel-inner">' + renderMobileMenu(activeSection, activeChapter) + '</div>' +
        '</nav>' +
      '</div>';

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
    var shown = activeSection;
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
      var desired = item.offsetTop + item.offsetHeight / 2 - ph / 2;   // centre the card on the icon
      var maxTop = Math.max(8, navH - ph - 8);
      panelEl.style.top = Math.min(Math.max(8, desired), maxTop) + 'px';
    }

    function show(id, item) {
      if (id !== shown) { panelEl.innerHTML = renderPanel(byId(id), activeChapter); shown = id; }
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

  global.DOCS_NAV_V2_SECTIONS = SECTIONS;
})(window);
