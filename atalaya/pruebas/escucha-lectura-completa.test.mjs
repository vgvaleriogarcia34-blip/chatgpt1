// Atalaya · pruebas · la lectura en profundidad de la escucha lee la conversación entera, por partes (sin navegador)
// Servidor, clave propia y visor: ninguna vía recorta el final; cada parte es una consulta normal; la unión no repite; si una
// parte falla no se guarda una lectura a medias. Conversaciones inventadas; IA simulada. Uso: node --test pruebas/escucha-lectura-completa.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargar, json, conversacion, confirmada, escucha } from './util/intervencion-aislada.mjs';

/* ---------- 2) La lectura en profundidad lee la conversación entera, por partes ---------- */
const CORTA = [['Elena Prueba', '¿Cómo cobran a sus clientes?'], ['Julián Ficticio', 'Cobramos a noventa días y pagamos a treinta, la caja no llega a final de mes.'], ['Elena Prueba', '¿Quién decide las compras grandes?'], ['Julián Ficticio', 'Las compras grandes las decido yo, nadie más sabe hacerlo.']];
const CENT_FINAL = 'ACUERDO-FINAL-CENTINELA';
// Más de 300.000 caracteres: muchos turnos; al final, el acuerdo de la empresa con su centinela
function larga() {
  const t = [];
  for (let i = 0; i < 1400; i++) {
    t.push(['Elena Prueba', `¿Qué pasó en la semana ${i + 1} con los pedidos y con los cobros de los clientes de la zona norte?`]);
    t.push(['Julián Ficticio', `En la semana ${i + 1} servimos los pedidos con retraso porque el encargado estaba en la obra y nadie más sabía preparar las rutas de reparto de la mañana.`]);
  }
  t.push(['Elena Prueba', '¿Qué acordamos para la próxima sesión?']);
  t.push(['Julián Ficticio', `Acordamos que el encargado escribe el método de las rutas antes del día 15 ${CENT_FINAL}.`]);
  return conversacion(t);
}
// Respuesta simulada de una parte: un síntoma con la última línea EMPRESA de la parte (y la primera, para ver la unión sin repetir)
function respuestaParte(prompt) {
  const lin = [...prompt.matchAll(/^EMPRESA \([^)]*\): (.+)$/gm)].map((m) => m[1]);
  const ult = lin[lin.length - 1] || '', pri = lin[0] || '';
  return { resumen: 'Parte leída.', cita_clave: pri, sintomas: [{ t: 'Síntoma de la parte', cita: ult, area: 'ope', patron: 'metodo', gravedad: 3 }, { t: 'Síntoma del principio de la parte', cita: pri, area: 'ope', patron: 'metodo', gravedad: 3 }], resignificaciones: [], causas: [{ t: 'Sin método escrito', explica: ['Síntoma de la parte'], prioridad: 2 }], constantes: { tension: 3 }, alertas: [], preguntas_pendientes: [] };
}
const viaDe = {
  server: () => { const env = []; return { env, extra: { Atalaya: { ia: { asegurar: async () => 'server' }, platform: { api: async (ruta, o) => { const b = JSON.parse(o.body); env.push(b.texto); return { datos: respuestaParte(b.texto) }; } } } } }; },
  clave: () => { const env = []; return { env, extra: { Atalaya: { ia: { asegurar: async () => 'clave', json: async (p) => { env.push(p); return respuestaParte(p); } } } } }; },
  visor: () => { const env = []; return { env, extra: { Atalaya: { docs: { aiAvailable: async () => 'sample' } }, claude: { use: async () => ({ json: async (p) => { env.push(p); return respuestaParte(p); } }) } } }; }
};
for (const via of Object.keys(viaDe)) {
  test(`2 · lectura en profundidad (${via}): la conversación entera llega a la IA por partes y el final no se pierde`, async () => {
    const { env, extra } = viaDe[via]();
    const { E } = escucha(extra);
    const tr = confirmada(E, larga(), { id: 'larga' });
    const texto = E.textoConRoles(tr);
    assert.ok(texto.length > 300000, 'la conversación de prueba debe pasar de 300.000 caracteres');
    const avisos = [];
    const r = json(await E.conIA(texto, 'Empresa de prueba.', { progreso: (i, n) => avisos.push([i, n]) }));
    assert.ok(env.some((x) => x.includes(CENT_FINAL)), 'el acuerdo del final debe llegar a la IA');
    assert.ok(env.length >= 4, 'debe leerse en varias partes: ' + env.length);
    const tope = via === 'server' ? 200000 : 110000;
    assert.ok(env.every((x) => x.length <= tope), 'cada parte cabe en una consulta normal');
    // Cada turno llega entero en alguna parte (nada se queda sin leer)
    const lineas = texto.split('\n');
    assert.ok(lineas.every((l) => env.some((x) => x.includes(l))), 'ningún turno se queda sin leer');
    assert.deepEqual(avisos.map((a) => a[0]), env.map((x, i) => i + 1), 'avisa de la parte que lee');
    assert.ok(avisos.every((a) => a[1] === env.length));
    // Unión: los síntomas de todas las partes, sin repetir los de las líneas compartidas; la causa una vez con lo que explica
    const f = json(E.filtrarIA(r, tr));
    assert.ok(f.sintomas.some((s) => s.cita.includes(CENT_FINAL)), 'el síntoma del final queda en la lectura');
    const citas = f.sintomas.map((s) => s.cita); assert.equal(new Set(citas).size, citas.length, 'sin síntomas repetidos');
    assert.equal(f.causas.filter((c) => c.t === 'Sin método escrito').length, 1, 'la misma causa de varias partes se une');
    assert.ok(f.sintomas.every((s) => Number.isInteger(s.turno)), 'cada síntoma con su turno');
    assert.equal(r.lectura && r.lectura.partes, env.length, 'la lectura guarda en cuántas partes se hizo');
    assert.ok(r.lectura.completa, 'y que está completa');
  });
}

