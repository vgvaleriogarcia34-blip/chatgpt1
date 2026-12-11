// Atalaya · prueba en el navegador de «Coste de IA» en la administración: totales del periodo, desglose por empresa (con el
// uso interno), por función y por modelo, pendientes de valorar, estado de los datos de Anthropic (API de administración
// simulada, con su corte), comparación por día UTC entre lo estimado por Atalaya y lo reportado por Anthropic, las
// referencias de la auditoría (noviembre 0,49 $; del 1 al 11 de diciembre 6,05 $; el 8 de diciembre 4,08 $) y una cifra
// introducida a mano; y que a 390 px no desborda. Cuentas, empresas, claves e importes ficticios.
// Uso: node pruebas/navegador/coste-ia.mjs   (COSTE_CAPTURAS=<carpeta> deja además las capturas costes-*.png)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar } from '../util/navegador.mjs';

const DEST = process.env.COSTE_CAPTURAS ? path.resolve(process.env.COSTE_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const hoy = new Date().toISOString().slice(0, 10), diaMas = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10), ayer = diaMas(hoy, -1);
// Lo que «reporta» la API simulada para la clave «Atalaya producción»: las cifras de la auditoría en sus días (el 8 de
// diciembre, 4,08 $; del 1 al 11, 6,05 $; noviembre, 0,49 $) y, si ayer queda fuera de ese periodo, 0,75 $ ayer
const COSTES = { '2026-11-20': { apikey_produccion: { amount: 0.49 } }, '2026-12-02': { apikey_produccion: { amount: 0.97 } }, '2026-12-05': { apikey_produccion: { amount: 1.0 } }, '2026-12-08': { apikey_produccion: { amount: 4.08 } } };
if (ayer > '2026-12-11') COSTES[ayer] = { apikey_produccion: { amount: 0.7, list_amount: 0.75 } };
const DIA_API = ayer > '2026-12-11' ? ayer : '2026-12-08';

