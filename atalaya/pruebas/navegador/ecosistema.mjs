// Atalaya · mapa del ecosistema en el navegador (tablero.html): empresa sin datos, con datos, empresa modelo, mapa societario,
// tendencia, planes y 390 px. Datos ficticios. Uso: node pruebas/navegador/ecosistema.mjs (ECO_CAPTURAS=<carpeta>)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
const DEST = process.env.ECO_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Mapa del ecosistema');
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url); await alta(p, 'eco@example.com', 'consultora');
  const dato = async (k) => (await (await p.request.get('/api/data/' + k)).json()).data, poner = async (k, data) => afirmar((await p.request.put('/api/data/' + k, { data })).ok(), 'no se guarda ' + k);
  const foto = async (n) => { if (!DEST) return; await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await espera(300); await p.screenshot({ path: path.join(DEST, n + '.png'), fullPage: true }); };
  const abrir = async (id) => { await p.goto('/portal.html'); await p.evaluate((x) => Atalaya.platform.ponerEmpresa(x), id); await p.goto('/tablero.html?e=' + id + '#ecosistema'); await p.waitForSelector('.ec-raiz', { timeout: 20000 }); };
  const arbol = () => p.evaluate(() => { const t = Atalaya.ecosistema.arbol; return { global: t.global, rojos: t.rojos, nota: Atalaya.nota.ultima(), mundos: t.mundos.map((w) => ({ k: w.k, nota: w.nota, st: w.st, motivo: w.motivo, mods: Object.fromEntries(w.areas.flatMap((a) => a.modulos).map((x) => [x.k, x.st])) })) }; });
  await poner('empresas', { lista: [{ id: 'principal', nombre: 'Despacho Ficticio, S.L.', rol: 'cliente' }, { id: 'cli1', nombre: 'Cliente Ficticio Uno, S.L.', rol: 'cliente', datosReales: true }] });

  await T.paso('está en el tablero y, sin datos, todo sale en gris', async () => {
    await abrir('principal'); igual(await p.evaluate(() => location.hash), '#ecosistema'); const t = await arbol(); igual(t.global, null); igual(t.mundos.map((m) => m.k), ['sim', 'est', 'per', 'iv', 'mesa', 'mapa']); igual(t.rojos, 0, 'carpetas en rojo sin datos'); afirmar(/Sin nota/.test(await p.textContent('.ec-raiz')), 'nota inventada'); await foto('sin-datos');
  });
  const g = await p.evaluate(() => Object.fromEntries(['simulador', 'estrategia', 'personas', 'agenda'].map((k) => [k, Atalaya.modelo.generar(k)]))); delete g.simulador.modelo; for (const k of Object.keys(g)) await poner(k + '--cli1', g[k]);
  await T.paso('con datos: la nota de cada mundo es la de la nota de la empresa y cada carpeta lleva la suya', async () => {
    await abrir('cli1'); const t = await arbol(); const n = await dato('nota--cli1'); igual(t.global, Math.round(n._global.nota * 10), 'nota de la empresa'); for (const [a, b] of [['sim', 'simulador'], ['est', 'estrategia'], ['per', 'personas'], ['mesa', 'mesa']]) igual(t.mundos.find((m) => m.k === a).nota, Math.round(n._global.mundos[b].nota * 10), b);
    igual(await p.locator('.ec-m').count(), 6); afirmar(t.rojos > 0, 'el caso no tiene rojos'); igual(n._eco.serie.length, 1, 'foto guardada'); afirmar(/tres semanas/.test(await p.textContent('#ecPeor')), 'sin historia no hay tendencia');
  });
  await T.paso('pulsar un mundo despliega sus carpetas; pulsar una carpeta dice qué falta y la abre', async () => {
    await p.click('.ec-m[data-mundo="est"]'); igual(await p.getAttribute('.ec-m[data-mundo="est"]', 'aria-pressed'), 'true'); afirmar(await p.locator('.ec-area').count() >= 5, 'áreas'); await foto('estrategia');
    const c = p.locator('.ec-c.stop, .ec-c.warn').first(), k = await c.getAttribute('data-carpeta'); await c.click(); afirmar(await p.locator('#ecFicha .ec-pend li').count() > 0, 'sin pendientes'); await foto('carpeta');
    await p.click('#ecFicha a.btn'); await p.waitForURL('**/estrategia.html*'); igual(await p.evaluate(() => location.hash), '#' + k.split('.')[1]);
  });
  await T.paso('el mapa societario entra con sus riesgos y sus porcentajes, y un riesgo inminente baja la nota global', async () => {
    const pon = async (k, v) => afirmar((await p.request.put('/api/mapa/cli1/d/' + k, { data: { v } })).ok(), k); const antes = (await dato('nota--cli1'))._global.nota;
    await pon('sociedades/a', { id: 'a', nombre: 'Alfa Ficticia, S.L.', corto: 'Alfa', documentada: true, reparto_dudoso: true, socios: [{ nombre: 'Ana', pct: null }] }); await pon('riesgos/r', { id: 'r', soc: 'a', titulo: 'Riesgo ficticio', nivel: 'rojo', peso: 90, estado: 'abierto' });
    await abrir('cli1'); await p.click('.ec-m[data-mundo="mapa"]'); const m = (await arbol()).mundos.find((x) => x.k === 'mapa'); igual([m.mods.riesgos, m.mods.mapa], ['stop', 'warn']); await p.click('[data-carpeta="mapa.riesgos"]'); afirmar(/1 riesgo inminente/.test(await p.textContent('#ecFicha')), 'riesgo'); const ya = (await dato('nota--cli1'))._global.nota; afirmar(ya != null && ya < antes, `la nota global no baja con el riesgo: ${antes} → ${ya}`);
  });
  await T.paso('con una foto de hace un mes dice qué va a peor', async () => {
    const n = await dato('nota--cli1'), u = n._eco.serie[0], k = Object.keys(u.m).find((x) => x.startsWith('est.') && u.m[x] >= 50 && u.m[x] <= 80); const f = new Date(Date.parse(u.f + 'T12:00:00Z') - 30 * 864e5).toISOString().slice(0, 10);
    n._eco.serie = [{ ...u, f, m: { ...u.m, [k]: u.m[k] + 20 } }, u]; await poner('nota--cli1', n); await p.evaluate(() => Object.keys(localStorage).filter((x) => /atalaya\.nota/.test(x)).forEach((x) => localStorage.removeItem(x)));
    await abrir('cli1'); igual(await p.locator('#ecPeor [data-carpeta]').evaluateAll((L) => L.map((x) => x.dataset.carpeta)), [k]); await p.click('#ecPeor [data-carpeta]'); afirmar(/Va a peor/.test(await p.textContent('#ecFicha')), 'ficha'); await foto('tendencia');
  });
  await T.paso('empresa modelo: tendencia avisada como de ejemplo y sin guardarse', async () => {
    await abrir('modelo'); afirmar(/Tendencia de ejemplo/.test(await p.textContent('#ecPeor')), await p.textContent('#ecPeor')); const mp = (await arbol()).mundos.find((x) => x.k === 'mapa'); afirmar(mp.nota != null && mp.mods.riesgos, 'el mapa societario de ejemplo no entra: ' + JSON.stringify(mp)); await foto('modelo'); igual(!!((await dato('nota--modelo')) || {})._eco, false);
  });
  await T.paso('390 px: sin desplazamiento horizontal y la ficha a la vista al pulsar', async () => {
    await p.setViewportSize({ width: 390, height: 844 }); await abrir('cli1'); afirmar(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'se desborda'); await p.locator('.ec-c.stop, .ec-c.warn').first().click(); await p.waitForFunction(() => { const r = document.querySelector('#ecFicha').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, null, { timeout: 5000 }); await foto('390');
  });
  await T.paso('plan Profesional: los mundos que no incluye salen con su motivo', async () => {
    const { ctx, pagina: q, errores: e2 } = await nuevaPagina(nav, S.url); await alta(q, 'eco-prof@example.com', 'profesional'); await q.goto('/tablero.html#ecosistema'); await q.waitForSelector('.ec-raiz', { timeout: 30000 }); afirmar(/no incluido en su plan/.test(await q.textContent('.ec-m[data-mundo="per"]')), 'sin motivo'); afirmar(!e2.length, e2.join('\n')); await ctx.close();
  });
  await T.paso('sin errores de consola', async () => afirmar(!errores.length, errores.join('\n')));
} finally { await nav.close(); await S.parar(); }
T.fin();
