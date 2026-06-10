import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreHand, basePoints, payments } from '../js/engine.js';
import { parseTiles, EAST, SOUTH, WEST, CHUN } from '../js/tiles.js';

const W = 29, N = 30;

function ctx(overrides) {
  return {
    concealed: [], melds: [], winTile: 0, isTsumo: false,
    riichi: 0, ippatsu: false, haitei: false, houtei: false, rinshan: false,
    seatWind: SOUTH, roundWind: EAST,
    doraIndicators: [], uraIndicators: [], akaCount: 0, honba: 0,
    ...overrides,
  };
}

test('pinfu tsumo non-dealer: 2 han 20 fu = 400/700', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m789m234p88p567s'),
    winTile: parseTiles('7s')[0],
    isTsumo: true,
  }));
  assert.equal(r.han, 2);
  assert.equal(r.fu, 20);
  assert.deepEqual([r.pay.ko, r.pay.oya], [400, 700]);
  assert.ok(r.yaku.some((y) => y.id === 'pinfu'));
  assert.ok(r.yaku.some((y) => y.id === 'tsumo'));
});

test('riichi pinfu tsumo: 3 han 20 fu = 700/1300', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m789m234p88p567s'),
    winTile: parseTiles('7s')[0],
    isTsumo: true, riichi: 1,
  }));
  assert.equal(r.han, 3);
  assert.equal(r.fu, 20);
  assert.deepEqual([r.pay.ko, r.pay.oya], [700, 1300]);
});

test('chiitoitsu ron: 2 han 25 fu = 1600', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('1133m5577p2299s').concat([W, W]),
    winTile: 0,
  }));
  assert.equal(r.fu, 25);
  assert.equal(r.han, 2);
  assert.equal(r.pay.ron, 1600);
});

test('open yakuhai chun: 1 han 30 fu = 1000 ron', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m99m456p678s'),
    melds: [{ type: 'pon', tile: CHUN, open: true }],
    winTile: parseTiles('4m')[0],
  }));
  assert.equal(r.han, 1);
  assert.equal(r.fu, 30);
  assert.equal(r.pay.ron, 1000);
});

test('open tanyao all-runs ron rounds 20 fu up to 30 (kuipinfu)', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('567m345p22p678s'),
    melds: [{ type: 'chi', tile: parseTiles('2m')[0], open: true }],
    winTile: parseTiles('7m')[0],
  }));
  assert.equal(r.han, 1); // tanyao
  assert.equal(r.fu, 30);
  assert.equal(r.pay.ron, 1000);
});

test('double wind pair gives 2 fu (PML rule), dealer tsumo', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m567m234p567s').concat([EAST, EAST]),
    winTile: parseTiles('7s')[0],
    isTsumo: true, seatWind: EAST, roundWind: EAST,
  }));
  // east pair is yakuhai -> no pinfu; 20 + 2 tsumo + 2 double-wind pair = 24 -> 30
  assert.equal(r.fu, 30);
  assert.equal(r.han, 1); // tsumo only
  const dw = r.fuDetail.find((d) => d.label.includes('Double wind'));
  assert.equal(dw.fu, 2);
  assert.equal(r.pay.each, 500);
});

test('suuankou on tanki ron (single yakuman) = 32000', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('111m333p555s777s99p'),
    winTile: parseTiles('9p')[0],
  }));
  assert.equal(r.tier, 'yakuman');
  assert.equal(r.yakumanCount, 1);
  assert.equal(r.pay.ron, 32000);
});

test('same hand ron on shanpon = sanankou + toitoi, mangan 8000', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('111m333p555s777s99p'),
    winTile: parseTiles('5s')[0],
  }));
  assert.equal(r.yakuman.length, 0);
  assert.equal(r.han, 4);
  assert.equal(r.fu, 50);
  assert.equal(r.tier, 'mangan');
  assert.equal(r.pay.ron, 8000);
});

test('same hand tsumo on 5s = suuankou', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('111m333p555s777s99p'),
    winTile: parseTiles('5s')[0],
    isTsumo: true,
  }));
  assert.equal(r.tier, 'yakuman');
});

test('kokushi musou ron, dealer = 48000', () => {
  const tiles = parseTiles('19m19p19s').concat([EAST, SOUTH, W, N, 31, 32, 33, 33]);
  const r = scoreHand(ctx({
    concealed: tiles,
    winTile: 33,
    seatWind: EAST,
  }));
  assert.equal(r.tier, 'yakuman');
  assert.equal(r.pay.ron, 48000);
});

test('ryanpeikou interpretation beats chiitoi', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('223344m667788p55s'),
    winTile: parseTiles('4m')[0],
  }));
  // ryanpeikou 3 + pinfu 1 + tanyao 1 = 5 han -> mangan 8000 (beats chiitoi 1600)
  assert.equal(r.han, 5);
  assert.equal(r.fu, 30);
  assert.equal(r.tier, 'mangan');
  assert.equal(r.pay.ron, 8000);
  assert.ok(r.yaku.some((y) => y.id === 'ryanpeikou'));
});

