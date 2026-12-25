// Atalaya · pruebas · impresos de cuentas ficticios (modelo 200 y cuentas del Registro), con la forma y las casillas de los
// oficiales y datos inventados. Cada hoja es una lista de líneas y cada línea, una lista de [x, texto]. pdf(hojas) los hace PDF.
const imp = (n) => (n == null ? '' : n.toLocaleString('de-DE', { minimumFractionDigits: 2 }));
const relleno = Array.from({ length: 24 }, (_, i) => [[40, `Texto fijo del impreso de prueba, linea ${i + 1}, sin valor legal ni datos reales.`]]);
export function hojas200({ nif, nombre, anio, v, inactiva }) {
  const c = (t, cod, n) => [[40, t + ' (N, A, P) ..........'], [420, cod], ...(n == null ? [] : [[470, imp(n)]])], cab = [[40, '200'], [70, nif], [160, nombre]];
  const pas = v.pasivo != null ? v.pasivo : v.activo;
  return [
    [[[40, 'NIF presentador:'], [160, 'B99999999'], [260, 'ASESORIA FICTICIA, S.L.']], ...relleno],
    [[[40, 'Impuesto sobre Sociedades']], [[40, `EL 1 1 ${anio} AL 31 12 ${anio}`]], [[40, 'Ejercicio .......'], [200, String(anio)]], [[40, nif], [130, nombre]], ...(inactiva ? [[[40, 'Entidad inactiva 00026 X']]] : []), ...relleno],
    [cab, [[40, 'Balance: Activo']], c('ACTIVO NO CORRIENTE', '00101', v.activo && v.activo / 2), c('Existencias', '00138'), c('Deudores comerciales', '00149', v.activo && 100), c('Efectivo', '00177', v.caja), c('TOTAL ACTIVO', '00180', v.activo)],
    [cab, [[40, 'Balance: Patrimonio neto y pasivo']], c('PATRIMONIO NETO', '00185', v.pn), c('Capital', '00187', v.activo && 1000), c('Deudas a largo plazo', '00216', v.activo && 800), c('Deudas a corto plazo', '00231', v.activo && 400), c('TOTAL PATRIMONIO NETO Y PASIVO', '00252', pas)],
    [cab, [[40, 'Cuenta de perdidas y ganancias']], c('Importe neto de la cifra de negocios', '00255', v.ventas), c('Aprovisionamientos', '00260', v.ventas && -v.ventas * 0.4), c('Gastos de personal', '00270', v.ventas && -200.5), c('Otros gastos', '00279', v.ventas && -v.ventas * 0.1), c('Amortizacion', '00284', v.ventas && -10), c('RESULTADO DE EXPLOTACION', '00296', v.res && v.res + 30), c('RESULTADO DE LA CUENTA', '00500', v.res)],
    // Otra hoja que cita casillas sin importe, como en el impreso real: no se tiene que confundir
    [cab, [[40, 'Total deducciones'], [200, '00180'], [260, '00252'], [320, '00255'], [380, '00572']], ...relleno]
  ];
}
export function hojasRegistro({ nif, nombre, anio, v }) {
  const c = (t, cod, l) => [[40, t + ' . . . . . . . .'], [360, cod], ...(l ? [[410, imp(l[0])], [500, imp(l[1])]] : [])];
  return [
    [[[40, 'DEPOSITO DE CUENTAS ANUALES - Registro Mercantil']], [[40, 'NIF: ' + nif]], [[40, 'PRESENTACION DE CUENTAS ' + anio]], ...relleno],
    [[[40, nombre], [300, nif]], c('ACTIVO NO CORRIENTE', '11000', v.activo.map((x) => x / 2)), c('Efectivo', '12700', v.caja), c('TOTAL ACTIVO (A + B)', '10000', v.activo)],
    [[[40, nombre], [300, nif]], c('PATRIMONIO NETO', '20000', v.pn), c('Capital', '21100', [1000, 1000]), c('TOTAL PATRIMONIO NETO Y PASIVO', '30000', v.activo)],
    [[[40, nombre], [300, nif]], c('Importe neto de la cifra de negocios', '40100', v.ventas), c('Aprovisionamientos', '40400', v.ventas.map((x) => -x * 0.4)), c('A) RESULTADO DE EXPLOTACION', '49100', v.res.map((x) => x + 30)), c('D) RESULTADO DEL EJERCICIO', '49500', v.res)]
  ];
}
const esc = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[()\\]/g, (c) => '\\' + c);
export function pdf(hojas) {
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${hojas.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${hojas.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  hojas.forEach((l) => { const c = 'BT /F1 8 Tf\n' + l.flatMap((f, i) => f.map(([x, s]) => `1 0 0 1 ${x} ${800 - i * 12} Tm (${esc(s)}) Tj`)).join('\n') + '\nET'; o.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${o.length + 2} 0 R >>`, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`); });
  let b = '%PDF-1.4\n'; const off = []; o.forEach((x, i) => { off.push(b.length); b += `${i + 1} 0 obj\n${x}\nendobj\n`; }); const x0 = b.length;
  return Buffer.from(b + `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + off.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x0}\n%%EOF\n`, 'latin1');
}
