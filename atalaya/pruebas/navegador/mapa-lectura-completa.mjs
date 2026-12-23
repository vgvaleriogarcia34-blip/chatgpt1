// Atalaya · prueba en el navegador de la lectura completa de las escrituras del Mapa societario y de la ayuda «?»
// (servidor real + IA simulada, datos inventados).
//  · Una escritura escaneada de 45 páginas se lee entera en 3 partes (1–20, 21–40, 41–45) a la vez: la IA simulada recibe
//    las 45 páginas, cada parte por separado con sus números de página reales (sin lo leído en las otras); aunque la última
//    parte no repita los hallazgos anteriores, la propuesta final (unida en el código) los conserva y trae los datos de las
//    últimas páginas.
//  · Una escritura con texto de 60 páginas (más de 60.000 caracteres) se lee en 2 partes y la IA ve todas las páginas; el
//    hallazgo de la página 58 llega a la propuesta.
//  · Un PDF con texto cuyas 2 últimas páginas no tienen texto (anexo escaneado): esas páginas van además como imagen.
//  · Otra escaneada de 41 páginas se queda sin IA (429) en su 2.ª parte, cuando las dos primeras escrituras ya están leídas:
//    pausa; al seguir solo se lee lo que falta (cada parte llega a la IA una sola vez en total).
//  · La cola dice en palabras llanas en qué punto está cada escritura («leyendo a la vez las páginas 1–20 y 21–40 de 45 ·
//    0 de 3 partes leídas») y deja abrirla.
//  · Ayuda «?»: al pasar el ratón, al llegar con el teclado y al tocar (390 px, sin desplazamiento horizontal); Escape la cierra.
//  · La administración ve las llamadas del mapa en «Costes de IA».
// Uso: node pruebas/navegador/mapa-lectura-completa.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-completa-'));
const SOC = 'Larga Prueba, S.L.', ANA = 'Ana Larga Prueba', LUIS = 'Luis Larga Prueba', EVA = 'Eva Larga Prueba';
const ESC = 'larga-escaneada-45.pdf', TXT = 'larga-texto-60.pdf', PAUSA = 'larga-pausa-41.pdf', MIXTA = 'mixta-texto-12.pdf';
const CLAUSULA = 'CLAUSULA FINAL DE PRUEBA: las participaciones no se pueden transmitir sin el consentimiento de la junta.';

// Escaneada de 45 páginas: cada parte «ve» solo sus páginas. La 3.ª parte devuelve los riesgos vacíos (los «olvida»)
function lecturaEscaneada({ parte }) {
  const base = { sociedad: SOC, tipo: 'ampliación', fecha: '2021-06-01', protocolo: '45/2021', resumen: 'Ampliación de prueba leída por partes.' };
  if (!parte) return Object.assign(base, { riesgos: [] });
  if (parte.k === 1) return Object.assign({}, base, { socios_despues: [{ nombre: ANA, pct: 50, pagina: 3 }, { nombre: LUIS, pct: 50, pagina: 3 }], administradores: [ANA], pagina_administradores: 4, riesgos: [{ titulo: 'Hallazgo de la página 2', que: 'Primera parte (prueba).', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: 2, nivel: 'ambar', tema: 'transmision' }] });
  if (parte.k === 2) return Object.assign({}, base, { riesgos: [{ titulo: 'Hallazgo de la página 2', que: 'Primera parte (prueba).', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: 2, nivel: 'ambar', tema: 'transmision' }, { titulo: 'Hallazgo de la página 33', que: 'Segunda parte (prueba).', clase: 'revisar', libro: 'LSC', articulo: '221', pagina: 33, nivel: 'ambar', tema: 'administracion' }] });
  return { sociedad: SOC, socios_despues: [{ nombre: ANA, pct: 40, pagina: 44 }, { nombre: LUIS, pct: 35, pagina: 44 }, { nombre: EVA, pct: 25, pagina: 44 }], administradores: [], capital_despues: 90000, riesgos: [{ titulo: 'Hallazgo de la página 45', que: 'Última parte (prueba).', clase: 'revisar', libro: 'LSC', articulo: '160', pagina: 45, nivel: 'ambar', tema: 'otro' }], resumen: 'Ampliación de prueba: entra Eva en la página 44.' };
}
// Texto de 60 páginas: el hallazgo solo sale si la IA recibe la página 58
function lecturaTexto({ texto }) {
  const r = { sociedad: SOC, tipo: 'compraventa de participaciones', fecha: '2022-02-02', protocolo: '60/2022', riesgos: [], resumen: 'Compraventa de prueba.' };
  if (texto.includes('CLAUSULA FINAL DE PRUEBA')) r.riesgos.push({ titulo: 'Cláusula de la página 58', que: 'Restricción a la transmisión (prueba).', clase: 'revisar', libro: 'LSC', articulo: '108', pagina: 58, cita: CLAUSULA, nivel: 'ambar', tema: 'transmision' });
  return r;
}
const lecturaPausa = ({ parte }) => ({ sociedad: SOC, tipo: 'nombramiento', fecha: '2023-03-03', protocolo: '41/2023', administradores: parte && parte.k === 3 ? [EVA] : [], pagina_administradores: parte && parte.k === 3 ? 41 : null, riesgos: [], resumen: 'Nombramiento de prueba.' });

