// Riichi scoring engine, configured for PML Team Tournament 2026 rules.
//
// scoreHand(ctx) takes a winning-hand context and returns the best-scoring
// interpretation with a full yaku list, fu breakdown and payments.
//
// ctx = {
//   concealed: [tileIds],          // concealed tiles INCLUDING the winning tile
//   melds: [{type:'chi'|'pon'|'kan', tile, open}],  // chi tile = lowest of run
//   winTile, isTsumo,
//   riichi: 0|1|2, ippatsu, haitei, houtei, rinshan,
//   seatWind, roundWind,           // tile ids 27-30
//   doraIndicators: [ids], uraIndicators: [ids],
//   akaCount,                      // red fives in hand
//   honba,
// }

import { RULES } from './rules.js';
import {
  EAST, HAKU, suitOf, numOf, isHonor, isWind, isDragon,
  isTerminal, isTerminalOrHonor, toCounts, doraFromIndicator,
} from './tiles.js';

// ---------- decomposition ----------

function decompSets(counts) {
  const i = counts.findIndex((c) => c > 0);
  if (i === -1) return [[]];
  const out = [];
  if (counts[i] >= 3) {
    counts[i] -= 3;
    for (const rest of decompSets(counts)) out.push([{ type: 'trip', tile: i }, ...rest]);
    counts[i] += 3;
  }
  if (i < 27 && i % 9 <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i]--; counts[i + 1]--; counts[i + 2]--;
    for (const rest of decompSets(counts)) out.push([{ type: 'run', tile: i }, ...rest]);
    counts[i]++; counts[i + 1]++; counts[i + 2]++;
  }
  return out;
}

export function decompose(counts) {
  const res = [];
  for (let p = 0; p < 34; p++) {
    if (counts[p] >= 2) {
      counts[p] -= 2;
      for (const sets of decompSets(counts)) res.push({ pair: p, sets });
      counts[p] += 2;
    }
  }
  return res;
}

export function isChiitoi(counts) {
  return counts.filter((c) => c === 2).length === 7;
}

const KOKUSHI_TILES = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
export function isKokushi(counts) {
  let pairSeen = false;
  for (const t of KOKUSHI_TILES) {
    if (counts[t] === 0 || counts[t] > 2) return false;
    if (counts[t] === 2) { if (pairSeen) return false; pairSeen = true; }
  }
  return pairSeen && counts.reduce((a, b) => a + b, 0) === 14;
}

// ---------- candidate enumeration ----------

// Build unified set list: melds + concealed decomposition sets.
// Each unified set: { type:'run'|'trip'|'kan', tile, open, concealedTrip }
function buildSets(melds, concealedSets, ronTripTile) {
  const out = [];
  for (const m of melds) {
    if (m.type === 'chi') out.push({ type: 'run', tile: m.tile, open: true, concealedTrip: false });
    else if (m.type === 'pon') out.push({ type: 'trip', tile: m.tile, open: true, concealedTrip: false });
    else out.push({ type: 'kan', tile: m.tile, open: m.open, concealedTrip: !m.open });
  }
  for (const s of concealedSets) {
    if (s.type === 'run') out.push({ type: 'run', tile: s.tile, open: false, concealedTrip: false });
    else {
      // A triplet completed by ron counts as open for fu and concealed-triplet counts.
      const ronned = s.tile === ronTripTile;
      out.push({ type: 'trip', tile: s.tile, open: false, concealedTrip: !ronned });
    }
  }
  return out;
}

