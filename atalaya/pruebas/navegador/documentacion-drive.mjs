// Atalaya · prueba en el navegador de la Documentación de la empresa con Google Drive (Google simulado, datos inventados)
// Sin Google configurado: entrada «Documentación» en la barra, Drive «pendiente de activar por la administración», archivos
// a mano con el mismo reparto, política de contenidos sin Google y aviso en la administración. Con Google configurado (datos
// ficticios): Google Identity, el selector y la API de Drive simulados. El simulador de Drive solo deja ver lo que el usuario
// ha elegido en el selector (como el permiso drive.file); en un paso aparte deja ver toda la carpeta (por si Google lo hiciera).
// Conectar (carpeta y archivos), primer reparto por destino, documento de Google exportado a PDF, volver a entrar con un archivo
// cambiado y otro nuevo (solo esos se descargan; el nuevo se añade con «Añadir archivos nuevos de la carpeta»), token sin
// ventana que falla → «Comprobar la carpeta», desconectar, ningún token en el servidor, plan Mapa societario y demostración.
// Uso: node pruebas/navegador/documentacion-drive.mjs [carpeta de capturas]
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';
import { pdfTexto, RELLENO } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || process.env.DRIVE_CAPTURAS || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const capt = async (p, n, completa) => { if (CAPT) { await p.evaluate(() => document.querySelectorAll('.at-demo, .demo-aviso, .at-prueba').forEach((x) => x.remove())).catch(() => {}); await p.screenshot({ path: path.join(CAPT, n), fullPage: !!completa }); } };
const json = async (p, ruta) => (await (await p.request.get(ruta)).json());
const registro = async (p, emp) => Object.values((await json(p, `/api/mapa/${emp}/c/archivos`)).docs || {});
const porRuta = (reg, r) => reg.find((x) => x.ruta === r) || null;
const destinos = (p) => p.$$eval('#ceResumen .ce-fila', (L) => Object.fromEntries(L.map((x) => [x.dataset.destino, x.textContent])));
const anchoOk = async (p) => { const sw = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(sw <= 390, 'ancho ' + sw + ' · ' + await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)).join(' '))); };
const cspDe = async (p, pag) => (await p.request.get(pag)).headers()['content-security-policy'] || '';
const directiva = (csp, d) => (csp.split(';').map((x) => x.trim()).find((x) => x.startsWith(d + ' ')) || '');

