// Atalaya · prueba en el navegador del Mapa societario de la empresa modelo (Grupo Valdenorte, todo ficticio)
// Comprueba que el ejemplo enseña un grupo de verdad y no un peine: la cabecera y al menos diez sociedades, una nieta, una
// participación cruzada entre filiales, una empresa conjunta al 50 %, socios de fuera, un socio que sale, minoritarias (una
// cerca del 5 %), una sociedad sin escrituras y otra en causa de disolución; riesgos en las seis áreas con artículos que
// están en la base normativa (js/mapa/conocimiento.js); cuentas que cuadran y, las de Valdenorte, iguales a las de la
// empresa modelo (js/modelo/datos.js); el aviso de datos ficticios; el indicador de la familia referido a la cabecera; cada
// pestaña sin errores; el dibujo entero a la vista, legible y con cada nodo seleccionable a 1440 px y a 390 px; y que un
// ejemplo antiguo guardado en el navegador se renueva.
// Uso: node pruebas/navegador/mapa-modelo.mjs   (MODELO_CAPTURAS=<carpeta> deja las capturas valdenorte-*.png)
import fs from 'node:fs';
import path from 'node:path';
import { arrancarServidor } from '../util/servidor.mjs';
import { abrirNavegador, nuevaPagina, alta, entrar, pasos, afirmar } from '../util/navegador.mjs';

const CAPT = process.env.MODELO_CAPTURAS || '';
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const capt = async (p, nombre, opts) => { if (CAPT) await p.screenshot(Object.assign({ path: path.join(CAPT, nombre) }, opts || {})); };
const captEl = async (loc, nombre) => { if (CAPT) await loc.screenshot({ path: path.join(CAPT, nombre) }); };
const PESTANAS = ['mapa', 'riesgos', 'supuestos', 'docs', 'cta', 'inm', 'movs', 'trib', 'legal', 'inf', 'actas'];
const AREAS = ['Fiscal', 'Grupo y consolidación', 'Solvencia', 'Mercado y activos', 'Gobierno', 'Documentación'];
const LETRA_MIN = 11; // px reales del nombre de cada sociedad en pantalla

