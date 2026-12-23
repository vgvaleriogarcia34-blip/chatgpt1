// Atalaya · prueba en el navegador de la carpeta de la empresa (servidor real + IA simulada, datos inventados)
// Una carpeta mixta ficticia (escritura PDF, balance, listado de ventas, plantilla, transcripción con hablantes, un archivo
// desconocido y un informe dudoso) conectada desde la tarjeta de primer acceso: cada archivo va a su destino y se ve el
// resumen; en Profesional, las escrituras salen «No incluido en su plan» (el Mapa societario está incluido desde Consultora) y
// pasan a la cola del mapa al subir a Consultora. «Actualizar» sin cambios no procesa nada ni gasta IA; con un archivo modificado, solo ese. Plan Mapa societario:
// solo el mapa. Cartera: carpeta por cliente, estado en la tabla y carpetas separadas. Píldora del mapa y Origen de datos con
// la misma carpeta. Demostración y empresa modelo: se ve, no se conecta. 390 px sin desplazamiento horizontal.
// Uso: node pruebas/navegador/carpeta-empresa.mjs [carpeta de capturas]   (o CARPETA_CAPTURAS=<carpeta>)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar, espera } from '../util/navegador.mjs';
import { pdfTexto, RELLENO } from '../util/escrituras-ficticias.mjs';

const CAPT = process.argv[2] || process.env.CARPETA_CAPTURAS || null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
const turnos = ['Laura Consultora: Buenos dias, empezamos con la situacion de la empresa.', 'Pedro Gerente: Vendemos bien pero la caja no llega a final de mes.', 'Laura Consultora: Cuantos dias tardan en cobrar a sus clientes?', 'Pedro Gerente: Unos noventa dias, y pagamos a treinta.', 'Laura Consultora: Quien decide las compras grandes?', 'Pedro Gerente: Las decido yo, nadie mas sabe hacerlo.', 'Laura Consultora: De acuerdo, lo vemos en la siguiente sesion.', 'Pedro Gerente: Perfecto, le paso las cuentas.'];
const informe = 'TIPO_PRUEBA=documento\n' + 'Este informe describe la evolucion prevista del sector en la region durante los proximos anos, con datos inventados para la prueba. '.repeat(6);
const CARPETA = {
  'Escrituras/Escritura de constitucion.pdf': { b64: pdfTexto([['ESCRITURA DE CONSTITUCION DE FICTARIA CARPETA PRUEBA, S.L.', ...RELLENO]]).toString('base64'), type: 'application/pdf' },
  'Contabilidad/Balance y cuentas 2025.csv': { b64: b64('Concepto,2024,2025\nVentas,1000000,1200000\nGastos de personal,300000,320000\nTesoreria,80000,95000\nPatrimonio neto,400000,450000\nProveedores,120000,130000\n'), type: 'text/csv' },
  'Ventas 2025.csv': { b64: b64('Cliente,Producto,Importe\nCliente Prueba A,Producto 1,120000\nCliente Prueba B,Producto 2,80000\nCliente Prueba C,Producto 1,40000\n'), type: 'text/csv' },
  'Plantilla.csv': { b64: b64('Nombre,Puesto,Area,Coste empresa\nAna Prueba,Jefa de taller,Produccion,42000\nLuis Prueba,Comercial,Ventas,38000\n'), type: 'text/csv' },
  'Reuniones/Reunion 2025-03-12.txt': { b64: b64(turnos.join('\n') + '\n'), type: 'text/plain' },
  'varios/fotos.zip': { b64: b64('PK-archivo-de-prueba'), type: 'application/zip' },
  'Informe de mercado.txt': { b64: b64(informe), type: 'text/plain' }
};
// showDirectoryPicker simulado: la carpeta vive en window.__carpeta (ruta → base64), con subcarpetas
const CARPETA_FALSA = () => {
  // La carpeta se guarda en localStorage para que siga ahí al cambiar de página (como una carpeta de verdad)
  Object.defineProperty(window, '__carpeta', { configurable: true, get() { try { return JSON.parse(localStorage.getItem('prueba.carpeta')) || { nombre: 'Vacia', archivos: {} }; } catch (e) { return { nombre: 'Vacia', archivos: {} }; } }, set(v) { localStorage.setItem('prueba.carpeta', JSON.stringify(v)); } });
  const fileDe = (ruta, x) => { const bin = atob(x.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], ruta.split('/').pop(), { type: x.type }); };
  const dir = (pref, nombre) => ({ kind: 'directory', name: nombre, async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
    async *values() { const C = window.__carpeta.archivos, vistos = new Set(); for (const r of Object.keys(C)) { if (!r.startsWith(pref)) continue; const [p0, ...mas] = r.slice(pref.length).split('/'); if (mas.length) { if (!vistos.has(p0)) { vistos.add(p0); yield dir(pref + p0 + '/', p0); } } else yield { kind: 'file', name: p0, getFile: async () => fileDe(r, C[r]) }; } } });
  window.showDirectoryPicker = async () => dir('', window.__carpeta.nombre);
};
const poner = (p, nombre, archivos) => p.evaluate(([n, a]) => { window.__carpeta = { nombre: n, archivos: a }; }, [nombre, archivos]);
const capt = async (p, n, completa) => { if (CAPT) { await p.evaluate(() => document.querySelectorAll('.at-demo, .demo-aviso, .at-prueba').forEach((x) => x.remove())).catch(() => {}); await p.screenshot({ path: path.join(CAPT, n), fullPage: !!completa }); } };
const json = async (p, ruta) => (await (await p.request.get(ruta)).json());
const registro = async (p, emp) => Object.values((await json(p, `/api/mapa/${emp}/c/archivos`)).docs || {});
const porRuta = (reg, r) => reg.find((x) => x.ruta === r) || null;
const destinos = (p) => p.$$eval('#ceResumen .ce-fila', (L) => Object.fromEntries(L.map((x) => [x.dataset.destino, x.textContent])));
const anchoOk = async (p) => { const sw = await p.evaluate(() => document.documentElement.scrollWidth); afirmar(sw <= 390, 'ancho ' + sw + ' · ' + await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)).join(' '))); };

