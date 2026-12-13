# Motion

How the examples move. Everything here is extracted from the built examples rather than
invented, and each rule carries **how much evidence it has** — a rule from one example is a
hypothesis, not a law. Update the counts as examples land; if a new one contradicts a rule,
rewrite the rule rather than bolting on an exception.

| | Confirmed on |
|---|---|
| The beat as the unit of time; keyframe staging with `HOLD` instead of `delay` | `click-hexagon`, `viewenter-triangles`, `hover-modes` (once) |
| The two easings, channel separation | `click-hexagon` only. **A design can overrule them** — see "a design that draws several copies" below, where the measured spacing forces `linear` throughout. A *bounded landing* does not: it shrinks the spring's amplitude, it does not remove it (`hover-layers`). |
| `fill: 'both'`, at-rest paint in CSS | `click-hexagon`, `viewenter-triangles`, `hover-modes`, and consistent with both scrubs |
| Scrub rules (pure function of progress, easing in JS, pose interpolation) | `viewprogress-reading-bar`, `viewprogress-scrollytelling` |
| Spacing-implies-rate, `once` needs a labelled absence | `hover-modes` (once); the states-as-equal-time-steps half is `hover-layers` only — new, treat as provisional |
| Movement vocabulary, "make the semantics legible" | every example in the set |

The **gesture budget** is the rule most often bent, and knowingly: `BEAT * 2` holds for one move the
reader is waiting on, but a composition with many parts cannot be legible inside it. The once
exodus runs `BEAT * 3` for thirteen departures (`BEAT/6` each) — state the number and the reason in
a comment when you exceed the budget, rather than quietly stretching it.

The governing idea: **an example exists to make one library behaviour readable.** The
motion is not decoration on top of that, it *is* the explanation. Every timing choice
below serves legibility, not polish.

## The beat

`BEAT = 600` — one discrete move. It is the set's unit of time and everything else is a
multiple or a simple fraction of it:

| | | |
|---|---|---|
| `BEAT` | 600 | one discrete move — a ring's 90° turn |
| `BEAT * 2` | 1200 | a **compound** move: two things in sequence |
| `BEAT / 2` | 300 | a **legibility lead** — dead time so two events cannot land on one frame |
| `BEAT / 4` | 150 | **punctuation** between the steps of a continuous loop |

Derived, in the hexagon's `state` ratchet:

```js
const PAUSE = BEAT / 4;          // 150 — punctuates the step, it is not a sit
const STEP  = BEAT * 2 + PAUSE;  // 1350 — turn, follow, rest
const TURN  = STEP * 4;          // 5400 — one revolution, a seamless loop
```

**Budget.** A single gesture the reader triggers stays at or under `BEAT * 2` — they are
waiting for it, and an example is watched repeatedly while someone reads around it. A
*looping* animation (the `state` ratchet) may be far longer, 5400 here, because the reader
is not waiting for it to end.

## Two easings, and only two

```js
const SNAP = 'cubic-bezier(0.34, 1.56, 0.64, 1)';   // everything that travels
const HOLD = 'linear';                              // everything that does not
```

`SNAP` overshoots past 1. That slight overrun is what keeps a 600ms mechanical move from
reading as inert, and it is the same curve as the repo's other 90° rotations — do not
introduce a second travel easing without a reason worth writing down.

### When a move lands in a slot: keep the spring, shrink the amplitude

**Confirmed on `hover-layers`, and it started as the wrong answer.** SNAP's overrun is ~9.8%, and
in a composition of parts fitted into each other an overrun is a *collision*: that example's bar
would reach 417 wide into a 380 slot and break 24px out through the card's right side. The first
build concluded "so it cannot have a spring" and used easeOutSine throughout. The designer's verdict was
**"all the eases seem stiff"**, and she was right — the conclusion was a non-sequitur.

The fix is that `cubic-bezier(0.34, y1, 0.64, 1)` is a *family*: hold the shape, tune `y1` to the
gap the move actually has. Measure the headroom, pick the amplitude, and put the biggest one on
the biggest element, because that is the one the gesture feels like:

```js
const SNAP   = 'cubic-bezier(0.34, 1.56, 0.64, 1)';   // ~9.8% — nothing beyond the landing
const SPRING = 'cubic-bezier(0.34, 1.36, 0.64, 1)';   // ~4.3%
const NUDGE  = 'cubic-bezier(0.34, 1.28, 0.64, 1)';   // ~2.4% — a move boxed in tight
```

