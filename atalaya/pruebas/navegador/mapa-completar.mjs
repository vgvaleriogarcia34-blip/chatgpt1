// Atalaya · «Completar los movimientos»: de las escrituras ya guardadas en Atalaya (texto o imágenes), sin carpeta ni archivos,
// a los porcentajes exactos; revisar, escribir a mano, sin IA por hoy y seguir después. Y el aviso de versión nueva.
// Datos ficticios. Uso: node pruebas/navegador/mapa-completar.mjs (COMP_CAPTURAS=<carpeta>)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
import { arrancarIAEscrituras, RELLENO } from '../util/escrituras-ficticias.mjs';
const DEST = process.env.COMP_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
const ANA = 'Ana Ruiz Prueba', LUIS = 'Luis Pons Prueba', EVA = 'Eva Mora Prueba', HO = 'Holding Ficticia, S.L.', AL = 'Alfa Ficticia, S.L.';
let tope = Infinity; const vistos = [];
const L = { __fallo: () => null,
  'h1 constitucion': (x) => { vistos.push(['h1', x.imagenes]); return { tipo: 'constitución', participaciones_despues: 100, socios_despues: [{ nombre: ANA, participaciones: 100, pagina: 2 }], socios_completo: true, movimientos: [{ tipo: 'transmisión', sociedad: AL, de: ANA, a: HO, a_es_sociedad: true, participaciones: 700, pagina: 3 }] }; },
  'a1 constitucion': (x) => { vistos.push(['a1', x.imagenes]); return { tipo: 'constitución', participaciones_despues: 1000, socios_despues: [{ nombre: ANA, participaciones: 700 }, { nombre: LUIS, participaciones: 300 }], movimientos: [] }; },
  'a2 venta': (x) => { vistos.push(['a2', x.imagenes]); return { tipo: 'compraventa de participaciones', socios_despues: [], movimientos: [{ tipo: 'transmisión', de: LUIS, a: EVA, participaciones: 10, pagina: 1 }] }; } };
