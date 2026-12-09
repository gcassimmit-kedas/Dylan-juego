// Objetos de Bloques: bloques que se llevan en el inventario, materiales y herramientas; recetas de crafteo
// (a mano, en la mesa de crafteo o en el horno) e inventario. Lógica pura y testeable.
import { B, BLOCKS, COLORES, isDoor } from './voxel.ts';

export const I = {
  Palo: 100, Carbon: 101, LingoteHierro: 102, LingoteOro: 103, Diamante: 104,
  Manzana: 105, CarnePodrida: 106, CarneAsada: 107, Esmeralda: 108, Pedernal: 109,
  Flecha: 126, Arco: 127, Pluma: 128, Cuero: 129, CerdoCrudo: 130, CerdoAsado: 131, FileteCrudo: 132, Filete: 133,
  PolloCrudo: 134, PolloAsado: 135, CorderoCrudo: 136, CorderoAsado: 137, Hueso: 138, Ladrillo: 139, Cuerda: 140, BolaArcilla: 145,
  /** Tintes de los 16 colores (en el orden de COLORES): 150-165. El blanco es la harina de hueso. */
  Tinte: 150,
  /** Huevos de generación (solo en modo creativo; no se fabrican): 170-176. */
  Huevo: 170,
  Cuenco: 300, SopaSetas: 301, ManzanaDorada: 302, Papel: 303, Libro: 304, Tijeras: 305, Lapislazuli: 306, Polvora: 307, Mechero: 308,
  Puerta: 309, FragmentoVolcanita: 310, LingoteVolcanita: 311,
} as const;
/** Comida: cuánto quita el hambre (en medios muslos, de 20). */
export const FOOD: Partial<Record<number, number>> = {
  105: 4, 106: 2, 107: 8, [I.CerdoCrudo]: 3, [I.CerdoAsado]: 8, [I.FileteCrudo]: 3, [I.Filete]: 8,
  [I.PolloCrudo]: 2, [I.PolloAsado]: 6, [I.CorderoCrudo]: 2, [I.CorderoAsado]: 6, [I.SopaSetas]: 6, [I.ManzanaDorada]: 8,
};
export type ToolType = 'pico' | 'hacha' | 'pala' | 'espada';
export const TOOL_TYPES: ToolType[] = ['pico', 'hacha', 'pala', 'espada'];
export const TIERS = ['madera', 'piedra', 'hierro', 'diamante'] as const;
export type Tier = (typeof TIERS)[number];
export type ToolMat = Tier | 'oro' | 'volcanita';
/** Id de una herramienta: 110 + tipo x 4 + material (0 madera ... 3 diamante); las de oro, 141 + tipo. */
export const toolId = (type: ToolType, tier: ToolMat) => tier === 'volcanita' ? 312 + TOOL_TYPES.indexOf(type)
  : (tier === 'oro' ? 141 : 110 + TIERS.indexOf(tier)) + TOOL_TYPES.indexOf(type) * (tier === 'oro' ? 1 : 4);

/** Armaduras: casco, peto, perneras y botas de cuero, hierro, oro, diamante y volcanita. Id = 180 + material x 4 + pieza. */
export const ARMOR_PIECES = ['casco', 'peto', 'perneras', 'botas'] as const;
export type ArmorPiece = (typeof ARMOR_PIECES)[number];
export const ARMOR_MATS = ['cuero', 'hierro', 'oro', 'diamante', 'volcanita'] as const;
export type ArmorMat = (typeof ARMOR_MATS)[number];
export const armorId = (piece: ArmorPiece, mat: ArmorMat) => 180 + ARMOR_MATS.indexOf(mat) * 4 + ARMOR_PIECES.indexOf(piece);
/** Puntos de defensa de cada pieza (de 20 en total): cada punto quita un 4 % del daño. */
const ARMOR_POINTS: Record<ArmorMat, number[]> = { cuero: [1, 3, 2, 1], hierro: [2, 6, 5, 2], oro: [2, 5, 3, 1], diamante: [3, 8, 6, 3], volcanita: [3, 8, 7, 4] };

/** Seres que salen de los huevos de generación (en este orden a partir de I.Huevo). */
export const EGG_MOBS = ['cerdo', 'vaca', 'gallina', 'oveja', 'zombi', 'esqueleto', 'arana'] as const;
const EGG_NAME = ['cerdo', 'vaca', 'gallina', 'oveja', 'zombi', 'esqueleto', 'araña'];

