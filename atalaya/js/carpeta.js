/* Atalaya 360° · carpeta conectada de una empresa (módulo común, sin interfaz)
 *
 * Una empresa (cliente) puede tener una carpeta conectada de la que salen sus documentos. Este módulo la conecta, la
 * recorre entera con sus subcarpetas y compara cada archivo con el registro de lo ya procesado; quien lo usa decide qué
 * hace con cada tipo de archivo (el Mapa societario: escrituras y cuentas a su cola de lectura).
 *  · Local: File System Access API (showDirectoryPicker, solo lectura). El acceso se recuerda por cuenta y empresa en
 *    IndexedDB («atalaya-carpetas») y se vuelve a pedir permiso al listar. Sin esa API: <input webkitdirectory>, que hay
 *    que elegir cada vez.
 *  · Google Drive: solo si el servidor publica GOOGLE_CLIENT_ID y GOOGLE_PICKER_API_KEY en /api/health («google»). Permiso
 *    drive.file: carpeta como ancla y, dentro, los archivos que elige el usuario (ver «Google Drive» más abajo).
 *  · Huella: SHA-256 del contenido (local) o md5Checksum / modifiedTime (Drive). El identificador de cada archivo es el
 *    SHA-256 de su ruta dentro de la carpeta («a» + 40 caracteres).
 *
 * API (window.AtalayaCarpeta):
 *  bloqueo(empresa)                       → texto si no se puede conectar (empresa modelo, demostración, sin servidor) o null
 *  google()                               → { clientId, pickerKey } o null (Drive apagado)
 *  conectarLocal(empresa)                 → { conexion, lista } o null si se cancela. conexion = { tipo:'local', modo:'acceso'|'eleccion', nombre }
 *  conectarDrive()                        → { conexion, lista } o null. conexion = { tipo:'drive', modo:'drive', nombre, id }
 *  listar(conexion, empresa)              → lista o null (cancelado/sin permiso). lista = [{ ruta, file? | obtener()→File, huella? }]
 *  comparar(lista, { clasificar, registro, enCurso }) → { nuevos, modificados, iguales, noReconocidos, texto }
 *      clasificar(ruta) → destino (p. ej. 'escritura', 'cuentas', o el mundo al que va) o null (no reconocido)
 *      registro: [{ id, huella, ... }] de lo ya procesado; enCurso(id, huella) → true si ya está en una cola
 *      nuevos / modificados: [{ id, ruta, huella, destino, previo, archivo() → Promise<File> }]
 *  entradaRegistro(x, { estado, destino, ...extra }) → documento del registro { id, ruta, huella, destino, estado, fecha, ... }
 *  olvidar(empresa)                       → borra el acceso local recordado
 *  anadirDrive(conexion, avisar)          → { conexion, lista }: abre el selector dentro de la carpeta para sumar archivos nuevos
 *  listar(conexion, emp, avisar, { silencioso }) → con silencioso (Drive) no abre ninguna ventana: si Google necesita un clic, falla con e.silencio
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
  // Identificador de un archivo: de su ruta en la carpeta; en Drive, de su id («drive:<id>», no cambia al renombrarlo)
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

  /* Local */
  async function recorrer(dir, base, out) {
    for await (const e of dir.values()) {
      if (e.name.startsWith('.')) continue;
      const ruta = base ? base + '/' + e.name : e.name;
      if (e.kind === 'directory') await recorrer(e, ruta, out); else { out.push({ ruta, file: await e.getFile() }); if (out.length % 25 === 0) progreso(`Leyendo la carpeta… ${out.length} archivos`); }
    }
    return out;
  }
  async function recorrerTodo(hd) { progreso('Leyendo la carpeta «' + hd.name + '»…'); try { return await recorrer(hd, '', []); } finally { progreso(null); } }
  function elegirDirectorio() {
    return new Promise((res) => {
      const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true; i.hidden = true;
      i.onchange = () => { const L = [...i.files].map((f) => { const p = (f.webkitRelativePath || f.name).split('/'); return { raiz: p.length > 1 ? p[0] : '', ruta: p.length > 1 ? p.slice(1).join('/') : p[0], file: f }; }).filter((x) => !x.ruta.split('/').some((s) => s.startsWith('.'))); i.remove(); res(L); };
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
  async function listarLocal(con, emp, avisar) {
    const no = soporte(); if (no) throw new Error(no);
    if (!window.showDirectoryPicker || con.modo === 'eleccion') { avisar('Elija de nuevo la carpeta: su navegador no permite recordarla.'); return elegirDirectorio(); }
    let hd = memoria[clave(emp)]; if (!hd) { const g = await idbGet(clave(emp)); hd = g && g.handle; }
    if (!hd) { avisar('Este navegador no recuerda la carpeta: elíjala de nuevo.'); try { hd = await window.showDirectoryPicker({ id: 'atalaya-carpeta', mode: 'read' }); } catch (e) { return errorPicker(e); } try { await idbSet(clave(emp), { tipo: 'local', handle: hd }); } catch (e) { /* sin IndexedDB */ } }
    memoria[clave(emp)] = hd;
    if (hd.queryPermission && (await hd.queryPermission({ mode: 'read' })) !== 'granted' && (await hd.requestPermission({ mode: 'read' })) !== 'granted') { avisar('Sin permiso para leer la carpeta.'); return null; }
    return recorrerTodo(hd);
  }

  /* Google Drive (permiso drive.file).
     Con drive.file, Google abre a Atalaya solo los archivos que el usuario elige en el selector de Google (Picker): elegir la
     carpeta da acceso a la carpeta, no a lo que tiene dentro. Por eso la conexión se hace en dos pasos: 1) elegir la carpeta
     (queda como ancla: su id y su nombre) y 2) elegir dentro de ella los archivos (selección múltiple). Atalaya guarda en la
     conexión solo ids y nombres. Al volver, pregunta a Drive por la carpeta y por cada archivo conocido (solo metadatos: id,
     nombre, fecha de modificación y md5): lo cambiado se descarga al cargarlo. Los archivos que se añadan después a la carpeta
     no los ve hasta que el usuario los elige con «Añadir archivos nuevos de la carpeta» (si Google los dejara ver al listar la
     carpeta, entrarían solos). Documentos, hojas y presentaciones de Google se exportan a PDF o a Excel (hasta 10 MB, límite de
     Google). El token vive en la memoria y en la sesión de la pestaña (caduca en una hora); nunca va al servidor. */
  let gToken = null;
  const GAPI = 'https://www.googleapis.com/drive/v3/files';
  const CAMPOS = 'id,name,mimeType,md5Checksum,modifiedTime,parents,trashed,size';
  const CARPETA_MIME = 'application/vnd.google-apps.folder';
  const EXPORTA = { 'application/vnd.google-apps.document': ['application/pdf', '.pdf'], 'application/vnd.google-apps.spreadsheet': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx'], 'application/vnd.google-apps.presentation': ['application/pdf', '.pdf'] };
  const ssClave = () => 'atalaya.gdrive.' + ((P().user || {}).id || 'anon');
  function tokenGuardado() {
    if (gToken && gToken.exp > Date.now()) return gToken.t;
    try { const x = JSON.parse(sessionStorage.getItem(ssClave()) || 'null'); if (x && x.exp > Date.now()) { gToken = x; return x.t; } } catch (e) { /* sin sesión */ }
    return null;
  }
  function olvidarToken() { gToken = null; try { sessionStorage.removeItem(ssClave()); } catch (e) { /* sin sesión */ } }
  function cargarScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`) && (src.includes('gsi') ? window.google && window.google.accounts : window.gapi)) return res(); const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('No se ha podido cargar el acceso a Google Drive.')); document.head.append(s); }); }
  async function googleListo(conPicker) {
    const g = google(); if (!g) throw new Error('Google Drive está pendiente de activar por la administración.');
    if (!(window.google && window.google.accounts)) await cargarScript('https://accounts.google.com/gsi/client');
    if (conPicker) {
      if (!window.gapi) await cargarScript('https://apis.google.com/js/api.js');
      if (!(window.google && window.google.picker)) await new Promise((r) => window.gapi.load('picker', r));
    }
    return g;
  }
  /* Token de Google. silencioso: sin ventanas (prompt «none»): si Google necesita preguntar algo, o el navegador bloquea la
     ventana porque no la ha abierto un clic, falla con e.silencio = true y quien llama ofrece «Comprobar la carpeta». */
  async function token(o) {
    o = o || {};
    const t0 = tokenGuardado(); if (t0) return t0;
    const g = await googleListo(false);
    return new Promise((res, rej) => {
      let hecho = false;
      const fin = (f, v) => { if (hecho) return; hecho = true; clearTimeout(reloj); f(v); };
      const fallo = (m) => fin(rej, Object.assign(new Error(m), { silencio: !!o.silencioso }));
      const reloj = setTimeout(() => fallo('Google no ha respondido.'), o.silencioso ? 12000 : 180000);
      try {
        window.google.accounts.oauth2.initTokenClient({
          client_id: g.clientId, scope: 'https://www.googleapis.com/auth/drive.file', prompt: o.silencioso ? 'none' : '',
          callback: (r) => {
            if (!r || r.error || !r.access_token) return fallo(o.silencioso ? 'Google pide confirmar el acceso.' : 'Google no ha dado acceso: ' + ((r && r.error) || 'cancelado'));
            gToken = { t: r.access_token, exp: Date.now() + ((+r.expires_in || 3600) - 60) * 1000 };
            try { sessionStorage.setItem(ssClave(), JSON.stringify(gToken)); } catch (e) { /* solo en memoria */ }
            fin(res, r.access_token);
          },
          error_callback: (e) => fallo(o.silencioso ? 'El navegador no deja comprobar la carpeta sin un clic.' : (e && e.type === 'popup_failed_to_open' ? 'El navegador ha bloqueado la ventana de Google: permita las ventanas emergentes de Atalaya y vuelva a probar.' : 'Se ha cerrado la ventana de Google sin dar acceso.'))
        }).requestAccessToken();
      } catch (e) { fallo('No se ha podido pedir acceso a Google Drive.'); }
    });
  }
  async function picker(opts) {
    const g = await googleListo(true), t = await token(), G = window.google.picker;
    return new Promise((res) => {
      const vista = opts.carpeta ? new G.DocsView(G.ViewId.DOCS).setParent(opts.carpeta).setIncludeFolders(true) : new G.DocsView(G.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes(CARPETA_MIME);
      const b = new G.PickerBuilder().setOAuthToken(t).setDeveloperKey(g.pickerKey).setLocale('es').addView(vista).setCallback((d) => { if (d.action === G.Action.PICKED) res(d.docs || []); else if (d.action === G.Action.CANCEL) res(null); });
      if (g.appId && b.setAppId) b.setAppId(g.appId);
      if (opts.titulo && b.setTitle) b.setTitle(opts.titulo);
      if (opts.multi) b.enableFeature(G.Feature.MULTISELECT_ENABLED);
      b.build().setVisible(true);
    });
  }
  async function gfetch(url, t) {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } });
    if (r.status === 401) olvidarToken();
    if (!r.ok) throw Object.assign(new Error('Google Drive: ' + r.status), { status: r.status });
    return r;
  }
  // Ruta y huella de un archivo de Drive; los de Google (documento, hoja, presentación) llevan la extensión de su exportación
  const rutaDrive = (f) => { const x = EXPORTA[f.mimeType]; return x && !f.name.toLowerCase().endsWith(x[1]) ? f.name + x[1] : f.name; };
  const entradaDrive = (f, t) => {
    const x = EXPORTA[f.mimeType], ruta = rutaDrive(f);
    return { ruta, clave: 'drive:' + f.id, driveId: f.id, huella: 'drive:' + (f.md5Checksum || f.modifiedTime || f.id), exporta: !!x,
      obtener: async () => {
        const tk = (await tokenGuardado()) || await token();
        const r = await gfetch(x ? `${GAPI}/${f.id}/export?mimeType=${encodeURIComponent(x[0])}` : `${GAPI}/${f.id}?alt=media`, tk);
        return new File([await r.blob()], ruta, { type: x ? x[0] : f.mimeType || '' });
      } };
  };
  const util = (f) => f && !f.trashed && f.mimeType !== CARPETA_MIME && (!/^application\/vnd\.google-apps\./.test(f.mimeType) || EXPORTA[f.mimeType]);
  // Lo que Google deja ver dentro de una carpeta (con drive.file, normalmente solo lo ya elegido). Sin subir a subcarpetas
  // que Google no deje ver.
  async function hijosDrive(id, t, out, prof) {
    const q = encodeURIComponent(`'${id}' in parents and trashed=false`); let tok = '';
    do {
      const j = await (await gfetch(`${GAPI}?q=${q}&fields=nextPageToken,files(${CAMPOS})&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${tok ? '&pageToken=' + tok : ''}`, t)).json();
      for (const f of j.files || []) { if (f.mimeType === CARPETA_MIME) { if (prof < 6) { try { await hijosDrive(f.id, t, out, prof + 1); } catch (e) { /* subcarpeta sin acceso */ } } } else out.set(f.id, f); }
      tok = j.nextPageToken || '';
    } while (tok);
    return out;
  }
  /* Estado de la carpeta de Drive sin abrir ninguna ventana: la carpeta y cada archivo conocido. Devuelve la lista (solo
     metadatos; cada archivo se descarga al cargarlo) y lo que ya no se puede abrir (borrado o sin acceso). */
  async function revisarDrive(con, t) {
    const vistos = new Map(), perdidos = [];
    const padres = new Set([con.id, ...(con.archivos || []).map((a) => a.padre).filter(Boolean)]);
    for (const p of padres) { try { await hijosDrive(p, t, vistos, 0); } catch (e) { if (e.status === 401) throw e; } }
    for (const a of con.archivos || []) {
      if (vistos.has(a.id)) continue;
      try { const f = await (await gfetch(`${GAPI}/${a.id}?fields=${CAMPOS}&supportsAllDrives=true`, t)).json(); if (f.trashed) perdidos.push(a.nombre); else vistos.set(f.id, f); }
      catch (e) { if (e.status === 401) throw e; perdidos.push(a.nombre); }
    }
    const lista = [...vistos.values()].filter(util).map((f) => entradaDrive(f, t));
    lista.perdidos = perdidos;
    return lista;
  }
  // Archivos elegidos en el selector → lo que se apunta en la conexión (ids y nombres, nada más)
  const conocidos = (docs, carpeta) => (docs || []).filter((d) => d.mimeType !== CARPETA_MIME && d.type !== 'folder').map((d) => ({ id: d.id, nombre: d.name, padre: d.parentId && d.parentId !== carpeta ? d.parentId : null }));
  const unir = (a, b) => { const m = new Map((a || []).map((x) => [x.id, x])); (b || []).forEach((x) => m.set(x.id, x)); return [...m.values()]; };
  async function elegirArchivosDrive(con, avisar, titulo) {
    const docs = await picker({ carpeta: con.id, multi: true, titulo }); if (!docs) return null;
    const carpetas = docs.filter((d) => d.mimeType === CARPETA_MIME || d.type === 'folder');
    if (carpetas.length) avisar('Las subcarpetas no se pueden elegir enteras: entre en ellas y elija sus archivos.');
    return conocidos(docs, con.id);
  }
  async function listarDrive(con, avisar, o) {
    o = o || {};
    const t = o.silencioso ? await token({ silencioso: true }) : await token();
    let L; try { L = await revisarDrive(con, t); } catch (e) { if (e.status !== 401 || o.silencioso) throw e; L = await revisarDrive(con, await token()); }
    if (L.length || o.silencioso || o.sinSelector) return L;
    // Ningún archivo a la vista (lo normal tras elegir solo la carpeta con drive.file): se eligen dentro de ella
    avisar('Google solo deja a Atalaya los archivos que usted elige: márquelos dentro de la carpeta en la ventana que se abre.');
    const nuevos = await elegirArchivosDrive(con, avisar, 'Elija los archivos de «' + (con.nombre || 'la carpeta') + '»'); if (!nuevos) return null;
    con.archivos = unir(con.archivos, nuevos);
    return revisarDrive(con, t);
  }
  async function conectarDrive(avisar) {
    avisar = avisar || (() => {});
    const docs = await picker({ titulo: 'Elija la carpeta de la empresa' }); if (!docs || !docs[0]) return null;
    const conexion = { tipo: 'drive', modo: 'drive', nombre: docs[0].name, id: docs[0].id, archivos: [] };
    const lista = await listarDrive(conexion, avisar);
    if (!lista) return null;
    return { conexion, lista };
  }
  /* «Añadir archivos nuevos de la carpeta»: el selector se abre dentro de la carpeta; lo elegido se suma a lo conocido */
  async function anadirDrive(con, avisar) {
    avisar = avisar || (() => {});
    const nuevos = await elegirArchivosDrive(con, avisar, 'Añada los archivos nuevos de «' + (con.nombre || 'la carpeta') + '»'); if (!nuevos) return null;
    const conexion = Object.assign({}, con, { archivos: unir(con.archivos, nuevos) });
    return { conexion, lista: await revisarDrive(conexion, await token()) };
  }
  function listar(con, emp, avisar, o) { avisar = avisar || (() => {}); return con && con.tipo === 'drive' ? listarDrive(con, avisar, o) : listarLocal(con || {}, emp, avisar); }

  /* Qué hay de nuevo: compara cada archivo reconocido con el registro (huella) */
  async function comparar(lista, o) {
    const reg = o.registro || [], res = { nuevos: [], modificados: [], iguales: 0, noReconocidos: [] };
    const total = (lista || []).filter((x) => o.clasificar(x.ruta)).length; let i = 0;
    try {
    for (const x of lista || []) {
      const destino = o.clasificar(x.ruta); if (!destino) { res.noReconocidos.push(x.ruta); continue; }
      i++; if (total > 3) progreso(`Comprobando qué hay de nuevo… ${i} de ${total} documentos`);
      const id = await idArchivo(x.clave || x.ruta), h = x.huella || await huella(x.file), previo = reg.find((a) => a.id === id) || null;
      if ((previo && previo.huella === h) || (o.enCurso && o.enCurso(id, h))) { res.iguales++; continue; }
      (previo ? res.modificados : res.nuevos).push({ id, ruta: x.ruta, huella: h, destino, previo, archivo: async () => x.file || x.obtener() });
    }
    } finally { progreso(null); }
    const n = res.nuevos.length, m = res.modificados.length, k = res.noReconocidos.length;
    res.texto = `${n} ${n === 1 ? 'nuevo' : 'nuevos'} · ${m} ${m === 1 ? 'modificado' : 'modificados'} · ${res.iguales} sin cambios${k ? ` · ${k} ${k === 1 ? 'no reconocido' : 'no reconocidos'}` : ''}`;
    return res;
  }
  const entradaRegistro = (x, o) => Object.assign({ id: x.id, ruta: x.ruta, huella: x.huella, destino: x.destino || null, fecha: new Date().toISOString() }, o || {});

  window.AtalayaCarpeta = { bloqueo, soporte, google, conectarLocal, conectarDrive, anadirDrive, listar, olvidarToken, tokenGuardado, comparar, entradaRegistro, olvidar: (emp) => { delete memoria[clave(emp)]; olvidarToken(); return idbDel(clave(emp)); }, idArchivo, huella };
})();
