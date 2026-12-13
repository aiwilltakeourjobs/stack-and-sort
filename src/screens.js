// screens.js: menu, levels, themes and the modal sheets (pause, settings, chapter intro, ad offer).
import { DAILY_UNLOCK } from './config.js';
import { getSave, persist } from './save.js';
import { nextLevel, totalStars, starsOf, liveStreak, isOpen, levelsDone } from './save-schema.js';
import { todayKey, MAIN_LEVELS, getLevel } from './logic/levels.js';
import { CHAPTERS } from './logic/plan.js';
import { THEMES, themeById, KIND_CSS, KINDS } from './three/kit.js';
import { themePreview } from './three/preview.js';
import { icon, star, stars as starsHtml } from './icons.js';
import { isMuted, isSiteMuted, musicOn, toggleMusic, toggleSound, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export function createScreens(app) {
  // ---------------------------------------------------------------- menu
  function showMenu() {
    const s = getSave();
    $('menu-stars').innerHTML = `${star(true)} ${totalStars(s)} / ${MAIN_LEVELS * 3}`;
    const n = nextLevel(s);
    const resuming = s.run && s.run.id === `L${n}` && s.run.moves.length;
    $('play-lab').textContent = n > MAIN_LEVELS ? `Bonus level ${n}` : resuming ? `Continue level ${n}` : s.stars.length ? `Play level ${n}` : 'Play';
    const today = todayKey();
    const open = starsOf(s, DAILY_UNLOCK) > 0;
    const done = !!s.daily.stars[today];
    const streak = liveStreak(s, today);
    $('daily-lab').textContent = !open ? `Daily puzzle (after level ${DAILY_UNLOCK})` : done ? `Daily done · streak ${streak}` : streak ? `Daily puzzle · streak ${streak}` : 'Daily puzzle';
    $('b-daily').disabled = !open;
    $('b-daily').querySelector('.i').innerHTML = icon(open ? 'calendar' : 'lock');
    // the next level's shelf, behind the card
    app.board.build(getLevel(n), getLevel(n).stacks, getLevel(n).hidden, app.area());
  }
  $('b-play').onclick = () => app.go('game', { mode: 'level', level: nextLevel(getSave()) });
  $('b-daily').onclick = () => app.go('game', { mode: 'daily', date: todayKey() });
  $('b-levels').onclick = () => app.go('levels');
  $('b-themes').onclick = () => app.go('themes');
  $('b-settings').onclick = () => app.modal('settings');
  for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => app.go('menu');

  // ---------------------------------------------------------------- levels
  function showLevels() {
    const s = getSave();
    $('levels-stars').innerHTML = `${star(true)} ${totalStars(s)} / ${MAIN_LEVELS * 3}`;
    const cur = nextLevel(s);
    const body = $('levels-body');
    body.replaceChildren();
    let curEl = null;
    for (const ch of CHAPTERS) {
      const first = ch.from, count = ch.to - ch.from + 1;
      let got = 0;
      for (let n = first; n < first + count; n++) got += starsOf(s, n);
      const sec = document.createElement('div');
      sec.className = 'chapter';
      sec.innerHTML = `<h3>${ch.id}. ${ch.name} <small>${got} / ${count * 3} stars</small></h3><p>${ch.intro}</p>`;
      const grid = document.createElement('div');
      grid.className = 'lv-grid';
      for (let n = first; n < first + count; n++) {
        const b = document.createElement('button');
        const open = isOpen(s, n);
        const st = starsOf(s, n);
        b.className = 'tag lv' + (!open ? ' locked' : n === cur ? ' cur' : st ? ' done' : '');
        b.innerHTML = open ? `<span>${n}</span><span class="st">${starsHtml(st)}</span>` : `${icon('lock')}<span class="st">${n}</span>`;
        b.setAttribute('aria-label', open ? `Level ${n}, ${st} stars` : `Level ${n}, locked`);
        b.disabled = !open;
        b.onclick = () => app.go('game', { mode: 'level', level: n });
        grid.append(b);
        if (n === Math.min(cur, MAIN_LEVELS)) curEl = sec;
      }
      sec.append(grid);
      body.append(sec);
    }
    const allDone = levelsDone(s) >= MAIN_LEVELS;
    const bonusN = MAIN_LEVELS + 1 + s.bonus;
    const wrap = document.createElement('div');
    wrap.className = 'bonus';
    const b = document.createElement('button');
    b.className = 'tag big' + (allDone ? ' gold' : '');
    b.innerHTML = `${icon(allDone ? 'next' : 'lock')}<span class="lab">${allDone ? `Bonus level ${bonusN}` : 'Bonus levels: finish all 60'}</span>`;
    b.disabled = !allDone;
    b.onclick = () => app.go('game', { mode: 'level', level: bonusN });
    wrap.append(b);
    body.append(wrap);
    body.scrollTop = 0;
    if (curEl && curEl !== body.firstChild) requestAnimationFrame(() => (body.scrollTop = curEl.offsetTop - body.offsetTop - 8));
  }

  // ---------------------------------------------------------------- themes
  function showThemes() {
    const s = getSave();
    const have = totalStars(s);
    $('themes-stars').innerHTML = `${star(true)} ${have}`;
    const body = $('themes-body');
    const grid = document.createElement('div');
    grid.className = 'th-grid';
    for (const t of THEMES) {
      const open = have >= t.stars;
      const sel = s.theme === t.id || (!THEMES.some((x) => x.id === s.theme) && t.id === 'clay');
      const b = document.createElement('button');
      b.className = 'tag th' + (sel ? ' sel' : '') + (open ? '' : ' locked');
      let pic = '';
      try {
        pic = themePreview(app.world, t);
      } catch (e) {
        console.warn('[themes] preview failed', e); // the swatch colour still shows
      }
      const finish = { clay: 'Matte clay', gloss: 'Glossy glaze', grain: 'Wood grain', felt: 'Soft felt', speckle: 'Speckled stone' }[t.finish] || '';
      b.innerHTML = `<span class="sw" style="background:${hex(t.wall)}">${pic ? `<img src="${pic}" alt="" draggable="false">` : ''}${open ? '' : `<span class="lk">${icon('lock')} ${t.stars}</span>`}</span>
        <span class="nm"><span>${t.name}<small>${t.id === 'kiln' ? 'Night room, glowing emblems' : finish}</small></span><span>${sel ? icon('check') : ''}</span></span>`;
      b.setAttribute('aria-label', open ? `${t.name} theme${sel ? ', selected' : ''}` : `${t.name} theme, needs ${t.stars} stars`);
      b.onclick = () => {
        if (!open) {
          sfx('error', 0.35);
          app.toast(`${t.name} opens at ${t.stars} stars. You have ${have}.`);
          return;
        }
        s.theme = t.id;
        persist();
        sfx('click', 0.5);
        app.applyTheme();
        showThemes();
      };
      grid.append(b);
    }
    body.replaceChildren(grid);
  }

  // ---------------------------------------------------------------- modal sheets
  let onClose = null;
  function close(after) {
    $('modal').classList.add('hidden');
    $('sheet').replaceChildren();
    const f = onClose;
    onClose = null;
    app.modalOpen = null;
    f?.();
    after?.();
    app.syncGameplay(); // after the follow-up: "Watch ad" marks the ad pending first
  }
  const btn = (label, cls, ic, fn) => {
    const b = document.createElement('button');
    b.className = `tag ${cls}`;
    b.innerHTML = `${ic ? icon(ic) : ''}<span class="lab">${label}</span>`;
    b.onclick = fn;
    return b;
  };
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.innerHTML = html;
    return e;
  };
  function toggles() {
    const sound = btn('Sound', 'toggle', null, () => {
      if (isSiteMuted()) return app.toast('Sound is muted in the site settings.');
      toggleSound();
      paint();
    });
    const music = btn('Music', 'toggle', null, () => {
      toggleMusic();
      paint();
    });
    const paint = () => {
      const site = isSiteMuted();
      sound.classList.toggle('off', isMuted());
      sound.innerHTML = `${icon(isMuted() ? 'soundOff' : 'soundOn')}<span class="lab">Sound</span><b>${site ? 'OFF (site)' : isMuted() ? 'OFF' : 'ON'}</b>`;
      music.classList.toggle('off', !musicOn());
      music.innerHTML = `${icon('music')}<span class="lab">Music</span><b>${musicOn() ? 'ON' : 'OFF'}</b>`;
      app.syncSoundButtons();
    };
    paint();
    return [sound, music];
  }

  function a11yToggles() {
    const s = getSave();
    const make = (key, label, ic) => {
      const b = btn(label, 'toggle', null, () => {
        s.a11y[key] = !s.a11y[key];
        persist();
        app.applyA11y();
        paint();
      });
      const paint = () => {
        b.classList.toggle('off', !s.a11y[key]);
        b.innerHTML = `${icon(ic)}<span class="lab">${label}</span><b>${s.a11y[key] ? 'ON' : 'OFF'}</b>`;
        b.setAttribute('aria-pressed', String(s.a11y[key]));
      };
      paint();
      return b;
    };
    return [make('cb', 'Colour-blind colours', 'eye'), make('contrast', 'High contrast', 'contrast'), make('still', 'Reduced motion', 'still')];
  }

  function modal(kind, data = {}) {
    const sheet = $('sheet');
    const parts = [];
    onClose = data.onClose || null;
    if (kind === 'pause') {
      parts.push(el('h2', '', 'Paused'));
      parts.push(btn('Resume', 'gold big', 'play', () => close()));
      parts.push(btn('Restart level', '', 'restart', () => close(() => app.game.restart())));
      const row = el('div', 'row', '');
      row.append(btn('Levels', '', 'grid', () => close(() => app.go('levels'))), btn('Menu', '', 'home', () => close(() => app.go('menu'))));
      parts.push(row, ...toggles());
    } else if (kind === 'settings') {
      parts.push(el('h2', '', 'Settings'), ...toggles(), el('p', 'kicker', 'Accessibility'), ...a11yToggles(), btn('Done', 'gold', 'check', () => close()));
    } else if (kind === 'intro') {
      const list = data.chapters || [data.chapter];
      if (data.daily) {
        parts.push(el('p', 'kicker', "New in today's puzzle"), el('h2', '', list.map((c) => c.name).join(' & ')));
        for (const c of list) parts.push(el('div', 'demo', introDemo(c.mechanic)), el('p', '', c.intro));
      } else {
        const ch = list[0];
        parts.push(el('p', 'kicker', `Chapter ${ch.id} · new`), el('h2', '', ch.name), el('p', '', ch.intro));
        parts.push(el('div', 'demo', introDemo(ch.mechanic)));
      }
      parts.push(btn('Got it', 'gold big', 'check', () => close()));
    } else if (kind === 'ad') {
      parts.push(el('h2', '', `Watch a short ad for ${data.label.replace(/ (\S+)$/, '&nbsp;$1')}?`), el('p', '', data.why));
      const row = el('div', 'row', '');
      row.append(btn('No thanks', '', null, () => close()), btn('Watch ad', 'green', 'ad', () => close(data.onWatch)));
      parts.push(row);
      onClose = null;
    }
    sheet.replaceChildren(...parts);
    $('modal').classList.remove('hidden');
    app.modalOpen = kind;
    app.syncGameplay();
    setTimeout(() => sheet.querySelector('button')?.focus({ preventScroll: true }), 30);
  }

  function introDemo(mech) {
    const chip = (k, txt = '') => `<span class="chip" style="background:${KIND_CSS[k]}">${txt}</span>`;
    if (mech === 'tag') return `${chip(3, KINDS[3].name)}`;
    if (mech === 'hidden') return `<span class="chip" style="background:#c9a26b;color:#5a3f22">?</span>`;
    if (mech === 'lock') return `${icon('lock')}${chip(5, KINDS[5].name)}`;
    if (mech === 'belt') return `${icon('back')}${chip(1)}${chip(4)}${chip(2)}`;
    if (mech === 'cubby') return `${chip(6)}`;
    return '';
  }

  $('modal').addEventListener('pointerdown', (e) => {
    if (e.target === $('modal') && app.modalOpen !== 'intro') close();
  });

  return {
    showMenu,
    showLevels,
    showThemes,
    modal,
    closeModal: () => close(),
    theme: () => themeById(getSave().theme),
  };
}
