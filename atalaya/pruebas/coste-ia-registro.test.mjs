// Atalaya · pruebas del registro del coste de IA sin servidor: el fetch instrumentado (server/ia-registro.mjs) con el SDK real
// de Anthropic contra la API simulada, y la valoración en dólares con la tabla de tarifas con fechas.
// Comprueba: una llamada normal; caché con reparto 5 min / 1 h; un flujo (el uso final se apunta una vez, sin sumar los
// acumulados) y un flujo cortado; un 529 que el SDK reintenta (solo se registra la respuesta buena); una respuesta sin uso y
// un modelo sin tarifa («pendiente de valorar», nunca 0); identificadores con fecha y el modelo de reserva que es prefijo del
// principal; tarifas por fecha; el umbral de 100.000 tokens del modelo ligero; búsquedas web, región de EE. UU., rechazos y
// respuesta de un modelo de reserva; y una llamada fuera de cualquier petición (una tarea con temporizador): sin contexto.
// Sin red ni claves: la API de Anthropic es simulada. Uso: node --test pruebas/coste-ia-registro.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import Anthropic from '../server/node_modules/@anthropic-ai/sdk/index.mjs';
import { instrumentarFetch, cargarTarifas, tarifaDe, valorar, normalizar, TARIFAS_BASE } from '../server/ia-registro.mjs';
import { arrancarAnthropicFalso, USO_CACHE, MODELO_RESERVA } from './util/anthropic-falso.mjs';

const PRINCIPAL = 'claude-opus-5-5', LIGERO = 'claude-haiku-5-5';
const T = cargarTarifas(null);
const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-12, `${msg || ''} ${a} ≠ ${b}`);
let IA, cli, registros, ctx;
before(async () => {
  IA = await arrancarAnthropicFalso();
  registros = []; ctx = new AsyncLocalStorage();
  const fetchIA = instrumentarFetch((...a) => fetch(...a), { registrar: (i) => registros.push(i), contexto: () => ctx.getStore() || null });
  cli = new Anthropic({ apiKey: 'clave-falsa-de-prueba', baseURL: IA.url, fetch: fetchIA, maxRetries: 2 });
});
after(async () => { if (IA) await IA.cerrar(); });
const pedir = (texto, extra = {}) => cli.messages.create(Object.assign({ model: PRINCIPAL, max_tokens: 100, messages: [{ role: 'user', content: texto }] }, extra));
const ultimo = () => registros[registros.length - 1];
const dia = new Date().toISOString().slice(0, 10);

test('llamada normal: request-id, modelo devuelto, uso real y coste con la tarifa del modelo', async () => {
  const n = registros.length;
  const r = await ctx.run({ cuenta: 'u1', empresa: 'principal', funcion: 'chat' }, () => pedir('Hola de prueba'));
  assert.equal(registros.length, n + 1, 'una llamada, un registro');
  const x = ultimo();
  assert.equal(x.requestId, r._request_id);
  assert.match(x.requestId, /^req_falso_\d+$/);
  assert.equal(x.mensaje.modelo, PRINCIPAL);
  assert.deepEqual(x.ctx, { cuenta: 'u1', empresa: 'principal', funcion: 'chat' });
  assert.equal(x.mensaje.uso.ent, r.usage.input_tokens);
  assert.equal(x.mensaje.uso.sal, r.usage.output_tokens);
  assert.equal(x.stream, false);
  assert.ok(!JSON.stringify(x).includes('Hola de prueba'), 'el registro no guarda la pregunta');
  assert.ok(!JSON.stringify(x).includes('Respuesta de prueba'), 'el registro no guarda la respuesta');
  const v = valorar(T, { dia, mensaje: x.mensaje });
  cerca(v.usd, (r.usage.input_tokens * 4 + r.usage.output_tokens * 20) / 1e6);
  assert.equal(v.pendiente, null);
});

