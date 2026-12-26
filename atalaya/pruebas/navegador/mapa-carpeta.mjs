// Atalaya · prueba en el navegador de la carpeta conectada del Mapa societario (servidor real + IA simulada, datos inventados)
// Carpeta local (showDirectoryPicker simulado en el navegador): 3 escrituras → se leen y aplican; «Actualizar» sin cambios →
// nada a la cola y ninguna consulta de IA; una modificada y una nueva → exactamente 2 a la cola, y lo que salió de la
// modificada se sustituye. Google Drive: no aparece sin configuración; con una configuración ficticia, el camino de Drive se
// ejecuta con Google simulado (sin ninguna llamada real a Google). Uso: node pruebas/navegador/mapa-carpeta.mjs [capturas]
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, pasos, afirmar } from '../util/navegador.mjs';
import { pdfTexto, RELLENO, arrancarIAEscrituras } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const H = 'Carpeta Patrimonial Prueba, S.L.', OB = 'Obras Carpeta Prueba, S.L.', NU = 'Nueva Carpeta Prueba, S.L.';
const pag = (t, extra) => [t, ...RELLENO, ...(extra || [])];
const CL = 'Articulo 9. Las participaciones seran intransmisibles durante toda la vida de la sociedad.';
const DOCS = {
  'constitucion-patrimonial.pdf': [[pag('CONSTITUCION DE CARPETA PATRIMONIAL PRUEBA, S.L. En Madrid, a 1 de marzo de 2014.', [CL])], { sociedad: H, tipo: 'constitución', fecha: '2014-03-01', socios_despues: [{ nombre: 'Eva Carpeta Prueba', pct: 100, pagina: 1 }], riesgos: [{ titulo: 'Participaciones intransmisibles (carpeta)', que: 'Prueba.', clase: 'incumplimiento', libro: 'LSC', articulo: '108', pagina: 1, cita: CL, nivel: 'rojo' }], resumen: 'Prueba.' }],
  'Obras/constitucion-obras.pdf': [[pag('CONSTITUCION DE OBRAS CARPETA PRUEBA, S.L. En Madrid, a 2 de abril de 2016.')], { sociedad: OB, tipo: 'constitución', fecha: '2016-04-02', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 1 }], riesgos: [], resumen: 'Prueba.' }],
  'Obras/2020/ampliacion-obras.pdf': [[pag('AMPLIACION DE OBRAS CARPETA PRUEBA, S.L. En Madrid, a 5 de mayo de 2020.')], { sociedad: OB, tipo: 'ampliación', fecha: '2020-05-05', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 1 }], riesgos: [], resumen: 'Prueba.' }],
  'Nueva/constitucion-nueva.pdf': [[pag('CONSTITUCION DE NUEVA CARPETA PRUEBA, S.L. En Madrid, a 6 de junio de 2022.')], { sociedad: NU, tipo: 'constitución', fecha: '2022-06-06', socios_despues: [{ nombre: H, pct: 100, es_sociedad: true, pagina: 1 }], riesgos: [], resumen: 'Prueba.' }]
};
const tabla = {};
for (const [r, [, prop]] of Object.entries(DOCS)) tabla[r.split('/').pop()] = prop;
tabla['ribera-drive-escritura.pdf'] = { sociedad: NU, tipo: 'constitución', fecha: '2022-06-06', socios_despues: [], riesgos: [], resumen: 'Prueba Drive.' };
const b64 = (ruta, extra) => pdfTexto(DOCS[ruta][0].map((p) => p.concat(extra || []))).toString('base64');