// Enumerate (decomposition, winning-tile placement) candidates.
function* candidates(ctx) {
  const counts = toCounts(ctx.concealed);
  const { winTile, isTsumo } = ctx;

  if (ctx.melds.length === 0 && isKokushi(counts)) {
    yield { kind: 'kokushi' };
  }
  if (ctx.melds.length === 0 && isChiitoi(counts)) {
    yield { kind: 'chiitoi', counts };
  }
  for (const { pair, sets } of decompose(counts)) {
    // winning tile in the pair (tanki)
    if (pair === winTile) {
      yield {
        kind: 'standard', pair,
        sets: buildSets(ctx.melds, sets, null),
        waitType: 'tanki',
      };
    }
    const seen = new Set();
    for (const s of sets) {
      const key = `${s.type}-${s.tile}`;
      if (seen.has(key)) continue;
      if (s.type === 'trip' && s.tile === winTile) {
        seen.add(key);
        yield {
          kind: 'standard', pair,
          sets: buildSets(ctx.melds, sets, isTsumo ? null : winTile),
          waitType: 'shanpon',
        };
      } else if (s.type === 'run' && winTile >= s.tile && winTile <= s.tile + 2) {
        seen.add(key);
        const n = numOf(s.tile); // 1-9 of run start
        let waitType = 'ryanmen';
        if (winTile === s.tile + 1) waitType = 'kanchan';
        else if (winTile === s.tile + 2 && n === 1) waitType = 'penchan'; // 12 waiting 3
        else if (winTile === s.tile && n === 7) waitType = 'penchan';     // 89 waiting 7
        yield {
          kind: 'standard', pair,
          sets: buildSets(ctx.melds, sets, null),
          waitType,
        };
      }
    }
  }
}

// ---------- yaku ----------

function allTilesOf(sets, pair) {
  const tiles = [pair, pair];
  for (const s of sets) {
    if (s.type === 'run') tiles.push(s.tile, s.tile + 1, s.tile + 2);
    else {
      const n = s.type === 'kan' ? 4 : 3;
      for (let i = 0; i < n; i++) tiles.push(s.tile);
    }
  }
  return tiles;
}

function flushType(tiles) {
  const suits = new Set(tiles.filter((t) => !isHonor(t)).map(suitOf));
  const hasHonor = tiles.some(isHonor);
  if (suits.size > 1) return null;
  if (suits.size === 0) return null; // all honors -> tsuuiisou, not honitsu
  return hasHonor ? 'honitsu' : 'chinitsu';
}

