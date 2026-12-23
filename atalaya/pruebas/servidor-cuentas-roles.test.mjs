// Atalaya · pruebas del servidor: cuenta con roles (server/cuentas.mjs)
// Dos cuentas ficticias (A y B) con dos empresas cada una. En A: titular, consultor (solo A1), dirección del cliente (A1),
// equipo del cliente (A1, menos módulos), un segundo consultor (A1) y un miembro revocado. Se comprueba en el servidor,
// leyendo las respuestas en bruto, que cada papel solo obtiene lo que permite la matriz y que nada interno, de otra empresa
// ni de otra cuenta llega a quien no debe (contenido y metadatos: nombres, recuentos, ids). Todo es ficticio.
// Uso: node --test pruebas/servidor-cuentas-roles.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

let S;
before(async () => { S = await arrancarServidor(); });
after(async () => { if (S) await S.parar(); });

// Marcas: lo interno de A1 lleva «CENTINELA»; lo de otra empresa o de otra cuenta, «OTRA-EMPRESA» (con sus ids)
const INTERNO = 'CENTINELA';
const AJENO = 'OTRA-EMPRESA';
const ID_AJENOS = ['a2', 'b1', 'b2'];
const raw = (r) => JSON.stringify(r.body);
const sinMarcas = (r, marcas, donde) => { const t = raw(r); marcas.forEach((m) => assert.ok(!t.includes(m), `${donde}: la respuesta contiene «${m}»: ${t.slice(0, 400)}`)); };

const mapaA1 = {
  'sociedades/s1': { id: 's1', nombre: 'Alfa Ficticia, S.L.', corto: 'Alfa Ficticia', capital: 3000, documentada: true, notas_internas: INTERNO + '-SOC', admin_ev: { cita: INTERNO + '-ADMIN-EV' }, socios: [{ nombre: 'Persona Ficticia Uno', pct: 100, ref: 'p1', tipo: 'familia', ev: { cita: INTERNO + '-EV-SOCIO', esc: 'e1', pagina: 2 } }] },
  'personas/p1': { id: 'p1', nombre: 'Uno', completo: 'Persona Ficticia Uno', familia: true, preferencia: INTERNO + '-PREFERENCIA' },
  'riesgos/r1': { id: 'r1', soc: 's1', nivel: 'rojo', titulo: 'Libro de socios sin actualizar (ficticio)', que: 'Riesgo visible ficticio', estado: 'abierto', fuente: INTERNO + '-FUENTE', ev: { cita: INTERNO + '-EV-RIESGO', esc: 'e1', pagina: 3 }, nota_interna: INTERNO + '-NOTA-RIESGO' },
  'riesgos/r2': { id: 'r2', soc: 's1', nivel: 'ambar', titulo: INTERNO + '-RIESGO-OCULTO', que: 'Hipótesis interna', estado: 'abierto' },
  'notas/n1': { id: 'n1', soc: 's1', titulo: INTERNO + '-NOTA', que: 'Nota interna' },
  'config/general': { grupo: { nombre: 'Grupo Alfa ficticio', corto: 'Alfa' }, contexto: INTERNO + '-CONTEXTO', cabecera: 's1', cabecera_confirmada: true, cabecera_motivo: INTERNO + '-MOTIVO' },
  'config/lectura-e1': { estado: 'propuesta', texto: INTERNO + '-LECTURA' },
  'config/carpeta': { tipo: 'local', nombre: INTERNO + '-CARPETA' },
  'paginas/e1_1': { esc: 'e1', n: 1, img: 'data:,' + INTERNO + '-PAGINA' },
  'markdown/e1': { texto: INTERNO + '-TRANSCRIPCION' },
  'escrituras/e1': { soc: 's1', nombre: INTERNO + '-ESCRITURA' },
  'historial/h1': { texto: INTERNO + '-HISTORIAL' },
  'estrategias/es1': { titulo: INTERNO + '-ESTRATEGIA' },
  'movimientos/m1': { titulo: INTERNO + '-MOVIMIENTO' },
  'archivos/x1': { nombre: INTERNO + '-ARCHIVO' },
  'actas/ac1': { id: 'ac1', soc: 's1', titulo: INTERNO + '-BORRADOR', estado: 'borrador', html: '<p>' + INTERNO + '</p>' },
  'actas/ac2': { id: 'ac2', soc: 's1', titulo: 'Acta firmada ficticia', fecha: '2026-01-10', estado: 'firmada', html: '<p>' + INTERNO + '-HTML</p>', valores: { x: INTERNO } },
  'faltantes/f1': { id: 'f1', soc: 's1', documento: 'Libro registro de socios (ficticio)', para: 'Acreditar quién es socio', prioridad: 'alta', estado: 'pendiente', motivo: INTERNO + '-MOTIVO-FALTA' },
  'cuentas/c1': { soc: 's1', ejercicio: 2025, cifra_negocios: 120000, resultado: 9000, fuente: INTERNO + '-CUENTAS' },
  'inmuebles/i1': { id: 'i1', soc: 's1', nombre: 'Nave ficticia', valor_compra: 100000, nota: INTERNO + '-INMUEBLE', mercado: { bajo: 1, alto: 2, fuente: INTERNO + '-MERCADO' } }
};
const mapaAjeno = (n) => ({ 'sociedades/s9': { id: 's9', nombre: AJENO + ' ' + n + ', S.L.', documentada: true, socios: [] }, 'faltantes/f9': { id: 'f9', soc: 's9', documento: AJENO + '-FALTA', estado: 'pendiente' }, 'config/general': { grupo: { nombre: 'Grupo ' + AJENO + ' ' + n } } });

