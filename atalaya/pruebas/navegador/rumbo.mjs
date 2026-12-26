// Atalaya · prueba en el navegador del Rumbo: etapa, previsión, metas que la cambian, prueba de ausencia, cuentas, cartera y
// tarjeta del puesto de mando, en cuenta de Consultora con una empresa con datos (ficticios), otra vacía y la empresa modelo.
// Uso: node pruebas/navegador/rumbo.mjs  (RUMBO_CAPTURAS=<carpeta> deja además capturas a 1440 y 390 px)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const DEST = process.env.RUMBO_CAPTURAS ? path.resolve(process.env.RUMBO_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Rumbo');
const igual = (a, b, m) => afirmar(a === b, `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
try {
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'rumbo@example.com', 'consultora');
  const dato = async (k) => (await (await p.request.get('/api/data/' + k)).json()).data;
  const poner = async (k, data) => afirmar((await p.request.put('/api/data/' + k, { data })).ok(), 'no se guarda ' + k);
  const foto = async (n) => { if (!DEST) return; await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await espera(250); await p.screenshot({ path: path.join(DEST, n + '.png'), fullPage: true }); };
  const abrir = async (id, h = 'etapa') => { await p.goto('/portal.html'); await p.evaluate((x) => Atalaya.platform.ponerEmpresa(x), id); await p.goto('/rumbo.html#' + h); await p.waitForFunction(() => document.querySelector('#rbMain h1') && window.Atalaya.rumboVista.datos, null, { timeout: 20000 }); };
  const ir = async (k) => { await p.evaluate((x) => { location.hash = x; }, k); await p.waitForSelector(`#rbMain [data-mod="${k}"]`); };
  const ver = () => p.evaluate(() => { const d = Atalaya.rumboVista.datos; return { a: d.a, e: d.e, etapa: d.etapa.n, max: d.com && d.com.max, y: d.com && d.com.y, n: d.r.serie.length, ok: d.inA.ok, primera: d.palancas[0] && d.palancas[0].id, gana: d.palancas[0] && d.palancas[0].gana, st: Object.fromEntries(d.checks.map((c) => [c.id, c.st])) }; });
  await poner('empresas', { lista: [{ id: 'principal', nombre: 'Despacho Ficticio, S.L.', rol: 'cliente' }, { id: 'cli1', nombre: 'Cliente Ficticio Uno, S.L.', rol: 'cliente', datosReales: true }, { id: 'cli2', nombre: 'Cliente Ficticio Dos, S.L.', rol: 'cliente', datosReales: false }] });

  await T.paso('empresa sin datos: no inventa etapa ni cifras y dice qué falta, sin repetirse', async () => {
    await abrir('principal'); const t = await p.textContent('#rbMain'), v = await ver();
    igual(v.a, null, 'autonomía'); afirmar(/sin etapa/.test(t), t.slice(0, 200)); igual((t.match(/Responda las preguntas del sistema humano/g) || []).length, 1, 'instrucción repetida');
    afirmar(!(await p.locator('.rb-graf').count()), 'no debe haber gráfico'); await foto('sin-datos-1440');
    igual(((await dato('nota')) || {})._rumbo ? (await dato('nota'))._rumbo.serie.length : 0, 0, 'mediciones guardadas sin datos');
  });
  await T.paso('empresa modelo: previsión con serie ficticia avisada, que no se guarda como medición', async () => {
    await abrir('modelo'); const v = await ver(); igual(v.ok, true, 'previsión'); afirmar(/Mediciones ficticias/.test(await p.textContent('#rbMain')), 'falta el aviso de datos ficticios');
    afirmar(/entre \d+ y \d+/.test(await p.textContent('#rbInercia')), 'falta el margen'); await foto('etapa-1440');
    await ir('cuentas'); await foto('cuentas-1440');
  });
  // Datos ficticios propios en el cliente 1: los de la empresa modelo sin su marca
  const g = await p.evaluate(() => Object.fromEntries(['simulador', 'estrategia', 'personas', 'agenda'].map((k) => [k, Atalaya.modelo.generar(k)])));
  delete g.simulador.modelo; for (const k of Object.keys(g)) await poner(k + '--cli1', g[k]);
  let base;
  await T.paso('empresa con datos: guarda una medición y todavía no predice', async () => {
    await abrir('cli1'); base = await ver(); afirmar(base.a > 0 && base.a < 100, 'autonomía ' + base.a); igual(base.n, 1, 'mediciones'); igual(base.ok, false, 'no debe prever con una medición');
    afirmar(/Aún no hay previsión de tendencia: 1 medición/.test(await p.textContent('#rbInercia')), await p.textContent('#rbInercia'));
    await espera(1500); igual((await dato('nota--cli1'))._rumbo.serie.length, 1, 'serie en el servidor');
  });
  await T.paso('los datos de ejemplo de los otros mundos no cuentan en la autonomía', async () => {
    await poner('simulador--cli2', Object.assign({}, g.simulador, { empresaNombre: 'Cliente Ficticio Dos, S.L.' }));
    // Se abren los mundos y se guardan tal como salen la primera vez, con lo que traen de ejemplo
    await p.evaluate(() => Atalaya.platform.ponerEmpresa('cli2')); await p.goto('/estrategia.html'); await p.waitForFunction(() => window.Atalaya && Atalaya.strat && Atalaya.strat.state && Atalaya.strat.state.plan, null, { timeout: 20000 });
    const est = await p.evaluate(() => { const e = JSON.parse(JSON.stringify(Atalaya.strat.state)); const d = Atalaya.strat.defaults; e.plan = JSON.parse(JSON.stringify(d.plan)); e.comercial = JSON.parse(JSON.stringify(d.comercial)); return e; });
    afirmar((est.plan.acciones || []).length && (est.comercial.clientes || []).length >= 3, 'el caso no lleva ejemplos: la prueba no comprobaría nada'); await poner('estrategia--cli2', est);
    await p.goto('/personas.html'); await espera(1500);
    // Cuatro tareas propias: con las tres acciones del plan de ejemplo pasarían de cinco y se puntuaría trabajo que no existe
    const ag = JSON.parse(JSON.stringify(g.agenda)); Object.assign(ag, { metas: [], tareas: [1, 2, 3, 4].map((i) => ({ id: 't' + i, t: 'Tarea ficticia ' + i, estado: 'pendiente', resp: 'Persona Ficticia', fecha: '2099-01-01' })) }); await poner('agenda--cli2', ag);
    await abrir('cli2'); const v = await ver(); for (const k of ['reparto', 'compromiso', 'cumplimiento', 'criticos', 'cliente']) igual(v.st[k], 'nd', k);
    await espera(1200); const va = (await dato('nota--cli2'))._rumbo.serie.map((x) => x.va).join(); afirmar(!/reparto|compromiso|cumplimiento|criticos|cliente/.test(va), va);
  });
  await T.paso('las mismas cifras en el Rumbo, en la nota guardada y en el puesto de mando', async () => {
    const n = await dato('nota--cli1'); igual(n._global.rumbo.a, base.a); igual(n._global.rumbo.e, base.e); igual(Math.round(n._global.nota * 10), base.e, 'excelencia = nota de la empresa');
    await p.evaluate(() => Atalaya.platform.ponerEmpresa('cli1')); await p.goto('/portal.html'); await p.waitForSelector('#ptRumbo:not([hidden]) .rb-tarj', { state: 'attached', timeout: 20000 }); const t = await p.textContent('#ptRumbo');
    afirmar(t.includes(base.etapa) && t.includes(String(base.a)) && t.includes(String(base.e)), t);
  });
  await T.paso('con cinco mediciones comparables sí predice, con margen y acierto comprobado', async () => {
    const n = await dato('nota--cli1'), u = n._rumbo.serie[0], f = (d) => new Date(Date.parse(u.f + 'T12:00:00Z') - d * 864e5).toISOString().slice(0, 10);
    n._rumbo.serie = [[112, 8], [84, 6], [56, 4], [28, 2], [0, 0]].map(([d, r]) => ({ ...u, f: f(d), a: u.a - r, e: u.e - r })); await poner('nota--cli1', n);
    await abrir('cli1'); const v = await ver(); igual(v.n, 5, 'serie'); igual(v.ok, true, 'previsión'); afirmar(/entre \d+ y \d+: mejora/.test(await p.textContent('#rbInercia')), await p.textContent('#rbInercia'));
    await ir('detalle'); afirmar(/para la última medición habría dicho/.test(await p.textContent('#rbMain')), 'falta el acierto'); await foto('detalle-1440');
  });
  await T.paso('«¿Y si lo hiciera?»: marcar un cambio enseña la autonomía que tendría, sin guardar nada', async () => {
    await ir('pasos'); await p.locator('[data-si]').first().check(); const t = await p.textContent('#rbRes'); afirmar(t.includes(String(base.a + base.gana)), t);
    igual((await dato('agenda--cli1')).metas.filter((m) => m.palanca).length, 0, 'no debe crear metas');
  });
  await T.paso('comprometer una meta: queda en la mesa con responsable y fecha, y cambia la previsión', async () => {
    const antes = (await dato('agenda--cli1')).metas.length, fecha = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
    await foto('pasos-1440'); await p.click(`[data-comp="${base.primera}"]`); await p.fill('[data-form] [name=resp]', 'Persona Ficticia'); await p.fill('[data-form] [name=fecha]', fecha); await p.click('[data-form] [type=submit]');
    await p.waitForFunction(() => Atalaya.rumboVista.datos.com.pasos.length === 1, null, { timeout: 15000 });
    const ag = await dato('agenda--cli1'), m = ag.metas.find((x) => x.palanca); igual(ag.metas.length, antes + 1, 'metas'); igual(m.responsable, 'Persona Ficticia'); igual(m.fecha, fecha);
    const v = await ver(); afirmar(v.max > v.a, `máximo ${v.max}, hoy ${v.a}`); await ir('etapa'); afirmar(/Con la meta comprometida/.test(await p.textContent('#rbPlan')), await p.textContent('#rbPlan')); await foto('etapa-con-meta-1440');
    await p.goto('/mesa.html#metas'); await p.waitForFunction(() => document.body.innerText.includes('Ganar autonomía') || document.documentElement.innerHTML.includes('Ganar autonomía'), null, { timeout: 15000 });
  });
  await T.paso('prueba de ausencia: anotarla cambia la comprobación y se puede quitar', async () => {
    await abrir('cli1', 'pasos'); igual((await ver()).st.ausencia, 'nd');
    await p.fill('#rbAusF [name=dias]', '10'); await p.fill('#rbAusF [name=esperaron]', '0'); await p.click('#rbAusF [type=submit]');
    await p.waitForFunction(() => Atalaya.rumboVista.datos.checks.find((c) => c.id === 'ausencia').st === 'ok', null, { timeout: 15000 });
    igual((await dato('agenda--cli1')).ausencias.length, 1); await p.click('[data-quita]');
    await p.waitForFunction(() => Atalaya.rumboVista.datos.checks.find((c) => c.id === 'ausencia').st === 'nd', null, { timeout: 15000 });
  });
  await T.paso('cartera: todas las empresas calculadas, la que tiene un aviso primero, y no cambia de empresa', async () => {
    await ir('cartera'); await p.click('#rbCart'); await p.waitForSelector('#rbMain [data-emp]', { timeout: 40000 }); await foto('cartera-1440');
    const l = await p.locator('#rbMain tbody tr').allTextContents(); igual(l.length, 2, 'las empresas cliente, sin la del consultor'); afirmar(l[0].includes('Cliente Ficticio') && l[0].includes('Caja'), l[0]);
    igual(await p.evaluate(() => Atalaya.platform.empresaId()), 'cli1');
    const otra = await p.evaluate(() => [...document.querySelectorAll('#rbMain [data-emp]')].map((b) => b.dataset.emp).find((x) => x !== 'cli1')); await p.click(`#rbMain [data-emp="${otra}"]`); await p.waitForFunction((id) => window.Atalaya && Atalaya.platform && Atalaya.platform.empresaId && Atalaya.platform.empresaId() === id && Atalaya.rumboVista && Atalaya.rumboVista.datos, otra, { timeout: 20000 }); afirmar(/Autonomía/.test(await p.textContent('#rbMain')) && !(await p.$('#rbCart')), 'no ha abierto la otra empresa');
  });
  await T.paso('matriz: dice por dónde empezar, a qué arrastra cada carpeta y qué se está formando, sin inventar tendencia', async () => {
    await abrir('principal', 'matriz'); afirmar(/nada que cruzar/.test(await p.textContent('#rbMain')), 'sin datos no hay matriz');
    await abrir('cli1', 'matriz'); const x = await p.evaluate(() => { const m = Atalaya.rumboVista.matriz; return { raiz: m.raiz && m.raiz.n, filas: m.filas.length, pend: m.pend.length, con: m.conTendencia }; }); afirmar(x.raiz && (await p.textContent('#rbMain h1')).includes(x.raiz), JSON.stringify(x)); igual(x.con, false, 'tendencia sin fotos'); afirmar(/Faltan semanas/.test(await p.textContent('.mz')), 'aviso');
    igual(await p.locator('[data-mz]').count(), Math.min(12, x.pend), 'filas'); await p.locator('[data-fila]').first().click(); const d = await p.textContent('.mz-d'); afirmar(/A qué arrastra/.test(d) && /De qué depende/.test(d) && /Qué tiene pendiente/.test(d), d); igual(await p.locator('[data-fila]').first().getAttribute('aria-expanded'), 'true'); afirmar(await p.locator('#mzForma li').count() > 0, 'nada formándose'); await foto('matriz-1440');
    await p.click('#mzTodas'); igual(await p.locator('[data-mz]').count(), x.filas, 'todas'); await abrir('modelo', 'matriz'); afirmar(/Tendencia de ejemplo/.test(await p.textContent('#rbMain')), 'aviso de ejemplo'); await foto('matriz-modelo');
  });
  await T.paso('390 px: ninguna sección se desborda', async () => {
    const { ctx: cm, pagina: m, errores: em } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await cm.addCookies(await ctx.cookies()); await m.goto('/portal.html'); await m.evaluate(() => Atalaya.platform.ponerEmpresa('cli1'));
    for (const k of ['etapa', 'matriz', 'pasos', 'cuentas', 'detalle', 'cartera']) {
      await m.goto('/rumbo.html#' + k); await m.reload(); await m.waitForSelector(`#rbMain [data-mod="${k}"] h1`, { timeout: 20000 }); await espera(300);
      const w = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (k === 'matriz') afirmar(await m.evaluate(() => { const c = document.querySelector('.rb-scroll'); return c.scrollWidth <= c.clientWidth + 1; }), 'en el móvil la matriz no cabe entera'); afirmar(w[0] <= 390 && w[1] === 390, `${k}: ${w}`);
      if (DEST) await m.screenshot({ path: path.join(DEST, k + '-390.png'), fullPage: true });
    }
    afirmar(!em.length, em.join('\n')); await cm.close();
  });
  await T.paso('plan Profesional: tiene Rumbo, sin la sección de cartera', async () => {
    const { ctx: c2, pagina: q, errores: e2 } = await nuevaPagina(nav, S.url); await alta(q, 'rumbo-prof@example.com', 'profesional');
    await q.goto('/rumbo.html#cartera'); await q.waitForSelector('#rbMain h1', { timeout: 20000 }); igual(await q.evaluate(() => document.querySelector('.ar-mod').dataset.mod), 'etapa'); afirmar(!e2.length, e2.join('\n')); await c2.close();
  });
  await T.paso('plan Mapa societario: el Rumbo no se abre', async () => {
    const { ctx: c3, pagina: q } = await nuevaPagina(nav, S.url); await alta(q, 'rumbo-mapa@example.com', 'mapa');
    await q.goto('/rumbo.html'); await espera(3500); afirmar(!/rumbo\.html/.test(q.url()) || !(await q.locator('.rb-hero').count()), 'se abre en ' + q.url()); await c3.close();
  });
  await T.paso('sin errores de consola', async () => afirmar(!errores.length, errores.join('\n')));
} finally { await nav.close(); await S.parar(); }
T.fin();
