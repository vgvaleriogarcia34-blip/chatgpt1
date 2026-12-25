// Atalaya · prueba en el navegador de una carpeta de grupo con subcarpetas a varios niveles (servidor real + IA simulada,
// datos inventados; ver pruebas/util/carpeta-anidada.mjs). Comprueba:
//  · Recorrido completo por los dos caminos del navegador (File System Access y <input webkitdirectory>) y al soltar la
//    carpeta en la página: cada archivo de cada subcarpeta aparece una sola vez (cola, otros mundos, sin usar o copia) y el
//    resumen dice lo revisado («Revisadas N carpetas y M archivos · …»).
//  · Reparto por la ruta: «Cuentas/2022.pdf» no va a la cola de escrituras; «Notaría/Actas/Acta junta 2015.pdf» sí.
//  · Copias por contenido: la copia idéntica de otra carpeta se apunta como copia y no se vuelve a leer; dos archivos que se
//    llaman igual en carpetas distintas son dos escrituras en el mapa (una por ruta).
//  · Segunda comprobación: sin cambios, nada; un archivo nuevo a cuatro niveles, solo ese. Un archivo que no se puede leer
//    (solo en la nube) no para el recorrido y se dice.
//  · «Desplegar la estructura desde la carpeta»: un botón → recorrido → una confirmación con lo que costará → lectura →
//    borrador → «Crear el mapa» → se abre el mapa con 3 sociedades y 8 escrituras y la gestión interna preparada.
//  · Pausa por cuota de IA (429) a mitad, se cierra la página y se pulsa otra vez: solo se lee lo que faltaba y el mapa
//    queda igual que sin la pausa (nada duplicado).
// Uso: node pruebas/navegador/mapa-carpetas-anidadas.mjs [carpeta de capturas]  (CARPETAS_CAPTURAS también vale)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';
import * as CA from '../util/carpeta-anidada.mjs';

