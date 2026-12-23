// Atalaya · pruebas del servidor: parada ordenada (SIGTERM en cada despliegue o reinicio del contenedor)
// Antes, el servidor salía en el acto: una lectura con IA o una escritura del mapa en curso se cortaba sin respuesta y el
// navegador decía «Failed to fetch». Ahora termina lo que está en curso (hasta APAGADO_MS), guarda y sale.
// Uso: node --test pruebas/servidor-apagado.test.mjs
// La cuenta es del plan Mapa societario (Profesional ya no incluye el mapa).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrancarServidor, cliente } from './util/servidor.mjs';
import { arrancarIAEscrituras } from './util/escrituras-ficticias.mjs';

async function preparar(espera, extra) {
  const IA = await arrancarIAEscrituras({ __espera: espera });
  const S = await arrancarServidor(Object.assign({ ANTHROPIC_BASE_URL: IA.url }, extra || {}));
  const c = cliente(S.url);
  assert.equal((await c.alta('apagado-' + Math.random().toString(36).slice(2, 8) + '@example.com', 'mapa')).status, 200);
  return { IA, S, c };
}

test('SIGTERM con una consulta de IA en curso: la consulta termina con su respuesta y lo escrito se conserva', async () => {
  const { IA, S, c } = await preparar(2500);
  try {
    assert.equal((await c.api('/mapa/principal/d/notas/antes', 'PUT', { v: { texto: 'escrito antes de parar' } })).status, 200);
    const t0 = Date.now();
    const enCurso = c.api('/mapa/principal/ia', 'POST', { prompt: 'Pregunta de prueba' }).catch((e) => ({ status: 'sin respuesta', error: String(e && e.cause ? e.cause.code || e.cause.message : e) }));
    await new Promise((r) => setTimeout(r, 700));
    process.kill(S.pid(), 'SIGTERM');
    const r = await enCurso;
    assert.equal(r.status, 200, 'la consulta en curso se ha cortado: ' + JSON.stringify(r));
    assert.match(r.body.text, /Respuesta de prueba/);
    assert.equal(await S.esperarSalida(), 0, 'el servidor debe salir bien');
    assert.ok(Date.now() - t0 < 8000, 'el servidor no debe esperar más de lo necesario');
    // Tras arrancar otra vez, lo escrito sigue ahí
    await S.reiniciar();
    // La cookie de sesión sigue valiendo tras el reinicio
    const v = await c.api('/mapa/principal/d/notas/antes');
    assert.equal(v.status, 200); assert.equal(v.body.v.texto, 'escrito antes de parar');
  } finally { await S.parar(); await IA.cerrar(); }
});

test('SIGTERM: no se queda esperando para siempre a una petición que no termina (APAGADO_MS)', async () => {
  const { IA, S, c } = await preparar(6000, { APAGADO_MS: '1500' });
  try {
    const enCurso = c.api('/mapa/principal/ia', 'POST', { prompt: 'Pregunta lenta de prueba' }).catch(() => ({ status: 'cortada' }));
    await new Promise((r) => setTimeout(r, 500));
    const t0 = Date.now();
    process.kill(S.pid(), 'SIGTERM');
    assert.equal(await S.esperarSalida(), 0);
    const dt = Date.now() - t0;
    assert.ok(dt >= 1200 && dt < 6000, 'tiempo de parada: ' + dt + ' ms');
    assert.equal((await enCurso).status, 'cortada');
  } finally { await S.parar(); await IA.cerrar(); }
});
