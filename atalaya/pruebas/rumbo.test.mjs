// Atalaya · Rumbo: el motor de previsión sin navegador (js/rumbo-core.js) con la regla de nota real (js/nota.js) y las
// cuentas de la empresa modelo. Uso: node --test pruebas/rumbo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const g = { console, setTimeout, clearTimeout, setInterval: () => 0, location: { pathname: '/rumbo.html', hash: '' }, localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, document: { readyState: 'loading', addEventListener() {}, querySelector: () => null, getElementById: () => null, scripts: [], head: { appendChild() {} }, createElement: () => ({ dataset: {}, style: {} }) } };
g.window = g; vm.createContext(g);
for (const f of ['js/sectors.js', 'js/engine.js', 'js/modelo/datos.js', 'js/cifras.js', 'js/nota.js', 'js/rumbo-core.js']) vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), g, { filename: f });
const A = g.Atalaya, R = A.rumbo, P = A.nota.puntuar, H = '2026-06-15';
const plano = (x) => JSON.parse(JSON.stringify(x));
const datos = (o = {}) => Object.assign({ sim: { humano: { mandos: 4, mandosFormados: 25, dependencia: 80, procesos: 30, sucesion: 15, polivalencia: 30 } }, est: { comercial: { clientes: [{ nombre: 'Uno', ventas: 31 }, { nombre: 'Dos', ventas: 30 }, { nombre: 'Tres', ventas: 39 }] } }, per: null, agenda: null, cifras: null, semaforos: [], hoy: H }, o);
const serie = (vals, paso = 28, va = 'x') => vals.map((a, i) => ({ f: R.mas(H, -(vals.length - 1 - i) * paso), a, e: a, va, ve: va }));

