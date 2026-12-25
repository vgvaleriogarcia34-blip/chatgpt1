// Atalaya · pruebas · carpeta de grupo ficticia con subcarpetas a varios niveles (datos inventados, sin valor legal).
// arbol(): { archivos: { ruta → Buffer }, vacias: [rutas de carpetas vacías], tabla: propuestas de la IA simulada por archivo }
//  · Escrituras en subcarpetas de 2 a 5 niveles, con nombres genéricos repetidos en carpetas distintas («escritura.pdf»,
//    «Constitución.pdf»), extensión en mayúsculas, una foto escaneada, una copia idéntica en otra carpeta (mismo contenido).
//  · Lo que no es escritura: cuentas en PDF (nombre sin pista, en «Cuentas/») y en Excel, una conversación .txt, un .zip,
//    un .DS_Store oculto y una carpeta vacía.
// escribir(dir): lo deja en el disco (para <input webkitdirectory>); carpetaFalsa(): showDirectoryPicker simulado en el navegador.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pdfTexto, RELLENO } from './escrituras-ficticias.mjs';

export const SOC = { A: 'Almendro Patrimonial Prueba, S.L.', B: 'Brezo Servicios Prueba, S.L.', C: 'Cedro Logistica Prueba, S.L.' };
export const PER = { ANA: 'Ana Almendro Prueba', LUIS: 'Luis Almendro Prueba', EVA: 'Eva Almendro Prueba' };
const pag = (cab, extra) => [cab, ...RELLENO, ...(extra || []), ...RELLENO];
// [ruta, páginas, propuesta]
export const ESCRITURAS = [
  ['Sociedad A/Escrituras/2010 Constitución.pdf', [pag('ESCRITURA DE CONSTITUCION DE ALMENDRO PATRIMONIAL PRUEBA, S.L. En Madrid, a 1 de marzo de 2010.')],
    { sociedad: SOC.A, tipo: 'constitución', fecha: '2010-03-01', protocolo: '10/2010', capital_despues: 3000, socios_despues: [{ nombre: PER.ANA, pct: 50, pagina: 1 }, { nombre: PER.LUIS, pct: 50, pagina: 1 }], administradores: [PER.ANA], pagina_administradores: 1, riesgos: [], resumen: 'Constitución de Almendro (prueba).' }],
  ['Sociedad A/Escrituras/Ampliaciones/2018/Ampliación de capital.PDF', [pag('ESCRITURA DE AMPLIACION DE CAPITAL DE ALMENDRO PATRIMONIAL PRUEBA, S.L. En Madrid, a 4 de abril de 2018.')],
    { sociedad: SOC.A, tipo: 'ampliación', fecha: '2018-04-04', protocolo: '18/2018', capital_despues: 6000, socios_despues: [{ nombre: PER.ANA, pct: 50, pagina: 1 }, { nombre: PER.LUIS, pct: 50, pagina: 1 }], riesgos: [], resumen: 'Ampliación de Almendro (prueba).' }],
  // Mismo nombre en dos carpetas de la misma sociedad, contenido distinto
  ['Sociedad A/Escrituras/Ampliaciones/2020/escritura.pdf', [pag('ESCRITURA DE COMPRAVENTA DE PARTICIPACIONES DE ALMENDRO PATRIMONIAL PRUEBA, S.L. En Madrid, a 2 de febrero de 2020.')],
    { sociedad: SOC.A, tipo: 'compraventa de participaciones', fecha: '2020-02-02', protocolo: '20/2020', socios_despues: [{ nombre: PER.ANA, pct: 60, pagina: 1 }, { nombre: PER.LUIS, pct: 40, pagina: 1 }], riesgos: [], resumen: 'Compraventa en Almendro (prueba).' }],
  ['Sociedad A/Escrituras/Ampliaciones/2021/escritura.pdf', [pag('ESCRITURA DE NOMBRAMIENTO DE ADMINISTRADOR DE ALMENDRO PATRIMONIAL PRUEBA, S.L. En Madrid, a 3 de marzo de 2021.')],
    { sociedad: SOC.A, tipo: 'nombramiento', fecha: '2021-03-03', protocolo: '21/2021', socios_despues: [], administradores: [PER.LUIS], pagina_administradores: 1, riesgos: [], resumen: 'Nombramiento en Almendro (prueba).' }],
  ['Sociedad B/Notaría/Constitución.pdf', [pag('ESCRITURA DE CONSTITUCION DE BREZO SERVICIOS PRUEBA, S.L. En Madrid, a 5 de mayo de 2012.')],
    { sociedad: SOC.B, tipo: 'constitución', fecha: '2012-05-05', protocolo: '12/2012', socios_despues: [{ nombre: SOC.A, pct: 100, es_sociedad: true, pagina: 1 }], administradores: [PER.LUIS], pagina_administradores: 1, riesgos: [], resumen: 'Constitución de Brezo (prueba).' }],
  ['Sociedad B/Notaría/Actas/Acta junta 2015.pdf', [pag('ESCRITURA DE ELEVACION A PUBLICO DE ACUERDOS SOCIALES DE BREZO SERVICIOS PRUEBA, S.L. En Madrid, a 6 de junio de 2015.')],
    { sociedad: SOC.B, tipo: 'elevación a público de acuerdos', fecha: '2015-06-06', protocolo: '15/2015', socios_despues: [], administradores: [PER.EVA], pagina_administradores: 1, riesgos: [], resumen: 'Acuerdos de Brezo (prueba).' }],
  // Cinco niveles y el mismo nombre que la de Brezo (otra sociedad, otro contenido)
  ['Sociedad C/Documentación/Notaría/Escrituras/2005/Constitución.pdf', [pag('ESCRITURA DE CONSTITUCION DE CEDRO LOGISTICA PRUEBA, S.L. En Madrid, a 7 de julio de 2005.')],
    { sociedad: SOC.C, tipo: 'constitución', fecha: '2005-07-07', protocolo: '5/2005', socios_despues: [{ nombre: SOC.A, pct: 70, es_sociedad: true, pagina: 1 }, { nombre: PER.EVA, pct: 30, pagina: 1 }], administradores: [PER.EVA], pagina_administradores: 1, riesgos: [], resumen: 'Constitución de Cedro (prueba).' }]
];
// La copia idéntica (mismo contenido que la constitución de Cedro, en otra carpeta y con otro nombre)
export const COPIA = ['Sociedad C/Documentación/Copias/Constitución (copia).pdf', 'Sociedad C/Documentación/Notaría/Escrituras/2005/Constitución.pdf'];
export const FOTO = 'Escaneos/Compraventa participaciones pág 1.PNG';
export const CUENTAS_PDF = 'Sociedad A/Cuentas/2022.pdf';
export const OTROS = {
  'Sociedad A/Cuentas/Balance 2022.xlsx': 'cuentas', [CUENTAS_PDF]: 'cuentas', 'Reuniones/Reunión del consejo 2023.txt': 'transcripcion', 'Varios/fotos.zip': 'zip', '.DS_Store': 'oculto', 'Sociedad A/.DS_Store': 'oculto'
};
export const VACIAS = ['Sociedad B/Vacía'];
// Archivo nuevo a tres niveles (para la segunda comprobación)
export const NUEVA = ['Sociedad B/Notaría/Actas/2024/Ampliación Brezo.pdf', [pag('ESCRITURA DE AMPLIACION DE CAPITAL DE BREZO SERVICIOS PRUEBA, S.L. En Madrid, a 8 de agosto de 2024.')],
  { sociedad: SOC.B, tipo: 'ampliación', fecha: '2024-08-08', protocolo: '24/2024', capital_despues: 9000, socios_despues: [{ nombre: SOC.A, pct: 100, es_sociedad: true, pagina: 1 }], riesgos: [], resumen: 'Ampliación de Brezo (prueba).' }];