const S = await arrancarServidor({ ANTHROPIC_ADMIN_KEY: 'clave-admin-falsa-de-prueba', IA_PROVEEDOR_MIN_SEG: '0' });
S.ia.configurarAdmin({ clave: 'clave-admin-falsa-de-prueba', claves: [{ id: 'apikey_otra', name: 'Pruebas locales' }, { id: 'apikey_produccion', name: 'Atalaya producción' }], refrescado: hoy + 'T05:30:00Z', costes: COSTES });
const nav = await abrirNavegador();
const T = pasos('Coste de IA');
// La barra superior es fija: se oculta en las capturas de la sección para que no tape las tablas
const foto = async (loc, nombre) => { if (!DEST) return; await loc.page().evaluate(() => { const b = document.querySelector('.topbar'); if (b) b.style.visibility = 'hidden'; }); await loc.screenshot({ path: path.join(DEST, nombre + '.png') }); await loc.page().evaluate(() => { const b = document.querySelector('.topbar'); if (b) b.style.visibility = ''; }); };
try {
  // Uso ficticio: una consultora con una empresa cliente, la guía, caché, respuestas sin uso y sin tarifa, y la administración
  const c = cliente(S.url);
  afirmar((await c.alta('coste-navegador@example.com', 'consultora')).status === 200, 'alta');
  afirmar((await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Consultora ficticia' }, { id: 'cli1', nombre: 'Cliente ficticio uno' }] })).status === 200, 'empresas');
  const chat = (t, extra = {}, cab = {}) => c.api('/chat', 'POST', Object.assign({ messages: [{ role: 'user', content: t }], page: 'estrategia' }, extra), cab);
  for (const [t, e, h] of [['Pregunta de prueba', {}, {}], ['Pregunta del cliente', {}, { 'X-Atalaya-Empresa': 'cli1' }], ['PRUEBA_CACHE', {}, { 'X-Atalaya-Empresa': 'cli1' }], ['Llévame al mapa', { modo: 'guia' }, {}], ['PRUEBA_SIN_USO', {}, {}], ['PRUEBA_MODELO_SIN_TARIFA', {}, {}]]) afirmar((await chat(t, e, h)).status === 200, 'consulta ' + t);
  const adm = cliente(S.url);
  afirmar((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status === 200, 'login de administración');
  afirmar((await adm.api('/admin/revision/ia', 'POST', {})).status === 200, 'revisión con IA');

  const { ctx, pagina: a, errores } = await nuevaPagina(nav, S.url);
  const [nombre, valor] = adm.cookie.split('='); await ctx.addCookies([{ name: nombre, value: valor, domain: new URL(S.url).hostname, path: '/' }]);
  const caja = a.locator('#iaCosBox');

  await T.paso('resumen del mes: estimado en dólares (≈ €), pendientes de valorar y aviso de que los datos de Anthropic aún no se han consultado', async () => {
    await a.goto('/admin.html');
    await a.waitForSelector('#iaCosT tr[data-funcion="chat"]', { timeout: 20000 });
    const est = await a.textContent('#iaCosKpi [data-k="est"]');
    afirmar(/Estimado por Atalaya/.test(est) && /\$/.test(est) && /7 llamadas/.test(est) && /€/.test(est), 'estimado: ' + est);
    afirmar((await a.textContent('#iaCosKpi [data-k="pen"] .v')).trim() === '2', 'pendientes de valorar');
    const prov = await a.textContent('#iaCosProv');
    afirmar(/Aún no se ha consultado/.test(prov) && /Atalaya producción/.test(prov), prov);
    afirmar(!/créditos/i.test(await a.textContent('#iaCosKpi')), 'el coste no mezcla los créditos');
  });

  await T.paso('desglose por empresa (con «Uso interno»), por función y por modelo', async () => {
    const emp = await a.textContent('#iaCosEmp');
    afirmar(/Consultora ficticia/.test(emp) && /Cliente ficticio uno/.test(emp) && /Uso interno/.test(emp), emp);
    const fun = await a.textContent('#iaCosFun');
    afirmar(/Asistente/.test(fun) && /Guía y navegación/.test(fun) && /Revisión del sistema/.test(fun), fun);
    const mod = await a.textContent('#iaCosMod');
    afirmar(/claude-opus-5-5/.test(mod) && /modelo-sin-tarifa-prueba/.test(mod) && /sin tarifa en la tabla/.test(mod), mod);
    const cli = await a.$$eval('#iaCosT tr[data-funcion="chat"]', (L) => L.map((x) => x.textContent));
    afirmar(cli.some((t) => /Cliente ficticio uno/.test(t) && /coste-navegador@example\.com/.test(t)), cli.join(' | '));
    await foto(caja, 'costes-1-resumen');
  });

  await T.paso('consultar a Anthropic: corte de los datos, reportado por día con su origen y diferencia sin atribuir', async () => {
    await a.click('#iaProvOk');
    await a.waitForSelector('#iaCosProv [data-estado="ok"]', { timeout: 20000 });
    const prov = await a.textContent('#iaCosProv');
    afirmar(/completos hasta el corte/.test(prov) && /05:30 UTC/.test(prov), prov);
    // Periodo con el día de la API, las referencias de la auditoría y hoy
    await a.selectOption('#iaCosMes', 'otro');
    await a.fill('#iaCosDesde', '2026-11-01'); await a.fill('#iaCosHasta', hoy);
    await a.click('#iaCosOk');
    await a.waitForSelector(`#iaCosD tr[data-dia="${DIA_API}"]`, { timeout: 20000 });
    const fila = await a.$$eval(`#iaCosD tr[data-dia="${DIA_API}"] td`, (L) => L.map((x) => x.textContent.trim()));
    afirmar(/API de Anthropic|Referencia de la auditoría/.test(fila[3]) && /\$/.test(fila[2]) && /\$/.test(fila[4]), 'fila de la API: ' + fila.join(' | '));
    const d8 = await a.$$eval('#iaCosD tr[data-dia="2026-12-08"] td', (L) => L.map((x) => x.textContent.trim()));
    afirmar(/4,08 \$/.test(d8[2]) && /4,08 \$/.test(d8[4]) && /antes del registro/.test(d8[4]), 'el 8 de diciembre: ' + d8.join(' | '));
    // Con la API, la referencia de la auditoría del mismo día va al lado para contrastarla
    afirmar(/Referencia de la auditoría/.test(d8[3]), 'origen del 8 de diciembre: ' + d8[3]);
    afirmar(/no se listan/.test(await a.textContent('#iaCosDias')), 'los días sin nada se cuentan aparte');
    const hoyF = await a.$$eval(`#iaCosD tr[data-dia="${hoy}"] td`, (L) => L.map((x) => x.textContent.trim()));
    afirmar(/posterior al corte/.test(hoyF[5]) && /2 sin valorar/.test(hoyF[5]), 'hoy: ' + hoyF.join(' | '));
    const rep = await a.textContent('#iaCosKpi [data-k="rep"]'), sin = await a.textContent('#iaCosKpi [data-k="sin"]');
    afirmar(/\$/.test(rep) && /Sin atribuir/.test(sin) && /\$/.test(sin), rep + ' / ' + sin);
    await foto(a.locator('#iaCosDias'), 'costes-2-por-dia');
  });

  await T.paso('referencias de la auditoría (0,49 $, 6,05 $ y 4,08 $) y una cifra introducida a mano', async () => {
    const refs = await a.$$eval('#iaCosM tr[data-origen="auditoria"]', (L) => L.map((x) => x.textContent));
    afirmar(refs.length === 3, 'referencias: ' + refs.length);
    afirmar(refs.some((t) => /noviembre de 2026/.test(t) && /0,49 \$/.test(t)) && refs.some((t) => /6,05 \$/.test(t)) && refs.some((t) => /4,08 \$/.test(t)), refs.join(' | '));
    afirmar(refs.every((t) => /Referencia de la auditoría/.test(t) && /antes del registro/.test(t)), 'sin atribuir a empresas');
    await a.selectOption('#iaManTipo', 'dia');
    await a.fill('#iaManDesde', '2026-10-15'); await a.fill('#iaManUsd', '0,12'); await a.fill('#iaManNota', 'Consola de Anthropic (cifra ficticia)');
    await a.click('#iaCosManF button');
    await a.waitForSelector('#iaCosM tr[data-origen="manual"]', { timeout: 10000 });
    const m = await a.textContent('#iaCosM tr[data-origen="manual"]');
    afirmar(/Introducido a mano/.test(m) && /0,12 \$/.test(m) && /15 oct 2026/.test(m), m);
    await foto(a.locator('#iaCosMan'), 'costes-3-a-mano-y-referencias');
  });

  await T.paso('últimas llamadas con request-id y modelo; pendientes con su motivo; tarifas con su fuente', async () => {
    await a.click('#iaCosBox details:has(#iaCosRec) summary');
    const rec = await a.textContent('#iaCosR');
    afirmar(/req_falso_\d+/.test(rec) && /pendiente de valorar/.test(rec) && /Sin tarifa para modelo-sin-tarifa-prueba/.test(rec) && /Uso interno/.test(rec), rec.slice(0, 400));
    await a.click('#iaCosBox details:has(#iaCosTar) summary');
    const tar = await a.textContent('#iaCosTar');
    afirmar(/platform\.claude\.com/.test(tar) && /claude-haiku-5-5/.test(tar) && /IA_TARIFAS_JSON/.test(tar), tar.slice(0, 300));
    await foto(caja, 'costes-4-seccion-completa');
  });

  await T.paso('390 px: la sección no desborda', async () => {
    await a.setViewportSize({ width: 390, height: 844 });
    await a.waitForTimeout(200);
    const w = await a.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    afirmar(w[0] <= w[1], `ancho ${w[0]} > ${w[1]}`);
    await a.locator('#iaCosKpi').scrollIntoViewIfNeeded();
    await foto(a.locator('#iaCosBox'), 'costes-5-390');
  });

  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  T.fin();
  await nav.close(); await S.parar();
}