const CAPT = process.argv[2] || process.env.CARPETAS_CAPTURAS || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const A = CA.arbol(), A2 = CA.arbol({ nueva: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-anidada-')), RAIZ = path.join(DIR, 'Grupo Prueba');
CA.escribir(RAIZ, A);
const VISIBLES = Object.keys(A.archivos).filter((r) => !r.split('/').some((x) => x.startsWith('.')));
const DEEDS = [...CA.ESCRITURAS.map(([r]) => r), CA.FOTO];
const ARBOL_FSA = 'Revisadas 21 carpetas y 13 archivos · 8 escrituras · 2 cuentas · 1 conversación · 1 copia repetida · 1 sin usar (archivo comprimido: descomprímalo en la carpeta) · 2 ocultos del sistema sin mirar';

const IA = await arrancarIAEscrituras(Object.assign({ __espera: 60 }, CA.arbol({ sinSociedad: true }).tabla, A2.tabla));
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '400' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · carpetas dentro de carpetas');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const docs = async (p) => (await (await p.request.get('/api/mapa/principal')).json()).docs;
const V = (d, pre) => Object.entries(d).filter(([k]) => k.startsWith(pre)).map(([, v]) => v);
const cola = (p) => p.evaluate(() => window.A360.cola());
const lecturas = () => IA.peticiones.filter((x) => x.escritura);
const sinScroll = async (p, donde) => {
  const r = await p.evaluate(() => { const out = [[document.documentElement.scrollWidth, innerWidth, 'página']]; for (const d of document.querySelectorAll('dialog[open]')) out.push([d.scrollWidth, d.clientWidth, (d.id || 'dialog') + ' por dentro']); return out; });
  for (const [a, b, q] of r) afirmar(a <= b + 1, `${donde} · ${q}: ancho ${a} > ${b}`);
};
async function pagina(correo, plan, o = {}) {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url, o.movil ? { viewport: { width: 390, height: 844 } } : {});
  if (o.sinFSA) await ctx.addInitScript(() => { delete window.showDirectoryPicker; delete Window.prototype.showDirectoryPicker; });
  else { await ctx.addInitScript(CA.CARPETA_FALSA); await ctx.addInitScript((a) => { if (!window.__arbol || !Object.keys(window.__arbol.archivos || {}).length) window.__arbol = Object.assign({ nombre: 'Grupo Prueba' }, a); }, CA.enBase64(o.arbol || A)); }
  await p.addInitScript(() => { window.A360_ESPERAS_RED = [60, 120, 240]; window.A360_ESPERA_SERVIDOR = 1500; window.A360_ESPERAS_IA = [60, 120]; });
  if (correo) await alta(p, correo, plan);
  await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
  return { p, ctx, errores };
}
// Cada archivo visible de la carpeta, exactamente una vez: en la cola, para otros mundos, no reconocido o copia
async function cuadra(p, donde, esperadas = VISIBLES) {
  const C = await cola(p), R = ((await docs(p))['config/carpeta'] || {}).resultado || {};
  const quita = (x) => x.replace(/ \((igual que .*|[^()]*)\)$/, '');
  const todas = [...C.map((x) => x.ruta), ...(R.otros || []).map(quita), ...(R.no_reconocidos || []), ...(R.copias || []).map(quita)];
  const rep = todas.filter((r, i) => todas.indexOf(r) !== i), faltan = esperadas.filter((r) => !todas.includes(r)), sobran = todas.filter((r) => !esperadas.includes(r));
  afirmar(!rep.length && !faltan.length && !sobran.length, `${donde}: repetidas ${JSON.stringify(rep)} · faltan ${JSON.stringify(faltan)} · sobran ${JSON.stringify(sobran)}`);
  return { C, R };
}
async function leerYCrear(p) {
  await p.waitForFunction(() => window.A360.cola().filter((x) => x.estado === 'pendiente').length >= 1 && !window.A360.cola().some((x) => x.estado === 'preparando'), null, { timeout: 30000 });
  await p.click('#colaEmpezar');
  await p.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 });
  await p.click('#colaCrear');
  await p.waitForSelector('#lineasVerMapa', { timeout: 60000 });
}
// Lo que tiene que ser igual en el mapa con o sin pausa
async function huellaMapa(p) {
  const d = await docs(p);
  return JSON.stringify({
    sociedades: V(d, 'sociedades/').map((s) => `${s.nombre}|${(s.socios || []).map((x) => x.nombre + ' ' + x.pct).sort().join(',')}|${s.admin || ''}`).sort(),
    escrituras: V(d, 'escrituras/').map((e) => `${e.ruta}|${e.tipo}|${e.fecha}|${((e.paginas || {}).ok || []).length}`).sort(),
    riesgos: V(d, 'riesgos/').map((x) => x.titulo).sort(), notas: V(d, 'notas/').map((x) => x.titulo).sort(),
    docsoc: V(d, 'docsoc/').length, markdown: Object.keys(d).filter((k) => k.startsWith('markdown/')).length,
    paginas: Object.keys(d).filter((k) => k.startsWith('paginas/')).length, faltantes: V(d, 'faltantes/').map((x) => x.documento).sort()
  }, null, 1);
}
function unaPorRuta(d, donde) {
  const E = V(d, 'escrituras/'), rutas = E.map((e) => e.ruta);
  afirmar(E.length === DEEDS.length && DEEDS.every((r) => rutas.filter((x) => x === r).length === 1), `${donde}: escrituras por ruta ${JSON.stringify(rutas)}`);
  const nombres = E.filter((e) => /^escritura/.test(e.nombre)).map((e) => e.nombre);
  afirmar(new Set(nombres).size === 2, 'los dos «escritura.pdf» deben verse con nombres distintos: ' + nombres.join(', '));
}

