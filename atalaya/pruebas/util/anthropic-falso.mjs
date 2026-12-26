// Atalaya · pruebas · API de Anthropic simulada (sin red ni clave real)
// El servidor de Atalaya la usa con ANTHROPIC_BASE_URL=http://127.0.0.1:<puerto>. Responde a POST /v1/messages según lo que
// se pide: una escritura (JSON de propuesta), unas cuentas (JSON de ejercicios), otro JSON (vacío) o texto.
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
  // Arreglo de una respuesta sin JSON legible: devuelve el JSON que haya en la respuesta citada
  if (/Convierte esta respuesta en el JSON/i.test(t)) { const m = t.slice(t.indexOf('RESPUESTA:') + 10), a = m.indexOf('{'), z = m.lastIndexOf('}'); return a >= 0 && z > a ? m.slice(a, z + 1) : '{}'; }
  if (/escritura notarial/i.test(t)) return JSON.stringify(PROPUESTA_ESCRITURA);
  if (/cuentas anuales de una sociedad/i.test(t)) return JSON.stringify(CUENTAS);
  /* Auditoría integral (POST /api/auditoria-ia). Control de calidad: la primera lectura suspende (7) y reescribe un párrafo, además de
     proponer uno con una cifra inventada; cuando el documento trae ese párrafo («Así queda claro»), aprueba con un 9,4 */
  if (/PÁRRAFOS QUE SE PUEDEN REESCRIBIR/.test(t)) {
    const n = /SIEMPRE SUSPENDE/.test(t) ? 7 : /Así queda claro/.test(t) ? 9.4 : 7, B = [...t.slice(t.indexOf('PÁRRAFOS QUE SE PUEDEN')).matchAll(/^\[(\d+)\] (.+)$/gm)], b = B.find((x) => x[2].length > 60) || B[0];
    return JSON.stringify({ criterios: { claro: n, concreto: n, respaldado: n, util: n, profesional: n }, fallos: n < 9 ? ['El segundo apartado no se entiende sin leerlo dos veces.'] : [], faltan: n < 9 ? ['Las fechas de pago de cada deuda.'] : [], cambios: n < 9 && b ? [{ i: +b[1], t: b[2] + ' Así queda claro.' }, { i: +(B[B.length - 1] || b)[1], t: 'Se ganarán 987654 euros el año que viene, seguro.' }] : [] });
  }
  // Voces: las preguntas, de la consultoría; lo demás, de la empresa; y un tramo de alguien que no estaba (se tiene que descartar)
  if (/no separa quién habla\. Estaban:/.test(t)) {
    const g = (t.match(/Estaban: ([^\n]+?)\.(?: De qué iba|\s|$)/) || [])[1] || '', de = (r) => ((g.split('; ').find((x) => x.endsWith(r)) || '').match(/^[^,(]+/) || [''])[0].trim(), c = de('consultoría'), e = de('empresa');
    const L = [...t.matchAll(/^\[(\d+)\] (.+)$/gm)].map((x) => ({ de: +x[1], a: +x[1], quien: x[2].includes('¿') ? c : e })); return JSON.stringify({ tramos: L.concat({ de: 1, a: 1, quien: 'Persona Inventada' }) });
  }
  // Documentos: el primer punto, con una frase que sí está; el segundo, «correcto» con una frase inventada (tiene que quedar sin prueba)
  if (/"ok" si el documento está y no se ve problema/.test(t)) { const m = t.match(/### Documento: (.+)\n([^\n]+)/) || []; return JSON.stringify({ puntos: [{ i: 1, estado: 'ok', documento: m[1], cita: String(m[2] || '').slice(0, 80), nota: 'Consta en el documento.' }, { i: 2, estado: 'ok', documento: m[1], cita: 'Una frase que no está en ningún documento de la empresa', nota: 'Todo correcto.' }] }); }
  if (/dichas en voz alta por la empresa y transcritas/.test(t)) { let l = []; try { l = JSON.parse(t.slice(t.lastIndexOf('\n[{') + 1)); } catch (x) { l = []; } return JSON.stringify({ frases: l.map((x) => ({ i: x.i, clara: x.frase.replace(/^(Pues mire|Pues|Bueno|Mire),? /i, '').replace(/^./, (c) => c.toUpperCase()) })) }); }
  if (/Redacte para el gerente el informe de la sesión previa/.test(t)) { let d = { areas: [] }; try { d = JSON.parse(t.slice(t.lastIndexOf('\n{') + 1)); } catch (x) { d = { areas: [] }; } return JSON.stringify({ resumen: 'Por lo que nos ha contado, hay que empezar por ordenar cómo se decide y cómo se compra en la empresa.', areas: d.areas.map((a) => ({ area: a.area, situacion: 'Por lo que nos ha contado, en esta parte de la empresa casi todo depende de una sola persona.', importa: 'Si esa persona falta, el trabajo se para y los clientes lo notan.', haremos: 'Vamos a mirar con usted quién decide cada cosa y dónde está escrito.' })) }); }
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
  if (/SOLO JSON/i.test(t)) return '{}';
  return 'Respuesta de prueba del asistente: sin datos reales.';
}

/* Respuesta de /v1/messages como la de la API: JSON entero o, si la petición lleva «stream: true», eventos SSE (message_start,
   content_block_*, message_delta con el uso final y message_stop). «fallo» (opcional) simula un problema de la API:
   · { status, tipo, retryAfter }: error HTTP (529 overloaded_error, 500 api_error, 429 rate_limit_error…) con el cuerpo de error de la API
   · 'colgar': no responde nunca (en streaming, abre el flujo y se queda callado)
   · 'corte': corta la conexión (en streaming, a mitad del texto)
   · 'max_tokens': la respuesta se queda a medias (stop_reason max_tokens)
   · 'prosa': el JSON va entre texto y una valla de código
   · 'rechazo': stop_reason refusal, sin texto
   · 'sin-json': texto sin JSON
   · 'sin-uso': respuesta sin «usage»
   · 'pensar': en streaming, abre el flujo y durante 2,5 s solo manda «ping» (como cuando la IA piensa), y luego responde */
export function responderMensaje(req, res, body, text, fallo, n) {
  const modelo = body.model || 'modelo-prueba', id = 'msg_prueba_' + n, cab = { 'request-id': 'req_prueba_' + n };
  if (fallo && typeof fallo === 'object' && fallo.status) {
    res.writeHead(fallo.status, Object.assign({ 'Content-Type': 'application/json' }, cab, fallo.retryAfter ? { 'retry-after': String(fallo.retryAfter) } : {}));
    return res.end(JSON.stringify({ type: 'error', error: { type: fallo.tipo || 'api_error', message: 'Error simulado de prueba' } }));
  }
  if (fallo === 'colgar' && !body.stream) return; // la petición se queda sin respuesta
  if (fallo === 'corte' && !body.stream) return req.socket.destroy();
  let stop = 'end_turn';
  if (fallo === 'max_tokens') { text = text.slice(0, Math.max(5, Math.floor(text.length / 2))); stop = 'max_tokens'; }
  else if (fallo === 'prosa') text = 'Aquí tiene el JSON pedido:\n```json\n' + text + '\n```\nQuedo a su disposición.';
  else if (fallo === 'rechazo') { text = ''; stop = 'refusal'; }
  else if (fallo === 'sin-json') text = 'No he podido leer bien estas páginas.';
  const usage = { input_tokens: Math.ceil(JSON.stringify(body).length / 4), output_tokens: Math.ceil(text.length / 4) };
  if (!body.stream) {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, cab));
    return res.end(JSON.stringify(Object.assign({ id, type: 'message', role: 'assistant', model: modelo, content: text || stop !== 'refusal' ? [{ type: 'text', text }] : [], stop_reason: stop, stop_sequence: null }, fallo === 'sin-uso' ? {} : { usage })));
  }
  const ev = (t, d) => res.write(`event: ${t}\ndata: ${JSON.stringify(Object.assign({ type: t }, d))}\n\n`);
  if (fallo === 'seguir') return seguirFlujo(req, res, text, null, stop, usage, ev);
  res.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }, cab));
  ev('message_start', { message: { id, type: 'message', role: 'assistant', model: modelo, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: usage.input_tokens, output_tokens: 1 } } });
  if (fallo === 'colgar') return; // flujo abierto y callado
  if (fallo === 'pensar') {
    const t0 = Date.now(), pulso = setInterval(() => { if (Date.now() - t0 >= 2500) { clearInterval(pulso); responderMensaje(req, res, body, text, 'seguir', n); } else ev('ping', {}); }, 300);
    return;
  }
  return seguirFlujo(req, res, text, fallo, stop, usage, ev);
}
function seguirFlujo(req, res, text, fallo, stop, usage, ev) {
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  ev('ping', {});
  const trozos = text.match(/[\s\S]{1,400}/g) || [];
  trozos.forEach((t, i) => { if (fallo === 'corte' && i >= trozos.length / 2) return; ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } }); });
  if (fallo === 'corte') return setTimeout(() => req.socket.destroy(), 20);
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } });
  ev('message_stop', {});
  res.end();
}

