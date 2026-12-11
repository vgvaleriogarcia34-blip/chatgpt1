// Atalaya · pruebas del servidor: créditos extra de IA
// El saldo se gasta solo por encima de las cuotas (diaria de la cuenta por número y por texto, mensual y diaria de la empresa),
// se devuelve si la consulta falla y la demostración nunca lo usa; la administración añade y quita créditos (con registro) y
// nadie más puede; la compra está apagada sin CREDITOS_PAQUETES; el aviso firmado de una compra suma una sola vez y no toca
// los pagos ni el plan; y el aviso de una suscripción sigue igual que antes. Cuentas, sesiones y claves ficticias.
// Uso: node --test pruebas/servidor-creditos.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

const SECRETO = 'whsec_prueba_creditos_ficticio';
const CUOTAS = { IA_DIARIA_PRUEBA: '4', IA_CARACTERES_PRUEBA: '60000', IA_DIARIA_EMPRESA: '3', IA_DIARIA_DEMO: '2', STRIPE_WEBHOOK_SECRET: SECRETO };

/* API de Anthropic simulada propia: responde texto y falla con 400 (sin reintentos) si la pregunta lleva FALLO_PRUEBA */
function iaConFallo() {
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (/FALLO_PRUEBA/.test(b)) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Fallo de prueba' } })); }
      res.writeHead(200, { 'Content-Type': 'application/json', 'request-id': 'req_creditos_' + crypto.randomUUID() });
      res.end(JSON.stringify({ id: 'msg_prueba', type: 'message', role: 'assistant', model: 'modelo-prueba', content: [{ type: 'text', text: 'Respuesta de prueba.' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } }));
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => new Promise((x) => srv.close(x)) })));
}
/* Stripe simulado: guarda cada sesión de Checkout pedida (cuerpo en formulario) y devuelve una dirección ficticia */
function stripeFalso() {
  const pedidas = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      pedidas.push({ ruta: req.url, p: Object.fromEntries(new URLSearchParams(b)) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'cs_test_ficticia_' + pedidas.length, url: 'https://pago.example.com/cs_test_ficticia_' + pedidas.length }));
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}`, pedidas, cerrar: () => new Promise((x) => srv.close(x)) })));
}
// Aviso firmado como lo firma Stripe y como lo comprueba el servidor: HMAC-SHA256 de «t.cuerpo» con el secreto del webhook
async function aviso(url, ev) {
  const cuerpo = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', SECRETO).update(`${t}.${cuerpo}`).digest('hex');
  const r = await fetch(url + '/api/stripe/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${t},v1=${v1}` }, body: cuerpo });
  return { status: r.status, body: await r.json().catch(() => null) };
}

let S, S2, IA, IA2, ST, adm;
before(async () => {
  IA = await iaConFallo();
  S = await arrancarServidor(Object.assign({}, CUOTAS, { ANTHROPIC_BASE_URL: IA.url }));
  adm = cliente(S.url);
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
});
after(async () => { if (S) await S.parar(); if (S2) await S2.parar(); if (IA) await IA.cerrar(); if (IA2) await IA2.cerrar(); if (ST) await ST.cerrar(); });

const chat = (c, texto, extra = {}, emp) => c.api('/chat', 'POST', Object.assign({ messages: [{ role: 'user', content: texto }], page: 'estrategia' }, extra), emp ? { 'X-Atalaya-Empresa': emp } : {});
const yo = async (c) => (await c.api('/me')).body.user;
const dar = (a, id, cantidad, motivo = 'Créditos de prueba', quitar = false) => a.api(`/admin/users/${id}/creditos`, 'POST', { cantidad, motivo, quitar });
async function cuenta(email, plan = 'profesional') { const c = cliente(S.url); const r = await c.alta(email, plan); assert.equal(r.status, 200, JSON.stringify(r.body)); return { c, id: r.body.user.id }; }

