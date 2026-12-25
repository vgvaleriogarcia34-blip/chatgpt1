// Atalaya · lector sin IA de modelos 200 y cuentas del Registro (js/cuentas-oficiales.js) y reparto por nombre de una carpeta
// con varias sociedades (js/carpeta-empresa.js). Impresos y sociedades inventados. Uso: node --test pruebas/cuentas-oficiales.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hojas200, hojasRegistro } from './util/cuentas-ficticias.mjs';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const g = { console, document: { querySelector: () => null }, addEventListener() {}, localStorage: { getItem: () => null } }; g.window = g; g.Atalaya = { platform: { puede: () => true, soloMapa: () => false } }; vm.createContext(g);
vm.runInContext(leer('js/cuentas-oficiales.js'), g); vm.runInContext(leer('js/carpeta-empresa.js'), g);
const O = g.Atalaya.cuentasOficiales, C = g.Atalaya.carpetaEmpresa;
// Como lo da pdf.js: cada texto en su posición, con palabras partidas en trozos
const items = (hojas) => hojas.map((l) => l.flatMap((f, i) => f.map(([x, s]) => ({ s, x, y: 800 - i * 12, w: s.length * 5 })).flatMap((t) => (t.s.length > 12 && /[a-z]/i.test(t.s) ? [{ ...t, s: t.s.slice(0, 1), w: 5 }, { ...t, s: t.s.slice(1), x: t.x + 5, w: t.w - 5 }] : [t]))));

test('modelo 200: sociedad (no la asesoría), ejercicio, periodo y cifras por su casilla', () => {
  const r = O.leer(items(hojas200({ nif: 'B00000018', nombre: 'ALMENDRO PATRIMONIAL PRUEBA, S.L.', anio: 2025, v: { ventas: 1000, activo: 5000, pn: 2000, caja: 300, res: 120 } })));
  assert.equal(r.tipo, 'modelo200'); assert.equal(r.nif, 'B00000018'); assert.match(r.sociedad, /ALMENDRO PATRIMONIAL PRUEBA/);
  const e = r.ejercicios[0]; assert.equal(e.ejercicio, 2025); assert.equal(e.desde, '2025-01-01'); assert.equal(e.hasta, '2025-12-31'); assert.equal(e.estado, 'cerrado');
  assert.deepEqual([e.cifra_negocios, e.activo_total, e.patrimonio_neto, e.tesoreria, e.resultado_neto, e.gastos_personal, e.existencias], [1000, 5000, 2000, 300, 120, -200.5, 0]);
});
test('modelo 200: un balance que no cuadra o un texto cualquiera no se dan por leídos', () => {
  assert.equal(O.leer(items(hojas200({ nif: 'B00000018', nombre: 'ALMENDRO PATRIMONIAL PRUEBA, S.L.', anio: 2025, v: { ventas: 1000, activo: 5000, pasivo: 4000, pn: 2000, caja: 300, res: 120 } }))), null);
  assert.equal(O.leer([[{ s: 'Escritura de constitución. '.repeat(200), x: 0, y: 0, w: 100 }]]), null); assert.equal(O.leer([]), null);
});
test('modelo 200 de una sociedad inactiva: se dice, sin cifras inventadas', () => {
  const r = O.leer(items(hojas200({ nif: 'B00000026', nombre: 'BREZO SERVICIOS PRUEBA, S.L.', anio: 2025, v: {}, inactiva: true }))); assert.equal(r.inactiva, true); assert.equal(r.ejercicios.length, 0);
});
test('cuentas del Registro: el ejercicio y el anterior, cada importe en su columna', () => {
  const r = O.leer(items(hojasRegistro({ nif: 'B00000018', nombre: 'ALMENDRO PATRIMONIAL PRUEBA, S.L.', anio: 2025, v: { ventas: [1000, 900], activo: [5000, 4000], pn: [2000, 1800], caja: [300, 250], res: [120, 90] } })));
  assert.equal(r.tipo, 'registro'); const e = JSON.parse(JSON.stringify(r.ejercicios.map((x) => [x.ejercicio, x.cifra_negocios, x.activo_total, x.tesoreria, x.resultado_neto]))); assert.deepEqual(e, [[2025, 1000, 5000, 300, 120], [2024, 900, 4000, 250, 90]]);
});
test('reparto: el modelo 200 son cuentas aunque esté en la carpeta de la sociedad; memoria y certificados, documentos', () => {
  const d = C.clasificarNombre;
  for (const n of ['IS 200 AP.pdf', '200  IS 2024 AP.pdf', '200 2023 AP.pdf', 'MOD 200 2023 AP Aplz.pdf', 'IS 2025 AP.pdf', 'Modelo 200.pdf', 'Impuesto sobre Sociedades 2024.pdf']) assert.equal(d('Almendro Prueba SL/' + n), 'cuentas', n);
  for (const n of ['1200.- ESCRITURA 2020.pdf', '379.- AUMENTO CAPITAL Y TRASLADO DOMICILIO.pdf', '110.- COMPRA VENTA PARTICIPACIONES.pdf', '112.- ACTA MANIFESTACIONES.pdf', '1784.- CESE ADMINISTRADOR.pdf', '3084 ESCRIPTURA CONSTITUCIÓ.pdf', '1737.- PODER.pdf']) assert.equal(d('Almendro Prueba SL/' + n), 'escritura', n);
  for (const n of ['AP CCAA 2025 - Memoria.pdf', 'AP CCAA 2025 - Certificacion aprobacion.pdf', 'AP CCAA 2025 - Acta junta.pdf']) assert.equal(d('Contabilidad/AP/' + n), 'documento', n);
  assert.equal(d('Contabilidad/AP/AP CCAA 2025 - Balance y PyG.pdf'), 'cuentas');
});
test('reparto: con varias sociedades las cuentas van al mapa; con una sola, siguen yendo al simulador', () => {
  assert.equal(C.mirarSociedades(['Cuentas/Balance 2023.pdf', 'Cuentas/Balance 2024.pdf', 'Escrituras/Constitución.pdf']), false); assert.equal(C.destinoMapa('Cuentas/Balance 2024.pdf'), null);
  assert.equal(C.mirarSociedades(['Almendro Prueba SL/IS 200 2024.pdf', 'Brezo Prueba, S.L./IS 200 2024.pdf']), true); assert.equal(C.destinoMapa('Almendro Prueba SL/IS 200 2024.pdf'), 'cuentas');
});
