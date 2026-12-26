// Atalaya · prueba en el navegador: quién es quién en la escucha de la auditoría integral.
// Lo que dice el consultor no se audita nunca: una frase centinela en sus turnos no puede aparecer en huecos, síntomas,
// resignificaciones, sugeridos, la lectura de Claude (simulada) ya filtrada, las respuestas del guion ni el informe para la
// empresa. Casos: el consultor habla más sin su nombre en la sesión, «Speaker 1 / 2», texto sin hablantes, preguntas
// repartidas (sin auditar hasta confirmar), dos consultores, una auditoría guardada antes del cambio (no se toca nada,
// aviso «Roles sin confirmar») y su confirmación (solo se quitan los síntomas del consultor tras aceptarlo), y la
// demostración y la empresa modelo sin aviso. Conversaciones inventadas; IA simulada.
// Uso: node pruebas/navegador/escucha.mjs [carpeta de capturas]
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';

const DEST = process.argv[2] || process.env.ROLES_CAPTURAS || '';
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const CENT = 'FRASE-CONSULTOR-CENTINELA';
const C1 = `Yo lo llevo todo en la cabeza y todo pasa por mí, no tengo tiempo para nada ${CENT}.`;
const C2 = `La gente no se implica y siempre acabo haciéndolo yo, cada uno lo hace a su manera ${CENT}.`;
const EMP = 'El stock lo pedimos cuando se ve que va faltando y nadie sabe cuánto tenemos parado EMPRESA-CENTINELA.';
const MUCHO = `Speaker 1: Buenos días. ¿Qué tendría que pasar en esta hora para que diga que ha merecido la pena? Le cuento cómo trabajamos: ${C1} Es lo que oigo en muchas empresas parecidas a la suya y por eso le pregunto.
Speaker 2: Pues salir sabiendo por dónde empezar con la caja.
Speaker 1: ¿Cómo sabe si este mes ha ganado dinero? Se lo pregunto porque en otras empresas me dicen: ${C2} Y eso al final se nota en los números de todos los meses.
Speaker 2: ${EMP}
Speaker 1: ¿Y quién decide los precios de las ofertas que salen cada semana para los clientes grandes de la zona?
Speaker 2: Los precios los hago yo con la hoja de siempre.
Nota: lo dice mirando al encargado.
Speaker 1: ¿Qué pasa en el taller cuando usted no está durante dos semanas seguidas por vacaciones o por un viaje?
Speaker 2: Se para bastante, la verdad, porque los pedidos grandes los firmo yo.`;
const SIN = `Buenos días, gracias por recibirme. ${C1}\nPues mire, ${EMP}\nY así seguimos toda la mañana sin saber quién habla.`;
const REPARTIDAS = `Speaker 1: ¿Usted cree que vamos bien? ${C1}
Speaker 2: ¿Y usted qué opina? El cobro de los clientes grandes se va a noventa días y la póliza la tenemos siempre dispuesta EMPRESA-DOS.
Speaker 1: No lo sé, ¿lo vemos?
Speaker 2: ¿Por qué no?`;
const DOS = `Elena Prueba: Buenos días, gracias por recibirnos. ${C1}
Julián Ribera: Buenos días. Las compras grandes las decido yo y nadie más firma un pedido grande EMPRESA-TRES.
Marcos Ficticio: ¿Y cómo se reparten las compras? ${C2}
Lucía Ribera: Las decide mi padre siempre, sin ninguna cifra escrita para decidir cuándo pedir.`;

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Escucha: quién es quién');
let general = false;
const listo = (p) => p.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo, null, { timeout: 30000 });
const estado = (p) => p.evaluate(() => JSON.parse(JSON.stringify(Atalaya.interv.estado())));
const ir = async (p, tab) => { await p.evaluate((t) => { location.hash = t; }, tab); await espera(500); };
// Captura: del bloque entero (#ivQuien) o de la pantalla con el elemento arriba (el aviso, con su contexto)
async function foto(p, sel, nombre) {
  if (!DEST) return;
  await p.evaluate(() => { document.querySelectorAll('.iv-toast').forEach((x) => x.remove()); const f = document.querySelector('#ivFicha [data-fcerrar]'); if (f && window.innerWidth < 700) f.click(); });
  await espera(300);
  if (sel === '#ivQuien') { await p.locator(sel).screenshot({ path: path.join(DEST, nombre + '.png') }); return; }
  await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'start' }); }, sel);
  await espera(400); await p.screenshot({ path: path.join(DEST, nombre + '.png') });
}
// A 390 px en la misma página (otra pestaña guardaría a la vez y el servidor respondería con un conflicto)
async function fotoMovil(p, sel, nombre) {
  await p.setViewportSize({ width: 390, height: 844 }); await espera(500);
  try {
    await p.waitForSelector(sel, { timeout: 15000 });
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(ancho <= 392, 'scroll horizontal a 390: ' + ancho);
    await foto(p, sel, nombre);
  } finally { await p.setViewportSize({ width: 1440, height: 900 }); await espera(300); }
}
const pegar = async (p, texto, nombre) => {
  await ir(p, 'escucha'); await p.waitForSelector('#ivFile', { state: 'attached' });
  if (await p.locator('#ivFase').count()) await p.selectOption('#ivFase', 'primera');
  await p.setInputFiles('#ivFile', { name: nombre + '.txt', mimeType: 'text/plain', buffer: Buffer.from(texto) }); await espera(1500);
};
const textoAnalisis = (p) => p.evaluate(() => ['#ivSecHuecos', '#ivSecComo', '#ivSecResig', '#ivSecSug', '.iv-ia'].map((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join('\n')).join('\n'));
const sinCentinela = (x, donde) => afirmar(!JSON.stringify(x).includes(CENT), `la frase del consultor aparece en ${donde}`);

try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'escucha-roles@example.com', 'consultora');
  await p.goto('/intervencion.html#escucha'); await listo(p);

  await T.paso('el consultor habla más y no hay su nombre: se reconoce por sus preguntas y no se audita lo que dice', async () => {
    const st0 = await estado(p); afirmar(!st0.sesion.consultor, 'la sesión no debe tener consultor');
    await pegar(p, MUCHO, 'Primera sesión de prueba');
    await p.waitForSelector('#ivQuien');
    afirmar(await p.locator('.iv-voz').count() === 2, 'deben salir dos voces');
    afirmar(await p.locator('.iv-voz[data-voz="0"] [data-rol]').inputValue() === 'consultor', 'Speaker 1 debe proponerse como consultor');
    afirmar(await p.locator('.iv-voz[data-voz="1"] [data-rol]').inputValue() === 'empresa', 'Speaker 2 debe proponerse como empresa');
    const st = await estado(p), tr = st.transcripciones[0];
    afirmar(tr.rolesConfirmados === false && tr.rolesConfianza === 'alta', 'propuesta clara sin confirmar');
    afirmar(tr.turnos.filter((x) => x.h === 'Speaker 2').some((x) => /Nota: lo dice/.test(x.t)) && tr.hablantes.length === 2, '«Nota: …» sigue en el turno de la empresa');
    sinCentinela(tr.analisis, 'el análisis'); sinCentinela(st.sintomas, 'los síntomas'); sinCentinela([st.sesion.respuestas, st.sesion.notas], 'el guion'); sinCentinela(st.objetivos, 'los objetivos');
    sinCentinela(await textoAnalisis(p), 'la pantalla de la escucha');
    afirmar(JSON.stringify(st.sintomas).includes('EMPRESA-CENTINELA'), 'falta el síntoma de la empresa (control positivo)');
    afirmar(await p.locator('.iv-rolesaviso').count() === 1, 'falta el aviso «Roles sin confirmar»');
    await foto(p, '#ivQuien', 'quien-es-quien-1440');
  });
  await espera(900);
  await T.paso('«¿Quién es quién?» a 390 px sin scroll horizontal', async () => { await fotoMovil(p, '#ivQuien', 'quien-es-quien-390'); });

  await T.paso('confirmar quién es quién (con nombre y puesto) y la lectura de Claude solo con lo que dice la empresa', async () => {
    await p.fill('.iv-voz[data-voz="1"] [data-nom]', 'Julián Ribera'); await p.fill('.iv-voz[data-voz="1"] [data-pue]', 'gerente');
    await p.click('#ivQuienOk'); await espera(700);
    afirmar(await p.locator('.iv-quitar').count() === 0, 'no hay síntomas del consultor que quitar');
    afirmar(await p.locator('.iv-rolesaviso').count() === 0, 'el aviso debe desaparecer al confirmar');
    afirmar((await p.textContent('.iv-rolest.ok')).includes('confirmado'), 'falta la marca de confirmado');
    afirmar((await p.innerText('#ivPanel')).includes('Julián Ribera · gerente'), 'falta el nombre que se ha puesto');
    await p.click('#ivIA'); await p.waitForSelector('.iv-ia', { timeout: 20000 }); await espera(400);
    const ia = await p.innerText('.iv-ia');
    sinCentinela(ia, 'la lectura de Claude en pantalla'); afirmar(ia.includes('Síntoma de la empresa') && ia.includes('salir sabiendo'), 'la lectura de Claude debe conservar lo de la empresa');
    const st = await estado(p); sinCentinela(st.transcripciones[0].ia, 'la lectura de Claude guardada');
    afirmar(st.transcripciones[0].ia.descartadas >= 3, 'debe contar las citas descartadas');
    const pet = await (await fetch(S.ia.url + '/__peticiones')).json(), e = pet.filter((x) => JSON.stringify(x.messages).includes('Transcripción de la primera sesión')).pop();
    afirmar(e, 'no ha llegado la petición de la escucha');
    afirmar(/solo se audita lo que dice la EMPRESA/.test(JSON.stringify(e.system)), 'el servidor debe decir que solo se audita la empresa');
    const msg = JSON.stringify(e.messages); afirmar(msg.includes('CONSULTOR (Speaker 1): ') && msg.includes('EMPRESA (Julián Ribera · gerente): '), 'las líneas deben ir marcadas con su papel');
    await p.click('#ivIASin'); await espera(500);
    sinCentinela((await estado(p)).sintomas, 'los síntomas tras añadir los de Claude');
  });

  await T.paso('el guion (por reglas y con Claude) no toma nada del consultor', async () => {
    await ir(p, 'guion'); await p.waitForSelector('#ivGRe');
    await p.click('#ivGRe'); await espera(500);
    await p.click('#ivGIA'); await espera(2500);
    const st = await estado(p); sinCentinela([st.sesion.respuestas, st.sesion.notas], 'las respuestas del guion');
    afirmar(JSON.stringify(st.sesion.respuestas).includes('Respuesta de la empresa'), 'debe quedar la respuesta de la empresa dada por Claude');
  });

  await T.paso('el informe de la primera sesión para la empresa no cita al consultor', async () => {
    const txt = await p.evaluate(() => { Atalaya.interv.informes.primera(); return document.querySelector('#paper').innerText; });
    sinCentinela(txt, 'el informe para la empresa');
    afirmar(!txt.includes('EMPRESA-CENTINELA'), 'una frase sin repasar no puede ir en el informe para la empresa');
    const int = await p.evaluate(() => { Atalaya.interv.informes.primeraDetalle(); return document.querySelector('#paper').innerText; }); sinCentinela(int, 'el informe interno'); afirmar(int.includes('EMPRESA-CENTINELA'), 'el informe interno sí la cita');
    await p.click('#rpClose');
  });

  await T.paso('texto sin hablantes: lo dice claro y no lo audita', async () => {
    const n0 = (await estado(p)).sintomas.length;
    await pegar(p, SIN, 'Sin hablantes');
    await p.waitForSelector('.iv-sinet');
    afirmar((await p.innerText('.iv-sinet')).includes('no separa quién habla'), 'falta el mensaje');
    afirmar((await p.innerText('#ivQuien')).includes('Speaker 1 / Speaker 2'), 'falta la recomendación de exportar con hablantes');
    const st = await estado(p), tr = st.transcripciones[st.transcripciones.length - 1];
    afirmar(tr.analisis == null && st.sintomas.length === n0, 'no debe auditarse');
    afirmar(await p.locator('#ivIA').count() === 0 && await p.locator('#ivSecSug').count() === 0, 'sin lectura con Claude ni sugeridos');
    await foto(p, '#ivQuien', 'sin-hablantes-1440');
  });
  await espera(900);
  await T.paso('texto sin hablantes a 390 px', async () => { await fotoMovil(p, '#ivQuien', 'sin-hablantes-390'); });

  await T.paso('preguntas repartidas: sin síntomas, huecos ni Claude hasta confirmar; al confirmar, solo la empresa', async () => {
    const n0 = (await estado(p)).sintomas.length;
    await pegar(p, REPARTIDAS, 'Repartidas');
    await p.waitForSelector('#ivQuien');
    afirmar((await p.innerText('#ivQuien')).includes('No se ha podido saber con seguridad'), 'falta el aviso de confianza baja');
    let st = await estado(p); const tr = st.transcripciones[st.transcripciones.length - 1];
    afirmar(tr.analisis == null && st.sintomas.length === n0, 'no debe haber análisis ni síntomas');
    afirmar(await p.locator('#ivIA').count() === 0 && await p.locator('#ivSecHuecos').count() === 0, 'sin huecos ni Claude');
    await p.selectOption('.iv-voz[data-voz="0"] [data-rol]', 'consultor'); await p.selectOption('.iv-voz[data-voz="1"] [data-rol]', 'empresa');
    await p.click('#ivQuienOk'); await espera(800);
    st = await estado(p);
    afirmar(JSON.stringify(st.sintomas).includes('EMPRESA-DOS'), 'al confirmar deben salir los síntomas de la empresa');
    sinCentinela(st.sintomas, 'los síntomas tras confirmar'); sinCentinela(st.transcripciones.map((t) => t.analisis), 'los análisis');
  });

  await T.paso('dos consultores (el de la sesión y uno del equipo) se reconocen por su nombre', async () => {
    await ir(p, 'guion'); await p.waitForSelector('[data-s="consultores"]');
    await p.fill('[data-s="consultor"]', 'Elena Prueba'); await p.fill('[data-s="consultores"]', 'Marcos Ficticio'); await espera(300);
    await pegar(p, DOS, 'Dos consultores');
    const st = await estado(p), tr = st.transcripciones[st.transcripciones.length - 1];
    afirmar(tr.roles['Elena Prueba'] === 'consultor' && tr.roles['Marcos Ficticio'] === 'consultor' && tr.roles['Julián Ribera'] === 'empresa' && tr.roles['Lucía Ribera'] === 'empresa', 'papeles: ' + JSON.stringify(tr.roles));
    sinCentinela(st.sintomas, 'los síntomas'); sinCentinela(tr.analisis, 'el análisis');
  });
  await T.paso('sin errores de consola (cuenta nueva)', async () => { afirmar(!errores.length, errores.join('\n')); });

  /* ---------- Auditoría guardada antes del cambio ---------- */
  const { pagina: g, errores: err2 } = await nuevaPagina(nav, S.url);
  await alta(g, 'escucha-legado@example.com', 'consultora');
  await g.goto('/intervencion.html#escucha'); await listo(g);
  const legado = await g.evaluate(({ texto, c1, c2, emp }) => {
    const E = Atalaya.intervEscucha, p = E.parse(texto), hoy = new Date().toISOString().slice(0, 10);
    const corta = (s) => s.split(' ').slice(0, 14).join(' ');
    // Como se guardaba antes: el «cliente» era quien más habla (aquí, el consultor) y los síntomas ya aceptados
    const tr = { id: 'trlegado1', nombre: 'Sesión guardada', fecha: hoy, momento: 'primera', turnos: p.turnos, hablantes: p.hablantes, clientes: ['Speaker 1'], analisis: E.analizar(p, ['Speaker 1']) };
    const sintomas = [
      { id: 'sl1', t: 'Síntoma aceptado del consultor', cita: corta(c1), area: 'gob', patron: 'mando', gravedad: 4, origen: 'transcripcion', tr: 'trlegado1' },
      { id: 'sl2', t: 'Apuntado a mano en la sesión', cita: corta(c2), area: 'per', patron: 'metodo', gravedad: 3, origen: 'directo' },
      { id: 'sl3', t: 'Síntoma aceptado de la empresa', cita: corta(emp), area: 'ope', patron: 'limite', gravedad: 3, origen: 'transcripcion', tr: 'trlegado1' }];
    const sesion = { fecha: hoy, consultor: '', asistentes: '', notas: { 'apertura:0': '«Respuesta guardada»' }, hechas: { 'apertura:0': true }, respuestas: { 'apertura:0': { t: 'Respuesta guardada', tr: 'trlegado1', conf: 'media', origen: 'transcripcion' } }, auto: { 'apertura:0': true } };
    return { v: 1, sesion, constantes: { pulso: 4, tension: 2 }, cteOrigen: { pulso: 'lenguaje', tension: 'consultor' }, areas: {}, objetivos: [{ id: 'obl1', dice: 'Quiero ordenar la empresa en dos años', tema: 'orden', auto: 'reglas' }], transcripciones: [tr], sintomas, causas: [], verifica: {}, hallazgos: [], plan: { inicio: '', acciones: [] }, sesiones: [] };
  }, { texto: MUCHO, c1: C1, c2: C2, emp: EMP });
  await g.evaluate(async (st) => { await Atalaya.platform.saveData('intervencion', st); }, legado);
  await g.reload(); await listo(g); await ir(g, 'escucha');
  const claveS = (st) => JSON.stringify(st.sintomas.map((s) => [s.id, s.t, s.cita, s.origen, s.area, s.gravedad]));
  // Lo guardado que no puede moverse sin que el consultor confirme: guion, constantes y objetivos
  const claveG = (st) => JSON.stringify([st.sesion.respuestas, st.sesion.notas, st.constantes, st.cteOrigen, (st.objetivos || []).map((o) => [o.id, o.dice, o.especifica || '', o.auto])]);

  await T.paso('auditoría guardada: aviso «Roles sin confirmar» y nada cambiado ni borrado', async () => {
    await g.waitForSelector('.iv-rolesaviso');
    afirmar((await g.innerText('.iv-rolesaviso')).includes('Roles sin confirmar'), 'falta el aviso');
    for (const tab of ['guion', 'sintomas', 'escucha']) await ir(g, tab);
    await g.evaluate(() => { Atalaya.interv.informes.primera(); document.querySelector('#rpClose').click(); });
    await g.evaluate(async () => { await Atalaya.interv.informes.guia(); const c = document.querySelector('#rpClose'); if (c) c.click(); });
    await espera(900); await g.reload(); await listo(g); await ir(g, 'escucha');
    const st = await estado(g), tr = st.transcripciones[0];
    afirmar(claveS(st) === claveS(legado), 'los síntomas guardados han cambiado:\n' + claveS(st) + '\n' + claveS(legado));
    afirmar(!('roles' in tr) && JSON.stringify(tr.clientes) === '["Speaker 1"]', 'la transcripción guardada se ha tocado');
    afirmar(JSON.stringify(tr.analisis) === JSON.stringify(legado.transcripciones[0].analisis), 'el análisis guardado ha cambiado');
    afirmar(claveG(st) === claveG(legado), 'el guion, las constantes o los objetivos guardados han cambiado:\n' + claveG(st) + '\n' + claveG(legado));
    await ir(g, 'guion'); afirmar(await g.locator('.iv-rolesaviso').count() === 1, 'el aviso debe verse también fuera de la escucha'); await ir(g, 'escucha');
    await foto(g, '.iv-rolesaviso', 'roles-sin-confirmar-1440');
  });
  await T.paso('aviso «Roles sin confirmar» a 390 px', async () => { await fotoMovil(g, '.iv-rolesaviso', 'roles-sin-confirmar-390'); });

  await T.paso('confirmar los papeles pregunta antes y solo quita los síntomas que salen del consultor', async () => {
    await g.click('.iv-rolesaviso a[data-quien]'); await g.waitForSelector('#ivQuien');
    afirmar(await g.locator('.iv-voz[data-voz="0"] [data-rol]').inputValue() === 'empresa', 'el papel guardado se propone tal cual');
    await g.selectOption('.iv-voz[data-voz="0"] [data-rol]', 'consultor'); await g.selectOption('.iv-voz[data-voz="1"] [data-rol]', 'empresa');
    await g.click('#ivQuienOk'); await g.waitForSelector('.iv-quitar');
    const lista = await g.innerText('.iv-quitar');
    afirmar(lista.includes('Síntoma aceptado del consultor') && lista.includes('Apuntado a mano en la sesión') && !lista.includes('Síntoma aceptado de la empresa'), 'lista: ' + lista);
    afirmar(claveS(await estado(g)) === claveS(legado), 'no se debe quitar nada antes de responder');
    await g.click('#ivQuitarSi'); await espera(800);
    const st = await estado(g), ids = st.sintomas.map((s) => s.id);
    afirmar(!ids.includes('sl1') && !ids.includes('sl2') && ids.includes('sl3'), 'ids: ' + ids.join(','));
    sinCentinela(st.sintomas, 'los síntomas tras confirmar'); sinCentinela(st.transcripciones[0].analisis, 'el análisis tras confirmar');
    afirmar(st.transcripciones[0].rolesConfirmados === true && JSON.stringify(st.transcripciones[0].clientes) === '["Speaker 2"]', 'papeles confirmados');
    afirmar(await g.locator('.iv-rolesaviso').count() === 0, 'el aviso debe desaparecer');
  });
  await T.paso('sin errores de consola (auditoría guardada)', async () => { afirmar(!err2.length, err2.join('\n')); });

  /* ---------- Auditorías guardadas sin saber quién es la empresa (clientes vacíos o sin hablantes) ---------- */
  const { pagina: h, errores: err4 } = await nuevaPagina(nav, S.url);
  await alta(h, 'escucha-legado-vacio@example.com', 'consultora');
  await h.goto('/intervencion.html#escucha'); await listo(h);
  const legado2 = await h.evaluate(({ texto, sin, c1, emp }) => {
    const E = Atalaya.intervEscucha, hoy = new Date().toISOString().slice(0, 10), a = E.parse(texto), b = E.parse(sin);
    const corta = (s) => s.split(' ').slice(0, 14).join(' ');
    const trA = { id: 'trvacio1', nombre: 'Sesión sin cliente marcado', fecha: hoy, momento: 'primera', turnos: a.turnos, hablantes: a.hablantes, clientes: [], analisis: E.analizar(a, [a.hablantes[0].n]) };
    const trB = { id: 'trsin1', nombre: 'Sesión sin hablantes', fecha: hoy, momento: 'primera', turnos: b.turnos, hablantes: b.hablantes, clientes: [E.SIN], analisis: E.analizar(b, [E.SIN]) };
    const firma = (o) => JSON.stringify([o.especifica, o.indicador, o.actual, o.valor, o.unidad, o.fecha, o.solo, o.beneficio, o.contras, o.merece, o.como]);
    const ob = { id: 'obv1', dice: 'Quiero que la empresa funcione sin mí', tema: 'delegar', auto: 'reglas' }; ob.firma = firma(ob);
    const sesion = { fecha: hoy, consultor: '', asistentes: '', notas: { 'apertura:0': '«Respuesta guardada»', 'apertura:1': 'Respuesta con Claude' }, hechas: { 'apertura:0': true, 'apertura:1': true }, auto: { 'apertura:0': true, 'apertura:1': true },
      respuestas: { 'apertura:0': { t: 'Respuesta guardada', tr: 'trvacio1', conf: 'media', origen: 'transcripcion' }, 'apertura:1': { t: 'Respuesta con Claude', cita: corta(emp), conf: 'alta', origen: 'claude' } } };
    const sintomas = [
      { id: 'sv1', t: 'Aceptado del consultor', cita: corta(c1), area: 'gob', patron: 'mando', gravedad: 4, origen: 'transcripcion', tr: 'trvacio1' },
      { id: 'sv2', t: 'Aceptado de la empresa', cita: corta(emp), area: 'ope', patron: 'limite', gravedad: 3, origen: 'transcripcion', tr: 'trvacio1' },
      { id: 'sv3', t: 'Del bloque sin hablantes', cita: 'Y así seguimos toda la mañana sin saber quién habla', area: 'inf', patron: 'dato', gravedad: 2, origen: 'transcripcion', tr: 'trsin1' }];
    return { v: 1, sesion, constantes: { pulso: 4, respiracion: 3, reflejos: 2 }, cteOrigen: { pulso: 'lenguaje', respiracion: 'lenguaje', reflejos: 'lenguaje' }, areas: {}, objetivos: [ob], transcripciones: [trA, trB], sintomas, causas: [], verifica: {}, hallazgos: [], plan: { inicio: '', acciones: [] }, sesiones: [] };
  }, { texto: MUCHO, sin: SIN, c1: C1, emp: EMP });
  await h.evaluate(async (st) => { await Atalaya.platform.saveData('intervencion', st); }, legado2);
  await h.reload(); await listo(h); await ir(h, 'escucha');

  await T.paso('sin saber quién es la empresa: pestañas, informes, «Volver a responder», «Volver a aplicar» y objetivos no borran nada', async () => {
    await h.waitForSelector('.iv-rolesaviso');
    for (const tab of ['guion', 'constantes', 'sintomas', 'escucha']) await ir(h, tab);
    await h.click('#ivReap'); await espera(500);
    await ir(h, 'guion'); await h.click('#ivGRe'); await espera(500);
    await h.evaluate(async () => { await Atalaya.interv.objSmart.desdeTranscripciones(); });
    await h.evaluate(() => { Atalaya.interv.informes.primera(); document.querySelector('#rpClose').click(); });
    await h.evaluate(async () => { await Atalaya.interv.informes.guia(); const c = document.querySelector('#rpClose'); if (c) c.click(); });
    await espera(900); await h.reload(); await listo(h); await ir(h, 'escucha');
    const st = await estado(h);
    afirmar(claveS(st) === claveS(legado2), 'síntomas:\n' + claveS(st) + '\n' + claveS(legado2));
    afirmar(claveG(st) === claveG(legado2), 'guion, constantes u objetivos:\n' + claveG(st) + '\n' + claveG(legado2));
    afirmar(st.transcripciones.every((t) => !('roles' in t)), 'las transcripciones guardadas se han tocado');
    await h.click('.iv-rolesaviso a[data-tr="trsin1"]'); await h.waitForSelector('.iv-sinet');
  });
  await T.paso('al confirmar se puede conservar lo que saldría del consultor: no se quita nada, ni después', async () => {
    await h.click('.iv-rolesaviso a[data-tr="trvacio1"]'); await h.waitForSelector('.iv-voz');
    await h.selectOption('.iv-voz[data-voz="0"] [data-rol]', 'consultor'); await h.selectOption('.iv-voz[data-voz="1"] [data-rol]', 'empresa');
    await h.click('#ivQuienOk'); await h.waitForSelector('.iv-quitar');
    const lista = await h.innerText('.iv-quitar'); afirmar(lista.includes('Aceptado del consultor') && !lista.includes('Aceptado de la empresa'), 'lista: ' + lista);
    await h.click('#ivQuitarNo'); await espera(800);
    let st = await estado(h); const sv1 = st.sintomas.find((x) => x.id === 'sv1');
    afirmar(sv1 && sv1.conservar === true && st.sintomas.some((x) => x.id === 'sv2') && st.sintomas.some((x) => x.id === 'sv3'), 'se deben conservar');
    await h.evaluate(() => { Atalaya.interv.informes.primera(); document.querySelector('#rpClose').click(); }); await espera(600);
    st = await estado(h); afirmar(['sv1', 'sv2', 'sv3'].every((id) => st.sintomas.some((x) => x.id === id)), 'el informe no debe quitar los conservados');
    afirmar(st.transcripciones.find((t) => t.id === 'trvacio1').rolesConfirmados === true, 'papeles confirmados');
  });
  await T.paso('sin errores de consola (auditorías sin cliente)', async () => { afirmar(!err4.length, err4.join('\n')); });

  /* ---------- Demostración y empresa modelo ---------- */
  const { pagina: d, errores: err3 } = await nuevaPagina(nav, S.url);
  await entrar(d, CORREO_DEMO, CLAVE_DEMO);
  await T.paso('demostración: la auditoría de un cliente de la cartera carga sin aviso de roles', async () => {
    await d.goto('/intervencion.html#escucha'); await listo(d);
    await d.evaluate(() => Atalaya.platform.empresas.cambiar('dc1')); await espera(1500); await listo(d); await ir(d, 'escucha'); await espera(600);
    afirmar(await d.evaluate(() => Atalaya.platform.empresaId()) === 'dc1', 'no está en el cliente de la demostración');
    afirmar(await d.locator('.iv-rolesaviso').count() === 0, 'la demostración no debe mostrar el aviso');
  });
  await T.paso('empresa modelo: sus conversaciones entran con los papeles confirmados y sin aviso', async () => {
    await d.evaluate(() => Atalaya.platform.empresas.cambiar('modelo')); await espera(1500);
    await d.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo && Atalaya.platform.empresaId() === 'modelo', null, { timeout: 30000 });
    await espera(2500); await ir(d, 'escucha'); await espera(600);
    const st = await estado(d);
    afirmar(st.transcripciones.length === 3 && st.transcripciones.every((t) => t.rolesConfirmados && t.roles['Elena Ríos'] === 'consultor'), 'papeles de la empresa modelo');
    afirmar(st.sintomas.length > 0, 'la empresa modelo debe tener síntomas');
    afirmar(await d.locator('.iv-rolesaviso').count() === 0, 'la empresa modelo no debe mostrar el aviso');
  });
  await T.paso('empresa modelo abierta antes del cambio (conversaciones sin papeles): se confirman solas y sin aviso', async () => {
    const antes = await d.evaluate(async () => { const st = Atalaya.interv.estado(); const c = st.transcripciones.map((t) => t.clientes); st.transcripciones.forEach((t) => { ['roles', 'rolesConfianza', 'rolesMotivo', 'rolesConfirmados', 'nombres'].forEach((k) => delete t[k]); }); await Atalaya.interv.int.guardarYa(); return c; });
    await d.reload(); await d.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo && Atalaya.platform.empresaId() === 'modelo', null, { timeout: 30000 });
    await espera(1500); await ir(d, 'escucha'); await espera(500);
    const st = await estado(d);
    afirmar(st.transcripciones.every((t) => t.rolesConfirmados === true), 'papeles sin confirmar tras recargar');
    afirmar(JSON.stringify(st.transcripciones.map((t) => t.clientes)) === JSON.stringify(antes), 'la empresa de cada conversación ha cambiado');
    afirmar(await d.locator('.iv-rolesaviso').count() === 0, 'la empresa modelo no debe mostrar el aviso');
  });
  await T.paso('sin errores de consola (demostración)', async () => { afirmar(!err3.length, err3.join('\n')); });
} catch (e) {
  console.log('  FALLO general: ' + (e && e.stack || e)); general = true;
} finally {
  T.fin(); if (general) process.exitCode = 1;
  await nav.close(); await S.parar();
}
