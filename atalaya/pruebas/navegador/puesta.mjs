// Atalaya · «Poner al día» en el navegador: el mismo botón en todos los mundos, traer lo que falta, elegir cuando no coincide,
// foto, deshacer, elegir sociedad, sin nada que traer, planes y 390 px. Datos ficticios. Uso: node pruebas/navegador/puesta.mjs
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
const DEST = process.env.PD_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Poner al día');
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
try {
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url); await alta(p, 'puesta@example.com', 'consultora');
  const dato = async (k) => (await (await p.request.get('/api/data/' + k)).json()).data, poner = async (k, data) => afirmar((await p.request.put('/api/data/' + k, { data })).ok(), 'no se guarda ' + k);
  const pon = async (k, v, e = 'principal') => afirmar((await p.request.put(`/api/mapa/${e}/d/` + k, { data: { v } })).ok(), 'mapa ' + k);
  const foto = async (n) => { if (!DEST) return; await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await espera(250); await p.screenshot({ path: path.join(DEST, n + '.png') }); };
  const abrir = async (url) => { if (url) { await p.goto('about:blank'); await p.goto(url); } await p.click('.ar-pd', { timeout: 20000 }); await p.waitForSelector('#pdOk', { state: 'attached', timeout: 20000 }); };
  const guardar = async () => { await Promise.all([p.waitForEvent('load', { timeout: 20000 }), p.click('#pdOk')]); await p.waitForSelector('#atGuardado', { timeout: 10000 }); return p.textContent('#atGuardado'); };
  await poner('empresas', { lista: [{ id: 'principal', nombre: 'Alfa Ficticia, S.L.', rol: 'cliente', datosReales: true }, { id: 'cli1', nombre: 'Grupo Ficticio', rol: 'cliente', datosReales: true }] });
  const cta = (soc, ejercicio, v) => ({ soc, ejercicio, estado: 'cerrado', cifra_negocios: v, aprovisionamientos: -v * 0.6, gastos_personal: -v * 0.2, otros_gastos: -v * 0.1, tesoreria: 50000, deudas_lp: 80000, deudas_cp: 20000, resultado_neto: v * 0.05 });
  for (const e of ['principal', 'cli1']) { await pon('sociedades/a', { id: 'a', nombre: 'Alfa Ficticia, S.L.', corto: 'Alfa', documentada: true, socios: [] }, e); for (const [y, v] of [[2022, 800000], [2023, 900000], [2024, 1000000]]) await pon('cuentas/a_' + y, cta('a', y, v), e); }

  await T.paso('el botón está en todos los mundos', async () => {
    for (const u of ['app', 'estrategia', 'personas', 'intervencion', 'mesa', 'tablero', 'rumbo', 'grupo', 'libro']) { await p.goto(`/${u}.html`); await p.waitForSelector('.ar-pd', { state: 'visible', timeout: 20000 }).catch(() => afirmar(false, 'falta en ' + u)); }
    await p.goto('/mapa.html'); await p.waitForSelector('#btnPuesta', { state: 'visible', timeout: 20000 });
  });
  await T.paso('trae las cuentas oficiales a la historia y rellena «La empresa hoy»; nada cambia hasta confirmar', async () => {
    await abrir('/app.html#historia'); igual(await p.locator('.pd-l:not(.dif) input:checked').count(), 3, 'ejercicios propuestos'); const antes = await dato('simulador'); afirmar(!antes || !(antes.historico && antes.historico.anios && antes.historico.anios.length === 3 && !antes.historico.ejemplo), 'ya había escrito'); await foto('falta');
    afirmar(/3 datos traídos/.test(await guardar()), await p.textContent('#atGuardado')); const s = await dato('simulador'); igual(s.historico.anios.map((a) => a.anio), [2022, 2023, 2024]); igual([s.empresa.ventas, s.empresa.caja, s.empresa.deudaViva], [1000000, 50000, 100000]); igual(await p.evaluate(() => Atalaya.appApi.getState().empresa.ventas), 1000000, 'en pantalla');
  });
  await T.paso('repetir no trae nada: está al día y se puede fotografiar', async () => { await abrir(); afirmar(/Al día/.test(await p.textContent('#pdNada')), await p.textContent('#pdCuerpo')); igual(await p.locator('.pd-l').count(), 0); await p.click('.cr-x'); });
  await T.paso('si no coincide enseña los dos valores; sin elegir se queda, eligiendo cambia', async () => {
    const s = await dato('simulador'); s.empresa.ventas = 1200000; s.dados = { ...s.dados, 'empresa.ventas': 'usted' }; await poner('simulador', s);
    await abrir('/app.html#empresa'); const d = p.locator('[data-d="hoy.ventas"]'); afirmar(/1\.200\.000 €/.test(await d.textContent()) && /1\.000\.000 €/.test(await d.textContent()) && /lo escribió usted/.test(await d.textContent()), await d.textContent()); await foto('distinto');
    await p.click('#pdOk'); await p.waitForFunction(() => /Foto guardada|no ha cambiado nada/.test(document.querySelector('#pdCuerpo').textContent)); igual((await dato('simulador')).empresa.ventas, 1200000, 'sin elegir');
    await p.locator('[data-d="hoy.ventas"] input[value="1"]').check(); await guardar(); igual((await dato('simulador')).empresa.ventas, 1000000, 'eligiendo'); const f = ((await dato('nota'))._fotos || {}).de || {}; igual((f['sim.empresa'] || []).length, 0, 'con datos reales y sin proyecto de inversión, el simulador no tiene nota que fotografiar');
  });
  await T.paso('deshacer deja los datos como estaban', async () => { await abrir(); p.once('dialog', (x) => x.accept()); await Promise.all([p.waitForEvent('load'), p.click('#pdDes')]); await espera(800); igual((await dato('simulador')).empresa.ventas, 1200000); });
  await T.paso('organigrama → personas y planes → mesa, desde cualquier carpeta y sin duplicar', async () => {
    await poner('estrategia', { personas: { areas: [], organigrama: { nodos: [{ id: 'n1', persona: 'Ana Ruiz Prueba', puesto: 'Gerencia', x: 0, y: 0 }, { id: 'n2', persona: 'Luis Pons Prueba', puesto: 'Taller', jefe: 'n1', x: 0, y: 0 }], trazos: [] } }, plan: { mision: 'Misión propia', objetivos: [], valores: [], acciones: [{ id: 'k1', accion: 'Renovar la póliza', responsable: 'Ana', fin: '2099-01-01' }] } });
    await abrir('/personas.html#personas'); afirmar(/Ana Ruiz Prueba, Luis Pons Prueba/.test(await p.textContent('#pdCuerpo')), await p.textContent('#pdCuerpo')); await guardar(); igual(((await dato('agenda')) || { tareas: [] }).tareas.length, 0, 'lo plegado de otros mundos no se trae sin marcarlo'); igual((await dato('personas')).personas.map((x) => x.nombre), ['Ana Ruiz Prueba', 'Luis Pons Prueba']);
    await abrir('/mesa.html#bandeja'); afirmar(/Renovar la póliza/.test(await p.textContent('#pdCuerpo')), 'tarea: ' + await p.textContent('#pdCuerpo')); await guardar(); igual((await dato('agenda')).tareas.filter((t) => t.t === 'Renovar la póliza').length, 1); await abrir(); igual(await p.locator('[data-l="tareas"]').count(), 0, 'repetida'); await p.click('.cr-x');
  });
  await T.paso('si ninguna sociedad se llama como la empresa, se elige una vez y se recuerda', async () => {
    await p.goto('/portal.html'); await p.evaluate(() => Atalaya.platform.ponerEmpresa('cli1')); await abrir('/app.html#historia'); igual(await p.locator('[data-l]').count(), 0); await p.selectOption('#pdSoc', 'a'); await p.waitForSelector('[data-l="cuentas.2024"]'); await foto('sociedad'); igual((await dato('empresas')).lista.find((e) => e.id === 'cli1').sociedadMapa, 'a'); await p.click('.cr-x'); await abrir('/app.html#historia'); igual(await p.locator('[data-l]').count(), 3);
  });
  await T.paso('390 px: la ventana cabe y el botón no desborda la página', async () => { await p.setViewportSize({ width: 390, height: 844 }); await abrir('/app.html#historia'); const w = await p.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('.pd-dlg').scrollWidth - document.querySelector('.pd-dlg').clientWidth]); afirmar(w[0] <= 390 && w[1] <= 1, String(w)); await foto('390'); });
  await T.paso('planes: Profesional lo tiene; el plan Mapa societario, que solo tiene un mundo, no', async () => {
    const a = await nuevaPagina(nav, S.url); await alta(a.pagina, 'pd-prof@example.com', 'profesional'); await a.pagina.goto('/app.html#empresa'); await a.pagina.click('.ar-pd', { timeout: 20000 }); await a.pagina.waitForSelector('#pdOk', { state: 'attached', timeout: 20000 }); afirmar(!a.errores.length, a.errores.join('\n')); await a.ctx.close();
    const b = await nuevaPagina(nav, S.url); await alta(b.pagina, 'pd-mapa@example.com', 'mapa'); await b.pagina.goto('/mapa.html'); await b.pagina.waitForSelector('#btnCarpeta', { timeout: 20000 }); await espera(800); igual(await b.pagina.isVisible('#btnPuesta'), false); await b.ctx.close();
  });
  await T.paso('sin errores de consola', async () => afirmar(!errores.length, errores.join('\n')));
} finally { await nav.close(); await S.parar(); }
T.fin();
