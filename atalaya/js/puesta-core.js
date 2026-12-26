/* Atalaya 360° · Poner al día · qué puede traer cada carpeta de las demás (cálculo, sin pantalla)
   Reglas, las mismas en todas las carpetas:
   · Cada dato tiene un solo origen: las cuentas oficiales de la sociedad (mapa societario) mandan sobre las cuentas del
     simulador; el último ejercicio cerrado, sobre «La empresa hoy»; las personas dadas de alta, sobre la plantilla escrita.
   · Lo que falta se propone. Lo que no coincide se pregunta, enseñando los dos valores. Lo que ya coincide no se toca.
   · Traer dos veces lo mismo no cambia nada: ejercicios por su año, personas por su nombre, tareas por su identificador.
   · Los datos de ejemplo no se llevan a ninguna parte. No usa IA.
   A.puesta.lineas(D, H) → [{ id, para: ['mundo.módulo'], grupo, t, hay, viene, de, href, st: 'falta' | 'distinto' | 'igual', nota, aplicar(D) }]
     D: { sim, est, per, agenda, iv, ficha, mapa: { sociedades, cuentas }, sociedad } (datos guardados; aplicar los modifica)
     H: { fin, deMapa, simVacio, esEjemplo, planEjemplo, accEjemplo, mesa, hoy, uid } (módulos de Atalaya que ya hacen cada cosa) */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const X = (A.puesta = A.puesta || {});
  const num = (v) => { if (v == null || v === '') return null; const x = typeof v === 'number' ? v : +String(v).replace(/\./g, '').replace(',', '.'); return isFinite(x) ? x : null; };
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const nrmSoc = (t) => nrm(t).replace(/\b(s l u|s l|slu|sl|s a u|s a|sau|sa|sociedad limitada|sociedad anonima|unipersonal)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const miles = (x) => (x < 0 ? '−' : '') + Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const eur = (x) => miles(x) + ' €', pct = (x) => String(Math.round(x * 10) / 10).replace('.', ',') + ' %', pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const cerca = (a, b, abs) => Math.abs(a - b) <= Math.max(abs || 1, Math.abs(b) * 0.01);
  const FILA = { ventas: 'ventas', costeVentas: 'coste de ventas', personal: 'personal', otrosGastos: 'otros gastos', tesoreria: 'tesorería', deudaLP: 'deuda a largo plazo', deudaCP: 'deuda a corto plazo', clientes: 'clientes', beneficio: 'resultado' };
  const HOY = [['ventas', 'Ventas', eur], ['margen', 'Margen bruto', pct], ['personal', 'Personal', eur], ['fijos', 'Gastos fijos', eur], ['caja', 'Caja', eur], ['deudaViva', 'Deuda', eur], ['fondosPropios', 'Fondos propios', eur], ['dso', 'Días de cobro', (x) => miles(x) + ' días'], ['dio', 'Días de existencias', (x) => miles(x) + ' días'], ['dpo', 'Días de pago', (x) => miles(x) + ' días'], ['plantilla', 'Plantilla', (x) => pl(Math.round(x), 'persona', 'personas')]];
  const CIFRAS = ['sim.empresa', 'sim.puente', 'sim.riesgos', 'sim.escenarios', 'est.tablero', 'est.dinero', 'est.tesoreria', 'est.margen', 'est.valoracion'];
  const CUENTAS = ['sim.historia', 'sim.puente', 'est.origen', 'est.tablero', 'est.dinero', 'est.presupuesto', 'est.evolucion', 'est.valoracion'];

  // La sociedad del mapa que es esta empresa: la que se eligió o la que se llama igual. null: no se sabe
  X.sociedadDe = (D) => { const S = ((D.mapa && D.mapa.sociedades) || []).filter((s) => s && !s.fuera_grupo), f = D.ficha || {}; return S.find((s) => s.id === D.sociedad) || (nrmSoc(f.nombre) && S.find((s) => nrmSoc(s.nombre) === nrmSoc(f.nombre) || nrmSoc(s.corto) === nrmSoc(f.nombre))) || null; };
  X.sociedadesConCuentas = (D) => { const c = new Set(((D.mapa && D.mapa.cuentas) || []).map((x) => x && x.soc)); return ((D.mapa && D.mapa.sociedades) || []).filter((s) => s && c.has(s.id)); };

  const vacioSim = (D, H) => !D.sim || !D.sim.empresa || H.esEjemplo(D.sim);
  // Un simulador de ejemplo o vacío se sustituye por uno a cero antes de recibir datos de verdad
  const simReal = (D, H) => { if (vacioSim(D, H)) D.sim = H.simVacio((D.ficha || {}).nombre || '', (D.sim && D.sim.sector) || (D.ficha || {}).sector || undefined); if (!D.sim.dados) D.sim.dados = {}; return D.sim; };
  const historico = (D, H) => { const h = !vacioSim(D, H) || (D.sim && D.sim.sinDatos) ? D.sim && D.sim.historico : null; return h && !h.ejemplo && Array.isArray(h.anios) ? h.anios : []; };
  // Cifras de hoy según el último ejercicio cerrado: el mismo cálculo que al subir las cuentas (A.fin.applyToState)
  const deCuentas = (anios, H) => {
    if (!anios.length) return null;
    const l = anios.slice().sort((a, b) => a.anio - b.anio), cerr = H.fin.ejercicios({ anios: l }).cerrados; if (!cerr.length) return null;
    const t = { empresa: Object.fromEntries(HOY.map(([k]) => [k, null])) }; let an = null; try { an = H.fin.analyze({ anios: l }); if (!an) return null; H.fin.applyToState(t, an); } catch (e) { return null; }
    return { anio: cerr[cerr.length - 1].anio, e: t.empresa };
  };
  // Casillas vacías de «La empresa hoy», con el último ejercicio (una vez puestos todos los elegidos). Lo escrito no se toca
  const rellenar = (D, H) => { const c = deCuentas(historico(D, H), H); if (!c) return; const s = simReal(D, H); HOY.forEach(([k]) => { const v = c.e[k]; if (v == null || !isFinite(v)) return; if (!num(s.empresa[k])) { s.empresa[k] = v; s.dados['empresa.' + k] = 'cuentas'; } }); if (num(s.empresa.ventas) > 0) { s.ejemplo = false; s.sinDatos = false; } };

  X.lineas = (D, H) => {
    const out = [], f = D.ficha || {};
    /* 1 · Cuentas oficiales de la sociedad → histórico del simulador, por ejercicio */
    const soc = X.sociedadDe(D);
    if (soc && H.deMapa) {
      const g = H.deMapa(D.mapa.cuentas || [], D.mapa.sociedades || []).sociedades.find((x) => x.id === soc.id), H0 = historico(D, H), de = 'Mapa societario · cuentas de ' + (soc.corto || soc.nombre);
      ((g && g.historico.anios) || []).forEach((a0) => {
        const a = Object.fromEntries(Object.entries(a0).filter(([, v]) => v != null)), hay = H0.find((x) => +x.anio === a.anio); if (Object.keys(a).length < 3) return;
        const dif = hay ? Object.keys(FILA).filter((k) => a[k] != null && num(hay[k]) != null && !cerca(num(hay[k]), a[k])) : [], fal = hay ? Object.keys(FILA).filter((k) => a[k] != null && num(hay[k]) == null) : [];
        const of = (D.mapa.cuentas || []).find((c) => c && c.soc === soc.id && +c.ejercicio === a.anio) || {}, doc = { nombre: of.fuente || `Cuentas oficiales de ${a.anio}`, oficial: true };
        const base = { id: 'cuentas.' + a.anio, para: CUENTAS, grupo: 'Cuentas', t: 'Ejercicio ' + a.anio, de, href: 'mapa.html#cta', tras: (d) => rellenar(d, H) };
        const poner = (d, cuales) => { const s = simReal(d, H), h = s.historico && !s.historico.ejemplo && Array.isArray(s.historico.anios) ? s.historico : (s.historico = { anios: [] }); let x = h.anios.find((y) => +y.anio === a.anio); if (!x) { x = { anio: a.anio }; h.anios.push(x); } (cuales || Object.keys(a)).forEach((k) => { x[k] = a[k]; }); if (!cuales || !x.doc) x.doc = doc; h.anios.sort((p, q) => p.anio - q.anio); return ['sim']; };
        const v = a.ventas != null ? 'ventas ' + eur(a.ventas) : a.beneficio != null ? 'resultado ' + eur(a.beneficio) : 'cuentas del ejercicio';
        if (!hay) out.push(Object.assign(base, { st: 'falta', hay: '', viene: v, aplicar: (d) => poner(d) }));
        else {
          if (fal.length) out.push(Object.assign({}, base, { id: base.id + '.faltan', st: 'falta', t: base.t + ': ' + pl(fal.length, 'dato que falta', 'datos que faltan'), hay: '', viene: fal.map((k) => `${FILA[k]} ${eur(a[k])}`).join(' · '), aplicar: (d) => poner(d, fal) }));
          if (dif.length) out.push(Object.assign({}, base, { st: 'distinto', hay: dif.map((k) => `${FILA[k]} ${eur(num(hay[k]))}`).join(' · '), viene: dif.map((k) => `${FILA[k]} ${eur(a[k])}`).join(' · '), nota: 'Lo de la derecha sale del impreso oficial.', aplicar: (d) => poner(d, dif) }));
          if (!dif.length && !fal.length) out.push(Object.assign(base, { st: 'igual' }));
        }
      });
    }
    /* 2 · Último ejercicio cerrado → «La empresa hoy» */
    const c = deCuentas(historico(D, H), H);
    if (c) HOY.forEach(([k, n, fm]) => {
      const v = c.e[k]; if (v == null || !isFinite(v)) return;
      const x = vacioSim(D, H) ? null : num(D.sim.empresa[k]), dado = D.sim && D.sim.dados && D.sim.dados['empresa.' + k], base = { id: 'hoy.' + k, para: CIFRAS, grupo: 'La empresa hoy', t: n, de: 'Cuentas del simulador · ejercicio ' + c.anio, href: 'app.html#historia' };
      const ap = (d) => { const s = simReal(d, H); s.empresa[k] = v; s.dados['empresa.' + k] = 'cuentas'; if (num(s.empresa.ventas) > 0) { s.ejemplo = false; s.sinDatos = false; } return ['sim']; };
      if (!x && !(x === 0 && dado)) out.push(Object.assign(base, { st: 'falta', hay: '', viene: fm(v), aplicar: ap }));
      else if (cerca(x, v, k === 'margen' ? 0.2 : 1)) out.push(Object.assign(base, { st: 'igual' }));
      else out.push(Object.assign(base, { st: 'distinto', hay: fm(x), viene: fm(v), nota: ['caja', 'deudaViva', 'plantilla'].includes(k) ? `La cuenta es la del cierre de ${c.anio}: si la suya es más reciente, déjela.` : dado && dado !== 'cuentas' ? 'Lo de la izquierda lo escribió usted.' : '', aplicar: ap }));
    });
    /* 3 · Personas dadas de alta o ficha de la empresa → plantilla del simulador */
    const np = ((D.per && D.per.personas) || []).length, fp = num(f.plantilla), ps = vacioSim(D, H) ? null : num(D.sim.empresa.plantilla), pv = np || fp;
    if (pv && !vacioSim(D, H)) {
      const base = { id: 'plantilla', para: ['sim.empresa', 'sim.humano', 'sim.tamano', 'per.personas', 'per.panorama', 'est.personas'], grupo: 'Plantilla', t: 'Plantilla del simulador', de: np ? 'Personas y equipos · personas dadas de alta' : 'Ficha de la empresa', href: np ? 'personas.html#personas' : 'portal.html#empresas' }, u = (x) => pl(x, 'persona', 'personas');
      const ap = (d) => { const s = simReal(d, H); s.empresa.plantilla = pv; s.dados['empresa.plantilla'] = 'personas'; return ['sim']; };
      if (!ps) { const i = out.findIndex((x) => x.id === 'hoy.plantilla'); if (i >= 0) out.splice(i, 1); out.push(Object.assign(base, { st: 'falta', hay: '', viene: u(pv), aplicar: ap })); }
      else if (Math.round(ps) === pv) out.push(Object.assign(base, { st: 'igual' }));
      else out.push(Object.assign(base, { st: 'distinto', hay: u(Math.round(ps)), viene: u(pv), nota: np && np < ps ? 'Puede que falten personas por dar de alta.' : '', aplicar: ap }));
    }
    /* 4 · Organigrama del sistema estratégico → personas y equipos */
    const nodos = (((D.est && D.est.personas && D.est.personas.organigrama) || {}).nodos || []).filter((n) => n && n.persona && !/^\d+\s*personas?/i.test(n.persona.trim()));
    if (nodos.length && D.per !== undefined) {
      const ya = new Set(((D.per && D.per.personas) || []).map((p) => nrm(p.nombre))), nue = nodos.filter((n, i) => !ya.has(nrm(n.persona)) && nodos.findIndex((m) => nrm(m.persona) === nrm(n.persona)) === i);
      const base = { id: 'organigrama', para: ['per.personas', 'per.panorama', 'per.organigrama', 'per.puestos'], grupo: 'Personas', t: 'Personas del organigrama', de: 'Sistema estratégico · Personas', href: 'estrategia.html#personas' };
      if (!nue.length) out.push(Object.assign(base, { st: 'igual' }));
      else out.push(Object.assign(base, { st: 'falta', hay: '', viene: `${pl(nue.length, 'persona', 'personas')} sin dar de alta: ${nue.slice(0, 4).map((n) => n.persona.trim()).join(', ')}${nue.length > 4 ? '…' : ''}`, nota: 'Se dan de alta sin perfil y sin consentimiento: hay que pedírselo antes de enviarles un cuestionario.', aplicar: (d) => {
        const p = d.per || (d.per = {}); p.personas = p.personas || []; p.puestos = p.puestos || []; p.equipos = p.equipos || []; const de0 = {};
        nue.forEach((n) => { let q = n.puesto && p.puestos.find((x) => nrm(x.nombre) === nrm(n.puesto)); if (n.puesto && !q) { q = { id: H.uid('q'), nombre: n.puesto, area: n.area || '', mision: '', disc: null, roles: [], critico: false, sucesor: '' }; p.puestos.push(q); } const x = { id: H.uid('p'), nombre: n.persona.trim(), puestoId: q ? q.id : '', area: n.area || '', responsable: '', alta: H.hoy, consentimiento: false }; p.personas.push(x); de0[n.id] = x; });
        const porNodo = (id) => { const n = nodos.find((m) => m.id === id); return n && p.personas.find((x) => nrm(x.nombre) === nrm(n.persona)); }; nue.forEach((n) => { const j = porNodo(n.jefe); if (j && de0[n.id] && j !== de0[n.id]) de0[n.id].responsable = j.id; });
        return ['per'];
      } }));
    }
    /* 5 · Acciones del plan de empresa y del plan de intervención → mesa de trabajo (mismo identificador que «Traer el trabajo del ecosistema») */
    const M = H.mesa;
    if (M && D.agenda) {
      const it = [];
      if (D.est && D.est.plan && !H.planEjemplo(D.est.plan)) { M.idsEstrategia(D.est); (D.est.plan.acciones || []).filter((a) => a && a.accion && a.estado !== 'Hecha' && !H.accEjemplo(a.accion)).forEach((a) => it.push({ t: a.accion, area: a.area, resp: a.responsable, fecha: a.fin || '', mundo: 'estrategia', origen: 'Plan de empresa', oid: M.oidPlanEst(a), aka: [M.oid('estrategia', 'plan', a.id)], impacto: 4 })); }
      if (D.iv && D.iv.plan) (D.iv.plan.acciones || []).filter((a) => a && a.t && a.id && M.accionEmpresa(a) && a.estado !== 'hecha').forEach((a) => { const x = M.tareaAccionIv(a); delete x.hechaEnOrigen; it.push(x); });
      if (it.length) {
        const ya = new Set((D.agenda.tareas || []).map((t) => t.oid && M.normOid(t.oid, t)).concat((D.agenda.descartadas || []).map((o) => M.normOid(o)))), nue = it.filter((x) => ![x.oid].concat(x.aka || []).some((o) => ya.has(M.normOid(o, x))));
        const base = { id: 'tareas', para: ['mesa.hoy', 'mesa.bandeja', 'mesa.prioridades', 'mesa.agenda', 'est.plan', 'iv.plan'], grupo: 'Trabajo', t: 'Acciones de los planes', de: 'Plan de empresa y plan de intervención', href: 'estrategia.html#plan' };
        if (!nue.length) out.push(Object.assign(base, { st: 'igual' }));
        else out.push(Object.assign(base, { st: 'falta', hay: '', viene: `${pl(nue.length, 'acción', 'acciones')} que no están en la mesa: ${nue.slice(0, 2).map((x) => '«' + M.texto(x.t) + '»').join(', ')}${nue.length > 2 ? '…' : ''}`, aplicar: (d) => { M.fusionar(d.agenda, nue.map((x) => Object.assign({}, x))); return ['agenda']; } }));
      }
    }
    /* 6 · Cifras del simulador → dimensión económica de la propuesta de la auditoría */
    const dim = D.iv && D.iv.propuesta && D.iv.propuesta.dim;
    if (dim && !vacioSim(D, H)) {
      const e = D.sim.empresa, eb = num(e.ventas) && num(e.margen) ? num(e.ventas) * num(e.margen) / 100 - (num(e.personal) || 0) - (num(e.fijos) || 0) : null;
      [['ventas', 'Ventas', eur, num(e.ventas)], ['margen', 'Margen bruto', pct, num(e.margen)], ['personal', 'Personal', eur, num(e.personal)], ['plantilla', 'Plantilla', (x) => pl(Math.round(x), 'persona', 'personas'), num(e.plantilla)], ['ebitda', 'Beneficio del negocio (EBITDA)', eur, eb]].forEach(([k, n, fm, v]) => {
        if (!v) return; const x = num(dim[k]), base = { id: 'propuesta.' + k, para: ['iv.propuesta', 'iv.constantes'], grupo: 'Propuesta', t: n + ' de la propuesta', de: 'Simulador · la empresa hoy', href: 'app.html#empresa' }, ap = (d) => { d.iv.propuesta.dim[k] = String(k === 'margen' ? v : Math.round(v)); return ['iv']; };
        out.push(Object.assign(base, x == null || x === 0 ? { st: 'falta', hay: '', viene: fm(v), aplicar: ap } : cerca(x, v, k === 'margen' ? 0.2 : 1) ? { st: 'igual' } : { st: 'distinto', hay: fm(x), viene: fm(v), aplicar: ap }));
      });
    }
    return out;
  };
  // Aplica las líneas elegidas sobre D. Devuelve los datos que han cambiado (['sim', 'per', …])
  X.aplicar = (lineas, D) => { const s = new Set(); lineas.forEach((l) => { if (l.aplicar) (l.aplicar(D) || []).forEach((k) => s.add(k)); }); const t = lineas.find((l) => l.tras); if (t) t.tras(D); return [...s]; };
  // Las de esta carpeta, las del resto de su mundo y las de los demás. Las carpetas que resumen (tablero, Rumbo…) usan todas
  X.repartir = (lineas, mundo, modulo) => {
    const cl = mundo + '.' + modulo, suya = (l) => l.para.includes(cl), delMundo = (l) => l.para.some((p) => p.startsWith(mundo + '.')), resumen = !['sim', 'est', 'per', 'iv', 'mesa', 'mapa'].includes(mundo);
    return resumen ? { aqui: lineas, mundo: [], resto: [] } : { aqui: lineas.filter(suya), mundo: lineas.filter((l) => !suya(l) && delMundo(l)), resto: lineas.filter((l) => !suya(l) && !delMundo(l)) };
  };
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})();