export interface ItemDef {
  id: number; name: string; stack: number; block?: number;
  /** tier: nivel de minado (1 madera ... 4 diamante); speed: rapidez al romper; mat: material (para dibujarla). */
  tool?: { type: ToolType; tier: number; speed: number; mat: ToolMat };
  armor?: { piece: number; mat: number; points: number };
  /** Ser que sale de un huevo de generación. */
  egg?: (typeof EGG_MOBS)[number];
  /** Solo en el modo creativo (no se fabrica ni se encuentra). */
  creativeOnly?: boolean;
}
const TIER_NAME: Record<ToolMat, string> = { madera: 'de madera', piedra: 'de piedra', hierro: 'de hierro', diamante: 'de diamante', oro: 'de oro', volcanita: 'de volcanita' };
const TYPE_NAME: Record<ToolType, string> = { pico: 'Pico', hacha: 'Hacha', pala: 'Pala', espada: 'Espada' };
const ARMOR_NAME: Record<ArmorPiece, string> = { casco: 'Casco', peto: 'Peto', perneras: 'Perneras', botas: 'Botas' };
const SPEED = [1, 2, 4, 6, 8, 10]; // a mano, madera, piedra, hierro, diamante, volcanita

export const ITEMS = new Map<number, ItemDef>();
BLOCKS.forEach((b, id) => {
  if (b.name && id !== B.Aire && id !== B.RocaBase && id !== B.HornoEncendido && id !== B.TNTEncendida && !isDoor(id))
    ITEMS.set(id, { id, name: b.name, stack: 64, block: id, creativeOnly: id === B.Generador || id === B.Barrera || undefined });
});
for (const [id, name] of [[I.Palo, 'Palo'], [I.Carbon, 'Carbón'], [I.LingoteHierro, 'Lingote de hierro'], [I.LingoteOro, 'Lingote de oro'], [I.Diamante, 'Diamante'],
  [I.Manzana, 'Manzana'], [I.CarnePodrida, 'Carne podrida'], [I.CarneAsada, 'Carne asada'], [I.Esmeralda, 'Esmeralda'], [I.Pedernal, 'Pedernal'],
  [I.Flecha, 'Flecha'], [I.Pluma, 'Pluma'], [I.Cuero, 'Cuero'], [I.CerdoCrudo, 'Chuleta de cerdo cruda'], [I.CerdoAsado, 'Chuleta de cerdo asada'],
  [I.FileteCrudo, 'Filete crudo'], [I.Filete, 'Filete asado'], [I.PolloCrudo, 'Pollo crudo'], [I.PolloAsado, 'Pollo asado'],
  [I.CorderoCrudo, 'Cordero crudo'], [I.CorderoAsado, 'Cordero asado'], [I.Hueso, 'Hueso'], [I.Ladrillo, 'Ladrillo'], [I.Cuerda, 'Cuerda'],
  [I.BolaArcilla, 'Bola de arcilla']] as const)
  ITEMS.set(id, { id, name, stack: 64 });
ITEMS.set(I.Arco, { id: I.Arco, name: 'Arco', stack: 1 });
for (const [id, name, stack] of [[I.Cuenco, 'Cuenco', 64], [I.SopaSetas, 'Sopa de setas', 1], [I.ManzanaDorada, 'Manzana dorada', 64], [I.Papel, 'Papel', 64],
  [I.Libro, 'Libro', 64], [I.Tijeras, 'Tijeras', 1], [I.Lapislazuli, 'Lapislázuli', 64], [I.Polvora, 'Pólvora', 64], [I.Mechero, 'Mechero', 1],
  [I.Puerta, 'Puerta de madera', 64], [I.FragmentoVolcanita, 'Fragmento de volcanita', 64], [I.LingoteVolcanita, 'Lingote de volcanita', 64]] as const)
  ITEMS.set(id, { id, name, stack });
