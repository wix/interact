/* =========================================================================
   @wix/interact — DOCUMENTATION: example controls (host chrome)
   Draws the "Frame 635" control cluster — Full screen · Code · Replay — over
   every embedded example from the NEW batch (visual-examples/…), centred on the
   bottom edge of the preview per Figma "Frame 521", and wires each button:
     · Full screen → opens the example large in the blurred modal (preview panel)
     · Code        → opens the modal on the example's full, fetched source
     · Replay      → resets the example (reloads its iframe)
   Per the visual-example design system these controls are HOST chrome: the
   example files themselves must never draw them, they only *listen* for replay.
   One shared modal (reusing the .ex-modal styling) is injected per page.
   Guarded end-to-end, so a page with no new-batch previews is a no-op.
   Load once at the end of <body>, after the previews it enhances.
   ========================================================================= */
(function () {
  'use strict';

  var BATCH = 'visual-examples/';   /* the new example set; legacy examples/ keep the old chrome */

  /* ---- icons ----
     Cluster glyphs trace the Figma "Frame 635" marks in a viewBox sized so 1 unit ≈ 1
     design px (≈10.4×7.6 box), stroked 1px and non-scaling. The modal-action variants
     reuse the chapters' existing 24×24 line icons so both surfaces match.
     (Defined before first use — buildModal/buildCluster read it during injection below.) */
  var ICON = {
    /* Full screen — Figma "Rectangle 405": four corner brackets, glyph box 10.344×10.344 */
    full:   '<svg viewBox="0 0 10.344 10.344" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M0 2.586V0H2.586M0 7.758V10.344H2.586M7.758 10.344H10.344V7.758M10.344 2.586V0H7.758"/></svg>',
    /* Code — Figma "Group 510": two chevrons, glyph box 10.383×7.624 */
    code:   '<svg viewBox="0.674 0.335 10.383 7.624" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M7.61032 0.335333L11.0569 4.14725L7.61032 7.95917"/>' +
              '<path d="M4.12063 0.335333L0.674072 4.14725L4.12063 7.95917"/></svg>',
    /* Replay — Figma "Vector 45": open rectangular loop with an arrowhead, glyph box 12.912×10.974 */
    replay: '<svg viewBox="0 0 12.912 10.974" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M12.087 3.025L12.087 0L6.042 0L0 0L0 1.316L0 7.947L4.029 7.903L12.912 7.816M9.798 4.658L12.912 7.816L9.798 10.974"/></svg>',
    close:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg>',
    codeLg:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 6L10 18.5"/><path d="M6.5 8.5L3 12L6.5 15.5"/><path d="M17.5 8.5L21 12L17.5 15.5"/></svg>',
    replayLg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.1679 8C19.6247 4.46819 16.1006 2 11.9999 2C6.81459 2 2.55104 5.94668 2.04932 11"/><path d="M17 8H21.4C21.7314 8 22 7.73137 22 7.4V3"/><path d="M2.88146 16C4.42458 19.5318 7.94874 22 12.0494 22C17.2347 22 21.4983 18.0533 22 13"/><path d="M7.04932 16H2.64932C2.31795 16 2.04932 16.2686 2.04932 16.6V21"/></svg>'
  };

  var previews = Array.prototype.slice.call(document.querySelectorAll('.tg-preview'))
    .filter(function (p) {
      var f = p.querySelector('iframe');
      return f && (f.getAttribute('src') || '').indexOf(BATCH) !== -1;
    });
  if (!previews.length) return;

  var modal = buildModal();

  previews.forEach(function (preview) {
    var frame = preview.querySelector('iframe');
    preview.classList.add('vx-host');            /* marks a preview as carrying host chrome (no longer a
                                                    size container: the cluster is absolute px now) */
    preview.appendChild(buildCluster(frame, modal));
    wireNestedScroll(frame);
  });

  /* ---- nested scroll: hand the gesture over when the example runs out -------------------------
     THE PROBLEM IS IN THIS DOCUMENT, NOT IN THE EXAMPLE. Five examples scroll internally
     (combo what is trigger, index-mobile, viewenter-triangles, viewprogress-reading-bar,
     viewprogress-scrollytelling) and on a phone that internal scroll did not work inline while
     working perfectly in the full-screen modal. The designer, 20 Aug 2026: "they both work great when the
     modal is open, but not when it the iframe on the main page."

     The modal's only relevant difference is one line — `document.body.style.overflow = 'hidden'` in
     open() below. So when the chapter can scroll, the phone gives a drag over the example to the
     CHAPTER; when it cannot, the drag reaches the iframe. Nothing set inside the example can change
     that, which is why `overscroll-behavior: contain` in there fixed nothing: the frame never
     received the gesture to contain.

     THE MECHANISM AND EVERY DEAD END ARE IN docs-touch-scroll.js — read the header there before
     changing anything here, because two of the obvious fixes have already been tried and shipped
     and neither worked on a phone. All this side does is say which document to enable it on.

     NO EXAMPLE FILE CHANGES, deliberately. The iframe is same-origin, so this side can reach into
     it and needs no reporting channel; an example stays a file that works standalone and knows
     nothing about its host. Cross-origin or file:// throws on contentDocument, and the catch leaves
     the page exactly as it was — the pre-existing behaviour, not a broken one. */
  function wireNestedScroll(frame) {
    function attach() {
      try {
        var doc = frame.contentDocument;
        if (!doc || !window.docsTouchScroll) return;
        /* The mechanism, the momentum and the decline-at-the-edges rule all live in
           docs-touch-scroll.js, because the mobile nav needs exactly the same thing and this had
           already been written twice. Resolving the scroller is its job too: it takes the NEAREST
           scrollable ancestor of the touch target, the way native scroll chaining does, which is
           what `combo what is trigger` needs — it has three internal scrollers, and picking the
           largest in the document moved a panel the reader was not touching. */
        window.docsTouchScroll.document(doc);
      } catch { /* cross-origin or file:// — leave the page exactly as it was */ }
    }

    frame.addEventListener('load', attach);
    /* An eager iframe can already be loaded by the time this script runs at the end of <body>, in
       which case the load event has been and gone and attach() would never fire. */
    try { if (frame.contentDocument && frame.contentDocument.readyState === 'complete') attach(); }
    catch { /* not readable — the load listener above is the only path, and it is enough */ }
  }

  /* ---- the cluster: one label bar + three olive icon buttons ---- */
  function buildCluster(frame, modal) {
    var root = el('div', 'vx-controls');

    var labels = el('div', 'vx-controls-labels');
    ['Full screen', 'Code', 'Replay'].forEach(function (t) {
      var c = el('span', 'vx-controls-label'); c.textContent = t; labels.appendChild(c);
    });

    var row  = el('div', 'vx-controls-buttons');
    var full = cbtn(ICON.full,   'Open full-screen preview', 'vx-cbtn--full');
    var code = cbtn(ICON.code,   'View example code',        'vx-cbtn--code');
    var rep  = cbtn(ICON.replay, 'Replay animation',         'vx-cbtn--replay');
    row.appendChild(full); row.appendChild(code); row.appendChild(rep);

    root.appendChild(labels); root.appendChild(row);

    /* TWO NAMES, ON PURPOSE. `title` is the iframe's ACCESSIBLE name and stays a full sentence —
       a screen reader announcing the frame needs the description. data-vx-name is the example's
       own short name, the text on its label plate ("HOVER", "POINTER MOVE", "TRIGGERS"). The
       modal DRAWS neither: it takes this one as the dialog's aria-label, so the name is still
       announced on open while the reader sees only the example, which labels itself. */
    var title = frame.getAttribute('data-vx-name') || frame.getAttribute('title') || 'Example';
    var src   = frame.getAttribute('src');
    activate(full, function () { modal.open(src, title, false, full); });
    activate(code, function () { modal.open(src, title, true, code); });
    rep.addEventListener('click', function () { replay(frame); });
    return root;
  }

  function activate(button, action) {
    button.addEventListener('click', action);
    /* Interact's activate prevents the native Space click. */
    button.addEventListener('keydown', function (event) {
      if (event.code !== 'Space' || !button.dataset.interactKey) return;
      event.preventDefault();
      if (!event.repeat) action();
    });
  }

  /* Replay: the house pattern — every new-batch example listens for this message and resets
     its own animation in place (no iframe reload, so no flash). */
  function replay(frame) {
    try { frame.contentWindow.postMessage({ type: 'replay' }, '*'); } catch { /* the frame is already detached */ }
  }

  /* ---- one shared modal, reusing the existing .ex-modal styling ---- */
  function buildModal() {
    var overlay = el('div', 'ex-modal'); overlay.id = 'vxExModal';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
    overlay.inert = true;
    overlay.innerHTML =
      '<div class="ex-modal-wrapper">' +
        /* No visible heading — the example's own label plate already names the trigger, so the
           name goes on the dialog as its ACCESSIBLE name instead (see open()). */
        '<div class="ex-modal-row">' +
          '<div class="ex-modal-container">' +
            '<div class="ex-panel ex-preview"><iframe title="Example preview" loading="lazy"></iframe></div>' +
            '<div class="ex-panel ex-code"><div class="vx-code-mount"></div></div>' +
          '</div>' +
          '<div class="ex-modal-actions">' +
            '<button class="ex-modal-btn ex-btn-close" type="button" title="Close" aria-label="Close">' + ICON.close + '</button>' +
            '<button class="ex-modal-btn ex-btn-code" type="button" title="Toggle code" aria-label="Toggle code">' + ICON.codeLg + '</button>' +
            '<button class="ex-modal-btn ex-btn-replay" type="button" title="Replay" aria-label="Replay">' + ICON.replayLg + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    var frame      = overlay.querySelector('.ex-preview iframe');

    /* THE MODAL'S FRAME GETS THE SAME TREATMENT AS AN INLINE ONE. The designer, 23 Aug 2026: "the touch is
       getting busted a lot. for example when i open a modal and go back to the main page, it is
       suddenly stops working. lets try and cover all cases to make sure the touch always works."

       It used to rely on native scrolling here, which happened to work because open() locks the host
       body — so the modal and the page ran on two different mechanisms, and only one of them was
       ever tested on a phone. Now both are driven by the same code, so there is one behaviour to be
       right rather than two to keep in step. `chain: false` because the page behind is locked: a
       flick reaching the end of the example must not scroll something invisible.

       Re-attached on every load because open() swaps `src` per example, and each swap is a NEW
       document that needs its own listeners. Listeners on a discarded document go with it, so this
       cannot accumulate. */
    frame.addEventListener('load', function () {
      try {
        if (frame.contentDocument && window.docsTouchScroll) {
          window.docsTouchScroll.document(frame.contentDocument, { chain: false });
        }
      } catch { /* cross-origin or file:// — native behaviour, as before */ }
    });
    var preview    = overlay.querySelector('.ex-preview');
    var codeP      = overlay.querySelector('.ex-code');
    var mount      = overlay.querySelector('.vx-code-mount');
    var codeToggle = overlay.querySelector('.ex-btn-code');
    var closeBtn   = overlay.querySelector('.ex-btn-close');
    var replayBtn  = overlay.querySelector('.ex-btn-replay');
    var opener;

    var curSrc = null, loadedSrc = null, cm = null;

    /* fetch and show the ACTUAL full source, syntax-coloured via CodeMirror when present
       (material-darker, like the examples site), otherwise a plaintext <pre> fallback */
    function loadCode(src) {
      if (loadedSrc === src) return; loadedSrc = src;
      mount.innerHTML = ''; cm = null;
      fetch(src).then(function (r) { return r.text(); }).then(function (t) {
        ensureCodeMirror(function (ok) {
          if (loadedSrc !== src) return;
          if (ok && window.CodeMirror) {
            cm = window.CodeMirror(mount, {
              value: t, mode: 'htmlmixed', theme: 'material-darker',
              readOnly: true, lineNumbers: true, lineWrapping: false
            });
            requestAnimationFrame(function () { if (cm) cm.refresh(); });
          } else {
            var pre = document.createElement('pre'); pre.textContent = t; mount.appendChild(pre);  /* plaintext fallback */
          }
        });
      }).catch(function () {
        if (loadedSrc !== src) return;
        var pre = document.createElement('pre'); pre.textContent = '// could not load ' + src +
          '\n// (the Code panel fetches the source — view the docs over http://, not file://)'; mount.appendChild(pre);
      });
    }
    function showCode(on) {
      if (on) loadCode(curSrc);
      codeP.classList.toggle('visible', on);
      preview.classList.toggle('hidden', on);
      codeP.inert = !on;
      preview.inert = on;
      codeToggle.classList.toggle('active', on);
      codeToggle.setAttribute('aria-pressed', String(on));
      if (on && cm) requestAnimationFrame(function () { if (cm) cm.refresh(); });   /* CM needs a refresh once visible */
    }
    function open(src, title, withCode, button) {
      opener = button;
      if (curSrc !== src) {                 /* new example → reset both panels */
        curSrc = src; loadedSrc = null; cm = null; mount.innerHTML = '';
        frame.setAttribute('src', src);
      }
      overlay.setAttribute('aria-label', title || 'Example');   /* names the dialog without drawing it */
      showCode(!!withCode);
      overlay.inert = false;
      overlay.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function close() {
      overlay.classList.remove('open');
      overlay.inert = true;
      document.body.style.overflow = '';
      if (opener) opener.focus({ preventScroll: true });
    }

    activate(codeToggle, function () { showCode(!codeP.classList.contains('visible')); });
    activate(closeBtn, close);
    replayBtn.addEventListener('click', function () { replay(frame); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay.classList.contains('open')) close();
    });

    if (window.docsMotion) window.docsMotion(function (mount) {
      var spring = 'cubic-bezier(.16,1,.3,1)';
      var elements = {
        'vx-overlay': overlay, 'vx-dialog': overlay.querySelector('.ex-modal-wrapper'),
        'vx-preview': preview, 'vx-source': codeP,
        'vx-close': closeBtn, 'vx-toggle': codeToggle, 'vx-replay': replayBtn
      };
      function state(duration, styles, springDuration) {
        return { transitionProperties: Object.keys(styles).map(function (name) {
          var useSpring = name === 'transform' && springDuration;
          return { name: name, value: styles[name], duration: useSpring ? springDuration : duration,
            easing: useSpring ? spring : 'ease' };
        }) };
      }
      var effects = {
        'vx-overlay': state(350, {
          'background-color': 'rgba(0,0,0,.85)', 'backdrop-filter': 'blur(12px)', opacity: '1', visibility: 'visible'
        }),
        'vx-dialog': state(300, { transform: 'none', opacity: '1' }, 350),
        'vx-preview': state(300, { opacity: '0', visibility: 'hidden', transform: 'scale(1.02)' }, 300),
        'vx-source': state(300, { opacity: '1', visibility: 'visible', transform: 'scale(1)' }, 300),
        'vx-highlight': state(180, { 'background-color': '#6d5f40', color: '#ffe6ab' }),
        'vx-action': state(200, { 'background-color': 'var(--doc-bg)', color: 'var(--doc-gold)',
          'border-color': 'var(--doc-border)', transform: 'none' }),
        'vx-turn': state(200, { transform: 'rotate(90deg)' })
      };
      var dialog = ['vx-overlay', 'vx-dialog'];
      var panels = ['vx-preview', 'vx-source'];
      function change(keys, action) {
        return keys.map(function (key) { return { key: key, effectId: key, stateAction: action }; });
      }
      var interactions = [
        { key: 'vx-close', trigger: 'activate', effects: change(dialog, 'remove') },
        { key: 'vx-toggle', trigger: 'activate', effects: change(panels, 'toggle') },
        { key: 'vx-close', trigger: 'interest', effects: [{ effectId: 'vx-action' }, { effectId: 'vx-turn', selector: 'svg' }] },
        { key: 'vx-toggle', trigger: 'interest', effects: [{ effectId: 'vx-action' }] },
        { key: 'vx-replay', trigger: 'interest', effects: [{ effectId: 'vx-action' }] }
      ];
      previews.forEach(function (host, i) {
        ['full', 'code', 'replay'].forEach(function (type) {
          var key = 'vx-' + type + '-' + i;
          elements[key] = host.querySelector('.vx-cbtn--' + type);
          interactions.push({ key: key, trigger: 'interest', effects: [{ effectId: 'vx-highlight' }] });
          if (type !== 'replay') interactions.push({
            key: key, trigger: 'activate',
            effects: change(dialog, 'add').concat(change(panels, type === 'code' ? 'add' : 'remove'))
          });
        });
      });
      var dispose = mount({ interactions: interactions, effects: effects }, elements);
      window.addEventListener('pagehide', function (event) { if (!event.persisted) dispose(); });
    });

    return { open: open, close: close };
  }

  /* ---- helpers ---- */
  function el(tag, cls) { var n = document.createElement(tag); if (cls) n.className = cls; return n; }
  function cbtn(svg, label, mod) {
    var b = el('button', 'vx-cbtn' + (mod ? ' ' + mod : '')); b.type = 'button';
    b.setAttribute('aria-label', label); b.title = label; b.innerHTML = svg; return b;
  }

  /* Lazily load CodeMirror (material-darker) from the CDN the first time the Code panel opens, so a
     chapter only needs the ONE <script> include — no per-page CodeMirror boilerplate. If the page
     already ships CodeMirror, or the CDN is unreachable, the callback still fires (ok=false → the
     modal falls back to a plaintext <pre>). */
  var cmState = 0, cmWaiters = [];   /* 0 idle · 1 loading · 2 ready · 3 failed */
  function ensureCodeMirror(cb) {
    if (window.CodeMirror) return cb(true);
    if (cmState === 2) return cb(true);
    if (cmState === 3) return cb(false);
    cmWaiters.push(cb);
    if (cmState === 1) return;
    cmState = 1;
    var base = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.18/';
    [base + 'codemirror.min.css', base + 'theme/material-darker.min.css'].forEach(function (href) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
    });
    var scripts = [base + 'codemirror.min.js', base + 'mode/xml/xml.min.js',
      base + 'mode/javascript/javascript.min.js', base + 'mode/css/css.min.js', base + 'mode/htmlmixed/htmlmixed.min.js'];
    (function next(i) {
      if (i >= scripts.length) { cmState = 2; flush(true); return; }
      var s = document.createElement('script'); s.src = scripts[i];
      s.onload = function () { next(i + 1); };
      s.onerror = function () { cmState = 3; flush(false); };
      document.head.appendChild(s);
    })(0);
    function flush(ok) { var w = cmWaiters; cmWaiters = []; w.forEach(function (f) { f(ok); }); }
  }
})();
