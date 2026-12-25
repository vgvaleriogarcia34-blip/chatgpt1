// Atalaya · prueba en el navegador de la página del Mapa societario (mapa-societario.html)
// Carga sin errores, los planes salen de la plataforma, la llamada a la acción lleva al acceso con ?destino=mapa, y a 390 px
// no hay desplazamiento horizontal. Uso: node pruebas/navegador/portada.mjs
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar, espera } from '../util/navegador.mjs';

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Página del Mapa societario');
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await T.paso('carga con su título y su descripción', async () => {
    const r = await p.goto('/mapa-societario.html'); afirmar(r.ok());
    afirmar((await p.title()).includes('Mapa societario'), 'título');
    afirmar((await p.getAttribute('meta[name=description]', 'content')).length > 60, 'descripción');
    afirmar((await p.textContent('h1')).includes('Quién es dueño de qué en su grupo'), 'titular');
    const t = await p.textContent('body');
    for (const x of ['El problema', 'Cómo funciona', 'Qué incluye', 'Actualizar todo', 'VALIDE', 'Sus datos', 'El ecosistema', 'Preguntas']) afirmar(t.includes(x), 'falta: ' + x);
    afirmar(!/borrador interno|no publicar|próximamente/i.test(t), 'texto de borrador o de «próximamente»');
  });
  await T.paso('los planes salen de la plataforma, sin precios propios', async () => {
    await p.waitForSelector('#mlPlanes .ml-plan');
    // Los planes que incluyen el mapa: el plan Mapa societario, Consultora y Grupos (Profesional no lo incluye; Esencial ya no se ofrece)
    const n = await p.locator('#mlPlanes .ml-plan').count(); afirmar(n === 3, 'planes: ' + n);
    const t = await p.textContent('#mlPlanes');
    afirmar(!/Profesional|Esencial/.test(t), 'solo los planes con el mapa');
    const precios = await p.evaluate(() => Atalaya.platform.PLANES_MAPA.filter((k) => !Atalaya.platform.PLANES[k].aMedida).map((k) => Atalaya.platform.eur(Atalaya.platform.precio(k, 'mensual', 1).mes)));
    precios.forEach((x) => afirmar(t.includes(x), 'falta el precio ' + x));
    afirmar(t.includes('A medida'), 'Grupos va a medida');
    afirmar(t.includes('Precio a consultar'), 'el plan Mapa societario no publica precio');
  });
  await T.paso('la llamada a la acción lleva al acceso con ?destino=mapa', async () => {
    const href = await p.getAttribute('#ctaHero', 'href');
    afirmar(/^acceso\.html\?destino=mapa/.test(href), href);
    await Promise.all([p.waitForURL(/acceso\.html\?destino=mapa/), p.click('#ctaHero')]);
    await p.waitForSelector('#avisoDestino');
    afirmar(await p.evaluate(() => JSON.parse(localStorage.getItem('atalaya.destino')).p === 'mapa.html'), 'no se recuerda el destino');
  });
  await T.paso('sin errores de consola', async () => { await espera(500); afirmar(!errores.length, errores.join('\n')); });
  for (const w of [390, 360]) {
    await T.paso(`a ${w} px no hay desplazamiento horizontal`, async () => {
      const { pagina: m } = await nuevaPagina(nav, S.url, { viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true });
      await m.goto('/mapa-societario.html'); await m.waitForSelector('#mlPlanes .ml-plan');
      const [sw, iw] = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      afirmar(sw <= iw, `ancho ${sw} > ${iw}`);
      afirmar(await m.isVisible('.ml-top .ml-btn.solid'), 'falta el botón de la barra en el móvil');
      await m.context().close();
    });
  }
} finally {
  await nav.close(); await S.parar();
}
T.fin();
