/* Mapa societario · Organizar las sociedades (sin pantalla; la pinta mapa.js)
   · parte(soc, pat): qué parte tiene la patrimonial en cada sociedad, sumando lo directo y lo que tiene a través de otras.
     null: falta algún porcentaje en el camino (no se suma a medias); 0: no cuelga de ella. parte(soc, pat, true): lo mínimo que consta.
   · colocar(soc, pat, partes, ops): sitio de cada caja, la patrimonial arriba y las demás de más a menos, de izquierda a derecha.
   · faltan({ soc, apartadas, registro, esc }): sociedades que se nombran en algún sitio y no están dibujadas. */
(function (raiz) {
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, ' ').replace(/[.,]/g, '').replace(/\b(sociedad limitada|sociedad anonima|slu|sl|sau|sa|unipersonal)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const esSociedad = (t) => /(,?\s+S\.?\s?[LA]\.?\s?(U|P)?\.?\s*$)|sociedad (limitada|anonima|anónima)/i.test(String(t || '').replace(/\(.*?\)/g, '').trim());
  function parte(soc, pat, minimo) {
    const S = Object.fromEntries((soc || []).map((s) => [s.id, s]));
    const de = (id, v) => {
      if (id === pat) return 100; if (v.has(id)) return 0; const w = new Set(v).add(id), L = (S[id] && S[id].socios) || []; let t = 0, duda = false;
      for (const x of L) { if (!x || !x.ref || !S[x.ref]) continue; const a = de(x.ref, w); if (a === 0) continue; if (a == null || typeof x.pct !== 'number') { if (!minimo) duda = true; continue; } t += a * x.pct / 100; }
      return duda ? null : t;
    };
    const out = {}; (soc || []).forEach((s) => { const p = S[pat] ? de(s.id, new Set()) : null; out[s.id] = p == null ? null : Math.min(100, Math.round(p * 100) / 100); }); return out;
  }
  // De más a menos; de las que falta algún porcentaje cuenta lo que consta, y van antes que las que no cuelgan de ella
  const orden = (soc, pat, p) => { const min = parte(soc, pat, true), v = (c) => (c.id === pat ? 1e6 : p[c.id] == null ? Math.max(0.0001, min[c.id] || 0) : p[c.id]); return (soc || []).slice().sort((a, b) => { return v(b) - v(a) || String(a.corto || a.nombre).localeCompare(String(b.corto || b.nombre), 'es'); }); };
  function colocar(soc, pat, p, o) {
    o = o || {}; const porFila = o.porFila || 5, ancho = o.ancho || 1000, y0 = o.y0 || 195, L = orden(soc, pat, p), out = {}, cab = L[0] && L[0].id === pat ? L.shift() : null;
    if (cab) out[cab.id] = { x: Math.round(o.cx || ancho / 2), y: y0 };
    for (let i = 0; i < L.length; i += porFila) { const F = L.slice(i, i + porFila); F.forEach((c, n) => { out[c.id] = { x: Math.round(ancho * (n + 0.5) / porFila), y: y0 + (cab ? 145 : 0) + Math.floor(i / porFila) * 135 }; }); }
    return out;
  }
  function faltan(d) {
    const dib = (d.soc || []).filter((c) => !c.fuera_grupo), ya = new Set((d.soc || []).concat(d.apartadas || []).flatMap((c) => [nrm(c.nombre), nrm(c.corto)]).filter(Boolean)), nom = new Map();
    // Alguien la nombra como socia y no tiene caja
    dib.forEach((c) => (c.socios || []).forEach((s) => { const k = nrm(s.nombre); if (!k || s.ref || ya.has(k) || !(s.tipo === 'grupo' || esSociedad(s.nombre))) return; const x = nom.get(k) || { nombre: s.nombre, en: [] }; x.en.push(c.corto || c.nombre); nom.set(k, x); }));
    const ids = new Set((d.soc || []).map((c) => c.id)), reg = (d.registro || []).filter((e) => !(e.mapaSoc && ids.has(e.mapaSoc)) && ![e.sociedadNombre, e.nombre].some((t) => t && ya.has(nrm(t))));
    const regN = new Set((d.registro || []).flatMap((e) => [nrm(e.nombre), nrm(e.sociedadNombre)]).filter(Boolean)), regI = new Set((d.registro || []).map((e) => e.mapaSoc).filter(Boolean));
    return { nombradas: [...nom.values()], registro: reg.map((e) => ({ id: e.id, nombre: e.sociedadNombre || e.nombre })), fuera: (d.soc || []).filter((c) => c.fuera_grupo), quitadas: d.apartadas || [],
      sinAlta: (d.registro || []).length ? dib.filter((c) => !regI.has(c.id) && !regN.has(nrm(c.nombre)) && !regN.has(nrm(c.corto))) : [] };
  }
  const X = { parte, orden, colocar, faltan, nrm }; raiz.A360Organizar = X;
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
