/* Atalaya · Sistema estratégico · Comercial: ABC y ABC′, margen de contribución y escenarios de palancas,
   pipeline comercial, marketing y expansión territorial */
(function () {
  const A = window.Atalaya, F = A.fmt, S = A.strat;
  const { $, $$, esc, css } = S;

  /* ABC: A hasta el 80 % acumulado, B hasta el 95 %, C el resto */
  S.abc = function (items, key) {
    items = items.filter((x) => S.hay(x[key])); // sin el dato no hay clase
    const tot = items.reduce((a, x) => a + Math.max(0, x[key]), 0) || 1;
    let acc = 0; const cls = new Map();
    items.slice().sort((a, b) => b[key] - a[key]).forEach((x) => { const before = acc; acc += Math.max(0, x[key]) / tot; cls.set(x, before < 0.8 ? 'A' : before < 0.95 ? 'B' : 'C'); });
    return cls;
  };
  const CROSS = {
    AA: ['Estratégicos', 'Protéjalos: servicio prioritario, contratos a largo y precios cuidados.'],
    AB: ['Grandes y correctos', 'Busque subir margen con servicios añadidos.'],
    AC: ['Le hacen grande, no rico', 'Renegocie precio, descuentos por volumen y coste de servirles; fije mínimos de pedido.'],
    BA: ['Rentables en crecimiento', 'Invierta en crecer con ellos: son sus próximos A.'],
    BB: ['Cartera media', 'Manténgalos con un coste comercial contenido.'],
    BC: ['Margen débil', 'Revise tarifas y condiciones.'],
    CA: ['Joyas pequeñas', 'Mucho margen y poco volumen: ofrézcales más gama.'],
    CB: ['Ocasionales', 'Atiéndalos por canales de bajo coste.'],
    CC: ['Revisar', 'Probablemente cuesta más servirles de lo que aportan: canal digital o precio mínimo.']
  };

  // Operaciones con principio y fin (proyectos, promociones): no son un producto que se siga sirviendo
  const CROSS_OP = {
    AA: 'De estos depende el resultado: vigile plazo y precio de venta.', AB: 'Importe alto y margen correcto: siga de cerca el coste y el plazo.', AC: 'Mucho importe y poco margen: no repita esta compra sin mejor precio.',
    BA: 'Buen margen: busque más operaciones parecidas.', BB: 'Dentro de lo normal: que no se desvíe el coste ni el plazo.', BC: 'Margen débil: revise coste y precio.',
    CA: 'Pequeña y rentable: repetible si ocupa poco al equipo.', CB: 'Pequeña: que no consuma más tiempo del que vale.', CC: 'Poco importe y poco margen: evite operaciones así.'
  };

  /* ---------- Ventas, clientes y productos (ABC y ABC′) ---------- */
  S.defaults.comercial = {
    ejemplo: true,
    clientes: [
      { nombre: 'Distribuciones Norte', ventas: 820000, costeVariable: 610000, dias: 90 }, { nombre: 'Grupo Levante', ventas: 640000, costeVariable: 380000, dias: 75 },
      { nombre: 'Industrias Sur', ventas: 510000, costeVariable: 300000, dias: 60 }, { nombre: 'Cadena Centro', ventas: 430000, costeVariable: 330000, dias: 120 },
      { nombre: 'Talleres Ebro', ventas: 310000, costeVariable: 170000, dias: 45 }, { nombre: 'Montajes Duero', ventas: 260000, costeVariable: 150000, dias: 60 },
      { nombre: 'Ferretería Atlántica', ventas: 220000, costeVariable: 115000, dias: 30 }, { nombre: 'Exportaciones Mar', ventas: 190000, costeVariable: 104000, dias: 75 },
      { nombre: 'Construcciones Pirineo', ventas: 150000, costeVariable: 112000, dias: 120 }, { nombre: 'Cliente web', ventas: 120000, costeVariable: 58000, dias: 0 },
      { nombre: 'Pequeños clientes (agrupados)', ventas: 350000, costeVariable: 210000, dias: 45 }, { nombre: 'Mantenimientos varios', ventas: 200000, costeVariable: 95000, dias: 30 }
    ],
    productos: [
      { nombre: 'Línea estándar', unidades: 42000, precio: 38, cv: 25, capacidad: 50000, elasticidad: -1.4 },
      { nombre: 'Línea premium', unidades: 9000, precio: 96, cv: 52, capacidad: 12000, elasticidad: -0.8 },
      { nombre: 'Piezas a medida', unidades: 3100, precio: 210, cv: 118, capacidad: 4000, elasticidad: -0.6 },
      { nombre: 'Recambios', unidades: 26000, precio: 14, cv: 6.5, capacidad: 40000, elasticidad: -0.5 },
      { nombre: 'Servicio técnico (horas)', unidades: 5200, precio: 55, cv: 28, capacidad: 6500, elasticidad: -0.7 },
      { nombre: 'Línea económica', unidades: 21000, precio: 22, cv: 18.5, capacidad: 30000, elasticidad: -2.1 }
    ],
    palancas: { precio: 0, volumen: 0, costeVariable: 0, fijos: 0, mix: 0 }, escenariosGuardados: [],
    oportunidades: [
      { cliente: 'Grupo Levante', importe: 180000, etapa: 'Propuesta', prob: 50, cierre: '', comercial: 'Marta' },
      { cliente: 'Hoteles Bahía', importe: 95000, etapa: 'Cualificada', prob: 25, cierre: '', comercial: 'Luis' },
      { cliente: 'Industrias Sur', importe: 120000, etapa: 'Negociación', prob: 70, cierre: '', comercial: 'Marta' },
      { cliente: 'Nuevo distribuidor Portugal', importe: 260000, etapa: 'Contacto', prob: 10, cierre: '', comercial: 'Luis' },
      { cliente: 'Cadena Centro (ampliación)', importe: 75000, etapa: 'Propuesta', prob: 40, cierre: '', comercial: 'Ana' }
    ],
    objetivoAnual: 0,
    canales: [
      { canal: 'Ferias del sector', inversion: 38000, leads: 140, oportunidades: 32, clientes: 7, ticket: 42000, margen: 36, recurrencia: 4 },
      { canal: 'Comercial directo', inversion: 95000, leads: 260, oportunidades: 70, clientes: 15, ticket: 30000, margen: 34, recurrencia: 5 },
      { canal: 'Web y buscadores', inversion: 18000, leads: 520, oportunidades: 48, clientes: 22, ticket: 5500, margen: 42, recurrencia: 3 },
      { canal: 'Prescriptores', inversion: 12000, leads: 45, oportunidades: 20, clientes: 6, ticket: 26000, margen: 38, recurrencia: 4 },
      { canal: 'Redes sociales', inversion: 9000, leads: 300, oportunidades: 12, clientes: 3, ticket: 4000, margen: 40, recurrencia: 2 }
    ],
    zonas: [
      { zona: 'Valencia', mercado: 9000000, cuota: 6, competencia: 3, apertura: 280000, fijos: 160000, margen: 35, rampa: 12 },
      { zona: 'Madrid', mercado: 22000000, cuota: 3, competencia: 5, apertura: 450000, fijos: 260000, margen: 33, rampa: 18 },
      { zona: 'Zaragoza', mercado: 5000000, cuota: 8, competencia: 2, apertura: 180000, fijos: 110000, margen: 36, rampa: 9 },
      { zona: 'Norte de Portugal', mercado: 7000000, cuota: 4, competencia: 3, apertura: 320000, fijos: 150000, margen: 31, rampa: 15 }
    ]
  };
  const C = () => S.state.comercial;
  // Margen de un cliente: sin su coste no se sabe (null). El medio, solo de los que lo tienen
  const mcCli = (c) => (S.hay(c.costeVariable) ? S.num(c.ventas) - S.num(c.costeVariable) : null);
  const margenDe = (L) => { const c = L.filter((x) => x.mc != null), v = c.reduce((s, x) => s + S.num(x.ventas), 0); return { v: v > 0 ? S.pct(c.reduce((s, x) => s + x.mc, 0), v) : null, mc: c.reduce((s, x) => s + x.mc, 0), n: c.length, faltan: L.length - c.length }; };
  const faltaCoste = (m, que) => (m.faltan ? `${m.faltan} ${que} sin coste: no ${m.faltan > 1 ? 'cuentan' : 'cuenta'}` : '');
  const clase = (cls, x, p) => (cls.get(x) ? `<span class="abc ${cls.get(x)}">${cls.get(x)}${p || ''}</span>` : '<span class="muted" title="Falta su coste">—</span>');
  const cliRows = () => C().clientes.map((c) => Object.assign(c, { mc: mcCli(c) }));
  function analisisClientes() {
    const L = cliRows();
    const abcV = S.abc(L, 'ventas'), abcM = S.abc(L, 'mc');
    // Sin clientes o sin ventas: total a cero y semáforos sin estado (nada de «1 €» ni verdes sin datos)
    const tot = L.reduce((a, c) => a + S.num(c.ventas), 0), vacio = !(tot > 0);
    const sorted = L.slice().sort((a, b) => b.ventas - a.ventas);
    const top1 = S.pct(sorted[0] ? sorted[0].ventas : 0, tot), top5 = S.pct(sorted.slice(0, 5).reduce((a, c) => a + c.ventas, 0), tot);
    const hhi = vacio ? 0 : S.hhi(L.map((c) => S.num(c.ventas)));
    return { L, abcV, abcM, tot, top1, top5, hhi, sorted, vacio };
  }
  /* HHI y su lectura en lenguaje claro */
  S.hhi = (vals) => { const t = vals.reduce((a, v) => a + Math.max(0, v), 0) || 1; return vals.reduce((a, v) => a + Math.pow((Math.max(0, v) / t) * 100, 2), 0); };
  S.miles = (n) => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
  S.hhiSt = (h) => (h > 2500 ? 'stop' : h > 1500 ? 'warn' : 'ok');
  S.hhiCtx = (h, mayor, pesoMayor, quien) => {
    const eq = Math.max(1, Math.round(10000 / Math.max(1, h)));
    const nivel = h > 2500 ? 'alta: depende de muy pocos' : h > 1500 ? 'moderada: hay dependencia de los mayores' : 'baja: la cartera está repartida';
    return `Su índice es ${S.miles(h)}, concentración ${nivel}. Equivale a depender de unos ${eq} ${quien} del mismo tamaño. ${mayor ? `El mayor, ${mayor}, pesa el ${F.pct(pesoMayor)}: ${pesoMayor > 25 ? 'perderlo pondría en riesgo la caja y el margen' : pesoMayor > 15 ? 'su pérdida se notaría mucho; conviene tener un plan de sustitución' : 'su pérdida sería asumible'}.` : ''}`;
  };
  /* Pareto genérico: barras por elemento coloreadas por clase ABC y línea de % acumulado */
  /* Los valores negativos o nulos no caben en un Pareto: se quedan fuera y se avisa de cuántos son */
  function pareto(host, sorted, val, cls, tip, aria) {
    const P = sorted.filter((x) => val(x) > 0), fuera = sorted.length - P.length;
    if (!P.length) { host.innerHTML = '<p class="small muted chart-vacio">Sin datos que dibujar todavía: añada importes positivos en la tabla.</p>'; return; }
    const pinta = () => {
      const tot = P.reduce((s, x) => s + val(x), 0);
      const W = S.anchoSvg(host, 560), Hh = 220, m = { l: 70, r: 42, t: 10, b: 30 }, n = P.length, bw = (W - m.l - m.r) / n, ih = Hh - m.t - m.b;
      const { t, hi } = S.ticks(0, Math.max(...P.map(val)), W < 480 ? 2 : 4);
      const col = (cl) => (cl === 'A' ? 'var(--s3)' : cl === 'B' ? 'var(--s4)' : 'var(--s2)');
      const txt = (c) => tip(c).replace(/<\/(dd|h5)>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      let acc = 0; const pts = [];
      let svg = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(aria)}: ${n} elementos${fuera ? `, ${fuera} sin dibujar por valor negativo o nulo` : ''}"><g class="grid">${t.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + (1 - v / hi) * ih}" y2="${m.t + (1 - v / hi) * ih}"/><text x="${m.l - 6}" y="${m.t + (1 - v / hi) * ih + 3}" text-anchor="end">${F.eur(v)}</text>`).join('')}${[0, 0.5, 1].map((k) => `<text x="${W - m.r + 4}" y="${m.t + (1 - k) * ih + 3}">${k * 100} %</text>`).join('')}</g>`;
      P.forEach((c, i) => { const h = (val(c) / hi) * ih; svg += `<rect class="pb" data-i="${i}" x="${m.l + i * bw + 1}" y="${Hh - m.b - h}" width="${Math.max(1, bw - 2)}" height="${h}" rx="2" style="fill:${col(cls(c))}"><title>${esc(txt(c))}</title></rect>`; acc += val(c); pts.push(`${m.l + i * bw + bw / 2},${m.t + (1 - acc / tot) * ih}`); });
      svg += `<polyline points="${pts.join(' ')}" fill="none" style="stroke:var(--gold)" stroke-width="2"/><line x1="${m.l}" x2="${W - m.r}" y1="${m.t + 0.2 * ih}" y2="${m.t + 0.2 * ih}" class="target"/></svg>`;
      host.innerHTML = svg + `<div class="chart-legend small"><span><i style="background:var(--s3)"></i> A</span><span><i style="background:var(--s4)"></i> B</span><span><i style="background:var(--s2)"></i> C</span><span><i style="background:var(--gold);height:2px"></i> % acumulado (línea del 80 %)</span></div>${fuera ? `<p class="small muted">${fuera} elemento${fuera > 1 ? 's' : ''} con importe negativo o nulo no se dibuja${fuera > 1 ? 'n' : ''} en el Pareto.</p>` : ''}`;
      $$('.pb', host).forEach((b) => { const c = P[+b.dataset.i]; b.addEventListener('pointermove', (ev) => A.charts.tip(tip(c), ev.clientX, ev.clientY)); b.addEventListener('pointerleave', A.charts.hideTip); });
    };
    pinta(); S.alRedimensionar(host, pinta, 560);
  }
  const matrix = (items, abcV, abcM, rowLbl, colLbl, val) => `<div class="matrix3"><div></div>${['A', 'B', 'C'].map((m) => `<div class="h">${m}′ ${colLbl}</div>`).join('')}
    ${['A', 'B', 'C'].map((v) => `<div class="h">${v} ${rowLbl}</div>` + ['A', 'B', 'C'].map((m) => { const l = items.filter((c) => abcV.get(c) === v && abcM.get(c) === m); const k = CROSS[v + m]; return `<div class="c" data-cell="${v}${m}" style="border-color:${v + m === 'AC' || v + m === 'CC' ? 'rgba(224,72,72,.45)' : v + m === 'AA' || v + m === 'CA' || v + m === 'BA' ? 'rgba(47,178,74,.45)' : 'var(--line)'}"><small>${k[0]}</small><b>${l.length}</b><small>${F.eur(l.reduce((s, c) => s + val(c), 0))}</small></div>`; }).join('')).join('')}</div>`;

  /* Productos con año de venta (operaciones, promociones, proyectos): una lista de varios años no es la venta de un año. Se
     trabaja con las de un año; el ABC admite además todas juntas. Sin año en las filas, todo sigue como siempre. */
  const conAno = () => C().productos.filter((p) => S.num(p.ano) > 0);
  S.anosProducto = () => Array.from(new Set(conAno().map((p) => S.num(p.ano)))).sort((a, b) => a - b);
  S.anoProducto = (admiteTodos) => {
    const L = S.anosProducto(); if (!L.length) return null; const v = C().anoProd;
    if (v === 'todos' && admiteTodos) return 'todos'; if (L.includes(+v)) return +v;
    const y = new Date().getFullYear(); return L.includes(y) ? y : L.filter((a) => a < y).pop() || L[0];
  };
  S.productosDe = (admiteTodos) => { const a = S.anoProducto(admiteTodos); return a == null || a === 'todos' ? C().productos : C().productos.filter((p) => !S.num(p.ano) || S.num(p.ano) === a); };
  const elegirAno = (todos) => {
    const L = S.anosProducto(); if (!L.length) return ''; const a = S.anoProducto(todos), D = S.productosDe(todos), prev = D.filter((p) => p.base === 'previsto').length, reg = D.filter((p) => S.num(p.ventaReal) > 0);
    const I = (C().internas || []).filter((x) => a === 'todos' || !x.ano || x.ano === a);
    return `<div class="row vg-ano"><label class="small">Ventas de <select class="input" data-anoprod>${L.map((x) => `<option value="${x}" ${x === a ? 'selected' : ''}>${x}</option>`).join('')}${todos ? `<option value="todos" ${a === 'todos' ? 'selected' : ''}>todos los años</option>` : ''}</select></label>
      <span class="small muted">${prev ? `Importes previstos${reg.length ? `; ${reg.length} de ${D.length} con venta registrada (${F.eur(reg.reduce((s, p) => s + S.num(p.ventaReal), 0))})` : '; ninguno con la venta real registrada'}. ` : ''}El año es el de la venta prevista o hecha.${I.length ? ` No cuenta${I.length > 1 ? 'n' : ''} ${I.length} venta${I.length > 1 ? 's' : ''} al propio grupo (${F.eur(I.reduce((s, x) => s + x.importe, 0))}).` : ''}</span></div>`;
  };
  const atarAno = (host) => { const s = $('[data-anoprod]', host); if (s) s.onchange = () => { C().anoProd = s.value === 'todos' ? 'todos' : +s.value; S.save(); S.rerender(); }; };
  const socCab = () => (A.vistaGrupo && A.vistaGrupo.activa() ? '<th style="text-align:left">Sociedad</th>' : ''), socCel = (p) => (A.vistaGrupo && A.vistaGrupo.activa() ? `<td style="text-align:left">${A.vistaGrupo.chip(p)}</td>` : '');

  /* «propio»: lo que se queda la empresa de cada unidad vendida cuando parte del beneficio es de inversores (su comisión y su
     parte). Sin ese dato, todo el margen es de la empresa. Al mover las palancas se mantiene la misma proporción. */
  const tienePropio = (p) => p.propio != null && p.propio !== '' && isFinite(+p.propio);
  // El coste de un producto. Un proyecto previsto con coste 0 es un coste sin apuntar
  const cvDe = (p) => (p.base === 'previsto' && !S.num(p.cv) ? null : p.cv);
  const propioDe = (p) => (tienePropio(p) ? S.num(p.unidades) * S.num(p.propio) : S.num(p.unidades) * (S.num(p.precio) - S.num(p.cv)));

  function analisisProductos() {
    const L = S.productosDe(true).map((p) => Object.assign(p, { ventas: S.num(p.unidades) * S.num(p.precio), mc: S.hay(cvDe(p)) ? S.num(p.unidades) * (S.num(p.precio) - S.num(p.cv)) : null }));
    const tot = L.reduce((a, p) => a + p.ventas, 0);
    return { L, tot, vacio: !(tot > 0), abcV: S.abc(L, 'ventas'), abcM: S.abc(L, 'mc'), sorted: L.slice().sort((a, b) => b.ventas - a.ventas), hhi: S.hhi(L.map((p) => p.ventas)) };
  }
  function renderProductos(body) {
    const a = analisisProductos();
    const mg = margenDe(a.L);
    const ops = conAno().length > 0, conPr = a.L.some(tienePropio), que = (k) => (ops ? CROSS_OP[k] : CROSS[k][1]);
    body.innerHTML = `<p class="small muted">Los productos se editan en «Margen de contribución». Aquí se ordenan por venta (ABC) y por margen (ABC′).</p>${elegirAno(true)}
      ${S.kpiTiles([
        { k: 'Ventas por producto', v: F.eur(a.tot), d: `${a.L.length} líneas` },
        { k: 'Primer producto', v: a.vacio ? '—' : F.pct(S.pct(a.sorted[0] ? a.sorted[0].ventas : 0, a.tot)), d: a.vacio ? 'sin ventas por producto' : a.sorted[0] ? a.sorted[0].nombre : '' },
        { k: ops ? 'Concentración por operación (índice HHI)' : 'Concentración de clientes (índice HHI)', v: a.vacio ? '—' : S.miles(a.hhi), st: a.vacio ? null : S.hhiSt(a.hhi), d: 'toque para ver qué significa', info: 'Concentración de clientes', exp: S.hhiCtx(a.hhi, a.sorted[0] && a.sorted[0].nombre, S.pct(a.sorted[0] ? a.sorted[0].ventas : 0, a.tot), 'productos') },
        { k: 'Margen de contribución', v: a.vacio ? '—' : S.pctO(mg.v), d: faltaCoste(mg, 'productos'), info: 'Margen de contribución', exp: mg.v == null ? 'Falta el coste de los productos.' : `${F.eur(mg.mc)}${S.anoProducto(true) === 'todos' ? '' : ' al año'} entre todos los productos.` }
      ].concat(conPr ? [{ k: 'Se queda la empresa', v: F.eur(a.L.reduce((s, p) => s + propioDe(p), 0)), d: 'comisión de gestión y su parte del beneficio; el resto es de los inversores' }] : []))}
      <div class="grid cols-2 mt"><div class="glass pad stack"><h4>Matriz ABC (ventas) × ABC′ (margen)</h4>${matrix(a.L, a.abcV, a.abcM, 'ventas', 'margen', (c) => c.ventas)}<p class="small" id="abcRead">Toque una casilla.</p></div>
        <div class="glass pad stack"><h4>Pareto de ventas por producto</h4><div class="chart" id="abcPareto"></div></div></div>
      <div class="glass pad mt table-wrap"><table><thead><tr><th style="text-align:left">Producto</th>${socCab()}${ops ? '<th style="text-align:left">Estado</th><th>Meses</th>' : ''}<th>Ventas</th><th>Margen</th><th>MC %</th>${conPr ? '<th style="white-space:normal;min-width:84px">Se queda la empresa</th>' : ''}<th>ABC / ABC′</th><th style="text-align:left">Qué hacer</th></tr></thead><tbody>${a.sorted.map((p) => `<tr><td style="text-align:left">${esc(p.nombre)}</td>${socCel(p)}${ops ? `<td style="text-align:left">${esc(p.estado || '—')}</td><td>${S.num(p.meses) ? F.num(p.meses) : '—'}</td>` : ''}<td>${F.eur(p.ventas)}</td><td>${S.eurO(p.mc)}</td><td>${p.mc == null ? '—' : F.pct(S.pct(p.mc, p.ventas))}</td>${conPr ? `<td>${tienePropio(p) ? F.eur(propioDe(p)) : '—'}</td>` : ''}<td>${clase(a.abcV, p)} ${clase(a.abcM, p, '′')}</td><td style="text-align:left;white-space:normal;min-width:150px;font-family:var(--font-body)">${ops && /^vendid/i.test(p.estado || '') ? 'Ya vendida: compare lo previsto con lo registrado.' : !a.abcM.get(p) ? 'Falta su coste para saber si compensa.' : que(a.abcV.get(p) + a.abcM.get(p))}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-cell]', body).forEach((c) => c.onclick = () => { const k = c.dataset.cell, l = a.L.filter((x) => a.abcV.get(x) === k[0] && a.abcM.get(x) === k[1]); $('#abcRead', body).innerHTML = `<b>${CROSS[k][0]}.</b> ${que(k)}<br>${l.map((x) => esc(x.nombre)).join(', ') || 'Ningún producto.'}`; });
    pareto($('#abcPareto', body), a.sorted, (c) => c.ventas, (c) => a.abcV.get(c), (c) => `<h5>${esc(c.nombre)}</h5><dl><dt>Ventas</dt><dd>${F.eur(c.ventas)}</dd><dt>Margen</dt><dd>${S.eurO(c.mc)}</dd></dl>`, 'Pareto de ventas por producto');
    atarAno(body);
  }
  function renderProveedores(body) {
    if (!S.comprasAnalisis) { body.innerHTML = '<p class="small muted">Módulo de compras no disponible.</p>'; return; }
    const c = S.comprasAnalisis();
    const sorted = c.R.slice().sort((a, b) => b.imp - a.imp);
    const hhi = S.hhi(c.R.map((p) => S.num(p.compras)));
    const top3 = sorted.slice(0, 3).reduce((a, p) => a + p.imp * 100, 0);
    const conAlt = c.R.filter((p) => S.hay(p.alternativas)), unicos = conAlt.filter((p) => S.num(p.alternativas) <= 1);
    body.innerHTML = `${S.state.compras.ejemplo ? '<p class="small muted">Datos de ejemplo: los proveedores se editan en la tabla de abajo o en el módulo Compras.</p>' : ''}
      ${S.kpiTiles([
        { k: 'Compras anuales', info: 'Compras anuales', v: F.eur(c.tot), d: `${c.R.length} proveedores` },
        { k: 'Primer proveedor', info: 'Primer proveedor', v: F.pct(sorted[0] ? sorted[0].imp * 100 : 0), st: sorted[0] && sorted[0].imp > 0.3 ? 'stop' : sorted[0] && sorted[0].imp > 0.2 ? 'warn' : 'ok', d: sorted[0] ? sorted[0].nombre : '' },
        { k: 'Tres primeros', v: F.pct(top3), st: top3 > 75 ? 'warn' : 'ok' },
        { k: 'Concentración de compras (HHI)', v: S.miles(hhi), st: S.hhiSt(hhi), d: 'toque para ver qué significa', info: 'Concentración de compras', exp: S.hhiCtx(hhi, sorted[0] && sorted[0].nombre, sorted[0] ? sorted[0].imp * 100 : 0, 'proveedores') },
        { k: 'Sin alternativa', v: conAlt.length ? unicos.length : '—', st: !conAlt.length ? null : unicos.length ? 'warn' : 'ok', d: !conAlt.length ? 'sin apuntar cuántas alternativas hay' : unicos.map((p) => p.nombre).join(', ') || (conAlt.length < c.R.length ? `de los ${conAlt.length} con el dato` : 'todos tienen sustituto') }
      ])}
      <div class="grid cols-2 mt"><div class="glass pad stack"><h4>Pareto de compras</h4><div class="chart" id="abcPareto"></div></div>
        <div class="glass pad stack"><h4>Clase ABC y Kraljic</h4><div class="table-wrap"><table><thead><tr><th style="text-align:left">Proveedor</th><th>Peso</th><th>ABC</th><th style="text-align:left">Kraljic</th><th style="text-align:left">Qué hacer</th></tr></thead><tbody>${sorted.map((p) => `<tr><td style="text-align:left">${esc(p.nombre)}</td><td>${F.pct(p.imp * 100)}</td><td><span class="abc ${p.abc}">${p.abc}</span></td><td style="text-align:left">${p.q || '—'}</td><td style="text-align:left;white-space:normal;font-family:var(--font-body)">${S.KQ[p.q] || 'Apunte su criticidad y sus alternativas.'}</td></tr>`).join('')}</tbody></table></div></div></div>
      <div class="glass pad mt" id="prvTable"></div>`;
    pareto($('#abcPareto', body), sorted, (p) => S.num(p.compras), (p) => p.abc, (p) => `<h5>${esc(p.nombre)}</h5><dl><dt>Compras</dt><dd>${F.eur(S.num(p.compras))}</dd><dt>Peso</dt><dd>${F.pct(p.imp * 100)}</dd><dt>Kraljic</dt><dd>${p.q || 'sin clasificar'}</dd></dl>`, 'Pareto de compras por proveedor');
    S.comprasTabla($('#prvTable', body));
  }

  S.register({
    id: 'ventas', nombre: 'ABC y concentración', grupo: 'Comercial',
    clave: 'comercial', datos: () => (S.state.comercial.clientes || []).some((c) => S.num(c.ventas) > 0) || conAno().some((p) => S.num(p.precio) > 0),
    render(host) {
      const vista = S.state.comercial.vistaABC || (!C().clientes.length && conAno().length ? 'productos' : 'clientes');
      host.innerHTML = `${S.section('Análisis ABC y ABC′', 'El ABC ordena por lo que facturan (o por lo que se les compra, en proveedores); el ABC′ (ABC prima) por el margen de contribución que dejan. Cruzarlos enseña a quién proteger, con quién renegociar y a quién atender por un canal más barato. Toque cualquier indicador con «?» para ver qué significa y cómo leer su dato.')}
        <div class="tabs" role="tablist" id="abcTabs">${[['clientes', 'Clientes'], ['productos', 'Productos'], ['proveedores', 'Proveedores y compras']].map(([k, l]) => `<button role="tab" data-v="${k}" aria-selected="${k === vista}">${l}</button>`).join('')}</div>
        <div id="abcBody" class="stack"></div>`;
      $$('#abcTabs button', host).forEach((b) => b.onclick = () => { S.state.comercial.vistaABC = b.dataset.v; S.save(); S.rerender(); });
      const body = $('#abcBody', host);
      if (vista === 'productos') return renderProductos(body);
      if (vista === 'proveedores') return renderProveedores(body);
      const a = analisisClientes();
      body.innerHTML = `${C().ejemplo ? '<p class="small muted">Datos de ejemplo: importe su listado de ventas por cliente (Excel, CSV o PDF) o escríbalo en la tabla de abajo.</p>' : ''}
        ${S.kpiTiles([
          { k: 'Ventas de la cartera', info: 'Ventas de la cartera', v: F.eur(a.tot), d: `${a.L.length} clientes` },
          { k: 'Primer cliente', info: 'Primer cliente', v: a.vacio ? '—' : F.pct(a.top1), st: a.vacio ? null : a.top1 > 25 ? 'stop' : a.top1 > 15 ? 'warn' : 'ok', d: a.vacio ? 'sin ventas por cliente' : 'de la facturación' },
          { k: 'Cinco primeros', info: 'Cinco primeros', v: a.vacio ? '—' : F.pct(a.top5), st: a.vacio ? null : a.top5 > 70 ? 'warn' : 'ok' },
          { k: 'Concentración de clientes (índice HHI)', v: a.vacio ? '—' : S.miles(a.hhi), st: a.vacio ? null : S.hhiSt(a.hhi), d: 'toque para ver qué significa', info: 'Concentración de clientes', exp: a.vacio ? 'Sin ventas por cliente todavía.' : S.hhiCtx(a.hhi, a.sorted[0] && a.sorted[0].nombre, a.top1, 'clientes') },
          { k: 'Margen de contribución', v: a.vacio ? '—' : S.pctO(margenDe(a.L).v), d: faltaCoste(margenDe(a.L), 'clientes'), info: 'Margen de contribución', exp: 'Margen medio de la cartera después de los costes variables de servir a cada cliente.' }
        ])}
        <div class="grid cols-2 mt">
          <div class="glass pad stack"><h4>Matriz ABC (ventas) × ABC′ (margen)</h4>${matrix(a.L, a.abcV, a.abcM, 'ventas', 'margen', (c) => c.ventas)}
            <p class="small" id="abcRead">Toque una casilla para ver qué clientes hay y qué hacer con ellos.</p></div>
          <div class="glass pad stack"><h4>Pareto de ventas</h4><div class="chart" id="abcPareto"></div></div>
        </div>
        <div class="glass pad mt" id="cliTable"></div>`;
      $$('[data-cell]', body).forEach((c) => c.onclick = () => { const k = c.dataset.cell, l = a.L.filter((x) => a.abcV.get(x) === k[0] && a.abcM.get(x) === k[1]); $('#abcRead', body).innerHTML = `<b>${CROSS[k][0]}.</b> ${CROSS[k][1]}<br>${l.map((x) => esc(x.nombre)).join(', ') || 'Ningún cliente.'}`; });
      pareto($('#abcPareto', body), a.sorted, (c) => c.ventas, (c) => a.abcV.get(c), (c) => `<h5>${esc(c.nombre)}</h5><dl><dt>Ventas</dt><dd>${F.eur(c.ventas)}</dd><dt>Margen</dt><dd>${c.mc == null ? 'sin dato' : `${F.eur(c.mc)} (${F.pct(S.pct(c.mc, c.ventas))})`}</dd><dt>ABC / ABC′</dt><dd>${a.abcV.get(c)} / ${a.abcM.get(c) ? a.abcM.get(c) + '′' : '—'}</dd></dl>`, 'Pareto de ventas por cliente');
      S.etable($('#cliTable', body), {
        titulo: 'Clientes', rows: C().clientes, onChange: () => { C().ejemplo = false; S.save(); S.rerender(); }, nuevo: () => ({ nombre: '', ventas: 0, costeVariable: 0, dias: 60 }),
        cols: [
          { k: 'nombre', l: 'Cliente', type: 'text', syn: ['cliente', 'nombre', 'razon social'] },
          { k: 'ventas', l: 'Ventas', type: 'num', syn: ['ventas', 'facturacion', 'importe', 'base imponible'] },
          { k: 'costeVariable', l: 'Coste variable', type: 'num', syn: ['coste', 'coste variable', 'coste de ventas'] },
          { k: 'dias', l: 'Días de cobro', type: 'num', syn: ['dias', 'plazo de cobro', 'dso'] },
          { k: 'mc', l: 'Margen contrib.', calc: (r) => S.eurO(mcCli(r)) },
          { k: 'pmc', l: 'MC %', calc: (r) => (mcCli(r) == null ? '—' : F.pct(S.pct(mcCli(r), S.num(r.ventas)))) },
          { k: 'abc', l: 'ABC / ABC′', calc: (r) => { const x = analisisClientes(); const c = x.L.find((y) => y === r); return c ? `${clase(x.abcV, c)} ${clase(x.abcM, c, '′')}` : ''; } }
        ]
      });
    },
    kpis() { const a = analisisClientes(); if (a.vacio) return [{ k: 'Peso del primer cliente', v: '—', st: null }, { k: 'Clientes «grandes no rentables»', v: '—', st: null }]; return [{ k: 'Peso del primer cliente', v: F.pct(a.top1), st: a.top1 > 25 ? 'stop' : a.top1 > 15 ? 'warn' : 'ok' }, a.L.every((c) => c.mc == null) ? { k: 'Clientes «grandes no rentables»', v: '—', st: null } : { k: 'Clientes «grandes no rentables»', v: a.L.filter((c) => a.abcV.get(c) === 'A' && a.abcM.get(c) === 'C').length, st: a.L.some((c) => a.abcV.get(c) === 'A' && a.abcM.get(c) === 'C') ? 'warn' : 'ok' }]; },
    risks() {
      const a = analisisClientes(), R = [];
      if (a.top1 > 15) R.push(S.mkRisk(`Dependencia de ${a.sorted[0].nombre} (${F.pct(a.top1)} de las ventas)`, 3, a.top1 > 25 ? 5 : 4, 'Diversificar cartera y blindar contrato con el cliente principal.'));
      const lentos = a.L.filter((c) => c.dias > 90 && a.abcV.get(c) === 'A');
      if (lentos.length) R.push(S.mkRisk(`Clientes A que pagan a más de 90 días (${lentos.length})`, 3, 3, 'Negociar plazos o usar factoring sin recurso con ellos.'));
      return R;
    },
    findings() {
      const a = analisisClientes();
      return a.L.filter((c) => a.abcV.get(c) === 'A' && a.abcM.get(c) === 'C').map((c) => ({ hallazgo: `${c.nombre} factura mucho con poco margen (${F.pct(S.pct(c.mc, c.ventas))}).`, accion: 'Renegociar precio, rappels y coste de servicio.', impactoEUR: c.ventas * 0.03, tipo: 'ebitda', plazo: 90 }));
    }
  });

  /* ---------- Margen de contribución sobre la demanda (cuadro operativo funcional) ---------- */
  function mcModel(lev) {
    lev = lev || C().palancas;
    const P = S.productosDe(false);
    // Las filas sin precio (p. ej. recién añadidas) no cuentan: sin precio no hay margen que medir
    const base = P.map((p) => ({ p, u: S.num(p.unidades), precio: S.num(p.precio), cv: S.num(p.cv), falta: !S.hay(cvDe(p)) })).filter((b) => b.precio > 0 && !b.falta);
    const sinPrecio = P.filter((p) => !(S.num(p.precio) > 0)).length, sinCoste = P.length - sinPrecio - base.length;
    const fijos = S.sim.empresa.personal + S.sim.empresa.fijos;
    const mcU = base.map((b) => b.precio - b.cv);
    const avgMcPct = base.reduce((a, b) => a + (b.precio - b.cv) * b.u, 0) / Math.max(1, base.reduce((a, b) => a + b.precio * b.u, 0));
    const deEmpresa = (b, u, m) => { if (!tienePropio(b.p)) return u * m; const m0 = b.precio - b.cv; return m0 > 0 ? u * m * S.num(b.p.propio) / m0 : u * (S.num(b.p.propio) + m - m0); };
    const est = base.map((b) => {
      const precio = b.precio * (1 + lev.precio / 100);
      const cv = b.cv * (1 + lev.costeVariable / 100);
      const mixF = 1 + (lev.mix / 100) * ((b.precio > 0 ? (b.precio - b.cv) / b.precio : avgMcPct) - avgMcPct) * 4; // el mix desplaza volumen hacia lo de más margen
      const demanda = b.u * (1 + lev.volumen / 100) * (1 + S.num(b.p.elasticidad) * lev.precio / 100) * Math.max(0, mixF);
      const u = Math.max(0, Math.min(S.num(b.p.capacidad) || Infinity, demanda));
      return { nombre: b.p.nombre, p: b.p, u, precio, cv, ventas: u * precio, mc: u * (precio - cv), propio: deEmpresa(b, u, precio - cv), limitado: demanda > (S.num(b.p.capacidad) || Infinity), sinCap: !S.num(b.p.capacidad), demanda };
    });
    const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);
    const actual = base.map((b) => ({ nombre: b.p.nombre, u: b.u, precio: b.precio, cv: b.cv, ventas: b.u * b.precio, mc: b.u * (b.precio - b.cv), propio: deEmpresa(b, b.u, b.precio - b.cv) }));
    const fijosE = fijos * (1 + lev.fijos / 100);
    // Con margen de contribución nulo o negativo no hay punto de equilibrio: se devuelve null y no un importe absurdo
    const res = (arr, fx) => { const v = sum(arr, 'ventas'), mc = sum(arr, 'mc'), pr = sum(arr, 'propio'), eq = pr > 0 && v > 0 ? fx / (pr / v) : null; return { ventas: v, mc, propio: pr, fijos: fx, baii: pr - fx, equilibrio: eq, seguridad: eq == null ? null : 1 - eq / v }; };
    // Descomposición del cambio de margen: precio, volumen, mix y coste
    const efPrecio = est.reduce((a, x, i) => a + x.u * (x.precio - actual[i].precio), 0);
    const efCoste = -est.reduce((a, x, i) => a + x.u * (x.cv - actual[i].cv), 0);
    const totU0 = sum(actual, 'u'), totU1 = sum(est, 'u');
    const mcMedioU = sum(actual, 'mc') / Math.max(1, totU0);
    const efVolumen = (totU1 - totU0) * mcMedioU;
    const efMix = sum(est, 'mc') - sum(actual, 'mc') - efPrecio - efCoste - efVolumen;
    return { actual, est, conPropio: base.some((b) => tienePropio(b.p)), previsto: base.some((b) => b.p.base === 'previsto'), inversores: (sum(est, 'mc') - sum(est, 'propio')) - (sum(actual, 'mc') - sum(actual, 'propio')), sinPrecio, sinCoste, nada: P.length > 0 && !base.length, A0: res(actual, fijos), A1: res(est, fijosE), efectos: { precio: efPrecio, volumen: efVolumen, mix: efMix, coste: efCoste, fijos: -(fijosE - fijos) } };
  }
  S.levers = () => C().palancas;
  S.setLever = (k, v) => { if (!(k in C().palancas)) throw new Error('Palanca no válida'); const before = mcModel().A1.baii; C().palancas[k] = Number(v); S.save(); if (S.mod('margen')) S.rerender(); const after = mcModel().A1.baii; return { palanca: k, valor: v, resultadoAntes: F.eur(before), resultadoAhora: F.eur(after) }; };
  S.register({
    id: 'margen', nombre: 'Margen y demanda', grupo: 'Comercial',
    clave: 'comercial', datos: () => (S.state.comercial.productos || []).some((p) => S.num(p.unidades) * S.num(p.precio) > 0),
    render(host) {
      const L = C().palancas, base0 = S.productosDe(false);
      // [clave, nombre, mínimo y máximo de la barra, paso, qué significa, qué hace en el cálculo]. La casilla numérica admite valores fuera de la barra (entre LV_MIN y LV_MAX).
      const lv = [
        ['precio', 'Precio', -30, 50, 0.5, 'Sube o baja el precio de venta de todos los productos en ese porcentaje.', 'Cada unidad deja más (o menos) margen, pero las unidades vendidas reaccionan según la elasticidad de cada producto: con elasticidad −1, subir el precio un 10 % resta un 10 % de unidades.'],
        ['volumen', 'Esfuerzo comercial (volumen)', -50, 100, 1, 'Unidades de más (o de menos) que se venden por la acción comercial: más clientes, más pedidos o más frecuencia, al mismo precio.', 'Multiplica la demanda de cada producto por ese porcentaje, sin pasar de su capacidad. Si un producto llega a su capacidad, la tabla lo marca «al límite».'],
        ['costeVariable', 'Coste variable (compras)', -30, 30, 0.5, 'Lo que cuesta cada unidad vendida: materia prima, compras, mercancía, comisiones o portes.', 'Un valor negativo es un ahorro (mejores compras, menos merma) y sube el margen de cada unidad; uno positivo, un encarecimiento.'],
        ['fijos', 'Costes fijos', -50, 50, 1, 'Los costes que no dependen de lo que se vende: personal de estructura, alquileres, suministros y gastos generales.', 'Cambia en ese porcentaje los fijos del simulador. Negativo es un recorte; positivo, más estructura. Mueve el resultado y el punto de equilibrio, no el margen de contribución.'],
        ['mix', 'Mezcla hacia productos de más margen', 0, 60, 1, 'Cuánto empuja la venta hacia los productos que más margen dejan y la aparta de los que menos dejan.', 'Aumenta las unidades de los productos con margen por encima de la media y reduce las de los que quedan por debajo, en proporción a esa diferencia. 0 % deja la mezcla como está.']
      ];
      const LV_MIN = -90, LV_MAX = 300;
      host.innerHTML = `${S.section('Cuadro operativo: margen de contribución sobre la demanda', 'Compara lo que deja la demanda actual con lo que dejaría su estrategia. Mueva las palancas: el volumen reacciona al precio según la elasticidad de cada producto y se limita a la capacidad. El efecto se descompone en precio, volumen, mix y coste.')}
        ${elegirAno(false)}${conAno().length ? '<p class="small muted">El resultado compara esas ventas con el personal y los gastos fijos del simulador, que son los de las últimas cuentas cargadas. No descuenta los intereses de la deuda ni los impuestos.</p>' : ''}<div id="mcKpis"></div>
        <div class="grid cols-2 mt">
          <div class="glass pad stack" data-lvb><h4>Palancas de la estrategia</h4><p class="small muted" style="margin:0">Cada palanca es un cambio en porcentaje sobre la situación de hoy. Mueva la barra o escriba el porcentaje en la casilla (de ${LV_MIN} % a +${LV_MAX} %): el resultado y el desglose de la derecha se recalculan al momento.</p><div class="lever-grid lv-explica">${lv.map(([k, n, mn, mx, st, que, hace]) => `<div class="field"><div class="top"><label for="lv_${k}">${n}</label><span class="lv-num"><input class="input" type="number" id="lvn_${k}" min="${LV_MIN}" max="${LV_MAX}" step="${st}" value="${L[k]}" aria-label="${n}, en porcentaje"><span>%</span></span></div><input type="range" id="lv_${k}" min="${Math.min(mn, L[k])}" max="${Math.max(mx, L[k])}" step="${st}" value="${L[k]}" aria-describedby="lvd_${k}" style="--p:${((L[k] - Math.min(mn, L[k])) / (Math.max(mx, L[k]) - Math.min(mn, L[k]))) * 100}%"><details class="lv-ayuda" id="lvd_${k}"><summary>Qué significa y qué hace</summary><p><b>Qué es.</b> ${que}</p><p><b>Qué hace en el cálculo.</b> ${hace}</p></details></div>`).join('')}</div>
            <div class="row"><input class="input" id="lvName" placeholder="Nombre de la estrategia" style="flex:1"><button class="btn" id="lvSave">Guardar escenario</button><button class="btn ghost" id="lvReset">Volver a cero</button></div></div>
          <div class="glass pad stack" data-lvb><h4>De dónde sale el cambio de resultado</h4><div id="mcEf"></div></div>
        </div>
        <div class="glass pad mt stack"><h4>Por producto</h4><div class="table-wrap" id="mcProd"></div></div>
        <div id="mcSaved"></div>
        <div class="glass pad mt" id="prodTable"></div>`;
      const paint = () => {
        const M = mcModel();
        // Sin palancas movidas no hay escenario que contar: esos dos bloques no pasan al informe
        const mov = Object.values(C().palancas).some((v) => +v);
        // Con importes previstos no hay verde: el plan aún no se ha cumplido
        const sem = (st) => (M.previsto && st === 'ok' ? null : st);
        $$('[data-lvb]', host).forEach((b) => { b.dataset.inf = mov ? 'si' : 'no'; });
        // Con todos los productos sin coste no hay margen ni resultado que enseñar
        const raya = (l) => (M.nada ? l.filter(Boolean).map((x) => Object.assign({}, x, { v: '—', st: null, d: 'falta el coste o el precio de los productos' })) : l);
        $('#mcKpis', host).innerHTML = S.kpiTiles(raya([
          { k: 'Margen de contribución', v: F.eur(M.A1.mc), d: !mov ? '' : `hoy ${F.eur(M.A0.mc)}`, st: sem(M.A1.mc <= 0 ? 'stop' : M.A1.mc >= M.A0.mc ? 'ok' : 'warn'), info: 'Margen de contribución' },
          M.conPropio ? { k: 'Se queda la empresa', v: F.eur(M.A1.propio), d: !mov ? 'comisión de gestión y su parte; el resto es de los inversores' : `hoy ${F.eur(M.A0.propio)}` } : null,
          { k: 'Resultado operativo', info: 'Resultado operativo', v: F.eur(M.A1.baii), d: !mov ? '' : `hoy ${F.eur(M.A0.baii)}`, st: sem(M.A1.baii < 0 || M.A1.baii < M.A0.baii ? 'stop' : 'ok') },
          { k: 'Punto de equilibrio', v: M.A1.equilibrio == null ? 'No alcanzable' : F.eur(M.A1.equilibrio), st: M.A1.equilibrio == null ? 'stop' : null, d: M.A1.equilibrio == null ? 'el margen de contribución no cubre nada de los fijos' : !mov ? '' : `hoy ${M.A0.equilibrio == null ? 'no alcanzable' : F.eur(M.A0.equilibrio)}`, info: 'Punto de equilibrio' },
          { k: 'Margen de seguridad', info: 'Margen de seguridad', v: M.A1.seguridad == null ? '—' : F.pct(M.A1.seguridad * 100), st: sem(M.A1.seguridad == null ? 'stop' : M.A1.seguridad > 0.15 ? 'ok' : M.A1.seguridad > 0 ? 'warn' : 'stop'), d: M.previsto ? 'cuánto pueden caer las ventas previstas sin pérdidas' : 'cuánto pueden caer las ventas sin pérdidas' }
        ].filter(Boolean))) + (M.sinCoste ? `<p class="small muted" id="mcSinCoste">${M.sinCoste} producto${M.sinCoste > 1 ? 's' : ''} sin coste no se ${M.sinCoste > 1 ? 'cuentan' : 'cuenta'}: Atalaya no lo supone. Escríbalo en la tabla.</p>` : '') + (M.sinPrecio ? `<p class="small muted">${M.sinPrecio} producto${M.sinPrecio > 1 ? 's' : ''} sin precio no se ${M.sinPrecio > 1 ? 'cuentan' : 'cuenta'} en el cálculo: complete su precio medio en la tabla.</p>` : '');
        $('#mcEf', host).innerHTML = S.hbars([{ n: 'Efecto precio', v: M.efectos.precio }, { n: 'Efecto volumen', v: M.efectos.volumen }, { n: 'Efecto mezcla', v: M.efectos.mix }, { n: 'Efecto coste variable', v: M.efectos.coste }, { n: 'Efecto costes fijos', v: M.efectos.fijos }].concat(M.conPropio ? [{ n: 'Parte de los inversores', v: -M.inversores }] : []).map((x) => Object.assign(x, { c: x.v >= 0 ? css('--s1') : css('--s2') })), (v) => (v >= 0 ? '+' : '') + F.eur(v)) +
          `<p class="small">Resultado: ${F.eur(M.A0.baii)} → <b>${F.eur(M.A1.baii)}</b> (${M.A1.baii - M.A0.baii >= 0 ? '+' : ''}${F.eur(M.A1.baii - M.A0.baii)}).</p>`;
        $('#mcProd', host).innerHTML = `<table><thead><tr><th>Producto</th>${socCab()}<th>Unidades hoy</th><th>Unidades estrategia</th><th>Precio</th><th>MC unitario</th><th>MC %</th><th>MC total</th><th>Capacidad</th></tr></thead><tbody>
          ${M.est.map((x, i) => `<tr><td>${esc(x.nombre)}</td>${socCel(x.p)}<td>${F.num(M.actual[i].u)}</td><td>${F.num(x.u)}</td><td>${F.eurFull(x.precio)}</td><td>${F.eurFull(x.precio - x.cv)}</td><td>${F.pct(S.pct(x.precio - x.cv, x.precio))}</td><td>${F.eur(x.mc)}</td><td>${x.limitado ? '<span class="state st-warn">al límite</span>' : x.sinCap ? '—' : 'holgura'}</td></tr>`).join('')}</tbody></table>`;
        const G = C().escenariosGuardados;
        $('#mcSaved', host).innerHTML = G.length ? `<div class="glass pad mt stack"><h4>Escenarios estratégicos guardados</h4><div class="table-wrap"><table><thead><tr><th>Estrategia</th><th>Precio</th><th>Volumen</th><th>Coste var.</th><th>Fijos</th><th>Mix</th><th>Ventas</th><th>Resultado</th><th></th></tr></thead><tbody>${G.map((e, i) => { const m = mcModel(e.palancas); return `<tr><td>${esc(e.nombre)}</td>${['precio', 'volumen', 'costeVariable', 'fijos', 'mix'].map((k) => `<td>${e.palancas[k]} %</td>`).join('')}<td>${F.eur(m.A1.ventas)}</td><td>${F.eur(m.A1.baii)}</td><td><button class="btn ghost" data-load="${i}">Cargar</button><button class="icon-btn" data-del="${i}" aria-label="Borrar">×</button></td></tr>`; }).join('')}</tbody></table></div></div>` : '';
        $$('[data-load]', host).forEach((b) => b.onclick = () => { Object.assign(L, G[+b.dataset.load].palancas); S.save(); S.rerender(); });
        $$('[data-del]', host).forEach((b) => b.onclick = () => { G.splice(+b.dataset.del, 1); S.save(); paint(); });
      };
      paint(); atarAno(host);
      if (base0.length && base0.every((p) => p.elasticidad == null || p.elasticidad === '')) $('#mcProd', host).insertAdjacentHTML('beforebegin', '<p class="small muted" style="margin:0">Sin elasticidad apuntada: al mover el precio, las unidades no cambian. Apúntela en la tabla si la conoce.</p>');
      lv.forEach(([k]) => {
        const r = $('#lv_' + k, host), n = $('#lvn_' + k, host);
        const pinta = () => { const mn = +r.min, mx = +r.max; r.style.setProperty('--p', ((L[k] - mn) / (mx - mn)) * 100 + '%'); };
        r.oninput = () => { L[k] = +r.value; n.value = L[k]; pinta(); paint(); S.save(); };
        // La casilla admite valores fuera de la barra: la barra se amplía para incluirlos
        n.onchange = () => {
          let v = parseFloat(String(n.value).replace(',', '.')); if (!isFinite(v)) v = 0;
          v = Math.max(LV_MIN, Math.min(LV_MAX, v)); L[k] = v; n.value = v;
          if (v < +r.min) r.min = v; if (v > +r.max) r.max = v; r.value = v; pinta(); paint(); S.save();
        };
      });
      $('#lvSave', host).onclick = () => { C().escenariosGuardados.push({ nombre: $('#lvName', host).value || 'Estrategia ' + (C().escenariosGuardados.length + 1), palancas: Object.assign({}, L) }); S.save(); paint(); };
      $('#lvReset', host).onclick = () => { Object.keys(L).forEach((k) => { L[k] = 0; }); S.save(); S.rerender(); };
      S.etable($('#prodTable', host), {
        titulo: 'Productos y demanda', rows: C().productos, onChange: () => { S.save(); S.rerender(); }, nuevo: () => ({ nombre: '', unidades: 0, precio: 0, cv: 0, capacidad: 0, elasticidad: -1 }),
        cols: [{ k: 'nombre', l: 'Producto', type: 'text', syn: ['producto', 'articulo', 'referencia', 'familia'] }, { k: 'unidades', l: 'Demanda (uds/año)', type: 'num', syn: ['unidades', 'cantidad', 'demanda'] }, { k: 'precio', l: 'Precio medio', type: 'num', syn: ['precio', 'pvp', 'precio medio'] }, { k: 'cv', l: 'Coste variable unitario', type: 'num', syn: ['coste', 'coste unitario', 'coste variable'] }, { k: 'capacidad', l: 'Capacidad (uds/año)', type: 'num', syn: ['capacidad'] }, { k: 'elasticidad', l: 'Elasticidad precio', type: 'num', syn: ['elasticidad'] }].concat(conAno().length ? [{ k: 'ano', l: 'Año de venta', type: 'num' }, { k: 'meses', l: 'Meses (compra a venta)', type: 'num' }, { k: 'estado', l: 'Estado', type: 'text' }, { k: 'ventaReal', l: 'Venta registrada', type: 'num' }] : [], C().productos.some(tienePropio) ? [{ k: 'propio', l: 'Se queda la empresa (por unidad)', type: 'num' }] : [])
      });
    },
    kpis() { const M = mcModel(); if (M.nada) return [{ k: 'Margen de seguridad', v: '—', st: null, sinDato: true }]; return [{ k: 'Margen de seguridad', info: 'Margen de seguridad', v: M.A0.seguridad == null ? '—' : F.pct(M.A0.seguridad * 100), st: M.A0.seguridad == null ? 'stop' : M.A0.seguridad > 0.15 ? (M.previsto ? null : 'ok') : M.A0.seguridad > 0 ? 'warn' : 'stop' }, { k: 'Mejora de la estrategia', v: F.eur(M.A1.baii - M.A0.baii), st: !Object.values(C().palancas).some((v) => +v) ? null : M.A1.baii >= M.A0.baii ? 'ok' : 'warn' }]; },
    risks() { const M = mcModel(); const lim = M.est.filter((x) => x.limitado); return lim.length ? [S.mkRisk(`Capacidad al límite en ${lim.map((x) => x.nombre).join(', ')}`, 3, 3, 'La demanda supera la capacidad: subir precio en esas líneas o ampliar capacidad (ver simulador).')] : []; },
    findings() {
      const M = mcModel(); const out = [];
      M.actual.forEach((x) => { if (x.precio > 0 && (x.precio - x.cv) / x.precio < 0.2) out.push({ hallazgo: `${x.nombre} deja solo un ${F.pct(S.pct(x.precio - x.cv, x.precio))} de margen de contribución.`, accion: conAno().length ? `Revisar el precio de venta y el coste que falta por gastar en ${x.nombre}.` : 'Subir precio o rediseñar el coste; si no, limitarlo a pedidos que arrastren otros productos.', impactoEUR: x.ventas * 0.03, tipo: 'ebitda', plazo: 90 }); });
      return out;
    }
  });

  /* ---------- Pipeline comercial ---------- */
  // Las etapas de siempre o las propias de la empresa (C().etapas), y cualquier otra que traigan las filas
  const etapas = () => { const b = (C().etapas || []).length ? C().etapas : ['Contacto', 'Cualificada', 'Propuesta', 'Negociación', 'Ganada', 'Perdida']; const x = C().oportunidades.map((o) => o.etapa).filter((e) => e && !b.includes(e)); return Array.from(new Set(b.filter((e) => e !== 'Perdida' && e !== 'Ganada').concat(x, ['Ganada', 'Perdida']))); };
  const conProb = (o) => o.prob != null && o.prob !== '';
  S.register({
    id: 'comercial', nombre: 'Ventas en camino', grupo: 'Comercial',
    clave: 'comercial', datos: () => (S.state.comercial.oportunidades || []).some((o) => S.num(o.importe) > 0),
    render(host) {
      const O = C().oportunidades.filter((o) => o.etapa !== 'Perdida');
      const objetivo = S.num(C().objetivoAnual) || S.sim.empresa.ventas * (S.sim.empresa.crecimiento / 100 + 0.1);
      // Con etapas propias (operaciones de un año para otro) no se supone un objetivo: se pide
      const sinObj = ((C().etapas || []).length > 0 || S.real()) && !S.num(C().objetivoAnual), abiertas = O.filter((o) => o.etapa !== 'Ganada');
      const pipe = abiertas.reduce((a, o) => a + S.num(o.importe), 0), pond = abiertas.reduce((a, o) => a + S.num(o.importe) * S.num(o.prob) / 100, 0);
      const ganada = O.filter((o) => o.etapa === 'Ganada').reduce((a, o) => a + S.num(o.importe), 0);
      const porCom = {}; abiertas.forEach((o) => { porCom[o.comercial || 'Sin asignar'] = (porCom[o.comercial || 'Sin asignar'] || 0) + S.num(o.importe) * S.num(o.prob) / 100; });
      host.innerHTML = `${S.section('Ventas en camino (pipeline comercial)', 'Las oportunidades abiertas, su probabilidad y la previsión ponderada frente al objetivo de venta nueva del año.')}
        ${S.kpiTiles([
          { k: 'Ventas en curso', info: 'Ventas en curso', v: F.eur(pipe), d: `${abiertas.length} oportunidades` },
          { k: 'Previsión ponderada', info: 'Previsión ponderada', v: abiertas.length && !abiertas.some(conProb) ? '—' : F.eur(pond), d: abiertas.some((o) => !conProb(o)) ? `${abiertas.filter((o) => !conProb(o)).length} sin probabilidad apuntada: no cuentan` : '' },
          { k: 'Ganado', info: 'Ganado', v: F.eur(ganada) },
          { k: 'Cobertura del objetivo', info: 'Cobertura del objetivo', v: sinObj ? '—' : F.x(pipe / Math.max(1, objetivo - ganada)), st: sinObj ? null : pipe >= (objetivo - ganada) * 3 ? 'ok' : pipe >= (objetivo - ganada) * 1.5 ? 'warn' : 'stop', d: sinObj ? 'apunte abajo el objetivo anual' : `objetivo de venta nueva ${F.eur(objetivo)}; lo sano es 3×` }
        ])}
        <div class="row mt"><label class="small">Objetivo anual de venta nueva <input class="input" id="obj" style="width:130px" value="${C().objetivoAnual || ''}" placeholder="${sinObj ? '' : Math.round(objetivo)}"></label></div>
        <div class="kanban mt">${etapas().filter((e) => e !== 'Perdida' && (e !== 'Vendida al grupo' || O.some((o) => o.etapa === e))).map((e) => { const l = O.filter((o) => o.etapa === e); return `<div class="col"><h4>${e}</h4><b class="num">${F.eur(l.reduce((a, o) => a + S.num(o.importe), 0))}</b>${l.map((o) => `<p class="small">${esc(o.cliente)} · ${F.eur(o.importe)}${conProb(o) ? ` · ${o.prob} %` : ''}${A.vistaGrupo && A.vistaGrupo.activa() ? ' ' + A.vistaGrupo.chip(o) : ''}</p>`).join('')}</div>`; }).join('')}</div>
        <div class="glass pad mt stack"><h4>Previsión ponderada por comercial</h4><p class="small muted" style="margin:0">Solo oportunidades abiertas; lo ganado ya no es previsión.</p>${abiertas.some(conProb) ? S.hbars(Object.keys(porCom).map((k) => ({ n: k, v: porCom[k] })), F.eur) : '<p class="small muted" style="margin:0">Apunte la probabilidad de cada oportunidad para tener previsión.</p>'}</div>
        <div class="glass pad mt" id="opTable"></div>`;
      $('#obj', host).onchange = (e) => { C().objetivoAnual = S.num(e.target.value); S.save(); S.rerender(); };
      S.etable($('#opTable', host), {
        titulo: 'Oportunidades', rows: C().oportunidades, onChange: () => { S.save(); S.rerender(); }, nuevo: () => ({ cliente: '', importe: 0, etapa: etapas()[0], prob: 10, cierre: '', comercial: '' }),
        cols: [{ k: 'cliente', l: 'Cliente', type: 'text', syn: ['cliente', 'cuenta', 'empresa'] }, { k: 'importe', l: 'Importe', type: 'num', syn: ['importe', 'valor', 'amount'] }, { k: 'etapa', l: 'Etapa', type: 'select', opts: etapas() }, { k: 'prob', l: 'Probabilidad %', type: 'num', syn: ['probabilidad', 'prob'] }, { k: 'cierre', l: 'Cierre previsto', type: 'date', syn: ['cierre', 'fecha'] }, { k: 'comercial', l: 'Comercial', type: 'text', syn: ['comercial', 'vendedor', 'propietario'] }],
        dictar: (t) => { const v = A.docs.parseAmount(t); if (!isFinite(v)) return null; return { cliente: t.split(/\d/)[0].replace(/oportunidad( con| de)?/i, '').trim() || t, importe: v, etapa: 'Contacto', prob: S.real() ? null : 10, cierre: '', comercial: '' }; }
      });
    },
    kpis() { const O = C().oportunidades.filter((o) => !['Ganada', 'Perdida'].includes(o.etapa)); const p = O.reduce((a, o) => a + S.num(o.importe) * S.num(o.prob) / 100, 0); return [{ k: 'Previsión ponderada', info: 'Previsión ponderada', v: O.length && !O.some(conProb) ? '—' : F.eur(p) }]; },
    risks() { const O = C().oportunidades.filter((o) => !['Ganada', 'Perdida'].includes(o.etapa)); const pipe = O.reduce((a, o) => a + S.num(o.importe), 0); const inc = S.sim.inversion.incVentas / 100 * S.sim.empresa.ventas; return pipe < inc ? [S.mkRisk('Las ventas en curso no cubren la venta nueva que exige la inversión', 4, 4, `Hace falta ${F.eur(inc)} de venta nueva; las ventas en curso suman ${F.eur(pipe)}. Precomprometer clientes antes de invertir.`)] : []; }
  });

  /* ---------- Marketing ---------- */
  S.register({
    id: 'marketing', nombre: 'Marketing', grupo: 'Comercial',
    clave: 'comercial', datos: () => (S.state.comercial.canales || []).some((c) => S.num(c.inversion) > 0 || S.num(c.clientes) > 0),
    render(host) {
      const R = C().canales.map((c) => { const inv = S.num(c.inversion), cli = S.num(c.clientes); const cac = cli ? inv / cli : Infinity; const val = S.hay(c.ticket) && S.hay(c.margen), ltv = val && S.hay(c.recurrencia) ? S.num(c.ticket) * S.num(c.margen) / 100 * S.num(c.recurrencia) : null; return Object.assign({}, c, { cpl: S.num(c.leads) ? inv / S.num(c.leads) : 0, conv: S.pct(cli, S.num(c.leads)), cac, ltv, ratio: ltv == null ? null : cac ? ltv / cac : 0, roi: !val ? null : inv ? (cli * S.num(c.ticket) * S.num(c.margen) / 100 - inv) / inv : 0 }); });
      const inv = R.reduce((a, c) => a + S.num(c.inversion), 0), cli = R.reduce((a, c) => a + S.num(c.clientes), 0);
      const best = R.filter((c) => S.num(c.clientes) > 0 && c.ratio != null).sort((a, b) => b.ratio - a.ratio);
      host.innerHTML = `${S.section('Marketing', 'Lo que cuesta conseguir un cliente en cada canal (CAC) frente a lo que deja a lo largo de la relación (LTV). Por encima de 3 veces, el canal merece más presupuesto.')}
        ${S.kpiTiles([{ k: 'Inversión anual', info: 'Inversión anual', v: F.eur(inv) }, { k: 'Clientes nuevos', info: 'Clientes nuevos', v: F.num(cli) }, { k: 'Coste medio de captar un cliente (CAC)', v: F.eur(inv / Math.max(1, cli)), info: 'CAC y LTV' }, { k: 'Mejor canal', info: 'Mejor canal', v: best[0] ? best[0].canal : '—', d: best[0] ? `valor del cliente ÷ coste de captarlo: ${F.x(best[0].ratio)}` : 'faltan la venta media, el margen o los años de relación' }])}
        <div class="glass pad mt stack"><h4>Rendimiento por canal</h4><div class="table-wrap"><table><thead><tr><th>Canal</th><th>Coste por contacto</th><th>Conversión</th><th>CAC</th><th>LTV</th><th>LTV/CAC</th><th>ROI 1.er año</th></tr></thead><tbody>${R.map((c) => S.num(c.clientes) > 0 ? `<tr><td>${esc(c.canal)}</td><td>${F.eur(c.cpl)}</td><td>${F.pct(c.conv)}</td><td>${F.eur(c.cac)}</td><td>${S.eurO(c.ltv)}</td><td>${c.ratio == null ? '—' : `<span class="state st-${c.ratio >= 3 ? 'ok' : c.ratio >= 1.5 ? 'warn' : 'stop'}">${F.x(c.ratio)}</span>`}</td><td>${c.roi == null ? '—' : F.pct(c.roi * 100)}</td></tr>` : `<tr><td>${esc(c.canal)}</td><td>${F.eur(c.cpl)}</td><td>${F.pct(c.conv)}</td><td colspan="4" class="muted" style="text-align:center">sin clientes captados: CAC y retorno no se pueden medir</td></tr>`).join('')}</tbody></table></div>
        ${best.length > 1 ? `<p class="small">Reasignar un 20 % del presupuesto de <b>${esc(best[best.length - 1].canal)}</b> a <b>${esc(best[0].canal)}</b> aportaría unos ${F.num(Math.round(S.num(best[best.length - 1].inversion) * 0.2 / Math.max(1, best[0].cac)))} clientes más al año con el mismo gasto.</p>` : ''}</div>
        <div class="glass pad mt" id="chTable"></div>`;
      S.etable($('#chTable', host), {
        titulo: 'Canales', rows: C().canales, onChange: () => { S.save(); S.rerender(); }, nuevo: () => ({ canal: '', inversion: 0, leads: 0, oportunidades: 0, clientes: 0, ticket: 0, margen: S.sim.empresa.margen, recurrencia: 3 }),
        cols: [{ k: 'canal', l: 'Canal', type: 'text' }, { k: 'inversion', l: 'Inversión', type: 'num' }, { k: 'leads', l: 'Contactos', type: 'num', syn: ['leads'] }, { k: 'oportunidades', l: 'Oportunidades', type: 'num' }, { k: 'clientes', l: 'Clientes', type: 'num' }, { k: 'ticket', l: 'Venta media anual', type: 'num', syn: ['ticket'] }, { k: 'margen', l: 'Margen %', type: 'num' }, { k: 'recurrencia', l: 'Años de relación', type: 'num' }]
      });
    },
    kpis() { const c = C().canales; const inv = c.reduce((a, x) => a + S.num(x.inversion), 0), cl = c.reduce((a, x) => a + S.num(x.clientes), 0); return [{ k: 'Coste medio de captar un cliente (CAC)', v: F.eur(inv / Math.max(1, cl)) }]; },
    findings() { return C().canales.filter((c) => S.hay(c.ticket) && S.hay(c.margen) && S.hay(c.recurrencia)).filter((c) => { const cac = S.num(c.inversion) / Math.max(1, S.num(c.clientes)); const ltv = S.num(c.ticket) * S.num(c.margen) / 100 * S.num(c.recurrencia); return ltv / cac < 1.5; }).map((c) => ({ hallazgo: `El canal ${c.canal} no recupera lo que cuesta captar cada cliente.`, accion: 'Reducir o rediseñar el canal y mover el presupuesto al que mejor relación tiene entre valor del cliente y coste de captarlo (LTV/CAC).', impactoEUR: S.num(c.inversion) * 0.4, tipo: 'ebitda', plazo: 90 })); }
  });

  /* ---------- Expansión territorial ---------- */
  S.register({
    id: 'expansion', nombre: 'Expansión territorial', grupo: 'Estrategia',
    clave: 'comercial', datos: () => (S.state.comercial.zonas || []).some((z) => S.num(z.mercado) > 0),
    render(host) {
      const Z = C().zonas.map((z) => { const falta = !['cuota', 'margen', 'fijos', 'apertura'].every((k) => S.hay(z[k])), ventas = S.hay(z.cuota) ? S.num(z.mercado) * S.num(z.cuota) / 100 : null; const ebitda = falta ? null : ventas * S.num(z.margen) / 100 - S.num(z.fijos); const pay = ebitda > 0 ? S.num(z.apertura) / ebitda + S.num(z.rampa) / 24 : Infinity; const score = Math.max(0, Math.min(100, (ebitda > 0 ? 40 : 0) + Math.max(0, 30 - (isFinite(pay) ? pay * 6 : 30)) + (5 - S.num(z.competencia)) * 6)); return Object.assign({}, z, { ventas, ebitda, pay, falta, score: falta || !S.hay(z.competencia) ? null : score }); }).sort((a, b) => b.score - a.score);
      host.innerHTML = `${S.section('Expansión territorial', 'Compara zonas candidatas por mercado, cuota alcanzable, competencia, inversión de apertura y recuperación. La mejor puede enviarla al simulador para comprobar si la empresa la soporta sin romper la tesorería.')}
        <div class="glass pad stack"><h4>Ranking de zonas</h4><div class="table-wrap"><table><thead><tr><th>#</th><th>Zona</th><th>Ventas objetivo</th><th>Beneficio anual (EBITDA)</th><th>Recuperación</th><th>Competencia</th><th>Atractivo</th><th></th></tr></thead><tbody>${Z.map((z, i) => `<tr><td>${i + 1}</td><td>${esc(z.zona)}</td><td>${S.eurO(z.ventas)}</td><td style="color:${z.ebitda < 0 ? 'var(--stop)' : 'inherit'}">${S.eurO(z.ebitda)}</td><td>${z.falta ? '—' : isFinite(z.pay) ? F.months(z.pay * 12) : 'No recupera'}</td><td>${S.hay(z.competencia) ? z.competencia + '/5' : '—'}</td><td>${z.score == null ? 'Faltan datos' : `<span class="state st-${z.score >= 60 ? 'ok' : z.score >= 35 ? 'warn' : 'stop'}">${Math.round(z.score)}</span>`}</td><td><button class="btn ghost" data-sim="${i}" ${z.falta ? 'disabled' : ''}>Probar en el simulador</button></td></tr>`).join('')}</tbody></table></div><p class="small" id="exMsg"></p></div>
        <div class="glass pad mt" id="zTable"></div>`;
      $$('[data-sim]', host).forEach((b) => b.onclick = () => {
        const z = Z[+b.dataset.sim], inv = S.sim.inversion;
        inv.importe = S.num(z.apertura); inv.incVentas = Math.round(S.pct(z.ventas, S.sim.empresa.ventas)); inv.fijosNuevos = S.num(z.fijos); inv.rampa = S.num(z.rampa); inv.margenNuevo = S.num(z.margen);
        S.sim.proyecto = 'Apertura en ' + z.zona; S.saveSim();
        const r = S.analysis('base'), p = S.analysis('pesimista');
        $('#exMsg', host).innerHTML = `Simulador actualizado con <b>${esc(z.zona)}</b>: veredicto «${r.verdict.titulo}», liquidez mínima ${F.eur(r.cajaRef)} (pesimista ${F.eur(p.cajaRef)}). <a href="app.html" style="color:var(--gold)">Abrir el simulador</a>`;
      });
      S.etable($('#zTable', host), {
        titulo: 'Zonas candidatas', rows: C().zonas, onChange: () => { S.save(); S.rerender(); }, nuevo: () => ({ zona: '', mercado: 0, cuota: 3, competencia: 3, apertura: 0, fijos: 0, margen: S.sim.empresa.margen, rampa: 12 }),
        cols: [{ k: 'zona', l: 'Zona', type: 'text' }, { k: 'mercado', l: 'Mercado (€/año)', type: 'num' }, { k: 'cuota', l: 'Cuota alcanzable %', type: 'num' }, { k: 'competencia', l: 'Competencia 1-5', type: 'num' }, { k: 'apertura', l: 'Inversión de apertura', type: 'num' }, { k: 'fijos', l: 'Fijos anuales', type: 'num' }, { k: 'margen', l: 'Margen %', type: 'num' }, { k: 'rampa', l: 'Meses de rampa', type: 'num' }]
      });
    },
    kpis() { const z = C().zonas.filter((x) => ['cuota', 'margen', 'fijos'].every((k) => S.hay(x[k]))).map((x) => S.num(x.mercado) * S.num(x.cuota) / 100 * S.num(x.margen) / 100 - S.num(x.fijos)); return [{ k: 'Zonas rentables', v: `${z.filter((v) => v > 0).length} de ${z.length}` }]; },
    risks() { return C().zonas.filter((x) => S.num(x.competencia) >= 5).map((x) => S.mkRisk(`Competencia muy intensa en ${x.zona}`, 3, 3, 'Entrar con una propuesta diferenciada o por un socio local.')); }
  });
})();
