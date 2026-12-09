// Motor de vóxeles de Bloques: tipos de bloque, generación del mundo por semilla (relieve, cuevas, minerales,
// árboles), rayo para apuntar a un bloque y física de cuerpos (gravedad, salto y choque con los bloques).
// Lógica pura, sin Three.js ni DOM: la usan el navegador (un jugador) y el servidor (mundos compartidos).

// ---------- Bloques ----------

import { placeStructures } from './estructuras.ts';

export const B = {
  Aire: 0, Hierba: 1, Tierra: 2, Piedra: 3, Adoquin: 4, Tronco: 5, Hojas: 6, Tablas: 7, Arena: 8, Grava: 9,
  Carbon: 10, Hierro: 11, Oro: 12, Diamante: 13, RocaBase: 14, Mesa: 15, Antorcha: 16, Horno: 17, Cofre: 18, HornoEncendido: 19,
  Esmeralda: 20, Nieve: 21, PiedraNevada: 22,
  Vidrio: 23, Ladrillos: 24, LadrillosPiedra: 25, Arenisca: 26, AreniscaLisa: 27, AreniscaCincelada: 28, Farol: 29,
  BloqueHierro: 30, BloqueOro: 31, BloqueDiamante: 32, BloqueEsmeralda: 33, BloqueCarbon: 34, Arcilla: 35, Terracota: 36,
  Rosa: 37, DienteLeon: 38, Aciano: 39,
  /** Familias de 16 colores (en el orden de COLORES): lana 40-55, terracota teñida 56-71, vidrio teñido 72-87. */
  Lana: 40, TerracotaColor: 56, VidrioColor: 72,
  PiedraLisa: 88, LadrillosAgrietados: 89, LadrillosCincelados: 90, BloqueHueso: 91, HierbaAlta: 92,
  SetaRoja: 93, SetaMarron: 94, Cana: 95, Libreria: 96, Calabaza: 97, FarolCalabaza: 98, Obsidiana: 99,
  /** Del 100 al 199 son objetos (no bloques); los bloques siguen en el 200. */
  PiedraLuminosa: 200, Hielo: 201, AdoquinMusgoso: 202, Lapislazuli: 203, BloqueLapislazuli: 204, Telarana: 205, Generador: 206,
  TNT: 207, TNTEncendida: 208, Barrera: 209, PizarraProfunda: 210,
  /** Puerta: 211 + (mitad de arriba ? 4 : 0) + (abierta ? 2 : 0) + (de lado ? 1 : 0). */
  Puerta: 211, MineralVolcanita: 219, BloqueVolcanita: 220,
} as const;
/** Los 16 colores de lanas, tintes, terracota y vidrio (el índice se suma al primer bloque de cada familia). */
export const COLORES: { name: string; rgb: [number, number, number] }[] = [
  { name: 'blanco', rgb: [233, 236, 236] }, { name: 'naranja', rgb: [240, 118, 19] }, { name: 'magenta', rgb: [189, 68, 179] },
  { name: 'azul claro', rgb: [58, 175, 217] }, { name: 'amarillo', rgb: [248, 197, 39] }, { name: 'lima', rgb: [112, 185, 25] },
  { name: 'rosa', rgb: [237, 141, 172] }, { name: 'gris', rgb: [62, 68, 71] }, { name: 'gris claro', rgb: [142, 142, 134] },
  { name: 'cian', rgb: [21, 137, 145] }, { name: 'morado', rgb: [121, 42, 172] }, { name: 'azul', rgb: [53, 57, 157] },
  { name: 'marrón', rgb: [114, 71, 40] }, { name: 'verde', rgb: [84, 109, 27] }, { name: 'rojo', rgb: [161, 39, 34] }, { name: 'negro', rgb: [20, 21, 25] },
];
/** Nombre en femenino para lana y terracota ("lana roja"), en masculino para vidrio ("vidrio rojo"). */
export const colorF = (i: number) => COLORES[i].name.replace(/o$/, 'a').replace(/^marrón$/, 'marrón').replace('azul clara', 'azul claro').replace('gris clara', 'gris claro');
export type Tex =
  | 'grass' | 'grassSide' | 'dirt' | 'stone' | 'cobble' | 'planks' | 'log' | 'logTop' | 'leaves' | 'sand' | 'gravel'
  | 'oreCoal' | 'oreIron' | 'oreGold' | 'oreDiamond' | 'bedrock' | 'tableTop' | 'tableSide' | 'torch' | 'furnace' | 'furnaceTop'
  | 'furnaceOn' | 'chest' | 'chestTop' | 'oreEmerald' | 'snow' | 'snowSide'
  | 'glass' | 'brick' | 'stoneBricks' | 'sandstone' | 'sandstoneTop' | 'sandstoneSmooth' | 'sandstoneCarved' | 'lantern'
  | 'metal' | 'gold' | 'blockDiamond' | 'blockEmerald' | 'blockCoal' | 'clay' | 'terracotta' | 'flowerRed' | 'flowerYellow' | 'flowerBlue'
  | 'smoothStone' | 'crackedBricks' | 'carvedBricks' | 'boneSide' | 'boneTop' | 'tallGrass'
  | 'mushRed' | 'mushBrown' | 'cane' | 'bookshelf' | 'pumpkinTop' | 'pumpkinSide' | 'pumpkinFace' | 'obsidian'
  | 'glowstone' | 'ice' | 'mossy' | 'oreLapis' | 'blockLapis' | 'cobweb' | 'spawner' | 'tntSide' | 'tntTop' | 'tntBottom' | 'tntLit' | 'barrier' | 'deepslate' | 'deepslateTop' | 'doorLower' | 'doorUpper' | 'oreVolcanite' | 'blockVolcanite'
  | `wool${number}` | `terra${number}` | `glassC${number}`;