// Returns { yaku: [{id, name, en, han}], yakuman: [{id, name, en}] }
function detectYaku(cand, ctx) {
  const yaku = [];
  const yakuman = [];
  const menzen = ctx.melds.every((m) => m.type === 'kan' && !m.open);
  const add = (id, name, en, han) => yaku.push({ id, name, en, han });
  const addYakuman = (id, name, en) => yakuman.push({ id, name, en });

  // situational
  if (ctx.riichi === 2) add('dbriichi', 'ダブル立直', 'Double riichi', RULES.doubleRiichiHan);
  else if (ctx.riichi === 1) add('riichi', '立直', 'Riichi', 1);
  if (ctx.ippatsu) add('ippatsu', '一発', 'Ippatsu', 1);
  if (ctx.isTsumo && menzen) add('tsumo', '門前清自摸和', 'Menzen tsumo', 1);
  if (ctx.haitei) add('haitei', '海底摸月', 'Haitei', 1);
  if (ctx.houtei) add('houtei', '河底撈魚', 'Houtei', 1);
  if (ctx.rinshan) add('rinshan', '嶺上開花', 'Rinshan kaihou', 1);
  if (ctx.chankan) add('chankan', '槍槓', 'Chankan', 1);

  if (cand.kind === 'kokushi') {
    addYakuman('kokushi', '国士無双', 'Kokushi musou');
    return { yaku, yakuman, menzen };
  }

  if (cand.kind === 'chiitoi') {
    add('chiitoi', '七対子', 'Chiitoitsu', 2);
    const tiles = [];
    cand.counts.forEach((c, t) => { if (c === 2) tiles.push(t, t); });
    if (tiles.every(isSimpleTile)) add('tanyao', '断幺九', 'Tanyao', 1);
    if (tiles.every(isTerminalOrHonor)) {
      if (tiles.every(isHonor)) { yaku.length = sitOnly(yaku); addYakuman('tsuuiisou', '字一色', 'Tsuuiisou'); return { yaku, yakuman, menzen }; }
      add('honroutou', '混老頭', 'Honroutou', 2);
    }
    const ft = flushType(tiles);
    if (ft === 'honitsu') add('honitsu', '混一色', 'Honitsu', 3);
    if (ft === 'chinitsu') add('chinitsu', '清一色', 'Chinitsu', 6);
    return { yaku, yakuman, menzen };
  }

  const { sets, pair, waitType } = cand;
  const tiles = allTilesOf(sets, pair);
  const runs = sets.filter((s) => s.type === 'run');
  const trips = sets.filter((s) => s.type !== 'run'); // trips + kans
  const concealedTrips = sets.filter((s) => s.type !== 'run' && s.concealedTrip);
  const kans = sets.filter((s) => s.type === 'kan');

  // --- yakuman ---
  const dragonTrips = trips.filter((s) => isDragon(s.tile));
  const windTrips = trips.filter((s) => isWind(s.tile));
  if (dragonTrips.length === 3) addYakuman('daisangen', '大三元', 'Daisangen');
  if (concealedTrips.length === 4) addYakuman('suuankou', '四暗刻', 'Suuankou');
  if (windTrips.length === 4) addYakuman('daisuushii', '大四喜', 'Daisuushii');
  else if (windTrips.length === 3 && isWind(pair)) addYakuman('shousuushii', '小四喜', 'Shousuushii');
  if (tiles.every(isHonor)) addYakuman('tsuuiisou', '字一色', 'Tsuuiisou');
  if (tiles.every(isTerminal)) addYakuman('chinroutou', '清老頭', 'Chinroutou');
  const GREEN = new Set([19, 20, 21, 23, 25, 32]); // 2,3,4,6,8 sou + hatsu
  if (tiles.every((t) => GREEN.has(t))) addYakuman('ryuuiisou', '緑一色', 'Ryuuiisou');
  if (kans.length === 4) addYakuman('suukantsu', '四槓子', 'Suukantsu');
  if (menzen && kans.length === 0) {
    const c = toCounts(tiles);
    const suit = suitOf(tiles[0]);
    if (flushType(tiles) === 'chinitsu') {
      const base = suit * 9;
      let ok = c[base] >= 3 && c[base + 8] >= 3;
      for (let i = 1; i <= 7 && ok; i++) ok = c[base + i] >= 1;
      if (ok) addYakuman('chuuren', '九蓮宝燈', 'Chuuren poutou');
    }
  }
  if (yakuman.length > 0) return { yaku, yakuman, menzen };

  // --- regular yaku ---
  if (menzen && runs.length === 4 && waitType === 'ryanmen' && !isYakuhaiPair(pair, ctx)) {
    add('pinfu', '平和', 'Pinfu', 1);
  }
  if (tiles.every(isSimpleTile) && (menzen || RULES.openTanyao)) add('tanyao', '断幺九', 'Tanyao', 1);

  for (const s of trips) {
    if (s.tile === HAKU) add('haku', '役牌 白', 'Yakuhai: haku', 1);
    if (s.tile === HAKU + 1) add('hatsu', '役牌 發', 'Yakuhai: hatsu', 1);
    if (s.tile === HAKU + 2) add('chun', '役牌 中', 'Yakuhai: chun', 1);
    if (s.tile === ctx.seatWind) add('seat', `役牌 自風 ${windK(s.tile)}`, `Yakuhai: seat wind`, 1);
    if (s.tile === ctx.roundWind && isWind(s.tile)) add('round', `役牌 場風 ${windK(s.tile)}`, `Yakuhai: round wind`, 1);
  }

  // iipeikou / ryanpeikou
  if (menzen) {
    const runKeys = runs.map((r) => r.tile).sort((a, b) => a - b);
    let dupPairs = 0;
    for (let i = 0; i < runKeys.length - 1; i++) {
      if (runKeys[i] === runKeys[i + 1]) { dupPairs++; i++; }
    }
    if (dupPairs >= 2) add('ryanpeikou', '二盃口', 'Ryanpeikou', 3);
    else if (dupPairs === 1) add('iipeikou', '一盃口', 'Iipeikou', 1);
  }

  // sanshoku doujun
  {
    const byNum = new Map();
    for (const r of runs) {
      const n = numOf(r.tile);
      if (!byNum.has(n)) byNum.set(n, new Set());
      byNum.get(n).add(suitOf(r.tile));
    }
    if ([...byNum.values()].some((s) => s.size === 3)) {
      add('sanshoku', '三色同順', 'Sanshoku doujun', menzen ? 2 : 1);
    }
  }
  // sanshoku doukou
  {
    const byNum = new Map();
    for (const s of trips) {
      if (isHonor(s.tile)) continue;
      const n = numOf(s.tile);
      if (!byNum.has(n)) byNum.set(n, new Set());
      byNum.get(n).add(suitOf(s.tile));
    }
    if ([...byNum.values()].some((s) => s.size === 3)) {
      add('sandoukou', '三色同刻', 'Sanshoku doukou', 2);
    }
  }
  // ittsu
  {
    for (let suit = 0; suit < 3; suit++) {
      const starts = new Set(runs.filter((r) => suitOf(r.tile) === suit).map((r) => numOf(r.tile)));
      if (starts.has(1) && starts.has(4) && starts.has(7)) {
        add('ittsu', '一気通貫', 'Ittsu', menzen ? 2 : 1);
        break;
      }
    }
  }
  // chanta / junchan (requires at least one run; otherwise honroutou/chinroutou territory)
  {
    const setHasTerm = (s) => s.type === 'run'
      ? (numOf(s.tile) === 1 || numOf(s.tile) === 7)
      : isTerminalOrHonor(s.tile);
    if (runs.length >= 1 && isTerminalOrHonor(pair) && sets.every(setHasTerm)) {
      if (tiles.some(isHonor)) add('chanta', '混全帯幺九', 'Chanta', menzen ? 2 : 1);
      else add('junchan', '純全帯幺九', 'Junchan', menzen ? 3 : 2);
    }
  }
  if (trips.length === 4) add('toitoi', '対々和', 'Toitoi', 2);
  if (concealedTrips.length === 3) add('sanankou', '三暗刻', 'Sanankou', 2);
  if (kans.length === 3) add('sankantsu', '三槓子', 'Sankantsu', 2);
  if (tiles.every(isTerminalOrHonor)) add('honroutou', '混老頭', 'Honroutou', 2);
  if (dragonTrips.length === 2 && isDragon(pair)) add('shousangen', '小三元', 'Shousangen', 2);
  const ft = flushType(tiles);
  if (ft === 'honitsu') add('honitsu', '混一色', 'Honitsu', menzen ? 3 : 2);
  if (ft === 'chinitsu') add('chinitsu', '清一色', 'Chinitsu', menzen ? 6 : 5);

  return { yaku, yakuman, menzen };
}

