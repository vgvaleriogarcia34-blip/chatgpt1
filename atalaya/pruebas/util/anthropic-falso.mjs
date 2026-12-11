// Atalaya · pruebas · API de Anthropic simulada (sin red ni clave real)
// El servidor de Atalaya la usa con ANTHROPIC_BASE_URL=http://127.0.0.1:<puerto>. Responde a POST /v1/messages según lo que
// se pide: una escritura (JSON de propuesta), unas cuentas (JSON de ejercicios), otro JSON (vacío) o texto, con su uso
// (tokens), el modelo y un request-id distinto en cada respuesta; con «stream: true», por eventos. También simula la API de
// administración (claves de API y coste por clave y día) para comparar el coste estimado con el que reporta Anthropic.
// Todo lo que devuelve es inventado. GET /__peticiones devuelve las peticiones recibidas (para comprobarlas en las pruebas).
import http from 'node:http';

export const PROPUESTA_ESCRITURA = {
  sociedad: 'Fictaria Prueba, S.L.', cif: null, domicilio: null, registro: null, nominal: 10, cargo_admin: 'administrador único',
  tipo: 'constitución', fecha: '2020-03-02', protocolo: '000/2020', notario: null, capital_despues: 3000, participaciones_despues: 300,
  socios_despues: [{ nombre: 'Clara Fictaria Prueba', participaciones: 180, pct: 60, es_sociedad: false }, { nombre: 'Bruno Fictaria Prueba', participaciones: 120, pct: 40, es_sociedad: false }],
  administradores: ['Clara Fictaria Prueba'],
  riesgos: [{ titulo: 'Cargo de administrador gratuito', que: 'Los estatutos de prueba dicen que el cargo es gratuito.', pagina: 1, nivel: 'ambar', tema: 'retribucion', area: 'Estatutos y capital' }],
  resumen: 'Constitución de una sociedad de prueba con dos socios. Datos inventados para las pruebas automáticas.'
};
const CUENTAS = { sociedad: 'Fictaria Prueba, S.L.', ejercicios: [{ ejercicio: 2025, estado: 'cerrado', cifra_negocios: 100000, resultado_neto: 5000, resultado: 5000, patrimonio_neto: 20000, capital: 3000 }] };

