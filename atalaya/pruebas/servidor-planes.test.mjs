// Atalaya · pruebas del servidor: qué abre cada plan
// Plan Mapa societario (solo el mapa: el resto de mundos rechazado en la API, también su IA), Grupos con todo lo de
// Consultora, Consultora y Profesional, y Esencial (ya no se ofrece; las cuentas que lo tienen siguen igual). El Mapa
// societario, desde Consultora: Profesional sin mapa, no (ver servidor-oferta.test.mjs). Cuentas y datos ficticios.
// Uso: node --test pruebas/servidor-planes.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

let S;
before(async () => { S = await arrancarServidor(); });
after(async () => { if (S) await S.parar(); });

const soc = (id) => ({ id, nombre: 'Sociedad ficticia ' + id + ', S.L.', corto: 'Ficticia ' + id, socios: [], documentada: true });
const sim = { empresa: { ventas: 100000 }, sector: 'industria' };
const est = { comercial: {} };
const MUNDOS = [['simulador', sim], ['estrategia', est], ['personas', { personas: [] }], ['intervencion', { v: 1 }], ['consultor', { v: 1 }], ['agenda', { v: 1, tareas: [] }], ['nota', { _global: {} }], ['libro', { v: 1 }], ['grupo', { elim: {} }], ['avisos', { n: 0 }]];
const estado = async (c, clave, v) => (await c.api('/data/' + clave, 'PUT', v)).status;