test('sin datos no hay cifra: ni autonomía ni etapa inventadas', () => {
  const c = R.comprobar({ sim: null, est: null, per: null, agenda: null, cifras: null, semaforos: [], hoy: H });
  assert.ok(c.checks.every((x) => x.st === 'nd'));
  const a = R.autonomia(c.checks, P); assert.equal(a.n100, null); assert.match(a.motivo, /fundador/);
  assert.equal(R.etapa(a.n100, 90, c.checks).i, -1);
  // Un simulador a cero (sin responder) tampoco cuenta como «dependencia 0»
  assert.equal(R.comprobar(datos({ sim: { humano: { dependencia: 0, procesos: 0, sucesion: 0 } } })).checks.find((x) => x.id === 'dependencia').st, 'nd');
});
test('la autonomía usa el criterio de la nota y los mismos cortes que el simulador', () => {
  const { checks } = R.comprobar(datos()), a = R.autonomia(checks, P);
  assert.equal(a.n100, P(checks.filter((x) => x.st !== 'nd')).n100);
  const st = (n) => (n >= 70 ? 'ok' : n >= 50 ? 'warn' : 'stop');
  for (const [dependencia, procesos, sucesion, polivalencia] of [[80, 30, 15, 30], [50, 44, 60, 25], [30, 61, 80, 35], [31, 60, 79, 30], [51, 43, 50, 30], [10, 90, 100, 60]]) {
    const hu = { mandos: 4, mandosFormados: 60, dependencia, procesos, sucesion, polivalencia };
    const mios = R.comprobar(datos({ sim: { humano: hu } })).checks;
    const s = A.defaultState(); Object.assign(s.humano, hu); const dims = A.humanReadiness(s).dims;
    for (const [id, k] of [['dependencia', 'fundador'], ['procesos', 'procesos'], ['sucesion', 'sucesion']]) assert.equal(mios.find((x) => x.id === id).st, st(dims.find((x) => x.key === k).score), `${id} con ${JSON.stringify(hu)}`);
  }
});
test('con 0, 1 o 2 mediciones, o con menos de ocho semanas, no hay previsión', () => {
  for (const v of [[], [40], [40, 45]]) assert.equal(R.inercia(serie(v), 'a', H).ok, false);
  assert.equal(R.inercia(serie([40, 45, 50], 14), 'a', H).ok, false);
  assert.equal(R.inercia(serie([40, 45, 50], 28), 'a', H).ok, true);
});
test('no se mezclan mediciones que miden cosas distintas', () => {
  const s = serie([80, 82, 84], 28, 'antes').map((x) => ({ ...x, f: R.mas(x.f, -90) })).concat(serie([40, 41], 28, 'ahora'));
  assert.equal(R.comparables(s, 'a').length, 2); assert.equal(R.inercia(s, 'a', H).ok, false);
});
test('la previsión sigue la tendencia, no sale de 0–100, abre el margen y no mira más allá de lo permitido', () => {
  const i = R.inercia(serie([40, 44, 48, 52, 56]), 'a', H);
  assert.ok(Math.abs(i.porMes - 4.34) < 0.1); assert.equal(i.max, 224); assert.ok(i.atras.error < 0.001);
  const c = i.en(30), l = i.en(i.max); assert.ok(l.max - l.min > c.max - c.min); assert.ok(l.max <= 100 && l.min >= 0);
  assert.ok(R.inercia(serie([90, 92, 94, 96, 98, 99], 60), 'a', H).fin.max <= 100);
  assert.equal(R.inercia(serie([90, 92, 94, 96, 98, 99], 60), 'a', H).max, 365);
  // Una medición rara no cambia el sentido de la tendencia
  assert.ok(R.inercia(serie([40, 43, 46, 10, 52, 55, 58]), 'a', H).porMes > 2);
});
test('una medición por semana: la última sustituye a la anterior', () => {
  const m = (f, a) => R.medicion(f, a, 60, [{ id: 'dependencia', st: 'ok' }], ['mesa'], 'n3');
  let s = R.anotar([], m('2026-06-15', 40)); s = R.anotar(s, m('2026-06-17', 44)); s = R.anotar(s, m('2026-06-22', 45));
  assert.deepEqual(plano(s.map((x) => [x.f, x.a])), [['2026-06-17', 44], ['2026-06-22', 45]]);
  assert.equal(R.anotar(s, m('2026-06-23', null)).length, 2);
  assert.equal(R.anotar(s, R.medicion('2026-07-01', null, null, [], [], 'n3')).length, 2, 'sin cifras no se guarda');
});
test('las mediciones de dos equipos se suman, sin repetir semana', () => {
  const m = (f, a) => ({ f, a, e: 1, va: 'x', ve: 'x' });
  assert.deepEqual(plano(R.unir([m('2026-06-01', 1), m('2026-06-15', 3), m('2026-06-08', 2), m('2026-06-15', 4), m('2026-06-16', 5)]).map((x) => x.a)), [1, 2, 5]);
});
test('comprometer una mejora nunca baja la previsión y solo cuentan las metas con fecha por venir', () => {
  const { checks } = R.comprobar(datos()), hoy = R.siVerde(checks, [], P);
  for (const p of R.palancas(checks, P)) assert.ok(p.gana >= 0);
  const todas = R.palancas(checks, P).map((p) => p.id); let v = hoy; todas.forEach((_, i) => { const n = R.siVerde(checks, todas.slice(0, i + 1), P); assert.ok(n >= v); v = n; }); assert.equal(v, 100);
  const metas = R.metasDe({ metas: [{ id: '1', palanca: 'dependencia', especifica: 'a', fecha: '2026-09-01', estado: 'activa' }, { id: '2', palanca: 'procesos', especifica: 'b', fecha: '2026-01-01', estado: 'activa' }, { id: '3', palanca: 'sucesion', especifica: 'c', fecha: '', estado: 'activa' }, { id: '4', especifica: 'sin vincular', fecha: '2026-09-01', estado: 'activa' }] }, checks, H);
  const c = R.comprometido(checks, metas, null, P, H); assert.deepEqual(plano(c.ids), ['dependencia']); assert.equal(c.y, null);
  const medio = R.comprometido(checks, metas, { r: 0.5 }, P, H); assert.ok(medio.y > hoy && medio.y < medio.max);
});
test('etapas: no hay «Autónoma» sin prueba de ausencia ni con algo en rojo', () => {
  const ok = [{ id: 'dependencia', st: 'ok' }, { id: 'ausencia', st: 'ok' }];
  assert.equal(R.etapa(49, 50, ok).k, 'dependiente'); assert.equal(R.etapa(50, 50, ok).k, 'ordenacion'); assert.equal(R.etapa(95, 50, ok).k, 'autonoma'); assert.equal(R.etapa(95, 90, ok).k, 'excelente');
  assert.equal(R.etapa(95, 90, [{ id: 'ausencia', st: 'nd' }]).k, 'delegada'); assert.equal(R.etapa(95, 90, ok.concat({ id: 'caja', st: 'stop' })).k, 'delegada');
});
test('prueba de ausencia: cuenta la última del último año', () => {
  const st = (l) => R.comprobar(datos({ agenda: { ausencias: l } })).checks.find((x) => x.id === 'ausencia').st;
  assert.equal(st([{ fecha: '2026-05-01', dias: 10, esperaron: 0 }]), 'ok'); assert.equal(st([{ fecha: '2026-05-01', dias: 10, esperaron: 0 }, { fecha: '2026-06-01', dias: 2, esperaron: 5 }]), 'stop');
  assert.equal(st([{ fecha: '2024-05-01', dias: 10, esperaron: 0 }]), 'nd');
});
test('cuentas: con las de 2021–2024 de la empresa modelo se acerca a 2025, y avisa de cuándo se agota la caja', () => {
  const an = plano(A.modelo.historico()), c = R.cuentas({ anios: an }), s = Object.fromEntries(c.series.map((x) => [x.k, x]));
  assert.equal(c.ok, true);
  assert.ok(s.ventas.atras.error / s.ventas.atras.real < 0.05, 'ventas: ' + JSON.stringify(s.ventas.atras));
  assert.ok(Math.abs(s.cobro.atras.error) < 5); assert.ok(s.caja.atras.error < 60000);
  // La comprobación no usa el año que predice
  const sin = R.cuentas({ anios: an.slice(0, -1) }).series.find((x) => x.k === 'caja').prev[0]; assert.equal(Math.round(sin.y), Math.round(s.caja.atras.previsto)); assert.equal(sin.x, 2025);
  const caja = c.avisos.find((x) => x.k === 'caja'); assert.ok(caja, 'debe avisar de la caja'); assert.ok(caja.ya || (caja.anio >= 2026 && caja.anio <= 2028));
  assert.ok(s.cobro.prev[0].y > 86);
  for (const x of c.series) x.prev.forEach((q) => assert.ok(q.min <= q.y && q.y <= q.max));
});
test('cuentas: con menos de tres ejercicios o de ejemplo no se prevé nada', () => {
  const an = plano(A.modelo.historico()); assert.equal(R.cuentas({ anios: an.slice(-2) }).ok, false); assert.equal(R.cuentas({ ejemplo: true, anios: an }).ok, false); assert.equal(R.cuentas(null).ok, false);
});

