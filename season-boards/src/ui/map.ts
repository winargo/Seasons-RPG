import { BOARDS, REGIONS } from '../boards';
import { save, record } from '../save';
import { SEASONS, target } from '../rules/rules';
import { PALETTE } from '../view/palette';
import { star, thumbnail } from './pictures';

/** Beaten boards are open, and so are the next two, so nobody gets stuck on one. */
export function isOpen(index: number): boolean {
  let ahead = 0;
  for (let i = 0; i < index; i++) if (!(save.boards[BOARDS[i]!.id]?.stars)) ahead++;
  return ahead < 2 || Boolean(save.boards[BOARDS[index]!.id]?.stars);
}

export const nextBoard = (): number => {
  const i = BOARDS.findIndex((b) => !save.boards[b.id]?.stars);
  return i < 0 ? 0 : i;
};

export function playNotes(): string {
  const played = BOARDS.filter((b) => save.boards[b.id]?.starts);
  const lines = played.map((b) => {
    const r = record(b.id);
    return `${b.name}: ${r.stars}/3 stars, ${r.best || '-'} moves (target ${target(b)}), ${r.starts} starts, ${r.undos} undos, ${Math.round(r.seconds)}s, helpers: ${r.helpers.join(' ') || 'none'}`;
  });
  return [`Seasons RPG prototype`, `Days played: ${save.days.length} (${save.days.join(', ')})`, `Boards finished: ${played.filter((b) => record(b.id).stars).length} of ${BOARDS.length}`, ...lines].join('\n');
}

export function drawMap(host: HTMLElement, go: (index: number) => void, showRules: () => void): void {
  const total = BOARDS.reduce((n, b) => n + (save.boards[b.id]?.stars ?? 0), 0);
  const next = nextBoard();
  const begun = total > 0;
  host.innerHTML = `
    <header class="title">
      <h1>Seasons RPG</h1>
      <p>Every four moves the season turns, and the whole valley changes. Carry the seeds to the gate.</p>
      <div class="start">
        <button type="button" class="solid" id="go-on">${begun ? `Continue: ${BOARDS[next]!.name}` : 'Start walking'}</button>
        <button type="button" class="plain" id="show-rules">How the seasons work</button>
      </div>
      <figure>
        <div>${SEASONS.map((s) => thumbnail(BOARDS[8]!, s)).join('')}</div>
        <figcaption>The same board in spring, summer, autumn and winter</figcaption>
      </figure>
    </header>
    ${REGIONS.map((region, r) => {
      const p = PALETTE[region.season];
      const boards = BOARDS.slice(r * 5, r * 5 + 5).map((b, k) => {
        const i = r * 5 + k;
        const got = save.boards[b.id]?.stars ?? 0;
        const open = isOpen(i);
        return `<li><button type="button" data-board="${i}" ${open ? '' : 'disabled'} aria-label="${b.name}, ${open ? `${got} of 3 stars` : 'not open yet'}">
          ${thumbnail(b, b.from)}<span class="name">${b.name}</span><span class="stars">${open ? [0, 1, 2].map((s) => star(s < got)).join('') : 'Not open yet'}</span></button></li>`;
      }).join('');
      return `<section class="region" style="--field:${p.field};--field2:${p.field2}"><div><h2>${region.name}</h2><p>${region.note}</p><ol>${boards}</ol></div></section>`;
    }).join('')}
    <footer>
      <p>${total} of ${BOARDS.length * 3} stars. Progress stays in this browser.</p>
      <button type="button" class="plain" id="copy-notes">Copy play notes</button>
      <p id="copied" aria-live="polite">Testing the game? Send these notes back to the developer.</p>
      <textarea id="notes" readonly hidden rows="8" aria-label="Play notes"></textarea>
    </footer>`;
  host.querySelectorAll<HTMLButtonElement>('[data-board]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.board))));
  host.querySelector('#go-on')!.addEventListener('click', () => go(next));
  host.querySelector('#show-rules')!.addEventListener('click', showRules);
  host.querySelector('#copy-notes')!.addEventListener('click', async () => {
    const said = host.querySelector<HTMLElement>('#copied')!;
    try {
      await navigator.clipboard.writeText(playNotes());
      said.textContent = 'Copied. Paste them into a message.';
    } catch {
      const box = host.querySelector<HTMLTextAreaElement>('#notes')!;
      box.hidden = false;
      box.value = playNotes();
      box.select();
      said.textContent = 'Copying is blocked here. Select the text below and copy it.';
    }
  });
}
