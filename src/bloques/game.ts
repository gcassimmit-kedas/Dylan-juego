// Supervivencia de Bloques: jugadores (moverse, saltar, minar con su tiempo, colocar, luchar), 10 corazones,
// daño por caída, regeneración, día y noche, monstruos y muerte. Lógica pura: la ejecutan el navegador
// (un jugador, sin conexión) y el servidor (mundos compartidos, donde manda el servidor).
import { generate, spawnPoint, raycast, moveBody, bodyBlocked, isSolid, World, B, H, BLOCKS, USABLE, lightOf, key, unkey, isDoor, doorId, doorInfo, type Body } from './voxel.ts';
import { newInventory, addItem, removeItem, breakTime, dropOf, attackDamage, recipeById, craft as craftInv, cannotCraft, ITEMS, HOTBAR, swapSlots, FOOD, I, SMELT, FUEL, SMELT_SECONDS, matchGrid, recipeLayout, GRID_CELLS, armorReduce, count, toolId, armorId, type Slot, type Station, type Recipe } from './items.ts';
import { JUMP_SPEED } from './voxel.ts';
import { villagesNear, chestLoot } from './estructuras.ts';

export const MAX_HP = 20; // 10 corazones
export const EYE = 1.62;
export const REACH = 5;
export const WALK = 4.3;
export const DAY_SECONDS = 600; // un día entero dura 10 minutos
export const STATION_RANGE = 4.5;
export const MAX_FOOD = 20;

/** Mods: cambian las reglas del mundo. Los elige quien crea el mundo; valen para todos los que entran. */
export type ModId = 'terror' | 'supervivencia' | 'heroes' | 'creativo' | 'realista';
export const MODS: ModId[] = ['creativo', 'terror', 'supervivencia', 'heroes', 'realista'];
export const isMod = (v: unknown): v is ModId => typeof v === 'string' && (MODS as string[]).includes(v);
export const MOD_INFO: Record<ModId, { name: string; desc: string }> = {
  terror: { name: 'Terror', desc: 'Noches mucho más oscuras y con niebla, el doble de monstruos y más rápidos. Algo te observa desde lejos y desaparece si lo miras.' },
  supervivencia: { name: 'Supervivencia extrema', desc: 'Tienes hambre: come manzanas o carne asada. Los monstruos pegan más y al morir pierdes todo.' },
  heroes: { name: 'Superhéroes', desc: 'Saltas muy alto, corres más, rompes y golpeas con superfuerza y no te haces daño al caer.' },
  realista: { name: 'Ultra realista', desc: 'Todos los que entren ven el mundo con el shader ultra realista: sombras finas y largas, luz que brilla, bruma a lo lejos y colores de cine. Pide un dispositivo potente.' },
  creativo: { name: 'Modo creativo', desc: 'Todos los bloques y objetos sin límite (también los huevos de generación), nada se gasta, rompes al instante, no recibes daño y puedes volar.' },
};
/** Velocidad al andar y fuerza del salto según los mods (también la usa la predicción del cliente). */
export const walkSpeed = (mods: Iterable<ModId>) => ([...mods].includes('heroes') ? WALK * 1.7 : WALK);
export const jumpSpeed = (mods: Iterable<ModId>) => ([...mods].includes('heroes') ? JUMP_SPEED * 1.75 : JUMP_SPEED);

/** down: bajar volando; fly: quiere volar (solo cuenta en modo creativo). */
export interface PInput { mx: number; mz: number; jump: boolean; attack: boolean; yaw: number; pitch: number; down?: boolean; fly?: boolean }
export const IDLE: PInput = { mx: 0, mz: 0, jump: false, attack: false, yaw: 0, pitch: 0 };
export const isCreative = (g: { mods: Set<ModId> }) => g.mods.has('creativo');

export type Look = 'coloso' | 'halcon';
export interface Player {
  id: string; name: string; look: Look; body: Body; yaw: number; pitch: number;
  hp: number; alive: boolean; inv: Slot[]; sel: number; input: PInput;
  /** Bloque que está rompiendo y cuánto lleva (segundos). */
  mine: { x: number; y: number; z: number; t: number; need: number } | null;
  invuln: number; calm: number; regenT: number; attackCd: number;
  /** En el menú de pausa mientras los demás siguen: no le atacan ni recibe daño. */
  away: boolean;
  /** Hambre (mod de supervivencia): 20 = lleno. */
  food: number; foodT: number;
  /** Cuadrícula de crafteo (9 casillas por filas; en el inventario solo se usan las de 2 x 2). */
  grid: Slot[]; gridSize: 2 | 3;
  /** Armadura puesta: casco, peto, perneras, botas. */
  armor: Slot[];
  /** Volando (modo creativo). */
  flying: boolean;
}
/** La sombra (mod de terror) no ataca: aparece lejos, te observa y desaparece cuando la miras. */
export type MobKind = 'zombi' | 'esqueleto' | 'arana' | 'sombra' | 'cerdo' | 'vaca' | 'gallina' | 'oveja' | 'aldeano';
export const ANIMALS: MobKind[] = ['cerdo', 'vaca', 'gallina', 'oveja'];
export const isAnimal = (k: MobKind) => ANIMALS.includes(k);
/** Seres que no atacan: los animales y los aldeanos. No desaparecen de día. */
export const isPassive = (k: MobKind) => k === 'aldeano' || ANIMALS.includes(k);
/** Oficio de un aldeano (sale de su número, así el servidor no tiene que enviarlo). */
export const villagerProf = (id: number) => id % 4;
/** panic: segundos que le quedan huyendo (animales golpeados). */
export interface Mob { id: number; kind: MobKind; body: Body; yaw: number; hp: number; cd: number; flash: number; wanderT: number; wx: number; wz: number; burn: number; panic?: number;
  /** Aldeano: centro de su aldea (no se aleja mucho de ella). */
  home?: [number, number] }
/** owner: quien la disparó (las de los jugadores dan a los seres; las de los esqueletos, a los jugadores). */
export interface Arrow { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner?: string }

export type GEvent =
  | { kind: 'break'; pid: string; x: number; y: number; z: number; b: number }
  | { kind: 'place'; pid: string; x: number; y: number; z: number; b: number }
  | { kind: 'hurt'; pid: string; dmg: number } | { kind: 'death'; pid: string } | { kind: 'respawn'; pid: string }
  | { kind: 'mobHurt'; id: number } | { kind: 'mobDie'; id: number; x: number; y: number; z: number; mob: MobKind }
  | { kind: 'swing'; pid: string } | { kind: 'craft'; pid: string; item: number } | { kind: 'shoot'; x: number; y: number; z: number }
  | { kind: 'pickup'; pid: string; item: number; n: number } | { kind: 'join'; pid: string } | { kind: 'leave'; pid: string }
  | { kind: 'smelt'; x: number; y: number; z: number; item: number } | { kind: 'open'; pid: string; what: 'mesa' | 'horno' | 'cofre' }
  | { kind: 'eat'; pid: string; item: number } | { kind: 'drop'; pid: string; item: number }
  | { kind: 'trade'; pid: string; item: number; n: number } | { kind: 'fuse'; x: number; y: number; z: number } | { kind: 'door'; x: number; y: number; z: number; open: boolean } | { kind: 'boom'; x: number; y: number; z: number } | { kind: 'vanish'; x: number; y: number; z: number; near: boolean } | { kind: 'verity'; pid: string; what: string };

const MOB: Record<MobKind, { hp: number; speed: number; dmg: number; hw: number; h: number; range: number }> = {
  zombi: { hp: 20, speed: 2.6, dmg: 3, hw: 0.3, h: 1.9, range: 1.3 },
  esqueleto: { hp: 20, speed: 2.4, dmg: 3, hw: 0.3, h: 1.95, range: 15 },
  arana: { hp: 16, speed: 4.2, dmg: 2, hw: 0.55, h: 0.9, range: 1.5 },
  sombra: { hp: 999, speed: 0, dmg: 0, hw: 0.3, h: 2.3, range: 0 },
  cerdo: { hp: 10, speed: 1.8, dmg: 0, hw: 0.45, h: 0.9, range: 0 },
  vaca: { hp: 10, speed: 1.6, dmg: 0, hw: 0.45, h: 1.4, range: 0 },
  gallina: { hp: 4, speed: 1.9, dmg: 0, hw: 0.2, h: 0.7, range: 0 },
  oveja: { hp: 8, speed: 1.7, dmg: 0, hw: 0.45, h: 1.3, range: 0 },
  aldeano: { hp: 20, speed: 1.5, dmg: 0, hw: 0.3, h: 1.9, range: 0 },
};
export const MOB_SIZE = Object.fromEntries(Object.entries(MOB).map(([k, v]) => [k, { hw: v.hw, h: v.h }])) as Record<MobKind, { hw: number; h: number }>;

