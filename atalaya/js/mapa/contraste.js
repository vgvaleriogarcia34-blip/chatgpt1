/* Mapa societario · Contraste del mapa con sus documentos (sin IA)
   · fiable(r, dudas): si una lectura puede contar sin que nadie la mire. Devuelve '' o el motivo por el que no.
   · contrastar(sociedades, calculadas, escrituras): pone a cada porcentaje la página de la que sale, rellena un interrogante solo si
     las escrituras lo dicen, y separa lo que no coincide. No cambia ningún porcentaje que ya esté puesto.
   · cobertura(sociedades): cuántos porcentajes hay, cuántos con su documento y cuáles no se saben. */
(function (raiz) {
  const R = () => raiz.A360Reconstruir || (typeof require === 'function' ? require('./reconstruir.js') : null);
  const num = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v), r2 = (v) => Math.round(v * 100) / 100;
  const mismo = (a, b) => { const M = R(); return M.mismaPersona(a, b) || (!!M.nrmSoc(a) && M.nrmSoc(a) === M.nrmSoc(b)); };
  function fiable(r, dudas) {
    const D = new Set((dudas || []).map(Number)), mov = (r && r.movimientos) || [], soc = (r && r.socios_despues) || [], cons = /constituc/i.test((r && r.tipo) || '');
    if (!r) return 'no hay lectura';
    if (r.parcial_paginas) return 'no se ha leído entera';
    if (mov.concat(soc).some((x) => D.has(+x.pagina))) return 'la página de donde sale no se lee bien';
    for (const m of mov) {
      if (num(m.participaciones) == null && num(m.pct) == null) return 'hay un movimiento sin cantidad';
      if (!m.pagina) return 'hay un movimiento sin su página';
      const amp = /ampl|aument/i.test(m.tipo || ''), red = /reduc|amort/i.test(m.tipo || '');
      if ((!m.de && !amp) || (!m.a && !red)) return 'no se sabe quién transmite o quién recibe';
    }
    if (cons && !soc.length) return 'no constan los fundadores';
    if (cons) {
      if (soc.some((x) => num(x.participaciones) == null && num(x.pct) == null)) return 'hay un fundador sin sus participaciones';
      const tot = num(r.participaciones_despues), s = soc.every((x) => num(x.participaciones) != null) ? soc.reduce((a, x) => a + num(x.participaciones), 0) : null, p = soc.every((x) => num(x.pct) != null) ? soc.reduce((a, x) => a + num(x.pct), 0) : null;
      if (tot && s != null && s !== tot) return `los fundadores suman ${s} participaciones y la sociedad tiene ${tot}`;
      if (s == null && p != null && Math.abs(p - 100) > 0.5) return `los porcentajes suman ${r2(p)} %`;
    }
    if (!mov.length && !soc.length && /compraventa|transmis|ampliaci|aumento|donaci/i.test(r.tipo || '')) return 'la escritura cambia a los socios y no se ha encontrado cómo';
    return '';
  }
  const digitos = (p) => (String(p || '').replace(/\./g, '').match(/\d+/) || [''])[0];
  // «esc. 237», «escritura 2186/2025» en la nota de un socio: el documento que lo dice, aunque no conste la página
  function escDeNota(nota, socId, escrituras) {
    for (const m of String(nota || '').matchAll(/\besc(?:ritura)?s?\.? *(?:n\.? ?º? *)?(\d{1,5})(?!\d)/gi)) {
      const L = escrituras.filter((e) => digitos(e.protocolo) === m[1]), x = L.filter((e) => e.soc === socId); const y = x.length ? x : L; if (y.length === 1) return y[0];
    }
    return null;
  }
  function contrastar(sociedades, calculadas, escrituras) {
    const cambios = {}, noCoincide = [];
    for (const c of sociedades) {
      if (c.fuera_grupo) continue;
      const k = calculadas.find((x) => x.id === c.id), firme = !!k && !k.dudosa && !k.manual && !(k.falta || []).length; let toca = false;
      const socios = (c.socios || []).map((s) => {
        const y = k && !k.manual ? (k.socios || []).find((z) => mismo(z.nombre, s.nombre)) : null, a = num(s.pct), b = y ? num(y.pct) : null; let o = s;
        const pon = (v) => { o = Object.assign({}, o, v); toca = true; };
        if (a == null && b != null && firme && y.ev) pon({ pct: b, part: y.part == null ? s.part || null : y.part, ev: y.ev });
        else if (a != null && b != null && Math.abs(a - b) <= 0.06) { if (!s.ev && y.ev) pon({ ev: y.ev }); }
        else if (a != null && b != null && firme) noCoincide.push({ soc: c.id, socio: s.nombre, mapa: a, escrituras: r2(b), ev: y.ev || null });
        if (!o.ev && a != null) { const e = escDeNota(s.nota, c.id, escrituras || []); if (e) pon({ ev: { esc: e.id, nombre: e.nombre } }); }
        return o;
      });
      if (toca) cambios[c.id] = socios;
      if (firme && k.completo) for (const y of k.socios || []) if (num(y.pct) > 0.06 && !(c.socios || []).some((s) => mismo(s.nombre, y.nombre))) noCoincide.push({ soc: c.id, socio: y.nombre, mapa: null, escrituras: r2(num(y.pct)), ev: y.ev || null });
    }
    return { cambios, noCoincide };
  }
  function cobertura(sociedades) {
    const o = { total: 0, conFuente: 0, sinFuente: [], sinSaber: [] };
    for (const c of sociedades) { if (c.fuera_grupo) continue; for (const s of c.socios || []) { o.total++; if (num(s.pct) == null) o.sinSaber.push({ soc: c.id, socio: s.nombre }); else if (s.ev) o.conFuente++; else o.sinFuente.push({ soc: c.id, socio: s.nombre }); } }
    return o;
  }
  const api = { fiable, contrastar, cobertura, escDeNota };
  raiz.A360Contraste = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
