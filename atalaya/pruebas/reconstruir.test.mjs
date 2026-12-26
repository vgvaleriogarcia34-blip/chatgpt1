// Atalaya · recomposición del reparto a partir de los movimientos de las escrituras (js/mapa/reconstruir.js), sin navegador.
// Personas y sociedades inventadas. Uso: node --test pruebas/reconstruir.test.mjs
import test from 'node:test';
import A from 'node:assert/strict';
import { createRequire } from 'node:module';
const R = createRequire(import.meta.url)('../js/mapa/reconstruir.js');
const soc = (r, n) => r.sociedades.concat(r.fuera).find((x) => x.nombre.includes(n));
const pc = (s) => Object.fromEntries(s.socios.map((x) => [x.nombre, x.pct]));
const base = { id: 'a', nombre: 'a', sociedad: 'Alfa, S.L.', tipo: 'constitución', fecha: '2020-01-01', protocolo: '1', participaciones_despues: 100, socios_despues: [{ nombre: 'Ana Ruiz Gil', participaciones: 60 }, { nombre: 'Luis Pons Mir', participaciones: 40 }] };
const venta = { id: 'b', nombre: 'b', sociedad: 'ALFA SL', tipo: 'compraventa de participaciones', fecha: '2021-01-01', protocolo: '2', socios_despues: [{ nombre: 'Eva Gil Mas', participaciones: 10 }], socios_completo: false, movimientos: [{ tipo: 'transmisión', de: 'Ana Ruiz Gil', a: 'Eva Gil Mas', participaciones: 10 }] };

test('una venta parcial no borra a los demás socios', () => A.deepEqual(pc(R.recomponer([base, venta]).sociedades[0]), { 'Ana Ruiz Gil': 50, 'Luis Pons Mir': 40, 'Eva Gil Mas': 10 }));
test('el orden de entrada y las repeticiones no cambian el resultado', () => A.deepEqual(R.recomponer([venta, base, venta]).sociedades, R.recomponer([base, venta]).sociedades));
test('socios parciales sin movimiento: no toca nada y avisa', () => { const r = R.recomponer([base, Object.assign({}, venta, { movimientos: [] })]); A.equal(pc(r.sociedades[0])['Ana Ruiz Gil'], 60); A.ok(r.avisos.some((a) => /parciales/.test(a.titulo))); });
test('acta de titular real: no cambia socios', () => A.deepEqual(pc(R.recomponer([base, { id: 'c', nombre: 'c', sociedad: 'Alfa SL', tipo: 'acta de titular real', fecha: '2022-01-01', socios_despues: [{ nombre: 'Ana Ruiz Gil', pct: 100 }] }]).sociedades[0]), { 'Ana Ruiz Gil': 60, 'Luis Pons Mir': 40 }));
test('dos personas con el mismo nombre de pila no se mezclan', () => { A.equal(R.mismaPersona('María Belén Soto Prueba', 'María Elena Ríos Prueba'), false); A.equal(R.mismaPersona('MORALES TILO ANA', 'Ana Moráles Tilo'), true); A.equal(R.mismaPersona('Enric Pérez Gallega', 'Enrique Pérez Gallegas'), true); });
test('familia: los socios de la cabecera, no cualquiera que salga en una escritura', () => { const r = R.recomponer([base, { id: 'd', nombre: 'd', sociedad: 'Beta SL', tipo: 'constitución', fecha: '2022-01-01', participaciones_despues: 100, socios_despues: [{ nombre: 'Alfa, S.L.', participaciones: 50, es_sociedad: true }, { nombre: 'Juan Vila Pou', participaciones: 50 }] }]); A.equal(r.personas.length, 2); A.equal(soc(r, 'Beta').socios.find((x) => /Vila/.test(x.nombre)).tipo, 'tercero'); A.equal(soc(r, 'Beta').familia, 50); });
test('venta del 100 % sin la compra anterior: manda la lista completa y se avisa', () => { const r = R.recomponer([base, { id: 'f', nombre: 'f', sociedad: 'Alfa SL', tipo: 'compraventa', fecha: '2023-01-01', participaciones_despues: 100, movimientos: [{ tipo: 'transmisión', de: 'Noa Rey Paz', a: 'Eva Gil Mas', participaciones: 100 }], socios_despues: [{ nombre: 'Eva Gil Mas', participaciones: 100 }] }]); A.deepEqual(pc(r.sociedades[0]), { 'Eva Gil Mas': 100 }); A.ok(r.avisos.some((a) => /intermedia/.test(a.titulo))); });
test('reducción de capital', () => A.deepEqual(pc(R.recomponer([base, { id: 'e', nombre: 'e', sociedad: 'Alfa SL', tipo: 'reducción', fecha: '2022-01-01', movimientos: [{ tipo: 'reducción', de: 'Luis Pons Mir', participaciones: 40 }] }]).sociedades[0]), { 'Ana Ruiz Gil': 100 }));
test('escrituras que solo dan porcentajes: se compensan igual y no se inventa el número de participaciones', () => {
  const c = { id: 'a', nombre: 'a', sociedad: 'Alfa, S.L.', tipo: 'constitución', fecha: '2020-01-01', socios_despues: [{ nombre: 'Ana Ruiz Gil', pct: 60 }, { nombre: 'Luis Pons Mir', pct: 40 }] };
  const v = { id: 'b', nombre: 'b', sociedad: 'Alfa, S.L.', tipo: 'compraventa', fecha: '2021-01-01', socios_completo: false, movimientos: [{ tipo: 'transmisión', de: 'Luis Pons Mir', a: 'Eva Gil Mas', pct: 15 }] };
  const s = R.recomponer([c, v]).sociedades[0]; A.deepEqual(pc(s), { 'Ana Ruiz Gil': 60, 'Luis Pons Mir': 25, 'Eva Gil Mas': 15 }); A.equal(s.participaciones, null); A.ok(s.socios.every((x) => x.part === null));
  const amp = { id: 'd', nombre: 'd', sociedad: 'Alfa, S.L.', tipo: 'otra', fecha: '2022-01-01', participaciones_despues: 200, movimientos: [{ tipo: 'transmisión', de: 'Ana Ruiz Gil', a: 'Eva Gil Mas', participaciones: 20 }] };
  A.deepEqual(R.recomponer([c, v, amp]).sociedades[0].socios.map((x) => [x.nombre, x.part]), [['Ana Ruiz Gil', 100], ['Luis Pons Mir', 50], ['Eva Gil Mas', 50]]);
});
test('aportar a una holding las participaciones de otra sociedad cambia a la titular de esa sociedad', () => {
  const h = { id: 'h', nombre: 'h', sociedad: 'Holding Ficticia, S.L.', tipo: 'constitución', fecha: '2022-05-05', participaciones_despues: 10, socios_despues: [{ nombre: 'Ana Ruiz Gil', participaciones: 10 }], movimientos: [{ tipo: 'transmisión', sociedad: 'Alfa, S.L.', de: 'Ana Ruiz Gil', a: 'Holding Ficticia, S.L.', participaciones: 60, a_es_sociedad: true }] };
  const r = R.recomponer([base, h]); A.deepEqual(pc(soc(r, 'Alfa')), { 'Holding Ficticia, S.L.': 60, 'Luis Pons Mir': 40 }); A.equal(r.cabecera, soc(r, 'Holding').id); A.deepEqual(r.personas.map((p) => p.completo), ['Ana Ruiz Gil']);
});

