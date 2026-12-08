// Atalaya · pruebas · quién es quién en la escucha de la auditoría integral (sin navegador)
// Carga js/intervencion/datos.js y escucha.js en un contexto aislado y comprueba que lo que dice el consultor nunca se
// audita: la frase centinela de sus turnos no puede aparecer en huecos, síntomas, resignificaciones ni en la lectura de
// Claude ya filtrada. Las conversaciones son inventadas. Uso: node --test pruebas/escucha-roles.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/intervencion/datos.js', 'js/intervencion/escucha.js']) vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx, { filename: f });
const E = ctx.Atalaya.intervEscucha;

export const CENTINELA = 'FRASE-CONSULTOR-CENTINELA';
// Frases del consultor que, si se auditaran, saldrían como huecos (todo pasa por mí, no tengo tiempo, la gente no se implica…)
const C1 = `Yo lo llevo todo en la cabeza y todo pasa por mí, no tengo tiempo para nada ${CENTINELA}.`;
const C2 = `La gente no se implica y siempre acabo haciéndolo yo, cada uno lo hace a su manera ${CENTINELA}.`;
// Frase de la empresa que sí debe salir (control positivo)
const EMP = 'El stock lo pedimos cuando se ve que va faltando y nadie sabe cuánto tenemos parado EMPRESA-CENTINELA.';

// El consultor habla más que nadie y no se ha puesto su nombre en la sesión
const MUCHO = `Speaker 1: Buenos días. ¿Qué tendría que pasar en esta hora para que diga que ha merecido la pena? Le cuento cómo trabajamos: ${C1} Es lo que oigo en muchas empresas parecidas a la suya y por eso le pregunto.
Speaker 2: Pues salir sabiendo por dónde empezar con la caja.
Speaker 1: ¿Cómo sabe si este mes ha ganado dinero? Se lo pregunto porque en otras empresas me dicen: ${C2} Y eso al final se nota en los números de todos los meses.
Speaker 2: ${EMP}
Speaker 1: ¿Y quién decide los precios de las ofertas que salen cada semana para los clientes grandes de la zona?
Speaker 2: Los precios los hago yo con la hoja de siempre.
Speaker 1: ¿Qué pasa en el taller cuando usted no está durante dos semanas seguidas por vacaciones o por un viaje?
Speaker 2: Se para bastante, la verdad.`;

// Los arrays del contexto aislado son de otro «realm»: se comparan por su JSON
const iguales = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const sinCentinela = (x, donde) => assert.ok(!JSON.stringify(x).includes(CENTINELA), `la frase del consultor aparece en ${donde}`);

test('el consultor habla más y no hay nombre: se le reconoce por sus preguntas y no se audita lo que dice', () => {
  const t = E.nuevaTranscripcion(MUCHO, { consultores: [] });
  assert.equal(t.hablantes[0].n, 'Speaker 1', 'el consultor es quien más habla en la prueba');
  assert.equal(t.roles['Speaker 1'], 'consultor');
  assert.equal(t.roles['Speaker 2'], 'empresa');
  assert.equal(t.rolesConfianza, 'alta');
  assert.equal(t.rolesConfirmados, false, 'la detección solo propone');
  iguales(t.clientes, ['Speaker 2']);
  const an = t.analisis;
  sinCentinela(an.huecos, 'los huecos'); sinCentinela(an.sugeridos, 'los síntomas sugeridos'); sinCentinela(an.resig, 'las resignificaciones'); sinCentinela(an.lenguaje, 'cómo habla');
  assert.ok(JSON.stringify(an.sugeridos).includes('EMPRESA-CENTINELA'), 'falta el síntoma de la empresa (control positivo)');
});

test('el mismo caso con el nombre del consultor en la cuenta: «Speaker 1 / Speaker 2» sin nombre sigue funcionando', () => {
  const t = E.nuevaTranscripcion(MUCHO, { consultores: ['Persona de prueba'] });
  assert.equal(t.roles['Speaker 1'], 'consultor');
  sinCentinela(t.analisis.sugeridos, 'los síntomas sugeridos');
});

