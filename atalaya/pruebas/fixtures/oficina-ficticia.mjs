// Atalaya · pruebas · exportación FICTICIA de la herramienta de oficina (una carpeta por colección, un JSON por documento),
// para probar la importación del mapa societario. Nombres, CIF, notarios y cifras son inventados («ficticia»).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CAB = 'cartera-alcor', OP = 'talleres-alcor', COM = 'comercial-alcor';

export function exportacionFicticia(extra = {}) {
  const C = {
    sociedades: {
      [CAB]: { id: CAB, nombre: 'Cartera Alcor (ficticia), S.L.', corto: 'Cartera Alcor', cif: 'B00000001', documentada: true, papel: 'cabecera', campo_inventado: 'ficticio', x: 10, y: 20, valor: 900000, participaciones: 3000, socios: [{ nombre: 'Persona Uno (ficticia)', ref: 'p1', pct: 60, tipo: 'familia' }, { nombre: 'Persona Dos (ficticia)', ref: 'p2', pct: 40, tipo: 'familia', ev: { nombre: 'Constitución Cartera Alcor', pagina: 2, img: '/_vista/ficticia-1' } }] },
      [OP]: { id: OP, nombre: 'Talleres Alcor (ficticia), S.L.', corto: 'Talleres Alcor', cif: 'B00000002', documentada: true, socios: [{ nombre: 'Cartera Alcor', ref: CAB, pct: 100, tipo: 'grupo' }] },
      [COM]: { id: COM, nombre: 'Comercial Alcor (ficticia), S.L.', documentada: false, socios: [{ nombre: 'Alguien sin ficha', ref: 'p-sin-ficha', pct: 10, tipo: 'tercero' }] }
    },
    personas: { p1: { id: 'p1', nombre: 'Persona Uno (ficticia)', x: 1, y: 2 }, p2: { id: 'p2', nombre: 'Persona Dos (ficticia)' } },
    riesgos: {
      r1: { id: 'r1', soc: OP, nivel: 'rojo', alcance: 'grupo', estado: 'abierto', titulo: 'Riesgo ficticio uno', que: 'Texto ficticio.', porque: 'Porque sí (ficticio).', accion: 'Corregir (ficticio).', categoria: 'Fiscal', ev: { nombre: 'Escritura ficticia', pagina: 3, img: '/_vista/ficticia-2', drive: 'drive-ficticio-e2' } },
      r2: { id: 'r2', soc: 'sociedad-que-no-existe', nivel: 'ambar', alcance: 'fisura', estado: 'abierto', titulo: 'Riesgo ficticio con referencia rota' }
    },
    faltantes: { f1: { id: 'f1', soc: 'grupo', documento: 'Libro registro de socios (ficticio)', estado: 'falta', prioridad: 'alta', carpeta: 'C:/carpeta/ficticia' }, f2: { id: 'f2', soc: OP, documento: 'Cuentas 2024 (ficticias)', estado: 'recibido', prioridad: 'media' } },
    escrituras: {
      e1: { id: 'e1', soc: CAB, nombre: 'Constitución Cartera Alcor', fecha: '2010-01-15', protocolo: '100/2010', notario: 'Notaría Ficticia Uno', acto: 'Constitución', drive: 'drive-ficticio-e1' },
      e2: { id: 'e2', soc: OP, nombre: 'Ampliación Talleres Alcor', fecha: '2015-06-01', protocolo: '2.345/2015', notario: 'Notaría Ficticia Dos', acto: 'Ampliación de capital', drive: 'drive-ficticio-e2' },
      e3: { id: 'e3', soc: COM, nombre: 'Constitución Comercial Alcor', fecha: '2018-03-03', protocolo: null, notario: null, acto: 'Constitución' }
    },
    cuentas: { [OP + '_2024']: { id: OP + '_2024', soc: OP, ejercicio: 2024, cifra_negocios: 1000000, resultado_neto: 50000, patrimonio_neto: 400000, fuente: 'Ficticia' } },
    movimientos: { m1: { id: 'm1', soc: OP, titulo: 'Movimiento ficticio', estado: 'pendiente', riesgos: ['r1', 'r-que-no-existe'] } },
    tributaria: { t1: { id: 't1', titulo: 'Punto de inspección ficticio', calificacion: 'prioridad', estado: 'pendiente', plazo: '60 días', dias: 60, socs: [CAB, OP] } },
    actas: { a1: { id: 'a1', soc: CAB, titulo: 'Junta ficticia', estado: 'pendiente de celebrar' } },
    estrategias: { es1: { id: 'es1', titulo: 'Estrategia ficticia', objetivo: 'Orden', que: 'Algo ficticio', pasos: ['uno'] } },
    inmuebles: { i1: { id: 'i1', soc: CAB, nombre: 'Nave ficticia', superficie: 100, valor_libros: 10000 } },
    normas: { lsc: { id: 'lsc', norma: 'Ley ficticia', articulos: [] } },
    fiscal: { f2025: { id: 'f2025', ano: 2025, general: 25 } },
    historial: { 'h-ficticio-1': { fecha: '2025-01-01T10:00:00Z', texto: 'Cambio ficticio' } },
    proyectos: { pr1: { id: 'pr1', soc: OP, nombre: 'Proyecto ficticio', invertido: 1000 } },
    devoluciones: { d1: { id: 'd1', proyecto: 'pr1', total: 10 } },
    plan_lineas: { pl1: { id: 'pl1', nombre: 'Línea ficticia' } },
    org_perfiles: { op1: { id: 'op1', perfil: 'Perfil ficticio' } },
    config: {
      general: { carpetaGrupo: 'C:/carpeta/ficticia' },
      estrategia: { dividendo: 1000, irpf: 23, interes: 4, compensable: 60 },
      informe: { actualizado: '2025-01-01', hallazgos: 3 },
      grande: { a: 'x'.repeat(5000), b: 'y'.repeat(5000), c: 'z'.repeat(5000) },
      carpeta: { tipo: 'local', nombre: 'ficticia' },
      'lectura-ficticia': { estado: 'pendiente' }
    }
  };
  for (const [c, l] of Object.entries(extra)) C[c] = Object.assign(C[c] || {}, l);
  return C;
}

// La escribe en una carpeta temporal (y un archivo que no es JSON válido) y devuelve la ruta
export function escribirExportacion(C = exportacionFicticia()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-oficina-ficticia-'));
  for (const [c, l] of Object.entries(C)) { fs.mkdirSync(path.join(dir, c)); for (const [id, v] of Object.entries(l)) fs.writeFileSync(path.join(dir, c, id + '.json'), JSON.stringify(v)); }
  fs.writeFileSync(path.join(dir, 'riesgos', 'roto.json'), '{ esto no es json');
  return dir;
}
