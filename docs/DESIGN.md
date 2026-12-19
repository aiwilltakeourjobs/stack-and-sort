# Can You Sort It? (working title Stack & Sort): design

A calm sorting puzzle for CrazyGames. Tidy messy shelves by stacking matching items. There is no timer. Each level has a move limit, and the stars depend on how few moves you use. **Three.js 3D** (0.187, from the template's Three starter) with an HTML/CSS overlay, and `src/cg.js` (CrazyGames SDK v3).

> v2 (Dec 2026): rebuilt in 3D on the user's request ("don't make them like the 2 we already made"). The puzzle rules, solver, generator, levels and save schema are unchanged; the look, the engine and the UI are new. See §0.

## 0. Art direction: "Clay Atelier"

One direction, chosen so it shares nothing with our first two games (no Phaser, no Fredoka or rounded-bubble fonts, no cream cards, no Kenney panels).

- **Pieces:** chunky matte clay slabs (rounded boxes) with a raised emblem pressed into the front. Each kind has its own emblem *and* colour (heart, leaf, star, moon, flower, diamond, drop, sun), so colour vision isn't needed. The first kinds are the most different (terracotta, sage, mustard, dusty blue), because the early levels use them.
- **Set:** a pale birch shelf unit in a quiet room with a panelled wall, seen through a 28° lens with a slight **12° downward tilt**, so you see the tops of the stacks.
- **Light:** a soft warm key light from the upper left with tight contact shadows, a sky/ground fill and a cool rim. Neutral tone mapping, no post-processing.
- **Motion:** picking a stack lifts its top run with a little overshoot. A move arcs up and over, swinging slightly towards the camera, then lands with a squash-and-settle. Finished stacks get a ribbon that grows up the stack, padlocks pop their shackle and drop away, opened wraps swell, and a win sends a hop wave across the shelf.
- **Palette:** an oatmeal/sand room (#EFE6D8) with ink (#2B2A33) for outlines and text, plus muted terracotta, sage, mustard, dusty blue, plum, peach and teal pieces.
- **UI:** flat rectangular "paper tag" panels and buttons (#FFFBF3) with 2 px ink outlines, 4 px corners and a hard 3–4 px offset ink shadow that the button presses into. Line icons drawn for the game. The font is **Space Grotesk** (Google Fonts, SIL OFL), bundled locally.
- **Phones:** everything is low-poly and made in code (no models or textures to download). Pieces and emblems are `InstancedMesh`es and the shelf unit is merged into 3 meshes, so a full level is about 20 draw calls and 45k triangles. It renders only when something moves. DPR is capped (1.25 on low-end, 2 otherwise) with one 512–1024 px shadow map, and an automatic fallback drops to DPR 1 with no shadows if animated frames average under 40 fps.

## 1. What's out there, and how we differ

The CrazyGames "Sorting" tag holds about 59 games (checked 2026-12-12). The big ones:

| Game | Mechanic | Rating / votes |
|---|---|---|
| Fill The Fridge | place goods on fridge shelves | 8.9 / 123k |
| Nuts Puzzle: Sort By Color | nut-and-bolt sort; hard mode hides colours | 8.3 / 55k |
| Hexa Sort, Hexa Stack | hex stacks that merge | 8.4 / 41k, 8.3 / 13k |
| Goods Triple Match 3D | triple-match goods, timed | 8.2 / 13k |
| Find Sort Match | tidy cabinets, "relaxing" | 8.7 / 12k |
| Bird Sort, Water Sort, Card Shuffle Sort | ball-sort family; Card Shuffle has dailies | 8.4–9.0 / 3–4k |
| Sort n Hold, Messy Mart, Bao Pile | timed shelf weights / walk-around shop / buns with cosmetic unlocks | 8.1–9.1 / <3k |

**What they do well:** undo, reset and helper items that remove frustration. Hidden-colour reveals. Daily challenges. Cosmetic collections. Pitching the game as relaxing.

**What players complain about** (in reviews of similar mobile "goods sort" apps): timers are the real difficulty, there are too many ads, and hidden items make levels unwinnable.

**How Can You Sort It? is different:**
1. **No timer. A visible move budget, and stars for efficiency.** Every level is proven solvable by an optimal solver, so the move limit is honest (always at least 3 moves of slack, often more) and 3★ means "close to the true fewest moves". None of the shelf games above does this.
2. **Items you can tell apart without colour.** Every kind has its own colour *and* its own emblem (heart, star, leaf, moon...), so the game works for colour-blind players. Ball, water and nut sorts rely on colour alone.
3. **A new shelf mechanic every 10 levels:** labels, mystery wraps, padlocks, conveyor, cubbies. The others mostly add colours and tubes.
4. **Fair mystery items.** A wrapped item is never hidden under an item of its own kind, so what you pick up is always exactly what you see. Wrapped levels get extra move slack, because you can't plan perfectly blind.
5. **A tactile 3D look:** clay pieces you lift and drop onto a birch shelf, in soft light with real shadows. Finished stacks get tied with a ribbon. Shelf themes unlock with stars.

**Title check:** no CrazyGames page exists at stack-and-sort, stack-sort or stack-n-sort. **Stack & Shop** (Nov 2026) is a near-collision, and "Stack & Sort" / "Stack N Sort" are used on app stores and Steam. It is legal but generic. See open question Q1.

## 2. Core loop

1. **Tap** (or **click**) a spot to pick up its top run, meaning every matching item on top.
2. Tap another spot to put them down. That spot must be empty or have the same kind on top. As many items as fit go across; the rest stay.
3. Tapping the same spot again puts the items back. A wrong target gives a small shake, and the move is not counted.
4. When a spot holds K items of one kind (usually 4), it is **complete**: a ribbon with a small padlock ties it and it's locked in place (a one-line lesson says so the first time). A labelled kind only completes on its own label.
5. When everything is in complete stacks, the level is won. A win banner (which never covers the board) gives 1–3 stars. Then you go to the next level.
6. **Helpers:**
   - **Undo:** 5 per attempt, reset by Restart, with no other refunds (so the count never jumps around). An undo gives the move back for the move limit, but every move played still counts for stars (round 4: the owner wanted the stars a little tougher; a first undo says so once a session). A rewarded ad gives +3 undos. Undoing a move that opened a wrap caps that attempt at 2★ (you've peeked); a restart of a wrapped level shuffles its kinds, so every attempt is a fresh look.
   - **Restart:** always free.
   - **Hint:** the solver's next best move, shown by glowing the source bay gold and the target green with an arc between them. Free on levels 1–5 and once on the daily. After that a rewarded ad buys a 3-move walk-through: each move is shown after you make the last one. A free hint caps that attempt at 2★ (the third star greys out); a hint you watch an ad for never costs a star (tester round 3). The solver looks for the way on **before** any ad is offered; if a paid hint somehow has nothing to show, it is kept as a free one.
7. **Stuck (checked for free after every move):** as soon as the board can no longer be finished, an amber bar slides into the dock: "Stuck · Undo N / Restart". Undo N goes straight back to the last position that can still be finished and costs no undos. Dead positions have tiny search spaces (a few hundred states at most), so the check takes a few ms.
8. **Out of moves** (still winnable): Undo, Restart, or "Watch ad: +N moves", where N is at least 5 and always enough to finish from there (once per attempt).

Drag-and-drop works too: press on a spot, release over another. Keyboard: 1–9 and 0 pick spots, U undo, R restart, H hint, P pause (never Esc: on CrazyGames it leaves fullscreen).

## 3. Mechanics and progression

60 main levels in 7 chapters, then endless **bonus levels** (61+), dealt from a seed with every mechanic mixed. *(Round 1 testers: the curve was flat for ~20 levels and new mechanics came too late, so chapters were shortened and budgets tightened.)*

| Ch | Levels | Name | New mechanic |
|---|---|---|---|
| 1 | 1–6 | Tidy Up | Plain shelves. L1 is hand-made (2 kinds, 3 moves), L2–3 use stacks of 3, then 4. The climb starts at once: L4–6 have one free shelf |
| 2 | 7–14 | Labels | A **labelled shelf** only takes its own kind. Labels sit on shelves that start **full of other pieces**, which must be cleared first, or replace a free shelf: a label never adds room |
| 3 | 15–22 | Mystery Wraps | **Wrapped pieces** show what they are when they reach the top. Some levels wrap the lower half, later levels wrap everything but the top |
| 4 | 23–30 | Padlocks | A **padlocked shelf** opens when you finish a stack of the kind on its lock. You choose which stack to finish first |
| 5 | 31–38 | Conveyor | A **belt** of new pieces. You can take the front one off, but nothing goes back on |
| 6 | 39–46 | Cubbies | **Cubbies**, small slots trimmed in yellow, park 1–2 pieces. They never count as a stack |
| 7 | 47–60 | Workshop | Everything mixed, up to 8 kinds |
| — | 61+ | Bonus | Two mechanics mixed, 5–7 kinds |

The first twist arrives at level 7, then a new mechanic every 8 levels (tests check both). Each chapter opens with a one-line intro card, and its first level is the easiest of the chapter.

**Teaching by doing:** the L1 hand and tips teach "same kind or an empty spot"; L2 says "a run of the same kind moves together, as one move"; the first two times a run only partly fits, a tip says so.

**Daily puzzle:** one mixed puzzle per calendar day (the player's own date), the same for everyone on that date. It has a streak counter and its own stars, and unlocks after level 5. If it uses a mechanic the player hasn't met yet, its intro card comes first ("New in today's puzzle"). The finish screen offers Copy result, Home and the next level.

**Star rating** (whole numbers):
- 3★: at most `fewest + 8%` moves (+20% on wrapped levels, where you can't see everything)
- 2★: halfway between the 3★ par and the limit
- 1★: within the move limit, `fewest + max(3, ⌈fewest × slack⌉)`. The slack is 100% / 70% / 55% on L1–3, then +40% at each chapter's start, down to +18% at its end (+15% when wrapped). Tested: from L4 the limit is at most +45% over the fewest (+60% when wrapped)

**Shelf themes (cosmetic, unlocked by total stars):** Clay (0★), Glaze (glossy ceramic, 25★), Toy Wood (60★), Felt (100★), Stone (140★), Night Kiln (dark room with glowing emblems, 170★ of 180). Each theme has its own piece material: matte clay, glossy glaze, wood grain, soft felt (with a bump), speckled stone. The materials are small greyscale textures drawn in code, so there are no files. Each theme also has its own shelf wood, wall and floor. The themes screen shows a real rendered preview of each, locked or not. The emblems stay the same, so every theme can be told apart without colour.

## 4. Level generator and solver (provably solvable)

Everything lives in `src/logic/`, with no Three.js, DOM or SDK imports, and is tested in Node (`npm test`).

- `rules.js`: spots, moves, completion, padlocks, belt, cubbies, mystery reveals.
- `solver.js`: **A\*** over canonical states, where interchangeable spots are sorted so mirrored positions count once. The heuristic is admissible: Σ(runs − 1) on shelves, plus all runs on cubbies and the belt, plus (spots whose bottom run is kind t) − 1 for each kind. One move changes it by at most 1, so A\* returns a **proven optimal** solution. A test checks it against uniform-cost search on 120 random deals. Typical levels are solved in under 5 ms with fewer than 200 expansions.
- `generator.js`:
  1. Deal from a seed (shuffle K of each kind, then fill shelves, belt and specials).
  2. Redeal if a stack is already complete.
  3. Solve.
  4. Measure the **stuck score**: playouts of a careful player (completes stacks first, then stacks onto a match, an empty spot last; never undoes their last move) who, like the game's stuck bar, learns at once when a move made the board unwinnable, takes it back and tries something else. The score is the average number of dead ends per clear (+3 for wandering off). It matches where round-2 testers hit walls (old L6, L7, L13, L20, L26–30 scored 4–8).
  5. Out of 120 candidate seeds with the fewest moves in the level's range, keep the one whose stuck score is nearest the level's target (re-measured with 80 playouts).
- `tools/gen-levels.mjs` (`npm run levels`) writes the 60 levels to `src/logic/levels-data.js`, with the fewest moves, the limits and the stuck score, plus a readable table in `docs/LEVELS.md`. The levels are stored, not regenerated, so a code change can't silently alter them.
- The daily puzzle and the bonus levels are dealt at runtime by the same generator (`quickSolve`: optimal A\*, falling back to weighted A\* if a budget runs out). That takes ~35 ms, and tests run 400 days and bonus levels 61–120.
- Hints use the same solver from the player's current position. A dead position never gets a hint (or an ad): it gets the stuck bar.

## 5. First 60 seconds

| Time | What happens |
|---|---|
| 0 s | A new player lands **in level 1**, no menu (one click to play). The board is three shelves: two mixed stacks and an empty one. A pulsing hand says "Tap a stack to pick up its top item" ("Click" on desktop) |
| ~5 s | First move. The book lifts with a soft clack. Then: "Now tap where it goes" |
| ~12 s | 3 moves later, two ribbons tie off. "Tidy!" banner with ★★★, a confetti burst, and the Next button |
| ~15–35 s | L2: 3 kinds, 7 moves. You learn that stacks need a free spot as a buffer. 3★ is shown as a goal |
| ~35–60 s | L3: stacks of 4 and two free spots. The first "oh, I should plan" moment. Banner: "Bakery theme at 25★" teases the meta |
| 1–3 min | L4–L5 are the first real challenge (L5 sits at the 85th percentile of its candidates), with the move budget visible all the time |

## 6. Difficulty curve

Generated numbers are in `docs/LEVELS.md`. Tester round 2 found walls (L6, L7, L13, L14, L20, L26–30) and giveaways (L15–17, L23), so the curve is now set by a target stuck score per level (plan.js): each chapter opens gently with its new mechanic (about 0.4–0.6 dead ends per clear) and ends a notch harder than the last (1.2 for Tidy Up, rising to 2.6 at L60). Chapters 1–4 stay at 18 moves or fewer (most about 15: a one-coffee game); the brutal random deals are left to the optional bonus levels after 60. Labels now matter as goals (their kind must finish on them), and padlock levels get two free shelves. Tests check that every level is within 0.45 of its target, that nothing in L1–30 is above 2.0 or 18 moves, and that no level is more than 0.8 harder than the one before it in its chapter.

Tester round 3 found it too easy (3★ on 24 of 25 levels, even while wasting moves; padlocks never mattered before L29), so from L12 the targets climb faster (chapter ends at 2.0, 2.0, 2.2, 2.3, 2.3, then up to 2.9 at L60), and every padlock level has one free shelf and is **kept only if it can't be finished without its locked shelf** (`locksNeeded` in generator.js: an exhaustive search with that shelf removed must fail; with two padlocks, at least one must be needed). Levels that also have a cubby are the exception: the cubby's spare slot always gives the room back. The finished-colour order is the puzzle, as on the testers' favourite, old L29.

Stars: 3★ is the fewest moves (+1 in chapter 1 while you learn). Wrapped levels allow a fair blind solve: +1 when some pieces are wrapped, +2 when everything below the top is. Stars count every move played, undone ones too (the move limit doesn't). Labels are shown before the first move: on every level with labels the labelled bays pulse green for a few seconds, and through the Labels chapter a line names the rule ("Each kind finishes only on its own label"), so nobody learns it by finishing a stack on a plain shelf (checklist audit 2026-12-20). Tips and toasts are one short line: the box sizes to its text and to the board's area (it used to be capped at half the screen), and `tools/qa/text-fit.mjs` checks every message at the four QA sizes. 2★ is about 40% of the way from there to the move limit, which itself stays generous. `npm run stars` (tools/star-sim.mjs) plays simulated careful / average / casual players: with undos refunded they got 3★ 86% / 72% / 40% of the time; counting undos and the narrower 2★ band, 69% / 58% / 30% (2★ or better 92% / 84% / 61%).

## 6c. Look (tester round 3)

- Clay, the default, now has contrast: a dusty-blue wall, a warm wood floor, darker bay interiors, and more saturated, softly shiny pieces, so stacks pop even as a thumbnail.
- Emblems are 1.4× bigger (they were about 10 px on a phone).
- Each finished stack bounces as its ribbon ties, with a ring of gold sparkles from the bow and a few up the stack.
- The first theme, Glaze, unlocks at 10★ (was 25) and has a glazed-tile wall, clear-coat pieces and a lacquered shelf.

## 6a. Visible rules (tester round 2)

Taught with pictures, not paragraphs:
- **Capacity:** every bay shows a recessed slot on its back panel for each place, so the free room is visible at a glance.
- **Labels:** the label hangs inside its own bay (never on a plank between two rows), the bay is tinted in its kind, each slot shows a ghost of the emblem that must finish there, and the plank's front edge is coloured. A full run of a labelled kind elsewhere gets no ribbon and the label bay nudges.
- **Locked stacks:** the padlock on every ribbon, plus one line the first time a stack is finished (and whenever a finished stack is tapped).
- **Chapter intro cards** draw the level's own emblems (label, padlock key) instead of naming them.
- **Star cap:** when a hint or a peek caps the attempt, the third star in the top bar greys and tilts.

## 6b. Feel (tester round 1)

- **Input:** taps made while a move animates are queued (up to a pick and a drop) and played right after, so nothing is lost.
- **Finished stack:** the stack hugs in, a gold ribbon (with a small brass padlock) runs up its side, and a bow pops on top with a burst of gold sparks.
- **Win:** every piece hops in a wave, then a centred results card appears over the finished shelf (play is over). It shows stars that pop in one by one, the title tied to the stars (3★ at the fewest: Spotless!, 3★: Perfect!, 2★: Neat!, 1★: Sorted!), a chapter progress bar, confetti, and Menu / Replay / Next.
- **Chapter end (first clear of a chapter's last level):** the level's own results card first; its Next opens a full-screen gold moment with the chapter's stars and what comes next (confetti falls at the sides, clear of the text).
- **Phones and tablets upright:** the results card sits low and the camera frames the finished shelf above it, ribbons in view. Its buttons are Menu and Replay side by side with Next full width below, so nothing clips at 768×1024.
- **Desktop:** more than 5 bays always use two balanced rows (7 is 4 + 3, never one long skirting board), and no layout leaves a lone cell on a row.
- **Glaze theme:** a clear-coat finish with a soft studio reflection (three's procedural RoomEnvironment, no image files), and a lacquered shelf.
- **Helpers** don't grey out while a move animates; an Undo pressed then waits for the move to land.
- **Out of moves:** the banner stays in the dock. The camera glides to make room, and the board keeps its size. "Watch ad: +5 moves" plays the ad with no second confirm. Restart starts a clean attempt, without the +5.
- **Room:** a soft window light on the wall, and a potted plant beside the shelf whenever there is room for it.
- **Accessibility (Settings):** colour-blind colours (an Okabe-Ito palette), high contrast (dark bays, white glowing emblems, black outlines), and reduced motion (short tweens, no hops, no confetti, no pulsing; also on with the system setting).
- **Ad break:** under the SDK's ad, a calm card ("Short ad break. Your shelf is saved") instead of a blank page.

## 7. Screens and layout

- **Game** (HTML over the 3D canvas):
  - Top bar: Menu, a "Level 12 / Chapter 2: Labels" title, a moves tag ("7 moves left", plus the stars still in reach and "within 4 moves", counted like the stars, so an undo never gives these back; a star that goes out of reach drops with a little shake), and the labelled speaker button (crossed out when muted).
  - Dock: **labelled** Undo (count or AD), Restart, Hint (FREE or AD). It sits at the bottom, or in a right-hand column on short landscape screens (phones on their side).
  - The camera frames the shelf unit into the space left between the bars (it backs off until the unit fits, then a view offset centres it). Spots are laid out in the grid that gives the biggest pieces for that space's shape: one or two rows in landscape, up to four in portrait. The conveyor's queue is counted in the width.
  - Picking: each spot's cell is projected to a screen rectangle. Tap a stack, then tap where it goes, or drag from one to the other. Keys 1–9/0 pick spots; U undo, R restart, H hint, P pause. Legal targets glow on their plank.
- **Win and lose banners** replace the dock (the camera glides to make room), never over the shelves.
- **Menu:** the next level's shelf in 3D behind a paper card: Play/Continue level N, Daily, Levels, Themes, plus Settings and Sound in the corners. First-time players skip it and land in level 1.
- **Levels:** chapters with star counts, 10 tiles each, and bonus level access after 60.
- **Themes:** 6 cards with a swatch, locked ones showing the stars needed. Picking one re-themes the 3D room at once.
- **Responsive:** the canvas fills the viewport (safe areas respected) with no letterboxing. CSS scales the UI from the viewport. On resize or rotation the bars reflow and the camera re-frames; the level state is untouched. Buttons are ≥ 44 CSS px and text ≥ 12 CSS px.

## 8. CrazyGames SDK

| Hook | Where |
|---|---|
| loadingStart/Stop | around the audio and font loads in `boot()` |
| gameplayStart | while a level is in play with no sheet open and no ad running (`syncGameplay()` in main.js): level start, after an intro card or pause sheet closes, after +5 moves, after an undo out of a lose banner |
| gameplayStop | win, lose and stuck banners, pause, menu, levels, themes |
| midgame ad | on **Next** after a win, from level 7: every 5 wins (or after 3+ wins once 8 minutes have passed), never within 4 minutes of the last ad of any kind (or of page load), and never right after a level that took under a minute. Never after a loss or on Retry. Plus the 3-min cooldown in cg.js |
| rewarded ad | +5 moves (out of moves, once per attempt), +3 undos, a 3-move hint (from level 6) |
| happytime | finishing a chapter, and a daily 3★ |
| reportProgress | % of the 60 main levels with ≥ 1★ |
| setContext | `{ level }` |
| data | one key, `stack-and-sort.save` (schema v1 below), through `cg.save/cg.load` |
| muteAudio | via `cg.onMuteChange`. The site mute always wins |

Save v1: `{ v: 1, stars: "3321…" (one char per level), next, bonus, daily: { last, streak, best, stars: {date: n} }, theme, settings: { sfx, music }, run: { id, moves, history } }`. `run` keeps the level in progress, so a reload or a returning player resumes mid-level.

## 9. Assets (sources and licences)

Everything is CC0 or OFL. Only the files we use ship, and each is logged in `CREDITS.md`.

- **3D: pieces, emblems, shelf unit, ribbons, padlocks, belt, cubbies, wraps, room:** all built in code from Three.js geometry (rounded boxes, extruded emblem shapes, boxes). No models or textures. Nothing is third-party.
- **UI:** HTML/CSS, with line icons, stars and the tutorial hand drawn as inline SVG for this game. No sprite panels.
- **Sound:** Kenney **Casino Audio** (chip-lay: the stacking clack), **Interface Sounds** (select, error, confirmation), **Music Jingles** (win). CC0.
- **Music:** "Calm Track" by pmiller (OpenGameArt, CC0), picked by the owner in round 4 to replace "Calm Loop" (its melody grated over long sessions). A slowly evolving 4-minute ambient piece, its ending crossfaded into its opening and looped between fixed points inside a padded file, so the seam is clean on every decoder. Quiet (about 3.5 LU under the old track, below the sound effects), with its own toggle. Fetched only once sound is on, in the background.
- **Font:** Space Grotesk (Google Fonts, SIL OFL 1.1), bundled locally with the licence shipped. Downloaded once, with the user's approval.

The sounds come from Kenney packs already downloaded (with approval) for our earlier games. The new downloads were the font and, in round 4, the music (both approved). No CraftPix assets are used.

## 10. Open questions (defaults in bold, already applied)

1. **Title.** **Decided: "Can You Sort It?"** (replacing the working title "Stack & Sort", which was generic and close to "Stack & Shop"). "Neat Shelves" is the cleanest alternative found (no game uses it anywhere); the user names it.
2. **Group moves or one item per move?** **Default: group** (the whole matching top run). There's less tedium, and moves mean decisions.
3. **Undo limit?** **Default: 5 free per attempt, +1 back per finished stack (max 9), +3 for a rewarded ad.** Unlimited free undo would make the move limit meaningless.
4. **Fail state:** **out of moves gives a banner with Undo / Restart / +5 moves (ad).** The game doesn't punish you; there are no lives or energy.
5. **Music:** **reuse the calm CC0 loop at low volume**, on by default and site mute respected. A distinct track can replace it later (needs a download).
6. **Orientation:** **both**, fully responsive like our other two games.
9. **3D or 2D?** **3D, Three.js** (user direction, Dec 2026). The puzzle stays a clean grid of shelves, so it reads like 2D but feels physical.
7. **Daily unlock:** **after level 5**, so the first session stays on the tutorial curve.
8. **Theme unlocks:** **by total stars** (no ads, no currency).
