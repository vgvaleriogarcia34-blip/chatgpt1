// Atalaya · Importación de un mapa societario hecho en la herramienta de oficina.
//
// Dos partes, sin dependencias:
//  1. convertir(origen): lee una exportación de la base de la herramienta de oficina (una carpeta por colección y un JSON
//     por documento, o un solo JSON) y la pasa al formato del Mapa societario de Atalaya: un lote { docs: { "col/id": datos } }
//     y un informe (por colección: importados, transformados y omitidos con su motivo; escrituras sin archivo; referencias
//     comprobadas; lo que les falta a las pestañas de Atalaya).
//  2. planificar(existentes, docs): lo que haría la importación en una empresa de una cuenta, sin escribir nada: documentos
//     nuevos, iguales, en conflicto (se conserva la versión de la cuenta salvo que se elija la importada) y dudosos. Las
//     sociedades, personas y escrituras se reconocen por su identidad (CIF o nombre; fecha, protocolo y notario o nombre del
//     archivo), no por su identificador: una escritura que ya está en la cuenta no se duplica. Nunca borra nada.
// Lo usa el servidor (POST /api/admin/users/<id>/empresas/<empresa>/importar-mapa) y se puede lanzar a mano:
//   node server/importar-mapa.mjs <exportación> <carpeta de salida> [--grupo "Nombre"] [--corto "Corto"] [--cabecera <id>]
// La salida (lote.json, informe.json e informe.txt) se escribe con permisos 600: lleva datos de la empresa.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import '../js/mapa/motor-riesgos.js'; // el mismo motor que usa la página: globalThis.A360Motor

export const FORMATO = 'atalaya-mapa-importacion';
export const LIMITES = { doc: 512 * 1024, empresa: 12 * 1024 * 1024, docs: 4000 };
// Colecciones del mapa de Atalaya que se importan tal cual (con las transformaciones de abajo)
export const DIRECTAS = ['sociedades', 'personas', 'riesgos', 'faltantes', 'movimientos', 'escrituras', 'supuestos', 'historial', 'docsoc', 'actas', 'tributaria', 'cuentas', 'inmuebles', 'estrategias', 'notas'];
// Documentos de configuración que tienen sitio en Atalaya; el resto de la configuración va a «oficina»
const CONFIG_DIRECTA = ['general', 'estrategia'];
// Lo que no se importa nunca: la conexión con la carpeta y las lecturas de la cola son de cada cuenta
export const config_reservada = (id) => id === 'carpeta' || /^lectura-/.test(id);
// Zona «pendiente»: lo que la herramienta de oficina tiene y Atalaya aún no enseña. Se guarda en la colección «oficina»
// (no viaja al abrir el mapa; se conserva para cuando tenga pestaña) con la forma { coleccion, id, datos, motivo }
export const PENDIENTE = 'oficina';
const POR_MOTIVO = {
  base: 'Atalaya trae su propia base normativa y fiscal común: si se importara esta colección, sustituiría a la de serie entera. Se guarda en «oficina» para revisarla con la asesoría.',
  sinPestana: 'Atalaya no tiene todavía una pestaña para esto: se guarda en «oficina», sin perder nada, y no se ve en el mapa.',
  configOficina: 'Configuración o resumen propio de la herramienta de oficina: Atalaya calcula los suyos. Se guarda en «oficina».',
  carpetaLocal: 'Ruta de una carpeta del ordenador donde se hizo el mapa: no sirve en Atalaya (la carpeta se conecta desde el mapa).',
  reservada: 'Lo gestiona Atalaya en cada cuenta (carpeta conectada o lecturas de la cola): no se importa.'
};
const BASE_COMUN = ['normas', 'fiscal'];

/* ---------- utilidades ---------- */
const json = (v) => JSON.stringify(v);
const bytes = (v) => Buffer.byteLength(json(v));
const esObjeto = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const ID_OK = /^[\w.-]{1,120}$/;
export const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const nrmSoc = (t) => nrm(t).replace(/\b(s l u|s l|sl|slu|s a u|s a|sa|sau|sociedad limitada|sociedad anonima|unipersonal)\b/g, ' ').replace(/\s+/g, ' ').trim();
const nrmCif = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Número de protocolo sin el año ni separadores: «2.345/2015», «2345» y «02345» son el mismo (la fecha ya tiene que coincidir)
const nrmProt = (t) => String(t || '').split('/')[0].replace(/[^0-9]/g, '').replace(/^0+/, '');
const sinExt = (t) => String(t || '').replace(/\.(pdf|jpe?g|png|webp)$/i, '');
export const huella = (v) => (v == null ? '' : crypto.createHash('sha1').update(json(v)).digest('hex').slice(0, 16));
const mbTxt = (b) => (b < 1048576 ? Math.ceil(b / 1024) + ' KB' : (b / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' MB');
function idValido(id) {
  let s = String(id || '').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '_');
  if (s.length > 120) s = s.slice(0, 103) + '-' + huella(id);
  return s || 'doc-' + huella(id);
}

/* Campos que el mapa de Atalaya conoce por colección: los del grupo de ejemplo (js/mapa/ejemplo.js) y algunos que escribe
   la propia página. Solo sirve para el informe (es una aproximación, no lo que lee cada pestaña): los demás campos se
   conservan igual. */
