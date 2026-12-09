// Protocolo de los mundos compartidos de Bloques. Lo comparten servidor y cliente: tipos y funciones puras.
import type { Game, GEvent, Look, PInput, MobKind, ModId, VerityCmd, Box } from './game.ts';
import type { Slot } from './items.ts';

export const MAX_PLAYERS = 7;
export const TICK_HZ = 20;

/** Mundo de la lista: con los apodos de quienes están dentro, para buscar a un amigo. */
export interface WorldInfo { id: string; name: string; players: number; max: number; mods: ModId[]; names?: string[] }

export type MClientMsg =
  | { t: 'mlist' }
  /** name: apodo que escribió el jugador (el servidor lo filtra; si no vale, pone uno automático). */
  | { t: 'mhost'; look?: string; mods?: unknown; name?: string }
  | { t: 'mjoin'; world: string; look?: string; name?: string }
  | { t: 'min'; i: unknown }
  | { t: 'mplace' } | { t: 'mcraft'; r: string } | { t: 'mslot'; s: number } | { t: 'mswap'; a: number; b: number } | { t: 'mrespawn' }
  | { t: 'mpause'; v: boolean } | { t: 'mleave' }
  | { t: 'mreport'; pid: string }
  /** Orden de Verity (ya entendida en el dispositivo: el texto escrito no se envía). */
  | { t: 'mcmd'; c: VerityCmd }
  /** Abrir o cerrar un horno o cofre, y mover objetos (op 'put' desde el inventario, 'take' desde el horno/cofre). */
  | { t: 'mopen'; x: number; y: number; z: number } | { t: 'mclose' } | { t: 'mbox'; x: number; y: number; z: number; op: 'put' | 'take'; i: number }
  /** Cuadrícula de crafteo: poner (de una casilla del inventario a una de la cuadrícula), sacar, colocar una receta, fabricar o cambiar de tamaño. */
  | { t: 'mgrid'; op: 'put'; from: number; cell: number; all?: boolean } | { t: 'mgrid'; op: 'take'; cell: number }
  | { t: 'mgrid'; op: 'fill'; r: string } | { t: 'mgrid'; op: 'craft'; all?: boolean } | { t: 'mgrid'; op: 'size'; size: number }
  /** Armadura: ponerse la de una casilla del inventario o quitarse una pieza. */
  | { t: 'marmor'; op: 'equip' | 'take'; i: number }
  /** Modo creativo: coger un objeto o tirar una casilla. */
  | { t: 'mgive'; id: number } | { t: 'mtrash'; i: number }
  /** Soltar al suelo uno o todos los objetos de una casilla (por defecto, la de la mano). */
  | { t: 'mdrop'; all?: boolean; i?: number }
  /** Cambiar con un aldeano (número del aldeano y del trato). */
  | { t: 'mtrade'; id: number; i: number };

/** Jugador tal como viaja por la red. */
export interface NetP { id: string; name: string; look: Look; x: number; y: number; z: number; yaw: number; pitch: number; hp: number; alive: boolean; held: number | null; away: boolean; mine: [number, number, number, number] | null;
  /** Armadura puesta (id de cada pieza o 0), para verla en los demás. */
  arm: number[] }
export interface MSnapshot {
  tick: number; time: number;
  P: NetP[];
  /** Monstruos: id, tipo, x, y, z, giro, golpeado (1/0) por cada uno. */
  M: number[];
  /** Flechas: x, y, z, vx, vy, vz. */
  A: number[];
  /** Objetos en el suelo: id, objeto, cantidad, x, y, z. */
  D: number[];
  /** Bloques que han cambiado: índice, bloque. */
  ch: number[];
  ev: GEvent[];
  /** Lo tuyo: inventario, casilla elegida, hambre, cuadrícula de crafteo y armadura. */
  me: { inv: Slot[]; sel: number; food: number; grid: Slot[]; gridSize: 2 | 3; armor: Slot[] };
  /** El horno o cofre que tienes abierto. */
  box?: { x: number; y: number; z: number } & Box;
}

export type MServerMsg =
  | { t: 'mrooms'; rooms: WorldInfo[] }
  | { t: 'mjoined'; you: string; world: { id: string; name: string; seed: number; mods: ModId[] }; edits: number[] }
  | { t: 'ms'; s: MSnapshot }
  | { t: 'error'; msg: string } | { t: 'notice'; msg: string } | { t: 'kicked'; msg: string };

export const MOB_KINDS: MobKind[] = ['zombi', 'esqueleto', 'arana', 'sombra', 'cerdo', 'vaca', 'gallina', 'oveja', 'aldeano'];
const r2 = (v: number) => Math.round(v * 100) / 100;

export function encodeSnapshot(g: Game, tick: number, pid: string, events: GEvent[], changes: [number, number][], box?: { x: number; y: number; z: number } & Box): MSnapshot {
  const me = g.players.find((p) => p.id === pid);
  return {
    tick, time: r2(g.time),
    P: g.players.map((p) => ({
      id: p.id, name: p.name, look: p.look, x: r2(p.body.x), y: r2(p.body.y), z: r2(p.body.z), yaw: r2(p.yaw), pitch: r2(p.pitch),
      hp: p.hp, alive: p.alive, held: p.inv[p.sel]?.id ?? null, away: p.away,
      mine: p.mine && Number.isFinite(p.mine.need) ? [p.mine.x, p.mine.y, p.mine.z, r2(Math.min(1, p.mine.t / p.mine.need))] : null,
      arm: p.armor.map((s) => s?.id ?? 0),
    })),
    M: g.mobs.flatMap((m) => [m.id, MOB_KINDS.indexOf(m.kind), r2(m.body.x), r2(m.body.y), r2(m.body.z), r2(m.yaw), m.flash > 0 ? 1 : 0]),
    A: g.arrows.flatMap((a) => [r2(a.x), r2(a.y), r2(a.z), r2(a.vx), r2(a.vy), r2(a.vz)]),
    D: g.drops.flatMap((d) => [d.id, d.item, d.n, r2(d.body.x), r2(d.body.y), r2(d.body.z)]),
    ch: changes.flat(),
    ev: events,
    me: {
      inv: me ? me.inv.map((s) => (s ? { ...s } : null)) : [], sel: me?.sel ?? 0, food: me?.food ?? 20,
      grid: me ? me.grid.map((s) => (s ? { ...s } : null)) : [], gridSize: me?.gridSize ?? 2, armor: me ? me.armor.map((s) => (s ? { ...s } : null)) : [],
    },
    ...(box ? { box: { ...box, slots: box.slots.map((s) => (s ? { ...s } : null)), burn: r2(box.burn), prog: r2(box.prog) } } : {}),
  };
}

/** Entrada que llega por la red: siempre acotada (nunca confiar en el cliente). */
export function clampMInput(i: unknown): PInput {
  const a = Array.isArray(i) ? i : [];
  const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };
  const yaw = num(a[4], -100, 100);
  return { mx: num(a[0], -1, 1), mz: num(a[1], -1, 1), jump: !!a[2], attack: !!a[3], yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: num(a[5], -1.55, 1.55), down: !!a[6], fly: !!a[7] };
}
export const isLook = (v: unknown): v is Look => v === 'coloso' || v === 'halcon';
