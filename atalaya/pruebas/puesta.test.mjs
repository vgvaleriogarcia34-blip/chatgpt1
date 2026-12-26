// Atalaya · «Poner al día»: qué se trae de una carpeta a otra (js/puesta-core.js) con los módulos reales de Atalaya, sin
// navegador. Empresas y personas inventadas. Uso: node --test pruebas/puesta.test.mjs
import test from 'node:test';
import S from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const W = { console, setTimeout, clearTimeout, Intl, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, document: { addEventListener() {}, createElement: () => ({ style: {} }), querySelector: () => null, readyState: 'loading' }, location: { pathname: '/x', hash: '' } }; W.window = W; W.globalThis = W; vm.createContext(W);
for (const f of ['content', 'sectors', 'engine', 'financials', 'rumbo-core', 'mesa-comun', 'puesta-core']) vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), W, { filename: f });
// Los objetos vienen de otro contexto: se comparan por su contenido
const J = (x) => JSON.parse(JSON.stringify(x)), A = Object.assign({}, S, { deepEqual: (a, b, m) => S.deepEqual(J(a), J(b), m) });
const At = W.Atalaya, X = At.puesta; let n = 0;
const vacio = (nombre) => ({ empresaNombre: nombre, ejemplo: false, sinDatos: true, sector: 'industria', empresa: { ventas: 0, margen: 0, personal: 0, plantilla: 0, fijos: 0, caja: 0, deudaViva: 0, dso: 0 }, inversion: {}, humano: {} });
const H = { fin: At.fin, deMapa: At.rumbo.deMapa, simVacio: vacio, esEjemplo: (s) => !s || !s.empresa || (s.ejemplo !== false && !s.sinDatos), planEjemplo: (p) => !!p.ej, accEjemplo: () => false, mesa: At.mesa, hoy: '2026-03-01', uid: (p) => p + ++n };
const cta = (soc, ejercicio, v) => ({ soc, ejercicio, estado: 'cerrado', cifra_negocios: v, aprovisionamientos: -v * 0.6, gastos_personal: -v * 0.2, otros_gastos: -v * 0.1, tesoreria: 50000, deudas_lp: 80000, deudas_cp: 20000, resultado_neto: v * 0.05 });
const base = () => ({ ficha: { id: 'principal', nombre: 'Alfa Ficticia, S.L.' }, sociedad: null, sim: null, est: null, per: null, iv: null, agenda: At.mesa.vacia(), mapa: { sociedades: [{ id: 'a', nombre: 'ALFA FICTICIA SL' }, { id: 'b', nombre: 'Beta Ficticia, S.L.' }], cuentas: [cta('a', 2023, 900000), cta('a', 2024, 1000000), cta('b', 2024, 5)] } });
const de = (D, id) => X.lineas(D, H).find((l) => l.id === id), pon = (D, f) => X.aplicar(X.lineas(D, H).filter(f || ((l) => l.st === 'falta')), D);