COLORES.forEach((c, i) => ITEMS.set(I.Tinte + i, { id: I.Tinte + i, name: i === 0 ? 'Harina de hueso' : `Tinte ${c.name}`, stack: 64 }));
EGG_MOBS.forEach((m, i) => ITEMS.set(I.Huevo + i, { id: I.Huevo + i, name: `Huevo de ${EGG_NAME[i]}`, stack: 64, egg: m, creativeOnly: true }));
for (const type of TOOL_TYPES) {
  for (const tier of TIERS) {
    const id = toolId(type, tier), t = TIERS.indexOf(tier) + 1;
    ITEMS.set(id, { id, name: `${TYPE_NAME[type]} ${TIER_NAME[tier]}`, stack: 1, tool: { type, tier: t, speed: SPEED[t], mat: tier } });
  }
  // Oro: rompe más rápido que nada, pero solo mina lo que un pico de madera
  const id = toolId(type, 'oro');
  ITEMS.set(id, { id, name: `${TYPE_NAME[type]} ${TIER_NAME.oro}`, stack: 1, tool: { type, tier: 1, speed: 10, mat: 'oro' } });
  // Volcanita: lo mejor de todo (mina como el diamante, más rápido, y pega más)
  const v = toolId(type, 'volcanita');
  ITEMS.set(v, { id: v, name: `${TYPE_NAME[type]} ${TIER_NAME.volcanita}`, stack: 1, tool: { type, tier: 5, speed: SPEED[5], mat: 'volcanita' } });
}
for (const mat of ARMOR_MATS) ARMOR_PIECES.forEach((piece, k) => {
  const id = armorId(piece, mat), m = ARMOR_MATS.indexOf(mat);
  const name = `${ARMOR_NAME[piece]} de ${mat}`;
  ITEMS.set(id, { id, name, stack: 1, armor: { piece: k, mat: m, points: ARMOR_POINTS[mat][k] } });
});
export const itemName = (id: number) => ITEMS.get(id)?.name ?? 'Objeto';
/** Daño que queda tras la armadura puesta (cada punto quita un 4 %, hasta el 88 % con volcanita entera). */
export function armorReduce(dmg: number, armor: Slot[]): number {
  const pts = armor.reduce((a, s) => a + (s ? ITEMS.get(s.id)?.armor?.points ?? 0 : 0), 0);
  return dmg * (1 - Math.min(22, pts) * 0.04);
}

// ---------- Minar y luchar ----------

/** Segundos que se tarda en romper un bloque con lo que se lleva en la mano (Infinity si no se puede). */
export function breakTime(block: number, held: number | null): number {
  const def = BLOCKS[block];
  if (!def || !Number.isFinite(def.hardness)) return Infinity;
  if (held === I.Tijeras && SHEARS.has(block)) return 0.2; // las tijeras cortan hojas, telarañas y lana enseguida
  const tool = held !== null ? ITEMS.get(held)?.tool : undefined;
  const right = !!tool && tool.type === def.tool;
  const canHarvest = def.needs === 0 || (right && tool!.type === 'pico' && tool!.tier >= def.needs);
  const speed = right ? tool!.speed : 1;
  return (def.hardness * (canHarvest ? 1.5 : 5)) / speed;
}
/** Qué suelta un bloque al romperlo con lo que se lleva (null = nada). */
export function dropOf(block: number, held: number | null): number | null {
  const def = BLOCKS[block];
  if (held === I.Tijeras && (block === B.Hojas || block === B.Telarana)) return block; // con tijeras se guardan enteras
  const tool = held !== null ? ITEMS.get(held)?.tool : undefined;
  if (def.needs > 0 && !(tool && tool.type === 'pico' && tool.tier >= def.needs)) return null;
  return def.drop === undefined ? block : def.drop;
}
/** Lo que cortan las tijeras. */
const SHEARS = new Set<number>([B.Hojas, B.Telarana, ...COLORES.map((_, i) => B.Lana + i)]);
/** Daño de un golpe (en medios corazones) según lo que se lleva. */
export function attackDamage(held: number | null): number {
  const tool = held !== null ? ITEMS.get(held)?.tool : undefined;
  if (!tool) return 1;
  return tool.type === 'espada' ? 3 + tool.tier : tool.type === 'hacha' ? 2 + tool.tier : 1 + Math.ceil(tool.tier / 2);
}

// ---------- Recetas ----------
// Cada receta es un dibujo en la cuadrícula de crafteo (con forma) o un puñado de cosas en cualquier sitio (sin forma).
// Las que caben en 2 x 2 se hacen en el inventario; las más grandes, en la cuadrícula de 3 x 3 de la mesa de crafteo.

