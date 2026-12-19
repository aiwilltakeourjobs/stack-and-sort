// main.js: boot, screens, layout and every CrazyGames hook.
//
// Screens: loading -> (first visit) level 1 | (a level left half-done) that level | menu.
// One Three.js world for everything: the menu shows the next level's shelf behind its card,
// the game screen frames the shelf between the HUD bars. All UI is HTML on top.
// gameplayStart only while a level is being played with no sheet open; ads pause the render.
// Resize / rotation: the bars reflow (CSS), the camera re-frames the shelf; nothing restarts.
import cg from '@cg';
import { GAME_ID } from './config.js';
import { getSave, freezeSave } from './save.js';
import { createWorld } from './three/world.js';
import { createBoard } from './three/board.js';
import { themeById } from './three/kit.js';
import { initAudio, loadAudio, onSoundChange, isMuted, isSiteMuted, toggleSound, syncMusic } from './audio.js';
import { icon } from './icons.js';
import { Game } from './game.js';
import { createScreens } from './screens.js';
import { getLevel, MAIN_LEVELS, todayKey } from './logic/levels.js';
import './style.css';

const $ = (id) => document.getElementById(id);

const app = {
  screen: 'loading',
  modalOpen: null,
  touch: window.matchMedia?.('(pointer: coarse)').matches ?? false,
  adPlaying: false,
};

// ---------------------------------------------------------------- layout
function layoutNow() {
  const r = $('stage').getBoundingClientRect();
  const W = r.width, H = r.height;
  const portrait = H > W * 1.05;
  const u = Math.min(1.25, Math.max(0.78, portrait ? W / 620 : Math.min(W, H * 1.6) / 1100));
  document.documentElement.style.setProperty('--u', u.toFixed(3));
  const side = !portrait && H < 560;
  document.body.classList.toggle('portrait', portrait);
  document.body.classList.toggle('side', side);
  app.W = W;
  app.H = H;
}

/** The part of the stage (CSS px) the shelf unit may use. */
function area() {
  const W = app.W, H = app.H;
  const m = Math.max(10, Math.min(W, H) * 0.025);
  const st = $('stage').getBoundingClientRect();
  const rel = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - st.left, y: r.top - st.top, w: r.width, h: r.height, b: r.bottom - st.top, r: r.right - st.left };
  };
  if (app.screen === 'game') {
    const top = rel($('topbar')).b + m * 0.6;
    const side = document.body.classList.contains('side');
    const dock = rel($('dock'));
    const tipH = 0; // the tutorial line sits over the cell headroom, so it needs no room of its own
    if (!$('results').classList.contains('hidden')) {
      const card = rel($('res-card'));
      // upright: the results card sits low, so frame the finished shelf in the space above it
      if (document.body.classList.contains('portrait')) return { x: m, y: top, w: W - 2 * m, h: Math.max(80, card.y - top - m) };
      // a phone on its side: the card is on the right, the shelf to its left
      if (side) return { x: m, y: top, w: Math.max(80, card.x - 2 * m), h: H - top - m };
    }
    if (side) return { x: m, y: top + tipH, w: dock.x - 2 * m + 6, h: H - top - tipH - m };
    const inner = dock.y + 10; // the dock has padding: count from its contents
    return { x: m, y: top + tipH, w: W - 2 * m, h: inner - top - tipH - m };
  }
  // menu (and the panels drawn over it)
  const card = rel($('menu-card'));
  if (document.body.classList.contains('portrait')) {
    const top = m + 64;
    return { x: m, y: top, w: W - 2 * m, h: card.y - top - m };
  }
  const top = m + 40;
  return { x: m * 2, y: top, w: card.x - 4 * m, h: H - top - m * 2 };
}

/** Re-frame the shelf for the current bars. glide: animate a small change (banner in/out). */
function refit(glide = false) {
  if (!app.board.level) return;
  app.board.relayout(area(), { glide });
  placeTips();
}

function placeTips() {
  const a = area();
  const tip = $('tip'), toast = $('toast');
  const st = $('stage').getBoundingClientRect();
  const topbarBottom = app.screen === 'game' ? $('topbar').getBoundingClientRect().bottom - st.top : 12;
  const cx = a.x + a.w / 2;
  tip.style.left = toast.style.left = `${cx}px`;
  // as wide as the board's area allows, centred on it, never past either screen edge
  const mw = Math.max(160, Math.min(640, a.w * 0.94, 2 * Math.min(cx, st.width - cx) - 16));
  tip.style.maxWidth = toast.style.maxWidth = `${mw}px`;
  tip.style.top = `${topbarBottom + 4}px`;
  toast.style.top = `${topbarBottom + 4 + (tip.classList.contains('hidden') ? 0 : tip.offsetHeight + 8)}px`;
  if (app.screen !== 'game') toast.style.top = `${Math.max(12, a.y)}px`;
}

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  placeTips();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

