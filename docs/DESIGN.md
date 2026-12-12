# Stack & Sort (working title): design

A calm sorting puzzle for CrazyGames. Tidy messy shelves by stacking matching items. There is no timer. Each level has a move limit, and the stars depend on how few moves you use. Phaser 4 + `src/cg.js` (CrazyGames SDK v3).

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

**How Stack & Sort is different:**
1. **No timer. A visible move budget, and stars for efficiency.** Every level is proven solvable by an optimal solver, so the move limit is honest (always at least 3 moves of slack, often more) and 3★ means "close to the true fewest moves". None of the shelf games above does this.
2. **Items you can tell apart without colour.** Every kind has its own colour *and* its own emblem (heart, star, leaf, moon...), so the game works for colour-blind players. Ball, water and nut sorts rely on colour alone.
3. **A new shelf mechanic every 10 levels:** labels, mystery wraps, padlocks, conveyor, cubbies. The others mostly add colours and tubes.
4. **Fair mystery items.** A wrapped item is never hidden under an item of its own kind, so what you pick up is always exactly what you see. Wrapped levels get extra move slack, because you can't plan perfectly blind.
5. **A cosy look:** a wooden bookcase in a warm room, books lying flat that stack with a soft clack, and finished stacks tied with a ribbon. Shelf themes unlock with stars.

**Title check:** no CrazyGames page exists at stack-and-sort, stack-sort or stack-n-sort. **Stack & Shop** (Nov 2026) is a near-collision, and "Stack & Sort" / "Stack N Sort" are used on app stores and Steam. It is legal but generic. See open question Q1.

## 2. Core loop

1. **Tap** (or **click**) a spot to pick up its top run, meaning every matching item on top.
2. Tap another spot to put them down. That spot must be empty or have the same kind on top. As many items as fit go across; the rest stay.
3. Tapping the same spot again puts the items back. A wrong target gives a small shake, and the move is not counted.
4. When a spot holds K items of one kind (usually 4), it is **complete**: a ribbon ties it and it's frozen.
5. When everything is in complete stacks, the level is won. A win banner (which never covers the board) gives 1–3 stars. Then you go to the next level.
6. **Helpers:**
   - **Undo:** 3 per level, and an undo gives the move back. A rewarded ad gives +3 undos.
   - **Restart:** always free.
   - **Hint:** the solver's next best move from where you are. Free on levels 1–5 and the daily puzzle (once), then by rewarded ad.
7. **Out of moves** or **stuck** (no legal move): a banner offers Undo, Restart, or +5 moves for a rewarded ad (once per level attempt).

Drag-and-drop works too: press on a spot, release over another. Keyboard: 1–9 and 0 pick spots, U undo, R restart, H hint, Esc pause.

## 3. Mechanics and progression

60 main levels in 6 chapters, then endless **bonus levels** (61+), dealt from a seed with every mechanic mixed.

| Ch | Levels | Name | New mechanic |
|---|---|---|---|
| 1 | 1–10 | Tidy Up | Plain shelves. L1 is hand-made (2 kinds, 3 moves). From L2 the stack size is 3, then 4 |
| 2 | 11–20 | Labels | A **labelled shelf** only takes the kind on its label. It is not a free parking spot |
| 3 | 21–30 | Mystery Wraps | **Wrapped items** show what they are when they reach the top. Some levels wrap the lower half, later levels wrap everything but the top |
| 4 | 31–40 | Padlocks | A **padlocked shelf** opens when you finish a stack of the kind on its lock. You choose which stack to finish first |
| 5 | 41–50 | Conveyor | A **belt** of new items. You can take the front item off, but nothing goes back on |
| 6 | 51–60 | Cubbies | **Cubbies** park 1–2 items. They never count as a stack |
| — | 61+ | Bonus | Two mechanics mixed, 5–7 kinds |

