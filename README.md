# 点数道場 — Riichi Score Trainer

A self-contained webapp for practicing riichi mahjong score calculation, built for the
[PML Team Tournament 2026](https://scoremj.com/event/50) ruleset (M-League-style rules).

You're shown a random winning hand with full table context (round/seat wind, ron/tsumo,
riichi state, dora indicators, honba). You answer **han**, **fu**, and the **payment**;
the app grades you and shows the complete yaku list, fu itemization, and score arithmetic.

## Tournament rules implemented

- 3 aka dora (red fives), kan dora & ura dora, open tanyao, atozuke
- **Kiriage mangan** — 4 han/30 fu and 3 han/60 fu score as mangan
- **No kazoe yakuman** — non-yakuman hands cap at sanbaiman
- **Double wind pair = 2 fu** (not 4)
- No double yakuman (suuankou tanki etc. are single), but distinct yakuman stack
- Double riichi = 2 han, honba = 300 (100 each on tsumo)
- Haitei / houtei / rinshan appear occasionally (toggle in settings)

Not simulated: pao liability, chankan, tenhou/chiihou (you'll know it when you see it),
nagashi mangan (not in this ruleset), multiple ron (atamahane — irrelevant to scoring a
single hand).

## Running locally

It's plain HTML/CSS/JS with no build step. ES modules require an HTTP server (not `file://`):

```sh
node test/serve.mjs        # http://localhost:8088
# or: python -m http.server 8088
```

## Tests

The scoring engine and hand generator have a test suite (no dependencies):

```sh
node --test "test/*.test.js"
```

## Deploying to GitHub Pages

1. Push this repo to GitHub.
2. Repo **Settings → Pages → Source**: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Visit `https://<user>.github.io/<repo>/`.

No build, no actions, no dependencies.

## Layout

```
index.html        app shell
css/style.css     all styling
js/rules.js       PML ruleset constants
js/tiles.js       tile ids, parsing, dora mapping
js/engine.js      decomposition, yaku, fu, payments
js/generator.js   random winning-hand generator
js/render.js      SVG tile drawing
js/app.js         UI logic, grading, score-table reference
test/             engine + generator tests
```
