// Atalaya · «Recomponer el mapa»: el reparto de socios sale de todos los movimientos, no de la última escritura (datos ficticios).
//  · Lectura nueva: constitución, venta parcial (solo nombra a dos), acta de titular real y aportación a una holding.
//  · Mapa leído con una versión anterior (sin movimientos): no se toca; con los movimientos cargados de un archivo, antes y
//    después, aplicar, repetir sin cambios, riesgos en su sociedad, fuera del grupo, familia y vuelta atrás.
// Uso: node pruebas/navegador/mapa-recomponer.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
import { arrancarIAEscrituras, pdfTexto, RELLENO } from '../util/escrituras-ficticias.mjs';
import * as CA from '../util/carpeta-anidada.mjs';

const CAPT = process.env.RECOMPONER_CAPTURAS || null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
const ANA = 'Ana Ruiz Prueba', LUIS = 'Luis Pons Prueba', ANA2 = 'Ana Belén Mora Prueba', AL = 'Alfa Ficticia, S.L.', HO = 'Holding Ficticia, S.L.';
const base = (o) => Object.assign({ administradores: [], riesgos: [], resumen: 'Prueba.' }, o);
const L = {
  '1 constitucion.pdf': base({ sociedad: AL, tipo: 'constitución', fecha: '2015-01-01', protocolo: '1', participaciones_despues: 100, socios_despues: [{ nombre: ANA, participaciones: 60, pct: 60 }, { nombre: LUIS, participaciones: 40, pct: 40 }], riesgos: [{ titulo: 'Riesgo de prueba', que: 'Prueba.', clase: 'incumplimiento', libro: 'LSC', articulo: '104', pagina: 1, nivel: 'ambar', tema: 'transmision', area: '' }] }),
  '2 venta.pdf': base({ sociedad: AL, tipo: 'compraventa de participaciones', fecha: '2018-01-01', protocolo: '2', socios_despues: [{ nombre: ANA2, participaciones: 10 }], socios_completo: false, movimientos: [{ tipo: 'transmisión', de: LUIS, a: ANA2, participaciones: 10, pagina: 1 }] }),
  '3 titular real.pdf': base({ sociedad: AL, tipo: 'acta de titular real', fecha: '2019-01-01', protocolo: '3', socios_despues: [{ nombre: ANA, pct: 100 }] }),
  '4 holding.pdf': base({ sociedad: HO, tipo: 'constitución', fecha: '2020-01-01', protocolo: '4', participaciones_despues: 10, socios_despues: [{ nombre: ANA, participaciones: 10, pct: 100 }], movimientos: [{ tipo: 'transmisión', sociedad: AL, de: ANA, a: HO, a_es_sociedad: true, participaciones: 60, pagina: 1 }] })
};
const IA = await arrancarIAEscrituras(L), S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '400' }), nav = await abrirNavegador(), T = pasos('Recomponer el mapa');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-rec-'));
const docs = async (p) => (await (await p.request.get('/api/mapa/principal')).json()).docs, V = (d, c) => Object.entries(d).filter(([k]) => k.startsWith(c)).map(([, v]) => v);
const reparto = (d, n) => Object.fromEntries((V(d, 'sociedades/').find((s) => s.nombre === n).socios || []).map((x) => [x.nombre, x.pct]));
const foto = async (p, n) => { if (CAPT) { await espera(300); await p.screenshot({ path: path.join(CAPT, n + '.png') }); } };
try {
  await T.paso('al leer: la venta parcial suma a los demás socios, el acta no cambia nada y la holding recibe lo aportado', async () => {
    const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url); await ctx.addInitScript(CA.CARPETA_FALSA);
    await ctx.addInitScript((a) => { window.__arbol = Object.assign({ nombre: 'Grupo Prueba' }, a); }, CA.enBase64({ archivos: Object.fromEntries(Object.keys(L).map((n) => ['Escrituras/' + n, pdfTexto([['ESCRITURA DE PRUEBA ' + n, ...RELLENO]])])) }));
    await alta(p, 'rec1@example.com', 'consultora'); await p.goto('/mapa.html'); await p.click('#vacioDesplegar'); await p.waitForSelector('#despEmpezar', { timeout: 30000 }); await p.click('#despEmpezar'); await p.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 }); await p.click('#colaCrear');
    await p.waitForFunction(() => window.A360.despliegue() === null && window.A360.estado().soc.length === 2 && (window.A360.estado().cfg || {}).recomposicion, null, { timeout: 60000 }); await espera(500);
    const d = await docs(p); igual(reparto(d, AL), { [HO]: 60, [LUIS]: 30, [ANA2]: 10 }, 'Alfa'); igual(reparto(d, HO), { [ANA]: 100 }, 'Holding');
    igual(V(d, 'personas/').filter((x) => x.familia).map((x) => x.completo), [ANA], 'familia'); igual(V(d, 'movimientos/').filter((m) => m.participaciones_despues || m.socios_despues).length, 0, 'los movimientos recomendados no se mezclan'); igual(V(d, 'reparto/').length, 4, 'repartos guardados');
    afirmar(errores.length === 0, errores.join('\n')); await ctx.close();
  });
  const { pagina: p, errores } = await nuevaPagina(nav, S.url); await alta(p, 'rec2@example.com', 'consultora');
  const poner = async (k, v) => afirmar((await p.request.put('/api/mapa/principal/d/' + k, { data: { v } })).ok(), 'no se guarda ' + k);
  const arriba = () => p.evaluate(() => [...document.querySelectorAll('#red .persona title')].map((t) => t.textContent.split(' · ')[0]));
  // Mapa de una versión anterior: cada escritura había sustituido a los socios
  const soc = (id, nombre, socios) => ({ id, nombre, corto: nombre.replace(/, S\.L\.$/, ''), documentada: true, socios }); const f = (nombre, pct) => ({ nombre, pct, tipo: 'familia', ref: 'p-' + nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, '-') });
  await poner('sociedades/a', soc('a', AL, [f(ANA2, null)])); await poner('sociedades/h', soc('h', HO, [f(ANA, 100)])); await poner('sociedades/z', soc('z', 'Ajena Ficticia, S.L.', [f('Zoe Vila Prueba', 100)]));
  for (const n of [ANA, ANA2, 'Zoe Vila Prueba']) await poner('personas/' + f(n).ref, { id: f(n).ref, nombre: n.split(' ')[0], completo: n, familia: true });
  for (const [i, [n, r]] of Object.entries(L).entries()) await poner('escrituras/e' + i, { soc: r.sociedad === AL ? 'a' : 'h', nombre: n, fecha: r.fecha, protocolo: r.protocolo, tipo: r.tipo }); await poner('escrituras/e9', { soc: 'z', nombre: 'zoe.pdf', fecha: '2021-01-01', protocolo: '9' });
  await poner('riesgos/r1', { id: 'r1', soc: 'a', titulo: 'Riesgo de prueba', estado: 'abierto', nivel: 'ambar' });
  const J = path.join(TMP, 'movimientos.json'); fs.writeFileSync(J, JSON.stringify({ opciones: { declarados: [{ sociedad: AL, nombre: 'Acta de junta', socios: [{ nombre: LUIS, pct: 90 }] }] }, lecturas: [...Object.entries(L).map(([n, r], i) => Object.assign({ id: 'x' + i, nombre: n }, r)), { id: 'x9', nombre: 'zoe', sociedad: 'Ajena Ficticia, S.L.', tipo: 'constitución', fecha: '2021-01-01', protocolo: '9', denominacion_nueva: 'Ajena Renombrada, S.L.', participaciones_despues: 5, socios_despues: [{ nombre: 'Zoe Vila Prueba', participaciones: 5 }] }] }));
  await T.paso('escrituras leídas con una versión anterior: lo dice (el acta de titular real no cuenta: no mueve socios) y no toca nada', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#btnRecomponer', { timeout: 20000 }); await p.waitForSelector('#red .nodo', { state: 'attached' }); igual(await arriba(), [ANA2], 'sin cabecera elegida se toma la primera sociedad: arriba, solo su socia, no las tres personas'); await p.click('#btnRecomponer'); await p.waitForSelector('#recFalta');
    afirmar(/4 escrituras se leyeron con una versión anterior/.test(await p.textContent('#recFalta')), await p.textContent('#recFalta')); afirmar(await p.locator('#recAplicar').count() === 0 && /Falta un paso/.test(await p.textContent('#recPrimero')), 'debe decir qué falta y no dejar aplicar');
  });
  await T.paso('con los movimientos cargados: enseña el antes y el después y no escribe hasta confirmar', async () => {
    await p.setInputFiles('#recArchivo', J); await p.waitForSelector('#recTabla [data-cambia="1"]', { timeout: 15000 }); const t = await p.textContent('#recTabla'); afirmar(/Alfa.*Holding Ficticia, S\.L\. 60 %/.test(t) && /Fuera del grupo/.test(t) && /Ajena Renombrada/.test(t), t); await foto(p, 'antes-despues');
    afirmar(/Lo declarado no coincide/.test(await p.textContent('#recAvisos')), 'falta el aviso del acta de junta'); igual(reparto(await docs(p), AL), { [ANA2]: null }, 'aún no debe cambiar');
  });
  await T.paso('aplicar: reparto, familia, nombre actual y fuera del grupo; el riesgo sigue en su sociedad', async () => {
    await p.click('#recAplicar'); await p.waitForFunction(() => !document.querySelector('#dlg').open, null, { timeout: 15000 }); await espera(500); const d = await docs(p);
    igual(reparto(d, AL), { [HO]: 60, [LUIS]: 30, [ANA2]: 10 }); igual(V(d, 'personas/').map((x) => x.completo), [ANA], 'personas'); igual(d['sociedades/z'].nombre, 'Ajena Renombrada, S.L.'); igual(d['sociedades/z'].fuera_grupo, true); igual(d['riesgos/r1'].soc, 'a');
    igual(await p.locator('#red .nodo').count(), 2, 'sociedades dibujadas'); igual(await arriba(), [ANA], 'los demás socios no se dibujan arriba');
    const alto = await p.evaluate(() => { const y = (e) => e.getBoundingClientRect().top, n = [...document.querySelectorAll('#red .nodo')], de = (t) => y(n.find((e) => e.textContent.includes(t))); return [y(document.querySelector('#red .persona')), de('Holding'), de('Alfa')]; }); afirmar(alto[0] < alto[1] && alto[1] < alto[2], 'familia, cabecera y participada, de arriba abajo: ' + alto);
    await p.locator('#red .nodo', { hasText: 'Alfa' }).click(); await p.waitForFunction((n) => document.body.innerText.includes(n), LUIS, { timeout: 5000 }); igual(await p.locator('#fueraGrupo [data-fuera]').count(), 1, 'fuera del grupo'); await foto(p, 'mapa');
  });
  await T.paso('repetir no cambia nada; marcar a otra persona como familia vuelve a calcular', async () => {
    await p.click('#btnRecomponer'); await p.waitForSelector('#recResumen'); afirmar(/^0 sociedades cambian/.test(await p.textContent('#recResumen')), await p.textContent('#recResumen'));
    await p.click('#recFamilia summary'); await p.check(`[data-fam="${LUIS}"]`); await espera(200); afirmar(/\(2\)/.test(await p.textContent('#recFamilia summary')), await p.textContent('#recFamilia summary'));
  });
  await T.paso('volver al mapa anterior recupera los socios que había', async () => {
    p.once('dialog', (x) => x.accept()); await p.click('#recVolver'); await p.waitForFunction(() => !document.querySelector('#dlg').open, null, { timeout: 15000 }); igual(reparto(await docs(p), AL), { [ANA2]: null });
  });
  await T.paso('390 px: el diálogo no se desborda', async () => { await p.setViewportSize({ width: 390, height: 844 }); await p.click('#btnRecomponer'); await p.waitForSelector('#recPanel'); const w = await p.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('#dlg').scrollWidth - document.querySelector('#dlg').clientWidth]); afirmar(w[0] <= 390 && w[1] <= 1, String(w)); });
  await T.paso('sin errores de consola', async () => afirmar(!errores.length, errores.join('\n')));
} finally { await nav.close(); await S.parar(); await IA.cerrar(); fs.rmSync(TMP, { recursive: true, force: true }); }
T.fin();