/** Herramienta que va mejor para cada bloque. */
export type ToolKind = 'pico' | 'hacha' | 'pala' | 'espada' | null;

export interface BlockDef {
  name: string;
  /** Dureza: a mano se tarda dureza x 1,5 s (x 5 si hace falta un pico que no llevas). Tierra 0,5 (0,75 s); piedra 1,5. */
  hardness: number;
  tool: ToolKind;
  /** Nivel mínimo de pico para que suelte algo (0 = cualquiera, 1 = madera, 2 = piedra, 3 = hierro). */
  needs: number;
  /** Objeto que suelta al romperse (si no se indica, el propio bloque). */
  drop?: number | null;
  /** Texturas: [arriba, lados, abajo]. */
  tex: [Tex, Tex, Tex];
  solid: boolean;
  /** Deja pasar la vista (no tapa las caras de al lado). */
  see: boolean;
  /** Luz que da (antorcha). */
  light?: number;
  /** Se dibuja como dos planos cruzados (antorcha, flores) en vez de como cubo. */
  cross?: boolean;
}
const D = (name: string, hardness: number, tool: ToolKind, tex: Tex | [Tex, Tex, Tex], o: Partial<BlockDef> = {}): BlockDef =>
  ({ name, hardness, tool, needs: 0, tex: typeof tex === 'string' ? [tex, tex, tex] : tex, solid: true, see: false, ...o });

