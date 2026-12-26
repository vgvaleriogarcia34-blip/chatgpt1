/* Atalaya 360° · Nota de la empresa
   Una nota de 0 a 10 (o de 0 a 100, con el mismo criterio) para la empresa activa: la del mundo en el que se está y la global, media de los mundos
   que incluye el plan. Cada mundo se puntúa con sus comprobaciones (semáforos, datos que faltan, datos de
   ejemplo, objetivos mal planteados o vencidos, agenda que no se cumple, plantilla sin evaluar…). Al pulsarla
   se despliegan los puntos a tratar, primero los rojos, y cada uno lleva a su zona.
   Todos los mundos se calculan con sus datos guardados en cualquier página, sin abrir la suya (js/calculo-mundos.js carga
   el motor del simulador o del sistema estratégico cuando sus datos han cambiado); cada nota lleva su fecha de cálculo.
   A.nota.calcular() → { global, mundos } · A.nota.calcularDe(idEmpresa) · A.nota.abrir() · A.nota.refrescar() */
(function () {
  const A = (window.Atalaya = window.Atalaya || {});
  const P = () => A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pagina = () => (location.pathname.split('/').pop() || 'index.html').replace(/\?.*$/, '');
  const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const LSK = () => (P() && P().k ? P().k('atalaya.nota.v1') : 'atalaya.nota.v1');
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  const MUNDOS = {
    simulador: { n: 'Simulador de inversión', url: 'app.html', puede: () => true },
    estrategia: { n: 'Sistema estratégico', url: 'estrategia.html', puede: () => !P() || !P().puede || P().puede('estrategia') },
    personas: { n: 'Personas y equipos', url: 'personas.html', puede: () => !P() || !P().puede || P().puede('personas') },
    mesa: { n: 'Mesa de trabajo', url: 'mesa.html', puede: () => true }
  };
  const mundoDePagina = () => ({ 'app.html': 'simulador', 'estrategia.html': 'estrategia', 'personas.html': 'personas', 'mesa.html': 'mesa' }[pagina()] || null);
  const VAL = { ok: 1, warn: 0.5, stop: 0 };
  /* Criterio único de Atalaya para cualquier nota, en cualquier mundo, informe o fase:
     cada comprobación vale verde 1, ámbar 0,5 y rojo 0, ponderada por su peso; la nota es esa proporción
     sobre 100 (o sobre 10, la misma cifra con una coma). Verde desde 70, ámbar desde 50.
     Una comprobación «sin datos» (st 'nd') no puntúa: se cuenta aparte y no baja ni sube la nota.
     todos = true: devuelve el recuento aunque no haya ninguna comprobación con estado (nota null). */
  const puntuar = (puntos, todos) => {
    const all = (puntos || []).filter((x) => x && (VAL[x.st] != null || x.st === 'nd')), l = all.filter((x) => VAL[x.st] != null), nd = all.length - l.length;
    if (!l.length) return todos ? { n100: null, n10: null, st: null, verdes: 0, ambar: 0, rojos: 0, sinDatos: nd, total: nd } : null;
    const w = l.reduce((a, x) => a + (x.peso || 1), 0), v = l.reduce((a, x) => a + (x.peso || 1) * VAL[x.st], 0);
    const n100 = Math.round((v / w) * 100);
    return { n100, n10: n100 / 10, st: n100 >= 70 ? 'ok' : n100 >= 50 ? 'warn' : 'stop', verdes: l.filter((x) => x.st === 'ok').length, ambar: l.filter((x) => x.st === 'warn').length, rojos: l.filter((x) => x.st === 'stop').length, sinDatos: nd, total: l.length + nd };
  };
  // ¿Tiene dato al menos la mitad de lo que se mide? Con una sola comprobación en verde no se da un 10
  const laMitad = (puntos) => { const w = (l) => l.reduce((a, x) => a + (x.peso || 1), 0), t = (puntos || []).filter((x) => VAL[x.st] != null || x.st === 'nd'); return w(t.filter((x) => x.st !== 'nd')) * 2 >= w(t); };
  const notaDe = (puntos) => { const r = puntuar(puntos); return r ? r.n100 / 10 : null; };
  /* Regla única del sistema estratégico (cuadro de mando, nota de la empresa, cartera, informes de auditoría y 360):
     cada área valorable tiene su exigencia para la empresa (marcas «area» que pone estDesdeMotor).
     · Esencial sin documentación: sin nota («falta el documento»), nunca un 0: no saberlo no es ir mal. · Esencial o recomendada entregada: su nota (comprobaciones de la zona, verde 1,
     ámbar 0,5, rojo 0); si no tiene ninguna comprobación con estado, no cuenta. · Recomendada sin entregar y no aplica: fuera.
     Devuelve la nota sobre 100, las áreas y «documentación esencial entregada: X de Y». */
  /* «cob»: comprobaciones de cobertura (datos por subir). Bajan la nota de una carpeta que tiene algo medido, pero solas no
     dicen cómo va: una carpeta con nada más que datos por subir no tiene nota */
  const midenAlgo = (l) => l.some((x) => !x.cob && VAL[x.st] != null);
  const tieneAreas = (p) => (p || []).some((x) => x.tipo === 'area');
  const evalEst = (puntos) => {
    const p = puntos || [], marcas = p.filter((x) => x.tipo === 'area');
    const areas = marcas.map((m) => {
      if (m.exig === 'n') return Object.assign({}, m, { estado: 'noaplica', s: null });
      if (!m.entregada) return Object.assign({}, m, { estado: m.exig === 'e' ? 'sindoc' : 'pendiente', s: null });
      const z = p.filter((x) => x.zona === m.zona && x.tipo !== 'area'), r = midenAlgo(z) ? puntuar(z) : null;
      return Object.assign({}, m, { estado: 'ok', s: r ? r.n100 : null });
    });
    const cuentan = areas.filter((x) => x.s != null), ess = areas.filter((x) => x.exig === 'e');
    // Con menos de la mitad de lo esencial entregado no hay una nota que diga cómo va la empresa: se dice cuánto falta
    const ent = ess.filter((x) => x.entregada).length, basta = !ess.length || ent * 2 >= ess.length;
    return { n100: basta && cuentan.length ? Math.round(cuentan.reduce((t, x) => t + x.s, 0) / cuentan.length) : null, basta, motivo: basta ? '' : `faltan documentos: ${ent} de ${ess.length} áreas esenciales entregadas`, areas, esenciales: { total: ess.length, entregadas: ess.filter((x) => x.entregada).length }, recomendadas: { total: areas.filter((x) => x.exig === 'r').length, entregadas: areas.filter((x) => x.exig === 'r' && x.entregada).length } };
  };
  const stDeNota = (n) => (n == null ? '' : n >= 7 ? 'ok' : n >= 5 ? 'warn' : 'stop');
  const fmt = (n) => (n == null ? '—' : String(n.toFixed(1)).replace('.', ','));

  /* ---------- Comprobaciones de cada mundo ---------- */
  // Simulador: veredicto, semáforos, datos de ejemplo y cuentas. Sin cuentas propias no hay nota (comprobación «sin datos»);
  // sin inversión definida no hay veredicto ni semáforos de la inversión (dimensión, retorno, TIR, circulante y margen nuevo), solo la situación de la empresa
  const LUZ_INV = new Set(['dimension', 'retorno', 'rentabilidad', 'circulante', 'margen']);
  const evalSimulador = (o) => {
    if (o.sinDatos) return [{ st: 'nd', peso: 3, t: 'El simulador no tiene datos de la empresa', d: 'Cargue las cuentas o responda las preguntas para calcular su nota.', zona: 'empresa' }];
    if (o.ejemplo) return [{ st: 'nd', peso: 3, t: 'El simulador usa datos de ejemplo', d: 'Con datos de ejemplo no hay nota: cargue los datos de la empresa.', zona: 'empresa' }];
    const out = [{ st: 'ok', peso: 3, t: 'Datos de la empresa cargados', zona: 'empresa', doc: true }];
    if (o.veredicto && o.inversion) out.push({ st: o.veredicto.key === 'stop' ? 'stop' : o.veredicto.key === 'warn' ? 'warn' : 'ok', peso: 3, t: 'Veredicto de la inversión: ' + o.veredicto.titulo, zona: 'puente' });
    if (!o.inversion) out.push({ st: 'nd', peso: 1, t: 'Inversión sin definir: sin veredicto', d: 'Defina la inversión para obtener el veredicto.', zona: 'inversion' });
    if (o.humano === false) out.push({ st: 'nd', peso: 1, t: 'Equipo sin evaluar: preguntas del sistema humano sin responder', zona: 'humano' });
    // La deuda sobre EBITDA del motor es la de los dos primeros años de la proyección: tras la inversión si la hay (no la de hoy, que dan las cifras clave)
    const cuando = o.inversion ? 'tras la inversión' : 'en los dos próximos años';
    (o.luces || []).filter((l) => (o.inversion || !LUZ_INV.has(l.key)) && !(o.humano === false && l.key === 'humano')).forEach((l) => out.push({ st: l.st, peso: l.key === 'liquidez' ? 2 : 1, t: (l.st === 'stop' ? 'En rojo: ' : l.st === 'warn' ? 'En ámbar: ' : '') + l.nombre + (l.valor ? ' (' + l.valor + (l.key === 'endeudamiento' ? ', ' + cuando : '') + ')' : ''), d: l.st !== 'ok' ? 'Toque para ver qué lo mueve y cómo ponerlo en verde.' : '', zona: 'riesgos' }));
    if (o.deudaEbitda != null && isFinite(o.deudaEbitda)) out.push({ st: o.deudaEbitda > 4 ? 'stop' : o.deudaEbitda > 3 ? 'warn' : 'ok', peso: 2, t: o.deudaEbitda > 3 ? `Carga financiera alta ${cuando}: deuda de ${o.deudaEbitda.toFixed(1).replace('.', ',')} veces el beneficio del negocio (EBITDA)` : `Carga financiera asumible ${cuando}`, d: o.deudaEbitda > 3 ? 'Alinee la financiación con lo que genera el negocio: plazo, carencia o aportación.' : '', zona: 'inversion' });
    if (!o.historico) out.push({ st: 'warn', peso: 1, t: 'Sin cuentas de años anteriores', d: 'Con dos o tres ejercicios la proyección es más fiable.', zona: 'historia', doc: true });
    return out;
  };
  // El mismo motor en cualquier página: el estado del simulador (vivo en su página, o el guardado) → comprobaciones.
  // real: la empresa trabaja con datos reales (sin él, el de la empresa activa)
  const realActiva = () => !!(P() && P().modoReal && P().modoReal());
  const simDe = (st, real) => {
    if (!st || !st.empresa || !A.analyze) return null;
    real = real == null ? realActiva() : real;
    const d0 = A.defaultState ? A.defaultState() : null;
    // De ejemplo: marcada como tal, o con las cifras y el proyecto de la empresa de ejemplo aunque se haya cambiado el nombre
    const ej = (A.simEsEjemplo ? A.simEsEjemplo(st) : st.ejemplo !== false) || !!(d0 && +st.empresa.ventas === d0.empresa.ventas && +st.empresa.fijos === d0.empresa.fijos && st.proyecto === d0.proyecto);
    const sinDatos = !(+st.empresa.ventas > 0), inv = st.inversion || {}, inversion = +inv.importe > 0 || (inv.lineas || []).some((l) => +l.importe > 0);
    if (sinDatos || ej) return evalSimulador({ sinDatos: sinDatos || (real && ej), ejemplo: ej });
    const r = A.analyze(st, A.scenarioMods(st, st.escenario || 'base'));
    // Preguntas del equipo sin responder: el semáforo del sistema humano no puntúa
    const hum = !!(st.humano && !A.humanReadiness(Object.assign(A.defaultState(), st), null).sinDatos);
    return evalSimulador({ historico: !!(st.historico && st.historico.anios && st.historico.anios.length && !st.historico.ejemplo), inversion, humano: hum, veredicto: r.verdict, luces: r.lights.map((l) => ({ key: l.key, nombre: l.nombre, valor: l.valor, st: l.estado === 'go' ? 'ok' : l.estado })), deudaEbitda: r.deudaEbitda });
  };
  // Sistema estratégico: indicadores, datos que faltan, ejemplo, ABC, plan de empresa, objetivos y riesgos
  const estDesdeMotor = (realX) => {
    const S = A.strat; if (!S || !S.state || !S.allKpis) return null;
    const out = [], h = hoy(), mod = (id) => S.mod(id);
    // ¿Tiene datos el módulo? Los de resumen (cuadro de mando, auditoría, evolución) los tienen si los tiene algún módulo
    const real = realX == null ? realActiva() : realX, alguno = S.modules.some((m) => m.datos && S.conDatos && S.conDatos(m));
    const conD = (id) => { const m = typeof id === 'string' ? mod(id) : id; return !S.conDatos || !m ? true : m.datos ? S.conDatos(m) : alguno; };
    S.allKpis().forEach((k) => { if (k.sinDato) { out.push({ st: 'nd', peso: 1, t: k.k + ' (' + k.area + '): sin datos', zona: k.mod }); return; } if (!k.st) return; out.push({ st: k.st, peso: 1, t: (k.st === 'stop' ? 'En rojo: ' : k.st === 'warn' ? 'En ámbar: ' : '') + k.k + ' (' + k.area + ')', d: k.st !== 'ok' ? String(k.v || '') : '', zona: k.mod, kpi: k.k, cob: k.mod === 'origen' }); });
    // Datos pendientes: en un módulo con datos es un aviso; en uno sin datos es solo «sin datos» (no puntúa)
    if (S.needStatus) S.modules.forEach((m) => { const f = S.needStatus(m.id).filter((x) => !x.ok); if (f.length) out.push({ st: conD(m) ? 'warn' : 'nd', peso: 1, t: `«${m.nombre}» sin gestionar del todo: ${pl(f.length, 'dato pendiente', 'datos pendientes')}`, d: f.slice(0, 2).map((x) => x.t).join(' · '), zona: m.id, cob: true, inf: `Información sin facilitar: ${f.slice(0, 2).map((x) => String(x.t || '').replace(/^\w/, (c) => c.toLowerCase())).join('; ')}${f.length > 2 ? ` y ${f.length - 2} más` : ''}` }); });
    if (!real) S.modules.forEach((m) => { const d = S.state[m.id]; if (d && d.ejemplo === true) out.push({ st: 'warn', peso: 1, t: `«${m.nombre}» con datos de ejemplo`, d: 'Sustitúyalos por los de la empresa.', zona: m.id, inf: 'Cifras no propias de la empresa' }); });
    const com = S.state.comercial;
    if (com) {
      const ej = com.ejemplo === true, np = (com.productos || []).length, nc = (com.clientes || []).length;
      if (!ej && !np && !nc) out.push({ st: 'nd', peso: 2, t: 'ABC de clientes y productos sin datos', d: 'Cargue las ventas por cliente y por producto.', zona: 'ventas' });
      // Con una sola línea de producto o servicio el ABC por producto no aplica: basta el de clientes
      else if (!ej && np <= 1 && nc) out.push({ st: nc < 5 ? 'warn' : 'ok', peso: 2, t: nc < 5 ? 'ABC de clientes incompleto' : 'ABC de clientes hecho', zona: 'ventas', inf: nc < 5 ? 'Análisis ABC de clientes incompleto (una sola línea de producto o servicio: el ABC por producto no aplica)' : 'Análisis ABC de clientes completo (el ABC por producto no aplica: una sola línea)' });
      else out.push({ st: ej ? 'stop' : np < 3 || nc < 5 ? 'warn' : 'ok', peso: 2, t: ej ? 'El ABC de clientes y productos usa datos de ejemplo' : np < 3 || nc < 5 ? 'ABC de clientes y productos incompleto' : 'ABC de clientes y productos hecho', d: ej ? 'Sin un ABC real no se sabe qué clientes y productos dan el margen.' : np < 3 || nc < 5 ? `${pl(nc, 'cliente', 'clientes')} y ${pl(np, 'producto', 'productos')} cargados.` : '', zona: 'ventas', inf: ej ? 'Análisis ABC sin cifras propias de la empresa' : np < 3 || nc < 5 ? 'Análisis ABC de clientes y productos incompleto' : 'Análisis ABC de clientes y productos completo' });
    }
    const plan = S.state.plan;
    if (plan) {
      const acc = (plan.acciones || []).filter((a) => a.accion), venc = acc.filter((a) => a.estado !== 'Hecha' && a.fin && a.fin < h), sinR = acc.filter((a) => a.estado !== 'Hecha' && (!a.responsable || !a.fin));
      if (!acc.length) out.push({ st: conD('plan') ? 'warn' : 'nd', peso: 2, t: 'El plan de empresa no tiene acciones', d: 'Sin acciones con responsable y fecha, los objetivos no bajan a la operativa.', zona: 'plan', inf: 'Plan sin acciones con responsable y fecha' });
      else out.push({ st: venc.length > 2 ? 'stop' : venc.length ? 'warn' : 'ok', peso: 2, t: venc.length ? `${pl(venc.length, 'acción vencida', 'acciones vencidas')} en el plan de empresa` : 'Plan de empresa al día', zona: 'plan', inf: venc.length ? `${pl(venc.length, 'acción vencida', 'acciones vencidas')} en el plan` : 'Acciones del plan al día' });
      if (sinR.length) out.push({ st: 'warn', peso: 1, t: `${pl(sinR.length, 'acción', 'acciones')} del plan sin responsable o sin fecha`, zona: 'plan', inf: `${pl(sinR.length, 'acción', 'acciones')} del plan sin responsable o sin fecha` });
    }
    const c360 = S.state.c360 || {};
    Object.keys(c360).forEach((id) => { const ob = (c360[id].obj || []).filter((o) => o.meta !== '' && o.meta != null); const mal = ob.filter((o) => !o.fecha || !o.resp); const venc = ob.filter((o) => o.fecha && o.fecha < h); const m = mod(id); if (!m) return;
      if (mal.length) out.push({ st: 'warn', peso: 1, t: `Objetivos de «${m.nombre}» sin fecha o sin responsable (${mal.length})`, d: 'Un objetivo sin fecha ni responsable no se cumple.', zona: id, inf: `Objetivos sin fecha o sin responsable (${mal.length})` });
      if (venc.length) out.push({ st: 'stop', peso: 1, t: `Objetivos de «${m.nombre}» con la fecha vencida (${venc.length})`, zona: id, inf: `Objetivos con la fecha vencida (${venc.length})` }); });
    if (S.madurez360 && A.C360) Object.keys(A.C360).forEach((id) => { const m = mod(id); if (!m) return; let z = null; try { z = S.madurez360(id); } catch (e) { z = null; } if (z && z.score != null) out.push({ st: z.score >= 70 ? 'ok' : z.score >= 50 ? 'warn' : 'stop', peso: 1, t: `Madurez de la gestión en «${m.nombre}»: ${z.score}/100`, zona: id, inf: `Prácticas de gestión: ${z.score}/100` }); });
    S.allRisks().filter((r) => r.nivel >= 15).slice(0, 5).forEach((r) => out.push({ st: 'stop', peso: 1, t: 'Riesgo alto: ' + r.nombre, d: r.mitigacion || '', zona: r.mod, inf: 'Riesgo alto: ' + r.nombre }));
    // Las áreas que no aplican a la empresa no puntúan (ni 0 ni rojo)
    const res = S.noAplica ? out.filter((x) => !S.noAplica(x.zona)) : out;
    /* Una marca por área valorable con su exigencia (esencial, recomendada o no aplica) y si se ha entregado su documentación:
       con ellas la nota del sistema estratégico se calcula igual aquí, con los puntos guardados, que en los informes */
    if (S.AREAS_VALORABLES && S.exigencia && S.entregada) S.AREAS_VALORABLES.forEach((id) => { const m = mod(id); if (!m) return; const ex = S.exigencia(id), ent = ex.k !== 'n' && S.entregada(m);
      res.push({ st: 'area', tipo: 'area', peso: 0, zona: id, n: S.inf && S.inf.titulo ? S.inf.titulo(m) : m.nombre, exig: ex.k, origen: ex.origen, motivo: ex.motivo || '', entregada: ent, falta: !ent && ex.k !== 'n' && S.inf && S.inf.falta ? S.inf.falta(m) : '' }); });
    return res;
  };
  // La nota de una empresa con datos propios se calcula solo con ellos (como sus informes): lo de ejemplo no puntúa
  const propiosDe = (S, real) => { try { if (S && S.inf && S.inf.conPropios) return S.inf.conPropios(() => estDesdeMotor(real)); } catch (e) { /* sin contexto de datos propios */ } return estDesdeMotor(real); };
  // Personas y equipos: plantilla, perfiles, puestos, equipos y acuerdos de liderazgo
  const evalPersonas = (st) => {
    const out = [], h = hoy(), ps = (st && st.personas) || [];
    if (!ps.length) return [{ st: 'nd', peso: 3, t: 'Plantilla sin dar de alta', d: 'Sin personas no hay perfiles, encaje ni equipos.', zona: 'personas' }];
    const conDisc = ps.filter((p) => p.disc).length, pct = conDisc / ps.length;
    // Lo que nadie ha empezado (ningún perfil, ningún puesto, ningún equipo) está sin datos: no es que vaya mal
    out.push({ st: !conDisc ? 'nd' : pct >= 0.8 ? 'ok' : pct >= 0.5 ? 'warn' : 'stop', peso: 2, t: !conDisc ? 'Perfiles DISC sin empezar' : pct >= 0.8 ? 'Perfiles DISC de la plantilla' : `Solo ${conDisc} de ${ps.length} personas con perfil DISC`, zona: pct >= 0.8 ? 'disc' : 'envios' });
    const puestos = (st.puestos || []).length, sinP = ps.filter((p) => !p.puestoId).length;
    out.push({ st: !puestos ? 'nd' : sinP ? 'warn' : 'ok', peso: 2, t: !puestos ? 'Sin puestos definidos' : sinP ? `${pl(sinP, 'persona', 'personas')} sin puesto asignado` : 'Cada persona tiene su puesto', d: !puestos ? 'Sin puestos no se puede medir el encaje persona-puesto.' : '', zona: 'puestos' });
    out.push({ st: (st.equipos || []).length ? 'ok' : 'nd', peso: 1, t: (st.equipos || []).length ? 'Equipos definidos' : 'Sin equipos definidos', zona: 'equipos' });
    const lideres = ps.filter((p) => ps.some((x) => x.responsable === p.id));
    if (lideres.length) {
      const sinTest = lideres.filter((p) => !(p.lid && p.lid.estilo)).length;
      out.push({ st: sinTest ? 'warn' : 'ok', peso: 1, t: sinTest ? `${pl(sinTest, 'responsable', 'responsables')} sin test de estilo de liderazgo` : 'Estilo de liderazgo de los responsables', zona: 'lid-estilo' });
      let venc = 0, acu = 0; ps.forEach((c) => (c.tareas || []).forEach((t) => { if (t.acuerdo) { acu++; if (t.acuerdo.revision && t.acuerdo.revision < h) venc++; } }));
      if (acu) out.push({ st: venc ? 'stop' : 'ok', peso: 2, t: venc ? `${pl(venc, 'acuerdo de liderazgo', 'acuerdos de liderazgo')} con la revisión vencida` : 'Acuerdos de liderazgo al día', zona: 'lid-mapa' });
      else out.push({ st: 'warn', peso: 1, t: 'Sin acuerdos de liderazgo por tarea', zona: 'lid-mapa' });
    }
    return out;
  };
  // Mesa de trabajo: agenda que no se cumple, metas mal planteadas o vencidas, tiempo para lo clave
  const evalMesa = (st) => {
    const out = [], h = hoy(), tareas = (st && st.tareas) || [], metas = ((st && st.metas) || []).filter((m) => m.estado !== 'cumplida');
    // Mesa vacía: sin tareas ni metas no hay nada que puntuar (no es «agenda al día»)
    if (!tareas.length && !((st && st.metas) || []).length) return [{ st: 'nd', peso: 2, t: 'Mesa de trabajo sin tareas ni metas', d: 'Añada tareas o metas para calcular su nota.', zona: 'hoy' }];
    const pend = tareas.filter((t) => t.estado !== 'hecha' && t.estado !== 'noaplica'), atras = pend.filter((t) => t.fecha && t.fecha < h), apl = pend.filter((t) => (t.aplazada || 0) >= 2);
    out.push({ st: atras.length > 3 ? 'stop' : atras.length ? 'warn' : 'ok', peso: 2, t: atras.length ? `La agenda no se cumple: ${pl(atras.length, 'tarea atrasada', 'tareas atrasadas')}` : 'Agenda al día', zona: 'hoy' });
    if (apl.length) out.push({ st: 'warn', peso: 1, t: `${pl(apl.length, 'tarea aplazada', 'tareas aplazadas')} dos veces o más`, d: 'Divídalas, deléguelas o quítelas.', zona: 'bandeja' });
    if (pend.filter((t) => !t.fecha).length > 10) out.push({ st: 'warn', peso: 1, t: `${pend.filter((t) => !t.fecha).length} tareas sin fecha de acción`, zona: 'bandeja' });
    if (!metas.length) out.push({ st: 'warn', peso: 2, t: 'Sin metas SMART activas', d: 'Convierta los objetivos del ecosistema en metas que dependan de quien las ejecuta.', zona: 'metas' });
    metas.forEach((m) => {
      const nombre = m.especifica || m.objetivo || 'sin definir', num = (v) => v !== '' && v != null && isFinite(+String(v).replace(',', '.'));
      const falta = [!(m.especifica || '').trim() && 'qué se hará', !(m.indicador && num(m.valor)) && 'indicador y valor', !m.fecha && 'fecha', !(m.responsable || '').trim() && 'responsable', !(m.beneficio || '').trim() && 'beneficio', !m.solo && 'que dependa solo de quien la ejecuta'].filter(Boolean);
      // Creada por Atalaya con lo que se pudo heredar del objetivo («por completar»): no puntúa hasta que se complete
      const pc = Array.isArray(m.porCompletar) && m.porCompletar.length && [!(m.indicador && num(m.valor)) && 'indicador y valor', !(m.responsable || '').trim() && 'responsable', !(m.beneficio || '').trim() && 'beneficio'].filter(Boolean);
      if (pc && pc.length) out.push({ st: 'nd', peso: 1, t: `Meta por completar: «${nombre}»`, d: 'Falta: ' + pc.join(', ') + '. Hasta completarla no cuenta en la nota.', zona: 'metas', meta: m.id });
      else if (m.fecha && m.fecha < h) out.push({ st: 'stop', peso: 2, t: `Meta vencida sin cumplir: «${nombre}»`, zona: 'metas', meta: m.id });
      else out.push({ st: falta.length > 2 ? 'stop' : falta.length ? 'warn' : 'ok', peso: 1, t: falta.length ? `Meta mal planteada: «${nombre}»` : `Meta SMART: «${nombre}»`, d: falta.length ? 'Falta: ' + falta.join(', ') + '.' : '', zona: 'metas', meta: m.id });
      const accV = (m.acciones || []).filter((a) => a.t && !a.hecha && (a.revisada || a.fecha) && (a.revisada || a.fecha) < h).length;
      if (accV && !(pc && pc.length)) out.push({ st: 'stop', peso: 1, t: `${pl(accV, 'acción vencida', 'acciones vencidas')} en la meta «${nombre}»`, zona: 'metas', meta: m.id });
    });
    const d = new Date(h + 'T12:00:00'), w0 = new Date(d); w0.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const a0 = w0.toISOString().slice(0, 10); const w6 = new Date(w0); w6.setDate(w0.getDate() + 6); const a6 = w6.toISOString().slice(0, 10);
    const sem = tareas.filter((t) => t.hora && t.fecha >= a0 && t.fecha <= a6), mT = sem.reduce((a, t) => a + (+t.dur || 30), 0), mC = sem.filter((t) => t.clave).reduce((a, t) => a + (+t.dur || 30), 0);
    out.push({ st: !mT ? 'warn' : mC / mT >= 0.4 ? 'ok' : mC / mT >= 0.2 ? 'warn' : 'stop', peso: 2, t: !mT ? 'Sin tiempo reservado esta semana' : `${Math.round((mC / mT) * 100)} % del tiempo reservado va a actividades clave`, d: !mT ? 'Reserve horas para su 20 % en la agenda.' : '', zona: !mT ? 'agenda' : 'prioridades' });
    return out;
  };

  /* ---------- Cálculo y caché por empresa ----------
     Cada mundo se calcula con sus datos guardados, se esté en la página que se esté (js/calculo-mundos.js carga solo el motor
     que haga falta). El simulador y el sistema estratégico guardan su resultado en la clave «nota» con la firma de los datos
     con que se calcularon y la fecha: mientras la firma no cambia, se usa ese resultado sin volver a cargar el motor. */
  const VER = 'n6'; // cambia si cambia la forma de calcular: las notas guardadas antes se recalculan
  const memoCache = {};
  const actId = () => (P() && P().empresaId ? P().empresaId() : 'principal');
  const lsDe = (base, id) => (P() && P().k ? P().k(base, id) : base);
  const cargarCache = async (id) => {
    id = id || actId();
    if (memoCache[id]) return memoCache[id];
    let c = lsGet(lsDe('atalaya.nota.v1', id)) || {};
    const Pl = P();
    if (Pl && (Pl.loadDataOf || Pl.loadData)) { try { const r = id === actId() ? await Pl.loadData('nota') : await Pl.loadDataOf('nota', id); if (r && typeof r === 'object') { const eco0 = r._eco, ecoL = c._eco; const series = [c._rumbo, r._rumbo].filter((x) => x && Array.isArray(x.serie)).sort((x, y) => (x.fecha < y.fecha ? -1 : 1)); Object.keys(r).forEach((k) => { if (!c[k] || (r[k] && r[k].fecha > c[k].fecha)) c[k] = r[k]; }); const ecos = [ecoL, eco0].filter((x) => x && Array.isArray(x.serie)); if (ecos.length > 1) c._eco = { fecha: ecos[0].fecha > ecos[1].fecha ? ecos[0].fecha : ecos[1].fecha, serie: ecos[0].serie.concat(ecos[1].serie) }; if (series.length > 1) c._rumbo = { fecha: series[1].fecha, serie: series[0].serie.concat(series[1].serie) }; } } catch (e) { /* local */ } } // las mediciones de dos equipos se suman (rumbo-core deja una por semana)
    memoCache[id] = c; return c;
  };
  const guardarCache = (id, c) => {
    lsSet(lsDe('atalaya.nota.v1', id), c);
    const Pl = P(); if (!Pl) return;
    const pr = id === actId() ? (Pl.saveData && Pl.saveData('nota', c)) : (Pl.saveDataOf && Pl.saveDataOf('nota', id, c));
    if (pr && pr.catch) pr.catch(() => {});
  };
  // Datos guardados de un mundo, de la empresa activa o de otra de la cuenta (cartera)
  const datos = async (k, lsBase, id) => {
    id = id || actId();
    let st = lsGet(lsDe(lsBase, id));
    const Pl = P();
    if (Pl && Pl.loadData) { try { const r = id === actId() ? await Pl.loadData(k) : await Pl.loadDataOf(k, id); if (r) st = r; } catch (e) { /* local */ } }
    return st;
  };
  const calculo = () => (A.calculo && A.calculo.cargar ? Promise.resolve(A.calculo) : new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'js/calculo-mundos.js'; s.onload = () => ok(A.calculo); s.onerror = () => ko(new Error('Sin js/calculo-mundos.js')); (document.head || document.documentElement).appendChild(s);
  }));
  /* Nota de una empresa: la activa (por defecto) o cualquier otra de la cuenta (la cartera las calcula todas).
     Devuelve { global, mundos, fecha } y deja guardado el resumen en la clave «nota» (_global) de esa empresa. */
  /* Autonomía de la empresa (js/rumbo-core.js): mismo criterio de esta nota sobre las comprobaciones que dicen si la empresa
     funciona sin una persona, un cliente o un banco. Con ella se guarda una medición por semana en la clave «nota» (_rumbo):
     es la serie con la que Atalaya puede prever. La empresa modelo y los datos de ejemplo no guardan mediciones. */
  // Datos de ejemplo del sistema estratégico (los usa también la mesa): plan y acciones de la empresa ficticia
  const PLAN_EJ = ['Fabricar soluciones fiables para nuestros clientes industriales'];
  const ACC_EJ = ['Renegociar tarifas con Distribuciones Norte', 'Plan de mantenimiento preventivo en montaje', 'Política de crédito y reclamación de vencidos'];
  const accEjemplo = (txt) => ACC_EJ.some((x) => String(txt || '').trim() === x);
  const planEjemplo = (pl) => !!(pl && (pl.__vacio || PLAN_EJ.some((x) => String(pl.mision || '').includes(x))));
  // El sistema estratégico sin nada de ejemplo: ni el plan ni los clientes con los que se abre por primera vez
  const estPropio = (est) => {
    if (!est) return null;
    const pl = est.plan, com = est.comercial;
    return { plan: pl && !planEjemplo(pl) ? Object.assign({}, pl, { acciones: (pl.acciones || []).filter((a) => a && !accEjemplo(a.accion)) }) : null, comercial: com && com.ejemplo === false && !com.__vacio ? com : null };
  };
  const rumboDe = async (C, cache, o) => {
    if (!A.rumbo || !A.rumbo.comprobar) await C.script('js/rumbo-core.js');
    if (!A.cifras) await C.script('js/cifras.js');
    const R = A.rumbo, sim = o.sim && !o.sim.sinDatos && o.sim.ejemplo === false ? o.sim : null;
    const cifras = sim ? A.cifras.desdeSim(sim, o.ficha) : null;
    const checks = R.comprobar({ sim, est: estPropio(o.est), per: o.per, agenda: o.agenda, cifras, semaforos: cifras ? A.cifras.semaforos(cifras) : [], hoy: hoy() });
    const au = R.autonomia(checks.checks, puntuar), e = o.global == null ? null : Math.round(o.global * 10);
    const m = R.medicion(hoy(), au.n100, e, checks.checks, Object.keys(o.mundos).filter((k) => o.mundos[k].nota != null), VER);
    const antes = R.unir((cache._rumbo && cache._rumbo.serie) || []), propia = !o.modelo && o.real !== false;
    const serie = o.modelo ? R.serieEjemplo(m) : propia ? R.anotar(antes, m) : antes;
    if (propia) cache._rumbo = { fecha: new Date().toISOString(), serie };
    return { autonomia: au, excelencia: e, checks: checks.checks, cumplimiento: checks.cumplimiento, etapa: R.etapa(au.n100, e, checks.checks), serie, serieEjemplo: !!o.modelo, historico: sim ? sim.historico : null, agenda: o.agenda, hoy: hoy() };
  };
  /* Lo guardado del mapa societario: sociedades, riesgos y documentos que faltan. Se guarda cinco minutos: la nota se recalcula
     sola cada medio minuto y el mapa cambia poco. null si no se puede leer */
  const socMemo = {};
  const leerSoc = async (id) => {
    const m = socMemo[id]; if (m && Date.now() - m.t < 3e5) return m.v;
    const Pl = P(); let v = null;
    if (id === 'modelo' || !Pl || Pl.mode !== 'server') {
      let d = lsGet(`atalaya.mapa.${(Pl && Pl.user && Pl.user.id) || 'anon'}.${id}`);
      if (!d && id === 'modelo') try { const C = await calculo(); await C.script('js/mapa/ejemplo.js'); d = window.A360.ejemploMapa('modelo'); } catch (e) { d = null; }
      const de = (c) => Object.entries(d || {}).filter(([k]) => k.startsWith(c + '/')).map(([, x]) => x); v = { sociedades: de('sociedades'), riesgos: de('riesgos'), faltantes: de('faltantes'), cuentas: de('cuentas') };
    } else {
      const una = async (c) => { const r = await fetch(`/api/mapa/${encodeURIComponent(id)}/c/${c}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); return Object.values((await r.json()).docs || {}).map((x) => (typeof x === 'string' ? JSON.parse(x) : x)); };
      try { const [sociedades, riesgos, faltantes, cuentas] = await Promise.all(['sociedades', 'riesgos', 'faltantes', 'cuentas'].map(una)); v = { sociedades, riesgos, faltantes, cuentas }; } catch (e) { v = null; }
    }
    if (v) socMemo[id] = { t: Date.now(), v }; return v;
  };
  const calcularDe = async (id) => {
    const Pl = P(); const act = actId(); id = id || act; const activa = id === act;
    const ficha = (Pl && Pl.empresas && Pl.empresas.lista ? Pl.empresas.lista().find((e) => e.id === id) : null) || (activa && Pl && Pl.empresas && Pl.empresas.activa ? Pl.empresas.activa() : null) || {};
    const real = activa ? realActiva() : !!ficha.datosReales, modelo = !!(ficha.modelo || (Pl && Pl.modelo && Pl.modelo.ID === id));
    const cache = await cargarCache(id), C = await calculo();
    const enApp = activa && pagina() === 'app.html' && A.appApi && A.appApi.getState;
    const enEst = activa && pagina() === 'estrategia.html';
    const [sim, est] = await Promise.all([datos('simulador', 'atalaya.v1', id), MUNDOS.estrategia.puede() ? datos('estrategia', 'atalaya.estrategia.v1', id) : null]);
    const h = hoy();
    const firma = { simulador: C.firma([VER, h, real, enApp ? A.appApi.getState() : sim]), estrategia: C.firma([VER, h, real, modelo, sim, est]) };
    const mundos = {}; let per = null, agenda = null;
    for (const k of Object.keys(MUNDOS)) {
      if (!MUNDOS[k].puede()) continue;
      let puntos = null, motivo = '', fecha = null, vivo = false, parcial = false; // parcial: áreas con nota, pero no las bastantes para la del mundo
      try {
        if (k === 'simulador' || k === 'estrategia') {
          const c0 = cache[k], vale = c0 && c0.firma === firma[k] && Array.isArray(c0.puntos);
          if (k === 'simulador' && enApp) { puntos = simDe(A.appApi.getState(), real); vivo = true; }
          else if (k === 'estrategia' && enEst && A.strat && A.strat.state && A.strat.allKpis) { puntos = propiosDe(A.strat, real); vivo = true; if (A.strat.datosPropios && !A.strat.datosPropios()) motivo = real ? 'faltan los datos de la empresa' : 'datos de ejemplo'; }
          else if (k === 'estrategia' && enEst) { if (c0) { puntos = c0.puntos; motivo = c0.motivo || ''; fecha = c0.fecha; } } // su página aún está cargando
          else if (vale) { puntos = c0.puntos; motivo = c0.motivo || ''; fecha = c0.fecha; }
          else if (k === 'simulador') { await C.cargar('simulador'); puntos = simDe(C.estadoSim(sim), real); }
          else { const r = await C.estrategia(sim, est, { ficha, real, modelo }, (S) => ({ puntos: propiosDe(S, real), propios: S.datosPropios ? S.datosPropios() : true })); puntos = r.puntos; if (!r.propios) motivo = real ? 'faltan los datos de la empresa' : 'datos de ejemplo'; }
          // Cuenta en la que se trabaja: el simulador solo opina de un proyecto de inversión, y nunca entra en las notas de la empresa
          if (k === 'simulador' && real && !modelo) { const s = enApp ? A.appApi.getState() : sim, inv = (s && s.inversion) || {}; if (!(+inv.importe > 0 || (inv.lineas || []).some((l) => +l.importe > 0))) { puntos = []; motivo = 'no hay un proyecto de inversión que simular'; } }
          if (puntos && !fecha) { fecha = new Date().toISOString(); cache[k] = { puntos, fecha, motivo, firma: firma[k] }; }
        }
        if (k === 'personas') { per = (activa && A.personas && A.personas.state) || (await datos('personas', 'atalaya.personas.v1', id)); puntos = evalPersonas(per); vivo = true; }
        if (k === 'mesa') { agenda = await datos('agenda', 'atalaya.agenda.v1', id); puntos = evalMesa(agenda); vivo = true; }
      } catch (e) { console.error(e); puntos = null; }
      if (!puntos && cache[k] && cache[k].puntos) { puntos = cache[k].puntos; motivo = cache[k].motivo || ''; fecha = cache[k].fecha; }
      if (vivo || (puntos && !fecha)) fecha = new Date().toISOString();
      /* Cuenta en la que se trabaja: un área sin su documento no opina. Sus indicadores y riesgos (el saldo a 13 semanas, el IVA de
         un trimestre futuro) saldrían de suposiciones del simulador */
      if (k === 'estrategia' && real && !modelo && puntos) { const ar = puntos.filter((x) => x.tipo === 'area'), sin = new Set(ar.filter((x) => !x.entregada).map((x) => x.zona)); puntos = puntos.filter((x) => x.tipo === 'area' || x.st === 'nd' || !sin.has(x.zona)); }
      const nd = (puntos || []).find((x) => x.st === 'nd' && x.peso >= 2);
      // El sistema estratégico, con su regla de áreas (esenciales y recomendadas entregadas); el resto de mundos, con sus comprobaciones
      let nota = motivo ? null : k === 'estrategia' && tieneAreas(puntos) ? (() => { const e = evalEst(puntos); return e.n100 == null ? null : e.n100 / 10; })() : k === 'personas' && !laMitad(puntos) ? null : notaDe(puntos);
      if (nota == null && !motivo && k === 'personas' && puntos && notaDe(puntos) != null) { motivo = 'faltan perfiles, puestos o equipos para darle nota'; parcial = true; }
      if (nota == null && !motivo && puntos && k === 'estrategia' && tieneAreas(puntos)) { motivo = evalEst(puntos).motivo; parcial = !!motivo; }
      if (nota == null && !motivo && puntos) motivo = nd ? nd.t.charAt(0).toLowerCase() + nd.t.slice(1) : puntos.length ? 'sin comprobaciones con datos' : '';
      mundos[k] = { n: MUNDOS[k].n, nota, puntos: puntos || [], vivo, fecha: puntos ? fecha : null, motivo: nota == null ? motivo : '', parcial, simulado: k === 'simulador' && real && !modelo };
    }
    const ns = Object.values(mundos).map((m) => m.nota).filter((n) => n != null);
    /* La nota de la empresa necesita la economía: sin nota del simulador ni del sistema estratégico, un equipo en verde no dice
       que la empresa vaya bien */
    const base = ['simulador', 'estrategia'].some((k) => mundos[k] && mundos[k].nota != null);
    const r = { motivo: base ? '' : 'faltan las cuentas o los documentos esenciales de la empresa', global: base && ns.length ? Math.round((ns.reduce((a, b) => a + b, 0) / ns.length) * 10) / 10 : null, mundos, actual: activa ? mundoDePagina() : null, fecha: new Date().toISOString(), id };
    // Hacia dónde va: autonomía, etapa y serie de mediciones. Si falla, la nota no se pierde
    const pideRumbo = (g) => rumboDe(C, cache, { sim, est, per, agenda, ficha, global: g, mundos, modelo, real: !!(sim && sim.ejemplo === false && !sim.sinDatos) });
    /* Las notas de la empresa (js/notas.js): documental, societaria, de gobierno y operativa, y la global según si protege a la
       familia y si tiene liquidez, rentabilidad y crecimiento. La de cada mundo sigue sirviendo para saber dónde se trabaja */
    try {
      if (!A.notas) await C.script('js/notas.js'); if (!A.ecosistema || !A.ecosistema.puntosMapa) await C.script('js/ecosistema-core.js');
      const conMapa = !(Pl && Pl.puede) || Pl.puede('mapa'), filial = ficha.rol === 'filial' || !!ficha.grupo, soc = conMapa && !filial ? await leerSoc(id) : null, checks = await pideRumbo(null).catch(() => null);
      const ev = mundos.estrategia && !/ejemplo/.test(mundos.estrategia.motivo || '') && tieneAreas(mundos.estrategia.puntos) ? evalEst(mundos.estrategia.puntos).esenciales : null;
      // En una cuenta real, liquidez, rentabilidad y crecimiento salen de hechos con documento (js/foto-core.js), no del simulador
      if (real && !modelo) { await C.script('js/foto-core.js'); await C.script('js/foto-datos.js'); r.hechos = await A.foto.hechosDe(id); }
      r.notas = A.notas.construir({ mundos, hechos: r.hechos || null, checks: checks ? checks.checks : [], soc, puntosMapa: soc ? A.ecosistema.puntosMapa(soc) : null, mapa: !conMapa ? 'fuera' : filial ? 'cabecera' : '', esenciales: ev, puntuar });
      r.global = r.notas.global; r.motivo = r.notas.motivo;
    } catch (e) { console.error(e); r.notas = null; }
    // Resumen con fecha para quien solo lee la clave «nota»: la nota de la empresa y la de cada mundo
    cache._global = { nota: r.global, fecha: r.fecha, mundos: Object.fromEntries(Object.entries(mundos).map(([k, m]) => [k, { nota: m.nota, fecha: m.fecha, rojos: m.puntos.filter((x) => x.st === 'stop').length }])) };
    try { r.rumbo = await pideRumbo(r.global); if (r.rumbo.autonomia) cache._global.rumbo = { a: r.rumbo.autonomia.n100, e: r.rumbo.excelencia, etapa: r.rumbo.etapa.n, i: r.rumbo.etapa.i }; } catch (e) { console.error(e); r.rumbo = null; }
    // Foto semanal de la nota de cada carpeta (mapa del ecosistema): con ella se sabe cuál va a mejor o a peor
    try {
      if (!A.ecosistema || !A.ecosistema.fotos) await C.script('js/ecosistema-core.js');
      const EC = A.ecosistema, m = EC.fotos(r, puntuar, evalEst), h0 = hoy(), serie = EC.unir((cache._eco && cache._eco.serie) || []);
      if (modelo) r.eco = { hoy: h0, serie: [], antes: EC.fotoEjemplo(m, h0) };
      else { r.eco = { hoy: h0, ver: VER, serie: EC.anotar(serie, { f: h0, v: VER, m }) }; if (Object.keys(m).length) cache._eco = { fecha: new Date().toISOString(), serie: r.eco.serie }; }
    } catch (e) { console.error(e); r.eco = null; }
    guardarCache(id, cache);
    return r;
  };
  let ultima = null;
  A.nota = A.nota || {};
  A.nota.leerMapa = leerSoc; // { sociedades, riesgos, faltantes, cuentas } del mapa societario de una empresa, o null
  A.nota.planEjemplo = planEjemplo; A.nota.accEjemplo = accEjemplo;
  A.nota.REGLA = 'Cada nota responde a una pregunta. Documental: lo entregado sobre lo que hace falta; 10 es que está toda la documentación. Estructura societaria, órgano de gobierno y estructura operativa: sus comprobaciones, verde 1, ámbar 0,5 y rojo 0 según su peso. Global: si la empresa protege a la familia, si tiene liquidez, si es rentable y si puede crecer, con peso 3, 3, 2 y 1; con la familia o la liquidez por debajo de 5 no pasa de 4,9. Lo que no tiene datos no puntúa: un papel que falta baja la documental y ninguna otra.';
  // La regla con la nota real del caso (en lugar de una cifra de ejemplo)
  A.nota.regla = () => A.nota.REGLA;
  // Fecha en que se calculó la nota de un mundo
  A.nota.fechaTxt = (m) => { if (!m || !m.fecha) return 'Sin datos con los que calcularla'; const d = new Date(m.fecha); return (m.vivo ? 'Ahora · ' : 'Calculada el ') + d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
  A.nota.puntuar = puntuar;
  A.nota.estrategia = () => estDesdeMotor();
  A.nota.personas = (st) => evalPersonas(st);
  // Nota de un conjunto de módulos del sistema estratégico (un área, un módulo o todos)
  // Sin lista: la nota del sistema estratégico completo, con la regla de áreas (la misma del cuadro de mando y de los informes)
  A.nota.modulos = (ids) => { if (!ids && A.strat && A.strat.datosPropios && A.strat.state && !A.strat.datosPropios()) return null; const p = propiosDe(A.strat); if (!p) return null; if (!ids && tieneAreas(p)) { const r = puntuar(p, true) || {}; return Object.assign(r, { n100: evalEst(p).n100, n10: evalEst(p).n100 == null ? null : evalEst(p).n100 / 10, eval: evalEst(p) }); } const set = ids ? new Set([].concat(ids)) : null;
    // Un área sola, con la misma regla: sin documentación, sin entregar o que no aplica, sin nota
    if (set && set.size === 1) { const mk = p.find((x) => x.tipo === 'area' && set.has(x.zona)); if (mk && mk.exig === 'n') return null; if (mk && !mk.entregada) return null; }
    return puntuar(set ? p.filter((x) => set.has(x.zona)) : p); };
  A.nota.evaluacion = (puntos) => evalEst(puntos || propiosDe(A.strat));
  A.nota.REGLA_EST = 'La nota del sistema estratégico es la media de las áreas que su empresa debe entregar (esenciales) y de las recomendadas que ha entregado. Un área sin documentación no tiene nota ni la baja, y las que no aplican a su empresa quedan fuera. Con menos de la mitad de las esenciales entregadas no hay nota. Cada área se valora con sus comprobaciones: verde 1, ámbar 0,5 y rojo 0.';
  // Un único recuento en toda Atalaya: «N comprobaciones: x verdes / y ámbar / z rojas / w sin datos»
  A.nota.desglose = (r) => (r && r.total ? `${pl(r.total, 'comprobación', 'comprobaciones')}: ${r.verdes} ${r.verdes === 1 ? 'verde' : 'verdes'} / ${r.ambar} ámbar / ${r.rojos} ${r.rojos === 1 ? 'roja' : 'rojas'} / ${r.sinDatos || 0} sin datos` : 'sin comprobaciones');
  // Un cálculo cada vez por empresa: las llamadas que llegan mientras tanto reciben el mismo resultado
  const enCurso = {};
  A.nota.calcularDe = (id) => { id = id || actId(); if (!enCurso[id]) enCurso[id] = calcularDe(id).finally(() => { delete enCurso[id]; }); return enCurso[id]; };
  A.nota.calcular = async () => { const r = await A.nota.calcularDe(actId()); ultima = r; return r; };

  /* ---------- Interfaz: indicador en la cabecera y desplegable de puntos a tratar ---------- */
  let chip = null, panel = null, filtro = null;
  const ir = (mundo, zona, meta) => {
    cerrar();
    if (mundo === mundoDePagina()) {
      if (mundo === 'mesa' && meta && A.mesa && A.mesa.abrirMeta) { A.mesa.abrirMeta(meta); return; }
      if (A.assistant && A.assistant.guia && zona) { A.assistant.guia.irZona(zona); return; }
      const el = document.getElementById(zona); if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (mundo === 'mesa' && meta) { try { sessionStorage.setItem('atalaya.mesa.meta', meta); } catch (e) { /* nada */ } }
    location.href = MUNDOS[mundo].url + (zona ? '#' + zona : '');
  };
  const pintarChip = () => {
    if (!chip || !ultima) return;
    const m = ultima.actual && ultima.mundos[ultima.actual];
    chip.innerHTML = `<span class="nt-n ${stDeNota(ultima.global)}${ultima.global == null ? ' nt-vacia' : ''}">${ultima.global == null ? 'Sin nota' : fmt(ultima.global)}</span><small>Empresa</small>${m ? `<span class="nt-sep"></span><span class="nt-n ${stDeNota(m.nota)}${m.nota == null ? ' nt-vacia' : ''}">${m.nota == null ? 'Sin nota' : fmt(m.nota)}</span><small>Este mundo</small>` : ''}`;
    chip.title = 'Nota global de 0 a 10 (protección de la familia, liquidez, rentabilidad y crecimiento) y nota de este mundo. Se recalcula al guardar' + (ultima.fecha ? ' (última: ' + new Date(ultima.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ')' : '') + ': toque para ver los puntos a tratar';
  };
  /* Las notas, con su pregunta: la usan el panel de la cabecera y el tablero general (js/tablero.js) */
  const notasHTML = (r, op) => {
    if (!r) return ''; const cel = (x) => `<a class="nn-c ${x.st}" href="${esc(x.href)}"><span class="nn-n">${x.nota == null ? '—' : fmt(x.nota)}</span><span><b>${esc(x.n)}</b><small>${esc(x.nota == null ? x.motivo.replace(/^./, (c) => c.toUpperCase()) : x.k === 'documental' ? x.detalle : x.peor.length ? x.peor[0].t.replace(/^En (rojo|ámbar): /, '') : 'Nada en rojo ni en ámbar')}</small></span></a>`;
    return `<div class="nn${op && op.ancho ? ' ancho' : ''}"><div class="nn-g"><div class="nt-k">En qué se basa la global</div>${r.pilares.map(cel).join('')}</div><div class="nn-g"><div class="nt-k">Papeles y órganos de la empresa</div>${r.notas.map(cel).join('')}</div></div>`;
  };
  A.nota.notasHTML = notasHTML;
  const pintarPanel = () => {
    if (!panel || !ultima) return;
    const ks = Object.keys(ultima.mundos);
    const ORD = { stop: 0, warn: 1, nd: 2 };
    // Del sistema estratégico, las áreas esenciales sin documentación se listan en gris con el documento que falta: bajan la documental
    const ptos = ks.filter((k) => !filtro || k === filtro).flatMap((k) => ultima.mundos[k].puntos.filter((x) => x.st !== 'ok' && (x.tipo !== 'area' || (x.exig === 'e' && !x.entregada))).map((x) => Object.assign({ mundo: k }, x, x.tipo === 'area' ? { st: 'nd', peso: 3, t: `Falta el documento · ${x.n}: ${x.falta}` } : {})))
      .sort((a, b) => (a.st === b.st ? (b.peso || 1) - (a.peso || 1) : (ORD[a.st] || 0) - (ORD[b.st] || 0)));
    const rojos = ptos.filter((x) => x.st === 'stop').length, nds = ptos.filter((x) => x.st === 'nd').length;
    panel.innerHTML = `<div class="nt-head"><div><div class="nt-k">Nota global${ultima.notas && ultima.notas.provisional ? ' · provisional' : ''}</div><div class="nt-big ${stDeNota(ultima.global)}">${ultima.global == null ? 'Sin nota' : fmt(ultima.global)}${ultima.global == null ? '' : '<small>/10</small>'}</div>${ultima.notas ? `<p class="nt-exp" style="margin:4px 0 0">${esc(A.notas.frase(ultima.notas))}</p>` : ''}</div><span class="ml-sp"></span><button class="icon-btn" data-x aria-label="Cerrar">×</button></div>
      ${notasHTML(ultima.notas)}
      <div class="nt-k">Por mundos</div><p class="nt-exp">Dónde se trabaja cada cosa. Cada mundo puntúa sus comprobaciones: verde suma, ámbar suma la mitad y rojo no suma; lo que no tiene datos no puntúa, y un mundo sin datos propios no tiene nota. En el sistema estratégico la nota es la media de las áreas esenciales para su empresa y de las recomendadas que ha entregado: un área esencial sin documentación no puntúa.</p>
      <div class="nt-mundos">${ks.map((k) => { const m = ultima.mundos[k]; return `<button class="nt-m ${filtro === k ? 'on' : ''} ${k === ultima.actual ? 'aqui' : ''}" data-f="${k}"><b class="${stDeNota(m.nota)}">${m.nota == null ? '—' : fmt(m.nota)}</b><span>${esc(m.n)}</span><small>${m.nota == null ? (m.fecha ? 'Sin nota' + (m.motivo ? ': ' + esc(m.motivo) : '') + ' · ' + esc(A.nota.fechaTxt(m)) : 'Sin nota: sin datos con los que calcularla') : esc(A.nota.desglose(puntuar(m.puntos))) + ' · ' + esc(A.nota.fechaTxt(m))}</small></button>`; }).join('')}</div>
      <div class="nt-k">${filtro ? 'Puntos a tratar en ' + esc(ultima.mundos[filtro].n) : 'Puntos a tratar'} · ${pl(rojos, 'en rojo', 'en rojo')}, ${ptos.length - rojos - nds} en ámbar, ${nds} sin datos</div>
      <p class="nt-exp"><a href="tablero.html#ecosistema">Ver el mapa del ecosistema</a></p>
      <ol class="nt-list">${ptos.slice(0, 40).map((x, i) => `<li><button data-i="${i}" class="nt-p ${x.st}"><i${x.st === 'nd' ? ' style="background:var(--muted);opacity:.6"' : ''}></i><span><b>${esc(x.t)}</b>${x.d ? `<small>${esc(x.d)}</small>` : ''}<em>${esc(MUNDOS[x.mundo].n)}</em></span><span class="nt-go">→</span></button></li>`).join('') || '<li class="nt-vacio">Nada en rojo ni en ámbar.</li>'}</ol>
      ${ptos.length > 40 ? `<p class="nt-exp">Y ${ptos.length - 40} más.</p>` : ''}`;
    panel.querySelector('[data-x]').onclick = cerrar;
    panel.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtro = filtro === b.dataset.f ? null : b.dataset.f; pintarPanel(); }));
    panel.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const x = ptos[+b.dataset.i]; ir(x.mundo, x.zona, x.meta); }));
  };
  const abrir = async () => {
    if (!panel) { panel = document.createElement('div'); panel.className = 'nt-panel glass'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Nota de la empresa'); document.body.appendChild(panel); panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); }); }
    filtro = null; panel.hidden = false; await A.nota.refrescar(); pintarPanel(); chip && chip.setAttribute('aria-expanded', 'true');
  };
  const cerrar = () => { if (panel) panel.hidden = true; chip && chip.setAttribute('aria-expanded', 'false'); };
  A.nota.abrir = abrir; A.nota.cerrar = cerrar;
  const enGrupo = () => !!(A.vistaGrupo && A.vistaGrupo.activa()); // la vista de grupo no tiene nota: la nota es de cada sociedad
  A.nota.refrescar = async () => { if (enGrupo()) return null; try { await A.nota.calcular(); } catch (e) { console.error(e); } pintarChip(); if (panel && !panel.hidden) pintarPanel(); return ultima; };
  A.nota.ultima = () => ultima;
  // Fotos de una carpeta hechas al «Poner al día» (js/puesta.js): una por día, las doce últimas, en la clave «nota» (_fotos)
  A.nota.fotos = (clave) => { const c = memoCache[actId()], f = c && c._fotos && c._fotos.de; return (f && f[clave]) || []; };
  A.nota.guardarFoto = (clave, foto) => { const id = actId(), c = memoCache[id]; if (!c) return; const de = Object.assign({}, c._fotos && c._fotos.de); de[clave] = (de[clave] || []).filter((x) => x.f !== foto.f).concat([foto]).slice(-12); c._fotos = { fecha: new Date().toISOString(), de }; guardarCache(id, c); };

  const iniciar = async () => {
    if (!mundoDePagina() || enGrupo()) return;
    const P0 = P(); if (P0 && P0.ready) await P0.ready;
    const acc = document.querySelector('.topbar .account'); if (!acc) return;
    chip = document.createElement('button'); chip.className = 'nt-chip'; chip.type = 'button'; chip.setAttribute('aria-expanded', 'false'); chip.innerHTML = '<span class="nt-n">…</span><small>Nota</small>';
    acc.parentNode.insertBefore(chip, acc);
    chip.onclick = () => (panel && !panel.hidden ? cerrar() : abrir());
    // La ruta del evento se fija al pulsar: el botón puede repintarse antes de que el clic llegue aquí
    document.addEventListener('click', (e) => { const ruta = e.composedPath ? e.composedPath() : [e.target]; if (panel && !panel.hidden && !ruta.includes(panel) && !ruta.includes(chip)) cerrar(); });
    // Espera a que el mundo cargue sus datos y recalcula de vez en cuando (los cambios se reflejan solos)
    setTimeout(() => A.nota.refrescar(), 2500);
    setInterval(() => { if (!document.hidden) A.nota.refrescar(); }, 30000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