// Texto con anexo sin texto: el hallazgo del anexo solo sale si llegan sus 2 páginas como imagen y el aviso de cuáles son
const lecturaMixta = ({ texto, imagenes }) => ({ sociedad: SOC, tipo: 'otra', fecha: '2024-04-04', protocolo: '12/2024', resumen: 'Escritura con anexo de prueba.',
  riesgos: imagenes === 2 && /Las páginas 11, 12 casi no tienen texto/.test(texto) ? [{ titulo: 'Hallazgo del anexo escaneado', que: 'Anexo (prueba).', clase: 'nota', pagina: 12, nivel: 'ambar', tema: 'otro' }] : [] });
const tabla = { __espera: 350, [ESC]: lecturaEscaneada, [TXT]: lecturaTexto, [PAUSA]: lecturaPausa, [MIXTA]: lecturaMixta };
fs.writeFileSync(path.join(DIR, MIXTA), pdfTexto(Array.from({ length: 12 }, (_, i) => (i >= 10 ? [] : [`PAGINA ${i + 1} DE LA ESCRITURA CON ANEXO DE LARGA PRUEBA, S.L.`, ...RELLENO, ...RELLENO, ...RELLENO]))));
fs.writeFileSync(path.join(DIR, ESC), pdfEscaneado(45));
fs.writeFileSync(path.join(DIR, PAUSA), pdfEscaneado(41));
const largo = Array.from({ length: 60 }, (_, i) => [`PAGINA ${i + 1} DE LA ESCRITURA DE COMPRAVENTA DE LARGA PRUEBA, S.L.`, ...RELLENO, ...RELLENO, ...RELLENO, ...(i === 57 ? [CLAUSULA] : [])]);
fs.writeFileSync(path.join(DIR, TXT), pdfTexto(largo));

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · lectura completa y ayuda');
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const de = (arch) => IA.peticiones.filter((x) => x.escritura && x.archivo === arch);
const cola = (p) => p.evaluate(() => window.A360.cola());
const lectura = async (p, arch) => { const d = (await (await p.request.get('/api/mapa/principal')).json()).docs; return Object.values(d).find((v) => v && v.nombre === arch && /^lectura-/.test(v.id || '')) || null; };

