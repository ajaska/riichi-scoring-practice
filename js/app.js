import { generateHand, DEFAULT_SETTINGS } from './generator.js';
import { basePoints, payments, TIERS } from './engine.js';
import { EAST, WIND_KANJI, WIND_EN, sortTiles, doraFromIndicator, tileName } from './tiles.js';
import { tileEl } from './render.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');

// ---------- persistent state ----------

const settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('rsp-settings') || '{}') };
const stats = { answered: 0, correct: 0, streak: 0, best: 0, ...JSON.parse(localStorage.getItem('rsp-stats') || '{}') };

function saveStats() { localStorage.setItem('rsp-stats', JSON.stringify(stats)); }
function renderStats() {
  $('stat-streak').textContent = stats.streak;
  $('stat-best').textContent = stats.best;
  $('stat-acc').textContent = stats.answered ? Math.round((100 * stats.correct) / stats.answered) + '%' : '–';
}

// ---------- problem state ----------

let problem = null;   // { ctx, result, redTiles }
let answered = false;
let selHan = null, selFu = null;

function newProblem() {
  problem = generateHand(settings);
  answered = false;
  selHan = null; selFu = null;
  renderProblem();
}

// ---------- rendering ----------

function chip(kanji, en, cls = '') {
  const d = document.createElement('div');
  d.className = 'chip ' + cls;
  d.innerHTML = `<span class="chip-k">${kanji}</span><span class="chip-e">${en}</span>`;
  return d;
}

function renderContext() {
  const { ctx } = problem;
  const bar = $('context-bar');
  bar.replaceChildren();

  bar.append(chip(WIND_KANJI[ctx.roundWind], `${WIND_EN[ctx.roundWind]} round`, 'wind'));
  const dealer = ctx.seatWind === EAST;
  bar.append(chip(WIND_KANJI[ctx.seatWind], `seat — ${dealer ? 'DEALER' : 'non-dealer'}`, dealer ? 'wind dealer' : 'wind'));
  bar.append(chip(ctx.isTsumo ? 'ツモ' : 'ロン', ctx.isTsumo ? 'tsumo' : 'ron', 'win'));
  if (ctx.riichi === 2) bar.append(chip('両立直', 'double riichi', 'riichi'));
  else if (ctx.riichi === 1) bar.append(chip('立直', 'riichi', 'riichi'));
  if (ctx.ippatsu) bar.append(chip('一発', 'ippatsu', 'riichi'));
  if (ctx.haitei) bar.append(chip('海底', 'haitei — last draw', 'rare'));
  if (ctx.houtei) bar.append(chip('河底', 'houtei — last discard', 'rare'));
  if (ctx.rinshan) bar.append(chip('嶺上', 'rinshan — win off kan draw', 'rare'));
  if (ctx.honba > 0) bar.append(chip(`${ctx.honba}本場`, `${ctx.honba} honba`, 'honba'));
}

function tileRow(label, tiles, redBudget) {
  const box = document.createElement('div');
  box.className = 'dora-group';
  const lab = document.createElement('span');
  lab.className = 'dora-label';
  lab.textContent = label;
  box.append(lab);
  for (const t of tiles) box.append(tileEl(t, { small: true, red: redBudget?.take(t) }));
  return box;
}

function renderDora() {
  const { ctx } = problem;
  const bar = $('dora-bar');
  bar.replaceChildren();
  bar.append(tileRow('ドラ表示 dora indicator', ctx.doraIndicators));
  if (ctx.riichi) bar.append(tileRow('裏ドラ表示 ura indicator', ctx.uraIndicators));
}

// hands out each red five exactly once across the rendered tiles
function redBudget(redTiles) {
  const pending = new Set(redTiles);
  return { take: (t) => (pending.has(t) ? (pending.delete(t), true) : false) };
}