// showDirectoryPicker simulado: la carpeta vive en window.__carpeta (ruta → base64), con subcarpetas
const CARPETA_FALSA = () => {
  window.__carpeta = { nombre: 'Escrituras Carpeta Prueba', archivos: {} };
  const fileDe = (ruta, x) => { const bin = atob(x.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], ruta.split('/').pop(), { type: x.type }); };
  const dir = (pref, nombre) => ({ kind: 'directory', name: nombre, async getDirectoryHandle(n) { return dir(pref + n + '/', n); }, async getFileHandle(n) { const x = window.__carpeta.archivos[pref + n]; if (!x) throw new DOMException('no está', 'NotFoundError'); return { getFile: async () => fileDe(pref + n, x) }; }, async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
    async *values() { const C = window.__carpeta.archivos, vistos = new Set(); for (const r of Object.keys(C)) { if (!r.startsWith(pref)) continue; const [p0, ...mas] = r.slice(pref.length).split('/'); if (mas.length) { if (!vistos.has(p0)) { vistos.add(p0); yield dir(pref + p0 + '/', p0); } } else yield { kind: 'file', name: p0, getFile: async () => fileDe(r, C[r]) }; } } });
  window.showDirectoryPicker = async () => dir('', window.__carpeta.nombre);
};
// Google simulado (identidad, gapi y selector): devuelve una carpeta y, dentro, un archivo
const GOOGLE_FALSO = () => {
  window.__pickerUsos = [];
  window.gapi = { load: (n, cb) => cb() };
  window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => o.callback({ access_token: 'token-falso', expires_in: 3600 }) }) } },
    picker: { ViewId: { DOCS: 'docs', FOLDERS: 'folders' }, Action: { PICKED: 'picked', CANCEL: 'cancel' }, Feature: { MULTISELECT_ENABLED: 'multi' },
      DocsView: class { setParent(p) { this.p = p; return this; } setIncludeFolders() { return this; } setSelectFolderEnabled() { return this; } setMimeTypes() { return this; } },
      PickerBuilder: class { setOAuthToken() { return this; } setDeveloperKey(k) { this.k = k; return this; } setLocale() { return this; } addView(v) { this.v = v; return this; } enableFeature() { return this; } setCallback(c) { this.c = c; return this; }
        build() { const s = this; return { setVisible() { window.__pickerUsos.push(s.v.p ? 'archivos:' + s.v.p : 'carpeta'); setTimeout(() => s.c(s.v.p ? { action: 'picked', docs: [{ id: 'f1', name: 'ribera-drive-escritura.pdf', mimeType: 'application/pdf' }] } : { action: 'picked', docs: [{ id: 'c1', name: 'Escrituras en Drive (prueba)' }] }), 10); } }; } } } };
};

const IA = await arrancarIAEscrituras(tabla);
const T = pasos('Mapa societario · carpeta conectada');
const lecturas = () => IA.peticiones.filter((x) => x.escritura).length;
const capt = async (p, n) => { if (CAPT) await p.screenshot({ path: path.join(CAPT, n) }); };
async function leerYAplicarTodo(p, n) {
  await p.waitForFunction((n) => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === n, n, { timeout: 30000 });
  await p.click('#colaEmpezar');
  await p.waitForFunction((n) => window.A360.cola().filter((x) => x.estado === 'propuesta').length === n, n, { timeout: 30000 });
  await p.click('#colaRevisar');
  for (let i = 0; i < n; i++) {
    await p.waitForSelector('#colaAplicar', { timeout: 10000 });
    const nombre = await p.textContent('#colaCuerpo .cola-tit');
    await p.click('#colaAplicar');
    await p.waitForFunction((x) => { const t = document.querySelector('#colaCuerpo .cola-tit'); return !document.querySelector('#colaAplicar') || !t || t.textContent !== x; }, nombre, { timeout: 20000 });
  }
}