/* API simulada común. Además de responder, permite a la prueba:
   · fallar(lista): las próximas consultas fallan en ese orden (ver responderMensaje); null deja pasar una
   · espera: milisegundos de espera antes de responder (número o función de la petición) */
export function arrancarAnthropicFalso() {
  const peticiones = [], fallos = [];
  const ctl = { espera: 0 };
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (req.method === 'GET' && req.url === '/__peticiones') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(peticiones)); }
      if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) { res.writeHead(404); return res.end('{}'); }
      let body = {}; try { body = JSON.parse(b || '{}'); } catch (e) { /* vacío */ }
      const fallo = fallos.length ? fallos.shift() : null;
      peticiones.push({ url: req.url, model: body.model, system: body.system, messages: body.messages, output_config: body.output_config, stream: !!body.stream, max_tokens: body.max_tokens, fallo });
      const text = respuesta(body), n = peticiones.length;
      const ms = typeof ctl.espera === 'function' ? ctl.espera(body) : ctl.espera;
      setTimeout(() => responderMensaje(req, res, body, text, fallo, n), ms || 0);
    });
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${srv.address().port}`, peticiones, ctl,
    fallar: (lista) => { fallos.push(...lista); },
    vaciar: () => { fallos.length = 0; },
    cerrar: () => { srv.closeAllConnections(); return new Promise((r) => srv.close(r)); }
  })));
}