test('caché: lectura y escritura a 5 min y 1 h, cada una con su tarifa', async () => {
  await pedir('PRUEBA_CACHE');
  const x = ultimo();
  assert.deepEqual([x.mensaje.uso.ent, x.mensaje.uso.sal, x.mensaje.uso.cr, x.mensaje.uso.cw, x.mensaje.uso.cw5, x.mensaje.uso.cw1], [1000, 200, 50000, 3000, 2000, 1000]);
  // 1000 × 4 + 200 × 20 + 50.000 × 0,20 + 2000 × 5 + 1000 × 8, por millón
  cerca(valorar(T, { dia, mensaje: x.mensaje }).usd, 0.036);
  // Modelo ligero (prompt de 54.000 tokens: tarifa corta)
  cerca(valorar(T, { dia, mensaje: Object.assign({}, x.mensaje, { modelo: LIGERO }) }).usd, (1000 * 0.1 + 200 * 0.5 + 50000 * 0.01 + 2000 * 0.125 + 1000 * 0.2) / 1e6);
  // Sin reparto por duración: a 5 minutos, con nota
  const sin = normalizar({ type: 'message', model: PRINCIPAL, content: [{ type: 'text' }], usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1000 } });
  const v = valorar(T, { dia, mensaje: sin });
  cerca(v.usd, 1000 * 5 / 1e6); assert.ok(v.notas.some((t) => /5 minutos/.test(t)));
  // Precisión: un token leído de caché no se redondea a 0
  const uno = valorar(T, { dia, mensaje: normalizar({ type: 'message', model: PRINCIPAL, content: [{ type: 'text' }], usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1 } }) });
  cerca(uno.usd, 0.2e-6); assert.ok(uno.usd > 0);
});

test('flujo: el uso final (último message_delta) se apunta una sola vez, sin sumar los acumulados', async () => {
  const n = registros.length;
  const s = await cli.messages.create({ model: PRINCIPAL, max_tokens: 100, stream: true, messages: [{ role: 'user', content: 'PRUEBA_CACHE en flujo' }] });
  let eventos = 0, deltas = 0;
  for await (const ev of s) { eventos++; if (ev.type === 'message_delta') deltas++; }
  assert.ok(eventos > 4 && deltas === 2, 'la API simulada manda dos message_delta acumulados');
  assert.equal(registros.length, n + 1, 'un flujo, un registro');
  const x = ultimo();
  assert.equal(x.stream, true); assert.equal(x.cortado, false);
  assert.equal(x.mensaje.uso.sal, USO_CACHE.output_tokens, 'salida final, no la suma (1 + 100 + 200)');
  assert.equal(x.mensaje.uso.ent, USO_CACHE.input_tokens);
  assert.equal(x.mensaje.uso.cr, USO_CACHE.cache_read_input_tokens);
  assert.equal(x.mensaje.uso.cw1, 1000);
  cerca(valorar(T, { dia, mensaje: x.mensaje }).usd, 0.036);
  // Con el ayudante de flujo del SDK, igual: un registro con el mensaje final
  const m = await cli.messages.stream({ model: PRINCIPAL, max_tokens: 100, messages: [{ role: 'user', content: 'Otro flujo de prueba' }] }).finalMessage();
  assert.equal(registros.length, n + 2);
  assert.equal(ultimo().mensaje.uso.sal, m.usage.output_tokens);
  assert.equal(ultimo().requestId.startsWith('req_falso_'), true);
});

test('flujo cortado por quien lo lee: un registro, pendiente de valorar', async () => {
  const n = registros.length;
  const s = await cli.messages.create({ model: PRINCIPAL, max_tokens: 100, stream: true, messages: [{ role: 'user', content: 'PRUEBA_CACHE cortada' }] });
  for await (const ev of s) { if (ev.type === 'message_start') break; }
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(registros.length, n + 1);
  assert.equal(ultimo().cortado, true);
  const v = valorar(T, { dia, mensaje: ultimo().mensaje, cortado: true });
  assert.equal(v.usd, null); assert.match(v.pendiente, /cortado/);
});

