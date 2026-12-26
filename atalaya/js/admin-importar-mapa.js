/* Atalaya · Gestor de usuarios · «Importar mapa»: lleva a una empresa de una cuenta el mapa societario hecho en la
   herramienta de oficina (lote creado con server/importar-mapa.mjs). Elegir la empresa, subir el lote, ver la simulación
   (nuevos, iguales, conflictos con la versión de la cuenta y dudosos), elegir qué conflictos usan la versión importada,
   aplicar y ver el mapa como lo verá el cliente (recuentos por pestaña y lista de comprobación). Se puede deshacer la última
   importación. Todo pasa por el servidor (POST /api/admin/users/<id>/empresas/<empresa>/importar-mapa). */
(function () {
  const P = window.Atalaya.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => Array.from(r.querySelectorAll(s));
  const api = (ruta, metodo, datos) => P.api(ruta, metodo ? { method: metodo, body: JSON.stringify(datos || {}) } : undefined);
  const n = (x) => (+x || 0).toLocaleString('es-ES');
  const kb = (b) => (b < 1048576 ? Math.ceil(b / 1024) + ' KB' : (b / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' MB');
  const ESTADO = { nuevo: 'Nuevo', igual: 'Ya está igual', conflicto: 'Conflicto', dudoso: 'Dudoso' };

  // Recuento por pestaña y lista de comprobación: lo que verá el cliente al abrir su mapa
  function comoCliente(M, esc2) {
    const t = [['Mapa', `${n(M.sociedades)} sociedades (${n(M.documentadas)} documentadas) · ${n(M.personas)} personas`], ['Riesgos', `${n(M.riesgos)} (${n(M.riesgosAbiertos)} abiertos)`], ['Documentación', `${n(M.faltantes)} documentos que faltan o se han recibido (${n(M.faltantesPendientes)} pendientes) · ${n(M.escrituras)} escrituras, ${n(M.escriturasConPaginas)} con páginas guardadas`], ['Cuentas', n(M.cuentas)], ['Inmuebles', n(M.inmuebles)], ['Movimientos', n(M.movimientos)], ['Inspección tributaria', n(M.inspeccion)], ['Actas', n(M.actas)], ['Estrategias (Informes)', n(M.estrategias)], ['Guardado sin pestaña («oficina»)', n(M.oficina)]];
    const sinPag = M.escrituras - M.escriturasConPaginas;
    const lista = [
      [M.grupo, 'Nombre del grupo puesto (si no, el cliente lo pone con el lápiz junto al título).'],
      [M.cabecera, 'Cabecera del grupo indicada (si no, el mapa la propone para confirmarla).'],
      [!sinPag && !M.lecturasPendientes, `Archivos de las escrituras: ${n(sinPag)} fichas sin páginas guardadas y ${n(M.lecturasPendientes)} lecturas de la cola sin archivo${M.lecturasError ? `, ${n(M.lecturasError)} sin poder leer` : ''}. Vuelva a añadir los archivos (carpeta de la empresa, Google Drive cuando esté activo, o «Añadir escrituras»): se unen a su ficha sin duplicarla.`],
      [false, 'Invitar al usuario del cliente a su cuenta (no a la del consultor) y comprobar que entra y ve este mismo recuento.']
    ];
    return `<details class="mt" id="impCliente" open><summary><b>Ver el mapa como lo verá el cliente</b></summary>
      <table class="small"><tbody>${t.map(([a, b]) => `<tr><td style="text-align:left">${esc2(a)}</td><td style="text-align:left">${esc2(b)}</td></tr>`).join('')}</tbody></table>
      <ul class="small" style="list-style:none;padding-left:0">${lista.map(([ok, x]) => `<li>${ok ? '☑' : '☐'} ${esc2(x)}</li>`).join('')}</ul></details>`;
  }

  // Lo que se dibuja en Atalaya frente a la herramienta de oficina
  function comprobacion(C, futuro) {
    if (!C) return ''; const f = (k, t) => `${n(C.cuenta[k][0])} de ${n(C.cuenta[k][1])} ${t}`;
    return `<div class="mt" id="impComprueba"><b style="color:var(${C.igual ? '--go' : '--stop'})">${C.igual ? (futuro ? 'El mapa quedará igual que en la oficina.' : 'El mapa es igual que en la oficina.') : (futuro ? 'El mapa no quedaría igual que en la oficina.' : 'El mapa no es igual que en la oficina.')}</b>
      <p class="small">${f('sociedades', 'sociedades en su sitio')} · ${f('lineas', 'líneas')} · ${f('porcentajes', 'porcentajes')} · ${f('riesgos', 'sociedades con los mismos riesgos')} · ${f('pesos', 'con el mismo riesgo máximo')}.</p>
      ${C.diferencias.length ? `<ul class="small">${C.diferencias.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;
  }

  async function abrir(u, openModal) {
    const el = openModal(`<div class="eyebrow">Importar mapa societario</div><h2 style="font-size:1.6rem">${esc(u.nombre || u.email)}</h2>
      <p class="small muted">Lleva a una empresa de esta cuenta el mapa hecho en la herramienta de oficina. Primero se simula: nada cambia hasta «Aplicar». Nunca se borra nada; si ya hay datos, se conserva la versión de la cuenta salvo que marque «usar la versión importada». Se puede deshacer.</p>
      <div class="row mt" style="flex-wrap:wrap;align-items:flex-end;gap:8px"><label class="small">Empresa<select class="input" id="impEmp"><option>Cargando…</option></select></label>
      <label class="small">Lote (lote.json)<input class="input" type="file" id="impFich" accept="application/json,.json"></label>
      <button class="btn solid" id="impSim" type="button" disabled>Simular</button></div>
      <label class="small mt" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="impOfi" checked><span><b>Que el mapa quede como en la herramienta de oficina</b><br><span class="muted">Donde la cuenta y el lote no coincidan, manda el lote. Las sociedades, personas y riesgos de lecturas anteriores que no estén en él se apartan del mapa, sin borrarse.</span></span></label>
      <p class="small" id="impMsg" role="status"></p><div id="impRes"></div>`);
    const msg = (t, bien) => { $('#impMsg', el).innerHTML = t ? `<span style="color:var(${bien ? '--go' : '--stop'})">${esc(t)}</span>` : ''; };
    let empresas = [], lote = null, sim = null;
    try { empresas = (await api(`/admin/users/${u.id}/mapa-empresas`)).empresas; } catch (x) { msg(x.message); return; }
    $('#impEmp', el).innerHTML = empresas.map((e) => `<option value="${esc(e.id)}">${esc(e.nombre)} · ${n(e.documentos)} documentos${e.importaciones.length ? ' · importada' : ''}</option>`).join('');
    const listo = () => { $('#impSim', el).disabled = !lote || !$('#impEmp', el).value; };
    const ofi = () => $('#impOfi', el).checked;
    $('#impOfi', el).onchange = () => { sim = null; $('#impRes', el).innerHTML = ''; };
    $('#impEmp', el).onchange = () => { sim = null; $('#impRes', el).innerHTML = ''; pintarDeshacer(); listo(); };
    $('#impFich', el).onchange = async (ev) => {
      lote = null; sim = null; $('#impRes', el).innerHTML = ''; msg('');
      const f = ev.target.files[0]; if (!f) return listo();
      try { const j = JSON.parse(await f.text()); if (!j || !j.docs || typeof j.docs !== 'object') throw new Error('El archivo no es un lote del mapa (falta «docs»).'); lote = j; msg(`${f.name}: ${n(Object.keys(j.docs).length)} documentos, ${kb(f.size)}.`, true); }
      catch (x) { msg(x.message || 'No se ha podido leer el archivo.'); }
      listo();
    };
    const emp = () => $('#impEmp', el).value;
    function pintarDeshacer() {
      const E = empresas.find((e) => e.id === emp()); const ult = E && E.importaciones[0];
      let caja = $('#impDes', el); if (caja) caja.remove();
      if (!ult) return;
      caja = document.createElement('p'); caja.id = 'impDes'; caja.className = 'small mt';
      caja.innerHTML = `Última importación en esta empresa: ${new Date(ult.fecha).toLocaleString('es-ES')} (${n(ult.creados - 1)} nuevos, ${n(ult.sustituidos)} sustituidos). <button class="btn ghost" type="button" id="impDeshacer" style="padding:3px 10px">Deshacer la última importación</button>`;
      $('#impRes', el).before(caja);
      $('#impDeshacer', el).onclick = async () => {
        if (!confirm('¿Deshacer la última importación de esta empresa? Se quita lo que creó y se devuelve lo que sustituyó, salvo lo que se haya cambiado después.')) return;
        try { const r = await api(`/admin/users/${u.id}/empresas/${emp()}/deshacer-importacion`, 'POST', {}); msg(`Importación deshecha: ${n(r.quitados)} documentos quitados y ${n(r.devueltos)} devueltos.${r.cambiadosDespues.length ? ` ${n(r.cambiadosDespues.length)} se han cambiado después y se conservan.` : ''}`, true); empresas = (await api(`/admin/users/${u.id}/mapa-empresas`)).empresas; pintarDeshacer(); $('#impRes', el).innerHTML = comoCliente(r.mapa, esc); }
        catch (x) { msg(x.message); }
      };
    }
    pintarDeshacer();
    async function simular() {
      const usar = $$('[data-usar]:checked', el).map((c) => c.dataset.usar);
      msg('Simulando…', true);
      try { sim = await api(`/admin/users/${u.id}/empresas/${emp()}/importar-mapa`, 'POST', { lote, modo: 'simular', usar, oficina: ofi() }); msg(''); pintar(usar); }
      catch (x) { msg(x.message); }
    }
    $('#impSim', el).onclick = simular;
    function pintar(usar) {
      const R = sim.resumen, E = sim.escrituras, L = sim.limites, F = sim.filas;
      const porCol = {}; F.forEach((f) => { const c = porCol[f.coleccion] = porCol[f.coleccion] || { nuevo: 0, igual: 0, conflicto: 0, dudoso: 0 }; c[f.estado]++; });
      const dudas = F.filter((f) => f.estado === 'conflicto' || f.estado === 'dudoso');
      $('#impRes', el).innerHTML = `<h4 class="mt">Simulación</h4>${comprobacion(sim.comprobacion, true)}
        <div class="mgrid"><div><span>Nuevos</span><b>${n(R.nuevo)}</b></div><div><span>Ya están igual</span><b>${n(R.igual)}</b></div><div><span>Conflictos</span><b>${n(R.conflicto)}</b></div><div><span>Dudosos</span><b>${n(R.dudoso)}</b></div><div><span>Se escribirían</span><b>${n(R.escribir)}</b></div></div>
        <p class="small mt">Escrituras: ${n(E.importadas)} en el lote; la cuenta tiene ${n(E.enLaCuenta)} (fichas y cola de lectura, con ${n(E.lecturasPendientes)} pendientes sin archivo y ${n(E.lecturasError)} sin poder leer). ${n(E.coincidenEscritura)} coinciden con una ficha de la cuenta (no se duplican), ${n(E.coincidenLectura)} con una lectura de la cola (la ficha toma el nombre de su archivo) y ${n(E.nuevas)} entran nuevas. ${n(E.lecturasSinCoincidir)} lecturas de la cola no coinciden con nada del lote y se quedan como están.</p>
        <p class="small" style="color:var(${L.cabe ? '--go' : '--stop'})">Con la importación, la empresa quedaría en ${kb(L.bytes)} de ${kb(L.maxBytes)} y ${n(L.documentos)} de ${n(L.maxDocumentos)} documentos.${L.cabe ? '' : ' No cabe: no se puede aplicar.'}</p>
        <div class="table-wrap"><table class="small"><thead><tr><th style="text-align:left">Colección</th><th>Nuevos</th><th>Iguales</th><th>Conflictos</th><th>Dudosos</th></tr></thead><tbody>${Object.entries(porCol).map(([c, x]) => `<tr><td style="text-align:left">${esc(c)}</td><td>${n(x.nuevo)}</td><td>${n(x.igual)}</td><td>${n(x.conflicto)}</td><td>${n(x.dudoso)}</td></tr>`).join('')}</tbody></table></div>
        ${dudas.length && ofi() ? `<p class="small mt" id="impManda">En ${n(dudas.length)} documentos que la cuenta ya tenía de otra forma manda el lote.</p>` : dudas.length ? `<h4 class="mt">Conflictos y dudosos</h4><p class="small muted">Sin marcar, se conserva lo que ya tiene la cuenta. Marcado, la versión importada sustituye los campos que trae (los que solo tiene la cuenta, como las páginas guardadas, se quedan); en un dudoso, entra como registro nuevo.</p>
        <div class="table-wrap"><table class="small" id="impConf"><thead><tr><th>Usar la versión importada</th><th style="text-align:left">Documento</th><th style="text-align:left">En la cuenta</th><th style="text-align:left">Motivo</th></tr></thead><tbody>${dudas.map((f) => `<tr><td><input type="checkbox" data-usar="${esc(f.ruta)}" ${usar.includes(f.ruta) ? 'checked' : ''} aria-label="Usar la versión importada de ${esc(f.ruta)}"></td><td style="text-align:left">${esc(ESTADO[f.estado])} · ${esc(f.ruta)}${f.titulo ? ' · ' + esc(f.titulo) : ''}</td><td style="text-align:left">${esc(f.destino)}</td><td style="text-align:left">${esc(f.motivo || '')}${f.campos && f.campos.length ? ' · cambia: ' + esc(f.campos.slice(0, 8).join(', ')) : ''}</td></tr>`).join('')}</tbody></table></div>
        <button class="btn ghost mt" type="button" id="impResim">Volver a simular con lo marcado</button>` : ''}
        <div class="row mt"><button class="btn solid" type="button" id="impApl" ${L.cabe && R.escribir ? '' : 'disabled'}>Aplicar la importación (${n(R.escribir)} documentos)</button></div>`;
      const rs = $('#impResim', el); if (rs) rs.onclick = simular;
      $$('[data-usar]', el).forEach((c) => { c.onchange = () => { const b = $('#impApl', el); b.disabled = true; b.textContent = 'Vuelva a simular con lo marcado antes de aplicar'; }; });
      $('#impApl', el).onclick = async () => {
        if (!confirm(`¿Aplicar la importación en esta empresa? Se escriben ${R.escribir} documentos; no se borra nada y se puede deshacer.`)) return;
        $('#impApl', el).disabled = true;
        try {
          const r = await api(`/admin/users/${u.id}/empresas/${emp()}/importar-mapa`, 'POST', { lote, modo: 'aplicar', huella: sim.huella, usar, oficina: ofi() });
          msg(`Importación aplicada: ${n(r.nuevos)} documentos nuevos y ${n(r.sustituidos)} sustituidos. La empresa ocupa ${kb(r.bytes)} con ${n(r.documentos)} documentos.`, true);
          $('#impRes', el).innerHTML = comprobacion(r.comprobacion) + comoCliente(r.mapa, esc);
          empresas = (await api(`/admin/users/${u.id}/mapa-empresas`)).empresas; pintarDeshacer();
        } catch (x) { msg(x.message); $('#impApl', el).disabled = false; }
      };
    }
  }
  window.Atalaya.importarMapa = { abrir, comoCliente };
})();
