/* Atalaya 360° · Biblioteca de la empresa: sus documentos convertidos a texto una sola vez, cada uno con su tipo
   Se abre desde «Carpeta de la empresa». Recorre la carpeta conectada, y de cada archivo nuevo o cambiado (por su huella) saca el
   texto de TODAS sus páginas en el navegador, dice qué documento es (js/tipo-documento.js) y lo guarda (/api/biblioteca). Nada de
   esto usa IA. Lo que no ha cambiado no se vuelve a abrir. Un escaneo queda marcado, y con «Pasar a texto» la IA copia sus páginas
   una sola vez (…/transcribir): lo ya copiado queda guardado y desde entonces el mapa lee ese texto en lugar de las imágenes.
   A.biblioteca.abrir(empresa, nombre) · A.biblioteca.fichas(empresa) · A.biblioteca.texto(empresa, id, desde, hasta) */
(function () {
  const A = window.Atalaya, B = (A.biblioteca = {}), T = () => window.AtalayaTipos, AC = () => window.AtalayaCarpeta, api = (r, o) => A.platform.api('/biblioteca/' + r, o);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', MIN = 80, ENTRA = /\.(pdf|docx|xlsx|xls|ods|csv|tsv|txt|md|srt|vtt|jpe?g|png|webp)$/i;
  const cargados = {}, script = (src) => (cargados[src] = cargados[src] || new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete cargados[src]; ko(new Error('No se ha podido cargar el lector de documentos. Compruebe la conexión.')); }; document.head.appendChild(s); }));
  const FAM = [['escritura', 'Escrituras'], ['registro', 'Registro Mercantil'], ['fiscal', 'Impuestos'], ['contable', 'Contabilidad'], ['societario', 'Juntas'], ['financiacion', 'Financiación'], ['contrato', 'Contratos'], ['gestion', 'Gestión'], ['trabajo', 'Hecho al trabajar con la empresa'], ['otro', 'Sin identificar']];
  const idDe = (huella) => String(huella).replace(/[^\w-]/g, '-').slice(0, 90);
  B.fichas = async (emp) => (await api(encodeURIComponent(emp))).docs;
  B.texto = (emp, id, d, h) => api(`${encodeURIComponent(emp)}/${id}/texto${d ? `?desde=${d}&hasta=${h || d}` : ''}`);

  const abrirPdf = async (f) => {
    if (!window.pdfjsLib) await script(PDFJS + 'pdf.min.js');
    if (!window.pdfjsWorker) await script(PDFJS + 'pdf.worker.min.js');
    return window.pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) });
  };
  // Una página como imagen para la IA: 1.550 píxeles de lado, que es lo que el modelo aprovecha
  async function imagen(src, w, h, pinta) {
    const e = 1550 / Math.max(w, h), cv = document.createElement('canvas'); cv.width = Math.round(w * e); cv.height = Math.round(h * e);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); await pinta(g, e, cv); const d = cv.toDataURL('image/jpeg', 0.72).split(',')[1]; cv.width = cv.height = 0; return d;
  }
  /* Pasa a texto las páginas escaneadas de un documento. Devuelve { ficha, faltan }. Lanza el 429 de la cuota: lo hecho ya está guardado */
  B.transcribir = async function (emp, id, ficha, file, aviso, parar) {
    let pdf = null, tarea = null, bmp = null; const pend = ficha.sin_texto.slice(), escritura = ['escritura', 'registro'].includes((T().TIPOS[ficha.tipo] || [])[1]) || ficha.tipo === 'sin_identificar'; let f = ficha;
    try {
      if (/\.pdf$/i.test(file.name)) { tarea = await abrirPdf(file); pdf = await tarea.promise; if (pdf.numPages !== ficha.paginas) throw new Error('El archivo ha cambiado: ponga antes la biblioteca al día.'); } else bmp = await createImageBitmap(file);
      let turno = Promise.resolve(); const dibuja = (n) => (turno = turno.then(async () => { if (bmp) return imagen(bmp, bmp.width, bmp.height, (g, e, cv) => g.drawImage(bmp, 0, 0, cv.width, cv.height)); const pg = await pdf.getPage(n), v = pg.getViewport({ scale: 1 }); const d = await imagen(null, v.width, v.height, (g, e) => pg.render({ canvasContext: g, viewport: pg.getViewport({ scale: e }) }).promise); if (pg.cleanup) pg.cleanup(); return d; }));
      const tandas = []; for (let i = 0; i < pend.length; i += 4) tandas.push(pend.slice(i, i + 4));
      let fin = null, hechas = ficha.paginas - pend.length;
      const una = async (ns) => {
        const paginas = []; for (const n of ns) paginas.push({ n, data: await dibuja(n) });
        for (let i = 0; ; i++) {
          try { const r = await api(`${encodeURIComponent(emp)}/${id}/transcribir`, { method: 'POST', body: JSON.stringify({ paginas, escritura }) }); if (r.fallo) throw Object.assign(new Error(r.error), { status: r.fallo, body: r }); if (r.ficha.sin_texto.length < f.sin_texto.length) f = r.ficha; hechas += r.hechas.length; aviso(hechas, ficha.paginas); if (r.sigue === false) fin = fin || Object.assign(new Error('La IA no ha podido repasar algunas páginas.'), { repaso: true }); return; }
          catch (e) { if (e.status === 429 || e.status === 413 || e.status === 403) { fin = e; return; } if (e.status === 422 || e.status === 400) return; if (i >= 2) { fin = e; return; } await new Promise((r) => setTimeout(r, [2000, 8000][i])); }
        }
      };
      await Promise.all([0, 1, 2].map(async () => { while (tandas.length && !fin && !(parar && parar())) await una(tandas.shift()); }));
      // Con más texto se sabe mejor qué es (salvo si usted ya lo dijo)
      if (!f.a_mano && f.sin_texto.length < ficha.sin_texto.length) { const t = T().tipoDe({ ruta: f.ruta, texto: (await B.texto(emp, id)).paginas.join('\n') }); if (t.por === 'contenido' && t.seguro) f = Object.assign({}, f, { tipo: t.tipo, seguro: true, por: t.por, origen: t.origen, anio: f.anio || t.anio }); f = Object.assign({}, f, { cif: f.cif && f.cif.length ? f.cif : t.cif }); await api(`${encodeURIComponent(emp)}/${id}`, { method: 'PUT', body: JSON.stringify({ ficha: f }) }); }
      if (fin && !fin.repaso) throw Object.assign(fin, { ficha: f }); return { ficha: f, faltan: f.sin_texto.length };
    } finally { if (tarea) tarea.destroy(); if (bmp && bmp.close) bmp.close(); }
  };

  // El texto de todas las páginas. Una foto o una página escaneada quedan vacías: se apuntan en «sin_texto»
  async function convertir(f) {
    if (/\.pdf$/i.test(f.name)) {
      const tarea = await abrirPdf(f), pdf = await tarea.promise, P = [];
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i), L = []; let y = null;
          // Una línea por renglón: lo que está a la misma altura va junto, con su orden de izquierda a derecha
          const filas = new Map(); (await pg.getTextContent()).items.forEach((it) => { if (!it.str.trim()) return; const k = [...filas.keys()].find((z) => Math.abs(z - it.transform[5]) <= 2.5), q = k == null ? it.transform[5] : k; if (!filas.has(q)) filas.set(q, []); filas.get(q).push([it.transform[4], it.str]); });
          [...filas.keys()].sort((a, b) => b - a).forEach((k) => { if (y != null && y - k > 22) L.push(''); y = k; L.push(filas.get(k).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' ').replace(/\s+/g, ' ').trim()); });
          P.push(L.join('\n')); if (pg.cleanup) pg.cleanup();
        }
      } finally { tarea.destroy(); }
      return P;
    }
    if (/\.(jpe?g|png|webp)$/i.test(f.name)) return [''];
    if (/\.(srt|vtt)$/i.test(f.name)) return [await f.text()];
    if (!(A.docs && A.docs.read)) await script('js/docs.js');
    const d = await A.docs.read(f);
    // Un Excel: cada hoja, una página con su tabla en Markdown
    if (/\.(xlsx|xls|ods)$/i.test(f.name)) return d.hojas.map((h) => { const F = h.rows.map((r) => r.map((c) => String(c).replace(/\|/g, '/').trim())).filter((r) => r.some(Boolean)); return `## ${h.hoja}\n\n` + F.map((r, i) => `| ${r.join(' | ')} |` + (i ? '' : `\n|${r.map(() => '---|').join('')}`)).join('\n'); });
    return [String(d.texto || '')];
  }
  /* Pone la biblioteca al día. aviso(texto) dice por dónde va; parar() corta y lo hecho queda guardado */
  B.poner = async function (emp, lista, aviso, parar) {
    if (!T()) await script('js/tipo-documento.js');
    const D = await B.fichas(emp), R = { nuevos: 0, iguales: 0, errores: [], fuera: 0, parado: false }, vistos = new Set(), L = lista.filter((x) => ENTRA.test(x.ruta) || (R.fuera++, false));
    const guarda = (id, ficha, paginas) => api(`${encodeURIComponent(emp)}/${id}`, { method: 'PUT', body: JSON.stringify(paginas ? { ficha, paginas } : { ficha }) });
    let i = 0;
    for (const x of L) {
      i++; if (parar && parar()) { R.parado = true; break; }
      aviso(`${i} de ${L.length} · ${x.ruta.split('/').pop()}`);
      try {
        const huella = x.huella || await AC().huella(x.file), id = idDe(huella), y = D[id];
        // Dos copias del mismo archivo son un solo documento
        if (y) { if (!vistos.has(id)) { R.iguales++; vistos.add(id); if (y.ruta !== x.ruta || !y.actual || (x.drive && y.drive !== x.drive)) { D[id] = Object.assign({}, y, { ruta: x.ruta, actual: true }, x.drive ? { drive: x.drive, drive_carpeta: x.drive_carpeta || null } : {}); await guarda(id, D[id]); } } continue; }
        const f = x.file || await x.obtener(), P = await convertir(f), t = T().tipoDe({ ruta: x.ruta, texto: P.join('\n') });
        const ficha = { ruta: x.ruta, huella, tipo: t.tipo, seguro: t.seguro, por: t.por, origen: t.origen, anio: t.anio, cif: t.cif, paginas: P.length, sin_texto: P.map((p, k) => (p.replace(/\s/g, '').length < MIN ? k + 1 : 0)).filter(Boolean), letras: P.reduce((a, p) => a + p.length, 0), drive: x.drive || null, drive_carpeta: x.drive_carpeta || null, actual: true, sha: /^[0-9a-f]{64}$/.test(huella) ? huella : await AC().huella(f) };
        if (/\.(xlsx|xls|ods|csv|tsv|txt|md|srt|vtt|docx)$/i.test(x.ruta) && ficha.letras) ficha.sin_texto = []; // una hoja corta no es un escaneo
        await guarda(id, ficha, P); D[id] = ficha; vistos.add(id); R.nuevos++;
      } catch (e) { if (e && (e.status === 413 || e.status === 401 || (!e.status && /fetch|NetworkError|Load failed/i.test(e.message || '')))) throw e; R.errores.push(`${x.ruta}: ${(e && e.name === 'PasswordException') ? 'el PDF tiene contraseña' : (e && e.message) || 'no se ha podido abrir'}`); }
    }
    // Lo que ya no está en la carpeta, o cambió: queda en el historial, no se borra
    if (!R.parado && !R.errores.length) for (const [id, y] of Object.entries(D)) if (y.actual && !vistos.has(id)) { D[id] = Object.assign({}, y, { actual: false }); await guarda(id, D[id]); }
    R.docs = D; return R;
  };

  B.abrir = async function (emp, nombre) {
    if (!T()) await script('js/tipo-documento.js');
    document.querySelectorAll('.bib-back').forEach((x) => x.remove());
    const back = document.createElement('div'); back.className = 'ef-back ce-back bib-back';
    back.innerHTML = `<div class="ef-card glass ce-card" id="bibPanel" role="dialog" aria-modal="true" aria-labelledby="bibT"><button type="button" class="icon-btn ce-x" id="bibCerrar" aria-label="Cerrar">×</button>
      <div class="eyebrow">${esc(nombre || '')}</div><h3 id="bibT" class="ce-t">Biblioteca de documentos</h3>
      <p class="small muted ce-p">Cada documento de la carpeta se convierte a texto una sola vez y queda identificado. Lo que no cambia no se vuelve a abrir. Solo los escaneos necesitan IA, y también una sola vez.</p>
      <div class="ce-bots"><button type="button" class="btn solid" id="bibPoner">Poner la biblioteca al día</button><button type="button" class="btn ghost" id="bibParar" hidden>Parar</button></div><p class="small" id="bibMsg" role="status"></p><div id="bibIA"></div><div id="bibLista"></div></div>`;
    document.body.appendChild(back); const $ = (s) => back.querySelector(s); let D = {}, corta = false, trab = false;
    const cerrar = () => { if (trab) corta = true; back.remove(); }; $('#bibCerrar').onclick = cerrar; back.onclick = (e) => { if (e.target === back && !trab) cerrar(); }; back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } });
    const opciones = (v) => Object.entries(T().TIPOS).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t[0])}</option>`).join('');
    function pintar() {
      const E = Object.entries(D).filter(([, d]) => d.actual), ant = Object.keys(D).length - E.length, esca = E.filter(([, d]) => d.sin_texto.length), pag = esca.reduce((a, [, d]) => a + d.sin_texto.length, 0), dud = E.filter(([, d]) => !d.seguro && !d.a_mano).length, soc = E.filter(([, d]) => (T().TIPOS[d.tipo] || [])[2] === 'socios').length;
      pintarIA(E);
      if (!E.length) { $('#bibLista').innerHTML = '<p class="small muted">Todavía no hay documentos en la biblioteca.</p>'; return; }
      const fam = (d) => (d.origen === 'trabajo' ? 'trabajo' : (T().TIPOS[d.tipo] || T().TIPOS.otro)[1]);
      $('#bibLista').innerHTML = `<p class="small" id="bibResumen"><b>${pl(E.length, 'documento', 'documentos')}</b> · ${soc} pueden cambiar quién es socio${dud ? ` · ${dud} por confirmar` : ''}${esca.length ? ` · ${pl(esca.length, 'tiene', 'tienen')} páginas escaneadas (${pag})` : ''}${ant ? ` · ${pl(ant, 'versión anterior guardada', 'versiones anteriores guardadas')}` : ''}</p>` + FAM.map(([k, t]) => {
        const L = E.filter(([, d]) => fam(d) === k).sort((a, b) => a[1].tipo.localeCompare(b[1].tipo) || a[1].ruta.localeCompare(b[1].ruta)); if (!L.length) return '';
        return `<details data-fam="${k}"${k === 'otro' || L.some(([, d]) => !d.seguro && !d.a_mano) ? ' open' : ''}><summary><b>${t}</b> · ${L.length}</summary><div class="ce-lista">${L.map(([id, d]) => `<div class="ce-fila" data-bib="${id}"><div><b>${esc(d.ruta.split('/').pop())}</b><br><span class="small muted">${esc(d.ruta.split('/').slice(0, -1).join(' / ') || 'Carpeta principal')}</span></div>
          <div class="small"><select class="input" data-tipo="${id}" aria-label="Tipo de ${esc(d.ruta.split('/').pop())}">${opciones(d.tipo)}</select><br>${!d.seguro && !d.a_mano ? (d.tipo === 'sin_identificar' ? '<b>No se ha podido saber qué es: elija el tipo.</b><br>' : `<b>¿Es esto? Confírmelo o cámbielo.</b> <button type="button" class="btn ghost small" data-si="${id}">Es correcto</button><br>`) : ''}<span class="muted">${d.anio ? d.anio + ' · ' : ''}${pl(d.paginas, 'página', 'páginas')}${d.sin_texto.length ? ` · ${d.sin_texto.length === d.paginas ? 'escaneado' : d.sin_texto.length + ' escaneadas'}` : ''}${(d.por_ia || []).length ? ' · copiado con IA' : ''}</span>${d.letras ? ` <button type="button" class="btn ghost small" data-ver="${id}">Ver el texto</button>` : ''}${d.sin_texto.length && ia ? ` <button type="button" class="btn ghost small" data-copiar="${id}">Pasar a texto</button>` : ''}${(d.dudas || []).length ? `<br><b>Hay algo que no se lee bien en la página ${d.dudas.slice(0, 8).join(', ')}.</b>` : ''}</div></div>`).join('')}</div></details>`;
      }).join('');
      const cambia = async (id, tipo) => { const t = T().TIPOS[tipo]; D[id] = Object.assign({}, D[id], { tipo, a_mano: true, seguro: true, origen: tipo === 'informe' ? 'trabajo' : D[id].tipo === 'informe' ? 'empresa' : D[id].origen }); try { await api(`${encodeURIComponent(emp)}/${id}`, { method: 'PUT', body: JSON.stringify({ ficha: D[id] }) }); $('#bibMsg').textContent = `«${D[id].ruta.split('/').pop()}»: ${t[0]}.`; pintar(); } catch (e) { $('#bibMsg').textContent = e.message; } };
      back.querySelectorAll('[data-tipo]').forEach((s) => { s.onchange = () => cambia(s.dataset.tipo, s.value); }); back.querySelectorAll('[data-ver]').forEach((b) => { b.onclick = () => ver(b.dataset.ver); }); back.querySelectorAll('[data-copiar]').forEach((b) => { b.onclick = () => copiar([[b.dataset.copiar, D[b.dataset.copiar]]]); }); back.querySelectorAll('[data-si]').forEach((b) => { b.onclick = () => cambia(b.dataset.si, D[b.dataset.si].tipo); });
    }
    /* Escaneos a texto con IA. Coste: 0,25 por cada cuatro páginas y 0,5 por cada página de una escritura que haya que repasar
       (participaciones, capital, dudas): se estima que una de cada tres, y se dice el máximo */
    const esEsc = (d) => ['escritura', 'registro'].includes((T().TIPOS[d.tipo] || [])[1]) || d.tipo === 'sin_identificar', coste = (L) => { let a = 0, b = 0; L.forEach(([, d]) => { const n = d.sin_texto.length; a += Math.ceil(n / 4) * 0.25 + (esEsc(d) ? n / 3 * 0.5 : 0); b += Math.ceil(n / 4) * 0.25 + n * 0.5; }); return [Math.max(1, Math.ceil(a)), Math.max(1, Math.ceil(b))]; };
    const QUE = [['socios', 'Las escrituras que dicen quién es socio', (d) => ['socios', 'contraste'].includes((T().TIPOS[d.tipo] || [])[2])], ['escrituras', 'Todas las escrituras', esEsc], ['todo', 'Todos los documentos escaneados', () => true]]; let que = 'socios', ia = false;
    function pintarIA(E) {
      const S = E.filter(([, d]) => d.sin_texto.length && d.origen !== 'trabajo'), G = QUE.map(([k, n, f]) => [k, n, S.filter(([, d]) => f(d))]), c = $('#bibIA'); if (!S.length || trab) { c.innerHTML = ''; return; }
      if (!ia) { c.innerHTML = '<p class="small muted">Hay páginas escaneadas, pero la IA no está disponible para pasarlas a texto.</p>'; return; }
      if (!(G.find((g) => g[0] === que) || [0, 0, []])[2].length) que = G.find((g) => g[2].length)[0]; const L = G.find((g) => g[0] === que)[2], n = L.reduce((a, [, d]) => a + d.sin_texto.length, 0), [q1, q2] = coste(L);
      c.innerHTML = `<section class="ce-resumen" id="bibCopia"><h4>Pasar los escaneos a texto</h4><label class="small">Qué documentos <select class="input" id="bibQue">${G.filter((g) => g[2].length).map((g) => `<option value="${g[0]}"${g[0] === que ? ' selected' : ''}>${esc(g[1])} (${g[2].length})</option>`).join('')}</select></label>
        <p class="small" id="bibCoste">${pl(n, 'página', 'páginas')}: ${q1 === 1 ? 'una consulta' : `unas ${q1} consultas`} de IA, ${q2} como mucho. Se hace una sola vez; si se acaba la IA de hoy, sigue otro día por donde iba.</p><div class="ce-bots"><button type="button" class="btn" id="bibCopiar">Pasar a texto ${pl(L.length, 'documento', 'documentos')}</button></div></section>`;
      $('#bibQue').onchange = (e) => { que = e.target.value; pintarIA(E); }; $('#bibCopiar').onclick = () => copiar(L);
    }
    async function copiar(L) {
      if (trab) return; const m = $('#bibMsg'); trab = true; corta = false; $('#bibPoner').disabled = true; $('#bibIA').innerHTML = ''; m.textContent = 'Buscando los archivos en la carpeta…'; let hechos = 0, pag = 0; const mal = [];
      try {
        const C = await A.carpetaEmpresa.listar(emp, (t) => { m.textContent = t; }); if (!C) { m.textContent = 'Hace falta la carpeta conectada para ver las páginas escaneadas.'; return; } $('#bibParar').hidden = false;
        // Primero las constituciones: si la IA se acaba, lo copiado ya sirve
        const orden = ([, d]) => (d.tipo === 'constitucion' ? 0 : (T().TIPOS[d.tipo] || [])[2] === 'socios' ? 1 : 2); let i = 0;
        for (const [id, d] of L.slice().sort((a, b) => orden(a) - orden(b))) {
          i++; if (corta) break; const nom = d.ruta.split('/').pop(), x = C.find((y) => (d.drive && y.drive === d.drive) || y.ruta === d.ruta);
          try {
            if (!x) throw new Error('no está en la carpeta'); const f = x.file || await x.obtener(); if (d.sha && await AC().huella(f) !== d.sha) throw new Error('ha cambiado: ponga antes la biblioteca al día');
            const antes = d.sin_texto.length, r = await B.transcribir(emp, id, d, f, (h, t) => { m.textContent = `Pasando a texto ${i} de ${L.length} · ${nom} · ${h} de ${t} páginas`; }, () => corta); D[id] = r.ficha; pag += antes - r.faltan; if (r.faltan) { if (!corta) mal.push(`${nom} (faltan ${pl(r.faltan, 'página', 'páginas')})`); } else hechos++;
          } catch (e) { if (e.ficha) { pag += d.sin_texto.length - e.ficha.sin_texto.length; D[id] = e.ficha; } if ([429, 413, 403].includes(e.status)) { m.textContent = `${e.status === 429 ? 'Se ha agotado la IA disponible por hoy.' : e.message} ${pl(pag, 'página copiada', 'páginas copiadas')} y guardadas: al volver a pulsar sigue por donde iba.`; return; } mal.push(`${nom}: ${e.message}`); }
        }
        m.textContent = `${pl(hechos, 'documento pasado a texto', 'documentos pasados a texto')} (${pl(pag, 'página', 'páginas')}).${corta ? ' Parado: lo hecho está guardado.' : ''}${mal.length ? ' Sin terminar: ' + mal.slice(0, 5).join(' · ') + '.' : ''}`;
      } catch (e) { m.textContent = 'No se ha podido terminar: ' + (e.message || e) + ' Lo copiado está guardado.'; }
      finally { trab = false; $('#bibPoner').disabled = false; $('#bibParar').hidden = true; pintar(); }
    }
    async function ver(id) {
      const d = D[id], v = document.createElement('div'); v.className = 'ef-back ce-back'; v.id = 'bibVer'; v.innerHTML = `<div class="ef-card glass ce-card" role="dialog" aria-modal="true" aria-label="Texto del documento"><button type="button" class="icon-btn ce-x" aria-label="Cerrar">×</button><h3 class="ce-t">${esc(d.ruta.split('/').pop())}</h3><div class="ce-bots"><button type="button" class="btn small" data-m="-1">Anterior</button><span class="small" data-n></span><button type="button" class="btn small" data-m="1">Siguiente</button></div><pre class="bib-texto" tabindex="0"></pre></div>`;
      back.appendChild(v); const cerrarV = () => v.remove(); v.querySelector('.ce-x').onclick = cerrarV; v.onclick = (e) => { e.stopPropagation(); if (e.target === v) cerrarV(); }; v.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrarV(); } });
      let n = 1; const ir = async (k) => { if (k < 1 || k > d.paginas) return; n = k; v.querySelector('[data-n]').textContent = `Página ${n} de ${d.paginas}`; let t = ''; try { t = (await B.texto(emp, id, n)).paginas[0]; } catch (e) { t = e.message; } if (n === k) v.querySelector('pre').textContent = t || (d.sin_texto.includes(k) ? 'Página escaneada: todavía no se ha pasado a texto.' : ''); };
      v.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => ir(n + +b.dataset.m); }); v.querySelector('.ce-x').focus(); ir(1);
    }
    $('#bibParar').onclick = () => { corta = true; };
    $('#bibPoner').onclick = async () => {
      const m = $('#bibMsg'); trab = true; corta = false; $('#bibPoner').disabled = true; m.textContent = 'Recorriendo la carpeta…';
      try {
        const L = await A.carpetaEmpresa.listar(emp, (t) => { m.textContent = t; }); if (!L) { m.textContent = m.textContent === 'Recorriendo la carpeta…' ? 'Conecte antes la carpeta de la empresa.' : m.textContent; return; }
        $('#bibParar').hidden = false; const R = await B.poner(emp, L, (t) => { m.textContent = 'Convirtiendo ' + t; }, () => corta); D = R.docs;
        m.textContent = `${pl(R.nuevos, 'documento convertido', 'documentos convertidos')} · ${R.iguales} ya estaban, sin volver a abrirlos.${R.parado ? ' Parado: lo hecho está guardado.' : ''}${R.errores.length ? ' No se han podido abrir: ' + R.errores.slice(0, 5).join(' · ') : ''}`; pintar();
      } catch (e) { m.textContent = 'No se ha podido terminar: ' + (e.message || e) + ' Lo convertido está guardado.'; }
      finally { trab = false; $('#bibPoner').disabled = false; $('#bibParar').hidden = true; if (Object.keys(D).length) pintar(); }
    };
    try { ia = !!(await A.platform.api('/mapa/' + encodeURIComponent(emp) + '/ia')).ia; } catch (e) { /* sin IA */ }
    try { D = await B.fichas(emp); pintar(); } catch (e) { $('#bibMsg').textContent = e.message; } $('#bibPoner').focus();
  };
})();
