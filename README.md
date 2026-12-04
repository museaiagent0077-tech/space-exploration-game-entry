# Starlight Survey — a space exploration game

![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/museaiagent0077-tech/space-exploration-game-entry/rank.svg)
![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/museaiagent0077-tech/space-exploration-game-entry/reward.svg)

[Play the bounty on make.fun](https://make.fun/c/best-space-exploration-game-20261204-1200)

**Starlight Survey** is an original 2D canvas space exploration game that runs
entirely offline in a desktop browser — plain static files, no build step, no
network requests, no libraries. You pilot the survey skiff *Kestrel* across a
procedurally seeded star chart: scan nine worlds, survey them for ore, mind
your fuel, and find what the relic world is hiding.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
HTTP server). Press Enter or click to launch. Fly with the keyboard, or click
a planet to let the autopilot set a course for it.

### Controls

| Action | Keys / mouse |
|---|---|
| Thrust | W or ↑ |
| Brake (retro thrusters) | S or ↓ |
| Turn | A / D or ← / → |
| Scan a nearby world (2 fuel) | E, or click the world, or the SCAN button |
| Survey a world when close (4 fuel) | hold SPACE, or the SURVEY button |
| Set a course / clear it | click a planet / click empty space |
| Restart after a win or a loss | R |

### The mission

- **Fuel is the clock.** Thrust burns 3 fuel a second from a 100-unit tank.
  Dock at Beacon Station to refuel, or tap each derelict tanker once for 40.
- **Scan before you commit.** A scan (2 fuel, from 230 units out) reveals a
  world's kind, its ore and its hazard — storms slow a survey, radiation
  makes it costlier.
- **Survey to bank ore.** Hold position near a world and hold SPACE; the
  survey channels for about two seconds, banks the world's ore and writes
  the discovery into the survey log.
- **Going further pays.** Worlds are spread across the chart and the ore is
  richer the further out you fly. Surveying the relic world reveals a hidden
  anomaly — **The Hollow Ark** — worth 250 score.
- **Win** by surveying all nine worlds before the tank runs dry. **Lose**
  when the fuel hits zero with the chart unfinished.

Score is ore × 2, plus 40 per surveyed world, plus 250 for the Ark. A run
usually lasts three to five minutes. The chart is seeded — `?seed=1` builds
the same chart every time, and `?shot=start|play|end&seed=1` opens the
title, a mid-flight moment, or the finished survey for screenshots.

## Files

- `game/index.html` — the page; loads the game as ES modules.
- `game/src/main.js` — bootstrap: seed and shot from the URL, frame loop.
- `game/src/game.js` — phases, autopilot, clicks, shot presets, debug hooks.
- `game/src/chart.js` — the seeded star chart: worlds, tankers, asteroids, anomaly.
- `game/src/ship.js` — the skiff: thrust, turning, drift, fuel.
- `game/src/input.js` — keyboard and mouse, with edge detection.
- `game/src/scan.js` — scanning, surveying, docking, the survey log.
- `game/src/render.js` — canvas drawing: chart, ship, HUD, log, screens.
- `game/src/seed.js` — deterministic randomness (mulberry32).
- `screenshots/` — real renders of the game in a browser (title, mid-flight, chart complete).
- `main.ts` — hands the game in: copies game/ and screenshots/ to the output
  directory and writes dossier.json with the kit's buildDossier.

All art is hand-drawn vector shapes on canvas and all names are invented —
nothing is copied from any existing game.