test('cuota diaria de la cuenta (número): el saldo solo se gasta por encima del límite y la parte que pasa', async () => {
  const { c, id } = await cuenta('cred-cuenta@example.com');
  assert.equal((await dar(adm, id, 1.5)).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await chat(c, 'Pregunta ' + i)).status, 200);
  assert.equal((await yo(c)).creditosIA, 1.5, 'dentro de la cuota no se gasta nada');
  // La quinta pasa del límite diario (4): cuesta 1 crédito
  assert.equal((await chat(c, 'Quinta')).status, 200);
  let u = await yo(c);
  assert.equal(u.creditosIA, 0.5);
  const m = u.creditosMov[u.creditosMov.length - 1];
  assert.equal(m.delta, -1); assert.equal(m.saldo, 0.5); assert.equal(m.funcion, 'chat'); assert.match(m.motivo, /cuota diaria de IA de su cuenta/);
  // Sin saldo suficiente: 429 con lo que se ha agotado, cuándo se renueva, el saldo y lo que necesita
  const r = await chat(c, 'Sexta');
  assert.equal(r.status, 429);
  assert.match(r.body.error, /límite diario/); assert.match(r.body.error, /Tiene 0,5 créditos extra y esta consulta necesita 1/);
  assert.match(r.body.error, /pida más créditos a su consultor o administrador/);
  assert.doesNotMatch(r.body.error, /Puede añadir créditos/, 'sin compra activada no se ofrece comprar');
  assert.equal(r.body.cuota, 'cuenta-dia'); assert.equal(r.body.creditos, 0.5); assert.equal(r.body.necesarios, 1); assert.equal(r.body.compra, false);
  assert.match(r.body.renueva, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await yo(c)).creditosIA, 0.5, 'una consulta parada no gasta');
  // Una consulta de guía (peso 0,25) sí cabe en el saldo
  assert.equal((await chat(c, 'Llévame al simulador', { modo: 'guia' })).status, 200);
  assert.equal((await yo(c)).creditosIA, 0.25);
});

test('volumen de texto diario: el exceso se cobra a 1 crédito por 50.000 caracteres', async () => {
  const { c, id } = await cuenta('cred-texto@example.com');
  await dar(adm, id, 10);
  const texto = 'a'.repeat(100000), chars = JSON.stringify([{ role: 'user', content: texto }]).length + 2; // + las herramientas («[]»)
  assert.equal((await chat(c, texto)).status, 200);
  const u = await yo(c), esperado = Math.ceil(((chars - 60000) / 50000) * 100 - 1e-9) / 100;
  assert.equal(u.creditosIA, Math.round((10 - esperado) * 100) / 100);
  assert.match(u.creditosMov[u.creditosMov.length - 1].motivo, /volumen de texto/);
});

test('cuota mensual de la empresa (Consultora) y, si se pasan dos límites a la vez, se cobra una sola vez', async () => {
  const { c, id } = await cuenta('cred-empresa-mes@example.com', 'consultora');
  assert.equal((await adm.api('/admin/users/' + id, 'PATCH', { iaEmpresaMes: 2 })).status, 200);
  await dar(adm, id, 1);
  assert.equal((await chat(c, 'Uno')).status, 200);
  assert.equal((await chat(c, 'Dos')).status, 200);
  assert.equal((await yo(c)).creditosIA, 1);
  // Tercera: pasa la mensual de la empresa (2); no la diaria (3) ni la de la cuenta (4)
  assert.equal((await chat(c, 'Tres')).status, 200);
  const u = await yo(c), m = u.creditosMov[u.creditosMov.length - 1];
  assert.equal(u.creditosIA, 0); assert.equal(m.empresa, 'principal'); assert.match(m.motivo, /cuota mensual de IA de esta empresa/);
  // Cuarta, sin saldo: la mensual se avisa primero, con su renovación el día 1
  const r = await chat(c, 'Cuatro');
  assert.equal(r.status, 429); assert.equal(r.body.cuota, 'empresa-mes'); assert.equal(r.body.empresa, 'principal');
  assert.match(r.body.renueva, /-01$/); assert.match(r.body.error, /límite mensual de IA de esta empresa \(2 consultas\)/);
  // Con saldo: pasa a la vez la mensual y la diaria de la empresa (4 > 3), y cuesta 1, no 2
  await dar(adm, id, 3);
  assert.equal((await chat(c, 'Cuatro otra vez')).status, 200);
  const u2 = await yo(c), m2 = u2.creditosMov[u2.creditosMov.length - 1];
  assert.equal(u2.creditosIA, 2); assert.equal(m2.delta, -1); assert.match(m2.motivo, /mensual.*y.*diaria/);
});

