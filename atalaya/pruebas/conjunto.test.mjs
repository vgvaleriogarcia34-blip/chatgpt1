// Atalaya · el conjunto de las sociedades y dónde está el dinero (datos inventados). Uso: node --test pruebas/conjunto.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), J = req('../js/conjunto-core.js'), F = req('../js/foto-core.js');
const cta = (soc, ejercicio, o) => ({ id: soc + ejercicio, soc, ejercicio, fuente: `Modelo 200 ${ejercicio}`, capital: 3000, patrimonio_neto: 50000, activo_total: 300000, activo_no_corriente: 100000, tesoreria: 40000, deudores: 60000, existencias: 100000, acreedores: 50000, deudas_cp: 50000, deudas_lp: 150000, cifra_negocios: 500000, resultado_explotacion: 30000, amortizacion: -10000, gastos_personal: -100000, otros_gastos: -50000, resultado_neto: 20000, ...o });
const d = { sociedades: [{ id: 'a', nombre: 'Alfa Ficticia' }, { id: 'b', nombre: 'Beta Ficticia' }, { id: 'c', nombre: 'Gamma Ficticia' }], cuentas: [cta('a', 2024), cta('a', 2025, { patrimonio_neto: 70000, activo_total: 420000, existencias: 230000, tesoreria: 10000, deudas_lp: 250000, activo_no_corriente: 120000 }), cta('b', 2025, { cifra_negocios: 100000 })] };
const r = F.construir(d), S = r.sociedades.map((s) => ({ id: s.id, n: s.n, serie: r.series[s.id] || [] }));
test('el flujo cuadra con el balance entero: origen y destino suman lo mismo', () => {
  const f = J.flujo(S[0].serie[0], S[0].serie[1]); assert.equal(f.caja, -30000); assert.equal(f.v.beneficio, 20000); assert.equal(f.v.existencias, -130000); assert.equal(f.v.deuda, 100000); assert.equal(f.v.fijo, -30000); assert.equal(f.v.amortizacion, 10000); assert.equal(f.v.patrimonio, 0); assert.equal(f.v.resto, 0);
  const a = J.analisis(S), u = a.F[0], t = (l) => l.reduce((s, x) => s + x.v, 0); assert.equal(Math.round(t(u.usos)), Math.round(t(u.origenes))); assert.equal(u.usos.reduce((s, x) => s + x.e, 0), 100);
});
test('solo entran las que tienen dos cierres seguidos, y se dice cuáles no', () => { const a = J.analisis(S); assert.deepEqual(a.socs, ['Alfa Ficticia']); assert.deepEqual(a.fuera, ['Beta Ficticia', 'Gamma Ficticia']); assert.equal(a.desde, 2024); assert.match(a.lect[0], /ganó 20\.000 €.*bajó 30\.000 €/); });
test('lo que el documento no detalla va a «Otros movimientos», nunca a cero', () => { const s = S[0].serie.map((x) => ({ ...x, saldos: null, cobrar: null })), f = J.flujo(...s); assert.equal(f.v.cobrar, null); assert.ok(f.falta.includes('cobrar')); const z = J.flujo({ ...s[0], cobrar: 60000, fijo: null }, s[1]); assert.equal(z.v.amortizacion, null); assert.ok(Math.abs(Object.values(z.v).reduce((a, b) => a + (b || 0), 0) - z.caja) < 1); });
test('un saldo con el signo cambiado cuenta en el cambio, se avisa, y la deuda de la suma dice de quién falta', () => {
  const e = F.construir({ ...d, cuentas: [cta('a', 2024), cta('a', 2025, { deudas_cp: -20000, tesoreria: 40000 }), cta('b', 2024), cta('b', 2025)] }), Z = e.sociedades.map((s) => ({ id: s.id, n: s.n, serie: e.series[s.id] || [] })), a = J.analisis(Z);
  assert.equal(Z[0].serie[1].deudaCP, null); assert.equal(a.F[0].v.deuda, -70000); assert.deepEqual(a.raros, ['Alfa Ficticia']); assert.match(a.lect.join(' '), /Alfa Ficticia hay saldos con el signo cambiado/); const c = J.cifras(Z); assert.equal(c.deuda, null); assert.deepEqual(c.deudaDe, { v: 200000, sin: ['Alfa Ficticia'] });
  const p = J.analisis([Z[1], { ...Z[0], serie: Z[0].serie.map((x) => ({ ...x, saldos: null, deudaLP: null })) }]); assert.deepEqual(p.sin.deu, ['Alfa Ficticia']);
});
test('años que no son seguidos o sin caja: no hay análisis', () => { assert.equal(J.flujo(S[0].serie[0], { ...S[0].serie[1], anio: 2026 }), null); assert.equal(J.flujo({ ...S[0].serie[0], caja: null }, S[0].serie[1]), null); assert.equal(J.analisis([]), null); });
test('la suma es de las que tienen el mismo ejercicio; sin dato no hay cociente', () => {
  const c = J.cifras(S); assert.equal(c.n, 2); assert.equal(c.ventas, 600000); assert.equal(c.deuda, 500000); assert.equal(c.anio, 2025); assert.ok(c.ebitdaPct > 13 && c.ebitdaPct < 13.4);
  const p = J.cifras([S[0], { ...S[1], serie: [{ ...S[1].serie[0], ebitda: null, caja: null }] }]); assert.equal(p.ebitdaPct, null); assert.equal(p.mesesCaja, null); assert.deepEqual(p.parcial.caja, ['Beta Ficticia']); assert.equal(J.cifras([]).sinDatos, true);
});
