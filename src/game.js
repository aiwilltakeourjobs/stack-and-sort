// game.js: one level (or the daily) in play. Puzzle state lives here; board.js only draws it.
//
// gameplayStart/Stop: main.js syncs it from game.playing (on the game screen, no modal, not
// over, no ad). Saves: the run (moves so far) after every move, so a reload resumes the level.
import cg from '@cg';
import { FREE_UNDOS, MAX_UNDOS, AD_UNDOS, AD_MOVES, FREE_HINT_UNTIL, HINT_MOVES, FIRST_AD_LEVEL, AD_EVERY_WINS, AD_MIN_GAP_MS } from './config.js';
import { applyMove, canTake, cloneStacks, completedTypes, isCompleteStack, isSolved, isStuck, moveCount, revealTops, topRun } from './logic/rules.js';
import { quickSolve } from './logic/solver.js';
import { starsFor } from './logic/generator.js';
import { getLevel, getDaily, MAIN_LEVELS, mechanicsOf } from './logic/levels.js';
import { chapterOf, CHAPTERS } from './logic/plan.js';
import { getSave, persist } from './save.js';
import { setStars, recordDaily, levelsDone, starsOf, totalStars, nextLevel } from './save-schema.js';
import { KINDS, THEMES } from './three/kit.js';
import { sfx } from './audio.js';
import { icon, stars as starsHtml, HAND } from './icons.js';

const $ = (id) => document.getElementById(id);
const kindName = (k) => KINDS[k].name;

