/* Atalaya 360° · Vista de grupo: «Todo el grupo» como una empresa más del selector
   Plan Grupos: un grupo por cuenta (ID). Plan Consultora: un grupo por cliente. La ficha del cliente es la cabecera (guarda el
   mapa societario, la carpeta, el equipo y el plan) y sus sociedades son empresas del registro con «grupo» = id del cliente.
   Su vista es «grupo~<cliente>» y nunca mezcla nada de otro cliente ni de la empresa del consultor.
   No guarda nada propio: junta al momento lo que tiene cada sociedad y, si se cambia una fila, la devuelve a la suya.
   Cada dato está en una sola sociedad; el grupo se calcula. Empresa virtual con el identificador ID: nunca entra en el
   registro de empresas (ni en el límite del plan, el consolidado, la cuota de IA o las notas).
   REGLAS de unión, una por módulo:
   · Listas (productos, ventas en camino, proveedores, áreas, puestos del organigrama, personas…): seguidas, cada fila con su
     sociedad. Al guardar, lo cambiado o borrado vuelve a su sociedad y lo nuevo va a la cabecera del grupo.
   · Plan de empresa: objetivos, objetivos de área, acciones, líneas y cifras declaradas, seguidos y cada uno en su sociedad;
     la misión, la visión, la propuesta, los valores, el DAFO y el CAME son los de la cabecera.
   · Mesa de trabajo: tareas, repetitivas, metas, semana, reuniones y delegaciones, seguidas; lo que nace de una acción del
     plan de una sociedad se guarda en la mesa de esa sociedad.
   · Ventas al propio grupo (fila con «intragrupo»): cuentan en la sociedad y no en el grupo.
   · Simulador: importes sumados, menos las eliminaciones de Grupo empresarial (las mismas cifras que su consolidado); días de
     cobro, existencias y pago ponderados por ventas. Es de consulta: se puede simular, no se guarda.
   · Lo que no se puede juntar (cuadro de mando, tesorería, presupuesto, cobros, tiempos, impuestos, valoración…): una fila por
     sociedad, con la suma solo donde sumar es correcto (js/strategy/por-sociedad.js). El tablero general y el libro, igual.
   · Lo demás (auditoría integral, Rumbo, origen de datos…) pide elegir sociedad.
   Las funciones fundir, repartir y aplicar no usan el navegador (pruebas/vista-grupo.test.mjs). */
