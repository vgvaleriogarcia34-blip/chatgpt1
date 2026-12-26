/* Atalaya 360° · Auditoría integral · Cruce de transcripciones y documentación de la cuenta
   · Varias transcripciones a la vez, cada una marcada como primera sesión (antes de la propuesta) o
     sesión de intervención (después de la aceptación), con su vista conjunta y las medias.
   · De las de primera sesión: síntomas a la foto, primera valoración de las constantes por el lenguaje
     y respuestas a las preguntas del guion (las que no aparecen se señalan para revisarlas).
   · Triaje: la documentación que ya está en la cuenta (simulador, sistema estratégico, personas y los
     documentos subidos) se lee por áreas y se mete en la hoja.
   · De las de intervención: acta, acuerdos y avances de cada objetivo para su sesión; los objetivos
     alimentan el orden del día de las sesiones siguientes y el informe de seguimiento.
   Se engancha a las vistas existentes (escucha, guion, constantes, triaje, plan, sesiones e informes). */
(function () {
  const A = window.Atalaya, V = A.interv;
  const { D, E, $, $$, esc, norm, uid, hoy, sumar, fCorta, fLarga, pl, guardar, toast, empresa, render, ir, VISTAS, cte, fraseObj } = V.int;
  const S = () => V.int.st();
  const P = () => A.platform;
  // Tres fases: el diagnóstico inicial (investigación previa a la venta, ligada a sus objetivos), la conversación
  // comercial con el prospecto (propuesta, condiciones, cierre) y las sesiones de trabajo una vez aceptada.
  const MOMENTO = { primera: 'Diagnóstico inicial · antes de la propuesta', comercial: 'Conversación comercial · propuesta y cierre', intervencion: 'Sesión de trabajo · tras la aceptación' };
  const FASE_N = { primera: 'Diagnóstico inicial', comercial: 'Comercial', intervencion: 'Sesión de trabajo' };

  /* ================= TRANSCRIPCIONES ================= */
  const parecido = (a, b) => { const A1 = new Set(palabras(a)), B1 = palabras(b); if (!A1.size) return 0; return B1.filter((w) => A1.has(w)).length / A1.size; };
  const VACIAS = new Set('para como cuando donde quien quienes cual cuales sobre entre desde hasta tiene tienen hacer hace haces estas estan esta este esto eso esos esas porque pero tambien todo todos todas mucho muchos poco cosa cosas tienes vamos puede pueden seria sería ahora antes despues después aqui aquí empresa tuyo tuya hemos habeis habéis decir dime cuentame cuéntame usted ustedes suyo suya digame cuenteme hableme'.split(' '));
  // Sin la «s» final, la pregunta del guion (de usted) y la que se dijo en la sesión (de tú o de usted) se reconocen igual: «quiere» y «quieres»
  const palabras = (t) => norm(t).split(/[^a-zñ]+/).filter((w) => w.length > 3 && !VACIAS.has(w)).map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
  // Las voces de la empresa: una sola fuente (escucha.js). Vacío si no se sabe quién es quién: entonces no se audita.
  const clientesDe = (tr) => E.empresaDe(tr);
  // ¿Primera sesión o intervención? Por lo que se dice y por el punto en que está la cuenta
  const adivinarMomento = (tr) => {
    const t = norm(tr.turnos.map((x) => x.t).join(' ')), ST = S();
    const marcas = ['como acordamos', 'la semana pasada', 'la ultima sesion', 'el plan', 'avance', 'avances', 'hemos hecho', 'tareas que', 'seguimiento', 'objetivo', 'el panel', 'la mesa de trabajo'].reduce((a, w) => a + (t.split(w).length - 1), 0);
    if (marcas >= 4) return 'intervencion';
    const com = ['propuesta', 'presupuesto', 'honorarios', 'precio', 'firmar', 'cuotas', 'variable', 'condiciones', 'inversion en la consultoria', 'cuanto cuesta'].reduce((a, w) => a + (t.split(w).length - 1), 0);
    if (com >= 5) return 'comercial';
    const aceptada = ST.propuesta && ST.propuesta.generada && ST.plan.acciones.length;
    return aceptada && ST.transcripciones.some((x) => x !== tr && (x.momento || 'primera') === 'primera') ? 'intervencion' : 'primera';
  };
  // La misma entrada que la Escucha (V.int.ingerir): quién es quién propuesto y pendiente de confirmar
  const nuevaTr = (nombre, texto, fecha, fase, o) => {
    const t = V.int.ingerir(nombre, texto, fecha, o); if (!t) return null;
    t.momento = MOMENTO[fase] ? fase : adivinarMomento(t); t.faseManual = !!MOMENTO[fase];
    return t;
  };
  const fechaDelNombre = (n) => { const m = String(n).match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/) || String(n).match(/(\d{2})[-_.](\d{2})[-_.](20\d{2})/); if (!m) return ''; return m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`; };

  /* Constantes estimadas por el lenguaje (las que no estima la escucha, por frecuencia de palabras) */
  const LEX_CTE = {
    pulso: ['pagar', 'pago', 'pagos', 'nominas', 'nómina', 'banco', 'poliza', 'póliza', 'cobrar', 'cobros', 'impago', 'impagos', 'caja', 'liquidez', 'deuda', 'prestamo', 'préstamo', 'descubierto'],
    respiracion: ['no llegamos', 'no damos abasto', 'horas extra', 'saturad', 'agotad', 'quemad', 'sobrecarga', 'faltan manos', 'no tengo gente', 'a tope', 'desbordad'],
    reflejos: ['ya veremos', 'no se', 'no lo se', 'depende', 'lo pensare', 'mas adelante', 'cuando se pueda', 'esperar', 'dudas', 'no me decido', 'lo dejamos']
  };
  const estimar = (tr) => {
    const set = clientesDe(tr); if (!set.size) return {};
    const txt = norm(tr.turnos.filter((x) => set.has(x.h)).map((x) => x.t).join(' ')), tot = Math.max(1, txt.split(/\s+/).length);
    const out = Object.assign({}, (tr.analisis && tr.analisis.estimadas) || {}); // aquí ya se sabe quién es la empresa
    Object.keys(LEX_CTE).forEach((k) => { const n = LEX_CTE[k].reduce((a, w) => a + (txt.split(w).length - 1), 0), por1000 = (n / tot) * 1000; out[k] = Math.max(1, Math.min(5, Math.round(1 + (por1000 / 8) * 4))); });
    return out;
  };
  const deMomento = (m) => S().transcripciones.filter((t) => (t.momento || 'primera') === m && t.usar !== false);
  // Vista conjunta: todas las transcripciones de un momento como si fueran una (las medias quedan ponderadas por lo que habla el empresario)
  // (nuevas: solo transcripciones con papeles fiables, para valorar algo nuevo; sin ese parámetro, lo que se enseña)
  const conjunta = (m, nuevas) => {
    const l = deMomento(m).filter(nuevas ? E.fiable : E.auditable); if (!l.length) return null; // sin saber quién es la empresa, no cuenta
    const turnos = l.flatMap((t) => { const set = clientesDe(t); return t.turnos.map((x) => ({ h: set.has(x.h) ? '__cliente' : '__otro', t: x.t })); });
    const an = E.analizar({ turnos, hablantes: [{ n: '__cliente', palabras: 1 }, { n: '__otro', palabras: 0 }] }, ['__cliente']);
    const est = {}; D.CONSTANTES.forEach((c) => { const v = l.map((t) => estimar(t)[c.id]).filter(Boolean); if (v.length) est[c.id] = Math.round(v.reduce((a, x) => a + x, 0) / v.length); });
    const media = (f) => l.reduce((a, t) => a + f(t), 0) / l.length;
    return { n: l.length, an, est, palabras: l.reduce((a, t) => a + ((t.analisis && t.analisis.palabras) || 0), 0), huecosMedia: media((t) => (t.analisis ? t.analisis.huecos.filter((h) => h.peso).length : 0)), yoMedia: media((t) => (t.analisis ? t.analisis.yo : 0)), nosMedia: media((t) => (t.analisis ? t.analisis.nos : 0)), pctMedia: media((t) => (t.analisis ? t.analisis.pctCliente : 0)) };
  };

  /* Síntomas a la foto */
  const aSintomas = (tr) => {
    const ST = S(), ya = new Set(ST.sintomas.map((s) => norm(s.cita || s.t))); let n = 0;
    if (!E.fiable(tr)) return 0; // sin quién es quién fiable no se lleva nada a la foto (ni del análisis guardado)
    ((tr.analisis && tr.analisis.sugeridos) || []).forEach((s) => { if (ya.has(norm(s.cita))) return; ya.add(norm(s.cita)); ST.sintomas.push(Object.assign({ id: uid(), gravedad: 3 }, s, { origen: 'transcripcion', tr: tr.id })); n++; });
    return n;
  };
  /* Primera valoración de las constantes: rellena las vacías con la media del lenguaje */
  const aConstantes = (forzar) => {
    const ST = S(), c = conjunta('primera', true); if (!c) return 0; ST.cteOrigen = ST.cteOrigen || {}; ST.cteLenguaje = c.est; let n = 0;
    D.CONSTANTES.forEach((k) => { if (c.est[k.id] && (forzar || !cte(k.id) || ST.cteOrigen[k.id] === 'lenguaje')) { if (ST.constantes[k.id] !== c.est[k.id]) n++; ST.constantes[k.id] = c.est[k.id]; ST.cteOrigen[k.id] = 'lenguaje'; } });
    return n;
  };
  /* Respuestas a las preguntas del guion desde las transcripciones */
  /* La voz del consultor fuera de las respuestas.
     Aunque la grabadora meta frases del consultor en el turno del empresario (pasa a menudo cuando hablan
     seguido), cada respuesta se limpia frase a frase: fuera las preguntas, lo que explica o propone el consultor
     (la sesión, la propuesta, la auditoría, «como os he comentado», «te explico»…) y la pregunta del guion leída. */
  const VOZ_CONS = E.VOZ_CONS;
  const frasesR = (t) => D.frases(t, { preg: true });
  const esDelConsultor = (f, q) => VOZ_CONS.test(norm(f)) || (q && parecido(q, f) >= 0.5);
  const soloEmpresa = (t, q) => frasesR(t).filter((f) => !esDelConsultor(f, q)).join(' ').replace(/\s+/g, ' ').trim();
  const descartada = (t) => { const d = S().sesion.descartadas || []; const n = norm(t); return d.some((x) => x && (n.includes(x) || x.includes(n.slice(0, 60)))); };
  const responderGuion = () => {
    const ST = S(), s = ST.sesion, todas = deMomento('primera'), trs = todas.filter(E.fiable); s.respuestas = s.respuestas || {}; s.notas = s.notas || {}; s.hechas = s.hechas || {};
    // Las transcripciones sin quién es quién no responden nada, pero tampoco se borra lo que ya salió de ellas
    const dudosas = todas.filter((t) => !E.fiable(t)), deDudosa = (r) => !!r && (dudosas.some((t) => t.id === r.tr) || (!!r.cita && dudosas.some((t) => E.citaEnTurno(r.cita, t) >= 0)));
    let n = 0; const sin = [];
    D.GUION.forEach((b) => b.p.forEach((p, i) => {
      const k = b.id + ':' + i; if (s.respuestas[k] && s.respuestas[k].origen === 'claude') { if ((citaDeEmpresa(s.respuestas[k].cita, trs) || deDudosa(s.respuestas[k])) && !descartada(s.respuestas[k].t)) return; delete s.respuestas[k]; if (s.auto && s.auto[k]) delete s.notas[k]; }
      let mejor = null;
      trs.forEach((tr) => {
        const set = clientesDe(tr);
        // 1. El consultor hizo una pregunta parecida: la respuesta es lo que dice después el empresario
        tr.turnos.forEach((x, j) => { if (set.has(x.h)) return; const sc = parecido(p.q, x.t); if (sc >= 0.34 && (!mejor || sc + 1 > mejor.sc)) { const sig = []; for (const y of tr.turnos.slice(j + 1, j + 4)) { if (!set.has(y.h)) break; sig.push(y.t); } const resp = soloEmpresa(sig.slice(0, 2).join(' '), p.q); if (resp.split(/\s+/).length >= 4 && !descartada(resp)) mejor = { sc: sc + 1, t: resp, tr: tr.id, conf: 'alta' }; } });
        // 2. Si no, lo que dice el empresario que más encaja con la pregunta y lo que hay que escuchar
        if (!mejor || mejor.conf !== 'alta') { const claves = [...new Set(palabras(p.q + ' ' + p.oye))]; tr.turnos.filter((x) => set.has(x.h)).forEach((x) => { const t = soloEmpresa(x.t, p.q); if (t.split(/\s+/).length < 4 || descartada(t)) return; const w = new Set(palabras(t)), sc = claves.filter((c) => w.has(c)).length; if (sc >= 5 && (!mejor || sc / 10 > mejor.sc)) mejor = { sc: sc / 10, t, tr: tr.id, conf: 'media' }; }); }
      });
      if (mejor) {
        const corto = mejor.t.length > 420 ? mejor.t.slice(0, 417).replace(/\s\S*$/, '') + '…' : mejor.t;
        s.respuestas[k] = { t: corto, tr: mejor.tr, conf: mejor.conf, origen: 'transcripcion' };
        if (!s.notas[k] || s.auto && s.auto[k]) { s.notas[k] = '«' + corto + '»'; s.auto = s.auto || {}; s.auto[k] = true; }
        s.hechas[k] = true; n++;
      } else { if (deDudosa(s.respuestas[k])) return; if (s.respuestas[k] && s.respuestas[k].origen === 'transcripcion') delete s.respuestas[k]; if (s.auto && s.auto[k]) { delete s.notas[k]; delete s.auto[k]; s.hechas[k] = false; } sin.push(k); }
    }));
    s.sinRespuesta = sin;
    // Los objetivos no salen de una sola respuesta: los saca V.objSmart de todo lo que dice el empresario en las transcripciones del día
    return { n, sin };
  };
  // Una cita es de la empresa si aparece en un turno del empresario y no suena a consultor
  const citaDeEmpresa = (cita, trs) => !esDelConsultor(cita || '') && E.citaDeEmpresa(cita, trs);
  const responderConClaude = async () => {
    const v = A.ia ? await A.ia.asegurar('Responder el guion desde la transcripción') : null; if (!v) return null;
    const ST = S(), trs = deMomento('primera').filter(E.fiable); if (!trs.length) return null;
    const preguntas = D.GUION.flatMap((b) => b.p.map((p, i) => ({ k: b.id + ':' + i, q: p.q })));
    const texto = trs.map((t) => `### ${t.nombre} (${t.fecha})\n` + E.textoConRoles(t)).join('\n\n').slice(0, 120000);
    const j = await A.ia.json(`Eres consultor de pymes. Con las transcripciones de la primera sesión con el empresario, responde cada pregunta del guion solo con lo que dijo la EMPRESA (las líneas marcadas EMPRESA). Nunca uses lo que dice el CONSULTOR ni las líneas OTRO: sus preguntas, explicaciones, la propuesta, la metodología o frases como «como os he comentado»; si la grabadora ha mezclado en una línea de EMPRESA frases que son claramente del consultor, ignóralas. La cita literal tiene que ser palabras de la EMPRESA. Responde aunque la pregunta no se hiciera con esas palabras: busca la parte de la conversación que encaja con lo que pregunta. Respuesta breve en tercera persona y una cita literal que la respalde. Si no hay nada que responda una pregunta, no la incluyas. Devuelve JSON: {"respuestas":[{"k":"","respuesta":"","cita":""}]}.\nPreguntas: ${JSON.stringify(preguntas)}\n\nTranscripciones:\n${texto}`, { max: 16000 });
    const s = ST.sesion; s.respuestas = s.respuestas || {}; s.auto = s.auto || {}; let n = 0;
    ((j && j.respuestas) || []).forEach((r) => { if (!r.k || !r.respuesta || !citaDeEmpresa(r.cita, trs) || descartada(r.respuesta)) return; s.respuestas[r.k] = { t: r.respuesta, cita: r.cita || '', conf: 'alta', origen: 'claude' }; if (!s.notas[r.k] || s.auto[r.k]) { s.notas[r.k] = r.respuesta + (r.cita ? ` — «${r.cita}»` : ''); s.auto[r.k] = true; } s.hechas[r.k] = true; n++; });
    const todas = preguntas.map((x) => x.k); s.sinRespuesta = todas.filter((k) => !s.respuestas[k]);
    return n;
  };

  /* Sesiones de intervención: acta, acuerdos y avances de los objetivos */
  const objetivosVivos = () => { const ST = S(), l = (ST.objetivos || []).filter((o) => o.especifica || o.dice).map((o, i) => ({ id: 'o:' + o.id, n: 'O' + (i + 1), t: o.especifica || o.dice, ind: o.indicador, actual: o.actual, valor: o.valor, unidad: o.unidad, como: o.como })); const pr = ST.propuesta; if (pr && pr.inv && pr.inv.variable && pr.inv.variable.on) (pr.inv.objetivos || []).forEach((o, i) => { if (o.t && !l.some((x) => norm(x.t) === norm(o.t))) l.push({ id: 'v:' + i, n: 'V' + (i + 1), t: o.t, ind: '', como: o.accion, peso: o.peso, tramos: o.tramos }); }); return l; };
  const sesionPara = (tr) => {
    const ST = S(); let s = ST.sesiones.find((x) => x.id === tr.sesion);
    if (!s) s = ST.sesiones.filter((x) => x.tipo !== 'contacto').sort((a, b) => Math.abs(new Date(a.fecha) - new Date(tr.fecha)) - Math.abs(new Date(b.fecha) - new Date(tr.fecha)))[0];
    if (!s || Math.abs(new Date(s.fecha) - new Date(tr.fecha)) > 9 * 864e5) { s = { id: uid(), tipo: 'seguimiento', fecha: tr.fecha, hora: '09:00', dur: 90, obj: 'Sesión de intervención (desde la transcripción «' + tr.nombre + '»).', acta: '', acuerdos: [] }; ST.sesiones.push(s); ST.sesiones.sort((a, b) => a.fecha.localeCompare(b.fecha)); }
    tr.sesion = s.id; return s;
  };
  const frasesDe = (t) => D.frases(t, { min: 4 });
  // Fecha de un acuerdo dicha en relativo («el viernes», «el martes», «el 30», «mañana», «la semana que viene»…) desde la fecha de la sesión
  const DIAS_S = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], MESES_A = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fechaRel = (f, base) => {
    const n = norm(f), b = new Date((base || hoy()) + 'T12:00:00'), iso = (d) => d.toISOString().slice(0, 10); let m;
    if ((m = n.match(/\b(?:el (?:dia )?)?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/))) { const d = new Date(b.getFullYear(), MESES_A.indexOf(m[2]), +m[1], 12); if (d < b) d.setFullYear(d.getFullYear() + 1); return iso(d); }
    if (/\bpasado manana\b/.test(n)) return sumar(base, 2);
    if (/\bmanana\b/.test(n) && !/\bpor la manana\b/.test(n)) return sumar(base, 1);
    if ((m = n.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/))) { const dd = (DIAS_S.indexOf(m[1]) - b.getDay() + 7) % 7 || 7; return sumar(base, dd + (/\b(de la semana que viene|de la proxima semana)\b/.test(n) && dd < 7 ? 7 : 0)); }
    if ((m = n.match(/\bel (?:dia )?(\d{1,2})\b(?! (?:de |por |%|euros|horas|personas|dias))/)) && +m[1] >= 1 && +m[1] <= 31) { const d = new Date(b.getFullYear(), b.getMonth(), +m[1], 12); if (d <= b) d.setMonth(d.getMonth() + 1); return iso(d); }
    if ((m = n.match(/\ben (\d{1,2}|dos|tres|cuatro|cinco|diez|quince) dias\b/))) return sumar(base, { dos: 2, tres: 3, cuatro: 4, cinco: 5, diez: 10, quince: 15 }[m[1]] || +m[1]);
    if (/\b(fin|final) de(l)? mes\b/.test(n)) return iso(new Date(b.getFullYear(), b.getMonth() + 1, 0, 12));
    if (/\b(semana que viene|proxima semana)\b/.test(n)) return sumar(base, 7);
    if (/\b(quincena|dos semanas|quince dias)\b/.test(n)) return sumar(base, 14);
    if (/\b(mes que viene|proximo mes)\b/.test(n)) return sumar(base, 30);
    return '';
  };
  const extraerIntervencion = (tr) => {
    const s = sesionPara(tr), set = clientesDe(tr), todo = tr.turnos.map((x) => ({ h: x.h, f: frasesDe(x.t) })).flatMap((x) => x.f.map((f) => ({ h: x.h, f })));
    const RE_ACU = /\b(vamos a|queda(mos)? en|acordamos|te encargas|se encarga|para el (lunes|martes|miercoles|miércoles|jueves|viernes|dia|día|proximo|próximo)|antes del|la semana que viene|hay que|tienes que|tiene que|me comprometo|lo dejamos)\b/i;
    // Lo que dice el consultor solo es acuerdo si lo cierra («quedamos en», «te encargas»…); sus preguntas nunca
    const RE_ACU_F = /\b(queda(mos)? en|acordamos|acordado|te encargas|se encarga|me comprometo|lo dejamos)\b/i;
    // Personas conocidas: quien habla, los asistentes, el consultor y el equipo de la propuesta
    const ST0 = S(), conocidas = [...new Set([].concat((tr.hablantes || []).map((x) => x.n), Object.values(tr.nombres || {}).map((x) => x.n), String(ST0.sesion.asistentes || '').split(/[,;\/]| y /), ST0.sesion.consultor || '', ((ST0.propuesta && ST0.propuesta.equipo && ST0.propuesta.equipo.items) || []).map((x) => x.n)).map((x) => String(x || '').trim().split(/\s+/)[0]).filter((x) => x && x.length > 2 && /^[A-ZÁÉÍÓÚÑ]/.test(x) && !/^(hablante|speaker|persona|consultor|interlocutor)/i.test(x)))];
    const FUT = /\b[a-záéíóúñ]+(ará|erá|irá|arán|erán|irán)(?![\wÀ-ÿ])/i, NO_NOM = /^(Ahora|Luego|Vale|Bueno|Pues|También|Tambien|Entonces|Eso|Esto|Esta|Este|Todo|Nada|Mañana|Hoy|Ya|Yo|Nosotros|El|La|Los|Las|Lo|Un|Una|Si|No|Para|Con|En|De|Que|Y|Pero|Cuando|Antes|Después|Despues)$/;
    const respDe = (f, h) => { const k = conocidas.find((c) => new RegExp('(^|[^\\wÀ-ÿ])' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\wÀ-ÿ]|$)').test(f)); if (k) return k; const m = f.match(/^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)\s+(?:se encarga|revisar|llamar|prepar|hablar|enviar|mandar|hacer|traer|pasar|cerrar|firmar|[a-záéíóúñ]+(?:ará|erá|irá))/); if (m && !NO_NOM.test(m[1])) return m[1]; if (/\b(me comprometo|me encargo|lo hago yo|lo preparo yo)\b/i.test(f) && set.has(h)) return String(h).split(/\s+/)[0]; return ''; };
    const esAcuerdo = (x) => { const f = x.f.trim(); if (/\?["»”)]*$/.test(f) || /^[¿]/.test(f)) return false; const fuerte = RE_ACU_F.test(f), compromiso = RE_ACU.test(f) || (FUT.test(f) && (!!respDe(f, x.h) || !!fechaRel(f, s.fecha))); return set.has(x.h) ? compromiso : fuerte; };
    const RE_AV = /\b(ya (esta|está|tenemos|hemos)|hemos (hecho|terminado|conseguido|implantado|empezado)|funciona|se ha (hecho|cerrado)|lo tenemos|completad|terminad)\b/i;
    const RE_BLQ = /\b(no (hemos|he) podido|no ha dado tiempo|bloquead|pendiente|se ha retrasado|no se ha hecho|falta|problema)\b/i;
    const vistos = new Set(), acuerdos = todo.filter((x) => esAcuerdo(x) && !vistos.has(x.f) && vistos.add(x.f)).slice(0, 10);
    const noPregunta = (f) => !/\?["»”)]*\s*$/.test(f.trim()) && !/^¿/.test(f.trim());
    const avances = [...new Set(todo.filter((x) => RE_AV.test(x.f) && noPregunta(x.f)).map((x) => x.f))].slice(0, 8);
    const bloqueos = [...new Set(todo.filter((x) => RE_BLQ.test(x.f) && noPregunta(x.f)).map((x) => x.f))].slice(0, 6);
    const objs = objetivosVivos().map((o) => { const k = [...new Set(palabras(o.t + ' ' + (o.ind || '') + ' ' + (o.como || '')))]; const men = todo.filter((x) => { const w = new Set(palabras(x.f)); return k.filter((c) => w.has(c)).length >= 2; }).map((x) => x.f).slice(0, 3); return { id: o.id, n: o.n, t: o.t, men }; }).filter((o) => o.men.length);
    s.acuerdos = s.acuerdos || []; const ya = new Set(s.acuerdos.map((a) => norm(a.t)));
    acuerdos.forEach((x) => { const a = x.f; if (!ya.has(norm(a))) s.acuerdos.push({ t: a.length > 160 ? a.slice(0, 157) + '…' : a, resp: respDe(a, x.h), fecha: fechaRel(a, s.fecha) || sumar(s.fecha, 14), tr: tr.id }); });
    s.avances = (s.avances || []).filter((x) => x.tr !== tr.id).concat(objs.map((o) => ({ oid: o.id, n: o.n, t: o.t, texto: o.men.join(' '), tr: tr.id })));
    const resumen = [avances.length ? 'Avances contados por la dirección: ' + avances.slice(0, 4).join(' ') : '', bloqueos.length ? 'Obstáculos: ' + bloqueos.slice(0, 3).join(' ') : ''].filter(Boolean).join('\n') || (acuerdos.length ? '' : 'La sesión no dejó avances ni acuerdos nuevos.');
    // Cada conversación deja su resumen en el acta una sola vez (antes se reconocía por el rótulo «Desde «nombre»»)
    s.actaDe = s.actaDe || [];
    if (resumen && !s.actaDe.includes(tr.id) && !String(s.acta || '').includes('Desde «' + tr.nombre + '»') && !String(s.acta || '').includes(resumen)) { s.acta = (s.acta ? s.acta + '\n\n' : '') + resumen; s.actaDe.push(tr.id); }
    tr.extraido = new Date().toISOString();
    return { s, acuerdos: acuerdos.length, avances: objs.length };
  };

  /* Datos reales: al subir las transcripciones de una empresa, ningún mundo usa ya los datos de ejemplo */
  const aDatosReales = async () => {
    const p = P(); if (!p || !p.activarModoReal) return false;
    const nueva = await p.activarModoReal('auditoria');
    try {
      const sim = await p.loadData('simulador');
      if (A.simEsEjemplo && A.simEsEjemplo(sim) && A.simVacio) { const e = p.empresas.activa(); await p.saveData('simulador', A.simVacio(e && e.nombre !== 'Mi empresa' ? e.nombre : '', (sim && sim.sector) || (e && e.sector) || 'industria')); }
    } catch (x) { /* sin simulador */ }
    if (nueva) toast('Empresa en datos reales: los mundos sin datos subidos se quedan a cero y piden sus datos.');
    return nueva;
  };
  const MUNDOS_DATOS = [
    { id: 'simulador', n: 'Simulador (finanzas y caja)', href: 'app.html#empresa', pide: 'Cuentas anuales o balance y cuenta de resultados' },
    { id: 'estrategia', n: 'Sistema estratégico (clientes, ventas, compras, cobros…)', href: 'estrategia.html#origen', pide: 'Listado de clientes y ventas, compras, cobros y tesorería' },
    { id: 'personas', n: 'Personas y equipos', href: 'personas.html', pide: 'Plantilla, puestos y equipos' }
  ];
  const estadoDatos = async () => {
    const sim = await cargar('simulador', 'atalaya.v1'), est = await cargar('estrategia', 'atalaya.estrategia.v1'), per = await cargar('personas', 'atalaya.personas.v1');
    const simOk = !!(sim && sim.empresa && sim.ejemplo === false && !sim.sinDatos && +sim.empresa.ventas > 0);
    const mods = est ? Object.keys(est).filter((k) => !['origen', 'evolucion', 'impuestos', 'valoracion', 'lean', 'sim'].includes(k) && est[k] && typeof est[k] === 'object' && est[k].ejemplo === false && !est[k].__vacio) : [];
    const docs = est && est.origen && Array.isArray(est.origen.docs) ? est.origen.docs.length : 0;
    const nPer = per && Array.isArray(per.personas) ? per.personas.length : 0;
    return { simulador: { ok: simOk, det: simOk ? 'Cuentas cargadas' : 'A cero: faltan las cuentas' }, estrategia: { ok: docs > 0 || mods.length > 0, det: docs ? pl(docs, 'documento subido', 'documentos subidos') : mods.length ? pl(mods.length, 'módulo con datos', 'módulos con datos') : 'A cero: faltan los datos' }, personas: { ok: nPer > 0, det: nPer ? pl(nPer, 'persona', 'personas') : 'Sin personas dadas de alta' } };
  };
  const tarjetaDatos = (host) => {
    if (!P() || !P().modoReal || !P().modoReal()) return;
    const sec = document.createElement('section'); sec.className = 'glass pad stack iv-reales'; sec.innerHTML = '<div class="eyebrow">Datos reales de la empresa</div><small class="muted">Leyendo…</small>';
    host.prepend(sec);
    estadoDatos().then((st) => {
      const falta = MUNDOS_DATOS.filter((m) => !st[m.id].ok).length;
      sec.innerHTML = `<div class="row"><div><div class="eyebrow">Datos reales de la empresa</div><small class="muted">Esta empresa trabaja con datos reales${P().empresas.activa().datosRealesDesde ? ' desde el ' + fLarga(P().empresas.activa().datosRealesDesde) : ''}: ningún mundo usa los datos de ejemplo. ${falta ? `Faltan datos en ${pl(falta, 'mundo', 'mundos')}; pídaselos a la empresa y súbalos.` : 'Todos los mundos tienen datos subidos.'}</small></div></div>
        <ul class="iv-dl">${MUNDOS_DATOS.map((m) => `<li class="${st[m.id].ok ? 'ok' : 'stop'}"><span>${st[m.id].ok ? '✓' : '○'} <a href="${m.href}">${esc(m.n)}</a>${st[m.id].ok ? '' : ` · <small>pedir: ${esc(m.pide)}</small>`}</span><b>${esc(st[m.id].det)}</b></li>`).join('')}</ul>`;
    }).catch(() => sec.remove());
  };

  /* Procesar lo nuevo: cada transcripción según su momento */
  const procesar = (nuevas) => {
    aDatosReales().then((n) => { if (n) render(); });
    let sin = 0, ctes = 0, resp = null; const ses = [];
    // Primero las de primera sesión (síntomas, constantes, guion y sus objetivos); después las de intervención, que ya ven los objetivos
    nuevas.filter((t) => (t.momento || 'primera') === 'primera').forEach((t) => { sin += aSintomas(t); });
    if (nuevas.some((t) => (t.momento || 'primera') === 'primera')) { ctes = aConstantes(false); resp = responderGuion(); }
    nuevas.filter((t) => t.momento === 'intervencion' && E.fiable(t)).forEach((t) => ses.push(extraerIntervencion(t)));
    guardar();
    const partes = [];
    if (sin) partes.push(pl(sin, 'síntoma nuevo', 'síntomas nuevos') + ' en la foto');
    if (ctes) partes.push(pl(ctes, 'constante valorada', 'constantes valoradas') + ' por el lenguaje');
    if (resp) partes.push(`${resp.n} de ${resp.n + resp.sin.length} preguntas del guion con respuesta${resp.sin.length ? ` (${resp.sin.length} sin respuesta)` : ''}`);
    ses.forEach((x) => partes.push(`sesión del ${fCorta(x.s.fecha)}: ${pl(x.acuerdos, 'acuerdo', 'acuerdos')} y avances de ${pl(x.avances, 'objetivo', 'objetivos')}`));
    return partes;
  };

  /* ---------- Vista: escucha con varias transcripciones ---------- */
  const escucha0 = VISTAS.escucha;
  VISTAS.escucha = (host) => {
    escucha0(host);
    tarjetaDatos(host);
    const ST = S(), f = $('#ivFile', host);
    const fase = () => { const x = $('#ivFase', host); return x ? x.value : 'primera'; };
    if (f) { const lb = f.closest('label'); if (lb && !$('#ivFase', host)) lb.insertAdjacentHTML('beforebegin', `<label class="small iv-fase">Fase<select class="input" id="ivFase">${Object.keys(MOMENTO).map((k) => `<option value="${k}" ${k === (S().faseSubida || 'primera') ? 'selected' : ''}>${esc(MOMENTO[k])}</option>`).join('')}<option value="auto">Que lo decida Atalaya por el contenido</option></select></label>`); const fs = $('#ivFase', host); if (fs) fs.onchange = () => { S().faseSubida = fs.value; }; }
    if (f) { f.multiple = true; const lab = f.closest('label'); if (lab && lab.firstChild && lab.firstChild.nodeType === 3) lab.firstChild.textContent = 'Subir archivos (uno o varios)';
      f.onchange = async (e) => { const files = [...e.target.files], nuevas = []; for (const fl of files) { try { const t = nuevaTr(fl.name.replace(/\.[^.]+$/, ''), await E.leerArchivo(fl), fechaDelNombre(fl.name), fase()); if (t) nuevas.push(t); else toast(`«${fl.name}»: no tiene texto.`); } catch (x) { toast(`«${fl.name}»: ${x.message}`); } } if (!nuevas.length) return; const r = V.cruce.procesar(nuevas); render(); const pend = nuevas.filter((t) => !E.auditable(t)).length; if (nuevas.length === 1) { V.int.avisoIngreso(nuevas[0]); return; } toast(`${pl(nuevas.length, 'transcripción leída', 'transcripciones leídas')}${r.length ? ': ' + r.join('; ') : ''}.${pend ? ` ${pl(pend, 'queda', 'quedan')} sin auditar hasta que confirme quién es quién.` : ''} Revise el momento de cada una.`, pend ? 'warn' : 'ok'); }; }
    const ta = $('#ivTrAdd', host); if (ta) { const o = ta.onclick; ta.onclick = () => { const n0 = ST.transcripciones.length, fz = fase(); o(); const nuevas = S().transcripciones.slice(n0); nuevas.forEach((t) => { t.momento = MOMENTO[fz] ? fz : adivinarMomento(t); t.faseManual = !!MOMENTO[fz]; }); if (nuevas.length) { const r = V.cruce.procesar(nuevas); render(); if (r.length) toast(r.join('; ') + '.'); } }; }
    if (!ST.transcripciones.length) return;
    const c1 = conjunta('primera'), c2 = deMomento('intervencion');
    const sec = document.createElement('section'); sec.className = 'glass pad stack iv-cuenta';
    sec.innerHTML = `<div class="row"><div><div class="eyebrow">Transcripciones de la cuenta</div><small class="muted">Cada una en su fase: las del <b>diagnóstico inicial</b> alimentan la foto, las constantes, el guion y los objetivos; las <b>comerciales</b> (propuesta y cierre) se guardan en el histórico sin mezclarse con el diagnóstico; las de <b>sesiones de trabajo</b>, el acta, los acuerdos y el avance de los objetivos.</small></div><span class="spacer"></span><button class="btn small" id="ivReap">Volver a aplicar a síntomas, constantes y guion</button></div>
      <div class="table-wrap"><table class="ms-tab"><thead><tr><th style="text-align:left">Transcripción</th><th>Fecha</th><th>Fase</th><th>Palabras del cliente</th><th>Huecos</th><th>Yo / nosotros</th><th>Sesión</th><th>En medias</th></tr></thead><tbody>${ST.transcripciones.map((t0) => { const t = E.auditable(t0) ? t0 : Object.assign({}, t0, { analisis: null }); return t; }).map((t) => `<tr data-tr="${t.id}"><td style="text-align:left"><b>${esc(t.nombre)}</b>${E.sinEtiquetas(t) ? ' <small class="iv-rolest stop">Sin hablantes separados</small>' : E.rolesOk(t) ? '' : ' <small class="iv-rolest warn">Roles sin confirmar</small>'}</td><td><input class="input" type="date" data-tk="fecha" value="${esc(t.fecha)}"></td><td><select class="input" data-tk="momento">${Object.keys(MOMENTO).map((k) => `<option value="${k}" ${(t.momento || 'primera') === k ? 'selected' : ''}>${FASE_N[k]}</option>`).join('')}</select></td><td>${t.analisis ? t.analisis.palabras.toLocaleString('es-ES') + ' · ' + t.analisis.pctCliente + ' %' : '—'}</td><td>${t.analisis ? t.analisis.huecos.filter((h) => h.peso).length + '/7' : '—'}</td><td>${t.analisis ? t.analisis.yo + '/' + t.analisis.nos : '—'}</td><td>${(t.momento || 'primera') === 'intervencion' ? `<select class="input" data-tk="sesion"><option value="">Automática</option>${ST.sesiones.filter((x) => x.tipo !== 'contacto').map((x) => `<option value="${x.id}" ${t.sesion === x.id ? 'selected' : ''}>${fCorta(x.fecha)} · ${esc(D.TIPOS_SESION[x.tipo] || x.tipo)}</option>`).join('')}</select>` : '—'}</td><td><input type="checkbox" data-tk="usar" ${t.usar !== false ? 'checked' : ''}></td></tr>`).join('')}</tbody></table></div>
      ${c1 ? `<div class="eyebrow">Vista conjunta · ${pl(c1.n, 'transcripción', 'transcripciones')} de primera sesión</div><div class="iv-kp"><div><span>Palabras del empresario</span><b>${c1.palabras.toLocaleString('es-ES')}</b></div><div><span>Huecos con cita (conjunto)</span><b>${c1.an.huecos.filter((h) => h.peso).length}/7</b></div><div><span>Huecos por sesión (media)</span><b>${c1.huecosMedia.toLocaleString('es-ES', { maximumFractionDigits: 1 })}</b></div><div><span>Yo / nosotros (media)</span><b>${Math.round(c1.yoMedia)}/${Math.round(c1.nosMedia)}</b></div><div><span>Habla el empresario (media)</span><b>${Math.round(c1.pctMedia)} %</b></div></div>
        <div class="small"><b>Constantes por el lenguaje (media):</b> ${D.CONSTANTES.map((c) => `${esc(c.n)} ${c1.est[c.id] || '—'}`).join(' · ')}</div>
        <div class="small"><b>Huecos que más se repiten:</b> ${c1.an.huecos.filter((h) => h.peso).sort((a, b) => b.peso - a.peso).slice(0, 4).map((h) => `${esc(h.n)} (${h.peso})`).join(' · ') || '—'}</div>` : ''}
      ${c2.length ? `<div class="small"><b>${pl(c2.length, 'sesión de intervención', 'sesiones de intervención')}:</b> ${c2.map((t) => `${esc(t.nombre)} → ${(() => { const s = ST.sesiones.find((x) => x.id === t.sesion); return s ? 'sesión del ' + fCorta(s.fecha) : 'sin vincular'; })()}${t.extraido ? '' : ' (sin extraer)'}`).join(' · ')} <button class="btn ghost small" id="ivExtInt">Extraer acta, acuerdos y avances</button></div>` : ''}`;
    const ancla = host.querySelector(':scope > .grid'); if (ancla && ancla.nextSibling) host.insertBefore(sec, ancla.nextSibling); else host.appendChild(sec);
    $$('tr[data-tr]', sec).forEach((tr) => { const t = ST.transcripciones.find((x) => x.id === tr.dataset.tr); $$('[data-tk]', tr).forEach((i) => (i.onchange = () => { const k = i.dataset.tk; t[k] = i.type === 'checkbox' ? i.checked : i.value; if (k === 'momento' && t.momento === 'intervencion' && !t.extraido && E.fiable(t)) extraerIntervencion(t); if (k === 'sesion' && E.fiable(t)) { t.extraido = null; extraerIntervencion(t); } guardar(); render(); })); });
    $('#ivReap', sec).onclick = () => { const r = []; let n = 0; deMomento('primera').forEach((t) => (n += aSintomas(t))); if (n) r.push(pl(n, 'síntoma nuevo', 'síntomas nuevos')); const c = aConstantes(false); if (c) r.push(pl(c, 'constante', 'constantes') + ' por el lenguaje'); const g = responderGuion(); r.push(`${g.n} preguntas con respuesta, ${g.sin.length} sin respuesta`); guardar(); render(); toast(r.join('; ') + '.'); };
    const ei = $('#ivExtInt', sec); if (ei) ei.onclick = () => { const r = deMomento('intervencion').filter(E.fiable).map((t) => extraerIntervencion(t)); guardar(); render(); toast(r.map((x) => `sesión del ${fCorta(x.s.fecha)}: ${pl(x.acuerdos, 'acuerdo', 'acuerdos')}`).join('; ') + '.'); };
  };

  /* ---------- Vista: guion con las respuestas de la transcripción ---------- */
  const guion0 = VISTAS.guion;
  VISTAS.guion = (host) => {
    guion0(host);
    const ST = S(), s = ST.sesion, R = s.respuestas || {}, sin = s.sinRespuesta || [], hay = deMomento('primera').length;
    if (!hay && !Object.keys(R).length) return;
    const nPreg = D.GUION.reduce((a, b) => a + b.p.length, 0), con = Object.keys(R).length;
    const card = document.createElement('section'); card.className = 'glass pad stack iv-desde';
    const qtext = (k) => { const [b, i] = k.split(':'); const bl = D.GUION.find((x) => x.id === b); return bl ? bl.p[+i].q : k; };
    card.innerHTML = `<div class="row"><div><div class="eyebrow">Respuestas desde la transcripción</div><small class="muted">${con} de ${nPreg} preguntas con respuesta en ${pl(hay, 'transcripción', 'transcripciones')} de primera sesión. Las respuestas se escriben en las notas de cada pregunta (marcadas «De la transcripción») y puede corregirlas.</small></div><span class="spacer"></span><button class="btn small" id="ivGRe">Volver a responder</button><button class="btn ghost small" id="ivGIA">Responder con Claude</button></div>
      ${sin.length ? `<div class="iv-sinr" data-ir="intervencion:preguntas:${esc(s.fecha || '')}"><b>Sin respuesta en la transcripción (${sin.length}).</b> ¿Lo trabajó antes con ellos o en otra conversación? Si es así, apúntelo; si no, pregúntelo en la próxima sesión.<ul>${sin.map((k) => `<li><a href="#" data-goq="${k}">${esc(qtext(k))}</a></li>`).join('')}</ul></div>` : '<p class="small" style="margin:0">Todas las preguntas tienen respuesta en la transcripción.</p>'}`;
    const first = host.querySelector(':scope > .glass'); if (first && first.nextSibling) host.insertBefore(card, first.nextSibling); else host.prepend(card);
    $$('.iv-preg > li', host).forEach((li) => { const k = li.dataset.q, r = R[k]; const tag = document.createElement('small'); if (r) { tag.className = 'iv-autot ' + r.conf; tag.textContent = `De la transcripción${r.origen === 'claude' ? ' · con Claude' : ''} · confianza ${r.conf}`; } else if (sin.includes(k)) { tag.className = 'iv-autot sin'; tag.textContent = 'Sin respuesta en la transcripción: ¿lo trabajaste antes con ellos?'; } else return; const oye = li.querySelector('.iv-oye'); (oye || li.firstChild).after(tag);
      if (r) { const bx = document.createElement('button'); bx.type = 'button'; bx.className = 'btn ghost small iv-noemp'; bx.textContent = 'No es del empresario'; bx.title = 'Descarta esta respuesta (por ejemplo, porque lo dijo el consultor) y busca otra en la transcripción'; bx.onclick = (e) => { e.preventDefault(); e.stopPropagation(); s.descartadas = (s.descartadas || []).concat([norm(r.t).replace(/[«»"]/g, '').slice(0, 120)]).slice(-200); delete s.respuestas[k]; if (s.auto && s.auto[k]) { delete s.notas[k]; delete s.auto[k]; } const g = responderGuion(); guardar(); render(); toast(R[k] || (S().sesion.respuestas || {})[k] ? 'Descartada: hay otra respuesta del empresario para esta pregunta.' : 'Descartada: la pregunta queda sin respuesta para la próxima sesión.'); }; tag.after(bx); } });
    $$('[data-goq]', card).forEach((a) => (a.onclick = (e) => { e.preventDefault(); const li = host.querySelector(`.iv-preg > li[data-q="${a.dataset.goq}"]`); if (li) { li.scrollIntoView({ behavior: 'smooth', block: 'center' }); li.classList.add('iv-flash'); setTimeout(() => li.classList.remove('iv-flash'), 1600); const t = li.querySelector('[data-n]'); if (t) t.focus({ preventScroll: true }); } }));
    $('#ivGRe', card).onclick = () => { const r = responderGuion(); guardar(); render(); toast(`${r.n} preguntas con respuesta; ${r.sin.length} sin respuesta.`); };
    $('#ivGIA', card).onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Respondiendo…'; try { const n = await responderConClaude(); if (n == null) toast('Sin conexión con Claude: se mantienen las respuestas por reglas.'); else { guardar(); render(); toast(`${n} preguntas respondidas con Claude.`); } } catch (x) { toast('No se pudo: ' + x.message); } e.target.disabled = false; e.target.textContent = 'Responder con Claude'; };
  };

  /* ---------- Vista: constantes con la primera valoración por el lenguaje ---------- */
  const const0 = VISTAS.constantes;
  VISTAS.constantes = (host) => {
    const0(host);
    const ST = S(), c = conjunta('primera'), O = ST.cteOrigen || {};
    $$('.iv-cte', host).forEach((d) => { const id = d.dataset.c; if (O[id] === 'lenguaje' && cte(id)) { const t = document.createElement('small'); t.className = 'iv-autot media'; t.textContent = `Primera valoración por el lenguaje (${c ? 'media de ' + pl(c.n, 'transcripción', 'transcripciones') : 'transcripción'}): confírmela o corríjala`; d.querySelector('.row').appendChild(t); } $$('[data-v]', d).forEach((b) => b.addEventListener('click', () => { ST.cteOrigen = ST.cteOrigen || {}; ST.cteOrigen[id] = 'consultor'; guardar(); setTimeout(() => V.render(), 0); })); });
    if (c) { const box = document.createElement('div'); box.className = 'row iv-fil'; box.innerHTML = `<small class="muted">Lenguaje (media de ${pl(c.n, 'transcripción', 'transcripciones')}): ${D.CONSTANTES.map((k) => `${esc(k.n)} ${c.est[k.id] || '—'}`).join(' · ')}</small><span class="spacer"></span><button class="btn ghost small" id="ivCteL">Aplicar a todas</button>`; const sec = host.querySelector('.iv-cte'); if (sec) sec.before(box); $('#ivCteL', host).onclick = () => { aConstantes(true); guardar(); render(); toast('Constantes valoradas por el lenguaje: confírmelas una a una.'); }; }
  };

  /* ================= TRIAJE: DOCUMENTACIÓN DE LA CUENTA ================= */
  const loc = (k) => { try { return JSON.parse(localStorage.getItem(P() && P().k ? P().k(k) : k)); } catch (e) { return null; } };
  const cargar = async (clave, ls) => { let r = null; try { if (P() && P().loadData) r = await P().loadData(clave); } catch (e) { r = null; } return r || loc(ls); };
  const AREA_MOD = {}; D.AREAS.forEach((a) => (a.est || []).forEach((m) => { if (!AREA_MOD[m]) AREA_MOD[m] = a.id; }));
  const eur = (n) => Math.round(+n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const leerCuenta = async () => {
    const out = Object.fromEntries(D.AREAS.map((a) => [a.id, { datos: [], sintomas: [], docs: [] }])), fuentes = [];
    const add = (a, k, v, st) => out[a].datos.push({ k, v, st });
    const sint = (a, t, cita, grav, de) => out[a].sintomas.push({ t, cita, gravedad: grav, de });
    // Simulador: la foto económica
    const sim = await cargar('simulador', 'atalaya.v1'), e = sim && sim.empresa;
    // Las cifras de la fuente única (js/cifras.js): las mismas que el simulador, el tablero, la Foto 360 y la cartera
    const c = A.cifras ? await A.cifras.actual() : null;
    if (c && !c.sinDatos && !c.ejemplo) {
      fuentes.push('simulador');
      const sem = A.cifras.semaforos(c), luz = (k) => sem.find((x) => x.k === k), de = c.deudaEbitda;
      add('fin', 'Facturación', eur(c.ventas)); if (c.margen != null) add('fin', 'Margen bruto', Math.round(c.margen * 10) / 10 + ' %');
      if (c.ebitda != null) add('fin', 'Beneficio del negocio (EBITDA)', eur(c.ebitda), (luz('ebitda') || {}).st);
      if (luz('deudaEbitda')) add('fin', 'Años de beneficio para pagar la deuda (deuda neta / EBITDA)', luz('deudaEbitda').v, luz('deudaEbitda').st);
      if (luz('caja')) add('fin', 'Caja', luz('caja').v + ' de costes', luz('caja').st);
      if (c.plantilla) add('per', 'Plantilla', A.cifras.fmt('plantilla', c.plantilla) + ' (' + c.origen.plantilla.split(' · ')[0].toLowerCase() + ')');
      if (c.ebitda != null && c.ebitda <= 0) sint('fin', 'El negocio no genera beneficio antes de intereses e impuestos (EBITDA)', `EBITDA ${eur(c.ebitda)}`, 5, 'Simulador');
      else if (de != null && de > 3) sint('fin', 'Cargas financieras que el negocio no genera', `Deuda neta de ${de.toFixed(1).replace('.', ',')} veces el EBITDA`, de > 4 ? 5 : 4, 'Simulador');
      if (c.mesesCaja != null && c.mesesCaja < 1) sint('fin', 'Tesorería por debajo de un mes de costes', `Caja de ${eur(c.caja)} frente a ${eur(c.costeMes)} al mes`, 4, 'Simulador');
    } else if (e && !sim.ejemplo && num(e.ventas)) {
      fuentes.push('simulador');
      const ebitda = num(e.ventas) * num(e.margen) / 100 - num(e.personal) - num(e.fijos), de = ebitda > 0 ? (num(e.deudaViva) - num(e.caja)) / ebitda : null, mesCaja = (num(e.personal) + num(e.fijos)) / 12;
      add('fin', 'Facturación', eur(e.ventas)); add('fin', 'Margen bruto', num(e.margen) + ' %'); add('fin', 'Beneficio del negocio estimado (EBITDA)', eur(ebitda), ebitda <= 0 ? 'stop' : ebitda / num(e.ventas) < 0.05 ? 'warn' : 'ok');
      if (num(e.deudaViva)) add('fin', 'Deuda / EBITDA', de == null ? '—' : de.toFixed(1).replace('.', ',') + ' veces', de == null || de > 4 ? 'stop' : de > 3 ? 'warn' : 'ok');
      if (num(e.caja) && mesCaja) add('fin', 'Caja', `${eur(e.caja)} · ${(num(e.caja) / mesCaja).toFixed(1).replace('.', ',')} meses de costes`, num(e.caja) < mesCaja ? 'stop' : num(e.caja) < 2 * mesCaja ? 'warn' : 'ok');
      if (num(e.plantilla)) add('per', 'Plantilla (simulador)', num(e.plantilla) + ' personas');
      if (ebitda <= 0) sint('fin', 'El negocio no genera beneficio antes de intereses e impuestos (EBITDA)', `EBITDA estimado ${eur(ebitda)}`, 5, 'Simulador');
      else if (de != null && de > 3) sint('fin', 'Cargas financieras que el negocio no genera', `Deuda neta de ${de.toFixed(1).replace('.', ',')} veces el EBITDA`, de > 4 ? 5 : 4, 'Simulador');
      if (num(e.caja) && mesCaja && num(e.caja) < mesCaja) sint('fin', 'Tesorería por debajo de un mes de costes', `Caja de ${eur(e.caja)} frente a ${eur(mesCaja)} al mes`, 4, 'Simulador');
    }
    // Sistema estratégico: clientes, documentos y módulos
    const est = await cargar('estrategia', 'atalaya.estrategia.v1');
    const com = est && est.comercial;
    if (com && !com.ejemplo && Array.isArray(com.clientes) && com.clientes.length) {
      fuentes.push('sistema estratégico · clientes');
      const cl = com.clientes.filter((c) => num(c.ventas)).sort((a, b) => num(b.ventas) - num(a.ventas)), tot = cl.reduce((a, c) => a + num(c.ventas), 0) || 1, p1 = num(cl[0].ventas) / tot * 100, p3 = cl.slice(0, 3).reduce((a, c) => a + num(c.ventas), 0) / tot * 100;
      const con = (v) => v != null && v !== '', cd = cl.filter((c) => con(c.dias)), td = cd.reduce((a, c) => a + num(c.ventas), 0), bajos = cl.filter((c) => con(c.costeVariable) && num(c.ventas) && (num(c.ventas) - num(c.costeVariable)) / num(c.ventas) < 0.1), dias = td ? cd.reduce((a, c) => a + num(c.dias) * num(c.ventas), 0) / td : 0;
      add('com', 'Clientes', String(cl.length)); add('com', 'Peso del primer cliente', Math.round(p1) + ' %', p1 > 30 ? 'stop' : p1 > 20 ? 'warn' : 'ok'); add('com', 'Peso de los tres primeros', Math.round(p3) + ' %', p3 > 60 ? 'stop' : p3 > 45 ? 'warn' : 'ok');
      if (bajos.length) add('com', 'Clientes con margen < 10 %', String(bajos.length), bajos.length > 2 ? 'stop' : 'warn');
      if (dias) add('fin', 'Días medios de cobro (ponderados)', Math.round(dias) + ' días', dias > 90 ? 'stop' : dias > 60 ? 'warn' : 'ok');
      if (p1 > 20) sint('com', 'Dependencia de pocos clientes', `${cl[0].nombre} pesa el ${Math.round(p1)} % de la venta; los tres primeros, el ${Math.round(p3)} %`, p1 > 30 ? 4 : 3, 'Sistema estratégico · clientes');
      if (bajos.length) sint('com', 'Clientes que apenas dejan margen', `${bajos.slice(0, 3).map((c) => c.nombre).join(', ')}${bajos.length > 3 ? '…' : ''}: margen de contribución por debajo del 10 %`, 3, 'Sistema estratégico · clientes');
      if (dias > 75) sint('fin', 'Cobros lentos que tensan la caja', `Plazo medio de cobro ponderado de ${Math.round(dias)} días`, 3, 'Sistema estratégico · clientes');
    }
    const inv = est && est.inversores && Array.isArray(est.inversores.lista) ? est.inversores.lista : [];
    if (inv.length) { const tot = inv.reduce((a, x) => a + num(x.aportacion), 0); fuentes.push('inversores'); add('fin', 'Inversores (acreedores, no plantilla)', `${inv.length} · ${Math.round(tot).toLocaleString('es-ES')} € aportados`); const r = inv.filter((x) => x.rentabilidad != null && num(x.rentabilidad)); if (r.length) add('fin', 'Rentabilidad pactada media con inversores', (Math.round(r.reduce((a, x) => a + num(x.rentabilidad), 0) / r.length * 10) / 10).toLocaleString('es-ES') + ' %'); }
    const docs = (est && est.origen && Array.isArray(est.origen.docs)) ? est.origen.docs : [];
    if (docs.length) fuentes.push(pl(docs.length, 'documento subido', 'documentos subidos'));
    docs.forEach((d) => {
      const areas = [...new Set((d.temas || []).map((m) => AREA_MOD[m]).filter(Boolean))]; const txt = String(d.texto || '');
      const fr = frasesDe(txt).slice(0, 600);
      // Señales del documento: frases que encajan con causas tipo (con su cita)
      const vistas = new Set();
      // Una frase sobre inversores (acreedores) no es una señal de personas y equipos (trabajadores con nómina)
      D.CAUSAS.forEach((c) => { const f = fr.find((x) => D.citaOk(x) && D.kwCuenta(x, c.k) >= 2 && !(c.area === 'per' && E.rolDe && E.rolDe(x) === 'inversor')); if (f && !vistas.has(f) && out[c.area].sintomas.filter((s) => s.de === d.nombre).length < 3) { vistas.add(f); sint(c.area, c.n, f.length > 200 ? f.slice(0, 197) + '…' : f, 3, d.nombre); } });
      (areas.length ? areas : [...new Set(D.CAUSAS.filter((c) => fr.some((x) => D.kwAlguna(x, c.k))).map((c) => c.area))].slice(0, 2)).forEach((a) => out[a].docs.push({ n: d.nombre, fecha: d.fecha, chars: d.chars }));
    });
    // Personas y equipos
    if (!P() || !P().puede || P().puede('personas')) {
      const per = await cargar('personas', 'atalaya.personas.v1');
      if (per && Array.isArray(per.personas) && per.personas.length) {
        fuentes.push('personas y equipos');
        const ps = per.personas, pu = per.puestos || [], sinPuesto = ps.filter((p) => !p.puesto && !p.puestoId), sinTit = pu.filter((x) => !ps.some((p) => p.puesto === x.id || p.puestoId === x.id || p.puesto === x.nombre));
        add('per', 'Trabajadores (plantilla con nómina)', String(ps.length)); add('per', 'Puestos definidos', String(pu.length), pu.length ? 'ok' : 'warn'); if (per.equipos) add('per', 'Equipos', String((per.equipos || []).length));
        if (sinPuesto.length) { add('per', 'Personas sin puesto', String(sinPuesto.length), 'warn'); sint('per', 'Puestos sin definir y personas sin funciones', `${pl(sinPuesto.length, 'persona', 'personas')} sin puesto asignado (${sinPuesto.slice(0, 3).map((p) => p.nombre).join(', ')})`, 3, 'Personas y equipos'); }
        if (sinTit.length && pu.length) add('per', 'Puestos sin titular', String(sinTit.length), 'warn');
      }
    }
    // Lo que ya marca la nota de cada mundo (en rojo o ámbar)
    if (A.nota && A.nota.calcular) { try { const u = await A.nota.calcular(); Object.keys(u.mundos || {}).forEach((k) => { if (k === 'intervencion') return; (u.mundos[k].puntos || []).filter((x) => x.st === 'stop').slice(0, 8).forEach((x) => { const a = k === 'simulador' ? 'fin' : k === 'personas' ? 'per' : k === 'mesa' ? 'tie' : AREA_MOD[x.zona] || 'inf'; if (!out[a].datos.some((d) => d.k === x.t)) out[a].datos.push({ k: x.t, v: u.mundos[k].n, st: 'stop' }); }); }); if (Object.keys(u.mundos || {}).length) fuentes.push('notas de los mundos'); } catch (x) { /* sin nota */ } }
    return { out, fuentes, fecha: new Date().toISOString() };
  };
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  let cuenta = null;
  const meterEnTriaje = (sel) => {
    const ST = S(), ya = new Set(ST.sintomas.map((s) => norm(s.cita || s.t))); let n = 0;
    D.AREAS.forEach((a) => {
      const o = cuenta.out[a.id];
      o.sintomas.forEach((s, i) => { if (sel && !sel.has(a.id + ':' + i)) return; if (ya.has(norm(s.cita))) return; ya.add(norm(s.cita)); ST.sintomas.push({ id: uid(), t: s.t, cita: s.cita, area: a.id, patron: '', gravedad: s.gravedad, origen: 'documentacion', de: s.de }); n++; });
      if (o.datos.length) { ST.areas[a.id] = ST.areas[a.id] || {}; const linea = 'Datos de la cuenta: ' + o.datos.map((d) => d.k + ' ' + d.v).join(' · ') + (o.docs.length ? ' · Documentos: ' + o.docs.map((d) => d.n).join(', ') : ''); const nota = (ST.areas[a.id].nota || '').replace(/Datos de la cuenta:[^\n]*/g, '').trim(); ST.areas[a.id].nota = (nota ? nota + '\n' : '') + linea; }
    });
    ST.cuentaLeida = { fecha: cuenta.fecha, fuentes: cuenta.fuentes };
    guardar(); return n;
  };
  const triaje0 = VISTAS.triaje;
  VISTAS.triaje = (host) => {
    triaje0(host);
    tarjetaDatos(host);
    const ST = S(), sec = document.createElement('section'); sec.className = 'glass pad stack iv-doccta';
    const pinta = () => {
      const c = cuenta;
      sec.innerHTML = `<div class="row"><div><div class="eyebrow">Documentación de la cuenta</div><small class="muted">Lo que ya está en los otros mundos de esta empresa (simulador, sistema estratégico con sus clientes y documentos subidos, personas y equipos, y lo que marcan en rojo sus notas), ordenado por áreas. Las señales se meten en el triaje como síntomas con su dato y el resumen va a la nota de cada área.</small></div><span class="spacer"></span><button class="btn ${c ? 'ghost' : 'solid'} small" id="ivCta">${c ? 'Volver a leer' : 'Leer la documentación de la cuenta'}</button></div>
        ${c ? `<small class="muted">Fuentes: ${esc(c.fuentes.join(' · ') || 'ninguna con datos reales todavía')}${ST.cuentaLeida ? ' · última vez metida en el triaje: ' + fLarga(ST.cuentaLeida.fecha.slice(0, 10)) : ''}</small>
          <div class="iv-areas">${D.AREAS.map((a) => { const o = c.out[a.id]; if (!o.datos.length && !o.sintomas.length && !o.docs.length) return ''; return `<div class="iv-area" style="--c:${a.c}"><b>${esc(a.n)}</b>${o.datos.length ? `<ul class="iv-dl">${o.datos.map((d) => `<li class="${d.st || ''}"><span>${esc(d.k)}</span><b>${esc(d.v)}</b></li>`).join('')}</ul>` : ''}${o.docs.length ? `<small class="muted">Documentos: ${o.docs.map((d) => esc(d.n)).join(', ')}</small>` : ''}${o.sintomas.length ? `<ul class="iv-sug">${o.sintomas.map((s, i) => `<li><label><input type="checkbox" data-cs="${a.id}:${i}" ${ST.sintomas.some((x) => norm(x.cita) === norm(s.cita)) ? 'disabled' : 'checked'}><span><b>${esc(s.t)}</b><small>«${esc(s.cita)}» · ${esc(s.de)}</small></span></label></li>`).join('')}</ul>` : ''}</div>`; }).join('') || '<p class="small muted">Esta empresa aún no tiene datos reales en los otros mundos.</p>'}</div>
          <div class="row"><button class="btn solid small" id="ivCtaM">Meter en el triaje</button><small class="muted">Se añaden las señales marcadas como síntomas y se escriben los datos en la nota de cada área.</small></div>` : ''}`;
      $('#ivCta', sec).onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Leyendo…'; try { cuenta = await leerCuenta(); } catch (x) { toast(x.message); } pinta(); };
      const m = $('#ivCtaM', sec); if (m) m.onclick = () => { const sel = new Set($$('[data-cs]', sec).filter((x) => x.checked && !x.disabled).map((x) => x.dataset.cs)); const n = meterEnTriaje(sel); render(); toast(`${pl(n, 'síntoma de la documentación', 'síntomas de la documentación')} en el triaje y datos en la nota de cada área.`); };
    };
    pinta();
    const ancla = host.querySelector(':scope > .glass'); if (ancla && ancla.nextSibling) host.insertBefore(sec, ancla.nextSibling); else host.appendChild(sec);
  };

  /* ================= PLAN Y SESIONES DESDE LOS OBJETIVOS ================= */
  const puntoDe = (o) => `${o.n} · ${o.t}${o.ind ? ` — revisar ${o.ind}${o.actual || o.valor ? ` (hoy ${o.actual || '?'} → meta ${o.valor || '?'} ${o.unidad || ''})` : ''}` : ''}${o.peso ? ` — tramo alcanzado y evidencias (${o.peso} % del variable)` : ''}`;
  const avancesDe = (oid) => S().sesiones.flatMap((s) => (s.avances || []).filter((a) => a.oid === oid).map((a) => Object.assign({ fecha: s.fecha }, a))).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const prepararSesiones = (n) => {
    const ST = S(), objs = objetivosVivos(), fut = ST.sesiones.filter((s) => s.fecha >= hoy() && s.tipo !== 'contacto').slice(0, n || 4); let k = 0;
    fut.forEach((s) => { s.puntos = s.puntos || []; objs.forEach((o) => { const t = puntoDe(o); if (!s.puntos.some((p) => p.oid === o.id)) { s.puntos.push({ t, oid: o.id }); k++; } }); const pend = (s.acuerdosPrevios = ST.sesiones.filter((x) => x.fecha < s.fecha).flatMap((x) => (x.acuerdos || []).filter((a) => a.t && !a.hecho)).slice(-5).map((a) => a.t)); pend.forEach((t) => { if (!s.puntos.some((p) => p.t === 'Acuerdo pendiente: ' + t)) { s.puntos.push({ t: 'Acuerdo pendiente: ' + t }); k++; } }); });
    guardar(); return { k, ses: fut.length };
  };
  const plan0 = VISTAS.plan;
  VISTAS.plan = (host) => {
    plan0(host);
    const objs = objetivosVivos(); if (!objs.length) return;
    const sec = document.createElement('section'); sec.className = 'glass pad stack';
    sec.innerHTML = `<div class="row"><div><div class="eyebrow">Seguimiento de los objetivos</div><small class="muted">Los objetivos que se pusieron encima de la mesa guían las sesiones: su revisión entra en el orden del día y los avances salen de las transcripciones de intervención.</small></div><span class="spacer"></span><button class="btn small" id="ivPrepS">Preparar el orden del día de las próximas sesiones</button></div>
      <ul class="iv-hr">${objs.map((o) => { const av = avancesDe(o.id); return `<li><div class="row"><b>${esc(o.n)} · ${esc(o.t)}</b><span class="spacer"></span><small class="muted">${o.ind ? esc(o.ind) + (o.actual || o.valor ? ` · ${esc(o.actual || '?')} → ${esc(o.valor || '?')} ${esc(o.unidad || '')}` : '') : o.peso ? o.peso + ' % del variable' : ''}</small></div>${av.length ? `<small><b>Último avance (${fCorta(av[0].fecha)}):</b> «${esc(av[0].texto.slice(0, 220))}»</small>` : '<small class="muted">Sin avances registrados todavía.</small>'}</li>`; }).join('')}</ul>`;
    const nav = host.querySelector(':scope > .glass:last-of-type'); host.appendChild(sec);
    $('#ivPrepS', sec).onclick = () => { const r = prepararSesiones(4); if (!r.ses) return toast('No hay sesiones futuras: genérelas en «Sesiones y seguimiento».'); render(); toast(`${pl(r.k, 'punto añadido', 'puntos añadidos')} al orden del día de ${pl(r.ses, 'sesión', 'sesiones')}.`); };
  };
  const ses0 = VISTAS.sesiones;
  VISTAS.sesiones = (host) => {
    ses0(host);
    const ST = S(), sel = ST.sesiones.find((x) => x.id === V.int.get('sesSel')) || ST.sesiones.find((x) => x.fecha >= hoy()) || ST.sesiones[0]; if (!sel) return;
    const objs = objetivosVivos(), trs = ST.transcripciones.filter((t) => t.sesion === sel.id);
    const sec = document.createElement('section'); sec.className = 'glass pad stack';
    sec.innerHTML = `<div class="row"><div><div class="eyebrow">Sesión del ${fLarga(sel.fecha)} · desde los objetivos y las transcripciones</div></div><span class="spacer"></span>${objs.length ? '<button class="btn small" id="ivSObj">Añadir la revisión de los objetivos</button>' : ''}</div>
      <div><b class="small">Orden del día añadido</b>${(sel.puntos || []).length ? `<ul class="small iv-pts">${sel.puntos.map((p, i) => `<li>${esc(p.t)} <button class="icon-btn" data-pd="${i}" aria-label="Quitar">×</button></li>`).join('')}</ul>` : '<p class="small muted" style="margin:0">Sin puntos añadidos. Añada la revisión de los objetivos o prepare el orden del día desde el plan.</p>'}<div class="iv-add"><input class="input" id="ivSP" placeholder="Otro punto para el orden del día"><button class="btn ghost small" id="ivSPa">Añadir</button></div></div>
      ${(sel.avances || []).length ? `<div><b class="small">Avances de los objetivos</b><ul class="small iv-pts">${sel.avances.map((a) => `<li><b>${esc(a.n)}</b> · ${esc(a.t)}: «${esc(a.texto.slice(0, 260))}»</li>`).join('')}</ul></div>` : ''}
      <div><b class="small">Transcripciones de esta sesión</b> ${trs.length ? trs.map((t) => `<span class="chip">${esc(t.nombre)}</span>`).join(' ') + ' <button class="btn ghost small" id="ivSExt">Extraer de nuevo</button>' : '<span class="small muted">Ninguna. Súbala en «Escucha y transcripción» y márquela como sesión de intervención.</span>'}</div>`;
    host.appendChild(sec);
    const so = $('#ivSObj', sec); if (so) so.onclick = () => { sel.puntos = sel.puntos || []; let n = 0; objs.forEach((o) => { if (!sel.puntos.some((p) => p.oid === o.id)) { sel.puntos.push({ t: puntoDe(o), oid: o.id }); n++; } }); guardar(); render(); toast(`${pl(n, 'objetivo', 'objetivos')} en el orden del día.`); };
    $$('[data-pd]', sec).forEach((b) => (b.onclick = () => { sel.puntos.splice(+b.dataset.pd, 1); guardar(); render(); }));
    $('#ivSPa', sec).onclick = () => { const t = $('#ivSP', sec).value.trim(); if (!t) return; sel.puntos = sel.puntos || []; sel.puntos.push({ t }); guardar(); render(); };
    const se = $('#ivSExt', sec); if (se) se.onclick = () => { trs.forEach((t) => extraerIntervencion(t)); guardar(); render(); toast('Acta, acuerdos y avances actualizados.'); };
  };

  /* ================= INFORMES ================= */
  const I = () => A.informe;
  // Añade secciones al final de un informe existente, antes de su pie
  const ampliar = (k, extra) => { const o = V.informes[k]; V.informes[k] = (...a) => { const In = I(), op = In.open; const mia = (cfg) => { In.open = op; try { const h = extra(In); if (h) cfg.html = cfg.html.replace(/<footer class="rp-foot"/, h + '<footer class="rp-foot"'); } catch (e) { console.error(e); } return op(cfg); }; In.open = mia; try { return o(...a); } finally { if (In.open === mia) In.open = op; } }; };
  ampliar('guia', (In) => { const s = S().sesion; if (!(s.sinRespuesta || []).length) return ''; const q = (k) => { const [b, i] = k.split(':'); const bl = D.GUION.find((x) => x.id === b); return bl ? bl.p[+i].q : k; }; return In.section('Preguntas que quedaron sin respuesta en la sesión', `<p>Revise si se trabajaron antes con ellos; si no, inclúyalas en la próxima sesión.</p><ul>${s.sinRespuesta.map((k) => `<li>☐ ${esc(q(k))}</li>`).join('')}</ul>`); });
  // Actas guardadas con el rótulo antiguo («Desde «archivo»: 1 avance, 0 acuerdos…»): en el documento, solo lo que pasó en la sesión
  const actaTxt = (t) => String(t || '').replace(/Desde «[^»]*» \([^)]*\): [^\n]*?bloqueos?\.\n?/g, '').replace(/^Avances: /gm, 'Avances contados por la dirección: ').replace(/^Bloqueos: /gm, 'Obstáculos: ').trim();
  V.informes.seguimiento = () => {
    const In = I(); In.reset(); const ST = S(), pas = ST.sesiones.filter((s) => s.fecha <= hoy() && (s.acta || (s.acuerdos || []).length || (s.avances || []).length)), fut = ST.sesiones.filter((s) => s.fecha > hoy()).slice(0, 3), objs = objetivosVivos().filter((o) => !String(o.id).startsWith('v:')), trs = deMomento('intervencion');
    ST.informes = ST.informes || {}; ST.informes.seguimiento = new Date().toISOString(); guardar();
    let h = In.cover({ empresa: empresa(), tipo: 'Auditoría integral', kicker: 'Seguimiento de la intervención', titulo: 'Dónde estamos y qué sigue', subtitulo: [`Situación a ${fLarga(hoy())}`, pas.length ? pl(pas.length, 'sesión de trabajo celebrada', 'sesiones de trabajo celebradas') : '', objs.length ? pl(objs.length, 'objetivo en seguimiento', 'objetivos en seguimiento') : ''].filter(Boolean).join(' · ') });
    const hitos = (ST.objetivos || []).flatMap((o) => o.hitos || []), hOk = hitos.filter((x) => x.hecho).length, hTarde = hitos.filter((x) => !x.hecho && x.fecha && x.fecha < hoy()).length, conAv = objs.filter((o) => avancesDe(o.id).length).length, nAc = pas.reduce((a, s) => a + (s.acuerdos || []).length, 0);
    const corta = (t, n) => { t = String(t || '').trim(); if (t.length <= n) return t; const c = t.slice(0, n), p = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; ')); return p > n * 0.4 ? c.slice(0, p + 1) : c.slice(0, c.lastIndexOf(' ')) + '…'; };
    h += In.summary('Resumen ejecutivo', `<p><b>${objs.length ? (hitos.length ? `${hOk === hitos.length ? (hitos.length === 1 ? 'El hito previsto está cumplido' : `Los ${hitos.length} hitos previstos están cumplidos`) : `${hOk === 0 ? 'Ninguno' : hOk === 1 ? 'Uno' : hOk} de los ${hitos.length} hitos previstos ${hOk > 1 ? 'están cumplidos' : 'está cumplido'}`}${hTarde ? ` y ${hTarde} ${hTarde === 1 ? 'acumula' : 'acumulan'} retraso` : ''}.` : conAv ? `${conAv === 1 ? 'Uno' : conAv} de los ${objs.length} objetivos ${conAv === 1 ? 'muestra' : 'muestran'} avances.` : 'Los objetivos están definidos y pendientes de su primer avance.') : 'La dirección no ha fijado todavía los objetivos de trabajo: se definen en la próxima sesión.'}</b></p>${objs.length ? `<ul><li>Objetivos en seguimiento: ${objs.map((o) => o.n + ' ' + esc(o.t.toLowerCase())).join('; ')}.</li>${hitos.length && conAv ? `<li>${conAv === 1 ? 'Uno' : conAv} de los ${objs.length} objetivos ${conAv === 1 ? 'muestra' : 'muestran'} avances contados por la dirección.</li>` : ''}${nAc ? `<li>En las sesiones se han cerrado ${pl(nAc, 'acuerdo', 'acuerdos')} con responsable y fecha.</li>` : ''}${fut.length ? `<li>Próxima sesión: ${fLarga(fut[0].fecha)}.</li>` : ''}</ul>` : ''}`);
    if (objs.length) h += In.section('Los objetivos y su avance', In.table(['Objetivo', 'Indicador', 'Último avance', 'Fecha'], objs.map((o) => { const av = avancesDe(o.id)[0]; return [o.n + ' · ' + o.t, o.ind ? `${o.ind}: ${o.actual || 'por medir'} → ${o.valor || 'por fijar'} ${o.unidad || ''}` : o.peso ? o.peso + ' % del variable' : '—', av ? '«' + corta(av.texto, 220) + '»' : 'Sin avances desde la última sesión', av ? fCorta(av.fecha) : '—']; })));
    pas.forEach((s) => { h += In.section(`Sesión del ${fLarga(s.fecha)} · ${D.TIPOS_SESION[s.tipo] || s.tipo}`, (actaTxt(s.acta) ? `<p style="white-space:pre-line">${esc(actaTxt(s.acta))}</p>` : '') + ((s.acuerdos || []).length ? In.table(['Acuerdo', 'Responsable', 'Fecha'], s.acuerdos.map((a) => [a.t, a.resp || '—', fCorta(a.fecha)])) : '') + ((s.avances || []).length ? In.table(['Objetivo', 'Avance'], s.avances.map((a) => [a.n + ' · ' + a.t, corta(a.texto, 280)])) : '')); });
    if (fut.length) h += In.section('Próximas sesiones', In.table(['Fecha', 'Sesión', 'Orden del día'], fut.map((s) => [fCorta(s.fecha) + (s.hora ? ' · ' + s.hora : ''), D.TIPOS_SESION[s.tipo] || s.tipo, ((s.puntos || []).map((p) => p.t).concat(s.obj ? [s.obj] : [])).slice(0, 6).join(' · ') || '—'])), 'Fechas orientativas: se confirman de una sesión a la siguiente.');
    h += In.foot('Informe de seguimiento de la intervención. Los avances proceden de las sesiones de trabajo con la dirección y de sus actas.');
    In.open({ titulo: 'Seguimiento · ' + empresa(), html: h, clave: 'iv:seguimiento' });
  };
  const inf0 = VISTAS.informes;
  VISTAS.informes = (host) => {
    inf0(host);
    const g = host.querySelector('.iv-four'); if (!g) return;
    const ST = S(), d = document.createElement('div'); d.className = 'glass pad stack iv-inf';
    d.innerHTML = `<div class="eyebrow">Para la empresa</div><h3 class="iv-bt">Informe de seguimiento</h3><p class="small" style="margin:0">Objetivos y su último avance, acta, acuerdos y avances de cada sesión de intervención (desde sus transcripciones) y el orden del día de las próximas sesiones.</p><div class="row"><button class="btn solid small" data-inf2="seguimiento">Abrir el informe</button>${ST.informes && ST.informes.seguimiento ? `<small class="muted">Último: ${new Date(ST.informes.seguimiento).toLocaleDateString('es-ES')}</small>` : ''}</div>`;
    g.appendChild(d); $('[data-inf2]', d).onclick = () => V.informes.seguimiento();
  };

  V.cruce = { actaTxt, MOMENTO, FASE_N, deMomento, clientesDe, soloEmpresa, estimar, fechaDelNombre, procesar, aDatosReales, estadoDatos, conjunta, responderGuion, aConstantes, extraerIntervencion, leerCuenta, prepararSesiones, nuevaTr };
})();
