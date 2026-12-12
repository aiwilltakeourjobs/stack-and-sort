import Phaser from 'phaser';
import { blocker, button, card, text, vstack, settingsRows } from '../ui.js';
import { layout, updateLayout, font } from '../layout.js';
import { IW, IH } from '../theme.js';
import { sfx } from '../sound.js';

// Overlay: modal cards on top of Game (pause, a new chapter's intro, "watch an ad for…?")
// or Menu (settings). The scene underneath is paused while a card is open; Game's pause
// event calls cg.gameplayStop and its resume event cg.gameplayStart.
export class OverlayScene extends Phaser.Scene {
  constructor() {
    super('Overlay');
  }

  init({ kind, data, from = 'Game' }) {
    this.kind = kind;
    this.info = data || {};
    this.from = from;
    this.leaving = false;
  }

  create() {
    this.under = this.scene.get(this.from);
    this.events.once('shutdown', () => this.input.keyboard?.removeAllListeners());
    const relayout = () => !this.leaving && this.scene.isActive() && this.build();
    this.game.events.on('relayout', relayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', relayout));
    this.input.keyboard?.on('keydown-ESC', () => this.kind !== 'intro' && this.close());
    this.build();
  }

  build() {
    updateLayout(this);
    this.children.removeAll(true);
    this.cameras.main.setScroll(0, 0);
    blocker(this, 0.55);
    if (this.kind === 'pause') this.buildPause();
    else if (this.kind === 'intro') this.buildIntro();
    else if (this.kind === 'ad') this.buildAd();
    else if (this.kind === 'settings') this.buildSettings();
  }

  close(then) {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.stop();
    this.scene.resume(this.from);
    then?.();
  }

  /** Leave the Game for another scene (Menu, Levels). */
  goTo(key, data) {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.stop(this.from);
    this.scene.stop();
    this.scene.start(key, data);
  }

  w() {
    return Math.min(560, layout.W - 60);
  }

  buildPause() {
    const w = this.w();
    const bw = w - 40;
    const rows = [
      text(this, 0, 0, 'Paused', font(40, 22), '#2d3142', { fontStyle: '700' }),
      button(this, 0, 0, 'Resume', () => this.close(), { width: bw, color: 'green', icon: 'i_next' }),
      button(this, 0, 0, 'Restart level', () => this.close(() => this.under.restart()), { width: bw, color: 'yellow', icon: 'i_restart' }),
      button(this, 0, 0, 'Levels', () => this.goTo('Levels'), { width: bw, color: 'blue', icon: 'i_menuGrid' }),
      button(this, 0, 0, 'Main menu', () => this.goTo('Menu'), { width: bw, color: 'blue', icon: 'i_home' }),
      8,
      ...settingsRows(this, bw, { onChange: () => this.under.spk?.sync?.() }),
    ];
    if (this.info.mode === 'daily') rows.splice(3, 1);
    card(this, vstack(this, rows, { gap: 14 }), { minW: w, scroll: true });
  }

  buildSettings() {
    const w = this.w();
    const bw = w - 40;
    card(this, vstack(this, [
      text(this, 0, 0, 'Settings', font(40, 22), '#2d3142', { fontStyle: '700' }),
      ...settingsRows(this, bw, { onChange: () => this.under.syncSound?.() }),
      8,
      button(this, 0, 0, 'Done', () => this.close(), { width: bw * 0.6, color: 'green', icon: 'i_checkmark' }),
    ], { gap: 14 }), { minW: w, scroll: true });
  }

  buildIntro() {
    const ch = this.info.chapter;
    const theme = this.info.theme;
    const w = this.w();
    const pic = this.add.container(0, 0);
    const ih = 52, iw = (ih * IW) / IH;
    const art = {
      tag: () => [this.add.image(0, 0, `it_${theme}_3`).setDisplaySize(iw, ih), this.add.image(0, ih * 0.9, 'em_3').setDisplaySize(ih * 0.8, ih * 0.8)],
      hidden: () => [this.add.image(0, 0, `wrap_${theme}`).setDisplaySize(iw, ih), text(this, 0, -2, '?', 28, '#8a6236', { fontStyle: '700' }), this.add.image(0, -ih * 0.9, `it_${theme}_5`).setDisplaySize(iw, ih)],
      lock: () => [this.add.image(0, 0, 'padlock').setDisplaySize(ih * 1.4, ih * 1.65), this.add.image(0, ih * 0.3, 'em_0').setDisplaySize(ih * 0.7, ih * 0.7)],
      belt: () => [0, 1, 2].map((k) => this.add.image((k - 1) * iw * 0.85, 0, `it_${theme}_${[1, 4, 6][k]}`).setDisplaySize(iw * (k ? 0.8 : 1), ih * (k ? 0.8 : 1)).setAlpha(k ? 0.75 : 1)),
      cubby: () => [this.add.image(0, 0, `it_${theme}_7`).setDisplaySize(iw, ih), this.add.rectangle(0, ih * 0.62, iw * 1.3, 10, 0x9b6a43)],
    }[ch.mechanic];
    if (art) pic.add(art());
    pic.setSize(iw * 2.6, ih * 2.4);
    card(this, vstack(this, [
      text(this, 0, 0, `Chapter ${ch.id}`, font(22, 15), '#6b7080', { fontStyle: '700' }),
      text(this, 0, 0, ch.name, font(42, 22), '#2d3142', { fontStyle: '700' }),
      pic,
      text(this, 0, 0, ch.intro, font(26, 16), '#2d3142', { wordWrap: { width: w - 60 } }),
      button(this, 0, 0, 'Got it', () => this.close(() => this.under.startPlay()), { width: 260, color: 'green', icon: 'i_checkmark' }),
    ], { gap: 18 }), { minW: w });
    sfx(this, 'twist', { volume: 0.5 });
  }

  buildAd() {
    const w = this.w();
    const { what, label } = this.info;
    const why = {
      undo: 'You have used your free undos for this try.',
      hint: 'Hints show the best next move from where you are.',
      moves: 'Keep going from right here, with a few more moves.',
    }[what];
    card(this, vstack(this, [
      text(this, 0, 0, `Watch a short ad for ${label}?`, font(32, 20), '#2d3142', { fontStyle: '700', wordWrap: { width: w - 60 } }),
      text(this, 0, 0, why, font(22, 15), '#4a5068', { wordWrap: { width: w - 60 } }),
      [
        button(this, 0, 0, 'No thanks', () => this.close(), { width: 200, color: 'grey' }),
        button(this, 0, 0, 'Watch ad', () => this.close(() => this.under.watchAd(what)), { width: 220, color: 'green', icon: 'i_video' }),
      ],
    ], { gap: 20 }), { minW: w });
  }
}

