/* Atalaya · registro del coste de IA (lo que cobra Anthropic por cada llamada)
   Este módulo no guarda nada: lee lo que devuelve la API, lo pone en limpio y lo valora en dólares. El servidor lo usa así:
     · instrumentarFetch() envuelve el fetch del cliente de Anthropic. Todas las llamadas a POST /v1/messages pasan por ahí
       (con o sin flujo, reintentos del SDK incluidos), así que ninguna se escapa del registro. Solo se lee el uso, el modelo,
       el identificador de la petición y los tipos de bloque; nunca el texto de la pregunta ni el de la respuesta.
     · valorar() aplica la tarifa del modelo vigente ese día (TARIFAS). Sin tarifa o sin uso, el coste queda null
       («pendiente de valorar»), nunca 0.
   Sin dependencias: se puede importar desde las pruebas. */

/* ---------- Tarifas ----------
   Dólares por millón de tokens, por modelo, con su periodo de vigencia (desde/hasta, días UTC inclusive; null = abierto).
   Fuente: página de precios de Anthropic (https://platform.claude.com/docs/en/about-claude/pricing) y la documentación de la
   API incluida con Claude Code (shared/models.md, shared/model-migration.md), comprobadas el 2026-12-11. Las fuentes no dan la
   fecha de inicio de cada precio, así que «desde» queda abierto: la tarifa vale para cualquier día anterior a «hasta».
   Escritura de caché: 1,25 veces la entrada a 5 minutos y 2 veces a 1 hora. Lectura de caché: según el modelo (0,05 veces en
   el modelo principal, 0,1 en los demás). El modelo ligero tiene dos tarifas según la longitud del prompt de cada petición
   (entrada + lectura + escritura de caché): hasta 100.000 tokens y por encima. Los dos modelos de reserva del rechazo
   (fallbacks: 'default') van en la tabla porque Anthropic puede servir la respuesta con ellos.
   Búsqueda web: 10 $ cada mil (0,01 $ por búsqueda). Inferencia solo en EE. UU. (inference_geo «us»): 1,1 veces.
   Se puede añadir o corregir una tarifa sin tocar el código con la variable IA_TARIFAS_JSON (mismo formato; lo de la
   variable manda sobre lo de aquí para el mismo modelo y la misma fecha de inicio). */
export const TARIFAS_BASE = Object.freeze({
  comprobadas: '2026-12-11',
  fuente: 'https://platform.claude.com/docs/en/about-claude/pricing',
  modelos: [
    { modelo: 'claude-opus-5-5', desde: null, hasta: null, entrada: 4, salida: 20, lectura: 0.2, escritura5m: 5, escritura1h: 8 },
    { modelo: 'claude-haiku-5-5', desde: null, hasta: null, entrada: 0.1, salida: 0.5, lectura: 0.01, escritura5m: 0.125, escritura1h: 0.2,
      largo: { umbral: 100000, entrada: 0.5, salida: 2.5, lectura: 0.05, escritura5m: 0.625, escritura1h: 1 } },
    { modelo: 'claude-opus-5', desde: null, hasta: null, entrada: 5, salida: 25, lectura: 0.5, escritura5m: 6.25, escritura1h: 10 },
    { modelo: 'claude-opus-4-8', desde: null, hasta: null, entrada: 5, salida: 25, lectura: 0.5, escritura5m: 6.25, escritura1h: 10 }
  ],
  busquedaWeb: [{ desde: null, hasta: null, usd: 0.01 }],
  geoUS: 1.1
});

