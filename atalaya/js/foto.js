/* Atalaya 360° · La foto · pantalla (tablero general, primer módulo; y la vista de grupo)
   Tres cosas, por este orden: dónde está la empresa, por dónde empezar y qué hace falta que alguien conteste (una pregunta cada
   vez). El cálculo es js/foto-core.js: sin IA y con la prueba de cada cosa.
   En un grupo, la foto es del grupo entero; al entrar en una sociedad, solo lo suyo. Las respuestas y las fotos anteriores son del
   grupo y se guardan una vez, en su cabecera (clave «foto»). La empresa modelo no guarda nada en la cuenta.
   Los datos los trae js/foto-datos.js. A.foto.pintar(host) */
(function () {
  const A = window.Atalaya, F = A.foto, P = A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const EST = { stop: 'Rojo', warn: 'Ámbar', ok: 'Verde', nd: 'No se sabe' }, NOM = { familia: 'proteger a la familia', liquidez: 'la liquidez', rentabilidad: 'la rentabilidad', crecimiento: 'el crecimiento' };
  const fecha = (f) => (f ? new Date(f.length === 10 ? f + 'T12:00:00' : f).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  let X = null, R = null, sel = null, iq = 0, host = null, cambio = null, error = '';
  const guardar = async () => { if (X.modelo) { try { localStorage.setItem(F.LSK, JSON.stringify(X.g)); } catch (e) { /* sin sitio */ } return; } await P.saveDataOf('foto', X.dueno, X.g); };
  const calc = () => { R = F.construir(Object.assign({}, X.d, { respuestas: X.g.respuestas })); };

  const pruebaH = (h) => { const p = h.prueba || {}; if (!p.txt && !p.drive) return ''; const t = esc(p.txt || 'Documento') + (p.pagina ? `, pág. ${esc(p.pagina)}` : ''); return `<small class="ft-pr">${h.declarado ? '' : 'Prueba: '}${p.drive && !X.modelo ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(p.drive)}/view" target="_blank" rel="noopener">${t}</a>` : t}</small>`; };
  const hecho = (h) => `<li class="ft-h"><i class="pr-luz ${h.st}" role="img" aria-label="${EST[h.st]}"></i><div>${R.multi ? `<span class="vg-soc">${esc(h.socN)}</span> ` : ''}<b>${esc(F.corta(h))}</b>${h.declarado ? ' <span class="ft-dec">Declarado</span>' : ''}${h.d ? `<p>${esc(h.d)}</p>` : ''}${h.st !== 'ok' && h.hacer ? `<p><b class="ft-q">Qué hacer</b> ${esc(h.hacer)}</p>` : ''}${pruebaH(h)}</div></li>`;
  const pilar = (p) => {
    const top = p.hechos.find((h) => !h.menor && h.st === p.st), n = p.malos - 1;
    return `<button type="button" class="ft-p ${p.st}" data-pilar="${p.k}" aria-pressed="${sel === p.k}"><span class="ft-pc"><i class="pr-luz ${p.st}"></i>${EST[p.st]}${p.espera ? ' · espera' : ''}</span><b>${esc(p.n)}</b><small class="ft-pq">${esc(p.q)}</small><span class="ft-pt">${p.st === 'nd' ? esc(p.motivo) : top ? `${R.multi ? `<strong>${esc(top.socN)}.</strong> ` : ''}${esc(F.corta(top))}` : ''}</span><small>${p.espera ? 'Primero hay que poder pagar.' : p.st === 'nd' ? '' : n > 0 ? `Y ${pl(n, 'punto más', 'puntos más')}` : p.malos ? '' : 'Sin puntos en rojo ni en ámbar'}</small></button>`;
  };
  const pregunta = () => {
    const Q = R.preguntas; if (!Q.length) return `<div class="ft-c"><div class="eyebrow">Lo que hace falta saber</div><p style="margin:0">No queda ninguna pregunta. ${R.faltan ? `Quedan <a href="mapa.html#faltan">${pl(R.faltan, 'documento', 'documentos')}</a> por entregar.` : ''}</p></div>`;
    iq = ((iq % Q.length) + Q.length) % Q.length; const q = Q[iq], a = X.g.respuestas[q.id] || {};
    return `<form class="ft-c" id="ftPreg" data-q="${esc(q.id)}"><div class="row"><div class="eyebrow">Necesitamos saber</div><span class="spacer"></span><small class="muted">${iq + 1} de ${Q.length}</small></div>
      <b class="ft-qt">${esc(q.t)}</b><p class="small" style="margin:0">${esc(q.porque)}</p><p class="small muted" style="margin:0">Suele saberlo: ${esc(q.quien)}.${q.href ? ` <a href="${esc(q.href)}">Ver la lista</a>` : ''}</p>
      ${q.tipo === 'opciones' ? `<div class="ft-op" role="radiogroup" aria-label="Respuesta">${q.op.map((o) => `<label><input type="radio" name="v" value="${esc(o)}" ${a.v === o ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>${q.detalle ? `<input class="input" name="txt" maxlength="600" value="${esc(a.txt || '')}" placeholder="${esc(q.detalle)} (opcional)" aria-label="${esc(q.detalle)}">` : ''}`
        : q.tipo === 'importe' ? `<label class="small">Importe en euros<input class="input" name="v" inputmode="decimal" value="${esc(a.v && a.v !== 'No lo sé' ? a.v : '')}" placeholder="Por ejemplo: 85.000"></label>` : `<textarea class="input" name="v" rows="3" maxlength="1200" placeholder="${esc(q.ej || '')}" aria-label="Respuesta">${esc(a.v && a.v !== 'No lo sé' ? a.v : '')}</textarea>`}
      <p class="small" role="alert" style="color:var(--stop);margin:0">${esc(error)}</p>
      <div class="row"><button class="btn solid" type="submit">Guardar</button>${q.tipo === 'opciones' ? '' : '<button class="btn ghost" type="button" data-nose>No lo sé</button>'}${Q.length > 1 ? '<button class="btn ghost" type="button" data-otra>Otra pregunta</button>' : ''}</div></form>`;
  };
  const titular = () => {
    const rojos = R.pilares.filter((p) => p.st === 'stop' && !p.espera), amb = R.pilares.filter((p) => p.st === 'warn' && !p.espera), nd = R.pilares.filter((p) => p.st === 'nd'), j = (l) => l.map((p) => (p.k === 'familia' ? 'la protección de la familia' : NOM[p.k])).join(l.length > 2 ? ', ' : ' y ').replace(/, ([^,]*)$/, ' y $1');
    if (R.vacia) return ['Todavía no hay foto', 'Hacen falta las cuentas de la empresa o su mapa societario.'];
    if (rojos.length) return [`Lo primero, ${NOM[rojos[0].k]}`, `En rojo: ${j(rojos)}.${amb.length ? ` En ámbar: ${j(amb)}.` : ''}`];
    if (amb.length) return [`Hay que vigilar ${j(amb.slice(0, 1))}`, `Nada en rojo con lo que se sabe hoy.${nd.length ? ` No se sabe todavía cómo está ${j(nd)}.` : ''}`];
    return nd.length ? ['Bien en lo que se sabe', `No se sabe todavía cómo está ${j(nd)}.`] : ['La empresa se sostiene', 'Los cuatro pilares están en verde.'];
  };
  const cambios = () => {
    if (!cambio) return ''; const L = [['nuevos', 'Nuevo'], ['peor', 'A peor'], ['mejor', 'A mejor']].flatMap(([k, t]) => cambio[k].slice(0, 4).map((h) => `<li><i class="pr-luz ${h.st}"></i><span><b>${t}:</b> ${R.multi ? esc(h.socN) + '. ' : ''}${esc(F.corta(h))}</span></li>`));
    return `<section class="glass pad stack" id="ftCambios"><div class="eyebrow">Qué ha cambiado desde el ${esc(fecha(cambio.desde))}</div>${L.length || cambio.fuera ? `<ul class="ft-l">${L.join('')}${cambio.fuera ? `<li><i class="pr-luz ok"></i><span>${pl(cambio.fuera, 'punto ya no está', 'puntos ya no están')}: se ha resuelto o ha cambiado su dato.</span></li>` : ''}</ul>` : '<p style="margin:0">Nada: los mismos puntos y en el mismo estado.</p>'}</section>`;
  };
  // De qué sector es y qué se está mirando: el grupo entero o una sociedad
  const sectorDe = (v) => (v && A.SECTORS && A.SECTORS[v] ? A.SECTORS[v].nombre : v || '');
  const ficha = () => {
    const e = X.act || {}, ss = X.d.sociedades.filter((s) => !s.fuera_grupo && !s.apartado), una = X.d.solo ? ss.find((s) => s.id === X.d.solo) : null, cab = P.empresas.lista().find((x) => x.id === X.dueno) || e, l = una ? [una] : ss, sec = [...new Set((una ? [una.sector] : [cab.sector].concat(l.map((s) => s.sector))).map(sectorDe).filter(Boolean))], act = una ? una.actividad : cab.actividad, dentro = F.dentro(e);
    return `<p class="ft-sec">Sector: <b>${esc(sec.join(' y ') || 'sin indicar')}</b>${act ? ` · ${esc(act)}` : ''}${sec.length || X.modelo ? '' : ' <button type="button" class="btn small" id="ftSector">Indicar el sector</button>'}</p>${ss.length > 1 ? `<div class="ft-ver" role="group" aria-label="Qué se mira">${dentro ? `<button type="button" class="chip" data-solo="${X.d.solo ? '' : esc((ss.find((s) => s.emp === e.id) || {}).id || '')}">${X.d.solo ? 'Ver todo el grupo' : 'Ver solo esta sociedad'}</button>` : [{ id: '', n: `Todo el grupo (${ss.length})` }].concat(ss.map((s) => ({ id: s.id, n: s.corto || s.nombre }))).map((s) => `<button type="button" class="chip" aria-pressed="${(X.d.solo || '') === s.id}" data-solo="${esc(s.id)}">${esc(s.n)}</button>`).join('')}</div>` : ''}`;
  };
  const conjunto = () => {
    if (!R.multi || !A.conjunto) return ''; const S = R.sociedades.filter((s) => R.series[s.id]).map((s) => ({ id: s.id, n: s.n, serie: R.series[s.id] })), c = A.conjunto.cifras(S); if (c.sinDatos) return '';
    const sd = (v) => (v == null ? 'Sin dato' : esc(F.eur(v))), de = (u) => (u.deudaCP == null || u.deudaLP == null ? null : u.deudaCP + u.deudaLP);
    return `<section class="glass pad stack" id="ftConj"><div class="eyebrow">Las sociedades, juntas y una a una</div><div class="table-wrap"><table class="ft-tab"><thead><tr><th>Sociedad</th><th>Ventas</th><th>Resultado</th><th>En bancos</th><th>Deuda</th></tr></thead><tbody><tr class="ft-suma"><td><b>${c.n === 1 ? esc(c.socs[0]) : `Las ${c.n} juntas`}</b> <small>${c.anio}</small></td>${[c.ventas, c.resultado, c.caja, c.deuda].map((v, i) => `<td><b>${i === 3 && v == null && c.deudaDe ? `${esc(F.eur(c.deudaDe.v))}<br><small>sin ${esc(c.deudaDe.sin.join(', '))}</small>` : sd(v)}</b></td>`).join('')}</tr>${c.n === 1 && S.length === 1 ? '' : S.map((s) => { const u = s.serie[s.serie.length - 1]; return `<tr><td>${esc(s.n)} <small>${u.anio}</small></td>${[u.ventas, u.resultado, u.caja, de(u)].map((v) => `<td>${sd(v)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><small class="muted">Es una suma: no quita lo que se venden o se deben entre ellas.${R.sinCuentas.length ? ` Sin cuentas todavía: ${esc(R.sinCuentas.join(', '))}.` : ''}${c.otras.length ? ` De otro año y fuera de la suma: ${esc(c.otras.join(', '))}.` : ''}</small></section>`;
  };
  function dibujar() {
    const [t, s] = titular(), p = R.pilares.find((x) => x.k === sel), con = R.sociedades.filter((x) => x.anio), anios = [...new Set(con.map((x) => x.anio))].sort(), serios = p.hechos.filter((h) => !h.menor), men = p.hechos.filter((h) => h.menor), P1 = R.primero.slice(0, 3);
    host.innerHTML = `<section class="glass pad stack ft"><div class="eyebrow">La foto${X.nombre ? ' · ' + esc(X.nombre) : ''}</div><h1 class="tb-h1" style="margin:0">${esc(t)}</h1><p style="margin:0">${esc(s)}</p>${ficha()}
        <p class="small muted" style="margin:0">${con.length ? `${R.multi ? `Con las cuentas de ${con.length} de ${R.sociedades.length} sociedades` : 'Con las cuentas'} (${anios.length > 1 ? `${anios[0]} a ${anios[anios.length - 1]}` : anios[0]})` : 'Sin cuentas todavía'}${X.modelo ? '. Datos ficticios' : ''}. Cada punto lleva su prueba; lo que no se sabe se pregunta.</p>${X.sinDoc.length ? `<p class="alert warn small" id="ftSinDoc" style="margin:0"><b>Hay cuentas sin su documento y no se usan:</b> ${X.sinDoc.map((x) => `${esc(x.n)} (${x.anios.join(', ')})`).join(' · ')}. Vuelva a subirlas desde el archivo o al mapa societario. <a href="estrategia.html#origen">Subir las cuentas</a></p>` : ''}
        ${R.vacia ? '<div class="row"><a class="btn solid" href="estrategia.html#origen">Subir las cuentas</a><a class="btn ghost" href="mapa.html">Abrir el mapa societario</a></div>' : `<div class="ft-ps">${R.pilares.map(pilar).join('')}</div>`}</section>
      ${R.vacia ? '' : `<section class="glass pad ft-2"><div class="ft-c"><div class="eyebrow">Por dónde empezar</div>${P1.length ? `<ol class="ft-pri">${P1.map((h) => `<li><b>${R.multi ? esc(h.socN) + '. ' : ''}${esc(F.corta(h))}</b><p>${esc(h.hacer)}</p>${pruebaH(h)}</li>`).join('')}</ol>` : '<p style="margin:0">No hay nada urgente con lo que se sabe hoy.</p>'}</div>${pregunta()}</section>
      <section class="glass pad stack" id="ftDet"><div class="row"><h2 style="margin:0">${esc(p.n)}</h2><span class="spacer"></span><small class="muted">${esc(p.q)}</small></div>
        ${p.espera ? '<p class="alert warn small" style="margin:0">Con la liquidez en rojo, crecer espera: comprar o contratar más antes de poder pagar agrava el problema.</p>' : ''}
        ${serios.length ? `<ul class="ft-l">${serios.slice(0, 6).map(hecho).join('')}</ul>${serios.length > 6 ? `<details><summary>Ver ${pl(serios.length - 6, 'punto más', 'puntos más')}</summary><ul class="ft-l">${serios.slice(6).map(hecho).join('')}</ul></details>` : ''}` : `<p style="margin:0">${esc(p.nd)}</p>`}
        ${men.length ? `<details><summary>${pl(men.length, 'punto menor', 'puntos menores')}</summary><ul class="ft-l">${men.map(hecho).join('')}</ul></details>` : ''}
        ${p.sin.length && serios.length ? `<p class="small muted" style="margin:0">No se sabe de ${esc(p.sin.slice(0, 8).join(', '))}${p.sin.length > 8 ? ` y ${p.sin.length - 8} más` : ''}: faltan sus cuentas o no dan para medirlo.</p>` : ''}</section>`}
      ${conjunto()}${cambios()}
      ${R.contestadas.length ? `<section class="glass pad stack" id="ftResp"><div class="eyebrow">Lo que ya se ha contestado</div><ul class="ft-l">${R.contestadas.map((q) => { const a = X.g.respuestas[q.id]; return `<li><span><b>${esc(q.t)}</b><p>${esc(a.v)}${q.tipo === 'importe' ? ' €' : ''}${a.txt ? '. ' + esc(a.txt) : ''}</p><small class="muted">${esc(a.quien || '')}, ${esc(fecha(a.fecha))}. Es una declaración: no sustituye al documento. <button class="btn ghost small" type="button" data-borra="${esc(q.id)}">Cambiar</button></small></span></li>`; }).join('')}</ul></section>` : ''}`;
    host.querySelectorAll('[data-solo]').forEach((b) => (b.onclick = () => { X.d.solo = b.dataset.solo || null; cambio = null; iq = 0; calc(); const q = R.pilares.find((z) => z.st === 'stop') || R.pilares.find((z) => z.st === 'warn') || R.pilares[0]; sel = q.k; dibujar(); const y = host.querySelector('.ft-ver button'); if (y) y.focus({ preventScroll: true }); }));
    const fs = host.querySelector('#ftSector'); if (fs) fs.onclick = async () => { const e = P.empresas.lista().find((z) => z.id === (F.dentro(X.act) && X.d.solo ? X.act.id : X.dueno)); if (e && await P.fichaEmpresa(e)) F.pintar(host); };
    host.querySelectorAll('[data-pilar]').forEach((b) => (b.onclick = () => { sel = b.dataset.pilar; dibujar(); const y = host.querySelector(`[data-pilar="${sel}"]`); if (y) y.focus({ preventScroll: true }); if (innerWidth < 760) host.querySelector('#ftDet').scrollIntoView({ behavior: 'smooth' }); }));
    host.querySelectorAll('[data-borra]').forEach((b) => (b.onclick = async () => { const id = b.dataset.borra; delete X.g.respuestas[id]; await guardar(); calc(); iq = Math.max(0, R.preguntas.findIndex((q) => q.id === id)); dibujar(); const f = host.querySelector('#ftPreg'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
    const f = host.querySelector('#ftPreg'); if (!f) return;
    const pon = async (v, txt) => {
      const q = R.preguntas.find((x) => x.id === f.dataset.q); f.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      X.g.respuestas[q.id] = { v, txt: txt || '', quien: (P.user && (P.user.nombre || P.user.email)) || '', fecha: new Date().toISOString() }; error = '';
      await guardar(); const antes = iq; calc(); iq = v === 'No lo sé' ? Math.min(antes, Math.max(0, R.preguntas.length - 1)) : antes; dibujar(); const n = host.querySelector('#ftPreg .ft-qt'); if (n) { n.tabIndex = -1; n.focus({ preventScroll: true }); }
    };
    f.onsubmit = (e) => { e.preventDefault(); const q = R.preguntas.find((x) => x.id === f.dataset.q), r = q.tipo === 'opciones' ? (f.querySelector('[name=v]:checked') || {}).value || '' : f.v.value.trim(), t = f.txt ? f.txt.value.trim() : ''; if (!r) { error = 'Escriba o elija una respuesta.'; dibujar(); return; } if (q.tipo === 'importe') { const n = +r.replace(/[€\s.]/g, '').replace(',', '.'); if (!isFinite(n)) { error = 'Escriba solo el importe, por ejemplo 85.000.'; dibujar(); return; } pon(Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')); return; } pon(r, t); };
    const ns = f.querySelector('[data-nose]'); if (ns) ns.onclick = () => pon('No lo sé'); const o = f.querySelector('[data-otra]'); if (o) o.onclick = () => { iq++; error = ''; dibujar(); };
  }
  F.pintar = async (h) => {
    host = h; host.innerHTML = '<p class="muted">Preparando la foto…</p>';
    try { X = await F.leer(null, { conjunto: true }); const e = X.act || {}; if (F.dentro(e)) X.d.solo = (X.d.sociedades.find((s) => s.emp === e.id) || { id: 'ninguna' }).id; } catch (e) { console.error(e); host.innerHTML = '<section class="glass pad stack"><p style="margin:0">No se han podido leer los datos. No se ha cambiado nada.</p><div class="row"><button class="btn solid" type="button">Volver a intentarlo</button></div></section>'; host.querySelector('button').onclick = () => F.pintar(h); return; }
    calc(); iq = 0; const pr = R.pilares.find((p) => p.st === 'stop') || R.pilares.find((p) => p.st === 'warn') || R.pilares[0]; sel = pr.k;
    // Una foto por día del conjunto (no la de una sociedad suelta de un grupo), para decir qué ha cambiado desde la anterior
    const entera = !X.d.solo, ant = entera ? (X.g.fotos || []).filter((x) => x.f < hoy() && x.v === F.VER).pop() : null; cambio = ant ? F.cambios(R, ant) : null;
    dibujar();
    if (entera && !R.vacia && !X.modelo) { const m = F.resumen(R), u = (X.g.fotos || []).find((x) => x.f === hoy()); if (!u || JSON.stringify(u.m) !== JSON.stringify(m)) { X.g.fotos = (X.g.fotos || []).filter((x) => x.f !== hoy()).concat({ f: hoy(), v: F.VER, m }).slice(-12); guardar().catch((e) => console.error(e)); } }
  };
  F.actual = () => R;
})();