test('2 · si una parte falla no se guarda una lectura a medias', async () => {
  let n = 0;
  const { E } = escucha({ Atalaya: { ia: { asegurar: async () => 'clave', json: async (p) => { n++; if (n === 2) throw new Error('Límite de consultas de prueba'); return respuestaParte(p); } } } });
  const tr = confirmada(E, larga(), { id: 'larga' });
  await assert.rejects(E.conIA(E.textoConRoles(tr), ''), /parte 2 de \d+/);
});

test('2 · una conversación corta se lee en una sola consulta, como antes', async () => {
  const { env, extra } = viaDe.clave();
  const { E } = escucha(extra);
  const tr = confirmada(E, conversacion(CORTA), { id: 'corta' });
  const r = await E.conIA(E.textoConRoles(tr), '');
  assert.equal(env.length, 1);
  assert.ok(!/parte 1 de/i.test(env[0]), 'sin aviso de partes cuando cabe entera');
  assert.equal(r.lectura.partes, 1);
});

/* ---------- Servidor: /api/escucha no recorta en silencio ---------- */
test('2 · servidor: /api/escucha lee entero lo que recibe o lo rechaza con un aviso, nunca recorta el final en silencio', async () => {
  const { arrancarServidor, cliente } = await import('./util/servidor.mjs');
  const S = await arrancarServidor();
  try {
    const c = cliente(S.url); assert.equal((await c.alta('escucha-larga@example.com', 'consultora')).status, 200);
    const linea = 'EMPRESA (Julián Ficticio): Servimos los pedidos con retraso porque nadie más sabe preparar las rutas de reparto.\n';
    const llega = () => S.ia.peticiones.some((x) => JSON.stringify(x.messages || '').includes(CENT_FINAL));
    // Una parte normal (por debajo del tope por consulta): llega entera, con el final
    const parte = linea.repeat(1500) + `EMPRESA (Julián Ficticio): Acordamos el método de las rutas ${CENT_FINAL}.`;
    const r1 = await c.api('/escucha', 'POST', { texto: parte, instrucciones: 'Transcripción de la primera sesión de diagnóstico de prueba.', forma: '{}' });
    assert.equal(r1.status, 200); assert.ok(llega(), 'la parte debe llegar entera a la IA');
    // Más de 200.000 caracteres en una sola consulta: antes se cortaba el final sin avisar
    const n0 = S.ia.peticiones.length;
    const larga = linea.repeat(2200) + `EMPRESA (Julián Ficticio): Acordamos la segunda revisión ${CENT_FINAL}-2.`;
    const r2 = await c.api('/escucha', 'POST', { texto: larga, instrucciones: 'Transcripción de la primera sesión de diagnóstico de prueba.', forma: '{}' });
    const nuevas = S.ia.peticiones.slice(n0);
    assert.ok(r2.status === 413 || nuevas.some((x) => JSON.stringify(x.messages || '').includes(CENT_FINAL + '-2')), `no puede recortar el final en silencio (estado ${r2.status}, ${nuevas.length} consulta(s) a la IA sin el final)`);
    if (r2.status === 413) { assert.equal(nuevas.length, 0, 'sin consulta a la IA'); assert.match(r2.body.error || '', /por partes/); }
  } finally { await S.parar(); }
});

test('2 · un turno que no cabe en una parte se parte por frases, con su papel delante, sin perder el final', async () => {
  const { env, extra } = viaDe.clave();
  const { E } = escucha(extra);
  const frase = 'Servimos los pedidos con retraso porque el encargado estaba en la obra y nadie más sabía preparar las rutas. ';
  const largo = conversacion([['Elena Prueba', '¿Qué pasa con los pedidos de la zona norte?'], ['Julián Ficticio', frase.repeat(2000) + `Acordamos escribir el método antes del día 15 ${CENT_FINAL}.`]]);
  const tr = confirmada(E, largo, { id: 'monologo' });
  const partes = E.partirConversacion(E.textoConRoles(tr));
  assert.ok(partes.length >= 3, 'debe partirse: ' + partes.length);
  assert.ok(partes.every((p) => p.texto.length <= E.PARTE_MAX), 'cada parte cabe');
  assert.ok(partes.every((p) => p.texto.split('\n').every((l) => /^(EMPRESA|CONSULTOR|OTRO) \(/.test(l))), 'cada trozo lleva su papel');
  await E.conIA(E.textoConRoles(tr), '');
  assert.ok(env.some((x) => x.includes(CENT_FINAL)), 'el final del turno llega a la IA');
  assert.equal(env.length, partes.length, 'una consulta por parte');
});