let CONOCIDOS = null;
function camposConocidos() {
  if (CONOCIDOS) return CONOCIDOS;
  CONOCIDOS = {};
  try {
    const ctx = { window: {}, console: { log() {}, warn() {}, error() {} } }; ctx.window.window = ctx.window; vm.createContext(ctx);
    const f = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'js', 'mapa', 'ejemplo.js');
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: 'ejemplo.js' });
    const A = ctx.window.A360;
    for (const k of A.ejemploMapa.VARIANTES) for (const [r, v] of Object.entries(A.ejemploMapa(k))) { const c = r.split('/')[0]; (CONOCIDOS[c] = CONOCIDOS[c] || new Set()); Object.keys(v || {}).forEach((x) => CONOCIDOS[c].add(x)); }
  } catch (e) { /* sin el ejemplo, el informe no lista campos */ }
  const mas = { escrituras: ['id', 'archivo', 'bytes', 'ruta', 'notario', 'tipo', 'acto', 'nueva', 'drive'], sociedades: ['socios_hist', 'admin_hist', 'admin_ev', 'documentada', 'patrimonial', 'valor'], riesgos: ['clase', 'norma', 'registro', 'categoria'], faltantes: ['archivo', 'nota'], historial: ['fecha', 'texto'], cuentas: ['id', 'nota'], actas: ['id'], inmuebles: ['indicio_compra', 'ev'] };
  for (const [c, l] of Object.entries(mas)) { CONOCIDOS[c] = CONOCIDOS[c] || new Set(); l.forEach((x) => CONOCIDOS[c].add(x)); }
  return CONOCIDOS;
}

/* ---------- lectura de la exportación ---------- */
// { coleccion: { id: datos } } y la lista de archivos que no se han podido leer
export function leerExportacion(origen) {
  const cols = {}, ilegibles = [];
  const st = fs.statSync(origen);
  if (st.isFile()) {
    const j = JSON.parse(fs.readFileSync(origen, 'utf8'));
    const docs = esObjeto(j.docs) ? j.docs : null;
    if (docs) for (const [ruta, v] of Object.entries(docs)) { const [c, ...r] = ruta.split('/'); (cols[c] = cols[c] || {})[r.join('/')] = v; }
    else for (const [c, l] of Object.entries(j)) if (esObjeto(l)) cols[c] = Object.assign({}, l);
    return { cols, ilegibles };
  }
  for (const c of fs.readdirSync(origen).sort()) {
    const dir = path.join(origen, c);
    if (c.startsWith('.') || !fs.statSync(dir).isDirectory()) continue;
    cols[c] = {};
    for (const f of fs.readdirSync(dir).sort()) {
      if (!/\.json$/i.test(f)) continue;
      try { const v = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (esObjeto(v)) cols[c][f.replace(/\.json$/i, '')] = v; else ilegibles.push({ archivo: c + '/' + f, motivo: 'No es un documento (objeto JSON)' }); }
      catch (e) { ilegibles.push({ archivo: c + '/' + f, motivo: 'JSON no válido' }); }
    }
  }
  return { cols, ilegibles };
}

/* ---------- transformaciones ---------- */
// Una imagen de la evidencia que apunta al servidor de la herramienta de oficina no se puede ver en Atalaya
const imagenLocal = (s) => typeof s === 'string' && !/^(data:|https:)/i.test(s);
function limpiarEv(ev, cambios) {
  if (!esObjeto(ev) || !imagenLocal(ev.img)) return ev;
  const out = Object.assign({}, ev, { img_origen: ev.img }); delete out.img;
  cambios.push('imagen de la evidencia de la herramienta de oficina apartada (img_origen): no se puede ver en Atalaya');
  return out;
}
function transformar(col, id, v, op) {
  const d = JSON.parse(json(v)), cambios = [];
  if (d.id != null && d.id !== id) { d.id_origen = d.id; cambios.push('id interno distinto del nombre del archivo: se usa el del archivo'); }
  if (['sociedades', 'personas', 'riesgos', 'faltantes', 'movimientos', 'tributaria', 'inmuebles', 'estrategias', 'actas', 'cuentas', 'notas'].includes(col)) d.id = id;
  if (col === 'sociedades') {
    if (typeof d.valor === 'number') { d.valor = { bajo: d.valor, alto: d.valor, base: 'Valor único que traía la herramienta de oficina (sin horquilla).' }; cambios.push('valor numérico convertido a horquilla {bajo, alto}'); }
    if (!d.corto && d.nombre) { d.corto = String(d.nombre).slice(0, 28); cambios.push('nombre corto creado a partir del nombre'); }
    if (Array.isArray(d.socios)) d.socios = d.socios.map((s) => (esObjeto(s) && s.ev ? Object.assign({}, s, { ev: limpiarEv(s.ev, cambios) }) : s));
    if (d.admin_ev) d.admin_ev = limpiarEv(d.admin_ev, cambios);
  }
  if (col === 'riesgos') {
    if (!d.area && d.categoria) { d.area = d.categoria; cambios.push('«categoria» copiada a «area», que es la que enseña Atalaya'); }
    if (d.ev) d.ev = limpiarEv(d.ev, cambios);
  }
  if (col === 'inmuebles' && d.ev) d.ev = limpiarEv(d.ev, cambios);
  if (col === 'config' && id === 'general') {
    if ('carpetaGrupo' in d) { delete d.carpetaGrupo; cambios.push(POR_MOTIVO.carpetaLocal); }
    if (op.grupo) { d.grupo = { nombre: op.grupo, corto: op.corto || String(op.grupo).slice(0, 28) }; cambios.push('nombre del grupo indicado al convertir'); }
    if (op.cabecera) { d.cabecera = op.cabecera; d.cabecera_confirmada = true; d.cabecera_motivo = 'Indicada al importar el mapa de la herramienta de oficina'; cambios.push('cabecera indicada al convertir'); }
  }
  return { d, cambios: [...new Set(cambios)] };
}