// Escritura cuya lectura no dice la sociedad (para la propuesta por carpeta)
export const SIN_SOCIEDAD = ['Sociedad A/Escrituras/Ampliaciones/2019/sin datos.pdf', [pag('DILIGENCIA DE PRUEBA SIN DENOMINACION. En Madrid, a 9 de septiembre de 2019.')],
  { sociedad: null, cif: null, tipo: 'otra', fecha: '2019-09-09', protocolo: '19b/2019', socios_despues: [], riesgos: [], resumen: 'Diligencia sin denominación (prueba).' }];
const conversacion = ['Ana: Buenos dias a todos, empezamos la reunion de prueba.', 'Luis: Gracias Ana. Primer punto, las cuentas.', 'Ana: Las cuentas de prueba estan cerradas.', 'Eva: Yo revise el balance de prueba.', 'Luis: Bien. Segundo punto, la ampliacion.', 'Eva: La ampliacion de prueba sigue en estudio.', 'Ana: De acuerdo, lo vemos en la proxima.'].join('\n');
const cuentasPdf = pdfTexto([['CUENTAS ANUALES DE PRUEBA - DATOS INVENTADOS', 'BALANCE: Activo no corriente 1000. Pasivo corriente 200. Patrimonio neto 800.', 'Cuenta de perdidas y ganancias: importe neto de la cifra de negocios 5000.', ...RELLENO]]);
// Hoja de cálculo mínima no es necesaria para la prueba: el reparto se decide por nombre y carpeta
const xlsx = Buffer.from('PK\u0003\u0004 hoja de prueba (no se abre en esta prueba)');

