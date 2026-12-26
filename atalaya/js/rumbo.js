/* Atalaya 360° · Rumbo de la empresa (pantalla)
   Para el empresario: en qué etapa está, adónde va y qué hacer ahora. Para el consultor: de dónde sale cada dato, cuánto se
   puede fiar de la previsión y qué empresa de su cartera necesita atención antes.
   Todo el cálculo está en js/rumbo-core.js (y se dispara en js/nota.js, con la nota de la empresa). Aquí solo se pinta.
   Secciones (archivador común, js/archivador.js): #etapa, #matriz (js/matriz-core.js, sobre el mapa del ecosistema), #pasos, #cuentas, #detalle y, con varias empresas, #cartera. */
(function () {
  const A = window.Atalaya, P = A.platform, R = A.rumbo, M = A.mesa;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n0 = (x) => Math.round(x), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const dec = (x) => (x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toLocaleString('es-ES'));
  const eur = (x) => (A.cifras ? A.cifras.eur(x) : Math.round(x) + ' €');
  const val = (x, u) => (u === '€' ? eur(Math.round(x / 1000) * 1000) : dec(x) + ' ' + u);
  const fMes = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const fCorto = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'short', year: 'numeric' });
  const fDia = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  const URL = { simulador: 'app.html', estrategia: 'estrategia.html', personas: 'personas.html', mesa: 'mesa.html', cifras: 'app.html', auditoria: 'intervencion.html' };
  const enlace = (c) => (c.mundo === 'rumbo' ? '#pasos' : URL[c.mundo] + (c.zona ? '#' + c.zona : ''));
  const ST = { ok: 'Verde', warn: 'Ámbar', stop: 'Rojo', nd: 'Sin datos' };
  const puntuar = (l) => A.nota.puntuar(l);

  const MODS = [['etapa', 'Dónde está y adónde va'], ['matriz', 'Matriz de la empresa'], ['pasos', 'Qué hacer ahora'], ['cuentas', 'Lo que dicen las cuentas'], ['detalle', 'Detalle y método'], ['cartera', 'Todas las empresas']];
  const varias = () => { const l = (P.empresas && P.empresas.deCartera && P.empresas.deCartera()) || []; return l.length > 1; };
  const mods = () => MODS.filter(([k]) => k !== 'cartera' || varias());
  const esMod = (k) => mods().some((m) => m[0] === k);
  let mod = 'etapa', arch = null, D = null, deQuien = '', marcadas = new Set(), abierta = '', cartera = null, X = null, filaAb = '', todas = false;

  /* ---------- Todo lo que se enseña, calculado una vez ---------- */
  // Cuentas por sociedad del Mapa societario de la empresa (si el plan lo incluye); la empresa modelo no tiene servidor
  const cuentasMapa = async (id) => {
    id = id || P.empresaId(); if (id === 'modelo' || P.mode !== 'server' || !P.puede || !P.puede('mapa')) return null;
    try { const [c, s] = await Promise.all([P.api(`/mapa/${encodeURIComponent(id)}/c/cuentas`), P.api(`/mapa/${encodeURIComponent(id)}/c/sociedades`)]), L = (r) => Object.entries((r && r.docs) || {}).map(([k, v]) => Object.assign({ id: k.split('/').pop() }, v)); const cu = L(c); return cu.length ? R.deMapa(cu, L(s)) : null; } catch (e) { console.warn(e); return null; }
  };
  // De quién son las cuentas que se pueden enseñar: la empresa (simulador), la suma del grupo y cada sociedad
  const fuentesDe = (historico, m) => {
    const l = []; const e = R.cuentas(historico); if (e.ok || !m) l.push({ id: '_emp', n: 'La empresa (simulador)', ce: e });
    if (m) { if (m.suma) l.push({ id: '_suma', n: m.suma.n, socs: m.suma.socs, ce: R.cuentas(m.suma.historico) }); m.sociedades.forEach((g) => l.push({ id: g.id, n: g.n, ce: R.cuentas(g.historico), anios: g.anios, fuera: g.fuera })); }
    return l;
  };
  const preparar = (nt, prio, mapa) => {
    const r = nt.rumbo; if (!r) return null;
    const h = r.hoy, checks = r.checks, a = r.autonomia.n100, metas = R.metasDe(r.agenda, checks, h);
    const palancas = a == null ? [] : R.palancas(checks, puntuar), fuentes = fuentesDe(r.historico, mapa), ce = (fuentes.find((f) => f.ce.ok) || fuentes[0] || { ce: R.cuentas(null) }).ce;
    const pen = prio ? prio.pend.filter((x) => x.mundo !== 'mesa' || x.st === 'stop').slice(0, 5) : [];
    return { nt, r, h, checks, a, e: r.excelencia, etapa: r.etapa, metas, palancas, ce, fuentes, pen, inA: R.inercia(r.serie, 'a', h), inE: R.inercia(r.serie, 'e', h), com: a == null ? null : R.comprometido(checks, metas, r.cumplimiento, puntuar, h) };
  };

  /* ---------- Frases: primero la conclusión, después la base ---------- */
  const UMBRAL = [50, 70, 85];
  const fraseHoy = () => (D.etapa.i < 0 ? 'Todavía no se puede decir en qué etapa está la empresa: ' + D.r.autonomia.motivo + '.' : `La empresa está en la etapa «${D.etapa.n}». ${D.etapa.d}`);
  const fraseInercia = () => {
    if (D.a == null) return '';
    if (!D.inA.ok) return `Aún no hay previsión de tendencia: ${D.inA.motivo}. Atalaya guarda una medición cada semana que se usa; no hay que hacer nada más.`;
    const f = D.inA.fin, dif = n0(f.y) - D.a, sig = UMBRAL.find((u) => u > D.a);
    let cuando = ''; if (sig && D.inA.porMes > 0) { const d = Math.ceil(((sig - D.a) / D.inA.porMes) * 30.4); if (d <= D.inA.max) cuando = ` A ese paso llegaría a ${sig} hacia ${fMes(R.mas(D.h, d))}.`; }
    return `Si todo sigue igual, en ${fMes(f.f)} la autonomía estaría entre ${n0(f.min)} y ${n0(f.max)}: ${Math.abs(dif) < 3 ? 'casi donde está hoy' : dif > 0 ? 'mejora' : 'empeora'}.${cuando}`;
  };
  const frasePlan = () => {
    if (!D.com) return ''; const c = D.com;
    if (!c.pasos.length) return 'No hay ninguna meta comprometida que cambie esa previsión. En «Qué hacer ahora» puede poner la primera.';
    const u = c.pasos[c.pasos.length - 1], et = R.etapa(c.max, D.e, D.checks.map((x) => (c.ids.includes(x.id) ? Object.assign({}, x, { st: 'ok' }) : x)));
    return `Con ${pl(c.pasos.length, 'la meta comprometida', 'las metas comprometidas')}, en ${fMes(u.f)} podría llegar a ${n0(c.max)}${et.i > D.etapa.i ? ` y pasar a la etapa «${et.n}»` : ''}.${c.cumplimiento ? ` Como la empresa cumple el ${n0(c.cumplimiento.r * 100)} % de lo que se compromete, lo prudente es contar con ${n0(c.y)}.` : ' Todavía no hay historial de cumplimiento para afinar más.'}`.replace(/Con 1 la meta comprometida/, 'Con la meta comprometida').replace(/Con (\d+) las metas/, 'Con las $1 metas');
  };

  /* ---------- Gráfico: lo medido, la inercia con su margen y lo comprometido ---------- */
  const grafico = (k) => {
    const serie = R.comparables(D.r.serie, k), I = k === 'a' ? D.inA : D.inE, C = k === 'a' ? D.com : null, hoyV = k === 'a' ? D.a : D.e; if (hoyV == null) return '';
    const est = innerWidth < 760, W = est ? 340 : 760, H = est ? 240 : 260, L = 40, Rm = 12, T = 14, B = 34;
    const ant = serie.length ? Math.max(30, R.dias(serie[0].f, D.h)) : 30, fut = Math.max(90, I.ok ? I.max : 0, ...(C ? C.pasos.map((p) => Math.min(730, p.d)) : [0]));
    const x = (d) => L + ((d + ant) / (ant + fut)) * (W - L - Rm), y = (v) => T + (1 - v / 100) * (H - T - B);
    const pt = (d, v) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`;
    let g = UMBRAL.map((u) => `<line x1="${L}" x2="${W - Rm}" y1="${y(u)}" y2="${y(u)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(u) + 4}" text-anchor="end">${u}</text>`).join('') + `<text x="${L - 6}" y="${y(0) + 4}" text-anchor="end">0</text><line x1="${L}" x2="${W - Rm}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-strong)"/>`;
    g += `<line x1="${x(0)}" x2="${x(0)}" y1="${T}" y2="${y(0)}" stroke="var(--line-strong)"/><text x="${x(0)}" y="${H - 10}" text-anchor="middle">Hoy</text><text x="${L}" y="${H - 10}">${esc(serie.length && x(0) - L > 90 ? fCorto(serie[0].f) : '')}</text><text x="${W - Rm}" y="${H - 10}" text-anchor="end">${esc(fCorto(R.mas(D.h, fut)))}</text>`;
    if (I.ok) { const ds = [0, 0.1, 0.25, 0.5, 0.75, 1].map((q) => I.en(I.max * q)); g += `<polygon fill="var(--s1)" opacity=".2" points="${ds.map((q) => pt(q.d, q.max)).concat(ds.slice().reverse().map((q) => pt(q.d, q.min))).join(' ')}"/><polyline fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-dasharray="6 5" points="${ds.map((q) => pt(q.d, q.y)).join(' ')}"/>`; }
    if (C && C.pasos.length) { let c = `${pt(0, C.hoy)}`, v = C.hoy; C.pasos.forEach((p) => { const d = Math.min(730, p.d); c += ` ${pt(d, v)} ${pt(d, p.max)}`; v = p.max; }); c += ' ' + pt(fut, v); g += `<polyline fill="none" stroke="var(--gold)" stroke-width="2.5" points="${c}"/>`; }
    if (serie.length > 1) g += `<polyline fill="none" stroke="var(--fg)" stroke-width="2.5" points="${serie.map((q) => pt(-R.dias(q.f, D.h), q.y)).join(' ')}"/>`;
    g += (serie.length ? serie.map((q) => [-R.dias(q.f, D.h), q.y, q.f]) : [[0, hoyV, D.h]]).map(([d, v, f]) => `<circle cx="${x(d)}" cy="${y(v)}" r="4" fill="var(--fg)"><title>${esc(fDia(f))}: ${n0(v)}</title></circle>`).join('');
    const n = k === 'a' ? 'Autonomía' : 'Excelencia';
    return `<div class="rb-graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${n}: hoy ${n0(hoyV)} de 100${I.ok ? `; si todo sigue igual, entre ${n0(I.fin.min)} y ${n0(I.fin.max)} en ${fMes(I.fin.f)}` : ''}${C && C.pasos.length ? `; con lo comprometido, hasta ${n0(C.max)}` : ''}">${g}</svg></div>`;
  };

  // Lo que falta, agrupado por lo que hay que hacer: una acción puede dar varios datos
  const porAccion = (l) => { const m = new Map(); l.filter((x) => x.id !== 'ausencia').forEach((x) => m.set(x.falta, (m.get(x.falta) || []).concat([x]))); return [...m.values()].sort((a, b) => b.length - a.length); };

  /* ---------- Secciones ---------- */
  const eje = (n, v, t) => `<div class="rb-eje"><small>${n}</small><b>${v == null ? '—' : n0(v)}${v == null ? '' : '<span> de 100</span>'}</b><small>${esc(t)}</small></div>`;
  const vEtapa = () => {
    const e = D.etapa, emp = (P.empresas.activa && P.empresas.activa()) || {}, falta = D.r.autonomia.faltan;
    return `<section class="glass pad rb-hero"><div><h1 class="tb-h1">${e.i < 0 ? 'Aún <em>sin etapa</em>' : `Etapa: <em>${esc(e.n)}</em>`}</h1><p class="rb-frase">${esc(e.i < 0 ? fraseHoy() : e.d)}</p>${D.a == null ? '' : `<p class="rb-frase" id="rbInercia">${esc(fraseInercia())}</p><p class="rb-frase" id="rbPlan">${esc(frasePlan())}</p>`}</div>
      <div class="rb-ejes">${eje('Autonomía', D.a, 'Funciona sin depender de una persona, un cliente o un banco')}${eje('Excelencia', D.e, D.e == null ? 'Sin nota de la empresa todavía' : 'Es la nota de la empresa, sobre 100')}</div>
      <ol class="rb-escalera">${R.ETAPAS.map((x, i) => `<li class="${i < e.i ? 'hecha' : i === e.i ? 'aqui' : ''}"${i === e.i ? ' aria-current="step"' : ''}><b>${esc(x.n)}</b><small>${esc(x.d)}</small></li>`).join('')}</ol>
      ${e.falta.length ? `<div><b>Para pasar a «${esc(R.ETAPAS[e.i + 1].n)}» falta:</b><ul class="rb-falta">${e.falta.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${D.a == null ? `<div class="stack"><b>Con estos datos se podrá situar a ${esc(emp.nombre || 'la empresa')}:</b><ul class="rb-falta">${porAccion(falta).map((g) => `<li><a href="${enlace(g[0])}">${esc(g[0].falta)}</a> <span class="muted">${esc(g.map((x) => x.t).join(' · '))}</span></li>`).join('')}</ul></div>` : `<div class="row"><button class="btn solid" type="button" data-ir="pasos">Ver qué hacer ahora</button></div>`}</section>
      ${D.a == null ? '' : `<section class="glass pad stack"><h2 style="margin:0">Autonomía: de dónde viene y adónde va</h2>${D.r.serieEjemplo ? '<p class="small" style="margin:0;color:var(--warn)">Mediciones ficticias de la empresa modelo, para enseñar cómo se ve la previsión.</p>' : ''}${grafico('a')}
        <div class="rb-ley"><span>Lo medido</span>${D.inA.ok ? '<span class="in">Si todo sigue igual, con su margen</span>' : ''}${D.com && D.com.pasos.length ? '<span class="pl">Si se cumplen las metas</span>' : ''}</div></section>
      <section class="glass pad stack"><h2 style="margin:0">Excelencia: de dónde viene y adónde va</h2>${D.e == null ? '<p class="muted" style="margin:0">Aparecerá cuando la empresa tenga nota.</p>' : grafico('e') + `<p class="small muted" style="margin:0">${D.inE.ok ? `Si todo sigue igual, entre ${n0(D.inE.fin.min)} y ${n0(D.inE.fin.max)} en ${fMes(D.inE.fin.f)}.` : `Sin previsión todavía: ${esc(D.inE.motivo)}.`}</p>`}</section>`}`;
  };
  const metaDe = (id) => D.metas.find((m) => m.palanca === id);
  const tarjeta = (c, i) => { const m = metaDe(c.id);
    return `<li class="rb-paso${i === 0 ? ' uno' : ''}" data-paso="${c.id}"><div class="rb-cab"><h3>${esc(c.hacer)}</h3><span class="rb-gana" title="Puntos de autonomía que se ganan al poner esta comprobación en verde">+${n0(c.gana)} puntos</span></div>
      <p>${esc(c.como)}</p><p class="small muted">Hoy: ${esc(c.v)}. Objetivo: ${esc(c.meta.charAt(0).toLowerCase() + c.meta.slice(1))}. <a href="${enlace(c)}">Ver el dato</a></p>
      ${m ? `<p class="small"><i class="pr-luz ${m.vencida ? 'stop' : 'ok'}"></i> ${m.vencida ? 'Meta vencida' : 'Comprometida'}: ${esc(m.t)}${m.resp ? ' · ' + esc(m.resp) : ''}${m.fecha ? ' · ' + esc(fDia(m.fecha)) : ' · sin fecha'}. <a href="mesa.html#metas">Abrir en la mesa</a></p>`
        : abierta === c.id ? `<form class="rb-form" data-form="${c.id}"><label>Quién responde<input class="input" name="resp" required maxlength="80" autocomplete="off"></label><label>Para cuándo<input class="input" type="date" name="fecha" required min="${R.mas(D.h, 1)}"></label><button class="btn solid" type="submit">Crear la meta</button><button class="btn ghost" type="button" data-cerrar>Cancelar</button></form>`
          : `<div class="row"><button class="btn ${i === 0 ? 'solid' : ''}" type="button" data-comp="${c.id}">Comprometer esta meta</button></div>`}</li>`; };
  const resultado = () => { const ids = [...marcadas], v = R.siVerde(D.checks, ids, puntuar), et = R.etapa(v, D.e, D.checks.map((x) => (marcadas.has(x.id) ? Object.assign({}, x, { st: 'ok' }) : x)));
    return ids.length ? `Autonomía de ${n0(D.a)} a <b>${n0(v)}</b>. ${et.i > D.etapa.i ? `La empresa pasaría a la etapa «<b>${esc(et.n)}</b>».` : `Seguiría en «${esc(et.n)}».${et.falta[0] ? ' Faltaría: ' + esc(et.falta[0].charAt(0).toLowerCase() + et.falta[0].slice(1)) + '.' : ''}`}` : 'Marque uno o varios cambios y verá hasta dónde llegaría la empresa.'; };
  const vPasos = () => {
    const l = D.palancas.slice(0, 3), aus = ((D.r.agenda && D.r.agenda.ausencias) || []).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    return `${D.a == null ? `<section class="glass pad"><p style="margin:0">${esc(fraseHoy())} <button class="btn small" type="button" data-ir="etapa">Ver qué falta</button></p></section>` : `
      <section class="glass pad stack"><h1 class="tb-h1">${l.length ? (l.length === 1 ? 'Un cambio que acerca' : l.length === 2 ? 'Dos cambios que acercan' : 'Tres cambios que acercan') + ' <em>la autonomía</em>' : 'Nada pendiente <em>en autonomía</em>'}</h1><p class="muted" style="margin:0">Ordenados por lo que más sube la autonomía de esta empresa, no por una lista general.</p>
        <ol class="rb-pasos">${l.map(tarjeta).join('')}</ol></section>
      ${D.palancas.length ? `<section class="glass pad stack"><h2 style="margin:0">¿Y si lo hiciera?</h2><ul class="rb-si">${D.palancas.map((c) => `<li><label><input type="checkbox" data-si="${c.id}"${marcadas.has(c.id) ? ' checked' : ''}><span>${esc(c.hacer)}</span><em>+${n0(c.gana)}</em></label></li>`).join('')}</ul><div class="rb-res" id="rbRes" aria-live="polite">${resultado()}</div></section>` : ''}`}
      <section class="glass pad stack" id="rbAus"><h2 style="margin:0">Prueba de ausencia</h2><p style="margin:0">La autonomía se mide probándola: unos días sin que la dirección intervenga y contar las decisiones que la esperaron. Esa lista es lo siguiente que hay que delegar.</p>
        <form class="rb-form" id="rbAusF"><label>Terminó el<input class="input" type="date" name="fecha" required max="${D.h}" value="${D.h}"></label><label>Días laborables<input class="input" type="number" name="dias" min="1" max="60" step="1" required></label><label>Decisiones que esperaron<input class="input" type="number" name="esperaron" min="0" max="500" step="1" required></label><button class="btn" type="submit">Anotar la prueba</button></form>
        ${aus.length ? `<ul class="rb-falta">${aus.slice(0, 6).map((x) => `<li>${esc(fDia(x.fecha))}: ${pl(+x.dias, 'día', 'días')}, ${pl(+x.esperaron || 0, 'decisión esperó', 'decisiones esperaron')} <button class="btn ghost small" type="button" data-quita="${esc(x.id)}">Quitar</button></li>`).join('')}</ul>` : ''}</section>
      ${D.pen.length ? `<section class="glass pad stack"><h2 style="margin:0">Y para la excelencia</h2><p class="muted" style="margin:0">Lo primero que resta nota a la empresa hoy, en el orden del tablero general.</p><ol class="rb-falta">${D.pen.map((x) => `<li><a href="${URL[x.mundo] || 'tablero.html'}${x.zona ? '#' + esc(x.zona) : ''}">${esc(x.t)}</a></li>`).join('')}</ol></section>` : ''}`;
  };
  const vCuentas = () => {
    const F = D.fuentes, f = F.find((x) => x.id === deQuien) || F.find((x) => x.ce.ok) || F[0], c = f ? f.ce : D.ce, conMapa = F.some((x) => x.id !== '_emp');
    const sel = F.length > 1 || conMapa ? `<section class="glass pad stack"><label class="rb-quien">Cuentas de<select class="input" id="rbQuien">${F.map((x) => `<option value="${esc(x.id)}"${x === f ? ' selected' : ''}>${esc(x.n)}${x.ce.ok ? ` · ${x.ce.n} ejercicios` : ` · ${x.ce.n || 0} de 3 ejercicios`}</option>`).join('')}</select></label>${f && f.id === '_suma' ? `<p class="small muted" style="margin:0">Suma simple de ${esc(f.socs.join(', '))}, sin quitar lo que se facturan o se prestan entre ellas. Sirve para ver el rumbo, no es un consolidado.</p>` : ''}${f && f.fuera && f.fuera.length ? `<p class="small muted" style="margin:0">No cuentan en la tendencia, porque no son un año entero y cerrado: ${esc(f.fuera.join(', '))}.</p>` : ''}</section>` : '';
    if (!c.ok) return `${sel}<section class="glass pad stack"><h1 class="tb-h1">Faltan años <em>de cuentas</em></h1><p style="margin:0">Para ver hacia dónde van las cuentas hacen falta tres ejercicios cerrados; hay ${esc(c.motivo)}.</p><div class="row"><a class="btn solid" href="${conMapa ? 'mapa.html#cta' : 'app.html#historia'}">Cargar las cuentas</a></div></section>`;
    const av = c.avisos, prox = av.find((x) => !x.ya);
    return `${sel}<section class="glass pad stack"><h1 class="tb-h1">${av.length ? 'Si nada cambia, <em>hay límites cerca</em>' : 'Ningún límite <em>a la vista</em>'}</h1>
      ${av.length ? `<ul class="rb-avisos">${av.map((x) => `<li><i class="pr-luz ${x.ya || (prox && x.anio === prox.anio) ? 'stop' : 'warn'}"></i><span><b>${esc(x.n)}: ${esc(x.t)}</b> ${x.ya ? 'ya hoy' : `hacia ${x.anio}`}.${x.antes ? `<small>Con el margen de error, podría ser ya en ${x.antes}.</small>` : ''}</span></li>`).join('')}</ul>` : `<p style="margin:0">Con la tendencia de ${c.desde} a ${c.hasta}, ninguna cifra que se pueda prever cruza un límite en ${pl(c.series[0].prev.length, 'el próximo año', 'años')}.</p>`.replace(/1 el próximo/, 'el próximo')}
      <p class="small muted" style="margin:0">Es la tendencia de ${pl(c.n, 'ejercicio', 'ejercicios')} (${c.desde}–${c.hasta}), sin contar decisiones que aún no se han tomado. Para probar una decisión, use el <a href="app.html#escenarios">simulador</a>.</p></section>
      <section class="glass pad stack"><h2 style="margin:0">Cifra a cifra</h2><div class="rb-scroll"><table><thead><tr><th>Cifra</th><th class="n">${c.hasta}</th>${c.series[0].prev.map((q) => `<th class="n">${q.x}</th>`).join('')}</tr></thead><tbody>${c.series.map((s) => `<tr><td><b>${esc(s.n)}</b></td><td class="n">${val(s.p[s.p.length - 1].y, s.u)}</td>${!s.fiable ? `<td class="small muted" colspan="${s.prev.length}">Cambia demasiado de un año a otro para preverla</td>` : s.prev.map((q) => `<td class="n">${val(q.y, s.u)}<br><span class="small muted">de ${val(q.min, s.u).replace(' ' + s.u, '').replace(/\s€$/, '')} a ${val(q.max, s.u)}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
      <section class="glass pad stack"><h2 style="margin:0">Acierto comprobado</h2>${c.series.some((x) => x.atras) ? `<p class="muted" style="margin:0">Lo que se habría previsto para ${c.hasta} sin conocer ese año, y lo que fue.</p><ul class="rb-falta">${c.series.filter((x) => x.atras && x.fiable).map((x) => `<li>${esc(x.n)}: habría dicho ${val(x.atras.previsto, x.u)}; ${x.u === '€' ? 'fueron' : 'fue de'} ${val(x.atras.real, x.u)}${x.atras.real ? ` <span class="muted">(${n0((x.atras.error / Math.abs(x.atras.real)) * 100)} % de diferencia)</span>` : ''}.</li>`).join('')}</ul>` : '<p style="margin:0">Con cuatro ejercicios cargados se podrá comprobar.</p>'}</section>`;
  };
  const vDetalle = () => {
    const libres = ((D.r.agenda && D.r.agenda.metas) || []).filter((m) => m && m.id && m.estado !== 'cumplida' && (m.especifica || m.objetivo) && !m.ejemplo);
    const bt = (I, n) => (I.ok && I.atras ? `<li>${n}: para la última medición habría dicho ${n0(I.atras.previsto)}; fue ${n0(I.atras.real)}.</li>` : `<li>${n}: ${I.ok ? 'con cuatro mediciones se podrá comprobar el acierto' : 'sin previsión, ' + esc(I.motivo)}.</li>`);
    return `<section class="glass pad stack"><h1 class="tb-h1">De dónde sale <em>la autonomía</em></h1><p class="muted" style="margin:0">${pl(D.r.autonomia.con, 'comprobación', 'comprobaciones')} con datos de ${D.r.autonomia.total}. ${esc('Verde vale 1, ámbar 0,5 y rojo 0, por su peso: el mismo criterio de toda Atalaya. Lo que no tiene datos no suma ni resta.')}</p>
      <div class="rb-scroll"><table><thead><tr><th>Comprobación</th><th>Hoy</th><th>En verde con</th><th class="n">Peso</th><th>De dónde sale</th></tr></thead><tbody>${Object.entries(R.PILARES).map(([k, p]) => `<tr><td colspan="5"><b>${esc(p.n)}</b> <span class="rb-pil">${esc(p.d)}</span></td></tr>` + D.checks.filter((c) => c.pilar === k).map((c) => `<tr><td><i class="pr-luz ${c.st === 'nd' ? '' : c.st}"></i> ${esc(c.t)} <span class="rb-pil">${ST[c.st]}</span></td><td>${esc(c.v || c.falta)}</td><td>${esc(c.meta)}</td><td class="n">${c.peso}</td><td><a href="${enlace(c)}">${esc(c.fuente)}</a></td></tr>`).join('')).join('')}</tbody></table></div></section>
      <section class="glass pad stack"><h2 style="margin:0">Metas que cuentan en la previsión</h2><p class="muted" style="margin:0">Diga qué comprobación pondrá en verde cada meta de la mesa. Las que no se vinculan no cambian la previsión.</p>
        ${libres.length ? `<ul class="rb-si">${libres.map((m) => `<li><label class="rb-vin"><span>${esc(m.especifica || m.objetivo)}<br><small class="muted">${esc(m.responsable || 'Sin responsable')} · ${m.fecha ? esc(fDia(m.fecha)) : 'sin fecha'}</small></span><select class="input" data-vin="${esc(m.id)}" aria-label="Comprobación que mejora esta meta"><option value="">No cuenta</option>${D.checks.map((c) => `<option value="${c.id}"${m.palanca === c.id ? ' selected' : ''}>${esc(c.t)}</option>`).join('')}</select></label></li>`).join('')}</ul>` : '<p style="margin:0">La mesa de trabajo no tiene metas abiertas.</p>'}</section>
      <section class="glass pad stack"><h2 style="margin:0">Cuánto se puede fiar uno</h2><ul class="rb-falta"><li>La previsión es una tendencia con su margen, no una promesa. No la hace una IA: con los mismos datos sale siempre lo mismo.</li><li>Hacen falta tres mediciones que midan lo mismo y cubran ocho semanas. Si se empieza a medir algo nuevo, la serie empieza de nuevo.</li><li>Nunca se mira más allá del doble del tiempo observado, ni de un año.</li>${bt(D.inA, 'Autonomía')}${bt(D.inE, 'Excelencia')}<li>Cumplimiento: ${D.r.cumplimiento ? `${D.r.cumplimiento.hechas} de ${D.r.cumplimiento.total} compromisos hechos` : 'aún sin historial suficiente'}.</li></ul></section>`;
  };
  const vCartera = () => {
    const l = cartera;
    return `<section class="glass pad stack"><h1 class="tb-h1">Qué empresa <em>necesita atención antes</em></h1>${!l ? `<p style="margin:0">Se calcula con los datos guardados de cada empresa. Puede tardar unos segundos por empresa.</p><div class="row"><button class="btn solid" type="button" id="rbCart">Calcular todas</button></div>` : `<div class="rb-scroll"><table><thead><tr><th>Empresa</th><th>Etapa</th><th class="n">Autonomía</th><th class="n">Excelencia</th><th>Tendencia</th><th>Primer aviso de las cuentas</th><th>Siguiente paso</th></tr></thead><tbody>${l.map((x) => `<tr><td><button class="btn ghost small" type="button" data-emp="${esc(x.id)}">${esc(x.n)}</button></td><td>${esc(x.et)}</td><td class="n">${x.a == null ? '—' : n0(x.a)}</td><td class="n">${x.e == null ? '—' : n0(x.e)}</td><td>${esc(x.tend)}</td><td>${esc(x.av)}</td><td>${esc(x.paso)}</td></tr>`).join('')}</tbody></table></div>`}</section>`;
  };
  const calcularCartera = async (b) => {
    const out = [], emps = P.empresas.deCartera();
    for (let i = 0; i < emps.length; i++) {
      const e = emps[i]; if (b) b.textContent = `Calculando ${i + 1} de ${emps.length}…`;
      try {
        const nt = await A.nota.calcularDe(e.id), d = preparar(nt, null, await cuentasMapa(e.id)); if (!d) throw new Error('sin rumbo');
        // El primer aviso, el de la sociedad que antes cruza un límite
        const avs = d.fuentes.filter((f) => f.id !== '_suma').flatMap((f) => f.ce.avisos.map((x) => Object.assign({ de: f.id === '_emp' ? '' : f.n }, x))).sort((x, y) => (y.ya - x.ya) || x.anio - y.anio), av = avs[0], ya = av && av.ya;
        out.push({ id: e.id, n: e.nombre, et: d.etapa.n, a: d.a, e: d.e, tend: d.inA.ok ? (d.inA.porMes > 0.3 ? 'Mejora' : d.inA.porMes < -0.3 ? 'Empeora' : 'Estable') : 'Sin serie todavía', av: av ? `${av.de ? av.de + ' · ' : ''}${av.n}: ${ya ? 'ya hoy' : av.anio}` : d.ce.ok ? 'Ninguno' : 'Faltan cuentas', paso: d.a == null ? 'Completar datos: ' + d.r.autonomia.motivo : d.palancas[0] ? d.palancas[0].hacer : 'Nada pendiente',
          orden: (av ? (ya ? 0 : av.anio - 2000) : 60) + (d.inA.ok && d.inA.porMes < -0.3 ? -5 : 0) + (d.a == null ? 5 : d.a / 20) });
      } catch (err) { console.error(err); out.push({ id: e.id, n: e.nombre, et: 'No se ha podido calcular', a: null, e: null, tend: '—', av: '—', paso: '—', orden: 99 }); }
    }
    cartera = out.sort((a, b2) => a.orden - b2.orden);
  };

  /* ---------- Pintar y conectar ---------- */
  /* ---------- Matriz: cada carpeta, cómo está, hacia dónde va y a qué arrastra ---------- */
  const N10 = (n) => (n == null ? '' : (n / 10).toFixed(1).replace('.', ',')), STX = { stop: 'rojo', warn: 'ámbar', ok: 'verde' };
  const vaTxt = (f) => (f.va.tipo === 'prevision' ? `${f.va.st === 'baja' ? '↘ Empeora' : f.va.st === 'sube' ? '↗ Mejora' : '→ Estable'}: entre ${N10(f.va.min)} y ${N10(f.va.max)} en ${fMes(f.va.f)}` : f.va.tipo === 'tendencia' ? `${f.va.st === 'baja' ? '↘ Empeora' : f.va.st === 'sube' ? '↗ Mejora' : '→ Estable'}: tenía ${N10(f.va.antes)} el ${fDia(f.va.f)}` : ['iv', 'mapa'].includes(f.mundo) ? 'Sin seguimiento semanal' : 'Faltan semanas');
  const vMatriz = () => {
    if (!X) return '<section class="glass pad"><h1 class="tb-h1">Matriz de la empresa</h1><p>No se ha podido calcular la matriz. Recargue la página; sus datos no se han tocado.</p></section>';
    // Lo que no se sabe va aparte de lo que va mal, con el documento que lo resuelve
    const CN = Object.fromEntries((A.matriz.CAMPOS || []).map(([k, n]) => [k, n]));
    const faltan = X.faltan && X.faltan.length ? `<section class="glass pad stack" id="mzFaltan"><h2 style="margin:0">Todavía no se sabe</h2><p class="muted" style="margin:0">Falta el documento: estas carpetas no tienen nota y no cuentan como un problema. Por orden de lo que más ayuda a decidir.</p><ul class="rb-avisos">${X.faltan.map((x) => `<li><i class="pr-luz"></i><span><b>${esc(x.n)}</b>${CN[x.campo] ? ' · ' + esc(CN[x.campo]) : ''}<small>${esc(x.falta.replace(/^Falta: /, '').replace(/^./, (c) => c.toUpperCase()))}</small></span></li>`).join('')}</ul><div class="row"><a class="btn" href="estrategia.html#origen">Subir documentos</a></div></section>` : '';
    if (!X.filas.length) return `<section class="glass pad stack"><h1 class="tb-h1">Todavía no hay <em>nada que cruzar</em></h1><p style="margin:0">Ninguna carpeta tiene datos propios con los que darle nota.${faltan ? '' : ' En el mapa del ecosistema se ve cuáles están en gris.'}</p>${faltan ? '' : '<div class="row"><a class="btn" href="tablero.html#ecosistema">Ver el mapa del ecosistema</a></div>'}</section>${faltan}`;
    const vis = todas ? X.filas : X.pend.slice(0, 12), z = X.raiz;
    const celda = (f, c) => { const t = f.campos[c.k]; return `<td class="mz-c">${t ? `<i class="mz-p ${t} ${f.st}" aria-hidden="true"></i><span class="ec-oc">${t === 'propio' ? 'es de aquí' : 'lo arrastra'}</span>` : ''}</td>`; };
    const detalle = (f) => `<tr class="mz-d"><td colspan="${3 + X.campos.length}"><p class="mz-va small muted">Hacia dónde va: ${esc(vaTxt(f))}</p><div class="mz-g"><div><h3>A qué arrastra</h3>${f.directos.length ? `<ul>${f.directos.map((d) => `<li><i class="pr-luz ${d.c.st}"></i><span><b>${esc(d.c.n)}</b>: ${esc(d.por)}</span></li>`).join('')}</ul>` : '<p class="small muted">A ninguna otra carpeta de la lista.</p>'}</div>
      <div><h3>De qué depende</h3>${f.causas.length ? `<ul>${f.causas.map((d) => `<li><i class="pr-luz ${d.c.st}"></i><span><b>${esc(d.c.n)}</b>: ${esc(d.por)}</span></li>`).join('')}</ul>` : '<p class="small muted">Nada de lo que la sostiene está en rojo ni en ámbar.</p>'}</div>
      <div><h3>Qué tiene pendiente</h3>${f.puntos.some((x) => x.st === 'stop' || x.st === 'warn') ? `<ul>${f.puntos.filter((x) => x.st === 'stop' || x.st === 'warn').slice(0, 4).map((x) => `<li><i class="pr-luz ${x.st}"></i><span>${esc(x.t)}</span></li>`).join('')}</ul>` : '<p class="small muted">Nada pendiente.</p>'}<a class="btn small" href="${esc(f.href)}">Abrir ${esc(f.n)}</a></div></div></td></tr>`;
    return `<section class="glass pad stack"><h1 class="tb-h1">${z ? `Empiece por <em>${esc(z.n)}</em>` : X.pend.length ? 'Nada en rojo que <em>arrastre a otras</em>' : faltan ? 'Faltan datos para <em>saber cómo va</em>' : 'Ninguna carpeta <em>en rojo ni en ámbar</em>'}</h1>
        <p style="margin:0">${z ? `Está en rojo y ${pl(z.alcance, 'carpeta la nota', 'carpetas la notan')}, directamente o a través de otras. ${X.regla === 'caja' ? 'Primero va la caja: sin ella no se sostiene lo demás.' : X.regla === 'margen' ? 'La caja no tiene nada en rojo que arrastre; lo siguiente es el margen.' : 'Ni la caja ni el margen tienen nada en rojo que arrastre a otras.'}${z.causas.length ? ` La empuja${z.causas.length === 1 ? '' : 'n'} ${esc(z.causas.map((c) => '«' + c.c.n + '»').join(', '))}.` : ''}` : X.pend.length ? 'Hay carpetas a vigilar, pero ninguna en rojo de la que dependan otras.' : faltan ? `Lo que tiene nota está en verde, pero es ${X.filas.length === 1 ? 'una sola carpeta' : `solo ${X.filas.length} carpetas`}: ${X.faltan.length === 1 ? 'falta un documento esencial' : `faltan los documentos de ${X.faltan.length} carpetas esenciales`}. Eso no quiere decir que la empresa vaya bien.` : 'Todo lo que tiene nota está en verde.'}</p>
        ${X.ejemplo ? '<p class="small"><span class="chip">Tendencia de ejemplo</span></p>' : ''}
        <div class="rb-scroll"${vis.length ? '' : ' hidden'}><table class="mz"><thead><tr><th>Carpeta</th><th>Hoy</th><th class="mz-v">Hacia dónde va</th>${X.campos.map((c) => `<th class="mz-c"><span>${esc(c.n)}</span></th>`).join('')}</tr></thead>
        <tbody>${vis.map((f) => `<tr data-mz="${esc(f.clave)}"><th scope="row"><button type="button" class="mz-b" data-fila="${esc(f.clave)}" aria-expanded="${filaAb === f.clave}"><span aria-hidden="true">${filaAb === f.clave ? '▾' : '▸'}</span><span>${esc(f.n)}<small>${esc(f.mundoN)}</small></span></button></th><td class="mz-n"><i class="pr-luz ${f.st}"></i> ${f.nota != null ? N10(f.nota) : ''}<span class="ec-oc">${STX[f.st]}</span></td><td class="mz-v ${f.va.st}">${esc(vaTxt(f))}</td>${X.campos.map((c) => celda(f, c)).join('')}</tr>${filaAb === f.clave ? detalle(f) : ''}`).join('')}</tbody>
        <tfoot><tr><th scope="row" colspan="2">Carpetas en rojo que lo tocan</th><td class="mz-v"></td>${X.campos.map((c) => `<td class="mz-c"><b>${c.mal}</b></td>`).join('')}</tr></tfoot></table></div>
        <p class="mz-ley small muted"><span><i class="mz-p propio stop"></i>La carpeta es de esa parte</span><span><i class="mz-p arrastra stop"></i>La arrastra a través de otra</span></p>
        ${todas || X.filas.length > vis.length ? `<div class="row"><button class="btn small" type="button" id="mzTodas">${todas ? 'Ver solo lo pendiente' : `Ver las ${X.filas.length} carpetas con nota`}</button></div>` : ''}</section>
      ${faltan}<section class="glass pad stack" id="mzForma"><h2 style="margin:0">Se está formando</h2>${X.formando.length ? `<p class="muted" style="margin:0">Hoy no están en rojo, pero van a peor o dependen de algo que sí lo está.</p><ul class="rb-avisos">${X.formando.slice(0, 6).map((x) => `<li><i class="pr-luz ${x.f.st}"></i><span><b>${esc(x.f.n)}</b>${x.baja ? ' · ' + esc(vaTxt(x.f)) : ''}<small>${x.por.map((c) => `Depende de «${esc(c.c.n)}», en rojo: ${esc(c.por)}`).join('. ')}${x.por.length ? '.' : ''}</small></span></li>`).join('')}</ul>` : '<p style="margin:0">Nada en verde o en ámbar depende de una carpeta en rojo ni va a peor.</p>'}</section>
      <section class="glass pad stack"><h2 style="margin:0">Cómo leerla</h2><p style="margin:0">Las notas son las del mapa del ecosistema. Qué carpeta arrastra a cuál es una regla de gestión, la misma para todas las empresas: no está calculada con los datos de esta, y sirve para decidir por dónde empezar, no para predecir una cifra.</p>
        <p class="muted" style="margin:0">${X.conTendencia ? '' : 'Todavía no se puede decir hacia dónde va cada carpeta: con tres semanas de fotos se dirá si mejora o empeora. '}Con ocho semanas y tres fotos comparables se da una previsión a tres meses, con su margen. ${X.sinNota ? `${pl(X.sinNota, 'carpeta no entra', 'carpetas no entran')} porque no ${X.sinNota === 1 ? 'tiene' : 'tienen'} nota.` : ''} <a href="tablero.html#ecosistema">Ver el mapa del ecosistema</a></p></section>`;
  };

  const V = { matriz: vMatriz, etapa: vEtapa, pasos: vPasos, cuentas: vCuentas, detalle: vDetalle, cartera: vCartera };
  const pintar = () => { $('#rbMain').innerHTML = `<div class="ar-mod tb-mod" data-mod="${mod}">${V[mod]()}</div>`; conectar(); if (arch) arch.refrescar(); };
  const mostrar = (k, sinHist) => { if (!esMod(k)) return; const otro = k !== mod; mod = k; pintar(); if (location.hash !== '#' + k) { try { history[sinHist ? 'replaceState' : 'pushState'](null, '', '#' + k); } catch (e) { /* sin historial */ } } if (otro) scrollTo({ top: 0 }); };
  const recalcular = async () => { const nt = await A.nota.calcular(); let prio = null; try { prio = await A.prioridad.calcular(); } catch (e) { console.error(e); } D = preparar(nt, prio, await cuentasMapa());
    // La matriz sale del mapa del ecosistema: si falla, el resto del Rumbo se ve igual
    try { const eco = nt.eco || {}, arbol = await A.ecosistema.calcular({ nota: nt, triaje: prio ? prio.triaje : null }); X = Object.assign(A.matriz.construir({ arbol, serie: eco.serie || [], hoy: eco.hoy || (D && D.h), ver: eco.ver, inercia: R.inercia }), { ejemplo: !!(arbol.antes && arbol.antes.ejemplo) }); } catch (e) { console.error(e); X = null; } };
  // Cambia la mesa con lo último guardado (nunca con una copia vieja de esta página) y vuelve a calcular
  const enMesa = async (fn) => { const st = await M.cargar(); if (fn(st) === false) return; await M.guardarYa(st); await recalcular(); pintar(); };
  const conectar = () => {
    const h = $('#rbMain');
    $$('[data-fila]', h).forEach((b) => (b.onclick = () => { const k = b.dataset.fila; filaAb = filaAb === k ? '' : k; pintar(); const n = $(`[data-fila="${k}"]`); if (n) n.focus({ preventScroll: true }); }));
    const mt = $('#mzTodas'); if (mt) mt.onclick = () => { todas = !todas; pintar(); };
    $$('[data-ir]', h).forEach((b) => (b.onclick = () => mostrar(b.dataset.ir)));
    $$('[data-comp]', h).forEach((b) => (b.onclick = () => { abierta = b.dataset.comp; pintar(); const i = $('[data-form] input'); if (i) i.focus(); }));
    $$('[data-cerrar]', h).forEach((b) => (b.onclick = () => { abierta = ''; pintar(); }));
    $$('[data-form]', h).forEach((f) => (f.onsubmit = async (ev) => {
      ev.preventDefault(); const c = D.checks.find((x) => x.id === f.dataset.form), resp = f.resp.value.trim(), fecha = f.fecha.value; if (!resp || !fecha) return;
      f.querySelector('[type=submit]').disabled = true;
      await enMesa((st) => { if (st.metas.some((m) => m.palanca === c.id && m.estado !== 'cumplida')) return true;
        st.metas.push({ id: M.uid(), creada: M.hoy(), area: 'Dirección', objetivo: 'Ganar autonomía: ' + c.t.charAt(0).toLowerCase() + c.t.slice(1), especifica: c.hacer, indicador: c.indicador, actual: c.actual == null ? '' : c.actual, valor: c.valor == null ? '' : c.valor, unidad: c.unidad || '', fecha, responsable: resp, medios: false, solo: false, beneficio: `Subir la autonomía de la empresa unos ${n0((D.palancas.find((x) => x.id === c.id) || { gana: 0 }).gana)} puntos`, beneficios: '', perdidas: '', pros: '', contras: '', obstaculos: [{ o: '', s: '' }], acciones: [{ t: '', fecha: '', revisada: '', hecha: '' }], seguimiento: '', valores: '', merece: '', afirmacion: '', prioridad: st.metas.length + 1, plazo: 'corto', tangible: true, estado: 'activa', palanca: c.id }); return true; });
      abierta = ''; pintar(); P.toast('Meta creada en la mesa de trabajo. Ya cuenta en la previsión.');
    }));
    $$('[data-si]', h).forEach((i) => (i.onchange = () => { if (i.checked) marcadas.add(i.dataset.si); else marcadas.delete(i.dataset.si); $('#rbRes').innerHTML = resultado(); }));
    const fa = $('#rbAusF'); if (fa) fa.onsubmit = async (ev) => { ev.preventDefault(); const x = { id: M.uid(), fecha: fa.fecha.value, dias: Math.round(+fa.dias.value), esperaron: Math.round(+fa.esperaron.value) }; if (!x.fecha || x.fecha > D.h || !(x.dias > 0) || !(x.esperaron >= 0)) return; await enMesa((st) => { st.ausencias = (Array.isArray(st.ausencias) ? st.ausencias : []).concat([x]).slice(-60); }); P.toast('Prueba anotada.'); };
    $$('[data-quita]', h).forEach((b) => (b.onclick = () => enMesa((st) => { st.ausencias = (st.ausencias || []).filter((x) => x.id !== b.dataset.quita); })));
    $$('[data-vin]', h).forEach((s) => (s.onchange = () => enMesa((st) => { const m = st.metas.find((x) => x.id === s.dataset.vin); if (!m) return false; if (s.value) m.palanca = s.value; else delete m.palanca; })));
    const sq = $('#rbQuien'); if (sq) sq.onchange = () => { deQuien = sq.value; pintar(); };
    const bc = $('#rbCart'); if (bc) bc.onclick = async () => { bc.disabled = true; await calcularCartera(bc); if (mod === 'cartera') pintar(); };
    $$('[data-emp]', h).forEach((b) => (b.onclick = () => { P.ponerEmpresa(b.dataset.emp); location.hash = '#etapa'; location.reload(); }));
  };
  const iniciar = async () => {
    const ok = await P.guard(); if (!ok) return;
    P.mountAccount($('#account')); if (P.empresas && P.empresas.cargar) await P.empresas.cargar();
    try { await recalcular(); } catch (e) { console.error(e); D = null; }
    if (!D) { $('#rbMain').innerHTML = '<section class="glass pad"><p style="margin:0">No se ha podido calcular el rumbo. Recargue la página; sus datos no se han tocado.</p></section>'; return; }
    const h = location.hash.replace('#', ''); if (esMod(h)) mod = h;
    pintar();
    const areas = () => [{ k: 'rumbo', n: 'Rumbo', modulos: mods().map(([k, n]) => ({ k, n })) }];
    if (A.archivador) arch = A.archivador.montar({ mundo: 'rumbo', areas, actual: () => mod, ir: (k) => mostrar(k), antes: $('#rbMain'), panel: () => $('#rbMain') });
    mostrar(mod, true);
    const volver = () => { const k = location.hash.replace('#', '') || 'etapa'; if (esMod(k) && k !== mod) { mod = k; pintar(); } };
    let ancho = innerWidth < 760; addEventListener('resize', () => { const e = innerWidth < 760; if (e !== ancho) { ancho = e; if (mod === 'etapa') pintar(); } });
    addEventListener('popstate', volver); addEventListener('hashchange', volver);
  };
  A.rumboVista = { get datos() { return D; }, get matriz() { return X; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
