// Atalaya · prueba en el navegador: futuros del dinero (datos inventados). Cinco escenarios de un grupo desde sus cuentas → variables y VUCA →
// el dinero de hoy, declarado → una sociedad sola → qué no se simula → se guarda → empresa modelo y vacía → 390 px. FUTUROS_CAPTURAS=<carpeta>
import fs from 'node:fs'; import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar, espera } from '../util/navegador.mjs';
const DEST = process.env.FUTUROS_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const E = 'futuros@example.com', S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Futuros');
try {
  const adm = cliente(S.url), c = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'consultora', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
  const r = { datosReales: true, datosRealesTs: '2026-01-01T00:00:00.000Z' }, dato = async (k) => (await c.api('/data/' + k)).body.data;
  afirmar((await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Consultores Ficticios, S.L.', rol: 'holding', ...r }, { id: 'alc', nombre: 'Familia Alcor', sociedadNombre: 'Alcor Matriz', mapaSoc: 'm', rol: 'cliente', tipoCliente: 'grupo', ...r }, { id: 'obr', nombre: 'Alcor Obras, S.L.', sociedadNombre: 'Alcor Obras', mapaSoc: 'o', rol: 'filial', grupo: 'alc', participacion: 100, ...r }, { id: 'vacia', nombre: 'Cliente Nuevo, S.L.', rol: 'cliente', ...r }] })).status === 200, 'empresas');
  const cta = (soc, ejercicio, o) => ({ id: `${soc}_${ejercicio}`, soc, ejercicio, fuente: `Modelo 200 ${ejercicio}`, capital: 10000, patrimonio_neto: 200000, activo_total: 700000, activo_no_corriente: 200000, tesoreria: 300000, deudores: 80000, existencias: 120000, acreedores: 60000, deudas_cp: 40000, deudas_lp: 400000, cifra_negocios: 900000, resultado_explotacion: 90000, amortizacion: 10000, gastos_personal: 300000, otros_gastos: 120000, resultado_antes_impuestos: 80000, resultado_neto: 60000, ...o });
  const doc = async (k, v) => afirmar((await c.api('/mapa/alc/d/' + k, 'PUT', { v })).status === 200, k);
  for (const [i, n] of [['m', 'Alcor Matriz'], ['o', 'Alcor Obras'], ['p', 'Alcor Parada']]) await doc('sociedades/' + i, { id: i, nombre: n + ' (ficticia), S.L.', corto: n, documentada: i !== 'p', socios: [] });
  await doc('cuentas/m_2024', cta('m', 2024)); await doc('cuentas/m_2025', cta('m', 2025, { patrimonio_neto: 260000, tesoreria: 360000, activo_total: 760000 })); await doc('cuentas/o_2024', cta('o', 2024)); await doc('cuentas/o_2025', cta('o', 2025, { patrimonio_neto: 210000, resultado_antes_impuestos: 13000, resultado_neto: 10000, tesoreria: 40000, existencias: 790000, deudas_lp: 800000, activo_total: 1110000 }));
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url); const [n, v] = c.cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: new URL(S.url).hostname, path: '/' }]);
  const foto = async (k) => { if (!DEST) return; await espera(300); await p.evaluate(() => document.querySelectorAll('.at-prueba,.tst,.toast').forEach((x) => x.remove())); await p.screenshot({ path: path.join(DEST, k + '.png'), fullPage: true }); };
  const abrir = async (id, sel) => { await p.goto('/portal.html'); await p.evaluate((x) => window.Atalaya.platform.ponerEmpresa(x), id); await p.goto('/tablero.html#futuros'); await p.waitForSelector(sel || '#fuG', { timeout: 20000 }); }, txt = async (s) => (await p.innerText(s)).replace(/\s+/g, ' ');
  const pon = async (sel, x) => { await p.$eval(sel, (e, y) => { e.value = y; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(x)); await espera(150); };
  await p.goto('/portal.html'); await espera(500);

  await T.paso('el grupo: cinco futuros, la gráfica, qué pesa y sociedad a sociedad; la que no tiene cuentas no se simula', async () => {
    await abrir('alc'); const t = await txt('#tbFut'); afirmar((await p.$$('.fu-e')).length === 5 && (await p.$$('#fuG polyline')).length === 5, 'cinco'); afirmar(/Muy favorable.*Favorable.*Si nada cambia.*Adverso.*Ruptura/.test(t) && /Alcor Parada\. Falta: sus cuentas/.test(t), t.slice(-900)); afirmar(!/NaN|undefined|Infinity/.test(t), 'cifra rota'); afirmar(/Es una hipótesis, no una previsión/.test(t), 'aviso'); await foto('1-grupo');
  });
  await T.paso('«Si nada cambia» no mueve nada; al mover una variable queda ajustado, se guarda y se puede volver', async () => {
    await p.click('[data-esc="igual"]'); await espera(150); afirmar(/Aquí no se mueve nada/.test(await txt('#tbFut')), 'neutro'); const a = await txt('[data-esc="igual"]'); await pon('[data-v="demanda"]', -40); const b = await txt('[data-esc="igual"]'); afirmar(a !== b && /ajustado/.test(b), a + ' | ' + b); await espera(1200); const g = await dato('futuros--alc'); afirmar(g.ajustes.igual.demanda === -40 && g.sel === 'igual', JSON.stringify(g));
    await abrir('alc'); afirmar(/ajustado/.test(await txt('[data-esc="igual"]')), 'se conserva'); await p.click('#fuRe'); await espera(200); afirmar(!/ajustado/.test(await txt('[data-esc="igual"]')), 'vuelve');
  });
  await T.paso('el mando VUCA cambia los cinco y la franja', async () => { const f = () => p.getAttribute('#fuG polygon', 'points'), a = await f(); await pon('[data-u="u"]', 10); afirmar(a !== await f(), 'franja'); await foto('2-vuca'); await pon('[data-u="u"]', 3); });
  await T.paso('el dinero de hoy, dicho por una persona, cambia el punto de partida y no toca las cuentas', async () => {
    await p.fill('[data-caja="o"]', '12.000'); await p.press('[data-caja="o"]', 'Tab'); await espera(1200); const g = await dato('futuros--alc'); afirmar(g.caja.o.v === 12000 && g.caja.o.quien && g.caja.o.fecha, JSON.stringify(g.caja)); const m = (await c.api('/mapa/alc')).body; afirmar(!JSON.stringify(m).includes('"tesoreria":12000'), 'no toca el mapa'); afirmar(await p.inputValue('[data-caja="o"]') === '12.000', 'se ve');
  });
  await T.paso('una sociedad sola; la vista de grupo también tiene sus futuros', async () => {
    await p.click('#tbFut .ft-ver [data-solo="o"]'); await espera(150); await p.click('[data-esc="ruptura"]'); await espera(150); afirmar(/En «Ruptura», a Alcor Obras se le acaba el dinero/.test(await txt('#tbFut h1')), await txt('#tbFut h1')); afirmar(/Para que el dinero llegue a los tres años/.test(await txt('#fuTope')), 'tope'); await foto('3-ruptura'); await abrir('grupo~alc'); afirmar(await p.getAttribute('.fu-pes [data-p="futuros"]', 'aria-pressed') === 'true' && await p.isHidden('#tbFoto'), 'pestaña'); await p.click('.fu-pes [data-p="foto"]'); afirmar(await p.isVisible('#tbFoto') && await p.isHidden('#tbFut'), 'vuelve a la foto');
  });
  await T.paso('dentro de una sociedad se abre la suya; sin cuentas, dice qué falta; la modelo es ficticia y no guarda en la cuenta', async () => {
    await abrir('obr'); afirmar(await p.getAttribute('#tbFut .ft-ver [data-solo="o"]', 'aria-pressed') === 'true', 'la suya'); await abrir('vacia', '#tbFut h1'); afirmar(/Todavía no se puede mirar hacia delante/.test(await txt('#tbFut')), 'vacía'); await abrir('modelo', '#tbFut h1'); const t = await txt('#tbFut'); afirmar(!/NaN|undefined/.test(t), t.slice(0, 500)); await foto('4-modelo'); if (await p.$('[data-esc="fav"]')) { await p.click('[data-esc="fav"]'); await espera(900); } afirmar((await c.api('/data/futuros--modelo')).body.data == null, 'modelo');
  });
  await T.paso('a 390 px nada se sale; sin errores de consola', async () => { await p.setViewportSize({ width: 390, height: 844 }); await abrir('alc'); await espera(300); const w = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(w <= 392, String(w)); await foto('5-movil'); const e = errores.filter((x) => !/Failed to load resource/.test(x)); afirmar(!e.length, e.slice(0, 3).join(' | ')); });
} finally { await nav.close(); await S.parar(); }
T.fin();
