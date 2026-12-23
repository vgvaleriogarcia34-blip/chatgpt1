/* Atalaya 360° · Carpeta de la empresa (servicio común y su panel)
 *
 * Cada empresa de la cuenta (la principal, cada cliente de la cartera, cada sociedad) puede tener UNA carpeta conectada
 * de la que Atalaya toma sus documentos y los lleva a cada mundo. Va encima de js/carpeta.js (conexión local o Google
 * Drive, recorrido, huellas y comparación con el registro).
 *
 * Dónde se guarda (por empresa, no por mundo): en los documentos del Mapa societario de la empresa (/api/mapa/<empresa>),
 * abiertos en todos los planes. «config/carpeta» es la conexión (la misma que usa la píldora del mapa: una sola carpeta) y
 * «archivos/<id>» el registro de lo ya tratado, con su huella, su destino y su estado. Así cualquier mundo puede leerlos,
 * borrar la empresa borra su carpeta y «Descargar todos mis datos» la incluye.
 *
 * Reparto (primero el nombre y la extensión; después el contenido, en el navegador; la IA solo para lo que sigue dudoso):
 *   escrituras → cola de escrituras del Mapa societario (se leen y se aplican allí, propuesta a propuesta)
 *   cuentas y balances → simulador y sistema estratégico (Origen de datos)
 *   listados de ventas, compras, clientes, stock… → sistema estratégico
 *   plantilla → sistema estratégico y personas
 *   transcripciones y actas de reunión → auditoría integral, Escucha (con «¿Quién es quién?»)
 *   otros documentos → documento de contexto del sistema estratégico
 *   lo demás → «No reconocido»
 * Lo que el plan no abre no se alimenta («No incluido en su plan») y no se apunta en el registro, para cuando cambie de plan.
 *
 * Cada página aporta lo que sabe hacer ella misma (manejar): la auditoría, las transcripciones; el sistema estratégico, su
 * Origen de datos con «Deshacer esta carga». En las demás páginas el sistema estratégico se usa sin verse (marco oculto) y
 * lo que necesita su propia pantalla (escrituras, transcripciones) queda «pendiente» en el registro y se termina allí.
 *
 * API (window.Atalaya.carpetaEmpresa):
 *   bloqueo(emp) · estado(emp) · conectar(emp, tipo) · desconectar(emp) · listar(emp, avisar)
 *   clasificarNombre(ruta) · destinoMapa(ruta) · incluido(destino) · preparar(emp, lista) · ejecutar(plan, o)
 *   panel(emp, o) · control(host, emp, o) · ofrecer(empresa) · manejar(destino, fn) · enEstrategia(files, emp) · aPersonas(rows, emp)
 */
