/* Atalaya · Auditoría integral · Recorrido por servicios
   Del primer contacto al acompañamiento (ver PLAN-RECORRIDO-CONSULTOR.md):
   · Foto inicial: cierre de la sesión previa y qué servicio le toca primero.
   · Aceptación: estado de la propuesta integral y servicios contratados.
   · Servicio 1 · ¿Dónde está el dinero que gana la empresa?: documentación solicitada, análisis e informe.
   · Servicio 2 · Auditoría 360: foto completa en seis bloques (de los datos a la operativa).
   · Cada servicio cierra con su informe y con la propuesta del siguiente, generada con lo que acaba de revelar.
   Estado en ST.recorrido (core.js). Las vistas se registran aquí; recorrido.js les añade la ficha. */
(function () {
  const A = window.Atalaya, V = A.interv; if (!V || !V.int) return;
  const I = V.int, D = I.D;
  const { $, $$, esc, hoy, fCorta, fLarga, pl, toast, guardar, ir, VISTAS, empresa } = I;
  const S = () => I.st(), R = () => S().recorrido;
  const P = () => A.platform;
  const render = () => I.render();
  const num = (v) => { const n = +String(v == null ? '' : v).replace(/\./g, '').replace(',', '.'); return isFinite(n) ? n : 0; };
  const eur = (n) => (n < 0 ? '−' : '') + Math.round(Math.abs(+n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const pct = (x) => (isFinite(x) ? (Math.round(x * 10) / 10).toString().replace('.', ',') + ' %' : '—');
  const marca = (k) => { S().informes = S().informes || {}; S().informes[k] = new Date().toISOString(); guardar(); };
  const loc = (k) => { try { return JSON.parse(localStorage.getItem(P() ? P().k(k) : k)); } catch (e) { return null; } };
  const cargar = async (clave, ls) => { let r = null; try { if (P() && P().loadData) r = await P().loadData(clave); } catch (e) { r = null; } return r || loc(ls); };
  const luz = (st) => `<i class="ms-luz ${st || ''}"></i>`;
  const ESTADO_PROP = [['borrador', 'Borrador'], ['presentada', 'Presentada'], ['aceptada', 'Aceptada'], ['rechazada', 'Rechazada']];
  const prop = (k) => { const r = R(); r[k] = r[k] || {}; return r[k]; };
  const svc = (k) => R().servicios[k];

  /* ---------- Las reglas de «hecho» y los textos de cada paso nuevo ---------- */
  V.hechoExtra = Object.assign(V.hechoExtra || {}, {
    foto: (st) => !!(st.informes && st.informes.primera),
    aceptacion: (st) => ['aceptada', 'rechazada'].includes(st.recorrido.propuesta.estado),
    s1docs: (st) => { const d = st.recorrido.docs || {}, n = DOCS_S1.filter((x) => ['recibido', 'revisado', 'na'].includes(d[x.id] && d[x.id].e)).length; return n >= Math.ceil(DOCS_S1.length * 0.7); },
    s1dinero: (st) => (st.recorrido.dinero.notas || '').trim().length > 30,
    s1cierre: (st) => !!(st.informes && st.informes.dinero) && ['presentada', 'aceptada', 'rechazada'].includes((st.recorrido.propS2 || {}).estado),
    foto360: (st) => BLOQUES.filter((b) => { const f = (st.recorrido.foto360 || {})[b.id]; return f && (f.st || (f.nota || '').trim()); }).length >= 4,
    s2cierre: (st) => !!(st.informes && st.informes.auditoria) && ['presentada', 'aceptada', 'rechazada'].includes((st.recorrido.propS3 || {}).estado)
  });
  Object.assign(V.pasoTxt, {
    triaje: 'Confirme el triaje de cada área (urgencias, preferente o programable): de aquí salen las prioridades que ordenan la propuesta integral.',
    foto: 'Cierre la sesión previa con la foto inicial: sus prioridades, el 20 % de causas que explica el 80 % y qué servicio le toca primero. Entregue el informe de la sesión previa.',
    propuesta: 'Prepare la propuesta integral y personalizada: los tres servicios en orden, ajustados a sus prioridades, con el valor en juego y la forma de pago. Queda hecho al abrir el dossier.',
    aceptacion: 'Anote cómo quedó la propuesta (presentada, aceptada o rechazada) y qué servicios contrata. Al aceptarse, el primer servicio queda en curso.',
    s1docs: 'Pida la documentación del Servicio 1 con la solicitud para la empresa y marque lo que llega. Lo que suba en «Documentación» se reparte a los mundos.',
    s1dinero: 'Con las cuentas cargadas, mire año a año dónde acabó el beneficio (clientes, stock, inversiones, préstamos, dividendos o caja) y escriba sus conclusiones.',
    s1cierre: 'Entregue el informe «Dónde está su dinero» y presente, con lo que ha revelado, la propuesta de la Auditoría 360.',
    foto360: 'La foto completa en seis bloques, de los datos a la operativa: flujos de caja, sistema operativo, ABC de clientes y producto, estructura económica y sistema financiero. Ponga el semáforo y su nota en cada uno.',
    s2cierre: 'Entregue el informe de la auditoría 360 y presente la propuesta de acompañamiento de 6 a 12 meses, con sesiones quincenales por objetivos.'
  });

  /* ================= ETAPA 1 · FOTO INICIAL ================= */
  const servicioPrimero = () => {
    const r = I.ruta(), fin = r.find((x) => x.a.id === 'fin'), urgFin = fin && fin.n === 'stop';
    const top = I.causasOrdenadas().slice(0, 3);
    return { urgFin, texto: urgFin ? 'La caja está en urgencias: el Servicio 1 («¿Dónde está el dinero?») es lo primero y no admite espera. Sin saber dónde se queda el beneficio, cualquier otra decisión se toma a ciegas.'
      : 'El orden natural es el del método: primero saber dónde está el dinero (Servicio 1), después la foto completa (Auditoría 360) y, con ella, el acompañamiento por objetivos.', top };
  };
  VISTAS.foto = (host) => {
    const st = S(), r = I.ruta(), g = I.global(), v = I.veinte ? [...I.veinte()] : [], sp = servicioPrimero(); // veinte() devuelve un Set
    const citas = st.sintomas.filter((s) => s.origen !== 'documentacion' && V.cita(s.cita)).sort((a, b) => (b.gravedad || 0) - (a.gravedad || 0)).slice(0, 4);
    host.innerHTML = `<div class="glass pad stack">
        <div class="row"><div><div class="eyebrow">Foto inicial · cierre de la sesión previa</div><h3 style="margin:4px 0 0">${esc(empresa())}</h3><small class="muted">Lo que ya sabe después de escucharle. Con esto se prepara la propuesta integral.</small></div><span class="spacer"></span>${luz(g)}</div>
        <div class="sv-g3">
          <div class="sv-kpi"><span>Áreas en urgencias</span><b>${r.filter((x) => x.n === 'stop').length}</b></div>
          <div class="sv-kpi"><span>Síntomas</span><b>${st.sintomas.length}</b></div>
          <div class="sv-kpi"><span>Causas del 20 %</span><b>${v.length || '—'}</b></div>
        </div>
      </div>
      <div class="glass pad stack"><div class="eyebrow">Sus prioridades (del triaje)</div>
        ${r.length ? `<ol class="sv-prio">${r.slice(0, 5).map((x) => `<li class="iv-pri">${luz(x.n)}<b>${esc(x.a.n)}</b><small>${esc((I.TRIAJE[x.n] || { n: 'Sin triaje' }).n)} · ${pl(x.ss.length, 'síntoma', 'síntomas')}${x.cs.length ? ' · ' + pl(x.cs.length, 'causa', 'causas') : ''}</small><p>${esc([...new Set(x.ss.map((s) => s.t))].slice(0, 3).join(' · '))}${x.cs.length ? `<br><span class="muted">Puede venir de: ${esc(x.cs.slice(0, 2).map((c) => c.t).join('; '))}</span>` : ''}</p><button type="button" class="btn small" data-ver="${x.a.id}">Ver el detalle</button></li>`).join('')}</ol>` : '<p class="small muted">Todavía no hay triaje: termina «Síntomas y causas» y «Triaje y prioridades».</p>'}
      </div>
      ${v.length ? `<div class="glass pad stack"><div class="eyebrow">El 20 % de causas que explica el 80 %</div><ol class="sv-prio">${v.map((id) => st.causas.find((c) => c.id === id)).filter(Boolean).map((c) => `<li>${luz(c.estado === 'confirmada' ? 'stop' : 'warn')}<b>${esc(c.t)}</b><small>${esc((D.area(c.area) || {}).n || '')} · ${c.estado === 'confirmada' ? 'confirmada' : 'hipótesis'}</small></li>`).join('')}</ol></div>` : ''}
      <div class="glass pad stack"><div class="eyebrow">Lo que ha dicho la empresa</div>
        ${citas.length ? citas.map((s) => `<blockquote class="sv-cita">«${esc(V.cita(s.cita))}»<small>${esc(s.t)}</small></blockquote>`).join('') : '<p class="small muted">Todavía no hay frases listas para leer. En «Escucha y transcripción», pulse «Analizar las transcripciones».</p>'}
      </div>
      <div class="glass pad stack sv-sig"><div class="eyebrow">Qué servicio le toca primero</div><p>${esc(sp.texto)}</p>
        <ol class="sv-serv"><li class="${sp.urgFin ? 'urg' : ''}"><b>Servicio 1 · ¿Dónde está el dinero que gana la empresa?</b><small>Documentación, análisis e informe completo.</small></li><li><b>Servicio 2 · Auditoría integral 360</b><small>La foto completa: de los datos a la operativa.</small></li><li><b>Servicio 3 · Acompañamiento por objetivos (6 a 12 meses)</b><small>Sesiones quincenales sobre las prioridades que revela la auditoría.</small></li></ol>
        <div class="row"><button class="btn solid" id="svInfPrevia">Informe de la sesión previa (para la empresa)</button><button class="btn" data-ir="propuesta">Preparar la propuesta integral →</button></div>
      </div>`;
    $('#svInfPrevia', host).onclick = () => V.informes.primera && V.informes.primera();
    $$('[data-ir]', host).forEach((b) => (b.onclick = () => ir(b.dataset.ir, { ver: true })));
  };

  /* ================= ETAPA 2 · ACEPTACIÓN ================= */
  VISTAS.aceptacion = (host) => {
    const r = R(), p = r.propuesta, s = r.servicios;
    host.innerHTML = `<div class="glass pad stack">
        <div class="eyebrow">Propuesta integral</div>
        <div class="sv-g3"><label class="small">Estado<select class="input" data-p="estado">${ESTADO_PROP.map(([k, n]) => `<option value="${k}" ${p.estado === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="small">Fecha<input class="input" type="date" data-p="fecha" value="${esc(p.fecha || '')}"></label>
          <div class="row" style="align-items:end"><button class="btn ghost small" data-ir="propuesta">Ver la propuesta integral</button></div></div>
        ${p.estado === 'rechazada' ? `<label class="small">Motivo (queda en su autoevaluación)<textarea class="input" rows="2" data-p="motivo" placeholder="Precio, momento, no vio el valor, otra prioridad…">${esc(p.motivo || '')}</textarea></label>` : ''}
      </div>
      <div class="glass pad stack"><div class="eyebrow">Servicios contratados</div><small class="muted">Cada servicio se presenta y se acepta por separado; al cerrar uno se presenta la propuesta del siguiente.</small>
        <ul class="sv-contr">
          ${[['s1', 'Servicio 1 · ¿Dónde está el dinero que gana la empresa?', 's1docs'], ['s2', 'Servicio 2 · Auditoría integral 360', 'documentacion'], ['s3', 'Servicio 3 · Acompañamiento por objetivos', 'arranque']].map(([k, n, t]) => `<li><label><input type="checkbox" data-s="${k}" ${s[k].contratado ? 'checked' : ''}> <b>${n}</b></label>
            <select class="input small" data-se="${k}">${[['', 'Sin empezar'], ['curso', 'En curso'], ['entregado', 'Entregado']].map(([v, l]) => `<option value="${v}" ${s[k].estado === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            ${k === 's3' ? `<select class="input small" data-sm>${[6, 9, 12].map((m) => `<option value="${m}" ${+s.s3.meses === m ? 'selected' : ''}>${m} meses</option>`).join('')}</select>` : ''}
            <button class="btn ghost small" data-ir="${t}">Ir →</button></li>`).join('')}
        </ul>
      </div>`;
    $$('[data-p]', host).forEach((x) => (x.onchange = () => {
      p[x.dataset.p] = x.value;
      if (x.dataset.p === 'estado' && x.value === 'aceptada') { if (!p.fecha) p.fecha = hoy(); if (!s.s1.contratado) s.s1.contratado = true; if (!s.s1.estado) s.s1.estado = 'curso'; toast('Propuesta aceptada: el Servicio 1 queda en curso.'); }
      guardar(); render();
    }));
    $$('[data-s]', host).forEach((x) => (x.onchange = () => { s[x.dataset.s].contratado = x.checked; if (x.checked && !s[x.dataset.s].estado) s[x.dataset.s].estado = 'curso'; guardar(); render(); }));
    $$('[data-se]', host).forEach((x) => (x.onchange = () => { s[x.dataset.se].estado = x.value; guardar(); render(); }));
    const sm = $('[data-sm]', host); if (sm) sm.onchange = () => { s.s3.meses = +sm.value; guardar(); };
    $$('[data-ir]', host).forEach((b) => (b.onclick = () => ir(b.dataset.ir, { ver: true })));
  };

  /* ================= ETAPA 3 · SERVICIO 1 · ¿DÓNDE ESTÁ EL DINERO? ================= */
  const DOCS_S1 = [
    { id: 'cuentas', n: 'Cuentas anuales de los últimos 3 a 5 años', d: 'Balance y cuenta de resultados de cada año (las depositadas en el Registro valen).' },
    { id: 'sumas', n: 'Sumas y saldos del año en curso', d: 'Para ver el año que va, no solo los cerrados.' },
    { id: 'bancos', n: 'Extractos bancarios y pólizas', d: 'Últimos 12 meses de cada cuenta y el límite y dispuesto de cada póliza.' },
    { id: 'clientes', n: 'Clientes con lo pendiente de cobro', d: 'Antigüedad de la deuda de cada cliente y plazos pactados.' },
    { id: 'proveedores', n: 'Proveedores con lo pendiente de pago', d: 'Para saber quién financia a quién.' },
    { id: 'prestamos', n: 'Préstamos, leasing y renting', d: 'Cuota, plazo pendiente y tipo de cada uno.' },
    { id: 'stock', n: 'Inventario o valoración del stock', d: 'Con su antigüedad si se puede.' },
    { id: 'inversiones', n: 'Inversiones de los últimos años', d: 'Maquinaria, vehículos, naves, obras: importe y cómo se pagó.' },
    { id: 'socios', n: 'Dividendos y retribución de los socios', d: 'Lo que han sacado los socios por cualquier vía.' }
  ];
  const DOC_E = [['', 'Sin pedir'], ['pedido', 'Pedido'], ['recibido', 'Recibido'], ['revisado', 'Revisado'], ['na', 'No aplica']];
  VISTAS.s1docs = (host) => {
    const d = R().docs;
    const n = DOCS_S1.filter((x) => ['recibido', 'revisado', 'na'].includes(d[x.id] && d[x.id].e)).length;
    host.innerHTML = `<div class="glass pad stack">
        <div class="row"><div><div class="eyebrow">Servicio 1 · documentación que se pide</div><small class="muted">${n} de ${DOCS_S1.length} recibidos o resueltos. Envíele la solicitud y marque lo que llega.</small></div><span class="spacer"></span><button class="btn solid small" id="svSolic">Solicitud para la empresa</button></div>
        <div class="iv-prog"><span style="width:${Math.round((n / DOCS_S1.length) * 100)}%"></span></div>
        <ul class="sv-docs">${DOCS_S1.map((x) => { const v = d[x.id] || {}; return `<li class="${v.e || ''}"><div><b>${esc(x.n)}</b><small>${esc(x.d)}</small></div><select class="input small" data-d="${x.id}">${DOC_E.map(([k, l]) => `<option value="${k}" ${(v.e || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input class="input small" data-dn="${x.id}" value="${esc(v.nota || '')}" placeholder="Nota"></li>`; }).join('')}</ul>
        <div class="row"><button class="btn" data-ir="documentacion">Subir lo recibido en «Documentación» →</button></div>
      </div>`;
    $$('[data-d]', host).forEach((x) => (x.onchange = () => { d[x.dataset.d] = Object.assign(d[x.dataset.d] || {}, { e: x.value, f: hoy() }); guardar(); render(); }));
    $$('[data-dn]', host).forEach((x) => (x.oninput = () => { d[x.dataset.dn] = Object.assign(d[x.dataset.dn] || {}, { nota: x.value }); guardar(); }));
    $('#svSolic', host).onclick = () => informeSolicitud();
    $$('[data-ir]', host).forEach((b) => (b.onclick = () => ir(b.dataset.ir, { ver: true })));
  };
  const informeSolicitud = () => {
    const In = A.informe; In.reset();
    const d = R().docs;
    const EST_D = { '': 'Pendiente de recibir', pedido: 'Solicitado', recibido: 'Recibido', revisado: 'Recibido y revisado', na: 'No aplica' };
    const html = In.cover({ tipo: 'Solicitud de documentación', kicker: 'Análisis de beneficio y caja · ¿Dónde está el dinero que gana su empresa?', titulo: 'Documentación que necesitamos', subtitulo: 'Con estos documentos reconstruimos año a año dónde ha ido el dinero que la empresa gana.', empresa: empresa() })
      + In.summary('Para qué la pedimos', '<p>La cuenta de resultados dice cuánto gana la empresa; el banco dice cuánto dinero tiene. La diferencia está en algún sitio: clientes que aún no han pagado, stock, inversiones, préstamos o lo que han retirado los socios. Con esta documentación le enseñaremos dónde está cada euro.</p>')
      + In.section('Documentos', In.table(['Documento', 'Detalle', 'Estado'], DOCS_S1.map((x) => [x.n, x.d, EST_D[(d[x.id] || {}).e || ''] || 'Pendiente de recibir'])))
      + In.section('Cómo enviarla', '<p>Puede enviarla en PDF, Excel o fotografía legible. Si algún documento no existe, díganoslo: también es información. Trataremos todo con confidencialidad.</p>')
      + In.foot('Documento para la empresa.');
    In.open({ titulo: 'Solicitud de documentación', html, paginado: true }); marca('solicitud');
  };

  // Las vistas que leen otros mundos pintan dentro de su propia caja: la cabecera del paso y la navegación se quedan
  const caja = (host, txt) => { host.innerHTML = `<div class="sv-async stack"><div class="glass pad"><small class="muted">${txt}</small></div></div>`; return host.querySelector('.sv-async'); };
  /* Dónde está el dinero: js/conjunto-core.js con las cuentas de cada sociedad (V.cuentas) */
  const J = A.conjunto, sd = V.sinDato, anioSel = (an, dn) => an.F.find((f) => f.anio === dn.anio) || an.F[an.F.length - 1];
  const barras = (l, t) => (l.length ? `<div class="eyebrow">${t}</div><div class="sv-barras">${l.map((u) => `<div><span>${esc(u.n)}</span><i style="width:${Math.max(2, u.pct)}%"></i><b>${eur(u.v)}</b></div>`).join('')}</div>` : '');
  const faltaDoc = (K) => `${K.sinDoc.length ? `Hay cuentas sin su documento y no se usan: ${K.sinDoc.map((x) => `${x.n} (${x.anios.join(', ')})`).join(' · ')}. ` : ''}${K.sin.length ? `Sin cuentas: ${J.lista(K.sin)}. ` : ''}Hacen falta dos cierres seguidos de cada sociedad.`;
  VISTAS.s1dinero = (host0) => {
    const host = caja(host0, 'Leyendo las cuentas de cada sociedad…');
    V.cuentas().then((K) => {
      if (!host.isConnected) return; // la vista ya cambió mientras se leían las cuentas
      const an = K.an, dn = R().dinero;
      if (!an) host.innerHTML = `<div class="glass pad stack"><div class="eyebrow">Servicio 1 · ¿Dónde está el dinero?</div>${V.sectorHTML(K)}<div class="alert warn">${esc(faltaDoc(K))} Atalaya no inventa cifras.</div><div class="row"><a class="btn solid" href="${K.es ? 'mapa.html#cuentas' : 'estrategia.html#origen'}">Cargar las cuentas</a><button class="btn" data-ir="s1docs">Ver la documentación pedida</button></div></div>${notasHTML(dn)}`;
      else {
        const f = anioSel(an, dn), T = [['Resultado', an.benAc], ['Cambio del dinero en bancos', an.cajaAc], ['En cobros y existencias', an.atrAc], ['Cambio de la deuda', an.deuAc]];
        host.innerHTML = `<div class="glass pad stack"><div class="row"><div><div class="eyebrow">Servicio 1 · ¿Dónde está el dinero que gana la empresa?</div>${V.sectorHTML(K)}</div><span class="spacer"></span>${luz(an.st)}</div>
            <div class="sv-g4">${T.map(([k, v]) => `<div class="sv-kpi"><span>${k}</span><b>${sd(v)}</b></div>`).join('')}</div>
            <ul class="sv-lect">${an.lect.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>${K.es ? `<small class="muted">Entran: ${esc(J.lista(an.socs))}.${an.fuera.concat(K.sin).length ? ` No entran, por falta de dos cierres seguidos: ${esc(J.lista(an.fuera.concat(K.sin)))}.` : ''}</small>` : ''}</div>
          <div class="glass pad stack"><div class="row"><div class="eyebrow">Año a año</div><span class="spacer"></span>${an.F.map((x) => `<button type="button" class="chip" data-an="${x.anio}" aria-pressed="${x === f}">${x.anio}</button>`).join('')}</div>
            <div class="sv-2">${`<div class="stack">${barras(f.origenes, `De dónde salió en ${f.anio}`)}</div><div class="stack">${barras(f.usos, `Adónde fue en ${f.anio}`)}</div>`}</div><small class="muted">Las dos columnas suman lo mismo: es el balance entero, sin repartir nada a ojo.${f.falta.length ? ' Lo que las cuentas no detallan está en «Otros movimientos».' : ''}</small></div>
          ${K.es ? `<div class="glass pad stack"><div class="eyebrow">Sociedad a sociedad</div>${K.porSoc.map(({ s, an: a }) => `<details class="iv-plega"><summary><b>${esc(s.n)}</b><small>${a ? `resultado ${sd(a.benAc)} · bancos ${sd(a.cajaAc)}` : 'le falta un segundo cierre'}</small></summary>${a ? `<ul class="sv-lect">${a.lect.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<small class="muted">${esc(s.fuente || '')}</small></details>`).join('')}</div>` : ''}${notasHTML(dn)}`;
        $$('[data-an]', host).forEach((b) => { b.onclick = () => { dn.anio = +b.dataset.an; guardar(); render(); }; });
      }
      V.sectorOir(host); wireNotas(host, dn);
      $$('[data-ir]', host).forEach((b) => (b.onclick = () => ir(b.dataset.ir, { ver: true })));
      if (I.botonesAmpliar) I.botonesAmpliar();
    }).catch((e) => { host.innerHTML = `<div class="alert warn">No se han podido leer las cuentas: ${esc(e.message)}</div>`; });
  };
  const notasHTML = (dn) => `<div class="glass pad stack"><div class="eyebrow">Sus conclusiones (van al informe)</div><textarea class="input" rows="5" id="svDinNotas" placeholder="Qué explica la diferencia entre beneficio y caja, qué decisión la causa y qué propone atacar primero…">${esc(dn.notas || '')}</textarea><div class="row"><button class="btn solid" data-ir="s1cierre">Informe y siguiente propuesta →</button></div></div>`;
  const wireNotas = (host, dn) => { const t = $('#svDinNotas', host); if (t) t.oninput = () => { dn.notas = t.value; guardar(); }; };

  // Qué se haría primero, según lo que más dinero se ha llevado
  const PRIO = {
    cobrar: (v) => `Cobrar antes: ${eur(v)} se han quedado en cobros pendientes. El primer paso es la lista de quién debe, cuánto y desde cuándo.`,
    existencias: (v) => `Vender antes de comprar más: ${eur(v)} han ido a existencias e inmuebles por vender. El primer paso es un calendario de venta de cada uno, con precio y fecha.`,
    fijo: (v) => `Ligar cada inversión a cómo se paga: se han invertido ${eur(v)}. El primer paso es ver qué parte se pagó con beneficio y qué parte con deuda.`,
    deuda: (v) => `Ordenar la deuda: ha subido ${eur(v)}. El primer paso es un calendario con cada acreedor, su importe, su fecha y la venta o el cobro que lo paga.`,
    grupo: (v) => `Poner por escrito los préstamos entre sociedades: ${eur(v)} han pasado a otras del grupo. A validar con su asesoría.`
  };
  const informeDinero = async () => {
    const In = A.informe, K = await V.cuentas(true), an = K.an, dn = R().dinero, con = (v, l) => sd(v) + (v != null && l.length ? ` (sin ${J.lista(l)})` : ''); In.reset();
    const nl = (t) => esc(t || '').replace(/\n+/g, '</p><p>'), quien = K.es ? 'las sociedades del grupo' : 'la empresa';
    let html = In.cover({ tipo: 'Informe', kicker: 'Análisis de beneficio y caja', titulo: K.es ? '¿Dónde está el dinero que gana el grupo?' : '¿Dónde está el dinero que gana su empresa?', subtitulo: 'Lo que se ha ganado frente a lo que hay en el banco.', empresa: empresa(), sector: K.sector, ambito: K.es ? `${K.todas.length} sociedades` : '', periodo: an ? `Cierres de ${an.desde} a ${an.hasta}` : '' });
    if (!an) html += In.summary('Resumen', `<p>No se dispone de las cuentas de dos cierres seguidos de ${quien}: no puede reconstruirse dónde está el dinero. ${esc(faltaDoc(K))}</p>`);
    else {
      const u = an.F[an.F.length - 1], acum = (k) => an.F.reduce((s, x) => s + (x.v[k] || 0), 0), prio = ['deuda', 'cobrar', 'existencias', 'fijo', 'grupo'].map((k) => [k, k === 'deuda' ? acum(k) : -acum(k)]).filter((x) => x[1] > 1000).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const filas = (l) => l.filter((x) => x.v >= 1).map((x) => [x.n, eur(x.v), x.e ? x.e + ' de cada 100 €' : 'Menos de 1 de cada 100 €']);
      html += In.summary('En pocas palabras', `<p><b>${esc(an.lect[0])}</b></p><ul>${an.lect.slice(1).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`, an.st)
        + (K.es ? In.section('Las sociedades, una a una', In.table(['Sociedad', 'Resultado', 'Cambio del dinero en bancos', 'En cobros y existencias', 'Cambio de la deuda'], K.porSoc.map(({ s, an: a }) => [s.n].concat(a ? [sd(a.benAc), sd(a.cajaAc), sd(a.atrAc), sd(a.deuAc)] : ['Falta un cierre', '—', '—', '—'])).concat(an.n > 1 ? [[{ h: '<b>Juntas</b>' }, sd(an.benAc), sd(an.cajaAc), con(an.atrAc, an.sin.atr), con(an.deuAc, an.sin.deu)]] : []), { num: [1, 2, 3, 4] }) + (K.sin.length ? `<p class="rp-muted">Sin cuentas todavía: ${esc(J.lista(K.sin))}.</p>` : ''), 'Lo que ha cambiado en el periodo. No se descuenta lo que se venden o se prestan entre ellas.') : '')
        + (u.origenes.length ? In.section(`De dónde salió el dinero en ${u.anio}`, In.table(['Origen', 'Importe', 'Peso'], filas(u.origenes), { num: [1] })) : '')
        + (u.usos.length ? In.section(`Adónde fue en ${u.anio}`, In.table(['Destino', 'Importe', 'Peso'], filas(u.usos), { num: [1] }), 'Suma lo mismo que la tabla anterior: es el balance entero.') : '')
        + (an.F.length > 1 ? In.section('Cómo ha ido cada año', In.table(['Año', 'Resultado', 'Cambio del dinero en bancos', 'En cobros y existencias', 'Inversión', 'Cambio de la deuda'], an.F.map((x) => [String(x.anio), sd(x.bn), sd(x.caja), sd(x.atrapado), sd(x.inversion), sd(x.deuda)]), { num: [1, 2, 3, 4, 5] })) : '')
        + (prio.length ? In.section('Por dónde empezar', `<ol>${prio.map(([k, v]) => `<li>${esc(PRIO[k](v))}</li>`).join('')}</ol>`, 'Primero, lo que más dinero ha movido.') : '');
    }
    if ((dn.notas || '').trim()) html += In.section('Nuestra valoración', `<p>${nl(dn.notas)}</p>`);
    html += In.section('Siguiente paso', '<p>Este informe dice dónde está el dinero. La auditoría 360 explica por qué está ahí y qué hay que cambiar primero.</p>')
      + In.section('De dónde salen las cifras', `${K.soc.length ? In.table(['Sociedad', 'Documento'], K.soc.map((s) => [s.n, [...new Set(s.serie.map((x) => x.fuente))].join('; ')])) : ''}<p class="rp-muted">Son las cuentas que nos ha entregado ${K.es ? 'el grupo' : 'la empresa'}; no se han auditado.${an && an.F.some((x) => x.falta.length) ? ' Lo que esas cuentas no detallan está en «Otros movimientos del balance».' : ''}</p>`)
      + In.foot('Informe para la empresa, con las cuentas que ha entregado.');
    In.open({ titulo: 'Dónde está su dinero', html, clave: 'iv:dinero', calidad: V.calidadDe('iv:dinero', K) }); marca('dinero');
  };

  /* ---------- Propuestas de cada servicio (S2 tras el dinero, S3 tras la 360) ---------- */
  const PROP = {
    propS2: { titulo: 'Propuesta · Auditoría integral 360', kicker: 'Propuesta de servicios', sub: 'La foto completa de su empresa, de los datos a la operativa.',
      alcance: ['Datos de partida y documentación de todas las áreas', 'Flujos de caja: cobros, pagos, tesorería a 13 semanas', 'Sistema operativo: procesos, tiempos y método de trabajo', 'ABC de clientes y de producto: quién y qué deja margen', 'Estructura económica: márgenes, costes fijos y punto de equilibrio', 'Sistema financiero: deuda, financiación y riesgos'],
      entregables: ['Informe de la auditoría integral 360 con la foto completa', 'Mapa de prioridades ordenado: liquidez, rentabilidad, crecimiento', 'Propuesta de acompañamiento por objetivos'], plazo: '4 a 6 semanas' },
    propS3: { titulo: 'Propuesta · Acompañamiento por objetivos', kicker: 'Propuesta de servicios', sub: 'Sesiones quincenales para alcanzar los objetivos que usted se marque.',
      alcance: ['Arranque: las reglas básicas de funcionamiento de una empresa y el método SMART', 'Objetivos SMART que dependen solo de quien los ejecuta, con su acción diaria', 'Sesiones quincenales sobre las prioridades que revela la auditoría', 'Formación de apoyo en cada tema y acción directa del empresario', 'Acta y manual de formación de cada sesión'],
      entregables: ['Actas de cada sesión con acuerdos, responsables y fechas', 'Manuales de formación de los temas trabajados', 'Seguimiento de objetivos y del plan de intervención'], plazo: '6 a 12 meses' }
  };
  const hallazgosS1 = async () => { const K = await V.cuentas(); return K.an ? K.an.lect : []; };
  const informePropuesta = async (k) => {
    const In = A.informe, T = PROP[k], pr = prop(k); In.reset();
    const K = await V.cuentas(), visto = k === 'propS2' ? await hallazgosS1() : I.ruta().filter((x) => x.n === 'stop' || x.n === 'warn').slice(0, 5).map((x) => `${x.a.n} (prioridad ${x.n === 'stop' ? 'alta' : 'media'})${x.cs[0] ? ': ' + x.cs[0].t.charAt(0).toLowerCase() + x.cs[0].t.slice(1) : ''}`);
    const meses = k === 'propS3' ? (+pr.meses || +R().servicios.s3.meses || 6) : 0;
    // Mismo cálculo que el calendario de sesiones (plan.js): meses contratados y frecuencia de la propuesta
    const paso = +pr.frecuencia || 14, nSes = Math.floor(Math.round(meses * 52 / 12) * 7 / paso), CADA = { 7: 'cada semana', 14: 'cada quince días', 21: 'cada tres semanas', 28: 'cada mes' };
    let html = In.cover({ tipo: 'Propuesta', kicker: T.kicker, titulo: T.titulo, subtitulo: T.sub, empresa: empresa(), sector: K.sector, ambito: K.es ? `${K.todas.length} sociedades` : '' })
      + In.summary('Por qué ahora', `<p>${k === 'propS2' ? 'Ya sabemos dónde está el dinero. Ahora toca entender por qué se queda ahí y qué hay que cambiar para que no vuelva a pasar.' : 'La auditoría ha ordenado las prioridades. El acompañamiento las convierte en objetivos que usted alcanza, quincena a quincena.'}</p>`)
      + (visto.length ? In.section('Lo que hemos visto', `<ul>${visto.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`) : '')
      + In.section('Qué haremos', `<ul>${T.alcance.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`)
      + In.section('Qué recibirá', `<ul>${T.entregables.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`)
      + In.section('Cómo trabajaremos', k === 'propS3' ? `<p>${meses} meses con una sesión ${CADA[paso] || 'cada quince días'} (unas ${nSes} sesiones). Las primeras se dedican a las reglas básicas y al método SMART; después, cada sesión aborda una prioridad con su formación y una acción directa suya.</p>` : `<p>Plazo orientativo: ${T.plazo}. Revisamos la documentación de cada área, hablamos con las personas clave y verificamos sobre el terreno.</p>`)
      + (pr.precio ? In.section('Inversión', `<p><b>${esc(pr.precio)}</b>${pr.forma ? ' · ' + esc(pr.forma) : ''}</p>`) : '')
      + (pr.notas ? In.section('Notas', `<p>${esc(pr.notas)}</p>`) : '')
      + In.foot('Propuesta para la empresa.');
    In.open({ titulo: T.titulo, html, clave: 'iv:' + k, calidad: V.calidadDe('iv:' + k, K, { importe: !!pr.precio }) }); marca(k);
  };
  const propForm = (k) => { const pr = prop(k), T = PROP[k]; return `<div class="glass pad stack"><div class="row"><div><div class="eyebrow">${esc(T.titulo)}</div><small class="muted">${esc(T.sub)}</small></div></div>
      <div class="sv-g3"><label class="small">Honorarios<input class="input" data-pf="precio" value="${esc(pr.precio || '')}" placeholder="${k === 'propS3' ? 'p. ej. 1.200 € al mes' : 'p. ej. 4.500 €'}"></label><label class="small">Forma de pago<input class="input" data-pf="forma" value="${esc(pr.forma || '')}" placeholder="50 % al inicio, 50 % a la entrega"></label>${k === 'propS3' ? `<label class="small">Duración<select class="input" data-pf="meses">${[6, 9, 12].map((m) => `<option value="${m}" ${(+pr.meses || 6) === m ? 'selected' : ''}>${m} meses</option>`).join('')}</select></label><label class="small">Frecuencia<select class="input" data-pf="frecuencia">${[[7, 'Semanal'], [14, 'Quincenal'], [28, 'Mensual']].map(([v, t]) => `<option value="${v}" ${(+pr.frecuencia || 14) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : `<label class="small">Estado<select class="input" data-pf="estado">${ESTADO_PROP.map(([v, n]) => `<option value="${v}" ${(pr.estado || 'borrador') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`}</div>
      ${k === 'propS3' ? `<label class="small">Estado<select class="input" data-pf="estado">${ESTADO_PROP.map(([v, n]) => `<option value="${v}" ${(pr.estado || 'borrador') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      ${(() => { const H = V.plantillas ? V.plantillas.leer().honorarios.filter((h) => +String(h.importe).replace(/\./g, '').replace(',', '.') > 0) : []; return H.length ? `<label class="small">Honorarios del catálogo de su firma<select class="input" data-cat="${k}"><option value="">Elegir…</option>${H.map((h, i) => `<option value="${i}" ${pr.catalogo === h.id ? 'selected' : ''}>${esc(h.concepto)} · ${esc(V.plantillas.honorarioTxt(h))}</option>`).join('')}</select></label>` : ''; })()}
      <div data-conv="${k}"></div>
      <label class="small">Notas para la propuesta<textarea class="input" rows="2" data-pf="notas">${esc(pr.notas || '')}</textarea></label>
      <div class="row"><button class="btn solid" data-prop="${k}">Abrir la propuesta</button></div></div>`; };
  const wireProp = (host, k) => {
    const pr = prop(k);
    $$('[data-pf]', host).forEach((x) => (x.onchange = x.oninput = () => {
      pr[x.dataset.pf] = ['meses', 'frecuencia'].includes(x.dataset.pf) ? +x.value : x.value;
      if (x.dataset.pf === 'estado' && x.value === 'aceptada') { const sv = k === 'propS2' ? 's2' : 's3'; svc(sv).contratado = true; if (!svc(sv).estado) svc(sv).estado = 'curso'; if (k === 'propS3') svc('s3').meses = +pr.meses || 6; toast(`Aceptada: el ${k === 'propS2' ? 'Servicio 2' : 'Servicio 3'} queda en curso.`); }
      guardar(); if (x.tagName === 'SELECT') render();
    }));
    $$('[data-prop]', host).forEach((b) => (b.onclick = () => informePropuesta(b.dataset.prop)));
    // Precio con un clic desde el catálogo de honorarios de la firma
    $$('[data-cat]', host).forEach((x) => (x.onchange = () => { if (x.value === '') return; const H = V.plantillas.leer().honorarios.filter((h) => +String(h.importe).replace(/\./g, '').replace(',', '.') > 0), h = H[+x.value]; if (!h) return; pr.precio = V.plantillas.honorarioTxt(h); pr.catalogo = h.id; guardar(); render(); toast('Honorarios del catálogo aplicados.'); }));
    if (V.conversion) V.conversion.wireServicio(host, k);
  };
  VISTAS.s1cierre = (host) => {
    const s1 = svc('s1');
    host.innerHTML = `<div class="glass pad stack"><div class="eyebrow">Servicio 1 · entrega</div>
        <div class="row"><button class="btn solid" id="svInfDin">Informe «Dónde está su dinero»</button><label class="small"><input type="checkbox" id="svS1Ent" ${s1.estado === 'entregado' ? 'checked' : ''}> Servicio entregado</label></div>
        <small class="muted">El informe recoge el análisis año a año y sus conclusiones. Después, presente la propuesta de la Auditoría 360 con lo que ha revelado.</small></div>${propForm('propS2')}`;
    $('#svInfDin', host).onclick = () => informeDinero();
    $('#svS1Ent', host).onchange = (e) => { s1.estado = e.target.checked ? 'entregado' : 'curso'; guardar(); render(); };
    wireProp(host, 'propS2');
  };

  /* ================= ETAPA 4 · FOTO 360 ================= */
  const BLOQUES = [
    { id: 'datos', n: 'Datos de partida', q: '¿Qué información tiene la empresa y cuánta se puede creer?', areas: ['inf'] },
    { id: 'caja', n: 'Flujos de caja', q: '¿Cómo entra y sale el dinero, y con cuánta antelación se ve?', areas: ['fin'] },
    { id: 'operativo', n: 'Sistema operativo', q: '¿Cómo se trabaja: procesos, tiempos, método y responsables?', areas: ['ope', 'tie', 'per'] },
    { id: 'abc', n: 'ABC de clientes y de producto', q: '¿Quién y qué deja margen, y cuánto depende la empresa de pocos?', areas: ['com'] },
    { id: 'economica', n: 'Estructura económica', q: '¿Cómo se reparte cada euro de venta: margen, personal, fijos y resultado?', areas: [] },
    { id: 'financiero', n: 'Sistema financiero', q: '¿Cómo se financia: deuda, plazos, coste y autonomía?', areas: ['leg', 'gob'] }
  ];
  const peor = (l) => (l.includes('stop') ? 'stop' : l.includes('warn') ? 'warn' : l.length ? 'ok' : '');
  const datos360 = async () => {
    const cuenta = V.cruce && V.cruce.leerCuenta ? await V.cruce.leerCuenta() : null, K = await V.cuentas();
    const estado = V.cruce && V.cruce.estadoDatos ? await V.cruce.estadoDatos() : null;
    const out = {};
    BLOQUES.forEach((b) => { out[b.id] = []; b.areas.forEach((a) => ((cuenta && cuenta.out ? cuenta.out[a] : cuenta && cuenta[a]) || { datos: [] }).datos.forEach((x) => out[b.id].push(x))); });
    // Los avisos de otros mundos llevan su nombre como valor: aquí se dice qué está mal. Las ventas de cada sociedad ya están en su tabla
    BLOQUES.forEach((b) => { out[b.id] = out[b.id].filter((x) => !/^Ventas de \d{4}| · ventas \d{4}$|^Sociedades sin cuentas/.test(x.k)).map((x) => (/^En rojo: /.test(x.k) ? Object.assign({}, x, { k: x.k.replace(/^En rojo: /, ''), v: 'Nivel crítico' }) : x)); });
    if (estado) [['Personas', estado.personas], ['Clientes, ventas y documentos', estado.estrategia]].forEach(([k, v]) => out.datos.unshift({ k, v: v.det, st: v.ok ? 'ok' : 'stop' }));
    out.datos.unshift({ k: 'Cuentas con su documento', v: K.es ? `${K.soc.length} de ${pl(K.todas.length, 'sociedad', 'sociedades')}` : K.soc.length ? `Hasta ${K.c.anio}` : 'Ninguna', st: !K.soc.length ? 'stop' : K.sin.length ? 'warn' : 'ok' });
    // Las cifras son las de las cuentas con documento; en un grupo, la suma de sus sociedades (V.cuentas). Sin dato no hay semáforo
    const c = K.c, an = K.an; out._k = K;
    if (!c.sinDatos) {
      const sem = A.cifras ? A.cifras.semaforos(c) : [], luzDe = (k) => (sem.find((x) => x.k === k) || {}).st, eco = out.economica, fin = out.financiero, qui = K.es ? ` · ${pl(c.n, 'sociedad', 'sociedades')}` : '';
      eco.push({ k: `Ventas de ${c.anio}${qui}`, v: sd(c.ventas) }, { k: 'Resultado', v: sd(c.resultado), st: c.resultado == null ? '' : c.resultado < 0 ? 'stop' : 'ok' }, { k: 'Beneficio del negocio (EBITDA)', v: c.ebitda == null ? 'Sin dato' : `${eur(c.ebitda)}${c.ebitdaPct == null ? '' : ` · ${pct(c.ebitdaPct)} de las ventas`}`, st: luzDe('ebitda') || '' });
      if (c.personal != null && c.ventas > 0) eco.push({ k: 'Personal', v: `${eur(c.personal)} · ${pct(c.personal / c.ventas * 100)} de las ventas` }); if (c.fijos != null && c.ventas > 0) eco.push({ k: 'Otros gastos', v: `${eur(c.fijos)} · ${pct(c.fijos / c.ventas * 100)} de las ventas` });
      fin.push({ k: 'Dinero en bancos', v: sd(c.caja), st: luzDe('caja') || '' }, { k: 'Deuda (bancos, inversores y otros)', v: V.deudaTxt(c), st: luzDe('deudaEbitda') || '' });
      if (c.deuda > 0) fin.push({ k: 'Deuda a corto sobre el total', v: pct(c.deudaCP / c.deuda * 100), st: c.deudaCP / c.deuda > 0.6 ? 'warn' : 'ok' }); if (c.activo > 0 && c.patrimonio != null) fin.push({ k: 'Dinero propio sobre lo que tiene', v: pct(c.patrimonio / c.activo * 100), st: c.patrimonio / c.activo < 0.15 ? 'stop' : c.patrimonio / c.activo < 0.3 ? 'warn' : 'ok' });
      if (an) out.caja.unshift({ k: `Resultado y dinero en bancos, ${an.desde} a ${an.hasta}`, v: `${eur(an.benAc)} · bancos ${eur(an.cajaAc)}`, st: an.st }, { k: 'En cobros y existencias', v: sd(an.atrAc) });
    }
    BLOQUES.forEach((b) => b.areas.forEach((a) => { const n = I.desvDe(a); if (n) out[b.id].push({ k: 'Desviaciones en la verificación (' + D.area(a).n + ')', v: String(n), st: n > 2 ? 'stop' : 'warn' }); }));
    return out;
  };
  const prioridades360 = () => {
    const orden = { liquidez: 0, rentabilidad: 1, crecimiento: 2, organizacion: 3 };
    return I.ruta().filter((x) => x.n === 'stop' || x.n === 'warn').map((x) => ({ x, p: (I.prioArea(x.a.id) || {}).p || 'organizacion' })).sort((a, b) => (orden[a.p] ?? 4) - (orden[b.p] ?? 4) || ({ stop: 0, warn: 1 }[a.x.n] - { stop: 0, warn: 1 }[b.x.n]));
  };
  VISTAS.foto360 = (host0) => {
    const host = caja(host0, 'Reuniendo los datos de todos los mundos…');
    datos360().then((dat) => {
      if (!host.isConnected) return; // la vista ya cambió mientras se reunían los datos
      const F = R().foto360, pr = prioridades360();
      host.innerHTML = `<div class="glass pad stack"><div class="eyebrow">Servicio 2 · Foto 360</div><small class="muted">De los datos a la operativa. Las cifras salen de las cuentas con documento; ponga su semáforo y su nota. Lo que falte, pídalo: el bloque lo dice.</small>${V.sectorHTML(dat._k)}</div>${dat._k.es ? `<div class="glass pad stack" id="svConj"><div class="eyebrow">Las sociedades del grupo, una a una y juntas</div>${V.tablaSociedades(dat._k)}<small class="muted">${esc(V.deQuien(dat._k))}</small></div>` : ''}
        <div class="sv-360">${BLOQUES.map((b, i) => { const l = dat[b.id] || [], auto = peor(l.map((x) => x.st).filter(Boolean)), f = F[b.id] || {}; return `<section class="glass pad stack sv-bl"><div class="row"><span class="sv-n">${i + 1}</span><div><b>${esc(b.n)}</b><small class="muted">${esc(b.q)}</small></div><span class="spacer"></span>${luz(f.st || auto)}</div>
          ${l.length ? `<ul class="sv-dat">${l.map((x) => `<li>${luz(x.st)}<span>${esc(x.k)}</span><b>${esc(x.v)}</b></li>`).join('')}</ul>` : '<small class="muted">Sin datos de los mundos: pida la documentación de este bloque.</small>'}
          <div class="row"><select class="input small" data-fs="${b.id}"><option value="">Semáforo: automático${auto ? ' (' + ({ ok: 'verde', warn: 'ámbar', stop: 'rojo' })[auto] + ')' : ''}</option>${[['ok', 'Verde'], ['warn', 'Ámbar'], ['stop', 'Rojo']].map(([v, n]) => `<option value="${v}" ${f.st === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <textarea class="input" rows="2" data-fn="${b.id}" placeholder="Su nota: qué ha visto y qué propone">${esc(f.nota || '')}</textarea></section>`; }).join('')}</div>
        <div class="glass pad stack"><div class="eyebrow">Prioridades que revela la foto</div><small class="muted">Ordenadas por la regla base: primero la liquidez, después la rentabilidad, después el crecimiento.</small>
          ${pr.length ? `<ol class="sv-prio">${pr.map(({ x, p }) => `<li>${luz(x.n)}<b>${esc(x.a.n)}</b><small>${esc(I.PRIN_N && I.PRIN_N[p] ? I.PRIN_N[p] : p)}${x.cs[0] ? ' · ' + esc(x.cs[0].t) : ''}</small></li>`).join('')}</ol>` : '<p class="small muted">Sin áreas en urgencias o preferentes.</p>'}
          <div class="row"><button class="btn solid" data-ir="s2cierre">Informe y propuesta de acompañamiento →</button></div></div>`;
      V.sectorOir(host);
      $$('[data-fs]', host).forEach((x) => (x.onchange = () => { F[x.dataset.fs] = Object.assign(F[x.dataset.fs] || {}, { st: x.value }); guardar(); render(); }));
      $$('[data-fn]', host).forEach((x) => (x.oninput = () => { F[x.dataset.fn] = Object.assign(F[x.dataset.fn] || {}, { nota: x.value }); guardar(); }));
      $$('[data-ir]', host).forEach((b) => (b.onclick = () => ir(b.dataset.ir, { ver: true })));
      if (I.botonesAmpliar) I.botonesAmpliar();
    });
  };
  VISTAS.s2cierre = (host) => {
    const s2 = svc('s2');
    host.innerHTML = `<div class="glass pad stack"><div class="eyebrow">Servicio 2 · entrega</div>
        <div class="row"><button class="btn solid" id="svInf360">Informe de la auditoría 360</button><label class="small"><input type="checkbox" id="svS2Ent" ${s2.estado === 'entregado' ? 'checked' : ''}> Servicio entregado</label></div>
        <small class="muted">Con la foto completa y sus prioridades, presenta el acompañamiento: de 6 a 12 meses, sesiones quincenales, objetivos SMART del empresario.</small></div>${propForm('propS3')}`;
    $('#svInf360', host).onclick = () => V.informes.auditoria && V.informes.auditoria();
    $('#svS2Ent', host).onchange = (e) => { s2.estado = e.target.checked ? 'entregado' : 'curso'; guardar(); render(); };
    wireProp(host, 'propS3');
  };

  /* La foto 360 (estructura económica, sistema financiero y las notas del consultor en cada bloque) forma parte del
     informe de diagnóstico de la auditoría integral: integral.js la lee con datos360() y la reparte por sus secciones. */

  /* Los informes nuevos se añaden a la pestaña «Informes y documentos» */
  V.serviciosInformes = [
    { k: 'solicitud', n: 'Solicitud de documentación', d: 'Servicio 1 · lo que se pide a la empresa', fn: () => informeSolicitud(), para: 'empresa' },
    { k: 'dinero', n: 'Dónde está su dinero', d: 'Servicio 1 · beneficio frente a caja, año a año', fn: () => informeDinero(), para: 'empresa' },
    { k: 'propS2', n: 'Propuesta de la Auditoría 360', d: 'Tras el Servicio 1', fn: () => informePropuesta('propS2'), para: 'empresa' },
    { k: 'propS3', n: 'Propuesta de acompañamiento', d: 'Tras la Auditoría 360 · 6 a 12 meses', fn: () => informePropuesta('propS3'), para: 'empresa' }
  ];
  V.servicios = { DOCS_S1, BLOQUES, datos360, informeDinero, informePropuesta, informeSolicitud };
})();
