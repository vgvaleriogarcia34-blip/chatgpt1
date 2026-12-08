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
  if (/SOLO JSON/i.test(t)) return '{}';
  return 'Respuesta de prueba del asistente: sin datos reales.';
}

export function arrancarAnthropicFalso() {
  const peticiones = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (req.method === 'GET' && req.url === '/__peticiones') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(peticiones)); }
      if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) { res.writeHead(404); return res.end('{}'); }
      let body = {}; try { body = JSON.parse(b || '{}'); } catch (e) { /* vacío */ }
      peticiones.push({ url: req.url, model: body.model, system: body.system, messages: body.messages, output_config: body.output_config });
      const text = respuesta(body);
      res.writeHead(200, { 'Content-Type': 'application/json', 'request-id': 'req_prueba' });
      res.end(JSON.stringify({ id: 'msg_prueba_' + peticiones.length, type: 'message', role: 'assistant', model: body.model || 'modelo-prueba', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: Math.ceil(b.length / 4), output_tokens: Math.ceil(text.length / 4) } }));
    });
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${srv.address().port}`, peticiones, cerrar: () => new Promise((r) => srv.close(r)) })));
}