/* ---------- Google Drive simulado (en la prueba, no en el navegador) ---------- */
const CSV = (t) => Buffer.from(t, 'utf8');
const C1 = 'carpetaFicticia1';
function driveNuevo() {
  return {
    verTodo: false, concedidos: new Set(), descargas: [], exportaciones: [], peticiones: [], selector: [], aElegir: [],
    archivos: {
      [C1]: { id: C1, name: 'Documentos Drive (prueba)', mimeType: 'application/vnd.google-apps.folder', parents: ['root'] },
      e1: { id: 'e1', name: 'Escritura de constitucion.pdf', mimeType: 'application/pdf', md5Checksum: 'md5-e1', modifiedTime: '2025-01-10T10:00:00Z', parents: [C1], cuerpo: pdfTexto([['ESCRITURA DE CONSTITUCION DE FICTARIA DRIVE PRUEBA, S.L.', ...RELLENO]]), tipo: 'application/pdf' },
      v1: { id: 'v1', name: 'Ventas 2025.csv', mimeType: 'text/csv', md5Checksum: 'md5-v1', modifiedTime: '2025-02-01T10:00:00Z', parents: [C1], cuerpo: CSV('Cliente,Producto,Importe\nCliente Drive A,Producto 1,120000\nCliente Drive B,Producto 2,80000\n'), tipo: 'text/csv' },
      s1: { id: 's1', name: 'Compras por proveedor', mimeType: 'application/vnd.google-apps.spreadsheet', modifiedTime: '2025-03-02T10:00:00Z', parents: [C1], cuerpo: CSV('Proveedor,Importe\nProveedor Drive A,5000\nProveedor Drive B,3000\n'), tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      g1: { id: 'g1', name: 'Nota de la direccion', mimeType: 'application/vnd.google-apps.document', modifiedTime: '2025-03-01T10:00:00Z', parents: [C1], cuerpo: pdfTexto([['Nota breve de la direccion sobre el plan comercial del proximo ano.', 'Datos ficticios para la prueba de Atalaya.']]), tipo: 'application/pdf' }
    }
  };
}
let G = driveNuevo();
const visible = (f) => f && (G.verTodo || G.concedidos.has(f.id)) && !f.borrado;
const meta = (f) => { const { cuerpo, tipo, borrado, ...m } = f; return m; };
async function rutasGoogle(ctx) {
  const aGoogle = [];
  await ctx.route(/https:\/\/(accounts|apis|docs|content)\.google(apis)?\.com\/.*/, (r) => { aGoogle.push(r.request().url()); r.abort(); });
  await ctx.route(/https:\/\/www\.googleapis\.com\/.*/, (r) => {
    const u = new URL(r.request().url()), auth = r.request().headers().authorization || '';
    G.peticiones.push(u.pathname + u.search);
    if (!/^Bearer token-falso-\d+$/.test(auth)) return r.fulfill({ status: 401, body: '{}' });
    const m = u.pathname.match(/^\/drive\/v3\/files(?:\/([^/]+))?(\/export)?$/);
    if (!m) return r.fulfill({ status: 404, body: '{}' });
    if (!m[1]) {
      const q = u.searchParams.get('q') || '', padre = (q.match(/'([^']+)' in parents/) || [])[1];
      const files = Object.values(G.archivos).filter((f) => (f.parents || []).includes(padre) && visible(f)).map(meta);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ files }) });
    }
    const f = G.archivos[m[1]];
    if (!visible(f)) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":404}}' });
    if (m[2]) { G.exportaciones.push(f.id + ':' + u.searchParams.get('mimeType')); return r.fulfill({ status: 200, contentType: f.tipo, body: f.cuerpo }); }
    if (u.searchParams.get('alt') === 'media') { G.descargas.push(f.id); return r.fulfill({ status: 200, contentType: f.tipo, body: f.cuerpo }); }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(meta(f)) });
  });
  // El selector simulado: la carpeta o los archivos que «elige» el usuario (G.aElegir); lo elegido queda concedido
  await ctx.exposeFunction('__elegirEnDrive', (dentro) => {
    G.selector.push(dentro ? 'archivos:' + dentro : 'carpeta');
    const ids = dentro ? G.aElegir.splice(0) : [C1];
    ids.forEach((id) => G.concedidos.add(id));
    return ids.map((id) => { const f = G.archivos[id]; return { id, name: f.name, mimeType: f.mimeType, parentId: (f.parents || [])[0] }; });
  });
  return aGoogle;
}
// Google Identity Services y el selector, simulados en el navegador. «prueba.google» (localStorage) decide si el token sin
// ventana (prompt «none») falla, como cuando el navegador bloquea la ventana de Google sin un clic.
const GOOGLE_FALSO = () => {
  const cfg = () => { try { return JSON.parse(localStorage.getItem('prueba.google') || '{}'); } catch (e) { return {}; } };
  const apunta = (x) => { try { const L = JSON.parse(localStorage.getItem('prueba.google.tokens') || '[]'); L.push(x); localStorage.setItem('prueba.google.tokens', JSON.stringify(L)); } catch (e) { /* nada */ } };
  let n = 0;
  window.gapi = { load: (x, cb) => cb() };
  window.google = {
    accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => {
      apunta(o.prompt === 'none' ? 'silencioso' : 'con-ventana');
      if (o.scope !== 'https://www.googleapis.com/auth/drive.file') return o.callback({ error: 'scope' });
      if (o.prompt === 'none' && cfg().silencioFalla) return setTimeout(() => o.error_callback && o.error_callback({ type: 'popup_failed_to_open' }), 5);
      setTimeout(() => o.callback({ access_token: 'token-falso-' + (++n), expires_in: 3600 }), 5);
    } }) } },
    picker: { ViewId: { DOCS: 'docs', FOLDERS: 'folders' }, Action: { PICKED: 'picked', CANCEL: 'cancel' }, Feature: { MULTISELECT_ENABLED: 'multi' },
      DocsView: class { setParent(p) { this.p = p; return this; } setIncludeFolders() { return this; } setSelectFolderEnabled() { return this; } setMimeTypes() { return this; } },
      PickerBuilder: class { setOAuthToken(t) { this.t = t; return this; } setDeveloperKey(k) { this.k = k; return this; } setAppId(a) { window.__pickerAppId = a; return this; } setTitle() { return this; } setLocale() { return this; } addView(v) { this.v = v; return this; } enableFeature() { return this; } setCallback(c) { this.c = c; return this; }
        build() { const s = this; return { setVisible() { window.__elegirEnDrive(s.v.p || null).then((docs) => s.c({ action: 'picked', docs })); } }; } } }
  };
};
// Abrir la Documentación desde la barra: nada debe taparla (tras cargar algo, cerrar la Documentación recarga la página)
const abrirDoc = async (p) => { await p.waitForSelector('#docEntrada'); await p.click('#docEntrada', { timeout: 10000 }); };
// «Cerrar» tras cargar algo recarga la página (para ver los datos nuevos)
const cerrarYRecargar = (p) => Promise.all([p.waitForNavigation({ timeout: 30000 }), p.click('#ceListo')]);
const tokensPedidos = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('prueba.google.tokens') || '[]'));
// Volver a entrar en Atalaya (pestaña nueva de verdad: sin el token de la sesión ni la marca de «ya comprobado»)
async function volverAEntrar(p, pag) {
  await p.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('prueba.google.tokens'); });
  await p.goto(pag || '/portal.html');
}

