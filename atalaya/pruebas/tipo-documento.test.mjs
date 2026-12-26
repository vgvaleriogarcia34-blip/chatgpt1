// Atalaya · qué documento es cada archivo (js/tipo-documento.js). Nombres y textos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/tipo-documento.js';
const { tipoDe, TIPOS } = globalThis.AtalayaTipos, t = (ruta, texto) => tipoDe({ ruta, texto }).tipo;
test('por el nombre: escrituras, impuestos, contabilidad y gestión no se confunden', () => {
  for (const [r, k] of [['Alfa SL/10.- ESCRITURA CONSTITUCION ALFA.pdf', 'constitucion'], ['3084 ESCRIPTURA CONSTITUCIÓ ALFA.pdf', 'constitucion'], ['11.- COMPRA VENTA PARTICIPACIONES.pdf', 'transmision'], ['12.- ESCRITURA COMPRA ACCIONES BETA.pdf', 'transmision'], ['13.- AUMENTO CAPITAL Y TRASLADO DOMICILIO.pdf', 'capital'], ['Ampliació Capital Alfa.pdf', 'capital'], ['14.- ACTA MANIFESTACIONES ALFA.pdf', 'titular_real'], ['15.- CESE Y NOMBRAMIENTO ADMINISTRADOR.pdf', 'administradores'], ['16.- PODER ANA EN ALFA.pdf', 'poder'], ['17. TRASLADO DOMICILIO.pdf', 'domicilio'],
    ['IS 200 AF.pdf', 'impuesto_sociedades'], ['200 2023 AF.pdf', 'impuesto_sociedades'], ['modelo 303 1T.pdf', 'modelo_fiscal'], ['Balance y PyG a 30.09.26 AF.pdf', 'balance'], ['Sumas y Saldos AF.xlsx', 'sumas_saldos'], ['Mayor Cta Inversores AF.xlsx', 'mayor'], ['AF CCAA 2025 - Memoria.pdf', 'memoria'], ['AF CCAA 2025 - Balance y PyG.pdf', 'cuentas_anuales'], ['AF CCAA 2025 - Certificacion aprobacion.pdf', 'acta_junta'], ['AF CCAA 2025 - Justificante deposito RM.pdf', 'deposito_cuentas'], ['Plantilla Inversores x Proyecto.xlsx', 'inversores'], ['Plantilla 2025.xlsx', 'plantilla'], ['Pressupost 2027.xlsx', 'presupuesto']]) assert.equal(t(r), k, r);
});
test('un número de protocolo delante es una escritura, pero por confirmar; sin ninguna pista, sin identificar', () => {
  const x = tipoDe({ ruta: 'Alfa SL/5433 Alfa.pdf' }); assert.deepEqual([x.tipo, x.seguro], ['escritura', false]); assert.equal(t('Alfa SL/Papeles varios.docx'), 'sin_identificar');
});
test('manda el contenido: un nombre que engaña no cambia lo que es el documento', () => {
  const not = ' ante mi, notario del ilustre colegio, comparecen y otorgan. numero de protocolo '.repeat(3);
  assert.equal(t('escaneo 1.pdf', 'ESCRITURA DE COMPRAVENTA DE PARTICIPACIONES SOCIALES.' + not + ' Título: constitución de la sociedad en escritura de constitución de 2010.'), 'transmision', 'lo primero, no lo que se cita');
  assert.equal(t('5433 Alfa.pdf', 'ESCRITURA DE AUMENTO DE CAPITAL' + not), 'capital');
  assert.equal(t('Escritura Alfa.pdf', 'Modelo 200 Impuesto sobre Sociedades. Declaración, base imponible, ejercicio 2024. '.repeat(2)), 'impuesto_sociedades');
  assert.equal(t('documento.pdf', 'Alfa, S.L. Balance. Activo no corriente 100. Activo corriente 50. Patrimonio neto 80. Pasivo corriente 70.'), 'balance');
});
test('lo hecho al trabajar con la empresa se separa; una escritura guardada en esa carpeta sigue siendo una fuente', () => {
  assert.equal(tipoDe({ ruta: 'Análisis/Informe de situación.pdf' }).origen, 'trabajo'); assert.equal(tipoDe({ ruta: 'Atalaya/Ventas previstas.xlsx' }).origen, 'trabajo'); assert.equal(tipoDe({ ruta: 'Atalaya/10.- ESCRITURA CONSTITUCION.pdf' }).origen, 'empresa');
});
test('año, CIF y para qué sirve al mapa', () => {
  const x = tipoDe({ ruta: 'IS 200 2024 AF.pdf', texto: 'Modelo 200 Impuesto sobre Sociedades declaración NIF B00000001 ejercicio 2024 base imponible y otras casillas' }); assert.deepEqual([x.anio, x.cif, x.mapa], [2024, ['B00000001'], 'cuentas']);
  assert.equal(TIPOS.titular_real[2], 'contraste'); assert.equal(TIPOS.poder[2], 'sociedad'); assert.equal(TIPOS.capital[2], 'socios');
});
