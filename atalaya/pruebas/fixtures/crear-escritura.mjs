// Atalaya · pruebas · crea escritura-ficticia.pdf: una «escritura de constitución» inventada de una página, con texto
// seleccionable (más de 300 caracteres, para que el mapa la lea como texto y no como imagen). Sin datos reales: sin NIF,
// sin domicilio, sin notario ni protocolo reales. Uso: node pruebas/fixtures/crear-escritura.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const lineas = [
  'DOCUMENTO DE PRUEBA - DATOS INVENTADOS - SIN VALOR LEGAL',
  'ESCRITURA DE CONSTITUCION DE SOCIEDAD DE RESPONSABILIDAD LIMITADA',
  'Denominacion: Fictaria Prueba, S.L. (sociedad inventada para pruebas automaticas).',
  'Capital social: tres mil euros, dividido en trescientas participaciones de diez euros.',
  'Dona Clara Fictaria Prueba suscribe ciento ochenta participaciones, numeros 1 a 180.',
  'Don Bruno Fictaria Prueba suscribe ciento veinte participaciones, numeros 181 a 300.',
  'Se nombra administradora unica a dona Clara Fictaria Prueba por tiempo indefinido.',
  'Articulo 12. El cargo de administrador sera gratuito.',
  'Este documento no corresponde a ninguna sociedad, persona ni notaria reales.'
];
const esc = (t) => t.replace(/[()\\]/g, (c) => '\\' + c);
const contenido = 'BT /F1 11 Tf 50 780 Td 15 TL\n' + lineas.map((l) => `(${esc(l)}) Tj T*`).join('\n') + '\nET';
const objs = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  `<< /Length ${Buffer.byteLength(contenido)} >>\nstream\n${contenido}\nendstream`
];
let pdf = '%PDF-1.4\n'; const off = [];
objs.forEach((o, i) => { off.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = Buffer.byteLength(pdf);
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
const dest = path.join(path.dirname(fileURLToPath(import.meta.url)), 'escritura-ficticia.pdf');
fs.writeFileSync(dest, pdf);
console.log(dest, Buffer.byteLength(pdf), 'bytes');
