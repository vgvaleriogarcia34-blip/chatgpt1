// Atalaya · pruebas del servidor: la oferta nueva
// · Esencial ya no se ofrece: alta, cambio de plan, códigos de prueba y alta por el asistente lo rechazan o lo llevan a
//   Profesional; la copia de los datos lleva el mapa guardado aunque el plan ya no lo abra; una cuenta Esencial que ya existe entra y trabaja igual que siempre (y solo la administración lo asigna).
// · Mapa societario desde Consultora: Profesional sin mapa recibe 403 en el mapa (la carpeta de la empresa sigue abierta);
//   Consultora en sus tres tramos (5, 10 y 15 empresas cliente), Grupos, el plan Mapa societario y la demostración lo tienen.
// · Mapa heredado: al primer arranque con este cambio, las cuentas Profesional o Esencial que ya tenían un mapa con contenido
//   lo conservan; las que solo tenían la carpeta, o bajan después a Profesional, no.
// Cuentas y datos ficticios. Uso: node --test pruebas/servidor-oferta.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

let S;
before(async () => { S = await arrancarServidor(); });
after(async () => { if (S) await S.parar(); });

const soc = (id) => ({ id, nombre: 'Sociedad ficticia ' + id + ', S.L.', corto: 'Ficticia ' + id, socios: [], documentada: true });
const admin = async (url) => { const a = cliente(url); assert.equal((await a.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200); return a; };
const idDe = async (c) => (await c.api('/me')).body.user.id;
// Entrar en el mapa (lectura y escritura) y en su IA: los estados de cada ruta
const mapa = async (c, emp = 'principal') => ({
  leer: (await c.api('/mapa/' + emp)).status,
  escribir: (await c.api(`/mapa/${emp}/d/sociedades/s1`, 'PUT', { v: soc('s1') })).status,
  doc: (await c.api(`/mapa/${emp}/d/sociedades/s1`)).status,
  col: (await c.api(`/mapa/${emp}/c/sociedades`)).status,
  lote: (await c.api(`/mapa/${emp}/lote`, 'POST', { docs: { 'riesgos/r1': { id: 'r1', titulo: 'Riesgo ficticio' } } })).status,
  ia: (await c.api(`/mapa/${emp}/ia`, 'POST', { prompt: 'Pregunta ficticia sobre el mapa' })).status
});
const MUNDOS = [['simulador', { empresa: { ventas: 100000 }, sector: 'industria' }], ['estrategia', { comercial: {} }], ['personas', { personas: [] }], ['intervencion', { v: 1 }], ['consultor', { v: 1 }], ['agenda', { v: 1, tareas: [] }], ['nota', { _global: {} }], ['libro', { v: 1 }], ['grupo', { elim: {} }], ['avisos', { n: 0 }]];
const TODO_200 = { leer: 200, escribir: 200, doc: 200, col: 200, lote: 200, ia: 200 };
const TODO_403 = { leer: 403, escribir: 403, doc: 403, col: 403, lote: 403, ia: 403 };

test('Esencial no se ofrece: alta, cambio de plan y códigos de prueba', async () => {
  const c = cliente(S.url);
  const a = await c.alta('oferta-esencial@example.com', 'esencial');
  assert.equal(a.status, 400); assert.equal(a.body.planRetirado, true);
  // Sin plan o con uno que no existe, Profesional como siempre; Grupos tampoco se elige al darse de alta
  assert.equal((await cliente(S.url).alta('oferta-sin-plan@example.com', '')).body.user.plan, 'profesional');
  // Desde la prueba, nadie pasa a Esencial (ni desde Profesional ni desde Consultora)
  const p = cliente(S.url); await p.alta('oferta-pasa@example.com', 'profesional');
  const r = await p.api('/me', 'PATCH', { plan: 'esencial' });
  assert.equal(r.status, 403); assert.match(r.body.error, /Esencial ya no se ofrece/);
  assert.equal((await p.api('/me')).body.user.plan, 'profesional');
  const co = cliente(S.url); await co.alta('oferta-pasa-co@example.com', 'consultora');
  assert.equal((await co.api('/me', 'PATCH', { plan: 'esencial' })).status, 403);
  // Códigos de prueba: no se pueden crear para Esencial; sí para Profesional y Consultora
  const adm = await admin(S.url);
  const ce = await adm.api('/admin/codigos', 'POST', { codigo: 'OFERTA-ESENCIAL-1', plan: 'esencial', dias: 14 });
  assert.equal(ce.status, 400); assert.match(ce.body.error, /Esencial ya no se ofrece/);
  assert.equal((await adm.api('/admin/codigos', 'POST', { codigo: 'OFERTA-CONSULTORA-1', plan: 'consultora', dias: 14 })).status, 200);
  // La administración sí puede asignar Esencial a mano (cuentas antiguas)
  const asignar = await adm.api('/admin/users/' + (await idDe(p)), 'PATCH', { plan: 'esencial' });
  assert.equal(asignar.status, 200, JSON.stringify(asignar.body));
});

test('una cuenta Esencial que ya existe entra y trabaja igual que siempre', async () => {
  const c = cliente(S.url); await c.alta('oferta-esencial-antigua@example.com', 'profesional');
  const adm = await admin(S.url);
  assert.equal((await adm.api('/admin/users/' + (await idDe(c)), 'PATCH', { plan: 'esencial' })).status, 200);
  // Entra con su contraseña de siempre y sigue en Esencial
  const otra = cliente(S.url);
  const e = await otra.entrar('oferta-esencial-antigua@example.com', 'contrasena-de-prueba');
  assert.equal(e.status, 200); assert.equal(e.body.user.plan, 'esencial');
  // Lo que abría Esencial, mundo a mundo como antes: todo menos el sistema estratégico, lo del consultor y el grupo
  for (const [k, v] of MUNDOS) assert.equal((await otra.api('/data/' + k, 'PUT', v)).status, ['estrategia', 'personas', 'intervencion', 'consultor', 'grupo'].includes(k) ? 403 : 200, 'Esencial · ' + k);
  assert.equal((await otra.api('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }], page: 'simulador' })).status, 200);
  // Puede cambiar su forma de pago sin perder el plan, y subir a Profesional; volver a Esencial, ya no
  const per = await otra.api('/me', 'PATCH', { plan: 'esencial', periodo: 'anual' });
  assert.equal(per.status, 200, JSON.stringify(per.body)); assert.equal(per.body.user.plan, 'esencial'); assert.equal(per.body.user.periodo, 'anual');
  assert.equal((await otra.api('/me', 'PATCH', { periodo: 'mensual' })).body.user.plan, 'esencial');
  // Sin mapa con contenido el día del cambio, Esencial no abre el mapa (como Profesional)
  assert.deepEqual(await mapa(otra), TODO_403);
  const sube = await otra.api('/me', 'PATCH', { plan: 'profesional' });
  assert.equal(sube.status, 200); assert.equal(sube.body.user.plan, 'profesional');
  assert.equal((await otra.api('/me', 'PATCH', { plan: 'esencial' })).status, 403);
});

test('Profesional sin mapa: 403 en el mapa y su IA; la carpeta de la empresa sigue abierta', async () => {
  const c = cliente(S.url); const a = await c.alta('oferta-profesional@example.com', 'profesional');
  assert.equal(a.body.user.mapaIncluido, false);
  assert.deepEqual(await mapa(c), TODO_403);
  const r = await c.api('/mapa/principal');
  assert.equal(r.body.sinMapa, true); assert.match(r.body.error, /incluido desde el plan Consultora/);
  // La carpeta de la empresa (conexión y registro) guarda y lee como siempre
  assert.equal((await c.api('/mapa/principal/d/config/carpeta', 'PUT', { v: { tipo: 'local', nombre: 'Documentos ficticios' } })).status, 200);
  assert.equal((await c.api('/mapa/principal/d/config/carpeta')).body.v.nombre, 'Documentos ficticios');
  assert.equal((await c.api('/mapa/principal/lote', 'POST', { docs: { 'archivos/a1': { id: 'a1', ruta: 'Ventas 2025.csv', destino: 'listado', estado: 'hecho' } } })).status, 200);
  assert.ok((await c.api('/mapa/principal/c/archivos')).body.docs.a1);
  // …pero no deja colar documentos del mapa con el registro, ni reemplazarlo todo
  assert.equal((await c.api('/mapa/principal/lote', 'POST', { docs: { 'archivos/a2': { id: 'a2' }, 'sociedades/s2': soc('s2') } })).status, 403);
  assert.equal((await c.api('/mapa/principal/lote', 'POST', { docs: { 'archivos/a3': { id: 'a3' } }, reemplazar: true })).status, 403);
  // Otra configuración del mapa, tampoco
  assert.equal((await c.api('/mapa/principal/d/config/criterio', 'PUT', { v: { x: 1 } })).status, 403);
  // La IA de la carpeta (clasificar un archivo dudoso, solo texto) sí; con imágenes o «a fondo», no
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'Clasifique este archivo de la carpeta de una empresa española. TIPO_PRUEBA=listado SOLO JSON', json: true, uso: 'carpeta' })).status, 200);
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'Lea esta escritura', uso: 'carpeta', tier: 'complex' })).status, 403);
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'Lea esta escritura', uso: 'carpeta', images: [{ media_type: 'image/png', data: 'iVBORw0KGgo=' }] })).status, 403);
  // El resumen de la cartera (sin mapas) y el contador de IA siguen; borrar el mapa de una empresa, también
  assert.equal((await c.api('/mapa')).status, 200);
  assert.equal((await c.api('/mapa/principal/ia')).status, 200);
  assert.equal((await c.api('/mapa/principal', 'DELETE', {})).status, 200);
});

