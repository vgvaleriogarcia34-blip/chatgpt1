// Atalaya · prueba en el navegador: el acta de una sesión no se da por entregada al abrirla ni al imprimirla.
// Abrir el acta la deja «preparada»; «entregada» solo con «Marcar como entregada» (fecha y canal: en mano, correo, enlace…).
// Un registro anterior (fecha de entrega puesta al abrir, sin comprobante) no se borra: se enseña como tal y no cuenta como
// entrega comprobada en la autoevaluación. Sesiones y empresa inventadas. Uso: node pruebas/navegador/acta-entrega.mjs
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Acta: preparada no es entregada');
const listo = (p) => p.waitForFunction(() => window.Atalaya && Atalaya.interv && Atalaya.interv.listo, null, { timeout: 30000 });
const sesion = (p, id) => p.evaluate((i) => JSON.parse(JSON.stringify(Atalaya.interv.estado().sesiones.find((s) => s.id === i) || null)), id);
const fila = (p, id) => p.locator(`.sv-actas li[data-s="${id}"]`);
// Pulsar con el DOM (la ficha lateral del recorrido puede tapar la fila en pantalla)
const pulsar = (p, sel) => p.evaluate((s) => { const b = document.querySelector(s); if (!b) throw new Error('no está ' + s); b.click(); }, sel);
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'acta-entrega@example.com', 'consultora');
  await p.goto('/intervencion.html#escucha'); await listo(p);
  // Dos sesiones pasadas: una nueva y otra con la fecha de entrega que antes se ponía al abrir el acta
  await p.evaluate(() => {
    const ST = Atalaya.interv.estado();
    ST.sesiones.push({ id: 'sesA', tipo: 'seguimiento', fecha: '2025-02-10', hora: '09:00', dur: 90, obj: 'Sesión de prueba A', acta: 'Notas inventadas de la sesión A.', acuerdos: [{ t: 'Acuerdo de prueba', resp: 'Persona de prueba', fecha: '2025-02-24' }] });
    ST.sesiones.push({ id: 'sesB', tipo: 'seguimiento', fecha: '2025-01-13', hora: '09:00', dur: 90, obj: 'Sesión de prueba B', acta: '', acuerdos: [], actaEntregada: '2025-01-14' });
    Atalaya.interv.int.guardar();
    location.hash = 'sesiones';
  });
  await p.waitForSelector('.sv-actas li[data-s="sesA"]', { timeout: 20000 });

  await T.paso('abrir e imprimir el acta la deja preparada, no entregada', async () => {
    await pulsar(p, '.sv-actas li[data-s="sesA"] [data-acta]');
    await p.waitForSelector('#rpClose', { timeout: 10000 });
    await p.evaluate(() => { window.print = () => {}; const b = document.querySelector('#rpPrint'); if (b) b.click(); });
    await pulsar(p, '#rpClose'); await espera(600);
    const s = await sesion(p, 'sesA');
    afirmar(!s.actaEntregada && !s.actaEntrega, 'abrir el acta no puede marcarla entregada: ' + JSON.stringify(s));
    afirmar(s.actaPreparada, 'debe quedar la fecha en que se preparó');
    const txt = await fila(p, 'sesA').innerText();
    afirmar(/preparada/i.test(txt) && !/entregada \d|Acta entregada/i.test(txt), 'la pantalla debe decir «preparada», no «entregada»: ' + txt);
    const inf = await p.evaluate(() => JSON.parse(JSON.stringify(Atalaya.interv.estado().informes || {})));
    afirmar(inf.acta, 'el registro de informes abiertos se mantiene (es «abierto», no «entregado»)');
  });

  await T.paso('«Marcar como entregada» con fecha y canal es lo único que la da por entregada', async () => {
    await pulsar(p, '.sv-actas li[data-s="sesA"] [data-entregar]');
    await fila(p, 'sesA').locator('[data-ent-fecha]').fill('2025-02-12');
    await fila(p, 'sesA').locator('[data-ent-canal]').selectOption('correo');
    await pulsar(p, '.sv-actas li[data-s="sesA"] [data-ent-ok]'); await espera(500);
    const s = await sesion(p, 'sesA');
    afirmar(s.actaEntrega && s.actaEntrega.fecha === '2025-02-12' && s.actaEntrega.canal === 'correo', 'entrega con fecha y canal: ' + JSON.stringify(s));
    afirmar(!s.actaEntregada, 'la fecha antigua no se usa para las entregas nuevas');
    const txt = await fila(p, 'sesA').innerText();
    afirmar(/entregada/i.test(txt) && /correo/i.test(txt), 'debe decir entregada y por qué canal: ' + txt);
  });

  await T.paso('el registro anterior no se borra: «entregada (registro anterior, sin comprobante)»', async () => {
    const s = await sesion(p, 'sesB'); afirmar(s.actaEntregada === '2025-01-14', 'el dato guardado sigue intacto');
    const txt = await fila(p, 'sesB').innerText();
    afirmar(txt.includes('registro anterior, sin comprobante'), 'debe avisar de que no hay comprobante: ' + txt);
  });

  await T.paso('la autoevaluación cuenta solo las entregas comprobadas', async () => {
    const r = await p.evaluate(() => { location.hash = 'autoeval'; return new Promise((ok) => setTimeout(() => ok(document.body.innerText), 1200)); });
    afirmar(/Sesiones con acta entregada/.test(r), 'falta el indicador');
    afirmar(/1 de 2 comprobadas/.test(r) && /1 con registro anterior sin comprobante/.test(r), 'detalle del indicador: ' + (r.match(/Sesiones con acta entregada[^\n]*\n?[^\n]*/) || [''])[0]);
  });

  // (A 390 px la fila de cada sesión ya era más ancha que la pantalla antes de este cambio, por la lista de temas de formación:
  // aquí se comprueba que el formulario de entrega no la ensancha.)
  await T.paso('a 390 px, el formulario de entrega abierto no ensancha la fila de la sesión', async () => {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto('/intervencion.html#sesiones'); await listo(p); await p.waitForSelector('.sv-actas li[data-s="sesB"]', { timeout: 20000 });
    const ancho = () => p.evaluate(() => Math.round(document.querySelector('.sv-actas li[data-s="sesB"]').getBoundingClientRect().width));
    const antes = await ancho();
    await pulsar(p, '.sv-actas li[data-s="sesB"] [data-entregar]'); await espera(400);
    const r = await p.evaluate(() => { const li = document.querySelector('.sv-actas li[data-s="sesB"]').getBoundingClientRect(), f = document.querySelector('.sv-actas li[data-s="sesB"] [data-ent-form]').getBoundingClientRect(); return { li: Math.round(li.width), fr: Math.round(f.right), lr: Math.round(li.right), visible: f.height > 0 }; });
    afirmar(r.visible && r.li === antes && r.fr <= r.lr, 'el formulario ensancha la fila: ' + JSON.stringify({ antes, ...r }));
    await p.setViewportSize({ width: 1440, height: 900 });
  });
  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}
process.exit(T.fin() ? 0 : 1);
