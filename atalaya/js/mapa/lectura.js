/* Atalaya 360° · Mapa societario · unión de las partes de una lectura con IA y cupos de trabajo a la vez
 *
 * Sin dependencias del navegador: lo usa js/mapa/mapa.js (window.A360Lectura) y las pruebas en Node.
 *
 * Una escritura larga se lee por partes A LA VEZ: cada parte es una lectura independiente de sus páginas (con sus números de
 * página reales) y el código une los resultados en el orden de las páginas, siempre igual sea cual sea el orden en que
 * lleguen:
 *  · Datos de la escritura en sí (sociedad, CIF, domicilio, registro, nominal, tipo, fecha, protocolo, notario): los da el
 *    encabezamiento. Manda la primera parte que los trae; las siguientes solo rellenan lo que falte (un anexo que cita otra
 *    escritura no cambia la fecha ni el protocolo).
 *  · Socios: la lista de la última parte que da la lista completa manda; una lista parcial («socios_completo»: false) se une
 *    por nombre. Los «movimientos» (transmisiones, ampliaciones, reducciones) de una parte sin lista completa se aplican a la
 *    lista que haya hasta ahí; si no se pueden calcular, quedan como un hallazgo «revisar» con su página para comprobarlo.
 *  · Lo que deja la escritura al final (administración, capital, participaciones): manda la última parte que lo trae.
 *  · Hallazgos: se suman sin repetir (por título y página, o por la misma cita). Resumen: los de cada parte, sin repetir.
 * El resultado conserva además «movimientos» (todos, sin repetir) y «socios_completo»: con ellos se recompone el mapa
 * (js/mapa/reconstruir.js).
 */
