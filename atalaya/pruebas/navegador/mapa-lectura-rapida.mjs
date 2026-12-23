// Atalaya · prueba en el navegador de la rapidez de «Leer todas» en el Mapa societario (servidor real + IA simulada con una
// espera por consulta parecida a la real, datos inventados).
// 8 escrituras: 3 escaneadas largas (60, 70 y 80 páginas) y 5 con texto. Se mide el tiempo de «Leer todas» hasta que
// todas quedan leídas, cuántas consultas van a la vez (de varias escrituras y de partes de una misma escritura) y que cada
// parte va a la IA una sola vez con sus números de página reales. Con MEDIR=1 solo imprime las cifras (sirve para medir
// una versión anterior sin sus comprobaciones).
// Uso: node pruebas/navegador/mapa-lectura-rapida.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const MEDIR = process.env.MEDIR === '1';
const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-rapida-'));
const SOC = (i) => `Rapida ${i} Prueba, S.L.`;
// Espera de la IA simulada por consulta: 1,5 s más 0,12 s por página en imagen (una parte de 20 páginas, 3,9 s)
const ESPERA = (pet) => (pet.escritura ? 1500 + 120 * pet.imagenes : 150);
const ESCANEADAS = [['rapida-escaneada-60.pdf', 60], ['rapida-escaneada-70.pdf', 70], ['rapida-escaneada-80.pdf', 80]];
const TEXTOS = [8, 10, 12, 15, 20].map((n, i) => [`rapida-texto-${i + 1}.pdf`, n]);
const tabla = { __espera: ESPERA };
const lectura = (i, fecha) => ({ parte }) => ({ sociedad: SOC(i), tipo: i === 1 ? 'constitución' : 'ampliación', fecha, protocolo: `${i}/20${10 + i}`,
  socios_despues: [{ nombre: `Ana Rapida ${i} Prueba`, pct: 60, pagina: parte ? parte.desde : 1 }, { nombre: `Luis Rapida ${i} Prueba`, pct: 40, pagina: parte ? parte.desde : 1 }],
  riesgos: [{ titulo: `Hallazgo de la página ${parte ? parte.hasta : 1}`, que: 'Prueba.', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: parte ? parte.hasta : 1, nivel: 'ambar', tema: 'otro' }], resumen: 'Escritura de prueba.' });
