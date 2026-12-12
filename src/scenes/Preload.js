import Phaser from 'phaser';
import cg from '@cg';
import { text } from '../ui.js';
import { TITLE } from '../config.js';
import { buildThemeTextures, buildUiTextures } from '../theme.js';
import { getSave } from '../save.js';
import { syncMusic } from '../sound.js';
import { nextLevel } from '../save-schema.js';

const SOUNDS = ['place1', 'place2', 'place3', 'slide', 'click', 'error', 'star', 'aim', 'win', 'lose', 'twist', 'bosswin', 'tie', 'tie2'];
const ICONS = ['pause', 'audioOn', 'audioOff', 'musicOn', 'musicOff', 'return', 'question', 'home', 'menuGrid', 'locked', 'unlocked', 'next', 'checkmark', 'gear', 'trophy', 'video', 'rewind'];

// Preload: every asset (under 1 MB) with a progress bar, inside cg.loadingStart/Stop.
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    cg.loadingStart();
    const { width, height } = this.scale;
    text(this, width / 2, height / 2 - 60, TITLE, 44, '#4a3322', { fontStyle: '700' });
    this.cameras.main.setBackgroundColor('#f3e6cf');
    this.add.rectangle(width / 2, height / 2 + 10, 408, 28).setStrokeStyle(3, 0x6f4527, 0.7);
    const bar = this.add.rectangle(width / 2 - 200, height / 2 + 10, 400, 20, 0x3fa45b).setOrigin(0, 0.5);
    bar.scaleX = 0;
    this.load.on('progress', (v) => (bar.scaleX = v));
    this.load.on('loaderror', (file) => console.error('Failed to load', file.key, file.src));

    this.load.setPath('assets/');
    for (const c of ['blue', 'green', 'yellow', 'grey']) this.load.image(`btn_${c}`, `ui/btn_${c}.png`);
    for (const c of ['blue', 'yellow', 'grey']) this.load.image(`round_${c}`, `ui/round_${c}.png`);
    for (const k of ICONS) this.load.image(`i_${k}`, `icons/${k}.png`);
    for (const k of ['sparkle', 'dot', 'ring']) this.load.image(`fx_${k}`, `fx/${k}.png`);
    for (const k of SOUNDS) this.load.audio(k, [`audio/${k}.ogg`, `audio/${k}.m4a`]);
    this.load.audio('music', 'music/calm-loop.mp3');
  }

  create() {
    buildUiTextures(this);
    buildThemeTextures(this);
    cg.loadingStop();
    syncMusic();
    const first = this.registry.get('firstScene');
    if (first) return this.scene.start(first);
    const s = getSave();
    // dev only: ?level=N or ?daily=YYYY-MM-DD jumps straight there (not in the production build)
    const q = new URLSearchParams(location.search);
    if (import.meta.env.DEV && q.get('level')) return this.scene.start('Game', { mode: 'level', level: +q.get('level') });
    if (import.meta.env.DEV && q.get('daily')) return this.scene.start('Game', { mode: 'daily', date: q.get('daily') });
    // New players land straight in level 1 (one click from the portal to playing).
    if (!s.stars.length && !(s.run && s.run.moves.length)) this.scene.start('Game', { mode: 'level', level: 1 });
    else if (s.run && s.run.moves.length) {
      // pick up the level that was left half-done
      const id = s.run.id;
      if (id[0] === 'D') this.scene.start('Game', { mode: 'daily', date: id.slice(1) });
      else this.scene.start('Game', { mode: 'level', level: +id.slice(1) || nextLevel(s) });
    } else this.scene.start('Menu');
  }
}