test('plan Mapa societario: alta con prueba y solo el mapa', async () => {
  const c = cliente(S.url);
  const a = await c.alta('mapa-solo@example.com', 'mapa');
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.user.plan, 'mapa');
  assert.equal(a.body.user.estado, 'prueba');
  assert.equal(a.body.user.requiereTarjeta, false, 'sin precio en Stripe, prueba sin tarjeta');
  // El mapa, sí
  assert.equal((await c.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: soc('s1') })).status, 200);
  assert.ok((await c.api('/mapa/principal')).body.docs['sociedades/s1']);
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'Pregunta sobre el mapa' })).status, 200);
  // Su empresa, sí (registro de empresas); una segunda empresa, no (una empresa: un grupo familiar)
  assert.equal(await estado(c, 'empresas', { lista: [{ id: 'principal', nombre: 'Grupo ficticio' }] }), 200);
  assert.equal(await estado(c, 'empresas', { lista: [{ id: 'principal', nombre: 'Grupo ficticio' }, { id: 'e2', nombre: 'Otra' }] }), 403);
  // Ningún otro mundo guarda datos
  for (const [k, v] of MUNDOS) assert.equal(await estado(c, k, v), 403, 'debería rechazar ' + k);
  // Ni su IA: asistente fuera del mapa, extracción, auditoría y mercado
  assert.equal((await c.api('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }], page: 'estrategia' })).status, 403);
  assert.equal((await c.api('/extract', 'POST', { texto: 'Balance ficticio' })).status, 403);
  assert.equal((await c.api('/escucha', 'POST', { texto: 'Transcripción ficticia' })).status, 403);
  assert.equal((await c.api('/mercado/actualizar', 'POST', { sector: 'industria' })).status, 403);
  assert.equal((await c.api('/mercado')).status, 403);
  assert.equal((await c.api('/invitaciones', 'POST', { test: 'disc', nombre: 'Persona ficticia', email: 'persona@example.com' })).status, 403);
  // La guía dentro del propio mapa, sí
  const g = await c.api('/chat', 'POST', { messages: [{ role: 'user', content: 'abre los riesgos' }], page: 'mapa', modo: 'guia' });
  assert.equal(g.status, 200, JSON.stringify(g.body));
});

test('plan Mapa societario: pasar a Consultora conserva el mapa; a Profesional lo guarda sin abrirlo; volver al mapa solo en la prueba', async () => {
  const c = cliente(S.url);
  await c.alta('mapa-sube@example.com', 'mapa');
  await c.api('/mapa/principal/d/sociedades/s9', 'PUT', { v: soc('s9') });
  const r = await c.api('/me', 'PATCH', { plan: 'consultora' });
  assert.equal(r.status, 200); assert.equal(r.body.user.plan, 'consultora'); assert.equal(r.body.user.mapaIncluido, true);
  assert.ok((await c.api('/mapa/principal')).body.docs['sociedades/s9'], 'el mapa se conserva en Consultora');
  assert.equal(await estado(c, 'simulador', sim), 200, 'ya puede usar el simulador');
  // Profesional no incluye el mapa: sus datos se quedan guardados, pero no se abren
  const p = await c.api('/me', 'PATCH', { plan: 'profesional' });
  assert.equal(p.status, 200); assert.equal(p.body.user.mapaIncluido, false);
  const cerrado = await c.api('/mapa/principal');
  assert.equal(cerrado.status, 403); assert.match(cerrado.body.error, /desde el plan Consultora/);
  // En la prueba puede volver al plan Mapa societario, y el mapa sigue ahí
  assert.equal((await c.api('/me', 'PATCH', { plan: 'mapa' })).body.user.plan, 'mapa');
  assert.ok((await c.api('/mapa/principal')).body.docs['sociedades/s9'], 'el mapa vuelve a abrirse tal como estaba');
});

test('administración: concede el plan Mapa societario con cuota pactada', async () => {
  const c = cliente(S.url);
  await c.alta('mapa-concede@example.com', 'mapa');
  assert.equal((await c.api('/me/solicitar-pago', 'POST', {})).status, 200);
  const adm = cliente(S.url);
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  const r = await adm.api('/admin/conceder', 'POST', { email: 'mapa-concede@example.com', plan: 'mapa', cuota: 1, periodo: 'mensual', meses: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.user.plan, 'mapa'); assert.equal(r.body.user.pagado, true); assert.equal(r.body.user.cuotaPactada, 1);
  const me = (await c.api('/me')).body.user;
  assert.equal(me.plan, 'mapa'); assert.equal(me.pagado, true);
  // Con el acceso pagado, sigue siendo solo el mapa
  assert.equal(await estado(c, 'simulador', sim), 403);
  // Y no se baja solo al plan Mapa desde un plan pagado
  const p = cliente(S.url); await p.alta('pagado-profesional@example.com', 'profesional');
  await adm.api('/admin/conceder', 'POST', { email: 'pagado-profesional@example.com', plan: 'grupos', cuota: 1 });
  assert.equal((await p.api('/me', 'PATCH', { plan: 'mapa' })).status, 403);
});

test('Grupos incluye lo de Consultora: personas, auditoría integral, cuaderno, test por enlace y su IA', async () => {
  const c = cliente(S.url);
  await c.alta('grupos-todo@example.com', 'profesional');
  const adm = cliente(S.url);
  await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN });
  assert.equal((await adm.api('/admin/conceder', 'POST', { email: 'grupos-todo@example.com', plan: 'grupos', cuota: 1 })).status, 200);
  for (const [k, v] of MUNDOS) assert.equal(await estado(c, k, v), 200, 'Grupos debería guardar ' + k);
  // Sociedades del grupo y empresas cliente en el mismo registro, sin límite
  const lista = [{ id: 'principal', nombre: 'Holding ficticia', rol: 'holding' }, { id: 'f1', nombre: 'Filial ficticia', rol: 'filial', matriz: 'principal' }, { id: 'c1', nombre: 'Cliente ficticio', rol: 'cliente' }];
  assert.equal(await estado(c, 'empresas', { lista }), 200);
  assert.equal(await estado(c, 'personas--c1', { personas: [] }), 200);
  assert.equal(await estado(c, 'intervencion--c1', { v: 1 }), 200);
  assert.equal((await c.api('/mapa/c1/d/sociedades/s1', 'PUT', { v: soc('s1') })).status, 200, 'mapa del cliente');
  assert.equal((await c.api('/escucha', 'POST', { texto: 'Transcripción ficticia de una sesión', forma: '{}' })).status, 200);
  const inv = await c.api('/invitaciones', 'POST', { test: 'disc', nombre: 'Persona ficticia', email: 'persona-g@example.com', empresaId: 'c1' });
  assert.equal(inv.status, 200, JSON.stringify(inv.body));
});

