// Atalaya · pruebas del servidor: importar en una cuenta el mapa societario de la herramienta de oficina (solo la
// administración). Simular y aplicar, sin duplicar ni borrar, conflictos con la versión de la cuenta salvo que se elija
// la importada, escrituras ya en la cuenta (fichas aplicadas y lecturas de la cola sin archivo), huella de la simulación,
// deshacer, límites, registro de actividad y aislamiento entre cuentas y empresas. Todo con datos FICTICIOS.
// Uso: node --test pruebas/servidor-importar-mapa.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente, CLAVE_ADMIN } from './util/servidor.mjs';
import { convertir } from '../server/importar-mapa.mjs';
import { exportacionFicticia, CAB, OP } from './fixtures/oficina-ficticia.mjs';

let S, adm;
before(async () => {
  S = await arrancarServidor({ MAPA_MAX_DOC_KB: '64', MAPA_MAX_EMPRESA_MB: '0.5', MAPA_MAX_DOCS: '300' });
  adm = cliente(S.url);
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
});
after(async () => { if (S) await S.parar(); });

// Escrituras de la exportación ficticia que coinciden con lo que ya tiene la cuenta: dos fichas aplicadas y cuatro lecturas
const EXTRA = { escrituras: {} };
for (let k = 1; k <= 2; k++) EXTRA.escrituras['ea' + k] = { id: 'ea' + k, soc: CAB, nombre: `Escritura aplicada ficticia ${k}`, fecha: `2020-0${k}-10`, protocolo: `${k}00/2020`, drive: 'drive-ficticio-a' + k };
for (let k = 1; k <= 4; k++) EXTRA.escrituras['el' + k] = { id: 'el' + k, soc: OP, nombre: `escritura ficticia ${k}`, fecha: null, drive: 'drive-ficticio-l' + k };
const { lote: LOTE } = convertir(exportacionFicticia(EXTRA), { grupo: 'Grupo Alcor (ficticio)' });
const DIRECTOS = Object.keys(LOTE.docs).length;