const isSimpleTile = (t) => !isTerminalOrHonor(t);
const windK = (t) => ({ 27: '東', 28: '南', 29: '西', 30: '北' }[t]);
function isYakuhaiPair(pair, ctx) {
  return isDragon(pair) || pair === ctx.seatWind || (isWind(pair) && pair === ctx.roundWind);
}
// strip non-situational yaku (used when chiitoi upgrades to tsuuiisou)
function sitOnly(yaku) {
  const situational = new Set(['riichi', 'dbriichi', 'ippatsu', 'tsumo', 'haitei', 'houtei', 'rinshan', 'chankan']);
  let n = 0;
  for (const y of yaku) if (situational.has(y.id)) yaku[n++] = y;
  return n;
}

// ---------- fu ----------

function calcFu(cand, ctx, hasPinfu, menzen) {
  const detail = [];
  if (cand.kind === 'kokushi') return { fu: 0, detail: [] }; // yakuman, fu irrelevant
  if (cand.kind === 'chiitoi') {
    return { fu: 25, detail: [{ label: '七対子 / Chiitoitsu', fu: 25 }] };
  }

  let fu = 20;
  detail.push({ label: '副底 / Base', fu: 20 });

  if (hasPinfu) {
    if (ctx.isTsumo) return { fu: 20, detail }; // pinfu tsumo: flat 20
    fu += 10;
    detail.push({ label: '門前ロン / Closed ron', fu: 10 });
    return { fu: 30, detail };
  }

  if (menzen && !ctx.isTsumo) { fu += 10; detail.push({ label: '門前ロン / Closed ron', fu: 10 }); }
  if (ctx.isTsumo) { fu += 2; detail.push({ label: 'ツモ / Tsumo', fu: 2 }); }

  if (cand.waitType === 'tanki' || cand.waitType === 'kanchan' || cand.waitType === 'penchan') {
    fu += 2;
    const names = { tanki: '単騎待ち / Pair wait', kanchan: '嵌張待ち / Closed wait', penchan: '辺張待ち / Edge wait' };
    detail.push({ label: names[cand.waitType], fu: 2 });
  }

  // pair
  if (isDragon(cand.pair)) { fu += 2; detail.push({ label: '役牌の雀頭 / Dragon pair', fu: 2 }); }
  else if (isWind(cand.pair)) {
    const isSeat = cand.pair === ctx.seatWind;
    const isRound = cand.pair === ctx.roundWind;
    if (isSeat && isRound) { fu += RULES.doubleWindPairFu; detail.push({ label: '連風牌の雀頭 / Double wind pair', fu: RULES.doubleWindPairFu }); }
    else if (isSeat) { fu += 2; detail.push({ label: '自風の雀頭 / Seat wind pair', fu: 2 }); }
    else if (isRound) { fu += 2; detail.push({ label: '場風の雀頭 / Round wind pair', fu: 2 }); }
  }

  // sets
  for (const s of cand.sets) {
    if (s.type === 'run') continue;
    const th = isTerminalOrHonor(s.tile);
    let f;
    if (s.type === 'kan') f = (s.open ? 8 : 16) * (th ? 2 : 1);
    else f = (s.concealedTrip ? 4 : 2) * (th ? 2 : 1);
    fu += f;
    const kind = s.type === 'kan' ? (s.open ? '明槓' : '暗槓') : (s.concealedTrip ? '暗刻' : '明刻');
    const kindEn = s.type === 'kan' ? (s.open ? 'Open kan' : 'Closed kan') : (s.concealedTrip ? 'Closed triplet' : 'Open triplet');
    detail.push({ label: `${kind} / ${kindEn} (${th ? '幺九' : '中張'})`, fu: f, tile: s.tile });
  }

  // open hand scoring 20 fu on ron -> 30 (kuipinfu rule)
  if (fu === 20 && !menzen) {
    fu = 30;
    detail.push({ label: '喰い平和 / Open no-fu hand', fu: 10 });
    return { fu, detail };
  }

  const rounded = Math.ceil(fu / 10) * 10;
  if (rounded !== fu) detail.push({ label: '切り上げ / Round up', fu: rounded - fu });
  return { fu: rounded, detail };
}