function renderHand() {
  const { ctx, redTiles } = problem;
  const area = $('hand-area');
  area.replaceChildren();
  const red = redBudget(redTiles);

  // concealed minus one copy of the winning tile
  const concealed = [...sortTiles(ctx.concealed)];
  concealed.splice(concealed.indexOf(ctx.winTile), 1);

  const handBox = document.createElement('div');
  handBox.className = 'hand-tiles';
  for (const t of concealed) handBox.append(tileEl(t, { red: red.take(t) }));
  area.append(handBox);

  // melds
  if (ctx.melds.length) {
    const meldBox = document.createElement('div');
    meldBox.className = 'melds';
    for (const m of ctx.melds) {
      const g = document.createElement('div');
      g.className = 'meld';
      if (m.type === 'chi') {
        [m.tile, m.tile + 1, m.tile + 2].forEach((t, i) =>
          g.append(tileEl(t, { red: red.take(t), rotated: i === 2 })));
      } else if (m.type === 'pon') {
        for (let i = 0; i < 3; i++) g.append(tileEl(m.tile, { red: red.take(m.tile), rotated: i === 2 }));
      } else if (m.open) {
        for (let i = 0; i < 4; i++) g.append(tileEl(m.tile, { red: red.take(m.tile), rotated: i === 3 }));
      } else {
        g.append(tileEl(m.tile, { back: true }));
        g.append(tileEl(m.tile, { red: red.take(m.tile) }));
        g.append(tileEl(m.tile, { red: red.take(m.tile) }));
        g.append(tileEl(m.tile, { back: true }));
      }
      const lab = document.createElement('span');
      lab.className = 'meld-label';
      lab.textContent = m.type === 'kan' ? (m.open ? 'kan' : 'ankan') : m.type;
      g.append(lab);
      meldBox.append(g);
    }
    area.append(meldBox);
  }

  // winning tile
  const winBox = document.createElement('div');
  winBox.className = 'win-tile';
  winBox.append(tileEl(ctx.winTile, { red: red.take(ctx.winTile) }));
  const wl = document.createElement('span');
  wl.className = 'win-label';
  wl.textContent = ctx.isTsumo ? 'ツモ' : 'ロン';
  winBox.append(wl);
  area.append(winBox);
}

const FU_OPTIONS = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110];

function segButton(label, value) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'seg-btn';
  b.textContent = label;
  b.dataset.value = value;
  return b;
}

function renderAnswerForm() {
  const { ctx } = problem;
  const hanSeg = $('han-seg');
  hanSeg.replaceChildren();
  for (let h = 1; h <= 12; h++) hanSeg.append(segButton(h, h));
  hanSeg.append(segButton('13+', 13));
  hanSeg.append(segButton('役満', 'yakuman'));

  const fuSeg = $('fu-seg');
  fuSeg.replaceChildren();
  for (const f of FU_OPTIONS) fuSeg.append(segButton(f, f));

  const pts = $('points-inputs');
  pts.replaceChildren();
  const dealer = ctx.seatWind === EAST;
  const mk = (id, label) => {
    const w = document.createElement('label');
    w.className = 'pts-field';
    w.innerHTML = `<span>${label}</span>`;
    const inp = document.createElement('input');
    inp.type = 'text'; inp.inputMode = 'numeric'; inp.id = id;
    inp.placeholder = '0'; inp.maxLength = 6;
    w.append(inp);
    return w;
  };
  if (!ctx.isTsumo) pts.append(mk('pts-ron', dealer ? 'ron (dealer)' : 'ron'));
  else if (dealer) pts.append(mk('pts-each', 'from each'));
  else { pts.append(mk('pts-ko', '子 each non-dealer')); pts.append(mk('pts-oya', '親 dealer pays')); }

  $('fu-row').classList.remove('disabled');
  $('result').hidden = true;
  $('check-btn').disabled = false;
  $('answer-form').classList.remove('answered');
}

function renderProblem() {
  renderContext();
  renderDora();
  renderHand();
  renderAnswerForm();
  const card = $('problem-card');
  card.classList.remove('deal');
  void card.offsetWidth; // restart animation
  card.classList.add('deal');
  const first = document.querySelector('#points-inputs input');
  if (window.matchMedia('(pointer: fine)').matches) first?.focus();
}