async function cuenta(email, plan = 'grupos', empresas = ['grupo1']) {
  const c = cliente(S.url);
  assert.equal((await c.alta(email, 'profesional')).status, 200);
  assert.equal((await adm.api('/admin/conceder', 'POST', { email, plan, cuota: 1 })).status, 200);
  assert.equal((await c.entrar(email, 'contrasena-de-prueba')).status, 200);
  assert.equal((await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Principal (ficticia)' }].concat(empresas.map((id) => ({ id, nombre: 'Cliente ficticio ' + id }))) })).status, 200);
  const id = (await adm.api('/admin/users')).body.users.find((u) => u.email === email).id;
  return { c, id };
}
const imp = (id, emp, cuerpo) => adm.api(`/admin/users/${id}/empresas/${emp}/importar-mapa`, 'POST', cuerpo);
const deshacer = (id, emp, cuerpo = {}) => adm.api(`/admin/users/${id}/empresas/${emp}/deshacer-importacion`, 'POST', cuerpo);
const mapa = async (c, emp) => (await c.api('/mapa/' + emp)).body;
const de = (docs, col) => Object.keys(docs).filter((k) => k.startsWith(col + '/'));

/* La cuenta tiene ya 72 escrituras: 6 aplicadas (fichas «escrituras/…», dos con páginas), 1 que no se pudo leer y 65
   pendientes cuyos archivos ya no están abiertos (lecturas «config/lectura-…» de la cola). Identificadores ficticios. */
function setentaYDos() {
  const d = { 'sociedades/sA': { id: 'sA', nombre: 'CARTERA ALCOR FICTICIA SL', corto: 'Cartera', cif: 'B-00000001', documentada: true, socios: [{ nombre: 'Persona Uno (ficticia)', ref: 'pA', pct: 100, tipo: 'familia' }] }, 'personas/pA': { id: 'pA', nombre: 'Persona Uno (ficticia)' }, 'config/general': { cabecera: 'sA', cabecera_confirmada: true } };
  for (let k = 1; k <= 6; k++) d['escrituras/esc' + k] = Object.assign({ soc: 'sA', nombre: `Escritura aplicada ficticia ${k}`, archivo: `Escritura aplicada ficticia ${k}.pdf`, fecha: `2020-0${k}-10`, protocolo: `${k}00/2020`, notario: '' }, k <= 2 ? { paginas: { total: 2, ok: [1, 2] } } : {});
  d['config/lectura-error'] = { id: 'lectura-error', nombre: 'Escaneo ilegible ficticio.pdf', estado: 'error', error: 'No se ha podido abrir el archivo' };
  for (let k = 1; k <= 65; k++) d['config/lectura-p' + k] = { id: 'lectura-p' + k, nombre: `Escritura ficticia ${k}.pdf`, estado: 'pendiente', tipo: 'escritura', bytes: 1000 + k };
  return d;
}

test('solo la administración: sin sesión 401, con la sesión de un cliente 403', async () => {
  const { c, id } = await cuenta('imp-permisos@example.com');
  const anon = cliente(S.url);
  assert.equal((await anon.api(`/admin/users/${id}/empresas/grupo1/importar-mapa`, 'POST', { lote: LOTE, modo: 'simular' })).status, 401);
  assert.equal((await c.api(`/admin/users/${id}/empresas/grupo1/importar-mapa`, 'POST', { lote: LOTE, modo: 'aplicar' })).status, 403);
  assert.equal((await c.api(`/admin/users/${id}/empresas/grupo1/deshacer-importacion`, 'POST', {})).status, 403);
  assert.equal((await c.api(`/admin/users/${id}/mapa-empresas`)).status, 401, 'la lista de empresas tampoco');
  assert.equal(de((await mapa(c, 'grupo1')).docs, 'sociedades').length, 0, 'el cliente no ha podido escribir nada');
  // Empresa que no es de la cuenta, modo que falta, lote que borra o toca lo reservado
  assert.equal((await imp(id, 'otra', { lote: LOTE, modo: 'simular' })).status, 403);
  assert.equal((await imp(id, 'grupo1', { lote: LOTE })).status, 400);
  assert.equal((await imp(id, 'grupo1', { lote: { docs: { 'sociedades/x': null } }, modo: 'simular' })).status, 400);
  assert.equal((await imp(id, 'grupo1', { lote: { docs: { 'config/carpeta': { tipo: 'drive' } } }, modo: 'simular' })).status, 400);
  assert.equal((await imp(id, 'grupo1', { lote: { docs: { 'inventada/x': { a: 1 } } }, modo: 'simular' })).status, 400);
});

test('simular no escribe; aplicar escribe lo nuevo, todo junto, con registro; repetir no duplica', async () => {
  const { c, id } = await cuenta('imp-nueva@example.com');
  const s = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal(s.status, 200);
  assert.equal(s.body.resumen.nuevo, DIRECTOS); assert.equal(s.body.resumen.conflicto, 0);
  assert.equal(s.body.limites.cabe, true);
  assert.equal(Object.keys((await mapa(c, 'grupo1')).docs).length, 0, 'simular no toca nada');
  const a = await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s.body.huella });
  assert.equal(a.status, 200);
  assert.equal(a.body.nuevos, DIRECTOS);
  const M = a.body.mapa;
  assert.deepEqual([M.sociedades, M.riesgos, M.faltantes, M.cuentas, M.escrituras, M.inspeccion, M.actas, M.estrategias, M.grupo], [3, 2, 2, 1, 9, 1, 1, 1, true]);
  // El cliente lo ve al abrir su mapa; la zona «oficina» no viaja en la carga, pero se puede leer
  const docs = (await mapa(c, 'grupo1')).docs;
  assert.equal(de(docs, 'sociedades').length, 3);
  assert.equal(de(docs, 'oficina').length, 0);
  assert.equal((await c.api('/mapa/grupo1/d/oficina/proyectos.pr1')).body.v.coleccion, 'proyectos');
  assert.ok(de(docs, 'historial').some((k) => /importacion-/.test(k)), 'queda en el historial del mapa');
  // Registro de actividad: quién, qué cuenta y recuentos (sin datos de la empresa)
  const act = (await adm.api('/admin/actividad?accion=mapa.importar&cuenta=' + id)).body.actividad;
  assert.equal(act.length, 1);
  assert.equal(act[0].despues.nuevos, DIRECTOS); assert.equal(act[0].despues.empresa, 'grupo1');
  assert.match(act[0].quien, /administración/);
  assert.doesNotMatch(JSON.stringify(act[0]), /Alcor/);
  // Otra vez lo mismo: todo igual, nada que aplicar, nada duplicado
  const s2 = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal(s2.body.resumen.nuevo, 0); assert.equal(s2.body.resumen.igual, DIRECTOS);
  assert.equal((await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s2.body.huella })).status, 409);
  assert.equal(de((await mapa(c, 'grupo1')).docs, 'escrituras').length, 9);
  // La lista de la administración enseña el recuento y la importación
  const E = (await adm.api(`/admin/users/${id}/mapa-empresas`)).body.empresas.find((e) => e.id === 'grupo1');
  assert.equal(E.mapa.sociedades, 3); assert.equal(E.importaciones.length, 1);
});