(function () {
  'use strict';
  const A = (window.Atalaya = window.Atalaya || {});
  const P = () => A.platform;
  const AC = () => window.AtalayaCarpeta;
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const consultas = (n) => (n === 1 ? 'una consulta' : `unas ${n} consultas`);
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_.\-]+/g, ' ');
  const fechaHora = (iso) => { try { return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); } };
  const toast = (t) => { const p = P(); if (p && p.toast) p.toast(t, 5000); };

  /* ---------- Destinos ---------- */
  const ORDEN = ['escritura', 'cuentas', 'listado', 'plantilla', 'transcripcion', 'documento', 'dudoso'];
  const ESTRATEGIA = ['cuentas', 'listado', 'plantilla', 'documento'];
  const puede = (f) => { const p = P(); return !p || !p.puede || p.puede(f); };
  const soloMapa = () => { const p = P(); return !!(p && p.soloMapa && p.soloMapa()); };
  // ¿El plan abre el mundo al que va este destino?
  function incluido(d) {
    if (d === 'escritura') return true;
    if (soloMapa()) return false;
    if (d === 'cuentas') return true; // simulador en todos los planes completos
    if (d === 'transcripcion') return puede('intervencion');
    if (d === 'dudoso') return true;
    return puede('estrategia');
  }
  function DEST(d) {
    const est = puede('estrategia'), per = puede('personas');
    return ({
      escritura: { n: 'Escrituras', va: 'Mapa societario · cola de escrituras', nota: 'Se leen en el Mapa societario: cada propuesta se aplica solo al confirmarla.', pag: 'mapa.html' },
      cuentas: { n: 'Cuentas y balances', va: est ? 'Simulador y sistema estratégico' : 'Simulador', nota: 'Los ejercicios que trae el archivo sustituyen a los mismos años ya cargados.', pag: 'app.html#empresa' },
      listado: { n: 'Listados de ventas, compras, clientes o stock', va: 'Sistema estratégico · Origen de datos', nota: 'Se reconocen por sus columnas y van a los módulos que los usan.', pag: 'estrategia.html#origen' },
      plantilla: { n: 'Plantilla', va: per ? 'Sistema estratégico y Personas y equipos' : 'Sistema estratégico', nota: per ? 'En personas solo se dan de alta las personas y puestos que no estén.' : '', pag: per ? 'personas.html' : 'estrategia.html#origen' },
      transcripcion: { n: 'Transcripciones y actas de reunión', va: 'Auditoría integral · Escucha', nota: 'Entran pendientes de «¿Quién es quién?»: no se audita nada hasta que usted lo confirme.', pag: 'intervencion.html#escucha' },
      documento: { n: 'Otros documentos', va: 'Sistema estratégico · documento de contexto', nota: 'Se citan en los informes y sirven de contexto al asistente.', pag: 'estrategia.html#origen' },
      dudoso: { n: 'Por clasificar con IA', va: 'Según lo que diga la IA', nota: 'Ni el nombre ni el contenido dicen qué son.' }
    })[d] || { n: 'No reconocido', va: 'No se usa' };
  }

  /* ---------- Clasificador: nombre y extensión ---------- */
  const EXT = (r) => ((String(r).match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase();
  const TABLA = ['xlsx', 'xls', 'ods', 'csv', 'tsv'], TEXTO = ['txt', 'md', 'json'], SUB = ['srt', 'vtt'], DOC = ['pdf', 'docx'], IMG = ['jpg', 'jpeg', 'png', 'webp'];
  const RX = {
    escritura: /\b(escritur\w*|constituc\w*|notari\w*|protocolo|estatutos?|poderes|apoderamiento|ampliacion|reduccion de capital|compraventa de participaciones|fusion|escision|transformacion|disolucion|nombramiento)\b/,
    transcripcion: /\b(transcrip\w*|reunion\w*|acta de (la )?reunion|entrevista\w*|sesion\w*|llamada\w*|conversacion\w*|grabacion\w*)\b/,
    cuentas: /\b(cuentas?|balances?|pyg|p y g|perdidas y ganancias|cuenta de resultados|sumas y saldos|estados financieros|resultados)\b/,
    plantilla: /\b(plantilla|empleados|trabajadores|personal|organigrama|rrhh|recursos humanos)\b/,
    listado: /\b(ventas|compras|clientes|proveedores|stock|existencias|inventario|articulos|productos|facturas|facturacion|cobros|pagos|pedidos|extracto|banco|oportunidades|pipeline|horas|tarifas|cartera)\b/
  };
  // Destino por el nombre: uno de ORDEN, o null (extensión que Atalaya no lee)
  function clasificarNombre(ruta) {
    const e = EXT(ruta), n = norm(String(ruta).split('/').pop().replace(/\.[^.]+$/, ''));
    if (![...TABLA, ...TEXTO, ...SUB, ...DOC, ...IMG].includes(e)) return null;
    if (SUB.includes(e)) return 'transcripcion';
    if (IMG.includes(e)) return 'escritura'; // una foto solo puede ser una escritura escaneada (como en el mapa)
    if (DOC.includes(e) && RX.escritura.test(n)) return 'escritura';
    if (!TABLA.includes(e) && RX.transcripcion.test(n)) return 'transcripcion';
    if (RX.cuentas.test(n)) return 'cuentas';
    if (TABLA.includes(e) && RX.plantilla.test(n)) return 'plantilla';
    if (TABLA.includes(e)) return 'listado'; // el sistema estratégico reconoce cada tabla por sus columnas
    return 'dudoso';
  }
  // Lo que la píldora del mapa toma de la carpeta: escrituras (y las cuentas en el plan Mapa societario). Un PDF o una
  // imagen sin pista en el nombre se queda en el mapa como hasta ahora (se revisa en su cola antes de gastar IA).
  function destinoMapa(ruta) {
    const c = clasificarNombre(ruta);
    if (c === 'escritura') return 'escritura';
    if (c === 'cuentas') return soloMapa() ? 'cuentas' : null;
    if (c === 'dudoso' && /\.(pdf|jpe?g|png|webp)$/i.test(ruta)) return 'escritura';
    return null;
  }
  // Qué es para los demás mundos (o null si no se reconoce por el nombre): para explicarlo en el mapa
  function otroMundo(ruta) { const c = clasificarNombre(ruta); return c && c !== 'dudoso' && c !== 'escritura' && !destinoMapa(ruta) ? c : null; }

  /* ---------- Contenido (en el navegador, sin IA) ---------- */
  const cargados = {};
  function script(src) {
    if (!cargados[src]) cargados[src] = new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('No se ha podido cargar el lector de documentos.')); document.head.appendChild(s); });
    return cargados[src];
  }
  async function textoDe(file) {
    const e = EXT(file.name);
    if (TEXTO.includes(e) || SUB.includes(e)) return (await file.text()).slice(0, 200000);
    if (!DOC.includes(e)) return '';
    if (!(A.docs && A.docs.read)) await script('js/docs.js');
    try { const d = await A.docs.read(file); return String(d.texto || '').slice(0, 200000); } catch (x) { return ''; }
  }
  // Dos voces o más y seis turnos de palabra: una conversación (la Escucha la separa después de verdad)
  function hablantes(t) {
    const voces = new Set(); let turnos = 0;
    String(t).split(/\r?\n/).forEach((l) => { const m = l.match(/^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\]?\s*[-–]?\s*)?([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñü.' -]{0,40}?)\s*:\s+\S/); if (m) { voces.add(m[1].trim().toLowerCase()); turnos++; } });
    return voces.size >= 2 && turnos >= 6;
  }
  const cuenta = (t, rx) => (norm(t).match(rx) || []).length;
  function porContenido(texto, ext, previo) {
    if (hablantes(texto)) return 'transcripcion';
    if (ext === 'pdf' && cuenta(texto.slice(0, 30000), /\b(ante mi|notario|protocolo|escritura|comparecen|otorgan)\b/g) >= 2) return 'escritura';
    if (cuenta(texto.slice(0, 30000), /\b(activo no corriente|pasivo corriente|patrimonio neto|perdidas y ganancias|cuenta de resultados|importe neto de la cifra de negocios)\b/g) >= 2) return 'cuentas';
    if (previo === 'transcripcion') return texto.trim().length > 40 ? 'documento' : null; // se llamaba «reunión» pero no separa voces
    const n = texto.replace(/\s+/g, ' ').trim().length;
    if (n < 40) return null;
    return n < 400 ? 'documento' : 'dudoso';
  }

  /* ---------- Almacenamiento: los documentos del mapa de la empresa ---------- */
  const ruta = (emp, r) => `/mapa/${encodeURIComponent(emp)}${r || ''}`;
  async function leerConfig(emp) { try { const r = await P().api(ruta(emp, '/d/config/carpeta')); return (r && r.v) || {}; } catch (e) { return {}; } }
  async function guardarConfig(emp, cambios, reemplazar) {
    const v = reemplazar ? cambios : Object.assign(await leerConfig(emp), cambios);
    await P().api(ruta(emp, '/d/config/carpeta'), { method: 'PUT', body: JSON.stringify({ v }) });
    try { window.dispatchEvent(new CustomEvent('atalaya:carpeta', { detail: { emp, cfg: v } })); } catch (e) { /* sin eventos */ }
    return v;
  }
  async function registro(emp) { try { const r = await P().api(ruta(emp, '/c/archivos')); return Object.values((r && r.docs) || {}); } catch (e) { return []; } }
  async function apuntar(emp, docs) { if (!Object.keys(docs).length) return; await P().api(ruta(emp, '/lote'), { method: 'POST', body: JSON.stringify({ docs }) }); }

  function bloqueo(emp) {
    if (!AC()) return 'La carpeta de la empresa no está disponible en esta página.';
    const p = P(); if (!p) return 'Sin el servidor de Atalaya no se puede llevar el registro de la carpeta.';
    const e = p.empresas && p.empresas.lista ? p.empresas.lista().find((x) => x.id === emp) : null;
    if (emp === 'modelo' || (e && e.modelo)) return 'La empresa modelo no conecta carpetas: sus datos son un ejemplo guardado en este navegador.';
    return AC().bloqueo(emp);
  }
  const nombreDe = (emp) => { const p = P(), e = p && p.empresas && p.empresas.lista ? p.empresas.lista().find((x) => x.id === emp) : null; return (e && e.nombre) || 'la empresa'; };
  async function estado(emp) { const [cfg, reg] = await Promise.all([leerConfig(emp), registro(emp)]); return { cfg, reg }; }
  async function conectar(emp, tipo) {
    const r = tipo === 'drive' ? await AC().conectarDrive(toast) : await AC().conectarLocal(emp);
    if (!r) return null;
    await guardarConfig(emp, Object.assign({ id: null, archivos: null, perdidos: null }, r.conexion, { conectada: new Date().toISOString() }));
    return r;
  }
  async function desconectar(emp) { await AC().olvidar(emp); if (AC().olvidarToken) AC().olvidarToken(); await guardarConfig(emp, {}, true); }
  // Lista de la carpeta. En Drive, lo que el usuario elija en el selector se suma a la conexión (ids y nombres) y lo que ya no
  // se puede abrir se apunta para enseñarlo. o.silencioso: sin ventanas (comprobación al abrir Atalaya)
  async function listar(emp, avisar, o) {
    const cfg = await leerConfig(emp); if (!cfg.tipo) return null;
    const antes = JSON.stringify(cfg.archivos || []);
    const L = await AC().listar(cfg, emp, avisar || toast, o);
    if (cfg.tipo === 'drive' && L) { const cambios = { perdidos: (L.perdidos || []).slice(0, 40) }; if (JSON.stringify(cfg.archivos || []) !== antes) cambios.archivos = cfg.archivos; try { await guardarConfig(emp, cambios); } catch (e) { /* se verá en la próxima */ } }
    return L;
  }
  // «Añadir archivos nuevos de la carpeta» (Drive): el selector dentro de la carpeta
  async function anadir(emp) {
    const cfg = await leerConfig(emp); if (cfg.tipo !== 'drive') return null;
    const r = await AC().anadirDrive(cfg, toast); if (!r) return null;
    await guardarConfig(emp, { archivos: r.conexion.archivos, perdidos: (r.lista.perdidos || []).slice(0, 40) });
    return r.lista;
  }

  /* ---------- Lo que sabe hacer cada página ---------- */
  const MAN = {};
  const manejar = (d, fn) => { MAN[d] = fn; };
  // ¿Se puede terminar aquí un destino «pendiente» de otra página?
  // El sistema estratégico, solo en su página (S.__vivo): en las demás, js/calculo-mundos.js carga su motor sin pantalla para
  // calcular la nota (origen.js incluido, que se apunta aquí) y, según cuándo termine de cargarse, la carga iría a ese motor sin
  // Origen de datos que pintar y fallaría archivo a archivo. Ahí se usa el marco oculto (enEstrategia).
  const aqui = (d, emp) => !!MAN[d] && (d !== 'estrategia' || (emp === P().empresaId() && !!(A.strat && A.strat.__vivo))) && (d !== 'transcripcion' || emp === P().empresaId());

  /* Sistema estratégico sin verse: su Origen de datos en un marco oculto, trabajando con la empresa «emp» (la pestaña la
     toma de la sesión al cargar; se devuelve la de antes en cuanto el marco ha arrancado). Guarda en esa empresa. */
  const SACT = 'atalaya.empresa.tab';
  function enEstrategia(files, emp) {
    return new Promise((ok, ko) => {
      const p = P(), antes = (() => { try { return sessionStorage.getItem(SACT); } catch (e) { return null; } })();
      const cambiar = emp && p && emp !== p.empresaId();
      if (cambiar) { try { sessionStorage.setItem(SACT, JSON.stringify(emp)); } catch (e) { /* sin sesión */ } }
      const volver = () => { if (cambiar) { try { if (antes == null) sessionStorage.removeItem(SACT); else sessionStorage.setItem(SACT, antes); } catch (e) { /* sin sesión */ } } };
      const fr = document.createElement('iframe');
      fr.src = 'estrategia.html#origen'; fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.title = 'Origen de datos';
      fr.style.cssText = 'position:fixed;width:2px;height:2px;left:-50px;top:-50px;opacity:0;border:0;pointer-events:none';
      document.body.appendChild(fr);
      const fin = (f, v) => { clearInterval(t); volver(); setTimeout(() => fr.remove(), 300); f(v); };
      let n = 0, devuelta = false;
      const t = setInterval(async () => {
        n++;
        let W = null; try { W = fr.contentWindow; } catch (e) { /* aún cargando */ }
        const Pf = W && W.Atalaya && W.Atalaya.platform;
        if (!devuelta && Pf && Pf.empresaId) { devuelta = true; volver(); }
        const St = W && W.Atalaya && W.Atalaya.strat;
        if (St && St.listo && St.state && St.origenCargar) {
          clearInterval(t);
          if (cambiar && Pf.empresaId() !== emp) return fin(ko, new Error('El sistema estratégico no ha abierto la empresa indicada.'));
          try { const r = await St.origenCargar(files); r.TIPOS = W.Atalaya.C360_TIPOS || {}; fin(ok, r); } catch (e) { fin(ko, e); }
        } else if (n > 150) fin(ko, new Error('El sistema estratégico no ha respondido. Compruebe que su plan lo incluye y vuelva a probar.'));
      }, 200);
    });
  }
  /* Plantilla → personas: alta de quien no esté, con su puesto y área (no se borra a nadie) */
  async function aPersonas(rows, emp) {
    const p = P(); emp = emp || (p && p.empresaId()) || 'principal';
    const k = p && p.k ? p.k('atalaya.personas.v1', emp) : 'atalaya.personas.v1';
    let st = null; try { st = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { /* sin almacenamiento */ }
    if (p) { try { const r = await p.loadDataOf('personas', emp); if (r) st = r; } catch (e) { /* sin servidor */ } }
    st = Object.assign({ v: 1, personas: [], puestos: [], equipos: [] }, st || {});
    ['personas', 'puestos', 'equipos'].forEach((x) => { if (!Array.isArray(st[x])) st[x] = []; });
    const n0 = st.personas.length, q0 = st.puestos.length, id = (x) => x + Math.random().toString(36).slice(2, 9), hoy = new Date().toISOString().slice(0, 10);
    rows.filter((r) => r.nombre && String(r.nombre).trim()).forEach((r) => {
      const nombre = String(r.nombre).trim(), area = r.area ? String(r.area).trim() : '', pu = r.puesto ? String(r.puesto).trim() : '';
      let q = pu ? st.puestos.find((x) => x.nombre.toLowerCase() === pu.toLowerCase()) : null;
      if (pu && !q) { q = { id: id('q'), nombre: pu, area, mision: '', disc: null, roles: [], critico: false, sucesor: '' }; st.puestos.push(q); }
      if (!st.personas.some((x) => x.nombre.toLowerCase() === nombre.toLowerCase())) st.personas.push({ id: id('p'), nombre, puestoId: q ? q.id : '', area, responsable: '', alta: hoy, consentimiento: false });
    });
    try { localStorage.setItem(k, JSON.stringify(st)); } catch (e) { /* sin almacenamiento */ }
    if (p) { try { await p.saveDataOf('personas', emp, st); } catch (e) { /* queda en local */ } }
    return { personas: st.personas.length - n0, puestos: st.puestos.length - q0 };
  }
  /* Esencial (sin sistema estratégico): las cuentas van solo al simulador, con el mismo lector de cuentas */
  async function enSimulador(files, emp) {
    for (const s of ['js/sectors.js', 'js/engine.js', 'js/docs.js', 'js/financials.js']) if (!document.querySelector(`script[src="${s}"]`)) await script(s);
    const p = P(); let sim = await p.loadDataOf('simulador', emp);
    if (!sim || (A.simEsEjemplo && A.simEsEjemplo(sim))) sim = A.simVacio ? A.simVacio(nombreDe(emp), (sim && sim.sector) || 'industria') : { empresa: {} };
    const out = [];
    for (const f of files) {
      try {
        const fin = await A.fin.fromFile(f);
        if (!fin || !fin.anios || !fin.anios.length) throw new Error('No se han reconocido ejercicios.');
        const H = sim.historico && !sim.historico.ejemplo ? sim.historico : { anios: [] };
        fin.anios.forEach((a) => { const t = H.anios.find((x) => x.anio === a.anio); if (t) Object.assign(t, a); else H.anios.push(a); });
        H.anios.sort((a, b) => a.anio - b.anio); delete H.ejemplo; sim.historico = H;
        try { A.fin.applyToState(sim, A.fin.analyze(H)); } catch (e) { /* cuentas incompletas: se guardan igualmente */ }
        if (sim.empresa && +sim.empresa.ventas > 0) { sim.ejemplo = false; sim.sinDatos = false; }
        out.push({ nombre: f.name, archivo: f.__atalayaArchivo, estado: 'ok', cargas: [{ tipo: 'cuentas', txt: `${fin.anios.length} año(s) de cuentas (${fin.anios.map((a) => a.anio).join(', ')})` }] });
      } catch (e) { out.push({ nombre: f.name, archivo: f.__atalayaArchivo, estado: 'error', error: e.message, cargas: [] }); }
    }
    await p.saveDataOf('simulador', emp, sim);
    return { out, plantilla: null };
  }

  /* ---------- Preparar: listar, comparar con el registro y decidir el destino de lo nuevo o modificado ---------- */
  async function iaInfo(emp) { try { const r = await P().api(ruta(emp, '/ia')); const c = r && r.cuota && r.cuota.cuenta; return { ia: !!(r && r.ia), quedan: c ? Math.max(0, Math.floor(c.limite - c.usado)) : null }; } catch (e) { return { ia: false, quedan: null }; } }
  function costeDe(it) {
    if (it.destino === 'escritura') return IMG.includes(EXT(it.ruta)) ? 3 : 2;
    if (it.destino === 'cuentas' && DOC.includes(EXT(it.ruta))) return 1;
    if (it.destino === 'dudoso') return 1;
    return 0;
  }
  async function preparar(emp, lista) {
    const reg = await registro(emp), enLista = new Set();
    // Un «pendiente» que se puede terminar en esta página vuelve a contar como por hacer (con su lectura anterior, si la hubo)
    const regDiff = reg.map((a) => (a.estado === 'pendiente' && aqui(a.destino, emp) ? a.antes || null : a)).filter(Boolean);
    // Una extensión que Atalaya no lee no se abre ni se le saca la huella (puede ser un vídeo o una copia enorme)
    const res = await AC().comparar(lista, { clasificar: (r) => clasificarNombre(r), registro: regDiff });
    for (const x of lista || []) enLista.add(await AC().idArchivo(x.clave || x.ruta)); // en Drive, por el id de Drive (como comparar)
    const items = [];
    for (const x of [...res.nuevos, ...res.modificados]) {
      const it = { id: x.id, ruta: x.ruta, huella: x.huella, previo: x.previo, destino: x.destino === 'desconocido' ? null : x.destino, file: null };
      try { it.file = await x.archivo(); } catch (e) { it.error = 'No se ha podido leer el archivo de la carpeta.'; }
      // Lo que el nombre no deja claro (o una «reunión» que hay que comprobar que separa voces) se mira por dentro
      if (it.file && (it.destino === 'dudoso' || (it.destino === 'transcripcion' && !SUB.includes(EXT(it.ruta))))) {
        const t = await textoDe(it.file); it.texto = t.slice(0, 6000);
        it.destino = porContenido(t, EXT(it.ruta), it.destino);
        if (it.destino !== 'dudoso' && it.destino !== null) it.porContenido = true;
      }
      if (it.destino && !incluido(it.destino)) it.noIncluido = true;
      items.push(it);
    }
    const pendFuera = reg.filter((a) => a.estado === 'pendiente' && !aqui(a.destino, emp) && enLista.has(a.id));
    const info = await iaInfo(emp);
    const proc = items.filter((it) => !it.noIncluido);
    return { emp, items, ignorados: res.noReconocidos, iguales: res.iguales, nuevos: proc.filter((it) => !it.previo).length, modificados: proc.filter((it) => it.previo).length, pendFuera, ia: info, fecha: new Date().toISOString() };
  }
  // Grupos por destino para el resumen
  function grupos(plan) {
    const g = {};
    plan.items.forEach((it) => { const k = it.error ? 'error' : it.noIncluido ? 'noIncluido' : it.destino || 'desconocido'; (g[k] = g[k] || []).push(it); });
    return g;
  }
  function textoResumen(plan) {
    const k = plan.items.filter((it) => !it.destino && !it.error).length + (plan.ignorados || []).length, ni = plan.items.filter((it) => it.noIncluido).length;
    return `${pl(plan.nuevos, 'nuevo', 'nuevos')} · ${pl(plan.modificados, 'modificado', 'modificados')} · ${plan.iguales} sin cambios${k ? ` · ${pl(k, 'no reconocido', 'no reconocidos')}` : ''}${ni ? ` · ${ni} no ${ni === 1 ? 'incluido' : 'incluidos'} en su plan` : ''}`;
  }
  function costePlan(plan, usarIA) { return plan.items.filter((it) => !it.noIncluido && !it.error && (usarIA || it.destino !== 'dudoso')).reduce((a, it) => a + costeDe(it), 0); }

  /* ---------- Ejecutar: cada archivo nuevo o modificado a su destino ---------- */
  async function clasificarIA(emp, it) {
    const prompt = `Clasifique este archivo de la carpeta de una empresa española. Responda SOLO JSON con la forma {"tipo": "..."}, donde tipo es uno de: escritura (otorgada ante notario, o estatutos), cuentas (balance, cuenta de resultados o cuentas anuales), listado (listado de ventas, compras, clientes, proveedores o stock), plantilla (lista de trabajadores), transcripcion (conversación con varias voces o acta de una reunión), documento (otro documento útil de la empresa: informe, plan, estudio) u otro.\nArchivo: ${it.ruta}\nComienzo del contenido:\n${String(it.texto || '').slice(0, 3000)}`;
    const r = await P().api(ruta(emp, '/ia'), { method: 'POST', body: JSON.stringify({ prompt, json: true }) });
    const t = r && r.datos && r.datos.tipo;
    return ORDEN.includes(t) && t !== 'dudoso' ? t : null;
  }
  async function ejecutar(plan, o) {
    o = o || {}; const emp = plan.emp, p = P(), aviso = o.progreso || (() => {});
    const cfg = await leerConfig(emp), carpeta = cfg.nombre || '';
    const filas = [], docs = {}, ahora = () => new Date().toISOString();
    const reg = (it, estado, extra) => { docs['archivos/' + it.id] = AC().entradaRegistro({ id: it.id, ruta: it.ruta, huella: it.huella, destino: it.destino }, Object.assign({ estado, carpeta, origen: 'empresa' }, extra || {})); };
    let usoIA = 0, deshacer = null;
    // 1. Lo dudoso, con IA solo si se ha aceptado; si no, documento de contexto
    for (const it of plan.items.filter((x) => x.destino === 'dudoso' && !x.error)) {
      if (o.usarIA && plan.ia.ia) { aviso(`Clasificando ${it.ruta} con IA…`); try { it.destino = await clasificarIA(emp, it); usoIA++; it.porIA = true; } catch (e) { it.destino = 'documento'; it.notaIA = 'La IA no ha respondido: se guarda como documento.'; } }
      else it.destino = 'documento';
      if (it.destino && !incluido(it.destino)) it.noIncluido = true;
    }
    const vivos = plan.items.filter((it) => !it.error && !it.noIncluido);
    // 2. No reconocidos: se apuntan con su huella para no volver a mirarlos mientras no cambien
    vivos.filter((it) => !it.destino).forEach((it) => { reg(it, 'no-reconocido'); filas.push({ d: null, it, txt: 'No reconocido' }); });
    plan.items.filter((it) => it.noIncluido).forEach((it) => filas.push({ d: 'noIncluido', it, txt: 'No incluido en su plan' }));
    (plan.ignorados || []).forEach((r) => filas.push({ d: null, it: { ruta: r }, txt: 'No reconocido: Atalaya no lee este tipo de archivo' }));
    plan.items.filter((it) => it.error).forEach((it) => filas.push({ d: 'error', it, txt: it.error }));
    const antesDe = (it) => (it.previo ? (it.previo.estado === 'pendiente' ? it.previo.antes || null : it.previo) : null);
    // 3. Lo que se termina en otra pantalla: escrituras (Mapa societario) y transcripciones (auditoría), si aquí no se puede
    for (const d of ['escritura', 'transcripcion']) {
      const L = vivos.filter((it) => it.destino === d); if (!L.length) continue;
      if (aqui(d, emp)) {
        aviso(`Llevando ${pl(L.length, 'archivo', 'archivos')} a ${DEST(d).va}…`);
        let r = []; try { r = await MAN[d](L, emp) || []; } catch (e) { r = L.map((it) => ({ id: it.id, estado: 'error', det: e.message })); }
        L.forEach((it) => { const x = r.find((y) => y.id === it.id) || { estado: 'error', det: 'Sin respuesta' }; if (x.estado === 'procesado') reg(it, 'procesado', { mundo: d === 'escritura' ? 'mapa' : 'intervencion' }); filas.push({ d, it, txt: x.det || (x.estado === 'procesado' ? 'Cargado' : 'No se ha podido cargar'), err: x.estado !== 'procesado' }); });
      } else {
        L.forEach((it) => { reg(it, 'pendiente', { mundo: d === 'escritura' ? 'mapa' : 'intervencion', antes: antesDe(it) }); filas.push({ d, it, txt: d === 'escritura' ? 'Espera en la cola del Mapa societario' : 'Espera en la Escucha de la auditoría', pend: true }); });
      }
    }
    // 4. Sistema estratégico y simulador (Origen de datos): con su pantalla si es esta, si no sin verse
    const E = vivos.filter((it) => ESTRATEGIA.includes(it.destino));
    if (E.length) {
      const files = E.map((it) => { try { it.file.__atalayaArchivo = it.id; } catch (e) { /* archivo de solo lectura */ } return it.file; });
      aviso(`Repartiendo ${pl(E.length, 'archivo', 'archivos')} entre ${puede('estrategia') ? 'el simulador y el sistema estratégico' : 'el simulador'}…`);
      let r = null, error = null, snap = null;
      try {
        if (!puede('estrategia')) r = await enSimulador(files.filter((f, i) => E[i].destino === 'cuentas'), emp);
        else if (aqui('estrategia', emp)) r = await MAN.estrategia(files, emp);
        else {
          // Copia de lo que había, para poder deshacer esta carga
          snap = { estrategia: await p.loadDataOf('estrategia', emp), simulador: await p.loadDataOf('simulador', emp) };
          if (puede('personas')) snap.personas = await p.loadDataOf('personas', emp);
          r = await enEstrategia(files, emp);
        }
      } catch (e) { error = e.message || String(e); }
      const T = (r && r.TIPOS) || {};
      E.forEach((it) => {
        const o2 = r && r.out ? r.out.find((x) => x.archivo === it.id) || r.out.find((x) => x.nombre === it.file.name) : null;
        if (!o2) { filas.push({ d: it.destino, it, txt: error || 'No incluido en su plan', err: true }); return; }
        if (o2.estado === 'error' || !o2.cargas.length) { reg(it, 'no-reconocido', { mundo: 'estrategia', det: o2.error || '' }); filas.push({ d: it.destino, it, txt: o2.error || 'No se ha reconocido el contenido', err: true }); return; }
        const tipos = o2.cargas.map((c) => c.tipo);
        const d = tipos.includes('cuentas') ? 'cuentas' : tipos.includes('plantilla') ? 'plantilla' : tipos.includes('documentos') ? 'documento' : 'listado';
        it.destino = d;
        reg(it, 'procesado', { mundo: 'estrategia', tipos });
        filas.push({ d, it, txt: o2.cargas.map((c) => `${(T[c.tipo] && T[c.tipo].n) || c.tipo}: ${c.txt || ''}`).join(' · ') });
      });
      if (r && r.plantilla && r.plantilla.length && puede('personas')) {
        const x = await aPersonas(r.plantilla, emp);
        filas.push({ d: 'personas', it: null, txt: `Personas y equipos: ${pl(x.personas, 'persona nueva', 'personas nuevas')} y ${pl(x.puestos, 'puesto nuevo', 'puestos nuevos')}` });
      }
      if (r && r.deshacer) deshacer = r.deshacer;
      else if (snap) deshacer = async () => {
        // El servidor y la copia de este navegador (el sistema estratégico la usa si el servidor no tiene nada)
        const LK = { estrategia: 'atalaya.estrategia.v1', simulador: 'atalaya.v1', personas: 'atalaya.personas.v1' };
        for (const k of Object.keys(snap)) {
          await p.saveDataOf(k, emp, snap[k]);
          try { const lk = p.k(LK[k], emp); if (snap[k] == null) localStorage.removeItem(lk); else localStorage.setItem(lk, JSON.stringify(snap[k])); } catch (e) { /* sin almacenamiento */ }
        }
      };
      if (deshacer) { const d0 = deshacer, ids = E.map((it) => it.id); deshacer = async () => { await d0(); const z = {}; ids.forEach((id) => { z['archivos/' + id] = null; }); await apuntar(emp, z); }; }
    }
    // 5. Registro, resultado y aviso
    try { await apuntar(emp, docs); } catch (e) { filas.push({ d: 'error', it: null, txt: 'No se ha podido guardar el registro de la carpeta: ' + (e.message || e), err: true }); }
    const por = {}; filas.forEach((f) => { if (f.it && !f.err) por[f.d || 'noReconocido'] = (por[f.d || 'noReconocido'] || 0) + 1; });
    const texto = textoResumen(plan);
    try { await guardarConfig(emp, { actualizada: ahora(), resultado: { texto, porDestino: por, iguales: plan.iguales, nuevos: plan.nuevos, modificados: plan.modificados, ia: usoIA, origen: 'empresa', fecha: ahora(), no_reconocidos: filas.filter((f) => !f.d && f.it).map((f) => f.it.ruta).slice(0, 40) } }); } catch (e) { /* el resultado se ve igual */ }
    if (p.activarModoReal && emp === p.empresaId() && vivos.length) { try { await p.activarModoReal('carpeta'); } catch (e) { /* sigue */ } }
    return { filas, por, texto, usoIA, deshacer };
  }
  // Sin nada nuevo: se apunta igualmente la comprobación
  async function alDia(plan) { const texto = textoResumen(plan); await guardarConfig(plan.emp, { actualizada: new Date().toISOString(), resultado: Object.assign({}, (await leerConfig(plan.emp)).resultado || {}, { texto, iguales: plan.iguales, nuevos: 0, modificados: 0, ia: 0, origen: 'empresa', fecha: new Date().toISOString() }) }); return texto; }

  /* ---------- Panel «Carpeta de la empresa» ---------- */
  function panel(emp, o) {
    o = o || {};
    const p = P(), nombre = o.nombre || nombreDe(emp), blq = bloqueo(emp);
    document.querySelectorAll('.ce-back').forEach((x) => x.remove());
    const back = document.createElement('div'); back.className = 'ef-back ce-back';
    back.innerHTML = `<div class="ef-card glass ce-card" id="cePanel" role="dialog" aria-modal="true" aria-labelledby="ceT"><button type="button" class="icon-btn ce-x" id="ceCerrar" aria-label="Cerrar">×</button>
      <div class="eyebrow">Documentación · ${escH(nombre)}</div><h3 id="ceT" class="ce-t">Documentación de la empresa</h3>
      <p class="small muted ce-p">Una sola entrada para los documentos de ${escH(nombre)}: conecte la carpeta donde los guarda (en este ordenador o en Google Drive) o añada archivos a mano. Atalaya lleva solo lo nuevo o lo modificado a cada mundo: escrituras al Mapa societario, cuentas al simulador, listados y documentos al sistema estratégico, plantilla a personas y transcripciones a la auditoría. Lo que no ha cambiado no gasta IA.</p>
      <p class="small ce-priv" id="cePriv">Atalaya solo ve la carpeta y los archivos que usted elige. Solo los lee: nunca escribe, mueve ni borra nada en ellos.</p>
      <div id="ceEstado"></div><div id="ceReparto"></div><div id="ceZona"></div></div>`;
    ayuda();
    document.body.appendChild(back);
    const $ = (s) => back.querySelector(s);
    let cfg = {}, plan = null, res = null, ocupado = '';
    const cerrar = () => { back.remove(); if (o.alCerrar) o.alCerrar(res); };
    $('#ceCerrar').onclick = cerrar;
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ocupado) cerrar(); });
    back.addEventListener('click', (e) => { if (e.target === back && !ocupado) cerrar(); });
    const g = AC() && AC().google();
    function pintarEstado() {
      const hay = !!cfg.tipo, R = cfg.resultado, por = (R && R.porDestino) || {}, drive = cfg.tipo === 'drive';
      const cuentas = Object.keys(por).filter((k) => por[k] && k !== 'error').map((k) => `${k === 'noIncluido' ? 'No incluido en su plan' : k === 'noReconocido' ? 'No reconocido' : k === 'personas' ? 'Personas y equipos' : DEST(k).n}: ${por[k]}`);
      const sop = !blq && AC().soporte ? AC().soporte() : null, perd = (cfg.perdidos || []).length, nAv = avisoN[emp];
      const estadoTxt = hay ? `Conectada${cfg.actualizada ? '' : ' · sin comprobar todavía'}${nAv ? ` · ${pl(nAv, 'documento nuevo o modificado', 'documentos nuevos o modificados')}` : ''}${perd ? ` · ${pl(perd, 'archivo que ya no se puede abrir', 'archivos que ya no se pueden abrir')}` : ''}` : '';
      const dTxt = g ? (hay && drive ? 'Cambiar de carpeta de Google Drive' : 'Conectar una carpeta de Google Drive') : '';
      $('#ceEstado').innerHTML = `${blq ? `<p class="ce-aviso" id="ceBloqueo">${escH(blq)}</p>` : sop ? `<p class="ce-aviso">${escH(sop)}</p>` : ''}
        ${hay ? `<dl class="ce-ficha"><dt>Carpeta</dt><dd id="ceNombre">${escH(cfg.nombre || 'Conectada')} <span class="muted">(${drive ? 'Google Drive' : 'este ordenador'})</span></dd><dt>Estado</dt><dd id="ceEstadoTxt">${escH(estadoTxt)}</dd><dt>Última comprobación</dt><dd>${cfg.actualizada ? escH(fechaHora(cfg.actualizada)) : 'Todavía no'}</dd><dt>Último resultado</dt><dd id="ceUltimo">${R && R.texto ? escH(R.texto) : '—'}${cuentas.length ? `<br><span class="small muted">${escH(cuentas.join(' · '))}</span>` : ''}</dd>${perd ? `<dt>No se pueden abrir</dt><dd id="cePerdidos" class="small">${escH(cfg.perdidos.join(', '))}<br><span class="muted">Se han borrado, movido a la papelera o ya no están compartidos con Atalaya.</span></dd>` : ''}</dl>` : `<p class="small" id="ceSin">Todavía no hay ninguna carpeta conectada para ${escH(nombre)}.</p>`}
        ${drive && hay ? `<p class="small muted ce-drive-nota" id="ceDriveNota">Con Google Drive, Atalaya usa el permiso mínimo: solo puede abrir los archivos que usted marca en la ventana de Google. Al abrir Atalaya se comprueba si alguno ha cambiado; los archivos que añada después a la carpeta, márquelos con «Añadir archivos nuevos de la carpeta».</p>` : ''}
        <div class="ce-bots">${hay ? `<button type="button" class="btn solid" id="ceActualizar"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Mira qué hay nuevo o modificado en la carpeta y le enseña adónde irá cada archivo. No carga nada hasta que pulse «Empezar».">Comprobar la carpeta</button>` : ''}
          ${hay && drive && g ? `<button type="button" class="btn" id="ceDriveAnadir"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Abre la carpeta en la ventana de Google para marcar los archivos que ha añadido después. Atalaya solo puede abrir los que usted marca.">Añadir archivos nuevos de la carpeta</button>` : ''}
          <button type="button" class="btn${hay ? '' : ' solid'}" id="ceLocal"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Elija una carpeta de este ordenador. Atalaya la recorre con sus subcarpetas y solo la lee.">${hay ? 'Cambiar por una carpeta de este ordenador' : 'Conectar una carpeta de este ordenador'}</button>
          ${g ? `<button type="button" class="btn" id="ceDrive"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Elija en Google la carpeta de la empresa y, dentro, los archivos. Atalaya solo ve lo que usted elige.">${dTxt}</button>` : `<button type="button" class="btn" id="ceDrivePend" disabled aria-disabled="true" data-ayuda="La administración de Atalaya tiene que activar Google Drive antes de poder usarlo. Mientras tanto, conecte una carpeta de este ordenador o añada los archivos a mano.">Google Drive: pendiente de activar por la administración</button>`}
          <button type="button" class="btn" id="ceManual"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Elija uno o varios archivos sueltos. Se reparten igual que los de la carpeta y no hace falta conectar ninguna.">Añadir archivos a mano</button>
          ${hay ? `<button type="button" class="btn ghost" id="ceDesconectar"${blq ? ' disabled' : ' data-ayuda-dentro'} data-ayuda="Atalaya deja de mirar esta carpeta. Lo ya cargado se queda en cada mundo.">Desconectar</button>` : ''}</div>
        ${!window.showDirectoryPicker && !blq ? '<p class="small muted">Su navegador no permite recordar una carpeta de este ordenador: en cada comprobación tendrá que elegirla de nuevo.</p>' : ''}`;
      const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
      on('#ceActualizar', actualizar); on('#ceLocal', () => conectarYVer('local')); on('#ceDrive', () => conectarYVer('drive'));
      on('#ceDriveAnadir', async () => { if (blq) return; let L; try { L = await anadir(emp); } catch (e) { toast(e.message || String(e)); return; } if (!L) return; cfg = await leerConfig(emp); pintarEstado(); await analizar(L); });
      on('#ceManual', () => { if (blq) return; const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.hidden = true; i.id = 'ceManualInput'; i.onchange = async () => { const L = [...i.files].map((f) => ({ ruta: 'Añadidos a mano/' + f.name, file: f })); i.remove(); if (L.length) await analizar(L); }; back.appendChild(i); i.click(); });
      on('#ceDesconectar', async () => { if (!confirm('¿Desconectar la carpeta? Lo ya cargado se queda en cada mundo.')) return; await desconectar(emp); cfg = {}; plan = null; res = null; delete avisoN[emp]; pintarEstado(); pintarZona(); toast('Carpeta desconectada'); });
      pintarReparto();
    }
    // Qué se ha hecho con cada archivo (el registro de la empresa)
    async function pintarReparto() {
      const z = $('#ceReparto'); if (!z || blq) return;
      let reg = []; try { reg = await registro(emp); } catch (e) { reg = []; }
      if (!reg.length) { z.innerHTML = ''; return; }
      const EST = { procesado: 'Cargado', pendiente: 'Espera en su pantalla', 'no-reconocido': 'No reconocido' };
      reg.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
      z.innerHTML = `<details class="ce-reparto" id="ceRepartoD"><summary>Qué se ha hecho con cada archivo (${reg.length})</summary><div class="ce-reparto-l">${reg.slice(0, 300).map((a) => `<div class="ce-rep" data-rep="${escH(a.estado || '')}"><b>${escH(a.ruta || '')}</b><span class="small">${escH(a.destino ? DEST(a.destino).va : 'No se usa')} · ${escH(EST[a.estado] || a.estado || '')}${a.fecha ? ' · ' + escH(fechaHora(a.fecha)) : ''}</span></div>`).join('')}</div></details>`;
    }
    const msg = (t) => { ocupado = t; $('#ceZona').innerHTML = `<p class="small ce-ocupado" id="ceOcupado">${escH(t)}</p>`; };
    async function conectarYVer(tipo) {
      if (blq) return;
      let r; try { r = await conectar(emp, tipo); } catch (e) { toast(e.message || String(e)); return; }
      if (!r) return;
      cfg = await leerConfig(emp); pintarEstado(); await analizar(r.lista);
    }
    async function actualizar() {
      if (blq) return;
      msg('Recorriendo la carpeta…');
      let L; try { L = await listar(emp, toast); } catch (e) { ocupado = ''; $('#ceZona').innerHTML = `<p class="ce-aviso" id="ceError">No se ha podido leer la carpeta: ${escH(e.message || e)}</p>`; return; }
      if (!L) { ocupado = ''; pintarZona(); return; }
      cfg = await leerConfig(emp); pintarEstado();
      await analizar(L);
    }
    async function analizar(L) {
      msg('Comparando con lo ya cargado…'); res = null;
      try { plan = await preparar(emp, L); } catch (e) { ocupado = ''; $('#ceZona').innerHTML = `<p class="ce-aviso">No se ha podido comparar la carpeta: ${escH(e.message || e)}</p>`; return; }
      ocupado = ''; avisoN[emp] = plan.items.filter((it) => !it.noIncluido && !it.error && it.destino).length; quitarAviso(emp); pintarEstado();
      if (!plan.items.some((it) => !it.noIncluido)) { try { await alDia(plan); } catch (e) { /* se ve igual */ } cfg = await leerConfig(emp); pintarEstado(); }
      pintarZona();
    }
    function pintarZona() {
      const z = $('#ceZona');
      if (res) return pintarResultado(z);
      if (!plan) { z.innerHTML = ''; return; }
      const G = grupos(plan), dud = (G.dudoso || []).length;
      (plan.ignorados || []).forEach((r) => (G.desconocido = G.desconocido || []).push({ ruta: r, destino: null }));
      const fila = (k, L, extra) => `<div class="ce-fila${k === 'noIncluido' || k === 'desconocido' || k === 'error' ? ' ce-no' : ''}" data-destino="${k}"><div><b>${escH(k === 'noIncluido' ? 'No incluido en su plan' : k === 'desconocido' ? 'No reconocido' : k === 'error' ? 'No se han podido leer' : DEST(k).n)}</b> <span class="ce-n">${L.length}</span><br><span class="small muted">${escH(L.map((it) => it.ruta + (it.previo ? ' (modificado)' : '') + (k === 'noIncluido' ? ' → ' + DEST(it.destino).n.toLowerCase() : '')).join(', '))}</span></div><div class="small"><span class="ce-va">${escH(k === 'noIncluido' ? 'Su plan no abre ese mundo: no se carga' : k === 'desconocido' ? 'No se usa' : k === 'error' ? '' : DEST(k).va)}</span>${extra ? `<br><span class="muted">${escH(extra)}</span>` : ''}</div></div>`;
      const filas = ORDEN.filter((k) => G[k]).map((k) => { const c = G[k].reduce((a, it) => a + costeDe(it), 0); return fila(k, G[k], (c ? `IA prevista: ${consultas(c)}${k === 'escritura' ? ' (2 por escritura con texto; de 3 a 6 si está escaneada), al leerlas en el mapa' : k === 'cuentas' ? ' como mucho, solo si un PDF no trae tabla' : ''}. ` : 'Sin IA. ') + (DEST(k).nota || '')); })
        .concat(['noIncluido', 'desconocido', 'error'].filter((k) => G[k]).map((k) => fila(k, G[k])));
      const pf = plan.pendFuera.reduce((a, x) => { a[x.destino] = (a[x.destino] || 0) + 1; return a; }, {});
      const coste = costePlan(plan, true), hay = plan.items.some((it) => !it.noIncluido && !it.error && it.destino), proc = plan.items.some((it) => !it.noIncluido);
      z.innerHTML = `<section class="ce-resumen" id="ceResumen"><h4>Qué hay de nuevo en la carpeta</h4><p class="small" id="ceTexto">${escH(textoResumen(plan))}</p>
        ${proc ? '' : `<p class="ce-ok" id="ceAlDia">La carpeta está al día: no hay nada nuevo ni modificado que cargar. No se ha usado IA.</p>`}
        ${filas.length ? `<div class="ce-lista">${filas.join('')}</div>` : ''}
        ${Object.keys(pf).length ? `<p class="small muted" id="cePendFuera">Ya repartido y a la espera en su pantalla: ${Object.keys(pf).map((d) => `${pl(pf[d], d === 'escritura' ? 'escritura en el Mapa societario' : 'transcripción en la Escucha de la auditoría', d === 'escritura' ? 'escrituras en el Mapa societario' : 'transcripciones en la Escucha de la auditoría')}`).join(' · ')}.</p>` : ''}
        ${dud ? `<label class="small ce-ia"><input type="checkbox" id="ceUsarIA"${plan.ia.ia ? ' checked' : ' disabled'}> Clasificar con IA ${dud === 1 ? 'el archivo dudoso' : `los ${dud} archivos dudosos`} (${consultas(dud)}). ${plan.ia.ia ? 'Si no, se guardan como documentos de contexto.' : 'La IA no está disponible: se guardarán como documentos de contexto.'}</label>` : ''}
        ${proc ? `<p class="small ce-coste" id="ceIA">IA prevista en total: ${coste ? consultas(coste) : 'ninguna'}${plan.ia.quedan != null ? ` (hoy le quedan ${plan.ia.quedan})` : ''}. Lo que no ha cambiado no se vuelve a leer.</p>` : ''}
        ${hay ? `<p class="small muted">Nada se aplica sin su confirmación donde el mundo la tiene: las escrituras esperan en la cola del mapa, las transcripciones en «¿Quién es quién?» y la carga del sistema estratégico se puede deshacer.</p><div class="ce-bots"><button type="button" class="btn solid" id="ceEmpezar">Empezar</button><button type="button" class="btn ghost" id="ceCancelar">Cancelar</button></div>` : ''}</section>`;
      const e = $('#ceEmpezar'); if (e) e.onclick = empezar;
      const c = $('#ceCancelar'); if (c) c.onclick = () => { plan = null; pintarZona(); };
    }
    async function empezar() {
      const usarIA = !!($('#ceUsarIA') && $('#ceUsarIA').checked);
      msg('Repartiendo…');
      try { res = await ejecutar(plan, { usarIA, progreso: (t) => { const x = $('#ceOcupado'); if (x) x.textContent = t; } }); } catch (e) { ocupado = ''; $('#ceZona').innerHTML = `<p class="ce-aviso">No se ha podido terminar: ${escH(e.message || e)}</p>`; return; }
      ocupado = ''; avisoN[emp] = 0; cfg = await leerConfig(emp); pintarEstado(); pintarZona(); pintarEntrada();
      toast(`Carpeta de ${nombre}: ${res.texto}.`);
    }
    function pintarResultado(z) {
      const G = {}; res.filas.forEach((f) => { const k = f.d || 'noReconocido'; (G[k] = G[k] || []).push(f); });
      const orden = ORDEN.concat(['personas', 'noIncluido', 'noReconocido', 'error']);
      const ir = (k) => { const d = DEST(k); return d.pag && k !== 'noIncluido' ? `<button type="button" class="btn ghost small" data-ceir="${escH(d.pag)}">${k === 'escritura' ? 'Abrir el Mapa societario' : k === 'transcripcion' ? 'Ir a la Escucha' : k === 'cuentas' ? 'Ver el simulador' : 'Ver Origen de datos'}</button>` : ''; };
      z.innerHTML = `<section class="ce-resumen" id="ceResultado"><h4>Resultado por destino</h4><p class="small" id="ceTextoRes">${escH(res.texto)}${res.usoIA ? ` · ${pl(res.usoIA, 'consulta de IA', 'consultas de IA')}` : ' · sin IA'}</p><div class="ce-lista">${orden.filter((k) => G[k]).map((k) => `<div class="ce-fila${['noIncluido', 'noReconocido', 'error'].includes(k) ? ' ce-no' : ''}" data-res="${k}"><div><b>${escH(k === 'personas' ? 'Personas y equipos' : k === 'noIncluido' ? 'No incluido en su plan' : k === 'noReconocido' ? 'No reconocido' : k === 'error' ? 'No se ha podido cargar' : DEST(k).n)}</b> <span class="ce-n">${G[k].filter((f) => f.it).length || ''}</span><br><span class="small">${escH(k === 'personas' || k === 'noIncluido' || k === 'noReconocido' ? '' : DEST(k).va)}</span></div><div class="small">${G[k].map((f) => `<div class="${f.err ? 'ce-err' : ''}">${f.it ? `<b>${escH(f.it.ruta)}</b>: ` : ''}${escH(f.txt)}</div>`).join('')}${['noIncluido', 'noReconocido', 'error', 'personas'].includes(k) ? '' : ir(k)}</div></div>`).join('')}</div>
        ${res.filas.some((f) => f.pend && f.d === 'escritura') ? '<p class="small muted">Las escrituras se leen en el Mapa societario: al abrirlo, use «Actualizar» en la píldora de la carpeta y revise cada propuesta antes de aplicarla.</p>' : ''}
        ${res.filas.some((f) => f.pend && f.d === 'transcripcion') ? '<p class="small muted">Las transcripciones se cargan en la auditoría: en su paso «Documentación», use «Actualizar desde la carpeta» y después confirme «¿Quién es quién?» en la Escucha.</p>' : ''}
        <div class="ce-bots">${res.deshacer ? '<button type="button" class="btn" id="ceDeshacer">Deshacer esta carga</button>' : ''}<button type="button" class="btn solid" id="ceListo">Cerrar</button></div></section>`;
      z.querySelectorAll('[data-ceir]').forEach((b) => (b.onclick = () => { if (emp !== p.empresaId()) p.ponerEmpresa(emp); location.href = b.dataset.ceir; }));
      const dz = $('#ceDeshacer'); if (dz) dz.onclick = async () => { dz.disabled = true; try { await res.deshacer(); res.deshacer = null; toast('Carga deshecha: el sistema estratégico y el simulador vuelven a como estaban.'); pintarZona(); if (o.alDeshacer) o.alDeshacer(); } catch (e) { toast('No se ha podido deshacer: ' + (e.message || e)); dz.disabled = false; } };
      $('#ceListo').onclick = cerrar;
    }
    (async () => {
      if (!blq) cfg = await leerConfig(emp);
      pintarEstado();
      if (o.lista && !blq) await analizar(o.lista);
      else if (o.actualizar && cfg.tipo && !blq) await actualizar();
      setTimeout(() => { const b = back.querySelector('#ceActualizar:not([disabled]), #ceLocal:not([disabled]), #ceCerrar'); if (b) b.focus(); }, 30);
    })();
    return back;
  }

  /* ---------- Control compacto (Origen de datos, Documentación de la auditoría) ---------- */
  async function control(host, emp, o) {
    if (!host) return; o = o || {};
    emp = emp || P().empresaId();
    const blq = bloqueo(emp);
    host.classList.add('ce-ctl');
    host.innerHTML = `<span class="ce-ctl-t"><b>Carpeta de la empresa</b> <span class="small muted" id="ceCtlTxt">${blq ? escH(blq) : 'Leyendo…'}</span></span><button type="button" class="btn small" id="ceCtlBtn"${blq ? ' disabled' : ''}>Carpeta</button>`;
    host.querySelector('#ceCtlBtn').onclick = () => panel(emp, { actualizar: true, alCerrar: () => { control(host, emp, o); if (o.alCerrar) o.alCerrar(); }, alDeshacer: o.alDeshacer });
    if (blq) return;
    const { cfg, reg } = await estado(emp);
    const pend = reg.filter((a) => a.estado === 'pendiente' && aqui(a.destino, emp));
    host.querySelector('#ceCtlTxt').textContent = cfg.tipo ? `${cfg.nombre || 'Conectada'}${cfg.actualizada ? ' · ' + fechaHora(cfg.actualizada) : ''}${pend.length ? ` · ${pl(pend.length, 'archivo espera aquí', 'archivos esperan aquí')}` : ''}` : 'Sin conectar: la misma carpeta alimenta todos los mundos';
    host.querySelector('#ceCtlBtn').textContent = cfg.tipo ? 'Actualizar desde la carpeta' : 'Conectar la carpeta';
  }

  /* ---------- Tras dar de alta un cliente: ofrecer su carpeta ---------- */
  function ofrecer(e) {
    return new Promise((ok) => {
      if (!e || bloqueo(e.id)) return ok(false);
      const back = document.createElement('div'); back.className = 'ef-back ce-back';
      back.innerHTML = `<div class="ef-card glass ce-card" id="ceOferta" role="dialog" aria-modal="true" aria-labelledby="ceOT"><div class="eyebrow">${escH(e.nombre)}</div><h3 id="ceOT" class="ce-t">¿Conecta ahora la carpeta de la empresa?</h3>
        <p class="small muted ce-p">Si ${escH(e.nombre)} le ha dado sus documentos en una carpeta (escrituras, cuentas, listados, plantilla, transcripciones de reuniones), conéctela y Atalaya los lleva a cada mundo. Antes de cargar nada verá qué ha encontrado y adónde va cada archivo.</p>
        <div class="ce-bots"><button type="button" class="btn solid" id="ceOfConectar">Conectar la carpeta de la empresa</button><button type="button" class="btn ghost" id="ceOfLuego">Más tarde</button></div></div>`;
      document.body.appendChild(back);
      back.querySelector('#ceOfLuego').onclick = () => { back.remove(); ok(false); };
      back.querySelector('#ceOfConectar').onclick = async () => {
        let r; try { r = await conectar(e.id, 'local'); } catch (x) { toast(x.message || String(x)); return; }
        if (!r) return;
        back.remove(); panel(e.id, { nombre: e.nombre, lista: r.lista, alCerrar: () => ok(true) });
      };
      setTimeout(() => back.querySelector('#ceOfConectar').focus(), 30);
    });
  }


  /* ---------- Ayuda «?» (js/ayuda.js) en las páginas que no la cargan ---------- */
  function ayuda() {
    if (window.AtalayaAyuda) return;
    if (!document.querySelector('link[href="css/ayuda.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/ayuda.css'; document.head.appendChild(l); }
    script('js/ayuda.js').catch(() => { /* sin «?» */ });
  }

  // Al cerrar la Documentación: si se ha cargado algo, la página se recarga (como la tarjeta de primer acceso y la cartera)
  // para enseñar los datos nuevos; si no, solo se repinta la entrada
  function trasCerrar(res) { if (res && res.filas && res.filas.length) location.reload(); else pintarEntrada(); }
  /* ---------- Entrada única «Documentación» (barra superior de cada página con documentos) ---------- */
  const avisoN = {};
  const activa = () => { const p = P(); return (p && p.empresaId && p.empresaId()) || 'principal'; };
  function pintarEntrada() {
    const b = document.getElementById('docEntrada'); if (!b) return;
    const n = avisoN[activa()] || 0;
    b.innerHTML = `<span class="doc-ent-i" aria-hidden="true">▤</span><span class="doc-ent-t">Documentación</span>${n ? `<span class="doc-ent-n" id="docEntradaN">${n}</span>` : ''}`;
    b.setAttribute('aria-label', n ? `Documentación: ${pl(n, 'documento nuevo', 'documentos nuevos')}` : 'Documentación de la empresa');
  }
  function montarEntrada() {
    const p = P(), acc = document.getElementById('account');
    if (!p || !p.user || !acc || !acc.parentNode || document.getElementById('docEntrada')) return !!document.getElementById('docEntrada');
    const b = document.createElement('button'); b.type = 'button'; b.id = 'docEntrada'; b.className = 'btn ghost small doc-entrada';
    b.setAttribute('data-ayuda-dentro', ''); b.setAttribute('data-ayuda', 'La carpeta de la empresa y sus documentos: qué hay conectado, qué es nuevo y adónde ha ido cada archivo. También puede añadir archivos a mano.');
    b.onclick = () => panel(activa(), { alCerrar: trasCerrar });
    acc.parentNode.insertBefore(b, acc);
    pintarEntrada(); ayuda();
    return true;
  }

  /* ---------- Al abrir Atalaya: ¿hay algo nuevo en la carpeta de Google Drive? ----------
     Una vez por pestaña y empresa cada 30 minutos. Solo metadatos (nada se descarga ni se lee con IA): si hay archivos nuevos
     o modificados se avisa con «Leerlos», que abre la Documentación con lo encontrado (se descarga lo nuevo y se reparte
     al pulsar «Empezar»). Si Google necesita un clic (token sin ventana imposible), «Comprobar la carpeta». */
  const CADA = 30 * 60 * 1000;
  const marca = (emp) => `atalaya.doc.revisada.${((P() || {}).user || {}).id || 'anon'}.${emp}`;
  function quitarAviso(emp) { const a = document.getElementById('docAviso'); if (a && (!emp || a.dataset.emp === emp)) a.remove(); pintarEntrada(); }
  function aviso(emp, html, botones) {
    quitarAviso();
    const a = document.createElement('div'); a.id = 'docAviso'; a.className = 'doc-aviso glass'; a.dataset.emp = emp; a.setAttribute('role', 'status');
    a.innerHTML = `<p class="small" id="docAvisoTxt">${html}</p><div class="ce-bots">${botones.map((x) => `<button type="button" class="btn small${x.solid ? ' solid' : ' ghost'}" id="${x.id}"${x.ayuda ? ` data-ayuda-dentro data-ayuda="${escH(x.ayuda)}"` : ''}>${escH(x.t)}</button>`).join('')}</div>`;
    document.body.appendChild(a);
    botones.forEach((x) => { a.querySelector('#' + x.id).onclick = () => { if (x.fn) x.fn(); }; });
    ayuda(); pintarEntrada();
    return a;
  }
  async function revisarAlAbrir(o) {
    o = o || {};
    const p = P(); if (!p || !p.user || !AC()) return { estado: 'nada' };
    const emp = activa();
    if (bloqueo(emp) || !AC().google()) return { estado: 'nada' };
    const cfg = await leerConfig(emp); if (cfg.tipo !== 'drive') return { estado: 'nada' };
    if (!o.forzar) { try { const t = +sessionStorage.getItem(marca(emp)) || 0; if (Date.now() - t < CADA) return { estado: 'reciente' }; sessionStorage.setItem(marca(emp), String(Date.now())); } catch (e) { /* sin sesión: se comprueba */ } }
    const nombreC = cfg.nombre || 'la carpeta';
    let L;
    try { L = await listar(emp, () => {}, { silencioso: true }); }
    catch (e) {
      aviso(emp, `Su carpeta de Google Drive «${escH(nombreC)}» está conectada. Para ver si hay documentos nuevos, Google necesita que lo confirme con un clic.`, [
        { id: 'docAvisoComprobar', t: 'Comprobar la carpeta', solid: true, ayuda: 'Abre la Documentación y pide a Google acceso a la carpeta. Solo se mira qué ha cambiado: nada se carga sin su confirmación.', fn: () => { quitarAviso(); panel(emp, { actualizar: true, alCerrar: trasCerrar }); } },
        { id: 'docAvisoCerrar', t: 'Más tarde', fn: () => quitarAviso() }]);
      return { estado: 'sinToken', error: e.message };
    }
    if (!L) return { estado: 'nada' };
    // Qué hay de nuevo, sin descargar nada (las huellas de Drive vienen en los metadatos)
    const reg = await registro(emp);
    const regDiff = reg.map((a) => (a.estado === 'pendiente' && aqui(a.destino, emp) ? a.antes || null : a)).filter(Boolean);
    const res = await AC().comparar(L, { clasificar: (r) => clasificarNombre(r), registro: regDiff });
    const pasan = [...res.nuevos, ...res.modificados].filter((x) => incluido(x.destino));
    avisoN[emp] = pasan.length; pintarEntrada();
    if (!pasan.length) return { estado: 'alDia', perdidos: (L.perdidos || []).length };
    const coste = pasan.reduce((a, x) => a + costeDe(x), 0);
    aviso(emp, `${pasan.length === 1 ? 'Un documento nuevo o modificado' : pasan.length + ' documentos nuevos o modificados'} en su carpeta «${escH(nombreC)}». Antes de cargar nada verá adónde va cada uno.`, [
      { id: 'docAvisoLeer', t: coste ? `Leerlos (≈ ${coste} ${coste === 1 ? 'consulta' : 'consultas'})` : 'Revisarlos (sin IA)', solid: true, ayuda: 'Descarga solo los documentos nuevos o modificados y le enseña adónde irá cada uno. La IA solo se usa al pulsar «Empezar».', fn: () => { quitarAviso(); panel(emp, { lista: L, alCerrar: trasCerrar }); } },
      { id: 'docAvisoCerrar', t: 'Más tarde', fn: () => quitarAviso() }]);
    return { estado: 'nuevos', n: pasan.length, coste };
  }
  // Arranque: solo en la página principal (no en el marco oculto del sistema estratégico)
  (function arrancar() {
    if (window.top !== window) return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      const p = P();
      if (p && p.user && montarEntrada()) { clearInterval(t); revisarAlAbrir().catch(() => { /* se comprueba con el botón */ }); }
      else if (n > 120) clearInterval(t);
    }, 250);
    window.addEventListener('atalaya:empresa', () => { pintarEntrada(); setTimeout(() => revisarAlAbrir().catch(() => {}), 300); });
  })();

  A.carpetaEmpresa = { revisarAlAbrir, anadir, bloqueo, estado, leerConfig, registro, conectar, desconectar, listar, clasificarNombre, destinoMapa, otroMundo, incluido, preparar, ejecutar, panel, control, ofrecer, manejar, enEstrategia, aPersonas, DEST };
})();