// Documento de la zona pendiente; si no cabe, se parte por sus campos de primer nivel
function pendientes(col, id, v, motivo, lim) {
  const base = { coleccion: col, id, motivo };
  const uno = Object.assign({}, base, { datos: v });
  const clave = idValido(col + '.' + id);
  if (bytes(uno) <= lim) return { docs: [[clave, uno]], partes: 1 };
  const partes = []; let cur = {};
  for (const [k, x] of Object.entries(v)) {
    const prueba = Object.assign({}, cur, { [k]: x });
    if (Object.keys(cur).length && bytes(Object.assign({}, base, { datos: prueba })) > lim - 200) { partes.push(cur); cur = { [k]: x }; } else cur = prueba;
  }
  if (Object.keys(cur).length) partes.push(cur);
  if (partes.some((p) => bytes(Object.assign({}, base, { datos: p })) > lim - 200)) return { docs: [], partes: 0, demasiado: true };
  return { docs: partes.map((p, i) => [idValido(`${col}.${id}.p${i + 1}`), Object.assign({}, base, { parte: i + 1, partes: partes.length, datos: p })]), partes: partes.length };
}

/* ---------- conversión ---------- */
export function convertir(origen, opciones = {}) {
  const op = Object.assign({}, opciones), lim = Object.assign({}, LIMITES, op.limites || {});
  const { cols, ilegibles } = typeof origen === 'string' ? leerExportacion(origen) : { cols: origen, ilegibles: [] };
  const docs = {}, inf = { formato: FORMATO, creado: new Date().toISOString(), colecciones: {}, ilegibles, omitidos: [], escriturasSinArchivo: [], referencias: { comprobadas: 0, rotas: [] }, faltaEnAtalaya: [], avisos: [], resumen: {} };
  const C = camposConocidos();
  const fila = (col) => (inf.colecciones[col] = inf.colecciones[col] || { origen: 0, destino: '', importados: 0, transformados: 0, omitidos: 0, aOficina: 0, motivos: {}, camposNoUsados: [] });
  const motivo = (F, m) => { F.motivos[m] = (F.motivos[m] || 0) + 1; };
  const omitir = (col, id, m) => { const F = fila(col); F.omitidos++; motivo(F, m); inf.omitidos.push({ ruta: col + '/' + id, motivo: m }); };
  const aOficina = (col, id, v, m) => {
    const F = fila(col), r = pendientes(col, id, v, m, lim.doc);
    if (r.demasiado) return omitir(col, id, `Ocupa ${mbTxt(bytes(v))} y ni partido cabe en un documento (máximo ${mbTxt(lim.doc)}).`);
    r.docs.forEach(([k, x]) => { docs[PENDIENTE + '/' + k] = x; });
    F.aOficina++; motivo(F, m + (r.partes > 1 ? ` (partido en ${r.partes} documentos por tamaño)` : ''));
  };
  for (const [col, lista] of Object.entries(cols)) {
    const F = fila(col); F.origen = Object.keys(lista).length;
    const directa = DIRECTAS.includes(col);
    F.destino = directa ? col : col === 'config' ? 'config (general, estrategia) y oficina' : PENDIENTE;
    const noUsados = new Set();
    for (const [id0, v] of Object.entries(lista)) {
      if (!esObjeto(v)) { omitir(col, id0, 'No es un documento (objeto JSON)'); continue; }
      const id = idValido(id0);
      if (col === 'config') {
        if (config_reservada(id0)) { omitir(col, id0, POR_MOTIVO.reservada); continue; }
        if (!CONFIG_DIRECTA.includes(id0)) { aOficina(col, id0, v, POR_MOTIVO.configOficina); continue; }
      } else if (!directa) { aOficina(col, id0, v, BASE_COMUN.includes(col) ? POR_MOTIVO.base : POR_MOTIVO.sinPestana); continue; }
      const { d, cambios } = transformar(col, id, v, op);
      if (id !== id0) cambios.push('identificador ajustado a los caracteres que admite Atalaya');
      if (bytes(d) > lim.doc) { omitir(col, id0, `Ocupa ${mbTxt(bytes(d))} y el máximo por documento es ${mbTxt(lim.doc)}.`); continue; }
      docs[col + '/' + id] = d; F.importados++;
      if (cambios.length) { F.transformados++; cambios.forEach((m) => motivo(F, m)); }
      if (C[col]) Object.keys(d).forEach((k) => { if (!C[col].has(k) && !['id_origen', 'img_origen'].includes(k)) noUsados.add(k); });
    }
    F.camposNoUsados = [...noUsados].sort();
  }
  // Configuración general mínima si la exportación no la traía y se ha indicado el grupo
  if (!docs['config/general'] && (op.grupo || op.cabecera)) { const { d } = transformar('config', 'general', {}, op); docs['config/general'] = d; }

  /* Evidencias: la que trae el identificador de Drive de una escritura del lote se une a ella («ev.esc»), para que el visor
     enseñe la página cuando se vuelva a añadir el archivo; las demás se buscan por el nombre del documento, como en Atalaya */
  const porDrive = new Map(Object.entries(docs).filter(([k, v]) => k.startsWith('escrituras/') && v.drive).map(([k, v]) => [v.drive, k.slice(11)]));
  const nombresEsc = new Set(Object.entries(docs).filter(([k]) => k.startsWith('escrituras/')).map(([, v]) => v.nombre));
  const EV = (inf.evidencias = { total: 0, unidasPorDrive: 0, porNombre: 0, sinEscritura: 0 });
  const unir = (ev) => {
    if (!esObjeto(ev)) return ev; EV.total++;
    if (ev.esc) return ev;
    if (ev.drive && porDrive.has(ev.drive)) { EV.unidasPorDrive++; return Object.assign({}, ev, { esc: porDrive.get(ev.drive) }); }
    if (ev.nombre && (nombresEsc.has(ev.nombre) || nombresEsc.has(sinExt(ev.nombre)))) EV.porNombre++; else EV.sinEscritura++;
    return ev;
  };
  for (const [k, v] of Object.entries(docs)) {
    if (k.startsWith(PENDIENTE + '/')) continue;
    if (v.ev) v.ev = unir(v.ev);
    if (v.admin_ev) v.admin_ev = unir(v.admin_ev);
    if (Array.isArray(v.socios)) v.socios = v.socios.map((x) => (esObjeto(x) && x.ev ? Object.assign({}, x, { ev: unir(x.ev) }) : x));
  }

  /* Referencias */
  const de = (c) => Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => [k.slice(c.length + 1), v]));
  const S = de('sociedades'), P = de('personas'), R = de('riesgos'), E = de('escrituras');
  const ref = (ruta, campo, valor, ok) => { inf.referencias.comprobadas++; if (!ok) inf.referencias.rotas.push({ ruta, campo, valor }); };
  const esSoc = (x) => x === 'grupo' || x in S;
  for (const [k, v] of Object.entries(docs)) {
    const col = k.split('/')[0];
    if (['riesgos', 'faltantes', 'cuentas', 'movimientos', 'inmuebles', 'actas', 'escrituras', 'notas', 'docsoc'].includes(col) && v.soc != null) ref(k, 'soc', v.soc, esSoc(v.soc));
    if (col === 'tributaria' && Array.isArray(v.socs)) v.socs.forEach((x) => ref(k, 'socs', x, esSoc(x)));
    if (col === 'sociedades' && Array.isArray(v.socios)) v.socios.forEach((s) => { if (esObjeto(s) && s.ref) ref(k, 'socios.ref', s.ref, s.ref in S || s.ref in P); });
    if (col === 'movimientos' && Array.isArray(v.riesgos)) v.riesgos.forEach((x) => ref(k, 'riesgos', x, x in R));
    if (v.ev && v.ev.esc) ref(k, 'ev.esc', v.ev.esc, v.ev.esc in E);
  }
  if (docs['config/general'] && docs['config/general'].cabecera) ref('config/general', 'cabecera', docs['config/general'].cabecera, docs['config/general'].cabecera in S);

  /* Escrituras: la herramienta de oficina guarda la ficha, no el archivo (como mucho, el identificador del archivo en Drive) */
  for (const [id, e] of Object.entries(E)) if (!e.paginas) inf.escriturasSinArchivo.push({ id, soc: e.soc || '', fecha: e.fecha || '', protocolo: e.protocolo || '', nombre: e.nombre || '', drive: !!e.drive });

  /* Lo que las pestañas de Atalaya necesitan y no viene */
  const g = docs['config/general'] || {};
  if (!Object.keys(S).length) inf.faltaEnAtalaya.push('No hay sociedades: el mapa se abrirá vacío.');
  if (!(g.grupo && g.grupo.nombre)) inf.faltaEnAtalaya.push('Nombre del grupo: no viene en la exportación. Indíquelo al convertir (--grupo) o en el propio mapa (lápiz junto al título).');
  if (!g.cabecera) inf.faltaEnAtalaya.push('Cabecera del grupo: no viene. Atalaya propondrá una (la sociedad que es socia de las demás) para confirmarla en el mapa.');
  if (Object.keys(S).length && !Object.values(S).some((s) => s.documentada)) inf.faltaEnAtalaya.push('Ninguna sociedad está marcada como documentada: el semáforo saldrá gris.');
  if (inf.escriturasSinArchivo.length) inf.faltaEnAtalaya.push(`${inf.escriturasSinArchivo.length} escrituras sin páginas guardadas: el visor no puede enseñar el pasaje hasta volver a añadir sus archivos (carpeta de la empresa o «Añadir escrituras»). Atalaya las une a su ficha por el nombre del archivo y la sociedad, sin duplicarlas.`);
  for (const c of ['cuentas', 'tributaria', 'actas', 'estrategias']) if (!Object.keys(de(c)).length) inf.faltaEnAtalaya.push(`Sin ${c}: esa pestaña saldrá vacía.`);
  inf.faltaEnAtalaya.push('Base normativa y fiscal: el mapa usa la común de Atalaya; la de la herramienta de oficina queda en «oficina» para cotejarla.');

  /* Límites de la empresa */
  const total = Object.values(docs).reduce((a, v) => a + bytes(v), 0), n = Object.keys(docs).length;
  inf.resumen = { documentos: n, bytes: total, tamano: mbTxt(total), limiteEmpresa: mbTxt(lim.empresa), limiteDocumentos: lim.docs, cabe: total <= lim.empresa && n <= lim.docs, directos: n - Object.keys(docs).filter((k) => k.startsWith(PENDIENTE + '/')).length, oficina: Object.keys(docs).filter((k) => k.startsWith(PENDIENTE + '/')).length };
  if (total > lim.empresa) inf.avisos.push(`El lote ocupa ${mbTxt(total)} y el máximo por empresa es ${mbTxt(lim.empresa)}: no se podrá aplicar entero. Quite la zona «oficina» o amplíe MAPA_MAX_EMPRESA_MB.`);
  if (n > lim.docs) inf.avisos.push(`El lote tiene ${n} documentos y el máximo por empresa es ${lim.docs}.`);
  return { lote: { formato: FORMATO, version: 1, creado: inf.creado, docs }, informe: inf };
}