export class Game {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.handTimer = 0;
    $('hand').innerHTML = HAND;
    $('b-undo').onclick = () => this.undo();
    $('b-restart').onclick = () => this.restart();
    $('b-hint').onclick = () => this.hint();
  }

  // ---------------------------------------------------------------- start / leave
  start({ mode = 'level', level = 1, date = null } = {}) {
    this.mode = mode;
    this.levelN = level;
    this.dateKey = date;
    this.lv = mode === 'daily' ? getDaily(date) : getLevel(level);
    this.runId = mode === 'daily' ? `D${date}` : `L${level}`;
    this.active = true;
    this.leaving = false;
    this.nav = (this.nav || 0) + 1; // stale async work (ads, Next) checks this before acting
    this.clearHint();
    this.resetState();
    const save = getSave();
    if (save.run && save.run.id === this.runId) this.replay(save.run);
    this.persistRun();
    const ch = chapterOf(level);
    let intros = [];
    if (mode === 'level' && level <= MAIN_LEVELS && level === ch.from && ch.mechanic && save.seenIntro < ch.id) intros = [ch];
    if (mode === 'daily') {
      // the daily is the same for everyone: introduce any mechanic this player hasn't met yet
      const reached = Math.max(save.seenIntro, chapterOf(Math.min(nextLevel(save), MAIN_LEVELS)).id);
      const mech = mechanicsOf(this.lv);
      intros = CHAPTERS.filter((c) => mech.has(c.mechanic) && c.id > reached && !(save.seenDaily || []).includes(c.id));
    }
    const intro = intros.length > 0 && !this.history.length;
    if (intro) {
      if (mode === 'level') save.seenIntro = ch.id;
      else save.seenDaily = [...new Set([...save.seenDaily, ...intros.map((c) => c.id)])];
      persist();
      this.app.modal('intro', { chapters: intros, daily: mode === 'daily', onClose: () => this.startPlay() }); // before show(): no gameplayStart blip
    }
    this.app.show('game');
    this.renderHud();
    this.app.layoutNow();
    this.app.board.build(this.lv, this.stacks, this.hidden, this.app.area());
    cg.setContext({ level: mode === 'daily' ? `daily-${date}` : level });
    if (!intro) this.startPlay();
  }

  startPlay() {
    this.app.syncGameplay();
    if (this.over) return;
    if (this.mode === 'level' && this.levelN === 3 && !this.history.length) {
      this.app.toast(`Fewer moves, more stars: 3 stars takes ${this.lv.par3} moves or fewer.`, 4200);
    }
    this.updateTutorial();
  }

  leave() {
    this.active = false;
    this.sel = null;
    this.queue = [];
    this.hideResults();
    this.clearHint();
    this.hideTip();
    this.app.board.showTargets([]);
  }

  /** Taking part in gameplay right now (cg.gameplayStart). */
  get playing() {
    return this.active && !this.over;
  }

  resetState() {
    this.stacks = cloneStacks(this.lv.stacks);
    this.hidden = this.lv.hidden ? this.lv.hidden.map((h) => h.slice()) : null;
    this.history = [];
    this.undos = FREE_UNDOS;
    this.extra = 0;
    this.hints = 0;
    this.hintPlan = 0; // moves left in a paid hint walk-through
    this.queue = []; // taps made while a move was animating
    this.adMovesUsed = false;
    this.sel = null;
    this.over = null;
    this.busy = false;
    this.earned = 0;
    this.chapterDone = false;
    this.unlockedTheme = null;
    this.doneTypes = completedTypes(this.lv, this.stacks);
  }

  replay(run) {
    for (const [i, j] of run.moves) {
      const n = applyMove(this.lv, this.stacks, i, j);
      if (!n) {
        this.resetState();
        return;
      }
      this.history.push({ i, j, n });
      this.hidden = revealTops(this.stacks, this.hidden);
    }
    this.undos = run.undos;
    this.extra = run.extra;
    this.hints = run.hints;
    this.adMovesUsed = !!run.ad;
    const hid = run.hid;
    if (this.hidden && hid && hid.length === this.stacks.length && hid.every((h, i) => h.length === this.stacks[i].length)) {
      this.hidden = this.hidden.map((h, i) => h.map((x, k) => x && !!hid[i][k])); // opened wraps stay open
    }
    this.doneTypes = completedTypes(this.lv, this.stacks);
    if (isSolved(this.lv, this.stacks)) this.resetState(); // finished but not recorded: play it again
    else if (isStuck(this.lv, this.stacks)) this.over = 'stuck';
    else if (this.left <= 0) this.over = 'moves';
  }

  persistRun() {
    const s = getSave();
    s.run = {
      id: this.runId,
      moves: this.history.map((h) => [h.i, h.j]),
      undos: this.undos,
      extra: this.extra,
      hints: this.hints,
      ad: this.adMovesUsed,
      hid: this.hidden ? this.hidden.map((h) => h.map((x) => (x ? 1 : 0))) : null,
    };
    persist();
  }

  get limit() {
    return this.lv.limit + this.extra;
  }
  get used() {
    return this.history.length;
  }
  get left() {
    return this.limit - this.used;
  }
  freeHint() {
    return this.mode === 'daily' ? this.hints === 0 : this.levelN <= FREE_HINT_UNTIL;
  }

  // ---------------------------------------------------------------- HUD
  renderHud() {
    $('t-title').textContent = this.mode === 'daily' ? 'Daily puzzle' : `Level ${this.levelN}`;
    $('t-sub').textContent =
      this.mode === 'daily'
        ? new Date(`${this.dateKey}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
        : this.levelN > MAIN_LEVELS
          ? 'Bonus level'
          : `Chapter ${chapterOf(this.levelN).id}: ${chapterOf(this.levelN).name}`;
    this.refreshHud();
    if (this.over) this.showBanner(false);
    else this.hideBanner();
  }

  refreshHud() {
    const lv = this.lv;
    const left = Math.max(0, this.left);
    $('m-left').textContent = String(left);
    $('moves').classList.toggle('low', left <= 3 && !this.over);
    const now = this.over === 'won' ? this.earned : this.used < lv.par3 ? 3 : this.used < lv.par2 ? 2 : this.used < this.limit ? 1 : 0;
    $('m-stars').innerHTML = starsHtml(now);
    const until = now === 3 ? lv.par3 : now === 2 ? lv.par2 : this.limit;
    $('m-goal').textContent = this.over === 'won' ? 'earned' : now ? `in ${until} or fewer` : 'no moves left';
    const pu = $('p-undo');
    pu.textContent = this.undos > 0 ? String(this.undos) : 'AD';
    pu.className = 'pill' + (this.undos > 0 ? '' : ' ad');
    const ph = $('p-hint');
    const free = this.freeHint();
    ph.textContent = free ? 'FREE' : 'AD';
    ph.className = 'pill ' + (free ? 'free' : 'ad');
    $('b-undo').disabled = !this.history.length || this.busy;
    $('b-restart').disabled = !this.history.length || this.busy;
    $('b-hint').disabled = this.busy;
    $('b-undo').setAttribute('aria-label', `Undo (${this.undos > 0 ? `${this.undos} left` : 'watch an ad'})`);
    $('b-hint').setAttribute('aria-label', `Hint (${free ? 'free' : 'watch an ad'})`);
  }

  // ---------------------------------------------------------------- input
  pointerDown(x, y) {
    if (!this.playing || this.app.adPending) return;
    const i = this.app.board.spotAt(x, y);
    if (this.busy) {
      // a move is still animating: remember the tap (up to a pick + a drop) and play it after
      if (i >= 0 && this.queue.length < 2) this.queue.push(i);
      this.down = { i, x, y, queued: true };
      return;
    }
    this.down = { i, x, y };
    if (i < 0) {
      if (this.sel !== null) this.select(null);
      return;
    }
    this.pressSpot(i);
  }

  pointerUp(x, y) {
    const d = this.down;
    this.down = null;
    if (!d || d.i < 0 || !this.playing) return;
    const i = this.app.board.spotAt(x, y);
    const dragged = Math.hypot(x - d.x, y - d.y) > 14;
    if (!dragged || i < 0 || i === d.i) return;
    if (d.queued || this.busy) {
      if (this.queue.length < 2) this.queue.push(i); // a drag during an animation: its drop too
      return;
    }
    if (this.sel === d.i) this.tryMove(this.sel, i);
  }

  onKey(e) {
    const k = e.key.toLowerCase();
    if (k === 'escape' || k === 'p') {
      if (!this.over) this.app.modal('pause');
      return;
    }
    const order = this.app.board.geo.spots.filter(Boolean).map((s) => s.i);
    const n = k === '0' ? 10 : parseInt(k, 10);
    const spot = n >= 1 && n <= order.length ? order[n - 1] : -1;
    if (this.busy) {
      if (spot >= 0 && !this.over && this.queue.length < 2) this.queue.push(spot);
      return;
    }
    if (k === 'u' || (k === 'z' && (e.ctrlKey || e.metaKey))) return this.undo();
    if (this.over) return;
    if (k === 'r') return this.restart();
    if (k === 'h') return this.hint();
    if (spot >= 0) this.pressSpot(spot);
  }

  pressSpot(i) {
    const spec = this.lv.specs[i];
    if (this.sel === null) {
      if (canTake(this.lv, this.stacks, i)) {
        this.select(i);
        sfx('aim', 0.4);
      } else if (spec.kind === 'lock' && !this.doneTypes.has(spec.key)) {
        this.app.board.nudge(i);
        sfx('error', 0.35);
        this.app.toast(`Locked: finish a stack of ${kindName(spec.key)}s to open it.`);
      } else if (this.stacks[i].length) {
        this.app.board.nudge(i);
        sfx('error', 0.35);
        if (isCompleteStack(spec, this.stacks[i], this.lv.K)) this.app.toast('That stack is finished. Nice!', 1400);
      }
      return;
    }
    if (i === this.sel) return this.select(null); // tap it again: put it back
    this.tryMove(this.sel, i);
  }

  select(i) {
    const b = this.app.board;
    if (this.sel !== null) b.lift(this.sel, false);
    this.sel = i;
    if (i !== null) {
      b.lift(i, true);
      b.showTargets(this.lv.specs.map((_, k) => k).filter((k) => k !== i && moveCount(this.lv, this.stacks, i, k)));
    } else b.showTargets([]);
    this.updateTutorial();
  }

  tryMove(i, j) {
    const n = moveCount(this.lv, this.stacks, i, j);
    if (!n) {
      const spec = this.lv.specs[j];
      const t = this.stacks[i][this.stacks[i].length - 1];
      let why = 'Only onto a matching item or an empty spot.';
      if (spec.kind === 'belt') why = 'Nothing goes back on the conveyor.';
      else if (spec.kind === 'lock' && !this.doneTypes.has(spec.key)) why = `Locked: finish a stack of ${kindName(spec.key)}s first.`;
      else if (spec.kind === 'tag' && spec.tag !== t) why = `That shelf is labelled for ${kindName(spec.tag)}s only.`;
      else if (this.stacks[j].length >= spec.cap) why = 'That spot is full.';
      else if (isCompleteStack(spec, this.stacks[j], this.lv.K)) why = 'That stack is finished.';
      this.app.board.nudge(j);
      sfx('error', 0.35);
      this.app.toast(why, 1800);
      this.select(null);
      return;
    }
    if (this.left <= 0) return;
    this.doMove(i, j, n);
  }

  async doMove(i, j, n) {
    this.busy = true;
    this.clearHint();
    this.hideTip();
    const b = this.app.board;
    b.showTargets([]);
    const run = topRun(this.stacks[i]);
    this.split = run > n ? { moved: n, left: run - n } : null;
    applyMove(this.lv, this.stacks, i, j);
    this.history.push({ i, j, n });
    this.sel = null;
    this.persistRun(); // saved before the animation: a reload mid-move keeps it
    this.refreshHud();
    await b.move(i, j, n);
    if (!this.active) return;
    sfx(`place${1 + (this.used % 3)}`, 0.7);
    if (this.split) this.teachSplit(this.split);
    const before = this.doneTypes;
    this.hidden = revealTops(this.stacks, this.hidden);
    this.doneTypes = completedTypes(this.lv, this.stacks);
    for (const k of b.syncHidden(this.hidden)) b.pop(k);
    this.busy = false;
    if (isCompleteStack(this.lv.specs[j], this.stacks[j], this.lv.K)) {
      sfx('tie', 0.7);
      b.tie(j);
      if (this.undos < MAX_UNDOS && !isSolved(this.lv, this.stacks)) {
        this.undos++; // every finished stack earns an undo back
        this.app.pulse('b-undo');
      }
    }
    const opened = this.lv.specs.map((_, k) => k).filter((k) => this.lv.specs[k].kind === 'lock' && this.doneTypes.has(this.lv.specs[k].key) && !before.has(this.lv.specs[k].key));
    if (opened.length) {
      sfx('twist', 0.5);
      this.app.toast(opened.length > 1 ? 'Padlocks opened!' : 'A padlock opened!', 1600);
      opened.forEach((k) => b.unlock(k));
    }
    this.refreshHud();
    if (isSolved(this.lv, this.stacks)) return this.win();
    if (isStuck(this.lv, this.stacks)) return this.lose('stuck'); // first: extra moves can't help a dead board
    if (this.left <= 0) return this.lose('moves');
    if (this.hintPlan > 0) this.showHint(true); // a paid hint walks on to the next move
    this.updateTutorial();
    this.flushQueue();
  }

  /** Play the taps made during the animation, in order. */
  flushQueue() {
    const q = this.queue.splice(0);
    for (const i of q) {
      if (this.busy || !this.playing) break;
      this.pressSpot(i);
    }
  }

  /** Teaching by doing: the first times a run only partly fits, say what happened. */
  teachSplit({ moved, left }) {
    const s = getSave();
    if ((s.taught || 0) >= 2) return;
    s.taught = (s.taught || 0) + 1;
    persist();
    this.app.toast(`Only ${moved} fit there, so the other ${left} stayed behind.`, 3200);
  }

  // ---------------------------------------------------------------- helpers
  undo() {
    if (this.busy || !this.history.length || this.over === 'won') return;
    if (this.undos <= 0) return this.offerAd('undo');
    const wasOver = this.over;
    const { i, j, n } = this.history.pop();
    for (let k = 0; k < n; k++) this.stacks[i].push(this.stacks[j].pop());
    this.undos--;
    this.afterRewind(wasOver);
  }

  restart() {
    if (this.busy || this.over === 'won' || !this.history.length) return;
    const wasOver = this.over;
    const { undos, hints } = this;
    this.resetState(); // a new attempt: the +5 moves don't carry over (and can be bought again)
    Object.assign(this, { undos: Math.max(undos, FREE_UNDOS), hints });
    this.afterRewind(wasOver, true);
  }

  afterRewind(wasOver, full = false) {
    if (!full) {
      // hidden flags: wraps never close again once opened, so only recompute what is on top
      this.hidden = revealTops(this.stacks, this.hidden);
    }
    this.doneTypes = completedTypes(this.lv, this.stacks);
    this.over = null;
    this.sel = null;
    this.clearHint();
    sfx('slide', 0.5);
    this.persistRun();
    const b = this.app.board;
    b.showTargets([]);
    b.setState(this.stacks, this.hidden);
    b.refreshShelf(); // padlocks follow the stacks (an undo can close one again)
    this.hideBanner();
    this.refreshHud();
    if (wasOver) this.app.syncGameplay();
    this.updateTutorial();
  }

  hint() {
    if (this.busy || this.over) return;
    if (this.hintPlan > 0) return this.showHint(true); // already walking through: show it again
    if (!this.freeHint()) return this.offerAd('hint');
    this.hints++;
    this.hintTotal = 1;
    this.hintPlan = 1;
    this.persistRun();
    this.showHint();
  }

  /** Glow the next best move's source and target bays, with an arc between them. */
  showHint(cont = false) {
    this.refreshHud();
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved) {
      this.hintPlan = 0;
      this.app.toast("This can't be finished from here any more. Undo a few moves, or restart.", 3600);
      return;
    }
    if (!cont && res.moves.length > this.left) this.app.toast(`Finishing takes ${res.moves.length} moves from here, more than you have left. Try Undo.`, 3600);
    const [i, j] = res.moves[0];
    if (this.sel !== null) this.select(null);
    this.clearHint();
    this.app.board.showHint(i, j);
    this.hintMove = [i, j];
    const total = this.hintTotal || 1;
    if (total > 1) this.app.toast(`Hint: move ${total - this.hintPlan + 1} of ${total}`, 2200);
    this.hintPlan--;
  }

  /** The hand: taps each spot in turn, looping. */
  pointHand(spots) {
    this.clearHint();
    const hand = $('hand');
    let k = 0;
    const place = () => {
      const i = spots[k % spots.length];
      const p = this.app.board.topScreen(i, this.sel === i);
      const r = hand.getBoundingClientRect();
      hand.style.left = `${p.x - (r.width || 54) * 0.42}px`;
      hand.style.top = `${p.y}px`;
      k++;
    };
    hand.classList.remove('hidden');
    hand.style.transition = 'none';
    place();
    void hand.offsetWidth;
    hand.style.transition = '';
    this.hand = { spots, place };
    if (spots.length > 1) this.handTimer = setInterval(place, 1300);
  }

  clearHint() {
    clearInterval(this.handTimer);
    this.handTimer = 0;
    this.hand = null;
    this.hintMove = null;
    $('hand').classList.add('hidden');
    this.app.board.clearHint();
  }

  /** Level 1: a hand and a line for each step, from the solver's best move. */
  updateTutorial() {
    if (this.mode === 'level' && this.levelN === 2 && !this.over && this.active && this.history.length < 2) {
      return this.showTip('A run of the same kind moves together, as one move.');
    }
    if (this.mode !== 'level' || this.levelN !== 1 || this.over || !this.active) return this.hideTip();
    const tapWord = this.app.touch ? 'Tap' : 'Click';
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved || !res.moves.length) return;
    const [i, j] = res.moves[0];
    let msg;
    if (this.sel === null) {
      msg = this.history.length === 0 ? `${tapWord} a stack to lift its top piece` : `Now ${tapWord.toLowerCase()} the next stack`;
      if (this.history.length >= 1 && this.doneTypes.size === 0) msg = 'Stack each kind together: 3 of a kind get a ribbon!';
      this.pointHand([i]);
    } else {
      msg = 'It only goes onto the same kind, or an empty spot';
      let target = this.sel === i ? j : -1;
      if (target < 0) {
        const legal = this.lv.specs.map((_, k) => k).filter((k) => moveCount(this.lv, this.stacks, this.sel, k));
        target = legal.find((k) => this.stacks[k].length) ?? legal[0] ?? this.sel;
      }
      this.pointHand([target]);
    }
    this.showTip(msg);
  }

  showTip(msg) {
    const t = $('tip');
    t.textContent = msg;
    t.classList.remove('hidden');
    this.app.placeTips();
  }
  hideTip() {
    $('tip').classList.add('hidden');
  }

  /** After a resize: the hand follows its spot. */
  relayout() {
    if (!this.active) return; // the menu's shelf is on screen, not this level's
    if (this.sel !== null && !this.busy) {
      // the board was rebuilt at rest: lift the selected run again
      const i = this.sel;
      this.sel = null;
      this.select(i);
    }
    if (this.hand) {
      const { spots } = this.hand;
      this.pointHand(spots);
    }
    if (this.hintMove) this.app.board.showHint(...this.hintMove); // the board was rebuilt
  }

  // ---------------------------------------------------------------- ads
  offerAd(kind) {
    if (this.busy) return;
    const label = { undo: `${AD_UNDOS} more undos`, hint: `a ${HINT_MOVES}‑move hint`, moves: `${AD_MOVES} more moves` }[kind];
    const why = {
      undo: "You've used this level's free undos.",
      hint: this.mode === 'daily' ? `Your free hint for today is used. This one walks you through your next ${HINT_MOVES} moves.` : `Hints are free on levels 1-${FREE_HINT_UNTIL}. This one walks you through your next ${HINT_MOVES} moves.`,
      moves: 'Keep this attempt going with a few extra moves.',
    }[kind];
    this.app.modal('ad', { label, kind, why, onWatch: () => this.watchAd(kind) });
  }

  async watchAd(kind) {
    let paid = false;
    const nav = this.nav;
    const grant = () => {
      if (paid) return;
      paid = true;
      if (!this.active || this.nav !== nav || this.over === 'won') return; // a late reward after leaving: nothing to give it to
      if (kind === 'undo') {
        this.undos += AD_UNDOS;
        this.app.toast(`+${AD_UNDOS} undos`);
      } else if (kind === 'moves') {
        this.extra += AD_MOVES;
        this.adMovesUsed = true;
        if (this.over === 'moves') {
          this.over = null;
          this.hideBanner();
          this.app.syncGameplay();
          this.updateTutorial();
        }
        this.app.toast(`+${AD_MOVES} moves`);
      } else if (kind === 'hint') {
        this.hints++;
        this.hintTotal = HINT_MOVES;
        this.hintPlan = HINT_MOVES;
        this.showHint();
      }
      this.persistRun();
      this.refreshHud();
    };
    this.app.adPending = true; // no gameplayStart and no input until the ad is over
    this.app.syncGameplay();
    let ok = false;
    try {
      ok = await cg.rewardedAd({ ...this.app.adHooks, onLateReward: grant });
    } finally {
      this.app.adPending = false;
      this.app.syncGameplay();
    }
    if (ok) {
      this.app.adWatched();
      grant();
    } else if (!paid) this.app.toast("The ad didn't play, so nothing was added. Try again later.", 3000);
  }

  // ---------------------------------------------------------------- end of level
  win() {
    this.over = 'won';
    this.hideTip();
    this.clearHint();
    this.app.syncGameplay();
    const stars = Math.max(1, starsFor(this.lv, this.used)); // bonus moves from an ad still give 1 star
    this.earned = stars;
    const s = getSave();
    const before = totalStars(s);
    if (this.mode === 'daily') {
      const had = s.daily.stars[this.dateKey] || 0;
      recordDaily(s, this.dateKey, stars);
      if (stars === 3 && had < 3) cg.happytime(); // the first perfect daily of the day only
    } else {
      const firstClear = this.levelN <= MAIN_LEVELS && starsOf(s, this.levelN) === 0;
      setStars(s, this.levelN, stars);
      if (firstClear && this.levelN === chapterOf(this.levelN).to) {
        cg.happytime();
        this.chapterDone = true;
      }
      cg.reportProgress(Math.round((levelsDone(s) / MAIN_LEVELS) * 100));
    }
    this.unlockedTheme = THEMES.find((t) => before < t.stars && totalStars(s) >= t.stars) || null;
    s.run = null;
    persist();
    this.app.winsSinceAd = (this.app.winsSinceAd || 0) + 1;
    sfx(this.chapterDone ? 'bosswin' : 'win', 0.6);
    this.app.board.celebrate();
    this.refreshHud();
    const nav = this.nav;
    setTimeout(() => {
      if (!this.active || this.nav !== nav || this.over !== 'won') return;
      if (this.chapterDone) this.showChapterEnd();
      else this.showBanner(true);
    }, this.app.still ? 250 : 900);
  }

  lose(why) {
    this.over = why;
    this.select(null);
    this.clearHint();
    this.hideTip();
    this.app.syncGameplay();
    sfx('lose', 0.45);
    this.persistRun();
    this.refreshHud();
    this.showBanner(true);
  }

  /** Chapter finished for the first time: a full-screen moment before the results. */
  showChapterEnd() {
    const ch = chapterOf(this.levelN);
    const s = getSave();
    let got = 0;
    for (let n = ch.from; n <= ch.to; n++) got += starsOf(s, n);
    const next = chapterOf(this.levelN + 1);
    $('ce-kicker').textContent = `Chapter ${ch.id} complete`;
    $('ce-title').textContent = ch.name;
    $('ce-stars').innerHTML = `${starsHtml(1, 1)} <b>${got}</b> / ${(ch.to - ch.from + 1) * 3}`;
    $('ce-next').textContent = this.levelN < MAIN_LEVELS ? `Next up: ${next.name}. ${next.intro}` : 'Every chapter done. Bonus levels are open: a new shelf every time.';
    const el = $('chapter-end');
    el.classList.remove('hidden');
    this.app.confetti(el, 70);
    $('ce-go').onclick = () => {
      el.classList.add('hidden');
      this.showBanner(true);
    };
    setTimeout(() => $('ce-go').focus({ preventScroll: true }), 60);
  }

  /** Win: a centred results card over the finished shelf (play is over, so it may cover it). */
  showResults(fresh) {
    const btn = (label, cls, ic, fn) => {
      const b = document.createElement('button');
      b.className = `tag ${cls}`;
      b.innerHTML = `${icon(ic)}<span class="lab">${label}</span>`;
      b.onclick = fn;
      return b;
    };
    const lv = this.lv, st = this.earned;
    const perfect = this.used <= lv.opt;
    const title = this.mode === 'daily' ? 'Daily done!' : st === 3 ? (perfect ? 'Spotless!' : 'Perfect!') : st === 2 ? 'Neat!' : 'Sorted!';
    let sub = `${this.used} moves · ` + (perfect ? 'the fewest possible' : st < 3 ? `3 stars takes ${lv.par3}` : `the fewest is ${lv.opt}`);
    const btns = [];
    let kicker = '', pct = null, ptext = '';
    if (this.mode === 'daily') {
      const d = getSave().daily;
      kicker = $('t-sub').textContent;
      ptext = `Streak: ${d.streak} day${d.streak === 1 ? '' : 's'} · best ${d.best}`;
      btns.push(btn('Copy result', '', 'check', (e) => this.copyDaily(e.currentTarget)));
      btns.push(btn('Home', '', 'home', () => this.app.go('menu')));
      const n = nextLevel(getSave());
      btns.push(btn(`Level ${n}`, 'gold', 'next', () => this.app.go('game', { mode: 'level', level: n })));
    } else {
      if (this.levelN <= MAIN_LEVELS) {
        const ch = chapterOf(this.levelN);
        const s = getSave();
        let done = 0;
        for (let n = ch.from; n <= ch.to; n++) done += starsOf(s, n) > 0 ? 1 : 0;
        kicker = `Level ${this.levelN} · ${ch.name}`;
        pct = done / (ch.to - ch.from + 1);
        ptext = `Chapter ${ch.id}: ${done} of ${ch.to - ch.from + 1} levels`;
      } else kicker = `Bonus level ${this.levelN}`;
      btns.push(btn('Menu', 'sq-ish', 'home', () => this.app.go('menu')));
      btns.push(btn('Replay', '', 'restart', () => this.replayLevel()));
      btns.push(btn('Next', 'gold', 'next', () => this.next()));
    }
    $('res-kicker').textContent = kicker;
    $('res-title').textContent = title;
    $('res-stars').innerHTML = starsHtml(st);
    $('res-sub').textContent = sub;
    $('res-progress').classList.toggle('hidden', !ptext);
    $('res-bar').style.width = pct === null ? '0' : `${Math.round(pct * 100)}%`;
    $('res-bar').parentElement.classList.toggle('hidden', pct === null);
    $('res-ptext').textContent = ptext;
    $('res-btns').replaceChildren(...btns);
    const el = $('results');
    el.classList.toggle('fresh', !!fresh);
    el.classList.remove('hidden');
    $('helpers').classList.add('hidden'); // play is over: the card's buttons are the way on
    if (fresh) {
      this.app.confetti($('confetti'), st * 18);
      if (this.chapterDone && this.levelN < MAIN_LEVELS) {
        /* the chapter moment already said it */
      } else if (this.unlockedTheme) this.app.toast(`New shelf theme unlocked: ${this.unlockedTheme.name}! Pick it from the menu.`, 4200);
      else if (this.mode === 'level' && this.levelN === 3) this.app.toast('Stars unlock new shelf themes.', 3600);
      setTimeout(() => btns[btns.length - 1]?.focus({ preventScroll: true }), 50);
    }
  }

  hideResults() {
    $('results').classList.add('hidden');
    $('chapter-end').classList.add('hidden');
    $('helpers').classList.remove('hidden');
  }

  /** The result banner: in the dock (bottom bar or right column), never over the shelves. */
  showBanner(fresh) {
    const won = this.over === 'won';
    if (won) return this.showResults(fresh);
    const btn = (label, cls, ic, fn) => {
      const b = document.createElement('button');
      b.className = `tag ${cls}`;
      b.innerHTML = `${icon(ic)}<span class="lab">${label}</span>`;
      b.onclick = fn;
      return b;
    };
    const btns = [];
    const title = this.over === 'moves' ? 'Out of moves' : 'No moves left';
    const sub = this.over === 'moves' ? 'Undo, restart, or get a few more moves.' : 'Nothing fits anywhere. Undo or restart.';
    btns.push(btn(this.undos > 0 ? `Undo (${this.undos})` : 'Undo (ad)', 'blue', 'undo', () => this.undo()));
    btns.push(btn('Restart', '', 'restart', () => this.restart()));
    if (this.over === 'moves' && !this.adMovesUsed) btns.push(btn(`Watch ad: +${AD_MOVES} moves`, 'green', 'ad', () => this.watchAd('moves'))); // labelled: no second confirm
    $('bn-title').textContent = title;
    $('bn-stars').innerHTML = '';
    $('bn-sub').textContent = sub;
    $('bn-btns').replaceChildren(...btns);
    const banner = $('banner');
    banner.classList.add('lose');
    banner.classList.remove('hidden');
    $('helpers').classList.add('hidden');
    if (!fresh) banner.style.animation = 'none';
    else banner.style.animation = '';
    this.app.refit(true); // the out-of-moves banner: the camera glides, the board never jumps
    if (fresh) setTimeout(() => btns[btns.length - 1]?.focus({ preventScroll: true }), 50);
  }

  hideBanner() {
    this.hideResults();
    if ($('banner').classList.contains('hidden')) return;
    $('banner').classList.add('hidden');
    $('helpers').classList.remove('hidden');
    this.app.refit(true);
  }

  copyDaily(button) {
    const text = `Stack & Sort daily ${this.dateKey}: ${'★'.repeat(this.earned)}${'☆'.repeat(3 - this.earned)} in ${this.used} moves`;
    const done = () => {
      button.querySelector('.lab').textContent = 'Copied!';
      this.app.toast(text, 2600);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => this.app.toast(text, 4000));
    else this.app.toast(text, 4000);
  }

  replayLevel() {
    getSave().run = null;
    persist();
    this.start({ mode: 'level', level: this.levelN });
  }

  async next() {
    if (this.leaving) return;
    this.leaving = true;
    const n = this.levelN + 1;
    const nav = this.nav;
    for (const b of document.querySelectorAll('#bn-btns button, #res-btns button')) b.disabled = true;
    // after a win only, never after a loss: from level 7, then every 4 wins and 3+ minutes apart
    const due = this.levelN >= FIRST_AD_LEVEL && (this.app.winsSinceAd || 0) >= AD_EVERY_WINS && performance.now() - (this.app.lastAdAt || 0) >= AD_MIN_GAP_MS;
    if (due) {
      this.app.adPending = true;
      try {
        const status = await cg.midgameAd(this.app.adHooks);
        if (status === 'finished') this.app.adWatched();
      } finally {
        this.app.adPending = false;
      }
    }
    this.leaving = false;
    if (this.active && this.nav === nav) this.start({ mode: 'level', level: n });
  }

  // ---------------------------------------------------------------- dev helpers
  debugNextMove() {
    const res = quickSolve(this.lv, this.stacks);
    return res.solved && res.moves.length ? res.moves[0] : null;
  }

  /** Finish the level with the solver's moves (instantly), then the normal win. */
  debugWin() {
    if (this.over || this.busy) return 'not now';
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved) return 'unsolvable from here';
    for (const [i, j] of res.moves) {
      this.history.push({ i, j, n: applyMove(this.lv, this.stacks, i, j) });
      this.hidden = revealTops(this.stacks, this.hidden);
    }
    this.doneTypes = completedTypes(this.lv, this.stacks);
    this.app.board.setState(this.stacks, this.hidden);
    this.app.board.refreshShelf();
    this.win();
    return `won in ${this.used} moves`;
  }
}
