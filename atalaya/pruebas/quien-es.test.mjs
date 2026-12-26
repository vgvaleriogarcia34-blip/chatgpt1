// Atalaya · ¿persona o inmueble?, limpieza de la plantilla y notas sin datos. Todo inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const Q = createRequire(import.meta.url)('../js/quien-es.js'), lee = (f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');

test('un inmueble no es una persona, y un apellido corriente no es un inmueble', () => {
  for (const n of ['140.000', 'Villaficta 2', 'Local Alcor', 'Edificio Prueba', '', '12 %']) assert.ok(Q.raro(n), n);
  for (const n of ['Ana Ruiz', 'Luis Plaza Solar', 'Marta Calle', 'José', 'Núria Vila']) assert.ok(!Q.raro(n), n);
});
test('de qué es una tabla, por sus columnas y por sus nombres', () => {
  const t = (cabecera, nombres) => Q.deTabla({ cabecera, nombres });
  assert.equal(t(['Nombre', 'Provincia', 'Coste', 'Categoría', 'Beneficio'], ['Villaficta', 'Alcorejo', 'Montefalso']), 'activos', 'sin números en los nombres también');
  assert.equal(t(['Nombre', 'Categoría', 'Coste'], ['Villaficta 1', 'Villaficta 2', '140.000']), 'activos');
  assert.equal(t(['Proyecto', 'Área', 'Coste'], []), 'activos');
  assert.equal(t(['Nombre', 'Puesto', 'Salario'], ['Ana', 'Luis']), 'personas');
  assert.equal(t(['Empleado', 'Departamento', 'Coste empresa'], ['Ana Ruiz', 'Luis Pons']), 'personas');
  assert.equal(t(['Nombre', 'Coste'], ['Ana Ruiz', 'Luis Pons', 'Eva Sanz']), 'personas');
  assert.equal(t(['Nombre', 'Coste'], ['Alfa', 'Beta', 'Gamma']), '', 'ante la duda, nadie');
  assert.equal(t(['Área', 'Coste'], []), 'personas');
});
const per0 = () => ({ personas: [{ id: 'a', nombre: 'Ana Ruiz', puestoId: 'q1', area: 'Dirección', alta: '2026-01-02' }, ...['Villaficta 1', 'Villaficta 2', '140.000', 'Alcorejo', 'Montefalso', 'Local Uno'].map((nombre, i) => ({ id: 'x' + i, nombre, puestoId: 'q2', area: '', alta: '2026-12-01' }))],
  puestos: [{ id: 'q1', nombre: 'Gerencia', mision: 'Dirigir' }, { id: 'q2', nombre: 'Vivienda', mision: '', disc: null, roles: [] }], equipos: [{ id: 'e', miembros: ['a', 'x0'] }] });
test('dudosas: toda la lista que entró a la vez, nunca quien tiene algo trabajado', () => {
  const p = per0(); assert.deepEqual(Q.dudosas(p.personas).map((x) => x.id), ['x0', 'x1', 'x2', 'x3', 'x4', 'x5']);
  p.personas[1].disc = { D: 1 }; p.personas[2].consentimiento = true; assert.ok(!Q.dudosas(p.personas).some((x) => ['x0', 'x1'].includes(x.id)));
  assert.ok(!Q.dudosas(per0().personas, ['x3']).some((x) => x.id === 'x3'), 'lo que alguien dijo que es persona no vuelve a salir');
  assert.deepEqual(Q.dudosas([{ id: '1', nombre: 'Ana', alta: 'h' }, { id: '2', nombre: 'Luis', alta: 'h' }]), []);
});
test('limpiar: se quita de los tres sitios y lo demás no se toca', () => {
  const R = { $: null, $$: null, esc: (x) => x }, ctx = { window: { Atalaya: { personas: R, quienEs: Q } } }; vm.createContext(ctx); vm.runInContext(lee('personas/limpieza.js'), ctx);
  const est = { personas: { areas: [{ area: 'Dirección', personas: 1 }, { area: 'Vivienda', personas: 6 }], organigrama: { nodos: [{ persona: '6 personas' }] } }, tiempos: { personas: [{ nombre: 'Ana Ruiz' }, { nombre: 'Villaficta 1' }, { nombre: 'Alcorejo' }], registros: [{ persona: 'Alcorejo' }] }, origen: { cargado: { plantilla: {}, ventas: {} }, archivos: [{ archivo: 'f1', cargas: [{ tipo: 'plantilla' }] }, { archivo: 'f2', cargas: [{ tipo: 'ventas' }] }] } };
  const sim = { empresa: { plantilla: 7, ventas: 5 }, dados: { 'empresa.plantilla': 'cuentas' } }, d = { per: per0(), est, sim }, copia = JSON.stringify(d), r = JSON.parse(JSON.stringify(R.limpiar(d, ['x0', 'x1', 'x2', 'x3', 'x4', 'x5'])));
  assert.equal(JSON.stringify(d), copia, 'no cambia lo que recibe'); assert.deepEqual(r.per.personas.map((p) => p.id), ['a']); assert.deepEqual(r.per.puestos.map((q) => q.id), ['q1']); assert.deepEqual(r.per.equipos[0].miembros, ['a']);
  assert.deepEqual(r.est.personas.areas.map((a) => a.area), ['Dirección']); assert.ok(!r.est.personas.organigrama); assert.deepEqual(r.est.tiempos.personas.map((p) => p.nombre), ['Ana Ruiz', 'Alcorejo'], 'quien tiene horas anotadas se queda');
  assert.equal(r.sim.empresa.plantilla, 1); assert.equal(r.sim.empresa.ventas, 5); assert.deepEqual(r.out.archivos, ['f1']); assert.deepEqual(Object.keys(r.est.origen.cargado), ['ventas']);
  assert.equal(R.limpiar({ per: per0(), est: null, sim: { empresa: { plantilla: 40 } } }, ['x0']).sim.empresa.plantilla, 40, 'una plantilla escrita a mano se respeta');
});
test('equipo sin respuestas: sin nota, y una casilla vacía no puntúa', () => {
  const G = { Atalaya: {}, console, localStorage: { getItem: () => null, setItem() {} } }; G.window = G; vm.createContext(G); for (const f of ['sectors.js', 'engine.js']) vm.runInContext(lee(f), G);
  const A = G.Atalaya, s = A.defaultState(); Object.keys(s.humano).forEach((k) => { s.humano[k] = 0; }); s.empresa = Object.assign(A.defaultState().empresa, { plantilla: 5 });
  let h = A.humanReadiness(s, null); assert.equal(h.sinDatos, true); assert.ok(h.dims.find((d) => d.key === 'fundador').nd);
  s.dados = { 'humano.dependencia': 'pregunta' }; assert.ok(!A.humanReadiness(s, null).dims.find((d) => d.key === 'fundador').nd, 'un cero contestado sí cuenta');
  h = A.humanReadiness(A.defaultState(), null); assert.equal(h.sinDatos, false); assert.ok(h.dims.every((d) => !d.nd)); const W = { mando: 0.16, absorcion: 0.12, fundador: 0.14, procesos: 0.13, estabilidad: 0.09, reclutamiento: 0.1, aprendizaje: 0.1, sucesion: 0.09, carga: 0.07 };
  assert.ok(Math.abs(h.score - h.dims.reduce((a, d) => a + d.score * W[d.key], 0)) < 1e-9, 'con todo contestado, la misma nota de siempre');
});
