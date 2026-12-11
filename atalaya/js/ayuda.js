/* Atalaya 360° · ayuda «?» junto a cada botón o control
 *
 * Uso: cualquier elemento con data-ayuda="Qué pasa al pulsarlo." recibe al lado un pequeño botón «?» que enseña ese texto
 * al pasar el ratón, al llegar con el teclado (foco) y al tocarlo (móvil). Las pestañas (dentro de role="tablist") y los
 * elementos con data-ayuda-dentro no reciben botón aparte: llevan el «?» dibujado dentro (solo CSS) y enseñan la ayuda al
 * pasar el ratón o al llegar con el teclado. Sirve para lo que ya está en la página y para lo que se pinta después (un
 * MutationObserver lo añade solo). Una sola burbuja (role="tooltip", id ayudaBurbuja): el «?» la referencia con
 * aria-describedby y la burbuja solo tiene texto mientras se ve. Va en la capa superior (popover) para quedar por encima de
 * los diálogos modales. Escape la cierra. Estilos en css/ayuda.css.
 */
(function () {
  'use strict';
  if (window.AtalayaAyuda) return;
  const ID = 'ayudaBurbuja';
  const tactil = () => window.matchMedia && window.matchMedia('(hover: none)').matches;
  let burbuja = null, ancla = null, fija = false, temporizador = null;

  function laBurbuja() {
    if (burbuja && burbuja.isConnected) return burbuja;
    burbuja = document.createElement('div');
    burbuja.id = ID; burbuja.className = 'ayuda-burbuja'; burbuja.setAttribute('role', 'tooltip');
    if (typeof burbuja.showPopover === 'function') burbuja.setAttribute('popover', 'manual'); else burbuja.hidden = true;
    document.body.appendChild(burbuja);
    return burbuja;
  }
  const textoDe = (el) => { const d = el && (el._ayudaDe || el); return d && d.getAttribute ? (d.getAttribute('data-ayuda') || '').trim() : ''; };

  function ensenar(el, fijar) {
    const t = textoDe(el); if (!t) return;
    clearTimeout(temporizador);
    const b = laBurbuja();
    // Sin capa superior (navegadores antiguos), la burbuja va dentro del diálogo abierto para no quedar debajo
    if (!b.hasAttribute('popover')) { const d = el.closest('dialog[open]') || document.body; if (b.parentNode !== d) d.appendChild(b); }
    b.textContent = t; ancla = el; fija = !!fijar;
    if (b.hasAttribute('popover')) { try { if (b.matches(':popover-open')) b.hidePopover(); b.showPopover(); } catch (e) { /* ya abierta */ } } else b.hidden = false;
    if (el.classList.contains('ayuda-q')) el.setAttribute('aria-expanded', 'true');
    else el.setAttribute('aria-describedby', ID); // pestañas: la descripción solo mientras se ve
    colocar();
  }
  function ocultar() {
    clearTimeout(temporizador);
    if (!burbuja) return;
    if (burbuja.hasAttribute('popover')) { try { burbuja.hidePopover(); } catch (e) { /* ya cerrada */ } } else burbuja.hidden = true;
    burbuja.textContent = '';
    if (ancla && ancla.classList.contains('ayuda-q')) ancla.setAttribute('aria-expanded', 'false');
    else if (ancla && ancla.getAttribute('aria-describedby') === ID) ancla.removeAttribute('aria-describedby');
    ancla = null; fija = false;
  }
  // Debajo del «?» (o encima si no cabe), sin salirse de la pantalla: 16 px de margen a cada lado
  function colocar() {
    if (!burbuja || !ancla || !ancla.isConnected) return ocultar();
    const r = ancla.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight, m = 16;
    burbuja.style.maxWidth = Math.min(320, W - 2 * m) + 'px';
    const bw = burbuja.offsetWidth, bh = burbuja.offsetHeight;
    let x = r.left + r.width / 2 - bw / 2; x = Math.max(m, Math.min(x, W - m - bw));
    let y = r.bottom + 8; if (y + bh > H - 8 && r.top - 8 - bh > 8) y = r.top - 8 - bh;
    burbuja.style.left = Math.round(x) + 'px'; burbuja.style.top = Math.round(y) + 'px';
  }

  // Pone el «?» a cada elemento con data-ayuda (y quita los que se han quedado sin su control)
  function preparar(raiz) {
    (raiz || document).querySelectorAll('.ayuda-q').forEach((q) => { const d = q._ayudaDe; if (!d || !d.isConnected || q.previousElementSibling !== d) q.remove(); });
    (raiz || document).querySelectorAll('[data-ayuda]').forEach((el) => {
      if (el.closest('[role="tablist"]') || el.hasAttribute('data-ayuda-dentro')) { el.classList.add('ayuda-dentro'); return; }
      let q = el._ayudaQ;
      if (q && q.isConnected && el.nextElementSibling === q) { if (q.hidden !== el.hidden) q.hidden = el.hidden; return; }
      if (!q) {
        q = document.createElement('button');
        q.type = 'button'; q.className = 'ayuda-q'; q.setAttribute('aria-label', 'Ayuda'); q.setAttribute('aria-describedby', ID); q.setAttribute('aria-expanded', 'false');
        q._ayudaDe = el; el._ayudaQ = q;
      }
      if (q.hidden !== el.hidden) q.hidden = el.hidden;
      el.insertAdjacentElement('afterend', q);
    });
  }

  let pendiente = false;
  const observador = new MutationObserver(() => { if (pendiente) return; pendiente = true; Promise.resolve().then(() => { pendiente = false; preparar(); if (ancla && !ancla.isConnected) ocultar(); }); });

  const qDe = (t) => (t && t.closest ? t.closest('.ayuda-q, .ayuda-dentro') : null);
  document.addEventListener('mouseover', (e) => { const q = qDe(e.target); if (q && q !== ancla && !tactil()) ensenar(q, false); });
  document.addEventListener('mouseout', (e) => { const q = qDe(e.target); if (q && q === ancla && !fija && !(e.relatedTarget && q.contains(e.relatedTarget))) ocultar(); });
  document.addEventListener('focusin', (e) => {
    const q = qDe(e.target); if (!q) return;
    // En las pestañas, solo con el teclado (o en pantallas táctiles, unos segundos al tocarlas)
    if (q.classList.contains('ayuda-dentro')) { let vis = true; try { vis = q.matches(':focus-visible'); } catch (x) { /* sin soporte */ } if (vis) ensenar(q, false); else if (tactil()) { ensenar(q, false); temporizador = setTimeout(ocultar, 3500); } return; }
    ensenar(q, false);
  });
  document.addEventListener('focusout', (e) => { const q = qDe(e.target); if (q && q === ancla && !fija) ocultar(); });
  // Tocar o pulsar el «?» la deja abierta (otra vez la cierra); no hace lo que haría el botón de al lado
  document.addEventListener('click', (e) => {
    const q = e.target && e.target.closest ? e.target.closest('.ayuda-q') : null;
    if (q) { e.preventDefault(); e.stopPropagation(); if (ancla === q && fija) ocultar(); else ensenar(q, true); return; }
    if (fija) ocultar();
  }, true);
  // Escape cierra primero la ayuda (y no el diálogo que haya debajo)
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ancla) { ocultar(); e.preventDefault(); e.stopPropagation(); } }, true);
  window.addEventListener('scroll', () => { if (ancla) colocar(); }, true);
  window.addEventListener('resize', () => { if (ancla) colocar(); });

  function arrancar() { preparar(); observador.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ayuda', 'hidden'] }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
  window.AtalayaAyuda = { preparar, ensenar, ocultar };
})();
