/* Atalaya 360° · Poner al día (pantalla): el mismo botón en todas las carpetas
   Enseña lo que esta carpeta puede traer de las demás (js/puesta-core.js), pregunta cuando dos datos no coinciden, guarda solo
   lo marcado y hace la foto de la carpeta con su fecha. La última puesta al día se puede deshacer.
   A.puesta.abrir({ mundo, modulo, nombre }) — lo llaman el archivador (js/archivador.js) y el mapa societario. */
(function () {
  const A = window.Atalaya, P = A.platform, X = (A.puesta = A.puesta || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const CLAVE = { sim: ['simulador', 'atalaya.v1'], est: ['estrategia', 'atalaya.estrategia.v1'], per: ['personas', 'atalaya.personas.v1'], agenda: ['agenda', 'atalaya.agenda.v1'], iv: ['intervencion', 'atalaya.intervencion.v1'] };
  const N10 = (n) => String((n / 10).toFixed(1)).replace('.', ','), fechaT = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  const emp = () => (P.empresaId ? P.empresaId() : 'principal'), KD = () => 'atalaya.puesta.deshacer.' + ((P.user && P.user.id) || 'anon') + '.' + emp();
  let dlg = null, ctx = null, D = null, L = [], ocupado = false;

  /* ---------- Piezas de Atalaya que ya hacen cada cosa: se cargan si la página no las tiene ---------- */
  const piezas = async () => {
    if (!A.calculo || !A.calculo.script) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'js/calculo-mundos.js'; s.onload = ok; s.onerror = () => ko(new Error('Sin js/calculo-mundos.js')); document.head.appendChild(s); });
    const sc = A.calculo.script, falta = [[!A.nota, 'js/nota.js'], [!A.SECTORS, 'js/sectors.js'], [!A.defaultState, 'js/engine.js'], [!A.fmt, 'js/content.js'], [!A.fin, 'js/financials.js'], [!(A.rumbo && A.rumbo.deMapa), 'js/rumbo-core.js'], [!(A.mesa && A.mesa.fusionar), 'js/mesa-comun.js'], [!(A.ecosistema && A.ecosistema.fotos), 'js/ecosistema-core.js'], [!X.lineas, 'js/puesta-core.js']];
    for (const [f, src] of falta) if (f) await sc(src);
    return { fin: A.fin, deMapa: A.rumbo.deMapa, simVacio: A.simVacio, esEjemplo: A.simEsEjemplo, planEjemplo: A.nota.planEjemplo, accEjemplo: A.nota.accEjemplo, mesa: A.mesa, hoy: hoy(), uid: (p) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5) };
  };
  const abierto = (k) => { const m = A.catalogo.mundos().find((x) => x.k === k); return !!m && !m.lock; };
  const leer = async () => {
    const d = { ficha: (P.empresas && P.empresas.activa && P.empresas.activa()) || {}, mapa: null }; d.sociedad = d.ficha.sociedadMapa || null;
    const de = async (k, w) => { if (!abierto(w)) return undefined; const v = await P.loadData(CLAVE[k][0]); return v == null ? null : JSON.parse(JSON.stringify(v)); };
    [d.sim, d.est, d.per, d.iv] = await Promise.all([de('sim', 'sim'), de('est', 'est'), de('per', 'per'), de('iv', 'iv')]);
    d.agenda = abierto('mesa') ? JSON.parse(JSON.stringify(await A.mesa.cargar())) : null;
    if (abierto('mapa') && P.mode === 'server' && emp() !== 'modelo') try { const una = async (c) => { const r = await fetch(`/api/mapa/${encodeURIComponent(emp())}/c/${c}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); return Object.values((await r.json()).docs || {}); }; const [sociedades, cuentas] = await Promise.all([una('sociedades'), una('cuentas')]); d.mapa = { sociedades, cuentas }; } catch (e) { d.mapa = null; }
    return d;
  };
  // Lo que se está escribiendo en la página se guarda solo al cabo de un momento: se espera a que esté guardado antes de leer
  const asentar = () => new Promise((r) => setTimeout(r, 1700));

  /* ---------- Foto de la carpeta ---------- */
  const claveFoto = () => ctx.mundo + '.' + ctx.modulo;
  const fotoDe = (r) => {
    const E = A.ecosistema, nk = { sim: 'simulador', est: 'estrategia', per: 'personas', mesa: 'mesa' }[ctx.mundo], m = nk && r && r.mundos[nk]; if (!m || m.nota == null) return null;
    const n = E.fotos(r, A.nota.puntuar, A.nota.evaluacion)[claveFoto()], pend = (m.puntos || []).filter((x) => x.zona === ctx.modulo && (x.st === 'stop' || x.st === 'warn')).map((x) => x.t);
    return n == null ? null : { f: hoy(), n, pend: pend.length, p: pend.slice(0, 5) };
  };

  const cerrar = () => { if (dlg && !ocupado) dlg.close(); };
  const marco = (cuerpo) => {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'cr-dlg pd-dlg'; dlg.setAttribute('aria-labelledby', 'pdTit'); document.body.appendChild(dlg); dlg.addEventListener('cancel', (e) => { if (ocupado) e.preventDefault(); }); }
    dlg.innerHTML = `<button class="icon-btn cr-x" type="button" data-x aria-label="Cerrar">×</button><h2 class="cr-h" id="pdTit">Poner al día · ${esc(ctx.nombre)}</h2><div class="stack" id="pdCuerpo">${cuerpo}</div>`;
    dlg.querySelector('[data-x]').onclick = cerrar; if (!dlg.open) dlg.showModal();
  };
  // Lo de otros mundos va plegado: nunca sale marcado, para no traer nada que no se haya visto
  const fila = (l, sin) => l.st === 'falta'
    ? `<li class="pd-l"><label><input type="checkbox" data-l="${esc(l.id)}"${sin ? '' : ' checked'}><span><b>${esc(l.t)}</b><span>${esc(l.viene)}</span><small>De ${esc(l.de)}${l.nota ? '. ' + esc(l.nota) : ''}</small></span></label></li>`
    : `<li class="pd-l dif"><fieldset data-d="${esc(l.id)}"><legend>${esc(l.t)}</legend><label><input type="radio" name="pd-${esc(l.id)}" value="" checked><span>${esc(l.hay)}<small>Lo que hay ahora</small></span></label><label><input type="radio" name="pd-${esc(l.id)}" value="1"><span>${esc(l.viene)}<small>${esc(l.de)}</small></span></label>${l.nota ? `<p class="small muted">${esc(l.nota)}</p>` : ''}</fieldset></li>`;
  const bloque = (t, l, sin) => { const f = l.filter((x) => x.st === 'falta'), d = l.filter((x) => x.st === 'distinto'); return !f.length && !d.length ? '' : `<section class="pd-b">${t ? `<h3>${esc(t)}</h3>` : ''}${f.length ? `<p class="small muted">Falta aquí y ya se sabe en otra carpeta:</p><ul>${f.map((x) => fila(x, sin)).join('')}</ul>` : ''}${d.length ? `<p class="small muted">No coinciden. Elija cuál vale; si no toca nada, se queda lo que hay:</p><ul>${d.map((x) => fila(x)).join('')}</ul>` : ''}</section>`; };
  const pintar = (aviso) => {
    const R = X.repartir(L, ctx.mundo, ctx.modulo), act = L.filter((x) => x.st !== 'igual'), ig = R.aqui.filter((x) => x.st === 'igual').length, nada = !R.aqui.some((x) => x.st !== 'igual');
    const fotos = A.nota.fotos ? A.nota.fotos(claveFoto()) : [], u = fotos[fotos.length - 1], ahora = fotoDe(ctx.nota), soc = D.mapa && X.sociedadDe(D), con = D.mapa ? X.sociedadesConCuentas(D) : [];
    let des = null; try { des = JSON.parse(localStorage.getItem(KD())); } catch (e) { des = null; }
    marco(`${aviso ? `<div class="alert ok small" role="status">${esc(aviso)}</div>` : ''}
      ${nada ? `<p id="pdNada">${ig ? `Al día: ${pl(ig, 'dato coincide', 'datos coinciden')} con las demás carpetas.` : R.aqui.length || !act.length ? 'Las demás carpetas no tienen nada nuevo que traer aquí.' : 'Esta carpeta no recibe datos de las demás. Más abajo está lo que falta en otras.'}</p>` : ''}
      ${bloque('', R.aqui)}${bloque('También en este mundo', R.mundo)}
      ${R.resto.some((x) => x.st !== 'igual') ? `<details id="pdResto"><summary>En otros mundos (${R.resto.filter((x) => x.st !== 'igual').length})</summary>${bloque('', R.resto, true)}</details>` : ''}
      ${con.length && !soc ? `<label class="pd-soc">Ninguna sociedad del mapa societario se llama como esta empresa. ¿De cuál son sus cuentas?<select id="pdSoc"><option value="">Elegir sociedad…</option>${con.map((s) => `<option value="${esc(s.id)}">${esc(s.nombre)}</option>`).join('')}</select></label>` : ''}
      ${soc && D.sociedad ? `<p class="small muted">Cuentas oficiales de ${esc(soc.nombre)} <button class="btn ghost small" type="button" id="pdOtra">Elegir otra</button></p>` : ''}
      <section class="pd-foto"><h3>Foto de esta carpeta</h3><p>${ahora ? `Ahora: <b>${N10(ahora.n)}</b> sobre 10, ${ahora.pend ? pl(ahora.pend, 'punto pendiente', 'puntos pendientes') : 'nada pendiente'}.` : 'Esta carpeta todavía no tiene una nota que fotografiar.'}${u ? ` Última foto, el ${esc(fechaT(u.f))}: <b>${N10(u.n)}</b>.` : ''}</p></section>
      <div class="row"><button class="btn solid" type="button" id="pdOk">${act.length ? 'Poner al día' : 'Guardar la foto'}</button>${des ? `<button class="btn" type="button" id="pdDes">Deshacer la del ${esc(fechaT(des.f))}</button>` : ''}<span class="small muted">No usa IA.</span></div>`);
    if (!act.length && !ahora) dlg.querySelector('#pdOk').hidden = true;
    dlg.querySelector('#pdOk').onclick = guardar;
    const bd = dlg.querySelector('#pdDes'); if (bd) bd.onclick = deshacer;
    const vincular = async (id) => { await P.empresas.editar(D.ficha.id || emp(), { sociedadMapa: id }); D.ficha = (P.empresas.activa && P.empresas.activa()) || D.ficha; D.sociedad = id; L = X.lineas(D, ctx.H); pintar(); };
    const s = dlg.querySelector('#pdSoc'); if (s) s.onchange = () => { if (s.value) vincular(s.value); };
    const o = dlg.querySelector('#pdOtra'); if (o) o.onclick = () => vincular(null);
  };
  const escribir = async (k, v) => { const [c, ls] = CLAVE[k]; if (emp() !== 'modelo') try { localStorage.setItem(P.k ? P.k(ls) : ls, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } await P.saveData(c, v); };
  const recargar = (t) => { try { sessionStorage.setItem('atalaya.puesta.hecha', JSON.stringify({ c: claveFoto(), t })); } catch (e) { /* nada */ } location.reload(); };
  const guardar = async () => {
    const el = L.filter((l) => { if (l.st === 'falta') { const i = dlg.querySelector(`[data-l="${CSS.escape(l.id)}"]`); return i && i.checked; } if (l.st === 'distinto') { const r = dlg.querySelector(`[data-d="${CSS.escape(l.id)}"] input[value="1"]`); return r && r.checked; } return false; });
    const b = dlg.querySelector('#pdOk'); b.disabled = true; b.textContent = 'Guardando…'; ocupado = true;
    try {
      if (!el.length) { const f = fotoDe(ctx.nota); if (f) A.nota.guardarFoto(claveFoto(), f); ocupado = false; pintar(f ? 'Foto guardada.' : 'No había nada marcado: no ha cambiado nada.'); return; }
      const antes = JSON.parse(JSON.stringify({ sim: D.sim ?? null, est: D.est ?? null, per: D.per ?? null, agenda: D.agenda ?? null, iv: D.iv ?? null })), toca = X.aplicar(el, D);
      // Copia para deshacer: solo de lo que cambia. Si no cabe en este navegador, no se guarda nada y se dice
      try { localStorage.setItem(KD(), JSON.stringify({ f: hoy(), d: Object.fromEntries(toca.map((k) => [k, antes[k]])), g: Object.fromEntries(toca.map((k) => [k, A.calculo.firma(D[k])])) })); } catch (e) { localStorage.removeItem(KD()); if (!confirm('En este navegador no cabe la copia para deshacer. ¿Seguir de todas formas?')) { ocupado = false; D = await leer(); L = X.lineas(D, ctx.H); pintar(); return; } }
      for (const k of toca) await escribir(k, D[k]);
      const r = await A.nota.calcular(), f = fotoDe(r); if (f) A.nota.guardarFoto(claveFoto(), f);
      await new Promise((ok) => setTimeout(ok, 600)); recargar(`Al día: ${pl(el.length, 'dato traído', 'datos traídos')} de las demás carpetas${f ? ' y foto guardada' : ''}.`);
    } catch (e) { console.error(e); ocupado = false; b.disabled = false; b.textContent = 'Poner al día'; dlg.querySelector('#pdCuerpo').insertAdjacentHTML('afterbegin', '<div class="alert stop small" role="alert">No se ha podido guardar. Compruebe la conexión e inténtelo de nuevo.</div>'); }
  };
  const deshacer = async () => {
    let des = null; try { des = JSON.parse(localStorage.getItem(KD())); } catch (e) { des = null; } if (!des) return;
    const cambiado = Object.keys(des.d).some((k) => A.calculo.firma(D[k]) !== (des.g || {})[k]);
    if (!confirm(cambiado ? 'Desde entonces ha cambiado datos. Si deshace, también se pierden esos cambios. ¿Deshacer?' : '¿Dejar los datos como estaban antes de esa puesta al día?')) return;
    ocupado = true; for (const k of Object.keys(des.d)) await escribir(k, des.d[k]); localStorage.removeItem(KD()); await new Promise((ok) => setTimeout(ok, 600)); recargar('Deshecho: los datos vuelven a estar como antes.');
  };
  X.abrir = async (c) => {
    if (A.vistaGrupo && A.vistaGrupo.activa()) { A.platform.toast('Poner al día se hace sociedad a sociedad: elija una arriba. La carpeta y el mapa del grupo están en su cabecera.', 7000); return; }
    ctx = Object.assign({}, c); ocupado = false; marco('<p role="status">Mirando qué saben las demás carpetas…</p>');
    try { await asentar(); ctx.H = await piezas(); D = await leer(); L = X.lineas(D, ctx.H); ctx.nota = await A.nota.calcular(); if (dlg.open) pintar(); }
    catch (e) { console.error(e); marco('<p role="alert">No se han podido leer los datos de las demás carpetas. Compruebe la conexión e inténtelo de nuevo.</p>'); }
  };
})();
