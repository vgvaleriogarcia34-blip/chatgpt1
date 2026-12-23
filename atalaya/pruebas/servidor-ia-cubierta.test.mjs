// Atalaya · pruebas del servidor: IA cubierta por Atalaya y registro de costes de IA
// Una cuenta en prueba se para en su cuota diaria; con la IA cubierta (solo la administración la activa, con un tope en euros
// al mes obligatorio y nunca en la demostración) sigue sin gastar créditos y se para al llegar al tope; al desactivarla
// vuelven las cuotas. Cada llamada deja su uso real (tokens, caché, imágenes, función, cuenta, modelo) y su coste estimado
// con la tabla de precios del servidor; un modelo que no está en la tabla queda «sin precio». El registro sobrevive a un
// reinicio. Cuentas, sesiones y claves ficticias; la API de Anthropic es simulada.
// Uso: node --test pruebas/servidor-ia-cubierta.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { arrancarServidor, cliente, CLAVE_ADMIN, CLAVE_DEMO, CORREO_DEMO } from './util/servidor.mjs';

/* API simulada: cada respuesta declara un uso grande (1 millón de tokens de entrada) para llegar pronto al tope en euros.
   Si la pregunta lleva MODELO_RARO, responde con un modelo que no está en la tabla de precios. */
