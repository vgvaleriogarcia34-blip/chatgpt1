// Atalaya · pruebas del servidor: «Coste de IA» (lo que cobra Anthropic), con la API de Anthropic simulada
// Cada llamada queda registrada una vez con su empresa (o «uso interno»), función, cuenta, modelo devuelto, request-id, uso
// real y coste en dólares; la misma respuesta no se apunta dos veces y un reintento es su propio registro; sin uso o sin
// tarifa, «pendiente de valorar». La administración ve el total del periodo, el desglose por empresa, función y modelo, y la
// comparación por día UTC con lo que reporta Anthropic: por la API de administración (coste de la clave «Atalaya
// producción», con su corte) o introducido a mano, con las referencias de la auditoría (noviembre 0,49 $; del 1 al 11 de
// diciembre 6,05 $; el 8 de diciembre 4,08 $) sin repartir entre clientes. Solo la administración; sobrevive a un reinicio;
// las cuotas no cambian. La tarea programada que llama a la IA (agente de mercado automático) va a su cuenta. Cuentas,
// empresas y claves ficticias.
// Uso: node --test pruebas/servidor-coste-ia.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN, RAIZ } from './util/servidor.mjs';

const PRINCIPAL = 'claude-opus-5-5', LIGERO = 'claude-haiku-5-5';
const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} ≠ ${b}`);
const hoy = () => new Date().toISOString().slice(0, 10);
const diaMas = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);

let S, adm, c, yo, d2;
before(async () => {
  S = await arrancarServidor();
  adm = cliente(S.url);
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  c = cliente(S.url);
  assert.equal((await c.alta('coste-consultora@example.com', 'consultora')).status, 200);
  yo = (await c.api('/me')).body.user.id;
  assert.equal((await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Consultora ficticia' }, { id: 'cli1', nombre: 'Cliente ficticio uno' }] })).status, 200);
  d2 = cliente(S.url);
  assert.equal((await d2.alta('coste-profesional@example.com', 'profesional')).status, 200);
});
after(async () => { if (S) await S.parar(); });

const chat = (cl, texto, extra = {}, cab = {}) => cl.api('/chat', 'POST', Object.assign({ messages: [{ role: 'user', content: texto }], page: 'estrategia' }, extra), cab);
const coste = async (q = '') => { const r = await adm.api('/admin/ia-coste' + q); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const llamadas = async (q) => (await coste(q)).recientes;
const deFila = (L, f) => L.find(f);

test('cada llamada, un registro: empresa, función, cuenta, modelo devuelto, request-id, uso y coste', async () => {
  assert.equal((await chat(c, 'Pregunta normal de prueba')).status, 200);
  assert.equal((await chat(c, 'Pregunta de la empresa cliente', {}, { 'X-Atalaya-Empresa': 'cli1' })).status, 200);
  const L = await llamadas();
  assert.equal(L.length, 2);
  const [b, a] = L; // la más reciente primero
  assert.equal(a.empresa.cuenta, yo); assert.equal(a.empresa.empresa, 'principal'); assert.equal(a.empresa.nombre, 'Consultora ficticia');
  assert.equal(b.empresa.empresa, 'cli1'); assert.equal(b.empresa.nombre, 'Cliente ficticio uno'); assert.equal(b.empresa.email, 'coste-consultora@example.com');
  for (const x of L) {
    assert.equal(x.funcion, 'chat'); assert.equal(x.modelo, PRINCIPAL); assert.match(x.requestId, /^req_falso_\d+$/);
    assert.ok(x.ent > 0 && x.sal > 0);
    cerca(x.usd, (x.ent * 4 + x.sal * 20) / 1e6, 'coste a la tarifa del principal');
    assert.match(x.fecha, /Z$/);
  }
  assert.notEqual(a.requestId, b.requestId);
  // Ni la pregunta ni la respuesta se guardan
  assert.ok(!JSON.stringify(await coste()).includes('Pregunta normal de prueba'));
});

test('caché, flujo de guía con rechazo y reintento, respuesta repetida, sin uso, sin tarifa y modelo de reserva', async () => {
  assert.equal((await chat(c, 'PRUEBA_CACHE')).status, 200);
  // Guía: el modelo ligero rechaza antes de responder (sin cargo) y se repite con el principal: dos registros de la guía
  assert.equal((await chat(c, 'PRUEBA_RECHAZO_GUIA', { modo: 'guia' })).status, 200);
  // La misma respuesta (mismo request-id) dos veces: un registro
  assert.equal((await chat(c, 'PRUEBA_REPETIDA')).status, 200);
  assert.equal((await chat(c, 'PRUEBA_REPETIDA')).status, 200);
  assert.equal((await chat(c, 'PRUEBA_SIN_USO')).status, 200);
  assert.equal((await chat(c, 'PRUEBA_MODELO_SIN_TARIFA')).status, 200);
  assert.equal((await chat(c, 'PRUEBA_RESERVA')).status, 200);
  const L = await llamadas();
  const cache = deFila(L, (x) => x.cr === 50000);
  assert.ok(cache && cache.cw === 3000 && cache.cw5 === 2000 && cache.cw1 === 1000);
  cerca(cache.usd, 0.036);
  const guia = L.filter((x) => x.funcion === 'guia');
  assert.equal(guia.length, 2, 'rechazo y reintento: dos registros');
  const rech = guia.find((x) => x.modelo === LIGERO), rep = guia.find((x) => x.modelo === PRINCIPAL);
  assert.ok(rech && rep && rech.requestId !== rep.requestId);
  assert.equal(rech.usd, 0); assert.equal(rech.pendiente, null); assert.ok(rech.notas.some((t) => /no lo cobra/.test(t)));
  assert.ok(rep.usd > 0);
  assert.equal(L.filter((x) => x.requestId === 'req_falso_repetida').length, 1, 'respuesta repetida: un solo registro');
  const sinUso = L.filter((x) => x.usd == null);
  assert.equal(sinUso.length, 2);
  assert.ok(sinUso.some((x) => /uso/.test(x.pendiente)) && sinUso.some((x) => x.modelo === 'modelo-sin-tarifa-prueba' && /Sin tarifa/.test(x.pendiente)));
  const res = deFila(L, (x) => x.modelo === 'claude-opus-5');
  cerca(res.usd, (4000 * 5 + 300 * 25) / 1e6);
  // Totales: los pendientes no suman (ni como 0) y se cuentan aparte
  const k = await coste();
  assert.equal(k.total.pendientes, 2);
  cerca(k.total.usd, L.reduce((t, x) => t + (x.usd || 0), 0));
  assert.equal(k.total.n, L.length);
  const fn = Object.fromEntries(k.porFuncion.map((x) => [x.funcion, x]));
  assert.equal(fn.guia.n, 2); assert.equal(fn.guia.nombre, 'Guía y navegación');
  assert.equal(fn.chat.pendientes, 2);
  const mod = Object.fromEntries(k.porModelo.map((x) => [x.modelo, x]));
  assert.equal(mod['modelo-sin-tarifa-prueba'].conTarifa, false); assert.equal(mod[PRINCIPAL].conTarifa, true);
});

test('mapa con imágenes, otra cuenta y llamada de la administración (uso interno)', async () => {
  const IMG = Buffer.from('imagen de prueba').toString('base64');
  assert.equal((await d2.api('/mapa/principal/ia', 'POST', { prompt: 'Lectura de una escritura notarial de prueba', json: true, images: [{ media_type: 'image/jpeg', data: IMG }, { media_type: 'image/png', data: IMG }] })).status, 200);
  const rv = await adm.api('/admin/revision/ia', 'POST', { pregunta: '¿Todo bien?' });
  assert.equal(rv.status, 200, JSON.stringify(rv.body));
  const k = await coste();
  const mapa = k.recientes.find((x) => x.funcion === 'mapa');
  assert.equal(mapa.img, 2); assert.equal(mapa.empresa.email, 'coste-profesional@example.com');
  const rev = k.recientes.find((x) => x.funcion === 'revision');
  assert.equal(rev.empresa.interno, true);
  const interno = k.porEmpresa.find((x) => x.interno);
  assert.ok(interno && interno.n === 1 && interno.nombre === 'Uso interno');
  const empresas = k.porEmpresa.filter((x) => !x.interno).map((x) => x.clave).sort();
  assert.deepEqual(empresas, [`${(await d2.api('/me')).body.user.id}/principal`, `${yo}/cli1`, `${yo}/principal`].sort());
  cerca(k.porEmpresa.reduce((t, x) => t + x.usd, 0), k.total.usd, 'el desglose suma el total');
  const ef = k.porEmpresaFuncion.find((x) => x.funcion === 'mapa');
  assert.equal(ef.img, 2); assert.equal(ef.n, 1);
});

test('solo la administración; sin clave de administración, estado «sin configurar»', async () => {
  // Una cuenta con sesión: 403; sin sesión: 401
  for (const r of [await c.api('/admin/ia-coste'), await c.api('/admin/ia-coste/manual', 'POST', { tipo: 'dia', desde: hoy(), usd: 1 }), await c.api('/admin/ia-coste/manual/aud-2026-11', 'DELETE', {}), await c.api('/admin/ia-coste/proveedor', 'POST', {})]) assert.equal(r.status, 403, 'una cuenta no entra');
  assert.equal((await cliente(S.url).api('/admin/ia-coste')).status, 401);
  const k = await coste();
  assert.equal(k.proveedor.estado, 'sin-configurar');
  assert.match(k.proveedor.mensaje, /ANTHROPIC_ADMIN_KEY/);
  assert.equal((await adm.api('/admin/ia-coste/proveedor', 'POST', {})).status, 409);
});

test('referencias de la auditoría: noviembre 0,49 $, del 1 al 11 de diciembre 6,05 $ y el 8 de diciembre 4,08 $, sin atribuir', async () => {
  const k = await coste('?desde=2026-11-01&hasta=2026-12-11');
  const ref = Object.fromEntries(k.manual.filter((x) => x.origen === 'auditoria').map((x) => [x.id, x]));
  assert.equal(Object.keys(ref).length, 3);
  assert.deepEqual([ref['aud-2026-11'].tipo, ref['aud-2026-11'].desde, ref['aud-2026-11'].hasta, ref['aud-2026-11'].usd], ['mes', '2026-11-01', '2026-11-30', 0.49]);
  assert.deepEqual([ref['aud-2026-12-01-11'].desde, ref['aud-2026-12-01-11'].hasta, ref['aud-2026-12-01-11'].usd], ['2026-12-01', '2026-12-11', 6.05]);
  assert.deepEqual([ref['aud-2026-12-08'].tipo, ref['aud-2026-12-08'].usd], ['dia', 4.08]);
  // Antes del registro: todo lo del proveedor queda sin atribuir (no se reparte entre clientes)
  for (const x of Object.values(ref)) {
    assert.equal(x.antesDelRegistro, true);
    cerca(x.diferencia, x.usd - x.estimado);
  }
  cerca(ref['aud-2026-11'].diferencia, 0.49); assert.equal(ref['aud-2026-11'].llamadas, 0);
  // Comparación por día: el 8 de diciembre, reportado 4,08 $ (referencia), estimado y diferencia
  const d8 = k.dias.find((x) => x.dia === '2026-12-08');
  assert.ok(d8, 'falta el 8 de diciembre en la comparación por día');
  assert.equal(d8.reportado, 4.08); assert.equal(d8.origen, 'auditoria'); cerca(d8.diferencia, 4.08 - d8.estimado);
  assert.ok(k.reportado && k.reportado.dias >= 1);
  // Los tramos no se suman a la comparación por día (el 8 está dentro del 1-11): la cifra del periodo es la del día
  assert.ok(k.dias.filter((x) => x.reportado != null).every((x) => x.origen !== 'auditoria' || x.dia === '2026-12-08'));
  // Ninguna empresa recibe parte de esas cifras
  assert.ok(k.porEmpresa.every((x) => x.usd < 4), 'no se reparte gasto del proveedor entre empresas');
});

test('cifras a mano: añadir, corregir y quitar (con registro de actividad); comparación con lo estimado del día', async () => {
  const r = await adm.api('/admin/ia-coste/manual', 'POST', { tipo: 'dia', desde: hoy(), usd: '1,5', nota: 'Cifra de prueba de la consola (ficticia)' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.manual.origen, 'manual'); assert.equal(r.body.manual.usd, 1.5);
  let k = await coste();
  const dh = k.dias.find((x) => x.dia === hoy());
  assert.equal(dh.reportado, 1.5); assert.equal(dh.origen, 'manual');
  cerca(dh.diferencia, 1.5 - dh.estimado); cerca(dh.estimado, k.total.usd);
  // Solo hoy: reportado 1,5 $ y sin atribuir lo que no explica el registro
  const kh = await coste(`?desde=${hoy()}&hasta=${hoy()}`);
  cerca(kh.reportado.usd, 1.5); cerca(kh.reportado.sinAtribuir, 1.5 - kh.total.usd);
  assert.equal((await adm.api('/admin/ia-coste/manual', 'POST', { tipo: 'mes', mes: '2026-13', usd: 1 })).status, 400);
  assert.equal((await adm.api('/admin/ia-coste/manual', 'POST', { tipo: 'dia', desde: hoy(), usd: -2 })).status, 400);
  const m = await adm.api('/admin/ia-coste/manual', 'POST', { tipo: 'mes', mes: '2026-10', usd: 0.2 });
  assert.equal(m.body.manual.desde, '2026-10-01'); assert.equal(m.body.manual.hasta, '2026-10-31');
  // Corregir y quitar una referencia de la auditoría
  assert.equal((await adm.api('/admin/ia-coste/manual/aud-2026-11', 'POST', { usd: '0,5' })).body.manual.usd, 0.5);
  assert.equal((await adm.api('/admin/ia-coste/manual/' + m.body.manual.id, 'DELETE', {})).status, 200);
  assert.equal((await adm.api('/admin/ia-coste/manual/aud-2026-12-08', 'DELETE', {})).status, 200);
  k = await coste();
  assert.equal(k.manual.find((x) => x.id === 'aud-2026-11').usd, 0.5);
  assert.ok(!k.manual.some((x) => x.id === 'aud-2026-12-08'));
  const act = JSON.stringify((await adm.api('/admin/actividad?accion=ia.coste')).body);
  assert.ok(act.includes('ia.coste.manual'), 'falta el registro de actividad');
});

test('el registro y las cifras sobreviven a un reinicio; una referencia quitada no vuelve; la respuesta repetida sigue siendo una', async () => {
  const antes = await coste();
  await S.reiniciar();
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  const despues = await coste();
  assert.deepEqual(despues.total, antes.total);
  assert.deepEqual(despues.porEmpresa, antes.porEmpresa);
  assert.deepEqual(despues.recientes.map((x) => x.requestId), antes.recientes.map((x) => x.requestId));
  assert.ok(!despues.manual.some((x) => x.id === 'aud-2026-12-08'), 'la referencia quitada no se vuelve a sembrar');
  assert.equal(despues.manual.length, antes.manual.length);
  assert.equal(despues.registroDesde, antes.registroDesde);
  // La API simulada repite su request-id: sigue habiendo un solo registro (la sesión de la cuenta sigue abierta)
  assert.equal((await chat(c, 'PRUEBA_REPETIDA')).status, 200);
  const k = await coste();
  assert.equal(k.recientes.filter((x) => x.requestId === 'req_falso_repetida').length, 1);
  assert.equal(k.total.n, despues.total.n);
});

test('las cuotas no cambian: el registro anterior para los topes sigue contando cada consulta', async () => {
  const k = (await adm.api('/admin/ia-costes')).body;
  const f = k.meses[0].filas.find((x) => x.cuenta === yo && x.funcion === 'chat');
  // 2 normales + caché + 2 de guía + 3 repetidas + sin uso + sin tarifa + reserva: el cómputo de los topes no deduplica
  assert.equal(f.n, 11);
  const u = (await adm.api('/admin/users')).body.users.find((x) => x.id === yo);
  assert.ok(u.iaGastoMes.n >= 11);
});

test('una tarifa añadida después (IA_TARIFAS_JSON) valora al arrancar lo pendiente de ese modelo; sin uso sigue pendiente', async () => {
  const antes = await coste();
  assert.equal(antes.total.pendientes, 2);
  await S.reiniciar({ IA_TARIFAS_JSON: JSON.stringify({ modelos: [{ modelo: 'modelo-sin-tarifa-prueba', desde: '2026-01-01', entrada: 1, salida: 2, lectura: 0.1, escritura5m: 1.25, escritura1h: 2 }] }) });
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  const k = await coste();
  assert.equal(k.total.pendientes, 1);
  const x = k.recientes.find((r) => r.modelo === 'modelo-sin-tarifa-prueba');
  cerca(x.usd, (x.ent * 1 + x.sal * 2) / 1e6);
  cerca(k.total.usd, antes.total.usd + x.usd);
  assert.ok(k.tarifas.modelos.some((t) => t.modelo === 'modelo-sin-tarifa-prueba' && t.origen === 'IA_TARIFAS_JSON'));
  assert.equal(k.porModelo.find((m) => m.modelo === 'modelo-sin-tarifa-prueba').pendientes, 0);
});

test('todas las llamadas a Anthropic pasan por el fetch instrumentado (un solo cliente del SDK)', () => {
  const src = fs.readFileSync(path.join(RAIZ, 'server', 'server.mjs'), 'utf8');
  assert.equal((src.match(/new Anthropic\(/g) || []).length, 1);
  assert.match(src, /new Anthropic\(\{ fetch: fetchIA \}\)/);
  assert.ok(!/api\.anthropic\.com\/v1\/messages/.test(src), 'ninguna llamada directa a /v1/messages');
  assert.ok(!/['"`]\/v1\/messages/.test(src), 'ninguna llamada directa a /v1/messages');
});

