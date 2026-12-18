/**
 * Makes random boards, solves each one, and prints the most interesting.
 *   npm run find-boards -- --from=spring --seeds=2 --min=10 --max=14 --need=slide --helps=wick --tries=2000
 */
import { SEASONS, DIRS, HELPERS, type BoardSource, type Dir, type HelperId, type Season } from '../src/rules/rules';
import { inspect, type Report, type Trick } from '../src/rules/inspect';

const arg = (name: string, fallback: string): string =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

const W = Number(arg('w', '7'));
const H = Number(arg('h', '7'));
const seeds = Number(arg('seeds', '2'));
const min = Number(arg('min', '9'));
const max = Number(arg('max', '14'));
const rivers = Number(arg('rivers', '1'));
const need = arg('need', '').split(',').filter(Boolean) as Trick[];
const tries = Number(arg('tries', '6000'));
const show = Number(arg('show', '3'));
const from = arg('from', '') as Season | '';
const gateMin = Number(arg('gate', '4'));
/** Keep only boards where this helper saves the most moves, and at least two. */
const star = arg('helps', '') as HelperId | '';
let n = Number(arg('seed', '1'));

/** Small seeded random source, so the same command gives the same boards. */
const random = (): number => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const upTo = (k: number): number => Math.floor(random() * (k + 1));

function draft(): BoardSource {
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const put = (mark: string): void => {
    for (let t = 0; t < 40; t++) {
      const x = upTo(W - 1);
      const y = upTo(H - 1);
      if (g[y]![x] === '.') { g[y]![x] = mark; return; }
    }
  };
  for (let r = 0; r < rivers; r++) {
    // A river wanders from one side to the other.
    const down = random() < 0.5;
    const length = down ? H : W;
    const across = down ? W : H;
    let at = 1 + upTo(across - 3);
    const wide = random() < 0.35;
    const vineAt = upTo(length - 1);
    for (let i = 0; i < length; i++) {
      const set = (c: number, m: string): void => { if (c >= 0 && c < across) { if (down) g[i]![c] = m; else g[c]![i] = m; } };
      set(at, i === vineAt && random() < 0.8 ? 'v' : '~');
      if (wide) set(at + 1, '~');
      if (random() < 0.3) {
        at = Math.max(1, Math.min(across - 2, at + pick([-1, 1])));
        set(at, '~');
      }
    }
  }
  for (let i = 1 + upTo(5); i > 0; i--) put('#');
  if (need.includes('bramble') || random() < 0.6) for (let i = 1 + upTo(4); i > 0; i--) put('b');
  if (need.includes('hollow') || random() < 0.5) for (let i = 1 + upTo(3); i > 0; i--) put('o');
  put('S'); put('G');
  for (let i = 0; i < seeds; i++) put('*');
  return { id: 'draft', name: 'Draft', rows: g.map((r) => r.join('')), from: from || pick(SEASONS), wind: pick(DIRS) as Dir, best: 0 };
}

const USEFUL: Trick[] = ['bridge', 'dry', 'glide', 'slide', 'bramble', 'hollow'];

/** Higher is better: many different tricks, few shortest answers, little waiting, helpers that matter differently. */
function rate(r: Report): number {
  const variety = USEFUL.filter((t) => r.tricks[t] > 0).length;
  const gains = Object.values(r.saves);
  const spread = Math.max(...gains) - Math.min(...gains);
  const lead = star ? (r.saves[star] - Math.max(...HELPERS.filter((h) => h !== star).map((h) => r.saves[h]))) * 3 : 0;
  return lead + variety * 4 - Math.log2(r.all.ways) * 1.6 - r.tricks.wait * 3 + Math.min(spread, 4) + (r.all.moves - r.gate.moves) * 0.3;
}

const found: { board: BoardSource; report: Report; score: number }[] = [];
for (let t = 0; t < tries; t++) {
  const board = draft();
  if (!board.rows.join('').includes('S') || !board.rows.join('').includes('G')) continue;
  const report = inspect(board);
  if (!report || report.all.moves < min || report.all.moves > max) continue;
  if (need.some((trick) => !report.tricks[trick]) || report.gate.moves < gateMin) continue;
  if (star && (report.saves[star] < 2 || report.saves[star] < Math.max(...Object.values(report.saves)))) continue;
  found.push({ board: { ...board, best: report.all.moves }, report, score: rate(report) });
}
found.sort((a, b) => b.score - a.score);
console.log(`${found.length} of ${tries} drafts fit`);
for (const { board, report, score } of found.slice(0, show)) {
  const { all, gate, tricks, saves } = report;
  console.log(`\nscore ${score.toFixed(1)}  from ${board.from}, wind ${board.wind}  best ${all.moves} (${all.ways} ways), gate only ${gate.moves}`);
  console.log(`  uses ${Object.entries(tricks).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ')}  helpers save moss ${saves.moss}, brook ${saves.brook}, wick ${saves.wick}`);
  console.log(board.rows.map((r) => `  ${r}`).join('\n'));
  console.log(`  ${all.actions.join(' ')}`);
}
