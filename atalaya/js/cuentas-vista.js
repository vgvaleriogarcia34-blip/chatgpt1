/* Atalaya 360° · Cuenta con roles · vista de la copia publicada para el cliente
 * La usan cuentas.html (lo que ve la persona del cliente) y accesos.html (la vista previa del titular o del consultor,
 * igual que la verá el cliente). Solo pinta lo que trae la copia: el servidor ya ha quitado lo que ese papel no puede ver.
 * Todo el texto se pinta con textContent (nunca como HTML).
 */
(function () {
  'use strict';
  const A = (window.Atalaya = window.Atalaya || {});
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach((k) => { if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k))); });
    return e;
  };
  const fecha = (iso) => { try { return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  const PRIO = { alta: 'Prioridad alta', media: 'Prioridad media', baja: 'Prioridad baja' };
  const NIVEL = { rojo: 'Riesgo alto', ambar: 'Riesgo medio', verde: 'Riesgo bajo' };

  function pintar(el, c, opts) {
    opts = opts || {};
    const mapa = c.mapa || null, docs = (col) => (mapa ? Object.entries(mapa).filter(([k]) => k.startsWith(col + '/')).map(([, v]) => v) : []);
    const socs = docs('sociedades'), nombreSoc = (id) => { const s = socs.find((x) => x.id === id); return s ? s.corto || s.nombre : ''; };
    const cab = h('header', { class: 'cv-cab' },
      h('div', { class: 'cv-sello' }, h('span', { class: 'cv-chip', text: 'Solo lectura' }), c.previa ? h('span', { class: 'cv-chip cv-previa', text: 'Vista previa: así lo verá el cliente' }) : null),
      h('h2', { class: 'cv-tit', text: c.nombre || 'Grupo' }),
      h('p', { class: 'small muted cv-ver', text: c.previa ? `Versión ${c.version} · todavía sin publicar` : `Versión ${c.version} · publicada el ${fecha(c.fecha)}${c.autor && c.autor.nombre ? ' por ' + c.autor.nombre : ''}` }));
    const partes = [cab];
    if (c.situacion) {
      const r = c.situacion.resumen || {};
      partes.push(h('section', { class: 'cv-sec', 'aria-labelledby': 'cvSit' },
        h('h3', { id: 'cvSit', text: 'Situación' }),
        c.situacion.texto ? h('p', { class: 'cv-texto', text: c.situacion.texto }) : h('p', { class: 'small muted', text: 'Sin resumen escrito en esta versión.' }),
        h('dl', { class: 'cv-kpis' },
          [['Sociedades', r.sociedades], ['Con escrituras', r.documentadas], ['Riesgos abiertos', r.riesgosAbiertos], ['Documentos pendientes', r.pendientes], ['Actas firmadas', r.actasFirmadas]]
            .filter(([, v]) => v != null).map(([t, v]) => h('div', {}, h('dt', { text: t }), h('dd', { text: String(v) }))))));
    }
    if (c.pendientes) {
      partes.push(h('section', { class: 'cv-sec', 'aria-labelledby': 'cvPend' },
        h('h3', { id: 'cvPend', text: 'Documentos pendientes' }),
        c.pendientes.length ? h('ul', { class: 'cv-lista' }, c.pendientes.map((f) => h('li', {}, h('b', { text: f.documento || 'Documento' }), h('span', { class: 'small muted', text: [f.sociedad, PRIO[f.prioridad], f.para].filter(Boolean).join(' · ') }))))
          : h('p', { class: 'small muted', text: 'No hay documentos pendientes en esta versión.' })));
    }
    if (mapa) {
      const riesgos = docs('riesgos').filter((x) => x.estado !== 'resuelto'), actas = docs('actas');
      partes.push(h('section', { class: 'cv-sec', 'aria-labelledby': 'cvMapa' },
        h('h3', { id: 'cvMapa', text: 'Mapa societario' }),
        opts.enlaceMapa ? h('p', {}, h('a', { class: 'btn solid', href: opts.enlaceMapa, id: 'cvVerMapa', 'data-ayuda': 'Abre el dibujo del grupo con las sociedades, sus socios y los riesgos publicados. Es la misma copia: solo lectura, no cambia nada.' }, 'Ver el mapa')) : null,
        h('ul', { class: 'cv-lista' }, socs.map((s) => h('li', {}, h('b', { text: s.nombre || s.corto || 'Sociedad' }),
          h('span', { class: 'small muted', text: (s.socios || []).filter((x) => x.nombre).map((x) => `${x.nombre}${x.pct != null ? ' ' + String(x.pct).replace('.', ',') + ' %' : ''}`).join(' · ') || (s.documentada ? '' : 'Sin escrituras') })))),
        riesgos.length ? h('div', {}, h('h4', { text: 'Riesgos publicados' }), h('ul', { class: 'cv-lista' }, riesgos.map((x) => h('li', {}, h('b', { text: x.titulo || 'Riesgo' }), h('span', { class: 'small muted', text: [nombreSoc(x.soc), NIVEL[x.nivel], x.accion].filter(Boolean).join(' · ') }))))) : null,
        actas.length ? h('div', {}, h('h4', { text: 'Actas firmadas' }), h('ul', { class: 'cv-lista' }, actas.map((x) => h('li', {}, h('b', { text: x.titulo || 'Acta' }), h('span', { class: 'small muted', text: [nombreSoc(x.soc), x.fecha ? fecha(x.fecha) : '', x.estado === 'entregada' ? 'Entregada' : 'Firmada'].filter(Boolean).join(' · ') }))))) : null));
    }
    el.replaceChildren(h('article', { class: 'cv glass' }, partes));
  }
  A.copiaVista = { pintar, h, fecha };
})();
