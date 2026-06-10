// Random winning-hand generator. Produces a ctx object for engine.scoreHand
// plus presentation info (which tiles are red fives, meld layout).

import { EAST, SOUTH, suitOf, numOf, sortTiles, toCounts } from './tiles.js';
import { scoreHand } from './engine.js';

const rint = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rint(arr.length)];
const chance = (p) => Math.random() < p;

// weighted pick: [[value, weight], ...]
function wpick(pairs) {
  const total = pairs.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [v, w] of pairs) { r -= w; if (r < 0) return v; }
  return pairs[pairs.length - 1][0];
}

export const DEFAULT_SETTINGS = {
  openHands: true,
  kans: true,
  honba: true,
  rareEvents: true,   // haitei / houtei / rinshan / double riichi
};

// Try to draw a random set from the pool. Returns set or null.
function drawSet(pool, type) {
  const tries = 24;
  for (let i = 0; i < tries; i++) {
    if (type === 'run') {
      const suit = rint(3);
      const start = suit * 9 + rint(7);
      if (pool[start] > 0 && pool[start + 1] > 0 && pool[start + 2] > 0) {
        pool[start]--; pool[start + 1]--; pool[start + 2]--;
        return { type: 'run', tile: start };
      }
    } else {
      const t = rint(34);
      if (pool[t] >= 3) {
        pool[t] -= 3;
        return { type: 'trip', tile: t };
      }
    }
  }
  return null;
}

function drawPair(pool) {
  for (let i = 0; i < 24; i++) {
    const t = rint(34);
    if (pool[t] >= 2) { pool[t] -= 2; return t; }
  }
  return null;
}

function drawTileFromPool(pool) {
  for (let i = 0; i < 60; i++) {
    const t = rint(34);
    if (pool[t] > 0) { pool[t]--; return t; }
  }
  for (let t = 0; t < 34; t++) if (pool[t] > 0) { pool[t]--; return t; }
  return null;
}

function attemptStandard(settings) {
  const pool = new Array(34).fill(4);

  // hand skeleton: 4 sets + pair
  const setTypes = [];
  for (let i = 0; i < 4; i++) setTypes.push(wpick([['run', 0.64], ['trip', 0.36]]));
  const sets = [];
  for (const t of setTypes) {
    const s = drawSet(pool, t);
    if (!s) return null;
    sets.push(s);
  }
  const pair = drawPair(pool);
  if (pair === null) return null;

  // open melds
  let openCount = settings.openHands
    ? wpick([[0, 0.55], [1, 0.26], [2, 0.14], [3, 0.05]])
    : 0;
  const shuffled = [...sets].sort(() => Math.random() - 0.5);
  const openSets = new Set(shuffled.slice(0, openCount));
  const closed = openCount === 0;

  // kans: upgrade triplets (4th copy must still be in the pool)
  const melds = [];
  const concealedSets = [];
  for (const s of sets) {
    const open = openSets.has(s);
    if (s.type === 'trip' && settings.kans && pool[s.tile] >= 1 && chance(0.07)) {
      pool[s.tile]--;
      // in a closed hand a kan must be concealed (ankan) to preserve riichi
      melds.push({ type: 'kan', tile: s.tile, open: closed ? false : open });
    } else if (open) {
      melds.push({ type: s.type === 'run' ? 'chi' : 'pon', tile: s.tile, open: true });
    } else {
      concealedSets.push(s);
    }
  }

  // concealed tiles
  const concealed = [];
  for (const s of concealedSets) {
    if (s.type === 'run') concealed.push(s.tile, s.tile + 1, s.tile + 2);
    else concealed.push(s.tile, s.tile, s.tile);
  }
  concealed.push(pair, pair);
  if (concealed.length < 2) return null;

  // winning tile: any concealed tile, light bias toward run tiles (ryanmen feel)
  const winTile = pick(concealed);

  return { concealed: sortTiles(concealed), melds, winTile, pool, menzen: melds.every((m) => m.type === 'kan' && !m.open) && openCount === 0 };
}

