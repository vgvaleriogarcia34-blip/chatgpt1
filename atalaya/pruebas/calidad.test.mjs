// Atalaya · control de calidad de los informes: reglas, nota y párrafos nuevos. Uso: node --test pruebas/calidad.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../js/calidad-core.js'), crit = (n, o) => ({ criterios: { claro: n, concreto: n, respaldado: n, util: n, profesional: n, ...o } });
test('la nota la calcula Atalaya: un criterio flojo o un fallo comprobado no dejan llegar a 9', () => {
  assert.equal(C.nota(crit(9.2), []).n, 9.2); assert.equal(C.nota(crit(10, { util: 6 }), []).n, 8); assert.equal(C.nota(crit(10), [{ t: 'x' }]).n, 8); assert.equal(C.nota(crit(8.96), []).n, 9); assert.equal(C.nota({ criterios: { claro: 9 } }, []), null); assert.equal(C.nota(crit(11), []), null); assert.equal(C.nota(null, []), null);
});
test('reglas: sin cuentas, sin sector, sin todas las sociedades, frase hablada, tabla ancha, sin honorarios', () => {
  const x = (o) => C.reglas({ clave: 'iv:auditoria', sector: 'Industria', texto: 'Alfa Ficticia y Beta Ficticia van bien.', sociedades: ['Alfa Ficticia', 'Beta Ficticia'], columnas: [5], ...o }).map((f) => f.t).join(' ');
  assert.equal(x({}), ''); assert.match(x({ sector: '' }), /sector/); assert.match(x({ texto: 'Alfa Ficticia va bien.' }), /Faltan: Beta Ficticia/); assert.match(x({ columnas: [9] }), /9 columnas/); assert.match(x({ texto: 'Alfa Ficticia y Beta Ficticia «bueno, pues eso lo llevo yo»' }), /frase hablada/); assert.match(x({ texto: 'Alfa Ficticia, Beta Ficticia: undefined' }), /rotos/);
  for (const k of ['est:cobros', 'mod:cobros']) { assert.equal(x({ clave: k, texto: 'El cobro va bien.' }), ''); assert.match(x({ clave: k, sector: '' }), /sector/); assert.match(x({ clave: k, sinDocumento: true }), /escritas a mano/); assert.match(x({ clave: k, texto: '«Cobros» no se puede evaluar en Alfa: faltan las facturas.' }), /información principal/); assert.ok(C.tipo(k)); }
  assert.equal(C.tipo('per:x'), '');
  assert.match(x({ clave: 'iv:propuesta', importe: false }), /honorarios/); assert.equal(x({ clave: 'iv:propuesta', importe: true }), ''); assert.match(x({ clave: 'iv:dinero', texto: 'No se dispone de las cuentas de Alfa Ficticia y Beta Ficticia' }), /información principal/);
});
test('un párrafo nuevo no trae cifras, nombres ni etiquetas que no estaban, ni se alarga sin medida', () => {
  const B = [{ i: 1, t: 'La empresa debe 20.000 € y conviene ordenarlo cuanto antes.' }, { i: 2, t: 'Segundo párrafo del informe para la dirección.', fijo: true }], base = B.map((b) => b.t).join('\n'), v = (t, i = 1) => C.cambios({ cambios: [{ i, t }] }, B, base);
  assert.equal(v('La empresa debe 20.000 €. Hay que ordenarlo cuanto antes.').L.length, 1); assert.equal(v('La empresa debe 30.000 € y conviene ordenarlo.').fuera, 1); assert.equal(v('La empresa debe 20.000 € a Banco Inventado y conviene ordenarlo.').fuera, 1); assert.equal(v('La empresa <b>debe</b> 20.000 € y hay que verlo.').fuera, 1); assert.equal(v('Este segundo párrafo para la dirección se alarga mucho más de lo que cabe en la hoja ya paginada.', 2).fuera, 1); assert.equal(v('Vale.').fuera, 1); assert.equal(v('Otro texto que no toca.', 9).L.length, 0);
});
