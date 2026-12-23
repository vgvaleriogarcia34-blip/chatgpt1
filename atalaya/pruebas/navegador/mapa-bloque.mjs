// Atalaya · prueba en el navegador de la lectura en bloque del Mapa societario (servidor real + IA simulada, datos inventados)
// 8 escrituras ficticias de 3 sociedades (una que no se puede abrir y dos del mismo día con porcentajes distintos) →
// «Leer todas» → la IA se queda sin cuota a mitad (429): pausa con el aviso y se sigue sin volver a leer nada → se cierra la
// página: las lecturas vuelven y, al añadir otra vez los archivos, no se leen de nuevo → un solo borrador del mapa con el
// resumen, lo que no cuadra y la escritura que no se pudo leer (nada escrito en el mapa todavía) → se desmarca un hallazgo →
// «Crear el mapa» → 3 sociedades sin repetir, páginas guardadas y «líneas a corregir» ordenadas → empresa modelo sin IA →
// 390 px sin desplazamiento horizontal → con un límite de espacio pequeño, «Páginas guardadas: X de Y» y por qué.
// Uso: node pruebas/navegador/mapa-bloque.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-bloque-'));
const H = 'Alba Patrimonial Prueba, S.L.', OB = 'Obras Alba Prueba, S.L.', RE = 'Rentas Alba Prueba, S.L.';
const ANA = 'Ana Alba Prueba', LUIS = 'Luis Alba Prueba', MARTA = 'Marta Alba Prueba';
const CLAUSULA = 'Articulo 15. Las participaciones seran intransmisibles durante toda la vida de la sociedad.';
const DNI = 'El compareciente se identifica con su DNI, que el notario examina.';
const pagina = (cab, extra) => [cab, ...RELLENO, ...(extra || []), ...RELLENO];
// [archivo, páginas (null: escaneada; 'roto': no es un PDF), propuesta que «lee» la IA simulada]
const ESC = [
  ['alba-patrimonial-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE ALBA PATRIMONIAL PRUEBA, S.L. En Madrid, a 10 de marzo de 2015.'), pagina('ESTATUTOS (PRUEBA)', [CLAUSULA])],
    { sociedad: H, tipo: 'constitución', fecha: '2015-03-10', protocolo: '100/2015', capital_despues: 60000, socios_despues: [{ nombre: ANA, pct: 50, pagina: 1 }, { nombre: LUIS, pct: 50, pagina: 1 }], administradores: [LUIS], pagina_administradores: 1,
      riesgos: [{ titulo: 'Participaciones intransmisibles', que: 'Los estatutos hacen intransmisibles las participaciones.', clase: 'incumplimiento', libro: 'LSC', articulo: '108', registro_rechazaria: true, pagina: 2, cita: CLAUSULA, nivel: 'rojo', tema: 'transmision' }], resumen: 'Constitución de la patrimonial (prueba).' }],
  ['alba-obras-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE OBRAS ALBA PRUEBA, S.L. En Madrid, a 2 de mayo de 2016.')],
    { sociedad: OB, tipo: 'constitución', fecha: '2016-05-02', protocolo: '200/2016', socios_despues: [{ nombre: H, pct: 80, es_sociedad: true, pagina: 1 }, { nombre: ANA, pct: 20, pagina: 1 }], administradores: [ANA], pagina_administradores: 1, riesgos: [], resumen: 'Constitución de Obras Alba (prueba).' }],
  ['alba-rentas-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE RENTAS ALBA PRUEBA, S.L. En Madrid, a 4 de abril de 2017.', [DNI])],
    { sociedad: RE, tipo: 'constitución', fecha: '2017-04-04', protocolo: '300/2017', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 1 }], administradores: [LUIS], pagina_administradores: 1,
      riesgos: [{ titulo: 'Firmante identificado solo con su DNI', que: 'Un firmante se identifica con su DNI.', clase: 'irregularidad', pagina: 1, cita: DNI, nivel: 'rojo' }], resumen: 'Constitución de Rentas Alba (prueba).' }],
  // La misma sociedad con otra forma de escribirla: no debe salir repetida
  ['alba-obras-ampliacion.pdf', [pagina('ESCRITURA DE AMPLIACION DE CAPITAL DE OBRAS ALBA PRUEBA SL. En Madrid, a 1 de febrero de 2021.')],
    { sociedad: 'OBRAS ALBA PRUEBA SL', tipo: 'ampliación', fecha: '2021-02-01', protocolo: '500/2021', socios_despues: [{ nombre: H, pct: 85, es_sociedad: true, pagina: 1 }, { nombre: ANA, pct: 15, pagina: 1 }], riesgos: [], resumen: 'Ampliación en Obras Alba (prueba).' }],
  // Otra escritura del mismo día que da otros porcentajes: conflicto
  ['alba-obras-ampliacion-copia.pdf', [pagina('COPIA DE LA AMPLIACION DE CAPITAL DE OBRAS ALBA PRUEBA, S.L. En Madrid, a 1 de febrero de 2021.')],
    { sociedad: OB, tipo: 'ampliación', fecha: '2021-02-01', protocolo: '501/2021', socios_despues: [{ nombre: H, pct: 90, es_sociedad: true, pagina: 1 }, { nombre: ANA, pct: 10, pagina: 1 }], riesgos: [], resumen: 'Copia de la ampliación (prueba).' }],
  // Renovación de un cargo que ninguna escritura anterior nombró: conflicto
  ['alba-rentas-renovacion.pdf', [pagina('ESCRITURA DE RENOVACION DE ADMINISTRADOR DE RENTAS ALBA PRUEBA, S.L. En Madrid, a 3 de marzo de 2022.')],
    { sociedad: RE, tipo: 'renovación de cargo', fecha: '2022-03-03', protocolo: '600/2022', socios_despues: [], administradores: [MARTA], pagina_administradores: 1,
      riesgos: [{ titulo: 'Cargo con plazo que vence', que: 'El cargo se renueva por cinco años (prueba).', clase: 'revisar', libro: 'LSC', articulo: '221', pagina: 1, nivel: 'ambar', tema: 'administracion' }], resumen: 'Renovación del administrador de Rentas Alba (prueba).' }],
  ['alba-patrimonial-escaneada.pdf', null,
    { sociedad: H, tipo: 'compraventa de participaciones', fecha: '2023-09-12', protocolo: '700/2023', socios_despues: [{ nombre: ANA, pct: 60, pagina: 2 }, { nombre: LUIS, pct: 40, pagina: 2 }],
      riesgos: [{ titulo: 'Anotar la compraventa en el libro registro de socios', que: 'La transmisión debe anotarse (prueba).', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: 2, cita: 'El precio se paga en este acto.', caja: [0.1, 0.3, 0.8, 0.34], nivel: 'ambar', tema: 'transmision' }], resumen: 'Compraventa en la patrimonial (prueba).' }],
  ['alba-ilegible.pdf', 'roto', null]
];
const tabla = { __espera: 400 };
for (const [n, pags, r] of ESC) { fs.writeFileSync(path.join(DIR, n), pags === 'roto' ? Buffer.from('Esto no es un PDF: archivo de prueba dañado.\n') : pags ? pdfTexto(pags) : pdfEscaneado(3)); if (r) tabla[n] = r; }
const rutas = ESC.map(([n]) => path.join(DIR, n));

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · lectura en bloque');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const lecturas = () => IA.peticiones.filter((x) => x.escritura).map((x) => x.archivo);
const cola = (p) => p.evaluate(() => window.A360.cola());
// Colecciones del mapa: nada de esto puede existir antes de «Crear el mapa»
const MAPA = ['sociedades/', 'personas/', 'riesgos/', 'notas/', 'escrituras/', 'paginas/', 'docsoc/', 'markdown/', 'faltantes/', 'movimientos/'];
const docs = async (p) => (await (await p.request.get('/api/mapa/principal')).json());
const nadaEscrito = async (p, donde) => {
  const d = await docs(p), k = Object.keys(d.docs).filter((x) => MAPA.some((m) => x.startsWith(m)));
  afirmar(!k.length, `${donde}: ya hay datos en el mapa: ${k.join(', ')}`);
  return Object.entries(d.docs).filter(([x]) => x.startsWith('config/lectura-')).map(([, v]) => v.estado).sort().join(',');
};
const sinScroll = async (p, donde) => {
  const r = await p.evaluate(() => { const out = [[document.documentElement.scrollWidth, innerWidth, 'página']]; for (const d of document.querySelectorAll('dialog[open]')) { const b = d.getBoundingClientRect(); out.push([Math.round(b.right), innerWidth, d.id || 'dialog'], [d.scrollWidth, d.clientWidth, (d.id || 'dialog') + ' por dentro']); for (const x of d.querySelectorAll('.cola,.bor-soc,.linea,.bor-caja,.accion')) out.push([x.scrollWidth, x.clientWidth + 1, x.className]); } return out; });
  for (const [a, b, q] of r) afirmar(a <= b + 1, `${donde} · ${q}: ancho ${a} > ${b}`);
};
const a390 = async (p, n, donde) => { await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250); await sinScroll(p, donde); await capt(p, n); await p.setViewportSize({ width: 1440, height: 900 }); };

