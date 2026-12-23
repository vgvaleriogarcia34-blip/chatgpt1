/* Atalaya 360° · página del Mapa societario (mapa-societario.html)
   Pinta los planes de la plataforma (Atalaya.platform.PLANES, los mismos que la página de Atalaya y el alta): primero el
   plan Mapa societario (solo el mapa, prueba de 14 días y precio a consultar; su botón da de alta la cuenta en ese plan con
   ?destino=mapa&plan=mapa) y después los planes completos que incluyen el mapa: Consultora (?destino=mapa#alta-consultora) y
   Grupos (a medida). Profesional no incluye el mapa y Esencial ya no se ofrece: no salen aquí. */
(function () {
  const A = window.Atalaya || {}, P = A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const host = document.getElementById('mlPlanes');
  if (host && P && P.PLANES && P.precio && P.cuota && P.eur) {
    const orden = P.planesOfrecidos(true).filter((k) => (P.PLANES_MAPA || []).includes(k)).sort((a, b) => (P.PLANES[b].soloMapa ? 1 : 0) - (P.PLANES[a].soloMapa ? 1 : 0));
    host.innerHTML = orden.map((k) => {
      const pl = P.PLANES[k];
      if (pl.soloMapa) return `<article class="ml-plan ml-solo destacado" data-plan-card="${esc(k)}"><div class="ml-solo-a"><small class="ml-etq">Solo el mapa</small><b>${esc(pl.nombre)}</b><small>${esc(pl.para || '')}</small><div class="precio" style="font-size:1.3rem">Precio a consultar</div><a class="ml-btn solid" href="acceso.html?destino=mapa&amp;plan=mapa#alta-mapa" data-plan="${esc(k)}" id="ctaPlanMapa">Probar 14 días</a><small>Al terminar la prueba, nuestro equipo le propone la cuota.</small></div><div class="ml-solo-b"><small class="ml-etq">Qué incluye</small><ul class="ml-incl">${pl.incluye.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></article>`;
      if (pl.aMedida) return `<article class="ml-plan"><b>${esc(pl.nombre)}</b><small>${esc(pl.para || '')}</small><div class="precio">A medida</div><small>Todo Atalaya 360° y el mapa</small><a class="ml-btn ghost" href="index.html#planes">Hablemos</a></article>`;
      const c = P.cuota(P.precio(k, 'mensual', 1));
      return `<article class="ml-plan"><b>${esc(pl.nombre)}</b><small>${esc(pl.para || '')}</small><div class="precio">${pl.tramos ? '<span>desde</span> ' : ''}${esc(P.eur(c.importe))}<span>${esc(c.unidad)}</span></div><small>${pl.clientes ? 'Todo Atalaya 360° y un mapa por empresa cliente: hasta 5, 10 o 15' : 'Todo Atalaya 360° y el mapa'}</small><a class="ml-btn ghost" href="acceso.html?destino=mapa#alta-${esc(k)}" data-plan="${esc(k)}">Probar 14 días</a></article>`;
    }).join('');
  }
  // Con la sesión ya abierta, los botones llevan directamente al mapa
  if (P && P.ready && P.me) P.ready.then(async (modo) => {
    if (modo !== 'server') return;
    try { const u = await P.me(); if (u && P.accessOf(u).ok) document.querySelectorAll('a[data-cta]').forEach((a) => { a.href = 'mapa.html'; if (a.dataset.cta === 'entrar') a.textContent = 'Abrir el mapa'; }); } catch (e) { /* sin sesión */ }
  });
})();
