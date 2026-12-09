// Estructuras del mundo: aldeas (casas, pozo, puestos de los aldeanos, granjas, farolas y caminos), torres en ruinas,
// templos del desierto y mazmorras. Todo sale de la semilla: igual en el servidor y en todos los dispositivos.
import { B, CHUNK, H, biomeAt, surfaceHeight, rand2, hash3, doorId } from './voxel.ts';

export type PartKind = 'casa' | 'casaGrande' | 'pozo' | 'puesto' | 'granja' | 'farola' | 'torre' | 'templo' | 'mazmorra';
/** Una construcción: esquina (x, z), altura del suelo, giro (0-3: la puerta mira a -z, +x, +z o -x) y tamaño sin girar. */
export interface Part { kind: PartKind; x: number; z: number; y: number; rot: number; w: number; d: number; prof?: number; desert?: boolean }
export interface Village { x: number; z: number; y: number; desert: boolean; parts: Part[] }

/** Oficios de los aldeanos (y de sus puestos). */
export const OFICIOS = ['granjero', 'herrero', 'bibliotecario', 'albanil'] as const;
export const OFICIO_NAME = ['Granjero', 'Herrero', 'Bibliotecaria', 'Albañil'];
const SIZE: Record<PartKind, [number, number]> = {
  casa: [5, 5], casaGrande: [7, 7], pozo: [5, 5], puesto: [5, 4], granja: [7, 5], farola: [1, 1], torre: [5, 5], templo: [11, 11], mazmorra: [7, 7],
};
const VCELL = 160, RCELL = 96, TCELL = 192, DCELL = 48;
const cache = new Map<string, unknown>();
function memo<T>(k: string, f: () => T): T {
  if (cache.has(k)) return cache.get(k) as T;
  if (cache.size > 4000) cache.clear();
  const v = f(); cache.set(k, v); return v;
}
/** Tamaño en el mundo (girado). */
const dims = (p: Part): [number, number] => (p.rot % 2 ? [p.d, p.w] : [p.w, p.d]);