test('cuota diaria de la empresa (Consultora)', async () => {
  const { c, id } = await cuenta('cred-empresa-dia@example.com', 'consultora');
  for (let i = 0; i < 3; i++) assert.equal((await chat(c, 'Pregunta ' + i)).status, 200);
  const r = await chat(c, 'Cuarta');
  assert.equal(r.status, 429); assert.equal(r.body.cuota, 'empresa-dia'); assert.equal(r.body.creditos, 0);
  assert.match(r.body.error, /límite diario de IA de esta empresa \(3 consultas\)/);
  await dar(adm, id, 1);
  assert.equal((await chat(c, 'Cuarta, con créditos')).status, 200);
  const u = await yo(c);
  assert.equal(u.creditosIA, 0); assert.match(u.creditosMov[u.creditosMov.length - 1].motivo, /cuota diaria de IA de esta empresa/);
});

test('si la consulta falla, los créditos se devuelven', async () => {
  const { c, id } = await cuenta('cred-fallo@example.com');
  for (let i = 0; i < 4; i++) assert.equal((await chat(c, 'Pregunta ' + i)).status, 200);
  await dar(adm, id, 2);
  const r = await chat(c, 'FALLO_PRUEBA por encima del límite');
  assert.equal(r.status, 502, JSON.stringify(r.body));
  const u = await yo(c), ult = u.creditosMov.slice(-2);
  assert.equal(u.creditosIA, 2, 'el saldo vuelve a 2');
  assert.deepEqual(ult.map((m) => m.delta), [-1, 1]); assert.match(ult[1].motivo, /Devolución/);
  // Y la siguiente consulta, que sí responde, cobra
  assert.equal((await chat(c, 'Ahora sí')).status, 200);
  assert.equal((await yo(c)).creditosIA, 1);
});

test('la cuenta de demostración nunca usa créditos', async () => {
  const d = cliente(S.url);
  const e = await d.entrar(CORREO_DEMO, CLAVE_DEMO); assert.equal(e.status, 200, JSON.stringify(e.body));
  const r0 = await dar(adm, e.body.user.id, 5);
  assert.equal(r0.status, 409, 'la administración no da créditos a la demostración');
  let r, n = 0;
  do { r = await chat(d, 'Pregunta de la demostración'); n++; } while (r.status === 200 && n < 6);
  assert.equal(r.status, 429); assert.equal(r.body.limiteDemo, true);
  assert.equal(r.body.cuota, undefined, 'sin aviso de créditos'); assert.doesNotMatch(r.body.error, /créditos/);
  assert.ok(!(await yo(d)).creditosMov, 'sin movimientos');
  assert.equal((await d.api('/me/creditos')).body.saldo, null);
  assert.equal((await d.api('/me/creditos/checkout', 'POST', { paquete: 'x' })).status, 404);
});