export type Station = 'mano' | 'mesa' | 'horno';
export type RecipeCat = 'basico' | 'herramientas' | 'armaduras' | 'combate' | 'bloques' | 'colores';
export interface Recipe {
  id: string; out: number; n: number; cat: RecipeCat;
  /** Con forma: filas de la cuadrícula (espacio = vacío) y qué objeto es cada letra. */
  shape?: string[]; key?: Record<string, number>;
  /** Sin forma: objetos que hacen falta, en cualquier casilla. */
  shapeless?: number[];
  /** Total de cada material (se calcula de la forma). */
  needs: [number, number][];
  /** 'mano' si cabe en 2 x 2; 'mesa' si necesita la cuadrícula de 3 x 3. */
  station: Station;
}
function shaped(id: string, out: number, n: number, cat: RecipeCat, shape: string[], key: Record<string, number>): Recipe {
  const counts = new Map<number, number>();
  for (const row of shape) for (const ch of row) if (ch !== ' ') counts.set(key[ch], (counts.get(key[ch]) ?? 0) + 1);
  const big = shape.length > 2 || shape.some((r) => r.length > 2);
  return { id, out, n, cat, shape, key, needs: [...counts], station: big ? 'mesa' : 'mano' };
}
function shapeless(id: string, out: number, n: number, cat: RecipeCat, items: number[]): Recipe {
  const counts = new Map<number, number>();
  for (const it of items) counts.set(it, (counts.get(it) ?? 0) + 1);
  return { id, out, n, cat, shapeless: items, needs: [...counts], station: items.length > 4 ? 'mesa' : 'mano' };
}
const P_ = I.Palo;
const TOOL_SHAPE: Record<ToolType, string[]> = { pico: ['XXX', ' | ', ' | '], hacha: ['XX', 'X|', ' |'], pala: ['X', '|', '|'], espada: ['X', 'X', '|'] };
const TOOL_MAT: Record<Exclude<ToolMat, 'volcanita'>, number> = { madera: B.Tablas, piedra: B.Adoquin, hierro: I.LingoteHierro, diamante: I.Diamante, oro: I.LingoteOro };
const ARMOR_SHAPE: Record<ArmorPiece, string[]> = { casco: ['XXX', 'X X'], peto: ['X X', 'XXX', 'XXX'], perneras: ['XXX', 'X X', 'X X'], botas: ['X X', 'X X'] };
const ARMOR_MAT: Record<Exclude<ArmorMat, 'volcanita'>, number> = { cuero: I.Cuero, hierro: I.LingoteHierro, oro: I.LingoteOro, diamante: I.Diamante };
const T = (i: number) => I.Tinte + i;
/** Tintes de dos colores que se mezclan: resultado, color A, color B (índices de COLORES). */
const MEZCLAS: [number, number, number][] = [
  [1, 14, 4], [2, 10, 6], [3, 11, 0], [5, 13, 0], [6, 14, 0], [7, 15, 0], [8, 7, 0], [9, 11, 13], [10, 14, 11], [12, 14, 13], [13, 11, 4],
];
const MATERIAL_BLOCKS: [number, number, string][] = [
  [B.BloqueHierro, I.LingoteHierro, 'hierro'], [B.BloqueOro, I.LingoteOro, 'oro'], [B.BloqueDiamante, I.Diamante, 'diamante'],
  [B.BloqueEsmeralda, I.Esmeralda, 'esmeralda'], [B.BloqueCarbon, I.Carbon, 'carbon'], [B.BloqueHueso, T(0), 'hueso'],
  [B.BloqueLapislazuli, I.Lapislazuli, 'lapislazuli'], [B.BloqueVolcanita, I.LingoteVolcanita, 'volcanita'],
];

