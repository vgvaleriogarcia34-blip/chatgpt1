/* Atalaya 360° · Mapa societario · recomposición del mapa a partir de los movimientos de todas las escrituras
 *
 * Sin dependencias del navegador ni IA: lo usan js/mapa/mapa.js (window.A360Reconstruir) y las pruebas en Node.
 *
 * Regla de fondo: una escritura NO es una foto de los socios, es un movimiento. El reparto de hoy es la constitución más
 * todos los movimientos por fecha. Por eso:
 *  · una lista parcial de socios nunca sustituye a la lista que había;
 *  · las actas de titular real, los poderes y los nombramientos no cambian socios (el acta sirve para contrastar);
 *  · una escritura puede mover participaciones de OTRA sociedad (aportar a una holding las de su filial);
 *  · si consta la numeración de las participaciones, manda sobre el nombre del vendedor, y la diferencia se avisa;
 *  · lo que no se puede calcular se enseña como «Sin identificar»: no se inventa ni se reparte.
 *
 * Lecturas de una versión anterior (sin movimientos guardados, «aprox»): de cada una consta a quién nombró como socio. Con
 * ellas sale la estructura (quién está en cada sociedad), pero un porcentaje solo se da si consta: si después hubo un cambio
 * que no dice cómo quedan los demás, el suyo queda por confirmar (null), nunca calculado a ojo.
 *
 * Se parte de la familia: con «familia» y sin «cabecera», la cabecera es la sociedad en la que esas personas son socias
 * directas y de la que cuelgan más sociedades (a igualdad, donde más tienen).
 *
 * Entrada:  recomponer(lecturas, { cabecera, familia, alias, declarados })
 *   lectura: { id, nombre, sociedad, cif, denominacion_nueva, tipo, fecha, protocolo, participaciones_despues,
 *              capital_despues, nominal, socios_despues, socios_completo, movimientos, administradores, cargo_admin }
 *   movimiento: { sociedad?, cif?, tipo, de, a, participaciones, numeros: [[desde, hasta]], pct, pagina }
 * Salida:   { cabecera, sociedades, personas, fuera, avisos }
 */