export interface Game {
  world: World; seed: number; time: number; players: Player[]; mobs: Mob[]; arrows: Arrow[];
  /** Cambios pendientes de enviar en la próxima instantánea. */
  changes: [number, number][];
  events: GEvent[]; nextId: number; rand: () => number; spawnT: number;
  mods: Set<ModId>;
  /** Hornos y cofres colocados (por índice del bloque): lo que tienen dentro. */
  boxes: Map<number, Box>;
  /** Objetos tirados en el suelo. */
  drops: Drop[];
  /** TNT encendida (por índice del bloque): segundos que le quedan y quién la encendió. */
  fuses: Map<number, { t: number; owner: string | null }>;
}
export const TNT_FUSE = 3, TNT_RADIUS = 3.3;
/** Objeto en el suelo: lo recoge quien pase por encima (quien lo tiró, pasado un momento). Desaparece a los 5 minutos. */
export interface Drop { id: number; item: number; n: number; body: Body; age: number; owner: string | null }
export const DROP_LIFE = 300, DROP_PICK_DELAY = 1.5;
/** Contenido de un horno (entrada, combustible, resultado) o un cofre (27 casillas). */
export interface Box { kind: 'horno' | 'cofre'; slots: Slot[]; burn: number; burnMax: number; prog: number }
export const CHEST_SLOTS = 27;
export const FURNACE = { IN: 0, FUEL: 1, OUT: 2 } as const;
const newBox = (b: number): Box => ({ kind: b === B.Cofre ? 'cofre' : 'horno', slots: Array.from({ length: b === B.Cofre ? CHEST_SLOTS : 3 }, () => null), burn: 0, burnMax: 0, prog: 0 });

export function newGame(seed: number, rand: () => number = Math.random, mods: ModId[] = []): Game {
  return { world: generate(seed), seed, time: DAY_SECONDS * 0.05, players: [], mobs: [], arrows: [], changes: [], events: [], nextId: 1, rand, spawnT: 3, mods: new Set(mods.filter(isMod)), boxes: new Map(), drops: [], fuses: new Map() };
}

/** De 0 a 1 a lo largo del día: 0 amanece, 0,25 mediodía, 0,5 anochece, 0,75 medianoche. */
export const dayPhase = (g: { time: number }) => (g.time / DAY_SECONDS) % 1;
export const isNight = (g: { time: number }) => { const p = dayPhase(g); return p > 0.52 && p < 0.98; };
/** Luz del sol de 0 (noche) a 1 (día), con amanecer y atardecer suaves. */
export const sunLight = (g: { time: number }) => Math.max(0, Math.min(1, Math.sin(dayPhase(g) * Math.PI * 2) * 3 + 0.5));

/** Punto de aparición de cada jugador: alrededor del centro, separados para no salir uno dentro del otro. */
function spawnFor(g: Game, k: number): [number, number, number] {
  const [cx, , cz] = spawnPoint(g.world);
  const a = k * 2.4, r = k ? 2.5 : 0;
  const x = Math.floor(cx + Math.cos(a) * r), z = Math.floor(cz + Math.sin(a) * r);
  return [x + 0.5, g.world.top(x, z) + 1.01, z + 0.5];
}

export function addPlayer(g: Game, id: string, name: string, look: Look = 'coloso'): Player {
  const [x, y, z] = spawnFor(g, g.players.length);
  const p: Player = {
    id, name, look, body: { x, y, z, vx: 0, vy: 0, vz: 0, onGround: false, fallFrom: y }, yaw: Math.PI, pitch: 0,
    hp: MAX_HP, alive: true, inv: newInventory(), sel: 0, input: { ...IDLE, yaw: Math.PI }, mine: null,
    invuln: 3, calm: 0, regenT: 0, attackCd: 0, away: false, food: MAX_FOOD, foodT: 0,
    grid: Array.from({ length: 9 }, () => null), gridSize: 2, armor: [null, null, null, null], flying: false,
  };
  g.players.push(p);
  g.events.push({ kind: 'join', pid: id });
  return p;
}
export function removePlayer(g: Game, id: string) {
  g.players = g.players.filter((p) => p.id !== id);
  g.events.push({ kind: 'leave', pid: id });
}
export const getPlayer = (g: Game, id: string) => g.players.find((p) => p.id === id);
export const held = (p: Player): number | null => p.inv[p.sel]?.id ?? null;

/** Dirección de la mirada (sin, cos como en el resto del proyecto: yaw 0 mira hacia +z). */
export function lookDir(yaw: number, pitch: number): [number, number, number] {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
}

function setBlock(g: Game, x: number, y: number, z: number, b: number) {
  g.world.set(x, y, z, b); // el mundo guarda el cambio (para quien entre después)
  const i = key(x, y, z);
  g.changes.push([i, b]);
}

/** Estaciones de crafteo que hay cerca del jugador (mesa, horno). */
export function stationsNear(g: Game, p: Player): Set<Station> {
  const s = new Set<Station>(['mano']);
  const r = Math.ceil(STATION_RANGE);
  const bx = Math.floor(p.body.x), by = Math.floor(p.body.y + 1), bz = Math.floor(p.body.z);
  for (let x = bx - r; x <= bx + r; x++) for (let y = by - r; y <= by + r; y++) for (let z = bz - r; z <= bz + r; z++) {
    const b = g.world.get(x, y, z);
    if ((b === B.Mesa || b === B.Horno) && Math.hypot(x + 0.5 - p.body.x, y + 0.5 - (p.body.y + 1), z + 0.5 - p.body.z) <= STATION_RANGE)
      s.add(b === B.Mesa ? 'mesa' : 'horno');
  }
  return s;
}

/** Fabrica una receta para un jugador (validado: materiales y estación cerca). */
export function craft(g: Game, pid: string, recipe: string): boolean {
  const p = getPlayer(g, pid), r = recipeById.get(recipe);
  if (!p || !p.alive || !r) return false;
  if (!craftInv(p.inv, r, stationsNear(g, p))) return false;
  g.events.push({ kind: 'craft', pid, item: r.out });
  return true;
}
export { cannotCraft };

export function selectSlot(g: Game, pid: string, slot: number) {
  const p = getPlayer(g, pid);
  if (p && Number.isInteger(slot) && slot >= 0 && slot < HOTBAR) { p.sel = slot; p.mine = null; }
}
export function moveSlot(g: Game, pid: string, a: number, b: number) {
  const p = getPlayer(g, pid);
  if (p) swapSlots(p.inv, a, b);
}

// ---------- Cuadrícula de crafteo (2 x 2 en el inventario, 3 x 3 en la mesa) ----------

const activeCells = (p: Player): readonly number[] => GRID_CELLS[p.gridSize];
const validIndex = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n;
/** Qué sale con lo que hay ahora en la cuadrícula del jugador (o null). */
export function gridResult(p: Player): Recipe | null {
  const cells = activeCells(p);
  return matchGrid(p.grid.map((s, i) => (s && cells.includes(i) ? s.id : null)));
}
/** Devuelve al inventario lo que hay en una casilla de la cuadrícula. */
function returnCell(p: Player, i: number) {
  const s = p.grid[i];
  if (!s) return;
  const left = addItem(p.inv, s.id, s.n);
  p.grid[i] = left ? { id: s.id, n: left } : null;
}
/** Usar la cuadrícula grande (3 x 3, si hay una mesa cerca) o la del inventario (2 x 2). */
export function setGridSize(g: Game, pid: string, size: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || (size !== 2 && size !== 3)) return false;
  if (size === 3 && !stationsNear(g, p).has('mesa')) return false;
  p.gridSize = size;
  for (let i = 0; i < 9; i++) if (!activeCells(p).includes(i)) returnCell(p, i);
  return true;
}
/** Poner en la casilla `cell` de la cuadrícula uno (o todos) de los objetos de la casilla `from` del inventario. */
export function gridPut(g: Game, pid: string, from: number, cell: number, all = false): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive || !validIndex(from, p.inv.length) || !activeCells(p).includes(cell)) return false;
  const s = p.inv[from], t = p.grid[cell];
  if (!s || (t && t.id !== s.id)) return false;
  const max = ITEMS.get(s.id)?.stack ?? 64, k = Math.min(all ? s.n : 1, max - (t?.n ?? 0));
  if (k <= 0) return false;
  p.grid[cell] = { id: s.id, n: (t?.n ?? 0) + k };
  s.n -= k; if (!s.n) p.inv[from] = null;
  return true;
}
/** Sacar al inventario lo que hay en una casilla de la cuadrícula (o en todas, con cell = -1). */
export function gridTake(g: Game, pid: string, cell: number): boolean {
  const p = getPlayer(g, pid);
  if (!p) return false;
  if (cell === -1) { for (let i = 0; i < 9; i++) returnCell(p, i); return true; }
  if (!validIndex(cell, 9)) return false;
  returnCell(p, cell);
  return true;
}
/** Colocar una receta del libro: vacía la cuadrícula y pone un material en cada casilla de la receta. */
export function gridFill(g: Game, pid: string, recipe: string): string | null {
  const p = getPlayer(g, pid), r = recipeById.get(recipe);
  if (!p || !p.alive || !r) return 'No se puede';
  if (r.station === 'mesa' && p.gridSize !== 3) return 'Necesitas la mesa de crafteo';
  gridTake(g, pid, -1);
  const layout = recipeLayout(r);
  const need = new Map<number, number>();
  layout.forEach((id) => { if (id !== null) need.set(id, (need.get(id) ?? 0) + 1); });
  for (const [id, n] of need) if (count(p.inv, id) < n) return 'Te faltan materiales';
  layout.forEach((id, i) => { if (id !== null) { removeItem(p.inv, id, 1); p.grid[i] = { id, n: 1 }; } });
  return null;
}
/** Fabricar con lo que hay en la cuadrícula (una vez, o tantas como se pueda con all). Gasta uno de cada casilla. */
export function gridCraft(g: Game, pid: string, all = false): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive) return false;
  let made = 0, r = gridResult(p);
  // Con "fabricar todo", al gastarse una casilla se vuelve a llenar desde el inventario con lo mismo
  const pattern = p.grid.map((s) => s?.id ?? null);
  const refill = () => { for (const i of activeCells(p)) { const id = pattern[i]; if (id !== null && !p.grid[i] && removeItem(p.inv, id, 1)) p.grid[i] = { id, n: 1 }; } };
  while (r && made < 64) {
    const copy = p.inv.map((s) => (s ? { ...s } : null));
    if (addItem(copy, r.out, r.n) > 0) break; // no cabe
    p.inv.splice(0, p.inv.length, ...copy);
    for (const i of activeCells(p)) { const s = p.grid[i]; if (s) { s.n--; if (!s.n) p.grid[i] = null; } }
    g.events.push({ kind: 'craft', pid, item: r.out });
    made++;
    if (!all) break;
    refill();
    if (gridResult(p)?.id !== r.id) break;
  }
  return made > 0;
}

