# emberfall-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/naufalumer/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/naufalumer/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Emberfall Tactics is a complete turn-based tactics game in the browser: lead a four-hero squad (Warden, Ranger, Pyre Adept, Field Medic) across three missions on an 11x8 grid. Every hero has 2 action points per turn to move, attack, use a cooldown ability, or go on overwatch. Forest cover blunts ranged fire, high ground extends range and damage, flanking adds bonus damage, ember vents burn anyone who ends a turn on them, and a beacon mission can be won by a sprint instead of a slaughter. Enemies plan with the same movement, sight and damage rules you do: husks hunt the weakest hero, spitters shoot from cover, wraiths flank the back line, and the Ember Brute soaks up punishment. Damage is deterministic and forecast before you commit, moves can be undone, and all art and sound are generated in code (canvas painting and WebAudio synthesis) with no network and no libraries.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open `game/index.html`.

## How to play

- Click a hero, click a green tile to move (1 AP), click a red-framed enemy to attack (1 AP).
- Abilities: Shield Wall (+4 cover for Bram and neighbours), Split Volley (two shots), Ember Nova (3x3 blast ignoring cover), Mend (heal 10).
- Overwatch fires on the first enemy that moves into range during the enemy turn.
- Terrain: charwood cover -3 vs ranged, high ground +1 damage and range, stone walls block sight, rivers are impassable, ember vents burn for 3, the beacon wins mission 2.
- Keys: Tab next hero, 1 ability, 2 overwatch, E end turn, M mute.

## Layout

- `game/index.html` — page, layout and styles
- `game/src/data.js` — roster, terrain table, three missions
- `game/src/logic.js` — pure rules: movement, sight, damage, enemy AI
- `game/src/art.js` — all canvas painting (tiles, units, highlights)
- `game/src/audio.js` — WebAudio music and effects
- `game/src/game.js` — input, animation, enemy phase, UI, screenshot staging
- `main.ts` — entry program that hands `game/` and `screenshots/` in with a dossier
- `screenshots/` — four real renders of the game (cover, Ember Nova, beacon, victory)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
