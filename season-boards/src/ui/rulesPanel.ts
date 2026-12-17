import { PALETTE } from '../view/palette';

const rows = [
  ['spring', 'Spring', 'Vines grow a bridge over the river. Everywhere else the water is deep. Brambles block the way.'],
  ['summer', 'Summer', 'The river dries up and you can walk on its bed. Brambles still block the way.'],
  ['autumn', 'Autumn', 'The water is deep again. A step with the wind carries you two tiles, even over water. Brambles die back.'],
  ['winter', 'Winter', 'The river is ice and you slide across it. Snow fills the hollows and blocks them.'],
] as const;

export function fillRules(dialog: HTMLDialogElement): void {
  dialog.innerHTML = `
    <h2 id="rules-title" tabindex="-1" autofocus>How the seasons work</h2>
    <dl>${rows.map(([id, name, text]) => `<div style="background:${PALETTE[id].field}"><dt>${name}</dt><dd>${text}</dd></div>`).join('')}</dl>
    <p>The season turns every four moves. If the new season makes your tile unsafe, you wash back to the last patch of grass you stood on.</p>
    <p>Three stars: reach the gate, carry every seed, and stay within the move target. Every board can be done without a helper.</p>
    <p>Move by swiping, tapping a ring, or with the arrow keys. <kbd>Z</kbd> undoes, <kbd>Space</kbd> waits, <kbd>R</kbd> restarts, and holding <kbd>1</kbd> to <kbd>4</kbd> shows the board in another season.</p>
    <button type="button" class="solid" value="close">Back to the valley</button>`;
  dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}