test('preguntas repartidas sin nombre: no se audita nada hasta confirmar', () => {
  const txt = `Speaker 1: ¿Usted cree que vamos bien? ${C1}
Speaker 2: ¿Y usted qué opina? ${EMP}
Speaker 1: No lo sé, ¿lo vemos?
Speaker 2: ¿Por qué no?`;
  const t = E.nuevaTranscripcion(txt, { consultores: [] });
  assert.notEqual(t.rolesConfianza, 'alta');
  assert.equal(t.analisis, null, 'no debe haber análisis sin confirmar');
  iguales(t.clientes, []);
  assert.equal(E.auditable(t), false);
  // Al confirmar (lo hace el consultor en la pantalla) ya se analiza solo la empresa
  t.roles = { 'Speaker 1': 'consultor', 'Speaker 2': 'empresa' }; t.rolesConfirmados = true; E.reanalizar(t);
  sinCentinela(t.analisis, 'el análisis tras confirmar');
  assert.ok(JSON.stringify(t.analisis.sugeridos).includes('EMPRESA-CENTINELA'));
});

test('texto sin hablantes: «Sin identificar», sin análisis y sin auditar aunque se confirme', () => {
  const t = E.nuevaTranscripcion(`Buenos días, ${C1}\n${EMP}\nOtra línea más de la conversación sin nombre.`, { consultores: ['Ana Prueba'] });
  assert.equal(t.hablantes.length, 1); assert.equal(t.hablantes[0].n, E.SIN);
  assert.equal(E.sinEtiquetas(t), true); assert.equal(t.rolesConfianza, 'sin');
  assert.equal(t.analisis, null);
  t.roles[E.SIN] = 'empresa'; t.rolesConfirmados = true; E.reanalizar(t);
  assert.equal(t.analisis, null, 'un bloque sin hablantes no se audita nunca');
});

test('dos consultores (con nombre en la sesión y en el equipo) y dos personas de la empresa', () => {
  const txt = `Elena Prueba: Buenos días, gracias por recibirnos. ${C1}
Julián Ribera: Buenos días. ${EMP}
Marcos Ficticio: ¿Y cómo se reparten las compras? ${C2}
Lucía Ribera: Las compras grandes las decide mi padre y nadie más se atreve a firmar un pedido grande.
Elena Prueba: ¿Hay alguna cifra escrita para decidir cuándo pedir?
Julián Ribera: No, se pide a ojo cuando alguien lo ve y siempre acabamos con prisas.`;
  const t = E.nuevaTranscripcion(txt, { consultores: E.listaNombres('Elena Prueba', 'Marcos Ficticio, Otra Persona') });
  assert.equal(t.roles['Elena Prueba'], 'consultor'); assert.equal(t.roles['Marcos Ficticio'], 'consultor');
  assert.equal(t.roles['Julián Ribera'], 'empresa'); assert.equal(t.roles['Lucía Ribera'], 'empresa');
  assert.equal(t.rolesConfianza, 'alta');
  sinCentinela(t.analisis, 'el análisis con dos consultores');
});

test('dos consultores sin nombre: los dos llevan la conversación con preguntas', () => {
  const txt = `Speaker 1: ¿Qué quiere conseguir este año? ${C1}
Speaker 3: Quiero que la empresa funcione sin que yo esté encima de todo.
Speaker 2: ¿Y cuánto stock tienen parado ahora mismo? ${C2}
Speaker 3: ${EMP}
Speaker 1: ¿Quién decide los precios?
Speaker 3: Los precios los decido yo, siempre ha sido así en la empresa.
Speaker 2: ¿Tienen las cifras de cada mes?
Speaker 3: No, las tenemos al cierre del trimestre cuando llega la gestoría.`;
  const t = E.nuevaTranscripcion(txt, { consultores: [] });
  assert.equal(t.roles['Speaker 1'], 'consultor'); assert.equal(t.roles['Speaker 2'], 'consultor'); assert.equal(t.roles['Speaker 3'], 'empresa');
  sinCentinela(t.analisis, 'el análisis con dos consultores sin nombre');
});

test('un nombre de pila compartido no decide: no se toma a la empresa por el consultor', () => {
  const txt = `Elena: ¿Cómo va la caja este mes?
Elena Martín: Justa, como siempre, la póliza la tenemos dispuesta casi todo el año.`;
  const t = E.nuevaTranscripcion(txt, { consultores: ['Elena Ríos'] });
  assert.notEqual(t.roles['Elena Martín'], 'consultor');
});

