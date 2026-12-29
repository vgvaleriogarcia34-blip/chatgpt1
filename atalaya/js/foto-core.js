/* Atalaya 360° · La foto · cálculo (sin pantalla y sin IA)
   Dónde está la empresa o el grupo, en el orden en que se trabaja: proteger a la familia, liquidez, rentabilidad y crecimiento.
   Cada pilar se apoya en HECHOS. Un hecho tiene su sociedad, su estado, qué hacer y su prueba (documento y página). Reglas:
   · Las cifras son las de las cuentas oficiales de cada sociedad (mapa societario); si no las hay, las de un archivo de cuentas
     subido, con su nombre y su fecha. Nunca del simulador ni escritas a mano (js/foto-datos.js).
     Solo el último ejercicio cerrado y completo. Un importe con el signo cambiado no se interpreta: ese hecho no sale.
   · El estado de un pilar es el de su peor sociedad, con su nombre. Nunca una media: taparía a la que va mal.
   · Lo que no se sabe se dice y se pregunta. No es un problema ni un acierto.
   · Una respuesta es «declarada»: se enseña con quién lo dijo y nunca pone nada en verde. Lo que prueba es el documento.
   · Con la liquidez en rojo, el crecimiento espera: no se financia crecer sin poder pagar.
   Umbrales (F.UMBRAL): causa de disolución, patrimonio neto por debajo de la mitad del capital (art. 363.1.e LSC, a validar con la
   asesoría); lo que se cobra pronto frente a lo que se paga pronto, 1 y 0,7; caja, un mes y medio mes de gastos; deuda sobre
   activo, 75 % y 90 %; beneficio del negocio sobre ventas, 5 % y 0 %.
   Riesgos del mapa: 85 o más, inminente (rojo); de 50 a 84, de 30 a 90 días (ámbar); el resto, menor. A qué pilar va cada uno lo
   decide su título (F.pilarDe), no la IA.
   A.foto.construir({ sociedades, cuentas, riesgos, faltantes, respuestas, solo }) → { pilares, primero, preguntas, sinCuentas, … } */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const F = (A.foto = A.foto || {});
  const num = (v) => (v === '' || v == null || !isFinite(+v) ? null : +v), pos = (v) => (num(v) == null || num(v) < 0 ? null : num(v)), abs = (v) => (num(v) == null ? null : Math.abs(num(v)));
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const dec = (x, d) => { const p = Math.pow(10, d == null ? 1 : d); return String(Math.round(x * p) / p).replace('.', ','); };
  const miles = (x) => Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  F.eur = (x) => (x < 0 ? '−' : '') + (Math.abs(x) >= 1e6 ? dec(Math.abs(x) / 1e6, 2) + ' M€' : miles(x) + ' €');
  const eur = F.eur, pct = (x) => dec(x, 1) + ' %';
  F.VER = 'f1';
  F.PILARES = [
    { k: 'familia', n: 'Proteger a la familia', q: '¿Está a salvo el patrimonio de la familia?', nd: 'Falta el mapa societario con sus escrituras y las cuentas de cada sociedad.' },
    { k: 'liquidez', n: 'Liquidez', q: '¿Puede pagar lo que vence?', nd: 'Faltan las cuentas del último ejercicio.' },
    { k: 'rentabilidad', n: 'Rentabilidad', q: '¿Gana dinero con lo que hace?', nd: 'Faltan las cuentas del último ejercicio.' },
    { k: 'crecimiento', n: 'Crecimiento', q: '¿Puede crecer sin ponerse en peligro?', nd: 'Hacen falta dos ejercicios de cuentas para saberlo.' }
  ];
  F.UMBRAL = { cobraPaga: [1, 0.7], mesesCaja: [1, 0.5], deudaActivo: [0.75, 0.9], margen: [5, 0], existencias: 2 };
  // El título sin el nombre de la sociedad delante: ya se enseña aparte
  F.corta = (h) => { const m = /^([^:]{2,40}):\s+(.+)$/.exec(h.t || ''), W = norm(h.socN).split(/[^a-z0-9]+/).filter((w) => w.length > 2); return m && W.length && W.some((w) => norm(m[1]).includes(w)) ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : h.t; };
  const ORD = { stop: 0, warn: 1, ok: 2, nd: 3 };

  /* A qué pilar va un riesgo del mapa: por lo que dice su título. Lo que no es de dinero protege (o no) a la familia */
  F.pilarDe = (r) => {
    const t = norm(`${r.titulo || ''} ${r.area || ''} ${r.tema || ''}`);
    if (/lineas? de (corto|credito)|poliza|\bpool\b|tesoreria|confirming|aplazamient|aplazad|deudas? a largo|\bvencid|impag|liquidez|solvencia|embargo|refinanci/.test(t)) return 'liquidez';
    if (/margen|rentabilidad|perdidas de explotacion|sueldos|sobrecoste|presupuesto/.test(t)) return 'rentabilidad';
    if (/salto de escala|crecimiento|expansion/.test(t)) return 'crecimiento';
    return 'familia';
  };
  const pesoR = (r) => (r.clase === 'revisar' ? 0 : r.peso != null ? +r.peso : Math.min(100, ({ rojo: 70, ambar: 45, verde: 20 }[r.nivel] || 30) + (r.alcance === 'grupo' ? 10 : 0)));

  /* Un ejercicio con los mismos nombres venga de donde venga. fuente: de qué documento sale */
  // El balance con el signo que trae el documento: solo para saber cuánto ha cambiado cada saldo de un cierre a otro (js/conjunto-core.js)
  const saldos = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, num(o[k])]));
  F.deMapa = (c) => ({ anio: +c.ejercicio, ventas: num(c.cifra_negocios), resultado: num(c.resultado_neto) != null ? num(c.resultado_neto) : num(c.resultado), ebitda: num(c.resultado_explotacion) == null ? null : num(c.resultado_explotacion) + (abs(c.amortizacion) || 0), patrimonio: num(c.patrimonio_neto), capital: pos(c.capital), activo: pos(c.activo_total), caja: pos(c.tesoreria), cobrar: pos(c.deudores), existencias: pos(c.existencias), deudaCP: pos(c.deudas_cp), pagar: pos(c.acreedores), deudaLP: pos(c.deudas_lp), grupo: num(c.deudas_grupo), gastos: abs(c.gastos_personal) == null && abs(c.otros_gastos) == null ? null : (abs(c.gastos_personal) || 0) + (abs(c.otros_gastos) || 0), impuesto: num(c.resultado_antes_impuestos) == null || num(c.resultado_neto) == null ? null : num(c.resultado_antes_impuestos) - num(c.resultado_neto), saldos: saldos({ caja: c.tesoreria, cobrar: c.deudores, existencias: c.existencias, fijo: c.activo_no_corriente, pagar: c.acreedores, deudaCP: c.deudas_cp, deudaLP: c.deudas_lp, grupo: c.deudas_grupo }), amortizacion: abs(c.amortizacion), fijo: pos(c.activo_no_corriente), personal: abs(c.gastos_personal), otros: abs(c.otros_gastos), compras: abs(c.aprovisionamientos), fuente: c.fuente || `Cuentas ${c.ejercicio}`, drive: c.drive || '', oficial: true });
  F.deArchivo = (h) => ((h && h.anios) || []).filter((a) => a.doc && !a.doc.mano && a.doc.nombre).map((a) => ({ anio: +a.anio, ventas: num(a.ventas), resultado: num(a.beneficio), ebitda: num(a.ebitda) != null ? num(a.ebitda) : num(a.ventas) == null || num(a.costeVentas) == null ? null : num(a.ventas) - num(a.costeVentas) - (num(a.personal) || 0) - (num(a.otrosGastos) || 0), patrimonio: num(a.patrimonioNeto) != null ? num(a.patrimonioNeto) : num(a.patrimonio), capital: pos(a.capital), activo: pos(a.activoTotal), caja: pos(a.tesoreria), cobrar: pos(a.clientes), existencias: pos(a.existencias), deudaCP: pos(a.deudaCP), pagar: pos(a.proveedores), deudaLP: pos(a.deudaLP), grupo: null, gastos: num(a.personal) == null && num(a.otrosGastos) == null ? null : (num(a.personal) || 0) + (num(a.otrosGastos) || 0), impuesto: num(a.impuestos), amortizacion: abs(a.amortizacion), fijo: pos(a.inmovilizado), personal: num(a.personal), otros: num(a.otrosGastos), compras: abs(a.costeVentas), fuente: `${a.doc.nombre}${a.doc.fecha ? `, subido el ${String(a.doc.fecha).slice(0, 10).split('-').reverse().join('/')}` : ''}`, oficial: false }));
  const completo = (c) => { if (c.estado === 'provisional') return false; if (c.desde && c.hasta) return (Date.parse(c.hasta) - Date.parse(c.desde)) / 864e5 >= 330; return !(c.hasta && !/-12-31$/.test(c.hasta)); };
  const prueba = (r) => { const e = r.ev || {}; return { txt: r.fuente || e.nombre || '', pagina: e.pagina || null, drive: e.drive || '', href: 'mapa.html#riesgos' }; };

  /* Hechos de las cuentas de una sociedad. L: sus ejercicios, del más antiguo al último */
  function deCuentas(s, L, hay) {
    const o = [], u = L[L.length - 1], a = L.length > 1 ? L[L.length - 2] : null, U = F.UMBRAL, y = u.anio;
    const add = (pilar, k, st, peso, t, d, hacer) => o.push({ id: `cta.${s.id}.${k}`, pilar, soc: s.id, socN: s.n, st, peso, t, d, hacer: hacer || '', prueba: { txt: u.fuente, drive: u.drive || '', fecha: `cierre de ${y}`, href: 'mapa.html#cuentas' }, anio: y });
    const deuda = (u.deudaCP || 0) + (u.deudaLP || 0) + Math.max(0, u.grupo || 0) + (u.pagar || 0);
    // Familia: la ley obliga a actuar cuando el patrimonio neto baja de la mitad del capital; el administrador responde si no lo hace
    if (u.patrimonio != null && u.capital && !hay(/disoluci|mitad del capital|patrimonio neto/)) {
      if (u.patrimonio < u.capital / 2) add('familia', 'disolucion', 'stop', 90, 'El patrimonio neto está por debajo de la mitad del capital', `A cierre de ${y} es de ${eur(u.patrimonio)} y la mitad del capital son ${eur(u.capital / 2)}. Es causa de disolución y, si no se actúa, quien administra puede responder de las deudas posteriores.`, 'Reunir junta para reponer el patrimonio (aportación de socios, préstamo participativo o ajuste del capital). A validar con la asesoría.');
      else add('familia', 'disolucion', 'ok', 40, 'El patrimonio neto cubre el capital', `${eur(u.patrimonio)} a cierre de ${y}, con un capital de ${eur(u.capital)}.`);
    }
    if (u.caja != null && u.cobrar != null && u.deudaCP != null && u.pagar != null && u.deudaCP + u.pagar > 0) {
      const r = (u.caja + u.cobrar) / (u.deudaCP + u.pagar), st = r >= U.cobraPaga[0] ? 'ok' : r >= U.cobraPaga[1] ? 'warn' : 'stop';
      add('liquidez', 'corto', st, 80, st === 'ok' ? 'Lo que se cobra pronto cubre lo que se paga pronto' : 'Lo que se cobra pronto no cubre lo que se paga pronto', `A cierre de ${y} hay ${eur(u.caja + u.cobrar)} entre caja y cobros pendientes para ${eur(u.deudaCP + u.pagar)} de pagos a corto plazo: ${dec(r, 2)} € por cada euro que vence.`, st === 'ok' ? '' : 'Previsión de caja a 13 semanas y calendario de cobros y pagos antes de comprometer nada nuevo.');
    }
    if (u.caja != null && u.gastos > 0) {
      const m = u.caja / (u.gastos / 12), st = m >= U.mesesCaja[0] ? 'ok' : m >= U.mesesCaja[1] ? 'warn' : 'stop';
      add('liquidez', 'caja', st, 70, st === 'ok' ? 'La caja cubre al menos un mes de gastos' : 'La caja no llega a un mes de gastos', `${eur(u.caja)} a cierre de ${y}, para unos gastos de personal y estructura de ${eur(u.gastos / 12)} al mes: ${dec(m)} meses.`, st === 'ok' ? '' : 'Fijar una caja mínima de un mes de gastos y no bajar de ella.');
    }
    if (u.activo && deuda > 0 && !hay(/deudas? a largo/)) {
      const r = deuda / u.activo, st = r <= U.deudaActivo[0] ? 'ok' : r <= U.deudaActivo[1] ? 'warn' : 'stop';
      add('liquidez', 'deuda', st, 75, st === 'ok' ? 'La deuda está contenida' : 'Casi todo lo que tiene está financiado con dinero de otros'.replace('Casi todo', st === 'stop' ? 'Casi todo' : 'La mayor parte de'), `Debe ${eur(deuda)} y tiene ${eur(u.activo)} en total: el ${pct(r * 100)}.`, st === 'ok' ? '' : 'Lista de deudas con acreedor, importe y fecha de devolución, y qué venta o cobro paga cada una.');
    }
    if (u.ventas > 0 && u.ebitda != null) {
      const m = u.ebitda / u.ventas * 100, st = m < U.margen[1] ? 'stop' : m < U.margen[0] ? 'warn' : 'ok';
      add('rentabilidad', 'margen', st, 80, st === 'stop' ? 'Pierde dinero con su actividad' : st === 'warn' ? 'Gana muy poco por lo que vende' : 'Gana dinero con su actividad', `En ${y} vendió ${eur(u.ventas)} y su negocio dejó ${eur(u.ebitda)} antes de intereses, impuestos y amortización: el ${pct(m)}.`, st === 'ok' ? '' : 'Ver qué deja cada venta después de todos sus costes y decidir qué se sube, qué se recorta y qué se deja de hacer.');
    } else if (u.ventas === 0 && u.resultado != null && u.resultado < 0) add('rentabilidad', 'margen', 'warn', 50, 'No vende y tiene gastos', `En ${y} no tuvo ventas y perdió ${eur(-u.resultado)}.`, 'Decidir para qué se mantiene la sociedad y quién paga sus gastos.');
    if (a && a.anio === y - 1 && a.resultado != null && u.resultado != null && a.resultado > 0 && u.resultado < a.resultado * 0.8 && u.resultado >= 0) add('rentabilidad', 'baja', 'warn', 55, 'El beneficio baja', `De ${eur(a.resultado)} en ${a.anio} a ${eur(u.resultado)} en ${y}.`, 'Encontrar qué ha cambiado entre los dos años: precio, coste o gasto fijo.');
    if (a && a.anio === y - 1 && a.ventas > 0 && u.ventas != null) {
      const g = (u.ventas / a.ventas - 1) * 100, pr = u.patrimonio != null && u.activo ? u.patrimonio / u.activo * 100 : null, sinColchon = g > 25 && pr != null && pr < 10, st = g <= -10 || sinColchon ? 'warn' : 'ok';
      if (!sinColchon || !hay(/salto de escala/)) add('crecimiento', 'ventas', st, 60, g <= -10 ? 'Las ventas bajan' : sinColchon ? 'Crece casi sin dinero propio' : g >= 5 ? 'Las ventas suben' : 'Las ventas se mantienen', `De ${eur(a.ventas)} en ${a.anio} a ${eur(u.ventas)} en ${y} (${g >= 0 ? '+' : '−'}${pct(Math.abs(g))}).${sinColchon ? ` De cada 100 € que tiene, solo ${dec(pr)} son propios: una venta que se retrase se nota enseguida.` : ''}`, st === 'ok' ? '' : g <= -10 ? 'Ver si han bajado los clientes, el precio o el número de operaciones.' : 'Poner un tope a lo que se compra o se empieza a la vez, según el dinero propio.');
    }
    if (u.existencias > 0 && u.ventas > 0 && u.existencias / u.ventas > U.existencias) add('crecimiento', 'existencias', 'warn', 58, 'Tiene mucho por vender para lo que vende', `${eur(u.existencias)} en existencias e inmuebles a su coste, con ventas de ${eur(u.ventas)} en ${y}: ${dec(u.existencias / u.ventas)} años de ventas.`, 'Calendario de ventas realista por inmueble y no comprar más hasta cumplirlo.');
    return o;
  }

  /* ---------- Preguntas: lo que los papeles no dicen, en el orden de los pilares ----------
     tipo: 'opciones' | 'importe' | 'texto'. quien: a quién hay que preguntar */
  const SNN = ['Sí', 'No', 'No lo sé'];
  function preguntar(S, ult, H, falt, multi) {
    const Q = [], de = (s) => (multi ? ` de ${s.n}` : ''), add = (q) => Q.push(q);
    const conDeuda = S.filter((s) => ult[s.id] && (ult[s.id].deudaLP > 0 || ult[s.id].deudaCP > 0)).sort((a, b) => ((ult[b.id].deudaLP || 0) + (ult[b.id].deudaCP || 0)) - ((ult[a.id].deudaLP || 0) + (ult[a.id].deudaCP || 0)));
    if (conDeuda.length) add({ id: 'avales', pilar: 'familia', soc: '', t: '¿Ha avalado alguien de la familia deudas de la empresa con su patrimonio personal?', porque: 'Con un aval personal, la casa y los ahorros responden aunque la deuda sea de la sociedad.', quien: 'La familia', tipo: 'opciones', op: SNN, detalle: 'Quién y qué deudas', malo: 'Sí', st: 'stop', dice: 'Hay avales personales de la familia', hacer: 'Pedir la relación de avales y negociar que se cancelen o se limiten al renovar cada deuda.' });
    H.filter((h) => h.pilar === 'familia' && h.st === 'stop' && /patrimonio neto|disoluci/i.test(h.t)).slice(0, 3).forEach((h) => add({ id: `disolucion.${h.soc}`, pilar: 'familia', soc: h.soc, t: `¿Se ha tomado ya alguna medida para reponer el patrimonio${multi ? ` de ${h.socN}` : ''}?`, porque: 'La ley da un plazo de dos meses desde que se conoce. Un acuerdo ya firmado cambia la urgencia.', quien: 'Asesoría', tipo: 'opciones', op: SNN, detalle: 'Qué se acordó y cuándo', malo: 'No', st: 'stop', dice: 'No se ha tomado ninguna medida sobre el patrimonio', hacer: h.hacer }));
    conDeuda.filter((s) => ult[s.id].deudaLP > 0).slice(0, 3).forEach((s) => add({ id: `vencimientos.${s.id}`, pilar: 'liquidez', soc: s.id, t: `¿En qué fechas hay que devolver los ${eur(ult[s.id].deudaLP)} de deuda a largo plazo${de(s)}?`, porque: 'Las cuentas dicen cuánto se debe, no cuándo. Sin fechas no se sabe si se llega.', quien: 'Administración', tipo: 'texto', ej: 'Por ejemplo: 2,5 M€ en junio de 2027 a inversores y 400.000 € en 2028 al banco' }));
    S.filter((s) => ult[s.id] && ult[s.id].caja != null && (ult[s.id].ventas > 0 || ult[s.id].deudaLP > 0)).sort((a, b) => (ult[b.id].ventas || 0) - (ult[a.id].ventas || 0)).slice(0, 2).forEach((s) => add({ id: `cajahoy.${s.id}`, pilar: 'liquidez', soc: s.id, t: `¿Cuánto dinero hay hoy en los bancos${de(s)}?`, porque: `La última cifra es la del cierre de ${ult[s.id].anio}.`, quien: 'Administración', tipo: 'importe' }));
    S.filter((s) => ult[s.id] && Math.abs(ult[s.id].grupo || 0) > 1000).slice(0, 2).forEach((s) => add({ id: `intragrupo.${s.id}`, pilar: 'familia', soc: s.id, t: `¿Están por escrito, con interés y plazo, los préstamos entre ${s.n} y las demás sociedades?`, porque: 'Sin contrato, Hacienda puede ajustar el interés y, si una sociedad cae, la otra tarda en cobrar.', quien: 'Asesoría', tipo: 'opciones', op: SNN, malo: 'No', st: 'warn', dice: 'Los préstamos con el grupo no están por escrito', hacer: 'Firmar un contrato por cada préstamo entre sociedades, con interés de mercado. A validar con la asesoría.' }));
    if (multi) S.filter((s) => !ult[s.id]).slice(0, 8).forEach((s) => add({ id: `actividad.${s.id}`, pilar: 'rentabilidad', soc: s.id, t: `No hay cuentas de ${s.n}. ¿Tiene actividad?`, porque: 'Si está parada, no hacen falta más papeles. Si trabaja, faltan sus cuentas y puede cambiar la foto.', quien: 'Administración', tipo: 'opciones', op: ['Sí, trabaja', 'Está parada', 'No lo sé'] }));
    // Documentos que el mapa ya sabe que faltan: los tres más importantes, agrupados
    const alta = falt.filter((f) => f.prioridad === 'alta'); if (alta.length) add({ id: 'documentos', pilar: 'familia', soc: '', t: `Faltan ${pl(alta.length, 'documento importante', 'documentos importantes')}. ¿Quién los tiene?`, porque: alta.slice(0, 3).map((f) => f.documento).join(' · ') + (alta.length > 3 ? '…' : ''), quien: 'Asesoría', tipo: 'texto', ej: 'Por ejemplo: los tiene la gestoría, o la notaría', href: 'mapa.html#faltan' });
    const O = { familia: 0, liquidez: 1, rentabilidad: 2, crecimiento: 3 }; return Q.map((q, i) => [q, i]).sort((a, b) => O[a[0].pilar] - O[b[0].pilar] || a[1] - b[1]).map((x) => x[0]);
  }

  /* solo: id de una sociedad para ver únicamente la suya; sin él, la empresa o el grupo entero */
  F.construir = (d) => {
    const nom = (s) => s.corto || s.nombre || s.id, todas = (d.sociedades || []).filter((s) => s && s.id && !s.fuera_grupo && !s.apartado), S = todas.filter((s) => !d.solo || s.id === d.solo).map((s) => ({ id: s.id, n: nom(s), v: s })), ids = new Set(S.map((s) => s.id)), multi = S.length > 1;
    const R = (d.riesgos || []).filter((r) => r && r.estado !== 'resuelto' && r.clase !== 'revisar' && (ids.has(r.soc) || (!d.solo && (!r.soc || r.soc === 'grupo')))), falt = (d.faltantes || []).filter((f) => f && f.estado !== 'recibido' && (!f.soc || ids.has(f.soc) || (!d.solo && f.soc === 'grupo')));
    const C = {}; (d.cuentas || []).forEach((c) => { if (c && ids.has(c.soc) && +c.ejercicio > 1900 && completo(c)) (C[c.soc] = C[c.soc] || []).push(F.deMapa(c)); });
    S.forEach((s) => { if (!C[s.id] && s.v.historico) { const l = F.deArchivo(s.v.historico); if (l.length) C[s.id] = l; } });
    const ult = {}, H = [];
    S.forEach((s) => { const l = (C[s.id] || []).sort((a, b) => a.anio - b.anio); if (!l.length) return; ult[s.id] = l[l.length - 1]; const t = R.filter((r) => r.soc === s.id).map((r) => norm(r.titulo)); H.push(...deCuentas(s, l, (rx) => t.some((x) => rx.test(x)))); });
    R.forEach((r) => { const w = pesoR(r), s = S.find((x) => x.id === r.soc); H.push({ id: 'rie.' + r.id, pilar: F.pilarDe(r), soc: s ? s.id : '', socN: s ? s.n : 'Todo el grupo', st: w >= 85 ? 'stop' : w >= 50 ? 'warn' : 'ok', menor: w < 50, peso: w, t: r.titulo, d: r.que || '', porque: r.porque || '', hacer: r.accion || '', prueba: prueba(r), alcance: r.alcance || '' }); });
    // Respuestas: solo añaden avisos, con quién lo dijo. Nunca quitan uno ni ponen verde
    const Q = preguntar(S, ult, H, falt, multi), resp = d.respuestas || {};
    Q.forEach((q) => { const a = resp[q.id]; if (a && q.malo && a.v === q.malo) H.push({ id: 'res.' + q.id, pilar: q.pilar, soc: q.soc, socN: (S.find((s) => s.id === q.soc) || {}).n || (multi ? 'Todo el grupo' : (S[0] || {}).n || ''), st: q.st, peso: q.st === 'stop' ? 88 : 60, t: q.dice, d: a.txt || '', hacer: q.hacer || '', declarado: true, prueba: { txt: `Lo ha dicho ${a.quien || 'la empresa'} el ${String(a.fecha || '').slice(0, 10).split('-').reverse().join('/')}. Falta el documento` } }); });
    // A igual gravedad, primero la sociedad más grande
    const tam = (h) => (ult[h.soc] && ult[h.soc].activo) || 0, orden = (a, b) => ORD[a.st] - ORD[b.st] || b.peso - a.peso || tam(b) - tam(a);
    const pilares = F.PILARES.map((p) => {
      const l = H.filter((h) => h.pilar === p.k).sort(orden), serios = l.filter((h) => !h.menor), st = serios.length ? serios[0].st : 'nd';
      const malos = serios.filter((h) => h.st === 'stop' || h.st === 'warn'), causa = [...new Set(malos.filter((h) => h.st === st).map((h) => h.soc))], sin = p.k === 'familia' ? [] : S.filter((s) => !l.some((h) => h.soc === s.id)).map((s) => s.n);
      return Object.assign({}, p, { st, hechos: l, malos: malos.length, causa: causa.map((c) => (S.find((s) => s.id === c) || { id: '', n: 'Todo el grupo' })), sin, motivo: st === 'nd' ? p.nd : '' });
    });
    const liq = pilares.find((p) => p.k === 'liquidez'), cre = pilares.find((p) => p.k === 'crecimiento'); if (liq.st === 'stop' && cre.st !== 'nd') cre.espera = true;
    // Lo primero que toca: por pilar y, dentro, por gravedad. Una acción por sociedad y pilar, para no repetir la misma
    const vistos = new Set(), primero = []; ['stop', 'warn'].forEach((st) => pilares.filter((p) => !p.espera).forEach((p) => p.hechos.filter((h) => h.st === st && !h.menor && h.hacer).forEach((h) => { const k = p.k + h.soc; if (!vistos.has(k)) { vistos.add(k); primero.push(h); } })));
    const pend = Q.filter((q) => !resp[q.id] || resp[q.id].v === 'No lo sé');
    return { ver: F.VER, multi, sociedades: S.map((s) => ({ id: s.id, n: s.n, anio: ult[s.id] ? ult[s.id].anio : null, fuente: ult[s.id] ? ult[s.id].fuente : '' })), pilares, primero, preguntas: pend.filter((q) => !resp[q.id]).concat(pend.filter((q) => resp[q.id])), series: C, contestadas: Q.filter((q) => resp[q.id] && resp[q.id].v !== 'No lo sé'), sinCuentas: S.filter((s) => !ult[s.id]).map((s) => s.n), faltan: falt.length, hechos: H, vacia: !H.length };
  };
  /* Qué ha cambiado desde una foto anterior: { m: { hecho: estado } } */
  F.resumen = (r) => Object.fromEntries(r.hechos.filter((h) => !h.menor).map((h) => [h.id, h.st]));
  F.cambios = (r, antes) => {
    if (!antes || !antes.m) return null; const m = antes.m, hoy = F.resumen(r), por = Object.fromEntries(r.hechos.map((h) => [h.id, h])), nuevos = [], mejor = [], peor = [];
    Object.keys(hoy).forEach((id) => { const h = por[id]; if (!(id in m)) { if (h.st !== 'ok') nuevos.push(h); } else if (ORD[hoy[id]] > ORD[m[id]]) mejor.push(h); else if (ORD[hoy[id]] < ORD[m[id]]) peor.push(h); });
    return { desde: antes.f, nuevos, mejor, peor, fuera: Object.keys(m).filter((id) => !(id in hoy) && m[id] !== 'ok').length };
  };
  if (typeof module === 'object' && module && module.exports) module.exports = F;
})();
