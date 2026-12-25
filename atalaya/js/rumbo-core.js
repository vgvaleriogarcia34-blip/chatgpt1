/* Atalaya 360° · Rumbo · motor de previsión (sin pantalla)
   Dice hacia dónde va la empresa en dos ejes y cuánto se puede fiar uno de esa previsión.
   · Excelencia: es la nota de la empresa (js/nota.js) sobre 100. No hay otra nota.
   · Autonomía: cuánto funciona la empresa sin una persona, un cliente o un banco concretos. Son comprobaciones con datos que
     Atalaya ya tiene (simulador, estrategia, personas y mesa), puntuadas con el MISMO criterio de la nota (verde 1, ámbar 0,5,
     rojo 0, por su peso; «sin datos» no puntúa). Los umbrales son los de los módulos de donde sale cada dato.
   Previsiones, todas deterministas (sin IA) y con su margen:
   1. Inercia: tendencia de las mediciones guardadas (Theil-Sen, la mediana de las pendientes). Solo con tres o más mediciones
      comparables que cubran al menos ocho semanas; nunca más allá del doble de lo observado ni de un año.
   2. Con lo comprometido: qué cambia si se cumplen, en su fecha, las metas vinculadas a cada comprobación. El valor central se
      pondera con el cumplimiento real de la empresa; sin historial de cumplimiento se da solo la horquilla.
   3. Cuentas: tendencia anual de cada cifra (tres ejercicios o más) y el primer año en que cruza un límite.
   Cada previsión se comprueba a sí misma: se quita la última medición, se predice con las anteriores y se enseña el error.
   Todo son funciones puras de datos guardados: lo que se ve en una pantalla se puede calcular igual en otra. */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const R = (A.rumbo = A.rumbo || {});
  R.VER = 'r1'; // cambia si cambia la forma de medir: las mediciones de otra versión no se comparan
  const DIA = 864e5;
  const num = (v) => { if (v == null || v === '') return null; const x = typeof v === 'number' ? v : +String(v).replace(/\./g, '').replace(',', '.'); return isFinite(x) ? x : null; };
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DIA);
  const mas = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
  const lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const mediana = (l) => { const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  R.dias = dias; R.mas = mas;

  /* ---------- Comprobaciones de autonomía ---------- */
  R.PILARES = {
    decisiones: { n: 'Decisiones', d: 'Que se decida sin esperar a una persona.' },
    metodo: { n: 'Método', d: 'Que el trabajo esté escrito, comprometido y se cumpla.' },
    relevo: { n: 'Relevo', d: 'Que cada puesto clave tenga quien lo cubra.' },
    economia: { n: 'Independencia económica', d: 'Que un cliente o un banco no decidan por la empresa.' }
  };
  const alto = (v, ok, warn) => (v >= ok ? 'ok' : v >= warn ? 'warn' : 'stop');
  const bajo = (v, ok, warn) => (v <= ok ? 'ok' : v <= warn ? 'warn' : 'stop');
  /* d: { sim, est, per, agenda, cifras, semaforos, hoy }. sim, est y per, solo si son datos propios (null si son de ejemplo) */
  R.comprobar = (d) => {
    const h = d.hoy, out = [];
    const add = (o) => out.push(Object.assign({ peso: 1, st: 'nd', v: '', falta: '' }, o));
    const hu = d.sim && d.sim.humano ? d.sim.humano : null, hay = !!hu && Object.keys(hu).some((k) => ['mandos', 'mandosFormados', 'dependencia', 'procesos', 'rotacion', 'clima', 'polivalencia', 'absentismo', 'horasExtra', 'sucesion'].includes(k) && num(hu[k]) !== null && num(hu[k]) !== 0);
    const H = (k) => (hay ? num(hu[k]) : null);
    const dHum = { mundo: 'simulador', zona: 'humano', fuente: 'Simulador · Sistema humano', falta: 'Responda las preguntas del sistema humano en el simulador.' };
    // Decisiones
    const dep = H('dependencia');
    add(Object.assign({ id: 'dependencia', pilar: 'decisiones', peso: 3, t: 'Decisiones que pasan por el fundador', v: dep == null ? '' : `${dep} de 100`, st: dep == null ? 'nd' : bajo(dep, 30, 50), meta: '30 de 100 o menos',
      hacer: 'Repartir las decisiones: quién decide qué y hasta qué importe', como: 'Haga una lista de las decisiones de una semana, asigne cada una a un responsable con un límite de importe y revise el resultado cada quince días.', indicador: 'Decisiones que pasan por la dirección (de cada 100)', actual: dep, valor: 30, unidad: 'de 100' }, dHum));
    // Prueba de ausencia: la única medida directa de autonomía. Cuenta la última de los últimos doce meses
    const aus = ((d.agenda && d.agenda.ausencias) || []).filter((x) => x && x.fecha && x.fecha <= h && dias(x.fecha, h) <= 365).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    add({ id: 'ausencia', pilar: 'decisiones', peso: 3, t: 'Prueba de ausencia de la dirección', v: aus ? `${pl(+aus.dias, 'día laborable', 'días laborables')}, ${pl(+aus.esperaron || 0, 'decisión esperó', 'decisiones esperaron')}` : '', st: !aus ? 'nd' : +aus.dias >= 10 && !(+aus.esperaron > 0) ? 'ok' : +aus.dias >= 5 && +aus.esperaron <= 3 ? 'warn' : 'stop', meta: '10 días laborables sin que nada espere',
      hacer: 'Hacer una prueba de ausencia', como: 'Fije una semana en la que la dirección no intervenga. Al volver, cuente las decisiones que la esperaron: esa lista es lo siguiente que hay que delegar.', indicador: 'Días laborables que la empresa funciona sin la dirección', actual: aus ? +aus.dias : '', valor: 10, unidad: 'días', mundo: 'rumbo', zona: 'ausencia', fuente: 'Rumbo · prueba anotada por la empresa', falta: 'Anote aquí la primera prueba cuando la haga.' });
    const man = H('mandosFormados'), nMan = H('mandos');
    add(Object.assign({ id: 'mandos', pilar: 'decisiones', peso: 1, t: 'Mandos formados para dirigir', v: man == null ? '' : nMan ? `${man} % de ${pl(nMan, 'mando', 'mandos')}` : 'Sin mandos intermedios', st: man == null ? 'nd' : !nMan ? 'stop' : alto(man, 50, 25), meta: '50 % o más',
      hacer: 'Formar a los mandos en dirección de personas', como: 'Empiece por quien ya dirige a más personas. Después de cada sesión, un acuerdo concreto que aplicar esa semana.', indicador: 'Mandos formados en gestión', actual: man, valor: 50, unidad: '%' }, dHum));
    // Trabajo abierto con responsable: de quién depende
    const abiertas = [], pasadas = { hechas: 0, vencidas: 0 };
    const mete = (resp, fecha, hecha, fHecha) => {
      if (!hecha) abiertas.push({ resp: norm(resp), nombre: String(resp || '').trim(), fecha: fecha || '' });
      if (hecha) pasadas.hechas++; else if (fecha && fecha < h) pasadas.vencidas++;
    };
    const plan = d.est && d.est.plan && Array.isArray(d.est.plan.acciones) ? d.est.plan.acciones.filter((a) => a && a.accion) : [];
    plan.forEach((a) => mete(a.responsable, a.fin, a.estado === 'Hecha'));
    ((d.agenda && d.agenda.metas) || []).filter((m) => m && !m.ejemplo && (m.especifica || m.objetivo)).forEach((m) => mete(m.responsable, m.fecha, m.estado === 'cumplida'));
    ((d.agenda && d.agenda.tareas) || []).filter((t) => t && !t.ejemplo && t.t && t.estado !== 'noaplica' && !(t.oid && /^estrategia:/.test(t.oid))).forEach((t) => mete(t.delegadoA || t.resp, t.fecha, t.estado === 'hecha'));
    const conResp = abiertas.filter((x) => x.resp), porP = {}; conResp.forEach((x) => { porP[x.resp] = (porP[x.resp] || 0) + 1; });
    const top = Object.keys(porP).sort((a, b) => porP[b] - porP[a])[0], pTop = conResp.length >= 5 ? Math.round((porP[top] / conResp.length) * 100) : null;
    const dMesa = { mundo: 'mesa', zona: 'bandeja', fuente: 'Mesa de trabajo y plan de empresa' };
    add(Object.assign({ id: 'reparto', pilar: 'decisiones', peso: 2, t: 'Reparto del trabajo comprometido', v: pTop == null ? '' : `${conResp.find((x) => x.resp === top).nombre} lleva el ${pTop} %`, st: pTop == null ? 'nd' : bajo(pTop, 40, 60), meta: 'Nadie con más del 40 %',
      hacer: 'Repartir las tareas y metas abiertas', como: 'Pase a otra persona lo que no exija a quien más carga lleva. Anote quién lo hace y cuándo se revisa.', indicador: 'Trabajo abierto en manos de una sola persona', actual: pTop, valor: 40, unidad: '%', falta: 'Hacen falta al menos cinco tareas, metas o acciones abiertas con responsable.' }, dMesa));
    // Método
    const pro = H('procesos');
    add(Object.assign({ id: 'procesos', pilar: 'metodo', peso: 2, t: 'Procesos críticos escritos', v: pro == null ? '' : `${pro} %`, st: pro == null ? 'nd' : alto(pro, 61, 44), meta: '61 % o más',
      hacer: 'Escribir los procesos críticos', como: 'Uno por quincena: quien lo hace lo cuenta, otra persona lo escribe y un tercero lo prueba sin ayuda.', indicador: 'Procesos críticos documentados', actual: pro, valor: 61, unidad: '%' }, dHum));
    const comp = abiertas.filter((x) => x.resp && x.fecha).length, pComp = abiertas.length >= 5 ? Math.round((comp / abiertas.length) * 100) : null;
    add(Object.assign({ id: 'compromiso', pilar: 'metodo', peso: 1, t: 'Trabajo con responsable y fecha', v: pComp == null ? '' : `${pComp} %`, st: pComp == null ? 'nd' : alto(pComp, 80, 50), meta: '80 % o más',
      hacer: 'Poner responsable y fecha a todo lo abierto', como: 'Diez minutos cada lunes: lo que no tenga responsable y fecha se completa o se descarta.', indicador: 'Trabajo abierto con responsable y fecha', actual: pComp, valor: 80, unidad: '%', falta: 'Hacen falta al menos cinco tareas, metas o acciones abiertas.' }, dMesa));
    const nCum = pasadas.hechas + pasadas.vencidas, cum = nCum >= 5 ? pasadas.hechas / nCum : null;
    add(Object.assign({ id: 'cumplimiento', pilar: 'metodo', peso: 2, t: 'Lo comprometido se cumple', v: cum == null ? '' : `${Math.round(cum * 100)} % (${pasadas.hechas} de ${nCum})`, st: cum == null ? 'nd' : alto(cum * 100, 80, 50), meta: '80 % o más',
      hacer: 'Cerrar o replanificar lo vencido', como: 'Revise lo vencido una vez por semana y decida: se hace, se delega o se quita.', indicador: 'Compromisos cumplidos sobre los que ya vencieron', actual: cum == null ? '' : Math.round(cum * 100), valor: 80, unidad: '%', falta: 'Hacen falta al menos cinco compromisos hechos o vencidos.' }, dMesa));
    // Relevo
    const suc = H('sucesion'), pol = H('polivalencia'), sc = suc == null ? null : lim(suc * 0.65 + (pol || 0) * 0.55, 0, 100);
    add(Object.assign({ id: 'sucesion', pilar: 'relevo', peso: 2, t: 'Puestos clave con sustituto y polivalencia', v: suc == null ? '' : `${suc} % con sustituto, ${pol || 0} % polivalente`, st: sc == null ? 'nd' : alto(sc, 70, 50), meta: 'Por ejemplo, 80 % con sustituto y 35 % de polivalencia',
      hacer: 'Preparar un sustituto para cada puesto clave', como: 'Empiece por el puesto que pararía la empresa. El sustituto lo cubre primero un día, después una semana.', indicador: 'Puestos clave con sustituto preparado', actual: suc, valor: 80, unidad: '%' }, dHum));
    const crit = ((d.per && d.per.puestos) || []).filter((q) => q && q.critico), ps = (d.per && d.per.personas) || [];
    const cub = crit.filter((q) => ps.some((p) => p.puestoId === q.id) && q.sucesor && ps.some((p) => p.id === q.sucesor)).length, pC = crit.length ? Math.round((cub / crit.length) * 100) : null;
    add({ id: 'criticos', pilar: 'relevo', peso: 2, t: 'Puestos críticos con sucesor nombrado', v: pC == null ? '' : `${cub} de ${crit.length}`, st: pC == null ? 'nd' : alto(pC, 100, 50), meta: 'Todos',
      hacer: 'Nombrar sucesor en los puestos críticos', como: 'En Personas y equipos, abra cada puesto crítico y elija a quien puede asumirlo. Si no hay nadie, ese es el siguiente plan de formación.', indicador: 'Puestos críticos con sucesor', actual: crit.length ? cub : '', valor: crit.length || '', unidad: 'puestos', mundo: 'personas', zona: 'puestos', fuente: 'Personas y equipos · Puestos', falta: 'Marque los puestos críticos en Personas y equipos.' });
    // Independencia económica: los semáforos son los de las cifras de la empresa y del ABC de clientes
    const cl = d.est && d.est.comercial && d.est.comercial.ejemplo !== true ? (d.est.comercial.clientes || []).filter((c) => num(c.ventas) > 0) : [], tot = cl.reduce((a, c) => a + num(c.ventas), 0), mayor = cl.slice().sort((a, b) => num(b.ventas) - num(a.ventas))[0];
    const pCl = cl.length >= 3 ? Math.round((num(mayor.ventas) / tot) * 1000) / 10 : null;
    add({ id: 'cliente', pilar: 'economia', peso: 2, t: 'Peso del primer cliente', v: pCl == null ? '' : `${dec(pCl)} % · ${mayor.nombre || 'sin nombre'}`, st: pCl == null ? 'nd' : bajo(pCl, 15, 25), meta: '15 % o menos',
      hacer: 'Reducir el peso del primer cliente', como: 'No se trata de venderle menos: haga crecer a los tres siguientes y firme por escrito las condiciones con el primero.', indicador: 'Ventas al primer cliente', actual: pCl == null ? '' : pCl, valor: 15, unidad: '%', mundo: 'estrategia', zona: 'ventas', fuente: 'Sistema estratégico · ABC de clientes', falta: 'Cargue las ventas por cliente.' });
    const sem = (k) => (d.semaforos || []).find((s) => s.k === k), sD = sem('deudaEbitda'), sC = sem('caja'), dCif = { mundo: 'simulador', zona: 'empresa', fuente: 'Cifras de la empresa', falta: 'Cargue las cuentas de la empresa.' };
    const sinDeuda = d.cifras && !d.cifras.sinDatos && d.cifras.deuda === 0;
    add(Object.assign({ id: 'deuda', pilar: 'economia', peso: 1, t: 'Años de beneficio para pagar la deuda', v: sD ? sD.v : sinDeuda ? 'Sin deuda' : '', st: sD ? sD.st : sinDeuda ? 'ok' : 'nd', meta: '3 veces el EBITDA o menos',
      hacer: 'Ajustar la deuda a lo que genera el negocio', como: 'Revise plazos y pólizas con el banco y dedique la caja que libere el cobro a reducir la de corto plazo.', indicador: 'Deuda neta sobre EBITDA', actual: d.cifras && d.cifras.deudaEbitda != null ? Math.round(d.cifras.deudaEbitda * 10) / 10 : '', valor: 3, unidad: 'veces' }, dCif));
    add(Object.assign({ id: 'caja', pilar: 'economia', peso: 1, t: 'Caja en meses de costes', v: sC ? sC.v : '', st: sC ? sC.st : 'nd', meta: '2 meses o más',
      hacer: 'Hacer colchón de caja', como: 'Cobrar antes suele ser lo más rápido: facture por hitos y reclame lo vencido cada semana.', indicador: 'Caja en meses de costes de estructura', actual: d.cifras && d.cifras.mesesCaja != null ? Math.round(d.cifras.mesesCaja * 10) / 10 : '', valor: 2, unidad: 'meses' }, dCif));
    return { checks: out, cumplimiento: cum == null ? null : { r: cum, hechas: pasadas.hechas, total: nCum } };
  };

  /* Nota de autonomía con el criterio de la casa (puntuar = A.nota.puntuar). Hace falta la dependencia y datos en al menos
     tres de los cuatro pilares: con menos no se da una cifra, se dice qué falta */
  R.autonomia = (checks, puntuar) => {
    const con = checks.filter((x) => x.st !== 'nd'), pil = new Set(con.map((x) => x.pilar)), dep = con.some((x) => x.id === 'dependencia');
    const base = { con: con.length, total: checks.length, faltan: checks.filter((x) => x.st === 'nd') };
    if (!dep || pil.size < 3) return Object.assign(base, { n100: null, motivo: !dep ? 'falta saber cuánto depende la empresa del fundador' : `solo hay datos de ${pl(pil.size, 'pilar', 'pilares')} de cuatro` });
    const r = puntuar(con);
    return Object.assign(base, { n100: r.n100, st: r.st, motivo: '' });
  };
  // Lo que cambia la autonomía si unas comprobaciones pasan a verde (las que no tienen datos no se dan por buenas)
  R.siVerde = (checks, ids, puntuar) => { const s = new Set(ids); const r = puntuar(checks.filter((x) => x.st !== 'nd').map((x) => (s.has(x.id) ? Object.assign({}, x, { st: 'ok' }) : x))); return r ? r.n100 : null; };
  R.palancas = (checks, puntuar) => {
    const hoy = R.siVerde(checks, [], puntuar);
    return checks.filter((x) => x.st === 'warn' || x.st === 'stop').map((x) => Object.assign({}, x, { gana: R.siVerde(checks, [x.id], puntuar) - hoy })).sort((a, b) => b.gana - a.gana || (a.st === 'stop' ? 0 : 1) - (b.st === 'stop' ? 0 : 1));
  };

  /* ---------- Etapas ---------- */
  R.ETAPAS = [
    { k: 'dependiente', n: 'Dependiente', d: 'La empresa funciona porque una persona está encima.' },
    { k: 'ordenacion', n: 'En ordenación', d: 'Hay método, pero lo importante sigue esperando a la dirección.' },
    { k: 'delegada', n: 'Delegada', d: 'El equipo decide el día a día; la dirección marca el rumbo.' },
    { k: 'autonoma', n: 'Autónoma', d: 'Funciona sin la dirección durante semanas, y se ha comprobado.' },
    { k: 'excelente', n: 'Autónoma y excelente', d: 'Funciona sola y con toda la gestión en orden.' }
  ];
  /* a: autonomía 0–100, e: excelencia 0–100, checks. Devuelve la etapa y lo que falta para la siguiente */
  R.etapa = (a, e, checks) => {
    if (a == null) return { i: -1, k: '', n: 'Sin valorar', d: 'Faltan datos para situar a la empresa.', falta: [] };
    const st = (id) => (checks.find((x) => x.id === id) || {}).st, rojos = checks.filter((x) => x.st === 'stop'), falta = [];
    let i = a >= 70 ? 2 : a >= 50 ? 1 : 0;
    if (a >= 85 && !rojos.length && st('ausencia') === 'ok') i = e != null && e >= 85 ? 4 : 3;
    if (i === 0) falta.push(`Autonomía de 50 (hoy ${a})`);
    if (i === 1) falta.push(`Autonomía de 70 (hoy ${a})`);
    if (i === 2) { if (a < 85) falta.push(`Autonomía de 85 (hoy ${a})`); if (rojos.length) falta.push(`Ninguna comprobación en rojo (hoy ${rojos.length})`); if (st('ausencia') !== 'ok') falta.push('Una prueba de ausencia de 10 días laborables sin decisiones en espera'); }
    if (i === 3) falta.push(e == null ? 'Nota de la empresa (hoy sin nota)' : `Nota de la empresa de 8,5 (hoy ${dec(e / 10)})`);
    return Object.assign({ i, falta }, R.ETAPAS[i]);
  };

  /* ---------- Mediciones guardadas ----------
     Una por semana (la última de la semana sustituye a la anterior), con lo que se midió: solo se comparan las que miden lo mismo */
  const semana = (f) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  R.medicion = (h, a, e, checks, mundos, verNota) => ({ f: h, a, e, va: R.VER + '|' + checks.filter((x) => x.st !== 'nd').map((x) => x.id).join(','), ve: (verNota || '') + '|' + (mundos || []).slice().sort().join(',') });
  // Una por semana: gana la más reciente y, con la misma fecha, la que va después en la lista
  R.unir = (serie) => { const m = new Map(); (serie || []).filter((x) => x && x.f).forEach((x) => { const s = semana(x.f), y = m.get(s); if (!y || x.f >= y.f) m.set(s, x); }); return [...m.values()].sort((x, y) => (x.f < y.f ? -1 : 1)); };
  R.anotar = (serie, m) => {
    const l = (serie || []).filter((x) => x && x.f);
    if (m.a == null && m.e == null) return l;
    return l.filter((x) => semana(x.f) !== semana(m.f)).concat([m]).sort((x, y) => (x.f < y.f ? -1 : 1)).slice(-156);
  };
  // Las últimas mediciones seguidas que miden lo mismo que la última
  R.comparables = (serie, k) => {
    const l = (serie || []).filter((x) => x && x[k] != null), vk = k === 'a' ? 'va' : 've', out = [];
    for (let i = l.length - 1; i >= 0; i--) { if (l[i][vk] !== l[l.length - 1][vk]) break; out.unshift({ x: dias('2020-01-01', l[i].f), y: l[i][k], f: l[i].f }); }
    return out;
  };

  /* ---------- Tendencia robusta ---------- */
  const ajuste = (p) => {
    const pend = []; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[j].x !== p[i].x) pend.push((p[j].y - p[i].y) / (p[j].x - p[i].x));
    if (!pend.length) return null;
    const m = mediana(pend), b = mediana(p.map((q) => q.y - m * q.x));
    return { m, b, en: (x) => m * x + b, res: Math.max(...p.map((q) => Math.abs(q.y - (m * q.x + b)))) };
  };
  // Comprobación hacia atrás: predecir la última medición con las anteriores, igual que se predice (último dato más tendencia)
  const atras = (p) => { if (p.length < 4) return null; const f = ajuste(p.slice(0, -1)), v = p[p.length - 2], u = p[p.length - 1]; if (!f) return null; const y = v.y + f.m * (u.x - v.x); return { previsto: y, real: u.y, error: Math.abs(y - u.y) }; };
  R.ajuste = ajuste; R.atras = atras;
  R.MIN_MED = 3; R.MIN_DIAS = 56;
  R.inercia = (serie, k, h) => {
    const p = R.comparables(serie, k), span = p.length > 1 ? p[p.length - 1].x - p[0].x : 0;
    const no = (motivo) => ({ ok: false, n: p.length, span, motivo });
    if (p.length < R.MIN_MED) return no(`${pl(p.length, 'medición comparable', 'mediciones comparables')} de ${R.MIN_MED}`);
    if (span < R.MIN_DIAS) return no(`las mediciones cubren ${Math.floor(span / 7)} semanas de 8`);
    const f = ajuste(p), bt = atras(p), hoyX = p[p.length - 1].x, max = Math.min(365, span * 2), w0 = Math.max(4, f.res, bt ? bt.error : 0);
    // Parte de la última medición (no de la recta) y abre el margen con la distancia. Nunca menos de 4 puntos: la autonomía
    // cambia a saltos (una comprobación pasa de color), no poco a poco
    const u = p[p.length - 1].y, en = (d) => { const y = lim(u + f.m * d, 0, 100), w = w0 * (1 + d / span); return { d, f: mas(h, d), y, min: lim(y - w, 0, 100), max: lim(y + w, 0, 100) }; };
    return { ok: true, n: p.length, span, max, porMes: f.m * 30.4, atras: bt, en, fin: en(max) };
  };

  /* ---------- Con lo comprometido ----------
     metas: las de la mesa con «palanca» (id de la comprobación), activas y con fecha por venir */
  R.metasDe = (agenda, checks, h) => ((agenda && agenda.metas) || []).filter((m) => m && m.palanca && m.estado !== 'cumplida').map((m) => { const c = checks.find((x) => x.id === m.palanca); return c && { id: m.id, t: m.especifica || m.objetivo, palanca: m.palanca, fecha: m.fecha || '', resp: m.responsable || '', st: c.st, vale: (c.st === 'warn' || c.st === 'stop') && !!m.fecha && m.fecha >= h, vencida: !!m.fecha && m.fecha < h }; }).filter(Boolean);
  R.comprometido = (checks, metas, cumplimiento, puntuar, h) => {
    const hoy = R.siVerde(checks, [], puntuar), l = metas.filter((m) => m.vale).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)), pasos = [], ids = [];
    l.forEach((m) => { if (ids.includes(m.palanca)) return; ids.push(m.palanca); const todo = R.siVerde(checks, ids, puntuar); pasos.push({ f: m.fecha, d: dias(h, m.fecha), min: hoy, max: todo, y: cumplimiento ? hoy + (todo - hoy) * cumplimiento.r : null, palanca: m.palanca, t: m.t }); });
    return { hoy, pasos, ids, max: pasos.length ? pasos[pasos.length - 1].max : hoy, y: pasos.length ? pasos[pasos.length - 1].y : hoy, cumplimiento: cumplimiento || null };
  };

  /* ---------- Cuentas ---------- */
  const ebitdaDe = (a) => { if (num(a.ebitda) != null) return num(a.ebitda); const v = num(a.ventas), cv = num(a.costeVentas) != null ? num(a.costeVentas) : num(a.margen) != null && v != null ? v * (1 - num(a.margen) / 100) : null; return v == null || cv == null ? null : v - cv - (num(a.personal) || 0) - (num(a.otrosGastos) || 0); };
  const deudaDe = (a) => (num(a.deudaLP) == null && num(a.deudaCP) == null ? null : (num(a.deudaLP) || 0) + (num(a.deudaCP) || 0));
  const estructura = (a) => (num(a.personal) == null && num(a.otrosGastos) == null ? null : ((num(a.personal) || 0) + (num(a.otrosGastos) || 0)) / 12);
  R.SERIES = [
    { k: 'ventas', n: 'Ventas', u: '€', de: (a) => num(a.ventas) },
    { k: 'ebitda', n: 'Beneficio del negocio (EBITDA)', u: '€', de: ebitdaDe, limite: () => ({ v: 0, mal: 'menos', t: 'deja de generar beneficio' }) },
    { k: 'caja', n: 'Caja a cierre de año', u: '€', de: (a) => num(a.tesoreria), limite: (u) => { const c = estructura(u); return c ? { v: c, mal: 'menos', t: 'no cubre un mes de costes de estructura' } : { v: 0, mal: 'menos', t: 'se agota' }; } },
    { k: 'cobro', n: 'Días que se tarda en cobrar', u: 'días', de: (a) => (num(a.dso) != null ? num(a.dso) : num(a.clientes) != null && num(a.ventas) > 0 ? (num(a.clientes) / num(a.ventas)) * 365 : null) },
    { k: 'deuda', n: 'Deuda neta sobre EBITDA', u: 'veces', de: (a) => { const e = ebitdaDe(a), d = deudaDe(a), c = num(a.tesoreria); return d == null || c == null || !(e > 0) ? null : (d - c) / e; }, limite: () => ({ v: 4, mal: 'mas', t: 'pasa de 4 veces, zona roja' }) }
  ];
  R.cuentas = (historico) => {
    const an = historico && !historico.ejemplo && Array.isArray(historico.anios) ? historico.anios.filter((a) => a && num(a.anio) > 1900).sort((a, b) => a.anio - b.anio) : [];
    if (an.length < 3) return { ok: false, n: an.length, motivo: an.length ? `${pl(an.length, 'ejercicio cargado', 'ejercicios cargados')} de 3` : 'sin cuentas de años anteriores', series: [], avisos: [] };
    const ult = an[an.length - 1], N = Math.min(3, an.length - 1), avisos = [];
    const series = R.SERIES.map((s) => {
      const p = an.map((a) => ({ x: +a.anio, y: s.de(a) })).filter((q) => q.y != null && isFinite(q.y));
      if (p.length < 3 || p[p.length - 1].x !== +ult.anio) return null;
      // Margen de al menos el 5 %: tres años que casan en línea recta no son una certeza
      const f = ajuste(p), bt = atras(p), u = p[p.length - 1], w0 = Math.max(f.res, bt ? bt.error : 0, Math.abs(u.y) * 0.05), span = u.x - p[0].x;
      const prev = Array.from({ length: N }, (_, i) => { const d = i + 1, y = u.y + f.m * d, w = w0 * (1 + d / span); return { x: u.x + d, y, min: y - w, max: y + w }; });
      // Una cifra que salta mucho de un año a otro no se puede prever: con un margen de más de la mitad del valor, se dice
      const fiable = (prev[0].max - prev[0].min) / 2 <= Math.abs(prev[0].y) * 0.5 && !(s.k !== 'caja' && s.k !== 'ebitda' && prev.some((q) => q.y < 0));
      const L = s.limite ? s.limite(ult) : null; let cruce = null;
      if (L) {
        const mal = (y) => (L.mal === 'menos' ? y < L.v : y > L.v);
        if (mal(u.y)) cruce = { ya: true, x: u.x, L };
        else if (fiable) { const c = prev.find((q) => mal(q.y)), pr = prev.find((q) => mal(L.mal === 'menos' ? q.min : q.max)); if (c) cruce = { ya: false, x: c.x, antes: pr && pr.x < c.x ? pr.x : null, L }; }
      }
      const o = { k: s.k, n: s.n, u: s.u, p, prev, fiable, porAnio: f.m, atras: bt, cruce };
      if (cruce) avisos.push({ k: s.k, n: s.n, ya: cruce.ya, anio: cruce.x, antes: cruce.antes, t: L.t });
      return o;
    }).filter(Boolean);
    avisos.sort((a, b) => (b.ya - a.ya) || a.anio - b.anio);
    return { ok: series.length > 0, n: an.length, desde: an[0].anio, hasta: ult.anio, series, avisos, motivo: series.length ? '' : 'las cuentas no traen las mismas cifras cada año' };
  };

  /* Cuentas de cada sociedad del Mapa societario (modelos 200, cuentas del Registro, asesoría) como históricos de R.cuentas.
     Solo ejercicios cerrados y de once meses o más: un balance a septiembre o el primer medio año de una sociedad no se comparan
     con un año entero. Devuelve [{ id, n, historico, anios, fuera }], y además la suma del grupo si varias comparten años. */
  R.deMapa = (cuentas, sociedades) => {
    const pos = (v) => (v == null ? null : Math.abs(v)), deudor = (v) => (v == null || v < 0 ? null : v), nom = (id) => { const s = (sociedades || []).find((x) => x.id === id); return (s && (s.corto || s.nombre)) || id; };
    const completo = (c) => { if (c.estado === 'provisional') return false; if (!c.desde || !c.hasta) return !(c.hasta && !/-12-31$/.test(c.hasta) && !c.desde); return dias(c.desde, c.hasta) >= 330; };
    const fila = (c) => { const o = { anio: +c.ejercicio, ventas: num(c.cifra_negocios), costeVentas: pos(num(c.aprovisionamientos)), personal: pos(num(c.gastos_personal)), otrosGastos: pos(num(c.otros_gastos)), tesoreria: num(c.tesoreria), deudaLP: deudor(num(c.deudas_lp)), deudaCP: deudor(num(c.deudas_cp)), clientes: deudor(num(c.deudores)), beneficio: num(c.resultado_neto) != null ? num(c.resultado_neto) : num(c.resultado) };
      if (num(c.resultado_explotacion) != null) o.ebitda = num(c.resultado_explotacion) + (pos(num(c.amortizacion)) || 0); return o; };
    const por = {}; (cuentas || []).filter((c) => c && c.soc && +c.ejercicio > 1900).forEach((c) => { const g = (por[c.soc] = por[c.soc] || { id: c.soc, n: nom(c.soc), a: [], fuera: [] }); if (completo(c)) g.a.push(fila(c)); else g.fuera.push(+c.ejercicio); });
    const L = Object.values(por).map((g) => ({ id: g.id, n: g.n, anios: g.a.map((x) => x.anio).sort(), fuera: g.fuera.sort(), historico: { ejemplo: false, anios: g.a.sort((x, y) => x.anio - y.anio) } })).sort((a, b) => b.anios.length - a.anios.length || a.n.localeCompare(b.n));
    // Suma: las mismas sociedades todos los años (si no, la suma crecería solo por añadir sociedades)
    const con = L.filter((g) => g.anios.length >= 3); let mejor = null;
    if (con.length > 1) {
      const comunes = con[0].anios.filter((y) => con.every((g) => g.anios.includes(y)));
      if (comunes.length >= 3) { const S = (k, y) => { const v = con.map((g) => g.historico.anios.find((x) => x.anio === y)[k]); return v.every((x) => x != null) ? v.reduce((a, b) => a + b, 0) : null; };
        mejor = { id: '_suma', n: `Suma de ${con.length} sociedades`, socs: con.map((g) => g.n), anios: comunes, fuera: [], historico: { ejemplo: false, anios: comunes.map((y) => { const o = { anio: y }; ['ventas', 'costeVentas', 'personal', 'otrosGastos', 'tesoreria', 'deudaLP', 'deudaCP', 'clientes', 'beneficio', 'ebitda'].forEach((k) => { const v = S(k, y); if (v != null) o[k] = v; }); return o; }) } }; }
    }
    return { sociedades: L, suma: mejor };
  };

  /* Serie de ejemplo para la empresa modelo: seis meses de mediciones ficticias que llegan a la de hoy. No se guarda */
  R.serieEjemplo = (m) => [[-168, -14, -9], [-140, -12, -8], [-112, -9, -6], [-84, -7, -5], [-56, -5, -3], [-28, -2, -1], [0, 0, 0]].map(([d, a, e]) => Object.assign({}, m, { f: mas(m.f, d), a: m.a == null ? null : lim(m.a + a, 0, 100), e: m.e == null ? null : lim(m.e + e, 0, 100) }));
})();
