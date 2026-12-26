// Atalaya · prueba en el navegador de «Importar mapa» (gestor de usuarios) y del mapa importado visto por el cliente:
// ficha de la cuenta → Importar mapa → empresa → lote → Simular (conflictos con la versión de la cuenta) → Aplicar →
// «Ver el mapa como lo verá el cliente»; después el cliente abre su mapa y cada pestaña se pinta, sin errores de consola,
// con los recuentos de la importación. Exportación de la herramienta de oficina FICTICIA (pruebas/fixtures).
// Uso: node pruebas/navegador/mapa-importar.mjs   (IMPORTAR_CAPTURAS=<carpeta> deja además las capturas)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar } from '../util/navegador.mjs';
import { convertir } from '../../server/importar-mapa.mjs';
import { exportacionFicticia } from '../fixtures/oficina-ficticia.mjs';

const DEST = process.env.IMPORTAR_CAPTURAS ? path.resolve(process.env.IMPORTAR_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const foto = async (p, n) => { if (DEST) await p.screenshot({ path: path.join(DEST, n + '.png'), fullPage: true }); };
const EMAIL = 'importar-navegador@example.com', EMP = 'grupo1';
const { lote: LOTE } = convertir(exportacionFicticia(), { grupo: 'Grupo Alcor (ficticio)' });

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Importar mapa');
try {
  const adm = cliente(S.url); afirmar((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status === 200, 'login de administración');
  const c = cliente(S.url);
  afirmar((await c.alta(EMAIL, 'profesional')).status === 200, 'alta');
  afirmar((await adm.api('/admin/conceder', 'POST', { email: EMAIL, plan: 'grupos', cuota: 1 })).status === 200, 'conceder Grupos');
  await c.entrar(EMAIL, 'contrasena-de-prueba');
  afirmar((await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Principal (ficticia)' }, { id: EMP, nombre: 'Grupo Alcor (ficticio)' }] })).status === 200, 'empresa del cliente');
  // Ya tiene una sociedad con el CIF de la cabecera (conflicto que se conserva)
  await c.api(`/mapa/${EMP}/d/sociedades/sA`, 'PUT', { v: { id: 'sA', nombre: 'CARTERA ALCOR FICTICIA SL', corto: 'Cartera', cif: 'B00000001', documentada: true, socios: [] } });
  const loteArchivo = path.join(S.datos, 'lote.json'); fs.writeFileSync(loteArchivo, JSON.stringify(LOTE));
  const tot = {};

  await T.paso('administración: ficha → Importar mapa → simular → aplicar → ver el mapa como el cliente', async () => {
    const { ctx, pagina: a, errores } = await nuevaPagina(nav, S.url);
    const [n, v] = adm.cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: new URL(S.url).hostname, path: '/' }]);
    await a.goto('/admin.html'); await a.waitForSelector('#utable table', { timeout: 20000 });
    await a.locator('#utable tr', { hasText: EMAIL }).locator('[data-more]').click();
    await a.click('#fImp');
    await a.waitForSelector(`#impEmp option[value="${EMP}"]`, { state: 'attached' });
    await a.selectOption('#impEmp', EMP);
    await a.setInputFiles('#impFich', loteArchivo);
    await a.waitForFunction(() => !document.querySelector('#impSim').disabled);
    afirmar(await a.isChecked('#impOfi'), 'por defecto, como en la herramienta de oficina'); await a.click('#impSim'); await a.waitForSelector('#impManda'); afirmar(!(await a.$('#impConf')), 'sin lista de conflictos: manda el lote');
    await a.uncheck('#impOfi'); await a.click('#impSim');
    await a.waitForSelector('#impApl');
    const t = await a.textContent('#impRes');
    afirmar(/Conflictos\s*1/.test(t), 'un conflicto: la cabecera ya está en la cuenta · ' + t.slice(0, 300));
    afirmar(await a.isVisible('#impConf input[data-usar="sociedades/cartera-alcor"]'), 'casilla «usar la versión importada»');
    await foto(a, 'importar-simulacion');
    a.once('dialog', (d) => d.accept());
    await a.click('#impApl');
    await a.waitForSelector('#impCliente');
    const r = await a.textContent('#impCliente');
    afirmar(r.includes('3 sociedades') && r.includes('3 escrituras'), 'recuento del cliente: ' + r.slice(0, 300));
    afirmar(/Importación aplicada/.test(await a.textContent('#impMsg')), 'mensaje de aplicada');
    afirmar(await a.isVisible('#impDeshacer'), 'botón de deshacer');
    await foto(a, 'importar-aplicada');
    afirmar(!errores.length, errores.join('\n'));
    await ctx.close();
  });

  await T.paso('enlaces a Drive en las escrituras, el visor y la fuente de un riesgo; dos sociedades en el mismo sitio no se tapan', async () => {
    const pon = async (k, v) => afirmar((await c.api(`/mapa/${EMP}/d/${k}`, 'PUT', { v })).status === 200, k), D = (await c.api('/mapa/' + EMP)).body.docs, S1 = Object.keys(D).filter((k) => k.startsWith('sociedades/'));
    for (const [i, k] of S1.slice(0, 2).entries()) await pon(k, Object.assign({}, D[k], { x: 300 + i * 20, y: 300, fuera_grupo: false }));
    const soc = S1[0].split('/')[1]; await pon('escrituras/zz', { soc, nombre: 'Con carpeta', drive: 'documentoFicticio01', drive_carpeta: 'carpetaFicticia0001', paginas: { total: 1, ok: [], motivo: 'espacio' } }); await pon('escrituras/zy', { soc, nombre: 'Id raro', drive: 'x"><script>' });
    await pon('riesgos/zz', { id: 'zz', soc, titulo: 'Riesgo con fuente', que: 'x', porque: 'x', accion: 'x', estado: 'abierto', nivel: 'ambar', ev: { nombre: 'Con carpeta', pagina: 1, esc: 'zz' } });
    const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url); await p.request.post('/api/login', { data: { email: EMAIL, password: 'contrasena-de-prueba' } }); await p.goto('/portal.html'); await p.evaluate((e) => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify(e)); localStorage.setItem('atalaya.empresa.activa', JSON.stringify(e)); }, EMP);
    await p.goto('/mapa.html'); await p.waitForFunction(() => window.A360 && window.A360.listo && window.A360.estado().rie.some((r) => r.id === 'zz'), null, { timeout: 20000 });
    const xs = await p.$$eval('#red .nodo', (L) => L.map((g) => g.getAttribute('transform').match(/[\d.]+/g).map(Number))); for (const [i, a] of xs.entries()) for (const b of xs.slice(i + 1)) afirmar(Math.abs(a[0] - b[0]) >= 150 || Math.abs(a[1] - b[1]) >= 50, 'cajas tapadas ' + JSON.stringify([a, b]));
    // Todos los porcentajes se leen: ninguno bajo una caja ni sobre otro
    const tap = await p.evaluate(() => { const B = [...document.querySelectorAll('#red .nodo rect.caja')].map((x) => x.getBoundingClientRect()), L = [...document.querySelectorAll('#red .pct[data-de]')].map((x) => x.getBoundingClientRect()); return { n: L.length, mal: L.filter((l) => B.some((b) => l.left + 3 < b.right && l.right - 3 > b.left && l.top + 3 < b.bottom && l.bottom - 3 > b.top)).length }; }); afirmar(tap.n > 0 && tap.mal === 0, 'porcentajes tapados: ' + JSON.stringify(tap));
    const enl = (sel) => p.$$eval(sel + ' .donde-esta a', (L) => L.map((x) => x.href)), bien = ['https://drive.google.com/drive/folders/carpetaFicticia0001', 'https://drive.google.com/file/d/documentoFicticio01/view'];
    await p.evaluate(() => window.A360.vista('docs')); const L = await enl('#listaEsc'); afirmar(bien.every((x) => L.includes(x)) && !L.some((x) => /script/.test(x)), 'lista: ' + L);
    await p.evaluate(() => document.querySelector('#listaEsc [data-esc="zz"]').click()); await p.waitForSelector('#dlgVisor[open]'); afirmar(JSON.stringify(await enl('#dlgVisor')) === JSON.stringify(bien), 'visor'); await foto(p, 'visor-enlaces'); await p.click('#dlgVisor .cerrar');
    await p.evaluate(() => window.A360.vista('riesgos')); afirmar(await p.isVisible('#rieTabla') && await p.isVisible('#arrTabla'), 'matriz y arrastre'); { const n0 = await p.locator('#listaRiesgos .riesgo').count(); await p.locator('#rieTabla .hm-b').first().click(); const n1 = await p.locator('#listaRiesgos .riesgo').count(); afirmar(n1 <= n0, 'filtro'); await foto(p, 'riesgos-matriz'); await p.click('#rieQuitar'); await p.selectOption('#fSoc', ''); await p.locator('#rieContagio [data-esc="ventas"]').fill('60'); } await p.locator('.riesgo:visible', { hasText: 'Riesgo con fuente' }).first().click(); await p.waitForSelector('#dlg[open]'); afirmar(bien.every((x) => true) && JSON.stringify(await enl('#dlg')) === JSON.stringify(bien), 'riesgo: ' + await enl('#dlg')); await foto(p, 'riesgo-enlaces');
    afirmar(!errores.length, errores.join('\n')); await ctx.close(); for (const k of ['escrituras/zz', 'escrituras/zy', 'riesgos/zz']) await pon(k, null);
  });

  await T.paso('el cliente abre su mapa: cada pestaña se pinta con lo importado y sin errores', async () => {
    const M = (await c.api('/mapa/' + EMP)).body.docs, cuenta = (col) => Object.keys(M).filter((k) => k.startsWith(col + '/')).length;
    Object.assign(tot, { soc: cuenta('sociedades'), rie: cuenta('riesgos'), fal: cuenta('faltantes'), cue: cuenta('cuentas'), esc: cuenta('escrituras'), trib: cuenta('tributaria'), act: cuenta('actas'), est: cuenta('estrategias') });
    afirmar(tot.soc === 3, 'tres sociedades: la de la cuenta (cabecera) y dos nuevas · ' + tot.soc);
    const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url);
    await p.request.post('/api/login', { data: { email: EMAIL, password: 'contrasena-de-prueba' } });
    await p.goto('/portal.html');
    await p.evaluate((e) => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify(e)); localStorage.setItem('atalaya.empresa.activa', JSON.stringify(e)); }, EMP);
    await p.goto('/mapa.html'); await p.waitForFunction(() => window.A360 && window.A360.listo && window.A360.estado().soc.length > 0, null, { timeout: 20000 });
    const st = await p.evaluate(() => { const s = window.A360.estado(); return { soc: s.soc.length, rie: s.rie.length, fal: s.fal.length, cue: s.cue.length, esc: s.esc.length, trib: (s.trib || []).length, act: (s.act || []).length, est: (s.est || []).length }; });
    afirmar(JSON.stringify(st) === JSON.stringify(tot), `recuentos en la página ${JSON.stringify(st)} frente al servidor ${JSON.stringify(tot)}`);
    for (const v of ['mapa', 'riesgos', 'supuestos', 'docs', 'cta', 'inm', 'movs', 'trib', 'legal', 'inf', 'actas']) {
      await p.evaluate((x) => window.A360.vista(x), v);
      afirmar(await p.isVisible('#v-' + v), 'pestaña ' + v);
      const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      afirmar(sw <= iw, `${v}: ancho ${sw} > ${iw}`);
      await foto(p, 'mapa-importado-' + v);
    }
    afirmar((await p.textContent('#titMapa')).includes('Grupo Alcor (ficticio)'), 'el título lleva el nombre del grupo importado');
    afirmar((await p.locator('#tribLista .trib').count()) === tot.trib, 'puntos de inspección');
    afirmar(!errores.length, errores.join('\n'));
    await ctx.close();
  });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