try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'completa-larga@example.com', 'consultora');
  await p.goto('/mapa.html');
  await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
  await p.fill('#vacioGrupo', 'Grupo Larga (prueba)');
  await p.click('#vacioGrupoGuardar');
  await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Larga'), null, { timeout: 10000 });

  // La 2.ª parte de la escritura PAUSA se queda sin IA una vez (como cuando se acaba la IA del día). Se leen varias
  // escrituras a la vez: el 429 se da cuando la escaneada de 45 y la de texto ya están leídas por la IA, para comprobarlas
  // enteras antes de la pausa
  let con429 = true;
  const leidas = (arch, n) => { const L = de(arch); return L.length === n && L.every((x) => x.t1); };
  await p.route('**/api/mapa/principal/ia', async (ruta) => {
    const b = ruta.request().postData() || '';
    if (con429 && b.includes('Archivo: ' + PAUSA) && b.includes('Parte 2 de 3')) {
      con429 = false;
      for (let i = 0; i < 600 && !(leidas(ESC, 3) && leidas(TXT, 2)); i++) await new Promise((r) => setTimeout(r, 100));
      return ruta.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Ha llegado al límite diario de IA de su cuenta (prueba).', cuota: 'cuenta-dia', creditos: 0, necesarios: 6 }) });
    }
    return ruta.continue();
  });

  await T.paso('tres escrituras largas añadidas: sin leer, con su estado claro, su coste por partes y «Ver la escritura»', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles([ESC, TXT, PAUSA, MIXTA].map((n) => path.join(DIR, n)));
    await p.waitForSelector('#dlgCola[open]');
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 4, null, { timeout: 60000 });
    afirmar(!IA.peticiones.length, 'se ha leído algo antes de «Leer todas»');
    // 45 escaneadas: 6 + 6 + 4; 60 con texto: 2 partes de 2; 41 escaneadas: 6 + 6 + 3; texto con 2 páginas como imagen: 3
    const b = await p.textContent('#colaEmpezar');
    afirmar(/^Leer todas \(≈ 38 consultas de IA\)$/.test(b), 'estimación: ' + b);
    const fila = await p.textContent(`#colaLista .cola-it[data-nombre="${ESC}"]`);
    afirmar(/Añadida · sin leer/.test(fila) && /la IA leerá sus 45 páginas en 3 partes/.test(fila) && /≈ 16 consultas/.test(fila), 'fila de la escaneada: ' + fila);
    afirmar(/todas las páginas/.test(await p.textContent('#colaPasos')), 'los pasos no dicen que se leen todas las páginas');
    // Se puede abrir antes de leerla, sin gastar IA
    await p.click(`#colaLista .cola-it[data-nombre="${ESC}"] .cola-ac button:has-text("Ver la escritura")`);
    await p.waitForSelector('#dlgVisor[open] .visor-hoja[data-pagina="1"] img', { timeout: 20000 });
    await capt(p, 'completa-1-visor.png');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('#dlgVisor[open]'));
    afirmar(!IA.peticiones.length, 'abrir la escritura no debe leerla con IA');
    await capt(p, 'completa-2-cola.png');
  });

  await T.paso('ayuda «?»: con el ratón, con el teclado y Escape; accesible y sin tapar los clics', async () => {
    const q = '#colaEmpezar + .ayuda-q';
    await p.waitForSelector(q);
    afirmar(await p.getAttribute(q, 'aria-describedby') === 'ayudaBurbuja', 'el «?» no referencia la burbuja');
    afirmar(await p.getAttribute(q, 'aria-label') === 'Ayuda', 'el «?» no tiene nombre accesible');
    afirmar((await p.textContent(q)) === '', 'el «?» no debe añadir texto a la página');
    await p.hover(q);
    await p.waitForSelector('#ayudaBurbuja:popover-open', { timeout: 5000 });
    const t = await p.textContent('#ayudaBurbuja');
    afirmar(/todas las páginas/.test(t) && /Crear el mapa/.test(t), 'texto de la ayuda: ' + t);
    afirmar(await p.getAttribute('#ayudaBurbuja', 'role') === 'tooltip', 'la burbuja no es role=tooltip');
    afirmar(await p.evaluate(() => getComputedStyle(document.querySelector('#ayudaBurbuja')).pointerEvents) === 'none', 'la burbuja no debe recibir clics');
    await capt(p, 'completa-3-ayuda-raton.png');
    await p.mouse.move(2, 2);
    await p.waitForFunction(() => !document.querySelector('#ayudaBurbuja:popover-open'));
    afirmar((await p.textContent('#ayudaBurbuja')) === '', 'la burbuja oculta conserva el texto');
    // Teclado: del botón «Añadir más escrituras» al «?» de al lado con Tab
    await p.focus('#colaAnadir');
    await p.keyboard.press('Tab');
    afirmar(await p.evaluate(() => document.activeElement.classList.contains('ayuda-q') && document.activeElement.previousElementSibling.id === 'colaAnadir'), 'el «?» no recibe el foco con Tab');
    await p.waitForSelector('#ayudaBurbuja:popover-open', { timeout: 5000 });
    afirmar(/Elige más PDF/.test(await p.textContent('#ayudaBurbuja')), 'ayuda de «Añadir más escrituras»');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('#ayudaBurbuja:popover-open'));
    afirmar(await p.evaluate(() => !!document.querySelector('#dlgCola[open]')), 'Escape en la ayuda no debe cerrar la cola');
    // Pulsar el «?» no hace lo del botón de al lado (no se pone a leer)
    await p.click(q);
    await p.waitForSelector('#ayudaBurbuja:popover-open');
    afirmar(!IA.peticiones.length && !(await p.$('#colaLista .cola-it[data-estado="leyendo"]')), 'el «?» ha empezado la lectura');
    await p.click('#colaResumen');
    await p.waitForFunction(() => !document.querySelector('#ayudaBurbuja:popover-open'));
    // Las filas y los botones de cada escritura también tienen su «?»
    const n = await p.$$eval('#colaLista .cola-ac button.btn', (L) => L.filter((b) => b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q')).length);
    afirmar(n >= 6, 'botones de las filas con «?»: ' + n);
  });

  await T.paso('«Leer todas»: varias escrituras a la vez; la escaneada de 45 páginas, entera en 3 partes, con el progreso por páginas', async () => {
    await p.click('#colaEmpezar');
    await p.waitForFunction(() => /^Leyendo [23] escrituras a la vez · \d de 4 leídas · \d+ de 9 partes$/.test((document.querySelector('#colaProgresoTxt') || {}).textContent || ''), null, { timeout: 30000 });
    await p.waitForFunction(() => /«larga-escaneada-45\.pdf»: leyendo (a la vez )?las páginas [0-9–, y]+ de 45 · [0-2] de 3 partes leídas/.test((document.querySelector('#colaProgresoPag') || {}).textContent || ''), null, { timeout: 30000 });
    const fila = await p.textContent(`#colaLista .cola-it[data-nombre="${ESC}"]`);
    afirmar(/Leyendo con IA/.test(fila) && /La IA está (preparando las páginas|leyendo (a la vez )?las páginas [0-9–, y]+ de 45) · [0-2] de 3 partes leídas/.test(fila), 'fila durante la lectura: ' + fila);
    await capt(p, 'completa-4-leyendo.png');
    await p.waitForFunction((n) => { const it = document.querySelector(`#colaLista .cola-it[data-nombre="${n}"]`); return it && it.dataset.estado === 'propuesta'; }, ESC, { timeout: 60000 });
    const L = de(ESC);
    afirmar(L.length === 3, 'consultas de la escaneada: ' + L.length);
    const P = L.slice().sort((a, b) => a.parte.k - b.parte.k);
    afirmar(P.map((x) => `${x.parte.k}:${x.parte.desde}-${x.parte.hasta}/${x.parte.total}`).join(' ') === '1:1-20/45 2:21-40/45 3:41-45/45', 'partes: ' + L.map((x) => JSON.stringify(x.parte)).join(' '));
    afirmar(P.map((x) => x.imagenes).join('+') === '20+20+5', 'imágenes enviadas: ' + P.map((x) => x.imagenes).join('+'));
    // Cada parte por separado: sin lo leído en las demás (la unión la hace el código) y con sus números de página reales
    afirmar(P.every((x) => !/LEÍDO HASTA AHORA/.test(x.texto) && !/Hallazgo de la página/.test(x.texto)), 'una parte ha recibido lo leído en otra');
    afirmar(/la primera imagen es la página 21/.test(P[1].texto) && /la primera imagen es la página 41/.test(P[2].texto), 'una parte no dice el número real de sus páginas');
    afirmar(!/no son el principio de la escritura/.test(P[0].texto) && /no son el principio de la escritura/.test(P[1].texto), 'la cabecera debe venir de la primera parte');
    afirmar(P.every((x) => x.stream), 'las lecturas largas deben ir en streaming');
    const fin = await p.textContent(`#colaLista .cola-it[data-nombre="${ESC}"]`);
    afirmar(/Leída · por revisar/.test(fin) && /Leída entera \(45 páginas\)/.test(fin), 'fila al terminar: ' + fin);
  });

  await T.paso('propuesta de la escaneada: datos de las últimas páginas y nada perdido de las primeras', async () => {
    const g = await lectura(p, ESC);
    afirmar(g && g.estado === 'propuesta' && !g.parcial, 'lectura guardada: ' + JSON.stringify(g && { estado: g.estado, parcial: g.parcial }));
    const r = g.r, tit = (r.riesgos || []).map((x) => x.titulo).sort();
    afirmar(tit.join('|') === 'Hallazgo de la página 2|Hallazgo de la página 33|Hallazgo de la página 45', 'hallazgos: ' + tit.join('|'));
    afirmar((r.socios_despues || []).map((x) => `${x.nombre}:${x.pct}:${x.pagina}`).join(',') === `${ANA}:40:44,${LUIS}:35:44,${EVA}:25:44`, 'socios: ' + JSON.stringify(r.socios_despues));
    afirmar((r.administradores || []).join() === ANA && r.pagina_administradores === 4, 'la administración de la página 4 se ha perdido: ' + JSON.stringify(r.administradores));
    afirmar(r.capital_despues === 90000 && r.fecha === '2021-06-01' && /página 44/.test(r.resumen), 'datos: ' + JSON.stringify(r));
  });

  await T.paso('la escritura con texto de 60 páginas: 2 partes, la IA ve las 60 y el hallazgo de la página 58 llega', async () => {
    await p.waitForFunction((n) => { const it = document.querySelector(`#colaLista .cola-it[data-nombre="${n}"]`); return it && it.dataset.estado === 'propuesta'; }, TXT, { timeout: 60000 });
    const L = de(TXT);
    afirmar(L.length === 2 && L.every((x) => x.parte && x.parte.de === 2 && x.imagenes === 0), 'partes del texto: ' + L.map((x) => JSON.stringify(x.parte)).join(' '));
    afirmar(L[0].parte.desde === 1 && L[1].parte.hasta === 60 && L[1].parte.desde === L[0].parte.hasta + 1, 'partes no seguidas');
    for (let i = 1; i <= 60; i++) afirmar(L.filter((x) => x.texto.includes(`## Página ${i}\n`)).length === 1, `la página ${i} no se ha enviado una sola vez`);
    afirmar(L.every((x) => x.texto.length < 100000), 'una parte con texto pasa de 100.000 caracteres');
    const r = (await lectura(p, TXT)).r;
    afirmar((r.riesgos || []).some((x) => x.pagina === 58 && x.cita === CLAUSULA), 'falta el hallazgo de la página 58: ' + JSON.stringify(r.riesgos));
  });

  await T.paso('sin IA en la 2.ª parte de otra escritura: pausa, lo leído guardado y al seguir no se relee nada', async () => {
    await p.waitForSelector('#colaPausa', { timeout: 60000 });
    const fila = await p.textContent(`#colaLista .cola-it[data-nombre="${PAUSA}"]`);
    const g = await lectura(p, PAUSA), res = Object.keys((g && g.parcial && g.parcial.res) || {}).sort().join();
    // La 1.ª parte leída; la 2.ª (la del 429) no; la 3.ª, según iba cuando llegó el 429 (ya en la IA, sigue y se guarda)
    afirmar(g && g.estado === 'pendiente' && g.parcial && g.parcial.v === 2 && g.parcial.total === 41 && g.parcial.partes === 3 && (res === '0' || res === '0,2'), 'lectura a medias guardada: ' + JSON.stringify(g && g.parcial));
    const falta = res === '0' ? '21–40 y 41' : '21–40';
    afirmar(new RegExp(`Leída a medias: ${res === '0' ? 1 : 2} de 3 partes`).test(fila) && fila.includes(`solo las páginas que faltan: ${falta} de 41`), 'fila en pausa: ' + fila);
    afirmar(fila.includes(`≈ ${res === '0' ? 9 : 6} consultas`), 'lo que falta cuesta solo las partes sin leer: ' + fila);
    // Las otras dos escrituras se leyeron enteras antes de la pausa (la cuarta, según le dio tiempo a empezar); nada con error
    const c = await cola(p), leidasYa = c.filter((x) => x.estado === 'propuesta').map((x) => x.nombre);
    afirmar(leidasYa.includes(ESC) && leidasYa.includes(TXT) && !c.some((x) => x.estado === 'error') && c.find((x) => x.nombre === PAUSA).estado === 'pendiente', 'estado en la pausa: ' + JSON.stringify(c));
    await capt(p, 'completa-5-pausa.png');
    await p.click('#colaSeguir');
    // Al terminar todas se abre solo el borrador del mapa
    await p.waitForFunction((n) => window.A360.cola().some((x) => x.nombre === n && x.estado === 'propuesta'), PAUSA, { timeout: 60000 });
    await p.waitForSelector('#colaCrear', { timeout: 20000 });
    const L = de(PAUSA);
    afirmar(L.map((x) => x.parte.k).sort().join() === '1,2,3', 'cada parte una sola vez en la IA: ' + L.map((x) => x.parte.k).join());
    afirmar(L.reduce((a, x) => a + x.imagenes, 0) === 41, 'imágenes: ' + L.map((x) => x.imagenes).join('+'));
    const r = (await lectura(p, PAUSA)).r;
    afirmar((r.administradores || []).join() === EVA && r.pagina_administradores === 41, 'administración de la página 41: ' + JSON.stringify(r));
  });

  await T.paso('PDF con texto y anexo sin texto: una consulta con el texto y las 2 páginas del anexo como imagen', async () => {
    await p.waitForFunction((n) => window.A360.cola().some((x) => x.nombre === n && x.estado === 'propuesta'), MIXTA, { timeout: 60000 });
    const L = de(MIXTA);
    afirmar(L.length === 1 && !L[0].parte && L[0].imagenes === 2, 'consultas de la mixta: ' + JSON.stringify(L.map((x) => [x.parte, x.imagenes])));
    const r = (await lectura(p, MIXTA)).r;
    afirmar((r.riesgos || []).some((x) => x.pagina === 12), 'falta el hallazgo del anexo: ' + JSON.stringify(r.riesgos));
  });

  await T.paso('390 px: la cola y la ayuda caben sin desplazamiento horizontal; tocar el «?» la enseña', async () => {
    await p.click('#colaVolver');
    await p.waitForSelector('#colaLista');
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(250);
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, ...[...document.querySelectorAll('#dlgCola .cola-it, #dlgCola .cola-ac')].map((x) => x.scrollWidth - x.clientWidth)]);
    afirmar(w[0] <= w[1] && w.slice(2).every((d) => d <= 1), 'anchos a 390 px: ' + w.join(','));
    const q = await p.$(`#colaLista .cola-it[data-nombre="${ESC}"] .cola-ac .ayuda-q`);
    await q.scrollIntoViewIfNeeded();
    await q.click();
    await p.waitForSelector('#ayudaBurbuja:popover-open');
    const b = await p.evaluate(() => { const r = document.querySelector('#ayudaBurbuja').getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
    afirmar(b[0] >= 15 && b[1] <= b[2] - 15, 'la burbuja se sale de la pantalla: ' + b.join(','));
    await capt(p, 'completa-6-390-ayuda.png');
    await p.click('#colaResumen');
    await p.setViewportSize({ width: 1440, height: 900 });
  });

  await T.paso('mapa creado: pestañas con «?» por dentro (ratón y teclado) y botones principales con su «?», también a 390 px', async () => {
    await p.click('#colaBorrador');
    await p.waitForSelector('#colaCrear:not([disabled])', { timeout: 30000 });
    await p.click('#colaCrear');
    await p.waitForSelector('#lineasLista', { timeout: 120000 });
    await p.click('#dlgCola .cerrar');
    await p.waitForSelector('#tabs:not([hidden]) [data-v="riesgos"]', { timeout: 20000 });
    const tabs = await p.$$eval('#tabs [role="tab"]', (L) => L.map((b) => [b.dataset.v, !!b.dataset.ayuda, b.classList.contains('ayuda-dentro'), !!(b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q'))]));
    afirmar(tabs.length >= 10 && tabs.every((t) => t[1] && t[2] && !t[3]), 'pestañas: ' + JSON.stringify(tabs));
    afirmar(await p.evaluate(() => getComputedStyle(document.querySelector('#tabs [data-v="riesgos"]'), '::after').content) === '"?"', 'la pestaña no dibuja el «?»');
    afirmar((await p.textContent('#tabs [data-v="riesgos"]')) === 'Riesgos', 'el «?» no debe cambiar el texto de la pestaña');
    // Ratón
    await p.hover('#tabs [data-v="riesgos"]');
    await p.waitForSelector('#ayudaBurbuja:popover-open', { timeout: 5000 });
    afirmar(/página donde está/.test(await p.textContent('#ayudaBurbuja')), 'ayuda de «Riesgos»: ' + await p.textContent('#ayudaBurbuja'));
    afirmar(await p.getAttribute('#tabs [data-v="riesgos"]', 'aria-describedby') === 'ayudaBurbuja', 'la pestaña no se describe con la burbuja');
    await capt(p, 'completa-8-pestana-raton.png');
    await p.mouse.move(2, 400);
    await p.waitForFunction(() => !document.querySelector('#ayudaBurbuja:popover-open') && !document.querySelector('#tabs [aria-describedby]'));
    // Teclado: Tab desde «Riesgos» llega a «Supuestos» y enseña su ayuda
    await p.focus('#tabs [data-v="riesgos"]');
    await p.keyboard.press('Tab');
    afirmar(await p.evaluate(() => document.activeElement.dataset.v) === 'supuestos', 'el foco no llega a «Supuestos»');
    await p.waitForSelector('#ayudaBurbuja:popover-open', { timeout: 5000 });
    afirmar(/Simula compras/.test(await p.textContent('#ayudaBurbuja')), 'ayuda de «Supuestos» con el teclado');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('#ayudaBurbuja:popover-open'));
    // Botones principales también, y el «?» de «Actualizar todo» en la misma línea que el botón
    for (const id of ['btnActTodo', 'subirNueva', 'btnCriterio', 'ctaSubir']) afirmar(await p.evaluate((i) => { const b = document.getElementById(i); return !!(b && b.dataset.ayuda && b.nextElementSibling && b.nextElementSibling.classList.contains('ayuda-q')); }, id), 'sin «?»: ' + id);
    const misma = async () => p.evaluate(() => { const b = document.getElementById('btnActTodo').getBoundingClientRect(), q = document.querySelector('#btnActTodo + .ayuda-q').getBoundingClientRect(); return q.top < b.bottom && q.bottom > b.top && q.left >= b.right - 1; });
    afirmar(await misma(), 'el «?» de «Actualizar todo» no está al lado del botón');
    await capt(p, 'completa-9-mapa.png');
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(300);
    for (const v of ['mapa', 'riesgos', 'docs', 'cta']) {
      await p.click(`#tabs [data-v="${v}"]`);
      await p.waitForTimeout(200);
      const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      afirmar(w[0] <= w[1], `390 px, pestaña ${v}: ancho ${w[0]} > ${w[1]}`);
      await capt(p, `completa-10-390-${v}.png`);
    }
    afirmar(await misma(), '390 px: el «?» de «Actualizar todo» no está al lado del botón');
    await p.mouse.move(2, 400);
    await p.setViewportSize({ width: 1440, height: 900 });
  });

  await T.paso('la administración ve las llamadas del mapa en «Costes de IA», con imágenes y coste', async () => {
    const { pagina: a } = await nuevaPagina(nav, S.url);
    const r = await a.request.post('/api/admin/login', { data: { password: CLAVE_ADMIN } });
    afirmar(r.ok(), 'entrada de administración');
    await a.goto('/admin.html');
    await a.waitForSelector('#iaCosT tr[data-funcion="mapa"]', { timeout: 20000 });
    const fila = await a.textContent('#iaCosT tr[data-funcion="mapa"]');
    const celdas = await a.$$eval('#iaCosT tr[data-funcion="mapa"] td', (L) => L.map((x) => x.textContent.trim()));
    // 3 + 2 + 3 + 1 consultas que llegaron a la IA (la del 429 no) y 45 + 41 + 2 imágenes
    afirmar(/completa-larga@example\.com/.test(fila) && celdas[2] === '9' && celdas[6] === '88' && /€/.test(celdas[7]), 'fila de costes: ' + celdas.join(' | '));
    if (CAPT) await a.locator('#iaCosBox').screenshot({ path: path.join(CAPT, 'completa-7-costes.png') });
    await a.context().close();
  });

  await T.paso('sin errores de consola', async () => { const e = errores.filter((x) => !/status of 429/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally {
  T.fin();
  await nav.close(); await S.parar(); await IA.cerrar();
  fs.rmSync(DIR, { recursive: true, force: true });
}
