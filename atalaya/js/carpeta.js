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
 *  comparar(lista, { clasificar, registro, enCurso }) → { nuevos, modificados, iguales, noReconocidos, texto }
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
      const vista = opts.carpeta ? new G.DocsView(G.ViewId.DOCS).setParent(opts.carpeta).setIncludeFolders(true) : new G.DocsView(G.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
      const b = new G.PickerBuilder().setOAuthToken(t).setDeveloperKey(g.pickerKey).setLocale('es').addView(vista).setCallback((d) => { if (d.action === G.Action.PICKED) res(d.docs || []); else if (d.action === G.Action.CANCEL) res(null); });
      if (opts.multi) b.enableFeature(G.Feature.MULTISELECT_ENABLED);
      b.build().setVisible(true);
    });
  }
  async function gfetch(url, t) { const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } }); if (!r.ok) throw Object.assign(new Error('Google Drive: ' + r.status), { status: r.status }); return r; }
  const entradaDrive = (f, ruta, t) => ({ ruta, huella: 'drive:' + (f.md5Checksum || f.modifiedTime || f.id), obtener: async () => new File([await (await gfetch(`${GAPI}/${f.id}?alt=media`, t)).blob()], f.name, { type: f.mimeType || '' }) });
  async function hijosDrive(id, base, t, out) {
    const q = encodeURIComponent(`'${id}' in parents and trashed=false`); let tok = '';
    do {
      const j = await (await gfetch(`${GAPI}?q=${q}&fields=nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime)&pageSize=1000${tok ? '&pageToken=' + tok : ''}`, t)).json();
      for (const f of j.files || []) { const ruta = base ? base + '/' + f.name : f.name; if (f.mimeType === 'application/vnd.google-apps.folder') await hijosDrive(f.id, ruta, t, out); else out.push(entradaDrive(f, ruta, t)); }
      tok = j.nextPageToken || '';
    } while (tok);
    return out;
  }
  async function listarDrive(con, avisar) {
    const t = await token(); let L = [];
    try { L = await hijosDrive(con.id, '', t, []); } catch (e) { L = []; }
    if (L.length) return L;
    avisar('Con el permiso mínimo, Google no deja a Atalaya ver toda la carpeta: elija usted los archivos en la ventana que se abre.');
    const docs = await picker({ carpeta: con.id, multi: true }); if (!docs) return null;
    const out = [];
    for (const d of docs) { let f = { id: d.id, name: d.name, mimeType: d.mimeType }; try { f = Object.assign(f, await (await gfetch(`${GAPI}/${d.id}?fields=id,name,mimeType,md5Checksum,modifiedTime`, t)).json()); } catch (e) { /* sin metadatos: huella por id */ } out.push(entradaDrive(f, d.name, t)); }
    return out;
  }
  async function conectarDrive(avisar) {
    const docs = await picker({}); if (!docs || !docs[0]) return null;
    const conexion = { tipo: 'drive', modo: 'drive', nombre: docs[0].name, id: docs[0].id };
    return { conexion, lista: await listarDrive(conexion, avisar || (() => {})) };
  }
  function listar(con, emp, avisar) { avisar = avisar || (() => {}); return con && con.tipo === 'drive' ? listarDrive(con, avisar) : listarLocal(con || {}, emp, avisar); }

  /* Qué hay de nuevo: compara cada archivo reconocido con el registro (huella) */
  async function comparar(lista, o) {
    const reg = o.registro || [], res = { nuevos: [], modificados: [], iguales: 0, noReconocidos: [] };
    const total = (lista || []).filter((x) => o.clasificar(x.ruta)).length; let i = 0;
    try {
    for (const x of lista || []) {
      const destino = o.clasificar(x.ruta); if (!destino) { res.noReconocidos.push(x.ruta); continue; }
      i++; if (total > 3) progreso(`Comprobando qué hay de nuevo… ${i} de ${total} documentos`);
      const id = await idArchivo(x.ruta), h = x.huella || await huella(x.file), previo = reg.find((a) => a.id === id) || null;
      if ((previo && previo.huella === h) || (o.enCurso && o.enCurso(id, h))) { res.iguales++; continue; }
      (previo ? res.modificados : res.nuevos).push({ id, ruta: x.ruta, huella: h, destino, previo, archivo: async () => x.file || x.obtener() });
    }
    } finally { progreso(null); }
    const n = res.nuevos.length, m = res.modificados.length, k = res.noReconocidos.length;
    res.texto = `${n} ${n === 1 ? 'nuevo' : 'nuevos'} · ${m} ${m === 1 ? 'modificado' : 'modificados'} · ${res.iguales} sin cambios${k ? ` · ${k} ${k === 1 ? 'no reconocido' : 'no reconocidos'}` : ''}`;
    return res;
  }
  const entradaRegistro = (x, o) => Object.assign({ id: x.id, ruta: x.ruta, huella: x.huella, destino: x.destino || null, fecha: new Date().toISOString() }, o || {});

  window.AtalayaCarpeta = { bloqueo, soporte, google, conectarLocal, conectarDrive, listar, comparar, entradaRegistro, olvidar: (emp) => { delete memoria[clave(emp)]; return idbDel(clave(emp)); }, idArchivo, huella };
})();
