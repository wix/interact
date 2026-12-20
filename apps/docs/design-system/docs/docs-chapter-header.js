// Chapter heroes shrink into the left rail; docs-chapter.css owns the static layout.
(function (global) {
  'use strict';

  var RUNWAY_RATIO = 1.6;
  var WIDTH_STAGE = 0.30;
  var GAP = 40;
  var MOBILE_Q = '(max-width: 1279px)';

  function headerHeight() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:0;left:-9999px;width:0;visibility:hidden;' +
                          'pointer-events:none;height:var(--doc-hero-h)';
    document.body.appendChild(probe);
    var h = probe.getBoundingClientRect().height;
    probe.parentNode.removeChild(probe);
    if (h < 1) {
      console.warn('[chapter-header] --doc-hero-h is not defined; is docs-chapter.css loaded?');
      return 400;
    }
    return h;
  }

  function el(ref) {
    return typeof ref === 'string' ? document.getElementById(ref) : ref;
  }

  function curve(y1, y2) {
    return 'cubic-bezier(' + 1 / 3 + ', ' + y1 + ', ' + 2 / 3 + ', ' + y2 + ')';
  }

  global.mountChapterHeader = function (opts) {
    opts = opts || {};
    var preview = el(opts.preview);
    var home = el(opts.home);
    var section = el(opts.section);
    var runway = el(opts.runway);
    if (!preview || !home || !section || !runway) return null;

    var flow = section.querySelector('.flow') || document.querySelector('.flow');
    if (!flow) return null;

    var chapter = runway.parentElement;
    var release = el(opts.release) || (opts.fallback ? section.querySelector(opts.fallback) : null);
    var parked = global.matchMedia(MOBILE_Q + ', (prefers-reduced-motion: reduce)');
    var mountMotion;
    var dispose;
    var chapterHeight;

    function park() {
      preview.classList.remove('ch-fixed');
      preview.style.left = '';
      runway.style.height = '';
    }

    function refit() {
      if (!mountMotion) return;
      if (dispose) {
        dispose();
        dispose = null;
      }
      if (parked.matches || preview.parentElement !== home) {
        park();
        return;
      }

      var height = headerHeight();
      var travel = Math.round(height * RUNWAY_RATIO);
      runway.style.height = travel + 'px';
      preview.classList.add('ch-fixed');

      var bounds = chapter.getBoundingClientRect();
      var viewport = document.documentElement.clientHeight;
      var full = section.getBoundingClientRect();
      var side = home.getBoundingClientRect().width;
      var pin = runway.getBoundingClientRect().top - bounds.top;
      var anchor = (release ? release.getBoundingClientRect().top : full.bottom) - bounds.top;
      chapterHeight = bounds.height;
      preview.style.left = full.left + 'px';

      // The chapter starts at page zero; cover starts one viewport earlier.
      function cover(y) {
        var percent = 100 * (viewport + y) / (viewport + bounds.height);
        return { name: 'cover', offset: { value: percent, unit: 'percentage' } };
      }

      // Same-target effects in one interaction cascade instead of running together.
      function scrub(key, name, start, end, easing, keyframes) {
        return {
          key: 'chapter-hero',
          trigger: 'viewProgress',
          effects: [{
            key: key,
            keyframeEffect: { name: name, keyframes: keyframes },
            rangeStart: cover(start),
            rangeEnd: cover(end),
            easing: easing,
            fill: 'both'
          }]
        };
      }

      // Article offset: (height + gap) × (1 − p²) − travel × (1 − p).
      var lift = travel - height - GAP;
      var slope = travel / lift;
      var config = {
        interactions: [
          scrub('chapter-preview', 'chapter-width', 0, travel * WIDTH_STAGE, curve(1, 1), [
            { width: full.width + 'px' }, { width: side + 'px' }
          ]),
          scrub('chapter-preview', 'chapter-height', 0, travel, curve(1, 1), [
            { height: height + 'px' }, { height: side + 'px' }
          ]),
          scrub('chapter-flow', 'chapter-flow', 0, travel, curve(slope / 3, (slope + 1) / 3), [
            { transform: 'translateY(' + -lift + 'px)' }, { transform: 'translateY(0px)' }
          ]),
          scrub('chapter-preview', 'chapter-release', anchor - pin, bounds.height, 'linear', [
            { top: pin + 'px' }, { top: (anchor - bounds.height) + 'px' }
          ])
        ]
      };

      try {
        dispose = mountMotion(config, {
          'chapter-hero': chapter,
          'chapter-preview': preview,
          'chapter-flow': flow
        });
      } finally {
        if (!dispose) park();
      }
    }

    var api = { refit: refit, measure: refit };
    global.__chapterHeader = api;
    if (window.docsMotion) {
      window.docsMotion(function (mount) {
        mountMotion = mount;
        global.addEventListener('resize', refit, { passive: true });
        global.addEventListener('load', refit);
        parked.addEventListener('change', refit);
        refit();
        new ResizeObserver(function () {
          if (dispose && chapter.getBoundingClientRect().height !== chapterHeight) refit();
        }).observe(chapter);
      });
    }
    return api;
  };
})(window);
