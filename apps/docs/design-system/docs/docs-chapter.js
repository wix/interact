/* =========================================================================
   @wix/interact — DOCUMENTATION shared CHAPTER behavior
   Reusable interactions for every chapter page:
     1. Language tabs for all tabbed code blocks + gooey sliding indicator.
     2. Chapter sub-nav pill bar: scroll-spy active state + gooey sliding indicator.
   Both guard for missing elements, so a page without those components is fine.
   Load once, at the end of <body> (after the markup it enhances).
   ========================================================================= */
(function () {
  'use strict';

  /* ---- language tabs (all tabbed code blocks) + gooey sliding indicator ---- */
  document.querySelectorAll('.codeblock').forEach(function (block) {
    var track = block.querySelector('.codetabs-track');
    var tabs  = Array.prototype.slice.call(block.querySelectorAll('.codetab'));
    var ind   = null;
    if (track) {
      ind = document.createElement('span');
      ind.className = 'codetab-indicator init';
      /* painted fill is a separate child (like the sub-nav pill indicator) so the transformed
         parent stays unpainted — lets the rounded clipper clip it cleanly during the spring */
      var fill = document.createElement('span');
      fill.className = 'codetab-indicator-fill';
      ind.appendChild(fill);
      track.appendChild(ind);   /* inside the clipper → overshoot is masked at the edges */
    }
    function moveInd(tab) {
      if (!ind || !tab) return;
      ind.style.width  = tab.offsetWidth + 'px';
      ind.style.height = tab.offsetHeight + 'px';
      ind.style.top    = tab.offsetTop + 'px';
      ind.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
      ind.classList.add('on');
    }
    // place under the initial active tab without a slide, then enable sliding
    moveInd(block.querySelector('.codetab.active'));
    requestAnimationFrame(function () { if (ind) ind.classList.remove('init'); });

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var lang = tab.dataset.lang;
        tabs.forEach(function (t) { t.classList.toggle('active', t === tab); });
        block.querySelectorAll('.codebody pre').forEach(function (pre) { pre.hidden = pre.dataset.lang !== lang; });
        moveInd(tab);
      });
    });
    window.addEventListener('resize', function () { moveInd(block.querySelector('.codetab.active')); }, { passive: true });
  });

  /* ---- chapter sub-nav active state on scroll + gooey sliding indicator ---- */
  var track    = document.querySelector('.pill-track');
  if (!track) return;
  var pills    = Array.prototype.slice.call(document.querySelectorAll('.pill'));
  var sections = pills.map(function (p) { return document.querySelector(p.getAttribute('href')); });
  var curIdx   = -1;
  var indicator = document.createElement('span');
  indicator.className = 'pill-indicator init';
  var fill = document.createElement('span');
  fill.className = 'pill-indicator-fill';
  indicator.appendChild(fill);
  track.appendChild(indicator);   /* inside the clipper → overshoot is masked at the edges */

  function moveIndicator(pill) {
    if (!pill) return;
    indicator.style.width  = pill.offsetWidth + 'px';
    indicator.style.height = pill.offsetHeight + 'px';
    indicator.style.top    = pill.offsetTop + 'px';
    indicator.style.transform = 'translateX(' + pill.offsetLeft + 'px)';
    indicator.classList.add('on');
  }
  function setActive(idx) {
    if (idx === curIdx) return;
    curIdx = idx;
    pills.forEach(function (p, i) { p.classList.toggle('active', i === idx); });
    moveIndicator(pills[idx]);
  }

  // place the indicator under the initial active pill without a slide, then enable sliding
  var startIdx = Math.max(0, pills.indexOf(document.querySelector('.pill.active')));
  moveIndicator(pills[startIdx]); curIdx = startIdx;
  requestAnimationFrame(function () { indicator.classList.remove('init'); });

  // instant gooey feedback on click (before the scroll settles)
  pills.forEach(function (p, i) { p.addEventListener('click', function () { setActive(i); }); });

  window.addEventListener('scroll', function () {
    var y = window.scrollY + 140, idx = 0;
    sections.forEach(function (s, i) { if (s && s.offsetTop <= y) idx = i; });
    setActive(idx);
  }, { passive: true });
  window.addEventListener('resize', function () { moveIndicator(pills[curIdx]); }, { passive: true });
})();