try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'bloque-alba@example.com', 'mapa');
  await p.goto('/mapa.html');
  await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
  await p.fill('#vacioGrupo', 'Grupo Alba (prueba)');
  await p.click('#vacioGrupoGuardar');
  await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Alba'), null, { timeout: 10000 });

  // La IA se queda sin cuota (429), como cuando se acaba la IA del día: desde la 4.ª consulta y, al seguir, desde la 3.ª
  // de la nueva tanda (se leen varias a la vez: una vez agotada, toda consulta recibe 429 hasta pulsar «Seguir leyendo»)
  let consultas = 0, con429 = true, agotada = false, seguido = false, tras = 0;
  await p.route('**/api/mapa/principal/ia', (ruta) => {
    consultas++;
    if (con429 && !agotada && (consultas === 4 || (seguido && ++tras === 3))) agotada = true;
    if (con429 && agotada) return ruta.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Ha llegado al límite diario de IA de su cuenta (prueba).', cuota: 'cuenta-dia', creditos: 0, necesarios: 2 }) });
    return ruta.continue();
  });

  await T.paso('ocho escrituras: «Leer todas» con la estimación total (lectura, borrador y líneas a corregir)', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles(rutas);
    await p.waitForSelector('#dlgCola[open]');
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 7 && document.querySelectorAll('#colaLista .cola-it[data-estado="error"]').length === 1, null, { timeout: 30000 });
    const b = await p.textContent('#colaEmpezar'), cos = await p.textContent('#colaCoste');
    afirmar(/^Leer todas \(≈ 15 consultas de IA\)$/.test(b), 'botón: ' + b);
    afirmar(/costará unas 15 consultas/.test(cos) && /borrador del mapa se hace sin IA/.test(cos) && /unas 2 consultas más/.test(cos) && /En total, unas 17/.test(cos), 'estimación: ' + cos);
    afirmar((await p.textContent('#colaLista .cola-it[data-nombre="alba-ilegible.pdf"]')).includes('No se ha podido abrir'), 'la escritura dañada no se marca');
    afirmar(!lecturas().length, 'se ha leído algo antes de pulsar «Leer todas»');
    await nadaEscrito(p, 'antes de leer');
  });

  await T.paso('«Leyendo 3 escrituras a la vez · k de 7 leídas»; sin IA a mitad: pausa con el aviso y lo leído guardado', async () => {
    await p.click('#colaEmpezar');
    // Varias escrituras a la vez (antes, una tras otra: «Leyendo 2 de 7»)
    await p.waitForFunction(() => /^Leyendo [23] escrituras a la vez · [0-2] de 7 leídas$/.test((document.querySelector('#colaProgresoTxt') || {}).textContent || ''), null, { timeout: 20000 });
    await capt(p, 'progreso-1440.png');
    await a390(p, 'progreso-390.png', 'progreso a 390 px');
    await p.waitForSelector('#colaPausa', { timeout: 30000 });
    const t = await p.textContent('#colaPausa');
    afirmar(t.includes('Sin IA disponible: faltan 4 escrituras. Puede seguir cuando haya cuota o créditos.'), 'aviso: ' + t);
    afirmar(/Saldo de créditos de IA: 0 \(hacen falta unos 2\)/.test(t) && /comprar créditos/.test(t), 'saldo de créditos en la pausa: ' + t);
    afirmar(/3 de 7 leídas/.test(await p.textContent('#colaProgresoTxt')), 'progreso en pausa: ' + await p.textContent('#colaProgresoTxt'));
    afirmar(lecturas().length === 3, 'lecturas antes de la pausa: ' + lecturas().join(', '));
    afirmar(await p.isVisible('#colaSeguir') && !(await p.$('#colaEmpezar')), 'falta «Seguir leyendo»');
    await capt(p, 'pausa-sin-ia-1440.png');
    await a390(p, 'pausa-sin-ia-390.png', 'pausa a 390 px');
    const g = await nadaEscrito(p, 'en la pausa');
    afirmar(g === 'error,pendiente,pendiente,pendiente,pendiente,propuesta,propuesta,propuesta', 'deben quedar guardadas las 3 lecturas, las 4 sin leer y la que no se pudo abrir: ' + g);
  });

  await T.paso('«Seguir leyendo» no vuelve a leer nada; la IA se acaba otra vez y faltan 2', async () => {
    agotada = false; seguido = true;
    await p.click('#colaSeguir');
    await p.waitForFunction(() => /faltan 2 escrituras/.test((document.querySelector('#colaPausa') || {}).textContent || ''), null, { timeout: 30000 });
    const L = lecturas();
    afirmar(L.length === 5 && new Set(L).size === 5, 'cada escritura se lee una vez: ' + L.join(', '));
    afirmar(/5 de 7 leídas/.test(await p.textContent('#colaProgresoTxt')), 'el progreso sigue la misma tanda: ' + await p.textContent('#colaProgresoTxt'));
    await nadaEscrito(p, 'en la segunda pausa');
  });

  await T.paso('al cerrar la página: vuelven las 5 leídas y se avisa de las 2 que faltan; al añadir los archivos solo se leen esas 2', async () => {
    con429 = false;
    await p.reload();
    await p.waitForSelector('#colaChip:not([hidden])', { timeout: 15000 });
    afirmar(/5 leídas · faltan 2 por leer: vuelva a añadir sus archivos/.test(await p.textContent('#colaChip')), 'chip: ' + await p.textContent('#colaChip'));
    const c = await cola(p);
    afirmar(c.filter((x) => x.estado === 'propuesta' && x.sinArchivo).length === 5 && c.filter((x) => x.estado === 'falta_archivo').length === 2 && c.filter((x) => x.estado === 'error').length === 1, 'cola recuperada: ' + JSON.stringify(c));
    await p.click('#colaChip');
    await p.waitForSelector('#dlgCola[open] #colaFaltaArchivo');
    afirmar(/Faltan 2 escrituras por leer/.test(await p.textContent('#colaFaltaArchivo')), 'aviso de las que faltan');
    afirmar(/sin las 2 que faltan/.test(await p.textContent('#colaBorrador')), 'el borrador no debe ofrecerse como completo: ' + await p.textContent('#colaBorrador'));
    await p.setInputFiles('#colaFichero', rutas);
    await p.waitForFunction(() => { const c = window.A360.cola(); return c.length === 8 && c.filter((x) => x.estado === 'propuesta' && !x.sinArchivo).length === 5 && c.filter((x) => x.estado === 'pendiente').length === 2; }, null, { timeout: 30000 });
    afirmar(lecturas().length === 5, 'se ha vuelto a leer: ' + lecturas().length);
    await p.click('#colaEmpezar');
    await p.waitForSelector('#colaBorResumen', { timeout: 40000 });
    const L = lecturas();
    afirmar(L.length === 7 && new Set(L).size === 7, 'cada escritura se lee una sola vez en total: ' + L.join(', '));
    afirmar(!L.includes('alba-ilegible.pdf'), 'la dañada no debe ir a la IA');
    await nadaEscrito(p, 'con el borrador abierto');
  });

  await T.paso('borrador: resumen, lo que no cuadra, la escritura que no se pudo leer y la vista previa (nada escrito)', async () => {
    const r = await p.textContent('#colaBorResumen');
    afirmar(r === '7 escrituras · 3 sociedades · 2 socios · 1 incumplimiento · 2 riesgos a revisar · 1 nota · 1 sin poder leer', 'resumen: ' + r);
    const conf = await p.$$eval('#colaConflictos li', (L) => L.map((x) => [x.dataset.tipo, x.textContent]));
    const pct = conf.find((x) => x[0] === 'porcentaje');
    afirmar(pct && /01\/02\/2021/.test(pct[1]) && /85 %/.test(pct[1]) && /90 %/.test(pct[1]), 'falta el conflicto de porcentajes: ' + JSON.stringify(conf));
    afirmar(conf.some((x) => x[0] === 'cargo' && x[1].includes(MARTA)), 'falta el cargo renovado sin nombramiento: ' + JSON.stringify(conf));
    afirmar((await p.textContent('#colaIlegibles')).includes('alba-ilegible.pdf'), 'falta la escritura que no se pudo leer');
    const socs = await p.$$eval('#colaPrevia .bor-soc', (L) => L.map((x) => x.dataset.soc));
    afirmar(socs.length === 3 && socs[0] === H, 'vista previa: ' + socs.join(' | '));
    const pat = await p.textContent(`#colaPrevia .bor-soc[data-soc="${H}"]`);
    afirmar(/Cabecera propuesta/.test(pat) && /60 %/.test(pat) && /manda esta/.test(pat) && /50 %/.test(pat), 'historia de socios de la patrimonial: ' + pat);
    afirmar((await p.textContent(`#colaPrevia .bor-soc[data-soc="${RE}"]`)).includes(MARTA), 'la renovación debe dejar la administración de Rentas');
    afirmar(/es socia de 2 sociedades/.test(await p.textContent('#colaCab')), 'cabecera: ' + await p.textContent('#colaCab'));
    const hall = await p.$$eval('#colaHallazgos .bor-hall', (L) => L.map((x) => [x.dataset.clase, x.querySelectorAll('.accion').length]));
    afirmar(JSON.stringify(hall) === '[["incumplimiento",1],["revisar",2],["nota",1]]', 'hallazgos: ' + JSON.stringify(hall));
    afirmar((await p.textContent('#colaHallazgos')).includes('Art. 108 LSC'), 'falta la norma del incumplimiento');
    afirmar(/Páginas que se guardarán como imagen: unas \d+ de \d+/.test(await p.textContent('#colaEspacio')), 'falta el espacio de las páginas');
    await capt(p, 'borrador-1440.png');
    await a390(p, 'borrador-390.png', 'borrador a 390 px');
    await nadaEscrito(p, 'en el borrador');
  });

  await T.paso('se desmarca un hallazgo y el resumen cambia sin escribir nada', async () => {
    await p.locator('#colaHallazgos .bor-hall[data-clase="nota"] input[type=checkbox]').uncheck();
    await p.waitForFunction(() => / 0 notas /.test(document.querySelector('#colaBorResumen').textContent + ' '), null, { timeout: 10000 });
    await nadaEscrito(p, 'tras desmarcar');
  });

  await T.paso('«Crear el mapa»: 3 sociedades sin repetir, socios de la última escritura y páginas guardadas', async () => {
    await p.click('#colaCrear');
    await p.waitForSelector('#lineasLista', { timeout: 60000 });
    const d = await docs(p), V = (pre) => Object.entries(d.docs).filter(([k]) => k.startsWith(pre)).map(([, v]) => v);
    const soc = V('sociedades/');
    afirmar(soc.length === 3 && new Set(soc.map((x) => x.nombre)).size === 3, 'sociedades: ' + soc.map((x) => x.nombre).join(' | '));
    const ob = soc.find((x) => x.nombre === OB), suma = ob.socios.reduce((a, x) => a + x.pct, 0);
    afirmar(Math.abs(suma - 100) < 0.01 && ob.socios_hist.length === 3, 'Obras: ' + JSON.stringify(ob.socios));
    afirmar(soc.find((x) => x.nombre === H).socios.find((x) => x.nombre === ANA).pct === 60, 'la patrimonial debe quedar con la compraventa');
    afirmar(soc.find((x) => x.nombre === RE).admin === MARTA, 'Rentas debe quedar con la administración renovada');
    afirmar(V('escrituras/').length === 7, 'escrituras: ' + V('escrituras/').length);
    afirmar(V('riesgos/').some((x) => x.norma === 'Art. 108 LSC') && !V('notas/').some((x) => /DNI/.test(x.titulo)), 'riesgos y notas: el hallazgo desmarcado no debe guardarse');
    const quedan = Object.entries(d.docs).filter(([k]) => k.startsWith('config/lectura-')).map(([, v]) => v.nombre + ':' + v.estado);
    afirmar(quedan.join() === 'alba-ilegible.pdf:error', 'las lecturas aplicadas deben borrarse (solo queda la que no se pudo leer): ' + quedan.join());
    afirmar(d.docs['config/general'].cabecera_confirmada && soc.find((x) => x.id === d.docs['config/general'].cabecera).nombre === H, 'cabecera');
    const pg = await p.textContent('#lotePaginas');
    afirmar(/^Páginas guardadas: (\d+) de \1\./.test(pg), 'páginas: ' + pg);
    afirmar(lecturas().length === 7, 'crear el mapa no debe gastar IA: ' + lecturas().length);
  });

  await T.paso('líneas a corregir: ordenadas por peso, con riesgos, actas, documentación y la revisión general con su coste', async () => {
    const L = await p.$$eval('#lineasLista .linea', (L) => L.map((x) => [x.dataset.tipo, +(x.querySelector('.linea-chips .chip:nth-child(2)').textContent.match(/^(\d+)/) || [])[1], x.textContent]));
    afirmar(L.length >= 5, 'líneas: ' + L.length);
    for (const t of ['riesgo', 'acta', 'documentacion']) afirmar(L.some((x) => x[0] === t), 'falta una línea de ' + t);
    afirmar(L.every((x, i) => !i || L[i - 1][1] >= x[1]), 'no están ordenadas por peso: ' + L.map((x) => x[1]).join(', '));
    afirmar(L[0][0] === 'riesgo' && L[0][2].includes('Participaciones intransmisibles'), 'la primera debe ser el incumplimiento: ' + L[0][2]);
    afirmar(L.some((x) => x[0] === 'acta' && x[2].includes('Toma de razón de una transmisión') && x[2].includes('Participaciones intransmisibles')), 'el acta debe decir qué riesgos cierra');
    afirmar(/^Revisión con IA \(≈ 2 consultas\)$/.test(await p.textContent('#lineasActTodo')), 'coste de la revisión con IA');
    await capt(p, 'lineas-1440.png');
    await a390(p, 'lineas-390.png', 'líneas a 390 px');
    await p.locator('#lineasLista .linea').first().locator('button').click();
    await p.waitForSelector('#dlg[open]', { timeout: 10000 });
    afirmar((await p.textContent('#dlg .modal-txt')).includes('Participaciones intransmisibles'), 'la línea no abre su riesgo');
    afirmar(await p.getAttribute('#tabs [data-v=riesgos]', 'aria-selected') === 'true', 'la línea no lleva a la pestaña de riesgos');
    await p.click('#dlgCerrar');
  });

  await T.paso('el mapa queda con las tres sociedades y la cola con las siete aplicadas', async () => {
    const st = await p.evaluate(() => ({ soc: window.A360.estado().soc.length, cola: window.A360.cola() }));
    afirmar(st.soc === 3, 'sociedades en la página: ' + st.soc);
    afirmar(st.cola.filter((x) => x.estado === 'aplicada').length === 7, 'cola: ' + JSON.stringify(st.cola));
  });

  await T.paso('empresa modelo: no se lee con IA, se puede registrar sin leer', async () => {
    await p.evaluate(() => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify('modelo')); localStorage.setItem('atalaya.empresa.activa', JSON.stringify('modelo')); });
    await p.goto('/mapa.html'); await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    const antes = lecturas().length;
    await p.setInputFiles('#fichero', rutas[1]);
    await p.waitForSelector('#dlgCola[open] #colaLista .cola-it[data-estado="pendiente"]', { timeout: 20000 });
    afirmar(!(await p.$('#colaEmpezar')), 'en la empresa modelo no debe salir «Leer todas»');
    afirmar((await p.textContent('#colaCuerpo')).includes('En la empresa modelo no se lee con IA'), 'falta el aviso de la empresa modelo');
    afirmar(await p.locator('#colaLista .cola-it button', { hasText: 'Registrar sin leer' }).count() === 1, 'falta «Registrar sin leer»');
    afirmar(lecturas().length === antes, 'la empresa modelo ha usado la IA');
    await p.evaluate(() => { sessionStorage.removeItem('atalaya.empresa.tab'); localStorage.removeItem('atalaya.empresa.activa'); });
  });

  await T.paso('sin errores de consola', async () => { const e = errores.filter((x) => !/status of 429|Invalid PDF structure/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}

// Límite de espacio por empresa (MAPA_MAX_EMPRESA_MB) pequeño: el borrador avisa de cuántas páginas caben y, al crear el
// mapa, se dice cuántas se han guardado y por qué no el resto (los datos sí entran)
const LARGA = ['alba-poderes-larga.pdf', Array.from({ length: 12 }, (_, i) => pagina(`ESCRITURA DE PODERES DE ALBA PATRIMONIAL PRUEBA, S.L. Pagina ${i + 1}. En Madrid, a 5 de mayo de 2024.`)),
  { sociedad: H, tipo: 'poder', fecha: '2024-05-05', protocolo: '800/2024', socios_despues: [], riesgos: [], resumen: 'Poderes (prueba).' }];
fs.writeFileSync(path.join(DIR, LARGA[0]), pdfTexto(LARGA[1])); tabla[LARGA[0]] = LARGA[2]; tabla.__espera = 0;
const S2 = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300', MAPA_MAX_EMPRESA_MB: '0.5' });
const nav2 = await abrirNavegador();
try {
  const { pagina: p, errores } = await nuevaPagina(nav2, S2.url);
  await alta(p, 'bloque-espacio@example.com', 'mapa');
  await T.paso('límite de espacio: el borrador dice cuántas páginas caben y «Páginas guardadas: X de Y» explica el resto', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles([rutas[0], rutas[1], path.join(DIR, LARGA[0])]);
    await p.waitForSelector('#colaEmpezar', { timeout: 30000 });
    await p.click('#colaEmpezar');
    await p.waitForSelector('#colaBorResumen', { timeout: 40000 });
    const e = await p.textContent('#colaEspacio');
    afirmar(/Páginas que se guardarán como imagen: unas 15 de 15/.test(e) && /Con ese límite caben unas \d+ páginas más/.test(e) && /ampliar el límite/.test(e), 'aviso de espacio: ' + e);
    await p.click('#colaCrear');
    await p.waitForSelector('#lineasLista', { timeout: 60000 });
    const t = await p.textContent('#lotePaginas'), m = t.match(/Páginas guardadas: (\d+) de (\d+)\./);
    afirmar(m && +m[1] < +m[2] && +m[2] === 15 && /ha llegado a su límite de espacio/.test(t) && /los datos de esas escrituras sí están en el mapa/.test(t), 'páginas: ' + t);
    const d = (await (await p.request.get('/api/mapa/principal')).json());
    afirmar(d.bytes <= 0.5 * 1024 * 1024, 'el mapa pasa del límite: ' + d.bytes);
    afirmar(Object.keys(d.docs).filter((k) => k.startsWith('sociedades/')).length === 2 && Object.keys(d.docs).filter((k) => k.startsWith('escrituras/')).length === 3, 'los datos deben entrar aunque falten páginas');
    // Medida para el dueño: tamaño de cada página guardada
    const esc = Object.entries(d.docs).filter(([k]) => k.startsWith('escrituras/')), kb = [];
    for (const [k, v] of esc) for (const n of (v.paginas || {}).ok || []) { const g = (await (await p.request.get(`/api/mapa/principal/d/paginas/${k.split('/')[1]}_${n}`)).json()).v; kb.push(Math.round(JSON.stringify(g).length / 1024)); }
    const media = Math.round(kb.reduce((a, x) => a + x, 0) / (kb.length || 1));
    console.log(`        guardadas ${m[1]} de ${m[2]} con MAPA_MAX_EMPRESA_MB=0.5 · KB por página guardada: ${kb.join(', ')} (media ${media} KB; unas ${Math.floor(1024 / (media || 1))} páginas por MB)`);
    await capt(p, 'limite-espacio-1440.png');
  });
  await T.paso('sin errores de consola (límite de espacio)', async () => { const e = errores.filter((x) => !/status of 413/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally {
  await nav2.close(); await S2.parar(); await IA.cerrar(); fs.rmSync(DIR, { recursive: true, force: true });
}
T.fin();
