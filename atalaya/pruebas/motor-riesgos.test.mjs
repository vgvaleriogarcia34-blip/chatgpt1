// Atalaya · motor de riesgos del mapa (js/mapa/motor-riesgos.js): calibración por promotora, origen, matriz, arrastre y contagio. Datos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const M = createRequire(import.meta.url)('../js/mapa/motor-riesgos.js');
const soc = [{ id: 'h', corto: 'Holding', documentada: true, capital: 100000, admin: 'Ana Ruiz y Luis Pons, administradores solidarios. Poder a Eva Mora', socios: [] }, { id: 'p', corto: 'Promotora', documentada: true, capital: 3000, admin: 'Ana Ruiz, administradora única', socios: [{ nombre: 'Holding', ref: 'h', pct: 60 }] }, { id: 's', corto: 'Servicios', documentada: true, capital: 3000, admin: 'Eva Mora (ver escritura 12)', socios: [{ nombre: 'Holding', ref: 'h', pct: 100 }] }];
const cue = [{ soc: 'h', ejercicio: 2025, patrimonio_neto: 150000, activo_total: 200000, inversiones_inmobiliarias: 100000 }, { soc: 'p', ejercicio: 2025, capital: 3000, patrimonio_neto: -9000, activo_total: 100000, existencias: 90000, deudas_lp: 50000, deudas_grupo: 40000, resultado_neto: -12000, otros_gastos: -12000, cifra_negocios: 0 }, { soc: 's', ejercicio: 2025, capital: 3000, patrimonio_neto: 20000, activo_total: 60000, cifra_negocios: 500000 }];
const R = (o) => Object.assign({ estado: 'abierto', titulo: 'Causa de disolución por pérdidas', que: 'Patrimonio neto negativo' }, o);
test('en una promotora baja a 65 el peso que salió del modelo 200; el que puso una persona no se toca', () => {
  const m = M({ soc, cue }); assert.equal(m.promotora('p').estado, 'ajustable'); assert.equal(m.promotora('s'), null);
  assert.equal(m.peso(R({ soc: 'p', peso: 90, peso_motivo: 'Sale del modelo 200 de 2025' })), 65); assert.equal(m.peso(R({ soc: 'p', peso: 90, peso_motivo: 'Decidido en la reunión' })), 90); assert.equal(m.peso(R({ soc: 's', peso: 90, peso_motivo: 'Sale del modelo 200 de 2025' })), 90);
  assert.equal(m.peso(R({ soc: 'p', nivel: 'rojo', alcance: 'grupo' })), 65); assert.equal(m.peso(R({ soc: 'p', nivel: 'rojo', titulo: 'Poder sin límite', que: '' })), 70); assert.equal(m.peso(R({ soc: 'p', peso: 90, clase: 'revisar' })), 0); assert.match(m.notaPromotora(R({ soc: 'p' })), /costes de la promoción/);
});
test('las promociones en marcha hacen promotora a la sociedad y cuentan por lo que se espera vender', () => {
  const m = M({ soc, cue: [Object.assign({}, cue[1], { existencias: 1000, resultado_neto: 0 })], pro: [{ soc: 'p', estado: 'EN OBRA', venta_est: 300000, total_gastos: 200000, real: { total: { real: 150000 } } }, { soc: 'p', estado: 'VENDIDO', venta_est: 1e9 }] }); const l = m.promotora('p'); assert.equal(Math.round(l.vnr), 238000); assert.equal(l.estado, 'cubierto');
});
test('origen de cada riesgo y matriz por sociedad, con la inspección tributaria; lo resuelto no cuenta', () => {
  const rie = [R({ id: 1, soc: 'p', peso: 80 }), R({ id: 2, soc: 'p', titulo: 'Poder sin límites', que: '', peso: 40 }), R({ id: 3, soc: 's', titulo: 'Impuesto sin presentar', que: '', peso: 60 }), R({ id: 4, soc: 's', estado: 'resuelto' }), R({ id: 5, soc: 's', titulo: 'x', que: '', categoria: 'mercado', peso: 10 })], m = M({ soc, cue, rie, trib: [{ id: 't', socs: ['p', 's'], calificacion: 'prioridad', titulo: 'Cruce' }] });
  assert.deepEqual(rie.map((r) => m.origen(r)), ['solvencia', 'gobierno', 'tributario', 'solvencia', 'mercado']); const x = m.matriz(); assert.equal(x.n, 5); assert.deepEqual(x.total, [1, 1, 1, 1, 1, 0]); const p = x.filas.find((f) => f.soc === 'p'); assert.equal(p.total, 3); assert.deepEqual(p.celdas[1], { n: 1, max: 80 });
});
test('si una sociedad cae, arrastra a sus socias y acreedoras del grupo; una promotora cubierta no cae', () => {
  const m = M({ soc, cue: [cue[0], Object.assign({}, cue[2], { patrimonio_neto: 20000, deudas_grupo: 60000 })] }), a = m.estres({ ventas: 0, activos: 0 }); assert.equal(m.cae(a.s), false); const b = m.estres({ ventas: 60, activos: 0 }); assert.equal(m.cae(b.s), true); assert.equal(Math.round(b.h.pnS), 150000 - 20000 - 30000); assert.deepEqual(b.h.vias, ['Servicios', 'Servicios']); assert.equal(b.p.sinDatos, true);
  const c = M({ soc, cue }).estres({ ventas: 0, activos: 0 }); assert.equal(M({ soc, cue }).cae(c.p), false); assert.match(M({ soc, cue }).situacion(c.p)[0], /cubierto por existencias/);
});
test('por dónde se contagia: participación, deuda, operaciones recientes y administrador común sin confundir poderes', () => {
  const v = M({ soc, cue, hoy: '2026-12-01', esc: [{ id: 'e1', soc: 'p', fecha: '2026-01-10', acto: 'Compraventa de participaciones', protocolo: '7' }, { id: 'e0', soc: 'p', fecha: '2020-01-10', acto: 'Ampliación' }] }).vias('p'); assert.deepEqual(v.map((x) => x.a), ['h', 'grupo', 'p', 'admin', 'familia']); assert.equal(v[2].esc, 'e1'); assert.match(v[3].txt, /administrar también Holding\./);
});
