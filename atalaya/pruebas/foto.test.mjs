// Atalaya · la foto (cálculo): pilares, sociedad que lo causa, prueba, preguntas y rastro de cada cifra. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), F = req('../js/foto-core.js'), N = req('../js/notas.js');
const S = [{ id: 'a', nombre: 'Alcor Matriz (ficticia), S.L.', corto: 'Alcor Matriz' }, { id: 'b', nombre: 'Alcor Obras (ficticia), S.L.', corto: 'Alcor Obras' }, { id: 'c', nombre: 'Alcor Parada (ficticia), S.L.', corto: 'Alcor Parada' }, { id: 'f', nombre: 'De fuera', fuera_grupo: true }];
const cta = (soc, ejercicio, o) => Object.assign({ id: soc + ejercicio, soc, ejercicio, fuente: `Modelo 200 ${ejercicio}, págs. 6-8`, drive: 'x' + soc, capital: 10000, patrimonio_neto: 200000, activo_total: 500000, tesoreria: 100000, deudores: 80000, acreedores: 60000, deudas_cp: 20000, deudas_lp: 0, cifra_negocios: 900000, resultado_explotacion: 90000, amortizacion: 10000, gastos_personal: 300000, otros_gastos: 120000, resultado_neto: 60000, existencias: 0 }, o);
const mala = { patrimonio_neto: 4000, activo_total: 3000000, tesoreria: 5000, deudores: 20000, acreedores: 90000, deudas_cp: 60000, deudas_lp: 2800000, resultado_explotacion: 2000, resultado_neto: 500, existencias: 2700000 };
const base = (o) => F.construir(Object.assign({ sociedades: S, cuentas: [cta('a', 2025), cta('a', 2024, { cifra_negocios: 850000 }), cta('b', 2025, mala), cta('b', 2024, { cifra_negocios: 1500000 })], riesgos: [], faltantes: [], respuestas: {} }, o));
const pil = (r, k) => r.pilares.find((p) => p.k === k), h = (r, id) => r.hechos.find((x) => x.id === id);