export const BLOCKS: BlockDef[] = [
  D('Aire', 0, null, 'stone', { solid: false, see: true }),
  D('Hierba', 0.6, 'pala', ['grass', 'grassSide', 'dirt'], { drop: B.Tierra }),
  D('Tierra', 0.5, 'pala', 'dirt'),
  D('Piedra', 1.5, 'pico', 'stone', { needs: 1, drop: B.Adoquin }),
  D('Adoquín', 2, 'pico', 'cobble', { needs: 1 }),
  D('Tronco', 2, 'hacha', ['logTop', 'log', 'logTop']),
  D('Hojas', 0.2, null, 'leaves', { see: true, drop: null }),
  D('Tablas', 2, 'hacha', 'planks'),
  D('Arena', 0.5, 'pala', 'sand'),
  D('Grava', 0.6, 'pala', 'gravel'),
  D('Mineral de carbón', 3, 'pico', 'oreCoal', { needs: 1, drop: 101 }), // suelta carbón
  D('Mineral de hierro', 3, 'pico', 'oreIron', { needs: 2 }),
  D('Mineral de oro', 3, 'pico', 'oreGold', { needs: 3 }),
  D('Mineral de diamante', 3, 'pico', 'oreDiamond', { needs: 3, drop: 104 }), // suelta un diamante
  D('Roca base', Infinity, null, 'bedrock'),
  D('Mesa de crafteo', 2.5, 'hacha', ['tableTop', 'tableSide', 'planks']),
  D('Antorcha', 0, null, 'torch', { solid: false, see: true, light: 1, cross: true }),
  D('Horno', 3.5, 'pico', ['furnaceTop', 'furnace', 'furnaceTop'], { needs: 1 }),
  D('Cofre', 2.5, 'hacha', ['chestTop', 'chest', 'chestTop']),
  D('Horno encendido', 3.5, 'pico', ['furnaceTop', 'furnaceOn', 'furnaceTop'], { needs: 1, drop: 17, light: 0.8 }),
  D('Mineral de esmeralda', 3, 'pico', 'oreEmerald', { needs: 3, drop: 108 }), // suelta una esmeralda
  D('Nieve', 0.2, 'pala', 'snow'),
  D('Piedra nevada', 1.5, 'pico', ['snow', 'snowSide', 'stone'], { needs: 1, drop: B.Adoquin }),
  D('Vidrio', 0.3, null, 'glass', { see: true, drop: null }),
  D('Ladrillos', 2, 'pico', 'brick', { needs: 1 }),
  D('Ladrillos de piedra', 1.5, 'pico', 'stoneBricks', { needs: 1 }),
  D('Arenisca', 0.8, 'pico', ['sandstoneTop', 'sandstone', 'sandstoneTop'], { needs: 1 }),
  D('Arenisca lisa', 0.8, 'pico', 'sandstoneSmooth', { needs: 1 }),
  D('Arenisca cincelada', 0.8, 'pico', ['sandstoneTop', 'sandstoneCarved', 'sandstoneTop'], { needs: 1 }),
  D('Farol', 1, 'pico', 'lantern', { light: 1 }),
  D('Bloque de hierro', 5, 'pico', 'metal', { needs: 2 }),
  D('Bloque de oro', 3, 'pico', 'gold', { needs: 3 }),
  D('Bloque de diamante', 5, 'pico', 'blockDiamond', { needs: 3 }),
  D('Bloque de esmeralda', 5, 'pico', 'blockEmerald', { needs: 3 }),
  D('Bloque de carbón', 5, 'pico', 'blockCoal', { needs: 1 }),
  D('Arcilla', 0.6, 'pala', 'clay'),
  D('Terracota', 1.25, 'pico', 'terracotta', { needs: 1 }),
  D('Rosa', 0, null, 'flowerRed', { solid: false, see: true, cross: true }),
  D('Diente de león', 0, null, 'flowerYellow', { solid: false, see: true, cross: true }),
  D('Aciano', 0, null, 'flowerBlue', { solid: false, see: true, cross: true }),
  ...COLORES.map((_, i) => D(`Lana ${colorF(i)}`, 0.8, null, `wool${i}`)),
  ...COLORES.map((_, i) => D(`Terracota ${colorF(i)}`, 1.25, 'pico', `terra${i}`, { needs: 1 })),
  ...COLORES.map((c, i) => D(`Vidrio ${c.name}`, 0.3, null, `glassC${i}`, { see: true, drop: null })),
  D('Piedra lisa', 2, 'pico', 'smoothStone', { needs: 1 }),
  D('Ladrillos de piedra agrietados', 1.5, 'pico', 'crackedBricks', { needs: 1 }),
  D('Ladrillos de piedra cincelados', 1.5, 'pico', 'carvedBricks', { needs: 1 }),
  D('Bloque de hueso', 2, 'pico', ['boneTop', 'boneSide', 'boneTop'], { needs: 1 }),
  D('Hierba alta', 0, null, 'tallGrass', { solid: false, see: true, cross: true, drop: null }),
  D('Seta roja', 0, null, 'mushRed', { solid: false, see: true, cross: true }),
  D('Seta marrón', 0, null, 'mushBrown', { solid: false, see: true, cross: true }),
  D('Caña de azúcar', 0, null, 'cane', { solid: false, see: true, cross: true }),
  D('Librería', 1.5, 'hacha', ['planks', 'bookshelf', 'planks']),
  D('Calabaza', 1, 'hacha', ['pumpkinTop', 'pumpkinSide', 'pumpkinTop']),
  D('Farol de calabaza', 1, 'hacha', ['pumpkinTop', 'pumpkinFace', 'pumpkinTop'], { light: 1 }),
  D('Obsidiana', 33, 'pico', 'obsidian', { needs: 4 }),
];
// Del 100 al 199 no hay bloques (son los números de los objetos): huecos sin nombre que nunca aparecen en el mundo
while (BLOCKS.length < 200) BLOCKS.push(D('', 0, null, 'stone', { solid: false, see: true, drop: null }));
BLOCKS.push(
  D('Piedra luminosa', 0.3, null, 'glowstone', { light: 1 }),
  D('Hielo', 0.5, 'pico', 'ice', { see: true, drop: null }),
  D('Adoquín musgoso', 2, 'pico', 'mossy', { needs: 1 }),
  D('Mineral de lapislázuli', 3, 'pico', 'oreLapis', { needs: 2, drop: 306 }), // suelta lapislázuli
  D('Bloque de lapislázuli', 3, 'pico', 'blockLapis', { needs: 2 }),
  D('Telaraña', 4, 'espada' as ToolKind, 'cobweb', { solid: false, see: true, cross: true, drop: 140 }), // suelta cuerda
  D('Generador de monstruos', 5, 'pico', 'spawner', { see: true, needs: 1, drop: null }),
  D('TNT', 0, null, ['tntTop', 'tntSide', 'tntBottom']),
  D('TNT encendida', 0, null, ['tntLit', 'tntLit', 'tntLit'], { light: 1, drop: null }),
  // Barrera: invisible e irrompible fuera del creativo (para cerrar zonas de un mapa)
  D('Barrera', Infinity, null, 'barrier', { see: true, drop: null }),
  D('Pizarra profunda', 3, 'pico', ['deepslateTop', 'deepslate', 'deepslateTop'], { needs: 1 }),
  // Puerta de madera: 8 variantes (mitad, abierta o cerrada, orientación). Cerrada es sólida; abierta se cruza.
  ...Array.from({ length: 8 }, (_, k) => D('Puerta de madera', 1.5, 'hacha', k & 4 ? 'doorUpper' : 'doorLower', { see: true, solid: !(k & 2), drop: 309 })),
  D('Mineral de volcanita', 30, 'pico', 'oreVolcanite', { needs: 4 }),
  D('Bloque de volcanita', 50, 'pico', 'blockVolcanite', { needs: 4 }),
);
/** Puertas: qué variante es cada bloque. */
export const isDoor = (b: number) => b >= B.Puerta && b < B.Puerta + 8;
export const doorId = (upper: boolean, open: boolean, side: boolean) => B.Puerta + (upper ? 4 : 0) + (open ? 2 : 0) + (side ? 1 : 0);
export const doorInfo = (b: number) => { const k = b - B.Puerta; return { upper: !!(k & 4), open: !!(k & 2), side: !!(k & 1) }; };
/** Caja (de 0 a 1) que ocupa la hoja de la puerta dentro de su casilla: fina a lo largo de un eje. */
export function doorBox(b: number): [number, number, number, number, number, number] {
  const { open, side } = doorInfo(b), T = 3 / 16;
  // Cerrada: lámina en el eje que toca; al abrirse gira sobre la bisagra y pasa al otro
  return (side !== open) ? [0, 0, 0, T, 1, 1] : [0, 0, 0, 1, 1, T];
}
/** Bloques que no se dibujan (la barrera solo se ve con una barrera en la mano, en el modo creativo). */
export const INVISIBLE = new Set<number>([B.Barrera]);
/** Bloques que se usan (se abren) en vez de colocar algo encima. */
export const USABLE = new Set<number>([B.Mesa, B.Horno, B.HornoEncendido, B.Cofre]);
export const lightOf = (b: number) => BLOCKS[b]?.light ?? 0;
export const isSolid = (b: number) => BLOCKS[b]?.solid ?? false;
export const isSee = (b: number) => BLOCKS[b]?.see ?? true;

