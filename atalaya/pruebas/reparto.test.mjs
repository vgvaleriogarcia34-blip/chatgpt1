// Atalaya · reparto por los mundos y vista de grupo: conversión, unión, vuelta a cada sociedad y servidor. Datos inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { convertirReparto, planificarReparto } from '../server/importar-reparto.mjs';
import { exportacionReparto } from './fixtures/reparto-ficticio.mjs';
import { arrancarServidor, cliente, CLAVE_ADMIN } from './util/servidor.mjs';
const ctx = { module: { exports: {} } }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../js/vista-grupo.js', import.meta.url), 'utf8'), ctx); const V = ctx.module.exports;
const Y = new Date().getFullYear(), LOTE = convertirReparto(exportacionReparto()), j = (x) => JSON.parse(JSON.stringify(x));

test('conversión: cada proyecto a su sociedad, previsto y registrado aparte, sin inventar lo que falta', () => {
  assert.equal(LOTE.matriz, 'cartera'); assert.deepEqual(Object.keys(LOTE.empresas).sort(), ['cartera', 'norte', 'sur']);
  const [a, b, c] = LOTE.empresas.norte.comercial.productos;
  assert.equal(a.base, 'previsto'); assert.equal(a.ventaReal, 280000); assert.equal(a.meses, 12); assert.ok(!('ventaReal' in b), 'un cero registrado es que falta'); assert.equal(c.intragrupo, true); assert.equal(a.propio, 40000); assert.ok(!('propio' in b), 'sin reparto con inversores no se supone');
  for (const p of LOTE.empresas.norte.comercial.productos) assert.ok(!('capacidad' in p) && !('elasticidad' in p));
  const o = LOTE.empresas.norte.comercial.oportunidades; assert.deepEqual(o.map((x) => x.etapa), ['En obras', 'Vendida al grupo']); assert.ok(o.every((x) => x.prob === '')); assert.equal(o[0].cierre, `${Y}-05-01`);
  assert.deepEqual(LOTE.sociedades.map((s) => [s.id, s.participacion]), [['cartera', 100], ['norte', 80], ['sur', 40], ['dormida', null]]);
  assert.ok(LOTE.revisar.some((x) => /ajena/.test(x))); assert.ok(LOTE.revisar.some((x) => /negativo/.test(x)));
  const s = LOTE.empresas.norte.simulador; assert.equal(s.empresa.ventas, 1000000); assert.equal(s.empresa.margen, 40); assert.equal(s.empresa.personal, 100000); assert.equal(s.historico.anios.length, 2);
});
test('equipo: una fuente para las personas y el organigrama; fuera notas, citas, relevos y nombres en las frases', () => {
  const E = LOTE.equipo, t = JSON.stringify(LOTE); assert.deepEqual(E.personas.map((p) => p.nombre), ['Aurelia', 'Bruno', 'Carla', 'Darío', 'Elsa']);
  for (const x of ['Nota reservada', 'relevo de', 'salida prevista', 'Inversora Ficticia', 'Gestoría 1', 'Hoy, además']) assert.ok(!t.includes(x), x);
  const d = E.puestos.find((q) => q.id === 'q-dir'); assert.deepEqual(d.funciones, ['Estrategia']); assert.deepEqual(d.tareas, ['Aprobar el presupuesto']); assert.deepEqual(d.objetivos, ['Propuesta: Antes de marzo, plan escrito']); assert.equal(d.disc, null); assert.equal(d.kpis[0].meta, '≥ 80 % (propuesta)');
  const c = E.personas.find((p) => p.nombre === 'Carla'); assert.equal(c.puestoId, 'q-ven'); assert.deepEqual(c.otrosPuestos, ['q-mkt']); assert.equal(c.responsable, 'p-bruno');
  assert.equal(E.puestos.find((q) => q.id === 'q-pos').cobertura, 'sin_cubrir'); assert.ok(E.nodos.every((n) => !n.jefe || E.nodos.some((m) => m.id === n.jefe))); assert.ok(E.areas.every((a) => !('coste' in a)));
});