test('Consultora y Profesional; Esencial ya no se elige', async () => {
  const co = cliente(S.url); await co.alta('consultora-igual@example.com', 'consultora');
  for (const [k, v] of MUNDOS) assert.equal(await estado(co, k, v), 200, 'Consultora debería guardar ' + k);
  assert.equal((await co.api('/escucha', 'POST', { texto: 'Transcripción ficticia', forma: '{}' })).status, 200);
  const pr = cliente(S.url); await pr.alta('profesional-igual@example.com', 'profesional');
  for (const [k, v] of MUNDOS) assert.equal(await estado(pr, k, v), ['personas', 'intervencion', 'consultor', 'grupo'].includes(k) ? 403 : 200, 'Profesional · ' + k);
  assert.equal((await pr.api('/escucha', 'POST', { texto: 'x' })).status, 403);
  assert.equal((await pr.api('/mapa/principal/d/sociedades/s', 'PUT', { v: soc('s') })).status, 403, 'Profesional sin mapa: el mapa está incluido desde Consultora');
  assert.equal((await co.api('/mapa/principal/d/sociedades/s', 'PUT', { v: soc('s') })).status, 200, 'Consultora, con mapa');
  // Esencial ya no se ofrece: el alta en Esencial se rechaza (las cuentas que lo tienen, en servidor-oferta.test.mjs)
  const es = cliente(S.url); const ae = await es.alta('esencial-igual@example.com', 'esencial');
  assert.equal(ae.status, 400); assert.match(ae.body.error, /Esencial ya no se ofrece/);
  // Grupos no se elige al darse de alta
  const g = cliente(S.url); assert.equal((await g.alta('grupos-alta@example.com', 'grupos')).body.user.plan, 'profesional');
});

test('demostración: tres vistas (Consultora, Grupos y Mapa societario)', async () => {
  const d = cliente(S.url);
  assert.equal((await d.entrar(CORREO_DEMO, CLAVE_DEMO)).status, 200);
  const g = await d.api('/me/demo/vista', 'POST', { plan: 'grupos' });
  assert.equal(g.status, 200); assert.equal(g.body.user.plan, 'grupos');
  const reg = (await d.api('/data/empresas')).body.data;
  assert.ok(reg.lista.some((e) => e.rol === 'holding') && reg.lista.some((e) => e.rol === 'filial'), 'grupo con holding y filiales');
  const clis = reg.lista.filter((e) => e.rol === 'cliente');
  assert.ok(clis.length >= 1, 'cartera con clientes');
  const conMapa = (await d.api('/mapa')).body.empresas;
  assert.ok(clis.some((e) => conMapa[e.id] >= 1), 'al menos un cliente con mapa');
  const m = await d.api('/me/demo/vista', 'POST', { plan: 'mapa' });
  assert.equal(m.status, 200); assert.equal(m.body.user.plan, 'mapa');
  const mp = await d.api('/mapa/principal');
  assert.ok(Object.keys(mp.body.docs).filter((k) => k.startsWith('sociedades/')).length >= 4, 'el grupo ficticio del mapa');
  assert.ok(Object.values(mp.body.docs).every((x) => !x.cif), 'sin NIF');
  assert.equal(await estado(d, 'simulador', sim), 403, 'la vista Mapa societario no abre otros mundos');
  assert.equal((await d.api('/me/demo/vista', 'POST', { plan: 'consultora' })).body.user.plan, 'consultora');
});
