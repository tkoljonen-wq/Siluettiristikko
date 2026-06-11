// Testaa index.html:ään upotetun ratkaisijan (worker-koodin) Node.js:llä.
// Ajo: node test-solver.js
'use strict';
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/<script id="workerCode"[^>]*>([\s\S]*?)<\/script>/);
if (!m) { console.error('Worker-koodia ei löytynyt index.html:stä'); process.exit(1); }

let result = null;
global.self = global;
global.postMessage = function (d) { if (d.type === 'done') result = d; };
(0, eval)(m[1]);

function run(rows, cols, rowClues, colClues) {
  result = null;
  global.self.onmessage({ data: { rows, cols, rowClues, colClues } });
  return result;
}

function gridToStr(sol, R, C) {
  let out = '';
  for (let r = 0; r < R; r++) {
    let line = '';
    for (let c = 0; c < C; c++) line += sol[r * C + c] === 1 ? '#' : '.';
    out += line + '\n';
  }
  return out;
}

function cluesFromGrid(grid, R, C) {
  const rowClues = [], colClues = [];
  for (let r = 0; r < R; r++) {
    const runs = []; let run = 0;
    for (let c = 0; c < C; c++) {
      if (grid[r * C + c]) run++; else if (run) { runs.push(run); run = 0; }
    }
    if (run) runs.push(run);
    rowClues.push(runs);
  }
  for (let c = 0; c < C; c++) {
    const runs = []; let run = 0;
    for (let r = 0; r < R; r++) {
      if (grid[r * C + c]) run++; else if (run) { runs.push(run); run = 0; }
    }
    if (run) runs.push(run);
    colClues.push(runs);
  }
  return { rowClues, colClues };
}

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log('OK   ' + name);
  else { console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); failures++; }
}

// --- Testi 1: 5x5 kuvio, odotetaan yksikäsitteistä ratkaisua ---
// .#.#.
// #####
// #####
// .###.
// ..#..
{
  const rowClues = [[1, 1], [5], [5], [3], [1]];
  const colClues = [[2], [4], [4], [4], [2]];
  const r = run(5, 5, rowClues, colClues);
  check('5x5: status=unique', r.status === 'unique', 'status=' + r.status);
  check('5x5: verified', r.verified === true);
  const expected = '.#.#.\n#####\n#####\n.###.\n..#..\n';
  if (r.sols.length) {
    check('5x5: kuvio oikein', gridToStr(r.sols[0], 5, 5) === expected,
      '\n' + gridToStr(r.sols[0], 5, 5));
  }
}

// --- Testi 2: 2x2, kaksi ratkaisua (ei yksikäsitteinen) ---
{
  const r = run(2, 2, [[1], [1]], [[1], [1]]);
  check('2x2: status=multiple', r.status === 'multiple', 'status=' + r.status);
  check('2x2: 2 ratkaisua', r.sols.length === 2);
  check('2x2: verified', r.verified === true);
  if (r.sols.length === 2) {
    check('2x2: ratkaisut eri', gridToStr(r.sols[0], 2, 2) !== gridToStr(r.sols[1], 2, 2));
  }
}

// --- Testi 3: ristiriitainen ristikko, ei ratkaisua ---
{
  const r = run(2, 2, [[2], [2]], [[2], [1]]);
  check('ristiriita: status=none', r.status === 'none', 'status=' + r.status);
}

// --- Testi 4: tyhjä ristikko (kaikki vihjeet tyhjiä) ---
{
  const r = run(3, 3, [[], [], []], [[], [], []]);
  check('tyhjä: status=unique', r.status === 'unique', 'status=' + r.status);
  if (r.sols.length) check('tyhjä: kaikki valkoisia', r.sols[0].every(v => v === 0));
}

// --- Testi 5: täysi ristikko ---
{
  const r = run(3, 3, [[3], [3], [3]], [[3], [3], [3]]);
  check('täysi: status=unique', r.status === 'unique', 'status=' + r.status);
  if (r.sols.length) check('täysi: kaikki mustia', r.sols[0].every(v => v === 1));
}

// --- Testi 6: satunnaisia 25x25-ristikoita, ratkaisun on täsmättävä vihjeisiin ---
{
  let seed = 12345;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  for (let t = 0; t < 5; t++) {
    const R = 25, C = 25;
    const grid = [];
    for (let i = 0; i < R * C; i++) grid.push(rnd() < 0.55 ? 1 : 0);
    const { rowClues, colClues } = cluesFromGrid(grid, R, C);
    const t0 = Date.now();
    const r = run(R, C, rowClues, colClues);
    const ms = Date.now() - t0;
    check('satunnainen 25x25 #' + (t + 1) + ': ratkaisu löytyi (' + r.status + ', ' + ms + ' ms, ' +
      r.nodes + ' haaraa)', (r.status === 'unique' || r.status === 'multiple') && r.verified === true);
  }
}

// --- Testi 7: tunnettu 10x10 (sydän) ---
{
  const pic = [
    '..##..##..',
    '.####.####',
    '##########',
    '##########',
    '##########',
    '.########.',
    '..######..',
    '...####...',
    '....##....',
    '..........'
  ];
  const grid = [];
  for (const row of pic) for (const ch of row) grid.push(ch === '#' ? 1 : 0);
  const { rowClues, colClues } = cluesFromGrid(grid, 10, 10);
  const r = run(10, 10, rowClues, colClues);
  check('sydän 10x10: verified', r.verified === true && r.sols.length >= 1, 'status=' + r.status);
  if (r.status === 'unique') {
    check('sydän 10x10: kuvio oikein', gridToStr(r.sols[0], 10, 10).trim() === pic.join('\n'));
  } else {
    console.log('     (sydän ei ollut yksikäsitteinen: ' + r.status + ' — ratkaisu silti kelvollinen)');
  }
}

console.log(failures === 0 ? '\nKaikki testit läpäisty.' : '\n' + failures + ' testiä epäonnistui!');
process.exit(failures === 0 ? 0 : 1);
