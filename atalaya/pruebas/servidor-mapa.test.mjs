// Atalaya · pruebas del servidor: Mapa societario (/api/mapa)
// Aislamiento entre cuentas y entre empresas, tamaño máximo, cuota de IA (también la de la demostración) y la llamada a la
// IA con la API de Anthropic simulada. Uso: node --test pruebas/servidor-mapa.test.mjs
// Las cuentas son del plan Mapa societario (una empresa y la misma cuota de IA que tenía Profesional): desde el cambio de
// oferta, Profesional ya no incluye el mapa.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

let S;
before(async () => { S = await arrancarServidor({ MAPA_MAX_DOC_KB: '8', MAPA_MAX_EMPRESA_MB: '0.05', MAPA_MAX_DOCS: '40', IA_DIARIA_PRUEBA: '6', IA_DIARIA_DEMO: '3' }); });
after(async () => { if (S) await S.parar(); });

const soc = (id, extra) => Object.assign({ id, nombre: 'Sociedad de prueba ' + id + ', S.L.', corto: 'Prueba ' + id, socios: [], documentada: true }, extra || {});

test('sin sesión no se lee ni se escribe nada', async () => {
  const c = cliente(S.url);
  assert.equal((await c.api('/mapa/principal')).status, 401);
  assert.equal((await c.api('/mapa/principal/d/sociedades/a', 'PUT', { v: soc('a') })).status, 401);
});

test('cada cuenta solo ve su mapa (aislamiento entre cuentas)', async () => {
  const a = cliente(S.url), b = cliente(S.url);
  assert.equal((await a.alta('cuenta-a@example.com', 'mapa')).status, 200);
  assert.equal((await b.alta('cuenta-b@example.com', 'mapa')).status, 200);
  assert.equal((await a.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: soc('s1') })).status, 200);
  const la = await a.api('/mapa/principal');
  assert.equal(la.status, 200);
  assert.ok(la.body.docs['sociedades/s1'], 'la cuenta A ve su sociedad');
  const lb = await b.api('/mapa/principal');
  assert.equal(lb.status, 200);
  assert.equal(Object.keys(lb.body.docs).filter((k) => k.startsWith('sociedades/')).length, 0, 'la cuenta B no ve nada de A');
  assert.equal((await b.api('/mapa/principal/d/sociedades/s1')).body.v, null);
  // Borrar «su» documento s1 no toca el de A
  await b.api('/mapa/principal/d/sociedades/s1', 'DELETE', {});
  assert.ok((await a.api('/mapa/principal')).body.docs['sociedades/s1']);
});

test('solo empresas del registro de la cuenta, nunca la empresa modelo, y rutas válidas', async () => {
  const c = cliente(S.url); await c.alta('cuenta-c@example.com', 'mapa');
  assert.equal((await c.api('/mapa/otraempresa/d/sociedades/x', 'PUT', { v: soc('x') })).status, 403);
  assert.equal((await c.api('/mapa/otraempresa')).status, 403);
  assert.equal((await c.api('/mapa/modelo')).status, 400);
  assert.equal((await c.api('/mapa/principal/d/inventada/x', 'PUT', { v: { a: 1 } })).status, 400, 'colección fuera de la lista');
  assert.equal((await c.api('/mapa/principal/d/sociedades/.oculto', 'PUT', { v: { a: 1 } })).status, 400);
  assert.notEqual((await c.api('/mapa/principal/d/sociedades/..', 'PUT', { v: { a: 1 } })).status, 200);
  // Una empresa dada de alta en el registro sí admite mapa propio, separado de la principal
  const reg = { lista: [{ id: 'principal', nombre: 'Empresa de prueba' }] };
  assert.equal((await c.api('/data/empresas', 'PUT', reg)).status, 200);
  const otra = cliente(S.url); await otra.alta('consultora-d@example.com', 'consultora');
  assert.equal((await otra.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Despacho' }, { id: 'cli1', nombre: 'Cliente uno' }] })).status, 200);
  assert.equal((await otra.api('/mapa/cli1/d/sociedades/s', 'PUT', { v: soc('s') })).status, 200);
  assert.equal(Object.keys((await otra.api('/mapa/principal')).body.docs).filter((k) => k.startsWith('sociedades/')).length, 0, 'la principal no ve el mapa del cliente');
  assert.equal((await otra.api('/mapa')).body.empresas.cli1, 1);
  assert.equal((await otra.api('/mapa/cli1', 'DELETE', {})).status, 200);
  assert.equal(Object.keys((await otra.api('/mapa/cli1')).body.docs).filter((k) => k.startsWith('sociedades/')).length, 0);
});

test('tamaño máximo por documento, por empresa y número de documentos', async () => {
  const c = cliente(S.url); await c.alta('cuenta-e@example.com', 'mapa');
  const grande = { id: 'g', texto: 'x'.repeat(9 * 1024) };
  const r = await c.api('/mapa/principal/d/markdown/g', 'PUT', { v: grande });
  assert.equal(r.status, 413); assert.match(r.body.error, /máximo/);
  // 0,05 MB por empresa: siete documentos de 7 KB pasan del límite
  let ultimo = null;
  for (let i = 0; i < 8; i++) { ultimo = await c.api('/mapa/principal/d/markdown/m' + i, 'PUT', { v: { md: 'y'.repeat(7 * 1024) } }); if (ultimo.status !== 200) break; }
  assert.equal(ultimo.status, 413, 'se para al llegar al máximo de la empresa');
  // El lote es todo o nada
  const lote = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['riesgos/r' + i, { id: 'r' + i }]));
  const c2 = cliente(S.url); await c2.alta('cuenta-f@example.com', 'mapa');
  assert.equal((await c2.api('/mapa/principal/lote', 'POST', { docs: lote })).status, 413);
  assert.equal(Object.keys((await c2.api('/mapa/principal')).body.docs).filter((k) => k.startsWith('riesgos/')).length, 0);
  assert.equal((await c2.api('/mapa/principal/lote', 'POST', { docs: { 'sociedades/a': soc('a'), 'personas/p': { id: 'p', nombre: 'Persona' } } })).status, 200);
});

