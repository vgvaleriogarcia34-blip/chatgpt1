// Atalaya · prueba en el navegador de las escrituras del Mapa societario (servidor real + IA simulada, datos inventados)
// Nombre del grupo en el mapa vacío → 5 escrituras a la vez y 2 más mientras se leen → las 7 llegan a «propuesta» y se aplican
// una a una → cabecera propuesta con su motivo, confirmada y cambiada → páginas guardadas de un PDF con texto y de uno
// escaneado → el riesgo abre el visor en la página citada con el pasaje subrayado en amarillo → una escritura larga respeta el
// espacio del mapa → el selector de la barra dice «Grupo / cliente» → 390 px sin desplazamiento horizontal.
// Uso: node pruebas/navegador/mapa-escrituras.mjs [carpeta de capturas]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';
import { pdfTexto, pdfEscaneado, posLinea, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-escrituras-'));
const H = 'Ribera Patrimonial Prueba, S.L.', OB = 'Obras Ribera Prueba, S.L.', RE = 'Rentas Ribera Prueba, S.L.', SE = 'Servicios Ribera Prueba, S.L.';
const CLAUSULA = 'Articulo 15. Las participaciones seran intransmisibles durante toda la vida de la sociedad.';
const DNI = 'El compareciente se identifica con su DNI, que el notario examina.';
const pagina = (cab, extra) => [cab, ...RELLENO, ...(extra || []), ...RELLENO];
// Escritura: nombre de archivo, páginas (líneas) y la propuesta que «lee» la IA simulada
const ESC = [
  ['ribera-obras-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE OBRAS RIBERA PRUEBA, S.L. En Madrid, a 2 de mayo de 2016.', ['Ribera Patrimonial Prueba, S.L. suscribe el ochenta por ciento.', 'Dona Ana Ribera Prueba suscribe el veinte por ciento.'])],
    { sociedad: OB, tipo: 'constitución', fecha: '2016-05-02', protocolo: '200/2016', capital_despues: 10000, participaciones_despues: 1000, socios_despues: [{ nombre: H, pct: 80, es_sociedad: true, pagina: 1 }, { nombre: 'Ana Ribera Prueba', pct: 20, pagina: 1 }], administradores: ['Ana Ribera Prueba'], pagina_administradores: 1,
      riesgos: [{ titulo: 'Plazo de convocatoria sin fijar', que: 'Los estatutos de prueba no fijan el plazo.', clase: 'revisar', libro: 'LSC', articulo: '167', pagina: 1, cita: 'La junta se convocara cuando lo decida el consejo de la luna.', nivel: 'ambar' }], resumen: 'Constitución de Obras Ribera (prueba).' }],
  ['ribera-patrimonial-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE RIBERA PATRIMONIAL PRUEBA, S.L. En Madrid, a 10 de marzo de 2015.'), pagina('ESTATUTOS SOCIALES (PRUEBA)', ['Articulo 14. La sociedad se regira por estos estatutos de prueba.', CLAUSULA, 'Articulo 16. El ejercicio social coincide con el ano natural.'])],
    { sociedad: H, tipo: 'constitución', fecha: '2015-03-10', protocolo: '100/2015', capital_despues: 60000, participaciones_despues: 6000, socios_despues: [{ nombre: 'Ana Ribera Prueba', pct: 50, pagina: 1 }, { nombre: 'Luis Ribera Prueba', pct: 50, pagina: 1 }], administradores: ['Luis Ribera Prueba'], pagina_administradores: 1,
      riesgos: [{ titulo: 'Participaciones intransmisibles', que: 'Los estatutos hacen intransmisibles las participaciones.', clase: 'incumplimiento', libro: 'LSC', articulo: '108', registro_rechazaria: true, pagina: 2, cita: CLAUSULA, nivel: 'rojo', tema: 'transmision' }], resumen: 'Constitución de la patrimonial (prueba).' }],
  ['ribera-rentas-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE RENTAS RIBERA PRUEBA, S.L. En Madrid, a 4 de abril de 2017.', [DNI, 'Inscrita en el Registro Mercantil de Madrid (prueba).'])],
    { sociedad: RE, tipo: 'constitución', fecha: '2017-04-04', protocolo: '300/2017', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 1 }], administradores: ['Luis Ribera Prueba'], riesgos: [{ titulo: 'Firmante identificado solo con su DNI', que: 'Un firmante se identifica con su DNI.', clase: 'irregularidad', pagina: 1, cita: DNI, nivel: 'rojo' }], resumen: 'Constitución de Rentas Ribera (prueba).' }],
  ['ribera-servicios-constitucion.pdf', [pagina('ESCRITURA DE CONSTITUCION DE SERVICIOS RIBERA PRUEBA, S.L. En Madrid, a 9 de junio de 2018.')],
    { sociedad: SE, tipo: 'constitución', fecha: '2018-06-09', protocolo: '400/2018', socios_despues: [{ nombre: H, pct: 70, es_sociedad: true, pagina: 1 }, { nombre: 'Marta Tercera Prueba', pct: 30, pagina: 1 }], administradores: ['Ana Ribera Prueba'], riesgos: [], resumen: 'Constitución de Servicios Ribera (prueba).' }],
  ['ribera-obras-ampliacion.pdf', [pagina('ESCRITURA DE AMPLIACION DE CAPITAL DE OBRAS RIBERA PRUEBA, S.L. En Madrid, a 1 de febrero de 2021.')],
    { sociedad: OB, tipo: 'ampliación', fecha: '2021-02-01', protocolo: '500/2021', socios_despues: [{ nombre: H, pct: 85, es_sociedad: true, pagina: 1 }, { nombre: 'Ana Ribera Prueba', pct: 15, pagina: 1 }], riesgos: [{ titulo: 'Operación vinculada sin valorar', que: 'La patrimonial suscribe sin informe de valoración.', clase: 'incumplimiento', libro: 'LIS', articulo: '18', pagina: 1, nivel: 'rojo' }], resumen: 'Ampliación de Obras Ribera (prueba).' }]
];
const MAS = [
  ['ribera-rentas-nombramiento.pdf', [pagina('ESCRITURA DE NOMBRAMIENTO DE ADMINISTRADOR DE RENTAS RIBERA PRUEBA, S.L. En Madrid, a 3 de marzo de 2022.')],
    { sociedad: RE, tipo: 'nombramiento', fecha: '2022-03-03', protocolo: '600/2022', socios_despues: [], administradores: ['Ana Ribera Prueba'], riesgos: [], resumen: 'Nombramiento en Rentas Ribera (prueba).' }],
  ['ribera-servicios-escaneada.pdf', null,
    { sociedad: SE, tipo: 'compraventa de participaciones', fecha: '2023-09-12', protocolo: '700/2023', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 2 }], riesgos: [{ titulo: 'Anotar la compraventa en el libro registro de socios', que: 'La transmisión debe anotarse en el libro registro (prueba).', clase: 'revisar', libro: 'LSC', articulo: '104', pagina: 2, cita: 'El precio se pagara en diez anos sin garantia.', caja: [0.1, 0.3, 0.75, 0.36], nivel: 'ambar' }], resumen: 'Compraventa en Servicios Ribera (prueba).' }]
];
const LARGA = ['ribera-larga-poderes.pdf', Array.from({ length: 40 }, (_, i) => pagina(`ESCRITURA DE PODERES DE RIBERA PATRIMONIAL PRUEBA, S.L. Pagina ${i + 1}. En Madrid, a 5 de mayo de 2024.`, i === 29 ? ['Se confieren al apoderado facultades para vender todos los inmuebles de la sociedad.'] : [])),
  { sociedad: H, tipo: 'poder', fecha: '2024-05-05', protocolo: '800/2024', socios_despues: [], riesgos: [{ titulo: 'Poder para vender todos los inmuebles', que: 'Poder muy amplio (prueba).', clase: 'revisar', libro: 'RRM', articulo: '94', pagina: 30, cita: 'Se confieren al apoderado facultades para vender todos los inmuebles de la sociedad.', nivel: 'rojo' }], resumen: 'Poderes (prueba).' }];