Each chapter opens with a one-line intro card when its first level starts ("A padlocked shelf opens when…"), and its first level is the easiest of the chapter.

**Daily puzzle:** one mixed puzzle per UTC day, the same for everyone (seeded by the date). It has a streak counter and its own stars. It unlocks after level 5, so the first minute is about learning.

**Star rating** (whole numbers, shown before you start as "★★★ in ≤ 12 · limit 20"):
- 3★: at most `fewest + 8%` moves (+20% on wrapped levels, where you can't see everything)
- 2★: halfway between the 3★ par and the limit
- 1★: within the move limit, which is `fewest + max(3, ⌈fewest × slack⌉)`. The slack is 100% on L1–3, then falls from 65% to 38% through each chapter (+25% when wrapped)

**Shelf themes (cosmetic, unlocked by total stars):** Bookshop (0★, books), Bakery (macarons, 25★), Toy Box (wooden blocks, 60★), Tea House (cups and bowls, 100★), Laundry (folded towels, 140★), Gem Vault (crystal slabs, 170★ of 180). Each theme changes the items, the shelf wood and the wall colour. The emblems stay the same, so every theme can be told apart without colour.

## 4. Level generator and solver (provably solvable)

Everything lives in `src/logic/`, with no Phaser or SDK imports, and is tested in Node (`npm test`).

- `rules.js`: spots, moves, completion, padlocks, belt, cubbies, mystery reveals.
- `solver.js`: **A\*** over canonical states, where interchangeable spots are sorted so mirrored positions count once. The heuristic is admissible: Σ(runs − 1) on shelves, plus all runs on cubbies and the belt, plus (spots whose bottom run is kind t) − 1 for each kind. One move changes it by at most 1, so A\* returns a **proven optimal** solution. A test checks it against uniform-cost search on 120 random deals. Typical levels are solved in under 5 ms with fewer than 200 expansions.
- `generator.js`:
  1. Deal from a seed (shuffle K of each kind, then fill shelves, belt and specials).
  2. Redeal if a stack is already complete.
  3. Solve.
  4. Measure the **trap rate**: the share of 60 random "casual player" playouts (they prefer matching moves and never undo their last move) that get stuck or run out of moves.
  5. Out of 40 candidate seeds, pick the one at the level's difficulty percentile.
- `tools/gen-levels.mjs` (`npm run levels`) writes the 60 levels to `src/logic/levels-data.js`, with the fewest moves, the limits and the trap rate, plus a readable table in `docs/LEVELS.md`. The levels are stored, not regenerated, so a code change can't silently alter them.
- The daily puzzle and the bonus levels are dealt at runtime by the same generator (`quickSolve`: optimal A\*, falling back to weighted A\* if a budget runs out). That takes ~35 ms, and tests run 400 days and bonus levels 61–120.
- Hints use the same solver from the player's current position. If that position can't be solved, the hint says so and points to Undo.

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

Generated numbers are in `docs/LEVELS.md`. The fewest moves rise from 3 (L1) to about 20–24 at the end of each chapter. Within a chapter the percentile is a sawtooth: easy at x1, hard at x5, then dip, then hardest at x10. The move-limit slack tightens through each chapter and resets at the next mechanic. Levels 1–3 have trap rates ≤ 30%, and at least one level in 4–10 traps most casual playthroughs. Both are checked by tests.

## 7. Screens and layout

- **Game:**
  - Top bar: Menu, a "Level 12 · Labels" title, a moves pill ("Moves 7 / 20") with a 3★/2★ marker, and the speaker button (crossed out and red when muted).
  - Bottom bar: **labelled** Undo (count), Restart, Hint (FREE or AD badge).
  - The board fills the space in between. Spots are laid out in the grid with the most columns that gives the biggest items: 1–2 rows in landscape, up to 4 rows in portrait.
- **Win and lose banners** sit in the bottom-bar area (or the top in landscape when space is short), never over the shelves.
- **Menu** (returning players): Continue (level N), Levels, Daily, Themes, Settings.
- **Levels:** chapters with star counts, 10 tiles each, and bonus level access after 60.
- **Themes:** 6 cards, locked ones showing "★ needed".
- **Responsive:** the canvas takes the viewport's shape (short side 720 game px), with no letterboxing. `layout.js` comes from the TTT game. On rotation, scenes re-lay out on `relayout` without restarting, so the level state is kept. Buttons are ≥ 46 CSS px and text ≥ 14 CSS px.

## 8. CrazyGames SDK

| Hook | Where |
|---|---|
| loadingStart/Stop | Preload |
| gameplayStart | level start, after unpause, after a banner's "keep playing" (+5 moves) |
| gameplayStop | win, lose and stuck banners, pause, menu, levels, themes |
| midgame ad | on **Next** after a win, from level 4. Never after a loss or on Retry. 3-min cooldown in cg.js |
| rewarded ad | +5 moves (out of moves, once per attempt), +3 undos, hint (from level 6) |
| happytime | finishing a chapter, and a daily 3★ |
| reportProgress | % of the 60 main levels with ≥ 1★ |
| setContext | `{ level }` |
| data | one key, `stack-and-sort.save` (schema v1 below), through `cg.save/cg.load` |
| muteAudio | via `cg.onMuteChange`. The site mute always wins |

Save v1: `{ v: 1, stars: "3321…" (one char per level), next, bonus, daily: { last, streak, best, stars: {date: n} }, theme, settings: { sfx, music }, run: { id, moves, history } }`. `run` keeps the level in progress, so a reload or a returning player resumes mid-level.

## 9. Assets (sources and licences)

Everything is CC0 or OFL. Only the files we use ship, and each is logged in `CREDITS.md`.

- **Items, shelves, ribbons, padlocks, belt, cubbies, wraps, room:** drawn in code at start-up (Phaser Graphics → textures), one texture set per theme. Emblems are code-drawn vector shapes. Nothing is third-party.
- **UI:** Kenney **UI Pack** (buttons, stars), Kenney **Game Icons** (pause, home, undo/return, question, audio on/off, lock, next, grid). CC0.
- **FX:** Kenney **Particle Pack** (sparkle, circle). CC0.
- **Sound:** Kenney **Casino Audio** (chip-lay: the stacking clack), **Interface Sounds** (select, error, confirmation), **Music Jingles** (win). CC0.
- **Music:** "Calm Loop" by wipics (OpenGameArt, CC0), at a low volume, with its own toggle.
- **Font:** Fredoka (Google Fonts, SIL OFL 1.1), bundled locally with the licence shipped.

All the Kenney packs were already downloaded (with approval) for our earlier games. Fredoka and the music already ship in `ttt-till-ai-loses`. **No new downloads are needed.** No CraftPix assets are used.

## 10. Open questions (defaults in bold, already applied)

1. **Title.** "Stack & Sort" is free on CrazyGames but generic, and close to "Stack & Shop". **Default: keep the working title.** "Neat Shelves" is the cleanest alternative found (no game uses it anywhere); the user names it.
2. **Group moves or one item per move?** **Default: group** (the whole matching top run). There's less tedium, and moves mean decisions.
3. **Undo limit?** **Default: 3 free per level, +3 for a rewarded ad.** Unlimited free undo would make the move limit meaningless.
4. **Fail state:** **out of moves gives a banner with Undo / Restart / +5 moves (ad).** The game doesn't punish you; there are no lives or energy.
5. **Music:** **reuse the calm CC0 loop at low volume**, on by default and site mute respected. A distinct track can replace it later (needs a download).
6. **Orientation:** **both**, fully responsive like our other two games.
7. **Daily unlock:** **after level 5**, so the first session stays on the tutorial curve.
8. **Theme unlocks:** **by total stars** (no ads, no currency).
