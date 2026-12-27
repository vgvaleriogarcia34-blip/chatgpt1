/* Atalaya 360° · Control de calidad de los informes · pantalla
   Al abrir un informe para la empresa (los de A.calidadCore.tipo), la IA lo lee como si fuera el cliente y le pone nota. Por debajo
   de 9 lo reescribe y lo vuelve a leer, hasta tres veces. Si no llega, no se entrega: solo sale como borrador, con su marca en el
   papel, y se dice qué falta. Lo revisado se guarda con el informe: mientras no cambie, no se vuelve a gastar IA.
   A.calidad.vigilar(ov, o): lo llama A.informe.open. o.calidad = { leer(), guardar(x), datos() → { empresa, sector, sociedades, importe }, aprobado() } */
(function () {
  const A = (window.Atalaya = window.Atalaya || {}), C = A.calidadCore, P = () => A.platform; if (!C) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const dec = (x) => String(x).replace('.', ',');
  // Los párrafos que se pueden reescribir: texto seguido, nunca una cifra de tabla, la portada ni el pie
  const NO = '.rp-cover, .rp-foot, .rp-mb, .cal-marca, svg, .rp-pill, .no-print, .pp-foot, .pp-head';
  const bloques = (paper) => [...paper.querySelectorAll('p, li, h2, td')].filter((e) => !e.closest(NO) && !e.querySelector('p, li, table, ul, ol, svg') && (e.tagName !== 'TD' || e.textContent.trim().length > 40)).map((e, k) => { const c = e.cloneNode(true); c.querySelectorAll('.rp-n, .rp-pill').forEach((x) => x.remove()); const t = c.textContent.replace(/\s+/g, ' ').replace(/ ([:;,.])/g, '$1').trim(); /* el número y el semáforo se conservan aparte: no son texto que reescribir */ return { i: k + 1, t, e, fijo: !!e.closest('.pp-page') }; }).filter((b) => b.t.length > 15);
  const escribe = (b, t) => { // conserva el número, la etiqueta y el rótulo en negrita con que empieza
    const e = b.e, deja = [...e.children].filter((x) => x.matches('.rp-n, .rp-pill')), ng = e.querySelector(':scope > b:first-of-type'), rot = ng && b.t.startsWith(ng.textContent.trim()) && t.startsWith(ng.textContent.trim()) ? ng : null;
    e.textContent = ''; deja.forEach((x) => { e.appendChild(x); e.append(' '); }); if (rot) { e.appendChild(rot); e.append(' ' + t.slice(rot.textContent.trim().length).trim()); } else e.append(t);
  };
  const texto = (paper) => { const c = paper.cloneNode(true); c.querySelectorAll('.rp-foot, .rp-meta, .cal-marca, .no-print, svg, style').forEach((x) => x.remove()); c.querySelectorAll('p, li, h1, h2, h3, h4, tr, dt, dd, small, td, th, div').forEach((x) => x.append('\n')); return c.textContent.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(); };
  // La fecha del día cambia sola: no obliga a volver a revisar un informe que dice lo mismo
  const sinFechas = (t) => t.replace(/\b\d{1,2} (?:de )?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-zé]*\.?(?: de)? \d{4}\b/gi, '#').replace(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g, '#');
  const marca = (paper, si) => { paper.querySelectorAll('.cal-marca').forEach((x) => x.remove()); if (!si) return; const pg = [...paper.querySelectorAll(':scope > .pp-page')]; (pg.length ? pg : [paper]).forEach((x) => { const d = document.createElement('div'); d.className = 'cal-marca'; d.textContent = 'Borrador interno · sin aprobar · no entregar'; x.prepend(d); }); };
  const pedir = async (instr, txt) => {
    const v = A.ia ? await A.ia.via() : null; if (!v) return null;
    if (v === 'server') return (await P().api('/auditoria-ia', { method: 'POST', body: JSON.stringify({ tarea: 'calidad', instrucciones: instr, forma: C.FORMA, texto: txt.slice(0, 200000) }) })).datos;
    return A.ia.json(`${instr}\nResponda SOLO con JSON de esta forma: ${C.FORMA}\n\n${txt.slice(0, 110000)}`, { max: 16000 });
  };

  const vigilar = (ov, o) => {
    ov.calidad = null; ov.classList.remove('cal-no'); const clave = o.claveCal || o.clave; if (!C.tipo(clave) || !o.calidad) return; let enMarco = true; try { enMarco = window.self !== window.top; } catch (e) { enMarco = true; } if (enMarco) return;
    const paper = ov.querySelector('#paper'), Q = o.calidad, D = Q.datos() || {}, pdf = ov.querySelector('#rpPdf'), modelo = !!D.modelo, original = hash(sinFechas(texto(paper))), vivo = () => paper.isConnected && !ov.hidden;
    const caja = document.createElement('section'); caja.className = 'cal glass no-print'; caja.id = 'calidad'; ov.querySelector('.report-bar').after(caja);
    const fallosR = () => C.reglas({ clave, texto: texto(paper), sociedades: D.sociedades, sector: D.sector, sinDocumento: D.sinDocumento, importe: D.importe, columnas: [...paper.querySelectorAll('table')].map((t) => (t.rows[0] ? t.rows[0].cells.length : 0)) });
    const estado = (x) => { const bien = modelo || (x && x.n >= C.MIN); marca(paper, !bien); if (pdf) pdf.textContent = bien ? 'Descargar PDF' : 'Descargar borrador'; ov.classList.toggle('cal-no', !bien); if (bien && x && Q.aprobado) Q.aprobado(); };
    const li = (l) => `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    const pinta = (x) => {
      estado(x); const bien = x && x.n >= C.MIN, F = x ? x.reglas : fallosR();
      caja.className = `cal glass no-print ${bien ? 'ok' : x && x.n != null ? 'stop' : 'warn'}`;
      caja.innerHTML = `<div class="cal-c">${x && x.n != null ? `<b class="cal-n" aria-label="Nota ${dec(x.n)} sobre 10">${dec(x.n)}</b>` : ''}<div><h3>${bien ? 'Se puede entregar' : x && x.n != null ? 'Todavía no se puede entregar' : modelo ? 'Informe de la empresa modelo' : 'Sin revisar'}</h3><p>${bien ? `Leído como lo leería la empresa${x.hechos ? `, después de reescribir ${x.hechos === 1 ? 'un párrafo' : x.hechos + ' párrafos'}` : ''}.` : x && x.n != null ? `Hace falta un ${C.MIN}. Se ha reescrito y vuelto a leer${x.vueltas > 1 ? ` ${x.vueltas} veces` : ''}, y lo que falta no se arregla escribiendo.` : x && x.error ? `No se ha podido revisar: ${esc(x.error)} Mientras tanto, solo sale como borrador.` : modelo ? 'Puede probar aquí cómo se revisa un informe.' : 'La IA no está conectada: sin su revisión, el informe solo sale como borrador interno.'}</p></div><span class="spacer"></span><button type="button" class="btn ${bien ? 'ghost' : 'solid'} small" id="calRe">${x && x.n != null ? 'Volver a revisar' : 'Revisar ahora'}</button></div>
        ${F.length || (x && !bien && (x.faltan.length || x.fallos.length)) ? `<div class="cal-f"><b>Qué falta</b>${li([...new Set(F.map((y) => y.t).concat(x && !bien ? x.faltan.concat(x.fallos) : []))].slice(0, 8))}</div>` : ''}
        ${x && x.c ? `<details><summary>Cómo sale la nota${x.hechos ? ' y qué se ha reescrito' : ''}</summary><ul class="cal-k">${C.CRIT.map(([k, n]) => `<li><span>${esc(n)}</span><b>${dec(x.c[k])}</b></li>`).join('')}</ul>${bien && x.faltan.length ? `<p><b>Para mejorarlo:</b></p>${li(x.faltan)}` : ''}${(x.cambios || []).length ? `<div class="cal-d">${x.cambios.map((y) => `<p><del>${esc(y.antes)}</del><br>${esc(y.t)}</p>`).join('')}</div><button type="button" class="btn ghost small" id="calUndo">Volver al texto de antes</button>` : ''}</details>` : ''}`;
      caja.querySelector('#calRe').onclick = () => revisar();
      const u = caja.querySelector('#calUndo'); if (u) u.onclick = () => { bloques(paper).forEach((b) => { const y = x.cambios.find((z) => z.t === b.t); if (y) escribe(b, y.antes); }); Q.guardar(null); pinta(null); };
    };
    const pest = (no) => ov.querySelectorAll('.ci-seg button').forEach((b) => { b.disabled = no; }); // mientras se revisa no se cambia de versión del informe
    const revisar = async () => { pest(true); try { await leerYMejorar(); } finally { pest(false); } };
    const leerYMejorar = async () => {
      const di = (t) => { caja.className = 'cal glass no-print'; caja.innerHTML = `<div class="cal-c"><i class="cal-g" aria-hidden="true"></i><div><h3>Revisando el informe</h3><p role="status">${esc(t)}</p></div></div>`; };
      estado(null); let ult = null, vueltas = 0; const orig = new Map();
      try {
        for (;;) {
          di(vueltas ? `Se ha reescrito y se vuelve a leer (${vueltas} de ${C.VUELTAS}).` : 'La IA lo lee como lo leería la empresa.');
          const B = bloques(paper), F = fallosR(), txt = texto(paper), r = await pedir(C.instrucciones(Object.assign({ clave }, D), F), `DOCUMENTO COMPLETO:\n${txt}\n\nPÁRRAFOS QUE SE PUEDEN REESCRIBIR:\n${B.map((b) => `[${b.i}] ${b.t}`).join('\n')}`); if (!vivo()) return;
          if (!r) { pinta(null); return; } const nt = C.nota(r, F); if (!nt) throw new Error('la IA no ha puntuado el informe entero.');
          ult = { n: nt.n, c: nt.c, reglas: F, fallos: C.frases(r.fallos, 6), faltan: C.frases(r.faltan, 6) };
          if (ult.n >= C.MIN || vueltas >= C.VUELTAS) break;
          const { L } = C.cambios(r, B, txt); if (!L.length) break;
          L.forEach((y) => { const b = B.find((z) => z.i === y.i), a = orig.get(b.e) || b.t; escribe(b, y.t); orig.set(b.e, a); }); vueltas++;
        }
      } catch (e) { if (vivo()) pinta({ n: null, error: String(e.message || e), reglas: fallosR(), fallos: [], faltan: [] }); return; }
      const antes = ((Q.leer() || {}).cambios || []).filter((y) => !orig.size || ![...orig.values()].includes(y.t));
      const nuevos = bloques(paper).filter((b) => orig.has(b.e) && orig.get(b.e) !== b.t).map((b) => { const p = ((Q.leer() || {}).cambios || []).find((y) => y.t === orig.get(b.e)); return { antes: p ? p.antes : orig.get(b.e), t: b.t }; });
      ult.cambios = antes.concat(nuevos); ult.hechos = ult.cambios.length; ult.vueltas = vueltas; ult.firma = original; ult.fecha = new Date().toISOString(); Q.guardar(ult); pinta(ult);
    };
    // Si el informe es el mismo que ya se revisó, se vuelve a poner lo reescrito y su nota
    const recupera = () => { const g = Q.leer(); if (!g || g.firma !== original || g.n == null) return false; const B = bloques(paper), l = g.cambios || []; if (!l.every((y) => B.some((b) => b.t === y.antes))) return false; l.forEach((y) => { const b = B.find((z) => z.t === y.antes); if (b) escribe(b, y.t); }); pinta(g); return true; };
    // El cuaderno del consultor vuelve a escribir el papel: el informe recupera lo revisado; el cuaderno es interno y no lleva nota
    ov.calidad = { repinta: (interno) => { caja.hidden = interno; if (interno) { marca(paper, false); if (pdf) pdf.textContent = 'Descargar PDF'; } else if (!recupera()) pinta(null); } };
    if (recupera()) return;
    if (modelo) { pinta(null); return; } revisar();
  };
  A.calidad = { vigilar, bloques, texto };
})();
