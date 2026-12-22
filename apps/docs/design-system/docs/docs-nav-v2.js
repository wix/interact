/* Documentation navigation. Icons: Iconoir (https://iconoir.com), MIT-licensed. */
(function (global) {
  'use strict';

  var spring = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  var soft = 'cubic-bezier(0.65, 0, 0.35, 1)';

  function property(name, value, duration, easing) {
    return { name: name, value: value, duration: duration, easing: easing };
  }

  function panelProperties() {
    return [
      property('opacity', '1', 260, soft),
      property('transform', 'none', 380, spring),
      property('visibility', 'visible', 380, 'linear'),
    ];
  }

  function reveal(layout, groups, links, delay, offset) {
    return {
      key: 'docs-nav-content',
      trigger: 'viewEnter',
      conditions: [layout],
      reducedMotionPolicy: 'cancel',
      effects: [{
        selector: groups,
        triggerType: 'once', duration: 300, easing: soft, fill: 'backwards',
        keyframeEffect: { name: 'docs-nav-fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
      }],
      sequences: [{
        triggerType: 'once', delay: delay, offset: offset,
        effects: [{
          selector: links,
          duration: 420, easing: spring, fill: 'backwards',
          keyframeEffect: {
            name: 'docs-nav-link-in',
            keyframes: [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }],
          },
        }],
      }],
    };
  }

  var contentMotion = {
    conditions: {
      'docs-nav-narrow': { type: 'media', predicate: '(max-width: 900px)' },
      'docs-nav-wide': { type: 'media', predicate: '(min-width: 901px)' },
    },
    interactions: [
      reveal('docs-nav-narrow', '.dnm-section', '.dnm-item', 90, 24),
      reveal('docs-nav-wide', ':is(.panel-header, .panel-list)', '.panel-list li', 60, 32),
    ],
  };

  global.mountDocsNavV2 = function mountDocsNavV2(container) {
    if (!container) return;
    var nav = container.querySelector('.docs-nav-v2');
    var railEl = nav.querySelector('.docs-nav-rail');
    var panelEl = nav.querySelector('.docs-nav-panel');
    var indicator = nav.querySelector('.rail-indicator');
    var items = railEl.querySelectorAll('.rail-item');
    var activeItem = railEl.querySelector('.rail-item[aria-current="true"]') || items[0];
    var shown = activeItem;
    var closeTimer;
    var mobileEl = container.querySelector('.docs-nav-mobile');
    var toggle = mobileEl.querySelector('.dnm-toggle');
    var scrim = mobileEl.querySelector('.dnm-scrim');
    var drawer = mobileEl.querySelector('.dnm-panel');
    var panelInner = drawer.querySelector('.dnm-panel-inner');
    var mobile = window.matchMedia('(max-width: 900px)');
    var revealContent;

    if (window.docsTouchScroll) window.docsTouchScroll.element(panelInner);

    function setMenu(open) {
      scrim.hidden = !open;
      drawer.inert = !open;
      mobileEl.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      document.documentElement.classList.toggle('dnm-lock', open);
      if (open && revealContent) revealContent(panelInner);
    }

    function toggleMenu() {
      setMenu(!mobileEl.classList.contains('open'));
    }

    toggle.addEventListener('click', toggleMenu);
    toggle.addEventListener('keydown', function (e) {
      // Interact's activate prevents the native Space click.
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) toggleMenu();
      }
    });
    scrim.addEventListener('click', function () { setMenu(false); });

    function moveIndicator(item) {
      indicator.style.setProperty('--rail-width', item.offsetWidth + 'px');
      indicator.style.setProperty('--rail-height', item.offsetHeight + 'px');
      indicator.style.setProperty('--rail-position', 'translate(' + item.offsetLeft + 'px,' + item.offsetTop + 'px)');
    }

    function positionPanel(item) {
      var navH = nav.clientHeight || railEl.clientHeight;
      var ph = panelEl.offsetHeight;
      var desired = item.offsetTop - railEl.scrollTop + item.offsetHeight / 2 - ph / 2;
      var maxTop = Math.max(8, navH - ph - 8);
      panelEl.style.setProperty('--panel-top', Math.min(Math.max(8, desired), maxTop) + 'px');
    }

    function show(item) {
      clearTimeout(closeTimer);
      if (shown === item && nav.classList.contains('open')) return;
      shown = item;
      panelEl.querySelectorAll('.panel-inner').forEach(function (panel) {
        panel.hidden = panel.dataset.section !== item.dataset.section;
      });
      positionPanel(item);
      moveIndicator(item);
      panelEl.inert = false;
      nav.classList.add('open');
      if (revealContent) {
        revealContent(item.matches(':focus-visible') ? null : panelEl.querySelector('.panel-inner:not([hidden])'));
      }
    }

    function closePanel() {
      clearTimeout(closeTimer);
      nav.classList.remove('open');
      panelEl.inert = true;
      moveIndicator(activeItem);
    }

    items.forEach(function (item) {
      item.addEventListener('mouseenter', function () {
        if (!panelEl.contains(document.activeElement)) show(item);
      });
      item.addEventListener('focus', function () { show(item); });
      item.addEventListener('click', function (e) {
        if (item.getAttribute('href') === '#') { e.preventDefault(); show(item); }
      });
    });

    // The floating panel follows the entire rail in the DOM. Make its links follow
    // the open section in the tab order, leaving normal tabbing inside the list alone.
    nav.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || !nav.classList.contains('open')) return;
      var links = panelEl.querySelectorAll('.panel-inner:not([hidden]) .panel-link');
      var next;
      if (e.target === shown && !e.shiftKey) next = links[0];
      else if (e.target === links[0] && e.shiftKey) next = shown;
      else if (e.target === links[links.length - 1] && !e.shiftKey) next = shown.nextElementSibling;
      if (next) {
        e.preventDefault();
        next.focus();
      }
    });

    nav.addEventListener('mouseenter', function () { clearTimeout(closeTimer); });
    nav.addEventListener('mouseleave', function () {
      if (nav.contains(document.activeElement)) return;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(closePanel, 180);
    });
    nav.addEventListener('focusout', function (e) {
      if (!nav.contains(e.relatedTarget)) closePanel();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (mobileEl.classList.contains('open')) {
        setMenu(false);
        toggle.focus();
      } else if (nav.classList.contains('open')) {
        if (panelEl.contains(document.activeElement)) shown.focus();
        closePanel();
      }
    });

    function layout() {
      if (mobile.matches) return;
      var item = nav.classList.contains('open') ? shown : activeItem;
      indicator.classList.add('init');
      moveIndicator(item);
      positionPanel(item);
      indicator.classList.remove('init');
    }
    layout();
    window.addEventListener('resize', layout, { passive: true });
    mobile.addEventListener('change', function () {
      if (mobile.matches) closePanel();
      else setMenu(false);
    });

    if (!window.docsMotion) return;
    window.docsMotion(function (mount) {
      var disposeContent;

      function clearContent() {
        if (disposeContent) disposeContent();
        disposeContent = null;
      }

      revealContent = function (content) {
        clearContent();
        if (content) disposeContent = mount(contentMotion, { 'docs-nav-content': content });
      };
      window.addEventListener('pagehide', function (e) {
        if (!e.persisted) clearContent();
      });
    });

    window.docsMotion(function (mount) {
      var elements = {
        'docs-nav-rail': railEl,
        'docs-nav-marker': indicator,
        'docs-nav-panel': panelEl,
        'docs-nav-toggle': toggle,
        'docs-nav-mobile': mobileEl,
      };
      var interactions = [
        {
          key: 'docs-nav-marker', selector: '.rail-indicator-fill', trigger: 'viewEnter',
          effects: [{
            selector: '.rail-indicator-fill', triggerType: 'once',
            duration: 200, easing: 'ease', fill: 'backwards',
            keyframeEffect: { name: 'docs-nav-marker-in', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
          }],
        },
        {
          key: 'docs-nav-rail', selector: '.rail-item', trigger: 'interest',
          effects: [
            { key: 'docs-nav-marker', effectId: 'docs-nav-slide' },
            { key: 'docs-nav-panel', effectId: 'docs-nav-reveal' },
          ],
        },
        {
          key: 'docs-nav-toggle', trigger: 'activate',
          effects: [
            { key: 'docs-nav-mobile', selector: '.dnm-panel', effectId: 'docs-nav-drawer' },
            { key: 'docs-nav-mobile', selector: '.dnm-scrim', effectId: 'docs-nav-backdrop' },
            { key: 'docs-nav-mobile', selector: '.dnm-chev', effectId: 'docs-nav-flip' },
          ],
        },
      ];

      function feedback(selector, effectId) {
        container.querySelectorAll(selector).forEach(function (element, i) {
          var key = effectId + '-' + i;
          elements[key] = element;
          interactions.push({ key: key, trigger: 'interest', effects: [{ effectId: effectId }] });
        });
      }
      feedback('.rail-item', 'docs-nav-pop');
      feedback('.panel-link', 'docs-nav-link');
      feedback('.dnm-link', 'docs-nav-mobile-link');

      var dispose = mount({
        interactions: interactions,
        conditions: { placed: { type: 'selector', predicate: '.rail-indicator:not(.init)' } },
        effects: {
          'docs-nav-slide': {
            stateAction: 'toggle', conditions: ['placed'],
            transitionProperties: [
              property('transform', 'var(--rail-position)', 440, spring),
              property('width', 'var(--rail-width)', 440, spring),
              property('height', 'var(--rail-height)', 440, spring),
            ],
          },
          'docs-nav-reveal': {
            stateAction: 'toggle', reducedMotionPolicy: 'docs-nav-quick',
            transitionProperties: panelProperties().concat(property('top', 'var(--panel-top)', 420, spring)),
          },
          'docs-nav-pop': {
            selector: '.rail-icon', stateAction: 'toggle', reducedMotionPolicy: 'cancel',
            transitionProperties: [
              property('transform', 'scale(1.12)', 340, spring),
              property('scale', 'var(--rail-press, 1)', 120, spring),
            ],
          },
          'docs-nav-link': {
            stateAction: 'toggle', reducedMotionPolicy: 'docs-nav-quick',
            transitionProperties: [
              property('opacity', '1', 200, 'ease'),
              property('padding-left', '3px', 300, spring),
              property('margin-right', '-3px', 300, spring),
            ],
          },
          'docs-nav-quick': {
            transitionProperties: [property('opacity', '1', 120, 'linear')],
          },
          'docs-nav-drawer': {
            stateAction: 'toggle', reducedMotionPolicy: 'docs-nav-quick',
            transitionProperties: panelProperties(),
          },
          'docs-nav-backdrop': {
            stateAction: 'toggle', reducedMotionPolicy: 'docs-nav-quick',
            transitionProperties: [property('opacity', '1', 260, soft), property('visibility', 'visible', 260, 'linear')],
          },
          'docs-nav-flip': {
            stateAction: 'toggle',
            transitionProperties: [property('transform', 'rotate(180deg)', 340, spring)],
          },
          'docs-nav-mobile-link': {
            stateAction: 'toggle',
            transitionProperties: [property('opacity', '1', 160, 'ease-out'), property('color', 'var(--doc-gold)', 160, 'ease-out')],
          },
        },
      }, elements);
      window.addEventListener('pagehide', function (e) {
        if (e.persisted) return;
        dispose();
      });
    });
  };

})(window);
