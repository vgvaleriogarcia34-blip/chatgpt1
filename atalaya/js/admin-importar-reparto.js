/* Atalaya · Gestor de usuarios · «Repartir datos»: lleva a los mundos de una cuenta (el grupo del plan Grupos o un cliente de Consultora) los proyectos, las cuentas y
   el equipo de la herramienta de oficina (lote creado con server/importar-reparto.mjs). Primero se simula: sociedades que se
   dan de alta, filas nuevas, conflictos (se conserva lo de la cuenta) y el cuadre con el origen, sociedad a sociedad y en el
   grupo. Se puede deshacer. Todo pasa por POST /api/admin/users/<id>/empresas/<cabecera>/importar-reparto. */
(function () {
  const P = window.Atalaya.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => Array.from(r.querySelectorAll(s));
  const api = (ruta, datos) => P.api(ruta, datos ? { method: 'POST', body: JSON.stringify(datos) } : undefined);
  const n = (x) => (+x || 0).toLocaleString('es-ES'), eur = (x) => Math.round(+x || 0).toLocaleString('es-ES') + ' €';
  const QUE = { repetidos: 'Proyectos que estaban sin sociedad en la cabecera', productos: 'Proyectos como productos (ABC y margen)', oportunidades: 'Ventas en camino', simulador: 'Cuentas en el simulador', personas: 'Personas', puestos: 'Puestos', equipos: 'Equipos', areas: 'Áreas', organigrama: 'Organigrama', identidad: 'Misión y propuesta de valor', objetivos: 'Objetivos', acciones: 'Acciones del plan', lineas: 'Líneas de negocio y departamentos', declaradas: 'Cifras declaradas, sin contrastar', tareas: 'Tareas', reuniones: 'Reuniones fijas' };
  const DONDE = { repetidos: 'Se quitan de la cabecera: pasan a su sociedad', productos: 'Sistema estratégico · ABC, Margen y Tiempos', oportunidades: 'Sistema estratégico · Ventas en camino', simulador: 'Simulador de su sociedad', personas: 'Personas y equipos · Plantilla', puestos: 'Personas y equipos · Puestos', equipos: 'Personas y equipos · Equipos', areas: 'Sistema estratégico · Personas', organigrama: 'Sistema estratégico · Personas', identidad: 'Sistema estratégico · Plan de empresa', objetivos: 'Plan de empresa · Cascada de objetivos', acciones: 'Plan de empresa · Acciones', lineas: 'Plan de empresa · Líneas', declaradas: 'Plan de empresa · Cifras declaradas', tareas: 'Mesa de trabajo · Bandeja', reuniones: 'Mesa de trabajo · Repetitivas' };

  function cuadre(C, hecho) {
    const f = (t, a, b, ok) => `<tr><td style="text-align:left">${esc(t)}</td><td>${n(a.n)}</td><td>${eur(a.venta)}</td><td>${eur(a.coste)}</td><td>${b ? `${n(b.n)} · ${eur(b.venta)}` : ''}</td><td>${ok == null ? '' : ok ? 'Cuadra' : '<b style="color:var(--stop)">No cuadra</b>'}</td></tr>`;
    return `<div class="mt" id="repCuadre"><b style="color:var(${C.igual ? '--go' : '--stop'})">${C.igual ? (hecho ? 'Todo cuadra con el origen.' : 'Todo cuadrará con el origen.') : 'No todo cuadra con el origen: mire las filas marcadas.'}</b>
      <div class="table-wrap"><table class="small"><thead><tr><th style="text-align:left">Sociedad</th><th>Proyectos</th><th>Venta prevista</th><th>Coste previsto</th><th>En el origen</th><th></th></tr></thead><tbody>
      ${Object.entries(C.sociedades).map(([s, x]) => f(s, x.aqui, x.origen, x.igual)).join('')}${f('Suma de las sociedades', C.total)}${f('Ventas al propio grupo (se quitan)', C.internas)}${f('Todo el grupo', C.grupo)}</tbody></table></div></div>`;
  }

  async function abrir(u, openModal) {
    const el = openModal(`<div class="eyebrow">Repartir datos por los mundos</div><h2 style="font-size:1.6rem">${esc(u.nombre || u.email)}</h2>
      <p class="small muted">Lleva los proyectos y las cuentas de la herramienta de oficina a cada sociedad, y el equipo, el plan y las reuniones a la cabecera. Primero se simula: nada cambia hasta «Aplicar». Si ya hay datos, se conserva la versión de la cuenta. Pida al cliente que cierre Atalaya mientras tanto.</p>
      <div class="row mt" style="flex-wrap:wrap;align-items:flex-end;gap:8px"><label class="small">Cabecera del grupo (en Consultora, el cliente)<select class="input" id="repEmp"><option>Cargando…</option></select></label>
      <label class="small">Reparto (reparto.json)<input class="input" type="file" id="repFich" accept="application/json,.json"></label>
      <button class="btn solid" id="repSim" type="button" disabled>Simular</button></div>
      <p class="small" id="repMsg" role="status"></p><div id="repDes"></div><div id="repRes"></div>`);
    const msg = (t, bien) => { $('#repMsg', el).innerHTML = t ? `<span style="color:var(${bien ? '--go' : '--stop'})">${esc(t)}</span>` : ''; };
    let lote = null, sim = null;
    const cargar = async () => {
      const r = await api(`/admin/users/${u.id}/mapa-empresas`), v = $('#repEmp', el).value; $('#repEmp', el).innerHTML = r.empresas.map((e) => `<option value="${esc(e.id)}" ${e.id === v ? 'selected' : ''}>${esc(e.nombre)}${e.documentos ? ' · con mapa' : ''}</option>`).join('');
      if (!v || v === 'Cargando…') { const m = r.empresas.slice().sort((a, b) => b.documentos - a.documentos)[0]; if (m) $('#repEmp', el).value = m.id; }
      const d = (await api(`/admin/users/${u.id}/reparto`)).ultimo;
      $('#repDes', el).innerHTML = d ? `<p class="small">Último reparto: ${new Date(d.fecha).toLocaleString('es-ES')}, ${n(d.altas)} sociedades dadas de alta. <button class="btn ghost" type="button" id="repDeshacer">Deshacer</button></p>` : '';
      const b = $('#repDeshacer', el); if (b) b.onclick = async () => {
        if (!confirm('¿Deshacer el último reparto? Cada dato vuelve a como estaba y se quitan las sociedades que creó, salvo lo que se haya cambiado después.')) return;
        try { const x = await api(`/admin/users/${u.id}/deshacer-reparto`, {}); $('#repRes', el).innerHTML = ''; msg(`Reparto deshecho: ${n(x.devueltos)} datos devueltos y ${n(x.quitadas)} sociedades quitadas.${x.cambiadosDespues.length ? ` ${n(x.cambiadosDespues.length)} datos se habían cambiado después y se conservan.` : ''}`, true); await cargar(); } catch (e) { msg(e.message); }
      };
    };
    try { await cargar(); } catch (e) { msg(e.message); return; }
    $('#repEmp', el).onchange = () => { sim = null; $('#repRes', el).innerHTML = ''; };
    $('#repFich', el).onchange = async (ev) => {
      lote = null; sim = null; $('#repRes', el).innerHTML = ''; msg(''); const f = ev.target.files[0];
      if (f) try { const j = JSON.parse(await f.text()); if (!j || j.formato !== 'atalaya-reparto') throw new Error('El archivo no es un reparto de Atalaya. El lote del mapa se importa en «Importar mapa».'); lote = j; msg(`${f.name}: ${n(j.sociedades.length)} sociedades.`, true); } catch (x) { msg(x.message || 'No se ha podido leer el archivo.'); }
      $('#repSim', el).disabled = !lote;
    };
    const marcas = (k) => $$(`[data-${k}]:checked`, el).map((c) => c.dataset[k]);
    const pide = (modo) => api(`/admin/users/${u.id}/empresas/${$('#repEmp', el).value}/importar-reparto`, { lote, modo, usar: marcas('usar'), crear: marcas('crear'), huella: sim && sim.huella });
    const simular = async () => { msg('Simulando…', true); try { const r = await pide('simular'), us = marcas('usar'), cr = marcas('crear'); sim = r; msg(''); pintar(us, cr); } catch (x) { msg(x.message); } };
    $('#repSim', el).onclick = simular;
    function pintar(usar, crear) {
      const R = sim.resumen, por = {}; sim.filas.forEach((f) => { const c = (por[f.que] = por[f.que] || {}); c[f.estado] = (c[f.estado] || 0) + 1; });
      const dudas = sim.filas.filter((f) => f.estado === 'conflicto' || f.estado === 'sustituye'), L = sim.limites, ok = L.planOk && L.cabe && sim.escribir;
      const li = (t, l) => (l.length ? `<details class="mt" ${l.length < 9 ? 'open' : ''}><summary>${t} (${n(l.length)})</summary><ul class="small">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '');
      $('#repRes', el).innerHTML = `<h4 class="mt">Simulación</h4>${L.motivo ? `<p class="small" id="repPlan" style="color:var(--stop)">${esc(L.motivo)}</p>` : ''}${cuadre(sim.cuadre)}
        <p class="small mt">${sim.altas.length ? `Se darán de alta ${n(sim.altas.length)} sociedades: ${esc(sim.altas.map((a) => a.nombre).join(', '))}. ` : 'No hace falta dar de alta ninguna sociedad. '}La cuenta quedará con ${n(L.empresas)}.</p>
        ${sim.sinDatos.length || crear.length ? `<fieldset class="small" style="border:0;padding:0"><legend>Sociedades sin proyectos ni cuentas: no se dan de alta salvo que las marque</legend>${sim.sinDatos.concat(crear.filter((c) => !sim.sinDatos.some((s) => s.id === c)).map((c) => ({ id: c, nombre: (lote.sociedades.find((s) => s.id === c) || {}).nombre }))).map((s) => `<label style="display:inline-flex;gap:6px;margin-right:14px"><input type="checkbox" data-crear="${esc(s.id)}" ${crear.includes(s.id) ? 'checked' : ''}>${esc(s.nombre)}</label>`).join('')}</fieldset>` : ''}
        <div class="table-wrap mt"><table class="small"><thead><tr><th style="text-align:left">Qué</th><th style="text-align:left">Dónde va</th><th>Nuevas</th><th>Se completan</th><th>Iguales</th><th>Conflictos</th></tr></thead><tbody>${Object.keys(QUE).filter((k) => por[k]).map((k) => `<tr><td style="text-align:left">${QUE[k]}</td><td style="text-align:left">${DONDE[k]}</td><td>${n(por[k].nuevo)}</td><td>${n((por[k].completa || 0) + (por[k].mueve || 0))}</td><td>${n(por[k].igual)}</td><td>${n((por[k].conflicto || 0) + (por[k].sustituye || 0))}</td></tr>`).join('')}</tbody></table></div>
        ${dudas.length ? `<h4 class="mt">Conflictos: se conserva lo de la cuenta salvo que lo marque</h4><div class="table-wrap"><table class="small" id="repConf"><tbody>${dudas.map((f) => `<tr><td><input type="checkbox" data-usar="${esc(f.id)}" aria-label="Usar lo importado en ${esc(f.nombre)}" ${usar.includes(f.id) ? 'checked' : ''}></td><td style="text-align:left">${esc(QUE[f.que])}: ${esc(f.nombre)}</td><td style="text-align:left">${esc(f.detalle)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${dudas.length || sim.sinDatos.length || crear.length ? '<button class="btn ghost mt" type="button" id="repResim">Volver a simular con lo marcado</button>' : ''}
        ${li('Para revisar', sim.revisar)}${li('Se queda fuera', sim.omitido)}
        <div class="row mt"><button class="btn solid" type="button" id="repApl" ${ok ? '' : 'disabled'}>${sim.escribir ? 'Aplicar el reparto' : 'No hay nada que cambiar'}</button></div>`;
      const rs = $('#repResim', el); if (rs) rs.onclick = simular;
      $$('[data-usar],[data-crear]', el).forEach((c) => { c.onchange = () => { const b = $('#repApl', el); b.disabled = true; b.textContent = 'Vuelva a simular con lo marcado antes de aplicar'; }; });
      $('#repApl', el).onclick = async () => {
        if (!confirm('¿Aplicar el reparto en esta cuenta? No se borra nada y se puede deshacer.')) return; $('#repApl', el).disabled = true;
        try { const r = await pide('aplicar'); msg(`Reparto aplicado: ${n(r.altas.length)} sociedades dadas de alta y ${n(r.resumen.nuevo)} filas nuevas.`, true); $('#repRes', el).innerHTML = cuadre(r.cuadre, true); await cargar(); } catch (x) { msg(x.message); $('#repApl', el).disabled = false; }
      };
    }
  }
  window.Atalaya.importarReparto = { abrir };
})();
