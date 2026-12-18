import type { BoardSource } from './rules/rules';

/**
 * The 20 boards, in playing order, five to a region.
 *   S start   G gate   * seed   . ground   # rock or tree
 *   ~ river   v vine   b bramble   o hollow
 * `best` is the proven shortest answer with every seed and no helper.
 * After editing a board, run `npm run boards` to see its new numbers.
 */
export const REGIONS = [
  { name: 'Thaw Meadow', note: 'Meet the four seasons, one at a time.', season: 'spring' },
  { name: 'Old Orchard', note: 'Three helpers join you. Call one on each board.', season: 'summer' },
  { name: 'Twin Rivers', note: 'Two rivers to cross, and more seeds to find.', season: 'autumn' },
  { name: 'High Pass', note: 'The longest walks in the valley.', season: 'winter' },
] as const;

export const BOARDS: BoardSource[] = [
  {
    id: 'footbridge', name: 'Footbridge', from: 'spring', wind: 'right', best: 8,
    tip: 'In spring, vines grow a bridge over the river. Pick up the seed, then walk to the gate with the lantern.',
    rows: ['S.~..', '..~..', '..v.*', '..~..', '..~.G'],
  },
  {
    id: 'dry-spell', name: 'Dry spell', from: 'spring', wind: 'right', best: 9,
    tip: 'The season turns every four moves. In summer the river dries up, so you can walk across.',
    rows: ['S.~..', '.#~#.', '..~.*', '.#~#.', '..~.G'],
  },
  {
    id: 'tailwind', name: 'Tailwind', from: 'autumn', wind: 'right', best: 7,
    tip: 'In autumn, a step with the wind carries you two tiles, even over water. Watch the leaves for its direction.',
    rows: ['S.~..', '..~#.', '.#~.*', '..~#.', '..~.G'],
  },
  {
    id: 'skating-pond', name: 'Skating pond', from: 'winter', wind: 'right', best: 4,
    tip: 'In winter the river is ice. You slide until something stops you.',
    rows: ['S~~~~', '~~~#~', '~#~~~', '~~~~*', 'G~~~~'],
  },
  {
    id: 'hedgerow', name: 'Hedgerow', from: 'summer', wind: 'up', best: 9,
    tip: 'Brambles block the way in spring and summer. They die back in autumn and winter.',
    rows: ['G~~.b', '.~~b.', '#~~#b', '#~~.*', '#v~#.', '.~~Sb'],
  },
  {
    id: 'slow-afternoon', name: 'Slow afternoon', from: 'summer', wind: 'left', best: 10,
    tip: 'New helper: Moss keeps the season from turning for four more moves. Snow also fills hollows in winter.',
    rows: ['S~..b#', '.~ob#.', '#~o..b', '.~ob..', 'b~G.##', '.~*#..'],
  },
  {
    id: 'otter-creek', name: 'Otter creek', from: 'spring', wind: 'right', best: 8,
    tip: 'New helper: Brook the otter swims you through deep water for three moves.',
    rows: ['b#..o#', 'G#...b', '~~~~v.', '.#b*~~', '...So~', '.b#..o'],
  },
  {
    id: 'early-bird', name: 'Early bird', from: 'autumn', wind: 'right', best: 10,
    tip: 'New helper: Wick the swallow brings the next season right now.',
    rows: ['#o..~.', '.o..~*', 'G#.Svo', '.#.~~.', '...~..', '..~~..'],
  },
  {
    id: 'windfall', name: 'Windfall', from: 'autumn', wind: 'right', best: 12,
    tip: 'Hold a season on the year track to see this board before that season comes.',
    rows: ['S~....', '*~.b*.', '.~....', '.~#...', 'b~.#b.', '.v....', 'G~~b..'],
  },
  {
    id: 'cold-cider', name: 'Cold cider', from: 'winter', wind: 'down', best: 11,
    rows: ['#..~..', '.#~~.S', '..~*.#', '.ov~..', '#..~G.', '..o~*#', '...~..'],
  },
  {
    id: 'heron-steps', name: 'Heron steps', from: 'spring', wind: 'left', best: 15,
    rows: ['...~S~b', 'o.o~.v.', '.G.~#~.', '#.b~.~o', '.#~~#~*', '##v..~.', '.o~..~*'],
  },
  {
    id: 'millrace', name: 'Millrace', from: 'summer', wind: 'left', best: 13,
    rows: ['#~.#..S', '.~.....', '.~o..~~', '#~~~~~.', '~~~**#.', '.~#ooo*', '.~.G..#'],
  },
  {
    id: 'two-ferries', name: 'Two ferries', from: 'autumn', wind: 'left', best: 15,
    rows: ['.#~.~~.', '..~.~G#', '##~*~~.', '.b~b.~S', '**v..v.', 'b.~.#~.', '.#~.~~.'],
  },
  {
    id: 'long-dry', name: 'The long dry', from: 'summer', wind: 'up', best: 13,
    rows: ['G*.....', '~~~~~..', '~*~~~~~', '~~~.#.b', '.Sb..*.', '.b.....', '...#...'],
  },
  {
    id: 'frozen-fork', name: 'Frozen fork', from: 'winter', wind: 'down', best: 15,
    rows: ['..#.#.b', '~..o..b', '~~~v~~~', 'G~~~b*~', '.*.~~~~', '*.##~~~', 'obo.boS'],
  },
  {
    id: 'goat-track', name: 'Goat track', from: 'spring', wind: 'left', best: 17,
    rows: ['.~#So..', 'ov~.#..', '..~.bb~', '~v~~~~~', '~*~...*', '.b~.*##', '..~~.##', '..o~.G.'],
  },
  {
    id: 'thorn-terrace', name: 'Thorn terrace', from: 'autumn', wind: 'down', best: 16,
    rows: ['.b..#S.', '~~*..b#', '.~~v~~~', 'b#..*b.', '....#.*', '~~~~~~v', 'b..G...'],
  },
  {
    id: 'switchback', name: 'Switchback', from: 'summer', wind: 'right', best: 17,
    rows: ['G~~#.#.', '.~#..S.', '.~##*..', '.~..~~~', '.~.~~~~', '*~~~~*o', 'v~~~#.*', '~~~....'],
  },
  {
    id: 'snowmelt', name: 'Snowmelt', from: 'winter', wind: 'down', best: 17,
    rows: ['.*o~.~.', '..~~.v.', '.ov..~.', '..~*.~*', '.~~..~.', '#~.#.~S', '.~G..~o'],
  },
  {
    id: 'last-gate', name: 'The last gate', from: 'spring', wind: 'down', best: 24,
    rows: ['*.ob..S', '~~~~~~v', '..~~~~v', '*#.o..~', '.*~~#~~', '~~~~v~.', '#Gb....', '##b.*..'],
  },
];
