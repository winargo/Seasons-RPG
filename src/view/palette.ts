import type { SeasonId } from '../rules/basics';

/** The labyrinth underground. */
export interface Deep {
  back: string; back2: string;
  /** A slab you have not checked yet, and its lower edge. */
  shut: string; shutEdge: string;
  /** A slab you know is safe. */
  open: string; open2: string;
  wall: string; wallFront: string;
  dark: string;
  river: string; riverLight: string; bank: string;
  leaf: string; leaf2: string;
}
export const DEEP: Record<SeasonId, Deep> = {
  spring: { back: '#1d4f4a', back2: '#256059', shut: '#86ad62', shutEdge: '#5c8143', open: '#efe9c6', open2: '#e4dcb2', wall: '#4f8f4a', wallFront: '#2c5c3a', dark: '#163b3a', river: '#3b9bd0', riverLight: '#8fd4f0', bank: '#2c5c3a', leaf: '#2f7a3a', leaf2: '#57a64c' },
  summer: { back: '#8a4a1e', back2: '#9c5826', shut: '#e0a640', shutEdge: '#b0782a', open: '#fdeebd', open2: '#f5dfa0', wall: '#cf7a32', wallFront: '#8a4620', dark: '#693514', river: '#d9b077', riverLight: '#f0d6a6', bank: '#a8763c', leaf: '#2d7240', leaf2: '#4f9a50' },
  autumn: { back: '#5a1f33', back2: '#6c2a3f', shut: '#d27a4a', shutEdge: '#9f522f', open: '#f9e0ba', open2: '#efcf9f', wall: '#a8402f', wallFront: '#6b2322', dark: '#431526', river: '#2b7796', riverLight: '#74b9cd', bank: '#6b2322', leaf: '#8f6138', leaf2: '#ad7d4a' },
  winter: { back: '#27446e', back2: '#305284', shut: '#93b4d8', shutEdge: '#6488b4', open: '#f7fbfd', open2: '#e8f1f7', wall: '#ffffff', wallFront: '#6b88b0', dark: '#1b3256', river: '#a3dcf3', riverLight: '#ffffff', bank: '#7fb3d6', leaf: '#84767c', leaf2: '#a3959a' },
};

/** The village above ground. */
export interface Above {
  sky: string; cloud: string; far: string; farDark: string; hill: string; ground: string; ground2: string; path: string;
  roof: string; roofDark: string; tree: string; treeLight: string; field: string; ink: string;
}
export const ABOVE: Record<SeasonId, Above> = {
  spring: { sky: '#a9e2e3', cloud: '#ffffff', far: '#7fb98f', farDark: '#619a78', hill: '#9fd46b', ground: '#83c456', ground2: '#74b44a', path: '#ecd7a0', roof: '#d8553f', roofDark: '#a93a30', tree: '#f291b2', treeLight: '#fbbdd0', field: '#c9e68f', ink: '#20302a' },
  summer: { sky: '#7fd0ee', cloud: '#ffffff', far: '#c9b457', farDark: '#a8923f', hill: '#e9c64a', ground: '#b4cc48', ground2: '#a3bb3c', path: '#f7e3a8', roof: '#e07a2e', roofDark: '#ad541d', tree: '#2f8a4c', treeLight: '#55ab60', field: '#ffd85e', ink: '#20302a' },
  autumn: { sky: '#f7c08a', cloud: '#ffe7c8', far: '#b5644a', farDark: '#914836', hill: '#d98a3e', ground: '#d9a441', ground2: '#c99435', path: '#f3d39a', roof: '#8c3a4a', roofDark: '#662636', tree: '#c53c28', treeLight: '#e8733f', field: '#ef9350', ink: '#20302a' },
  winter: { sky: '#b5d3ea', cloud: '#ffffff', far: '#8ea9c6', farDark: '#748fb0', hill: '#dce9f2', ground: '#f2f8fb', ground2: '#e0ecf3', path: '#cfdfe9', roof: '#ffffff', roofDark: '#a8c0d4', tree: '#4f7c78', treeLight: '#ffffff', field: '#cde2ee', ink: '#20302a' },
};