export const RECIPES: Recipe[] = [
  // Lo básico
  shapeless('tablas', B.Tablas, 4, 'basico', [B.Tronco]),
  shaped('palos', P_, 4, 'basico', ['X', 'X'], { X: B.Tablas }),
  shaped('mesa', B.Mesa, 1, 'basico', ['XX', 'XX'], { X: B.Tablas }),
  shaped('antorchas', B.Antorcha, 4, 'basico', ['C', '|'], { C: I.Carbon, '|': P_ }),
  shaped('horno', B.Horno, 1, 'basico', ['XXX', 'X X', 'XXX'], { X: B.Adoquin }),
  shaped('cofre', B.Cofre, 1, 'basico', ['XXX', 'X X', 'XXX'], { X: B.Tablas }),
  shaped('farol', B.Farol, 1, 'basico', [' I ', 'ITI', ' I '], { I: I.LingoteHierro, T: B.Antorcha }),
  shaped('cuencos', I.Cuenco, 4, 'basico', ['X X', ' X '], { X: B.Tablas }),
  shaped('puertas', I.Puerta, 3, 'basico', ['XX', 'XX', 'XX'], { X: B.Tablas }),
  shapeless('sopa-setas', I.SopaSetas, 1, 'basico', [B.SetaRoja, B.SetaMarron, I.Cuenco]),
  shaped('manzana-dorada', I.ManzanaDorada, 1, 'basico', ['OOO', 'OMO', 'OOO'], { O: I.LingoteOro, M: I.Manzana }),
  shaped('papel', I.Papel, 3, 'basico', ['CCC'], { C: B.Cana }),
  shapeless('libro', I.Libro, 1, 'basico', [I.Papel, I.Papel, I.Papel, I.Cuero]),
  shaped('tijeras', I.Tijeras, 1, 'herramientas', [' X', 'X '], { X: I.LingoteHierro }),
  // Herramientas (madera, piedra, hierro, diamante y oro)
  ...([...TIERS, 'oro'] as const).flatMap((tier) => TOOL_TYPES.map((type) =>
    shaped(`${type}-${tier}`, toolId(type, tier), 1, 'herramientas', TOOL_SHAPE[type], { X: TOOL_MAT[tier], '|': P_ }))),
  // Armaduras
  ...(['cuero', 'hierro', 'oro', 'diamante'] as const).flatMap((mat) => ARMOR_PIECES.map((piece) =>
    shaped(`${piece}-${mat}`, armorId(piece, mat), 1, 'armaduras', ARMOR_SHAPE[piece], { X: ARMOR_MAT[mat] }))),
  // Volcanita: se hace un lingote con fragmentos y oro, y se mejora lo de diamante juntándolo con un lingote
  shapeless('lingote-volcanita', I.LingoteVolcanita, 1, 'herramientas', [I.FragmentoVolcanita, I.FragmentoVolcanita, I.FragmentoVolcanita, I.FragmentoVolcanita, I.LingoteOro, I.LingoteOro, I.LingoteOro, I.LingoteOro]),
  ...TOOL_TYPES.map((type) => shapeless(`${type}-volcanita`, toolId(type, 'volcanita'), 1, 'herramientas', [toolId(type, 'diamante'), I.LingoteVolcanita])),
  ...ARMOR_PIECES.map((piece) => shapeless(`${piece}-volcanita`, armorId(piece, 'volcanita'), 1, 'armaduras', [armorId(piece, 'diamante'), I.LingoteVolcanita])),
  // Arco y flechas
  shaped('arco', I.Arco, 1, 'combate', [' |S', '| S', ' |S'], { '|': P_, S: I.Cuerda }),
  shaped('flechas', I.Flecha, 4, 'combate', ['P', '|', 'F'], { P: I.Pedernal, '|': P_, F: I.Pluma }),
  shapeless('mechero', I.Mechero, 1, 'combate', [I.LingoteHierro, I.Pedernal]),
  shaped('tnt', B.TNT, 1, 'combate', ['PAP', 'APA', 'PAP'], { P: I.Polvora, A: B.Arena }),
  // Bloques de construcción
  ...MATERIAL_BLOCKS.flatMap(([blk, item, name]) => [
    shaped(`bloque-${name}`, blk, 1, 'bloques', ['XXX', 'XXX', 'XXX'], { X: item }),
    shapeless(`deshacer-${name}`, item, 9, 'bloques', [blk]),
  ]),
  shapeless('bolas-arcilla', I.BolaArcilla, 4, 'bloques', [B.Arcilla]),
  shaped('ladrillos', B.Ladrillos, 1, 'bloques', ['XX', 'XX'], { X: I.Ladrillo }),
  shaped('ladrillos-piedra', B.LadrillosPiedra, 4, 'bloques', ['XX', 'XX'], { X: B.Piedra }),
  shaped('ladrillos-cincelados', B.LadrillosCincelados, 1, 'bloques', ['X', 'X'], { X: B.LadrillosPiedra }),
  shaped('arenisca', B.Arenisca, 1, 'bloques', ['XX', 'XX'], { X: B.Arena }),
  shaped('arenisca-cincelada', B.AreniscaCincelada, 1, 'bloques', ['X', 'X'], { X: B.Arenisca }),
  shaped('lana-cuerda', B.Lana, 1, 'bloques', ['XX', 'XX'], { X: I.Cuerda }),
  shaped('libreria', B.Libreria, 1, 'bloques', ['TTT', 'LLL', 'TTT'], { T: B.Tablas, L: I.Libro }),
  shaped('farol-calabaza', B.FarolCalabaza, 1, 'bloques', ['C', 'A'], { C: B.Calabaza, A: B.Antorcha }),
  shaped('piedra-luminosa', B.PiedraLuminosa, 1, 'bloques', [' A ', 'AVA', ' A '], { A: B.Antorcha, V: B.Vidrio }),
  shapeless('adoquin-musgoso', B.AdoquinMusgoso, 1, 'bloques', [B.Adoquin, B.Hojas]),
  // Tintes: de flores, hueso y carbón, y mezclando
  shapeless('tinte-rojo', T(14), 1, 'colores', [B.Rosa]),
  shapeless('tinte-amarillo', T(4), 1, 'colores', [B.DienteLeon]),
  shapeless('tinte-azul', T(11), 1, 'colores', [B.Aciano]),
  shapeless('tinte-azul-lapislazuli', T(11), 1, 'colores', [I.Lapislazuli]),
  shapeless('harina-hueso', T(0), 3, 'colores', [I.Hueso]),
  shapeless('tinte-negro', T(15), 1, 'colores', [I.Carbon, I.Carbon]),
  ...MEZCLAS.map(([out, a, b]) => shapeless(`tinte-${out}`, T(out), 2, 'colores', [T(a), T(b)])),
  // Lana, terracota y vidrio de colores
  ...COLORES.slice(1).map((_, k) => shapeless(`lana-${k + 1}`, B.Lana + k + 1, 1, 'colores', [B.Lana, T(k + 1)])),
  ...COLORES.map((_, i) => shaped(`terracota-${i}`, B.TerracotaColor + i, 8, 'colores', ['XXX', 'XTX', 'XXX'], { X: B.Terracota, T: T(i) })),
  ...COLORES.map((_, i) => shaped(`vidrio-${i}`, B.VidrioColor + i, 8, 'colores', ['XXX', 'XTX', 'XXX'], { X: B.Vidrio, T: T(i) })),
];
export const recipeById = new Map(RECIPES.map((r) => [r.id, r]));

