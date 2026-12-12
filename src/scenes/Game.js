import Phaser from 'phaser';
import cg from '@cg';
import { FREE_UNDOS, AD_UNDOS, AD_MOVES, FREE_HINT_UNTIL, FIRST_AD_LEVEL } from '../config.js';
import { layout, updateLayout, tap, font } from '../layout.js';
import { applyMove, canTake, cloneStacks, completedTypes, isCompleteStack, isSolved, isStuck, moveCount, revealTops, topRun } from '../logic/rules.js';
import { quickSolve } from '../logic/solver.js';
import { starsFor } from '../logic/generator.js';
import { getLevel, getDaily, MAIN_LEVELS } from '../logic/levels.js';
import { chapterOf } from '../logic/plan.js';
import { getSave, persist } from '../save.js';
import { setStars, recordDaily, levelsDone, starsOf, totalStars } from '../save-schema.js';
import { currentTheme, THEMES, IW, IH, KINDS, darken, lighten } from '../theme.js';
import { sfx, syncMusic } from '../sound.js';
import { text, button, iconButton, soundButton, starsRow, pill } from '../ui.js';
import { drawRoom } from './room.js';

const NOUN = { book: 'book', macaron: 'macaron', block: 'block', bowl: 'bowl', towel: 'towel', gem: 'gem' };
const LIFT = 0.95; // how far a picked-up run rises, in item heights
const STEP = 0.9; // vertical distance between stacked items, in item heights

