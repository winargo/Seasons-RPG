# Seasons RPG prototype

A turn-based countryside puzzle adventure. The season changes every four moves, and each season changes the board.

This is stage 1 of the build plan: 20 boards, three helpers and simple drawn art. It has one job, which is to find out whether the season board is fun. There is no village, gacha, account or server yet.

## Play it

Double-click `dist/index.html`. The whole game is in that one file, so you can also send it to testers or upload it to any web host or itch.io.

## Work on it

You need Node 22.12 or newer.

```
npm install
npm run dev      # live version that updates as you edit
npm test         # rules, helpers, and proof that all 20 boards can be finished
npm run build    # type check, then rebuild dist/index.html
```

## How it plays

| Season | What changes |
| --- | --- |
| Spring | Vines grow bridges. Other water is deep. Brambles block. |
| Summer | Rivers dry up. Brambles still block. |
| Autumn | Water is deep. A step with the wind carries you two tiles. Brambles die back. |
| Winter | Rivers are ice and you slide. Snow fills hollows and blocks them. |

If your tile turns unsafe, you wash back to the last grass you stood on.

Stars: one for reaching the gate, two with every seed, three within the move target. The target is the proven shortest answer plus two.

| Helper | Joins at board | Effect, once per board |
| --- | --- | --- |
| Moss | 6 | Holds the season for 4 more moves |
| Brook | 7 | Swims for 3 moves |
| Wick | 8 | Brings the next season now |

Controls: arrow keys or WASD, swipe, or tap a ring. `Z` undo, `Space` wait, `R` restart, `Esc` map. Hold `1` to `4`, or hold a season at the top, to preview the board in that season.

## Testing with people

The gate for this stage is 10 of 20 testers coming back on another day without a reminder.

The map has a **Copy play notes** button at the bottom. It copies the days played, stars, moves, restarts, undos and time for each board. Ask testers to send that back. Nothing is sent automatically, and progress stays in the tester's own browser.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/rules/rules.ts` | All game rules, with no drawing or browser code. A server can run this file later to check scores. |
| `src/rules/solver.ts` | Finds the shortest answer to any board |
| `src/boards.ts` | The 20 boards, as text you can edit |
| `src/view/` | The PixiJS board, colours, weather and drawn art |
| `src/ui/` | Map, rules panel and helper pictures |
| `src/save.ts` | Progress in the browser |

## Make new boards

Edit the rows in `src/boards.ts`, then check them:

```
npm run boards
```

Or let the computer search for some. This looks for spring boards that use the ice, where Wick helps most. It takes about a minute:

```
npm run find-boards -- --from=spring --seeds=2 --min=10 --max=14 --need=slide --helps=wick --tries=2000
```

## Swap in real art

Every picture is drawn by a function in `src/view/art.ts`. Replace them one at a time with PixiJS sprites. The rules and boards do not change.
