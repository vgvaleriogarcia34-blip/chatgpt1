/* Atalaya 360° · Auditoría integral · Sesión preliminar práctica
   · Escucha: un botón analiza las transcripciones y saca de ellas síntomas, causas, constantes y respuestas. Las que no separan
     quién habla se arreglan aquí: usted dice quién estaba y de qué iba, y la IA reparte las frases (V.practica.sinVoces).
   · Frases claras: lo que se dijo hablando, montado para leerlo. A la empresa solo llega la frase clara (V.cita, core.js).
   · Área: todo lo que se sabe de un área en una ventana, sin salir de la pantalla: síntomas, hipótesis, qué comprobar y su prueba.
   · Documentos: la IA lee los del área y responde cada punto con su documento y su frase; sin prueba, falta.
   · Grupo: si el cliente es un grupo de sociedades, las cifras son de cada una, con su documento.
   · Informe de la sesión previa: por áreas, corto y sin frases sueltas; lo redacta la IA o, sin ella, las reglas.
   Las comprobaciones de lo que dice la IA están en practica-core.js. */
(function () {
  const A = window.Atalaya, V = A.interv, C = A.practicaCore, E = A.intervEscucha;
  const { D, $, $$, esc, norm, uid, hoy, fCorta, fLarga, pl, guardar, toast, empresa, render, ir, VISTAS, cte, ST_N, TRIAJE, sintomasDe, nivel, causasOrdenadas, ruta, sugerirCausa, asegurarCausa, fraseObj, smartObj } = V.int;
  const S = () => V.int.st(), P = () => A.platform, X = (V.practica = {});
  const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const via = async () => { try { return A.ia && A.ia.via ? await A.ia.via() : null; } catch (e) { return null; } };
  const pedir = async (tarea, instr, forma, texto) => {
    const v = await via(); if (!v) return null;
    if (v === 'server') return (await P().api('/auditoria-ia', { method: 'POST', body: JSON.stringify({ tarea, instrucciones: instr, forma, texto: String(texto).slice(0, 200000) }) })).datos;
    return A.ia.json(`${instr}\nResponde SOLO con JSON de esta forma: ${forma}\n\n${String(texto).slice(0, 110000)}`, { max: 16000 });
  };

  /* ================= TRANSCRIPCIONES ================= */
  const firmaTr = (t) => hash(JSON.stringify([t.turnos.length, (t.turnos[0] || {}).t, t.roles || t.clientes, t.contexto || '', t.nombres || {}]));
  const quienes = (t) => (t.intervinientes || []).filter((p) => p.n);
  const estadoTr = (t) => {
    if (E.sinEtiquetas(t)) return quienes(t).some((p) => p.rol === 'empresa') ? ['pend', 'Por analizar'] : ['voz', 'Falta decir quién habló'];
    if (!E.auditable(t)) return ['voz', 'Falta decir quién es quién'];
    if ((t.momento || 'primera') === 'intervencion') return t.extraido ? ['ok', 'Analizada'] : ['pend', 'Por analizar'];
    if ((t.momento || 'primera') !== 'primera') return ['fuera', 'No entra en el diagnóstico'];
    return t.iaFirma === firmaTr(t) ? ['ok', 'Analizada'] : ['pend', 'Por analizar'];
  };
  X.estadoTr = estadoTr;
  X.estadoHTML = (t) => { const [k, n] = estadoTr(t); return `<button type="button" class="iv-rolest ${{ ok: 'ok', pend: 'warn', voz: 'stop', fuera: '' }[k]}" data-abre="${t.id}">${esc(n)}</button>`; };

  // De un texto sin hablantes, qué dijo cada persona que usted ha indicado
  const separar = async (t) => {
    const pers = quienes(t), T = C.trocear((t.original || t.turnos).map((x) => x.t).join('\n')); if (!pers.length || !T.length) return false;
    const r = await pedir('voces', `Transcripción de una reunión de consultoría que no separa quién habla. Estaban: ${pers.map((p) => `${p.n}${p.puesto ? ` (${p.puesto})` : ''}, ${p.rol === 'consultor' ? 'consultoría' : p.rol === 'empresa' ? 'empresa' : 'otra persona'}`).join('; ')}.${t.contexto ? ` De qué iba: ${t.contexto}` : ''}
Cada frase lleva su número. Di qué frases dijo cada persona, en tramos seguidos y en orden, por lo que se pregunta, lo que se responde y cómo se nombran. Usa solo esos nombres, tal cual. No escribas las frases. Si de un tramo no se puede saber, no lo incluyas.`, '{"tramos":[{"de":1,"a":4,"quien":"nombre"}]}', C.numerado(T));
    if (!r) return false; const m = C.montarVoces(T, r.tramos, pers); if (m.repartidas < 0.5) return false;
    if (!t.original) t.original = t.turnos; t.turnos = m.turnos; t.hablantes = m.hablantes; t.roles = {}; t.nombres = {};
    m.hablantes.forEach((h) => { const p = pers.find((x) => x.n === h.n); t.roles[h.n] = p ? p.rol : 'otro'; if (p && p.puesto) t.nombres[h.n] = { n: p.n, puesto: p.puesto }; });
    t.rolesConfianza = 'alta'; t.rolesConfirmados = false; t.rolesMotivo = 'La IA ha repartido las frases entre las personas que usted indicó.'; t.vocesIA = true; E.reanalizar(t); return true;
  };
  // Los síntomas que puso la lectura automática y nadie ha tocado dejan sitio a los de la lectura con IA
  const automatico = (s, t) => s.origen === 'transcripcion' && s.tr === t.id && !s.conservar && (+s.gravedad || 3) === 3 && s.t === (E.carencia(s.patron, s.cita) || s.t) && !(s.causa && (S().causas.find((c) => c.id === s.causa) || {}).estado === 'confirmada');
  const leer = async (t) => {
    const ST = S(), r0 = await E.conIA(E.textoConRoles(t), `Voces de la empresa: ${[...E.empresaDe(t)].map((h) => E.nombreDe(t, h)).join(', ')}. Empresa: ${empresa()}.${t.contexto ? ' Contexto de la sesión: ' + t.contexto : ''}`); if (!r0) return null;
    t.ia = E.filtrarIA(r0, t); const nuevos = t.ia.sintomas || [], out = { sintomas: 0, causas: 0, fuera: 0 };
    if (nuevos.length) { const n0 = ST.sintomas.length; ST.sintomas = ST.sintomas.filter((s) => !automatico(s, t)); out.fuera = n0 - ST.sintomas.length; }
    const ya = new Set(ST.sintomas.map((s) => norm(s.cita || s.t)));
    nuevos.forEach((s) => { if (ya.has(norm(s.cita))) return; ya.add(norm(s.cita)); const x = { id: uid(), t: s.t, cita: s.cita, area: D.area(s.area) ? s.area : E.areaDe(s.cita, 'gob'), patron: D.patron(s.patron) ? s.patron : '', gravedad: Math.min(5, Math.max(1, +s.gravedad || 3)), origen: 'claude', tr: t.id }; const c = sugerirCausa(x); if (c) x.causa = asegurarCausa(c).id; ST.sintomas.push(x); out.sintomas++; });
    (t.ia.causas || []).forEach((c) => { if (!c.t || ST.causas.some((x) => norm(x.t) === norm(c.t))) return; const id = uid(); ST.causas.push({ id, ref: null, t: c.t, area: D.area(c.area) ? c.area : 'gob', patron: '', esfuerzo: 3, estado: 'hipotesis', porques: ['', '', ''] }); (c.explica || []).forEach((e) => { const s = ST.sintomas.find((y) => y.tr === t.id && norm(y.t) === norm(e)); if (s) s.causa = id; }); out.causas++; });
    ST.cteOrigen = ST.cteOrigen || {}; D.CONSTANTES.forEach((c) => { const v = +(t.ia.constantes || {})[c.id]; if (v && (!cte(c.id) || ST.cteOrigen[c.id] === 'lenguaje')) { ST.constantes[c.id] = Math.min(5, Math.max(1, v)); ST.cteOrigen[c.id] = 'lenguaje'; } });
    t.iaFirma = firmaTr(t); return out;
  };
  // Las frases que se enseñan, montadas para leerlas. Las que no se entienden o no aportan quedan sin frase clara y no salen
  const citasPend = () => {
    const ST = S(), CL = (ST.claras = ST.claras || {}), L = [], ya = new Set(), mete = (c) => { const k = C.clave(c || ''); if (k.length < 8 || k in CL || ya.has(k)) return; ya.add(k); L.push(String(c)); };
    ST.sintomas.filter((s) => s.origen !== 'documentacion').forEach((s) => mete(s.cita)); ST.transcripciones.forEach((t) => mete((t.ia || {}).cita_clave));
    try { V.historico.calcular().filas.forEach((f) => f.benef.forEach(mete)); } catch (e) { /* sin histórico */ } return L;
  };
  const aclarar = async () => {
    const L = citasPend().slice(0, 120), CL = S().claras; let n = 0;
    for (let i = 0; i < L.length; i += 40) {
      const P0 = L.slice(i, i + 40).map((c, k) => { const l = V.primeraInterno.localizar(c), tu = l ? l.tr.turnos : []; return { i: k + 1, frase: c, contexto: l ? [l.pregunta, (tu[l.j] || {}).t].filter(Boolean).join(' / ').slice(0, 700) : '' }; });
      const r = await pedir('frases', 'Son frases dichas en voz alta por la empresa y transcritas, así que muchas están a medias. Monte cada una como una frase que pueda leer su gerente: con sus mismas palabras en lo posible, sin muletillas, repeticiones ni palabras mal transcritas, y añadiendo solo lo necesario para que se entienda de qué habla (mire «contexto»). No cambie lo que dice, no lo suavice y no añada ideas, nombres ni cifras. Si la frase no se entiende, es una broma o una cifra suelta, o leída sola no aporta nada, devuelva "".', '{"frases":[{"i":1,"clara":"frase montada o vacía"}]}', JSON.stringify(P0)); if (!r) return n;
      P0.forEach((x) => { const y = (r.frases || []).find((z) => +z.i === x.i); if (!y) return; const t = String(y.clara || '').trim().replace(/^[«"]|[»"]$/g, ''), ok = t && C.claraVale(x.frase, t, x.contexto); CL[C.clave(x.frase)] = { t: ok ? t : '' }; if (ok) n++; });
    } return n;
  };
  let marcha = null;
  X.analizar = async () => {
    if (marcha) return; const ST = S(), v = A.ia && A.ia.asegurar ? await A.ia.asegurar('Analizar las transcripciones') : null, L = ST.transcripciones.filter((t) => t.usar !== false), copia = JSON.stringify({ sintomas: ST.sintomas, causas: ST.causas, constantes: ST.constantes });
    if (!v) { const m = V.cruce.reaplicar(); render(); return toast(`Sin conexión con la IA se ha hecho la lectura automática: ${m}.`, 'warn'); }
    const dice = (t) => { marcha = t; const b = $('#ivReap'), e = $('#ivMarcha'); if (b) b.disabled = true; if (e) { e.hidden = !t; e.textContent = t; } };
    const res = { leidas: 0, sintomas: 0, causas: 0, voces: 0, fuera: 0, sin: [] }; let error = '';
    try {
      for (const t of L) {
        const [k] = estadoTr(t); if (k === 'ok' || k === 'fuera') continue;
        if (E.sinEtiquetas(t)) { if (k === 'voz') { res.sin.push(t.nombre); continue; } dice(`«${t.nombre}»: separando quién dijo cada cosa…`); if (await separar(t)) res.voces++; else { res.sin.push(t.nombre); continue; } }
        if (!E.auditable(t)) { res.sin.push(t.nombre); continue; }
        if (t.momento === 'intervencion') { if (E.fiable(t)) { V.cruce.extraerIntervencion(t); res.leidas++; } continue; }
        if ((t.momento || 'primera') !== 'primera') continue;
        dice(`«${t.nombre}»: leyendo la sesión…`); const r = await leer(t); if (r) { res.leidas++; ['sintomas', 'causas', 'fuera'].forEach((x) => { res[x] += r[x]; }); }
      }
      dice('Montando las frases para que se lean bien…'); await aclarar();
      if (res.leidas) { dice('Respondiendo las preguntas de la información de partida…'); await V.cruce.responderConClaude(); }
    } catch (e) { error = e.message || String(e); }
    marcha = null; if (res.leidas || res.voces) { ST.antesIA = copia; ST.analizado = new Date().toISOString(); } guardar(); render();
    toast(`${res.leidas ? `${pl(res.leidas, 'transcripción analizada', 'transcripciones analizadas')}: ${pl(res.sintomas, 'síntoma', 'síntomas')} y ${pl(res.causas, 'causa probable', 'causas probables')}${res.fuera ? `, en lugar de ${res.fuera} de la lectura automática` : ''}. Revíselos en «Síntomas y causas».` : error ? '' : 'No hay transcripciones nuevas que analizar.'}${res.voces ? ' Compruebe quién dijo cada cosa.' : ''}${res.sin.length ? ` Falta decir quién habló en: ${res.sin.join(', ')}.` : ''}${error ? ` No se ha podido terminar: ${error} Lo hecho está guardado.` : ''}`.trim(), error || res.sin.length ? 'warn' : 'ok');
  };
  X.deshacer = () => { const ST = S(); if (!ST.antesIA) return; try { Object.assign(ST, JSON.parse(ST.antesIA)); } catch (e) { return; } ST.antesIA = null; ST.transcripciones.forEach((t) => { delete t.iaFirma; }); guardar(); render(); toast('Síntomas, causas y constantes como estaban antes del análisis.'); };

  /* ---------- Quién estaba y de qué iba ---------- */
  const ROL = (r) => Object.keys(E.ROLES).map((k) => `<option value="${k}" ${k === r ? 'selected' : ''}>${E.ROLES[k]}</option>`).join('');
  const filaP = (p) => `<div class="iv-per" data-per><input class="input" data-pn placeholder="Nombre" aria-label="Nombre" value="${esc(p.n || '')}"><input class="input" data-pp placeholder="Puesto: gerente, socia…" aria-label="Puesto" value="${esc(p.puesto || '')}"><select class="input" data-pr aria-label="De qué parte está">${ROL(p.rol || 'empresa')}</select><button type="button" class="icon-btn" data-px aria-label="Quitar a esta persona">×</button></div>`;
  const propuesta = (t) => { if ((t.intervinientes || []).length) return t.intervinientes; const ST = S(), cons = V.int.consultores()[0], de = String(ST.sesion.asistentes || '').split(/[,;]| y /).map((x) => x.trim()).filter(Boolean).slice(0, 5); return (cons ? [{ n: cons, rol: 'consultor' }] : [{ n: '', rol: 'consultor' }]).concat(de.length ? de.map((n) => ({ n, rol: 'empresa' })) : [{ n: '', rol: 'empresa' }]); };
  X.contextoHTML = (t) => `<label class="small">De qué iba la sesión <span class="muted">(ayuda a entender lo que se dice)</span><textarea class="input" rows="2" data-ctx placeholder="Por ejemplo: primera reunión con el gerente y la responsable de obras; se habló de dos proyectos nuevos y de la caja.">${esc(t.contexto || '')}</textarea></label>`;
  X.sinVoces = (t) => `<section class="glass pad stack iv-quien" id="ivQuien"><div class="row"><div class="eyebrow">¿Quién habló? · ${esc(t.nombre)}</div><span class="spacer"></span><span class="iv-rolest stop">Sin hablantes separados</span></div>
      <p class="small iv-sinet" style="margin:0"><b>Este archivo no separa quién habla.</b> Diga quién estaba y de qué iba la sesión. Con eso, al pulsar «Separar las voces», la IA reparte las frases entre esas personas y usted lo comprueba. No se saca nada de ella hasta entonces. Si la grabadora puede exportar con «Speaker 1 / Speaker 2», sale más exacto.</p>
      <div class="iv-pers">${propuesta(t).map(filaP).join('')}</div><div class="row"><button type="button" class="btn ghost small" id="ivPerMas">Añadir otra persona</button></div>${X.contextoHTML(t)}
      <div class="row"><button type="button" class="btn solid" id="ivSepara">Separar las voces</button><small class="muted" id="ivSeparaM" role="status"></small></div></section>`;
  const guardaPers = (host, t) => { t.intervinientes = $$('[data-per]', host).map((d) => ({ n: $('[data-pn]', d).value.trim(), puesto: $('[data-pp]', d).value.trim(), rol: $('[data-pr]', d).value })); guardar(); };
  const conectaVoces = (host, t) => {
    const z = $('#ivQuien', host); if (!z) return; const c = $('[data-ctx]', z); if (c) c.oninput = () => { t.contexto = c.value; guardar(); };
    const cab = $('.iv-pers', z); if (!cab) return;
    const une = () => { $$('[data-per]', z).forEach((d) => { $$('input,select', d).forEach((i) => (i.onchange = () => guardaPers(z, t))); $('[data-px]', d).onclick = () => { d.remove(); guardaPers(z, t); }; }); }; une();
    $('#ivPerMas', z).onclick = () => { cab.insertAdjacentHTML('beforeend', filaP({ rol: 'empresa' })); une(); $$('[data-pn]', z).pop().focus(); };
    $('#ivSepara', z).onclick = async (e) => {
      guardaPers(z, t); const m = $('#ivSeparaM', z), nombres = quienes(t).map((p) => C.llano(p.n)); if (!quienes(t).some((p) => p.rol === 'empresa')) { m.textContent = 'Ponga al menos el nombre de una persona de la empresa.'; return; }
      if (new Set(nombres).size !== nombres.length) { m.textContent = 'Hay dos personas con el mismo nombre: añada el apellido.'; return; }
      if (!(A.ia && await A.ia.asegurar('Separar las voces'))) { m.textContent = 'Hace falta la conexión con la IA. Lo que ha escrito está guardado.'; return; }
      e.target.disabled = true; m.textContent = 'Separando quién dijo cada cosa… puede tardar un minuto.';
      try { const ok = await separar(t); if (!ok) { m.textContent = 'No se ha podido saber quién dijo la mayor parte. Añada más contexto o suba el archivo con los hablantes separados.'; e.target.disabled = false; return; } guardar(); V.int.abrirQuien(t.id); toast('Voces separadas. Compruebe quién es quién y confírmelo.', 'warn'); }
      catch (x) { m.textContent = 'No se ha podido: ' + x.message; e.target.disabled = false; }
    };
  };

  /* ---------- Pantalla: escucha en su orden ---------- */
  const experto = () => !document.body.classList.contains('iv-basico');
  const plegar = (nodos, titulo, nota, id, abierto) => { const l = nodos.filter(Boolean); if (!l.length) return null; const d = document.createElement('details'); d.className = 'iv-plega'; if (id) d.id = id; d.open = !!abierto; d.innerHTML = `<summary><b>${esc(titulo)}</b><small>${esc(nota)}</small></summary>`; l.forEach((x) => d.appendChild(x)); return d; };
  const escucha0 = VISTAS.escucha;
  VISTAS.escucha = (host) => {
    escucha0(host); const ST = S(), q = (s) => host.querySelector(':scope > ' + s), grid = q('.grid'), tr = ST.transcripciones.find((x) => x.id === V.int.get('trSel')) || ST.transcripciones[ST.transcripciones.length - 1];
    const [subir, detalle] = grid ? [...grid.children] : [], cuenta = q('.iv-cuenta'), quien = q('#ivQuien'), hist = q('.iv-hist'), reales = q('.iv-reales'), capt = host.querySelector('.iv-capt'), len = [q('#ivSecHuecos'), ...host.querySelectorAll(':scope > .grid')].filter((x) => x && x !== grid);
    if (capt) capt.remove(); if (grid) grid.remove();
    const captD = capt ? plegar([capt], 'Captura en directo', 'Apunte durante la reunión una frase tal cual la dicen', 'ivCaptD') : null, medidas = cuenta ? cuenta.querySelector('.iv-medidas') : null;
    const lenD = plegar(len.concat(medidas), 'Análisis del lenguaje', 'Cómo habla, qué repite y qué huecos asoman', 'ivLenD', experto()), histD = plegar([hist], 'Histórico de las transcripciones', 'Qué ha ido cambiando de una sesión a otra', 'ivHistD', experto()), datD = plegar([reales], 'Datos cargados de la empresa', 'Qué hay ya en los otros mundos', 'ivDatD');
    if (tr && detalle && !E.sinEtiquetas(tr)) { const c = document.createElement('div'); c.innerHTML = X.contextoHTML(tr); detalle.appendChild(c.firstChild); const x = $('[data-ctx]', detalle); x.oninput = () => { tr.contexto = x.value; guardar(); }; }
    [subir, cuenta, quien, tr ? detalle : null, q('.iv-ia'), q('#ivSecSug'), lenD, histD, captD, datD].forEach((x) => { if (x) host.appendChild(x); });
    $$('.iv-kpi', host).forEach((k) => k.addEventListener('click', () => { const d = document.getElementById(k.dataset.ir), p = d && d.closest('details'); if (p) p.open = true; }, true));
    if (tr) conectaVoces(host, tr);
    $$('[data-abre]', host).forEach((b) => (b.onclick = (e) => { e.preventDefault(); V.int.abrirQuien(b.dataset.abre); }));
    const b = $('#ivReap', host); if (b) { b.onclick = X.analizar; b.disabled = !!marcha; } const m = $('#ivMarcha', host); if (m) { m.hidden = !marcha; m.textContent = marcha || ''; } const u = $('#ivAntesIA', host); if (u) u.onclick = X.deshacer;
  };

  /* ================= GRUPO DE SOCIEDADES ================= */
  let GR = null, KC = null; const PIL = { liquidez: 'fin', rentabilidad: 'fin', crecimiento: 'com', familia: 'leg' };
  X.grupo = async (denuevo) => {
    const act = P() && P().empresas ? P().empresas.activa() : null, F = A.foto; if (!act || !F || !F.leer || act.modelo || act.grupo) return (GR = { es: false }); if (GR && GR.id === act.id && !denuevo) return GR;
    let K; try { K = await V.cuentas(denuevo); } catch (e) { return { es: act.tipoCliente === 'grupo', id: act.id, soc: [], sin: [], senales: [], error: true }; }
    if (!K.es) return (GR = { es: false, id: act.id }); const r = { sociedades: K.todas, sinCuentas: K.sin, hechos: K.hechos }, soc = K.soc.map((s) => { const u = s.serie[s.serie.length - 1]; return { id: s.id, n: s.n, sector: s.sector, anio: u.anio, ventas: u.ventas, resultado: u.resultado, fuente: s.fuente }; });
    return (GR = { es: true, id: act.id, n: r.sociedades.length, soc, sin: r.sinCuentas, senales: r.hechos.filter((h) => !h.menor && !h.declarado && (h.st === 'stop' || h.st === 'warn')).sort((a, b) => b.peso - a.peso).slice(0, 15).map((h) => ({ area: PIL[h.pilar] || 'leg', t: (h.socN && !norm(h.t).includes(norm(h.socN).slice(0, 8)) ? h.socN + ': ' : '') + h.t, cita: h.d || h.t, gravedad: h.st === 'stop' ? 5 : 3, de: (h.prueba && h.prueba.txt) || 'Mapa societario' })) });
  };

  /* ================= UN ÁREA, ENTERA Y SIN SALIR ================= */
  const EST_V = { ok: ['ok', 'Correcto'], desv: ['stop', 'Desviación'], na: ['', 'No aplica'], falta: ['warn', 'Falta la prueba'], pend: ['', 'Sin revisar'] };
  const MOD_P = { organigrama: 'Organigrama', 'lid-modelo': 'Liderazgo a medida', personas: 'Plantilla', puestos: 'Puestos', encaje: 'Encaje persona-puesto', equipos: 'Equipos' }, MOD_E = { plan: 'Plan de empresa', tablero: 'Cuadro de mando', dinero: 'Flujo del dinero', tesoreria: 'Tesorería', presupuesto: 'Presupuesto', cobros: 'Cobros', impuestos: 'Impuestos', ventas: 'Clientes', margen: 'Margen y demanda', comercial: 'Ventas en camino', marketing: 'Marketing', tiempos: 'Tiempos', lean: 'Procesos', compras: 'Compras', logistica: 'Logística', personas: 'Personas', origen: 'Origen de datos', expansion: 'Expansión', valoracion: 'Valoración', auditoria: 'Informe de auditoría' };
  const fraseS = (s) => { const c = s.origen === 'documentacion' ? '' : V.cita(s.cita), l = s.cita && s.origen !== 'documentacion' ? V.primeraInterno.localizar(s.cita) : null; return s.origen === 'documentacion' ? `<p>${esc(s.cita || '')}</p><small class="muted">Documento: ${esc(s.de || 'documentación de la cuenta')}</small>` : `${c ? `<p>«${esc(c)}»</p>` : ''}${s.cita ? `<details><summary>${c ? 'Tal como se dijo' : 'Lo que se dijo, sin repasar'}</summary><p class="muted">«${esc(s.cita)}»</p></details>` : ''}<small class="muted">${l ? `${esc(l.tr.nombre)} · ${fCorta(l.tr.fecha)} · ${esc(l.quien)}${l.pregunta ? ` · se hablaba de: ${esc(l.pregunta)}` : ''}` : 'Apuntado en la sesión'}</small>`; };
  const areaHTML = (aid) => {
    const ST = S(), a = D.area(aid), n = nivel(aid), ss = sintomasDe(aid).slice().sort((x, y) => (+y.gravedad || 3) - (+x.gravedad || 3)), cs = ST.causas.filter((c) => c.area === aid && c.estado !== 'descartada'), v = ST.verifica[aid] || {}, Q = D.VERIFICA[aid] || [];
    const estV = (i) => { const o = v[i] || {}; return EST_V[o.e && o.e !== 'pend' ? o.e : o.falta ? 'falta' : 'pend']; };
    return `<div class="row"><div><div class="eyebrow">Área</div><h3 style="margin:2px 0">${esc(a.n)}</h3><small class="muted">${esc(a.d)}</small></div><span class="spacer"></span><span class="iv-st ${n || ''}">${esc(n ? TRIAJE[n].n : 'Sin datos')}</span></div>
      <h4>Qué pasa · ${pl(ss.length, 'síntoma', 'síntomas')}</h4>${ss.length ? `<ul class="iv-cosas">${ss.map((s) => `<li data-sx="${s.id}"><b>${esc(s.t)}</b>${fraseS(s)}</li>`).join('')}</ul>` : '<p class="small muted">Nada apuntado todavía en esta área.</p>'}
      <h4>Por qué puede pasar · ${pl(cs.length, 'hipótesis', 'hipótesis')}</h4>${cs.length ? `<ul class="iv-cosas">${cs.map((c) => { const t = V.primeraInterno.causaTxt(c.ref) || {}, k = ss.filter((s) => s.causa === c.id).length; return `<li data-cx="${c.id}"><b>${esc(c.t)}</b>${t.q ? `<p>${esc(t.q)}</p>` : ''}${t.no ? `<p class="muted">Se descarta si: ${esc(t.no.charAt(0).toLowerCase() + t.no.slice(1))}</p>` : ''}<div class="row"><small class="muted">${k ? `Explica ${pl(k, 'síntoma', 'síntomas')} de esta área. ` : ''}${c.estado === 'confirmada' ? 'Confirmada.' : 'Por confirmar.'}</small><span class="spacer"></span>${c.estado === 'confirmada' ? '' : `<button type="button" class="btn small" data-cc="${c.id}">Confirmar</button>`}<button type="button" class="btn ghost small" data-cd="${c.id}">Descartar</button></div></li>`; }).join('')}</ul>` : '<p class="small muted">Sin hipótesis todavía.</p>'}
      <div class="row"><h4 style="margin:0">Qué hay que comprobar</h4><span class="spacer"></span><button type="button" class="btn solid small" id="ivDocIA">Revisar los documentos con IA</button></div><small class="muted" id="ivDocM" role="status">La IA lee los documentos de la cuenta que tratan esta área y responde cada punto con su documento.${(ST.docIA || {})[aid] ? ` Última lectura: ${fLarga(ST.docIA[aid].fecha)}, ${pl(ST.docIA[aid].docs.length, 'documento', 'documentos')}.` : ''}</small>
      <ul class="iv-cosas">${Q.map((t, i) => { const o = v[i] || {}, [k, l] = estV(i); return `<li data-vx="${i}"><div class="row"><b>${esc(t)}</b><span class="spacer"></span><span class="iv-st ${k}">${l}</span></div>${o.nota ? `<p>${esc(o.nota)}</p>` : ''}${o.ia ? `<details><summary>${esc(o.ia.doc)}</summary><p class="muted">«${esc(o.ia.cita)}»</p></details>` : ''}<div class="row"><select class="input small" data-ve="${i}" aria-label="Estado">${Object.keys(D.ESTADOS_V).map((x) => `<option value="${x}" ${(o.e || 'pend') === x ? 'selected' : ''}>${D.ESTADOS_V[x]}</option>`).join('')}</select>${o.e === 'desv' && !ST.hallazgos.some((h) => h.de === aid + ':' + i) ? `<button type="button" class="btn small" data-vh="${i}">Pasar a hallazgos</button>` : ''}</div></li>`; }).join('')}</ul>
      <h4>Nota del consultor</h4><textarea class="input" rows="2" id="ivAreaN" placeholder="Solo para usted">${esc((ST.areas[aid] || {}).nota || '')}</textarea>
      <details class="iv-mods"><summary>Módulos de Atalaya sobre esta área (se abren en otra pestaña)</summary><div class="iv-links">${(a.est || []).map((m) => `<a class="chip" target="_blank" rel="noopener" href="estrategia.html#${m}">${esc(MOD_E[m] || m)}</a>`).concat((a.per || []).map((m) => `<a class="chip" target="_blank" rel="noopener" href="personas.html#${m}">${esc(MOD_P[m] || m)}</a>`), a.sim ? ['<a class="chip" target="_blank" rel="noopener" href="app.html#riesgos">Simulador</a>'] : [], a.mesa ? ['<a class="chip" target="_blank" rel="noopener" href="mesa.html#agenda">Mesa de trabajo</a>'] : []).join('')}</div></details>`;
  };
  X.area = (aid, foco) => {
    if (!D.area(aid)) return; const vieja = $('#ivArea'); if (vieja) vieja.remove(); const antes = document.activeElement, back = document.createElement('div'); back.className = 'ef-back'; back.id = 'ivArea'; back.innerHTML = '<div class="ef-card glass iv-areaV" role="dialog" aria-modal="true" tabindex="-1"><button type="button" class="icon-btn ef-x" aria-label="Cerrar">×</button><div class="stack" data-c></div></div>'; document.body.appendChild(back);
    let cambio = false; const caja = $('[data-c]', back), cerrar = () => { back.remove(); removeEventListener('keydown', tecla); if (cambio) render(); const d = antes && antes.isConnected ? antes : $(`[data-ver="${aid}"]`); if (d && d.focus) d.focus({ preventScroll: true }); }, tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    addEventListener('keydown', tecla); back.addEventListener('click', (e) => { if (e.target === back) cerrar(); }); $('.ef-x', back).onclick = cerrar; $('.iv-areaV', back).setAttribute('aria-label', D.area(aid).n);
    const pinta = () => {
      const ST = S(); caja.innerHTML = areaHTML(aid); ST.areas[aid] = ST.areas[aid] || {}; ST.verifica[aid] = ST.verifica[aid] || {}; const toca = () => { cambio = true; guardar(); pinta(); };
      $$('[data-cc]', caja).forEach((b) => (b.onclick = () => { const c = ST.causas.find((x) => x.id === b.dataset.cc); c.estado = 'confirmada'; c.validada = new Date().toISOString(); toca(); }));
      $$('[data-cd]', caja).forEach((b) => (b.onclick = () => { ST.causas.find((x) => x.id === b.dataset.cd).estado = 'descartada'; toca(); }));
      $$('[data-ve]', caja).forEach((s) => (s.onchange = () => { const o = (ST.verifica[aid][s.dataset.ve] = ST.verifica[aid][s.dataset.ve] || {}); o.e = s.value; o.mano = true; delete o.falta; toca(); }));
      $$('[data-vh]', caja).forEach((b) => (b.onclick = () => { const i = b.dataset.vh, o = ST.verifica[aid][i], h = { id: uid(), t: o.nota || D.VERIFICA[aid][i], area: aid, gravedad: 3, origen: 'auditoria', de: aid + ':' + i, doc: o.ia ? o.ia.doc : '' }, c = sugerirCausa(h); if (c) h.causa = asegurarCausa(c).id; ST.hallazgos.push(h); toca(); toast('Hallazgo añadido a esta área.'); }));
      $('#ivAreaN', caja).oninput = (e) => { ST.areas[aid].nota = e.target.value; cambio = true; guardar(); };
      const b = $('#ivDocIA', caja), m = $('#ivDocM', caja); b.onclick = async () => { b.disabled = true; try { const r = await X.revisarDocs(aid, (t) => { if (m.isConnected) m.textContent = t; }); if (r) { cambio = true; if (back.isConnected) { pinta(); $('#ivDocM', caja).textContent = r; } return; } } catch (x) { m.textContent = 'No se ha podido: ' + x.message; } b.disabled = false; };
    };
    pinta(); const f = foco && $(foco, caja); $('.iv-areaV', back).focus({ preventScroll: true }); if (f) { f.scrollIntoView({ block: 'center' }); f.classList.add('iv-flash'); setTimeout(() => f.classList.remove('iv-flash'), 1800); }
  };

  /* ---------- Documentos de la cuenta que lee la IA ---------- */
  let DOCS = null; const AREA_MOD = {}; D.AREAS.forEach((a) => (a.est || []).forEach((m) => { if (!AREA_MOD[m]) AREA_MOD[m] = a.id; }));
  const documentos = async () => {
    const id = P().empresaId(); if (DOCS && DOCS.id === id && Date.now() - DOCS.t < 6e5) return DOCS.L; const L = [], T = (window.AtalayaTipos || {}).TIPOS || {};
    if (P().mode === 'server') try { const r = await P().api('/biblioteca/' + encodeURIComponent(id)); Object.entries(r.docs || {}).forEach(([k, f]) => { if (f && f.tipo !== 'transcripcion') L.push({ bib: k, n: String(f.ruta || k).split('/').pop(), tipo: (T[f.tipo] || [''])[0], familia: (T[f.tipo] || [])[1] || 'otro', anio: f.anio }); }); } catch (e) { /* sin biblioteca */ }
    try { const est = await P().loadData('estrategia'); (((est || {}).origen || {}).docs || []).forEach((d) => { if (d.texto && !L.some((x) => C.llano(x.n) === C.llano(d.nombre))) L.push({ n: d.nombre, texto: d.texto, familia: 'gestion', areas: (d.temas || []).map((m) => AREA_MOD[m]).filter(Boolean) }); }); } catch (e) { /* sin documentos */ }
    DOCS = { id, t: Date.now(), L }; return L;
  };
  X.revisarDocs = async (aid, dice) => {
    if (!(A.ia && await A.ia.asegurar('Revisar los documentos'))) { dice('Hace falta la conexión con la IA para leer los documentos.'); return null; }
    dice('Buscando los documentos de esta área…'); const ST = S(), Q = D.VERIFICA[aid] || [], todos = await documentos(), sel = C.elegir(aid, Q, todos, 10);
    if (!sel.length) { dice(todos.length ? `Ninguno de los ${todos.length} documentos de la cuenta trata esta área.` : 'Esta cuenta no tiene documentos leídos. Súbalos en «Documentación» o conecte la carpeta de la empresa.'); return null; }
    let tot = 0; const leidos = [];
    for (const d of sel) { if (tot > 150000) break; if (d.texto == null) try { d.texto = ((await P().api(`/biblioteca/${encodeURIComponent(P().empresaId())}/${d.bib}/texto`)).paginas || []).map((x) => (typeof x === 'string' ? x : (x && (x.t || x.texto)) || '')).join('\n'); } catch (e) { d.texto = ''; } const t = d.texto.slice(0, 30000); if (t.trim().length < 60) continue; tot += t.length; leidos.push({ n: d.n, texto: t }); }
    if (!leidos.length) { dice('Los documentos de esta área son imágenes y no tienen texto: páselos a texto en la carpeta de la empresa.'); return null; }
    dice(`Leyendo ${pl(leidos.length, 'documento', 'documentos')}… puede tardar un minuto.`);
    const r = await pedir('documentos', `Auditoría de «${D.area(aid).n}» en ${empresa()}. Para cada punto, diga lo que consta en los documentos: "ok" si el documento está y no se ve problema, "desv" si está y muestra un problema o algo que no cuadra, "falta" si no está en lo que ha leído. En "ok" y "desv" ponga el nombre exacto del documento y una frase literal suya. En "nota", una o dos frases cortas para el consultor, sin cifras que no estén en el documento.\nPuntos:\n${Q.map((q, i) => `${i + 1}. ${q}`).join('\n')}`, '{"puntos":[{"i":1,"estado":"ok|desv|falta","documento":"nombre exacto","cita":"frase literal","nota":"qué consta"}]}', leidos.map((d) => `### Documento: ${d.n}\n${d.texto}`).join('\n\n'));
    if (!r) { dice('La IA no ha respondido. Vuelva a intentarlo.'); return null; } const R = C.revisarPuntos(r, Q.length, leidos), v = (ST.verifica[aid] = ST.verifica[aid] || {}); let ok = 0, desv = 0, falta = 0, suyos = 0;
    Q.forEach((q, i) => { const x = R[i], o = v[i] || {}; if (o.mano || (o.e && o.e !== 'pend' && !o.ia)) { suyos++; return; } if (x.e === 'falta') { falta++; v[i] = { e: 'pend', falta: true, nota: x.nota || 'No está en los documentos leídos: hay que pedirlo.' }; } else { if (x.e === 'ok') ok++; else desv++; v[i] = { e: x.e, nota: x.nota, ia: { doc: x.doc, cita: x.cita, fecha: hoy() } }; } });
    ST.docIA = ST.docIA || {}; ST.docIA[aid] = { fecha: hoy(), docs: leidos.map((d) => d.n) }; guardar();
    return `Leídos: ${leidos.map((d) => d.n).join(', ')}. ${pl(ok, 'punto correcto', 'puntos correctos')}, ${pl(desv, 'desviación', 'desviaciones')} y ${falta} sin prueba.${suyos ? ` No se han tocado ${suyos} que había marcado usted.` : ''}`;
  };

  /* ================= INFORME DE LA SESIÓN PREVIA ================= */
  const usted = (t) => V.primeraInterno.paraUsted(t), minus = (t) => { t = String(t || '').trim(); return t.charAt(0).toLowerCase() + t.slice(1); }, punto = (t) => String(t || '').trim().replace(/[.;,\s]+$/, '') + '.';
  const areasInf = () => ruta().filter((x) => x.ss.length).slice(0, 5);
  const datosInf = () => ({ empresa: empresa(), areas: areasInf().map((x) => ({ area: x.a.id, nombre: x.a.n, prioridad: x.n ? TRIAJE[x.n].n : '', sintomas: x.ss.slice(0, 8).map((s) => ({ que: s.t, dicho: s.origen === 'documentacion' ? '' : V.cita(s.cita), documento: s.origen === 'documentacion' ? `${s.de}: ${s.cita}` : '' })), causas: x.cs.slice(0, 4).map((c) => c.t), comprobar: (D.VERIFICA[x.a.id] || []).slice(0, 4) })), objetivos: (S().objetivos || []).filter((o) => o.especifica).slice(0, 6).map((o) => o.especifica) });
  const firmaInf = () => hash(JSON.stringify(datosInf()));
  X.redactar = async () => {
    const d = datosInf(); if (!d.areas.length) return false;
    const r = await pedir('informe', 'Redacte para el gerente el informe de la sesión previa, de usted y en español de España, en frases cortas y normales, sin tecnicismos ni superlativos. Es una primera foto: diga «por lo que nos ha contado» y no dé nada por comprobado. Por cada área: "situacion" (qué pasa, en dos o tres frases que se entiendan solas, juntando los síntomas; no los enumere), "importa" (qué supone para su empresa, una frase) y "haremos" (qué vamos a comprobar, una frase). "resumen": tres o cuatro frases con lo principal y por dónde empezar. No copie frases textuales, no use comillas, no nombre a personas y no ponga cifras que no estén en los datos.', '{"resumen":"","areas":[{"area":"id","situacion":"","importa":"","haremos":""}]}', JSON.stringify(d));
    const x = C.revisarInforme(r, d, d.areas.map((a) => a.area)); if (!x) return false; S().redaccion = Object.assign(x, { firma: hash(JSON.stringify(d)), fecha: hoy() }); guardar(); return true;
  };
  V.informes.primeraDetalle = V.informes.primera;
  V.informes.primera = () => {
    const In = A.informe; In.reset(); V.primeraInterno.revisar(); const ST = S(); ST.informes = ST.informes || {}; ST.informes.primera = new Date().toISOString(); guardar();
    const L = areasInf(), R = ST.redaccion && ST.redaccion.firma === firmaInf() ? ST.redaccion : { areas: {} }, causas = causasOrdenadas(), carU = V.carenciaU || minus;
    const sitR = (x) => { const l = [...new Set(x.ss.map((s) => minus(usted(carU(s.t)))))].slice(0, 3); return `Por lo que nos ha contado, ${l.length > 1 ? l.slice(0, -1).join('; ') + '; y ' + l[l.length - 1] : l[0]}.`; };
    const impR = (x) => { const s = x.ss.find((y) => y.patron), p = s && D.patron(s.patron); return p && p.cuesta ? punto(usted(p.cuesta)) : ''; };
    let h = In.cover({ empresa: empresa(), tipo: 'Auditoría integral', kicker: 'Sesión previa', titulo: 'Lo que hemos entendido', sector: KC ? KC.sector : '', ambito: KC && KC.es ? `${KC.todas.length} sociedades` : '', subtitulo: `Sesión del ${fLarga(ST.sesion.fecha)}` });
    h += In.summary('En pocas palabras', `<p>${R.resumen ? esc(R.resumen) : L.length ? `De esta primera conversación salen ${pl(L.length, 'área', 'áreas')} que conviene mirar: ${esc(L.map((x) => x.a.n.toLowerCase()).join(', '))}. Empezaríamos por ${esc(L[0].a.n.toLowerCase())}. Es una primera foto: todavía no hemos comprobado nada con sus documentos.` : 'En esta primera conversación no hemos concretado todavía qué hay que mejorar. La siguiente recorre las áreas de la empresa con usted.'}</p>`);
    const objs = (ST.objetivos || []).filter((o) => o.especifica && !(V.objSmart && V.objSmart.esContrato(o))).slice(0, 6);
    if (objs.length) h += In.section('Lo que quiere conseguir', `<ul>${objs.map((o) => `<li><b>${esc(o.especifica)}</b>${o.indicador && o.valor ? `<br><span class="rp-muted">${esc(o.indicador)}: ${esc(o.actual || 'por medir')} → ${esc(o.valor)} ${esc(o.unidad || '')}${o.fecha ? ', antes del ' + fLarga(o.fecha) : ''}</span>` : ''}</li>`).join('')}</ul>`);
    L.forEach((x) => { const t = R.areas[x.a.id] || {}, sig = x.ss.filter((s) => s.origen !== 'documentacion' && V.cita(s.cita)).sort((a, b) => (+b.gravedad || 3) - (+a.gravedad || 3))[0], docs = [...new Set(x.ss.filter((s) => s.origen === 'documentacion').map((s) => s.de).filter(Boolean))].slice(0, 3), imp = t.importa || impR(x);
      h += In.section(x.a.n, `<div class="pdf-keep"><p>${x.n ? In.pill(x.n, TRIAJE[x.n].n) + ' ' : ''}${esc(t.situacion || sitR(x))}</p>${sig && !t.situacion ? `<p class="rp-muted">En sus palabras: «${esc(V.cita(sig.cita))}»</p>` : ''}${imp ? `<p><b>Por qué importa.</b> ${esc(imp)}</p>` : ''}<p><b>Qué vamos a comprobar.</b> ${esc(t.haremos || punto((D.VERIFICA[x.a.id] || []).slice(0, 2).join('; ')))}</p>${docs.length ? `<p class="rp-muted">Documentos vistos: ${esc(docs.join(', '))}</p>` : ''}</div>`); });
    const ct = D.CONSTANTES.filter((c) => cte(c.id)); if (ct.length >= 3) h += In.section('Las constantes de la empresa', `<div class="pdf-keep" style="max-width:560px">${V.monitor('claro')}</div>`, 'Como en una consulta: 1 es que va bien y 5 que hay que atenderlo ya.');
    if (GR && GR.es && GR.soc.length) h += In.section('Las sociedades del grupo', In.table(['Sociedad', 'Ventas', 'Documento'], GR.soc.map((s) => [s.n, s.ventas == null ? 'Sin dato' : `${A.foto.eur(s.ventas)} (${s.anio})`, s.fuente || '—'])) + (GR.sin.length ? `<p class="rp-muted">Sin cuentas todavía: ${esc(GR.sin.join(', '))}.</p>` : ''));
    if (causas.length) h += In.section('Por dónde empezar', `<ol>${causas.slice(0, 3).map((x) => `<li><b>${esc(usted(x.c.t))}</b>${x.c.estado === 'confirmada' ? '' : ' <span class="rp-muted">(por confirmar)</span>'}</li>`).join('')}</ol>`, 'Primero lo que protege la caja, después lo que mejora el beneficio y después el crecimiento.');
    const pedirE = [...new Set(L.slice(0, 4).flatMap((x) => (D.VERIFICA[x.a.id] || []).slice(0, 2)))]; if (pedirE.length) h += In.section('Qué necesitamos de usted', `<ul>${pedirE.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`);
    h += In.foot('Primera foto con lo que nos ha contado: se comprueba en la auditoría integral. Lo jurídico y lo fiscal, a validar con su asesoría.');
    In.open({ titulo: 'Informe de la sesión previa · ' + empresa(), html: h, clave: 'iv:primera', calidad: V.calidadDe('iv:primera', KC) });
  };
  // Abrir el informe: si hay IA y algo ha cambiado, primero lo redacta
  X.informe = async (b) => { const t0 = b && b.textContent; if (await via() && areasInf().length && !(S().redaccion && S().redaccion.firma === firmaInf())) { if (b) { b.disabled = true; b.textContent = 'Redactando el informe…'; } try { await aclarar(); await X.redactar(); } catch (e) { toast('El informe sale sin la redacción de la IA: ' + e.message, 'warn'); } if (b) { b.disabled = false; b.textContent = t0; } } try { KC = await V.cuentas(); await X.grupo(); } catch (e) { /* sin cuentas */ } V.informes.primera(); };

  /* ---------- Triaje, foto e informes: todo se abre donde está ---------- */
  ['triaje', 'foto', 'informes', 'auditoria'].forEach((k) => { const v0 = VISTAS[k]; if (!v0) return; VISTAS[k] = (host) => { v0(host);
    $$('[data-ver]', host).forEach((b) => (b.onclick = () => X.area(b.dataset.ver, b.dataset.foco || '')));
    $$('[data-inf="primera"], #svInfPrevia', host).forEach((b) => (b.onclick = () => X.informe(b)));
    const g = $('#ivCrearAud', host); if (g) { const f = g.onclick; g.onclick = () => f(); } }; });
})();