const IA = await arrancarIAEscrituras(L), S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '5' }), nav = await abrirNavegador(), T = pasos('Completar los movimientos');
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url); await alta(p, 'comp@example.com', 'consultora');
  const poner = async (k, v) => afirmar((await p.request.put('/api/mapa/principal/d/' + k, { data: { v } })).ok(), 'no se guarda ' + k), docs = async () => (await (await p.request.get('/api/mapa/principal')).json()).docs;
  const foto = async (n) => { if (!DEST) return; await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await espera(300); await p.screenshot({ path: path.join(DEST, n + '.png') }); };
  const reparto = (d, id) => Object.fromEntries((d['sociedades/' + id].socios || []).map((x) => [x.nombre, x.pct])), H = (esc, fecha, tipo, ...l) => ({ esc, fecha, tipo, socios: l.map(([nombre, pct]) => ({ nombre, pct })) });
  await poner('sociedades/h', { id: 'h', nombre: HO, corto: 'Holding', documentada: true, socios: [{ nombre: ANA, pct: 100, tipo: 'familia', ref: 'p-ana' }], socios_hist: [H('h1', '2020-01-01', 'constitución', [ANA, 100])] });
  await poner('sociedades/a', { id: 'a', nombre: AL, corto: 'Alfa', documentada: true, socios: [{ nombre: EVA, pct: null }], socios_hist: [H('a1', '2015-01-01', 'constitución', [ANA, 70], [LUIS, 30]), H('a2', '2021-01-01', 'compraventa de participaciones', [EVA, null])] });
  await poner('personas/p-ana', { id: 'p-ana', nombre: 'Ana', completo: ANA, familia: true });
  const pag = (n) => ({ total: n, ok: Array.from({ length: n }, (_, i) => i + 1), motivo: null }), md = '# x\n## Página 1\n\n' + (RELLENO.join(' ') + ' ').repeat(12), img = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAPwBQ/9k=';
  await poner('escrituras/h1', { soc: 'h', nombre: 'h1 constitucion', fecha: '2020-01-01', protocolo: '1', tipo: 'constitución', paginas: pag(3) }); await poner('escrituras/a1', { soc: 'a', nombre: 'a1 constitucion', fecha: '2015-01-01', protocolo: '2', tipo: 'constitución', paginas: pag(1) });
  await poner('escrituras/a2', { soc: 'a', nombre: 'a2 venta', fecha: '2021-01-01', protocolo: '3', tipo: 'compraventa de participaciones', paginas: { total: 4, ok: [1, 2], motivo: 'espacio' } });
  await poner('markdown/md_h1', { soc: 'h', esc: 'h1', nombre: 'h1', md, fecha: '2026-01-01' }); await poner('markdown/md_a1', { soc: 'a', esc: 'a1', nombre: 'a1', md, fecha: '2026-01-01' }); await poner('markdown/md_a2', { soc: 'a', esc: 'a2', nombre: 'a2', md: '# x\n## Página 1\n\n', fecha: '2026-01-01' }); for (const n of [1, 2]) await poner('paginas/a2_' + n, { esc: 'a2', n, w: 1, h: 1, img, lineas: [] });
  const abrir = async () => { await p.goto('/mapa.html'); await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 20000 }); await p.click('#btnRecomponer'); await p.waitForSelector('#recPanel'); };

  await T.paso('el mapa ofrece completar lo que falta y dice lo que costará, sin pedir archivos', async () => {
    await abrir(); afirmar(/no se sabe el porcentaje exacto/.test(await p.textContent('#recFaltan')), 'aviso'); await p.click('#recCompletarBtn'); await p.waitForSelector('#compLeer:not([disabled])'); afirmar(/3 escrituras/.test(await p.textContent('#compLeer')) && /unas 7 consultas/.test(await p.textContent('#compCoste')), await p.textContent('#recCompletar')); igual(await p.locator('#recCompletar input[type=file]').count(), 0); await foto('1-pedir');
  });
  await T.paso('lee el texto guardado o, si es un escaneo, sus páginas; al acabarse la IA guarda lo leído y sigue después', async () => {
    await p.click('#compLeer'); await p.waitForFunction(() => /agotado la IA|escrituras? leída/.test((document.querySelector('#compMsg') || {}).textContent || ''), null, { timeout: 30000 }); afirmar(/agotado la IA/.test(await p.textContent('#compMsg')), await p.textContent('#compMsg')); const n = await p.locator('[data-comp]').count(); igual(n, 2, 'las dos constituciones, primero');
    const d = await docs(); igual(Object.entries(d).filter(([k, v]) => k.startsWith('reparto/') && v.sin_revisar).length, n, 'propuestas guardadas'); igual(reparto(d, 'a'), { [EVA]: null }, 'sin revisar no cuenta'); await foto('2-sin-ia');
  });
  await T.paso('lo que queda se escribe a mano; se corrige, se da por bueno y vuelve al mapa con los porcentajes exactos', async () => {
    await abrir(); await p.click('#recCompletarBtn'); await p.waitForSelector('[data-comp]'); // la propuesta sigue ahí al volver
    igual(await p.locator('[data-comp="h1"]').getByLabel('Sociedad a la que pertenecen').inputValue(), AL, 'aportación a la holding'); igual(await p.locator('[data-mano]').count(), 1);
    { await p.locator('#compFaltan').evaluate((x) => { x.open = true; }); const id = await p.locator('[data-mano]').first().getAttribute('data-mano'), c = p.locator(`[data-comp="${id}"]`); await p.locator('[data-mano]').first().click(); await c.waitFor(); igual(id, 'a2');
      { await c.getByLabel('Quién transmite').fill(LUIS); await c.getByLabel('Quién recibe').fill(EVA); await c.getByLabel('Participaciones').fill('10'); igual(await c.getByText('Hay un movimiento sin cantidad').isVisible(), false, 'el aviso se quita al escribirla'); }
    }
    await foto('3-revisar'); const v = p.locator('[data-comp="a2"]').getByLabel('Participaciones'); await v.fill('100'); await p.click('#compTodas'); await p.waitForSelector('#recArbol', { timeout: 10000 });
    igual(await p.locator('#recFaltan').count(), 0, 'ya no falta nada'); afirmar(/Alfa Ficticia70 %/.test((await p.textContent('[data-arbol="h"] [data-arbol="a"]')).replace(/\s+%/, ' %')), await p.textContent('#recArbol')); await foto('4-mapa');
    await p.click('#recAplicar'); await p.waitForFunction(() => !document.querySelector('#dlg').open, null, { timeout: 15000 }); await espera(500); await espera(500); const d = await docs(); igual(reparto(d, 'a'), { [HO]: 70, [LUIS]: 20, [EVA]: 10 }); igual(Object.entries(d).filter(([k, v]) => k.startsWith('reparto/') && v.sin_revisar).length, 0, 'corregir y dar por buena enseguida no la deja sin revisar');
  });
  await T.paso('con texto guardado se manda el texto', async () => { igual(vistos.map(([k, n]) => [k, n]).sort(), [['a1', 0], ['h1', 0]], 'con texto no se mandan imágenes'); });
  await T.paso('el texto guardado solo lo ve su cuenta', async () => { const o = await nuevaPagina(nav, S.url); await alta(o.pagina, 'otra@example.com', 'consultora'); igual((await (await o.pagina.request.get('/api/mapa/principal/texto/h1')).json()).md, ''); await o.ctx.close(); afirmar((await (await p.request.get('/api/mapa/principal/texto/h1')).json()).md.length > 300, 'el suyo'); });
  await T.paso('un escaneo se manda como imágenes: las páginas guardadas, y avisa de que no están todas', async () => {
    const o = await nuevaPagina(nav, S.url), q = o.pagina; await alta(q, 'escaneo@example.com', 'consultora'); const pq = async (k, v) => afirmar((await q.request.put('/api/mapa/principal/d/' + k, { data: { v } })).ok(), k);
    await pq('sociedades/a', { id: 'a', nombre: AL, corto: 'Alfa', documentada: true, socios: [{ nombre: EVA, pct: null }], socios_hist: [H('a2', '2021-01-01', 'compraventa', [EVA, null])] }); await pq('escrituras/a2', { soc: 'a', nombre: 'a2 venta', fecha: '2021-01-01', protocolo: '3', tipo: 'compraventa', paginas: { total: 4, ok: [1, 2], motivo: 'espacio' } }); for (const n of [1, 2]) await pq('paginas/a2_' + n, { esc: 'a2', n, w: 1, h: 1, img, lineas: [] });
    await q.goto('/mapa.html'); await q.waitForSelector('#red .nodo', { state: 'attached', timeout: 20000 }); await q.click('#btnRecomponer'); await q.click('#recCompletarBtn'); await q.click('#compLeer:not([disabled])'); await q.waitForSelector('[data-comp="a2"]', { timeout: 20000 }); igual(vistos.pop(), ['a2', 2], 'imágenes'); afirmar(/2 de 4 páginas/.test(await q.textContent('[data-comp="a2"]')), 'aviso de páginas'); afirmar(!o.errores.length, o.errores.join('\n')); await o.ctx.close();
  });
  await T.paso('390 px: la ventana no se desborda', async () => { await poner('reparto/a2', null); igual((await docs())['reparto/a2'], undefined, 'reparto borrado'); await p.setViewportSize({ width: 390, height: 844 }); await abrir(); await p.waitForSelector('#recCompletarBtn', { timeout: 6000 }).catch(async () => afirmar(false, (await p.textContent('#dlgCuerpo')).slice(0, 900))); await p.evaluate(() => document.querySelector('#recCompletarBtn').click()); await p.waitForSelector('#compFaltan', { timeout: 6000 }).catch(async () => afirmar(false, (await p.textContent('#dlgCuerpo')).slice(0, 700))); await p.waitForSelector('#compLeer:not([disabled])'); await p.locator('[data-mano]').first().evaluate((b) => b.click()); await p.waitForSelector('[data-comp]'); const w = await p.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('#dlg').scrollWidth - document.querySelector('#dlg').clientWidth]); afirmar(w[0] <= 390 && w[1] <= 1, String(w)); await foto('390'); });
  await T.paso('versión nueva publicada con la pestaña abierta: avisa y ofrece actualizar', async () => {
    await p.evaluate(() => Atalaya.platform.mirarVersion()); igual(await p.locator('#atGuardado').count(), 0, 'sin cambios no avisa'); await p.evaluate(() => { Atalaya.platform.serverInfo.codigo = 'antigua'; return Atalaya.platform.mirarVersion(); }); await p.waitForSelector('#atGuardado'); afirmar(/versión nueva de Atalaya/.test(await p.textContent('#atGuardado')) && /Actualizar/.test(await p.textContent('#atGuardado')), await p.textContent('#atGuardado'));
  });
  await T.paso('sin errores de consola', async () => { const e = errores.filter((x) => !/429/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally { await nav.close(); await S.parar(); await IA.cerrar(); }
T.fin();