function texto(body) {
  const m = (body.messages || []).slice(-1)[0] || {};
  return typeof m.content === 'string' ? m.content : (m.content || []).map((b) => b.text || '').join('\n');
}
function respuesta(body) {
  const t = texto(body);
  if (/escritura notarial/i.test(t)) return JSON.stringify(PROPUESTA_ESCRITURA);
  if (/cuentas anuales de una sociedad/i.test(t)) return JSON.stringify(CUENTAS);
  // Escucha de la auditoría integral: una lectura «descuidada» que cita tanto al consultor como a la empresa, para comprobar
  // que la aplicación descarta lo que no dijo la empresa. Toma las líneas marcadas CONSULTOR (…) y EMPRESA (…).
  const linea = (rol) => { const m = t.match(new RegExp('^' + rol + ' \\([^)]*\\): (.+)$', 'm')); return m ? m[1].trim() : ''; };
  if (/Transcripción de la primera sesión de diagnóstico/.test(t) && /SOLO JSON/i.test(t)) {
    const c = linea('CONSULTOR'), e = linea('EMPRESA');
    return JSON.stringify({ resumen: 'Lectura de prueba.', cita_clave: c, sintomas: [{ t: 'Síntoma sacado del consultor', cita: c, area: 'gob', patron: 'mando', gravedad: 4 }, { t: 'Síntoma de la empresa', cita: e, area: 'ope', patron: 'limite', gravedad: 3 }], resignificaciones: [{ dice: c, quiere: 'Lectura de prueba del consultor', pregunta: '¿Prueba?' }, { dice: e, quiere: 'Lectura de prueba de la empresa', pregunta: '¿Prueba?' }], causas: [{ t: 'Causa de prueba', area: 'ope', explica: ['Síntoma sacado del consultor', 'Síntoma de la empresa'], prioridad: 1 }], constantes: { tension: 3 }, alertas: [], preguntas_pendientes: [] });
  }
  if (/saca sus objetivos principales/i.test(t)) {
    const c = linea('CONSULTOR'), e = linea('EMPRESA');
    return JSON.stringify({ objetivos: [{ dice: c, especifica: 'Facturar dos millones', indicador: 'Ventas anuales', actual: '1200000', valor: '2000000', unidad: '€', fecha: '2027-12-31', solo: false, beneficio: '', contras: '', merece: '' }, { dice: e, especifica: 'Ordenar la empresa', indicador: 'Procesos escritos', actual: '', valor: '2000000', unidad: '', fecha: '2027-12-31', solo: true, beneficio: '', contras: '', merece: '' }], descartados: [] });
  }
  if (/responde cada pregunta del guion/i.test(t)) {
    let qs = []; try { qs = JSON.parse((t.match(/Preguntas: (\[.*?\])\n/) || [])[1] || '[]'); } catch (x) { qs = []; }
    const c = linea('CONSULTOR'), e = linea('EMPRESA');
    return JSON.stringify({ respuestas: [qs[0] && { k: qs[0].k, respuesta: 'Respuesta sacada del consultor', cita: c }, qs[1] && { k: qs[1].k, respuesta: 'Respuesta de la empresa', cita: e }].filter(Boolean) });
  }
  // Carpeta de la empresa: clasificación de un archivo dudoso. El archivo de prueba lleva «TIPO_PRUEBA=<tipo>»; sin marca, documento
  if (/Clasifique este archivo de la carpeta/.test(t)) { const m = t.match(/TIPO_PRUEBA=(\w+)/); return JSON.stringify({ tipo: m ? m[1] : 'documento' }); }
  // Agente de mercado: un análisis y una competencia mínimos (inventados)
  if (/Busca en fuentes oficiales/.test(t)) return JSON.stringify({ resumen: 'Análisis de mercado de prueba.', macroGlobal: [], macroEspana: [] });
  if (/principales competidores/.test(t)) return JSON.stringify({ competencia: [] });
  if (/SOLO JSON/i.test(t)) return '{}';
  return 'Respuesta de prueba del asistente: sin datos reales.';
}

/* Uso, modelo y forma de la respuesta según marcas en la pregunta (para el registro del coste de IA):
     PRUEBA_SIN_USO            respuesta sin «usage»
     PRUEBA_MODELO_SIN_TARIFA  responde un modelo que no está en la tabla de tarifas
     PRUEBA_CACHE              lectura y escritura de caché, con reparto 5 min / 1 h
     PRUEBA_REPETIDA           siempre el mismo request-id (la misma respuesta dos veces)
     PRUEBA_RECHAZO_GUIA       rechazo antes de responder si la petición no lleva «fallbacks» (la del modelo de guía)
     PRUEBA_RESERVA            respuesta servida por un modelo de reserva tras un rechazo (usage.iterations)
     PRUEBA_SATURADA           la primera vez responde 529 (saturada); el reintento del SDK, bien
   Con «stream: true» responde por eventos (SSE) con dos message_delta de uso acumulado. */