test('dirección: objetivos, acciones, líneas, cifras dichas y reuniones a la cabecera, con su origen y sin citas ni opiniones', () => {
  const D = LOTE.direccion, P = D.plan, t = JSON.stringify(D); for (const x of ['«', 'esos cien mil', 'Casi nunca', 'Bloqueo reservado', '99 %', 'p.3', 'por Aurelia', 'Lo pidió', 'Cree que']) assert.ok(!t.includes(x), x);
  assert.equal(P.mision, 'Dar casa ficticia a quien la busca.'); assert.equal(P.vision, ''); assert.ok(LOTE.revisar.some((x) => /^Visión/.test(x)));
  assert.deepEqual(P.objetivos.map((o) => [o.nombre, o.origen.split(' ')[0]]), [['Caja prevista', 'Plan'], ['Ganar 100.000 € al año', 'Meta'], ['Vender lo acumulado', 'Reunión'], ['Poner 30 viviendas en el mercado', 'Presentaciones']]); assert.ok(P.objetivos.every((o) => o.actual === '' && o.meta === ''), 'sin medición inventada'); assert.equal(P.objetivos[0].responsable, 'Dirección general');
  assert.deepEqual(P.acciones.map((a) => [a.accion, a.responsable, a.fin, a.detalle]), [['Una ficha por producto', 'Carla', '', 'Retirar las versiones antiguas.'], ['Contratos entre sociedades', 'Asesoría', '', '']]);
  assert.deepEqual(P.lineas.map((l) => [l.nombre, l.responsable, l.funciones.length]), [['Club Ficticio (compra y venta)', 'Carla', 1], ['Finanzas', 'Aurelia', 1]]); assert.deepEqual([P.declaradas[0].valor, P.declaradas[0].memoria], ['≈ 50.000 €', true]);
  assert.deepEqual(D.agenda.repetitivas.map((r) => [r.t, r.freq, r.sinDia]), [['Reunión: Dirección, caja', 'semanal', true]]); assert.equal(D.agenda.tareas[0].oid, 'estrategia:plan:acc-a01'); assert.equal(D.agenda.tareas[0].fecha, '');
});
test('dirección: añadida sobre una cuenta que ya tenía el primer reparto, solo entra lo nuevo; lo trabajado y lo quitado se respeta', () => {
  const lote1 = j(LOTE); delete lote1.direccion; const mem = {}, est = { registro: [{ id: 'principal', nombre: 'X' }], dato: (k) => mem[k] || null }, pon = (p) => { Object.assign(mem, j(p.escribir)); if (p.registro) est.registro = p.registro; };
  pon(planificarReparto(est, lote1, { cabecera: 'principal' })); let p = planificarReparto(est, LOTE, { cabecera: 'principal' });
  assert.deepEqual([...new Set(p.filas.filter((f) => f.estado !== 'igual').map((f) => f.que))].sort(), ['acciones', 'declaradas', 'identidad', 'lineas', 'objetivos', 'reuniones', 'tareas']); assert.ok(p.filas.filter((f) => f.estado !== 'igual').every((f) => f.estado === 'nuevo')); assert.deepEqual(Object.keys(p.escribir).sort(), ['agenda', 'estrategia']); pon(p);
  p = planificarReparto(est, LOTE, { cabecera: 'principal' }); assert.deepEqual(Object.keys(p.escribir), []);
  mem.estrategia.plan.acciones[0].estado = 'Hecha'; mem.estrategia.plan.mision = 'La nuestra'; mem.agenda.descartadas = [mem.agenda.tareas[1].oid]; mem.agenda.tareas.splice(1, 1); mem.agenda.repetitivas[0].dias = [3]; delete mem.agenda.repetitivas[0].sinDia;
  p = planificarReparto(est, LOTE, { cabecera: 'principal' }); assert.deepEqual(Object.keys(p.escribir), []); assert.deepEqual(p.filas.filter((f) => f.estado === 'conflicto').map((f) => f.nombre), ['Misión']);
});
test('plan y mesa del grupo: identidad de la cabecera, filas de todas y cada cambio a su sociedad', () => {
  const a = { plan: { mision: 'M', objetivos: [{ id: 'o1', nombre: 'A' }], acciones: [{ id: 'x1', accion: 'Hacer A' }], areas: [{ macro: 'o1', area: 'V' }], valores: [{ valor: 'V' }] } }, b = { plan: { mision: 'Otra', objetivos: [{ id: 'o1', nombre: 'B' }], acciones: [{ id: 'x2', accion: 'Hacer B' }], areas: [{ macro: 'o1', area: 'W' }], valores: [{ valor: 'No' }] } };
  const P = [{ id: 'b', nombre: 'B', v: b }, { id: 'a', nombre: 'A', v: a }], r = V.fundir('estrategia', P, { cabecera: 'a' }), D = r.datos.plan; assert.equal(D.mision, 'M'); assert.deepEqual(j(D.valores.map((x) => x.valor)), ['V']); assert.equal(D.objetivos.length, 2); assert.equal(D.areas[1].macro, D.objetivos[1].id, 'cada área sigue a su objetivo'); assert.notEqual(D.objetivos[0].id, D.objetivos[1].id);
  assert.deepEqual(j(V.repartir('estrategia', r.base, r.datos, 'a')), { ops: {}, resto: false }, 'abrir no guarda');
  D.mision = 'M2'; D.acciones.find((x) => x.accion === 'Hacer B').estado = 'Hecha'; const { ops, resto } = V.repartir('estrategia', r.base, r.datos, 'a'); assert.equal(resto, false); assert.deepEqual(Object.keys(ops).sort(), ['a', 'b']); assert.equal(V.aplicar(a, ops.a).valor.plan.mision, 'M2'); const nb = V.aplicar(b, ops.b).valor.plan; assert.equal(nb.mision, 'Otra'); assert.equal(nb.acciones[0].estado, 'Hecha');
  assert.equal(V.aplicar({ plan: { mision: 'Cambiada por otra persona' } }, ops.a).fallidas.length, 1, 'no pisa lo que otra persona ha cambiado');
  const g = V.fundir('agenda', [{ id: 'a', nombre: 'A', v: { tareas: [{ id: 't1', t: 'Una' }], descartadas: ['z'], logros: { hoy: 'x' } } }, { id: 'b', nombre: 'B', v: { tareas: [{ id: 't2', oid: 'estrategia:plan:x2', t: 'Dos' }] } }], { cabecera: 'a' }), T = g.datos; assert.equal(T.tareas.length, 2); assert.deepEqual(j(V.repartir('agenda', g.base, T, 'a')), { ops: {}, resto: false });
  T.tareas.splice(1, 1); T.tareas.push({ id: 't3', t: 'De B', oid: 'q' }); const q = V.repartir('agenda', g.base, T, 'a', (f) => (f.oid === 'q' ? 'b' : null)).ops; assert.deepEqual(Object.keys(q), ['b']); const vb = V.aplicar({ tareas: [{ id: 't2', oid: 'estrategia:plan:x2', t: 'Dos' }] }, q.b).valor; assert.deepEqual(j(vb), { tareas: [{ id: 't3', t: 'De B', oid: 'q' }], descartadas: ['estrategia:plan:x2'] });
});

