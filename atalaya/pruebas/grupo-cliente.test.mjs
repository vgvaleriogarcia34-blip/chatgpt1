// Atalaya · un cliente de Consultora que es un grupo de sociedades (datos inventados): cuenta como un cliente, comparte cuota
// de IA, sus datos de grupo van aparte y el reparto solo toca a ese cliente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { arrancarServidor, cliente, CLAVE_ADMIN } from './util/servidor.mjs';
import { convertirReparto, planificarReparto } from '../server/importar-reparto.mjs';
import { exportacionReparto } from './fixtures/reparto-ficticio.mjs';
const X = createRequire(import.meta.url)('../js/sociedades-cliente.js');

test('las sociedades del mapa: parte de la cabecera por todos los caminos, y sin dato si falta un porcentaje', () => {
  const D = { a: { id: 'a', nombre: 'Matriz Ficticia, S.L.', socios: [{ nombre: 'Ana', pct: 100 }] }, b: { id: 'b', nombre: 'B', socios: [{ ref: 'a', pct: 60 }] }, c: { id: 'c', nombre: 'C', socios: [{ ref: 'a', pct: 10 }, { ref: 'b', pct: 50 }] }, d: { id: 'd', nombre: 'D', socios: [{ ref: 'a', pct: null }] }, e: { id: 'e', nombre: 'E', socios: [{ nombre: 'Luis', pct: 100 }] }, f: { id: 'f', nombre: 'Fuera', fuera_grupo: true } };
  assert.equal(X.proponerCabecera(D), 'a'); const p = Object.fromEntries(X.delMapa(D, 'a').map((s) => [s.id, s.participacion]));
  assert.deepEqual(p, { a: 100, b: 60, c: 40, d: null, e: 0 }); assert.ok(X.delMapa(D, '').every((s) => s.participacion === null)); assert.equal(X.proponerCabecera({ e: D.e }), '');
});

test('en Consultora el grupo es un cliente: ni límite, ni tramo, ni cuota de IA por sociedad', async () => {
  const S = await arrancarServidor({ IA_MENSUAL_EMPRESA: '2' });
  try {
    const adm = cliente(S.url), c = cliente(S.url), E = 'grupo-cliente@example.com'; await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'consultora', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
    const base = [{ id: 'principal', nombre: 'Consultores Ficticios' }, { id: 'g1', nombre: 'Familia Alcor', rol: 'cliente' }, { id: 'g2', nombre: 'Familia Beta', rol: 'cliente' }], soc = (g, n) => Array.from({ length: n }, (_, i) => ({ id: `${g}-s${i}`, nombre: `Sociedad ${i}`, rol: 'filial', grupo: g })), pon = (lista) => c.api('/data/empresas', 'PUT', { lista });
    assert.equal((await pon(base.concat(soc('g1', 20), soc('g2', 3)))).status, 200); const u = (await adm.api('/admin/users')).body, l = (Array.isArray(u) ? u : u.users).find((x) => x.email === E); assert.equal(l.empresas, 3, 'dos clientes y la suya');
    // Una sociedad que cuelga de la propia empresa, de otra sociedad o de nadie sí cuenta: no es un atajo para saltarse el límite
    for (const g of ['principal', 'g1-s0', 'nadie']) assert.equal((await pon(base.concat(soc('g1', 1), soc('g2', 1), Array.from({ length: 14 }, (_, i) => ({ id: 'z' + i, nombre: 'Z', grupo: g }))))).status, 403, g);
    assert.equal((await pon(base.concat(soc('g1', 61)))).status, 403, 'tope por grupo'); assert.equal((await pon(base.concat(soc('g1', 2)))).status, 200);
    // Datos del grupo: uno por cliente
    assert.equal((await c.api('/data/grupo--g1', 'PUT', { elim: { ventas: 5 } })).status, 200); assert.equal((await c.api('/data/grupo--g2')).body.data, null); assert.equal((await c.api('/data/grupo--otro', 'PUT', {})).status, 403);
    // La cuota de IA es del cliente entero: dos sociedades suyas gastan la misma
    const chat = (e) => c.api('/chat', 'POST', { messages: [{ role: 'user', content: 'Hola' }] }, { 'X-Atalaya-Empresa': e }); const r = [await chat('g1-s0'), await chat('g1-s1'), await chat('g1')].map((x) => x.status);
    const yo = (await c.api('/me')).body, us = (yo.user || yo).usoIAEmpresa || {}; assert.deepEqual(Object.keys(us).filter((k) => /^g1/.test(k)), ['g1'], JSON.stringify([r, us])); assert.equal(r[0], 200); assert.equal(r[1], 200); assert.notEqual(r[2], 200, 'agotada para todo el grupo'); assert.equal((await chat('g2')).status, 200);
  } finally { await S.parar(); }
});

