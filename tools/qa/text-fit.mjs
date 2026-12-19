#!/usr/bin/env node
// Every tip and toast the game can show, at its longest, checked against its box at the QA sizes:
// the text must stay inside its banner and the banner inside the screen, and a banner may take at
// most 2 lines (1 on desktop for the level tips). Silent (muted Chrome).
//   npm run build && node tools/qa/text-fit.mjs [--shots DIR]
import { launch, serve, sleep } from './cdp.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const i = process.argv.indexOf('--shots');
const SHOTS = i > 0 ? process.argv[i + 1] : null;
const SIZES = [[1280, 720], [844, 390], [390, 844], [768, 1024]];
// the longest form of each message (long kind names, two-digit numbers)
const TOASTS = [
  '3★ takes 18 moves or fewer. Undos count.',
  'Locked: finish a stack of diamonds to open it.',
  'Finished stacks are locked in place.',
  'Only onto a matching item or an empty spot.',
  'Locked: finish a stack of diamonds first.',
  'That shelf is labelled for diamonds only.',
  'That stack is finished and locked.',
  'That spot is full.',
  'Nothing goes back on the conveyor.',
  'Hint used: 2★ at most this try.',
  'You peeked under a wrap: 2★ at most this try.',
  'Only 2 fit there, so the other 3 stayed behind.',
  'Undone moves still count for stars.',
  'Diamonds finish only on their label.',
  'Each kind finishes only on its own label.',
  'No hint found from here. Try a move or two first.',
  'Finishing takes 14 moves; you have 12. Try Undo.',
  'No hint to show here, so that one is saved for later.',
  "The ad didn't play. Nothing was added.",
  'Stars unlock new shelf themes.',
  'Diamonds finish on their own label.',
  'Padlocks opened!',
  'Hint: move 3 of 3',
  '+5 moves',
  'Sound is muted in the site settings.',
  'Can You Sort It? daily 2026-12-20: ★★☆ in 17 moves',
];
const TIPS = [
  'A run of the same kind moves together, as one move.',
  'Stack each kind together: 3 of a kind get a ribbon!',
  'It only goes onto the same kind, or an empty spot',
  'Click a stack to lift its top piece',
  'Now click the next stack',
];

const srv = await serve(path.join(ROOT, 'dist'), 8117);
const b = await launch({ port: 9352 });
let bad = 0;
try {
  for (const [w, h] of SIZES) {
    await b.size(w, h);
    await b.go('http://127.0.0.1:8117/index.html?muteAudio=true');
    await sleep(2500);
    await b.ev('cgDebug.level(3), 1');
    await sleep(1500);
    if (SHOTS) await b.shot(path.join(SHOTS, `l3-${w}x${h}.png`));
    const over = [], twoLine = [];
    for (const [el, list] of [['toast', TOASTS], ['tip', TIPS]]) {
      for (const text of list) {
        const r = await b.ev(`(() => {
          const el = document.getElementById(${JSON.stringify(el)});
          if (${JSON.stringify(el)} === 'tip') { el.textContent = ${JSON.stringify(text)}; el.classList.remove('hidden'); cgDebug.app.placeTips(); }
          else cgDebug.app.toast(${JSON.stringify(text)}, 60000);
          const box = el.getBoundingClientRect(), rg = document.createRange();
          rg.selectNodeContents(el);
          const tx = rg.getBoundingClientRect();
          const out = tx.bottom > box.bottom + 0.5 || tx.right > box.right + 0.5 || tx.left < box.left - 0.5 || tx.top < box.top - 0.5 || box.right > innerWidth + 0.5 || box.left < -0.5;
          if (${JSON.stringify(el)} === 'tip') el.classList.add('hidden');
          const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.25;
          const lines = Math.round(rg.getClientRects().length ? new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size : tx.height / lh);
          return { out, lines, box: [Math.round(box.width), Math.round(box.height)], tx: [Math.round(tx.width), Math.round(tx.height)] };
        })()`);
        if (r.out || r.lines > 2) over.push(`${el} "${text}": ${r.lines} lines, box ${r.box.join('x')}, text ${r.tx.join('x')}`);
        else if (r.lines > 1) twoLine.push(`${el} "${text.slice(0, 48)}"`);
      }
    }
    bad += over.length;
    console.log(`${w}x${h}: ${over.length ? `${over.length} overflow\n  ${over.join('\n  ')}` : `all ${TOASTS.length + TIPS.length} fit`}${twoLine.length ? `\n  2 lines: ${twoLine.join(' | ')}` : ''}`);
  }
  const errs = b.errors.filter((e) => !/favicon/.test(e));
  if (errs.length) console.log('console errors:', errs);
} finally {
  b.close();
  srv.close();
}
process.exit(bad ? 1 : 0);