(function (raiz) {
  'use strict';
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const nrmSoc = (t) => nrm(t).replace(/\b(s l u|s l|sl|slu|s a u|s a|sa|sau|sociedad limitada|sociedad anonima|unipersonal|ejemplo)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const vacio = (v) => v == null || v === '' || (Array.isArray(v) && !v.filter((x) => x != null && x !== '').length);
  const CABECERA = ['sociedad', 'cif', 'domicilio', 'registro', 'nominal', 'tipo', 'fecha', 'protocolo', 'notario'];
  const AYUDA = ['socios_completo', 'movimientos'];
  const claveSoc = (n) => nrmSoc(n) || nrm(n);
  const r2 = (x) => Math.round(x * 100) / 100;

  // Socios sin repetir (mismo nombre escrito de otra forma): los datos que faltan se completan con la repetición
  function sociosUnicos(L) {
    if (!Array.isArray(L)) return L;
    const m = new Map();
    for (const x of L) {
      if (!x || !x.nombre) continue;
      const k = claveSoc(x.nombre), y = m.get(k);
      if (!y) { m.set(k, Object.assign({}, x)); continue; }
      for (const [c, v] of Object.entries(x)) if (c !== 'nombre' && !vacio(v)) y[c] = v;
    }
    return [...m.values()];
  }
  // Une una lista parcial de socios con la que hay (por nombre)
  function unirSocios(base, parcial) {
    const out = (base || []).map((x) => Object.assign({}, x));
    for (const x of sociosUnicos(parcial) || []) {
      const y = out.find((s) => claveSoc(s.nombre) === claveSoc(x.nombre));
      if (!y) out.push(Object.assign({}, x)); else for (const [c, v] of Object.entries(x)) if (c !== 'nombre' && !vacio(v)) y[c] = v;
    }
    return out;
  }
  /* Aplica un movimiento a la lista de socios. Con participaciones de todos los socios y del movimiento, por participaciones
     (y se recalculan los porcentajes); si no, una transmisión con porcentaje mueve ese porcentaje. Devuelve la lista nueva o
     null si no se puede calcular con lo que hay. */
  function aplicarMovimiento(socios, mv) {
    if (!Array.isArray(socios) || !socios.length || !mv) return null;
    const tipo = nrm(mv.tipo), L = socios.map((x) => Object.assign({}, x));
    const busca = (n) => (n ? L.find((s) => claveSoc(s.nombre) === claveSoc(n)) : null);
    const de = busca(mv.de);
    let a = busca(mv.a);
    if (mv.a && !a) { a = { nombre: mv.a, participaciones: 0, pct: 0, pagina: mv.pagina || null }; L.push(a); }
    const n = mv.participaciones != null && isFinite(+mv.participaciones) ? +mv.participaciones : null;
    const conPart = n != null && L.every((s) => s === a && !s.participaciones ? true : s.participaciones != null && isFinite(+s.participaciones));
    if (conPart) {
      if (/reduc|amortiz/.test(tipo)) { if (!de) return null; de.participaciones = +de.participaciones - n; }
      else if (/amplia|aumento|suscri/.test(tipo) && !mv.de) { if (!a) return null; a.participaciones = (+a.participaciones || 0) + n; }
      else { if (!de || !a || +de.participaciones < n) return null; de.participaciones = +de.participaciones - n; a.participaciones = (+a.participaciones || 0) + n; }
      const tot = L.reduce((s, x) => s + (+x.participaciones || 0), 0);
      if (!tot) return null;
      L.forEach((x) => { x.pct = r2((+x.participaciones || 0) / tot * 100); if (mv.pagina && (x === a || x === de)) x.pagina = mv.pagina; });
      return L.filter((x) => +x.participaciones > 0);
    }
    const p = mv.pct != null && isFinite(+mv.pct) ? +mv.pct : null;
    if (p != null && de && a && !/amplia|aumento|suscri|reduc|amortiz/.test(tipo) && de.pct != null && +de.pct >= p) {
      de.pct = r2(+de.pct - p); a.pct = r2((+a.pct || 0) + p);
      if (de.participaciones != null || a.participaciones != null) { delete de.participaciones; delete a.participaciones; }
      if (mv.pagina) { de.pagina = mv.pagina; a.pagina = mv.pagina; }
      return L.filter((x) => +x.pct > 0);
    }
    return null;
  }
  function textoMovimiento(mv) {
    const t = String(mv.tipo || 'movimiento de participaciones');
    return `${t.charAt(0).toUpperCase() + t.slice(1)}${mv.de ? ' de ' + mv.de : ''}${mv.a ? ' a ' + mv.a : ''}${mv.participaciones != null ? ` (${mv.participaciones} participaciones)` : mv.pct != null ? ` (${mv.pct} %)` : ''}`;
  }

  /* Une las partes leídas (lista en el orden de las páginas; una parte sin leer, null) en una propuesta. N: páginas del
     documento (las páginas fuera de 1..N se quitan). */
  function fusionarPartes(partes, N) {
    const lista = (partes || []).filter((r) => r && typeof r === 'object' && !Array.isArray(r));
    if (!lista.length) return null;
    const out = {}, riesgos = [], ya = new Set(), resumenes = [], porRevisar = [];
    let socios = null;
    for (const r of lista) {
      for (const [k, v] of Object.entries(r)) {
        if (k === 'riesgos' || k === 'socios_despues' || k === 'resumen' || AYUDA.includes(k) || vacio(v)) continue;
        if (CABECERA.includes(k) && !vacio(out[k])) continue;
        out[k] = v;
      }
      const L = Array.isArray(r.socios_despues) ? r.socios_despues.filter((x) => x && x.nombre) : [];
      // Una lista que se da por completa pero cuyos porcentajes no suman 100 (le faltan socios) se une como parcial
      const suma = L.every((x) => x.pct != null && isFinite(+x.pct)) ? L.reduce((a, x) => a + +x.pct, 0) : null;
      const completa = L.length && r.socios_completo !== false && (suma == null || !socios || Math.abs(suma - 100) <= 1.5);
      if (completa) socios = sociosUnicos(L);
      else if (L.length) socios = unirSocios(socios, L);
      if (!completa && Array.isArray(r.movimientos)) {
        // Los movimientos de alguien que ya sale en la lista parcial de esta parte ya están en esa lista: no se aplican dos veces
        const enLista = new Set(L.map((x) => claveSoc(x.nombre)));
        for (const mv of r.movimientos) {
          if (!mv || (!mv.de && !mv.a)) continue;
          if ((mv.a && enLista.has(claveSoc(mv.a))) || (mv.de && enLista.has(claveSoc(mv.de)))) continue;
          const nuevo = aplicarMovimiento(socios, mv);
          if (nuevo) socios = nuevo; else porRevisar.push(mv);
        }
      }
      for (const x of r.riesgos || []) {
        if (!x || !x.titulo) continue;
        const k1 = 't' + nrm(x.titulo) + '|' + (+x.pagina || ''), c = nrm(x.cita), k2 = c.length > 12 ? 'c' + c : null;
        if (ya.has(k1) || (k2 && ya.has(k2))) continue;
        ya.add(k1); if (k2) ya.add(k2); riesgos.push(x);
      }
      const rs = String(r.resumen || '').trim();
      if (rs && !resumenes.some((x) => nrm(x) === nrm(rs))) resumenes.push(rs);
    }
    for (const mv of porRevisar) {
      riesgos.push({ titulo: 'Cambio de socios por comprobar', que: `${textoMovimiento(mv)}. No se ha podido calcular el reparto final de socios con lo leído: compruébelo en la escritura.`, clase: 'revisar', libro: null, articulo: null, registro_rechazaria: false, pagina: mv.pagina || null, cita: '', caja: null, nivel: 'ambar', tema: 'transmision', area: '' });
    }
    const movs = new Map();
    for (const r of lista) for (const m of Array.isArray(r.movimientos) ? r.movimientos : []) {
      if (!m || (!m.de && !m.a)) continue;
      const k = [claveSoc(m.sociedad), nrm(m.tipo), claveSoc(m.de), claveSoc(m.a), m.participaciones, m.participaciones == null ? m.pct : '', JSON.stringify(m.numeros || [])].join('|');
      if (!movs.has(k)) movs.set(k, m);
    }
    if (movs.size) out.movimientos = [...movs.values()];
    if (socios) out.socios_completo = lista.some((r) => (r.socios_despues || []).length && r.socios_completo !== false);
    if (socios) out.socios_despues = socios;
    else if (lista.some((r) => Array.isArray(r.socios_despues))) out.socios_despues = [];
    if (riesgos.length || lista.some((r) => Array.isArray(r.riesgos))) out.riesgos = riesgos;
    if (resumenes.length) out.resumen = resumenes.join(' ');
    // Páginas que no existen en el documento: fuera
    const ok = (v) => v == null || v === '' || (+v >= 1 && (!N || +v <= N));
    (out.riesgos || []).forEach((x) => { if (x && !ok(x.pagina)) x.pagina = null; });
    (out.socios_despues || []).forEach((x) => { if (x && !ok(x.pagina)) x.pagina = null; });
    if (!ok(out.pagina_administradores)) out.pagina_administradores = null;
    return out;
  }

  /* Lectura a medias guardada: { v: 2, total, partes, res: { <parte>: propuesta }, mal: { <parte>: motivo } }. Una guardada
     con la forma anterior ({ total, partes, hechas, hasta, r }: las partes 1..hechas leídas de seguido, unidas en r) se
     convierte: su r cuenta como lo leído de esas partes. Solo vale si es del mismo documento con las mismas partes. */
  function parcialNormal(q, total, partes) {
    if (!q || typeof q !== 'object' || q.total !== total || q.partes !== partes) return { v: 2, total, partes, res: {}, mal: {} };
    if (q.v === 2) return { v: 2, total, partes, res: Object.assign({}, q.res || {}), mal: Object.assign({}, q.mal || {}), sin: (q.sin || []).slice() };
    const res = {};
    if (q.r && q.hechas > 0 && q.hechas < partes) { for (let k = 0; k < q.hechas - 1; k++) res[k] = {}; res[q.hechas - 1] = q.r; }
    return { v: 2, total, partes, res, mal: {} };
  }
  const partesHechas = (q) => (q && q.res ? Object.keys(q.res).length : 0);

  // Cupo de trabajos a la vez: tomar() espera turno (por orden de llegada) y devuelve la función que lo suelta
  function cupo(n) {
    let libres = Math.max(1, n | 0), tope = libres;
    const cola = [];
    const soltar = () => { if (libres < 0) { libres++; return; } const sig = cola.shift(); if (sig) sig(); else libres++; };
    return {
      // Baja el tope (la IA va saturada): lo que ya está dentro termina; no entra nadie más hasta estar por debajo
      limitar(m) { m = Math.max(1, m | 0); if (m < tope) { libres -= tope - m; tope = m; } },
      get tope() { return tope; },
      tomar() { if (libres > 0) { libres--; return Promise.resolve(unaVez(soltar)); } return new Promise((r) => cola.push(() => r(unaVez(soltar)))); },
      get libres() { return libres; }, get esperando() { return cola.length; }
    };
  }
  function unaVez(f) { let hecho = false; return () => { if (!hecho) { hecho = true; f(); } }; }

  // Rangos de páginas en palabras: «1–20, 21–40 y 41–45»
  function rangos(L) { const t = L.map((x) => (x.desde === x.hasta ? String(x.desde) : `${x.desde}–${x.hasta}`)); return t.length > 1 ? t.slice(0, -1).join(', ') + ' y ' + t[t.length - 1] : t[0] || ''; }

  const api = { fusionarPartes, sociosUnicos, aplicarMovimiento, parcialNormal, partesHechas, cupo, rangos, CABECERA };
  raiz.A360Lectura = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
