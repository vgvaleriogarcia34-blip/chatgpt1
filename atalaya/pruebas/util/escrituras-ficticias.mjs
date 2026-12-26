// Atalaya · pruebas · escrituras ficticias para la cola de escrituras del Mapa societario y una API de Anthropic simulada
// que las «lee». Todo es inventado: sociedades «… Prueba, S.L.», personas «… Prueba», sin NIF, sin domicilio, sin notario.
//  · pdfTexto(paginas): PDF con texto seleccionable (Helvetica), una lista de líneas por página. Devuelve también la posición
//    de cada línea en la página (fracciones), para comprobar dónde cae el subrayado amarillo.
//  · pdfEscaneado(n): PDF de n páginas que son solo una imagen (sin capa de texto), como un escaneo.
//  · arrancarIAEscrituras(tabla): servidor HTTP que responde a /v1/messages como la API de Anthropic; si la consulta es la
//    lectura de una escritura y nombra un «Archivo:» de la tabla, devuelve su propuesta; si no, lo mismo que la simulada común.
//    Si la entrada de la tabla es una función, se llama en cada consulta con { parte, texto, imagenes } (parte: la parte de
//    una lectura por partes, { k, de, desde, hasta, total }, o null si la escritura se lee de una vez) y devuelve la propuesta.
//    Cada petición queda en «peticiones» con su archivo, imágenes, parte y el texto enviado (y «t0» y «t1», cuándo llegó y
//    cuándo se respondió, para medir cuántas van a la vez). Responde en streaming si se pide (como la API).
//    tabla.__espera: milisegundos antes de responder (número, o función de la petición: { archivo, imagenes, parte, texto }).
//    tabla.__fallo: función de la petición que devuelve un fallo simulado (ver responderMensaje en anthropic-falso.mjs) o null.
import http from 'node:http';
import zlib from 'node:zlib';
import { responderMensaje } from './anthropic-falso.mjs';

const ALTO = 842, ANCHO = 595, X0 = 50, Y0 = 780, PASO = 15, CUERPO = 11;
const esc = (t) => t.replace(/[()\\]/g, (c) => '\\' + c);
function montar(objs) {
  let pdf = Buffer.from('%PDF-1.4\n', 'latin1'); const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf = Buffer.concat([pdf, Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), Buffer.isBuffer(o) ? o : Buffer.from(o, 'latin1'), Buffer.from('\nendobj\n', 'latin1')]); });
  const xref = pdf.length;
  const cola = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.concat([pdf, Buffer.from(cola, 'latin1')]);
}
// Posición (fracciones de la página, desde arriba a la izquierda) de la línea i de una página de pdfTexto
export const posLinea = (i) => ({ top: (ALTO - (Y0 - i * PASO) - CUERPO) / ALTO, bottom: (ALTO - (Y0 - i * PASO) + 3) / ALTO });

export function pdfTexto(paginas) {
  const n = paginas.length, objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  paginas.forEach((lineas) => {
    const c = `BT /F1 ${CUERPO} Tf ${X0} ${Y0} Td ${PASO} TL\n` + lineas.map((l) => `(${esc(l)}) Tj T*`).join('\n') + '\nET';
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length + 2} 0 R >>`);
    objs.push(`<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}\nendstream`);
  });
  return montar(objs);
}
// Página escaneada: una imagen gris con «renglones» oscuros (no hay texto que leer)
export function pdfEscaneado(n) {
  const W = 620, H = 877, px = Buffer.alloc(W * H, 246);
  for (let r = 0; r < 34; r++) { const y = 70 + r * 22; for (let yy = y; yy < y + 8; yy++) for (let x = 60; x < 60 + 380 + ((r * 53) % 120); x++) px[yy * W + x] = 70 + ((x * 7 + r) % 40); }
  const datos = zlib.deflateSync(px);
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${n} >>`];
  for (let i = 0; i < n; i++) {
    const base = objs.length + 1, c = `q ${ANCHO} 0 0 ${ALTO} 0 0 cm /Im0 Do Q`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /XObject << /Im0 ${base + 1} 0 R >> >> /Contents ${base + 2} 0 R >>`);
    objs.push(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${datos.length} >>\nstream\n`, 'latin1'), datos, Buffer.from('\nendstream', 'latin1')]));
    objs.push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
  }
  return montar(objs);
}
// Relleno de una escritura ficticia (más de 300 caracteres por página, para que se lea como texto)
export const RELLENO = [
  'DOCUMENTO DE PRUEBA - DATOS INVENTADOS - SIN VALOR LEGAL.',
  'Comparecen las personas que se diran, con la capacidad legal necesaria para este acto.',
  'Los comparecientes intervienen en su propio nombre y derecho y piden que se autorice la escritura.',
  'Se incorporan a la matriz los documentos que se citan, que se dan por reproducidos.',
  'Este documento no corresponde a ninguna sociedad, persona ni notaria reales.'
];