// ---------- grading ----------

function userPoints() {
  const read = (id) => {
    const el = $(id);
    if (!el) return null;
    const v = parseInt(el.value.replace(/[,\s]/g, ''), 10);
    return Number.isFinite(v) ? v : NaN;
  };
  return { ron: read('pts-ron'), each: read('pts-each'), ko: read('pts-ko'), oya: read('pts-oya') };
}

function grade() {
  const { ctx, result } = problem;
  const pay = result.pay;
  const up = userPoints();

  let ptsOk;
  if (pay.type === 'ron') ptsOk = up.ron === pay.ron;
  else if (pay.type === 'tsumo-dealer') ptsOk = up.each === pay.each;
  else ptsOk = up.ko === pay.ko && up.oya === pay.oya;

  const isYakuman = result.tier === 'yakuman';
  let hanOk, fuOk, fuGraded;
  if (isYakuman) {
    hanOk = selHan === 'yakuman';
    fuOk = true; fuGraded = false;
  } else {
    const limit = result.tier !== null; // mangan and above: fu doesn't change the score
    fuGraded = !limit;
    hanOk = result.accepted.some((a) => (a.han >= 13 ? selHan === 13 : selHan === a.han));
    fuOk = !fuGraded || result.accepted.some(
      (a) => a.fu === selFu && (a.han >= 13 ? selHan === 13 : selHan === a.han)
    );
    // fu alone may also match a different accepted interpretation
    if (fuGraded && !fuOk) fuOk = result.accepted.some((a) => a.fu === selFu);
  }
  return { ptsOk, hanOk, fuOk, fuGraded, allOk: ptsOk && hanOk && fuOk };
}

function payText(pay, dealer) {
  if (pay.type === 'ron') return `${fmt(pay.ron)}`;
  if (pay.type === 'tsumo-dealer') return `${fmt(pay.each)} all`;
  return `${fmt(pay.ko)} / ${fmt(pay.oya)}`;
}

function tierLabel(result) {
  if (result.tier === 'yakuman') {
    const n = result.yakumanCount;
    return (n > 1 ? `${n}倍役満` : '役満') + ` · ${n > 1 ? n + 'x ' : ''}Yakuman`;
  }
  if (result.tier) {
    const t = TIERS[result.tier];
    return `${t.jp}${result.kiriage ? '（切り上げ）' : ''} · ${t.en}${result.kiriage ? ' (kiriage)' : ''}`;
  }
  return null;
}