// ---------- Ruido determinista ----------

export function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144269504) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Azar bien mezclado por casilla (para repartir árboles y plantas sin que salgan en filas). */
export function rand2(a: number, b: number, salt: number, seed: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(salt + seed, 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Valor al azar de cada punto de la red del ruido (bien mezclado: sin franjas en diagonal). */
function lattice(x: number, y: number, z: number, seed: number): number {
  return rand2(x, Math.imul(z, 0x632be5ab) ^ y, 0x3c6ef372 + y, seed);
}
/** Ruido suave en 2D (de 0 a 1). */
export function noise2(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), tx = fade(x - xi), tz = fade(z - zi);
  const a = lattice(xi, 0, zi, seed), b = lattice(xi + 1, 0, zi, seed), c = lattice(xi, 0, zi + 1, seed), d = lattice(xi + 1, 0, zi + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}
/** Ruido suave en 3D (de 0 a 1). */
export function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), tx = fade(x - xi), ty = fade(y - yi), tz = fade(z - zi);
  const h = (i: number, j: number, k: number) => lattice(xi + i, yi + j, zi + k, seed);
  return lerp(
    lerp(lerp(h(0, 0, 0), h(1, 0, 0), tx), lerp(h(0, 1, 0), h(1, 1, 0), tx), ty),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), tx), lerp(h(0, 1, 1), h(1, 1, 1), tx), ty), tz);
}

// ---------- Mundo ----------

/** El mundo no tiene bordes: se genera por trozos de 16 x 16 columnas a medida que alguien se acerca. */
export const CHUNK = 16;
/** Alto del mundo (de la roca base al cielo). */
export const H = 112;
/** Hasta dónde se puede ir (muy lejos: a efectos de juego, sin límite). */
export const LIMIT = 30000;
const CH_SIZE = CHUNK * CHUNK * H;
/** Plantas que un árbol puede pisar al crecer (flores, hierba alta). */
const CROSS_GEN = new Set<number>([37, 38, 39, 92, 93, 94, 95]);

/** Número único de una casilla del mundo (sirve de clave para guardar cambios). */
export const key = (x: number, y: number, z: number) => ((x + 32768) * 65536 + (z + 32768)) * 128 + y;
export function unkey(k: number): [number, number, number] {
  const y = k % 128, r = (k - y) / 128, z = (r % 65536) - 32768, x = Math.floor(r / 65536) - 32768;
  return [x, y, z];
}
const chunkKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

/** Clima de la zona: llanura, bosque, desierto o montaña. */
export type Biome = 'llanura' | 'bosque' | 'desierto' | 'montana';
export function biomeAt(x: number, z: number, seed: number): Biome {
  const mount = noise2(x / 160, z / 160, seed + 3);
  if (mount > 0.62) return 'montana';
  const temp = noise2(x / 260, z / 260, seed + 9), wet = noise2(x / 140, z / 140, seed + 11);
  if (temp > 0.66) return 'desierto';
  if (flatness(x, z, seed) > 0.45) return 'llanura'; // zonas planas y abiertas
  return wet > 0.52 ? 'bosque' : 'llanura';
}
/** De 0 a 1: cuánto se allana el terreno (llanuras grandes, lejos de las montañas). */
function flatness(x: number, z: number, seed: number): number {
  const f = noise2(x / 230, z / 230, seed + 21);
  return Math.max(0, Math.min(1, (f - 0.5) * 3));
}

/** Altura del suelo en la columna (x, z): colinas suaves, valles y montañas altas. */
export function surfaceHeight(x: number, z: number, seed: number): number {
  const n = noise2(x / 90, z / 90, seed) * 0.55 + noise2(x / 35, z / 35, seed + 7) * 0.3 + noise2(x / 12, z / 12, seed + 13) * 0.15;
  const mount = noise2(x / 160, z / 160, seed + 3);
  // Cimas escarpadas: un ruido de crestas hace picos y quebradas en vez de mesetas
  const ridge = 1 - Math.abs(noise2(x / 28, z / 28, seed + 17) * 2 - 1);
  const peaks = mount > 0.5 ? Math.pow((mount - 0.5) * 2, 1.5) * 46 * (0.45 + ridge * 0.75) : 0;
  const valleys = noise2(x / 200, z / 200, seed + 5) * 10;
  // En las llanuras el relieve se suaviza mucho (y no hay picos)
  const flat = mount > 0.5 ? 0 : flatness(x, z, seed);
  const hills = n * 22 * (1 - flat * 0.8) + 22 * 0.5 * flat * 0.8;
  return Math.max(8, Math.min(H - 6, Math.round(50 + hills + valleys - 6 + peaks)));
}

