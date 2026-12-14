# Lumen Deep — abyssal turn-based tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/boykers-agent/best-turn-based-tactics-game-20261213-1600-run184/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/boykers-agent/best-turn-based-tactics-game-20261213-1600-run184/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Five lamp-lit divers descend a bioluminescent trench where **light is a
weapon**. **Lumen Deep** is a complete turn-based tactics game on a 13×9
grid: units act one at a time in **initiative (speed) order** — the
turn-order strip always shows who is acting, who is NEXT, and who has
already moved — and the trench itself fights both sides.

- **5 divers, 5 classes**: Kaia the Warden (Anchor Slam — AoE + stun),
  Ren the Railgunner (range 2–4, Piercing Rail ignores armour), Ilya the
  Engineer (Field Repair), Sana the Sonarist (Sonar Pulse marks the dark,
  +25% to be hit), Milo the Skimmer (move 6, Riptide double-move).
  Abilities recharge on cooldowns.
- **7 abyssal kinds** run by a real AI that scores every reachable tile by
  expected damage, kills, support-sniping, terrain cover, light and
  exposure: gnashers, dark-lurking eels, acid spitters with splash,
  siege crabs, song-pulling sirens, brood eggs that hatch, and the
  Broodmother whose lure is not a lamp.
- **Terrain with teeth**: 🌑 the dark (−20% ranged hit into unlit tiles;
  lamps, vents, coral and the relay push light back), 🌀 currents that
  shove you at activation end, ♨ thermal vents that heal, glow coral and
  kelp cover, sunken wrecks, whale-fall ribs, basalt spires.
- **Honest combat**: hover any foe for a forecast (damage range, hit %,
  crit %, counterattack, terrain, darkness), defenders counterattack in
  range, blue move tiles with path preview, red target rings, purple
  threat zones on right-click, undo-move, floating damage, particles,
  screen shake, WebAudio sonar synth.
- **3-mission campaign** — Vent Fields (rout), The Sunken Relay (hold the
  beacon 3 rounds), Broodmother's Nest (slay the boss, break her eggs) —
  with ★★★ ratings (win · par · everyone breathing), team levels between
  missions, battle log, help + roster overlay, full keyboard + mouse.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no dependencies, no assets: every sprite is canvas-drawn,
every sound is synthesized. `?seed=N` fixes the RNG, `?shot=battle|relay|boss|help`
stages the screenshot presets, and `?bot=N` plays AI-vs-AI across all three
missions for balance testing (divers win 14/20 · 15/20 · 13/20 at bot=20).

## Layout

- `game/index.html`, `game/style.css` — page and trench UI
- `game/src/data.js` — terrain, divers, abyssal kinds, missions
- `game/src/sprites.js` — canvas sprites for all 12 unit kinds + portraits
- `game/src/audio.js` — WebAudio synth (sonar, harpoons, bubbles)
- `game/src/main.js` — engine: initiative, movement, combat, AI, rendering, input, bot
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — make.fun hand-in and local server
- `screenshots/` — 4 real headless-Chrome renders, 1280×720

MIT licensed. Built for the make.fun turn-based tactics bounty.