test('una cuenta con 72 escrituras (6 aplicadas, 1 sin leer, 65 sin archivo): se reconcilian sin duplicar ni borrar', async () => {
  const { c, id } = await cuenta('imp-72@example.com');
  const previo = setentaYDos();
  assert.equal((await c.api('/mapa/grupo1/lote', 'POST', { docs: previo })).status, 200);
  const s = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal(s.status, 200);
  const E = s.body.escrituras;
  assert.equal(E.enLaCuenta, 72); assert.equal(E.lecturasPendientes, 65); assert.equal(E.lecturasError, 1);
  assert.equal(E.importadas, 9); assert.equal(E.coincidenEscritura, 2); assert.equal(E.coincidenLectura, 4); assert.equal(E.nuevas, 7);
  const fila = (r) => s.body.filas.find((f) => f.ruta === r);
  assert.equal(fila('escrituras/ea1').destino, 'escrituras/esc1');
  assert.equal(fila('escrituras/el1').lectura.id, 'lectura-p1');
  assert.equal(fila('sociedades/' + CAB).destino, 'sociedades/sA', 'la cabecera se reconoce por su CIF');
  assert.equal(fila('sociedades/' + CAB).estado, 'conflicto');
  assert.equal(fila('personas/p1').destino, 'personas/pA');
  assert.equal(fila('config/general').estado, 'conflicto');
  // Aplicar sin elegir nada: lo de la cuenta se queda tal cual
  const a = await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s.body.huella });
  assert.equal(a.status, 200);
  const docs = (await c.api('/mapa/grupo1')).body.docs;
  for (const [k, v] of Object.entries(previo)) assert.deepEqual(docs[k], v, 'sin tocar ' + k);
  assert.equal(de(docs, 'escrituras').length, 6 + 7, 'ninguna escritura duplicada');
  assert.equal(de(docs, 'config').filter((k) => /lectura-/.test(k)).length, 66, 'la cola de lectura sigue igual');
  assert.equal(docs['escrituras/el1'].nombre, 'Escritura ficticia 1', 'toma el nombre exacto del archivo de la cola: al volver a añadirlo se une a esta ficha');
  assert.equal(docs['riesgos/r1'].soc, OP);
  assert.equal(docs['actas/a1'].soc, 'sA', 'lo que cita a la cabecera apunta a la de la cuenta');
  assert.equal(de(docs, 'sociedades').length, 3, 'la cabecera no se duplica');
  // Ahora sí se elige la versión importada de la cabecera y de una escritura: se sustituyen sus campos y se conservan las páginas
  const s2 = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular', usar: ['sociedades/' + CAB, 'escrituras/ea1'] });
  assert.equal(s2.body.resumen.sustituir, 2);
  const a2 = await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s2.body.huella, usar: ['sociedades/' + CAB, 'escrituras/ea1'] });
  assert.equal(a2.status, 200); assert.equal(a2.body.sustituidos, 2); assert.equal(a2.body.nuevos, 0);
  const d2 = (await c.api('/mapa/grupo1')).body.docs;
  assert.equal(d2['sociedades/sA'].nombre, 'Cartera Alcor (ficticia), S.L.');
  assert.deepEqual(d2['escrituras/esc1'].paginas, { total: 2, ok: [1, 2] });
  assert.equal(d2['escrituras/esc1'].drive, 'drive-ficticio-a1');
  // Deshacer la última: vuelven la cabecera y la escritura a la versión de la cuenta
  const u = await deshacer(id, 'grupo1');
  assert.equal(u.status, 200); assert.equal(u.body.devueltos, 2);
  const d3 = (await c.api('/mapa/grupo1')).body.docs;
  assert.deepEqual(d3['sociedades/sA'], previo['sociedades/sA']); assert.deepEqual(d3['escrituras/esc1'], previo['escrituras/esc1']);
  // Y la primera: se quita lo creado y queda exactamente lo que había (más las notas del historial)
  const u2 = await deshacer(id, 'grupo1');
  assert.equal(u2.status, 200);
  const d4 = (await c.api('/mapa/grupo1')).body.docs;
  assert.deepEqual(Object.keys(d4).filter((k) => !k.startsWith('historial/')).sort(), Object.keys(previo).sort());
  assert.equal((await deshacer(id, 'grupo1')).status, 404);
  const act = (await adm.api('/admin/actividad?accion=mapa.importar&cuenta=' + id)).body.actividad.map((x) => x.accion);
  assert.deepEqual(act, ['mapa.importar.deshacer', 'mapa.importar.deshacer', 'mapa.importar', 'mapa.importar']);
});

