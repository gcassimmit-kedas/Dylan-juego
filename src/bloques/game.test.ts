import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, addPlayer, step, place, craft, respawn, MAX_HP, EYE, IDLE, DAY_SECONDS, isNight, type Game, type Player } from './game.ts';
import { World, B } from './voxel.ts';
const W = 96; // zona de pruebas
import { addItem, count, breakTime, toolId, RECIPES, I } from './items.ts';

/** Partida en un mundo plano: piedra hasta la altura 10, un bloque de tierra delante. Sin monstruos. */
function flatGame(): { g: Game; p: Player } {
  const g = newGame(1, () => 0.5);
  const w = World.empty(1);
  for (let x = 0; x < W; x++) for (let z = 0; z < W; z++) for (let y = 0; y <= 10; y++) w.set(x, y, z, B.Piedra);
  g.world = w;
  g.spawnT = Infinity;
  const p = addPlayer(g, 'p1', 'Tú');
  Object.assign(p.body, { x: 20.5, y: 11, z: 20.5, onGround: true, fallFrom: 11 });
  p.invuln = 0;
  return { g, p };
}
const run = (g: Game, secs: number) => { for (let i = 0; i < Math.round(secs * 20); i++) step(g, 1 / 20); };
/** Mirar hacia el bloque (x, y, z) desde los ojos del jugador. */
function lookAt(p: Player, x: number, y: number, z: number, attack = true) {
  const dx = x + 0.5 - p.body.x, dy = y + 0.5 - (p.body.y + EYE), dz = z + 0.5 - p.body.z;
  p.input = { ...IDLE, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), attack };
}

test('se empieza con 10 corazones', () => {
  const { p } = flatGame();
  assert.equal(p.hp, MAX_HP); assert.equal(MAX_HP / 2, 10);
});

test('romper un bloque lleva su tiempo: la tierra a mano, unos 0,75 s', () => {
  const { g, p } = flatGame();
  g.world.set(22, 11, 20, B.Tierra);
  lookAt(p, 22, 11, 20);
  run(g, 0.5);
  assert.equal(g.world.get(22, 11, 20), B.Tierra, 'a medio segundo sigue ahí');
  run(g, 0.4);
  assert.equal(g.world.get(22, 11, 20), B.Aire);
  assert.equal(count(p.inv, B.Tierra), 1, 'va al inventario');
});

test('la piedra a mano tarda mucho y no suelta nada; con pico de madera, rápido y suelta adoquín', () => {
  assert.equal(breakTime(B.Piedra, null), 7.5);
  assert.ok(breakTime(B.Piedra, toolId('pico', 'madera')) < 1.2);
  const { g, p } = flatGame();
  lookAt(p, 22, 10, 20);
  run(g, 8);
  assert.equal(g.world.get(22, 10, 20), B.Aire);
  assert.equal(count(p.inv, B.Adoquin), 0);
  addItem(p.inv, toolId('pico', 'madera'), 1); p.sel = 0;
  lookAt(p, 22, 10, 21);
  run(g, 1.3);
  assert.equal(g.world.get(22, 10, 21), B.Aire);
  assert.equal(count(p.inv, B.Adoquin), 1);
});

test('si cambias de bloque a medias, se empieza de cero', () => {
  const { g, p } = flatGame();
  g.world.set(22, 11, 20, B.Tierra); g.world.set(22, 11, 21, B.Tierra);
  lookAt(p, 22, 11, 20); run(g, 0.5);
  lookAt(p, 22, 11, 21); run(g, 0.5);
  assert.equal(g.world.get(22, 11, 20), B.Tierra);
  assert.equal(g.world.get(22, 11, 21), B.Tierra);
});

test('el diamante solo se saca con pico de hierro', () => {
  const { g, p } = flatGame();
  g.world.set(22, 10, 20, B.Diamante);
  addItem(p.inv, toolId('pico', 'piedra'), 1);
  lookAt(p, 22, 10, 20); run(g, 20);
  assert.equal(count(p.inv, I.Diamante), 0);
  g.world.set(22, 10, 20, B.Diamante);
  p.inv[0] = { id: toolId('pico', 'hierro'), n: 1 };
  run(g, 2);
  assert.equal(count(p.inv, I.Diamante), 1);
});

test('la roca base no se rompe nunca', () => {
  const { g, p } = flatGame();
  g.world.set(22, 10, 20, B.RocaBase);
  lookAt(p, 22, 10, 20); run(g, 30);
  assert.equal(g.world.get(22, 10, 20), B.RocaBase);
});

test('colocar un bloque gasta uno del inventario y queda registrado para los demás', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tablas, 3);
  lookAt(p, 22, 10, 20, false);
  assert.ok(place(g, 'p1'));
  assert.equal(g.world.get(22, 11, 20), B.Tablas);
  assert.equal(count(p.inv, B.Tablas), 2);
  assert.ok(g.changes.length > 0 && g.world.edits.size > 0);
});

test('no se puede colocar un bloque donde estás tú', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tablas, 1);
  lookAt(p, 20, 10, 20, false); // el suelo bajo tus pies: el hueco es donde estás
  assert.equal(place(g, 'p1'), false);
  assert.equal(count(p.inv, B.Tablas), 1);
});

test('crafteo: tablas y palos a mano; el pico necesita una mesa de crafteo cerca', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tronco, 3);
  assert.ok(craft(g, 'p1', 'tablas'));
  assert.ok(craft(g, 'p1', 'tablas'));
  assert.equal(count(p.inv, B.Tablas), 8);
  assert.ok(craft(g, 'p1', 'palos'));
  assert.equal(craft(g, 'p1', 'pico-madera'), false, 'sin mesa no');
  g.world.set(22, 11, 20, B.Mesa);
  assert.ok(craft(g, 'p1', 'pico-madera'));
  assert.equal(count(p.inv, toolId('pico', 'madera')), 1);
  assert.equal(count(p.inv, B.Tablas), 8 - 2 - 3);
});

test('todas las recetas dan objetos que existen', () => {
  for (const r of RECIPES) assert.ok(r.n > 0 && r.needs.length > 0, r.id);
});

test('caer desde alto quita vida; desde 3 bloques, no', () => {
  const { g, p } = flatGame();
  Object.assign(p.body, { y: 14, onGround: false, fallFrom: 14 });
  run(g, 2);
  assert.equal(p.hp, MAX_HP);
  Object.assign(p.body, { y: 21, onGround: false, fallFrom: 21 });
  run(g, 2);
  assert.ok(p.hp < MAX_HP && p.hp > 0, `vida ${p.hp}`);
});