/** Aldea de una casilla grande del mapa (o ninguna). Cerca del centro del mundo siempre hay una, para encontrarla pronto. */
export function villageInCell(gx: number, gz: number, seed: number): Village | null {
  return memo(`v${gx},${gz},${seed}`, () => {
    const home = gx === 0 && gz === 0;
    if (!home && rand2(gx, gz, 500, seed) > 0.6) return null;
    const x = gx * VCELL + (home ? 36 : 40 + Math.floor(rand2(gx, gz, 501, seed) * 80));
    const z = gz * VCELL + (home ? 36 : 40 + Math.floor(rand2(gx, gz, 502, seed) * 80));
    const bio = biomeAt(x, z, seed);
    if (bio === 'montana') return null;
    const y = surfaceHeight(x, z, seed);
    // Terreno bastante llano alrededor
    let lo = y, hi = y;
    for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, -10]]) { const h = surfaceHeight(x + dx, z + dz, seed); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 6 || y > 80) return null;
    const desert = bio === 'desierto';
    const parts: Part[] = [];
    const add = (kind: PartKind, cx: number, cz: number, prof?: number) => {
      const [w, d] = SIZE[kind];
      // La puerta mira hacia el centro de la aldea
      const dx = x - cx, dz = z - cz;
      const rot = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
      const [W, D] = rot % 2 ? [d, w] : [w, d];
      const px = Math.round(cx - W / 2), pz = Math.round(cz - D / 2);
      parts.push({ kind, x: px, z: pz, y: surfaceHeight(px + (W >> 1), pz + (D >> 1), seed), rot, w, d, prof, desert });
    };
    add('pozo', x, z);
    const n = 7 + Math.floor(rand2(gx, gz, 503, seed) * 3);
    const a0 = rand2(gx, gz, 504, seed) * Math.PI * 2;
    // Primero los cuatro puestos (uno por oficio), luego casas y granjas
    const kinds: PartKind[] = ['puesto', 'casa', 'puesto', 'casaGrande', 'puesto', 'casa', 'puesto', 'granja', 'casa', 'casaGrande'];
    let prof = 0;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + (rand2(gx * 7 + i, gz, 505, seed) - 0.5) * 0.3;
      const kind = desert && kinds[i] === 'granja' ? 'casa' : kinds[i];
      const r = kind === 'puesto' ? 11 + rand2(gx, gz * 3 + i, 506, seed) * 3 : 17 + rand2(gx, gz * 3 + i, 507, seed) * 6;
      add(kind, x + Math.cos(a) * r, z + Math.sin(a) * r, kind === 'puesto' ? prof++ % 4 : undefined);
    }
    // Farolas entre medias
    for (let i = 0; i < 4; i++) { const a = a0 + (i + 0.5) / 4 * Math.PI * 2; add('farola', x + Math.cos(a) * 7, z + Math.sin(a) * 7); }
    return { x, z, y, desert, parts };
  });
}
/** Aldeas cuyo terreno puede tocar la zona de (x, z) a menos de r bloques. */
export function villagesNear(x: number, z: number, r: number, seed: number): Village[] {
  const out: Village[] = [];
  for (let gx = Math.floor((x - r - 40) / VCELL); gx <= Math.floor((x + r + 40) / VCELL); gx++)
    for (let gz = Math.floor((z - r - 40) / VCELL); gz <= Math.floor((z + r + 40) / VCELL); gz++) {
      const v = villageInCell(gx, gz, seed);
      if (v && Math.abs(v.x - x) < r + 34 && Math.abs(v.z - z) < r + 34) out.push(v);
    }
  return out;
}
/** Estructuras sueltas (fuera de las aldeas) que pueden tocar este trozo. */
function loneParts(cx: number, cz: number, seed: number): Part[] {
  const out: Part[] = [];
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const cells = (size: number, salt: number, f: (gx: number, gz: number) => Part | null) => {
    for (let gx = Math.floor((x0 - 12) / size); gx <= Math.floor((x0 + CHUNK + 12) / size); gx++)
      for (let gz = Math.floor((z0 - 12) / size); gz <= Math.floor((z0 + CHUNK + 12) / size); gz++) {
        const p = memo(`${salt}:${gx},${gz},${seed}`, () => f(gx, gz));
        if (p) out.push(p);
      }
  };
  // Torres en ruinas: en bosques, llanuras y montañas
  cells(RCELL, 1, (gx, gz) => {
    if (rand2(gx, gz, 600, seed) > 0.28) return null;
    const x = gx * RCELL + 10 + Math.floor(rand2(gx, gz, 601, seed) * (RCELL - 25)), z = gz * RCELL + 10 + Math.floor(rand2(gx, gz, 602, seed) * (RCELL - 25));
    if (biomeAt(x, z, seed) === 'desierto' || villagesNear(x, z, 20, seed).length) return null;
    return { kind: 'torre', x, z, y: surfaceHeight(x + 2, z + 2, seed), rot: 0, w: 5, d: 5 };
  });
  // Templos del desierto
  cells(TCELL, 2, (gx, gz) => {
    if (rand2(gx, gz, 610, seed) > 0.7) return null;
    const x = gx * TCELL + 20 + Math.floor(rand2(gx, gz, 611, seed) * (TCELL - 50)), z = gz * TCELL + 20 + Math.floor(rand2(gx, gz, 612, seed) * (TCELL - 50));
    if (biomeAt(x + 5, z + 5, seed) !== 'desierto' || villagesNear(x, z, 24, seed).length) return null;
    return { kind: 'templo', x, z, y: surfaceHeight(x + 5, z + 5, seed), rot: 0, w: 11, d: 11, desert: true };
  });
  // Mazmorras: salas bajo tierra con un generador de monstruos y cofres
  cells(DCELL, 3, (gx, gz) => {
    if (rand2(gx, gz, 620, seed) > 0.4) return null;
    const x = gx * DCELL + 4 + Math.floor(rand2(gx, gz, 621, seed) * (DCELL - 14)), z = gz * DCELL + 4 + Math.floor(rand2(gx, gz, 622, seed) * (DCELL - 14));
    const s = surfaceHeight(x + 3, z + 3, seed), y = 14 + Math.floor(rand2(gx, gz, 623, seed) * 24);
    if (s < y + 10) return null;
    return { kind: 'mazmorra', x, z, y, rot: 0, w: 7, d: 7 };
  });
  return out;
}