export function informeTexto(inf) {
  const L = ['Informe de conversión al Mapa societario de Atalaya', `Creado: ${inf.creado}`, '', `Documentos del lote: ${inf.resumen.documentos} (${inf.resumen.tamano}; ${inf.resumen.directos} en pestañas de Atalaya y ${inf.resumen.oficina} en «oficina»). Límite por empresa: ${inf.resumen.limiteEmpresa} y ${inf.resumen.limiteDocumentos} documentos. ${inf.resumen.cabe ? 'Cabe.' : 'NO CABE.'}`, '', 'Por colección (origen → destino: importados · transformados · a «oficina» · omitidos):'];
  for (const [c, F] of Object.entries(inf.colecciones)) {
    L.push(`- ${c} (${F.origen}) → ${F.destino}: ${F.importados} · ${F.transformados} · ${F.aOficina} · ${F.omitidos}`);
    for (const [m, n] of Object.entries(F.motivos)) L.push(`    · ${m}: ${n}`);
    if (F.camposNoUsados.length) L.push(`    · campos que no usa el grupo de ejemplo de Atalaya (se conservan; probablemente ninguna pestaña los enseña): ${F.camposNoUsados.join(', ')}`);
  }
  if (inf.ilegibles.length) L.push('', `Archivos que no se han podido leer: ${inf.ilegibles.length}`, ...inf.ilegibles.map((x) => `- ${x.archivo}: ${x.motivo}`));
  if (inf.omitidos.length) L.push('', 'Omitidos:', ...inf.omitidos.map((x) => `- ${x.ruta}: ${x.motivo}`));
  L.push('', `Referencias comprobadas: ${inf.referencias.comprobadas} · rotas: ${inf.referencias.rotas.length}`, ...inf.referencias.rotas.map((x) => `- ${x.ruta} · ${x.campo} → ${x.valor} (no existe en el lote)`));
  L.push('', `Escrituras sin archivo (vuelva a añadirlas para que el visor enseñe sus páginas): ${inf.escriturasSinArchivo.length}`, ...inf.escriturasSinArchivo.map((e) => `- ${e.fecha || 'sin fecha'} · prot. ${e.protocolo || '—'} · ${e.nombre}${e.drive ? ' · tiene identificador de Drive' : ''}`));
  if (inf.evidencias) L.push('', `Evidencias (páginas citadas): ${inf.evidencias.total} · unidas a su escritura por el identificador de Drive: ${inf.evidencias.unidasPorDrive} · se encuentran por el nombre del documento: ${inf.evidencias.porNombre} · sin escritura en el lote: ${inf.evidencias.sinEscritura}`);
  L.push('', 'Lo que les falta a las pestañas de Atalaya:', ...inf.faltaEnAtalaya.map((x) => '- ' + x));
  if (inf.avisos.length) L.push('', 'Avisos:', ...inf.avisos.map((x) => '- ' + x));
  return L.join('\n') + '\n';
}