test('Consultora en sus tres tramos (5, 10 y 15 empresas cliente) y Grupos tienen el mapa', async () => {
  for (const [n, tramo] of [[1, 5], [6, 10], [11, 15]]) {
    const c = cliente(S.url); const a = await c.alta(`oferta-consultora-${tramo}@example.com`, 'consultora');
    assert.equal(a.body.user.mapaIncluido, true);
    const lista = [{ id: 'principal', nombre: 'Despacho ficticio' }].concat(Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), nombre: 'Cliente ficticio ' + (i + 1), rol: 'cliente' })));
    assert.equal((await c.api('/data/empresas', 'PUT', { lista })).status, 200, 'tramo ' + tramo);
    assert.deepEqual(await mapa(c, 'c' + n), TODO_200, 'Consultora, tramo de ' + tramo + ': mapa del último cliente');
    assert.deepEqual(await mapa(c), TODO_200, 'Consultora, tramo de ' + tramo + ': mapa de su propia empresa');
  }
  const g = cliente(S.url); await g.alta('oferta-grupos@example.com', 'profesional');
  const adm = await admin(S.url);
  assert.equal((await adm.api('/admin/conceder', 'POST', { email: 'oferta-grupos@example.com', plan: 'grupos', cuota: 1 })).status, 200);
  assert.equal((await g.api('/me')).body.user.mapaIncluido, true);
  assert.deepEqual(await mapa(g), TODO_200);
  // El plan Mapa societario, como siempre
  const m = cliente(S.url); await m.alta('oferta-mapa@example.com', 'mapa');
  assert.deepEqual(await mapa(m), TODO_200);
});

