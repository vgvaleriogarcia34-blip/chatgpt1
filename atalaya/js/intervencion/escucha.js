/* Atalaya 360° · Auditoría integral · escucha de la sesión
   Lee la transcripción de la reunión (texto, SRT o VTT, Word o PDF exportados de la grabadora o de la
   herramienta de actas), separa quién habla y lee entre líneas lo que dice el empresario:
   · los siete huecos que delata su lenguaje, con la cita literal que los sostiene;
   · cómo habla: absolutos, causa fuera, obligación, emoción, quitar importancia, urgencias, «todo pasa por mí»,
     el «yo» frente al «nosotros» y las palabras que más repite;
   · resignificar: lo que dice, lo que puede estar diciendo de verdad y la pregunta que lo confirma;
   · una estimación de sus constantes (tensión, temperatura, dependencia) para contrastar con la del consultor.
   Con Claude disponible (servidor o visor), añade una lectura en profundidad del contexto. */
(function () {
  const A = (window.Atalaya = window.Atalaya || {});
  const D = () => A.intervDatos;
  const E = (A.intervEscucha = {});
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const STOP = new Set('de la que el en y a los se del las un por con no una su para es al lo como mas más pero sus le ya o este si porque esta entre cuando muy sin sobre tambien también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mi antes algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mis tu te ti tus ellas nosotras vosotros os mio mia tuyo suyo nuestro vuestro esos esas estoy esta estamos estan ser soy es son era fue ha he han hemos habia tiene tengo tenemos tienen hacer hace hago bueno pues vale claro entonces digo dice decir osea o_sea vamos ahi alli aqui asi tambien cosa cosas vez veces ver igual luego ahora bien sea van va voy sí si eh ah mm'.split(' '));

  /* ---------- Leer la transcripción ---------- */
  E.leerArchivo = async (file) => {
    const n = file.name.toLowerCase();
    if (/\.(srt|vtt|txt|md|json)$/.test(n)) return file.text();
    if (A.docs && A.docs.read) return (await A.docs.read(file)).texto;
    return file.text();
  };
  // Turnos: «Nombre: texto», «Speaker 1 00:01:02» + líneas, bloques SRT/VTT con «<v Nombre>» o «Nombre:».
  // «Nota: …», «Objetivo: …», «Pues mira: …» no son quien habla: esa línea sigue en el turno de quien hablaba.
  const ETIQUETAS = new Set('nota notas objetivo objetivos pregunta preguntas respuesta respuestas resumen acuerdo acuerdos tema temas punto puntos importante ejemplo ejemplos fecha hora asunto conclusion conclusiones idea ideas observacion observaciones tarea tareas accion acciones pendiente pendientes duracion lugar asistentes agenda orden contexto problema problemas solucion propuesta precio total motivo causa riesgo riesgos dato datos anexo titulo capitulo paso fase seccion apartado ojo atencion aviso cita resultado resultados decision decisiones siguiente proximo proximos bueno pues mira vale oye entonces claro eso esto ahora luego primero segundo tercero despues ademas o sea es decir por ejemplo y pero'.split(' '));
  const CONECTOR = /^(de|del|la|las|los|y|e|i|da|van|von|el)$/;
  const esPersona = (n) => {
    const ws = String(n || '').trim().split(/\s+/), k = norm(n).trim();
    if (!ws[0] || ws.length > 4 || ETIQUETAS.has(k) || ETIQUETAS.has(norm(ws[0]))) return false;
    return ws.every((w, i) => /^[A-ZÁÉÍÓÚÑ]/.test(w) || /^\d+$/.test(w) || (i > 0 && CONECTOR.test(w)));
  };
  E.esPersona = esPersona;
  E.parse = (texto) => {
    const lineas = String(texto || '').replace(/\r/g, '').split('\n');
    const turnos = []; let actual = null;
    const ts = /^\s*\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?(\s*-->\s*\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?)?\s*$/;
    // Minuto de la grabación, si el archivo lo trae («00:12:30», «[03:15]», «Speaker 1 00:01:02»): cada turno guarda el suyo en «m»
    let marca = null;
    const minuto = (x) => { const k = String(x || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/); if (!k) return; marca = k[3] != null ? +k[1] * 60 + +k[2] : +k[1]; };
    const push = (h, t) => { t = t.trim(); if (!t) return; if (actual && actual.h === h) actual.t += ' ' + t; else { actual = { h, t }; if (marca != null) actual.m = marca; turnos.push(actual); } };
    let hablante = E.SIN;
    lineas.forEach((l) => {
      const s = l.trim(); if (ts.test(s)) { minuto(s); return; }
      if (!s || s === 'WEBVTT' || /^\d+$/.test(s) || /^NOTE\b/.test(s)) return;
      if (/^\[?\d{1,2}:\d{2}/.test(s)) minuto(s);
      let m = s.match(/^<v\s+([^>]+)>(.*?)(<\/v>)?$/i); if (m) { hablante = m[1].trim(); push(hablante, m[2]); return; }
      // «Speaker 1 00:01:02» o «Ana García 01:02» en línea propia
      m = s.match(/^([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ .'-]{0,38}?)\s+\(?\d{1,2}:\d{2}(:\d{2})?\)?\s*$/); if (m && esPersona(m[1])) { hablante = m[1].trim(); minuto(s.slice(m[1].length)); return; }
      // «Nombre: texto» o «[00:01] Nombre: texto»
      m = s.match(/^(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ .'-]{0,38}?)\s*[:：]\s+(.+)$/); if (m && esPersona(m[1])) { hablante = m[1].trim(); push(hablante, m[2]); return; }
      push(hablante, s.replace(/^\[?\d{1,2}:\d{2}(:\d{2})?\]?\s*/, ''));
    });
    const cuenta = {}; turnos.forEach((x) => { cuenta[x.h] = (cuenta[x.h] || 0) + x.t.split(/\s+/).length; });
    const hablantes = Object.keys(cuenta).map((h) => ({ n: h, palabras: cuenta[h] })).sort((a, b) => b.palabras - a.palabras);
    return { turnos, hablantes };
  };
  E.SIN = 'Sin identificar';

  /* ---------- Quién es quién ----------
     Cada transcripción guarda el papel de cada voz: tr.roles = { [hablante]: 'consultor' | 'empresa' | 'otro' },
     tr.rolesConfirmados (lo ha confirmado el consultor) y tr.nombres = { [hablante]: { n, puesto } } (solo para mostrar:
     los turnos siguen con la etiqueta original). La detección solo propone, con su confianza: se audita lo que dice la
     empresa cuando los papeles están confirmados o la propuesta es clara (nombre del consultor o patrón de preguntas). */
  // La voz del consultor: preguntas, lo que explica o propone (la sesión, la propuesta, «como os he comentado», «te explico»…)
  E.VOZ_CONS = /(\?|¿|\b(como (os|te|le|les) (he|hemos) (comentado|dicho|explicado|contado)|(te|os|le|les) (explico|cuento|propongo|pregunto|recomiendo|comento)|vamos a (ver|trabajar|hacer|empezar|repasar|hablar|centrarnos)|lo que vamos a hacer|lo que (yo )?(veo|haria|recomiendo)|mi recomendacion|nuestro (metodo|trabajo|equipo|enfoque)|nuestra (metodologia|propuesta)|la (propuesta|auditoria|intervencion|metodologia)|esta (sesion|hora|reunion)|en la (sesion|primera sesion)|cuentame|cuenteme|dime|digame|hablame|hableme|imaginate|imaginese|piensa en|piense en|antes de empezar|business avance|el consultor|consultoria)\b)/;
  const ROL_CONS = /^(consultor|consultora|consultores|entrevistador|entrevistadora|asesor|asesora|auditor|auditora)\b/;
  const ROL_EMP = /^(cliente|empresario|empresaria|gerente|entrevistado|entrevistada|director|directora|propietario|propietaria)\b/;
  E.ROLES = { consultor: 'Consultor', empresa: 'Empresa', otro: 'Otro' };
  const toks = (s) => norm(s).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter((w) => w && !CONECTOR.test(w));
  // Nombres del consultor y de su equipo (de la sesión, de la cuenta y la lista del equipo), sin repetir
  E.listaNombres = (...xs) => [...new Set([].concat(...xs).flatMap((x) => String(x || '').split(/[,;\n]|\s+y\s+/)).map((x) => x.trim()).filter((x) => toks(x).length))];
  // ¿Esta voz es esta persona? Nombre completo, o solo el nombre de pila si no hay otra voz que lo comparta
  const casa = (h, nombre, hs) => {
    const a = toks(h), b = toks(nombre); if (!a.length || !b.length || a.every((w) => /^\d+$/.test(w))) return false;
    if (a.join(' ') === b.join(' ')) return true;
    if (a.length >= 2 && b.length >= 2) return a[0] === b[0] && a[1] === b[1];
    const corto = a.length < b.length ? a : b, largo = a.length < b.length ? b : a;
    if (!corto.every((w) => largo.includes(w))) return false;
    return hs.filter((x) => toks(x.n)[0] === b[0]).length === 1; // un nombre de pila compartido por dos voces no decide
  };
  E.sinEtiquetas = (tr) => { const hs = (tr && tr.hablantes) || []; return !hs.length || hs.every((h) => h.n === E.SIN); };
  // Propone el papel de cada voz y dice con qué confianza: 'alta' (se audita sin esperar), 'media' o 'baja' (no se audita
  // hasta que el consultor confirme) o 'sin' (el archivo no separa quién habla: no se audita).
  E.detectarRoles = (parsed, consultores) => {
    const hs = (parsed.hablantes || []).filter((h) => h.n !== E.SIN), roles = {};
    (parsed.hablantes || []).forEach((h) => { roles[h.n] = h.n === E.SIN ? 'otro' : 'empresa'; });
    if (!hs.length) return { roles, confianza: 'sin', motivo: 'El archivo no separa quién habla.' };
    if (hs.length === 1) return { roles, confianza: 'baja', motivo: 'Solo hay una voz en la transcripción.' };
    const nombres = E.listaNombres(consultores || []);
    const porNombre = hs.filter((h) => ROL_CONS.test(norm(h.n)) || nombres.some((c) => casa(h.n, c, hs)));
    const empNombre = hs.filter((h) => ROL_EMP.test(norm(h.n)));
    if (porNombre.length && porNombre.length < hs.length) {
      porNombre.forEach((h) => { roles[h.n] = 'consultor'; });
      return { roles, confianza: 'alta', motivo: `${porNombre.map((h) => h.n).join(' y ')} ${porNombre.length > 1 ? 'coinciden' : 'coincide'} con el nombre del consultor.` };
    }
    // Sin nombre: quien lleva la conversación (pregunta, explica, propone) es el consultor; puede haber más de uno
    const voz = {}; (parsed.turnos || []).forEach((x) => { if (x.h === E.SIN) return; const v = voz[x.h] || (voz[x.h] = { n: 0, c: 0 }); v.n++; if (E.VOZ_CONS.test(norm(x.t))) v.c++; });
    const r = hs.map((h) => ({ n: h.n, turnos: (voz[h.n] || {}).n || 0, q: voz[h.n] ? voz[h.n].c / voz[h.n].n : 0 })).sort((a, b) => b.q - a.q);
    const cons = r.filter((x) => x.q >= 0.5 && x.turnos >= 2 && !empNombre.some((e) => e.n === x.n)), emp = r.filter((x) => !cons.includes(x));
    if (!cons.length || !emp.length) return { roles, confianza: empNombre.length ? 'media' : 'baja', motivo: 'No se distingue con seguridad quién lleva la conversación.' };
    cons.forEach((x) => { roles[x.n] = 'consultor'; });
    const hueco = Math.min(...cons.map((x) => x.q)) - Math.max(...emp.map((x) => x.q));
    const turnosC = cons.reduce((a, x) => a + x.turnos, 0);
    const alta = hueco >= 0.3 && turnosC >= 3;
    return { roles, confianza: alta ? 'alta' : 'media', motivo: alta ? `${cons.map((x) => x.n).join(' y ')} ${cons.length > 1 ? 'llevan' : 'lleva'} la conversación (casi todas sus intervenciones son preguntas o explicaciones).` : 'Las preguntas están repartidas: no se distingue con seguridad quién es el consultor.' };
  };
  // Las voces de la empresa que se auditan. Vacío si no se sabe: sin confirmar y sin una propuesta clara, o sin hablantes.
  // Las auditorías guardadas antes de los papeles (sin tr.roles) siguen con su lista de clientes tal cual, hasta que se confirmen.
  E.empresaDe = (tr) => {
    if (!tr || E.sinEtiquetas(tr)) return new Set();
    if (tr.roles) return tr.rolesConfirmados || tr.rolesConfianza === 'alta' ? new Set(Object.keys(tr.roles).filter((h) => tr.roles[h] === 'empresa' && h !== E.SIN)) : new Set();
    return new Set((tr.clientes || []).filter((h) => h !== E.SIN));
  };
  E.auditable = (tr) => E.empresaDe(tr).size > 0;
  // Para sacar algo NUEVO (objetivos, respuestas del guion, constantes, síntomas a la foto) no basta con la lista guardada:
  // hacen falta papeles fiables (confirmados o propuesta clara; o, en lo guardado antes de los papeles, elegidos a mano).
  // Para enseñar lo ya guardado sigue valiendo E.empresaDe.
  E.fiable = (tr) => !!tr && !E.sinEtiquetas(tr) && (tr.roles ? !!(tr.rolesConfirmados || tr.rolesConfianza === 'alta') : !!tr.clientesManual) && E.empresaDe(tr).size > 0;
  E.empresaFiable = (tr) => (E.fiable(tr) ? E.empresaDe(tr) : new Set());
  // Quién dijo una frase y dónde: { tr, j, h, empresa, fiable } en la primera transcripción donde aparece (o null)
  E.dondeCita = (cita, trs) => {
    let hallada = null;
    for (const tr of [].concat(trs || [])) {
      const set = E.empresaDe(tr), v = set.size ? E.verificarCita(cita, tr, (x) => set.has(x.h)) : null, j = v ? v.j : -1;
      if (j >= 0) { const r = { tr, j, h: tr.turnos[j].h, empresa: true, fiable: E.fiable(tr) }; if (r.fiable) return r; hallada = hallada || r; continue; }
      const k = E.citaEnTurno(cita, tr); if (k >= 0 && !hallada) hallada = { tr, j: k, h: tr.turnos[k].h, empresa: false, fiable: E.fiable(tr) };
    }
    return hallada;
  };
  E.papelDe = (tr, h) => (tr.roles ? tr.roles[h] || 'otro' : E.empresaDe(tr).has(h) ? 'empresa' : 'consultor');
  // Con papeles confirmados (o elegidos a mano antes de existir los papeles)
  E.rolesOk = (tr) => !!(tr && (tr.rolesConfirmados || (!tr.roles && tr.clientesManual)));
  E.nombreDe = (tr, h) => { const x = (tr && tr.nombres && tr.nombres[h]) || {}; const n = String(x.n || '').trim() || h, p = String(x.puesto || '').trim(); return p ? `${n} · ${p}` : n; };
  // Texto para la IA: cada línea con su papel («EMPRESA (Julián Ribera · gerente): …», «CONSULTOR (Elena Ríos): …»)
  E.textoConRoles = (tr) => { const set = E.empresaDe(tr); return (tr.turnos || []).map((x) => { const r = set.has(x.h) ? 'EMPRESA' : tr.roles && tr.roles[x.h] === 'otro' ? 'OTRO' : 'CONSULTOR'; return `${r} (${E.nombreDe(tr, x.h)}): ${x.t}`; }).join('\n'); };
  // Texto llano para cotejar citas: sin mayúsculas, tildes, puntuación ni espacios de más. Las cifras con puntos de miles se
  // juntan (1.200.000 → 1200000) y un decimal sigue siendo una sola cifra (3,5 no contiene un 3); «%» y «€» cuentan como
  // «por ciento» y «euros», para que una cifra no cambie de unidad.
  const llano = (s) => norm(s).replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d)[.,'](?=\d)/g, '$1d').replace(/%/g, ' por ciento ').replace(/€/g, ' euros ').replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Cotejo aproximado (los primeros 60 caracteres del trozo más largo): solo para lo que se quiere APARTAR, por ejemplo una cita
  // que aparece en un turno del consultor. Para dar una cita por buena se usa E.verificarCita.
  const trozo = (cita) => { const ps = String(cita || '').split(/…|\.\.\./).map(llano).sort((a, b) => b.length - a.length); return (ps[0] || '').slice(0, 60).trim(); };
  E.citaEnTurno = (cita, tr, filtro) => { const c = trozo(cita); if (c.length < 8) return -1; return (tr.turnos || []).findIndex((x) => (!filtro || filtro(x)) && llano(x.t).includes(c)); };
  /* Cita verificada: el pasaje entero está en la transcripción, palabra por palabra (sin contar mayúsculas, tildes, espacios ni
     puntuación), con sus cifras exactas («50» no vale por «150» ni se puede añadir una cifra). Los puntos suspensivos separan
     trozos que deben aparecer todos y en su orden, en el mismo turno o en los turnos seguidos de la misma voz (la misma persona
     que sigue hablando tras una intervención breve de otra: hasta dos turnos más suyos, con un turno de otra voz en medio como
     mucho). «filtro» dice qué turnos valen para empezar la cita (los de la empresa, por ejemplo). Devuelve { j, fin, h }: el
     turno donde empieza, el turno donde acaba y quién lo dice; o null. Una cita guardada recortada a 300 caracteres puede
     acabar a mitad de palabra: esa última palabra (si no es una cifra) vale como comienzo de la del texto. */
  const fragmentos = (cita) => String(cita || '').split(/\[…\]|\(…\)|\[\.\.\.\]|\(\.\.\.\)|…|\.\.\./).map(llano).filter(Boolean);
  E.verificarCita = (cita, tr, filtro) => {
    const fs = fragmentos(cita); if (fs.join(' ').length < 8) return null;
    const cortada = String(cita || '').trim().length >= 300, T = (tr && tr.turnos) || [];
    for (let j = 0; j < T.length; j++) {
      const x = T[j]; if (filtro && !filtro(x)) continue;
      const idx = [j]; let k = j;
      while (idx.length < 3) { if (T[k + 1] && T[k + 1].h === x.h) k += 1; else if (T[k + 2] && T[k + 2].h === x.h) k += 2; else break; idx.push(k); }
      const partes = idx.map((i) => llano(T[i].t)), txt = ' ' + partes.join(' ') + ' ', fin1 = partes[0].length + 1;
      const buscar = (f, desde, ultimo) => {
        const p = txt.indexOf(' ' + f + ' ', desde); if (p >= 0 || !ultimo || !cortada) return p;
        const w = f.split(' '), u = w.pop(); if (/\d/.test(u) || !u) return -1;
        return txt.indexOf(' ' + (w.length ? w.join(' ') + ' ' : '') + u, desde);
      };
      for (let ini = buscar(fs[0], 0, fs.length === 1); ini >= 0 && ini < fin1; ini = buscar(fs[0], ini + 1, fs.length === 1)) {
        let pos = ini + 1 + fs[0].length, ok = true;
        for (let f = 1; f < fs.length && ok; f++) { const p = buscar(fs[f], pos, f === fs.length - 1); if (p < 0) ok = false; else pos = p + 1 + fs[f].length; }
        if (!ok) continue;
        let fin = j, acc = 0; for (let q = 0; q < idx.length; q++) { acc += partes[q].length + 1; if (pos <= acc) { fin = idx[q]; break; } }
        return { j, fin, h: x.h };
      }
    }
    return null;
  };
  // ¿Esta cita la dijo la empresa? El pasaje entero debe estar en un turno de una voz de la empresa (no vale en uno del consultor)
  E.citaDeEmpresa = (cita, trs) => [].concat(trs || []).some((tr) => { const set = E.empresaDe(tr); return set.size && !!E.verificarCita(cita, tr, (x) => set.has(x.h)); });
  // La lectura de Claude, sin nada que no esté dicho por la empresa: fuera síntomas, resignificaciones y cita clave cuya cita no
  // esté tal cual en un turno de la empresa. Lo que se aparta no se usa en ningún sitio, pero queda a la vista en «noVerificadas»
  // (marcado «cita no verificada»); lo que vale guarda el turno de su cita («turno» y «turnoFin»). Devuelve una copia (lo
  // guardado no se toca) con cuántas se han quitado. Las lecturas por partes traen otras citas clave candidatas (citas_clave).
  E.filtrarIA = (r, tr) => {
    if (!r || typeof r !== 'object') return r;
    const set = E.empresaDe(tr), ver = (c) => (set.size && c ? E.verificarCita(c, tr, (x) => set.has(x.h)) : null);
    // Lo que aparece en un turno que no es de la empresa (el consultor, por ejemplo) no se copia: solo se dice que estaba ahí
    const noVer = (r.noVerificadas || []).slice(), aparta = (tipo, cita, t) => { if (noVer.some((x) => x.tipo === tipo && x.t === String(t || '') && llano(x.cita) === llano(cita))) return; const otro = !!cita && E.citaEnTurno(cita, tr, (x) => !set.has(x.h)) >= 0; noVer.push({ tipo, t: String(t || ''), cita: otro ? '' : String(cita || ''), motivo: otro ? 'la cita está en un turno que no es de la empresa' : 'la cita no está tal cual en lo que dijo la empresa', estado: 'cita no verificada' }); };
    const out = Object.assign({}, r);
    const conTurno = (x, v) => Object.assign({}, x, { turno: v.j, turnoFin: v.fin });
    const sint = (r.sintomas || []).map((s) => { if (!s) return null; const v = ver(s.cita); if (!v) { aparta('sintoma', s.cita, s.t); return null; } return conTurno(s, v); });
    out.sintomas = sint.filter(Boolean);
    out.resignificaciones = (r.resignificaciones || []).map((x) => { if (!x) return null; const v = ver(x.dice); if (!v) { aparta('resignificacion', x.dice, ''); return null; } return conTurno(x, v); }).filter(Boolean);
    // La cita clave y sus candidatas (de las otras partes): solo las verificadas se quedan
    const cands = [r.cita_clave].concat(r.citas_clave || []).filter(Boolean), buenas = [];
    cands.forEach((c, i) => { const v = ver(c); if (v) buenas.push([c, v.j]); else if (i === 0) aparta('cita_clave', c, ''); });
    out.cita_clave = buenas.length ? buenas[0][0] : ''; if (buenas.length) out.cita_clave_turno = buenas[0][1]; else delete out.cita_clave_turno;
    out.citas_clave = buenas.slice(1).map((x) => x[0]);
    const quedan = new Set(out.sintomas.map((s) => norm(s.t)));
    const quitados = new Set((r.sintomas || []).filter((s, i) => s && !sint[i]).map((s) => norm(s.t)));
    out.causas = (r.causas || []).map((c) => Object.assign({}, c, { explica: (c.explica || []).filter((x) => !quitados.has(norm(x)) || quedan.has(norm(x))) }));
    // Una lectura guardada antes de la lista de no verificadas conserva su cuenta de descartadas
    out.descartadas = (r.noVerificadas ? 0 : +r.descartadas || 0) + noVer.length;
    out.noVerificadas = noVer;
    return out;
  };
  // Una transcripción nueva, igual entre por donde entre (Escucha, varios archivos, documentación o la empresa modelo):
  // separa quién habla, propone los papeles y solo la analiza si se sabe quién es la empresa.
  E.nuevaTranscripcion = (texto, o) => {
    o = o || {}; const p = E.parse(texto); if (!p.turnos.length) return null;
    const det = E.detectarRoles(p, o.consultores);
    const t = { id: o.id, nombre: o.nombre, fecha: o.fecha, turnos: p.turnos, hablantes: p.hablantes, roles: det.roles, rolesConfianza: det.confianza, rolesMotivo: det.motivo, rolesConfirmados: !!(o.confirmar && det.confianza === 'alta'), nombres: {} };
    E.reanalizar(t);
    return t;
  };
  // Vuelve a sacar la lista de la empresa y el análisis con los papeles actuales
  E.reanalizar = (t) => { const set = E.empresaDe(t); t.clientes = [...set]; t.analisis = set.size ? E.analizar(t, t.clientes) : null; return t; };
  // El síntoma es la carencia que delatan sus palabras (no la frase repetida): «Sin criterio con número en el stock»
  const CARENCIA = { responsable: 'Sin responsable con nombre', limite: 'Sin criterio con número', metodo: 'Sin método escrito', puesto: 'Funciones sin definir', dato: 'Se decide sin datos', fecha: 'Sin fecha ni seguimiento', mando: 'No está claro quién decide' };
  const TEMA = [['stock', 'el stock'], ['pedido', 'los pedidos'], ['precio', 'los precios'], ['cobr*', 'los cobros'], ['nomina', 'las nóminas y los pagos'], ['pagar*', 'los pagos'], ['pago', 'los pagos'], ['poliza', 'la caja'], ['caja', 'la caja'], ['banco', 'la relación con el banco'], ['prestamo', 'la deuda'], ['inversion', 'la inversión'], ['invertir*', 'la inversión'], ['maquina*', 'la maquinaria'], ['encargado', 'el encargado'], ['equipo', 'el equipo'], ['gente', 'el equipo'], ['decid*', 'las decisiones'], ['decision', 'las decisiones'], ['proyecto', 'los proyectos'], ['obra', 'las obras'], ['cliente', 'los clientes'], ['venta', 'las ventas'], ['gestoria', 'la información económica'], ['ganamos', 'la información económica'], ['dinero', 'la información económica'], ['calidad', 'la calidad'], ['plazo', 'los plazos'], ['entreg*', 'las entregas'], ['reunion', 'las reuniones'], ['whatsapp', 'la comunicación interna'], ['padre', 'el gobierno familiar'], ['socio', 'los socios'], ['estrategia', 'la estrategia'], ['objetivo', 'los objetivos'], ['tiempo', 'su agenda'], ['llaman', 'su agenda']];
  E.temaDe = (cita) => { const f = norm(cita); const t = TEMA.find(([k]) => D().kw(f, k)); return t ? t[1] : ''; };
  E.carencia = (patron, cita) => { const b = CARENCIA[patron]; if (!b) return ''; const t = E.temaDe(cita); return t ? `${b}: ${t}` : b; };

  /* ---------- Leer entre líneas ---------- */
  // Frases con el separador común (no corta en 150.000, Sr., S.L.…); citas solo si valen de cita (4+ palabras, no empiezan por cifra)
  const frases = (t) => D().frases(t, { min: 3 });
  const contiene = (fn, w) => D().kw(fn, w);
  const vale = (f) => D().citaOk(f);
  E.analizar = (parsed, clientes) => {
    const set = new Set(clientes || []); // sin voces de la empresa no se analiza nada (nunca «quien más habla»)
    const texto = parsed.turnos.filter((x) => set.has(x.h)).map((x) => x.t).join(' ');
    const fs = frases(texto), fn = fs.map(norm);
    const palabras = norm(texto).split(/[^a-zñ]+/).filter(Boolean);
    const total = palabras.length || 1;
    // Huecos con su cita
    const huecos = D().PATRONES.map((p) => {
      const citas = []; fn.forEach((f, i) => { const w = p.senales.find((s) => contiene(f, s)); if (w && vale(fs[i]) && citas.length < 6) citas.push({ cita: fs[i], senal: w }); });
      return { id: p.id, n: p.n, citas, peso: citas.length };
    });
    // Cómo habla
    const lenguaje = Object.keys(D().LEXICO).map((k) => {
      const L = D().LEXICO[k]; const ej = []; let n = 0;
      fn.forEach((f, i) => { const w = L.w.filter((x) => contiene(f, x)); if (w.length) { n += w.length; if (ej.length < 3) ej.push(fs[i]); } });
      return { id: k, n: L.n, d: L.d, cuenta: n, por1000: Math.round((n / total) * 1000 * 10) / 10, ejemplos: ej };
    });
    const yo = palabras.filter((w) => ['yo', 'me', 'mi', 'conmigo'].includes(w)).length, nos = palabras.filter((w) => ['nosotros', 'nosotras', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'nos'].includes(w)).length;
    const freq = {}; palabras.filter((w) => w.length > 4 && !STOP.has(w)).forEach((w) => (freq[w] = (freq[w] || 0) + 1));
    const repite = Object.keys(freq).map((w) => ({ w, n: freq[w] })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 14);
    // Resignificar
    const resig = D().RESIGNIFICA.map((r) => { const i = fn.findIndex((f, j) => vale(fs[j]) && r.k.some((k) => contiene(f, k))); return i >= 0 ? Object.assign({ cita: fs[i] }, r) : null; }).filter(Boolean);
    // Síntomas sugeridos: uno por cita de cada hueco (con área del patrón) y uno por resignificación
    // Un síntoma por frase (aunque delate varios huecos), con sus palabras y el hueco que señala
    const sugeridos = [], vistas = new Set();
    const corta = (c) => { const t = c.replace(/^[«"\s]+|[»"\s.]+$/g, ''); return t.length > 110 ? t.slice(0, 107).replace(/\s\S*$/, '') + '…' : t; };
    huecos.forEach((h) => { const p = D().patron(h.id); h.citas.slice(0, 3).forEach((c) => { const k = norm(c.cita); if (vistas.has(k)) return; vistas.add(k); sugeridos.push({ t: E.carencia(p.id, c.cita) || corta(c.cita), cita: c.cita, area: areaDe(c.cita, p.area), patron: p.id, hueco: p.n, origen: 'transcripcion' }); }); });
    resig.forEach((r) => { const k = norm(r.cita); if (vistas.has(k)) return; vistas.add(k); sugeridos.push({ t: E.carencia(r.patron, r.cita) || corta(r.cita), cita: r.cita, area: r.area, patron: r.patron, hueco: D().patron(r.patron).n, origen: 'transcripcion' }); });
    // Constantes estimadas por el lenguaje (para contrastar con la del consultor)
    const L = Object.fromEntries(lenguaje.map((x) => [x.id, x.por1000]));
    const escala = (v, a, b) => Math.max(1, Math.min(5, Math.round(1 + ((v - a) / (b - a)) * 4)));
    const estimadas = { tension: escala(L.emocion * 2 + L.obligacion, 0, 12), temperatura: escala(L.urgencia * 3, 0, 9), dependencia: escala(L.centralizacion * 3 + (yo / Math.max(1, nos)), 0.5, 10) };
    const pal = parsed.turnos.reduce((a, x) => a + x.t.split(/\s+/).length, 0);
    return { clientes: [...set], palabras: total, pctCliente: pal ? Math.round((total / pal) * 100) : 0, frases: fs.length, huecos, lenguaje, yo, nos, repite, resig, sugeridos, estimadas };
  };
  // Afinar el área de una cita por sus palabras (dinero → finanzas, clientes → ventas…)
  const AREA_K = { fin: ['dinero', 'caja', 'banco', 'pagar*', 'pago', 'cobr*', 'margen', 'nomina', 'impuesto', 'deuda', 'poliza'], com: ['cliente', 'venta', 'vender*', 'precio', 'oferta', 'pedido'], ope: ['produccion', 'taller', 'obrador', 'almacen', 'stock', 'entreg*', 'proceso', 'maquina*', 'obra'], per: ['gente', 'equipo', 'trabajador', 'persona', 'empleado', 'encargado', 'personal', 'plantilla'], inf: ['datos', 'whatsapp', 'informe', 'numeros', 'excel', 'programa'], leg: ['socio', 'aval', 'abogado', 'juicio', 'inspeccion', 'licencia', 'hacienda'], tie: ['proyecto', 'pendiente', 'fecha', 'plazo'] };
  // Inversor y trabajador no son lo mismo: el inversor aporta dinero y pasa a ser acreedor de la empresa (financiación);
  // el trabajador tiene nómina (personas). Una frase sobre inversores va a finanzas, no a personas y equipos.
  const INV = /(inversor|inversores|aporta(n|do|ron|cion)? (de )?capital|aportacion|aportaciones|capital (de|del|de los) (socio|inversor|participe)|acreedor|prestamista|partícipe|participe|rentabilidad (garantizada|preferente|pactada)|devolver (el|la) (capital|aportacion|prestamo)|prestamo participativo)/;
  const TRAB = /(nomina|nominas|salario|sueldo|contrato (laboral|de trabajo)|plantilla|empleado|trabajador|convenio|encargado|operario)/;
  E.rolDe = (t) => { const f = norm(t), i = INV.test(f), w = TRAB.test(f); return i && !w ? 'inversor' : w && !i ? 'trabajador' : i && w ? 'ambos' : ''; };
  const areaDe = (cita, def) => { const f = norm(cita); const rol = E.rolDe(f); if (rol === 'inversor') return 'fin'; if (rol === 'trabajador' && !/(pagar|caja|poliza|banco|justos|cobrar|deuda)/.test(f)) return 'per'; const a = Object.keys(AREA_K).find((k) => D().kwAlguna(f, AREA_K[k])); return a || def; };
  E.areaDe = areaDe;

  /* ---------- Lectura en profundidad con Claude (si está disponible) ----------
     La conversación se lee entera. Si no cabe en una consulta, se parte por turnos de palabra (cada parte empieza con los dos
     últimos turnos de la anterior, para no perder el hilo; un turno que no cabe solo se parte por frases, con su papel delante),
     cada parte es una consulta normal (la misma cuota que cualquier otra: no hay consultas escondidas) y las lecturas se unen
     sin repetir. Si una parte falla, no se devuelve una lectura a medias. Por cualquier vía: servidor, clave propia o visor. */
  E.PARTE_MAX = 90000; // caracteres de conversación por consulta (por debajo del tope de cada vía)
  E.SOLAPE = 2; // turnos repetidos al principio de cada parte
  E.partirConversacion = (texto, max) => {
    max = max || E.PARTE_MAX;
    const lineas = String(texto || '').split('\n').filter((l) => l.trim()), piezas = [];
    const trocear = (pref, cuerpo, i) => {
      const cabe = max - pref.length - 1; let cur = '';
      const sacar = () => { if (cur) piezas.push({ t: pref + cur, i }); cur = ''; };
      cuerpo.split(/(?<=[.!?…])\s+/).forEach((f) => {
        while (f.length > cabe) { sacar(); const k = f.lastIndexOf(' ', cabe) > cabe / 2 ? f.lastIndexOf(' ', cabe) : cabe; piezas.push({ t: pref + f.slice(0, k), i }); f = f.slice(k).trim(); }
        if (cur && cur.length + 1 + f.length > cabe) sacar();
        cur = cur ? cur + ' ' + f : f;
      });
      sacar();
    };
    lineas.forEach((l, i) => { if (l.length <= max) { piezas.push({ t: l, i }); return; } const m = l.match(/^((?:EMPRESA|CONSULTOR|OTRO) \([^)]*\): )/); trocear(m ? m[1] : '', m ? l.slice(m[1].length) : l, i); });
    const partes = []; let k = 0;
    while (k < piezas.length) {
      const sol = partes.length ? piezas.slice(Math.max(0, k - E.SOLAPE), k).filter((x, _, a) => a.reduce((n, y) => n + y.t.length + 1, 0) < max / 4) : [];
      let P = sol.slice(), largo = P.reduce((n, y) => n + y.t.length + 1, 0); const ini = k;
      if (largo + piezas[k].t.length + 1 > max) { P = []; largo = 0; } // sin sitio para el contexto: la parte no pasa del tope
      while (k < piezas.length && (k === ini || largo + piezas[k].t.length + 1 <= max)) { P.push(piezas[k]); largo += piezas[k].t.length + 1; k++; }
      partes.push({ texto: P.map((x) => x.t).join('\n'), desde: piezas[ini].i, hasta: piezas[k - 1].i });
    }
    return partes;
  };
  // Une las lecturas de las partes en una sola, con la forma de siempre: síntomas y resignificaciones sin repetir (por su cita),
  // causas unidas por su nombre (con todo lo que explican y la prioridad más alta), alertas y preguntas sin repetir. El resumen
  // es el de cada parte, seguido; la cita clave, la de la primera parte (las demás quedan como candidatas en «citas_clave»);
  // las constantes, la media redondeada de las partes que las valoran. Cada elemento guarda la parte de donde sale.
  E.unirLecturas = (rs, partes) => {
    const k = (x) => llano(x), vistos = new Set(), alias = {}, out = { resumen: '', cita_clave: '', citas_clave: [], sintomas: [], resignificaciones: [], causas: [], constantes: {}, alertas: [], preguntas_pendientes: [] };
    const unico = (lista, clave, x) => { const c = clave(x); if (!c || vistos.has(lista + c)) return false; vistos.add(lista + c); return true; };
    const ctes = {};
    rs.forEach((r, i) => {
      const parte = i + 1;
      if (r.resumen) out.resumen += (out.resumen ? ' ' : '') + String(r.resumen);
      if (r.cita_clave) { if (!out.cita_clave) out.cita_clave = r.cita_clave; else if (!out.citas_clave.some((c) => k(c) === k(r.cita_clave))) out.citas_clave.push(r.cita_clave); }
      (r.sintomas || []).forEach((s) => { if (!s) return; const c = 's' + k(s.cita || s.t); if (vistos.has(c)) { const ya = out.sintomas.find((x) => 's' + k(x.cita || x.t) === c); if (ya && norm(ya.t) !== norm(s.t)) alias[norm(s.t)] = ya.t; return; } vistos.add(c); out.sintomas.push(Object.assign({}, s, { parte })); });
      (r.resignificaciones || []).forEach((x) => { if (x && unico('r', (y) => k(y.dice), x)) out.resignificaciones.push(Object.assign({}, x, { parte })); });
      (r.causas || []).forEach((c) => {
        if (!c || !c.t) return; const ya = out.causas.find((x) => norm(x.t) === norm(c.t));
        if (!ya) { out.causas.push(Object.assign({}, c, { explica: (c.explica || []).slice(), partes: [parte] })); return; }
        (c.explica || []).forEach((e) => { if (!ya.explica.some((x) => norm(x) === norm(e))) ya.explica.push(e); });
        if (+c.prioridad && (!+ya.prioridad || +c.prioridad < +ya.prioridad)) ya.prioridad = +c.prioridad;
        if (!ya.partes.includes(parte)) ya.partes.push(parte);
      });
      Object.keys(r.constantes || {}).forEach((c) => { const v = +r.constantes[c]; if (v >= 1 && v <= 5) (ctes[c] = ctes[c] || []).push(v); });
      (r.alertas || []).forEach((a) => { if (unico('a', k, a)) out.alertas.push(a); });
      (r.preguntas_pendientes || []).forEach((q) => { if (unico('q', k, q)) out.preguntas_pendientes.push(q); });
    });
    // Lo que explica cada causa sigue apuntando a un síntoma que existe (los repetidos se quedan con el nombre del primero)
    out.causas.forEach((c) => { c.explica = c.explica.map((e) => alias[norm(e)] || e).filter((e, i, a) => a.findIndex((x) => norm(x) === norm(e)) === i); });
    Object.keys(ctes).forEach((c) => { out.constantes[c] = Math.round(ctes[c].reduce((a, x) => a + x, 0) / ctes[c].length); });
    out.lectura = { partes: rs.length, completa: true, turnos: (partes || []).map((p) => [p.desde, p.hasta]) };
    return out;
  };
  E.conIA = async (texto, contexto, o) => {
    o = o || {};
    const via = A.ia ? await A.ia.asegurar('Lectura en profundidad con Claude') : A.docs && A.docs.aiAvailable ? await A.docs.aiAvailable() : null;
    if (!via) return null;
    const areas = D().AREAS.map((a) => `${a.id} = ${a.n}`).join('; '), pats = D().PATRONES.map((p) => `${p.id} = ${p.n}`).join('; ');
    const destino = `Transcripción de la primera sesión de diagnóstico de un consultor con el empresario de una pyme. ${contexto || ''}
Cada línea empieza por su papel: EMPRESA (nombre), CONSULTOR (nombre) u OTRO (nombre). Solo se audita lo que dice la EMPRESA: analiza únicamente las líneas EMPRESA. Las líneas CONSULTOR y OTRO son solo contexto para entender a qué responde la empresa: nunca las cites ni saques de ellas síntomas, resignificaciones, la cita clave ni constantes.
Lee entre líneas como un consultor experto: separa síntomas de causas, detecta lo que el empresario dice y lo que realmente quiere decir y no dice (resignificación por el contexto de sus palabras), su lenguaje (absolutos, culpa fuera, obligación, emociones, minimizaciones), y los huecos de definición de la empresa. Cada síntoma y cada hueco debe apoyarse en una cita literal de una línea EMPRESA; si no hay cita de la empresa, no lo incluyas. Prioriza las causas que, resolviendo el 20 %, darían el 80 % del resultado.
Áreas: ${areas}. Huecos: ${pats}. Gravedad de 1 (leve) a 5 (grave). Constantes de 1 (bien) a 5 (grave).`;
    const forma = '{"resumen":"3 frases","cita_clave":"la frase literal de la EMPRESA que mejor resume su problema","sintomas":[{"t":"síntoma en una frase","cita":"literal de una línea EMPRESA","area":"id","patron":"id","gravedad":1}],"resignificaciones":[{"dice":"literal de una línea EMPRESA","quiere":"lo que realmente quiere decir","pregunta":"pregunta para confirmarlo, de usted"}],"causas":[{"t":"causa raíz","area":"id","explica":["síntoma"],"prioridad":1}],"constantes":{"tension":3,"temperatura":3,"pulso":3,"respiracion":3,"dependencia":3,"reflejos":3},"alertas":["urgencia con plazo"],"preguntas_pendientes":["lo que conviene preguntar en la auditoría integral"]}';
    const leer = async (txt, aviso) => {
      const ins = destino + (aviso || '');
      if (via === 'server') return (await A.platform.api('/escucha', { method: 'POST', body: JSON.stringify({ texto: txt, instrucciones: ins, forma }) })).datos;
      if (via === 'clave') return A.ia.json(`${ins}\nResponde SOLO con JSON de esta forma: ${forma}\n\nTranscripción:\n${txt}`, { max: 16000 });
      const sm = await window.claude.use('sample');
      return sm.json(`${ins}\nResponde SOLO con JSON de esta forma: ${forma}\n\nTranscripción:\n${txt}`);
    };
    const partes = E.partirConversacion(texto);
    if (partes.length <= 1) { const r = await leer(String(texto || ''), ''); if (r && typeof r === 'object') r.lectura = { partes: 1, completa: true }; return r; }
    const rs = [];
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i], n = partes.length;
      if (o.progreso) o.progreso(i + 1, n);
      const aviso = `\nEsta es la parte ${i + 1} de ${n} de una conversación larga (turnos ${p.desde + 1} a ${p.hasta + 1}${i ? '; los primeros turnos repiten el final de la parte anterior, solo como contexto' : ''}). Las partes se leen por separado y se unen después: analice solo lo que hay en esta parte y cite literalmente.`;
      let r;
      try { r = await leer(p.texto, aviso); } catch (e) { throw new Error(`No se pudo leer la parte ${i + 1} de ${n}: ${(e && e.message) || e}. No se ha guardado una lectura incompleta.`); }
      if (!r || typeof r !== 'object') throw new Error(`No se pudo leer la parte ${i + 1} de ${n}: la respuesta llegó vacía. No se ha guardado una lectura incompleta.`);
      rs.push(r);
    }
    return E.unirLecturas(rs, partes);
  };
})();