/** Pone en el trozo (cx, cz) todo lo que le toca: caminos, construcciones y estructuras sueltas. */
export function placeStructures(c: Uint8Array, seed: number, cx: number, cz: number) {
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const idx = (lx: number, y: number, lz: number) => (y * CHUNK + lz) * CHUNK + lx;
  const inside = (x: number, z: number) => x >= x0 && z >= z0 && x < x0 + CHUNK && z < z0 + CHUNK;
  const get = (x: number, y: number, z: number) => (inside(x, z) && y >= 0 && y < H ? c[idx(x - x0, y, z - z0)] : B.Aire);
  const set = (x: number, y: number, z: number, b: number) => { if (inside(x, z) && y > 0 && y < H) c[idx(x - x0, y, z - z0)] = b; };
  const villages = villagesNear(x0 + CHUNK / 2, z0 + CHUNK / 2, CHUNK, seed);
  // Caminos de grava (arenisca en el desierto) del pozo a cada puerta
  for (const v of villages) for (const p of v.parts) {
    if (p.kind === 'pozo' || p.kind === 'farola') continue;
    const [W, D] = dims(p), tx = p.x + (W >> 1), tz = p.z + (D >> 1);
    const steps = Math.ceil(Math.hypot(tx - v.x, tz - v.z));
    for (let i = 0; i <= steps; i++) {
      const fx = Math.round(v.x + ((tx - v.x) * i) / steps), fz = Math.round(v.z + ((tz - v.z) * i) / steps);
      for (const [ox, oz] of [[0, 0], [1, 0], [0, 1]]) {
        const x = fx + ox, z = fz + oz;
        if (!inside(x, z)) continue;
        const h = surfaceHeight(x, z, seed), top = get(x, h, z);
        if (top !== B.Hierba && top !== B.Tierra && top !== B.Arena) continue;
        set(x, h, z, v.desert ? B.AreniscaLisa : B.Grava);
        const above = get(x, h + 1, z);
        if (above !== B.Tronco && above !== B.Aire) set(x, h + 1, z, B.Aire); // fuera flores y hierba
      }
    }
  }
  const parts = [...villages.flatMap((v) => v.parts), ...loneParts(cx, cz, seed)];
  for (const p of parts) {
    const [W, D] = dims(p);
    if (p.x > x0 + CHUNK || p.z > z0 + CHUNK || p.x + W < x0 || p.z + D < z0) continue;
    buildPart(p, seed, get, set);
  }
}