test('reintento del SDK tras un 529: solo la respuesta buena se registra, con su request-id', async () => {
  const n = registros.length;
  await pedir('PRUEBA_SATURADA una vez');
  assert.equal(registros.length, n + 1);
  assert.notEqual(ultimo().requestId, 'req_falso_saturada');
});

test('sin uso en la respuesta o sin tarifa para el modelo: pendiente de valorar (null, nunca 0)', async () => {
  await pedir('PRUEBA_SIN_USO');
  const a = valorar(T, { dia, mensaje: ultimo().mensaje });
  assert.equal(a.usd, null); assert.match(a.pendiente, /uso/);
  await pedir('PRUEBA_MODELO_SIN_TARIFA');
  assert.equal(ultimo().mensaje.modelo, 'modelo-sin-tarifa-prueba');
  const b = valorar(T, { dia, mensaje: ultimo().mensaje });
  assert.equal(b.usd, null); assert.match(b.pendiente, /Sin tarifa para modelo-sin-tarifa-prueba/);
  assert.equal(valorar(T, { dia, mensaje: null }).usd, null);
});

test('modelos: identificador con fecha sí; un prefijo, no (el modelo de reserva no toma la tarifa del principal)', () => {
  assert.equal(tarifaDe(T, PRINCIPAL + '-20261201', dia).entrada, 4);
  assert.equal(tarifaDe(T, MODELO_RESERVA, dia).entrada, 5);
  assert.equal(tarifaDe(T, PRINCIPAL + '-x', dia), null);
  assert.equal(tarifaDe(T, 'claude-opus', dia), null);
  assert.equal(TARIFAS_BASE.modelos.length, 4);
});

test('tarifas con fechas: cada día, la vigente; IA_TARIFAS_JSON manda; un JSON roto no cambia nada', () => {
  const T2 = cargarTarifas(JSON.stringify({ modelos: [{ modelo: PRINCIPAL, desde: '2027-01-01', entrada: 3, salida: 15, lectura: 0.15, escritura5m: 3.75, escritura1h: 6 }, { modelo: 'modelo-nuevo-prueba', desde: '2026-06-01', hasta: '2026-06-30', entrada: 1, salida: 2, lectura: 0.1, escritura5m: 1.25, escritura1h: 2 }] }));
  assert.equal(tarifaDe(T2, PRINCIPAL, '2026-12-31').entrada, 4);
  assert.equal(tarifaDe(T2, PRINCIPAL, '2027-01-01').entrada, 3);
  assert.equal(tarifaDe(T2, 'modelo-nuevo-prueba', '2026-06-15').salida, 2);
  assert.equal(tarifaDe(T2, 'modelo-nuevo-prueba', '2026-07-01'), null, 'fuera de su periodo: sin tarifa');
  const m = normalizar({ type: 'message', model: 'modelo-nuevo-prueba', content: [{ type: 'text' }], usage: { input_tokens: 1e6, output_tokens: 0 } });
  assert.equal(valorar(T2, { dia: '2026-07-01', mensaje: m }).usd, null);
  cerca(valorar(T2, { dia: '2026-06-15', mensaje: m }).usd, 1);
  const roto = cargarTarifas('{no es json');
  assert.ok(roto.error); assert.equal(roto.modelos.length, 4);
});

test('modelo ligero: por encima de 100.000 tokens de prompt (entrada + caché), la tarifa larga', () => {
  const m = (ent, cr) => normalizar({ type: 'message', model: LIGERO, content: [{ type: 'text' }], usage: { input_tokens: ent, output_tokens: 1000, cache_read_input_tokens: cr } });
  cerca(valorar(T, { dia, mensaje: m(100000, 0) }).usd, (100000 * 0.1 + 1000 * 0.5) / 1e6);
  cerca(valorar(T, { dia, mensaje: m(60000, 50000) }).usd, (60000 * 0.5 + 50000 * 0.05 + 1000 * 2.5) / 1e6);
});

