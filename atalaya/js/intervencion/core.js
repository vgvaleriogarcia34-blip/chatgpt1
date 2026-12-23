/* Atalaya 360° · Auditoría integral (plan Consultora)
   Tres capas:
   1. Primera sesión (una hora, como un triaje): guion, constantes vitales, escucha de la transcripción,
      síntomas y causas con prioridad 20/80, triaje por áreas y hoja de ruta de la auditoría integral.
   2. Auditoría integral: verificación por áreas y desviaciones volcadas del resto del ecosistema.
   3. Intervención: plan por fases y líneas de trabajo, sesiones y seguimiento, envío a la mesa de trabajo
      e informes (para la empresa e internos del consultor). */
(function () {
  const A = window.Atalaya, D = A.intervDatos, E = A.intervEscucha;
  const V = (A.interv = A.interv || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const P = () => A.platform;
  const LSK = () => (P() && P().k ? P().k('atalaya.intervencion.v1') : 'atalaya.intervencion.v1');
  const uid = () => 'i' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const sumar = (s, n) => { const d = new Date((s || hoy()) + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const fCorta = (s) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '—');
  const fLarga = (s) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const ST_N = { ok: 'Verde', warn: 'Ámbar', stop: 'Rojo' };
  const TRIAJE = { stop: { n: 'Urgencias', d: 'Cerrar ya: de 0 a 14 días' }, warn: { n: 'Preferente', d: 'Este trimestre' }, ok: { n: 'Programable', d: 'Sin urgencia' } };

  /* ---------- Estado ---------- */
  const vacio = () => ({ v: 1, sesion: { fecha: hoy(), consultor: '', asistentes: '', notas: {}, hechas: {} }, constantes: {}, areas: {}, objetivos: [], transcripciones: [], sintomas: [], causas: [], verifica: {}, hallazgos: [], plan: { inicio: '', acciones: [] }, sesiones: [], volcado: null, informes: {}, recorrido: recVacio() });
  /* Recorrido del cliente: dónde se quedó el consultor y en qué punto está cada servicio (ver PLAN-RECORRIDO-CONSULTOR.md) */
  const recVacio = () => ({ ultimo: null, propuesta: { estado: 'borrador', fecha: '', motivo: '' }, servicios: { s1: { contratado: false, estado: '' }, s2: { contratado: false, estado: '' }, s3: { contratado: false, estado: '', meses: 6 } }, docs: {}, dinero: { notas: '', anio: null }, foto360: {}, propS2: {}, propS3: {}, arranque: {}, autoeval: {} });
  let ST = null, tab = 'guion', patSel = 'responsable', trSel = null, quienAbierto = null, quitarPend = null, irQuien = false, sesSel = null, vistaPlan = 'fase';
  const guardar = (() => { let t; return () => { clearTimeout(t); t = setTimeout(guardarYa, 500); }; })();
  async function guardarYa() { try { localStorage.setItem(LSK(), JSON.stringify(ST)); } catch (e) { /* sin almacenamiento */ } if (P() && P().saveData) { try { await P().saveData('intervencion', ST); } catch (e) { /* se queda en local */ } } }
  async function cargar() {
    let st = null; try { st = JSON.parse(localStorage.getItem(LSK())); } catch (e) { st = null; }
    if (P() && P().loadData) { try { const r = await P().loadData('intervencion'); if (r) st = r; } catch (e) { /* local */ } }
    st = Object.assign(vacio(), st || {});
    ['objetivos', 'transcripciones', 'sintomas', 'causas', 'hallazgos', 'sesiones'].forEach((k) => { if (!Array.isArray(st[k])) st[k] = []; });
    st.sesion = Object.assign(vacio().sesion, st.sesion || {}); st.plan = Object.assign(vacio().plan, st.plan || {});
    const rv = recVacio(); st.recorrido = Object.assign(rv, st.recorrido || {}); st.recorrido.servicios = Object.assign(rv.servicios, st.recorrido.servicios || {}); st.recorrido.propuesta = Object.assign(recVacio().propuesta, st.recorrido.propuesta || {});
    return st;
  }
  V.estado = () => ST;
  const empresa = () => { const e = P() && P().empresas && P().empresas.activa(); return (e && e.nombre) || 'Mi empresa'; };
  const toast = (t, cls) => { $$('.iv-toast').forEach((x) => x.remove()); const d = document.createElement('div'); d.className = 'alert ' + (cls || 'ok') + ' iv-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), cls === 'warn' ? 12000 : 6000); };

  /* ---------- Cálculos ---------- */
  // Triaje: un solo cálculo, el de js/triaje.js (lo usan también el tablero y la cartera con los datos guardados)
  const T = A.triaje;
  const sintomasDe = (aid) => T.sintomasDe(ST, aid);
  const desvDe = (aid) => T.desvDe(ST, aid);
  const PRIN_N = T.PRIN_N;
  const prioArea = (aid) => T.prioArea(ST, aid);
  const nivelAuto = (aid) => T.nivelAuto(ST, aid);
  const nivel = (aid) => T.nivel(ST, aid);
  const global = () => { const n = D.AREAS.map((a) => nivel(a.id)); return n.includes('stop') ? 'stop' : n.includes('warn') ? 'warn' : n.includes('ok') ? 'ok' : ''; };
  const cte = (id) => +ST.constantes[id] || 0;
  // Causas: peso = suma de gravedades de los síntomas que explica (las de áreas en urgencias pesan más) ÷ esfuerzo
  const causaDe = (c) => (c.ref ? D.causa(c.ref) : null);
  const pesoCausa = (c) => { const ss = ST.sintomas.filter((s) => s.causa === c.id), base = ss.reduce((a, s) => a + (+s.gravedad || 3) * (nivel(s.area) === 'stop' ? 1.3 : 1), 0) + ST.hallazgos.filter((h) => h.causa === c.id).reduce((a, h) => a + (+h.gravedad || 3), 0); return { ss, base, score: base / (1 + ((+c.esfuerzo || 3) - 1) * 0.25) }; };
  const causasOrdenadas = () => ST.causas.filter((c) => c.estado !== 'descartada').map((c) => Object.assign({ c, o: prioArea(c.area).o }, pesoCausa(c))).sort((a, b) => (a.score && b.score ? a.o - b.o : 0) || b.score - a.score);
  // El 20/80: las causas de mayor peso (de más a menos) que, juntas, explican al menos el 80 % de la gravedad.
  // Se calcula por peso, no por el orden de los principios; las causas sin peso no cuentan
  const porPeso = () => causasOrdenadas().filter((x) => x.base > 0).sort((a, b) => b.base - a.base);
  const veinteDe = () => { const l = porPeso(), tot = l.reduce((a, x) => a + x.base, 0); let acc = 0; const out = []; for (const x of l) { if (!tot || acc / tot >= 0.8) break; acc += x.base; out.push(x.c.id); } return { set: new Set(out), n: out.length, de: l.length, pct: tot ? Math.round((acc / tot) * 100) : 0, tot }; };
  const veinte = () => veinteDe().set;
  // Causa sugerida para un síntoma: misma área y patrón, y palabras en común
  const sugerirCausa = (s) => {
    const f = norm(s.t + ' ' + (s.cita || ''));
    let mejor = null, pt = 0;
    D.CAUSAS.forEach((c) => { let p = (c.area === s.area ? 3 : 0) + (c.patron === s.patron ? 2 : 0); c.k.forEach((k) => { if (D.kw(f, k)) p += 3; }); if (p > pt) { pt = p; mejor = c; } });
    return pt >= 3 ? mejor : null;
  };
  const asegurarCausa = (ref) => { let c = ST.causas.find((x) => x.ref === ref.id); if (!c) { c = { id: uid(), ref: ref.id, t: ref.n, area: ref.area, patron: ref.patron, esfuerzo: ref.esfuerzo, estado: 'hipotesis', auto: true, porques: ['', '', ''] }; ST.causas.push(c); } return c; };
  const ruta = () => D.AREAS.map((a) => ({ a, n: nivel(a.id), ss: sintomasDe(a.id), cs: ST.causas.filter((c) => c.area === a.id && c.estado !== 'descartada'), pr: prioArea(a.id) })).filter((x) => x.n || x.ss.length).sort((x, y) => ({ stop: 0, warn: 1, ok: 2, '': 3 }[x.n] - { stop: 0, warn: 1, ok: 2, '': 3 }[y.n]) || x.pr.o - y.pr.o || y.pr.score - x.pr.score);
  const capa = (k) => etapaDe(k);

  /* ---------- Pestañas y recorrido ---------- */
  /* Cinco fases, del primer contacto al cierre (Mundo → Fase → Paso). La fase 3 tiene un bloque por producto:
     «El dinero» y «Auditoría 360». Las claves de los pasos no cambian (enlaces #clave, paseo, mesa, cartera).
     El menú es el archivador común (js/archivador.js); #ivRuta e #ivTabs siguen pintándose (los leen el asistente
     y las pruebas), pero con el archivador quedan ocultos. */
  const FASES = [
    { k: 'previa', n: 'Análisis previo al contrato', d: 'Primera sesión: escuchar, medir y priorizar' },
    { k: 'propuesta', n: 'Propuesta y contrato', d: 'Qué se ofrece y con qué condiciones' },
    { k: 'productos', n: 'Auditorías según el producto', d: 'Un bloque por producto: se prepara aunque aún no esté contratado' },
    { k: 'acompanamiento', n: 'Acompañamiento', d: 'Implantar con sesiones quincenales' },
    { k: 'cierre', n: 'Cierre y documentos', d: 'Entregar, medir y proponer lo siguiente' }
  ];
  const ETAPAS = FASES.map((f) => f.n);
  // Bloques de la fase 3: un producto cada uno, con el servicio de ST.recorrido.servicios que le corresponde
  const BLOQUES = [{ k: 'dinero', n: 'El dinero', s: 's1', prop: null }, { k: 'a360', n: 'Auditoría 360', s: 's2', prop: 'propS2' }];
  const TABS = [
    ['guion', 'Guion de la sesión', ETAPAS[0]], ['constantes', 'Constantes vitales', ETAPAS[0]], ['escucha', 'Escucha y transcripción', ETAPAS[0]], ['sintomas', 'Síntomas y causas', ETAPAS[0]], ['triaje', 'Triaje y prioridades', ETAPAS[0]], ['foto', 'Foto inicial', ETAPAS[0]],
    ['propuesta', 'Propuesta integral', ETAPAS[1]], ['contrato', 'Contrato', ETAPAS[1]], ['aceptacion', 'Aceptación y servicios', ETAPAS[1]],
    ['s1docs', 'Documentación solicitada', ETAPAS[2], 'dinero'], ['s1dinero', '¿Dónde está el dinero?', ETAPAS[2], 'dinero'], ['s1cierre', 'Informe y siguiente propuesta', ETAPAS[2], 'dinero'],
    ['documentacion', 'Documentación', ETAPAS[2], 'a360'], ['auditoria', 'Verificación por áreas', ETAPAS[2], 'a360'], ['ecosistema', 'Desviaciones del ecosistema', ETAPAS[2], 'a360'], ['foto360', 'Foto 360', ETAPAS[2], 'a360'], ['s2cierre', 'Informe y propuesta de acompañamiento', ETAPAS[2], 'a360'],
    ['arranque', 'Arranque: reglas y método', ETAPAS[3]], ['objetivos', 'Objetivos SMART', ETAPAS[3]], ['plan', 'Plan por prioridades', ETAPAS[3]], ['sesiones', 'Sesiones quincenales', ETAPAS[3]],
    ['informes', 'Informes y documentos', ETAPAS[4]], ['autoeval', 'Autoevaluación', ETAPAS[4]]
  ];
  const bloqueDe = (k) => { const t = TABS.find((x) => x[0] === k); return (t && BLOQUES.find((b) => b.k === t[3])) || null; };
  /* Estado de cada producto a partir de la aceptación (servicios contratados) y de las propuestas presentadas:
     «Contratado», «Propuesto» o «Sin proponer». No oculta nada: el consultor prepara cualquier bloque. */
  const estadoProducto = (b) => {
    const R = (ST && ST.recorrido) || {}, sv = (R.servicios || {})[b.s] || {}, dada = (e) => ['presentada', 'aceptada', 'rechazada'].includes(e);
    if (sv.contratado) return { n: 'Contratado', tono: 'hecho' };
    if (dada((R.propuesta || {}).estado) || (b.prop && dada((R[b.prop] || {}).estado))) return { n: 'Propuesto', tono: 'curso' };
    return { n: 'Sin proponer', tono: '' };
  };
  const etapaDe = (k) => { const t = TABS.find((x) => x[0] === k); return t ? ETAPAS.indexOf(t[2]) + 1 : 1; };
  const nPreg = () => D.GUION.reduce((a, b) => a + b.p.length, 0);
  const hecho = (k) => {
    if (V.hechoExtra && V.hechoExtra[k]) { try { return !!V.hechoExtra[k](ST); } catch (e) { return false; } }
    if (k === 'guion') return Object.keys(ST.sesion.hechas || {}).filter((x) => ST.sesion.hechas[x]).length >= nPreg() / 2;
    if (k === 'constantes') return D.CONSTANTES.every((c) => cte(c.id));
    if (k === 'escucha') return ST.transcripciones.length > 0;
    if (k === 'sintomas') return ST.sintomas.length >= 3 && ST.sintomas.every((s) => s.causa);
    if (k === 'triaje') return ruta().length > 0 && ruta().every((x) => x.n);
    if (k === 'propuesta') return !!(ST.propuesta && ST.propuesta.generada && ST.informes && ST.informes.propuesta);
    if (k === 'documentacion') return (ST.documentacion || []).length > 0;
    if (k === 'auditoria') { const r = ruta(); const tot = r.reduce((a, x) => a + (D.VERIFICA[x.a.id] || []).length, 0), rev = r.reduce((a, x) => a + Object.values(ST.verifica[x.a.id] || {}).filter((v) => v && v.e && v.e !== 'pend').length, 0); return tot > 0 && rev / tot >= 0.5; }
    if (k === 'ecosistema') return !!ST.volcado;
    if (k === 'plan') return ST.plan.acciones.length > 0;
    if (k === 'sesiones') return ST.sesiones.length > 1;
    if (k === 'informes') return Object.keys(ST.informes || {}).length > 0;
    return false;
  };
  function pintarTabs() {
    const grupos = ETAPAS;
    $('#ivRuta').innerHTML = grupos.map((g, i) => { const ts = TABS.filter((t) => t[2] === g), h = ts.filter((t) => hecho(t[0])).length; return `<div class="iv-capa ${ts.some((t) => t[0] === tab) ? 'on' : ''}"><span class="iv-cn">${i + 1}</span><div><b>${g}</b><span class="iv-dots">${ts.map((t) => `<button class="iv-dot ${hecho(t[0]) ? 'ok' : ''} ${t[0] === tab ? 'on' : ''}" data-t="${t[0]}" title="${esc(t[1])}${hecho(t[0]) ? ' · hecho' : ''}" aria-label="${esc(t[1])}"></button>`).join('')}</span></div><small>${h}/${ts.length}</small></div>`; }).join('<span class="iv-flecha" aria-hidden="true">→</span>');
    $('#ivRuta').insertAdjacentHTML('beforeend', `<p class="iv-leyenda"><span><i class="iv-dot ok"></i> paso hecho</span><span><i class="iv-dot"></i> pendiente</span><span><i class="iv-dot on"></i> donde está</span><span>Toque un punto o un grupo para ir allí. Los pasos se pueden hacer en cualquier orden.</span></p>`);
    $('#ivTabs').innerHTML = grupos.map((g) => `<button class="iv-tg" data-t="${TABS.find((t) => t[2] === g)[0]}" title="Ir al primer paso de «${g}»">${g}</button>${TABS.filter((t) => t[2] === g).map(([k, n]) => `<button role="tab" data-t="${k}" aria-selected="${k === tab}">${n}${hecho(k) ? ' <i class="iv-ok" title="Paso hecho" aria-label="hecho">●</i>' : ''}</button>`).join('')}`).join('');
    $$('#ivTabs [data-t], #ivRuta [data-t]').forEach((b) => (b.onclick = () => ir(b.dataset.t)));
  }
  // ver: lleva la vista hasta la pantalla del paso (desde la portada o desde Anterior/Siguiente)
  const ir = (k, o) => { tab = k; if (ST && ST.recorrido && VISTAS[k]) ST.recorrido.ultimo = { tab: k, fecha: hoy() }; if (location.hash !== '#' + k) { try { if (o && o.volver) history.replaceState(null, '', '#' + k); else history.pushState(null, '', '#' + k); } catch (e) { /* nada */ } } render(); const t = $('.ar-cab') || $('#ivRuta'); if (t && ((o && o.ver) || scrollY > t.offsetTop)) scrollTo({ top: t.offsetTop - 80, behavior: 'smooth' }); };
  const PASO_TXT = {
    guion: 'Durante la sesión: siga el guion, recoja sus objetivos y apunte frases literales. Queda hecho al marcar la mitad de las preguntas.',
    constantes: 'Al terminar la sesión: puntúe del 1 al 5 las seis constantes con lo que ha visto y oído.',
    escucha: 'Suba la transcripción de la grabadora (o pegue el texto) y revise lo que delata su lenguaje.',
    sintomas: 'Pase los síntomas, enlace cada uno con su causa y mire qué 20 % de las causas explica el 80 %.',
    triaje: 'Confirme el triaje de cada área (urgencias, preferente o programable): de aquí sale la hoja de ruta de la auditoría.',
    propuesta: 'Prepare la propuesta comercial desde la primera sesión: valor en juego, precio, protocolo y forma de pago. Queda hecho al abrir el dossier.',
    documentacion: 'Suba aquí todo lo que le dé la empresa: transcripciones, cuentas, listados y documentos. Atalaya reconoce cada archivo y lo lleva al mundo que lo usa.',
    auditoria: 'Con la documentación delante, verifique cada punto de las áreas de la hoja de ruta y anote los hallazgos.',
    ecosistema: 'Traiga las desviaciones que ya detecta el resto de Atalaya (estrategia, personas, simulador y mesa).',
    plan: 'Genere el plan por fases y líneas. Toque cada acción para ver sus pasos, indicadores y responsable.',
    sesiones: 'Elija el ritmo de las sesiones, genérelas y añádalas a su calendario.',
    informes: 'Todo el ecosistema documental: lo que se entrega a la empresa (propuestas, informes, actas y manuales) y lo interno del consultor.'
  };
  // Los módulos de servicios y formación añaden aquí el texto de sus pasos
  V.pasoTxt = PASO_TXT;
  /* Recorrido guiado: arriba, qué se hace en este paso; al pie, anterior y siguiente.
     Con el archivador, el «Paso N de M» y el anterior / siguiente los pone su pie (uno solo para todo el recorrido). */
  const pasos = (host) => {
    const i = TABS.findIndex((t) => t[0] === tab), T = TABS[i], prev = TABS[i - 1], next = TABS[i + 1];
    if (V.arch) {
      const b = bloqueDe(tab), f = ETAPAS.indexOf(T[2]) + 1;
      host.insertAdjacentHTML('afterbegin', `<div class="iv-paso"><span class="muted">Fase ${f} · ${esc(T[2])}${b ? ' › ' + esc(b.n) : ''}</span><b>${esc(T[1])}</b>${hecho(tab) ? '<span class="iv-st ok">Hecho</span>' : ''}<p>${esc(PASO_TXT[tab] || '')}</p></div>`);
      return;
    }
    host.insertAdjacentHTML('afterbegin', `<div class="iv-paso"><span class="iv-pnum">Paso ${i + 1} de ${TABS.length}</span><span class="muted">${esc(T[2])}</span><b>${esc(T[1])}</b>${hecho(tab) ? '<span class="iv-st ok">Hecho</span>' : ''}<p>${esc(PASO_TXT[tab] || '')}</p></div>`);
    host.insertAdjacentHTML('beforeend', `<nav class="iv-pasos" aria-label="Recorrido paso a paso">${prev ? `<button class="btn ghost" data-paso="${prev[0]}">← ${esc(prev[1])}</button>` : '<span></span>'}<span class="iv-pn">${TABS.map((t) => `<i class="${hecho(t[0]) ? 'ok' : ''} ${t[0] === tab ? 'on' : ''}"></i>`).join('')}</span>${next ? `<button class="btn solid" data-paso="${next[0]}">Siguiente: ${esc(next[1])} →</button>` : '<span></span>'}</nav>`);
    $$('[data-paso]', host).forEach((b) => (b.onclick = () => ir(b.dataset.paso, { ver: true })));
  };
  /* Ampliar un recuadro para leerlo mejor; otro clic (o Esc) lo devuelve a su sitio */
  let maxIdx = -1;
  const recuadros = () => $$('#ivPanel .glass.pad');
  const ampliar = (sec, on) => {
    recuadros().forEach((x) => { if (x !== sec && x.classList.contains('iv-max')) ampliar(x, false); });
    sec.classList.toggle('iv-max', on); document.body.classList.toggle('iv-maxon', on);
    const b = sec.querySelector(':scope > .iv-amp'); if (b) { b.textContent = on ? '×' : '⤢'; b.title = on ? 'Volver a su sitio (Esc)' : 'Ampliar para leer mejor'; b.setAttribute('aria-label', b.title); }
    maxIdx = on ? recuadros().indexOf(sec) : -1;
    if (on) { sec.scrollTop = 0; b && b.focus(); } else if (b) b.focus({ preventScroll: true });
  };
  // Se puede volver a llamar (vistas que pintan tarde): solo añade el botón a los recuadros que aún no lo tienen
  const botonesAmpliar = () => recuadros().forEach((sec, i) => {
    if (sec.querySelector(':scope > .iv-amp')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'iv-amp'; b.textContent = '⤢'; b.title = 'Ampliar para leer mejor'; b.setAttribute('aria-label', b.title);
    b.onclick = (e) => { e.stopPropagation(); ampliar(sec, !sec.classList.contains('iv-max')); };
    sec.prepend(b);
    const cab = sec.querySelector(':scope > .eyebrow, :scope > .row .eyebrow, :scope > .row h3, :scope > h3');
    if (cab) { cab.classList.add('iv-cab'); cab.title = 'Ampliar o volver'; cab.onclick = () => ampliar(sec, !sec.classList.contains('iv-max')); }
    if (i === maxIdx) ampliar(sec, true);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && maxIdx >= 0 && !document.querySelector('.modal-back, .rp-back')) { const s = recuadros()[maxIdx]; if (s) ampliar(s, false); else { maxIdx = -1; document.body.classList.remove('iv-maxon'); } } });
  V.ir = ir;
  const VISTAS = {};
  function render() {
    pintarTabs();
    const host = $('#ivPanel'), y = scrollY;
    const prevTab = host.dataset.tab; if (prevTab !== tab) { maxIdx = -1; document.body.classList.remove('iv-maxon'); } host.dataset.tab = tab;
    try { VISTAS[tab](host); if (tab !== 'escucha') avisoEnPestana(host); pasos(host); if (V.arch) V.arch.refrescar(); botonesAmpliar(); } catch (e) { host.innerHTML = `<div class="alert stop">No se pudo mostrar: ${esc(e.message)}</div>`; console.error(e); }
    if (maxIdx < 0) document.body.classList.remove('iv-maxon');
    scrollTo({ top: y });
    pintarHero();
    // Triaje de cada área, en el orden de D.AREAS: lo leen las balizas del puesto de mando (portal.js)
    ST.triajeAreas = D.AREAS.map((a) => nivel(a.id) || '');
    // Resumen del recorrido: lo lee la cartera del consultor (grupo.js) sin cargar este mundo
    try { ST.resumen = resumenRecorrido(); } catch (e) { /* sin resumen */ }
    guardar();
  }
  /* Etapa y paso donde está el consultor, pasos hechos, próxima sesión y pendientes (acciones vencidas,
     sesiones pasadas sin acta, propuestas sin respuesta y documentos pedidos sin recibir) */
  function resumenRecorrido() {
    const h = hoy(), u = ST.recorrido && ST.recorrido.ultimo, k = (u && u.tab) || tab, i = TABS.findIndex((t) => t[0] === k);
    const prox = (ST.sesiones || []).filter((x) => x.fecha && x.fecha >= h).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')))[0];
    const pend = [];
    (ST.plan.acciones || []).filter((a) => a.estado !== 'hecha' && a.fecha && a.fecha < h).forEach((a) => pend.push({ t: 'Acción vencida: ' + a.t, fecha: a.fecha, tipo: 'accion' }));
    (ST.sesiones || []).filter((x) => x.fecha && x.fecha < h && !String(x.acta || '').trim() && x.tipo !== 'contacto').forEach((x) => pend.push({ t: 'Sesión sin acta: ' + (D.TIPOS_SESION[x.tipo] || 'sesión') + ' del ' + fCorta(x.fecha), fecha: x.fecha, tipo: 'acta' }));
    const R = ST.recorrido || {};
    [['propuesta', 'Propuesta integral'], ['propS2', 'Propuesta de la auditoría 360'], ['propS3', 'Propuesta de acompañamiento']].forEach(([key, n]) => { const pr = R[key] || {}; if (pr.estado === 'presentada') pend.push({ t: n + ' presentada, sin respuesta', fecha: pr.fecha || '', tipo: 'propuesta' }); });
    const docs = Object.values(R.docs || {}).filter((d) => d && d.e === 'pedido').length; if (docs) pend.push({ t: `${pl(docs, 'documento pedido', 'documentos pedidos')} sin recibir`, fecha: '', tipo: 'docs' });
    return { etapaN: i >= 0 ? etapaDe(k) : 1, etapa: i >= 0 ? TABS[i][2] : ETAPAS[0], paso: i + 1, pasoN: i >= 0 ? TABS[i][1] : '', tab: k, hechos: TABS.filter((t) => hecho(t[0])).length, total: TABS.length,
      proxima: prox ? { fecha: prox.fecha, hora: prox.hora || '', tipo: D.TIPOS_SESION[prox.tipo] || 'Sesión' } : null, sesiones: (ST.sesiones || []).length, pendientes: pend.slice(0, 30), nPend: pend.length, triaje: global(), ts: new Date().toISOString() };
  }
  V.render = () => render();
  // Fases y pasos para el archivador; los bloques de la fase 3 llevan el estado de su producto
  const pasoA = (t) => ({ k: t[0], n: t[1], pregunta: PASO_TXT[t[0]] || '' });
  const areasArch = () => FASES.map((f) => {
    const ts = TABS.filter((t) => t[2] === f.n);
    if (!ts.some((t) => t[3])) return { k: f.k, n: f.n, d: f.d, modulos: ts.map(pasoA) };
    return { k: f.k, n: f.n, d: f.d, bloques: BLOQUES.map((b) => { const e = estadoProducto(b); return { k: b.k, n: b.n, estado: e.n, tono: e.tono, modulos: ts.filter((t) => t[3] === b.k).map(pasoA) }; }) };
  });

  /* ---------- Portada ---------- */
  function pintarHero() {
    const hero = $('#ivHero'); if (!hero || !A.heroMundo) return;
    const g = global(), r = ruta(), urg = r.filter((x) => x.n === 'stop'), top = causasOrdenadas()[0];
    const fase = ETAPAS[capa((ST.recorrido && ST.recorrido.ultimo && ST.recorrido.ultimo.tab) || tab) - 1];
    const hc = { kicker: 'Auditoría integral', titulo: '¿Dónde le duele <em>de verdad</em> a la empresa?', lede: 'Como en un triaje: se toman las constantes, se escucha al empresario, se separan los síntomas de las causas y cada uno va a su área. De aquí sale la hoja de ruta de la auditoría integral y, después, el plan de intervención completo.',
      empresa: empresa(), datos: [['Síntomas', String(ST.sintomas.length)], ['Causas', String(ST.causas.filter((c) => c.estado !== 'descartada').length)], ['Áreas en urgencias', String(urg.length)], ['Fase', fase]],
      acciones: [(() => {
        // Continuar donde se quedó el consultor con esta empresa; si es la primera vez, el primer paso sin hacer
        const u = ST.recorrido && ST.recorrido.ultimo, tu = u && TABS.find((t) => t[0] === u.tab);
        if (tu && Object.keys(ST.sesion.hechas || {}).length + ST.transcripciones.length > 0) return { t: `Continuar donde lo dejó · ${tu[2]}: ${tu[1].toLowerCase()}${u.fecha ? ' (' + fCorta(u.fecha) + ')' : ''}`, cls: 'solid', fn: () => ir(tu[0], { ver: true }) };
        const sig = TABS.find((t) => !hecho(t[0])) || TABS[TABS.length - 1], i = TABS.indexOf(sig); return { t: i === 0 && !Object.keys(ST.sesion.hechas || {}).length ? 'Empezar: guion de la sesión previa' : `Seguir · paso ${i + 1}: ${sig[1].toLowerCase()}`, cls: 'solid', fn: () => ir(sig[0], { ver: true }) }; })(), { t: 'Hoja de preguntas para la sesión', cls: 'ghost', fn: () => V.informes.guia() }],
      veredicto: { kicker: 'Triaje de la empresa', st: g || null, titulo: !g ? 'Sin triaje todavía' : g === 'stop' ? `${pl(urg.length, 'área', 'áreas')} en urgencias` : g === 'warn' ? 'Atención preferente este trimestre' : 'Estable: intervención programable', texto: top ? `Causa prioritaria: ${top.c.t}. Cada franja es un área: tóquela para ver su triaje.` : 'Cada franja es un área de la empresa. Escuche la sesión y anote los síntomas para colorearlas.',
        luces: D.AREAS.map((a) => ({ n: a.n, v: (TRIAJE[nivel(a.id)] || { n: 'Sin datos' }).n, st: nivel(a.id) || null, fn: () => ir('triaje', { ver: true }) })) },
      kpis: D.CONSTANTES.filter((c) => ['tension', 'temperatura', 'pulso', 'dependencia'].includes(c.id)).map((c) => ({ k: c.n, v: cte(c.id) ? cte(c.id) + '/5' : '—', d: c.q.toLowerCase(), st: cte(c.id) ? D.nivelConst(cte(c.id)) : null, fn: () => ir('constantes', { ver: true }) })) };
    hero.innerHTML = A.heroMundo.html(hc); A.heroMundo.wire(hero, hc);
  }

  /* ---------- Objetivos del empresario (en la primera sesión) ----------
     Lo que quiere con sus palabras → objetivo SMART que depende de él, con su beneficio pesado y cómo lo va a alcanzar.
     Misma estructura que las metas de la mesa de trabajo, adonde se envía con un clic. */
  const CUANT = /\d[\d.,]*\s*(€|eur|euros|k€|mil|millones|%|horas?|h\b|d[ií]as?|semanas?|meses|minutos|clientes|pedidos|unidades|visitas|puntos)/i;
  const TERCEROS = /\b(que (los |las )?(clientes|bancos?|proveedores|empleados|trabajadores|equipo|mercado|ventas?)|que me (paguen|compren|llamen)|que suba[n]? (las )?ventas|que el banco|que (mi|mis|el|la|los|las|nuestros?|nuestras?|su|sus)\s+\S+\s+(se\s+)?\S+(e|en|a|an)\b)/i;
  // Frases que no dicen qué se hará: verbos o complementos tan genéricos que no se pueden comprobar
  const VAGO = /\b(mejorar (la empresa|las cosas|el negocio)|las cosas|todo|estar (mas|mejor)|tranquil|apagar fuegos|ir mejor|que funcione|mas dinero|vender mas|ganar mas|crecer mas|organizarme mejor)\b/;
  // Si se borra la frase del bloque 1, el objetivo se queda sin base: todas las letras se apagan hasta que se vuelva a escribir
  const smartObj = (o) => o.borrada ? smartBase(o).map((y) => Object.assign(y, { ok: false })) : smartBase(o);
  const smartBase = (o) => [
    { k: 'S', n: 'Específico', ok: /^\s*\S+(ar|er|ir)(se|lo|la|le|me)?\b/i.test(o.especifica || '') && !VAGO.test(norm(o.especifica || '')) && ((o.especifica || '').trim().split(/\s+/).length >= 3 || /\d/.test(o.especifica || '')), h: 'Una frase que empieza por un verbo de lo que hará él, sobre algo concreto (no «mejorar la empresa» ni «vender más»).' },
    { k: 'M', n: 'Medible', ok: !!((o.indicador || '').trim() && String(o.valor || '').trim()), h: 'Indicador y valor meta (y, si puede, desde dónde parte).' },
    { k: 'A', n: 'Depende de él', ok: !!o.solo && !TERCEROS.test((o.especifica || '') + ' ' + (o.dice || '')), h: 'Que dependa solo de quien lo ejecuta, no de clientes, bancos o terceros.' },
    { k: 'R', n: 'Rentable', ok: evalObj(o).st === 'ok', h: 'Beneficio cuantificado, contras anotados y confirmado que compensa.' },
    { k: 'T', n: 'Con fecha', ok: !!o.fecha && o.fecha >= hoy(), h: 'Fecha límite, posterior a hoy.' }
  ];
  const evalObj = (o) => {
    const b = (o.beneficio || '').trim();
    if (!b) return { st: 'stop', t: 'Sin beneficio definido: ¿qué gana la empresa si lo consigue?' };
    if (o.merece === 'no') return { st: 'stop', t: 'Él mismo dice que no compensa: replantearlo o descartarlo.' };
    const q = CUANT.test(b), ok = q && (o.contras || '').trim() && o.merece === 'si';
    return ok ? { st: 'ok', t: 'Beneficio claro y pesado frente a lo que cuesta.' } : { st: 'warn', t: q ? 'Beneficio cuantificado: falta anotar lo que cuesta y confirmar que compensa.' : 'Beneficio poco concreto: póngalo en euros, horas o clientes.' };
  };
  const fraseObj = (o) => { const q = (o.especifica || o.dice || '').trim().replace(/[.\s]+$/, ''); if (!q) return ''; const fn = (v) => (/^\d+(\.\d+)?$/.test(String(v)) && +v >= 10000 ? (+v).toLocaleString('es-ES') : v), yaDice = /\b(a cero|a la mitad|el doble|duplicar)\b/i.test(q) || o.valor && new RegExp('(^|\\D)' + String(o.valor).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\D|$)').test(V.objSmart && V.objSmart.cifrasF ? V.objSmart.cifrasF(q) : q.replace(/(\d)\.(?=\d{3})/g, '$1')); return `${q}${o.valor && o.unidad !== 'hito' && !yaDice ? `, ${o.actual ? 'pasando de ' + fn(o.actual) + ' a ' : 'hasta '}${fn(o.valor)} ${o.unidad || ''}`.replace(/\s+$/, '') : ''}${o.fecha ? ', antes del ' + fLarga(o.fecha) : ''}${o.beneficio ? ', para ' + o.beneficio.charAt(0).toLowerCase() + o.beneficio.slice(1).replace(/[.\s]+$/, '') : ''}.`; };
  const objNuevo = () => ({ id: uid(), dice: '', especifica: '', indicador: '', actual: '', valor: '', unidad: '', fecha: '', responsable: '', solo: false, beneficio: '', contras: '', merece: '', como: '' });
  const objetivosHTML = () => `<div class="iv-objs" id="ivObjs"><div class="row"><div><div class="eyebrow">Objetivos del empresario</div><small class="muted">Que los ponga él. Usted le ayuda a que sean SMART (concretos, medibles, alcanzables, relevantes y con fecha) y a decir cómo los va a alcanzar.</small></div><span class="spacer"></span>${ST.transcripciones.length ? '<button class="btn ghost small" id="ivObjRe">Volver a sacar los objetivos de lo que dijo la empresa</button>' : ''}<button class="btn small" id="ivObjN">Añadir un objetivo</button></div>
    ${objAvisoRoles()}
    ${(ST.objetivos || []).map((o, i) => { const sm = smartObj(o), ev = evalObj(o); return `<div class="iv-obj" data-o="${o.id}" data-ir="intervencion:objetivo:${esc(o.id)}"><div class="row"><b class="iv-oid">O${i + 1}</b><span class="iv-smart">${sm.map((y) => `<i class="${y.ok ? 'ok' : ''}" title="${esc(y.n + ': ' + y.h)}">${y.k}</i>`).join('')}</span><span class="ms-luz ${o.borrada ? '' : ev.st}" title="${esc(o.borrada ? 'Sin frase' : ev.t)}"></span><small class="muted iv-oev">${esc(o.borrada ? 'Sin frase: escriba lo que quiere con sus palabras.' : ev.t)}</small><span class="spacer"></span><button class="icon-btn" data-odel aria-label="Quitar el objetivo">×</button></div>
      <label class="small">1 · Lo que quiere, con sus palabras <span class="muted">(al salir del cuadro o con Intro se revisa el SMART)</span><textarea class="input" rows="2" data-ok="dice" placeholder="«Quiero dejar de apagar fuegos y que la empresa gane dinero de verdad»">${esc(o.dice)}</textarea></label>
      ${objFuente(o)}
      <p class="iv-oaviso small" data-oaviso></p>
      <label class="small">2 · Qué hará él (con un verbo al principio y que dependa de él)<input class="input" data-ok="especifica" value="${esc(o.especifica)}" placeholder="Dedicar las mañanas del lunes a dirigir y delegar la operativa del almacén"></label>
      <div class="iv-g3"><label class="small">Indicador<input class="input" data-ok="indicador" value="${esc(o.indicador)}" placeholder="Horas en operativa por semana"></label><label class="small">Hoy<input class="input" data-ok="actual" value="${esc(o.actual)}" placeholder="45"></label><label class="small">Meta<input class="input" data-ok="valor" value="${esc(o.valor)}" placeholder="20"></label><label class="small">Unidad<input class="input" data-ok="unidad" value="${esc(o.unidad)}" placeholder="horas"></label><label class="small">Fecha límite<input class="input" type="date" data-ok="fecha" value="${esc(o.fecha)}"></label><label class="small">Responsable<input class="input" data-ok="responsable" value="${esc(o.responsable)}" placeholder="El empresario"></label></div>
      <label class="iv-inl small"><input type="checkbox" data-ok="solo" ${o.solo ? 'checked' : ''}> Depende solo de él (no de clientes, banco ni terceros)</label>
      <div class="iv-g3"><label class="small">3 · Qué gana (beneficio, con cifra)<input class="input" data-ok="beneficio" value="${esc(o.beneficio)}" placeholder="25 horas a la semana para vender y dirigir"></label><label class="small">Qué le cuesta (tiempo, dinero, renuncias)<input class="input" data-ok="contras" value="${esc(o.contras)}" placeholder="Formar a un encargado: 3 meses"></label><label class="small">¿Merece la pena?<select class="input" data-ok="merece"><option value="">Sin decidir</option><option value="si" ${o.merece === 'si' ? 'selected' : ''}>Sí, compensa</option><option value="no" ${o.merece === 'no' ? 'selected' : ''}>No compensa</option></select></label></div>
      <label class="small">4 · Cómo lo va a alcanzar (una acción por línea, con lo que hará cada semana)<textarea class="input" rows="3" data-ok="como" placeholder="Escribir la lista de tareas que hoy hace y debería delegar&#10;Nombrar encargado de almacén y traspasarle tareas&#10;Bloquear en la agenda los lunes de 9 a 13">${esc(o.como)}</textarea></label>
      <p class="iv-ofr small"><span class="muted">El objetivo en una frase:</span> <b data-ofr>${esc(fraseObj(o) || '—')}</b></p>
      <div class="row"><button class="btn ghost small" data-omej>Mejorar la redacción</button><button class="btn small" data-omesa>${o.enviada ? 'Actualizar en la mesa' : 'Llevar a la mesa como meta SMART'}</button><small data-mesa-meta="${esc(A.mesa && A.mesa.oid ? A.mesa.oid('intervencion', 'objetivo', o.id) : '')}"></small>${o.cumplido ? `<small class="muted">Cumplido el ${esc(fCorta(o.cumplido))}</small>` : ''}</div><div data-oprop></div></div>`; }).join('') || '<p class="small muted" style="margin:0">Aún no hay objetivos. Pregunte qué quiere conseguir y apúntelo con sus palabras.</p>'}</div>`;
  const mejorarObj = async (box, o) => {
    box.innerHTML = '<p class="small muted" style="margin:0">Analizando el objetivo…</p>';
    const reglas = [];
    if (TERCEROS.test((o.especifica || '') + ' ' + (o.dice || ''))) reglas.push('Depende de otros: escríbalo como lo que hará él para provocarlo («presentar 10 ofertas al mes a clientes actuales»).');
    if (o.especifica && !/^\s*\S+(ar|er|ir)(se|lo|la|le)?\b/i.test(o.especifica)) reglas.push('Empiece por un verbo de acción suyo.');
    if (!o.indicador || !o.valor) reglas.push('Póngale número: indicador, valor de hoy y valor meta.');
    if (!o.fecha) reglas.push('Póngale fecha límite.');
    if (!CUANT.test(o.beneficio || '')) reglas.push('Cuantifique el beneficio en euros, horas o clientes.');
    if (!(o.como || '').trim()) reglas.push('Escriba al menos tres acciones con las que lo va a alcanzar.');
    let j = null;
    if (A.ia) {
      const v = await A.ia.asegurar('Mejorar la redacción del objetivo');
      if (v) { try { j = await A.ia.json(`Eres consultor de pymes. Un empresario ha dicho este objetivo en la primera sesión. Ayúdale a convertirlo en un objetivo SMART que dependa solo de él (no de clientes, bancos ni terceros), con beneficio cuantificado y un plan de cómo alcanzarlo. Respeta lo que quiere; no inventes cifras que no estén: si faltan, déjalas vacías. Devuelve JSON: {"especifica":"frase que empieza por un verbo de lo que hará él","indicador":"","actual":"","valor":"","unidad":"","beneficio":"","como":"3-5 acciones, una por línea","motivo":"en una frase qué has cambiado y por qué"}.\nObjetivo: ${JSON.stringify(o)}`); } catch (e) { j = null; } }
    }
    const prop = j ? Object.fromEntries(['especifica', 'indicador', 'actual', 'valor', 'unidad', 'beneficio', 'como'].filter((k) => j[k] && String(j[k]).trim() && String(j[k]) !== String(o[k] || '')).map((k) => [k, String(j[k]).trim()])) : {};
    const nom = { especifica: 'Qué hará', indicador: 'Indicador', actual: 'Hoy', valor: 'Meta', unidad: 'Unidad', beneficio: 'Beneficio', como: 'Cómo lo alcanzará' };
    box.innerHTML = `<div class="ms-propc"><div class="eyebrow">${j ? 'Propuesta de redacción (con Claude)' : 'Cómo mejorarlo'}</div>${j && j.motivo ? `<p class="small" style="margin:0">${esc(j.motivo)}</p>` : ''}
      ${Object.keys(prop).length ? `<table class="ms-tab"><tbody>${Object.keys(prop).map((k) => `<tr><td class="small muted" style="text-align:left;width:130px">${nom[k]}</td><td style="text-align:left;white-space:pre-line"><s class="muted small">${esc(o[k] || '—')}</s><br><b>${esc(prop[k])}</b></td></tr>`).join('')}</tbody></table><div class="row"><button class="btn solid small" data-ousar>Usar esta redacción</button><button class="btn ghost small" data-onp>Descartar</button></div>` : ''}
      ${!j ? (reglas.length ? `<ul class="small" style="margin:0;padding-left:18px">${reglas.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="small" style="margin:0">El objetivo ya está bien definido.</p>') : ''}</div>`;
    const u = $('[data-ousar]', box); if (u) u.onclick = () => { Object.assign(o, prop); guardar(); render(); toast('Redacción actualizada: compruébela con el empresario.'); };
    const d = $('[data-onp]', box); if (d) d.onclick = () => { box.innerHTML = ''; };
  };
  const objAMesa = async (o, i) => {
    if (!A.mesa || !A.mesa.cargar) return toast('La mesa de trabajo no está disponible aquí.');
    // Un objetivo, una meta: su identificador (intervencion:objetivo:<id>) viaja con él a la mesa y al plan de empresa
    if (A.mesa.idsIntervencion && A.mesa.idsIntervencion(ST)) guardar();
    const st = await A.mesa.cargar(), oid = A.mesa.oid('intervencion', 'objetivo', o.id); let m = st.metas.find((x) => x.objetivoId === oid || x.oid === oid);
    const datos = { objetivoId: oid, objetivo: o.dice || o.especifica, especifica: o.especifica, indicador: o.indicador, actual: o.actual, valor: o.valor, unidad: o.unidad, fecha: o.fecha, responsable: o.responsable, solo: !!o.solo, beneficio: o.beneficio, contras: o.contras, merece: o.merece, acciones: (o.hitos || []).filter((h) => h.t).map((h) => ({ t: h.t + (h.resp ? ' · ' + h.resp : ''), fecha: h.fecha || '', revisada: '', hecha: h.hecho || '', oid: A.mesa.oid('intervencion', 'hito', o.id + ':' + h.id) })).concat((o.como || '').split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ t, fecha: '', revisada: '', hecha: '' }))) };
    // Ya en la mesa: se combina, no se pisa (lo cambiado en la mesa se conserva, la acción hecha en cualquier sitio queda hecha)
    let c = null;
    if (m && A.mesa.combinarMeta) c = A.mesa.combinarMeta(st, m, datos);
    else if (m) { datos.acciones.forEach((a) => { const y = (m.acciones || []).find((x) => (a.oid && x.oid === a.oid) || x.t === a.t); if (y && y.tareaId) a.tareaId = y.tareaId; }); Object.assign(m, datos); }
    else {
      m = Object.assign({ id: 'm' + Date.now().toString(36), oid, creada: hoy(), area: 'Dirección', medios: false, beneficios: '', perdidas: '', pros: '', obstaculos: [{ o: '', s: '' }], seguimiento: 'En las sesiones de la intervención con el consultor', valores: '', afirmacion: '', prioridad: i + 1, plazo: 'corto', tangible: true, estado: 'activa' }, datos);
      m.acciones = m.acciones.map((a) => Object.assign({}, a, { t0: a.t, fecha0: a.fecha || '' }));
      if (A.mesa.CAMPOS_META) { m.origen0 = {}; Object.keys(A.mesa.CAMPOS_META).forEach((k) => { m.origen0[k] = datos[k] == null ? '' : datos[k]; }); }
      st.metas.push(m);
    }
    await A.mesa.guardarYa(st);
    // Lo que se marcó hecho en la mesa (un hito) queda hecho también aquí
    let nh = 0;
    ((c && c.hechasEnMesa) || []).forEach((x) => { const p = A.mesa.partes(x.oid); if (!p || p.mundo !== 'intervencion' || p.tipo !== 'hito') return; const [oi, hi] = p.id.split(':'); if (oi !== o.id) return; const h = (o.hitos || []).find((y) => y.id === hi); if (h && !h.hecho) { h.hecho = x.fecha; nh++; } });
    o.enviada = true; guardar(); render();
    const avisos = [nh ? `${nh === 1 ? 'Un hito marcado' : nh + ' hitos marcados'} como hecho${nh === 1 ? '' : 's'} en la mesa queda${nh === 1 ? '' : 'n'} hecho${nh === 1 ? '' : 's'} también aquí.` : '', c && c.conflictos.length ? A.mesa.textoConflictos(c.conflictos) : ''].filter(Boolean).join(' ');
    toast(c ? 'Meta actualizada en la mesa de trabajo.' + (avisos ? ' ' + avisos : '') : 'Objetivo en la mesa de trabajo como meta SMART, con su plan de acción.', c && c.conflictos.length ? 'warn' : '');
  };
  /* De dónde sale cada objetivo: quién dijo su frase. Los que sacó Atalaya de una frase que no dijo la empresa se señalan
     y se pregunta (Quitar / Conservar); nunca se quitan solos. Los puestos a mano no se tocan. */
  const minN = (m) => (m == null ? '' : ` · min ${m}`);
  const objFuente = (o) => {
    if (!o.dice || !V.objSmart || !V.objSmart.origenFrase) return '';
    const r = V.objSmart.origenFrase(o), d = r.d, dicho = d ? `${esc(E.nombreDe(d.tr, d.h))} · ${esc(d.tr.nombre)}${minN(d.tr.turnos[d.j] && d.tr.turnos[d.j].m)}` : '';
    if (r.e === 'ok') return d ? `<small class="muted iv-ofuente">Dicho por ${dicho}</small>` : '';
    if (!o.auto || o.citaRevisada) return d ? `<small class="muted iv-ofuente">${d.empresa ? 'Dicho por' : 'Frase de'} ${dicho}</small>` : '';
    return `<div class="alert warn small iv-ono" data-ono="${esc(o.id)}"><b>${r.e === 'dudosa' ? 'No se sabe si esta frase la dijo la empresa' : 'Esta frase no la dijo la empresa'}</b>${d ? ` (${d.empresa ? '' : 'la dijo '}${dicho})` : ''}. ${r.e === 'dudosa' ? 'Confirme quién es quién en Escucha. ' : ''}<button class="btn small" data-onoq>Quitar</button> <button class="btn ghost small" data-onoc>Conservar</button></div>`;
  };
  const objAvisoRoles = () => {
    const primera = ST.transcripciones.filter((t) => (t.momento || 'primera') === 'primera' && t.usar !== false);
    if (!primera.length || primera.some(E.fiable)) return '';
    return `<p class="alert warn small iv-objroles">${esc((V.objSmart && V.objSmart.MSG_ROLES) || 'Confirme quién es quién en Escucha para sacar los objetivos.')} <a href="#escucha" data-irescucha>Ir a la Escucha</a></p>`;
  };
  const wireObjetivos = (host) => {
    $$('[data-irescucha]', host).forEach((a) => (a.onclick = (e) => { e.preventDefault(); const t = ST.transcripciones.find((x) => !E.fiable(x)); if (t) { trSel = t.id; quienAbierto = t.id; irQuien = true; } ir('escucha', { ver: true }); }));
    const re = $('#ivObjRe', host); if (re) re.onclick = async () => { const a = await V.objSmart.desdeTranscripciones({ soloAuto: true }); render(); if (a.sinRoles) return toast(V.objSmart.MSG_ROLES, 'warn'); toast(`${pl(a.n, 'objetivo nuevo', 'objetivos nuevos')} de lo que dijo la empresa${a.quitados ? `; ${pl(a.quitados, 'objetivo automático sin tocar sustituido', 'objetivos automáticos sin tocar sustituidos')}` : ''}. Los puestos a mano no se tocan.`); };
    $$('[data-ono]', host).forEach((b) => { const o = ST.objetivos.find((x) => x.id === b.dataset.ono); if (!o) return;
      $('[data-onoq]', b).onclick = (e) => { e.stopPropagation(); ST.objetivos = ST.objetivos.filter((x) => x !== o); render(); toast('Objetivo quitado.'); };
      $('[data-onoc]', b).onclick = (e) => { e.stopPropagation(); o.citaRevisada = true; render(); }; });
    const n = $('#ivObjN', host); if (n) n.onclick = () => { ST.objetivos.push(objNuevo()); render(); const l = $$('.iv-obj', host); const u = l[l.length - 1]; if (u) { u.scrollIntoView({ block: 'center' }); $('[data-ok=dice]', u).focus(); } };
    $$('.iv-obj', host).forEach((d) => {
      const o = ST.objetivos.find((x) => x.id === d.dataset.o), i = ST.objetivos.indexOf(o);
      const refrescar = () => { const sm = smartObj(o), ev = evalObj(o); $('.iv-smart', d).innerHTML = sm.map((y) => `<i class="${y.ok ? 'ok' : ''}" title="${esc(y.n + ': ' + y.h)}">${y.k}</i>`).join(''); $('.ms-luz', d).className = 'ms-luz ' + (o.borrada ? '' : ev.st); $('.iv-oev', d).textContent = o.borrada ? 'Sin frase: escriba lo que quiere con sus palabras.' : ev.t; $('[data-ofr]', d).textContent = fraseObj(o) || '—'; };
      // Frase borrada: se quitan los campos que se rellenaron leyéndola y se apagan las luces
      // Frase borrada: se quitan los campos que se rellenaron leyéndola y se apagan las luces
      const apagar = () => { const au = o.auto || {}; Object.keys(au).forEach((k) => { if (String(o[k]) !== String(au[k])) return; o[k] = k === 'solo' ? false : ''; const inp = $(`[data-ok="${k}"]`, d); if (inp) { if (inp.type === 'checkbox') inp.checked = false; else inp.value = ''; } }); o.auto = {}; o.borrada = true; };
      // La frase del bloque 1 solo se guarda al teclear; el SMART se revisa al salir del cuadro o al pulsar Intro
      $$('[data-ok]', d).forEach((x) => (x.oninput = x.onchange = () => { const k = x.dataset.ok; o[k] = x.type === 'checkbox' ? x.checked : x.value; if (o.auto && k in o.auto) delete o.auto[k]; guardar(); if (k !== 'dice') refrescar(); }));
      const dice = $('[data-ok=dice]', d), aviso = $('[data-oaviso]', d);
      let revisada = null;
      const chequear = () => {
        if (revisada === (o.dice || '')) return; revisada = o.dice || '';
        const antes = $$('.iv-smart i', d).map((el) => el.classList.contains('ok'));
        if (!(o.dice || '').trim()) apagar();
        else {
          delete o.borrada; o.auto = o.auto || {};
          const leido = V.objSmart && V.objSmart.leerFrase ? V.objSmart.leerFrase(o.dice) : {};
          const poner = (k, v) => { o[k] = v; const inp = $(`[data-ok="${k}"]`, d); if (inp) { if (inp.type === 'checkbox') inp.checked = !!v; else inp.value = v; } };
          // Lo que se rellenó con la frase anterior y la nueva ya no dice, se quita (y su luz se apaga)
          Object.keys(o.auto).forEach((k) => { if (k in leido || String(o[k]) !== String(o.auto[k])) return; poner(k, k === 'solo' ? false : ''); delete o.auto[k]; });
          Object.keys(leido).forEach((k) => { const vacio = k === 'solo' ? !o.solo : !String(o[k] || '').trim(), mio = k in o.auto && String(o.auto[k]) === String(o[k]); if (!vacio && !mio) return; if (k === 'solo' && TERCEROS.test(o.dice)) return; poner(k, leido[k]); o.auto[k] = leido[k]; });
        }
        guardar(); refrescar();
        const sm = smartObj(o), on = sm.filter((y, j) => y.ok && !antes[j]), off = sm.filter((y, j) => !y.ok && antes[j]), faltan = sm.filter((y) => !y.ok);
        $$('.iv-smart i', d).forEach((el, j) => { if (sm[j].ok !== antes[j]) { el.classList.add(sm[j].ok ? 'nuevo' : 'baja'); setTimeout(() => el.classList.remove('nuevo', 'baja'), 1600); } });
        const ls = (l) => l.map((y) => y.k).join(', '), vb = (l, a, b) => (l.length > 1 ? a : b);
        if (aviso) aviso.innerHTML = o.borrada ? '<span class="muted">Frase borrada: las letras SMART se apagan hasta que vuelva a escribir lo que quiere.</span>'
          : `<span class="muted">SMART revisado:</span> ${on.length ? `<b class="iv-mejora">${ls(on)} ${vb(on, 'pasan', 'pasa')} a verde.</b> ` : ''}${off.length ? `<b class="iv-baja">${ls(off)} se ${vb(off, 'apagan', 'apaga')}.</b> ` : ''}${faltan.length ? 'Falta: ' + faltan.map((y) => `<b>${y.k}</b> ${esc(y.h.charAt(0).toLowerCase() + y.h.slice(1).replace(/\.$/, ''))}`).join(' · ') : '<b class="iv-mejora">Cumple las cinco letras.</b>'}`;
      };
      if (dice) { dice.addEventListener('blur', chequear); dice.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); chequear(); } }); }
      $('[data-odel]', d).onclick = (e) => { if (!e.target.dataset.conf) { e.target.dataset.conf = 1; e.target.textContent = '¿?'; e.target.title = 'Pulse otra vez para quitarlo'; return; } ST.objetivos = ST.objetivos.filter((x) => x !== o); render(); };
      $('[data-omej]', d).onclick = () => mejorarObj($('[data-oprop]', d), o);
      $('[data-omesa]', d).onclick = () => objAMesa(o, i);
    });
    if (A.mesa && A.mesa.marcar) A.mesa.marcar(host);
  };

  /* ================= CAPA 1 · PRIMERA SESIÓN ================= */
  let reloj = null, t0 = null;
  VISTAS.guion = (host) => {
    const s = ST.sesion, hechas = Object.keys(s.hechas || {}).filter((k) => s.hechas[k]).length;
    let min = 0;
    host.innerHTML = `<div class="glass pad stack"><div class="row iv-ses"><div class="iv-sesd"><div class="eyebrow">Primera sesión · una hora</div><p class="small" style="margin:4px 0 0">Hoy se escucha, no se juzga. Apunte las frases literales: son la materia prima del diagnóstico. Lo que el empresario repite, minimiza o coloca fuera suele ser el síntoma; la causa está detrás.</p></div>
        <div class="iv-reloj"><b id="ivReloj">${t0 ? '' : '00:00'}</b><small id="ivBloque">${t0 ? '' : 'Sin empezar'}</small><button class="btn ${t0 ? '' : 'solid'} small" id="ivCrono">${t0 ? 'Parar' : 'Empezar la sesión'}</button></div></div>
      <div class="row iv-fil"><button class="btn ghost small" id="ivHoja">Hoja de preguntas para imprimir</button><a class="btn ghost small" href="manual.html#iv-guion">Las preguntas en el manual</a><span class="small muted">Lleve la hoja a la sesión, pregunte y anote; después suba la transcripción y se completa el expediente.</span></div>
      <div class="iv-g3"><label class="small">Fecha<input class="input" type="date" data-s="fecha" value="${esc(s.fecha)}"></label><label class="small">Consultor<input class="input" data-s="consultor" value="${esc(s.consultor)}" placeholder="Su nombre"></label><label class="small">Asistentes<input class="input" data-s="asistentes" value="${esc(s.asistentes)}" placeholder="Empresario, socio, gerente…"></label></div>
      <label class="small">Otros consultores de su equipo (separados por comas)<input class="input" data-s="consultores" value="${esc(s.consultores || '')}" placeholder="Nombres de los compañeros que asisten a las sesiones"></label>
      <div class="iv-prog"><span style="width:${Math.round((hechas / nPreg()) * 100)}%"></span></div><small class="muted">${hechas} de ${nPreg()} preguntas hechas</small></div>
      ${D.GUION.map((b) => { const ini = min; min += b.min; return `<section class="glass pad stack iv-bloque" data-b="${b.id}"><div class="row"><span class="iv-min">${String(ini).padStart(2, '0')}–${String(min).padStart(2, '0')} min</span><h3 class="iv-bt">${esc(b.n)}</h3><span class="spacer"></span><small class="muted">${esc(b.obj)}</small></div>
        <ol class="iv-preg">${b.p.map((p, i) => { const k = b.id + ':' + i; return `<li class="${s.hechas[k] ? 'hecha' : ''}" data-q="${k}"><label class="iv-qh"><input type="checkbox" data-h ${s.hechas[k] ? 'checked' : ''}><b>${esc(p.q)}</b></label><small class="iv-oye">Qué escuchar: ${esc(p.oye)}${p.area ? ` · <span class="iv-ar" style="--c:${D.area(p.area).c}">${esc(D.area(p.area).n)}</span>` : ''}</small><textarea class="input" rows="2" data-n placeholder="Frases literales y observaciones">${esc(s.notas[k] || '')}</textarea><div class="row"><button class="btn ghost small" data-sin>Apuntar como síntoma</button></div></li>`; }).join('')}</ol>${b.id === 'objetivos' ? objetivosHTML() : ''}</section>`; }).join('')}`;
    $$('[data-s]', host).forEach((i) => (i.oninput = () => { s[i.dataset.s] = i.value; guardar(); }));
    $('#ivHoja', host).onclick = () => V.informes.guia();
    wireObjetivos(host);
    $$('.iv-preg > li', host).forEach((li) => {
      const k = li.dataset.q, [b, i] = k.split(':'), p = D.GUION.find((x) => x.id === b).p[+i];
      $('[data-h]', li).onchange = (e) => { s.hechas[k] = e.target.checked; li.classList.toggle('hecha', e.target.checked); guardar(); pintarTabs(); };
      $('[data-n]', li).oninput = (e) => { s.notas[k] = e.target.value; if (e.target.value && !s.hechas[k]) { s.hechas[k] = true; $('[data-h]', li).checked = true; li.classList.add('hecha'); } guardar(); };
      $('[data-sin]', li).onclick = () => { const t = (s.notas[k] || '').trim(); if (!t) return toast('Escriba primero lo que ha dicho.'); ST.sintomas.push({ id: uid(), t: t.length > 140 ? t.slice(0, 137) + '…' : t, cita: t, area: p.area || E.areaDe(t, 'gob'), patron: p.patron || '', gravedad: 3, origen: 'guion' }); guardar(); toast('Síntoma apuntado. Lo verá en «Síntomas y causas».'); pintarTabs(); };
    });
    const tick = () => { if (!t0) return; const m = Math.floor((Date.now() - t0) / 60000), sg = Math.floor((Date.now() - t0) / 1000) % 60; const r = $('#ivReloj'); if (!r) return; r.textContent = `${String(m).padStart(2, '0')}:${String(sg).padStart(2, '0')}`; let acc = 0; const b = D.GUION.find((x) => (acc += x.min) > m) || D.GUION[D.GUION.length - 1]; $('#ivBloque').textContent = m >= 60 ? 'Tiempo cumplido' : 'Ahora: ' + b.n; $$('.iv-bloque').forEach((x) => x.classList.toggle('ahora', x.dataset.b === b.id)); };
    $('#ivCrono', host).onclick = () => { if (t0) { t0 = null; clearInterval(reloj); } else { t0 = Date.now(); clearInterval(reloj); reloj = setInterval(tick, 1000); } render(); };
    tick();
  };

  /* Monitor de constantes: una línea de pulso por constante, con su color.
     tema 'claro' para los informes en papel (fondo claro, texto oscuro) */
  const monitor = (tema) => {
    const W = 560, H = 22, claro = tema === 'claro', HH = D.CONSTANTES.length * (H + 12);
    const fondo = claro ? '#f6f5f0' : '#04110a', txt = claro ? '#3d434d' : '#9fb4a6', vacio = claro ? '#a7abb3' : '#4a5363';
    const lect = D.CONSTANTES.map((c) => `${c.n} ${cte(c.id) ? cte(c.id) + ' de 5' : 'sin tomar'}`).join(', ');
    return `<svg class="iv-monitor ${claro ? 'claro' : ''}" viewBox="-10 -8 ${W + 20} ${HH + 12}" role="img" aria-label="Monitor de constantes vitales (1 = bien, 5 = grave): ${esc(lect)}"><title>Constantes: ${esc(lect)}</title><rect x="-10" y="-8" width="${W + 20}" height="${HH + 12}" rx="12" fill="${fondo}"/>${D.CONSTANTES.map((c, i) => {
      const v = cte(c.id), y = i * (H + 12) + H / 2 + 4, col = v ? { ok: '#2fb24a', warn: '#e8a33b', stop: '#e04848' }[D.nivelConst(v)] : vacio;
      // Sin lectura: línea plana discontinua. Con lectura: latidos que nunca pasan del final de la línea
      let d = `M110,${y}`; const amp = 3 + v * 1.6, paso = 52 - v * 6;
      if (v) for (let x = 110; x + paso * 0.62 <= W - 50; x += paso) d += ` L${x + paso * 0.35},${y} L${x + paso * 0.45},${y - amp * 2} L${x + paso * 0.55},${y + amp} L${x + paso * 0.62},${y}`;
      return `<text x="0" y="${y + 4}" class="iv-mt" fill="${txt}" style="font:600 11px sans-serif">${esc(c.n)}</text><path d="${d} L${W - 50},${y}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round" ${v ? '' : 'stroke-dasharray="4 5"'}/><text x="${W - 4}" y="${y + 5}" text-anchor="end" class="iv-mv" fill="${col}" style="font:600 12px monospace">${v ? v + '/5' : '—'}</text>`; }).join('')}</svg>`;
  };
  /* Radar de áreas: gravedad de los síntomas, los hallazgos y las desviaciones de cada área,
     relativa al área que más pesa (la más grave llega al borde) */
  const gravedadArea = (aid) => sintomasDe(aid).reduce((x, s) => x + (+s.gravedad || 3), 0) + ST.hallazgos.filter((h) => h.area === aid).reduce((x, h) => x + (+h.gravedad || 3), 0) + desvDe(aid) * 3;
  const radar = () => {
    const R = 110, cx = 160, cy = 150, n = D.AREAS.length, g = D.AREAS.map((a) => gravedadArea(a.id)), mx = Math.max(...g), val = g.map((x) => (mx ? x / mx : 0));
    const pt = (i, r) => [cx + Math.sin((i / n) * 2 * Math.PI) * r, cy - Math.cos((i / n) * 2 * Math.PI) * r];
    const COLR = { ok: '#2fb24a', warn: '#e8a33b', stop: '#e04848' };
    const lect = D.AREAS.map((a, i) => `${a.n} ${String(Math.round(g[i] * 10) / 10).replace('.', ',')}${nivel(a.id) ? ' (' + TRIAJE[nivel(a.id)].n.toLowerCase() + ')' : ''}`).join(', ');
    return `<svg class="iv-radar" viewBox="-40 0 400 300" role="img" aria-label="Gravedad por área (síntomas, hallazgos y desviaciones): ${esc(mx ? lect : 'sin datos todavía')}"><title>${esc(mx ? lect : 'Sin síntomas, hallazgos ni desviaciones todavía')}</title>${[0.33, 0.66, 1].map((k) => `<polygon points="${D.AREAS.map((a, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" stroke="rgba(128,128,128,.25)"/>`).join('')}
      ${mx ? `<polygon points="${val.map((v, i) => pt(i, R * Math.max(0.04, v)).join(',')).join(' ')}" fill="rgba(224,72,72,.22)" stroke="#e04848" stroke-width="1.6"/>` : ''}
      ${D.AREAS.map((a, i) => { const [x, y] = pt(i, R + 22), st = nivel(a.id), dx = x - cx; return `<circle cx="${pt(i, R)[0]}" cy="${pt(i, R)[1]}" r="5" fill="${st ? COLR[st] : '#4a5363'}"><title>${esc(a.n)}: ${st ? TRIAJE[st].n : 'sin datos'}</title></circle><text x="${x}" y="${y}" text-anchor="${Math.abs(dx) < 8 ? 'middle' : dx > 0 ? 'start' : 'end'}" dominant-baseline="middle" class="iv-rt">${esc(a.n.split(' ')[0])}</text>`; }).join('')}</svg>`;
  };
  V.radar = radar; V.monitor = monitor;
  VISTAS.constantes = (host) => {
    const est = (ST.transcripciones.filter(E.auditable).pop() || {}).analisis;
    host.innerHTML = `<div class="grid iv-two"><section class="glass pad stack"><div class="eyebrow">Constantes vitales</div><p class="small" style="margin:0">Tómelas al final de la sesión con lo que ha visto y oído. ${est ? 'La marca blanca es la estimación que sale de su lenguaje en la transcripción: si no coincide con la suya, pregunte por qué.' : 'Si sube la transcripción, verá también la estimación que sale de su lenguaje.'}</p>
        ${D.CONSTANTES.map((c) => `<div class="iv-cte" data-c="${c.id}"><div class="row"><b>${esc(c.n)}</b><small class="muted">${esc(c.q)}</small></div><div class="iv-esc">${c.e.map((t, i) => `<button class="iv-e ${cte(c.id) === i + 1 ? 'on ' + D.nivelConst(i + 1) : ''} ${est && est.estimadas && est.estimadas[c.id] === i + 1 ? 'est' : ''}" data-v="${i + 1}" title="${esc(t)}"><span>${i + 1}</span><small>${esc(t)}</small></button>`).join('')}</div></div>`).join('')}</section>
      <section class="glass pad stack"><div class="eyebrow">Monitor</div>${monitor()}<div class="eyebrow">Gravedad por área (síntomas, hallazgos y desviaciones)</div>${radar()}<p class="small muted" style="margin:0">El mapa crece con la gravedad de los síntomas, los hallazgos y las desviaciones de cada área, comparada con el área que más pesa (que llega al borde). El punto de cada vértice es su triaje.</p></section></div>`;
    $$('.iv-cte', host).forEach((d) => $$('[data-v]', d).forEach((b) => (b.onclick = () => { ST.constantes[d.dataset.c] = +b.dataset.v; render(); })));
  };

  /* ---------- Escucha ---------- */
  VISTAS.escucha = (host) => {
    const tr = trSel && ST.transcripciones.find((x) => x.id === trSel) || ST.transcripciones[ST.transcripciones.length - 1];
    if (tr) trSel = tr.id;
    const an = tr && E.auditable(tr) && tr.analisis; // sin quién es quién no se enseñan huecos ni síntomas (lo guardado sigue guardado)
    host.innerHTML = `<div class="grid iv-two"><section class="glass pad stack"><div class="eyebrow">Transcripción de la sesión</div>
        <p class="small" style="margin:0">Suba el archivo de la grabadora o de la herramienta de actas (texto, SRT, VTT, Word o PDF) o pegue el texto. Se separa quién habla y se lee lo que dice el empresario: los huecos que delata, cómo habla, lo que quiere decir de verdad y los síntomas, cada uno con su cita.</p>
        <div class="row"><label class="btn solid small iv-file">Subir archivo<input type="file" id="ivFile" accept=".txt,.md,.srt,.vtt,.docx,.pdf,.json" hidden></label><span class="small muted">o pega el texto:</span></div>
        <textarea class="input" id="ivPega" rows="5" placeholder="Ana: Pues mira, todo pasa por mí…&#10;Consultor: ¿Y si usted falta dos semanas?…"></textarea>
        <div class="row"><input class="input" id="ivTrN" placeholder="Nombre (p. ej. Primera sesión con Ana)" style="flex:1"><button class="btn small" id="ivTrAdd">Analizar el texto pegado</button></div>
        ${ST.transcripciones.length ? `<div class="row iv-fil">${ST.transcripciones.map((x) => `<button class="chip" aria-pressed="${x.id === trSel}" data-tr="${x.id}">${esc(x.nombre)} · ${fCorta(x.fecha)}</button>`).join('')}</div>` : ''}
        <div class="iv-capt"><div class="eyebrow">Captura en directo</div><p class="small muted" style="margin:0">Durante la sesión: escriba o dicte la frase tal cual la dice, toque el hueco que delata y pulse Apuntar (o Ctrl + Intro). Va directa a «Síntomas y causas».</p>
        <textarea class="input" id="ivCap" rows="3" placeholder="«Eso lo llevo yo en la cabeza; si no estoy, se para»"></textarea>
        <div class="iv-pats" role="radiogroup" aria-label="Hueco que delata">${D.PATRONES.map((p, i) => `<button type="button" class="chip" role="radio" data-pat="${p.id}" aria-pressed="${p.id === patSel}" title="${esc(p.q)}">${esc(p.n)}</button>`).join('')}</div>
        <div class="row"><button class="btn solid" id="ivCapB">Apuntar la frase</button>${(window.SpeechRecognition || window.webkitSpeechRecognition) ? '<button class="btn ghost" id="ivCapV">Dictar</button>' : ''}<span class="spacer"></span><small class="muted">${pl(ST.sintomas.filter((x) => x.origen === 'directo').length, 'frase apuntada', 'frases apuntadas')}</small></div>
        ${ST.sintomas.filter((x) => x.origen === 'directo').slice(-3).reverse().map((x) => `<small class="iv-ej">«${esc(x.cita)}» · ${esc((D.patron(x.patron) || {}).n || '')}</small>`).join('')}</div></section>
      <section class="glass pad stack">${tr ? `<div class="row"><div><div class="eyebrow">${esc(tr.nombre)}</div><small class="muted">${pl(tr.turnos.length, 'intervención', 'intervenciones')} · ${an ? `el empresario habla el ${an.pctCliente} % (${an.palabras} palabras)` : ''}</small></div><span class="spacer"></span><button class="btn ghost small" id="ivTrDel">Quitar</button></div>
        <div class="small">${quienResumen(tr)}</div>
        ${an ? `<div class="iv-kp">${[
          ['Huecos con cita', an.huecos.filter((h) => h.peso).length + '/7', 'ivSecHuecos', 'Buscamos siete huecos de definición en la empresa: responsable, límite, método, puesto, dato, fecha y mando. La cifra dice cuántos aparecen en lo que dice el empresario respaldados por al menos una frase literal suya. 5/7 significa que cinco de los siete asoman en la sesión.'],
          ['Yo / nosotros', an.yo + '/' + an.nos, 'ivSecComo', 'Cuántas veces habla en singular («yo hago», «me llaman») frente al plural («hacemos», «nuestro equipo»). Mucho más «yo» que «nosotros» suele indicar que la empresa gira a su alrededor: dependencia del empresario.'],
          ['Resignificar', String(an.resig.length), 'ivSecResig', 'Frases suyas que suelen esconder otra cosa («no tengo tiempo», «la gente no se implica»). Para cada una verá lo que puede estar diciendo de verdad y la pregunta para confirmarlo con él.'],
          ['Síntomas sugeridos', String(an.sugeridos.length), 'ivSecSug', 'Problemas concretos detectados en sus frases, cada uno con su cita. Marque los que comparte y páselos a «Síntomas y causas» para buscarles la causa.']
        ].map(([n, v, id, q]) => `<div class="iv-kpi" data-ir="${id}" role="button" tabindex="0" title="Ir a la sección"><span>${n} <button class="iv-q" type="button" aria-label="Qué significa «${n}»" data-q="${esc(q)}">?</button></span><b>${v}</b><small>Ver →</small></div>`).join('')}</div><p class="iv-qpop small" id="ivQpop" hidden></p>
          ${E.auditable(tr) ? `<div class="row"><button class="btn solid small" id="ivIA">Lectura en profundidad con Claude</button><span class="small muted" id="ivIAm">Lee el contexto completo: lo que dice la empresa y lo que no dice.</span></div>` : ''}` : ''}` : '<div class="eyebrow">Sin transcripción</div><p class="small muted" style="margin:0">Cuando suba la transcripción, aquí verá el análisis.</p>'}</section></div>
      ${tr ? quienHTML(tr) : ''}
      ${an ? analisisHTML(tr) : ''}`;
    if (ST.transcripciones.length) { const av = avisoRoles(); if (av) host.insertAdjacentHTML('afterbegin', av); }
    // Cargar
    const nuevo = (nombre, texto) => {
      const t = ingerir(nombre, texto); if (!t) return toast('No se ha encontrado texto en la transcripción.');
      render(); avisoIngreso(t);
    };
    $('#ivFile', host).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { nuevo(f.name.replace(/\.[^.]+$/, ''), await E.leerArchivo(f)); } catch (x) { toast(x.message); } };
    $('#ivTrAdd', host).onclick = () => { const t = $('#ivPega', host).value.trim(); if (!t) return toast('Pegue primero el texto.'); nuevo($('#ivTrN', host).value.trim(), t); };
    $$('[data-tr]', host).forEach((b) => (b.onclick = (e) => { e.preventDefault(); trSel = b.dataset.tr; if (b.dataset.quien) { quienAbierto = trSel; irQuien = true; } render(); }));
    $$('[data-pat]', host).forEach((b) => (b.onclick = () => { patSel = b.dataset.pat; $$('[data-pat]', host).forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
    $('#ivCap', host).onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#ivCapB', host).click(); } };
    const dv = $('#ivCapV', host); if (dv && A.docs && A.docs.dictate) dv.onclick = async () => { dv.disabled = true; dv.textContent = 'Escuchando…'; try { const t = await A.docs.dictate(); const c = $('#ivCap', host); c.value = (c.value ? c.value + ' ' : '') + t; c.focus(); } catch (x) { toast(x.message); } dv.disabled = false; dv.textContent = 'Dictar'; };
    $$('.iv-kpi', host).forEach((k) => { const go = () => { const d = document.getElementById(k.dataset.ir); if (d) { d.scrollIntoView({ behavior: 'smooth', block: 'start' }); d.classList.add('iv-flash'); setTimeout(() => d.classList.remove('iv-flash'), 1600); } }; k.onclick = go; k.onkeydown = (e) => { if (e.key === 'Enter') go(); }; });
    $$('.iv-q', host).forEach((q) => (q.onclick = (e) => { e.stopPropagation(); const p = $('#ivQpop', host); const mismo = !p.hidden && p.dataset.de === q.dataset.q; p.hidden = mismo; p.dataset.de = q.dataset.q; p.innerHTML = `<b>${esc(q.closest('span').firstChild.textContent.trim())}.</b> ${esc(q.dataset.q)}`; }));
    $('#ivCapB', host).onclick = () => { const t = $('#ivCap', host).value.trim(); if (!t) return toast('Escriba o dicte primero la frase.'); const p = D.patron(patSel); ST.sintomas.push({ id: uid(), t: p.vacio.split(';')[0].replace(/\.$/, ''), cita: t, area: E.areaDe(t, p.area), patron: p.id, gravedad: 3, origen: 'directo' }); render(); toast('Apuntado en «Síntomas y causas».'); setTimeout(() => { const c = $('#ivCap'); if (c) c.focus({ preventScroll: true }); }, 50); };
    if (!tr) return;
    $('#ivTrDel', host).onclick = (e) => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = '¿Seguro?'; return; } ST.transcripciones = ST.transcripciones.filter((x) => x !== tr); trSel = null; render(); };
    wireQuien(host, tr);
    wireAnalisis(host, tr);
    const ia = $('#ivIA', host); if (ia) ia.onclick = async () => {
      ia.disabled = true; $('#ivIAm', host).textContent = 'Leyendo la sesión… puede tardar un minuto.';
      try {
        const set = E.empresaDe(tr); if (!set.size) { $('#ivIAm', host).textContent = 'Confirme antes quién es quién.'; ia.disabled = false; return; }
        const texto = E.textoConRoles(tr);
        const r = await E.conIA(texto, `Voces de la empresa: ${[...set].map((h) => E.nombreDe(tr, h)).join(', ')}. Empresa: ${empresa()}.`, { progreso: (i, n) => { const m = $('#ivIAm', host); if (m) m.textContent = `Leyendo la conversación por partes (${i} de ${n})…`; } });
        if (!r) { $('#ivIAm', host).innerHTML = 'Falta la conexión con la API de Claude. <a href="#" id="ivCx">Ver cómo conectarla</a>. El análisis de abajo funciona sin conexión.'; const cx = $('#ivCx', host); if (cx) cx.onclick = (e) => { e.preventDefault(); A.conexiones && A.conexiones.abrir('claude'); }; ia.disabled = false; return; }
        tr.ia = E.filtrarIA(r, tr); render(); toast(`Lectura en profundidad lista: revise y añada lo que comparta.${tr.ia && tr.ia.descartadas ? ` Se han descartado ${pl(tr.ia.descartadas, 'cita que no es', 'citas que no son')} de la empresa.` : ''}`);
      } catch (x) { $('#ivIAm', host).textContent = 'No se pudo: ' + x.message; ia.disabled = false; }
    };
  };
  /* ---------- ¿Quién es quién? ----------
     Una sola entrada para toda transcripción (Escucha, varios archivos, documentación y empresa modelo): separa quién habla,
     propone el papel de cada voz con los nombres del consultor y de su equipo y la deja pendiente de confirmar. */
  const consultores = () => E.listaNombres(ST.sesion.consultor, ST.sesion.consultores, (P() && P().user && P().user.nombre) || '');
  const ingerir = (nombre, texto, fecha, o) => {
    const t = E.nuevaTranscripcion(texto, Object.assign({ id: uid(), nombre: nombre || 'Sesión ' + fCorta(hoy()), fecha: fecha || hoy(), consultores: consultores() }, o || {}));
    if (!t) return null;
    ST.transcripciones.push(t); trSel = t.id; if (!t.rolesConfirmados) { quienAbierto = t.id; irQuien = true; }
    return t;
  };
  const avisoIngreso = (t) => {
    if (E.sinEtiquetas(t)) return toast('Este archivo no separa quién habla: no se audita. Expórtelo de nuevo con los hablantes separados.', 'warn');
    if (!E.auditable(t)) return toast('Indique quién es quién y confírmelo: hasta entonces no se sacan huecos ni síntomas.', 'warn');
    toast(`Transcripción analizada: ${pl(t.analisis.sugeridos.length, 'síntoma sugerido', 'síntomas sugeridos')}. Revise quién es quién y confírmelo.`);
  };
  const sinConfirmar = () => ST.transcripciones.filter((t) => !E.rolesOk(t));
  const avisoRoles = () => {
    const l = sinConfirmar(); if (!l.length) return '';
    return `<div class="alert warn iv-rolesaviso" role="status"><b>Roles sin confirmar</b> en ${pl(l.length, 'transcripción', 'transcripciones')}: ${l.map((t) => `<a href="#" data-tr="${t.id}" data-quien="1">${esc(t.nombre)}</a>`).join(' · ')}. Confirme en «¿Quién es quién?» qué voces son de la empresa y cuáles son suyas: solo se audita lo que dice la empresa. Lo que ya estaba guardado no se ha cambiado.</div>`;
  };
  // El mismo aviso en las demás pestañas (informes incluidos): lleva a la escucha con «¿Quién es quién?» abierto
  const avisoEnPestana = (host) => {
    const av = avisoRoles(); if (!av) return;
    host.insertAdjacentHTML('afterbegin', av);
    $$('.iv-rolesaviso a[data-quien]', host).forEach((a) => (a.onclick = (e) => { e.preventDefault(); trSel = a.dataset.tr; quienAbierto = trSel; irQuien = true; ir('escucha', { ver: true }); }));
  };
  const quienResumen = (tr) => {
    if (E.sinEtiquetas(tr)) return '<span class="iv-rolest stop">Sin hablantes separados: no se audita</span>';
    const g = (rol) => tr.hablantes.filter((h) => E.papelDe(tr, h.n) === rol).map((h) => esc(E.nombreDe(tr, h.n)));
    const emp = g('empresa'), con = g('consultor');
    return `${E.rolesOk(tr) ? '<span class="iv-rolest ok">Quién es quién confirmado</span>' : '<span class="iv-rolest warn">Roles sin confirmar</span>'} Empresa: ${emp.join(', ') || '—'} · Consultor: ${con.join(', ') || '—'} <a href="#" data-tr="${tr.id}" data-quien="1">${E.rolesOk(tr) ? 'Cambiar' : 'Revisar'}</a>`;
  };
  const muestras = (tr, h) => tr.turnos.filter((x) => x.h === h && x.t.split(/\s+/).length >= 4).slice(0, 2).map((x) => (x.t.length > 150 ? x.t.slice(0, 147).replace(/\s\S*$/, '') + '…' : x.t));
  const quienHTML = (tr) => {
    if (E.sinEtiquetas(tr)) return `<section class="glass pad stack iv-quien" id="ivQuien"><div class="eyebrow">¿Quién es quién?</div><div class="alert stop iv-sinet"><b>Este archivo no separa quién habla.</b> Todo el texto llega como un solo bloque, sin nombres ni «Speaker 1 / Speaker 2», así que no se puede saber qué dijo la empresa y qué dijo usted. Por eso no se audita: no salen huecos, síntomas ni lectura con Claude.</div><p class="small" style="margin:0">Exporte de nuevo la transcripción desde la grabadora o la herramienta de actas con los hablantes separados (por ejemplo «Speaker 1 / Speaker 2» o con sus nombres) y súbala otra vez. Después puede quitar esta.</p></section>`;
    const ok = E.rolesOk(tr), aud = E.auditable(tr);
    if (ok && quienAbierto !== tr.id) return '';
    const pend = quitarPend && quitarPend.id === tr.id ? quitarPend : null;
    const rol = (h) => (pend ? pend.roles[h] : E.papelDe(tr, h)) || 'otro';
    const nom = (h) => (pend ? pend.nombres[h] : (tr.nombres || {})[h]) || {};
    const msg = ok ? 'Puede cambiar el papel o el nombre de cada voz. Al confirmar se vuelve a analizar lo que dice la empresa.'
      : !tr.roles ? 'Esta transcripción se analizó antes de poder indicar el papel de cada voz. Se mantiene tal cual: revise quién es quién y confírmelo. Si al confirmar hay síntomas que salen de frases que no son de la empresa, se le enseñarán antes de quitar nada.'
      : aud ? `Propuesta de Atalaya: ${esc(tr.rolesMotivo || '')} Revísela y confírmela.`
      : `No se ha podido saber con seguridad quién es usted y quién es la empresa${tr.rolesMotivo ? ' (' + esc(tr.rolesMotivo.replace(/\.$/, '').replace(/^\w/, (c) => c.toLowerCase())) + ')' : ''}. Indique el papel de cada voz y pulse «Confirmar quién es quién»: hasta entonces no se sacan huecos, síntomas ni lectura con Claude.`;
    return `<section class="glass pad stack iv-quien" id="ivQuien"><div class="row"><div class="eyebrow">¿Quién es quién? · ${esc(tr.nombre)}</div><span class="spacer"></span>${ok ? '<span class="iv-rolest ok">Confirmado</span>' : '<span class="iv-rolest warn">Roles sin confirmar</span>'}</div>
      <p class="small" style="margin:0">${msg}</p>
      <div class="iv-quien-l">${tr.hablantes.map((h, i) => { const ms = muestras(tr, h.n), n = nom(h.n); return `<div class="iv-voz" data-voz="${i}"><div class="iv-voz-h"><b>${esc(h.n)}</b><small class="muted">${h.palabras.toLocaleString('es-ES')} palabras</small></div>
        <div class="iv-voz-m">${ms.map((m) => `<small>«${esc(m)}»</small>`).join('') || '<small class="muted">Sin frases largas.</small>'}</div>
        <div class="iv-voz-f"><label class="small">Papel<select class="input" data-rol>${Object.keys(E.ROLES).map((k) => `<option value="${k}" ${rol(h.n) === k ? 'selected' : ''}>${E.ROLES[k]}</option>`).join('')}</select></label>
        <label class="small">Nombre<input class="input" data-nom value="${esc(n.n || '')}" placeholder="${esc(h.n)}"></label><label class="small">Puesto<input class="input" data-pue value="${esc(n.puesto || '')}" placeholder="Gerente, socio…"></label></div></div>`; }).join('')}</div>
      ${pend ? `<div class="alert warn iv-quitar"><b>Con estos papeles, ${pl(pend.lista.length, 'síntoma guardado sale', 'síntomas guardados salen')} de frases que no son de la empresa.</b> ¿Los quita de «Síntomas y causas»?<ul class="small" style="margin:6px 0 0;padding-left:18px">${pend.lista.map((s) => `<li><b>${esc(s.t)}</b> · «${esc(s.cita)}»</li>`).join('')}</ul>
        <div class="row" style="margin-top:8px"><button class="btn solid small" id="ivQuitarSi">Quitarlos y confirmar</button><button class="btn small" id="ivQuitarNo">Conservarlos y confirmar</button><button class="btn ghost small" id="ivQuitarCancel">Volver</button></div></div>`
      : `<div class="row"><button class="btn solid small" id="ivQuienOk">Confirmar quién es quién</button>${ok ? '<button class="btn ghost small" id="ivQuienCerrar">Cerrar</button>' : ''}<small class="muted">Su nombre y el de su equipo (en «Primera sesión») ayudan a reconocer su voz.</small></div>`}</section>`;
  };
  const leerQuien = (host, tr) => {
    const roles = {}, nombres = {};
    $$('.iv-voz', host).forEach((d) => { const h = tr.hablantes[+d.dataset.voz].n; roles[h] = $('[data-rol]', d).value; const n = $('[data-nom]', d).value.trim(), p = $('[data-pue]', d).value.trim(); if (n || p) nombres[h] = { n, puesto: p }; });
    return { roles, nombres };
  };
  // Confirmar: si hay síntomas guardados cuya cita está en un turno que no es de la empresa, se enseñan y se pregunta antes.
  // Nada se quita sin esa respuesta; los que se conservan quedan marcados para no volver a preguntar.
  const confirmarQuien = (tr, roles, nombres, decision) => {
    const prueba = Object.assign({}, tr, { roles, rolesConfirmados: true }), set = E.empresaDe(prueba);
    if (!set.size) return toast('Marque al menos una voz como «Empresa»: sin ella no hay nada que auditar.', 'warn');
    const todas = ST.transcripciones.map((t) => (t === tr ? prueba : t));
    const lista = decision ? quitarPend.lista : ST.sintomas.filter((s) => s.cita && s.origen !== 'documentacion' && !s.conservar && E.citaEnTurno(s.cita, prueba, (x) => !set.has(x.h)) >= 0 && !E.citaDeEmpresa(s.cita, todas));
    if (lista.length && !decision) { quitarPend = { id: tr.id, roles, nombres, lista }; render(); return; }
    const antes = E.fiable(tr); // si no era fiable, al confirmar se saca todo de nuevo (síntomas, constantes, guion, objetivos)
    tr.roles = roles; tr.nombres = nombres; tr.rolesConfirmados = true; tr.clientesManual = true; if (!tr.rolesConfianza) tr.rolesConfianza = 'manual';
    E.reanalizar(tr);
    let quitados = 0;
    if (decision === 'quitar') { const fuera = new Set(lista); quitados = fuera.size; ST.sintomas = ST.sintomas.filter((s) => !fuera.has(s)); }
    else if (decision === 'conservar') lista.forEach((s) => { s.conservar = true; });
    quitarPend = null; quienAbierto = null;
    let r = [];
    if (V.cruce) { if (!antes) r = V.cruce.procesar([tr]); else if ((tr.momento || 'primera') === 'primera') { V.cruce.responderGuion(); V.cruce.aConstantes(false); } }
    guardar(); render();
    toast(`Quién es quién confirmado${quitados ? `; ${pl(quitados, 'síntoma quitado', 'síntomas quitados')}` : ''}${r.length ? ': ' + r.join('; ') : ''}.`);
  };
  const wireQuien = (host, tr) => {
    const ok = $('#ivQuienOk', host); if (ok) ok.onclick = () => { const q = leerQuien(host, tr); confirmarQuien(tr, q.roles, q.nombres); };
    const c = $('#ivQuienCerrar', host); if (c) c.onclick = () => { quienAbierto = null; render(); };
    const si = $('#ivQuitarSi', host); if (si) si.onclick = () => confirmarQuien(tr, quitarPend.roles, quitarPend.nombres, 'quitar');
    const no = $('#ivQuitarNo', host); if (no) no.onclick = () => confirmarQuien(tr, quitarPend.roles, quitarPend.nombres, 'conservar');
    const cc = $('#ivQuitarCancel', host); if (cc) cc.onclick = () => { quitarPend = null; render(); };
    if (irQuien) { irQuien = false; const q = $('#ivQuien', host); if (q) setTimeout(() => q.scrollIntoView({ block: 'start' }), 30); }
  };
  const analisisHTML = (tr) => {
    const an = tr.analisis, ya = new Set(ST.sintomas.map((s) => norm(s.cita)));
    const max = Math.max(1, ...an.lenguaje.map((l) => l.por1000));
    return `${tr.ia && E.auditable(tr) ? iaHTML(tr) : ''}
      <section class="glass pad stack" id="ivSecHuecos"><div class="eyebrow">Los huecos que delata su lenguaje</div><div class="iv-huecos">${an.huecos.map((h) => { const p = D.patron(h.id); return `<div class="iv-hueco ${h.peso ? (h.peso >= 3 ? 'stop' : 'warn') : ''}"><div class="row"><b>${esc(p.n)}</b><span class="spacer"></span><span class="iv-cnt">${h.peso || '—'}</span></div><small class="muted">${esc(p.q)}</small>${h.citas.length ? `<ul>${h.citas.slice(0, 3).map((c) => `<li>«${esc(c.cita)}»</li>`).join('')}</ul>` : '<p class="small muted" style="margin:4px 0 0">No observado en la sesión.</p>'}</div>`; }).join('')}</div></section>
      <div class="grid iv-two"><section class="glass pad stack" id="ivSecComo"><div class="eyebrow">Cómo habla</div>${an.lenguaje.map((l) => `<div class="iv-lx"><div class="row"><b>${esc(l.n)}</b><span class="spacer"></span><small class="muted">${l.cuenta} · ${String(l.por1000).replace('.', ',')} por mil palabras</small></div><div class="iv-bar"><span style="width:${(l.por1000 / max) * 100}%"></span></div><small class="muted">${esc(l.d)}</small>${l.ejemplos[0] ? `<small class="iv-ej">«${esc(l.ejemplos[0])}»</small>` : ''}</div>`).join('')}
          <div class="iv-lx"><div class="row"><b>«Yo» frente a «nosotros»</b><span class="spacer"></span><small class="muted">${an.yo} / ${an.nos}</small></div><small class="muted">${an.yo > an.nos * 2 ? 'Habla mucho más en primera persona: la empresa gira alrededor de él.' : 'Equilibrado: habla de la empresa como un equipo.'}</small></div></section>
        <section class="glass pad stack"><div class="eyebrow">Palabras que más repite</div><div class="iv-pal">${an.repite.map((x) => `<span class="chip">${esc(x.w)} <small>${x.n}</small></span>`).join('') || '<span class="small muted">Sin repeticiones destacadas.</span>'}</div><p class="small muted" style="margin:0">Pregunte qué quiere decir exactamente con cada una: la misma palabra puede significar cosas distintas para él y para su equipo.</p>
          <div class="eyebrow" id="ivSecResig">Lo que dice y lo que quiere decir</div>${an.resig.length ? `<div class="iv-resig">${an.resig.map((r) => `<div><small class="muted">Dice</small><b>«${esc(r.cita)}»</b><small class="muted">Puede estar diciendo</small><p>${esc(r.quiere)}</p><small class="muted">Pregunta para confirmarlo</small><p class="iv-pq">${esc(r.pregunta)}</p></div>`).join('')}</div>` : '<p class="small muted" style="margin:0">No hay frases tipo para resignificar en esta transcripción.</p>'}</section></div>
      <section class="glass pad stack" id="ivSecSug"><div class="row"><div class="eyebrow">Síntomas sugeridos</div><span class="spacer"></span><button class="btn small" id="ivSugTodo">Añadir todos los marcados</button></div><p class="small muted" style="margin:0">Cada uno con su cita literal. Marque los que comparte; después los enlazará a su causa.</p>
        <ul class="iv-sug">${an.sugeridos.map((s, i) => `<li><label><input type="checkbox" data-sg="${i}" ${ya.has(norm(s.cita)) ? 'disabled' : 'checked'}><span><b>«${esc(s.t)}»</b><small>${esc(s.hueco || '')} · ${esc(D.area(s.area).n)}${ya.has(norm(s.cita)) ? ' · ya añadido' : ''}</small></span></label></li>`).join('') || '<li class="small muted">Sin sugerencias: añada síntomas a mano en «Síntomas y causas».</li>'}</ul></section>`;
  };
  const iaHTML = (tr) => {
    const r = E.filtrarIA(tr.ia, tr) || {}, ya = new Set(ST.sintomas.map((s) => norm(s.cita)));
    return `<section class="glass pad stack iv-ia"><div class="eyebrow">Lectura en profundidad · Claude</div>${r.descartadas ? `<small class="muted">Solo lo que dice la empresa: ${pl(r.descartadas, 'cita descartada', 'citas descartadas')} por no estar tal cual en un turno de la empresa. No se usan en ningún informe.</small>` : ''}${r.lectura && r.lectura.partes > 1 ? `<small class="muted">Leída entera, en ${r.lectura.partes} partes.</small>` : ''}${(r.noVerificadas || []).length ? `<details class="small iv-nover"><summary>Ver ${pl(r.noVerificadas.length, 'la cita no verificada', 'las citas no verificadas')}</summary><ul style="margin:4px 0 0;padding-left:18px">${r.noVerificadas.map((x) => `<li><b>Cita no verificada</b>${x.t ? ` · ${esc(x.t)}` : x.tipo === 'cita_clave' ? ' · cita clave' : x.tipo === 'resignificacion' ? ' · resignificación' : ''}: ${x.cita ? `«${esc(x.cita)}»` : esc(x.motivo || '')}</li>`).join('')}</ul></details>` : ''}${r.cita_clave ? `<blockquote class="iv-cita">«${esc(r.cita_clave)}»</blockquote>` : ''}${r.resumen ? `<p style="margin:0">${esc(r.resumen)}</p>` : ''}
      ${(r.alertas || []).length ? `<div class="alert stop small">Alertas: ${r.alertas.map(esc).join(' · ')}</div>` : ''}
      ${(r.resignificaciones || []).length ? `<div class="iv-resig">${r.resignificaciones.map((x) => `<div><small class="muted">Dice</small><b>«${esc(x.dice)}»</b><small class="muted">Quiere decir</small><p>${esc(x.quiere)}</p><small class="muted">Pregunta</small><p class="iv-pq">${esc(x.pregunta)}</p></div>`).join('')}</div>` : ''}
      ${(r.sintomas || []).length ? `<div class="row"><b>Síntomas</b><span class="spacer"></span><button class="btn small" id="ivIASin">Añadir los marcados</button></div><ul class="iv-sug">${r.sintomas.map((s, i) => `<li><label><input type="checkbox" data-isg="${i}" ${ya.has(norm(s.cita)) ? 'disabled' : 'checked'}><span><b>${esc(s.t)}</b><small>«${esc(s.cita)}»${Number.isInteger(s.turno) ? ` · turno ${s.turno + 1}` : ''} · ${esc((D.area(s.area) || {}).n || s.area)} · gravedad ${esc(s.gravedad)}</small></span></label></li>`).join('')}</ul>` : ''}
      ${(r.causas || []).length ? `<div class="row"><b>Causas probables</b><span class="spacer"></span><button class="btn ghost small" id="ivIACau">Añadirlas como hipótesis</button></div><ol class="small" style="margin:0;padding-left:18px">${r.causas.map((c) => `<li><b>${esc(c.t)}</b> · ${esc((D.area(c.area) || {}).n || '')}${(c.explica || []).length ? ` — explica: ${c.explica.map(esc).join('; ')}` : ''}</li>`).join('')}</ol>` : ''}
      ${r.constantes ? `<div class="row"><small class="muted">Constantes leídas: ${D.CONSTANTES.map((c) => `${c.n} ${r.constantes[c.id] || '—'}`).join(' · ')}</small><span class="spacer"></span><button class="btn ghost small" id="ivIACte">Usarlas en las constantes vacías</button></div>` : ''}
      ${(r.preguntas_pendientes || []).length ? `<div><b class="small">Para la auditoría integral</b><ul class="small" style="margin:4px 0 0;padding-left:18px">${r.preguntas_pendientes.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}</section>`;
  };
  const wireAnalisis = (host, tr) => {
    const b = $('#ivSugTodo', host); if (b) b.onclick = () => { let n = 0; $$('[data-sg]', host).filter((c) => c.checked && !c.disabled).forEach((c) => { const s = tr.analisis.sugeridos[+c.dataset.sg]; ST.sintomas.push(Object.assign({ id: uid(), gravedad: 3 }, s)); n++; }); render(); toast(`${pl(n, 'síntoma añadido', 'síntomas añadidos')}.`); };
    const r = E.filtrarIA(tr.ia, tr); if (!r) return;
    const s1 = $('#ivIASin', host); if (s1) s1.onclick = () => { let n = 0; $$('[data-isg]', host).filter((c) => c.checked && !c.disabled).forEach((c) => { const s = r.sintomas[+c.dataset.isg]; ST.sintomas.push({ id: uid(), t: s.t, cita: s.cita, area: D.area(s.area) ? s.area : E.areaDe(s.cita, 'gob'), patron: D.patron(s.patron) ? s.patron : '', gravedad: Math.min(5, Math.max(1, +s.gravedad || 3)), origen: 'claude' }); n++; }); render(); toast(`${pl(n, 'síntoma añadido', 'síntomas añadidos')}.`); };
    const c1 = $('#ivIACau', host); if (c1) c1.onclick = () => { r.causas.forEach((c) => { if (!ST.causas.some((x) => norm(x.t) === norm(c.t))) ST.causas.push({ id: uid(), ref: null, t: c.t, area: D.area(c.area) ? c.area : 'gob', patron: '', esfuerzo: 3, estado: 'hipotesis', porques: ['', '', ''] }); }); render(); toast('Causas añadidas como hipótesis en «Síntomas y causas».'); };
    const k1 = $('#ivIACte', host); if (k1) k1.onclick = () => { D.CONSTANTES.forEach((c) => { if (!ST.constantes[c.id] && r.constantes[c.id]) ST.constantes[c.id] = Math.min(5, Math.max(1, +r.constantes[c.id])); }); render(); toast('Constantes completadas: revíselas en «Constantes vitales».'); };
  };

  /* La lógica de síntomas, triaje, auditoría, plan, sesiones e informes está en vistas.js */
  V.int = { ingerir, consultores, avisoIngreso, frases: D.frases, citaOk: D.citaOk, kw: D.kw, kwAlguna: D.kwAlguna, ETAPAS, FASES, BLOQUES, TABS, hecho, etapaDe, bloqueDe, estadoProducto, recVacio, objetivosHTML: () => objetivosHTML(), wireObjetivos: (h) => wireObjetivos(h), prioArea, PRIN_N, TERCEROS, VAGO, smartObj, evalObj, fraseObj, monitor, D, E, $, $$, esc, norm, uid, hoy, sumar, fCorta, fLarga, pl, ST_N, TRIAJE, guardar, guardarYa, toast, empresa, sintomasDe, desvDe, nivel, nivelAuto, global, cte, causaDe, pesoCausa, causasOrdenadas, veinte, veinteDe, porPeso, sugerirCausa, asegurarCausa, ruta, render, ir, VISTAS, botonesAmpliar: () => botonesAmpliar(), st: () => ST, set: (k, v) => { if (k === 'sesSel') sesSel = v; if (k === 'vistaPlan') vistaPlan = v; }, get: (k) => (k === 'sesSel' ? sesSel : k === 'vistaPlan' ? vistaPlan : null) };

  /* ---------- Arranque ---------- */
  V.start = async () => {
    A.sky && A.sky();
    const Pl = P();
    if (Pl) {
      const ok = await Pl.guard(); if (!ok) return; Pl.mountAccount($('#account'));
      if (A.assistant) A.assistant.init({ page: 'intervencion' });
      if (Pl.puede && !Pl.puede('intervencion')) {
        $('#ivTabs').innerHTML = ''; $('#ivRuta').innerHTML = '';
        Pl.bloqueo('iv', $('#ivPanel'));
        return;
      }
      if (Pl.empresas) await Pl.empresas.cargar();
    }
    ST = await cargar();
    const h = location.hash.replace('#', ''); if (VISTAS[h]) tab = h;
    else if (ST.recorrido && ST.recorrido.ultimo && VISTAS[ST.recorrido.ultimo.tab]) tab = ST.recorrido.ultimo.tab; // vuelve donde se quedó
    try { if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab); } catch (e) { /* nada */ }
    // Menú: el archivador común, por fases (la fase 3 con un bloque por producto y su estado)
    if (A.archivador) V.arch = A.archivador.montar({ mundo: 'iv', secuencial: true, recorrido: true, areas: areasArch, actual: () => tab, ir: (k) => ir(k, { ver: true }), estado: (k) => (hecho(k) ? 'hecho' : k === tab ? 'curso' : ''), antes: $('#ivHero'), portada: () => $('#ivHero'), panel: () => $('#ivPanel') });
    render();
    // Atrás y adelante del navegador: cada paso visitado es una entrada del historial
    const alVolver = () => { const k = location.hash.replace('#', ''); if (VISTAS[k] && k !== tab) ir(k, { volver: true }); };
    addEventListener('popstate', alVolver); addEventListener('hashchange', alVolver);
    // Al cambiar los datos de la empresa activa (nombre, ficha) se repinta con ellos
    addEventListener('atalaya:empresa', () => { if (ST) render(); });
    V.listo = true;
  };
})();
