// Atalaya · pruebas sin navegador de la unión de las partes de una lectura con IA (js/mapa/lectura.js)
// Las escrituras largas se leen ahora por partes A LA VEZ, cada una por separado, y el código une los resultados. Aquí se
// compara, con escrituras ficticias, el resultado de esa unión con el de la lectura seguida anterior (cada parte recibía lo
// leído antes y devolvía el JSON completo, unido con fusionarLectura): mismo encabezamiento, mismos socios finales (también
// cuando una parte posterior solo trae una cesión en un anexo), misma administración y los mismos hallazgos. La «IA» de
// cada modo es una simulación ideal: lee bien lo que hay en sus páginas. Con la IA real solo se puede comprobar en
// producción. Uso: node --test pruebas/lectura-partes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { globalThis: {} };
vm.runInNewContext(fs.readFileSync(path.join(RAIZ, 'js/mapa/lectura.js'), 'utf8'), ctx);
const L0 = ctx.globalThis.A360Lectura;
// Los objetos del módulo vienen de otro contexto: se copian para compararlos
const copia = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const L = Object.assign({}, L0, { fusionarPartes: (...a) => copia(L0.fusionarPartes(...a)), parcialNormal: (...a) => copia(L0.parcialNormal(...a)) });

/* ---------- Referencia: la lectura seguida anterior (copia de fusionarLectura de js/mapa/mapa.js hasta esta versión) ---------- */
const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const nrmSoc = (t) => nrm(t).replace(/\b(s l u|s l|sl|slu|s a u|s a|sa|sau|sociedad limitada|sociedad anonima|unipersonal|ejemplo)\b/g, ' ').replace(/\s+/g, ' ').trim();
const vacioL = (v) => v == null || v === '' || (Array.isArray(v) && !v.filter((x) => x != null && x !== '').length);
const CAB_LECTURA = ['sociedad', 'cif', 'domicilio', 'registro', 'nominal', 'tipo', 'fecha', 'protocolo', 'notario'];
function sociosUnicosV(Lx) { if (!Array.isArray(Lx)) return Lx; const m = new Map(); for (const x of Lx) { if (!x || !x.nombre) continue; const k = nrmSoc(x.nombre) || nrm(x.nombre), y = m.get(k); if (!y) { m.set(k, Object.assign({}, x)); continue; } for (const [c, v] of Object.entries(x)) if (c !== 'nombre' && !vacioL(v)) y[c] = v; } return [...m.values()]; }
function fusionarLecturaV(a, b) {
  if (!a || typeof a !== 'object') return b && typeof b === 'object' && !Array.isArray(b) && b.socios_despues ? Object.assign({}, b, { socios_despues: sociosUnicosV(b.socios_despues) }) : b; if (!b || typeof b !== 'object' || Array.isArray(b)) return a;
  const out = Object.assign({}, a); for (const [k, v] of Object.entries(b)) { if (k === 'riesgos' || vacioL(v)) continue; if (CAB_LECTURA.includes(k) && !vacioL(a[k])) continue; out[k] = k === 'socios_despues' ? sociosUnicosV(v) : v; }
  const R = [], ya = new Set();
  for (const x of [...(a.riesgos || []), ...(b.riesgos || [])]) { if (!x || !x.titulo) continue; const k1 = 't' + nrm(x.titulo) + '|' + (+x.pagina || ''), c = nrm(x.cita), k2 = c.length > 12 ? 'c' + c : null; if (ya.has(k1) || (k2 && ya.has(k2))) continue; ya.add(k1); if (k2) ya.add(k2); R.push(x); }
  if (R.length || a.riesgos || b.riesgos) out.riesgos = R; return out;
}

/* ---------- Escrituras ficticias como lo que dice cada página ----------
   Cada página puede traer: cabecera de ESTA escritura, cabecera de otra citada (anexo), cuadro completo de socios
   (participaciones), una cesión/ampliación, un nombramiento y hallazgos. */