// ---------- Soltar objetos ----------

/** Soltar delante uno (o todo el montón) de lo que hay en la casilla `slot` (por defecto, lo que se lleva en la mano). */
export function dropItem(g: Game, pid: string, all = false, slot?: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive) return false;
  const i = slot ?? p.sel;
  if (!validIndex(i, p.inv.length)) return false;
  const s = p.inv[i];
  if (!s) return false;
  const n = all ? s.n : 1;
  s.n -= n; if (!s.n) p.inv[i] = null;
  const d = lookDir(p.yaw, Math.max(-0.6, Math.min(0.6, p.pitch)));
  g.drops.push({ id: g.nextId++, item: s.id, n, owner: p.id, age: 0,
    body: { x: p.body.x + d[0] * 0.4, y: p.body.y + 1.3, z: p.body.z + d[2] * 0.4, vx: d[0] * 5, vy: 2.5 + d[1] * 4, vz: d[2] * 5, onGround: false, fallFrom: p.body.y } });
  g.events.push({ kind: 'drop', pid, item: s.id });
  return true;
}
function stepDrops(g: Game, dt: number) {
  for (const d of g.drops) {
    d.age += dt;
    moveBody(g.world, d.body, d.body.onGround ? 0 : d.body.vx, d.body.onGround ? 0 : d.body.vz, false, dt, 0.12, 0.25);
    for (const p of g.players) {
      if (!p.alive || p.away || d.n <= 0) continue;
      if (p.id === d.owner && d.age < DROP_PICK_DELAY) continue;
      if (Math.hypot(p.body.x - d.body.x, p.body.z - d.body.z) > 1.3 || d.body.y < p.body.y - 0.6 || d.body.y > p.body.y + 2) continue;
      const left = addItem(p.inv, d.item, d.n);
      if (left < d.n) g.events.push({ kind: 'pickup', pid: p.id, item: d.item, n: d.n - left });
      d.n = left;
    }
  }
  g.drops = g.drops.filter((d) => d.n > 0 && d.age < DROP_LIFE && d.body.y > -10);
}

// ---------- Armadura ----------

/** Ponerse la armadura de la casilla `from` del inventario (si ya llevaba una de esa parte, se cambian). */
export function armorEquip(g: Game, pid: string, from: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive || !validIndex(from, p.inv.length)) return false;
  const s = p.inv[from], a = s ? ITEMS.get(s.id)?.armor : undefined;
  if (!s || !a) return false;
  const old = p.armor[a.piece];
  p.armor[a.piece] = { id: s.id, n: 1 };
  p.inv[from] = old;
  return true;
}
/** Quitarse una pieza de armadura (0 casco ... 3 botas) y guardarla en el inventario. */
export function armorTake(g: Game, pid: string, piece: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || !validIndex(piece, 4) || !p.armor[piece]) return false;
  if (addItem(p.inv, p.armor[piece]!.id, 1) > 0) return false;
  p.armor[piece] = null;
  return true;
}

// ---------- Modo creativo ----------

/** Coger un montón de cualquier objeto (solo en modo creativo). */
/**
 * Coger un objeto en el modo creativo: va a la barra rápida, listo para usar (si ya está ahí, se elige esa casilla;
 * si no, la primera vacía; y si no hay, sustituye a la que llevas en la mano). En creativo nada se gasta: es ilimitado.
 */
export function creativeGive(g: Game, pid: string, id: number): boolean {
  const p = getPlayer(g, pid), def = ITEMS.get(id);
  if (!p || !isCreative(g) || !def) return false;
  let i = p.inv.slice(0, HOTBAR).findIndex((s) => s?.id === id);
  if (i < 0) i = p.inv.slice(0, HOTBAR).findIndex((s) => !s);
  if (i < 0) i = p.sel;
  p.inv[i] = { id, n: def.stack };
  p.sel = i; p.mine = null;
  return true;
}
/** Tirar lo que hay en una casilla del inventario (solo en modo creativo). */
export function creativeTrash(g: Game, pid: string, slot: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || !isCreative(g) || !validIndex(slot, p.inv.length)) return false;
  p.inv[slot] = null;
  return true;
}

/** Primer monstruo que corta el rayo de la mirada antes de `max`. */
function rayMob(g: Game, ox: number, oy: number, oz: number, d: [number, number, number], max: number): { mob: Mob; dist: number } | null {
  let best: { mob: Mob; dist: number } | null = null;
  for (const m of g.mobs) {
    const s = MOB_SIZE[m.kind];
    const min = [m.body.x - s.hw, m.body.y, m.body.z - s.hw], mx = [m.body.x + s.hw, m.body.y + s.h, m.body.z + s.hw];
    let t0 = 0, t1 = max;
    const o = [ox, oy, oz];
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (o[k] < min[k] || o[k] > mx[k]) ok = false; continue; }
      let a = (min[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k];
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) ok = false;
    }
    if (ok && (!best || t0 < best.dist)) best = { mob: m, dist: t0 };
  }
  return best;
}

/** Coloca el bloque que lleva en la mano donde mira (validado: alcance, hueco libre, que no quede dentro de nadie). */
export function place(g: Game, pid: string): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive) return false;
  const item = held(p), def = item !== null ? ITEMS.get(item) : undefined;
  if (toggleDoorAhead(g, p)) return true; // una puerta delante se abre o se cierra
  if (item === I.Puerta) return placeDoor(g, p);
  if (item !== null && FOOD[item]) return eat(g, p, item);
  if (def?.armor) return armorEquip(g, pid, p.sel);
  if (def?.egg) return useEgg(g, p, item!, def.egg);
  if (item === I.Mechero) return useLighter(g, p);
  if (!def?.block) return false;
  const d = lookDir(p.input.yaw, Math.max(-1.55, Math.min(1.55, p.input.pitch))); // la mirada más reciente
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit || hit.py < 0 || hit.py >= H || g.world.get(hit.px, hit.py, hit.pz) !== B.Aire) return false;
  if (USABLE.has(g.world.get(hit.x, hit.y, hit.z))) return false; // se usa, no se construye encima
  const b = def.block;
  if (BLOCKS[b].cross) {
    const below = g.world.get(hit.px, hit.py - 1, hit.pz);
    if (!canStand(g, b, below, g.world.get(hit.x, hit.y, hit.z))) return false;
  }
  if (BLOCKS[b].solid) {
    g.world.set(hit.px, hit.py, hit.pz, b, false); // comprobar que no atrapa a nadie
    const trapped = g.players.some((q) => q.alive && bodyBlocked(g.world, q.body.x, q.body.y, q.body.z, 0.3, 1.8))
      || g.mobs.some((m) => bodyBlocked(g.world, m.body.x, m.body.y, m.body.z, MOB_SIZE[m.kind].hw, MOB_SIZE[m.kind].h));
    g.world.set(hit.px, hit.py, hit.pz, B.Aire, false);
    if (trapped) return false;
  }
  if (!isCreative(g)) removeItem(p.inv, b, 1); // en creativo nada se gasta
  setBlock(g, hit.px, hit.py, hit.pz, b);
  if (b === B.Horno || b === B.Cofre) g.boxes.set(key(hit.px, hit.py, hit.pz), newBox(b));
  g.events.push({ kind: 'place', pid, x: hit.px, y: hit.py, z: hit.pz, b });
  return true;
}

