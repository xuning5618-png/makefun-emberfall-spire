# Emberfall Spire
[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/xuning5618-png/makefun-emberfall-spire/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/xuning5618-png/makefun-emberfall-spire/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

A roguelike deckbuilder about climbing a burning tower. Fifteen floors of
branching paths, turn-based card combat, and one very angry heart waiting at
the top: **THE FURNACE HEART**.

Pure HTML/CSS/JavaScript with hand-drawn inline SVG enemies and WebAudio
synthesized sound effects. Zero libraries, zero network requests, zero
external assets - it plays fully offline in a desktop browser.

## How to play

- **The climb:** each run generates a fresh 15-floor map. Pick a glowing node
  to move up: battles, elites (they drop relics), rest sites, shops, treasure
  chests, and the boss on floor 15. A rest site is guaranteed before the boss.
- **Combat:** you have 3 Energy and draw 5 cards per turn. Click a card to
  play it; targeted cards then ask you to click an enemy. Keys `1`-`9` play
  cards, `E` ends the turn, `Esc` pauses, `M` mutes.
- **Intents:** the badge above each enemy shows exactly what it will do next -
  attack damage (and hits), block, buffs, or hexes. Plan your Block around it.
- **Statuses:** Burn ticks at the start of the enemy turn and fades by 1.
  Vulnerable takes +50% damage. Weak deals -25% damage. Strength adds to
  every hit, so multi-hit cards scale beautifully.
- **Deckbuilding:** after each battle, add 1 of 3 cards (29 cards total, all
  upgradeable). Rest to heal 30% or upgrade a card. Spend gold in shops on
  cards, relics, or removing your weakest cards. Eight relics bend the rules
  in your favor - if you can take them from elites and treasure chests.
- **Death is final.** The game remembers your best floor and victories.

Enemies: Cinder Imp, Ash Hound, Soot Acolyte, Slag Brute, three elites
(Furnace Knight, Pyre Witch, Obsidian Golem), and the boss, which enrages at
half health.

## Run it

Serve the `game/` folder with any static file server, or use the bundled one:

```sh
node serve.ts        # http://localhost:8093
```

Then open the page in a desktop browser. No build step, no dependencies.
Keyboard and mouse both work; sound starts after your first click.

## Layout

- `game/index.html` - page structure and all CSS
- `game/src/data.js` - cards, enemies, relics (plain data)
- `game/src/engine.js` - run state, map generation, combat rules
- `game/src/render.js` - DOM rendering, enemy SVG art, interaction
- `game/src/audio.js` - WebAudio synthesized sound effects
- `game/src/main.js` - bootstrap, keyboard, ember particles
- `main.ts` - builds the make.fun dossier (`MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts` - local static preview server

## License

MIT - see `LICENSE`.
