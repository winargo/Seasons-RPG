/** Prints the solver's numbers for every board. Run it after changing a board: npm run boards */
import { BOARDS } from '../src/boards';
import { inspect } from '../src/rules/inspect';

let wrong = 0;
console.log('board              from    best ways gate  moss brook wick  uses');
for (const b of BOARDS) {
  const r = inspect(b);
  if (!r) { console.log(`${b.name.padEnd(18)} CANNOT BE FINISHED`); wrong++; continue; }
  const ok = r.all.moves === b.best;
  if (!ok) wrong++;
  const uses = Object.entries(r.tricks).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ');
  console.log(
    `${b.name.padEnd(18)} ${b.from.padEnd(7)} ${String(r.all.moves).padStart(4)} ${String(r.all.ways).padStart(4)} ${String(r.gate.moves).padStart(4)}` +
    `  ${String(-r.saves.moss).padStart(4)} ${String(-r.saves.brook).padStart(5)} ${String(-r.saves.wick).padStart(4)}  ${uses}${ok ? '' : `   <- boards.ts says ${b.best}`}`,
  );
}
if (wrong) { console.log(`\n${wrong} board(s) need fixing in src/boards.ts`); process.exitCode = 1; }