test('demostración: el mapa en sus vistas', async () => {
  const d = cliente(S.url);
  const e = await d.entrar(CORREO_DEMO, CLAVE_DEMO);
  assert.equal(e.status, 200); assert.equal(e.body.user.mapaIncluido, true);
  for (const plan of ['consultora', 'grupos', 'mapa']) {
    assert.equal((await d.api('/me/demo/vista', 'POST', { plan })).status, 200);
    const r = await d.api('/mapa/principal');
    assert.equal(r.status, 200, 'vista ' + plan);
  }
  await d.api('/me/demo/vista', 'POST', { plan: 'consultora' });
});

test('mapa heredado: Profesional o Esencial con mapa el día del cambio lo conservan; con solo la carpeta, o bajando después, no', async () => {
  // Servidor propio: la marca se pone una vez, al arrancar, y aquí se simula una base de antes del cambio
  const T = await arrancarServidor();
  try {
    const adm = await admin(T.url);
    // Cuentas que existían antes del cambio (entonces el mapa estaba en todos los planes): se crean en Consultora con su
    // mapa y se pasan al plan que tenían, como estaban en la base antigua
    const conMapa = cliente(T.url); await conMapa.alta('heredado-profesional@example.com', 'consultora');
    assert.equal((await conMapa.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: soc('s1') })).status, 200);
    const esencial = cliente(T.url); await esencial.alta('heredado-esencial@example.com', 'consultora');
    assert.equal((await esencial.api('/mapa/principal/d/personas/p1', 'PUT', { v: { id: 'p1', nombre: 'Persona ficticia' } })).status, 200);
    const carpeta = cliente(T.url); await carpeta.alta('heredado-carpeta@example.com', 'profesional');
    assert.equal((await carpeta.api('/mapa/principal/d/config/carpeta', 'PUT', { v: { tipo: 'local', nombre: 'Carpeta ficticia' } })).status, 200);
    assert.equal((await carpeta.api('/mapa/principal/lote', 'POST', { docs: { 'archivos/a1': { id: 'a1', ruta: 'Ventas.csv' } } })).status, 200);
    const sinNada = cliente(T.url); await sinNada.alta('heredado-nada@example.com', 'profesional');
    const consultora = cliente(T.url); await consultora.alta('heredado-consultora@example.com', 'consultora');
    await consultora.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: soc('s1') });
    assert.equal((await adm.api('/admin/users/' + (await idDe(conMapa)), 'PATCH', { plan: 'profesional' })).status, 200);
    assert.equal((await adm.api('/admin/users/' + (await idDe(esencial)), 'PATCH', { plan: 'esencial' })).status, 200);
    // Hoy (con la marca ya puesta al arrancar), bajar a Profesional no da el mapa
    assert.equal((await conMapa.api('/mapa/principal')).status, 403, 'antes de simular la base antigua, sin mapa');
    // Base antigua: sin la marca de la migración. Al arrancar se marcan las que tenían mapa con contenido
    await T.reiniciar(() => { const db = new DatabaseSync(path.join(T.datos, 'atalaya.db')); db.prepare("DELETE FROM meta WHERE k = 'migraciones'").run(); db.close(); });
    assert.match(T.salida(), /Mapa societario desde Consultora: 2 cuentas Profesional o Esencial con mapa lo conservan/);
    const yo = (await conMapa.api('/me')).body.user;
    assert.equal(yo.plan, 'profesional'); assert.equal(yo.mapaIncluido, true); assert.deepEqual(yo.mapaHeredado.empresas, ['principal']);
    assert.ok((await conMapa.api('/mapa/principal')).body.docs['sociedades/s1'], 'conserva su mapa');
    assert.deepEqual(await mapa(conMapa), TODO_200, 'y sigue trabajando en él');
    assert.deepEqual(await mapa(esencial), TODO_200, 'Esencial con mapa, también');
    assert.equal((await esencial.api('/me')).body.user.plan, 'esencial', 'sin cambiarle el plan');
    assert.deepEqual(await mapa(carpeta), TODO_403, 'solo la carpeta de la empresa no es un mapa');
    assert.deepEqual(await mapa(sinNada), TODO_403, 'sin mapa, nada que heredar');
    // La marca se pone una sola vez: bajar después a Profesional con mapa no lo hereda, ni tras otro arranque
    assert.equal((await adm.api('/admin/users/' + (await idDe(consultora)), 'PATCH', { plan: 'profesional' })).status, 200);
    await T.reiniciar();
    assert.equal((T.salida().match(/Mapa societario desde Consultora/g) || []).length, 2, 'la migración no se repite en el tercer arranque');
    assert.equal((await consultora.api('/mapa/principal')).status, 403, 'bajar después no hereda el mapa');
    assert.equal((await conMapa.api('/mapa/principal')).status, 200, 'la cuenta heredada lo sigue teniendo tras reiniciar');
    // La administración ve la marca en la lista de cuentas
    const lista = (await (await admin(T.url)).api('/admin/users')).body.users;
    assert.ok(lista.find((u) => u.email === 'heredado-profesional@example.com').mapaHeredado);
  } finally { await T.parar(); }
});