const cta = (soc, ejercicio, o) => Object.assign({ soc, ejercicio, estado: 'cerrado', cifra_negocios: 1000000, aprovisionamientos: -600000, gastos_personal: -200000, otros_gastos: -100000, resultado_explotacion: 90000, amortizacion: -10000, tesoreria: 200000, deudores: 100000, deudas_lp: 50000, deudas_cp: 50000, resultado_neto: 60000 }, o);
test('cuentas del mapa: cada sociedad con las suyas, sin mezclar años ni contar medios ejercicios', () => {
  const C = [2023, 2024, 2025].flatMap((y, i) => [cta('a', y, { cifra_negocios: 1000000 + i * 100000 }), cta('b', y, { cifra_negocios: 500000 })]).concat([cta('a', 2026, { estado: 'provisional', hasta: '2026-09-30' }), cta('c', 2025, { desde: '2025-07-17', hasta: '2025-12-31' })]);
  const m = R.deMapa(C, [{ id: 'a', corto: 'Alfa' }, { id: 'b', corto: 'Beta' }]), s = Object.fromEntries(m.sociedades.map((x) => [x.id, x]));
  assert.deepEqual(plano([s.a.anios, s.a.fuera, s.c.anios, s.c.fuera]), [[2023, 2024, 2025], [2026], [], [2025]]);
  assert.equal(s.a.historico.anios[2].ventas, 1200000); assert.equal(s.a.historico.anios[0].ebitda, 100000);
  assert.equal(m.suma.historico.anios[2].ventas, 1700000); assert.deepEqual(plano(m.suma.socs), ['Alfa', 'Beta']);
  assert.equal(R.cuentas(s.a.historico).ok, true); assert.equal(R.cuentas(s.c.historico).ok, false);
});
test('cuentas: una cifra que salta de un año a otro no se prevé', () => {
  const a = (anio, ventas) => ({ anio, ventas, ebitda: 100, tesoreria: 1000 });
  const s = R.cuentas({ anios: [a(2023, 100), a(2024, 5000), a(2025, 900)] }).series; assert.equal(s.find((x) => x.k === 'ventas').fiable, false); assert.equal(s.find((x) => x.k === 'caja').fiable, true);
  assert.ok(R.cuentas({ anios: plano(A.modelo.historico()) }).series.every((x) => x.fiable));
});
