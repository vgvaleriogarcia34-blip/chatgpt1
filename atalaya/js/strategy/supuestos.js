/* Atalaya · Valores que puso Atalaya, no un documento
   Las versiones anteriores rellenaban lo que un listado no traía (coste con el margen medio, 60 días de plazo, 25 €/hora…).
   Ya no se hace, pero esas cifras siguen guardadas en las empresas que importaron antes. Aquí se reconocen por su forma
   exacta, se dice en el módulo que las usa y la persona decide: dejarlas sin dato (se puede deshacer) o confirmarlas.
   No se borra nada sin su clic. S.supuestos = { buscar(mod?), quitar(claves), confirmar(claves), deshacer(), pintar(panel, mod) } */
(function () {
  const A = window.Atalaya, S = A.strat, { $, esc } = S;
  const n = S.num, hay = S.hay, st = () => S.state || {};
  const L = (o, k) => (o && !o.ejemplo && Array.isArray(o[k]) ? o[k] : []);
  const cerca = (a, b, t) => Math.abs(a - b) <= t;
  const margen = () => n(S.sim && S.sim.empresa && S.sim.empresa.margen) || 35;
  // Filas cuyo coste sale de aplicar el mismo porcentaje a la venta: nadie tiene exactamente el mismo margen en todas
  const mismoMargen = (filas, base, coste, tol) => {
    const F = filas.filter((x) => n(x[base]) > 0 && n(x[coste]) > 0); if (F.length < 3) return [];
    const mayor = F.reduce((a, x) => (n(x[base]) > n(a[base]) ? x : a));
    let mejor = []; [1 - margen() / 100, 0.65, n(mayor[coste]) / n(mayor[base])].forEach((r) => { const m = F.filter((x) => cerca(n(x[coste]), n(x[base]) * r, tol)); if (m.length > mejor.length) mejor = m; });
    return mejor.length >= 3 && mejor.length >= F.length * 0.6 ? mejor : [];
  };
  const todos = (filas, k, vs) => { const F = filas.filter((x) => hay(x[k])); return F.length >= 3 && vs.some((v) => v > 0 && F.every((x) => n(x[k]) === v)) ? F : []; };
  const PR = { Contacto: 10, Cualificada: 25, Propuesta: 45, 'Negociación': 70 };
  const e = () => (S.sim && S.sim.empresa) || {};
  // Cada regla: dónde está, qué módulos lo usan, qué campos pone a «sin dato» y cómo se reconoce
  const REGLAS = [
    { k: 'cli-coste', mods: ['ventas'], q: 'el coste de los clientes, calculado con el margen medio', l: () => L(st().comercial, 'clientes'), c: ['costeVariable'], f: (l) => mismoMargen(l, 'ventas', 'costeVariable', 0.6) },
    { k: 'cli-dias', mods: ['ventas', 'cobros'], q: 'los días de cobro de los clientes, iguales para todos', l: () => L(st().comercial, 'clientes'), c: ['dias'], f: (l) => todos(l, 'dias', [60, n(e().dso)]) },
    { k: 'prod-coste', mods: ['ventas', 'margen'], q: 'el coste de los productos, calculado con el margen medio', l: () => L(st().comercial, 'productos'), c: ['cv'], f: (l) => mismoMargen(l.filter((p) => p.base !== 'previsto'), 'precio', 'cv', 0.011) },
    { k: 'prod-cap', mods: ['margen'], q: 'la capacidad de cada producto (lo vendido más un 25 %) y cuánto cae la venta si sube el precio', l: () => L(st().comercial, 'productos'), c: ['capacidad', 'elasticidad'], f: (l) => l.filter((p) => n(p.unidades) > 0 && n(p.elasticidad) === -1 && n(p.capacidad) === Math.round(n(p.unidades) * 1.25)) },
    { k: 'prov', mods: ['compras'], q: 'la criticidad, las alternativas, la calidad y la puntualidad de los proveedores', l: () => L(st().compras, 'proveedores'), c: ['alternativas', 'criticidad', 'calidad', 'puntualidad'], f: (l) => l.filter((p) => n(p.calidad) === 4 && n(p.puntualidad) === 95 && ((n(p.alternativas) === 2 && n(p.criticidad) === 3) || (n(p.alternativas) === 5 && n(p.criticidad) === 1))) },
    { k: 'prov-plazo', mods: ['compras'], q: 'el plazo de pago de los proveedores, igual para todos', l: () => L(st().compras, 'proveedores'), c: ['plazo'], f: (l) => todos(l, 'plazo', [60, n(e().dpo)]) },
    { k: 'per-coste', mods: ['personas'], q: 'un coste de 30.000 € por persona', l: () => L(st().personas, 'areas'), c: ['coste'], f: (l) => l.filter((x) => n(x.coste) === 30000) },
    { k: 'per-ind', mods: ['personas'], q: 'el absentismo, la rotación y las horas de formación', l: () => L(st().personas, 'areas'), c: ['absentismo', 'rotacion', 'formacion'], f: (l) => l.filter((x) => n(x.absentismo) === 3 && n(x.rotacion) === 10 && n(x.formacion) === 10) },
    { k: 'hora', mods: ['tiempos', 'lean'], q: 'un coste de 25 € por hora de cada persona', l: () => L(st().tiempos, 'personas'), c: ['costeHora'], f: (l) => l.filter((x) => n(x.costeHora) === 25) },
    { k: 'canales', mods: ['marketing'], q: 'la venta media de 10.000 €, el margen y los 3 años de relación de cada canal', l: () => L(st().comercial, 'canales'), c: ['ticket', 'margen', 'recurrencia'], f: (l) => l.filter((x) => n(x.ticket) === 10000 && n(x.recurrencia) === 3) },
    { k: 'prob', mods: ['comercial'], q: 'la probabilidad de cada oportunidad, puesta según su etapa', l: () => L(st().comercial, 'oportunidades'), c: ['prob'], f: (l) => { const F = l.filter((o) => o.etapa in PR && hay(o.prob)); return F.length >= 3 && F.every((o) => n(o.prob) === PR[o.etapa]) ? F : []; } }
  ];
  const caja = () => { const s = st(); if (!s.supuestos || typeof s.supuestos !== 'object') s.supuestos = { ok: {}, previo: null }; if (!s.supuestos.ok) s.supuestos.ok = {}; return s.supuestos; };
  const vale = () => S.real() && !(A.vistaGrupo && A.vistaGrupo.activa && A.vistaGrupo.activa());
  const nombre = (x) => String(x.nombre || x.cliente || x.canal || x.area || '').trim();
  const buscar = (mod) => {
    if (!vale()) return []; const ok = (st().supuestos && st().supuestos.ok) || {};
    return REGLAS.filter((r) => !ok[r.k] && (!mod || r.mods.includes(mod))).map((r) => { let f = []; try { f = r.f(r.l()); } catch (x) { f = []; } return { k: r.k, q: r.q, mods: r.mods, n: f.length, filas: f, campos: r.c }; }).filter((x) => x.n);
  };
  const quitar = (claves) => {
    const previo = {}; let k = 0;
    buscar().filter((x) => claves.includes(x.k)).forEach((x) => { const l = REGLAS.find((r) => r.k === x.k).l(); previo[x.k] = x.filas.map((f) => { const v = {}; x.campos.forEach((c) => { v[c] = f[c]; f[c] = null; }); k++; return { i: l.indexOf(f), n: nombre(f), v }; }); });
    if (k) { caja().previo = previo; S.save(); } return k;
  };
  const confirmar = (claves) => { const c = caja(); claves.forEach((k) => { c.ok[k] = new Date().toISOString().slice(0, 10); }); S.save(); };
  // Recupera solo lo que sigue sin dato en la misma fila: lo que la persona haya escrito después no se pisa
  const deshacer = () => {
    const c = caja(); let k = 0;
    Object.keys(c.previo || {}).forEach((key) => { const r = REGLAS.find((x) => x.k === key); if (!r) return; const l = r.l(); c.previo[key].forEach((p) => { const f = l[p.i] && nombre(l[p.i]) === p.n ? l[p.i] : l.find((x) => nombre(x) === p.n); if (f) Object.keys(p.v).forEach((q) => { if (!hay(f[q])) { f[q] = p.v[q]; k++; } }); }); });
    c.previo = null; S.save(); return k;
  };
  const pintar = (panel, mod) => {
    if (!vale()) return; const l = buscar(mod), prev = (st().supuestos || {}).previo, aqui = prev && Object.keys(prev).some((k) => (REGLAS.find((r) => r.k === k) || { mods: [] }).mods.includes(mod));
    if (!l.length && !aqui) return;
    const h = l.length ? `<div class="alert warn st-supuestos" id="stSup"><b>Hay valores que puso Atalaya, no un documento.</b> Una versión anterior los rellenó al subir un listado que no los traía:<ul>${l.map((x) => `<li>${esc(x.q.charAt(0).toUpperCase() + x.q.slice(1))} (${x.n} fila${x.n > 1 ? 's' : ''}).</li>`).join('')}</ul><div class="row"><button class="btn" id="stSupNo">Dejarlos sin dato</button><button class="btn ghost" id="stSupSi">Son correctos</button></div></div>`
      : '<div class="alert info st-supuestos" id="stSup">Los valores que había puesto Atalaya están ahora sin dato. <button class="btn ghost" id="stSupUndo">Deshacer</button></div>';
    const cab = panel.querySelector('.st-head'); if (cab) cab.insertAdjacentHTML('afterend', h); else panel.insertAdjacentHTML('afterbegin', h);
    const ks = l.map((x) => x.k), pon = (id, f) => { const b = $('#' + id, panel); if (b) b.onclick = () => { f(); S.rerender(); }; };
    pon('stSupNo', () => quitar(ks)); pon('stSupSi', () => confirmar(ks)); pon('stSupUndo', deshacer);
  };
  S.supuestos = { buscar, quitar, confirmar, deshacer, pintar };
})();