function texto(body) {
  const m = (body.messages || []).slice(-1)[0] || {};
  return typeof m.content === 'string' ? m.content : (m.content || []).map((b) => b.text || '').join('\n');
}
export function arrancarIAEscrituras(tabla) {
  const peticiones = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) { res.writeHead(404); return res.end('{}'); }
      let body = {}; try { body = JSON.parse(b || '{}'); } catch (e) { /* vacío */ }
      const t = texto(body), arch = (t.match(/Archivo: (.+?)\.\n/) || [])[1];
      const imagenes = (body.messages || []).flatMap((m) => Array.isArray(m.content) ? m.content.filter((x) => x.type === 'image') : []).length;
      const pm = t.match(/Parte (\d+) de (\d+): páginas (\d+) a (\d+) de (\d+)/), parte = pm ? { k: +pm[1], de: +pm[2], desde: +pm[3], hasta: +pm[4], total: +pm[5] } : null;
      const pet = { archivo: arch || null, imagenes, escritura: /escritura notarial/i.test(t) && !/Convierte esta respuesta en el JSON/i.test(t), parte, texto: t, stream: !!body.stream, max_tokens: body.max_tokens, t0: Date.now(), t1: null, fallo: null };
      peticiones.push(pet);
      let out;
      // Copiar a texto páginas escaneadas (biblioteca): tabla.__copiar(n, { fino }) devuelve el texto de cada página
      const pgs = [...t.matchAll(/^Página (\d+):$/gm)].map((m) => +m[1]);
      if (pgs.length && tabla.__copiar && pgs.length === imagenes) { pet.copia = pgs; pet.fino = !!body.stream; out = pgs.map((n) => [n, tabla.__copiar(n, pet)]).filter((x) => x[1] != null).map(([n, x]) => `=== PÁGINA ${n} ===\n${x}`).join('\n\n'); }
      else if (/Convierte esta respuesta en el JSON/i.test(t)) { const m = t.slice(t.indexOf('RESPUESTA:') + 10); const a = m.indexOf('{'), z = m.lastIndexOf('}'); out = a >= 0 && z > a ? m.slice(a, z + 1) : '{}'; }
      else if (/Revisa la clasificación/i.test(t) && tabla.__revisar) out = JSON.stringify(tabla.__revisar(JSON.parse(t.slice(t.indexOf('HALLAZGOS:') + 10))));
      else if (/escritura notarial/i.test(t)) out = JSON.stringify(typeof tabla[arch] === 'function' ? tabla[arch]({ parte, texto: t, imagenes }) : tabla[arch] || { sociedad: null, resumen: 'Sin datos.' });
      else if (/SOLO JSON|Devuelve SOLO/i.test(t)) out = '{}';
      else out = 'Respuesta de prueba del asistente: sin datos reales.';
      pet.fallo = tabla.__fallo ? tabla.__fallo(pet) || null : null;
      const lento = typeof tabla.__espera === 'function' ? tabla.__espera(pet) : tabla.__espera || 0;
      res.on('close', () => { pet.t1 = Date.now(); });
      setTimeout(() => responderMensaje(req, res, body, out, pet.fallo, peticiones.length), lento);
    });
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${srv.address().port}`, peticiones, cerrar: () => { srv.closeAllConnections(); return new Promise((r) => srv.close(r)); } })));
}