type Get = (x: number, y: number, z: number) => number;
type Set = (x: number, y: number, z: number, b: number) => void;
function buildPart(p: Part, seed: number, get: Get, set: Set) {
  const [w, d] = [p.w, p.d], [W, D] = dims(p);
  // De coordenadas locales (lx a lo ancho, lz hacia dentro: 0 es la fachada de la puerta) al mundo
  const wx = (lx: number, lz: number) => p.x + (p.rot === 0 ? lx : p.rot === 1 ? d - 1 - lz : p.rot === 2 ? w - 1 - lx : lz);
  const wz = (lx: number, lz: number) => p.z + (p.rot === 0 ? lz : p.rot === 1 ? lx : p.rot === 2 ? d - 1 - lz : w - 1 - lx);
  const put = (lx: number, ly: number, lz: number, b: number) => set(wx(lx, lz), p.y + ly, wz(lx, lz), b);
  const r = (lx: number, ly: number, lz: number, salt: number) => hash3(wx(lx, lz), p.y + ly, wz(lx, lz), seed + salt);
  const side = p.rot % 2 === 1; // fachada a lo largo de z: la puerta va de lado
  const door = (lx: number, lz: number) => { put(lx, 1, lz, doorId(false, false, side)); put(lx, 2, lz, doorId(true, false, side)); };
  // Cimientos y espacio libre encima (fuera árboles y plantas)
  if (p.kind !== 'mazmorra') {
    for (let x = p.x; x < p.x + W; x++) for (let z = p.z; z < p.z + D; z++) {
      for (let y = p.y - 1; y > p.y - 8 && y > 0; y--) { const b = get(x, y, z); if (b === B.Aire || b === B.Hojas) set(x, y, z, p.desert ? B.Arenisca : B.Adoquin); else break; }
      for (let y = p.y + 1; y < p.y + 14; y++) set(x, y, z, B.Aire);
      set(x, p.y, z, p.desert ? B.Arena : B.Hierba);
    }
  }
  const wall = p.desert ? B.Arenisca : B.Tablas, post = p.desert ? B.AreniscaCincelada : B.Tronco, floor = p.desert ? B.AreniscaLisa : B.Tablas;
  switch (p.kind) {
    case 'casa': case 'casaGrande': {
      const big = p.kind === 'casaGrande', S = big ? 7 : 5, top = big ? 4 : 3, mid = S >> 1;
      for (let lx = 0; lx < S; lx++) for (let lz = 0; lz < S; lz++) {
        const edgeX = lx === 0 || lx === S - 1, edgeZ = lz === 0 || lz === S - 1;
        put(lx, 0, lz, edgeX || edgeZ ? (p.desert ? B.Arenisca : B.Adoquin) : floor);
        for (let y = 1; y <= top; y++) {
          if (!(edgeX || edgeZ)) continue;
          const corner = edgeX && edgeZ;
          const win = !corner && y === 2 && (edgeX ? lz % 2 === 0 && lz > 0 && lz < S - 1 : lx % 2 === 0 && lx > 0 && lx < S - 1) && !(lz === 0 && lx === mid);
          put(lx, y, lz, corner ? post : win ? B.Vidrio : wall);
        }
      }
      door(mid, 0);
      // Tejado escalonado (plano en el desierto)
      if (p.desert) for (let lx = 0; lx < S; lx++) for (let lz = 0; lz < S; lz++) put(lx, top + 1, lz, B.AreniscaLisa);
      else for (let k = 0; k <= mid; k++) for (let lx = k; lx < S - k; lx++) for (let lz = k; lz < S - k; lz++) put(lx, top + 1 + k, lz, k === mid ? B.Tronco : B.Tablas);
      put(1, 1, S - 2, B.Mesa);
      put(S - 2, 1, S - 2, B.Antorcha);
      if (big) { put(S - 2, 1, mid, B.Cofre); put(1, 1, mid, B.Horno); put(mid, 1, S - 2, B.Antorcha); }
      break;
    }
    case 'pozo': {
      for (let lx = 0; lx < 5; lx++) for (let lz = 0; lz < 5; lz++) {
        put(lx, 0, lz, p.desert ? B.Arenisca : B.Adoquin);
        const hole = lx >= 1 && lx <= 3 && lz >= 1 && lz <= 3;
        if (hole) { for (let y = 0; y >= -3; y--) put(lx, y, lz, B.Aire); put(lx, -4, lz, B.Hielo); }
        else if (lx > 0 && lx < 4 || lz > 0 && lz < 4) put(lx, 1, lz, p.desert ? B.Arenisca : B.Adoquin); // brocal
        if ((lx === 0 || lx === 4) && (lz === 0 || lz === 4)) for (let y = 1; y <= 3; y++) put(lx, y, lz, post);
        put(lx, 4, lz, p.desert ? B.AreniscaLisa : B.Adoquin);
      }
      put(2, 3, 2, B.Farol);
      break;
    }
    case 'puesto': {
      // Toldo de rayas del color del oficio, postes, mostrador y cofre
      const COLOR = [5, 7, 14, 1][p.prof ?? 0];
      for (let lx = 0; lx < 5; lx++) for (let lz = 0; lz < 4; lz++) {
        put(lx, 0, lz, floor);
        if ((lx === 0 || lx === 4) && (lz === 0 || lz === 3)) for (let y = 1; y <= 2; y++) put(lx, y, lz, post);
        put(lx, 3, lz, B.Lana + (lx % 2 ? 0 : COLOR));
      }
      const COUNTER = [[B.Calabaza, B.Mesa, B.Calabaza], [B.Horno, B.BloqueHierro, B.Mesa], [B.Libreria, B.Mesa, B.Libreria], [B.Ladrillos, B.Mesa, B.Arcilla]][p.prof ?? 0];
      COUNTER.forEach((b, i) => put(1 + i, 1, 1, b));
      put(2, 1, 3, B.Cofre);
      break;
    }
    case 'granja':
      for (let lx = 0; lx < 7; lx++) for (let lz = 0; lz < 5; lz++) {
        const edge = lx === 0 || lx === 6 || lz === 0 || lz === 4;
        put(lx, 0, lz, edge ? B.Tronco : B.Tierra);
        if (!edge && r(lx, 1, lz, 31) < 0.45) put(lx, 1, lz, B.Calabaza);
      }
      break;
    case 'farola':
      put(0, 1, 0, p.desert ? B.Arenisca : B.Adoquin); put(0, 2, 0, post); put(0, 3, 0, B.Antorcha);
      break;
    case 'torre': {
      // Torre de ladrillos de piedra medio derruida, con un cofre dentro
      for (let lx = 0; lx < 5; lx++) for (let lz = 0; lz < 5; lz++) {
        const edge = lx === 0 || lx === 4 || lz === 0 || lz === 4;
        put(lx, 0, lz, B.LadrillosPiedra);
        if (!edge) continue;
        const h = 3 + Math.floor(r(lx, 0, lz, 41) * 7);
        for (let y = 1; y <= h; y++) {
          if (lz === 0 && lx === 2 && y <= 2) continue; // entrada
          if (r(lx, y, lz, 42) < 0.12) continue; // huecos
          const k = r(lx, y, lz, 43);
          put(lx, y, lz, k < 0.25 ? B.LadrillosAgrietados : k < 0.45 ? B.AdoquinMusgoso : B.LadrillosPiedra);
        }
      }
      put(2, 1, 3, B.Cofre);
      break;
    }
    case 'templo': {
      // Pirámide hueca de arenisca con franjas de terracota naranja y una sala con dos cofres
      for (let k = 0; k <= 5; k++) for (let lx = k; lx < 11 - k; lx++) for (let lz = k; lz < 11 - k; lz++) {
        const shell = lx === k || lx === 10 - k || lz === k || lz === 10 - k || k === 5;
        const y = 1 + k * 1;
        put(lx, 0, lz, B.AreniscaLisa);
        if (!shell) { put(lx, y, lz, B.Aire); continue; }
        put(lx, y, lz, k === 2 ? B.TerracotaColor + 1 : k === 5 ? B.AreniscaCincelada : B.Arenisca);
      }
      for (let lz = 0; lz < 5; lz++) for (let y = 1; y <= 2; y++) put(5, y, lz, B.Aire); // entrada
      for (let lx = 2; lx <= 8; lx++) for (let lz = 2; lz <= 8; lz++) put(lx, 1, lz, B.Aire);
      put(3, 0, 6, B.AreniscaCincelada); put(3, 1, 6, B.Cofre);
      put(7, 0, 6, B.AreniscaCincelada); put(7, 1, 6, B.Cofre);
      put(5, 1, 8, B.Antorcha);
      break;
    }
    case 'mazmorra': {
      for (let lx = 0; lx < 7; lx++) for (let lz = 0; lz < 7; lz++) for (let y = 0; y <= 4; y++) {
        const shell = lx === 0 || lx === 6 || lz === 0 || lz === 6 || y === 0 || y === 4;
        put(lx, y, lz, shell ? (r(lx, y, lz, 51) < 0.4 ? B.AdoquinMusgoso : B.Adoquin) : B.Aire);
      }
      put(3, 1, 3, B.Generador);
      put(1, 1, 3, B.Cofre); put(5, 1, 5, B.Cofre);
      break;
    }
  }
}

