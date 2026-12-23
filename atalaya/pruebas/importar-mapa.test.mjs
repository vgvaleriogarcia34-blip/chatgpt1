// Atalaya · pruebas: conversión de una exportación FICTICIA de la herramienta de oficina al Mapa societario y plan de
// importación (sin servidor). Uso: node --test pruebas/importar-mapa.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { convertir, planificar, informeTexto, resumenMapa, huellaEmpresa } from '../server/importar-mapa.mjs';
import { exportacionFicticia, escribirExportacion, CAB, OP } from './fixtures/oficina-ficticia.mjs';

const dir = escribirExportacion();
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const LIM = { doc: 8 * 1024 };

test('cada colección va a su sitio: directas, «oficina» y omitidas con su motivo', () => {
  const { lote, informe: I } = convertir(dir, { limites: LIM });
  const D = lote.docs, n = (c) => Object.keys(D).filter((k) => k.startsWith(c + '/')).length;
  assert.equal(n('sociedades'), 3); assert.equal(n('personas'), 2); assert.equal(n('riesgos'), 2); assert.equal(n('faltantes'), 2);
  assert.equal(n('escrituras'), 3); assert.equal(n('cuentas'), 1); assert.equal(n('tributaria'), 1); assert.equal(n('actas'), 1); assert.equal(n('estrategias'), 1);
  assert.equal(n('historial'), 1); assert.equal(n('inmuebles'), 1); assert.equal(n('movimientos'), 1);
  // La base normativa y fiscal no sustituye a la común: va a «oficina»
  assert.equal(n('normas'), 0); assert.equal(n('fiscal'), 0);
  assert.ok(D['oficina/normas.lsc'] && D['oficina/fiscal.f2025']);
  assert.match(I.colecciones.normas.destino, /oficina/);
  // Lo que no tiene pestaña, a «oficina», con su colección e identificador de origen
  for (const k of ['oficina/proyectos.pr1', 'oficina/devoluciones.d1', 'oficina/plan_lineas.pl1', 'oficina/org_perfiles.op1', 'oficina/config.informe']) assert.ok(D[k], k);
  assert.deepEqual([D['oficina/proyectos.pr1'].coleccion, D['oficina/proyectos.pr1'].id], ['proyectos', 'pr1']);
  // Configuración: general y estrategia directas; carpeta y lecturas de la cola, nunca
  assert.ok(D['config/general'] && D['config/estrategia']);
  assert.equal(D['config/carpeta'], undefined); assert.equal(D['config/lectura-ficticia'], undefined);
  assert.ok(I.omitidos.some((x) => x.ruta === 'config/carpeta' && /no se importa/.test(x.motivo)));
  // Un documento de «oficina» que no cabe se parte por sus campos, sin perder ninguno
  const partes = Object.keys(D).filter((k) => k.startsWith('oficina/config.grande.p'));
  assert.ok(partes.length >= 2, 'partido en varios documentos');
  assert.deepEqual(Object.assign({}, ...partes.map((k) => D[k].datos)), exportacionFicticia().config.grande);
  for (const v of Object.values(D)) assert.ok(Buffer.byteLength(JSON.stringify(v)) <= LIM.doc, 'ningún documento pasa del límite');
  // El archivo que no es JSON se cuenta, no se cuela
  assert.equal(I.ilegibles.length, 1);
});

test('transformaciones: valor, área, imágenes locales, carpeta local y nombre del grupo', () => {
  const { lote: { docs: D }, informe: I } = convertir(dir, { grupo: 'Grupo Alcor (ficticio)', cabecera: CAB });
  assert.deepEqual([D['sociedades/' + CAB].valor.bajo, D['sociedades/' + CAB].valor.alto], [900000, 900000]);
  assert.equal(D['riesgos/r1'].area, 'Fiscal');
  assert.equal(D['riesgos/r1'].ev.img, undefined, 'la imagen del servidor de oficina no se intenta cargar');
  assert.equal(D['riesgos/r1'].ev.img_origen, '/_vista/ficticia-2');
  assert.equal(D['riesgos/r1'].ev.drive, 'drive-ficticio-e2');
  assert.equal(D['riesgos/r1'].ev.esc, 'e2', 'la evidencia se une a su escritura por el identificador de Drive');
  assert.deepEqual(I.evidencias, { total: 2, unidasPorDrive: 1, porNombre: 1, sinEscritura: 0 });
  assert.equal(D['sociedades/' + CAB].socios[1].ev.img, undefined);
  assert.equal(D['config/general'].carpetaGrupo, undefined);
  assert.deepEqual(D['config/general'].grupo, { nombre: 'Grupo Alcor (ficticio)', corto: 'Grupo Alcor (ficticio)' });
  assert.equal(D['config/general'].cabecera, CAB);
  assert.equal(D['sociedades/comercial-alcor'].corto, 'Comercial Alcor (ficticia), S.L.'.slice(0, 28));
  assert.ok(I.colecciones.riesgos.transformados >= 1);
  assert.ok(I.colecciones.sociedades.camposNoUsados.includes('campo_inventado'), 'informa de los campos que ninguna pestaña enseña');
});

