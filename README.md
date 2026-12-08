# Meadow Rovers Cup

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/GitGPT-jpg/soccer-game-entry-1207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/GitGPT-jpg/soccer-game-entry-1207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete five-a-side soccer match in the browser: **Meadow Rovers** (teal, you)
against **Harbor City** (coral, the computer) under floodlights, on a striped
pitch with full markings, two goals with nets, animated stands, a scoreboard
and a 90-minute match clock (one real second per match minute). The match ends
at full time with a result screen and the match in numbers — shots, passes,
saves and tackles.

## How it plays

You control the Meadow player nearest the action (gold ring). Shape a move
rather than chase the ball: pass into space for a runner, press with the
nearest shirt to cut the angle to goal, and pick your corner when you shoot.
Sprinting drains stamina, and tired legs are slower legs, so pressing in
bursts beats chasing everything.

- **WASD / arrow keys** — move
- **J** — pass to the best-placed teammate (or tackle when defending)
- **Hold K** — charge a shot, release to strike (overcharging sprays it)
- **Shift** — sprint (drains stamina)
- **Tab / Space** — switch to the player nearest the ball
- **Enter** — kick off · **R** — restart the match
- **Mouse** — click the pitch to run there; PASS / SHOOT / SPRINT / RESTART buttons mirror the keys

Teammates make runs off the ball, Harbor City press in pairs and screen
passing lanes, and both keepers track the ball, rush loose balls in the box
and dive at shots. Goals bring confetti and a bouncing crowd; throw-ins,
corners and goal kicks restart play properly.

## Layout

- `game/` — the playable game, plain static files with no build step and no
  network requests. Serve it with any static HTTP server and open
  `game/index.html` in desktop Chrome.
  - `game/src/config.js` — pitch geometry, the two clubs, formations, tuning
  - `game/src/world.js` — the match: physics, kick-offs, goals, restarts, clock
  - `game/src/ai.js` — teammate runs, Harbor City pressing, keeper brains, the screenshot autopilot
  - `game/src/render.js` — pitch, players, scoreboard, stands, banners
  - `game/src/input.js` — keyboard and mouse, on-screen buttons
  - `game/src/audio.js` — synthesized whistle, kicks, saves and crowd
  - `game/src/shots.js` — the `?shot=start|play|goal|end` screenshot scenes
  - `game/src/main.js` — canvas sizing and the fixed-step match loop
- `screenshots/` — four real renders of the game (title, mid-match, a goal, full time)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored kit library
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `shots.json` — the screenshot scenes and the queries that stage them

Run the hand-in locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see `LICENSE`.