/* ---------- Con la API de administración (simulada) ---------- */
test('cifras de Anthropic por la API de administración: clave por nombre, coste por día, corte, errores', async () => {
  const S2 = await arrancarServidor({ ANTHROPIC_ADMIN_KEY: 'clave-admin-falsa-de-prueba', IA_PROVEEDOR_MIN_SEG: '0' });
  try {
    const a2 = cliente(S2.url);
    assert.equal((await a2.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
    const ayer = diaMas(hoy(), -1), antier = diaMas(hoy(), -3);
    // 120 claves ficticias: la buena está en la segunda página
    const claves = Array.from({ length: 120 }, (_, i) => ({ id: 'apikey_ficticia_' + i, name: 'Clave ficticia ' + i }));
    claves.splice(110, 0, { id: 'apikey_produccion', name: 'Atalaya producción' });
    S2.ia.configurarAdmin({ clave: 'clave-admin-falsa-de-prueba', claves, refrescado: hoy() + 'T06:00:00Z', costes: { [ayer]: { apikey_produccion: { amount: 0.9, list_amount: 1.0 }, apikey_ficticia_3: { amount: 7 } }, [antier]: { apikey_produccion: { amount: 0.25 } } } });
    let k = (await a2.api('/admin/ia-coste')).body;
    assert.equal(k.proveedor.estado, 'pendiente');
    const r = await a2.api('/admin/ia-coste/proveedor', 'POST', {});
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.proveedor.estado, 'ok', JSON.stringify(r.body.proveedor));
    assert.equal(r.body.proveedor.clave.id, 'apikey_produccion');
    assert.equal(r.body.proveedor.corte, hoy() + 'T06:00:00Z');
    const log = S2.ia.admin;
    assert.ok(log.some((x) => x.ruta === '/v1/organizations/api_keys' && x.params.after_id), 'busca la clave en la segunda página');
    const costes = log.filter((x) => x.ruta === '/v1/organizations/analytics/cost');
    assert.ok(costes.length >= 3, 'tramos de 31 días como mucho para 90 días');
    for (const x of costes) {
      assert.equal(x.clave, 'clave-admin-falsa-de-prueba'); assert.equal(x.beta, 'analytics-usage-cost-2026-08-24');
      assert.deepEqual(x.params['api_key_ids[]'], ['apikey_produccion']); assert.deepEqual(x.params['group_by[]'], ['api_key_id']);
      assert.deepEqual(x.params.time_bucket_width, ['1d']);
      assert.ok((Date.parse(x.params.ending_at[0]) - Date.parse(x.params.starting_at[0])) / 864e5 <= 31);
    }
    // Una llamada de hoy para tener estimado
    const u = cliente(S2.url); assert.equal((await u.alta('coste-api@example.com')).status, 200);
    assert.equal((await chat(u, 'Pregunta con la API de administración')).status, 200);
    k = (await a2.api(`/admin/ia-coste?desde=${antier}&hasta=${hoy()}`)).body;
    const dia = (d) => k.dias.find((x) => x.dia === d);
    assert.equal(dia(ayer).reportado, 1.0); assert.equal(dia(ayer).importe, 0.9); assert.equal(dia(ayer).origen, 'api');
    cerca(dia(ayer).diferencia, 1.0);
    assert.equal(dia(antier).reportado, 0.25, 'precio de lista ausente: el importe');
    assert.equal(dia(diaMas(hoy(), -2)).reportado, 0, 'día consultado sin uso de la clave y anterior al corte: 0');
    assert.equal(dia(hoy()).reportado, null); assert.equal(dia(hoy()).despuesDelCorte, true, 'hoy aún no está publicado');
    assert.ok(dia(hoy()).estimado > 0);
    cerca(k.reportado.usd, 1.25); cerca(k.reportado.sinAtribuir, 1.25 - k.reportado.estimadoMismosDias);
    // La clave de otra aplicación (7 $) no entra
    assert.ok(k.dias.every((x) => (x.reportado || 0) < 7));
    // Error: se avisa y se conservan los últimos datos buenos con su corte
    S2.ia.configurarAdmin({ fallo: 500 });
    const e = await a2.api('/admin/ia-coste/proveedor', 'POST', {});
    assert.equal(e.body.proveedor.estado, 'error'); assert.match(e.body.proveedor.mensaje, /500/);
    k = (await a2.api(`/admin/ia-coste?desde=${antier}&hasta=${hoy()}`)).body;
    assert.equal(k.proveedor.corte, hoy() + 'T06:00:00Z');
    assert.equal(k.dias.find((x) => x.dia === ayer).reportado, 1.0);
    // Clave de administración mal: error claro, sin enseñar la clave
    S2.ia.configurarAdmin({ fallo: 0, clave: 'otra' });
    const e2 = await a2.api('/admin/ia-coste/proveedor', 'POST', {});
    assert.equal(e2.body.proveedor.estado, 'error'); assert.match(e2.body.proveedor.mensaje, /401/);
    assert.ok(!JSON.stringify(e2.body).includes('clave-admin-falsa-de-prueba'));
    // Con ANTHROPIC_API_KEY_ID: se comprueba que la clave existe (uno equivocado no se confunde con gasto cero)
    S2.ia.configurarAdmin({ clave: 'clave-admin-falsa-de-prueba' });
    await S2.reiniciar({ ANTHROPIC_API_KEY_ID: 'apikey_inexistente' });
    assert.equal((await a2.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
    const e3 = await a2.api('/admin/ia-coste/proveedor', 'POST', {});
    assert.equal(e3.body.proveedor.estado, 'error'); assert.match(e3.body.proveedor.mensaje, /ANTHROPIC_API_KEY_ID/);
    await S2.reiniciar({ ANTHROPIC_API_KEY_ID: 'apikey_produccion' });
    assert.equal((await a2.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
    const ok2 = await a2.api('/admin/ia-coste/proveedor', 'POST', {});
    assert.equal(ok2.body.proveedor.estado, 'ok'); assert.equal(ok2.body.proveedor.clave.por, 'ANTHROPIC_API_KEY_ID'); assert.equal(ok2.body.proveedor.clave.nombre, 'Atalaya producción');
  } finally { await S2.parar(); }
});

test('tarea programada (actualización automática del agente de mercado): su coste va a la cuenta, sin tocar las cuotas', async () => {
  const S3 = await arrancarServidor({ MERCADO_AUTO_DIAS: '0.00002', MERCADO_AUTO_REVISAR_SEG: '1' });
  try {
    const a3 = cliente(S3.url);
    assert.equal((await a3.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
    const u = cliente(S3.url); assert.equal((await u.alta('coste-mercado@example.com', 'profesional')).status, 200);
    const id = (await u.api('/me')).body.user.id;
    assert.equal((await a3.api('/admin/users/' + id, 'PATCH', { pagado: true })).status, 200);
    const r = await u.api('/mercado/actualizar', 'POST', { sector: 'Ficticio', actividad: 'Prueba', region: 'Murcia' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const usoAntes = (await a3.api('/admin/users')).body.users.find((x) => x.id === id).usoIA;
    // Espera a que el temporizador actualice el análisis por su cuenta
    let k = null;
    for (let i = 0; i < 60; i++) {
      k = (await a3.api('/admin/ia-coste')).body;
      if (k.recientes.some((x) => x.funcion === 'mercado-auto')) break;
      await new Promise((ok) => setTimeout(ok, 250));
    }
    const auto = k.recientes.filter((x) => x.funcion === 'mercado-auto');
    assert.ok(auto.length >= 1, 'la tarea programada debe quedar registrada');
    assert.ok(auto.every((x) => !x.empresa.interno && x.empresa.cuenta === id && x.empresa.empresa === 'principal' && x.usd > 0 && x.funcionNombre === 'Agente de mercado (actualización automática)'));
    assert.ok(k.recientes.filter((x) => x.funcion === 'mercado').length === 2, 'la actualización a mano: dos llamadas (macro y competencia)');
    assert.ok(!k.porEmpresa.some((x) => x.interno), 'nada queda como uso interno ni sin identificar');
    const usoDespues = (await a3.api('/admin/users')).body.users.find((x) => x.id === id).usoIA;
    assert.deepEqual(usoDespues, usoAntes, 'la tarea programada no gasta cuota');
  } finally { await S3.parar(); }
});
