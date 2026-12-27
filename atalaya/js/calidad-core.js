/* Atalaya 360° · Control de calidad de los informes · reglas (sin pantalla; también desde Node: pruebas/calidad.test.mjs)
   Un informe para la empresa solo se entrega con un 9 o más. La nota la calcula Atalaya con lo que puntúa la IA leyendo como el
   cliente, y nunca puede tapar un fallo comprobado por las reglas (falta un dato clave, hay textos de trabajo, no están todas las
   sociedades). La IA puede reescribir párrafos; lo que propone solo entra si no trae cifras, nombres ni importes nuevos. */
(function (raiz) {
  const PC = raiz.Atalaya && raiz.Atalaya.practicaCore ? raiz.Atalaya.practicaCore : typeof require === 'function' ? require('./intervencion/practica-core.js') : null;
  const MIN = 9, VUELTAS = 3, r1 = (x) => Math.round(x * 10) / 10;
  const CRIT = [['claro', 'Se entiende a la primera'], ['concreto', 'Habla de su empresa y no en general'], ['respaldado', 'Cada afirmación tiene su dato o su documento'], ['util', 'Dice qué hacer y por dónde empezar'], ['profesional', 'Está bien escrito y ordenado']];
  const TIPOS = { 'iv:primera': 'el informe de la sesión previa: una primera foto, sin comprobar todavía con documentos', 'iv:auditoria': 'el informe de la auditoría 360', 'iv:dinero': 'el informe «¿Dónde está el dinero que gana su empresa?»', 'iv:propuesta': 'la propuesta comercial', 'iv:propS2': 'la propuesta de la auditoría 360', 'iv:propS3': 'la propuesta de acompañamiento' };
  // Los de cada área del sistema estratégico llevan la clave «est:<módulo>» o «mod:<módulo>»
  const tipo = (clave) => TIPOS[clave] || (/^(est|mod):/.test(clave || '') ? 'un informe 360 de un área de su empresa, o de la empresa entera' : '');
  const llano = PC.llano;

  /* Lo que se ve sin IA. o: { clave, texto, sociedades: nombres, sector, columnas: [n], importe: hay honorarios }
     → [{ t, dato }]. dato: no se arregla escribiendo, hay que traerlo. Cada fallo deja la nota por debajo de 9 */
  const reglas = (o) => {
    const t = String(o.texto || ''), F = [], pon = (x, dato) => F.push({ t: x, dato: !!dato });
    if (/\b(undefined|NaN|null|Infinity)\b|\[object|lorem ipsum/i.test(t)) pon('Hay textos rotos en el documento.');
    if (/\bsimulador\b|\bdatos de ejemplo\b|\bdatos ficticios\b/i.test(t)) pon('Habla del simulador o de datos de ejemplo: un informe para la empresa solo lleva cifras con documento.', true);
    if (/\b(no se dispone de las cuentas|no se dispone de información|no puede reconstruirse|no se ha dispuesto de información suficiente|no se puede evaluar en|no se ha entregado su documentación|Sin información disponible)\b/i.test(t)) pon('Falta la información principal del informe: sin los documentos o las entrevistas no hay nada que entregar.', true);
    const m = t.match(/«[^»]*\b(?:o sea|bueno,|pues mira|eh,|¿no\?|a ver,|vale,)[^»]*»/i); if (m) pon(`Hay una frase hablada tal cual: ${m[0].slice(0, 90)}`);
    const ancha = Math.max(0, ...(o.columnas || [])); if (ancha > 7) pon(`Hay una tabla con ${ancha} columnas: no se lee bien. Como mucho, siete.`);
    if ((o.clave === 'iv:auditoria' || /^(est|mod):/.test(o.clave || '')) && !o.sector) pon('No se indica el sector de la empresa.', true);
    if (['iv:auditoria', 'iv:dinero'].includes(o.clave) && (o.sociedades || []).length > 1) { const L = llano(t), no = o.sociedades.filter((s) => !L.includes(llano(s))); if (no.length) pon(`Es un grupo y no se nombran todas sus sociedades. Faltan: ${no.join(', ')}.`, true); }
    if (o.sinDocumento) pon('Las cifras de la empresa están escritas a mano, sin su documento: suba las cuentas.', true);
    if (/^iv:prop/.test(o.clave || '') && !o.importe) pon('La propuesta no lleva los honorarios.', true);
    return F;
  };
  /* La nota: media de los cinco criterios. Con uno por debajo de 7 no pasa de 8; con un fallo comprobado, tampoco. Falta un criterio: sin nota */
  const nota = (ia, fallos) => {
    const c = {}; for (const [k] of CRIT) { const x = ia && ia.criterios ? +ia.criterios[k] : NaN; if (!isFinite(x) || x < 0 || x > 10) return null; c[k] = r1(x); }
    const v = Object.values(c); let n = v.reduce((a, b) => a + b, 0) / v.length; if (Math.min(...v) < 7) n = Math.min(n, 8); if ((fallos || []).length) n = Math.min(n, 8);
    return { n: Math.floor(n * 10 + 1e-9) / 10, c };
  };
  // Nombres propios de un texto: mayúscula que no abre frase
  const propios = (t) => (String(t || '').match(/(?<![.:!?¿¡«"\n]\s?|^\s*)\b[A-ZÁÉÍÓÚÑ][\p{L}]{2,}/gu) || []).map(llano);
  /* Qué párrafos nuevos valen. B: [{ i, t, fijo }] del documento; base: todo el documento. Como mucho un 40 % más largos (15 % en las hojas ya paginadas) */
  const cambios = (r, B, base) => {
    const L = llano(base), out = []; let fuera = 0;
    ((r && r.cambios) || []).forEach((x) => {
      const b = B.find((y) => y.i === +x.i), t = String(x.t || '').replace(/\s+/g, ' ').trim(); if (!b || t === b.t || out.some((y) => y.i === b.i)) return;
      const max = Math.max(b.fijo ? 60 : 160, b.t.length * (b.fijo ? 1.15 : 1.4)), W = new Set(L.split(' '));
      if (t.length < 12 || t.length > max || /[<>{}]/.test(t) || !PC.sinCifrasNuevas(t, base) || propios(t).some((p) => !W.has(p))) { fuera++; return; }
      out.push({ i: b.i, antes: b.t, t });
    });
    return { L: out, fuera };
  };
  const frases = (l, n) => (Array.isArray(l) ? l : []).map((x) => String(x || '').trim().slice(0, 300)).filter((x) => x.length > 5).slice(0, n);
  const instrucciones = (o, F) => `Usted es la persona que dirige ${o.empresa || 'la empresa'} y acaba de recibir ${tipo(o.clave) || 'un informe'} de su consultor. No es especialista en finanzas y va con prisa. Léalo entero y decida si se lo quedaría como está. Puntúe de 0 a 10, sin ser amable: ${CRIT.map(([k, n]) => `"${k}" (${n.toLowerCase()})`).join(', ')}. Un 9 es un documento que se puede entregar hoy sin tocar nada. En "fallos", lo que le haría desconfiar o no entender, en una frase cada uno. En "faltan", los datos o documentos que harían falta y que no se arreglan escribiendo mejor. En "cambios", los párrafos que hay que reescribir, con su número y el texto nuevo completo: de usted, en frases cortas, sin tecnicismos, sin superlativos y sin repetir lo que ya se dice en otro sitio. No añada cifras, nombres ni hechos que no estén en el documento, no quite advertencias y no cambie el sentido. Si algo no se puede arreglar así, no lo toque y dígalo en "faltan".${F.length ? ` Ya se ha comprobado que: ${F.map((x) => x.t).join(' ')}` : ''}`;
  const FORMA = `{"criterios":{${CRIT.map(([k]) => `"${k}":0`).join(',')}},"fallos":[""],"faltan":[""],"cambios":[{"i":1,"t":"párrafo reescrito"}]}`;
  const X = { tipo, MIN, VUELTAS, CRIT, TIPOS, FORMA, reglas, nota, cambios, frases, instrucciones };
  (raiz.Atalaya = raiz.Atalaya || {}).calidadCore = X;
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
