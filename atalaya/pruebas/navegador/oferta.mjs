// Atalaya · prueba en el navegador de la oferta: Profesional, Consultora (5, 10 y 15 empresas cliente) y Grupos (a medida);
// Esencial ya no se ofrece (ni en la página de planes, ni en el alta, ni en «Mi plan»); el Mapa societario, desde Consultora:
// en Profesional, el mundo del mapa sale marcado y su página enseña «Disponible en los planes Consultora y Grupos» con «Ver
// planes» y la empresa modelo (datos ficticios); una cuenta Esencial que ya existe sigue entrando y viendo su plan.
// Cuentas y datos ficticios. Uso: node pruebas/navegador/oferta.mjs  (OFERTA_CAPTURAS=<carpeta> deja planes-1440.png y planes-390.png)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';
import { DatabaseSync } from 'node:sqlite';

const DEST = process.env.OFERTA_CAPTURAS ? path.resolve(process.env.OFERTA_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const nombres = (p, sel) => p.$$eval(sel, (xs) => xs.map((x) => x.textContent.trim()));
// La sección de planes de la página principal, sin la barra fija que la taparía en la captura
async function fotoPlanes(p, nombre) {
  if (!DEST) return;
  await p.evaluate(() => { document.querySelectorAll('.topbar, .lp-sticky, .site-top, header').forEach((x) => { x.style.visibility = 'hidden'; }); document.querySelector('#planes').scrollIntoView(); });
  await p.mouse.move(1, 1); await espera(900); // sin el ratón encima: las tarjetas sin inclinar
  const b = await p.locator('#planes').boundingBox(), vw = p.viewportSize().width;
  const x = Math.max(0, b.x - 24), w = Math.min(vw - x, b.width + 48);
  await p.screenshot({ path: path.join(DEST, nombre + '.png'), fullPage: true, clip: { x, y: b.y + (await p.evaluate(() => scrollY)) - 16, width: w, height: b.height + 32 } });
}

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Oferta');
try {
  /* ---------- Página principal: exactamente Profesional, Consultora (5, 10, 15) y Grupos ---------- */
  for (const [ancho, opts] of [[1440, {}], [390, MOVIL]]) {
    const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url, opts);
    await T.paso(`página de planes a ${ancho} px: Profesional, Consultora 5/10/15 y Grupos, sin Esencial`, async () => {
      await p.goto('/index.html'); await p.waitForSelector('#plans .plan');
      const n = await nombres(p, '#plans .plan h3');
      afirmar(JSON.stringify(n) === JSON.stringify(['Profesional', 'Consultora', 'Grupos']), 'planes: ' + n.join(', '));
      const txt = await p.textContent('#planes');
      afirmar(!/Esencial/.test(txt), 'Esencial no debe salir en la página de planes');
      const tramos = await nombres(p, '#plans .plan:nth-child(2) .tramos li span');
      afirmar(JSON.stringify(tramos) === JSON.stringify(['Hasta 5', 'De 6 a 10', 'De 11 a 15']), 'tramos: ' + tramos.join(' | '));
      const precios = await nombres(p, '#plans .plan:nth-child(2) .tramos li b');
      afirmar(/349/.test(precios[0]) && /549/.test(precios[1]) && /749/.test(precios[2]), 'precios de los tramos: ' + precios.join(' | '));
      afirmar(/129/.test(await p.textContent('#plans .plan:nth-child(1) .price')), 'Profesional sigue a 129 €');
      const g = await p.textContent('#plans .plan:nth-child(3)');
      afirmar(/A medida/.test(g) && /Hablemos/.test(g), 'Grupos: a medida y «Hablemos»');
      const mapa = await p.$$eval('#plans .plan [data-plan-mapa]', (xs) => xs.map((x) => x.dataset.planMapa));
      afirmar(JSON.stringify(mapa) === JSON.stringify(['no', 'si', 'si']), 'mapa por plan: ' + mapa.join(','));
      afirmar(/incluido desde el plan Consultora/.test(await p.textContent('#plans .plan:nth-child(1)')), 'Profesional dice dónde está el mapa');
      afirmar(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'desborde horizontal');
      await fotoPlanes(p, 'planes-' + ancho);
      // «Hablemos» abre el formulario de contacto de Grupos
      await p.evaluate(() => document.querySelectorAll('.topbar, .lp-sticky, .site-top, header').forEach((x) => { x.style.visibility = ''; }));
      await p.$eval('#plans .plan:nth-child(3) [data-contacto]', (b) => b.click()); await p.waitForSelector('.ef-back form');
      await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => document.querySelectorAll('.ef-back').forEach((x) => x.remove()));
      afirmar(!errores.length, errores.join('\n'));
    });
    await ctx.close();
  }

  /* ---------- Página del Mapa societario y alta ---------- */
  const { ctx: c1, pagina: p, errores } = await nuevaPagina(nav, S.url);
  await T.paso('página del Mapa societario: solo los planes que lo incluyen (Mapa societario, Consultora y Grupos)', async () => {
    await p.goto('/mapa-societario.html'); await p.waitForSelector('#mlPlanes .ml-plan');
    const n = await nombres(p, '#mlPlanes .ml-plan b:first-of-type');
    afirmar(n.length === 3 && n[0] === 'Mapa societario' && /Consultora/.test(n[1]) && /Grupos/.test(n[2]), 'planes: ' + n.join(', '));
    const t = await p.textContent('#planes');
    afirmar(!/Esencial/.test(t), 'sin Esencial');
    afirmar(/Profesional no incluye el mapa/.test(t), 'dice que Profesional no incluye el mapa');
  });
  await T.paso('alta: un enlace antiguo a Esencial abre Profesional y el alta no ofrece Esencial', async () => {
    await p.goto('/acceso.html#alta-esencial'); await p.waitForSelector('#planPick input');
    const ofrecidos = await p.$$eval('#planPick input[name="plan"]', (xs) => xs.map((x) => x.value));
    afirmar(!ofrecidos.includes('esencial'), 'el alta ofrece: ' + ofrecidos.join(', '));
    afirmar(ofrecidos.includes('profesional') && ofrecidos.includes('consultora'), 'el alta ofrece: ' + ofrecidos.join(', '));
    afirmar((await p.$eval('#planPick input:checked', (x) => x.value)) === 'profesional', 'Esencial debería abrir Profesional');
    afirmar(!errores.length, errores.join('\n'));
  });
  await c1.close();

  /* ---------- Profesional sin mapa: el mundo marcado, su página con el aviso y la empresa modelo ---------- */
  const { ctx: c2, pagina: pr, errores: errP } = await nuevaPagina(nav, S.url);
  await alta(pr, 'oferta-navegador-pro@example.com', 'profesional');
  await T.paso('Profesional: el Mapa societario sale como incluido desde Consultora', async () => {
    await pr.goto('/portal.html'); await pr.waitForFunction(() => window.Atalaya && Atalaya.platform && Atalaya.platform.user);
    const m = await pr.evaluate(() => Atalaya.platform.mundos().find((x) => x.k === 'mapa'));
    afirmar(m && m.lock === true && m.plan === 'consultora', 'mundo del mapa: ' + JSON.stringify(m));
    // Abrirlo desde el menú enseña el aviso común (sin entrar)
    await pr.evaluate(() => Atalaya.platform.abrirMundo('mapa'));
    await pr.waitForSelector('.bq-back #bqT');
    afirmar(/Consultora/.test(await pr.textContent('.bq-back #bqT')), await pr.textContent('.bq-back #bqT'));
    await pr.evaluate(() => document.querySelector('.bq-back [data-bq="volver"]').click());
    afirmar(!(await pr.$('.bq-back')), '«Volver» cierra el aviso');
  });
  await T.paso('Profesional: mapa.html enseña el aviso, «Ver planes» sin Esencial y la empresa modelo', async () => {
    await pr.goto('/mapa.html'); await pr.waitForSelector('#carga .bq-card');
    const t = await pr.textContent('#carga');
    afirmar(/Disponible en los planes/.test(t) && /Consultora/.test(t) && /Grupos/.test(t), t);
    afirmar(await pr.isHidden('#tabs'), 'las pestañas del mapa no deben verse');
    // Nada del mapa se ha pedido ni guardado
    afirmar((await (await pr.request.get('/api/mapa/principal')).status()) === 403, 'el servidor debe rechazar el mapa');
    await pr.click('#carga [data-bq="planes"]'); await pr.waitForSelector('.pl-card');
    const planes = await nombres(pr, '.pl-card .pl-it .row b');
    afirmar(JSON.stringify(planes) === JSON.stringify(['Profesional', 'Consultora', 'Grupos']), 'Mi plan: ' + planes.join(', '));
    afirmar(/Consultora/.test(await pr.textContent('.pl-card .pl-it.dest')), 'debe destacar Consultora');
    await pr.click('.pl-card .ef-x');
    // La empresa modelo enseña su mapa (datos ficticios) en cualquier plan
    await Promise.all([pr.waitForNavigation(), pr.click('#carga [data-bq="modelo"]')]);
    await pr.waitForSelector('#avisoEjemplo:not([hidden])', { timeout: 20000 });
    afirmar(/ficticios/.test(await pr.textContent('#avisoEjemplo')), 'aviso de datos ficticios');
    afirmar(await pr.isVisible('#tabs'), 'el mapa de la empresa modelo se abre');
    afirmar(!errP.length, errP.join('\n'));
  });
  await c2.close();

  /* ---------- Consultora: el mapa se abre ---------- */
  const { ctx: c3, pagina: co, errores: errC } = await nuevaPagina(nav, S.url);
  await alta(co, 'oferta-navegador-co@example.com', 'consultora');
  await T.paso('Consultora: el Mapa societario se abre sin aviso', async () => {
    await co.goto('/mapa.html'); await co.waitForSelector('#vacio:not([hidden])', { timeout: 20000 });
    afirmar(!(await co.$('#carga .bq-card')), 'Consultora no debe ver el aviso');
    afirmar(await co.evaluate(() => !Atalaya.platform.mundos().find((x) => x.k === 'mapa').lock), 'el mundo no debe estar marcado');
    afirmar(!errC.length, errC.join('\n'));
  });
  await c3.close();

  /* ---------- Esencial que ya existe: entra y ve su plan; los demás no lo ven ---------- */
  const { ctx: c4, pagina: es, errores: errE } = await nuevaPagina(nav, S.url);
  await alta(es, 'oferta-navegador-es@example.com', 'profesional');
  const adm = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN });
  const id = (await adm.api('/admin/users')).body.users.find((u) => u.email === 'oferta-navegador-es@example.com').id;
  afirmar((await adm.api('/admin/users/' + id, 'PATCH', { plan: 'esencial' })).status === 200, 'asignar Esencial');
  await T.paso('Esencial que ya existe: entra, sigue en Esencial y «Mi plan» lo enseña como su plan', async () => {
    await es.goto('/app.html'); await es.waitForFunction(() => window.Atalaya && Atalaya.platform && Atalaya.platform.user);
    afirmar(await es.evaluate(() => Atalaya.platform.user.plan) === 'esencial', 'plan');
    await es.evaluate(() => Atalaya.platform.panelPlanes()); await es.waitForSelector('.pl-card');
    const planes = await nombres(es, '.pl-card .pl-it .row b');
    afirmar(JSON.stringify(planes) === JSON.stringify(['Esencial', 'Profesional', 'Consultora', 'Grupos']), 'Mi plan: ' + planes.join(', '));
    afirmar(/su plan/.test(await es.textContent('.pl-card .pl-it.on')), 'Esencial, como su plan');
    afirmar(!errE.length, errE.join('\n'));
  });
  await c4.close();

  /* ---------- Mapa heredado: Profesional que ya tenía mapa el día del cambio ---------- */
  await T.paso('Profesional con mapa heredado: el mundo abierto, el mapa se abre y la carpeta lleva las escrituras al mapa', async () => {
    const H = await arrancarServidor();
    try {
      // Una cuenta de antes del cambio (entonces el mapa estaba en todos los planes): su mapa y su plan Profesional
      const c = cliente(H.url); await c.alta('heredado-navegador@example.com', 'consultora');
      afirmar((await c.api('/mapa/principal/d/sociedades/s1', 'PUT', { v: { id: 's1', nombre: 'Sociedad Ficticia Heredada, S.L.', corto: 'Ficticia Heredada', socios: [], documentada: true } })).status === 200, 'mapa');
      const a = cliente(H.url); await a.api('/admin/login', 'POST', { password: CLAVE_ADMIN });
      afirmar((await a.api('/admin/users/' + (await c.api('/me')).body.user.id, 'PATCH', { plan: 'profesional' })).status === 200, 'pasar a Profesional');
      await H.reiniciar(() => { const db = new DatabaseSync(path.join(H.datos, 'atalaya.db')); db.prepare("DELETE FROM meta WHERE k = 'migraciones'").run(); db.close(); });
      const { ctx, pagina: h, errores: errH } = await nuevaPagina(nav, H.url);
      await entrar(h, 'heredado-navegador@example.com', 'contrasena-de-prueba');
      await h.goto('/mapa.html'); await h.waitForSelector('#red .nodo', { state: 'attached', timeout: 20000 });
      afirmar(!(await h.$('#carga .bq-card')), 'no debe salir el aviso');
      const r = await h.evaluate(() => ({ plan: Atalaya.platform.user.plan, lock: Atalaya.platform.mundos().find((x) => x.k === 'mapa').lock, esc: !!(Atalaya.carpetaEmpresa && Atalaya.carpetaEmpresa.incluido('escritura')) }));
      afirmar(r.plan === 'profesional' && r.lock === false && r.esc === true, JSON.stringify(r));
      afirmar(!errH.length, errH.join('\n'));
      await ctx.close();
    } finally { await H.parar(); }
  });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