test('dora / aka / ura counting', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m789m234p88p567s'),
    winTile: parseTiles('7s')[0],
    isTsumo: true, riichi: 1,
    doraIndicators: parseTiles('1m'), // dora = 2m, hand has one
    uraIndicators: parseTiles('7p'),  // ura = 8p, hand has two
    akaCount: 1,
  }));
  assert.equal(r.dora, 1);
  assert.equal(r.ura, 2);
  assert.equal(r.aka, 1);
  // riichi + tsumo + pinfu = 3 yaku han, + 4 dora = 7 han -> haneman
  assert.equal(r.han, 7);
  assert.equal(r.tier, 'haneman');
  assert.deepEqual([r.pay.ko, r.pay.oya], [3000, 6000]);
});

test('honba: ron +300 each, tsumo +100 each', () => {
  const p1 = payments(480, false, false, 2); // 2 han 30 fu ron, 2 honba
  assert.equal(p1.ron, 2600); // ceil100(1920)=2000, +600
  const p2 = payments(480, false, true, 2);
  assert.deepEqual([p2.ko, p2.oya], [700, 1200]);
});

test('basePoints tiers + kiriage + no kazoe yakuman', () => {
  assert.deepEqual(basePoints(4, 30), { base: 2000, tier: 'mangan', kiriage: true });
  assert.deepEqual(basePoints(3, 60), { base: 2000, tier: 'mangan', kiriage: true });
  assert.equal(basePoints(4, 40).tier, 'mangan');   // 2560 capped
  assert.equal(basePoints(3, 50).tier, null);       // 1600, not mangan
  assert.equal(basePoints(2, 25).base, 400);
  assert.equal(basePoints(5, 30).tier, 'mangan');
  assert.equal(basePoints(6, 30).tier, 'haneman');
  assert.equal(basePoints(8, 30).tier, 'baiman');
  assert.equal(basePoints(11, 30).tier, 'sanbaiman');
  assert.equal(basePoints(13, 30).tier, 'sanbaiman'); // kazoe capped
  assert.equal(basePoints(13, 30).base, 6000);
});

test('haitei counts as a yaku', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m789m234p88p567s'),
    winTile: parseTiles('7s')[0],
    isTsumo: true, haitei: true,
  }));
  assert.ok(r.yaku.some((y) => y.id === 'haitei'));
  assert.equal(r.han, 3); // pinfu + tsumo + haitei
});

test('honitsu + yakuhai open hand', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('123m456m99m'),
    melds: [
      { type: 'pon', tile: CHUN, open: true },
      { type: 'chi', tile: parseTiles('6m')[0], open: true },
    ],
    winTile: parseTiles('9m')[0],
  }));
  assert.ok(r.yaku.some((y) => y.id === 'honitsu' && y.han === 2));
  assert.ok(r.yaku.some((y) => y.id === 'chun'));
  assert.equal(r.han, 3);
});

test('tsuuiisou via chiitoi shape is yakuman', () => {
  const r = scoreHand(ctx({
    concealed: [27, 27, 28, 28, 29, 29, 30, 30, 31, 31, 32, 32, 33, 33],
    winTile: 33,
  }));
  assert.equal(r.tier, 'yakuman');
  assert.equal(r.yakuman[0].id, 'tsuuiisou');
});

test('daisangen stacks with tsuuiisou (2x yakuman)', () => {
  const r = scoreHand(ctx({
    concealed: [32, 32, 32, 33, 33, 33, 27, 27, 27, 28, 28],
    melds: [{ type: 'pon', tile: 31, open: true }], // open haku kills suuankou
    winTile: 28,
  }));
  assert.equal(r.tier, 'yakuman');
  assert.equal(r.yakumanCount, 2); // daisangen + tsuuiisou
  assert.equal(r.pay.ron, 64000);
});

test('all-concealed daisangen tanki ron also stacks suuankou (3x)', () => {
  const r = scoreHand(ctx({
    concealed: [31, 31, 31, 32, 32, 32, 33, 33, 33, 27, 27, 27, 28, 28],
    winTile: 28,
  }));
  assert.equal(r.yakumanCount, 3); // daisangen + tsuuiisou + suuankou
  assert.equal(r.pay.ron, 96000);
});

test('no-yaku hand returns null', () => {
  // open hand, no yaku at all: mixed junk with an open pon of simples
  const r = scoreHand(ctx({
    concealed: parseTiles('123m789m11p456s'),
    melds: [{ type: 'pon', tile: parseTiles('3p')[0], open: true }],
    winTile: parseTiles('6s')[0],
  }));
  assert.equal(r, null);
});

test('riichi + pinfu on an all-runs closed ron', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('123m789m11p456s678s'),
    winTile: parseTiles('6s')[0],
    riichi: 1,
  }));
  assert.ok(r);
  assert.equal(r.han, 2); // riichi + pinfu
  assert.equal(r.fu, 30); // 20 + 10 closed ron
});

test('kan fu: closed kan of terminals = 32 fu', () => {
  const r = scoreHand(ctx({
    concealed: parseTiles('234m567m88p567s'),
    melds: [{ type: 'kan', tile: parseTiles('1m')[0], open: false }],
    winTile: parseTiles('7s')[0],
    riichi: 1,
  }));
  const kanDetail = r.fuDetail.find((d) => d.label.includes('Closed kan'));
  assert.equal(kanDetail.fu, 32);
  // 20 + 10 (menzen ron) + 32 = 62 -> 70
  assert.equal(r.fu, 70);
});