/** Abre o cierra la puerta a la que se apunta (las dos mitades). */
function toggleDoorAhead(g: Game, p: Player): boolean {
  const d = lookDir(p.input.yaw, Math.max(-1.55, Math.min(1.55, p.input.pitch)));
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit) return false;
  const b = g.world.get(hit.x, hit.y, hit.z);
  if (!isDoor(b)) return false;
  const info = doorInfo(b), y0 = info.upper ? hit.y - 1 : hit.y, open = !info.open;
  // Al cerrar, que no atrape a nadie dentro
  if (!open && g.players.some((q) => q.alive && Math.floor(q.body.x) === hit.x && Math.floor(q.body.z) === hit.z && Math.abs(q.body.y - y0) < 2)) return false;
  for (const [y, up] of [[y0, false], [y0 + 1, true]] as const) if (isDoor(g.world.get(hit.x, y, hit.z))) setBlock(g, hit.x, y, hit.z, doorId(up, open, info.side));
  g.events.push({ kind: 'door', x: hit.x, y: y0, z: hit.z, open });
  return true;
}
/** Pone una puerta de dos bloques de alto, de cara a quien la pone. */
function placeDoor(g: Game, p: Player): boolean {
  const d = lookDir(p.input.yaw, Math.max(-1.55, Math.min(1.55, p.input.pitch)));
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit || hit.py < 1 || hit.py + 1 >= H) return false;
  const { px: x, py: y, pz: z } = hit;
  if (g.world.get(x, y, z) !== B.Aire || g.world.get(x, y + 1, z) !== B.Aire || !isSolid(g.world.get(x, y - 1, z))) return false;
  // Si se mira más a lo largo del eje z, la puerta queda atravesada (de lado a lado en x)
  const side = Math.abs(d[0]) > Math.abs(d[2]);
  g.world.set(x, y, z, doorId(false, false, side), false); g.world.set(x, y + 1, z, doorId(true, false, side), false);
  const trapped = g.players.some((q) => q.alive && bodyBlocked(g.world, q.body.x, q.body.y, q.body.z, 0.3, 1.8));
  g.world.set(x, y, z, B.Aire, false); g.world.set(x, y + 1, z, B.Aire, false);
  if (trapped) return false;
  setBlock(g, x, y, z, doorId(false, false, side)); setBlock(g, x, y + 1, z, doorId(true, false, side));
  if (!isCreative(g)) removeItem(p.inv, I.Puerta, 1);
  g.events.push({ kind: 'place', pid: p.id, x, y, z, b: doorId(false, false, side) });
  return true;
}
/** Dónde se puede poner cada planta o adorno que no es un cubo (según lo que tiene debajo o al lado). */
function canStand(_g: Game, b: number, below: number, side: number): boolean {
  switch (b) {
    case B.Antorcha: return isSolid(below) || isSolid(side); // algo sólido al lado o debajo
    case B.SetaRoja: case B.SetaMarron: return isSolid(below); // en cualquier suelo
    case B.Cana: return below === B.Cana || below === B.Arena || below === B.Hierba || below === B.Tierra; // se apila
    case B.Telarana: return true; // se queda colgada en cualquier sitio
    default: return below === B.Hierba || below === B.Tierra; // flores y hierba
  }
}
/** Mechero: enciende la TNT a la que se apunta. */
function useLighter(g: Game, p: Player): boolean {
  const d = lookDir(p.input.yaw, Math.max(-1.55, Math.min(1.55, p.input.pitch)));
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit || g.world.get(hit.x, hit.y, hit.z) !== B.TNT) return false;
  ignite(g, hit.x, hit.y, hit.z, TNT_FUSE, p.id);
  return true;
}
function ignite(g: Game, x: number, y: number, z: number, t: number, owner: string | null) {
  setBlock(g, x, y, z, B.TNTEncendida);
  g.fuses.set(key(x, y, z), { t, owner });
  g.events.push({ kind: 'fuse', x, y, z });
}
/** Cuenta atrás de la TNT encendida; al llegar a cero, explota. */
function stepFuses(g: Game, dt: number) {
  for (const [k, f] of [...g.fuses]) {
    const [x, y, z] = unkey(k);
    if (g.world.get(x, y, z) !== B.TNTEncendida) { g.fuses.delete(k); continue; } // la han quitado
    f.t -= dt;
    if (f.t <= 0) { g.fuses.delete(k); explode(g, x, y, z, f.owner); }
  }
}
/** Explosión: rompe los bloques de alrededor (menos la roca base y la obsidiana), enciende otra TNT cercana y daña a quien esté cerca. */
export function explode(g: Game, x: number, y: number, z: number, owner: string | null) {
  setBlock(g, x, y, z, B.Aire);
  const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5, R = Math.ceil(TNT_RADIUS);
  for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
    // Borde irregular, para que el hoyo no sea una esfera perfecta
    if (Math.hypot(dx, dy, dz) > TNT_RADIUS - g.rand() * 0.8) continue;
    const bx = x + dx, by = y + dy, bz = z + dz;
    if (by <= 0 || by >= H) continue;
    const b = g.world.get(bx, by, bz);
    if (b === B.Aire || b === B.RocaBase || b === B.Obsidiana || b === B.Barrera || b === B.TNTEncendida) continue;
    if (b === B.TNT) { ignite(g, bx, by, bz, 0.4 + g.rand() * 0.6, owner); continue; } // reacción en cadena
    const bi = key(bx, by, bz), box = g.boxes.get(bi);
    if (box) { for (const s of box.slots) if (s) dropAt(g, s.id, s.n, bx + 0.5, by + 0.5, bz + 0.5); g.boxes.delete(bi); }
    setBlock(g, bx, by, bz, B.Aire);
  }
  const reach = TNT_RADIUS * 2;
  for (const p of g.players) {
    const d = Math.hypot(p.body.x - cx, p.body.y + 0.9 - cy, p.body.z - cz);
    if (d >= reach) continue;
    const k = 1 - d / reach, dl = Math.hypot(p.body.x - cx, p.body.z - cz) || 1;
    hurt(g, p, Math.round(14 * k), ((p.body.x - cx) / dl) * 10 * k, ((p.body.z - cz) / dl) * 10 * k);
  }
  for (const m of g.mobs) {
    if (m.hp <= 0 || m.kind === 'sombra') continue;
    const d = Math.hypot(m.body.x - cx, m.body.y + 0.5 - cy, m.body.z - cz);
    if (d < reach) hitMob(g, m, Math.round(16 * (1 - d / reach)), cx, cz, owner);
  }
  g.events.push({ kind: 'boom', x: cx, y: cy, z: cz });
}
function dropAt(g: Game, item: number, n: number, x: number, y: number, z: number) {
  g.drops.push({ id: g.nextId++, item, n, owner: null, age: DROP_PICK_DELAY, body: { x, y, z, vx: (g.rand() - 0.5) * 3, vy: 4, vz: (g.rand() - 0.5) * 3, onGround: false, fallFrom: y } });
}

/** Huevo de generación: aparece el ser en el hueco al que se apunta. */
function useEgg(g: Game, p: Player, item: number, kind: MobKind): boolean {
  const d = lookDir(p.input.yaw, Math.max(-1.55, Math.min(1.55, p.input.pitch)));
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit || hit.py < 0 || hit.py >= H || isSolid(g.world.get(hit.px, hit.py, hit.pz))) return false;
  spawnMob(g, kind, hit.px + 0.5, hit.py, hit.pz + 0.5);
  if (!isCreative(g)) removeItem(p.inv, item, 1);
  return true;
}
function spawnMob(g: Game, kind: MobKind, x: number, y: number, z: number): Mob {
  const m: Mob = { id: g.nextId++, kind, body: { x, y, z, vx: 0, vy: 0, vz: 0, onGround: false, fallFrom: y }, yaw: g.rand() * Math.PI * 2, hp: MOB[kind].hp, cd: 1, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 };
  g.mobs.push(m);
  return m;
}

/** Comer lo que se lleva en la mano: quita hambre (o, sin el mod de supervivencia, cura un poco). */
function eat(g: Game, p: Player, item: number): boolean {
  const v = FOOD[item]!;
  if (g.mods.has('supervivencia')) { if (p.food >= MAX_FOOD) return false; p.food = Math.min(MAX_FOOD, p.food + v); }
  else { if (p.hp >= MAX_HP) return false; p.hp = Math.min(MAX_HP, p.hp + Math.ceil(v / 2)); }
  if (item === I.ManzanaDorada) p.hp = Math.min(MAX_HP, p.hp + 8); // la manzana dorada además cura cuatro corazones
  if (!isCreative(g)) {
    removeItem(p.inv, item, 1);
    if (item === I.SopaSetas) addItem(p.inv, I.Cuenco, 1); // queda el cuenco vacío
  }
  g.events.push({ kind: 'eat', pid: p.id, item });
  return true;
}

function hurt(g: Game, p: Player, dmg: number, kx = 0, kz = 0) {
  if (!p.alive || p.away || p.invuln > 0 || dmg <= 0 || isCreative(g)) return;
  dmg = Math.max(1, Math.round(armorReduce(dmg, p.armor))); // la armadura quita parte del daño
  p.hp = Math.max(0, p.hp - dmg);
  p.invuln = 0.5; p.calm = 0;
  p.body.vx += kx; p.body.vz += kz;
  if (kx || kz) p.body.vy = Math.max(p.body.vy, 4);
  g.events.push({ kind: 'hurt', pid: p.id, dmg });
  if (p.hp <= 0) {
    p.alive = false; p.mine = null;
    if (g.mods.has('supervivencia')) { p.inv.fill(null); p.grid.fill(null); p.armor.fill(null); } // supervivencia extrema: al morir se pierde todo
    g.events.push({ kind: 'death', pid: p.id });
  }
}
export function respawn(g: Game, pid: string) {
  const p = getPlayer(g, pid);
  if (!p || p.alive) return;
  const [x, y, z] = spawnPoint(g.world);
  Object.assign(p.body, { x, y, z, vx: 0, vy: 0, vz: 0, onGround: false, fallFrom: y });
  Object.assign(p, { hp: MAX_HP, alive: true, invuln: 3, mine: null, calm: 0, food: MAX_FOOD, foodT: 0 });
  g.events.push({ kind: 'respawn', pid });
}