const tabla = { __espera: 600,
  // Revisión con el criterio de los tres textos: la IA simulada llama «irregularidad» (sin artículo) a lo del DNI y mantiene el resto
  __revisar: (L) => ({ revision: L.map((x) => /DNI/.test(x.titulo) ? { id: x.id, clase: 'irregularidad', libro: null, articulo: null, motivo: 'Identificación con DNI.' } : { id: x.id, clase: 'incumplimiento', libro: 'LSC', articulo: '108', registro_rechazaria: true, motivo: 'Cláusula prohibida.' }) }) };
for (const [n, pags, r] of [...ESC, ...MAS, LARGA]) { fs.writeFileSync(path.join(DIR, n), pags ? pdfTexto(pags) : pdfEscaneado(3)); tabla[n] = r; }
const ruta = (n) => path.join(DIR, n);

const IA = await arrancarIAEscrituras(tabla);
const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
const T = pasos('Mapa societario · escrituras');
const estados = (p) => p.$$eval('#colaLista .cola-it', (L) => L.map((x) => [x.dataset.nombre, x.dataset.estado]));
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
const sinScroll = async (p, donde) => {
  const r = await p.evaluate(() => { const out = [[document.documentElement.scrollWidth, innerWidth, 'página']]; for (const d of document.querySelectorAll('dialog[open]')) { const b = d.getBoundingClientRect(); out.push([Math.round(b.right), innerWidth, d.id || 'dialog'], [d.scrollWidth, d.clientWidth, (d.id || 'dialog') + ' por dentro']); for (const x of d.querySelectorAll('.modal-txt,.cola,.visor,.modal-img')) out.push([x.scrollWidth, x.clientWidth, (d.id || 'dialog') + ' ' + x.className]); } return out; });
  for (const [a, b, q] of r) afirmar(a <= b + 1, `${donde} · ${q}: ancho ${a} > ${b}`);
};
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'escrituras-ribera@example.com', 'mapa');

  await T.paso('el mapa vacío pide el nombre del grupo y lo pone en el título', async () => {
    await p.goto('/mapa.html');
    await p.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
    await capt(p, 'grupo-nombre-1440.png');
    await p.fill('#vacioGrupo', 'Grupo Ribera (prueba)');
    await p.click('#vacioGrupoGuardar');
    await p.waitForFunction(() => document.querySelector('#titMapa em') && document.querySelector('#titMapa em').textContent.includes('Grupo Ribera'), null, { timeout: 10000 });
    const d = await (await p.request.get('/api/mapa/principal')).json();
    afirmar(d.docs['config/general'] && d.docs['config/general'].grupo.nombre === 'Grupo Ribera (prueba)', 'no se guardó config/general.grupo');
    afirmar(!(await p.$('#vacioPasoGrupo')), 'sigue pidiendo el nombre');
  });

  await T.paso('cinco escrituras a la vez: cola con estimación de IA antes de empezar, ordenada por fecha', async () => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    afirmar(fc.isMultiple(), 'el selector no admite varios archivos');
    await fc.setFiles(ESC.map(([n]) => ruta(n)));
    await p.waitForSelector('#dlgCola[open]');
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 5, null, { timeout: 30000 });
    const b = await p.textContent('#colaEmpezar');
    afirmar(/≈ 10 consultas/.test(b), 'estimación de IA: ' + b);
    afirmar(/costará unas 10 consultas/.test(await p.textContent('#colaCoste')), 'falta el aviso de coste');
    const orden = (await estados(p)).map((x) => x[0]);
    afirmar(orden[0] === 'ribera-patrimonial-constitucion.pdf' && orden[4] === 'ribera-obras-ampliacion.pdf', 'orden por fecha: ' + orden.join(', '));
    afirmar(!IA.peticiones.length, 'se ha leído algo antes de empezar');
    await capt(p, 'cola-escrituras-1440.png');
  });

  await T.paso('se añaden dos más mientras la cola se lee y las siete llegan a «propuesta»', async () => {
    await p.click('#colaEmpezar');
    await p.waitForSelector('#colaLista .cola-it[data-estado="leyendo"]', { timeout: 15000 });
    await p.setInputFiles('#colaFichero', MAS.map(([n]) => ruta(n)));
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it').length === 7, null, { timeout: 15000 });
    const enMarcha = (await estados(p)).filter((x) => x[1] !== 'propuesta').length;
    afirmar(enMarcha >= 3, 'las nuevas no se añadieron con la cola en marcha');
    await p.waitForFunction(() => window.A360.cola().filter((x) => x.estado === 'propuesta').length === 7, null, { timeout: 60000 });
    const lecturas = IA.peticiones.filter((x) => x.escritura);
    afirmar(lecturas.length === 7, 'lecturas: ' + lecturas.length);
    afirmar(lecturas.find((x) => x.archivo === 'ribera-servicios-escaneada.pdf').imagenes === 3, 'el escaneado no fue como imagen');
    afirmar(lecturas.find((x) => x.archivo === 'ribera-obras-constitucion.pdf').imagenes === 0, 'el PDF con texto fue como imagen');
    await capt(p, 'cola-propuestas-1440.png');
  });

  await T.paso('las siete propuestas se aplican una a una (cuatro sociedades, ninguna repetida)', async () => {
    // Abrir antes una propuesta posterior (la ampliación de Obras, cuya sociedad aún no existe) y volver no la deja en «nueva»
    // Con «Leer todas», al terminar se abre el borrador del mapa; la revisión una a una sigue en la cola
    await p.waitForSelector('#colaBorResumen', { timeout: 20000 });
    await p.click('#colaVolver');
    await p.locator('#colaLista .cola-it[data-nombre="ribera-obras-ampliacion.pdf"] button', { hasText: 'Revisar' }).click();
    afirmar((await p.textContent('#colaAplicar')) === 'Crear la sociedad en el mapa', 'antes de su constitución, la ampliación propone crearla');
    await p.click('#colaVolver');
    await p.click('#colaRevisar');
    for (let i = 0; i < 7; i++) {
      await p.waitForSelector('#colaAplicar', { timeout: 10000 });
      const nombre = await p.textContent('#colaCuerpo .cola-tit');
      if (i === 0) { afirmar(nombre === 'ribera-patrimonial-constitucion.pdf', 'primera: ' + nombre); afirmar((await p.textContent('#colaAplicar')) === 'Crear la sociedad en el mapa', 'la primera crea la sociedad'); }
      if (nombre === 'ribera-obras-ampliacion.pdf') afirmar((await p.textContent('#colaAplicar')) === 'Aplicar al mapa', 'la ampliación debe ir a la sociedad que ya está');
      await p.click('#colaAplicar');
      await p.waitForFunction((n) => { const t = document.querySelector('#colaCuerpo .cola-tit'); return !t || t.textContent !== n || !document.querySelector('#colaAplicar'); }, nombre, { timeout: 20000 });
    }
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="aplicada"]').length === 7, null, { timeout: 20000 });
    const st = await p.evaluate(() => ({ soc: window.A360.estado().soc.map((x) => x.nombre), esc: window.A360.estado().esc.length }));
    afirmar(st.soc.length === 4, 'sociedades: ' + st.soc.join(' | '));
    afirmar(st.esc === 7, 'escrituras: ' + st.esc);
  });

  await T.paso('cabecera propuesta con motivo y escritura; se confirma y se cambia con un clic', async () => {
    await p.waitForSelector('#cabPropCola', { timeout: 10000 });
    const t = await p.textContent('#cabPropCola');
    afirmar(t.includes('Cabecera sin confirmar') && t.includes('Ribera Patrimonial') && t.includes('es socia de 3 sociedades del grupo') && /escritura de 20\d\d, p\. \d/.test(t), 'propuesta: ' + t);
    await capt(p, 'cabecera-propuesta-1440.png');
    await p.click('#cabConfirmarCola');
    await p.waitForFunction(() => /Cabecera: Ribera Patrimonial/.test((document.querySelector('#cabChip') || {}).textContent || ''), null, { timeout: 10000 });
    await p.click('#dlgCola .cerrar');
    await p.click('#cabCambiar');
    const elegirCab = (t) => p.$eval('#dlg select[aria-label="Sociedad cabecera"]', (s, t) => { s.value = [...s.options].find((o) => o.text.includes(t)).value; }, t);
    await elegirCab('Obras Ribera');
    await p.click('#cabConfirmar');
    await p.waitForFunction(() => /Cabecera: Obras Ribera/.test(document.querySelector('#cabChip').textContent), null, { timeout: 10000 });
    await elegirCab('Ribera Patrimonial');
    await p.click('#cabConfirmar');
    await p.waitForFunction(() => /Cabecera: Ribera Patrimonial/.test(document.querySelector('#cabChip').textContent), null, { timeout: 10000 });
    await p.click('#dlgCerrar');
    const cfg = (await (await p.request.get('/api/mapa/principal')).json()).docs['config/general'];
    afirmar(cfg.cabecera_confirmada && cfg.grupo.nombre === 'Grupo Ribera (prueba)', 'config/general: ' + JSON.stringify(cfg));
  });

  await T.paso('el PDF con texto y el escaneado tienen sus páginas guardadas como imagen', async () => {
    const d = (await (await p.request.get('/api/mapa/principal')).json());
    afirmar(!Object.keys(d.docs).some((k) => k.startsWith('paginas/')), 'las páginas no deben viajar en la carga inicial');
    const esc = Object.entries(d.docs).filter(([k]) => k.startsWith('escrituras/')).map(([k, v]) => Object.assign({ id: k.split('/')[1] }, v));
    const tamanos = [];
    for (const n of ['ribera-patrimonial-constitucion', 'ribera-servicios-escaneada']) {
      const e = esc.find((x) => x.nombre === n); afirmar(e && e.paginas, 'sin índice de páginas: ' + n);
      afirmar(e.paginas.ok.length === e.paginas.total, `${n}: ${e.paginas.ok.length} de ${e.paginas.total}`);
      for (const k of e.paginas.ok) { const v = (await (await p.request.get(`/api/mapa/principal/d/paginas/${e.id}_${k}`)).json()).v; afirmar(v && /^data:image\/jpeg;base64,/.test(v.img) && v.w >= 900, 'página sin imagen: ' + n + ' ' + k); tamanos.push(Math.round(JSON.stringify(v).length / 1024)); }
    }
    console.log('        tamaño de cada página guardada (KB):', tamanos.join(', '), '· mapa:', Math.round(d.bytes / 1024), 'KB');
  });

  await T.paso('el riesgo abre el visor en la página citada con la cláusula subrayada en amarillo', async () => {
    await p.click('#tabs [data-v=riesgos]');
    await p.locator('#listaRiesgos .riesgo', { hasText: 'Participaciones intransmisibles' }).click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-estado="marcada"]', { timeout: 15000 });
    afirmar((await p.textContent('#dlg .modal-txt')).includes('«' + CLAUSULA + '»'), 'falta la cita subrayada en el texto');
    await p.click('#rVerPagina');
    await p.waitForSelector('#dlgVisor[open] .visor-hoja[data-pagina="2"][data-estado="marcada"] img', { timeout: 15000 });
    const m = await p.$eval('#dlgVisor .visor-marca', (el) => { const r = el.getBoundingClientRect(), q = el.parentElement.getBoundingClientRect(); return { top: (r.top - q.top) / q.height, bottom: (r.bottom - q.top) / q.height, color: getComputedStyle(el).backgroundColor }; });
    const L = posLinea(1 + RELLENO.length + 1); // línea de la cláusula: cabecera, relleno, artículo 14, cláusula
    afirmar(m.top <= L.top + 0.004 && m.bottom >= L.bottom - 0.004 && m.bottom - m.top < 0.04, `subrayado fuera de la cláusula: ${JSON.stringify(m)} frente a ${JSON.stringify(L)}`);
    afirmar(/rgba\(255, 230, 0/.test(m.color), 'el subrayado no es amarillo: ' + m.color);
    afirmar((await p.textContent('#dlgVisor .visor-num')) === 'Página 2 de 2', 'página del visor');
    await capt(p, 'visor-subrayado-1440.png');
    await p.click('#dlgVisor .visor-nav button[aria-label="Página anterior"]');
    await p.waitForSelector('#dlgVisor .visor-hoja[data-pagina="1"][data-estado="ok"] img');
    await p.click('#dlgVisor .cerrar'); await p.click('#dlgCerrar');
  });

  await T.paso('si el pasaje no está en la página se dice «Pasaje no localizado en la imagen»; el escaneado usa la caja de la IA', async () => {
    await p.locator('#listaRiesgos .riesgo', { hasText: 'Plazo de convocatoria sin fijar' }).click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-estado="ok"]', { timeout: 15000 });
    afirmar((await p.textContent('#dlg .modal-img')).includes('Pasaje no localizado en la imagen'), 'falta el aviso de pasaje no localizado');
    afirmar(!(await p.$('#dlg .modal-img .visor-marca')), 'subraya un sitio que no es');
    await p.click('#dlgCerrar');
    await p.locator('#listaRiesgos .riesgo', { hasText: 'Anotar la compraventa' }).click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-pagina="2"][data-estado="marcada"]', { timeout: 15000 });
    await p.click('#dlgCerrar');
  });

  await T.paso('criterio de los tres textos: DNI sin artículo y LIS quedan como nota; el art. 108 LSC es incumplimiento', async () => {
    const st = await p.evaluate(() => ({ rie: window.A360.estado().rie.map((r) => [r.titulo, r.clase, r.norma || '']), not: window.A360.estado().not.map((n) => n.titulo) }));
    afirmar(st.not.includes('Firmante identificado solo con su DNI'), 'el DNI debía ser nota: ' + JSON.stringify(st));
    afirmar(st.not.includes('Operación vinculada sin valorar'), 'lo que cita la LIS debía ser nota');
    afirmar(!st.rie.some((r) => /DNI|vinculada/.test(r[0])), 'una nota se ha guardado como riesgo');
    afirmar(st.rie.some((r) => r[0] === 'Participaciones intransmisibles' && r[1] === 'incumplimiento' && r[2] === 'Art. 108 LSC'), 'el art. 108 LSC debía ser incumplimiento: ' + JSON.stringify(st.rie));
    await p.click('#tabs [data-v=riesgos]');
    afirmar(!(await p.textContent('#listaRiesgos')).includes('DNI'), 'la nota sale entre los riesgos');
    afirmar((await p.textContent('#listaNotas')).includes('Firmante identificado solo con su DNI'), 'falta la nota en su lista aparte');

    await p.evaluate(() => document.getElementById('notasRiesgos').scrollIntoView());
    await capt(p, 'riesgos-nota-e-incumplimiento-1440.png');
    await p.locator('#listaNotas .riesgo', { hasText: 'DNI' }).click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-estado="marcada"]', { timeout: 15000 });
    afirmar((await p.textContent('#dlg .modal-txt')).includes('no cita un artículo'), 'falta el motivo de la nota');
    await capt(p, 'visor-nota-1440.png');
    await p.click('#dlgCerrar');
  });

  await T.paso('«Revisar con el criterio de los tres textos» propone y solo aplica al confirmar', async () => {
    const d = (await (await p.request.get('/api/mapa/principal')).json()).docs;
    const e = Object.entries(d).find(([k, v]) => k.startsWith('escrituras/') && v.nombre === 'ribera-rentas-constitucion');
    const ev = { nombre: 'ribera-rentas-constitucion.pdf', esc: e[0].split('/')[1], pagina: 1, cita: DNI };
    await p.request.put('/api/mapa/principal/d/riesgos/viejo1', { data: { v: { id: 'viejo1', soc: d[Object.keys(d).find((k) => k.startsWith('sociedades/') && d[k].nombre === RE)].id, nivel: 'rojo', alcance: 'fisura', titulo: 'Irregularidad: firmante identificado con DNI', que: 'Antiguo.', porque: '', accion: '', estado: 'abierto', ev, fuente: ev.nombre } } });
    await p.reload(); await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    await p.click('#tabs [data-v=riesgos]');
    await p.click('#btnCriterio');
    await p.waitForSelector('#critLista', { timeout: 20000 });
    const t = await p.textContent('#critLista');
    afirmar(t.includes('Irregularidad → Nota') && t.includes('no cita un artículo'), 'propuesta: ' + t);
    const antes = (await (await p.request.get('/api/mapa/principal')).json()).docs;
    afirmar(antes['riesgos/viejo1'], 'cambió algo antes de confirmar');
    await capt(p, 'criterio-propuesta-1440.png');
    await p.click('#critAplicar');
    await p.waitForFunction(() => !document.getElementById('dlg').open, null, { timeout: 15000 });
    const despues = (await (await p.request.get('/api/mapa/principal')).json()).docs;
    afirmar(!despues['riesgos/viejo1'] && despues['notas/ntviejo1'], 'no se aplicó la reclasificación');
  });

  await T.paso('Documentación: cada escritura se abre en el visor; los socios enlazan a su página', async () => {
    await p.click('#tabs [data-v=docs]');
    afirmar(await p.locator('#listaEsc [data-esc]').count() === 7, 'faltan enlaces «Ver» en las escrituras');
    await p.locator('#listaEsc details').first().evaluate((d) => { d.open = true; });
    await p.locator('#listaEsc [data-esc]').first().click();
    await p.waitForSelector('#dlgVisor[open] .visor-hoja img', { timeout: 15000 });
    await p.click('#dlgVisor .cerrar');
    await p.click('#tabs [data-v=mapa]');
    await p.locator('#red .nodo', { hasText: 'Obras Ribera' }).click();
    await p.locator('#panel .enlace-p').first().click();
    await p.waitForSelector('#dlgVisor[open] .visor-hoja img', { timeout: 15000 });
    await p.click('#dlgVisor .cerrar');
  });

  await T.paso('a 390 px: cola, visor y mapa sin desplazamiento horizontal', async () => {
    const { pagina: m, ctx } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await m.request.post('/api/login', { data: { email: 'escrituras-ribera@example.com', password: 'contrasena-de-prueba' } });
    await m.goto('/mapa.html'); await m.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    afirmar((await m.textContent('#titMapa')).includes('Grupo Ribera'), 'título a 390 px');
    await sinScroll(m, 'mapa');
    await m.evaluate(() => window.A360.vista('riesgos'));
    await m.locator('#listaRiesgos .riesgo', { hasText: 'Participaciones intransmisibles' }).click();
    await m.click('#rVerPagina');
    await m.waitForSelector('#dlgVisor[open] .visor-hoja[data-estado="marcada"] img', { timeout: 15000 });
    await sinScroll(m, 'visor');
    await m.evaluate(() => document.querySelector('#dlgVisor .visor-hoja').scrollIntoView());
    await capt(m, 'visor-subrayado-390.png');
    await m.click('#dlgVisor .cerrar'); await m.click('#dlgCerrar');
    await m.evaluate(() => window.A360.vista('docs'));
    const [fc] = await Promise.all([m.waitForEvent('filechooser'), m.click('#subirNueva')]);
    await fc.setFiles([ruta('ribera-rentas-constitucion.pdf'), ruta('ribera-obras-ampliacion.pdf'), ruta('ribera-servicios-escaneada.pdf')]);
    await m.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 3, null, { timeout: 30000 });
    await sinScroll(m, 'cola');
    await capt(m, 'cola-escrituras-390.png');
    await m.click('#dlgCola .cerrar');
    await m.waitForSelector('#colaChip:not([hidden])', { timeout: 5000 }).catch(() => null);
    afirmar(await m.isVisible('#colaChip'), 'falta el aviso de la cola al cerrarla');
    await m.click('#colaChip');
    await m.waitForSelector('#dlgCola[open]');
    await m.click('#dlgCola .cerrar');
    await m.click('#cabCambiar');
    await m.waitForSelector('#dlg[open] #cabProp');
    await sinScroll(m, 'cabecera');
    await capt(m, 'cabecera-390.png');
    await ctx.close();
  });

  await T.paso('Consultora: el selector de la barra dice «Grupo / cliente»', async () => {
    const { pagina: q, ctx } = await nuevaPagina(nav, S.url);
    await alta(q, 'escrituras-consultora@example.com', 'consultora');
    await q.goto('/mapa.html'); await q.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    await q.waitForSelector('#account .emp-btn', { state: 'attached' });
    afirmar(/grupo \/ cliente/.test(await q.getAttribute('#account .emp-btn', 'title')), 'título del selector');
    afirmar((await q.textContent('#account .emp-menu .acc-head b')) === 'Grupo / cliente', 'cabecera del menú del selector');
    await ctx.close();
    const { pagina: m, ctx: c2 } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await alta(m, 'escrituras-vacio-390@example.com', 'mapa');
    await m.goto('/mapa.html'); await m.waitForSelector('#vacioPasoGrupo', { timeout: 15000 });
    afirmar((await m.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'mapa vacío a 390 px con desplazamiento');
    await capt(m, 'grupo-nombre-390.png');
    await c2.close();
  });

  await T.paso('empresa modelo: la página guardada del ejemplo se abre subrayada y la carpeta está desactivada', async () => {
    await p.evaluate(() => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify('modelo')); localStorage.setItem('atalaya.empresa.activa', JSON.stringify('modelo')); });
    await p.goto('/mapa.html'); await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    afirmar((await p.textContent('#titMapa')).includes('Grupo Valdenorte'), 'nombre del grupo de ejemplo');
    afirmar((await p.textContent('#cabChip')).startsWith('Cabecera: '), 'la cabecera del ejemplo debe estar confirmada');
    await p.click('#tabs [data-v=riesgos]');
    await p.locator('#listaRiesgos .riesgo', { hasText: 'cargo es gratuito' }).click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-pagina="5"][data-estado="marcada"]', { timeout: 15000 });
    await p.click('#dlgCerrar');
    afirmar((await p.textContent('#listaNotas')).includes('DNI'), 'falta la nota del ejemplo');
    afirmar(/empresa modelo/.test(await p.getAttribute('#btnCarpeta', 'title')) && await p.isHidden('#btnCarpetaAct'), 'la carpeta debe estar desactivada en la empresa modelo');
    await p.click('#btnCarpeta'); await p.waitForSelector('#dlg[open] #carpetaPanel');
    afirmar(await p.isDisabled('#carpetaLocal'), 'se puede conectar una carpeta en la empresa modelo');
    await p.click('#dlgCerrar');
    await p.evaluate(() => { sessionStorage.removeItem('atalaya.empresa.tab'); localStorage.removeItem('atalaya.empresa.activa'); });
  });

  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}

