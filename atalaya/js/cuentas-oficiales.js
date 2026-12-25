/* Atalaya 360° · Cuentas oficiales sin IA
   Lee en el navegador los dos impresos en los que toda sociedad española tiene sus cuentas en PDF con texto y casillas:
   · el modelo 200 de la Agencia Tributaria (impuesto sobre sociedades): un ejercicio;
   · las cuentas anuales del depósito en el Registro Mercantil (modelos normal, abreviado y pyme): el ejercicio y el anterior.
   Cada importe se toma por el número de su casilla: no hay interpretación, no gasta IA y no sale nada del navegador.
   Si el PDF es un escaneo o no es uno de estos impresos, devuelve null y se lee como hasta ahora (IA, con su aviso de coste).
   leer(paginas) recibe, por página, sus textos con posición: [{ s, x, y, w }] (pdf.js: getTextContent). */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const O = (A.cuentasOficiales = {});
  // Campo del cuadro de cuentas del mapa → casillas (se suman las que haya)
  const M200 = {
    activo_no_corriente: ['00101'], inversiones_inmobiliarias: ['00115'], existencias: ['00138'], deudores: ['00149'], creditos_grupo: ['00120', '00162'], tesoreria: ['00177'], activo_total: ['00180'],
    capital: ['00187'], reserva_legal: ['00192'], otras_reservas: ['00193'], resultados_anteriores: ['00195'], resultado: ['00199'], patrimonio_neto: ['00185'], deudas_lp: ['00216'], deudas_cp: ['00231'], deudas_grupo: ['00223', '00238'], acreedores: ['00239'],
    cifra_negocios: ['00255'], variacion_existencias: ['00258'], aprovisionamientos: ['00260'], gastos_personal: ['00270'], otros_gastos: ['00279'], amortizacion: ['00284'], resultado_explotacion: ['00296'], ingresos_financieros: ['00297'], gastos_financieros: ['00305'], resultado_antes_impuestos: ['00325'], impuesto: ['00326'], resultado_neto: ['00500']
  };
  const REG = {
    activo_no_corriente: ['11000'], inversiones_inmobiliarias: ['11300'], existencias: ['12200'], deudores: ['12300'], tesoreria: ['12700'], activo_total: ['10000'],
    capital: ['21100'], resultados_anteriores: ['21500'], resultado: ['21700'], patrimonio_neto: ['20000'], deudas_lp: ['31200'], deudas_cp: ['32300'], deudas_grupo: ['31300', '32400'], acreedores: ['32500'],
    cifra_negocios: ['40100'], variacion_existencias: ['40200'], aprovisionamientos: ['40400'], gastos_personal: ['40600'], otros_gastos: ['40700'], amortizacion: ['40800'], resultado_explotacion: ['49100'], ingresos_financieros: ['41400'], gastos_financieros: ['41500'], resultado_antes_impuestos: ['49300'], impuesto: ['41900'], resultado_neto: ['49500']
  };
  const NUM = /^\(?-?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?\)?-?$|^\(?-?\d+(?:,\d{1,2})?\)?-?$/;
  const num = (s) => { const neg = /-|\(/.test(s), v = +s.replace(/[()\-\s.]/g, '').replace(',', '.'); return isFinite(v) ? (neg ? -v : v) : null; };
  /* Importes de cada casilla de una página: los números a la derecha de la casilla, en su misma línea */
  const casillas = (items, codigos) => {
    const cod = [], nums = [], out = {};
    items.forEach((it) => {
      const s = String(it.s || ''), w = it.w || 0; let m; const rx = /(^|[\s.])(\d{5})(?=\s|$)/g;
      while ((m = rx.exec(s))) { const i = m.index + m[1].length; if (codigos.has(m[2])) cod.push({ c: m[2], x: it.x + (w * i) / Math.max(1, s.length), y: it.y, resto: s.slice(i + 5) }); }
      s.trim().split(/\s{1,}/).forEach((t, k, l) => { if (NUM.test(t) && !/^\d{5}$/.test(t)) nums.push({ v: num(t), x: it.x + (w * k) / Math.max(1, l.length), y: it.y }); });
    });
    cod.forEach((c) => {
      const der = cod.filter((d) => d !== c && Math.abs(d.y - c.y) < 5 && d.x > c.x).reduce((a, d) => Math.min(a, d.x), Infinity); // otra casilla en la misma línea
      const l = nums.filter((n) => n.x > c.x + 4 && n.x < der && Math.abs(n.y - c.y) < 5).sort((a, b) => a.x - b.x).map((n) => n.v);
      if (l.length && !out[c.c]) out[c.c] = l;
    });
    return out;
  };
  // El PDF trae las palabras a trozos: se unen los que se tocan en la misma línea, y el texto se lee por líneas
  const unir = (p) => {
    const L = p.filter((i) => i && String(i.s || '').trim()).map((i) => ({ s: String(i.s), x: i.x, y: i.y, w: i.w || 0 })).sort((a, b) => b.y - a.y || a.x - b.x), filas = [];
    L.forEach((i) => { const f = filas[filas.length - 1]; if (f && Math.abs(f.y - i.y) < 1.5) f.l.push(i); else filas.push({ y: i.y, l: [i] }); });
    return filas.flatMap((f) => f.l.sort((a, b) => a.x - b.x).reduce((o, i) => { const u = o[o.length - 1]; if (u && i.x - (u.x + u.w) < 1.2 && i.x >= u.x) { u.s += i.s; u.w = i.x + i.w - u.x; } else o.push(Object.assign({}, i, { y: f.y })); return o; }, []));
  };
  const texto = (p) => p.map((i) => i.s).join(' ').replace(/\s+/g, ' ');
  const NIF = /\b([ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J])\b/;
  const FORMA = /([A-ZÁÉÍÓÚÑÜÇ0-9][A-ZÁÉÍÓÚÑÜÇ0-9 .,&'’\-]{2,80}?,? ?S\.? ?(?:L|A|C)\.? ?(?:U|P|N\.?E)?\.?)(?=\s|$)/;
  const reunir = (paginas, mapa) => { const cod = new Set(Object.values(mapa).flat()), t = {}; paginas.forEach((p) => { const c = casillas(p, cod); Object.keys(c).forEach((k) => { if (!t[k]) t[k] = c[k]; }); }); return t; };
  const campos = (t, mapa, col) => { const e = {}; Object.entries(mapa).forEach(([k, l]) => { const v = l.map((c) => (t[c] || [])[col]).filter((x) => x != null); e[k] = v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100 : null; }); return e; };
  // El balance tiene que cuadrar (activo = patrimonio y pasivo): si no, no se da por leído
  const valido = (e, pasivo) => e.activo_total != null && (e.cifra_negocios != null || e.patrimonio_neto != null) && (pasivo == null || Math.abs(pasivo - e.activo_total) < 1.01);

  O.leer = (paginas) => {
    paginas = paginas.map(unir);
    const T = paginas.map(texto), todo = T.join('\n'); if (todo.length < 1500) return null;
    // La sociedad es la del NIF que más se repite (el primero puede ser el de la asesoría que presenta)
    const cu = {}; (todo.match(new RegExp(NIF.source, 'g')) || []).forEach((n) => { cu[n] = (cu[n] || 0) + 1; }); const nif = Object.keys(cu).sort((a, b) => cu[b] - cu[a])[0] || null;
    if (/Impuesto\s+sobre\s+Sociedades/i.test(todo) && /\b00180\b/.test(todo) && /\b00255\b/.test(todo)) {
      const hojas = paginas.filter((p, i) => /Balance:|Cuenta de p[eé]rdidas y ganancias/i.test(T[i])); // las casillas se citan también en otras hojas
      const t = reunir(hojas, Object.assign({ _p: ['00252'] }, M200)), e = campos(t, M200, 0);
      // En el modelo 200 la casilla vacía es cero (así lo declara la sociedad)
      if (e.activo_total != null) Object.keys(M200).forEach((k) => { if (e[k] == null) e[k] = 0; });
      const anio = +((todo.match(/Ejercicio\s*[.\s]*\s(20\d\d)\b/) || [])[1] || 0);
      // Sociedad sin actividad: el impreso va sin balance. Se dice; no se inventan ceros
      if (anio && e.activo_total == null && /inactiva/i.test(todo)) return { tipo: 'modelo200', nif, sociedad: nombre(T, nif), inactiva: true, ejercicios: [], anio };
      if (!anio || !valido(e, (t['00252'] || [])[0])) return null;
      const dd = (d, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, per = todo.match(/\bEL\s+(\d{1,2})\s+(\d{1,2})\s+(20\d\d)\s+AL\s+(\d{1,2})\s+(\d{1,2})\s+(20\d\d)/);
      Object.assign(e, { ejercicio: anio, estado: 'cerrado' }); if (per) { e.desde = dd(per[1], per[2], per[3]); e.hasta = dd(per[4], per[5], per[6]); }
      return { tipo: 'modelo200', nif, sociedad: nombre(T, nif), ejercicios: [e] };
    }
    if (/\b(40100)\b/.test(todo) && /\b10000\b/.test(todo) && /dep[oó]sito|registro mercantil|PRESENTACI[OÓ]N DE CUENTAS/i.test(todo)) {
      const t = reunir(paginas, Object.assign({ _p: ['30000'] }, REG)), anio = +((todo.match(/PRESENTACI[OÓ]N DE CUENTAS\s*(20\d\d)/i) || todo.match(/EJERCICIO:\s*(20\d\d)/) || [])[1] || 0); if (!anio) return null;
      const ej = [0, 1].map((c) => Object.assign(campos(t, REG, c), { ejercicio: anio - c, estado: 'cerrado', _p: (t['30000'] || [])[c] })).filter((e) => valido(e, e._p) && (e.activo_total || e.cifra_negocios)) // la columna anterior de una sociedad recién creada va a cero
        .map((e) => { delete e._p; return e; });
      return ej.length ? { tipo: 'registro', nif, sociedad: nombre(T, nif), ejercicios: ej } : null;
    }
    return null;
  };
  // Denominación: junto al NIF o tras «denominación social»
  function nombre(T, nif) {
    if (nif) for (const t of T) for (let i = t.indexOf(nif); i >= 0; i = t.indexOf(nif, i + 1)) {
      const m = t.slice(i + nif.length, i + nif.length + 110).match(FORMA), a = t.slice(Math.max(0, i - 110), i).match(new RegExp(FORMA.source + '\\s*(?:NIF:?)?\\s*$'));
      if (m) return m[1].trim(); if (a) return a[1].replace(/^.*(?:Entidad|SOCIEDAD|social):?\s*/, '').replace(/^NIF\s+/, '').trim();
      // Nombre cortado por la caja del impreso («SOMBRA SERVICIOS DE PRUEBA,»)
      const c = t.slice(i + nif.length, i + nif.length + 80).match(/^\s*([A-ZÁÉÍÓÚÑÜÇ0-9][A-ZÁÉÍÓÚÑÜÇ0-9 .&'’\-]{4,60}?),(?=\s)/); if (c) return c[1].trim();
    }
    return null;
  }
})();