test('el reparto en Consultora: solo dentro de su cliente, sin tocar a otro con el mismo nombre, y sin proyectos repetidos', () => {
  const L = convertirReparto(exportacionReparto()), otra = L.sociedades.find((s) => s.id !== L.matriz && L.empresas[s.id]), pr = L.empresas[otra.id].comercial.productos[0];
  const D = { 'estrategia--g1': { comercial: { ejemplo: false, productos: [{ nombre: pr.nombre, precio: 1, cv: 0, unidades: 1 }, { nombre: 'Solo de la cabecera', precio: 5 }] } } };
  const reg = [{ id: 'principal', nombre: 'Consultores Ficticios', rol: 'holding' }, { id: 'g1', nombre: 'Familia Alcor', rol: 'cliente' }, { id: 'g2', nombre: 'Otra familia', rol: 'cliente' }, { id: 'x', nombre: otra.nombre, rol: 'filial', grupo: 'g2' }], est = { registro: reg, dato: (k) => D[k] || null };
  assert.throws(() => planificarReparto(est, L, { cabecera: 'principal', cliente: true }), /propia empresa/); assert.throws(() => planificarReparto(est, L, { cabecera: 'x', cliente: true }), /Elija el cliente/); assert.throws(() => planificarReparto(est, L, { cabecera: 'g1' }), /no puede ser una empresa cliente/);
  const p = planificarReparto(est, L, { cabecera: 'g1', cliente: true }); assert.ok(p.altas.length && p.registro.filter((e) => p.altas.some((a) => a.id === e.id)).every((e) => e.grupo === 'g1')); assert.equal(p.registro.find((e) => e.id === 'x').mapaSoc, undefined); assert.equal(p.registro.find((e) => e.id === 'g1').rol, 'cliente');
  const cab = p.escribir['estrategia--g1'].comercial.productos.map((x) => x.nombre); assert.ok(!cab.includes(pr.nombre) || L.empresas[L.matriz]?.comercial?.productos.some((x) => x.nombre === pr.nombre)); assert.ok(cab.includes('Solo de la cabecera')); assert.equal(p.resumen.mueve, 1); assert.equal(p.cuadre.igual, true);
  assert.ok(Object.keys(p.escribir).every((k) => /--(g1|s-)/.test(k)), Object.keys(p.escribir).join());
});

test('servidor: repartir en un cliente de Consultora, cuadrar, no subir de tramo y deshacer', async () => {
  const S = await arrancarServidor();
  try {
    const adm = cliente(S.url), c = cliente(S.url), E = 'reparto-cliente@example.com', L = convertirReparto(exportacionReparto()); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'consultora', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
    const lista = [{ id: 'principal', nombre: 'Consultores Ficticios', rol: 'holding' }, { id: 'g1', nombre: 'Familia Alcor', rol: 'cliente' }].concat(Array.from({ length: 14 }, (_, i) => ({ id: 'c' + i, nombre: 'Cliente ' + i, rol: 'cliente' }))); assert.equal((await c.api('/data/empresas', 'PUT', { lista })).status, 200, 'con el plan lleno');
    const l = await adm.api('/admin/users'), u = (Array.isArray(l.body) ? l.body : l.body.users).find((x) => x.email === E), pide = (o) => adm.api(`/admin/users/${u.id}/empresas/g1/importar-reparto`, 'POST', Object.assign({ lote: L }, o));
    assert.equal((await adm.api(`/admin/users/${u.id}/empresas/principal/importar-reparto`, 'POST', { lote: L, modo: 'simular' })).status, 400); const s = await pide({ modo: 'simular' }); assert.equal(s.status, 200); assert.ok(s.body.limites.planOk && s.body.cuadre.igual, JSON.stringify(s.body.limites));
    assert.equal((await pide({ modo: 'aplicar', huella: s.body.huella })).status, 200); const r = (await c.api('/data/empresas')).body.data.lista; assert.ok(r.filter((e) => e.grupo === 'g1').length === s.body.altas.length && s.body.altas.length > 0); assert.equal((await c.api('/data/estrategia')).body.data, null, 'nada en la empresa del consultor');
    const d = await adm.api(`/admin/users/${u.id}/deshacer-reparto`, 'POST', {}); assert.equal(d.status, 200); assert.deepEqual((await c.api('/data/empresas')).body.data.lista, lista);
  } finally { await S.parar(); }
});

test('el reparto respeta la cabecera que se eligió: las cuentas de la matriz van a la matriz, y el equipo y el plan a la ficha del cliente', () => {
  const L = convertirReparto(exportacionReparto()), S = Object.fromEntries(L.sociedades.map((s) => [s.id, s])), otra = L.sociedades.find((s) => s.id !== L.matriz && L.empresas[s.id]).id;
  const caso = (cab) => { const reg = [{ id: 'principal', nombre: 'Consultores Ficticios' }, { id: 'g1', nombre: 'Familia Alcor', rol: 'cliente', mapaSoc: cab, sociedadNombre: cab ? S[cab].corto : '' }].concat(L.sociedades.filter((s) => s.id !== cab).map((s) => ({ id: 'x-' + s.id, nombre: s.nombre, rol: 'filial', grupo: 'g1', mapaSoc: s.id }))); return planificarReparto({ registro: reg, dato: () => null }, L, { cabecera: 'g1', cliente: true }); };
  for (const cab of [L.matriz, otra, '']) {
    const p = caso(cab), de = (s) => (s === cab ? 'g1' : 'x-' + s); assert.equal(p.altas.length, 0, 'cabecera «' + cab + '»: ninguna repetida'); assert.equal(p.cuadre.igual, true);
    for (const s of Object.keys(L.empresas)) assert.equal(p.enlaces[s], de(s), `cabecera «${cab}»: ${s}`);
    assert.ok(p.escribir['personas--g1'], 'el equipo, en la ficha del cliente'); if (cab !== L.matriz) assert.ok(!cab || p.registro === null || p.registro.find((e) => e.id === 'g1').mapaSoc === cab, 'la ficha no cambia de sociedad');
  }
});
