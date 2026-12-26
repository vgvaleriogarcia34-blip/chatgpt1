// Atalaya · auditoría integral: lo que dice la IA se comprueba contra lo que ha leído. Uso: node --test pruebas/practica.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../js/intervencion/practica-core.js');
test('voces: reparte frases sin perder ninguna; quien no estaba no habla', () => {
  const T = C.trocear('Hola, ¿qué tal va?\nVa bien. Vamos con retraso en la obra.'), V = C.montarVoces(T, [{ de: 1, a: 1, quien: 'Clara' }, { de: 2, a: 2, quien: 'Bruno' }, { de: 3, a: 3, quien: 'Otro Señor' }], [{ n: 'Clara' }, { n: 'Bruno' }]); const l = Array.isArray(V) ? V : V.turnos;
  assert.equal(T.length, 3); assert.deepEqual(l.map((x) => x.h), ['Clara', 'Bruno', C.SIN]); assert.equal(l.map((x) => x.t).join(' '), T.join(' '));
});
test('frase clara: con sus palabras y sin cifras nuevas', () => {
  const f = 'pues eso que el stock lo pedimos cuando falta y no sabemos cuánto hay'; assert.ok(C.claraVale(f, 'El stock lo pedimos cuando falta y no sabemos cuánto hay.', '')); assert.ok(!C.claraVale(f, 'El stock vale 30.000 euros y lo pedimos cuando falta.', '')); assert.ok(!C.claraVale(f, 'La dirección comercial necesita una estrategia digital urgente.', ''));
});
test('documentos: sin su frase literal, el punto queda sin prueba', () => {
  const D = [{ n: 'Póliza.pdf', texto: 'La póliza de crédito vence el 3 de marzo de 2027 en la oficina central.' }], R = C.revisarPuntos({ puntos: [{ i: 1, estado: 'ok', documento: 'Póliza.pdf', cita: 'La póliza de crédito vence el 3 de marzo de 2027', nota: 'Vence en marzo.' }, { i: 2, estado: 'ok', documento: 'Póliza.pdf', cita: 'El banco garantiza la renovación automática', nota: 'Todo bien.' }] }, 3, D);
  assert.equal(R[0].e, 'ok'); assert.equal(R[0].doc, 'Póliza.pdf'); assert.equal(R[1].e, 'falta'); assert.equal(R[2].e, 'falta');
});
test('informe: ni cifras nuevas ni comillas ni áreas que no existen', () => {
  const d = { areas: [{ area: 'fin' }], n: 20 }, r = C.revisarInforme({ resumen: 'La caja no llega y hacen falta 50.000 euros ya.', areas: [{ area: 'fin', situacion: 'La caja se mira cuando falta dinero en el banco.' }, { area: 'xxx', situacion: 'Un área que no existe en la empresa de verdad.' }] }, d, ['fin']);
  assert.equal(r.resumen, ''); assert.deepEqual(Object.keys(r.areas), ['fin']);
});
