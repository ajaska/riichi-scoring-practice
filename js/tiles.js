// Tile ids: 0-8 = 1-9 man, 9-17 = 1-9 pin, 18-26 = 1-9 sou,
// 27 East, 28 South, 29 West, 30 North, 31 Haku, 32 Hatsu, 33 Chun.

export const EAST = 27, SOUTH = 28, WEST = 29, NORTH = 30;
export const HAKU = 31, HATSU = 32, CHUN = 33;

export const suitOf = (t) => (t < 9 ? 0 : t < 18 ? 1 : t < 27 ? 2 : 3); // 0 man, 1 pin, 2 sou, 3 honor
export const numOf = (t) => (t < 27 ? (t % 9) + 1 : 0); // 1-9, honors 0
export const isHonor = (t) => t >= 27;
export const isWind = (t) => t >= 27 && t <= 30;
export const isDragon = (t) => t >= 31;
export const isTerminal = (t) => t < 27 && (t % 9 === 0 || t % 9 === 8);
export const isTerminalOrHonor = (t) => isHonor(t) || isTerminal(t);
export const isSimple = (t) => !isTerminalOrHonor(t);

const SUIT_CHAR = ['m', 'p', 's'];
const HONOR_NAMES = ['E', 'S', 'W', 'N', 'haku', 'hatsu', 'chun'];

export function tileName(t) {
  if (t < 27) return `${numOf(t)}${SUIT_CHAR[suitOf(t)]}`;
  return HONOR_NAMES[t - 27];
}

// Parse notation like "123m44p" or "E", "chun" into tile ids.
export function parseTiles(str) {
  const out = [];
  let digits = [];
  for (const tok of str.split(/\s+/)) {
    if (HONOR_NAMES.includes(tok)) { out.push(27 + HONOR_NAMES.indexOf(tok)); continue; }
    for (const ch of tok) {
      if (ch >= '1' && ch <= '9') digits.push(+ch);
      else if (ch === 'm' || ch === 'p' || ch === 's') {
        const base = ch === 'm' ? 0 : ch === 'p' ? 9 : 18;
        for (const d of digits) out.push(base + d - 1);
        digits = [];
      } else if (ch === 'E') out.push(EAST);
      else if (ch === 'S') out.push(SOUTH);
      else if (ch === 'W') out.push(WEST);
      else if (ch === 'N') out.push(NORTH);
    }
  }
  return out;
}

export function toCounts(tiles) {
  const c = new Array(34).fill(0);
  for (const t of tiles) c[t]++;
  return c;
}

// Dora tile indicated by an indicator tile.
export function doraFromIndicator(ind) {
  if (ind < 27) {
    const suitBase = ind - (ind % 9);
    return suitBase + ((ind % 9) + 1) % 9;
  }
  if (ind <= 30) return 27 + ((ind - 27 + 1) % 4); // E->S->W->N->E
  return 31 + ((ind - 31 + 1) % 3); // haku->hatsu->chun->haku
}

export const sortTiles = (tiles) => [...tiles].sort((a, b) => a - b);

// Display names
export const WIND_KANJI = { 27: '東', 28: '南', 29: '西', 30: '北' };
export const WIND_EN = { 27: 'East', 28: 'South', 29: 'West', 30: 'North' };