test('informe: referencias rotas, escrituras sin archivo y lo que les falta a las pestañas', () => {
  const { informe: I } = convertir(dir);
  const rotas = I.referencias.rotas.map((x) => `${x.ruta}|${x.campo}|${x.valor}`).sort();
  assert.deepEqual(rotas, ['movimientos/m1|riesgos|r-que-no-existe', 'riesgos/r2|soc|sociedad-que-no-existe', 'sociedades/comercial-alcor|socios.ref|p-sin-ficha']);
  assert.ok(I.referencias.comprobadas >= 10);
  assert.equal(I.escriturasSinArchivo.length, 3);
  assert.equal(I.escriturasSinArchivo.filter((e) => e.drive).length, 2);
  assert.ok(I.faltaEnAtalaya.some((x) => /Nombre del grupo/.test(x)));
  assert.ok(I.faltaEnAtalaya.some((x) => /3 escrituras sin páginas/.test(x)));
  assert.equal(I.resumen.cabe, true);
  const t = informeTexto(I);
  assert.match(t, /Referencias comprobadas: \d+ · rotas: 3/);
  assert.match(t, /proyectos \(1\) → oficina/);
});

test('un documento directo que no cabe se omite con su motivo (y los límites de la empresa se avisan)', () => {
  const C = exportacionFicticia({ riesgos: { grande: { id: 'grande', soc: OP, titulo: 'x'.repeat(10 * 1024) } } });
  const { lote, informe } = convertir(C, { limites: { doc: 8 * 1024, empresa: 4 * 1024, docs: 10 } });
  assert.equal(lote.docs['riesgos/grande'], undefined);
  assert.ok(informe.omitidos.some((x) => x.ruta === 'riesgos/grande' && /máximo por documento/.test(x.motivo)));
  assert.equal(informe.resumen.cabe, false);
  assert.equal(informe.avisos.length, 2);
});

test('la línea de órdenes escribe lote e informe con permisos 600', () => {
  const sal = fs.mkdtempSync(path.join(os.tmpdir(), 'atalaya-imp-salida-'));
  try {
    execFileSync(process.execPath, [path.resolve('server/importar-mapa.mjs'), dir, sal, '--grupo', 'Grupo Alcor (ficticio)'], { stdio: 'pipe' });
    for (const f of ['lote.json', 'informe.json', 'informe.txt']) assert.equal(fs.statSync(path.join(sal, f)).mode & 0o777, 0o600, f);
    assert.equal(JSON.parse(fs.readFileSync(path.join(sal, 'lote.json'))).formato, 'atalaya-mapa-importacion');
  } finally { fs.rmSync(sal, { recursive: true, force: true }); }
});

