// Atalaya · prueba en el navegador de los créditos extra de IA: saldo e historial en el menú de la cuenta y en el contador del
// Mapa societario, aviso al llegar a un límite (qué se ha agotado, cuándo se renueva, el saldo) sin botón de compra cuando la
// compra está apagada y con él cuando hay paquetes, y la administración añadiendo créditos. Cuentas y datos ficticios.
// Uso: node pruebas/navegador/creditos.mjs   (CREDITOS_CAPTURAS=<carpeta> deja además las capturas)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const DEST = process.env.CREDITOS_CAPTURAS ? path.resolve(process.env.CREDITOS_CAPTURAS) : null;
if (DEST) fs.mkdirSync(DEST, { recursive: true });
const limpiar = (p) => p.evaluate(() => document.querySelectorAll('.at-demo, .demo-aviso, .at-prueba').forEach((x) => x.remove())).catch(() => {});
async function foto(p, nombre) { if (!DEST) return; await limpiar(p); await p.screenshot({ path: path.join(DEST, nombre + '.png') }); }
// Los 429 de las consultas por encima del límite son esperados (la consola del navegador los apunta como recurso fallido)
const reales = (errs) => errs.filter((e) => !/status of 429/.test(e));
const chat = (p, texto) => p.request.post('/api/chat', { data: { messages: [{ role: 'user', content: texto }], page: 'estrategia' } });
async function cookieAdmin(ctx, url) {
  const adm = cliente(url); afirmar((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status === 200, 'login de administración');
  const [nombre, valor] = adm.cookie.split('='); await ctx.addCookies([{ name: nombre, value: valor, domain: new URL(url).hostname, path: '/' }]);
  return adm;
}
async function abrirMenu(p) { await p.waitForSelector('.acc-btn', { timeout: 20000 }); await p.click('.acc-btn'); await p.waitForSelector('.acc-menu [data-creditos]', { state: 'visible' }); }

const S = await arrancarServidor({ IA_DIARIA_PRUEBA: '2' });
const nav = await abrirNavegador();
const T = pasos('Créditos de IA');
try {
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'creditos-navegador@example.com', 'consultora');
  const adm = await cookieAdmin(ctx, S.url);
  const id = (await (await p.request.get('/api/me')).json()).user.id;
  afirmar((await adm.api(`/admin/users/${id}/creditos`, 'POST', { cantidad: 3.5, motivo: 'Créditos de prueba para el navegador' })).status === 200, 'dar créditos');

  await T.paso('menú de la cuenta: «Créditos extra: 3,5» y su historial, sin botón de compra', async () => {
    await p.goto('/app.html'); await abrirMenu(p);
    const t = await p.textContent('.acc-menu [data-creditos]');
    afirmar(/Créditos extra: 3,5/.test(t), t);
    await p.click('.acc-menu [data-creditos]');
    await p.waitForSelector('dialog.cr-creditos[open]');
    const d = await p.textContent('dialog.cr-creditos');
    afirmar(/Créditos extra: 3,5/.test(d), d);
    afirmar(d.includes('Créditos de prueba para el navegador') && d.includes('+3,5'), 'falta el movimiento en el historial');
    afirmar(d.includes('Pida a su consultor o administrador más créditos'), 'sin compra: pedir créditos');
    afirmar(await p.locator('dialog.cr-creditos [data-crpaq]').count() === 0, 'no debe haber botón de compra');
    await foto(p, 'creditos-saldo-usuario');
    await p.click('dialog.cr-creditos .cr-x');
    await p.waitForSelector('dialog.cr-creditos', { state: 'detached', timeout: 3000 });
  });

  await T.paso('límite alcanzado: aviso con lo agotado, la renovación y el saldo; sin compra, pedir créditos', async () => {
    // 2 consultas dentro de la cuota y 3 con créditos (quedan 0,5); la siguiente necesita 1
    for (let i = 0; i < 5; i++) afirmar((await chat(p, 'Pregunta ' + i)).status() === 200, 'consulta ' + i);
    const st = await p.evaluate(() => window.Atalaya.platform.api('/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'Una más' }], page: 'estrategia' }) }).then(() => 200, (e) => e.status));
    afirmar(st === 429, 'debería pararse: ' + st);
    await p.waitForSelector('dialog.cr-tope[open]');
    const d = await p.textContent('dialog.cr-tope');
    afirmar(d.includes('Se ha agotado la cuota diaria de IA de su cuenta'), d);
    afirmar(/Se renueva mañana, \d+ de \w+/.test(d), 'falta la renovación: ' + d);
    afirmar(d.includes('Créditos extra: 0,5') && d.includes('esta consulta necesita 1'), d);
    afirmar(d.includes('Pida a su consultor o administrador más créditos'), d);
    afirmar(await p.locator('dialog.cr-tope [data-crcomprar]').count() === 0, 'sin compra no hay «Comprar créditos»');
    // Un segundo 429 no abre otro aviso encima
    await p.evaluate(() => window.Atalaya.platform.api('/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'Otra' }], page: 'estrategia' }) }).catch(() => {}));
    afirmar(await p.locator('dialog.cr-tope').count() === 1, 'un solo aviso');
    await foto(p, 'creditos-aviso-limite');
    // «Ver créditos e historial» lleva al saldo con los movimientos de las consultas
    await p.click('dialog.cr-tope [data-crhist]');
    await p.waitForSelector('dialog.cr-creditos[open]');
    const h = await p.textContent('dialog.cr-creditos');
    afirmar((h.match(/cuota diaria de IA de su cuenta/g) || []).length >= 3, 'faltan los cobros en el historial');
    await p.click('dialog.cr-creditos .cr-x');
  });

  await T.paso('contador de IA del Mapa societario: «Créditos extra: 0,5»', async () => {
    await p.goto('/mapa.html');
    await p.waitForFunction(() => /Créditos extra: 0,5/.test((document.querySelector('#credTxt') || {}).textContent || ''), null, { timeout: 20000 });
    const t = await p.getAttribute('#btnCreditos', 'title');
    afirmar(/Créditos extra: 0,5/.test(t || ''), 'el detalle del contador: ' + t);
    if (DEST) { await limpiar(p); await p.locator('.a360-bar').screenshot({ path: path.join(DEST, 'creditos-contador-mapa.png') }); }
  });

  await T.paso('Mapa societario: con la ventana del contador abierta, el aviso de límite queda encima y se puede usar', async () => {
    await p.click('#btnCreditos'); await p.waitForSelector('#dlg[open]');
    const st = await p.evaluate(() => window.Atalaya.platform.api('/mapa/principal/ia', { method: 'POST', body: JSON.stringify({ prompt: 'Pregunta por encima del límite' }) }).then(() => 200, (e) => e.status));
    afirmar(st === 429, 'debería pararse: ' + st);
    await p.waitForSelector('dialog.cr-tope[open]');
    await p.click('dialog.cr-tope [data-crhist]'); // si quedara debajo de la ventana del mapa, el clic no llegaría
    await p.waitForSelector('dialog.cr-creditos[open]');
    await p.click('dialog.cr-creditos .cr-x');
    await p.waitForSelector('dialog.cr-creditos', { state: 'detached', timeout: 3000 });
  });

  await T.paso('enlaces del aviso y vuelta del pago: «#creditos» abre los créditos; «?creditos=ok» avisa de la compra y se limpia', async () => {
    await p.goto('/app.html#creditos'); await p.waitForSelector('dialog.cr-creditos[open]', { timeout: 20000 });
    afirmar(!(await p.textContent('dialog.cr-creditos')).includes('Compra recibida'), 'sin compra no hay aviso de compra');
    await p.click('dialog.cr-creditos .cr-x');
    await p.goto('/app.html?creditos=ok#creditos'); await p.waitForSelector('dialog.cr-creditos[open] .cr-ok', { timeout: 20000 });
    afirmar((await p.textContent('dialog.cr-creditos .cr-ok')).includes('Compra recibida'), 'aviso de compra');
    afirmar(!/creditos=ok/.test(p.url()), 'la dirección no se limpia: ' + p.url());
    // Plan Mapa societario: el enlace lleva a mapa.html
    const { ctx: cm, pagina: pm, errores: em } = await nuevaPagina(nav, S.url);
    await alta(pm, 'creditos-mapa@example.com', 'mapa');
    await pm.goto('/mapa.html#creditos'); await pm.waitForSelector('dialog.cr-creditos[open]', { timeout: 20000 });
    afirmar((await pm.textContent('dialog.cr-creditos')).includes('Créditos extra: 0'), 'saldo en el plan Mapa');
    afirmar(!reales(em).length, reales(em).join('\n'));
    await cm.close();
  });

  await T.paso('administración: añadir créditos desde la fila, con motivo, y ver el historial', async () => {
    const { ctx: ca, pagina: a, errores: ea } = await nuevaPagina(nav, S.url);
    await cookieAdmin(ca, S.url);
    await a.goto('/admin.html'); await a.waitForSelector('#utable table', { timeout: 20000 });
    const fila = a.locator('#utable tr', { hasText: 'creditos-navegador@example.com' });
    afirmar(/Créditos · 0,5/.test(await fila.locator('[data-cred]').textContent()), 'saldo en la fila');
    await fila.locator('[data-cred]').click();
    await a.waitForSelector('#crF');
    await a.fill('#crN', '20'); await a.fill('#crM', 'Ampliación pactada (prueba)');
    await a.click('#crMas');
    await a.waitForFunction(() => (document.querySelector('#crSaldo') || {}).textContent === '20,5');
    const t = await a.textContent('#modalBody');
    afirmar(t.includes('Ampliación pactada (prueba)') && t.includes('+20'), 'el historial no recoge el movimiento');
    afirmar(t.includes('Créditos de prueba para el navegador'), 'falta el primer movimiento');
    await foto(a, 'creditos-admin-anadir');
    // Quitar más de lo que hay: error visible y el saldo no cambia
    await a.fill('#crN', '100'); await a.fill('#crM', 'Quitar de más'); await a.click('#crMenos');
    await a.waitForFunction(() => /no se pueden quitar/.test((document.querySelector('#crMsg') || {}).textContent || ''));
    afirmar((await a.textContent('#crSaldo')) === '20,5', 'el saldo no debe cambiar');
    const act = (await adm.api('/admin/actividad?accion=ia.creditos&cuenta=' + id)).body.actividad;
    afirmar(act.length === 2, 'dos movimientos de la administración en el registro: ' + act.length);
    const ea2 = reales(ea).filter((e) => !/status of 409/.test(e)); // quitar de más: 409 esperado
    afirmar(!ea2.length, ea2.join('\n'));
    await ca.close();
  });

  await T.paso('sin errores de consola', async () => { afirmar(!reales(errores).length, reales(errores).join('\n')); });
  await ctx.close();
} finally {
  await nav.close(); await S.parar();
}

/* ---------- Con paquetes a la venta (CREDITOS_PAQUETES y un Stripe simulado) ---------- */
const stripe = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"id":"cs_test_ficticia","url":"https://pago.example.com/cs_test_ficticia"}'); }); });
await new Promise((r) => stripe.listen(0, '127.0.0.1', r));
const S2 = await arrancarServidor({ IA_DIARIA_PRUEBA: '1', STRIPE_WEBHOOK_SECRET: 'whsec_prueba_navegador_ficticio', STRIPE_SECRET_KEY: 'sk_test_ficticia_de_prueba', STRIPE_API_URL: `http://127.0.0.1:${stripe.address().port}`, CREDITOS_PAQUETES: JSON.stringify([{ id: 'c100', creditos: 100, eur: 30 }, { id: 'c300', creditos: 300, eur: 80 }]) });
const nav2 = await abrirNavegador();
try {
  const { ctx, pagina: p, errores } = await nuevaPagina(nav2, S2.url);
  await alta(p, 'creditos-compra@example.com');
  await T.paso('con paquetes: el aviso de límite ofrece «Comprar créditos» y lleva a los paquetes (IVA no incluido)', async () => {
    await p.goto('/app.html'); await p.waitForSelector('.acc-btn', { timeout: 20000 });
    afirmar((await chat(p, 'Una')).status() === 200, 'primera consulta');
    await p.evaluate(() => window.Atalaya.platform.api('/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'Dos' }], page: 'estrategia' }) }).catch(() => {}));
    await p.waitForSelector('dialog.cr-tope[open] [data-crcomprar]');
    const d = await p.textContent('dialog.cr-tope');
    afirmar(d.includes('Créditos extra: 0') && !d.includes('Pida a su consultor'), d);
    await foto(p, 'creditos-aviso-limite-con-compra');
    await p.click('dialog.cr-tope [data-crcomprar]');
    await p.waitForSelector('dialog.cr-creditos[open] [data-crpaq]');
    afirmar(await p.locator('dialog.cr-creditos [data-crpaq]').count() === 2, 'dos paquetes');
    const t = await p.textContent('dialog.cr-creditos');
    afirmar(t.includes('Comprar 100 créditos') && t.includes('30 €') && t.includes('IVA no incluido'), t);
    await foto(p, 'creditos-paquetes');
  });
  await T.paso('con paquetes: sin errores de consola', async () => { afirmar(!reales(errores).length, reales(errores).join('\n')); });
  await ctx.close();
} finally {
  await nav2.close(); await S2.parar(); stripe.close();
}
T.fin();
