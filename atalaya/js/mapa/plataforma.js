/* Atalaya 360° · Mapa societario · conexión con la plataforma de Atalaya
 *
 * Da al mapa (js/mapa/mapa.js) la misma interfaz que tenía como artefacto, pero sobre Atalaya:
 *  · Empresa activa: la de Atalaya (Atalaya.platform.empresas), con su selector de la barra superior.
 *  · db (colecciones y documentos «colección/id», con get, set, update, add, delete y onSnapshot): en el servidor de
 *    Atalaya, por cuenta y por empresa (/api/mapa/<empresa>). El servidor solo deja tocar las empresas de la cuenta de
 *    la sesión. La empresa modelo (Valdenorte) y el modo sin servidor guardan en este navegador, con un grupo de ejemplo.
 *  · sample (IA): /api/mapa/<empresa>/ia, con la cuota de IA de Atalaya; las páginas escaneadas van como imágenes JPEG.
 *  · Los documentos se eligen desde el ordenador (PDF, imágenes, Excel) y se leen en el navegador. De las escrituras se
 *    guardan en Atalaya el texto extraído, los datos del mapa que se confirmen y las imágenes de sus páginas (JPEG, una por
 *    documento «paginas/<escritura>_<n>», que no viajan en la carga inicial); el PDF original no se sube.
 *  · A.espacio: { bytes, limite } del mapa de la empresa (en el servidor, lo que dice el servidor tras cada escritura).
 *  · Descargas normales del navegador.
 *  · Contador: el uso de IA real de la cuenta (y de la empresa en Consultora y Grupos) y los créditos extra de la cuenta.
 */
