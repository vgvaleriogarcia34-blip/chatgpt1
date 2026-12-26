// Atalaya · contraste del mapa con sus documentos (js/mapa/contraste.js). Datos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const K = createRequire(import.meta.url)('../js/mapa/contraste.js');
const m = (o) => Object.assign({ tipo: 'transmisión', de: 'Ana Ruiz Prueba', a: 'Luis Pons Prueba', participaciones: 10, pagina: 3 }, o);
test('una lectura cuenta sola si es completa, tiene cantidades y páginas y cuadra', () => {
  assert.equal(K.fiable({ tipo: 'compraventa', movimientos: [m()] }), '');
  assert.match(K.fiable({ tipo: 'compraventa', movimientos: [m({ participaciones: null })] }), /sin cantidad/); assert.match(K.fiable({ tipo: 'compraventa', movimientos: [m({ pagina: null })] }), /sin su página/); assert.match(K.fiable({ tipo: 'compraventa', movimientos: [m({ de: null })] }), /quién transmite/);
  assert.equal(K.fiable({ tipo: 'ampliación', movimientos: [m({ tipo: 'ampliación', de: null })] }), ''); assert.match(K.fiable({ tipo: 'compraventa', movimientos: [m()] }, [3]), /no se lee bien/); assert.match(K.fiable({ tipo: 'compraventa', movimientos: [] }), /no se ha encontrado/); assert.match(K.fiable({ tipo: 'compraventa', movimientos: [m()], parcial_paginas: '2 de 4' }), /entera/);
  const c = (a, b, t) => ({ tipo: 'constitución', participaciones_despues: t, socios_despues: [{ nombre: 'Ana', participaciones: a }, { nombre: 'Luis', participaciones: b }] }); assert.equal(K.fiable(c(70, 30, 100)), ''); assert.match(K.fiable(c(70, 20, 100)), /suman 90/); assert.equal(K.fiable({ tipo: 'poder', movimientos: [] }), '');
});
test('pone la fuente, rellena un interrogante solo con documento y no cambia un porcentaje puesto', () => {
  const ev = (n) => ({ esc: 'e' + n, nombre: 'esc ' + n, pagina: n }), soc = [{ id: 'a', socios: [{ nombre: 'Ana Ruiz Prueba', pct: 60 }, { nombre: 'Luis Pons Prueba', pct: null }, { nombre: 'Eva Mora Prueba', pct: 20, nota: 'Compra (esc. 237)' }] }, { id: 'b', socios: [{ nombre: 'Ana Ruiz Prueba', pct: 50 }] }, { id: 'c', socios: [{ nombre: 'Ana Ruiz Prueba', pct: null }] }];
  const calc = [{ id: 'a', falta: [], completo: true, socios: [{ nombre: 'ANA RUIZ PRUEBA', pct: 60.02, ev: ev(1) }, { nombre: 'Luis Pons Prueba', pct: 20, ev: ev(2) }, { nombre: 'Eva Mora Prueba', pct: 19.98 }] }, { id: 'b', falta: [], completo: true, socios: [{ nombre: 'Ana Ruiz Prueba', pct: 40, ev: ev(4) }, { nombre: 'Luis Pons Prueba', pct: 60, ev: ev(5) }] }, { id: 'c', falta: [{}], socios: [{ nombre: 'Ana Ruiz Prueba', pct: 90, ev: ev(6) }] }];
  const x = K.contrastar(soc, calc, [{ id: 'e237', soc: 'a', nombre: 'esc 237', protocolo: '237/2017' }]);
  assert.deepEqual(x.cambios.a.map((s) => [s.pct, s.ev && s.ev.esc]), [[60, 'e1'], [20, 'e2'], [20, 'e237']]); assert.equal(x.cambios.b, undefined); assert.equal(x.cambios.c, undefined, 'con escrituras sin leer no se rellena');
  assert.deepEqual(x.noCoincide.map((d) => [d.soc, d.mapa, d.escrituras]), [['b', 50, 40], ['b', null, 60]]);
  const o = K.cobertura(soc); assert.deepEqual([o.total, o.conFuente, o.sinSaber.length], [5, 0, 2]);
});