test('si la empresa cambia entre simular y aplicar, hay que volver a simular; deshacer respeta lo cambiado después', async () => {
  const { c, id } = await cuenta('imp-huella@example.com');
  const s = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal((await c.api('/mapa/grupo1/d/riesgos/propio', 'PUT', { v: { id: 'propio', titulo: 'Riesgo del cliente (ficticio)' } })).status, 200);
  assert.equal((await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s.body.huella })).status, 409);
  assert.equal((await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar' })).status, 409, 'sin huella tampoco');
  const s2 = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal((await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s2.body.huella })).status, 200);
  // El cliente cambia un riesgo importado; al deshacer, ese se queda y se dice
  assert.equal((await c.api('/mapa/grupo1/d/riesgos/r1', 'PUT', { v: { id: 'r1', titulo: 'Cambiado por el cliente (ficticio)' } })).status, 200);
  const u = await deshacer(id, 'grupo1');
  assert.equal(u.status, 200);
  assert.deepEqual(u.body.cambiadosDespues, ['riesgos/r1']);
  const docs = (await c.api('/mapa/grupo1')).body.docs;
  assert.equal(docs['riesgos/r1'].titulo, 'Cambiado por el cliente (ficticio)');
  assert.ok(docs['riesgos/propio']);
  assert.equal(de(docs, 'sociedades').length, 0);
});

