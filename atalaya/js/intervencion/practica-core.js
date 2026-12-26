/* Atalaya 360° · Auditoría integral · Reglas de la lectura con IA (sin pantalla; también desde Node: pruebas/practica.test.mjs)
   La IA propone y aquí se comprueba, siempre contra lo que se le ha dado a leer:
   · voces: de un texto sin hablantes, qué frases dijo cada persona que usted ha indicado (solo reparte frases, no las escribe);
   · frases claras: la frase hablada, montada para leerla, con sus palabras y sin una cifra que no estuviera;
   · documentos: cada comprobación con su documento y su frase literal; si la frase no está en el documento, no vale;
   · informe: textos por área sin cifras que no estén en los datos. */
(function (raiz) {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const llano = (s) => norm(s).replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const SIN = 'Sin identificar';

  /* ---------- Voces ---------- */
  // El texto en trozos numerados: por líneas y, dentro, por frases (sin perder nada)
  const trocear = (texto) => String(texto || '').replace(/\r/g, '').split('\n').flatMap((l) => l.match(/[^.!?…]+(?:[.!?…]+["»”)]*|$)/g) || []).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
  const numerado = (T) => T.map((t, i) => `[${i + 1}] ${t}`).join('\n');
  // tramos: [{ de, a, quien }]. Solo valen las personas indicadas; lo que nadie reclama queda «Sin identificar»
  const montarVoces = (T, tramos, personas) => {
    const nombres = new Map((personas || []).map((p) => [llano(p.n), p.n])), due = new Array(T.length).fill(SIN);
    (Array.isArray(tramos) ? tramos : []).forEach((x) => { const q = nombres.get(llano(x && x.quien)); if (!q) return; const d = Math.max(1, Math.round(+x.de) || 0), a = Math.min(T.length, Math.round(+x.a) || d); for (let i = d; i <= a; i++) due[i - 1] = q; });
    const turnos = []; T.forEach((t, i) => { const u = turnos[turnos.length - 1]; if (u && u.h === due[i]) u.t += ' ' + t; else turnos.push({ h: due[i], t }); });
    const pal = {}; turnos.forEach((u) => { pal[u.h] = (pal[u.h] || 0) + u.t.split(/\s+/).length; });
    return { turnos, hablantes: Object.keys(pal).map((n) => ({ n, palabras: pal[n] })).sort((a, b) => b.palabras - a.palabras), repartidas: due.filter((x) => x !== SIN).length / Math.max(1, T.length) };
  };

  /* ---------- Frases claras ---------- */
  const clave = (c) => llano(c).slice(0, 160);
  const cifras = (t) => (String(t || '').match(/\d+(?:[.,]\d+)*/g) || []).map((x) => x.replace(/[.,]/g, ''));
  const NUM = /\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|cientos|mil|millon|millones|medio|mitad|doble)\b/g;
  const sinCifrasNuevas = (t, base) => { const c = new Set(cifras(base)), w = new Set(norm(base).match(NUM) || []); return cifras(t).every((x) => c.has(x)) && (norm(t).match(NUM) || []).every((x) => w.has(x)); };
  const VACIAS = new Set('para como cuando donde quien cual sobre entre desde hasta este esta esto estos estas porque pero tambien todo toda todos todas mucho muchos tiene tienen hacer hace siendo entonces vale bueno pues ahora empresa'.split(' '));
  const raices = (t) => [...new Set(llano(t).split(' ').filter((w) => w.length > 3 && !VACIAS.has(w)).map((w) => w.slice(0, 5)))];
  // Vale si respeta sus palabras: la mayoría de las palabras con contenido salen de la frase o de lo que se hablaba, y ninguna cifra nueva
  const claraVale = (cita, clara, contexto) => {
    const t = String(clara || '').trim(); if (t.length < 12 || t.length > Math.max(260, String(cita).length * 1.8)) return false;
    const base = cita + ' ' + (contexto || ''), R = raices(t), B = new Set(raices(base)), C = new Set(raices(cita)); if (!R.length) return false;
    return sinCifrasNuevas(t, base) && R.filter((w) => B.has(w)).length / R.length >= 0.5 && R.some((w) => C.has(w));
  };

  /* ---------- Documentos ---------- */
  const estaEn = (cita, texto) => { const c = llano(cita).slice(0, 90); return c.length >= 12 && llano(texto).includes(c); };
  const EST = { ok: 'ok', correcto: 'ok', desv: 'desv', desviacion: 'desv', falta: 'falta' };
  // Lo que dice la IA de cada punto. docs: [{ n, texto }]. Sin documento o sin su frase, el punto queda «falta» y nunca «correcto»
  const revisarPuntos = (r, n, docs) => {
    const out = {}; ((r && r.puntos) || []).forEach((p) => {
      const i = Math.round(+p.i) - 1; if (!(i >= 0 && i < n) || out[i]) return; const e = EST[norm(p.estado)] || 'falta';
      if (e === 'falta') { out[i] = { e: 'falta', nota: String(p.nota || '').slice(0, 300) }; return; }
      const d = (docs || []).find((x) => llano(x.n) === llano(p.documento)) || (docs || []).find((x) => estaEn(p.cita, x.texto));
      if (!d || !estaEn(p.cita, d.texto) || !sinCifrasNuevas(p.nota, d.texto)) { out[i] = { e: 'falta', nota: 'No se ha encontrado una prueba en los documentos leídos.', sinPrueba: true }; return; }
      out[i] = { e, nota: String(p.nota || '').slice(0, 300), doc: d.n, cita: String(p.cita).slice(0, 220) };
    });
    for (let i = 0; i < n; i++) if (!out[i]) out[i] = { e: 'falta', nota: '' }; return out;
  };
  // Qué documentos se leen de un área: por su familia y por las palabras de lo que hay que comprobar, los que más encajan primero
  const FAM = { gob: ['societario', 'escritura', 'registro'], fin: ['contable', 'financiacion', 'fiscal'], com: ['gestion', 'contrato'], ope: ['gestion', 'trabajo'], per: ['gestion', 'contrato'], inf: ['gestion', 'trabajo', 'contable'], tie: ['gestion', 'contrato', 'financiacion'], leg: ['escritura', 'registro', 'contrato', 'societario', 'fiscal'] };
  const elegir = (area, puntos, docs, max) => {
    const F = FAM[area] || [], W = raices((puntos || []).join(' '));
    return (docs || []).map((d) => { const n = new Set(raices(d.n + ' ' + (d.tipo || ''))), f = F.indexOf(d.familia); return { d, p: (f >= 0 ? 4 - Math.min(f, 3) : 0) + W.filter((w) => n.has(w)).length * 2 + ((d.areas || []).includes(area) ? 5 : 0) + (d.anio ? (+d.anio - 2000) / 100 : 0) }; }).filter((x) => x.p >= 1).sort((a, b) => b.p - a.p).slice(0, max || 12).map((x) => x.d);
  };

  /* ---------- Informe ---------- */
  // Los textos de la IA para el informe: solo áreas que existen y sin cifras que no estén en los datos ni comillas
  const revisarInforme = (r, datos, areas) => {
    if (!r || typeof r !== 'object') return null; const base = JSON.stringify(datos), ok = (t) => { t = String(t || '').trim(); return t.length > 15 && !/[«»"“”]/.test(t) && sinCifrasNuevas(t, base) ? t.slice(0, 700) : ''; };
    const A = {}; (r.areas || []).forEach((x) => { if (!areas.includes(x.area) || A[x.area]) return; const o = { situacion: ok(x.situacion), importa: ok(x.importa), haremos: ok(x.haremos) }; if (o.situacion) A[x.area] = o; });
    const resumen = ok(r.resumen); return resumen || Object.keys(A).length ? { resumen, areas: A } : null;
  };

  const X = { norm, llano, SIN, trocear, numerado, montarVoces, clave, claraVale, sinCifrasNuevas, estaEn, revisarPuntos, elegir, revisarInforme };
  (raiz.Atalaya = raiz.Atalaya || {}).practicaCore = X;
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