function renderResult(g) {
  const { ctx, result } = problem;
  const res = $('result');
  res.hidden = false;

  const v = $('verdict');
  v.className = 'verdict ' + (g.allOk ? 'ok' : 'bad');
  v.innerHTML = g.allOk
    ? '<span class="big">正解</span> CORRECT'
    : '<span class="big">残念</span> NOT QUITE' +
      `<span class="marks">${mark('han', g.hanOk)}${g.fuGraded ? mark('fu', g.fuOk) : ''}${mark('points', g.ptsOk)}</span>`;

  // answer line
  const line = $('answer-line');
  const tier = tierLabel(result);
  if (result.tier === 'yakuman') {
    line.innerHTML = `<span class="tier gold">${tier}</span><span class="pts">${payText(result.pay)}</span>`;
  } else {
    const hf = `${result.han} 飜 ${result.fu} 符`;
    line.innerHTML =
      `<span class="hanfu">${hf}</span>` +
      (tier ? `<span class="tier ${result.tier === 'mangan' ? '' : 'gold'}">${tier}</span>` : '') +
      `<span class="pts">${payText(result.pay)}</span>` +
      (ctx.honba ? `<span class="honba-note">incl. ${ctx.honba} honba</span>` : '');
  }

  // yaku table
  const yt = $('yaku-table');
  yt.replaceChildren();
  const row = (jp, en, val) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${jp}<span class="en-sm">${en}</span></td><td class="num">${val}</td>`;
    return tr;
  };
  if (result.tier === 'yakuman') {
    for (const y of result.yakuman) yt.append(row(y.name, y.en, '役満'));
  } else {
    for (const y of result.yaku) yt.append(row(y.name, y.en, y.han));
    if (result.dora) yt.append(row('ドラ', 'Dora', result.dora));
    if (result.aka) yt.append(row('赤ドラ', 'Aka dora', result.aka));
    if (result.ura) yt.append(row('裏ドラ', 'Ura dora', result.ura));
    const tot = row('合計', 'Total', `${result.han} 飜`);
    tot.className = 'total';
    yt.append(tot);
  }

  // fu table
  const fc = $('fu-col');
  if (result.tier === 'yakuman') fc.style.display = 'none';
  else {
    fc.style.display = '';
    const ft = $('fu-table');
    ft.replaceChildren();
    for (const d of result.fuDetail) ft.append(row(d.label.split(' / ')[0], d.label.split(' / ')[1] || '', d.fu));
    const tot = row('合計', 'Total', `${result.fu} 符`);
    tot.className = 'total';
    ft.append(tot);
  }

  // calc box
  $('calc-box').innerHTML = calcText(result, ctx);

  $('check-btn').disabled = true;
  $('answer-form').classList.add('answered');
  $('next-btn').focus();
  res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function mark(label, ok) {
  return `<span class="mk ${ok ? 'mk-ok' : 'mk-bad'}">${ok ? '✓' : '✗'} ${label}</span>`;
}

function calcText(result, ctx) {
  const dealer = ctx.seatWind === EAST;
  const lines = [];
  if (result.tier === 'yakuman') {
    const n = result.yakumanCount;
    lines.push(`base = 8,000${n > 1 ? ` × ${n}` : ''} = ${fmt(result.base)}`);
  } else {
    const raw = result.fu * Math.pow(2, 2 + result.han);
    if (result.tier === null) {
      lines.push(`${result.fu} 符 × 2<sup>2+${result.han}</sup> = ${fmt(raw)} base`);
    } else if (result.kiriage) {
      lines.push(`${result.fu} 符 × 2<sup>2+${result.han}</sup> = ${fmt(raw)} → 切り上げ満貫 <em>kiriage mangan</em>`);
    } else {
      const t = TIERS[result.tier];
      lines.push(`${result.han} 飜 → ${t.jp} ${t.en} (base ${fmt(result.base)})`);
    }
  }
  const p = result.pay;
  const h = ctx.honba;
  if (p.type === 'ron') {
    lines.push(`${dealer ? 'dealer' : 'non-dealer'} ron: base × ${dealer ? 6 : 4} = ${fmt(p.ron - 300 * h)}`);
    if (h) lines.push(`+ ${h} honba × 300 = <strong>${fmt(p.ron)}</strong>`);
  } else if (p.type === 'tsumo-dealer') {
    lines.push(`dealer tsumo: base × 2 from each = ${fmt(p.each - 100 * h)} all`);
    if (h) lines.push(`+ ${h} honba × 100 each = <strong>${fmt(p.each)} all</strong>`);
  } else {
    lines.push(`tsumo: base × 1 / × 2 = ${fmt(p.ko - 100 * h)} / ${fmt(p.oya - 100 * h)}`);
    if (h) lines.push(`+ ${h} honba × 100 each = <strong>${fmt(p.ko)} / ${fmt(p.oya)}</strong>`);
  }
  return lines.map((l) => `<p>${l}</p>`).join('');
}

// ---------- score table dialog ----------

function buildScoreTables() {
  const host = $('score-tables');
  if (host.childElementCount) return;
  const minHan = { 20: 2, 25: 2 }; // 20 fu = pinfu tsumo only, 25 fu = chiitoi
  for (const dealer of [false, true]) {
    const h2 = document.createElement('h3');
    h2.innerHTML = dealer ? '親 <span class="en">DEALER</span>' : '子 <span class="en">NON-DEALER</span>';
    host.append(h2);
    const t = document.createElement('table');
    t.className = 'score-table';
    t.innerHTML = '<tr><th>符 \\ 飜</th>' + [1, 2, 3, 4].map((h) => `<th>${h}</th>`).join('') + '</tr>';
    for (const fu of FU_OPTIONS) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<th>${fu}</th>`;
      for (let han = 1; han <= 4; han++) {
        const td = document.createElement('td');
        if (han < (minHan[fu] || 1) || (fu === 20 && !dealer && han < 2)) { td.textContent = '—'; tr.append(td); continue; }
        const { base, tier, kiriage } = basePoints(han, fu);
        if (tier === 'mangan') {
          td.innerHTML = `<span class="gold">満貫</span>`;
          if (kiriage) td.title = 'kiriage mangan';
        } else {
          const ron = fu === 20 ? null : payments(base, dealer, false, 0); // 20 fu has no ron
          const tsu = payments(base, dealer, true, 0);
          const tsuStr = dealer ? `${fmt(tsu.each)} all` : `${fmt(tsu.ko)}/${fmt(tsu.oya)}`;
          td.innerHTML = (ron ? `<b>${fmt(ron.ron)}</b>` : '<b>—</b>') + `<small>${tsuStr}</small>`;
        }
        tr.append(td);
      }
      t.append(tr);
    }
    host.append(t);
  }
  const lim = document.createElement('table');
  lim.className = 'score-table limits';
  lim.innerHTML = '<tr><th></th><th>子 ron</th><th>子 tsumo</th><th>親 ron</th><th>親 tsumo</th></tr>';
  const tiers = [
    ['満貫 Mangan (5飜 · 切上4/30 · 3/60)', 2000],
    ['跳満 Haneman (6–7飜)', 3000],
    ['倍満 Baiman (8–10飜)', 4000],
    ['三倍満 Sanbaiman (11飜+ · capped)', 6000],
    ['役満 Yakuman', 8000],
  ];
  for (const [name, base] of tiers) {
    const ronK = payments(base, false, false, 0).ron, tsuK = payments(base, false, true, 0);
    const ronO = payments(base, true, false, 0).ron, tsuO = payments(base, true, true, 0);
    const tr = document.createElement('tr');
    tr.innerHTML = `<th>${name}</th><td>${fmt(ronK)}</td><td>${fmt(tsuK.ko)}/${fmt(tsuK.oya)}</td><td>${fmt(ronO)}</td><td>${fmt(tsuO.each)} all</td>`;
    lim.append(tr);
  }
  const h3 = document.createElement('h3');
  h3.innerHTML = '満貫以上 <span class="en">LIMIT HANDS</span>';
  host.append(h3, lim);

  buildFuReference(host);
}