const ANA = 'Ana Partes Prueba', LUIS = 'Luis Partes Prueba', EVA = 'Eva Partes Prueba', SOC = 'Partes Prueba, S.L.';
const pct = (L0) => { const t = L0.reduce((a, x) => a + x.participaciones, 0); return L0.map((x) => Object.assign({}, x, { pct: Math.round(x.participaciones / t * 10000) / 100 })); };
const ESCRITURAS = {
  // 45 páginas: cuadro en la página 3, anexo que cita una escritura de 2014 en la 25, cesión y nombramiento en el anexo final
  cesionEnAnexo: { N: 45, paginas: {
    1: { cab: { sociedad: SOC, tipo: 'ampliación', fecha: '2023-02-02', protocolo: '50/2023', notario: null } },
    2: { hallazgo: { titulo: 'Hallazgo de la página 2', clase: 'revisar', pagina: 2 } },
    3: { cuadro: [{ nombre: ANA, participaciones: 600 }, { nombre: LUIS, participaciones: 400 }] },
    4: { admin: [ANA] },
    25: { citada: { tipo: 'constitución', fecha: '2014-03-03', protocolo: '10/2014' } },
    33: { hallazgo: { titulo: 'Hallazgo de la página 33', clase: 'revisar', pagina: 33 } },
    44: { mov: { tipo: 'transmisión', de: LUIS, a: EVA, participaciones: 100 } },
    45: { admin: [EVA], hallazgo: { titulo: 'Hallazgo de la página 45', clase: 'nota', pagina: 45 } } } },
  // 60 páginas: ampliación suscrita por Eva en la página 50 (sin cuadro final), cuadro inicial en la 5
  ampliacionTardia: { N: 60, paginas: {
    1: { cab: { sociedad: SOC, tipo: 'ampliación', fecha: '2024-05-05', protocolo: '77/2024' } },
    5: { cuadro: [{ nombre: ANA, participaciones: 300 }, { nombre: LUIS, participaciones: 300 }] },
    50: { mov: { tipo: 'ampliación', de: null, a: EVA, participaciones: 400 } },
    58: { hallazgo: { titulo: 'Cláusula de la página 58', clase: 'revisar', pagina: 58 } } } },
  // 41 páginas: todo en las primeras; el nombramiento en la última página
  nombramientoFinal: { N: 41, paginas: {
    1: { cab: { sociedad: SOC, tipo: 'nombramiento', fecha: '2025-01-01', protocolo: '41/2025' }, cuadro: [{ nombre: ANA, participaciones: 1 }] },
    41: { admin: [LUIS] } } }
};
const tramos = (N) => { const out = []; for (let d = 1; d <= N; d += 20) out.push({ desde: d, hasta: Math.min(N, d + 19) }); return out; };

// «IA» ideal de la lectura seguida: recibe lo leído antes (acc) y devuelve el JSON COMPLETO actualizado
function iaSeguida(esc, t, acc) {
  const r = acc ? JSON.parse(JSON.stringify(acc)) : { riesgos: [] };
  let cuadro = r._cuadro || null;
  for (let p = t.desde; p <= t.hasta; p++) {
    const x = esc.paginas[p]; if (!x) continue;
    if (x.cab && !r.fecha) Object.assign(r, x.cab);
    if (x.cuadro) cuadro = x.cuadro.map((s) => Object.assign({}, s, { pagina: p }));
    if (x.mov) {
      const c = cuadro.map((s) => Object.assign({}, s)), a = c.find((s) => s.nombre === x.mov.a) || (c.push({ nombre: x.mov.a, participaciones: 0 }), c[c.length - 1]);
      if (x.mov.de) c.find((s) => s.nombre === x.mov.de).participaciones -= x.mov.participaciones;
      a.participaciones += x.mov.participaciones; cuadro = c.map((s) => (s.nombre === x.mov.a || s.nombre === x.mov.de ? Object.assign(s, { pagina: p }) : s));
    }
    if (x.admin) { r.administradores = x.admin; r.pagina_administradores = p; }
    if (x.hallazgo) r.riesgos.push(Object.assign({ que: 'Prueba.', nivel: 'ambar', tema: 'otro' }, x.hallazgo));
  }
  if (cuadro) { r.socios_despues = pct(cuadro).map((s) => ({ nombre: s.nombre, participaciones: s.participaciones, pct: s.pct, pagina: s.pagina })); r._cuadro = cuadro; }
  return r;
}
// «IA» ideal de la lectura por partes: solo ve sus páginas; la cabecera solo si es la primera parte o la trae; los cambios
// de socios sin cuadro completo van en «movimientos»
function iaParte(esc, t, k) {
  const r = { riesgos: [], socios_despues: [], movimientos: [], administradores: [] };
  let cuadro = null;
  for (let p = t.desde; p <= t.hasta; p++) {
    const x = esc.paginas[p]; if (!x) continue;
    if (x.cab) Object.assign(r, x.cab);
    if (x.citada && k > 0) Object.assign(r, x.citada); // peor caso: una parte posterior da la cabecera de la escritura citada en un anexo
    if (x.cuadro) cuadro = x.cuadro.map((s) => Object.assign({}, s, { pagina: p }));
    if (x.mov) r.movimientos.push(Object.assign({ pagina: p }, x.mov));
    if (x.admin) { r.administradores = x.admin; r.pagina_administradores = p; }
    if (x.hallazgo) r.riesgos.push(Object.assign({ que: 'Prueba.', nivel: 'ambar', tema: 'otro' }, x.hallazgo));
  }
  if (cuadro) { r.socios_despues = pct(cuadro).map((s) => ({ nombre: s.nombre, participaciones: s.participaciones, pct: s.pct, pagina: s.pagina })); r.socios_completo = true; }
  else r.socios_completo = false;
  return r;
}
const leerSeguida = (esc) => { let acc = null; for (const t of tramos(esc.N)) { const r = iaSeguida(esc, t, acc); const { _cuadro, ...limpio } = r; acc = fusionarLecturaV(acc, limpio); acc._cuadro = _cuadro; } delete acc._cuadro; return acc; };
const leerPartes = (esc, orden) => { const T = tramos(esc.N), res = {}; for (const k of orden || T.map((_, i) => i)) res[k] = iaParte(esc, T[k], k); return L.fusionarPartes(T.map((_, k) => res[k]), esc.N); };
const resumen = (r) => ({ sociedad: r.sociedad, tipo: r.tipo, fecha: r.fecha, protocolo: r.protocolo, socios: (r.socios_despues || []).map((x) => `${x.nombre}:${x.pct}`).sort().join(','), admin: (r.administradores || []).join(), paginaAdmin: r.pagina_administradores, hallazgos: (r.riesgos || []).map((x) => `${x.titulo}@${x.pagina}`).sort().join('|') });

