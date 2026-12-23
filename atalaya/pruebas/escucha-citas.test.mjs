// Atalaya · pruebas · una cita solo vale si el pasaje entero está en la transcripción (sin navegador)
// Sin distinguir mayúsculas, tildes, espacios ni puntuación; los «…» separan trozos que deben aparecer en orden en el mismo turno
// (o en turnos seguidos de la misma voz); las cifras, exactas; y en un turno de quien se le atribuye (la empresa). Lo que no se
// verifica queda marcado «cita no verificada». Conversaciones inventadas. Uso: node --test pruebas/escucha-citas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargar, json, conversacion, confirmada, escucha } from './util/intervencion-aislada.mjs';

/* ---------- 3) La cita entera, con sus cifras, del hablante al que se atribuye ---------- */
const TR3 = [
  ['Elena Prueba', '¿Cuánto factura la empresa y cómo va el margen?'],
  ['Julián Ficticio', 'Facturamos 1.200.000 euros al año, pero el margen se nos va en los portes y en los descuentos que damos a los clientes grandes.'],
  ['Elena Prueba', 'Entiendo. Y si mañana se le marcha el encargado, ¿qué pasa? Yo diría que unos 300.000 euros se pierden en devoluciones.'],
  ['Julián Ficticio', 'Pues que se para el taller, porque todo pasa por él y por mí.'],
  ['Elena Prueba', 'Ya.'],
  ['Julián Ficticio', 'Y los pedidos grandes los firmo yo, nadie más se atreve a firmarlos.'],
  ['Elena Prueba', '¿Cuántas cajas salen al mes del almacén?'],
  ['Julián Ficticio', 'Salen unas 150 cajas al mes, más o menos, según la temporada que tengamos.']
];
test('3 · cita: el pasaje entero con sus cifras exactas, en un turno de la empresa, y se guarda su posición', () => {
  const { E } = escucha();
  const tr = confirmada(E, conversacion(TR3), { id: 't3' });
  const deEmpresa = (c) => E.citaDeEmpresa(c, [tr]);
  // Controles positivos: mayúsculas, tildes, espacios y puntuación no cuentan; los puntos suspensivos separan trozos en orden
  assert.ok(deEmpresa('facturamos 1.200.000 euros al ano, pero el margen se nos va en los portes'), 'la cita literal sin tildes debe valer');
  assert.ok(deEmpresa('Facturamos 1.200.000 euros al año… los descuentos que damos a los clientes grandes'), 'los trozos separados por «…» en orden deben valer');
  // Defectos
  assert.ok(!deEmpresa('Facturamos 1.200.000 euros al año, pero el margen se nos va en los portes y además perdemos 300.000 euros en devoluciones'), 'una cifra añadida al final no puede pasar el filtro');
  assert.ok(!deEmpresa('Facturamos 1.200.000 euros al año, pero el margen se nos va en los portes. Yo diría que unos 300.000 euros se pierden en devoluciones'), 'lo que dijo el consultor no puede colarse en la cita de la empresa');
  assert.ok(!deEmpresa('Salen unas 50 cajas al mes, más o menos, según la temporada que tengamos'), '50 no es 150: las cifras deben coincidir exactamente');
  assert.ok(!deEmpresa('Facturamos 2.200.000 euros al año, pero el margen se nos va en los portes'), 'otra cifra en la misma frase no vale');
  assert.ok(!deEmpresa('los descuentos que damos a los clientes grandes… Facturamos 1.200.000 euros al año'), 'los trozos deben aparecer en su orden');
  assert.ok(deEmpresa('se para el taller, porque todo pasa por él y por mí. Y los pedidos grandes los firmo yo'), 'la empresa sigue hablando tras un «Ya.» del consultor: vale en turnos seguidos de la misma voz');
  // Posición: el turno donde empieza la cita
  const v = E.verificarCita('Y los pedidos grandes los firmo yo, nadie más se atreve a firmarlos', tr, (x) => E.empresaDe(tr).has(x.h));
  assert.ok(v && v.j === 5, 'debe devolver el turno de la cita: ' + JSON.stringify(v));
});

test('3 · la lectura de Claude marca «cita no verificada» lo que no está tal cual y guarda el turno de lo que sí', () => {
  const { E } = escucha();
  const tr = confirmada(E, conversacion(TR3), { id: 't3' });
  const r = E.filtrarIA({
    resumen: 'Prueba.', cita_clave: 'Facturamos 1.200.000 euros al año, pero el margen se nos va en los portes y además perdemos 300.000 euros en devoluciones',
    sintomas: [
      { t: 'Margen que se pierde', cita: 'Facturamos 1.200.000 euros al año, pero el margen se nos va en los portes y además perdemos 300.000 euros en devoluciones', area: 'fin', patron: 'dato', gravedad: 4 },
      { t: 'Todo pasa por él', cita: 'Pues que se para el taller, porque todo pasa por él y por mí', area: 'per', patron: 'responsable', gravedad: 4 },
      { t: 'Pérdidas en devoluciones', cita: 'Yo diría que unos 300.000 euros se pierden en devoluciones', area: 'fin', patron: 'dato', gravedad: 3 }
    ],
    resignificaciones: [{ dice: 'Salen unas 50 cajas al mes, más o menos', quiere: 'x', pregunta: '¿x?' }],
    causas: [{ t: 'Causa', explica: ['Margen que se pierde', 'Todo pasa por él'], prioridad: 1 }]
  }, tr);
  const o = json(r);
  assert.equal(o.cita_clave, '', 'la cita clave con una cifra añadida no se usa');
  assert.deepEqual(o.sintomas.map((s) => s.t), ['Todo pasa por él']);
  assert.equal(o.sintomas[0].turno, 3, 'el síntoma guarda el turno de su cita');
  assert.equal(o.resignificaciones.length, 0);
  assert.ok(Array.isArray(o.noVerificadas) && o.noVerificadas.length === 4, 'las cuatro citas rechazadas quedan a la vista: ' + JSON.stringify(o.noVerificadas));
  assert.ok(o.noVerificadas.every((x) => x.estado === 'cita no verificada'), 'cada una marcada «cita no verificada»');
  assert.equal(o.noVerificadas.filter((x) => x.cita).length, 3, 'las que no son del consultor se enseñan tal cual');
  const delConsultor = o.noVerificadas.find((x) => x.t === 'Pérdidas en devoluciones');
  assert.ok(delConsultor && !delConsultor.cita && /no es de la empresa/.test(delConsultor.motivo), 'lo que dijo el consultor no se copia ni en la lista de no verificadas');
  assert.equal(o.descartadas, 4);
  assert.deepEqual(o.causas[0].explica, ['Todo pasa por él'], 'la causa ya no se apoya en el síntoma rechazado');
});

