// Ruleset constants for PML Team Tournament 2026 (scoremj.com/event/50)
// M-League-style rules.
export const RULES = {
  startingScore: 25000,
  // Scoring
  kiriageMangan: true,        // 4 han/30 fu and 3 han/60 fu are scored as mangan
  kazoeYakuman: false,        // 13+ han non-yakuman hands cap at sanbaiman
  doubleYakuman: false,       // suuankou tanki, kokushi 13-wait, etc. are single yakuman
  stackedYakuman: true,       // distinct yakuman in one hand add together
  doubleWindPairFu: 2,        // pair of a wind that is both seat AND round wind: 2 fu total
  honbaValue: 300,            // 300 per honba on ron, 100 from each player on tsumo
  // Han values
  doubleRiichiHan: 2,
  // Dora
  akaDora: 3,                 // one red 5 in each suit
  kanDora: true,
  uraDora: true,
  // Yaku availability
  openTanyao: true,
  renhou: false,
  nagashiMangan: false,
};