// Referencia única de cada escritura (va en su texto): la IA simulada distingue así dos archivos con el mismo nombre
const REF = (r) => 'Referencia de prueba ' + [...r].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase() + '.';
const conRef = (r, pags) => pags.map((l, i) => (i ? l : l.concat([REF(r)])));
export function arbol(o = {}) {
  const archivos = {}, tabla = {};
  for (const [r, pags] of ESCRITURAS) archivos[r] = pdfTexto(conRef(r, pags));
  archivos[COPIA[0]] = archivos[COPIA[1]];
  archivos[FOTO] = png();
  archivos[CUENTAS_PDF] = cuentasPdf;
  archivos['Sociedad A/Cuentas/Balance 2022.xlsx'] = xlsx;
  archivos['Reuniones/Reunión del consejo 2023.txt'] = Buffer.from(conversacion, 'utf8');
  archivos['Varios/fotos.zip'] = Buffer.from('PK\u0005\u0006 zip de prueba');
  archivos['.DS_Store'] = Buffer.from('oculto'); archivos['Sociedad A/.DS_Store'] = Buffer.from('oculto');
  if (o.nueva) archivos[NUEVA[0]] = pdfTexto(conRef(NUEVA[0], NUEVA[1]));
  if (o.sinSociedad) archivos[SIN_SOCIEDAD[0]] = pdfTexto(conRef(SIN_SOCIEDAD[0], SIN_SOCIEDAD[1]));
  // La IA simulada contesta por el nombre del archivo; con nombres repetidos, por la referencia única de cada PDF
  const porNombre = {};
  for (const [r, , prop] of [...ESCRITURAS, NUEVA]) (porNombre[r.split('/').pop()] = porNombre[r.split('/').pop()] || []).push([REF(r), prop]);
  for (const [n, L] of Object.entries(porNombre)) tabla[n] = L.length === 1 ? L[0][1] : ({ texto }) => (L.find(([ref]) => texto.includes(ref)) || [null, { sociedad: null, resumen: 'Sin referencia.' }])[1];
  tabla[SIN_SOCIEDAD[0].split('/').pop()] = SIN_SOCIEDAD[2];
  tabla[FOTO.split('/').pop()] = { sociedad: SOC.C, tipo: 'compraventa de participaciones', fecha: '2019-09-09', protocolo: '19/2019', socios_despues: [{ nombre: SOC.A, pct: 80, es_sociedad: true, pagina: 1 }, { nombre: PER.EVA, pct: 20, pagina: 1 }], riesgos: [], resumen: 'Compraventa en Cedro (prueba, escaneada).' };
  return { archivos, vacias: VACIAS.slice(), tabla };
}
// Foto de una página escaneada: PNG gris de 300×420 con renglones (sin texto)
function png() {
  const W = 300, H = 420, filas = [];
  for (let y = 0; y < H; y++) { const f = Buffer.alloc(1 + W, 240); f[0] = 0; if (y > 40 && y % 18 < 5) for (let x = 30; x < 250; x++) f[1 + x] = 60; filas.push(f); }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const trozo = (tp, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(tp, 'latin1'), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 0; ih[10] = 0; ih[11] = 0; ih[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(Buffer.concat(filas))), trozo('IEND', Buffer.alloc(0))]);
}
export function escribir(dir, A) {
  for (const [r, b] of Object.entries(A.archivos)) { const f = path.join(dir, r); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
  for (const v of A.vacias || []) fs.mkdirSync(path.join(dir, v), { recursive: true });
}
export const enBase64 = (A) => ({ archivos: Object.fromEntries(Object.entries(A.archivos).map(([r, b]) => [r, b.toString('base64')])), vacias: A.vacias || [] });
// showDirectoryPicker simulado (en el navegador): la carpeta vive en window.__arbol = { nombre, archivos: ruta → base64, vacias,
// rotos: rutas cuyo getFile() falla como un archivo que solo está en la nube }
export const CARPETA_FALSA = () => {
  window.__arbol = window.__arbol || { nombre: 'Grupo Prueba', archivos: {}, vacias: [] };
  const tipo = (n) => (/\.pdf$/i.test(n) ? 'application/pdf' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.txt$/i.test(n) ? 'text/plain' : '');
  const fileDe = (ruta, b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], ruta.split('/').pop(), { type: tipo(ruta) }); };
  const dir = (pref, nombre) => ({ kind: 'directory', name: nombre, async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
    async *values() {
      const C = window.__arbol.archivos, vistos = new Set();
      const todas = [...Object.keys(C), ...(window.__arbol.vacias || []).map((v) => v + '/')];
      for (const r of todas) { if (!r.startsWith(pref)) continue; const [p0, ...mas] = r.slice(pref.length).split('/'); if (!p0) continue; if (mas.length) { if (!vistos.has(p0)) { vistos.add(p0); yield dir(pref + p0 + '/', p0); } } else yield { kind: 'file', name: p0, getFile: async () => { if ((window.__arbol.rotos || []).includes(r)) throw new DOMException('El archivo no se puede leer (prueba).', 'NotReadableError'); return fileDe(r, C[r]); } }; }
    } });
  window.showDirectoryPicker = async () => dir('', window.__arbol.nombre);
  window.__dirFalso = dir;
  // Entradas del navegador (webkitGetAsEntry), para soltar sin File System Access: readEntries da los hijos de 2 en 2
  const entrada = (pref, nombre) => ({ isDirectory: true, isFile: false, name: nombre, createReader() {
    const C = window.__arbol.archivos, vistos = new Set(), L = [];
    for (const r of [...Object.keys(C), ...(window.__arbol.vacias || []).map((v) => v + '/')]) { if (!r.startsWith(pref)) continue; const [p0, ...mas] = r.slice(pref.length).split('/'); if (!p0) continue; if (mas.length) { if (!vistos.has(p0)) { vistos.add(p0); L.push(entrada(pref + p0 + '/', p0)); } } else L.push({ isFile: true, isDirectory: false, name: p0, file: (ok) => ok(fileDe(r, C[r])) }); }
    let i = 0; return { readEntries(ok) { const t = L.slice(i, i + 2); i += 2; setTimeout(() => ok(t), 0); } };
  } });
  window.__entradaFalsa = entrada;
};
