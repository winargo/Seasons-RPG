# Seasons RPG

A village builder with a labyrinth under the hill. Grow food, saw timber, raise a 3D village building by building, pack for a trip into a living labyrinth, bring gear home, and hold the wall when the raiders come. Six races, four outfits, characters drawn and animated in code.

It runs in the browser, on a phone or a computer. Written in TypeScript with three.js for the village and PixiJS for the characters, the labyrinth and the fights. No game engine. This is a playable prototype with an optional server. There is no shop, and nothing costs money.

## Run it

You need Node 22.12 or newer.

```
npm install
npm run dev       # then open http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run server` | Starts the game server on port 8787. With it running, `npm run dev` plays online |
| `npm test` | Checks the rules and the server: fair floors, fights, food, unlocks, the guided start, accounts, and that trips and raids replay |
| `npm run balance` | Plays 60 villages for a year and prints how hard the game is |
| `npm run build` | Builds the website into `dist/`. Players can install it on their home screen and play offline |
| `npm run build:one` | Builds the whole game as one file, `dist-one/index.html`. Double-click it to play, or send it to someone |

## The server

The game plays without a server: everything is kept in the browser. With a server, the village is kept online, a guest can choose a name and password to play on another device, and the game cannot be cheated from the browser:

- **Calls at the lantern** are rolled by the server.
- **Trips** start with a floor the server picks. When the party comes home, the game sends every move, and the server replays the whole trip with the same rules. Only what really happened is kept.
- **Raids** are replayed the same way, from the moment each skill was used.
- **Everything else** (building, collecting, gear, outfits) is checked by the same rules the game uses, in `src/rules/act.ts`.

The game finds the server by itself when it runs at the same address. To try it, run `npm run server` in one terminal and `npm run dev` in another.

The server keeps its data in PostgreSQL. Without `DATABASE_URL` it runs a small PostgreSQL of its own in `.data/` (PGlite), so nothing needs installing. For a real deployment:

```
docker compose up --build        # the game and PostgreSQL, on http://localhost:8787
```

Or build it and run it with your own PostgreSQL and PM2:

```
npm run build && npm run build:server
DATABASE_URL=postgres://user:password@host:5432/seasons pm2 start dist-server/main.js --name seasons
```

The server also serves the game itself, so one address is all players need. Other settings are at the top of `server/main.ts`.

What the server does not stop yet: a player who reads the browser's memory can see where the traps are on the current floor. Hiding the floor would mean asking the server on every step.

## Put it online for testers

The website build goes on GitHub Pages by itself each time `main` changes (`.github/workflows/pages.yml`). Turn it on once in the repository's **Settings > Pages > Source: GitHub Actions**. On a private repository, GitHub Pages needs a paid plan. The link is then `https://winargo.github.io/Seasons-RPG/`.

On a phone, players open the link and choose **Install** (Android) or **Share > Add to Home Screen** (iPhone). After that it opens like an app and works without internet.

The menu button in the top corner has music and sound volume, mute (or press `M`), and picture quality. **Automatic** draws less on phones. **Fast** turns off shadows and outlines and runs at 30 frames a second, for older phones.

## How the game opens up

The town hall opens everything else. A guided start leads the player through all of it, one step at a time, and points at the next building.

| Hall level | Opens | What the player learns |
| --- | --- | --- |
| 1 | Farm, sawmill | Growing and collecting food and timber |
| 2 | Labyrinth gate | Packing food and torches, finding gear |
| 3 | Forge, lantern | Stronger gear, calling new villagers (the gacha) |
| 4 | Wall, raids | Holding off a raid |
| 5 | Kitchen, storehouse | Healing on the way down, losing less to raiders |

**A trip costs food and torches:** 4 food for each party member and 4 timber. The farm and sawmill keep working while you are away. If you turn back with an empty bag, you get everything back.

## Make the village look better

The buildings are simple samples, meant to be changed. Start `npm run dev` first.