test('se recupera vida poco a poco si no te hacen daño', () => {
  const { g, p } = flatGame();
  p.hp = 10;
  run(g, 12);
  assert.ok(p.hp > 10);
});

test('al morir se reaparece con 10 corazones y se conserva el inventario', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tablas, 5);
  Object.assign(p.body, { y: 60, onGround: false, fallFrom: 60 });
  run(g, 4);
  assert.equal(p.alive, false);
  g.world = (newGame(1)).world;
  respawn(g, 'p1');
  assert.equal(p.alive, true); assert.equal(p.hp, MAX_HP);
  assert.equal(count(p.inv, B.Tablas), 5);
});

test('los monstruos aparecen de noche y atacan a quien está cerca, no a quien está en pausa', () => {
  const { g, p } = flatGame();
  g.time = DAY_SECONDS * 0.75;
  assert.ok(isNight(g));
  g.mobs.push({ id: 900, kind: 'zombi', body: { x: 22.5, y: 11, z: 20.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 20, cd: 0, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  p.away = true;
  run(g, 3);
  assert.equal(p.hp, MAX_HP, 'en pausa no le hacen daño');
  p.away = false;
  run(g, 3);
  assert.ok(p.hp < MAX_HP);
});

test('se puede matar a un monstruo a golpes y una espada pega más que la mano', () => {
  const { g, p } = flatGame();
  g.time = DAY_SECONDS * 0.75;
  const z = { id: 901, kind: 'zombi' as const, body: { x: 22.3, y: 11, z: 20.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 20, cd: 99, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 };
  g.mobs.push(z);
  addItem(p.inv, toolId('espada', 'hierro'), 1);
  for (let i = 0; i < 200 && g.mobs.length; i++) {
    p.input = { ...IDLE, yaw: Math.atan2(z.body.x - p.body.x, z.body.z - p.body.z), pitch: -0.1, attack: true };
    z.cd = 99;
    step(g, 1 / 20);
  }
  assert.equal(g.mobs.length, 0);
});

test('cada jugador aparece en su sitio, no uno dentro del otro', () => {
  const g = newGame(5);
  const a = addPlayer(g, 'a', 'A'), b = addPlayer(g, 'b', 'B');
  assert.ok(Math.hypot(a.body.x - b.body.x, a.body.z - b.body.z) > 1.5);
});

// ---------- Mods ----------
import { verityCommand, walkSpeed, jumpSpeed, MAX_FOOD, WALK as WALK0, type ModId } from './game.ts';
function modGame(mods: ModId[]) {
  const r = flatGame();
  r.g.mods = new Set(mods);
  return r;
}

test('superhéroes: corre más, salta más alto y no se hace daño al caer', () => {
  assert.ok(walkSpeed(['heroes']) > WALK0 * 1.5 && jumpSpeed(['heroes']) > jumpSpeed([]));
  const { g, p } = modGame(['heroes']);
  Object.assign(p.body, { y: 30, onGround: false, fallFrom: 30 });
  run(g, 3);
  assert.equal(p.hp, MAX_HP);
});

test('superhéroes: rompe con superfuerza (la tierra a mano en un tercio del tiempo)', () => {
  const { g, p } = modGame(['heroes']);
  g.world.set(22, 11, 20, B.Tierra);
  lookAt(p, 22, 11, 20); run(g, 0.35);
  assert.equal(g.world.get(22, 11, 20), B.Aire);
});

test('supervivencia extrema: el hambre baja y se come para recuperarla', () => {
  const { g, p } = modGame(['supervivencia']);
  run(g, 60);
  assert.ok(p.food < MAX_FOOD);
  const before = p.food;
  addItem(p.inv, I.Manzana, 1);
  assert.ok(place(g, 'p1'), 'comer');
  assert.equal(p.food, Math.min(MAX_FOOD, before + 4));
  assert.equal(count(p.inv, I.Manzana), 0);
});

test('supervivencia extrema: con hambre no te curas y al morir pierdes el inventario', () => {
  const { g, p } = modGame(['supervivencia']);
  p.food = 2; p.hp = 10;
  run(g, 10);
  assert.ok(p.hp <= 10);
  addItem(p.inv, B.Tablas, 5);
  Object.assign(p.body, { y: 60, onGround: false, fallFrom: 60 });
  run(g, 4);
  assert.equal(p.alive, false);
  assert.equal(count(p.inv, B.Tablas), 0);
});

test('sin el mod de supervivencia, la comida cura un poco', () => {
  const { g, p } = flatGame();
  p.hp = 10;
  addItem(p.inv, I.CarneAsada, 1);
  assert.ok(place(g, 'p1'));
  assert.ok(p.hp > 10);
});

test('terror: la sombra desaparece cuando la miras y no hace daño', () => {
  const { g, p } = modGame(['terror']);
  g.time = DAY_SECONDS * 0.75;
  g.mobs.push({ id: 950, kind: 'sombra', body: { x: 40.5, y: 11, z: 20.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 999, cd: 30, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  p.input = { ...IDLE, yaw: -Math.PI / 2, pitch: 0 }; // mirando hacia el otro lado
  run(g, 2);
  assert.equal(g.mobs.length, 1, 'mientras no la miras, sigue ahí');
  assert.equal(p.hp, MAX_HP);
  p.input = { ...IDLE, yaw: Math.atan2(40.5 - p.body.x, 0), pitch: 0.02 };
  run(g, 0.2);
  assert.equal(g.mobs.length, 0);
});

test('Verity da objetos, cura y cambia la hora; no da objetos que no existen', () => {
  const { g, p } = flatGame();
  assert.ok(verityCommand(g, 'p1', { k: 'dar', id: B.Tablas, n: 10 }));
  assert.equal(count(p.inv, B.Tablas), 10);
  assert.equal(verityCommand(g, 'p1', { k: 'dar', id: 9999, n: 1 }), false);
  assert.ok(verityCommand(g, 'p1', { k: 'dar', id: B.Tablas, n: 5000 }));
  assert.equal(count(p.inv, B.Tablas), 74, 'como mucho 64 de golpe');
  p.hp = 3; verityCommand(g, 'p1', { k: 'curar' }); assert.equal(p.hp, MAX_HP);
  verityCommand(g, 'p1', { k: 'noche' }); assert.ok(isNight(g));
  verityCommand(g, 'p1', { k: 'dia' }); assert.ok(!isNight(g));
});

// ---------- Mesa, horno y cofre ----------
import { useTarget, boxMove, getBox, FURNACE, CHEST_SLOTS } from './game.ts';
import { SMELT_SECONDS } from './items.ts';

function withBlock(b: number) {
  const r = flatGame();
  addItem(r.p.inv, b, 1);
  lookAt(r.p, 22, 10, 20, false);
  assert.ok(place(r.g, 'p1'));
  return r;
}

test('mirar una mesa de crafteo y usarla la abre (y no se coloca nada encima)', () => {
  const { g, p } = withBlock(B.Mesa);
  lookAt(p, 22, 11, 20, false);
  assert.equal(useTarget(g, p)?.what, 'mesa');
  addItem(p.inv, B.Tierra, 1);
  p.sel = p.inv.findIndex((s) => s?.id === B.Tierra);
  assert.equal(place(g, 'p1'), false);
  assert.equal(g.world.get(22, 12, 20), B.Aire);
});

test('el horno funde mineral de hierro con carbón con el tiempo, y se enciende mientras arde', () => {
  const { g, p } = withBlock(B.Horno);
  addItem(p.inv, B.Hierro, 2); addItem(p.inv, I.Carbon, 1);
  const at = (id: number) => p.inv.findIndex((s) => s?.id === id);
  assert.ok(boxMove(g, 'p1', 22, 11, 20, 'put', at(B.Hierro)));
  assert.ok(boxMove(g, 'p1', 22, 11, 20, 'put', at(I.Carbon)));
  const box = getBox(g, 22, 11, 20)!;
  assert.equal(box.slots[FURNACE.IN]?.n, 2);
  run(g, 1);
  assert.equal(g.world.get(22, 11, 20), B.HornoEncendido);
  run(g, SMELT_SECONDS);
  assert.equal(box.slots[FURNACE.OUT]?.id, I.LingoteHierro);
  run(g, SMELT_SECONDS);
  assert.equal(box.slots[FURNACE.OUT]?.n, 2);
  assert.ok(boxMove(g, 'p1', 22, 11, 20, 'take', FURNACE.OUT));
  assert.equal(count(p.inv, I.LingoteHierro), 2);
  run(g, 90);
  assert.equal(g.world.get(22, 11, 20), B.Horno, 'sin combustible se apaga');
});

test('al horno solo entran cosas que se funden o que arden, cada una en su sitio', () => {
  const { g, p } = withBlock(B.Horno);
  addItem(p.inv, B.Tierra, 1); addItem(p.inv, B.Tablas, 4);
  assert.equal(boxMove(g, 'p1', 22, 11, 20, 'put', p.inv.findIndex((s) => s?.id === B.Tierra)), false);
  assert.ok(boxMove(g, 'p1', 22, 11, 20, 'put', p.inv.findIndex((s) => s?.id === B.Tablas)));
  assert.equal(getBox(g, 22, 11, 20)!.slots[FURNACE.FUEL]?.id, B.Tablas);
});

test('el cofre guarda cosas y al romperlo te devuelve todo', () => {
  const { g, p } = withBlock(B.Cofre);
  assert.equal(getBox(g, 22, 11, 20)!.slots.length, CHEST_SLOTS);
  addItem(p.inv, B.Tablas, 30);
  assert.ok(boxMove(g, 'p1', 22, 11, 20, 'put', p.inv.findIndex((s) => s?.id === B.Tablas)));
  assert.equal(count(p.inv, B.Tablas), 0);
  addItem(p.inv, toolId('hacha', 'piedra'), 1); p.sel = p.inv.findIndex((s) => s !== null);
  lookAt(p, 22, 11, 20); run(g, 3);
  assert.equal(g.world.get(22, 11, 20), B.Aire);
  assert.equal(count(p.inv, B.Tablas), 30);
  assert.equal(count(p.inv, B.Cofre), 1);
});

test('no se puede usar un horno desde lejos (lo comprueba el servidor)', () => {
  const { g, p } = withBlock(B.Horno);
  addItem(p.inv, B.Hierro, 1);
  p.body.x = 40;
  assert.equal(boxMove(g, 'p1', 22, 11, 20, 'put', p.inv.findIndex((s) => s?.id === B.Hierro)), false);
});

/** Una cueva grande y oscura (techo de piedra) alrededor del jugador, con azar de verdad para los monstruos. */
function caveGame(time: number) {
  const { g, p } = flatGame();
  let s = 7; g.rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let x = 0; x < W; x++) for (let z = 0; z < W; z++) g.world.set(x, 14, z, B.Piedra);
  g.time = time; g.spawnT = 0;
  return { g, p };
}
test('de noche aparecen monstruos en la cueva (control)', () => {
  const { g } = caveGame(DAY_SECONDS * 0.6);
  let visto = false;
  for (let i = 0; i < 20 * 20 && !visto; i++) { step(g, 1 / 20); visto = g.mobs.length > 0; }
  assert.ok(visto);
});
test('de día no aparece ningún monstruo, ni siquiera a oscuras en una cueva', () => {
  const { g } = caveGame(DAY_SECONDS * 0.1);
  let visto = false;
  for (let i = 0; i < 20 * 60; i++) { step(g, 1 / 20); if (g.mobs.length) visto = true; } // un minuto
  assert.ok(!isNight(g));
  assert.equal(visto, false);
});

test('al amanecer desaparecen los monstruos que quedaban', () => {
  const { g } = flatGame();
  g.time = DAY_SECONDS * 0.97; // final de la noche
  assert.ok(isNight(g));
  g.mobs.push({ id: 960, kind: 'zombi', body: { x: 30.5, y: 11, z: 30.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 20, cd: 99, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  g.mobs.push({ id: 961, kind: 'arana', body: { x: 26.5, y: 11, z: 30.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 16, cd: 99, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  for (let i = 0; i < 20 * Math.ceil(DAY_SECONDS * 0.03 + 1); i++) step(g, 1 / 20);
  assert.ok(!isNight(g));
  assert.equal(g.mobs.length, 0);
});

// ---------- Cuadrícula de crafteo, armaduras, arco, animales y modo creativo ----------
import { gridPut, gridCraft, gridFill, gridTake, gridResult, setGridSize, armorEquip, armorTake, creativeGive, creativeTrash, isAnimal, type Mob } from './game.ts';
import { I as It, armorId, toolId as tId, count as countInv } from './items.ts';

test('cuadrícula 2 x 2: se colocan tablas una a una y sale la mesa de crafteo', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tablas, 4);
  for (const cell of [0, 1, 3, 4]) assert.ok(gridPut(g, 'p1', 0, cell));
  assert.equal(gridResult(p)?.out, B.Mesa);
  assert.ok(gridCraft(g, 'p1'));
  assert.equal(countInv(p.inv, B.Mesa), 1);
  assert.ok(p.grid.every((s) => s === null), 'se gastó lo de la cuadrícula');
});

test('cuadrícula: en el inventario no se puede usar la de 3 x 3 sin mesa cerca', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Adoquin, 3); addItem(p.inv, It.Palo, 2);
  assert.equal(setGridSize(g, 'p1', 3), false);
  assert.equal(gridPut(g, 'p1', 0, 2), false, 'la casilla 2 es de la fila de 3');
  assert.equal(gridFill(g, 'p1', 'pico-piedra'), 'Necesitas la mesa de crafteo');
  g.world.set(21, 11, 20, B.Mesa);
  assert.ok(setGridSize(g, 'p1', 3));
  assert.equal(gridFill(g, 'p1', 'pico-piedra'), null);
  assert.ok(gridCraft(g, 'p1'));
  assert.equal(countInv(p.inv, tId('pico', 'piedra')), 1);
});

test('libro de recetas: si faltan materiales no se mueve nada; sacar devuelve todo al inventario', () => {
  const { g, p } = flatGame();
  g.world.set(21, 11, 20, B.Mesa); setGridSize(g, 'p1', 3);
  addItem(p.inv, B.Adoquin, 2);
  assert.equal(gridFill(g, 'p1', 'pico-piedra'), 'Te faltan materiales');
  assert.equal(countInv(p.inv, B.Adoquin), 2);
  gridPut(g, 'p1', 0, 4, true);
  assert.equal(countInv(p.inv, B.Adoquin), 0);
  gridTake(g, 'p1', -1);
  assert.equal(countInv(p.inv, B.Adoquin), 2);
});

test('fabricar todo: con 8 troncos salen 32 tablas de una vez', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tronco, 8);
  gridPut(g, 'p1', 0, 0, true);
  assert.ok(gridCraft(g, 'p1', true));
  assert.equal(countInv(p.inv, B.Tablas), 32);
});

test('armadura: se pone, quita parte del daño y se puede quitar', () => {
  const { g, p } = flatGame();
  g.time = DAY_SECONDS * 0.6;
  addItem(p.inv, armorId('peto', 'diamante'), 1);
  assert.ok(armorEquip(g, 'p1', 0));
  assert.equal(p.armor[1]?.id, armorId('peto', 'diamante'));
  assert.equal(p.inv[0], null);
  // Un zombi pega 3; con peto de diamante (8 puntos, -32 %) quita 2
  g.mobs.push({ id: 970, kind: 'zombi', body: { x: 21.2, y: 11, z: 20.5, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 20, cd: 0, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  for (let i = 0; i < 10 && p.hp === MAX_HP; i++) step(g, 1 / 20);
  assert.equal(MAX_HP - p.hp, 2);
  assert.ok(armorTake(g, 'p1', 1));
  assert.equal(countInv(p.inv, armorId('peto', 'diamante')), 1);
});

const animal = (id: number, kind: 'cerdo' | 'vaca' | 'gallina' | 'oveja', x: number, z: number): Mob =>
  ({ id, kind, body: { x, y: 11, z, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 10, cd: 0, flash: 0, wanderT: 99, wx: 0, wz: 0, burn: 0 });

test('arco: dispara flechas, gasta una por disparo y mata a una vaca, que suelta carne', () => {
  const { g, p } = flatGame();
  g.time = DAY_SECONDS * 0.2;
  addItem(p.inv, It.Arco, 1); addItem(p.inv, It.Flecha, 10);
  const vaca = animal(980, 'vaca', 20.5, 28.5);
  g.mobs.push(vaca);
  for (let i = 0; i < 20 * 8 && vaca.hp > 0; i++) {
    // Apuntar siempre a la vaca (huye al recibir el primer flechazo)
    const dx = vaca.body.x - p.body.x, dz = vaca.body.z - p.body.z, d = Math.hypot(dx, dz);
    p.input = { ...IDLE, yaw: Math.atan2(dx, dz), pitch: Math.atan2(vaca.body.y + 0.7 - (p.body.y + EYE), d) + d * 0.012, attack: true };
    step(g, 1 / 20);
  }
  assert.ok(vaca.hp <= 0, 'la vaca murió');
  assert.ok(countInv(p.inv, It.Flecha) < 10, 'gastó flechas');
  assert.ok(countInv(p.inv, It.FileteCrudo) >= 1);
});

test('animales: no atacan, huyen al golpearlos y de día no desaparecen', () => {
  const { g, p } = flatGame();
  g.time = DAY_SECONDS * 0.2;
  const cerdo = animal(990, 'cerdo', 21.4, 20.5);
  g.mobs.push(cerdo);
  p.input = { ...IDLE, yaw: Math.PI / 2, pitch: Math.atan2(11.45 - (p.body.y + EYE), 0.9), attack: true };
  step(g, 1 / 20);
  assert.ok(cerdo.hp < 10 && (cerdo.panic ?? 0) > 0, 'le dio y huye');
  p.input = { ...IDLE };
  const x0 = cerdo.body.x;
  run(g, 2);
  assert.ok(Math.hypot(cerdo.body.x - x0, cerdo.body.z - 20.5) > 1.5, 'se alejó corriendo');
  assert.equal(p.hp, MAX_HP);
  assert.ok(g.mobs.includes(cerdo));
  assert.ok(isAnimal(cerdo.kind));
});

test('animales: aparecen de día sobre la hierba', () => {
  const { g } = flatGame();
  for (let x = 0; x < 96; x++) for (let z = 0; z < 96; z++) g.world.set(x, 10, z, B.Hierba);
  let s = 3; g.rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  g.time = DAY_SECONDS * 0.1; g.spawnT = 0;
  for (let i = 0; i < 20 * 40 && !g.mobs.length; i++) step(g, 1 / 20);
  assert.ok(g.mobs.length > 0 && g.mobs.every((m) => isAnimal(m.kind)));
});

test('modo creativo: no hay daño, nada se gasta, se rompe al instante, se vuela y se coge cualquier cosa', () => {
  const { g, p } = flatGame();
  g.mods.add('creativo');
  assert.equal(creativeGive(g, 'p1', It.Huevo), true);
  assert.equal(countInv(p.inv, It.Huevo), 64);
  assert.ok(creativeTrash(g, 'p1', 0));
  creativeGive(g, 'p1', B.Ladrillos);
  p.input = { ...IDLE, yaw: 0, pitch: -0.9 };
  assert.ok(place(g, 'p1'));
  assert.equal(countInv(p.inv, B.Ladrillos), 64, 'no se gasta');
  // Romper: al instante
  p.input = { ...IDLE, yaw: 0, pitch: -0.9, attack: true };
  for (let i = 0; i < 4; i++) step(g, 1 / 20); // 0,2 s
  assert.ok(g.changes.some(([, b]) => b === B.Aire));
  // Volar: sube y no cae
  p.input = { ...IDLE, fly: true, jump: true };
  const y0 = p.body.y;
  run(g, 1);
  assert.ok(p.body.y > y0 + 4, `subió de ${y0} a ${p.body.y}`);
  p.input = { ...IDLE, fly: true };
  const y1 = p.body.y; run(g, 1);
  assert.ok(Math.abs(p.body.y - y1) < 0.01, 'se queda en el aire');
  // Sin daño
  g.mobs.push({ id: 995, kind: 'zombi', body: { x: p.body.x + 0.6, y: p.body.y, z: p.body.z, vx: 0, vy: 0, vz: 0, onGround: true, fallFrom: 11 }, yaw: 0, hp: 20, cd: 0, flash: 0, wanderT: 0, wx: 0, wz: 0, burn: 0 });
  g.time = DAY_SECONDS * 0.6; run(g, 2);
  assert.equal(p.hp, MAX_HP);
});

test('fuera del modo creativo no se pueden coger objetos gratis ni volar', () => {
  const { g, p } = flatGame();
  assert.equal(creativeGive(g, 'p1', B.Diamante), false);
  p.input = { ...IDLE, fly: true, jump: true };
  run(g, 1);
  assert.ok(p.body.y < 13, 'no vuela');
});

test('huevo de generación: aparece el ser donde se apunta', () => {
  const { g, p } = flatGame();
  g.mods.add('creativo'); g.time = DAY_SECONDS * 0.2;
  creativeGive(g, 'p1', It.Huevo + 1); // vaca
  p.input = { ...IDLE, yaw: 0, pitch: -0.6 };
  assert.ok(place(g, 'p1'));
  assert.equal(g.mobs.length, 1);
  assert.equal(g.mobs[0].kind, 'vaca');
});

test('fabricar todo después de colocar con el libro: rellena la cuadrícula desde el inventario', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tronco, 3);
  assert.equal(gridFill(g, 'p1', 'tablas'), null);
  assert.ok(gridCraft(g, 'p1', true));
  assert.equal(countInv(p.inv, B.Tablas), 12);
  assert.equal(countInv(p.inv, B.Tronco), 0);
  assert.ok(p.grid.every((s) => s === null));
});

// ---------- Soltar objetos ----------
import { dropItem, DROP_PICK_DELAY } from './game.ts';

test('soltar: la Q tira uno de lo que llevas en la mano y queda en el suelo', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Tablas, 5);
  p.yaw = 0; p.pitch = 0;
  assert.ok(dropItem(g, 'p1'));
  assert.equal(countInv(p.inv, B.Tablas), 4);
  assert.equal(g.drops.length, 1);
  run(g, DROP_PICK_DELAY * 0.6);
  assert.equal(countInv(p.inv, B.Tablas), 4, 'quien lo tira no lo recoge enseguida');
  assert.ok(g.drops[0].body.onGround, 'cae al suelo');
  assert.ok(g.drops[0].body.z > p.body.z + 0.5, 'sale hacia delante');
});

test('soltar todo: con todo el montón; otro jugador lo recoge al pasar por encima', () => {
  const { g, p } = flatGame();
  addItem(p.inv, B.Adoquin, 20);
  p.yaw = 0; p.pitch = 0;
  assert.ok(dropItem(g, 'p1', true));
  assert.equal(p.inv[0], null);
  run(g, 1);
  const q = addPlayer(g, 'p2', 'Otro');
  const d = g.drops[0];
  Object.assign(q.body, { x: d.body.x, y: 11, z: d.body.z, onGround: true });
  run(g, 0.2);
  assert.equal(countInv(q.inv, B.Adoquin), 20);
  assert.equal(g.drops.length, 0);
});

test('soltar: quien lo tiró lo vuelve a coger pasado un momento', () => {
  const { g, p } = flatGame();
  addItem(p.inv, I.Diamante, 1);
  p.yaw = 0; p.pitch = 0;
  dropItem(g, 'p1');
  run(g, DROP_PICK_DELAY + 0.5);
  const d = g.drops[0];
  Object.assign(p.body, { x: d.body.x, z: d.body.z });
  run(g, 0.2);
  assert.equal(countInv(p.inv, I.Diamante), 1);
  assert.equal(dropItem(g, 'p1', false, 5), false, 'una casilla vacía no suelta nada');
});

test('creativo: coger un objeto lo pone en la barra rápida y lo elige; si ya está, solo lo elige', () => {
  const { g, p } = flatGame();
  g.mods.add('creativo');
  addItem(p.inv, B.Tierra, 1); // casilla 0 ocupada
  assert.ok(creativeGive(g, 'p1', B.Ladrillos));
  assert.equal(p.inv[1]?.id, B.Ladrillos); assert.equal(p.sel, 1);
  p.sel = 0;
  assert.ok(creativeGive(g, 'p1', B.Ladrillos));
  assert.equal(p.sel, 1); assert.equal(countInv(p.inv, B.Ladrillos), 64, 'no se duplica');
  for (let i = 2; i < 9; i++) p.inv[i] = { id: B.Piedra, n: 1 };
  p.sel = 4;
  assert.ok(creativeGive(g, 'p1', I.Diamante));
  assert.equal(p.inv[4]?.id, I.Diamante, 'con la barra llena, sustituye la de la mano');
});

// ---------- Primera tanda de objetos nuevos ----------
import { TNT_FUSE, movePlayer } from './game.ts';
import { dropOf, ITEMS as ITM } from './items.ts';
import { BLOCKS as BLK, generateChunk as genChunk, H as HH, CHUNK as CK } from './voxel.ts';
const holdNew = (p: Player, id: number, n = 1) => { p.inv.fill(null); addItem(p.inv, id, n); p.sel = 0; };

test('TNT: el mechero la enciende, a los 3 s explota, abre un hoyo y daña a quien está cerca', () => {
  const { g, p } = flatGame();
  g.world.set(24, 11, 20, B.TNT);
  g.world.set(24, 9, 20, B.Obsidiana); // la obsidiana aguanta
  holdNew(p, It.Mechero);
  lookAt(p, 24, 11, 20, false);
  assert.ok(place(g, 'p1'));
  assert.equal(g.world.get(24, 11, 20), B.TNTEncendida);
  run(g, TNT_FUSE - 0.5);
  assert.equal(g.world.get(24, 10, 20), B.Piedra, 'antes de tiempo no pasa nada');
  run(g, 0.7);
  assert.equal(g.world.get(24, 11, 20), B.Aire);
  assert.equal(g.world.get(24, 10, 20), B.Aire, 'rompe la piedra de debajo');
  assert.equal(g.world.get(24, 9, 20), B.Obsidiana);
  assert.ok(p.hp < MAX_HP, 'hace daño de cerca');
  assert.equal(countInv(p.inv, It.Mechero), 1, 'el mechero no se gasta');
});

test('TNT: una explosión enciende la TNT de al lado (reacción en cadena)', () => {
  const { g, p } = flatGame();
  p.body.x = 60.5; // lejos
  g.world.set(24, 11, 20, B.TNT); g.world.set(26, 11, 20, B.TNT); g.world.set(32, 11, 20, B.TNT);
  holdNew(p, It.Mechero);
  Object.assign(p.body, { x: 22.5 });
  lookAt(p, 24, 11, 20, false);
  assert.ok(place(g, 'p1'));
  Object.assign(p.body, { x: 60.5 });
  run(g, TNT_FUSE + 1.5);
  assert.equal(g.world.get(26, 11, 20), B.Aire, 'la de al lado también estalla');
  assert.equal(g.world.get(32, 11, 20), B.TNT, 'la lejana sigue entera');
});

test('mechero: sin TNT delante no hace nada', () => {
  const { g, p } = flatGame();
  holdNew(p, It.Mechero);
  lookAt(p, 22, 10, 20, false);
  assert.equal(place(g, 'p1'), false);
  assert.equal(g.world.get(22, 10, 20), B.Piedra);
});

test('sopa de setas: alimenta y deja el cuenco; manzana dorada cura cuatro corazones', () => {
  const { g, p } = flatGame();
  p.hp = 4;
  holdNew(p, It.SopaSetas);
  assert.ok(place(g, 'p1'));
  assert.equal(countInv(p.inv, It.SopaSetas), 0);
  assert.equal(countInv(p.inv, It.Cuenco), 1);
  p.hp = 4;
  holdNew(p, It.ManzanaDorada);
  assert.ok(place(g, 'p1'));
  assert.ok(p.hp >= 12, `cura mucho (${p.hp})`);
});

test('tijeras: cortan hojas al momento y se guardan enteras; la telaraña suelta cuerda', () => {
  const tij = It.Tijeras;
  assert.ok(breakTime(B.Hojas, tij) < 0.3);
  assert.equal(dropOf(B.Hojas, tij), B.Hojas);
  assert.equal(dropOf(B.Hojas, null), null);
  assert.equal(dropOf(B.Telarana, null), It.Cuerda);
  assert.equal(dropOf(B.Telarana, tij), B.Telarana);
  assert.ok(breakTime(B.Telarana, tId('espada', 'hierro')) < breakTime(B.Telarana, null), 'la espada corta la telaraña antes');
});

test('lapislázuli: con pico de piedra suelta varios de golpe', () => {
  const { g, p } = flatGame();
  g.world.set(22, 11, 20, B.Lapislazuli);
  holdNew(p, tId('pico', 'piedra'));
  lookAt(p, 22, 11, 20);
  run(g, 3);
  assert.equal(g.world.get(22, 11, 20), B.Aire);
  assert.ok(countInv(p.inv, It.Lapislazuli) >= 3);
});

test('obsidiana: solo la mina un pico de diamante', () => {
  assert.equal(dropOf(B.Obsidiana, tId('pico', 'hierro')), null);
  assert.equal(dropOf(B.Obsidiana, tId('pico', 'diamante')), B.Obsidiana);
});

test('telaraña: quien está dentro anda muy despacio', () => {
  const { g, p } = flatGame();
  const go = () => { const x0 = p.body.x; for (let i = 0; i < 20; i++) movePlayer(g, p, { ...IDLE, mx: 1, mz: 0, yaw: 0 }, 1 / 20); return Math.abs(p.body.x - x0); };
  const free = go();
  Object.assign(p.body, { x: 20.5, z: 20.5 });
  for (let x = 18; x < 26; x++) g.world.set(x, 11, 20, B.Telarana);
  const web = go();
  assert.ok(web < free * 0.4, `libre ${free.toFixed(2)}, en telaraña ${web.toFixed(2)}`);
});

test('caña de azúcar: se pone sobre arena y se apila; las setas en cualquier suelo', () => {
  const { g, p } = flatGame();
  g.world.set(22, 10, 20, B.Arena);
  holdNew(p, B.Cana, 3);
  lookAt(p, 22, 10, 20, false);
  assert.ok(place(g, 'p1'));
  assert.equal(g.world.get(22, 11, 20), B.Cana);
  Object.assign(p.body, { x: 22.5, z: 21.5 }); // justo al lado, para apuntar a la parte de arriba
  lookAt(p, 22, 11, 20, false);
  assert.ok(place(g, 'p1'));
  assert.equal(g.world.get(22, 12, 20), B.Cana);
  holdNew(p, B.SetaRoja);
  lookAt(p, 21, 10, 21, false);
  assert.ok(place(g, 'p1'));
  assert.equal(g.world.get(21, 11, 21), B.SetaRoja, 'sobre la piedra');
});

test('bloques nuevos: tienen número de bloque (menos de 100 o desde 200) y los huecos no son objetos', () => {
  for (let id = 100; id < 200; id++) assert.equal(ITM.get(id)?.block, undefined, `el ${id} no es un bloque`);
  for (const id of [B.TNT, B.PiedraLuminosa, B.Telarana, B.Calabaza]) assert.equal(ITM.get(id)?.block, id);
  assert.equal(ITM.get(B.TNTEncendida), undefined, 'la TNT encendida no se coge');
  assert.ok(ITM.get(B.Generador)?.creativeOnly);
  assert.ok(BLK.length <= 256, 'caben en un byte');
});

test('generación: aparecen setas, calabazas o cañas, telarañas, lapislázuli y obsidiana', () => {
  const seen = new Set<number>();
  for (let cx = -6; cx < 6; cx++) for (let cz = -6; cz < 6; cz++) { const c = genChunk(4242, cx, cz); for (let i = 0; i < c.length; i++) seen.add(c[i]); }
  for (const b of [B.SetaRoja, B.SetaMarron, B.Telarana, B.Lapislazuli, B.Obsidiana]) assert.ok(seen.has(b), `${BLK[b].name}`);
  assert.ok(seen.has(B.Calabaza) || seen.has(B.Cana), 'plantas de llanura o desierto');
  void HH; void CK;
});

test('recetas nuevas: TNT, mechero, libro, librería, sopa y manzana dorada se pueden fabricar', () => {
  for (const id of ['tnt', 'mechero', 'libro', 'libreria', 'sopa-setas', 'manzana-dorada', 'papel', 'tijeras', 'farol-calabaza', 'cuencos'])
    assert.ok(RECIPES.some((r) => r.id === id), id);
});

// ---------- Barreras, telaraña, cuevas profundas y mod Ultra realista ----------
import { explode, MODS as MODS2, isMod as isMod2 } from './game.ts';
import { INVISIBLE } from './voxel.ts';

test('barrera: fuera del creativo no se rompe ni con TNT; en creativo, sí', () => {
  const { g, p } = flatGame();
  g.world.set(22, 11, 20, B.Barrera);
  holdNew(p, tId('pico', 'diamante'));
  lookAt(p, 22, 11, 20);
  run(g, 10);
  assert.equal(g.world.get(22, 11, 20), B.Barrera, 'ni con pico de diamante');
  explode(g, 23, 11, 20, null);
  assert.equal(g.world.get(22, 11, 20), B.Barrera, 'aguanta la explosión');
  g.mods.add('creativo');
  p.mine = null;
  run(g, 0.4);
  assert.equal(g.world.get(22, 11, 20), B.Aire, 'en creativo se quita');
  assert.ok(INVISIBLE.has(B.Barrera), 'no se dibuja');
  assert.ok(ITM.get(B.Barrera)?.creativeOnly, 'solo en creativo');
});

test('barrera: es sólida, no se puede atravesar', () => {
  const { g, p } = flatGame();
  for (let y = 11; y < 14; y++) for (let z = 18; z < 24; z++) g.world.set(22, y, z, B.Barrera);
  for (let i = 0; i < 40; i++) movePlayer(g, p, { ...IDLE, mx: 1, mz: 0, yaw: 0 }, 1 / 20);
  assert.ok(p.body.x < 22, `se queda delante (${p.body.x.toFixed(2)})`);
});

test('telaraña: dentro no se salta y se cae despacio', () => {
  const { g, p } = flatGame();
  g.world.set(20, 11, 20, B.Telarana); g.world.set(20, 12, 20, B.Telarana);
  movePlayer(g, p, { ...IDLE, jump: true }, 1 / 20);
  assert.ok(p.body.vy <= 0.8, 'no salta');
  Object.assign(p.body, { y: 30, vy: -10, onGround: false });
  for (let y = 25; y < 32; y++) g.world.set(20, y, 20, B.Telarana);
  movePlayer(g, p, { ...IDLE }, 1 / 20);
  assert.ok(p.body.vy >= -1.5, `cae despacio (${p.body.vy.toFixed(2)})`);
});

test('cuevas profundas: pizarra profunda en el fondo, cavernas grandes y barrancos', () => {
  let deep = 0, airLow = 0, total = 0, ravine = 0;
  for (let cx = -8; cx < 8; cx++) for (let cz = -8; cz < 8; cz++) {
    const c = genChunk(777, cx, cz);
    for (let lx = 0; lx < CK; lx++) for (let lz = 0; lz < CK; lz++) {
      let airCol = 0;
      for (let y = 1; y < HH; y++) {
        const b = c[(y * CK + lz) * CK + lx];
        if (y < 13) { total++; if (b === B.PizarraProfunda) deep++; }
        if (y > 4 && y < 30 && b === B.Aire) airLow++;
        if (y >= 10 && y < 40 && b === B.Aire) airCol++;
      }
      if (airCol >= 28) ravine++;
    }
  }
  assert.ok(deep / total > 0.5, `pizarra abajo (${(deep / total).toFixed(2)})`);
  assert.ok(airLow > 4000, `cavernas hondas (${airLow} huecos)`);
  assert.ok(ravine > 0, 'algún barranco que baja mucho');
});

test('mod Ultra realista: existe y se acepta', () => {
  assert.ok(MODS2.includes('realista'));
  assert.ok(isMod2('realista'));
});

// ---------- Puertas y volcanita ----------
import { isDoor, doorInfo } from './voxel.ts';
import { armorReduce, SMELT as SMELT2 } from './items.ts';

test('puerta: se pone de dos de alto, se abre y se cierra, y se rompe entera', () => {
  const { g, p } = flatGame();
  holdNew(p, It.Puerta, 2);
  lookAt(p, 22, 10, 20, false);
  assert.ok(place(g, 'p1'));
  const lo = g.world.get(22, 11, 20), up = g.world.get(22, 12, 20);
  assert.ok(isDoor(lo) && isDoor(up) && !doorInfo(lo).upper && doorInfo(up).upper);
  assert.equal(countInv(p.inv, It.Puerta), 1);
  // Cerrada no se pasa
  for (let i = 0; i < 40; i++) movePlayer(g, p, { ...IDLE, mx: 1, mz: 0, yaw: 0 }, 1 / 20);
  assert.ok(p.body.x < 22, 'cerrada para el paso');
  Object.assign(p.body, { x: 20.5, z: 20.5 });
  lookAt(p, 22, 11, 20, false);
  assert.ok(place(g, 'p1'), 'se abre');
  assert.ok(doorInfo(g.world.get(22, 11, 20)).open && doorInfo(g.world.get(22, 12, 20)).open, 'las dos mitades');
  for (let i = 0; i < 60; i++) movePlayer(g, p, { ...IDLE, mx: 1, mz: 0, yaw: 0 }, 1 / 20);
  assert.ok(p.body.x > 22.5, `abierta se pasa (${p.body.x.toFixed(2)})`);
  Object.assign(p.body, { x: 20.5, z: 20.5 });
  lookAt(p, 22, 12, 20, false);
  assert.ok(place(g, 'p1'), 'se cierra desde la mitad de arriba');
  assert.ok(!doorInfo(g.world.get(22, 11, 20)).open);
  holdNew(p, tId('hacha', 'hierro'));
  lookAt(p, 22, 12, 20);
  run(g, 2);
  assert.equal(g.world.get(22, 11, 20), B.Aire); assert.equal(g.world.get(22, 12, 20), B.Aire);
  assert.equal(countInv(p.inv, It.Puerta), 1, 'suelta una sola puerta');
  assert.equal(ITM.get(B.Puerta), undefined, 'los bloques de la puerta no se cogen sueltos');
});

test('volcanita: el mineral solo lo mina el diamante, se funde en fragmentos y mejora lo de diamante', () => {
  assert.equal(dropOf(B.MineralVolcanita, tId('pico', 'hierro')), null);
  assert.equal(dropOf(B.MineralVolcanita, tId('pico', 'diamante')), B.MineralVolcanita);
  assert.equal(SMELT2[B.MineralVolcanita], It.FragmentoVolcanita);
  for (const id of ['lingote-volcanita', 'pico-volcanita', 'espada-volcanita', 'peto-volcanita', 'bloque-volcanita', 'puertas'])
    assert.ok(RECIPES.some((r) => r.id === id), id);
  const pv = ITM.get(tId('pico', 'volcanita'))!.tool!, pd = ITM.get(tId('pico', 'diamante'))!.tool!;
  assert.ok(pv.speed > pd.speed && pv.tier > pd.tier, 'mejor que el diamante');
  const full = (mat: 'diamante' | 'volcanita') => (['casco', 'peto', 'perneras', 'botas'] as const).map((pc) => ({ id: armorId(pc, mat), n: 1 }));
  assert.ok(armorReduce(10, full('volcanita')) < armorReduce(10, full('diamante')), 'la armadura protege más');
});

test('volcanita: aparece muy abajo, en lo más hondo', () => {
  let n = 0, high = 0;
  for (let cx = -8; cx < 8; cx++) for (let cz = -8; cz < 8; cz++) {
    const c = genChunk(31337, cx, cz);
    for (let i = 0; i < c.length; i++) if (c[i] === B.MineralVolcanita) { n++; if (Math.floor(i / (CK * CK)) > 13) high++; }
  }
  assert.ok(n > 0, 'hay volcanita');
  assert.equal(high, 0, 'solo en lo más hondo');
});

// ---------- Aldeas, estructuras y aldeanos ----------
import { villageInCell, villagesNear, chestLoot } from './estructuras.ts';
import { trade, TRADES, villagerProf, getBox as getBox2 } from './game.ts';
import { World as W2, generate as gen2 } from './voxel.ts';

test('aldeas: cerca del centro suele haber una, con pozo, puestos de los cuatro oficios, casas y caminos', () => {
  const seed = 20271;
  const v = villageInCell(0, 0, seed);
  assert.ok(v, 'hay aldea');
  const kinds = v!.parts.map((p) => p.kind);
  assert.ok(kinds.includes('pozo') && kinds.includes('casa') && kinds.filter((k) => k === 'puesto').length >= 4);
  assert.deepEqual([...new Set(v!.parts.filter((p) => p.kind === 'puesto').map((p) => p.prof))].sort(), [0, 1, 2, 3]);
  const w = gen2(seed);
  let doors = 0, wool = 0, path = 0, chests = 0;
  for (let x = v!.x - 30; x < v!.x + 30; x++) for (let z = v!.z - 30; z < v!.z + 30; z++) for (let y = v!.y - 6; y < v!.y + 14; y++) {
    const b = w.get(x, y, z);
    if (isDoor(b)) doors++; if (b >= B.Lana && b < B.Lana + 16) wool++; if (b === B.Grava) path++; if (b === B.Cofre) chests++;
  }
  assert.ok(doors >= 6, `puertas (${doors})`); assert.ok(wool > 20, `toldos (${wool})`); assert.ok(path > 30, `caminos (${path})`); assert.ok(chests >= 4, `cofres (${chests})`);
  assert.equal(villagesNear(v!.x, v!.z, 10, seed).length, 1);
});

test('estructuras: mazmorras con generador y templos o torres en el mundo', () => {
  const w = gen2(4242);
  let gens = 0, cincel = 0, bricks = 0;
  for (let cx = -10; cx < 10; cx++) for (let cz = -10; cz < 10; cz++) {
    const c = w.chunkData(cx, cz);
    for (const b of c) { if (b === B.Generador) gens++; if (b === B.AreniscaCincelada) cincel++; if (b === B.LadrillosAgrietados) bricks++; }
  }
  assert.ok(gens > 3, `mazmorras (${gens})`);
  assert.ok(cincel > 0 || bricks > 0, 'algún templo o torre');
});

test('cofres de estructuras: traen botín la primera vez y siempre el mismo', () => {
  const a = chestLoot(5, 10, 30, 10, B.Adoquin, true), b = chestLoot(5, 10, 30, 10, B.Adoquin, true);
  assert.deepEqual(a, b);
  let total = 0;
  for (let i = 0; i < 40; i++) total += chestLoot(5, i, 30, 7, B.Adoquin, true).length;
  assert.ok(total > 40, 'casi siempre hay algo');
  const { g } = flatGame();
  g.world.set(25, 11, 25, B.Cofre);
  const box = getBox2(g, 25, 11, 25)!;
  assert.equal(box.slots.filter(Boolean).length, chestLoot(g.seed, 25, 11, 25, B.Piedra, false).length);
});

test('aldeanos: aparecen en su aldea, no atacan, no se van de día y comercian con esmeraldas', () => {
  const seed = 20271;
  const v = villageInCell(0, 0, seed)!;
  const g = newGame(seed, () => 0.4);
  g.spawnT = 0;
  const p = addPlayer(g, 'p1', 'Tú');
  const y = g.world.top(v.x + 3, v.z + 3);
  Object.assign(p.body, { x: v.x + 3.5, y: y + 1, z: v.z + 3.5, onGround: true });
  g.time = 60; // de día
  run(g, 30);
  const vs = g.mobs.filter((m) => m.kind === 'aldeano');
  assert.ok(vs.length >= 4, `aldeanos (${vs.length})`);
  assert.equal(p.hp, MAX_HP, 'no hacen daño');
  // Comerciar: el granjero compra calabazas por esmeraldas
  const m = vs[0];
  Object.assign(p.body, { x: m.body.x + 1, y: m.body.y, z: m.body.z });
  const prof = villagerProf(m.id), t = TRADES[prof][0];
  p.inv.fill(null); addItem(p.inv, t.give[0], t.give[1]);
  assert.ok(trade(g, 'p1', m.id, 0));
  assert.equal(countInv(p.inv, t.give[0]), 0); assert.equal(countInv(p.inv, t.get[0]), t.get[1]);
  assert.equal(trade(g, 'p1', m.id, 0), false, 'sin lo que pide, no hay trato');
  Object.assign(p.body, { x: m.body.x + 30 });
  addItem(p.inv, t.give[0], t.give[1]);
  assert.equal(trade(g, 'p1', m.id, 0), false, 'de lejos, no');
});

test('comercio: todos los tratos usan objetos que existen', () => {
  for (const list of TRADES) for (const t of list) { assert.ok(ITM.has(t.give[0]), `${t.give[0]}`); assert.ok(ITM.has(t.get[0]), `${t.get[0]}`); }
  void W2;
});
