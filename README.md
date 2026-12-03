[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/pranatakripto95/ember-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/pranatakripto95/ember-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember Racing Game — Ember Grand Prix: Cinder Circuit

An original top-down 2D canvas racing game, built for the [make.fun bounty "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000). No libraries, no network requests — plain static files under `game/` that open in desktop Chrome and play offline.

## The race

Three laps of the **Cinder Circuit**, a closed loop with a fast bottom straight, a tight hairpin, red-and-white kerbs and an S-curve across the top where braking early is what wins. You start last (P4) against three rivals — Blaze, Cinder and Ash — each with their own pace, line and aggression, plus rubber-banding so the field stays close for the whole race.

- **3 cars to pick from**, each with a different silhouette and feel: Ember GT (balanced), Comet Dart (fastest flat-out, slides wide — brake early), Gecko Grip (slowest on the straight, quickest out of the hairpin).
- **Real race rules**: 16 checkpoints per lap, so cutting a corner can never steal a lap; a start-lights countdown (3 reds, then green); lap counter, race timer, best lap, live position, speedometer and a minimap.
- **Feel**: drift on hard cornering with skid marks and smoke, off-track slowdown on the grass, speed lines and camera shake flat-out, car-to-car bumps, a wrong-way warning, and a results screen with best laps.
- **Sound**: fully synthesized with WebAudio — engine hum, skid noise, light beeps, finish fanfare. No audio files. M toggles mute.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ or S / ↓ | Accelerate / brake & reverse |
| A / D or ← / → | Steer |
| Space | Brake |
| 1 / 2 / 3 | Pick a car (menu) |
| Enter | Start / race again |
| R | Reset to the grid |
| P | Pause |
| M | Mute |

Mouse works too: click a car card and the START RACE button on the menu.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser. Screenshot presets for testing: `?shot=start`, `?shot=race`, `?shot=finish`.

## Source layout

| File | Job |
| --- | --- |
| `game/src/main.js` | Game state machine, frame loop, lap counting, camera |
| `game/src/track.js` | Cinder Circuit spline, checkpoints, on-track tests |
| `game/src/cars.js` | Car definitions and arcade physics (drift, grip, off-track) |
| `game/src/opponents.js` | Rival AI driving, rubber-banding, positions |
| `game/src/render.js` | World, cars, HUD, minimap, menus, results |
| `game/src/input.js` | Keyboard + mouse input |
| `game/src/audio.js` | Synthesized WebAudio sounds |
| `game/src/shots.js` | Screenshot presets (real renders of the live game) |
| `main.ts` | Hands `game/` + `screenshots/` to `/output` with a dossier |
| `vendor/makefun-game.ts` | make.fun kit library, unchanged |

## License

MIT — see [LICENSE](LICENSE).