(function (raiz) {
  const ID = 'todo-el-grupo', PRE = 'grupo~';
  const esVista = (id) => id === ID || String(id || '').startsWith(PRE);
  const clon = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const n = (v) => (isFinite(+v) ? +v : 0);
  /* Listas de cada dato. «fuera»: campos que calcula la pantalla y no se guardan como cambio */
  const LISTAS = {
    estrategia: [
      { r: 'comercial.clientes', fuera: ['mc'] }, { r: 'comercial.productos', fuera: ['mc', 'ventas'] }, { r: 'comercial.oportunidades' }, { r: 'comercial.canales' }, { r: 'comercial.zonas' },
      { r: 'compras.proveedores' }, { r: 'personas.areas' }, { r: 'personas.organigrama.nodos', ids: true },
      { r: 'plan.objetivos', ids: true }, { r: 'plan.areas' }, { r: 'plan.acciones', ids: true }, { r: 'plan.lineas', ids: true }, { r: 'plan.declaradas', ids: true },
      { r: 'plan.valores', cab: true }, { r: 'plan.came', cab: true }, { r: 'plan.dafoItems.d', cab: true }, { r: 'plan.dafoItems.a', cab: true }, { r: 'plan.dafoItems.f', cab: true }, { r: 'plan.dafoItems.o', cab: true }
    ],
    agenda: ['tareas', 'repetitivas', 'metas', 'semana', 'reuniones', 'delegaciones'].map((r) => ({ r, ids: true })),
    personas: [{ r: 'personas', ids: true }, { r: 'puestos', ids: true }, { r: 'equipos', ids: true }]
  };
  // Datos sueltos que son los de la cabecera: se ven en el grupo y, si se cambian, se guardan en ella
  const DE_CABECERA = { estrategia: ['plan.mision', 'plan.vision', 'plan.propuesta'], agenda: ['logros'], personas: [] };
  const MODS_EST = ['comercial', 'compras', 'personas', 'plan'];
  // Lo que cada pantalla guarda para sí (pestaña abierta, año elegido): en el grupo se usa y no se guarda, sin aviso
  const DE_VISTA = ['vistaABC', 'anoProd', 'internas', '__vacio', 'firma', 'descartadas', 'v'];
  // Módulos del sistema estratégico que se ven en grupo; los demás piden elegir sociedad, con su motivo
  const MODULOS = ['ventas', 'margen', 'comercial', 'marketing', 'expansion', 'compras', 'personas', 'plan'];
  const MOTIVO = {
    origen: 'Los archivos se suben a la sociedad de la que son.',
    auditoria: 'El informe habla de una empresa. El del conjunto es el informe del grupo, en «Grupo empresarial».',
    evolucion: 'Cada sociedad tiene sus mediciones, en fechas distintas.',
    mercado: 'Cada sociedad tiene sus clientes objetivo, sus competidores y sus señales de mercado.'
  };
  const PIDEN = { 'intervencion.html': 'La auditoría integral', 'rumbo.html': 'Rumbo', 'reloj.html': 'El reloj de tiempos' };

  const coger = (o, r) => r.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const poner = (o, r, v) => { const p = r.split('.'), u = p.pop(); let a = o; p.forEach((k) => { if (!a[k] || typeof a[k] !== 'object') a[k] = {}; a = a[k]; }); a[u] = v; };
  const cadenas = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => cadenas(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cadenas(x, fn)])) : v);
  const limpia = (f, L, emp) => { const o = {}; Object.keys(f || {}).forEach((k) => { if (k[0] !== '_' && !(L.fuera || []).includes(k) && f[k] !== undefined) o[k] = emp ? cadenas(f[k], (s) => (s.endsWith('~' + emp) ? s.slice(0, -emp.length - 1) : s)) : f[k]; }); return o; };
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ---------- Unión ----------
     partes: [{ id, nombre, v }] con el dato de cada sociedad. Devuelve el dato del grupo y la base para saber después qué ha cambiado. */
  function fundir(clave, partes, op) {
    op = op || {};
    const datos = {}, base = { filas: {}, sueltos: {}, resto: null }, vistos = new Set(), cab = op.cabecera || (partes[0] || {}).id; let k = 0;
    if (clave === 'estrategia') { datos.comercial = { ejemplo: false, clientes: [], productos: [], oportunidades: [], canales: [], zonas: [], escenariosGuardados: [], palancas: { precio: 0, volumen: 0, costeVariable: 0, fijos: 0, mix: 0 }, objetivoAnual: 0, etapas: [], internas: [] }; datos.compras = { ejemplo: false, ahorroObjetivo: 0, proveedores: [] }; datos.personas = { areas: [], organigrama: { nodos: [], trazos: [], vacio: true } }; datos.plan = { mision: '', vision: '', propuesta: '', valores: [], dafoItems: { d: [], a: [], f: [], o: [] }, came: [], objetivos: [], areas: [], acciones: [], lineas: [], declaradas: [] }; }
    else if (clave === 'agenda') Object.assign(datos, { v: 1, tareas: [], repetitivas: [], metas: [], semana: [], reuniones: [], delegaciones: [], descartadas: [], logros: {} });
    else if (clave === 'personas') Object.assign(datos, { v: 1, personas: [], puestos: [], equipos: [] });
    partes.forEach((p) => {
      let v = clon(p.v); if (!v) return;
      if (op.limpiar) v = op.limpiar(v);
      const orig = clon(v);
      // Mismo identificador en dos sociedades (empresa creada desde plantilla): el de la segunda lleva su sociedad detrás
      const rep = new Set(); LISTAS[clave].filter((L) => L.ids).forEach((L) => (coger(v, L.r) || []).forEach((f) => { if (f && f.id != null) { if (vistos.has(f.id)) rep.add(f.id); } }));
      if (rep.size) v = cadenas(v, (s) => (rep.has(s) ? s + '~' + p.id : s));
      if (p.id === cab) (DE_CABECERA[clave] || []).forEach((r) => { const x = coger(v, r); if (x != null) { poner(datos, r, x); base.sueltos[r] = clon(x); } });
      if (clave === 'agenda') (v.descartadas || []).forEach((o) => { if (!datos.descartadas.includes(o)) datos.descartadas.push(o); });
      LISTAS[clave].forEach((L) => {
        if (L.cab && p.id !== cab) return;
        const mod = L.r.split('.')[0], deEj = clave === 'estrategia' && v[mod] && v[mod].ejemplo === true;
        const l = coger(v, L.r), lo = coger(orig, L.r); if (!Array.isArray(l) || deEj) return;
        const dest = coger(datos, L.r);
        // Los organigramas, uno al lado del otro
        const dx = L.r === 'personas.organigrama.nodos' && dest.length ? Math.max(...dest.map((f) => n(f.x))) + 200 : 0;
        l.forEach((f, i) => {
          if (!f || typeof f !== 'object') return;
          if (f.id != null && L.ids) vistos.add(f.id);
          if (f.intragrupo) { if (L.r === 'comercial.productos') datos.comercial.internas.push({ nombre: f.nombre, importe: n(f.unidades) * n(f.precio), ano: f.ano || null, soc: p.nombre }); return; }
          k++; const fila = Object.assign({}, f, { _emp: p.id, _soc: p.nombre, _k: k }); if (dx) { fila.x = n(fila.x) + dx; fila._dx = dx; }
          dest.push(fila); base.filas[k] = { emp: p.id, r: L.r, orig: lo[i] };
        });
      });
      const C = clave === 'estrategia' && v.comercial && v.comercial.ejemplo !== true ? v.comercial : null;
      if (C) { datos.comercial.objetivoAnual += n(C.objetivoAnual); (C.etapas || []).forEach((e) => { if (!datos.comercial.etapas.includes(e)) datos.comercial.etapas.push(e); }); }
    });
    if (clave === 'estrategia') { if (!datos.comercial.etapas.length) delete datos.comercial.etapas; datos.personas.organigrama.vacio = !datos.personas.organigrama.nodos.length; }
    (DE_CABECERA[clave] || []).forEach((r) => { if (!(r in base.sueltos)) base.sueltos[r] = clon(coger(datos, r)); });
    base.resto = resto(clave, datos);
    return { datos, base };
  }
  // Lo que no son listas, para saber si se ha tocado algo que en el grupo no se guarda
  function resto(clave, d) {
    const o = {}; const mods = clave === 'estrategia' ? MODS_EST : [''];
    mods.forEach((m) => { const v = clon(m ? d[m] : d) || {}; LISTAS[clave].forEach((L) => { const p = L.r.split('.'); if (m) { if (p.shift() !== m) return; } let a = v; while (p.length > 1 && a) a = a[p.shift()]; if (a) delete a[p[0]]; }); (DE_CABECERA[clave] || []).forEach((r) => { const p = r.split('.'); if (!m || p[0] === m) delete v[p.pop()]; }); if (v.dafoItems && !Object.keys(v.dafoItems).length) delete v.dafoItems; DE_VISTA.forEach((x) => delete v[x]); if (v.organigrama) { delete v.organigrama.vacio; delete v.organigrama.firma; if (!Object.keys(v.organigrama).length || !(v.organigrama.trazos || []).length) delete v.organigrama; } Object.keys(v).forEach((x) => { if (v[x] === undefined) delete v[x]; }); o[m || 'todo'] = v; });
    return JSON.stringify(o);
  }

  /* ---------- Vuelta: qué se ha cambiado y de quién es ----------
     Devuelve { ops: { empresa: [{ r, tipo: 'cambia' | 'quita' | 'nueva', orig, fila }] }, resto: true si se ha tocado algo que no se guarda } */
  function repartir(clave, base, ahora, cabecera, dueno) {
    const ops = {}, vivas = new Set(), mete = (e, o) => (ops[e] = ops[e] || []).push(o);
    LISTAS[clave].forEach((L) => {
      const l = coger(ahora, L.r); if (!Array.isArray(l)) return;
      l.forEach((f) => {
        const b = f && f._k != null && base.filas[f._k];
        if (!b) { if (f) { const e = (dueno && dueno(f)) || cabecera; mete(e, { r: L.r, tipo: 'nueva', fila: limpia(f, L, e), viva: f }); } return; }
        vivas.add(+f._k);
        const a = limpia(f, L, b.emp), o = limpia(b.orig, L), campos = {}; if (f._dx && a.x != null) a.x -= f._dx;
        new Set(Object.keys(a).concat(Object.keys(o))).forEach((c) => { if (!igual(a[c], o[c])) campos[c] = a[c] === undefined ? null : a[c]; });
        if (Object.keys(campos).length) mete(b.emp, { r: L.r, tipo: 'cambia', orig: b.orig, campos, k: +f._k });
      });
      Object.keys(base.filas).forEach((k) => { const b = base.filas[k]; if (b.r === L.r && !vivas.has(+k)) mete(b.emp, { r: L.r, tipo: 'quita', orig: b.orig, k: +k }); });
    });
    (DE_CABECERA[clave] || []).forEach((r) => { const a = coger(ahora, r); if (a != null && !igual(a, base.sueltos[r])) mete(cabecera, { r, tipo: 'suelto', orig: base.sueltos[r], valor: clon(a) }); });
    return { ops, resto: resto(clave, ahora) !== base.resto };
  }
  /* Aplica esas operaciones sobre lo que tiene guardado la sociedad AHORA (no sobre lo que se leyó): cada fila se busca por
     su contenido o su identificador. Lo que otra persona haya cambiado entretanto no se pisa: se devuelve en «fallidas». */
  function aplicar(v, ops) {
    v = clon(v) || {}; const fallidas = [];
    ops.forEach((o) => {
      if (o.tipo === 'suelto') { const x = coger(v, o.r); if (x == null || igual(x, o.orig) || igual(x, o.valor)) poner(v, o.r, clon(o.valor)); else fallidas.push(o); return; }
      let l = coger(v, o.r); if (!Array.isArray(l)) { l = []; poner(v, o.r, l); }
      const m = o.r.split('.')[0]; if (v[m] && v[m].ejemplo === true) { v[m].ejemplo = false; l.length = 0; }
      if (o.tipo === 'nueva') { l.push(o.fila); if (o.r === 'personas.organigrama.nodos') delete v.personas.organigrama.vacio; return; }
      let i = l.findIndex((f) => igual(f, o.orig)); const id = o.orig.id != null ? 'id' : o.orig.ref != null ? 'ref' : null;
      if (i < 0 && id && o.tipo === 'cambia') { i = l.findIndex((f) => f && f[id] === o.orig[id]); if (i >= 0 && Object.keys(o.campos).some((c) => !igual(l[i][c], o.orig[c]) && !igual(l[i][c], o.campos[c]))) i = -1; }
      if (i < 0) { fallidas.push(o); return; }
      // Una tarea quitada de la mesa queda descartada en su sociedad: no vuelve sola
      if (o.tipo === 'quita') { l.splice(i, 1); if (o.r === 'tareas' && o.orig.oid) v.descartadas = (v.descartadas || []).concat([o.orig.oid]).slice(-500); } else l[i] = Object.assign({}, l[i], o.campos);
      o.ya = o.tipo === 'cambia' ? clon(l[i]) : null;
    });
    return { valor: v, fallidas };
  }

  /* ---------- Simulador del grupo ----------
     partes: [{ id, nombre, v, c }], con c = cifras de la sociedad (A.cifras.deEmpresa); elim: eliminaciones de Grupo empresarial */
  function sumarSim(partes, elim, vacio) {
    const L = partes.filter((p) => p.v && p.v.empresa && p.c), el = elim || {}, s = (k) => L.reduce((a, p) => a + n(p.c[k]), 0), se = (k) => L.reduce((a, p) => a + n(p.v.empresa[k]), 0);
    const bruto = s('ventas'), ventas = bruto - n(el.ventas), ebitda = s('ebitda') - n(el.margen), personal = s('personal'), fijos = s('fijos');
    const pesa = (k) => (bruto > 0 ? Math.round(L.reduce((a, p) => a + n(p.v.empresa[k]) * n(p.c.ventas), 0) / bruto * 10) / 10 : 0);
    const mayor = L.slice().sort((a, b) => n(b.c.ventas) - n(a.c.ventas))[0];
    const out = clon(vacio) || { empresa: {} };
    Object.assign(out, { empresaNombre: 'Todo el grupo', ejemplo: false, sinDatos: !(ventas > 0), sector: (mayor && mayor.v.sector) || out.sector || 'industria' });
    out.empresa = Object.assign({}, out.empresa, { ventas, margen: ventas > 0 ? (ebitda + personal + fijos) / ventas * 100 : 0, personal, fijos, plantilla: s('plantilla'), caja: s('caja'), deudaViva: s('deuda') - n(el.prestamos), cuotaDeuda: se('cuotaDeuda'), fondosPropios: se('fondosPropios'), polizaLimite: se('polizaLimite'), polizaDispuesta: se('polizaDispuesta'), dso: pesa('dso'), dio: pesa('dio'), dpo: pesa('dpo'), crecimiento: pesa('crecimiento') });
    out.dados = {}; Object.keys(out.empresa).forEach((k) => { out.dados['empresa.' + k] = 'grupo'; });
    delete out.historico;
    return out;
  }

  const V = { PRE, esVista, LISTAS, MODULOS, fundir, repartir, aplicar, sumarSim };
  if (typeof module !== 'undefined' && module.exports) { module.exports = V; return; }

  /* ================= En el navegador ================= */
  const A = (raiz.Atalaya = raiz.Atalaya || {}), P = () => A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* Cliente (Consultora, o la cartera de Grupos) al que pertenece una empresa o una vista: su id, o null si es el grupo de la cuenta */
  const reales = () => (P() && P().empresas ? P().empresas.reales() : []);
  V.clienteDe = (id) => {
    id = id == null ? P().empresaId() : id; if (id === ID) return null;
    if (esVista(id)) return id.slice(PRE.length);
    const e = reales().find((x) => x.id === id); if (!e) return null;
    return e.grupo ? e.grupo : V.tieneSociedades(id) ? id : null;
  };
  V.tieneSociedades = (id) => id !== 'principal' && reales().some((e) => e.grupo === id);
  V.vistaDe = (id) => (V.tieneSociedades(id) ? PRE + id : id); // al entrar en un cliente con sociedades, su grupo
  Object.defineProperty(V, 'ID', { enumerable: true, get: () => { const c = P() && P().empresaId ? V.clienteDe() : null; return c ? PRE + c : ID; } });
  V.sociedades = (id) => {
    const c = V.clienteDe(id), l = reales();
    if (!c) return P().planGrupo && P().planGrupo() ? l.filter((e) => e.rol !== 'cliente' && !e.grupo) : [];
    const cab = l.find((e) => e.id === c); if (!cab) return [];
    // La cabecera es la ficha del cliente: si no se ha dicho qué sociedad es, guarda lo común del grupo
    return [Object.assign({}, cab, { rol: 'holding', participacion: 100, cliente: true, nombreGrupo: cab.nombre, nombre: cab.sociedadNombre || cab.nombre + ' (común)' })].concat(l.filter((e) => e.grupo === c));
  };
  V.disponible = (id) => !!(P() && P().user && P().planGrupo && V.sociedades(id).length > 1);
  V.activa = () => !!(P() && P().empresaId && esVista(P().empresaId()));
  V.nombreGrupo = () => { const c = V.cabecera() || {}; return c.nombreGrupo || 'Todo el grupo'; };
  V.nombre = (e) => (e && (e.sociedadNombre || e.nombre)) || '';
  V.cabecera = (id) => { const l = V.sociedades(id); return l.find((e) => e.rol === 'holding') || l[0] || null; };
  V.ficha = () => { const c = V.cabecera() || {}; return { id: P().empresaId(), virtual: true, cliente: c.cliente ? c.id : null, nombre: c.nombreGrupo || 'Todo el grupo', rol: 'grupo', participacion: 100, sector: c.sector, datosReales: true, datosRealesTs: '2021-01-01T00:00:00.000Z' }; };
  // La empresa a la que se apunta una consulta de IA hecha desde la vista de grupo, y la dueña del mapa societario
  V.real = (id) => (esVista(id) ? (V.cabecera(id) || { id: 'principal' }).id : id);
  V.delMapa = (e) => {
    if (!e) return e; const cl = V.clienteDe(e.id); if (cl) return reales().find((x) => x.id === cl) || e; // un cliente, un mapa: el de su ficha
    if (!esVista(e.id) && !(e.mapaSoc && e.rol === 'filial')) return e; const c = V.cabecera(); return c && c.mapaSoc ? c : esVista(e.id) ? c : e;
  };
  // Operaciones entre sociedades, préstamos y objetivos del grupo: uno por grupo
  V.leerGrupo = (id) => P().loadDataOf('grupo', V.clienteDe(id) || 'principal', { estricto: true });

  const BASE = {}; let cola = Promise.resolve(), avisado = 0;
  const avisa = (t, ms) => { if (P().toast) P().toast(t, ms || 7000); };
  V.leer = async (clave, id) => {
    const aqui = id == null || id === P().empresaId();
    if (!LISTAS[clave] && clave !== 'simulador') return null;
    const L = V.sociedades(id), fallos = [];
    const partes = await Promise.all(L.map(async (e) => { let v = null; try { v = await P().loadDataOf(clave, e.id, { estricto: true }); } catch (x) { fallos.push(V.nombre(e)); } return { id: e.id, nombre: V.nombre(e), v, e }; }));
    // Un grupo al que le falta una sociedad no es el grupo: se dice, nunca se suma en silencio
    if (fallos.length) avisa(`No se ha podido leer ${fallos.join(', ')}: lo que ve no incluye ${fallos.length > 1 ? 'esas sociedades' : 'esa sociedad'}. Vuelva a cargar la página.`, 20000);
    if (clave === 'simulador') {
      let g = null; try { g = await V.leerGrupo(id); } catch (x) { g = null; }
      let pe = null; if (P().puede('personas')) pe = await Promise.all(L.map((e) => P().loadDataOf('personas', e.id)));
      partes.forEach((p, i) => { const np = pe && pe[i] && Array.isArray(pe[i].personas) && pe[i].personas.length ? pe[i].personas.length : null; p.c = p.v && p.v.empresa && (!A.SECTORS || A.SECTORS[p.v.sector]) && A.cifras ? A.cifras.deEmpresa(p.v, p.e, np) : null; });
      return sumarSim(partes, g && g.elim, A.simVacio('Todo el grupo'));
    }
    // Lo que queda del ejemplo en una sociedad que aún lo permite no entra en el grupo
    const S = A.strat, limpiar = clave === 'estrategia' && S && S.quitarEjemplo ? (v) => { MODS_EST.forEach((k) => { if (v[k]) v[k] = S.quitarEjemplo(k, v[k]) || v[k]; }); return v; } : null;
    const r = fundir(clave, partes, { limpiar, cabecera: (V.cabecera(id) || {}).id }); if (aqui) BASE[clave] = r.base; return r.datos;
  };
  // De qué sociedad es una fila nueva de la mesa: la de la acción o el objetivo del plan del que nace, o la de su meta
  const duenoDe = (f) => {
    const oid = f.oid || f.objetivoId || '', m = /^estrategia:(?:plan|objetivo-plan):(.+)$/.exec(oid), E = BASE.estrategia, G = BASE.agenda, busca = (B, rs, id) => { if (!B || !id) return null; const x = Object.values(B.filas).find((b) => rs.includes(b.r) && b.orig && (b.orig.id === id || b.orig.id + '~' + b.emp === id)); return x ? x.emp : null; };
    return (m && busca(E, ['plan.acciones', 'plan.objetivos'], m[1])) || busca(G, ['metas'], f.metaId) || null;
  };
  V.guardar = (clave, obj, id) => {
    if ((id != null && id !== P().empresaId()) || clave === 'simulador' || !LISTAS[clave] || !obj || !BASE[clave]) return Promise.resolve();
    const base = BASE[clave], cab = V.cabecera(), { ops, resto: otro } = repartir(clave, base, obj, cab.id, clave === 'agenda' ? duenoDe : null), nuevas = {};
    if (otro && Date.now() - avisado > 15000) { avisado = Date.now(); avisa('Eso no se guarda en la vista de grupo: solo las filas de las tablas, cada una en su sociedad, y los textos de la cabecera. Para cambiarlo, elija la sociedad arriba.'); }
    const nom = (id) => V.nombre(V.sociedades().find((e) => e.id === id) || cab);
    // Las filas nuevas quedan marcadas ya, para que el siguiente guardado no las duplique
    Object.entries(ops).forEach(([emp, l]) => l.forEach((o) => { if (o.tipo === 'nueva') { const k = Math.max(0, ...Object.keys(base.filas).map(Number)) + 1; base.filas[k] = { emp, r: o.r, orig: clon(o.fila) }; Object.assign(o.viva, { _emp: emp, _soc: nom(emp), _k: k }); delete o.viva; nuevas[emp] = (nuevas[emp] || 0) + 1; } else if (o.tipo === 'suelto') base.sueltos[o.r] = clon(o.valor); else if (o.tipo === 'quita') delete base.filas[o.k]; else { base.filas[o.k] = Object.assign({}, base.filas[o.k], { orig: Object.assign({}, base.filas[o.k].orig, o.campos) }); } }));
    Object.entries(nuevas).forEach(([emp, k]) => avisa(`${k > 1 ? k + ' filas nuevas se han guardado' : 'La fila nueva se ha guardado'} en ${nom(emp)}${emp === cab.id ? ', la cabecera del grupo' : ''}.`));
    cola = cola.catch(() => {}).then(async () => {
      for (const [emp, l] of Object.entries(ops)) {
        let v; try { v = await P().loadDataOf(clave, emp, { estricto: true }); } catch (x) { avisa(`No se ha podido guardar en ${nom(emp)}: no hay respuesta del servidor. Vuelva a cargar la página y repita el cambio.`, 20000); continue; }
        const r = aplicar(v, l);
        if (r.fallidas.length < l.length) await P().saveDataOf(clave, emp, r.valor);
        if (r.fallidas.length) avisa(`${r.fallidas.length === 1 ? 'Una fila' : r.fallidas.length + ' filas'} de ${nom(emp)} había${r.fallidas.length > 1 ? 'n' : ''} cambiado mientras tanto y no se ${r.fallidas.length > 1 ? 'han' : 'ha'} tocado. Vuelva a cargar la página para verla.`, 20000);
      }
    });
    return cola;
  };

  /* ---------- Pantalla ---------- */
  V.enlace = (mod) => 'grupo.html' + (V.clienteDe() ? '?vista=grupo' : '') + '#' + mod;
  V.irA = (id) => P().empresas.cambiar(id);
  V.pedir = (host, que, motivo) => {
    host.innerHTML = `<section class="glass pad stack vg-elige"><div class="eyebrow">Vista de grupo</div><h3 style="margin:0">${esc(que)}: elija una sociedad</h3><p class="small" style="margin:0">${esc(motivo || 'Esto se trabaja sociedad a sociedad: sumarlo daría una cifra equivocada.')}</p>
      <div class="row" style="flex-wrap:wrap">${V.sociedades().map((e) => `<button class="btn" type="button" data-vgir="${esc(e.id)}">${esc(V.nombre(e))}</button>`).join('')}</div>
      <p class="small" style="margin:0"><a href="${V.enlace('consolidado')}">Ver las cifras del grupo</a></p></section>`;
    host.querySelectorAll('[data-vgir]').forEach((b) => { b.onclick = () => V.irA(b.dataset.vgir); });
  };
  /* Una fila por sociedad. cols: [{ l, v: (x) => número o null, f: formato, suma: true | false, html }]. La suma solo lleva las
     columnas que se pueden sumar, y dice de cuántas sociedades es si a alguna le falta el dato. */
  V.tabla = (X, cols, op) => {
    op = op || {}; const vacio = (v) => v == null || v === '' || (typeof v === 'number' && !isFinite(v)), vals = X.map((x) => cols.map((c) => c.v(x))), hay = cols.some((c) => c.suma);
    const cel = (c, v, x) => { const h = vacio(v) ? '<span class="muted">—</span>' : c.html ? v : esc(c.f ? c.f(v) : v), st = x && c.st && !vacio(v) ? c.st(x) : null; return `<td${c.izq ? ' class="izq"' : ''}>${st ? `<i class="dotc ${st}" role="img" aria-label="${{ ok: 'Verde', warn: 'Ámbar', stop: 'Rojo' }[st]}"></i> ` : ''}${h}</td>`; };
    const pie = (t, l, cls) => `<tr class="vg-suma ${cls || ''}"><td class="izq"><b>${t}</b></td>${cols.map((c, i) => (l[i] == null ? '<td></td>' : `<td><b>${esc(c.f ? c.f(l[i]) : l[i])}</b></td>`)).join('')}<td></td></tr>`;
    const suma = cols.map((c, i) => { if (!c.suma) return null; const l = vals.map((v) => v[i]).filter((v) => !vacio(v)); return l.length ? l.reduce((a, b) => a + b, 0) : null; }), faltan = X.filter((x, j) => cols.every((c, i) => !c.suma || vacio(vals[j][i]))).length;
    return `<div class="table-wrap"><table class="vg-tab"><thead><tr><th class="izq">Sociedad</th>${cols.map((c) => `<th${c.izq ? ' class="izq"' : ''}>${esc(c.l)}</th>`).join('')}<th></th></tr></thead><tbody>
      ${X.map((x, j) => `<tr><td class="izq"><b>${esc(x.nombre)}</b></td>${cols.map((c, i) => cel(c, vals[j][i], x)).join('')}<td><button class="btn ghost small" type="button" data-vgir="${esc(x.e.id)}">Abrir</button></td></tr>`).join('')}
      ${hay && suma.some((v) => v != null) ? pie(op.suma || 'Suma', suma) + (op.pies || []).map((p) => pie(p.t, p.l(suma), p.cls)).join('') : ''}</tbody></table></div>${hay && faltan ? `<p class="small muted" style="margin:6px 0 0">${faltan === 1 ? 'Una sociedad no tiene datos y no está' : faltan + ' sociedades no tienen datos y no están'} en la suma.</p>` : ''}`;
  };
  V.atar = (host) => host.querySelectorAll('[data-vgir]').forEach((b) => { b.onclick = () => V.irA(b.dataset.vgir); });
  /* Cifras de cada sociedad y del grupo: las mismas del consolidado (A.cifras.deEmpresa y las eliminaciones de Grupo empresarial) */
  V.cifras = async () => {
    const L = V.sociedades(), g = await V.leerGrupo(), el = (g && g.elim) || {};
    const X = await Promise.all(L.map(async (e) => { const [sim, pe] = await Promise.all([P().loadDataOf('simulador', e.id, { estricto: true }), P().puede('personas') ? P().loadDataOf('personas', e.id, { estricto: true }) : null]); const c0 = sim && sim.empresa ? A.cifras.desdeSim(sim, e) : null, c = c0 ? A.cifras.deEmpresa(sim, e, pe && pe.personas && pe.personas.length ? pe.personas.length : null) : null; const x = { e, nombre: V.nombre(e), sim, c }; if (c) ['ventas', 'ebitda', 'caja', 'deuda'].forEach((k) => { if (c0[k] == null && !c[k]) c[k] = null; }); return x; }));
    return { X, el };
  };
  const cols4 = () => { const f = A.cifras.eur, C = [['Ventas', 'ventas'], ['Beneficio del negocio (EBITDA)', 'ebitda'], ['Caja', 'caja'], ['Deuda', 'deuda']]; return C.map(([l, k]) => ({ l, f, suma: true, v: (x) => (x.c ? x.c[k] : null) })); };
  V.tablaCifras = (X, el, mas) => {
    const q = [n(el.ventas), n(el.margen), 0, n(el.prestamos)], hayE = q.some(Boolean), cs = cols4().concat(mas || []);
    return V.tabla(X, cs, { pies: hayE ? [{ t: 'Operaciones entre sociedades', l: (s) => s.map((v, i) => (i < 4 && q[i] ? -q[i] : null)) }, { t: 'Todo el grupo', cls: 'tot', l: (s) => s.map((v, i) => (i < 4 && v != null ? v - q[i] : null)) }] : [] }) + (hayE ? '' : '<p class="small muted" style="margin:6px 0 0">Suma sin descontar operaciones entre sociedades: no hay ninguna apuntada en <a href="' + V.enlace('operaciones') + '">Grupo empresarial</a>. Si se venden o se prestan entre ellas, la cifra del grupo es menor.</p>');
  };
  /* Tablero general del grupo: cada sociedad con sus cifras, su nota y lo primero que toca, con la liquidez por delante */
  async function tableroGrupo(m) {
    // Primero la foto del grupo; debajo, sociedad a sociedad
    const top = document.createElement('div'), F = document.createElement('div'), U = document.createElement('div'), N = document.createElement('div'); F.id = 'tbFoto'; F.className = 'stack'; U.id = 'tbFut'; U.className = 'stack'; N.className = 'fu-pes'; N.setAttribute('role', 'group'); N.setAttribute('aria-label', 'Qué se ve');
    N.innerHTML = '<button type="button" class="chip" data-p="foto">La foto de hoy</button><button type="button" class="chip" data-p="futuros">Futuros</button>'; m.replaceChildren(N, F, U, top);
    const ver = (k, pon) => { const fu = k === 'futuros'; F.hidden = top.hidden = fu; U.hidden = !fu; N.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === k))); if (pon) { try { history.replaceState(null, '', '#' + k); } catch (e) { /* sin historial */ } } if (fu && A.futuros && A.futuros.pintar) A.futuros.pintar(U); };
    N.querySelectorAll('button').forEach((b) => (b.onclick = () => ver(b.dataset.p, true))); addEventListener('hashchange', () => ver(location.hash === '#futuros' ? 'futuros' : 'foto')); ver(location.hash === '#futuros' ? 'futuros' : 'foto');
    if (A.foto && A.foto.pintar) A.foto.pintar(F); m = top;
    m.innerHTML = '<p class="muted mt">Leyendo las sociedades…</p>';
    const { X, el } = await V.cifras(), R = A.prioridad ? A.prioridad.CAPAS.map((c) => c.id) : [], gr = { stop: 0, warn: 1 };
    for (const x of X) { try { x.nota = await A.nota.calcularDe(x.e.id); } catch (err) { x.nota = null; } x.pend = x.nota && x.nota.hechos ? x.nota.hechos.filter((h) => h.st in gr).sort((a, b) => gr[a.st] - gr[b.st] || b.peso - a.peso).map((h) => ({ st: h.st, t: h.t, d: h.hacer })) : x.nota ? Object.entries(x.nota.mundos).flatMap(([k, w]) => (w.puntos || []).filter((p) => p.st in gr).map((p) => Object.assign({ capa: A.prioridad ? A.prioridad.capaDe(p, k) : '' }, p))).filter((p) => p.capa !== 'datos').sort((a, b) => gr[a.st] - gr[b.st] || R.indexOf(a.capa) - R.indexOf(b.capa) || n(b.peso) - n(a.peso)) : []; }
    const conCuentas = (x) => !!(x.c && x.c.ventas > 0);
    const coma = (v) => String(v.toFixed(1)).replace('.', ',') + '/10';
    m.innerHTML = `<section class="glass pad stack mt"><div class="eyebrow">Tablero general · todo el grupo</div><h1 class="tb-h1" style="margin:0">${esc(V.nombreGrupo())}, <em>sociedad a sociedad</em></h1>
        ${V.tablaCifras(X, el, [{ l: 'Nota', f: coma, v: (x) => (x.nota && conCuentas(x) ? x.nota.global : null), st: (x) => (x.nota.global >= 7 ? 'ok' : x.nota.global >= 5 ? 'warn' : 'stop') }, { l: 'Puntos en rojo', v: (x) => (x.nota && conCuentas(x) ? x.pend.filter((p) => p.st === 'stop').length : null) }])}
        <p class="small muted" style="margin:0">Cada nota es de su sociedad y solo cuenta lo que esa sociedad tiene cargado; sin ventas en sus cuentas no se enseña: el grupo no tiene una nota media, porque taparía a la que va mal.</p></section>
      <section class="glass pad stack mt"><div class="eyebrow">Lo primero en cada sociedad</div><div class="vg-prim">${X.map((x) => `<article><b>${esc(x.nombre)}</b>${x.pend.length ? `<ol>${x.pend.slice(0, 3).map((p) => `<li><i class="dotc ${p.st}"></i> ${esc(String(p.t).replace(/<[^>]+>/g, ''))}${p.d && !/^Toque /.test(p.d) ? `<small>${esc(String(p.d).replace(/<[^>]+>/g, ''))}</small>` : ''}</li>`).join('')}</ol>` : conCuentas(x) ? '<p class="small muted">Sin puntos en rojo ni en ámbar con los datos que tiene cargados.</p>' : '<p class="small muted">Sin cuentas con ventas no se puede valorar. Que no salga nada en rojo no quiere decir que esté bien.</p>'}<button class="btn ghost small" type="button" data-vgir="${esc(x.e.id)}">Abrir su tablero</button></article>`).join('')}</div>
        <p class="small muted" style="margin:0">Orden: primero la liquidez, después la rentabilidad y al final el crecimiento. Los riesgos societarios, fiscales y de solvencia de cada sociedad están en el <a href="mapa.html">mapa societario</a>.</p></section>`;
    V.atar(m);
  }
  async function libroGrupo(m) {
    m.innerHTML = '<p class="muted">Leyendo los libros…</p>';
    const X = await Promise.all(V.sociedades().map(async (e) => { const l = await P().loadDataOf('libro', e.id, { estricto: true }); return { e, nombre: V.nombre(e), caps: (l && l.caps) || [] }; })), fe = (x) => x.caps.map((c) => c.fecha).filter(Boolean).sort().pop();
    m.innerHTML = `<section class="glass pad stack"><div class="eyebrow">Libro corporativo · todo el grupo</div><h1 class="tb-h1" style="margin:0">Un libro <em>por sociedad</em></h1><p class="small" style="margin:0">Cada libro reúne los informes de su sociedad. El del conjunto es el informe del grupo: consolidado, comparativa, riesgos y objetivos. <a href="${V.enlace('consolidado')}">Ir a las cifras del grupo</a></p>
      ${V.tabla(X, [{ l: 'Capítulos', suma: true, v: (x) => x.caps.length }, { l: 'Incluidos en el libro', suma: true, v: (x) => x.caps.filter((c) => c.incl).length }, { l: 'Último informe', v: (x) => (fe(x) ? new Date(fe(x)).toLocaleDateString('es-ES') : null) }])}</section>`;
    V.atar(m);
  }
  const PROPIAS = { 'tablero.html': tableroGrupo, 'libro.html': libroGrupo };
  V.sinLeer = () => { const m = document.createElement('main'); m.className = 'wrap vg-pide'; m.innerHTML = '<section class="glass pad stack vg-elige"><h3 style="margin:0">No se han podido leer las sociedades del grupo</h3><p class="small" style="margin:0">Compruebe la conexión. No se ha cambiado nada.</p><button class="btn solid" type="button">Volver a intentarlo</button></section>'; m.querySelector('button').onclick = () => location.reload(); const b = barra(); if (b) { Array.from(b.parentNode.children).forEach((x) => { if (x !== b && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName)) x.hidden = true; }); b.after(m); } else document.body.prepend(m); };
  V.pedirModulo = (host, m) => V.pedir(host, m.nombre, MOTIVO[m.id]);
  const pagina = () => (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const barra = () => document.querySelector('.topbar, .pt-top');
  // Al entrar en un mundo con la vista de grupo: los que no se pueden sumar piden la sociedad; los demás llevan su franja
  V.entrar = async () => {
    const pg = pagina(), b = barra();
    // La auditoría de un cliente que es un grupo es una sola y está en su ficha: se abre directamente
    const cabG = V.cabecera(); if (pg === 'intervencion.html' && cabG && cabG.cliente) { P().ponerEmpresa(cabG.id); location.reload(); return false; }
    if (PIDEN[pg] || PROPIAS[pg]) {
      P().mountAccount(document.getElementById('account'));
      const m = document.createElement('main'); m.className = 'wrap vg-pide';
      if (b) { Array.from(b.parentNode.children).forEach((x) => { if (x !== b && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName)) x.hidden = true; }); b.after(m); } else document.body.prepend(m);
      if (PROPIAS[pg]) PROPIAS[pg](m).catch((e) => { console.error(e); m.innerHTML = '<p class="alert stop">No se ha podido leer alguna de las sociedades. Vuelva a cargar la página.</p>'; }); else V.pedir(m, PIDEN[pg]);
      return false;
    }
    if (/^(app|estrategia|personas|mesa)\.html$/.test(pg) && b && !document.querySelector('.vg-franja')) {
      const t = pg === 'app.html' ? 'Suma de las sociedades menos las operaciones internas. Puede simular; no se guarda. Las cifras se cambian en cada sociedad.' : pg === 'mesa.html' ? 'Cada tarea dice de qué sociedad es y se guarda en la suya; las que apunte aquí, en la cabecera.' : 'Las filas que se cambian se guardan en su sociedad; los resúmenes por sociedad son de consulta.';
      const f = document.createElement('div'); f.className = 'vg-franja small'; f.setAttribute('role', 'note'); f.innerHTML = `<b>${esc(V.nombreGrupo())} · ${V.sociedades().length} sociedades.</b> ${t}`;
      const panel = document.getElementById('stPanel') || document.getElementById('pePanel') || document.getElementById('msPanel'); if (panel) panel.before(f); else { f.classList.add('alta'); document.querySelector('main').prepend(f); }
    }
    return true;
  };
  V.chip = (f) => (V.activa() && f && f._soc ? `<span class="vg-soc">${esc(f._soc)}</span>` : '');
  A.vistaGrupo = V;
})(typeof window !== 'undefined' ? window : globalThis);
