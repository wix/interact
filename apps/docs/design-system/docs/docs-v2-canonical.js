/* =========================================================================
   docs-v2-canonical.js — which version of a chapter is the current one

   chapters-v2/ IS the documentation. There is no other version in the tree.

   ── THE RULE: NO READER EVER LANDS IN chapters/ ─────────────────────────
   The designer, 19 Aug 2026: "i dont want anything to link to v1. make sure nothing does. i dont want
   users to get there by accident." Then, offered the airtight version: "do it."

   So chapters/ IS DELETED — all 30 pages, 19 Aug 2026. A v1 URL is now a plain server 404, which is
   the only guarantee that does not depend on a script running. Nothing in the tree depends on the
   folder.

   TO READ AN OLD CHAPTER, READ IT OUT OF GIT — `git show b7e4e3f:chapters/<id>.html` — AND DO NOT
   RESTORE IT INTO THE TREE. Tested, because the obvious `git checkout b7e4e3f -- chapters/` is a
   trap: b7e4e3f PREDATES THIS FILE. The v1 pages only ever carried the <script> tag for it as an
   uncommitted working-tree edit, so a page restored from history has no router in it and WILL render
   the old content. Job 1 cannot save you from that, because Job 1 lives in a script that page does
   not load.

   That deletion is therefore the whole mechanism, and Job 1 below is a guard for a narrower case:
   a chapters/ folder created FRESH from current pages — someone copying chapters-v2/ to chapters/
   as a scratch experiment, a branch that adds one back, a generated copy. Those carry the router,
   so they redirect instead of rendering. Keep it for that; do not keep it in the belief that it
   protects a git restore, because it does not.

   The DEFAULT IS UNREACHABLE, and that inversion is the part worth preserving. It used to be an
   allow-list: chapters named in MIGRATED redirected to their twin and everything else was left
   pointing at v1 — so "reachable" was the fallback, and three pages were quietly still reachable
   (advanced-topics, common-patterns and _TEMPLATE, none of which had a v2 twin to redirect to).
   Now:

     Job 1  ANY page under chapters/ redirects. Not just migrated ones.
     Job 2  The sidebar can never emit a chapters/ href. A chapter with no v2 target is dropped
            from the table rather than linked into the old version.

   Restoring a v1 file, or adding a chapter to the nav table without writing its v2 page, therefore
   cannot open a route into v1. It can only produce a redirect to the catch-all, or an absent nav
   row — both visible, neither a stale page.

   ── Job 1: redirect, before anything paints ─────────────────────────────
   Where a restored page goes:
     · migrated        → its v2 twin, same filename
     · REPLACED_BY     → the v2 chapter that absorbed it
     · anything else   → CATCH_ALL, the current documentation's first page
   The hash and query are preserved on the first of those (same chapter, so a fragment still means
   something) and dropped on the other two, where it would point at a heading that no longer exists.

   location.replace(), not assign() — the stale URL is kept out of the back stack, so Back from a
   redirected page goes where the reader came from instead of bouncing them forward again.

   This must be the FIRST script in <head> on every chapter page: it has to run before
   docs-nav-v2.js (job 2 intercepts what that file publishes) and before anything paints.

   ?v1 pinned a legacy page for hand comparison. It is inert now, because there is no legacy page to
   pin — kept because it costs one regex and it is the hatch a restored file would need. To compare
   versions, read the old one out of git rather than restoring it into the tree.

   ── Job 2: point the sidebar at the current version ─────────────────────
   docs-nav-v2.js hard-codes bare "<id>.html" hrefs (see its comment at :33 — "relative to a
   chapter page inside /chapters/"). Those resolve document-relative, so the same table means
   different files depending on which folder the page sits in. The table is rewritten, at the moment
   docs-nav-v2.js publishes it, to point at chapters-v2/ from wherever we are — and to DROP any
   chapter that has no page there, which is what keeps a v1 href from ever being emitted.

   ── Adding a chapter ────────────────────────────────────────────────────
   Write chapters-v2/<id>.html, add it to the nav table in docs-nav-v2.js, and add its id to
   MIGRATED below. Until it is in MIGRATED it is simply absent from the sidebar — a visible,
   harmless failure. Nothing else in the tree should carry a copy of this list.

   MIGRATED now means "has a page in chapters-v2/", which since the deletion is the only thing it
   can mean. The name is kept because it is what the rest of this file reads.
   ========================================================================= */
