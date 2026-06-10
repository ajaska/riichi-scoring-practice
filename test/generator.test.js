import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateHand, DEFAULT_SETTINGS } from '../js/generator.js';
import { toCounts } from '../js/tiles.js';

test('generator produces 500 valid scorable hands', () => {
  for (let i = 0; i < 500; i++) {
    const { ctx, result, redTiles } = generateHand(DEFAULT_SETTINGS);

    // scorable with at least one yaku (or yakuman)
    assert.ok(result, `hand ${i} unscorable`);
    assert.ok(result.yaku.length > 0 || result.yakuman.length > 0);
    assert.ok(result.pay.total > 0);

    // hand shape: concealed = 14 - 3 per meld (kan shows 4 tiles but is one set)
    assert.equal(ctx.concealed.length, 14 - 3 * ctx.melds.length, `hand ${i} shape`);
    assert.ok(ctx.concealed.includes(ctx.winTile), `hand ${i} winTile in hand`);

    // physical tile limit: every tile id used at most 4 times across
    // concealed + melds + dora/ura indicators
    const counts = toCounts(ctx.concealed);
    for (const m of ctx.melds) {
      if (m.type === 'chi') { counts[m.tile]++; counts[m.tile + 1]++; counts[m.tile + 2]++; }
      else counts[m.tile] += m.type === 'kan' ? 4 : 3;
    }
    for (const t of [...ctx.doraIndicators, ...ctx.uraIndicators]) counts[t]++;
    for (let t = 0; t < 34; t++) assert.ok(counts[t] <= 4, `hand ${i} tile ${t} x${counts[t]}`);

    // red fives only on fives actually in the hand, max one per suit
    assert.ok(redTiles.length <= 3);
    assert.equal(new Set(redTiles).size, redTiles.length);
    assert.equal(redTiles.length, ctx.akaCount);

    // riichi only on closed hands
    if (ctx.riichi) assert.ok(ctx.melds.every((m) => m.type === 'kan' && !m.open));

    // ura only with riichi
    if (!ctx.riichi) assert.equal(ctx.uraIndicators.length, 0);

    // dora indicators: 1 + number of kans
    const kans = ctx.melds.filter((m) => m.type === 'kan').length;
    assert.equal(ctx.doraIndicators.length, 1 + kans);
  }
});

test('generator respects closed-only settings', () => {
  const settings = { ...DEFAULT_SETTINGS, openHands: false, kans: false, honba: false };
  for (let i = 0; i < 100; i++) {
    const { ctx } = generateHand(settings);
    assert.equal(ctx.melds.length, 0);
    assert.equal(ctx.honba, 0);
  }
});
