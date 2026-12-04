/* Atalaya 360° · página del Mapa societario (mapa-societario.html)
   Pinta los planes con los precios de la plataforma (Atalaya.platform.PLANES, los mismos que la página de Atalaya y el
   alta): el mapa está incluido en todos y no tiene precio propio. Cada botón lleva al alta con ?destino=mapa, para que
   después de entrar se llegue al Mapa societario. */
(function () {
  const A = window.Atalaya || {}, P = A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const host = document.getElementById('mlPlanes');
  if (host && P && P.PLANES && P.precio && P.cuota && P.eur) {
    host.innerHTML = Object.keys(P.PLANES).map((k) => {
      const pl = P.PLANES[k];
      if (pl.aMedida) return `<article class="ml-plan"><b>${esc(pl.nombre)}</b><small>${esc(pl.para || '')}</small><div class="precio">A medida</div><a class="ml-btn ghost" href="index.html#planes">Contactar con nuestro equipo</a></article>`;
      const c = P.cuota(P.precio(k, 'mensual', 1));
      return `<article class="ml-plan${pl.destacado ? ' destacado' : ''}"><b>${esc(pl.nombre)}</b><small>${esc(pl.para || '')}</small><div class="precio">${pl.tramos ? '<span>desde</span> ' : ''}${esc(P.eur(c.importe))}<span>${esc(c.unidad)}</span></div><a class="ml-btn ${pl.destacado ? 'solid' : 'ghost'}" href="acceso.html?destino=mapa#alta-${esc(k)}" data-plan="${esc(k)}">Probar 14 días</a></article>`;
    }).join('');
  }
  // Con la sesión ya abierta, los botones llevan directamente al mapa
  if (P && P.ready && P.me) P.ready.then(async (modo) => {
    if (modo !== 'server') return;
    try { const u = await P.me(); if (u && P.accessOf(u).ok) document.querySelectorAll('a[data-cta]').forEach((a) => { a.href = 'mapa.html'; if (a.dataset.cta === 'entrar') a.textContent = 'Abrir el mapa'; }); } catch (e) { /* sin sesión */ }
  });
})();