test('administración: añadir y quitar con motivo y registro; nadie más puede', async () => {
  const { c, id } = await cuenta('cred-admin@example.com');
  // Una cuenta de cliente (o sin sesión) no llega a la ruta de administración
  assert.equal((await dar(c, id, 50)).status, 401);
  assert.equal((await dar(cliente(S.url), id, 50)).status, 401);
  assert.equal((await yo(c)).creditosIA, undefined);
  // Validaciones
  assert.equal((await dar(adm, id, 0)).status, 400);
  assert.equal((await dar(adm, id, 5, '')).status, 400, 'el motivo es obligatorio');
  assert.equal((await dar(adm, 'u-no-existe', 5)).status, 404);
  // Añadir y quitar
  const a = await dar(adm, id, 12.5, 'Ampliación pactada de prueba');
  assert.equal(a.status, 200); assert.equal(a.body.user.creditosIA, 12.5);
  assert.equal((await dar(adm, id, 20, 'Quitar de más', true)).status, 409, 'no baja de cero');
  const q = await dar(adm, id, 2.5, 'Corrección de prueba', true);
  assert.equal(q.status, 200); assert.equal(q.body.user.creditosIA, 10);
  const u = await yo(c);
  assert.deepEqual(u.creditosMov.map((m) => [m.delta, m.saldo, m.motivo, m.por]), [[12.5, 12.5, 'Ampliación pactada de prueba', 'administración'], [-2.5, 10, 'Corrección de prueba', 'administración']]);
  const act = (await adm.api('/admin/actividad?accion=ia.creditos&cuenta=' + id)).body.actividad;
  assert.equal(act.length, 2);
  assert.ok(act.some((x) => /Añade 12,5 créditos · Ampliación pactada de prueba/.test(x.nota) && x.despues.creditosIA === 12.5));
  assert.ok(act.some((x) => /Quita 2,5 créditos/.test(x.nota) && x.antes.creditosIA === 12.5 && x.despues.creditosIA === 10));
  assert.ok(act.every((x) => /administración/.test(x.quien)));
  // El cliente ve su saldo y su historial
  const v = (await c.api('/me/creditos')).body;
  assert.equal(v.saldo, 10); assert.equal(v.movimientos.length, 2); assert.equal(v.movimientos[0].delta, -2.5, 'el más reciente primero');
  // El cliente no puede ponerse créditos por su cuenta
  await c.api('/me', 'PATCH', { creditosIA: 9999, creditosMov: [], comprasCreditos: [] });
  assert.equal((await yo(c)).creditosIA, 10);
});

test('sin CREDITOS_PAQUETES la compra está apagada', async () => {
  const h = await (await fetch(S.url + '/api/health')).json();
  assert.equal(h.creditos, false);
  const { c } = await cuenta('cred-sin-compra@example.com');
  assert.equal((await c.api('/me/creditos')).body.compra, false);
  const r = await c.api('/me/creditos/checkout', 'POST', { paquete: 'c100' });
  assert.equal(r.status, 404); assert.match(r.body.error, /no está activada/);
});