function attemptChiitoi() {
  const pool = new Array(34).fill(4);
  const tiles = [];
  const used = new Set();
  for (let i = 0; i < 7; i++) {
    let t; let guard = 0;
    do { t = rint(34); guard++; } while (used.has(t) && guard < 100);
    if (used.has(t)) return null;
    used.add(t);
    pool[t] -= 2;
    tiles.push(t, t);
  }
  return { concealed: sortTiles(tiles), melds: [], winTile: pick([...used]), pool, menzen: true };
}

function attemptKokushi() {
  const pool = new Array(34).fill(4);
  const types = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const dup = pick(types);
  const tiles = [...types, dup];
  for (const t of tiles) pool[t]--;
  return { concealed: sortTiles(tiles), melds: [], winTile: pick(tiles), pool, menzen: true };
}

export function generateHand(settings = DEFAULT_SETTINGS) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const kind = wpick([['standard', 0.92], ['chiitoi', 0.07], ['kokushi', 0.01]]);
    const h = kind === 'chiitoi' ? attemptChiitoi() : kind === 'kokushi' ? attemptKokushi() : attemptStandard(settings);
    if (!h) continue;

    const { concealed, melds, winTile, pool, menzen } = h;
    const kanCount = melds.filter((m) => m.type === 'kan').length;

    // seat / round
    const roundWind = wpick([[EAST, 0.62], [SOUTH, 0.38]]);
    const seatWind = 27 + rint(4);

    // win method
    const isTsumo = chance(0.45);

    // riichi (closed hands only)
    let riichi = 0, ippatsu = false;
    if (menzen && chance(0.7)) {
      riichi = settings.rareEvents && chance(0.03) ? 2 : 1;
      ippatsu = kanCount === 0 && chance(0.16);
    }

    // rare events
    let haitei = false, houtei = false, rinshan = false;
    if (settings.rareEvents) {
      if (isTsumo && kanCount > 0 && chance(0.1)) rinshan = true;
      else if (isTsumo && chance(0.02)) haitei = true;
      else if (!isTsumo && chance(0.02)) houtei = true;
    }
    if (haitei || houtei) ippatsu = false; // keep situations simple & uncontroversial

    // dora indicators (1 + one per kan), ura if riichi
    const nInd = 1 + kanCount;
    const doraIndicators = [];
    const uraIndicators = [];
    for (let i = 0; i < nInd; i++) {
      const d = drawTileFromPool(pool);
      if (d !== null) doraIndicators.push(d);
    }
    if (riichi) {
      for (let i = 0; i < nInd; i++) {
        const u = drawTileFromPool(pool);
        if (u !== null) uraIndicators.push(u);
      }
    }

    // red fives: for each suit, if the hand physically holds k of the four 5s,
    // the red one is among them with probability k/4.
    const redTiles = []; // tile ids (one entry per red five in hand)
    for (let suit = 0; suit < 3; suit++) {
      const five = suit * 9 + 4;
      let inHand = concealed.filter((t) => t === five).length;
      for (const m of melds) {
        if (m.type === 'chi' && five >= m.tile && five <= m.tile + 2) inHand++;
        else if (m.type !== 'chi' && m.tile === five) inHand += m.type === 'kan' ? 4 : 3;
      }
      if (inHand > 0 && chance(inHand / 4)) redTiles.push(five);
    }

    const honba = settings.honba ? wpick([[0, 0.55], [1, 0.25], [2, 0.12], [3, 0.08]]) : 0;

    const ctx = {
      concealed, melds, winTile, isTsumo,
      riichi, ippatsu, haitei, houtei, rinshan,
      seatWind, roundWind,
      doraIndicators, uraIndicators,
      akaCount: redTiles.length,
      honba,
    };

    const result = scoreHand(ctx);
    if (!result) continue; // no yaku — not a legal win, try again
    return { ctx, result, redTiles };
  }
  throw new Error('Failed to generate a hand');
}