(function (global) {
  'use strict';

  /* --- chapters that exist in chapters-v2/ ------------------------------ */
  var MIGRATED = [
    'introduction',
    'installation',
    'first-interaction',
    'html-integration',
    'final-result',
    'config-object',
    'what-is-a-trigger',
    'viewenter',
    'click-hover',
    'viewprogress',
    'pointermove',
    'animationend',
    'what-are-effects',
    'named-effects',
    'keyframe-effects',
    'transition-effects',
    'custom-effects',
    /* Plugins is NEW in the rewritten doc — there is no chapters/plugins.html to redirect FROM.
       It is listed here so every sidebar, in both folders, points at chapters-v2/plugins.html. */
    'plugins',
    'what-is-an-interaction',
    'source-target',
    'effects-array',
    'multi-interaction',
    'understanding-conditions',
    'responsive-design',
    'what-is-a-list',
    'using-lists',
    'what-is-a-sequence',
    'using-sequences'
  ];

  /* --- v1 chapters with NO v2 twin, and where their URL should land -----
     The two the rewrite deleted outright. Both files are gone now, so these entries only matter if
     one comes back (see Job 1 above) — but they are the difference between a restored page landing
     on the chapter that absorbed its material and landing on the generic catch-all, so they are
     worth the four lines.

     Anything not listed here and not in MIGRATED falls through to CATCH_ALL — including
     _TEMPLATE.html, a v1 authoring stub with no reader-facing content. The current template is
     "copy the <head> from any page in chapters-v2/" (see DOCS-DESIGN-SYSTEM.md). */
  var REPLACED_BY = {
    /* "Common patterns, best practices & examples" → the rewrite folded the worked examples into
       the chapter that walks through the finished build. */
    'common-patterns': 'final-result',
    /* "Advanced topics" was a single-chapter stub with no successor, so its URL lands at the
       start of the current documentation rather than at an arbitrary chapter. */
    'advanced-topics': 'introduction'
  };

  /* Where a legacy URL goes when nothing more specific applies. */
  var CATCH_ALL = 'introduction.html';

  /* --- structure changes in the rewritten doc --------------------------- */

  /* Sections the rewrite dropped: both were single-chapter stubs and are gone from the new version.
     Applied UNCONDITIONALLY. It used to be v2-pages-only, because the two v1 pages lived in these
     sections and a page whose own section had been removed renders a sidebar with nothing active.
     Those pages no longer exist, so there is nothing left that needs its section kept.

     Note these are section ids from docs-nav-v2.js's table, not chapter ids — the generic
     "drop a chapter with no v2 page" rule in patch() would remove the two chapters anyway, but it
     would leave their section chips behind, and the rewrite deleted the sections too. */
  var DROP_SECTIONS = { 'advanced': true, 'best-practices': true };

  /* Chapters the rewrite renamed. Files keep their old names, so only titles change. Applied
     in both folders, so the sidebar reads the same everywhere.
     The four short trigger names (viewEnter, viewProgress, pointerMove, animationEnd) are
     deliberately NOT expanded to the doc's "Entrance animations (viewEnter)" and friends: in a
     240px rail panel the short form is the better label, and it is the trigger's real name. */
  var RETITLE = {
    'introduction':     'About Interact',
    'installation':     'Installation and entry points',
    'final-result':     'The final result',
    'keyframe-effects': 'Time and scrub effects',
    'click-hover':      'Click and hover',
    'source-target':    'Source and target resolving',
    'effects-array':    'Effects array and cascading logic'
  };

  /* The new "Plugins" chapter is now in the nav table (docs-nav-v2.js, Effects section) and in
     MIGRATED above, so it resolves to chapters-v2/plugins.html from both folders. */

  var V2_DIR = 'chapters-v2';
  var V1_DIR = 'chapters';

  function isMigrated(id) { return MIGRATED.indexOf(id) !== -1; }

  var path = String(global.location && global.location.pathname || '');
  var inV2 = path.indexOf('/' + V2_DIR + '/') !== -1;
  var inV1 = !inV2 && path.indexOf('/' + V1_DIR + '/') !== -1;

  global.DOCS_V2 = {
    MIGRATED: MIGRATED,
    RETITLE: RETITLE,
    DROP_SECTIONS: DROP_SECTIONS,
    REPLACED_BY: REPLACED_BY,
    isMigrated: isMigrated,
    inV2: inV2,
    inV1: inV1
  };

  /* ── Job 1: redirect EVERY v1 page ───────────────────────────────────── */
  var search = String(global.location && global.location.search || '');
  var pinnedToV1 = /(^\?|&)v1(=|&|$)/.test(search);

  if (inV1 && !pinnedToV1) {
    var file = path.slice(path.lastIndexOf('/') + 1);
    var id = file.replace(/\.html?$/i, '');
    var target, keepFragment;
    if (isMigrated(id)) {
      target = file;                              // same chapter, rewritten
      keepFragment = true;                        // so #section still means something
    } else if (REPLACED_BY[id]) {
      target = REPLACED_BY[id] + '.html';         // absorbed by another chapter
      keepFragment = false;                       // its headings are not this page's headings
    } else {
      target = CATCH_ALL;                         // no successor — start of the current docs
      keepFragment = false;
    }
    global.location.replace('../' + V2_DIR + '/' + target +
      (keepFragment ? search + (global.location.hash || '') : ''));
    return;   // nothing below matters: this document is being replaced
  }

  /* ── Job 2: rewrite the nav table ────────────────────────────────────── */

  /* The href in the table is a bare file name; strip any folder a previous pass added so this
     is safe to run more than once. */
  function fileOf(href) { return String(href).replace(/^.*\//, ''); }

  /* THE HREF IS ALWAYS INSIDE chapters-v2/. There is deliberately no branch that can return a
     V1_DIR path — that branch is what used to make the sidebar a route into the old version
     whenever a chapter was in the nav table but not yet rewritten. A chapter with no v2 file
     returns null instead, and patch() drops the row. */
  function currentHref(chapter) {
    var file = fileOf(chapter.href);
    var target = isMigrated(chapter.id) ? file
               : (REPLACED_BY[chapter.id] ? REPLACED_BY[chapter.id] + '.html' : null);
    if (!target) return null;
    return inV2 ? target : '../' + V2_DIR + '/' + target;
  }

  function patch(sections) {
    if (!sections || sections.__docsV2Patched) return sections;

    for (var i = sections.length - 1; i >= 0; i--) {
      if (DROP_SECTIONS[sections[i].id]) sections.splice(i, 1);
    }

    sections.forEach(function (section) {
      /* Rewrite titles, resolve hrefs into chapters-v2/, and REMOVE any chapter that has no page
         there. Dropping the row is the safe failure: an absent nav entry is visible the moment you
         look at the sidebar, whereas a row pointing into chapters/ looks completely normal and
         quietly serves the previous version. */
      section.chapters = (section.chapters || []).filter(function (chapter) {
        if (RETITLE[chapter.id]) chapter.title = RETITLE[chapter.id];
        var href = currentHref(chapter);
        if (!href) return false;
        chapter.href = href;
        return true;
      });
    });

    /* a section left with no chapters would render as an empty rail chip */
    for (var j = sections.length - 1; j >= 0; j--) {
      if (!sections[j].chapters || !sections[j].chapters.length) sections.splice(j, 1);
    }

    try {
      Object.defineProperty(sections, '__docsV2Patched', { value: true, enumerable: false });
    } catch (e) { sections.__docsV2Patched = true; }

    return sections;
  }

  global.DOCS_V2.patchNav = patch;

  /* docs-nav-v2.js ends with `global.DOCS_NAV_V2_SECTIONS = SECTIONS`, and its render closure
     reads that same array — so patching the array IN PLACE on assignment is what makes this
     work without touching that file. Intercept the assignment rather than patching after the
     mount call, so no page needs its own script in between. */
  if (Object.getOwnPropertyDescriptor(global, 'DOCS_NAV_V2_SECTIONS')) {
    patch(global.DOCS_NAV_V2_SECTIONS);   // already loaded (a page with the scripts in the old order)
  } else {
    var store;
    try {
      Object.defineProperty(global, 'DOCS_NAV_V2_SECTIONS', {
        configurable: true,
        enumerable: true,
        get: function () { return store; },
        set: function (value) { store = patch(value); }
      });
    } catch (e) {
      /* Can't intercept: leave the table alone and let a page call DOCS_V2.patchNav() itself
         between docs-nav-v2.js and mountDocsNavV2(). */
    }
  }
})(window);
