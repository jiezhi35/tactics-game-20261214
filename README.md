# tactics-game-20261214

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jiezhi35/tactics-game-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jiezhi35/tactics-game-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ember Banner** — a turn-based tactics campaign in the browser. Five heroes
(a knight, an archer, an ember mage, a cleric and a rogue) fight three
battles for a valley: the Ember Ford, the Pinewatch Ruins and Bannerfall
Keep, where slaying Captain Vess ends the war.

## How to play

- **Initiative turns**: units act one at a time, fastest first, with the
  whole round's turn order in the top bar. On your turn, move along the blue
  tiles, then attack, use an ability, or wait. Moves can be undone.
- **Damage forecast**: clicking a foe in reach previews hit chance, the
  damage band, crit chance and whether it will counter — with the reasons
  (cover, high ground, flanking) spelled out before you commit.
- **Terrain changes the plan**: pinewood gives +2 DEF and +15% dodge,
  highland extends ranged reach and damage, rivers force the bridge, ruins
  block shots, and the shrine mends whoever ends a turn on it.
- **Flanking pincers**: strike with an ally on the foe's far side for +3
  damage, +10% hit and a soaring crit chance.
- **Abilities that combine**: Shield Wall, Sky Volley (3×3 arrows), Ember
  Nova (mind the friendly fire), Mend, and Venom Strike — each on a
  cooldown. Hexers can stun; poison ticks at the victim's turn start.
- **Enemy AI** scores every tile and target the way a player reads the
  forecast: expected damage, kills, focusing the wounded, hunting soft
  targets, respecting counters and avoiding the banner's combined reach.
- Three difficulties, survivors level up between maps, campaign progress
  saves locally, and every figure, tile and sound is drawn and synthesised
  in code — no assets, no network, no build step.

Controls: mouse, or arrows/WASD + Enter, `1` attack, `2` ability, `3` wait,
`U` undo, `Esc` cancel, `H` help, `M` mute.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. The game is plain static files under
`game/`; `main.ts` hands it in with the vendored make.fun dossier library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
