// Atalaya · prueba en el navegador de los planes: Mapa societario suelto, cartera de Consultora con el mapa de cada
// cliente, Grupos con grupo empresarial y cartera, tercera vista de la demostración y alta desde la página del mapa.
// Cuentas y datos ficticios. Uso: node pruebas/navegador/planes.mjs  (PLANES_CAPTURAS=<carpeta> deja además capturas)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';

const DEST = process.env.PLANES_CAPTURAS ? path.resolve(process.env.PLANES_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const limpiar = (p) => p.evaluate(() => document.querySelectorAll('.at-demo, .demo-aviso, .at-prueba').forEach((x) => x.remove())).catch(() => {});
async function foto(p, nombre, completa) { if (!DEST) return; await limpiar(p); await p.screenshot({ path: path.join(DEST, nombre + '.png'), fullPage: !!completa }); }
// Lo mismo a 390 px: abre la ruta en un contexto móvil con la misma sesión y hace la captura
async function fotoMovil(nav, url, cookies, ruta, nombre, antes) {
  if (!DEST) return;
  const { ctx, pagina: m } = await nuevaPagina(nav, url, MOVIL);
  if (cookies) await ctx.addCookies(cookies);
  await m.goto(ruta); if (antes) await antes(m); await espera(1200);
  await foto(m, nombre); await ctx.close();
}
const soc = (id, nombre) => ({ id, nombre, corto: nombre.replace(/, S\.L\.$/, ''), socios: [], documentada: true });

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Planes');
try {
  /* ---------- Página del Mapa societario: planes y alta en el plan Mapa societario ---------- */
  const { ctx: cx1, pagina: p, errores } = await nuevaPagina(nav, S.url);
  await T.paso('la página del mapa enseña el plan Mapa societario (precio a consultar) y los planes completos que incluyen el mapa', async () => {
    await p.goto('/mapa-societario.html'); await p.waitForSelector('#mlPlanes .ml-plan');
    const prim = p.locator('#mlPlanes .ml-plan').first();
    afirmar((await prim.getAttribute('data-plan-card')) === 'mapa', 'el primer plan no es el Mapa societario');
    const t = await prim.textContent();
    afirmar(t.includes('Precio a consultar') && t.includes('Probar 14 días'), t);
    afirmar(!/\d+\s?€/.test(t), 'el plan Mapa societario no debe tener precio publicado');
    // Consultora y Grupos (Profesional no incluye el mapa; Esencial ya no se ofrece)
    afirmar(await p.locator('#mlPlanes .ml-plan').count() === 3, 'planes: ' + await p.locator('#mlPlanes .ml-plan').count());
    afirmar(/destino=mapa&plan=mapa/.test(await p.getAttribute('#ctaHero', 'href')), 'la llamada principal no da de alta en el plan Mapa');
    // La sección de planes entera (sin la barra fija de arriba, que la taparía en la captura)
    if (DEST) { await p.evaluate(() => { const t = document.querySelector('.ml-top'); if (t) t.style.visibility = 'hidden'; }); await p.locator('#planes').screenshot({ path: path.join(DEST, 'landing-precios-1440.png') }); await p.evaluate(() => { const t = document.querySelector('.ml-top'); if (t) t.style.visibility = ''; }); }
    await fotoMovil(nav, S.url, null, '/mapa-societario.html#planes', 'landing-precios-390', (m) => m.waitForSelector('#mlPlanes .ml-plan').then(() => m.evaluate(() => { const y = document.querySelector('#mlPlanes').getBoundingClientRect().top + scrollY - 90; scrollTo(0, y); })));
  });
  await T.paso('la página de Atalaya: Profesional, Consultora y Grupos (sin el Mapa societario suelto ni Esencial)', async () => {
    await p.goto('/index.html'); await p.waitForSelector('#plans .plan');
    afirmar(await p.locator('#plans .plan').count() === 3, 'planes: ' + await p.locator('#plans .plan').count());
    // Las tarjetas dicen si incluyen el mapa, pero el plan suelto no tiene tarjeta en la página principal
    afirmar(!(await p.$$eval('#plans .plan h3', (xs) => xs.map((x) => x.textContent))).includes('Mapa societario'), 'el plan suelto no va en la página principal');
  });
  await T.paso('alta desde la página del mapa: cuenta en el plan Mapa societario y llegada al mapa', async () => {
    await p.goto('/mapa-societario.html'); await p.waitForSelector('#ctaHero');
    await Promise.all([p.waitForURL(/acceso\.html/), p.click('#ctaHero')]);
    await p.waitForSelector('#fUp:not([hidden])');
    afirmar((await p.textContent('#planPick')).includes('Mapa societario'), 'el alta no ofrece el plan Mapa');
    afirmar(await p.isHidden('#perPick'), 'sin precio no hay forma de pago que elegir');
    await p.fill('#upName', 'Persona Ficticia'); await p.fill('#upCo', 'Grupo Familiar Ficticio, S.L.');
    await p.fill('#upEmail', 'alta-mapa@example.com'); await p.fill('#upPass', 'contrasena-de-prueba'); await p.check('#upOk');
    await Promise.all([p.waitForURL(/mapa\.html/, { timeout: 20000 }), p.click('#fUp button[type=submit]')]);
    const me = await (await p.request.get('/api/me')).json();
    afirmar(me.user.plan === 'mapa', 'plan: ' + me.user.plan);
    afirmar(me.user.estado === 'prueba', 'debería estar en la prueba');
  });
  await T.paso('cuenta Mapa societario: llega al mapa y el menú solo ofrece el mapa', async () => {
    await p.goto('/portal.html'); await p.waitForURL(/mapa\.html/, { timeout: 15000 });
    await p.waitForSelector('#vacio:not([hidden]), #red .nodo', { state: 'attached', timeout: 15000 });
    await espera(800);
    afirmar(await p.locator('.sm-back').count() === 0, 'el puesto de mando no debe dar aviso');
    await p.click('.bm-btn');
    const mundos = await p.$$eval('#bmLista a[data-mundo]', (as) => as.map((a) => a.dataset.mundo));
    afirmar(mundos.length === 1 && mundos[0] === 'mapa', 'mundos: ' + mundos.join(','));
    await p.keyboard.press('Escape');
    afirmar((await p.getAttribute('.topbar .brand', 'href')) === 'mapa.html', 'la marca debería llevar al mapa');
    await foto(p, 'mapa-solo-inicio-1440');
    await fotoMovil(nav, S.url, await cx1.cookies(), '/mapa.html', 'mapa-solo-inicio-390', (m) => m.waitForSelector('#vacio:not([hidden])', { timeout: 15000 }));
  });
  for (const ruta of ['/app.html', '/estrategia.html', '/mesa.html', '/tablero.html', '/libro.html', '/personas.html', '/intervencion.html', '/grupo.html']) {
    await T.paso(`cuenta Mapa societario: ${ruta} lleva al mapa con el aviso`, async () => {
      await p.goto(ruta); await p.waitForURL(/mapa\.html/, { timeout: 15000 });
      await p.waitForSelector('.sm-back', { timeout: 10000 });
      const t = await p.textContent('.sm-back');
      afirmar(t.includes('No está incluido en su plan') && t.includes('Ver los planes'), t);
      if (ruta === '/estrategia.html') {
        await foto(p, 'mundo-bloqueado-1440');
        await fotoMovil(nav, S.url, await cx1.cookies(), '/estrategia.html', 'mundo-bloqueado-390', (m) => m.waitForSelector('.sm-back', { timeout: 15000 }));
        await p.click('.sm-back [data-sm="planes"]');
        await p.waitForSelector('.pl-card');
        const planes = await p.textContent('.pl-card');
        afirmar(planes.includes('Mapa societario') && planes.includes('Profesional') && planes.includes('Precio a consultar'), 'Mi plan no ofrece los planes completos');
        await p.keyboard.press('Escape');
      } else await p.click('.sm-back [data-sm="seguir"]');
    });
  }
  await T.paso('cuenta Mapa societario: la guía no lleva a otros mundos', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#asFab', { timeout: 20000 });
    await p.click('#asFab'); await p.fill('#asInput', 'llévame al simulador'); await p.press('#asInput', 'Enter');
    await espera(2500);
    afirmar(/mapa\.html/.test(p.url()), 'la guía ha salido del mapa');
  });
  await T.paso('cuenta Mapa societario: sin errores de consola', async () => { afirmar(!errores.filter((e) => !/status of 403/.test(e)).length, errores.join('\n')); });

  /* ---------- Consultora: el mapa de cada cliente desde la cartera ---------- */
  const { ctx: cx2, pagina: c, errores: err2 } = await nuevaPagina(nav, S.url);
  await alta(c, 'consultora-mapa@example.com', 'consultora');
  await T.paso('Consultora: la cartera tiene «Mapa societario» en cada cliente y abre el mapa de ese cliente', async () => {
    const reg = { lista: [{ id: 'principal', nombre: 'Despacho Ficticio, S.L.', rol: 'cliente' }, { id: 'cli1', nombre: 'Cliente Ficticio Uno, S.L.', rol: 'cliente', datosReales: true }, { id: 'cli2', nombre: 'Cliente Ficticio Dos, S.L.', rol: 'cliente', datosReales: true }] };
    afirmar((await c.request.put('/api/data/empresas', { data: reg })).ok(), 'registro');
    afirmar((await c.request.put('/api/mapa/cli1/d/sociedades/s1', { data: { v: soc('s1', 'Patrimonial Ficticia Uno, S.L.') } })).ok(), 'mapa del cliente');
    await c.goto('/grupo.html'); await c.waitForSelector('[data-mapa="cli1"]', { timeout: 20000 });
    afirmar(await c.locator('[data-mapa]').count() >= 3, 'falta la acción en alguna empresa');
    afirmar((await c.textContent('[data-mapa="cli1"]')).includes('1'), 'debería decir cuántas sociedades tiene su mapa');
    await foto(c, 'consultora-cartera-mapa-1440');
    await fotoMovil(nav, S.url, await cx2.cookies(), '/grupo.html', 'consultora-cartera-mapa-390', (m) => m.waitForSelector('[data-mapa="cli1"]', { timeout: 20000 }).then(() => m.locator('[data-mapa="cli1"]').first().scrollIntoViewIfNeeded()));
    await Promise.all([c.waitForURL(/mapa\.html/), c.click('[data-mapa="cli1"]')]);
    await c.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    afirmar((await c.textContent('.emp-btn')).includes('Cliente Ficticio Uno'), 'el mapa no está en el cliente');
    { const t = await c.textContent('#red'); afirmar(t.includes('Patrimonial'), 'no es el mapa de ese cliente: ' + t.slice(0, 200)); }
  });
  await T.paso('Consultora: el selector de empresa del mapa cambia al mapa de otro cliente (vacío y separado)', async () => {
    await c.click('.emp-btn'); await c.click('[data-emp="cli2"]');
    await c.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    afirmar((await c.textContent('.emp-btn')).includes('Cliente Ficticio Dos'), 'no cambió de cliente');
  });
  await T.paso('Consultora: sin errores de consola', async () => { afirmar(!err2.length, err2.join('\n')); });

  /* ---------- Grupos y demostración ---------- */
  const { ctx: cx3, pagina: g, errores: err3 } = await nuevaPagina(nav, S.url);
  await entrar(g, CORREO_DEMO, CLAVE_DEMO);
  await T.paso('demostración en Grupos: grupo empresarial y cartera de clientes en dos pestañas', async () => {
    afirmar((await g.request.post('/api/me/demo/vista', { data: { plan: 'grupos' } })).ok(), 'vista Grupos');
    await g.goto('/grupo.html'); await g.waitForSelector('[data-vista="cartera"]', { timeout: 20000 });
    afirmar((await g.textContent('h2.st-title')).includes('Grupo empresarial'), 'empieza en el grupo');
    afirmar((await g.textContent('#gMain')).includes('Teralba Distribución'), 'faltan las sociedades');
    afirmar(!(await g.textContent('.gr-tab')).includes('Mecanizados Brezovia'), 'un cliente no va en el grupo');
    await foto(g, 'grupos-grupo-1440');
    await fotoMovil(nav, S.url, await cx3.cookies(), '/grupo.html', 'grupos-grupo-390', (m) => m.waitForSelector('[data-vista="cartera"]', { timeout: 20000 }));
    await g.click('[data-vista="cartera"]');
    await g.waitForFunction(() => document.querySelector('h2.st-title') && document.querySelector('h2.st-title').textContent.includes('Cartera de clientes'), null, { timeout: 15000 });
    await g.waitForSelector('[data-mapa="dgc1"]');
    afirmar(/vista=cartera/.test(g.url()), 'la vista va en la dirección');
    afirmar(!(await g.textContent('.gr-tab')).includes('Teralba Distribución'), 'una sociedad no va en la cartera');
    afirmar(await g.locator('[data-mod="operativa"]').count() === 1, 'falta la cartera operativa');
    await foto(g, 'grupos-cartera-1440');
    await fotoMovil(nav, S.url, await cx3.cookies(), '/grupo.html?vista=cartera', 'grupos-cartera-390', (m) => m.waitForSelector('[data-mapa="dgc1"]', { timeout: 20000 }));
    await Promise.all([g.waitForURL(/mapa\.html/), g.click('[data-mapa="dgc1"]')]);
    await g.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    afirmar((await g.textContent('.emp-btn')).includes('Brezovia'), 'el mapa no está en el cliente');
  });
  await T.paso('demostración en Grupos: abre personas y la auditoría integral (incluidas)', async () => {
    for (const ruta of ['/personas.html', '/intervencion.html']) {
      await g.goto(ruta); await g.waitForSelector('#account .acc-btn', { state: 'attached', timeout: 20000 }); await espera(1200);
      afirmar(await g.locator('.bq-card').count() === 0, ruta + ' sale bloqueada en Grupos');
    }
  });
  await T.paso('demostración: tercera vista «Mapa societario» desde el menú de la cuenta', async () => {
    await g.goto('/portal.html'); await g.waitForSelector('#account .acc-btn', { state: 'attached', timeout: 20000 });
    await g.click('#account .acc-btn');
    const b = g.locator('[data-demovista="mapa"]');
    afirmar(await b.count() === 1, 'falta la vista Mapa societario');
    afirmar(await g.locator('[data-demovista="consultora"]').count() === 1, 'falta la vista Consultora');
    await b.click(); await Promise.all([g.waitForURL(/mapa\.html/, { timeout: 20000 }), b.click()]);
    await g.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    afirmar((await g.textContent('#red')).includes('Teralba'), 'el grupo ficticio del mapa');
    await g.goto('/app.html'); await g.waitForURL(/mapa\.html/, { timeout: 15000 });
    await g.waitForSelector('.sm-back', { timeout: 10000 });
    // De vuelta a la vista de siempre, para no dejar la demostración en otro plan
    afirmar((await g.request.post('/api/me/demo/vista', { data: { plan: 'consultora' } })).ok(), 'vuelta a Consultora');
  });
  await T.paso('Grupos y demostración: sin errores de consola', async () => { afirmar(!err3.length, err3.join('\n')); });

  /* ---------- Administración: «Nuevo usuario» y «Conceder acceso» con el plan Mapa societario ---------- */
  await T.paso('administración: el plan Mapa societario está en «Nuevo usuario» y se concede con cuota pactada', async () => {
    const adm = cliente(S.url); afirmar((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status === 200, 'login');
    const { ctx: cx4, pagina: a } = await nuevaPagina(nav, S.url);
    const [nombre, valor] = adm.cookie.split('='); const u = new URL(S.url);
    await cx4.addCookies([{ name: nombre, value: valor, domain: u.hostname, path: '/' }]);
    await a.goto('/admin.html'); await a.waitForSelector('#utable table', { timeout: 20000 });
    const fila = a.locator('#utable tr', { hasText: 'alta-mapa@example.com' });
    afirmar(await fila.locator('[data-conc]').count() === 1, 'falta «Conceder acceso» en la fila');
    afirmar((await fila.textContent()).includes('a consultar'), 'la cuota del plan sin precio');
    await fila.locator('[data-conc]').click();
    await a.waitForSelector('#cForm');
    afirmar(await a.$eval('#cPlan', (s) => s.value) === 'mapa', 'el plan del diálogo debería ser el de la cuenta');
    await cx4.close();
  });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
