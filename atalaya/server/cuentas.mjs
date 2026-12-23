/* Atalaya 360° · Cuenta con roles (fase 1)
 *
 * Una cuenta (la del titular: «propietario») tiene las empresas. Otras personas entran con su propio usuario como
 * miembros de esa cuenta, con un papel y un alcance (empresas y módulos). Los datos son los mismos que trabaja el
 * consultor, no una copia; lo que ven los papeles de cliente es solo la «copia visible» que publica el titular o el
 * consultor (una foto de lo que el cliente puede ver, guardada en el servidor, con versión, autor y fecha).
 *
 * Todo se decide en el servidor:
 *   · Sin la cabecera X-Atalaya-Cuenta (o con el id de la propia cuenta) nada cambia: cada usuario trabaja en la suya.
 *   · Con otra cuenta en la cabecera, cada petición resuelve en ese momento la pertenencia (una revocación vale para la
 *     siguiente petición), el papel, la empresa y el módulo, y solo pasan las rutas de la lista RUTAS_MIEMBRO. El resto
 *     responde como una ruta que no existe (404), sin decir si la cuenta o la empresa existen.
 *   · Los papeles de cliente no pasan por ninguna ruta de trabajo: solo leen /api/publicado (la copia visible).
 *
 * Almacén: las pertenencias van en la tabla de datos, bajo la pseudocuenta «~cuentas» (una fila por cuenta titular);
 * las copias visibles, en los datos de la cuenta titular con la clave «copia/<empresa>/…» (se borran con la cuenta).
 * Con el almacén de pertenencias vacío todo funciona exactamente como antes.
 *
 * Variables de entorno (solo por nombre): CUENTAS_ROLES_PLANES (planes que pueden tener miembros; por defecto todos),
 * CUENTAS_COPIAS_VERSIONES (versiones de cada copia que se conservan; 10), CUENTAS_ENLACE_SIN_CORREO (en producción y sin
 * correo de salida, devolver igualmente el enlace de la invitación a quien invita; por defecto no).
 */

export const ROLES = ['propietario', 'consultor', 'direccion_cliente', 'equipo_cliente'];
export const ROLES_INVITABLES = ['consultor', 'direccion_cliente', 'equipo_cliente'];
export const NOMBRE_ROL = { propietario: 'Titular de la cuenta', consultor: 'Consultor', direccion_cliente: 'Dirección del cliente', equipo_cliente: 'Equipo del cliente' };
export const ACCIONES = ['ver', 'editar', 'exportar', 'administrar'];
/* Módulos:
   copia_mapa · copia_situacion · copia_pendientes: lo publicado para el cliente (mapa en lectura, situación, documentos pendientes)
   mapa: el Mapa societario de trabajo (escrituras, lecturas, notas internas…)
   mundos: los demás datos de cada empresa (simulador, estrategia, personas, cuaderno, auditoría integral…)
   ia: consultas de IA (se cobran a la cuenta)
   publicar: preparar, publicar y retirar la copia visible
   miembros: personas con acceso
   facturacion: plan y pagos */
export const MODULOS = ['copia_mapa', 'copia_situacion', 'copia_pendientes', 'mapa', 'mundos', 'ia', 'publicar', 'miembros', 'facturacion'];
export const NOMBRE_MODULO = { copia_mapa: 'Mapa societario publicado', copia_situacion: 'Situación publicada', copia_pendientes: 'Documentos pendientes publicados', mapa: 'Mapa societario de trabajo', mundos: 'Resto de datos de la empresa', ia: 'Consultas de IA', publicar: 'Publicar para el cliente', miembros: 'Personas con acceso', facturacion: 'Plan y pagos' };
const TODO = ['ver', 'editar', 'exportar', 'administrar'];
// La matriz de permisos, en un solo sitio: papel × módulo → acciones permitidas. Lo que no está, no se permite.
export const MATRIZ = {
  propietario: { copia_mapa: ['ver', 'exportar'], copia_situacion: ['ver', 'exportar'], copia_pendientes: ['ver', 'exportar'], mapa: TODO, mundos: TODO, ia: ['editar'], publicar: TODO, miembros: TODO, facturacion: TODO },
  consultor: { copia_mapa: ['ver'], copia_situacion: ['ver'], copia_pendientes: ['ver'], mapa: ['ver', 'editar', 'exportar'], mundos: ['ver', 'editar', 'exportar'], ia: ['editar'], publicar: ['ver', 'editar'] },
  direccion_cliente: { copia_mapa: ['ver'], copia_situacion: ['ver'], copia_pendientes: ['ver'] },
  equipo_cliente: { copia_situacion: ['ver'], copia_pendientes: ['ver'] }
};
export const modulosDeRol = (rol) => Object.keys(MATRIZ[rol] || {});
// ¿Puede la pertenencia «rec» hacer «accion» en «modulo»? El papel manda; la lista de módulos del miembro solo recorta.
export function puede(rec, modulo, accion) {
  if (!rec || !MATRIZ[rec.rol]) return false;
  const acc = MATRIZ[rec.rol][modulo];
  if (!acc || !acc.includes(accion)) return false;
  return !Array.isArray(rec.modulos) || rec.modulos.includes(modulo);
}
// Colecciones del mapa que nunca van a la copia visible (notas, lecturas, páginas de escrituras, textos, conversaciones…)
export const NUNCA_EN_COPIA = ['notas', 'paginas', 'markdown', 'auditoria', 'archivos', 'historial', 'supuestos', 'estrategias', 'estrategias_hist', 'movimientos', 'tributaria', 'escrituras', 'docsoc', 'normas', 'fiscal'];