function buildFuReference(host) {
  const h = document.createElement('h3');
  h.innerHTML = '符の数え方 <span class="en">FU CALCULATION</span>';
  host.append(h);

  const basics = document.createElement('table');
  basics.className = 'score-table fu-ref';
  basics.innerHTML = `
    <tr><th>副底 Base</th><td class="num">20</td><td>every hand starts here</td></tr>
    <tr><th>門前ロン Closed-hand ron</th><td class="num">+10</td><td>no open melds (ankan is fine)</td></tr>
    <tr><th>ツモ Tsumo</th><td class="num">+2</td><td>not added with pinfu</td></tr>
    <tr><th>待ち Wait: 嵌張・辺張・単騎</th><td class="num">+2</td><td>closed (4_6), edge (12→3 / 89→7), pair wait</td></tr>
    <tr><th>待ち Wait: 両面・双碰</th><td class="num">+0</td><td>open wait, shanpon</td></tr>
    <tr><th>雀頭 Pair: dragon / seat / round wind</th><td class="num">+2</td><td><b class="gold">double wind pair = 2 fu</b> (PML rule, not 4)</td></tr>
  `;
  host.append(basics);

  const sets = document.createElement('table');
  sets.className = 'score-table fu-ref';
  sets.innerHTML = `
    <tr><th>面子 SETS</th><th>中張 simples 2–8</th><th>幺九 terminals &amp; honors</th></tr>
    <tr><th>明刻 Open triplet (pon / ron-completed)</th><td class="num">2</td><td class="num">4</td></tr>
    <tr><th>暗刻 Closed triplet</th><td class="num">4</td><td class="num">8</td></tr>
    <tr><th>明槓 Open kan</th><td class="num">8</td><td class="num">16</td></tr>
    <tr><th>暗槓 Closed kan</th><td class="num">16</td><td class="num">32</td></tr>
    <tr><th>順子 Run</th><td class="num">0</td><td class="num">0</td></tr>
  `;
  host.append(sets);

  const notes = document.createElement('table');
  notes.className = 'score-table fu-ref';
  notes.innerHTML = `
    <tr><th>平和ツモ Pinfu tsumo</th><td>flat <b>20</b> fu</td></tr>
    <tr><th>平和ロン Pinfu ron (closed)</th><td>flat <b>30</b> fu (20 + 10)</td></tr>
    <tr><th>七対子 Chiitoitsu</th><td>flat <b>25</b> fu — never rounded</td></tr>
    <tr><th>喰い平和 Open hand, no fu, ron</th><td>scored as <b>30</b> fu</td></tr>
    <tr><th>切り上げ Rounding</th><td>round <b>up</b> to the next 10 (32 → 40)</td></tr>
    <tr><th>満貫以上 Mangan and above</th><td>fu no longer affects the score — but 4 han 30 fu and 3 han 60 fu are <b class="gold">kiriage mangan</b>, so count it!</td></tr>
    <tr><th>嶺上ツモ Rinshan</th><td>counts as tsumo: +2 fu</td></tr>
  `;
  host.append(notes);
}

