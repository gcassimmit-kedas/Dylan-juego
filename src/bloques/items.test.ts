import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, SMELT, ITEMS, I, matchGrid, recipeLayout, toolId, armorId, armorReduce, breakTime, recipeById } from './items.ts';
import { BLOCKS, B, COLORES } from './voxel.ts';

test('recetas: unas 150 entre la cuadrícula y el horno', () => {
  const total = RECIPES.length + Object.keys(SMELT).length;
  assert.ok(total >= 140 && total <= 170, `hay ${total}`);
  assert.equal(new Set(RECIPES.map((r) => r.id)).size, RECIPES.length, 'ids repetidos');
});

test('recetas: todo lo que usan y dan existe, y ningún objeto pisa a un bloque', () => {
  for (const r of RECIPES) {
    assert.ok(ITEMS.has(r.out), `${r.id}: no existe lo que da (${r.out})`);
    for (const [id] of r.needs) assert.ok(ITEMS.has(id), `${r.id}: no existe el material ${id}`);
  }
  for (const [a, b] of Object.entries(SMELT)) { assert.ok(ITEMS.has(Number(a))); assert.ok(ITEMS.has(b!)); }
  // Los bloques van del 0 al 99 y del 200 al 255: del 100 al 199 son objetos (los huecos no tienen nombre)
  assert.ok(BLOCKS.length <= 256, 'los bloques caben en un byte');
  for (let id = 100; id < 200; id++) assert.equal(BLOCKS[id].name, '', `el ${id} es de los objetos`);
  const items = [...ITEMS.keys()].filter((id) => id >= 100);
  assert.equal(new Set(items).size, items.length);
});

test('recetas: cada una se reconoce en la cuadrícula tal como la coloca el libro de recetas, y solo esa', () => {
  for (const r of RECIPES) {
    const m = matchGrid(recipeLayout(r));
    assert.equal(m?.id, r.id, `${r.id} se reconoce como ${m?.id}`);
  }
});

test('recetas: se pueden poner en cualquier sitio de la cuadrícula y dadas la vuelta', () => {
  const g: (number | null)[] = Array(9).fill(null);
  // Hacha dada la vuelta, en la esquina de abajo a la derecha
  g[1] = B.Tablas; g[2] = B.Tablas; g[4] = I.Palo; g[5] = B.Tablas; g[7] = I.Palo;
  assert.equal(matchGrid(g)?.id, 'hacha-madera');
  const p: (number | null)[] = Array(9).fill(null); p[5] = B.Tablas; p[8] = B.Tablas;
  assert.equal(matchGrid(p)?.id, 'palos');
  const e: (number | null)[] = Array(9).fill(null); e[4] = I.Palo;
  assert.equal(matchGrid(e), null);
});

test('recetas: las de 3 x 3 piden la mesa y las de 2 x 2 se hacen en el inventario', () => {
  assert.equal(recipeById.get('mesa')!.station, 'mano');
  assert.equal(recipeById.get('palos')!.station, 'mano');
  assert.equal(recipeById.get('pico-hierro')!.station, 'mesa');
  assert.equal(recipeById.get('peto-diamante')!.station, 'mesa');
  assert.equal(recipeById.get('botas-cuero')!.station, 'mesa'); // tres de ancho
  assert.equal(recipeById.get('antorchas')!.station, 'mano');
});

test('objetos: armaduras, herramientas de oro, tintes y huevos', () => {
  assert.equal(ITEMS.get(armorId('peto', 'diamante'))?.name, 'Peto de diamante');
  assert.equal(ITEMS.get(toolId('pico', 'oro'))?.name, 'Pico de oro');
  assert.equal(ITEMS.get(I.Tinte + 14)?.name, 'Tinte rojo');
  assert.ok(ITEMS.get(I.Huevo)?.creativeOnly);
  assert.ok(!RECIPES.some((r) => ITEMS.get(r.out)?.creativeOnly), 'los huevos no se fabrican');
  assert.equal(BLOCKS[B.Lana + 14].name, 'Lana roja');
  assert.equal(BLOCKS[B.VidrioColor + 3].name, 'Vidrio azul claro');
  assert.equal(COLORES.length, 16);
});

test('armadura: cada punto quita un 4 % del daño, hasta el 80 %', () => {
  const full = ['casco', 'peto', 'perneras', 'botas'].map((p) => ({ id: armorId(p as 'casco', 'diamante'), n: 1 }));
  assert.equal(armorReduce(10, [null, null, null, null]), 10);
  assert.ok(Math.abs(armorReduce(10, full) - 2) < 1e-9);
  assert.ok(Math.abs(armorReduce(10, [{ id: armorId('peto', 'hierro'), n: 1 }, null, null, null]) - 7.6) < 1e-9);
});

test('el pico de oro rompe más rápido que el de diamante pero no saca diamantes', () => {
  assert.ok(breakTime(B.Piedra, toolId('pico', 'oro')) < breakTime(B.Piedra, toolId('pico', 'diamante')));
  assert.ok(breakTime(B.Diamante, toolId('pico', 'oro')) > breakTime(B.Diamante, toolId('pico', 'hierro')));
});