function iaCara() {
  const pedidas = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      let body = {}; try { body = JSON.parse(b || '{}'); } catch (e) { /* vacío */ }
      pedidas.push(body.model);
      const raro = /MODELO_RARO/.test(b), fechado = /MODELO_FECHADO/.test(b);
      const modelo = raro ? 'modelo-sin-precio-prueba' : fechado ? body.model + '-20261201' : body.model, uso = { input_tokens: 1000000, output_tokens: 1000, cache_creation_input_tokens: 10, cache_read_input_tokens: 20 };
      if (body.stream) {
        // En streaming (la lectura del mapa), el mismo uso: la entrada y la caché en message_start; la salida, en message_delta
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'request-id': 'req_prueba' });
        const ev = (t, d) => res.write(`event: ${t}\ndata: ${JSON.stringify(Object.assign({ type: t }, d))}\n\n`);
        ev('message_start', { message: { id: 'msg_prueba', type: 'message', role: 'assistant', model: modelo, content: [], stop_reason: null, stop_sequence: null, usage: Object.assign({}, uso, { output_tokens: 1 }) } });
        ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
        ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: '{"ok":true}' } });
        ev('content_block_stop', { index: 0 });
        ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: uso.output_tokens } });
        ev('message_stop', {});
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'request-id': 'req_prueba' });
      res.end(JSON.stringify({ id: 'msg_prueba', type: 'message', role: 'assistant', model: modelo, content: [{ type: 'text', text: '{"ok":true}' }], stop_reason: 'end_turn', stop_sequence: null, usage: uso }));
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${srv.address().port}`, pedidas, cerrar: () => new Promise((x) => srv.close(x)) })));
}

let S, IA, adm, c, yoId;
before(async () => {
  IA = await iaCara();
  S = await arrancarServidor({ ANTHROPIC_BASE_URL: IA.url, IA_DIARIA_PRUEBA: '2' });
  adm = cliente(S.url);
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  c = cliente(S.url);
  assert.equal((await c.alta('cubierta-prueba@example.com', 'consultora')).status, 200);
  yoId = (await c.api('/me')).body.user.id;
});
after(async () => { if (S) await S.parar(); if (IA) await IA.cerrar(); });

const chat = (cl, texto) => cl.api('/chat', 'POST', { messages: [{ role: 'user', content: texto }], page: 'estrategia' });
const IMG = Buffer.from('imagen de prueba').toString('base64');
const mapaIA = (cl, texto, nImg = 0) => cl.api('/mapa/principal/ia', 'POST', { prompt: texto, json: true, tier: 'complex', images: Array.from({ length: nImg }, () => ({ media_type: 'image/jpeg', data: IMG })) });
const cubrir = (a, datos) => a.api(`/admin/users/${yoId}/ia-cubierta`, 'POST', datos);
const costes = async () => (await adm.api('/admin/ia-costes')).body;

test('sin cobertura, la cuenta en prueba se para en su cuota diaria', async () => {
  assert.equal((await chat(c, 'Primera consulta de prueba')).status, 200);
  assert.equal((await chat(c, 'Segunda consulta de prueba')).status, 200);
  const r = await chat(c, 'Tercera consulta de prueba');
  assert.equal(r.status, 429);
  assert.equal(r.body.cuota, 'cuenta-dia');
});

test('solo la administración la activa, con tope obligatorio; la demostración no puede tenerla', async () => {
  assert.ok([401, 403].includes((await cubrir(c, { activa: true, topeEurMes: 50 })).status), 'la propia cuenta no puede cubrirse');
  assert.ok([401, 403].includes((await c.api('/admin/ia-costes')).status), 'la cuenta no ve los costes');
  const sinTope = await cubrir(adm, { activa: true });
  assert.equal(sinTope.status, 400);
  assert.match(sinTope.body.error, /tope/);
  assert.equal((await cubrir(adm, { activa: true, topeEurMes: '0' })).status, 400);
  // Demostración
  const d = cliente(S.url);
  assert.equal((await d.entrar(CORREO_DEMO, CLAVE_DEMO)).status, 200);
  const demoId = (await d.api('/me')).body.user.id;
  const r = await adm.api(`/admin/users/${demoId}/ia-cubierta`, 'POST', { activa: true, topeEurMes: 50 });
  assert.equal(r.status, 409);
  // Activada: la cuenta sabe que está cubierta, pero no ve el tope ni la nota
  const ok = await cubrir(adm, { activa: true, topeEurMes: '18', nota: 'Consultor en prueba (ficticio)' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.iaCubierta.topeEurMes, 18);
  const yo = (await c.api('/me')).body.user;
  assert.deepEqual(yo.iaCubierta, { activa: true });
  const act = (await adm.api('/admin/actividad?accion=ia.cubierta')).body;
  assert.ok(JSON.stringify(act).includes('ia.cubierta'), 'falta el registro de actividad');
});

test('con la IA cubierta: sin cuotas ni créditos, y se para al llegar al tope en euros', async () => {
  // Ya pasó su cuota diaria: aun así responde, sin tocar los créditos
  const r1 = await chat(c, 'Consulta cubierta 1');
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  const r2 = await mapaIA(c, 'Lectura cubierta de una escritura notarial de prueba', 2);
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r2.body.cuota.cubierta, true, 'el contador del mapa no sabe que está cubierta');
  assert.ok(!/18|tope/i.test(JSON.stringify(r2.body.cuota)), 'el tope no se enseña a la cuenta');
  const r3 = await chat(c, 'Consulta cubierta 3');
  assert.equal(r3.status, 200);
  const cr = (await c.api('/me/creditos')).body;
  assert.equal(cr.saldo, 0);
  assert.equal((cr.movimientos || []).length, 0, 'la cobertura no debe mover créditos');
  // 5 llamadas en el mes de ~3,72 € (1 millón de tokens a 4 $ más la salida; 2 de antes de la cobertura): el tope de 18 € ya está pasado
  const r4 = await chat(c, 'Consulta cubierta 4');
  assert.equal(r4.status, 429);
  assert.equal(r4.body.limiteCubierta, true);
  assert.ok(!/€/.test(r4.body.error), 'el aviso no enseña euros: ' + r4.body.error);
  const n = IA.pedidas.length;
  assert.equal((await mapaIA(c, 'Otra lectura de prueba')).status, 429);
  assert.equal(IA.pedidas.length, n, 'pasado el tope no se llama a la API');
});

test('registro de costes: uso real por cuenta y función, imágenes, caché, gasto frente al tope', async () => {
  const k = await costes();
  const mes = k.meses[0];
  const chatF = mes.filas.find((x) => x.cuenta === yoId && x.funcion === 'chat'), mapaF = mes.filas.find((x) => x.cuenta === yoId && x.funcion === 'mapa');
  assert.ok(chatF && mapaF, 'faltan filas: ' + JSON.stringify(mes.filas));
  assert.equal(chatF.n, 4); // 2 antes de la cobertura y 2 cubiertas
  assert.equal(chatF.ent, 4000000);
  assert.equal(chatF.sal, 4000);
  assert.equal(chatF.cw, 40);
  assert.equal(chatF.cr, 80);
  assert.equal(mapaF.n, 1);
  assert.equal(mapaF.img, 2);
  assert.ok(chatF.eur > 14 && chatF.eur < 16, 'coste estimado del chat: ' + chatF.eur);
  assert.equal(chatF.email, 'cubierta-prueba@example.com');
  const cub = k.cubiertas.find((x) => x.cuenta === yoId);
  assert.ok(cub && cub.iaCubierta.activa && cub.iaCubierta.topeEurMes === 18);
  assert.ok(cub.gasto[0].eur >= 18, 'gasto del mes: ' + JSON.stringify(cub.gasto));
  assert.equal(k.meses.length, 2, 'mes actual y anterior');
  const rec = k.recientes.filter((x) => x.cuenta === yoId);
  assert.equal(rec.length, 5);
  assert.ok(rec.every((x) => x.modelo && x.ent === 1000000 && x.eur > 0));
  assert.ok(rec.some((x) => x.funcion === 'mapa' && x.img === 2 && x.empresa === 'principal'));
  // La ficha de la administración trae la cobertura y el gasto
  const u = (await adm.api('/admin/users')).body.users.find((x) => x.id === yoId);
  assert.equal(u.iaCubierta.nota, 'Consultor en prueba (ficticio)');
  assert.ok(u.iaGastoMes.eur >= 18);
});

test('un modelo que no está en la tabla de precios: tokens guardados y coste «sin precio»', async () => {
  // Se sube el tope para poder seguir
  assert.equal((await cubrir(adm, { activa: true, topeEurMes: 1000 })).status, 200);
  assert.equal((await chat(c, 'Consulta con MODELO_RARO de prueba')).status, 200);
  const k = await costes();
  const f = k.meses[0].filas.find((x) => x.cuenta === yoId && x.funcion === 'chat');
  assert.equal(f.sinPrecio, 1);
  assert.ok(f.eurSupuesto > 0);
  const r = k.recientes.find((x) => x.cuenta === yoId && x.modelo === 'modelo-sin-precio-prueba');
  assert.ok(r && r.eur === null && r.ent === 1000000, JSON.stringify(r));
  // El mismo modelo con un identificador fechado sí tiene precio
  assert.equal((await chat(c, 'Consulta con MODELO_FECHADO de prueba')).status, 200);
  const k2 = await costes(), f2 = k2.meses[0].filas.find((x) => x.cuenta === yoId && x.funcion === 'chat');
  assert.equal(f2.sinPrecio, 1);
  const r2 = k2.recientes.find((x) => x.cuenta === yoId && /-20261201$/.test(x.modelo));
  assert.ok(r2 && r2.eur > 3, JSON.stringify(r2));
});

test('al desactivarla vuelven las cuotas; el registro y la cobertura sobreviven a un reinicio', async () => {
  assert.equal((await cubrir(adm, { activa: false })).status, 200);
  const r = await chat(c, 'Consulta sin cobertura');
  assert.equal(r.status, 429);
  assert.equal(r.body.cuota, 'cuenta-dia');
  assert.equal((await c.api('/me')).body.user.iaCubierta, undefined);
  const antes = await costes();
  await S.reiniciar();
  assert.equal((await adm.api('/admin/login', 'POST', { password: CLAVE_ADMIN })).status, 200);
  const despues = await costes();
  assert.deepEqual(despues.meses[0].filas.find((x) => x.cuenta === yoId && x.funcion === 'chat'), antes.meses[0].filas.find((x) => x.cuenta === yoId && x.funcion === 'chat'));
  assert.equal(despues.recientes.length, antes.recientes.length);
  const cub = despues.cubiertas.find((x) => x.cuenta === yoId);
  assert.ok(cub && cub.iaCubierta.activa === false && cub.iaCubierta.topeEurMes === 1000);
});