const T = pasos('Documentación con Google Drive');
const nav = await abrirNavegador();

/* ---------- 1. Sin Google configurado ---------- */
const S1 = await arrancarServidor({ IA_DIARIA_PRUEBA: '300' });
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S1.url);
  const aGoogle = await rutasGoogle(ctx);
  await alta(p, 'documentacion-sin-google@example.com', 'profesional');
  await T.paso('sin Google: /api/health sin Google y la política de contenidos no abre ningún origen de Google (salvo las fuentes)', async () => {
    afirmar((await json(p, '/api/health')).google === null, 'health publica Google');
    for (const pag of ['/portal.html', '/mapa.html', '/estrategia.html']) {
      const csp = await cspDe(p, pag);
      for (const d of ['script-src', 'connect-src', 'frame-src']) afirmar(!/google/.test(directiva(csp, d)), `${pag} ${d}: ${directiva(csp, d)}`);
    }
  });
  await T.paso('sin Google: la tarjeta de primer acceso dice que Drive está pendiente de activar', async () => {
    await p.goto('/portal.html'); await p.waitForSelector('.pa-back .pa-op', { timeout: 20000 });
    const d = await p.$eval('.pa-back [data-ini="drive"]', (b) => ({ dis: b.disabled, t: b.textContent }));
    afirmar(d.dis && /pendiente de activar por la administración/.test(d.t), 'opción de Drive: ' + JSON.stringify(d));
    const ops = await p.$$eval('.pa-back .pa-op', (L) => L.map((b) => b.dataset.ini));
    afirmar(ops[0] === 'carpeta', 'la carpeta sigue primero: ' + ops.join());
    await p.click('.pa-back [data-ini="luego"]');
  });
  await T.paso('sin Google: entrada única «Documentación» en la barra; Drive pendiente; archivos a mano con el mismo reparto', async () => {
    await p.waitForSelector('#docEntrada', { timeout: 20000 });
    await abrirDoc(p); await p.waitForSelector('#cePanel #ceSin');
    afirmar((await p.textContent('#ceT')).includes('Documentación'), 'título: ' + await p.textContent('#ceT'));
    afirmar(!(await p.$('#ceDrive')), 'aparece Drive sin configurarlo');
    const pend = await p.$eval('#ceDrivePend', (b) => ({ dis: b.disabled, t: b.textContent }));
    afirmar(pend.dis && /pendiente de activar por la administración/.test(pend.t), 'Drive pendiente: ' + JSON.stringify(pend));
    afirmar((await p.textContent('#cePriv')).includes('solo ve la carpeta y los archivos que usted elige'), 'aviso de privacidad');
    afirmar(await p.$('#ceLocal:not([disabled])'), 'la carpeta local sigue disponible');
    afirmar(await p.$('#ceManual[data-ayuda]') && await p.$('#ceDrivePend[data-ayuda]'), 'botones nuevos sin ayuda «?»');
    await p.waitForFunction(() => !!window.AtalayaAyuda, null, { timeout: 10000 });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#ceManual')]);
    await fc.setFiles([{ name: 'Ventas a mano 2025.csv', mimeType: 'text/csv', buffer: CSV('Cliente,Producto,Importe\nCliente Mano A,Producto 1,1000\n') }]);
    await p.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    const d = await destinos(p);
    afirmar(d.listado && d.listado.includes('Ventas a mano 2025.csv'), 'reparto a mano: ' + JSON.stringify(d));
    await p.click('#ceEmpezar'); await p.waitForSelector('#ceResultado', { timeout: 60000 });
    const reg = await registro(p, 'principal');
    afirmar(porRuta(reg, 'Añadidos a mano/Ventas a mano 2025.csv') && porRuta(reg, 'Añadidos a mano/Ventas a mano 2025.csv').estado === 'procesado', 'registro: ' + JSON.stringify(reg));
    await cerrarYRecargar(p);
    await abrirDoc(p); await p.waitForSelector('#cePanel #ceDrivePend');
    // La ayuda del botón desactivado se ve con su «?» aparte (un botón desactivado no recibe el ratón)
    await p.hover('#ceDrivePend + .ayuda-q');
    await p.waitForFunction(() => /activar Google Drive/.test((document.getElementById('ayudaBurbuja') || {}).textContent || ''), null, { timeout: 5000 });
    await capt(p, 'drive-pendiente-1440.png');
    await p.click('#ceCerrar');
  });
  await T.paso('sin Google: la administración ve el aviso de Drive pendiente con los nombres de las variables', async () => {
    const r = await p.request.post('/api/admin/login', { data: { password: CLAVE_ADMIN } }); afirmar(r.ok(), 'login de administración');
    await p.goto('/admin.html'); await p.waitForFunction(() => /Google Drive está pendiente de activar/.test((document.getElementById('modeNote') || {}).textContent || ''), null, { timeout: 20000 });
    const t = await p.textContent('#modeNote');
    afirmar(['GOOGLE_CLIENT_ID', 'GOOGLE_PICKER_API_KEY', 'GOOGLE_APP_ID'].every((v) => t.includes(v)), 'aviso: ' + t);
  });
  await T.paso('sin Google: ninguna petición a Google y sin errores de consola', async () => {
    afirmar(!aGoogle.length && !G.peticiones.length, 'peticiones a Google: ' + aGoogle.concat(G.peticiones).join(', '));
    afirmar(!errores.length, errores.join('\n'));
  });
  await ctx.close();
} finally { await S1.parar(); }