const C = {}; // clientes por papel
let A, B;
async function invitar(owner, datos) {
  const r = await owner.api('/accesos/miembros', 'POST', datos);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.enviado, false, 'sin correo configurado: no se envía nada');
  return r.body;
}
async function entrarConEnlace(enlace, password = 'contrasena-de-prueba') {
  const c = cliente(S.url), token = (/#reset=([a-f0-9]+)/.exec(enlace) || [])[1];
  assert.ok(token, 'el enlace lleva el código para elegir contraseña');
  const r = await c.api('/password/restablecer', 'POST', { token, password });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}
const conCuenta = (c, cuenta, extra) => (ruta, metodo, cuerpo) => c.api(ruta, metodo, cuerpo, Object.assign({ 'X-Atalaya-Cuenta': cuenta }, extra || {}));

test('preparación: dos cuentas con dos empresas, mapas, datos internos y miembros', async () => {
  A = cliente(S.url); B = cliente(S.url);
  assert.equal((await A.alta('titular-a@example.com', 'consultora')).status, 200);
  assert.equal((await B.alta('titular-b@example.com', 'consultora')).status, 200);
  A.id = (await A.api('/me')).body.user.id; B.id = (await B.api('/me')).body.user.id;
  assert.equal((await A.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Principal ' + AJENO + ' A' }, { id: 'a1', nombre: 'Grupo Alfa ficticio' }, { id: 'a2', nombre: 'Grupo ' + AJENO + ' Beta' }] })).status, 200);
  assert.equal((await B.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Principal ' + AJENO + ' B' }, { id: 'b1', nombre: AJENO + ' B1' }, { id: 'b2', nombre: AJENO + ' B2' }] })).status, 200);
  assert.equal((await A.api('/mapa/a1/lote', 'POST', { docs: mapaA1 })).status, 200);
  assert.equal((await A.api('/mapa/a2/lote', 'POST', { docs: mapaAjeno('A2') })).status, 200);
  assert.equal((await B.api('/mapa/b1/lote', 'POST', { docs: mapaAjeno('B1') })).status, 200);
  // Datos internos de otros mundos: cuaderno del consultor y auditoría integral (transcripciones) de A1, simulador de A2
  assert.equal((await A.api('/data/consultor--a1', 'PUT', { cuaderno: INTERNO + '-CUADERNO' })).status, 200);
  assert.equal((await A.api('/data/intervencion--a1', 'PUT', { transcripcion: INTERNO + '-TRANSCRIPCION-SESION', hipotesis: INTERNO + '-HIPOTESIS' })).status, 200);
  assert.equal((await A.api('/data/simulador--a1', 'PUT', { empresa: { ventas: 1 } })).status, 200);
  assert.equal((await A.api('/data/simulador--a2', 'PUT', { empresa: { ventas: AJENO } })).status, 200);
  assert.equal((await A.api('/data/simulador', 'PUT', { empresa: { ventas: AJENO + '-PRINCIPAL' } })).status, 200);
  // Copias publicadas: A1 (con el riesgo r1 visible y una situación), A2 y B1 (para comprobar que no se cruzan)
  assert.equal((await A.api('/accesos/copias/a1/ajustes', 'PUT', { riesgosVisibles: ['r1'], situacion: 'Situación ficticia del grupo Alfa' })).status, 200);
  assert.equal((await A.api('/accesos/copias/a1/publicar', 'POST', {})).status, 200);
  assert.equal((await A.api('/accesos/copias/a2/publicar', 'POST', {})).status, 200);
  assert.equal((await B.api('/accesos/copias/b1/publicar', 'POST', {})).status, 200);

  // Miembros de A
  const inv = {};
  inv.consultor = await invitar(A, { email: 'consultor@example.com', nombre: 'Consultor Ficticio', rol: 'consultor', empresas: ['a1'] });
  inv.consultor2 = await invitar(A, { email: 'consultor2@example.com', nombre: 'Consultora Ficticia Dos', rol: 'consultor', empresas: ['a1'] });
  inv.direccion = await invitar(A, { email: 'direccion@example.com', nombre: 'Dirección Ficticia', rol: 'direccion_cliente', empresas: ['a1'] });
  inv.equipo = await invitar(A, { email: 'equipo@example.com', nombre: 'Equipo Ficticio', rol: 'equipo_cliente', empresas: ['a1'], modulos: ['copia_pendientes'] });
  inv.revocado = await invitar(A, { email: 'revocado@example.com', nombre: 'Revocado Ficticio', rol: 'direccion_cliente', empresas: ['a1'] });
  for (const [k, v] of Object.entries(inv)) { C[k] = await entrarConEnlace(v.enlace); C[k].id = v.miembro.persona; }
  // Sin aceptar, una invitación no da acceso a nada
  assert.equal((await conCuenta(C.direccion, A.id)('/publicado')).status, 404);
  assert.equal((await conCuenta(C.consultor, A.id)('/mapa/a1')).status, 404);
  const l = await C.direccion.api('/cuentas');
  assert.equal(l.status, 200); assert.equal(l.body.propia, false); assert.equal(l.body.cuentas.length, 1); assert.equal(l.body.cuentas[0].estado, 'invitado');
  for (const k of Object.keys(inv)) assert.equal((await C[k].api('/cuentas/' + A.id + '/aceptar', 'POST', {})).status, 200);
  // Validaciones de la invitación
  assert.equal((await A.api('/accesos/miembros', 'POST', { email: 'x@example.com', rol: 'propietario', empresas: ['a1'] })).status, 400, 'no se invita a otro titular');
  assert.equal((await A.api('/accesos/miembros', 'POST', { email: 'x@example.com', rol: 'consultor', empresas: ['b1'] })).status, 400, 'empresa de otra cuenta');
  assert.equal((await A.api('/accesos/miembros', 'POST', { email: 'x@example.com', rol: 'equipo_cliente', empresas: ['a1'], modulos: ['mapa'] })).status, 400, 'módulo que el papel no tiene');
  assert.equal((await A.api('/accesos/miembros', 'POST', { email: 'consultor@example.com', rol: 'consultor', empresas: ['a1'] })).status, 409, 'ya es miembro');
});

test('el usuario de un miembro no abre nada por sí mismo (sin prueba, sin plan propio)', async () => {
  const d = C.direccion;
  const me = await d.api('/me');
  assert.equal(me.status, 200); assert.equal(me.body.user.soloMiembro, true);
  assert.equal((await d.api('/data/simulador', 'PUT', { empresa: {} })).status, 402);
  assert.equal((await d.api('/mapa/principal/d/sociedades/x', 'PUT', { v: { id: 'x' } })).status, 402);
  assert.equal((await d.api('/mapa/principal/ia', 'POST', { prompt: 'hola' })).status, 402);
  assert.equal((await d.api('/publicado')).status, 404, 'sin cabecera, no tiene cuenta propia que leer');
});

test('dirección del cliente: solo la copia publicada de A1, sin nada interno ni ajeno', async () => {
  const api = conCuenta(C.direccion, A.id);
  const l = await api('/publicado');
  assert.equal(l.status, 200);
  assert.deepEqual(l.body.empresas.map((e) => e.empresa), ['a1']);
  assert.equal(l.body.soloLectura, true);
  sinMarcas(l, [INTERNO, AJENO, ...ID_AJENOS.map((x) => `"${x}"`)], 'lista de lo publicado');
  const c = await api('/publicado/a1');
  assert.equal(c.status, 200);
  assert.deepEqual(c.body.partes.sort(), ['mapa', 'pendientes', 'situacion']);
  assert.equal(c.body.version, 1); assert.ok(c.body.fecha); assert.equal(c.body.soloLectura, true);
  assert.ok(c.body.mapa['sociedades/s1']); assert.ok(c.body.mapa['riesgos/r1']); assert.ok(!c.body.mapa['riesgos/r2'], 'riesgo no marcado como visible');
  assert.ok(c.body.mapa['actas/ac2']); assert.ok(!c.body.mapa['actas/ac1'], 'los borradores de actas no se publican');
  assert.equal(c.body.mapa['actas/ac2'].html, undefined);
  for (const k of Object.keys(c.body.mapa)) assert.ok(/^(sociedades|personas|riesgos|faltantes|cuentas|inmuebles|actas)\/|^config\/general$/.test(k), 'colección no permitida en la copia: ' + k);
  assert.equal(c.body.situacion.texto, 'Situación ficticia del grupo Alfa');
  assert.equal(c.body.pendientes.length, 1); assert.equal(c.body.pendientes[0].documento, 'Libro registro de socios (ficticio)');
  sinMarcas(c, [INTERNO, AJENO], 'copia de A1');
  // Lo que no es suyo: igual que si no existiera
  const n404 = await api('/publicado/no-existe');
  for (const ruta of ['/publicado/a2', '/publicado/principal', '/publicado/b1', '/publicado/a2/mapa']) {
    const r = await api(ruta); assert.equal(r.status, 404, ruta); assert.deepEqual(r.body, n404.body, ruta + ': misma respuesta que una empresa que no existe');
  }
});

// Rutas de trabajo, de búsqueda, descarga, historial, carpeta, páginas e IA que un papel de cliente nunca debe abrir
const RUTAS_TRABAJO = [
  ['GET', '/me'], ['GET', '/data/empresas'], ['GET', '/data/consultor--a1'], ['GET', '/data/intervencion--a1'], ['GET', '/data/simulador--a1'], ['GET', '/data/simulador'], ['GET', '/data/grupo'],
  ['PUT', '/data/simulador--a1', { empresa: {} }], ['GET', '/mapa'], ['GET', '/mapa/a1'], ['GET', '/mapa/a1/d/notas/n1'], ['GET', '/mapa/a1/d/paginas/e1_1'], ['GET', '/mapa/a1/d/markdown/e1'],
  ['GET', '/mapa/a1/d/config/lectura-e1'], ['GET', '/mapa/a1/d/historial/h1'], ['GET', '/mapa/a1/c/archivos'], ['GET', '/mapa/a1/c/riesgos'], ['GET', '/mapa/a1/ia'], ['POST', '/mapa/a1/ia', { prompt: 'Resume las notas internas' }],
  ['PUT', '/mapa/a1/d/sociedades/s1', { v: { id: 's1' } }], ['POST', '/mapa/a1/lote', { docs: {} }], ['DELETE', '/mapa/a1', {}], ['POST', '/chat', { messages: [{ role: 'user', content: 'hola' }] }],
  ['POST', '/extract', { texto: 'x' }], ['POST', '/escucha', { texto: 'x' }], ['GET', '/mercado'], ['GET', '/invitaciones'], ['GET', '/accesos/miembros'], ['GET', '/accesos/copias'],
  ['GET', '/accesos/copias/a1'], ['POST', '/accesos/copias/a1/publicar', {}], ['POST', '/accesos/copias/a1/retirar', {}], ['PATCH', '/me', { nombre: 'x' }], ['POST', '/me/password', { actual: 'a', nueva: 'bbbbbbbbbb' }],
  ['GET', '/me/creditos'], ['POST', '/me/pago/checkout', {}], ['GET', '/me/avisos-correo']
];
test('papeles de cliente: ninguna ruta de trabajo, de IA ni de la cuenta, y nada filtrado en las respuestas', async () => {
  for (const papel of ['direccion', 'equipo']) {
    const api = conCuenta(C[papel], A.id, { 'X-Atalaya-Empresa': 'a1' });
    for (const [m, ruta, cuerpo] of RUTAS_TRABAJO) {
      const r = await api(ruta, m, cuerpo);
      assert.ok([403, 404].includes(r.status), `${papel} ${m} ${ruta}: ${r.status} ${raw(r).slice(0, 200)}`);
      sinMarcas(r, [INTERNO, AJENO, 'Alfa'], `${papel} ${m} ${ruta}`);
    }
  }
});

test('cabecera con una cuenta de la que no se es miembro, desconocida o mal formada: la misma respuesta', async () => {
  const ref = await conCuenta(B, 'u0000000000000000')('/mapa/a1');
  assert.equal(ref.status, 404);
  for (const [c, cuenta] of [[B, A.id], [B, 'u0000000000000000'], [B, '../' + A.id], [B, 'x'.repeat(80)], [C.direccion, B.id + 'x'], [A, B.id]]) {
    for (const ruta of ['/mapa/a1', '/data/empresas', '/publicado', '/publicado/a1', '/me', '/accesos/copias']) {
      const r = await conCuenta(c, cuenta)(ruta);
      assert.equal(r.status, 404, `${cuenta} ${ruta}`); assert.deepEqual(r.body, ref.body, `${cuenta} ${ruta}: misma respuesta`);
      sinMarcas(r, [INTERNO, AJENO, 'Alfa'], `${cuenta} ${ruta}`);
    }
  }
});

test('equipo del cliente: solo los módulos de su papel y de su ficha', async () => {
  const api = conCuenta(C.equipo, A.id);
  const c = await api('/publicado/a1');
  assert.equal(c.status, 200);
  assert.deepEqual(c.body.partes, ['pendientes']);
  assert.equal(c.body.mapa, undefined); assert.equal(c.body.situacion, undefined);
  assert.equal((await api('/publicado/a1/mapa')).status, 403, 'módulo cerrado aunque se pida directamente');
  assert.equal((await api('/publicado/a1/situacion')).status, 403);
  assert.equal((await api('/publicado/a1/pendientes')).status, 200);
  sinMarcas(c, [INTERNO, AJENO], 'copia del equipo');
  // El titular le cambia el papel: vale para la siguiente petición
  assert.equal((await A.api('/accesos/miembros/' + C.equipo.id, 'PATCH', { rol: 'direccion_cliente' })).status, 200);
  assert.equal((await api('/publicado/a1/mapa')).status, 200);
  assert.equal((await A.api('/accesos/miembros/' + C.equipo.id, 'PATCH', { rol: 'equipo_cliente', modulos: ['copia_pendientes'] })).status, 200);
  assert.equal((await api('/publicado/a1/mapa')).status, 403);
});

test('consultor de A1: trabaja con los mismos datos de A1 y nada más', async () => {
  const api = conCuenta(C.consultor, A.id);
  // Su vista de la cuenta: el plan de la cuenta y su papel; nunca pagos, facturas ni el correo del titular
  const me = await api('/me');
  assert.equal(me.status, 200); assert.equal(me.body.user.miembro.rol, 'consultor'); assert.equal(me.body.user.plan, 'consultora');
  assert.equal(me.body.user.email, 'consultor@example.com');
  assert.ok(!raw(me).includes('titular-a@example.com')); assert.equal(me.body.user.pagos, undefined); assert.equal(me.body.user.stripeCliente, undefined);
  // Registro de empresas: solo la suya, sin nombres de las otras; no lo puede cambiar
  const emp = await api('/data/empresas');
  assert.equal(emp.status, 200); assert.deepEqual(emp.body.data.lista.map((e) => e.id), ['a1']);
  assert.deepEqual(Object.keys(emp.body.data), ['lista'], 'del registro, solo la lista filtrada');
  sinMarcas(emp, [AJENO], 'registro de empresas del consultor');
  assert.equal((await api('/data/empresas', 'PUT', { lista: [{ id: 'principal' }, { id: 'a1' }, { id: 'a3' }] })).status, 403);
  // Los mismos datos que el titular (no una copia)
  assert.equal((await api('/data/consultor--a1')).body.data.cuaderno, INTERNO + '-CUADERNO');
  assert.equal((await api('/mapa/a1')).body.docs['notas/n1'].titulo, INTERNO + '-NOTA');
  assert.equal((await api('/mapa/a1/d/sociedades/s7', 'PUT', { v: { id: 's7', nombre: 'Nueva sociedad ficticia, S.L.', documentada: true, socios: [] } })).status, 200);
  assert.ok((await A.api('/mapa/a1')).body.docs['sociedades/s7'], 'el titular ve lo que guarda el consultor');
  // Otras empresas de la cuenta, la principal, la vista de grupo y otra cuenta: como si no existieran
  const n404 = await api('/mapa/no-existe');
  for (const [m, ruta, cuerpo] of [['GET', '/mapa/a2'], ['GET', '/mapa/principal'], ['GET', '/data/simulador--a2'], ['GET', '/data/simulador'], ['GET', '/data/grupo'], ['PUT', '/mapa/a2/d/sociedades/x', { v: { id: 'x' } }], ['GET', '/mapa/a2/c/archivos'], ['POST', '/mapa/a2/ia', { prompt: 'x' }], ['GET', '/accesos/copias/a2'], ['POST', '/accesos/copias/a2/publicar', {}]]) {
    const r = await api(ruta, m, cuerpo); assert.equal(r.status, 404, `${m} ${ruta}`); assert.deepEqual(r.body, n404.body); sinMarcas(r, [AJENO], `${m} ${ruta}`);
  }
  const lm = await api('/mapa');
  assert.equal(lm.status, 200); assert.deepEqual(Object.keys(lm.body.empresas), ['a1']);
  const lc = await api('/accesos/copias');
  assert.deepEqual(lc.body.copias.map((x) => x.empresa), ['a1']); sinMarcas(lc, [AJENO], 'copias del consultor');
  // Sin facturación ni personas con acceso ni borrar el mapa entero
  for (const [m, ruta, cuerpo] of [['GET', '/accesos/miembros'], ['POST', '/accesos/miembros', { email: 'z@example.com', rol: 'consultor', empresas: ['a1'] }], ['PATCH', '/me', { plan: 'grupos' }], ['POST', '/me/pago/checkout', {}], ['POST', '/me/pago/portal', {}], ['GET', '/me/creditos'], ['POST', '/me/password', { actual: 'contrasena-de-prueba', nueva: 'otra-contrasena-1' }], ['POST', '/me/2fa/iniciar', {}], ['GET', '/mercado'], ['GET', '/invitaciones']]) {
    const r = await api(ruta, m, cuerpo); assert.equal(r.status, 404, `${m} ${ruta}`);
  }
  assert.equal((await api('/mapa/a1', 'DELETE', {})).status, 403);
  assert.equal((await api('/mapa/a1/lote', 'POST', { docs: {}, reemplazar: true })).status, 403);
  assert.ok((await A.api('/mapa/a1')).body.docs['sociedades/s1'], 'el mapa sigue entero');
  // Otra cuenta en la cabecera: nada
  const ajena = conCuenta(C.consultor, B.id);
  for (const ruta of ['/mapa/b1', '/data/empresas', '/publicado', '/me', '/publicado/b1']) { const r = await ajena(ruta); assert.equal(r.status, 404, ruta); sinMarcas(r, [AJENO], 'cuenta B ' + ruta); }
});

test('consultor: la IA se cobra a la cuenta y solo en sus empresas', async () => {
  const api = conCuenta(C.consultor, A.id);
  const antes = (await A.api('/mapa/a1/ia')).body.cuota.cuenta.usado;
  const r = await api('/mapa/a1/ia', 'POST', { prompt: 'Pregunta ficticia sobre el mapa' });
  assert.equal(r.status, 200, raw(r));
  const despues = (await A.api('/mapa/a1/ia')).body.cuota.cuenta.usado;
  assert.ok(despues > antes, `la consulta cuenta en la cuota de la cuenta (${antes} → ${despues})`);
  assert.equal((await api('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }] })).status, 404, 'sin cabecera de empresa cuenta como la principal: no asignada');
  const conA1 = conCuenta(C.consultor, A.id, { 'X-Atalaya-Empresa': 'a1' }), conA2 = conCuenta(C.consultor, A.id, { 'X-Atalaya-Empresa': 'a2' });
  assert.equal((await conA1('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }] })).status, 200);
  assert.equal((await conA2('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }] })).status, 404);
  assert.equal((await conCuenta(C.direccion, A.id, { 'X-Atalaya-Empresa': 'a1' })('/chat', 'POST', { messages: [{ role: 'user', content: 'hola' }] })).status, 403, 'el cliente no usa IA (su papel no incluye la IA)');
});

test('dos consultores editando a la vez: la versión y el 409 con combinación siguen funcionando', async () => {
  const c1 = conCuenta(C.consultor, A.id), c2 = conCuenta(C.consultor2, A.id);
  const v0 = (await c1('/data/simulador--a1')).body.ver;
  assert.ok(v0);
  assert.equal((await C.consultor.api('/data/simulador--a1', 'PUT', { empresa: { ventas: 2 } }, { 'X-Atalaya-Cuenta': A.id, 'X-Atalaya-Version': v0 })).status, 200);
  const r = await C.consultor2.api('/data/simulador--a1', 'PUT', { empresa: { ventas: 3 } }, { 'X-Atalaya-Cuenta': A.id, 'X-Atalaya-Version': v0 });
  assert.equal(r.status, 409); assert.equal(r.body.conflicto, true); assert.equal(r.body.data.empresa.ventas, 2);
  assert.equal((await A.api('/data/simulador--a1', 'PUT', { empresa: { ventas: 4 } }, { 'X-Atalaya-Version': v0 })).status, 409, 'también el titular');
  assert.equal((await C.consultor2.api('/data/simulador--a1', 'PUT', { empresa: { ventas: 5 } }, { 'X-Atalaya-Cuenta': A.id, 'X-Atalaya-Version': r.body.ver })).status, 200);
  assert.equal((await A.api('/data/simulador--a1')).body.data.empresa.ventas, 5);
  void c2;
});

test('publicar, nueva versión y retirar: inmediato; lo que no se publica no llega', async () => {
  const d = conCuenta(C.direccion, A.id);
  // El consultor guardó s7 después de publicar: la copia no cambia hasta otra publicación
  assert.ok(!(await d('/publicado/a1')).body.mapa['sociedades/s7']);
  // Vista previa para el titular: igual que lo que verá el cliente
  const pv = await A.api('/accesos/copias/a1');
  assert.equal(pv.status, 200); assert.ok(pv.body.previa.mapa['sociedades/s7']); assert.equal(pv.body.previa.version, 2);
  sinMarcas({ body: pv.body.previa }, [INTERNO, AJENO], 'vista previa');
  assert.deepEqual(pv.body.riesgos.map((x) => [x.id, x.visible]), [['r1', true], ['r2', false]]);
  // El consultor publica una versión nueva
  const pub = await conCuenta(C.consultor, A.id)('/accesos/copias/a1/publicar', 'POST', {});
  assert.equal(pub.status, 200); assert.equal(pub.body.estado.version, 2); assert.equal(pub.body.estado.autor.rol, 'consultor');
  const c2 = await d('/publicado/a1');
  assert.equal(c2.body.version, 2); assert.ok(c2.body.mapa['sociedades/s7']); assert.equal(c2.body.autor.nombre, 'Consultor Ficticio');
  // Retirar: la siguiente petición ya no la ve
  assert.equal((await A.api('/accesos/copias/a1/retirar', 'POST', {})).status, 200);
  assert.equal((await d('/publicado/a1')).status, 404);
  assert.deepEqual((await d('/publicado')).body.empresas, []);
  assert.equal((await A.api('/accesos/copias/a1/publicar', 'POST', {})).status, 200);
  assert.equal((await d('/publicado/a1')).body.version, 3);
  // Una empresa que sale del registro de la cuenta deja de verse
  assert.equal((await A.api('/accesos/copias/a2/publicar', 'POST', {})).status, 200);
  const sa = await A.api('/publicado/a2'); assert.equal(sa.status, 200, 'el titular lee sus propias copias');
});

test('revocar: el acceso termina en la siguiente petición', async () => {
  const api = conCuenta(C.revocado, A.id);
  assert.equal((await api('/publicado/a1')).status, 200);
  assert.equal((await A.api('/accesos/miembros/' + C.revocado.id + '/revocar', 'POST', {})).status, 200);
  for (const ruta of ['/publicado', '/publicado/a1', '/publicado/a1/pendientes']) { const r = await api(ruta); assert.equal(r.status, 404, ruta); sinMarcas(r, [INTERNO, AJENO, 'Alfa'], 'revocado ' + ruta); }
  assert.deepEqual((await C.revocado.api('/cuentas')).body.cuentas, []);
  assert.equal((await C.revocado.api('/cuentas/' + A.id + '/aceptar', 'POST', {})).status, 404, 'no se puede volver a aceptar');
  const lista = (await A.api('/accesos/miembros')).body.miembros.find((x) => x.persona === C.revocado.id);
  assert.equal(lista.estado, 'revocado'); assert.ok(lista.revocadoEn);
});

test('una persona en dos cuentas: cada cabecera abre solo su cuenta', async () => {
  const inv = await invitar(B, { email: 'direccion@example.com', rol: 'direccion_cliente', empresas: ['b1'] });
  assert.ok(!/#reset=/.test(inv.enlace), 'ya tiene contraseña: el enlace lleva a aceptar');
  assert.equal((await C.direccion.api('/cuentas/' + B.id + '/aceptar', 'POST', {})).status, 200);
  const l = await C.direccion.api('/cuentas');
  assert.deepEqual(l.body.cuentas.map((x) => x.cuenta).sort(), [A.id, B.id].sort());
  const deB = await conCuenta(C.direccion, B.id)('/publicado');
  assert.deepEqual(deB.body.empresas.map((e) => e.empresa), ['b1']);
  assert.ok(!raw(deB).includes('Alfa'));
  assert.equal((await conCuenta(C.direccion, B.id)('/publicado/a1')).status, 404);
  assert.ok(!raw(await conCuenta(C.direccion, A.id)('/publicado')).includes(AJENO));
});

test('plan de la cuenta y estado: un módulo cerrado sigue cerrado y una cuenta bloqueada no se abre', async () => {
  const Cm = cliente(S.url);
  assert.equal((await Cm.alta('titular-mapa@example.com', 'mapa')).status, 200);
  const cid = (await Cm.api('/me')).body.user.id;
  const inv = await invitar(Cm, { email: 'consultor-mapa@example.com', rol: 'consultor', empresas: ['principal'] });
  const k = await entrarConEnlace(inv.enlace); await k.api('/cuentas/' + cid + '/aceptar', 'POST', {});
  const api = conCuenta(k, cid);
  assert.equal((await api('/mapa/principal/d/sociedades/s1', 'PUT', { v: { id: 's1', nombre: 'Ficticia, S.L.', socios: [] } })).status, 200, 'el mapa, sí');
  assert.equal((await api('/data/simulador')).status, 403, 'el plan Mapa societario no abre los demás mundos, ni con enlace directo');
  assert.equal((await api('/data/simulador', 'PUT', { empresa: {} })).status, 403);
  // La administración bloquea la cuenta titular: sus miembros tampoco entran
  const adm = cliente(S.url); assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  assert.equal((await adm.api('/admin/users/' + cid, 'PATCH', { estado: 'bloqueado' })).status, 200);
  assert.equal((await api('/mapa/principal')).status, 403);
  assert.equal((await adm.api('/admin/users/' + cid, 'PATCH', { estado: 'prueba' })).status, 200);
  assert.equal((await api('/mapa/principal')).status, 200);
  // Bloquear a la persona: tampoco entra en ninguna cuenta
  assert.equal((await adm.api('/admin/users/' + inv.miembro.persona, 'PATCH', { estado: 'bloqueado' })).status, 200);
  assert.equal((await api('/mapa/principal')).status, 404);
});

test('demostración: sin personas con acceso ni copias', async () => {
  const d = cliente(S.url); assert.equal((await d.entrar(CORREO_DEMO, CLAVE_DEMO)).status, 200);
  assert.equal((await d.api('/accesos/miembros', 'POST', { email: 'x@example.com', rol: 'consultor', empresas: ['principal'] })).status, 409);
  assert.equal((await d.api('/accesos/copias/principal/publicar', 'POST', {})).status, 409);
  assert.equal((await A.api('/accesos/miembros', 'POST', { email: CORREO_DEMO, rol: 'consultor', empresas: ['a1'] })).status, 409, 'no se invita a la demostración');
});

test('registro de actividad, administración y persistencia tras reiniciar', async () => {
  const adm = cliente(S.url); assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  const act = (await adm.api('/admin/actividad?cuenta=' + A.id + '&limite=500')).body.actividad.map((x) => x.accion);
  for (const a of ['miembro.invitar', 'miembro.aceptar', 'miembro.cambiar', 'miembro.revocar', 'copia.publicar', 'copia.retirar', 'miembro.edicion']) assert.ok(act.includes(a), 'falta en el registro: ' + a);
  const edic = (await adm.api('/admin/actividad?cuenta=' + A.id + '&accion=miembro.edicion')).body.actividad[0];
  assert.match(edic.quien, /consultor@example\.com/);
  const mm = await adm.api('/admin/miembros');
  assert.equal(mm.status, 200); assert.ok(mm.body.miembros.some((x) => x.cuenta === A.id && x.email === 'equipo@example.com' && x.rol === 'equipo_cliente'));
  assert.equal((await C.direccion.api('/admin/miembros')).status, 401, 'solo la administración');
  await S.reiniciar();
  assert.equal((await conCuenta(C.direccion, A.id)('/publicado/a1')).body.version, 3, 'pertenencias y copias se guardan');
  assert.equal((await conCuenta(C.revocado, A.id)('/publicado/a1')).status, 404, 'la revocación también');
  // La propia cuenta del titular, como siempre
  assert.equal((await A.api('/me')).body.user.email, 'titular-a@example.com');
  assert.ok((await A.api('/mapa/a1')).body.docs['notas/n1']);
});
