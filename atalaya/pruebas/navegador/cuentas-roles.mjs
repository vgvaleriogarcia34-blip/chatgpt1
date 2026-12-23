// Atalaya · prueba en el navegador de la cuenta con roles (servidor real, datos inventados)
// El titular prepara y publica la copia de una empresa con un grupo de ejemplo; una persona de «dirección del cliente»
// entra con el enlace de la invitación, elige su contraseña, acepta y ve en solo lectura la situación, los documentos
// pendientes y el mapa (el mismo código del mapa, alimentado con la copia), sin herramientas de trabajo ni nada interno.
// Un consultor entra a trabajar en la empresa asignada. 1440 y 390 px sin desplazamiento horizontal.
// Uso: node pruebas/navegador/cuentas-roles.mjs [carpeta de capturas]   (o CUENTAS_CAPTURAS=<carpeta>)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { arrancarServidor, RAIZ, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar, espera } from '../util/navegador.mjs';

const CAPT = process.argv[2] || process.env.CUENTAS_CAPTURAS || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const INTERNO = 'CENTINELA';
// Grupo de ejemplo (todo inventado) con la misma forma que guarda el mapa, más contenido interno marcado
const ctxVm = { console }; ctxVm.globalThis = ctxVm; vm.createContext(ctxVm);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'js/mapa/ejemplo.js'), 'utf8'), ctxVm);
const docs = JSON.parse(JSON.stringify(ctxVm.A360.ejemploMapa('teralba')));
docs['notas/interna'] = { id: 'interna', soc: 'holding', titulo: INTERNO + ' nota interna', que: INTERNO };
docs['config/lectura-x'] = { texto: INTERNO + ' lectura' };
docs['config/general'].contexto = INTERNO + ' contexto';
const riesgos = Object.entries(docs).filter(([k]) => k.startsWith('riesgos/')).map(([, v]) => v);
docs['riesgos/' + riesgos[1].id].titulo = INTERNO + ' riesgo interno';
const capt = async (p, n, completa) => { if (CAPT) { await p.evaluate(() => document.querySelectorAll('.at-demo, .demo-aviso, .at-prueba').forEach((x) => x.remove())).catch(() => {}); await p.screenshot({ path: path.join(CAPT, n), fullPage: !!completa }); } };
const anchoOk = async (p, w) => { const sw = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(sw <= w, 'ancho ' + sw + ' · ' + await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)).join(' '))); };
const sinInterno = async (p, donde) => { const t = await p.evaluate(() => document.documentElement.outerHTML); afirmar(!t.includes(INTERNO), donde + ': hay contenido interno en la página'); };

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Cuenta con roles');
try {
  const tit = await nuevaPagina(nav, S.url);
  let cuentaA, enlaceDir, enlaceCons;
  await T.paso('el titular prepara la cuenta: empresa con grupo de ejemplo, riesgo visible, situación y publicación', async () => {
    await alta(tit.pagina, 'titular-roles@example.com', 'consultora');
    const api = (r, m, d) => tit.pagina.request.fetch('/api' + r, { method: m || 'GET', data: d, headers: { 'Content-Type': 'application/json' } }).then(async (x) => ({ status: x.status(), body: await x.json() }));
    cuentaA = (await api('/me')).body.user.id;
    afirmar((await api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Despacho ficticio' }, { id: 'teralba', nombre: 'Grupo Teralba (ejemplo)' }, { id: 'otra', nombre: 'Otra empresa ficticia' }] })).status === 200);
    afirmar((await api('/mapa/teralba/lote', 'POST', { docs })).status === 200);
    afirmar((await api('/accesos/copias/teralba/ajustes', 'PUT', { riesgosVisibles: [riesgos[0].id, riesgos[2].id], situacion: 'Hemos revisado las escrituras de las cinco sociedades. Faltan los estatutos vigentes de Teralba Servicios y el libro registro de socios de la cabecera.' })).status === 200);
    const pub = await api('/accesos/copias/teralba/publicar', 'POST', {});
    afirmar(pub.status === 200 && pub.body.estado.version === 1, JSON.stringify(pub.body));
    const d = await api('/accesos/miembros', 'POST', { email: 'direccion-roles@example.com', nombre: 'Dirección Ficticia', rol: 'direccion_cliente', empresas: ['teralba'] });
    afirmar(d.status === 200 && d.body.enlace, JSON.stringify(d.body)); enlaceDir = d.body.enlace;
    const c = await api('/accesos/miembros', 'POST', { email: 'consultor-roles@example.com', nombre: 'Consultor Ficticio', rol: 'consultor', empresas: ['teralba'] });
    afirmar(c.status === 200 && c.body.enlace); enlaceCons = c.body.enlace;
  });

  await T.paso('panel del titular: personas con acceso y vista previa igual que la del cliente', async () => {
    const p = tit.pagina;
    await p.goto('/accesos.html');
    await p.waitForSelector('[data-miembro="direccion-roles@example.com"]');
    afirmar(/Invitación pendiente/.test(await p.textContent('[data-miembro="direccion-roles@example.com"]')));
    await p.click('[data-preparar="teralba"]');
    await p.waitForSelector('#acPrevia .cv');
    const t = await p.textContent('#acPrevia');
    afirmar(/Vista previa/.test(t) && /Solo lectura/.test(t) && /Versión 2/.test(t), t.slice(0, 200));
    afirmar(!t.includes(INTERNO), 'la vista previa no lleva lo interno');
    await capt(p, 'roles-titular-1440.png', true);
  });

  const cli = await nuevaPagina(nav, S.url);
  await T.paso('la dirección del cliente entra con el enlace, elige contraseña, acepta y ve lo publicado', async () => {
    const p = cli.pagina;
    await p.goto(enlaceDir.replace(/^https?:\/\/[^/]+/, ''));
    await p.fill('#rsPass', 'contrasena-cliente-1'); await p.fill('#rsPass2', 'contrasena-cliente-1');
    await p.click('#fReset button[type="submit"]');
    await p.waitForURL(/cuentas\.html/);
    await p.waitForSelector('[data-aceptar]');
    await p.click('[data-aceptar]');
    await p.waitForSelector('.cv');
    const t = await p.textContent('#cuMain');
    afirmar(/Solo lectura/.test(t) && /Versión 1 · publicada el/.test(t), t.slice(0, 300));
    afirmar(/Situación/.test(t) && /Documentos pendientes/.test(t) && /Mapa societario/.test(t));
    afirmar(/estatutos vigentes/.test(t), 'situación escrita por el titular');
    await sinInterno(p, 'cuentas.html');
    afirmar(!/Otra empresa ficticia|Despacho ficticio/.test(t), 'nada de otras empresas de la cuenta');
    await anchoOk(p, 1440);
    await capt(p, 'roles-cliente-1440.png', true);
  });

  await T.paso('el mapa en solo lectura: el mismo dibujo, sin herramientas de trabajo, sin nada interno', async () => {
    const p = cli.pagina;
    await p.click('#cvVerMapa');
    await p.waitForURL(/mapa\.html\?copia=teralba/);
    await p.waitForFunction(() => window.A360 && window.A360.listo && document.querySelectorAll('#red g, #red rect').length > 3, null, { timeout: 15000 });
    const aviso = await p.textContent('#avisoEjemplo');
    afirmar(/Solo lectura/.test(aviso) && /versión 1/.test(aviso), aviso);
    for (const sel of ['#btnActTodo', '#btnCarpeta', '#subirNueva', '#grupoEditar', '#btnLineas', '#tabs button[data-v="supuestos"]', '#tabs button[data-v="actas"]']) afirmar(!(await p.isVisible(sel)), 'no debería verse ' + sel);
    afirmar(await p.isVisible('#tabs button[data-v="riesgos"]'));
    await sinInterno(p, 'mapa.html?copia');
    await p.click('#tabs button[data-v="riesgos"]');
    const n = await p.$$eval('#listaRiesgos .riesgo, #v-riesgos .riesgo', (L) => L.length).catch(() => 0);
    afirmar(n === 2, 'dos riesgos publicados, hay ' + n);
    await p.click('#tabs button[data-v="mapa"]');
    await espera(300);
    await p.mouse.move(1430, 890); await espera(200);
    await capt(p, 'roles-cliente-mapa-1440.png');
    afirmar(!cli.errores.length, cli.errores.join('\n'));
  });

  await T.paso('390 px: sus accesos y el mapa en solo lectura sin desplazamiento horizontal', async () => {
    const m = await nuevaPagina(nav, S.url, MOVIL);
    const r = await m.pagina.request.post('/api/login', { data: { email: 'direccion-roles@example.com', password: 'contrasena-cliente-1' } });
    afirmar(r.ok());
    await m.pagina.goto('/cuentas.html');
    await m.pagina.waitForSelector('.cv');
    await anchoOk(m.pagina, 390);
    await capt(m.pagina, 'roles-cliente-390.png', true);
    await m.pagina.goto(`/mapa.html?copia=teralba&cuenta=${cuentaA}`);
    await m.pagina.waitForFunction(() => window.A360 && window.A360.listo, null, { timeout: 15000 });
    await espera(400);
    await capt(m.pagina, 'roles-cliente-mapa-390.png');
    afirmar(!m.errores.length, m.errores.join('\n'));
    await m.ctx.close();
  });

  await T.paso('retirar la copia: el cliente deja de verla al volver a cargar', async () => {
    const x = await tit.pagina.request.post('/api/accesos/copias/teralba/retirar', { data: {} });
    afirmar(x.ok());
    await cli.pagina.goto('/cuentas.html');
    await cli.pagina.waitForSelector('.cu-caja');
    afirmar(/Todavía no se ha publicado nada/.test(await cli.pagina.textContent('#cuMain')));
    await cli.pagina.goto(`/mapa.html?copia=teralba&cuenta=${cuentaA}`);
    await cli.pagina.waitForFunction(() => /No se ha podido abrir el mapa/.test(document.getElementById('carga').textContent), null, { timeout: 10000 });
    await tit.pagina.request.post('/api/accesos/copias/teralba/publicar', { data: {} });
  });

  await T.paso('el consultor entra a trabajar en su empresa (los mismos datos, no una copia)', async () => {
    const k = await nuevaPagina(nav, S.url);
    const p = k.pagina;
    await p.goto(enlaceCons.replace(/^https?:\/\/[^/]+/, ''));
    await p.fill('#rsPass', 'contrasena-consultor-1'); await p.fill('#rsPass2', 'contrasena-consultor-1');
    await p.click('#fReset button[type="submit"]');
    await p.waitForURL(/cuentas\.html/);
    await p.click('[data-aceptar]');
    await p.waitForSelector('[data-trabajar]');
    await p.click('[data-trabajar]');
    await p.waitForURL(/mapa\.html/);
    await p.waitForFunction(() => window.A360 && window.A360.listo && window.A360.estado().soc.length > 3, null, { timeout: 15000 }).catch(async (e) => { console.log('Estado de la página al fallar:', p.url(), k.errores, await p.evaluate(() => [window.A360 && window.A360.empresa, document.getElementById('carga') && document.getElementById('carga').textContent, sessionStorage.getItem('atalaya.cuenta')]).catch(() => '')); throw e; });
    afirmar(await p.evaluate(() => window.A360.empresa.id) === 'teralba', 'abre la empresa asignada');
    afirmar(await p.evaluate(() => window.A360.estado().not.some((x) => x.id === 'interna')), 'el consultor ve lo interno de su empresa');
    afirmar(await p.isVisible('#btnActTodo'), 'con las herramientas de trabajo');
    const ids = await p.evaluate(() => window.Atalaya.platform.empresas.lista().map((e) => e.id));
    afirmar(!ids.includes('otra') && !ids.includes('principal'), 'solo sus empresas: ' + ids.join(','));
    await capt(p, 'roles-consultor-1440.png');
    // En esta fase trabaja solo en el Mapa societario: otro mundo le lleva al mapa
    await p.goto('/portal.html');
    await p.waitForURL(/mapa\.html/);
    afirmar(!k.errores.length, k.errores.join('\n'));
    await k.ctx.close();
  });

  await T.paso('quien ya tiene su cuenta y recibe acceso: al entrar elige cuenta; con su prueba vencida, la pantalla de pago enseña sus accesos', async () => {
    const adm = await nuevaPagina(nav, S.url);
    afirmar((await adm.pagina.request.post('/api/admin/login', { data: { password: CLAVE_ADMIN } })).ok());
    for (const [email, vencida] of [['propia-vigente@example.com', false], ['propia-vencida@example.com', true]]) {
      const q = await nuevaPagina(nav, S.url);
      await alta(q.pagina, email, 'profesional');
      const yo = await (await q.pagina.request.get('/api/me')).json();
      const inv = await tit.pagina.request.post('/api/accesos/miembros', { data: { email, rol: 'direccion_cliente', empresas: ['teralba'] } });
      afirmar(inv.ok(), await inv.text());
      afirmar(!/#reset=/.test((await inv.json()).enlace), 'ya tiene contraseña: no se le da un enlace para elegirla');
      if (vencida) afirmar((await adm.pagina.request.patch('/api/admin/users/' + yo.user.id, { data: { pagado: true, venceAcceso: '2020-01-01T00:00:00.000Z' } })).ok());
      await q.pagina.request.post('/api/logout', { data: {} });
      await q.pagina.goto('/acceso.html');
      await q.pagina.fill('#inEmail', email); await q.pagina.fill('#inPass', 'contrasena-de-prueba');
      await q.pagina.click('#fIn button[type="submit"]');
      if (!vencida) {
        await q.pagina.waitForURL(/cuentas\.html/);
        await q.pagina.waitForSelector('[data-aceptar]');
        afirmar(/Su propia cuenta/.test(await q.pagina.textContent('#cuMain')), 'su propia cuenta en la misma lista');
      } else {
        await q.pagina.waitForSelector('#payOtras');
        await q.pagina.click('#payOtras a');
        await q.pagina.waitForURL(/cuentas\.html/);
        await q.pagina.click('[data-aceptar]');
        await q.pagina.waitForSelector('.cv');
      }
      afirmar(!q.errores.filter((x) => !/status of 402/.test(x)).length, q.errores.join('\n'));
      await q.ctx.close();
    }
    await adm.ctx.close();
  });
  afirmar(!tit.errores.length, tit.errores.join('\n'));
} finally {
  await nav.close();
  await S.parar();
  T.fin();
}
