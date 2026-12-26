// Atalaya · las notas de la empresa: documental, societaria, de gobierno, operativa y global. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const N = createRequire(import.meta.url)('../js/notas.js');
const V = { ok: 1, warn: 0.5, stop: 0 }, puntuar = (l) => { const w = l.reduce((a, x) => a + (x.peso || 1), 0), n = Math.round(l.reduce((a, x) => a + (x.peso || 1) * V[x.st], 0) / w * 100); return { n100: n, st: n >= 70 ? 'ok' : n >= 50 ? 'warn' : 'stop' }; };
const pt = (st, zona, t = 'x', mas) => ({ st, zona, t, peso: 1, ...mas });
const base = (o = {}) => N.construir({ puntuar, mundos: { simulador: { puntos: [pt('ok', 'riesgos', 'Liquidez'), pt('ok', 'riesgos', 'Margen bruto')] }, estrategia: { puntos: [pt('ok', 'comercial')] } }, puntosMapa: [pt('ok', 'riesgos')], soc: { sociedades: [{ id: 'a', documentada: true }], faltantes: [] }, esenciales: { total: 4, entregadas: 4 }, checks: [{ pilar: 'decisiones', st: 'ok', peso: 3, t: 'd' }, { pilar: 'relevo', st: 'warn', peso: 2, t: 'r' }], ...o });
const de = (r, k) => r.notas.concat(r.pilares).find((x) => x.k === k);

test('con toda la documentación, un 10 documental; todo en verde, un 10 global', () => { const r = base(); assert.equal(de(r, 'documental').nota, 10); assert.equal(r.global, 10); assert.equal(r.provisional, false); assert.equal(de(r, 'gobierno').nota, 10); assert.equal(de(r, 'operativa').nota, 5); });
test('un papel que falta baja la documental y ninguna otra', () => {
  const r = base({ esenciales: { total: 4, entregadas: 1 }, soc: { sociedades: [{ id: 'a', documentada: true }, { id: 'b' }, { id: 'c', fuera_grupo: true }], faltantes: [{ estado: 'pendiente' }, { estado: 'recibido' }] } });
  assert.equal(de(r, 'documental').nota, 2.9); assert.match(de(r, 'documental').detalle, /1 de 4 áreas esenciales · 1 de 2 sociedades con escrituras · 1 documento pedido sin recibir/); assert.equal(r.global, 10); assert.equal(de(r, 'societaria').nota, 10);
  const c = base({ mundos: { simulador: { puntos: [pt('ok', 'riesgos', 'Liquidez'), pt('ok', 'riesgos', 'Margen bruto'), pt('warn', 'historia', 'Sin cuentas', { doc: true })] }, estrategia: { puntos: [pt('warn', 'tesoreria', 'datos pendientes', { cob: true })] } } }); assert.equal(de(c, 'liquidez').nota, 10, 'los datos por subir no bajan la liquidez');
});
test('sin familia protegida o sin liquidez la global no aprueba, aunque lo demás esté bien', () => {
  let r = base({ puntosMapa: [pt('stop', 'riesgos')] }); assert.equal(r.global, 4.9); assert.deepEqual(r.tope, ['familia']); assert.match(N.frase(r), /No pasa de 4,9 porque la protección de la familia/);
  r = base({ mundos: { simulador: { puntos: [pt('stop', 'riesgos', 'Liquidez'), pt('ok', 'riesgos', 'Margen bruto')] }, estrategia: { puntos: [] } } }); assert.ok(r.global <= 4.9); assert.deepEqual(r.tope, ['liquidez']);
});
test('sin liquidez o rentabilidad medidas no hay global; sin mapa o sin crecimiento, provisional; fuera de plan, no', () => {
  let r = base({ mundos: { simulador: { puntos: [pt('ok', 'riesgos', 'Liquidez')] } } }); assert.equal(r.global, null); assert.match(r.motivo, /rentabilidad/); assert.match(N.frase(r), /Sin nota global/);
  r = base({ puntosMapa: [pt('nd', 'mapa')], soc: { sociedades: [], faltantes: [] } }); assert.equal(r.global, 10); assert.equal(r.provisional, true); assert.deepEqual(r.sin, ['familia']); assert.match(de(r, 'societaria').motivo, /vacío/);
  r = base({ puntosMapa: null, soc: null, mapa: 'fuera' }); assert.equal(r.provisional, false); assert.match(de(r, 'familia').motivo, /plan/);
});
test('con dato en menos de un tercio de lo que mide, una nota no se da', () => {
  const r = base({ checks: [{ pilar: 'decisiones', st: 'ok', peso: 1, t: 'a' }, { pilar: 'metodo', st: 'nd', peso: 3, t: 'b' }] }); assert.equal(de(r, 'gobierno').nota, null); assert.match(de(r, 'gobierno').motivo, /1 de 2 comprobaciones/);
});
