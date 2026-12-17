import type { BoardSource, Dir, HelperId, Season } from '../rules/rules';
import { PALETTE } from '../view/palette';

export const HELPER_INFO: Record<HelperId, { name: string; does: string; from: number; picture: string }> = {
  moss: {
    name: 'Moss', does: 'Holds the season for 4 more moves', from: 5,
    picture: '<ellipse cx="24" cy="40" rx="17" ry="3.5" fill="#20302a" opacity=".2"/><rect x="10" y="31" width="7" height="9" rx="3" fill="#b7c76a"/><rect x="28" y="31" width="7" height="9" rx="3" fill="#b7c76a"/><circle cx="40" cy="25" r="6" fill="#b7c76a"/><path d="M6 34C8 13 17 11 22 11s14 2 16 23z" fill="#3d7a4a"/><circle cx="18" cy="21" r="4" fill="#7fb35f"/><circle cx="27" cy="25" r="3.5" fill="#7fb35f"/><circle cx="14" cy="29" r="2.5" fill="#7fb35f"/><circle cx="42" cy="24" r="1.4" fill="#20302a"/>',
  },
  brook: {
    name: 'Brook', does: 'Lets you swim for 3 moves', from: 6,
    picture: '<path d="M2 33c6-4 10-4 14 0s10 4 16 0 10-4 14 0v12H2z" fill="#3594c9"/><path d="M10 38c-1-9 0-14 1-17C13 12 18 8 24 8s11 4 13 13c1 3 2 8 1 17z" fill="#8a5636"/><circle cx="12.5" cy="16" r="2.6" fill="#6f4229"/><circle cx="35.5" cy="16" r="2.6" fill="#6f4229"/><path d="M14 25c0-5 4-7 10-7s10 2 10 7c0 6-4 9-10 9s-10-3-10-9z" fill="#f0dcc0"/><circle cx="17.5" cy="18" r="1.9" fill="#20302a"/><circle cx="30.5" cy="18" r="1.9" fill="#20302a"/><path d="M20.5 22.5c0-1.2 1.6-1.7 3.5-1.7s3.5.5 3.5 1.7-1.9 2.7-3.5 2.7-3.5-1.5-3.5-2.7z" fill="#20302a"/><path d="M24 25v2.5m0 0c-1 1.3-2.7 1.3-3.5.3m3.5-.3c1 1.3 2.7 1.3 3.5.3M16 25.5l-8-1.5m8 4l-7.5 1.5M32 25.5l8-1.5m-8 4l7.5 1.5" fill="none" stroke="#20302a" stroke-width="1.2" stroke-linecap="round"/><path d="M2 38c6-4 10-4 14 0s10 4 16 0 10-4 14 0" fill="none" stroke="#83cdec" stroke-width="2.5"/>',
  },
  wick: {
    name: 'Wick', does: 'Brings the next season now', from: 7,
    picture: '<path d="M2 30l14-4-11 13 17-9z" fill="#27406e"/><path d="M20 26C10 22 7 12 8 4c8 3 18 9 21 18z" fill="#3f61a0"/><ellipse cx="26" cy="26" rx="13" ry="8" fill="#27406e"/><path d="M20 31c5 4 13 3 17-3-5-1-11-1-17 3z" fill="#fff"/><circle cx="36" cy="22" r="6.5" fill="#27406e"/><path d="M33 26c3 3 7 2 9-2-3-1-6-1-9 2z" fill="#d63a3a"/><path d="M42 20l5 2-5 2z" fill="#f6c945"/><circle cx="37.5" cy="20.5" r="1.5" fill="#fff"/>',
  },
};

export const star = (on: boolean): string =>
  `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8c.9 0 1.3.6 1.7 1.5l2 4.6 5 .5c1.9.2 2.4 1.7 1 3l-3.8 3.3 1.2 4.9c.4 1.8-.9 2.7-2.5 1.7L12 18.7l-4.6 2.6c-1.6 1-2.9.1-2.5-1.7l1.2-4.9-3.8-3.3c-1.4-1.3-.9-2.8 1-3l5-.5 2-4.6c.4-.9.8-1.5 1.7-1.5z"/></svg>`;

const TURN: Record<Dir, number> = { right: 0, down: 90, left: 180, up: 270 };
export const windArrow = (dir: Dir): string =>
  `<svg class="wind" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${TURN[dir]}deg)"><path d="M2 8h11M5 16h8M13 5l8 7-8 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** A small picture of the real board, for the map. */
export function thumbnail(source: BoardSource, season: Season): string {
  const p = PALETTE[season];
  const h = source.rows.length, w = source.rows[0]!.length;
  const side = Math.max(w, h);
  const dx = (side - w) / 2, dy = (side - h) / 2;
  const cells = source.rows.flatMap((row, y) => [...row].map((m, x) => {
    const cx = x + dx + 0.5, cy = y + dy + 0.5;
    if (m === '~' || m === 'v') return `<rect x="${x + dx}" y="${y + dy}" width="1.04" height="1.04" fill="${p.river}"/>${m === 'v' && season === 'spring' ? `<rect x="${x + dx}" y="${cy - 0.3}" width="1" height=".6" fill="${p.bramble2}"/>` : ''}`;
    if (m === '#') return `<circle cx="${cx}" cy="${cy}" r=".42" fill="${p.tree}"/>`;
    if (m === 'b') return season === 'spring' || season === 'summer' ? `<circle cx="${cx}" cy="${cy}" r=".4" fill="${p.bramble}"/>` : `<path d="M${cx - 0.3} ${cy}h.6" stroke="${p.bramble}" stroke-width=".14"/>`;
    if (m === 'o') return `<ellipse cx="${cx}" cy="${cy}" rx=".38" ry=".3" fill="${season === 'winter' ? '#fff' : p.tuft}"/>`;
    if (m === '*') return `<circle cx="${cx}" cy="${cy}" r=".24" fill="#ffcf33" stroke="#a8690a" stroke-width=".1"/>`;
    if (m === 'G') return `<rect x="${cx - 0.36}" y="${cy - 0.36}" width=".72" height=".72" rx=".12" fill="#b3402e"/>`;
    return '';
  })).join('');
  return `<svg class="thumb" viewBox="-.3 -.3 ${side + 0.6} ${side + 0.9}" aria-hidden="true"><rect x="${dx - 0.2}" y="${dy + 0.1}" width="${w + 0.4}" height="${h + 0.4}" rx=".5" fill="${p.soil}"/><rect x="${dx - 0.2}" y="${dy - 0.2}" width="${w + 0.4}" height="${h + 0.4}" rx=".5" fill="${p.grass}"/>${cells}</svg>`;
}
