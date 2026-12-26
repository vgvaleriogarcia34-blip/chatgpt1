/* Atalaya · Personas y equipos · Limpieza de lo que no son personas
   Versiones anteriores tomaron listas de proyectos o de inmuebles por plantillas. Aquí se avisa, se enseña qué se quitaría y,
   solo si la persona lo confirma, se quita de los tres sitios donde entró: Personas y equipos, el sistema estratégico (áreas,
   gestor de tiempos y organigrama generado) y la plantilla del simulador. Se puede deshacer hasta salir de la página.
   La lista de origen se marca como no leída: al actualizar desde la carpeta se vuelve a leer y entra como proyectos. */
(function () {
  const A = window.Atalaya, R = A.personas, Q = A.quienEs;
  if (!R || !Q) return;
  const { $, $$, esc } = R, P = () => A.platform;
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const nk = (s) => String(s || '').trim().toLowerCase();
  const grupo = () => !!(A.vistaGrupo && A.vistaGrupo.activa());
  let antes = null, quitadas = 0;

  /* Cálculo puro sobre los tres datos: devuelve copias ya limpias y lo que ha cambiado (se prueba sin navegador) */
  R.limpiar = (d, ids) => {
    const c = (x) => (x == null ? x : JSON.parse(JSON.stringify(x))), per = c(d.per), est = c(d.est), sim = c(d.sim), fuera = new Set(ids), out = { personas: 0, puestos: 0, areas: 0, plantilla: null };
    const idas = per.personas.filter((p) => fuera.has(p.id)), nombres = new Set(idas.map((p) => nk(p.nombre))), total = per.personas.length;
    per.personas = per.personas.filter((p) => !fuera.has(p.id)); out.personas = idas.length;
    per.personas.forEach((p) => { if (fuera.has(p.responsable)) p.responsable = ''; });
    (per.equipos || []).forEach((q) => { q.miembros = (q.miembros || []).filter((m) => !fuera.has(m)); });
    // Los puestos que solo ocupaban esas filas y en los que nadie ha escrito nada («Vivienda», «Local»)
    const usados = new Set(per.personas.map((p) => p.puestoId).filter(Boolean)), suyos = new Set(idas.map((p) => p.puestoId).filter(Boolean)), nomPu = new Set();
    per.puestos = (per.puestos || []).filter((q) => { if (fuera.has(q.sucesor)) q.sucesor = ''; const vacio = !q.mision && !q.disc && !(q.roles || []).length && !q.critico && !(q.funciones || []).length; if (!suyos.has(q.id) || usados.has(q.id) || !vacio) return true; nomPu.add(nk(q.nombre)); out.puestos++; return false; });
    if (est) {
      const quedan = new Set(per.personas.map((p) => nk(p.area)).concat(per.puestos.map((q) => nk(q.nombre)), per.puestos.map((q) => nk(q.area)))), suyas = new Set(idas.map((p) => nk(p.area)).concat([...nomPu]).filter(Boolean));
      if (est.personas && Array.isArray(est.personas.areas)) { const n = est.personas.areas.length; est.personas.areas = est.personas.areas.filter((a) => !(suyas.has(nk(a.area)) && !quedan.has(nk(a.area)))); out.areas = n - est.personas.areas.length;
        // El organigrama que se dibujó solo a partir de esas áreas (sin nombres puestos a mano)
        const og = est.personas.organigrama; if (out.areas && og && !(og.nodos || []).some((x) => x.persona && !/^\d+ persona/.test(x.persona))) delete est.personas.organigrama; }
      if (est.tiempos && Array.isArray(est.tiempos.personas)) { const conHoras = new Set((est.tiempos.registros || []).map((r) => nk(r.persona))); est.tiempos.personas = est.tiempos.personas.filter((p) => !nombres.has(nk(p.nombre)) || conHoras.has(nk(p.nombre))); }
      if (est.origen) { out.archivos = (est.origen.archivos || []).filter((a) => a && (a.cargas || []).some((x) => x.tipo === 'plantilla')).map((a) => a.archivo).filter(Boolean); if (est.origen.cargado) delete est.origen.cargado.plantilla; }
    }
    // La plantilla del simulador salió de contar esas filas: se cambia solo si es ese recuento
    if (sim && sim.empresa) { const n = +sim.empresa.plantilla || 0; if (n && (n === total || n === idas.length)) { sim.empresa.plantilla = per.personas.length; out.plantilla = { de: n, a: per.personas.length }; if (sim.dados) delete sim.dados['empresa.plantilla']; } }
    return { per, est, sim, out };
  };

  const guardar = async (d) => { const p = P(); R.state = Object.assign(R.vacio(), d.per); R.save(); if (!p) return; await p.saveData('personas', R.state); if (d.est) await p.saveData('estrategia', d.est); if (d.sim) await p.saveData('simulador', d.sim); };
  const releer = async (ids) => { const p = P(); if (!ids || !ids.length || !p || p.mode !== 'server' || !p.api) return; const docs = {}; ids.forEach((id) => { docs['archivos/' + id] = null; }); try { await p.api(`/mapa/${encodeURIComponent(p.empresaId())}/lote`, { method: 'POST', body: JSON.stringify({ docs }) }); } catch (e) { /* se puede volver a leer a mano */ } };
  const quitar = async (ids) => {
    const p = P(), est = p ? await p.loadData('estrategia') : null, sim = p ? await p.loadData('simulador') : null;
    antes = JSON.parse(JSON.stringify({ per: R.state, est, sim }));
    const r = R.limpiar({ per: R.state, est, sim }, ids); quitadas = r.out.personas; await guardar(r); await releer(r.out.archivos); R.rerender();
  };

  function dialogo(L) {
    const b = document.createElement('div'); b.className = 'ef-back';
    b.innerHTML = `<div class="ef-card glass pad stack" role="dialog" aria-modal="true" aria-label="Quitar lo que no son personas"><h3 style="margin:0">¿Cuáles no son personas?</h3><p class="small" style="margin:0">Entraron con una lista de proyectos o de inmuebles. Desmarque a quien sí trabaje en la empresa. Se quitan también de las áreas, del gestor de tiempos y de la plantilla del simulador.</p>
      <div class="row"><button class="btn ghost small" type="button" data-todo="1">Marcar todas</button><button class="btn ghost small" type="button" data-todo="">Desmarcar todas</button></div>
      <div class="pe-limpia">${L.map((x) => `<label><input type="checkbox" value="${esc(x.id)}" checked> <span>${esc(x.nombre || 'Sin nombre')}</span></label>`).join('')}</div>
      <div class="row"><button class="btn solid" type="button" data-ok></button><button class="btn ghost" type="button" data-no>Cancelar</button></div></div>`;
    document.body.appendChild(b); const marc = () => $$('input:checked', b).map((i) => i.value), ok = $('[data-ok]', b), cerrar = () => b.remove();
    const pinta = () => { const n = marc().length; ok.textContent = n ? `Quitar ${pl(n, 'fila', 'filas')}` : 'Son todas personas'; };
    pinta(); b.onchange = pinta; $$('[data-todo]', b).forEach((x) => (x.onclick = () => { $$('input', b).forEach((i) => { i.checked = !!x.dataset.todo; }); pinta(); }));
    $('[data-no]', b).onclick = cerrar; b.onclick = (e) => { if (e.target === b) cerrar(); }; b.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
    ok.onclick = async () => { ok.disabled = true; const m = marc(), si = new Set(m); R.state.sonPersonas = [...new Set((R.state.sonPersonas || []).concat(L.filter((x) => !si.has(x.id)).map((x) => x.id)))]; try { if (m.length) await quitar(m); else { R.save(); R.rerender(); } cerrar(); } catch (e) { ok.disabled = false; P().toast('No se ha podido guardar. No se ha quitado nada.'); } };
    ok.focus();
  }

  R.onShowExtra = (R.onShowExtra || []).concat([(id, body) => {
    if (grupo() || (P() && P().modelo && P().modelo.activa && P().modelo.activa())) return;
    if (antes) {
      body.insertAdjacentHTML('afterbegin', `<div class="alert ok pe-aviso-lim row" role="status"><span>${pl(quitadas, 'fila quitada', 'filas quitadas')}. Al actualizar desde la carpeta, esa lista se leerá como proyectos.</span><span class="spacer"></span><button class="btn small" type="button" id="peLimUndo">Deshacer</button></div>`);
      $('#peLimUndo', body).onclick = async (e) => { e.target.disabled = true; const a = antes; await guardar(a); antes = null; R.rerender(); }; return;
    }
    const L = Q.dudosas(R.state.personas, R.state.sonPersonas); if (!L.length) return;
    body.insertAdjacentHTML('afterbegin', `<div class="alert warn pe-aviso-lim row" role="status"><span><b>${pl(L.length, 'fila de la plantilla parece un inmueble', 'filas de la plantilla parecen inmuebles')}, no ${L.length === 1 ? 'una persona' : 'personas'}</b>, como «${esc((L.find((x) => x.seguro) || L[0]).nombre)}». Falsean el equipo, los costes y las notas.</span><span class="spacer"></span><button class="btn solid small" type="button" id="peLim">Revisar y quitar</button></div>`);
    $('#peLim', body).onclick = () => dialogo(L);
  }]);
})();