(function (raiz) {
  'use strict';
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const FORMAS = /\b(s l u|s l|slu|sl|s a u|s a|sau|sa|sociedad de responsabilidad limitada|sociedad limitada|sociedad anonima|unipersonal)\b/g;
  const nrmSoc = (t) => nrm(t).replace(FORMAS, ' ').replace(/\s+/g, ' ').trim();
  const nrmCif = (t) => String(t || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const esSociedad = (t) => new RegExp(FORMAS.source).test(nrm(t));
  const r2 = (x) => Math.round(x * 100) / 100;
  const num = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
  const NOMBRES = { enric: 'enrique', jordi: 'jorge', josep: 'jose', joan: 'juan', marc: 'marcos', xavier: 'javier', pere: 'pedro' };
  const SIN_ID = '?';

  /* ---------- nombres ---------- */
  function distancia1(a, b) { // ¿igual o con una sola letra de diferencia?
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
    let i = 0, j = 0, f = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++f > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return f + (a.length - i) + (b.length - j) <= 1;
  }
  const piezas = (n) => nrm(n).split(' ').filter((x) => x && !['don', 'dona', 'd', 'de', 'del', 'la', 'i', 'y'].includes(x)).map((x) => NOMBRES[x] || x);
  // Misma persona: las mismas palabras en cualquier orden («MORALES TILO ANA») con una errata como mucho por palabra.
  // Nunca por el primer nombre: dos «María» son dos personas.
  function mismaPersona(a, b) {
    const x = piezas(a), y = piezas(b);
    if (x.length < 2 || x.length !== y.length) return false;
    const libres = y.slice();
    for (const t of x) { const k = libres.findIndex((u) => distancia1(t, u)); if (k < 0) return false; libres.splice(k, 1); }
    return true;
  }

  /* ---------- numeración ---------- */
  function rangosDe(v) {
    const L = (Array.isArray(v) ? v : []).map((r) => [num(r && r[0]), num(r && r[1])]).filter((r) => r[0] != null && r[1] != null && r[1] >= r[0]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const r of L) { const u = out[out.length - 1]; if (u && r[0] <= u[1] + 1) u[1] = Math.max(u[1], r[1]); else out.push(r.slice()); }
    return out;
  }
  const cuenta = (L) => L.reduce((s, r) => s + r[1] - r[0] + 1, 0);
  const cruce = (A, B) => { const o = []; for (const a of A) for (const b of B) { const x = Math.max(a[0], b[0]), y = Math.min(a[1], b[1]); if (y >= x) o.push([x, y]); } return rangosDe(o); };
  function resta(A, B) {
    let o = A.map((r) => r.slice());
    for (const b of B) o = o.flatMap((a) => (b[1] < a[0] || b[0] > a[1] ? [a] : [[a[0], b[0] - 1], [b[1] + 1, a[1]]].filter((r) => r[1] >= r[0])));
    return rangosDe(o);
  }

  function recomponer(lecturas, opciones) {
    const op = opciones || {}, avisos = [], socs = [], pers = [];
    const alias = Object.entries(op.alias || {}).map(([de, a]) => [nrmSoc(de), a]);
    const real = (n) => { const x = alias.find((y) => y[0] === nrmSoc(n)); return x ? x[1] : String(n || '').trim(); };
    const avisar = (nivel, s, l, titulo, texto, pagina) => avisos.push({ nivel, sociedad: s ? s.nombre : '', escritura: l ? l.nombre : '', esc: l ? l.id : null, pagina: pagina || null, titulo, texto });

    /* Identidad de sociedades: CIF, denominación actual o una anterior */
    function buscaSoc(nombre, cif) {
      const c = nrmCif(cif), n = nrmSoc(real(nombre));
      return (c && socs.find((s) => s.cif === c)) || (n && socs.find((s) => s.claves.has(n) && !(c && s.cif && s.cif !== c))) || null;
    }
    function soc(nombre, cif) {
      let s = buscaSoc(nombre, cif);
      if (!s) { s = { id: 's' + (socs.length + 1), nombre: real(nombre), claves: new Set(), cif: '', total: null, nominal: null, capital: null, ten: [], base: false, docs: [], admin: '', cargo: '', antes: [] }; socs.push(s); }
      s.claves.add(nrmSoc(real(nombre))); if (cif && !s.cif) s.cif = nrmCif(cif);
      return s;
    }
    // Clave de un titular: sociedad o persona, siempre la misma aunque el nombre venga escrito de otra forma
    function quien(nombre, esS) {
      const n = real(nombre);
      if (!n) return SIN_ID;
      if (esS || esSociedad(n) || buscaSoc(n)) return 'S:' + (buscaSoc(n) ? buscaSoc(n).id : nrmSoc(n));
      let p = pers.find((x) => x.nombres.some((y) => mismaPersona(y, n)));
      if (!p) { p = { id: 'p' + (pers.length + 1), nombre: n, nombres: [n] }; pers.push(p); } else if (!p.nombres.includes(n)) p.nombres.push(n);
      return 'P:' + p.id;
    }

    /* Orden: fecha y, el mismo día, número de protocolo. El mismo documento leído dos veces cuenta una. */
    const vistos = new Set();
    const orden = (lecturas || []).filter((l) => l && (l.sociedad || l.cif)).map((l) => Object.assign({}, l)).filter((l) => {
      const k = l.protocolo && l.fecha ? nrmCif(l.protocolo) + '|' + l.fecha + '|' + nrmSoc(l.sociedad) : null;
      if (k && vistos.has(k)) return false; if (k) vistos.add(k); return true;
    }).sort((a, b) => String(a.fecha || '9999').localeCompare(String(b.fecha || '9999')) || (num(String(a.protocolo || '').replace(/\D/g, '')) || 0) - (num(String(b.protocolo || '').replace(/\D/g, '')) || 0));
    // Primero las sociedades: así un socio que también tiene escrituras se reconoce desde la primera
    for (const l of orden) { const s = soc(l.sociedad, l.cif); if (l.aprox) s.aprox = true; if (l.denominacion_nueva) s.claves.add(nrmSoc(l.denominacion_nueva)); }

    const de = (s, k) => s.ten.find((t) => t.k === k);
    const pon = (s, k, nombre) => { let t = de(s, k); if (!t) { t = { k, nombre: k === SIN_ID ? 'Sin identificar' : real(nombre), n: 0, r: [], ev: [] }; s.ten.push(t); } return t; };
    const limpiar = (s) => { s.ten = s.ten.filter((t) => t.n > 0); };

    /* Sin número de participaciones en ninguna escritura, se trabaja en porcentajes (unidades de 0,0001 %): «porPct». En cuanto
       una escritura da el total, se pasa a participaciones. */
    const VIRT = 1e6;
    function aReales(s, tot) { if (!s.porPct || !tot) return; s.ten.forEach((t) => { t.n = Math.round(t.n / VIRT * tot); }); s.total = tot; s.porPct = false; }
    function foto(s, l, L) {
      let total = num(l.participaciones_despues) || L.reduce((a, x) => a + (num(x.participaciones) || 0), 0) || (s.porPct ? null : s.total);
      s.porPct = !total && L.some((x) => num(x.pct) != null); if (s.porPct) total = VIRT;
      s.ten = []; let q = 1;
      const todas = L.every((x) => num(x.participaciones) != null);
      for (const x of L) {
        const k = quien(x.nombre, x.es_sociedad), t = pon(s, k, x.nombre), n = num(x.participaciones) != null ? num(x.participaciones) : total && num(x.pct) != null ? Math.round(total * x.pct / 100) : 0;
        if (t.n && t.n === n) continue; // el mismo socio con dos nombres
        t.n += n; const R = rangosDe(x.numeros);
        if (R.length) t.r = rangosDe(t.r.concat(R)); else if (l.numerar && todas) t.r = rangosDe(t.r.concat([[q, q + n - 1]]));
        q += n; t.ev.push({ esc: l.id, nombre: l.nombre, pagina: x.pagina || null });
      }
      s.total = total || s.ten.reduce((a, t) => a + t.n, 0); s.base = true; cuadrar(s);
    }
    // Lo que falta hasta el total queda a la vista como «Sin identificar»
    function cuadrar(s) {
      if (!s.total) return;
      const suma = s.ten.filter((t) => t.k !== SIN_ID).reduce((a, t) => a + t.n, 0), f = s.total - suma;
      const h = de(s, SIN_ID); if (f > 0) pon(s, SIN_ID).n = f; else if (h) h.n = 0;
      limpiar(s);
    }
    function mover(s, l, m) {
      if (!s.total && num(m.participaciones) == null && num(m.pct) != null) { s.total = VIRT; s.porPct = true; }
      if (s.porPct && num(m.pct) != null) m = Object.assign({}, m, { participaciones: null, numeros: [] }); // con porcentajes, manda el porcentaje
      const tipo = nrm(m.tipo), R = rangosDe(m.numeros), n = num(m.participaciones) != null ? num(m.participaciones) : R.length ? cuenta(R) : s.total && num(m.pct) != null ? Math.round(s.total * m.pct / 100) : null;
      const ev = { esc: l.id, nombre: l.nombre, pagina: m.pagina || null }, txt = `${n == null ? '?' : n.toLocaleString('es-ES')} participaciones${R.length ? ' (n.º ' + R.map((r) => r.join('–')).join(' y ') + ')' : ''}`;
      if (!n) { avisar('alto', s, l, 'Movimiento sin cantidad', `Consta un cambio de socios (${m.de || '—'} → ${m.a || '—'}) sin número de participaciones: no se ha aplicado.`, m.pagina); return; }
      if (R.length && cuenta(R) !== n) avisar('medio', s, l, 'La numeración no cuadra con la cantidad', `Dice ${n} participaciones, pero los números suman ${cuenta(R)}.`, m.pagina);
      if (/amplia|aumento|suscri/.test(tipo)) {
        const t = pon(s, quien(m.a, m.a_es_sociedad), m.a); t.n += n; t.r = rangosDe(t.r.concat(R)); t.ev.push(ev); s.total = (s.total || 0) + n; return;
      }
      const reduce = /reduc|amortiz/.test(tipo), kDe = quien(m.de, m.de_es_sociedad), kA = reduce ? null : quien(m.a, m.a_es_sociedad);
      let queda = n;
      const dar = (o, c, rr) => { o.n -= c; if (rr) o.r = resta(o.r, rr); else o.r = []; if (!reduce) { const t = pon(s, kA, m.a); t.n += c; if (rr) t.r = rangosDe(t.r.concat(rr)); if (!t.ev.some((e) => e.esc === ev.esc)) t.ev.push(ev); } queda -= c; };
      if (R.length) for (const [o, x] of s.ten.map((o) => [o, cruce(o.r, R)])) {
        if (!x.length) continue; const c = cuenta(x);
        if (o.k !== kDe) avisar(o.k === kA ? 'medio' : 'alto', s, l, o.k === kA ? 'Falta una transmisión anterior' : 'Vende quien no es el titular según las escrituras', o.k === kA
          ? `${m.de} transmite a ${m.a} ${c.toLocaleString('es-ES')} participaciones que, con lo leído, ya eran de ${m.a}: falta la escritura por la que pasaron a ${m.de}. El resultado final no cambia.`
          : `La escritura dice que transmite ${m.de}, pero las n.º ${x.map((r) => r.join('–')).join(' y ')} son de ${o.nombre} según las escrituras anteriores. Se descuentan de ${o.nombre}; confírmelo con el libro registro de socios.`, m.pagina);
        if (o.k !== kA) dar(o, c, x); else queda -= c;
      }
      if (queda > 0) { const o = de(s, kDe); if (o && !(R.length && o.r.length)) { const c = Math.min(queda, o.n); if (c) dar(o, c, null); } }
      if (queda > 0) {
        const h = de(s, SIN_ID);
        if (h && h.n >= queda) dar(h, queda, null);
        else if (!s.base) { const t = reduce ? null : pon(s, kA, m.a); if (t) { t.n += queda; t.r = rangosDe(t.r.concat(R)); t.ev.push(ev); } }
        else if (!l._entera) avisar('alto', s, l, 'No consta que el vendedor las tuviera', `${m.de} transmite ${txt} y, con lo leído, faltan ${queda.toLocaleString('es-ES')}. Esa parte no se ha aplicado: falta una escritura anterior.`, m.pagina);
      }
      if (reduce) s.total -= n - queda;
      limpiar(s);
    }

    /* Sociedad con alguna lectura sin movimientos: quién consta como socio, por fecha, y su porcentaje solo si consta */
    function anotar(s, l, L, movs) {
      const tipo = nrm(l.tipo), ev = (p) => ({ esc: l.id, nombre: l.nombre, pagina: p || null });
      const est = s.est || (s.est = new Map()), dudar = () => { for (const t of est.values()) t.pct = null; };
      const suma = L.every((x) => num(x.pct) != null) ? L.reduce((a, x) => a + num(x.pct), 0) : null, tot = num(l.participaciones_despues);
      const parte = (x) => (num(x.pct) != null ? r2(num(x.pct)) : tot && num(x.participaciones) != null ? r2(num(x.participaciones) / tot * 100) : null);
      const meter = (nombre, esS, pct, pag) => { const k = quien(nombre, esS); est.set(k, { k, nombre: real(nombre), pct, ev: ev(pag) }); return est.get(k); };
      if (L.length && (/constituc|confirmado|reparto/.test(tipo) || (l.socios_completo !== false && suma != null && Math.abs(suma - 100) <= 1.5))) { est.clear(); for (const x of L) meter(x.nombre, x.es_sociedad, parte(x), x.pagina); return; }
      if (L.length) { dudar(); for (const x of L) meter(x.nombre, x.es_sociedad, parte(x), x.pagina); }
      for (const m of movs) {
        const d = m.de && est.get(quien(m.de, m.de_es_sociedad)), kA = m.a && quien(m.a, m.a_es_sociedad), a = kA && est.get(kA), p = num(m.pct);
        if (/amplia|aumento|suscri|reduc|amortiz/.test(nrm(m.tipo))) dudar();
        else if (p != null && d && d.pct != null && d.pct >= p && (!a || a.pct != null)) { d.pct = r2(d.pct - p); if (!d.pct) est.delete(d.k); if (a) { a.pct = r2(a.pct + p); a.ev = ev(m.pagina); } else if (m.a) meter(m.a, m.a_es_sociedad, p, m.pagina); continue; } else if (d) d.pct = null;
        if (a) { a.pct = null; a.ev = ev(m.pagina); } else if (m.a && !(L.length && est.has(kA))) meter(m.a, m.a_es_sociedad, null, m.pagina);
      }
      if (!L.length && !movs.length && /compraventa|transmis|ampliaci|aumento|reducci|aportaci|donaci|herencia|permuta|fusion|escisi/.test(tipo)) dudar();
    }

    /* Recorrido por fecha */
    for (const l of orden) {
      const s = soc(l.sociedad, l.cif); aReales(s, num(l.participaciones_despues)); const tipo = nrm(l.tipo), soloContraste = /titular/.test(tipo), L = (l.socios_despues || []).filter((x) => x && x.nombre);
      s.docs.push(l.id);
      if (l.denominacion_nueva && nrmSoc(l.denominacion_nueva) !== nrmSoc(s.nombre)) { s.antes.push(s.nombre); s.nombre = l.denominacion_nueva; }
      const adm = (l.administradores || []).filter(Boolean); if (adm.length && !soloContraste) { s.admin = adm.join(', '); if (l.cargo_admin) s.cargo = l.cargo_admin; }
      if (soloContraste) { if (L.some((x) => num(x.pct) != null)) (s.contraste = s.contraste || []).push({ l, L, parcial: true }); continue; }
      const sumaP = L.reduce((a, x) => a + (num(x.pct) || 0), 0), sumaN = L.reduce((a, x) => a + (num(x.participaciones) || 0), 0), tot = num(l.participaciones_despues);
      const entera = L.length && l.socios_completo !== false && (Math.abs(sumaP - 100) <= 1.5 || (tot && sumaN === tot) || /constituc/.test(tipo));
      l._entera = !!entera && !/ampliac/.test(tipo);
      if (s.aprox) {
        const M = (l.movimientos || []).filter(Boolean), suyos = M.filter((m) => !m.sociedad || soc(m.sociedad, m.cif) === s);
        anotar(s, l, L, suyos); if (num(l.nominal)) s.nominal = num(l.nominal); if (num(l.capital_despues)) s.capital = num(l.capital_despues); if (num(l.participaciones_despues)) s.numero = num(l.participaciones_despues);
        for (const m of M) if (!suyos.includes(m)) { const o = soc(m.sociedad, m.cif); if (o.aprox) anotar(o, l, [], [m]); else mover(o, l, m); }
        continue;
      }
      const propios = (l.movimientos || []).filter((m) => m && (!m.sociedad || soc(m.sociedad, m.cif) === s)), ajenos = (l.movimientos || []).filter((m) => m && !propios.includes(m));
      if (/constituc/.test(tipo) && L.length) foto(s, Object.assign({ numerar: true }, l), L);
      else if (propios.length) { if (!s.base && !s.total && tot) s.total = tot; for (const m of propios) mover(s, l, m); if (tot && !s.porPct) s.total = tot; if (!s.base || de(s, SIN_ID)) cuadrar(s);
        // La escritura da además la lista completa de cómo queda: si los movimientos no llevan a ella, manda la lista y se avisa
        if (entera && !/ampliac/.test(tipo)) { const mal = L.some((x) => { const t = de(s, quien(x.nombre, x.es_sociedad)), n = num(x.participaciones); return !t || (n != null ? t.n !== n : Math.abs((pct(s, t) || 0) - x.pct) > 0.5); }) || s.ten.length !== L.length;
          if (mal) { foto(s, l, L); avisar('medio', s, l, 'Falta una escritura intermedia', 'Los movimientos leídos no llevan al reparto que da esta escritura. Se usa el reparto de la escritura.'); } } }
      else if (entera) foto(s, l, L);
      else if (L.length) avisar('alto', s, l, 'Escritura con socios parciales y sin movimientos', `Solo nombra a ${L.map((x) => x.nombre).join(', ')}. No se ha tocado el reparto anterior: hay que volver a leerla para sacar el movimiento.`);
      if (num(l.nominal)) s.nominal = num(l.nominal); if (num(l.capital_despues)) s.capital = num(l.capital_despues);
      for (const m of ajenos) { const o = soc(m.sociedad, m.cif); if (o.aprox) anotar(o, l, [], [m]); else mover(o, l, m); }
    }
    // Las que van por lo que consta se pasan a la misma forma que las demás (en tantos por ciento)
    for (const s of socs) if (s.aprox) {
      s.porPct = true; s.base = true; s.total = 100;
      s.ten = [...(s.est || new Map()).values()].map((t) => ({ k: t.k, nombre: t.nombre, n: t.pct == null ? 1e-6 : t.pct, duda: t.pct == null, r: [], ev: [t.ev] }));
      s.dudosa = !s.ten.length || s.ten.some((t) => t.duda);
    }

    /* Contraste con lo declarado (actas de titular real, actas de junta): avisa, nunca cambia el mapa */
    for (const d of op.declarados || []) { const s = buscaSoc(d.sociedad, d.cif); if (s) (s.contraste = s.contraste || []).push({ l: { id: d.id || null, nombre: d.nombre }, L: d.socios, parcial: false }); }
    const pct = (s, t) => (s.total && !t.duda ? r2(t.n / s.total * 100) : null);

    /* Cabecera: la elegida o la que está en lo alto con más sociedades debajo */
    const idx = (id) => socs.find((s) => s.id === id), padres = (s) => s.ten.filter((t) => t.k.startsWith('S:')).map((t) => idx(t.k.slice(2))).filter(Boolean);
    const bajo = (r) => { const v = new Set([r.id]); let c = true; while (c) { c = false; for (const s of socs) if (!v.has(s.id) && padres(s).some((p) => v.has(p.id))) { v.add(s.id); c = true; } } return v; };
    const elegida = new Set((op.familia || []).map((n) => quien(n)).filter((k) => k.startsWith('P:'))), directo = (s) => s.ten.reduce((a, t) => a + (elegida.has(t.k) && s.total ? t.n / s.total : 0), 0);
    const deFam = elegida.size ? socs.filter((s) => s.ten.some((t) => elegida.has(t.k))) : [], conPers = socs.filter((s) => s.ten.some((t) => t.k.startsWith('P:')));
    const cab = (op.cabecera && buscaSoc(op.cabecera)) || (deFam.length ? deFam : conPers.length ? conPers : socs).slice().sort((a, b) => bajo(b).size - bajo(a).size || directo(b) - directo(a) || padres(a).length - padres(b).length)[0] || null;

    /* Familia: la que diga el usuario o las personas socias de la cabecera. Nadie más es familia por salir en una escritura. */
    const famK = new Set((op.familia && op.familia.length ? op.familia.map((n) => quien(n)) : cab ? cab.ten.map((t) => t.k) : []).filter((k) => k.startsWith('P:')));
    const dentro = cab ? bajo(cab) : new Set(); for (const s of socs) if (s.ten.some((t) => famK.has(t.k))) for (const x of bajo(s)) dentro.add(x);
    const memo = {};
    const famDe = (s, v) => { if (memo[s.id] != null) return memo[s.id]; if (v.includes(s.id) || !s.total) return 0; const x = s.ten.reduce((a, t) => a + t.n / s.total * (famK.has(t.k) ? 1 : t.k.startsWith('S:') && idx(t.k.slice(2)) ? famDe(idx(t.k.slice(2)), v.concat(s.id)) : 0), 0); if (!v.length) memo[s.id] = x; return x; };
    for (const s of socs) for (const c of s.contraste || []) {
      const dif = []; for (const x of c.L) { const k = quien(x.nombre, x.es_sociedad), t = de(s, k), y = t ? pct(s, t) : 0; if (y != null && num(x.pct) != null && Math.abs(y - x.pct) > 1.5) dif.push(`${x.nombre}: declara ${x.pct} % y las escrituras dan ${y} %`); }
      if (dif.length && !(c.parcial && !s.base)) avisar(c.parcial ? 'medio' : 'alto', s, c.l, 'Lo declarado no coincide con las escrituras', dif.join('; ') + '.' + (c.parcial ? ' En un acta de titular real puede ser participación indirecta.' : ''));
    }
    for (const s of socs) if (s.aprox && s.ten.some((t) => t.duda)) avisar('medio', s, null, 'Porcentajes por confirmar', `Consta que está${s.ten.filter((t) => t.duda).length === 1 ? '' : 'n'} ${s.ten.filter((t) => t.duda).map((t) => t.nombre).join(', ')}, pero no con qué porcentaje tras el último cambio.`);
    for (const s of socs) { const h = de(s, SIN_ID); if (h && dentro.has(s.id)) avisar('medio', s, null, 'Reparto incompleto', s.porPct ? `Falta identificar al titular del ${pct(s, h)} %.` : `Falta identificar al titular de ${h.n.toLocaleString('es-ES')} participaciones (${pct(s, h)} %).`); }

    /* Colocación: familia, cabecera y un nivel por cada escalón de propiedad */
    const nivel = {}; const niv = (s, v) => { if (nivel[s.id] != null) return nivel[s.id]; if (v.includes(s.id)) return 1; const P = padres(s).filter((p) => dentro.has(p.id)); return (nivel[s.id] = s === cab ? 1 : Math.max(2, ...P.map((p) => 1 + niv(p, v.concat(s.id))))); };
    const vis = socs.filter((s) => dentro.has(s.id)); vis.forEach((s) => niv(s, []));
    const filas = []; vis.forEach((s) => (filas[nivel[s.id]] = filas[nivel[s.id]] || []).push(s));
    const ancho = Math.max(1000, ...filas.filter(Boolean).map((f) => f.length * 190)), pos = {};
    filas.forEach((f, k) => { if (!f) return; const bar = (s) => { const P = padres(s).filter((p) => pos[p.id]); return P.length ? P.reduce((a, p) => a + pos[p.id].x, 0) / P.length : ancho / 2; }; f.sort((a, b) => bar(a) - bar(b)).forEach((s, i) => { pos[s.id] = { x: Math.round(ancho * (i + 0.5) / f.length), y: 30 + k * 145 }; }); });
    const fam = pers.filter((p) => famK.has('P:' + p.id));
    const sale = (s) => ({ id: s.id, nombre: s.nombre, antes: s.antes, cif: s.cif, capital: s.capital, participaciones: s.porPct ? s.numero || null : s.total, nominal: s.nominal, admin: s.admin, admin_cargo: s.cargo, familia: r2(famDe(s, []) * 100), completa: !!s.base && !s.dudosa && !de(s, SIN_ID), dudosa: !!s.dudosa, escrituras: s.docs, x: pos[s.id] ? pos[s.id].x : null, y: pos[s.id] ? pos[s.id].y : null,
      socios: s.ten.slice().sort((a, b) => (a.k === SIN_ID) - (b.k === SIN_ID) || b.n - a.n).map((t) => { const g = t.k.startsWith('S:') && idx(t.k.slice(2)); return { nombre: g ? g.nombre : t.nombre, part: s.porPct ? null : t.n, pct: pct(s, t), numeros: t.r, tipo: t.k === SIN_ID ? 'sin_papel' : famK.has(t.k) ? 'familia' : g && dentro.has(g.id) ? 'grupo' : 'tercero', ref: g ? g.id : famK.has(t.k) ? t.k.slice(2) : null, ev: t.ev[t.ev.length - 1] || null }; }) });
    const orN = { alto: 0, medio: 1 };
    return { cabecera: cab ? cab.id : null, ancho, sociedades: vis.map(sale), fuera: socs.filter((s) => !dentro.has(s.id)).map(sale),
      personas: fam.map((p, i) => ({ id: p.id, nombre: p.nombre.split(/\s+/)[0], completo: p.nombre, familia: true, x: Math.round((pos[cab.id] || { x: ancho / 2 }).x + (i - (fam.length - 1) / 2) * 110), y: 60 })), avisos: avisos.sort((a, b) => orN[a.nivel] - orN[b.nivel]) };
  }

  const api = { recomponer, mismaPersona, nrmSoc, esSociedad };
  raiz.A360Reconstruir = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