test('aislamiento: otras cuentas (la copia del consultor, con los mismos identificadores) y otras empresas no se tocan', async () => {
  const cli = await cuenta('imp-cliente@example.com', 'grupos', ['grupo1', 'grupo2']);
  const con = await cuenta('imp-consultor@example.com', 'consultora', ['grupo1']);
  // El consultor tiene su propia copia del mapa del cliente, con los mismos identificadores
  const copia = { ['sociedades/' + CAB]: { id: CAB, nombre: 'Copia del consultor (ficticia)', cif: 'B00000001' }, 'riesgos/r1': { id: 'r1', titulo: 'Riesgo del consultor (ficticio)' } };
  assert.equal((await con.c.api('/mapa/grupo1/lote', 'POST', { docs: copia })).status, 200);
  assert.equal((await cli.c.api('/mapa/grupo2/d/riesgos/r9', 'PUT', { v: { id: 'r9', titulo: 'Otra empresa (ficticia)' } })).status, 200);
  const antesCon = await mapa(con.c, 'grupo1'), antesCon0 = await mapa(con.c, 'principal'), antesCli2 = await mapa(cli.c, 'grupo2'), antesCli0 = await mapa(cli.c, 'principal');
  const s = await imp(cli.id, 'grupo1', { lote: LOTE, modo: 'simular' });
  assert.equal(s.body.resumen.conflicto, 0, 'la simulación solo mira la empresa de destino de esa cuenta');
  assert.equal((await imp(cli.id, 'grupo1', { lote: LOTE, modo: 'aplicar', huella: s.body.huella })).status, 200);
  assert.deepEqual((await mapa(con.c, 'grupo1')).docs, antesCon.docs, 'la copia del consultor no cambia');
  assert.deepEqual((await mapa(con.c, 'principal')).docs, antesCon0.docs);
  assert.deepEqual((await mapa(cli.c, 'grupo2')).docs, antesCli2.docs, 'otra empresa de la misma cuenta no cambia');
  assert.deepEqual((await mapa(cli.c, 'principal')).docs, antesCli0.docs);
  assert.equal(de((await mapa(cli.c, 'grupo1')).docs, 'sociedades').length, 3);
  // Deshacer en la otra cuenta no encuentra nada (la copia para deshacer es de cada cuenta y empresa)
  assert.equal((await deshacer(con.id, 'grupo1')).status, 404);
  assert.equal((await deshacer(cli.id, 'grupo2')).status, 404);
});

test('límites del mapa: lo que no cabe no se escribe (ni una parte)', async () => {
  const { c, id } = await cuenta('imp-limites@example.com');
  // Demasiados documentos para la empresa (300)
  const muchos = { docs: Object.assign({}, LOTE.docs) };
  for (let k = 0; k < 300; k++) muchos.docs['historial/relleno-' + k] = { fecha: '2025-01-01', texto: 'Relleno ficticio ' + k };
  const s = await imp(id, 'grupo1', { lote: muchos, modo: 'simular' });
  assert.equal(s.status, 413);
  // Un documento mayor que el máximo por documento (64 KB): 413 y nada escrito
  const grande = { docs: Object.assign({}, LOTE.docs, { 'riesgos/enorme': { id: 'enorme', titulo: 'x'.repeat(70 * 1024) } }) };
  const s2 = await imp(id, 'grupo1', { lote: grande, modo: 'simular' });
  assert.equal(s2.status, 200);
  assert.equal((await imp(id, 'grupo1', { lote: grande, modo: 'aplicar', huella: s2.body.huella })).status, 413);
  // Más que el máximo de la empresa (0,5 MB): la simulación lo dice y aplicar no escribe nada
  const pesado = { docs: Object.assign({}, LOTE.docs) };
  for (let k = 0; k < 10; k++) pesado.docs['oficina/relleno.' + k] = { coleccion: 'relleno', id: String(k), datos: { t: 'y'.repeat(60 * 1024) } };
  const s3 = await imp(id, 'grupo1', { lote: pesado, modo: 'simular' });
  assert.equal(s3.status, 200); assert.equal(s3.body.limites.cabe, false);
  assert.equal((await imp(id, 'grupo1', { lote: pesado, modo: 'aplicar', huella: s3.body.huella })).status, 413);
  assert.equal(Object.keys((await mapa(c, 'grupo1')).docs).length, 0, 'todo o nada: no queda nada a medias');
  assert.equal((await deshacer(id, 'grupo1')).status, 404, 'ni copia para deshacer');
});

