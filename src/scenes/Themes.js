import Phaser from 'phaser';
import cg from '@cg';
import { layout, updateLayout, tap, font } from '../layout.js';
import { getSave, persist } from '../save.js';
import { totalStars } from '../save-schema.js';
import { THEMES, currentTheme, buildSwatch, buildThemeTextures } from '../theme.js';
import { button, iconButton, text, enableScroll, CARD } from '../ui.js';
import { sfx } from '../sound.js';
import { drawRoom } from './room.js';

// Themes: six shelf styles, unlocked by total stars. Purely cosmetic.
export class ThemesScene extends Phaser.Scene {
  constructor() {
    super('Themes');
  }

  create() {
    cg.gameplayStop();
    for (const t of THEMES) buildSwatch(this, t);
    buildThemeTextures(this, currentTheme());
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
    drawRoom(this, t, null, { floor: false }).setScrollFactor(0);
    const s = getSave();
    const have = totalStars(s);
    const bs = tap(56 * u);
    iconButton(this, 16 * u + bs / 2, 16 * u + bs / 2, 'i_home', () => this.scene.start('Menu'), { size: bs, color: 'blue' }).setScrollFactor(0).setDepth(10);
    let y = 16 * u + bs / 2;
    text(this, W / 2, y, 'Shelf themes', font(40, 22), ink, { fontStyle: '700' });
    y += bs / 2 + 14;
    text(this, W / 2, y, `You have ★ ${have}. Earn stars to unlock more.`, font(22, 15), ink);
    y += 40;
    const cols = W > 1000 ? 3 : 2;
    const cw = Math.min(330, (W - 40 - (cols - 1) * 20) / cols);
    const chh = cw * 0.95;
    THEMES.forEach((th, k) => {
      const r = Math.floor(k / cols), c = k % cols;
      const x = W / 2 + (c - (cols - 1) / 2) * (cw + 20);
      const yy = y + r * (chh + 20) + chh / 2;
      this.card(x, yy, cw, chh, th, have >= th.stars, s.theme === th.id);
    });
    y += Math.ceil(THEMES.length / cols) * (chh + 20) + 20;
    enableScroll(this, y);
  }

  card(x, y, w, h, th, open, inUse) {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(x - w / 2 + 3, y - h / 2 + 6, w, h, 20);
    g.fillStyle(CARD, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 20);
    if (inUse) {
      g.lineStyle(5, 0x23a26d, 1);
      g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 20);
    }
    const sw = w * 0.84;
    const img = this.add.image(x, y - h * 0.16, `swatch_${th.id}`).setDisplaySize(sw, sw * (170 / 240) * 0.9);
    if (!open) img.setAlpha(0.45);
    text(this, x, y + h * 0.2, th.name, font(Math.min(28, w / 10), 15), '#2d3142', { fontStyle: '700' });
    const label = inUse ? 'In use' : open ? 'Use' : `★ ${th.stars} needed`;
    const b = button(this, x, y + h * 0.37, label, () => {
      if (!open || inUse || this.dragScroll) return;
      getSave().theme = th.id;
      persist();
      buildThemeTextures(this, th);
      sfx(this, 'star', { volume: 0.6 });
      this.build();
    }, { width: w * 0.7, height: 54, size: 22, color: inUse ? 'grey' : open ? 'green' : 'grey', icon: inUse ? 'i_checkmark' : open ? null : 'i_locked' });
    if (!open) b.setEnabled(false);
  }
}