// ---------- dora ----------

function countDora(ctx, indicators) {
  const all = [...ctx.concealed];
  for (const m of ctx.melds) {
    if (m.type === 'chi') all.push(m.tile, m.tile + 1, m.tile + 2);
    else {
      const n = m.type === 'kan' ? 4 : 3;
      for (let i = 0; i < n; i++) all.push(m.tile);
    }
  }
  let n = 0;
  for (const ind of indicators) {
    const d = doraFromIndicator(ind);
    n += all.filter((t) => t === d).length;
  }
  return n;
}

// ---------- points ----------

export const TIERS = {
  mangan: { jp: '満貫', en: 'Mangan' },
  haneman: { jp: '跳満', en: 'Haneman' },
  baiman: { jp: '倍満', en: 'Baiman' },
  sanbaiman: { jp: '三倍満', en: 'Sanbaiman' },
  yakuman: { jp: '役満', en: 'Yakuman' },
};

// Returns { base, tier, kiriage } given han/fu (non-yakuman).
export function basePoints(han, fu) {
  if (han >= 11) return { base: 6000, tier: 'sanbaiman' }; // includes 13+ (no kazoe)
  if (han >= 8) return { base: 4000, tier: 'baiman' };
  if (han >= 6) return { base: 3000, tier: 'haneman' };
  if (han === 5) return { base: 2000, tier: 'mangan' };
  let base = fu * Math.pow(2, 2 + han);
  if (base > 2000) return { base: 2000, tier: 'mangan' };
  if (RULES.kiriageMangan && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) {
    return { base: 2000, tier: 'mangan', kiriage: true };
  }
  return { base, tier: null };
}