const partes = () => [{ id: 'a', nombre: 'Uno', v: { comercial: { productos: [{ ref: 'x', nombre: 'P', unidades: 1, precio: 100, cv: 50, ano: Y }, { ref: 'y', nombre: 'Interna', unidades: 1, precio: 30, cv: 10, intragrupo: true }], clientes: [{ nombre: 'C', ventas: 10 }], objetivoAnual: 5 } } }, { id: 'b', nombre: 'Dos', v: { comercial: { productos: [{ nombre: 'Q', unidades: 2, precio: 10, cv: 1 }], objetivoAnual: 7 } } }, { id: 'c', nombre: 'Tres', v: { comercial: { ejemplo: true, productos: [{ nombre: 'De ejemplo', unidades: 9, precio: 9 }] } } }];
test('unión: filas con su sociedad, sin las internas ni las de ejemplo; abrir sin tocar nada no guarda nada', () => {
  const r = V.fundir('estrategia', partes()), C = r.datos.comercial; assert.deepEqual(j(C.productos.map((p) => [p.nombre, p._soc])), [['P', 'Uno'], ['Q', 'Dos']]); assert.equal(C.objetivoAnual, 12); assert.deepEqual(j(C.internas), [{ nombre: 'Interna', importe: 30, ano: null, soc: 'Uno' }]);
  C.productos.forEach((p) => { p.mc = 1; p.ventas = 2; }); C.clientes[0].mc = 3; C.vistaABC = 'productos'; C.anoProd = Y; // lo que añade la pantalla
  assert.deepEqual(j(V.repartir('estrategia', r.base, r.datos, 'a')), { ops: {}, resto: false });
  C.palancas.precio = 5; assert.equal(V.repartir('estrategia', r.base, r.datos, 'a').resto, true);
});
test('vuelta: lo cambiado a su sociedad, lo nuevo a la cabecera, lo borrado de la suya, y lo que otro cambió no se pisa', () => {
  const P = partes(), r = V.fundir('estrategia', P), C = r.datos.comercial;
  C.productos[1].precio = 11; C.productos.push({ nombre: 'Nueva', unidades: 1, precio: 1 }); C.clientes.splice(0, 1);
  const { ops } = V.repartir('estrategia', r.base, r.datos, 'a'); assert.deepEqual(Object.keys(ops).sort(), ['a', 'b']);
  const a = V.aplicar(P[0].v, ops.a), b = V.aplicar(P[1].v, ops.b); assert.equal(a.fallidas.length + b.fallidas.length, 0);
  assert.equal(b.valor.comercial.productos[0].precio, 11); assert.ok(!JSON.stringify([a.valor, b.valor]).includes('_soc')); assert.deepEqual(j(a.valor.comercial.productos.map((p) => p.nombre)), ['P', 'Interna', 'Nueva']); assert.equal(a.valor.comercial.clientes.length, 0);
  const otra = j(P[1].v); otra.comercial.productos[0].precio = 99; const x = V.aplicar(otra, ops.b); assert.equal(x.fallidas.length, 1); assert.equal(x.valor.comercial.productos[0].precio, 99);
});
test('personas: el mismo identificador en dos sociedades no se mezcla y vuelve limpio', () => {
  const v = (n) => ({ personas: [{ id: 'p1', nombre: n, puestoId: 'q1', responsable: '' }], puestos: [{ id: 'q1', nombre: 'Jefatura' }], equipos: [{ id: 't1', nombre: 'E', miembros: ['p1'] }] });
  const r = V.fundir('personas', [{ id: 'a', nombre: 'A', v: v('Ana') }, { id: 'b', nombre: 'B', v: v('Luis') }]), D = r.datos; assert.equal(D.personas[1].id, 'p1~b'); assert.equal(D.personas[1].puestoId, D.puestos[1].id); assert.deepEqual(j(D.equipos[1].miembros), ['p1~b']);
  D.personas[1].area = 'Taller'; const { ops } = V.repartir('personas', r.base, D, 'a'); assert.deepEqual(Object.keys(ops), ['b']); const x = V.aplicar(v('Luis'), ops.b).valor; assert.equal(x.personas[0].area, 'Taller'); assert.equal(x.personas[0].puestoId, 'q1');
});

