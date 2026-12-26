/* Atalaya 360° · carpeta conectada de una empresa (módulo común, sin interfaz)
 *
 * Una empresa (cliente) puede tener una carpeta conectada de la que salen sus documentos. Este módulo la conecta, la
 * recorre entera con sus subcarpetas y compara cada archivo con el registro de lo ya procesado; quien lo usa decide qué
 * hace con cada tipo de archivo (el Mapa societario: escrituras y cuentas a su cola de lectura).
 *  · Local: File System Access API (showDirectoryPicker, solo lectura). El acceso se recuerda por cuenta y empresa en
 *    IndexedDB («atalaya-carpetas») y se vuelve a pedir permiso al listar. Sin esa API: <input webkitdirectory>, que hay
 *    que elegir cada vez.
 *  · Google Drive: solo si el servidor publica GOOGLE_CLIENT_ID y GOOGLE_PICKER_API_KEY en /api/health («google»). Permiso
 *    drive.file; el token se queda en la memoria del navegador. Si la API no deja listar la carpeta (con drive.file puede
 *    no hacerlo), se abre el selector dentro de la carpeta para que el usuario elija los archivos.
 *  · Huella: SHA-256 del contenido (local) o md5Checksum / modifiedTime (Drive). El identificador de cada archivo es el
 *    SHA-256 de su ruta dentro de la carpeta («a» + 40 caracteres).
 *
 * API (window.AtalayaCarpeta):
 *  bloqueo(empresa)                       → texto si no se puede conectar (empresa modelo, demostración, sin servidor) o null
 *  google()                               → { clientId, pickerKey } o null (Drive apagado)
 *  conectarLocal(empresa)                 → { conexion, lista } o null si se cancela. conexion = { tipo:'local', modo:'acceso'|'eleccion', nombre }
 *  conectarDrive()                        → { conexion, lista } o null. conexion = { tipo:'drive', modo:'drive', nombre, id }
 *  listar(conexion, empresa)              → lista o null (cancelado/sin permiso). lista = [{ ruta, file? | obtener()→File, huella? }]
 *                                           con todas las subcarpetas, a cualquier profundidad; lista.arbol = { carpetas,
 *                                           archivos, ocultos, errores: [{ ruta, motivo }], google? } (lo revisado)
 *  soltado(dataTransfer, empresa)         → { conexion, lista } si se ha soltado una carpeta en la página; si no, null
 *  comparar(lista, { clasificar, registro, enCurso }) → { nuevos, modificados, iguales, noReconocidos, duplicados, copias, errores, texto }
 *      copias: archivos con el mismo contenido que otro de la carpeta (o que uno ya leído): { id, ruta, huella, destino, de }
 *      duplicados: las copias que aún no están apuntadas como «duplicado» en el registro
 *      clasificar(ruta) → destino (p. ej. 'escritura', 'cuentas', o el mundo al que va) o null (no reconocido)
 *      registro: [{ id, huella, ... }] de lo ya procesado; enCurso(id, huella) → true si ya está en una cola
 *      nuevos / modificados: [{ id, ruta, huella, destino, previo, archivo() → Promise<File> }]
 *  entradaRegistro(x, { estado, destino, ...extra }) → documento del registro { id, ruta, huella, destino, estado, fecha, ... }
 *  olvidar(empresa)                       → borra el acceso local recordado
 */
