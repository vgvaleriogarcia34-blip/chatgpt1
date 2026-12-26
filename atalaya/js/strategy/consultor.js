/* Atalaya · Sistema estratégico · Diagnóstico e informe 360 de cada módulo
   Dentro de cada módulo, un panel «Llevarlo a la operativa» con cinco pestañas:
   · Qué es: propósito, el módulo a su máxima expresión, lo que añadiría un consultor y la cadencia de seguimiento.
   · Lo que falta: los datos que el módulo necesita y si ya están aterrizados (zona de origen o a mano).
   · Preguntas: el diagnóstico de cómo se gestiona hoy; cada respuesta débil genera una acción.
   · Objetivos: las metas que fija el empresario (indicador, valor actual, meta, fecha y responsable).
   · Plan de acción: lo que sale de las respuestas, los objetivos, los hallazgos, los riesgos y los datos que faltan,
     ordenado a 30, 60 y 90 días, con estado y responsable editables, y enviable al plan de empresa.
   El informe 360 recoge todo: foto actual, madurez, objetivos, plan de acción y cómo llevarlo a la operativa. */
(function () {
  const A = window.Atalaya, S = A.strat, F = A.fmt;
  const { $, $$, esc } = S;
  const D = (id) => A.C360 && A.C360[id];
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  S.defaults.c360 = {};
  const st360 = (id) => { const c = S.state.c360 || (S.state.c360 = {}); return c[id] || (c[id] = { r: {}, obj: [], plan: {}, notas: '' }); };
  S.c360 = st360;

  /* ---------- Valores actuales de los indicadores ---------- */
  const parseKpi = (v) => {
    const t = String(v == null ? '' : v).replace(/<[^>]+>/g, '').trim(); if (!t) return null;
    const m = t.match(/-?[\d.]+(?:,\d+)?|-?\d+(?:\.\d+)?/); if (!m) return null;
    let n = m[0]; n = /,/.test(n) ? n.replace(/\./g, '').replace(',', '.') : /\.\d{3}(\D|$)/.test(n) ? n.replace(/\./g, '') : n; let x = parseFloat(n);
    if (/M€/.test(t)) x *= 1e6; else if (/k€/.test(t)) x *= 1e3;
    return isFinite(x) ? x : null;
  };
  const FN = {
    salud() { return S.notaN(null, S.allKpis()); },
    riesgosAltos() { return S.allRisks().filter((r) => r.estado === 'stop').length; }
  };
  function actual(modId, o) {
    try {
      if (o.fn && FN[o.fn]) return FN[o.fn]();
      const m = S.mod(modId); if (!m || !m.kpis) return null;
      const key = o.kpi || o.k, nk = (t) => String(t).replace(/\d+/g, '#'); const k = m.kpis().find((x) => x.k === key) || m.kpis().find((x) => nk(x.k) === nk(key)); return k ? parseKpi(k.v) : null; /* «Saldo mínimo 13 semanas» sigue al horizonte elegido */
    } catch (e) { return null; }
  }
  const fmtV = (v, u) => (v == null || v === '' ? '—' : u === '€' ? F.eur(v) : u === '%' ? F.pct(v) : F.num(v) + (u && !/^(riesgos|clientes|zonas)$/.test(u) ? ' ' + u : ''));

  /* ---------- Madurez ---------- */
  function madurez(id) {
    const d = D(id), r = st360(id).r; if (!d) return null;
    const val = (q) => { const v = r[q.id]; if (v == null || v === '') return null; return q.tipo === 'escala' ? (v - 1) / 4 * 100 : (v === q.malo ? 0 : 100); };
    const dims = {}; let tot = 0, n = 0;
    d.preguntas.forEach((q) => { const v = val(q); if (v == null) return; (dims[q.dim] = dims[q.dim] || []).push(v); tot += v; n++; });
    return { score: n ? Math.round(tot / n) : null, resp: n, total: d.preguntas.length, dims: Object.keys(dims).map((k) => ({ dim: k, v: Math.round(dims[k].reduce((a, b) => a + b, 0) / dims[k].length) })) };
  }

  /* ---------- Plan de acción ---------- */
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const PRI = { Alta: 0, Media: 1, Baja: 2 };
  // El oid de una acción del plan del módulo en la mesa (los objetivos, por el id del objetivo)
  const oidDe = (id, x) => (/^o:/.test(x.id) ? A.mesa.oid('estrategia', 'objetivo', id + ':' + x.id.slice(2)) : A.mesa.oid('estrategia', 'accion', id + ':' + x.id));
  const nuevoIdObj = () => 'ob' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function plan(id) {
    const d = D(id), c = st360(id), m = S.mod(id); if (!d || !m) return [];
    if (A.mesa && A.mesa.idsEstrategia && (c.obj || []).some((o) => o && !o.id) && A.mesa.idsEstrategia(S.state)) setTimeout(S.save, 0);
    const out = [];
    const add = (x) => { if (!x.accion || out.some((y) => y.accion === x.accion)) return; out.push(Object.assign({ resp: d.resp, prio: 'Media', plazo: 60 }, x)); };
    // 1. Datos que faltan: sin ellos el diagnóstico es parcial
    S.needStatus(id).filter((n) => !n.ok).forEach((n) => add({ id: 'd:' + n.i, accion: `Reunir la información: ${n.t}`, origen: 'Información de gestión', prio: 'Alta', plazo: 15, resp: 'Administración', kpi: 'Información disponible y al día' }));
    // 2. Respuestas del empresario
    d.preguntas.forEach((q) => {
      const v = c.r[q.id]; if (v == null || v === '') return;
      const bad = q.tipo === 'escala' ? v <= 3 : v === q.malo; if (!bad) return;
      add({ id: 'q:' + q.id, accion: q.accion.t, origen: `Diagnóstico · ${q.dim}`, motivo: q.q, prio: q.tipo === 'escala' ? (v <= 2 ? 'Alta' : 'Media') : 'Alta', plazo: q.accion.plazo, resp: q.accion.resp, kpi: q.accion.kpi });
    });
    // 3. Objetivos que fija el empresario
    c.obj.forEach((o, i) => {
      if (o.meta === '' || o.meta == null) return;
      const dias = o.fecha ? Math.max(7, Math.round((new Date(o.fecha) - Date.now()) / 864e5)) : 180;
      add({ id: 'o:' + (o.id || i), pos: i, accion: `${o.dir === 'bajar' ? 'Bajar' : 'Subir'} «${o.k}» de ${fmtV(o.actual, o.u)} a ${fmtV(+o.meta, o.u)}${o.fecha ? ' antes del ' + new Date(o.fecha).toLocaleDateString('es-ES') : ''}`, origen: 'Objetivo del empresario', prio: 'Alta', plazo: dias, resp: o.resp || d.resp, kpi: o.k });
    });
    // 4. Hallazgos con impacto y 5. riesgos del módulo
    let Fi = [], R = []; try { Fi = m.findings ? m.findings() : []; } catch (e) { /* sin hallazgos */ } try { R = m.risks ? m.risks() : []; } catch (e) { /* sin riesgos */ }
    Fi.forEach((f) => add({ id: 'f:' + hash(f.accion || ''), accion: f.accion, origen: 'Hallazgo en sus datos', motivo: f.hallazgo, prio: (f.impactoEUR || 0) > 20000 ? 'Alta' : 'Media', plazo: f.plazo || 90, impacto: f.impactoEUR || 0 }));
    R.filter((r) => r.estado !== 'ok' && r.mitigacion).forEach((r) => add({ id: 'r:' + hash(r.nombre), accion: r.mitigacion, origen: 'Riesgo', motivo: r.nombre, prio: r.estado === 'stop' ? 'Alta' : 'Media', plazo: r.estado === 'stop' ? 30 : 60 }));
    out.forEach((x) => { const ov = c.plan[x.id] || {}; x.estado = ov.estado || 'Pendiente'; if (ov.resp) x.resp = ov.resp; if (ov.fecha) x.fecha = ov.fecha; x.h = x.plazo <= 30 ? 0 : x.plazo <= 60 ? 1 : x.plazo <= 90 ? 2 : 3; });
    out.sort((a, b) => a.h - b.h || PRI[a.prio] - PRI[b.prio] || (b.impacto || 0) - (a.impacto || 0));
    return out;
  }
  const HOR = ['Primeros 30 días', 'De 31 a 60 días', 'De 61 a 90 días', 'Más de 90 días'];
  S.plan360 = plan; S.madurez360 = madurez;

  /* ---------- Panel en cada módulo ---------- */
  let abierto = null, pest = {};
  function panel(id) {
    const d = D(id), host = $('#stPanel'); if (!d || !host) return;
    const old = $('.c360', host); if (old) old.remove();
    const c = st360(id), need = S.needStatus(id), falta = need.filter((n) => !n.ok), mz = madurez(id), P = plan(id);
    const tab = pest[id] || (falta.length ? 'falta' : mz.resp < mz.total ? 'preguntas' : 'plan');
    const box = document.createElement('section'); box.className = 'c360 glass'; box.dataset.mod = id;
    const isOpen = abierto === id;
    box.innerHTML = `<button class="c3-top" aria-expanded="${isOpen}"><span class="c3-orb" aria-hidden="true"></span><span class="c3-tt"><b>Llevar «${esc(S.mod(id).nombre)}» a la operativa</b><small>Diagnóstico 360: datos, preguntas, objetivos y plan de acción para el informe</small></span><span class="spacer"></span>
        <span class="c3-chips"><span class="c3-chip ${falta.length ? 'warn' : 'ok'}">${falta.length ? (falta.length === 1 ? 'Falta 1 dato' : `Faltan ${falta.length} datos`) : 'Datos completos'}</span><span class="c3-chip ${mz.resp === mz.total ? 'ok' : ''}">Preguntas ${mz.resp}/${mz.total}</span><span class="c3-chip">${pl(c.obj.filter((o) => o.meta !== '' && o.meta != null).length, 'objetivo', 'objetivos')}</span><span class="c3-chip">${pl(P.length, 'acción', 'acciones')}</span></span><i class="c3-arrow" aria-hidden="true">▾</i></button>
      ${falta.length && !isOpen ? `<div class="c3-falta">Falta por aterrizar: ${falta.slice(0, 3).map((n) => `<b>${esc(n.t)}</b>`).join(' · ')}${falta.length > 3 ? '…' : ''} <button class="btn ghost" data-origen>Subir en Origen</button></div>` : ''}
      <div class="c3-body" ${isOpen ? '' : 'hidden'}>
        <div class="tabs c3-tabs" role="tablist">${[['que', 'Qué es'], ['falta', `Lo que falta${falta.length ? ` (${falta.length})` : ''}`], ['preguntas', `Preguntas ${mz.resp}/${mz.total}`], ['objetivos', 'Objetivos'], ['plan', `Plan de acción (${P.length})`]].map(([k, l]) => `<button role="tab" data-p="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>
        <div class="c3-pane">${pane(id, tab)}</div>
        <div class="c3-foot"><span class="small muted">${mz.resp < mz.total ? `Responda las preguntas: el plan de acción y el informe salen de sus respuestas.` : 'Diagnóstico completo.'}</span><span class="spacer"></span><button class="btn solid" data-rep>Generar informe 360</button></div>
      </div>`;
    const head = $('.hm-kpis', host) || $('.st-head', host); if (head) head.after(box); else host.prepend(box);
    wire(box, id);
  }
  function pane(id, tab) {
    const d = D(id), c = st360(id);
    if (tab === 'que') return `<div class="c3-grid"><div><h5>Qué pretendemos trabajar</h5><p>${esc(d.proposito)}</p><h5>El módulo a su máxima expresión</h5><ul>${d.maxima.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h5>Lo que añadiría un consultor para llevarlo a la operativa</h5><ul>${d.consultor.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h5>Cadencia de seguimiento</h5><table class="c3-tab"><tbody>${d.cadencia.map(([f, q, w]) => `<tr><td><b>${esc(f)}</b></td><td>${esc(q)}</td><td class="muted">${esc(w)}</td></tr>`).join('')}</tbody></table></div></div>`;
    if (tab === 'falta') {
      const need = S.needStatus(id);
      return `<p class="small muted">Lo que este módulo necesita para darte un diagnóstico real. Súbalo en la zona de origen (se reparte solo) o, si ya lo ha metido a mano en este módulo, márquelo.</p>
        <div class="c3-need">${need.map((n) => `<div class="c3-n ${n.ok ? 'ok' : ''}"><i>${n.ok ? '✓' : '!'}</i><div><b>${esc(n.t)}</b><span class="small muted">${n.ok ? esc(n.via) : esc((A.C360_TIPOS[n.tipo] || {}).d || '')}</span></div><span class="spacer"></span>${n.ok && !n.manual ? '' : `<label class="small"><input type="checkbox" data-man="${n.i}" ${n.manual ? 'checked' : ''}> Lo he metido a mano</label>`}${n.ok ? '' : '<button class="btn ghost" data-origen>Subir en Origen</button>'}</div>`).join('')}</div>`;
    }
    if (tab === 'preguntas') {
      const ESC = ['Nada o casi nada', 'Poco', 'A medias', 'Bastante', 'Sistemático y medido'];
      return `<p class="small muted">Contesta con sinceridad cómo se trabaja hoy. Cada respuesta débil se convierte en una acción del plan, con responsable y plazo.</p>
        <ol class="c3-qs">${d.preguntas.map((q) => { const v = c.r[q.id]; return `<li><div class="c3-q"><span class="c3-dim">${esc(q.dim)}</span><span>${esc(q.q)}</span></div>
          <div class="c3-a">${q.tipo === 'escala' ? [1, 2, 3, 4, 5].map((n) => `<button data-q="${q.id}" data-v="${n}" aria-pressed="${v === n}" title="${ESC[n - 1]}">${n}</button>`).join('') + `<small class="muted">${v ? ESC[v - 1] : '1 = nada · 5 = sistemático'}</small>` : ['si', 'no'].map((n) => `<button data-q="${q.id}" data-v="${n}" aria-pressed="${v === n}">${n === 'si' ? 'Sí' : 'No'}</button>`).join('')}
          ${v != null && v !== '' && (q.tipo === 'escala' ? v <= 3 : v === q.malo) ? `<span class="c3-gen">→ ${esc(q.accion.t)}</span>` : ''}</div></li>`; }).join('')}</ol>
        <label class="field"><span class="small muted">Notas del empresario (aparecen en el informe)</span><textarea class="input" data-notas rows="3" placeholder="Contexto, prioridades, limitaciones, lo que ya se ha intentado…">${esc(c.notas || '')}</textarea></label>`;
    }
    if (tab === 'objetivos') {
      const sug = d.objetivos.filter((o) => !c.obj.some((x) => x.k === o.k));
      return `<p class="small muted">Fije sus metas: el valor actual sale de sus datos (puede corregirlo). Cada objetivo con meta se convierte en una acción del plan y se sigue en el informe.</p>
        ${sug.length ? `<div class="row c3-sug">${sug.map((o) => `<button class="btn ghost" data-sug="${esc(o.k)}">+ ${esc(o.k)}</button>`).join('')}</div>` : ''}
        <div class="table-wrap"><table class="c3-obj"><thead><tr><th style="text-align:left">Indicador</th><th>Actual</th><th>Meta</th><th>Fecha</th><th style="text-align:left">Responsable</th><th></th></tr></thead><tbody>
        ${c.obj.map((o, i) => `<tr><td style="text-align:left"><input class="txt" data-o="${i}" data-k="k" value="${esc(o.k)}"><small class="muted">${o.dir === 'bajar' ? '↓ bajar' : '↑ subir'}${o.u ? ' · ' + esc(o.u) : ''}</small></td><td><input data-o="${i}" data-k="actual" value="${o.actual == null ? '' : esc(o.actual)}"></td><td><input data-o="${i}" data-k="meta" value="${o.meta == null ? '' : esc(o.meta)}" placeholder="${o.sug != null ? esc(o.sug) : ''}"></td><td><input type="date" data-o="${i}" data-k="fecha" value="${esc(o.fecha || '')}"></td><td style="text-align:left"><input class="txt" data-o="${i}" data-k="resp" value="${esc(o.resp || '')}" placeholder="${esc(d.resp)}"></td><td><button class="icon-btn" data-delo="${i}" aria-label="Quitar objetivo">×</button></td></tr>`).join('') || '<tr><td colspan="6" class="small muted" style="text-align:left">Añada un objetivo sugerido o uno propio.</td></tr>'}
        </tbody></table></div><button class="btn ghost" data-newo>Añadir objetivo propio</button>`;
    }
    const P = plan(id);
    if (!P.length) return '<p class="small muted">Todavía no hay acciones: responda las preguntas, fije objetivos o cargue los datos que faltan.</p>';
    return `<p class="small muted">Cada acción viene de algo concreto: un dato que falta, una respuesta, un objetivo, un hallazgo o un riesgo. Cambie el estado, el responsable o la fecha y se guarda.</p>
      ${HOR.map((h, hi) => { const L = P.filter((x) => x.h === hi); return L.length ? `<h5>${h}</h5><div class="c3-acts">${L.map((x) => `<div class="c3-act p-${x.prio.toLowerCase()} ${x.estado === 'Hecha' ? 'done' : ''}"><div><b>${esc(x.accion)}</b><span class="small muted">${esc(x.origen)}${x.motivo ? ' · ' + esc(x.motivo) : ''}${x.impacto ? ' · ' + F.eur(x.impacto) + ' al año' : ''}${x.kpi ? ' · Se mide con: ' + esc(x.kpi) : ''}</span></div>
        <div class="c3-ctl"><span class="c3-pri">${x.prio}</span><select data-pe="${esc(x.id)}">${['Pendiente', 'En curso', 'Hecha'].map((e) => `<option ${e === x.estado ? 'selected' : ''}>${e}</option>`).join('')}</select><input class="txt" data-pr="${esc(x.id)}" value="${esc(x.resp)}" aria-label="Responsable"><input type="date" data-pf="${esc(x.id)}" value="${esc(x.fecha || '')}" aria-label="Fecha"><small data-mesa-oid="${esc(A.mesa && A.mesa.oid ? oidDe(id, x) : '')}"></small></div></div>`).join('')}</div>` : ''; }).join('')}
      <div class="row mt"><button class="btn ghost" data-toplan>Enviar al plan de empresa</button><span data-mesa></span><span class="small" data-plmsg></span></div>`;
  }
  // «Ir al origen» desde la mesa: abre el diagnóstico 360 del módulo en su plan de acción, donde está la acción
  if (A.mesa) {
    const abrirPlan = (p) => { const mod = p.id.split(':')[0]; if (!document.querySelector(`.c360[data-mod="${mod}"]`)) return false; pest[mod] = 'plan'; abierto = mod; panel(mod); return true; };
    A.mesa.alIr = Object.assign(A.mesa.alIr || {}, { 'estrategia:accion': abrirPlan, 'estrategia:objetivo': abrirPlan });
  }
  function refresh(box, id, tab) { if (tab) pest[id] = tab; abierto = id; const y = scrollY; panel(id); scrollTo({ top: y }); }
  function wire(box, id) {
    const c = st360(id), d = D(id);
    $('.c3-top', box).onclick = () => { abierto = abierto === id ? null : id; const y = scrollY; panel(id); scrollTo({ top: y }); };
    $$('[data-origen]', box).forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.show('origen'); });
    $$('[data-p]', box).forEach((b) => b.onclick = () => refresh(box, id, b.dataset.p));
    $$('[data-man]', box).forEach((b) => b.onchange = () => { S.needMark(id, +b.dataset.man, b.checked); refresh(box, id); });
    $$('[data-q]', box).forEach((b) => b.onclick = () => { const v = /^\d$/.test(b.dataset.v) ? +b.dataset.v : b.dataset.v; c.r[b.dataset.q] = c.r[b.dataset.q] === v ? null : v; S.save(); refresh(box, id); });
    const nt = $('[data-notas]', box); if (nt) nt.onchange = () => { c.notas = nt.value; S.save(); };
    $$('[data-sug]', box).forEach((b) => b.onclick = () => { const o = d.objetivos.find((x) => x.k === b.dataset.sug); c.obj.push({ id: nuevoIdObj(), k: o.k, u: o.u, dir: o.dir, actual: actual(id, o), meta: '', sug: o.sug, fecha: '', resp: '', kpi: o.kpi, fn: o.fn }); S.save(); refresh(box, id); });
    const no = $('[data-newo]', box); if (no) no.onclick = () => { c.obj.push({ id: nuevoIdObj(), k: 'Nuevo objetivo', u: '', dir: 'subir', actual: '', meta: '', fecha: '', resp: '' }); S.save(); refresh(box, id); };
    $$('[data-o]', box).forEach((inp) => inp.onchange = () => { const o = c.obj[+inp.dataset.o]; const k = inp.dataset.k; o[k] = (k === 'actual' || k === 'meta') ? (inp.value.trim() === '' ? '' : S.num(inp.value)) : inp.value; S.save(); if (k === 'meta' || k === 'fecha') refresh(box, id); });
    $$('[data-delo]', box).forEach((b) => b.onclick = () => { c.obj.splice(+b.dataset.delo, 1); S.save(); refresh(box, id); });
    const setP = (k, f) => (inp) => inp.onchange = () => {
      const xid = inp.dataset[k], x = c.plan[xid] || (c.plan[xid] = {}), antes = x.estado; x[f] = inp.value;
      // La misma acción en el plan de empresa sigue el mismo estado
      if (f === 'estado') ((S.state.plan && S.state.plan.acciones) || []).filter((a) => a.de === id + ':' + xid).forEach((a) => { a.estado = inp.value === 'En curso' ? 'En marcha' : inp.value; });
      S.save();
      if (f === 'estado') { const it = A.mesa && A.mesa.cerrar && ((antes === 'Hecha') !== (inp.value === 'Hecha')) && plan(id).find((y) => y.id === xid); refresh(box, id); if (it) A.mesa.cerrar(oidDe(id, it), inp.value === 'Hecha' ? new Date().toISOString().slice(0, 10) : false).then(() => { const bx = document.querySelector('.c360'); if (bx) A.mesa.marcar(bx); }); }
    };
    $$('[data-pe]', box).forEach(setP('pe', 'estado')); $$('[data-pr]', box).forEach(setP('pr', 'resp')); $$('[data-pf]', box).forEach(setP('pf', 'fecha'));
    const ms = $('[data-mesa]', box); if (ms && A.mesa && A.mesa.boton) {
      const m = S.mod(id), O = A.mesa.oid;
      ms.appendChild(A.mesa.boton(() => plan(id).map((x) => ({ t: x.accion, resp: x.resp || '', area: 'Estrategia', fecha: x.fecha || '', fecha0: new Date(Date.now() + (x.plazo || 90) * 864e5).toISOString().slice(0, 10), mundo: 'estrategia', origen: `${(m && m.nombre) || id} · ${x.origen}`, oid: oidDe(id, x), aka: x.pos != null ? ['est:360:' + id + ':o:' + x.pos] : [], impacto: x.prio === 'Alta' ? 5 : x.prio === 'Media' ? 3 : 2, clave: x.prio === 'Alta', hechaEnOrigen: x.estado === 'Hecha' || undefined })), null, () => ({ origen: [O('estrategia', 'accion', id + ':'), O('estrategia', 'objetivo', id + ':')], completo: true })));
      ms.addEventListener('mesa:enviado', () => A.mesa.marcar(box));
    }
    if (A.mesa && A.mesa.marcar) A.mesa.marcar(box);
    const tp = $('[data-toplan]', box); if (tp) tp.onclick = () => {
      const pl = S.state.plan; if (!pl || !Array.isArray(pl.acciones)) return;
      const area = S.mod(id).grupo === 'Visión' ? 'Dirección' : S.mod(id).grupo; let n = 0;
      plan(id).forEach((x) => { const de = id + ':' + x.id, ya = pl.acciones.find((a) => a.de === de || (!a.de && a.accion === x.accion)); if (ya) { ya.de = de; return; } pl.acciones.push({ id: 'pa' + Date.now().toString(36) + n, de, area, accion: x.accion, responsable: x.resp || '', inicio: new Date().toISOString().slice(0, 10), fin: x.fecha || new Date(Date.now() + x.plazo * 864e5).toISOString().slice(0, 10), estado: x.estado === 'Hecha' ? 'Hecha' : 'Pendiente' }); n++; });
      S.save(); $('[data-plmsg]', box).textContent = n ? `${n} acciones añadidas al plan de empresa.` : 'Ya estaban todas en el plan de empresa.';
    };
    const rp = $('[data-rep]', box); if (rp) rp.onclick = () => S.report360(S.mod(id));
  }
  S.onShowExtra = (S.onShowExtra || []).concat([(id) => { if (D(id) && !(A.vistaGrupo && A.vistaGrupo.activa())) panel(id); }]); // las preguntas y los objetivos de cada área son de cada sociedad

  /* ---------- Informe 360 ----------
     Dossier del área: resumen ejecutivo (la conclusión primero), situación y diagnóstico, prácticas de gestión,
     objetivos, riesgos y oportunidades, recomendaciones priorizadas, hoja de ruta y anexo de metodología, fuentes y
     limitaciones. Habla de la empresa: lo que no se ha podido analizar va en una línea del anexo. */
  const fuenteDe = (via) => { const v = S.inf.neg(via || ''); const m = /^Cargado desde (.+)$/.exec(v); return m ? `fichero «${m[1].trim()}»` : /a mano/.test(v) ? 'información facilitada por la dirección' : 'cuentas y registros facilitados por la empresa'; };
  S.report360 = function (m) { return S.inf.conPropios(() => informe360(m)); };
  function informe360(m) {
    const I = A.informe, N = S.inf, d = D(m.id); if (!d) return S.moduleReport(m, 'Informe 360');
    I.reset();
    const P = S.reportParts(m), c = st360(m.id), mz = madurez(m.id), need = S.needStatus(m.id), falta = need.filter((n) => !n.ok);
    const titulo = N.titulo(m), emp = S.sim.empresaNombre, fd = (x) => new Date(x).toLocaleDateString('es-ES');
    const o = S.origen ? S.origen() : { docs: [], archivos: [] };
    const docs = (o.docs || []).filter((x) => !x.temas || !x.temas.length || x.temas.includes(m.id));
    const objs = c.obj.filter((x) => x.meta !== '' && x.meta != null);
    // Recomendaciones: el plan del área, sin lo ya hecho, con su fundamento y su impacto esperado
    const PL = plan(m.id).filter((x) => x.estado !== 'Hecha').map((x) => {
      const t = x.id[0], r = t === 'r' ? P.R.find((y) => y.nombre === N.frases(x.motivo)) : null, ob = t === 'o' ? c.obj[x.pos] : null;
      return Object.assign({}, x, { accion: N.frases(x.accion) + (x.estado === 'En curso' ? ' (en curso)' : ''),
        motivo: t === 'd' ? 'Sin esta información el análisis del área es parcial' : t === 'q' ? 'Práctica de gestión a reforzar: ' + x.motivo : t === 'o' ? 'Objetivo fijado por la dirección' : t === 'r' ? 'Riesgo: ' + N.frases(x.motivo) : N.frases(x.motivo || ''),
        impactoTxt: x.impacto ? F.eur(x.impacto) + ' al año' : t === 'r' ? (r ? `Riesgo de nivel ${r.nivel}/25 mitigado` : 'Riesgo mitigado') : t === 'o' && ob ? `${ob.k}: ${fmtV(+ob.meta, ob.u)}` : t === 'd' ? 'Diagnóstico completo del área' : x.kpi ? 'Se mide con: ' + x.kpi.replace(/^./, (ch) => ch.toLowerCase()) : '—' });
    });
    // Empresa completa: las recomendaciones recogen además las mejoras de mayor impacto de todas las áreas
    if (P.ids === null) P.Fi.slice(0, 8).forEach((f) => { if (PL.some((y) => y.accion === f.accion)) return; const pz = f.plazo || 90; PL.push({ id: 'f:g', accion: f.accion, motivo: f.hallazgo, prio: (f.impactoEUR || 0) > 20000 ? 'Alta' : 'Media', plazo: pz, h: N.horDe(pz), impacto: f.impactoEUR || 0, impactoTxt: F.eur(f.impactoEUR || 0) + ' al año', resp: (D(f.mod) || {}).resp || d.resp, estado: 'Pendiente' }); });
    // Un área que no aplica al sector no genera actuaciones
    if (P.noAplica) PL.length = 0;
    PL.sort((a, b) => N.horDe(a.plazo) - N.horDe(b.plazo) || PRI[a.prio] - PRI[b.prio] || (b.impacto || 0) - (a.impacto || 0));
    const altas = PL.filter((x) => x.prio === 'Alta');
    // Empresa completa: la media de las áreas aplicables; un área sin documentación vale 0; la que no aplica al sector no se valora
    const nRes = S.notaRes(P.ids), nota = P.ids === null && P.global !== undefined ? P.global : P.sinDoc ? 0 : P.noAplica || P.pendiente ? null : !P.con || !(P.eval || P.tiles).some((t) => t.st) ? null : nRes ? nRes.n100 : P.sc;
    const stG = N.estado(nota);
    const mzOk = mz && mz.score !== null && isFinite(mz.score), debil = mzOk && mz.dims.length ? mz.dims.slice().sort((a, b) => a.v - b.v)[0] : null;
    // Resumen ejecutivo: la conclusión primero y los mensajes clave con su cifra
    const concl = P.noAplica ? `«${esc(titulo)}» no aplica a ${esc(emp || 'la empresa')}. ${esc(P.exig.motivo)} El área no se valora y no genera riesgos ni actuaciones.`
      : P.pendiente ? `«${esc(titulo)}» es un área recomendada para ${esc(emp || 'la empresa')} y no se ha entregado su documentación: ${esc(N.min(P.falta))}. No baja la valoración global; si se entrega, se valora como las demás.`
      : P.sinDoc ? `«${esc(titulo)}» no se puede evaluar en ${esc(emp || 'la empresa')}: ${esc(N.min(P.falta))}. Sin esa documentación la valoración del área es <b>0 sobre 100</b> ${I.pill('stop')}.`
      : !P.con ? `No se ha dispuesto de información suficiente para analizar «${esc(titulo)}» en ${esc(emp || 'la empresa')}. Este documento delimita el alcance del análisis${PL.length ? ' y fija las primeras actuaciones' : ''}.`
      : nota === null ? `Este documento analiza «${esc(titulo)}» en ${esc(emp || 'la empresa')}${P.tiles.length ? ` a partir de ${pl(P.tiles.length, 'indicador', 'indicadores')}` : ''}.`
        : P.ids === null ? `La valoración global de ${esc(emp || 'la empresa')} es de <b>${nota} sobre 100</b> ${I.pill(stG)}: ${N.califica(nota)}.${P.esenciales ? ` ${esc(P.esenciales)}.` : ''}`
          : `La valoración de «${esc(titulo)}» en ${esc(emp || 'la empresa')} es de <b>${nota} sobre 100</b> ${I.pill(stG)}: ${N.califica(nota)}.`;
    const extra = [];
    if (mzOk) extra.push(`<b>Gestión.</b> Las prácticas de gestión del área alcanzan ${mz.score} sobre 100${debil && mz.dims.length > 1 ? `; el punto más débil es «${esc(debil.dim.toLowerCase())}», con ${debil.v}` : ''}.`);
    if (objs.length) { const x = objs[0]; extra.push(`<b>Objetivos.</b> La dirección ha fijado ${pl(objs.length, 'objetivo', 'objetivos')}${`: ${esc(N.min(x.k))}, de ${fmtV(x.actual === '' ? null : x.actual, x.u)} a ${fmtV(+x.meta, x.u)}${x.fecha ? ' antes del ' + fd(x.fecha) : ''}`}.`); }
    const p0 = altas[0] || PL[0];
    const M = N.mensajes(P, { extra, primera: p0 ? `${esc(p0.accion.replace(/\.$/, ''))} (${esc(p0.resp || d.resp)}, ${p0.fecha ? 'antes del ' + fd(p0.fecha) : p0.plazo + ' días'}).` : '' });
    // Situación
    const ev = P.con && S.evolucionDe ? S.evolucionDe(m.id) : null;
    if (ev) ev.rows = ev.rows.filter((r) => r.ta !== r.tb || r.sa !== r.sb);
    const evH = ev && ev.rows.length ? `<h3>Evolución de los indicadores</h3><p class="rp-lede">Del ${esc(fd(ev.a.fecha))} al ${esc(fd(ev.b.fecha))}.</p>` + I.table(['Indicador', fd(ev.a.fecha), fd(ev.b.fecha)], ev.rows.map((r) => [r.k, { h: `${esc(r.ta)} ${r.sa ? I.pill(r.sa, S.stName[r.sa]) : ''}` }, { h: `${esc(r.tb)} ${r.sb ? I.pill(r.sb, S.stName[r.sb]) : ''}` }])) : '';
    const situacion = P.tiles.length || P.detalle ? I.section(N.titular(P), `<p>${esc(d.proposito)}</p>` + (P.tiles.length ? I.kpis(P.tiles) : '') + N.graficoEstados(P) + P.detalle + evH) : '';
    // Prácticas de gestión: solo lo que la dirección ha valorado
    const ESC = ['1 · Nada', '2 · Poco', '3 · A medias', '4 · Bastante', '5 · Sistemático'];
    const resp = d.preguntas.map((q) => { const v = c.r[q.id]; if (v == null || v === '') return null; if (q.tipo === 'escala' ? !(+v >= 1 && +v <= 5) : !/^(si|no)$/.test(v)) return null; const bad = q.tipo === 'escala' ? v <= 3 : v === q.malo; return [q.dim, q.q, q.tipo === 'escala' ? ESC[v - 1] : v === 'si' ? 'Sí' : 'No', { h: I.pill(bad ? (q.tipo === 'escala' && v <= 2 || q.tipo === 'sino' ? 'stop' : 'warn') : 'ok', bad ? 'A reforzar' : 'Adecuada') }]; }).filter(Boolean);
    const dimT = mzOk && mz.dims.length ? (I.barras ? I.barras(mz.dims.filter((x) => isFinite(x.v)).map((x) => ({ k: x.dim, v: x.v, t: String(x.v) })), { titulo: 'Prácticas de gestión por ámbito, sobre 100', max: 100, nota: 'Valoración de la dirección en cada ámbito de gestión, de 0 a 100.' }) : `<div class="rp-bars">${mz.dims.filter((x) => isFinite(x.v)).map((x) => `<div class="rp-bar"><span>${esc(x.dim)}</span><i><b style="width:${x.v}%"></b></i><em>${x.v}</em></div>`).join('')}</div>`) : '';
    const gestion = resp.length ? I.section(mzOk ? `Las prácticas de gestión alcanzan ${mz.score} sobre 100${debil && mz.dims.length > 1 ? `; el punto débil es «${debil.dim.toLowerCase()}»` : ''}` : 'Prácticas de gestión', dimT + I.table(['Ámbito', 'Práctica valorada', 'Valoración de la dirección', 'Lectura'], resp) + `<h3>Nivel de gestión de referencia</h3><ul>${d.maxima.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, 'Cómo se gestiona hoy el área, según la valoración de la dirección, frente al nivel de referencia.') : '';
    const objT = objs.length ? I.section(`La dirección ha fijado ${pl(objs.length, 'objetivo', 'objetivos')} para el área`, I.table(['Indicador', 'Actual', 'Meta', 'Brecha', 'Fecha', 'Responsable'], objs.map((x) => { const a = +x.actual, mt = +x.meta; const gap = isFinite(a) && x.actual !== '' ? mt - a : null; return [x.k, fmtV(x.actual === '' ? null : x.actual, x.u), fmtV(mt, x.u), gap == null ? '—' : (gap > 0 ? '+' : '') + fmtV(gap, x.u), x.fecha ? fd(x.fecha) : '—', x.resp || d.resp]; }), { num: [1, 2, 3] })) : '';
    // Hoja de ruta: hitos por horizonte, seguimiento y líneas de trabajo de mayor alcance
    const guia = N.conGuia() && PL.length > 0; // la hoja de ruta de implantación y el seguimiento van a continuación, con el consultor
    const ruta = () => I.section(guia ? 'Líneas de trabajo de mayor alcance' : 'Hoja de ruta', (guia ? '' : (PL.length ? N.hojaDeRuta(PL) : '') + `<h3>Seguimiento</h3>${I.table(['Frecuencia', 'Qué se revisa', 'Quién'], d.cadencia)}<h3>Líneas de trabajo de mayor alcance</h3>`) + `<ul>${d.consultor.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${!resp.length ? `<h3>Nivel de gestión de referencia</h3><ul>${d.maxima.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`, guia ? 'Trabajos de fondo que consolidan las recomendaciones anteriores.' : PL.length ? 'Hitos por horizonte, con su responsable, y ritmo de seguimiento.' : '');
    // Anexo: fuentes y limitaciones de la información
    const fuentes = need.filter((n) => n.ok).map((n) => `${esc(n.t)}: ${esc(fuenteDe(n.via))}.`).concat(docs.map((x) => `Documento de contexto: «${esc(x.nombre)}».`)).concat(resp.length ? ['Valoración de las prácticas de gestión por la dirección de la empresa.'] : []);
    const limites = [];
    if (P.sinDoc) limites.push(`${esc(P.falta)}; el área no se ha podido evaluar y su valoración es 0.`);
    if (P.noAplica) limites.push(esc(P.exig.motivo));
    if (P.pendiente) limites.push(`${esc(P.falta)}; el área es recomendada para la empresa y no cuenta en la valoración global mientras no se entregue.`);
    if (falta.length) limites.push(`No se ha dispuesto de: ${falta.map((n) => esc(n.t.replace(/\.$/, '').replace(/^./, (ch) => ch.toLowerCase()))).join('; ')}.${P.con ? ' Las conclusiones se apoyan en el resto de la información.' : ' El documento no incluye cifras de esta área.'}`);
    else if (!P.con && !P.limite) limites.push('No se ha dispuesto de la información necesaria para cuantificar esta área; el documento no incluye sus cifras.');
    if (P.sinCalc.length) limites.push(`No se han podido calcular por falta de información: ${esc(P.sinCalc.join(', ').toLowerCase())}.`);
    if (P.limite) limites.push(esc(P.limite));
    if (!resp.length) limites.push('Las prácticas de gestión del área no se han valorado con la dirección; las recomendaciones se apoyan en las cifras.');
    else if (resp.length < d.preguntas.length) limites.push(`La dirección ha valorado ${resp.length} de las ${d.preguntas.length} prácticas de gestión consideradas.`);
    if (!objs.length) limites.push('La dirección no ha fijado objetivos cuantificados para esta área.');
    // El documento nombra siempre su asunto: barra, nombre del archivo, rótulo de portada y capítulo del libro
    const tipoI = 'Informe 360 · ' + titulo;
    const html = N.portada({ tipo: tipoI, kicker: tipoI + (P.ilustrativo ? ' · caso ilustrativo' : ''), titulo, subtitulo: d.pregunta, empresa: emp, sector: N.sectorTxt(), ambito: P.ids === null && N.noAplican().length ? `Empresa completa, salvo lo que no aplica a su sector: ${N.noAplican().join(', ')}` : titulo })
      + I.summary('Resumen ejecutivo', N.resumen(concl, M), stG)
      + situacion + (P.cruces.length && P.ids !== null ? I.section('Cruces de información', N.crucesHTML(P.cruces), 'Contraste de una fuente con otra. Si no se puede hacer, se indica qué documento falta.') : '') + gestion + objT
      + (P.con && P.conRiesgos ? I.section(N.titularRiesgos(P), N.riesgosYmejoras(P)) : '')
      + (PL.length ? I.section(`Recomendaciones: ${pl(PL.length, 'actuación', 'actuaciones')}, ${altas.length} de prioridad alta`, N.recomendaciones(PL), 'Ordenadas por plazo y prioridad. Cada una indica su fundamento, el impacto esperado, quién responde y cuándo.') : '')
      + ruta()
      + (c.notas ? I.section('Consideraciones de la dirección', `<p>${esc(c.notas).replace(/\n/g, '<br>')}</p>`) : '')
      + N.cierre({ riesgos: P.R.length, fuentes, limites, ilustrativo: P.ilustrativo, metodo: P.ids === null && P.metodoGlobal ? N.METODO + ' ' + P.metodoGlobal : undefined });
    const ordenados = altas.concat(PL.filter((x) => !altas.includes(x)));
    const abrir = A.consultorInf ? A.consultorInf.abrir : I.open;
    abrir({ titulo: tipoI, html, clave: 'est:' + m.id, ctx: {
      titulo, tipo: 'Informe 360', empresa: emp, sector: N.sectorTxt(),
      pasos: ordenados.slice(0, 10).map((x) => ({ q: x.accion, c: x.motivo, quien: x.resp, cuando: x.fecha || new Date(Date.now() + (x.plazo || 60) * 864e5).toISOString().slice(0, 10), s: x.impacto ? 'Impacto medido: ' + F.eur(x.impacto) + ' al año' : x.kpi && x.kpi !== '—' ? x.kpi : 'Actuación ejecutada y resultado comprobado' })),
      seguimiento: d.cadencia.map((r) => [r[0], r[1], r[2]]),
      datos: [['Valoración del área', nota === null ? '—' : nota + '/100'], ['Indicadores en nivel crítico', (P.eval || P.tiles).filter((t) => t.st === 'stop').map((t) => N.min(t.k)).join(', ') || 'Ninguno'], ['Prácticas de gestión', mzOk ? mz.score + '/100' : 'Por valorar con la dirección'], ['Información por obtener', falta.map((n) => n.t).join('; ') || 'Ninguna'], ['Riesgos identificados', String(P.R.length)], ['Recomendaciones', PL.length + ' (' + altas.length + ' de prioridad alta)'], ['Consideraciones de la dirección', c.notas ? c.notas.slice(0, 200) : '—']]
    } });
  }
})();