for (const [nombre, esc] of Object.entries(ESCRITURAS)) {
  test(`${nombre}: la lectura por partes a la vez da lo mismo que la lectura seguida anterior`, () => {
    const antes = resumen(leerSeguida(esc)), ahora = resumen(leerPartes(esc));
    assert.deepEqual(ahora, antes);
  });
  test(`${nombre}: el resultado no depende del orden en que llegan las partes`, () => {
    const T = tramos(esc.N).map((_, i) => i), base = JSON.stringify(leerPartes(esc));
    for (const orden of [T.slice().reverse(), [...T.slice(1), T[0]]]) assert.equal(JSON.stringify(leerPartes(esc, orden)), base);
  });
}

test('la cesión del anexo final cambia el reparto: 60 / 30 / 10, con la página del anexo', () => {
  const r = leerPartes(ESCRITURAS.cesionEnAnexo);
  assert.deepEqual(r.socios_despues.map((x) => [x.nombre, x.pct, x.pagina]), [[ANA, 60, 3], [LUIS, 30, 44], [EVA, 10, 44]]);
  assert.equal(r.fecha, '2023-02-02', 'la fecha de una escritura citada en un anexo no cuenta');
  assert.equal(r.protocolo, '50/2023');
  assert.deepEqual([r.administradores, r.pagina_administradores], [[EVA], 45]);
  assert.ok(r.movimientos.length >= 1 && r.socios_completo === true, 'el resultado debe conservar los movimientos: con ellos se recompone el mapa');
});

test('un cambio de socios que no se puede calcular no se pierde: queda como hallazgo «revisar» con su página', () => {
  const r = L.fusionarPartes([{ sociedad: SOC, socios_despues: [{ nombre: ANA, pct: 100 }], socios_completo: true }, { socios_despues: [], socios_completo: false, movimientos: [{ tipo: 'transmisión', de: ANA, a: EVA, participaciones: 10, pagina: 30 }] }], 40);
  assert.deepEqual(r.socios_despues.map((x) => x.nombre), [ANA]);
  const h = r.riesgos.find((x) => x.titulo === 'Cambio de socios por comprobar');
  assert.ok(h && h.clase === 'revisar' && h.pagina === 30 && /Ana Partes Prueba a Eva Partes Prueba/.test(h.que), JSON.stringify(r.riesgos));
  // Por porcentaje sí se puede
  const r2 = L.fusionarPartes([{ socios_despues: [{ nombre: ANA, pct: 100 }] }, { socios_completo: false, movimientos: [{ tipo: 'cesión', de: ANA, a: EVA, pct: 25, pagina: 31 }] }], 40);
  assert.deepEqual(r2.socios_despues.map((x) => [x.nombre, x.pct]), [[ANA, 75], [EVA, 25]]);
});