// Game: one level (main, bonus or daily). Everything is drawn from the state (this.stacks,
// this.hidden, this.history), so a resize or rotation just redraws it: nothing is lost.
// Win / lose banners sit in the bottom bar and never cover the shelves.
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.mode = data.mode || 'level';
    this.levelN = data.level || 1;
    this.dateKey = data.date || null;
  }

  create() {
    const save = getSave();
    this.theme = currentTheme();
    this.lv = this.mode === 'daily' ? getDaily(this.dateKey) : getLevel(this.levelN);
    this.runId = this.mode === 'daily' ? `D${this.dateKey}` : `L${this.levelN}`;
    this.noun = NOUN[this.theme.item];
    this.resetState();
    // a returning player resumes the level they left, move for move
    const run = save.run;
    if (run && run.id === this.runId && run.moves.length) this.replay(run);
    this.persistRun();

    this.input.keyboard?.on('keydown', (e) => this.onKey(e));
    this.input.on('pointerdown', (p) => this.onDown(p));
    this.input.on('pointerup', (p) => this.onUp(p));
    const relayout = () => this.scene.isActive() && this.draw();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => {
      this.game.events.off('relayout', relayout);
      this.input.keyboard?.removeAllListeners();
      cg.gameplayStop();
    });
    // the pause overlay stops/starts gameplay through these scene events
    this.events.on('pause', () => cg.gameplayStop());
    this.events.on('resume', () => !this.over && cg.gameplayStart());

    this.draw();
    syncMusic();
    cg.setContext({ level: this.mode === 'daily' ? `daily-${this.dateKey}` : this.levelN });

    const ch = chapterOf(this.levelN);
    const firstOfChapter = this.mode === 'level' && this.levelN <= MAIN_LEVELS && (this.levelN - 1) % 10 === 0 && ch.mechanic;
    if (firstOfChapter && save.seenIntro < ch.id && !this.history.length) {
      save.seenIntro = ch.id;
      persist();
      this.scene.launch('Overlay', { kind: 'intro', data: { chapter: ch, theme: this.theme.id } });
      this.scene.pause();
    } else this.startPlay();
  }

  startPlay() {
    if (this.over) return;
    cg.gameplayStart();
    if (this.levelN === 2 && this.mode === 'level' && !this.history.length) {
      this.toast(`Fewer moves, more stars: ★★★ takes ${this.lv.par3} or fewer.`, 4200);
    }
    this.updateTutorial();
  }

  // ------------------------------------------------------------------ state

  resetState() {
    this.stacks = cloneStacks(this.lv.stacks);
    this.hidden = this.lv.hidden ? this.lv.hidden.map((h) => h.slice()) : null;
    this.history = [];
    this.undos = FREE_UNDOS;
    this.extra = 0;
    this.hints = 0;
    this.adMovesUsed = false;
    this.sel = null;
    this.over = null;
    this.busy = false;
    this.hintMove = null;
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
    this.doneTypes = completedTypes(this.lv, this.stacks);
    if (isSolved(this.lv, this.stacks)) this.resetState(); // finished but not recorded: play it again
  }

  persistRun() {
    const s = getSave();
    s.run = { id: this.runId, moves: this.history.map((h) => [h.i, h.j]), undos: this.undos, extra: this.extra, hints: this.hints };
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

  // ------------------------------------------------------------------ layout + drawing

  /** Where every spot goes: the grid with the most columns that gives the biggest items. */
  computeGeometry() {
    const v = layout.view;
    const specs = this.lv.specs;
    const spots = specs.map((s, i) => i).filter((i) => specs[i].kind !== 'belt');
    const beltIdx = specs.findIndex((s) => s.kind === 'belt');
    const N = spots.length;
    const maxCap = Math.max(...spots.map((i) => specs[i].cap));
    const r = IH / IW;
    const cellWf = 1.24; // cell width in item widths
    const cellHf = (maxCap * STEP + LIFT + 0.75) * r; // stack + headroom for the lifted run + plank
    const beltHf = beltIdx >= 0 ? 2.1 * r : 0;
    const mx = Math.max(14, v.w * 0.03), my = Math.max(10, v.h * 0.03);
    const aw = v.w - 2 * mx, ah = v.h - 2 * my;
    let best = null;
    for (let c = 1; c <= N; c++) {
      const rows = Math.ceil(N / c);
      if (c > 1 && Math.ceil(N / (c - 1)) === rows) continue; // same rows with fewer columns: balanced is nicer
      const iw = Math.min(aw / (c * cellWf + 0.16), ah / (rows * cellHf + beltHf + 0.1));
      if (!best || iw > best.iw + 0.5) best = { iw, c, rows };
    }
    const iw = Math.min(best.iw, 250);
    const ih = iw * r;
    const cw = iw * cellWf, chh = iw * cellHf;
    const gridW = best.c * cw, gridH = best.rows * chh;
    const beltH = beltIdx >= 0 ? iw * beltHf : 0;
    const top = v.y + (v.h - gridH - beltH) / 2;
    const g = { iw, ih, cw, ch: chh, cols: best.c, rows: best.rows, spots: [], gridW, gridH, top, left: v.x + (v.w - gridW) / 2 };
    spots.forEach((i, k) => {
      const row = Math.floor(k / best.c);
      const inRow = Math.min(best.c, N - row * best.c);
      const col = k % best.c;
      const x0 = v.x + (v.w - inRow * cw) / 2;
      const cx = x0 + (col + 0.5) * cw;
      const baseY = top + (row + 1) * chh - ih * 0.55; // top of the plank: items stand on it
      g.spots[i] = { i, cx, baseY, row, rect: new Phaser.Geom.Rectangle(cx - cw / 2, top + row * chh, cw, chh) };
    });
    if (beltIdx >= 0) {
      const by = top + gridH + beltH / 2;
      const bw = Math.min(v.w - 2 * mx, Math.max(gridW, iw * 4.6));
      g.belt = { i: beltIdx, cx: v.x + v.w / 2, cy: by, w: bw, h: beltH };
      g.spots[beltIdx] = { i: beltIdx, belt: true, rect: new Phaser.Geom.Rectangle(v.x + (v.w - bw) / 2, by - beltH / 2, bw, beltH) };
    }
    return g;
  }

  draw() {
    updateLayout(this);
    this.children.removeAll(true);
    this.tweens.killAll();
    this.tutorial = null;
    this.sel = null;
    this.geo = this.computeGeometry();
    drawRoom(this, this.theme, this.geo);
    this.boardG = this.add.graphics();
    this.drawShelves();
    this.itemsC = this.add.container(0, 0);
    this.fxC = this.add.container(0, 0);
    this.renderItems();
    this.drawHud();
    if (this.over) this.showBanner();
    else this.updateTutorial();
  }

  drawShelves() {
    const g = this.boardG;
    const t = this.theme;
    const { iw, ih, cw, ch } = this.geo;
    const done = completedTypes(this.lv, this.stacks);
    const frame = Math.max(6, iw * 0.07);
    // the bookcase: one carcass per row, a plank under every spot, dividers between them
    const rows = {};
    for (const s of this.geo.spots) if (s && !s.belt) (rows[s.row] ||= []).push(s);
    for (const rs of Object.values(rows)) {
      const l = Math.min(...rs.map((s) => s.rect.x)), r = Math.max(...rs.map((s) => s.rect.right));
      const y0 = rs[0].rect.y + ih * 0.1, y1 = rs[0].baseY + ih * 0.42;
      g.fillStyle(0x000000, 0.18);
      g.fillRoundedRect(l - frame + 6, y0 - frame + 8, r - l + 2 * frame, y1 - y0 + 2 * frame, 10);
      g.fillStyle(t.woodDark, 1);
      g.fillRoundedRect(l - frame, y0 - frame, r - l + 2 * frame, y1 - y0 + 2 * frame, 10);
      g.fillStyle(t.back, 1);
      g.fillRect(l, y0, r - l, y1 - y0);
      // soft light from the top of each cubicle
      g.fillStyle(0xffffff, 0.06);
      g.fillRect(l, y0, r - l, (y1 - y0) * 0.35);
    }
    for (const s of this.geo.spots) {
      if (!s || s.belt) continue;
      const spec = this.lv.specs[s.i];
      const x = s.cx, y = s.baseY;
      const half = cw / 2;
      // dividers
      g.fillStyle(t.woodDark, 1);
      g.fillRect(s.rect.x - frame / 4, s.rect.y + ih * 0.1, frame / 2, s.baseY - s.rect.y - ih * 0.1);
      g.fillRect(s.rect.right - frame / 4, s.rect.y + ih * 0.1, frame / 2, s.baseY - s.rect.y - ih * 0.1);
      // capacity ghosts: one faint slot per item the spot can hold
      g.fillStyle(lighten(t.back, 0.18), 0.55);
      for (let k = 0; k < spec.cap; k++) g.fillRoundedRect(x - iw * 0.46, y - (k + 1) * ih * STEP - ih * 0.06, iw * 0.92, ih * STEP * 0.86, 6);
      if (spec.kind === 'cubby') {
        // a small cubbyhole: solid wood above it, and low basket walls around its 1-2 slots
        const h = spec.cap * ih * STEP + ih * 0.25;
        const topY = s.rect.y + ih * 0.1;
        g.fillStyle(t.woodDark, 1);
        g.fillRect(x - half + frame / 4, topY, cw - frame / 2, y - h - ih * 0.15 - topY);
        g.fillStyle(t.wood, 1);
        g.fillRect(x - half + frame / 4, y - h - ih * 0.3, cw - frame / 2, ih * 0.18);
        g.fillStyle(darken(t.wood, 0.15), 1);
        g.fillRoundedRect(x - iw * 0.58, y - h, iw * 0.08, h, 4);
        g.fillRoundedRect(x + iw * 0.5, y - h, iw * 0.08, h, 4);
      }
      // the plank
      const ph = ih * 0.42;
      g.fillStyle(t.wood, 1);
      g.fillRect(x - half - frame / 4, y, cw + frame / 2, ph);
      g.fillStyle(darken(t.wood, 0.18), 1);
      g.fillRect(x - half - frame / 4, y + ph * 0.7, cw + frame / 2, ph * 0.3);
      g.fillStyle(lighten(t.wood, 0.25), 1);
      g.fillRect(x - half - frame / 4, y, cw + frame / 2, Math.max(2, ph * 0.12));
      if (spec.kind === 'tag') {
        // the label: a card hanging from the plank, and the emblem as a watermark behind
        const kind = KINDS[spec.tag];
        const lw = iw * 0.5, lh = ih * 0.78, ly = y + ph * 0.35;
        g.fillStyle(0x000000, 0.2);
        g.fillRoundedRect(x - lw / 2 + 2, ly + 3, lw, lh, 6);
        g.fillStyle(0xfff8e6, 1);
        g.fillRoundedRect(x - lw / 2, ly, lw, lh, 6);
        g.lineStyle(Math.max(2, ih * 0.06), kind.color, 1);
        g.strokeRoundedRect(x - lw / 2, ly, lw, lh, 6);
        this.add.image(x, ly + lh / 2, `em_${spec.tag}`).setDisplaySize(lh * 0.82, lh * 0.82);
        this.add.image(x, y - spec.cap * ih * STEP * 0.5, `em_${spec.tag}`).setDisplaySize(iw * 0.5, iw * 0.5).setAlpha(0.22);
      }
      if (spec.kind === 'lock' && !done.has(spec.key)) {
        const lh = Math.min(spec.cap * ih * STEP * 0.8, iw * 0.9);
        g.fillStyle(0x000000, 0.28);
        g.fillRect(x - half + frame / 4, s.rect.y + ih * 0.1, cw - frame / 2, y - s.rect.y - ih * 0.1);
        const pl = this.add.image(x, y - spec.cap * ih * STEP * 0.5, 'padlock').setDisplaySize(lh * 0.86, lh);
        this.add.image(x, pl.y + lh * 0.18, `em_${spec.key}`).setDisplaySize(lh * 0.42, lh * 0.42);
        s.padlock = pl;
      }
    }
    if (this.geo.belt) this.drawBelt();
  }

  drawBelt() {
    const g = this.boardG;
    const b = this.geo.belt;
    const { ih } = this.geo;
    const h = ih * 1.25;
    const y = b.cy + ih * 0.15;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(b.cx - b.w / 2 + 4, y - h / 2 + 6, b.w, h, h / 2);
    g.fillStyle(0x3d4150, 1);
    g.fillRoundedRect(b.cx - b.w / 2, y - h / 2, b.w, h, h / 2);
    g.fillStyle(0x5a5f71, 1);
    g.fillRoundedRect(b.cx - b.w / 2 + 6, y - h / 2 + 6, b.w - 12, h - 12, (h - 12) / 2);
    // rollers + arrows pointing at the front (left)
    g.fillStyle(0x777c8f, 1);
    for (let x = b.cx - b.w / 2 + h * 0.6; x < b.cx + b.w / 2 - h * 0.4; x += h * 0.55) g.fillRect(x, y - h / 2 + 8, 3, h - 16);
    this.beltLabel = text(this, b.cx - b.w / 2 + h * 0.3, y - h / 2 - 4, '◀ Conveyor: take the front item', font(ih * 0.36, 13), '#ffffff', {
      fontStyle: '700', stroke: '#2b2f3a', strokeThickness: 5,
    }).setOrigin(0, 1);
    b.itemY = y;
  }

  /** Position of item k on spot i (centre). */
  itemPos(i, k) {
    const s = this.geo.spots[i];
    const { iw, ih } = this.geo;
    if (s.belt) {
      const b = this.geo.belt;
      const n = this.stacks[i].length;
      // the front item (last in the array) sits at the left end, full size; the queue trails right
      const f = n - 1 - k;
      const x0 = b.cx - b.w / 2 + iw * 0.62;
      // the front item full size, the queue smaller behind it with a little gap between
      const gap = n > 2 ? Math.min(iw * 0.76, (b.w - iw * 1.95) / (n - 2)) : iw * 0.76; // squeeze a long queue to fit
      return { x: f === 0 ? x0 : x0 + iw * 0.9 + (f - 1) * gap, y: b.itemY, scale: f === 0 ? 1 : 0.7 };
    }
    return { x: s.cx, y: s.baseY - (k + 0.5) * ih * STEP - ih * 0.04, scale: 1 };
  }

  makeItem(type, hidden) {
    const { iw, ih } = this.geo;
    const img = this.add.image(0, 0, hidden ? `wrap_${this.theme.id}` : `it_${this.theme.id}_${type}`).setDisplaySize(iw, ih);
    const parts = [img];
    if (hidden) parts.push(text(this, 0, -ih * 0.04, '?', Math.round(ih * 0.5), '#8a6236', { fontStyle: '700' }));
    const c = this.add.container(0, 0, parts);
    c.setSize(iw, ih);
    return c;
  }

  renderItems() {
    this.itemsC.removeAll(true);
    this.sprites = this.stacks.map((items, i) =>
      items.map((t, k) => {
        const spr = this.makeItem(t, this.hidden?.[i]?.[k]);
        const p = this.itemPos(i, k);
        spr.setPosition(p.x, p.y).setScale(p.scale);
        this.itemsC.add(spr);
        return spr;
      }),
    );
    // belt: dim the queue behind the front run
    const b = this.geo.belt;
    if (b) {
      const items = this.stacks[b.i];
      const run = topRun(items);
      this.sprites[b.i].forEach((s, k) => s.setAlpha(k >= items.length - run ? 1 : 0.85));
    }
    // ribbons on finished stacks
    this.ribbons = this.add.graphics();
    this.itemsC.add(this.ribbons);
    this.stacks.forEach((items, i) => {
      if (isCompleteStack(this.lv.specs[i], items, this.lv.K)) this.drawRibbon(i, false);
    });
  }

  drawRibbon(i, animate) {
    const { iw, ih } = this.geo;
    const s = this.geo.spots[i];
    const n = this.stacks[i].length;
    const top = s.baseY - n * ih * STEP - ih * 0.1;
    const g = animate ? this.add.graphics() : this.ribbons;
    const col = this.theme.ribbon;
    const w = Math.max(6, iw * 0.08);
    const x = s.cx - iw * 0.3; // off-centre, so the emblems stay readable
    g.fillStyle(darken(col, 0.2), 1);
    g.fillRect(x - w / 2 + 2, top + 4, w, s.baseY - top - 4);
    g.fillStyle(col, 1);
    g.fillRect(x - w / 2, top + 2, w, s.baseY - top - 2);
    // the bow
    const bw = iw * 0.16;
    g.fillTriangle(x, top + 2, x - bw, top - bw * 0.55, x - bw, top + bw * 0.55);
    g.fillTriangle(x, top + 2, x + bw, top - bw * 0.55, x + bw, top + bw * 0.55);
    g.fillStyle(darken(col, 0.25), 1);
    g.fillCircle(x, top + 2, w * 0.8);
    if (animate) {
      g.setAlpha(0);
      this.itemsC.add(g);
      this.tweens.add({ targets: g, alpha: 1, duration: 260 });
      this.burst(s.cx, top, 10);
    }
  }

  burst(x, y, n = 8, tint = 0xffe08a) {
    for (let k = 0; k < n; k++) {
      const p = this.add.image(x, y, 'fx_sparkle').setScale(0.12 + Math.random() * 0.12).setTint(tint).setAlpha(0.95);
      this.fxC.add(p);
      const a = Math.random() * Math.PI * 2, d = this.geo.iw * (0.3 + Math.random() * 0.4);
      this.tweens.add({
        targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - this.geo.ih * 0.4, alpha: 0, angle: 90,
        duration: 600 + Math.random() * 300, ease: 'Cubic.easeOut', onComplete: () => p.destroy(),
      });
    }
  }

  // ------------------------------------------------------------------ HUD

  drawHud() {
    const { W, H, ui: u, portrait } = layout;
    const t = this.theme;
    const dark = t.id === 'gems';
    const ink = dark ? '#ffffff' : t.ink;
    // bars
    const bar = this.add.graphics();
    bar.fillStyle(dark ? 0x12152a : 0xffffff, dark ? 0.6 : 0.55);
    bar.fillRect(0, 0, W, layout.top);
    bar.fillStyle(dark ? 0x12152a : 0xffffff, dark ? 0.6 : 0.55);
    if (layout.side) bar.fillRect(W - layout.side, layout.top, layout.side, H - layout.top);
    else bar.fillRect(0, H - layout.bottom, W, layout.bottom);
    const bs = tap(56 * u);
    const lab = font(15 * u, 12);
    const r1 = layout.row1; // first row of the top bar
    const by = Math.round(r1 / 2 - lab * 0.55);
    const pause = iconButton(this, 14 * u + bs / 2, by, 'i_pause', () => this.openPause(), { size: bs, color: 'blue' });
    text(this, pause.x, by + bs / 2 + lab * 0.7, 'Menu', lab, ink, { fontStyle: '700' });
    this.spk = soundButton(this, W - 14 * u - bs / 2, by, bs, () => this.toast('Sound is muted by the site settings.'));
    text(this, this.spk.x, by + bs / 2 + lab * 0.7, 'Sound', lab, ink, { fontStyle: '700' });
    // level title
    const title = this.mode === 'daily' ? 'Daily Puzzle' : `Level ${this.levelN}`;
    const sub = this.mode === 'daily' ? new Date(`${this.dateKey}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }) : chapterOf(this.levelN).name;
    const tx = pause.x + bs / 2 + 16 * u;
    const titleSize = font(26 * u, 16), subSize = font(17 * u, 12);
    this.titleT = text(this, tx, r1 / 2 - titleSize * 0.45, title, titleSize, ink, { fontStyle: '700' }).setOrigin(0, 0.5);
    text(this, tx, r1 / 2 + subSize * 0.75, sub, subSize, ink).setOrigin(0, 0.5).setAlpha(0.85);
    // moves: the number that matters most, plus the star it still earns (portrait: its own row)
    const mx = W / 2;
    const pw = 210 * u, ph = Math.min(r1 - 14 * u, 70 * u);
    const my = portrait ? r1 + (layout.top - r1) / 2 - 2 * u : r1 / 2;
    const pg = this.add.graphics();
    pg.fillStyle(dark ? 0x3a4170 : 0xffffff, 1);
    pg.fillRoundedRect(mx - pw / 2, my - ph / 2, pw, ph, ph / 2);
    pg.lineStyle(3 * u, dark ? 0x8b93a8 : t.woodDark, 0.6);
    pg.strokeRoundedRect(mx - pw / 2, my - ph / 2, pw, ph, ph / 2);
    this.movesT = text(this, mx - pw / 2 + 22 * u, my - ph * 0.17, '', font(30 * u, 18), ink, { fontStyle: '700' }).setOrigin(0, 0.5);
    this.movesSub = text(this, mx - pw / 2 + 22 * u, my + ph * 0.27, 'moves left', font(14 * u, 11), ink).setOrigin(0, 0.5).setAlpha(0.8);
    this.goalStars = starsRow(this, mx + pw * 0.22, my - ph * 0.16, 3, 22 * u, 2 * u);
    this.goalT = text(this, mx + pw * 0.22, my + ph * 0.27, '', font(14 * u, 11), ink).setAlpha(0.8);
    this.movesBox = { x: mx, y: my, w: pw, h: ph };
    // bottom: labelled helpers
    this.helpers = this.add.container(0, 0);
    const n = 3, gap = 14 * u;
    let bw, bh, xs, ys;
    if (layout.side) {
      // a column on the right (short landscape screens)
      bw = layout.side - 28 * u;
      bh = tap(60 * u);
      const vh = H - layout.top;
      xs = [0, 1, 2].map(() => W - layout.side / 2);
      ys = [0, 1, 2].map((k) => layout.top + vh / 2 + (k - 1) * Math.min(vh / 3, bh + 26 * u));
    } else {
      bw = Math.min(250 * u, (W - 2 * 20 * u - (n - 1) * gap) / n);
      bh = tap(portrait ? 84 * u : 64 * u);
      xs = [0, 1, 2].map((k) => W / 2 + (k - 1) * (bw + gap));
      ys = [0, 1, 2].map(() => H - layout.bottom / 2);
    }
    this.undoB = button(this, xs[0], ys[0], 'Undo', () => this.undo(), { width: bw, height: bh, color: 'blue', icon: 'i_return', size: 26 * u });
    this.restartB = button(this, xs[1], ys[1], 'Restart', () => this.restart(), { width: bw, height: bh, color: 'yellow', icon: 'i_restart', size: 26 * u });
    this.hintB = button(this, xs[2], ys[2], 'Hint', () => this.hint(), { width: bw, height: bh, color: 'green', icon: 'i_question', size: 26 * u });
    this.undoPill = pill(this, xs[0] + bw / 2 - 10 * u, ys[0] - bh / 2 + 4 * u, '', 0x2f80ed, font(15 * u, 11));
    this.hintPill = pill(this, xs[2] + bw / 2 - 10 * u, ys[2] - bh / 2 + 4 * u, '', 0x23a26d, font(15 * u, 11));
    this.helpers.add([this.undoB, this.restartB, this.hintB, this.undoPill, this.hintPill]);
    this.refreshHud();
  }

  refreshHud() {
    if (!this.movesT) return;
    const left = this.left;
    this.movesT.setText(String(Math.max(0, left)));
    this.movesT.setColor(left <= 3 && !this.over ? '#d64545' : this.theme.id === 'gems' ? '#ffffff' : this.theme.ink);
    const lv = this.lv;
    const now = this.over === 'won' ? this.earned : this.used < lv.par3 ? 3 : this.used < lv.par2 ? 2 : this.used < this.limit ? 1 : 0;
    this.goalStars.forEach((s, k) => s.setTexture(k < now ? 'flatstar' : 'flatstar_empty'));
    const until = now === 3 ? lv.par3 : now === 2 ? lv.par2 : this.limit;
    this.goalT.setText(this.over === 'won' ? 'earned' : now ? `within ${until}` : 'no moves left');
    this.undoPill.setLabel(this.undos > 0 ? String(this.undos) : 'AD', this.undos > 0 ? 0x2f80ed : 0xe2434b);
    const free = this.freeHint();
    this.hintPill.setLabel(free ? 'FREE' : 'AD', free ? 0x23a26d : 0xe2434b);
    this.undoB.setEnabled(this.history.length > 0 && !this.busy);
    this.restartB.setEnabled(this.history.length > 0 && !this.busy);
    this.hintB.setEnabled(!this.busy);
    this.helpers.setVisible(!this.over);
    this.spk?.sync();
  }

  freeHint() {
    if (this.mode === 'daily') return this.hints === 0;
    return this.levelN <= FREE_HINT_UNTIL;
  }

  toast(msg, ms = 2600) {
    this.toastT?.destroy();
    const v = layout.view;
    const t = text(this, v.x + v.w / 2, v.y + 10, msg, font(20 * layout.ui, 14), '#ffffff', {
      fontStyle: '700', backgroundColor: '#2d3142', padding: { x: 14, y: 8 }, wordWrap: { width: v.w * 0.9 },
    }).setOrigin(0.5, 0);
    t.setDepth(50);
    this.toastT = t;
    this.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 400, onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ input

  spotAt(p) {
    for (const s of this.geo.spots) if (s && s.rect.contains(p.x, p.y)) return s.i;
    return -1;
  }

  onDown(p) {
    if (this.over || this.busy || !this.scene.isActive()) return;
    const i = this.spotAt(p);
    this.downSpot = i;
    this.downAt = { x: p.x, y: p.y };
    if (i < 0) {
      if (this.sel !== null && p.y > layout.top && p.y < layout.H - layout.bottom) this.select(null);
      return;
    }
    this.pressSpot(i, true);
  }

  onUp(p) {
    if (this.over || this.busy || this.downSpot == null || this.downSpot < 0) return;
    const i = this.spotAt(p);
    const moved = Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) > 12;
    // drag-and-drop: pressed on the picked-up spot, released over another
    if (moved && i >= 0 && i !== this.downSpot && this.sel === this.downSpot) this.tryMove(this.sel, i);
    this.downSpot = null;
  }

  onKey(e) {
    if (!this.scene.isActive()) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' || k === 'p') return this.over ? null : this.openPause();
    if (this.over || this.busy) return;
    if (k === 'u' || (k === 'z' && (e.ctrlKey || e.metaKey))) return this.undo();
    if (k === 'r') return this.restart();
    if (k === 'h') return this.hint();
    const order = this.geo.spots.filter(Boolean).map((s) => s.i);
    const d = k === '0' ? 10 : parseInt(k, 10);
    if (d >= 1 && d <= order.length) this.pressSpot(order[d - 1]);
  }

  pressSpot(i, fromPointer = false) {
    if (this.sel === null) {
      if (canTake(this.lv, this.stacks, i)) {
        this.select(i);
        sfx(this, 'aim', { volume: 0.5 });
      } else if (this.stacks[i].length) {
        this.nudge(i);
        const spec = this.lv.specs[i];
        if (spec.kind === 'lock') this.toast(`Locked: finish a stack of ${KINDS[spec.key].name}s to open it.`);
        else if (isCompleteStack(spec, this.stacks[i], this.lv.K)) this.toast('That stack is finished. Nice!', 1400);
      } else if (this.lv.specs[i].kind === 'lock') {
        this.nudge(i);
        this.toast(`Locked: finish a stack of ${KINDS[this.lv.specs[i].key].name}s to open it.`);
      }
      return;
    }
    if (i === this.sel) {
      this.select(null); // tap the same spot again: put the items back
      return;
    }
    this.tryMove(this.sel, i);
  }

  select(i) {
    const prev = this.sel;
    if (prev !== null) this.liftRun(prev, false);
    this.sel = i;
    if (i !== null) this.liftRun(i, true);
    this.updateTutorial();
  }

  /** Raise (or lower) the top run of spot i. */
  liftRun(i, up) {
    const items = this.stacks[i];
    const run = topRun(items);
    for (let k = items.length - run; k < items.length; k++) {
      const spr = this.sprites[i][k];
      const p = this.itemPos(i, k);
      this.tweens.killTweensOf(spr);
      const belt = this.geo.spots[i].belt;
      const lift = up ? this.geo.ih * (belt ? 0.5 : LIFT) : 0;
      this.tweens.add({ targets: spr, y: p.y - lift, scaleX: p.scale, scaleY: p.scale, duration: 140, ease: 'Back.easeOut' });
    }
  }

  nudge(i) {
    const s = this.geo.spots[i];
    const list = this.sprites[i];
    if (!list.length) {
      sfx(this, 'error', { volume: 0.4 });
      return;
    }
    for (const spr of list) {
      this.tweens.add({ targets: spr, x: spr.x + this.geo.iw * 0.05, duration: 50, yoyo: true, repeat: 2 });
    }
    sfx(this, 'error', { volume: 0.4 });
    return s;
  }

  tryMove(i, j) {
    const n = moveCount(this.lv, this.stacks, i, j);
    if (!n) {
      // a wrong target: shake it, explain once in a while, and put the items back
      const spec = this.lv.specs[j];
      const t = this.stacks[i][this.stacks[i].length - 1];
      let why = 'Only on a matching item or an empty spot.';
      if (spec.kind === 'belt') why = 'Nothing goes back on the conveyor.';
      else if (spec.kind === 'lock' && !this.doneTypes.has(spec.key)) why = `Locked: finish a stack of ${KINDS[spec.key].name}s first.`;
      else if (spec.kind === 'tag' && spec.tag !== t) why = `That shelf is labelled for ${KINDS[spec.tag].name}s only.`;
      else if (this.stacks[j].length >= spec.cap) why = 'That spot is full.';
      else if (isCompleteStack(spec, this.stacks[j], this.lv.K)) why = 'That stack is finished.';
      this.nudge(j);
      this.toast(why, 1800);
      this.select(null);
      return;
    }
    if (this.left <= 0) return;
    this.doMove(i, j, n);
  }

  doMove(i, j, n) {
    this.busy = true;
    this.clearHint();
    const fromLen = this.stacks[i].length;
    const toLen = this.stacks[j].length;
    const movers = this.sprites[i].slice(fromLen - n);
    applyMove(this.lv, this.stacks, i, j);
    this.history.push({ i, j, n });
    this.sel = null;
    // fly the items: up, across, down; the top one lands last
    const dur = 230;
    movers.reverse().forEach((spr, k) => {
      const dest = this.itemPos(j, toLen + k);
      const peak = Math.min(spr.y, dest.y) - this.geo.ih * 1.1;
      this.itemsC.bringToTop(spr);
      this.tweens.add({ targets: spr, x: dest.x, scaleX: dest.scale, scaleY: dest.scale, duration: dur, delay: k * 40, ease: 'Sine.easeInOut' });
      this.tweens.add({
        targets: spr, y: peak, duration: dur * 0.45, delay: k * 40, ease: 'Sine.easeOut',
        onComplete: () => this.tweens.add({ targets: spr, y: dest.y, duration: dur * 0.55, ease: 'Sine.easeIn' }),
      });
    });
    this.time.delayedCall(dur + n * 40 + 10, () => {
      sfx(this, `place${1 + (this.used % 3)}`, { volume: 0.8 });
      this.afterMove(j);
    });
  }

  afterMove(j) {
    const prevHidden = this.hidden;
    this.hidden = revealTops(this.stacks, this.hidden);
    const before = this.doneTypes;
    this.doneTypes = completedTypes(this.lv, this.stacks);
    const finished = isCompleteStack(this.lv.specs[j], this.stacks[j], this.lv.K);
    const opened = this.lv.specs.map((s, i) => i).filter((i) => this.lv.specs[i].kind === 'lock' && this.doneTypes.has(this.lv.specs[i].key) && !before.has(this.lv.specs[i].key));
    this.busy = false;
    this.persistRun();
    // a padlock opened: redraw the whole board (its shelf changes), then drop the old lock
    if (opened.length) {
      const ghosts = opened.map((i) => this.geo.spots[i].padlock).filter(Boolean).map((p) => ({ x: p.x, y: p.y, w: p.displayWidth, h: p.displayHeight }));
      this.draw();
      this.unlockFx(ghosts);
    } else this.renderItems();
    if (prevHidden) this.revealFx(prevHidden);
    if (finished) {
      sfx(this, 'tie', { volume: 0.8 });
      this.drawRibbon(j, true);
    }
    this.refreshHud();
    if (isSolved(this.lv, this.stacks)) return this.win();
    if (this.left <= 0) return this.lose('moves');
    if (isStuck(this.lv, this.stacks)) return this.lose('stuck');
    this.updateTutorial();
  }

  revealFx(prev) {
    this.stacks.forEach((items, i) => {
      const k = items.length - 1;
      if (k >= 0 && prev[i]?.[k] && !this.hidden[i][k]) {
        const spr = this.sprites[i][k];
        spr.setScale(1.15);
        this.tweens.add({ targets: spr, scaleX: 1, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
        this.burst(spr.x, spr.y, 5, 0xffffff);
      }
    });
  }

  unlockFx(ghosts) {
    sfx(this, 'twist', { volume: 0.6 });
    this.toast('A padlock opened!', 1600);
    for (const g of ghosts) {
      const img = this.add.image(g.x, g.y, 'padlock').setDisplaySize(g.w, g.h);
      this.fxC.add(img);
      this.tweens.add({ targets: img, y: g.y + this.geo.ih * 2, alpha: 0, angle: 25, duration: 700, ease: 'Cubic.easeIn', onComplete: () => img.destroy() });
      this.burst(g.x, g.y, 10);
    }
  }

  // ------------------------------------------------------------------ helpers

  undo() {
    if (this.busy || !this.history.length) return;
    if (this.undos <= 0) {
      this.offerAd('undo');
      return;
    }
    const wasOver = this.over;
    const { i, j, n } = this.history.pop();
    for (let k = 0; k < n; k++) this.stacks[i].push(this.stacks[j].pop());
    this.undos--;
    this.hidden = revealTops(this.stacks, this.hidden);
    this.doneTypes = completedTypes(this.lv, this.stacks);
    this.over = null;
    this.clearHint();
    sfx(this, 'slide', { volume: 0.6 });
    this.persistRun();
    this.draw();
    if (wasOver) cg.gameplayStart();
  }

  restart() {
    if (this.busy) return;
    if (this.over === 'won') return;
    const wasOver = this.over;
    const keepAd = this.adMovesUsed;
    this.resetState();
    this.adMovesUsed = keepAd;
    this.persistRun();
    sfx(this, 'slide', { volume: 0.6 });
    this.draw();
    if (wasOver) cg.gameplayStart();
  }

  async hint() {
    if (this.busy || this.over) return;
    if (!this.freeHint()) {
      this.offerAd('hint');
      return;
    }
    this.showHint();
  }

  showHint() {
    this.hints++;
    this.persistRun();
    this.refreshHud();
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved) {
      this.toast('This position can\'t be finished any more. Undo a few moves, or restart.', 3600);
      return;
    }
    if (res.moves.length > this.left) this.toast(`Finishing takes ${res.moves.length} moves from here: more than you have left. Try Undo.`, 3600);
    const [i, j] = res.moves[0];
    this.select(null);
    this.hintMove = [i, j];
    this.pointHand(i, j, true);
  }

  clearHint() {
    this.hintMove = null;
    this.hand?.destroy();
    this.hand = null;
  }

  /** The tutorial hand: taps spot i, then j (loop). */
  pointHand(i, j, loop) {
    this.hand?.destroy();
    const { iw } = this.geo;
    const pos = (k) => {
      const s = this.geo.spots[k];
      if (s.belt) return { x: this.itemPos(k, this.stacks[k].length - 1).x, y: this.geo.belt.itemY };
      const n = this.stacks[k].length;
      return { x: s.cx + iw * 0.12, y: s.baseY - Math.max(1, n) * this.geo.ih * STEP + this.geo.ih * 0.2 };
    };
    const a = pos(i), b = pos(j);
    const size = Math.max(tap(70), iw * 0.42);
    const h = this.add.image(a.x, a.y, 'hand').setOrigin(0.38, 0.05).setDisplaySize(size * 0.86, size).setDepth(40);
    this.hand = h;
    const tl = this.tweens.chain({
      targets: h,
      loop: loop ? -1 : 0,
      tweens: [
        { scaleX: h.scaleX * 0.88, scaleY: h.scaleY * 0.88, duration: 260, yoyo: true },
        { x: b.x, y: b.y, duration: 700, ease: 'Sine.easeInOut', delay: 150 },
        { scaleX: h.scaleX * 0.88, scaleY: h.scaleY * 0.88, duration: 260, yoyo: true },
        { alpha: 0, duration: 300, delay: 250 },
        { x: a.x, y: a.y, duration: 1 },
        { alpha: 1, duration: 200 },
      ],
    });
    h.chain = tl;
  }

  /** Level 1: a hand and a line of text for each step, from the solver's best move. */
  updateTutorial() {
    if (this.mode !== 'level' || this.levelN !== 1 || this.over) {
      this.tutT?.destroy();
      return;
    }
    const tapWord = layout.touch ? 'Tap' : 'Click';
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved || !res.moves.length) return;
    const [i, j] = res.moves[0];
    let msg;
    if (this.sel === null) {
      msg = this.history.length === 0 ? `${tapWord} a stack to pick up its top ${this.noun}` : `Now ${tapWord.toLowerCase()} the next stack`;
      this.hand?.destroy();
      this.pointHandOne(i);
    } else {
      msg = `${tapWord} where it goes: an empty spot, or a matching ${this.noun}`;
      let target = this.sel === i ? j : -1;
      if (target < 0) {
        // the player picked another stack: point at somewhere it can go (matching first), or back
        const legal = this.lv.specs.map((_, k) => k).filter((k) => moveCount(this.lv, this.stacks, this.sel, k));
        target = legal.find((k) => this.stacks[k].length) ?? legal[0] ?? this.sel;
      }
      this.pointHandOne(target);
    }
    if (this.history.length >= 1 && this.doneTypes.size === 0 && this.sel === null) msg = `Stack each kind together. 3 of a kind get a ribbon!`;
    this.tutT?.destroy();
    this.tutT = text(this, layout.view.x + layout.view.w / 2, layout.view.y + 14, msg, font(22 * layout.ui, 15), '#ffffff', {
      fontStyle: '700', backgroundColor: '#2d3142', padding: { x: 16, y: 9 }, wordWrap: { width: layout.view.w * 0.92 },
    }).setOrigin(0.5, 0).setDepth(45);
  }

  pointHandOne(i) {
    this.hand?.destroy();
    const s = this.geo.spots[i];
    const n = this.stacks[i].length;
    const lifted = this.sel === i ? this.geo.ih * LIFT : 0;
    const x = s.cx + this.geo.iw * 0.12;
    const y = s.baseY - Math.max(1, n) * this.geo.ih * STEP + this.geo.ih * 0.25 - lifted;
    const size = Math.max(tap(70), this.geo.iw * 0.42);
    const h = this.add.image(x, y, 'hand').setOrigin(0.38, 0.05).setDisplaySize(size * 0.86, size).setDepth(40);
    this.hand = h;
    this.tweens.add({ targets: h, y: y + size * 0.12, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ------------------------------------------------------------------ ads

  offerAd(kind) {
    if (this.busy) return;
    const label = { undo: `+${AD_UNDOS} undos`, hint: 'a hint', moves: `+${AD_MOVES} moves` }[kind];
    this.scene.launch('Overlay', { kind: 'ad', data: { what: kind, label } });
    this.scene.pause();
  }

  /** Called by the Overlay after the player chose to watch a rewarded ad. */
  async watchAd(kind) {
    let paid = false;
    const grant = () => {
      if (paid) return;
      paid = true;
      if (kind === 'undo') {
        this.undos += AD_UNDOS;
        this.toast(`+${AD_UNDOS} undos`);
      } else if (kind === 'moves') {
        this.extra += AD_MOVES;
        this.adMovesUsed = true;
        if (this.over === 'moves') {
          this.over = null;
          this.bannerC?.destroy();
          this.draw();
          cg.gameplayStart();
        }
        this.toast(`+${AD_MOVES} moves`);
      } else if (kind === 'hint') {
        this.showHint();
      }
      this.persistRun();
      this.refreshHud();
    };
    const ok = await cg.rewardedAd({
      onPause: () => this.game.pause(),
      onResume: () => this.game.resume(),
      onLateReward: grant,
    });
    if (ok) grant();
    else if (!paid) this.toast('The ad didn\'t play, so nothing was added. Try again later.', 3000);
  }

  // ------------------------------------------------------------------ end of a level

  win() {
    this.over = 'won';
    this.tutT?.destroy();
    this.clearHint();
    cg.gameplayStop();
    // finishing always earns at least one star, also with the bonus moves from an ad
    const stars = Math.max(1, starsFor(this.lv, this.used));
    this.earned = stars;
    const s = getSave();
    const before = totalStars(s);
    if (this.mode === 'daily') {
      recordDaily(s, this.dateKey, stars);
      if (stars === 3) cg.happytime();
    } else {
      const firstClear = this.levelN <= MAIN_LEVELS && starsOf(s, this.levelN) === 0;
      setStars(s, this.levelN, stars);
      if (firstClear && this.levelN % 10 === 0) {
        cg.happytime();
        this.chapterDone = true;
      }
      cg.reportProgress(Math.round((levelsDone(s) / MAIN_LEVELS) * 100));
    }
    this.unlockedTheme = THEMES.find((t) => before < t.stars && totalStars(s) >= t.stars) || null;
    s.run = null;
    persist();
    sfx(this, this.chapterDone ? 'bosswin' : 'win', { volume: 0.7 });
    // a little celebration: sparkles over every finished stack
    this.geo.spots.forEach((sp) => sp && !sp.belt && this.stacks[sp.i].length && this.burst(sp.cx, sp.baseY - this.geo.ih * 2, 6));
    this.time.delayedCall(350, () => this.showBanner());
    this.refreshHud();
  }

  lose(why) {
    this.over = why;
    this.select(null);
    this.clearHint();
    cg.gameplayStop();
    sfx(this, 'lose', { volume: 0.5 });
    this.persistRun();
    this.refreshHud();
    this.showBanner();
  }

  /** The result banner: in the bottom bar, never over the shelves. */
  showBanner() {
    this.bannerC?.destroy();
    this.tutT?.destroy();
    this.hand?.destroy();
    const { W, H, ui: u, portrait } = layout;
    const c = this.add.container(0, 0);
    this.bannerC = c;
    const won = this.over === 'won';
    const side = layout.side;
    const bx = side ? W - side + 6 * u : 8 * u;
    const bwid = side ? side - 12 * u : W - 16 * u;
    const bh = side ? H - layout.top - 12 * u : layout.bottom - 8 * u;
    const y0 = side ? layout.top + 6 * u : H - layout.bottom + 4 * u;
    const bg = this.add.graphics();
    bg.fillStyle(won ? 0xfbf6ea : 0x2d3142, 0.97);
    bg.fillRoundedRect(bx, y0, bwid, bh, 18 * u);
    bg.lineStyle(4 * u, won ? 0xffc83d : 0xe2434b, 1);
    bg.strokeRoundedRect(bx, y0, bwid, bh, 18 * u);
    c.add(bg);
    const ink = won ? '#2d3142' : '#ffffff';
    let title, sub;
    const btns = [];
    const bH = tap(58 * u), fs = 24 * u;
    if (won) {
      title = this.mode === 'daily' ? 'Daily done!' : ['Tidy!', 'Neat!', 'Spotless!', 'So tidy!'][this.used % 4];
      sub = `${this.used} moves` + (this.earned < 3 ? ` · ★★★ in ${this.lv.par3}` : ' · perfect');
      if (this.mode === 'daily') {
        const st = getSave().daily.streak;
        sub += ` · streak ${st} day${st === 1 ? '' : 's'}`;
        btns.push(['Home', 'yellow', 'i_home', () => this.goMenu()]);
      } else {
        btns.push(['Replay', 'yellow', 'i_restart', () => this.scene.restart({ mode: 'level', level: this.levelN })]);
        btns.push(['Next', 'green', 'i_next', () => this.next()]);
      }
    } else {
      title = this.over === 'moves' ? 'Out of moves' : 'No moves left';
      sub = this.over === 'moves' ? 'Undo, restart, or get a few more moves.' : 'Nothing fits anywhere. Undo or restart.';
      btns.push([this.undos > 0 ? `Undo (${this.undos})` : 'Undo (AD)', 'blue', 'i_return', () => this.undo()]);
      btns.push(['Restart', 'yellow', 'i_restart', () => this.restart()]);
      if (this.over === 'moves' && !this.adMovesUsed) btns.push([`+${AD_MOVES} moves (AD)`, 'green', 'i_video', () => this.offerAd('moves')]);
    }
    const titleT = text(this, 0, 0, title, font(30 * u, 18), ink, { fontStyle: '700' });
    const subT = text(this, 0, 0, sub, font(17 * u, 12), ink, side ? { wordWrap: { width: bwid - 24 * u } } : {}).setAlpha(0.9);
    const stars = won ? starsRow(this, 0, 0, this.earned, 34 * u, 4 * u) : [];
    const buttons = btns.map(([l, col, ic, fn]) => button(this, 0, 0, l, fn, { width: side ? bwid - 28 * u : 150 * u, height: bH, color: col, icon: ic, size: fs }));
    c.add([titleT, subT, ...stars, ...buttons]);
    if (side) {
      // everything stacked in the right column, buttons at the bottom
      const cx = bx + bwid / 2;
      let yy = y0 + 18 * u + titleT.height / 2;
      for (const b of buttons) if (b.width > bwid - 12 * u) b.setScale((bwid - 12 * u) / b.width);
      titleT.setPosition(cx, yy);
      yy += titleT.height / 2 + 8 * u;
      if (stars.length) {
        stars.forEach((s, k) => s.setPosition(cx + (k - 1) * 38 * u, yy + 17 * u));
        yy += 42 * u;
      }
      subT.setOrigin(0.5, 0).setPosition(cx, yy);
      let by2 = y0 + bh - 14 * u - bH / 2;
      for (const b of [...buttons].reverse()) {
        b.setPosition(cx, by2);
        by2 -= bH + 10 * u;
      }
    } else {
    // two rows in portrait (text, then buttons); one row in landscape
    const bw = buttons.reduce((a, b) => a + b.width, 0) + 12 * u * (buttons.length - 1);
    const placeButtons = (right, y) => {
      let x = right - bw;
      for (const b of buttons) {
        b.setPosition(x + b.width / 2, y);
        x += b.width + 12 * u;
      }
    };
    if (portrait || bw + titleT.width + 260 * u > W) {
      const ty = y0 + bh * 0.24;
      const textW = titleT.width + (stars.length ? 140 * u : 0);
      titleT.setPosition(W / 2 - textW / 2 + titleT.width / 2, ty);
      stars.forEach((s, k) => s.setPosition(titleT.x + titleT.width / 2 + 34 * u + k * 38 * u, ty));
      subT.setPosition(W / 2, ty + titleT.height * 0.72);
      placeButtons(W / 2 + bw / 2, y0 + bh * 0.74);
    } else {
      const tx = 30 * u;
      titleT.setOrigin(0, 0.5).setPosition(tx, y0 + bh * 0.36);
      subT.setOrigin(0, 0.5).setPosition(tx, y0 + bh * 0.72);
      stars.forEach((s, k) => s.setPosition(tx + titleT.width + 40 * u + k * 38 * u, y0 + bh * 0.36));
      placeButtons(W - 26 * u, y0 + bh / 2);
    }
    }
    if (won && this.chapterDone && this.levelN < MAIN_LEVELS) this.toast(`Chapter ${chapterOf(this.levelN).id} done! Next: ${chapterOf(this.levelN + 1).name}.`, 3600);
    else if (won && this.unlockedTheme) this.toast(`New shelf theme unlocked: ${this.unlockedTheme.name}! Try it from the menu.`, 4200);
    else if (won && this.mode === 'level' && this.levelN === 3) this.toast('Earn stars to unlock new shelf themes.', 3600);
    c.setAlpha(0);
    c.y = 20 * u;
    this.tweens.add({ targets: c, alpha: 1, y: 0, duration: 260, ease: 'Back.easeOut' });
    this.refreshHud();
  }

  async next() {
    if (this.leaving) return;
    this.leaving = true;
    const n = this.levelN + 1;
    // a midgame ad only at this natural break after a win (never after a loss), from level FIRST_AD_LEVEL
    if (this.levelN >= FIRST_AD_LEVEL) {
      await cg.midgameAd({ onPause: () => this.game.pause(), onResume: () => this.game.resume() });
    }
    this.leaving = false;
    this.scene.restart({ mode: 'level', level: n });
  }

  goMenu() {
    this.scene.start('Menu');
  }

  openPause() {
    if (this.busy) return;
    this.select(null);
    this.scene.launch('Overlay', { kind: 'pause', data: { mode: this.mode, level: this.levelN } });
    this.scene.pause();
  }

  /** Dev only (window.cgDebug.next): the solver's best next move from here, or null. */
  debugNextMove() {
    const res = quickSolve(this.lv, this.stacks);
    return res.solved && res.moves.length ? res.moves[0] : null;
  }

  /** Dev only (window.cgDebug.win): finish the level with the solver's moves, then the normal win. */
  debugWin() {
    if (this.over || this.busy) return 'not now';
    const res = quickSolve(this.lv, this.stacks);
    if (!res.solved) return 'unsolvable from here';
    for (const [i, j] of res.moves) {
      this.history.push({ i, j, n: applyMove(this.lv, this.stacks, i, j) });
      this.hidden = revealTops(this.stacks, this.hidden);
    }
    this.doneTypes = completedTypes(this.lv, this.stacks);
    this.draw();
    this.win();
    return `won in ${this.used} moves`;
  }
}