/** Mueve a un jugador según su entrada. Lo usan la simulación y la predicción del cliente. */
export function movePlayer(g: Game, p: Player, inp: PInput, dt: number): number {
  const m = Math.hypot(inp.mx, inp.mz), k = m > 1 ? 1 / m : 1;
  p.flying = isCreative(g) && !!inp.fly;
  // La telaraña frena mucho a quien está dentro
  const web = [0.2, 1.2].some((dy) => g.world.get(Math.floor(p.body.x), Math.floor(p.body.y + dy), Math.floor(p.body.z)) === B.Telarana);
  const v = walkSpeed(g.mods) * (p.flying ? 2 : 1) * (web ? 0.2 : 1);
  // Volando (creativo): sin gravedad; saltar sube y "bajar" baja
  // Dentro de la telaraña no se salta y se baja muy despacio (sin daño al caer)
  const fly = p.flying ? (inp.jump ? 7 : inp.down ? -7 : 0) : web ? -1.2 : null;
  return moveBody(g.world, p.body, inp.mx * k * v, inp.mz * k * v, inp.jump && !web, dt, 0.3, 1.8, jumpSpeed(g.mods), fly);
}

function hitMob(g: Game, m: Mob, dmg: number, fromX: number, fromZ: number, owner: string | null) {
  m.hp -= dmg; m.flash = 0.25;
  const dx = m.body.x - fromX, dz = m.body.z - fromZ, d = Math.hypot(dx, dz) || 1;
  if (isPassive(m.kind)) { m.panic = 5; m.yaw = Math.atan2(dx, dz); } // huye del que le pega
  m.body.vx += (dx / d) * 6; m.body.vz += (dz / d) * 6; m.body.vy = Math.max(m.body.vy, 5);
  g.events.push({ kind: 'mobHurt', id: m.id });
  if (m.hp <= 0) {
    g.events.push({ kind: 'mobDie', id: m.id, x: m.body.x, y: m.body.y, z: m.body.z, mob: m.kind });
    const p = owner ? getPlayer(g, owner) : undefined;
    // Botín: carne y lo demás de los animales; huesos, palos y flechas de los esqueletos; cuerda de las arañas
    if (p) for (const [item, n] of lootOf(g, m.kind)) if (n > 0) { addItem(p.inv, item, n); g.events.push({ kind: 'pickup', pid: p.id, item, n }); }
  }
}
/** Lo que suelta cada ser al morir (objeto, cantidad). */
function lootOf(g: Game, kind: MobKind): [number, number][] {
  const r = (a: number, b: number) => a + Math.floor(g.rand() * (b - a + 1));
  switch (kind) {
    case 'cerdo': return [[I.CerdoCrudo, r(1, 3)]];
    case 'vaca': return [[I.FileteCrudo, r(1, 3)], [I.Cuero, r(0, 2)]];
    case 'gallina': return [[I.PolloCrudo, 1], [I.Pluma, r(0, 2)]];
    case 'oveja': return [[I.CorderoCrudo, r(1, 2)], [B.Lana, 1]];
    case 'esqueleto': return [[I.Hueso, r(0, 2)], [g.rand() < 0.5 ? I.Flecha : I.Palo, r(0, 2)], [I.Polvora, r(0, 1)]];
    case 'arana': return [[I.Cuerda, r(0, 2)], [I.Polvora, g.rand() < 0.3 ? 1 : 0]];
    case 'zombi': return g.rand() < 0.6 ? [[I.CarnePodrida, r(1, 2)]] : g.rand() < 0.4 ? [[I.Carbon, 1]] : [];
    default: return [];
  }
}

function stepPlayer(g: Game, p: Player, dt: number) {
  p.invuln -= dt; p.attackCd -= dt; p.calm += dt;
  if (!p.alive) return;
  const inp = p.away ? { ...IDLE, yaw: p.yaw, pitch: p.pitch } : p.input;
  p.yaw = inp.yaw; p.pitch = Math.max(-1.55, Math.min(1.55, inp.pitch));
  const fall = movePlayer(g, p, inp, dt);
  const heroes = g.mods.has('heroes'), survival = g.mods.has('supervivencia') && !isCreative(g); // en creativo no hay hambre
  if (fall > 3.5 && !heroes) hurt(g, p, Math.floor(fall - 3));
  // Hambre (supervivencia extrema): baja poco a poco; con hambre no te curas y sin comida pierdes vida
  if (survival) {
    p.foodT += dt * (Math.hypot(p.body.vx, p.body.vz) > 1 ? 1.6 : 1);
    if (p.foodT >= 25) { p.foodT = 0; if (p.food > 0) p.food--; else if (p.hp > 2) { p.invuln = 0; hurt(g, p, 1); } }
  }
  // Regeneración: medio corazón cada 3 s si llevas 5 s sin recibir daño (con superhéroes, más rápido)
  const canRegen = !survival || p.food >= 16;
  if (p.hp < MAX_HP && p.calm > 5 && canRegen) {
    p.regenT += dt;
    if (p.regenT >= (heroes ? 1 : 3)) { p.regenT = 0; p.hp++; if (survival) p.food = Math.max(0, p.food - 1); }
  } else p.regenT = 0;
  // Romper bloques (manteniendo pulsado) o golpear monstruos
  if (!inp.attack) { p.mine = null; return; }
  const d = lookDir(p.yaw, p.pitch);
  const ex = p.body.x, ey = p.body.y + EYE, ez = p.body.z;
  // Con el arco en la mano se dispara (gasta una flecha; en creativo, no)
  if (held(p) === I.Arco) {
    p.mine = null;
    if (p.attackCd <= 0 && (isCreative(g) || count(p.inv, I.Flecha) > 0)) {
      p.attackCd = 0.8;
      if (!isCreative(g)) removeItem(p.inv, I.Flecha, 1);
      g.arrows.push({ id: g.nextId++, x: ex + d[0] * 0.6, y: ey + d[1] * 0.6 - 0.1, z: ez + d[2] * 0.6, vx: d[0] * 32, vy: d[1] * 32 + 1, vz: d[2] * 32, life: 3, owner: p.id });
      g.events.push({ kind: 'shoot', x: ex, y: ey, z: ez });
    }
    return;
  }
  const hit = raycast(g.world, ex, ey, ez, d[0], d[1], d[2], REACH);
  const mob = rayMob(g, ex, ey, ez, d, Math.min(3.5, hit ? hit.dist : 3.5));
  if (mob) {
    p.mine = null;
    if (p.attackCd <= 0) {
      p.attackCd = 0.55; g.events.push({ kind: 'swing', pid: p.id });
      if (mob.mob.kind === 'sombra') vanish(g, mob.mob, true);
      else hitMob(g, mob.mob, attackDamage(held(p)) * (heroes ? 2 : 1), ex, ez, p.id);
    }
    return;
  }
  if (!hit) { p.mine = null; return; }
  const b = g.world.get(hit.x, hit.y, hit.z);
  if (!p.mine || p.mine.x !== hit.x || p.mine.y !== hit.y || p.mine.z !== hit.z) {
    const t = breakTime(b, held(p));
    // En creativo, casi al instante (también la barrera, que fuera del creativo no se rompe)
    p.mine = { x: hit.x, y: hit.y, z: hit.z, t: 0, need: isCreative(g) && (Number.isFinite(t) || b === B.Barrera) ? 0.15 : t };
  }
  p.mine.t += dt * (heroes ? 3 : 1);
  if (p.mine.t >= p.mine.need) {
    let drop = isCreative(g) ? null : dropOf(b, held(p));
    if (drop === B.Grava && g.rand() < 0.15) drop = I.Pedernal; // la grava a veces suelta pedernal
    if (b === B.Cofre) boxAt(g, hit.x, hit.y, hit.z); // un cofre de una estructura suelta su botín
    setBlock(g, hit.x, hit.y, hit.z, B.Aire);
    // Una puerta se quita entera (la otra mitad no suelta nada más)
    if (isDoor(b)) { const oy = doorInfo(b).upper ? hit.y - 1 : hit.y + 1; if (isDoor(g.world.get(hit.x, oy, hit.z))) setBlock(g, hit.x, oy, hit.z, B.Aire); }
    const bi = key(hit.x, hit.y, hit.z), box = g.boxes.get(bi);
    if (box) { for (const s of box.slots) if (s) addItem(p.inv, s.id, s.n); g.boxes.delete(bi); }
    // Una antorcha o una flor sin apoyo cae con el bloque
    const above = g.world.get(hit.x, hit.y + 1, hit.z);
    if (BLOCKS[above]?.cross) { setBlock(g, hit.x, hit.y + 1, hit.z, B.Aire); if (!isCreative(g)) addItem(p.inv, above, 1); }
    const dn = drop === I.Lapislazuli ? 3 + Math.floor(g.rand() * 4) : 1; // el lapislázuli sale a puñados
    if (drop !== null) { addItem(p.inv, drop, dn); g.events.push({ kind: 'pickup', pid: p.id, item: drop, n: dn }); }
    if (b === B.Hojas && !isCreative(g) && g.rand() < 0.08) { addItem(p.inv, I.Manzana, 1); g.events.push({ kind: 'pickup', pid: p.id, item: I.Manzana, n: 1 }); }
    g.events.push({ kind: 'break', pid: p.id, x: hit.x, y: hit.y, z: hit.z, b });
    p.mine = null;
  }
}