/** Genera un trozo del mundo: siempre igual para la misma semilla, en el servidor y en todos los dispositivos. */
export function generateChunk(seed: number, cx: number, cz: number): Uint8Array {
  const c = new Uint8Array(CH_SIZE);
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const idx = (lx: number, y: number, lz: number) => (y * CHUNK + lz) * CHUNK + lx;
  const heights = new Int16Array(CHUNK * CHUNK);
  const biomes: Biome[] = [];
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = surfaceHeight(x, z, seed), bio = biomeAt(x, z, seed);
    heights[lx * CHUNK + lz] = h; biomes[lx * CHUNK + lz] = bio;
    const snowy = bio === 'montana' && h > 88 + Math.floor(hash3(x, 1, z, seed) * 3);
    // Capa profunda: por debajo de 16 bloques (más o menos) la piedra pasa a pizarra profunda
    const deep = 14 + Math.floor(hash3(x, 7, z, seed) * 3);
    for (let y = 0; y <= h; y++) {
      let b: number;
      if (y === 0 || (y <= 2 && hash3(x, y, z, seed) < 0.5)) b = B.RocaBase;
      else if (y < deep) b = B.PizarraProfunda;
      else if (y === h) b = bio === 'desierto' ? B.Arena : snowy ? B.PiedraNevada : bio === 'montana' && h > 70 ? B.Piedra : B.Hierba;
      else if (y > h - 4) b = bio === 'desierto' ? B.Arena : bio === 'montana' && h > 70 ? B.Piedra : B.Tierra;
      else b = B.Piedra;
      c[idx(lx, y, lz)] = b;
    }
  }
  // Cuevas: túneles largos que serpentean, salas grandes en lo profundo y alguna entrada en la superficie.
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    for (let y = 3; y < h; y++) {
      const depth = h - y;
      const a = noise3(x / 22, y / 13, z / 22, seed + 31), b2 = noise3(x / 22, y / 13, z / 22, seed + 47);
      const width = 0.05 + (y < 40 ? 0.025 : 0);
      const tunnel = Math.abs(a - 0.5) < width && Math.abs(b2 - 0.5) < width * 1.3;
      const room = y < 45 && noise3(x / 16, y / 9, z / 16, seed + 59) > 0.74 - (45 - y) * 0.002;
      // Cerca de la superficie solo quedan los túneles (son las entradas); las salas se quedan bajo tierra
      if (tunnel ? depth > 1 || noise2(x / 9, z / 9, seed + 61) > 0.6 : room && depth > 6) c[idx(lx, y, lz)] = B.Aire;
      // Cavernas profundas: salas enormes cerca del fondo del mundo
      else if (y > 4 && y < 34 && depth > 10 && noise3(x / 30, y / 12, z / 30, seed + 67) > 0.71 + Math.abs(y - 18) * 0.006) c[idx(lx, y, lz)] = B.Aire;
    }
    // Barrancos: grietas estrechas y muy hondas que bajan desde la superficie casi hasta el fondo
    const rv = Math.abs(noise2(x / 70, z / 70, seed + 73) - 0.5), on = noise2(x / 45, z / 45, seed + 79) > 0.62;
    const w = 0.006 + noise2(x / 13, z / 13, seed + 83) * 0.008;
    if (on && rv < w) {
      const floor = 6 + Math.floor(noise2(x / 11, z / 11, seed + 89) * 8) + Math.floor((rv / w) * 10);
      for (let y = floor; y <= h; y++) if (c[idx(lx, y, lz)] !== B.RocaBase) c[idx(lx, y, lz)] = B.Aire;
    }
  }
  // Minerales en vetas, por profundidad: carbón arriba, hierro y oro más abajo, diamante y esmeralda en lo más hondo.
  const ORES: [number, number, number, number][] = [ // bloque, altura máxima, probabilidad de veta, tamaño
    [B.Carbon, 100, 0.0045, 7], [B.Hierro, 64, 0.0035, 5], [B.Oro, 32, 0.0016, 4], [B.Diamante, 16, 0.0012, 4], [B.Esmeralda, 22, 0.0006, 2], [B.Lapislazuli, 30, 0.0011, 4], [B.Obsidiana, 9, 0.0007, 5], [B.MineralVolcanita, 12, 0.0004, 2], [B.Grava, 70, 0.0015, 9],
  ];
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) for (let y = 3; y < H; y++) {
    const host = c[idx(lx, y, lz)];
    if (host !== B.Piedra && host !== B.PizarraProfunda) continue;
    const x = x0 + lx, z = z0 + lz;
    for (let k = 0; k < ORES.length; k++) {
      const [ore, maxY, p, size] = ORES[k];
      if (y > maxY || hash3(x, y, z, seed + 100 + k) >= p) continue;
      for (let i = 0; i < size; i++) {
        const ox = lx + Math.floor(hash3(x, y, i, seed + 200 + k) * 3) - 1, oy = y + Math.floor(hash3(y, i, z, seed + 300 + k) * 3) - 1, oz = lz + Math.floor(hash3(i, x, z, seed + 400 + k) * 3) - 1;
        if (ox >= 0 && oz >= 0 && ox < CHUNK && oz < CHUNK && oy > 0 && (c[idx(ox, oy, oz)] === B.Piedra || c[idx(ox, oy, oz)] === B.PizarraProfunda)) c[idx(ox, oy, oz)] = ore;
      }
      break;
    }
  }
  // Arcilla: manchas bajo la arena y la tierra, cerca de la superficie
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    if (noise2(x / 11, z / 11, seed + 71) < 0.8) continue;
    for (let y = h - 4; y < h - 1; y++) if (y > 3 && (c[idx(lx, y, lz)] === B.Tierra || c[idx(lx, y, lz)] === B.Arena)) c[idx(lx, y, lz)] = B.Arcilla;
  }
  // Flores sobre la hierba (en manchas): rosas, dientes de león y acianos
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    if (h + 1 >= H || c[idx(lx, h, lz)] !== B.Hierba || c[idx(lx, h + 1, lz)] !== B.Aire) continue;
    const patch = noise2(x / 7, z / 7, seed + 83);
    if (patch < 0.76 || rand2(x, z, 87, seed) > 0.1) continue; // manchitas de flores, no alfombras
    const kind = noise2(x / 23, z / 23, seed + 89);
    c[idx(lx, h + 1, lz)] = kind < 0.4 ? B.Rosa : kind < 0.7 ? B.DienteLeon : B.Aciano;
  }
  // Árboles repartidos: el mundo se divide en casillas de 6 x 6 y en cada una puede nacer, como mucho, un árbol
  // en un punto al azar de su interior. Así nunca salen pegados en fila y quedan claros entre ellos.
  // También los de las casillas de al lado, que meten hojas en este trozo.
  const put = (px: number, py: number, pz: number, b: number, onlyAir: boolean) => {
    const lx = px - x0, lz = pz - z0;
    if (lx < 0 || lz < 0 || lx >= CHUNK || lz >= CHUNK || py < 0 || py >= H) return;
    if (!onlyAir || c[idx(lx, py, lz)] === B.Aire || CROSS_GEN.has(c[idx(lx, py, lz)])) c[idx(lx, py, lz)] = b;
  };
  const CELL = 6;
  for (let gx = Math.floor((x0 - 4) / CELL); gx <= Math.floor((x0 + CHUNK + 4) / CELL); gx++)
    for (let gz = Math.floor((z0 - 4) / CELL); gz <= Math.floor((z0 + CHUNK + 4) / CELL); gz++) {
      const x = gx * CELL + 1 + Math.floor(rand2(gx, gz, 1, seed) * (CELL - 2)), z = gz * CELL + 1 + Math.floor(rand2(gx, gz, 2, seed) * (CELL - 2));
      const bio = biomeAt(x, z, seed);
      const flat = flatness(x, z, seed);
      // Bosque: casi todas las casillas; llanura: muy pocos y aún menos en las más planas; montaña baja: algunos
      const chance = bio === 'bosque' ? 0.62 : bio === 'llanura' ? 0.07 * (1 - flat * 0.8) : bio === 'montana' ? 0.12 : 0;
      if (rand2(gx, gz, 3, seed) >= chance) continue;
      const y = surfaceHeight(x, z, seed);
      if (y > 80) continue;
      // El tronco solo si el suelo sigue ahí (no lo ha comido una cueva)
      const lx0 = x - x0, lz0 = z - z0;
      if (lx0 >= 0 && lz0 >= 0 && lx0 < CHUNK && lz0 < CHUNK && c[idx(lx0, y, lz0)] !== B.Hierba) continue;
      // Forma del árbol: normal, alto y estrecho, grande y ancho, o un arbusto
      const r = rand2(gx, gz, 4, seed);
      const kind = bio === 'llanura' && r < 0.45 ? 'arbusto' : bio === 'bosque' && r < 0.14 ? 'grande' : r > 0.72 ? 'alto' : 'normal';
      put(x, y, z, B.Tierra, false);
      if (kind === 'arbusto') {
        put(x, y + 1, z, B.Tronco, false);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 1; dy <= 2; dy++)
          if ((dx === 0 && dz === 0 && dy === 1) || (Math.abs(dx) + Math.abs(dz) === 2 && rand2(x + dx, z + dz, 5 + dy, seed) < 0.6)) continue;
          else put(x + dx, y + dy, z + dz, B.Hojas, true);
        continue;
      }
      const trunk = kind === 'alto' ? 6 + Math.floor(rand2(gx, gz, 6, seed) * 3) : kind === 'grande' ? 5 + Math.floor(rand2(gx, gz, 6, seed) * 2) : 4 + Math.floor(rand2(gx, gz, 6, seed) * 3);
      for (let i = 1; i <= trunk; i++) put(x, y + i, z, B.Tronco, false);
      const top = y + trunk;
      if (kind === 'alto') {
        // Copa estrecha y alargada
        for (let dy = -3; dy <= 1; dy++) {
          const rr = dy >= 0 ? (dy === 1 ? 0 : 1) : 1 + (dy === -2 ? 1 : 0);
          for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) {
            if (rr > 0 && Math.abs(dx) === rr && Math.abs(dz) === rr) continue;
            put(x + dx, top + dy, z + dz, B.Hojas, true);
          }
        }
      } else {
        const R = kind === 'grande' ? 3 : 2;
        for (let dy = -2; dy <= 1; dy++) {
          const rr = dy >= 0 ? R - 1 : R;
          for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) {
            const corner = Math.abs(dx) === rr && Math.abs(dz) === rr;
            if (corner && (dy === 1 || rand2(x + dx, z + dz, 20 + dy, seed) < 0.5)) continue;
            if (kind === 'grande' && Math.hypot(dx, dz) > rr + 0.3) continue;
            put(x + dx, top + dy, z + dz, B.Hojas, true);
          }
        }
        if (kind === 'grande') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rand2(x + dx, z + dz, 30, seed) < 0.5) put(x + dx, top - 2, z + dz, B.Tronco, false); // ramas
      }
    }
  // Hierba alta (más en las llanuras), para que el suelo no sea todo igual
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    if (h + 1 >= H || c[idx(lx, h, lz)] !== B.Hierba || c[idx(lx, h + 1, lz)] !== B.Aire) continue;
    const bio = biomes[lx * CHUNK + lz];
    const patch = noise2(x / 9, z / 9, seed + 91);
    const p = (bio === 'llanura' ? 0.16 : bio === 'bosque' ? 0.06 : 0.03) * (patch > 0.55 ? 2.2 : 0.5);
    if (rand2(x, z, 40, seed) < p) c[idx(lx, h + 1, lz)] = B.HierbaAlta;
  }
  // Plantas sueltas: setas a la sombra del bosque, calabazas en las llanuras, cañas de azúcar en el desierto y hielo en las cumbres
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    if (h + 3 >= H) continue;
    const ground = c[idx(lx, h, lz)], free = c[idx(lx, h + 1, lz)] === B.Aire, bio = biomes[lx * CHUNK + lz], r = rand2(x, z, 120, seed);
    if (ground === B.PiedraNevada && r < 0.1) { c[idx(lx, h, lz)] = B.Hielo; continue; }
    if (!free) continue;
    if (ground === B.Hierba && bio === 'bosque' && r < 0.012) c[idx(lx, h + 1, lz)] = rand2(x, z, 121, seed) < 0.5 ? B.SetaRoja : B.SetaMarron;
    else if (ground === B.Hierba && bio === 'llanura' && r < 0.0035) c[idx(lx, h + 1, lz)] = B.Calabaza;
    else if (ground === B.Arena && r < 0.006) {
      const tall = 1 + Math.floor(rand2(x, z, 122, seed) * 3);
      for (let k = 1; k <= tall; k++) c[idx(lx, h + k, lz)] = B.Cana;
    }
  }
  // En las cuevas: setas en el suelo y telarañas en los rincones
  for (let lx = 0; lx < CHUNK; lx++) for (let lz = 0; lz < CHUNK; lz++) {
    const x = x0 + lx, z = z0 + lz, h = heights[lx * CHUNK + lz];
    for (let y = 4; y < Math.min(h - 6, 50); y++) {
      if (c[idx(lx, y, lz)] !== B.Aire) continue;
      const r = hash3(x, y, z, seed + 130);
      if (r < 0.004 && isSolid(c[idx(lx, y - 1, lz)])) c[idx(lx, y, lz)] = r < 0.002 ? B.SetaMarron : B.SetaRoja;
      else if (r > 0.996 && isSolid(c[idx(lx, y + 1, lz)])) c[idx(lx, y, lz)] = B.Telarana;
    }
  }
  // Aldeas, torres en ruinas, templos y mazmorras
  placeStructures(c, seed, cx, cz);
  return c;
}

