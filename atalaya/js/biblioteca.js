/* Atalaya 360° · Biblioteca de la empresa: sus documentos convertidos a texto una sola vez, cada uno con su tipo
   Se abre desde «Carpeta de la empresa». Recorre la carpeta conectada, y de cada archivo nuevo o cambiado (por su huella) saca el
   texto de TODAS sus páginas en el navegador, dice qué documento es (js/tipo-documento.js) y lo guarda (/api/biblioteca). Nada de
   esto usa IA. Lo que no ha cambiado no se vuelve a abrir. Un escaneo queda marcado: su texto lo tendrá que sacar la IA, una vez.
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

  // El texto de todas las páginas. Una foto o una página escaneada quedan vacías: se apuntan en «sin_texto»
  async function convertir(f) {
    if (/\.pdf$/i.test(f.name)) {
      if (!window.pdfjsLib) await script(PDFJS + 'pdf.min.js');
      if (!window.pdfjsWorker) await script(PDFJS + 'pdf.worker.min.js');
      const tarea = window.pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }), pdf = await tarea.promise, P = [];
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
        const ficha = { ruta: x.ruta, huella, tipo: t.tipo, seguro: t.seguro, por: t.por, origen: t.origen, anio: t.anio, cif: t.cif, paginas: P.length, sin_texto: P.map((p, k) => (p.replace(/\s/g, '').length < MIN ? k + 1 : 0)).filter(Boolean), letras: P.reduce((a, p) => a + p.length, 0), drive: x.drive || null, drive_carpeta: x.drive_carpeta || null, actual: true };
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
      <p class="small muted ce-p">Cada documento de la carpeta se convierte a texto una sola vez y queda identificado. No gasta IA, y lo que no cambia no se vuelve a abrir.</p>
      <div class="ce-bots"><button type="button" class="btn solid" id="bibPoner">Poner la biblioteca al día</button><button type="button" class="btn ghost" id="bibParar" hidden>Parar</button></div><p class="small" id="bibMsg" role="status"></p><div id="bibLista"></div></div>`;
    document.body.appendChild(back); const $ = (s) => back.querySelector(s); let D = {}, corta = false, trab = false;
    const cerrar = () => { if (trab) corta = true; back.remove(); }; $('#bibCerrar').onclick = cerrar; back.onclick = (e) => { if (e.target === back && !trab) cerrar(); }; back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } });
    const opciones = (v) => Object.entries(T().TIPOS).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t[0])}</option>`).join('');
    function pintar() {
      const E = Object.entries(D).filter(([, d]) => d.actual), ant = Object.keys(D).length - E.length, esca = E.filter(([, d]) => d.sin_texto.length), pag = esca.reduce((a, [, d]) => a + d.sin_texto.length, 0), dud = E.filter(([, d]) => !d.seguro && !d.a_mano).length, soc = E.filter(([, d]) => (T().TIPOS[d.tipo] || [])[2] === 'socios').length;
      if (!E.length) { $('#bibLista').innerHTML = '<p class="small muted">Todavía no hay documentos en la biblioteca.</p>'; return; }
      const fam = (d) => (d.origen === 'trabajo' ? 'trabajo' : (T().TIPOS[d.tipo] || T().TIPOS.otro)[1]);
      $('#bibLista').innerHTML = `<p class="small" id="bibResumen"><b>${pl(E.length, 'documento', 'documentos')}</b> · ${soc} pueden cambiar quién es socio${dud ? ` · ${dud} por confirmar` : ''}${esca.length ? ` · ${pl(esca.length, 'tiene', 'tienen')} páginas escaneadas (${pag})` : ''}${ant ? ` · ${pl(ant, 'versión anterior guardada', 'versiones anteriores guardadas')}` : ''}</p>` + FAM.map(([k, t]) => {
        const L = E.filter(([, d]) => fam(d) === k).sort((a, b) => a[1].tipo.localeCompare(b[1].tipo) || a[1].ruta.localeCompare(b[1].ruta)); if (!L.length) return '';
        return `<details data-fam="${k}"${k === 'otro' || L.some(([, d]) => !d.seguro && !d.a_mano) ? ' open' : ''}><summary><b>${t}</b> · ${L.length}</summary><div class="ce-lista">${L.map(([id, d]) => `<div class="ce-fila" data-bib="${id}"><div><b>${esc(d.ruta.split('/').pop())}</b><br><span class="small muted">${esc(d.ruta.split('/').slice(0, -1).join(' / ') || 'Carpeta principal')}</span></div>
          <div class="small"><select class="input" data-tipo="${id}" aria-label="Tipo de ${esc(d.ruta.split('/').pop())}">${opciones(d.tipo)}</select>${!d.seguro && !d.a_mano ? (d.tipo === 'sin_identificar' ? '<b>No se ha podido saber qué es: elija el tipo.</b><br>' : `<b>¿Es esto? Confírmelo o cámbielo.</b> <button type="button" class="btn ghost small" data-si="${id}">Es correcto</button><br>`) : ''}<span class="muted">${d.anio ? d.anio + ' · ' : ''}${pl(d.paginas, 'página', 'páginas')}${d.sin_texto.length ? ` · ${d.sin_texto.length === d.paginas ? 'escaneado' : d.sin_texto.length + ' escaneadas'}` : ''}</span></div></div>`).join('')}</div></details>`;
      }).join('');
      const cambia = async (id, tipo) => { const t = T().TIPOS[tipo]; D[id] = Object.assign({}, D[id], { tipo, a_mano: true, seguro: true, origen: tipo === 'informe' ? 'trabajo' : D[id].tipo === 'informe' ? 'empresa' : D[id].origen }); try { await api(`${encodeURIComponent(emp)}/${id}`, { method: 'PUT', body: JSON.stringify({ ficha: D[id] }) }); $('#bibMsg').textContent = `«${D[id].ruta.split('/').pop()}»: ${t[0]}.`; pintar(); } catch (e) { $('#bibMsg').textContent = e.message; } };
      back.querySelectorAll('[data-tipo]').forEach((s) => { s.onchange = () => cambia(s.dataset.tipo, s.value); }); back.querySelectorAll('[data-si]').forEach((b) => { b.onclick = () => cambia(b.dataset.si, D[b.dataset.si].tipo); });
    }
    $('#bibParar').onclick = () => { corta = true; };
    $('#bibPoner').onclick = async () => {
      const m = $('#bibMsg'); trab = true; corta = false; $('#bibPoner').disabled = true; m.textContent = 'Recorriendo la carpeta…';
      try {
        const L = await A.carpetaEmpresa.listar(emp, (t) => { m.textContent = t; }); if (!L) { m.textContent = m.textContent === 'Recorriendo la carpeta…' ? 'Conecte antes la carpeta de la empresa.' : m.textContent; return; }
        $('#bibParar').hidden = false; const R = await B.poner(emp, L, (t) => { m.textContent = 'Convirtiendo ' + t; }, () => corta); D = R.docs;
        m.textContent = `${pl(R.nuevos, 'documento convertido', 'documentos convertidos')} · ${R.iguales} ya estaban, sin volver a abrirlos.${R.parado ? ' Parado: lo hecho está guardado.' : ''}${R.errores.length ? ' No se han podido abrir: ' + R.errores.slice(0, 5).join(' · ') : ''}`; pintar();
      } catch (e) { m.textContent = 'No se ha podido terminar: ' + (e.message || e) + ' Lo convertido está guardado.'; }
      finally { trab = false; $('#bibPoner').disabled = false; $('#bibParar').hidden = true; }
    };
    try { D = await B.fichas(emp); pintar(); } catch (e) { $('#bibMsg').textContent = e.message; } $('#bibPoner').focus();
  };
})();