/* ---------- plan de importación en una empresa ----------
   existentes: { "col/id": datos } de la empresa de la cuenta (todo, también config/lectura-*). docs: el lote.
   opciones.usar: rutas del lote (tal como vienen) para las que se elige la versión importada (conflicto) o importarla
   como nueva (dudoso). opciones.oficina: el lote manda en todos los conflictos y dudosos. opciones.rutaValida(ruta): la comprobación del servidor (lanza si no vale).
   Devuelve { filas, escribir, resumen, escrituras } sin tocar nada. */
export function validarLote(docs, rutaValida, maxDocs) {
  if (!esObjeto(docs)) throw Object.assign(new Error('El lote no trae documentos («docs»).'), { code: 400 });
  const n = Object.keys(docs).length;
  if (!n) throw Object.assign(new Error('El lote está vacío.'), { code: 400 });
  if (maxDocs && n > maxDocs) throw Object.assign(new Error(`El lote tiene ${n} documentos y el máximo por empresa es ${maxDocs}.`), { code: 413 });
  const malos = [];
  for (const [ruta, v] of Object.entries(docs)) {
    const [c, id] = ruta.split('/');
    if (!esObjeto(v)) { malos.push(`${ruta}: no es un documento (el lote no puede borrar nada)`); continue; }
    if (c === 'config' && config_reservada(id)) { malos.push(`${ruta}: lo gestiona cada cuenta`); continue; }
    if (c === 'archivos' || c === 'paginas') { malos.push(`${ruta}: lo escribe la carpeta de la empresa o la lectura de escrituras`); continue; }
    try { if (rutaValida) rutaValida(ruta); else if (!ID_OK.test(id || '') || ruta.split('/').length !== 2) throw new Error(); } catch (e) { malos.push(`${ruta}: ruta no válida`); }
  }
  if (malos.length) throw Object.assign(new Error('El lote tiene documentos que no se pueden importar: ' + malos.slice(0, 8).join(' · ') + (malos.length > 8 ? ` y ${malos.length - 8} más` : '')), { code: 400 });
}

const titulo = (col, v) => String(v.nombre || v.titulo || v.documento || v.texto || v.norma || (v.soc && v.ejercicio ? `${v.soc} · ${v.ejercicio}` : '') || '').slice(0, 120);
// El identificador interno («id», «id_origen») va en la ruta: no cuenta como diferencia
const SIN_COMPARAR = ['id', 'id_origen'];
function camposDistintos(a, b) { return [...new Set(Object.keys(a).concat(Object.keys(b)))].filter((k) => !SIN_COMPARAR.includes(k) && json(a[k]) !== json(b[k])).sort(); }
// Igual si todo lo que trae el importado ya está igual en la cuenta (la cuenta puede tener más campos, como las páginas)
const contenido = (imp, ex) => Object.keys(imp).every((k) => SIN_COMPARAR.includes(k) || imp[k] == null || imp[k] === '' || json(imp[k]) === json(ex[k]));

