// Atalaya · prueba en el navegador del final de la lectura en bloque del Mapa societario (servidor real + IA simulada,
// datos inventados):
//  · Sin conexión con el servidor a mitad de «Crear el mapa» (el navegador no recibe respuesta: «Failed to fetch»): cada
//    guardado se reintenta, después se espera al servidor y, si no vuelve, la creación se para con un mensaje llano (nunca
//    «Failed to fetch»), sin llevar a la revisión con IA como si el mapa existiera. Al volver la conexión, «Seguir creando el
//    mapa» continúa donde se paró y el mapa queda igual que el de una creación sin cortes: nada duplicado.
//  · Sin conexión durante la lectura con IA (el servidor no responde y no vuelve tras los reintentos automáticos): la
//    lectura se pone en pausa (no marca las escrituras como ilegibles) y sigue. Un corte suelto se reintenta solo (ver
//    mapa-lectura-fallos.mjs).
//  · Al terminar: «El mapa está creado», «Ver el mapa» (con su «?») abre la pestaña Mapa con las sociedades dibujadas, y las
//    pestañas de gestión interna (datos, lo que falta, foto de las estrategias, líneas a corregir) se preparan solas, sin IA.
//    La revisión con IA es opcional y no hace falta para ver el mapa. 1440 y 390 px sin desplazamiento horizontal.
//  · Lectura por partes de una escritura larga: los datos del encabezamiento (fecha, protocolo, tipo) los da la primera
//    parte y una parte posterior que cita otra escritura no los cambia; un socio repetido entre partes sale una vez; una
//    página que no existe en el documento no se cita.
// Uso: node pruebas/navegador/mapa-crear.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-crear-'));
const H = 'Cierzo Patrimonial Prueba, S.L.', OB = 'Cierzo Obras Prueba, S.L.', INV = 'Cierzo Inversiones Prueba, S.L.', ANA = 'Ana Cierzo Prueba', LUIS = 'Luis Cierzo Prueba';
const pagina = (cab) => [cab, ...RELLENO, ...RELLENO];
const ESC = [
  ['cierzo-patrimonial-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE CIERZO PATRIMONIAL PRUEBA, S.L. En Zaragoza, a 3 de marzo de 2014.'), pagina('ESTATUTOS (PRUEBA)')],
    { sociedad: H, tipo: 'constitución', fecha: '2014-03-03', protocolo: '10/2014', capital_despues: 3000, socios_despues: [{ nombre: ANA, pct: 40, pagina: 1 }, { nombre: LUIS, pct: 40, pagina: 1 }, { nombre: INV, pct: 20, es_sociedad: true, pagina: 1 }], administradores: [LUIS], pagina_administradores: 1,
      riesgos: [{ titulo: 'Cargo de administrador sin plazo', que: 'Los estatutos de prueba no fijan plazo.', clase: 'revisar', libro: 'LSC', articulo: '221', pagina: 2, nivel: 'ambar', tema: 'administracion' }, { titulo: 'Nota de prueba', que: 'Una nota (prueba).', clase: 'nota', pagina: 1, nivel: 'ambar', tema: 'otro' }], resumen: 'Constitución de la patrimonial (prueba).' }],
  // Sociedad que la patrimonial ya nombra como socia y que se crea después: al crearla, la patrimonial la enlaza
  ['cierzo-inversiones-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE CIERZO INVERSIONES PRUEBA, S.L. En Zaragoza, a 7 de julio de 2015.'), pagina('ESTATUTOS DE INVERSIONES (PRUEBA)')],
    { sociedad: INV, tipo: 'constitución', fecha: '2015-07-07', protocolo: '15/2015', socios_despues: [{ nombre: ANA, pct: 100, pagina: 1 }], administradores: [ANA], pagina_administradores: 1, riesgos: [{ titulo: 'Socio único sin declarar', que: 'No consta la unipersonalidad (prueba).', clase: 'incumplimiento', libro: 'LSC', articulo: '13', pagina: 2, nivel: 'rojo', tema: 'otro' }], resumen: 'Constitución de Inversiones (prueba).' }],
  ['cierzo-obras-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE CIERZO OBRAS PRUEBA, S.L. En Zaragoza, a 5 de mayo de 2016.')],
    { sociedad: OB, tipo: 'constitución', fecha: '2016-05-05', protocolo: '20/2016', socios_despues: [{ nombre: H, pct: 70, es_sociedad: true, pagina: 1 }, { nombre: ANA, pct: 30, pagina: 1 }], administradores: [ANA], pagina_administradores: 1,
      riesgos: [{ titulo: 'Participaciones sin numerar', que: 'Las participaciones no se numeran (prueba).', clase: 'incumplimiento', libro: 'LSC', articulo: '90', pagina: 1, nivel: 'rojo', tema: 'transmision' }], resumen: 'Constitución de Obras (prueba).' }],
  ['cierzo-obras-ampliacion.pdf', null,
    { sociedad: OB, tipo: 'ampliación', fecha: '2019-09-09', protocolo: '30/2019', socios_despues: [{ nombre: H, pct: 80, es_sociedad: true, pagina: 2 }, { nombre: ANA, pct: 20, pagina: 2 }], administradores: [ANA, LUIS], pagina_administradores: 3,
      riesgos: [{ titulo: 'Ampliación sin informe', que: 'No consta el informe (prueba).', clase: 'revisar', libro: 'LSC', articulo: '300', pagina: 3, nivel: 'ambar', tema: 'otro' }], resumen: 'Ampliación en Obras (prueba).' }],
  ['cierzo-patrimonial-compraventa.pdf', [pagina('ESCRITURA DE COMPRAVENTA DE PARTICIPACIONES DE CIERZO PATRIMONIAL PRUEBA, S.L. En Zaragoza, a 1 de junio de 2022.')],
    { sociedad: H, tipo: 'compraventa de participaciones', fecha: '2022-06-01', protocolo: '40/2022', socios_despues: [{ nombre: ANA, pct: 50, pagina: 1 }, { nombre: LUIS, pct: 30, pagina: 1 }, { nombre: INV, pct: 20, es_sociedad: true, pagina: 1 }], riesgos: [], resumen: 'Compraventa en la patrimonial (prueba).' }]
];
// Escritura escaneada de 45 páginas (3 partes). La 2.ª parte es un anexo que cita una escritura anterior (otra fecha y otro
// protocolo), repite un socio escrito de otra forma y da una página que no existe (99)
const LARGA = 'cierzo-larga-45.pdf', EVA = 'Eva Cierzo Prueba';
function lecturaLarga({ parte }) {
  if (!parte || parte.k === 1) return { sociedad: H, tipo: 'ampliación', fecha: '2023-02-02', protocolo: '50/2023', socios_despues: [{ nombre: ANA, pct: 60, pagina: 3 }, { nombre: LUIS, pct: 40, pagina: 3 }], riesgos: [{ titulo: 'Hallazgo de la página 4', que: 'Prueba.', clase: 'revisar', libro: 'LSC', articulo: '296', pagina: 4, nivel: 'ambar', tema: 'otro' }], resumen: 'Ampliación (prueba).' };
  if (parte.k === 2) return { sociedad: H, tipo: 'constitución', fecha: '2014-03-03', protocolo: '10/2014', socios_despues: [{ nombre: ANA, pct: 50, pagina: 25 }, { nombre: 'ANA CIERZO PRUEBA', pct: 50, pagina: 26 }, { nombre: LUIS, pct: 50, pagina: 25 }], riesgos: [{ titulo: 'Hallazgo de una página que no existe', que: 'Prueba.', clase: 'revisar', libro: 'LSC', articulo: '296', pagina: 99, nivel: 'ambar', tema: 'otro' }], resumen: '' };
  return { socios_despues: [{ nombre: ANA, pct: 50, pagina: 44 }, { nombre: LUIS, pct: 30, pagina: 44 }, { nombre: EVA, pct: 20, pagina: 44 }, { nombre: 'ANA CIERZO PRUEBA', pct: null, pagina: 45 }], riesgos: [], resumen: 'Ampliación (prueba): entra Eva en la página 44.' };
}
const tabla = { __espera: 120, [LARGA]: lecturaLarga };
fs.writeFileSync(path.join(DIR, LARGA), pdfEscaneado(45));
for (const [n, pags, r] of ESC) { fs.writeFileSync(path.join(DIR, n), pags ? pdfTexto(pags) : pdfEscaneado(4)); tabla[n] = r; }
const rutas = ESC.map(([n]) => path.join(DIR, n));

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · crear el mapa sin cortes, «Ver el mapa» y gestión interna');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const MSG = 'No hay conexión con el servidor de Atalaya';
const docs = async (p) => (await (await p.request.get('/api/mapa/principal')).json()).docs;
// Huella del mapa creado: lo que tiene que ser igual con y sin cortes (sin el historial, que es un registro)
async function huella(p) {
  const d = await docs(p), V = (pre) => Object.entries(d).filter(([k]) => k.startsWith(pre)).map(([, v]) => v);
  const pags = Object.values(V('escrituras/')).reduce((a, e) => a + ((e.paginas || {}).ok || []).length, 0);
  return JSON.stringify({
    sociedades: V('sociedades/').map((s) => `${s.nombre}|${(s.socios || []).map((x) => x.nombre + ' ' + x.pct + (x.ref ? ' → ' + ((d['sociedades/' + x.ref] || d['personas/' + x.ref] || {}).nombre || 'enlace roto') : '')).join(',')}|hist ${(s.socios_hist || []).length}|adm ${s.admin}|admh ${(s.admin_hist || []).length}`).sort(),
    escrituras: V('escrituras/').map((e) => e.nombre).sort(), paginasGuardadas: pags,
    riesgos: V('riesgos/').map((x) => x.titulo).sort(), notas: V('notas/').map((x) => x.titulo).sort(),
    docsoc: V('docsoc/').length, markdown: Object.keys(d).filter((k) => k.startsWith('markdown/')).length,
    faltantes: V('faltantes/').map((x) => x.documento).sort(),
    lecturas: Object.keys(d).filter((k) => k.startsWith('config/lectura-')).length
  }, null, 1);
}
async function preparar(p, correo) {
  // Reintentos y espera al servidor cortos para la prueba (en la aplicación: 0,5 + 1,5 + 3,5 + 7 s y hasta 90 s)
  await p.addInitScript(() => { window.A360_ESPERAS_RED = [60, 120, 240]; window.A360_ESPERA_SERVIDOR = 1500; window.A360_ESPERAS_IA = [60, 120]; });
  await alta(p, correo, 'mapa');
  await p.goto('/mapa.html');
  await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
  await p.fill('#vacioGrupo', 'Grupo Cierzo (prueba)');
  await p.click('#vacioGrupoGuardar');
  await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Cierzo'), null, { timeout: 10000 });
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
  await fc.setFiles(rutas);
  await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 5, null, { timeout: 30000 });
}
const leer = async (p) => { await p.click('#colaEmpezar'); await p.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 }); };
const sinScroll = async (p, donde) => {
  const r = await p.evaluate(() => { const out = [[document.documentElement.scrollWidth, innerWidth, 'página']]; for (const d of document.querySelectorAll('dialog[open]')) { out.push([d.scrollWidth, d.clientWidth, (d.id || 'dialog') + ' por dentro']); for (const x of d.querySelectorAll('.cola,.linea,.bor-caja,.pasos-act li')) out.push([x.scrollWidth, x.clientWidth + 1, x.className || x.tagName]); } return out; });
  for (const [a, b, q] of r) afirmar(a <= b + 1, `${donde} · ${q}: ancho ${a} > ${b}`);
};

