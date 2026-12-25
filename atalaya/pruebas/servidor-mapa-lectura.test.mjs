// Atalaya · pruebas del servidor: lectura de escrituras con la IA del mapa (POST /api/mapa/<empresa>/ia) ante los fallos de
// la API (simulada, sin red ni clave): streaming, reintentos de lo pasajero sin cobrar dos veces, respuesta cortada,
// texto alrededor del JSON, respuesta sin JSON, rechazo, flujo callado, misma consulta repetida (clave), respuesta con
// latido y la línea del registro del servidor por cada fallo. La cuota de Atalaya (429) sigue igual: nunca se reintenta.
// Cuentas del plan Mapa societario (Profesional ya no incluye el mapa; la cuota de IA es la misma).
// Uso: node --test pruebas/servidor-mapa-lectura.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente } from './util/servidor.mjs';

let S, c;
const PROMPT = 'Eres analista societario. Lee estas páginas de una escritura notarial española y devuelve SOLO un objeto JSON. Archivo: prueba.pdf.\n';
before(async () => {
  S = await arrancarServidor({ IA_DIARIA_PRUEBA: '300', MAPA_IA_ESPERAS_MS: '30,60', MAPA_IA_SILENCIO_S: '1', MAPA_IA_LATIDO_MS: '300' });
  c = cliente(S.url); await c.alta('lectura-servidor@example.com', 'mapa');
});
after(async () => { if (S) await S.parar(); });

const usado = async () => (await c.api('/mapa/principal/ia')).body.cuota.cuenta.usado;
const leer = (extra) => c.api('/mapa/principal/ia', 'POST', Object.assign({ prompt: PROMPT, json: true, tier: 'complex' }, extra || {}));
// Llamadas a la API que provoca una consulta
async function contar(fn) { const n0 = S.ia.peticiones.length, u0 = await usado(); const r = await fn(); return { r, llamadas: S.ia.peticiones.slice(n0), cobrado: (await usado()) - u0 }; }
const sat = { status: 529, tipo: 'overloaded_error' };

test('lectura normal: en streaming, JSON y una consulta de la cuota', async () => {
  const { r, llamadas, cobrado } = await contar(() => leer());
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.datos.sociedad, 'Fictaria Prueba, S.L.');
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].stream, true, 'la lectura debe ir en streaming');
  assert.equal(llamadas[0].max_tokens, 16000);
  assert.equal(cobrado, 2);
});

test('IA saturada una vez (529) o conexión cortada a mitad del flujo: se reintenta sola y se cobra una vez', async () => {
  for (const f of [sat, { status: 500 }, { status: 429, tipo: 'rate_limit_error' }, 'corte']) {
    S.ia.vaciar(); S.ia.fallar([f]);
    const { r, llamadas, cobrado } = await contar(() => leer());
    assert.equal(r.status, 200, JSON.stringify(f) + ' → ' + JSON.stringify(r.body));
    assert.equal(llamadas.length, 2, 'un reintento');
    assert.equal(cobrado, 2, 'cobrada una sola vez');
  }
});

test('IA saturada en todos los intentos: 503 con motivo «saturada», la cuota se devuelve y queda una línea por fallo en el registro', async () => {
  S.ia.vaciar(); S.ia.fallar([sat, sat, sat]);
  const { r, llamadas, cobrado } = await contar(() => leer());
  assert.equal(r.status, 503);
  assert.equal(r.body.motivo, 'saturada');
  assert.match(r.body.error, /saturada/);
  assert.equal(llamadas.length, 3, 'tres intentos');
  assert.equal(cobrado, 0, 'la consulta fallida no cuenta');
  const log = S.salida();
  assert.match(log, /IA del mapa: fallo 529 overloaded_error a los \d+ ms \(intento 1, se reintenta\)/);
  assert.match(log, /IA del mapa: fallo 529 overloaded_error a los \d+ ms \(intento 3, no se reintenta\)/);
  assert.ok(!log.includes('Lee estas páginas') && !log.includes('clave-falsa-de-prueba'), 'el registro no debe llevar la consulta ni la clave');
});

test('flujo callado (la API abre y no manda nada): se corta a los MAPA_IA_SILENCIO_S y se reintenta', async () => {
  S.ia.vaciar(); S.ia.fallar(['colgar']);
  const t = Date.now(), { r, llamadas, cobrado } = await contar(() => leer());
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(llamadas.length, 2);
  assert.ok(Date.now() - t < 8000, 'tarda demasiado: ' + (Date.now() - t));
  assert.equal(cobrado, 2);
  assert.match(S.salida(), /IA del mapa: fallo 504 sin_respuesta/);
});

test('la IA piensa más que MAPA_IA_SILENCIO_S sin escribir (solo «ping»): no se corta ni se repite', async () => {
  S.ia.vaciar(); S.ia.fallar(['pensar']);
  const { r, llamadas, cobrado } = await contar(() => leer());
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(llamadas.length, 1, 'una lectura que piensa no es una conexión callada');
  assert.equal(cobrado, 2);
});

test('límite de ritmo de la API (429 con retry-after): se espera lo que pide antes de repetir', async () => {
  S.ia.vaciar(); S.ia.fallar([{ status: 429, tipo: 'rate_limit_error', retryAfter: 1 }]);
  const t = Date.now(), { r, llamadas } = await contar(() => leer());
  assert.equal(r.status, 200);
  assert.equal(llamadas.length, 2);
  assert.ok(Date.now() - t >= 1000, 'no ha esperado el retry-after: ' + (Date.now() - t) + ' ms');
});

test('la configuración de la lectura a la vez llega al navegador', async () => {
  const q = await c.api('/mapa/principal/ia');
  assert.deepEqual(q.body.lectura, { escrituras: 3, consultas: 4 });
});