const S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300' });
const nav = await abrirNavegador();
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url);
  await ctx.addInitScript(CARPETA_FALSA);
  await alta(p, 'carpeta-prueba@example.com', 'consultora');
  const poner = (archivos) => p.evaluate((a) => { for (const [r, b] of Object.entries(a)) window.__carpeta.archivos[r] = b === null ? undefined : { b64: b, type: r.endsWith('.txt') ? 'text/plain' : 'application/pdf' }; for (const k of Object.keys(window.__carpeta.archivos)) if (!window.__carpeta.archivos[k]) delete window.__carpeta.archivos[k]; }, archivos);

  await T.paso('sin configuración de Google no aparece Drive; el panel de la carpeta se abre desde la barra', async () => {
    const hc = await (await p.request.get('/api/health')).json();
    afirmar(hc.google === null, 'el servidor publica Google sin configurarlo');
    await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    afirmar((await p.textContent('#carpetaTxt')).includes('sin conectar'), 'píldora: ' + await p.textContent('#carpetaTxt'));
    await p.click('#btnCarpeta');
    await p.waitForSelector('#dlg[open] #carpetaPanel');
    afirmar(!(await p.$('#carpetaDrive')), 'aparece Google Drive sin configurarlo');
    await capt(p, 'carpeta-panel-1440.png');
    await p.click('#dlgCerrar');
  });

  await T.paso('carpeta local con 3 escrituras (en subcarpetas) y un archivo que no es escritura: se leen y aplican las 3', async () => {
    await poner({ 'constitucion-patrimonial.pdf': b64('constitucion-patrimonial.pdf'), 'Obras/constitucion-obras.pdf': b64('Obras/constitucion-obras.pdf'), 'Obras/2020/ampliacion-obras.pdf': b64('Obras/2020/ampliacion-obras.pdf'), 'leeme.txt': Buffer.from('texto').toString('base64') });
    await p.click('#vacioCarpeta'); await p.click('#carpetaLocal');
    await p.waitForSelector('#dlgCola[open] #colaOrigen', { timeout: 20000 });
    const o = await p.textContent('#colaOrigen');
    afirmar(o.includes('3 nuevos · 0 modificados · 0 sin cambios · 1 no reconocido') && o.includes('leeme.txt'), 'resumen: ' + o);
    afirmar(/costará unas 6 consultas/.test(await p.textContent('#colaCoste')), 'falta la estimación de IA');
    await leerYAplicarTodo(p, 3);
    const d = (await (await p.request.get('/api/mapa/principal')).json()).docs;
    const arc = Object.entries(d).filter(([k]) => k.startsWith('archivos/'));
    afirmar(arc.length === 3 && arc.every(([, v]) => v.estado === 'procesado' && /^[0-9a-f]{64}$/.test(v.huella)), 'registro: ' + JSON.stringify(arc));
    afirmar(Object.values(d).some((v) => v && v.archivo && v.titulo === 'Participaciones intransmisibles (carpeta)'), 'el riesgo no lleva su archivo de procedencia');
    await p.click('#dlgCola .cerrar');
    await p.waitForFunction(() => /Escrituras Carpeta Prueba/.test(document.getElementById('carpetaTxt').textContent));
    await p.evaluate(() => scrollTo(0, 0));
    await capt(p, 'carpeta-pildora-1440.png');
  });

  await T.paso('carpeta del ordenador: cada escritura enseña su ruta y abre el documento', async () => {
    await p.evaluate(() => window.A360.vista('docs')); await p.evaluate(() => { const b = [...document.querySelectorAll('#listaEsc [data-esc]')].find((x) => /ampliacion-obras/.test(x.closest('li').textContent)); b.click(); }); await p.waitForSelector('#dlgVisor[open] .donde-esta');
    afirmar(/Escrituras Carpeta Prueba \/ Obras \/ 2020 \/ ampliacion-obras\.pdf/.test(await p.textContent('#dlgVisor .donde-esta')), await p.textContent('#dlgVisor .donde-esta')); await capt(p, 'ruta-ordenador.png');
    await p.evaluate(() => { window.__abierto = null; window.open = () => ({ close() {}, set location(u) { window.__abierto = u; } }); }); await p.click('#dlgVisor .donde-esta button'); await p.waitForFunction(() => /^blob:/.test(window.__abierto || ''), null, { timeout: 8000 });
    await p.click('#dlgVisor .cerrar'); await p.evaluate(() => window.A360.vista('mapa'));
  });

  await T.paso('«Actualizar» sin cambios: nada a la cola y ninguna consulta de IA', async () => {
    const antes = lecturas(), cola = await p.$$eval('#colaLista .cola-it', (L) => L.length).catch(() => 0);
    await p.click('#btnCarpetaAct');
    await p.waitForFunction(() => /0 nuevos · 0 modificados · 3 sin cambios/.test(document.getElementById('btnCarpeta').title), null, { timeout: 15000 });
    afirmar(lecturas() === antes, 'se gastó IA sin cambios');
    afirmar(!(await p.evaluate(() => document.getElementById('dlgCola').open)), 'se abrió la cola sin nada nuevo');
    afirmar((await p.$$eval('#colaLista .cola-it', (L) => L.length).catch(() => 0)) === cola, 'entró algo en la cola');
  });

  await T.paso('una modificada y una nueva: exactamente 2 a la cola; lo de la modificada se sustituye', async () => {
    await poner({ 'constitucion-patrimonial.pdf': b64('constitucion-patrimonial.pdf', ['Diligencia anadida despues (prueba).']), 'Nueva/constitucion-nueva.pdf': b64('Nueva/constitucion-nueva.pdf') });
    const antes = lecturas();
    await p.click('#btnCarpetaAct');
    await p.waitForSelector('#dlgCola[open] #colaOrigen', { timeout: 20000 });
    afirmar((await p.textContent('#colaOrigen')).includes('1 nuevo · 1 modificado · 2 sin cambios · 1 no reconocido'), 'resumen: ' + await p.textContent('#colaOrigen'));
    const nuevos = await p.$$eval('#colaLista .cola-it', (L) => L.filter((x) => ['pendiente', 'preparando'].includes(x.dataset.estado)).map((x) => x.dataset.nombre));
    afirmar(nuevos.length === 2 && nuevos.includes('constitucion-patrimonial.pdf') && nuevos.includes('constitucion-nueva.pdf'), 'a la cola: ' + nuevos.join(', '));
    await p.waitForFunction(() => document.querySelectorAll('#colaLista .cola-it[data-estado="pendiente"]').length === 2, null, { timeout: 30000 });
    await p.click('#colaEmpezar');
    await p.waitForFunction(() => window.A360.cola().filter((x) => x.estado === 'propuesta').length === 2, null, { timeout: 30000 });
    afirmar(lecturas() === antes + 2, 'lecturas: ' + (lecturas() - antes));
    await p.click('#colaRevisar');
    for (let i = 0; i < 2; i++) {
      await p.waitForSelector('#colaAplicar', { timeout: 10000 });
      const nombre = await p.textContent('#colaCuerpo .cola-tit');
      if (nombre === 'constitucion-patrimonial.pdf') afirmar((await p.textContent('#colaCuerpo')).includes('ha cambiado desde la lectura'), 'falta el aviso de archivo modificado');
      await p.click('#colaAplicar');
      await p.waitForFunction((x) => { const t = document.querySelector('#colaCuerpo .cola-tit'); return !document.querySelector('#colaAplicar') || !t || t.textContent !== x; }, nombre, { timeout: 20000 });
    }
    const st = await p.evaluate(() => ({ rie: window.A360.estado().rie.filter((r) => r.titulo === 'Participaciones intransmisibles (carpeta)').length, soc: window.A360.estado().soc.length, esc: window.A360.estado().esc.length }));
    afirmar(st.rie === 1 && st.soc === 3 && st.esc === 4, 'tras la modificada: ' + JSON.stringify(st));
  });

  await T.paso('390 px: la píldora de la carpeta y su panel sin desplazamiento horizontal', async () => {
    const { pagina: m, ctx: c2 } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await m.request.post('/api/login', { data: { email: 'carpeta-prueba@example.com', password: 'contrasena-de-prueba' } });
    await m.goto('/mapa.html'); await m.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
    const sw = await m.evaluate(() => document.documentElement.scrollWidth); afirmar(sw <= 390, 'ancho ' + sw + ' · ' + await m.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => e.tagName + '#' + e.id + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)).join(' ')));
    await capt(m, 'carpeta-pildora-390.png');
    await m.click('#btnCarpeta'); await m.waitForSelector('#dlg[open] #carpetaPanel');
    afirmar((await m.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'panel ancho');
    await capt(m, 'carpeta-panel-390.png');
    await c2.close();
  });

  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}