export const USO_CACHE = { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 50000, cache_creation_input_tokens: 3000, cache_creation: { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 1000 } };
export const MODELO_RESERVA = 'claude-opus-5';
function mensaje(body, b, n) {
  const t = JSON.stringify(body.messages || []);
  const text = respuesta(body);
  const m = { id: 'msg_prueba_' + n, type: 'message', role: 'assistant', model: body.model || 'modelo-prueba', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: Math.ceil(b.length / 4), output_tokens: Math.ceil(text.length / 4) } };
  if (/PRUEBA_SIN_USO/.test(t)) delete m.usage;
  if (/PRUEBA_MODELO_SIN_TARIFA/.test(t)) m.model = 'modelo-sin-tarifa-prueba';
  if (/PRUEBA_CACHE/.test(t)) m.usage = JSON.parse(JSON.stringify(USO_CACHE));
  if (/PRUEBA_RECHAZO_GUIA/.test(t) && !body.fallbacks) Object.assign(m, { content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: null }, usage: { input_tokens: 800, output_tokens: 0 } });
  if (/PRUEBA_RESERVA/.test(t)) {
    m.model = MODELO_RESERVA;
    m.content = [{ type: 'fallback', from: { model: body.model }, to: { model: MODELO_RESERVA }, trigger: { type: 'refusal', category: 'cyber' } }, { type: 'text', text }];
    m.usage = { input_tokens: 4000, output_tokens: 300, iterations: [{ type: 'message', model: body.model, input_tokens: 4000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }, { type: 'fallback_message', model: MODELO_RESERVA, input_tokens: 4000, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }] };
  }
  return m;
}
function sse(res, m) {
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(Object.assign({ type }, data))}\n\n`);
  const u = m.usage || {}, texto = (m.content.find((x) => x.type === 'text') || {}).text || '';
  ev('message_start', { message: Object.assign({}, m, { content: [], stop_reason: null, usage: m.usage ? Object.assign({}, u, { output_tokens: 1 }) : undefined }) });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texto.slice(0, 10) } });
  // Uso acumulado: el primer delta lleva una parte de la salida y el segundo, el total (no se suman)
  if (m.usage) ev('message_delta', { delta: { stop_reason: null }, usage: { output_tokens: Math.max(2, Math.floor(u.output_tokens / 2)) } });
  ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texto.slice(10) } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: m.stop_reason, stop_sequence: null }, usage: m.usage ? { output_tokens: u.output_tokens } : undefined });
  ev('message_stop', {});
  res.end();
}

/* API de administración simulada: GET /v1/organizations/api_keys (lista y una por id) y GET /v1/organizations/analytics/cost (coste por clave y
   día, céntimos en cadena, paginado, data_refreshed_at). Se configura con POST /__admin {clave, claves, costes, refrescado}:
   costes = { 'AAAA-MM-DD': { [api_key_id]: { amount, list_amount } } } en dólares (se devuelven en céntimos). */
function adminApi(req, res, cfg, registro) {
  const u = new URL(req.url, 'http://x'), q = u.searchParams;
  registro.push({ ruta: u.pathname, params: Object.fromEntries(Array.from(q.keys()).map((k) => [k, q.getAll(k)])), clave: req.headers['x-api-key'] || null, beta: req.headers['anthropic-beta'] || null, version: req.headers['anthropic-version'] || null });
  const json = (c, b) => { res.writeHead(c, { 'Content-Type': 'application/json', 'request-id': 'req_admin_' + registro.length }); res.end(JSON.stringify(b)); };
  if (!cfg.clave || req.headers['x-api-key'] !== cfg.clave) return json(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
  if (cfg.fallo) return json(cfg.fallo, { type: 'error', error: { type: 'api_error', message: 'Fallo simulado' } });
  if (u.pathname === '/v1/organizations/api_keys') {
    const L = cfg.claves || [], lim = +q.get('limit') || 20, desde = q.get('after_id') ? L.findIndex((k) => k.id === q.get('after_id')) + 1 : 0, page = L.slice(desde, desde + lim);
    return json(200, { data: page.map((k) => Object.assign({ type: 'api_key', created_at: '2026-01-01T00:00:00Z', status: 'active' }, k)), has_more: desde + lim < L.length, first_id: page[0] ? page[0].id : null, last_id: page.length ? page[page.length - 1].id : null });
  }
  const una = u.pathname.match(/^\/v1\/organizations\/api_keys\/([\w-]+)$/);
  if (una) { const k = (cfg.claves || []).find((x) => x.id === una[1]); return k ? json(200, Object.assign({ type: 'api_key', created_at: '2026-01-01T00:00:00Z', status: 'active' }, k)) : json(404, { type: 'error', error: { type: 'not_found_error', message: 'API key not found' } }); }
  if (u.pathname === '/v1/organizations/analytics/cost') {
    if (req.headers['anthropic-beta'] !== 'analytics-usage-cost-2026-08-24') return json(404, { type: 'error', error: { type: 'not_found_error', message: 'Not found' } });
    const a = q.get('starting_at'), b = q.get('ending_at');
    if (!a || !b || q.get('time_bucket_width') !== '1d') return json(400, { type: 'error', error: { type: 'invalid_request_error', message: 'bad params' } });
    if ((Date.parse(b) - Date.parse(a)) / 864e5 > 31) return json(400, { type: 'error', error: { type: 'invalid_request_error', message: 'range too long' } });
    const ids = q.getAll('api_key_ids[]'), filas = [];
    Object.keys(cfg.costes || {}).sort().forEach((d) => {
      if (d < a.slice(0, 10) || d >= b.slice(0, 10)) return;
      Object.entries(cfg.costes[d]).forEach(([id, c]) => { if (ids.length && !ids.includes(id)) return; filas.push({ starting_at: d + 'T00:00:00Z', ending_at: new Date(Date.parse(d) + 864e5).toISOString().replace('.000', ''), group: { api_key_id: id, model: null, workspace_id: null }, cost: { currency: 'USD', amount: (c.amount * 100).toFixed(6), list_amount: ((c.list_amount != null ? c.list_amount : c.amount) * 100).toFixed(6), requests: c.requests || 1 } }); });
    });
    const lim = Math.min(1000, +q.get('limit') || 20), ini = +(q.get('page') || '0').replace('pag_', '') || 0, trozo = filas.slice(ini, ini + lim);
    const algo = Object.keys(cfg.costes || {}).length;
    return json(200, { data: trozo, has_more: ini + lim < filas.length, next_page: ini + lim < filas.length ? 'pag_' + (ini + lim) : null, data_refreshed_at: algo ? cfg.refrescado || null : null });
  }
  return json(404, { type: 'error', error: { type: 'not_found_error', message: 'Not found' } });
}

export function arrancarAnthropicFalso() {
  const peticiones = [], admin = [], cfgAdmin = {}, saturadas = new Set();
  let n = 0;
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (req.method === 'GET' && req.url === '/__peticiones') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(peticiones)); }
      if (req.method === 'GET' && req.url === '/__admin') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(admin)); }
      if (req.method === 'POST' && req.url === '/__admin') { Object.assign(cfgAdmin, JSON.parse(b || '{}')); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
      if (req.method === 'GET' && req.url.startsWith('/v1/organizations/')) return adminApi(req, res, cfgAdmin, admin);
      if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) { res.writeHead(404); return res.end('{}'); }
      let body = {}; try { body = JSON.parse(b || '{}'); } catch (e) { /* vacío */ }
      // PRUEBA_SATURADA: la primera vez, 529 (el SDK reintenta); la respuesta de error no se cobra ni se registra
      if (/PRUEBA_SATURADA/.test(b) && !saturadas.has(b)) { saturadas.add(b); res.writeHead(529, { 'Content-Type': 'application/json', 'request-id': 'req_falso_saturada' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })); }
      peticiones.push({ url: req.url, model: body.model, system: body.system, messages: body.messages, output_config: body.output_config, stream: !!body.stream, fallbacks: body.fallbacks || null });
      n++;
      const m = mensaje(body, b, n), rid = /PRUEBA_REPETIDA/.test(JSON.stringify(body.messages || [])) ? 'req_falso_repetida' : 'req_falso_' + n;
      if (body.stream) { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'request-id': rid }); return sse(res, m); }
      res.writeHead(200, { 'Content-Type': 'application/json', 'request-id': rid });
      res.end(JSON.stringify(m));
    });
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${srv.address().port}`, peticiones, admin,
    configurarAdmin: (c) => { Object.assign(cfgAdmin, c); },
    cerrar: () => new Promise((r) => srv.close(r))
  })));
}