Two consequences worth having in mind before you reach for a flatter curve:

- **A spring makes a move ARRIVE early and FINISH late; a flat ease-out makes those the same
  instant.** That is why `hover-layers`' card read as slow at every duration until it got SNAP —
  it now crosses full height at 284ms of a 748ms window and spends the rest settling out of the
  overshoot. If something "feels slow", check whether arrival and completion have been collapsed
  onto one moment before shortening anything.
- **Springing the container buys the contents room.** The same card clears the row its layers sit
  in at t = 0.12 rather than 0.27, and the bar's row at 0.32 rather than 0.76, purely because it
  overshoots past its final height. Sequencing that looked forced under a flat curve stops being.

**Verify the amplitudes, do not assume them.** Freeze the clock and sample every gap a spring
could close — see "holding a built frame against a designed one" in [verify.md](verify.md).

`HOLD` (`linear`) is used in three distinct places:

1. Segments **between two equal values**, where easing is mathematically moot. Declare it
   anyway — it states that the segment is deliberately a hold, not an oversight.
2. Paint-only keyframes (a fill or stroke swap), where a curve on a colour reads as a
   mistake.
3. **The effect-level `easing` whenever the keyframes carry their own per-segment easing.**

That third one is a hard rule:

> If a `keyframeEffect` stages its own timing with per-keyframe `easing`, the effect-level
> `easing` **must** be `'linear'`. Otherwise the two compose — the effect curve warps the
> offsets your keyframes are placed at — and the staging silently drifts out of time.

Every staged effect in the hexagon sets `easing: 'linear'` at the effect level for exactly
this reason.

### Easing a scrub

A scrubbed effect has no duration, so easing is a function of progress applied in JS:

```js
const easeOut = (q) => 1 - Math.pow(1 - q, 3);   // settling into a resting position
```

