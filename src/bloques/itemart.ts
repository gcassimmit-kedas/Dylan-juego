// Arte de los objetos: icono pixelado (para el inventario) y modelo 3D (para la mano).
// Los bloques usan su textura; herramientas y materiales se dibujan en 16 x 16 y, en la mano,
// cada píxel se convierte en un cubito (se ve con volumen, como un objeto real).
import * as THREE from 'three';
import { BLOCKS } from './voxel.ts';
import { ITEMS, I } from './items.ts';
import { COLORES } from './voxel.ts';
import type { Atlas, TexName } from './textures.ts';

const TIER_COLOR: Record<string, string> = { madera: '#a8834e', piedra: '#8e8e90', hierro: '#e2e2e6', diamante: '#5ee8df', oro: '#ffd23a', volcanita: '#6a5a6a' };
const ARMOR_COLOR = ['#8c5834', '#d2d4d8', '#fad23c', '#5ae6dc', '#5e505e']; // cuero, hierro, oro, diamante, volcanita
const EGG_COLOR: [string, string][] = [['#f0a8a0', '#d06a64'], ['#5a4030', '#e8e2d6'], ['#f4f4f0', '#e04030'], ['#e8e8e4', '#f0b8b0'], ['#3a8a4a', '#2c5a8a'], ['#c8c8c4', '#6a6a6a'], ['#3a3030', '#b02020']];
const HANDLE = '#6b4a2b';
const TOOL_TPL: Record<string, string[]> = {
  pico: [
    '................',
    '....aabbb.......',
    '...abbbbbbc.....',
    '....cc..bbbc....',
    '.........bbc....',
    '..........bbc...',
    '..........bbc...',
    '...........bc...',
    '...........bc...',
    '............c...',
  ],
  hacha: [
    '................',
    '.......aabb.....',
    '......abbbbb....',
    '.....abbbbbb....',
    '.....abbbbc.....',
    '......bbbc......',
    '.......cc.......',
  ],
  pala: [
    '................',
    '...........aab..',
    '..........abbbc.',
    '..........abbbc.',
    '...........bbc..',
    '............c...',
  ],
  espada: [
    '................',
    '............aab.',
    '...........abbc.',
    '..........abbc..',
    '.........abbc...',
    '........abbc....',
    '.......abbc.....',
    '......abbc......',
    '..H..abbc.......',
    '..HHabbc........',
    '...HHbc.........',
    '...hHH..........',
    '..hh.HH.........',
    '.hh.............',
    '.H..............',
  ],
};
const INGOT = [
  '................', '................', '................', '................', '................',
  '.....aaaaaaa....',
  '....abbbbbbbc...',
  '...aaaaaaaaabc..',
  '...abbbbbbbbcc..',
  '...abbbbbbbbc...',
  '...cccccccccc...',
];
const BOWL = [
  '................', '................', '................', '................', '................',
  '..aaaaaaaaaaaa..',
  '..affffffffffc..',
  '..bbbbbbbbbbbc..',
  '...bbbbbbbbbc...',
  '....bbbbbbbc....',
  '.....cccccc.....',
];
const PAPER = [
  '................',
  '...wwwwwwwwww...',
  '...wddddddddw...',
  '...wwwwwwwwww...',
  '...wddddddddw...',
  '...wwwwwwwwww...',
  '...wdddddddww...',
  '...wwwwwwwwww...',
  '...wddddddddw...',
  '...wwwwwwwwww...',
  '...wdddddwwww...',
  '...wwwwwwwwww...',
];
const BOOK = [
  '................',
  '................',
  '...RRRRRRRRRw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..Rrr.....rrw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..Rrrrrrrrrrw...',
  '..RRRRRRRRRRR...',
];
const SHEARS = [
  '................',
  '..........mM....',
  '.........mM.....',
  '...mM...mM......',
  '....mM.mM.......',
  '.....mMM........',
  '......M.........',
  '.....hh.hh......',
  '....h..h..h.....',
  '....h..h..h.....',
  '.....hh..hh.....',
];
const DOOR = [
  '................',
  '....ffffffff....',
  '....fwWwWwWf....',
  '....iiiiiiii....',
  '....fwWwWwWf....',
  '....fwWwWwWf....',
  '....fwWwWwWf....',
  '....fwWwWwhf....',
  '....fwWwWwWf....',
  '....fwWwWwWf....',
  '....iiiiiiii....',
  '....fwWwWwWf....',
  '....fwWwWwWf....',
  '....ffffffff....',
];
const LIGHTER = [
  '................',
  '................',
  '....mmmm........',
  '...mMMMMm.......',
  '...mM..Mm.......',
  '...mM..Mm.......',
  '....mmmm........',
  '.......ffff.....',
  '......ffffff....',
  '......fMMMMf....',
  '......fMMMMf....',
  '.......ffff.....',
];
const APPLE = [
  '................',
  '........s.......',
  '........sgg.....',
  '.....RR.sg......',
  '...RrrrrRrrR....',
  '..Rrllrrrrrrr...',
  '..Rrlrrrrrrrr...',
  '..Rrrrrrrrrrr...',
  '..Rrrrrrrrrrr...',
  '..RRrrrrrrrrR...',
  '...RRrrrrrrR....',
  '....RRrRRrR.....',
  '.....RR..R......',
];