// Tabla efectiva: la base más lo que traiga IA_TARIFAS_JSON (un JSON con «modelos» y/o «busquedaWeb»). Un JSON mal escrito
// no para el servidor: se ignora y se avisa (error).
export function cargarTarifas(json) {
  const t = { comprobadas: TARIFAS_BASE.comprobadas, fuente: TARIFAS_BASE.fuente, modelos: TARIFAS_BASE.modelos.map((x) => Object.assign({ origen: 'tabla' }, x)), busquedaWeb: TARIFAS_BASE.busquedaWeb.map((x) => Object.assign({ origen: 'tabla' }, x)), geoUS: TARIFAS_BASE.geoUS, error: null };
  if (!json) return t;
  try {
    const e = JSON.parse(json);
    const ok = (x) => x && typeof x === 'object';
    (Array.isArray(e.modelos) ? e.modelos : []).filter((x) => ok(x) && x.modelo && ['entrada', 'salida'].every((k) => isFinite(+x[k]))).forEach((x) => t.modelos.push(Object.assign({ desde: null, hasta: null }, x, { origen: 'IA_TARIFAS_JSON' })));
    (Array.isArray(e.busquedaWeb) ? e.busquedaWeb : []).filter((x) => ok(x) && isFinite(+x.usd)).forEach((x) => t.busquedaWeb.push(Object.assign({ desde: null, hasta: null }, x, { origen: 'IA_TARIFAS_JSON' })));
    if (isFinite(+e.geoUS) && +e.geoUS > 0) t.geoUS = +e.geoUS;
  } catch (x) { t.error = 'IA_TARIFAS_JSON no es un JSON válido: se usa la tabla del código.'; }
  return t;
}