const STORE = '~cuentas';
const NO_ENCONTRADO = 'No encontrado';

export function instalarCuentas(ctx) {
  const { route, D, getDb, fallo, anotarActividad, newResetToken, sendMail, access, uid, emailOk, now, APP_URL, env, ipDe } = ctx;
  const db = () => getDb();
  const num = (k, d) => (env[k] != null && env[k] !== '' && !isNaN(+env[k]) ? +env[k] : d);
  const VERSIONES = Math.max(1, num('CUENTAS_COPIAS_VERSIONES', 10));
  const PLANES_CON_MIEMBROS = String(env.CUENTAS_ROLES_PLANES || '').split(',').map((x) => x.trim()).filter(Boolean);
  const noEncontrado = () => fallo(404, NO_ENCONTRADO);
  const sinPermiso = () => fallo(403, 'Su acceso a esta cuenta no incluye esta acción.');
  const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 160);
  const usuario = (id) => db().users.find((x) => x.id === id) || null;

  /* ---------- Pertenencias ---------- */
  const leerCuenta = (cuentaId) => { const r = D.get(STORE, cuentaId); return r && r.miembros && typeof r.miembros === 'object' ? r : { miembros: {} }; };
  const guardarCuenta = (cuentaId, r) => { const j = JSON.stringify(r); D.set(STORE, cuentaId, r, j); };
  const todas = () => D.prefijo(STORE, '').map((x) => ({ cuenta: x.clave, miembros: (x.v && x.v.miembros) || {} }));
  // Empresas reales de la cuenta (sin la empresa modelo): 'principal' siempre existe
  function empresasDe(owner) {
    const reg = D.get(owner.id, 'empresas');
    const lista = reg && Array.isArray(reg.lista) ? reg.lista.filter((e) => e && e.id && !e.modelo) : [];
    if (!lista.some((e) => e.id === 'principal')) lista.unshift({ id: 'principal', nombre: owner.empresa || 'Empresa principal' });
    return lista;
  }
  const alcanza = (rec, emp) => rec.empresas === 'todas' || (Array.isArray(rec.empresas) && rec.empresas.includes(emp));
  const cuentaUsable = (owner) => !!owner && !owner.demo && !owner.soloMiembro && (!PLANES_CON_MIEMBROS.length || PLANES_CON_MIEMBROS.includes(owner.plan));
  // Pertenencia activa de «u» en la cuenta «cuentaId», resuelta en el momento. null si no la hay (o está revocada o en invitación)
  function resolver(cuentaId, u) {
    if (!/^[\w-]{1,40}$/.test(cuentaId || '') || !u) return null;
    const owner = usuario(cuentaId);
    if (!cuentaUsable(owner) || u.estado === 'bloqueado') return null;
    const rec = leerCuenta(owner.id).miembros[u.id];
    if (!rec || rec.estado !== 'activo' || !MATRIZ[rec.rol]) return null;
    return { owner, rec, persona: u };
  }
  const quien = (persona, rec) => `miembro ${persona.email} (${NOMBRE_ROL[rec.rol] || rec.rol})`;

  /* ---------- Rutas de trabajo que puede usar un miembro con la cuenta de otra persona ----------
     Para cada una: módulo, acción y empresa. El manejador original recibe como usuario la cuenta titular (sus datos, su
     plan, su cuota de IA y sus comprobaciones de siempre); quien actúa queda en req.atalayaMiembro. */
  const empData = (key) => { const m = /^([a-z]+)(?:--([a-z0-9_-]{1,40}))?$/i.exec(key || ''); return m ? { base: m[1], empresa: m[2] || 'principal', porEmpresa: !!m[2] } : null; };
  const CUENTA_GLOBAL = ['empresas', 'grupo'];
  const RUTAS_MIEMBRO = [
    { m: 'GET', re: /^\/api\/me$/, tipo: 'yo' },
    { m: 'POST', re: /^\/api\/heartbeat$/, tipo: 'propia' },
    { m: 'GET', re: /^\/api\/data\/([A-Za-z0-9_-]{1,80})$/, tipo: 'data', accion: 'ver' },
    { m: 'PUT', re: /^\/api\/data\/([A-Za-z0-9_-]{1,80})$/, tipo: 'data', accion: 'editar' },
    { m: 'GET', re: /^\/api\/mapa$/, modulo: 'mapa', accion: 'ver', filtro: 'mapa' },
    { m: 'GET', re: /^\/api\/mapa\/([\w-]{1,40})$/, modulo: 'mapa', accion: 'ver', emp: 1 },
    { m: 'DELETE', re: /^\/api\/mapa\/([\w-]{1,40})$/, modulo: 'mapa', accion: 'administrar', emp: 1 },
    { m: 'GET', re: /^\/api\/mapa\/([\w-]{1,40})\/d\/[\w-]{1,40}\/[\w.-]{1,120}$/, modulo: 'mapa', accion: 'ver', emp: 1 },
    { m: 'PUT', re: /^\/api\/mapa\/([\w-]{1,40})\/d\/[\w-]{1,40}\/[\w.-]{1,120}$/, modulo: 'mapa', accion: 'editar', emp: 1 },
    { m: 'DELETE', re: /^\/api\/mapa\/([\w-]{1,40})\/d\/[\w-]{1,40}\/[\w.-]{1,120}$/, modulo: 'mapa', accion: 'editar', emp: 1 },
    { m: 'GET', re: /^\/api\/mapa\/([\w-]{1,40})\/c\/[\w-]{1,40}$/, modulo: 'mapa', accion: 'ver', emp: 1 },
    { m: 'POST', re: /^\/api\/mapa\/([\w-]{1,40})\/lote$/, modulo: 'mapa', accion: (b) => (b && b.reemplazar ? 'administrar' : 'editar'), emp: 1 },
    { m: 'GET', re: /^\/api\/mapa\/([\w-]{1,40})\/ia$/, modulo: 'mapa', accion: 'ver', emp: 1 },
    { m: 'POST', re: /^\/api\/mapa\/([\w-]{1,40})\/ia$/, modulo: 'ia', accion: 'editar', emp: 1 },
    { m: 'POST', re: /^\/api\/(?:chat|extract|escucha)$/, modulo: 'ia', accion: 'editar', empCabecera: true },
    { m: 'GET', re: /^\/api\/accesos\/copias$/, modulo: 'publicar', accion: 'ver', filtro: 'copias' },
    { m: 'GET', re: /^\/api\/accesos\/copias\/([\w-]{1,40})$/, modulo: 'publicar', accion: 'ver', emp: 1 },
    { m: 'PUT', re: /^\/api\/accesos\/copias\/([\w-]{1,40})\/ajustes$/, modulo: 'publicar', accion: 'editar', emp: 1 },
    { m: 'POST', re: /^\/api\/accesos\/copias\/([\w-]{1,40})\/(?:publicar|retirar)$/, modulo: 'publicar', accion: 'editar', emp: 1 }
  ];
  // Escrituras de un miembro: una línea en el registro de actividad por persona, empresa y módulo cada hora
  const ultimaNota = new Map();
  function notarEdicion(req, ctxM, modulo, emp) {
    const k = `${ctxM.owner.id}|${ctxM.persona.id}|${emp}|${modulo}`, t = Date.now();
    if (t - (ultimaNota.get(k) || 0) < 3600e3) return;
    ultimaNota.set(k, t);
    anotarActividad(req, 'miembro.edicion', ctxM.owner, { quien: quien(ctxM.persona, ctxM.rec), nota: `Cambios en ${NOMBRE_MODULO[modulo] || modulo} · empresa ${emp}` });
  }

  // ¿Lleva la petición otra cuenta en la cabecera?
  const cabecera = (req) => { const v = req.headers['x-atalaya-cuenta']; return v === undefined ? null : String(v).trim(); };
  const ajena = (req, u) => { const c = cabecera(req); return !!(c && u && c !== u.id); };

  /* Atiende una petición con la cuenta de otra persona. Devuelve lo que se manda al navegador o lanza un error. */
  async function actuar(req, res, body, u, r, url) {
    const ctxM = resolver(cabecera(req), u);
    if (!ctxM) throw noEncontrado();
    const regla = RUTAS_MIEMBRO.find((x) => x.m === req.method && x.re.test(url.pathname));
    if (!regla) throw noEncontrado();
    const mm = url.pathname.match(regla.re);
    const { owner, rec } = ctxM;
    req.atalayaMiembro = ctxM;
    if (regla.tipo === 'propia') return r.fn(req, res, body, u, url.pathname.match(r.re));
    // Solo los papeles que trabajan con los datos (no los de cliente) tienen una vista de la cuenta en /api/me
    if (regla.tipo === 'yo') {
      if (!puede(rec, 'mapa', 'ver') && !puede(rec, 'mundos', 'ver')) throw noEncontrado();
      if (!access(owner).ok) throw fallo(403, 'Esta cuenta no está disponible en este momento.');
      return { user: vistaCuenta(ctxM) };
    }
    let modulo = regla.modulo, accion = typeof regla.accion === 'function' ? regla.accion(body) : regla.accion, emp = null;
    if (regla.tipo === 'data') {
      const k = empData(mm[1]); if (!k) throw noEncontrado();
      if (CUENTA_GLOBAL.includes(k.base)) {
        // El registro de empresas se lee filtrado y no se cambia; la vista de grupo, solo con todas las empresas
        if (k.base === 'empresas' && accion !== 'ver') accion = 'administrar';
        if (k.base === 'grupo' && rec.empresas !== 'todas') throw noEncontrado();
        modulo = 'mundos';
      } else { modulo = 'mundos'; emp = k.empresa; }
      if (k.base === 'empresas') modulo = puede(rec, 'mapa', 'ver') ? 'mapa' : 'mundos';
    }
    if (regla.emp) emp = mm[regla.emp];
    if (regla.empCabecera) emp = String(req.headers['x-atalaya-empresa'] || 'principal');
    // La empresa: asignada y existente; si no, igual que si no existiera
    if (emp != null) {
      if (!/^[\w-]{1,40}$/.test(emp) || !alcanza(rec, emp) || !empresasDe(owner).some((e) => e.id === emp)) throw noEncontrado();
    }
    if (!puede(rec, modulo, accion)) throw sinPermiso();
    // El plan de la cuenta sigue mandando: un módulo que no abre se queda cerrado aunque se llegue por un enlace directo
    if (modulo === 'mundos' && owner.plan === 'mapa' && !(regla.tipo === 'data' && empData(mm[1]).base === 'empresas')) throw sinPermiso();
    if (!access(owner).ok) throw fallo(403, 'Esta cuenta no está disponible en este momento.');
    const out = await r.fn(req, res, body, owner, url.pathname.match(r.re));
    if (accion !== 'ver') notarEdicion(req, ctxM, modulo, emp || '-');
    return filtrar(regla, mm, out, ctxM);
  }
  function filtrar(regla, mm, out, ctxM) {
    const { rec } = ctxM;
    if (regla.tipo === 'data' && empData(mm[1]).base === 'empresas' && out && out.data && Array.isArray(out.data.lista)) {
      const data = { lista: out.data.lista.filter((e) => e && !e.modelo && alcanza(rec, e.id)) };
      return { data, ver: null, soloLectura: true };
    }
    if (regla.filtro === 'mapa' && out) {
      const f = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => alcanza(rec, k)));
      return { empresas: f(out.empresas), carpetas: f(out.carpetas) };
    }
    if (regla.filtro === 'copias' && out && Array.isArray(out.copias)) return Object.assign({}, out, { copias: out.copias.filter((c) => alcanza(rec, c.empresa)) });
    return out;
  }
  // Lo que ve de la cuenta un miembro que trabaja en ella: el plan y la empresa de la cuenta, nunca pagos, facturas ni secretos
  function vistaCuenta({ owner, rec, persona }) {
    return {
      id: owner.id, nombre: persona.nombre || '', email: persona.email, empresa: owner.empresa || '', plan: owner.plan, periodo: owner.periodo || 'mensual',
      estado: 'activo', rol: 'cliente', pagado: true, venceAcceso: null, alta: owner.alta, dosPasos: false, requiereTarjeta: false, demo: false,
      creditosIA: 0, miembro: { cuenta: owner.id, nombreCuenta: nombreCuenta(owner), rol: rec.rol, nombreRol: NOMBRE_ROL[rec.rol], empresas: rec.empresas, modulos: rec.modulos || modulosDeRol(rec.rol), persona: persona.id }
    };
  }
  const nombreCuenta = (owner) => txt(owner.empresa || owner.nombre || 'Cuenta', 120);

  /* ---------- Copia visible (lo que el cliente puede ver) ---------- */
  const pick = (o, campos) => { const out = {}; if (!o || typeof o !== 'object') return out; campos.forEach((k) => { if (o[k] !== undefined && o[k] !== null && typeof o[k] !== 'function') out[k] = o[k]; }); return out; };
  const soloTexto = (v, n) => (typeof v === 'string' ? v.slice(0, n || 2000) : typeof v === 'number' || typeof v === 'boolean' ? v : undefined);
  const limpiar = (o, n) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, soloTexto(v, n)]).filter(([, v]) => v !== undefined));
  const CAMPOS = {
    sociedades: ['id', 'nombre', 'corto', 'cif', 'domicilio', 'registro', 'capital', 'participaciones', 'nominal', 'admin', 'admin_cargo', 'papel', 'documentada', 'patrimonial', 'estado', 'x', 'y'],
    socio: ['nombre', 'pct', 'part', 'tipo', 'ref'],
    personas: ['id', 'nombre', 'completo', 'familia', 'x', 'y'],
    riesgos: ['id', 'soc', 'nivel', 'alcance', 'titulo', 'que', 'porque', 'accion', 'estado', 'peso', 'clase', 'norma', 'area', 'tema', 'quien', 'plazo'],
    faltantes: ['id', 'soc', 'documento', 'para', 'prioridad', 'estado'],
    inmuebles: ['id', 'soc', 'nombre', 'direccion', 'superficie', 'valor_compra', 'valor_libros', 'valor_catastral'],
    actas: ['id', 'soc', 'titulo', 'fecha', 'estado', 'plantilla']
  };
  const ESTADOS_ACTA = ['firmada', 'entregada'];
  function construirCopia(owner, emp, ajustes) {
    const pref = `mapa/${emp}/`, docs = {}, fuente = { documentos: 0 };
    const visibles = new Set(Array.isArray(ajustes.riesgosVisibles) ? ajustes.riesgosVisibles : []);
    let cfg = {};
    for (const r of D.prefijo(owner.id, pref)) {
      const ruta = r.clave.slice(pref.length), [col, id] = ruta.split('/'), v = r.v || {};
      fuente.documentos++;
      if (NUNCA_EN_COPIA.includes(col)) continue;
      if (col === 'config') { if (id === 'general') cfg = v; continue; } // config/lectura-*, carpeta, estrategia: nunca
      if (col === 'sociedades') {
        const s = limpiar(pick(v, CAMPOS.sociedades), 300); s.id = s.id || id;
        s.socios = (Array.isArray(v.socios) ? v.socios : []).slice(0, 200).map((x) => limpiar(pick(x, CAMPOS.socio), 200));
        docs[ruta] = s;
      } else if (col === 'personas') { const p = limpiar(pick(v, CAMPOS.personas), 200); p.id = p.id || id; docs[ruta] = p; }
      else if (col === 'riesgos') { if (visibles.has(v.id || id)) { const x = limpiar(pick(v, CAMPOS.riesgos), 2000); x.id = x.id || id; docs[ruta] = x; } }
      else if (col === 'faltantes') { const x = limpiar(pick(v, CAMPOS.faltantes), 600); x.id = x.id || id; docs[ruta] = x; }
      else if (col === 'cuentas') {
        // Cuentas anuales: solo cifras, la sociedad, el ejercicio y su estado
        const x = {}; Object.entries(v).forEach(([k, n]) => { if (typeof n === 'number' && isFinite(n)) x[k] = n; });
        if (typeof v.soc === 'string') x.soc = v.soc; if (typeof v.estado === 'string') x.estado = v.estado.slice(0, 40);
        docs[ruta] = x;
      } else if (col === 'inmuebles') {
        const x = limpiar(pick(v, CAMPOS.inmuebles), 300); x.id = x.id || id;
        if (v.mercado && typeof v.mercado === 'object') x.mercado = limpiar(pick(v.mercado, ['bajo', 'alto', 'medio']), 40);
        docs[ruta] = x;
      } else if (col === 'actas') { if (ESTADOS_ACTA.includes(v.estado)) { const x = limpiar(pick(v, CAMPOS.actas), 300); x.id = x.id || id; docs[ruta] = x; } }
      // Cualquier otra colección (también las que se añadan en el futuro) no va a la copia
    }
    const grupo = cfg.grupo && typeof cfg.grupo === 'object' ? limpiar(pick(cfg.grupo, ['nombre', 'corto']), 160) : null;
    docs['config/general'] = Object.assign({ copia: true }, grupo ? { grupo } : {}, typeof cfg.cabecera === 'string' ? { cabecera: cfg.cabecera.slice(0, 60), cabecera_confirmada: !!cfg.cabecera_confirmada } : {});
    const socs = Object.entries(docs).filter(([k]) => k.startsWith('sociedades/')).map(([, v]) => v);
    const nombreSoc = (id) => { const s = socs.find((x) => x.id === id); return s ? s.corto || s.nombre : ''; };
    const pendientes = Object.entries(docs).filter(([k, v]) => k.startsWith('faltantes/') && v.estado !== 'recibido').map(([, v]) => Object.assign({}, v, { sociedad: nombreSoc(v.soc) }));
    const riesgosAb = Object.entries(docs).filter(([k, v]) => k.startsWith('riesgos/') && v.estado !== 'resuelto').map(([, v]) => v);
    const situacion = {
      texto: txt(ajustes.situacion, 4000),
      resumen: { sociedades: socs.length, documentadas: socs.filter((s) => s.documentada).length, riesgosAbiertos: riesgosAb.length, rojos: riesgosAb.filter((x) => x.nivel === 'rojo').length, pendientes: pendientes.length, actasFirmadas: Object.keys(docs).filter((k) => k.startsWith('actas/')).length }
    };
    const reg = empresasDe(owner).find((e) => e.id === emp);
    const nombre = txt((grupo && grupo.nombre) || (reg && reg.nombre) || 'Grupo', 160);
    return { empresa: emp, nombre, docs, situacion, pendientes, fuente };
  }
  // Lo que recibe un miembro, según sus módulos. «mapa» incluye los documentos que faltan solo si también ve los pendientes.
  function vistaCopia(copia, rec) {
    const out = { empresa: copia.empresa, nombre: copia.nombre, version: copia.version, fecha: copia.fecha, autor: copia.autor, soloLectura: true, partes: [] };
    if (puede(rec, 'copia_situacion', 'ver')) { out.situacion = copia.situacion; out.partes.push('situacion'); }
    if (puede(rec, 'copia_pendientes', 'ver')) { out.pendientes = copia.pendientes; out.partes.push('pendientes'); }
    if (puede(rec, 'copia_mapa', 'ver')) {
      const conPend = puede(rec, 'copia_pendientes', 'ver');
      out.mapa = Object.fromEntries(Object.entries(copia.docs).filter(([k]) => conPend || !k.startsWith('faltantes/')));
      out.partes.push('mapa');
    }
    return out;
  }
  const kCopia = (emp, k) => `copia/${emp}/${k}`;
  const estadoCopia = (owner, emp) => D.get(owner.id, kCopia(emp, 'estado')) || { version: 0, publicada: false, historial: [] };
  const ajustesCopia = (owner, emp) => D.get(owner.id, kCopia(emp, 'ajustes')) || { riesgosVisibles: [], situacion: '' };
  const guardar = (owner, k, v) => D.set(owner.id, k, v, JSON.stringify(v));
  // La copia publicada vigente de una empresa (null si no hay, se retiró o la empresa ya no está en la cuenta)
  function copiaVigente(owner, emp) {
    if (!empresasDe(owner).some((e) => e.id === emp)) return null;
    const st = estadoCopia(owner, emp);
    if (!st.publicada || !st.version) return null;
    return D.get(owner.id, kCopia(emp, 'v' + st.version));
  }
  const autorDe = (req, owner) => { const m = req.atalayaMiembro; return m ? { nombre: txt(m.persona.nombre || m.persona.email, 120), rol: m.rec.rol } : { nombre: txt(owner.nombre || owner.email, 120), rol: 'propietario' }; };
  const quienAct = (req) => (req.atalayaMiembro ? quien(req.atalayaMiembro.persona, req.atalayaMiembro.rec) : 'cliente');
  const noDemo = (u) => { if (u.demo) throw fallo(409, 'La cuenta de demostración no tiene personas con acceso ni copias para clientes.'); if (u.soloMiembro) throw noEncontrado(); };
  const empresaDeCuenta = (owner, emp) => { if (!/^[\w-]{1,40}$/.test(emp) || !empresasDe(owner).some((e) => e.id === emp)) throw noEncontrado(); return emp; };

  /* ---------- Rutas del titular (y del consultor, por la lista de arriba): copias visibles ---------- */
  route('GET', /^\/api\/accesos\/copias$/, async (req, res, body, u) => {
    noDemo(u);
    return { copias: empresasDe(u).map((e) => { const st = estadoCopia(u, e.id); return { empresa: e.id, nombre: txt(e.nombre, 160), version: st.version || 0, publicada: !!st.publicada, fecha: st.fecha || null, autor: st.autor || null }; }) };
  });
  route('GET', /^\/api\/accesos\/copias\/([\w-]{1,40})$/, async (req, res, body, u, m) => {
    noDemo(u); const emp = empresaDeCuenta(u, m[1]);
    const aj = ajustesCopia(u, emp), st = estadoCopia(u, emp);
    const riesgos = D.prefijo(u.id, `mapa/${emp}/riesgos/`).map((r) => { const v = r.v || {}, id = v.id || r.clave.split('/').pop(); return { id, titulo: txt(v.titulo, 200), soc: txt(v.soc, 60), nivel: txt(v.nivel, 20), estado: txt(v.estado, 20), visible: (aj.riesgosVisibles || []).includes(id) }; });
    const rolPrevia = ROLES_INVITABLES.includes(String(new URL(req.url, 'http://x').searchParams.get('rol'))) ? new URL(req.url, 'http://x').searchParams.get('rol') : 'direccion_cliente';
    const previa = vistaCopia(Object.assign(construirCopia(u, emp, aj), { version: (st.version || 0) + 1, fecha: null, autor: autorDe(req, u) }), { rol: rolPrevia });
    previa.previa = true;
    return { empresa: emp, estado: st, ajustes: aj, riesgos, previa, rolPrevia };
  });
  route('PUT', /^\/api\/accesos\/copias\/([\w-]{1,40})\/ajustes$/, async (req, res, body, u, m) => {
    noDemo(u); const emp = empresaDeCuenta(u, m[1]);
    const aj = { riesgosVisibles: (Array.isArray(body.riesgosVisibles) ? body.riesgosVisibles : []).filter((x) => typeof x === 'string' && /^[\w.-]{1,120}$/.test(x)).slice(0, 2000), situacion: txt(body.situacion, 4000), actualizado: now() };
    guardar(u, kCopia(emp, 'ajustes'), aj);
    return { ok: true, ajustes: aj };
  });
  route('POST', /^\/api\/accesos\/copias\/([\w-]{1,40})\/publicar$/, async (req, res, body, u, m) => {
    noDemo(u); const emp = empresaDeCuenta(u, m[1]);
    const st = estadoCopia(u, emp), aj = ajustesCopia(u, emp), version = (st.version || 0) + 1, fecha = now(), autor = autorDe(req, u);
    const copia = Object.assign(construirCopia(u, emp, aj), { version, fecha, autor });
    guardar(u, kCopia(emp, 'v' + version), copia);
    const historial = [{ version, fecha, autor, accion: 'publicar' }].concat(st.historial || []).slice(0, 50);
    // Solo se conservan las últimas versiones
    historial.map((h) => h.version).filter((v, i, a) => a.indexOf(v) === i).slice(VERSIONES).forEach((v) => D.del(u.id, kCopia(emp, 'v' + v)));
    const nuevo = { version, publicada: true, fecha, autor, historial };
    guardar(u, kCopia(emp, 'estado'), nuevo);
    anotarActividad(req, 'copia.publicar', u, { quien: quienAct(req), despues: { empresa: emp, version, riesgos: (aj.riesgosVisibles || []).length }, nota: `Copia para el cliente publicada · empresa ${emp} · versión ${version}` });
    return { ok: true, estado: nuevo };
  });
  route('POST', /^\/api\/accesos\/copias\/([\w-]{1,40})\/retirar$/, async (req, res, body, u, m) => {
    noDemo(u); const emp = empresaDeCuenta(u, m[1]);
    const st = estadoCopia(u, emp); if (!st.publicada) return { ok: true, estado: st };
    const nuevo = Object.assign({}, st, { publicada: false, retirada: now(), historial: [{ version: st.version, fecha: now(), autor: autorDe(req, u), accion: 'retirar' }].concat(st.historial || []).slice(0, 50) });
    guardar(u, kCopia(emp, 'estado'), nuevo);
    anotarActividad(req, 'copia.retirar', u, { quien: quienAct(req), antes: { empresa: emp, version: st.version, publicada: true }, despues: { publicada: false }, nota: `Copia para el cliente retirada · empresa ${emp}` });
    return { ok: true, estado: nuevo };
  });

  /* ---------- Rutas del titular: personas con acceso ---------- */
  const fichaMiembro = (id, rec) => { const p = usuario(id); return { persona: id, email: p ? p.email : rec.email || '', nombre: p ? p.nombre || '' : rec.nombre || '', rol: rec.rol, nombreRol: NOMBRE_ROL[rec.rol] || rec.rol, empresas: rec.empresas, modulos: rec.modulos || null, estado: rec.estado, desde: rec.desde, aceptada: rec.aceptada || null, revocadoEn: rec.revocadoEn || null, por: rec.por || null }; };
  function validarAlcance(u, body, rol) {
    const ids = empresasDe(u).map((e) => e.id);
    let empresas = body.empresas === 'todas' ? 'todas' : Array.isArray(body.empresas) ? [...new Set(body.empresas.map(String))] : null;
    if (!empresas || (Array.isArray(empresas) && (!empresas.length || empresas.some((e) => !ids.includes(e))))) throw fallo(400, 'Elija las empresas a las que tendrá acceso.');
    let modulos = null;
    if (Array.isArray(body.modulos)) {
      modulos = [...new Set(body.modulos.map(String))];
      if (!modulos.length || modulos.some((x) => !modulosDeRol(rol).includes(x))) throw fallo(400, 'Hay módulos que ese papel no puede tener.');
    }
    return { empresas, modulos };
  }
  route('GET', /^\/api\/accesos\/miembros$/, async (req, res, body, u) => {
    noDemo(u);
    return { miembros: Object.entries(leerCuenta(u.id).miembros).map(([id, rec]) => fichaMiembro(id, rec)), roles: ROLES_INVITABLES.map((r) => ({ rol: r, nombre: NOMBRE_ROL[r], modulos: modulosDeRol(r) })), matriz: MATRIZ, nombresModulos: NOMBRE_MODULO, empresas: empresasDe(u).map((e) => ({ id: e.id, nombre: txt(e.nombre, 160) })) };
  });
  route('POST', /^\/api\/accesos\/miembros$/, async (req, res, body, u) => {
    noDemo(u);
    if (PLANES_CON_MIEMBROS.length && !PLANES_CON_MIEMBROS.includes(u.plan)) throw fallo(403, 'Su plan no incluye personas con acceso.');
    const email = txt(body.email, 160).toLowerCase(), rol = String(body.rol || '');
    if (!emailOk(email)) throw fallo(400, 'Correo no válido');
    if (!ROLES_INVITABLES.includes(rol)) throw fallo(400, 'Papel no válido');
    if (email === u.email) throw fallo(400, 'Es el correo de su propia cuenta.');
    const { empresas, modulos } = validarAlcance(u, body, rol);
    let p = db().users.find((x) => x.email === email), creada = false;
    if (p && p.demo) throw fallo(409, 'Ese correo no puede recibir acceso.');
    const cta = leerCuenta(u.id);
    if (p && cta.miembros[p.id] && cta.miembros[p.id].estado !== 'revocado') throw fallo(409, 'Esa persona ya tiene acceso o una invitación pendiente. Cambie su papel desde la lista.');
    if (!p) {
      // Persona nueva: usuario solo para entrar en cuentas de otros (sin prueba ni plan propio, ver access)
      p = { id: uid(), nombre: txt(body.nombre, 120), email, empresa: '', telefono: '', plan: 'esencial', periodo: 'mensual', rol: 'cliente', estado: 'activo', pagado: false, venceAcceso: null, alta: now(), ultimoAcceso: null, sesiones: 0, uso: {}, pagos: [], soloMiembro: true, creadoPor: 'invitación de miembro', salt: '', hash: '' };
      db().users.push(p); creada = true; ctx.save();
    }
    const rec = { rol, empresas, modulos, estado: 'invitado', desde: now(), por: u.id, email, nombre: txt(body.nombre, 120) };
    cta.miembros[p.id] = rec; guardarCuenta(u.id, cta);
    // Enlace: para una persona nueva, elegir la contraseña (flujo de siempre); para quien ya tiene usuario, entrar y aceptar
    const token = !p.hash ? newResetToken(p, 'invitación de miembro', 7 * 24 * 60) : null;
    const enlace = token ? `${APP_URL}/acceso.html#reset=${token}` : `${APP_URL}/cuentas.html`;
    const enviado = await sendMail(email, 'Atalaya 360° · Le han dado acceso', `Hola${rec.nombre ? ' ' + rec.nombre : ''}:\n\n${txt(u.nombre || u.email, 120)} le ha dado acceso a la cuenta «${nombreCuenta(u)}» en Atalaya 360°, con el papel «${NOMBRE_ROL[rol]}».\n${token ? 'Para elegir su contraseña y entrar abra este enlace (válido 7 días):' : 'Entre con su correo y su contraseña y acepte la invitación aquí:'}\n${enlace}\n\nSi no esperaba este correo, puede ignorarlo: sin aceptar, no tiene acceso a nada.\n\nEquipo de Business Avance`);
    anotarActividad(req, 'miembro.invitar', u, { quien: 'cliente', despues: { persona: p.id, email, rol, empresas, modulos }, nota: `Invitación de miembro${creada ? ' (usuario nuevo)' : ''} · ${enviado ? 'correo enviado' : 'sin correo: enlace devuelto'}` });
    // Sin correo, el enlace para elegir contraseña solo se devuelve fuera de producción (o con CUENTAS_ENLACE_SIN_CORREO=1):
    // quien lo recibe podría elegir la contraseña de otra persona. En producción, el correo de salida es obligatorio
    // (o la administración genera el enlace desde el gestor de usuarios y se lo da a la persona).
    const darEnlace = !enviado && (!token || env.NODE_ENV !== 'production' || env.CUENTAS_ENLACE_SIN_CORREO === '1');
    return Object.assign({ ok: true, miembro: fichaMiembro(p.id, rec), enviado }, darEnlace ? { enlace } : {}, !enviado && !darEnlace ? { aviso: 'No se ha podido enviar el correo de la invitación. La administración de Atalaya puede generar el enlace de acceso de esta persona.' } : {});
  });
  route('PATCH', /^\/api\/accesos\/miembros\/([\w-]{1,40})$/, async (req, res, body, u, m) => {
    noDemo(u);
    const cta = leerCuenta(u.id), rec = cta.miembros[m[1]];
    if (!rec || rec.estado === 'revocado') throw noEncontrado();
    const rol = body.rol !== undefined ? String(body.rol) : rec.rol;
    if (!ROLES_INVITABLES.includes(rol)) throw fallo(400, 'Papel no válido');
    const { empresas, modulos } = validarAlcance(u, { empresas: body.empresas !== undefined ? body.empresas : rec.empresas, modulos: body.modulos !== undefined ? body.modulos : (rol === rec.rol ? rec.modulos : null) }, rol);
    const antes = { rol: rec.rol, empresas: rec.empresas, modulos: rec.modulos || null };
    Object.assign(rec, { rol, empresas, modulos, cambiado: now() });
    guardarCuenta(u.id, cta);
    anotarActividad(req, 'miembro.cambiar', u, { quien: 'cliente', antes, despues: { persona: m[1], rol, empresas, modulos }, nota: 'Cambio de papel o alcance de un miembro' });
    return { ok: true, miembro: fichaMiembro(m[1], rec) };
  });
  route('POST', /^\/api\/accesos\/miembros\/([\w-]{1,40})\/revocar$/, async (req, res, body, u, m) => {
    noDemo(u);
    const cta = leerCuenta(u.id), rec = cta.miembros[m[1]];
    if (!rec) throw noEncontrado();
    if (rec.estado !== 'revocado') {
      const antes = rec.estado;
      Object.assign(rec, { estado: 'revocado', revocadoEn: now() });
      guardarCuenta(u.id, cta);
      anotarActividad(req, 'miembro.revocar', u, { quien: 'cliente', antes: { persona: m[1], estado: antes }, despues: { estado: 'revocado' }, nota: 'Acceso revocado' });
    }
    return { ok: true, miembro: fichaMiembro(m[1], rec) };
  });

  /* ---------- Rutas de la persona: sus cuentas y lo publicado ---------- */
  route('GET', /^\/api\/cuentas$/, async (req, res, body, u) => {
    const cuentas = [];
    for (const { cuenta, miembros } of todas()) {
      const rec = miembros[u.id]; if (!rec || rec.estado === 'revocado') continue;
      const owner = usuario(cuenta); if (!cuentaUsable(owner)) continue;
      cuentas.push({ cuenta, nombre: nombreCuenta(owner), rol: rec.rol, nombreRol: NOMBRE_ROL[rec.rol], estado: rec.estado, trabaja: puede(rec, 'mapa', 'ver') || puede(rec, 'mundos', 'ver') });
    }
    return { propia: !u.soloMiembro && access(u).ok, nombrePropia: u.soloMiembro ? null : txt(u.empresa || u.nombre, 120), cuentas };
  }, { miembro: true, noAccess: true });
  route('POST', /^\/api\/cuentas\/([\w-]{1,40})\/aceptar$/, async (req, res, body, u, m) => {
    const owner = usuario(m[1]); if (!cuentaUsable(owner) || u.estado === 'bloqueado') throw noEncontrado();
    const cta = leerCuenta(owner.id), rec = cta.miembros[u.id];
    if (!rec || rec.estado === 'revocado') throw noEncontrado();
    if (rec.estado === 'invitado') {
      Object.assign(rec, { estado: 'activo', aceptada: now() });
      guardarCuenta(owner.id, cta);
      anotarActividad(req, 'miembro.aceptar', owner, { quien: quien(u, rec), despues: { persona: u.id, estado: 'activo' }, nota: 'Invitación aceptada' });
    }
    return { ok: true };
  }, { miembro: true, noAccess: true });
  // Cuenta desde la que se lee lo publicado: la de la cabecera (siendo miembro) o la propia (titular)
  function lector(req, u) {
    const c = cabecera(req);
    if (c && c !== u.id) { const r = resolver(c, u); if (!r) throw noEncontrado(); if (!access(r.owner).ok) throw fallo(403, 'Esta cuenta no está disponible en este momento.'); return r; }
    if (u.soloMiembro || u.demo || !access(u).ok) throw noEncontrado();
    return { owner: u, rec: { rol: 'propietario', empresas: 'todas', modulos: null }, persona: u };
  }
  const leeAlgo = (rec) => ['copia_mapa', 'copia_situacion', 'copia_pendientes'].some((x) => puede(rec, x, 'ver'));
  route('GET', /^\/api\/publicado$/, async (req, res, body, u) => {
    const { owner, rec } = lector(req, u);
    if (!leeAlgo(rec)) throw sinPermiso();
    const lista = empresasDe(owner).filter((e) => alcanza(rec, e.id)).map((e) => { const c = copiaVigente(owner, e.id); return c ? { empresa: e.id, nombre: c.nombre, version: c.version, fecha: c.fecha } : null; }).filter(Boolean);
    return { cuenta: owner.id, nombreCuenta: nombreCuenta(owner), rol: rec.rol, nombreRol: NOMBRE_ROL[rec.rol], modulos: MODULOS.filter((x) => ['copia_mapa', 'copia_situacion', 'copia_pendientes'].includes(x) && puede(rec, x, 'ver')), empresas: lista, soloLectura: true };
  }, { miembro: true, noAccess: true });
  const PARTES = { mapa: 'copia_mapa', situacion: 'copia_situacion', pendientes: 'copia_pendientes' };
  route('GET', /^\/api\/publicado\/([\w-]{1,40})(?:\/(mapa|situacion|pendientes))?$/, async (req, res, body, u, m) => {
    const { owner, rec } = lector(req, u);
    if (!alcanza(rec, m[1])) throw noEncontrado();
    const c = copiaVigente(owner, m[1]); if (!c) throw noEncontrado();
    if (m[2] && !puede(rec, PARTES[m[2]], 'ver')) throw sinPermiso();
    if (!leeAlgo(rec)) throw sinPermiso();
    const v = vistaCopia(c, rec);
    if (!m[2]) return v;
    return { empresa: v.empresa, nombre: v.nombre, version: v.version, fecha: v.fecha, soloLectura: true, [m[2]]: v[m[2]] };
  }, { miembro: true, noAccess: true });

  /* ---------- Administración: todas las pertenencias ---------- */
  route('GET', /^\/api\/admin\/miembros$/, async () => {
    const out = [];
    for (const { cuenta, miembros } of todas()) {
      const owner = usuario(cuenta);
      for (const [id, rec] of Object.entries(miembros)) out.push(Object.assign({ cuenta, cuentaEmail: owner ? owner.email : null }, fichaMiembro(id, rec)));
    }
    return { miembros: out, matriz: MATRIZ };
  }, { admin: true });

  return { ajena, actuar, resolver, puede, MATRIZ, ipDe };
}
