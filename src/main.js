// main.js: init the CrazyGames layer, then start Phaser.
//
// Scenes: Boot -> Preload -> (first visit) Game level 1   (returning) Menu / the level left half-done
//   Game     one level: shelves, HUD, banners (cg.gameplayStart/Stop, midgame + rewarded ads)
//   Overlay  pause, chapter intros, "watch an ad for…?", settings
//   Menu, Levels, Themes
// Resize / rotation: the canvas takes the viewport's shape and every running scene redraws
// itself from its state on the 'relayout' game event, so nothing restarts mid-level.
import Phaser from 'phaser';
import cg from '@cg';
import { GAME_ID } from './config.js';
import { sizeFor } from './layout.js';
import { initSound } from './sound.js';
import { getSave } from './save.js';
import { BootScene } from './scenes/Boot.js';
import { PreloadScene } from './scenes/Preload.js';
import { MenuScene } from './scenes/Menu.js';
import { LevelsScene } from './scenes/Levels.js';
import { ThemesScene } from './scenes/Themes.js';
import { GameScene } from './scenes/Game.js';
import { OverlayScene } from './scenes/Overlay.js';
import './style.css';

async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  getSave(); // read the save once, after the SDK's Data module is ready

  const host = document.getElementById('game');
  const viewport = () => {
    const r = host.getBoundingClientRect();
    return sizeFor(r.width || window.innerWidth, r.height || window.innerHeight);
  };
  const start = viewport();

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#f3e6cf',
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: start.w,
      height: start.h,
    },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 2 },
    scene: [BootScene, PreloadScene, MenuScene, LevelsScene, ThemesScene, GameScene, OverlayScene],
  });
  initSound(game);

  let pending = 0;
  const onResize = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      const next = viewport();
      const s = game.scale;
      s.getParentBounds(); // re-measure now: Phaser would only do it on its next step, after our relayout
      if (Math.abs(next.w - s.width) > 2 || Math.abs(next.h - s.height) > 2) s.setGameSize(next.w, next.h);
      else s.refresh();
      game.events.emit('relayout');
    }, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  if (cg.env !== 'crazygames') {
    // dev / QA helpers, never on CrazyGames
    window.cgDebug = {
      cg,
      game,
      save: getSave,
      scene: () => game.scene.getScenes(true).map((s) => s.scene.key),
      /** Solve the current level by playing the solver's moves (instantly). */
      /** The solver's best next move [from, to] in the current level. */
      next: () => game.scene.getScene('Game')?.debugNextMove(),
      win() {
        const g = game.scene.getScene('Game');
        return g?.debugWin();
      },
    };
  }
  cg.hasAdblock().then((blocked) => blocked && console.info('Adblock detected; the game keeps working without ads.'));
}

boot();
