// Atalaya · prueba de humo en el navegador: las páginas de siempre cargan sin errores de consola y la navegación principal
// funciona (menú de mundos, puesto de mando, guía «llévame al mapa societario» y entrada con ?destino=mapa).
// Usa la cuenta de demostración del servidor de pruebas. Uso: node pruebas/navegador/humo.mjs
import { arrancarServidor, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Humo');
try {
  // Páginas públicas
  {
    const { pagina: p, errores } = await nuevaPagina(nav, S.url);
    for (const [ruta, sel] of [['/index.html', '.lp-hero'], ['/acceso.html', '#fIn'], ['/mapa-societario.html', '.ml-hero'], ['/admin.html', 'body']]) {
      await T.paso(`carga ${ruta}`, async () => {
        errores.length = 0;
        const r = await p.goto(ruta); afirmar(r.ok(), 'HTTP ' + r.status());
        await p.waitForSelector(sel, { state: 'attached' }); await espera(800);
        afirmar(!errores.length, errores.join('\n'));
      });
    }
    await T.paso('la página de Atalaya enlaza el Mapa societario', async () => {
      await p.goto('/index.html');
      afirmar(await p.locator('footer a[href="mapa-societario.html"]').count() === 1, 'falta el enlace en el pie');
    });
  }
  // Con sesión: los mundos
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await T.paso('entrar con ?destino=mapa lleva al Mapa societario', async () => {
    await p.goto('/acceso.html?destino=mapa');
    afirmar(await p.isVisible('#avisoDestino'), 'falta el aviso del destino');
    await p.fill('#inEmail', CORREO_DEMO); await p.fill('#inPass', CLAVE_DEMO);
    await Promise.all([p.waitForURL(/mapa\.html/, { timeout: 20000 }), p.click('#fIn button[type=submit]')]);
  });
  await entrar(p, CORREO_DEMO, CLAVE_DEMO);
  const mundos = [['/portal.html', '#account .acc-btn'], ['/app.html', '#account .acc-btn'], ['/estrategia.html', '#stTabs button'], ['/grupo.html', '#account .acc-btn'], ['/mesa.html', '#msTabs button'], ['/rumbo.html', '#rbMain h1'], ['/mapa.html', '#tabs button']];
  for (const [ruta, sel] of mundos) {
    await T.paso(`carga ${ruta} con sesión y sin errores`, async () => {
      errores.length = 0;
      const r = await p.goto(ruta); afirmar(r.ok(), 'HTTP ' + r.status());
      await p.waitForSelector(sel, { state: 'attached', timeout: 20000 }); await espera(1500);
      afirmar(!/acceso\.html/.test(p.url()), 'ha vuelto al acceso');
      afirmar(!errores.length, errores.join('\n'));
    });
  }
  await T.paso('el menú de mundos lleva del sistema estratégico al mapa societario', async () => {
    await p.goto('/estrategia.html'); await p.waitForSelector('.bm-btn');
    await p.click('.bm-btn');
    const a = p.locator('#bmLista a[data-mundo="mapa"]');
    afirmar(await a.count() === 1, 'el mapa societario no está en el menú');
    await Promise.all([p.waitForURL(/mapa\.html/), a.click()]);
    await p.waitForSelector('#tabs button', { state: 'attached' });
  });
  await T.paso('el menú de mundos lleva del mapa a la mesa de trabajo', async () => {
    await p.click('.bm-btn');
    await Promise.all([p.waitForURL(/mesa\.html/), p.click('#bmLista a[data-mundo="mesa"]')]);
  });
  await T.paso('el puesto de mando ofrece el mapa societario en su archivador', async () => {
    await p.goto('/portal.html'); await p.waitForSelector('#account .acc-btn', { state: 'attached' }); await espera(1500);
    afirmar((await p.content()).includes('mapa.html'), 'el puesto de mando no enlaza el mapa');
  });
  await T.paso('la guía: «llévame al mapa societario»', async () => {
    await p.goto('/portal.html'); await p.waitForSelector('#asFab', { timeout: 20000 });
    // En la demostración de Consultora, el mapa de ejemplo es el del primer cliente: se trabaja con él (la empresa activa
    // que quedó de los pasos anteriores puede ser la principal, cuyo mapa está vacío y no tiene pestañas)
    await p.evaluate(() => Atalaya.platform.ponerEmpresa('dc1'));
    await p.click('#asFab'); await p.fill('#asInput', 'llévame al mapa societario');
    await Promise.all([p.waitForURL(/mapa\.html/, { timeout: 20000 }), p.press('#asInput', 'Enter')]);
  });
  await T.paso('en el mapa, la guía cambia de pestaña («abre las actas»)', async () => {
    await p.waitForSelector('#asFab', { timeout: 20000 });
    // El mapa tiene que haber terminado de cargar (pestañas a la vista) antes de pedir una de ellas
    await p.waitForFunction(() => window.A360 && window.A360.listo && document.querySelector('#tabs:not([hidden]) button'), null, { timeout: 20000 });
    if (await p.locator('#asPanel').isHidden()) await p.click('#asFab');
    await p.fill('#asInput', 'abre las actas'); await p.press('#asInput', 'Enter');
    await p.waitForSelector('#v-actas:not([hidden])', { timeout: 10000 });
  });
  await T.paso('sin errores de consola en la navegación', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