test('plan: por identidad (CIF, nombre, fecha y protocolo), sin duplicar, sin borrar y conflictos conservados', () => {
  const { lote: { docs } } = convertir(dir);
  const ex = {
    'sociedades/sX': { id: 'sX', nombre: 'Otra forma de escribirla', cif: 'B-00000001', corto: 'Cartera', documentada: true, socios: [] },
    ['sociedades/' + OP]: { id: OP, nombre: 'Una sociedad distinta (ficticia)', cif: 'B99999999' },
    'escrituras/eA': { soc: 'sX', nombre: 'Constitución Cartera Alcor', fecha: '2010-01-15', protocolo: '100/2010', paginas: { total: 3, ok: [1, 2, 3] } },
    'escrituras/eB': { soc: 'zz', nombre: 'Otro nombre', fecha: '2015-06-01', protocolo: '2345', notario: 'notaria ficticia dos' },
    'config/lectura-1': { id: 'lectura-1', nombre: 'Constitución Comercial Alcor.pdf', estado: 'pendiente', fecha: '2018-03-03' },
    'config/lectura-2': { id: 'lectura-2', nombre: 'Algo que no está.pdf', estado: 'error' }
  };
  const P = planificar(ex, docs);
  const fila = (r) => P.filas.find((f) => f.ruta === r);
  // La cabecera se reconoce por su CIF aunque el nombre y el id sean otros; todo lo que la cita pasa a sX
  assert.equal(fila('sociedades/' + CAB).destino, 'sociedades/sX');
  assert.equal(fila('sociedades/' + CAB).estado, 'conflicto');
  assert.equal(P.escribir['sociedades/sX'], undefined, 'sin elegirla, se conserva la de la cuenta');
  assert.equal(P.escribir['actas/a1'].soc, 'sX');
  assert.deepEqual(P.escribir['tributaria/t1'].socs.slice(0, 1), ['sX']);
  // Mismo identificador, otra sociedad: entra con un id nuevo y las referencias la siguen
  assert.equal(fila('sociedades/' + OP).destino, `sociedades/${OP}-imp`);
  assert.equal(P.escribir['riesgos/r1'].soc, `${OP}-imp`);
  assert.ok(P.escribir[`cuentas/${OP}-imp_2024`], 'la cuenta anual sigue a su sociedad');
  // Escrituras: e1 por sociedad y nombre (conserva las páginas), e2 por fecha y protocolo, e3 coincide con una lectura pendiente
  assert.equal(fila('escrituras/e1').destino, 'escrituras/eA');
  assert.equal(fila('escrituras/e2').destino, 'escrituras/eB', 'mismo protocolo escrito como «2.345/2015» y como «2345», misma fecha');
  assert.equal(P.escribir['riesgos/r1'].ev.esc, 'eB', 'la evidencia sigue a su escritura en la cuenta');
  assert.equal(fila('escrituras/e3').estado, 'nuevo');
  assert.equal(fila('escrituras/e3').lectura.id, 'lectura-1');
  assert.deepEqual(P.escrituras.coincidenEscritura, 2); assert.equal(P.escrituras.coincidenLectura, 1); assert.equal(P.escrituras.lecturasSinCoincidir, 1);
  // Nunca se borra ni se toca la cola de lectura
  assert.ok(Object.values(P.escribir).every((v) => v && typeof v === 'object'));
  assert.ok(!Object.keys(P.escribir).some((k) => k.startsWith('config/lectura-')));
  // Eligiendo la versión importada se sustituyen sus campos y se conservan los que solo tiene la cuenta
  const P2 = planificar(ex, docs, { usar: ['escrituras/e1', 'sociedades/' + CAB] });
  assert.deepEqual(P2.escribir['escrituras/eA'].paginas, { total: 3, ok: [1, 2, 3] });
  assert.equal(P2.escribir['escrituras/eA'].drive, 'drive-ficticio-e1');
  assert.equal(P2.escribir['sociedades/sX'].nombre, 'Cartera Alcor (ficticia), S.L.');
  // Lo mismo otra vez sobre lo ya importado: nada nuevo
  const tras = Object.assign({}, ex, P.escribir), P3 = planificar(tras, docs);
  assert.equal(P3.resumen.nuevo, 0, 'una segunda importación no duplica nada');
  assert.equal(resumenMapa(tras).sociedades, 4, 'las dos de la cuenta, la que entra con id nuevo y la nueva: sin duplicar la cabecera');
  assert.notEqual(huellaEmpresa(ex), huellaEmpresa(tras));
});

test('plan: el lote no puede borrar ni tocar lo reservado', () => {
  assert.throws(() => planificar({}, { 'sociedades/a': null }), /no se pueden importar/);
  assert.throws(() => planificar({}, { 'config/carpeta': { tipo: 'drive' } }), /lo gestiona cada cuenta/);
  assert.throws(() => planificar({}, { 'config/lectura-x': { estado: 'aplicada' } }), /lo gestiona cada cuenta/);
  assert.throws(() => planificar({}, { 'paginas/e1_1': { img: 'x' } }), /no se pueden importar/);
  assert.throws(() => planificar({}, { 'sociedades/../x': { a: 1 } }), /no se pueden importar/);
  assert.throws(() => planificar({}, {}), /vacío/);
});

test('plan: el número de protocolo con otra fecha no une escrituras distintas', () => {
  const ex = { 'escrituras/x': { soc: 'a', nombre: 'Una', fecha: '2015-06-02', protocolo: '2345' } };
  const P = planificar(ex, { 'escrituras/y': { soc: 'b', nombre: 'Otra', fecha: '2015-06-01', protocolo: '2.345/2015' } });
  assert.equal(P.filas[0].estado, 'nuevo'); assert.equal(P.filas[0].destino, 'escrituras/y');
});