test('búsquedas web, región de EE. UU., nivel de servicio y velocidad', () => {
  const base = { type: 'message', model: PRINCIPAL, content: [{ type: 'text' }] };
  cerca(valorar(T, { dia, mensaje: normalizar(Object.assign({}, base, { usage: { input_tokens: 1000, output_tokens: 0, server_tool_use: { web_search_requests: 3 } } })) }).usd, 1000 * 4 / 1e6 + 0.03);
  cerca(valorar(T, { dia, mensaje: normalizar(Object.assign({}, base, { usage: { input_tokens: 1e6, output_tokens: 0, inference_geo: 'us' } })) }).usd, 4.4);
  assert.equal(valorar(T, { dia, mensaje: normalizar(Object.assign({}, base, { usage: { input_tokens: 10, output_tokens: 0, service_tier: 'priority' } })) }).usd, null);
  assert.equal(valorar(T, { dia, mensaje: normalizar(Object.assign({}, base, { usage: { input_tokens: 10, output_tokens: 0, speed: 'fast' } })) }).usd, null);
  cerca(valorar(T, { dia, mensaje: normalizar(Object.assign({}, base, { usage: { input_tokens: 10, output_tokens: 0, service_tier: 'standard', speed: 'standard' } })) }).usd, 40e-6);
});

test('rechazos: antes de responder sin categoría con cargo, 0 $ (no pendiente); en «bio», se cobra', () => {
  const r = (cat) => normalizar({ type: 'message', model: LIGERO, content: [], stop_reason: 'refusal', stop_details: { category: cat }, usage: { input_tokens: 800, output_tokens: 0 } });
  const a = valorar(T, { dia, mensaje: r(null) });
  assert.equal(a.usd, 0); assert.equal(a.pendiente, null); assert.ok(a.notas.some((t) => /no lo cobra/.test(t)));
  cerca(valorar(T, { dia, mensaje: r('bio') }).usd, 800 * 0.1 / 1e6);
});

test('respuesta de un modelo de reserva tras un rechazo: cada intento con la tarifa de su modelo', async () => {
  await pedir('PRUEBA_RESERVA');
  const x = ultimo();
  assert.equal(x.mensaje.modelo, MODELO_RESERVA);
  assert.deepEqual(x.mensaje.saltos, [{ de: PRINCIPAL, a: MODELO_RESERVA, categoria: 'cyber' }]);
  const v = valorar(T, { dia, mensaje: x.mensaje });
  // El intento rechazado antes de responder (categoría cyber) no se cobra; el de reserva, 4000 × 5 + 300 × 25
  cerca(v.usd, (4000 * 5 + 300 * 25) / 1e6);
  assert.ok(v.notas.some((t) => /sin cargo/.test(t)) && v.notas.some((t) => /reserva/.test(t)));
  // Si el rechazo fuera de una categoría que se cobra, el intento rechazado suma con la tarifa del principal
  const m2 = JSON.parse(JSON.stringify(x.mensaje)); m2.saltos[0].categoria = 'reasoning_extraction';
  cerca(valorar(T, { dia, mensaje: m2 }).usd, (4000 * 4 + 4000 * 5 + 300 * 25) / 1e6);
});

test('llamada fuera de cualquier petición (tarea con temporizador): se registra sin contexto', async () => {
  const n = registros.length;
  await new Promise((ok, mal) => setTimeout(() => pedir('Tarea programada de prueba').then(ok, mal), 5));
  assert.equal(registros.length, n + 1);
  assert.equal(ultimo().ctx, null);
});

test('lo que no es POST /v1/messages pasa sin registrarse', async () => {
  const n = registros.length;
  const r = await cli.messages.countTokens({ model: PRINCIPAL, messages: [{ role: 'user', content: 'contar' }] }).catch((e) => e);
  assert.ok(r);
  assert.equal(registros.length, n);
});