Use it for something coming to rest (the reading bar's circles gliding into their fan).
Use **plain linear `q`** for anything the reader can check against a numeric readout — a
curve there makes the number visibly disagree with the motion.

### A scrub through designed poses

When the design is a series of keyframes rather than a start and an end, treat each pose as a
moment of rest and **smoothstep across each segment**:

```js
const t = progress * (POSES.length - 1);
const i = Math.min(POSES.length - 2, Math.floor(t));
const f = t - i;
const eased = f * f * (3 - 2 * f);      // velocity 0 at both ends of every segment
```

Every designed pose then gets a beat of stillness the eye can read, while the motion stays
continuous and fully reversible. Linear tweening runs the poses together and the reader sees
one long drift instead of the composition the frames describe.

Two consequences worth knowing. Smoothstep hits `f = 0` exactly at each pose, which is what
lets `--poses` verify fidelity at `progress = i/(n−1)` — and equally why that check cannot see
the easing at all. And interpolate in **the space the design was authored in**: the
scrollytelling circles tween in polar coordinates about their fixed origin, because the design
is a spiral. Cartesian tweening would hit all ten poses exactly and still cut chords across
every arc.

## A design that draws several copies at once has already told you the timing

**Confirmed on `hover-modes` (once).** When a frame shows N copies of the same moving thing
mid-flight, their **spacing is a statement about easing, and their count is a statement about
stagger.** Read it before choosing either:

- **Evenly spaced ⇒ constant speed.** Any easing on the travel bunches them up, so `linear` is
  not a fallback there, it is the measurement. The once mode is `linear` end to end for exactly
  this reason, and it is checkable: the airborne sheets came back 92.89 / 93.06 / 92.91 / 93.06px
  apart against a 93.00px design step, all on the design's −49.00° heading.
- **N visible at once ⇒ give each item's turn the length of one step.** Then N are always in the
  air and the design's snapshot falls out of the clock instead of being aimed at.

**But count the steps the frame CANNOT show.** A 493 frame can only draw what is inside it, so
"five airborne" is a floor, not the flight length. Work the exit out arithmetically instead: from
the ream, a once sheet needs 474 design px to clear the frame's top edge and 502 to clear its
right, so the five steps the frames show (465) leave the last sheet frozen with a corner still on
screen. Six (558) clears either edge at any window shape. **The visible poses come from the design;
the end of the motion comes from the geometry.**

So a mid-flight frame is not a pose to hit — it is a *rate* to reproduce, and it constrains the
whole timeline. Measure the spacing first; it decides numbers you would otherwise pick by feel.

### Several STATES of one build say it too — read them as equal time steps

**Confirmed on `hover-layers`, so this half is `n = 1`.** A storyboard of N frames of one thing
being built is the same measurement spread over time instead of over space: assume the frames are
at `t = 0 … 1` in equal steps and the design hands you the easing directly. `hover-layers`' disc
gives progress 0 · 0.506 · 0.790 · 1, which is easeOutSine (0.496 / 0.864) and is emphatically not
easeOutCubic (0.704 / 0.963) — the wrong one front-loads the build into a burst and a long tail.

Two things make this cheap and worth always doing:

- **Pick the element that runs the whole length as the clock** and fit the easing to it; then
  check the staggered parts against the same frames. Something absent in frame 2 and half-done in
  frame 3 pins its window without any guessing.
- **Verify it by freezing the clock, not by waiting.** `getAnimations().forEach(a => {a.pause();
  a.currentTime = T})` captures an exact `T` with no timing race, so a built frame can be held
  against its designed one directly. That is what showed easeOutCubic was wrong.

Expect the storyboard to disagree with itself somewhere — these are hand-drawn — and resolve it the
step-6 way rather than by averaging.

**And know exactly what this measurement can and cannot tell you: a storyboard cannot draw a
spring.** An overshoot lives *between* the frames — a designer drawing four states of a build has
no way to show one, and would not think to. So the frames measure a **rate**, which is real and
worth fitting; they are silent on **overrun**, and silence is not evidence of zero. Read the fitted
curve as the deceleration to aim for, then add the spring on top. Taking easeOutSine as the literal
answer is what made `hover-layers` read stiff, and no amount of re-fitting the frames would ever
have surfaced it — only a human looking at it did.

## Stage a compound move inside ONE keyframe set — never with `delay`

When two elements move in sequence, both effects get the **same duration** and the one
that goes second waits inside its own keyframes with a `HOLD` segment:

```js
const quarter = (name, late) => ({
  keyframeEffect: { name, keyframes: late
    ? [ { offset: 0,   transform: 'rotate(0deg)',  easing: HOLD },   // wait…
        { offset: 0.5, transform: 'rotate(0deg)',  easing: SNAP },   // …then go
        { offset: 1,   transform: 'rotate(90deg)' } ]
    : [ { offset: 0,   transform: 'rotate(0deg)',  easing: SNAP },   // go…
        { offset: 0.5, transform: 'rotate(90deg)', easing: HOLD },   // …then hold
        { offset: 1,   transform: 'rotate(90deg)' } ] },
  duration: BEAT * 2, easing: 'linear', fill: 'both',
});
```

**Why not `delay`?** Because one duration governing the whole compound move is what makes
it reverse as a *unit* under `alternate` and hold correctly at any frame under `state`.
Split the same choreography across two durations plus a delay and the second element's
reversal starts at the wrong moment.

`delay` is reserved for genuine dead time **before** the first frame — see REPEAT below.

### Many parts: share the START, vary the LENGTH

**Confirmed on `hover-modes` (alternate) and `hover-layers`.** The rule above is about two elements
in *sequence*. When several parts move at once, the thing that decides whether the group reads as
alive or as machinery is that **they must not all stop on the same frame.** The sheet fan's own
comment records the diagnosis: one shared duration "made this read mechanically — all five starting
AND stopping on the same frame though one travels 213 and another is pinned." Its five lifts now
run 0.6 → 1.4 beats *graded by distance*, and they still start together, which is what keeps them
symmetrical under `alternate`.

The two ways to get there are equivalent in feel and differ only in bookkeeping:

- **Separate durations, one start** — the fan. Simplest when nothing waits.
- **One duration, graded windows inside the keyframes** — `hover-layers`, which needs staggered
  *starts* as well because a layer must not appear outside the card that is still opening.

Either way, grade the lengths by something real — distance travelled, or the order the design
states — never by an arbitrary ladder. And check the failure mode directly: if the parts land
together, you have built a machine.

## Separate the channels in time

Transform in one half of the timeline, colour in the other. Never both at once.

The reader can only attend to one change at a time, and a docs example needs both read. In
the hexagon's `once` mode the rotation completes in the first half and the whole stack dims
in the second; the Figma frames confirm the colours are still at rest when the middle ring
has already finished turning.

The exception is a change that is *the same event* — `alternate`'s crossfade lands inside
the first 10% because it marks the start of the turn rather than being a second beat.

## `fill: 'both'`, always

Both the at-rest pose and the end state have to be authoritative. Without it the object
flashes to its unanimated paint at one end or the other.

Consequence: `fill: 'both'` effects **hold** after they finish, so anything that tears a
mode down must also `document.getAnimations().forEach((a) => a.cancel())`. See the
switching sequence in SKILL.md.

## At-rest paint belongs to CSS, not the animation

The object's resting appearance is a stylesheet rule, scoped with `[data-mode="…"]` on
`<body>` when the example has modes. Set the attribute *before* mounting, so the new
at-rest paint is in place before anything is visible.

Never let the first keyframe be the only thing that establishes the resting look — a
teardown, a reduced-motion path or a failed load all leave the object unpainted.

## Loops

`iterations: Infinity`, with the last frame equal to the first plus a whole revolution, so
the wrap is seamless:

```js
frames.push({ offset: 1, transform: 'rotate(360deg)' });
```

Loop rather than finish whenever the mode must never *complete* — `state` needs something
running to pause, so it drives a continuous ratchet, not a one-shot.

## Make the library's semantics legible — do not smooth them away

**This is the most important rule on the page.** Where the library's real behaviour looks
like a glitch, design so it reads as *intentional*. Do not hide it — an example that
conceals what the library does teaches the wrong thing.

The canonical case is `repeat`. On every activation it restarts from the beginning, so the
second click and every one after opens by snapping from the held 90° back to 0°. That snap
**is** "restart regardless of current state" — it is the one thing `repeat` does that no
other mode does, and it is the whole point of the example.

The fix was not to remove it but to make it readable: a `BEAT / 2` lead so the snap back
and the new turn do not happen on the same frame, which would read as a stutter. Half a
beat of stillness makes it legible as a restart.

And the cost gets stated plainly in a comment, because the library treats every activation
alike so the *first* click waits out the lead too:

```js
const LEAD = BEAT / 2;   // 300
quarter = (name, late) => ({ /* … */ delay: LEAD + (late ? BEAT : 0), easing: SNAP });
```

## Scrub examples are pure functions of progress

Every visual in a `viewProgress` example must be derived from the scrub's `progress`
argument and nothing else. Never read `scrollTop` in a draw function, never listen to
`scroll` to paint.

```js
customEffect: (element, progress) => { drawMeter(progress); }
```

The payoff is that resize, replay and deep-linking all fall out for free: re-invoke the
draw with a progress value and the scene is correct. The reading-bar example keeps a
`scroll` listener for exactly one purpose — recording *where the reader is* so a resize can
put them back — and its draw functions never read it.

## The object's movement vocabulary

What the set actually does, so a new example looks related to the existing ones:

- **rotation in 90° steps** — quarter turns, never arbitrary angles
- **translation along one axis** at a time
- **fill / stroke swap** between `--vx-gold` and `--vx-bg`
- **opacity** to 0 or 1, not to intermediate values
- **radius / scale** where the object's geometry invites it

Not used, and needing a reason before being introduced: blur, 3D transforms, skew, motion
paths, spring physics beyond `SNAP`'s overshoot, colour outside the palette, and anything
that renders as soft rather than geometric.

## What the motion has to demonstrate, per trigger

| Trigger | What the motion must make readable | Shape |
|---|---|---|
| `viewEnter` | **arrival**, and how `triggerType` changes re-entry | starts from an off state; the interesting variable is stagger and delay across several targets |
| `click` / `activate` | **playback semantics** — the four `triggerType`s differ only on the *second* activation | a repeatable gesture, so the difference is visible by clicking twice |
| `viewProgress` | **reversibility and hold** | must be legible frozen at *any* progress, not only at 0 and 1 |
| `pointerMove` | **two independent axes** | one object, two properties, one per axis — so the mapping is inferable |
| `animationEnd` | **the handoff** | the join has to be visible: something ends, something else starts, more than once |
| `hover` / `interest` | **enter and leave symmetry** | and the hit area must not move — see invariant 6 |

The `click` row is the one that generalises furthest: any example demonstrating
`triggerType` is worthless if the reader only ever activates it once.

### `once` is the hard one: its evidence is an absence

Every other `triggerType` proves itself by doing something on the second activation. `once` proves
itself by doing **nothing**, and "nothing" is indistinguishable from a broken example — so the
design has to *label* the absence rather than leave the reader guessing.

The hover `once` mode does it by making the animation consume its own subject: fourteen sheets of
paper are dealt away and the last one reads **FIN**. Hover again and the stillness is explained by
what is on screen. Two things follow for any `once` example:

- **Spend something.** An end state that visibly cannot happen twice beats an end state that
  merely happens to be final.
- **Put the reveal in the markup, not in an effect.** FIN is printed on the bottom sheet and
  uncovered as the pile empties — no opacity keyframe, nothing to keep in sync, and it is correct
  at every intermediate frame for free.

Also worth knowing before wiring one: with `interest` and `allowA11yTriggers`, `once` means once
**per input method** — a pointer entry and a later focus each get a turn. It is only literally once
if nothing inside is focusable.

### `state` is its mirror: it needs something that never finishes

`state` makes the trigger a play/pause button, so it can only be demonstrated against a loop — a
one-shot reaches its end and then has nothing left to pause. `iterations: Infinity`, always.

**A palindromic frame sequence is a loop, and reading it that way is free.** The hover `state`
design is nine frames that are five poses out and the same four back; taken literally as
keyframes, the first and last are the same pose, so the wrap is seamless with nothing to hide.
Look for that shape before assuming a design is a one-way journey.

Two consequences for the keyframes:

- **Hold at both extremes.** With everything else linear the velocity reverses instantly at the
  peak and again at the trough, which reads as a bounce. Half a beat of stillness at each turns
  the reversal into a breath — and the holds cost nothing, since they are the same pose twice.
- **Every frame has to be worth stopping on**, because the reader chooses where it freezes. That
  is a stronger requirement than any other trigger makes, and closer to the `viewProgress` rule
  ("legible frozen at any progress") than to the other time-driven modes.

## Reduced motion

**Decided (the designer, 4 Aug 2026): do not break the animations.** Under
`prefers-reduced-motion: reduce` an example still animates. Do not shorten the beat, do not
drop `SNAP`, and above all do not skip to the end state — the motion *is* the content of a
documentation page about animation, and an example that holds still teaches nothing.

Currently `visual-example.css` handles only the tag transition, and that stays as it is:

```css
@media (prefers-reduced-motion: reduce) { a.vx-tag { transition: none; } }
```

This is a defensible position rather than a shortcut, and it is worth knowing why, because
the reasoning also marks the one place it stops applying.

**What the standards actually require.** The success criterion that maps to this media query
is WCAG **2.3.3 Animation from Interactions**, which is **Level AAA** and carries an explicit
exception for animation that is *essential to the information being conveyed*. A demo whose
subject is the animation is the textbook case for that exception. The Level A criteria are
the ones that bind in practice, and the set already satisfies them: **2.2.2 Pause, Stop,
Hide** applies to motion that starts **automatically** and runs past five seconds — every
animation in the set is click-started, including the 5400ms `state` ratchet — and **2.3.1
Three Flashes** is not in play at all.

**Why the risk is genuinely low here.** What provokes vestibular symptoms is large-area
movement, parallax, zoom, motion in the periphery, and motion the reader did not ask for.
These examples are small (a ~493px square inside a text column), geometric, contained in an
iframe, and initiated by a click. That is the low-risk end of the spectrum.

**The one exposed case, and the rule that follows.** Scroll-driven motion is the exception:
the reader has not opted in, scrolling is the only way to read the page, and a sticky hero is
large and pinned. So:

- A **click-triggered** example: no reduced-motion path. It runs unchanged.
- Anything that **loops indefinitely without an activation**: must not autoplay under
  reduce-motion — start it paused with a visible affordance. Nothing in the set autoplays
  today, so this is a rule for new examples rather than a change to existing ones.
- A **scroll-driven** example embedded as a **sticky** hero: the honest mitigation is in the
  *chapter*, not the example — under reduce-motion, drop the `position: sticky` pinning and
  let the demo sit in normal flow. The example itself is untouched, so the animation is not
  broken; only the chapter stops pinning a moving scene in front of a reader who is trying
  to scroll past it. This applies to `chapters/viewprogress.html` today and is **not yet
  implemented**.

Test it with CDP rather than by changing your OS settings:
`Emulation.setEmulatedMedia({ features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })`.