// ---------- events ----------

$('han-seg').addEventListener('click', (e) => {
  const b = e.target.closest('.seg-btn');
  if (!b || answered) return;
  selHan = b.dataset.value === 'yakuman' ? 'yakuman' : parseInt(b.dataset.value, 10);
  for (const x of $('han-seg').children) x.classList.toggle('sel', x === b);
  $('fu-row').classList.toggle('disabled', selHan === 'yakuman');
});

$('fu-seg').addEventListener('click', (e) => {
  const b = e.target.closest('.seg-btn');
  if (!b || answered) return;
  selFu = parseInt(b.dataset.value, 10);
  for (const x of $('fu-seg').children) x.classList.toggle('sel', x === b);
});

$('answer-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (answered) return;
  if (selHan === null) { $('han-seg').classList.add('shake'); setTimeout(() => $('han-seg').classList.remove('shake'), 400); return; }
  if (selHan !== 'yakuman' && selFu === null) { $('fu-seg').classList.add('shake'); setTimeout(() => $('fu-seg').classList.remove('shake'), 400); return; }
  answered = true;
  const g = grade();
  stats.answered++;
  if (g.allOk) { stats.correct++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); }
  else stats.streak = 0;
  saveStats(); renderStats();
  renderResult(g);
});

$('next-btn').addEventListener('click', newProblem);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && answered && !$('result').hidden) {
    e.preventDefault();
    newProblem();
  }
});

$('btn-settings').addEventListener('click', () => {
  $('set-open').checked = settings.openHands;
  $('set-kans').checked = settings.kans;
  $('set-honba').checked = settings.honba;
  $('set-rare').checked = settings.rareEvents;
  $('dlg-settings').showModal();
});
$('settings-close').addEventListener('click', () => {
  settings.openHands = $('set-open').checked;
  settings.kans = $('set-kans').checked;
  settings.honba = $('set-honba').checked;
  settings.rareEvents = $('set-rare').checked;
  localStorage.setItem('rsp-settings', JSON.stringify(settings));
  $('dlg-settings').close();
  if (!answered) newProblem();
});

$('btn-table').addEventListener('click', () => { buildScoreTables(); $('dlg-table').showModal(); });
$('table-close').addEventListener('click', () => $('dlg-table').close());

// ---------- go ----------

renderStats();
newProblem();