type Px = (string | null)[][];
/** Píxeles terminados: luz arriba a la izquierda, sombra abajo a la derecha y contorno oscuro. */
export function pixels(id: number): Px {
  const src = rawPixels(id);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && !!src[y][x];
  const out: Px = src.map((r) => r.slice());
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = src[y][x];
    if (c) {
      if (!on(x, y - 1) || !on(x - 1, y)) out[y][x] = shadeHex(c, 1.2);
      else if (!on(x, y + 1) || !on(x + 1, y)) out[y][x] = shadeHex(c, 0.78);
      continue;
    }
    const n = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => (on(x + dx, y + dy) ? src[y + dy][x + dx] : null)).find((v) => v);
    if (n) out[y][x] = shadeHex(n, 0.32);
  }
  return out;
}
/** Píxeles (16 x 16, null = transparente) de una herramienta o material, sin terminar. */
function rawPixels(id: number): Px {
  const g: (string | null)[][] = Array.from({ length: 16 }, () => Array(16).fill(null));
  const put = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < 16 && y < 16) g[y][x] = c; };
  const def = ITEMS.get(id);
  const handle = () => { for (let i = 0; i < 11; i++) { put(3 + i, 12 - i, HANDLE); put(3 + i, 13 - i, '#4a321c'); } };
  /** Dibuja una plantilla: cada letra es un color de la paleta; el punto, transparente. */
  const tpl = (rows: string[], pal: Record<string, string>) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) put(x, y, pal[ch]); }));
  if (def?.tool) {
    const b = TIER_COLOR[def.tool.mat], pal = { a: shadeHex(b, 1.25), b, c: shadeHex(b, 0.72), h: HANDLE, H: '#4a321c' };
    const stick = (to: number) => { for (let i = 0; i < to; i++) { put(2 + i, 13 - i, HANDLE); put(3 + i, 13 - i, '#4a321c'); } };
    switch (def.tool.type) {
      case 'pico': stick(10); tpl(TOOL_TPL.pico, pal); break;
      case 'hacha': stick(10); tpl(TOOL_TPL.hacha, pal); break;
      case 'pala': stick(9); tpl(TOOL_TPL.pala, pal); break;
      case 'espada': tpl(TOOL_TPL.espada, pal); break;
    }
    return g;
  }
  if (def?.armor) {
    const c = ARMOR_COLOR[def.armor.mat], d = shadeHex(c, 0.7), l = shadeHex(c, 1.15);
    const fill = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, y === y0 ? l : x === x0 || x === x1 ? d : c); };
    switch (def.armor.piece) {
      case 0: fill(3, 3, 12, 6); fill(3, 7, 5, 11); fill(10, 7, 12, 11); break; // casco
      case 1: fill(2, 2, 5, 4); fill(10, 2, 13, 4); fill(3, 4, 12, 13); for (let y = 2; y <= 5; y++) for (let x = 6; x <= 9; x++) g[y][x] = null; break; // peto
      case 2: fill(3, 2, 12, 5); fill(3, 6, 6, 14); fill(9, 6, 12, 14); break; // perneras
      default: fill(2, 8, 6, 13); fill(9, 8, 13, 13); fill(2, 11, 7, 13); fill(9, 11, 14, 13); // botas
    }
    return g;
  }
  if (def?.egg) {
    const [base, spot] = EGG_COLOR[id - I.Huevo];
    for (let y = 2; y < 15; y++) for (let x = 3; x < 13; x++) {
      const dx = (x - 7.5) / 4.8, dy = (y - 8.8) / (y < 9 ? 6.6 : 5.6);
      if (dx * dx + dy * dy > 1) continue;
      const sp = ((x * 7 + y * 5) % 9 === 0) || ((x * 3 + y * 11) % 13 === 0);
      put(x, y, sp ? spot : x + y < 10 ? shadeHex(base, 1.12) : base);
    }
    return g;
  }
  if (id >= I.Tinte && id < I.Tinte + 16) {
    const [r, gg, b] = COLORES[id - I.Tinte].rgb, c = '#' + [r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    for (let y = 4; y < 14; y++) for (let x = 3; x < 13; x++) if (Math.hypot(x - 7.5, (y - 9) * 1.2) < 4.8) put(x, y, x + y < 13 ? shadeHex(c, 1.2) : y > 11 ? shadeHex(c, 0.75) : c);
    return g;
  }
  const meat = (raw: string, cooked: string, bone: boolean, isCooked: boolean) => {
    const c = isCooked ? cooked : raw;
    for (let y = 3; y < 13; y++) for (let x = 2; x < 13; x++) if (Math.hypot(x - 7, (y - 8) * 1.25) < 5) put(x, y, x + y < 12 ? shadeHex(c, 1.15) : (x + y) % 5 === 0 ? shadeHex(c, 0.8) : c);
    if (bone) for (let i = 0; i < 4; i++) { put(12 + i, 11 + Math.floor(i / 2), '#efe8d8'); put(12 + i, 12 + Math.floor(i / 2), '#cfc6b0'); }
  };
  switch (id) {
    case I.CerdoCrudo: case I.CerdoAsado: meat('#f0a0a0', '#b8743c', false, id === I.CerdoAsado); return g;
    case I.FileteCrudo: case I.Filete: meat('#c83c3c', '#7a4a28', true, id === I.Filete); return g;
    case I.PolloCrudo: case I.PolloAsado: meat('#f4d0b8', '#c88a40', true, id === I.PolloAsado); return g;
    case I.CorderoCrudo: case I.CorderoAsado: meat('#e06868', '#9a5a34', false, id === I.CorderoAsado); return g;
    case I.Arco:
      for (let i = 0; i < 12; i++) { const x = 3 + Math.round(Math.sin((i / 11) * Math.PI) * 5), y = 2 + i; put(x, y, '#8a5a30'); put(x + 1, y, '#5a3a1c'); }
      for (let y = 2; y < 14; y++) put(3, y, '#e8e8e8');
      return g;
    case I.Flecha:
      for (let i = 0; i < 10; i++) put(3 + i, 12 - i, '#8a6a40');
      put(12, 2, '#9a9aa0'); put(13, 2, '#c8c8cc'); put(13, 3, '#9a9aa0'); put(11, 3, '#c8c8cc'); put(12, 3, '#6a6a70');
      for (const [x, y] of [[2, 12], [3, 13], [2, 13], [4, 13], [2, 11]]) put(x, y, '#f0f0f0');
      return g;
    case I.Pluma: for (let i = 0; i < 11; i++) { put(4 + i, 13 - i, '#d8d8d8'); put(3 + i, 12 - i, '#ffffff'); put(5 + i, 13 - i, '#c0c0c0'); } return g;
    case I.Cuero: for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if (!((x === 3 || x === 12) && (y === 3 || y === 12))) put(x, y, (x * y) % 7 === 0 ? '#6a4024' : '#8c5834'); return g;
    case I.Hueso: for (let i = 0; i < 10; i++) { put(3 + i, 12 - i, '#efe8d8'); put(4 + i, 12 - i, '#cfc6b0'); } for (const [x, y] of [[2, 12], [3, 13], [12, 2], [13, 3]]) put(x, y, '#efe8d8'); return g;
    case I.Ladrillo: for (let y = 6; y < 11; y++) for (let x = 2; x < 14; x++) put(x, y, y === 6 ? '#c0624a' : y === 10 ? '#7a3424' : '#a0482e'); return g;
    case I.Cuerda: for (let i = 0; i < 12; i++) { put(2 + i, 4 + Math.round(Math.sin(i * 0.9) * 2) + Math.floor(i / 2), '#f0f0f0'); } return g;
    case I.BolaArcilla: for (let y = 4; y < 13; y++) for (let x = 3; x < 12; x++) if (Math.hypot(x - 7.5, y - 8.5) < 4.3) put(x, y, x + y < 13 ? '#c8ccd8' : '#a0a6b4'); return g;
    case I.Pedernal: for (let y = 3; y < 13; y++) for (let x = 4; x < 12; x++) if (Math.abs(x - 8) + Math.abs(y - 8) * 0.7 < 4.5) put(x, y, x + y < 14 ? '#6a6a70' : '#3a3a40'); return g;
    case I.Palo: for (let i = 0; i < 12; i++) { put(2 + i, 13 - i, HANDLE); put(3 + i, 13 - i, '#4a321c'); } break;
    case I.Carbon: for (let y = 4; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.hypot(x - 7.5, y - 8.5) < 4.6) put(x, y, (x + y) % 3 ? '#2a2a2c' : '#4a4a50'); break;
    case I.Diamante: for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 5) put(x, y, x + y < 14 ? '#b8fff9' : '#3ec8c0'); break;
    case I.Esmeralda: for (let y = 2; y < 14; y++) for (let x = 4; x < 12; x++) if (Math.abs(x - 7.5) * 1.6 + Math.abs(y - 7.5) < 6.5) put(x, y, x + y < 15 ? '#9dffc0' : '#1f9e55'); break;
    case I.ManzanaDorada: tpl(APPLE, { r: '#ffd23a', R: '#c89a10', l: '#fff4a0', s: '#5a3a1c', g: '#4caf3c' }); break;
    case I.Cuenco: tpl(BOWL, { a: '#b8874e', b: '#8a6236', c: '#5a3a1c', f: '#3a2814' }); break;
    case I.SopaSetas: tpl(BOWL, { a: '#b8874e', b: '#8a6236', c: '#5a3a1c', f: '#c89a6a' }); put(6, 7, '#c83228'); put(9, 6, '#7a5a3c'); break;
    case I.Papel: tpl(PAPER, { w: '#f4f2ea', d: '#d8d4c4' }); break;
    case I.Libro: tpl(BOOK, { r: '#a8342c', R: '#6a1e18', w: '#f4f2ea' }); break;
    case I.Tijeras: tpl(SHEARS, { m: '#e2e2e6', M: '#a0a0a8', h: '#c83228' }); break;
    case I.Lapislazuli: for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.abs(x - 7.5) + Math.abs(y - 7.5) * 0.8 < 5) put(x, y, (x * 5 + y * 3) % 7 === 0 ? '#e0c860' : x + y < 14 ? '#4a78e0' : '#2a4aa8'); break;
    case I.Polvora: for (let y = 6; y < 14; y++) for (let x = 2; x < 14; x++) if (Math.hypot(x - 7.5, (y - 12) * 1.6) < 6 - (y < 9 ? 1 : 0)) put(x, y, (x * 7 + y * 3) % 5 === 0 ? '#8a8a8a' : (x + y) % 3 ? '#4a4a4c' : '#6a6a6c'); break;
    case I.Puerta: tpl(DOOR, { w: '#a8784a', W: '#7a5430', f: '#5e3e22', i: '#8a8a90', h: '#c8c8cc' }); break;
    case I.FragmentoVolcanita: for (let y = 4; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.abs(x - 7.5) * 0.9 + Math.abs(y - 8.5) < 4.6) put(x, y, (x * 3 + y) % 6 === 0 ? '#c86a3a' : x + y < 15 ? '#7a6a78' : '#4a3e48'); break;
    case I.LingoteVolcanita: tpl(INGOT, { a: '#8a7a8a', b: '#5e505e', c: '#3a3038' }); break;
    case I.Mechero: tpl(LIGHTER, { m: '#d8d8dc', M: '#8a8a90', f: '#4a4a50' }); break;
    case I.Manzana: tpl(APPLE, { r: '#e8343c', R: '#a81e28', l: '#ff8a8a', s: '#5a3a1c', g: '#4caf3c' }); break;
    case I.CarnePodrida: meat('#7a8a4a', '#7a8a4a', false, false); for (const [x, y] of [[5, 6], [8, 9], [10, 6], [6, 10]]) put(x, y, '#4a5a2a'); break;
    case I.CarneAsada: meat('#c83c3c', '#8a4a2a', true, true); break;
    default: { // lingotes
      const c = id === I.LingoteOro ? '#ffd23a' : '#d8d8dc';
      tpl(INGOT, { a: shadeHex(c, 1.18), b: c, c: shadeHex(c, 0.75) });
    }
  }
  return g;
}
function shadeHex(c: string, k: number) {
  const n = parseInt(c.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const iconCache = new Map<number, string>();
/** Icono del objeto como imagen (data URL), para el inventario. */
export function itemIcon(id: number, atlas: Atlas): string {
  let u = iconCache.get(id);
  if (u) return u;
  const def = ITEMS.get(id);
  if (def?.block !== undefined) u = atlas.icon(BLOCKS[def.block].tex[1] as TexName);
  else {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d')!;
    pixels(id).forEach((row, y) => row.forEach((col, x) => { if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }));
    u = c.toDataURL();
  }
  iconCache.set(id, u);
  return u;
}

const pixelGeo = new THREE.BoxGeometry(1, 1, 1);
const pixelMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 });
/** Modelo 3D del objeto, de 1 x 1 de tamaño, centrado. */
export function itemModel(id: number, atlas: Atlas): THREE.Object3D {
  const def = ITEMS.get(id);
  if (def?.block !== undefined) {
    const b = BLOCKS[def.block];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    // Caras de BoxGeometry: +x, -x, +y, -y, +z, -z (4 vértices cada una)
    const texOf = [b.tex[1], b.tex[1], b.tex[0], b.tex[2], b.tex[1], b.tex[1]];
    for (let f = 0; f < 6; f++) {
      const [u0, v0, u1, v1] = atlas.uv(texOf[f] as TexName);
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v0 : v1);
      }
    }
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: atlas.map, roughness: 0.9, alphaTest: 0.5, transparent: false }));
    return m;
  }
  const px = pixels(id);
  const cells: [number, number, string][] = [];
  px.forEach((row, y) => row.forEach((c, x) => { if (c) cells.push([x, y, c]); }));
  const im = new THREE.InstancedMesh(pixelGeo, pixelMat, cells.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  cells.forEach(([x, y, c], i) => {
    m4.makeScale(1 / 16, 1 / 16, 1 / 16).setPosition((x - 7.5) / 16, (7.5 - y) / 16, 0);
    im.setMatrixAt(i, m4);
    im.setColorAt(i, col.set(c));
  });
  return im;
}