const S = await arrancarServidor();
const nav = await abrirNavegador();
const T = pasos('Mapa societario de la empresa modelo');
const modelo = async (p) => {
  await p.evaluate(() => { sessionStorage.setItem('atalaya.empresa.tab', JSON.stringify('modelo')); localStorage.setItem('atalaya.empresa.activa', JSON.stringify('modelo')); });
  await p.goto('/mapa.html'); await p.waitForSelector('#red .nodo', { state: 'attached', timeout: 15000 });
  await p.waitForFunction(() => window.A360 && window.A360.listo && window.A360.estado().soc.length > 0);
};
// Letra real en pantalla del nombre de las sociedades (12,5 px del dibujo por la escala del SVG)
const letra = (p) => p.evaluate(() => { const svg = document.querySelector('#red'), vb = svg.viewBox.baseVal; return svg.getBoundingClientRect().width / vb.width * parseFloat(getComputedStyle(svg.querySelector('.nodo .t1')).fontSize); });
// Cada nodo se puede tocar (se lleva a la vista si hace falta) y abre su ficha, sin confundirse con otro
async function tocarTodos(p) {
  const L = await p.evaluate(() => window.A360.estado().soc.map((c) => [c.corto, c.nombre]));
  const mal = [];
  for (const [corto, nombre] of L) {
    const n = p.locator(`#red .nodo[aria-label="${corto}"]`);
    if ((await n.count()) !== 1) { mal.push(`${corto}: ${await n.count()} nodos`); continue; }
    await n.click();
    const h2 = await p.textContent('#panel h2');
    const sel = await p.evaluate(() => [...document.querySelectorAll('#red .nodo.sel')].map((x) => x.getAttribute('aria-label')));
    if (h2 !== nombre || sel.length !== 1 || sel[0] !== corto) mal.push(`${corto}: ficha «${h2}», seleccionados ${sel.join(', ')}`);
  }
  return { n: L.length, mal };
}
try {
  const { pagina: p, errores } = await nuevaPagina(nav, S.url);
  await alta(p, 'mapa-modelo@example.com');
  await p.goto('/portal.html');
  await modelo(p);

  await T.paso('la cabecera es Valdenorte y tiene debajo al menos diez sociedades', async () => {
    const r = await p.evaluate(() => { const ST = window.A360.estado(); return { n: ST.soc.length, cab: ST.cfg.cabecera, hijas: ST.soc.filter((c) => (c.socios || []).some((s) => s.ref === 'valdenorte')).length, tit: document.querySelector('#titMapa').textContent, chip: document.querySelector('#cabChip').textContent }; });
    afirmar(r.cab === 'valdenorte' && r.chip.includes('Valdenorte'), 'la cabecera no es Valdenorte: ' + r.chip);
    afirmar(r.n >= 11, `hay ${r.n} sociedades: se esperan la cabecera y al menos diez`);
    afirmar(r.hijas >= 9, `Valdenorte es socia de ${r.hijas} sociedades`);
    afirmar(r.tit.includes('Grupo Valdenorte'), 'el título no es el del grupo: ' + r.tit);
  });

  await T.paso('el indicador de la familia dice que es la cabecera, no todo el grupo', async () => {
    const t = await p.textContent('#kpiFamilia');
    afirmar(/100\s*%/.test(t) && t.includes('de la cabecera (Valdenorte) es de la familia'), 'el indicador no dice que es la cabecera: ' + t);
    afirmar(t.includes('en otras sociedades hay socios de fuera'), 'el indicador no avisa de los socios de fuera: ' + t);
  });

  await T.paso('no es un peine: nieta, cruce entre filiales, empresa conjunta, socios de fuera, socio que sale, minoritarias, sin escrituras', async () => {
    const r = await p.evaluate(() => {
      const ST = window.A360.estado(), cab = ST.cfg.cabecera, id = Object.fromEntries(ST.soc.map((c) => [c.id, c]));
      const deCab = new Set(ST.soc.filter((c) => (c.socios || []).some((s) => s.ref === cab)).map((c) => c.id));
      const pct = (c, ref) => (c.socios || []).filter((s) => s.ref === ref).reduce((a, s) => a + (+s.pct || 0), 0);
      const admins = {}; ST.soc.forEach((c) => String(c.admin || '').split(/ e |, /).map((x) => x.trim()).filter(Boolean).forEach((a) => { admins[a] = (admins[a] || 0) + 1; }));
      return {
        nieta: ST.soc.some((c) => !deCab.has(c.id) && c.id !== cab && (c.socios || []).some((s) => deCab.has(s.ref))),
        cruce: ST.soc.some((c) => c.id !== cab && (c.socios || []).some((s) => s.ref && s.ref !== cab && deCab.has(s.ref) && deCab.has(c.id))),
        conjunta: ST.soc.some((c) => pct(c, cab) === 50 && (c.socios || []).some((s) => s.ref !== cab && +s.pct === 50)),
        externos: ST.per.filter((x) => x.familia === false).length,
        terceros: ST.soc.filter((c) => (c.socios || []).some((s) => s.tipo === 'tercero')).length,
        familiaDirecta: ST.soc.filter((c) => c.id !== cab && (c.socios || []).some((s) => s.tipo === 'familia')).length,
        sale: ST.soc.some((c) => (c.socios || []).some((s) => s.tipo === 'sale')),
        minoritaria: ST.soc.some((c) => { const x = pct(c, cab); return x > 5 && x < 50; }),
        cinco: ST.soc.some((c) => { const x = pct(c, cab); return x >= 4 && x < 5; }),
        sinPapeles: ST.soc.some((c) => !c.documentada),
        diluida: ST.soc.some((c) => (c.socios_hist || []).length > 1 && (c.socios_hist[0].socios || []).some((s) => s.nombre === (id[cab] || {}).nombre && s.pct > pct(c, cab))),
        comunes: Object.values(admins).filter((n) => n >= 3).length,
        sumas: ST.soc.filter((c) => c.documentada).map((c) => [c.corto, Math.round((c.socios || []).reduce((a, s) => a + (+s.pct || 0), 0) * 100) / 100]).filter(([, t]) => t !== 100)
      };
    });
    afirmar(r.nieta, 'falta una nieta'); afirmar(r.cruce, 'falta una participación cruzada entre filiales'); afirmar(r.conjunta, 'falta una empresa conjunta al 50 %');
    afirmar(r.externos >= 3 && r.terceros >= 3, `pocos socios de fuera: ${r.externos} con nodo, ${r.terceros} sociedades con terceros`);
    afirmar(r.familiaDirecta >= 2, 'la familia no tiene participaciones directas fuera de la cabecera'); afirmar(r.sale, 'falta el socio que sale');
    afirmar(r.minoritaria && r.cinco, 'faltan las minoritarias (una por debajo del 50 % y otra cerca del 5 %)'); afirmar(r.sinPapeles, 'falta la sociedad sin escrituras');
    afirmar(r.diluida, 'falta la ampliación que diluye a la cabecera'); afirmar(r.comunes >= 2, 'faltan administradores comunes a varias sociedades');
    afirmar(!r.sumas.length, 'los socios no suman el 100 %: ' + JSON.stringify(r.sumas));
  });

  await T.paso('riesgos en las seis áreas, con los tres textos y solo artículos de la base normativa', async () => {
    const r = await p.evaluate((AREAS) => {
      const ST = window.A360.estado(), C = window.A360_CONOCIMIENTO;
      const sig = { lsc: 'LSC', ccom: 'CCom', rrm: 'RRM', lis: 'LIS', lgt: 'LGT' }, hay = {};
      const rangos = (t) => (String(t).match(/\d+(?:\s*[–-]\s*\d+)?/g) || []).map((x) => { const [a, b] = x.split(/[–-]/).map((n) => +n); return [a, b || a]; });
      C.NORMAS.forEach((n) => n.articulos.forEach((a) => (hay[sig[n.id]] = hay[sig[n.id]] || []).push(...rangos(a.art))));
      C.ESCRITURAS.articulos.forEach(([l, a]) => (hay[sig[l]] = hay[sig[l]] || []).push(...rangos(a)));
      const mal = [];
      const revisa = (txt, quien) => { if (!txt) return; for (const parte of String(txt).split(';')) { const m = parte.match(/\b(LSC|CCom|RRM|LIS|LGT)\b/); if (!m) { mal.push(quien + ': ' + parte); continue; } for (const [a, b] of rangos(parte)) if (!(hay[m[1]] || []).some(([x, y]) => a >= x && b <= y)) mal.push(`${quien}: ${parte.trim()}`); } };
      ST.rie.forEach((x) => revisa(x.norma, x.id)); (ST.trib || []).forEach((x) => revisa(x.norma, x.id));
      const ab = ST.rie.filter((x) => x.estado !== 'resuelto');
      return { falta: AREAS.filter((a) => !ab.some((x) => x.area === a)), mal, clases: [...new Set(ST.rie.map((x) => x.clase || ''))], revisarConPeso: ST.rie.filter((x) => x.clase === 'revisar' && x.peso != null).map((x) => x.id), notas: (ST.not || []).length, conPagina: ST.rie.filter((x) => x.ev && x.ev.esc).length, n: ab.length };
    }, AREAS);
    afirmar(!r.falta.length, 'faltan riesgos abiertos en: ' + r.falta.join(', '));
    afirmar(!r.mal.length, 'artículos que no están en la base normativa: ' + r.mal.join(' | '));
    afirmar(r.clases.includes('incumplimiento') && r.clases.includes('revisar'), 'faltan las clases del criterio de los tres textos');
    afirmar(!r.revisarConPeso.length, 'un riesgo a revisar no puede tener peso: ' + r.revisarConPeso.join(', '));
    afirmar(r.notas >= 2 && r.conPagina >= 6 && r.n >= 12, `pocos datos: ${r.notas} notas, ${r.conPagina} riesgos con página guardada, ${r.n} riesgos abiertos`);
  });

  await T.paso('las cuentas cuadran y las de Valdenorte son las de la empresa modelo', async () => {
    const r = await p.evaluate(() => {
      const ST = window.A360.estado(), H = window.Atalaya.modelo.historico(), E = window.Atalaya.modelo.EMPRESA, mal = [];
      const z = (x) => x || 0;
      for (const c of ST.cue) {
        const pn = z(c.capital) + z(c.reserva_legal) + z(c.otras_reservas) + z(c.resultados_anteriores) + z(c.resultado);
        const act = z(c.activo_no_corriente) + z(c.existencias) + z(c.deudores) + z(c.creditos_grupo) + z(c.tesoreria);
        const pas = z(c.patrimonio_neto) + z(c.deudas_lp) + z(c.deudas_cp) + z(c.deudas_grupo) + z(c.acreedores);
        const rex = z(c.cifra_negocios) + z(c.aprovisionamientos) + z(c.gastos_personal) + z(c.otros_gastos) + z(c.amortizacion);
        const bai = rex + z(c.ingresos_financieros) + z(c.gastos_financieros);
        if ([pn - c.patrimonio_neto, act - c.activo_total, pas - c.activo_total, rex - c.resultado_explotacion, bai - c.resultado_antes_impuestos, bai + z(c.impuesto) - c.resultado_neto].some((d) => Math.abs(d) > 1) || c.deudas_cp < 0) mal.push(c.id);
      }
      const cuentas = new Set(ST.cue.map((c) => c.soc)), docs = ST.soc.filter((c) => c.documentada);
      const V = ST.cue.filter((c) => c.soc === 'valdenorte'), dif = [];
      for (const h of H.filter((x) => x.anio >= 2023)) {
        const c = V.find((x) => x.ejercicio === h.anio); if (!c) { dif.push('falta ' + h.anio); continue; }
        [['cifra_negocios', h.ventas], ['resultado_neto', h.beneficio], ['patrimonio_neto', h.fondosPropios], ['activo_total', h.inmovilizado + h.existencias + h.clientes + h.tesoreria], ['empleados', h.plantilla], ['deudas_cp', h.deudaCP], ['deudas_lp', h.deudaLP], ['tesoreria', h.tesoreria]]
          .forEach(([k, v]) => { if (Math.abs(c[k] - v) > 1) dif.push(`${h.anio} ${k}: ${c[k]} ≠ ${v}`); });
      }
      const cab = ST.soc.find((c) => c.id === 'valdenorte'), socios = cab.socios.map((s) => s.nombre + ' ' + s.pct).sort().join(', '), esperados = E.socios.map((s) => s.nombre + ' ' + s.pct).sort().join(', ');
      const consti = ST.esc.find((e) => e.soc === 'valdenorte' && /Constituci/.test(e.acto || e.nombre));
      return { mal, dif, con: docs.filter((c) => cuentas.has(c.id)).length, docs: docs.length, socios, esperados, ano: consti ? +consti.fecha.slice(0, 4) : null, anoModelo: E.constitucion };
    });
    afirmar(!r.mal.length, 'cuentas que no cuadran: ' + r.mal.join(', '));
    afirmar(!r.dif.length, 'Valdenorte no coincide con la empresa modelo: ' + r.dif.join(' | '));
    afirmar(r.con >= r.docs - 2, `solo ${r.con} de ${r.docs} sociedades tienen cuentas`);
    afirmar(r.socios === r.esperados, `socios de Valdenorte: ${r.socios} (modelo: ${r.esperados})`);
    afirmar(r.ano === r.anoModelo, `la constitución es de ${r.ano} y la empresa modelo dice ${r.anoModelo}`);
  });

  await T.paso('el aviso de datos ficticios se ve siempre (arriba y, al bajar, el recordatorio fijo)', async () => {
    afirmar(await p.isVisible('#avisoEjemplo'), 'no se ve el aviso');
    afirmar((await p.textContent('#avisoEjemplo')).includes('Todos los datos que se muestran son ficticios: es un caso creado para la demostración de la aplicación.'), 'el aviso no tiene el texto de datos ficticios');
    await p.click('#tabs [data-v=riesgos]');
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.waitForFunction(() => { const x = document.querySelector('#pillFicticio'); return x && !x.classList.contains('oculta') && getComputedStyle(x).opacity === '1'; }, null, { timeout: 5000 });
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click('#tabs [data-v=mapa]');
  });

  await T.paso('1440 px: el dibujo entero a la vista, sin nodos encima de otros y con letra legible', async () => {
    const r = await p.evaluate(() => {
      const cajas = [...document.querySelectorAll('#red .nodo rect.caja, #red .persona circle')].map((e) => { const b = e.getBoundingClientRect(); return { n: e.closest('g').textContent.trim().slice(0, 24), x: b.left, y: b.top, w: b.width, h: b.height }; });
      const svg = document.querySelector('#red').getBoundingClientRect(), choques = [], fuera = [];
      for (let i = 0; i < cajas.length; i++) {
        const a = cajas[i]; if (a.x < svg.left - 1 || a.y < svg.top - 1 || a.x + a.w > svg.right + 1 || a.y + a.h > svg.bottom + 1) fuera.push(a.n);
        for (let j = i + 1; j < cajas.length; j++) { const b = cajas[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) choques.push(a.n + ' / ' + b.n); }
      }
      const l = document.querySelector('.lienzo');
      return { n: cajas.length, choques, fuera, desliza: l.scrollWidth > l.clientWidth + 2, ancho: document.querySelector('.mapa-grid').classList.contains('ancho') };
    });
    afirmar(r.n >= 18, `solo ${r.n} nodos en el dibujo`);
    afirmar(!r.choques.length, 'nodos encima de otros: ' + r.choques.join(', '));
    afirmar(!r.fuera.length, 'nodos fuera del dibujo: ' + r.fuera.join(', '));
    afirmar(r.ancho && !r.desliza, 'a 1440 px el grupo grande no se ve entero a todo el ancho');
    const l = await letra(p); afirmar(l >= LETRA_MIN, `el nombre de las sociedades se lee a ${l.toFixed(1)} px`);
    await captEl(p.locator('.lienzo'), 'valdenorte-mapa.png');
  });

  await T.paso('1440 px: cada sociedad se selecciona y abre su ficha; la ficha enseña la historia de socios', async () => {
    const r = await tocarTodos(p);
    afirmar(r.n >= 11 && !r.mal.length, 'selección confusa: ' + r.mal.join(' | '));
    await p.locator('#red .nodo', { hasText: 'Naves Modulares' }).click();
    await p.waitForSelector('#panel #histSoc');
    await p.click('#panel #histSoc summary');
    const t = await p.textContent('#panel #histSoc');
    afirmar(t.includes('Ampliación de capital') && t.includes('56 %') && t.includes('80 %'), 'la historia no enseña la dilución: ' + t.slice(0, 200));
    await captEl(p.locator('#panel'), 'valdenorte-mapa-detalle.png');
    await p.click('#panel .volver-mapa');
    // Con la ficha al lado (preferencia de cada persona) el dibujo se desliza dentro del lienzo, sin perder letra
    await p.click('#btnAncho');
    afirmar(!(await p.evaluate(() => document.querySelector('.mapa-grid').classList.contains('ancho'))), 'el botón no pone la ficha al lado');
    const l = await letra(p); afirmar(l >= LETRA_MIN, `con la ficha al lado la letra baja a ${l.toFixed(1)} px`);
    // El aviso se decide al dibujar el siguiente fotograma: se espera a verlo
    await p.waitForSelector('#mapaDesliza', { state: 'visible', timeout: 5000 }).catch(() => afirmar(false, 'con la ficha al lado no se avisa de que el mapa se desliza'));
    await p.click('#btnAncho');
  });

  await T.paso('cada pestaña se pinta con datos y sin errores', async () => {
    for (const v of PESTANAS) {
      await p.click(`#tabs [data-v=${v}]`);
      await p.waitForSelector(`#v-${v}:not([hidden])`);
      const n = await p.evaluate((x) => document.querySelector('#v-' + x).innerText.length, v);
      afirmar(n > 200, `la pestaña ${v} está casi vacía (${n} caracteres)`);
      if (v === 'riesgos') { afirmar((await p.locator('#listaRiesgos .riesgo').count()) >= 12, 'pocos riesgos en la lista'); afirmar((await p.textContent('#listaRiesgos')).includes('Grupo y consolidación'), 'la lista no enseña el área'); await capt(p, 'valdenorte-riesgos.png'); }
      if (v === 'cta') { afirmar((await p.textContent('#ctaCuerpo')).includes('Valdenorte'), 'el conjunto de cuentas no enseña Valdenorte'); await capt(p, 'valdenorte-cuentas.png'); }
      if (v === 'trib') { afirmar((await p.locator('#tribLista .trib').count()) >= 4, 'pocos puntos de inspección'); await capt(p, 'valdenorte-inspeccion.png'); }
      if (v === 'inf') { afirmar((await p.textContent('#infResumen')).includes('Cómo funciona el Grupo Valdenorte'), 'falta el resumen del grupo'); await capt(p, 'valdenorte-informes.png'); }
      if (v === 'movs') afirmar((await p.locator('#listaMovs .mov').count()) >= 6, 'pocos movimientos');
      if (v === 'inm') afirmar((await p.locator('#inmTabla tr').count()) >= 5, 'pocos inmuebles');
      if (v === 'legal') afirmar((await p.locator('#listaEstr details').count()) >= 3, 'pocas estrategias');
      if (v === 'actas') afirmar(/Inscrita|Para firmar/.test(await p.textContent('#v-actas')), 'no se ven las actas del ejemplo');
    }
  });

  await T.paso('un riesgo abre la página de la escritura con el pasaje subrayado', async () => {
    await p.click('#tabs [data-v=riesgos]');
    await p.locator('#listaRiesgos .riesgo', { hasText: 'La ampliación de 2025' }).click();
    afirmar((await p.textContent('#dlg[open]')).includes('Área: Grupo y consolidación'), 'el detalle no enseña el área');
    await p.click('#rVerPagina');
    await p.waitForSelector('#dlgVisor[open] .visor-hoja[data-estado="marcada"]', { timeout: 15000 });
    await p.click('#dlgVisor .cerrar'); await p.click('#dlgCerrar');
  });

  await T.paso('un supuesto guardado se carga y cambia lo que controla la familia', async () => {
    await p.click('#tabs [data-v=supuestos]');
    await p.locator('#sGuardados .accion', { hasText: 'Salida de Tomás Arango' }).getByRole('button', { name: 'Cargar' }).click();
    const t = await p.locator('#sTabla tr', { hasText: 'Montajes Norte' }).textContent();
    afirmar(/\+/.test(t), 'el supuesto no cambia Montajes Norte: ' + t);
    afirmar((await p.textContent('#sCoste')).includes('180.000'), 'el coste del supuesto no sale');
    await p.click('#sLimpiar');
  });

  await T.paso('«Líneas a corregir» ordena lo pendiente y «Ver el mapa» vuelve al mapa', async () => {
    await p.click('#btnLineas');
    await p.waitForSelector('#dlgCola[open] #lineasLista');
    const n = await p.locator('#lineasLista li').count();
    afirmar(n >= 12, `solo ${n} líneas a corregir`);
    const tipos = await p.evaluate(() => [...new Set([...document.querySelectorAll('#lineasLista li')].map((x) => x.dataset.tipo))]);
    afirmar(['riesgo', 'acta', 'movimiento', 'documentacion'].every((x) => tipos.includes(x)), 'faltan tipos de línea: ' + tipos.join(', '));
    await p.click('#lineasVerMapa');
    await p.waitForSelector('#v-mapa:not([hidden])');
  });

  await T.paso('el informe extenso de todo el grupo lleva el resumen y el aviso de datos ficticios', async () => {
    await p.click('#tabs [data-v=inf]');
    await p.getByRole('button', { name: 'Generar informe', exact: true }).click();
    await p.waitForSelector('#dlg[open] #infDescargar');
    const t = await p.textContent('#dlg[open]');
    afirmar(t.includes('Debajo no hay una estructura limpia') && t.includes('Riesgos principales'), 'el informe no lleva el resumen del grupo');
    afirmar(t.includes('Todos los datos de este informe son ficticios'), 'el informe no avisa de que los datos son ficticios');
    await p.click('#dlgCerrar');
  });

  await T.paso('el ejemplo guardado cabe en el navegador y no nombra a nadie que no deba', async () => {
    const r = await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^atalaya\.mapa\..*\.modelo$/.test(x)); const v = localStorage.getItem(k) || ''; return { k, n: v.length, prohibido: (v.match(/clarity code|quercus|k[ée]nosis/gi) || []).join(', '), nif: /\b[A-HJ-NP-SUVW]\d{7}[0-9A-J]\b/.test(v) }; });
    afirmar(r.k, 'no está el mapa de la empresa modelo en el navegador');
    afirmar(r.n < 1.5 * 1024 * 1024, `el ejemplo ocupa ${r.n} caracteres`);
    afirmar(!r.prohibido, 'nombres que no deben salir: ' + r.prohibido);
    afirmar(!r.nif, 'hay algo con forma de NIF');
  });

  await T.paso('un ejemplo antiguo sin tocar se renueva; uno tocado se conserva y se ofrece el nuevo', async () => {
    const viejo = { 'config/general': { ejemplo: true, grupo: { nombre: 'Grupo Valdés (ejemplo)', corto: 'Grupo Valdés' }, cabecera: 'patrimonial', cabecera_confirmada: true }, 'sociedades/patrimonial': { id: 'patrimonial', nombre: 'Inmuebles Valdés, S.L.', corto: 'Inmuebles Valdés', documentada: true, socios: [] } };
    const poner = (extra) => p.evaluate(([v, e]) => { const k = Object.keys(localStorage).find((x) => /^atalaya\.mapa\..*\.modelo$/.test(x)); localStorage.setItem(k, JSON.stringify(Object.assign({}, v, e))); }, [viejo, extra]);
    const listo = () => p.waitForFunction(() => window.A360 && window.A360.listo && window.A360.estado().soc.length > 0);
    await poner({});
    await p.reload(); await listo();
    afirmar((await p.textContent('#titMapa')).includes('Grupo Valdenorte'), 'el ejemplo antiguo sin tocar no se ha renovado');
    await poner({ 'historial/abc123': { texto: 'Cambio de la persona usuaria', fecha: '2026-01-02T10:00:00.000Z' } });
    await p.reload(); await listo();
    afirmar((await p.textContent('#titMapa')).includes('Grupo Valdés'), 'se han perdido los cambios de un ejemplo antiguo tocado');
    afirmar((await p.textContent('#avisoEjemplo')).includes('Hay una versión nueva del ejemplo'), 'no se ofrece el ejemplo nuevo');
    p.once('dialog', (d) => d.accept());
    await Promise.all([p.waitForEvent('load'), p.getByRole('button', { name: 'Volver al ejemplo de partida' }).click()]);
    await listo();
    afirmar((await p.textContent('#titMapa')).includes('Grupo Valdenorte'), '«Volver al ejemplo de partida» no trae el ejemplo nuevo');
  });

  await T.paso('390 px: sin desplazamiento horizontal de la página; el dibujo se desliza, se lee y cada sociedad se selecciona', async () => {
    const { pagina: m, ctx, errores: e2 } = await nuevaPagina(nav, S.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await entrar(m, 'mapa-modelo@example.com', 'contrasena-de-prueba');
    await m.goto('/portal.html');
    await modelo(m);
    for (const v of PESTANAS) {
      await m.evaluate((x) => window.A360.vista(x), v);
      const [sw, iw] = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      afirmar(sw <= iw, `${v}: ancho ${sw} > ${iw}`);
    }
    await m.evaluate(() => window.A360.vista('mapa'));
    const l = await m.evaluate(() => { const x = document.querySelector('.lienzo'); return [x.scrollWidth, x.clientWidth, getComputedStyle(x).overflowX]; });
    afirmar(l[0] > l[1] && l[2] === 'auto', 'el dibujo no se puede recorrer dentro del lienzo: ' + l.join(' '));
    afirmar(await m.isVisible('#mapaDesliza'), 'no se avisa de que el mapa se desliza');
    const lt = await letra(m); afirmar(lt >= LETRA_MIN, `a 390 px el nombre de las sociedades se lee a ${lt.toFixed(1)} px`);
    afirmar(await m.isVisible('#avisoEjemplo'), 'a 390 px no se ve el aviso de datos ficticios');
    await m.locator('.lienzo').scrollIntoViewIfNeeded();
    await capt(m, 'valdenorte-mapa-390.png');
    const r = await tocarTodos(m);
    afirmar(!r.mal.length, 'a 390 px, selección confusa: ' + r.mal.join(' | '));
    await m.locator('#red .nodo', { hasText: 'Montajes Norte' }).first().click();
    await m.waitForTimeout(600);
    await capt(m, 'valdenorte-mapa-390-detalle.png');
    afirmar(!e2.length, e2.join('\n'));
    await ctx.close();
  });

  await T.paso('sin errores de consola', async () => { afirmar(!errores.length, errores.join('\n')); });
} finally {
  await nav.close(); await S.parar();
}
T.fin();