// La entrada vigente un día: la de «desde» más reciente que no pase de ese día (a igual «desde», la última de la lista)
function vigente(lista, dia) {
  let mejor = null, im = -1;
  lista.forEach((x, i) => {
    if ((x.desde && x.desde > dia) || (x.hasta && x.hasta < dia)) return;
    if (!mejor || String(x.desde || '') > String(mejor.desde || '') || (String(x.desde || '') === String(mejor.desde || '') && i > im)) { mejor = x; im = i; }
  });
  return mejor;
}
// Mismo modelo: el identificador exacto o el mismo con una fecha de 8 cifras al final. Nunca por prefijo: el de un modelo
// de reserva es el comienzo del principal.
const mismoModelo = (tabla, servido) => servido === tabla || new RegExp('^' + tabla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-\\d{8}$').test(servido);
export const tarifaDe = (T, modelo, dia) => (modelo ? vigente(T.modelos.filter((x) => mismoModelo(x.modelo, modelo)), dia) : null);

/* ---------- Uso de una respuesta, en limpio ----------
   De un mensaje de la API (o del que se reconstruye de un flujo) se queda: modelo servido, tokens (entrada sin caché, salida,
   lectura y escritura de caché con su reparto a 5 min y 1 h si viene), búsquedas web, región, velocidad y nivel de servicio,
   las iteraciones (reserva del rechazo, compactación, asesor) y, si hubo cambio de modelo por un rechazo, de qué modelo a
   cuál y la categoría. Sin texto. */
const n = (x) => (x == null || !isFinite(+x) ? 0 : +x);
function tokens(u) {
  const cc = u && u.cache_creation && typeof u.cache_creation === 'object' ? u.cache_creation : null;
  const cw = n(u && u.cache_creation_input_tokens);
  return { ent: n(u && u.input_tokens), sal: n(u && u.output_tokens), cr: n(u && u.cache_read_input_tokens), cw, cw5: cc ? n(cc.ephemeral_5m_input_tokens) : null, cw1: cc ? n(cc.ephemeral_1h_input_tokens) : null };
}
export function normalizar(m) {
  if (!m || typeof m !== 'object') return null;
  const u = m.usage && typeof m.usage === 'object' ? m.usage : null;
  const bloques = Array.isArray(m.content) ? m.content : [];
  const saltos = bloques.filter((b) => b && b.type === 'fallback').map((b) => ({ de: (b.from && b.from.model) || null, a: (b.to && b.to.model) || null, categoria: (b.trigger && b.trigger.category) || null }));
  const r = { modelo: m.model || null, id: m.id || null, parada: m.stop_reason || null, categoria: (m.stop_details && m.stop_details.category) || null, sinSalida: !bloques.some((b) => b && b.type !== 'fallback'), saltos, uso: null };
  if (u) {
    r.uso = Object.assign(tokens(u), {
      busq: n(u.server_tool_use && u.server_tool_use.web_search_requests), geo: u.inference_geo || null, velocidad: u.speed || null, nivel: u.service_tier || null,
      iter: Array.isArray(u.iterations) ? u.iterations.filter((x) => x && typeof x === 'object').map((x) => Object.assign({ tipo: x.type || null, modelo: x.model || null }, tokens(x))) : null
    });
  }
  return r;
}

/* ---------- Flujo (SSE) ----------
   Se reconstruye el mensaje con los eventos: message_start trae el modelo y el uso de entrada; cada message_delta trae el
   uso acumulado hasta ese momento, así que se SUSTITUYE el valor (nunca se suma). El uso final es el del último
   message_delta. Los bloques de contenido solo se cuentan por tipo (y el salto de modelo de un rechazo, con su categoría). */
export class AcumuladorSSE {
  constructor() { this.resto = ''; this.msg = null; this.fin = false; this.error = false; }
  añadir(texto) {
    this.resto += texto;
    let i;
    while ((i = this.resto.indexOf('\n')) >= 0) {
      const linea = this.resto.slice(0, i).replace(/\r$/, ''); this.resto = this.resto.slice(i + 1);
      if (!linea.startsWith('data:')) continue;
      let ev; try { ev = JSON.parse(linea.slice(5).trim()); } catch { continue; }
      this.evento(ev);
    }
  }
  evento(ev) {
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'message_start' && ev.message) {
      const m = ev.message;
      this.msg = { id: m.id, model: m.model, type: 'message', content: [], stop_reason: m.stop_reason || null, stop_details: m.stop_details || null, usage: Object.assign({}, m.usage || {}) };
      if (!m.usage) this.msg.usage = null;
    } else if (ev.type === 'content_block_start' && this.msg) {
      const b = ev.content_block || {};
      this.msg.content.push(b.type === 'fallback' ? { type: 'fallback', from: b.from, to: b.to, trigger: b.trigger } : { type: b.type });
    } else if (ev.type === 'message_delta' && this.msg) {
      if (ev.delta) { if (ev.delta.stop_reason !== undefined) this.msg.stop_reason = ev.delta.stop_reason; if (ev.delta.stop_details !== undefined) this.msg.stop_details = ev.delta.stop_details; }
      if (ev.usage) { this.msg.usage = this.msg.usage || {}; for (const [k, v] of Object.entries(ev.usage)) if (v != null) this.msg.usage[k] = v; this.delta = true; }
    } else if (ev.type === 'message_stop') this.fin = true;
    else if (ev.type === 'error') this.error = true;
  }
  mensaje() { return this.msg ? normalizar(this.msg) : null; }
}

/* ---------- Imágenes enviadas (solo se cuentan) ---------- */
export function contarImagenes(pedido) {
  let k = 0;
  const ver = (c) => { if (!Array.isArray(c)) return; for (const b of c) { if (!b || typeof b !== 'object') continue; if (b.type === 'image') k++; else if (b.type === 'tool_result') ver(b.content); } };
  ((pedido && pedido.messages) || []).forEach((m) => ver(m && m.content));
  return k;
}

/* ---------- El punto por el que pasan todas las llamadas ----------
   fetch del cliente de Anthropic. Para cada POST a /v1/messages con respuesta correcta (2xx) llama a registrar(info) una
   sola vez, con lo que se sabe de la petición (modelo pedido, imágenes, si es un flujo), el contexto de quién la hizo
   (contexto(), tomado al empezar), el request-id de la respuesta y el mensaje en limpio. Las respuestas de error (4xx, 5xx)
   no se registran: Anthropic no las cobra; si el SDK las reintenta, cada reintento que responde bien es su propio registro.
   En un flujo se registra al terminar (o al cortarse, marcado como cortado). Un fallo del registro nunca rompe la llamada. */
