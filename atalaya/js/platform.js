/* Atalaya · Plataforma: cuentas, control de acceso, uso y datos por usuario.
 *
 * Dos modos:
 *  - «server»: hay un servidor Atalaya (carpeta server/) que responde en /api. Cuentas, sesiones,
 *    horas de uso y datos se guardan en el servidor. Es el modo para comercializar.
 *  - «local»: no hay servidor (por ejemplo, abriendo los ficheros o en una vista previa). Todo se guarda
 *    solo en este navegador. Sirve para demostraciones: no protege nada de verdad.
 */
(function () {
  const A = (window.Atalaya = window.Atalaya || {});
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    // Si el navegador se queda sin sitio no se calla: se avisa en la banda de guardado (lo demás, sin almacenamiento, se ignora)
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (lleno(e)) sinSitio(); return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } }
  };
  const lleno = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  const today = () => new Date().toISOString().slice(0, 10);
  const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* Planes comerciales. Precios de ejemplo: ajústalos aquí y en server/config.json. */
  /* Planes. «empresas» es el límite de empresas o sociedades de la cuenta; Grupos cobra por tramos según cuántas tenga.
     Pago anual: un 30 % de descuento sobre el precio mensual, pagando el año por adelantado. */
  const PLANES = {
    /* Mapa societario: el producto suelto de la página mapa-societario.html. La cuenta solo abre el mundo del Mapa
       societario. Su precio no se publica («consultar»): se da de alta con la prueba de 14 días y, para seguir, nuestro
       equipo concede el acceso con la cuota pactada. Una empresa: un grupo familiar con todas sus sociedades en el mapa. */
    mapa: { nombre: 'Mapa societario', precio: null, periodo: 'mes', empresas: 1, soloMapa: true, aMedida: true, consultar: true, para: 'Para ordenar la estructura societaria de un grupo familiar', incluye: ['Mapa societario: quién es dueño de qué, sacado de las escrituras', 'Riesgos con la página exacta de la escritura, supuestos y documentación que falta', 'Cuentas, inmuebles, movimientos e inspección tributaria', 'Informes para la asesoría y actas con firma digital', 'Lectura de escrituras y cuentas con IA, con contador de uso', 'Un grupo familiar con todas sus sociedades'] },
    /* Esencial ya no se ofrece (ni en las páginas de planes, ni en el alta, ni en «Mi plan», ni en los códigos de prueba).
       Se conserva para las cuentas que lo tienen, que siguen igual; la administración lo ve como «Esencial (antiguo, no se ofrece)». */
    esencial: { nombre: 'Esencial', retirado: true, precio: 49, periodo: 'mes', empresas: 1, para: 'Para estudiar una inversión', incluye: ['Simulador de inversión y crecimiento', 'Horizonte 3D y cinco escenarios', 'Semáforos con horquillas y plan de corrección', 'Informe de decisión', '1 empresa'] },
    profesional: { nombre: 'Profesional', precio: 129, periodo: 'mes', empresas: 1, destacado: true, para: 'Para diagnosticar su empresa y decidir', incluye: ['Simulador de inversión y crecimiento: horizonte 3D, cinco escenarios, semáforos e informe de decisión', 'Sistema estratégico completo: 22 módulos en cinco áreas, zona de origen de datos e informes 360', 'Análisis de cuentas de varios años', 'Asistente con voz', '1 empresa'] },
    // Consultora cobra por tramos de empresas cliente: la empresa principal (la del propio consultor) no cuenta ni para el límite ni para el tramo
    consultora: { nombre: 'Consultora', precio: 349, periodo: 'mes', empresas: 15, clientes: true, para: 'Para consultores y asesorías', tramos: [{ hasta: 5, precio: 349, n: 'Hasta 5 empresas cliente' }, { hasta: 10, precio: 549, n: 'De 6 a 10 empresas cliente' }, { hasta: 15, precio: 749, n: 'De 11 a 15 empresas cliente' }], incluye: ['Todo lo de Profesional', 'Mapa societario de cada empresa: socios, escrituras leídas con IA, riesgos, cuentas y actas', 'Personas y equipos: DISC, aportaciones al equipo, eneagrama, encaje persona-puesto, liderazgo y tablillas de entrenamiento', 'Auditoría integral: primera sesión como un triaje, auditoría por áreas y plan de intervención con sus sesiones', 'Hasta 15 empresas cliente, cada una con su ficha y sus datos por separado; su propia empresa no cuenta', 'Mapa de empresas y vista de cartera de clientes', 'Acompañamiento en la puesta en marcha'] },
    // Grupos se contrata a medida con el equipo: no se publica precio. Los tramos quedan como referencia interna de administración
    // Grupos lo incluye todo: lo de Consultora (personas, auditoría integral, cuaderno del consultor y cartera de clientes) y el grupo empresarial
    grupos: { nombre: 'Grupos', precio: 690, periodo: 'mes', empresas: Infinity, grupo: true, clientesGrupo: true, aMedida: true, para: 'Para holdings y grupos familiares', tramos: [{ hasta: 5, precio: 690, n: 'De 1 a 5 sociedades' }, { hasta: 10, precio: 970, n: 'De 6 a 10 sociedades' }, { hasta: Infinity, precio: 1790, n: 'Más de 10 sociedades' }], incluye: ['Todo lo de Consultora: mapa societario, personas y equipos, auditoría integral con su lectura con IA, cuaderno del consultor y cartera de clientes', 'Estructuras de holding: sociedad dominante, filiales y participaciones, con su mapa', 'Grupo empresarial: consolidado con eliminaciones intragrupo, comparativa y tesorería entre sociedades', 'Informes del grupo e informe 360 de cada sociedad', 'Plan estratégico de toda la corporación: objetivos de la holding en cascada a cada sociedad', 'Sociedades y empresas cliente sin límite, con acompañamiento de nuestro equipo'] }
  };
  const DTO_ANUAL = 0.30;
  const PRUEBA_DIAS = 14;

  const P = (A.platform = { mode: 'local', user: null, PLANES, PRUEBA_DIAS, DTO_ANUAL });
  /* Versión de la aplicación (va en las copias de datos) */
  P.VERSION = '2.1.0';
  /* Pago al terminar la prueba. Vacío: se ofrece «Le enviaremos el enlace de pago» con el formulario de solicitud.
     PAGO_URLS admite un enlace por plan ('profesional') o por plan y periodo ('profesional-anual'); manda el más concreto. */
  P.PAGO_URL = '';
  P.PAGO_URLS = { esencial: '', profesional: '', consultora: '' };
  P.pagoUrl = (plan, periodo) => P.PAGO_URLS[plan + '-' + (periodo || 'mensual')] || P.PAGO_URLS[plan] || P.PAGO_URL || '';
  /* Contacto directo (pantalla de pago y avisos). El correo, vacío hasta que se configure */
  P.CONTACTO = { telefono: '+34 678 447 296', email: '', web: 'https://businessavance.es', respuesta: 'en 24 horas laborables' };
  const r2 = (x) => Math.round(x * 100) / 100;
  /* Lo que cuenta para el límite y el tramo de un plan, a partir del total de empresas reales de la cuenta (sin la empresa
     modelo): en Consultora, solo las empresas cliente (la principal, la del propio consultor, no cuenta); en los demás, todas */
  // Sociedades de un cliente («grupo» = id de su ficha): el grupo entero es un cliente. Como esSociedadDe en server/server.mjs
  P.esSociedadDe = (e, lista) => !!(e && e.grupo && e.id !== 'principal' && (lista || []).some((p) => p && p.id === e.grupo && p.id !== 'principal' && p.id !== e.id && !p.grupo && !p.modelo));
  P.sueltas = (lista) => (lista || []).filter((e) => e && !e.modelo && !P.esSociedadDe(e, lista));
  P.nCuenta = (plan, total) => { total = Math.max(0, +total || 0); return PLANES[plan] && PLANES[plan].clientes ? Math.max(0, total - 1) : total; };
  P.tramoDe = (plan, n) => { const p = PLANES[plan]; return p && p.tramos ? p.tramos.find((x) => (n || 1) <= x.hasta) || p.tramos[p.tramos.length - 1] : null; };
  /* Número con el que se calcula la cuota de una cuenta. En Consultora con el acceso pagado manda el tramo facturado (u.tramo):
     subir de tramo queda pendiente hasta que se confirma y bajar se aplica en la siguiente renovación (sin devoluciones) */
  P.nPrecio = (u, total) => { u = u || {}; const n = P.nCuenta(u.plan, total); return PLANES[u.plan] && PLANES[u.plan].clientes && u.pagado && +u.tramo > 0 ? +u.tramo : n; };
  /* Precio de un plan: mensual o anual (−30 %); en Grupos (sociedades) y en Consultora (empresas cliente), según el tramo */
  P.precio = function (plan, periodo, n, pactada) {
    const p = PLANES[plan] || PLANES.profesional;
    // Plan a medida con cuota pactada por la administración: manda la cuota acordada (mensual)
    if (pactada > 0) return periodo === 'anual' ? { periodo: 'anual', base: pactada, mes: pactada, total: r2(pactada * 12), ahorro: 0, tramo: null, pactada: true } : { periodo: 'mensual', base: pactada, mes: pactada, total: pactada, ahorro: 0, tramo: null, pactada: true };
    // Plan sin precio público (Mapa societario): «precio a consultar»
    if (p.consultar) return { periodo: periodo === 'anual' ? 'anual' : 'mensual', base: null, mes: null, total: null, ahorro: 0, tramo: null, consultar: true };
    const t = P.tramoDe(plan in PLANES ? plan : 'profesional', n);
    const base = t ? t.precio : p.precio;
    if (periodo === 'anual') { const mes = r2(base * (1 - DTO_ANUAL)); return { periodo: 'anual', base, mes, total: r2(mes * 12), ahorro: r2(base * 12 - mes * 12), tramo: t }; }
    return { periodo: 'mensual', base, mes: base, total: base, ahorro: 0, tramo: t };
  };
  // Cómo se enseña una cuota: en anual, la cuota del año (12 meses con el 30 % de descuento), no una mensual rebajada
  P.cuota = (pr) => (pr.consultar ? { importe: null, unidad: '', detalle: '', consultar: true, texto: 'Precio a consultar' } : pr.periodo === 'anual'
    ? { importe: pr.total, unidad: '/año', detalle: `12 × ${P.eur(pr.base)} = ${P.eur(r2(pr.base * 12))} − 30 % · ahorra ${P.eur(pr.ahorro)}` }
    : { importe: pr.mes, unidad: '/mes', detalle: '' });
  // Importes con punto de miles también en cifras de cuatro dígitos (1.083,60 €)
  P.eur = (x) => { const neg = x < 0, v = Math.abs(x), d = v % 1 ? 2 : 0; const [e, f] = v.toFixed(d).split('.'); return (neg ? '−' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : '') + ' €'; };

  async function hash(text) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { let h = 0; for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return 'x' + h; }
  }
  // Las llamadas de IA llevan la empresa en la que se trabaja: en Consultora y Grupos la cuota de IA es también por empresa
  const RUTA_IA = /^\/(chat|extract|escucha|mercado\/actualizar|me\/creditos)(\?|$)/;
  async function api(path, opts) {
    const o = Object.assign({ credentials: 'same-origin' }, opts || {}), cab = { 'Content-Type': 'application/json' };
    if (RUTA_IA.test(path)) { try { const id = P.empresaId(); if (id) cab['X-Atalaya-Empresa'] = A.vistaGrupo ? A.vistaGrupo.real(id) : id; } catch (e) { /* sin empresa: cuenta como la principal */ } }
    o.headers = Object.assign(cab, (opts && opts.headers) || {});
    const r = await fetch('/api' + path, o);
    let body = null; try { body = await r.json(); } catch (e) { /* sin cuerpo */ }
    // Cuota de IA agotada (no otros 429, como los de guardados o entradas): diálogo con lo que se ha agotado y los créditos extra.
    // Una pantalla que ya explica la pausa (la lectura en bloque del mapa) lo evita con P.topeAjeno y lo abre con su botón
    if (r.status === 429 && body && body.cuota && P.dialogoTope && !(P.topeAjeno && P.topeAjeno(body))) { try { P.dialogoTope(body); } catch (e) { /* el error sigue su curso */ } }
    if (!r.ok) throw Object.assign(new Error((body && body.error) || 'Error del servidor (' + r.status + ')'), { status: r.status, body });
    // Cada respuesta buena es una ocasión para reenviar lo que quedó pendiente
    if (hayPend && !reenviando) setTimeout(reenviar, 0);
    return body;
  }
  P.api = api;

  P.ready = (async () => {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch('/api/health', { signal: ctl.signal, credentials: 'same-origin' });
      clearTimeout(t);
      const j = r.ok ? await r.json() : null;
      if (j && j.atalaya) { P.mode = 'server'; P.serverInfo = j; }
    } catch (e) { /* sin servidor: modo local */ }
    return P.mode;
  })();

  /* ---------- Acceso ---------- */
  P.accessOf = function (u) {
    if (!u) return { ok: false, motivo: 'sin-sesion' };
    if (u.estado === 'bloqueado') return { ok: false, motivo: 'bloqueado' };
    // Cuenta de demostración: acceso sin vencimiento ni pagos (el servidor la desactiva si no hay DEMO_PASSWORD)
    if (u.demo) return { ok: true, motivo: 'pagado', demo: true };
    const now = Date.now();
    if (u.pagado && (!u.venceAcceso || new Date(u.venceAcceso).getTime() > now)) return { ok: true, motivo: 'pagado' };
    // Prueba con tarjeta en Stripe: manda el estado de la suscripción (como en el servidor)
    if (!u.pagado && u.stripeSuscripcion) {
      const fin = Date.parse(u.stripeFinPrueba) || 0, gracia = 3 * 864e5;
      if ((u.stripeEstado === 'trialing' && (!fin || fin + gracia > now)) || (u.stripeEstado === 'past_due' && fin && fin + gracia > now)) return { ok: true, motivo: 'prueba', conTarjeta: true, diasPrueba: fin ? Math.max(1, Math.ceil((fin - now) / 864e5)) : PRUEBA_DIAS, finPrueba: fin || null };
      if (u.pruebaStripeUsada) return { ok: false, motivo: 'pago' };
    }
    // Prueba con un código de prueba: sin tarjeta hasta el final que fija el código (venceAcceso) o la ampliación de la
    // administración; al terminar, se pide la tarjeta para seguir pagando (u.requiereTarjeta, del servidor)
    if (u.pruebaCodigo && !u.pagado) {
      const fin = Math.max(Date.parse(u.venceAcceso) || 0, Date.parse(u.pruebaHasta) || 0);
      if (fin > now) return { ok: true, motivo: 'prueba', codigo: true, diasPrueba: Math.ceil((fin - now) / 864e5), finPrueba: fin };
      return u.requiereTarjeta ? { ok: false, motivo: 'tarjeta', codigo: true, diasPrueba: 0, finPrueba: fin } : { ok: false, motivo: 'pago' };
    }
    // La prueba dura PRUEBA_DIAS desde el alta, o hasta «pruebaHasta» si la administración la ha ampliado (como en el servidor)
    const finPrueba = Math.max(new Date(u.alta).getTime() + PRUEBA_DIAS * 864e5, Date.parse(u.pruebaHasta) || 0);
    // Con Stripe configurado y precio en línea para su plan, la prueba sin tarjeta pide antes la tarjeta (u.requiereTarjeta, del servidor)
    if (!u.pagado && finPrueba > now && u.requiereTarjeta) return { ok: false, motivo: 'tarjeta', diasPrueba: Math.ceil((finPrueba - now) / 864e5), finPrueba };
    if (!u.pagado && finPrueba > now) return { ok: true, motivo: 'prueba', diasPrueba: Math.ceil((finPrueba - now) / 864e5), finPrueba };
    return { ok: false, motivo: 'pago' };
  };

  /* ---------- Modo local ---------- */
  const L = {
    users: () => { const l = LS.get('atalaya.users') || []; if (l.some((u) => u.rol === 'admin')) { l.forEach((u) => { if (u.rol === 'admin') { u.rol = 'cliente'; u.pagado = true; u.venceAcceso = null; u.estado = 'activo'; } }); LS.set('atalaya.users', l); } return l; },
    save: (u) => LS.set('atalaya.users', u),
    session: () => LS.get('atalaya.session'),
    find: (id) => L.users().find((u) => u.id === id)
  };
  const publicUser = (u) => { if (!u) return null; const c = Object.assign({}, u); delete c.hash; delete c.salt; delete c.reset; return c; };

  P.register = async function (d) {
    await P.ready;
    if (!d.email || !d.password || d.password.length < 8) throw new Error('Escriba un correo y una contraseña de al menos 8 caracteres.');
    if (P.mode === 'server') { const r = await api('/register', { method: 'POST', body: JSON.stringify(d) }); P.user = r.user; return r.user; }
    const users = L.users();
    const email = d.email.trim().toLowerCase();
    if (users.some((u) => u.email === email)) throw new Error('Ya hay una cuenta con ese correo. Entre con su contraseña.');
    const salt = uid();
    const u = { id: uid(), nombre: (d.nombre || '').trim(), email, empresa: (d.empresa || '').trim(), telefono: (d.telefono || '').trim(), plan: PLANES[d.plan] ? d.plan : 'profesional', periodo: d.periodo === 'anual' ? 'anual' : 'mensual',
      rol: 'cliente', estado: 'prueba', pagado: false, venceAcceso: null, alta: new Date().toISOString(), ultimoAcceso: new Date().toISOString(),
      sesiones: 1, uso: {}, salt, hash: await hash(salt + d.password) };
    users.push(u); L.save(users); LS.set('atalaya.session', { id: u.id });
    P.user = publicUser(u);
    return P.user;
  };
  /* codigo: el de la aplicación de autenticación (o uno de recuperación) si la cuenta tiene el segundo factor.
     Si falta o no vale, el error lleva segundoFactor: true para que la pantalla de acceso lo pida. */
  P.login = async function (email, password, codigo) {
    await P.ready;
    if (P.mode === 'server') {
      try { const r = await api('/login', { method: 'POST', body: JSON.stringify(Object.assign({ email, password }, codigo ? { codigo } : {})) }); P.user = r.user; return r.user; }
      catch (e) { if (e.body && e.body.segundoFactor) e.segundoFactor = true; throw e; }
    }
    const users = L.users();
    const u = users.find((x) => x.email === String(email || '').trim().toLowerCase());
    if (!u || u.hash !== await hash(u.salt + password)) throw new Error('Correo o contraseña incorrectos.');
    u.ultimoAcceso = new Date().toISOString(); u.sesiones = (u.sesiones || 0) + 1; L.save(users);
    LS.set('atalaya.session', { id: u.id });
    P.user = publicUser(u);
    return P.user;
  };
  P.logout = async function () {
    await P.ready;
    if (P.mode === 'server') { try { await api('/logout', { method: 'POST' }); } catch (e) { /* ya cerrada */ } }
    LS.del('atalaya.session'); P.user = null;
    location.href = 'acceso.html';
  };
  P.me = async function () {
    await P.ready;
    if (P.mode === 'server') { try { const r = await api('/me'); P.user = r.user; } catch (e) { P.user = null; } return P.user; }
    const s = L.session(); P.user = s ? publicUser(L.find(s.id)) : null; return P.user;
  };
  P.updateMe = async function (patch) {
    await P.ready;
    if (P.mode === 'server') { const r = await api('/me', { method: 'PATCH', body: JSON.stringify(patch) }); P.user = r.user; return r.user; }
    const users = L.users(); const u = users.find((x) => x.id === (L.session() || {}).id); if (!u) return null;
    ['nombre', 'empresa', 'telefono'].forEach((k) => { if (patch[k] !== undefined) u[k] = patch[k]; });
    if (patch.plan && PLANES[patch.plan] && patch.plan !== u.plan) { (u.cambiosPlan = u.cambiosPlan || []).push({ de: u.plan, a: patch.plan, fecha: new Date().toISOString() }); u.plan = patch.plan; }
    if (patch.periodo === 'mensual' || patch.periodo === 'anual') u.periodo = patch.periodo;
    L.save(users); P.user = publicUser(u); return P.user;
  };

  /* ---------- Contraseñas: cambio y recuperación ---------- */
  P.changePassword = async function (actual, nueva) {
    await P.ready;
    if (String(nueva || '').length < 8) throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
    if (P.mode === 'server') return api('/me/password', { method: 'POST', body: JSON.stringify({ actual, nueva }) });
    const users = L.users(); const u = users.find((x) => x.id === (L.session() || {}).id); if (!u) throw new Error('Inicia sesión.');
    if (u.hash !== await hash(u.salt + actual)) throw new Error('La contraseña actual no es correcta.');
    u.salt = uid(); u.hash = await hash(u.salt + nueva); L.save(users); return { ok: true };
  };
  /* Pide un enlace de recuperación. En el servidor se envía por correo (o lo ve la administración si no hay correo configurado). */
  P.forgot = async function (email) {
    await P.ready;
    if (P.mode === 'server') return api('/password/olvido', { method: 'POST', body: JSON.stringify({ email }) });
    const users = L.users(); const u = users.find((x) => x.email === String(email || '').trim().toLowerCase());
    if (u) { u.solicitudReset = new Date().toISOString(); L.save(users); }
    return { ok: true, correo: false, local: true };
  };
  P.resetPassword = async function (token, password) {
    await P.ready;
    if (String(password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    if (P.mode === 'server') { const r = await api('/password/restablecer', { method: 'POST', body: JSON.stringify({ token, password }) }); P.user = r.user; return r.user; }
    const th = await hash(token); const users = L.users();
    const u = users.find((x) => x.reset && x.reset.hash === th && new Date(x.reset.exp).getTime() > Date.now());
    if (!u) throw new Error('El enlace no es válido o ha caducado. Pida uno nuevo.');
    u.salt = uid(); u.hash = await hash(u.salt + password); delete u.reset; delete u.solicitudReset; L.save(users);
    LS.set('atalaya.session', { id: u.id }); P.user = publicUser(u); return P.user;
  };

  /* Protege las páginas de la aplicación. Devuelve true si se puede seguir. */
  P.guard = async function () {
    let u = await P.me();
    // Demostración restablecida (cada noche o desde la administración): fuera lo que quedó en este navegador
    if (u && u.demo) P.demo.limpiar(u);
    let acc = P.accessOf(u);
    // Vuelta del Checkout con la tarjeta: el aviso de Stripe puede tardar unos segundos en llegar al servidor
    if (acc.motivo === 'tarjeta' && /[?&]pago=ok\b/.test(location.search)) {
      P.toast('Tarjeta recibida, preparando su prueba…', 30000);
      for (let i = 0; i < 15 && acc.motivo === 'tarjeta'; i++) { await new Promise((r) => setTimeout(r, 2000)); u = await P.me(); acc = P.accessOf(u); }
    }
    if (!acc.ok) { location.href = 'acceso.html' + (acc.motivo === 'sin-sesion' ? '' : '#' + acc.motivo); return false; }
    // Plan Mapa societario: su casa es el mapa. Cualquier otro mundo (por el menú, un enlace o la dirección) lleva allí,
    // con un aviso breve si se quería abrir otro mundo (el puesto de mando es solo la entrada: sin aviso)
    if (P.soloMapa(u)) {
      const pag = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      if (!PAGINAS_MAPA.includes(pag)) {
        const m = P.MUNDOS.find((x) => x.href === pag);
        if (m && m.k !== 'portal') { try { sessionStorage.setItem('atalaya.soloMapa', JSON.stringify({ n: m.n, t: Date.now() })); } catch (e) { /* sin almacenamiento */ } }
        location.replace('mapa.html'); return false;
      }
    }
    P.access = acc;
    // Llegada al mapa desde otro mundo que el plan Mapa societario no abre: se dice por qué
    if (P.soloMapa(u)) { try { const sm = JSON.parse(sessionStorage.getItem('atalaya.soloMapa') || 'null'); sessionStorage.removeItem('atalaya.soloMapa'); if (sm && Date.now() - sm.t < 60000) setTimeout(() => P.avisoSoloMapa(sm.n), 600); } catch (e) { /* sin almacenamiento */ } }
    startHeartbeat();
    if (P.mode === 'server' && pendientes().length) { hayPend = true; programar(); setTimeout(reenviar, 0); }
    await P.empresas.cargar();
    // Alta con tarjeta: el nombre y el sector de la empresa se guardaron antes de ir al Checkout y se aplican al volver
    const fp = LS.get('atalaya.fichaPendiente');
    if (fp && u && fp.cuenta === u.id) { try { await P.fichaInicial(fp); LS.del('atalaya.fichaPendiente'); } catch (e) { /* se completa en la ficha */ } }
    // Sin haber podido leer las sociedades (un corte de red) no se sale de la vista de grupo: se dice y se vuelve a intentar
    if (enGrupo()) { if (REG_SIN_LEER) { A.vistaGrupo.sinLeer(); return false; } if (!A.vistaGrupo.disponible()) { ponerAct(P.empresas.lista().some((e) => e.id === A.vistaGrupo.clienteDe()) ? A.vistaGrupo.clienteDe() : 'principal'); location.reload(); return false; } if (!(await A.vistaGrupo.entrar())) return false; }
    prepararMapa();
    P.esperarPago();
    // Entrada por una página de producto (acceso.html?destino=mapa): tras el alta o el pago se llega a ese mundo
    try { const d = JSON.parse(localStorage.getItem('atalaya.destino') || 'null'); if (d && /^[a-z]+\.html$/.test(d.p) && Date.now() - d.t < 864e5 && (location.pathname.split('/').pop() || 'index.html') === 'portal.html') { localStorage.removeItem('atalaya.destino'); location.replace(d.p); return false; } } catch (e) { /* sin almacenamiento */ }
    return true;
  };

  /* ---------- Horas de uso ---------- */
  let hb = null;
  function startHeartbeat() {
    if (hb) return;
    const beat = async () => {
      if (document.visibilityState !== 'visible') return;
      if (P.mode === 'server') { try { await api('/heartbeat', { method: 'POST' }); } catch (e) { /* reintenta en el siguiente */ } return; }
      const users = L.users(); const u = users.find((x) => x.id === (L.session() || {}).id); if (!u) return;
      u.uso = u.uso || {}; u.uso[today()] = (u.uso[today()] || 0) + 1; u.ultimoAcceso = new Date().toISOString(); L.save(users);
    };
    hb = setInterval(beat, 60000);
  }

  /* ---------- Datos del usuario ---------- */
  /* ---------- Varias empresas por cuenta ----------
     La empresa activa se recuerda en el navegador. La primera («principal») usa las claves de siempre, así los datos
     anteriores siguen donde estaban; las demás llevan su identificador: atalaya.v1@id en el navegador y simulador--id
     en el servidor. El registro de empresas se guarda como un dato más de la cuenta («empresas»). */
  const ACT = 'atalaya.empresa.activa';
  const SCOPED = ['simulador', 'estrategia', 'personas', 'consultor', 'agenda', 'nota', 'libro', 'intervencion', 'avisos'];
  /* Empresa activa: cada pestaña trabaja con la suya (sesión de la pestaña), aunque en otra se cambie de empresa. Así una
     pestaña que se quedó en el cliente A nunca guarda sus datos en el cliente B. Al elegir empresa se apunta para las dos. */
  const SACT = 'atalaya.empresa.tab';
  let actTab = (() => { try { const v = JSON.parse(sessionStorage.getItem(SACT)); if (v) return v; } catch (e) { /* sin sesión */ } return LS.get(ACT) || 'principal'; })();
  const ponerAct = (id) => { actTab = id || 'principal'; LS.set(ACT, actTab); try { sessionStorage.setItem(SACT, JSON.stringify(actTab)); } catch (e) { /* sin sesión */ } };
  try { sessionStorage.setItem(SACT, JSON.stringify(actTab)); } catch (e) { /* sin sesión */ }
  P.empresaId = () => actTab;
  P.ponerEmpresa = ponerAct;
  // Vista de grupo (js/vista-grupo.js): empresa virtual que junta las sociedades; aquí solo se le pasa lo que se lee y se guarda
  // Datos que son del grupo entero (o de la empresa, si va suelta): se piden siempre con su dueño, nunca por la empresa abierta
  const DE_GRUPO = ['grupo', 'foto', 'futuros'];
  const enGrupo = () => !!(A.vistaGrupo && A.vistaGrupo.esVista(actTab));
  P.planGrupo = (u) => { u = u || P.user; return !!(u && PLANES[u.plan] && PLANES[u.plan].grupo); };
  /* ---------- Empresa modelo ----------
     Valdenorte (js/modelo/datos.js): una empresa ficticia completa que vive solo en este navegador. No se guarda en el
     servidor ni cuenta para el límite del plan. Sus datos se crean de la fuente común la primera vez que un mundo los pide y
     se pueden tocar y restablecer. Desde su ficha se conecta o desconecta cada mundo y se elige con qué plan se enseña. */
  const MID = 'modelo';
  const MBASE = { simulador: 'atalaya.v1', estrategia: 'atalaya.estrategia.v1', personas: 'atalaya.personas.v1', consultor: 'atalaya.consultor.v1', agenda: 'atalaya.agenda.v1', nota: 'atalaya.nota.v1', libro: 'atalaya.libro.v1', intervencion: 'atalaya.intervencion.v1' };
  const MUNDO_DE = { simulador: 'simulador', estrategia: 'estrategia', consultor: 'estrategia', personas: 'personas', agenda: 'agenda', libro: 'libro', intervencion: 'intervencion' };
  const MK = (k) => `atalaya.modelo.${(P.user && P.user.id) || 'anon'}.${k}`;
  const M_FICHA = { id: MID, modelo: true, nombre: 'Valdenorte Estructuras y Montajes, S.L.', rol: 'holding', participacion: 100, datosReales: true, datosRealesDesde: '2021-01-01', datosRealesTs: '2021-01-01T00:00:00.000Z', datosRealesOrigen: 'modelo' };
  P.modelo = {
    ID: MID,
    MUNDOS: [
      { k: 'simulador', n: 'Simulador de inversión', f: null, href: 'app.html' }, { k: 'estrategia', n: 'Sistema estratégico', f: 'estrategia', href: 'estrategia.html' },
      { k: 'personas', n: 'Personas y equipos', f: 'personas', href: 'personas.html' }, { k: 'intervencion', n: 'Auditoría integral', f: 'intervencion', href: 'intervencion.html' },
      { k: 'agenda', n: 'Mesa de trabajo', f: null, href: 'mesa.html' }, { k: 'libro', n: 'Libro corporativo', f: null, href: 'libro.html' }
    ],
    activa: () => P.empresaId() === MID,
    cfg() { const c = LS.get(MK('cfg')) || {}; c.con = Object.assign({ simulador: true, estrategia: true, personas: true, intervencion: true, agenda: true, libro: true }, c.con || {}); c.plan = c.plan || ''; c.ficha = c.ficha || {}; return c; },
    guardarCfg(c) { LS.set(MK('cfg'), c); P.modelo.limpiarEspejos(); },
    // Mundos que abre un plan (para conectar la empresa modelo «como» ese plan)
    mundosDe(plan) { const u = { plan }; return P.modelo.MUNDOS.filter((m) => !m.f || P.puede(m.f, u, true)).map((m) => m.k); },
    conectado(key) { const m = MUNDO_DE[key]; return !m || P.modelo.cfg().con[m] !== false; },
    leer(key) {
      if (!P.modelo.conectado(key)) return null;
      let v = LS.get(MK('d.' + key));
      if (v == null && A.modelo && A.modelo.generar) { v = A.modelo.generar(key); if (v != null) LS.set(MK('d.' + key), v); }
      return v == null ? null : v;
    },
    guardar(key, obj) {
      if (!P.modelo.conectado(key)) return;
      // Sin la fuente cargada no se guarda nada nuevo: así una página sin la empresa modelo no la sustituye por datos de ejemplo
      if (LS.get(MK('d.' + key)) == null && !(A.modelo && A.modelo.generar) && key !== 'nota') return;
      if (obj == null) LS.del(MK('d.' + key)); else LS.set(MK('d.' + key), obj);
    },
    limpiarEspejos(keys) { (keys || Object.keys(MBASE)).forEach((k) => LS.del(P.k(MBASE[k], MID))); },
    restablecer(keys) { (keys || Object.keys(MBASE)).forEach((k) => LS.del(MK('d.' + k))); P.modelo.limpiarEspejos(keys); },
    /* Vuelta del paseo virtual. Antes de empezar se apunta a qué empresa volver y cómo estaba configurada la empresa modelo
       (en la sesión de la pestaña y, por si se cierra la ventana, en el navegador con una marca de tiempo que el paseo
       renueva). Al terminar o abandonar el paseo, la siguiente página que se carga lo deja todo como estaba y lo dice. */
    vuelta: {
      apuntar() {
        if (ssGet(VSS)) return; // ya hay un paseo en marcha en esta pestaña: se conserva la vuelta original
        const c = P.modelo.cfg(), v = { emp: P.empresaId(), cfg: { plan: c.plan, con: Object.assign({}, c.con) }, ts: Date.now() };
        ssSet(VSS, v); LS.set(VK(), v);
      },
      // El paseo sigue vivo en esta pestaña: renueva la marca para que otra pestaña no lo deshaga
      vivo() { const v = ssGet(VSS) || LS.get(VK()); if (!v) return; v.ts = Date.now(); ssSet(VSS, v); LS.set(VK(), v); },
      pendiente: () => ssGet(VSS) || LS.get(VK()),
      // Restaura empresa activa y configuración. quedarse: se sigue con la empresa modelo, pero con la configuración de antes
      restaurar(quedarse) {
        const v = P.modelo.vuelta.pendiente(); try { sessionStorage.removeItem(VSS); } catch (e) { /* sin almacenamiento */ } LS.del(VK());
        if (!v) return null;
        const c = P.modelo.cfg(); c.plan = (v.cfg && v.cfg.plan) || ''; if (v.cfg && v.cfg.con) c.con = Object.assign(c.con, v.cfg.con); P.modelo.guardarCfg(c);
        const l = REG ? REG.lista : [], id = quedarse ? MID : (l.some((e) => e.id === v.emp) ? v.emp : 'principal');
        ponerAct(id);
        const e = l.find((x) => x.id === id);
        // El aviso se enseña al cargar la página siguiente (la vuelta suele terminar en una recarga)
        ssSet('atalaya.aviso', id === MID ? (quedarse ? 'Sigue con la empresa modelo, con los mundos y el plan que tenía antes del paseo.' : 'Ha vuelto a la empresa modelo, con los mundos y el plan que tenía antes del paseo.') : `Ha vuelto a su empresa: ${(e && e.nombre) || 'Mi empresa'}`);
        return id;
      }
    }
  };
  const VSS = 'atalaya.paseo.volver', VK = () => `atalaya.paseo.volver.${(P.user && P.user.id) || 'anon'}`;
  const ssGet = (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  // ¿Hay que deshacer un paseo? Si no está activo en esta pestaña y, o bien lo empezó esta pestaña, o nadie lo renueva desde hace 90 s
  const vueltaPendiente = () => { const v = P.modelo.vuelta.pendiente(); if (!v || ssGet('atalaya.paseo')) return false; return !!ssGet(VSS) || Date.now() - (v.ts || 0) > 90e3; };
  /* ---------- Cuenta de demostración ----------
     Cuenta compartida para presentaciones (la crea el servidor con DEMO_PASSWORD). Sus datos se restablecen cada noche en el
     servidor; lo que guarda este navegador (empresa modelo, copias locales de los mundos, cambios pendientes, conversación
     del asistente) se borra al entrar la primera vez después de cada restablecimiento (marca demoRestablecida). */
  const DEMO_LOCAL = ['atalaya.v1', 'atalaya.estrategia.v1', 'atalaya.personas.v1', 'atalaya.consultor.v1', 'atalaya.agenda.v1', 'atalaya.nota.v1', 'atalaya.libro.v1', 'atalaya.intervencion.v1', 'atalaya.snapshots.v1', 'atalaya.mesa.meta', 'atalaya.libro.cola', 'atalaya.asistente.log', 'atalaya.iv.ficha', 'atalaya.calendario', 'atalaya.portal.carpetas', 'atalaya.emp.elegida', 'atalaya.firma', 'atalaya.fichaPendiente'];
  P.demo = {
    TEXTO: 'Cuenta de demostración. No introduzca datos reales: se restablece cada noche.',
    es: (u) => !!((u || P.user) && (u || P.user).demo),
    limpiar(u) {
      const marca = `atalaya.demo.${u.id}`, hecho = u.demoRestablecida || '';
      if (LS.get(marca) === hecho) return false;
      const ks = []; try { for (let i = 0; i < localStorage.length; i++) ks.push(localStorage.key(i)); } catch (e) { return false; }
      ks.forEach((k) => { if (k && (k.includes(u.id) || DEMO_LOCAL.some((b) => k.startsWith(b)))) LS.del(k); });
      ['atalaya.paseo', 'atalaya.paseo.volver', 'atalaya.aviso'].forEach((k) => { try { sessionStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } });
      ponerAct('principal'); REG = null;
      LS.set(marca, hecho);
      return true;
    },
    // Consultora (cartera de clientes) o Grupos (grupo empresarial): cada vista con sus datos de partida, sin tocar cobros
    vista: async (plan) => { const r = await api('/me/demo/vista', { method: 'POST', body: JSON.stringify({ plan }) }); P.user = r.user; return r.user; },
    aviso() {
      const u = P.user, viejo = document.getElementById('atDemo');
      if (!u || !u.demo || ssGet('atalaya.demo.oculto')) { if (viejo) viejo.remove(); return; }
      const b = viejo || document.createElement('div'); b.id = 'atDemo'; b.className = 'at-demo'; b.setAttribute('role', 'note');
      b.innerHTML = `<span>${escH(P.demo.TEXTO)}</span><button type="button" class="icon-btn at-demo-x" aria-label="Ocultar el aviso en esta pestaña">×</button>`;
      b.querySelector('.at-demo-x').onclick = () => { ssSet('atalaya.demo.oculto', 1); b.remove(); };
      // En la cabecera si cabe en el hueco libre (entre lo de la izquierda y lo de la derecha); si no, justo debajo
      const colocar = () => {
        const tb = document.querySelector('.topbar, .pt-top'), r = tb && tb.getBoundingClientRect();
        b.style.left = ''; b.style.transform = ''; b.classList.remove('en-cabecera');
        if (!r || r.bottom <= 0) { b.style.top = '10px'; return; }
        const hijos = Array.from(tb.children).filter((x) => x !== b && !x.classList.contains('spacer') && x.offsetParent !== null).map((x) => x.getBoundingClientRect()).filter((x) => x.width > 0).sort((x, y) => x.left - y.left);
        let hueco = null; for (let i = 1; i < hijos.length; i++) { const g = { a: hijos[i - 1].right, z: hijos[i].left }; if (!hueco || g.z - g.a > hueco.z - hueco.a) hueco = g; }
        const w = b.getBoundingClientRect().width;
        if (hueco && hueco.z - hueco.a >= w + 16) { b.classList.add('en-cabecera'); b.style.left = Math.round((hueco.a + hueco.z - w) / 2) + 'px'; b.style.transform = 'none'; b.style.top = Math.round(r.top + (r.height - b.getBoundingClientRect().height) / 2) + 'px'; return; }
        b.style.top = Math.round(r.bottom + 6) + 'px';
      };
      if (!viejo) { document.body.appendChild(b); addEventListener('resize', colocar); addEventListener('scroll', colocar, { passive: true }); }
      colocar(); setTimeout(colocar, 400);
    }
  };
  P.k = (base, id) => { id = id || P.empresaId(); return id === 'principal' ? base : base + '@' + id; };
  const dk = (key, id) => { if (DE_GRUPO.includes(key)) return id && id !== 'principal' ? key + '--' + id : key; id = id || P.empresaId(); return SCOPED.includes(key) && id !== 'principal' ? key + '--' + id : key; };
  P.limiteEmpresas = (u) => { u = u || P.user; const p = PLANES[(u && u.plan) || 'profesional'] || PLANES.profesional; return p.empresas; };
  /* Cuenta con datos reales: se activa al empezar una empresa por la auditoría (al subir sus transcripciones).
     Desde entonces ningún mundo usa los datos de ejemplo: los que no tienen datos subidos se quedan a cero y los piden. */
  P.modoReal = () => { const e = P.empresas && P.empresas.activa && P.empresas.activa(); return !!(e && e.datosReales); };
  P.activarModoReal = async (origen) => {
    const e = P.empresas && P.empresas.activa && P.empresas.activa(); if (!e || e.datosReales) return false;
    await P.empresas.editar(e.id, { datosReales: true, datosRealesDesde: new Date().toISOString().slice(0, 10), datosRealesTs: new Date().toISOString(), datosRealesOrigen: origen || 'auditoria' });
    // El simulador guardado de ejemplo se pone a cero (los demás mundos se vacían al abrirlos)
    try { const sim = await P.loadData('simulador'); if (A.simEsEjemplo(sim)) await P.saveData('simulador', A.simVacio(e.nombre && e.nombre !== 'Mi empresa' ? e.nombre : '', (sim && sim.sector) || e.sector || 'industria')); } catch (x) { /* sin simulador */ }
    try { window.dispatchEvent(new CustomEvent('atalaya:modoreal', { detail: e })); } catch (x) { /* sin eventos */ }
    return true;
  };
  // Volver a permitir los datos de ejemplo en los mundos que aún no tienen datos (los datos reales subidos se conservan)
  P.desactivarModoReal = async () => { const e = P.empresas && P.empresas.activa && P.empresas.activa(); if (!e || !e.datosReales) return false; await P.empresas.editar(e.id, { datosReales: false }); try { window.dispatchEvent(new CustomEvent('atalaya:modoreal', { detail: e })); } catch (x) { /* sin eventos */ } return true; };
  // Simulación a cero (sin datos de ejemplo), a la espera de las cuentas de la empresa
  A.simVacio = (nombre, sector) => ({ empresaNombre: nombre || '', ejemplo: false, sinDatos: true, proyecto: '', sector: sector || 'industria',
    empresa: { ventas: 0, margen: 0, personal: 0, plantilla: 0, fijos: 0, caja: 0, deudaViva: 0, cuotaDeuda: 0, fondosPropios: 0, polizaLimite: 0, polizaDispuesta: 0, dso: 0, dio: 0, dpo: 0, crecimiento: 0 },
    inversion: { importe: 0, pctFin: 0, incVentas: 0, contrataciones: 0, fijosNuevos: 0, aportacion: 0, lineas: [] },
    humano: { mandos: 0, mandosFormados: 0, dependencia: 0, procesos: 0, rotacion: 0, clima: 0, polivalencia: 0, absentismo: 0, horasExtra: 0, sucesion: 0 },
    opciones: [], hipotesis: [] });
  /* Una simulación guardada, con todas las casillas que espera el motor. Las que no trae la inversión o el equipo (una empresa sin
     proyecto, unas cuentas importadas) toman los parámetros por defecto con los importes a cero: sin esto, una casilla que
     falta convierte en «no es un número» los impuestos, la liquidez y el valor. */
  A.simCompleto = (s) => {
    const d = A.defaultState(), v = A.simVacio(), o = Object.assign(d, s);
    ['empresa', 'inversion', 'humano'].forEach((k) => { const x = s && s[k]; if (x && typeof x === 'object') o[k] = Object.assign({}, A.defaultState()[k], v[k], x); });
    return o;
  };
  A.simEsEjemplo = (s) => !s || !s.empresa || (s.ejemplo !== false && !s.sinDatos);
  P.esGrupo = (u) => { u = u || P.user; return !!(u && PLANES[u.plan] && (PLANES[u.plan].grupo || PLANES[u.plan].empresas > 1)); };
  let REG = null, REG_SIN_LEER = false;
  P.empresas = {
    async cargar() {
      if (REG && !REG_SIN_LEER) return REG; // si la última lectura falló, se vuelve a intentar
      /* Una lectura que falla (sin conexión, error del servidor o la petición cortada porque se sale de la página) no es
         un registro vacío: con él se concluiría que la empresa activa no es de esta cuenta y se volvería a la principal,
         en esta pestaña y en el navegador. Si no se ha podido leer, la empresa activa se respeta y el registro provisional
         no se guarda nunca encima del de verdad (guardar). */
      let r = null; REG_SIN_LEER = false;
      if (P.mode === 'server' && !leerPend('empresas')) { await P.ready; try { r = await leerServidor('empresas'); } catch (e) { REG_SIN_LEER = true; } }
      else r = await P.loadData('empresas');
      REG = r && Array.isArray(r.lista) && r.lista.length ? r : { lista: [{ id: 'principal', nombre: (P.user && P.user.empresa) || 'Mi empresa', rol: 'holding', participacion: 100, alta: new Date().toISOString() }] };
      // La empresa modelo siempre está en la lista (al final), con lo que se haya tocado de su ficha
      REG.lista = REG.lista.filter((e) => e && !e.modelo);
      REG.lista.push(Object.assign({}, (A.modelo && A.modelo.EMPRESA) || M_FICHA, P.modelo.cfg().ficha, { id: MID, modelo: true, datosReales: true, datosRealesTs: M_FICHA.datosRealesTs }));
      // Un paseo virtual terminado o abandonado: se vuelve a la empresa y a la configuración de antes
      if (!REG_SIN_LEER && vueltaPendiente()) P.modelo.vuelta.restaurar();
      // Si el navegador recuerda una empresa que no es de esta cuenta, se vuelve a la principal
      if (!REG_SIN_LEER && !(enGrupo() && (!P.user || A.vistaGrupo.disponible())) && !REG.lista.some((e) => e.id === P.empresaId())) { const c = enGrupo() && A.vistaGrupo.clienteDe(); ponerAct(c && REG.lista.some((e) => e.id === c) ? c : 'principal'); location.reload(); return REG; }
      const av = ssGet('atalaya.aviso'); if (av) { try { sessionStorage.removeItem('atalaya.aviso'); } catch (x) { /* sin almacenamiento */ } P.toast(av, 6000); }
      return REG;
    },
    lista: () => (REG ? REG.lista : []),
    // Las empresas de verdad (sin la empresa modelo): cuentan para el límite del plan
    reales: () => (REG ? REG.lista.filter((e) => !e.modelo) : []),
    // Las de la cartera: en Consultora, las empresas cliente. La del propio consultor no es un cliente y va aparte
    deCartera: () => { const l = P.empresas.reales(), pl = P.user && PLANES[P.user.plan]; return pl && pl.clientes ? l.filter((e) => e.id !== 'principal' && !P.esSociedadDe(e, l)) : l; },
    // Donde se mira empresa a empresa: los clientes y, si uno es un grupo, cada una de sus sociedades con el nombre del grupo delante
    deTrabajo: () => P.empresas.deCartera().flatMap((e) => { const h = P.empresas.delCliente(e.id); return h.length ? [Object.assign({}, e, { nombre: `${e.nombre} · ${e.sociedadNombre || 'común'}` })].concat(h.map((x) => Object.assign({}, x, { nombre: `${e.nombre} · ${x.sociedadNombre || x.nombre}` }))) : [e]; }),
    // Las sociedades de un cliente, sin su ficha (que es la cabecera)
    delCliente: (id) => { const l = P.empresas.reales(); return l.filter((e) => e.grupo === id && P.esSociedadDe(e, l)); },
    propia: () => { const pl = P.user && PLANES[P.user.plan]; return pl && pl.clientes ? P.empresas.reales().find((e) => e.id === 'principal') || null : null; },
    // Las que cuentan para el límite y el tramo del plan (en Consultora, sin la principal)
    cuentan: (plan) => P.nCuenta(plan || (P.user && P.user.plan) || 'profesional', P.sueltas(P.empresas.reales()).length),
    activa: () => (REG && enGrupo() ? A.vistaGrupo.ficha() : REG ? REG.lista.find((e) => e.id === P.empresaId()) || REG.lista[0] : null),
    // En el servidor el alta de empresas se comprueba: si el plan no lo permite, el error llega aquí
    async guardar() { await P.ready; if (REG_SIN_LEER) throw new Error('No se ha podido leer la lista de empresas de su cuenta: vuelva a cargar la página antes de cambiarla.'); const out = Object.assign({}, REG, { lista: REG.lista.filter((e) => !e.modelo) }); if (P.mode === 'server') { await api('/data/empresas', { method: 'PUT', body: JSON.stringify(out) }); return; } await P.saveData('empresas', out); },
    async crear(d) {
      await P.empresas.cargar();
      const lim = P.limiteEmpresas();
      const cabG = d.grupo && REG.lista.find((x) => x.id === d.grupo && x.id !== 'principal' && !x.grupo && !x.modelo); if (d.grupo && !cabG) throw new Error('Ese cliente no está en su cuenta.');
      if (!cabG && P.empresas.cuentan() >= lim) throw new Error(lim === 1 ? 'Su plan incluye una empresa. Para trabajar con varias, pase a Consultora (empresas cliente) o a Grupos (sociedades de un grupo).' : `Su plan incluye hasta ${lim} ${PLANES[P.user.plan] && PLANES[P.user.plan].clientes ? 'empresas cliente (su propia empresa no cuenta)' : 'empresas'}.`);
      // Consultora: si esta empresa hace pasar a un tramo superior, se avisa antes de crearla
      if (!cabG && !d.sinAvisoTramo && !(await P.avisoTramo())) throw Object.assign(new Error('No se ha creado la empresa.'), { cancelado: true });
      d = Object.assign({}, d); delete d.sinAvisoTramo;
      const e = Object.assign({}, d, { id: 'e' + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 4), nombre: (d.nombre || '').trim() || 'Nueva empresa', rol: d.rol || (P.user && PLANES[P.user.plan] && PLANES[P.user.plan].grupo ? 'filial' : 'cliente'), participacion: d.participacion != null && d.participacion !== '' ? +d.participacion : 100, alta: new Date().toISOString() });
      REG.lista.push(e);
      try { await P.empresas.guardar(); } catch (x) { REG.lista = REG.lista.filter((y) => y.id !== e.id); throw x; }
      return e;
    },
    /* Un cliente con sus sociedades: cambia su ficha (la cabecera) y da de alta o trae las que falten, en un solo guardado.
       alta: [{ nombre, sociedadNombre, cif, mapaSoc, participacion (null = sin dato), de: id de un cliente que pasa al grupo }] */
    async guardarGrupo(id, ficha, alta, partes) {
      await P.empresas.cargar(); const antes = JSON.stringify(REG.lista), c = REG.lista.find((x) => x.id === id && x.id !== 'principal' && !x.grupo && !x.modelo); if (!c) throw new Error('Ese cliente no está en su cuenta.');
      Object.assign(c, ficha); const ahora = new Date().toISOString(), sec = c.sector || '';
      Object.entries(partes || {}).forEach(([k, v]) => { const e = REG.lista.find((x) => x.id === k && x.grupo === id); if (e) e.participacion = v; });
      const M = REG.lista.findIndex((e) => e.modelo), nuevas = [];
      (alta || []).forEach((s, i) => {
        if (s.de) { const e = REG.lista.find((x) => x.id === s.de && x.id !== 'principal' && !REG.lista.some((y) => y.grupo === x.id)); if (e) Object.assign(e, { grupo: id, rol: 'filial', participacion: s.participacion }); return; }
        nuevas.push({ id: 'e' + (Date.now() + i).toString(36).slice(-6) + Math.random().toString(36).slice(2, 5), nombre: s.nombre, sociedadNombre: s.sociedadNombre || '', cif: s.cif || '', rol: 'filial', grupo: id, participacion: s.participacion == null ? null : s.participacion, mapaSoc: s.mapaSoc || '', sector: sec, alta: ahora, datosReales: true, datosRealesDesde: ahora.slice(0, 10), datosRealesTs: ahora, datosRealesOrigen: 'grupo' });
      });
      REG.lista.splice(M < 0 ? REG.lista.length : M, 0, ...nuevas);
      try { await P.empresas.guardar(); } catch (e) { REG.lista = JSON.parse(antes); throw e; }
      return nuevas;
    },
    async editar(id, cambios) {
      await P.empresas.cargar(); const e = REG.lista.find((x) => x.id === id); if (!e) return;
      if (e.modelo) { const c = Object.assign({}, cambios); ['datosReales', 'datosRealesDesde', 'datosRealesTs', 'datosRealesOrigen', 'id', 'modelo'].forEach((k) => delete c[k]); Object.assign(e, c); const cf = P.modelo.cfg(); cf.ficha = Object.assign(cf.ficha, c); LS.set(MK('cfg'), cf); return e; }
      Object.assign(e, cambios); await P.empresas.guardar(); return e;
    },
    async borrar(id) {
      await P.empresas.cargar();
      if (id === 'principal') throw new Error('La empresa principal no se puede borrar.');
      if (id === MID) throw new Error('La empresa modelo no se borra: desde su ficha se desconecta de los mundos o se restablece.');
      // Un cliente se borra con sus sociedades: primero el registro, de una vez, y después los datos de cada una
      const ids = [id].concat(P.empresas.delCliente(id).map((e) => e.id));
      REG.lista = REG.lista.filter((x) => !ids.includes(x.id)); await P.empresas.guardar();
      await Promise.all(ids.map(async (x) => {
        // El mapa societario de la empresa (documentos aparte, js/mapa/plataforma.js)
        if (P.mode === 'server') { try { await api('/mapa/' + encodeURIComponent(x), { method: 'DELETE', body: '{}' }); } catch (e) { /* se limpia la próxima vez */ } }
        for (const k of SCOPED.concat(DE_GRUPO)) { await P.saveDataOf(k, x, null); if (MBASE[k]) LS.del(P.k(MBASE[k], x)); }
      }));
      if (ids.includes(P.empresaId()) || (A.vistaGrupo && P.empresaId() === A.vistaGrupo.PRE + id)) ponerAct('principal');
    },
    cambiar(id) { ponerAct(id); location.reload(); }
  };
  /* Cambio de tramo al dar de alta una empresa cliente (Consultora). Devuelve qué tramo tocaría con una empresa más y si
     cambia la cuota respecto a la que se paga hoy (en prueba, la del tramo actual; con el acceso pagado, la del tramo facturado). */
  P.tramoAlCrear = (u) => {
    u = u || P.user; const pl = u && PLANES[u.plan];
    if (!pl || !pl.clientes || !pl.tramos || u.cuotaPactada > 0) return null;
    const total = P.sueltas(P.empresas.reales()).length, n = P.nCuenta(u.plan, total), ahora = P.tramoDe(u.plan, P.nPrecio(u, total)), luego = P.tramoDe(u.plan, n + 1);
    if (n + 1 > pl.empresas || luego.hasta <= ahora.hasta) return null;
    return { ahora, luego, n: n + 1, precio: P.precio(u.plan, u.periodo, n + 1), pagado: !!u.pagado };
  };
  /* Uso de IA de este mes de una empresa (Consultora y Grupos): { n, lim } o null si el plan no tiene cuota por empresa.
     Se lee de la cuenta tal como llegó al abrir la página. */
  P.iaEmpresa = (id, u) => {
    if (A.vistaGrupo) id = A.vistaGrupo.real(id);
    { const l = P.empresas.reales(), e = l.find((x) => x.id === id); if (P.esSociedadDe(e, l)) id = e.grupo; } // la cuota es del cliente entero
    u = u || P.user; if (!u || !u.iaEmpresaLimite) return null;
    const x = (u.usoIAEmpresa || {})[id || 'principal'] || {}, m = x[new Date().toISOString().slice(0, 7)] || {};
    return { n: m.n || 0, lim: u.iaEmpresaLimite.mes };
  };
  /* ---------- Créditos extra de IA ----------
     Saldo de la cuenta que se usa solo cuando una cuota de IA pararía una consulta (la diaria de la cuenta o, en Consultora y
     Grupos, la mensual o la diaria de la empresa). P.dialogoCreditos: saldo, uso de hoy, historial y, si la compra está
     activada en el servidor, los paquetes. P.dialogoTope: lo que se ha agotado, cuándo se renueva y el saldo (lo abre api()
     cuando el servidor responde 429 con «cuota»). Son <dialog> modales: quedan por encima de los diálogos del Mapa societario. */
  const CREDITOS_AL_CARGAR = { hash: location.hash === '#creditos', ok: /[?&]creditos=ok/.test(location.search) };
  const numEs = (x) => (Math.round((+x || 0) * 100) / 100).toLocaleString('es-ES');
  const fechaEs = (iso, conAno) => { const d = new Date(String(iso).slice(0, 10) + 'T12:00:00Z'); return isNaN(d) ? '' : d.toLocaleDateString('es-ES', Object.assign({ day: 'numeric', month: 'long' }, conAno ? { year: 'numeric' } : {})); };
  const nombreEmpresa = (id) => { try { const e = id && P.empresas && P.empresas.lista().find((x) => x.id === id); return e ? e.nombre : ''; } catch (x) { return ''; } };
  function dialogoCr(html, cls) {
    const dl = document.createElement('dialog'); dl.className = 'cr-dlg ef-card ' + (cls || '');
    dl.innerHTML = `<button type="button" class="icon-btn cr-x" aria-label="Cerrar" data-crx>×</button>${html}`;
    document.body.appendChild(dl);
    dl.addEventListener('close', () => dl.remove());
    dl.addEventListener('click', (e) => { if (e.target === dl || e.target.closest('[data-crx]')) dl.close(); });
    try { dl.showModal(); } catch (x) { dl.setAttribute('open', ''); }
    return dl;
  }
  function textoUso(q) {
    if (!q || !q.cuenta) return '';
    const e = q.empresa;
    return `Hoy: ${numEs(q.cuenta.usado)} de ${q.cuenta.limite} consultas de su cuenta (se renueva mañana).` + (e ? ` Esta empresa: ${numEs(e.mes)} de ${e.limMes} este mes (se renueva el día 1) y ${numEs(e.dia)} de ${e.limDia} hoy.` : '');
  }
  async function comprar(id, btn, msg) {
    btn.disabled = true; msg.textContent = 'Abriendo la página segura de pago…';
    try { const r = await api('/me/creditos/checkout', { method: 'POST', body: JSON.stringify({ paquete: id }) }); location.href = r.url; } catch (x) { btn.disabled = false; msg.textContent = x.message; }
  }
  P.dialogoCreditos = async function (opts) {
    opts = opts || {};
    if (P.mode !== 'server') return;
    let r; try { r = await api('/me/creditos'); } catch (x) { if (P.toast) P.toast(x.message, 6000); return; }
    if (P.user && r.saldo != null) P.user.creditosIA = r.saldo;
    const iva = r.compra && r.compra.iva === 'se-suma' ? 'más IVA' : 'IVA no incluido';
    const signo = (d) => (d > 0 ? '+' : d < 0 ? '−' : '') + numEs(Math.abs(d));
    const movs = (r.movimientos || []).slice(0, 200);
    const dl = dialogoCr(`<div class="eyebrow">Uso de IA · créditos extra</div>
      <h3 class="cr-h">${r.demo ? 'La cuenta de demostración no usa créditos extra' : `Créditos extra: <span data-crsaldo>${numEs(r.saldo)}</span>`}</h3>
      ${opts.compraOk ? '<p class="small cr-ok" role="status" style="margin:0">Compra recibida. Los créditos se suman en cuanto la pasarela confirma el pago; si aún no los ve, vuelva a abrir esta ventana en unos segundos.</p>' : ''}
      <p class="small" style="margin:0">${escH(textoUso(r.uso))}</p>
      ${r.demo ? '<p class="small muted" style="margin:0">La demostración se para en su propio límite diario, que comparten quienes la usan a la vez.</p>' : `<p class="small muted" style="margin:0">Los créditos extra se usan solos cuando una consulta pasaría de un límite de IA: el diario de su cuenta o, en Consultora y Grupos, el mensual o el diario de cada empresa. Solo se descuenta la parte que pasa del límite y, si la consulta falla, se devuelve. Un crédito equivale a una consulta del asistente; una de guía o navegación, 0,25; el agente de mercado, 5; una consulta del Mapa societario, de 1 a 6 según el documento. Por volumen de texto, cada ${numEs(r.caracteresPorCredito)} caracteres por encima del límite cuentan como un crédito.</p>
      ${r.compra ? `<div class="cr-paq">${r.compra.paquetes.map((p) => `<button type="button" class="btn solid" data-crpaq="${escH(p.id)}">Comprar ${numEs(p.creditos)} créditos · ${P.eur(p.eur)} <small>${iva}</small></button>`).join('')}</div><p class="small muted" style="margin:0" data-crmsg>Pago único con tarjeta en la página segura de Stripe. Precios ${iva === 'más IVA' ? 'sin IVA: el IVA se suma en la página de pago' : 'con IVA no incluido'}.</p>` : '<p class="small" style="margin:0">Pida a su consultor o administrador más créditos.</p>'}
      <h4 style="margin:6px 0 0">Historial</h4>
      ${movs.length ? `<div class="table-wrap cr-tabla"><table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Saldo</th><th style="text-align:left">Motivo</th></tr></thead><tbody>${movs.map((m) => `<tr><td>${escH(new Date(m.fecha).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td style="color:${m.delta < 0 ? 'var(--warn)' : 'var(--go)'}">${signo(m.delta)}</td><td>${numEs(m.saldo)}</td><td style="text-align:left">${escH(m.motivo)}${m.empresa ? ` <span class="muted">· ${escH(nombreEmpresa(m.empresa) || m.empresa)}</span>` : ''}${m.funcion ? ` <span class="muted">· ${escH(m.funcion)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted" style="margin:0">Sin movimientos todavía.</p>'}`}
      <div class="row"><button type="button" class="btn ghost" data-crx>Cerrar</button></div>`, 'cr-creditos');
    dl.querySelectorAll('[data-crpaq]').forEach((b) => b.onclick = () => comprar(b.dataset.crpaq, b, dl.querySelector('[data-crmsg]')));
    return dl;
  };
  P.dialogoTope = function (info) {
    if (!info || !info.cuota || document.querySelector('dialog.cr-tope')) return null;
    const em = info.empresa && info.empresa !== 'principal' ? nombreEmpresa(info.empresa) : info.empresa === 'principal' ? nombreEmpresa('principal') : '';
    const renueva = info.cuota === 'empresa-mes' ? `el ${fechaEs(info.renueva, true)}, día 1 del mes` : `mañana, ${fechaEs(info.renueva)}`;
    const dl = dialogoCr(`<div class="eyebrow">Límite de IA alcanzado</div>
      <h3 class="cr-h">Se ha agotado ${escH(info.que || 'la cuota de IA')}${em && /empresa/.test(info.cuota) ? ` (${escH(em)})` : ''}</h3>
      <p class="small" style="margin:0">Se renueva ${escH(renueva)}. Hasta entonces, el resto de Atalaya sigue funcionando sin IA.</p>
      <p class="small" style="margin:0"><b>Créditos extra: ${numEs(info.creditos)}</b>${info.necesarios ? ` · esta consulta necesita ${numEs(info.necesarios)}` : ''}. Los créditos extra se usan solos al llegar al límite.</p>
      ${info.compra ? '' : '<p class="small" style="margin:0">Pida a su consultor o administrador más créditos.</p>'}
      <div class="row" style="flex-wrap:wrap">${info.compra ? '<button type="button" class="btn solid" data-crcomprar>Comprar créditos</button>' : ''}<button type="button" class="btn ghost" data-crhist>Ver créditos e historial</button><button type="button" class="btn ghost" data-crx>Cerrar</button></div>`, 'cr-tope');
    const abrir = () => { dl.close(); P.dialogoCreditos(); };
    const bc = dl.querySelector('[data-crcomprar]'); if (bc) bc.onclick = abrir;
    dl.querySelector('[data-crhist]').onclick = abrir;
    if (P.user && info.creditos != null) P.user.creditosIA = info.creditos;
    return dl;
  };
  P.avisoTramo = (u) => new Promise((resolve) => {
    const t = P.tramoAlCrear(u); if (!t) return resolve(true);
    const c = P.cuota(t.precio), back = document.createElement('div'); back.className = 'ef-back tr-back';
    back.innerHTML = `<div class="ef-card glass" role="alertdialog" aria-modal="true" aria-labelledby="trT" aria-describedby="trD" style="width:min(520px,100%)">
      <div class="eyebrow">Plan Consultora · cambio de tramo</div>
      <h3 id="trT" style="margin:0;font-family:var(--font-display);font-weight:500;font-size:1.4rem">Con esta empresa pasa al tramo ${escH(t.luego.n.replace(/^De /, 'de ').replace(/^Hasta /, 'hasta ').replace(/ empresas cliente$/, ' empresas'))}: <span style="white-space:nowrap">${P.eur(c.importe)}${c.unidad}</span></h3>
      <div id="trD" class="stack" style="gap:6px"><p class="small" style="margin:0">Será su empresa cliente número ${t.n}. Hoy paga el tramo ${escH(t.ahora.n.toLowerCase())} (${P.eur(P.cuota(P.precio(P.user.plan, P.user.periodo, t.ahora.hasta)).importe)}${c.unidad}); su propia empresa no cuenta. Precios sin IVA.</p>
      <p class="small muted" style="margin:0">${t.pagado ? 'Como su acceso ya está activado, la nueva cuota se aplica cuando nuestro equipo la confirme; le avisaremos. Mientras, sigue con su cuota actual. Si más adelante borra empresas y baja de tramo, la cuota baja en la siguiente renovación.' : 'Está en la prueba gratuita: puede crearla sin coste y verá el nuevo precio en «Mi plan». Si borra empresas y vuelve a un tramo menor, el precio vuelve a bajar.'}</p></div>
      <div class="row"><button type="button" class="btn solid" data-tr="si">Crear la empresa</button><button type="button" class="btn ghost" data-tr="no">Cancelar</button></div>
    </div>`;
    const fin = (v) => { back.remove(); document.removeEventListener('keydown', esc, true); resolve(v); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fin(false); } };
    document.addEventListener('keydown', esc, true);
    back.querySelector('[data-tr="si"]').onclick = () => fin(true);
    back.querySelector('[data-tr="no"]').onclick = () => fin(false);
    document.body.appendChild(back); back.querySelector('[data-tr="si"]').focus();
  });
  /* ---------- Varias pestañas y varios equipos ----------
     Cada dato que esta pestaña carga o guarda se recuerda tal como lo tenía la página (BASE). Antes de guardar se comprueba si
     alguien lo ha cambiado desde entonces (otra pestaña, u otro equipo en el servidor). Si es así, no se pisa: se combinan los
     dos cambios (combinar3) y se guarda el resultado. Las demás pestañas se enteran por BroadcastChannel y, al volver a ellas,
     se actualizan solas; si están a la vista, avisan. */
  const BASE = new Map(); // id de almacén → { j: JSON que tiene la página, sj: JSON guardado (servidor), ver: versión del servidor }
  const TAB = uid();
  const CALLADOS = ['nota']; // cachés calculadas: se combinan sin avisar a nadie
  const canalDatos = (() => { try { return new BroadcastChannel('atalaya-datos'); } catch (e) { return null; } })();
  const jparse = (j) => { try { return j == null ? null : JSON.parse(j); } catch (e) { return null; } };
  const esObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const conId = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((x) => esObj(x) && x.id != null);
  /* Combinación a tres bandas: base (lo que vio esta página), mio (lo que quiere guardar) y suyo (lo que hay guardado ahora).
     Gana el cambio de cada lado allí donde el otro no tocó; si los dos cambiaron lo mismo, gana el de esta página (es la última
     acción de quien está mirando). Las listas de elementos con id se combinan elemento a elemento: altas de los dos lados,
     bajas solo si el otro lado no editó ese elemento. */
  function combinar3(base, mio, suyo) {
    if (igual(mio, base)) return suyo;
    if (igual(suyo, base) || igual(mio, suyo)) return mio;
    if (esObj(mio) && esObj(suyo)) {
      const b = esObj(base) ? base : {}, out = {};
      for (const k of new Set([...Object.keys(suyo), ...Object.keys(mio)])) {
        const enM = k in mio, enS = k in suyo, enB = k in b;
        if (enM && enS) out[k] = combinar3(b[k], mio[k], suyo[k]);
        else if (enM) { if (!(enB && igual(mio[k], b[k]))) out[k] = mio[k]; } // el otro lado lo quitó: se quita si aquí no cambió
        else if (enS) { if (!(enB && igual(suyo[k], b[k]))) out[k] = suyo[k]; }
      }
      return out;
    }
    if ((conId(mio) || conId(suyo)) && Array.isArray(mio) && Array.isArray(suyo)) {
      const idx = (a) => new Map((Array.isArray(a) ? a : []).filter(esObj).map((x) => [String(x.id), x]));
      const B = idx(base), M = idx(mio), S = idx(suyo), out = [];
      const orden = [...suyo.map((x) => esObj(x) ? String(x.id) : null), ...mio.map((x) => esObj(x) ? String(x.id) : null)].filter((x) => x != null);
      for (const id of new Set(orden)) {
        const m = M.get(id), t = S.get(id), b0 = B.get(id);
        if (m && t) out.push(combinar3(b0, m, t));
        else if (m) { if (!(b0 && igual(m, b0))) out.push(m); } // lo borró el otro lado y aquí no se editó: fuera
        else if (t) { if (!(b0 && igual(t, b0))) out.push(t); }
      }
      return out;
    }
    // Tablas sin identificador (productos, clientes, ventas en camino…): las altas y cambios de los dos lados. Lo que el otro
    // quitó o cambió y aquí sigue como estaba se va; una fila con el mismo nombre tocada en los dos lados se queda con la de aquí
    const filas = (a) => Array.isArray(a) && a.every(esObj);
    if (filas(mio) && filas(suyo)) {
      const set = (a) => new Set((filas(a) ? a : []).map((x) => JSON.stringify(x))), B = set(base), M = set(mio), S = set(suyo), nom = (x) => x.ref || x.nombre || x.cliente || x.area || x.canal || x.zona || null;
      const mias = mio.filter((x) => { const j = JSON.stringify(x); return !(B.has(j) && !S.has(j)); }), nombres = new Set(mias.map(nom).filter(Boolean));
      return mias.concat(suyo.filter((x) => { const j = JSON.stringify(x); return !B.has(j) && !M.has(j) && !(nom(x) && nombres.has(nom(x))); }));
    }
    return mio;
  }
  P.combinar3 = combinar3;
  const NOMBRES = { agenda: 'la mesa de trabajo', simulador: 'el simulador', estrategia: 'el sistema estratégico', personas: 'personas y equipos', intervencion: 'la auditoría integral', consultor: 'el cuaderno del consultor', libro: 'el libro corporativo', grupo: 'el grupo empresarial', empresas: 'las empresas de la cuenta' };
  const nombreDe = (k) => NOMBRES[String(k).split('--')[0]] || 'estos datos';
  const callado = (k) => CALLADOS.includes(String(k).split('--')[0]);
  function avisoCombinado(key) {
    if (callado(key)) return;
    banda(`Mientras trabajaba, otra pestaña u otro equipo guardó cambios en ${escH(nombreDe(key))}. Se han combinado con los suyos sin perder ninguno. Actualice la página para verlo todo junto.`, { tipo: 'warn', clave: 'combinado:' + key, accion: { texto: 'Actualizar', fn: () => location.reload() } });
  }
  const avisarPestanas = (id, key) => { if (canalDatos) try { canalDatos.postMessage({ tab: TAB, id, key, user: P.user && P.user.id }); } catch (e) { /* sin canal */ } };
  /* Guardado con versión en este navegador (modo local y empresa modelo): leer() da el JSON guardado ahora, escribir(obj) lo guarda */
  function guardarLocal(id, key, obj, leer, escribir) {
    const b = BASE.get(id), actual = leer();
    let final = obj;
    if (b && actual != null && actual !== b.j && obj != null) { final = combinar3(jparse(b.j), obj, jparse(actual)); avisoCombinado(key); }
    escribir(final);
    if (obj == null) BASE.delete(id); else BASE.set(id, { j: JSON.stringify(obj) });
    avisarPestanas(id, key);
  }
  // Se apunta lo que vio la página solo la primera vez: si otra parte de la misma página vuelve a leer el dato para consultarlo,
  // la página sigue teniendo en memoria su versión, y es esa la que hay que combinar al guardar
  const verlo = (id, v) => { if (!BASE.has(id)) BASE.set(id, { j: JSON.stringify(v ?? null) }); return v; };
  /* Guardado con versión en el servidor: manda la versión que vio; si el servidor tiene otra, responde 409 con lo que hay y
     se combina. Si la página tiene pendiente una combinación anterior (sj distinto de j), se combina antes de mandar.
     Los guardados de un mismo dato desde esta página van uno tras otro: si el segundo saliera antes de que vuelva el primero,
     llevaría la versión de antes y el servidor lo tomaría por un cambio de otra pestaña (409 y aviso de «combinado»). */
  const enCurso = new Map();
  function guardarServidor(key, obj) {
    const previo = enCurso.get(key) || Promise.resolve();
    const este = previo.catch(() => {}).then(() => guardarServidorYa(key, obj));
    enCurso.set(key, este);
    const limpiar = () => { if (enCurso.get(key) === este) enCurso.delete(key); };
    este.then(limpiar, limpiar);
    return este;
  }
  async function guardarServidorYa(key, obj) {
    const id = 's:' + key, b = BASE.get(id);
    const mandar = async (cuerpo, ver) => api('/data/' + encodeURIComponent(key), { method: 'PUT', body: JSON.stringify(cuerpo), headers: Object.assign({ 'Content-Type': 'application/json' }, ver != null ? { 'X-Atalaya-Version': ver } : {}) });
    let final = obj;
    if (obj != null && b && b.sj != null && b.sj !== b.j) final = combinar3(jparse(b.j), obj, jparse(b.sj));
    let r;
    try { r = await mandar(final, b ? (b.ver || '') : null); }
    catch (e) {
      if (!(e && e.status === 409 && e.body && e.body.conflicto) || obj == null) throw e;
      final = combinar3(b ? jparse(b.j) : null, obj, e.body.data);
      r = await mandar(final, e.body.ver || '');
      avisoCombinado(key);
    }
    if (obj == null) BASE.delete(id); else BASE.set(id, { j: JSON.stringify(obj), sj: JSON.stringify(final), ver: (r && r.ver) || '' });
    avisarPestanas(id, key);
  }
  async function leerServidor(key) {
    const r = await api('/data/' + encodeURIComponent(key));
    // El servidor siempre responde { data, ver }: sin cuerpo (cortado a medias) la lectura ha fallado, no es «sin datos»
    if (!r || typeof r !== 'object') throw Object.assign(new Error('Respuesta incompleta del servidor'), { status: 0 });
    const v = r ? r.data : null, id = 's:' + key, b = BASE.get(id);
    if (!b) BASE.set(id, { j: JSON.stringify(v ?? null), sj: JSON.stringify(v ?? null), ver: (r && r.ver) || '' });
    else Object.assign(b, { sj: JSON.stringify(v ?? null), ver: (r && r.ver) || '' }); // se sabe qué hay guardado y con qué versión
    return v;
  }
  /* Otra pestaña ha guardado algo que esta página tiene cargado: si está oculta, se actualiza al volver; si se ve, avisa */
  let recargarAlVolver = false;
  if (canalDatos) canalDatos.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.tab === TAB || !BASE.has(m.id) || (P.user && m.user && m.user !== P.user.id) || callado(m.key)) return;
    if (document.hidden) { recargarAlVolver = true; return; }
    banda(`Se han guardado cambios en ${escH(nombreDe(m.key))} desde otra pestaña. Lo que haga aquí se combinará con ellos; actualice para verlos.`, { tipo: 'warn', clave: 'otra:' + m.key, accion: { texto: 'Actualizar', fn: () => location.reload() } });
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && recargarAlVolver) location.reload(); });
  // Si en otra pestaña se elige otra empresa, esta sigue con la suya (y lo dice): así nada se guarda en la empresa equivocada
  addEventListener('storage', (e) => {
    if (e.key !== ACT || !e.newValue) return;
    let nueva; try { nueva = JSON.parse(e.newValue); } catch (x) { return; }
    if (nueva === actTab) return;
    const nom = (id) => { const x = REG && REG.lista ? REG.lista.find((y) => y.id === id) : null; return (x && x.nombre) || (id === MID ? 'la empresa modelo' : 'otra empresa'); };
    const fin = (t) => String(t).replace(/\.+$/, '');
    banda(`En otra pestaña ha pasado a ${escH(fin(nom(nueva)))}. Esta pestaña sigue trabajando con ${escH(fin(nom(actTab)))}.`, { tipo: 'warn', clave: 'empresa:' + nueva, accion: { texto: 'Cambiar aquí también', fn: () => { ponerAct(nueva); location.reload(); } } });
  });

  /* Datos de otra empresa de la cuenta (grupo empresarial) */
  P.loadDataOf = async function (key, id, op) {
    await P.ready;
    if (A.vistaGrupo && A.vistaGrupo.esVista(id || P.empresaId()) && SCOPED.includes(key)) return A.vistaGrupo.leer(key, id || P.empresaId());
    if ((id || P.empresaId()) === MID && SCOPED.includes(key)) return P.modelo.leer(key);
    const k = dk(key, id);
    if (P.mode === 'server') { const pd = leerPend(k); if (pd) return pd.v; try { const r = await api('/data/' + encodeURIComponent(k)); return r && r.data; } catch (e) { if (op && op.estricto) throw e; return null; } }
    const s = L.session(); return s ? LS.get(`atalaya.data.${s.id}.${k}`) : null;
  };

  /* Escribir un dato de otra empresa de la cuenta (grupo empresarial) sin cambiar la empresa activa: «key» para la principal,
     «key--id» para las demás. Mismo trato que saveData: en el servidor, si falla, queda pendiente y se reenvía. */
  P.saveDataOf = async function (key, id, obj) {
    await P.ready;
    id = id || P.empresaId();
    if (A.vistaGrupo && A.vistaGrupo.esVista(id) && SCOPED.includes(key)) return A.vistaGrupo.guardar(key, obj, id);
    if (id === MID && SCOPED.includes(key)) { P.modelo.guardar(key, obj); return; }
    const k = dk(key, id);
    if (P.mode === 'server') {
      try { await api('/data/' + encodeURIComponent(k), { method: 'PUT', body: JSON.stringify(obj) }); quitarPend(k); }
      catch (e) { ponerPend(k, obj, e); }
      return;
    }
    const s = L.session(); if (s) LS.set(`atalaya.data.${s.id}.${k}`, obj);
  };
  P.saveData = async function (key, obj) {
    await P.ready;
    if (enGrupo() && SCOPED.includes(key)) return A.vistaGrupo.guardar(key, obj);
    if (P.empresaId() === MID && SCOPED.includes(key)) {
      const mk = MK('d.' + key);
      guardarLocal('m:' + key, key, obj, () => { try { return localStorage.getItem(mk); } catch (e) { return null; } }, (o) => P.modelo.guardar(key, o));
      return;
    }
    key = dk(key);
    if (P.mode === 'server') {
      // Si el servidor no lo recibe, se queda una copia en este navegador marcada como pendiente y se reenvía después
      try { await guardarServidor(key, obj); quitarPend(key); }
      catch (e) { ponerPend(key, obj, e); }
      return;
    }
    const s = L.session(); if (!s) return;
    const lk = `atalaya.data.${s.id}.${key}`;
    guardarLocal('l:' + lk, key, obj, () => { try { return localStorage.getItem(lk); } catch (e) { return null; } }, (o) => { if (o == null) LS.del(lk); else LS.set(lk, o); });
  };
  P.loadData = async function (key) {
    await P.ready;
    if (enGrupo() && SCOPED.includes(key)) { await P.empresas.cargar(); return A.vistaGrupo.leer(key); }
    if (P.empresaId() === MID && SCOPED.includes(key)) return verlo('m:' + key, P.modelo.leer(key));
    key = dk(key);
    if (P.mode === 'server') {
      // Una copia pendiente es más nueva que lo que tiene el servidor (no llegó a guardarse): manda la copia
      const pd = leerPend(key); if (pd) { setTimeout(reenviar, 0); return pd.v; }
      try { return await leerServidor(key); } catch (e) { return null; }
    }
    const s = L.session(); if (!s) return null;
    const lk = `atalaya.data.${s.id}.${key}`;
    return verlo('l:' + lk, LS.get(lk));
  };

  /* ---------- Guardado pendiente (modo servidor) ----------
     Cada dato que el servidor no acepta (sin conexión, sesión caducada, prueba terminada, plan, tamaño, cupo) se guarda en
     este navegador con la clave atalaya.pend.<usuario>.<dato> (el dato ya lleva la empresa). Se reenvía con la siguiente
     respuesta buena del servidor, cada 60 s y al recuperar la conexión. Una sola banda avisa y se va actualizando. */
  const PK = (key) => `atalaya.pend.${(P.user && P.user.id) || 'anon'}.${key}`;
  let hayPend = false, reenviando = false, tReint = null, ultimoMotivo = '';
  const pendientes = () => { const pre = PK(''), out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) out.push(k.slice(pre.length)); } } catch (e) { /* sin almacenamiento */ } return out; };
  const leerPend = (key) => { try { return JSON.parse(localStorage.getItem(PK(key))); } catch (e) { return null; } };
  const quitarPend = (key) => { try { localStorage.removeItem(PK(key)); } catch (e) { /* sin almacenamiento */ } };
  const motivoDe = (e) => {
    const st = e && e.status;
    if (!st) return 'no hay conexión con el servidor';
    if (st === 401) return 'su sesión ha caducado; vuelva a entrar con su correo y su contraseña';
    if (st === 402) return 'su periodo de prueba ha terminado o su acceso necesita activarse';
    if (st === 403) return 'su plan no permite guardar estos datos' + (e.message ? ` (${e.message.replace(/\.$/, '')})` : '');
    if (st === 409) return 'la sesión abierta en este navegador es de otra cuenta';
    if (st === 413) return 'los datos son demasiado grandes para guardarlos de una vez';
    if (st === 429) return 'se ha alcanzado el límite de guardados por ahora';
    return `el servidor ha respondido con un error (${st})`;
  };
  function ponerPend(key, obj, e) {
    let ok = true;
    try { localStorage.setItem(PK(key), JSON.stringify({ v: obj, ts: Date.now(), st: (e && e.status) || 0 })); } catch (x) { ok = false; }
    hayPend = true; programar();
    avisoFallo(e, ok);
  }
  function programar() {
    if (!tReint) tReint = setInterval(() => { if (pendientes().length) reenviar(); else { clearInterval(tReint); tReint = null; } }, 60000);
  }
  addEventListener('online', () => { if (hayPend) reenviar(); });
  function avisoFallo(e, copia) {
    const mot = motivoDe(e);
    banda(`<b>No se ha podido guardar en el servidor:</b> ${escH(mot)}. ${copia === false ? 'Tampoco queda sitio en este navegador para conservar la copia: no cierre esta página y libere espacio antes de seguir.' : 'Sus cambios se conservan en este navegador y se reenviarán.'}`,
      { tipo: e && e.status === 401 ? 'stop' : 'warn', clave: 'srv:' + mot, reintentar: true, entrar: !!(e && (e.status === 401 || e.status === 409)) });
    ultimoMotivo = mot;
  }
  /* Reenvía lo pendiente. Antes comprueba que la sesión sigue siendo de este usuario: así nunca se guarda en otra cuenta. */
  async function reenviar() {
    if (reenviando || P.mode !== 'server' || !P.user) return;
    const ks = pendientes(); hayPend = ks.length > 0; if (!ks.length) return;
    reenviando = true;
    try {
      const me = await api('/me');
      if (!me || !me.user || me.user.id !== P.user.id) throw Object.assign(new Error('Otra cuenta'), { status: 409 });
      for (const k of ks) {
        const pd = leerPend(k); if (!pd) continue;
        await api('/data/' + encodeURIComponent(k), { method: 'PUT', body: JSON.stringify(pd.v) });
        // Solo se quita si no ha llegado otra versión mientras se enviaba
        const ya = leerPend(k); if (ya && ya.ts === pd.ts) quitarPend(k);
      }
      hayPend = pendientes().length > 0;
      if (!hayPend) { ultimoMotivo = ''; banda('Sus cambios pendientes ya están guardados en el servidor.', { tipo: 'ok', clave: 'ok', dura: 5000 }); }
    } catch (e) { avisoFallo(e, true); }
    finally { reenviando = false; }
  }
  P.pendientes = () => pendientes().length;
  P.reenviar = reenviar;
  /* Sin sitio en el navegador (modo local o copias de la empresa modelo) */
  function sinSitio() {
    banda('<b>No se ha podido guardar en este navegador:</b> el almacenamiento está lleno. Los últimos cambios no se han guardado; libere espacio (por ejemplo, borrando empresas o archivos que ya no use) y vuelva a intentarlo.', { tipo: 'stop', clave: 'lleno' });
  }
  /* Banda de aviso: una sola, que se actualiza. Si la persona la cierra, no vuelve a salir hasta que cambie el motivo. */
  let bandaOculta = '';
  function banda(html, o) {
    o = o || {};
    const pon = () => {
      let b = document.getElementById('atGuardado');
      if (!html) { if (b) b.remove(); return; }
      if (o.clave && bandaOculta === o.clave) return;
      if (!b) { b = document.createElement('div'); b.id = 'atGuardado'; b.className = 'at-aviso'; b.setAttribute('role', 'status'); b.setAttribute('aria-live', 'polite'); document.body.appendChild(b); }
      b.dataset.tipo = o.tipo || 'warn'; b.dataset.clave = o.clave || '';
      b.innerHTML = `<span class="at-aviso-t">${html}</span>${o.entrar ? '<a class="btn ghost small" href="acceso.html" target="_blank" rel="noopener">Entrar de nuevo</a>' : ''}${o.reintentar ? '<button type="button" class="btn ghost small" data-reint>Reintentar ahora</button>' : ''}${o.accion ? '<button type="button" class="btn solid small" data-accion></button>' : ''}<button type="button" class="icon-btn at-aviso-x" aria-label="Ocultar el aviso">×</button>`;
      const ab = b.querySelector('[data-accion]'); if (ab) { ab.textContent = o.accion.texto; ab.onclick = o.accion.fn; }
      const rb = b.querySelector('[data-reint]'); if (rb) rb.onclick = () => { rb.disabled = true; rb.textContent = 'Reintentando…'; reenviar().then(() => { if (rb.isConnected) { rb.disabled = false; rb.textContent = 'Reintentar ahora'; } }); };
      b.querySelector('.at-aviso-x').onclick = () => { bandaOculta = o.clave || ''; b.remove(); };
      if (o.dura) setTimeout(() => { if (b.isConnected && b.dataset.clave === (o.clave || '')) b.remove(); }, o.dura);
    };
    if (o.clave !== bandaOculta) bandaOculta = '';
    if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon, { once: true });
  }
  P.banda = banda;
  /* Aviso breve abajo (se va solo) */
  P.toast = function (msg, ms) {
    const pon = () => {
      let t = document.getElementById('atToast');
      if (!t) { t = document.createElement('div'); t.id = 'atToast'; t.className = 'toast at-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
      t.textContent = msg; clearTimeout(t._t); t._t = setTimeout(() => t.remove(), ms || 5000);
    };
    if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon, { once: true });
  };

  /* ---------- Copia de los datos de la cuenta: descargar e importar ----------
     Una copia es un JSON con todo lo que la cuenta guarda: el registro de empresas («empresas»), el grupo empresarial
     («grupo») y, de cada empresa real, sus datos por mundo (SCOPED; las que no son la principal llevan «--id»).
     La empresa modelo no va en la copia: es ficticia y vive solo en este navegador.
     Importar nunca sustituye nada sin avisar: se enseña un resumen y, si la cuenta ya tiene datos, solo se ofrece
     «Reemplazar todo» con una confirmación expresa. */
  const COPIA = 'atalaya-copia';
  const RE_CLAVE = /^(?:(empresas)|(grupo|foto|simulador|estrategia|personas|consultor|agenda|nota|libro|intervencion)(?:--([a-z0-9_-]{1,40}))?)$/i;
  // Datos que el servidor solo guarda en algunos planes (como CLAVES en server/server.mjs)
  const FUNCION_DE = { estrategia: 'estrategia', personas: 'personas', intervencion: 'intervencion', consultor: 'consultor', grupo: 'varias' };
  const NOMBRE_DATO = { empresas: 'registro de empresas', grupo: 'grupo empresarial', foto: 'la foto de la empresa', futuros: 'las hipótesis de futuro', simulador: 'simulador de inversión', estrategia: 'sistema estratégico', personas: 'personas y equipos', consultor: 'cuaderno del consultor', agenda: 'mesa de trabajo', nota: 'nota de la empresa', libro: 'libro corporativo', intervencion: 'auditoría integral' };
  async function leerCrudo(k) {
    if (P.mode === 'server') { const pd = leerPend(k); if (pd) return pd.v; const r = await api('/data/' + encodeURIComponent(k)); return r ? r.data : null; }
    const s = L.session(); return s ? LS.get(`atalaya.data.${s.id}.${k}`) : null;
  }
  async function escribirCrudo(k, v) {
    if (P.mode === 'server') { await api('/data/' + encodeURIComponent(k), { method: 'PUT', body: JSON.stringify(v) }); quitarPend(k); return; }
    const s = L.session(); if (!s) throw new Error('Inicie sesión.');
    if (v == null) { LS.del(`atalaya.data.${s.id}.${k}`); return; }
    if (!LS.set(`atalaya.data.${s.id}.${k}`, v)) throw new Error('No queda sitio en este navegador.');
  }
  const idsDe = (emp) => { const l = emp && Array.isArray(emp.lista) ? emp.lista.filter((e) => e && e.id && !e.modelo) : []; return l.length ? l.map((e) => e.id) : ['principal']; };
  const clavesDe = (ids) => ['empresas'].concat(DE_GRUPO, ...ids.map((id) => SCOPED.concat(id === 'principal' ? [] : DE_GRUPO).map((k) => (id === 'principal' ? k : k + '--' + id))));
  /* Lee todo lo de la cuenta (sin pasar por la empresa activa ni por la empresa modelo) */
  P.leerCuenta = async function () {
    await P.ready;
    const emp = await leerCrudo('empresas'), datos = {};
    for (const k of clavesDe(idsDe(emp))) { const v = k === 'empresas' ? emp : await leerCrudo(k); if (v != null) datos[k] = v; }
    return { empresas: emp, datos };
  };
  P.exportarDatos = async function () {
    await P.ready;
    const u = P.user || {}, { empresas: emp, datos } = await P.leerCuenta();
    const lista = emp && Array.isArray(emp.lista) ? emp.lista.filter((e) => e && !e.modelo) : [{ id: 'principal', nombre: u.empresa || 'Mi empresa' }];
    // Sin registro guardado todavía: la copia lleva el de siempre (solo la principal) para poder importarse
    if (!datos.empresas) datos.empresas = { lista: lista.map((e) => Object.assign({ rol: 'holding', participacion: 100 }, e)) };
    // Mapa societario de cada empresa: sus documentos van aparte («mapa»), con todo lo que guarda el servidor
    const mapa = {};
    if (P.mode === 'server') for (const e of lista) { try { const r = await api('/mapa/' + encodeURIComponent(e.id) + '/copia'); if (r && r.docs && Object.keys(r.docs).length) mapa[e.id] = r.docs; } catch (x) { /* sin mapa */ } }
    const copia = { formato: COPIA, version: 1, app: 'Atalaya 360°', appVersion: P.VERSION, fecha: new Date().toISOString(), modo: P.mode,
      cuenta: { email: u.email || '', nombre: u.nombre || '', plan: u.plan || '', periodo: u.periodo || '' },
      empresas: lista.map((e) => ({ id: e.id, nombre: e.nombre || '' })), claves: Object.keys(datos), datos, mapa };
    const blob = new Blob([JSON.stringify(copia, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = `atalaya-copia-${(u.email || 'cuenta').split('@')[0].replace(/[^\w.-]+/g, '_')}-${today()}.json`; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    return { claves: copia.claves.length, empresas: copia.empresas.length, bytes: blob.size };
  };
  // Mensaje claro si la copia no se puede leer (por ejemplo, el servidor no deja leer con la prueba terminada)
  P.motivoCopia = (e) => (e && e.status === 402 ? 'Con el acceso sin activar el servidor no permite leer sus datos desde aquí. Escríbanos o llámenos y le enviaremos una copia completa ' + P.CONTACTO.respuesta + '.' : e && e.status === 401 ? 'Su sesión ha caducado: vuelva a entrar para descargar sus datos.' : 'No se han podido leer sus datos' + (e && e.message ? ` (${e.message.replace(/\.$/, '')})` : '') + '.');
  P.descargarDatos = async function (msgEl) {
    const di = (t, c) => { if (msgEl) { msgEl.textContent = t; msgEl.style.color = c || ''; } else P.toast(t, 7000); };
    di('Preparando la copia…');
    try { const r = await P.exportarDatos(); di(`Copia descargada: ${r.empresas} ${r.empresas === 1 ? 'empresa' : 'empresas'} y ${r.claves} ${r.claves === 1 ? 'dato' : 'datos'} (${Math.max(1, Math.round(r.bytes / 1024))} KB). Guárdela en un lugar seguro.`, 'var(--go)'); return r; }
    catch (e) { di(P.motivoCopia(e), 'var(--stop)'); return null; }
  };
  /* Comprueba una copia leída de un archivo. Devuelve { ok, errores, avisos, resumen, escribir } */
  P.validarCopia = function (c) {
    const errores = [], avisos = [];
    if (!c || typeof c !== 'object' || c.formato !== COPIA || !c.datos || typeof c.datos !== 'object' || Array.isArray(c.datos)) return { ok: false, errores: ['El archivo no es una copia de datos de Atalaya.'] };
    const emp = c.datos.empresas;
    if (!emp || !Array.isArray(emp.lista) || !emp.lista.some((e) => e && e.id === 'principal')) errores.push('La copia no tiene un registro de empresas válido (falta la empresa principal).');
    const ids = idsDe(emp), escribir = {}, otras = [];
    Object.keys(c.datos).forEach((k) => {
      const m = RE_CLAVE.exec(k);
      if (!m) { otras.push(k); return; }
      if (m[3] && !ids.includes(m[3])) { avisos.push(`Se ignora un dato de una empresa que no está en el registro (${k}).`); return; }
      const base = m[1] || m[2], f = FUNCION_DE[base];
      if (P.mode === 'server' && f && c.datos[k] != null && !P.puede(f, P.user, true)) { avisos.push(`No se importa ${NOMBRE_DATO[base]}${m[3] ? ' de una empresa' : ''}: no está incluido en su plan actual.`); return; }
      escribir[k] = c.datos[k];
    });
    if (otras.length) avisos.push(`Se ignoran ${otras.length} datos que esta versión no reconoce.`);
    const reales = emp && Array.isArray(emp.lista) ? emp.lista.filter((e) => e && !e.modelo) : [], lim = P.limiteEmpresas(), nCop = P.nCuenta(P.user && P.user.plan, P.sueltas(reales).length);
    if (nCop > lim) errores.push(`La copia tiene ${nCop} ${PLANES[P.user.plan] && PLANES[P.user.plan].clientes ? 'empresas cliente' : 'empresas'} y su plan admite ${lim}. Cambie antes de plan (menú de la cuenta · Mi plan) y vuelva a importarla.`);
    if (emp && Array.isArray(emp.lista)) escribir.empresas = Object.assign({}, emp, { lista: reales });
    const resumen = { fecha: c.fecha || '', email: (c.cuenta && c.cuenta.email) || '', plan: (c.cuenta && c.cuenta.plan) || '', version: c.appVersion || '', empresas: reales.map((e) => e.nombre || e.id), claves: Object.keys(escribir).length };
    return { ok: !errores.length, errores, avisos, resumen, escribir };
  };
  /* Escribe una copia validada sustituyendo todo lo de la cuenta. Primero el registro de empresas (el servidor comprueba
     que cada empresa exista), luego cada dato y, al final, se borra lo que la cuenta tenía y la copia no trae. */
  P.reemplazarCuenta = async function (escribir) {
    await P.ready;
    const antes = await P.leerCuenta(), fallos = [];
    const idsAntes = idsDe(antes.empresas), idsNuevos = idsDe(escribir.empresas);
    if (escribir.empresas && !escribir.empresas.inicio) escribir.empresas.inicio = { eleccion: 'importada', fecha: new Date().toISOString() };
    const orden = ['empresas'].concat(Object.keys(escribir).filter((k) => k !== 'empresas'));
    for (const k of orden) { try { await escribirCrudo(k, escribir[k]); } catch (e) { fallos.push({ k, msg: e.message }); if (k === 'empresas') return { ok: false, fallos }; } }
    for (const k of Object.keys(antes.datos)) if (!(k in escribir)) { try { await escribirCrudo(k, null); } catch (e) { fallos.push({ k, msg: e.message }); } }
    // Copias locales de cada mundo (espejos del navegador) y pendientes: fuera, para que manden los datos importados
    idsAntes.concat(idsNuevos).forEach((id) => SCOPED.forEach((k) => { LS.del(P.k(MBASE[k], id)); quitarPend(id === 'principal' ? k : k + '--' + id); }));
    quitarPend('empresas'); DE_GRUPO.forEach(quitarPend);
    ponerAct('principal'); REG = null;
    return { ok: !fallos.length, fallos };
  };
  P.importarDatos = function () {
    const back = document.createElement('div'); back.className = 'ef-back';
    const close = () => { back.remove(); removeEventListener('keydown', onKey); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    back.addEventListener('click', (ev) => { if (ev.target === back) close(); });
    const fecha = (s) => { const d = new Date(s); return isNaN(d) ? 'sin fecha' : d.toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }); };
    const paso1 = () => {
      back.innerHTML = `<div class="ef-card glass cp-card" role="dialog" aria-modal="true" aria-label="Importar una copia de datos">
        <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
        <div class="eyebrow">Importar una copia</div>
        <h3 class="cp-t">Elija el archivo de copia</h3>
        <p class="small muted" style="margin:0">Es el archivo .json que se obtiene con «Descargar todos mis datos». Antes de escribir nada verá un resumen de lo que contiene.</p>
        <label class="cp-file"><span>Archivo de copia</span><input type="file" accept=".json,application/json" data-file></label>
        <p class="small" data-msg role="alert" style="margin:0;color:var(--stop)"></p>
        <div class="row"><button type="button" class="btn ghost" data-cancel>Cancelar</button></div>
      </div>`;
      back.querySelector('.ef-x').onclick = close; back.querySelector('[data-cancel]').onclick = close;
      const inp = back.querySelector('[data-file]'), msg = back.querySelector('[data-msg]');
      inp.onchange = () => {
        const f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 60 * 1048576) { msg.textContent = 'El archivo es demasiado grande para ser una copia de Atalaya.'; return; }
        const rd = new FileReader();
        rd.onload = async () => {
          let c = null; try { c = JSON.parse(rd.result); } catch (e) { msg.textContent = 'El archivo no se puede leer: no es un JSON válido.'; return; }
          const v = P.validarCopia(c); if (!v.ok) { msg.textContent = v.errores.join(' '); return; }
          msg.textContent = 'Comprobando los datos actuales de su cuenta…'; msg.style.color = '';
          let actual = null; try { actual = await P.leerCuenta(); } catch (e) { msg.style.color = 'var(--stop)'; msg.textContent = P.motivoCopia(e); return; }
          paso2(v, actual, f.name);
        };
        rd.onerror = () => { msg.textContent = 'No se ha podido leer el archivo.'; };
        rd.readAsText(f);
      };
      setTimeout(() => inp.focus(), 30);
    };
    const paso2 = (v, actual, nombre) => {
      const r = v.resumen, conDatos = Object.keys(actual.datos).some((k) => k !== 'empresas') || idsDe(actual.empresas).length > 1;
      const nAct = idsDe(actual.empresas).length;
      back.innerHTML = `<form class="ef-card glass cp-card" role="dialog" aria-modal="true" aria-label="Resumen de la copia">
        <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
        <div class="eyebrow">Resumen de la copia</div>
        <h3 class="cp-t">${escH(nombre)}</h3>
        <dl class="cp-res">
          <dt>Fecha de la copia</dt><dd>${escH(fecha(r.fecha))}</dd>
          <dt>Cuenta de origen</dt><dd>${escH(r.email || 'sin indicar')}${r.plan && PLANES[r.plan] ? ' · plan ' + PLANES[r.plan].nombre : ''}${r.version ? ' · versión ' + escH(r.version) : ''}</dd>
          <dt>Empresas</dt><dd>${r.empresas.length}: ${r.empresas.map(escH).join(', ')}</dd>
          <dt>Datos que se importan</dt><dd>${r.claves}</dd>
        </dl>
        ${v.avisos.length ? `<ul class="small cp-avisos">${v.avisos.map((a) => `<li>${escH(a)}</li>`).join('')}</ul>` : ''}
        ${conDatos ? `<div class="cp-peligro"><p class="small" style="margin:0"><b>Su cuenta ya tiene datos</b> (${nAct} ${nAct === 1 ? 'empresa' : 'empresas'} y ${Object.keys(actual.datos).length} datos guardados). Importar la copia <b>reemplaza todo</b>: los datos actuales se sustituyen por los de la copia y no se pueden recuperar. Le recomendamos descargar antes una copia de lo que tiene ahora.</p>
          <button type="button" class="btn ghost small" data-bak>Descargar antes mis datos actuales</button>
          <label class="small cp-ok"><input type="checkbox" data-ok> Entiendo que se reemplazan todos los datos actuales de la cuenta.</label></div>`
          : '<p class="small muted" style="margin:0">Su cuenta no tiene datos guardados todavía: se cargará el contenido de la copia.</p>'}
        <p class="small" data-msg role="alert" style="margin:0"></p>
        <div class="row"><button class="btn ${conDatos ? 'del-btn' : 'solid'}" type="submit" ${conDatos ? 'disabled' : ''}>${conDatos ? 'Reemplazar todo' : 'Importar la copia'}</button><button type="button" class="btn ghost" data-otro>Elegir otro archivo</button><button type="button" class="btn ghost" data-cancel>Cancelar</button></div>
      </form>`;
      const f = back.querySelector('form'), msg = f.querySelector('[data-msg]'), sb = f.querySelector('[type=submit]');
      back.querySelector('.ef-x').onclick = close; f.querySelector('[data-cancel]').onclick = close; f.querySelector('[data-otro]').onclick = paso1;
      const ok = f.querySelector('[data-ok]'); if (ok) ok.onchange = () => { sb.disabled = !ok.checked; };
      const bk = f.querySelector('[data-bak]'); if (bk) bk.onclick = () => P.descargarDatos(msg);
      f.onsubmit = async (ev) => {
        ev.preventDefault(); if (conDatos && !(ok && ok.checked)) return;
        sb.disabled = true; msg.style.color = ''; msg.textContent = 'Importando…';
        try {
          const res = await P.reemplazarCuenta(v.escribir);
          if (!res.ok && res.fallos.some((x) => x.k === 'empresas')) { msg.style.color = 'var(--stop)'; msg.textContent = 'No se ha importado nada: ' + res.fallos[0].msg; sb.disabled = false; return; }
          back.innerHTML = `<div class="ef-card glass cp-card" role="dialog" aria-modal="true" aria-label="Copia importada">
            <div class="eyebrow">${res.ok ? 'Copia importada' : 'Copia importada en parte'}</div>
            <h3 class="cp-t">${res.ok ? 'Sus datos ya están cargados' : 'Algunos datos no se han podido importar'}</h3>
            ${res.ok ? `<p class="small muted" style="margin:0">${r.empresas.length} ${r.empresas.length === 1 ? 'empresa' : 'empresas'} y ${r.claves} datos. La aplicación se abre de nuevo con la empresa principal.</p>` : `<ul class="small">${res.fallos.map((x) => `<li>${escH(NOMBRE_DATO[x.k.split('--')[0]] || x.k)}: ${escH(x.msg)}</li>`).join('')}</ul>`}
            <div class="row"><a class="btn solid" href="portal.html">Ir al puesto de mando</a></div>
          </div>`;
        } catch (e) { msg.style.color = 'var(--stop)'; msg.textContent = e.message; sb.disabled = false; }
      };
    };
    document.body.appendChild(back); paso1();
  };

  /* ---------- Fin de la prueba: aviso y activación ----------
     Desde el día 10 de la prueba, una banda bajo la cabecera de cada mundo dice cuántos días quedan y deja activar el
     plan o descargar los datos. Hasta los tres últimos días se puede ocultar hasta el día siguiente; en los tres
     últimos vuelve en cada página. */
  P.avisoPrueba = function () {
    const u = P.user, acc = P.accessOf(u), viejo = document.getElementById('atPrueba');
    if (!u || acc.motivo !== 'prueba' || acc.diasPrueba > PRUEBA_DIAS - 9) { if (viejo) viejo.remove(); return; }
    const n = acc.diasPrueba, urge = n <= 3, KO = `atalaya.prueba.oculta.${u.id}`;
    if (!urge && LS.get(KO) === today()) { if (viejo) viejo.remove(); return; }
    if (urge && ssGet(KO)) { if (viejo) viejo.remove(); return; }
    const b = viejo || document.createElement('div'); b.id = 'atPrueba'; b.className = 'at-prueba' + (urge ? ' urge' : ''); b.setAttribute('role', 'status');
    // Con la tarjeta ya en Stripe no hay que activar nada: se recuerda la fecha del primer cobro y se ofrece el portal de pagos
    const ct = acc.conTarjeta && P.mode === 'server' && u.stripeCliente;
    const fCobro = ct && acc.finPrueba ? new Date(acc.finPrueba).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '';
    b.innerHTML = `<span class="at-prueba-t"><b>Su prueba termina en ${n} ${n === 1 ? 'día' : 'días'}</b><span class="at-prueba-p"> · plan ${escH((PLANES[u.plan] || {}).nombre || u.plan)}${fCobro ? ` · primer cobro el ${escH(fCobro)}, salvo que cancele antes` : ''}</span></span>${ct ? '<button type="button" class="btn solid small" data-portal>Gestionar el pago</button>' : '<button type="button" class="btn solid small" data-act>Activar ahora</button>'}<button type="button" class="btn ghost small" data-exp>Descargar mis datos</button><button type="button" class="icon-btn at-prueba-x" aria-label="${urge ? 'Ocultar el aviso en esta página' : 'Ocultar el aviso hasta mañana'}">×</button>`;
    if (ct) b.querySelector('[data-portal]').onclick = async () => { try { location.href = await P.portalPago(); } catch (e) { P.toast(e.message, 6000); } };
    else b.querySelector('[data-act]').onclick = () => P.activarAhora();
    b.querySelector('[data-exp]').onclick = () => P.descargarDatos();
    b.querySelector('.at-prueba-x').onclick = () => { if (urge) ssSet(KO, 1); else LS.set(KO, today()); b.remove(); };
    const colocar = () => { const tb = document.querySelector('.topbar, .pt-top'), r = tb && tb.getBoundingClientRect(); b.style.top = (r && r.bottom > 0 ? Math.round(r.bottom + 8) : 12) + 'px'; };
    if (!viejo) { document.body.appendChild(b); addEventListener('resize', colocar); }
    colocar(); setTimeout(colocar, 400);
  };
  /* Contenido de la activación (pantalla de acceso con la prueba terminada y ventana «Activar ahora») */
  /* Pago en línea: Checkout para pagar el plan y portal del cliente para tarjeta, facturas y cambios. Devuelven la dirección. */
  /* ---------- Verificación en dos pasos de la cuenta (opcional; solo con servidor) ----------
     Alta: el servidor da un secreto, se añade a la aplicación de autenticación y se confirma con el primer código;
     entonces se ven una sola vez los códigos de recuperación. Baja: contraseña y un código. */
  P.dosPasos = function (alCambiar) {
    const u = P.user; if (!u || P.mode !== 'server' || u.demo) return;
    const back = document.createElement('div'); back.className = 'ef-back';
    const cerrar = () => { back.remove(); document.removeEventListener('keydown', esc2); };
    const esc2 = (e) => { if (e.key === 'Escape') cerrar(); };
    const card = (html) => { back.innerHTML = `<div class="ef-card glass df-card" role="dialog" aria-modal="true" aria-labelledby="dfT"><button class="icon-btn" data-x aria-label="Cerrar" style="position:absolute;right:12px;top:12px">×</button>${html}</div>`; back.querySelector('[data-x]').onclick = cerrar; };
    const err = (f, x) => { const m = f.querySelector('[data-msg]'); m.style.color = 'var(--stop)'; m.textContent = x.message; f.querySelector('[type=submit]').disabled = false; };
    if (u.dosPasos) {
      card(`<div class="eyebrow">Verificación en dos pasos</div><h3 id="dfT" class="pa-t">Desactivar</h3>
        <p class="small muted" style="margin:0">Para desactivarla escriba su contraseña y un código de su aplicación (o uno de recuperación).</p>
        <form class="stack" data-f><input class="input" type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required><input class="input" name="codigo" placeholder="Código" inputmode="numeric" autocomplete="one-time-code" required><button class="btn solid" type="submit">Desactivar</button><small data-msg role="status"></small></form>`);
      const f = back.querySelector('[data-f]');
      f.onsubmit = async (e) => { e.preventDefault(); f.querySelector('[type=submit]').disabled = true; try { const r = await api('/me/2fa/desactivar', { method: 'POST', body: JSON.stringify({ password: f.password.value, codigo: f.codigo.value.trim() }) }); P.user = r.user; cerrar(); P.toast('Verificación en dos pasos desactivada.'); if (alCambiar) alCambiar(); } catch (x) { err(f, x); } };
    } else {
      card('<p class="small muted" style="margin:0">Preparando…</p>');
      api('/me/2fa/iniciar', { method: 'POST', body: '{}' }).then((r) => {
        card(`<div class="eyebrow">Verificación en dos pasos</div><h3 id="dfT" class="pa-t">Proteger su cuenta con un código</h3>
          <ol class="small" style="margin:0;padding-left:18px;display:grid;gap:6px"><li>Abra su aplicación de autenticación (por ejemplo, la de su teléfono) y añada una cuenta con esta clave:<br><code class="df-clave">${escH(r.secretoAgrupado)}</code><br><a class="small" href="${escH(r.uri)}">Abrir en la aplicación de este dispositivo</a></li><li>Escriba el código de 6 cifras que le muestra.</li></ol>
          <form class="stack" data-f><input class="input" name="codigo" placeholder="Código de 6 cifras" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required><button class="btn solid" type="submit">Activar</button><small data-msg role="status"></small></form>`);
        const f = back.querySelector('[data-f]');
        f.onsubmit = async (e) => {
          e.preventDefault(); f.querySelector('[type=submit]').disabled = true;
          try {
            const a = await api('/me/2fa/activar', { method: 'POST', body: JSON.stringify({ codigo: f.codigo.value.trim() }) }); P.user = a.user;
            card(`<div class="eyebrow">Verificación en dos pasos</div><h3 id="dfT" class="pa-t">Activada</h3>
              <p class="small" style="margin:0">Desde ahora, al entrar se le pedirá un código. <b>Guarde estos códigos de recuperación</b> en un lugar seguro: cada uno sirve una vez si no tiene el teléfono a mano. No se volverán a mostrar.</p>
              <pre class="df-codigos">${a.codigos.map(escH).join('\n')}</pre>
              <div class="row"><button class="btn" data-copiar>Copiar los códigos</button><button class="btn solid" data-ok>Hecho</button></div>`);
            back.querySelector('[data-copiar]').onclick = (ev) => { try { navigator.clipboard.writeText(a.codigos.join('\n')); ev.target.textContent = 'Copiados'; } catch (x) { /* sin portapapeles */ } };
            back.querySelector('[data-ok]').onclick = () => { cerrar(); if (alCambiar) alCambiar(); };
          } catch (x) { err(f, x); }
        };
      }).catch((x) => card(`<p class="small" style="margin:0;color:var(--stop)">${escH(x.message)}</p>`));
    }
    document.body.appendChild(back); document.addEventListener('keydown', esc2);
  };
  // Clave del precio en línea (Stripe): por plan y periodo; en Consultora, también por tramo («consultora10-anual»)
  P.clavePrecio = (plan, periodo, n) => { const t = PLANES[plan] && PLANES[plan].clientes ? P.tramoDe(plan, n) : null; return `${plan}${t ? t.hasta : ''}-${periodo || 'mensual'}`; };
  P.irAlPago = async (u) => { u = u || P.user; const r = await api('/me/pago/checkout', { method: 'POST', body: JSON.stringify({ plan: u.plan, periodo: u.periodo || 'mensual' }) }); return r.url; };
  P.portalPago = async () => (await api('/me/pago/portal', { method: 'POST', body: '{}' })).url;
  /* Vuelta de Stripe (?pago=ok): el aviso del banco puede tardar unos segundos; se consulta la cuenta hasta verla pagada (máx. ~30 s) */
  P.esperarPago = async function () {
    if (!/[?&]pago=ok\b/.test(location.search) || P.mode !== 'server') return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* sin historial */ }
    if (P.user && P.user.pagado) { P.toast('Pago recibido. Su acceso está activado.', 6000); return; }
    // Prueba con tarjeta: no se ha cobrado nada; se confirma la fecha del primer cobro
    const enPrueba = (u) => u && !u.pagado && u.stripeSuscripcion && u.stripeEstado === 'trialing';
    const msgPrueba = (u) => `Tarjeta guardada. Su prueba sigue${u.stripeFinPrueba ? ' hasta el ' + new Date(u.stripeFinPrueba).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : ''}; no se cobra nada hasta entonces y puede cancelar antes sin coste.`;
    if (enPrueba(P.user)) { P.toast(msgPrueba(P.user), 8000); return; }
    P.toast('Pago recibido, activando su acceso…', 30000);
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const u = await P.me(); if (u && u.pagado) { P.toast('Acceso activado. Gracias.', 5000); location.reload(); return; }
      if (enPrueba(u)) { P.toast(msgPrueba(u), 8000); return; }
    }
    P.toast('El pago se está confirmando. Si en unos minutos no ve el acceso activado, escríbanos.', 10000);
  };
  P.pintarPago = function (host, u, opts) {
    opts = opts || {};
    const pl = PLANES[u.plan] || PLANES.profesional, pr = P.precio(u.plan, u.periodo, P.nPrecio(u, opts.empresas || 1), u.cuotaPactada), c = P.cuota(pr), url = P.pagoUrl(u.plan, u.periodo), C = P.CONTACTO;
    const bloq = opts.motivo === 'bloqueado', acc = P.accessOf(u);
    // Prueba sin tarjeta con Stripe configurado: se pide la tarjeta (el servidor solo lo marca si hay precio en línea)
    const tarjeta = !bloq && acc.motivo === 'tarjeta';
    // Pago en línea (Stripe) si el servidor lo tiene configurado para este plan y periodo; si no, enlace o solicitud manual
    const stripe = tarjeta || (P.mode === 'server' && P.serverInfo && Array.isArray(P.serverInfo.stripe) && P.serverInfo.stripe.includes(P.clavePrecio(u.plan, u.periodo, P.nPrecio(u, opts.empresas || 1))));
    const finTxt = acc.finPrueba ? new Date(acc.finPrueba).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    // Prueba con código terminada: la tarjeta es para pagar desde hoy (no hay otro periodo de prueba)
    const finCodigo = tarjeta && acc.codigo;
    const intro = bloq ? 'Su acceso está suspendido. Póngase en contacto con nosotros para revisarlo.'
      : finCodigo ? `Su prueba terminó el ${escH(finTxt)}. Para seguir, añada una tarjeta en nuestra pasarela de pago segura: el primer cobro se hace al añadirla y después se repite cada ${pr.periodo === 'anual' ? 'año' : 'mes'} hasta que cancele. Sus datos se conservan.`
      : tarjeta ? `Para seguir con su prueba de ${PRUEBA_DIAS} días, añada una tarjeta en nuestra pasarela de pago segura. No se cobra nada hasta el ${escH(finTxt)}${acc.diasPrueba ? ` (le ${acc.diasPrueba === 1 ? 'queda 1 día' : `quedan ${acc.diasPrueba} días`} de prueba)` : ''} y puede cancelar antes sin coste desde «Gestionar el pago». Sus datos se conservan.`
      : acc.motivo === 'prueba' ? `Su prueba termina en ${acc.diasPrueba} ${acc.diasPrueba === 1 ? 'día' : 'días'}. Si activa ahora el plan, sigue trabajando sin interrupción y con todos sus datos.`
      : 'Su periodo de prueba ha terminado. Sus datos se conservan: en cuanto se confirme el pago, su acceso se reactiva con todos ellos.';
    host.innerHTML = `<div class="pg">
      <div class="eyebrow">${bloq ? 'Acceso suspendido' : finCodigo ? 'Fin de la prueba' : tarjeta ? `Prueba de ${PRUEBA_DIAS} días con tarjeta` : 'Activar el acceso'}</div>
      ${opts.titulo === false ? '' : `<h1 class="pg-h">Plan <em>${escH(pl.nombre)}</em></h1>`}
      <p class="pg-intro">${intro}</p>${pr.tramo && !pr.pactada ? `<p class="small muted" style="margin:0">Tramo ${escH(pr.tramo.n.toLowerCase())}${PLANES[u.plan] && PLANES[u.plan].clientes ? ' (su propia empresa no cuenta)' : ''}.</p>` : ''}
      ${bloq ? '' : c.consultar ? `<div class="pg-precio"><b style="font-size:1.6rem">Precio a consultar</b><small>${stripe ? 'El importe se muestra en la página segura de pago antes de confirmar.' : 'La cuota del plan Mapa societario se acuerda con nuestro equipo: le enviamos la propuesta y, al aceptarla, activamos su acceso con todos sus datos.'}</small></div>
      ${stripe ? `<a class="btn solid" href="#" data-pagar>${tarjeta ? 'Añadir la tarjeta y seguir' : 'Pagar ahora'}</a>` : `<form class="pg-form stack" data-pgform novalidate>
          <p class="small" style="margin:0"><b>Solicite la activación</b> y le escribiremos a ${escH(u.email || 'su correo')} con la propuesta. Si lo desea, indíquenos un teléfono y los datos de facturación.</p>
          <label class="small">Teléfono de contacto (opcional)<input class="input" name="telefono" type="tel" autocomplete="tel" value="${escH(u.telefono || '')}"></label>
          <label class="small">Datos de facturación (opcional)<textarea class="input" name="factura" rows="2" placeholder="Razón social, CIF y dirección"></textarea></label>
          <button class="btn solid" type="submit">Solicitar la activación</button>
        </form>`}` : `<div class="pg-precio">${tarjeta && !finCodigo ? '<small style="margin:0 0 2px">Desde el final de la prueba</small>' : ''}<b>${P.eur(c.importe)}</b><span>${c.unidad} + IVA (21 %)</span>${pr.periodo === 'anual' ? `<small>${escH(c.detalle)}</small>` : '<small>Pago mensual. Con el pago anual, un 30 % de descuento.</small>'}</div>
      ${stripe || url ? `<a class="btn solid" href="${stripe ? '#' : escH(url)}"${stripe ? '' : ' target="_blank" rel="noopener"'} data-pagar>${tarjeta ? 'Añadir la tarjeta y seguir' : 'Pagar ahora'}</a><p class="small muted" style="margin:0">${finCodigo ? 'La tarjeta se guarda en la página segura de nuestra pasarela de pago. En cuanto se confirme el pago, su acceso sigue con todos sus datos.' : tarjeta ? 'La tarjeta se guarda en la página segura de nuestra pasarela de pago. Le avisaremos por correo tres días antes del primer cobro.' : 'El pago se hace en una página segura de nuestra pasarela. En cuanto se confirme, su acceso se activa.'}</p>`
        : `<form class="pg-form stack" data-pgform novalidate>
          <p class="small" style="margin:0"><b>Le enviaremos el enlace de pago</b> a ${escH(u.email || 'su correo')}. Si lo desea, indíquenos los datos de facturación.</p>
          <label class="small">Teléfono de contacto (opcional)<input class="input" name="telefono" type="tel" autocomplete="tel" value="${escH(u.telefono || '')}"></label>
          <label class="small">Datos de facturación (opcional)<textarea class="input" name="factura" rows="2" placeholder="Razón social, CIF y dirección"></textarea></label>
          <button class="btn solid" type="submit">Solicitar el enlace de pago</button>
        </form>`}`}
      <p class="small" data-pgmsg role="status" style="margin:0"></p>
      <div class="pg-contacto small"><b>Contacto directo</b><a href="tel:${C.telefono.replace(/\s+/g, '')}">${escH(C.telefono)}</a>${C.email ? `<a href="mailto:${escH(C.email)}">${escH(C.email)}</a>` : ''}${C.web ? `<a href="${escH(C.web)}" target="_blank" rel="noopener">${escH(C.web.replace(/^https?:\/\//, ''))}</a>` : ''}<span class="muted">Le respondemos ${escH(C.respuesta)}.</span></div>
      <div class="row pg-acc">${bloq ? '' : `<button type="button" class="btn ghost small" data-pgplan>${tarjeta ? 'Cambiar de plan' : 'Cambiar de plan antes de activar'}</button>`}<button type="button" class="btn ghost small" data-pgexp>Descargar mis datos</button></div>
      <p class="small" data-pgexpmsg role="status" style="margin:0"></p>
    </div>`;
    const msg = host.querySelector('[data-pgmsg]');
    const f = host.querySelector('[data-pgform]');
    if (f) f.onsubmit = async (ev) => {
      ev.preventDefault(); const bt = f.querySelector('[type=submit]'); bt.disabled = true; msg.style.color = ''; msg.textContent = 'Enviando…';
      try { await P.solicitarPago({ telefono: f.telefono.value.trim(), factura: f.factura.value.trim() }); msg.style.color = 'var(--go)'; msg.textContent = c.consultar ? `Solicitud recibida. Le enviaremos la propuesta a ${u.email || 'su correo'} ${C.respuesta}.` : `Solicitud recibida. Le enviaremos el enlace de pago a ${u.email || 'su correo'} ${C.respuesta}.`; }
      catch (e) { msg.style.color = 'var(--stop)'; msg.textContent = e.message; bt.disabled = false; }
    };
    const pg = host.querySelector('[data-pagar]');
    if (pg && stripe) pg.onclick = async (ev) => {
      ev.preventDefault(); if (pg.dataset.ocupado) return; pg.dataset.ocupado = '1'; msg.style.color = ''; msg.textContent = tarjeta ? 'Abriendo la página segura para añadir la tarjeta…' : 'Abriendo la página de pago…';
      try { location.href = await P.irAlPago(u); }
      catch (e) {
        // Ya hay una suscripción: el cambio de tarjeta o de plan se hace en el portal de pagos
        if (e.body && e.body.portal) { try { location.href = await P.portalPago(); return; } catch (x) { e = x; } }
        msg.style.color = 'var(--stop)'; msg.textContent = e.message; delete pg.dataset.ocupado;
      }
    };
    else if (pg) pg.onclick = () => { P.solicitarPago({ enlace: true }).catch(() => {}); };
    host.querySelector('[data-pgexp]').onclick = () => P.descargarDatos(host.querySelector('[data-pgexpmsg]'));
    const pp = host.querySelector('[data-pgplan]'); if (pp) pp.onclick = () => P.panelPlanes({ onCambio: opts.onCambio });
  };
  /* Solicitud de activación: marca la cuenta y, si hay datos de facturación, los manda al equipo */
  P.solicitarPago = async function (d) {
    await P.ready; d = d || {}; const u = P.user || {};
    if (P.mode === 'server') await api('/me/solicitar-pago', { method: 'POST', body: '{}' });
    else { const users = L.users(), x = users.find((y) => y.id === u.id); if (x) { x.solicitudPago = new Date().toISOString(); L.save(users); } }
    if (d.factura || (d.telefono && d.telefono !== (u.telefono || ''))) await P.contactar({ plan: u.plan, origen: 'activacion', cuenta: u.id || null, nombre: u.nombre || '', email: u.email || '', telefono: d.telefono || u.telefono || '', empresa: u.empresa || '', mensaje: `Solicitud de enlace de pago del plan ${(PLANES[u.plan] || {}).nombre || u.plan} (pago ${u.periodo || 'mensual'}).${d.factura ? ' Datos de facturación: ' + d.factura : ''}` });
    return { ok: true };
  };
  P.activarAhora = function () {
    if (P.user && P.user.demo) { P.toast('La cuenta de demostración no tiene pagos.', 5000); return; }
    const u = P.user; if (!u) return;
    const back = document.createElement('div'); back.className = 'ef-back';
    back.innerHTML = '<div class="ef-card glass pg-card" role="dialog" aria-modal="true" aria-label="Activar el acceso"><button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button><div data-host></div></div>';
    const close = () => { back.remove(); removeEventListener('keydown', onKey); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    back.addEventListener('click', (ev) => { if (ev.target === back) close(); });
    back.querySelector('.ef-x').onclick = close;
    document.body.appendChild(back);
    P.pintarPago(back.querySelector('[data-host]'), u, { empresas: P.sueltas(P.empresas.reales()).length || 1, onCambio: () => location.reload() });
  };

  /* ---------- Primer acceso de una cuenta nueva ----------
     Se pregunta una sola vez cómo quiere empezar: con sus datos (la empresa principal pasa a datos reales y se abre la
     carga de datos), viendo antes la empresa modelo, o más tarde. La respuesta se guarda en el registro de empresas
     («inicio»), así que vale para cualquier navegador. Las cuentas que ya tienen datos no lo ven. */
  P.primerAcceso = {
    async pendiente() {
      await P.empresas.cargar(); if (!P.user || REG.inicio) return false;
      const pr = REG.lista.find((e) => e.id === 'principal'); if (!pr || pr.datosReales || P.empresas.reales().length > 1) return false;
      try { for (const k of ['simulador', 'estrategia', 'intervencion']) if ((await leerCrudo(k)) != null) return false; } catch (e) { return false; }
      return true;
    },
    async elegir(eleccion) {
      await P.empresas.cargar(); REG.inicio = { eleccion, fecha: new Date().toISOString() };
      const real = eleccion === 'datos' || eleccion === 'preguntas' || eleccion === 'carpeta';
      if (real) { ponerAct('principal'); try { await P.activarModoReal('inicio'); } catch (e) { /* se guarda abajo */ } }
      // Consultora o Grupos con clientes o sociedades reales: la principal tampoco muestra datos de ejemplo
      if (eleccion === 'cliente') { const pr = REG.lista.find((e) => e.id === 'principal'); if (pr && !pr.datosReales) Object.assign(pr, { datosReales: true, datosRealesDesde: new Date().toISOString().slice(0, 10), datosRealesTs: new Date().toISOString(), datosRealesOrigen: 'inicio' }); }
      try { await P.empresas.guardar(); } catch (e) { /* se volverá a preguntar */ }
      P.primerAcceso.recordar();
      if (eleccion === 'datos') location.href = 'app.html#empresa';
      else if (eleccion === 'preguntas') location.href = 'app.html#preguntas';
      else if (eleccion === 'modelo') P.empresas.cambiar(MID);
      else if (eleccion === 'cliente') {
        // Consultora: la ficha del primer cliente y, al guardarla, se trabaja con él
        const e = await P.fichaEmpresa(null, { nuevo: true });
        if (e && e.id) {
          P.primerAcceso.recordar(e.id);
          // Con la ficha guardada se ofrece conectar la carpeta del cliente (js/carpeta-empresa.js): sus documentos van solos a cada mundo
          const CE = A.carpetaEmpresa;
          if (CE && !CE.bloqueo(e.id)) { ponerAct(e.id); await CE.ofrecer(e); location.reload(); return true; }
          P.empresas.cambiar(e.id);
        }
        return !!e;
      }
      return true;
    },
    /* La empresa elegida en el puesto de mando se recuerda en este navegador para la cuenta: el paso 1 (mapa de empresas)
       no vuelve a salir en cada sesión */
    clave: () => 'atalaya.emp.elegida.' + ((P.user && (P.user.id || P.user.email)) || ''),
    elegida() { try { return localStorage.getItem(P.primerAcceso.clave()); } catch (e) { return null; } },
    recordar(id) { try { localStorage.setItem(P.primerAcceso.clave(), id || P.empresaId()); } catch (e) { /* sin almacenamiento */ } },
    /* La tarjeta de primera visita: una sola, con la acción clave delante (no un recorrido largo). También se abre
       desde «Cómo empezar», en el menú de la cuenta. En los planes con varias empresas, la acción clave es el primer cliente */
    tarjeta() {
      if (document.querySelector('.pa-back')) return;
      // La carpeta de la empresa, la acción clave: todo lo de la empresa desde una carpeta (en la demostración y en la empresa
      // modelo se ve, pero no se conecta)
      const CE = A.carpetaEmpresa, blqC = CE ? CE.bloqueo('principal') : 'No disponible en esta página.';
      const opCarpeta = () => (CE ? `<button type="button" class="pa-op pa-clave" data-ini="carpeta"${blqC ? ' disabled aria-disabled="true"' : ''}><b>Conectar la carpeta de la empresa</b><small>${blqC ? escH(blqC) : 'Elija la carpeta donde guarda sus documentos (cuentas, listados, escrituras, plantilla…). Atalaya los lee y lleva cada uno a su sitio; antes de cargar nada verá qué ha encontrado y adónde va.'}</small></button>` : '');
      const lim = P.limiteEmpresas(), grupo = !!(PLANES[(P.user && P.user.plan) || ''] || {}).grupo;
      const ops = lim > 1
        ? `<button type="button" class="pa-op pa-clave" data-ini="cliente"><b>${grupo ? 'Dar de alta su primera sociedad' : 'Dar de alta su primer cliente'}</b><small>${grupo ? 'Su ficha (holding o filial y participación) y, después, su carpeta de documentos o sus cuentas: cada sociedad con sus datos por separado.' : 'Su ficha y, después, su carpeta de documentos, sus cuentas o la transcripción de la primera sesión. Cada cliente con sus datos por separado y sin datos de ejemplo.'}</small></button>
          <button type="button" class="pa-op" data-ini="modelo"><b>Ver el ejemplo</b><small>Una empresa ficticia completa para ver qué hace cada mundo antes de dar de alta ${grupo ? 'las suyas' : 'a sus clientes'}.</small></button>`
        : `${opCarpeta()}<button type="button" class="pa-op" data-ini="datos"><b>Cargar mis cuentas</b><small>Suba el balance y la cuenta de resultados y el simulador toma sus cifras. Su empresa empieza sin datos de ejemplo.</small></button>
          <button type="button" class="pa-op" data-ini="preguntas"><b>Responder unas preguntas</b><small>Ventas, gastos, caja y deuda en lenguaje llano. Lo que no sepa se estima con los valores de su sector y queda marcado como estimado.</small></button>
          <button type="button" class="pa-op" data-ini="modelo"><b>Ver el ejemplo</b><small>Una empresa ficticia completa para ver qué hace cada mundo antes de cargar la suya.</small></button>`;
      const back = document.createElement('div'); back.className = 'ef-back pa-back';
      back.innerHTML = `<div class="ef-card glass pa-card" role="dialog" aria-modal="true" aria-labelledby="paT" aria-describedby="paD">
        <div class="eyebrow">Cómo empezar</div>
        <h3 id="paT" class="pa-t">¿Cómo quiere empezar?</h3>
        <p id="paD" class="small muted" style="margin:0">${P.verbo(true)} una opción. Podrá volver a esta tarjeta cuando quiera desde «Cómo empezar», en el menú de su cuenta.</p>
        <div class="pa-ops">${ops}</div>
        <button type="button" class="btn ghost small pa-luego" data-ini="luego">Decidir más tarde</button>
      </div>`;
      document.body.appendChild(back);
      const bs = Array.from(back.querySelectorAll('[data-ini]'));
      bs.forEach((b) => b.onclick = async () => {
        if (b.dataset.ini === 'carpeta') {
          // El selector de carpetas necesita el gesto del usuario: se abre antes de guardar nada
          if (blqC) return;
          ponerAct('principal');
          let r = null; try { r = await CE.conectar('principal', 'local'); } catch (e) { P.toast(e.message || String(e), 6000); }
          if (!r) return;
          bs.forEach((x) => { x.disabled = true; });
          await P.primerAcceso.elegir('carpeta');
          back.remove();
          CE.panel('principal', { lista: r.lista, alCerrar: () => location.reload() });
          return;
        }
        bs.forEach((x) => { x.disabled = true; });
        if (b.dataset.ini === 'cliente') back.hidden = true;
        const r = await P.primerAcceso.elegir(b.dataset.ini);
        if (b.dataset.ini === 'luego' || (b.dataset.ini === 'cliente' && !r)) { back.remove(); try { window.dispatchEvent(new CustomEvent('atalaya:inicio', { detail: b.dataset.ini })); } catch (e) { /* sin eventos */ } }
      });
      // El foco queda dentro de la tarjeta; Esc equivale a «Decidir más tarde»
      back.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); back.querySelector('[data-ini="luego"]').click(); return; }
        if (e.key !== 'Tab') return;
        const i = bs.indexOf(document.activeElement), n = bs.length;
        if (e.shiftKey && i <= 0) { e.preventDefault(); bs[n - 1].focus(); } else if (!e.shiftKey && i === n - 1) { e.preventDefault(); bs[0].focus(); }
      });
      setTimeout(() => bs[0].focus(), 30);
    }
  };
  /* ---------- Mapa de cada mundo visto ----------
     El mapa de capas de un mundo se abre solo la primera vez por empresa y mundo; después, con su botón o con #mapa.
     Se recuerda en la ficha de la empresa (registro «empresas», campo mapas), así vale en cualquier navegador. */
  const MAPA_SS = { sim: 'atalaya.ruta.intro', est: 'atalaya.rutaest.intro', per: 'atalaya.rutaper.intro' };
  P.mapa = {
    visto(pl) { const e = P.empresas.activa(); return !!(e && e.mapas && e.mapas[pl]); },
    marcar(pl) { const e = P.empresas.activa(); if (!e || (e.mapas && e.mapas[pl])) return; const m = Object.assign({}, e.mapas, { [pl]: today() }); P.empresas.editar(e.id, { mapas: m }).catch(() => {}); },
    // ¿Se abre al entrar? Con #mapa siempre; si no, solo si no se ha visto (y queda visto)
    alEntrar(pl) { if (location.hash === '#mapa') return true; if (!REG || P.mapa.visto(pl)) return false; P.mapa.marcar(pl); return true; }
  };
  /* Los mapas del sistema estratégico y de personas deciden con una marca de la sesión de la pestaña: se ajusta aquí,
     antes de que arranquen, según lo que recuerda la empresa */
  function prepararMapa() {
    const pl = { 'estrategia.html': 'est', 'personas.html': 'per' }[(location.pathname.split('/').pop() || '').toLowerCase()]; if (!pl) return;
    try { if (P.mapa.alEntrar(pl)) sessionStorage.removeItem(MAPA_SS[pl]); else sessionStorage.setItem(MAPA_SS[pl], '1'); } catch (e) { /* sin almacenamiento */ }
  }
  /* Alta: el nombre y el sector de la empresa van a la ficha de la empresa principal */
  P.fichaInicial = async function (d) {
    ponerAct('principal'); REG = null;
    await P.empresas.cargar();
    const c = {}; if (d.nombre) c.nombre = String(d.nombre).trim().slice(0, 160); if (d.sector) c.sector = d.sector;
    if (Object.keys(c).length) await P.empresas.editar('principal', c);
  };

  /* ---------- Administración ----------
     El gestor de usuarios tiene su propia contraseña: no pertenece a ninguna cuenta de usuario. */
  const SS = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } }, del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } } };
  const localAdminOk = () => { const s = SS.get('atalaya.adminSession'); return !!(LS.get('atalaya.admin') && s && s.exp > Date.now()); };
  P.adminAuth = {
    async status() {
      await P.ready;
      if (P.mode === 'server') return api('/admin/estado');
      return { configurado: !!LS.get('atalaya.admin'), sesion: localAdminOk(), correo: false, local: true };
    },
    async setup(codigo, password) {
      await P.ready;
      if (String(password || '').length < 10) throw new Error('La contraseña de administración debe tener al menos 10 caracteres.');
      if (P.mode === 'server') return api('/admin/configurar', { method: 'POST', body: JSON.stringify({ codigo, password }) });
      if (LS.get('atalaya.admin')) throw new Error('La administración ya está configurada.');
      const salt = uid(); LS.set('atalaya.admin', { salt, hash: await hash(salt + password) });
      SS.set('atalaya.adminSession', { exp: Date.now() + 12 * 3600e3 }); return { ok: true };
    },
    async login(password) {
      await P.ready;
      if (P.mode === 'server') return api('/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      const a = LS.get('atalaya.admin');
      if (!a || a.hash !== await hash(a.salt + password)) throw new Error('Contraseña de administración incorrecta.');
      SS.set('atalaya.adminSession', { exp: Date.now() + 12 * 3600e3 }); return { ok: true };
    },
    async logout() {
      await P.ready;
      if (P.mode === 'server') { try { await api('/admin/logout', { method: 'POST' }); } catch (e) { /* ya cerrada */ } }
      SS.del('atalaya.adminSession');
    },
    async change(actual, nueva) {
      await P.ready;
      if (String(nueva || '').length < 10) throw new Error('La nueva contraseña debe tener al menos 10 caracteres.');
      if (P.mode === 'server') return api('/admin/password', { method: 'POST', body: JSON.stringify({ actual, nueva }) });
      const a = LS.get('atalaya.admin');
      if (!a || a.hash !== await hash(a.salt + actual)) throw new Error('La contraseña actual no es correcta.');
      const salt = uid(); LS.set('atalaya.admin', { salt, hash: await hash(salt + nueva) }); return { ok: true };
    }
  };
  const needAdmin = () => { if (P.mode !== 'server' && !localAdminOk()) throw new Error('Entre con la contraseña de administración.'); };
  P.admin = {
    /* Solicitudes de contacto (plan Grupos a medida) */
    async contactos() { await P.ready; if (P.mode === 'server') return (await api('/admin/contactos')).contactos || []; needAdmin(); return LS.get('atalaya.contactos') || []; },
    /* La administración pone una contraseña nueva a un usuario */
    async setPassword(id, password) {
      await P.ready;
      if (String(password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      if (P.mode === 'server') return api('/admin/users/' + id + '/password', { method: 'POST', body: JSON.stringify({ password }) });
      needAdmin();
      const users = L.users(); const u = users.find((x) => x.id === id); if (!u) throw new Error('Usuario no encontrado');
      u.salt = uid(); u.hash = await hash(u.salt + password); delete u.reset; delete u.solicitudReset; u.passwordCambiada = new Date().toISOString(); L.save(users);
      return { ok: true };
    },
    /* Genera un enlace de recuperación de contraseña para un usuario (caduca en 60 minutos) */
    async resetLink(id, enviar) {
      await P.ready;
      const base = location.href.replace(/[^/]*([?#].*)?$/, '') + 'acceso.html#reset=';
      if (P.mode === 'server') { const r = await api('/admin/users/' + id + '/reset', { method: 'POST', body: JSON.stringify({ enviar: !!enviar }) }); return { link: base + r.token, minutos: r.minutos, enviado: r.enviado }; }
      needAdmin();
      const token = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, '0')).join('');
      const users = L.users(); const u = users.find((x) => x.id === id); if (!u) throw new Error('Usuario no encontrado');
      u.reset = { hash: await hash(token), exp: new Date(Date.now() + 60 * 60e3).toISOString() }; delete u.solicitudReset; L.save(users);
      return { link: base + token, minutos: 60, enviado: false };
    },
    /* Concede un plan a medida (Grupos) a quien lo pidió: crea la cuenta si no existe y devuelve la invitación */
    async conceder(d) {
      await P.ready;
      const base = location.href.replace(/[^/]*([?#].*)?$/, '') + 'acceso.html#reset=';
      if (P.mode === 'server') { const r = await api('/admin/conceder', { method: 'POST', body: JSON.stringify(d) }); return Object.assign(r, { link: r.token ? base + r.token : null }); }
      needAdmin();
      const email = String(d.email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Correo no válido');
      const users = L.users(); let u = users.find((x) => x.email === email), creado = false;
      if (!u) { const salt = uid(); u = { id: uid(), nombre: (d.nombre || '').trim(), email, empresa: (d.empresa || '').trim(), telefono: (d.telefono || '').trim(), rol: 'cliente', alta: new Date().toISOString(), ultimoAcceso: null, sesiones: 0, uso: {}, salt, hash: await hash(salt + uid() + uid()) }; users.push(u); creado = true; }
      const meses = Math.max(1, Math.min(36, +d.meses || (d.periodo === 'anual' ? 12 : 1))), venc = new Date(); venc.setMonth(venc.getMonth() + meses);
      Object.assign(u, { plan: PLANES[d.plan] ? d.plan : 'grupos', periodo: d.periodo === 'anual' ? 'anual' : 'mensual', estado: 'activo', pagado: true, venceAcceso: venc.toISOString(), cuotaPactada: +d.cuota || null, concedido: new Date().toISOString() });
      let link = null;
      if (creado) { const token = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, '0')).join(''); u.reset = { hash: await hash(token), exp: new Date(Date.now() + 7 * 864e5).toISOString() }; link = base + token; }
      L.save(users);
      const cs = LS.get('atalaya.contactos') || []; cs.forEach((c) => { if (String(c.email).toLowerCase() === email) c.atendido = new Date().toISOString(); }); LS.set('atalaya.contactos', cs);
      return { user: publicUser(u), creado, link, minutos: creado ? 7 * 24 * 60 : 0, enviado: false };
    },
    async list() {
      await P.ready;
      if (P.mode === 'server') return (await api('/admin/users')).users;
      needAdmin(); return L.users().map((u) => { const r = LS.get(`atalaya.data.${u.id}.empresas`); return Object.assign(publicUser(u), { empresas: r && Array.isArray(r.lista) ? r.lista.length : 1 }); });
    },
    async update(id, patch) {
      await P.ready;
      if (P.mode === 'server') return (await api('/admin/users/' + id, { method: 'PATCH', body: JSON.stringify(patch) })).user;
      needAdmin();
      const users = L.users(); const u = users.find((x) => x.id === id); if (!u) throw new Error('Usuario no encontrado');
      ['estado', 'pagado', 'plan', 'periodo', 'venceAcceso', 'nota'].forEach((k) => { if (patch[k] !== undefined) u[k] = patch[k]; });
      if (patch.pagado === true && u.estado === 'prueba') u.estado = 'activo';
      if (patch.registrarPago) { u.pagos = u.pagos || []; u.pagos.push(Object.assign({ fecha: new Date().toISOString() }, patch.registrarPago)); }
      L.save(users); return publicUser(u);
    },
    async remove(id) {
      await P.ready;
      if (P.mode === 'server') return api('/admin/users/' + id, { method: 'DELETE' });
      needAdmin(); L.save(L.users().filter((u) => u.id !== id));
    }
  };
  P.usageMinutes = (u, days) => {
    const uso = u.uso || {}; let total = 0;
    const lim = days ? Date.now() - days * 864e5 : 0;
    Object.keys(uso).forEach((d) => { if (!days || new Date(d).getTime() >= lim) total += uso[d]; });
    return total;
  };

  /* ---------- Cabecera de cuenta ---------- */
  /* ---------- Qué incluye cada plan y cambio de plan ----------
     Una sola fuente para toda la aplicación: qué mundos abre cada plan, cuántas empresas admite y qué vista
     de conjunto tiene. El cambio de plan se hace dentro de la aplicación (no desde la página comercial):
     en la prueba es libre y al momento; con el acceso activado también es inmediato y la diferencia de cuota
     se ajusta en el siguiente cobro. Para bajar a un plan con menos empresas, antes hay que borrar las que sobran. */
  // ¿Todo lo que abre el plan «pv» lo incluye también el plan «real»? (para enseñar la empresa modelo como un plan igual o menor)
  const FUNCIONES = ['mundos', 'estrategia', 'varias', 'grupo', 'cartera', 'personas', 'consultor', 'intervencion'];
  /* Plan Mapa societario: la cuenta solo abre el mundo del mapa (más la cuenta, el acceso y sus empresas) */
  P.soloMapa = (u) => { u = u || P.user; return !!(u && PLANES[u.plan] && PLANES[u.plan].soloMapa); };
  /* Mapa societario: en el plan Mapa societario, en Consultora (todos los tramos) y en Grupos, y en la demostración. Profesional
     (y el antiguo Esencial) no lo incluyen, salvo las cuentas que ya tenían un mapa el día del cambio (u.mapaHeredado, lo marca
     el servidor). La empresa modelo enseña su mapa ficticio en cualquier plan. Como mapaIncluido en server/server.mjs. */
  P.PLANES_MAPA = ['mapa', 'consultora', 'grupos'];
  P.mapaIncluido = (u) => { u = u || P.user; return !u || !!u.demo || P.PLANES_MAPA.includes(u.plan) || !!u.mapaHeredado; };
  // Planes que se ofrecen (páginas de planes, alta y «Mi plan»): sin Esencial (retirado) ni, salvo que se pida, el plan Mapa societario
  P.planesOfrecidos = (conMapa) => Object.keys(PLANES).filter((k) => !PLANES[k].retirado && (conMapa || !PLANES[k].soloMapa));
  // Páginas que puede abrir una cuenta del plan Mapa societario; el resto la lleva al mapa (P.guard)
  const PAGINAS_MAPA = ['mapa.html', 'manual.html'];
  // Vistas de la cuenta de demostración (como VISTAS_DEMO en server/server.mjs)
  const DEMO_VISTAS = ['consultora', 'grupos', 'mapa'];
  P.cabePlan = (pv, real) => FUNCIONES.every((f) => !P.puede(f, { plan: pv }, true) || P.puede(f, { plan: real || 'profesional' }, true));
  P.puede = (f, u, exacto) => {
    // La empresa modelo enseña su mapa societario ficticio en cualquier plan (vive solo en el navegador: no toca el servidor)
    if (f === 'mapa' && !exacto && (!u || u === P.user) && P.user && P.empresaId() === MID) return true;
    // La empresa modelo puede enseñarse «como» otro plan, pero nunca abre más de lo que incluye el plan de la cuenta
    if (!exacto && (!u || u === P.user) && P.empresaId() === MID && P.user) { const pv = P.modelo.cfg().plan; if (pv && PLANES[pv] && P.cabePlan(pv, P.user.plan)) u = Object.assign({}, P.user, { plan: pv }); }
    u = u || P.user; const k = (u && u.plan) || 'profesional', pl = PLANES[k] || PLANES.profesional;
    // El mapa societario: ver P.mapaIncluido (la empresa modelo lo enseña siempre); el plan Mapa societario no abre nada más
    if (f === 'mapa') return P.mapaIncluido(u);
    if (pl.soloMapa) return false;
    if (f === 'mundos') return true;
    if (f === 'estrategia') return k !== 'esencial';
    if (f === 'varias') return pl.empresas > 1;
    if (f === 'grupo') return !!pl.grupo;
    // Cartera de clientes, personas y equipos, cuaderno del consultor y auditoría integral: Consultora y Grupos (que lo incluye todo)
    const consultor = k === 'consultora' || k === 'grupos';
    if (f === 'cartera') return consultor;
    if (f === 'personas') return consultor;
    if (f === 'consultor') return consultor;
    if (f === 'intervencion') return consultor;
    return true;
  };
  P.PLAN_RESUMEN = {
    mapa: { mundos: 'Solo el Mapa societario', empresas: '1 grupo familiar, con todas sus sociedades', vista: '—' },
    esencial: { mundos: 'Simulador de inversión', empresas: '1 empresa', vista: '—' },
    profesional: { mundos: 'Simulador y sistema estratégico (sin el Mapa societario)', empresas: '1 empresa', vista: '—' },
    consultora: { mundos: 'Simulador, sistema estratégico, mapa societario, personas y equipos y auditoría integral', empresas: 'Hasta 15 empresas cliente, por tramos: hasta 5, de 6 a 10 y de 11 a 15 (su propia empresa no cuenta)', vista: 'Cartera de clientes' },
    grupos: { mundos: 'Todos: simulador, sistema estratégico, personas y equipos, auditoría integral y mapa societario', empresas: 'Sociedades y empresas cliente sin límite', vista: 'Grupo empresarial con consolidado y cartera de clientes' }
  };
  P.cambiarPlan = async function (plan, periodo) {
    if (!PLANES[plan]) throw new Error('Plan no válido');
    await P.empresas.cargar();
    // Cuentan solo las empresas reales (la principal incluida); la empresa modelo no ocupa plaza del plan
    const n = P.nCuenta(plan, P.sueltas(P.empresas.reales()).length), lim = PLANES[plan].empresas;
    if (n > lim) throw new Error(`Tiene ${n} ${PLANES[plan].clientes ? 'empresas cliente' : 'empresas'} dadas de alta y ${PLANES[plan].nombre} admite ${lim}. Borre antes las que no necesite (desde el mapa de empresas) y vuelva a intentarlo.`);
    const antes = P.user && P.user.plan;
    let u;
    // Con el acceso pagado, subir de plan queda pendiente hasta que la administración lo confirme (el servidor responde 409)
    try { u = await P.updateMe({ plan, periodo: periodo || (P.user && P.user.periodo) || 'mensual' }); }
    catch (e) { if (e.status === 409 && e.body && e.body.pendiente) return { pendiente: true, mensaje: e.message }; throw e; }
    // La principal pasa a holding o a cliente según el nuevo plan, para que el mapa tenga sentido
    if (PLANES[plan].grupo !== (PLANES[antes] || {}).grupo) { const pr = P.empresas.lista().find((e) => e.id === 'principal'); if (pr && !pr.rolFijado) { pr.rol = PLANES[plan].grupo ? 'holding' : (plan === 'consultora' ? 'cliente' : 'holding'); try { await P.empresas.guardar(); } catch (x) { /* se corrige en el mapa */ } } }
    return u;
  };
  /* ---------- Contactar con el equipo (planes a medida) ---------- */
  P.contactar = async function (d) {
    await P.ready;
    const c = Object.assign({ fecha: new Date().toISOString() }, d);
    if (P.mode === 'server') return api('/contacto', { method: 'POST', body: JSON.stringify(c) });
    const l = LS.get('atalaya.contactos') || []; l.unshift(c); LS.set('atalaya.contactos', l.slice(0, 300)); return { ok: true };
  };
  P.formContacto = function (opts) {
    opts = opts || {};
    const u = P.user || {}, ses = opts.tipo === 'sesion';
    const back = document.createElement('div'); back.className = 'ef-back';
    back.innerHTML = `<form class="ef-card glass" role="dialog" aria-modal="true" aria-label="${ses ? 'Solicitar la sesión estratégica' : 'Contactar con nuestro equipo'}" style="width:min(600px,100%)">
      <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
      ${ses ? `<div class="eyebrow">Business Avance · sesión estratégica de 60 minutos</div>
      <h3 style="margin:0;font-family:var(--font-display);font-weight:700;font-size:1.5rem">Traiga sus objetivos</h3>
      <p class="small muted" style="margin:0">Una sesión estratégica de 60 minutos con Valerio García, de Business Avance: si sus objetivos son alcanzables con la estructura que tiene hoy, cuánto le cuestan hoy los problemas que ve y qué retorno puede esperar. Sin coste y sin compromiso.</p>` : `<div class="eyebrow">Plan Grupos · a medida</div>
      <h3 style="margin:0;font-family:var(--font-display);font-weight:500;font-size:1.5rem">Hablemos de su grupo</h3>
      <p class="small muted" style="margin:0">El plan Grupos se ajusta a cada holding o grupo familiar: número de sociedades, estructura y acompañamiento. Déjenos sus datos y nuestro equipo le llamará para preparar la propuesta.</p>`}
      <div class="ef-grid">
        <label><span>Nombre</span><input class="input" name="nombre" required value="${escH(u.nombre || '')}"></label>
        <label><span>Correo</span><input class="input" name="email" type="email" required value="${escH(u.email || '')}"></label>
        <label><span>Teléfono</span><input class="input" name="telefono" value="${escH(u.telefono || '')}"></label>
        <label><span>${ses ? 'Empresa' : 'Grupo o sociedad dominante'}</span><input class="input" name="empresa" value="${escH(u.empresa || '')}"></label>
        <label><span>${ses ? 'Personas en plantilla' : 'Número de sociedades'}</span><input class="input" name="sociedades" type="number" min="1" placeholder="${ses ? 'Por ejemplo, 60' : 'Por ejemplo, 4'}"></label>
        <label class="ef-wide"><span>${ses ? 'Sus objetivos' : 'Qué necesita'}</span><textarea class="input" name="mensaje" rows="3" placeholder="${ses ? 'Qué quiere conseguir este año: margen, crecimiento, inversión, equipo…' : 'Estructura del grupo, qué quiere consolidar, plazos…'}"></textarea></label>
      </div>
      <p class="small" data-msg style="margin:0"></p>
      <div class="row"><button class="btn solid" type="submit">${ses ? 'Solicitar la sesión estratégica' : 'Enviar a nuestro equipo'}</button><button type="button" class="btn ghost" data-cancel>Cancelar</button></div>
    </form>`;
    document.body.appendChild(back);
    const f = back.querySelector('form'), close = () => back.remove();
    back.querySelector('.ef-x').onclick = close; f.querySelector('[data-cancel]').onclick = close;
    back.addEventListener('click', (ev) => { if (ev.target === back) close(); });
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const d = { plan: opts.plan || (ses ? 'sesion' : 'grupos'), tipo: opts.tipo, origen: opts.origen || location.pathname.split('/').pop(), cuenta: u.id || null };
      ['nombre', 'email', 'telefono', 'empresa', 'sociedades', 'mensaje'].forEach((k) => { d[k] = f[k].value.trim(); });
      try { await P.contactar(d); f.innerHTML = `<button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button><div class="eyebrow">Recibido</div><h3 style="margin:0;font-family:var(--font-display);font-weight:500;font-size:1.5rem">Gracias, ${escH(d.nombre.split(' ')[0])}</h3><p>${ses ? `Valerio García, de Business Avance, le escribirá a ${escH(d.email)}${d.telefono ? ' o le llamará al ' + escH(d.telefono) : ''} para fijar la sesión estratégica.` : `Nuestro equipo le escribirá a ${escH(d.email)}${d.telefono ? ' o le llamará al ' + escH(d.telefono) : ''} para preparar la propuesta del plan Grupos.`}</p><div class="row"><button type="button" class="btn solid" data-ok>Cerrar</button></div>`; f.querySelector('.ef-x').onclick = close; f.querySelector('[data-ok]').onclick = close; }
      catch (x) { f.querySelector('[data-msg]').textContent = x.message; }
    };
  };
  P.panelPlanes = function (opts) {
    opts = opts || {};
    const u = P.user; if (!u) return;
    if (u.demo) { P.toast(`La cuenta de demostración no cambia de plan.${DEMO_VISTAS.includes(u.plan) ? ' Desde el menú de la cuenta puede enseñarla como Consultora, como Grupos o como Mapa societario.' : ''}`, 7000); return; }
    const acc = P.accessOf(u); let periodo = u.periodo || 'mensual';
    const n = P.sueltas(P.empresas.reales()).length || 1; // sin la empresa modelo ni las sociedades de cada cliente: ni ocupa plaza ni cambia el tramo (en Consultora tampoco la principal: P.nCuenta)
    const back = document.createElement('div'); back.className = 'ef-back';
    const draw = () => {
      back.innerHTML = `<div class="ef-card pl-card glass" role="dialog" aria-modal="true" aria-label="Mi plan">
        <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
        <div class="eyebrow">Mi plan</div>
        <h3 style="margin:0;font-family:var(--font-display);font-weight:500;font-size:1.6rem">Ahora tiene <em>${PLANES[u.plan] ? PLANES[u.plan].nombre : escH(u.plan)}</em> · pago ${(u.periodo || 'mensual') === 'anual' ? 'anual' : 'mensual'}</h3>
        <p class="small" style="margin:0">Su cuota: <b>${(() => { const pr = P.precio(u.plan, u.periodo, P.nPrecio(u, n), u.cuotaPactada), c = P.cuota(pr); if (c.consultar) return 'precio a consultar: nuestro equipo le prepara la propuesta'; return P.eur(c.importe) + c.unidad + (pr.tramo && !pr.pactada && PLANES[u.plan].clientes ? ' · tramo ' + escH(pr.tramo.n.toLowerCase()) : ''); })()}</b>${(() => { const pp = u.planPendiente; return pp && pp.plan === u.plan && pp.tramo ? `<br><span style="color:var(--warn)">Pendiente de confirmar: tramo ${escH((P.tramoDe(u.plan, pp.tramo) || {}).n || '').toLowerCase()} (${P.eur(P.cuota(P.precio(u.plan, u.periodo, pp.tramo)).importe)}${P.cuota(P.precio(u.plan, u.periodo, pp.tramo)).unidad}).</span>` : ''; })()}</p>
        ${PLANES[u.plan] && PLANES[u.plan].clientes ? `<p class="small muted" style="margin:0">En Consultora la cuota va por tramos de empresas cliente: tiene ${P.nCuenta(u.plan, n)} (su propia empresa, la principal, no cuenta; tampoco la empresa modelo). Al pasar de tramo se le avisa antes de crear la empresa; si borra empresas y baja de tramo, la cuota baja en la siguiente renovación, sin devoluciones.</p>` : ''}
        <p class="small muted" style="margin:0">${acc.motivo === 'prueba' ? `Está en la prueba gratuita (quedan ${acc.diasPrueba} días). Puede cambiar de plan cuando quiera sin coste: ${acc.codigo && acc.finPrueba ? `la prueba sigue hasta el ${new Date(acc.finPrueba).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}` : 'la prueba sigue contando desde su alta'}.${acc.conTarjeta ? ' El cobro de su tarjeta al final de la prueba sigue al plan que tenga ese día.' : ''}` : acc.motivo === 'pagado' ? 'Su acceso está activado. El cambio se aplica al momento y la diferencia de cuota se ajusta en su siguiente cobro; se lo confirmaremos por correo.' : 'Elija el plan que quiere activar.'}${P.soloMapa(u) ? '<br>Si pasa a Consultora o a Grupos, su Mapa societario se conserva tal como está y se suman los demás mundos. Profesional no incluye el Mapa societario.' : ''}${opts.motivo ? `<br><b style="color:var(--gold-soft)">${opts.motivo}</b>` : ''}</p>
        <div class="seg" style="margin:0;justify-self:start"><button data-per="mensual" aria-pressed="${periodo === 'mensual'}">Pago mensual</button><button data-per="anual" aria-pressed="${periodo === 'anual'}">Pago anual · −30 %</button></div>
        ${periodo === 'anual' ? '<p class="small muted" style="margin:0">Cuota anual: se paga el año por adelantado y equivale a doce meses con un 30 % de descuento.</p>' : ''}
        <div class="pl-grid">${Object.keys(PLANES).filter((k) => (!PLANES[k].soloMapa && !PLANES[k].retirado) || k === u.plan).map((k) => {
          const pl = PLANES[k], r = P.PLAN_RESUMEN[k], cur = k === u.plan, nk = P.nCuenta(k, n);
          const pr = P.precio(k, periodo, cur ? P.nPrecio(u, n) : pl.tramos ? Math.max(1, nk) : 1);
          const bloq = nk > pl.empresas;
          return `<div class="pl-it ${cur ? 'on' : ''} ${opts.destacar === k ? 'dest' : ''}">
            <div class="row"><b>${pl.nombre}</b>${cur ? '<span class="em-act">su plan</span>' : ''}</div>
            ${pl.consultar ? `<div class="pl-precio" style="font-size:1.1rem">${u.cuotaPactada > 0 && cur ? P.eur(u.cuotaPactada) + '<small>/mes · cuota pactada</small>' : 'Precio a consultar'}</div><div class="small muted">Lo acordamos con nuestro equipo; la prueba de ${PRUEBA_DIAS} días no tiene coste</div>` : pl.aMedida ? '<div class="pl-precio" style="font-size:1.1rem">Precio a medida</div><div class="small muted">Lo preparamos con nuestro equipo según sus sociedades</div>' : (() => { const c = P.cuota(pr); return `<div class="pl-precio">${pl.tramos && nk <= 1 ? '<small>desde </small>' : ''}${P.eur(c.importe)}<small>${c.unidad}</small></div>${c.detalle ? `<div class="small muted">${c.detalle}</div>` : ''}${pl.clientes ? `<ul class="small pl-tramos" aria-label="Tramos por empresas cliente">${pl.tramos.map((t) => { const ct = P.cuota(P.precio(k, periodo, t.hasta)); return `<li${pr.tramo === t ? ' class="on"' : ''}><span>${escH(t.n.replace(/ empresas cliente$/, ''))}</span><b>${P.eur(ct.importe)}${ct.unidad}</b></li>`; }).join('')}</ul>` : ''}`; })()}
            <div class="small muted">${pl.para || ''}</div>
            <ul class="small"><li>${r.mundos}</li><li>${r.empresas}</li>${r.vista !== '—' ? `<li>${r.vista}</li>` : ''}</ul>
            ${!cur && !P.PLANES_MAPA.includes(k) && P.mapaIncluido(u) && !u.mapaHeredado && !u.demo ? '<p class="small" style="color:var(--warn);margin:0" data-sin-mapa>No incluye el Mapa societario: si tiene datos en él, se conservan guardados y vuelven a abrirse al pasar a Consultora o a Grupos.</p>' : ''}
            ${pl.aMedida && !cur ? '<button class="btn solid small" data-contacto>Contactar con nuestro equipo</button>' : cur ? (periodo !== (u.periodo || 'mensual') ? `<button class="btn solid small" data-plan="${k}">Pasar a pago ${periodo}</button>` : '<button class="btn ghost small" disabled>Es su plan</button>') : bloq ? `<p class="small" style="color:var(--warn);margin:0">Tiene ${nk} empresas (sin contar la empresa modelo) y este plan admite ${pl.empresas}. Para bajar, antes hay que borrar ${nk - pl.empresas}.</p><a class="btn ghost small" href="portal.html#empresas">Ir al mapa de empresas</a>` : `<button class="btn ${PLANES[k].precio > (PLANES[u.plan] || {}).precio ? 'solid' : 'ghost'} small" data-plan="${k}">${PLANES[k].precio > (PLANES[u.plan] || {}).precio ? 'Subir' : 'Bajar'} a ${pl.nombre}</button>`}
          </div>`;
        }).join('')}</div>
        <p class="small" data-msg style="margin:0"></p>
        <p class="small muted" style="margin:0">Los datos de cada empresa se conservan siempre al cambiar de plan.</p>
      </div>`;
      back.querySelector('.ef-x').onclick = () => back.remove();
      back.querySelectorAll('[data-per]').forEach((b) => b.onclick = () => { periodo = b.dataset.per; draw(); });
      back.querySelectorAll('[data-contacto]').forEach((b) => b.onclick = () => { back.remove(); P.formContacto({ plan: 'grupos', origen: 'mi-plan' }); });
      back.querySelectorAll('[data-plan]').forEach((b) => b.onclick = async () => {
        const k = b.dataset.plan, msg = back.querySelector('[data-msg]');
        try { const r = await P.cambiarPlan(k, periodo); if (r && r.pendiente) { msg.style.color = 'var(--warn)'; msg.textContent = r.mensaje || `Hemos recibido su petición de pasar a ${PLANES[k].nombre}: la administración la confirmará y se ajustará en el siguiente cobro.`; return; } const c = P.cuota(P.precio(k, periodo, P.nCuenta(k, n))); msg.style.color = 'var(--go)'; msg.textContent = `Hecho: ahora tiene ${PLANES[k].nombre} con pago ${periodo}: ${P.eur(c.importe)}${c.unidad}.`; setTimeout(() => { if (opts.onCambio) opts.onCambio(k); else location.reload(); }, 700); }
        catch (x) { msg.style.color = 'var(--stop)'; msg.textContent = x.message; }
      });
    };
    draw();
    back.addEventListener('click', (ev) => { if (ev.target === back) back.remove(); });
    const esc = (ev) => { if (ev.key === 'Escape') { back.remove(); removeEventListener('keydown', esc); } };
    addEventListener('keydown', esc);
    document.body.appendChild(back);
  };

  /* ---------- Ficha y mapa de empresas ----------
     Cada empresa de la cuenta tiene una ficha (forma jurídica, CIF, año de constitución, sector, actividad,
     provincia, plantilla, socios y su porcentaje y, en un grupo, de qué sociedad depende y con qué participación).
     El mapa es el primer paso del puesto de mando: se elige la empresa y después se entra en los mundos. */
  P.FORMAS = ['Sociedad limitada (S.L.)', 'Sociedad anónima (S.A.)', 'Autónomo', 'Sociedad cooperativa', 'Sociedad laboral', 'Comunidad de bienes', 'Otra'];
  const escH = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PAL = ['#c9f24d', '#3987e5', '#199e70', '#d55181', '#d95926', '#9b7bff'];
  const sectores = () => ((window.Atalaya || {}).SECTORS) || null;
  /* Sociedades de un cliente (js/sociedades-cliente.js, que se carga al pulsarlo). Al guardar se entra en la vista del grupo */
  P.sociedadesCliente = async (id) => {
    try { if (!A.sociedadesCliente) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'js/sociedades-cliente.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); } catch (e) { P.toast('No se ha podido abrir. Compruebe la conexión.', 6000); return false; }
    const r = await A.sociedadesCliente.abrir(id); if (r) { ponerAct(A.vistaGrupo.vistaDe(id)); location.reload(); } return r;
  };
  P.fichaCompleta = (e) => {
    const k = ['forma', 'cif', 'constitucion', 'sector', 'actividad', 'provincia', 'plantilla'];
    const ok = k.filter((x) => e[x] != null && e[x] !== '').length + (e.socios && e.socios.length ? 1 : 0) + (e.nombre && e.nombre !== 'Mi empresa' && e.nombre !== 'Nueva empresa' ? 1 : 0);
    return Math.round(ok / (k.length + 2) * 100);
  };
  P.fichaEmpresa = function (e, opts) {
    opts = opts || {};
    if (e && e.modelo) return P.fichaModelo(e);
    const u = P.user, plan = PLANES[(u && u.plan) || 'profesional'] || PLANES.profesional, grupo = !!plan.grupo;
    const d = Object.assign({ nombre: '', forma: P.FORMAS[0], cif: '', constitucion: '', sector: '', actividad: '', provincia: '', plantilla: '', socios: [], rol: opts.rol || (grupo ? 'filial' : (e && e.id === 'principal' ? 'holding' : 'cliente')), matriz: '', participacion: 100, contacto: '', hubspotId: '' }, e || {});
    const S = sectores(), lista = P.empresas.reales(); // la empresa modelo no puede ser dominante de una sociedad real
    // Una empresa cliente nueva (planes con varias empresas) empieza con datos reales: sin cifras de ejemplo que parezcan suyas
    const porDefReal = !!opts.nuevo && P.limiteEmpresas(u) > 1;
    const holdings = lista.filter((x) => x.rol === 'holding' && (!e || x.id !== e.id));
    return new Promise((resolve) => {
      const back = document.createElement('div'); back.className = 'ef-back';
      const socioRow = (s) => `<div class="ef-socio"><input class="input" data-sn placeholder="Nombre del socio o sociedad" value="${escH(s.nombre)}"><input class="input" data-sp type="number" min="0" max="100" step="0.01" value="${s.pct != null ? escH(s.pct) : ''}" placeholder="%"><button type="button" class="icon-btn" data-sdel aria-label="Quitar socio">×</button></div>`;
      back.innerHTML = `<form class="ef-card glass" role="dialog" aria-modal="true" aria-label="Ficha de la empresa">
        <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
        <div class="eyebrow">${opts.nuevo ? (grupo && d.rol !== 'cliente' ? 'Nueva sociedad' : grupo ? 'Nueva empresa cliente' : 'Nueva empresa') : d.grupo ? 'Ficha de la sociedad · ' + escH((lista.find((x) => x.id === d.grupo) || {}).nombre || '') : 'Ficha de la empresa'}</div>
        ${(() => { const ia = !opts.nuevo && e && P.iaEmpresa(e.id); return ia ? `<p class="small muted" style="margin:0">IA este mes: ${ia.n} de ${ia.lim} consultas de esta empresa${ia.n >= ia.lim * 0.8 ? ' · <b style="color:var(--warn)">cerca del límite</b>' : ''}. Se renueva el día 1.</p>` : ''; })()}
        <label class="ef-name"><span>Nombre o razón social</span><input name="nombre" ${opts.nuevo ? 'required' : ''} value="${escH(d.nombre === 'Mi empresa' ? '' : d.nombre)}" placeholder="Por ejemplo: Transportes Ruiz, S.L."></label>
        ${plan.clientes && !d.grupo && !(e && e.id === 'principal') ? `<fieldset class="ef-tipo"><legend>Qué es este cliente</legend><label><input type="radio" name="tipoCliente" value="empresa" ${d.tipoCliente === 'grupo' || (e && P.empresas.delCliente(e.id).length) ? '' : 'checked'}> Una sociedad</label><label><input type="radio" name="tipoCliente" value="grupo" ${d.tipoCliente === 'grupo' || (e && P.empresas.delCliente(e.id).length) ? 'checked' : ''}> Un grupo de sociedades <small class="muted">Las cifras y los informes se miran sociedad a sociedad, y todas cuentan como un solo cliente.</small></label></fieldset>` : ''}
        <div class="ef-grid">
          <label><span>Forma jurídica</span><select class="input" name="forma">${P.FORMAS.map((f) => `<option ${f === d.forma ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
          <label><span>CIF o NIF</span><input class="input" name="cif" value="${escH(d.cif)}" placeholder="B12345678"></label>
          <label><span>Año de constitución</span><input class="input" name="constitucion" type="number" min="1850" max="${new Date().getFullYear()}" value="${escH(d.constitucion)}" placeholder="2008"></label>
          <label><span>Sector</span>${S ? `<select class="input" name="sector"><option value="">Elegir…</option>${Object.keys(S).map((k) => `<option value="${k}" ${k === d.sector ? 'selected' : ''}>${S[k].nombre}</option>`).join('')}</select>` : `<input class="input" name="sector" value="${escH(d.sector)}">`}</label>
          <label class="ef-wide"><span>A qué se dedica</span><input class="input" name="actividad" value="${escH(d.actividad)}" placeholder="Fabricación de envases de cartón para la industria alimentaria"></label>
          <label><span>Provincia</span><input class="input" name="provincia" value="${escH(d.provincia)}" placeholder="Valencia"></label>
          <label><span>Personas en plantilla</span><input class="input" name="plantilla" type="number" min="0" value="${escH(d.plantilla)}"></label>
          <label><span>ID de empresa en HubSpot <small class="muted">(opcional)</small></span><input class="input" name="hubspotId" inputmode="numeric" value="${escH(d.hubspotId)}" placeholder="Por ejemplo: 18273645" title="El número de la ficha de empresa en HubSpot (aparece en su dirección). Sirve para que las reuniones del asistente lleguen a la mesa de esta empresa."><small class="muted">Número de la ficha en HubSpot. Sirve para que las reuniones del asistente lleguen a esta empresa.</small></label>
          ${d.rol === 'cliente' ? `<label class="ef-wide"><span>Persona de contacto</span><input class="input" name="contacto" value="${escH(d.contacto)}" placeholder="Nombre, cargo y teléfono"></label>` : ''}
        </div>
        ${!opts.nuevo && e && e.id !== 'principal' && !d.grupo && plan.clientes ? `<p class="small" style="margin:0">${P.empresas.delCliente(e.id).length ? `Es un grupo con ${P.empresas.delCliente(e.id).length} sociedades además de la cabecera.` : '¿Es una familia o un grupo con varias sociedades?'} <button type="button" class="btn ghost small" data-socs>Sociedades del grupo</button></p>` : ''}
        ${grupo && !d.grupo ? `<h4>En el grupo</h4><div class="ef-grid">
          <label><span>Papel</span><select class="input" name="rol"><option value="holding" ${d.rol === 'holding' ? 'selected' : ''}>Holding · sociedad dominante</option><option value="filial" ${d.rol !== 'holding' && d.rol !== 'cliente' ? 'selected' : ''}>Filial o participada</option>${e && e.id === 'principal' ? '' : `<option value="cliente" ${d.rol === 'cliente' ? 'selected' : ''}>Empresa cliente · fuera del grupo, en la cartera</option>`}</select></label>
          <label data-fil><span>Depende de</span><select class="input" name="matriz"><option value="">${holdings.length ? 'Elegir la sociedad dominante…' : 'Primero da de alta la holding'}</option>${holdings.map((h) => `<option value="${escH(h.id)}" ${h.id === d.matriz ? 'selected' : ''}>${escH(h.nombre)}</option>`).join('')}</select></label>
          <label data-fil><span>% que tiene la dominante</span><input class="input" name="participacion" type="number" min="0" max="100" step="0.01" value="${escH(d.participacion)}"></label>
        </div>` : ''}
        <h4>Socios y porcentaje</h4>
        <p class="small muted" style="margin:0">Quién es dueño de la empresa y en qué proporción: personas, familias o sociedades. Sirve para la valoración, la sucesión y el grupo empresarial.</p>
        <div class="ef-socios">${(d.socios.length ? d.socios : [{ nombre: '', pct: '' }]).map(socioRow).join('')}</div>
        <div class="row"><button type="button" class="btn ghost small" data-sadd>Añadir socio</button><span class="small" data-stot></span></div>
        <h4>Datos con los que se trabaja</h4>
        <div class="ef-datos">
          <label class="ef-modo"><input type="radio" name="modoDatos" value="ejemplo" ${d.datosReales || porDefReal ? '' : 'checked'}><span><b>Trabajar con datos ficticios</b><small>Sirven de ejemplo para conocer la herramienta: los mundos sin datos muestran una empresa ficticia.</small></span></label>
          <label class="ef-modo"><input type="radio" name="modoDatos" value="real" ${d.datosReales || porDefReal ? 'checked' : ''}><span><b>Trabajar con datos reales</b><small>Solo cuenta lo que se adjunta: transcripciones y documentación. Cada mundo con el que no se haya trabajado se pone a cero y pide sus datos; lo ya trabajado se conserva.</small></span></label>
          ${d.datosReales && d.datosRealesDesde ? `<small class="muted">Con datos reales desde el ${new Date(d.datosRealesDesde + 'T12:00:00').toLocaleDateString('es-ES')}.</small>` : ''}
        </div>
        <p class="small" data-msg style="color:var(--stop)"></p>
        <div class="row"><button class="btn solid" type="submit">${opts.nuevo ? 'Dar de alta' : 'Guardar la ficha'}</button><button type="button" class="btn ghost" data-cancel>Cancelar</button></div>
      </form>`;
      document.body.appendChild(back);
      const f = back.querySelector('form');
      const tot = () => { const t = Array.from(f.querySelectorAll('[data-sp]')).reduce((a, x) => a + (parseFloat(x.value) || 0), 0); const el = f.querySelector('[data-stot]'); el.textContent = t ? `Suman ${String(Math.round(t * 100) / 100).replace('.', ',')} %${Math.abs(t - 100) > 0.01 ? ' (deberían sumar 100 %)' : ''}` : ''; el.style.color = t && Math.abs(t - 100) > 0.01 ? 'var(--warn)' : 'var(--muted)'; };
      const bindSoc = () => { f.querySelectorAll('[data-sdel]').forEach((b) => b.onclick = () => { b.parentElement.remove(); tot(); }); f.querySelectorAll('[data-sp]').forEach((x) => x.oninput = tot); };
      bindSoc(); tot();
      f.querySelector('[data-sadd]').onclick = () => { f.querySelector('.ef-socios').insertAdjacentHTML('beforeend', socioRow({ nombre: '', pct: '' })); bindSoc(); };
      const filVis = () => { const r = f.rol; f.querySelectorAll('[data-fil]').forEach((x) => { x.hidden = r && (r.value === 'holding' || r.value === 'cliente'); }); };
      if (f.rol) { f.rol.onchange = filVis; filVis(); }
      f.querySelectorAll('[name=modoDatos]').forEach((r) => (r.onchange = () => { delete f.dataset.okModo; f.querySelector('[data-msg]').textContent = ''; f.querySelector('button[type=submit]').textContent = opts.nuevo ? 'Dar de alta' : 'Guardar la ficha'; }));
      const close = (v) => { back.remove(); resolve(v); };
      const bs = f.querySelector('[data-socs]'); if (bs) bs.onclick = async () => { close(null); await P.sociedadesCliente(e.id); };
      back.querySelector('.ef-x').onclick = () => close(null); f.querySelector('[data-cancel]').onclick = () => close(null);
      back.addEventListener('click', (ev) => { if (ev.target === back) close(null); });
      setTimeout(() => f.nombre.focus(), 30);
      const cambiaModoYa = () => !opts.nuevo && ((f.querySelector('[name=modoDatos]:checked') || {}).value === 'real') !== !!d.datosReales;
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const socios = Array.from(f.querySelectorAll('.ef-socio')).map((r) => ({ nombre: r.querySelector('[data-sn]').value.trim(), pct: parseFloat(r.querySelector('[data-sp]').value) })).filter((s) => s.nombre || isFinite(s.pct)).map((s) => ({ nombre: s.nombre || 'Socio', pct: isFinite(s.pct) ? s.pct : null }));
        const v = (n) => (f[n] ? f[n].value.trim() : undefined);
        const datos = { nombre: v('nombre') || (e && e.nombre) || 'Mi empresa', forma: v('forma'), cif: v('cif').toUpperCase(), constitucion: v('constitucion') ? +v('constitucion') : '', sector: v('sector'), actividad: v('actividad'), provincia: v('provincia'), plantilla: v('plantilla') ? +v('plantilla') : '', hubspotId: (v('hubspotId') || '').replace(/\s+/g, ''), socios };
        if (f.contacto) datos.contacto = v('contacto');
        const tc = f.querySelector('[name=tipoCliente]:checked'); if (tc) datos.tipoCliente = tc.value; const abreSocs = !!tc && tc.value === 'grupo' && d.tipoCliente !== 'grupo' && !(e && P.empresas.delCliente(e.id).length);
        const quiereReal = (f.querySelector('[name=modoDatos]:checked') || {}).value === 'real', cambiaModo = quiereReal !== !!d.datosReales;
        if (opts.nuevo && quiereReal) Object.assign(datos, { datosReales: true, datosRealesDesde: new Date().toISOString().slice(0, 10), datosRealesTs: new Date().toISOString(), datosRealesOrigen: 'ficha' });
        if (f.rol) { datos.rol = v('rol'); datos.matriz = datos.rol !== 'filial' ? '' : v('matriz'); datos.participacion = datos.rol !== 'filial' ? 100 : +(v('participacion') || 100); }
        // Confirmación dentro de la ficha (las ventanas del navegador pueden estar bloqueadas donde se publica la aplicación)
        if (!opts.nuevo && cambiaModo && f.dataset.okModo !== (quiereReal ? 'real' : 'ejemplo')) {
          f.dataset.okModo = quiereReal ? 'real' : 'ejemplo';
          const msg = f.querySelector('[data-msg]'); msg.style.color = 'var(--warn, #c48a00)';
          msg.textContent = quiereReal ? 'Va a trabajar con datos reales: ningún mundo usará datos de ejemplo; los que no se hayan trabajado se ponen a cero y piden sus datos (transcripciones y documentación). Lo ya trabajado se conserva. Pulse otra vez para confirmar.' : 'Va a volver a permitir datos ficticios: los datos reales ya subidos se conservan y los mundos sin datos podrán mostrar el ejemplo. Pulse otra vez para confirmar.';
          f.querySelector('button[type=submit]').textContent = 'Confirmar el cambio y guardar';
          return;
        }
        try { const r = opts.nuevo ? await P.empresas.crear(datos) : await P.empresas.editar(e.id, datos);
          if (!opts.nuevo && cambiaModo) { const act = P.empresas.activa(); if (act && act.id === e.id) { if (quiereReal) await P.activarModoReal('ficha'); else await P.desactivarModoReal(); setTimeout(() => location.reload(), 50); } else await P.empresas.editar(e.id, quiereReal ? { datosReales: true, datosRealesDesde: new Date().toISOString().slice(0, 10), datosRealesTs: new Date().toISOString(), datosRealesOrigen: 'ficha' } : { datosReales: false }); }
          try { window.dispatchEvent(new CustomEvent('atalaya:empresa', { detail: r })); } catch (x) { /* sin eventos */ } if (abreSocs && r && r.id && !cambiaModoYa()) { back.remove(); await P.sociedadesCliente(r.id); } close(r); }
        catch (x) { f.querySelector('[data-msg]').textContent = x.message; }
      };
    });
  };
  /* ---------- Ficha de la empresa modelo ----------
     Qué es, qué mundos están conectados y con qué plan se enseña. Un mundo desconectado se queda a cero (como una empresa
     real a la que le faltan esos datos) y los demás avisan de lo que falta: así se ve qué aporta cada mundo y cada plan. */
  /* ---------- Vídeo de presentación (89 s) en una ventana flotante ----------
     Se abre desde el puesto de mando, la ficha de la empresa modelo y el final del paseo. Esc, × o pulsar fuera lo cierran. */
  P.VIDEO = 'media/video/atalaya-promo.mp4';
  P.verVideo = function () {
    if (document.querySelector('.vp-back')) return;
    const back = document.createElement('div'); back.className = 'vp-back'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', 'Vídeo: anticiparse y decidir mejor');
    back.innerHTML = `<div class="vp-box"><button class="vp-x" type="button" aria-label="Cerrar el vídeo">×</button>
      <video class="vp-v" src="${P.VIDEO}" controls autoplay playsinline preload="auto"></video>
      <div class="vp-pie"><span>Atalaya 360° · Anticiparse y decidir mejor</span><a href="${P.VIDEO}" download>Descargar MP4</a></div></div>`;
    const cerrar = () => { const v = back.querySelector('video'); if (v) v.pause(); back.remove(); removeEventListener('keydown', tecla); };
    const tecla = (ev) => { if (ev.key === 'Escape') cerrar(); };
    back.addEventListener('click', (ev) => { if (ev.target === back) cerrar(); });
    back.querySelector('.vp-x').onclick = cerrar; addEventListener('keydown', tecla);
    document.body.appendChild(back); back.querySelector('.vp-x').focus();
  };

  P.fichaModelo = function (e) {
    const c = P.modelo.cfg(), mio = (P.user && P.user.plan) || 'profesional', K = A.modelo && A.modelo.cifras ? A.modelo.cifras() : null;
    const eur = (x) => P.eur(Math.round(x / 1000) * 1000).replace(/\.000 €$/, '.000 €');
    return new Promise((resolve) => {
      const back = document.createElement('div'); back.className = 'ef-back';
      const planes = Object.keys(PLANES).filter((k) => !PLANES[k].retirado || k === c.plan); // Esencial ya no se ofrece
      back.innerHTML = `<form class="ef-card glass em-ficha-modelo" role="dialog" aria-modal="true" aria-label="Ficha de la empresa modelo">
        <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
        <div class="eyebrow">Empresa modelo · datos ficticios</div>
        <h3 style="margin:2px 0 4px">${escH(e.nombre)}</h3>
        <p class="small muted" style="margin:0">Una empresa inventada y completa para enseñar Atalaya sin tocar datos de clientes: fabrica y monta estructuras metálicas en Asturias desde 1996, es familiar (el fundador y sus dos hijos) y está a las puertas de una inversión. Cualquier parecido con una empresa real es casual.</p>
        ${K ? `<div class="emf-kpis"><div><span>Ventas</span><b>${eur(K.ventas0)} → ${eur(K.ventas)}</b><small>2021 → 2025 · +${String(K.cagr).replace('.', ',')} % al año</small></div><div><span>Beneficio del negocio (EBITDA) 2025</span><b>${eur(K.ebitda)}</b><small>${String(K.ebitdaPct).replace('.', ',')} % de las ventas</small></div><div><span>Días de cobro</span><b>${K.dso0} → ${K.dso}</b><small>la caja baja de ${eur(K.tesoreria0)} a ${eur(K.tesoreria)}</small></div><div><span>Plantilla</span><b>${K.plantilla0} → ${K.plantilla}</b><small>personas</small></div></div>` : ''}
        <h4>Mundos conectados</h4>
        <p class="small muted" style="margin:0">Marque los mundos que reciben los datos de la empresa modelo. Los que deje sin marcar se quedan a cero y piden sus datos, como en una empresa real.</p>
        <div class="emf-mundos">${P.modelo.MUNDOS.map((m) => `<label class="emf-m"><input type="checkbox" name="con" value="${m.k}" ${c.con[m.k] !== false ? 'checked' : ''}><span><b>${escH(m.n)}</b><small>${m.f ? 'Desde el plan ' + planes.filter((pl) => P.puede(m.f, { plan: pl }, true)).map((pl) => PLANES[pl].nombre).join(', ') : 'En todos los planes'}</small></span></label>`).join('')}</div>
        <h4>Enseñarla como el plan…</h4>
        <p class="small muted" style="margin:0">Con la empresa modelo activa, Atalaya se comporta como el plan que elija: abre sus mundos y conecta los que incluye. Su plan y sus empresas no cambian.</p>
        <div class="emf-planes">${[['', 'Mi plan (' + ((PLANES[mio] || {}).nombre || mio) + ')']].concat(planes.filter((pl) => pl !== mio && P.cabePlan(pl, mio)).map((pl) => [pl, PLANES[pl].nombre])).map(([k, n]) => `<label class="emf-p"><input type="radio" name="plan" value="${k}" ${(c.plan === k || (k === '' && !(c.plan && P.cabePlan(c.plan, mio) && c.plan !== mio))) ? 'checked' : ''}><span>${escH(n)}</span></label>`).join('')}</div>
        <p class="small" data-msg style="margin:0"></p>
        <div class="row">
          <button class="btn solid" type="submit">Guardar las conexiones</button>
          <button type="button" class="btn ghost" data-entrar>${P.modelo.activa() ? 'Seguir con la empresa modelo' : 'Probar con la empresa modelo'}</button>
          ${A.paseo ? '<button type="button" class="btn ghost" data-paseo>Paseo virtual</button>' : ''}
          <button type="button" class="btn ghost" data-video>Ver el vídeo</button>
          <span class="spacer"></span>
          <button type="button" class="btn ghost small" data-reset title="Volver a crear los datos de la empresa modelo tal como vienen">Restablecer sus datos</button>
        </div>
      </form>`;
      document.body.appendChild(back);
      const f = back.querySelector('form'), msg = f.querySelector('[data-msg]');
      const close = (v) => { back.remove(); resolve(v); };
      back.querySelector('.ef-x').onclick = () => close(null);
      back.addEventListener('click', (ev) => { if (ev.target === back) close(null); });
      // Al elegir un plan se marcan los mundos que incluye
      f.querySelectorAll('[name=plan]').forEach((r) => (r.onchange = () => { const ms = P.modelo.mundosDe(r.value || mio); f.querySelectorAll('[name=con]').forEach((x) => { x.checked = ms.includes(x.value); }); msg.textContent = `Conectados los mundos del plan ${(PLANES[r.value || mio] || {}).nombre || ''}. Pulse «Guardar las conexiones» para aplicarlo.`; msg.style.color = 'var(--muted, #aaa)'; }));
      const leer = () => { const n = P.modelo.cfg(); n.plan = (f.querySelector('[name=plan]:checked') || {}).value || ''; f.querySelectorAll('[name=con]').forEach((x) => { n.con[x.value] = x.checked; }); return n; };
      const aplicar = (ir) => { P.modelo.guardarCfg(leer()); if (ir || P.modelo.activa()) { if (!P.modelo.activa()) P.empresas.cambiar(MID); else location.reload(); } close(true); };
      f.onsubmit = (ev) => { ev.preventDefault(); aplicar(false); };
      f.querySelector('[data-entrar]').onclick = () => aplicar(true);
      const pb = f.querySelector('[data-paseo]'); if (pb) pb.onclick = () => { P.modelo.guardarCfg(leer()); close(true); A.paseo.iniciar(); };
      const vb = f.querySelector('[data-video]'); if (vb) vb.onclick = () => P.verVideo();
      const rb = f.querySelector('[data-reset]');
      rb.onclick = () => {
        if (!rb.dataset.ok) { rb.dataset.ok = '1'; rb.textContent = 'Pulse otra vez: se pierde lo que haya cambiado en la empresa modelo'; return; }
        P.modelo.restablecer(); msg.textContent = 'Datos de la empresa modelo restablecidos.'; msg.style.color = 'var(--go)'; rb.disabled = true;
        if (P.modelo.activa()) setTimeout(() => location.reload(), 400);
      };
    });
  };
  /* ---------- Borrado seguro de una empresa ----------
     Dos pasos: un aviso de todo lo que se pierde y, si se confirma, la contraseña de la cuenta.
     No usa las ventanas del navegador (confirm), que algunos entornos bloquean sin avisar. */
  P.verificarPassword = async function (pw) {
    await P.ready;
    if (P.mode === 'server') { const r = await api('/me/verificar', { method: 'POST', body: JSON.stringify({ password: pw }) }); return !!(r && r.ok); }
    const u = L.find((L.session() || {}).id); return !!(u && u.hash === await hash(u.salt + pw));
  };
  P.borrarEmpresaSeguro = function (e) {
    return new Promise((resolve) => {
      const lista = P.empresas.lista(), hijas = lista.filter((x) => x.matriz === e.id), socs = P.empresas.delCliente(e.id);
      const grupo = !!(PLANES[(P.user || {}).plan] || {}).grupo || !!e.grupo;
      const back = document.createElement('div'); back.className = 'ef-back';
      const close = (v) => { back.remove(); removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (ev) => { if (ev.key === 'Escape') close(false); };
      addEventListener('keydown', onKey);
      const paso1 = () => {
        back.innerHTML = `<div class="ef-card del-card glass" role="alertdialog" aria-modal="true" aria-label="Borrar empresa">
          <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
          <div class="eyebrow" style="color:var(--stop)">Borrado definitivo</div>
          <h3 class="del-t">¿Seguro que quiere borrar «${escH(e.nombre)}»?</h3>
          <p>Si sigue adelante <b>perderá toda la información de esta ${grupo ? 'sociedad' : 'empresa'}</b> y no se podrá recuperar:</p>
          <ul class="small"><li>su ficha (forma jurídica, CIF, socios…);</li><li>sus datos del simulador de inversión: cifras, inversiones, escenarios e hipótesis;</li><li>su sistema estratégico: módulos, zona de origen, diagnósticos 360, objetivos, planes de acción y cortes de evolución;</li><li>su lugar en ${grupo ? 'el grupo empresarial, los préstamos entre sociedades y los objetivos en cascada' : 'la cartera de clientes'}.</li></ul>
          ${socs.length ? `<p class="small" style="color:var(--stop)"><b>Se borran también sus ${socs.length} sociedades con todos sus datos:</b> ${socs.map((h) => escH(h.sociedadNombre || h.nombre)).join(', ')}.</p>` : ''}
          ${hijas.length ? `<p class="small" style="color:var(--warn)">Es la sociedad dominante de ${hijas.map((h) => '«' + escH(h.nombre) + '»').join(', ')}: quedarán sin sociedad dominante hasta que les asigne otra.</p>` : ''}
          <p class="small muted">Piénselo dos veces. Si solo quiere bajar de plan, recuerde que el plan Consultora o Grupos conserva todas sus empresas.</p>
          <div class="row"><button class="btn solid" data-no>No, conservarla</button><button class="btn del-btn" data-si>Sí, quiero borrarla</button></div>
        </div>`;
        back.querySelector('.ef-x').onclick = () => close(false);
        back.querySelector('[data-no]').onclick = () => close(false);
        back.querySelector('[data-si]').onclick = paso2;
        setTimeout(() => back.querySelector('[data-no]').focus(), 30);
      };
      const paso2 = () => {
        back.innerHTML = `<form class="ef-card del-card glass" role="alertdialog" aria-modal="true" aria-label="Confirmar con la contraseña">
          <button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
          <div class="eyebrow" style="color:var(--stop)">Último paso</div>
          <h3 class="del-t">Confirme con su contraseña</h3>
          <p class="small">Para borrar «${escH(e.nombre)}» y todos sus datos, escriba la contraseña con la que entra en Atalaya.</p>
          <input class="input" type="password" name="pw" autocomplete="current-password" placeholder="Contraseña" required>
          <p class="small" data-msg style="color:var(--stop);margin:0"></p>
          <div class="row"><button type="button" class="btn solid" data-no>Cancelar</button><button type="submit" class="btn del-btn">Borrar definitivamente</button></div>
        </form>`;
        const f = back.querySelector('form');
        back.querySelector('.ef-x').onclick = () => close(false);
        f.querySelector('[data-no]').onclick = () => close(false);
        setTimeout(() => f.pw.focus(), 30);
        f.onsubmit = async (ev) => {
          ev.preventDefault();
          const msg = f.querySelector('[data-msg]'); msg.textContent = '';
          try {
            if (!(await P.verificarPassword(f.pw.value))) { msg.textContent = 'La contraseña no es correcta. No se ha borrado nada.'; f.pw.select(); return; }
            await P.empresas.borrar(e.id);
            for (const h of hijas) { try { await P.empresas.editar(h.id, { matriz: '' }); } catch (x) { /* se corrige en la ficha */ } }
            close(true);
          } catch (x) { msg.textContent = x.message; }
        };
      };
      back.addEventListener('click', (ev) => { if (ev.target === back) close(false); });
      document.body.appendChild(back); paso1();
    });
  };

  P.mapaEmpresas = function (host, opts) {
    opts = opts || {};
    const u = P.user, plan = PLANES[(u && u.plan) || 'profesional'] || PLANES.profesional, grupo = !!plan.grupo, lim = P.limiteEmpresas(u);
    // La empresa modelo va aparte, al final del mapa
    const listaT = P.empresas.lista(), todasR = listaT.filter((e) => !e.modelo), lista = todasR.filter((e) => !P.esSociedadDe(e, todasR)), modelo = listaT.find((e) => e.modelo), act = P.empresas.activa(), S = sectores();
    const anio = new Date().getFullYear();
    const card = (e) => {
      if (e.modelo) return cardModelo(e);
      const i = lista.indexOf(e), pc = P.fichaCompleta(e), hij = P.empresas.delCliente(e.id), VG = A.vistaGrupo, vis = VG ? VG.vistaDe(e.id) : e.id, on = e.id === act.id || (hij.length && (act.id === vis || act.grupo === e.id));
      const soc = (e.socios || []).filter((s) => s.pct > 0);
      if (hij.length) return `<div class="em-card ${on ? 'on' : ''}" data-id="${escH(e.id)}">
        <div class="em-top"><i style="background:${PAL[i % PAL.length]}"></i><b>${escH(e.nombre)}</b>${on ? '<span class="em-act">activa</span>' : ''}</div>
        <div class="em-meta">Grupo de ${hij.length + 1} sociedades${e.familia ? ' · ' + escH(e.familia) : ''}</div>
        <div class="em-socs">${[Object.assign({}, e, { nombre: e.sociedadNombre || 'Común del grupo', sociedadNombre: '' })].concat(hij).map((h) => `<button type="button" class="${h.id === act.id ? 'on' : ''}" data-enter="${escH(h.id)}">${escH(h.sociedadNombre || h.nombre)}</button>`).join('')}</div>
        <div class="em-btns"><button class="btn solid small" data-enter="${escH(vis)}">Ver todo el grupo</button><button class="btn ghost small" data-socs="${escH(e.id)}">Sociedades</button><button class="btn ghost small" data-ficha="${escH(e.id)}">Ficha</button><button class="icon-btn" data-del="${escH(e.id)}" aria-label="Borrar ${escH(e.nombre)}" title="Borrar">×</button></div>
      </div>`;
      return `<div class="em-card ${e.id === act.id ? 'on' : ''}" data-id="${escH(e.id)}">
        <div class="em-top"><i style="background:${PAL[i % PAL.length]}"></i><b>${escH(e.nombre)}</b>${e.id === act.id ? '<span class="em-act">activa</span>' : ''}</div>
        <div class="em-meta">${[e.forma && e.forma.replace(/ \(.*\)/, ''), e.cif].filter(Boolean).map(escH).join(' · ') || '<span class="muted">Sin forma jurídica ni CIF</span>'}</div>
        <div class="em-meta">${e.constitucion ? `Constituida en ${escH(e.constitucion)} · ${anio - e.constitucion} años` : '<span class="muted">Año de constitución sin indicar</span>'}</div>
        <div class="em-meta">${[e.sector && S && S[e.sector] ? S[e.sector].nombre : e.sector, e.provincia, e.plantilla !== '' && e.plantilla != null ? e.plantilla + ' personas' : ''].filter(Boolean).map(escH).join(' · ') || '<span class="muted">Sector y plantilla sin indicar</span>'}</div>
        ${grupo && e.rol === 'cliente' ? '<div class="em-meta">Empresa cliente · fuera del grupo</div>' : ''}${grupo && e.rol === 'filial' ? `<div class="em-meta">Filial · ${escH(e.participacion != null ? e.participacion : 100)} % de ${escH((lista.find((x) => x.id === e.matriz) || {}).nombre || 'la holding')}</div>` : ''}
        ${soc.length ? `<div class="em-socios" title="${escH(soc.map((s) => `${s.nombre}: ${s.pct} %`).join(' · '))}">${soc.map((s, k) => `<span style="width:${Math.max(0, Math.min(100, +s.pct || 0))}%;background:${PAL[(k + 2) % PAL.length]}"></span>`).join('')}</div><div class="em-meta small">${soc.slice(0, 3).map((s) => `${escH(s.nombre)} ${escH(String(s.pct).replace('.', ','))} %`).join(' · ')}${soc.length > 3 ? ' …' : ''}</div>` : '<div class="em-meta muted">Socios sin indicar</div>'}
        <div class="em-prog" title="Ficha completa al ${pc} %"><span style="width:${pc}%"></span></div>
        <div class="em-btns"><button class="btn solid small" data-enter="${escH(e.id)}">${e.id === act.id ? 'Seguir con esta' : 'Entrar con esta'}</button><button class="btn ghost small" data-ficha="${escH(e.id)}">Ficha${pc < 100 ? ` · ${pc} %` : ''}</button>${e.id !== 'principal' && plan.clientes ? `<button class="btn ghost small" data-socs="${escH(e.id)}">Es un grupo</button>` : ''}${e.id !== 'principal' ? `<button class="icon-btn" data-del="${escH(e.id)}" aria-label="Borrar ${escH(e.nombre)}" title="Borrar">×</button>` : ''}</div>
      </div>`;
    };
    const nReales = P.empresas.cuentan(); // en Consultora, las empresas cliente (sin la principal)
    const nueva = nReales < lim ? `<button class="em-card em-new" data-new><b>+</b><span>${grupo ? 'Añadir una sociedad' : lim > 1 ? 'Dar de alta una empresa cliente' : ''}</span><small>${isFinite(lim) ? `${nReales} de ${lim}${plan.clientes ? ' (su empresa no cuenta)' : ''}` : `${nReales} sociedades`}</small>${(() => { const t = P.tramoAlCrear(u); return t ? `<small style="color:var(--warn)">La siguiente pasa al tramo ${escH(t.luego.n.toLowerCase())}</small>` : ''; })()}</button>` : (lim === 1 ? '' : `<div class="em-card em-new" style="cursor:default"><span class="small muted">Ha llegado a las ${lim} ${plan.clientes ? 'empresas cliente' : 'empresas'} de su plan.</span></div>`);
    const cardModelo = (e) => `<div class="em-card em-modelo ${e.id === act.id ? 'on' : ''}" data-id="${e.id}">
        <div class="em-top"><i style="background:linear-gradient(135deg,#c9f24d,#3987e5)"></i><b>${escH(e.nombre)}</b>${e.id === act.id ? '<span class="em-act">activa</span>' : ''}</div>
        <div class="em-meta"><span class="em-tag">Empresa modelo · datos ficticios</span></div>
        <div class="em-meta">Estructuras y montajes industriales · Asturias · 33 personas · desde 1996</div>
        <div class="em-meta small muted">Cinco años de cuentas, clientes, compras, equipo, organigrama, impuestos, nuevas líneas y plan de crecimiento, enlazados en todos los mundos.</div>
        <div class="em-meta small">${(() => { const c = P.modelo.cfg(), on = P.modelo.MUNDOS.filter((m) => c.con[m.k] !== false).length; return `${on} de ${P.modelo.MUNDOS.length} mundos conectados${c.plan ? ' · vista del plan ' + escH((PLANES[c.plan] || {}).nombre || c.plan) : ''}`; })()}</div>
        <div class="em-btns"><button class="btn solid small" data-enter="${e.id}">${e.id === act.id ? 'Seguir con la empresa de ejemplo' : 'Ver la empresa de ejemplo'}</button><button class="btn ghost small" data-ficha="${e.id}">Ficha y conexiones</button>${window.Atalaya && window.Atalaya.paseo ? '<button class="btn ghost small" data-paseo>Paseo virtual</button>' : ''}</div>
      </div>`;
    let cuerpo;
    if (grupo) {
      // Grupos: las sociedades del grupo en su árbol y, aparte, las empresas cliente (fuera del grupo, en la cartera)
      const socs = lista.filter((e) => e.rol !== 'cliente'), clis = lista.filter((e) => e.rol === 'cliente');
      const hold = socs.filter((e) => e.rol === 'holding');
      const sueltas = socs.filter((e) => e.rol !== 'holding' && !hold.some((h) => h.id === e.matriz));
      cuerpo = hold.map((h, i) => {
        const hijos = socs.filter((e) => e.rol !== 'holding' && (e.matriz === h.id || (i === 0 && sueltas.includes(e))));
        return `<div class="em-arbol"><div class="em-raiz">${card(h)}</div>${hijos.length ? `<div class="em-hijos">${hijos.map(card).join('')}</div>` : ''}</div>`;
      }).join('') + (hold.length ? '' : `<div class="em-grid">${socs.map(card).join('')}</div>`) + `<div class="em-grid">${nueva}</div>`
        + `<div class="em-clientes"><div class="eyebrow" style="margin-top:14px">Empresas cliente</div><p class="small muted" style="margin:2px 0 8px">Empresas que acompaña y que no son del grupo: cada una con su ficha, sus datos y su mapa societario. No entran en el consolidado.</p><div class="em-grid">${clis.map(card).join('')}<button class="em-card em-new" data-newcli><b>+</b><span>Dar de alta una empresa cliente</span><small>${clis.length} en la cartera</small></button></div></div>`;
    } else { const suya = P.empresas.propia && plan.clientes ? lista.find((e) => e.id === 'principal') : null; cuerpo = suya ? `<div class="em-grid">${lista.filter((e) => e !== suya).map(card).join('')}${nueva}</div><div class="em-clientes"><div class="eyebrow" style="margin-top:14px">Su empresa</div><p class="small muted" style="margin:2px 0 8px">No es un cliente: no entra en la cartera ni cuenta en su plan.</p><div class="em-grid">${card(suya)}</div></div>` : `<div class="em-grid">${lista.map(card).join('')}${nueva}</div>`; }
    const titulo = grupo ? 'Mapa del grupo' : lim > 1 ? 'Sus empresas cliente' : 'Su empresa';
    const lede = grupo ? 'Cada sociedad con su ficha: la holding arriba y sus filiales debajo, con el porcentaje que tiene. Elija con cuál quiere trabajar.' : lim > 1 ? 'Cada empresa cliente con su ficha y sus datos separados. Elija con cuál quiere trabajar o dé de alta una nueva.' : 'Revise la ficha de su empresa: el nombre, la forma jurídica, el año de constitución y los socios aparecen en todo Atalaya y en los informes.';
    host.innerHTML = `<div class="em-head"><div><div class="eyebrow">${opts.paso ? 'Paso 1 · ' : ''}${titulo}</div><p class="small muted" style="margin:4px 0 0">${lede}</p></div>${opts.cerrar ? '<button class="btn ghost small" data-cerrar>Ir a los mundos →</button>' : ''}</div>${cuerpo}${modelo ? `<div class="em-modelo-wrap"><div class="eyebrow">Empresa de prueba</div><p class="small muted" style="margin:2px 0 8px">Para ver qué hace cada mundo con una empresa completa, sin tocar las suyas. Desde su ficha elige qué mundos se conectan y con qué plan se enseña.</p><div class="em-grid">${cardModelo(modelo)}</div></div>` : ''}
      ${lim === 1 ? '<div class="row small" style="margin:0"><span class="muted">¿Trabaja con varias empresas?</span><button class="btn ghost small" data-planes="consultora">Pasar a Consultora (empresas cliente)</button><button class="btn ghost small" data-planes="grupos">Pasar a Grupos (holding y filiales)</button></div>' : ''}`;
    host.querySelectorAll('[data-planes]').forEach((b) => b.onclick = () => P.panelPlanes({ destacar: b.dataset.planes, motivo: 'Al cambiar, el mapa le dejará dar de alta más empresas al momento.' }));
    const redraw = () => P.mapaEmpresas(host, opts);
    host.querySelectorAll('[data-enter]').forEach((b) => b.onclick = () => { const id = b.dataset.enter; if (opts.onEnter) opts.onEnter(id); else P.empresas.cambiar(id); });
    host.querySelectorAll('[data-socs]').forEach((b) => (b.onclick = () => P.sociedadesCliente(b.dataset.socs)));
    host.querySelectorAll('[data-ficha]').forEach((b) => b.onclick = async () => { const r = await P.fichaEmpresa(listaT.find((x) => x.id === b.dataset.ficha)); if (r) redraw(); });
    host.querySelectorAll('[data-paseo]').forEach((b) => b.onclick = () => { if (opts.onPaseo) opts.onPaseo(); else if (window.Atalaya.paseo) window.Atalaya.paseo.iniciar(); });
    host.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { const e = lista.find((x) => x.id === b.dataset.del); if (!(await P.borrarEmpresaSeguro(e))) return; if (e.id === act.id) location.reload(); else redraw(); });
    const nb = host.querySelector('[data-new]'); if (nb) nb.onclick = async () => { const r = await P.fichaEmpresa(null, { nuevo: true }); if (r) redraw(); };
    const nc = host.querySelector('[data-newcli]'); if (nc) nc.onclick = async () => { const r = await P.fichaEmpresa(null, { nuevo: true, rol: 'cliente' }); if (r) redraw(); };
    const cb = host.querySelector('[data-cerrar]'); if (cb && opts.onCerrar) cb.onclick = opts.onCerrar;
  };

  /* ---------- Navegación común: una sola lista de mundos ----------
     La usan la barra superior de cada página (botón «Mundos»; en el móvil, el menú con la cuenta) y el puesto de mando.
     f: permiso del plan (P.puede); si el plan no lo incluye, el mundo se ve y al pulsarlo se ofrecen los planes. */
  /* Versión nueva publicada con la pestaña abierta: se avisa y se ofrece actualizar. No se recarga sola (podría haber algo a
     medio escribir). Se mira cada diez minutos y al volver a la pestaña */
  let ultVer = 0;
  const mirarVersion = async () => {
    if (P.mode !== 'server' || document.hidden || !(P.serverInfo && P.serverInfo.codigo) || Date.now() - ultVer < 60000) return; ultVer = Date.now();
    try { const r = await fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' }), j = r.ok ? await r.json() : null; if (j && j.codigo && j.codigo !== P.serverInfo.codigo) banda('<b>Hay una versión nueva de Atalaya.</b> Esta pestaña sigue con la anterior.', { tipo: 'ok', clave: 'version:' + j.codigo, accion: { texto: 'Actualizar', fn: () => location.reload() } }); } catch (e) { /* sin conexión: se mirará después */ }
  };
  P.mirarVersion = () => { ultVer = 0; return mirarVersion(); };
  P.ready.then(() => { ultVer = Date.now(); setInterval(mirarVersion, 600000); document.addEventListener('visibilitychange', mirarVersion); addEventListener('focus', mirarVersion); });
  /* «Poner al día»: el mismo botón en todas las carpetas (js/puesta.js, que se carga al pulsarlo). Tras guardar, la página se
     recarga y aquí se dice qué se ha hecho */
  P.puesta = async (ctx, boton) => {
    if (boton) boton.disabled = true;
    try { if (!A.puesta || !A.puesta.abrir) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'js/puesta.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); await A.puesta.abrir(ctx); }
    catch (e) { console.error(e); banda('No se ha podido abrir «Poner al día». Compruebe la conexión e inténtelo de nuevo.', { tipo: 'warn', clave: 'puesta' }); }
    finally { if (boton) boton.disabled = false; }
  };
  try { const h = JSON.parse(sessionStorage.getItem('atalaya.puesta.hecha')); if (h && h.t) { sessionStorage.removeItem('atalaya.puesta.hecha'); addEventListener('load', () => banda(escH(h.t), { tipo: 'ok', clave: 'puesta', dura: 12000 })); } } catch (e) { /* sin almacenamiento */ }
  P.MUNDOS = [
    { k: 'portal', n: 'Puesto de mando', d: 'Elegir mundo y empresa', href: 'portal.html', c: '#c9f24d' },
    { k: 'sim', n: 'Simulador de inversión', d: 'Decidir una inversión', href: 'app.html', c: '#d4ae64' },
    { k: 'est', n: 'Sistema estratégico', d: 'Gobernar el día a día', href: 'estrategia.html', f: 'estrategia', plan: 'profesional', c: '#3987e5' },
    { k: 'per', n: 'Personas y equipos', d: 'Perfiles, puestos y equipos', href: 'personas.html', f: 'personas', plan: 'consultora', c: '#ab7bff' },
    { k: 'iv', n: 'Auditoría integral', d: 'Diagnóstico e intervención', href: 'intervencion.html', f: 'intervencion', plan: 'consultora', c: '#e86a5a' },
    { k: 'mesa', n: 'Mesa de trabajo', d: 'Hoy, prioridades y agenda', href: 'mesa.html', c: '#199e70' },
    { k: 'mapa', n: 'Mapa societario', d: 'Socios, escrituras y actas', href: 'mapa.html', f: 'mapa', plan: 'consultora', c: '#e8c547' },
    { k: 'tablero', n: 'Tablero general', d: 'Toda la empresa de un vistazo', href: 'tablero.html', c: '#9ba4ba' },
    { k: 'libro', n: 'Libro corporativo', d: 'Los informes en un libro', href: 'libro.html', c: '#ecd6a6' },
    { k: 'grupo', n: 'Grupo empresarial', d: 'Consolidado y sociedades', href: 'grupo.html', grupo: true, c: '#86b4ff' },
    { k: 'rumbo', n: 'Rumbo', d: 'Hacia dónde va la empresa', href: 'rumbo.html', c: '#5fd3bc' }
  ];
  const MOTIVO_PLAN = {
    est: 'El sistema estratégico está incluido desde el plan Profesional. Su plan incluye el simulador de inversión.',
    per: 'Personas y equipos (perfiles, equipos, liderazgo y tablillas) está incluido en los planes Consultora y Grupos.',
    iv: 'La auditoría integral (primera sesión como un triaje, auditoría por áreas y plan de intervención) está incluida en los planes Consultora y Grupos.',
    mapa: 'El Mapa societario (socios, escrituras leídas con IA, riesgos, cuentas y actas) está incluido desde el plan Consultora, también en Grupos.'
  };
  // Mundos de la cuenta: el grupo empresarial solo en planes con varias empresas (en Consultora se llama cartera de clientes)
  P.mundos = (u) => {
    u = u || P.user; const pl = PLANES[(u && u.plan) || 'profesional'] || PLANES.profesional;
    // Plan Mapa societario: solo su mundo (no se ofrecen mundos que no puede abrir)
    if (pl.soloMapa) return P.MUNDOS.filter((m) => m.k === 'mapa').map((m) => Object.assign({}, m, { lock: false }));
    return P.MUNDOS.filter((m) => !m.grupo || P.esGrupo(u)).map((m) => Object.assign({}, m, m.grupo && !pl.grupo ? { n: 'Cartera de clientes', d: 'Empresas cliente de un vistazo' } : {}, { lock: !!(m.f && u && !P.puede(m.f)) }));
  };
  P.mundoActual = () => { const f = (location.pathname.split('/').pop() || 'index.html').toLowerCase(); const m = P.MUNDOS.find((x) => x.href === f); return m ? m.k : null; };
  P.abrirMundo = (k) => {
    const m = P.MUNDOS.find((x) => x.k === k); if (!m) return;
    if (P.soloMapa() && k !== 'mapa') { P.avisoSoloMapa(m.n); return; }
    if (m.f && P.user && !P.puede(m.f)) { P.bloqueo(k); return; }
    location.href = m.href;
  };
  /* ---------- Aviso de bloqueo por plan: uno solo para todas las páginas y para los planetas ----------
     P.bloqueo(k, host): con host, ocupa esa zona de la página; sin host, sale en una ventana. Siempre con «Ver planes» y «Volver». */
  const BLOQUEO = {
    est: { d: 'El sistema estratégico añade veintidós módulos de diagnóstico en cinco áreas (cuadro de mando, flujo del dinero, cobros, márgenes, compras, personas, valoración, evolución…), la zona de origen de datos y los informes 360.' },
    per: { d: 'Perfiles de comportamiento (DISC), mapa de aportaciones al equipo y eneagrama; puestos y encaje persona-puesto; organigrama, relevos y mapa de talento; equipos equilibrados, liderazgo a medida y tablillas de entrenamiento, con informes para presentar a la empresa.' },
    mapa: { d: 'Quién es dueño de qué, sacado de las escrituras: socios y participaciones, administradores, riesgos con la página exacta de la escritura, cuentas, inmuebles, actas con firma digital e informes para la asesoría. Puede verlo con datos ficticios en la empresa modelo.' },
    iv: { d: 'La herramienta del consultor para entrar en una empresa: la primera sesión como un triaje (constantes, escucha y síntomas), la hoja de ruta de la auditoría integral y el plan de intervención completo con sus sesiones.' },
    grupo: { n: 'Cartera de clientes', plan: 'consultora', d: 'Con Consultora lleva hasta quince empresas cliente por separado y las ve juntas en la cartera de clientes. Con Grupos, el grupo empresarial reúne las sociedades de un grupo con su consolidado, la comparativa y los objetivos de la holding en cascada; ese plan se prepara a medida con nuestro equipo.', contacto: true }
  };
  P.bloqueo = function (k, host) {
    const m = P.MUNDOS.find((x) => x.k === k) || {}, b = BLOQUEO[k] || {}, pk = b.plan || m.plan || 'consultora';
    const desde = pk === 'profesional', nombre = b.n || m.n || 'Este mundo', u = P.user || {};
    const planN = PLANES[u.plan] ? PLANES[u.plan].nombre : '';
    const html = `<div class="eyebrow">${escH(nombre)}</div>
      <h2 id="bqT">${desde ? 'Disponible desde el plan' : pk === 'consultora' && k !== 'grupo' ? 'Disponible en los planes' : 'Disponible en el plan'} <em>${escH(PLANES[pk].nombre)}</em>${pk === 'consultora' && k !== 'grupo' ? ' y <em>Grupos</em>' : ''}</h2>
      <p>${escH(b.d || '')}</p>
      <p class="small muted">${planN ? `Su plan actual es ${escH(planN)}. ` : ''}Si ya tiene datos aquí, se conservan: vuelven a estar disponibles al cambiar de plan.</p>
      <div class="row"><button type="button" class="btn solid" data-bq="planes">Ver planes</button>${b.contacto ? '<button type="button" class="btn" data-bq="contacto">Contactar con nuestro equipo</button>' : ''}<button type="button" class="btn ghost" data-bq="volver">Volver</button></div>`;
    let caja, cerrar;
    if (host) {
      host.innerHTML = `<div class="glass pad stack bq-card" role="region" aria-labelledby="bqT">${html}</div>`;
      caja = host.firstElementChild;
      // Página bloqueada: fuera lo que no tiene uso aquí (botón «Mapa», nota y pestañas vacías); ver css/atalaya.css
      document.body.classList.add('bq-pagina');
      // Volver: a la página anterior de Atalaya o, si se entró directamente, al puesto de mando
      cerrar = () => { let mismo = false; try { mismo = !!document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1; } catch (e) { /* sin referencia */ } if (mismo) history.back(); else location.href = 'portal.html'; };
    } else {
      document.querySelectorAll('.bq-back').forEach((x) => x.remove());
      const back = document.createElement('div'); back.className = 'ef-back bq-back';
      back.innerHTML = `<div class="ef-card glass stack bq-card" role="dialog" aria-modal="true" aria-labelledby="bqT"><button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>${html}</div>`;
      document.body.appendChild(back); caja = back.firstElementChild;
      const onKey = (e) => { if (e.key === 'Escape') cerrar(); };
      cerrar = () => { back.remove(); removeEventListener('keydown', onKey); };
      addEventListener('keydown', onKey);
      back.addEventListener('click', (e) => { if (e.target === back) cerrar(); });
      caja.querySelector('.ef-x').onclick = cerrar;
      setTimeout(() => { const f = caja.querySelector('[data-bq="planes"]'); if (f) f.focus(); }, 30);
    }
    caja.querySelector('[data-bq="planes"]').onclick = () => { if (!host) cerrar(); P.panelPlanes({ destacar: pk, motivo: MOTIVO_PLAN[k] || '' }); };
    const cb = caja.querySelector('[data-bq="contacto"]'); if (cb) cb.onclick = () => { if (!host) cerrar(); P.formContacto({ plan: 'grupos', origen: 'bloqueo-' + k }); };
    caja.querySelector('[data-bq="volver"]').onclick = cerrar;
    return caja;
  };
  /* Plan Mapa societario: aviso breve cuando se intenta abrir otro mundo (desde el menú, la guía o la dirección, que
     devuelve al mapa). Ofrece los planes completos; el mapa y sus datos se conservan al cambiar. */
  P.avisoSoloMapa = function (nombre) {
    document.querySelectorAll('.sm-back').forEach((x) => x.remove());
    const back = document.createElement('div'); back.className = 'ef-back bq-back sm-back';
    back.innerHTML = `<div class="ef-card glass stack bq-card" role="dialog" aria-modal="true" aria-labelledby="smT"><button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button>
      <div class="eyebrow">${escH(nombre || 'Otro mundo de Atalaya 360°')}</div>
      <h2 id="smT">No está incluido en su plan <em>Mapa societario</em></h2>
      <p>Su plan abre el Mapa societario de su grupo. El resto de Atalaya 360° (simulador de inversión, sistema estratégico, mesa de trabajo, tablero general, libro corporativo, personas y equipos y auditoría integral) está en los planes Profesional, Consultora y Grupos (el mapa societario se conserva en Consultora y Grupos).</p>
      <p class="small muted">Si pasa a Consultora o a Grupos, su mapa societario se conserva tal como está y se suman los demás mundos. Profesional no incluye el mapa.</p>
      <div class="row"><button type="button" class="btn solid" data-sm="planes">Ver los planes de Atalaya 360°</button><button type="button" class="btn ghost" data-sm="seguir">Seguir en el mapa</button></div></div>`;
    const cerrar = () => { back.remove(); removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    addEventListener('keydown', tecla);
    back.addEventListener('click', (e) => { if (e.target === back) cerrar(); });
    back.querySelector('.ef-x').onclick = cerrar;
    back.querySelector('[data-sm="seguir"]').onclick = cerrar;
    back.querySelector('[data-sm="planes"]').onclick = () => { cerrar(); P.panelPlanes(); };
    document.body.appendChild(back);
    setTimeout(() => { const b = back.querySelector('[data-sm="planes"]'); if (b) b.focus(); }, 30);
    return back;
  };
  // Pantalla táctil sin ratón: los textos dicen «toque» en lugar de «pase por encima» o «pulse»
  P.tactil = () => { try { return matchMedia('(hover: none) and (pointer: coarse)').matches; } catch (e) { return false; } };
  P.verbo = (mayus) => (P.tactil() ? (mayus ? 'Toque' : 'toque') : (mayus ? 'Pulse' : 'pulse'));
  const listaMundos = (cls) => {
    const act = P.mundoActual();
    return P.mundos().map((m) => `<a class="${cls}" href="${m.href}" data-mundo="${m.k}"${m.k === act ? ' aria-current="page"' : ''}${m.lock ? ' data-lock="1"' : ''}><i style="background:${m.c}" aria-hidden="true"></i><span><b>${escH(m.n)}</b><small>${m.lock ? `Incluido en el plan ${escH(PLANES[m.plan].nombre)}` : escH(m.d)}</small></span></a>`).join('');
  };
  const atarMundos = (host, alCerrar) => host.querySelectorAll('[data-mundo]').forEach((a) => a.addEventListener('click', (e) => {
    if (a.getAttribute('aria-current') === 'page') { e.preventDefault(); alCerrar && alCerrar(); return; }
    if (a.dataset.lock && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); alCerrar && alCerrar(); P.abrirMundo(a.dataset.mundo); }
  }));
  const MOVIL = '(max-width: 560px)';
  const esMovil = () => { try { return matchMedia(MOVIL).matches; } catch (e) { return false; } };
  /* Barra común: tras la marca, el botón «Mundos» con su lista. En el móvil (≤ 560 px) ese mismo botón es el menú:
     abre la lista de mundos y la cuenta en una hoja que ocupa el ancho de la pantalla. Esc o pulsar fuera la cierran. */
  /* Buscador común (js/buscador.js con el catálogo de js/catalogo.js): botón «Buscar» en la barra, Ctrl K y «/».
     Las páginas que no cargan esos archivos los reciben aquí la primera vez que se monta la barra. */
  function cargarBuscador(bar) {
    if (A.buscador) { A.buscador.montar(bar); return; }
    if (bar._bs) return; bar._bs = true;
    const poner = (src, cb) => { const s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = () => { /* sin buscador */ }; document.head.appendChild(s); };
    const fin = () => { if (A.buscador) A.buscador.montar(bar); };
    if (A.catalogo) poner('js/buscador.js', fin); else poner('js/catalogo.js', () => poner('js/buscador.js', fin));
  }
  function montarBarra(el) {
    const bar = el.closest('.topbar, .pt-top'); if (!bar) return;
    bar.classList.add('barra-comun');
    cargarBuscador(bar);
    let w = bar.querySelector('.bm-wrap');
    if (!w) {
      w = document.createElement('div'); w.className = 'bm-wrap';
      // El botón dice en qué mundo se está (la marca ya no lo repite) y abre la lista para cambiar
      const aqui = P.MUNDOS.find((m) => m.k === P.mundoActual()), nAqui = aqui && aqui.k !== 'portal' ? (aqui.grupo ? (P.mundos().find((m) => m.k === 'grupo') || {}).n || (bar.querySelector('.brand span') || {}).textContent || aqui.n : aqui.n) : '';
      w.innerHTML = `<button class="bm-btn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="bmLista" aria-label="${nAqui ? 'Mundos · está en ' + escH(nAqui) : 'Mundos'}"><i class="bm-ico" aria-hidden="true"><b></b><b></b><b></b></i><span class="bm-t">${escH(nAqui || 'Mundos')}</span><span class="bm-tm">Menú</span><span class="bm-car" aria-hidden="true">▾</span></button>
        <nav class="bm-lista glass" id="bmLista" aria-label="Mundos de Atalaya" hidden></nav>`;
      const br = bar.querySelector('.brand'); if (br) br.after(w); else bar.prepend(w);
      const btn = w.querySelector('.bm-btn'), lista = w.querySelector('.bm-lista');
      const cerrar = (foco) => { if (lista.hidden) return; lista.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (foco) btn.focus(); };
      w._cerrar = cerrar;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        // En el móvil el botón abre el menú de la cuenta, que lleva los mundos arriba
        if (esMovil()) { const acc = bar.querySelector('.acc-btn'); if (acc) { acc.click(); btn.setAttribute('aria-expanded', acc.getAttribute('aria-expanded')); const mm = bar.querySelector('.acc-menu'); if (mm && !mm.hidden && e.detail === 0) { const f = mm.querySelector('a, button'); if (f) f.focus(); } return; } }
        const abrir = lista.hidden;
        if (abrir) { lista.innerHTML = `<div class="bm-h">Ir a</div>${listaMundos('bm-it')}`; atarMundos(lista, () => cerrar()); }
        lista.hidden = !abrir; btn.setAttribute('aria-expanded', String(abrir));
        // Con el teclado (detail 0) el foco pasa al primer mundo
        if (abrir && e.detail === 0) { const f = lista.querySelector('a'); if (f) f.focus(); }
      });
      w.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const mm = bar.querySelector('.acc-menu');
          if (esMovil() && mm && !mm.hidden) { mm.hidden = true; const bb = bar.querySelector('.acc-btn'); if (bb) bb.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); return; }
          cerrar(true); return;
        }
        if (lista.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
        const its = Array.from(lista.querySelectorAll('a')), i = its.indexOf(document.activeElement);
        e.preventDefault(); its[(i + (e.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length].focus();
      });
      w.addEventListener('focusout', (e) => { if (e.relatedTarget && !w.contains(e.relatedTarget)) cerrar(); });
      document.addEventListener('click', (e) => { if (!w.contains(e.target)) cerrar(); });
    }
  }

  /* Nombre de empresa que, si no cabe, se corta por el medio y deja ver el final («Cliente B… Norte SA»): en el móvil
     se distinguen así las empresas que empiezan igual. Devuelve HTML (dos trozos; el primero lleva los puntos) */
  P.nombreCortado = (n) => {
    n = String(n == null ? '' : n);
    // El final son las últimas palabras que quepan en unas diez letras («Beta SA», «Norte SA»); si no, las últimas letras
    let k = 0; if (n.length > 10) { const i = n.lastIndexOf(' ', n.length - 2); k = i > 0 && n.length - i <= 11 ? n.length - i : Math.min(9, Math.ceil(n.length * 0.4)); const j = n.lastIndexOf(' ', n.length - k - 1); if (j > 0 && n.length - j <= 11) k = n.length - j; }
    return k ? `<span class="nc-a">${escH(n.slice(0, n.length - k))}</span><span class="nc-z">${escH(n.slice(n.length - k))}</span>` : escH(n);
  };

  P.mountAccount = function (el) {
    if (!el) return;
    const u = P.user; if (!u) { el.innerHTML = ''; return; }
    montarBarra(el);
    const acc = P.accessOf(u);
    // Todo lo que escribe la persona (nombre, correo, empresa) se escapa antes de pintarlo
    const esc = escH, planN = PLANES[u.plan] ? PLANES[u.plan].nombre : esc(u.plan);
    const ini = String(u.nombre || u.email || '').split(/\s+/).map((x) => x[0] || '').slice(0, 2).join('').toUpperCase();
    el.innerHTML = `<button class="acc-btn" aria-haspopup="true" aria-expanded="false" aria-label="Su cuenta" title="${esc(u.email)}"><span>${esc(ini)}</span></button>
      <div class="acc-menu glass" hidden>
        <nav class="acc-mundos" aria-label="Mundos de Atalaya"><div class="bm-h">Ir a</div>${listaMundos('bm-it')}</nav>
        <div class="acc-head"><b>${esc(u.nombre || u.email)}</b><small>${esc(u.email)}</small><small>Plan ${planN} · ${acc.motivo === 'prueba' ? `prueba: quedan ${acc.diasPrueba} días` : 'acceso activo'}</small>${P.mode === 'local' ? '<small class="demo">Modo demostración: datos solo en este navegador</small>' : ''}${u.demo ? `<small class="demo">${esc(P.demo.TEXTO)}</small>` : ''}</div>
        ${P.soloMapa(u) ? '' : '<button data-inicio>Cómo empezar</button>'}<a href="manual.html">Manual de uso</a><a href="${P.soloMapa(u) ? 'mapa-societario.html' : 'index.html'}">${P.soloMapa(u) ? 'Página del Mapa societario' : 'Página de Atalaya'}</a>${P.soloMapa(u) ? '' : `<button data-real title="Con datos reales ningún mundo usa los datos de ejemplo: lo que no se haya subido queda a cero y se pide">${P.modelo.activa() ? 'Empresa modelo · conectar o desconectar sus mundos' : P.modoReal() ? 'Datos reales: activados · ningún dato de ejemplo' : 'Datos de ejemplo permitidos · pasar a datos reales'}</button>`}<button data-conex>Conexiones: IA, grabadora y calendario</button>${P.mode === 'server' && !u.demo ? `<button data-creditos>Uso de IA · Créditos extra: ${(Math.round((+u.creditosIA || 0) * 100) / 100).toLocaleString('es-ES')}</button>` : ''}${acc.motivo === 'prueba' && !acc.conTarjeta ? '<button data-activar>Activar el acceso</button>' : ''}<button data-exp>Descargar todos mis datos</button><button data-imp>Importar una copia</button>${u.demo ? (DEMO_VISTAS.includes(u.plan) ? DEMO_VISTAS.filter((v) => v !== u.plan).map((v) => `<button data-demovista="${v}" title="Cambiar de vista restablece los datos de la demostración">Enseñar la vista ${{ consultora: 'Consultora: cartera de clientes', grupos: 'Grupos: grupo empresarial y cartera', mapa: 'Mapa societario: el producto suelto' }[v]}</button>`).join('') : '') : `<button data-planes>Mi plan: ${planN} · cambiar</button>`}${P.mode === 'server' && u.stripeCliente && !u.demo ? '<button data-portalpago>Gestionar el pago: tarjeta y facturas</button>' : ''}${u.demo ? '' : '<button data-pw>Cambiar contraseña</button>'}${P.mode === 'server' && !u.demo ? `<button data-2fa>${u.dosPasos ? 'Verificación en dos pasos: activada · desactivar' : 'Activar la verificación en dos pasos'}</button>` : ''}<button data-logout>Cerrar sesión</button>
        <form data-pwform hidden class="stack" style="padding:8px 12px 12px"><input class="input" type="password" name="actual" placeholder="Contraseña actual" autocomplete="current-password" required><input class="input" type="password" name="nueva" placeholder="Nueva (mín. 8 caracteres)" autocomplete="new-password" minlength="8" required><button class="btn solid" type="submit">Guardar</button><small data-pwmsg></small></form>
      </div>`;
    // Selector de empresa o sociedad (planes con varias empresas, o si ya hay más de una)
    const lista = P.empresas.lista(), act = P.empresas.activa(), lim = P.limiteEmpresas(u), VG = A.vistaGrupo && A.vistaGrupo.disponible() ? A.vistaGrupo : null, todo = !!(VG && VG.activa());
    const plan = PLANES[u.plan] || PLANES.profesional, grupo = !!plan.grupo;
    // El cliente (grupo) en el que se está, y las filas del menú: en Consultora, cada cliente con sus sociedades debajo
    const VR = A.vistaGrupo, cliG = VG && VR.clienteDe(), nomG = cliG ? VG.nombreGrupo() : 'Grupo';
    const pal = ['#c9f24d', '#3987e5', '#199e70', '#d55181', '#d95926', '#9b7bff'];
    const papel = (e) => (e.modelo ? 'Empresa modelo · datos ficticios' : e.grupo ? `Sociedad${e.participacion != null ? ` · ${esc(String(e.participacion).replace('.', ','))} %` : ''}` : grupo && e.rol === 'holding' ? 'Holding · sociedad dominante' : grupo && e.rol === 'filial' ? `Filial · ${esc(e.participacion != null ? e.participacion : 100)} %` : lim === 1 || (e.id === 'principal' && plan.clientes) ? 'Su empresa' : e.id === 'principal' ? 'Principal' : 'Empresa cliente');
    const filaE = (e, o) => { o = o || {}; const id = o.id || e.id, i = Math.max(0, lista.findIndex((x) => x.id === e.id)), n = o.n || VR && e.grupo && VR.nombre(e) || e.nombre; return `<div class="emp-it ${id === act.id ? 'on' : ''}${o.cls ? ' ' + o.cls : ''}"><button data-emp="${esc(id)}"><i style="background:${pal[i % pal.length]}"></i><span><b>${esc(n)}</b><small>${o.s || papel(e)}</small></span></button>${o.fijo ? '' : `${e.id !== 'principal' && !e.modelo ? `<button class="icon-btn" data-empdel="${esc(e.id)}" title="Borrar" aria-label="Borrar ${esc(n)}">×</button>` : ''}<button class="icon-btn" data-empren="${esc(e.id)}" title="Ficha de la empresa" aria-label="Ficha de ${esc(n)}">✎</button>`}</div>`; };
    const filasDe = (e) => { const h = P.empresas.delCliente(e.id); if (!h.length || !VR) return filaE(e); return filaE(e, { id: VR.vistaDe(e.id), s: `Grupo · ${h.length + 1} sociedades`, cls: 'emp-gr' }) + (cliG === e.id ? filaE(e, { n: e.sociedadNombre || 'Común del grupo', s: 'Cabecera', cls: 'emp-soc', fijo: true }) + h.map((x) => filaE(x, { cls: 'emp-soc' })).join('') + `<button type="button" class="emp-group emp-socs" data-socs="${esc(e.id)}">Añadir o borrar sociedades de ${esc(e.nombre)}</button>` : ''); };
    const sueltasL = lista.filter((e) => !P.esSociedadDe(e, lista)), ordenL = cliG ? sueltasL.filter((e) => e.id === cliG).concat(sueltasL.filter((e) => e.id !== cliG)) : sueltasL;
    if (act && lim === 1 && lista.length <= 1) {
      const sel = document.createElement('div'); sel.className = 'emp';
      sel.innerHTML = `<button class="emp-btn" title="Ficha de la empresa"><i style="background:#c9f24d"></i><span class="nc">${P.nombreCortado(act.nombre === 'Mi empresa' ? 'Ficha de mi empresa' : act.nombre)}</span><b>✎</b></button>`;
      el.prepend(sel);
      sel.querySelector('.emp-btn').onclick = async (e) => { e.stopPropagation(); const r = await P.fichaEmpresa(act); if (r) P.mountAccount(el); };
    }
    if (act && (lim > 1 || lista.length > 1)) {
      const sel = document.createElement('div'); sel.className = 'emp';
      sel.innerHTML = `<button class="emp-btn" aria-haspopup="true" title="${esc(act.nombre)} · cambiar de ${grupo ? 'sociedad' : 'empresa'}" aria-label="${esc(act.nombre)} · cambiar de ${grupo ? 'sociedad' : 'empresa'}"><i style="background:${todo ? 'var(--muted)' : pal[Math.max(0, lista.findIndex((e) => e.id === act.id)) % pal.length]}"></i><span class="nc">${todo ? 'Sociedad' : P.nombreCortado(VG ? (cliG === act.id ? act.sociedadNombre || 'Común del grupo' : VG.nombre(act)) : act.nombre)}</span><b>▾</b></button>
        <div class="emp-menu glass" hidden>
          <div class="acc-head"><b>${grupo ? 'Sociedades del grupo' : lim > 1 ? 'Empresas cliente' : 'Su empresa'}</b><small>${lim > 1 ? `${P.empresas.cuentan()}${isFinite(lim) ? ' de ' + lim : ''}${grupo ? ' · plan a medida' : ''} · más ${PLANES[u.plan] && PLANES[u.plan].clientes ? 'su empresa y ' : ''}la empresa modelo` : 'Y la empresa modelo, para probar sin tocar la suya'}</small></div>
          <div class="emp-list">${VG && !cliG ? `<div class="emp-it ${todo ? 'on' : ''}"><button data-emp="${VG.ID}"><i style="background:var(--muted)"></i><span><b>Todo el grupo</b><small>${VG.sociedades().length} sociedades juntas, sin operaciones internas</small></span></button></div>` : ''}${ordenL.map(filasDe).join('')}</div>
          <a class="emp-group" href="portal.html#empresas">Mapa de ${grupo ? 'sociedades' : 'empresas'} y fichas →</a>
          ${lim === 1 ? '' : P.empresas.cuentan() < lim ? `<form class="emp-new stack" data-empnew><input class="input" name="nombre" placeholder="Nombre de la ${grupo ? 'sociedad' : 'empresa'}" required>${grupo ? '<div class="row"><select class="input" name="rol"><option value="filial">Filial</option><option value="holding">Holding</option><option value="cliente">Empresa cliente</option></select><input class="input" name="participacion" type="number" min="0" max="100" value="100" title="% de participación" style="width:90px"></div>' : ''}<button class="btn solid" type="submit">Añadir ${grupo ? 'sociedad' : 'empresa'}</button><small class="muted" data-empmsg></small></form>` : `<p class="small muted" style="padding:8px 12px">Ha llegado al máximo de su plan.</p>`}
          ${P.esGrupo(u) ? `<a class="emp-group" href="grupo.html">${grupo ? 'Grupo empresarial →' : 'Cartera de clientes →'}</a>` : ''}${cliG ? `<a class="emp-group" href="grupo.html?vista=grupo">${esc(nomG)}: cifras del grupo →</a>` : ''}${grupo && P.puede('cartera', u, true) ? '<a class="emp-group" href="grupo.html?vista=cartera">Cartera de clientes →</a>' : ''}
        </div>`;
      el.prepend(sel);
      // Grupo | Sociedad: a la vista en todos los mundos, sin perder la pestaña abierta
      if (VG) {
        sel.classList.add('emp-vg'); const g = document.createElement('button'); g.type = 'button'; g.className = 'vg-btn'; g.innerHTML = cliG ? P.nombreCortado(nomG) : 'Grupo'; g.title = cliG ? `Ver todo ${nomG} junto` : 'Ver todo el grupo junto'; g.setAttribute('aria-pressed', String(todo));
        g.onclick = (e) => { e.stopPropagation(); if (!todo) P.empresas.cambiar(VG.ID); }; sel.prepend(g);
      }
      const eb = sel.querySelector('.emp-btn'), em = sel.querySelector('.emp-menu');
      eb.onclick = (e) => { e.stopPropagation(); em.hidden = !em.hidden; };
      em.addEventListener('click', (e) => e.stopPropagation());
      document.addEventListener('click', () => { em.hidden = true; });
      sel.querySelectorAll('[data-emp]').forEach((x) => x.onclick = () => { if (x.dataset.emp !== act.id) P.empresas.cambiar(x.dataset.emp); });
      sel.querySelectorAll('[data-socs]').forEach((x) => (x.onclick = () => { em.hidden = true; P.sociedadesCliente(x.dataset.socs); }));
      sel.querySelectorAll('[data-empren]').forEach((x) => x.onclick = async () => { em.hidden = true; const e = lista.find((y) => y.id === x.dataset.empren); const r = await P.fichaEmpresa(e); if (r) P.mountAccount(el); });
      sel.querySelectorAll('[data-empdel]').forEach((x) => x.onclick = async () => { const e = lista.find((y) => y.id === x.dataset.empdel); em.hidden = true; if (!(await P.borrarEmpresaSeguro(e))) return; if (e.id === act.id) location.reload(); else P.mountAccount(el); });
      const nf = sel.querySelector('[data-empnew]');
      if (nf) nf.onsubmit = async (e) => { e.preventDefault(); try { const ne = await P.empresas.crear(Object.assign({ nombre: nf.nombre.value, rol: nf.rol ? nf.rol.value : undefined, participacion: nf.participacion ? nf.participacion.value : undefined }, lim > 1 ? { datosReales: true, datosRealesDesde: new Date().toISOString().slice(0, 10), datosRealesTs: new Date().toISOString(), datosRealesOrigen: 'ficha' } : {})); P.empresas.cambiar(ne.id); } catch (x) { nf.querySelector('[data-empmsg]').textContent = x.message; } };
    }
    const b = el.querySelector('.acc-btn'), m = el.querySelector('.acc-menu');
    const bmb = () => { const bar = el.closest('.barra-comun'); return bar && bar.querySelector('.bm-btn'); };
    const ponerMenu = (abierto) => { m.hidden = !abierto; b.setAttribute('aria-expanded', String(abierto)); const x = bmb(); if (x && esMovil()) x.setAttribute('aria-expanded', String(abierto)); };
    b.onclick = (e) => {
      e.stopPropagation(); const w = el.closest('.barra-comun'), bw = w && w.querySelector('.bm-wrap'); if (bw && bw._cerrar) bw._cerrar();
      ponerMenu(m.hidden);
      // Abierto con el teclado: el foco entra en la lista
      if (!m.hidden && e.isTrusted && e.detail === 0) { const f = m.querySelector('a, button'); if (f) f.focus(); }
    };
    atarMundos(m, () => ponerMenu(false));
    if (!el._cerrarMenu) {
      // Una sola vez por cabecera, aunque la cuenta se vuelva a pintar
      el._cerrarMenu = true;
      document.addEventListener('click', (e) => { const mm = el.querySelector('.acc-menu'); if (mm && !el.contains(e.target)) { mm.hidden = true; const bb = el.querySelector('.acc-btn'); if (bb) bb.setAttribute('aria-expanded', 'false'); const x = bmb(); if (x && esMovil()) x.setAttribute('aria-expanded', 'false'); } });
      el.addEventListener('keydown', (e) => {
        const mm = el.querySelector('.acc-menu'); if (e.key !== 'Escape' || !mm || mm.hidden) return;
        mm.hidden = true; const bb = el.querySelector('.acc-btn'); if (bb) bb.setAttribute('aria-expanded', 'false');
        const x = bmb(); if (x && esMovil()) { x.setAttribute('aria-expanded', 'false'); x.focus(); } else if (bb) bb.focus();
      });
    }
    el.querySelector('[data-logout]').onclick = P.logout;
    const bini = el.querySelector('[data-inicio]'); if (bini) bini.onclick = () => { m.hidden = true; P.primerAcceso.tarjeta(); };
    const bpl = el.querySelector('[data-planes]'); if (bpl) bpl.onclick = () => { m.hidden = true; P.panelPlanes(); };
    el.querySelectorAll('[data-demovista]').forEach((dv) => dv.onclick = async (ev) => {
      ev.stopPropagation(); const otra = dv.dataset.demovista;
      if (!dv.dataset.ok) { dv.dataset.ok = '1'; dv.textContent = `Pulse otra vez: la demostración vuelve a sus datos de partida con la vista ${PLANES[otra].nombre}`; return; }
      dv.disabled = true;
      try { await P.demo.vista(otra); location.href = otra === 'mapa' ? 'mapa.html' : 'grupo.html'; } catch (x) { dv.disabled = false; P.toast(x.message, 6000); }
    });
    el.querySelector('[data-exp]').onclick = () => { m.hidden = true; P.descargarDatos(); };
    el.querySelector('[data-imp]').onclick = () => { m.hidden = true; P.importarDatos(); };
    const ab = el.querySelector('[data-activar]'); if (ab) ab.onclick = () => { m.hidden = true; P.activarAhora(); };
    P.avisoPrueba();
    P.demo.aviso();
    const breal = el.querySelector('[data-real]'); if (breal) breal.onclick = async (ev) => {
      ev.stopPropagation(); const b = ev.currentTarget, on = P.modoReal();
      // La empresa modelo se conecta y desconecta desde su ficha
      if (P.modelo.activa()) { m.hidden = true; P.fichaModelo(P.empresas.activa()); return; }
      if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = on ? 'Pulse otra vez para volver a permitir datos ficticios (lo real se conserva)' : 'Pulse otra vez para pasar a datos reales (los mundos sin trabajar se ponen a cero)'; return; }
      m.hidden = true; b.disabled = true;
      if (on) await P.desactivarModoReal(); else await P.activarModoReal('cuenta');
      location.reload();
    };
    const bcr = el.querySelector('[data-creditos]'); if (bcr) bcr.onclick = () => { m.hidden = true; P.dialogoCreditos(); };
    // Enlace «…#creditos» (el que dan los avisos de límite de IA) y vuelta de la compra de créditos (?creditos=ok): una vez por página
    // (se mira la dirección con la que se cargó la página: algunas páginas cambian el «#» al arrancar)
    if (P.mode === 'server' && !u.demo && !P._creditosHash && (CREDITOS_AL_CARGAR.hash || CREDITOS_AL_CARGAR.ok)) {
      P._creditosHash = true;
      const ok = CREDITOS_AL_CARGAR.ok;
      if (ok) { try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]creditos=ok/, '').replace(/^&/, '?') + (location.hash === '#creditos' ? '' : location.hash)); } catch (x) { /* nada */ } }
      setTimeout(() => P.dialogoCreditos({ compraOk: ok }), 300);
    }
    el.querySelector('[data-conex]').onclick = () => { m.hidden = true; const go = () => A.conexiones.abrir('claude'); if (A.conexiones) return go(); const sc = document.createElement('script'); sc.src = 'js/conexiones.js'; sc.onload = go; document.head.appendChild(sc); };
    const pf = el.querySelector('[data-pwform]');
    const bpw = el.querySelector('[data-pw]'); if (bpw) bpw.onclick = (e) => { e.stopPropagation(); pf.hidden = !pf.hidden; };
    const pp = el.querySelector('[data-portalpago]'); if (pp) pp.onclick = async () => { pp.disabled = true; try { location.href = await P.portalPago(); } catch (x) { pp.disabled = false; P.toast(x.message, 6000); } };
    const d2 = el.querySelector('[data-2fa]'); if (d2) d2.onclick = () => { m.hidden = true; P.dosPasos(() => P.mountAccount(el)); };
    pf.onsubmit = async (e) => {
      e.preventDefault(); const msg = pf.querySelector('[data-pwmsg]');
      try { await P.changePassword(pf.actual.value, pf.nueva.value); msg.textContent = 'Contraseña cambiada.'; msg.style.color = 'var(--go)'; pf.reset(); } catch (x) { msg.textContent = x.message; msg.style.color = 'var(--stop)'; }
    };
  };

  /* ---------- Fondo animado compartido ----------
     Con una ventana encima (o la pestaña oculta) los fondos animados no se redibujan: bajo los paneles con desenfoque
     cada fotograma obliga a recalcularlo y el contenido de la ventana tarda en pintarse. */
  A.pausaFondo = () => document.hidden || !!document.querySelector('.modal-back, .ef-back, .ruta-map:not([hidden]), #report:not([hidden]), .ml-panel');
  A.sky = function () {
    const cv = document.getElementById('sky'); if (!cv) return;
    const g = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W, H;
    const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.1 + 0.2, a: Math.random() * 0.5 + 0.15 }));
    const size = () => { const dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const draw = (t) => {
      g.clearRect(0, 0, W, H);
      const sy = scrollY * 0.18;
      stars.forEach((s) => { g.fillStyle = `rgba(245,243,238,${s.a})`; g.beginPath(); g.arc(s.x * W, ((s.y * H * 1.6 - sy * 0.5) % H + H) % H, s.r, 0, 6.283); g.fill(); });
      for (let k = 0; k < 16; k++) {
        const base = H * 0.25 + k * (H * 0.06) - (sy % (H * 0.06));
        g.beginPath();
        for (let x = 0; x <= W; x += 14) {
          const y = base + Math.sin(x * 0.0042 + k * 0.6 + t * 0.00012) * 26 + Math.sin(x * 0.011 - k * 0.35 + t * 0.00008) * 9 + Math.cos((x + sy * 2) * 0.0019 + k) * 30;
          x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.strokeStyle = `rgba(160,168,180,${0.03 + (k % 4 === 0 ? 0.035 : 0)})`;
        g.lineWidth = k % 4 === 0 ? 1.1 : 0.7;
        g.stroke();
      }
    };
    size(); addEventListener('resize', size);
    if (reduce) { draw(0); addEventListener('scroll', () => draw(0), { passive: true }); }
    else { const loop = (t) => { if (!A.pausaFondo()) draw(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  };
})();