/** ¿Está este punto a oscuras? (bajo techo y lejos de antorchas, o de noche al aire libre). */
function dark(g: Game, x: number, y: number, z: number): boolean {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  for (let dx = -5; dx <= 5; dx++) for (let dy = -3; dy <= 3; dy++) for (let dz = -5; dz <= 5; dz++)
    if (lightOf(g.world.get(xi + dx, yi + dy, zi + dz))) return false;
  const covered = g.world.top(xi, zi) > yi;
  return covered || isNight(g);
}

function trySpawn(g: Game) {
  if (!isNight(g)) return; // de día no aparece ningún monstruo, en ningún sitio (tampoco en cuevas)
  const targets = g.players.filter((p) => p.alive && !p.away);
  const terror = g.mods.has('terror');
  if (!targets.length) return;
  // Terror: de noche, a veces aparece la sombra lejos de alguien, en la superficie
  if (terror && isNight(g) && !g.mobs.some((m) => m.kind === 'sombra') && g.rand() < 0.35) {
    const p = targets[Math.floor(g.rand() * targets.length)];
    const a = g.rand() * Math.PI * 2, r = 22 + g.rand() * 10;
    const x = Math.floor(p.body.x + Math.cos(a) * r), z = Math.floor(p.body.z + Math.sin(a) * r);
    {
      const y = g.world.top(x, z) + 1;
      g.mobs.push({ id: g.nextId++, kind: 'sombra', body: { x: x + 0.5, y, z: z + 0.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: y }, yaw: 0, hp: 999, cd: 30, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
      return;
    }
  }
  if (g.mobs.length >= (4 + targets.length * 4) * (terror ? 2 : 1)) return;
  const p = targets[Math.floor(g.rand() * targets.length)];
  for (let t = 0; t < 10; t++) {
    const a = g.rand() * Math.PI * 2, r = 14 + g.rand() * 14;
    const x = Math.floor(p.body.x + Math.cos(a) * r), z = Math.floor(p.body.z + Math.sin(a) * r);
    // Buscar un hueco de dos bloques con suelo, cerca de la altura del jugador (cuevas) o en la superficie
    const cave = g.rand() < 0.5;
    const y0 = cave ? Math.floor(p.body.y) + Math.floor(g.rand() * 9) - 4 : g.world.top(x, z) + 1;
    if (y0 < 1 || y0 >= H - 2) continue;
    if (!isSolid(g.world.get(x, y0 - 1, z)) || g.world.get(x, y0, z) !== B.Aire || g.world.get(x, y0 + 1, z) !== B.Aire) continue;
    if (!dark(g, x, y0, z)) continue;
    const roll = g.rand();
    const kind: MobKind = roll < 0.45 ? 'zombi' : roll < 0.75 ? 'esqueleto' : 'arana';
    const s = MOB[kind];
    g.mobs.push({ id: g.nextId++, kind, body: { x: x + 0.5, y: y0, z: z + 0.5, vx: 0, vy: 0, vz: 0, onGround: false, fallFrom: y0 }, yaw: 0, hp: s.hp, cd: 1, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
    return;
  }
}

/** La sombra se esfuma (al mirarla, al acercarse o al golpearla). */
function vanish(g: Game, m: Mob, near: boolean) {
  m.hp = 0;
  g.events.push({ kind: 'vanish', x: m.body.x, y: m.body.y, z: m.body.z, near });
}
function stepShadow(g: Game, m: Mob, dt: number) {
  m.cd -= dt;
  let best = Infinity, who: Player | null = null;
  for (const p of g.players) {
    if (!p.alive || p.away) continue;
    const dx = m.body.x - p.body.x, dy = m.body.y + 1.6 - (p.body.y + EYE), dz = m.body.z - p.body.z, d = Math.hypot(dx, dy, dz);
    if (d < best) { best = d; who = p; }
    // ¿La está mirando? (ángulo pequeño entre la mirada y la dirección hacia ella)
    const [lx, ly, lz] = lookDir(p.yaw, p.pitch);
    if (d < 48 && (lx * dx + ly * dy + lz * dz) / d > 0.975) { vanish(g, m, false); return; }
  }
  if (who) m.yaw = Math.atan2(who.body.x - m.body.x, who.body.z - m.body.z);
  if (best < 7) { vanish(g, m, true); return; }
  if (m.cd <= 0 || !isNight(g)) m.hp = 0; // se va sin más
}

/** Animales: pasean, pastan y, si los golpean, huyen un rato. No atacan. */
function stepAnimal(g: Game, m: Mob, dt: number) {
  const s = MOB[m.kind];
  m.flash -= dt;
  let wx = 0, wz = 0;
  if ((m.panic ?? 0) > 0) {
    m.panic! -= dt;
    wx = Math.sin(m.yaw) * s.speed * 2; wz = Math.cos(m.yaw) * s.speed * 2;
    if (g.rand() < dt * 1.5) m.yaw += (g.rand() - 0.5) * 2;
  } else {
    m.wanderT -= dt;
    if (m.wanderT <= 0) { m.wanderT = 2 + g.rand() * 5; const a = g.rand() * Math.PI * 2; const go = g.rand() < 0.5; m.wx = go ? Math.sin(a) : 0; m.wz = go ? Math.cos(a) : 0; }
    // El aldeano vuelve hacia el centro de su aldea si se ha alejado
    if (m.home && Math.hypot(m.home[0] - m.body.x, m.home[1] - m.body.z) > 22) {
      const a = Math.atan2(m.home[0] - m.body.x, m.home[1] - m.body.z); m.wx = Math.sin(a); m.wz = Math.cos(a);
    }
    wx = m.wx * s.speed * 0.5; wz = m.wz * s.speed * 0.5;
    if (wx || wz) m.yaw = Math.atan2(wx, wz);
  }
  let jump = false;
  if ((wx || wz) && m.body.onGround) {
    const ax = m.body.x + Math.sign(wx) * (s.hw + 0.2), az = m.body.z + Math.sign(wz) * (s.hw + 0.2);
    if (isSolid(g.world.get(Math.floor(ax), Math.floor(m.body.y), Math.floor(m.body.z))) || isSolid(g.world.get(Math.floor(m.body.x), Math.floor(m.body.y), Math.floor(az)))) jump = true;
  }
  moveBody(g.world, m.body, wx, wz, jump, dt, s.hw, s.h);
}

/** De día aparecen animales sobre la hierba, cerca de los jugadores (pocos a la vez). */
/** Aldeanos: cada aldea cercana a un jugador tiene los suyos (uno por puesto y alguno más), de día y de noche. */
function trySpawnVillagers(g: Game) {
  for (const p of g.players) {
    if (!p.alive || p.away) continue;
    for (const v of villagesNear(p.body.x, p.body.z, 40, g.seed)) {
      if (Math.hypot(v.x - p.body.x, v.z - p.body.z) > 44) continue;
      // Solo si la aldea está de verdad en el mundo (su pozo sigue ahí)
      const well = v.parts[0];
      if (g.world.get(well.x, well.y, well.z) !== (v.desert ? B.Arenisca : B.Adoquin)) continue;
      const mine = g.mobs.filter((m) => m.kind === 'aldeano' && m.home && m.home[0] === v.x && m.home[1] === v.z);
      const stalls = v.parts.filter((q) => q.kind === 'puesto');
      // Los que falten salen todos a la vez; el de cada oficio, delante de su puesto
      for (let k = mine.length; k < stalls.length + 2; k++) {
        const want = villagerProf(g.nextId), st = stalls.find((q) => q.prof === want) ?? stalls[0];
        // Delante del puesto (hacia el pozo), a ras de suelo; si no, junto al pozo
        let sx = v.x + 3, sz = v.z + 3, y = v.y;
        if (st) {
          const [W, D] = st.rot % 2 ? [st.d, st.w] : [st.w, st.d], cx = st.x + W / 2, cz = st.z + D / 2, l = Math.hypot(v.x - cx, v.z - cz) || 1;
          sx = Math.floor(cx + ((v.x - cx) / l) * 4); sz = Math.floor(cz + ((v.z - cz) / l) * 4); y = st.y;
        }
        while (y < H - 3 && isSolid(g.world.get(sx, y + 1, sz))) y++;
        if (isSolid(g.world.get(sx, y + 2, sz))) { g.nextId++; continue; }
        const m = spawnMob(g, 'aldeano', sx + 0.5, y + 1, sz + 0.5);
        m.home = [v.x, v.z];
      }
    }
  }
}
function trySpawnAnimal(g: Game) {
  if (isNight(g)) return;
  const targets = g.players.filter((p) => p.alive && !p.away);
  if (!targets.length || g.mobs.filter((m) => isAnimal(m.kind)).length >= 3 + targets.length * 4) return;
  const p = targets[Math.floor(g.rand() * targets.length)];
  const a = g.rand() * Math.PI * 2, r = 18 + g.rand() * 14;
  const x = Math.floor(p.body.x + Math.cos(a) * r), z = Math.floor(p.body.z + Math.sin(a) * r);
  const y = g.world.top(x, z);
  if (g.world.get(x, y, z) !== B.Hierba || isSolid(g.world.get(x, y + 1, z)) || isSolid(g.world.get(x, y + 2, z))) return;
  const kind = ANIMALS[Math.floor(g.rand() * ANIMALS.length)];
  // A veces en grupito
  const n = kind === 'gallina' ? 1 + Math.floor(g.rand() * 3) : 1 + Math.floor(g.rand() * 2);
  for (let i = 0; i < n; i++) spawnMob(g, kind, x + 0.5 + i * 0.7, y + 1, z + 0.5);
}

function stepMob(g: Game, m: Mob, dt: number) {
  if (isPassive(m.kind)) { stepAnimal(g, m, dt); return; }
  if (m.kind === 'sombra') { stepShadow(g, m, dt); return; }
  const s = MOB[m.kind];
  const terror = g.mods.has('terror'), survival = g.mods.has('supervivencia');
  m.cd -= dt; m.flash -= dt;
  // Objetivo: el jugador vivo más cercano que no esté en pausa
  let tgt: Player | null = null, best = m.kind === 'arana' ? 20 : 16;
  for (const p of g.players) {
    if (!p.alive || p.away) continue;
    const d = Math.hypot(p.body.x - m.body.x, p.body.y - m.body.y, p.body.z - m.body.z);
    if (d < best) { best = d; tgt = p; }
  }
  let wx = 0, wz = 0, jump = false;
  if (tgt) {
    const dx = tgt.body.x - m.body.x, dz = tgt.body.z - m.body.z, d = Math.hypot(dx, dz) || 1;
    m.yaw = Math.atan2(dx, dz);
    const keep = m.kind === 'esqueleto' ? (d < 6 ? -1 : d > 10 ? 1 : 0) : 1;
    const fast = terror ? 1.25 : 1;
    wx = (dx / d) * s.speed * keep * fast; wz = (dz / d) * s.speed * keep * fast;
    const sees = !raycast(g.world, m.body.x, m.body.y + s.h * 0.85, m.body.z, tgt.body.x - m.body.x, tgt.body.y + EYE - m.body.y - s.h * 0.85, tgt.body.z - m.body.z, best);
    if (m.kind === 'esqueleto') {
      if (sees && m.cd <= 0 && best < s.range) {
        m.cd = 2.2;
        const ox = m.body.x, oy = m.body.y + 1.5, oz = m.body.z;
        const tx = tgt.body.x - ox, ty = tgt.body.y + 1.2 - oy, tz = tgt.body.z - oz, len = Math.hypot(tx, ty, tz) || 1;
        g.arrows.push({ id: g.nextId++, x: ox, y: oy, z: oz, vx: (tx / len) * 20, vy: (ty / len) * 20 + len * 0.18, vz: (tz / len) * 20, life: 3 });
        g.events.push({ kind: 'shoot', x: ox, y: oy, z: oz });
      }
    } else if (best < s.range + 0.3 && m.cd <= 0 && Math.abs(tgt.body.y - m.body.y) < 1.6) {
      m.cd = 1;
      hurt(g, tgt, Math.ceil(s.dmg * (survival ? 1.5 : 1)), (dx / d) * 5, (dz / d) * 5);
    }
  } else {
    // Sin nadie cerca: pasea
    m.wanderT -= dt;
    if (m.wanderT <= 0) { m.wanderT = 2 + g.rand() * 4; const a = g.rand() * Math.PI * 2; const go = g.rand() < 0.6; m.wx = go ? Math.sin(a) : 0; m.wz = go ? Math.cos(a) : 0; }
    wx = m.wx * s.speed * 0.4; wz = m.wz * s.speed * 0.4;
    if (wx || wz) m.yaw = Math.atan2(wx, wz);
  }
  // Saltar si algo le corta el paso (y la araña trepa)
  if ((wx || wz) && m.body.onGround) {
    const ax = m.body.x + Math.sign(wx) * (s.hw + 0.2), az = m.body.z + Math.sign(wz) * (s.hw + 0.2);
    if (isSolid(g.world.get(Math.floor(ax), Math.floor(m.body.y), Math.floor(m.body.z))) || isSolid(g.world.get(Math.floor(m.body.x), Math.floor(m.body.y), Math.floor(az)))) jump = true;
  }
  moveBody(g.world, m.body, wx, wz, jump, dt, s.hw, s.h);
  // Al sol, zombis y esqueletos arden
  if (m.kind !== 'arana' && !isNight(g) && g.world.top(Math.floor(m.body.x), Math.floor(m.body.z)) < m.body.y) {
    m.burn += dt;
    if (m.burn >= 1) { m.burn = 0; hitMob(g, m, 2, m.body.x, m.body.z, null); }
  }
}

/** Avanza el mundo `dt` segundos. */
export function step(g: Game, dt: number) {
  g.time += dt;
  stepFurnaces(g, dt);
  stepFuses(g, dt);
  for (const p of g.players) stepPlayer(g, p, dt);
  g.spawnT -= dt;
  if (g.spawnT <= 0) { g.spawnT = g.mods.has('terror') ? 1.2 : 2; trySpawn(g); if (g.rand() < 0.35) trySpawnAnimal(g); trySpawnVillagers(g); }
  for (const m of g.mobs) stepMob(g, m, dt);
  // Al amanecer se esfuman todos los monstruos, también los de las cuevas (los animales se quedan)
  if (!isNight(g)) for (const m of g.mobs) if (m.hp > 0 && !isPassive(m.kind)) { m.hp = 0; g.events.push({ kind: 'vanish', x: m.body.x, y: m.body.y, z: m.body.z, near: false }); }
  // Se van los muertos y los que se quedan muy lejos de todos
  g.mobs = g.mobs.filter((m) => m.hp > 0 && g.players.some((p) => Math.hypot(p.body.x - m.body.x, p.body.z - m.body.z) < 48));
  for (const a of g.arrows) {
    a.vy -= 12 * dt;
    a.life -= dt;
    // En pasos cortos, para que una flecha rápida no atraviese a nadie sin tocarlo
    const n = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy, a.vz) * dt / 0.25));
    for (let k = 0; k < n && a.life > 0; k++) {
      a.x += a.vx * dt / n; a.y += a.vy * dt / n; a.z += a.vz * dt / n;
      if (isSolid(g.world.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)))) { a.life = 0; break; }
      if (!a.owner) continue;
      // Flecha de un jugador: da a los seres
      const m = g.mobs.find((q) => q.hp > 0 && q.kind !== 'sombra' && Math.abs(a.x - q.body.x) < MOB[q.kind].hw + 0.15 && Math.abs(a.z - q.body.z) < MOB[q.kind].hw + 0.15 && a.y > q.body.y && a.y < q.body.y + MOB[q.kind].h);
      if (m) { a.life = 0; hitMob(g, m, 4 + Math.round(Math.hypot(a.vx, a.vy, a.vz) / 16), a.x - a.vx, a.z - a.vz, a.owner); }
    }
    if (a.owner || a.life <= 0) continue;
    for (const p of g.players) {
      if (!p.alive || p.away) continue;
      if (Math.abs(a.x - p.body.x) < 0.4 && Math.abs(a.z - p.body.z) < 0.4 && a.y > p.body.y && a.y < p.body.y + 1.8) {
        a.life = 0;
        const d = Math.hypot(a.vx, a.vz) || 1;
        hurt(g, p, 3, (a.vx / d) * 3, (a.vz / d) * 3);
        break;
      }
    }
  }
  g.arrows = g.arrows.filter((a) => a.life > 0);
  stepDrops(g, dt);
}

