/* Atalaya 360° · Rumbo · tarjeta del puesto de mando
   La etapa de la empresa y sus dos cifras, de la última medición guardada (clave «nota»): no recalcula nada. */
(function () {
  const A = window.Atalaya, P = A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pintar = async () => {
    const host = document.getElementById('ptRumbo'); if (!host || !P.user || (P.soloMapa && P.soloMapa(P.user))) return;
    let g = null; try { const n = await P.loadData('nota'); g = n && n._global; } catch (e) { g = null; }
    const r = g && g.rumbo, f = g && g.fecha ? new Date(g.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
    const cifra = (n, v) => `<span><small>${n}</small><b>${v == null ? '—' : v}</b></span>`;
    host.innerHTML = `<a class="rb-tarj" href="rumbo.html"><span class="rb-tarj-t"><small>Rumbo de la empresa</small><b>${r && r.i >= 0 ? esc(r.etapa) : 'Descubra en qué etapa está'}</b>
      <em>${r && r.i >= 0 ? `Medido el ${esc(f)} · ver adónde va y qué hacer ahora` : 'Autonomía, excelencia y previsión con los datos de la empresa'}</em></span>${r && r.i >= 0 ? cifra('Autonomía', r.a) + cifra('Excelencia', r.e) : ''}<i aria-hidden="true">→</i></a>`;
    host.hidden = false;
  };
  // El puesto de mando valida la sesión antes: se espera a que haya usuario y empresa
  let n = 0; const esperar = () => { if (P.user && P.access) { pintar().catch(() => {}); return; } if (n++ < 60) setTimeout(esperar, 250); };
  esperar();
})();
