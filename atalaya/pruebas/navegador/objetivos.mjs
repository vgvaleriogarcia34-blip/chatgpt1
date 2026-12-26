// Atalaya · prueba en el navegador: los objetivos SMART solo salen de lo que dijo la empresa.
// El consultor propone metas, cifras y fechas («¿quieres pasar a dos millones para 2027?») y la empresa solo dice «Sí»: ningún
// objetivo lleva sus palabras ni su fecha. Una transcripción guardada antes de los papeles (con el consultor como cliente) no
// saca objetivos y lo dice. Claude (simulado) devuelve un objetivo con palabras del consultor: se descarta. Un objetivo
// guardado con palabras del consultor se señala y «Quitar» quita solo ese. Conversaciones inventadas.
// Uso: node pruebas/navegador/objetivos.mjs
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const CENT = 'FRASE-CONSULTOR-CENTINELA';
const OBJ = `[00:01] Speaker 1: ¿Quieres pasar a dos millones de facturación para 2027? Mi objetivo es que facturéis dos millones en 2027 ${CENT}.
[12:30] Speaker 2: Quiero dejar de estar encima de todo y que la empresa funcione sin mí EMPRESA-OBJ.
[13:05] Speaker 1: ¿Y quieres llegar a dos millones de ventas en diciembre de 2027? Te propongo cerrar el año con un diez por ciento de beneficio ${CENT}.
[13:40] Speaker 2: Sí.
[14:00] Speaker 1: ¿Cuántas horas dedica hoy al taller?
[14:20] Speaker 2: Unas cincuenta horas a la semana, y eso tiene que cambiar.
[15:00] Speaker 1: ¿Qué pasa con los cobros?
[15:10] Speaker 2: Se nos van a noventa días y la póliza la tenemos siempre dispuesta.`;

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Objetivos solo de la empresa');
let general = false;
const listo = (p) => p.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo, null, { timeout: 30000 });
const estado = (p) => p.evaluate(() => JSON.parse(JSON.stringify(Atalaya.interv.estado())));
const ir = async (p, tab) => { await p.evaluate((t) => { location.hash = t; }, tab); await espera(600); };
const sinCentinela = (x, donde) => afirmar(!JSON.stringify(x).includes(CENT), `la frase del consultor aparece en ${donde}`);
const sinConsultor = (objs) => {
  sinCentinela(objs, 'los objetivos');
  objs.forEach((o) => {
    afirmar(!/dos millones|2000000|2\.000\.000/i.test(o.dice + ' ' + (o.valor || '') + ' ' + (o.actual || '')), 'objetivo con la cifra del consultor: ' + JSON.stringify(o));
    afirmar(!String(o.fecha || '').startsWith('2027'), 'objetivo con la fecha del consultor: ' + JSON.stringify(o));
  });
};

