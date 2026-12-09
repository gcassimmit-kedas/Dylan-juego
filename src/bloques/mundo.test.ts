// Servidor de mundos de Bloques: apodos filtrados y lista de mundos con quién hay dentro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { onWorldMessage, worldList, leave, type MClient } from '../../server/mundo.ts';

function client(pid: string) {
  const got: { t: string; msg?: string }[] = [];
  const c: MClient = { ws: { readyState: WebSocket.OPEN, send: (s: string) => got.push(JSON.parse(s)) } as unknown as WebSocket, pid, name: '', look: 'coloso', world: null, paused: false, lastInput: 0 } as MClient;
  return { c, got };
}

test('lista de mundos: muestra los apodos de quien está dentro, para buscar a un amigo', () => {
  const a = client('a'), b = client('b');
  onWorldMessage(a.c, { t: 'mhost', look: 'coloso', name: 'Dragón 7' }, () => {});
  const w = a.c.world!;
  onWorldMessage(b.c, { t: 'mjoin', world: w.id, look: 'halcon', name: 'dragón 7' }, () => {});
  const info = worldList().find((r) => r.id === w.id)!;
  assert.equal(info.players, 2);
  assert.deepEqual(info.names, ['Dragón 7', 'dragón 7 2'], 'el repetido lleva número');
  leave(a.c); leave(b.c);
});

test('apodo: si tiene palabras ofensivas no se usa (nombre automático y aviso); sin apodo, automático', () => {
  const a = client('x1'), b = client('x2');
  onWorldMessage(a.c, { t: 'mhost', look: 'coloso', name: 'p3rr4' }, () => {});
  assert.match(a.c.name, /^[^0-9]+ \d+$/); assert.ok(!/p3rr4/i.test(a.c.name));
  assert.ok(a.got.some((m) => m.t === 'notice' && /no está permitido/.test(m.msg ?? '')));
  onWorldMessage(b.c, { t: 'mjoin', world: a.c.world!.id, look: 'halcon' }, () => {});
  assert.match(b.c.name, /^[^0-9]+ \d+$/);
  onWorldMessage(b.c, { t: 'mjoin', world: a.c.world!.id, look: 'halcon', name: '<b>Hola</b>' }, () => {});
  leave(a.c); leave(b.c);
});

test('apodo: se limpia de símbolos y se corta a 16 letras', () => {
  const a = client('y1');
  onWorldMessage(a.c, { t: 'mhost', look: 'coloso', name: '  Super<script>Mega Ninja 123456  ' }, () => {});
  assert.ok(a.c.name.length <= 16 && !/[<>]/.test(a.c.name), a.c.name);
  leave(a.c);
});
