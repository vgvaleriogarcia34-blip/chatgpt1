/* Atalaya 360° · Vista de grupo (plan Grupos): «Todo el grupo» como una empresa más del selector
   No guarda nada propio: junta al momento lo que tiene cada sociedad y, si se cambia una fila, la devuelve a la suya.
   Cada dato está en una sola sociedad; el grupo se calcula. Empresa virtual con el identificador ID: nunca entra en el
   registro de empresas (ni en el límite del plan, el consolidado, la cuota de IA o las notas).
   REGLAS de unión, una por módulo:
   · Listas (productos, ventas en camino, proveedores, áreas, puestos del organigrama, personas…): seguidas, cada fila con su
     sociedad. Al guardar, lo cambiado o borrado vuelve a su sociedad y lo nuevo va a la cabecera del grupo.
   · Ventas al propio grupo (fila con «intragrupo»): cuentan en la sociedad y no en el grupo.
   · Simulador: importes sumados, menos las eliminaciones de Grupo empresarial (las mismas cifras que su consolidado); días de
     cobro, existencias y pago ponderados por ventas. Es de consulta: se puede simular, no se guarda.
   · Lo que no se puede sumar (impuestos, valoración, tesorería semanal, plan…): no tiene regla y se pide elegir sociedad.
   Las funciones fundir, repartir y aplicar no usan el navegador (pruebas/vista-grupo.test.mjs). */