test('respuesta cortada por el máximo de salida: se repite con más margen; si vuelve a cortarse, 422 «truncada» sin cobrar', async () => {
  S.ia.vaciar(); S.ia.fallar(['max_tokens']);
  let x = await contar(() => leer());
  assert.equal(x.r.status, 200, JSON.stringify(x.r.body));
  assert.deepEqual(x.llamadas.map((l) => l.max_tokens), [16000, 32000]);
  assert.equal(x.cobrado, 2);
  S.ia.vaciar(); S.ia.fallar(['max_tokens', 'max_tokens']);
  x = await contar(() => leer());
  assert.equal(x.r.status, 422);
  assert.equal(x.r.body.motivo, 'truncada');
  assert.equal(x.cobrado, 0);
});

test('JSON entre texto y vallas de código: se lee; sin JSON: una consulta corta pide solo el JSON, sin volver a mandar las páginas', async () => {
  S.ia.vaciar(); S.ia.fallar(['prosa']);
  let x = await contar(() => leer());
  assert.equal(x.r.status, 200); assert.equal(x.r.body.datos.sociedad, 'Fictaria Prueba, S.L.'); assert.equal(x.llamadas.length, 1);
  S.ia.vaciar(); S.ia.fallar(['sin-json']);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  x = await contar(() => leer({ images: [{ media_type: 'image/png', data: png }] }));
  assert.equal(x.r.status, 200, JSON.stringify(x.r.body));
  assert.equal(x.llamadas.length, 2);
  assert.ok(Array.isArray(x.llamadas[0].messages[0].content), 'la lectura lleva la imagen');
  assert.equal(typeof x.llamadas[1].messages[0].content, 'string', 'el arreglo no vuelve a mandar las páginas');
  assert.match(x.llamadas[1].messages[0].content, /^Convierte esta respuesta en el JSON/);
});

test('rechazo de la IA: 422 «rechazo» y la cuota se devuelve', async () => {
  S.ia.vaciar(); S.ia.fallar(['rechazo']);
  const x = await contar(() => leer());
  assert.equal(x.r.status, 422); assert.equal(x.r.body.motivo, 'rechazo'); assert.equal(x.cobrado, 0);
});

test('misma consulta repetida con su clave (el navegador perdió la respuesta): una sola llamada a la IA y un solo cobro', async () => {
  S.ia.vaciar(); S.ia.ctl.espera = 400;
  try {
    const x = await contar(async () => {
      const [a, b] = await Promise.all([leer({ clave: 'prueba-clave-0001' }), new Promise((r) => setTimeout(r, 100)).then(() => leer({ clave: 'prueba-clave-0001' }))]);
      const c3 = await leer({ clave: 'prueba-clave-0001' });
      return [a, b, c3];
    });
    assert.deepEqual(x.r.map((y) => y.status), [200, 200, 200]);
    assert.equal(x.llamadas.length, 1, 'llamadas a la IA: ' + x.llamadas.length);
    assert.equal(x.cobrado, 2);
    // Otra clave es otra consulta
    const y = await contar(() => leer({ clave: 'prueba-clave-0002' }));
    assert.equal(y.llamadas.length, 1); assert.equal(y.cobrado, 2);
  } finally { S.ia.ctl.espera = 0; }
});

test('respuesta con latido: si tarda, llega 200 con espacios delante y el JSON; un error tardío va en el cuerpo', async () => {
  S.ia.vaciar(); S.ia.ctl.espera = 900;
  try {
    const t = Date.now();
    const r = await fetch(S.url + '/api/mapa/principal/ia', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: c.cookie }, body: JSON.stringify({ prompt: PROMPT, json: true, tier: 'complex', latido: true }) });
    assert.equal(r.status, 200);
    const txt = await r.text();
    assert.ok(/^ +\{/.test(txt), 'sin latido: ' + JSON.stringify(txt.slice(0, 20)));
    assert.equal(JSON.parse(txt).datos.sociedad, 'Fictaria Prueba, S.L.');
    assert.ok(Date.now() - t >= 900);
    S.ia.fallar([sat, sat, sat]);
    const r2 = await fetch(S.url + '/api/mapa/principal/ia', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: c.cookie }, body: JSON.stringify({ prompt: PROMPT, json: true, tier: 'complex', latido: true }) });
    const b2 = JSON.parse(await r2.text());
    assert.equal(r2.status, 200, 'la respuesta ya había empezado');
    assert.deepEqual([b2.fallo, b2.motivo], [503, 'saturada']);
  } finally { S.ia.ctl.espera = 0; }
});

test('la cuota de Atalaya agotada sigue siendo un 429 de verdad (también con latido) y no llama a la IA', async () => {
  const d = cliente(S.url); await d.alta('lectura-cuota@example.com', 'mapa');
  // 300 de cuota (y los créditos de regalo, si los hay): se llena con consultas de peso 6 (lectura con 20 imágenes)
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const imgs = Array.from({ length: 20 }, () => ({ media_type: 'image/png', data: png }));
  let r; for (let i = 0; i < 300; i++) { r = await d.api('/mapa/principal/ia', 'POST', { prompt: PROMPT, json: true, tier: 'complex', images: imgs, latido: true }); if (r.status !== 200) break; }
  assert.equal(r.status, 429);
  assert.ok(r.body.cuota, 'el 429 dice qué cuota');
  const n0 = S.ia.peticiones.length;
  const r2 = await d.api('/mapa/principal/ia', 'POST', { prompt: PROMPT, json: true, tier: 'complex', images: imgs, latido: true, clave: 'prueba-cuota-0001' });
  assert.equal(r2.status, 429);
  assert.equal(S.ia.peticiones.length, n0, 'con la cuota agotada no se llama a la IA');
});
