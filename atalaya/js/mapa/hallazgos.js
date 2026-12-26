/* Mapa societario · Hallazgos: todo lo que hay que mirar en el grupo, no solo los riesgos de las escrituras
   La Oficina FE junta en una lista los riesgos, los puntos de Hacienda, las juntas que hacen falta, la operativa de los
   proyectos, el organigrama y las contradicciones del plan. Aquí se calcula la misma lista con los mismos criterios y pesos.
   A360Hallazgos({ soc, rie, trib, act, cue, pro, ofi, motor, hoy }) → [{ id, de, g, nivel, titulo, detalle, socs, accion, fuente, rie? }]
   «ofi»: documentos importados que no tienen pestaña ({ 'config.marta': …, 'config.plan': …, 'org_situaciones.s1': … }).
   Solo sale lo que tiene datos detrás: sin proyectos no hay operativa, sin plan no hay contradicciones. Sin IA. */
(function (raiz) {
  const DE = {
    riesgos: ['Escrituras y cuentas', 'Riesgos de las escrituras, los modelos 200 y las reuniones'],
    hacienda: ['Hacienda', 'Lo que una inspección podría mirar o regularizar'],
    juntas: ['Juntas y decisiones', 'Acuerdos que hacen falta y no consta que se hayan tomado'],
    operativa: ['Proyectos y caja', 'Fechas, costes y ventas de los proyectos frente a las cuentas'],
    equipo: ['Organización', 'Cómo trabaja el equipo: responsables, objetivos y reuniones'],
    plan: ['Plan y publicidad', 'Lo que dicen unos documentos y contradicen otros, y lo que debe ver la asesoría']
  };
  const TRIB = { prioridad: 80, revisar: 60, ordenado: 35 }, NV = { rojo: 80, ambar: 55, verde: 25 };
  const llano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const eur = (n) => Math.round(n).toLocaleString('es-ES') + ' €', eurK = (n) => (n == null || isNaN(n) ? '—' : Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' M€' : eur(n));
  const pct = (v) => (v == null || isNaN(v) ? '—' : (v * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' %');
  const real = (p) => ((p.real || {}).total || {}).real || 0, venta = (p) => ((p.real || {}).venta || {}).real || 0;
  const desvio = (p) => { const t = (p.real || {}).total || {}; return t.prev && t.real > 0.5 * t.prev ? (t.real - t.prev) / t.prev : null; };
  const anual = (t) => { const m = String(t || '').match(/anual\s+([\d.,]+)\s*%/i); return m ? +m[1].replace(/\./g, '').replace(',', '.') : null; };
  const suma = (l, k) => l.reduce((s, p) => s + (p[k] || 0), 0);
  function Hallazgos(D) {
    const soc = (D.soc || []).filter((c) => !c.fuera_grupo), por = new Map((D.soc || []).map((c) => [c.id, c])), nom = (id) => (por.get(id) || {}).corto || id, M = D.motor, hoy = D.hoy ? new Date(D.hoy) : new Date(), ofi = D.ofi || {}, H = [];
    const cuentas = new Map(); (D.cue || []).slice().sort((a, b) => a.ejercicio - b.ejercicio).forEach((x) => cuentas.set(x.soc, x)); const ultima = (id) => cuentas.get(id);
    const add = (de, id, g, titulo, detalle, socs, accion, fuente, mas) => H.push(Object.assign({ id: de + '-' + id, de, g, nivel: g >= 70 ? 'rojo' : g >= 45 ? 'ambar' : 'verde', titulo: String(titulo || ''), detalle: String(detalle || ''), socs: (socs || []).filter(Boolean), accion: String(accion || ''), fuente: String(fuente || '') }, mas));
    const rie = (D.rie || []).filter((r) => r.estado !== 'resuelto'), cerrada = (id) => { const s = (D.act || []).find((x) => x.id === id); return !!(s && s.estado && !/pendiente|sin aportar/.test(s.estado)); };
    const pesoA = (id, p) => { const s = (D.act || []).find((x) => x.id === id); return s && s.peso != null ? +s.peso : p; };
    /* 1 · Riesgos y Hacienda */
    rie.forEach((r) => add('riesgos', r.id, M.peso(r), r.titulo, r.que, [r.soc], r.accion, r.ev ? r.ev.nombre + (r.ev.pagina ? ', página ' + r.ev.pagina : '') : r.fuente || 'Análisis del mapa', { rie: r.id }));
    (D.trib || []).filter((t) => t.vigente !== false && t.estado !== 'resuelto').forEach((t) => add('hacienda', t.id, TRIB[t.calificacion] || 50, t.titulo, t.situacion, t.socs || (t.soc ? [t.soc] : []), t.solucion, t.partida || t.norma || 'Inspección tributaria', { trib: t.id }));
    const anos = [...new Set((D.cue || []).map((c) => c.ejercicio))].sort(), ano = anos[anos.length - 1];
    if (ano) {
      const C = (D.cue || []).filter((c) => c.ejercicio === ano), deb = C.reduce((a, c) => a + M.saldoG(c).deb, 0), cre = C.reduce((a, c) => a + M.saldoG(c).cre, 0);
      if (Math.abs(deb - cre) > 10000) add('hacienda', 'saldos', 70, `Los saldos con el grupo no cuadran en ${ano}: ${eurK(deb)} deben frente a ${eurK(cre)} que les deben`, 'Lo que unas sociedades dicen deber al grupo no coincide con lo que otras declaran como crédito.', [], 'Hacer la lista de saldos y conciliarla sociedad por sociedad.', 'Cuentas de las sociedades, ' + ano);
    }
    /* 2 · Juntas y decisiones que hacen falta */
    soc.filter((c) => c.documentada).forEach((c) => {
      const u = ultima(c.id), cap = u && (u.capital ?? c.capital), pn = u && u.patrimonio_neto; if (!u || pn == null || !(pn < 0 || (cap && pn < cap / 2)) || cerrada('ext_eq_' + c.id)) return;
      const l = M.promotora(c.id), g = l && l.estado !== 'real' && l.estado !== 'ok' ? 65 : pn < 0 ? 92 : 88;
      add('juntas', 'eq-' + c.id, pesoA('ext_eq_' + c.id, g), 'Junta para restablecer el equilibrio patrimonial o disolver', `En ${u.ejercicio} el patrimonio neto es de ${eur(pn)}${cap ? ` con un capital de ${eur(cap)}` : ''}. Quien administra debe convocarla en dos meses; si no, responde de las deudas posteriores.${l && l.txt ? ' ' + l.txt : ''}`, [c.id], 'Aportación de los socios, ampliación o reducción de capital; en su defecto, disolución.', 'Arts. 363, 365 y 367 LSC · cuentas de ' + u.ejercicio);
    });
    rie.filter((r) => /junta|ratific/i.test(r.accion || '') && !/disoluci|equilibrio|patrimonio neto/i.test(r.titulo || '') && !cerrada('ext_r_' + r.id)).forEach((r) => add('juntas', 'r-' + r.id, pesoA('ext_r_' + r.id, M.peso(r)), 'Junta · ' + r.titulo, r.porque || r.que, [r.soc], r.accion, 'Sale de un riesgo cuya solución pasa por un acuerdo', { rie: r.id }));
    rie.filter((r) => /revoca/i.test((r.accion || '') + (r.titulo || '')) && !cerrada('adm_' + r.id)).forEach((r) => add('juntas', 'a-' + r.id, pesoA('adm_' + r.id, M.peso(r)), 'Decisión de quien administra · ' + r.titulo, r.porque || r.que, [r.soc], r.accion, 'Arts. 233 y 234 LSC', { rie: r.id }));
    /* 3 · Proyectos frente a las cuentas */
    const P = D.pro || [], vivos = P.filter((p) => p.estado !== 'VENDIDO'), vend = P.filter((p) => p.estado === 'VENDIDO'), op = (id, nv, t, d, a, f, s) => add('operativa', id, NV[nv], t, d, s, a, f || 'Control de proyectos');
    const lista = (l) => l.slice(0, 6).map((p) => p.nombre).join(', ') + (l.length > 6 ? ` y ${l.length - 6} más` : '');
    [...new Set(vivos.map((p) => p.soc).filter(Boolean))].forEach((s) => {
      const l = vivos.filter((p) => p.soc === s), u = ultima(s); if (!u) return; const inv = suma(l, 'inv_inversores'), ct = l.reduce((a, p) => a + real(p), 0);
      if ((u.deudas_lp || 0) > 0 && inv > 0) op('inv-' + s, 'ambar', `${nom(s)}: ${eurK(inv)} de inversores en el control frente a ${eurK(u.deudas_lp)} de deuda a largo en ${u.ejercicio}`, 'Las dos cifras deberían parecerse si la deuda a largo es el dinero de los inversores. Las fechas son distintas: sirve para preguntar, no para cuadrar al euro.', 'Pedir el cuadre inversor por inversor, con los contratos firmados.', 'Control de proyectos y cuentas de ' + u.ejercicio, [s]);
      if ((u.existencias || 0) >= 0 && ct > 0) { const z = (u.existencias || 0) / ct, ok = z > 0.5 && z < 1.5; op('exi-' + s, ok ? 'verde' : 'ambar', `${nom(s)}: existencias de ${eurK(u.existencias || 0)} en ${u.ejercicio} frente a ${eurK(ct)} contabilizados en sus proyectos vivos`, ok ? 'La diferencia es razonable por las fechas.' : 'No cuadra ni teniendo en cuenta las fechas: hay que ver en qué sociedad está contabilizado el inmueble y si el coste está en el proyecto correcto.', ok ? 'Usarlo para cuadrar el próximo cierre.' : 'Revisar con contabilidad sociedad y proyecto de cada coste.', 'Control de proyectos y cuentas de ' + u.ejercicio, [s]); }
    });
    const sinV = vend.filter((p) => !venta(p)), perd = vend.filter((p) => venta(p) > 0 && real(p) > 0 && venta(p) < real(p)), sob = P.filter((p) => desvio(p) > 0.1).sort((a, b) => desvio(b) - desvio(a));
    if (sinV.length && P.some((p) => p.real)) op('sinventa', 'rojo', `${sinV.length} de ${vend.length} proyectos vendidos no tienen la venta en la ficha contable`, 'Sin la venta contabilizada no se sabe cuánto se ganó: ' + lista(sinV) + '.', 'Cerrar en contabilidad cada proyecto vendido.');
    if (perd.length) op('perdida', 'rojo', `${perd.length} proyectos vendidos dan pérdida con lo contabilizado: ${lista(perd)}`, 'Puede que falten ingresos por contabilizar o que el coste se disparara.', 'Revisarlos uno a uno con contabilidad.');
    if (sob.length) op('sobre', 'ambar', `${sob.length} proyectos con un coste contabilizado más de un 10 % por encima del presupuesto`, sob.slice(0, 6).map((p) => `${p.nombre} (+${pct(desvio(p))})`).join(', '), 'Explicar cada desvío y corregir el presupuesto de los que siguen vivos.');
    const tarde = vivos.filter((p) => p.f_venta && Math.round((hoy - new Date(p.f_venta)) / 2629800000) > 0);
    if (tarde.length) op('tarde', 'rojo', `${tarde.length} proyectos vivos con la fecha de venta ya pasada`, `Tienen ${eurK(suma(tarde, 'inv_inversores'))} de inversores dentro: ${lista(tarde)}.`, 'Poner fecha nueva a cada uno y avisar a sus inversores.');
    const alGrupo = P.filter((p) => /^VTA A /i.test(p.estado || '')); if (alGrupo.length) op('algrupo', 'ambar', `${alGrupo.length} proyectos comprados por el propio grupo a sus inversores (${eurK(suma(alGrupo, 'venta_est'))})`, 'Son operaciones entre partes vinculadas.', 'Precio de mercado, contrato y modelo 232 si procede. A validar con la asesoría.');
    const cM = ofi['config.marta'] || {}, dv = cM.devoluciones;
    (D.soc || []).filter((c) => c.fuera_grupo && cM[c.id]).forEach((c) => op('com-' + c.id, 'ambar', `${nom(c.id)} cobra una comisión a las sociedades del grupo y no tiene escrituras en el mapa`, 'Hay que saber de quién es y con qué contrato cobra.', 'Contrato de comercialización a precio de mercado.', 'Presupuesto de la comercializadora'));
    if (dv && dv.pendiente_efectivo) op('devol', 'ambar', `${eurK(dv.pendiente_efectivo)} pendientes de devolver a inversores${dv.urgentes ? `, ${eurK(dv.urgentes)} urgentes` : ''}`, 'No aparece como deuda separada en las cuentas: es parte de lo que la sociedad debe.', 'Calendario de pagos ligado a las ventas.', 'Control de devoluciones');
    const sinC = [...new Set(P.map((p) => p.soc).filter(Boolean))].filter((s) => !ultima(s)); if (sinC.length) op('sincuentas', 'verde', `Proyectos en sociedades sin cuentas cargadas: ${sinC.map(nom).join(', ')}`, 'Sin sus cuentas no se pueden contrastar.', 'Pedir sus cuentas.');
    (cM.cifras_marta || []).filter((x) => /rentabilidad media/i.test(x.dato || '')).forEach((x, i) => { const v = vend.filter((p) => venta(p) > 0 && real(p) > 0); if (!v.length) return; const r = v.reduce((a, p) => a + venta(p) - real(p), 0) / v.reduce((a, p) => a + real(p), 0); add('operativa', 'rent-' + i, r < 0.1 ? 65 : 40, `Rentabilidad: en la reunión se dijo ${x.valor}; lo vendido con venta contabilizada da ${pct(r)}`, `${v.length} proyectos vendidos con venta y coste en contabilidad.`, [], 'Cerrar en contabilidad cada proyecto vendido y medir la rentabilidad real.', 'Reunión y control de proyectos'); });
    /* 4 · Organización y plan: lo que ya está escrito en los documentos del grupo */
    Object.keys(ofi).filter((k) => k.startsWith('org_situaciones.')).map((k) => [k.slice(16), ofi[k]]).filter(([, x]) => x && x.estado !== 'resuelta').forEach(([k, x]) => add('equipo', k, { rojo: 75, ambar: 50, verde: 25 }[x.gravedad] || 45, x.titulo, x.que, [], String(x.propuesta || '').replace(/^Propuesta FE:\s*/i, ''), (x.fuentes || []).map((f) => f.cita || f.doc).filter(Boolean).slice(0, 2).join(' · ') || 'Reuniones del equipo'));
    const pl = ofi['config.plan'] || {};
    (pl.contradicciones || []).forEach((c, i) => add('plan', 'c' + i, { alta: 70, media: 45, baja: 25 }[c.importancia] || 40, 'Contradicción: ' + (c.tema || ''), `${c.a || ''} · frente a · ${c.b || ''}`, [], c.que_hacer, 'Documentos del plan de empresa'));
    (pl.a_revisar_asesoria || []).forEach((c, i) => add('plan', 'a' + i, 72, 'A revisar con la asesoría: ' + (c.tema || ''), c.por_que, [], 'Revisarlo con la asesoría antes de seguir comunicándolo.', c.fuente || 'Documentos del plan de empresa'));
    (pl.dosieres || []).forEach((d, i) => { const p = d.proyecto_id && P.find((x) => x.id === String(d.proyecto_id).padStart(3, '0')), an = anual(d.rentabilidad_anunciada); if (p && an != null && p.rent_anual_inv && an - p.rent_anual_inv * 100 > 8) add('plan', 'd' + i, an > 35 ? 75 : 60, `${d.nombre}: el dosier anuncia ${String(an).replace('.', ',')} % anual y el control prevé ${pct(p.rent_anual_inv)}`, d.diferencias_con_control, [p.soc], 'Rehacer el dosier con las cifras del control o justificar la diferencia.', 'Dosier comercial' + (d.pag ? ' (' + d.pag + ')' : '')); });
    return H.sort((a, b) => b.g - a.g);
  }
  // Riesgos guardados para una sociedad que no está en el mapa: si no se dice, no se ven en ninguna caja
  Hallazgos.sueltos = (rie, soc) => { const s = new Set((soc || []).map((c) => c.id)); return (rie || []).filter((r) => r.estado !== 'resuelto' && r.soc !== 'grupo' && !s.has(r.soc)); };
  Hallazgos.DE = DE; Hallazgos.llano = llano; raiz.A360Hallazgos = Hallazgos;
  if (typeof module === 'object' && module && module.exports) module.exports = Hallazgos;
})(typeof window !== 'undefined' ? window : globalThis);