test('«Nota: …», «Objetivo: …» y «Pues mira: …» dentro de un turno no son otra voz', () => {
  const txt = `Consultora: ¿Qué quiere conseguir?
Ramón Prueba: Quiero ordenar la empresa.
Nota: lo dijo mirando a su hijo, con la voz baja.
Objetivo: dejarla ordenada en dos años.
Pues mira: el stock lo pedimos cuando se ve que va faltando.
[00:12] Consultora: ¿Y el taller?
00:01:02
Ramón Prueba: Se para si no estoy.`;
  const p = E.parse(txt);
  iguales(p.hablantes.map((h) => h.n).sort(), ['Consultora', 'Ramón Prueba']);
  const t = p.turnos.find((x) => x.h === 'Ramón Prueba');
  assert.ok(/Nota: lo dijo/.test(t.t) && /Objetivo: dejarla/.test(t.t) && /Pues mira: el stock/.test(t.t), 'la nota debe seguir en el turno de Ramón');
  const d = E.detectarRoles(p, []);
  assert.equal(d.roles.Consultora, 'consultor'); assert.equal(d.confianza, 'alta');
});

test('formatos de siempre: «Speaker 1 00:01:02», SRT/VTT con <v Nombre> y «[00:01] Nombre: texto»', () => {
  const a = E.parse('Speaker 1 00:00:01\nHola, ¿qué tal?\nSpeaker 2 00:00:04\nBien, con mucho lío en el taller.');
  iguales(a.turnos.map((x) => x.h), ['Speaker 1', 'Speaker 2']);
  const v = E.parse('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v Ana Prueba>Buenos días</v>\n\n00:00:03.000 --> 00:00:05.000\n<v Luis Prueba>Hola, pase</v>');
  iguales(v.turnos.map((x) => x.h), ['Ana Prueba', 'Luis Prueba']);
  const b = E.parse('[00:01] Ana Prueba: Buenos días\n[00:03] Luis Prueba: Hola');
  iguales(b.turnos.map((x) => x.h), ['Ana Prueba', 'Luis Prueba']);
});

test('la lectura de Claude se queda solo con lo dicho por la empresa', () => {
  const t = E.nuevaTranscripcion(MUCHO, { consultores: [] });
  const texto = E.textoConRoles(t);
  assert.ok(/^CONSULTOR \(Speaker 1\): /m.test(texto) && /^EMPRESA \(Speaker 2\): /m.test(texto));
  t.nombres = { 'Speaker 2': { n: 'Julián Ribera', puesto: 'gerente' } };
  assert.ok(E.textoConRoles(t).includes('EMPRESA (Julián Ribera · gerente): '));
  const ia = { resumen: 'Resumen de prueba', cita_clave: C1, sintomas: [{ t: 'Del consultor', cita: C2, area: 'gob' }, { t: 'De la empresa', cita: EMP, area: 'ope' }], resignificaciones: [{ dice: C1, quiere: 'x', pregunta: 'y' }, { dice: 'El stock lo pedimos cuando se ve que va faltando', quiere: 'x', pregunta: 'y' }], causas: [{ t: 'Causa', explica: ['Del consultor', 'De la empresa'] }] };
  const f = E.filtrarIA(ia, t);
  sinCentinela([f.sintomas, f.resignificaciones, f.cita_clave, f.causas], 'la lectura de Claude filtrada');
  assert.equal(f.sintomas.length, 1); assert.equal(f.resignificaciones.length, 1); assert.equal(f.cita_clave, ''); assert.equal(f.descartadas, 3);
  iguales(f.causas[0].explica, ['De la empresa']);
  assert.equal(ia.sintomas.length, 2, 'lo guardado no se toca');
});

test('las auditorías guardadas antes de los papeles siguen igual (sin tr.roles)', () => {
  const t = { turnos: [{ h: 'A', t: 'uno' }, { h: 'B', t: 'dos' }], hablantes: [{ n: 'A', palabras: 1 }, { n: 'B', palabras: 1 }], clientes: ['A'] };
  iguales([...E.empresaDe(t)], ['A']);
  assert.equal(E.rolesOk(t), false);
  assert.equal(E.rolesOk(Object.assign({}, t, { clientesManual: true })), true);
  iguales([...E.empresaDe(Object.assign({}, t, { clientes: [] }))], [], 'sin clientes ya no se toma a quien más habla');
});