test('lecturas sin movimientos: sale la estructura y no se inventa ningún porcentaje', () => {
  const l = (id, sociedad, fecha, tipo, socios, movimientos) => ({ id, nombre: id, sociedad, fecha, tipo, protocolo: id, socios_despues: socios.map(([nombre, pct]) => ({ nombre, pct })), movimientos: movimientos || [], aprox: true });
  const r = recomponer([
    l('1', 'Holding Prueba, S.L.', '2010-01-01', 'constitución', [['Ana Ruiz Prueba', 60], ['Luis Pons Prueba', 40]]),
    l('2', 'Holding Prueba, S.L.', '2020-01-01', 'compraventa de participaciones', [['Eva Pons Prueba', 5]]),
    l('3', 'Filial Prueba, S.L.', '2011-01-01', 'constitución', [['Zoe Vila Prueba', 100]]),
    l('4', 'Filial Prueba, S.L.', '2012-01-01', 'compraventa', [], [{ tipo: 'Transmisión', de: 'Zoe Vila Prueba', a: 'Holding Prueba, S.L.', pct: 30 }]),
    l('5', 'Filial Prueba, S.L.', '2013-01-01', 'acta de titular real', [['Zoe Vila Prueba', 99]])
  ], {});
  const h = r.sociedades.find((s) => /Holding/.test(s.nombre)), f = r.sociedades.find((s) => /Filial/.test(s.nombre)), m = (s) => Object.fromEntries(s.socios.map((x) => [x.nombre, x.pct]));
  assert.equal(r.cabecera, h.id); assert.deepEqual(m(h), { 'Ana Ruiz Prueba': null, 'Luis Pons Prueba': null, 'Eva Pons Prueba': 5 }); assert.equal(h.dudosa, true);
  assert.deepEqual(m(f), { 'Zoe Vila Prueba': 70, 'Holding Prueba, S.L.': 30 }); assert.equal(f.dudosa, false); assert.equal(r.personas.length, 3);
});

test('con la familia elegida, la cabecera es la sociedad suya de la que más cuelga', () => {
  const l = (id, sociedad, socios) => ({ id, nombre: id, sociedad, fecha: '2010-01-0' + id, tipo: 'constitución', protocolo: id, participaciones_despues: 100, socios_despues: socios.map(([nombre, participaciones]) => ({ nombre, participaciones })) });
  const L = [l('1', 'Uno Prueba, S.L.', [['Ana Ruiz Prueba', 100]]), l('2', 'Dos Prueba, S.L.', [['Uno Prueba, S.L.', 100]]), l('3', 'Tres Prueba, S.L.', [['Dos Prueba, S.L.', 100]]), l('4', 'Otra Prueba, S.L.', [['Zoe Vila Prueba', 100]]), l('5', 'Quinta Prueba, S.L.', [['Otra Prueba, S.L.', 100]])];
  const nom = (r) => r.sociedades.find((s) => s.id === r.cabecera).nombre;
  assert.equal(nom(recomponer(L, {})), 'Uno Prueba, S.L.');
  const r = recomponer(L, { familia: ['Zoe Vila Prueba'] }); assert.equal(nom(r), 'Otra Prueba, S.L.'); assert.deepEqual(r.fuera.map((s) => s.nombre).sort(), ['Dos Prueba, S.L.', 'Tres Prueba, S.L.', 'Uno Prueba, S.L.']);
});
