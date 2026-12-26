/* Atalaya 360° · Mapa del ecosistema · cálculo (sin pantalla)
   La empresa arriba, sus mundos debajo y, en cada mundo, sus áreas y carpetas (módulos), cada una con su nota, su semáforo,
   hacia dónde va y lo que tiene pendiente. No hay un criterio nuevo: la nota de cada carpeta sale de las MISMAS
   comprobaciones de la nota de la empresa (js/nota.js), agrupadas por el módulo al que llevan.
   · Sistema estratégico: con su regla de áreas. Un área esencial sin documentación sale en gris con el documento que falta.
   · Auditoría integral: el triaje del consultor por áreas (js/triaje.js), con semáforo y sin nota numérica.
   · Mapa societario: socios por confirmar, riesgos abiertos y documentos que faltan. Cuenta en la nota global, dentro de «proteger a la familia».
   · Lo que no tiene comprobaciones o datos sale en gris: nunca en rojo por no saberlo, ni en verde por suponerlo.
   Tendencia: cada semana se guarda una foto de la nota de cada carpeta (clave «nota», _eco). Se compara la de hoy con la última
   que tenga entre tres semanas y tres meses; hasta entonces no se dice hacia dónde va.
   A.ecosistema.construir({ mundos, nota, triaje, soc, serie, hoy, puntuar, evaluar }) · fotos(nota, …) · anotar(serie, foto) */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const E = (A.ecosistema = A.ecosistema || {});
  const DIA = 864e5, ORD = { stop: 0, warn: 1, nd: 2, ok: 3 };
  E.MIN_DIAS = 21; E.MAX_DIAS = 100; E.CAMBIO = 5; E.MAX_FOTOS = 20;
  const NOTA_K = { sim: 'simulador', est: 'estrategia', per: 'personas', mesa: 'mesa' };
  E.MUNDOS = ['sim', 'est', 'per', 'iv', 'mesa', 'mapa'];
  const stN = (n) => (n == null ? '' : n >= 70 ? 'ok' : n >= 50 ? 'warn' : 'stop');
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DIA);
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const media = (l) => { const v = l.filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  E.stN = stN;

  /* Nota de cada módulo de un mundo a partir de sus comprobaciones: { zona: { n, st, puntos, motivo } } */
  const porZona = (k, m, puntuar, evaluar) => {
    const out = {}, puntos = (m && m.puntos) || [], sinNota = !!(m && m.nota == null && m.motivo && !m.parcial);
    for (const x of puntos) { if (!x.zona || x.tipo === 'area') continue; (out[x.zona] = out[x.zona] || { n: null, st: '', puntos: [], motivo: '' }).puntos.push(x); }
    for (const z of Object.values(out)) { const r = z.puntos.some((x) => !x.cob && ORD[x.st] != null && x.st !== 'nd') ? puntuar(z.puntos) : null; z.n = r && !sinNota ? r.n100 : null; z.st = stN(z.n); if (z.n == null) z.motivo = sinNota ? m.motivo : z.puntos.some((x) => x.cob) ? 'faltan datos por subir' : 'sin datos'; }
    // Lo que falta se dice también cuando el mundo no tiene nota, salvo con datos de ejemplo
    if (k === 'estrategia' && !(sinNota && /ejemplo/.test(m.motivo))) for (const a of evaluar(puntos).areas) {
      const z = out[a.zona] || (out[a.zona] = { n: null, st: '', puntos: [], motivo: '' });
      if (a.estado === 'noaplica') Object.assign(z, { n: null, st: '', motivo: 'no aplica a su empresa', puntos: [] });
      else if (a.estado === 'pendiente') Object.assign(z, { n: null, st: '', motivo: 'recomendada, sin entregar todavía' });
      else if (a.estado === 'sindoc') { Object.assign(z, { n: null, st: '', motivo: 'falta el documento', falta: a.falta || a.motivo || 'Falta su documentación' }); z.puntos = [{ st: 'nd', peso: 3, t: 'Falta el documento', d: a.falta || a.motivo || '' }].concat(z.puntos.filter((x) => x.st !== 'nd')); }
    }
    return out;
  };

  /* Mapa societario: comprobaciones de lo guardado { sociedades, riesgos, faltantes }. null: sin acceso o sin leer */
  const pesoR = (r) => (r.clase === 'revisar' ? 0 : r.peso != null ? +r.peso : Math.min(100, ({ rojo: 70, ambar: 45, verde: 20 }[r.nivel] || 30) + (r.alcance === 'grupo' ? 10 : 0)));
  E.puntosMapa = (d) => {
    if (!d) return null;
    const S = (d.sociedades || []).filter((s) => s && !s.fuera_grupo), out = [], dentro = new Set(S.map((s) => s.id));
    if (!S.length) return [{ st: 'nd', peso: 3, t: 'El mapa societario está vacío', d: 'Conecte la carpeta con las escrituras o añada una sociedad.', zona: 'mapa' }];
    const con = S.filter((s) => s.documentada), dud = S.filter((s) => s.reparto_dudoso), sinS = S.filter((s) => !(s.socios || []).length);
    const nomb = (l) => l.slice(0, 3).map((s) => s.corto || s.nombre).join(', ') + (l.length > 3 ? ` y ${l.length - 3} más` : '');
    out.push(dud.length ? { st: 'warn', peso: 2, t: `${pl(dud.length, 'sociedad', 'sociedades')} con porcentajes por confirmar`, d: nomb(dud), zona: 'mapa' } : { st: 'ok', peso: 2, t: 'Porcentajes de socios confirmados', zona: 'mapa' });
    if (sinS.length) out.push({ st: 'warn', peso: 1, t: `${pl(sinS.length, 'sociedad', 'sociedades')} sin socios conocidos`, d: nomb(sinS), zona: 'mapa' });
    if (con.length < S.length) out.push({ st: 'warn', peso: 1, t: `${pl(S.length - con.length, 'sociedad', 'sociedades')} sin escrituras`, d: nomb(S.filter((s) => !s.documentada)), zona: 'docs' });
    const R = (d.riesgos || []).filter((r) => r && r.estado !== 'resuelto' && dentro.has(r.soc)), alt = R.filter((r) => pesoR(r) >= 85), med = R.filter((r) => pesoR(r) >= 50 && pesoR(r) < 85), baj = R.filter((r) => pesoR(r) < 50);
    if (alt.length) out.push({ st: 'stop', peso: 3, t: `${pl(alt.length, 'riesgo inminente', 'riesgos inminentes')} para la familia`, d: alt.slice(0, 2).map((r) => r.titulo).join(' · '), zona: 'riesgos' });
    if (med.length) out.push({ st: 'warn', peso: 2, t: `${pl(med.length, 'riesgo', 'riesgos')} por resolver en 30 a 90 días`, d: med.slice(0, 2).map((r) => r.titulo).join(' · '), zona: 'riesgos' });
    if (!alt.length && !med.length && con.length) out.push({ st: 'ok', peso: 2, t: baj.length ? `Sin riesgos altos (${pl(baj.length, 'menor', 'menores')})` : 'Sin riesgos abiertos', zona: 'riesgos' });
    const F = (d.faltantes || []).filter((f) => f && f.estado !== 'recibido' && (!f.soc || dentro.has(f.soc)));
    if (F.length) out.push({ st: F.length > 10 ? 'stop' : 'warn', peso: 1, t: `${pl(F.length, 'documento que falta', 'documentos que faltan')}`, d: F.slice(0, 2).map((f) => f.documento).join(' · '), zona: 'docs' });
    else if (con.length) out.push({ st: 'ok', peso: 1, t: 'Sin documentos pendientes', zona: 'docs' });
    return out;
  };

  /* ---------- Fotos semanales ---------- */
  // Nota de cada carpeta de los mundos con nota: { 'est.tesoreria': 40, … }
  E.fotos = (nota, puntuar, evaluar) => {
    const o = {};
    for (const [k, nk] of Object.entries(NOTA_K)) { const m = nota.mundos[nk]; if (!m || m.nota == null) continue; o[k] = Math.round(m.nota * 10); for (const [z, x] of Object.entries(porZona(nk, m, puntuar, evaluar))) if (x.n != null) o[k + '.' + z] = x.n; }
    return o;
  };
  const semana = (f) => Math.floor((Date.parse(f + 'T12:00:00Z') / DIA + 3) / 7);
  // Una por semana (manda la última) y sin repetir al juntar las de dos equipos
  E.unir = (serie) => { const m = new Map(); (serie || []).filter((x) => x && /^\d{4}-\d\d-\d\d$/.test(x.f) && x.m).sort((a, b) => (a.f < b.f ? -1 : 1)).forEach((x) => m.set(semana(x.f), x)); return [...m.values()].slice(-E.MAX_FOTOS); };
  E.anotar = (serie, foto) => (Object.keys(foto.m).length ? E.unir((serie || []).concat([foto])) : E.unir(serie));
  // La foto con la que se compara: la más reciente que tenga al menos tres semanas (y no más de tres meses) y se
  // calculara igual que hoy
  E.anterior = (serie, hoy, ver) => E.unir(serie).filter((x) => (!ver || !x.v || x.v === ver) && dias(x.f, hoy) >= E.MIN_DIAS && dias(x.f, hoy) <= E.MAX_DIAS).pop() || null;
  const tendencia = (antes, clave, n) => { if (!antes || n == null || antes.m[clave] == null) return null; const v = n - antes.m[clave]; return { d: v, antes: antes.m[clave], f: antes.f, st: v <= -E.CAMBIO ? 'baja' : v >= E.CAMBIO ? 'sube' : 'igual' }; };
  // Empresa modelo: una foto anterior ficticia (se avisa en pantalla y no se guarda)
  E.fotoEjemplo = (m, hoy) => ({ f: new Date(Date.parse(hoy + 'T12:00:00Z') - 42 * DIA).toISOString().slice(0, 10), ejemplo: true, m: Object.fromEntries(Object.entries(m).map(([k, n], i) => [k, Math.max(0, Math.min(100, n + (n < 50 ? 15 : i % 3 === 0 ? -8 : 0)))])) });

  /* ---------- El árbol ---------- */
  E.construir = (o) => {
    const antes = o.antes !== undefined ? o.antes : E.anterior(o.serie, o.hoy, o.ver), nota = o.nota;
    const mundos = E.MUNDOS.map((k) => (o.mundos || []).find((m) => m.k === k)).filter(Boolean).map((c) => {
      const w = { k: c.k, n: c.n, c: c.c, href: c.href, bloqueado: !!c.lock, nota: null, st: '', motivo: '', tendencia: null, areas: [], sueltos: [], cuenta: !!NOTA_K[c.k] };
      if (w.bloqueado) { w.motivo = 'no incluido en su plan'; return w; }
      let Z = {};
      if (c.k === 'iv') {
        // El consultor valora áreas, no pantallas: las carpetas de este mundo en el mapa son sus ocho áreas
        const t = o.triaje, L = (t && t.areas) || [];
        if (!L.some((a) => a.st)) { w.motivo = 'sin triaje del consultor'; return w; }
        const NIV = { stop: 'Urgencias: de 0 a 14 días', warn: 'Preferente: durante el trimestre', ok: 'Programable: sin urgencia' };
        w.areas = [{ k: 'triaje', n: 'Triaje por áreas', modulos: L.map((a) => ({ k: a.id || a.n, clave: 'iv.' + (a.id || a.n), n: a.n, href: 'intervencion.html#triaje', nota: null, st: a.st || '', motivo: a.st ? '' : 'sin valorar', puntos: a.st ? [{ st: a.st, t: NIV[a.st] }] : [], tendencia: null })) }];
        w.st = L.some((a) => a.st === 'stop') ? 'stop' : L.some((a) => a.st === 'warn') ? 'warn' : 'ok';
      } else {
        let m;
        if (c.k === 'mapa') { const p = E.puntosMapa(o.soc); if (!p) { w.motivo = 'sin leer'; return w; } const r = o.puntuar(p); m = { puntos: p, nota: r ? r.n100 / 10 : null, motivo: r ? '' : p[0].t.charAt(0).toLowerCase() + p[0].t.slice(1) }; } else m = nota && nota.mundos[NOTA_K[c.k]];
        if (!m) { w.motivo = 'sin datos'; return w; }
        w.nota = m.nota == null ? null : Math.round(m.nota * 10); w.st = stN(w.nota); w.motivo = w.nota == null ? m.motivo || 'sin datos' : '';
        w.tendencia = tendencia(antes, c.k, w.nota);
        Z = porZona(NOTA_K[c.k] || c.k, m, o.puntuar, o.evaluar);
        const vistas = new Set();
        w.areas = c.areas.map((a) => {
          const mods = a.modulos.map((x) => { vistas.add(x.k); const z = Z[x.k] || { n: null, st: '', puntos: [], motivo: w.nota == null ? w.motivo : 'sin comprobaciones propias' }; const puntos = z.puntos.slice().sort((p, q) => ORD[p.st] - ORD[q.st] || (q.peso || 1) - (p.peso || 1)); return { k: x.k, clave: c.k + '.' + x.k, n: x.n, falta: z.falta || '', pregunta: x.pregunta, href: x.href, nota: z.n, st: z.st, motivo: z.n == null ? z.motivo : '', puntos, tendencia: tendencia(antes, c.k + '.' + x.k, z.n) }; });
          return { k: a.k, n: a.n, modulos: mods };
        });
        w.sueltos = Object.entries(Z).filter(([z]) => !vistas.has(z)).flatMap(([, z]) => z.puntos).filter((x) => x.st === 'stop' || x.st === 'warn');
      }
      w.areas.forEach((a) => { a.nota = media(a.modulos.map((x) => x.nota)); a.st = a.nota != null ? stN(a.nota) : ''; });
      return w;
    });
    const todos = mundos.flatMap((w) => w.areas.flatMap((a) => a.modulos.map((x) => Object.assign({ mundo: w.k, mundoN: w.n }, x))));
    const global = nota && nota.global != null ? Math.round(nota.global * 10) : null;
    const cuenta = (st) => todos.filter((x) => x.st === st).length;
    // Lo que va a peor y todavía no está en rojo: donde se está formando un problema
    const empeoran = todos.filter((x) => x.tendencia && x.tendencia.st === 'baja').sort((a, b) => a.tendencia.d - b.tendencia.d);
    const peor = mundos.filter((w) => w.st).sort((a, b) => ORD[a.st] - ORD[b.st] || b.areas.flatMap((x) => x.modulos).filter((x) => x.st === 'stop').length - a.areas.flatMap((x) => x.modulos).filter((x) => x.st === 'stop').length)[0];
    return { global, st: stN(global), mundos, rojos: cuenta('stop'), ambar: cuenta('warn'), verdes: cuenta('ok'), grises: cuenta(''), empeoran, antes: antes ? { f: antes.f, ejemplo: !!antes.ejemplo } : null, abrir: (peor || mundos.find((w) => !w.bloqueado) || {}).k || null };
  };
})();