export function instrumentarFetch(base, { registrar, contexto, alFallar }) {
  const seguro = (fn) => { try { fn(); } catch (e) { if (alFallar) alFallar(e); } };
  return async function fetchIA(url, init) {
    const ruta = String(url && typeof url === 'object' && url.url ? url.url : url);
    const metodo = String((init && init.method) || (url && url.method) || 'GET').toUpperCase();
    let camino = ''; try { camino = new URL(ruta, 'http://localhost').pathname; } catch { /* ruta rara: no es de la API */ }
    if (metodo !== 'POST' || !/\/v1\/messages$/.test(camino)) return base(url, init);
    let ctx = null, pedido = {};
    seguro(() => { ctx = contexto ? contexto() : null; });
    seguro(() => { pedido = JSON.parse(typeof (init && init.body) === 'string' ? init.body : '{}') || {}; });
    const info = { ctx, modeloPedido: pedido.model || null, imagenes: contarImagenes(pedido), stream: !!pedido.stream, fecha: new Date().toISOString() };
    const res = await base(url, init);
    if (!res.ok || !res.body) return res;
    const requestId = res.headers.get('request-id') || null;
    const cab = new Headers(res.headers); cab.delete('content-encoding'); cab.delete('content-length');
    if (/text\/event-stream/i.test(res.headers.get('content-type') || '')) {
      const acc = new AcumuladorSSE(), dec = new TextDecoder(), lector = res.body.getReader();
      let hecho = false;
      const fin = (cortado) => { if (hecho) return; hecho = true; seguro(() => registrar(Object.assign(info, { requestId, mensaje: acc.mensaje(), cortado: cortado || !acc.fin || acc.error }))); };
      const cuerpo = new ReadableStream({
        async pull(ctl) {
          let r; try { r = await lector.read(); } catch (e) { fin(true); ctl.error(e); return; }
          if (r.done) { seguro(() => acc.añadir(dec.decode() + '\n')); fin(false); ctl.close(); return; }
          seguro(() => acc.añadir(dec.decode(r.value, { stream: true })));
          ctl.enqueue(r.value);
        },
        cancel(motivo) { fin(true); return lector.cancel(motivo); }
      });
      return new Response(cuerpo, { status: res.status, statusText: res.statusText, headers: cab });
    }
    const texto = await res.text();
    let m = null; seguro(() => { m = JSON.parse(texto); });
    seguro(() => registrar(Object.assign(info, { requestId, mensaje: m && m.type === 'message' ? normalizar(m) : null, cortado: false })));
    return new Response(texto, { status: res.status, statusText: res.statusText, headers: cab });
  };
}

/* ---------- Valoración en dólares ----------
   rec: { dia, modelo, modeloPedido, mensaje (de normalizar), cortado }. Devuelve { usd, pendiente, notas }:
     · usd con toda la precisión (dólares en coma flotante; se redondea solo al enseñarlo); null si no se puede valorar.
     · pendiente: por qué no se puede valorar (sin uso en la respuesta, modelo sin tarifa ese día, flujo cortado, nivel de
       servicio o velocidad sin tarifa, intento sin modelo).
   Partes que se valoran: sin cambio de modelo, el uso de arriba (el del modelo que respondió) más las iteraciones que no
   están en él (compactación y asesor). Con cambio de modelo por un rechazo (una entrada fallback_message en las
   iteraciones), cada intento por separado con la tarifa de su modelo: el uso de arriba solo cubre el último.
   Rechazos antes de responder: Anthropic solo los cobra en las categorías bio, frontier_llm y reasoning_extraction; en las
   demás (o sin categoría), 0 $. Uno a medio responder se cobra entero. */
