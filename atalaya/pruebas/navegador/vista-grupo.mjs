// Atalaya · prueba en el navegador del reparto por los mundos y de la vista de grupo (datos inventados, Grupo Alcor):
// administración simula y aplica → el cliente cambia entre Grupo y Sociedad sin perder la pestaña → ABC, margen y ventas en
// camino de una sociedad y del grupo → las cifras del grupo son las del consolidado → una fila cambiada vuelve a su sociedad →
// equipo y organigrama → lo que no se puede sumar pide sociedad → el mapa es el de la cabecera → 390 px, sin errores.
// Uso: node pruebas/navegador/vista-grupo.mjs   (REPARTO_CAPTURAS=<carpeta> deja las capturas)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar, espera } from '../util/navegador.mjs';
import { convertirReparto } from '../../server/importar-reparto.mjs';
import { exportacionReparto } from '../fixtures/reparto-ficticio.mjs';
const DEST = process.env.REPARTO_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const foto = async (p, n) => { if (DEST) await p.screenshot({ path: path.join(DEST, n + '.png'), fullPage: true }); };
const E = 'vista-grupo@example.com', LOTE = convertirReparto(exportacionReparto()), Y = new Date().getFullYear(), G = 'todo-el-grupo';
const S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Vista de grupo');
try {
  const adm = cliente(S.url), c = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'grupos', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
  await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Grupo Alcor', rol: 'holding', datosReales: true }] }); await c.api('/mapa/principal/d/sociedades/norte', 'PUT', { v: { id: 'norte', nombre: 'Alcor Norte (ficticia), S.L.', corto: 'Alcor Norte', socios: [] } });
  await c.api('/data/grupo', 'PUT', { elim: { ventas: 50000, margen: 5000, prestamos: 20000 }, objetivos: [] });
  const abrir = async (cl) => { const x = await nuevaPagina(nav, S.url); const [n, v] = cl.cookie.split('='); await x.ctx.addCookies([{ name: n, value: v, domain: new URL(S.url).hostname, path: '/' }]); return x; };
  // Una pestaña del cliente abierta desde antes del reparto: lo que guarde después no puede borrar lo repartido
  const vieja = await abrir(c); await vieja.pagina.goto('/estrategia.html#margen'); await vieja.pagina.waitForSelector('#prodTable [data-act="add"]'); await espera(4000);
  await T.paso('administración: ficha → Repartir datos → simular (cuadra) → aplicar', async () => {
    const f = path.join(S.datos, 'reparto.json'); fs.writeFileSync(f, JSON.stringify(LOTE)); const { ctx, pagina: a, errores } = await abrir(adm);
    await a.goto('/admin.html'); await a.waitForSelector('#utable table'); await a.locator('#utable tr', { hasText: E }).locator('[data-more]').click(); await a.click('#fRep'); await a.waitForSelector('#repEmp option[value="principal"]', { state: 'attached' });
    await a.setInputFiles('#repFich', f); await a.waitForFunction(() => !document.querySelector('#repSim').disabled); await a.click('#repSim'); await a.waitForSelector('#repApl');
    const t = await a.textContent('#repRes'); afirmar(/Todo cuadrará con el origen/.test(t) && /2 sociedades/.test(t), t.slice(0, 300)); await foto(a, 'admin-simular'); a.once('dialog', (d) => d.accept()); await a.click('#repApl'); await a.waitForSelector('#repDeshacer'); afirmar(/Todo cuadra/.test(await a.textContent('#repCuadre')), 'cuadre final'); afirmar(!errores.length, errores.join('\n')); await ctx.close();
  });
  await T.paso('una pestaña abierta desde antes guarda sin borrar lo repartido', async () => {
    const p0 = vieja.pagina; await p0.click('#prodTable [data-act="add"]'); await p0.fill('#prodTable tbody tr:last-child input[data-k="nombre"]', 'Apuntado en la pestaña vieja'); await p0.keyboard.press('Tab'); await espera(3000);
    const d = (await c.api('/data/estrategia')).body.data; afirmar(d.comercial.productos.some((x) => x.nombre === 'Nave Ficticia F') && d.comercial.productos.some((x) => /vieja/.test(x.nombre)) && d.personas.organigrama.nodos.length === LOTE.equipo.nodos.length, JSON.stringify([d.comercial.productos, (d.personas.organigrama || {}).nodos]).slice(0, 600)); await vieja.ctx.close();
    d.comercial.productos = d.comercial.productos.filter((x) => !/vieja/.test(x.nombre)); await c.api('/data/estrategia', 'PUT', d);
  });
  const { ctx, pagina: p, errores } = await abrir(c);
  const ir = async (u, sel) => { await p.goto(u); await p.waitForSelector(sel, { timeout: 20000 }); };
  const elegir = async (id) => { await Promise.all([p.waitForNavigation(), id === G ? p.click('.vg-btn') : (async () => { await p.click('.emp-btn'); await p.click(`[data-emp="${id}"]`); })()]); };
  await T.paso('una sociedad: ABC de sus proyectos del año, con estado y meses, y dice que son importes previstos', async () => {
    await ir('/estrategia.html#ventas', '.vg-btn'); await elegir('s-norte'); await p.waitForSelector('[data-anoprod]'); const t = await p.textContent('#stPanel');
    afirmar(t.includes('Casa Ficticia A') && t.includes('Local Ficticio C') && !t.includes('Casa Ficticia D') && !t.includes('Edificio Ficticio E'), 'los de su sociedad y su año'); afirmar(/Importes previstos; 1 de 3 con venta registrada/.test(t), t.slice(0, 500)); afirmar(!/Distribuciones Norte|Línea premium/.test(t), 'sin ejemplo'); afirmar((await p.textContent('.emp-btn')).includes('Alcor Norte'), 'la sociedad, arriba');
    await p.selectOption('[data-anoprod]', 'todos'); afirmar((await p.textContent('#stPanel')).includes('Casa Ficticia D'), 'todos los años'); await foto(p, 'abc-sociedad');
  });
  await T.paso('margen: el resultado cuenta solo lo que se queda la empresa y lo previsto no sale en verde', async () => {
    await p.goto('/estrategia.html#margen'); await p.reload(); await p.waitForSelector('#mcKpis .kpi, #mcKpis > *'); const k = (await p.textContent('#mcKpis')).replace(/\s+/g, ' ');
    afirmar(/Se queda la empresa ?110 k€/.test(k) && /Resultado operativo.*?[−-]90/.test(k) && !/verde/i.test(k), k); await p.goto('/estrategia.html#ventas'); await p.reload(); await p.waitForSelector('[data-anoprod]'); const t = await p.textContent('#stPanel'); afirmar(/Se queda la empresa/.test(t) && !/servicio prioritario|canal digital/.test(t), t.slice(0, 900));
  });
  await T.paso('del grupo: misma pestaña, todas las sociedades, sin las ventas al propio grupo', async () => {
    await elegir(G); await p.waitForSelector('.vg-franja'); await p.waitForSelector('[data-anoprod]'); afirmar(p.url().endsWith('#ventas'), 'misma pestaña: ' + p.url()); const t = await p.textContent('#stPanel');
    afirmar(t.includes('Casa Ficticia A') && t.includes('Edificio Ficticio E') && t.includes('Alcor Sur') && /No cuenta 1 venta al propio grupo/.test(t), t.slice(0, 600)); afirmar(!(await p.$$eval('#stPanel tbody td', (l) => l.map((x) => x.textContent))).includes('Local Ficticio C'), 'la interna no está'); afirmar(await p.getAttribute('.vg-btn', 'aria-pressed') === 'true', 'Grupo marcado'); afirmar(!(await p.$('.nt-chip')), 'sin nota de grupo'); await foto(p, 'abc-grupo');
  });
  await T.paso('ventas en camino: etapas propias, sin probabilidad inventada', async () => {
    await p.goto('/estrategia.html#comercial'); await p.reload(); await p.waitForSelector('.kanban'); const t = await p.textContent('#stPanel'); afirmar(t.includes('Con arras') && t.includes('En obras') && /3 sin probabilidad apuntada/.test(t) && !/NaN|undefined/.test(t), t.slice(0, 700)); await foto(p, 'camino-grupo');
  });
  await T.paso('una fila cambiada en el grupo se guarda en su sociedad y en ninguna otra; una nueva, en la cabecera', async () => {
    const antes = JSON.stringify((await c.api('/data/estrategia--s-sur')).body.data); await p.goto('/estrategia.html#margen'); await p.reload(); await p.waitForSelector('#prodTable tbody tr');
    const fila = async (n) => p.locator('#prodTable tbody tr').filter({ has: p.locator(`input[value="${n}"]`) }); await (await fila('Casa Ficticia B')).locator('input[data-k="capacidad"]').fill('4'); await p.keyboard.press('Tab'); await p.click('#prodTable [data-act="add"]'); await espera(2600);
    const n = (await c.api('/data/estrategia--s-norte')).body.data.comercial.productos; afirmar(n.find((x) => x.nombre === 'Casa Ficticia B').capacidad === 4 && n.length === 4, JSON.stringify(n)); afirmar(!/_soc|_emp|_k/.test(JSON.stringify(n)), 'sin marcas de la vista'); afirmar(JSON.stringify((await c.api('/data/estrategia--s-sur')).body.data) === antes, 'la otra sociedad, igual');
    afirmar((await c.api('/data/estrategia')).body.data.comercial.productos.length === 2, 'la nueva, en la cabecera'); await foto(p, 'margen-grupo');
  });
  await T.paso('las cifras del grupo son las del consolidado de Grupo empresarial', async () => {
    const v = await p.evaluate(async () => { const A = window.Atalaya, s = await A.platform.loadDataOf('simulador', 'todo-el-grupo'); return A.cifras.desdeSim(s, { id: 'g', datosReales: true }); });
    afirmar(v.deuda === 750000 - 20000, 'deuda ' + v.deuda); afirmar(v.ventas === 1000000 + 400000 + 100000 - 50000, 'ventas ' + v.ventas); await ir('/grupo.html#consolidado', '#gMain'); await p.waitForSelector('#gMain table', { state: 'attached' }); await espera(800); const t = (await p.textContent('#gMain')).replace(/\s+/g, ' ');
    const eur = (x) => p.evaluate((n) => window.Atalaya.fmt.eur(n), x); for (const k of ['ventas', 'ebitda', 'deudaNeta', 'caja']) { const e = await eur(v[k]); afirmar(t.includes(e.replace(/\s+/g, ' ')), `${k} ${e} no está en el consolidado: ${t.slice(0, 900)}`); }
    await ir('/app.html', '.vg-franja'); await espera(1500); await foto(p, 'simulador-grupo'); afirmar((await c.api(`/data/simulador--${G}`)).status !== 200 || (await c.api(`/data/simulador--${G}`)).body.data == null, 'no se guarda nada del grupo');
  });
  await T.paso('equipo: plantilla, puestos con su ficha y sin perfil inventado, y el mismo organigrama en los dos mundos', async () => {
    await ir('/personas.html#personas', '.pe-table'); await p.reload(); await p.waitForSelector('.pe-table'); afirmar((await p.$$('.pe-table tbody tr')).length === 5, 'cinco personas'); await foto(p, 'plantilla-grupo'); await p.click('#peTabs [data-t="puestos"]').catch(() => p.evaluate(() => window.Atalaya.personas.show('puestos')));
    await p.waitForSelector('.pe-li'); await p.locator('.pe-li', { hasText: 'Posventa' }).click(); afirmar(/Sin cubrir/.test(await p.textContent('#peCob')), 'sin cubrir'); await p.locator('.pe-li', { hasText: 'Dirección general' }).click(); afirmar(/Estrategia/.test(await p.textContent('#peFicha')), 'funciones'); await foto(p, 'puestos');
    await p.evaluate(() => window.Atalaya.personas.show('organigrama')); await foto(p, 'mandos'); await espera(1500); afirmar((await c.api('/data/personas')).body.data.puestos.every((q) => q.disc === null), 'mirar un puesto no le pone perfil');
    await ir('/estrategia.html#personas', '#ogSvg'); await p.reload(); await p.waitForSelector('#ogSvg .ognode'); const t = await p.textContent('#stPanel'); afirmar((await p.$$('#ogSvg .ognode')).length === LOTE.equipo.nodos.length && t.includes('Aurelia') && !/NaN/.test(t), 'organigrama'); await foto(p, 'organigrama-grupo');
  });
  const txt = async (s) => (await p.textContent(s)).replace(/\s+/g, ' '), est = async (m, s) => { await p.goto('/estrategia.html?m=' + m + Date.now() + '#' + m); await p.waitForSelector(s || '.vg-por .vg-tab, .vg-por [data-vgir]', { timeout: 20000 }); };
  await T.paso('sociedad a sociedad: cuadro de mando, tesorería, presupuesto, cobros, impuestos, valoración…, con la suma solo donde vale', async () => {
    const eur = (n) => p.evaluate((x) => window.Atalaya.cifras.eur(x), n);
    await est('tablero'); let t = await txt('#stPanel'); afirmar(t.includes('Alcor Norte') && t.includes(await eur(1500000)) && t.includes(await eur(1450000)) && /Operaciones entre sociedades/.test(t), 'cifras del grupo: ' + t.slice(0, 900)); await foto(p, 'g-tablero'); afirmar(!(await p.$('#stReport')), 'sin informe de una mezcla');
    await est('tesoreria'); t = await txt('.vg-por'); afirmar(/Caja de partida/.test(t) && t.includes('Falta el calendario de la deuda') && /aún no son caja/.test(t) && !(await p.$$eval('.vg-por .vg-tab tbody tr:not(.vg-suma) .dotc.ok', (l) => l.length)), 'sin verde si no se sabe cuándo se paga la deuda: ' + t.slice(0, 900)); await foto(p, 'g-tesoreria');
    await est('presupuesto'); afirmar(/Ninguna sociedad tiene todavía un presupuesto/.test(await txt('.vg-por')), 'no inventa presupuestos');
    await est('cobros'); afirmar(/facturas pendientes/.test(await txt('.vg-por')), 'cobros'); await est('impuestos'); t = await txt('.vg-por'); afirmar(/Lo que pagan entre todas/.test(t) && /no es la declaración de un grupo fiscal/.test(t), t.slice(0, 400)); const col = await p.$$eval('.vg-por .vg-tab tbody tr', (l) => l.map((r) => [...r.cells].slice(1, 6).map((c) => +c.textContent.replace(/[^0-9−-]/g, '').replace('−', '-')))); afirmar(col.every((r) => Math.abs(r[4] - r[0] - r[1] - r[2] - r[3]) < 5) && col[1][1] > 0, 'los impuestos salen, y el total es la suma de su fila: ' + JSON.stringify(col)); await foto(p, 'g-impuestos');
    await est('valoracion'); t = await txt('.vg-por'); afirmar(/No se suman/.test(t) && !(await p.$('.vg-por .vg-suma')), 'sin suma de valores'); { const f = await p.$$eval('.vg-por .vg-tab tbody tr', (l) => l.map((r) => r.textContent)), sur = f.find((x) => /Alcor Sur/.test(x)), no = f.find((x) => /Alcor Norte/.test(x)); afirmar(/120\.000 €.*240\.000 €.*Patrimonio, sin tasación/.test(sur) && /Beneficio, con/.test(no), 'con inmuebles sin vender, el valor es el patrimonio: ' + sur + no); } await est('dinero'); await est('logistica'); await est('lean'); for (const m of ['origen', 'mercado', 'evolucion', 'auditoria']) await est(m, '.vg-elige');
    const S0 = await p.evaluate(async () => { const S = window.Atalaya.strat, a = JSON.stringify([S.state, S.sim]); S.porSociedad.con({ e: { id: 'z' }, nombre: 'Z', sim: null, est: null }, () => { S.state.comercial = null; throw new Error('a propósito'); }); return a === JSON.stringify([S.state, S.sim]); }); afirmar(S0, 'el estado del grupo vuelve entero, aunque falle una sociedad'); for (let i = errores.length - 1; i >= 0; i--) if (/a propósito/.test(String(errores[i]))) errores.splice(i, 1);
  });
  await T.paso('tiempos: la duración de las operaciones, aparte de las horas de las personas', async () => { await est('tiempos', '#tmOps'); const t = await txt('.vg-por'); afirmar(/Duración de las operaciones/.test(t) && t.includes('Edificio Ficticio E') && !t.includes('Local Ficticio C') && /Nadie ha registrado horas/.test(t), t.slice(0, 900)); await foto(p, 'g-tiempos'); });
  await T.paso('plan de empresa: el de la cabecera, con objetivos, líneas y cifras dichas; un cambio se guarda en ella', async () => {
    await est('plan', '#plDec'); const t = await txt('#stPanel'); afirmar(t.includes('Caja prevista') && t.includes('Origen: Plan de trabajo con el equipo') && t.includes('De memoria') && !/undefined|NaN|null|: → /.test(t), t.slice(0, 1500)); await foto(p, 'g-plan');
    await p.fill('#plV', 'Una visión escrita en el grupo'); await p.keyboard.press('Tab'); await espera(2600); const d = (await c.api('/data/estrategia')).body.data.plan; afirmar(d.vision === 'Una visión escrita en el grupo' && d.acciones.length === 2 && !JSON.stringify(d).includes('_soc'), JSON.stringify(d).slice(0, 300));
  });
  await T.paso('mesa: las tareas de todas; hecha una, se cierra en el plan de su sociedad', async () => {
    const n = (await c.api('/data/agenda')).body.data; await c.api('/data/agenda--s-norte', 'PUT', { v: 1, tareas: [{ id: 'tn', t: 'Llamar al notario ficticio', estado: 'pendiente', tipo: 'importante', fecha: '' }] }); afirmar(n.tareas.length === 2 && n.repetitivas.length === 1, 'mesa cargada');
    await p.goto('/mesa.html#bandeja'); await p.waitForSelector('.ms-bandeja'); const t = await txt('#msPanel'); afirmar(t.includes('Una ficha por producto') && t.includes('Llamar al notario ficticio') && t.includes('Alcor Norte'), t.slice(0, 700)); await foto(p, 'g-mesa');
    for (const x of ['Llamar al notario ficticio', 'Una ficha por producto']) { await p.locator('.ms-bandeja tr', { hasText: x }).getByText('Hecha', { exact: true }).click(); await espera(1800); } await espera(1500);
    afirmar((await c.api('/data/agenda--s-norte')).body.data.tareas[0].estado === 'hecha', 'en su sociedad'); afirmar((await c.api('/data/agenda')).body.data.tareas.find((x) => /ficha/.test(x.t)).estado === 'hecha', 'en la cabecera'); afirmar((await c.api('/data/estrategia')).body.data.plan.acciones.find((x) => /ficha/.test(x.accion)).estado === 'Hecha', 'y su acción del plan');
    await p.evaluate(() => { location.hash = '#repetitivas'; }); await p.waitForSelector('[data-fija]'); afirmar(/Dirección, caja/.test(await txt('#msPanel')), 'reuniones fijas, con el día por fijar');
  });
  await T.paso('tablero general y libro del grupo, sociedad a sociedad; lo demás pide sociedad y sigue en su pestaña', async () => {
    await ir('/tablero.html', '.vg-prim article'); const t = await txt('main'); afirmar(t.includes('Alcor Sur') && /no tiene una nota media/.test(t) && !/undefined|NaN/.test(t), t.slice(0, 700)); await foto(p, 'g-tablero-general'); await ir('/libro.html', '.vg-tab'); afirmar(/Un libro por sociedad/.test(await txt('main')), 'libro');
    for (const u of ['rumbo', 'intervencion']) await ir('/' + u + '.html', '.vg-elige'); await est('impuestos'); await Promise.all([p.waitForNavigation(), p.click('[data-vgir="s-norte"]')]); await p.waitForSelector('#stPanel .st-head'); afirmar(p.url().endsWith('#impuestos') && !(await p.$('.vg-por')), 'en la sociedad');
  });
  await T.paso('si no se pueden leer las sociedades, lo dice y no se sale del grupo', async () => {
    await p.evaluate((x) => window.Atalaya.platform.ponerEmpresa(x), G); await p.route('**/api/data/empresas', (r) => r.abort()); await p.goto('/estrategia.html?corte=1#ventas'); await p.waitForSelector('.vg-elige'); afirmar(/No se han podido leer las sociedades/.test(await txt('.vg-elige')), 'lo dice'); await p.unroute('**/api/data/empresas'); await p.click('.vg-elige button'); await p.waitForSelector('[data-anoprod]'); afirmar(await p.evaluate(() => window.Atalaya.platform.empresaId()) === 'todo-el-grupo', 'sigue en el grupo'); for (let i = errores.length - 1; i >= 0; i--) if (/corte=1.*ERR_FAILED/s.test(String(errores[i]))) errores.splice(i, 1);
  });
  await T.paso('el mapa de una filial enlazada y el del grupo es el de la cabecera', async () => {
    for (const id of ['s-norte', G]) { await p.evaluate((x) => window.Atalaya.platform.ponerEmpresa(x), id); await p.goto('/mapa.html'); await p.waitForFunction(() => window.A360 && window.A360.empresa); afirmar(await p.evaluate(() => window.A360.empresa.id) === 'principal', id); }
  });
  await T.paso('a 390 px el cambio se ve y nada se sale; sin errores de consola', async () => {
    await p.setViewportSize({ width: 390, height: 844 }); for (const m of ['tablero', 'tesoreria', 'plan']) { await est(m, m === 'plan' ? '#plDec' : undefined); afirmar(await p.evaluate(() => document.documentElement.scrollWidth <= 391), 'se sale: ' + m); await foto(p, 'movil-' + m); } await ir('/estrategia.html#ventas', '[data-anoprod]'); afirmar(await p.isVisible('.vg-btn') && await p.isVisible('.emp-btn'), 'cambio visible'); const b = await p.locator('.emp-btn').boundingBox(); afirmar(b.x + b.width <= 390, 'cabe'); afirmar(await p.evaluate(() => document.documentElement.scrollWidth <= 391), 'sin desplazamiento lateral'); await foto(p, 'movil'); afirmar(!errores.length, errores.join('\n'));
  });
  await ctx.close();
} finally { await nav.close(); await S.parar(); }
T.fin();