const ceil100 = (x) => Math.ceil(x / 100) * 100;

// Returns payments object. dealer = winner is dealer.
export function payments(base, dealer, isTsumo, honba) {
  const h = honba || 0;
  if (isTsumo) {
    if (dealer) {
      const each = ceil100(base * 2) + 100 * h;
      return { type: 'tsumo-dealer', each, total: each * 3 };
    }
    const ko = ceil100(base) + 100 * h;
    const oya = ceil100(base * 2) + 100 * h;
    return { type: 'tsumo', ko, oya, total: ko * 2 + oya };
  }
  const ron = ceil100(base * (dealer ? 6 : 4)) + RULES.honbaValue * h;
  return { type: 'ron', ron, total: ron };
}

// ---------- main ----------

export function scoreHand(ctx) {
  const dealer = ctx.seatWind === EAST;
  const results = [];

  for (const cand of candidates(ctx)) {
    const { yaku, yakuman, menzen } = detectYaku(cand, ctx);

    if (yakuman.length > 0) {
      const count = RULES.stackedYakuman ? yakuman.length : 1;
      const base = 8000 * count;
      const pay = payments(base, dealer, ctx.isTsumo, ctx.honba);
      results.push({
        cand, yaku: [], yakuman, han: 13 * count, fu: 0, fuDetail: [],
        dora: 0, aka: 0, ura: 0,
        tier: 'yakuman', yakumanCount: count, base, pay, menzen,
      });
      continue;
    }

    if (yaku.length === 0) continue; // no yaku, can't win on this interpretation

    const hasPinfu = yaku.some((y) => y.id === 'pinfu');
    const { fu, detail } = calcFu(cand, ctx, hasPinfu, menzen);

    const dora = countDora(ctx, ctx.doraIndicators || []);
    const aka = ctx.akaCount || 0;
    const ura = ctx.riichi ? countDora(ctx, ctx.uraIndicators || []) : 0;

    const yakuHan = yaku.reduce((a, y) => a + y.han, 0);
    const han = yakuHan + dora + aka + ura;
    const { base, tier, kiriage } = basePoints(han, fu);
    const pay = payments(base, dealer, ctx.isTsumo, ctx.honba);
    results.push({ cand, yaku, yakuman: [], han, fu, fuDetail: detail, dora, aka, ura, tier, kiriage, base, pay, menzen });
  }

  if (results.length === 0) return null; // no valid winning interpretation with yaku

  // Pick best: highest total, then han, then fu.
  results.sort((a, b) => b.pay.total - a.pay.total || b.han - a.han || b.fu - a.fu);
  const best = results[0];

  // All (han, fu) pairs that achieve the same payment are acceptable answers.
  const accepted = [];
  for (const r of results) {
    if (r.pay.total !== best.pay.total) continue;
    if (!accepted.some((a) => a.han === r.han && a.fu === r.fu)) {
      accepted.push({ han: r.han, fu: r.fu, tier: r.tier });
    }
  }

  return { ...best, dealer, accepted };
}