export function planificar(existentes, docs, opciones = {}) {
  validarLote(docs, opciones.rutaValida, opciones.maxDocs);
  const usar = new Set(opciones.oficina ? Object.keys(docs) : opciones.usar || []);
  const ex = (c) => Object.entries(existentes).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => [k.slice(c.length + 1), v]);
  const ocupado = new Set(Object.keys(existentes));
  const mapa = { sociedades: {}, personas: {}, escrituras: {} }, filas = [], escribir = {}, destinoDe = {};
  const libre = (c, id) => { let n = 1, k = `${id}-imp`; while (ocupado.has(`${c}/${k}`) || (`${c}/${k}` in docs)) k = `${id}-imp${++n}`; return k; };
  const tomados = new Set();

  // Identidad de sociedades (CIF, si no, nombre) y personas (nombre)
  function reconocer(c, claves) {
    const idx = new Map();
    for (const [id, v] of ex(c)) for (const k of claves(v)) if (k) { if (!idx.has(k)) idx.set(k, new Set()); idx.get(k).add(id); }
    for (const [ruta, v] of Object.entries(docs)) {
      if (!ruta.startsWith(c + '/')) continue;
      const id = ruta.slice(c.length + 1);
      let cand = null;
      for (const k of claves(v)) { const s = k && idx.get(k); if (s && s.size) { cand = s; break; } }
      if (cand && cand.size === 1) {
        const dest = [...cand][0];
        if (tomados.has(c + '/' + dest)) { mapa[c][id] = { dest: libre(c, id), dudoso: 'Otra fila del lote coincide ya con el mismo registro de la cuenta' }; continue; }
        tomados.add(c + '/' + dest); mapa[c][id] = { dest, coincide: true }; continue;
      }
      if (cand && cand.size > 1) { mapa[c][id] = { dest: libre(c, id), dudoso: `Coincide con ${cand.size} registros de la cuenta: no se une a ninguno` }; continue; }
      mapa[c][id] = { dest: ocupado.has(ruta) ? libre(c, id) : id, colision: ocupado.has(ruta) };
    }
  }
  reconocer('sociedades', (v) => [v.cif ? 'cif:' + nrmCif(v.cif) : '', v.nombre ? 'n:' + nrmSoc(v.nombre) : '']);
  reconocer('personas', (v) => [v.nombre ? 'n:' + nrm(v.nombre) : '']);
  const nSoc = (x) => (mapa.sociedades[x] ? mapa.sociedades[x].dest : mapa.personas[x] ? mapa.personas[x].dest : x);

  // Referencias del lote a los identificadores de destino
  function remapear(c, id, v0) {
    const v = JSON.parse(json(v0));
    if (typeof v.soc === 'string') v.soc = nSoc(v.soc);
    if (Array.isArray(v.socs)) v.socs = v.socs.map(nSoc);
    if (Array.isArray(v.socios)) v.socios = v.socios.map((s) => (esObjeto(s) && s.ref ? Object.assign({}, s, { ref: nSoc(s.ref) }) : s));
    for (const k of ['ev', 'admin_ev']) if (esObjeto(v[k]) && v[k].esc && mapa.escrituras[v[k].esc]) v[k] = Object.assign({}, v[k], { esc: mapa.escrituras[v[k].esc].dest });
    if (c === 'config' && id === 'general' && v.cabecera) v.cabecera = nSoc(v.cabecera);
    let dest = id;
    if (mapa[c] && mapa[c][id]) dest = mapa[c][id].dest;
    if (c === 'cuentas' && typeof v0.soc === 'string' && id.startsWith(v0.soc + '_') && v.soc !== v0.soc) dest = v.soc + id.slice(v0.soc.length);
    if (v.id != null && ['sociedades', 'personas', 'cuentas', 'riesgos', 'faltantes', 'movimientos', 'tributaria', 'inmuebles', 'estrategias', 'actas', 'notas'].includes(c)) v.id = dest;
    return { v, dest };
  }

  // Escrituras: por sociedad y nombre (sin extensión), o por fecha y protocolo (y notario si ambos lo tienen)
  const escEx = ex('escrituras');
  const lecturas = ex('config').filter(([id]) => /^lectura-/.test(id)).map(([id, v]) => ({ id, v }));
  const lecUsadas = new Set();
  const esc = { importadas: 0, enLaCuenta: 0, coincidenEscritura: 0, coincidenLectura: 0, nuevas: 0, lecturasPendientes: lecturas.filter((l) => l.v && l.v.estado === 'pendiente').length, lecturasError: lecturas.filter((l) => l.v && l.v.estado === 'error').length, lecturasSinCoincidir: 0 };
  esc.enLaCuenta = escEx.length + lecturas.length;
  for (const [ruta, v0] of Object.entries(docs)) {
    if (!ruta.startsWith('escrituras/')) continue;
    esc.importadas++;
    const id = ruta.slice(11), soc = nSoc(v0.soc), nom = nrm(sinExt(v0.nombre)), prot = nrmProt(v0.protocolo);
    const porNombre = escEx.filter(([, e]) => nom && e.soc === soc && nrm(sinExt(e.nombre)) === nom);
    const porProt = escEx.filter(([, e]) => prot && v0.fecha && e.fecha === v0.fecha && nrmProt(e.protocolo) === prot && (!v0.notario || !e.notario || nrm(e.notario) === nrm(v0.notario)));
    const cand = [...new Set(porNombre.concat(porProt).map(([k]) => k))].filter((k) => !tomados.has('escrituras/' + k));
    if (cand.length === 1) { tomados.add('escrituras/' + cand[0]); mapa.escrituras[id] = { dest: cand[0], coincide: true }; esc.coincidenEscritura++; }
    else if (cand.length > 1) mapa.escrituras[id] = { dest: libre('escrituras', id), dudoso: `Coincide con ${cand.length} escrituras de la cuenta: no se une a ninguna` };
    else mapa.escrituras[id] = { dest: ocupado.has(ruta) ? libre('escrituras', id) : id, colision: ocupado.has(ruta) };
    // ¿Está en la cola de lectura de la cuenta (sin archivo o sin poder leer)? La lectura no se toca
    const lec = lecturas.find((l) => !lecUsadas.has(l.id) && l.v && nom && nrm(sinExt(l.v.nombre)) === nom && (!l.v.fecha || !v0.fecha || l.v.fecha === v0.fecha));
    if (lec) { lecUsadas.add(lec.id); mapa.escrituras[id].lectura = { id: lec.id, estado: lec.v.estado, nombre: lec.v.nombre }; esc.coincidenLectura++; }
  }
  esc.lecturasSinCoincidir = lecturas.filter((l) => !lecUsadas.has(l.id) && l.v && ['pendiente', 'error'].includes(l.v.estado)).length;

  for (const [ruta, v0] of Object.entries(docs)) {
    const [c, id] = ruta.split('/');
    const { v, dest } = remapear(c, id, v0), destino = c + '/' + dest, info = (mapa[c] && mapa[c][id]) || {};
    // Una escritura que coincide con una lectura de la cola toma el nombre exacto de su archivo (sin extensión): al volver a
    // añadir el archivo, Atalaya la une a esta ficha en lugar de crear otra
    if (c === 'escrituras' && info.lectura && nrm(sinExt(info.lectura.nombre)) === nrm(sinExt(v.nombre))) v.nombre = sinExt(info.lectura.nombre);
    const f = { ruta, destino, coleccion: c, titulo: titulo(c, v0) };
    if (info.lectura) f.lectura = info.lectura;
    if (destinoDe[destino]) { f.estado = 'dudoso'; f.motivo = `Va al mismo sitio que ${destinoDe[destino]}`; filas.push(f); continue; }
    destinoDe[destino] = ruta;
    const prev = existentes[destino];
    if (info.dudoso) {
      f.estado = 'dudoso'; f.motivo = info.dudoso;
      if (usar.has(ruta)) { escribir[destino] = v; f.aplicar = 'nuevo'; }
    } else if (prev === undefined) {
      f.estado = 'nuevo'; if (info.colision) f.motivo = 'El identificador ya lo usa otro registro de la cuenta: entra con uno nuevo'; escribir[destino] = v; f.aplicar = 'nuevo';
    } else if (contenido(v, prev)) {
      f.estado = 'igual';
    } else {
      f.estado = 'conflicto'; f.campos = camposDistintos(v, prev).filter((k) => k in v);
      f.motivo = info.coincide ? 'Ya está en la cuenta (mismo registro) con datos distintos' : 'La cuenta ya tiene un documento con este identificador';
      // La versión importada sustituye los campos que trae; los que solo tiene la cuenta (páginas guardadas, historia) se quedan
      if (usar.has(ruta)) { escribir[destino] = Object.assign({}, prev, v); f.aplicar = 'sustituir'; }
    }
    filas.push(f);
  }
  // «Como en la herramienta de oficina»: el mapa importado queda marcado como revisado (Atalaya no lo recoloca solo) y los
  // avisos que dejó la lectura automática anterior sobre cambios de socios se dan por resueltos: ya están en el mapa
  if (opciones.oficina) {
    // Lo que la cuenta tenía de una lectura anterior y no está en el lote se aparta: no se borra y se puede recuperar desde el mapa
    const deLectura = (c, v) => c !== 'riesgos' || !!(v.archivo || v.clase || (v.ev && v.ev.esc));
    for (const [ruta, v] of Object.entries(existentes)) { const c = ruta.split('/')[0]; if (['sociedades', 'personas', 'riesgos', 'notas'].includes(c) && !destinoDe[ruta] && v && !v.apartado && deLectura(c, v)) escribir[ruta] = Object.assign({}, escribir[ruta] || v, { apartado: true }); }
    for (const ruta of Object.keys(destinoDe)) if ((escribir[ruta] || existentes[ruta] || {}).apartado) escribir[ruta] = Object.assign({}, escribir[ruta] || existentes[ruta], { apartado: false });
    // Las promociones, que el motor de riesgos usa para saber si las existencias cubren la deuda
    for (const [ruta, w] of Object.entries(docs)) if (ruta.startsWith(PENDIENTE + '/proyectos.') && w.datos) { const { v } = remapear('proyectos', w.id, w.datos), r = 'proyectos/' + w.id; if (!existentes[r] || !contenido(v, existentes[r])) escribir[r] = v; }
    for (const [ruta, v] of Object.entries(existentes)) if (ruta.startsWith('riesgos/') && !destinoDe[ruta] && v && v.titulo === 'Cambio de socios por comprobar' && v.estado !== 'resuelto') { escribir[ruta] = Object.assign({}, escribir[ruta] || v, { estado: 'resuelto', nota: 'Resuelto al traer el mapa de la herramienta de oficina' }); }
    const gen = escribir['config/general'] || existentes['config/general'] || {};
    if (!gen.mapa_oficina || Object.keys(escribir).length) escribir['config/general'] = Object.assign({}, gen, { mapa_oficina: opciones.fecha || true });
  }
  const cuenta = (e) => filas.filter((f) => f.estado === e).length;
  const resumen = { lote: filas.length, nuevo: cuenta('nuevo'), igual: cuenta('igual'), conflicto: cuenta('conflicto'), dudoso: cuenta('dudoso'), escribir: Object.keys(escribir).length, sustituir: filas.filter((f) => f.aplicar === 'sustituir').length, nuevosElegidos: filas.filter((f) => f.estado === 'dudoso' && f.aplicar).length };
  esc.nuevas = filas.filter((f) => f.coleccion === 'escrituras' && f.estado === 'nuevo').length;
  return { filas, escribir, resumen, escrituras: esc };
}