test('cuentas oficiales: solo las de su sociedad, por ejercicio, y rellenan «La empresa hoy»', () => {
  const D = base(); A.deepEqual(X.lineas(D, H).map((l) => [l.id, l.st]), [['cuentas.2023', 'falta'], ['cuentas.2024', 'falta']]); A.deepEqual(pon(D), ['sim']);
  A.deepEqual(D.sim.historico.anios.map((a) => a.anio), [2023, 2024]); A.equal(D.sim.empresa.ventas, 1000000); A.equal(D.sim.empresa.margen, 40); A.equal(D.sim.empresa.caja, 50000); A.equal(D.sim.empresa.deudaViva, 100000); A.equal(D.sim.ejemplo, false); A.equal(D.sim.dados['empresa.ventas'], 'cuentas');
  A.ok(X.lineas(D, H).every((l) => l.st === 'igual'), 'traer dos veces no cambia nada: ' + JSON.stringify(X.lineas(D, H).filter((l) => l.st !== 'igual'))); A.equal(D.sim.historico.anios.length, 2);
});
test('lo que no coincide se pregunta y no se pisa; lo escrito a mano se respeta al rellenar', () => {
  const D = base(); D.sim = vacio('x'); Object.assign(D.sim, { sinDatos: false, dados: { 'empresa.caja': 'usted' }, historico: { anios: [{ anio: 2024, ventas: 700000, costeVentas: 600000 }] } }); Object.assign(D.sim.empresa, { ventas: 700000, caja: 12345 });
  const c = de(D, 'cuentas.2024'); A.equal(c.st, 'distinto'); A.match(c.hay, /ventas 700\.000/); A.match(c.viene, /ventas 1\.000\.000/); A.equal(de(D, 'cuentas.2024.faltan').st, 'falta');
  pon(D); A.equal(D.sim.historico.anios.find((a) => a.anio === 2024).ventas, 700000, 'sin elegir, se queda'); A.equal(D.sim.empresa.caja, 12345); A.equal(D.sim.historico.anios.find((a) => a.anio === 2024).tesoreria, 50000);
  A.equal(de(D, 'hoy.caja').st, 'distinto'); A.match(de(D, 'hoy.caja').nota, /cierre de 2024/); pon(D, (l) => l.id === 'cuentas.2024'); A.equal(D.sim.historico.anios.find((a) => a.anio === 2024).ventas, 1000000);
});
test('si ninguna sociedad se llama como la empresa no se adivina: se elige', () => { const D = base(); D.ficha.nombre = 'Otra Ficticia'; A.equal(X.lineas(D, H).length, 0); A.deepEqual(X.sociedadesConCuentas(D).map((s) => s.id), ['a', 'b']); D.sociedad = 'a'; A.equal(X.lineas(D, H).length, 2); });
test('datos de ejemplo: no salen ni se mezclan con los de verdad', () => {
  const D = base(); D.sim = { ejemplo: true, sector: 'industria', empresa: { ventas: 4200000, caja: 1 }, historico: { ejemplo: true, anios: [{ anio: 2022, ventas: 1 }] } }; D.est = { plan: { ej: true, acciones: [{ id: '1', accion: 'x' }] } }; D.iv = { propuesta: { dim: {} } };
  A.ok(!X.lineas(D, H).some((l) => /tareas|propuesta|plantilla/.test(l.id))); pon(D); A.equal(D.sim.empresa.ventas, 1000000); A.deepEqual(D.sim.historico.anios.map((a) => a.anio), [2023, 2024]);
});
test('plantilla, organigrama y tareas: sin duplicar', () => {
  const D = base(); D.mapa = null; D.sim = vacio('x'); D.sim.sinDatos = false; Object.assign(D.sim.empresa, { ventas: 10, plantilla: 9 }); D.per = { personas: [{ id: 'p0', nombre: 'Ana Ruiz Prueba' }], puestos: [], equipos: [] };
  D.est = { personas: { organigrama: { nodos: [{ id: 'n1', persona: 'ana ruiz prueba', puesto: 'Gerencia' }, { id: 'n2', persona: 'Luis Pons Prueba', puesto: 'Taller', jefe: 'n1' }, { id: 'n3', persona: '6 personas', puesto: 'Montaje' }] } }, plan: { acciones: [{ id: 'k1', accion: 'Renovar póliza' }, { id: 'k2', accion: 'Cerrada', estado: 'Hecha' }] } };
  A.equal(de(D, 'plantilla').st, 'distinto'); const t = pon(D); A.deepEqual(t.sort(), ['agenda', 'per']); A.deepEqual(D.per.personas.map((p) => p.nombre), ['Ana Ruiz Prueba', 'Luis Pons Prueba']); A.equal(D.per.personas[1].responsable, 'p0'); A.equal(D.per.personas[1].consentimiento, false); A.deepEqual(D.per.puestos.map((q) => q.nombre), ['Taller']);
  A.deepEqual(Array.from(D.agenda.tareas, (x) => x.t), ['Renovar póliza']); A.equal(de(D, 'organigrama').st, 'igual'); A.equal(de(D, 'tareas').st, 'igual');
});
test('cada carpeta enseña primero lo suyo', () => { const D = base(), l = X.lineas(D, H), r = X.repartir(l, 'sim', 'historia'); A.equal(r.aqui.length, 2); A.equal(X.repartir(l, 'sim', 'plan').mundo.length, 2); A.equal(X.repartir(l, 'mapa', 'cta').resto.length, 2); A.equal(X.repartir(l, 'rumbo', 'etapa').aqui.length, 2); });
