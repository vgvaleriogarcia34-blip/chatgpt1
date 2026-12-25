// Atalaya · prueba en el navegador de la lectura de escrituras del Mapa societario cuando la IA o la red fallan (servidor
// real + IA simulada con fallos, datos inventados):
//  · IA saturada (529) en una parte de una escritura larga, más veces de las que reintenta el servidor: el navegador la
//    reintenta y se recupera; las otras partes no se pierden ni se repiten.
//  · Un corte del proxy (502 sin cuerpo) cuando el servidor ya había leído la parte: el navegador repite la consulta con su
//    clave y el servidor devuelve la respuesta guardada, sin llamar otra vez a la IA ni cobrarla dos veces.
//  · Corte después del latido (llega un 200 con solo espacios): igual, se repite con la clave sin llamar otra vez a la IA.
//  · Respuesta cortada por el máximo de salida: el servidor la repite con más margen y se recupera; si tampoco cabe, el
//    navegador lee esa parte en dos mitades (dos consultas: cuesta algo más que una).
//  · Una parte que la IA no quiere leer (rechazo): la escritura queda «Sin poder leer» con el motivo en palabras llanas y lo
//    leído de las otras partes guardado; «Reintentar» lee solo esa parte.
//  · Una cesión en el anexo final, sin cuadro de socios en esas páginas: el reparto final se calcula en la unión.
//  · La cuota cobrada es exactamente la de las partes leídas (ningún intento fallido se cobra) y el servidor deja una línea
//    por cada fallo de la IA.
// Uso: node pruebas/navegador/mapa-lectura-fallos.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-fallos-'));
const SOC = 'Fallos Prueba, S.L.', ANA = 'Ana Fallos Prueba', LUIS = 'Luis Fallos Prueba', EVA = 'Eva Fallos Prueba';
// (Las escaneadas tienen páginas distintas: dos archivos iguales serían la misma escritura en la cola)
const SAT = 'fallos-saturada-45.pdf', CORTE = 'fallos-corte-texto.pdf', TRUNC = 'fallos-larga-4.pdf', RECH = 'fallos-rechazo-44.pdf', ANEXO = 'fallos-anexo-43.pdf', MITAD = 'fallos-mitades-24.pdf';
const base = (fecha, prot) => ({ sociedad: SOC, tipo: 'ampliación', fecha, protocolo: prot, resumen: 'Escritura de prueba.' });
const hallazgo = (p) => ({ titulo: `Hallazgo de la página ${p}`, que: 'Prueba.', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: p, nivel: 'ambar', tema: 'otro' });
const porPartes = (fecha, prot) => ({ parte }) => Object.assign(parte && parte.k > 1 ? { resumen: '' } : base(fecha, prot), { riesgos: [hallazgo(parte ? parte.hasta : 1)] });
const tabla = {
  __espera: 250,
  [MITAD]: porPartes('2021-06-06', '6/2021'), [SAT]: porPartes('2021-01-01', '1/2021'), [CORTE]: porPartes('2021-02-02', '2/2021'), [TRUNC]: porPartes('2021-03-03', '3/2021'), [RECH]: porPartes('2021-04-04', '4/2021'),
  // Anexo: la 1.ª parte da el cuadro de socios; la 3.ª, solo una cesión (sin cuadro completo)
  [ANEXO]: ({ parte }) => {
    if (!parte || parte.k === 1) return Object.assign(base('2021-05-05', '5/2021'), { socios_despues: [{ nombre: ANA, participaciones: 600, pct: 60, pagina: 3 }, { nombre: LUIS, participaciones: 400, pct: 40, pagina: 3 }], socios_completo: true, riesgos: [] });
    if (parte.k === 2) return { socios_despues: [], socios_completo: false, riesgos: [] };
    return { socios_despues: [], socios_completo: false, movimientos: [{ tipo: 'transmisión', de: LUIS, a: EVA, participaciones: 100, pagina: 42 }], administradores: [EVA], pagina_administradores: 43, riesgos: [] };
  }
};
// Fallos de la IA simulada
let satN = 0, truncN = 0, mitadN = 0, rechazo = true;
tabla.__fallo = (pet) => {
  if (pet.archivo === SAT && pet.parte && pet.parte.k === 2 && satN++ < 4) return { status: 529, tipo: 'overloaded_error' }; // 3 del servidor + 1 más
  if (pet.archivo === TRUNC && truncN++ === 0) return 'max_tokens';
  if (pet.archivo === MITAD && pet.parte && pet.parte.desde === 1 && pet.parte.hasta === 20 && mitadN++ < 2) return 'max_tokens'; // tampoco cabe con más margen
  if (pet.archivo === RECH && pet.parte && pet.parte.k === 3 && rechazo) return 'rechazo';
  return null;
};
fs.writeFileSync(path.join(DIR, SAT), pdfEscaneado(45));
fs.writeFileSync(path.join(DIR, RECH), pdfEscaneado(44));
fs.writeFileSync(path.join(DIR, ANEXO), pdfEscaneado(43));
fs.writeFileSync(path.join(DIR, TRUNC), pdfEscaneado(4));
fs.writeFileSync(path.join(DIR, MITAD), pdfEscaneado(24));
fs.writeFileSync(path.join(DIR, CORTE), pdfTexto(Array.from({ length: 3 }, (_, i) => [`PAGINA ${i + 1} DE LA ESCRITURA DE FALLOS PRUEBA, S.L.`, ...RELLENO, ...RELLENO, ...RELLENO])));
const rutas = [SAT, CORTE, TRUNC, RECH, ANEXO, MITAD].map((n) => path.join(DIR, n));

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300', MAPA_IA_ESPERAS_MS: '30,60' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · lectura con fallos de la IA y de la red');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const de = (arch) => IA.peticiones.filter((x) => x.escritura && x.archivo === arch);
const lectura = async (p, arch) => { const d = (await (await p.request.get('/api/mapa/principal')).json()).docs; return Object.values(d).find((v) => v && v.nombre === arch && /^lectura-/.test(v.id || '')) || null; };
const estado = (p, n) => p.evaluate((x) => (window.A360.cola().find((y) => y.nombre === x) || {}).estado, n);