// ---------------------------------------------------------------- screens + gameplay
function show(screen) {
  app.screen = screen;
  const game = screen === 'game';
  $('topbar').classList.toggle('hidden', !game);
  $('dock').classList.toggle('hidden', !game);
  $('menu').classList.toggle('hidden', screen !== 'menu');
  $('levels').classList.toggle('hidden', screen !== 'levels');
  $('themes').classList.toggle('hidden', screen !== 'themes');
  $('loading').classList.toggle('hidden', screen !== 'loading');
  if (!game) {
    $('tip').classList.add('hidden');
    $('hand').classList.add('hidden');
  }
  syncGameplay();
}

function go(screen, data) {
  if (app.screen === 'game' && screen !== 'game') app.game.leave();
  $('toast').classList.add('hidden');
  if (screen === 'game') return app.game.start(data);
  if (app.screen === 'game' || app.screen === 'loading' || screen === 'menu') {
    show('menu');
    layoutNow();
    app.screens.showMenu();
  }
  if (screen === 'levels') app.screens.showLevels();
  if (screen === 'themes') app.screens.showThemes();
  show(screen);
}

function syncGameplay() {
  const on = app.screen === 'game' && !app.modalOpen && !app.adPlaying && !app.adPending && app.game?.playing;
  if (on) cg.gameplayStart();
  else cg.gameplayStop();
}

/** Confetti: paper scraps in the piece colours, falling over `host` (none with reduced motion). */
function confetti(host, n = 40, sides = false) {
  if (app.still || !host) return;
  const cols = ['#d2553f', '#6fa36b', '#e3b23c', '#5679b8', '#f5b8cf', '#8b5ba6', '#3aa6a0', '#ee8a3a'];
  const frag = document.createDocumentFragment();
  for (let k = 0; k < n; k++) {
    const c = document.createElement('i');
    c.className = 'cf';
    const x = Math.random() * 100;
    c.style.left = `${sides ? (x < 50 ? x * 0.36 : 82 + (x - 50) * 0.36) : x}%`; // sides: keep clear of the text
    c.style.background = cols[k % cols.length];
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty('--rot', `${(Math.random() - 0.5) * 900}deg`);
    c.style.animationDelay = `${Math.random() * 0.5}s`;
    c.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
    frag.append(c);
  }
  host.append(frag);
  setTimeout(() => host.querySelectorAll('.cf').forEach((c) => c.remove()), 3400);
}

