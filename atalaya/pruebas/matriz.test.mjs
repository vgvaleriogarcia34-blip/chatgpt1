// Atalaya · matriz de la empresa (js/matriz-core.js) con la previsión real del Rumbo, sin navegador. Datos inventados.
// Uso: node --test pruebas/matriz.test.mjs
import test from 'node:test';
import A from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url); ['catalogo', 'rumbo-core', 'matriz-core'].forEach((f) => { globalThis.window = globalThis; req(`../js/${f}.js`); });
const { matriz: Z, rumbo: R, catalogo: C } = globalThis.Atalaya, st = (n) => (n == null ? '' : n >= 70 ? 'ok' : n >= 50 ? 'warn' : 'stop');
const arbol = (n, tend) => ({ mundos: [...new Set(Object.keys(n).map((k) => k.split('.')[0]))].map((k) => ({ k, n: k, areas: [{ n: 'a', modulos: Object.keys(n).filter((c) => c.startsWith(k + '.')).map((c) => ({ clave: c, k: c.split('.')[1], n: c, nota: n[c], st: st(n[c]), puntos: [], tendencia: (tend || {})[c] || null })) }] })) });
const arma = (n, o) => Z.construir(Object.assign({ arbol: arbol(n, o && o.tend), serie: [], hoy: '2026-06-01', inercia: R.inercia }, o)), fila = (r, c) => r.filas.find((f) => f.clave === c);

test('los enlaces apuntan a carpetas que existen y ninguna depende de sí misma', () => {
  const ids = new Set(Object.entries(C.DATOS).flatMap(([k, d]) => (d.areas || []).flatMap((a) => a[2].map((x) => k + '.' + x[0])))); Z.ENLACES.forEach(([a, b, por]) => { A.ok(ids.has(a), a); A.ok(ids.has(b), b); A.notEqual(a, b); A.ok(por); });
  A.equal(new Set(Z.ENLACES.map((e) => e[0] + '>' + e[1])).size, Z.ENLACES.length, 'repetidos');
});
test('arrastra de forma directa e indirecta, sin dar vueltas', () => {
  const r = arma({ 'est.compras': 20, 'est.margen': 80, 'est.dinero': 80, 'est.tesoreria': 80, 'mesa.metas': 60, 'est.plan': 60 }), c = fila(r, 'est.compras');
  A.deepEqual(c.campos, { margen: 'propio', caja: 'arrastra' }); A.equal(c.alcance, 3); A.equal(r.raiz.clave, 'est.compras'); A.equal(fila(r, 'mesa.metas').alcance, 1, 'ciclo plan ↔ metas');
});
test('primero la caja: una tesorería en rojo va antes que otra carpeta que arrastre más', () => { const r = arma({ 'est.tiempos': 0, 'est.lean': 0, 'est.margen': 80, 'est.dinero': 80, 'est.tesoreria': 10, 'est.expansion': 80 }); A.ok(fila(r, 'est.tiempos').alcance > fila(r, 'est.tesoreria').alcance); A.equal(r.raiz.clave, 'est.tesoreria'); A.equal(r.filas[0].clave, 'est.tesoreria'); A.equal(r.pend[0].clave, 'est.tesoreria'); A.equal(r.regla, 'caja'); });
test('la primera es la que está en rojo y más arrastra; lo que no tiene nota no entra', () => { const r = arma({ 'est.valoracion': 0, 'est.compras': 30, 'est.margen': 90, 'est.lean': null }); A.equal(r.filas[0].clave, 'est.compras'); A.equal(r.sinNota, 1); A.equal(fila(r, 'est.lean'), undefined); });
test('se está formando: verde o ámbar que depende de un rojo, con su motivo', () => { const r = arma({ 'est.cobros': 10, 'est.tesoreria': 75, 'est.impuestos': 90 }); A.deepEqual(r.formando.map((x) => x.f.clave), ['est.tesoreria']); A.match(r.formando[0].por[0].por, /cobra tarde/); });
test('hacia dónde va: nada, tendencia o previsión con margen, según lo que haya', () => {
  A.equal(fila(arma({ 'est.margen': 60 }), 'est.margen').va.tipo, 'nada'); const t = arma({ 'est.margen': 60 }, { tend: { 'est.margen': { st: 'baja', antes: 70, f: '2026-05-01' } } }); A.equal(fila(t, 'est.margen').va.tipo, 'tendencia'); A.equal(t.formando.length, 1);
  const serie = [['2026-03-02', 84], ['2026-04-06', 76], ['2026-05-04', 68], ['2026-06-01', 60]].map(([f, n]) => ({ f, v: 'n3', m: { 'est.margen': n } })), v = fila(arma({ 'est.margen': 60 }, { serie, ver: 'n3' }), 'est.margen').va;
  A.equal(v.tipo, 'prevision'); A.equal(v.st, 'baja'); A.ok(v.y < 45 && v.min <= v.y && v.max >= v.y, JSON.stringify(v)); A.equal(v.f, '2026-08-30'); A.equal(fila(arma({ 'est.margen': 60 }, { serie, ver: 'n4' }), 'est.margen').va.tipo, 'nada', 'fotos calculadas de otra forma');
});