// ---------- Botín de los cofres ----------

/** Qué guarda un cofre de una estructura la primera vez que se abre (siempre lo mismo para la misma casilla). */
export function chestLoot(seed: number, x: number, y: number, z: number, under: number, deep: boolean): { id: number; n: number }[] {
  const r = (salt: number) => hash3(x, y, z, seed + 700 + salt);
  // Objeto, cantidad mínima, máxima, probabilidad
  const TABLE: [number, number, number, number][] = under === B.AreniscaCincelada
    ? [[104, 1, 3, 0.4], [103, 2, 7, 0.7], [102, 1, 5, 0.6], [108, 1, 3, 0.5], [138, 2, 6, 0.6], [307, 1, 4, 0.5], [B.TNT, 1, 2, 0.3], [302, 1, 1, 0.12]]
    : deep
      ? [[102, 1, 4, 0.7], [103, 1, 3, 0.4], [104, 1, 2, 0.15], [138, 2, 8, 0.8], [307, 1, 5, 0.6], [140, 1, 4, 0.5], [105, 1, 3, 0.4], [302, 1, 1, 0.08], [174, 1, 1, 0]]
      : [[105, 2, 5, 0.7], [101, 2, 8, 0.6], [102, 1, 3, 0.4], [108, 1, 2, 0.3], [303, 2, 6, 0.4], [I_PUERTA, 1, 2, 0.2], [B.Antorcha, 2, 6, 0.4], [128, 1, 3, 0.3]];
  const out: { id: number; n: number }[] = [];
  TABLE.forEach(([id, a, b, p], i) => { if (r(i) < p) out.push({ id, n: a + Math.floor(r(i + 50) * (b - a + 1)) }); });
  return out;
}
const I_PUERTA = 309;