test('aviso firmado de una compra de créditos: suma una vez y no toca pagos, plan ni acceso', async () => {
  const { c, id } = await cuenta('cred-compra@example.com');
  const antes = await yo(c);
  const sesion = { id: 'cs_test_creditos_1', object: 'checkout.session', mode: 'payment', payment_status: 'paid', client_reference_id: id, customer: 'cus_ficticio_1', amount_total: 2500, currency: 'eur', payment_intent: 'pi_ficticio_1', metadata: { tipo: 'creditos', cuenta: id, paquete: 'c100', creditos: '100' } };
  // Firma incorrecta: se rechaza
  const mal = await fetch(S.url + '/api/stripe/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` }, body: JSON.stringify({ id: 'evt_mal', type: 'checkout.session.completed', data: { object: sesion } }) });
  assert.equal(mal.status, 400);
  assert.equal((await aviso(S.url, { id: 'evt_cred_1', type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: sesion } })).status, 200);
  let u = await yo(c);
  assert.equal(u.creditosIA, 100);
  assert.equal(u.comprasCreditos.length, 1); assert.equal(u.comprasCreditos[0].sesion, 'cs_test_creditos_1'); assert.equal(u.comprasCreditos[0].importe, 25);
  // Repetido: el mismo evento y otro evento de la misma sesión (p. ej. async_payment_succeeded) no suman otra vez
  assert.equal((await aviso(S.url, { id: 'evt_cred_1', type: 'checkout.session.completed', data: { object: sesion } })).body.repetido, true);
  assert.equal((await aviso(S.url, { id: 'evt_cred_2', type: 'checkout.session.completed', data: { object: sesion } })).status, 200);
  assert.equal((await aviso(S.url, { id: 'evt_cred_3', type: 'checkout.session.async_payment_succeeded', data: { object: sesion } })).status, 200);
  // Un aviso de factura con la misma marca tampoco cuenta como pago del plan
  assert.equal((await aviso(S.url, { id: 'evt_cred_4', type: 'invoice.paid', data: { object: { id: 'in_ficticia_1', object: 'invoice', customer: 'cus_ficticio_1', amount_paid: 2500, metadata: { tipo: 'creditos', cuenta: id }, lines: { data: [] } } } })).status, 200);
  u = await yo(c);
  assert.equal(u.creditosIA, 100, 'una sola vez');
  assert.equal(u.comprasCreditos.length, 1);
  // Nada del plan cambia
  assert.deepEqual(u.pagos || [], antes.pagos || []);
  assert.equal(!!u.pagado, false); assert.equal(u.estado, antes.estado); assert.equal(u.plan, antes.plan); assert.equal(u.venceAcceso, antes.venceAcceso);
  for (const k of ['stripeCliente', 'stripeSuscripcion', 'stripeEstado', 'pruebaStripeUsada']) assert.equal(u[k], undefined, k);
  assert.equal(u.requiereTarjeta, false);
  const act = (await adm.api('/admin/actividad?cuenta=' + id)).body.actividad;
  assert.ok(act.some((x) => x.accion === 'ia.creditos' && x.quien === 'stripe'));
  assert.ok(!act.some((x) => /^(stripe\.|pago\.)/.test(x.accion)), 'ni checkout del plan ni pagos');
});

test('con paquetes y clave de Stripe pero sin el secreto del aviso, la compra sigue apagada (no se podría abonar)', async () => {
  const S3 = await arrancarServidor({ STRIPE_SECRET_KEY: 'sk_test_ficticia_de_prueba', STRIPE_WEBHOOK_SECRET: '', CREDITOS_PAQUETES: JSON.stringify([{ id: 'c10', creditos: 10, eur: 3 }]) });
  try {
    assert.equal((await (await fetch(S3.url + '/api/health')).json()).creditos, false);
    const c = cliente(S3.url); await c.alta('cred-sin-secreto@example.com');
    assert.equal((await c.api('/me/creditos/checkout', 'POST', { paquete: 'c10' })).status, 404);
  } finally { await S3.parar(); }
});

test('aviso de una suscripción (Checkout del plan): igual que antes', async () => {
  const { c, id } = await cuenta('cred-suscripcion@example.com');
  const sesion = { id: 'cs_test_plan_1', object: 'checkout.session', mode: 'subscription', payment_status: 'paid', client_reference_id: id, customer: 'cus_ficticio_2', subscription: 'sub_ficticia_2', amount_total: 4900, currency: 'eur', metadata: { cuenta: id, plan: 'profesional', periodo: 'mensual' } };
  assert.equal((await aviso(S.url, { id: 'evt_plan_1', type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: sesion } })).status, 200);
  const u = await yo(c);
  assert.equal(u.pagado, true); assert.equal(u.estado, 'activo'); assert.equal(u.plan, 'profesional'); assert.equal(u.periodo, 'mensual');
  assert.equal(u.stripeCliente, 'cus_ficticio_2'); assert.equal(u.stripeSuscripcion, 'sub_ficticia_2'); assert.equal(u.stripeEstado, 'active');
  const dias = (Date.parse(u.venceAcceso) - Date.now()) / 864e5;
  assert.ok(dias > 30 && dias < 36, 'vencimiento provisional de un mes más la gracia: ' + dias);
  assert.equal(u.creditosIA, undefined); assert.equal(u.comprasCreditos, undefined);
  const act = (await adm.api('/admin/actividad?cuenta=' + id)).body.actividad;
  assert.ok(act.some((x) => x.accion === 'stripe.checkout'));
  // Y la factura pagada de la suscripción se apunta en sus pagos, como siempre
  assert.equal((await aviso(S.url, { id: 'evt_plan_2', type: 'invoice.paid', data: { object: { id: 'in_ficticia_2', object: 'invoice', customer: 'cus_ficticio_2', subscription: 'sub_ficticia_2', amount_paid: 4900, billing_reason: 'subscription_create', number: 'F-PRUEBA-1', lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 30 * 86400 } }] } } } })).status, 200);
  const u2 = await yo(c);
  assert.equal(u2.pagos.length, 1); assert.equal(u2.pagos[0].importe, 49); assert.equal(u2.pagos[0].stripeFactura, 'in_ficticia_2');
});

