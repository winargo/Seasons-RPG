import type { Season } from '../rules/rules';

export interface Palette {
  /** The wide fields around the board, light and dark. */
  field: string;
  field2: string;
  furrow: string;
  grass: string;
  grass2: string;
  tuft: string;
  soil: string;
  /** River: surface, highlight and bank. */
  river: string;
  riverLight: string;
  bank: string;
  tree: string;
  treeLight: string;
  trunk: string;
  rock: string;
  rockLight: string;
  bramble: string;
  bramble2: string;
  berry: string;
}

export const PALETTE: Record<Season, Palette> = {
  spring: {
    field: '#c9e68f', field2: '#bcdc7c', furrow: '#add06b',
    grass: '#8ccb5e', grass2: '#82c154', tuft: '#62a53c', soil: '#7b5536',
    river: '#3594c9', riverLight: '#83cdec', bank: '#4f8f36',
    tree: '#f291b2', treeLight: '#fbbdd0', trunk: '#6d4732',
    rock: '#8b9290', rockLight: '#b4bab5', bramble: '#2f7036', bramble2: '#4a9447', berry: '#e0346a',
  },
  summer: {
    field: '#ffd85e', field2: '#f8cb45', furrow: '#eebb30',
    grass: '#a8c547', grass2: '#9dba3d', tuft: '#7d9a28', soil: '#8a5c33',
    river: '#dcb57c', riverLight: '#ecd0a2', bank: '#b5884d',
    tree: '#2f8a4c', treeLight: '#55ab60', trunk: '#6d4732',
    rock: '#98958a', rockLight: '#c2beb0', bramble: '#22613a', bramble2: '#3a8449', berry: '#f5f0dc',
  },
  autumn: {
    field: '#ef9350', field2: '#e6853f', furrow: '#d87530',
    grass: '#dfab48', grass2: '#d5a03d', tuft: '#b57c22', soil: '#74472c',
    river: '#2c7392', riverLight: '#6fb0c4', bank: '#a56f22',
    tree: '#c53c28', treeLight: '#e2633b', trunk: '#57372a',
    rock: '#87807a', rockLight: '#aca49c', bramble: '#8d6138', bramble2: '#a87a4a', berry: '#a2331f',
  },
  winter: {
    field: '#cde2ee', field2: '#bfd8e7', furrow: '#aecbdd',
    grass: '#f4f9fb', grass2: '#e7f1f6', tuft: '#c3d7e2', soil: '#6f7f8d',
    river: '#93cfe9', riverLight: '#d9f2fb', bank: '#b3d0df',
    tree: '#4f7c78', treeLight: '#ffffff', trunk: '#5a4a45',
    rock: '#8793a0', rockLight: '#ffffff', bramble: '#8c7d78', bramble2: '#a89b96', berry: '#ffffff',
  },
};

export const INK = '#20302a';
export const PLAYER = { coat: '#3c3a9c', coatDark: '#2c2a78', hat: '#f6c945', hatDark: '#d79f22', band: '#d63a3a', face: '#f3cba4' };
export const SEED = { shell: '#ffcf33', shine: '#fff1b0', rim: '#a8690a', leaf: '#2f8a4c' };
export const GATE = { wood: '#b3402e', dark: '#84281c', lamp: '#ffe07a', thatch: '#e2a53a', thatchDark: '#a8690a' };