test('una lista parcial de socios se une por nombre; una completa posterior manda; páginas inexistentes fuera', () => {
  const r = L.fusionarPartes([
    { sociedad: SOC, fecha: '2020-01-01', socios_despues: [{ nombre: ANA, pct: 50, pagina: 2 }, { nombre: LUIS, pct: 50, pagina: 2 }], riesgos: [{ titulo: 'Uno', pagina: 2 }] },
    { fecha: '2014-01-01', socios_despues: [{ nombre: 'ANA PARTES PRUEBA', participaciones: 30 }], socios_completo: false, riesgos: [{ titulo: 'Uno', pagina: 2 }, { titulo: 'Dos', pagina: 99 }] }
  ], 40);
  assert.equal(r.fecha, '2020-01-01');
  assert.deepEqual(r.socios_despues.map((x) => [x.nombre, x.pct, x.participaciones]), [[ANA, 50, 30], [LUIS, 50, undefined]]);
  assert.deepEqual(r.riesgos.map((x) => [x.titulo, x.pagina]), [['Uno', 2], ['Dos', null]]);
});

test('lectura a medias guardada con la forma anterior: sus partes cuentan como leídas y no se vuelven a leer', () => {
  const viejo = { total: 41, partes: 3, hechas: 1, hasta: 20, r: { sociedad: SOC, riesgos: [] } };
  const q = L.parcialNormal(viejo, 41, 3);
  assert.deepEqual(Object.keys(q.res), ['0']);
  assert.equal(q.res[0].sociedad, SOC);
  assert.deepEqual(Object.keys(L.parcialNormal(viejo, 45, 3).res), [], 'de otro documento no vale');
  assert.deepEqual(Object.keys(L.parcialNormal({ v: 2, total: 41, partes: 3, res: { 2: {} }, mal: {} }, 41, 3).res), ['2']);
});

test('cupo: nunca más trabajos a la vez que el tope, por orden de llegada', async () => {
  const c = L.cupo(3); let dentro = 0, max = 0; const orden = [];
  await Promise.all(Array.from({ length: 10 }, (_, i) => (async () => { const soltar = await c.tomar(); orden.push(i); dentro++; max = Math.max(max, dentro); await new Promise((r) => setTimeout(r, 5 + (i % 3) * 5)); dentro--; soltar(); soltar(); })()));
  assert.equal(max, 3);
  assert.deepEqual(orden, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(c.libres, 3, 'soltar dos veces no debe dar más sitio');
});

test('una parte con lista parcial ya cambiada y además su movimiento: el cambio no se aplica dos veces', () => {
  const r = L.fusionarPartes([
    { sociedad: SOC, socios_despues: [{ nombre: ANA, participaciones: 600, pct: 60 }, { nombre: LUIS, participaciones: 400, pct: 40 }], socios_completo: true },
    { socios_despues: [{ nombre: LUIS, participaciones: 300, pct: 30, pagina: 44 }, { nombre: EVA, participaciones: 100, pct: 10, pagina: 44 }], socios_completo: false, movimientos: [{ tipo: 'transmisión', de: LUIS, a: EVA, participaciones: 100, pagina: 44 }] }
  ], 45);
  assert.deepEqual(r.socios_despues.map((x) => [x.nombre, x.pct]), [[ANA, 60], [LUIS, 30], [EVA, 10]]);
});

test('una lista «completa» posterior cuyos porcentajes no suman 100 no borra a los demás socios', () => {
  const r = L.fusionarPartes([
    { socios_despues: [{ nombre: ANA, pct: 60 }, { nombre: LUIS, pct: 30 }, { nombre: EVA, pct: 10 }] },
    { socios_despues: [{ nombre: EVA, pct: 20 }] }
  ], 45);
  assert.deepEqual(r.socios_despues.map((x) => [x.nombre, x.pct]), [[ANA, 60], [LUIS, 30], [EVA, 20]]);
  // Una completa que suma 100 sí manda
  const r2 = L.fusionarPartes([{ socios_despues: [{ nombre: ANA, pct: 100 }] }, { socios_despues: [{ nombre: LUIS, pct: 50 }, { nombre: EVA, pct: 50 }] }], 45);
  assert.deepEqual(r2.socios_despues.map((x) => x.nombre), [LUIS, EVA]);
});

test('cupo: bajar el tope deja terminar lo que está dentro y no deja entrar más hasta estar por debajo', async () => {
  const c = L.cupo(4), s = await Promise.all([c.tomar(), c.tomar(), c.tomar(), c.tomar()]);
  c.limitar(2);
  let entro = false; const p = c.tomar().then((f) => { entro = true; return f; });
  s[0](); s[1](); await new Promise((r) => setTimeout(r, 5));
  assert.equal(entro, false, 'con 2 dentro y tope 2 no entra nadie');
  s[2](); const f = await p; assert.equal(entro, true);
  f(); s[3]();
  assert.equal(c.libres, 2);
});
