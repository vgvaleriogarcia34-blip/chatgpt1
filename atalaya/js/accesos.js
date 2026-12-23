/* Atalaya 360° · Cuenta con roles · accesos.html (titular de la cuenta y, en la parte de copias, el consultor)
 *  · Personas con acceso: invitar por correo con un papel, empresas y módulos; cambiar el papel o el alcance; revocar.
 *    Nadie tiene acceso hasta que acepta, y una revocación vale para la siguiente petición.
 *  · Copias para el cliente: por empresa, qué riesgos ve el cliente y un resumen de la situación; vista previa igual que la
 *    verá el cliente (por papel); «Publicar para el cliente» guarda una versión nueva; «Retirar» la quita en el acto.
 * El servidor comprueba todo (server/cuentas.mjs); esta página solo lo enseña.
 */
(function () {
  'use strict';
  const A = window.Atalaya, P = A.platform, V = A.copiaVista, h = V.h;
  const main = document.getElementById('acMain');
  let M = null; // { miembros, roles, matriz, nombresModulos, empresas }
  const nombreEmp = (id) => { const e = ((M && M.empresas) || EMPRESAS).find((x) => x.id === id); return e ? e.nombre : id; };
  let EMPRESAS = [];
  const msg = (el, t, ok) => { el.textContent = t; el.style.color = ok ? 'var(--go)' : 'var(--stop)'; };

  async function inicio() {
    const ok = await P.guard(); if (!ok) return;
    P.mountAccount(document.getElementById('account'));
    if (A.sky) A.sky();
    if (P.user && P.user.demo) { main.replaceChildren(h('div', { class: 'cu-caja glass' }, h('p', { text: 'La cuenta de demostración no tiene personas con acceso ni copias para clientes.' }))); return; }
    const partes = [h('section', { class: 'cu-sec' }, h('div', { class: 'eyebrow', text: 'Su cuenta' }), h('h1', { class: 'cu-tit', text: 'Personas con acceso y copias para el cliente' }),
      h('p', { class: 'small muted', text: 'Cada persona entra con su propio usuario y ve solo lo que permite su papel. Los papeles de cliente leen únicamente la copia que usted publica; nunca el trabajo interno.' }),
      h('p', {}, h('a', { class: 'btn ghost small', href: 'cuentas.html' }, 'Cuentas de otras personas a las que tiene acceso')))];
    const secM = h('section', { class: 'cu-sec', id: 'acMiembros' }), secC = h('section', { class: 'cu-sec', id: 'acCopias' });
    main.replaceChildren(...partes, secM, secC);
    try { M = await P.api('/accesos/miembros'); EMPRESAS = M.empresas; pintarMiembros(secM); } catch (e) { secM.remove(); }
    await pintarCopias(secC);
  }

  /* ---------- Personas con acceso ---------- */
  function casillasEmpresas(nombre, sel) {
    const todas = sel === 'todas';
    const caja = h('fieldset', { class: 'cu-fs' }, h('legend', { text: 'Empresas' }),
      h('label', { class: 'cu-check' }, h('input', { type: 'checkbox', name: nombre + '-todas', checked: todas }), 'Todas, también las que se añadan'),
      ...EMPRESAS.map((e) => h('label', { class: 'cu-check' }, h('input', { type: 'checkbox', name: nombre, value: e.id, checked: !todas && Array.isArray(sel) && sel.includes(e.id) }), e.nombre)));
    return caja;
  }
  const leerEmpresas = (form, nombre) => (form.querySelector(`[name="${nombre}-todas"]`).checked ? 'todas' : [...form.querySelectorAll(`[name="${nombre}"]:checked`)].map((x) => x.value));
  function casillasModulos(form, rol, sel) {
    const caja = form.querySelector('[data-modulos]'); const mods = (M.roles.find((r) => r.rol === rol) || {}).modulos || [];
    caja.replaceChildren(h('legend', { text: 'Módulos (todos los de su papel si no marca ninguno)' }), ...mods.map((m) => h('label', { class: 'cu-check' }, h('input', { type: 'checkbox', name: 'modulo', value: m, checked: Array.isArray(sel) && sel.includes(m) }), M.nombresModulos[m] || m)));
  }
  const leerModulos = (form) => { const v = [...form.querySelectorAll('[name="modulo"]:checked')].map((x) => x.value); return v.length ? v : null; };
  const selRol = (valor) => h('select', { class: 'input', name: 'rol', 'aria-label': 'Papel' }, M.roles.map((r) => h('option', { value: r.rol, selected: r.rol === valor, text: r.nombre })));

  function pintarMiembros(sec) {
    const filas = M.miembros.map((m) => {
      const fila = h('li', { class: 'cu-miembro glass', 'data-miembro': m.email },
        h('div', {}, h('b', { text: m.nombre || m.email }), h('span', { class: 'small muted', text: `${m.email} · ${m.nombreRol} · ${m.empresas === 'todas' ? 'todas las empresas' : m.empresas.map(nombreEmp).join(', ')}${m.modulos ? ' · ' + m.modulos.map((x) => M.nombresModulos[x] || x).join(', ') : ''}` }),
          h('span', { class: 'cu-estado cu-' + m.estado, text: { invitado: 'Invitación pendiente', activo: 'Con acceso', revocado: 'Acceso revocado' }[m.estado] || m.estado })),
        m.estado === 'revocado' ? null : h('div', { class: 'cu-acc' },
          h('button', { class: 'btn small', type: 'button', 'data-cambiar': m.persona, 'data-ayuda': 'Cambia el papel, las empresas o los módulos de esta persona. Vale desde su siguiente petición.', onclick: () => editar(fila, m) }, 'Cambiar'),
          h('button', { class: 'btn ghost small', type: 'button', 'data-revocar': m.persona, 'data-ayuda': 'Quita el acceso de esta persona a su cuenta en el acto. Queda en el registro de actividad.', onclick: async (e) => {
            const b = e.currentTarget; if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Pulse otra vez para revocar'; return; }
            try { await P.api('/accesos/miembros/' + encodeURIComponent(m.persona) + '/revocar', { method: 'POST', body: '{}' }); M = await P.api('/accesos/miembros'); pintarMiembros(sec); } catch (x) { P.toast(x.message, 6000); }
          } }, 'Revocar')));
      return fila;
    });
    const form = h('form', { class: 'cu-form glass', id: 'acInvitar' },
      h('h3', { text: 'Invitar a una persona' }),
      h('div', { class: 'cu-fila' }, h('label', {}, 'Correo', h('input', { class: 'input', type: 'email', name: 'email', required: true, autocomplete: 'off' })), h('label', {}, 'Nombre', h('input', { class: 'input', type: 'text', name: 'nombre', autocomplete: 'off' })), h('label', {}, 'Papel', selRol('direccion_cliente'))),
      casillasEmpresas('empresa', []), h('fieldset', { class: 'cu-fs', 'data-modulos': '' }),
      h('div', { class: 'cu-fila' }, h('button', { class: 'btn solid', type: 'submit', id: 'acInvitarBtn', 'data-ayuda': 'Envía la invitación por correo. La persona no ve nada hasta que entra y la acepta. Si no hay correo configurado, le damos el enlace para que lo envíe usted.' }, 'Invitar'), h('small', { 'data-msg': '' })),
      h('p', { class: 'small muted', text: 'Consultor: trabaja en las empresas asignadas (sin plan, pagos ni personas con acceso). Dirección del cliente: lee el mapa, la situación y los documentos pendientes publicados. Equipo del cliente: lee la situación y los documentos pendientes publicados.' }));
    casillasModulos(form, 'direccion_cliente', null);
    form.rol.onchange = () => casillasModulos(form, form.rol.value, null);
    form.onsubmit = async (e) => {
      e.preventDefault(); const out = form.querySelector('[data-msg]');
      try {
        const r = await P.api('/accesos/miembros', { method: 'POST', body: JSON.stringify({ email: form.email.value.trim(), nombre: form.nombre.value.trim(), rol: form.rol.value, empresas: leerEmpresas(form, 'empresa'), modulos: leerModulos(form) }) });
        M = await P.api('/accesos/miembros'); pintarMiembros(sec);
        const o = sec.querySelector('#acInvitar [data-msg]');
        if (r.enviado) msg(o, 'Invitación enviada por correo.', true);
        else { msg(o, 'No hay correo configurado: copie este enlace y envíeselo usted.', true); o.after(h('input', { class: 'input cu-enlace', readonly: true, value: r.enlace, 'aria-label': 'Enlace de la invitación' })); }
      } catch (x) { msg(out, x.message); }
    };
    sec.replaceChildren(h('h2', { text: 'Personas con acceso' }), filas.length ? h('ul', { class: 'cu-cuentas' }, filas) : h('p', { class: 'small muted', text: 'Todavía no ha dado acceso a nadie: solo usted entra en su cuenta.' }), form);
  }
  function editar(fila, m) {
    const f = h('form', { class: 'cu-form' }, h('div', { class: 'cu-fila' }, h('label', {}, 'Papel', selRol(m.rol))), casillasEmpresas('e-' + m.persona, m.empresas), h('fieldset', { class: 'cu-fs', 'data-modulos': '' }),
      h('div', { class: 'cu-fila' }, h('button', { class: 'btn solid small', type: 'submit' }, 'Guardar'), h('small', { 'data-msg': '' })));
    casillasModulos(f, m.rol, m.modulos); f.rol.onchange = () => casillasModulos(f, f.rol.value, null);
    f.onsubmit = async (e) => { e.preventDefault(); try { await P.api('/accesos/miembros/' + encodeURIComponent(m.persona), { method: 'PATCH', body: JSON.stringify({ rol: f.rol.value, empresas: leerEmpresas(f, 'e-' + m.persona), modulos: leerModulos(f) }) }); M = await P.api('/accesos/miembros'); pintarMiembros(document.getElementById('acMiembros')); } catch (x) { msg(f.querySelector('[data-msg]'), x.message); } };
    fila.append(f);
  }

  /* ---------- Copias para el cliente ---------- */
  async function pintarCopias(sec) {
    let r; try { r = await P.api('/accesos/copias'); } catch (e) { sec.replaceChildren(h('p', { class: 'muted', text: e.message })); return; }
    if (!EMPRESAS.length) EMPRESAS = r.copias.map((c) => ({ id: c.empresa, nombre: c.nombre }));
    sec.replaceChildren(h('h2', { text: 'Copias para el cliente' }),
      h('p', { class: 'small muted', text: 'El cliente no ve su trabajo: ve la copia que usted publica de cada empresa (mapa societario en lectura, situación y documentos pendientes). Nunca incluye notas internas, transcripciones, lecturas de escrituras, páginas, borradores ni conversaciones con la IA.' }),
      h('ul', { class: 'cu-cuentas' }, r.copias.map((c) => h('li', { class: 'cu-cuenta glass', 'data-copia': c.empresa },
        h('div', {}, h('b', { text: c.nombre }), h('span', { class: 'small muted', text: c.publicada ? `Publicada · versión ${c.version} · ${V.fecha(c.fecha)}${c.autor ? ' · ' + c.autor.nombre : ''}` : c.version ? `Retirada (última versión ${c.version})` : 'Sin publicar' })),
        h('button', { class: 'btn', type: 'button', 'data-preparar': c.empresa, 'data-ayuda': 'Elige qué riesgos verá el cliente, escribe la situación y enseña la vista previa exactamente como la verá. No publica nada hasta que pulse «Publicar para el cliente».', onclick: () => preparar(c.empresa) }, 'Preparar la copia')))),
      h('div', { id: 'acPanel' }));
  }
  async function preparar(emp, rol) {
    const panel = document.getElementById('acPanel');
    panel.replaceChildren(h('p', { class: 'muted', text: 'Preparando la vista previa…' }));
    let d; try { d = await P.api('/accesos/copias/' + encodeURIComponent(emp) + (rol ? '?rol=' + rol : '')); } catch (e) { panel.replaceChildren(h('p', { class: 'muted', text: e.message })); return; }
    const form = h('form', { class: 'cu-form glass', id: 'acAjustes' },
      h('h3', { text: 'Copia para el cliente · ' + nombreEmp(emp) }),
      h('fieldset', { class: 'cu-fs' }, h('legend', { text: 'Riesgos que verá el cliente (los no marcados se quedan internos)' }),
        d.riesgos.length ? d.riesgos.map((x) => h('label', { class: 'cu-check' }, h('input', { type: 'checkbox', name: 'riesgo', value: x.id, checked: x.visible }), `${x.titulo || x.id}${x.estado === 'resuelto' ? ' (resuelto)' : ''}`)) : h('p', { class: 'small muted', text: 'Este mapa no tiene riesgos.' })),
      h('label', { class: 'cu-bloque' }, 'Situación (texto breve que leerá el cliente)', h('textarea', { class: 'input', name: 'situacion', rows: '4', maxlength: '4000' }, d.ajustes.situacion || '')),
      h('div', { class: 'cu-fila' },
        h('button', { class: 'btn', type: 'submit', id: 'acGuardarAj', 'data-ayuda': 'Guarda los riesgos visibles y la situación y actualiza la vista previa. No publica nada.' }, 'Guardar y ver la vista previa'),
        h('label', {}, 'Ver como', h('select', { class: 'input', name: 'rolPrevia', 'aria-label': 'Papel de la vista previa' }, [['direccion_cliente', 'Dirección del cliente'], ['equipo_cliente', 'Equipo del cliente']].map(([v, t]) => h('option', { value: v, selected: v === d.rolPrevia, text: t })))),
        h('small', { 'data-msg': '' })));
    form.rolPrevia.onchange = () => preparar(emp, form.rolPrevia.value);
    form.onsubmit = async (e) => { e.preventDefault(); try { await guardarAjustes(emp, form); await preparar(emp, form.rolPrevia.value); } catch (x) { msg(form.querySelector('[data-msg]'), x.message); } };
    const previa = h('div', { class: 'cu-copia', id: 'acPrevia' });
    V.pintar(previa, d.previa, { enlaceMapa: d.previa.mapa ? `mapa.html?copia=${encodeURIComponent(emp)}&previa=1&rol=${d.rolPrevia}` : null });
    const acciones = h('div', { class: 'cu-fila cu-publicar' },
      h('button', { class: 'btn solid', type: 'button', id: 'acPublicar', 'data-ayuda': 'Guarda lo de arriba y publica una versión nueva de la copia. El cliente la ve desde su siguiente petición; las versiones anteriores quedan en el historial.', onclick: async () => {
        try { await guardarAjustes(emp, form); const r = await P.api('/accesos/copias/' + encodeURIComponent(emp) + '/publicar', { method: 'POST', body: '{}' }); P.toast(`Publicada la versión ${r.estado.version}.`, 5000); await pintarCopias(document.getElementById('acCopias')); await preparar(emp); } catch (x) { P.toast(x.message, 6000); }
      } }, 'Publicar para el cliente'),
      d.estado.publicada ? h('button', { class: 'btn ghost', type: 'button', id: 'acRetirar', 'data-ayuda': 'Retira la copia publicada: el cliente deja de verla en su siguiente petición. Puede volver a publicarla cuando quiera.', onclick: async () => {
        try { await P.api('/accesos/copias/' + encodeURIComponent(emp) + '/retirar', { method: 'POST', body: '{}' }); P.toast('Copia retirada.', 5000); await pintarCopias(document.getElementById('acCopias')); await preparar(emp); } catch (x) { P.toast(x.message, 6000); }
      } }, 'Retirar la copia') : null,
      h('span', { class: 'small muted', text: d.estado.version ? `Versión vigente: ${d.estado.publicada ? d.estado.version : 'ninguna (retirada)'}` : 'Aún no se ha publicado ninguna versión.' }));
    document.getElementById('acPanel').replaceChildren(form, h('h3', { class: 'cu-previa-t', text: 'Vista previa' }), previa, acciones);
    document.getElementById('acPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const guardarAjustes = (emp, form) => P.api('/accesos/copias/' + encodeURIComponent(emp) + '/ajustes', { method: 'PUT', body: JSON.stringify({ riesgosVisibles: [...form.querySelectorAll('[name="riesgo"]:checked')].map((x) => x.value), situacion: form.situacion.value }) });
  inicio();
})();