/** Casillas de la cuadrícula que se usan: las 4 de arriba a la izquierda (2 x 2) o las 9 (3 x 3). */
export const GRID_CELLS = { 2: [0, 1, 3, 4], 3: [0, 1, 2, 3, 4, 5, 6, 7, 8] } as const;

/** Qué receta forma lo que hay en la cuadrícula (9 casillas de 3 x 3, por filas), o null. */
export function matchGrid(grid: (number | null)[]): Recipe | null {
  const filled: [number, number, number][] = [];
  grid.forEach((id, i) => { if (id !== null && id !== undefined) filled.push([i % 3, Math.floor(i / 3), id]); });
  if (!filled.length) return null;
  const minX = Math.min(...filled.map((f) => f[0])), minY = Math.min(...filled.map((f) => f[1]));
  const w = Math.max(...filled.map((f) => f[0])) - minX + 1, h = Math.max(...filled.map((f) => f[1])) - minY + 1;
  const at = (x: number, y: number) => filled.find((f) => f[0] === x + minX && f[1] === y + minY)?.[2] ?? null;
  for (const r of RECIPES) {
    if (r.shapeless) {
      if (r.shapeless.length !== filled.length) continue;
      const left = [...r.shapeless];
      if (filled.every(([, , id]) => { const k = left.indexOf(id); if (k < 0) return false; left.splice(k, 1); return true; })) return r;
      continue;
    }
    const sh = r.shape!, rh = sh.length, rw = Math.max(...sh.map((row) => row.length));
    if (rw !== w || rh !== h) continue;
    // También vale dado la vuelta (como en un espejo)
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < rh && ok; y++) for (let x = 0; x < rw && ok; x++) {
        const ch = sh[y][mirror ? rw - 1 - x : x] ?? ' ';
        const want = ch === ' ' ? null : r.key![ch];
        if (at(x, y) !== want) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}

/** Dónde va cada material de una receta en la cuadrícula (para colocarla de una vez desde el libro de recetas). */
export function recipeLayout(r: Recipe): (number | null)[] {
  const g: (number | null)[] = Array(9).fill(null);
  if (r.shapeless) { const cells = r.shapeless.length > 4 ? GRID_CELLS[3] : GRID_CELLS[2]; r.shapeless.forEach((id, k) => { g[cells[k]] = id; }); return g; }
  r.shape!.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ' ') g[y * 3 + x] = r.key![ch]; }));
  return g;
}