let huellaSinPausa = null;
try {
  // ---------- File System Access: recorrido, reparto por ruta, copias, segunda comprobación ----------
  const { p, errores } = await pagina('anidada-fsa@example.com', 'consultora');
  await T.paso('reparto por la ruta: la carpeta decide lo que el nombre deja dudoso; manda el nombre', async () => {
    const r = await p.evaluate(() => { const C = window.Atalaya.carpetaEmpresa; return ['Sociedad X/Escrituras/2019.pdf', 'Sociedad X/Cuentas/2019.pdf', 'Cuentas/Escritura de poder.pdf', 'Notaria/Actas/Acta 3.pdf', 'Cuentas/foto.JPG', 'Escaneos/pagina 1.JPG', 'Reuniones/notas.txt', 'Contabilidad/Balance y cuentas 2025.csv', 'Cierre compraventa/firmado.pdf', 'Ventas/escaneo.jpg', 'Escrituras/Clientes/acuerdo.pdf', 'Personal/2019.pdf'].map((x) => C.clasificarNombre(x)); });
    afirmar(JSON.stringify(r) === JSON.stringify(['escritura', 'cuentas', 'escritura', 'escritura', null, 'escritura', 'transcripcion', 'cuentas', 'dudoso', 'escritura', 'escritura', 'dudoso']), 'clasificación: ' + JSON.stringify(r));
  });
  await T.paso('File System Access: toda la carpeta, cinco niveles, cada archivo una vez; resumen de lo revisado', async () => {
    await p.click('#vacioCarpeta'); await p.click('#carpetaLocal');
    await p.waitForSelector('#dlgCola[open] #colaArbol', { timeout: 20000 });
    afirmar((await p.textContent('#colaArbol')) === ARBOL_FSA, 'resumen: ' + (await p.textContent('#colaArbol')));
    afirmar((await p.textContent('#colaOrigen')).startsWith('Carpeta «Grupo Prueba»: 8 nuevos · 0 modificados · 0 sin cambios · 1 no reconocido · 3 para otros mundos · 1 copia repetida.'), 'origen: ' + (await p.textContent('#colaOrigen')));
    const { C, R } = await cuadra(p, 'File System Access');
    afirmar(C.length === 8 && DEEDS.every((r) => C.some((x) => x.ruta === r)), 'cola: ' + JSON.stringify(C.map((x) => x.ruta)));
    afirmar(!C.some((x) => x.ruta === CA.CUENTAS_PDF) && R.otros.some((x) => x.startsWith(CA.CUENTAS_PDF + ' (cuentas')), 'las cuentas en PDF de «Cuentas/» no son una escritura: ' + JSON.stringify(R.otros));
    afirmar(R.copias.length === 1 && R.copias[0] === `${CA.COPIA[0]} (igual que ${CA.COPIA[1]})`, 'copias: ' + JSON.stringify(R.copias));
    const reg = V(await docs(p), 'archivos/'), cp = reg.find((x) => x.ruta === CA.COPIA[0]);
    afirmar(cp && cp.estado === 'duplicado' && cp.de === CA.COPIA[1], 'la copia debe apuntarse como copia: ' + JSON.stringify(cp));
    // La carpeta se ve en cada fila de la cola
    afirmar((await p.$$eval('#colaLista .cola-ruta', (L) => L.map((x) => x.textContent))).includes('Carpeta: Sociedad C/Documentación/Notaría/Escrituras/2005'), 'falta la carpeta en la cola');
    await capt(p, 'carpetas-cola-1440.png');
  });
  await T.paso('mismo nombre en carpetas distintas: dos escrituras; cada escritura de la carpeta, una sola vez en el mapa', async () => {
    await leerYCrear(p);
    afirmar(/^Mapa creado con 8 de 8 escrituras · 3 sociedades/.test(await p.textContent('#lineasResumen')), 'resumen: ' + (await p.textContent('#lineasResumen')));
    const d = await docs(p);
    unaPorRuta(d, 'tras crear el mapa');
    afirmar(V(d, 'sociedades/').length === 3, 'sociedades: ' + V(d, 'sociedades/').map((s) => s.nombre).join(', '));
    // Cada escritura leída una vez; la copia, ninguna
    const L = lecturas().map((x) => x.archivo);
    afirmar(L.length === 8 && L.filter((x) => x === 'Constitución.pdf').length === 2 && L.filter((x) => x === 'Constitución (copia).pdf').length === 0, 'lecturas: ' + L.join(', '));
    // La carpeta va en la consulta como pista, aparte del nombre
    afirmar(lecturas().some((x) => x.texto.includes('Carpeta donde estaba: Sociedad A/Escrituras/Ampliaciones/2021.')), 'la consulta no dice la carpeta');
    await p.click('#lineasVerMapa');
  });
  await T.paso('segunda comprobación sin cambios: nada nuevo (tampoco la copia) y ninguna consulta de IA', async () => {
    const antes = lecturas().length;
    await p.click('#btnCarpetaAct');
    await p.waitForFunction(() => /0 nuevos · 0 modificados · 8 sin cambios · 1 no reconocido · 3 para otros mundos · 1 copia repetida/.test(document.getElementById('btnCarpeta').title), null, { timeout: 15000 });
    afirmar(lecturas().length === antes, 'se gastó IA sin cambios');
    afirmar(!(await p.evaluate(() => document.getElementById('dlgCola').open)), 'se abrió la cola sin nada nuevo');
  });
  await T.paso('un archivo nuevo a cuatro niveles y otro que no se puede leer: entra solo el nuevo y el otro se dice', async () => {
    await p.evaluate((a) => { window.__arbol.archivos = a.archivos; window.__arbol.archivos['Sociedad B/Notaría/Actas/2024/Solo en la nube.pdf'] = a.archivos['Sociedad B/Notaría/Constitución.pdf']; window.__arbol.rotos = ['Sociedad B/Notaría/Actas/2024/Solo en la nube.pdf']; }, CA.enBase64(A2));
    await p.click('#btnCarpetaAct');
    await p.waitForSelector('#dlgCola[open] #colaOrigen', { timeout: 20000 });
    afirmar((await p.textContent('#colaOrigen')).startsWith('Carpeta «Grupo Prueba»: 1 nuevo · 0 modificados · 8 sin cambios · 1 no reconocido · 3 para otros mundos · 1 copia repetida · 1 sin poder leer.'), 'origen: ' + (await p.textContent('#colaOrigen')));
    afirmar(/^Revisadas 22 carpetas y 15 archivos · 9 escrituras .* · 1 sin poder leer/.test(await p.textContent('#colaArbol')), 'resumen: ' + (await p.textContent('#colaArbol')));
    const nuevos = (await cola(p)).filter((x) => ['pendiente', 'preparando'].includes(x.estado));
    afirmar(nuevos.length === 1 && nuevos[0].ruta === CA.NUEVA[0], 'a la cola: ' + JSON.stringify(nuevos));
    const R = ((await docs(p))['config/carpeta'] || {}).resultado || {};
    afirmar(R.sin_leer && R.sin_leer.length === 1 && /Solo en la nube\.pdf: no se puede leer: puede estar solo en la nube/.test(R.sin_leer[0]), 'sin leer: ' + JSON.stringify(R.sin_leer));
    await p.click('#dlgCola .cerrar');
    await p.click('#btnCarpeta');
    await p.waitForSelector('#dlg[open] #carpetaSinLeer');
    afirmar((await p.textContent('#carpetaArbol')).startsWith('Revisadas 22 carpetas'), 'panel: falta el resumen');
    await p.click('#dlgCerrar');
  });
  await T.paso('sin errores de consola (File System Access)', async () => { afirmar(!errores.length, errores.join('\n')); });

  // ---------- <input webkitdirectory> (navegadores sin File System Access) ----------
  {
    const { p: q, errores: eq } = await pagina('anidada-input@example.com', 'mapa', { sinFSA: true });
    await T.paso('<input webkitdirectory>: la misma carpeta, cada archivo una vez (sin las carpetas vacías, que no se ven)', async () => {
      afirmar(await q.evaluate(() => typeof window.showDirectoryPicker) === 'undefined', 'el navegador de la prueba tiene File System Access');
      await q.click('#vacioCarpeta');
      const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#carpetaLocal')]);
      await fc.setFiles(RAIZ);
      await q.waitForSelector('#dlgCola[open] #colaArbol', { timeout: 20000 });
      const t = await q.textContent('#colaArbol');
      afirmar(t === ARBOL_FSA.replace('21 carpetas', '20 carpetas'), 'resumen: ' + t);
      // Plan Mapa societario: las cuentas también van al mapa (se leen aparte con «Leer las cuentas»)
      const { C } = await cuadra(q, 'webkitdirectory');
      afirmar(C.filter((x) => x.tipo === 'escritura').length === 8 && C.filter((x) => x.tipo === 'cuentas').length === 2, 'cola: ' + JSON.stringify(C.map((x) => x.tipo + ':' + x.ruta)));
    });
    await T.paso('sin errores de consola (webkitdirectory)', async () => { afirmar(!eq.length, eq.join('\n')); });
  }

  // ---------- Soltar la carpeta en la página ----------
  // Con File System Access (getAsFileSystemHandle) y sin él (webkitGetAsEntry, con readEntries por tandas)
  const soltar = (q, ruta, conHandle) => q.evaluate(async ([ruta, conHandle]) => {
    const nombre = ruta ? ruta.split('/').pop() : window.__arbol.nombre, pref = ruta ? ruta + '/' : '';
    const hd = window.__dirFalso(pref, nombre), ent = window.__entradaFalsa(pref, nombre), carpeta = new File([], nombre);
    const it = { kind: 'file', getAsFile: () => carpeta, webkitGetAsEntry: () => ent };
    if (conHandle) it.getAsFileSystemHandle = async () => hd;
    const e = new Event('drop', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], files: [carpeta], items: [it] } });
    document.getElementById('mapaApp').dispatchEvent(e);
  }, [ruta, conHandle]);
  {
    const { p: q, errores: eq } = await pagina('anidada-soltar@example.com', 'consultora');
    await T.paso('soltar la carpeta sin File System Access (entradas por tandas): se recorre entera y queda conectada', async () => {
      await soltar(q, '', false);
      await q.waitForSelector('#dlgCola[open] #colaArbol', { timeout: 20000 });
      afirmar((await q.textContent('#colaArbol')) === ARBOL_FSA, 'resumen: ' + (await q.textContent('#colaArbol')));
      const { C } = await cuadra(q, 'soltar');
      afirmar(C.length === 8, 'cola: ' + C.length);
      afirmar((await q.textContent('#carpetaTxt')).includes('Grupo Prueba'), 'la carpeta soltada no queda conectada: ' + (await q.textContent('#carpetaTxt')));
    });
    await T.paso('sin errores de consola (soltar)', async () => { afirmar(!eq.length, eq.join('\n')); });
  }
  {
    const AS = CA.arbol({ sinSociedad: true });
    const { p: q, errores: eq } = await pagina('anidada-soltar2@example.com', 'consultora', { arbol: AS });
    await T.paso('soltar «Sociedad A» la conecta; la escritura sin sociedad toma, con un botón, la de su carpeta', async () => {
      await soltar(q, 'Sociedad A', true);
      await q.waitForSelector('#dlgCola[open] #colaArbol', { timeout: 20000 });
      await q.waitForFunction(() => window.A360.cola().filter((x) => x.estado === 'pendiente').length === 5, null, { timeout: 30000 });
      afirmar((await q.textContent('#carpetaTxt')).includes('Sociedad A'), 'conectada: ' + (await q.textContent('#carpetaTxt')));
      await q.click('#colaEmpezar');
      await q.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 });
      const b = await q.$('[data-carpeta-soc]');
      afirmar(b && (await b.textContent()) === `Es de ${CA.SOC.A} (por su carpeta)`, 'propuesta por carpeta: ' + (b && (await b.textContent())));
      afirmar(/Crear el mapa \(4 escrituras\)/.test(await q.textContent('#colaCrear')), 'antes de aceptar la propuesta: ' + (await q.textContent('#colaCrear')));
      await b.click();
      await q.waitForFunction(() => /Crear el mapa \(5 escrituras\)/.test(document.getElementById('colaCrear').textContent), null, { timeout: 10000 });
      afirmar(/sociedad por su carpeta/.test(await q.textContent('#colaCuerpo')), 'la propuesta por carpeta debe verse en el borrador');
      await q.click('#colaCrear'); await q.waitForSelector('#lineasVerMapa', { timeout: 60000 });
      await q.click('#lineasVerMapa');
      const E = V(await docs(q), 'escrituras/');
      afirmar(E.length === 5 && E.some((e) => e.ruta === 'Escrituras/Ampliaciones/2019/sin datos.pdf'), 'escrituras: ' + E.map((e) => e.ruta).join(', '));
    });
    await T.paso('con una carpeta conectada, soltar otra no la cambia ni pisa lo leído: lo de «Sociedad B» entra con su nombre delante', async () => {
      const antes = V(await docs(q), 'escrituras/').map((e) => e.id + e.ruta).sort();
      await soltar(q, 'Sociedad B', true);
      await q.waitForSelector('#dlgCola[open] #colaOrigen', { timeout: 20000 });
      await q.waitForFunction(() => window.A360.cola().filter((x) => x.estado === 'pendiente').length === 2, null, { timeout: 30000 });
      const C = (await cola(q)).filter((x) => x.estado === 'pendiente').map((x) => x.ruta).sort();
      afirmar(JSON.stringify(C) === JSON.stringify(['Sociedad B/Notaría/Actas/Acta junta 2015.pdf', 'Sociedad B/Notaría/Constitución.pdf']), 'a la cola: ' + JSON.stringify(C));
      afirmar((await q.textContent('#carpetaTxt')).includes('Sociedad A'), 'la carpeta conectada ha cambiado: ' + (await q.textContent('#carpetaTxt')));
      await q.click('#colaEmpezar');
      await q.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 });
      await q.click('#colaCrear'); await q.waitForSelector('#lineasVerMapa', { timeout: 60000 });
      const E = V(await docs(q), 'escrituras/');
      afirmar(E.length === 7 && antes.every((x) => E.some((e) => e.id + e.ruta === x)), 'las escrituras de A deben seguir: ' + E.map((e) => e.ruta).join(', '));
    });
    await T.paso('sin errores de consola (soltar con carpeta conectada)', async () => { afirmar(!eq.length, eq.join('\n')); });
  }

  // ---------- Empresa modelo: sin carpeta ni botón ----------
  {
    const { pagina: q, errores: eq } = await nuevaPagina(nav, S.url);
    await alta(q, 'anidada-modelo@example.com', 'consultora');
    await q.goto('/mapa.html');
    await q.evaluate(() => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify('modelo')); localStorage.setItem('atalaya.empresa.activa', JSON.stringify('modelo')); });
    await q.goto('/mapa.html');
    await T.paso('empresa modelo: no aparece «Desplegar la estructura desde la carpeta»', async () => {
      await q.waitForFunction(() => window.A360 && window.A360.listo && window.A360.empresa && window.A360.empresa.modelo, null, { timeout: 20000 });
      afirmar(!(await q.$('#vacioDesplegar')) && (await q.isHidden('#btnDesplegar')), 'el botón aparece en la empresa modelo');
    });
    await T.paso('sin errores de consola (modelo)', async () => { afirmar(!eq.length, eq.join('\n')); });
  }

  // ---------- Un botón: desplegar la estructura ----------
  {
    const { p: q, errores: eq } = await pagina('anidada-boton@example.com', 'mapa');
    await T.paso('«Desplegar la estructura desde la carpeta»: en el estado vacío y en la barra, destacado y con su «?»', async () => {
      afirmar(await q.evaluate(() => { const b = document.getElementById('vacioDesplegar'); return b.classList.contains('oro') && !!b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q'); }), 'el botón del estado vacío');
      afirmar(await q.isVisible('#btnDesplegar') && !!(await q.getAttribute('#btnDesplegar', 'data-ayuda')), 'el botón de la barra');
      await capt(q, 'carpetas-vacio-1440.png');
      await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(250);
      await sinScroll(q, 'estado vacío a 390 px');
      await q.locator('#vacioDesplegar').scrollIntoViewIfNeeded(); await q.waitForTimeout(200);
      await capt(q, 'carpetas-vacio-390.png');
      await q.evaluate(() => scrollTo(0, 0));
      await q.setViewportSize({ width: 1440, height: 900 });
    });
    await T.paso('un clic: recorre todo, pone las 8 escrituras en orden (constituciones primero) y pide una sola confirmación con el coste', async () => {
      const antes = lecturas().length;
      await q.click('#vacioDesplegar');
      await q.waitForSelector('#dlgCola[open] #despEmpezar', { timeout: 30000 });
      afirmar(lecturas().length === antes, 'no se puede gastar IA antes de confirmar');
      afirmar((await q.textContent('#despArbol')) === ARBOL_FSA + '.', 'resumen: ' + (await q.textContent('#despArbol')));
      afirmar((await q.textContent('#despResumen')).startsWith('8 escrituras por leer · 2 archivos de cuentas (se leen aparte)'), 'resumen: ' + (await q.textContent('#despResumen')));
      const b = await q.textContent('#despEmpezar'), m = b.match(/≈ (\d+) consultas/);
      afirmar(m && +m[1] >= 16 && (await q.textContent('#despCoste')).includes(`unas ${m[1]} consultas`), 'coste: ' + b);
      afirmar(await q.isChecked('#despRevisar'), 'por defecto se revisa el borrador antes de crear el mapa');
      const orden = await q.$$eval('#despLista li', (L) => L.map((x) => x.dataset.nombre));
      // Las constituciones primero; lo que no trae fecha legible, por el año de su nombre o de su carpeta (2015, 2018, 2020…)
      afirmar(orden.slice(0, 3).every((x) => /Constitución/.test(x)) && orden.indexOf('Acta junta 2015.pdf') < orden.indexOf('Ampliación de capital.PDF') && orden.indexOf('Ampliación de capital.PDF') < orden.indexOf('escritura.pdf'), 'orden: ' + orden.join(', '));
      await capt(q, 'carpetas-confirmar-1440.png');
      await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(250);
      await sinScroll(q, 'confirmación a 390 px');
      await capt(q, 'carpetas-confirmar-390.png');
      await q.setViewportSize({ width: 1440, height: 900 });
    });
    await T.paso('confirmar: lee todas, para en el borrador, «Crear el mapa» y se abre el mapa con 3 sociedades, 8 escrituras y la gestión', async () => {
      await q.click('#despEmpezar');
      await q.waitForSelector('#despBorrador', { timeout: 60000 });
      afirmar(lecturas().filter((x) => x.texto.includes('Carpeta donde estaba')).length >= 8, 'lecturas');
      afirmar(!V(await docs(q), 'sociedades/').length, 'nada se escribe en el mapa antes de «Crear el mapa»');
      await capt(q, 'carpetas-borrador-1440.png');
      await q.click('#colaCrear');
      await q.waitForFunction(() => !document.getElementById('dlgCola').open && document.querySelector('#tabs [data-v=mapa]').getAttribute('aria-selected') === 'true', null, { timeout: 60000 });
      await q.waitForSelector('#v-mapa:not([hidden]) #red .nodo', { timeout: 10000 });
      const t = await q.textContent('#red');
      afirmar(t.includes('Almendro') && t.includes('Brezo') && t.includes('Cedro'), 'sociedades dibujadas: ' + t.slice(0, 200));
      const d = await docs(q);
      afirmar(V(d, 'sociedades/').length === 3, 'sociedades: ' + V(d, 'sociedades/').length);
      unaPorRuta(d, 'un botón');
      afirmar(d['config/general'] && d['config/general'].gestion_creada && V(d, 'faltantes/').length > 0, 'la gestión interna no está preparada');
      afirmar(await q.evaluate(() => window.A360.despliegue()) === null, 'el despliegue debe terminar');
      huellaSinPausa = await huellaMapa(q);
      await capt(q, 'carpetas-mapa-1440.png');
      await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(300);
      await sinScroll(q, 'mapa a 390 px');
      await capt(q, 'carpetas-mapa-390.png');
      await q.setViewportSize({ width: 1440, height: 900 });
    });
    await T.paso('otra vez el botón con todo leído: dice que está al día, sin IA y sin duplicar', async () => {
      const antes = lecturas().length;
      await q.click('#btnDesplegar');
      await q.waitForSelector('#dlgCola[open] #despNada', { timeout: 20000 });
      afirmar(lecturas().length === antes, 'gastó IA');
      afirmar((await huellaMapa(q)) === huellaSinPausa, 'el mapa ha cambiado');
      await q.click('#despVerMapa');
    });
    await T.paso('sin errores de consola (un botón)', async () => { afirmar(!eq.length, eq.join('\n')); });
  }

  // ---------- Pausa por cuota de IA y seguir sin duplicar ----------
  {
    const { p: q, ctx, errores: eq } = await pagina('anidada-pausa@example.com', 'mapa');
    let ok = 0, cortar = true;
    await ctx.route('**/api/mapa/principal/ia', (r) => {
      if (r.request().method() !== 'POST' || !cortar) return r.continue();
      if (ok < 3) { ok++; return r.continue(); }
      return r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Ha llegado al límite de IA de hoy (prueba).' }) });
    });
    const n0 = lecturas().length;
    await T.paso('sin IA a mitad: la lectura se pone en pausa con lo ya leído guardado', async () => {
      await q.click('#vacioDesplegar');
      await q.waitForSelector('#dlgCola[open] #despEmpezar', { timeout: 30000 });
      await q.uncheck('#despRevisar');
      await q.click('#despEmpezar');
      await q.waitForSelector('#colaPausa', { timeout: 60000 });
      afirmar((await q.evaluate(() => window.A360.despliegue())).fase === 'pausa', 'fase: ' + JSON.stringify(await q.evaluate(() => window.A360.despliegue())));
      afirmar(lecturas().length - n0 === 3, 'leídas antes de la pausa: ' + (lecturas().length - n0));
      afirmar(!V(await docs(q), 'sociedades/').length, 'no se puede crear el mapa a medias');
    });
    await T.paso('se cierra la página, vuelve la IA y se pulsa otra vez: solo se lee lo que faltaba y el mapa sale igual', async () => {
      cortar = false;
      await q.goto('about:blank');
      await q.goto('/mapa.html');
      await q.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
      await q.waitForFunction(() => window.A360.cola().length === 8, null, { timeout: 15000 });
      await q.click('#vacioDesplegar');
      await q.waitForSelector('#dlgCola[open] #despEmpezar', { timeout: 30000 });
      afirmar((await q.textContent('#despResumen')).startsWith('5 escrituras por leer · 3 ya leídas'), 'resumen: ' + (await q.textContent('#despResumen')));
      await q.uncheck('#despRevisar');
      await q.click('#despEmpezar');
      // Sin la casilla, sin nada que revisar en el borrador: el mapa se crea solo y se abre
      await q.waitForFunction(() => !document.getElementById('dlgCola').open && document.querySelector('#tabs [data-v=mapa]').getAttribute('aria-selected') === 'true', null, { timeout: 90000 });
      afirmar(lecturas().length - n0 === 8, 'cada escritura se lee una sola vez: ' + (lecturas().length - n0));
      const d = await docs(q);
      unaPorRuta(d, 'tras la pausa');
      afirmar((await huellaMapa(q)) === huellaSinPausa, 'el mapa no es igual que sin pausa:\n' + (await huellaMapa(q)) + '\n---\n' + huellaSinPausa);
      afirmar(!Object.keys(d).some((k) => k.startsWith('config/lectura-')), 'quedan lecturas a medias');
    });
    await T.paso('sin errores de consola (pausa)', async () => { afirmar(!eq.filter((x) => !/429/.test(x)).length, eq.join('\n')); });
  }
} finally {
  await nav.close(); await S.parar();
}

// ---------- Google Drive (simulado: ninguna petición sale hacia Google): subcarpetas, páginas, accesos directos ----------
const GOOGLE_FALSO = () => {
  window.gapi = { load: (n, cb) => cb() };
  window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => o.callback({ access_token: 'token-falso', expires_in: 3600 }) }) } },
    picker: { ViewId: { DOCS: 'docs', FOLDERS: 'folders' }, Action: { PICKED: 'picked', CANCEL: 'cancel' }, Feature: { MULTISELECT_ENABLED: 'multi' },
      DocsView: class { setParent(p) { this.p = p; return this; } setIncludeFolders() { return this; } setSelectFolderEnabled() { return this; } setMimeTypes() { return this; } },
      PickerBuilder: class { setOAuthToken() { return this; } setDeveloperKey() { return this; } setLocale() { return this; } addView(v) { this.v = v; return this; } enableFeature() { return this; } setCallback(c) { this.c = c; return this; }
        build() { const s = this; return { setVisible() { setTimeout(() => s.c({ action: 'picked', docs: [{ id: 'c1', name: 'Grupo en Drive (prueba)' }] }), 10); } }; } } } };
};
const FOLDER = 'application/vnd.google-apps.folder', pdfDe = (r) => A.archivos[r];
const DRIVE = {
  c1: [[{ id: 'd1', name: 'Sociedad A', mimeType: FOLDER }, { id: 'g1', name: 'Notas del grupo', mimeType: 'application/vnd.google-apps.document' }],
    [{ id: 's1', name: 'Acceso a Sociedad B', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'd3', targetMimeType: FOLDER } }, { id: 'f9', name: 'fotos.zip', mimeType: 'application/zip', md5Checksum: 'z9' }]],
  d1: [[{ id: 'd2', name: 'Escrituras', mimeType: FOLDER }]],
  d2: [[{ id: 'f1', name: '2010 Constitución.pdf', mimeType: 'application/pdf', md5Checksum: 'm1' }, { id: 'd4', name: '2020', mimeType: FOLDER }]],
  d4: [[{ id: 'f2', name: 'escritura.pdf', mimeType: 'application/pdf', md5Checksum: 'm2' }]],
  d3: [[{ id: 'f3', name: 'Constitución.pdf', mimeType: 'application/pdf', md5Checksum: 'm3' }]]
};
const MEDIA = { f1: 'Sociedad A/Escrituras/2010 Constitución.pdf', f2: 'Sociedad A/Escrituras/Ampliaciones/2020/escritura.pdf', f3: 'Sociedad B/Notaría/Constitución.pdf' };
const S2 = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300', GOOGLE_CLIENT_ID: 'cliente-ficticio.apps.example', GOOGLE_PICKER_API_KEY: 'clave-ficticia-del-selector' });
const nav2 = await abrirNavegador();
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav2, S2.url);
  await ctx.addInitScript(GOOGLE_FALSO);
  const aGoogle = [], paginas = [];
  await ctx.route(/https:\/\/(accounts|apis)\.google\.com\/.*/, (r) => { aGoogle.push(r.request().url()); r.abort(); });
  await ctx.route(/https:\/\/www\.googleapis\.com\/.*/, (r) => {
    const u = new URL(r.request().url()), q = u.searchParams.get('q');
    if (q) { const id = q.match(/'([^']+)' in parents/)[1], tok = u.searchParams.get('pageToken'), P = DRIVE[id] || [[]], k = tok ? (tok.endsWith('+') ? parseInt(tok.split('/')[1], 10) : -1) : 0; paginas.push(id + ':' + k);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ files: P[k], nextPageToken: k + 1 < P.length ? `pagina/${k + 1}+` : undefined }) }); }
    const id = u.pathname.split('/').pop();
    if (u.searchParams.get('alt') === 'media' && MEDIA[id]) return r.fulfill({ status: 200, contentType: 'application/pdf', body: pdfDe(MEDIA[id]) });
    return r.fulfill({ status: 404, body: '{}' });
  });
  await alta(p, 'anidada-drive@example.com', 'consultora');
  await T.paso('Google Drive: recorre subcarpetas, todas las páginas y los accesos directos a carpetas; los documentos de Google se dicen', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    await p.click('#btnCarpeta'); await p.click('#carpetaDrive');
    await p.waitForSelector('#dlgCola[open] #colaArbol', { timeout: 20000 });
    afirmar(paginas.includes('c1:0') && paginas.includes('c1:1') && ['d1:0', 'd2:0', 'd3:0', 'd4:0'].every((x) => paginas.includes(x)), 'páginas pedidas: ' + paginas.join(', '));
    const t = await p.textContent('#colaArbol');
    afirmar(/^Revisadas 5 carpetas y 5 archivos · 3 escrituras · 0 cuentas · 2 sin usar \(.*archivo comprimido.*documento de Google/.test(t), 'resumen: ' + t);
    const C = await cola(p), rutas = C.map((x) => x.ruta).sort();
    afirmar(JSON.stringify(rutas) === JSON.stringify(['Acceso a Sociedad B/Constitución.pdf', 'Sociedad A/Escrituras/2010 Constitución.pdf', 'Sociedad A/Escrituras/2020/escritura.pdf']), 'cola: ' + JSON.stringify(rutas));
    afirmar(!aGoogle.length, 'se intentó cargar Google de verdad: ' + aGoogle.join(', '));
  });
  await T.paso('sin errores de consola (Drive)', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav2.close(); await S2.parar(); await IA.cerrar(); fs.rmSync(DIR, { recursive: true, force: true });
}
T.fin();
