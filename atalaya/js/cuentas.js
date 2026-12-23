/* Atalaya 360° · Cuenta con roles · cuentas.html
 * La persona elige en qué cuenta entra. Con un papel de cliente ve, en solo lectura, lo que se ha publicado para ella
 * (situación, documentos pendientes y mapa societario, según su papel). Con el papel de consultor entra a trabajar en la
 * cuenta (la pestaña manda esa cuenta en cada petición: P.ponerCuenta). Nada se decide aquí: el servidor comprueba cada
 * petición (server/cuentas.mjs).
 */
(function () {
  'use strict';
  const P = window.Atalaya.platform, V = window.Atalaya.copiaVista, h = V.h;
  const main = document.getElementById('cuMain');
  const con = (cuenta) => ({ headers: { 'X-Atalaya-Cuenta': cuenta } });
  const aviso = (t) => main.replaceChildren(h('div', { class: 'cu-caja glass' }, h('p', { text: t })));

  async function inicio() {
    await P.ready;
    let yo = null; try { yo = (await P.api('/me', { headers: { 'X-Atalaya-Cuenta': '' } })).user; } catch (e) { /* sin sesión */ }
    if (!yo) { location.href = 'acceso.html'; return; }
    const cabYo = document.getElementById('cuYo');
    cabYo.replaceChildren(h('span', { class: 'small muted', text: yo.email }), h('button', { class: 'btn ghost small', type: 'button', id: 'cuSalir', onclick: () => P.logout() }, 'Cerrar sesión'));
    let r; try { r = await P.api('/cuentas', { headers: { 'X-Atalaya-Cuenta': '' } }); } catch (e) { aviso('No se han podido cargar sus accesos: ' + e.message); return; }
    const elegida = (location.hash.match(/^#c=([\w-]+)/) || [])[1];
    const activas = r.cuentas.filter((c) => c.estado === 'activo');
    if (elegida && activas.some((c) => c.cuenta === elegida && !c.trabaja)) return abrir(activas.find((c) => c.cuenta === elegida), r);
    if (!elegida && !r.propia && activas.length === 1 && !activas[0].trabaja && !r.cuentas.some((c) => c.estado === 'invitado')) return abrir(activas[0], r);
    lista(r);
  }

  function lista(r) {
    const tarjetas = r.cuentas.map((c) => h('li', { class: 'cu-cuenta glass' },
      h('div', {}, h('b', { text: c.nombre }), h('span', { class: 'small muted', text: `${c.nombreRol}${c.estado === 'invitado' ? ' · invitación pendiente' : ''}` })),
      c.estado === 'invitado'
        ? h('button', { class: 'btn solid', type: 'button', 'data-aceptar': c.cuenta, 'data-ayuda': 'Acepta el acceso que le han dado a esta cuenta. Hasta que lo acepte no ve nada de ella.', onclick: async (e) => { e.currentTarget.disabled = true; try { await P.api('/cuentas/' + encodeURIComponent(c.cuenta) + '/aceptar', { method: 'POST', body: '{}', headers: { 'X-Atalaya-Cuenta': '' } }); location.reload(); } catch (x) { aviso(x.message); } } }, 'Aceptar la invitación')
        : c.trabaja
          ? h('button', { class: 'btn solid', type: 'button', 'data-trabajar': c.cuenta, 'data-ayuda': 'Entra a trabajar en esta cuenta con su papel de consultor: solo en las empresas que le han asignado.', onclick: () => { P.ponerCuenta(c.cuenta); location.href = 'mapa.html'; } }, 'Trabajar en esta cuenta')
          : h('a', { class: 'btn solid', href: '#c=' + c.cuenta, 'data-entrar': c.cuenta, 'data-ayuda': 'Abre lo que se ha publicado para usted en esta cuenta. Es solo lectura.', onclick: (e) => { e.preventDefault(); history.replaceState(null, '', '#c=' + c.cuenta); abrir(c, r); } }, 'Entrar')));
    if (r.propia) tarjetas.unshift(h('li', { class: 'cu-cuenta glass' }, h('div', {}, h('b', { text: r.nombrePropia || 'Su cuenta' }), h('span', { class: 'small muted', text: 'Su propia cuenta' })), h('a', { class: 'btn', href: 'portal.html', onclick: () => P.ponerCuenta(null) }, 'Ir a su cuenta')));
    main.replaceChildren(h('section', { class: 'cu-sec' }, h('div', { class: 'eyebrow', text: 'Sus accesos' }), h('h1', { class: 'cu-tit', text: 'Cuentas a las que tiene acceso' }),
      tarjetas.length ? h('ul', { class: 'cu-cuentas' }, tarjetas) : h('p', { class: 'muted', text: 'Todavía no tiene acceso a ninguna cuenta. Si le han invitado, abra el enlace del correo o pida a quien le invitó que lo revise.' })));
  }

  async function abrir(c, r) {
    P.ponerCuenta(null);
    main.replaceChildren(h('p', { class: 'muted', text: 'Cargando…' }));
    let pub; try { pub = await P.api('/publicado', con(c.cuenta)); } catch (e) { aviso(e.status === 404 ? 'Ya no tiene acceso a esta cuenta.' : e.message); return; }
    const cab = h('section', { class: 'cu-sec' },
      h('div', { class: 'eyebrow', text: 'Grupo · solo lectura' }), h('h1', { class: 'cu-tit', text: pub.nombreCuenta }),
      h('p', { class: 'small muted', text: `Su papel: ${pub.nombreRol}. Ve lo que se ha publicado para usted; no puede cambiar nada.` }),
      (r.cuentas.length > 1 || r.propia) ? h('p', {}, h('a', { class: 'btn ghost small', href: 'cuentas.html', onclick: (e) => { e.preventDefault(); history.replaceState(null, '', 'cuentas.html'); lista(r); } }, 'Cambiar de cuenta')) : null);
    const cuerpo = h('div', { class: 'cu-copias' });
    main.replaceChildren(cab, cuerpo);
    if (!pub.empresas.length) { cuerpo.append(h('div', { class: 'cu-caja glass' }, h('p', { text: 'Todavía no se ha publicado nada para usted. Cuando su consultor publique la situación del grupo, la verá aquí.' }))); return; }
    for (const e of pub.empresas) {
      const hueco = h('div', { class: 'cu-copia' }); cuerpo.append(hueco);
      try {
        const copia = await P.api('/publicado/' + encodeURIComponent(e.empresa), con(c.cuenta));
        V.pintar(hueco, copia, { enlaceMapa: copia.mapa ? `mapa.html?copia=${encodeURIComponent(e.empresa)}&cuenta=${encodeURIComponent(c.cuenta)}` : null });
      } catch (x) { hueco.replaceChildren(h('p', { class: 'muted', text: 'No se ha podido abrir esta copia: ' + x.message })); }
    }
  }
  inicio();
})();