// Escritura larga con poco espacio: se guardan la citada y las primeras que caben; el resto queda «no guardada» y el mapa
// no pasa del límite de la empresa
const S2 = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300', MAPA_MAX_EMPRESA_MB: '0.4' });
const nav2 = await abrirNavegador();
try {
  const { pagina: p, errores } = await nuevaPagina(nav2, S2.url);
  await alta(p, 'escrituras-larga@example.com', 'mapa');
  await T.paso('escritura larga: guarda la página citada y las primeras que caben, sin pasar del límite de la empresa', async () => {
    tabla.__espera = 0;
    await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#vacioSubir')]);
    await fc.setFiles(ruta(LARGA[0]));
    await p.waitForSelector('#colaEmpezar', { timeout: 30000 });
    await p.click('#colaEmpezar');
    await p.waitForSelector('#colaRevisar', { timeout: 30000 });
    await p.click('#colaRevisar');
    afirmar((await p.textContent('#colaPlan')).includes('40 páginas'), 'falta el aviso de escritura larga');
    await p.click('#colaAplicar');
    await p.waitForSelector('#colaLista .cola-it[data-estado="aplicada"]', { timeout: 30000 });
    const d = await (await p.request.get('/api/mapa/principal')).json();
    const e = Object.values(d.docs).find((x) => x && x.nombre === 'ribera-larga-poderes');
    afirmar(e && e.paginas && e.paginas.total === 40 && e.paginas.ok.includes(30) && e.paginas.ok.length < 40 && e.paginas.motivo, 'índice: ' + JSON.stringify(e && e.paginas));
    afirmar(d.bytes <= 0.4 * 1024 * 1024, 'el mapa pasa del límite: ' + d.bytes);
    console.log(`        guardadas ${e.paginas.ok.join(', ')} de ${e.paginas.total} (${e.paginas.motivo}) · mapa ${Math.round(d.bytes / 1024)} KB de ${0.4 * 1024} KB`);
    await p.click('#dlgCola .cerrar');
    await p.click('#tabs [data-v=riesgos]');
    await p.locator('#listaRiesgos .riesgo').first().click();
    await p.waitForSelector('#dlg[open] .modal-img .visor-hoja[data-pagina="30"][data-estado="marcada"]', { timeout: 15000 });
    await p.click('#rVerPagina');
    await p.waitForSelector('#dlgVisor[open] .visor-hoja[data-pagina="30"]');
    await p.click('#dlgVisor .visor-nav button[aria-label="Página anterior"]');
    await p.waitForSelector('#dlgVisor .visor-hoja[data-pagina="29"][data-estado="falta"]');
    afirmar(/Página no guardada en Atalaya/.test(await p.textContent('#dlgVisor .visor-hoja')), 'falta el aviso de página no guardada');
  });
  await T.paso('sin errores de consola (escritura larga)', async () => { afirmar(!errores.filter((x) => !/413/.test(x)).length, errores.join('\n')); });
} finally {
  await nav2.close(); await S2.parar(); await IA.cerrar(); fs.rmSync(DIR, { recursive: true, force: true });
}
T.fin();
