// Atalaya · mapa del ecosistema: cálculo del árbol (js/ecosistema-core.js), sin navegador. Datos inventados.
// Uso: node --test pruebas/ecosistema.test.mjs
import test from 'node:test';
import A from 'node:assert/strict';
import { createRequire } from 'node:module';
createRequire(import.meta.url)('../js/ecosistema-core.js');
const E = globalThis.Atalaya.ecosistema, V = { ok: 1, warn: 0.5, stop: 0 };
const puntuar = (l) => { const p = l.filter((x) => V[x.st] != null), w = p.reduce((a, x) => a + x.peso, 0); return p.length ? { n100: Math.round(p.reduce((a, x) => a + x.peso * V[x.st], 0) / w * 100) } : null; };
const evaluar = (p) => ({ areas: p.filter((x) => x.tipo === 'area').map((x) => ({ ...x, estado: x.estado })) });
const mundo = (k, mods, lock) => ({ k, n: k, c: '#fff', href: k + '.html', lock, areas: [{ k: 'a', n: 'Área', modulos: mods.map((m) => ({ k: m, n: m, href: k + '.html#' + m })) }] });
const M = [mundo('sim', ['empresa', 'riesgos', 'otro']), mundo('est', ['caja', 'plan', 'compras', 'lean']), mundo('per', ['personas'], true), mundo('iv', []), mundo('mapa', ['mapa', 'riesgos', 'docs'])];
const nota = { global: 5.5, mundos: {
  simulador: { nota: 6, puntos: [{ st: 'ok', peso: 1, t: 'a', zona: 'empresa' }, { st: 'stop', peso: 1, t: 'b', zona: 'riesgos' }, { st: 'warn', peso: 1, t: 'c', zona: 'suelta' }] },
  estrategia: { nota: 5, puntos: [{ st: 'warn', peso: 1, t: 'd', zona: 'caja' }, { tipo: 'area', st: 'area', zona: 'plan', estado: 'sindoc', exig: 'e', falta: 'el plan' }, { tipo: 'area', st: 'area', zona: 'compras', estado: 'noaplica' }, { tipo: 'area', st: 'area', zona: 'lean', estado: 'pendiente', exig: 'r' }] } } };
const arma = (o) => E.construir(Object.assign({ mundos: M, nota, triaje: null, soc: null, serie: [], hoy: '2026-03-01', puntuar, evaluar }, o));
const mod = (r, cl) => r.mundos.flatMap((w) => w.areas.flatMap((a) => a.modulos)).find((x) => x.clave === cl);

test('cada carpeta lleva la nota de sus comprobaciones; sin comprobaciones, gris', () => {
  const r = arma(); A.equal(mod(r, 'sim.empresa').st, 'ok'); A.equal(mod(r, 'sim.riesgos').st, 'stop'); A.equal(mod(r, 'sim.otro').nota, null); A.equal(mod(r, 'sim.otro').st, '');
  A.equal(r.global, 55); A.equal(r.mundos[0].nota, 60); A.deepEqual(r.mundos[0].sueltos.map((x) => x.t), ['c'], 'nada se pierde aunque no tenga carpeta');
});
test('sistema estratégico: esencial sin documentación, en gris y con lo que falta (nunca un 0); la que no aplica o es recomendada, gris', () => {
  const r = arma(); A.equal(mod(r, 'est.plan').nota, null); A.equal(mod(r, 'est.plan').st, ''); A.equal(mod(r, 'est.plan').falta, 'el plan'); A.equal(mod(r, 'est.compras').st, ''); A.match(mod(r, 'est.compras').motivo, /no aplica/); A.equal(mod(r, 'est.lean').st, '');
});
test('mundo sin nota (datos de ejemplo) o fuera del plan: gris y con su motivo, sin colores', () => {
  const r = arma({ nota: { global: null, mundos: { simulador: { nota: null, motivo: 'datos de ejemplo', puntos: nota.mundos.simulador.puntos } } } });
  A.equal(mod(r, 'sim.riesgos').st, ''); A.equal(r.mundos[0].motivo, 'datos de ejemplo'); A.equal(r.mundos[2].bloqueado, true); A.equal(r.mundos[2].areas.length, 0); A.equal(r.rojos, 0);
});
test('auditoría: el triaje por áreas, con semáforo y sin nota inventada', () => {
  const r = arma({ triaje: { areas: [{ id: 'fin', n: 'Finanzas', st: 'stop' }, { id: 'com', n: 'Clientes', st: 'ok' }] } }), iv = r.mundos.find((w) => w.k === 'iv');
  A.equal(iv.st, 'stop'); A.equal(iv.nota, null); A.equal(mod(r, 'iv.fin').st, 'stop'); A.equal(arma().mundos.find((w) => w.k === 'iv').st, '');
});
test('mapa societario: riesgos, porcentajes y documentos; lo de fuera del grupo no cuenta', () => {
  const soc = { sociedades: [{ id: 'a', corto: 'A', documentada: true, socios: [{}], reparto_dudoso: true }, { id: 'z', fuera_grupo: true, documentada: true }], riesgos: [{ soc: 'a', nivel: 'rojo', peso: 90, titulo: 'R' }, { soc: 'z', peso: 99, titulo: 'fuera' }, { soc: 'a', peso: 95, estado: 'resuelto' }], faltantes: [{ soc: 'a', documento: 'D', estado: 'falta' }] };
  const r = arma({ soc }); A.match(mod(r, 'mapa.riesgos').puntos[0].t, /^1 riesgo inminente/); A.equal(mod(r, 'mapa.riesgos').st, 'stop'); A.equal(mod(r, 'mapa.mapa').st, 'warn'); A.equal(mod(r, 'mapa.docs').st, 'warn'); A.equal(r.global, 55, 'no cambia la nota de la empresa');
  A.equal(arma({ soc: { sociedades: [] } }).mundos.find((w) => w.k === 'mapa').st, '');
});
test('fotos: una por semana, dos equipos se juntan y la tendencia pide tres semanas', () => {
  const s = E.unir([{ f: '2026-02-03', m: { 'sim.riesgos': 40 } }, { f: '2026-02-02', m: { 'sim.riesgos': 90 } }, { f: '2026-01-20', m: { 'sim.riesgos': 60 } }]); A.deepEqual(s.map((x) => x.f), ['2026-01-20', '2026-02-03']);
  A.equal(E.anterior(s, '2026-02-10').f, '2026-01-20'); A.equal(E.anterior(s, '2026-02-05'), null); A.equal(E.anterior(s, '2026-09-01'), null); A.equal(E.anterior([{ f: '2026-02-01', v: 'n2', m: {} }], '2026-03-01', 'n3'), null, 'calculada de otra forma');
  const r = arma({ serie: [{ f: '2026-02-01', m: { 'sim.riesgos': 60, 'sim.empresa': 98 } }] }); A.equal(mod(r, 'sim.riesgos').tendencia.st, 'baja'); A.equal(mod(r, 'sim.empresa').tendencia.st, 'igual'); A.deepEqual(r.empeoran.map((x) => x.clave), ['sim.riesgos']); A.equal(arma().antes, null);
  A.deepEqual(E.fotos(nota, puntuar, evaluar), { sim: 60, 'sim.empresa': 100, 'sim.riesgos': 0, 'sim.suelta': 50, est: 50, 'est.caja': 50 });
});