test('alta por el asistente telefónico: Esencial pasa a Profesional', async () => {
  const T = await arrancarServidor({ INTEGRACION_TOKEN: 'integracion-de-prueba-1234' });
  try {
    const a = cliente(T.url);
    const r = await a.api('/integracion/invitar', 'POST', { email: 'asistente-esencial@example.com', nombre: 'Persona ficticia', plan: 'esencial' }, { Authorization: 'Bearer integracion-de-prueba-1234' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.ok, true);
    const u = (await (await admin(T.url)).api('/admin/users')).body.users.find((x) => x.email === 'asistente-esencial@example.com');
    assert.equal(u.plan, 'profesional');
  } finally { await T.parar(); }
});

test('copia de los datos: el mapa guardado se entrega aunque el plan ya no lo abra', async () => {
  const c = cliente(S.url); await c.alta('oferta-copia@example.com', 'consultora');
  assert.equal((await c.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: soc('s1') })).status, 200);
  assert.equal((await c.api('/me', 'PATCH', { plan: 'profesional' })).status, 200);
  assert.equal((await c.api('/mapa/principal')).status, 403, 'Profesional no abre el mapa');
  const r = await c.api('/mapa/principal/copia');
  assert.equal(r.status, 200); assert.ok(r.body.docs['sociedades/s1'], 'la copia lleva el mapa guardado');
  // Solo lectura: no hay forma de escribir por ahí, y no da el mapa de otra cuenta
  assert.equal((await c.api('/mapa/principal/copia', 'PUT', { v: 1 })).status, 404);
  const otra = cliente(S.url); await otra.alta('oferta-copia-otra@example.com', 'profesional');
  assert.deepEqual((await otra.api('/mapa/principal/copia')).body.docs, {});
});