// Huella del estado de la empresa: si cambia entre la simulación y la aplicación, hay que volver a simular
export function huellaEmpresa(existentes) { return huella(Object.keys(existentes).sort().map((k) => [k, existentes[k]])); }

/* Comprobación: lo que se dibuja en Atalaya frente a lo que dice la herramienta de oficina, sociedad a sociedad, línea a línea y
   riesgo a riesgo (con el peso ya calibrado). Devuelve { igual, cuenta, diferencias }. */
export function comprobar(docs, finales, filas) {
  const a = Object.fromEntries(filas.map((f) => [f.ruta, f.destino])), de = (D, c) => Object.entries(D).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => Object.assign({}, v, { id: k.slice(c.length + 1) }));
  const pro = Object.entries(docs).filter(([k, w]) => k.startsWith(PENDIENTE + '/proyectos.') && w.datos).map(([, w]) => w.datos), M = globalThis.A360Motor, vivos = (L) => L.filter((v) => !v.apartado);
  const O = { soc: de(docs, 'sociedades').filter((c) => !c.fuera_grupo), rie: de(docs, 'riesgos'), cue: de(docs, 'cuentas'), pro, trib: [] }, T = { soc: vivos(de(finales, 'sociedades')).filter((c) => !c.fuera_grupo), rie: vivos(de(finales, 'riesgos')), cue: de(finales, 'cuentas'), pro: de(finales, 'proyectos'), trib: [] };
  const mO = M(O), mT = M(T), dif = [], n = { sociedades: 0, lineas: 0, porcentajes: 0, riesgos: 0, pesos: 0 }, tot = Object.assign({}, n), ref = (r) => (a['sociedades/' + r] || a['personas/' + r] || '/' + r).split('/')[1], nom = (c) => c.corto || c.nombre || c.id, igualN = (x, y) => (x == null && y == null) || (x != null && y != null && Math.abs(x - y) < 0.006);
  const vistos = new Set();
  for (const c of O.soc) {
    const id = (a['sociedades/' + c.id] || '/').split('/')[1], t = T.soc.find((x) => x.id === id); tot.sociedades++; vistos.add(id);
    if (!t) { dif.push(`Falta la sociedad ${nom(c)}`); continue; } if (c.x !== t.x || c.y !== t.y) dif.push(`${nom(c)} no está en su sitio`); else n.sociedades++;
    for (const s of (c.socios || []).filter((x) => x.ref)) { tot.lineas++; const y = (t.socios || []).find((x) => x.ref === ref(s.ref)); if (!y) { dif.push(`Falta la línea de ${s.nombre} a ${nom(c)}`); continue; } n.lineas++; if (s.pct == null) continue; tot.porcentajes++; if (igualN(s.pct, y.pct)) n.porcentajes++; else dif.push(`${s.nombre} en ${nom(c)}: ${s.pct} % en la oficina y ${y.pct == null ? 'sin dato' : y.pct + ' %'} aquí`); }
    const ab = (L, i) => L.filter((r) => r.soc === i && r.estado !== 'resuelto'), ro = ab(O.rie, c.id), rt = ab(T.rie, id), max = (L, m) => (L.length ? Math.max(...L.map(m.peso)) : null); tot.riesgos++; tot.pesos++;
    if (ro.length === rt.length) n.riesgos++; else dif.push(`${nom(c)}: ${ro.length} riesgos en la oficina y ${rt.length} aquí`); const p = max(ro, mO), q = max(rt, mT); if (p === q) n.pesos++; else dif.push(`${nom(c)}: riesgo máximo ${p == null ? '—' : p + ' %'} en la oficina y ${q == null ? '—' : q + ' %'} aquí`);
  }
  for (const t of T.soc) if (!vistos.has(t.id)) dif.push(`${nom(t)} está en el mapa y no en la oficina`);
  return { igual: !dif.length, cuenta: Object.fromEntries(Object.keys(n).map((k) => [k, [n[k], tot[k]]])), diferencias: dif.slice(0, 60) };
}

