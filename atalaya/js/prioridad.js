/* Atalaya 360° · Prioridades hacia el equilibrio viable
   Ordena los semáforos de todos los mundos (los de la nota de la empresa) por lo que hay que tocar primero
   para que la empresa sea viable y alcance sus objetivos. La regla es la de la casa, como la gravedad:
   liquidez genera rentabilidad, rentabilidad genera crecimiento; no se busca crecimiento con liquidez.
   · Cada punto se coloca en una capa: datos fiables, liquidez, rentabilidad, estructura o crecimiento.
   · Prioridad = peso de la capa × gravedad (rojo 2, ámbar 1) × peso del punto, más un plus si sirve a un
     objetivo del empresario (de la auditoría o de las metas de la mesa).
   · Equilibrio viable: sin rojos en liquidez ni en rentabilidad (y con datos reales).
   · Capa del consultor: el triaje de la auditoría integral (urgencias, preferente, programable por área; js/triaje.js con los
     datos guardados de la auditoría) entra como
     comprobaciones más, en la capa de su principio (finanzas y legal en liquidez; clientes y operaciones en rentabilidad;
     el resto en estructura). Si el triaje y los datos no dicen lo mismo, se avisa (r.contraste).
   · Las cifras de la empresa (js/cifras.js) aportan sus semáforos de caja, deuda y EBITDA cuando el simulador aún no
     tiene nota: así la liquidez nunca queda «sin rojos» por no haber abierto un mundo.
   A.prioridad.calcular() → { puntos, capas, equilibrio, objetivos, triaje, cifras, contraste } · A.prioridad.marcarMapa(ov) */