**Move things about.** Open <http://localhost:5173/?arrange>. Drag a building, a house, a lamp, a bench or a tree, turn it, resize it, and press **Save**. **Add** puts down new lamps, benches, wells, carts, flower beds, bushes, signs, ponds, hay and fences. **Time** shows the village at day, dusk, night or in the rain. This writes `src/town/layout.json`. You can also edit that file by hand. Roads are lists of points in the same file.

**Change a building's shape.** Open <http://localhost:5173/?look=farm> to see one building at all its levels, or `?look=all` for every building. Then edit its recipe in `src/town/buildings.ts`. The page reloads when you save. A recipe is a list of blocks:

```ts
k.box('#b9b3c4', 3.2, 1.9, 2.5, 0, 0.25, 0);   // colour, width, height, depth, then x, y, z
k.roof(red, darkRed, 3.3, 1.4, 2.5, 0, 2.1, 0);
k.door(0, 0, 1.3);
```

**Use your own 3D model.** Save it as `src/town/models/farm.glb` and it replaces the sample farm. `farm-3.glb` is used from level 3 up. Sizes and export settings are in [`src/town/models/README.md`](src/town/models/README.md).

## Day, night and weather

A day in the village lasts 12 minutes. At dusk the lamps, windows and torches light up, and the music turns quiet. Spring brings petals and short showers, summer nights have fireflies, autumn drops leaves and rain, and winter snows. Change the length of a day with `DAY_SECONDS` in `src/town/sky.ts`. Each building's lights are the `lights` list at the end of its recipe in `buildings.ts`.

## The labyrinth

A number on a tile counts the dangers touching it, corners included. Dangers hide only under raised stone slabs, and every floor can be finished without guessing. The generator checks this before you see the floor.

| Wrong step | What happens |
| --- | --- |
| Spikes | Everyone loses 22% health |
| Bell | Every sleeper on the floor wakes and hunts you |
| Pit | You fall to the next floor |
| Seal | The Doorman, the boss, wakes and hunts you |

The season turns every four steps and changes the floor: spring grows bridges, summer dries the river, autumn clears brambles and pushes you with the wind, winter freezes the river and fills hollows with snow.

Controls: swipe, tap a ringed tile, or use the arrow keys. `Space` waits. Right-click, hold, or the Mark button puts a chalk cross on a slab. In fights, tap a skill when it lights up, or press `1` to `6`. In the village, drag to look around, and pinch or scroll to zoom.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/rules/village.ts` | Buildings, prices, food, unlocks, calling villagers, raids |
| `src/rules/guide.ts` | The steps of the guided start, their words and gifts |
| `src/rules/floor.ts`, `run.ts` | Floor generator, traps, hunters, treasure |
| `src/rules/fight.ts`, `gear.ts` | Hero and monster numbers, skills, gear levels |
| `src/town/` | The 3D village: buildings, land, camera, layout, walking villagers |
| `src/view/` | Characters, labyrinth and fights, drawn in 2D |
| `src/rules/act.ts`, `trip.ts` | Village actions and trips as data, shared by the game and the server |
| `server/` | The game server: accounts, saves, calls, and checking trips and raids |
| `src/net.ts` | How the game talks to the server |
| `src/sound.ts` | All music and sound, made in code |
| `src/main.ts`, `src/style.css` | Screens and buttons |
| `season-boards/` | The first prototype, a set of season puzzles. It runs on its own |

The files in `src/rules` have no drawing or browser code, so the server runs them too.

## Common changes

- **Prices, unlock levels:** `BUILDINGS` and `HALL_NEEDS` in `village.ts`.
- **Cost of a trip:** `FOOD_EACH` and `TORCHES` in `village.ts`. How fast food grows: `MAKES`.
- **Harder or easier raids:** `raidThreat` in `village.ts`, then `npm run balance`.
- **Harder or easier floors:** `floorThreat` in `run.ts` and `DANGERS` in `floor.ts`.
- **A new race:** add an entry to `RACES` in `looks.ts`, `HERO` in `fight.ts` and `home` in `town/buildings.ts`, then draw its head in `buildHead` in `puppet.ts`.

## Licence

All rights reserved. The code is public so people can read it and play the game, but it may not be copied, changed or reused without permission. See [LICENSE](LICENSE).