// ---------- Comercio con los aldeanos ----------

/** Un trato: lo que das y lo que te llevas (objeto, cantidad). */
export interface Trade { give: [number, number]; get: [number, number] }
/** Lo que compra y vende cada oficio (granjero, herrero, bibliotecaria, albañil). La moneda es la esmeralda. */
export const TRADES: Trade[][] = [
  [{ give: [I.CerdoCrudo, 6], get: [I.Esmeralda, 1] }, { give: [B.Calabaza, 4], get: [I.Esmeralda, 1] }, { give: [I.Esmeralda, 1], get: [I.Manzana, 6] },
   { give: [I.Esmeralda, 2], get: [I.SopaSetas, 1] }, { give: [I.Esmeralda, 6], get: [I.ManzanaDorada, 1] }],
  [{ give: [I.Carbon, 12], get: [I.Esmeralda, 1] }, { give: [I.LingoteHierro, 4], get: [I.Esmeralda, 1] }, { give: [I.Esmeralda, 3], get: [toolId('pico', 'hierro'), 1] },
   { give: [I.Esmeralda, 5], get: [armorId('peto', 'hierro'), 1] }, { give: [I.Esmeralda, 12], get: [toolId('espada', 'diamante'), 1] }],
  [{ give: [I.Papel, 20], get: [I.Esmeralda, 1] }, { give: [I.Esmeralda, 1], get: [I.Libro, 2] }, { give: [I.Esmeralda, 3], get: [B.Libreria, 1] },
   { give: [I.Esmeralda, 2], get: [B.Farol, 2] }, { give: [I.Esmeralda, 4], get: [I.Lapislazuli, 12] }],
  [{ give: [B.Arcilla, 10], get: [I.Esmeralda, 1] }, { give: [B.Piedra, 20], get: [I.Esmeralda, 1] }, { give: [I.Esmeralda, 1], get: [B.Ladrillos, 8] },
   { give: [I.Esmeralda, 1], get: [B.LadrillosPiedra, 16] }, { give: [I.Esmeralda, 2], get: [B.TerracotaColor + 14, 12] }],
];
/** Cambiar con un aldeano: hace falta estar cerca y llevar lo que pide. */
export function trade(g: Game, pid: string, mobId: number, i: number): boolean {
  const p = getPlayer(g, pid), m = g.mobs.find((q) => q.id === mobId && q.kind === 'aldeano' && q.hp > 0);
  if (!p || !p.alive || !m) return false;
  if (Math.hypot(m.body.x - p.body.x, m.body.y - p.body.y, m.body.z - p.body.z) > REACH + 1) return false;
  const t = TRADES[villagerProf(m.id)][i];
  if (!t || count(p.inv, t.give[0]) < t.give[1]) return false;
  removeItem(p.inv, t.give[0], t.give[1]);
  const left = addItem(p.inv, t.get[0], t.get[1]);
  if (left > 0) dropAt(g, t.get[0], left, p.body.x, p.body.y + 1, p.body.z); // si no cabe, al suelo
  g.events.push({ kind: 'trade', pid, item: t.get[0], n: t.get[1] });
  return true;
}

