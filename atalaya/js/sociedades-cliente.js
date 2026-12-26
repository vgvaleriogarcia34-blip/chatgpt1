/* Atalaya 360° · Sociedades de un cliente (Consultora)
   Un cliente puede ser una empresa suelta o un grupo familiar con varias sociedades. La ficha del cliente hace de cabecera del
   grupo (guarda su mapa societario, su carpeta, su equipo y su plan) y cada sociedad es una empresa del registro con «grupo» =
   id de la ficha. El grupo entero cuenta como un cliente en el plan. Lo que ya se hubiera cargado en la ficha no se mueve.
   · A.sociedadesCliente.abrir(id): nombre del grupo, familia, qué sociedad es la cabecera, alta a mano o desde el mapa, quitar.
   · A.sociedadesCliente.delMapa(docs, cabecera): sociedades del mapa con la parte que tiene la cabecera; sin dato, null.
   Se carga al pulsar (P.sociedadesCliente). La parte de cálculo no usa el navegador (pruebas/grupo-cliente.test.mjs). */
(function (raiz) {
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, ' ').replace(/[.,]/g, '').replace(/\b(sociedad limitada|sociedad anonima|slu|sl|sau|sa|unipersonal)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  /* Parte que tiene la cabecera en cada sociedad, sumando los caminos. null: falta algún porcentaje; 0: no cuelga de ella */
  function delMapa(docs, cabecera) {
    const S = Object.fromEntries(Object.values(docs || {}).filter((s) => s && s.id && !s.fuera_grupo).map((s) => [s.id, s]));
    const de = (id, vistos) => {
      if (id === cabecera) return 100; if (vistos.has(id)) return 0; const v = new Set(vistos).add(id), so = (S[id] && S[id].socios) || []; if (!so.length) return null;
      let t = 0; for (const x of so) { if (!x || !x.ref || !S[x.ref]) continue; const a = de(x.ref, v); if (a === 0) continue; if (a == null || typeof x.pct !== 'number') return null; t += a * x.pct / 100; } return t;
    };
    return Object.values(S).map((s) => { const p = cabecera && S[cabecera] ? de(s.id, new Set()) : null; return { id: s.id, nombre: s.nombre || s.corto || s.id, corto: s.corto || s.nombre || s.id, cif: s.nif || s.cif || '', participacion: p == null ? null : Math.round(p * 100) / 100 }; });
  }
  // La que no tiene socias dentro del grupo y más sociedades posee: solo se propone, la elige la persona
  function proponerCabecera(docs) {
    const L = Object.values(docs || {}).filter((s) => s && s.id && !s.fuera_grupo), ids = new Set(L.map((s) => s.id)), manda = (id) => L.filter((s) => (s.socios || []).some((x) => x && x.ref === id)).length;
    const l = L.filter((s) => !(s.socios || []).some((x) => x && ids.has(x.ref)) && manda(s.id)).sort((a, b) => manda(b.id) - manda(a.id)); return l.length ? l[0].id : '';
  }
  const X = { delMapa, proponerCabecera, nrm };
  if (typeof module !== 'undefined' && module.exports) { module.exports = X; return; }

  const A = (raiz.Atalaya = raiz.Atalaya || {}), P = A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (v) => (v == null ? '' : String(v).replace('.', ','));
  const num = (t) => { t = String(t || '').trim().replace(',', '.'); return t === '' ? null : Math.max(0, Math.min(100, +t)) || (+t === 0 ? 0 : null); };
  X.abrir = async (id) => {
    await P.empresas.cargar(); const cli = P.empresas.reales().find((e) => e.id === id); if (!cli || cli.id === 'principal' || cli.grupo) return false;
    let docs = {}; if (P.mode === 'server') { try { docs = ((await P.api('/mapa/' + encodeURIComponent(id) + '/c/sociedades')) || {}).docs || {}; } catch (e) { docs = {}; } }
    const enMapa = Object.values(docs).filter((s) => s && s.id && !s.fuera_grupo);
    let cab = cli.mapaSoc && docs[cli.mapaSoc] ? cli.mapaSoc : (enMapa.find((s) => cli.sociedadNombre && nrm(s.nombre) === nrm(cli.sociedadNombre)) || {}).id || (P.empresas.delCliente(id).length ? '' : proponerCabecera(docs));
    return new Promise((fin) => {
      const back = document.createElement('div'); back.className = 'ef-back'; document.body.appendChild(back);
      const cerrar = (v) => { back.remove(); removeEventListener('keydown', tecla); fin(v); }, tecla = (e) => { if (e.key === 'Escape') cerrar(false); };
      addEventListener('keydown', tecla); back.addEventListener('click', (e) => { if (e.target === back) cerrar(false); });
      const quitadas = new Set(), marcas = {}, partes = {}, manos = []; let nombre = cli.nombre, familia = cli.familia || '', cabTxt = cli.sociedadNombre || '', msg = '';
      const recoger = () => { const f = back.querySelector('form'); if (!f) return; nombre = f.nombre.value; familia = f.familia.value; if (f.cabTxt) cabTxt = f.cabTxt.value; back.querySelectorAll('[data-m]').forEach((c) => { marcas[c.dataset.m] = c.checked; }); back.querySelectorAll('[data-pm]').forEach((c) => { partes[c.dataset.pm] = c.value; }); };
      const pintar = () => {
        const ya = P.empresas.delCliente(id), usadas = new Set(ya.map((e) => e.mapaSoc).filter(Boolean)), nombres = new Set(ya.flatMap((e) => [nrm(e.nombre), nrm(e.sociedadNombre)]).filter(Boolean));
        const nuevas = delMapa(docs, cab).filter((s) => s.id !== cab && !usadas.has(s.id) && !nombres.has(nrm(s.nombre)) && !nombres.has(nrm(s.corto)));
        const otros = P.empresas.deCartera().filter((e) => e.id !== id && !P.empresas.delCliente(e.id).length);
        back.innerHTML = `<form class="ef-card glass sc" role="dialog" aria-modal="true" aria-label="Sociedades del cliente"><button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
          <div class="eyebrow">Cliente con varias sociedades</div>
          <div class="ef-grid"><label class="ef-wide"><span>Nombre del grupo o de la familia</span><input class="input" name="nombre" required value="${esc(nombre)}" placeholder="Por ejemplo: Familia Ruiz"></label>
          <label class="ef-wide"><span>Quiénes forman la familia <small class="muted">(opcional)</small></span><input class="input" name="familia" value="${esc(familia)}" placeholder="Por ejemplo: Ana y Luis Ruiz, y sus dos hijos"></label>
          ${enMapa.length ? `<label class="ef-wide"><span>Sociedad de la que cuelgan las demás</span><select class="input" name="cab"><option value="">Ninguna: la familia tiene las sociedades directamente</option>${enMapa.map((s) => `<option value="${esc(s.id)}" ${s.id === cab ? 'selected' : ''}>${esc(s.nombre || s.corto)}</option>`).join('')}</select></label>` : `<label class="ef-wide"><span>Sociedad de la que cuelgan las demás <small class="muted">(si la hay)</small></span><input class="input" name="cabTxt" value="${esc(cabTxt)}" placeholder="Por ejemplo: Ruiz Patrimonio, S.L."></label>`}</div>
          <p class="small muted" style="margin:0">El mapa societario, la carpeta, el equipo y el plan son del grupo y se guardan en esa cabecera. Lo que ya tenga cargado se queda ahí.</p>
          ${ya.length ? `<h4>Sociedades dadas de alta (${ya.length})</h4><div class="sc-l">${ya.map((e) => `<div class="sc-f"><b>${esc(e.sociedadNombre || e.nombre)}</b><label class="small">% de la cabecera <input class="input" data-py="${esc(e.id)}" inputmode="decimal" value="${pct(e.participacion)}" placeholder="Sin dato"></label><button type="button" class="btn ghost small" data-quita="${esc(e.id)}">Borrar</button></div>`).join('')}</div>` : ''}
          ${nuevas.length ? `<div class="row"><h4 style="margin:0">Del mapa societario (${nuevas.length})</h4><span class="spacer"></span><button type="button" class="btn ghost small" data-todas>${nuevas.every((s) => marcas[s.id] !== false) ? 'Desmarcar todas' : 'Marcar todas'}</button></div><div class="sc-l">${nuevas.map((s) => `<div class="sc-f"><label><input type="checkbox" data-m="${esc(s.id)}" ${marcas[s.id] === false ? '' : 'checked'}> <b>${esc(s.nombre)}</b></label><label class="small">% de la cabecera <input class="input" data-pm="${esc(s.id)}" inputmode="decimal" value="${esc(partes[s.id] != null ? partes[s.id] : pct(s.participacion))}" placeholder="Sin dato"></label></div>`).join('')}</div>` : enMapa.length ? '' : '<p class="small muted" style="margin:0">Cuando el mapa societario de este cliente tenga sociedades, aquí se podrán dar de alta de una vez.</p>'}
          <h4>Añadir a mano</h4>${manos.length ? `<div class="sc-l">${manos.map((m, i) => `<div class="sc-f"><b>${esc(m.nombre)}</b><span class="small muted">${m.participacion == null ? 'Porcentaje sin dato' : pct(m.participacion) + ' %'}${m.de ? ' · ya era un cliente suyo: pasa a este grupo con todos sus datos' : ''}</span><button type="button" class="btn ghost small" data-mano="${i}">Quitar</button></div>`).join('')}</div>` : ''}
          <div class="row sc-mas"><input class="input" data-nn placeholder="Nombre de la sociedad" aria-label="Nombre de la sociedad"><input class="input" data-np inputmode="decimal" placeholder="%" aria-label="Porcentaje de la cabecera"><button type="button" class="btn" data-anade>Añadir</button></div>
          ${otros.length ? `<div class="row sc-mas"><select class="input" data-otro aria-label="Un cliente que ya tiene"><option value="">O traer una empresa que ya tiene como cliente…</option>${otros.filter((e) => !manos.some((m) => m.de === e.id)).map((e) => `<option value="${esc(e.id)}">${esc(e.nombre)}</option>`).join('')}</select></div>` : ''}
          <p class="small" data-msg role="alert" style="color:var(--stop);margin:0">${esc(msg)}</p>
          <div class="row"><button class="btn solid" type="submit">Guardar</button><button type="button" class="btn ghost" data-no>Cancelar</button><span class="small muted">El grupo entero cuenta como un cliente en su plan.</span></div></form>`;
        const f = back.querySelector('form'), $$ = (s) => Array.from(back.querySelectorAll(s));
        back.querySelector('.ef-x').onclick = () => cerrar(false); back.querySelector('[data-no]').onclick = () => cerrar(false);
        if (f.cab) f.cab.onchange = () => { recoger(); cab = f.cab.value; Object.keys(partes).forEach((k) => delete partes[k]); pintar(); };
        const t = back.querySelector('[data-todas]'); if (t) t.onclick = () => { recoger(); const v = !nuevas.every((s) => marcas[s.id] !== false); nuevas.forEach((s) => { marcas[s.id] = v; }); pintar(); };
        back.querySelector('[data-anade]').onclick = () => { recoger(); const n = back.querySelector('[data-nn]').value.trim(); msg = ''; if (!n) return; if (nombres.has(nrm(n)) || manos.some((m) => nrm(m.nombre) === nrm(n))) msg = 'Esa sociedad ya está en la lista.'; else manos.push({ nombre: n, participacion: num(back.querySelector('[data-np]').value) }); pintar(); back.querySelector('[data-nn]').focus(); };
        const o = back.querySelector('[data-otro]'); if (o) o.onchange = () => { recoger(); const e = otros.find((x) => x.id === o.value); if (e) manos.push({ nombre: e.nombre, participacion: null, de: e.id }); pintar(); };
        $$('[data-mano]').forEach((b) => (b.onclick = () => { recoger(); manos.splice(+b.dataset.mano, 1); pintar(); }));
        $$('[data-quita]').forEach((b) => (b.onclick = async () => { recoger(); const e = ya.find((x) => x.id === b.dataset.quita); if (await P.borrarEmpresaSeguro(e)) { quitadas.add(e.id); pintar(); } }));
        f.onsubmit = async (ev) => {
          ev.preventDefault(); recoger(); const b = f.querySelector('[type=submit]'); b.disabled = true;
          // Un nombre a medio escribir en «Añadir a mano» también cuenta
          const n = back.querySelector('[data-nn]').value.trim(); if (n && !nombres.has(nrm(n)) && !manos.some((m) => nrm(m.nombre) === nrm(n))) manos.push({ nombre: n, participacion: num(back.querySelector('[data-np]').value) });
          const alta = nuevas.filter((s) => marcas[s.id] !== false).map((s) => ({ nombre: s.nombre, sociedadNombre: s.corto, cif: s.cif, mapaSoc: s.id, participacion: num(partes[s.id]) })).concat(manos);
          const py = Object.fromEntries($$('[data-py]').map((x) => [x.dataset.py, num(x.value)])), sc = docs[cab];
          try {
            await P.empresas.guardarGrupo(id, { nombre: nombre.trim() || cli.nombre, familia: familia.trim(), sociedadNombre: sc ? sc.corto || sc.nombre : enMapa.length ? '' : cabTxt.trim(), mapaSoc: sc ? sc.id : '' }, alta, py);
            P.toast(alta.length ? `${alta.length === 1 ? 'Una sociedad dada' : alta.length + ' sociedades dadas'} de alta en ${nombre.trim()}.` : 'Grupo guardado.', 6000); cerrar(true);
          } catch (e) { msg = e.message; pintar(); }
        };
      };
      pintar(); setTimeout(() => { const i = back.querySelector('[name=nombre]'); if (i) i.focus(); }, 30);
    });
  };
  A.sociedadesCliente = X;
})(typeof window !== 'undefined' ? window : globalThis);
