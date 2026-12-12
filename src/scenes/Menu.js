import Phaser from 'phaser';
import cg from '@cg';
import { TITLE, DAILY_UNLOCK } from '../config.js';
import { layout, updateLayout, tap, font } from '../layout.js';
import { getSave } from '../save.js';
import { nextLevel, totalStars, starsOf, liveStreak } from '../save-schema.js';
import { todayKey, MAIN_LEVELS } from '../logic/levels.js';
import { currentTheme, IW, IH } from '../theme.js';
import { button, hstack, iconButton, soundButton, text, vstack } from '../ui.js';
import { syncMusic } from '../sound.js';
import { drawRoom } from './room.js';

// Menu (returning players): Play, Daily, Levels, Themes, Settings.
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    cg.gameplayStop();
    syncMusic();
    const relayout = () => this.scene.isActive() && this.build();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    this.events.on('resume', () => this.build());
    this.build();
  }

  syncSound() {
    this.spk?.sync();
  }

  build() {
    updateLayout(this);
    this.children.removeAll(true);
    const { W, H, ui: u } = layout;
    const t = currentTheme();
    drawRoom(this, t);
    const s = getSave();
    const ink = t.id === 'gems' ? '#ffffff' : t.ink;
    const bs = tap(56 * u);
    this.spk = soundButton(this, W - 16 * u - bs / 2, 16 * u + bs / 2, bs, () => this.toast('Sound is muted by the site settings.'));
    iconButton(this, 16 * u + bs / 2, 16 * u + bs / 2, 'i_gear', () => this.openSettings(), { size: bs, color: 'blue' });
    // title: a small stack of items above the name
    const logo = this.add.container(0, 0);
    const lw = Math.min(W * 0.32, 230), lh = (lw * IH) / IW;
    [6, 3, 0].forEach((k, i) => logo.add(this.add.image((i - 1) * lw * 0.05, -i * lh * 0.9, `it_${t.id}_${k}`).setDisplaySize(lw, lh)));
    logo.setSize(lw, lh * 3);
    logo.list.forEach((o) => (o.y += lh));
    const title = text(this, 0, 0, TITLE, font(Math.min(84, W / 9), 30), ink, { fontStyle: '700', stroke: '#ffffff', strokeThickness: t.id === 'gems' ? 0 : 6 });
    const stars = totalStars(s);
    const sub = text(this, 0, 0, `★ ${stars} / ${MAIN_LEVELS * 3}`, font(26, 16), ink, { fontStyle: '700' });
    const bw = Math.min(420, W - 80);
    const n = nextLevel(s);
    const playLabel = n > MAIN_LEVELS ? `Bonus level ${n}` : s.stars.length || s.run ? `Play level ${n}` : 'Play';
    const play = button(this, 0, 0, playLabel, () => this.scene.start('Game', { mode: 'level', level: n }), { width: bw, height: 84, color: 'green', icon: 'i_next', size: 34 });
    const today = todayKey();
    const dailyOpen = starsOf(s, DAILY_UNLOCK) > 0;
    const doneToday = !!s.daily.stars[today];
    const streak = liveStreak(s, today);
    const dLabel = !dailyOpen ? `Daily puzzle (after level ${DAILY_UNLOCK})` : doneToday ? `Daily done ✓  streak ${streak}` : streak ? `Daily puzzle · streak ${streak}` : 'Daily puzzle';
    const daily = button(this, 0, 0, dLabel, () => dailyOpen && this.scene.start('Game', { mode: 'daily', date: today }), { width: bw, color: 'yellow', icon: dailyOpen ? 'i_calendar' : 'i_locked' });
    if (!dailyOpen) daily.setEnabled(false);
    const row = [
      button(this, 0, 0, 'Levels', () => this.scene.start('Levels'), { width: (bw - 16) / 2, color: 'blue', icon: 'i_menuGrid' }),
      button(this, 0, 0, 'Themes', () => this.scene.start('Themes'), { width: (bw - 16) / 2, color: 'blue', icon: 'i_shelf' }),
    ];
    const avail = H - 2 * (16 * u + bs);
    let stack = vstack(this, [logo, title, sub, 10, play, daily, row], { gap: 16 });
    if (W > H && stack.height * 0.85 > avail) {
      // short landscape (phones on their side): title on the left, buttons on the right, so the
      // buttons keep their full finger size
      stack.removeAll(false);
      stack.destroy();
      stack = hstack(this, [vstack(this, [logo, title, sub], { gap: 12 }), vstack(this, [play, daily, row], { gap: 16 })], 50);
    }
    stack.setScale(Math.min(1.3, avail / stack.height, (W - 30) / stack.width)); // tall phones: a little bigger
    stack.setPosition(W / 2, H / 2 + 10);
  }

  toast(msg) {
    const t = text(this, layout.W / 2, layout.H - 60, msg, font(20, 14), '#ffffff', { backgroundColor: '#2d3142', padding: { x: 14, y: 8 } });
    this.tweens.add({ targets: t, alpha: 0, delay: 2400, duration: 400, onComplete: () => t.destroy() });
  }

  openSettings() {
    this.scene.launch('Overlay', { kind: 'settings', from: 'Menu' });
    this.scene.pause();
  }
}