try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'objetivos-empresa@example.com', 'consultora');
  await p.goto('/intervencion.html#escucha'); await listo(p);

  await T.paso('el consultor propone metas y fechas y la empresa dice «Sí»: ningún objetivo con sus palabras ni su fecha', async () => {
    if (await p.locator('#ivFase').count()) await p.selectOption('#ivFase', 'primera');
    await p.setInputFiles('#ivFile', { name: 'Objetivos de prueba.txt', mimeType: 'text/plain', buffer: Buffer.from(OBJ) }); await espera(2000);
    const st = await estado(p), tr = st.transcripciones[0];
    afirmar(tr.roles['Speaker 1'] === 'consultor' && tr.roles['Speaker 2'] === 'empresa', 'papeles: ' + JSON.stringify(tr.roles));
    afirmar(tr.turnos.find((x) => x.h === 'Speaker 2').m === 12, 'el turno debe guardar su minuto');
    afirmar(st.objetivos.length > 0, 'deben salir objetivos de la empresa');
    sinConsultor(st.objetivos);
    afirmar(st.objetivos.some((o) => o.dice.includes('Quiero dejar de estar encima de todo') && o.fuente && o.fuente.h === 'Speaker 2'), 'falta el objetivo de la empresa con su fuente: ' + JSON.stringify(st.objetivos.map((o) => [o.dice, o.fuente, o.tema])));
    sinCentinela([st.sesion.respuestas, st.sesion.notas], 'las respuestas del guion');
  });
  await T.paso('cada objetivo dice quién lo dijo, en qué transcripción y en qué minuto', async () => {
    await ir(p, 'objetivos'); await p.waitForSelector('.iv-ofuente');
    const t = await p.innerText('#ivPanel');
    afirmar(t.includes('Dicho por Speaker 2 · Objetivos de prueba · min 12'), 'falta la fuente');
    afirmar(await p.locator('.iv-ono').count() === 0, 'ningún objetivo de la empresa debe señalarse');
  });
  await T.paso('Claude devuelve un objetivo con palabras del consultor: se descarta (y sus cifras y fechas no pasan)', async () => {
    await ir(p, 'guion'); await p.waitForSelector('#ivObjC');
    await p.click('#ivObjC'); await espera(2500);
    const st = await estado(p);
    sinConsultor(st.objetivos);
    const c = st.objetivos.filter((o) => o.auto === 'claude');
    afirmar(c.length === 1 && c[0].dice.includes('EMPRESA-OBJ'), 'debe quedar solo el objetivo de la empresa: ' + JSON.stringify(c));
    afirmar(!c[0].valor && !c[0].fecha, 'la cifra y la fecha que la empresa no dijo no pasan');
  });
  await T.paso('objetivos guardados con palabras del consultor: se señalan y «Quitar» quita solo ese; los puestos a mano no se tocan', async () => {
    await p.evaluate(async (cent) => {
      const st = Atalaya.interv.estado(), F = Atalaya.interv.objSmart.firma;
      const auto = { id: 'objcons', auto: 'reglas', tema: 'ventas-x', dice: `Mi objetivo es que facturéis dos millones en 2027 ${cent}`, especifica: 'Facturar dos millones', indicador: 'Ventas', actual: '', valor: '2000000', unidad: '€', fecha: '2027-12-31', responsable: '', solo: false, beneficio: '', contras: '', merece: '', como: '' }; auto.firma = F(auto);
      const mano = { id: 'objmano', dice: 'Te propongo cerrar el año con un diez por ciento de beneficio', especifica: 'Cerrar el año con beneficio', indicador: 'Beneficio', actual: '', valor: '10', unidad: '%', fecha: '', responsable: '', solo: false, beneficio: '', contras: '', merece: '', como: '' };
      st.objetivos.push(auto, mano); await Atalaya.interv.int.guardarYa();
    }, CENT);
    await p.reload(); await listo(p); await ir(p, 'objetivos'); await p.waitForSelector('.iv-ono');
    afirmar(await p.locator('.iv-ono').count() === 1, 'solo el automático con palabras del consultor se señala');
    afirmar((await p.innerText('.iv-ono')).includes('Esta frase no la dijo la empresa'), 'falta el aviso');
    const antes = (await estado(p)).objetivos.map((o) => o.id);
    await p.click('.iv-ono [data-onoq]'); await espera(600);
    const st = await estado(p), ids = st.objetivos.map((o) => o.id);
    afirmar(!ids.includes('objcons') && ids.includes('objmano') && ids.length === antes.length - 1, 'ids: ' + ids.join(','));
  });
  await T.paso('«Volver a sacar los objetivos de lo que dijo la empresa» sustituye solo los automáticos sin tocar', async () => {
    await p.click('#ivObjRe'); await espera(1200);
    const st = await estado(p);
    afirmar(st.objetivos.some((o) => o.id === 'objmano'), 'el puesto a mano no se toca');
    sinConsultor(st.objetivos.filter((o) => o.auto));
  });
  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });

  /* ---------- Auditoría guardada con el consultor como cliente ---------- */
  const { pagina: g, errores: err2 } = await nuevaPagina(nav, S.url);
  await alta(g, 'objetivos-legado@example.com', 'consultora');
  await g.goto('/intervencion.html#escucha'); await listo(g);
  await g.evaluate(async (texto) => {
    const E = Atalaya.intervEscucha, p = E.parse(texto), hoy = new Date().toISOString().slice(0, 10);
    const tr = { id: 'trobjleg', nombre: 'Sesión guardada', fecha: hoy, momento: 'primera', turnos: p.turnos, hablantes: p.hablantes, clientes: ['Speaker 1'], analisis: E.analizar(p, ['Speaker 1']) };
    await Atalaya.platform.saveData('intervencion', { v: 1, sesion: { fecha: hoy, consultor: '', asistentes: '', notas: {}, hechas: {} }, constantes: {}, areas: {}, objetivos: [], transcripciones: [tr], sintomas: [], causas: [], verifica: {}, hallazgos: [], plan: { inicio: '', acciones: [] }, sesiones: [] });
  }, OBJ);
  await g.reload(); await listo(g);
  await T.paso('transcripción guardada con el consultor como cliente: no se sacan objetivos y se pide confirmar quién es quién', async () => {
    await ir(g, 'guion'); await g.waitForSelector('#ivObjT');
    await g.click('#ivObjT'); await espera(800);
    afirmar((await g.innerText('body')).includes('Confirme quién es quién en Escucha para sacar los objetivos'), 'falta el aviso');
    const r = await g.evaluate(async () => Atalaya.interv.objSmart.conClaude());
    afirmar(r && r.sinRoles, 'con Claude tampoco: ' + JSON.stringify(r));
    afirmar((await estado(g)).objetivos.length === 0, 'no debe haber objetivos');
    await ir(g, 'objetivos'); await g.waitForSelector('.iv-objroles');
    await g.click('.iv-objroles [data-irescucha]'); await g.waitForSelector('#ivQuien');
  });
  await T.paso('sin errores de consola (auditoría guardada)', async () => { afirmar(!err2.length, err2.join('\n')); });
} catch (e) {
  console.log('  FALLO general: ' + (e && e.stack || e)); general = true;
} finally {
  T.fin(); if (general) process.exitCode = 1;
  await nav.close(); await S.parar();
}