export class World {
  readonly seed: number;
  /** Trozos generados (se pueden descargar: se regeneran igual y se les vuelven a poner los cambios). */
  readonly chunks = new Map<number, Uint8Array>();
  /** Cambios hechos por los jugadores (clave de casilla -> bloque). */
  readonly edits = new Map<number, number>();
  private editsByChunk = new Map<number, number[]>();
  private gen: (seed: number, cx: number, cz: number) => Uint8Array;
  constructor(seed: number, gen: (seed: number, cx: number, cz: number) => Uint8Array = generateChunk) { this.seed = seed; this.gen = gen; }
  /** Mundo vacío (todo aire) para pruebas. */
  static empty(seed = 1) { return new World(seed, () => new Uint8Array(CH_SIZE)); }
  private chunk(cx: number, cz: number): Uint8Array {
    const k = chunkKey(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = this.gen(this.seed, cx, cz);
      for (const e of this.editsByChunk.get(k) ?? []) { const [x, y, z] = unkey(e); c[((y * CHUNK) + (z - cz * CHUNK)) * CHUNK + (x - cx * CHUNK)] = this.edits.get(e)!; }
      this.chunks.set(k, c);
    }
    return c;
  }
  hasChunk(cx: number, cz: number) { return this.chunks.has(chunkKey(cx, cz)); }
  /** Datos crudos de un trozo (lo genera si hace falta): para leer muchos bloques deprisa. Índice: (y * 16 + z local) * 16 + x local. */
  chunkData(cx: number, cz: number) { return this.chunk(cx, cz); }
  get(x: number, y: number, z: number): number {
    if (y < 0) return B.RocaBase;
    if (y >= H) return B.Aire;
    if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return B.RocaBase; // muy, muy lejos
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    return this.chunk(cx, cz)[(y * CHUNK + (z - cz * CHUNK)) * CHUNK + (x - cx * CHUNK)];
  }
  /** Cambia un bloque. `record` = false para cambios de prueba que se deshacen enseguida. */
  set(x: number, y: number, z: number, b: number, record = true) {
    if (y < 0 || y >= H || Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    this.chunk(cx, cz)[(y * CHUNK + (z - cz * CHUNK)) * CHUNK + (x - cx * CHUNK)] = b;
    if (!record) return;
    const k = key(x, y, z), ck = chunkKey(cx, cz);
    if (!this.edits.has(k)) { let list = this.editsByChunk.get(ck); if (!list) this.editsByChunk.set(ck, (list = [])); list.push(k); }
    this.edits.set(k, b);
  }
  /** Aplica cambios recibidos (clave, bloque, clave, bloque...). */
  applyEdits(flat: number[]) { for (let i = 0; i < flat.length; i += 2) { const [x, y, z] = unkey(flat[i]); this.set(x, y, z, flat[i + 1]); } }
  /** Olvida los trozos lejanos (ahorra memoria; los cambios se conservan). */
  unloadFar(x: number, z: number, radiusChunks: number) {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    for (const k of this.chunks.keys()) {
      const kx = Math.floor(k / 8192) - 4096, kz = (k % 8192) - 4096;
      if (Math.abs(kx - cx) > radiusChunks || Math.abs(kz - cz) > radiusChunks) this.chunks.delete(k);
    }
  }
  /** Olvida los trozos que están lejos de todos esos puntos (servidor con varios jugadores). */
  unloadAwayFrom(points: [number, number][], radiusChunks: number) {
    const centers = points.map(([x, z]) => [Math.floor(x / CHUNK), Math.floor(z / CHUNK)]);
    for (const k of this.chunks.keys()) {
      const kx = Math.floor(k / 8192) - 4096, kz = (k % 8192) - 4096;
      if (!centers.some(([cx, cz]) => Math.abs(kx - cx) <= radiusChunks && Math.abs(kz - cz) <= radiusChunks)) this.chunks.delete(k);
    }
  }
  /** Altura del bloque sólido más alto de la columna (o -1). */
  top(x: number, z: number): number {
    for (let y = H - 1; y >= 0; y--) if (isSolid(this.get(x, y, z))) return y;
    return -1;
  }
}

/** Crea el mundo de una semilla (los trozos se generan cuando hacen falta). */
export function generate(seed: number): World { return new World(seed); }

/** Punto de aparición: cerca del centro, sobre hierba (no en el desierto ni en lo alto de una montaña). */
export function spawnPoint(w: World): [number, number, number] {
  for (let r = 0; r < 400; r += 8) for (let a = 0; a < 8; a++) {
    const x = Math.round(Math.cos(a * Math.PI / 4) * r), z = Math.round(Math.sin(a * Math.PI / 4) * r);
    const t = w.top(x, z);
    if (w.get(x, t, z) === B.Hierba && t < 75 && w.get(x, t + 1, z) === B.Aire) return [x + 0.5, t + 1.01, z + 0.5];
    if (r === 0) break;
  }
  return [0.5, w.top(0, 0) + 1.01, 0.5];
}

// ---------- Apuntar a un bloque ----------

export interface Hit { x: number; y: number; z: number; /** Bloque vacío delante de la cara tocada (donde se colocaría uno nuevo). */ px: number; py: number; pz: number; dist: number }

/** Recorre los bloques que cruza un rayo (algoritmo DDA) y devuelve el primero sólido o visible a menos de `max`. */
export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
  let tx = dx > 0 ? (x + 1 - ox) * tdx : (ox - x) * tdx;
  let ty = dy > 0 ? (y + 1 - oy) * tdy : (oy - y) * tdy;
  let tz = dz > 0 ? (z + 1 - oz) * tdz : (oz - z) * tdz;
  let px = x, py = y, pz = z, t = 0;
  while (t <= max) {
    const b = w.get(x, y, z);
    if (b !== B.Aire) return { x, y, z, px, py, pz, dist: t };
    px = x; py = y; pz = z;
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; } else if (ty < tz) { y += sy; t = ty; ty += tdy; } else { z += sz; t = tz; tz += tdz; }
  }
  return null;
}