/* ---------- 2. Con Google configurado (datos ficticios) ---------- */
const S2 = await arrancarServidor({ IA_DIARIA_PRUEBA: '300', GOOGLE_CLIENT_ID: '123456789012-ficticio.apps.googleusercontent.com', GOOGLE_PICKER_API_KEY: 'clave-ficticia-del-selector' });
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S2.url);
  await ctx.addInitScript(GOOGLE_FALSO);
  const aGoogle = await rutasGoogle(ctx);
  await alta(p, 'documentacion-drive@example.com', 'profesional');
  await T.paso('con Google: /api/health publica cliente, clave del selector y número de proyecto; la política abre solo los orígenes de Google necesarios', async () => {
    const g = (await json(p, '/api/health')).google;
    afirmar(g && g.clientId === '123456789012-ficticio.apps.googleusercontent.com' && g.pickerKey === 'clave-ficticia-del-selector' && g.appId === '123456789012', 'health: ' + JSON.stringify(g));
    const csp = await cspDe(p, '/portal.html');
    afirmar(directiva(csp, 'script-src').includes('https://accounts.google.com') && directiva(csp, 'script-src').includes('https://apis.google.com'), 'script-src: ' + directiva(csp, 'script-src'));
    const gConnect = directiva(csp, 'connect-src').split(' ').filter((h) => /google/.test(h)).sort().join(' ');
    afirmar(gConnect === 'https://accounts.google.com https://www.googleapis.com', 'connect-src: ' + directiva(csp, 'connect-src'));
    afirmar(['https://docs.google.com', 'https://accounts.google.com'].every((h) => directiva(csp, 'frame-src').includes(h)), 'frame-src: ' + directiva(csp, 'frame-src'));
    afirmar(!/\*/.test(csp), 'comodines en la política: ' + csp);
  });
  await T.paso('conectar: primero la carpeta, después sus archivos (drive.file); el primer reparto lleva cada archivo a su mundo y el documento de Google se exporta a PDF', async () => {
    await p.goto('/portal.html'); await p.waitForSelector('.pa-back .pa-op', { timeout: 20000 });
    afirmar(!(await p.$eval('.pa-back [data-ini="drive"]', (b) => b.disabled)), 'la opción de Drive de la tarjeta debe estar activa');
    await p.click('.pa-back [data-ini="luego"]');
    await p.waitForSelector('#docEntrada'); await abrirDoc(p); await p.waitForSelector('#cePanel #ceDrive');
    G.aElegir = ['e1', 'v1', 'g1', 's1'];
    await p.click('#ceDrive');
    await p.waitForSelector('#cePanel #ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar(G.selector.join('|') === `carpeta|archivos:${C1}`, 'selector: ' + G.selector.join('|'));
    afirmar(await p.evaluate(() => window.__pickerAppId) === '123456789012', 'el selector no lleva el número de proyecto');
    const d = await destinos(p);
    afirmar(d.escritura && d.escritura.includes('Escritura de constitucion.pdf'), 'escritura: ' + JSON.stringify(d));
    afirmar(d.listado && d.listado.includes('Ventas 2025.csv') && d.listado.includes('Compras por proveedor.xlsx'), 'listado (y la hoja de Google como Excel): ' + JSON.stringify(d));
    afirmar(d.documento && d.documento.includes('Nota de la direccion.pdf'), 'documento de Google: ' + JSON.stringify(d));
    afirmar(G.exportaciones.sort().join() === 'g1:application/pdf,s1:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'exportaciones: ' + G.exportaciones.join());
    afirmar((await p.textContent('#ceNombre')).includes('Documentos Drive (prueba)') && (await p.textContent('#ceNombre')).includes('Google Drive'), 'carpeta: ' + await p.textContent('#ceNombre'));
    afirmar((await p.textContent('#ceDriveNota')).includes('solo puede abrir los archivos que usted marca'), 'explicación del permiso mínimo');
    await capt(p, 'drive-resumen-1440.png');
    await p.click('#ceEmpezar'); await p.waitForSelector('#ceResultado', { timeout: 60000 });
    const reg = await registro(p, 'principal');
    const e = porRuta(reg, 'Escritura de constitucion.pdf'), v = porRuta(reg, 'Ventas 2025.csv'), g = porRuta(reg, 'Nota de la direccion.pdf');
    afirmar(e && e.estado === 'pendiente' && e.destino === 'escritura', 'escritura: ' + JSON.stringify(e));
    afirmar(v && v.estado === 'procesado' && v.mundo === 'estrategia', 'ventas: ' + JSON.stringify(v));
    afirmar(g && g.estado === 'procesado' && g.destino === 'documento' && g.huella === 'drive:2025-03-01T10:00:00Z', 'documento: ' + JSON.stringify(g));
    afirmar(v.huella === 'drive:md5-v1', 'huella por md5: ' + v.huella);
    afirmar(porRuta(reg, 'Compras por proveedor.xlsx') && porRuta(reg, 'Compras por proveedor.xlsx').destino === 'listado', 'hoja de Google: ' + JSON.stringify(porRuta(reg, 'Compras por proveedor.xlsx')));
    await capt(p, 'drive-resultado-1440.png');
    await cerrarYRecargar(p);
  });
  await T.paso('el servidor solo guarda ids, nombres, huellas y el reparto: ningún token; y rechaza un documento con un token', async () => {
    const todo = JSON.stringify(await json(p, '/api/mapa/principal'));
    afirmar(!/token|ya29/i.test(todo), 'hay un token en el servidor: ' + todo.slice(0, 400));
    const cfg = (await json(p, '/api/mapa/principal/d/config/carpeta')).v;
    afirmar(cfg.tipo === 'drive' && cfg.id === C1 && cfg.archivos.map((a) => a.id).sort().join() === 'e1,g1,s1,v1', 'conexión: ' + JSON.stringify(cfg));
    afirmar(cfg.archivos.every((a) => Object.keys(a).every((k) => ['id', 'nombre', 'padre'].includes(k))), 'campos de más: ' + JSON.stringify(cfg.archivos));
    const r = await p.request.put('/api/mapa/principal/d/config/prueba', { data: { v: { access_token: 'ya29.tokenficticiodeprueba' } } });
    afirmar(r.status() === 400, 'el servidor ha aceptado un token: ' + r.status());
    const tk = await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('atalaya.gdrive.')).length);
    afirmar(tk === 1, 'el token debería quedar solo en la sesión de la pestaña');
  });
  await T.paso('volver a entrar: token sin ventana, solo metadatos; un archivo cambiado y otro nuevo sin elegir → aviso de 1, sin descargar nada', async () => {
    G.archivos.v1.md5Checksum = 'md5-v1b'; G.archivos.v1.modifiedTime = '2025-04-01T10:00:00Z';
    G.archivos.v1.cuerpo = CSV('Cliente,Producto,Importe\nCliente Drive A,Producto 1,150000\nCliente Drive C,Producto 3,60000\n');
    G.archivos.p1 = { id: 'p1', name: 'Plantilla.csv', mimeType: 'text/csv', md5Checksum: 'md5-p1', modifiedTime: '2025-04-02T10:00:00Z', parents: [C1], cuerpo: CSV('Nombre,Puesto,Area,Coste empresa\nAna Drive,Jefa de taller,Produccion,42000\n'), tipo: 'text/csv' };
    G.archivos.e1.md5Checksum = 'md5-e1b'; G.archivos.e1.modifiedTime = '2025-04-01T11:00:00Z';
    G.descargas = []; G.exportaciones = [];
    await volverAEntrar(p);
    await p.waitForSelector('#docAviso #docAvisoLeer', { timeout: 30000 });
    afirmar((await tokensPedidos(p)).join() === 'silencioso', 'tokens: ' + (await tokensPedidos(p)).join());
    afirmar(/2 documentos nuevos o modificados/.test(await p.textContent('#docAvisoTxt')), 'aviso: ' + await p.textContent('#docAvisoTxt'));
    afirmar((await p.textContent('#docAvisoLeer')).trim() === 'Leerlos (≈ 2 consultas)', 'botón: ' + await p.textContent('#docAvisoLeer'));
    afirmar((await p.textContent('#docEntradaN')).trim() === '2', 'contador en la entrada');
    afirmar(!G.descargas.length && !G.exportaciones.length, 'se ha descargado al comprobar: ' + G.descargas.concat(G.exportaciones).join());
    await capt(p, 'drive-aviso-al-abrir-1440.png');
  });
  await T.paso('«Leerlos»: solo se descargan y se reparten los dos archivos cambiados', async () => {
    await p.click('#docAvisoLeer'); await p.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar(/0 nuevos · 2 modificados · 2 sin cambios/.test(await p.textContent('#ceTexto')), 'texto: ' + await p.textContent('#ceTexto'));
    afirmar(G.descargas.sort().join() === 'e1,v1' && !G.exportaciones.length, 'descargas: ' + G.descargas.join());
    await p.click('#ceEmpezar'); await p.waitForSelector('#ceResultado', { timeout: 60000 });
    const reg = await registro(p, 'principal');
    afirmar(porRuta(reg, 'Ventas 2025.csv').huella === 'drive:md5-v1b' && porRuta(reg, 'Escritura de constitucion.pdf').huella === 'drive:md5-e1b', 'huellas nuevas');
    await cerrarYRecargar(p);
  });
  await T.paso('«Añadir archivos nuevos de la carpeta»: el selector dentro de la carpeta; solo el nuevo se descarga y va a su mundo', async () => {
    G.descargas = [];
    await abrirDoc(p); await p.waitForSelector('#cePanel #ceDriveAnadir');
    G.aElegir = ['p1', 'e1'];
    await p.click('#ceDriveAnadir'); await p.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar(G.selector.slice(-1)[0] === 'archivos:' + C1, 'selector: ' + G.selector.join('|'));
    afirmar(/1 nuevo · 0 modificados · 4 sin cambios/.test(await p.textContent('#ceTexto')), 'texto: ' + await p.textContent('#ceTexto'));
    const d = await destinos(p);
    afirmar(Object.keys(d).join() === 'plantilla' && d.plantilla.includes('Plantilla.csv'), 'filas: ' + JSON.stringify(d));
    afirmar(G.descargas.join() === 'p1', 'descargas: ' + G.descargas.join());
    await p.click('#ceEmpezar'); await p.waitForSelector('#ceResultado', { timeout: 60000 });
    afirmar(porRuta(await registro(p, 'principal'), 'Plantilla.csv').estado === 'procesado', 'plantilla');
    await cerrarYRecargar(p);
  });
  await T.paso('«Qué se ha hecho con cada archivo»: la Documentación enseña el destino y el estado de cada uno', async () => {
    await abrirDoc(p); await p.waitForSelector('#ceRepartoD');
    await p.click('#ceRepartoD summary');
    const t = await p.textContent('#ceRepartoD');
    afirmar(/Escritura de constitucion\.pdf.*Mapa societario.*Espera en su pantalla/s.test(t) && /Plantilla\.csv.*Cargado/s.test(t), 'reparto: ' + t);
    afirmar((await p.textContent('#ceEstadoTxt')).includes('Conectada'), 'estado: ' + await p.textContent('#ceEstadoTxt'));
    await capt(p, 'drive-documentacion-1440.png');
    await p.click('#ceCerrar');
  });
  await T.paso('si Google dejara ver toda la carpeta, lo nuevo entraría solo al abrir (sin elegirlo)', async () => {
    G.verTodo = true; G.descargas = [];
    G.archivos.c2 = { id: 'c2', name: 'Compras 2025.csv', mimeType: 'text/csv', md5Checksum: 'md5-c2', modifiedTime: '2025-05-01T10:00:00Z', parents: [C1], cuerpo: CSV('Proveedor,Importe\nProveedor Drive A,5000\n'), tipo: 'text/csv' };
    await volverAEntrar(p);
    await p.waitForSelector('#docAviso #docAvisoLeer', { timeout: 30000 });
    await p.click('#docAvisoLeer'); await p.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar((await p.textContent('#cePendFuera')).includes('1 escritura en el Mapa societario'), 'la escritura pendiente en el mapa no se ve (ids de Drive): ' + await p.textContent('#ceResumen'));
    afirmar((await p.textContent('#ceResumen')).includes('Compras 2025.csv') && /1 nuevo · 0 modificados/.test(await p.textContent('#ceTexto')), 'texto: ' + await p.textContent('#ceTexto'));
    afirmar(G.descargas.join() === 'c2', 'descargas: ' + G.descargas.join());
    await p.click('#ceCancelar'); await p.click('#ceCerrar');
    G.verTodo = false; delete G.archivos.c2;
  });
  await T.paso('token sin ventana imposible: «Comprobar la carpeta» sin ventanas ni peticiones a Drive; con el clic se comprueba', async () => {
    await p.evaluate(() => localStorage.setItem('prueba.google', JSON.stringify({ silencioFalla: true })));
    const n0 = G.peticiones.length;
    await volverAEntrar(p);
    await p.waitForSelector('#docAviso #docAvisoComprobar', { timeout: 30000 });
    afirmar(G.peticiones.length === n0, 'peticiones a Drive sin token: ' + G.peticiones.slice(n0).join());
    afirmar((await tokensPedidos(p)).join() === 'silencioso', 'tokens: ' + (await tokensPedidos(p)).join());
    afirmar(await p.$('#docAvisoComprobar[data-ayuda]'), '«Comprobar la carpeta» sin ayuda');
    await capt(p, 'drive-comprobar-1440.png');
    // Otra página de la misma pestaña: no se vuelve a intentar (una vez por pestaña y empresa)
    await p.goto('/estrategia.html'); await p.waitForSelector('#docEntrada', { timeout: 30000 }); await espera(1500);
    afirmar((await tokensPedidos(p)).length === 1 && !(await p.$('#docAviso')), 'se ha vuelto a pedir el token: ' + (await tokensPedidos(p)).join());
    await volverAEntrar(p); await p.waitForSelector('#docAvisoComprobar', { timeout: 30000 });
    await p.click('#docAvisoComprobar');
    await p.waitForSelector('#cePanel #ceResumen', { timeout: 30000 });
    afirmar((await tokensPedidos(p)).join() === 'silencioso,con-ventana', 'tokens: ' + (await tokensPedidos(p)).join());
    afirmar(await p.$('#ceAlDia'), 'debería estar al día: ' + await p.textContent('#ceResumen'));
    await p.click('#ceCerrar');
    await p.evaluate(() => localStorage.removeItem('prueba.google'));
  });
  await T.paso('390 px: entrada, aviso y Documentación sin desplazamiento horizontal', async () => {
    const { pagina: m, ctx: cm, errores: errM } = await nuevaPagina(nav, S2.url, MOVIL);
    await cm.addInitScript(GOOGLE_FALSO); await rutasGoogle(cm);
    await cm.addCookies((await ctx.cookies()).map((c) => Object.assign({}, c)));
    G.archivos.v1.md5Checksum = 'md5-v1c';
    await m.goto('/portal.html'); await m.waitForSelector('#docAviso #docAvisoLeer', { timeout: 30000 });
    await anchoOk(m); await capt(m, 'drive-aviso-390.png');
    await m.click('#docAvisoLeer'); await m.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    await anchoOk(m); await capt(m, 'drive-resumen-390.png');
    await m.click('#ceCancelar'); await m.waitForSelector('#ceDriveAnadir');
    await anchoOk(m); await capt(m, 'drive-documentacion-390.png');
    afirmar(!errM.length, errM.join('\n'));
    await cm.close();
  });
  await T.paso('desconectar: la conexión se borra y al volver no se comprueba nada', async () => {
    p.once('dialog', (d) => d.accept());
    await abrirDoc(p); await p.waitForSelector('#ceDesconectar');
    await p.click('#ceDesconectar'); await p.waitForSelector('#cePanel #ceSin', { timeout: 15000 });
    const cfg = (await json(p, '/api/mapa/principal/d/config/carpeta')).v;
    afirmar(!cfg || !cfg.tipo, 'conexión: ' + JSON.stringify(cfg));
    afirmar(!(await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('atalaya.gdrive.')).length)), 'el token de Google sigue en la pestaña tras desconectar');
    await p.click('#ceCerrar');
    const n0 = G.peticiones.length;
    await volverAEntrar(p); await p.waitForSelector('#docEntrada'); await espera(1500);
    afirmar(!(await p.$('#docAviso')) && G.peticiones.length === n0 && !(await tokensPedidos(p)).length, 'se comprueba sin carpeta');
  });
  await T.paso('ninguna carga real de Google y sin errores de consola', async () => {
    afirmar(!aGoogle.length, 'se intentó cargar Google de verdad: ' + aGoogle.join(', '));
    const e = errores.filter((x) => !/status of 404/.test(x)); afirmar(!e.length, e.join('\n'));
  });
  await ctx.close();

  /* Plan Mapa societario: la Documentación con Drive solo alimenta el mapa */
  G = driveNuevo();
  const { pagina: m, ctx: cmapa, errores: errM } = await nuevaPagina(nav, S2.url);
  await cmapa.addInitScript(GOOGLE_FALSO); await rutasGoogle(cmapa);
  await alta(m, 'documentacion-drive-mapa@example.com', 'mapa');
  await T.paso('plan Mapa societario: con Drive solo entra la escritura; lo demás, «No incluido en su plan»', async () => {
    await m.goto('/mapa.html'); await m.waitForSelector('#docEntrada', { timeout: 30000 });
    await m.click('#docEntrada'); await m.waitForSelector('#cePanel #ceDrive');
    G.aElegir = ['e1', 'v1', 'g1'];
    await m.click('#ceDrive'); await m.waitForSelector('#ceResumen', { timeout: 30000 });
    const d = await destinos(m);
    afirmar(d.escritura && d.noIncluido && d.noIncluido.includes('Ventas 2025.csv') && d.noIncluido.includes('Nota de la direccion.pdf'), 'filas: ' + JSON.stringify(d));
  });
  await T.paso('sin errores de consola (plan Mapa societario)', async () => { afirmar(!errM.length, errM.join('\n')); });
  await cmapa.close();

  /* Demostración y empresa modelo: se ve, no se conecta ni se comprueba */
  const { pagina: d, ctx: cd, errores: errD } = await nuevaPagina(nav, S2.url);
  await cd.addInitScript(GOOGLE_FALSO); await rutasGoogle(cd);
  await entrar(d, CORREO_DEMO, CLAVE_DEMO);
  await T.paso('demostración y empresa modelo: Drive desactivado con su motivo y sin comprobaciones', async () => {
    const n0 = G.peticiones.length;
    await d.goto('/portal.html'); await d.waitForSelector('#docEntrada', { timeout: 30000 }); await espera(1000);
    if (await d.$('.pa-back [data-ini="luego"]')) await d.click('.pa-back [data-ini="luego"]');
    await d.click('#docEntrada'); await d.waitForSelector('#cePanel #ceBloqueo');
    afirmar((await d.textContent('#ceBloqueo')).includes('demostración'), 'motivo: ' + await d.textContent('#ceBloqueo'));
    afirmar(await d.$eval('#ceDrive', (b) => b.disabled) && await d.$eval('#ceManual', (b) => b.disabled), 'Drive y archivos a mano deben estar desactivados');
    afirmar(/empresa modelo/.test(await d.evaluate(() => Atalaya.carpetaEmpresa.bloqueo('modelo'))), 'empresa modelo');
    afirmar(G.peticiones.length === n0 && !(await tokensPedidos(d)).length, 'la demostración ha comprobado Drive');
  });
  await T.paso('sin errores de consola (demostración)', async () => { afirmar(!errD.length, errD.join('\n')); });
  await cd.close();
} finally {
  await nav.close(); await S2.parar();
}
T.fin();
