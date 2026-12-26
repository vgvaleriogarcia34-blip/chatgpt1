// Atalaya · todos los hallazgos del mapa (js/mapa/hallazgos.js) y organizar sociedades (js/mapa/organizar.js). Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), Motor = req('../js/mapa/motor-riesgos.js'), H = req('../js/mapa/hallazgos.js'), O = req('../js/mapa/organizar.js');
const soc = [{ id: 'm', corto: 'Alcor Matriz', documentada: true, capital: 10000 }, { id: 'o', corto: 'Alcor Obras', documentada: true, capital: 10000, socios: [{ ref: 'm', pct: 80 }] }, { id: 'v', corto: 'Alcor Ventas (fuera del grupo)', fuera_grupo: true }];
const cue = [{ soc: 'm', ejercicio: 2025, patrimonio_neto: 50000, creditos_grupo: 200000 }, { soc: 'o', ejercicio: 2025, patrimonio_neto: -500, deudas_grupo: 350000, deudas_lp: 900000, existencias: 0, activo_total: 100 }];
const rie = [{ id: 'r1', soc: 'm', titulo: 'Poder sin revocar', accion: 'Revocarlo ante notario', nivel: 'rojo', peso: 92, estado: 'abierto' }, { id: 'r2', soc: 'o', titulo: 'Venta sin ratificar', accion: 'Ratificación en junta', nivel: 'ambar', peso: 40, estado: 'abierto' }, { id: 'r3', soc: 'o', titulo: 'Ya cerrado', nivel: 'rojo', peso: 99, estado: 'resuelto' }, { id: 'r4', soc: 'nadie', titulo: 'De una sociedad que no está', nivel: 'ambar', estado: 'abierto' }];
const pro = [{ id: '001', nombre: 'Casa Uno', soc: 'o', estado: 'VENDIDO', real: { total: { prev: 100, real: 130 }, venta: { real: 90 } } }, { id: '002', nombre: 'Casa Dos', soc: 'o', estado: 'VENDIDO', real: { total: { real: 10 } } }, { id: '003', nombre: 'Casa Tres', soc: 'o', estado: 'EN OBRA', f_venta: '2025-01-01', inv_inversores: 200000, rent_anual_inv: 0.1, real: { total: { real: 5000 } } }];
const ofi = { 'org_situaciones.s1': { titulo: 'Nadie decide', que: 'x', gravedad: 'rojo', estado: 'abierta' }, 'org_situaciones.s2': { titulo: 'Resuelta', gravedad: 'rojo', estado: 'resuelta' }, 'config.plan': { contradicciones: [{ tema: 'Ticket', a: '10', b: '20', importancia: 'alta', que_hacer: 'Unificar' }], a_revisar_asesoria: [{ tema: 'Rentabilidad', por_que: 'y' }], dosieres: [{ nombre: 'Casa Tres', proyecto_id: 3, rentabilidad_anunciada: 'Rentabilidad anual 40 %' }] }, 'config.marta': { devoluciones: { pendiente_efectivo: 1000, urgentes: 10 }, v: {} } };
const lista = (o) => { const D = Object.assign({ soc, cue, rie, trib: [{ id: 't1', titulo: 'IVA', calificacion: 'prioridad', socs: ['m'] }, { id: 't2', titulo: 'x', calificacion: 'revisar', estado: 'resuelto' }], pro, act: [], ofi, hoy: '2026-06-01' }, o); D.motor = Motor({ soc: D.soc.filter((c) => !c.fuera_grupo), cue: D.cue, rie: D.rie, trib: D.trib, pro: D.pro, esc: [] }); return H(D); };