let i = 0;
for (const [n, pags] of ESCANEADAS) { fs.writeFileSync(path.join(DIR, n), pdfEscaneado(pags)); tabla[n] = lectura(++i, `20${10 + i}-01-0${i}`); }
for (const [n, pags] of TEXTOS) { fs.writeFileSync(path.join(DIR, n), pdfTexto(Array.from({ length: pags }, (_, k) => [`PAGINA ${k + 1} DE LA ESCRITURA DE RAPIDA ${i + 1} PRUEBA, S.L.`, ...RELLENO, ...RELLENO, ...RELLENO]))); tabla[n] = lectura(++i, `20${10 + i}-02-0${i % 9 + 1}`); }
const rutas = [...ESCANEADAS, ...TEXTOS].map(([n]) => path.join(DIR, n));

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · lectura rápida (varias escrituras a la vez)');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
// Cuántas consultas de escritura había a la vez como mucho (y de cuántas escrituras distintas)
function aLaVez(L) {
  let max = 0, maxArch = 0;
  for (const x of L) { const ya = L.filter((y) => y.t0 <= x.t0 && (y.t1 == null || y.t1 > x.t0)); max = Math.max(max, ya.length); maxArch = Math.max(maxArch, new Set(ya.map((y) => y.archivo)).size); }
  return { max, maxArch };
}
let medida = null;
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'lectura-rapida@example.com', 'profesional');
  await p.goto('/mapa.html');
  await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
  await p.fill('#vacioGrupo', 'Grupo Rapida (prueba)');
  await p.click('#vacioGrupoGuardar');
  await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Rapida'), null, { timeout: 10000 });

  await T.paso('ocho escrituras (tres escaneadas de 60 a 80 páginas): «Leer todas» y medida del tiempo', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles(rutas);
    await p.waitForSelector('#dlgCola[open]');
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 8, null, { timeout: 120000 });
    const t0 = Date.now();
    // Cada 15 s, en qué punto está (para ver dónde se atasca si no termina)
    const vigia = setInterval(async () => { try { const c = await p.evaluate(() => window.A360.cola().map((x) => x.estado + (x.error ? ':' + x.error.slice(0, 80) : '')).join(', ')); console.log(`  … ${Math.round((Date.now() - t0) / 1000)} s · ${IA.peticiones.filter((x) => x.escritura).length} consultas · ${c}`); } catch (e) { /* cerrando */ } }, 15000);
    await p.click('#colaEmpezar');
    if (!MEDIR) {
      // Mientras lee: varias escrituras a la vez y el progreso en partes
      await p.waitForFunction(() => /^Leyendo [2-9] escrituras a la vez · \d+ de 8 leídas · \d+ de 16 partes$/.test((document.querySelector('#colaProgresoTxt') || {}).textContent || ''), null, { timeout: 30000 });
      // Y las partes de una misma escritura, a la vez, con sus páginas
      await p.waitForFunction(() => /«rapida-escaneada-\d+\.pdf»: leyendo a la vez las páginas \d+–\d+(, \d+–\d+)* y \d+–\d+ de \d+ · \d de [34] partes leídas/.test((document.querySelector('#colaProgresoPag') || {}).textContent || ''), null, { timeout: 30000 });
      await capt(p, 'lectura-1-varias-a-la-vez.png');
    }
    await p.waitForFunction(() => { const c = window.A360.cola(); return c.length === 8 && c.every((x) => x.estado === 'propuesta'); }, null, { timeout: 600000 });
    clearInterval(vigia);
    const ms = Date.now() - t0, L = IA.peticiones.filter((x) => x.escritura), v = aLaVez(L);
    const secuencial = L.reduce((a, x) => a + ESPERA(x), 0);
    medida = { ms, consultas: L.length, imagenes: L.reduce((a, x) => a + x.imagenes, 0), maxALaVez: v.max, maxEscriturasALaVez: v.maxArch, sumaEsperasIA: secuencial };
    console.log('MEDIDA ' + JSON.stringify(medida));
  });

  if (!MEDIR) {
    await T.paso('cada parte una sola vez, con sus páginas reales, y todas las imágenes', async () => {
      const L = IA.peticiones.filter((x) => x.escritura);
      afirmar(L.length === 16, 'consultas: ' + L.length);
      for (const [n, pags] of ESCANEADAS) {
        const P = L.filter((x) => x.archivo === n), partes = Math.ceil(pags / 20);
        afirmar(P.length === partes && new Set(P.map((x) => x.parte.k)).size === partes, `${n}: partes ${P.map((x) => x.parte && x.parte.k).join()}`);
        afirmar(P.reduce((a, x) => a + x.imagenes, 0) === pags, `${n}: imágenes ${P.map((x) => x.imagenes).join('+')}`);
        afirmar(P.every((x) => x.parte.desde === (x.parte.k - 1) * 20 + 1 && x.parte.total === pags && !/LEÍDO HASTA AHORA/.test(x.texto)), `${n}: partes independientes con sus páginas`);
      }
    });
    await T.paso('varias escrituras a la vez y partes de una misma escritura a la vez, sin pasar del tope de consultas simultáneas', async () => {
      const L = IA.peticiones.filter((x) => x.escritura), v = aLaVez(L);
      afirmar(v.maxArch >= 2, 'escrituras a la vez: ' + v.maxArch);
      afirmar(v.max <= 4, 'consultas a la vez por encima del tope (4): ' + v.max);
      const una = L.filter((x) => x.archivo === ESCANEADAS[2][0]);
      afirmar(una.some((x) => una.some((y) => y !== x && y.t0 < x.t1 && x.t0 < y.t1)), 'las partes de la escaneada de 80 páginas no se han leído a la vez');
    });
    await T.paso('más rápido: menos de la mitad de lo que tardaría leyendo una consulta tras otra (sin contar el dibujo de las páginas)', async () => {
      afirmar(medida.ms < medida.sumaEsperasIA * 0.6, `tardó ${medida.ms} ms; la suma de las esperas de la IA es ${medida.sumaEsperasIA} ms`);
    });
    await T.paso('propuestas completas: el hallazgo de la última página de cada escaneada llega', async () => {
      const d = (await (await p.request.get('/api/mapa/principal')).json()).docs;
      for (const [n, pags] of ESCANEADAS) {
        const g = Object.values(d).find((v) => v && v.nombre === n && /^lectura-/.test(v.id || ''));
        afirmar(g && g.estado === 'propuesta' && (g.r.riesgos || []).some((x) => x.pagina === pags) && (g.r.riesgos || []).length === Math.ceil(pags / 20), `${n}: ` + JSON.stringify(g && g.r && g.r.riesgos));
      }
      // Al terminar se abre solo el borrador del mapa, una vez
      await p.waitForSelector('#colaBorResumen', { timeout: 30000 });
      await p.waitForTimeout(500);
      await capt(p, 'lectura-2-leidas.png');
    });
    await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
  }
} finally {
  T.fin();
  await nav.close(); await S.parar(); await IA.cerrar();
  fs.rmSync(DIR, { recursive: true, force: true });
}
