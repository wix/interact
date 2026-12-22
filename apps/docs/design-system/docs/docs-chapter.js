/* Chapter code tabs and scroll-spy pills share a measured sliding indicator. */
(function () {
  'use strict';

  function setup(track, type, index) {
    var selector = '.' + type;
    var items = Array.from(track.querySelectorAll(selector));
    if (!items.length) return;
    var current = track.querySelector(selector + '.active') || items[0];
    var indicator = document.createElement('span');
    var fill = document.createElement('span');
    indicator.className = type + '-indicator';
    fill.className = type + '-indicator-fill';
    indicator.appendChild(fill);
    track.appendChild(indicator);

    function place() {
      var width = current.offsetWidth + 'px';
      var height = current.offsetHeight + 'px';
      var transform = 'translateX(' + current.offsetLeft + 'px)';
      var style = indicator.style;
      style.top = current.offsetTop + 'px';
      // Keep direct placement until Interact takes over on activation.
      var activated = indicator.dataset.interactEffect;
      style.setProperty('--indicator-width', width);
      style.setProperty('--indicator-height', height);
      style.setProperty('--indicator-transform', transform);
      style.width = activated ? '' : width;
      style.height = activated ? '' : height;
      style.transform = activated ? '' : transform;
    }

    function select(item) {
      if (item === current) return;
      current.classList.remove('active');
      current = item;
      current.classList.add('active');
      if (type === 'codetab') {
        track.closest('.codeblock').querySelectorAll('.codebody pre').forEach(function (pre) {
          pre.hidden = pre.dataset.lang !== current.dataset.lang;
        });
      }
      place();
    }

    place();
    window.addEventListener('resize', place, { passive: true });
    track.addEventListener('click', function (event) {
      var item = event.target.closest(selector);
      if (!item) return;
      if (item.getAttribute('href') === '#') event.preventDefault();
      select(item);
    });
    // Interact handles Space on keydown, preventing the native button click.
    track.addEventListener('keydown', function (event) {
      if (event.code !== 'Space' || !event.defaultPrevented) return;
      var item = event.target.closest(selector);
      if (!item) return;
      select(item);
      if (item.hash) window.location.hash = item.hash;
    });

    if (type === 'pill') {
      var sections = items.map(function (pill) {
        return pill.hash ? document.getElementById(pill.hash.slice(1)) : null;
      });
      if (sections.some(Boolean)) {
        window.addEventListener('scroll', function () {
          var y = window.scrollY + 140, idx = 0;
          sections.forEach(function (section, i) {
            if (section && section.offsetTop <= y) idx = i;
          });
          select(items[idx]);
        }, { passive: true });
      }
    }

    if (!window.docsMotion) return;
    window.docsMotion(function (mount) {
      var key = 'chapter-' + type + '-' + index;
      var marker = key + '-indicator';
      var hover = key + '-interest';
      var fade = marker + '-show';
      var reducedFade = fade + '-reduced';
      var opacity = [{ opacity: 0 }, { opacity: 1 }];
      var slide = key + '-slide';
      var elements = { [key]: track, [marker]: indicator };
      var properties = type === 'pill'
        ? [{ name: 'color', value: 'var(--indicator-ink, var(--doc-text-2))' }]
        : [{ name: 'color', value: 'var(--indicator-ink, var(--doc-gold))' }, { name: 'opacity', value: '1' }];
      var interactions = items.map(function (item, i) {
        var itemKey = key + '-' + i;
        elements[itemKey] = item;
        return { key: itemKey, trigger: 'interest', effects: [{ effectId: hover }] };
      });
      interactions.push({
        key: key, selector: selector, trigger: 'activate',
        effects: [{ key: marker, effectId: slide }]
      }, {
        key: marker, trigger: 'viewEnter',
        effects: [{
          selector: selector + '-indicator-fill', triggerType: 'once',
          duration: 200, easing: 'ease', fill: 'backwards',
          keyframeEffect: { name: fade, keyframes: opacity }, reducedMotionPolicy: reducedFade
        }]
      });
      var dispose = mount({
        interactions: interactions,
        effects: {
          [reducedFade]: {
            duration: 120, easing: 'linear', fill: 'backwards',
            keyframeEffect: { name: reducedFade, keyframes: opacity }
          },
          [hover]: {
            stateAction: 'toggle', reducedMotionPolicy: 'ignore',
            transition: { duration: 200, easing: 'ease', styleProperties: properties }
          },
          [slide]: {
            stateAction: 'add',
            transition: {
              duration: 440, easing: 'var(--doc-ease-spring)',
              styleProperties: [
                { name: 'transform', value: 'var(--indicator-transform)' },
                { name: 'width', value: 'var(--indicator-width)' },
                { name: 'height', value: 'var(--indicator-height)' }
              ]
            }
          }
        }
      }, elements);
      window.addEventListener('pagehide', function (event) {
        if (!event.persisted) dispose();
      });
    });
  }

  document.querySelectorAll('.codetabs-track').forEach(function (track, i) { setup(track, 'codetab', i); });
  document.querySelectorAll('.pill-track').forEach(function (track, i) { setup(track, 'pill', i); });
})();