(function () {
  const A = (window.Atalaya = window.Atalaya || {});
  const P = () => A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pagina = () => (location.pathname.split('/').pop() || 'index.html').replace(/\?.*$/, '');

  // Capas en el orden de la regla: lo de arriba sostiene lo de abajo
  const CAPAS = [
    { id: 'datos', n: 'Datos fiables', w: 4, d: 'Sin datos reales, ningún semáforo es de fiar: es lo primero.', re: /(ejemplo|sin dar de alta|sin cuentas|datos pendientes|dato pendiente|sin gestionar|incomplet|sin datos|aterriz|\borigen\b|archivos cargados)/ },
    { id: 'liquidez', n: 'Liquidez', w: 5, d: 'Poder pagar: caja, colchón, cobros, pagos y deuda acorde a lo que se genera.', re: /(liquidez|caja|tesorer|poliza|colchon|cobro|cobrar|pago|deuda|financ|endeud|solvencia|circulante|fondo de maniobra|veredicto|carga financiera)/ },
    { id: 'rentabilidad', n: 'Rentabilidad', w: 4, d: 'Ganar con lo que se hace: margen, precios, costes y clientes que dejan dinero.', re: /(margen|rentab|beneficio|precio|coste|gasto|abc|ebitda|equilibrio|productividad|resultado|contribucion)/ },
    { id: 'estructura', n: 'Estructura y gestión', w: 2, d: 'Que la empresa funcione sin depender de una persona: equipo, procesos, plan y agenda.', re: /(persona|puesto|equipo|lider|disc|proceso|plan de empresa|plan\b|agenda|meta|tarea|acuerdo|madurez|riesgo|organiz|responsable|objetivo)/ },
    { id: 'crecimiento', n: 'Crecimiento', w: 1, d: 'Crecer con la estructura y la caja que ya lo sostienen.', re: /(venta|crec|mercado|cliente|comercial|marketing|inversion|expansion|captacion)/ }
  ];
  const SEV = { stop: 2, warn: 1, ok: 0 };
  // Comprobaciones que cuentan: las «sin datos» (st 'nd') no son prioridad ni cuentan en las capas
  const capaDe = (x, mundo) => {
    const t = norm(x.t + ' ' + (x.d || '') + ' ' + (x.zona || ''));
    if (mundo === 'simulador' && x.zona === 'riesgos' && /liquidez|caja|colchon|deuda|cobertura/.test(t)) return 'liquidez';
    for (const c of CAPAS) if (c.re.test(t)) return c.id;
    return mundo === 'personas' || mundo === 'mesa' ? 'estructura' : 'rentabilidad';
  };
  const W = Object.fromEntries(CAPAS.map((c) => [c.id, c]));

  /* Objetivos del empresario: los de la auditoría (primera sesión) y las metas de la mesa, una vez cada uno.
     Un objetivo es el mismo si comparte identificador (el oid del objetivo, que la meta lleva en «objetivoId»: ver
     js/mesa-comun.js) o, si no lo tiene, el mismo indicador con los mismos valores (de 86 a 65 días). Una meta cumplida
     da su objetivo por cumplido: no suma a las prioridades. */
  const oidObj = (o) => (o && o.id ? (A.mesa && A.mesa.oid ? A.mesa.oid('intervencion', 'objetivo', o.id) : 'intervencion:objetivo:' + o.id) : '');
  const nums = (t) => (String(t == null ? '' : t).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => String(+x.replace(',', '.')));
  const claveObj = (o) => {
    const ind = norm(o.indicador).replace(/[^a-z0-9]+/g, ' ').replace(/\b(medios?|de|del|la|el|los|las)\b/g, '').replace(/\s+/g, ' ').trim();
    const v = [o.actual, o.valor].filter((x) => x !== '' && x != null).map((x) => String(+String(x).replace(',', '.')));
    if (ind && v.length) return 'i:' + ind + '|' + v.join('>');
    const t = o.especifica || o.dice || o.objetivo || '';
    return ind ? 'i:' + ind + '|' + nums(t).join('>') : 't:' + norm(t).replace(/[^a-z0-9]+/g, ' ').trim();
  };
  const objetivos = async () => {
    const out = [], ld = async (k) => { try { return P() && P().loadData ? await P().loadData(k) : null; } catch (e) { return null; } };
    const iv = await ld('intervencion'), ag = await ld('agenda');
    const buscar = (id, clave) => out.find((x) => (id && x.ids.includes(id)) || x.clave === clave);
    ((iv && iv.objetivos) || []).filter((o) => o.dice || o.especifica).forEach((o) => {
      const id = oidObj(o), clave = claveObj(o), ya = buscar(id, clave);
      if (ya) { if (id) ya.ids.push(id); return; }
      out.push({ t: o.especifica || o.dice, fuente: 'Auditoría', fecha: o.fecha || '', texto: [o.dice, o.especifica, o.indicador, o.beneficio].join(' '), ids: id ? [id] : [], clave, oid: id || null,
        // Cumplido en su origen (lo escribe la mesa al cumplir la meta: A.mesa.aOrigen)
        cumplido: !!o.cumplido, cumplidoFecha: typeof o.cumplido === 'string' ? o.cumplido : o.cumplidoFecha || '' });
    });
    ((ag && ag.metas) || []).filter((m) => m.especifica || m.objetivo).forEach((m) => {
      const id = m.objetivoId || m.oid || '', clave = claveObj(m), ya = buscar(id, clave), cumplida = m.estado === 'cumplida';
      if (ya) {
        if (id && !ya.ids.includes(id)) ya.ids.push(id);
        if (!ya.fuente.includes('Mesa')) ya.fuente += ' y mesa';
        if (cumplida) { ya.cumplido = true; ya.cumplidoFecha = m.cumplida || m.fechaCumplida || ''; }
        return;
      }
      if (cumplida) return; // una meta cumplida que no viene de ningún objetivo ya no es un objetivo abierto
      out.push({ t: m.especifica || m.objetivo, fuente: 'Mesa', fecha: m.fecha || '', texto: [m.objetivo, m.especifica, m.indicador, m.beneficio].join(' '), ids: id ? [id] : [], clave, oid: id || null });
    });
    out.forEach((o) => { o.capa = capaDe({ t: o.texto }, ''); });
    return out;
  };

  /* Triaje del consultor: el nivel de cada área de la auditoría integral, calculado con sus datos guardados (js/triaje.js,
     el mismo cálculo que la auditoría) o el que haya fijado el consultor: no hace falta abrir la auditoría */
  const AREAS_IV = [['gob', 'Dirección y gobierno', 'estructura'], ['fin', 'Finanzas y caja', 'liquidez'], ['com', 'Clientes y ventas', 'rentabilidad'], ['ope', 'Operaciones y procesos', 'rentabilidad'], ['per', 'Personas y equipos', 'estructura'], ['inf', 'Información y datos', 'estructura'], ['tie', 'Proyectos y tiempo', 'estructura'], ['leg', 'Legal y societario', 'liquidez']];
  const NIVEL = { stop: 'urgencias', warn: 'preferente', ok: 'programable' };
  const modTriaje = () => (A.triaje ? Promise.resolve(A.triaje) : new Promise((ok) => {
    const s = document.createElement('script'); s.src = 'js/triaje.js'; s.onload = () => ok(A.triaje || null); s.onerror = () => ok(null); (document.head || document.documentElement).appendChild(s);
  }));
  const triaje = async () => {
    if (P() && P().puede && !P().puede('intervencion')) return null;
    let iv = null; try { iv = P() && P().loadData ? await P().loadData('intervencion') : null; } catch (e) { iv = null; }
    if (!iv) return null;
    const T = await modTriaje();
    let areas;
    if (T) areas = T.areas(iv).map((a) => ({ id: a.id, n: a.n, capa: a.capa, st: a.st }));
    else { // sin el módulo común: lo último que guardó la auditoría
      const ids = AREAS_IV.map((a) => a[0]), t = Array.isArray(iv.triajeAreas) ? iv.triajeAreas : [];
      areas = AREAS_IV.map(([id, n, capa]) => { const i = ids.indexOf(id), st = (iv.areas && iv.areas[id] && iv.areas[id].nivel) || (i >= 0 ? t[i] : '') || ''; return { id, n, capa, st }; });
    }
    areas = areas.filter((a) => SEV[a.st] != null);
    const u = iv.recorrido && iv.recorrido.ultimo;
    if (!areas.length) return { areas: [], fecha: null, vacio: true, calculado: !!T };
    return { areas, fecha: (u && u.fecha) || (iv.sesion && iv.sesion.fecha) || null, vacio: false, calculado: !!T };
  };

  const calcular = async () => {
    if (!A.nota || !A.nota.calcular) return null;
    const nt = (A.nota.ultima && A.nota.ultima()) || (await A.nota.calcular());
    const objs = await objetivos();
    const puntos = [], real = !!(P() && P().modoReal && P().modoReal());
    const meter = (x, k, n) => {
      const capa = x.capa || capaDe(x, k), obj = objs.find((o) => o.capa === capa && !o.cumplido) || null;
      const score = x.st === 'ok' ? 0 : W[capa].w * SEV[x.st] * (x.peso || 1) + (obj ? 3 : 0);
      puntos.push(Object.assign({}, x, { mundo: k, mundoN: n, capa, capaN: W[capa].n, obj, score }));
    };
    // Con datos reales, nada que venga de datos de ejemplo puede ser una prioridad
    // En una cuenta real, lo que calcula el simulador tampoco: en su lugar entran los hechos con documento
    Object.entries(nt.mundos).filter(([, m]) => !m.simulado).forEach(([k, m]) => (m.puntos || []).filter((x) => SEV[x.st] != null && !(real && /ejemplo/i.test(x.t + ' ' + (x.d || '')))).forEach((x) => meter(x, k, m.n)));
    // Cifras de la empresa (fuente única): si el simulador no tiene comprobaciones, sus semáforos de caja, deuda y EBITDA
    let cf = null; try { cf = A.cifras ? await A.cifras.actual() : null; } catch (e) { cf = null; }
    const simConPuntos = nt.mundos.simulador && (nt.mundos.simulador.puntos || []).some((x) => SEV[x.st] != null);
    if (nt.hechos) nt.hechos.filter((h) => /^cta\./.test(h.id)).forEach((h) => meter({ st: h.st, peso: h.peso >= 85 ? 3 : h.peso >= 70 ? 2 : 1, t: `${h.socN}: ${h.t}`, d: h.d, zona: '', capa: h.pilar === 'familia' ? 'estructura' : h.pilar }, 'cifras', 'Cuentas de la empresa'));
    else if (cf && !simConPuntos && !(real && cf.ejemplo)) A.cifras.semaforos(cf).forEach((s) => meter({ st: s.st, peso: s.capa === 'liquidez' ? 2 : 1, t: (s.st === 'stop' ? 'En rojo: ' : s.st === 'warn' ? 'En ámbar: ' : '') + s.t + ' (' + s.v + ')', d: s.d, zona: 'empresa', capa: s.capa }, 'cifras', 'Cifras de la empresa'));
    // Capa del consultor: su triaje por áreas
    const tri = await triaje();
    const sinTriaje = puntos.slice();
    if (tri && tri.areas.length) tri.areas.forEach((a) => meter({ st: a.st, peso: a.st === 'stop' ? 2 : 1, t: `Triaje del consultor: ${a.n} en ${NIVEL[a.st]}`, d: a.st === 'stop' ? 'Cerrar ya: de 0 a 14 días.' : a.st === 'warn' ? 'Atención preferente este trimestre.' : '', zona: 'triaje', capa: a.capa, area: a.id }, 'auditoria', 'Auditoría integral · triaje del consultor'));
    const pend = puntos.filter((x) => x.st !== 'ok').sort((a, b) => b.score - a.score);
    pend.forEach((x, i) => { x.rango = i + 1; });
    const resumenCapas = (lista) => CAPAS.map((c) => { const l = lista.filter((x) => x.capa === c.id); const r = l.filter((x) => x.st === 'stop').length, a = l.filter((x) => x.st === 'warn').length;
      return Object.assign({}, c, { total: l.length, rojos: r, ambar: a, verdes: l.length - r - a, st: !l.length ? '' : r ? 'stop' : a ? 'warn' : 'ok' }); });
    const capas = resumenCapas(puntos);
    // Contraste: lo que dice el consultor frente a lo que dicen los datos, en liquidez y rentabilidad
    const capasDatos = resumenCapas(sinTriaje), contraste = [];
    if (tri && tri.areas.length) ['liquidez', 'rentabilidad'].forEach((id) => {
      const t = tri.areas.filter((a) => a.capa === id), d = capasDatos.find((c) => c.id === id); if (!t.length || !d.st) return;
      const ts = t.some((a) => a.st === 'stop') ? 'stop' : t.some((a) => a.st === 'warn') ? 'warn' : 'ok';
      if (SEV[ts] - SEV[d.st] >= 2 || SEV[d.st] - SEV[ts] >= 2) contraste.push({ capa: id, n: W[id].n, triaje: ts, datos: d.st, t: ts === 'stop' ? `El consultor pone ${t.filter((a) => a.st === 'stop').map((a) => a.n.toLowerCase()).join(' y ')} en urgencias y los datos de ${W[id].n.toLowerCase()} están en verde` : `Los datos de ${W[id].n.toLowerCase()} están en rojo y el triaje del consultor no lo marca como urgente`, d: 'Revise el triaje o los datos: una de las dos lecturas no está al día.' });
    });
    const cp = (id) => capas.find((c) => c.id === id);
    // Sin comprobaciones de liquidez o de rentabilidad no se puede afirmar nada del equilibrio: queda sin evaluar (neutro)
    const faltan = ['liquidez', 'rentabilidad'].filter((id) => !cp(id).total);
    const eq = faltan.length ? { st: '', t: 'Sin evaluar: faltan datos de ' + faltan.join(' y '), d: 'Cargue las cuentas de la empresa (o responda las preguntas del simulador) para comprobar la ' + faltan.join(' y la ') + '.' }
      : cp('datos').rojos ? (real ? { st: 'stop', t: 'Sin base suficiente: faltan datos de la empresa', d: 'Complete los datos que faltan (Origen de datos y cuentas): sin ellos no se puede afirmar si la empresa es viable.' } : { st: 'stop', t: 'Sin base: faltan datos reales', d: 'Cargue los datos reales: con datos de ejemplo no se puede saber si la empresa es viable.' })
      : cp('liquidez').rojos ? { st: 'stop', t: 'Equilibrio no alcanzado: primero la liquidez', d: 'Hay semáforos de caja o deuda en rojo. Hasta que la empresa pueda pagar con holgura, no se trabaja el crecimiento.' }
        : cp('rentabilidad').rojos ? { st: 'warn', t: 'Liquidez sostenida, falta rentabilidad', d: 'La caja aguanta, pero lo que se hace no deja el margen suficiente: precios, costes y clientes que dejan dinero.' }
          : cp('liquidez').ambar || cp('rentabilidad').ambar ? { st: 'warn', t: 'Equilibrio viable, con vigilancia', d: 'Sin rojos en liquidez ni rentabilidad, pero con puntos en ámbar que conviene cerrar antes de crecer.' }
            : { st: 'ok', t: 'Equilibrio viable alcanzado', d: 'Liquidez y rentabilidad en verde: la empresa puede trabajar la estructura y el crecimiento.' };
    return { nota: nt, puntos, pend, capas, equilibrio: eq, objetivos: objs, triaje: tri, cifras: cf, contraste };
  };

  /* ---------- Marcas en el mapa de cada planeta ---------- */
  const MUNDO_PAG = { 'app.html': 'simulador', 'estrategia.html': 'estrategia', 'personas.html': 'personas' };
  const marcarMapa = async (ov) => {
    const mundo = MUNDO_PAG[pagina()]; if (!mundo || !ov || ov.dataset.prio === '1') return;
    ov.dataset.prio = '1';
    let r = null; try { if (A.nota && A.nota.refrescar) await A.nota.refrescar(); r = await calcular(); } catch (e) { console.error(e); }
    if (!r || ov.hidden) { ov.dataset.prio = ''; return; }
    const propios = r.pend.filter((x) => x.mundo === mundo), cards = Array.from(ov.querySelectorAll('.rm-card[data-id]'));
    const ids = new Set(cards.map((c) => c.dataset.id));
    // Las prioridades de este planeta, agrupadas por la capa (módulo o capítulo) donde se tocan
    const porCapa = new Map(); propios.forEach((x) => { const z = ids.has(x.zona) ? x.zona : null; if (!z) return; if (!porCapa.has(z)) porCapa.set(z, []); porCapa.get(z).push(x); });
    const orden = [...porCapa.entries()].sort((a, b) => a[1][0].rango - b[1][0].rango);
    orden.forEach(([z, l], i) => {
      const c = cards.find((x) => x.dataset.id === z); if (!c) return;
      const peor = l.some((x) => x.st === 'stop') ? 'stop' : 'warn';
      c.classList.add('pr-on', 'pr-' + peor); if (i < 3) c.classList.add('pr-top');
      const ch = c.querySelector('.rm-chrome') || c;
      ch.insertAdjacentHTML('beforeend', `<span class="pr-badge ${peor}" title="${esc(l.map((x) => x.t).join(' · '))}">${i < 3 ? `${i + 1}º · ` : ''}${esc(l[0].capaN)}</span>`);
      const info = c.querySelector('.rm-info'); if (info && i < 3) info.insertAdjacentHTML('afterbegin', `<span class="pr-why ${peor}">${esc(l[0].t)}${l[0].obj ? ` · sirve a «${esc(l[0].obj.t)}»` : ''}</span>`);
    });
    const head = ov.querySelector('.rm-head'); if (!head) return;
    const top = orden.slice(0, 3);
    head.insertAdjacentHTML('afterend', `<div class="pr-banda ${r.equilibrio.st}"><div class="pr-eq"><span class="pr-luz ${r.equilibrio.st}"></span><div><b>${esc(r.equilibrio.t)}</b><small>${esc(r.equilibrio.d)}</small></div></div>
      <div class="pr-lista"><small>Toque primero en este planeta${top.length ? '' : ': nada en rojo ni en ámbar'}</small>${top.map(([z, l], i) => `<button class="pr-it ${l.some((x) => x.st === 'stop') ? 'stop' : 'warn'}" data-pz="${esc(z)}"><b>${i + 1}</b><span>${esc(l[0].t)}<em>${esc(l[0].capaN)}${l[0].obj ? ' · objetivo: ' + esc(l[0].obj.t) : ''}</em></span></button>`).join('')}<a class="pr-tab" href="tablero.html">Tablero general →</a></div></div>`);
    ov.querySelectorAll('[data-pz]').forEach((b) => (b.onclick = () => { const c = cards.find((x) => x.dataset.id === b.dataset.pz); if (c) c.click(); }));
  };
  // Cada vez que se abre el mapa (se repinta #rutaMap) se marcan sus prioridades
  const vigilar = (n) => {
    const ov = document.getElementById('rutaMap');
    // El mapa lo crea cada mundo al arrancar: se espera a que exista (hasta medio minuto)
    if (!ov) { if ((n || 0) < 60) setTimeout(() => vigilar((n || 0) + 1), 500); return; }
    if (!ov.hidden && ov.querySelector('.rm-world') && !ov.querySelector('.pr-banda')) marcarMapa(ov);
    new MutationObserver(() => { if (!ov.hidden && ov.querySelector('.rm-world') && !ov.querySelector('.pr-banda')) { ov.dataset.prio = ''; marcarMapa(ov); } }).observe(ov, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  };

  // Desde el tablero se llega con #mapa: se abre el mapa del planeta con sus prioridades marcadas
  const pideMapa = location.hash === '#mapa'; // se lee al cargar: cada mundo cambia el hash al arrancar
  const abrirSiPide = (n) => {
    if (!pideMapa) return;
    const r = { 'app.html': A.ruta, 'estrategia.html': A.rutaEst, 'personas.html': A.rutaPer }[pagina()], ov = document.getElementById('rutaMap');
    if (ov && !ov.hidden) return;
    if (r && r.openMap && ov && (n || 0) >= 3) { try { r.openMap(); return; } catch (e) { /* aún cargando */ } }
    if ((n || 0) < 40) setTimeout(() => abrirSiPide((n || 0) + 1), 500);
  };
  A.prioridad = { CAPAS, calcular, capaDe, marcarMapa, triaje };
  const iniciar = () => { vigilar(0); abrirSiPide(0); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