test('el pilar es el de su peor sociedad, con su nombre, su cifra y su prueba; nunca una media', () => {
  const r = base(); assert.deepEqual(r.pilares.map((p) => p.k), ['familia', 'liquidez', 'rentabilidad', 'crecimiento']);
  assert.equal(pil(r, 'liquidez').st, 'stop'); assert.deepEqual(pil(r, 'liquidez').causa.map((c) => c.n), ['Alcor Obras']); const x = h(r, 'cta.b.disolucion'); assert.equal(x.st, 'stop'); assert.match(x.d, /4\.000 €.*5\.000 €/); assert.match(x.hacer, /A validar con la asesoría/); assert.equal(x.prueba.txt, 'Modelo 200 2025, págs. 6-8'); assert.equal(x.prueba.drive, 'xb');
  assert.ok(r.hechos.every((y) => y.prueba && y.prueba.txt), 'todo hecho lleva su prueba'); assert.equal(pil(r, 'crecimiento').espera, true); assert.ok(!r.primero.some((y) => y.pilar === 'crecimiento'), 'crecer espera'); assert.equal(r.primero[0].pilar, 'familia');
  assert.ok(!JSON.stringify(r).match(/NaN|undefined|Infinity/)); assert.ok(!r.sociedades.some((s) => s.n === 'De fuera'));
});
test('sin datos no hay problema ni acierto: no se sabe, y se pregunta', () => {
  const r = F.construir({ sociedades: S }); assert.ok(r.vacia && r.pilares.every((p) => p.st === 'nd')); assert.deepEqual(r.sinCuentas.length, 3); assert.ok(r.preguntas.some((q) => q.id === 'actividad.c'));
  const n = base({ cuentas: [cta('a', 2025, { deudas_cp: -500, acreedores: null })] }); assert.equal(h(n, 'cta.a.corto'), undefined, 'un importe con el signo cambiado no se interpreta');
  const p = base({ cuentas: [cta('a', 2025, { estado: 'provisional' }), cta('b', 2025, { desde: '2025-07-01', hasta: '2025-12-31' })] }); assert.ok(p.vacia, 'ni provisionales ni medios años');
});
test('rastro: unas cuentas sin documento o escritas a mano no entran; con archivo, sí y con su nombre y fecha', () => {
  const fila = { anio: 2025, ventas: 100000, costeVentas: 50000, personal: 30000, otrosGastos: 10000, tesoreria: 900 }, con = (doc) => F.construir({ sociedades: [{ id: 'x', nombre: 'Suelta', historico: { anios: [Object.assign({}, fila, doc ? { doc } : {})] } }] });
  assert.ok(con(null).vacia); assert.ok(con({ mano: true, fecha: '2026-01-01' }).vacia); const r = con({ nombre: 'Balance 2025.xlsx', fecha: '2026-03-04' }); assert.ok(!r.vacia); assert.equal(r.hechos[0].prueba.txt, 'Balance 2025.xlsx, subido el 04/03/2026');
});
test('los riesgos del mapa van al pilar que dice su título, sin repetir el mismo hecho', () => {
  const R = (id, titulo, peso, o) => Object.assign({ id, titulo, peso, soc: 'b', nivel: 'rojo', estado: 'abierto', que: 'Qué pasa', accion: 'Qué hacer', fuente: 'Escritura 1/2020', ev: { drive: 'd1', pagina: 7 } }, o);
  for (const [t, k] of [['Las líneas de corto plazo están agotadas', 'liquidez'], ['Aplazamiento del impuesto de 2023', 'liquidez'], ['Poder general sin revocar', 'familia'], ['El presupuesto incluye sueldos de otra empresa', 'rentabilidad'], ['Salto de escala entre 2024 y 2025', 'crecimiento'], ['Socios declarados distintos de las escrituras', 'familia']]) assert.equal(F.pilarDe({ titulo: t }), k, t);
  const r = base({ riesgos: [R('1', 'Alcor Obras: patrimonio neto por debajo de la mitad del capital', 90), R('2', 'Poder sin revocar', 60), R('3', 'Ya arreglado', 90, { estado: 'resuelto' }), R('4', 'Errata', 20)] });
  assert.equal(h(r, 'cta.b.disolucion'), undefined, 'no se repite'); assert.equal(F.corta(h(r, 'rie.1')), 'Patrimonio neto por debajo de la mitad del capital'); assert.equal(h(r, 'rie.2').st, 'warn'); assert.equal(h(r, 'rie.3'), undefined); assert.equal(h(r, 'rie.4').menor, true); assert.equal(h(r, 'rie.1').prueba.pagina, 7);
});
test('una respuesta es declarada: puede avisar, nunca poner en verde ni quitar un punto', () => {
  const a = base(), st = (r) => Object.fromEntries(r.pilares.map((p) => [p.k, p.st])), resp = (v) => Object.fromEntries(a.preguntas.map((q) => [q.id, { v: q.op ? v(q) : 'Todo está bien', quien: 'Ana', fecha: '2026-12-01' }]));
  const bien = base({ respuestas: resp((q) => q.op.find((o) => o !== q.malo)) }); assert.deepEqual(st(bien), st(a)); assert.equal(bien.hechos.length, a.hechos.length); const mal = base({ respuestas: resp((q) => q.malo || q.op[0]) }), x = h(mal, 'res.avales'); assert.equal(x.declarado, true); assert.match(x.prueba.txt, /Lo ha dicho Ana el 01\/12\/2026\. Falta el documento/);
  assert.equal(base({ respuestas: { avales: { v: 'No lo sé' } } }).preguntas.some((q) => q.id === 'avales'), true, 'sigue pendiente');
});
test('dentro de una sociedad solo se ve lo suyo, y los cambios desde la foto anterior', () => {
  const r = base({ solo: 'a' }); assert.ok(r.hechos.every((x) => x.soc === 'a') && !r.multi); assert.notEqual(pil(r, 'liquidez').st, 'stop');
  const m = F.resumen(base()), otra = base({ cuentas: [cta('a', 2025), cta('b', 2025, Object.assign({}, mala, { patrimonio_neto: 9000 }))] }), c = F.cambios(otra, { f: '2026-01-01', m }); assert.ok(c.mejor.some((x) => x.id === 'cta.b.disolucion')); assert.equal(F.cambios(otra, null), null);
});
test('en una cuenta real, lo simulado no puntúa: liquidez, rentabilidad y crecimiento salen de hechos con documento', () => {
  const W = { ok: 1, warn: 0.5, stop: 0 }, puntuar = (l) => { const w = l.reduce((a, x) => a + (x.peso || 1), 0), n100 = Math.round(l.reduce((a, x) => a + W[x.st] * (x.peso || 1), 0) / w * 100); return { n100, st: n100 >= 70 ? 'ok' : n100 >= 50 ? 'warn' : 'stop' }; };
  const mundos = { simulador: { simulado: true, puntos: [{ st: 'ok', peso: 9, t: 'Liquidez' }, { st: 'ok', peso: 9, t: 'Margen bruto' }] } }, r0 = N.construir({ mundos, puntuar, hechos: [] }); assert.equal(r0.global, null, 'solo con el simulador no hay nota');
  const r = N.construir({ mundos, puntuar, hechos: base({ solo: 'b' }).hechos }); assert.ok(r.pilares.find((p) => p.k === 'liquidez').nota < 5 && r.global < 5);
  const uno = N.construir({ mundos, puntuar, hechos: [{ pilar: 'liquidez', st: 'stop', peso: 75, t: 'x' }, { pilar: 'liquidez', st: 'ok', peso: 90, t: 'y' }, { pilar: 'liquidez', st: 'ok', peso: 90, t: 'z' }, { pilar: 'rentabilidad', st: 'ok', peso: 80, t: 'w' }] }); assert.equal(uno.pilares.find((p) => p.k === 'liquidez').nota, 4.9, 'un rojo probado no aprueba'); assert.equal(uno.global, 4.9);
});