export const RECHAZO_CON_CARGO = ['bio', 'frontier_llm', 'reasoning_extraction'];
export function valorar(T, rec) {
  const m = rec.mensaje, notas = [];
  const pend = (p) => ({ usd: null, pendiente: p, notas });
  if (!m) return pend('Respuesta sin datos de uso');
  if (!m.uso) return pend('La respuesta no trae el uso (tokens)');
  if (rec.cortado) return pend('Flujo cortado antes del uso final');
  const u = m.uso;
  if (u.nivel && u.nivel !== 'standard') return pend(`Nivel de servicio «${u.nivel}» sin tarifa en la tabla`);
  if (u.velocidad && u.velocidad !== 'standard') return pend(`Velocidad «${u.velocidad}» sin tarifa en la tabla`);
  const conReserva = (u.iter || []).some((x) => x.tipo === 'fallback_message');
  const partes = [];
  if (conReserva) {
    const saltos = m.saltos.slice();
    for (const x of u.iter) {
      if (x.tipo === 'fallback_message') { partes.push(x); continue; }
      // Intento rechazado (el modelo «de» de un salto) o iteración anterior del modelo que acabó respondiendo
      const s = saltos.length && (!x.modelo || mismoModelo(saltos[0].de || '', x.modelo) || x.modelo === saltos[0].de) ? saltos.shift() : null;
      const modelo = x.modelo || (s && s.de) || null;
      if (!modelo) return pend('Un intento de la cadena de reserva no indica su modelo');
      if (s && !x.sal && !RECHAZO_CON_CARGO.includes(s.categoria)) { notas.push(`Intento rechazado antes de responder en ${modelo} (categoría ${s.categoria || 'sin categoría'}): sin cargo`); continue; }
      partes.push(Object.assign({}, x, { modelo }));
    }
  } else {
    if (m.parada === 'refusal' && m.sinSalida && !u.sal && !RECHAZO_CON_CARGO.includes(m.categoria)) {
      notas.push(`Rechazo antes de responder (categoría ${m.categoria || 'sin categoría'}): Anthropic no lo cobra`);
      return { usd: 0, pendiente: null, notas };
    }
    partes.push(Object.assign({}, u, { modelo: m.modelo || rec.modeloPedido }));
    (u.iter || []).filter((x) => x.tipo === 'compaction' || x.tipo === 'advisor_message').forEach((x) => partes.push(Object.assign({}, x, { modelo: x.modelo || m.modelo || rec.modeloPedido })));
  }
  let usd = 0;
  for (const p of partes) {
    const t = tarifaDe(T, p.modelo, rec.dia);
    if (!t) return pend(`Sin tarifa para ${p.modelo || 'un modelo sin nombre'} el ${rec.dia}`);
    const prompt = p.ent + p.cr + p.cw;
    const r = t.largo && prompt > t.largo.umbral ? t.largo : t;
    let w5 = p.cw5, w1 = p.cw1;
    if (w5 == null && w1 == null) { w5 = p.cw; w1 = 0; if (p.cw) notas.push('Escritura de caché sin reparto por duración: se valora a 5 minutos (la duración por defecto)'); }
    else { w5 = w5 || 0; w1 = w1 || 0; }
    let v = (p.ent * r.entrada + p.sal * r.salida + p.cr * r.lectura + w5 * r.escritura5m + w1 * r.escritura1h) / 1e6;
    if (u.geo === 'us') v *= T.geoUS;
    usd += v;
  }
  if (u.busq) {
    const b = vigente(T.busquedaWeb, rec.dia);
    if (!b) return pend(`Sin tarifa de búsqueda web el ${rec.dia}`);
    usd += u.busq * b.usd;
  }
  if (conReserva) notas.push('Respondió un modelo de reserva tras un rechazo: cada intento con la tarifa de su modelo');
  return { usd, pendiente: null, notas };
}