// ---------- Física ----------

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; onGround: boolean; /** Altura desde la que empezó a caer (para el daño por caída). */ fallFrom: number }
export const GRAVITY = 28;
export const JUMP_SPEED = 8.6;

/** Choca la caja del cuerpo (ancho w, alto h, pies en y) contra los bloques sólidos. */
function blocked(wd: World, x: number, y: number, z: number, hw: number, h: number): boolean {
  for (let bx = Math.floor(x - hw); bx <= Math.floor(x + hw - 1e-6); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + h - 1e-6); by++)
      for (let bz = Math.floor(z - hw); bz <= Math.floor(z + hw - 1e-6); bz++)
        if (isSolid(wd.get(bx, by, bz))) return true;
  return false;
}
export const bodyBlocked = blocked;

/**
 * Mueve un cuerpo: `wishX/wishZ` es la velocidad horizontal deseada (bloques/s), `jump` salta si está en el suelo.
 * Cada eje se resuelve por separado para deslizar por las paredes. Devuelve los bloques de caída al aterrizar.
 */
export function moveBody(wd: World, b: Body, wishX: number, wishZ: number, jump: boolean, dt: number, hw = 0.3, h = 1.8, jumpSpeed = JUMP_SPEED, flyVy: number | null = null): number {
  // Aceleración horizontal rápida en el suelo, más lenta en el aire
  const k = Math.min(1, dt * (b.onGround || flyVy !== null ? 20 : 6));
  b.vx += (wishX - b.vx) * k; b.vz += (wishZ - b.vz) * k;
  if (flyVy !== null) { b.vy = flyVy; b.fallFrom = b.y; } // volando: sin gravedad ni daño al caer
  else {
    if (jump && b.onGround) { b.vy = jumpSpeed; b.onGround = false; }
    b.vy = Math.max(-40, b.vy - GRAVITY * dt);
  }
  let landed = 0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy), Math.abs(b.vz)) * dt / 0.25));
  const sdt = dt / steps;
  for (let s = 0; s < steps; s++) {
    const nx = b.x + b.vx * sdt;
    if (!blocked(wd, nx, b.y, b.z, hw, h)) b.x = nx; else b.vx = 0;
    const nz = b.z + b.vz * sdt;
    if (!blocked(wd, b.x, b.y, nz, hw, h)) b.z = nz; else b.vz = 0;
    const ny = b.y + b.vy * sdt;
    if (!blocked(wd, b.x, ny, b.z, hw, h)) {
      if (b.onGround && b.vy <= 0) b.fallFrom = b.y;
      b.y = ny; b.onGround = false;
      if (b.vy > 0) b.fallFrom = b.y;
    } else {
      if (b.vy < 0) {
        b.y = Math.floor(ny) + 1; // apoyado justo encima del bloque
        if (!b.onGround) { landed = Math.max(0, b.fallFrom - b.y); b.fallFrom = b.y; }
        b.onGround = true;
      }
      b.vy = 0;
    }
  }
  if (b.onGround) b.fallFrom = b.y;
  if (b.y < -20) { b.y = H; b.vy = 0; } // por si acaso: nunca se cae del mundo para siempre
  return landed;
}
