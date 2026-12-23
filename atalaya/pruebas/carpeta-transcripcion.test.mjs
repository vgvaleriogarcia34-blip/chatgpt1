// Atalaya · pruebas · carpeta de la empresa: la revisión nueva de una transcripción se lee antes de quitar la anterior
// (sin navegador). Si la lectura falla o llega vacía, la anterior se conserva y se avisa del error de ese archivo.
// Conversaciones inventadas. Uso: node --test pruebas/carpeta-transcripcion.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargar, json, conversacion, confirmada, escucha } from './util/intervencion-aislada.mjs';

/* ---------- 4) Carpeta de la empresa: la revisión nueva se lee antes de quitar la anterior ---------- */
function documentacion() {
  const { ctx, E } = escucha();
  const ST = { transcripciones: [], documentacion: [], sesion: {} }, guardados = [], manejadores = {};
  let n = 0; const uid = () => 'u' + ++n;
  ctx.Atalaya.carpetaEmpresa = { manejar: (k, fn) => { manejadores[k] = fn; }, enEstrategia: async () => ({ out: [], TIPOS: {} }), aPersonas: async () => ({}) };
  ctx.Atalaya.interv = {
    cruce: {
      FASE_N: { primera: 'Diagnóstico inicial' }, fechaDelNombre: () => '2025-03-12', procesar: () => [],
      nuevaTr: (nombre, texto, fecha, fase, o) => { const t = E.nuevaTranscripcion(texto, Object.assign({ id: uid(), nombre, fecha, consultores: ['Elena Prueba'] }, o || {})); if (!t) return null; t.momento = 'primera'; ST.transcripciones.push(t); return t; }
    },
    int: { E, $: () => null, $$: () => [], esc: (s) => String(s), uid, hoy: () => '2026-01-01', fCorta: (s) => s, pl: (k, a, b) => `${k} ${k === 1 ? a : b}`, guardar: () => guardados.push(json(ST)), toast() {}, render() {}, VISTAS: {}, st: () => ST }
  };
  cargar(ctx, ['js/intervencion/documentacion.js']);
  return { ST, guardados, entrar: (items) => manejadores.transcripcion(items) };
}
const archivo = (nombre, texto, fallo) => ({ name: nombre, text: async () => { if (fallo) throw new Error(fallo); return texto; } });
const REUNION = conversacion([['Elena Prueba', '¿Cómo cobran a sus clientes?'], ['Julián Ficticio', 'Cobramos a noventa días y pagamos a treinta, la caja no llega.'], ['Elena Prueba', '¿Quién decide las compras?'], ['Julián Ficticio', 'Las compras grandes las decido yo, nadie más sabe hacerlo.'], ['Elena Prueba', 'De acuerdo, lo vemos en la siguiente sesión.'], ['Julián Ficticio', 'Perfecto, le paso las cuentas TEXTO-ANTERIOR.']]);

for (const [caso, file] of [['la lectura falla', archivo('Reunion 2025-03-12.txt', '', 'Lectura cortada de prueba')], ['la revisión llega vacía', archivo('Reunion 2025-03-12.txt', '')]]) {
  test(`4 · carpeta: si ${caso}, la transcripción anterior se conserva y se avisa del error de ese archivo`, async () => {
    const C = documentacion();
    await C.entrar([{ id: 'f1', ruta: 'Reuniones/Reunion 2025-03-12.txt', file: archivo('Reunion 2025-03-12.txt', REUNION) }]);
    assert.equal(C.ST.transcripciones.length, 1); const antes = C.ST.transcripciones[0];
    const out = json(await C.entrar([{ id: 'f1', ruta: 'Reuniones/Reunion 2025-03-12.txt', file }]));
    assert.equal(C.ST.transcripciones.length, 1, 'la transcripción anterior debe seguir ahí');
    assert.equal(C.ST.transcripciones[0], antes, 'y ser la misma');
    assert.ok(JSON.stringify(C.ST.transcripciones[0].turnos).includes('TEXTO-ANTERIOR'));
    assert.ok(C.guardados.every((g) => JSON.stringify(g.transcripciones).includes('TEXTO-ANTERIOR')), 'nunca se guarda un estado sin la transcripción anterior');
    assert.equal(out[0].estado, 'error'); assert.ok(out[0].det, 'con el motivo');
    if (/falla/.test(caso)) assert.ok(out[0].det.includes('Lectura cortada de prueba'), 'el motivo real de la lectura: ' + out[0].det);
  });
}

test('4 · carpeta: con la revisión leída, la nueva sustituye a la anterior (una sola, la nueva)', async () => {
  const C = documentacion();
  await C.entrar([{ id: 'f1', ruta: 'Reuniones/Reunion 2025-03-12.txt', file: archivo('Reunion 2025-03-12.txt', REUNION) }]);
  const nueva = REUNION.replace('TEXTO-ANTERIOR', 'TEXTO-NUEVO');
  const out = json(await C.entrar([{ id: 'f1', ruta: 'Reuniones/Reunion 2025-03-12.txt', file: archivo('Reunion 2025-03-12.txt', nueva) }]));
  assert.equal(out[0].estado, 'procesado');
  assert.equal(C.ST.transcripciones.length, 1);
  const txt = JSON.stringify(C.ST.transcripciones[0].turnos); assert.ok(txt.includes('TEXTO-NUEVO') && !txt.includes('TEXTO-ANTERIOR'));
  assert.equal(C.ST.transcripciones[0].archivo, 'f1');
});
