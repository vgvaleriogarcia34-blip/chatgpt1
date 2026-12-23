// Atalaya · prueba en el navegador: la lectura en profundidad de una conversación larga (más de 200.000 caracteres) se hace
// entera, por partes, con el servidor real y la IA simulada: el acuerdo del final llega a la IA, se avisa de la parte que se
// lee («Leyendo la conversación por partes (2 de 3)»), cada parte es una consulta normal y la lectura queda marcada completa.
// Conversación inventada. Uso: node pruebas/navegador/escucha-larga.mjs
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const CENT = 'ACUERDO-FINAL-CENTINELA', CONS = 'FRASE-CONSULTOR-CENTINELA';
const turnos = [];
for (let i = 0; i < 900; i++) {
  turnos.push(`Elena Prueba: ¿Qué pasó en la semana ${i + 1} con los pedidos y con los cobros de los clientes de la zona norte de la provincia? ${CONS}`);
  turnos.push(`Julián Ficticio: En la semana ${i + 1} servimos los pedidos con retraso porque el encargado estaba en la obra y nadie más sabía preparar las rutas de reparto de la mañana.`);
}
turnos.push('Elena Prueba: ¿Qué acordamos para la próxima sesión?');
turnos.push(`Julián Ficticio: Acordamos que el encargado escribe el método de las rutas antes del día 15 ${CENT}.`);
const TEXTO = turnos.join('\n');

const S = await arrancarServidor({ IA_DIARIA_PRUEBA: '50' });
const nav = await abrirNavegador();
const T = pasos('Escucha: conversación larga leída entera');
const listo = (p) => p.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo, null, { timeout: 30000 });
const deEscucha = () => S.ia.peticiones.filter((x) => JSON.stringify(x.messages || '').includes('Transcripción de la primera sesión'));
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'escucha-larga@example.com', 'consultora');
  await p.goto('/intervencion.html#escucha'); await listo(p);
  await T.paso('la conversación larga se sube y se confirma quién es quién', async () => {
    afirmar(TEXTO.length > 200000, 'la conversación de prueba debe pasar de 200.000 caracteres: ' + TEXTO.length);
    await p.waitForSelector('#ivPega');
    await p.evaluate((t) => { const a = document.querySelector('#ivPega'); a.value = t; }, TEXTO); await p.fill('#ivTrN', 'Sesión larga de prueba');
    if (await p.locator('#ivFase').count()) await p.selectOption('#ivFase', 'primera');
    await p.click('#ivTrAdd'); await espera(1500);
    await p.waitForSelector('#ivQuienOk', { timeout: 20000 }); await p.click('#ivQuienOk'); await espera(800);
    afirmar(await p.locator('#ivIA').count() === 1, 'falta el botón de la lectura en profundidad');
  });
  await T.paso('se lee por partes, con aviso de la parte, y el acuerdo del final llega a la IA', async () => {
    const n0 = deEscucha().length, avisos = new Set();
    await p.click('#ivIA');
    for (let i = 0; i < 200 && !(await p.locator('.iv-ia').count()); i++) { const t = await p.locator('#ivIAm').textContent().catch(() => ''); if (/por partes/.test(t || '')) avisos.add(t.trim()); await espera(100); }
    await p.waitForSelector('.iv-ia', { timeout: 30000 });
    const nuevas = deEscucha().slice(n0);
    afirmar(nuevas.length >= 3, 'debe leerse en varias consultas: ' + nuevas.length);
    afirmar(nuevas.some((x) => JSON.stringify(x.messages).includes(CENT)), 'el acuerdo del final debe llegar a la IA');
    afirmar(nuevas.every((x) => JSON.stringify(x.messages).length < 200000 * 1.2), 'cada parte, una consulta de tamaño normal');
    afirmar([...avisos].some((t) => new RegExp(`Leyendo la conversación por partes \\(\\d de ${nuevas.length}\\)`).test(t)), 'falta el aviso de la parte que se lee: ' + JSON.stringify([...avisos]));
    const st = await p.evaluate(() => JSON.parse(JSON.stringify(Atalaya.interv.estado().transcripciones[0].ia)));
    afirmar(st.lectura && st.lectura.partes === nuevas.length && st.lectura.completa, 'la lectura guarda en cuántas partes se hizo: ' + JSON.stringify(st.lectura));
    afirmar(/Leída entera, en \d partes/.test(await p.innerText('.iv-ia')), 'la pantalla dice que se ha leído entera');
    // La IA simulada cita también al consultor (cita clave y un síntoma de cada parte): nada de eso queda en la lectura guardada
    afirmar(!JSON.stringify(st).includes(CONS), 'la frase del consultor aparece en la lectura guardada');
    afirmar(st.noVerificadas && st.noVerificadas.length >= 1, 'las citas rechazadas quedan apuntadas');
    afirmar(await p.locator('.iv-ia .iv-nover').count() === 1, 'las citas no verificadas se ven en pantalla');
    await p.click('.iv-ia .iv-nover summary'); const nv = await p.innerText('.iv-ia .iv-nover');
    afirmar(/Cita no verificada/.test(nv) && !nv.includes(CONS), 'marcadas «Cita no verificada», sin copiar al consultor: ' + nv.slice(0, 300));
  });
  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}
process.exit(T.fin() ? 0 : 1);