(function (raiz) {
  const ID = 'todo-el-grupo';
  const clon = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const n = (v) => (isFinite(+v) ? +v : 0);
  /* Listas de cada dato. «fuera»: campos que calcula la pantalla y no se guardan como cambio */
  const LISTAS = {
    estrategia: [
      { r: 'comercial.clientes', fuera: ['mc'] }, { r: 'comercial.productos', fuera: ['mc', 'ventas'] }, { r: 'comercial.oportunidades' }, { r: 'comercial.canales' }, { r: 'comercial.zonas' },
      { r: 'compras.proveedores' }, { r: 'personas.areas' }, { r: 'personas.organigrama.nodos', ids: true }
    ],
    personas: [{ r: 'personas', ids: true }, { r: 'puestos', ids: true }, { r: 'equipos', ids: true }]
  };
  // Lo que cada pantalla guarda para sí (pestaña abierta, año elegido): en el grupo se usa y no se guarda, sin aviso
  const DE_VISTA = ['vistaABC', 'anoProd', 'internas', '__vacio', 'firma'];
  // Módulos del sistema estratégico que se ven en grupo; los demás piden elegir sociedad, con su motivo
  const MODULOS = ['ventas', 'margen', 'comercial', 'marketing', 'expansion', 'compras', 'personas'];
  const MOTIVO = {
    tablero: 'Las cifras del grupo, con las operaciones internas ya eliminadas, están en «Grupo empresarial».',
    impuestos: 'Cada sociedad presenta sus impuestos: sumarlos daría una cifra que no existe.',
    valoracion: 'El valor del grupo no es la suma de los valores calculados por separado.',
    tesoreria: 'La caja de una sociedad no paga lo de otra sin un préstamo entre ellas.',
    presupuesto: 'Cada sociedad tiene su presupuesto y su versión activa.'
  };
  const PIDEN = { 'intervencion.html': 'La auditoría integral', 'libro.html': 'El libro corporativo', 'rumbo.html': 'Rumbo', 'mesa.html': 'La mesa de trabajo', 'tablero.html': 'El tablero general', 'reloj.html': 'El reloj de tiempos' };

  const coger = (o, r) => r.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const poner = (o, r, v) => { const p = r.split('.'), u = p.pop(); let a = o; p.forEach((k) => { if (!a[k] || typeof a[k] !== 'object') a[k] = {}; a = a[k]; }); a[u] = v; };
  const cadenas = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => cadenas(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cadenas(x, fn)])) : v);
  const limpia = (f, L, emp) => { const o = {}; Object.keys(f || {}).forEach((k) => { if (k[0] !== '_' && !(L.fuera || []).includes(k) && f[k] !== undefined) o[k] = emp ? cadenas(f[k], (s) => (s.endsWith('~' + emp) ? s.slice(0, -emp.length - 1) : s)) : f[k]; }); return o; };
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ---------- Unión ----------
     partes: [{ id, nombre, v }] con el dato de cada sociedad. Devuelve el dato del grupo y la base para saber después qué ha cambiado. */
  function fundir(clave, partes, op) {
    op = op || {};
    const datos = {}, base = { filas: {}, resto: null }, vistos = new Set(); let k = 0;
    if (clave === 'estrategia') { datos.comercial = { ejemplo: false, clientes: [], productos: [], oportunidades: [], canales: [], zonas: [], escenariosGuardados: [], palancas: { precio: 0, volumen: 0, costeVariable: 0, fijos: 0, mix: 0 }, objetivoAnual: 0, etapas: [], internas: [] }; datos.compras = { ejemplo: false, ahorroObjetivo: 0, proveedores: [] }; datos.personas = { areas: [], organigrama: { nodos: [], trazos: [], vacio: true } }; }
    else if (clave === 'personas') Object.assign(datos, { v: 1, personas: [], puestos: [], equipos: [] });
    partes.forEach((p) => {
      let v = clon(p.v); if (!v) return;
      if (op.limpiar) v = op.limpiar(v);
      const orig = clon(v);
      // Mismo identificador en dos sociedades (empresa creada desde plantilla): el de la segunda lleva su sociedad detrás
      const rep = new Set(); LISTAS[clave].filter((L) => L.ids).forEach((L) => (coger(v, L.r) || []).forEach((f) => { if (f && f.id != null) { if (vistos.has(f.id)) rep.add(f.id); } }));
      if (rep.size) v = cadenas(v, (s) => (rep.has(s) ? s + '~' + p.id : s));
      LISTAS[clave].forEach((L) => {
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
    base.resto = resto(clave, datos);
    return { datos, base };
  }
  // Lo que no son listas, para saber si se ha tocado algo que en el grupo no se guarda
  function resto(clave, d) {
    const o = {}; const mods = clave === 'estrategia' ? ['comercial', 'compras', 'personas'] : [''];
    mods.forEach((m) => { const v = clon(m ? d[m] : d) || {}; LISTAS[clave].forEach((L) => { const p = L.r.split('.'); if (m) { if (p.shift() !== m) return; } let a = v; while (p.length > 1 && a) a = a[p.shift()]; if (a) delete a[p[0]]; }); DE_VISTA.forEach((x) => delete v[x]); if (v.organigrama) { delete v.organigrama.vacio; delete v.organigrama.firma; if (!Object.keys(v.organigrama).length || !(v.organigrama.trazos || []).length) delete v.organigrama; } Object.keys(v).forEach((x) => { if (v[x] === undefined) delete v[x]; }); o[m || 'todo'] = v; });
    return JSON.stringify(o);
  }

  /* ---------- Vuelta: qué se ha cambiado y de quién es ----------
     Devuelve { ops: { empresa: [{ r, tipo: 'cambia' | 'quita' | 'nueva', orig, fila }] }, resto: true si se ha tocado algo que no se guarda } */
  function repartir(clave, base, ahora, cabecera) {
    const ops = {}, vivas = new Set(), mete = (e, o) => (ops[e] = ops[e] || []).push(o);
    LISTAS[clave].forEach((L) => {
      const l = coger(ahora, L.r); if (!Array.isArray(l)) return;
      l.forEach((f) => {
        const b = f && f._k != null && base.filas[f._k];
        if (!b) { if (f) mete(cabecera, { r: L.r, tipo: 'nueva', fila: limpia(f, L, cabecera), viva: f }); return; }
        vivas.add(+f._k);
        const a = limpia(f, L, b.emp), o = limpia(b.orig, L), campos = {}; if (f._dx && a.x != null) a.x -= f._dx;
        new Set(Object.keys(a).concat(Object.keys(o))).forEach((c) => { if (!igual(a[c], o[c])) campos[c] = a[c] === undefined ? null : a[c]; });
        if (Object.keys(campos).length) mete(b.emp, { r: L.r, tipo: 'cambia', orig: b.orig, campos, k: +f._k });
      });
      Object.keys(base.filas).forEach((k) => { const b = base.filas[k]; if (b.r === L.r && !vivas.has(+k)) mete(b.emp, { r: L.r, tipo: 'quita', orig: b.orig, k: +k }); });
    });
    return { ops, resto: resto(clave, ahora) !== base.resto };
  }
  /* Aplica esas operaciones sobre lo que tiene guardado la sociedad AHORA (no sobre lo que se leyó): cada fila se busca por
     su contenido o su identificador. Lo que otra persona haya cambiado entretanto no se pisa: se devuelve en «fallidas». */
  function aplicar(v, ops) {
    v = clon(v) || {}; const fallidas = [];
    ops.forEach((o) => {
      let l = coger(v, o.r); if (!Array.isArray(l)) { l = []; poner(v, o.r, l); }
      const m = o.r.split('.')[0]; if (v[m] && v[m].ejemplo === true) { v[m].ejemplo = false; l.length = 0; }
      if (o.tipo === 'nueva') { l.push(o.fila); if (o.r === 'personas.organigrama.nodos') delete v.personas.organigrama.vacio; return; }
      let i = l.findIndex((f) => igual(f, o.orig)); const id = o.orig.id != null ? 'id' : o.orig.ref != null ? 'ref' : null;
      if (i < 0 && id && o.tipo === 'cambia') { i = l.findIndex((f) => f && f[id] === o.orig[id]); if (i >= 0 && Object.keys(o.campos).some((c) => !igual(l[i][c], o.orig[c]) && !igual(l[i][c], o.campos[c]))) i = -1; }
      if (i < 0) { fallidas.push(o); return; }
      if (o.tipo === 'quita') l.splice(i, 1); else l[i] = Object.assign({}, l[i], o.campos);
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

  const V = { ID, LISTAS, MODULOS, fundir, repartir, aplicar, sumarSim };
  if (typeof module !== 'undefined' && module.exports) { module.exports = V; return; }

  /* ================= En el navegador ================= */
  const A = (raiz.Atalaya = raiz.Atalaya || {}), P = () => A.platform;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  V.sociedades = () => (P() && P().empresas ? P().empresas.reales().filter((e) => e.rol !== 'cliente') : []);
  V.disponible = () => !!(P() && P().user && P().planGrupo && P().planGrupo() && V.sociedades().length > 1);
  V.activa = () => !!(P() && P().empresaId && P().empresaId() === ID);
  V.nombre = (e) => (e && (e.sociedadNombre || e.nombre)) || '';
  V.cabecera = () => { const l = V.sociedades(); return l.find((e) => e.rol === 'holding') || l[0] || null; };
  V.ficha = () => { const c = V.cabecera() || {}; return { id: ID, virtual: true, nombre: 'Todo el grupo', rol: 'grupo', participacion: 100, sector: c.sector, datosReales: true, datosRealesTs: '2021-01-01T00:00:00.000Z' }; };
  // La empresa a la que se apunta una consulta de IA hecha desde la vista de grupo, y la dueña del mapa societario
  V.real = (id) => (id === ID ? (V.cabecera() || { id: 'principal' }).id : id);
  V.delMapa = (e) => { if (!e || (e.id !== ID && !(e.mapaSoc && e.rol === 'filial'))) return e; const c = V.cabecera(); return c && c.mapaSoc ? c : e.id === ID ? c : e; };

  const BASE = {}; let cola = Promise.resolve(), avisado = 0;
  const avisa = (t, ms) => { if (P().toast) P().toast(t, ms || 7000); };
  V.leer = async (clave) => {
    if (!LISTAS[clave] && clave !== 'simulador') return null;
    const L = V.sociedades(), fallos = [];
    const partes = await Promise.all(L.map(async (e) => { let v = null; try { v = await P().loadDataOf(clave, e.id, { estricto: true }); } catch (x) { fallos.push(V.nombre(e)); } return { id: e.id, nombre: V.nombre(e), v, e }; }));
    // Un grupo al que le falta una sociedad no es el grupo: se dice, nunca se suma en silencio
    if (fallos.length) avisa(`No se ha podido leer ${fallos.join(', ')}: lo que ve no incluye ${fallos.length > 1 ? 'esas sociedades' : 'esa sociedad'}. Vuelva a cargar la página.`, 20000);
    if (clave === 'simulador') {
      let g = null; try { g = await P().loadDataOf('grupo', 'principal', { estricto: true }); } catch (x) { g = null; }
      let pe = null; if (P().puede('personas')) pe = await Promise.all(L.map((e) => P().loadDataOf('personas', e.id)));
      partes.forEach((p, i) => { const np = pe && pe[i] && Array.isArray(pe[i].personas) && pe[i].personas.length ? pe[i].personas.length : null; p.c = p.v && p.v.empresa && (!A.SECTORS || A.SECTORS[p.v.sector]) && A.cifras ? A.cifras.deEmpresa(p.v, p.e, np) : null; });
      return sumarSim(partes, g && g.elim, A.simVacio('Todo el grupo'));
    }
    // Lo que queda del ejemplo en una sociedad que aún lo permite no entra en el grupo
    const S = A.strat, limpiar = clave === 'estrategia' && S && S.quitarEjemplo ? (v) => { ['comercial', 'compras', 'personas'].forEach((k) => { if (v[k]) v[k] = S.quitarEjemplo(k, v[k]) || v[k]; }); return v; } : null;
    const r = fundir(clave, partes, { limpiar }); BASE[clave] = r.base; return r.datos;
  };
  V.guardar = (clave, obj) => {
    if (clave === 'simulador' || !LISTAS[clave] || !obj || !BASE[clave]) return Promise.resolve();
    const base = BASE[clave], cab = V.cabecera(), { ops, resto: otro } = repartir(clave, base, obj, cab.id);
    if (otro && Date.now() - avisado > 15000) { avisado = Date.now(); avisa('Eso no se guarda en la vista de grupo: solo las filas de las tablas, cada una en su sociedad. Para cambiarlo, elija la sociedad arriba.'); }
    const nom = (id) => V.nombre(V.sociedades().find((e) => e.id === id) || cab);
    // Las filas nuevas quedan marcadas ya, para que el siguiente guardado no las duplique
    Object.entries(ops).forEach(([emp, l]) => l.forEach((o) => { if (o.tipo === 'nueva') { const k = Math.max(0, ...Object.keys(base.filas).map(Number)) + 1; base.filas[k] = { emp, r: o.r, orig: clon(o.fila) }; Object.assign(o.viva, { _emp: emp, _soc: nom(emp), _k: k }); delete o.viva; avisa(`La fila nueva se ha guardado en ${nom(emp)}, la cabecera del grupo.`); } else if (o.tipo === 'quita') delete base.filas[o.k]; else { base.filas[o.k] = Object.assign({}, base.filas[o.k], { orig: Object.assign({}, base.filas[o.k].orig, o.campos) }); } }));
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
  V.irA = (id) => P().empresas.cambiar(id);
  V.pedir = (host, que, motivo) => {
    host.innerHTML = `<section class="glass pad stack vg-elige"><div class="eyebrow">Vista de grupo</div><h3 style="margin:0">${esc(que)}: elija una sociedad</h3><p class="small" style="margin:0">${esc(motivo || 'Esto se trabaja sociedad a sociedad: sumarlo daría una cifra equivocada.')}</p>
      <div class="row" style="flex-wrap:wrap">${V.sociedades().map((e) => `<button class="btn" type="button" data-vgir="${esc(e.id)}">${esc(V.nombre(e))}</button>`).join('')}</div>
      <p class="small" style="margin:0"><a href="grupo.html#consolidado">Ver las cifras del grupo en «Grupo empresarial»</a></p></section>`;
    host.querySelectorAll('[data-vgir]').forEach((b) => { b.onclick = () => V.irA(b.dataset.vgir); });
  };
  V.pedirModulo = (host, m) => V.pedir(host, m.nombre, MOTIVO[m.id]);
  const pagina = () => (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const barra = () => document.querySelector('.topbar, .pt-top');
  // Al entrar en un mundo con la vista de grupo: los que no se pueden sumar piden la sociedad; los demás llevan su franja
  V.entrar = async () => {
    const pg = pagina(), b = barra();
    if (PIDEN[pg]) {
      P().mountAccount(document.getElementById('account'));
      const m = document.createElement('main'); m.className = 'wrap vg-pide';
      if (b) { Array.from(b.parentNode.children).forEach((x) => { if (x !== b && !/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(x.tagName)) x.hidden = true; }); b.after(m); } else document.body.prepend(m);
      V.pedir(m, PIDEN[pg]); return false;
    }
    if (/^(app|estrategia|personas)\.html$/.test(pg) && b && !document.querySelector('.vg-franja')) {
      const t = pg === 'app.html' ? 'Suma de las sociedades menos las operaciones internas. Puede simular; no se guarda. Las cifras se cambian en cada sociedad.' : 'Cada fila dice de qué sociedad es y se guarda en la suya. Lo demás es de consulta.';
      const f = document.createElement('div'); f.className = 'vg-franja small'; f.setAttribute('role', 'note'); f.innerHTML = `<b>Todo el grupo · ${V.sociedades().length} sociedades.</b> ${t}`;
      const panel = document.getElementById('stPanel') || document.getElementById('pePanel'); if (panel) panel.before(f); else { f.classList.add('alta'); document.querySelector('main').prepend(f); }
    }
    return true;
  };
  V.chip = (f) => (V.activa() && f && f._soc ? `<span class="vg-soc">${esc(f._soc)}</span>` : '');
  A.vistaGrupo = V;
})(typeof window !== 'undefined' ? window : globalThis);