test('la cuenta de demostración no admite importaciones', async () => {
  const demo = (await adm.api('/admin/users')).body.users.find((u) => u.demo);
  assert.ok(demo, 'el servidor de pruebas tiene cuenta de demostración');
  assert.equal((await imp(demo.id, 'principal', { lote: LOTE, modo: 'simular' })).status, 409);
});

test('«como en la herramienta de oficina»: manda el lote en los conflictos, el mapa queda marcado y los avisos antiguos de socios, resueltos; se deshace', async () => {
  const { c, id } = await cuenta('imp-oficina@example.com'), aviso = { id: 'viejo', soc: 'sA', titulo: 'Cambio de socios por comprobar', estado: 'abierto', que: 'x' }, otro = { id: 'otro', soc: 'sA', titulo: 'Otro riesgo de la cuenta', estado: 'abierto', que: 'x' };
  const antes = { 'sociedades/sA': { id: 'sA', nombre: 'CARTERA ALCOR FICTICIA SL', cif: 'B00000001', socios: [], x: 1, y: 1 }, 'riesgos/viejo': aviso, 'riesgos/otro': otro, 'config/general': { cabecera: 'sA', cabecera_confirmada: true } };
  for (const [k, v] of Object.entries(antes)) assert.equal((await c.api('/mapa/grupo1/d/' + k, 'PUT', { v })).status, 200);
  const sobra = { 'sociedades/vieja': { id: 'vieja', nombre: 'ALCOR SERVICIOS SL', socios: [] }, 'riesgos/leido': { id: 'leido', soc: 'sA', titulo: 'De una lectura', estado: 'abierto', que: 'x', archivo: 'a1' } }; for (const [k, v] of Object.entries(sobra)) await c.api('/mapa/grupo1/d/' + k, 'PUT', { v });
  // Sin «como en la oficina», la comprobación dice qué no coincide; con ella, queda igual
  const s0 = (await imp(id, 'grupo1', { lote: LOTE, modo: 'simular' })).body.comprobacion; assert.equal(s0.igual, false); assert.ok(s0.diferencias.some((x) => /ALCOR SERVICIOS SL está en el mapa y no en la oficina/.test(x)), s0.diferencias.join(' | '));
  const s = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular', oficina: true }); assert.equal(s.body.resumen.sustituir, s.body.resumen.conflicto);
  const a = await imp(id, 'grupo1', { lote: LOTE, modo: 'aplicar', oficina: true, huella: s.body.huella }); assert.equal(a.status, 200);
  const d = (await c.api('/mapa/grupo1')).body.docs, L = LOTE.docs['sociedades/' + CAB];
  assert.equal(d['sociedades/sA'].nombre, L.nombre); assert.equal(d['riesgos/viejo'].estado, 'resuelto'); assert.deepEqual(d['riesgos/otro'], otro); assert.equal(d['sociedades/vieja'].apartado, true); assert.equal(d['riesgos/leido'].apartado, true); assert.equal(d['proyectos/pr1'].nombre, 'Proyecto ficticio'); assert.deepEqual(a.body.comprobacion.diferencias.filter((x) => !/riesgo/.test(x)), []); assert.deepEqual(a.body.comprobacion.cuenta.lineas[0], a.body.comprobacion.cuenta.lineas[1]); assert.ok(d['config/general'].mapa_oficina); assert.equal(d['config/general'].cabecera_confirmada, true);
  const s2 = await imp(id, 'grupo1', { lote: LOTE, modo: 'simular', oficina: true }); assert.equal(s2.body.resumen.escribir, 0, 'repetir no escribe nada');
  assert.equal((await deshacer(id, 'grupo1')).status, 200); const v = (await c.api('/mapa/grupo1')).body.docs; for (const [k, x] of Object.entries(Object.assign({}, antes, sobra))) assert.deepEqual(v[k], x, k);
});