(function () {
  'use strict';
  const AT = window.Atalaya || {};
  const P = () => AT.platform || {};
  const memoria = {}; // acceso local por clave (también si IndexedDB no puede guardarlo)
  const clave = (emp) => `${(P().user || {}).id || 'anon'}.${emp || 'principal'}`;

  /* IndexedDB: acceso a la carpeta local por cuenta y empresa */
  function idb() { return new Promise((res, rej) => { const r = indexedDB.open('atalaya-carpetas', 1); r.onupgradeneeded = () => r.result.createObjectStore('carpetas'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async function idbGet(k) { try { const d = await idb(); return await new Promise((res) => { const t = d.transaction('carpetas').objectStore('carpetas').get(k); t.onsuccess = () => res(t.result || null); t.onerror = () => res(null); }); } catch (e) { return null; } }
  async function idbSet(k, v) { try { const d = await idb(); await new Promise((res, rej) => { const t = d.transaction('carpetas', 'readwrite'); t.objectStore('carpetas').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { /* queda en memoria */ } }
  async function idbDel(k) { try { const d = await idb(); d.transaction('carpetas', 'readwrite').objectStore('carpetas').delete(k); } catch (e) { /* nada */ } }

  async function hex(buf) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((x) => x.toString(16).padStart(2, '0')).join(''); }
  const huella = async (f) => hex(await f.arrayBuffer());
  const idArchivo = async (ruta) => 'a' + (await hex(new TextEncoder().encode(ruta))).slice(0, 40);

  /* Progreso visible mientras se recorre la carpeta y se sacan las huellas (una carpeta grande tarda) */
  let progEl = null;
  function progreso(t) {
    if (!t) { if (progEl) { progEl.remove(); progEl = null; } return; }
    if (!progEl) { progEl = document.createElement('div'); progEl.className = 'carpeta-progreso'; progEl.setAttribute('role', 'status'); progEl.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;background:#181c25;color:#f5f3ee;border:1px solid #c9f24d;border-radius:8px;padding:10px 16px;font:500 14px/1.4 system-ui,sans-serif;max-width:90vw;box-shadow:0 10px 30px #0008'; document.body.append(progEl); }
    progEl.textContent = t;
  }
  // Elegir carpetas: Chrome y Edge (recuerdan la carpeta); otros navegadores de escritorio con <input webkitdirectory>.
  // En móviles y tabletas (iPhone, iPad, Android) no se pueden elegir carpetas.
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function soporte() {
    if (window.showDirectoryPicker) return null;
    if (movil() || !('webkitdirectory' in document.createElement('input'))) return 'En este dispositivo no se pueden elegir carpetas. Use un ordenador con Chrome o Edge, o añada los archivos uno a uno con «Añadir archivos».';
    return null;
  }
  const errorPicker = (e) => { if (e && e.name === 'AbortError') return null; throw new Error(e && e.name === 'SecurityError' ? 'El navegador no ha dejado abrir la carpeta. Vuelva a pulsar el botón; si es una carpeta del sistema (Escritorio, Documentos o Descargas enteras), elija una subcarpeta.' : 'No se ha podido abrir la carpeta: ' + ((e && e.message) || e)); };

  function bloqueo(emp) {
    const u = P().user || {};
    if (emp === 'modelo') return 'En la empresa modelo no se conectan carpetas: sus datos son un ejemplo guardado en este navegador.';
    if (u.demo) return 'En la cuenta de demostración no se conectan carpetas.';
    if (P().mode !== 'server') return 'Sin el servidor de Atalaya no se puede llevar el registro de la carpeta.';
    return null;
  }
  const google = () => (P().serverInfo || {}).google || null;

  /* Local: se recorre todo, subcarpeta a subcarpeta y a cualquier profundidad. Un archivo o una carpeta que no se puede
     leer (solo en la nube, bloqueado por otro programa, sin permiso) no para el recorrido: queda en «errores» con su motivo.
     Los ocultos (empiezan por «.» o «~$», Thumbs.db, desktop.ini) no se miran. La lista lleva en «arbol» lo revisado:
     { carpetas, archivos, ocultos, errores: [{ ruta, motivo }] } (con <input webkitdirectory> no se ven las carpetas vacías). */
  const oculto = (n) => n.startsWith('.') || n.startsWith('~$') || /^(thumbs\.db|desktop\.ini)$/i.test(n);
  const motivoLectura = (e) => (e && e.name === 'NotReadableError' ? 'no se puede leer: puede estar solo en la nube o abierto en otro programa' : e && e.name === 'NotFoundError' ? 'ha desaparecido mientras se leía' : e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'sin permiso para leerlo' : 'no se ha podido leer' + (e && e.message ? ': ' + e.message : ''));
  const respiro = () => new Promise((r) => setTimeout(r, 0));
  const arbolVacio = () => ({ carpetas: 0, archivos: 0, ocultos: 0, errores: [] });
  async function recorrer(dir, base, out, st) {
    try {
      for await (const e of dir.values()) {
        if (oculto(e.name)) { st.ocultos++; continue; }
        const ruta = base ? base + '/' + e.name : e.name;
        if (e.kind === 'directory') { st.carpetas++; await recorrer(e, ruta, out, st); continue; }
        try { out.push({ ruta, file: await e.getFile() }); } catch (x) { st.errores.push({ ruta, motivo: motivoLectura(x) }); }
        if ((out.length + st.errores.length) % 50 === 0) { progreso(`Leyendo la carpeta… ${st.carpetas} ${st.carpetas === 1 ? 'carpeta' : 'carpetas'} · ${out.length} archivos`); await respiro(); }
      }
    } catch (x) { st.errores.push({ ruta: (base || dir.name) + '/', motivo: 'la carpeta ' + motivoLectura(x).replace(/^no se ha podido leer/, 'no se ha podido abrir') }); }
    return out;
  }
  const conArbol = (L, st) => { st.archivos = L.length; Object.defineProperty(L, 'arbol', { value: st, enumerable: false, configurable: true, writable: true }); return L; };
  async function recorrerTodo(hd) { progreso('Leyendo la carpeta «' + hd.name + '»…'); const st = arbolVacio(); try { return conArbol(await recorrer(hd, '', [], st), st); } finally { progreso(null); } }
  // Lista de <input webkitdirectory> (o de lo que se suelta en la página): rutas relativas a la carpeta elegida
  function deRelativas(files) {
    const st = arbolVacio(), carpetas = new Set(), L = [];
    for (const f of files) {
      const p = (f.webkitRelativePath || f.name).split('/'), raiz = p.length > 1 ? p[0] : '', ruta = p.length > 1 ? p.slice(1).join('/') : p[0];
      if (ruta.split('/').some(oculto)) { st.ocultos++; continue; }
      const seg = ruta.split('/'); for (let i = 1; i < seg.length; i++) carpetas.add(seg.slice(0, i).join('/'));
      L.push({ raiz, ruta, file: f });
    }
    st.carpetas = carpetas.size;
    return conArbol(L, st);
  }
  function elegirDirectorio() {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true; i.hidden = true;
      i.onchange = () => { const L = deRelativas([...i.files]); i.remove(); res(L); };
      i.addEventListener('cancel', () => { i.remove(); res(null); });
      document.body.append(i); i.click();
    });
  }
  async function conectarLocal(emp) {
    const no = soporte(); if (no) throw new Error(no);
    if (window.showDirectoryPicker) {
      let hd; try { hd = await window.showDirectoryPicker({ id: 'atalaya-carpeta', mode: 'read' }); } catch (e) { return errorPicker(e); }
      memoria[clave(emp)] = hd; try { await idbSet(clave(emp), { tipo: 'local', handle: hd }); } catch (e) { /* sin IndexedDB: se elegirá de nuevo */ }
      return { conexion: { tipo: 'local', modo: 'acceso', nombre: hd.name }, lista: await recorrerTodo(hd) };
    }
    const L = await elegirDirectorio(); if (!L) return null;
    return { conexion: { tipo: 'local', modo: 'eleccion', nombre: (L[0] && L[0].raiz) || 'Carpeta' }, lista: L };
  }
  /* Lo que se suelta en la página: una carpeta (o varias) con todo lo que tiene dentro. Los «handles» se piden antes del
     primer await (el DataTransfer deja de valer al terminar el evento). → null si no se ha soltado ninguna carpeta; si no,
     { conexion, lista }: con una sola carpeta y File System Access, la carpeta queda conectada como si se hubiera elegido. */
  const hayCarpeta = (dt) => [...((dt && dt.items) || [])].some((x) => { try { const e = x.webkitGetAsEntry && x.webkitGetAsEntry(); return !!(e && e.isDirectory); } catch (z) { return false; } });
  async function recorrerEntrada(ent, base, out, st) {
    if (ent.isFile) { try { out.push({ ruta: base, file: await new Promise((ok, ko) => ent.file(ok, ko)) }); } catch (x) { st.errores.push({ ruta: base, motivo: motivoLectura(x) }); } return; }
    const lector = ent.createReader(); let lote;
    // readEntries da los hijos por tandas (de 100 en Chrome): se pide hasta que no quede ninguno
    do {
      lote = await new Promise((ok, ko) => lector.readEntries(ok, ko)).catch((x) => { st.errores.push({ ruta: base + '/', motivo: 'la carpeta ' + motivoLectura(x) }); return []; });
      for (const e of lote) { if (oculto(e.name)) { st.ocultos++; continue; } const r = base ? base + '/' + e.name : e.name; if (e.isDirectory) st.carpetas++; await recorrerEntrada(e, r, out, st); }
      await respiro();
    } while (lote.length);
  }
  async function soltado(dt, emp, o) {
    o = o || {}; const conectar = o.conectar !== false;
    const items = [...((dt && dt.items) || [])].filter((x) => x.kind === 'file');
    const P0 = items.map((x) => { let h = null, e = null, f = null; try { h = x.getAsFileSystemHandle ? x.getAsFileSystemHandle() : null; } catch (z) { /* sin API */ } try { e = x.webkitGetAsEntry ? x.webkitGetAsEntry() : null; } catch (z) { /* sin API */ } try { f = x.getAsFile ? x.getAsFile() : null; } catch (z) { /* nada */ } return { h, e, f }; });
    if (!P0.some((x) => x.e && x.e.isDirectory)) return null;
    for (const x of P0) { try { x.h = x.h ? await x.h : null; } catch (z) { x.h = null; } }
    const dirs = P0.filter((x) => (x.h && x.h.kind === 'directory') || (x.e && x.e.isDirectory));
    if (conectar && dirs.length === 1 && P0.length === 1 && dirs[0].h && dirs[0].h.kind === 'directory' && dirs[0].h.values) {
      const hd = dirs[0].h; memoria[clave(emp)] = hd; try { await idbSet(clave(emp), { tipo: 'local', handle: hd }); } catch (z) { /* sin IndexedDB */ }
      return { conexion: { tipo: 'local', modo: 'acceso', nombre: hd.name }, lista: await recorrerTodo(hd) };
    }
    // Sin conectar (ya hay una carpeta conectada): cada ruta lleva delante el nombre de la carpeta soltada
    if (!conectar && dirs.length && dirs.every((x) => x.h && x.h.kind === 'directory' && x.h.values) && P0.length === dirs.length) {
      const st = arbolVacio(), out = [];
      progreso('Leyendo la carpeta…');
      try { for (const x of dirs) { st.carpetas++; await recorrer(x.h, x.h.name, out, st); } } finally { progreso(null); }
      return { conexion: { tipo: 'local', modo: 'eleccion', nombre: dirs.map((x) => x.h.name).join(', ') }, lista: conArbol(out, st) };
    }
    // Sin File System Access (o varias cosas a la vez): se recorre con las entradas del navegador, sin recordar la carpeta
    const st = arbolVacio(), out = [], uno = conectar && dirs.length === 1 && P0.length === 1;
    progreso('Leyendo la carpeta…');
    try {
      for (const x of P0) {
        const e = x.e; if (!e) { if (x.f) out.push({ ruta: x.f.name, file: x.f }); continue; }
        if (oculto(e.name)) { st.ocultos++; continue; }
        if (e.isDirectory) { if (!uno) st.carpetas++; await recorrerEntrada(e, uno ? '' : e.name, out, st); } else await recorrerEntrada(e, e.name, out, st);
      }
    } finally { progreso(null); }
    out.forEach((x) => { x.ruta = x.ruta.replace(/^\//, ''); });
    return { conexion: { tipo: 'local', modo: 'eleccion', nombre: uno ? dirs[0].e.name : 'Archivos soltados' }, lista: conArbol(out, st) };
  }
  async function listarLocal(con, emp, avisar) {
    const no = soporte(); if (no) throw new Error(no);
    if (!window.showDirectoryPicker || con.modo === 'eleccion') { avisar('Elija de nuevo la carpeta: su navegador no permite recordarla.'); return elegirDirectorio(); }
    let hd = memoria[clave(emp)]; if (!hd) { const g = await idbGet(clave(emp)); hd = g && g.handle; }
    if (!hd) { avisar('Este navegador no recuerda la carpeta: elíjala de nuevo.'); try { hd = await window.showDirectoryPicker({ id: 'atalaya-carpeta', mode: 'read' }); } catch (e) { return errorPicker(e); } try { await idbSet(clave(emp), { tipo: 'local', handle: hd }); } catch (e) { /* sin IndexedDB */ } }
    memoria[clave(emp)] = hd;
    if (hd.queryPermission && (await hd.queryPermission({ mode: 'read' })) !== 'granted' && (await hd.requestPermission({ mode: 'read' })) !== 'granted') { avisar('Sin permiso para leer la carpeta.'); return null; }
    return recorrerTodo(hd);
  }

  /* Google Drive */
  let gToken = null;
  const GAPI = 'https://www.googleapis.com/drive/v3/files';
  function cargarScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se ha podido cargar el acceso a Google Drive.')); document.head.append(s); }); }
  async function googleListo() {
    const g = google(); if (!g) throw new Error('Google Drive no está configurado en este servidor.');
    if (!(window.google && window.google.accounts)) await cargarScript('https://accounts.google.com/gsi/client');
    if (!window.gapi) await cargarScript('https://apis.google.com/js/api.js');
    if (!(window.google && window.google.picker)) await new Promise((r) => window.gapi.load('picker', r));
    return g;
  }
  async function token() {
    const g = await googleListo(); if (gToken && gToken.exp > Date.now()) return gToken.t;
    return new Promise((res, rej) => {
      window.google.accounts.oauth2.initTokenClient({ client_id: g.clientId, scope: 'https://www.googleapis.com/auth/drive.file', callback: (r) => {
        if (!r || r.error) rej(new Error('Google no ha dado acceso: ' + ((r && r.error) || 'cancelado')));
        else { gToken = { t: r.access_token, exp: Date.now() + ((+r.expires_in || 3600) - 60) * 1000 }; res(r.access_token); }
      } }).requestAccessToken();
    });
  }
  async function picker(opts) {
    const g = await googleListo(), t = await token(), G = window.google.picker;
    return new Promise((res) => {
      const vista = opts.carpeta ? new G.DocsView(G.ViewId.DOCS).setParent(opts.carpeta).setIncludeFolders(true).setSelectFolderEnabled(true) : new G.DocsView(G.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
      const b = new G.PickerBuilder().setOAuthToken(t).setDeveloperKey(g.pickerKey).setLocale('es').addView(vista).setCallback((d) => { if (d.action === G.Action.PICKED) res(d.docs || []); else if (d.action === G.Action.CANCEL) res(null); });
      if (opts.multi) b.enableFeature(G.Feature.MULTISELECT_ENABLED);
      b.build().setVisible(true);
    });
  }
  async function gfetch(url, t) { const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } }); if (!r.ok) throw Object.assign(new Error('Google Drive: ' + r.status), { status: r.status }); return r; }
  const entradaDrive = (f, ruta, t, padre) => ({ ruta, drive: f.id, drive_carpeta: padre || (f.parents && f.parents[0]) || null, vacio: String(f.size) === '0', huella: 'drive:' + (f.md5Checksum || f.modifiedTime || f.id), obtener: async () => new File([await (await gfetch(`${GAPI}/${f.id}?alt=media`, t)).blob()], f.name, { type: f.mimeType || '' }) });
  const CARPETA_G = 'application/vnd.google-apps.folder', ATAJO_G = 'application/vnd.google-apps.shortcut';
  // Recorre una carpeta de Drive con todas sus subcarpetas (página a página) y los accesos directos a carpetas. Una
  // subcarpeta que falla no tira lo ya listado: queda en «errores». Los documentos de Google (Docs, Hojas…) no tienen
  // archivo que descargar: se dicen como «sin usar».
  async function hijosDrive(id, base, t, out, st, vistos) {
    st = st || arbolVacio(); vistos = vistos || new Set(); if (vistos.has(id)) return out; vistos.add(id);
    const q = encodeURIComponent(`'${id}' in parents and trashed=false`); let tok = '';
    try {
      do {
        const j = await (await gfetch(`${GAPI}?q=${q}&fields=nextPageToken,files(id,name,mimeType,size,md5Checksum,modifiedTime,shortcutDetails)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`, t)).json();
        for (const f of j.files || []) {
          if (oculto(f.name)) { st.ocultos++; continue; }
          const ruta = base ? base + '/' + f.name : f.name, sc = f.mimeType === ATAJO_G ? f.shortcutDetails || {} : null;
          if (f.mimeType === CARPETA_G || (sc && sc.targetMimeType === CARPETA_G)) { st.carpetas++; await hijosDrive(sc ? sc.targetId : f.id, ruta, t, out, st, vistos); }
          else if (/^application\/vnd\.google-apps\./.test(f.mimeType || '')) (st.google = st.google || []).push(ruta);
          else out.push(entradaDrive(f, ruta, t, id));
          if (out.length % 200 === 0) progreso(`Leyendo la carpeta de Google Drive… ${st.carpetas} carpetas · ${out.length} archivos`);
        }
        tok = j.nextPageToken || '';
      } while (tok);
    } catch (e) { if (!base) throw e; st.errores.push({ ruta: base + '/', motivo: 'Google Drive no ha dejado abrir la carpeta' + (e.status ? ` (${e.status})` : '') }); }
    return conArbol(out, st);
  }
  async function listarDrive(con, avisar) {
    const t = await token(); let L = [];
    try { L = await hijosDrive(con.id, '', t, []); } catch (e) { L = []; } finally { progreso(null); }
    if (L.length) return L;
    avisar('Con el permiso mínimo, Google no deja a Atalaya ver toda la carpeta: elija usted los archivos o las subcarpetas en la ventana que se abre.');
    const docs = await picker({ carpeta: con.id, multi: true }); if (!docs) return null;
    const out = [], st = arbolVacio();
    for (const d of docs) {
      // Una subcarpeta elegida se recorre entera, con su nombre delante
      if (d.mimeType === CARPETA_G) {
        st.carpetas++; const n0 = st.errores.length;
        try { const sub = await hijosDrive(d.id, d.name, t, [], st); out.push(...sub); if (!sub.length && st.errores.length === n0) st.errores.push({ ruta: d.name + '/', motivo: 'Google Drive no deja ver lo que hay dentro con el permiso mínimo: abra la carpeta en la ventana de Google y elija sus archivos' }); }
        catch (e) { st.errores.push({ ruta: d.name + '/', motivo: 'Google Drive no ha dejado abrir la carpeta' }); }
        continue;
      }
      let f = { id: d.id, name: d.name, mimeType: d.mimeType }; try { f = Object.assign(f, await (await gfetch(`${GAPI}/${d.id}?fields=id,name,mimeType,size,md5Checksum,modifiedTime,parents&supportsAllDrives=true`, t)).json()); } catch (e) { /* sin metadatos: huella por id */ }
      out.push(entradaDrive(f, d.name, t));
    }
    progreso(null);
    return conArbol(out, st);
  }
  async function conectarDrive(avisar) {
    const docs = await picker({}); if (!docs || !docs[0]) return null;
    const conexion = { tipo: 'drive', modo: 'drive', nombre: docs[0].name, id: docs[0].id };
    return { conexion, lista: await listarDrive(conexion, avisar || (() => {})) };
  }
  function listar(con, emp, avisar) { avisar = avisar || (() => {}); return con && con.tipo === 'drive' ? listarDrive(con, avisar) : listarLocal(con || {}, emp, avisar); }

  /* Qué hay de nuevo: compara cada archivo reconocido con el registro (huella). El registro va por ruta (el mismo nombre
     en dos subcarpetas son dos archivos) y las copias van por contenido: un archivo con la misma huella que otro de esta
     carpeta (o que uno ya leído que se ha movido o renombrado) es una copia: no se vuelve a leer y se dice de cuál
     («duplicados» son las que hay que apuntar en el registro; «copias», todas, también las ya apuntadas). Un archivo que no
     se puede abrir va a «errores» con su motivo y no para la comparación. */
  async function comparar(lista, o) {
    const reg = o.registro || [], res = { nuevos: [], modificados: [], iguales: 0, noReconocidos: [], duplicados: [], copias: [], errores: ((lista && lista.arbol && lista.arbol.errores) || []).slice() };
    const porId = new Map(reg.map((a) => [a.id, a])), leidoPorHuella = new Map();
    reg.forEach((a) => { if (a.huella && a.estado === 'procesado' && !leidoPorHuella.has(a.huella)) leidoPorHuella.set(a.huella, a); });
    const rec = [];
    for (const x of lista || []) { const destino = o.clasificar(x.ruta); if (!destino) res.noReconocidos.push(x.ruta); else rec.push({ x, destino, id: await idArchivo(x.ruta) }); }
    // Con dos copias, manda la que ya estaba en el registro; si no, la que no se llama «copia»; si no, la primera por ruta
    const pri = (r) => [porId.has(r.id) && porId.get(r.id).estado !== 'duplicado' ? 0 : 1, /\bcop(ia|y)\b|duplicad/i.test(r.x.ruta) ? 1 : 0, r.x.ruta];
    rec.sort((a, b) => { const A = pri(a), B = pri(b); return A[0] - B[0] || A[1] - B[1] || (A[2] < B[2] ? -1 : A[2] > B[2] ? 1 : 0); });
    const vistos = new Map(); let i = 0;
    try {
    for (const r of rec) {
      const { x, destino, id } = r;
      i++; if (rec.length > 3) { progreso(`Comprobando qué hay de nuevo… ${i} de ${rec.length} documentos`); if (i % 20 === 0) await respiro(); }
      if ((x.file && x.file.size === 0) || x.vacio) { res.errores.push({ ruta: x.ruta, motivo: 'el archivo está vacío (0 bytes): vuelva a guardarlo en la carpeta' }); continue; }
      let h; try { h = x.huella || await huella(x.file); } catch (e) { res.errores.push({ ruta: x.ruta, motivo: motivoLectura(e) }); continue; }
      const previo = porId.get(id) || null;
      const de = vistos.get(h) || (leidoPorHuella.has(h) && leidoPorHuella.get(h).id !== id ? leidoPorHuella.get(h).ruta : null);
      if (de) { const c = { id, ruta: x.ruta, huella: h, destino, de, previo }; res.copias.push(c); if (!(previo && previo.huella === h && previo.estado === 'duplicado')) res.duplicados.push(c); continue; }
      vistos.set(h, x.ruta);
      if ((previo && previo.huella === h && previo.estado !== 'duplicado') || (o.enCurso && o.enCurso(id, h))) { res.iguales++; continue; }
      (previo && previo.estado !== 'duplicado' ? res.modificados : res.nuevos).push({ id, ruta: x.ruta, huella: h, destino, drive: x.drive || null, drive_carpeta: x.drive_carpeta || null, previo: previo && previo.estado !== 'duplicado' ? previo : null, archivo: async () => x.file || x.obtener() });
    }
    } finally { progreso(null); }
    // Lo nuevo, en el orden de la carpeta
    const orden = new Map((lista || []).map((x, k) => [x.ruta, k])), porOrden = (a, b) => orden.get(a.ruta) - orden.get(b.ruta);
    res.nuevos.sort(porOrden); res.modificados.sort(porOrden); res.copias.sort(porOrden); res.duplicados.sort(porOrden);
    const n = res.nuevos.length, m = res.modificados.length, k = res.noReconocidos.length, c = res.copias.length, e = res.errores.length;
    res.texto = `${n} ${n === 1 ? 'nuevo' : 'nuevos'} · ${m} ${m === 1 ? 'modificado' : 'modificados'} · ${res.iguales} sin cambios${k ? ` · ${k} ${k === 1 ? 'no reconocido' : 'no reconocidos'}` : ''}${c ? ` · ${c} ${c === 1 ? 'copia repetida' : 'copias repetidas'}` : ''}${e ? ` · ${e} sin poder leer` : ''}`;
    return res;
  }
  const entradaRegistro = (x, o) => Object.assign({ id: x.id, ruta: x.ruta, huella: x.huella, destino: x.destino || null, fecha: new Date().toISOString() }, x.drive ? { drive: x.drive, drive_carpeta: x.drive_carpeta || null } : {}, o || {});

  // Un solo documento de la carpeta del ordenador, por su ruta. null: no hay permiso o este navegador no recuerda la carpeta
  async function abrirRuta(con, emp, ruta) {
    if (!con || con.tipo !== 'local' || con.modo === 'eleccion' || !window.showDirectoryPicker) return null;
    let hd = memoria[clave(emp)]; if (!hd) { const g = await idbGet(clave(emp)); hd = g && g.handle; } if (!hd) return null;
    if (hd.queryPermission && (await hd.queryPermission({ mode: 'read' })) !== 'granted' && (await hd.requestPermission({ mode: 'read' })) !== 'granted') return null;
    memoria[clave(emp)] = hd; const p = String(ruta).split('/'), nombre = p.pop();
    for (const d of p) hd = await hd.getDirectoryHandle(d);
    return (await hd.getFileHandle(nombre)).getFile();
  }
  window.AtalayaCarpeta = { bloqueo, abrirRuta, soporte, google, conectarLocal, conectarDrive, listar, comparar, soltado, hayCarpeta, deRelativas, entradaRegistro, olvidar: (emp) => { delete memoria[clave(emp)]; return idbDel(clave(emp)); }, idArchivo, huella };
})();
