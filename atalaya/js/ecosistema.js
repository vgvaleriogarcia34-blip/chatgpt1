/* Atalaya 360° · Mapa del ecosistema (pantalla; primer módulo del tablero, tablero.html#ecosistema)
   La empresa arriba, los mundos debajo (con un punto de color por carpeta) y, del mundo elegido, sus áreas y carpetas. Al pulsar
   una carpeta se ve lo que tiene pendiente y se abre. Todo el cálculo está en js/ecosistema-core.js.
   A.ecosistema.pintar(host, tablero) */
(function () {
  const A = window.Atalaya, P = A.platform, E = A.ecosistema;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const N = (n) => (n == null ? '—' : String((n / 10).toFixed(1)).replace('.', ','));
  const EST = { ok: 'Bien', warn: 'A vigilar', stop: 'Con trabajo pendiente', '': 'Sin valorar' }, COL = { ok: 'verde', warn: 'ámbar', stop: 'rojo', '': 'gris' };
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const fecha = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const FL = { baja: ['↘', 'empeora'], sube: ['↗', 'mejora'], igual: ['→', 'se mantiene'] };
  const flecha = (t) => (t ? `<span class="ec-fl ${t.st}" title="Antes ${N(t.antes)} (${esc(fecha(t.f))})">${FL[t.st][0]}<span class="ec-oc"> ${FL[t.st][1]}</span></span>` : '');
  let host = null, arbol = null, mundo = null, carpeta = null;

  // Mapa societario: solo las tres colecciones que hacen falta. Sin permiso o sin conexión, null
  const leerSoc = async (id) => {
    if (id === 'modelo' || P.mode !== 'server') { // empresa modelo y modo sin servidor: el mapa está en este navegador (js/mapa/plataforma.js)
      let d = null; try { d = JSON.parse(localStorage.getItem(`atalaya.mapa.${(P.user && P.user.id) || 'anon'}.${id}`)); } catch (e) { d = null; }
      if (!d && id === 'modelo') try { await A.calculo.script('js/mapa/ejemplo.js'); d = window.A360.ejemploMapa('modelo'); } catch (e) { return null; }
      const de = (c) => Object.entries(d || {}).filter(([k]) => k.startsWith(c + '/')).map(([, v]) => v); return { sociedades: de('sociedades'), riesgos: de('riesgos'), faltantes: de('faltantes') };
    }
    const una = async (c) => { const r = await fetch(`/api/mapa/${encodeURIComponent(id)}/c/${c}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); return Object.values((await r.json()).docs || {}).map((v) => (typeof v === 'string' ? JSON.parse(v) : v)); };
    try { const [sociedades, riesgos, faltantes] = await Promise.all(['sociedades', 'riesgos', 'faltantes'].map(una)); return { sociedades, riesgos, faltantes }; } catch (e) { return null; }
  };
  E.calcular = async (tb) => {
    const id = P.empresaId ? P.empresaId() : 'principal', M = A.catalogo.mundos(), mp = M.find((m) => m.k === 'mapa');
    const soc = mp && !mp.lock ? await leerSoc(id) : null, nt = tb.nota, r = nt.eco || {};
    return E.construir({ mundos: M, nota: nt, triaje: tb.triaje, soc, serie: r.serie, antes: r.antes, hoy: r.hoy, ver: r.ver, puntuar: A.nota.puntuar, evaluar: A.nota.evaluacion });
  };

  const buscar = (cl) => { for (const w of arbol.mundos) for (const a of w.areas) for (const x of a.modulos) if (x.clave === cl) return { w, a, x }; return null; };
  const ficha = () => {
    const w = arbol.mundos.find((m) => m.k === mundo); if (!w) return '';
    const b = carpeta && buscar(carpeta), x = b && b.w === w ? b.x : null;
    const lista = (l) => `<ul class="ec-pend">${l.map((p) => `<li><i class="pr-luz ${p.st === 'nd' ? '' : p.st}"></i><span><b>${esc(p.t)}</b>${p.d ? `<small>${esc(p.d)}</small>` : ''}</span></li>`).join('')}</ul>`;
    if (x) {
      const pend = x.puntos.filter((p) => p.st !== 'ok'), ok = x.puntos.length - pend.length;
      return `<div class="eyebrow">${esc(w.n)} · ${esc(b.a.n)}</div><h3>${esc(x.n)}</h3><p class="ec-est"><i class="pr-luz ${x.st}"></i>${x.nota != null ? `<b>${N(x.nota)}</b>` : ''} ${esc(x.st ? EST[x.st] : 'Sin nota: ' + x.motivo)}</p>
        ${x.tendencia ? `<p class="small muted">${x.tendencia.st === 'igual' ? 'Se mantiene' : x.tendencia.st === 'baja' ? 'Va a peor' : 'Va a mejor'}: el ${esc(fecha(x.tendencia.f))} tenía ${N(x.tendencia.antes)}.</p>` : ''}${x.pregunta ? `<p class="small muted">${esc(x.pregunta)}</p>` : ''}
        ${pend.length ? lista(pend.slice(0, 6)) + (pend.length > 6 ? `<p class="small muted">Y ${pend.length - 6} más.</p>` : '') : x.st ? '<p class="small">Nada pendiente.</p>' : ''}${ok && pend.length ? `<p class="small muted">${pl(ok, 'comprobación', 'comprobaciones')} en verde.</p>` : ''}
        <a class="btn" href="${esc(x.href)}">Abrir ${esc(x.n)}</a>`;
    }
    const mods = w.areas.flatMap((a) => a.modulos), top = mods.filter((m) => m.st === 'stop' || m.st === 'warn').sort((p, q) => (p.st === q.st ? (p.nota || 0) - (q.nota || 0) : p.st === 'stop' ? -1 : 1)).slice(0, 5);
    return `<div class="eyebrow">Mundo</div><h3>${esc(w.n)}</h3><p class="ec-est"><i class="pr-luz ${w.st}"></i>${w.nota != null ? `<b>${N(w.nota)}</b>` : ''} ${esc(w.st ? EST[w.st] : 'Sin nota: ' + w.motivo)}</p>
      ${!w.cuenta && !w.bloqueado ? '<p class="small muted">' + (w.k === 'mapa' ? 'Cuenta en la nota global: es lo que dice si la empresa protege a la familia.' : 'Se enseña aquí, pero no cuenta en la nota global.') + '</p>' : ''}
      ${top.length ? `<p class="small">Pulse una carpeta del mapa para ver qué le falta. Las primeras:</p><ul class="ec-top">${top.map((m) => `<li><button type="button" data-carpeta="${esc(m.clave)}"><i class="pr-luz ${m.st}"></i>${esc(m.n)}</button></li>`).join('')}</ul>` : ''}${w.sueltos.length ? lista(w.sueltos.slice(0, 4)) : ''}
      ${w.bloqueado ? '' : `<a class="btn" href="${esc(w.href)}">Abrir ${esc(w.n)}</a>`}`;
  };
  const dibujar = (foco) => {
    const w = arbol.mundos.find((m) => m.k === mundo), T = arbol;
    host.innerHTML = `<section class="glass pad stack ec">
      <div class="row"><div><div class="eyebrow">Mapa del ecosistema</div><h1 class="tb-h1">Dónde está bien la empresa y <em>dónde hay trabajo</em></h1></div></div>
      <p class="ec-res" id="ecResumen"><span><i class="pr-luz stop"></i>${pl(T.rojos, 'carpeta', 'carpetas')} con trabajo pendiente</span><span><i class="pr-luz warn"></i>${T.ambar} a vigilar</span><span><i class="pr-luz ok"></i>${T.verdes} bien</span><span><i class="pr-luz"></i>${T.grises} sin valorar</span></p>
      <div class="ec-map"><div class="ec-raiz ${T.st}"><small>${esc(((P.empresas && P.empresas.activa && P.empresas.activa()) || {}).nombre || 'La empresa')}</small><b>${T.global == null ? 'Sin nota' : N(T.global)}</b></div>
        <div class="ec-mundos" role="group" aria-label="Mundos">${T.mundos.map((m) => `<button type="button" class="ec-m ${m.st}${m.bloqueado ? ' bloq' : ''}" data-mundo="${m.k}" aria-pressed="${m.k === mundo}" style="--c:${esc(m.c)}"><span class="ec-mn">${esc(m.n)}</span><span class="ec-mv">${m.nota != null ? N(m.nota) : m.st ? esc({ stop: 'Urgente', warn: 'Preferente', ok: 'Sin urgencia' }[m.st]) : '—'}${flecha(m.tendencia)}</span><span class="ec-puntos" aria-hidden="true">${m.areas.flatMap((a) => a.modulos).map((x) => `<i class="${x.st}"></i>`).join('')}</span><span class="ec-oc">${esc(EST[m.st])}</span>${m.st ? '' : `<small>${esc(m.motivo)}</small>`}</button>`).join('')}</div>
        <div class="ec-det"><div class="ec-areas">${w && w.areas.length ? w.areas.map((a) => `<div class="ec-area"><div class="ec-an"><i class="pr-luz ${a.st}"></i>${esc(a.n)}</div>${a.modulos.map((x) => `<button type="button" class="ec-c ${x.st}" data-carpeta="${esc(x.clave)}" aria-pressed="${x.clave === carpeta}"><span>${esc(x.n)}</span><b>${x.nota != null ? N(x.nota) : ''}</b>${flecha(x.tendencia)}<span class="ec-oc">, ${COL[x.st]}</span></button>`).join('')}</div>`).join('') : `<p class="muted">${esc(w ? w.n + ': ' + w.motivo + '.' : '')}</p>`}</div>
          <aside class="ec-ficha" id="ecFicha" aria-live="polite">${ficha()}</aside></div></div>
      ${T.empeoran.length ? `<div class="ec-peor" id="ecPeor"><b>Van a peor</b>${T.antes.ejemplo ? '<span class="chip">Tendencia de ejemplo</span>' : ''}<ul>${T.empeoran.slice(0, 5).map((x) => `<li><button type="button" data-carpeta="${esc(x.clave)}"><i class="pr-luz ${x.st}"></i>${esc(x.n)}: de ${N(x.tendencia.antes)} a ${N(x.nota)}</button></li>`).join('')}</ul></div>` : `<p class="small muted" id="ecPeor">${T.antes ? `Ninguna carpeta ha empeorado desde el ${esc(fecha(T.antes.f))}.` : 'Para decir qué va a mejor o a peor hacen falta tres semanas de datos. Se guarda una foto cada semana.'}</p>`}
      <p class="small muted">Verde desde 7, ámbar desde 5. En gris, lo que no tiene datos o no lleva comprobaciones propias: no cuenta como bueno ni como malo.</p></section>`;
    host.querySelectorAll('[data-mundo]').forEach((b) => (b.onclick = () => { mundo = b.dataset.mundo; carpeta = null; dibujar(`[data-mundo="${mundo}"]`); }));
    host.querySelectorAll('[data-carpeta]').forEach((b) => (b.onclick = () => { carpeta = b.dataset.carpeta; mundo = carpeta.split('.')[0]; dibujar(`.ec-c[data-carpeta="${carpeta}"]`); if (matchMedia('(max-width: 900px)').matches) document.getElementById('ecFicha').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }));
    if (foco) { const f = host.querySelector(foco); if (f) f.focus({ preventScroll: true }); }
  };
  E.pintar = async (h, tb) => { host = h; arbol = await E.calcular(tb); E.arbol = arbol; mundo = arbol.abrir; carpeta = null; dibujar(); return arbol; };
})();