// Recuento por pestaña, como lo verá el cliente al abrir el mapa
export function resumenMapa(docs) {
  const n = (c, f) => Object.entries(docs).filter(([k, v]) => k.startsWith(c + '/') && (!f || f(v, k))).length;
  const g = docs['config/general'] || {};
  return {
    sociedades: n('sociedades'), documentadas: n('sociedades', (v) => v.documentada), personas: n('personas'),
    riesgos: n('riesgos'), riesgosAbiertos: n('riesgos', (v) => v.estado !== 'resuelto'), faltantes: n('faltantes'), faltantesPendientes: n('faltantes', (v) => v.estado !== 'recibido'),
    escrituras: n('escrituras'), escriturasConPaginas: n('escrituras', (v) => v.paginas && Array.isArray(v.paginas.ok) && v.paginas.ok.length),
    lecturasPendientes: n('config', (v, k) => /^config\/lectura-/.test(k) && v.estado === 'pendiente'), lecturasError: n('config', (v, k) => /^config\/lectura-/.test(k) && v.estado === 'error'),
    cuentas: n('cuentas'), inmuebles: n('inmuebles'), movimientos: n('movimientos'), inspeccion: n('tributaria'), actas: n('actas'), estrategias: n('estrategias'), historial: n('historial'), oficina: n(PENDIENTE),
    grupo: !!(g.grupo && g.grupo.nombre), cabecera: !!g.cabecera
  };
}

/* ---------- uso desde la línea de órdenes ---------- */
function cli(argv) {
  const pos = [], op = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) op[a.slice(2)] = argv[++i]; else pos.push(a); }
  if (pos.length < 2) { console.error('Uso: node server/importar-mapa.mjs <exportación (carpeta o JSON)> <carpeta de salida> [--grupo "Nombre"] [--corto "Corto"] [--cabecera <id de sociedad>]'); process.exit(2); }
  const { lote, informe } = convertir(pos[0], op);
  fs.mkdirSync(pos[1], { recursive: true, mode: 0o700 });
  const escribe = (f, t) => { const p = path.join(pos[1], f); fs.writeFileSync(p, t, { mode: 0o600 }); fs.chmodSync(p, 0o600); };
  escribe('lote.json', json(lote)); escribe('informe.json', JSON.stringify(informe, null, 2)); escribe('informe.txt', informeTexto(informe));
  console.log(`Lote: ${informe.resumen.documentos} documentos (${informe.resumen.tamano}) · ${informe.resumen.cabe ? 'cabe en una empresa' : 'NO cabe en una empresa'} · referencias rotas: ${informe.referencias.rotas.length} · escrituras sin archivo: ${informe.escriturasSinArchivo.length}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli(process.argv.slice(2));