test('3 · una frase guardada recortada a 300 caracteres (a mitad de palabra) sigue encontrando su turno', () => {
  const { E } = escucha();
  const larga = 'Lo que queremos de verdad es que la empresa funcione sin que yo tenga que estar encima de cada pedido, que el encargado sepa preparar las rutas, que los comerciales sepan qué precio pueden dar sin llamarme, que la administración cierre el mes antes del día diez y que podamos saber cada lunes cuánto dinero vamos a tener en el banco dentro de tres meses sin tener que preguntar a la gestoría.';
  const tr = confirmada(E, conversacion([['Elena Prueba', '¿Qué objetivo tiene para este año?'], ['Julián Ficticio', larga], ['Elena Prueba', '¿Y cómo lo mediría?'], ['Julián Ficticio', 'Con lo que cobramos cada mes y lo que tardamos en cobrar.']]), { id: 't300' });
  // La aplicación guarda hasta 300 caracteres de la frase (integral.js); aquí el corte cae a mitad de «dinero»
  const cortada = larga.slice(0, 302); assert.ok(/\S$/.test(cortada) && !/\s/.test(larga[302]), 'la prueba corta a mitad de palabra');
  const d = E.dondeCita(cortada, [tr]);
  assert.ok(d && d.empresa && d.j === 1, 'debe encontrarse en el turno de la empresa: ' + JSON.stringify(d && { j: d.j, empresa: d.empresa }));
  assert.ok(!E.citaDeEmpresa(larga.slice(0, 120) + ' y además 40.000 euros', [tr]), 'la tolerancia es solo para la palabra cortada del final de una frase de 300');
});

test('3 · decimales y unidades: «3 %» no es «3,5 %» y «5 %» no es «5 euros»', () => {
  const { E } = escucha();
  const tr = confirmada(E, conversacion([['Elena Prueba', '¿Cuánto han subido los precios?'], ['Julián Ficticio', 'Este año subimos un 3,5 % los precios y dejamos un 5 % de margen en la obra grande.'], ['Elena Prueba', '¿Y los portes?'], ['Julián Ficticio', 'Los portes nos cuestan 12 euros por palé y nadie lo revisa.']]), { id: 'dec' });
  assert.ok(E.citaDeEmpresa('subimos un 3,5 % los precios', [tr]), 'la cita con su decimal vale');
  assert.ok(E.citaDeEmpresa('subimos un 3,5 por ciento los precios', [tr]), '«%» y «por ciento» valen igual');
  assert.ok(!E.citaDeEmpresa('Este año subimos un 3 %', [tr]), '3 no es 3,5');
  assert.ok(!E.citaDeEmpresa('Este año subimos un 3', [tr]), '3 no es 3,5 (sin unidad)');
  assert.ok(!E.citaDeEmpresa('dejamos un 5 euros de margen en la obra grande', [tr]), 'un 5 % no es 5 euros');
  assert.ok(E.citaDeEmpresa('Los portes nos cuestan 12 € por palé', [tr]), '«€» y «euros» valen igual');
});

test('3 · filtrar otra vez una lectura ya guardada no pierde las citas no verificadas, y las candidatas a cita clave se verifican', () => {
  const { E } = escucha();
  const tr = confirmada(E, conversacion(TR3), { id: 't3' });
  const r1 = E.filtrarIA({ resumen: 'Prueba.', cita_clave: 'Yo diría que unos 300.000 euros se pierden en devoluciones', citas_clave: ['Facturamos 1.200.000 euros al año y 300.000 de beneficio', 'Pues que se para el taller, porque todo pasa por él y por mí'], sintomas: [{ t: 'Margen que se pierde', cita: 'Facturamos 1.200.000 euros al año y además 300.000 euros en devoluciones' }], resignificaciones: [], causas: [] }, tr);
  const guardada = json(r1), r2 = json(E.filtrarIA(guardada, tr));
  assert.equal(r2.noVerificadas.length, r1.noVerificadas.length, 'la segunda pasada (al pintar) conserva la lista');
  assert.equal(r2.descartadas, r1.descartadas);
  assert.equal(r1.cita_clave, 'Pues que se para el taller, porque todo pasa por él y por mí', 'la primera candidata verificada');
  assert.deepEqual(json(r1.citas_clave), [], 'las candidatas sin verificar no se guardan');
  assert.ok(!JSON.stringify(guardada).includes('Yo diría'), 'la cita del consultor no queda en la lectura guardada');
});