test('junta los seis orígenes, por peso, sin lo resuelto', () => {
  const L = lista(), t = (de) => L.filter((x) => x.de === de).map((x) => x.titulo).join(' | ');
  assert.deepEqual([...new Set(L.map((x) => x.de))].sort(), ['equipo', 'hacienda', 'juntas', 'operativa', 'plan', 'riesgos']); assert.ok(L.every((x, i) => !i || L[i - 1].g >= x.g)); assert.doesNotMatch(JSON.stringify(L), /Ya cerrado|Resuelta|NaN|undefined/);
  assert.match(t('hacienda'), /no cuadran en 2025: 350\.000 € deben frente a 200\.000 €/); assert.match(t('juntas'), /equilibrio patrimonial/); assert.match(t('juntas'), /Junta · Venta sin ratificar/); assert.match(t('juntas'), /Decisión de quien administra · Poder sin revocar/);
  assert.match(t('operativa'), /1 de 2 proyectos vendidos no tienen la venta/); assert.match(t('operativa'), /pérdida con lo contabilizado: Casa Uno/); assert.match(t('operativa'), /1 proyectos vivos con la fecha de venta ya pasada/); assert.match(t('operativa'), /Alcor Ventas.*cobra una comisión/); assert.match(t('plan'), /anuncia 40 % anual y el control prevé 10 %/);
});
test('sin datos no inventa; una junta ya celebrada deja de salir', () => {
  assert.deepEqual(lista({ cue: [], rie: [], trib: [], pro: [], ofi: {} }), []); assert.ok(!lista({ act: [{ id: 'ext_eq_o', estado: 'celebrada' }, { id: 'ext_r_r2', estado: 'elevada a público' }] }).some((x) => x.de === 'juntas' && x.socs[0] === 'o'));
});
test('los riesgos de una sociedad que no está en el mapa se dicen', () => { assert.deepEqual(H.sueltos(rie, soc).map((r) => r.id), ['r4']); });

test('la parte de la patrimonial suma los caminos, y sin un porcentaje no la supone', () => {
  const S = [{ id: 'p', nombre: 'P' }, { id: 'a', nombre: 'A', socios: [{ ref: 'p', pct: 60 }] }, { id: 'b', nombre: 'B', socios: [{ ref: 'p', pct: 10 }, { ref: 'a', pct: 50 }] }, { id: 'c', nombre: 'C', socios: [{ ref: 'p' }] }, { id: 'd', nombre: 'D', socios: [{ nombre: 'Luis', pct: 100 }] }], q = O.parte(S, 'p');
  assert.deepEqual(q, { p: 100, a: 60, b: 40, c: null, d: 0 }); assert.deepEqual(O.orden(S, 'p', q).map((x) => x.id), ['p', 'a', 'b', 'c', 'd']); assert.ok(Object.values(O.parte(S, 'otra')).every((x) => x === null));
  // Falta un porcentaje en un camino y en otro no: no se da un total, sí lo que consta
  const R = S.concat([{ id: 'x', nombre: 'X', socios: [{ ref: 'p', pct: 30 }, { ref: 'c', pct: 50 }] }]); assert.equal(O.parte(R, 'p').x, null); assert.equal(O.parte(R, 'p', true).x, 30); assert.deepEqual(O.orden(R, 'p', O.parte(R, 'p')).map((x) => x.id), ['p', 'a', 'b', 'x', 'c', 'd']);
  const m = O.colocar(S, 'p', q, { porFila: 2, ancho: 1000 }); assert.ok(m.p.y < m.a.y && m.a.y === m.b.y && m.a.x < m.b.x && m.c.y > m.a.y); const P = Object.values(m); assert.ok(P.every((x, i) => P.every((y, j) => i === j || Math.abs(x.x - y.x) >= 154 || Math.abs(x.y - y.y) >= 68)), 'sin taparse');
  // Participación cruzada: no entra en bucle
  assert.equal(O.parte([{ id: 'p', socios: [{ ref: 'a', pct: 5 }] }, { id: 'a', socios: [{ ref: 'p', pct: 90 }] }], 'p').a, 90);
});
test('dice qué sociedades no están: nombradas, dadas de alta, fuera del grupo y quitadas', () => {
  const S = [{ id: 'p', nombre: 'Alcor Patrimonial, S.L.', socios: [{ nombre: 'Ana Ficticia', pct: 50 }, { nombre: 'Bitio Ficticia, S.L.', pct: 50 }] }, { id: 'f', nombre: 'Ajena, S.L.', fuera_grupo: true }], r = O.faltan({ soc: S, apartadas: [{ id: 'q', nombre: 'Quitada, S.L.' }], registro: [{ id: '1', nombre: 'Alcor Patrimonial SL' }, { id: '2', nombre: 'Alcor Nueva, S.L.' }, { id: '3', nombre: 'Quitada SL' }] });
  assert.deepEqual([r.nombradas.map((x) => x.nombre), r.registro.map((x) => x.nombre), r.fuera.length, r.quitadas.length, r.sinAlta.length], [['Bitio Ficticia, S.L.'], ['Alcor Nueva, S.L.'], 1, 1, 0]);
});
