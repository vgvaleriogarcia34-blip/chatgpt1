// Atalaya · prueba en el navegador: ningún valor supuesto (datos inventados). Listados sin coste, sin plazo, sin fecha ni tipo →
// quedan sin dato y se dice → los módulos no enseñan cifras rotas ni ceros por huecos → una fila nueva nace en blanco → lo que
// rellenó una versión anterior se reconoce, se quita, se deshace o se confirma. Uso: node pruebas/navegador/supuestos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor, cliente, CLAVE_ADMIN } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, pasos, afirmar, espera } from '../util/navegador.mjs';
const DEST = process.env.SUPUESTOS_CAPTURAS || null; if (DEST) fs.mkdirSync(DEST, { recursive: true });
const E = 'supuestos@example.com', S = await arrancarServidor(), nav = await abrirNavegador(), T = pasos('Sin supuestos');
const CSV = {
  ventas: 'Fecha;Cliente;Producto;Unidades;Importe\n10/01/2026;Cliente Uno;Puerta;10;1000\n12/02/2026;Cliente Dos;Ventana;5;800\n15/03/2026;Cliente Tres;Reja;2;600',
  compras: 'Proveedor;Fecha;Importe\nMaderas Uno;10/01/2026;5000\nHierros Dos;11/01/2026;3000\nPinturas Tres;12/01/2026;1000',
  plantilla: 'Nombre;Departamento;Puesto;Salario mensual\nAna Ficticia;Obra;Encargo;1500\nLuis Ficticio;Oficina;Gestión;1400',
  pipeline: 'Oportunidad;Importe estimado;Fase\nObra A;50000;Visita\nObra B;30000;Propuesta',
  tiempos: 'Persona;Tarea;Horas\nAna Ficticia;Varios;4\nLuis Ficticio;Reunión semanal;2',
  marketing: 'Canal;Inversión;Leads\nFerias;4000;20\nWeb;1000;50',
  cobros: 'Cliente;Factura;Fecha factura;Vencimiento;Pendiente\nCliente Uno;F1;01/02/2026;;700\nCliente Dos;F2;03/02/2026;;300'
};
try {
  const adm = cliente(S.url), c = cliente(S.url); await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN }); await c.alta(E, 'profesional'); await adm.api('/admin/conceder', 'POST', { email: E, plan: 'consultora', cuota: 1 }); await c.entrar(E, 'contrasena-de-prueba');
  await c.api('/data/empresas', 'PUT', { lista: [{ id: 'principal', nombre: 'Consultores Ficticios, S.L.', rol: 'holding' }, { id: 'c1', nombre: 'Taller Alcor', rol: 'cliente', datosReales: true, sector: 'industria' }] });
  const { ctx, pagina: p, errores } = await nuevaPagina(nav, S.url); const [n, v] = c.cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: new URL(S.url).hostname, path: '/' }]);
  const foto = async (k) => { if (DEST) await p.screenshot({ path: path.join(DEST, k + '.png'), fullPage: true }); };
  const st = (k) => p.evaluate((x) => JSON.parse(JSON.stringify(window.Atalaya.strat.state[x])), k), ver = async (id) => { await p.evaluate((x) => { location.hash = '#' + x; window.Atalaya.strat.goto ? window.Atalaya.strat.goto(x) : document.querySelector(`#stTabs [data-t="${x}"]`).click(); }, id); await espera(250); return (await p.textContent('#stPanel')).replace(/\s+/g, ' '); };
  await p.goto('/portal.html'); await espera(800); await p.evaluate(() => window.Atalaya.platform.ponerEmpresa('c1')); await p.goto('/estrategia.html#origen'); await p.waitForSelector('#orDrop');

  await T.paso('los listados entran con lo que traen; lo que falta queda sin dato y se dice', async () => {
    const fs1 = Object.entries(CSV).map(([k, t]) => { const f = path.join(S.datos, k + '.csv'); fs.writeFileSync(f, t); return f; });
    await p.setInputFiles('#orFile', fs1); await p.waitForFunction(() => /repartidos/.test(document.querySelector('#orMsg').textContent), null, { timeout: 30000 }); const t = await p.textContent('#stPanel'); await foto('1-origen');
    const com = await st('comercial'), pv = (await st('compras')).proveedores, pe = (await st('personas')).areas, ti = await st('tiempos'), cb = (await st('cobros')).partidas, d = JSON.stringify({ com, pv, pe, ti, cb });
    afirmar(com.clientes.length === 3 && com.clientes.every((x) => x.costeVariable === null && x.dias === null), 'clientes ' + JSON.stringify(com.clientes)); afirmar(com.productos.length === 3 && com.productos.every((x) => x.cv === null && x.capacidad === null && x.elasticidad === null && x.precio > 0), 'productos ' + JSON.stringify(com.productos));
    afirmar(pv.length === 3 && pv.every((x) => ['plazo', 'alternativas', 'criticidad', 'calidad', 'puntualidad'].every((k) => x[k] === null)), 'proveedores ' + JSON.stringify([pv, (await st('origen')).archivos])); afirmar(pe.length === 2 && pe.every((x) => x.coste === null && x.absentismo === null && x.rotacion === null), 'personas ' + JSON.stringify(pe)); afirmar(ti.personas.every((x) => x.costeHora === null), 'hora ' + JSON.stringify(ti.personas));
    afirmar(com.oportunidades.map((o) => o.etapa + o.prob).join() === 'Visitanull,Propuestanull', JSON.stringify(com.oportunidades)); afirmar(com.canales.every((x) => x.ticket === null && x.recurrencia === null && x.margen === null && x.oportunidades === null), JSON.stringify(com.canales)); afirmar(cb.length === 2 && cb.every((x) => x.vencimiento === ''), d.slice(-400)); afirmar(ti.registros.some((r) => r.categoria === '' && r.fecha === ''), JSON.stringify(ti.registros));
    afirmar(/sin coste en el listado: el margen queda sin dato/.test(t) && /salarios al mes: no se usan como coste anual/.test(t) && /2 sin vencimiento/.test(t) && !/se estima/.test(t), t.slice(0, 1500));
  });
  await T.paso('ningún módulo rompe la cifra ni la inventa', async () => {
    const mods = await p.$$eval('#stTabs [data-t]', (l) => l.map((x) => x.dataset.t)), malos = [];
    for (const m of mods) { const t = await ver(m), x = t.match(/.{0,50}(NaN|undefined|Infinity|No se pudo mostrar|\bnull\b).{0,60}/); if (x) malos.push(m + ': ' + x[0]); } afirmar(!malos.length, malos.join(' | '));
    let t = await ver('ventas'); afirmar(/Margen de contribución\s*—/.test(t) && /3 clientes sin coste: no cuentan/.test(t), t.slice(0, 900)); await foto('2-clientes'); t = await ver('margen'); afirmar(/falta el coste o el precio/.test(t), t.slice(0, 900)); await foto('3-margen'); t = await ver('compras'); afirmar(/3 proveedores sin clasificar/.test(t) && /3 proveedores sin plazo/.test(t), t.slice(0, 1500)); await foto('4-compras');
    t = await ver('cobros'); afirmar(/2 facturas sin vencimiento/.test(t) && /faltan los vencimientos/.test(t), t.slice(0, 900)); t = await ver('tiempos'); afirmar(/4 horas sin tipo/.test(t) && /falta el coste por hora/.test(t), t.slice(0, 1200)); await foto('5-tiempos'); t = await ver('marketing'); afirmar(/faltan la venta media/.test(t), t.slice(0, 900));
  });
  await T.paso('el Informe 360 de un área se revisa antes de entregarlo; el cuaderno es interno y al volver se conserva lo revisado', async () => {
    const lee = async () => { await p.waitForSelector('#calidad .cal-n', { timeout: 30000 }); return p.evaluate(() => ({ n: document.querySelector('.cal-n').textContent, t: document.querySelector('#calidad').innerText, pdf: document.querySelector('#rpPdf').textContent, marca: document.querySelectorAll('#paper .cal-marca').length, papel: document.querySelector('#paper').innerText })); };
    await ver('ventas'); await p.evaluate(() => { const S = window.Atalaya.strat; S.report360(S.mod('ventas')); }); let x = await lee(); await foto('9-informe-360'); afirmar(x.n === '9,4' && x.pdf === 'Descargar PDF' && !x.marca && /Así queda claro/.test(x.papel) && !/987654/.test(x.papel), JSON.stringify([x.n, x.pdf, x.marca, x.t])); afirmar(!/sobre 100 (Rojo|Ámbar|Verde)/.test(x.papel), 'el semáforo se repite');
    await p.click('.ci-seg [data-v="int"]'); await espera(300); afirmar(await p.isHidden('#calidad') && !(await p.$('#paper .cal-marca')), 'cuaderno'); await p.click('.ci-seg [data-v="ext"]'); await espera(300); x = await lee(); afirmar(x.n === '9,4' && /Así queda claro/.test(x.papel), 'al volver'); await p.click('#rpClose');
    await ver('dinero'); await p.evaluate(() => { const S = window.Atalaya.strat; S.report360(S.mod('dinero')); }); x = await lee(); await foto('10-informe-360-sin-datos'); afirmar(+x.n.replace(',', '.') <= 8 && x.pdf === 'Descargar borrador' && x.marca === 1 && /Falta la información principal/.test(x.t), JSON.stringify([x.n, x.t])); await p.click('#rpClose');
    await p.evaluate(() => window.Atalaya.strat.auditReport()); x = await lee(); afirmar(/revisar/i.test(x.t), 'auditoría'); await p.click('#rpClose');
  });
  await T.paso('una fila nueva nace en blanco, y borrar una casilla la deja sin dato', async () => {
    await ver('compras'); await p.click('#stPanel .st-repbar ~ * [data-act="add"], #stPanel [data-act="add"]'); let l = (await st('compras')).proveedores; const u = l[l.length - 1]; afirmar(l.length === 4 && ['plazo', 'criticidad', 'alternativas'].every((k) => u[k] === null), JSON.stringify(u));
    await p.fill('#stPanel input[data-i="0"][data-k="plazo"]', '45'); await p.press('#stPanel input[data-i="0"][data-k="plazo"]', 'Tab'); await espera(200); afirmar((await st('compras')).proveedores[0].plazo === 45, 'se escribe'); await p.fill('#stPanel input[data-i="0"][data-k="plazo"]', ''); await p.press('#stPanel input[data-i="0"][data-k="plazo"]', 'Tab'); await espera(200); afirmar((await st('compras')).proveedores[0].plazo === null, 'se borra');
  });
  await T.paso('lo que rellenó una versión anterior: se avisa, se quita, se deshace y se confirma', async () => {
    await p.evaluate(() => { const S = window.Atalaya.strat; S.state.comercial.clientes = [['Uno', 1000], ['Dos', 777], ['Tres', 333]].map(([nombre, ventas]) => ({ nombre, ventas, costeVariable: Math.round(ventas * 0.65), dias: 60 })); S.state.compras.proveedores = [{ nombre: 'P1', compras: 100, plazo: 30, alternativas: 2, criticidad: 3, calidad: 4, puntualidad: 95 }, { nombre: 'P2', compras: 90, plazo: 45, alternativas: 1, criticidad: 5, calidad: 4, puntualidad: 95 }]; });
    let t = await ver('ventas'); afirmar(/Hay valores que puso Atalaya, no un documento/.test(t) && /El coste de los clientes/.test(t) && /Los días de cobro/.test(t), t.slice(0, 700)); await foto('6-aviso'); await p.click('#stSupNo'); await p.waitForSelector('#stSupUndo'); let c1 = (await st('comercial')).clientes; afirmar(c1.every((x) => x.costeVariable === null && x.dias === null && x.ventas > 0), JSON.stringify(c1)); afirmar((await st('compras')).proveedores[0].criticidad === 3, 'solo lo de este módulo');
    await p.click('#stSupUndo'); await p.waitForSelector('#stSupNo'); c1 = (await st('comercial')).clientes; afirmar(c1[0].costeVariable === 650 && c1[0].dias === 60, 'deshecho'); await p.click('#stSupSi'); await espera(200); afirmar(!(await p.$('#stSup')) && (await st('comercial')).clientes[0].costeVariable === 650, 'confirmado');
    await ver('compras'); await p.click('#stSupNo'); await espera(200); const q = (await st('compras')).proveedores; afirmar(q[0].criticidad === null && q[0].plazo === 30 && q[1].criticidad === 5, 'la fila escrita a mano no se toca ' + JSON.stringify(q));
    for (let i = 0; i < 20; i++) { await espera(300); const d = (await c.api('/data/estrategia--c1')).body.data; if (d && d.supuestos && d.supuestos.ok['cli-coste'] && d.compras.proveedores[0].criticidad === null) break; if (i === 19) afirmar(false, 'no se guarda'); }
  });
  await T.paso('la empresa modelo conserva sus valores y no avisa; sin errores de consola', async () => {
    await p.goto('/portal.html'); await p.evaluate(() => window.Atalaya.platform.ponerEmpresa('modelo')); await p.goto('/estrategia.html#ventas'); await p.waitForSelector('#stPanel .st-head'); await espera(500); afirmar(!(await p.$('#stSup')) && !/NaN|undefined/.test(await p.textContent('#stPanel')), 'modelo'); afirmar(!errores.length, errores.join('\n'));
  });
} finally { await nav.close(); await S.parar(); }
T.fin();