test('con CREDITOS_PAQUETES y Stripe: paquetes, pago único con price_data y aviso con enlace', async () => {
  IA2 = await iaConFallo(); ST = await stripeFalso();
  S2 = await arrancarServidor({ IA_DIARIA_PRUEBA: '1', ANTHROPIC_BASE_URL: IA2.url, STRIPE_WEBHOOK_SECRET: SECRETO, STRIPE_SECRET_KEY: 'sk_test_ficticia_de_prueba', STRIPE_API_URL: ST.url, CREDITOS_PAQUETES: JSON.stringify([{ id: 'c10', creditos: 10, eur: 3 }, { id: 'c50', creditos: 50, eur: 12.5 }]) });
  const h = await (await fetch(S2.url + '/api/health')).json();
  assert.deepEqual(h.creditos.paquetes.map((p) => p.id), ['c10', 'c50']); assert.equal(h.creditos.iva, 'no-incluido');
  const c = cliente(S2.url); const a = await c.alta('cred-tienda@example.com'); assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.user.requiereTarjeta, false, 'sin precios de planes, la prueba sigue sin tarjeta');
  assert.equal((await c.api('/me/creditos')).body.compra.paquetes.length, 2);
  // Por encima de la cuota, el aviso ofrece añadir créditos con el enlace
  assert.equal((await chat(c, 'Una')).status, 200);
  const r = await chat(c, 'Dos');
  assert.equal(r.status, 429); assert.equal(r.body.compra, true);
  assert.match(r.body.error, /Puede añadir créditos: http:\/\/127\.0\.0\.1:\d+\/app\.html#creditos/); assert.match(r.body.error, /se usa solo al llegar al límite/);
  // Compra
  assert.equal((await c.api('/me/creditos/checkout', 'POST', { paquete: 'no-existe' })).status, 400);
  const k = await c.api('/me/creditos/checkout', 'POST', { paquete: 'c50' });
  assert.equal(k.status, 200, JSON.stringify(k.body)); assert.match(k.body.url, /^https:\/\/pago\.example\.com\//);
  const p = ST.pedidas[ST.pedidas.length - 1];
  assert.equal(p.ruta, '/v1/checkout/sessions');
  assert.equal(p.p.mode, 'payment'); assert.equal(p.p['line_items[0][price_data][unit_amount]'], '1250'); assert.equal(p.p['line_items[0][price_data][currency]'], 'eur');
  assert.equal(p.p['line_items[0][price]'], undefined, 'sin precios de Stripe');
  assert.equal(p.p['metadata[tipo]'], 'creditos'); assert.equal(p.p['metadata[creditos]'], '50'); assert.equal(p.p['metadata[paquete]'], 'c50');
  assert.equal(p.p['metadata[cuenta]'], a.body.user.id); assert.equal(p.p.client_reference_id, a.body.user.id);
  assert.equal(p.p['automatic_tax[enabled]'], undefined, 'sin STRIPE_IMPUESTOS no se suma el IVA');
  assert.equal(p.p['subscription_data[metadata][plan]'], undefined);
  // La demostración no compra
  const d = cliente(S2.url); await d.entrar(CORREO_DEMO, CLAVE_DEMO);
  assert.equal((await d.api('/me/creditos/checkout', 'POST', { paquete: 'c10' })).status, 403);
  assert.equal((await d.api('/me/creditos')).body.compra, false);
});