test('servidor: solo administración, plan Grupos, simular sin escribir, aplicar, cuadre, conflicto conservado, repetir y deshacer', async () => {
  const S = await arrancarServidor();
  try {
    const adm = cliente(S.url), c = cliente(S.url), nadie = cliente(S.url), E = 'reparto-ficticio@example.com'; await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional');
    const id = (await adm.api('/admin/users')).body.users.find((u) => u.email === E).id, R = `/admin/users/${id}/empresas/principal/importar-reparto`, sim = async (x) => adm.api(R, 'POST', Object.assign({ lote: LOTE, modo: 'simular' }, x));
    assert.equal((await nadie.api(R, 'POST', { lote: LOTE, modo: 'simular' })).status, 401); assert.equal((await c.api(R, 'POST', { lote: LOTE, modo: 'simular' })).status, 403);
    let s = (await sim()).body; assert.equal(s.limites.planOk, false); assert.match(s.limites.motivo, /Grupos/); assert.equal((await adm.api(R, 'POST', { lote: LOTE, modo: 'aplicar', huella: s.huella })).status, 403);
    await adm.api('/admin/conceder', 'POST', { email: E, plan: 'grupos', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
    await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Grupo Alcor' }, { id: 'eN', nombre: 'Alcor Norte (ficticia) SL', rol: 'filial' }] });
    await c.api('/data/estrategia--eN', 'PUT', { comercial: { ejemplo: false, clientes: [{ nombre: 'Cliente propio', ventas: 5 }], productos: [{ nombre: 'Casa Ficticia A', unidades: 1, precio: 1, cv: 0 }], oportunidades: [] } });
    const viejo = (await c.api('/data/estrategia--eN')).body;
    s = (await sim()).body; assert.equal(s.limites.planOk, true); assert.deepEqual(s.altas.map((a) => a.id), ['s-sur']); assert.deepEqual(s.sinDatos.map((a) => a.id), ['dormida']); const conf = s.filas.filter((f) => f.estado === 'conflicto'); assert.equal(conf.length, 1); assert.equal(s.cuadre.igual, false);
    assert.equal((await c.api('/data/empresas')).body.data.lista.length, 2, 'simular no escribe'); assert.equal((await adm.api(R, 'POST', { lote: LOTE, modo: 'aplicar', huella: 'otra' })).status, 409);
    s = (await sim({ usar: [conf[0].id] })).body; assert.equal(s.cuadre.igual, true);
    const a = (await adm.api(R, 'POST', { lote: LOTE, modo: 'aplicar', huella: s.huella, usar: [conf[0].id] })).body; assert.ok(a.cuadre, JSON.stringify(a)); assert.equal(a.cuadre.igual, true); assert.deepEqual(a.cuadre.internas, { n: 1, venta: 120000, coste: 100000 }); assert.equal(a.cuadre.total.n, 6); assert.equal(a.cuadre.grupo.venta, a.cuadre.total.venta - 120000);
    const L = (await c.api('/data/empresas')).body.data.lista; assert.deepEqual(L.map((e) => [e.id, e.rol, e.mapaSoc, e.datosReales]), [['principal', 'holding', 'cartera', true], ['eN', 'filial', 'norte', true], ['s-sur', 'filial', 'sur', true]]); assert.equal(L[2].participacion, 40); assert.equal(L[0].nombre, 'Grupo Alcor');
    const n = (await c.api('/data/estrategia--eN')).body.data.comercial; assert.equal(n.clientes[0].nombre, 'Cliente propio'); assert.equal(n.productos.length, 4); assert.equal(n.productos[0].precio, 300000);
    assert.equal((await c.api('/data/personas')).body.data.personas.length, 5); assert.equal((await c.api('/data/estrategia')).body.data.personas.organigrama.nodos.length, LOTE.equipo.nodos.length); assert.equal((await c.api('/data/importacion-reparto')).status, 400);
    s = (await sim()).body; assert.equal(s.escribir, 0, JSON.stringify(s.filas.filter((f) => f.estado !== 'igual'))); assert.equal(s.resumen.nuevo + s.resumen.conflicto, 0);
    await c.api('/data/simulador--s-sur', 'PUT', { empresa: { ventas: 1 }, ejemplo: false });
    const d = (await adm.api(`/admin/users/${id}/deshacer-reparto`, 'POST', {})).body; assert.deepEqual(d.cambiadosDespues, ['simulador--s-sur']); assert.equal(d.quitadas, 0, 'la sociedad tocada se queda');
    assert.deepEqual((await c.api('/data/estrategia--eN')).body, viejo); assert.equal((await c.api('/data/personas')).body.data, null); assert.equal((await c.api('/data/empresas')).body.data.lista[0].mapaSoc, undefined);
  } finally { await S.parar(); }
});
test('plan: nunca escribe en una empresa cliente ni toma una cliente como cabecera', () => {
  const reg = [{ id: 'principal', nombre: 'X' }, { id: 'c1', nombre: 'Alcor Sur (ficticia), S.L.', rol: 'cliente' }], est = { registro: reg, dato: () => null };
  const p = planificarReparto(est, LOTE, { cabecera: 'principal' }); assert.ok(!Object.keys(p.escribir).some((k) => k.endsWith('--c1'))); assert.throws(() => planificarReparto(est, LOTE, { cabecera: 'c1' }));
});

test('con más de un año de inmuebles sin vender no se alarga el crecimiento, y un reparto anterior sin tocar se corrige solo', () => {
  const X = exportacionReparto(); Object.values(X.cuentas).filter((c) => c.soc === 'norte').forEach((c) => { c.existencias = 1500000; });
  assert.equal(LOTE.empresas.norte.simulador.empresa.crecimiento, 25); const L2 = convertirReparto(X); assert.equal(L2.empresas.norte.simulador.empresa.crecimiento, 0);
  const viejo = (mas) => { const s = j(L2.empresas.norte.simulador); s.empresa.crecimiento = 25; s.dados = { ...s.dados, 'empresa.crecimiento': 'cuentas' }; return { ...s, ...mas }; };
  const plan = (sim) => { const mem = {}, est = { registro: [{ id: 'principal', nombre: 'X' }], dato: (k) => mem[k] || null }, p0 = planificarReparto(est, L2, { cabecera: 'principal' }), k = Object.keys(p0.escribir).find((x) => /^simulador--.*norte/.test(x)); Object.assign(mem, j(p0.escribir), { [k]: sim }); est.registro = p0.registro; return [planificarReparto(est, L2, { cabecera: 'principal' }), k]; };
  let [p, k] = plan(viejo()); assert.equal(p.escribir[k].empresa.crecimiento, 0); assert.ok(p.filas.some((f) => f.que === 'simulador' && f.estado === 'completa'));
  [p, k] = plan(viejo({ dados: {} })); assert.ok(!p.escribir[k], 'si lo puso una persona, se respeta');
});
