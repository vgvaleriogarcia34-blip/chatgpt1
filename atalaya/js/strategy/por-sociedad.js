/* Atalaya 360° · Sistema estratégico · Vista de grupo de lo que no se puede juntar
   Cuadro de mando, tesorería, presupuesto, cobros, tiempos, impuestos, valoración, flujo del dinero, logística y Lean: una fila
   por sociedad, calculada con los datos de esa sociedad y el mismo motor que usa su pantalla, y la suma solo en las columnas
   que se pueden sumar. Nada se calcula sobre una mezcla de sociedades. Es de consulta: se trabaja en cada sociedad («Abrir»).
   S.porSociedad.hay(id) · S.porSociedad.pintar(panel, módulo) · S.porSociedad.con(x, fn): ejecuta fn con el estado de x. */
(function () {
  const A = window.Atalaya, F = A.fmt, S = A.strat;
  const { esc } = S;
  const V = () => A.vistaGrupo, P = () => A.platform, D1 = 864e5;
  const hoy = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00');
  const eur = (v) => A.cifras.eur(v), fd = (d) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const clon = (x) => (x == null ? x : A.clone(x));

  /* ---------- Una sociedad, con su propio estado ----------
     Como js/calculo-mundos.js, pero dentro de la página: se pone su simulación y su sistema estratégico, sin guardar nada, se
     calcula y se devuelve todo a su sitio. fn no puede ser asíncrona: el estado es uno solo. */
  function con(x, fn) {
    const g = { state: S.state, sim: S.sim, save: S.save, saveSim: S.saveSim, real: S.real, cifras: S.cifras, ficha: S._ficha, ps: S._porSoc };
    try {
      S.sim = A.simCompleto(x.sim && x.sim.empresa ? clon(x.sim) : A.simVacio(x.nombre)); S.sim.empresaNombre = x.nombre;
      S.state = Object.assign({}, clon(S.defaults), clon(x.est) || {}); Object.keys(S.defaults).forEach((k) => { if (S.state[k] === undefined) S.state[k] = clon(S.defaults[k]); });
      S.save = () => {}; S.saveSim = () => {}; S.real = () => true; S._ficha = x.e; S._porSoc = true; S.cifras = () => A.cifras.desdeSim(S.sim, x.e);
      S.aDatosReales();
      return fn(x);
    } catch (e) { console.error(e); return null; } finally { S.state = g.state; S.sim = g.sim; S.save = g.save; S.saveSim = g.saveSim; S.real = g.real; S.cifras = g.cifras; S._ficha = g.ficha; S._porSoc = g.ps; }
  }
  let datos = null;
  const leer = () => datos || (datos = (async () => {
    const { X, el } = await V().cifras();
    await Promise.all(X.map(async (x) => { x.est = await P().loadDataOf('estrategia', x.e.id, { estricto: true }); }));
    return { X, el };
  })().catch((e) => { datos = null; throw e; }));

  /* ---------- Cada módulo: qué se calcula en cada sociedad y qué columnas se enseñan ---------- */
  const conD = (id) => S.conDatos(id);
  const M = {
    tablero: {
      lede: 'Las cifras de cada sociedad y las del grupo, las mismas de «Grupo empresarial», y los riesgos altos de todas juntos, con la liquidez por delante.',
      calc: () => ({ R: S.allRisks().filter((r) => r.estado === 'stop').map((r) => Object.assign({}, r, { fuente: r.fuente || (S.mod(r.mod) || {}).nombre || '' })), rojos: S.allKpis().filter((k) => k.st === 'stop').length }),
      tabla: (X, el) => V().tablaCifras(X, el, [{ l: 'Indicadores en rojo', v: (x) => (x.c && x.r ? x.r.rojos : null) }, { l: 'Riesgos altos', v: (x) => (x.r ? x.r.R.length : null) }]),
      antes: (X) => { const c = A.cifras.desdeSim(S.sim, { datosReales: true }), L = A.cifras.semaforos(c), ex = X.reduce((a, x) => a + (A.valorPorPatrimonio(x.sim) ? A.existenciasDe(x.sim) : 0), 0); return L.length ? S.kpiTiles(L.map((s) => ({ k: s.t, v: s.v, st: s.st, d: String(s.d || '').replace(/<[^>]+>/g, '') }))) + (ex > 0 ? `<p class="small muted">La deuda paga ${eur(ex)} de inmuebles que siguen sin vender, a su coste en las cuentas: se devuelve al venderlos, no con el beneficio de un año. Lo que decide es el plazo y el precio de venta.</p>` : '') : ''; },
      despues: (X) => {
        const liq = (r) => (/tesorer|cobro|impuest|dinero|presupuesto/i.test(r.mod || '') ? 0 : 1), L = X.flatMap((x) => (x.r ? x.r.R.map((r) => ({ x, r })) : [])).sort((a, b) => liq(a.r) - liq(b.r) || b.r.nivel - a.r.nivel);
        return `<div class="glass pad mt stack"><h4>Riesgos altos de las sociedades</h4>${L.length ? `<div class="table-wrap"><table class="vg-tab"><thead><tr><th class="izq">Riesgo</th><th class="izq">Sociedad</th><th class="izq">Área</th><th>Nivel</th><th class="izq">Qué hacer</th></tr></thead><tbody>${L.slice(0, 15).map(({ x, r }) => `<tr><td class="izq">${esc(r.nombre)}</td><td class="izq"><span class="vg-soc">${esc(x.nombre)}</span></td><td class="izq">${esc(r.fuente || '')}</td><td>${r.nivel}</td><td class="izq">${esc(r.mitigacion || '')}</td></tr>`).join('')}</tbody></table></div>${L.length > 15 ? `<p class="small muted">Los 15 primeros de ${L.length}.</p>` : ''}` : '<p class="small muted">Ninguna sociedad tiene riesgos altos con los datos que tiene cargados.</p>'}<p class="small muted" style="margin:0">Estos son los del sistema estratégico. Los societarios, fiscales y de solvencia están en el <a href="mapa.html">mapa societario</a>.</p></div>`;
      }
    },
    tesoreria: {
      lede: 'La previsión de caja de cada sociedad, con el mismo cálculo que su pantalla. La caja de una no paga lo de otra sin un préstamo entre ellas: por eso la semana más tensa no se suma.',
      calc: (x) => {
        const ops = ((x.est && x.est.comercial && x.est.comercial.ejemplo !== true && x.est.comercial.oportunidades) || []).filter((o) => !o.intragrupo && o.cierre), h = hoy(), fin = new Date(+h + 91 * D1), e = S.sim.empresa;
        const r = { prox: ops.filter((o) => { const d = new Date(o.cierre); return d >= h && d < fin; }).reduce((a, o) => a + S.num(o.importe), 0), tarde: ops.filter((o) => new Date(o.cierre) < h && !/ganad/i.test(o.etapa || '')).reduce((a, o) => a + S.num(o.importe), 0), ops: ops.length };
        if (!conD('tesoreria')) return r;
        S.state.tesoreria.semanas = 13; const w = S.cashWeeks().weeks, mn = w.reduce((a, b) => (b.fin < a.fin ? b : a));
        return Object.assign(r, { con: true, ini: w[0].ini, fin: w[w.length - 1].fin, neto: w.reduce((a, k) => a + k.tin - k.tout, 0), mn: mn.fin, st: mn.st, sem: mn.a, deuda: S.num(e.deudaViva), sinCuota: S.num(e.deudaViva) > 0 && !(S.num(e.cuotaDeuda) > 0) });
      },
      cols: [
        { l: 'Caja de partida', f: eur, suma: true, v: (x) => (x.r && x.r.con ? x.r.ini : null) }, { l: 'Entradas menos salidas, 13 semanas', f: eur, suma: true, v: (x) => (x.r && x.r.con ? x.r.neto : null) }, { l: 'Caja al final', f: eur, suma: true, v: (x) => (x.r && x.r.con ? x.r.fin : null) },
        { l: 'Semana más tensa', v: (x) => (x.r && x.r.con ? `${eur(x.r.mn)} · ${fd(x.r.sem)}` : null), st: (x) => (x.r.sinCuota && x.r.st === 'ok' ? 'warn' : x.r.st) }
      ],
      despues: (X) => {
        const sc = X.filter((x) => x.r && x.r.sinCuota), ops = X.filter((x) => x.r && x.r.ops);
        return (sc.length ? `<div class="alert warn mt"><b>Falta el calendario de la deuda.</b> ${sc.length === 1 ? 'Esta sociedad debe' : 'Estas sociedades deben'} dinero y no ${sc.length === 1 ? 'tiene' : 'tienen'} cuotas apuntadas: la previsión no incluye esos pagos y la caja real será menor. ${sc.map((x) => `${esc(x.nombre)}: ${eur(x.r.deuda)}`).join(' · ')}.</div>` : '')
          + (ops.length ? `<div class="glass pad mt stack"><h4>Ventas previstas que aún no son caja</h4><p class="small muted" style="margin:0">Importe de venta de «Ventas en camino», sin descontar lo que hay que devolver a bancos e inversores. No está en la previsión de arriba.</p>${V().tabla(ops, [{ l: 'Cierre en las próximas 13 semanas', f: eur, suma: true, v: (x) => x.r.prox }, { l: 'Con la fecha de cierre ya pasada', f: eur, suma: true, v: (x) => x.r.tarde }], { suma: 'Suma, sin ventas internas' })}</div>` : '');
      }
    },
    presupuesto: {
      lede: 'El presupuesto en uso de cada sociedad y cómo va el año. La suma lleva dentro lo que unas sociedades facturan a otras.',
      calc: () => { const B = S.state.presupuesto; if (!B || !Array.isArray(B.versiones) || !B.versiones.length) return null;
        // La propuesta que se crea sola al abrir la pantalla no es un presupuesto de nadie hasta que se trabaja
        const conReal = Object.values(B.reales || {}).some((l) => (l || []).some((v) => v !== null && v !== undefined && v !== '')); if (B.versiones.length === 1 && /^Presupuesto inicial · /.test(B.versiones[0].nombre || '') && !conReal) return null; const b = S.budget(); return { anio: B.anio, n: b.V.nombre, ventas: b.ventasAnual, eb: b.rows.reduce((a, y) => a + y.pE, 0), real: b.done.length ? b.ytd('ventas', 'r') : null, hasta: b.done.length, ratio: b.ratio }; },
      cols: [{ l: 'Presupuesto en uso', izq: true, v: (x) => (x.r ? `${x.r.n} · ${x.r.anio}` : 'Sin presupuesto') }, { l: 'Ventas del año', f: eur, suma: true, v: (x) => (x.r ? x.r.ventas : null) }, { l: 'EBITDA del año', f: eur, suma: true, v: (x) => (x.r ? x.r.eb : null) }, { l: 'Ventas reales', f: eur, suma: true, v: (x) => (x.r ? x.r.real : null) }, { l: 'Sobre lo previsto', v: (x) => (x.r && x.r.ratio != null ? `${Math.round(x.r.ratio * 100)} % · ${x.r.hasta} meses` : null), st: (x) => (x.r.ratio >= 0.97 ? 'ok' : x.r.ratio >= 0.9 ? 'warn' : 'stop') }],
      vacio: 'Ninguna sociedad tiene todavía un presupuesto. Abra una para generarlo desde sus cuentas.', hay: (x) => !!x.r
    },
    cobros: {
      lede: 'Lo que deben los clientes de cada sociedad, a la fecha de corte de cada una.',
      calc: () => { if (!conD('cobros')) return null; const a = S.cobrosAnalisis(); return a.pend ? { pend: a.pend, venc: a.venc, mas90: a.mas90, n: a.L.length, corte: a.corte } : null; },
      cols: [{ l: 'Pendiente', f: eur, suma: true, v: (x) => (x.r ? x.r.pend : null) }, { l: 'Vencido', f: eur, suma: true, v: (x) => (x.r ? x.r.venc : null), st: (x) => (x.r.venc / x.r.pend > 0.3 ? 'stop' : x.r.venc / x.r.pend > 0.15 ? 'warn' : 'ok') }, { l: 'Más de 90 días', f: eur, suma: true, v: (x) => (x.r ? x.r.mas90 : null) }, { l: 'Clientes', v: (x) => (x.r ? x.r.n : null) }, { l: 'Fecha de corte', v: (x) => (x.r ? new Date(x.r.corte).toLocaleDateString('es-ES') : null) }],
      vacio: 'Ninguna sociedad tiene cargadas sus facturas pendientes. Se suben en «Origen de datos» de cada sociedad.', hay: (x) => !!x.r
    },
    tiempos: {
      lede: 'Cuánto dura cada operación, de la compra a la venta, y las horas que ha registrado el equipo de cada sociedad.',
      calc: () => { const R = S.state.tiempos.registros || []; if (!R.length || S.state.tiempos.ejemplo) return null; const k = S.mod('tiempos').kpis(); return { h: R.reduce((a, r) => a + S.num(r.horas), 0), p: new Set(R.map((r) => r.persona)).size, k }; },
      antes: () => S.duraciones(),
      cols: [{ l: 'Horas registradas', f: (v) => F.num(v), suma: true, v: (x) => (x.r ? x.r.h : null) }, { l: 'Personas con registros', f: (v) => F.num(v), v: (x) => (x.r ? x.r.p : null) }, { l: 'Ligado a facturación', v: (x) => (x.r ? x.r.k[0].v : null), st: (x) => x.r.k[0].st }],
      vacio: 'Nadie ha registrado horas todavía: no se sabe a qué dedica el tiempo cada persona. Se apuntan con el reloj de tareas en cada sociedad.', hay: (x) => !!x.r
    },
    impuestos: {
      lede: 'Cada sociedad presenta y paga lo suyo. Es la estimación de los próximos doce meses que hace cada pantalla con las cuentas de su simulador, no una liquidación.',
      calc: () => { if (!conD('impuestos')) return null; const t = S.taxCalc(), m = t.porModelo; return { is: S.num(m['202']) + S.num(m['200']), iva: S.num(m['303']), ss: S.num(m.TC), ret: S.num(m['111']) + S.num(m['115']), t: t.anual }; },
      cols: [['Impuesto sobre Sociedades', 'is'], ['IVA a ingresar', 'iva'], ['Seguridad Social', 'ss'], ['Retenciones', 'ret'], ['Total en 12 meses', 't']].map(([l, k]) => ({ l, f: eur, suma: true, v: (x) => (x.r ? x.r[k] : null) })), suma: 'Lo que pagan entre todas',
      despues: () => '<p class="small muted">La suma no es la declaración de un grupo fiscal: no compensa pérdidas ni IVA entre sociedades. Los puntos que revisaría una inspección están en el <a href="mapa.html#trib">mapa societario</a>.</p>',
      vacio: 'Ninguna sociedad tiene una cuenta de resultados con la que estimar impuestos.', hay: (x) => !!x.r
    },
    valoracion: {
      lede: 'El valor calculado de cada sociedad a partir de sus cuentas. Si vive de comprar y vender inmuebles, es su patrimonio neto, con los inmuebles a su coste; si no, sale del beneficio y del crecimiento de su último año: si ese año no fue normal, el valor tampoco lo es. No se suman: unas son dueñas de otras y el valor se contaría dos veces.',
      calc: () => { if (!S.simPyg()) return null; const R = S.valoracionCalc(); return { v: R.central, pn: R.patrimonio, inm: R.porPatrimonio ? R.existencias : null, m: R.porPatrimonio ? 'Patrimonio, sin tasación' : `Beneficio, con un ${F.pct(S.num(S.sim.empresa.crecimiento))} de crecimiento` }; },
      cols: [{ l: 'Valor de las acciones', f: eur, v: (x) => (x.r ? x.r.v : null), st: (x) => (x.r.v < 0 ? 'stop' : 'nd') }, { l: 'Patrimonio neto', f: eur, v: (x) => (x.r ? x.r.pn : null) }, { l: 'Inmuebles sin vender', f: eur, v: (x) => (x.r ? x.r.inm : null) }, { l: 'Cómo se calcula', izq: true, v: (x) => (x.r ? x.r.m : null) }, { l: 'Parte de la cabecera', f: (v) => F.pct(v), v: (x) => (x.e.rol === 'holding' ? 100 : x.e.participacion == null || x.e.participacion === '' ? null : +x.e.participacion) }], vacio: 'Ninguna sociedad tiene una cuenta de resultados con la que calcular su valor.', hay: (x) => !!x.r
    },
    dinero: {
      lede: 'Cuánto beneficio declaró cada sociedad en su último ejercicio y cuánto llegó a su caja. Los ejercicios pueden ser distintos: no se suman.',
      calc: () => { const H = S.sim.historico, y0 = new Date().getFullYear(); if (!H || !H.anios || H.ejemplo) return null; const L = H.anios.slice().sort((a, b) => a.anio - b.anio), i = L.map((a) => +a.anio).reduce((m, a, k) => (a < y0 ? k : m), -1); if (i < 1) return null; const f = A.fin.moneyFlow({ anios: L }, i); return { a: f.anio, b: f.beneficio, c: f.cajaReal }; },
      cols: [{ l: 'Ejercicio', v: (x) => (x.r ? String(x.r.a) : null) }, { l: 'Beneficio', f: eur, v: (x) => (x.r ? x.r.b : null) }, { l: 'Variación de la caja', f: eur, v: (x) => (x.r ? x.r.c : null) }], vacio: 'Hacen falta las cuentas de dos años seguidos de una sociedad.', hay: (x) => !!x.r
    },
    logistica: { kpis: true, lede: 'Los indicadores de cada sociedad. Son porcentajes de actividades distintas: no se suman ni se promedian.', vacio: 'Ninguna sociedad tiene datos de logística.' },
    lean: { kpis: true, lede: 'Los indicadores de cada sociedad. Son porcentajes de procesos distintos: no se suman ni se promedian.', vacio: 'Ninguna sociedad tiene datos de sus procesos.' }
  };
  Object.keys(M).filter((k) => M[k].kpis).forEach((k) => { M[k].calc = () => (conD(k) ? S.mod(k).kpis() : null); M[k].hay = (x) => !!(x.r && x.r.some((q) => !q.sinDato)); });

  async function pintar(panel, m) {
    const D = M[m.id], caja = document.createElement('div'); caja.className = 'vg-por'; panel.appendChild(caja); caja.innerHTML = '<p class="muted">Leyendo las sociedades…</p>';
    let r; try { r = await leer(); } catch (e) { caja.innerHTML = '<div class="alert stop">No se ha podido leer alguna de las sociedades: sin todas, la suma sería falsa. Vuelva a cargar la página.</div>'; return; }
    if (S.current() !== m.id || !caja.isConnected) return;
    const X = r.X.map((x) => Object.assign({}, x)); X.forEach((x) => { x.r = con(x, D.calc); });
    let cols = D.cols; if (D.kpis) { const ks = Array.from(new Set(X.flatMap((x) => (x.r || []).map((q) => q.k)))).slice(0, 5), q = (x, k) => (x.r || []).find((y) => y.k === k); cols = ks.map((k) => ({ l: k, v: (x) => { const y = q(x, k); return y && !y.sinDato ? String(y.v).replace(/<[^>]+>/g, '') : null; }, st: (x) => q(x, k).st || 'nd' })); }
    const nada = D.hay && !X.some(D.hay);
    caja.innerHTML = `<p class="lede">${D.lede}</p>${D.antes ? D.antes(X) : ''}<div class="glass pad mt stack"><h4>${D.kpis || !D.tabla ? 'Sociedad a sociedad' : 'Cifras del grupo, sociedad a sociedad'}</h4>${nada ? `<p class="small" style="margin:0">${D.vacio}</p><div class="row" style="flex-wrap:wrap">${X.map((x) => `<button class="btn small" type="button" data-vgir="${esc(x.e.id)}">${esc(x.nombre)}</button>`).join('')}</div>` : D.tabla ? D.tabla(X, r.el) : V().tabla(X, cols, { suma: D.suma })}</div>${D.despues && !nada ? D.despues(X) : ''}`;
    V().atar(caja);
  }
  S.porSociedad = { hay: (id) => !!M[id], pintar, con, olvidar: () => { datos = null; } };
})();