test('código de prueba antiguo de Esencial: da la prueba en Profesional', async () => {
  const T = await arrancarServidor();
  try {
    const adm = await admin(T.url);
    assert.equal((await adm.api('/admin/codigos', 'POST', { codigo: 'ANTIGUO-ESENCIAL-1', plan: 'profesional', dias: 10 })).status, 200);
    // Se simula un código creado cuando Esencial se ofrecía
    await T.reiniciar(() => {
      const db = new DatabaseSync(path.join(T.datos, 'atalaya.db'));
      const r = db.prepare("SELECT v FROM meta WHERE k = 'codigosPrueba'").get(), cods = JSON.parse(r.v);
      Object.values(cods).forEach((c) => { c.plan = 'esencial'; });
      db.prepare("UPDATE meta SET v = ? WHERE k = 'codigosPrueba'").run(JSON.stringify(cods)); db.close();
    });
    const c = cliente(T.url);
    const a = await c.api('/register', 'POST', { email: 'codigo-antiguo@example.com', password: 'contrasena-de-prueba', nombre: 'Persona de prueba', empresa: 'Empresa de prueba', plan: 'profesional', codigo: 'ANTIGUO-ESENCIAL-1' });
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(a.body.user.plan, 'profesional'); assert.equal(a.body.user.pruebaCodigo.dias, 10);
  } finally { await T.parar(); }
});
