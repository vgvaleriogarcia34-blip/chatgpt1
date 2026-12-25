// Atalaya · de la carpeta a la previsión: una carpeta de grupo ficticia (dos sociedades con sus escrituras, modelos 200 de tres
// años dentro de la carpeta de cada sociedad, cuentas del Registro, un balance a septiembre y un PDF vacío) → «Desplegar la
// estructura» → mapa creado → cuentas de cada sociedad sin IA → Rumbo con la tendencia. También: el panel «Carpeta de la
// empresa» no mezcla las cuentas de varias sociedades en el simulador. Uso: node pruebas/navegador/carpeta-prevision.mjs
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
import { arrancarIAEscrituras, pdfTexto } from '../util/escrituras-ficticias.mjs';
import * as CA from '../util/carpeta-anidada.mjs';
import { hojas200, hojasRegistro, pdf } from '../util/cuentas-ficticias.mjs';

const CAPT = process.env.PREVISION_CAPTURAS || null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const igual = (a, b, m) => afirmar(JSON.stringify(a) === JSON.stringify(b), `${m || 'valor'}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
const S1 = { nif: 'B00000018', nombre: 'ALMENDRO PATRIMONIAL PRUEBA, S.L.' }, S2 = { nif: 'B00000026', nombre: 'BS NUEVO NOMBRE FICTICIO, S.L.' };
const v1 = { 2023: [1000000, 200000], 2024: [1100000, 150000], 2025: [1200000, 100000] }, v2 = { 2023: [500000, 50000], 2024: [520000, 52000], 2025: [540000, 54000] };
const m200 = (s, anio, v) => pdf(hojas200(Object.assign({ anio, v: { ventas: v[0], activo: 900000, pn: 400000, caja: v[1], res: 50000 } }, s)));
const [E1, E2] = [CA.ESCRITURAS[0], CA.ESCRITURAS[4]];
const F = {
  'Almendro Patrimonial Prueba SL/1.- CONSTITUCION.pdf': pdfTexto(E1[1]), 'Almendro Patrimonial Prueba SL/IS 200 AP 2025.pdf': m200(S1, 2025, v1[2025]), 'Almendro Patrimonial Prueba SL/200  IS 2024 AP.pdf': m200(S1, 2024, v1[2024]), 'Almendro Patrimonial Prueba SL/200 2023 AP.pdf': m200(S1, 2023, v1[2023]),
  'Brezo Servicios Prueba SL/2.- CONSTITUCION BREZO.pdf': pdfTexto(E2[1]), 'Brezo Servicios Prueba SL/IS 200 BS.pdf': m200(S2, 2025, v2[2025]), 'Brezo Servicios Prueba SL/200 2023 BS.pdf': m200(S2, 2023, v2[2023]),
  // El año 2024 de Brezo sale de las cuentas del Registro de 2025 (columna del año anterior), con otro resultado en 2025
  'Balances/BS/BS CCAA 2025 - Balance y PyG.pdf': pdf(hojasRegistro(Object.assign({ anio: 2025, v: { ventas: [540000, 520000], activo: [900000, 880000], pn: [400000, 390000], caja: [54000, 52000], res: [49000, 48000] } }, S2))),
  'Balances/BS/BS CCAA 2025 - Memoria.pdf': pdfTexto([['MEMORIA DE PRUEBA']]), 'Balances/AP/Balance a 30.09.26 AP.pdf': pdfTexto([['BALANCE DE PRUEBA A 30 DE SEPTIEMBRE', ...Array(20).fill('Linea de prueba del balance provisional, sin valor.')]]), 'Balances/BS/Balance a 30.09.26 BS.pdf': Buffer.alloc(0)
};
const IA = await arrancarIAEscrituras({ '1.- CONSTITUCION.pdf': E1[2], '2.- CONSTITUCION BREZO.pdf': E2[2] });
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '400' }), nav = await abrirNavegador(), T = pasos('De la carpeta a la previsión');
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url);
  await ctx.addInitScript(CA.CARPETA_FALSA); await ctx.addInitScript((a) => { if (!Object.keys((window.__arbol || {}).archivos || {}).length) window.__arbol = Object.assign({ nombre: 'Grupo Prueba' }, a); }, CA.enBase64({ archivos: F }));
  const foto = async (n) => { if (CAPT) { await espera(300); await p.screenshot({ path: path.join(CAPT, n + '.png'), fullPage: !(await p.locator('dialog[open]').count()) }); } };
  const docs = async () => (await (await p.request.get('/api/mapa/principal')).json()).docs;
  await alta(p, 'prevision@example.com', 'consultora');
  await T.paso('la carpeta: 2 escrituras (ningún modelo 200 entre ellas), 6 archivos de cuentas y el PDF vacío, dicho', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#vacioDesplegar', { timeout: 20000 }); await p.click('#vacioDesplegar'); await p.waitForSelector('#despEmpezar', { timeout: 30000 });
    const C = await p.evaluate(() => window.A360.cola()); igual(C.filter((x) => x.tipo === 'escritura').length, 2, 'escrituras'); igual(C.filter((x) => x.tipo === 'cuentas').length, 7, 'cuentas');
    afirmar(/2 escrituras por leer/.test(await p.textContent('#despResumen')), await p.textContent('#despResumen'));
    const R = (await docs())['config/carpeta'].resultado; afirmar(R.sin_leer.some((x) => /30\.09\.26 BS.*vacío \(0 bytes\)/.test(x)), JSON.stringify(R.sin_leer)); await foto('1-desplegar');
  });
  await T.paso('mapa creado y, a continuación, las cuentas de cada sociedad leídas sin IA', async () => {
    await p.click('#despEmpezar'); await p.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 }); await p.click('#colaCrear');
    await p.waitForSelector('#cuGuardar:not([disabled])', { timeout: 60000 }); const antes = IA.peticiones.filter((x) => /Extrae del documento las cuentas anuales/.test(x.texto)).length; igual(antes, 0, 'consultas de IA para cuentas');
    igual(await p.locator('#cuTabla [data-cu]').count(), 6, 'ejercicios'); igual(await p.textContent('.cu-doc span'), '200 2023 AP.pdf', 'documento de origen');
    afirmar(/BS NUEVO NOMBRE FICTICIO.*por la carpeta/.test(await p.textContent('#cuTabla')), 'no dice que la sociedad sale de la carpeta');
    afirmar(/6 leídos sin IA · 1 sin leer/.test(await p.textContent('#cuResumen')), await p.textContent('#cuResumen')); await foto('2-cuentas');
    await p.click('#cuGuardar'); await p.waitForFunction(() => !document.querySelector('#cuGuardar'), null, { timeout: 20000 });
    const d = await docs(), c = Object.entries(d).filter(([k]) => k.startsWith('cuentas/')).map(([, v]) => v), soc = Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('sociedades/')).map(([k, v]) => [k.split('/')[1], v.nombre]));
    igual(c.map((x) => [soc[x.soc].slice(0, 5), x.ejercicio, x.cifra_negocios, x.tesoreria]).sort(), [['Almen', 2023, 1000000, 200000], ['Almen', 2024, 1100000, 150000], ['Almen', 2025, 1200000, 100000], ['Brezo', 2023, 500000, 50000], ['Brezo', 2024, 520000, 52000], ['Brezo', 2025, 540000, 54000]]);
  });
  await T.paso('volver a actualizar la carpeta no repite lo ya guardado', async () => {
    await p.reload(); await p.waitForSelector('#btnCarpetaAct:not([hidden])', { timeout: 20000 }); await p.click('#btnCarpetaAct'); await p.waitForFunction(() => window.A360.cola().filter((x) => x.tipo === 'cuentas').length > 0, null, { timeout: 20000 });
    igual(await p.evaluate(() => window.A360.cola().map((x) => x.nombre)), ['Balance a 30.09.26 AP.pdf']);
  });
  await T.paso('un modelo 200 que una versión anterior registró como escritura (o cargó en el simulador) vuelve a entrar como cuentas', async () => {
    const L = Object.entries(await docs()).filter(([k, v]) => k.startsWith('archivos/') && /200/.test(v.ruta)); igual(L.length, 5, 'registrados');
    for (const [i, [k, v]] of L.slice(0, 2).entries()) afirmar((await p.request.put('/api/mapa/principal/d/' + k, { data: { v: Object.assign({}, v, i ? { destino: 'cuentas', mundo: 'estrategia', origen: 'empresa' } : { destino: 'escritura' }) } })).ok(), 'registro');
    await p.reload(); await p.waitForSelector('#btnCarpetaAct:not([hidden])', { timeout: 20000 }); await p.click('#btnCarpetaAct'); await p.waitForFunction(() => window.A360.cola().length >= 1, null, { timeout: 20000 }); await espera(500);
    igual((await p.evaluate(() => window.A360.cola().map((x) => x.tipo + ' ' + x.nombre))).sort(), ['cuentas Balance a 30.09.26 AP.pdf', ...L.slice(0, 2).map(([, v]) => 'cuentas ' + v.ruta.split('/').pop())].sort());
  });
  await T.paso('Rumbo: tendencia de cada sociedad y del conjunto con esas mismas cuentas', async () => {
    await p.goto('/rumbo.html#cuentas'); await p.waitForSelector('#rbQuien', { timeout: 20000 }); const op = await p.locator('#rbQuien option').allTextContents(); igual(op.length, 3, op.join('|')); afirmar(/Suma de 2 sociedades · 3 ejercicios/.test(op[0]), op[0]);
    const t = await p.textContent('#rbMain'); afirmar(/1\.740\.000/.test(t) && /no es un consolidado/.test(t), t.slice(0, 600)); await foto('3-rumbo-suma');
    await p.selectOption('#rbQuien', { index: 1 }); const u = await p.textContent('#rbMain'); afirmar(/1\.300\.000/.test(u) && /Caja a cierre de año/.test(u), u.slice(0, 700)); await foto('4-rumbo-sociedad');
  });
  await T.paso('panel «Carpeta de la empresa»: las cuentas de varias sociedades no entran en el simulador', async () => {
    const r = await p.evaluate(async () => { const s = document.createElement('script'); if (!window.AtalayaCarpeta) { s.src = 'js/carpeta.js'; document.head.append(s); await new Promise((ok) => { s.onload = ok; }); } const e = document.createElement('script'); if (!Atalaya.carpetaEmpresa) { e.src = 'js/carpeta-empresa.js'; document.head.append(e); await new Promise((ok) => { e.onload = ok; }); }
      const C = Atalaya.carpetaEmpresa, L = [['Uno Prueba SL/IS 200 2024.pdf', 'a'], ['Dos Prueba SL/IS 200 2024.pdf', 'b']].map(([ruta, x]) => ({ ruta, file: new File([x], ruta.split('/').pop()) })); const plan = await C.preparar('principal', L); const x = await C.ejecutar(plan, {}); return x.filas.map((f) => [f.d, f.pend, f.txt]); });
    igual(r.length, 2); afirmar(r.every((x) => x[0] === 'cuentas' && x[1] && /Mapa societario/.test(x[2])), JSON.stringify(r)); const sim = await (await p.request.get('/api/data/simulador')).json(); afirmar(!sim.data || !sim.data.historico || sim.data.historico.ejemplo !== false, 'ha tocado el simulador');
  });
  await T.paso('390 px: la vista de cuentas y el Rumbo no se desbordan', async () => {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto('/rumbo.html#cuentas'); await p.waitForSelector('#rbQuien', { timeout: 20000 }); let w = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(w <= 390, 'rumbo ' + w); await foto('5-rumbo-390');
  });
  await T.paso('sin errores de consola', async () => afirmar(!errores.length, errores.join('\n')));
} finally { await nav.close(); await S.parar(); await IA.cerrar(); }
T.fin();
