import Phaser from 'phaser';
import cg from '@cg';
import { layout, updateLayout, tap, font } from '../layout.js';
import { getSave } from '../save.js';
import { isOpen, starsOf, nextLevel, levelsDone } from '../save-schema.js';
import { CHAPTERS } from '../logic/plan.js';
import { MAIN_LEVELS } from '../logic/levels.js';
import { currentTheme } from '../theme.js';
import { button, iconButton, text, enableScroll } from '../ui.js';
import { drawRoom } from './room.js';

// Levels: the six chapters (10 levels each) and the bonus levels. Scrolls when tall.
export class LevelsScene extends Phaser.Scene {
  constructor() {
    super('Levels');
  }

  create() {
    cg.gameplayStop();
    const relayout = () => this.scene.isActive() && this.build();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => {
      this.game.events.off('relayout', relayout);
      this.input.removeAllListeners();
    });
    this.build();
  }

  build() {
    updateLayout(this);
    this.input.removeAllListeners();
    this.children.removeAll(true);
    this.cameras.main.setScroll(0, 0);
    const { W, ui: u } = layout;
    const t = currentTheme();
    const ink = t.id === 'gems' ? '#ffffff' : t.ink;
    const room = drawRoom(this, t, null, { floor: false });
    room.setScrollFactor(0);
    const s = getSave();
    const bs = tap(56 * u);
    const back = iconButton(this, 16 * u + bs / 2, 16 * u + bs / 2, 'i_home', () => this.scene.start('Menu'), { size: bs, color: 'blue' });
    back.setScrollFactor(0).setDepth(10);
    let y = 16 * u + bs / 2;
    text(this, W / 2, y, 'Levels', font(40, 22), ink, { fontStyle: '700' });
    y += bs / 2 + 30;
    const cols = W >= 1100 ? 10 : 5;
    const rowsPer = 10 / cols;
    const heads = [];
    const tile = Math.min(Math.max(tap(96), 96), (W - 40 - (cols - 1) * 14) / cols, 120);
    const gap = Math.min(18, tile * 0.14);
    const cur = nextLevel(s);
    for (const ch of CHAPTERS) {
      const first = (ch.id - 1) * 10 + 1;
      let got = 0;
      for (let n = first; n < first + 10; n++) got += starsOf(s, n);
      heads.push(y);
      text(this, W / 2, y, `${ch.id} · ${ch.name}   ★ ${got}/30`, font(26, 16), ink, { fontStyle: '700' });
      y += 34;
      for (let k = 0; k < 10; k++) {
        const n = first + k;
        const r = Math.floor(k / cols), c = k % cols;
        const x = W / 2 + (c - (cols - 1) / 2) * (tile + gap);
        const yy = y + r * (tile + gap) + tile / 2;
        this.tile(x, yy, tile, n, isOpen(s, n), starsOf(s, n), n === cur);
      }
      y += rowsPer * (tile + gap) + 24;
    }
    // bonus levels: open once all 60 have a star
    const allDone = levelsDone(s) >= MAIN_LEVELS;
    const bonusN = MAIN_LEVELS + 1 + s.bonus;
    const b = button(this, W / 2, y + 30, allDone ? `Bonus level ${bonusN}` : 'Bonus levels: finish all 60', () => allDone && this.scene.start('Game', { mode: 'level', level: bonusN }), {
      width: Math.min(460, W - 40), color: allDone ? 'green' : 'grey', icon: allDone ? 'i_next' : 'i_locked',
    });
    if (!allDone) b.setEnabled(false);
    y += 100;
    enableScroll(this, y);
    // start scrolled so the current chapter is in view (chapter 1: the top, with the title)
    const chIdx = Math.min(5, Math.floor((Math.min(cur, MAIN_LEVELS) - 1) / 10));
    const cam = this.cameras.main;
    cam.scrollY = chIdx === 0 ? 0 : Math.max(0, Math.min(heads[chIdx] - 30, y - layout.H));
  }

  tile(x, y, size, n, open, stars, current) {
    const g = this.add.graphics();
    const col = !open ? 0xb9b2a3 : stars ? 0xfbf6ea : 0xffffff;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(x - size / 2 + 3, y - size / 2 + 6, size, size, 18);
    g.fillStyle(col, 1);
    g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 18);
    if (current) {
      g.lineStyle(5, 0x23a26d, 1);
      g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 18);
    }
    if (!open) {
      this.add.image(x, y, 'i_locked').setDisplaySize(size * 0.4, size * 0.4).setTint(0x6b6455);
      return;
    }
    text(this, x, y - size * 0.1, String(n), Math.round(size * 0.36), '#2d3142', { fontStyle: '700' });
    for (let k = 0; k < 3; k++) {
      this.add.image(x + (k - 1) * size * 0.24, y + size * 0.27, k < stars ? 'flatstar' : 'flatstar_empty').setDisplaySize(size * 0.22, size * 0.22);
    }
    const hit = this.add.zone(x, y, size, size).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (this.dragScroll) return;
      this.scene.start('Game', { mode: 'level', level: n });
    });
  }
}