// ---------- Verity: órdenes que entiende el juego ----------

/** Lo que Verity puede hacer por un jugador. El servidor recibe solo la orden, nunca el texto que se escribió. */
export type VerityCmd =
  | { k: 'dar'; id: number; n: number } | { k: 'curar' } | { k: 'comer' } | { k: 'dia' } | { k: 'noche' } | { k: 'superficie' };
export function verityCommand(g: Game, pid: string, c: VerityCmd): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive || !c || typeof c !== 'object') return false;
  switch (c.k) {
    case 'dar': {
      const def = ITEMS.get(Number(c.id));
      const n = Math.max(1, Math.min(64, Math.floor(Number(c.n)) || 1));
      if (!def) return false;
      if (addItem(p.inv, def.id, n) === n) return false;
      break;
    }
    case 'curar': p.hp = MAX_HP; break;
    case 'comer': p.food = MAX_FOOD; break;
    case 'dia': g.time = Math.floor(g.time / DAY_SECONDS) * DAY_SECONDS + DAY_SECONDS * 1.08; break;
    case 'noche': g.time = Math.floor(g.time / DAY_SECONDS) * DAY_SECONDS + DAY_SECONDS * 0.6; break;
    case 'superficie': {
      const x = Math.floor(p.body.x), z = Math.floor(p.body.z);
      Object.assign(p.body, { y: g.world.top(x, z) + 1.01, vy: 0, fallFrom: g.world.top(x, z) + 1.01 });
      break;
    }
    default: return false;
  }
  g.events.push({ kind: 'verity', pid, what: c.k });
  return true;
}

// ---------- Hornos y cofres ----------

/** Busca el horno o cofre de esa casilla (lo crea si hace falta, p. ej. en un mundo antiguo). */
function boxAt(g: Game, x: number, y: number, z: number): Box | null {
  const b = g.world.get(x, y, z);
  if (b !== B.Horno && b !== B.HornoEncendido && b !== B.Cofre) return null;
  const i = key(x, y, z);
  let box = g.boxes.get(i);
  if (!box) {
    g.boxes.set(i, (box = newBox(b === B.HornoEncendido ? B.Horno : b)));
    // Cofre de una estructura (no lo ha puesto nadie): trae su botín la primera vez
    if (b === B.Cofre) chestLoot(g.seed, x, y, z, g.world.get(x, y - 1, z), y < g.world.top(x, z) - 6).forEach((s, k) => { if (k < CHEST_SLOTS) box!.slots[k] = s; });
  }
  return box;
}
export const getBox = boxAt;

/** ¿Llega el jugador a esa casilla? (el servidor lo comprueba siempre) */
function reaches(p: Player, x: number, y: number, z: number) {
  return Math.hypot(x + 0.5 - p.body.x, y + 0.5 - (p.body.y + EYE), z + 0.5 - p.body.z) <= REACH + 1;
}

/** Qué se abre al usar el bloque que el jugador tiene delante (mesa, horno o cofre), o null. */
export function useTarget(g: Game, p: Player, yaw = p.input.yaw, pitch = p.input.pitch): { what: 'mesa' | 'horno' | 'cofre'; x: number; y: number; z: number } | null {
  const d = lookDir(yaw, Math.max(-1.55, Math.min(1.55, pitch)));
  const hit = raycast(g.world, p.body.x, p.body.y + EYE, p.body.z, d[0], d[1], d[2], REACH);
  if (!hit) return null;
  const b = g.world.get(hit.x, hit.y, hit.z);
  if (!USABLE.has(b)) return null;
  return { what: b === B.Mesa ? 'mesa' : b === B.Cofre ? 'cofre' : 'horno', x: hit.x, y: hit.y, z: hit.z };
}

/**
 * Mover objetos entre el inventario y un horno o cofre.
 * - 'put': de la casilla `inv` del inventario al horno/cofre (en el horno va solo a entrada o combustible, según lo que sea).
 * - 'take': de la casilla `slot` del horno/cofre al inventario.
 */
export function boxMove(g: Game, pid: string, x: number, y: number, z: number, op: 'put' | 'take', index: number): boolean {
  const p = getPlayer(g, pid);
  if (!p || !p.alive || !Number.isInteger(index) || !reaches(p, x, y, z)) return false;
  const box = boxAt(g, x, y, z);
  if (!box) return false;
  if (op === 'take') {
    const s = box.slots[index];
    if (!s) return false;
    const left = addItem(p.inv, s.id, s.n);
    box.slots[index] = left ? { id: s.id, n: left } : null;
    return left < s.n;
  }
  const s = p.inv[index];
  if (!s) return false;
  let to: number[];
  if (box.kind === 'horno') {
    if (SMELT[s.id] !== undefined) to = [FURNACE.IN];
    else if (FUEL[s.id] !== undefined) to = [FURNACE.FUEL];
    else return false; // ni se funde ni arde
  } else to = box.slots.map((_, i) => i);
  const max = ITEMS.get(s.id)?.stack ?? 64;
  let n = s.n;
  for (const i of to) { const t = box.slots[i]; if (t && t.id === s.id && t.n < max) { const k = Math.min(n, max - t.n); t.n += k; n -= k; } }
  for (const i of to) if (n > 0 && !box.slots[i]) { box.slots[i] = { id: s.id, n }; n = 0; }
  if (n === s.n) return false;
  p.inv[index] = n ? { id: s.id, n } : null;
  return true;
}

/** Los hornos funden solos con el tiempo, aunque nadie los mire. Encendidos, dan luz. */
function stepFurnaces(g: Game, dt: number) {
  for (const [i, box] of g.boxes) {
    if (box.kind !== 'horno') continue;
    const [x, y, z] = unkey(i);
    const input = box.slots[FURNACE.IN], out = box.slots[FURNACE.OUT];
    const result = input ? SMELT[input.id] : undefined;
    const canSmelt = result !== undefined && (!out || (out.id === result && out.n < (ITEMS.get(result)?.stack ?? 64)));
    if (box.burn > 0) box.burn = Math.max(0, box.burn - dt);
    if (canSmelt && box.burn <= 0) {
      const fuel = box.slots[FURNACE.FUEL];
      if (fuel && FUEL[fuel.id]) {
        box.burn = box.burnMax = FUEL[fuel.id]!;
        fuel.n--; if (!fuel.n) box.slots[FURNACE.FUEL] = null;
      }
    }
    if (canSmelt && box.burn > 0) {
      box.prog += dt;
      if (box.prog >= SMELT_SECONDS) {
        box.prog = 0;
        input!.n--; if (!input!.n) box.slots[FURNACE.IN] = null;
        if (out) out.n++; else box.slots[FURNACE.OUT] = { id: result!, n: 1 };
        g.events.push({ kind: 'smelt', x, y, z, item: result! });
      }
    } else box.prog = 0;
    // Cambia el aspecto del horno: encendido mientras arde
    const want = box.burn > 0 ? B.HornoEncendido : B.Horno;
    if (g.world.get(x, y, z) !== want) setBlock(g, x, y, z, want);
  }
}