(function () {
  'use strict';
  const A = (window.A360 = window.A360 || {});
  const AT = window.Atalaya || {};
  const P = () => AT.platform;
  const hoy = () => new Date().toISOString();
  const clon = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const partes = (p) => String(p).split('/').filter(Boolean);
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fechaCorta = (iso) => { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : iso; };

  /* ---------- Base de documentos con caché en memoria ----------
     almacen: { cargar() → {ruta: datos}, guardar(ruta, datos|null), leer(ruta) (opcional, para lo que no viene en la carga) }
     Los documentos de partida (base normativa y fiscal) están «de serie»: se ven sin guardarse y se guardan al cambiarlos. */
  function crearDb(almacen, deSerie) {
    let datos = {};
    const virtual = new Set();
    const oyentes = new Set();
    const avisar = () => Promise.resolve().then(() => oyentes.forEach((f) => { try { f(); } catch (e) { console.error(e); } }));
    const ruta2 = (p) => { const q = partes(p); if (q.length !== 2 || q.some((x) => x === '..' || x === '.')) throw Object.assign(new Error('Ruta no permitida'), { code: 'aislamiento' }); return q.join('/'); };
    const comprobar = (v) => { if (v && typeof v === 'object' && v.empresa_id && A.empresa && v.empresa_id !== A.empresa.id) throw Object.assign(new Error('El dato pertenece a otra empresa: no se guarda'), { code: 'aislamiento' }); };
    async function escribir(ruta, v) {
      comprobar(v);
      await almacen.guardar(ruta, v);
      if (v == null) delete datos[ruta]; else datos[ruta] = clon(v);
      virtual.delete(ruta);
      avisar();
    }
    function doc(p) {
      const ruta = ruta2(p), id = partes(ruta).pop();
      const snap = () => ({ id, exists: ruta in datos, data: () => clon(datos[ruta]) });
      return {
        id, path: ruta,
        async get() { if (!(ruta in datos) && almacen.leer) { const v = await almacen.leer(ruta); if (v != null) return { id, exists: true, data: () => clon(v) }; } return snap(); },
        set: (v, o) => escribir(ruta, o && o.merge ? Object.assign({}, datos[ruta] || {}, clon(v)) : clon(v)),
        async update(v) { if (!(ruta in datos)) throw Object.assign(new Error('No existe ' + ruta), { code: 'not_found' }); return escribir(ruta, Object.assign({}, datos[ruta], clon(v))); },
        delete: () => escribir(ruta, null),
        onSnapshot(cb) { const f = () => cb(snap()); oyentes.add(f); f(); return () => oyentes.delete(f); }
      };
    }
    function collection(col) {
      col = partes(col).join('/'); if (!/^[\w-]+$/.test(col)) throw Object.assign(new Error('Colección no permitida'), { code: 'aislamiento' });
      const lista = () => Object.keys(datos).filter((k) => k.startsWith(col + '/')).sort().map((k) => ({ id: k.slice(col.length + 1), data: () => clon(datos[k]) }));
      return {
        path: col,
        doc: (id) => doc(col + '/' + (id || nuevoId())),
        async add(v) { const d = doc(col + '/' + nuevoId()); await d.set(v); return d; },
        async get() { const docs = lista(); return { docs, size: docs.length, empty: !docs.length }; },
        onSnapshot(cb) { const f = () => { const docs = lista(); cb({ docs, size: docs.length, empty: !docs.length }); }; oyentes.add(f); f(); return () => oyentes.delete(f); }
      };
    }
    return {
      doc, collection,
      async cargar() {
        datos = Object.assign({}, await almacen.cargar());
        const hay = new Set(Object.keys(datos).map((k) => k.split('/')[0]));
        for (const [ruta, v] of Object.entries(deSerie || {})) if (!hay.has(ruta.split('/')[0])) { datos[ruta] = clon(v); virtual.add(ruta); }
        // Un dato de serie que se cambia se guarda entero (update sobre un documento que aún no está guardado)
        return datos;
      },
      vacia: () => !Object.keys(datos).some((k) => !virtual.has(k)),
      _datos: () => datos
    };
  }

  // Base normativa y fiscal de partida (js/mapa/conocimiento.js)
  function deSerie() {
    const C = window.A360_CONOCIMIENTO, out = {}; if (!C) return out;
    C.NORMAS.forEach((n) => { out['normas/' + n.id] = n; });
    C.FISCAL.forEach((f) => { out['fiscal/' + f.ano] = f; });
    return out;
  }

  /* ---------- Conexión con el servidor ----------
     Un fallo de red (el navegador no recibe respuesta: «Failed to fetch») o una pasarela sin el servidor detrás (502, 503
     o 504, o un 404 sin JSON, sin un error de Atalaya en el cuerpo, como durante un despliegue) no se enseña tal cual. Las lecturas y las
     escrituras de documentos (PUT y DELETE de un documento: repetirlas da lo mismo) se reintentan solas con esperas
     crecientes; si sigue sin haber conexión, el error lleva code «red» y un mensaje llano. Las consultas de IA se repiten
     con la misma clave, que el servidor reconoce (no se cobran dos veces): ver crearSample. A.esperarServidor() espera a que /api/health responda. */
  const MSG_RED = 'No hay conexión con el servidor de Atalaya. Sus datos no se han perdido: vuelva a intentarlo en un momento.';
  // (Atalaya siempre responde JSON con «error»: un 404 sin cuerpo JSON es el proxy, sin la ruta del servidor detrás)
  const esRed = (e) => !!e && (e.code === 'red' || e.name === 'TypeError' || (((e.status >= 502 && e.status <= 504) || e.status === 404) && !(e.body && e.body.error)));
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  // Esperas entre reintentos (las pruebas las acortan con window.A360_ESPERAS_RED antes de cargar la página)
  const esperasRed = () => (Array.isArray(window.A360_ESPERAS_RED) ? window.A360_ESPERAS_RED : [500, 1500, 3500, 7000]);
  const errorRed = (e) => Object.assign(new Error(MSG_RED), { code: 'red', causa: (e && e.message) || '' });
  async function conRed(fn, reintentar) {
    const esperas = reintentar ? esperasRed() : []; let ult = null;
    for (let i = 0; ; i++) {
      try { return await fn(); } catch (e) {
        if (!esRed(e)) throw e;
        ult = e; if (i >= esperas.length) break;
        await dormir(esperas[i]);
      }
    }
    throw errorRed(ult);
  }
  A.MSG_RED = MSG_RED; A.esRed = esRed;
  // Espera a que el servidor vuelva a responder (hasta maxMs; por defecto 90 s, window.A360_ESPERA_SERVIDOR en las pruebas)
  A.esperarServidor = async function (maxMs, cada) {
    const fin = Date.now() + (maxMs != null ? maxMs : (+window.A360_ESPERA_SERVIDOR || 90000));
    let paso = 1000;
    for (;;) {
      try { const r = await fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' }); if (r.ok) return true; } catch (e) { /* sigue sin conexión */ }
      if (Date.now() + paso > fin) return false;
      if (cada) { try { cada(); } catch (e) { /* nada */ } }
      await dormir(paso); paso = Math.min(paso * 1.6, 8000);
    }
  };

  /* ---------- Almacenes ---------- */
  function almacenServidor(emp) {
    const base = '/mapa/' + encodeURIComponent(emp);
    return {
      tipo: 'servidor',
      async cargar() { const r = await conRed(() => P().api(base), true); A.cuotaInicial = r.cuota; A.espacio = { bytes: r.bytes, limite: r.limite }; return r.docs || {}; },
      async guardar(ruta, v) {
        const r = await conRed(() => (v == null ? P().api(base + '/d/' + ruta, { method: 'DELETE', body: '{}' }) : P().api(base + '/d/' + ruta, { method: 'PUT', body: JSON.stringify({ v }) })), true);
        if (r && r.bytes != null) A.espacio = { bytes: r.bytes, limite: (A.espacio && A.espacio.limite) || null };
      },
      async leer(ruta) { const r = await conRed(() => P().api(base + '/d/' + ruta), true); return r ? r.v : null; }
    };
  }
  // En este navegador (empresa modelo y modo sin servidor) el mapa cabe en el almacenamiento local: unos 4 millones de caracteres
  const LIMITE_LOCAL = 4 * 1024 * 1024;
  function almacenLocal(clave, ejemplo) {
    const LS = { get() { try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(clave, JSON.stringify(v)); return true; } catch (e) { return false; } } };
    return {
      tipo: 'local',
      async cargar() {
        let d = LS.get();
        if (ejemplo && A.ejemploMapa) {
          /* El ejemplo guardado de una versión anterior se renueva si nadie lo ha tocado (sin entradas propias en el
             historial: todo cambio del mapa deja una); si se cambió, se conserva y el aviso ofrece volver al de partida */
          const ver = (A.ejemploMapa.VERSION || {})[ejemplo] || 1, cfg = (d && d['config/general']) || {};
          const viejo = !!d && (+cfg.ejemplo_version || 1) < ver;
          const tocado = viejo && Object.keys(d).some((k) => k.startsWith('historial/') && !k.startsWith('historial/ej'));
          A.ejemploAntiguo = viejo && tocado;
          if (!d || (viejo && !tocado)) { d = A.ejemploMapa(ejemplo); LS.set(d); }
        }
        A.espacio = { bytes: JSON.stringify(d || {}).length, limite: LIMITE_LOCAL }; return d || {}; },
      async guardar(ruta, v) { const d = LS.get() || {}; if (v == null) delete d[ruta]; else d[ruta] = v; const j = JSON.stringify(d); if (j.length > LIMITE_LOCAL || !LS.set(d)) throw new Error('No queda sitio en este navegador para guardar el mapa.'); A.espacio = { bytes: j.length, limite: LIMITE_LOCAL }; },
      reiniciar() { try { localStorage.removeItem(clave); } catch (e) { /* nada */ } }
    };
  }

  /* ---------- Contador de IA: la cuota real de Atalaya ---------- */
  function contador() {
    let cuota = null; const oyentes = new Set();
    const resumen = () => {
      if (!cuota) return { pct: 0, texto: 'IA', detalle: 'Uso de IA de su cuenta.', cuota: null };
      // IA cubierta por Atalaya: sin cuotas que enseñar
      if (cuota.cubierta) return { pct: 0, texto: 'IA cubierta', detalle: 'Atalaya cubre el uso de IA de su cuenta: las lecturas y consultas no gastan su cuota ni créditos.', cuota, creditos: null, cubierta: true };
      const e = cuota.empresa, c = cuota.cuenta;
      const pe = e ? Math.max(e.mes / e.limMes, e.dia / e.limDia) : 0, pc = c.limite ? c.usado / c.limite : 0, pct = Math.min(100, Math.max(pe, pc) * 100);
      const n = (x) => (Math.round(x * 100) / 100).toLocaleString('es-ES');
      const d = new Date(), reinicio = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10);
      // Créditos extra de la cuenta: se usan solos al llegar a un límite (el historial, en el menú de la cuenta)
      const cr = cuota.creditos != null && !cuota.demo ? +cuota.creditos || 0 : null;
      const detalle = (e ? `Esta empresa: ${n(e.mes)} de ${e.limMes} consultas este mes (se renueva el ${fechaCorta(reinicio)}) y ${n(e.dia)} de ${e.limDia} hoy. ` : '') + `Su cuenta: ${n(c.usado)} de ${c.limite} consultas hoy (se renueva mañana).` + (cuota.demo ? ' Cuenta de demostración: con un tope diario de uso de IA compartido por quienes la usan.' : '') + (cr != null ? ` Créditos extra: ${n(cr)} (se usan solos al llegar al límite; el historial está en el menú de su cuenta, «Uso de IA · Créditos extra»).` : '');
      return { pct, texto: `IA ${Math.round(pct)} %` + (cr ? ` · Créditos extra: ${n(cr)}` : ''), detalle, cuota, creditos: cr };
    };
    return {
      poner(q) { if (!q) return; const antes = resumen().pct; cuota = q; const r = resumen(); oyentes.forEach((f) => f(r)); for (const u of [70, 90]) if (antes < u && r.pct >= u && A._aviso) A._aviso(`Ha usado el ${u} % de la IA disponible. ${r.detalle}`); },
      resumen, onCambio: (f) => { oyentes.add(f); f(resumen()); return () => oyentes.delete(f); },
      async refrescar() { if (A.modo !== 'atalaya' || !A.empresa) return; try { const r = await P().api('/mapa/' + encodeURIComponent(A.empresaServidor) + '/ia'); this.poner(r.cuota); } catch (e) { /* se queda como estaba */ } }
    };
  }

  /* ---------- IA ---------- */
  // Cada imagen se reduce a JPEG de 1.600 píxeles de lado como mucho (las páginas escaneadas ya llegan así de pdf.js)
  async function aJpeg(blob, lado, calidad) {
    const bmp = await createImageBitmap(blob);
    const f = Math.min(1, lado / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * f); cv.height = Math.round(bmp.height * f);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', calidad).split(',')[1];
  }
  // Las páginas que ya llegan como JPEG en base64 ({ media_type, data }, las de las escrituras) se mandan tal cual: no se
  // vuelven a dibujar ni a comprimir
  async function imagenes(lista) {
    const hechas = lista.every((b) => b && typeof b.data === 'string' && b.media_type);
    if (hechas && lista.reduce((a, x) => a + x.data.length, 0) < 10 * 1024 * 1024) return lista.map((b) => ({ media_type: b.media_type, data: b.data }));
    const blobs = await Promise.all(lista.map(async (b) => (b && typeof b.data === 'string' ? (await fetch('data:' + b.media_type + ';base64,' + b.data)).blob() : b)));
    for (const [lado, cal] of [[1600, 0.72], [1300, 0.6], [1000, 0.5]]) {
      const out = [];
      for (const b of blobs) out.push({ media_type: 'image/jpeg', data: await aJpeg(b, lado, cal) });
      if (out.reduce((a, x) => a + x.data.length, 0) < 10 * 1024 * 1024) return out;
    }
    throw Object.assign(new Error('Las páginas pesan demasiado para leerlas de una vez. Suba el documento en varias partes.'), { motivo: 'peso' });
  }
  /* Reintentos de la IA del mapa. Cada consulta lleva una clave: si se repite (porque la respuesta se perdió por un corte de
     red o del proxy), el servidor devuelve la primera sin llamar otra vez a la IA ni cobrarla dos veces. Se repite sola:
     · sin conexión o el proxy sin el servidor detrás (esRed);
     · la IA saturada o sin respuesta (503 y 502 del servidor con motivo «saturada» o «sin_respuesta»: el servidor ya
       devolvió la cuota de ese intento).
     Nunca se repite un 429 de la cuota de Atalaya ni un error de la consulta (400, 413, 422). Esperas: window.A360_ESPERAS_IA
     en las pruebas; si no, 4 y 15 s. La consulta pide «latido» (ver conLatido en el servidor): un error que llega cuando la
     respuesta ya había empezado viene en el cuerpo ({ fallo: código }) y se trata igual que con su código. */
  const esperasIA = () => (Array.isArray(window.A360_ESPERAS_IA) ? window.A360_ESPERAS_IA : [4000, 15000]);
  const iaPasajera = (e) => !!e && (e.status === 503 || e.status === 502) && !!e.body && ['saturada', 'sin_respuesta'].includes(e.body.motivo);
  let nClave = 0;
  const nuevaClave = () => 'c' + Date.now().toString(36) + (++nClave).toString(36) + Math.random().toString(36).slice(2, 8);
  A.iaPasajera = iaPasajera;
  function crearSample(empServidor, cnt) {
    async function llamar(entrada, opts, json) {
      opts = opts || {};
      const body = { tier: opts.modelTier === 'complex' ? 'complex' : '', json, tarea: opts.tarea || '', clave: opts.clave || nuevaClave(), latido: true };
      if (Array.isArray(entrada)) body.messages = entrada.map((m) => ({ role: m.role, content: typeof m.content === 'string' ? m.content : (m.content || []).map((x) => x.text || '').join('\n') }));
      else body.prompt = String(entrada || '');
      if (opts.images && opts.images.length) body.images = await imagenes(opts.images);
      const cuerpo = JSON.stringify(body), esperas = esperasIA();
      for (let i = 0; ; i++) {
        try {
          const r = await P().api('/mapa/' + encodeURIComponent(empServidor) + '/ia', { method: 'POST', body: cuerpo });
          // Respuesta vacía (la conexión se cortó después del latido): como sin conexión, se repite con la misma clave
          if (!r || typeof r !== 'object') throw Object.assign(new Error('Respuesta vacía'), { code: 'red' });
          if (r && r.fallo) throw Object.assign(new Error(r.error || 'Error del servidor (' + r.fallo + ')'), { status: r.fallo, body: r });
          cnt.poner(r.cuota);
          return r;
        } catch (e) {
          const red = esRed(e), otra = (red || iaPasajera(e)) && i < esperas.length;
          if (!otra) throw red ? errorRed(e) : e;
          if (opts.alReintentar) { try { opts.alReintentar({ intento: i + 1, red, error: e }); } catch (x) { /* nada */ } }
          await dormir(esperas[i]);
        }
      }
    }
    const f = async (entrada, opts) => { const r = await llamar(entrada, opts, false); if (opts && opts.onText) { try { opts.onText({ text: r.text }); } catch (e) { /* nada */ } } return { text: r.text }; };
    f.json = async (entrada, opts) => (await llamar(entrada, opts, true)).datos;
    // Páginas como imagen por consulta: el máximo que admite el servidor (las escrituras más largas se leen por partes)
    f.limits = async () => ({ images: { maxCount: 20 } });
    return f;
  }

  /* ---------- Descargas normales del navegador ---------- */
  const descargas = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename || 'archivo'; a.rel = 'noopener';
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }
  };
  A.descargas = descargas;

  /* ---------- Lectores y generador de PDF, a demanda desde cdnjs (como js/docs.js) ---------- */
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
  const LIBS = { pdf: ['pdf.js/3.11.174/pdf.min.js', () => window.pdfjsLib], xlsx: ['xlsx/0.18.5/xlsx.full.min.js', () => window.XLSX], html2pdf: ['html2pdf.js/0.10.1/html2pdf.bundle.min.js', () => window.html2pdf] };
  const cargando = {};
  A.lib = function (k) {
    const [src, ok] = LIBS[k]; if (ok()) return Promise.resolve(ok());
    if (!cargando[k]) cargando[k] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = CDN + src; s.onload = () => res(ok()); s.onerror = () => { delete cargando[k]; rej(new Error('No se ha podido cargar el lector necesario. Compruebe la conexión y vuelva a intentarlo.')); }; document.head.appendChild(s); });
    return cargando[k];
  };
  A.fechaCorta = fechaCorta;

  /* ---------- Copia publicada para el cliente (cuenta con roles): mapa.html?copia=<empresa>&cuenta=<cuenta> ----------
     Solo lectura: los documentos vienen de lo publicado (/api/publicado/<empresa>, ya filtrado por el servidor según el
     papel) o, con previa=1, de la vista previa del titular o del consultor. Nada se guarda: guardar no hace nada y no hay IA. */
  async function iniciarCopia(qs) {
    const pl = P(), emp = qs.get('copia'), cuenta = qs.get('cuenta'), previa = qs.get('previa') === '1', rol = qs.get('rol');
    if (!/^[\w-]{1,40}$/.test(emp || '') || (cuenta && !/^[\w-]{1,40}$/.test(cuenta))) throw new Error('Copia no válida');
    const opt = cuenta ? { headers: { 'X-Atalaya-Cuenta': cuenta } } : {};
    const r = previa ? (await pl.api('/accesos/copias/' + encodeURIComponent(emp) + (/^[a-z_]{1,30}$/.test(rol || '') ? '?rol=' + rol : ''), opt)).previa : await pl.api('/publicado/' + encodeURIComponent(emp), opt);
    if (!r || !r.mapa) throw new Error('Su acceso no incluye el mapa societario.');
    const docs = r.mapa;
    const almacen = { tipo: 'copia', async cargar() { A.espacio = null; return docs; }, async guardar() { /* solo lectura: no se guarda nada */ }, async leer() { return null; } };
    A.modo = 'copia';
    A.copia = { empresa: emp, nombre: r.nombre, version: r.version, fecha: r.fecha, autor: r.autor || null, previa, cuenta: cuenta || null };
    A.empresaServidor = emp; A.almacen = almacen;
    const db = crearDb(almacen, deSerie());
    const datos = await db.cargar(), cfg = datos['config/general'] || {};
    const nombre = r.nombre || 'Grupo';
    A.empresa = { id: emp, nombre, corto: nombre.slice(0, 28), contexto: '', cabecera: cfg.cabecera || null, modelo: false, ejemplo: false, copia: true };
    A.db = db; A.contador = contador(); A.sample = null;
    return { empresa: A.empresa, db, sample: null, mcp: null };
  }

  /* ---------- Arranque: la empresa activa de Atalaya ---------- */
  A.modo = 'local';
  A.iniciar = async function (aviso) {
    A._aviso = aviso || ((t) => console.log(t));
    const qsCopia = new URLSearchParams(location.search);
    if (qsCopia.get('copia')) return iniciarCopia(qsCopia);
    const pl = P();
    const e = pl && pl.empresas && pl.empresas.activa ? pl.empresas.activa() : null;
    const emp = (e && e.id) || 'principal';
    const servidor = pl && pl.mode === 'server' && emp !== 'modelo';
    const u = (pl && pl.user) || {};
    const almacen = servidor ? almacenServidor(emp) : almacenLocal(`atalaya.mapa.${u.id || 'anon'}.${emp}`, emp === 'modelo' ? 'modelo' : null);
    A.modo = servidor ? 'atalaya' : 'local';
    A.empresaServidor = emp === 'modelo' ? 'principal' : emp; // la IA de la empresa modelo cuenta como la principal
    A.almacen = almacen;
    const db = crearDb(almacen, deSerie());
    const datos = await db.cargar();
    const cfg = datos['config/general'] || {};
    const nombre = (e && e.nombre) || u.empresa || 'Mi empresa';
    A.empresa = { id: emp, nombre, corto: nombre.replace(/,?\s*S\.?[LA]\.?U?\.?$/i, '').slice(0, 28), contexto: cfg.contexto || (e && e.actividad ? 'empresa de ' + String(e.actividad).toLowerCase() : 'empresa familiar que usa el Mapa societario de Atalaya 360°'), cabecera: cfg.cabecera || null, modelo: emp === 'modelo', ejemplo: !!cfg.ejemplo };
    A.db = db;
    A.contador = contador();
    if (A.cuotaInicial) A.contador.poner(A.cuotaInicial);
    const conIA = !!(pl && pl.mode === 'server' && pl.serverInfo && pl.serverInfo.ia);
    A.sample = conIA ? crearSample(A.empresaServidor, A.contador) : null;
    if (conIA && !A.cuotaInicial) A.contador.refrescar();
    // Cuántas escrituras y consultas de IA a la vez (lo decide el servidor: MAPA_LECTURAS_A_LA_VEZ y MAPA_IA_A_LA_VEZ)
    if (conIA) { try { const r = await pl.api('/mapa/' + encodeURIComponent(A.empresaServidor) + '/ia'); if (r && r.lectura) A.lecturaCfg = r.lectura; if (r && r.cuota && !A.cuotaInicial) A.contador.poner(r.cuota); } catch (e) { /* valores por defecto */ } }
    return { empresa: A.empresa, db, sample: A.sample, mcp: null };
  };
  // Otras empresas de la cuenta que ya tienen mapa (para ofrecerlas en el mapa vacío)
  A.otrasConMapa = async function () {
    const pl = P(); if (!pl || pl.mode !== 'server') return [];
    try { const r = await pl.api('/mapa'); const lista = pl.empresas.lista(); return Object.entries(r.empresas || {}).filter(([id, n]) => n && id !== (A.empresa && A.empresa.id)).map(([id, n]) => ({ id, n, nombre: (lista.find((x) => x.id === id) || {}).nombre || id })).filter((x) => lista.some((y) => y.id === x.id)); } catch (e) { return []; }
  };
  // La empresa modelo vuelve a su grupo de ejemplo
  A.restablecerEjemplo = function () { if (A.almacen && A.almacen.reiniciar) { A.almacen.reiniciar(); location.reload(); } };
})();