try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await p.addInitScript(() => { window.A360_ESPERAS_IA = [150, 300]; window.A360_ESPERAS_RED = [60, 120]; });
  await alta(p, 'lectura-fallos@example.com', 'mapa');
  await p.goto('/mapa.html');
  await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
  await p.fill('#vacioGrupo', 'Grupo Fallos (prueba)');
  await p.click('#vacioGrupoGuardar');
  await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Fallos'), null, { timeout: 10000 });

  // Corte del proxy en la primera consulta de CORTE: el servidor la lee (y la cobra), el navegador recibe un 502 sin cuerpo
  // Y en la 2.ª parte de ANEXO, la respuesta se corta después del latido: llega 200 con solo espacios
  let cortes = 0, vacias = 0;
  await p.route('**/api/mapa/principal/ia', async (ruta) => {
    const b = ruta.request().postData() || '';
    if (cortes === 0 && b.includes('Archivo: ' + CORTE)) { cortes++; await ruta.fetch(); return ruta.fulfill({ status: 502, body: '' }); }
    if (vacias === 0 && b.includes('Archivo: ' + ANEXO) && b.includes('Parte 2 de 3')) { vacias++; await ruta.fetch(); return ruta.fulfill({ status: 200, contentType: 'application/json', body: '     ' }); }
    return ruta.continue();
  });

  await T.paso('seis escrituras con fallos: «Leer todas» las lee a la vez; lo pasajero se recupera solo', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles(rutas);
    await p.waitForSelector('#dlgCola[open]');
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 6, null, { timeout: 60000 });
    await p.click('#colaEmpezar');
    await p.waitForFunction(() => /^Leyendo [23] escrituras a la vez/.test((document.querySelector('#colaProgresoTxt') || {}).textContent || ''), null, { timeout: 30000 });
    await capt(p, 'lectura-1-leyendo.png');
    await p.waitForFunction((n) => { const c = window.A360.cola(); return c.length === 6 && !c.some((x) => ['pendiente', 'preparando', 'leyendo'].includes(x.estado)); }, null, { timeout: 120000 });
    for (const n of [SAT, CORTE, TRUNC, ANEXO, MITAD]) afirmar(await estado(p, n) === 'propuesta', `${n}: ${await estado(p, n)}`);
    afirmar(!(await p.$('#colaPausa')), 'un fallo pasajero no debe poner la lectura en pausa');
  });

  await T.paso('IA saturada en una parte: se reintenta hasta leerla; las otras partes, una vez', async () => {
    const L = de(SAT);
    afirmar(L.filter((x) => x.parte.k === 1).length === 1 && L.filter((x) => x.parte.k === 3).length === 1, 'partes 1 y 3: ' + L.map((x) => x.parte.k).join());
    afirmar(L.filter((x) => x.parte.k === 2).length === 5, 'la parte 2 debe llegar 5 veces a la IA (4 saturadas): ' + L.filter((x) => x.parte.k === 2).length);
    const r = (await lectura(p, SAT)).r;
    afirmar((r.riesgos || []).map((x) => x.pagina).sort((a, b) => a - b).join() === '20,40,45', 'hallazgos: ' + JSON.stringify(r.riesgos));
  });

  await T.paso('corte del proxy (502 o 200 vacío) con la parte ya leída: la repetición no vuelve a llamar a la IA', async () => {
    afirmar(cortes === 1, 'el corte no se ha dado');
    afirmar(de(CORTE).length === 1, 'consultas de la escritura cortada: ' + de(CORTE).length);
    afirmar(vacias === 1 && de(ANEXO).filter((x) => x.parte.k === 2).length === 1, 'respuesta vacía tras el latido: la parte 2 de ANEXO ha ido ' + de(ANEXO).filter((x) => x.parte.k === 2).length + ' veces a la IA');
  });

  await T.paso('respuesta cortada por el máximo de salida: se repite con más margen', async () => {
    afirmar(de(TRUNC).map((x) => x.max_tokens).join() === '16000,32000', 'máximos: ' + de(TRUNC).map((x) => x.max_tokens).join());
  });

  await T.paso('respuesta que no cabe ni con más margen: esa parte se lee en dos mitades, con sus páginas', async () => {
    const L = de(MITAD).map((x) => `${x.parte.desde}-${x.parte.hasta}:${x.imagenes}`).sort();
    afirmar(L.join() === ['1-10:10', '1-20:20', '1-20:20', '11-20:10', '21-24:4'].sort().join(), 'consultas: ' + L.join());
    const r = (await lectura(p, MITAD)).r;
    afirmar((r.riesgos || []).map((x) => x.pagina).sort((a, b) => a - b).join() === '10,20,24' && r.fecha === '2021-06-06', 'propuesta: ' + JSON.stringify(r));
  });

  await T.paso('cesión en el anexo final sin cuadro: reparto 60 / 30 / 10 y la administración de la última página', async () => {
    const r = (await lectura(p, ANEXO)).r;
    afirmar((r.socios_despues || []).map((x) => `${x.nombre}:${x.pct}`).join() === `${ANA}:60,${LUIS}:30,${EVA}:10`, 'socios: ' + JSON.stringify(r.socios_despues));
    afirmar((r.administradores || []).join() === EVA && r.pagina_administradores === 43 && r.fecha === '2021-05-05', 'administración o cabecera: ' + JSON.stringify(r));
    afirmar(r.movimientos.length === 1 && r.movimientos[0].a === EVA && r.socios_completo === true, 'la propuesta debe conservar los movimientos');
  });

  await T.paso('una parte que la IA no quiere leer: motivo llano, lo leído guardado y «Reintentar» solo para esa parte', async () => {
    afirmar(await estado(p, RECH) === 'error', 'estado: ' + await estado(p, RECH));
    // Al terminar se abre el borrador del mapa (se pinta después de simularlo); la escritura que no se pudo leer se ve en la cola
    await p.click('#colaVolver');
    await p.waitForSelector(`#colaLista .cola-it[data-nombre="${RECH}"]`, { timeout: 20000 });
    const fila = await p.textContent(`#colaLista .cola-it[data-nombre="${RECH}"]`);
    afirmar(fila.includes('La IA no ha querido leer las páginas 41–44') && fila.includes('Lo leído (2 de 3 partes) está guardado') && fila.includes('«Reintentar» lee solo esas páginas'), 'fila: ' + fila);
    afirmar(!/Error|status|undefined|refusal|422/i.test(fila.replace('Sin poder leer', '')), 'mensaje técnico en la fila: ' + fila);
    const g = await lectura(p, RECH);
    afirmar(g && g.estado === 'error' && Object.keys(g.parcial.res).sort().join() === '0,1' && /41–44/.test(g.parcial.mal[2]), 'lectura guardada: ' + JSON.stringify(g && g.parcial && { res: Object.keys(g.parcial.res), mal: g.parcial.mal }));
    await p.locator(`#colaLista .cola-it[data-nombre="${RECH}"]`).scrollIntoViewIfNeeded();
    await capt(p, 'lectura-3-parte-con-fallo.png');
    const antes = de(RECH).length;
    rechazo = false;
    await p.click(`#colaLista .cola-it[data-nombre="${RECH}"] .cola-ac button:has-text("Reintentar")`);
    await p.waitForFunction((n) => (window.A360.cola().find((y) => y.nombre === n) || {}).estado === 'propuesta', RECH, { timeout: 60000 });
    // El estado cambia antes de que la lectura se guarde y la cola se pinte: se espera a la cola ya pintada y sin lectura en marcha
    await p.waitForSelector(`#colaLista .cola-it[data-nombre="${RECH}"][data-estado="propuesta"]`, { timeout: 20000 });
    await p.waitForSelector('#colaProgreso', { state: 'detached', timeout: 20000 });
    const nuevas = de(RECH).slice(antes);
    afirmar(nuevas.length === 1 && nuevas[0].parte.k === 3, 'al reintentar solo se lee la parte 3: ' + nuevas.map((x) => x.parte.k).join());
    const r = (await lectura(p, RECH)).r;
    afirmar((r.riesgos || []).map((x) => x.pagina).sort((a, b) => a - b).join() === '20,40,44' && r.fecha === '2021-04-04', 'propuesta tras reintentar: ' + JSON.stringify(r));
    await p.locator(`#colaLista .cola-it[data-nombre="${RECH}"]`).scrollIntoViewIfNeeded();
    await capt(p, 'lectura-4-recuperada.png');
  });

  await T.paso('cuota: exactamente la de las partes leídas (ningún intento fallido se cobra dos veces)', async () => {
    const q = (await (await p.request.get('/api/mapa/principal/ia')).json()).cuota.cuenta.usado;
    // Escaneadas de 45, 44 y 43 páginas: 6 + 6 + 4, 6 + 6 + 3 y 6 + 6 + 3; texto de 3 páginas: 2; escaneada de 4 páginas: 3;
    // la de 24 páginas leída en mitades: 5 + 5 (la parte de 20 que no cupo no se cobra) + 3
    afirmar(q === 16 + 15 + 15 + 2 + 3 + 13, 'cuota usada: ' + q);
  });

  await T.paso('el servidor deja una línea por cada fallo de la IA (sin consulta ni clave)', async () => {
    const log = S.salida();
    afirmar((log.match(/IA del mapa: fallo 529 overloaded_error/g) || []).length === 4, 'líneas de saturación: ' + (log.match(/IA del mapa: fallo 529[^\n]*/g) || []).join(' | '));
    afirmar(/IA del mapa: respuesta cortada por el máximo de salida/.test(log) && /IA del mapa: la IA rechaza la consulta/.test(log), 'faltan líneas del registro');
    afirmar(!/Lee estas páginas|clave-falsa-de-prueba/.test(log), 'el registro lleva la consulta o la clave');
  });

  await T.paso('sin errores de consola (salvo los 502, 503 y 422 simulados)', async () => { const e = errores.filter((x) => !/status of (502|503|422)/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally {
  T.fin();
  await nav.close(); await S.parar(); await IA.cerrar();
  fs.rmSync(DIR, { recursive: true, force: true });
}