// ---------- Horno ----------

/** Lo que se funde en el horno: entrada -> resultado. */
export const SMELT: Partial<Record<number, number>> = {
  [B.Hierro]: I.LingoteHierro, [B.Oro]: I.LingoteOro, [I.CarnePodrida]: I.CarneAsada, [B.Adoquin]: B.Piedra, [B.Tronco]: I.Carbon,
  [I.CerdoCrudo]: I.CerdoAsado, [I.FileteCrudo]: I.Filete, [I.PolloCrudo]: I.PolloAsado, [I.CorderoCrudo]: I.CorderoAsado,
  [B.Arena]: B.Vidrio, [I.BolaArcilla]: I.Ladrillo, [B.Arcilla]: B.Terracota, [B.Arenisca]: B.AreniscaLisa, [B.Piedra]: B.PiedraLisa,
  [B.LadrillosPiedra]: B.LadrillosAgrietados, [B.MineralVolcanita]: I.FragmentoVolcanita,
};
/** Combustible: segundos que arde cada unidad. */
export const FUEL: Partial<Record<number, number>> = {
  [I.Carbon]: 80, [B.Tronco]: 15, [B.Tablas]: 15, [B.Mesa]: 15, [B.Cofre]: 15, [I.Palo]: 5, [B.BloqueCarbon]: 720, [B.Libreria]: 15, [I.Cuenco]: 5, [I.Puerta]: 10,
};
export const SMELT_SECONDS = 8;

// ---------- Inventario ----------

export const SLOTS = 36; // 9 en la barra rápida + 27 en la mochila
export const HOTBAR = 9;
export type Slot = { id: number; n: number } | null;
export const newInventory = (): Slot[] => Array.from({ length: SLOTS }, () => null);

export function count(inv: Slot[], id: number): number {
  return inv.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0);
}
/** Mete objetos (llenando primero los montones que ya hay). Devuelve los que no caben. */
export function addItem(inv: Slot[], id: number, n: number): number {
  const max = ITEMS.get(id)?.stack ?? 64;
  for (const s of inv) if (n > 0 && s && s.id === id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
  for (let i = 0; i < inv.length && n > 0; i++) if (!inv[i]) { const k = Math.min(n, max); inv[i] = { id, n: k }; n -= k; }
  return n;
}
export function removeItem(inv: Slot[], id: number, n: number): boolean {
  if (count(inv, id) < n) return false;
  for (let i = inv.length - 1; i >= 0 && n > 0; i--) {
    const s = inv[i];
    if (!s || s.id !== id) continue;
    const k = Math.min(n, s.n); s.n -= k; n -= k;
    if (s.n === 0) inv[i] = null;
  }
  return true;
}
/** Por qué no se puede fabricar una receta (o null si se puede). `near` = estaciones que hay cerca. */
export function cannotCraft(inv: Slot[], r: Recipe, near: Set<Station>): string | null {
  if (r.station !== 'mano' && !near.has(r.station)) return r.station === 'mesa' ? 'Necesitas una mesa de crafteo cerca' : 'Necesitas un horno cerca';
  for (const [id, n] of r.needs) if (count(inv, id) < n) return 'Te faltan materiales';
  return null;
}
export function craft(inv: Slot[], r: Recipe, near: Set<Station>): boolean {
  if (cannotCraft(inv, r, near)) return false;
  const copy = inv.map((s) => (s ? { ...s } : null));
  for (const [id, n] of r.needs) removeItem(copy, id, n);
  if (addItem(copy, r.out, r.n) > 0) return false; // sin sitio: no se gasta nada
  inv.splice(0, inv.length, ...copy);
  return true;
}
/** Intercambia dos casillas (ordenar el inventario). */
export function swapSlots(inv: Slot[], a: number, b: number) {
  if (a < 0 || b < 0 || a >= inv.length || b >= inv.length) return;
  const s = inv[a]; inv[a] = inv[b]; inv[b] = s;
}