// Google Drive con una configuración ficticia y Google simulado: ninguna petición sale hacia Google
const S2 = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '300', GOOGLE_CLIENT_ID: 'cliente-ficticio.apps.example', GOOGLE_PICKER_API_KEY: 'clave-ficticia-del-selector' });
const nav2 = await abrirNavegador();
try {
  const { pagina: p, ctx, errores } = await nuevaPagina(nav2, S2.url);
  await ctx.addInitScript(GOOGLE_FALSO);
  const aGoogle = [], peticionesDrive = [];
  await ctx.route(/https:\/\/(accounts|apis)\.google\.com\/.*/, (r) => { aGoogle.push(r.request().url()); r.abort(); });
  await ctx.route(/https:\/\/www\.googleapis\.com\/.*/, (r) => {
    const u = r.request().url(); peticionesDrive.push([u, r.request().headers().authorization]);
    if (u.includes('?q=')) return r.fulfill({ status: 403, body: '{}' });
    if (u.includes('alt=media')) return r.fulfill({ status: 200, contentType: 'application/pdf', body: pdfTexto([pag('CONSTITUCION EN DRIVE (PRUEBA). En Madrid, a 6 de junio de 2022.')]) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'f1', name: 'ribera-drive-escritura.pdf', mimeType: 'application/pdf', md5Checksum: 'md5ficticio' }) });
  });
  await alta(p, 'carpeta-drive@example.com', 'consultora');
  await T.paso('con configuración: /api/health y la política de contenidos abren Google; Drive se usa con Google simulado', async () => {
    const r = await p.request.get('/api/health'), hc = await r.json();
    afirmar(hc.google && hc.google.clientId === 'cliente-ficticio.apps.example', 'health: ' + JSON.stringify(hc.google));
    const csp = (await p.request.get('/mapa.html')).headers()['content-security-policy'];
    afirmar(csp.includes('https://accounts.google.com') && csp.includes('connect-src') && /connect-src[^;]*https:\/\/www\.googleapis\.com/.test(csp) && /frame-src[^;]*https:\/\/docs\.google\.com/.test(csp), 'CSP: ' + csp);
    await p.goto('/mapa.html'); await p.waitForSelector('#vacio:not([hidden])', { timeout: 15000 });
    await p.click('#btnCarpeta'); await p.waitForSelector('#carpetaDrive');
    await p.click('#carpetaDrive');
    await p.waitForSelector('#dlgCola[open] #colaLista .cola-it[data-nombre="ribera-drive-escritura.pdf"]', { timeout: 20000 });
    afirmar((await p.textContent('#colaOrigen')).includes('Escrituras en Drive (prueba)'), 'origen de Drive');
    const usos = await p.evaluate(() => window.__pickerUsos);
    afirmar(usos.join('|') === 'carpeta|archivos:c1', 'selector: ' + usos.join('|'));
    afirmar(peticionesDrive.every(([, a]) => a === 'Bearer token-falso'), 'sin token en Drive');
    afirmar(!aGoogle.length, 'se intentó cargar Google de verdad: ' + aGoogle.join(', '));
    const cfg = (await (await p.request.get('/api/mapa/principal')).json()).docs['config/carpeta'];
    afirmar(cfg.tipo === 'drive' && !JSON.stringify(cfg).includes('token'), 'el token no debe guardarse: ' + JSON.stringify(cfg));
  });
  // El 403 al listar la carpeta es el que simula la prueba (Drive con el permiso mínimo)
  await T.paso('sin errores de consola (Drive)', async () => { const e = errores.filter((x) => !/status of 403/.test(x)); afirmar(!e.length, e.join('\n')); });
} finally {
  await nav2.close(); await S2.parar(); await IA.cerrar();
}
T.fin();