let huellaNormal = null;
try {
  // ---------- Creación sin cortes: «Ver el mapa» y gestión interna ----------
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await preparar(p, 'crear-normal@example.com');
  await leer(p);

  await T.paso('«Crear el mapa»: «El mapa está creado», «Ver el mapa» destacado con su «?» y la revisión con IA aparte y opcional', async () => {
    await p.click('#colaCrear');
    await p.waitForSelector('#lineasVerMapa', { timeout: 60000 });
    afirmar((await p.textContent('#colaCuerpo h2')) === 'El mapa está creado', 'título: ' + (await p.textContent('#colaCuerpo h2')));
    afirmar(/^Mapa creado con 5 de 5 escrituras · 3 sociedades/.test(await p.textContent('#lineasResumen')), 'resumen: ' + (await p.textContent('#lineasResumen')));
    afirmar(await p.evaluate(() => { const b = document.getElementById('lineasVerMapa'); return b.classList.contains('oro') && !!b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q'); }), '«Ver el mapa» debe ser el botón principal y llevar su «?»');
    // «Ver el mapa» va antes que la revisión con IA y que las líneas a corregir
    afirmar(await p.evaluate(() => { const v = document.getElementById('lineasVerMapa'), r = document.getElementById('lineasActTodo'), l = document.getElementById('lineasLista'); return !!(v.compareDocumentPosition(r) & 4) && !!(v.compareDocumentPosition(l) & 4); }), '«Ver el mapa» no va primero');
    const rev = await p.textContent('#lineasActTodo');
    afirmar(/^Revisión con IA \(≈ \d+ consultas\)$/.test(rev) && !(await p.evaluate(() => document.getElementById('lineasActTodo').classList.contains('oro'))), 'revisión con IA: ' + rev);
    afirmar(await p.evaluate(() => { const b = document.getElementById('lineasActTodo'); return !!b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q'); }), 'la revisión con IA debe llevar su «?»');
    afirmar(/opcional/.test(await p.textContent('#lineasRevision')), 'la revisión con IA debe decir que es opcional');
  });

  await T.paso('las pestañas de gestión interna se preparan solas, sin IA: datos, lo que falta, foto de las estrategias y líneas', async () => {
    const antes = IA.peticiones.length;
    await p.waitForSelector('#lineasGestion[data-estado="ok"]', { timeout: 30000 });
    const pasosG = await p.$$eval('#lineasGestion li', (L) => L.map((x) => [x.dataset.paso, x.className, x.textContent]));
    afirmar(pasosG.length === 4 && pasosG.every((x) => x[1] === 'ok'), 'pasos: ' + JSON.stringify(pasosG));
    afirmar(/3 sociedades/.test(pasosG[0][2]), 'datos: ' + pasosG[0][2]);
    const d = await docs(p), F = Object.entries(d).filter(([k]) => k.startsWith('faltantes/')).map(([, v]) => v);
    afirmar(F.length > 0 && F.every((x) => x.estado === 'falta' && x.origen === 'automático'), 'lo que falta: ' + JSON.stringify(F.map((x) => [x.documento, x.estado, x.origen])));
    afirmar(new RegExp(`${F.length} documentos añadidos a «Lo que falta»`).test(pasosG[1][2]), 'documentación: ' + pasosG[1][2]);
    afirmar(/[1-9]\d* líneas? a corregir/.test(pasosG[3][2]), 'líneas: ' + pasosG[3][2]);
    afirmar(d['config/general'] && d['config/general'].gestion_creada, 'falta la marca de gestión creada');
    afirmar(IA.peticiones.length === antes, 'la gestión interna no debe usar IA');
    // Las líneas a corregir siguen ahí (con la documentación que falta) y no son un paso obligatorio
    const tipos = await p.$$eval('#lineasLista .linea', (L) => L.map((x) => x.dataset.tipo));
    afirmar(tipos.includes('riesgo') && tipos.includes('documentacion'), 'líneas: ' + tipos.join(','));
    await capt(p, 'crear-1-resultado-1440.png');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
    await sinScroll(p, 'resultado a 390 px');
    await capt(p, 'crear-2-resultado-390.png');
    await p.setViewportSize({ width: 1440, height: 900 });
  });

  await T.paso('«Ver el mapa» cierra la cola y abre la pestaña Mapa con las tres sociedades dibujadas', async () => {
    await p.click('#lineasVerMapa');
    await p.waitForFunction(() => !document.getElementById('dlgCola').open, null, { timeout: 5000 });
    afirmar(await p.getAttribute('#tabs [data-v=mapa]', 'aria-selected') === 'true', 'no se abre la pestaña Mapa');
    await p.waitForSelector('#v-mapa:not([hidden]) #red .nodo', { timeout: 10000 });
    const t = await p.textContent('#red');
    afirmar(t.includes('Cierzo Patrimonial') && t.includes('Cierzo Obras') && t.includes('Cierzo Inversiones'), 'sociedades dibujadas: ' + t.slice(0, 200));
    await capt(p, 'crear-3-mapa-1440.png');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
    await capt(p, 'crear-4-mapa-390.png');
    await p.setViewportSize({ width: 1440, height: 900 });
    // Lo que falta ya está en su pestaña, y las líneas a corregir siguen a mano desde el mapa
    await p.click('#tabs [data-v=docs]');
    const F = Object.values(await docs(p)).filter((v) => v && v.origen === 'automático' && v.estado === 'falta');
    afirmar((await p.textContent('#v-docs')).includes(F[0].documento), 'la pestaña de documentación no enseña lo que falta');
    await p.click('#btnLineas');
    await p.waitForSelector('#dlgCola[open] #lineasLista', { timeout: 5000 });
    await p.click('#dlgCola .cerrar');
  });
  huellaNormal = await huella(p);
  afirmar(/Cierzo Inversiones Prueba, S\.L\. 20 → Cierzo Inversiones Prueba, S\.L\./.test(huellaNormal), 'la patrimonial debe enlazar a Inversiones: ' + huellaNormal);
  await T.paso('sin errores de consola (creación sin cortes)', async () => { afirmar(!errores.length, errores.join('\n')); });

  // ---------- Sin conexión: en la lectura (pausa) y a mitad de «Crear el mapa» (seguir sin duplicar) ----------
  const { pagina: q, errores: errQ } = await nuevaPagina(nav, S.url);
  await preparar(q, 'crear-cortes@example.com');
  // Lectura: desde la 3.ª consulta de IA, un 502 sin cuerpo (lo que da el proxy cuando el servidor se está reiniciando)
  // hasta que se pulsa «Seguir leyendo»: los reintentos automáticos no bastan y la lectura se pone en pausa.
  // Creación: 1.er corte en la primera página de la sociedad nueva «Inversiones» (después de crearla y antes de que la
  // patrimonial la enlace); 2.º corte, al seguir, en el 3.er resumen de escritura (docsoc). Sin conexión, el navegador no
  // recibe respuesta («Failed to fetch»), tampoco de /api/health.
  let cortado = false, consultasIA = 0, iaCaida = true, docsocs = 0, intentosCorte = 0, urlCorte = null, invCreada = false;
  const cortes = [(r, u) => invCreada && r.method() === 'PUT' && u.includes('/d/paginas/'), (r, u) => r.method() === 'PUT' && u.includes('/d/docsoc/') && docsocs === 3];
  await q.route('**/api/**', (ruta) => {
    const r = ruta.request(), u = r.url();
    if (u.includes('/api/mapa/principal/ia') && r.method() === 'POST') { consultasIA++; if (iaCaida && consultasIA >= 3) return ruta.fulfill({ status: 502, body: '' }); }
    if (!cortado && r.method() === 'PUT' && u.includes('/d/sociedades/') && /"v":\{"id":"[^"]+","nombre":"Cierzo Inversiones/.test(r.postData() || '')) invCreada = true;
    if (!cortado && r.method() === 'PUT' && u.includes('/d/docsoc/')) docsocs++;
    if (!cortado && cortes.length && cortes[0](r, u)) { cortes.shift(); cortado = true; urlCorte = u; intentosCorte = 0; }
    if (cortado) { if (u === urlCorte) intentosCorte++; return ruta.abort('connectionreset'); }
    return ruta.continue();
  });

  await T.paso('sin conexión durante la lectura: pausa con un mensaje llano (no «ilegible») y se sigue sin repetir', async () => {
    await q.click('#colaEmpezar');
    await q.waitForSelector('#colaPausa', { timeout: 30000 });
    const t = await q.textContent('#colaPausa');
    afirmar(t.includes(MSG) && !/Failed to fetch/i.test(await q.textContent('#dlgCola')), 'pausa: ' + t);
    const c = await q.evaluate(() => window.A360.cola());
    afirmar(!c.some((x) => x.estado === 'error') && c.filter((x) => x.estado === 'pendiente').length === 3, 'cola: ' + JSON.stringify(c));
    const leidas = IA.peticiones.filter((x) => x.escritura).length;
    iaCaida = false;
    await q.click('#colaSeguir');
    await q.waitForSelector('#colaCrear:not([disabled])', { timeout: 60000 });
    afirmar(IA.peticiones.filter((x) => x.escritura).length === leidas + 3, 'al seguir solo se leen las 3 que faltaban');
  });

  await T.paso('sin conexión a mitad de «Crear el mapa»: se reintenta, se para con un mensaje llano y no se lleva a la revisión con IA', async () => {
    await q.click('#colaCrear');
    await q.waitForSelector('#lineasFallo', { timeout: 30000 });
    const dlg = await q.textContent('#dlgCola');
    afirmar(!/Failed to fetch|TypeError/i.test(dlg), 'se enseña el error del navegador: ' + dlg.slice(0, 300));
    afirmar((await q.textContent('#lineasFallo')).includes(MSG) && /Sus datos no se han perdido/.test(await q.textContent('#lineasFallo')), 'mensaje: ' + (await q.textContent('#lineasFallo')));
    afirmar(/^Escritas en el mapa: 1 de 5 escrituras\.$/.test(await q.textContent('#lineasResumen')), 'resumen: ' + (await q.textContent('#lineasResumen')));
    afirmar((await q.textContent('#lineasFallo')).includes('cierzo-inversiones-constitucion.pdf'), 'debe pararse en la escritura de Inversiones');
    afirmar(!(await q.$('#lineasActTodo')) && !(await q.$('#lineasVerMapa')) && !(await q.$('#lineasGestion')), 'con la creación a medias no se ofrece la revisión con IA ni «Ver el mapa»');
    afirmar(intentosCorte >= 4, 'el guardado cortado debe reintentarse: ' + intentosCorte);
    afirmar(/^Seguir creando el mapa \(4 escrituras\)$/.test(await q.textContent('#lineasSeguir')), 'botón: ' + (await q.textContent('#lineasSeguir')));
    afirmar(await q.evaluate(() => { const b = document.getElementById('lineasSeguir'); return !!b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q'); }), '«Seguir creando el mapa» debe llevar su «?»');
    await capt(q, 'crear-5-sin-conexion-1440.png');
  });

  await T.paso('vuelve la conexión y se sigue; un 2.º corte a mitad: se para otra vez y se sigue de nuevo', async () => {
    cortado = false;
    await q.click('#lineasSeguir');
    await q.waitForSelector('#lineasFallo', { timeout: 30000 });
    afirmar(/^Escritas en el mapa: 2 de 5 escrituras\.$/.test(await q.textContent('#lineasResumen')), 'resumen: ' + (await q.textContent('#lineasResumen')));
    afirmar(/^Seguir creando el mapa \(3 escrituras\)$/.test(await q.textContent('#lineasSeguir')), 'botón: ' + (await q.textContent('#lineasSeguir')));
    afirmar(intentosCorte >= 4, 'el 2.º guardado cortado debe reintentarse: ' + intentosCorte);
  });

  await T.paso('vuelve la conexión: «Seguir creando el mapa» termina y el mapa es igual que sin cortes (nada duplicado)', async () => {
    cortado = false;
    afirmar(!cortes.length, 'quedan cortes sin hacer');
    const antes = IA.peticiones.length;
    await q.click('#lineasSeguir');
    await q.waitForSelector('#lineasVerMapa', { timeout: 60000 });
    afirmar(/^Mapa creado con 5 de 5 escrituras · 3 sociedades/.test(await q.textContent('#lineasResumen')), 'resumen: ' + (await q.textContent('#lineasResumen')));
    await q.waitForSelector('#lineasGestion[data-estado="ok"]', { timeout: 30000 });
    const h2 = await huella(q);
    afirmar(h2 === huellaNormal, 'el mapa tras el corte no es igual al de una creación sin cortes:\n' + h2 + '\n---\n' + huellaNormal);
    afirmar(IA.peticiones.length === antes, 'seguir creando el mapa no debe gastar IA');
    const c = await q.evaluate(() => window.A360.cola());
    afirmar(c.filter((x) => x.estado === 'aplicada').length === 5, 'cola: ' + JSON.stringify(c));
  });
  await T.paso('sin errores de consola (con cortes, salvo los de red simulados)', async () => { const e = errQ.filter((x) => !/net::ERR_CONNECTION_RESET|Failed to load resource: (net::ERR_CONNECTION_RESET|the server responded with a status of 502)/.test(x)); afirmar(!e.length, e.join('\n')); });

  // ---------- Lectura por partes: el encabezamiento manda, sin socios repetidos ni páginas que no existen ----------
  const { pagina: m, errores: errM } = await nuevaPagina(nav, S.url);
  await T.paso('lectura por partes: fecha y protocolo de la primera parte, socios sin repetir y sin páginas inexistentes', async () => {
    await alta(m, 'crear-larga@example.com', 'mapa');
    await m.goto('/mapa.html');
    await m.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    const [fc] = await Promise.all([m.waitForEvent('filechooser'), m.click('#vacioSubir')]);
    await fc.setFiles([path.join(DIR, LARGA)]);
    await m.waitForSelector('#colaEmpezar', { timeout: 30000 });
    await m.click('#colaEmpezar');
    await m.waitForSelector('#colaCrear', { timeout: 60000 });
    afirmar(IA.peticiones.filter((x) => x.archivo === LARGA && x.parte).length === 3, 'la escritura larga debe leerse en 3 partes');
    const r = Object.values(await docs(m)).find((v) => v && v.nombre === LARGA && v.r).r;
    afirmar(r.fecha === '2023-02-02' && r.protocolo === '50/2023' && r.tipo === 'ampliación', 'encabezamiento: ' + JSON.stringify([r.fecha, r.protocolo, r.tipo]));
    afirmar(JSON.stringify(r.socios_despues.map((x) => x.nombre + ' ' + x.pct)) === JSON.stringify([ANA + ' 50', LUIS + ' 30', EVA + ' 20']), 'socios: ' + JSON.stringify(r.socios_despues));
    afirmar(r.riesgos.some((x) => x.titulo === 'Hallazgo de la página 4' && x.pagina === 4) && r.riesgos.find((x) => /no existe/.test(x.titulo)).pagina === null, 'páginas de los hallazgos: ' + JSON.stringify(r.riesgos.map((x) => [x.titulo, x.pagina])));
    afirmar(/entra Eva/.test(r.resumen), 'el resumen debe ser el de la última parte');
  });
  await T.paso('sin errores de consola (lectura por partes)', async () => { afirmar(!errM.length, errM.join('\n')); });
} finally {
  await nav.close(); await S.parar(); await IA.cerrar(); fs.rmSync(DIR, { recursive: true, force: true });
}
T.fin();