/** A short pulse on a button (an undo was given back, say). */
function pulse(id) {
  const el = $(id);
  if (!el || app.still) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

/** Accessibility settings: colour-blind palette, high contrast, reduced motion. */
function applyA11y() {
  const a = getSave().a11y;
  app.still = a.still || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.toggle('still', app.still);
  document.body.classList.toggle('contrast', a.contrast);
  document.body.classList.toggle('cb', a.cb);
  app.board?.setOptions({ cb: a.cb, contrast: a.contrast, still: app.still });
  app.world?.setStill(app.still);
}

function applyTheme() {
  const t = themeById(getSave().theme);
  app.world.setTheme(t);
  app.board.setTheme(t);
  document.documentElement.style.setProperty('--bg', '#' + t.wall.toString(16).padStart(6, '0'));
  document.body.classList.toggle('night', t.id === 'kiln');
}

function syncSoundButtons() {
  for (const b of [$('b-sound'), $('b-sound2')]) {
    const off = isMuted();
    b.classList.toggle('off', off);
    b.querySelector('.i').innerHTML = icon(off ? 'soundOff' : 'soundOn');
    b.setAttribute('aria-label', isSiteMuted() ? 'Sound (muted by the site)' : off ? 'Sound off' : 'Sound on');
  }
}

// Ads: rendering stops while one plays (cg.js mutes audio); the UI hides.
app.adHooks = {
  onPause: () => {
    app.adPlaying = true;
    syncGameplay();
    app.world.stop();
    $('stage').classList.add('ad-hidden');
  },
  onResume: () => {
    app.adPlaying = false;
    $('stage').classList.remove('ad-hidden');
    app.world.start();
    app.world.invalidate();
    syncGameplay();
  },
};

app.lastAdAt = 0; // page start counts: no midgame ad in the first 3 minutes
app.winsSinceAd = 0;
app.adWatched = () => {
  app.lastAdAt = performance.now();
  app.winsSinceAd = 0;
};

Object.assign(app, { show, go, area, refit, layoutNow, placeTips, toast, syncGameplay, applyTheme, applyA11y, syncSoundButtons, confetti, pulse });
app.modal = (kind, data) => app.screens.modal(kind, data);

// ---------------------------------------------------------------- input
function bindInput() {
  const canvas = app.world.renderer.domElement;
  const pos = (e) => {
    const r = $('stage').getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const live = () => app.screen === 'game' && !app.modalOpen && !app.adPending && !app.adPlaying;
  canvas.addEventListener('pointerdown', (e) => {
    if (live()) app.game.pointerDown(...pos(e));
  });
  window.addEventListener('pointerup', (e) => {
    if (live()) app.game.pointerUp(...pos(e));
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (app.adPending || app.adPlaying) return;
    // No Escape anywhere: on CrazyGames it leaves fullscreen (a restricted key). Sheets close
    // with their own buttons, and the Menu button pauses.
    if (app.modalOpen) return;
    if (app.screen === 'game') app.game.onKey(e);
    else if (app.screen === 'menu' && e.key === 'Enter' && document.activeElement === document.body) $('b-play').click();
  });
  $('b-menu').onclick = () => (app.game.over === 'won' ? go('menu') : app.modal('pause'));
  for (const b of [$('b-sound'), $('b-sound2')]) {
    b.onclick = () => {
      if (isSiteMuted()) return toast('Sound is muted in the site settings.');
      toggleSound();
    };
  }
  let pending = 0;
  const onResize = () => {
    layoutNow();
    app.world.resize();
    refit();
    app.game.relayout();
    clearTimeout(pending);
    pending = setTimeout(() => {
      layoutNow();
      app.world.resize();
      refit();
      app.game.relayout();
    }, 150); // rotation: some browsers report the final size a moment later
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
}

// ---------------------------------------------------------------- boot
async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  cg.loadingStart();
  const save = getSave();
  const lowEnd = cg.isMobile || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;
  layoutNow();
  app.world = createWorld($('stage'), { lowEnd });
  app.board = createBoard(app.world);
  applyA11y();
  applyTheme();
  const bar = $('load-bar');
  await Promise.all([loadAudio((p) => (bar.style.width = `${Math.round(p * 100)}%`)), document.fonts?.load('700 20px "Space Grotesk"').catch(() => {})]);
  initAudio();
  app.screens = createScreens(app);
  app.game = new Game(app);
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
  onSoundChange(syncSoundButtons);
  bindInput();
  app.world.start();
  cg.loadingStop();

  // where to start
  const params = new URLSearchParams(location.search);
  const devLevel = import.meta.env.DEV ? parseInt(params.get('level'), 10) : NaN;
  const devDaily = import.meta.env.DEV ? params.get('daily') : null;
  const run = save.run;
  if (devLevel > 0) go('game', { mode: 'level', level: devLevel });
  else if (devDaily !== null) go('game', { mode: 'daily', date: devDaily || todayKey() });
  else if (run && run.moves.length && /^L\d+$/.test(run.id)) go('game', { mode: 'level', level: +run.id.slice(1) });
  else if (run && run.moves.length && run.id === `D${todayKey()}`) go('game', { mode: 'daily', date: todayKey() });
  else if (!save.stars.length) go('game', { mode: 'level', level: 1 }); // first visit: straight into play
  else go('menu');
  syncMusic();

  if (cg.env !== 'crazygames') {
    // dev / QA helpers, never on CrazyGames
    window.cgDebug = {
      cg,
      app,
      save: getSave,
      freezeSave,
      win: () => app.game.debugWin(),
      next: () => app.game.debugNextMove(),
      /** Play one move through the normal input path (spot indices). */
      move: (i, j) => {
        app.game.pressSpot(i);
        app.game.pressSpot(j);
      },
      level: (n) => go('game', { mode: 'level', level: n }),
      /** Run the render loop by hand for ms of real time (a hidden browser pane throttles rAF). */
      step(ms = 500) {
        const end = performance.now() + ms;
        while (performance.now() < end) {
          const t0 = performance.now();
          while (performance.now() - t0 < 16);
          app.world.step(performance.now());
        }
      },
      getLevel,
      MAIN_LEVELS,
    };
  }
}

boot();
