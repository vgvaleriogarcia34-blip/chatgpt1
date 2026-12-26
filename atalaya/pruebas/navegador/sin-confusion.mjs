// Atalaya · prueba en el navegador: lo que confundía a un consultor (datos inventados, Grupo Alcor)
// una lista de inmuebles no da de alta personas → las que ya entraron se quitan de una vez y se pueden recuperar → sin
// documento no hay un 0 ni un rojo → sin respuestas del equipo no hay nota → la empresa del consultor no es un cliente.
// Uso: node pruebas/navegador/sin-confusion.mjs   (CONFUSION_CAPTURAS=<carpeta> deja las capturas)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar, espera } from '../util/navegador.mjs';
const DEST = process.env.CONFUSION_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const E = 'sin-confusion@example.com', S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Sin confusión');
const PISOS = ['Villaficta 1', 'Villaficta 2', '140.000', 'Alcorejo', 'Montefalso', 'Local Uno'];
try {
  const adm = cliente(S.url), c = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'consultora', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
  await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Consultores Ficticios, S.L.', rol: 'holding' }, { id: 'c1', nombre: 'Grupo Alcor', rol: 'cliente', datosReales: true, sector: 'inmobiliaria' }] });
  const hay = async (k) => (await c.api(`/data/${k}--c1`)).body.data;
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url); const [n, v] = c.cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: new URL(S.url).hostname, path: '/' }]);
  const foto = async (k) => { if (DEST) await p.screenshot({ path: path.join(DEST, k + '.png'), fullPage: true }); };
  const ir = async (u, sel) => { await p.goto(u); await p.reload(); await p.waitForSelector(sel, { timeout: 20000 }); };
  await p.goto('/portal.html'); await espera(800); await p.evaluate(() => window.Atalaya.platform.ponerEmpresa('c1'));

  await T.paso('una lista de inmuebles entra como proyectos y nadie se da de alta como persona', async () => {
    const f = path.join(S.datos, 'lista.csv'); fs.writeFileSync(f, 'Nombre;Provincia;Coste total;Venta estimada;Categoría\nVillaficta 1;Zaragoza;140000;180000;Vivienda\nAlcorejo;Huesca;190000;240000;Vivienda\nLocal Uno;Teruel;90000;;Local');
    await ir('/estrategia.html#origen', '#orDrop'); await p.setInputFiles('#orFile', f); await p.waitForFunction(() => /repartidos/.test(document.querySelector('#orMsg').textContent), null, { timeout: 20000 }); const t = await p.textContent('#stPanel');
    afirmar(/3 proyectos o inmuebles \(3 nuevos\): son activos, no trabajadores · 1 sin precio de venta/.test(t), t.slice(0, 900)); const d = await p.evaluate(() => { const s = window.Atalaya.strat; return { pl: s.sim.empresa.plantilla, pr: s.state.comercial.productos.map((x) => [x.nombre, x.precio, x.cv]), ti: s.state.tiempos.personas.map((x) => x.nombre) }; });
    afirmar(d.pl === 0 && JSON.stringify(d.pr) === JSON.stringify([['Villaficta 1', 180000, 140000], ['Alcorejo', 240000, 190000], ['Local Uno', null, 90000]]) && !d.ti.includes('Alcorejo'), JSON.stringify(d)); await foto('1-origen');
  });
  await T.paso('una plantilla de verdad sigue entrando como plantilla', async () => {
    const r = await p.evaluate(() => window.Atalaya.strat.origenClassify([['Nombre', 'Puesto', 'Salario'], ['Ana Ruiz', 'Gerencia', '40000'], ['Luis Pons', 'Obra', '30000']])); afirmar(r && r.tipo === 'plantilla' && r.rows.length === 2, JSON.stringify(r)); for (let i = 0; i < 40 && !(await hay('estrategia')); i++) await espera(300); // guardado antes de salir
  });
  await T.paso('los inmuebles que ya estaban como personas: aviso, se revisan, se quitan de los tres sitios y se puede deshacer', async () => {
    await p.goto('/portal.html'); await espera(600);
    await c.api('/data/personas--c1', 'PUT', { v: 1, personas: [{ id: 'a', nombre: 'Ana Ruiz', puestoId: 'q1', area: '', responsable: '', alta: '2026-01-02', consentimiento: false }, ...PISOS.map((x, i) => ({ id: 'x' + i, nombre: x, puestoId: i < 3 ? '' : 'q2', area: '', responsable: '', alta: '2026-12-01', consentimiento: false }))], puestos: [{ id: 'q1', nombre: 'Gerencia', mision: 'Dirigir', disc: null, roles: [] }, { id: 'q2', nombre: 'Vivienda', mision: '', disc: null, roles: [] }], equipos: [] });
    let est = null; for (let i = 0; i < 60 && !est; i++) { est = await hay('estrategia'); if (!est) await espera(300); } est.personas.areas = [{ area: 'Vivienda', personas: 6 }]; est.tiempos.personas = PISOS.map((nombre) => ({ nombre, rol: '', costeHora: 80 })); est.tiempos.ejemplo = false; await c.api('/data/estrategia--c1', 'PUT', est); const sim = await hay('simulador'); sim.empresa.plantilla = 7; await c.api('/data/simulador--c1', 'PUT', sim);
    await p.evaluate(() => { Object.keys(localStorage).filter((k) => /personas|estrategia|atalaya\.v1/.test(k)).forEach((k) => localStorage.removeItem(k)); }); await ir('/personas.html#puestos', '#peLim'); afirmar(/6 filas de la plantilla parecen inmuebles/.test(await p.textContent('.pe-aviso-lim')), await p.textContent('.pe-aviso-lim')); await foto('2-aviso'); await p.click('#peLim');
    await p.waitForSelector('.pe-limpia'); afirmar((await p.$$('.pe-limpia input:checked')).length === 6 && !/Ana Ruiz/.test(await p.textContent('.pe-limpia')), 'la persona de verdad no sale'); await foto('3-revisar'); await p.click('.ef-card [data-ok]'); await p.waitForSelector('#peLimUndo'); await espera(1500);
    let q = await hay('personas'), e2 = await hay('estrategia'), s2 = await hay('simulador'); afirmar(q.personas.length === 1 && q.puestos.length === 1 && e2.personas.areas.length === 0 && e2.tiempos.personas.length === 0 && s2.empresa.plantilla === 1, JSON.stringify([q.personas, q.puestos, e2.personas.areas, e2.tiempos.personas, s2.empresa.plantilla])); afirmar(e2.comercial.productos.length === 3, 'los proyectos siguen');
    await p.click('#peLimUndo'); await p.waitForSelector('#peLim'); await espera(1500); q = await hay('personas'); afirmar(q.personas.length === 7 && (await hay('simulador')).empresa.plantilla === 7, 'deshecho'); await p.click('#peLim'); await p.waitForSelector('.pe-limpia'); await p.click('.ef-card [data-ok]'); await p.waitForSelector('#peLimUndo'); await espera(1500);
  });
  await T.paso('sin respuestas del equipo no hay nota, y se dice dónde se ve el equipo', async () => {
    await ir('/app.html#humano', '#humanScore'); await espera(1200); const t = (await p.textContent('#humano')).replace(/\s+/g, ' '); afirmar(/Sin nota/.test(t) && !/\d+\/100/.test(t) && /Nadie ha respondido todavía/.test(t) && /¿Cómo está el equipo hoy\?/.test(t) && /Sin responder/.test(t), t.slice(0, 900)); afirmar(await p.$('#humanAviso a[href="personas.html#puestos"]'), 'enlace a puestos'); await foto('4-equipo');
  });
  await T.paso('la matriz separa lo que va mal de lo que no se sabe: ningún 0,0 en rojo por falta de documento', async () => {
    await ir('/rumbo.html#matriz', '#mzFaltan'); const t = (await p.textContent('#rbMain')).replace(/\s+/g, ' '), f = await p.textContent('#mzFaltan'); afirmar(!/0,0/.test(t) && !/Ninguna carpeta en rojo/.test(t), t.slice(0, 1200)); afirmar(/Cobros y morosidad/.test(f) && /no cuentan como un problema/.test(f) && /facturas pendientes/i.test(f), f.slice(0, 900)); await foto('5-matriz');
    await ir('/tablero.html#vistazo', '#tbMain > *'); await espera(2500); const g = await p.evaluate(async () => (await window.Atalaya.nota.calcular())); afirmar(g.global === null, 'sin cuentas no hay nota de la empresa, tampoco un 10: ' + g.global); afirmar(g.mundos.estrategia.nota === null && /faltan documentos: \d+ de \d+/.test(g.mundos.estrategia.motivo), JSON.stringify([g.global, g.mundos.estrategia.nota, g.mundos.estrategia.motivo])); const N = await p.textContent('#tbNotas'); afirmar(/Documental/.test(N) && /Órgano de gobierno/.test(N) && /Protege a la familia/.test(N) && /1 de \d+ áreas esenciales/.test(N), N); afirmar(g.notas.notas[0].nota > 0 && g.notas.notas[0].nota < 5, 'la documental sí baja: ' + g.notas.notas[0].nota); await foto('6-vistazo');
  });
  await T.paso('la cartera solo tiene clientes; la empresa del consultor va aparte y el tramo no cambia', async () => {
    await ir('/grupo.html', '#gPropia'); await espera(1200); const t = (await p.textContent('.gr-const + section .gr-tab')); afirmar(/Grupo Alcor/.test(t) && !/Consultores Ficticios/.test(t), t.slice(0, 500)); const m = await p.textContent('#gMain'); afirmar(/Sin datos todavía/.test(t) && !/0 €/.test(t), 'sin 0 € ni veredicto: ' + t); afirmar(/1 empresa cliente/.test(m) && /1 de 15 en su plan/.test(m), m.slice(0, 400)); afirmar(/Consultores Ficticios/.test(await p.textContent('#gPropia')) && !/Consultores Ficticios/.test(await p.textContent('#gAtencion')), 'aparte y sin avisos'); await foto('7-cartera');
    await ir('/portal.html#empresas', '.em-grid'); await espera(600); afirmar(/Consultores Ficticios/.test(await p.textContent('.em-clientes')), 'mapa de empresas');
  });
  await T.paso('a 390 px nada se sale; sin errores de consola', async () => {
    await p.setViewportSize({ width: 390, height: 844 }); for (const [u, s] of [['/rumbo.html#matriz', '#mzFaltan'], ['/app.html#humano', '#humanScore'], ['/grupo.html', '#gPropia'], ['/personas.html#puestos', '#peBody']]) { await ir(u, s); await espera(500); afirmar(await p.evaluate(() => document.documentElement.scrollWidth <= 391), 'se sale: ' + u); } afirmar(!errores.length, errores.join('\n'));
  });
  await ctx.close();
} finally { await nav.close(); await S.parar(); }
T.fin();