test('IA del mapa: llamada simulada, imágenes, JSON y cuota', async () => {
  const c = cliente(S.url); await c.alta('cuenta-g@example.com', 'mapa');
  const q0 = await c.api('/mapa/principal/ia');
  assert.equal(q0.status, 200); assert.equal(q0.body.ia, true); assert.equal(q0.body.cuota.cuenta.limite, 6);
  // Lectura de una escritura con texto: JSON, peso 2 (lectura a fondo)
  const r = await c.api('/mapa/principal/ia', 'POST', { prompt: 'Lee estas páginas de una escritura notarial española y devuelve SOLO un JSON', json: true, tier: 'complex' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.datos.sociedad, 'Fictaria Prueba, S.L.');
  assert.equal(r.body.cuota.cuenta.usado, 2);
  // Una página escaneada como imagen: llega a Anthropic como bloque de imagen
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const r2 = await c.api('/mapa/principal/ia', 'POST', { prompt: 'Pregunta sobre la página', images: [{ media_type: 'image/png', data: png }] });
  assert.equal(r2.status, 200);
  const ult = S.ia.peticiones[S.ia.peticiones.length - 1];
  assert.equal(ult.messages[0].content[0].type, 'image');
  assert.match(ult.system, /Mapa societario de Atalaya/);
  assert.equal(r2.body.cuota.cuenta.usado, 4, 'pregunta (1) + una imagen (1)');
  // Imagen no válida
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'x', images: [{ media_type: 'application/pdf', data: 'AAAA' }] })).status, 400);
  // Hasta el límite diario de la prueba (6): una lectura más de peso 2 lo llena y la siguiente se rechaza
  assert.equal((await c.api('/mapa/principal/ia', 'POST', { prompt: 'Otra lectura', tier: 'complex' })).status, 200);
  const r4 = await c.api('/mapa/principal/ia', 'POST', { prompt: 'Una más' });
  assert.equal(r4.status, 429); assert.match(r4.body.error, /límite diario/);
});

test('cuenta de demostración: mapa de ejemplo en la semilla y su propio límite de IA', async () => {
  const d = cliente(S.url);
  const e = await d.entrar(CORREO_DEMO, CLAVE_DEMO);
  assert.equal(e.status, 200, JSON.stringify(e.body));
  const plan = e.body.user.plan;
  const emp = plan === 'consultora' ? 'dc1' : 'principal';
  const m = await d.api('/mapa/' + emp);
  assert.equal(m.status, 200);
  const socs = Object.keys(m.body.docs).filter((k) => k.startsWith('sociedades/'));
  assert.ok(socs.length >= 4, 'la demostración trae un grupo de ejemplo');
  assert.ok(Object.values(m.body.docs).every((x) => !x.cif), 'sin NIF en los datos de ejemplo');
  assert.ok(m.body.cuota.demo, 'la cuota enseña el tope de la demostración');
  let st = 200, n = 0;
  while (st === 200 && n < 6) { st = (await d.api('/mapa/' + emp + '/ia', 'POST', { prompt: 'Pregunta de prueba' })).status; n++; }
  assert.equal(st, 429, 'la demostración se corta en su límite diario');
  assert.ok(n <= 4);
});