const S = await arrancarServidor({ IA_DIARIA_PRUEBA: '300' });
const iaN = () => S.ia.peticiones.filter((x) => JSON.stringify(x.messages || '').includes('Clasifique este archivo de la carpeta')).length;
const nav = await abrirNavegador();
const T = pasos('Carpeta de la empresa');
try {
  /* ---------- Profesional: tarjeta de primer acceso ---------- */
  const { pagina: p, ctx, errores } = await nuevaPagina(nav, S.url);
  await ctx.addInitScript(CARPETA_FALSA);
  p.on('response', (r) => { if (r.status() === 409) console.log('409', r.request().method(), r.url()); });
  await alta(p, 'carpeta-empresa@example.com', 'profesional');
  await T.paso('la tarjeta de primer acceso ofrece primero «Conectar la carpeta de la empresa»', async () => {
    await p.goto('/portal.html'); await p.waitForSelector('.pa-back .pa-op', { timeout: 20000 });
    await poner(p, 'Documentos Fictaria', CARPETA);
    const ops = await p.$$eval('.pa-back .pa-op', (L) => L.map((b) => [b.dataset.ini, b.classList.contains('pa-clave'), b.disabled]));
    afirmar(ops[0][0] === 'carpeta' && ops[0][1] && !ops[0][2], 'opciones: ' + JSON.stringify(ops));
    afirmar((await p.textContent('.pa-back [data-ini="carpeta"]')).includes('Conectar la carpeta de la empresa'), 'texto de la opción');
    await capt(p, 'tarjeta-primer-acceso-1440.png');
  });
  await T.paso('al conectar, el resumen por destino: cada archivo a su sitio, lo no incluido y lo no reconocido, con la IA prevista', async () => {
    await p.click('.pa-back [data-ini="carpeta"]');
    await p.waitForSelector('#cePanel #ceResumen', { timeout: 30000 });
    const d = await destinos(p);
    // Profesional no incluye el Mapa societario: la escritura no se carga y se dice dónde está incluido
    afirmar(!d.escritura, 'escritura en Profesional: ' + d.escritura);
    afirmar(d.noIncluido && d.noIncluido.includes('Escritura de constitucion.pdf') && d.noIncluido.includes('incluido desde el plan Consultora'), 'escritura en Profesional: ' + d.noIncluido);
    afirmar(d.cuentas && d.cuentas.includes('Balance y cuentas 2025.csv') && d.cuentas.includes('Simulador y sistema estratégico'), 'cuentas: ' + d.cuentas);
    afirmar(d.listado && d.listado.includes('Ventas 2025.csv'), 'listado: ' + d.listado);
    afirmar(d.plantilla && d.plantilla.includes('Plantilla.csv'), 'plantilla: ' + d.plantilla);
    afirmar(d.noIncluido && d.noIncluido.includes('Reunion 2025-03-12.txt') && d.noIncluido.includes('No incluido en su plan'), 'transcripción en Profesional: ' + d.noIncluido);
    afirmar(d.desconocido && d.desconocido.includes('fotos.zip'), 'desconocido: ' + d.desconocido);
    afirmar(d.dudoso && d.dudoso.includes('Informe de mercado.txt'), 'dudoso: ' + d.dudoso);
    afirmar(/IA prevista en total: una consulta/.test(await p.textContent('#ceIA')), 'estimación (solo el informe dudoso): ' + await p.textContent('#ceIA'));
    afirmar(iaN() === 0, 'se ha usado IA antes de empezar');
    await capt(p, 'resumen-por-destino-1440.png');
  });
  await T.paso('«Empezar»: estrategia y simulador cargados con su procedencia, la escritura no se apunta (Profesional), una sola consulta de IA', async () => {
    await p.click('#ceEmpezar');
    await p.waitForSelector('#ceResultado', { timeout: 60000 });
    afirmar(iaN() === 1, 'consultas de IA: ' + iaN());
    const reg = await registro(p, 'principal');
    const e = porRuta(reg, 'Escrituras/Escritura de constitucion.pdf'), v = porRuta(reg, 'Ventas 2025.csv'), z = porRuta(reg, 'varios/fotos.zip'), inf = porRuta(reg, 'Informe de mercado.txt');
    afirmar(!e, 'la escritura no incluida no debe apuntarse (se carga al pasar a Consultora): ' + JSON.stringify(e));
    afirmar(v && v.estado === 'procesado' && v.mundo === 'estrategia', 'ventas: ' + JSON.stringify(v));
    afirmar(!z, 'un tipo de archivo que Atalaya no lee no se abre ni se apunta: ' + JSON.stringify(z));
    afirmar(inf && inf.estado === 'procesado' && inf.destino === 'documento', 'informe: ' + JSON.stringify(inf));
    afirmar(!porRuta(reg, 'Reuniones/Reunion 2025-03-12.txt'), 'la transcripción no incluida no debe apuntarse');
    const est = (await json(p, '/api/data/estrategia')).data, sim = (await json(p, '/api/data/simulador')).data;
    const arch = (est.origen.archivos || []).filter((a) => a.estado === 'ok').map((a) => [a.nombre, a.archivo]);
    afirmar(arch.length === 4 && arch.every(([, a]) => /^a[0-9a-f]{40}$/.test(a)), 'origen: ' + JSON.stringify(arch));
    afirmar((est.origen.docs || []).some((x) => x.nombre === 'Informe de mercado.txt' && x.archivo === inf.id), 'documento de contexto sin procedencia');
    afirmar(sim && sim.historico && sim.historico.anios.some((a) => a.anio === 2025), 'el simulador no tiene las cuentas');
    const res = await p.textContent('#ceResultado');
    afirmar(!res.includes('Espera en la cola del Mapa societario') && res.includes('No incluido en su plan'), 'resultado: ' + res);
    await capt(p, 'resultado-por-destino-1440.png');
  });
  await T.paso('Origen de datos usa la misma carpeta; «Actualizar» sin cambios no procesa nada ni gasta IA', async () => {
    await Promise.all([p.waitForNavigation(), p.click('#ceListo')]);
    await p.goto('/estrategia.html#origen'); await p.waitForSelector('#orCarpeta #ceCtlBtn', { timeout: 30000 });
    await p.waitForFunction(() => /Documentos Fictaria/.test(document.getElementById('ceCtlTxt').textContent), null, { timeout: 15000 });
    await p.click('#orCarpeta #ceCtlBtn');
    await p.waitForSelector('#ceResumen', { timeout: 30000 });
    afirmar(await p.$('#ceAlDia'), 'debería decir que está al día: ' + await p.textContent('#ceResumen'));
    afirmar(!(await p.$('#ceEmpezar')), 'no debe ofrecer empezar');
    afirmar(/0 nuevos · 0 modificados · 4 sin cambios · 1 no reconocido · 2 no incluidos en su plan/.test(await p.textContent('#ceTexto')), 'texto: ' + await p.textContent('#ceTexto'));
    afirmar(iaN() === 1, 'se ha usado IA sin cambios');
    await p.click('#ceCerrar');
  });
  await T.paso('un archivo modificado: solo ese, en esta página con «Deshacer esta carga»', async () => {
    await p.evaluate(() => { const c = window.__carpeta; c.archivos['Ventas 2025.csv'].b64 = btoa('Cliente,Producto,Importe\nCliente Prueba A,Producto 1,150000\nCliente Prueba D,Producto 3,60000\n'); window.__carpeta = c; });
    const antes = await registro(p, 'principal');
    await p.click('#orCarpeta #ceCtlBtn'); await p.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar(/0 nuevos · 1 modificado · 3 sin cambios/.test(await p.textContent('#ceTexto')), 'texto: ' + await p.textContent('#ceTexto'));
    const d = await destinos(p);
    afirmar(Object.keys(d).join(',') === 'listado,noIncluido,desconocido' && d.listado.includes('(modificado)'), 'filas: ' + JSON.stringify(d));
    await p.click('#ceEmpezar'); await p.waitForSelector('#ceResultado', { timeout: 30000 });
    afirmar(await p.$('#ceDeshacer'), 'falta «Deshacer esta carga»');
    const desp = await registro(p, 'principal');
    const cambiadas = desp.filter((x) => { const a = antes.find((y) => y.id === x.id); return !a || a.huella !== x.huella || a.fecha !== x.fecha; }).map((x) => x.ruta);
    afirmar(cambiadas.join() === 'Ventas 2025.csv', 'registro tocado: ' + cambiadas.join(', '));
    afirmar(iaN() === 1, 'se ha usado IA en un listado');
    // Lo que salió del archivo se sustituye: los clientes del listado anterior que ya no están desaparecen, sin duplicados
    await espera(1500);
    const cli = ((await json(p, '/api/data/estrategia')).data.comercial.clientes || []).map((x) => x.nombre).sort();
    afirmar(cli.join('|') === 'Cliente Prueba A|Cliente Prueba D', 'clientes tras el modificado: ' + cli.join('|'));
    // «Deshacer esta carga» (en esta página): vuelven los clientes de antes y el registro deja el archivo por cargar
    await p.click('#ceDeshacer'); await p.waitForFunction(() => !document.getElementById('ceDeshacer'), null, { timeout: 15000 });
    await espera(800);
    const cli2 = ((await json(p, '/api/data/estrategia')).data.comercial.clientes || []).map((x) => x.nombre).sort();
    afirmar(cli2.join('|') === 'Cliente Prueba A|Cliente Prueba B|Cliente Prueba C', 'clientes tras deshacer: ' + cli2.join('|'));
    afirmar(!porRuta(await registro(p, 'principal'), 'Ventas 2025.csv'), 'el registro sigue con el archivo deshecho');
    await p.click('#ceListo');
  });
  await T.paso('Profesional: el Mapa societario enseña el aviso de Consultora; al pasar a Consultora, la píldora usa la misma carpeta y pone la escritura en la cola', async () => {
    await p.goto('/mapa.html'); await p.waitForSelector('#carga .bq-card', { timeout: 20000 });
    afirmar(/Consultora/.test(await p.textContent('#carga')), 'aviso: ' + await p.textContent('#carga'));
    const sube = await p.request.patch('/api/me', { data: { plan: 'consultora' } });
    afirmar(sube.ok(), 'pasar a Consultora: ' + await sube.text());
    await p.goto('/mapa.html'); await p.waitForFunction(() => /Documentos Fictaria/.test((document.getElementById('carpetaTxt') || {}).textContent || ''), null, { timeout: 20000 });
    await p.click('#btnCarpetaAct');
    await p.waitForSelector('#dlgCola[open] #colaLista .cola-it[data-nombre="Escritura de constitucion.pdf"]', { timeout: 30000 });
    const o = await p.textContent('#colaOrigen');
    afirmar(o.includes('1 nuevo') && o.includes('para otros mundos') && !o.includes('Ventas 2025.csv (se saltan)'), 'origen: ' + o);
    afirmar((await p.$$('#colaLista .cola-it')).length === 1, 'en la cola debe estar solo la escritura');
  });
  await T.paso('sin errores de consola (Profesional)', async () => { afirmar(!errores.length, errores.join('\n')); });
  await ctx.close();

  /* ---------- Esencial (cuenta antigua): solo el simulador (sin sistema estratégico), y deshacer una carga hecha sin verse ---------- */
  const { pagina: es, ctx: ces, errores: errE } = await nuevaPagina(nav, S.url);
  await ces.addInitScript(CARPETA_FALSA);
  // Esencial ya no se ofrece: una cuenta que ya lo tenía (alta y plan asignado por la administración) sigue igual
  await alta(es, 'carpeta-esencial@example.com', 'profesional');
  { const adm = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); const u = (await adm.api('/admin/users')).body.users.find((x) => x.email === 'carpeta-esencial@example.com'); afirmar((await adm.api('/admin/users/' + u.id, 'PATCH', { plan: 'esencial' })).status === 200, 'asignar Esencial'); }
  await T.paso('Esencial: las cuentas van al simulador; listados y plantilla, «No incluido en su plan»', async () => {
    await es.goto('/portal.html'); await es.waitForSelector('.pa-back [data-ini="carpeta"]', { timeout: 20000 });
    await poner(es, 'Documentos Esencial', { 'Contabilidad/Balance y cuentas 2025.csv': CARPETA['Contabilidad/Balance y cuentas 2025.csv'], 'Ventas 2025.csv': CARPETA['Ventas 2025.csv'] });
    await es.click('.pa-back [data-ini="carpeta"]'); await es.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    const d = await destinos(es);
    afirmar(d.cuentas && d.cuentas.includes('Simulador') && !d.cuentas.includes('estratégico'), 'cuentas: ' + d.cuentas);
    afirmar(d.noIncluido && d.noIncluido.includes('Ventas 2025.csv'), 'ventas: ' + JSON.stringify(d));
    await es.click('#ceEmpezar'); await es.waitForSelector('#ceResultado', { timeout: 60000 });
    const sim = (await json(es, '/api/data/simulador')).data;
    afirmar(sim && sim.historico && sim.historico.anios.some((a) => a.anio === 2025), 'simulador: ' + JSON.stringify(sim && sim.historico));
    afirmar(!(await json(es, '/api/data/estrategia')).data, 'Esencial no debe tener datos del sistema estratégico');
    afirmar(porRuta(await registro(es, 'principal'), 'Contabilidad/Balance y cuentas 2025.csv').estado === 'procesado', 'registro de las cuentas');
  });
  await T.paso('sin errores de consola (Esencial)', async () => { afirmar(!errE.length, errE.join('\n')); });
  await ces.close();

  /* ---------- Consultora: primer cliente, cartera y auditoría ---------- */
  const { pagina: c, ctx: cx, errores: errC } = await nuevaPagina(nav, S.url);
  await cx.addInitScript(CARPETA_FALSA);
  await alta(c, 'carpeta-consultora@example.com', 'consultora');
  let id1 = null, id2 = null;
  await T.paso('Consultora: tras la ficha del primer cliente se ofrece su carpeta; todo va a su sitio, también personas y la auditoría', async () => {
    await c.goto('/portal.html'); await c.waitForSelector('.pa-back [data-ini="cliente"]', { timeout: 20000 });
    afirmar(!(await c.$('.pa-back [data-ini="carpeta"]')), 'en Consultora la carpeta va dentro del primer cliente');
    await poner(c, 'Cliente Uno Docs', CARPETA);
    await c.click('.pa-back [data-ini="cliente"]');
    await c.fill('.ef-card input[name="nombre"]', 'Cliente Carpeta Uno, S.L.');
    await c.click('.ef-card button[type="submit"]');
    await c.waitForSelector('#ceOferta #ceOfConectar', { timeout: 15000 });
    await c.click('#ceOfConectar');
    await c.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    const d = await destinos(c);
    afirmar(d.transcripcion && d.transcripcion.includes('Reunion 2025-03-12.txt'), 'transcripción: ' + JSON.stringify(d));
    afirmar(d.plantilla.includes('Personas y equipos'), 'plantilla: ' + d.plantilla);
    afirmar(!d.noIncluido, 'en Consultora todo está incluido');
    id1 = await c.evaluate(() => Atalaya.platform.empresaId());
    afirmar(id1 && id1 !== 'principal', 'empresa: ' + id1);
    await c.click('#ceEmpezar'); await c.waitForSelector('#ceResultado', { timeout: 60000 });
    const per = (await json(c, `/api/data/personas--${id1}`)).data;
    afirmar(per && per.personas.some((x) => x.nombre === 'Ana Prueba'), 'personas: ' + JSON.stringify(per && per.personas));
    const est = (await json(c, `/api/data/estrategia--${id1}`)).data;
    afirmar(est && est.origen.archivos.some((a) => a.nombre === 'Ventas 2025.csv'), 'estrategia del cliente');
    const estP = (await json(c, '/api/data/estrategia')).data;
    afirmar(!estP || !(estP.origen && (estP.origen.archivos || []).length), 'se ha cargado en la empresa principal');
    const t = porRuta(await registro(c, id1), 'Reuniones/Reunion 2025-03-12.txt');
    afirmar(t && t.estado === 'pendiente' && t.destino === 'transcripcion', 'transcripción: ' + JSON.stringify(t));
    await Promise.all([c.waitForNavigation(), c.click('#ceListo')]);
  });
  await T.paso('auditoría · Documentación: la transcripción pendiente entra en la Escucha sin confirmar «¿Quién es quién?»', async () => {
    await c.goto('/intervencion.html#documentacion'); await c.waitForSelector('#dcCarpeta #ceCtlBtn', { timeout: 30000 });
    await c.waitForFunction(() => /1 archivo espera aquí/.test(document.getElementById('ceCtlTxt').textContent), null, { timeout: 15000 });
    await c.click('#dcCarpeta #ceCtlBtn'); await c.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    afirmar(Object.keys(await destinos(c)).join() === 'transcripcion,desconocido', 'filas: ' + JSON.stringify(await destinos(c)));
    await c.click('#ceEmpezar'); await c.waitForSelector('#ceResultado', { timeout: 30000 });
    await espera(1200);
    const iv = (await json(c, `/api/data/intervencion--${id1}`)).data;
    const tr = (iv.transcripciones || []).find((x) => x.archivo);
    afirmar(tr && !tr.rolesConfirmados && tr.hablantes.length >= 2, 'transcripción: ' + JSON.stringify(tr && { r: tr.rolesConfirmados, h: tr.hablantes }));
    afirmar(porRuta(await registro(c, id1), 'Reuniones/Reunion 2025-03-12.txt').estado === 'procesado', 'registro de la transcripción');
    await c.click('#ceListo');
  });
  await T.paso('cartera: estado de la carpeta en la tabla; un segundo cliente con otra carpeta, por separado', async () => {
    id2 = await c.evaluate(async () => (await Atalaya.platform.empresas.crear({ nombre: 'Cliente Carpeta Dos, S.L.', rol: 'cliente', sinAvisoTramo: true })).id);
    await c.goto('/grupo.html'); await c.waitForSelector(`[data-carpeta-estado="${id1}"]`, { timeout: 30000 });
    afirmar((await c.textContent(`[data-carpeta-estado="${id1}"]`)).includes('Cliente Uno Docs'), 'estado cliente 1: ' + await c.textContent(`[data-carpeta-estado="${id1}"]`));
    afirmar((await c.textContent(`[data-carpeta-estado="${id2}"]`)).includes('Sin conectar'), 'estado cliente 2');
    await c.click(`[data-config="${id2}"]`); await c.waitForSelector('#cePanel #ceSin');
    await capt(c, 'cartera-configuracion-1440.png');
    await poner(c, 'Cliente Dos Docs', { 'Ventas clientes dos.csv': { b64: Buffer.from('Cliente,Producto,Importe\nCliente Prueba Z,Producto 9,5000\n').toString('base64'), type: 'text/csv' } });
    await c.click('#ceLocal'); await c.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    await c.click('#ceEmpezar'); await c.waitForSelector('#ceResultado', { timeout: 60000 });
    await capt(c, 'cartera-resultado-1440.png');
    // «Deshacer esta carga» de una carga hecha sin verse (marco oculto): se deshace en el servidor y en este navegador
    await c.click('#ceDeshacer'); await c.waitForFunction(() => !document.getElementById('ceDeshacer'), null, { timeout: 15000 });
    const dz = (await json(c, `/api/data/estrategia--${id2}`)).data;
    afirmar(!dz || !((dz.origen || {}).archivos || []).length, 'tras deshacer quedan archivos: ' + JSON.stringify(dz && dz.origen && dz.origen.archivos));
    afirmar(!(await registro(c, id2)).length, 'tras deshacer queda el registro');
    afirmar(await c.evaluate((id) => { const k = Atalaya.platform.k('atalaya.estrategia.v1', id), v = JSON.parse(localStorage.getItem(k) || 'null'); return !v || !((v.origen || {}).archivos || []).length; }, id2), 'la copia del navegador sigue con lo deshecho');
    // Y otra vez, para seguir
    await c.click('#ceActualizar'); await c.waitForSelector('#ceResumen #ceEmpezar', { timeout: 30000 });
    await c.click('#ceEmpezar'); await c.waitForSelector('#ceResultado', { timeout: 60000 });
    await c.click('#ceListo');
    await c.waitForFunction((id) => /Cliente Dos Docs/.test((document.querySelector(`[data-carpeta-estado="${id}"]`) || {}).textContent || ''), id2, { timeout: 15000 });
    afirmar((await c.textContent(`[data-carpeta-estado="${id1}"]`)).includes('Cliente Uno Docs'), 'el cliente 1 ha cambiado de carpeta');
    const r1 = await registro(c, id1), r2 = await registro(c, id2);
    afirmar(r2.length === 1 && r2[0].ruta === 'Ventas clientes dos.csv' && !r1.some((x) => x.ruta === 'Ventas clientes dos.csv'), 'registros mezclados');
    const e2 = (await json(c, `/api/data/estrategia--${id2}`)).data, e1 = (await json(c, `/api/data/estrategia--${id1}`)).data;
    afirmar(e2.origen.archivos.some((a) => a.nombre === 'Ventas clientes dos.csv') && !e1.origen.archivos.some((a) => a.nombre === 'Ventas clientes dos.csv'), 'datos mezclados entre clientes');
    afirmar(await c.evaluate(() => Atalaya.platform.empresaId()) === id1, 'la cartera ha cambiado la empresa activa');
    await capt(c, 'cartera-tabla-1440.png', true);
  });
  await T.paso('una lectura fallida de la lista de empresas (red cortada, respuesta a medias o se sale de la página) no cambia la empresa activa', async () => {
    // Antes, el fallo se tomaba por una lista vacía: «la empresa activa no es de esta cuenta» y vuelta a la principal.
    // En su propio contexto: la petición cortada deja un error de red en la consola que no es de esta página
    const { pagina: f, ctx: cf } = await nuevaPagina(nav, S.url);
    await entrar(f, 'carpeta-consultora@example.com', 'contrasena-de-prueba');
    await f.goto('/portal.html'); await f.waitForSelector('#account', { timeout: 20000 });
    await f.evaluate((id) => Atalaya.platform.ponerEmpresa(id), id1);
    // Cortada antes de responder, y cortada a mitad del cuerpo (la cabecera dice 200 pero el JSON no llega entero)
    for (const corte of [(r) => r.abort('failed'), (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{"lista":[{"id":' })]) {
      const ruta = (r) => (r.request().method() === 'GET' ? corte(r) : r.continue());
      await f.route('**/api/data/empresas', ruta);
      await f.goto('about:blank'); await f.goto('/intervencion.html#documentacion'); await f.waitForSelector('#account', { timeout: 20000 });
      await f.waitForFunction(() => Atalaya.platform.empresas.lista().length > 0, null, { timeout: 20000 });
      const est = await f.evaluate(() => [Atalaya.platform.empresaId(), localStorage.getItem('atalaya.empresa.activa'), sessionStorage.getItem('atalaya.empresa.tab')]);
      afirmar(est[0] === id1 && est[1] === JSON.stringify(id1) && est[2] === JSON.stringify(id1), 'empresa activa: ' + JSON.stringify(est));
      let msg = ''; try { await f.evaluate(() => Atalaya.platform.empresas.guardar()); } catch (e) { msg = e.message; }
      afirmar(/No se ha podido leer la lista de empresas/.test(msg), 'la lista provisional no debe guardarse encima de la de verdad: ' + msg);
      await f.unroute('**/api/data/empresas', ruta);
    }
    await cf.close();
  });
  await T.paso('390 px: tarjeta, cartera y panel sin desplazamiento horizontal', async () => {
    const { pagina: m, ctx: cm } = await nuevaPagina(nav, S.url, MOVIL);
    await cm.addInitScript(CARPETA_FALSA);
    await entrar(m, 'carpeta-consultora@example.com', 'contrasena-de-prueba');
    await m.goto('/grupo.html'); await m.waitForSelector(`[data-config="${id1}"]`, { timeout: 30000 });
    await anchoOk(m);
    await m.evaluate((id) => document.querySelector(`[data-config="${id}"]`).click(), id1); await m.waitForSelector('#cePanel #ceNombre');
    await anchoOk(m); await capt(m, 'cartera-configuracion-390.png');
    await m.click('#ceActualizar'); await m.waitForSelector('#ceResumen', { timeout: 30000 });
    await anchoOk(m); await capt(m, 'resumen-por-destino-390.png');
    await m.click('#ceCerrar');
    await cm.close();
    // La tarjeta de una empresa (Profesional), con la carpeta delante
    const { pagina: m2, ctx: cm2 } = await nuevaPagina(nav, S.url, MOVIL);
    await alta(m2, 'carpeta-empresa-390@example.com', 'profesional'); // la de arriba ya pasó a Consultora
    await m2.goto('/portal.html'); await m2.waitForSelector('#account', { timeout: 20000 });
    await m2.evaluate(() => Atalaya.platform.primerAcceso.tarjeta()); await m2.waitForSelector('.pa-back [data-ini="carpeta"]');
    await anchoOk(m2); await capt(m2, 'tarjeta-primer-acceso-390.png');
    await cm2.close();
  });
  await T.paso('sin errores de consola (Consultora)', async () => { afirmar(!errC.length, errC.join('\n')); });
  await cx.close();

  /* ---------- Plan Mapa societario: solo el mapa ---------- */
  const { pagina: m, ctx: cmapa, errores: errM } = await nuevaPagina(nav, S.url);
  await cmapa.addInitScript(CARPETA_FALSA);
  await alta(m, 'carpeta-mapa@example.com', 'mapa');
  await T.paso('plan Mapa societario: la carpeta solo alimenta el mapa; lo demás sale como «No incluido en su plan»', async () => {
    const ia0 = iaN();
    await m.goto('/mapa.html'); await m.waitForSelector('#vacio:not([hidden])', { timeout: 20000 });
    await poner(m, 'Documentos Grupo Mapa', CARPETA);
    await m.click('#btnCarpeta'); await m.click('#carpetaLocal');
    await m.waitForSelector('#dlgCola[open] #colaOrigen', { timeout: 30000 });
    const o = await m.textContent('#colaOrigen');
    afirmar(o.includes('No incluido en su plan') && o.includes('Ventas 2025.csv') && o.includes('Plantilla.csv') && o.includes('Reunion 2025-03-12.txt'), 'origen: ' + o);
    const cola = await m.$$eval('#colaLista .cola-it', (L) => L.map((x) => x.dataset.nombre).sort());
    afirmar(cola.join('|') === 'Balance y cuentas 2025.csv|Escritura de constitucion.pdf', 'cola: ' + cola.join('|'));
    afirmar(iaN() === ia0, 'el plan Mapa no clasifica con IA fuera del mapa');
    const est = await (await m.request.get('/api/data/estrategia')).json();
    afirmar(!est.data, 'el plan Mapa no debe tener datos del sistema estratégico');
    await capt(m, 'plan-mapa-1440.png');
  });
  await T.paso('sin errores de consola (plan Mapa societario)', async () => { afirmar(!errM.length, errM.join('\n')); });
  await cmapa.close();

  /* ---------- Demostración y empresa modelo: se ve, no se conecta ---------- */
  const { pagina: d, ctx: cd, errores: errD } = await nuevaPagina(nav, S.url);
  await entrar(d, CORREO_DEMO, CLAVE_DEMO);
  await T.paso('demostración y empresa modelo: la carpeta se ve desactivada, con su motivo', async () => {
    afirmar((await d.request.post('/api/me/demo/vista', { data: { plan: 'consultora' } })).ok(), 'vista Consultora');
    await d.goto('/grupo.html'); await d.waitForSelector('[data-config]', { timeout: 30000 });
    await d.click('[data-config]'); await d.waitForSelector('#cePanel #ceBloqueo');
    afirmar((await d.textContent('#ceBloqueo')).includes('demostración'), 'motivo: ' + await d.textContent('#ceBloqueo'));
    afirmar(await d.$eval('#ceLocal', (b) => b.disabled), 'el botón de conectar debe estar desactivado');
    await d.click('#ceCerrar');
    await d.goto('/portal.html'); await d.waitForSelector('#account', { timeout: 20000 });
    const r = await d.evaluate(() => { Atalaya.platform.user = Object.assign({}, Atalaya.platform.user, { plan: 'profesional' }); Atalaya.platform.primerAcceso.tarjeta(); const b = document.querySelector('.pa-back [data-ini="carpeta"]'); return { dis: b && b.disabled, txt: b && b.textContent, modelo: Atalaya.carpetaEmpresa.bloqueo('modelo') }; });
    afirmar(r.dis && /demostración/.test(r.txt), 'tarjeta en la demostración: ' + JSON.stringify(r));
    afirmar(/empresa modelo/.test(r.modelo || ''), 'empresa modelo: ' + r.modelo);
    afirmar((await d.request.post('/api/me/demo/vista', { data: { plan: 'grupos' } })).ok(), 'vuelta a la vista Grupos');
  });
  await T.paso('sin errores de consola (demostración)', async () => { afirmar(!errD.length, errD.join('\n')); });
  await cd.close();
} finally {
  await nav.close(); await S.parar();
}
T.fin();
