/* Atalaya 360° · Las notas de la empresa (cálculo, sin pantalla)
   Una sola nota mezclaba «faltan papeles» con «va mal». Aquí se separan, y cada una responde a una pregunta:
   · Documental: ¿está la documentación que hace falta? Lo entregado sobre lo necesario; 10 es que está toda. Un papel que falta
     baja esta nota y ninguna otra.
   · Estructura societaria: ¿está protegida la familia? Riesgos y reparto de participaciones del mapa societario.
   · Órgano de gobierno: ¿se decide y se cumple sin depender de una persona? Autonomía, plan de empresa y mesa de trabajo.
   · Estructura operativa: ¿hay equipo y procesos que lo sostengan? Personas, puestos, relevo, tiempos y operaciones.
   · Global: si protege a la familia (la societaria), si tiene liquidez, si es rentable y si puede crecer, por ese orden y con
     ese peso (3, 3, 2 y 1). Con la familia o la liquidez por debajo de 5, la global no pasa de 4,9: lo de arriba sostiene lo
     de abajo. Sin nota de liquidez y de rentabilidad no hay global; si falta la de la familia o la de crecimiento, es provisional.
   No hay comprobaciones nuevas: son las mismas de la nota de cada mundo (js/nota.js), del Rumbo (js/rumbo-core.js) y del mapa
   societario (js/ecosistema-core.js), repartidas por la pregunta que contestan: verde 1, ámbar 0,5 y rojo 0, por su peso.
   En una cuenta en la que se trabaja (o.hechos), lo que calcula el simulador no puntúa: liquidez, rentabilidad y crecimiento salen
   de hechos con documento y de los módulos con datos entregados.
   Una nota pide dato en al menos un tercio de lo que mide: con una comprobación suelta no se da ni un 10 ni un 0.
   A.notas.construir({ mundos, checks, soc, puntosMapa, mapa, esenciales, puntuar }) */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const N = (A.notas = A.notas || {});
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  N.PREGUNTA = {
    documental: ['Documental', '¿Está la documentación que hace falta?'], societaria: ['Estructura societaria', '¿Está protegida la familia?'], gobierno: ['Órgano de gobierno', '¿Se decide y se cumple sin depender de una persona?'],
    operativa: ['Estructura operativa', '¿Hay equipo y procesos que lo sostengan?'], familia: ['Protege a la familia', 'Estructura societaria'], liquidez: ['Liquidez', '¿Puede pagar?'], rentabilidad: ['Rentabilidad', '¿Gana con lo que hace?'], crecimiento: ['Crecimiento', '¿Puede crecer?']
  };
  N.PESO = { familia: 3, liquidez: 3, rentabilidad: 2, crecimiento: 1 };
  const LUGAR = { tesoreria: 'liquidez', cobros: 'liquidez', dinero: 'liquidez', impuestos: 'liquidez', presupuesto: 'rentabilidad', margen: 'rentabilidad', ventas: 'rentabilidad', compras: 'rentabilidad', comercial: 'crecimiento', marketing: 'crecimiento', expansion: 'crecimiento', mercado: 'crecimiento', logistica: 'operativa', lean: 'operativa', tiempos: 'operativa', personas: 'operativa', plan: 'gobierno' };
  // A qué nota va una comprobación. '' = a ninguna (los datos por subir van a la documental, que se cuenta aparte)
  const destino = (x, mundo) => {
    if (!x || x.tipo === 'area' || x.cob || x.doc || /ejemplo/i.test(x.t || '')) return '';
    if (mundo === 'personas') return 'operativa';
    if (mundo === 'mesa') return 'gobierno';
    if (mundo === 'simulador') {
      const t = norm(x.t); if (x.zona === 'humano' || /sistema humano|equipo sin evaluar/.test(t)) return 'operativa';
      if (/veredicto|inversion|retorno|recuperacion|dimension/.test(t) && !/^(en rojo: |en ambar: )?(liquidez|cobertura|endeudamiento)/.test(t)) return 'crecimiento';
      if (/liquidez|cobertura|endeudamiento|deuda|carga financiera|caja|circulante/.test(t)) return 'liquidez';
      if (/rentabilidad|margen|salarial|ebitda/.test(t)) return 'rentabilidad'; return '';
    }
    return mundo === 'estrategia' ? LUGAR[x.zona] || '' : '';
  };
  const V = { ok: 1, warn: 1, stop: 1 };
  const valorar = (k, puntos, puntuar, href) => {
    const con = puntos.filter((x) => V[x.st]), nd = puntos.filter((x) => x.st === 'nd'), w = (l) => l.reduce((a, x) => a + (x.peso || 1), 0);
    const basta = con.length > 0 && w(con) * 3 >= w(puntos), r = basta ? puntuar(con) : null, peor = con.filter((x) => x.st !== 'ok').sort((a, b) => (a.st === b.st ? (b.peso || 1) - (a.peso || 1) : a.st === 'stop' ? -1 : 1));
    return { k, n: N.PREGUNTA[k][0], pregunta: N.PREGUNTA[k][1], href, nota: r ? r.n100 / 10 : null, st: r ? r.st : '', medidas: con.length, total: con.length + nd.length, rojos: con.filter((x) => x.st === 'stop').length, ambar: con.filter((x) => x.st === 'warn').length,
      motivo: r ? '' : con.length ? `solo hay dato en ${con.length} de ${pl(con.length + nd.length, 'comprobación', 'comprobaciones')}` : 'sin datos todavía', peor: peor.slice(0, 3).map((x) => ({ t: x.t, st: x.st, mundo: x.mundo, zona: x.zona })) };
  };

  N.construir = (o) => {
    const P = { societaria: [], gobierno: [], operativa: [], liquidez: [], rentabilidad: [], crecimiento: [] };
    // Un mundo sin datos propios (vacío o con los de ejemplo) no dice nada de esta empresa
    Object.entries(o.mundos || {}).filter(([, w]) => !(w && w.simulado)).forEach(([m, w]) => (w && !(w.nota == null && w.motivo && !w.parcial) && w.puntos || []).forEach((x) => { const d = destino(x, m); if (d) P[d].push(Object.assign({ mundo: m }, x)); }));
    // Hechos con documento: sustituyen a lo que calcula el simulador. Los de la familia ya vienen del mapa (puntosMapa)
    (o.hechos || []).forEach((h) => { if (h.pilar !== 'familia' && V[h.st]) P[h.pilar].push({ st: h.st, peso: h.peso >= 85 ? 3 : h.peso >= 70 ? 2 : 1, t: (h.socN && o.variasSoc ? h.socN + ': ' : '') + h.t, d: h.d, mundo: 'cifras', zona: '' }); });
    // Autonomía: decisiones y método son gobierno; el relevo, estructura operativa. La independencia económica ya está en liquidez y rentabilidad
    (o.checks || []).forEach((c) => { const d = { decisiones: 'gobierno', metodo: 'gobierno', relevo: 'operativa' }[c.pilar]; if (d) P[d].push({ st: c.st, peso: c.peso, t: c.t + (c.v ? `: ${c.v}` : ''), mundo: c.mundo, zona: c.zona }); });
    const mp = o.puntosMapa || null; if (mp) mp.filter((x) => x.zona !== 'docs').forEach((x) => P.societaria.push(Object.assign({ mundo: 'mapa' }, x)));
    const H = { societaria: 'mapa.html', gobierno: 'rumbo.html', operativa: 'personas.html', liquidez: 'estrategia.html#tesoreria', rentabilidad: 'estrategia.html#margen', crecimiento: 'estrategia.html#comercial' }, n = {};
    Object.keys(P).forEach((k) => { n[k] = valorar(k, P[k], o.puntuar, H[k]); });
    // Un punto en rojo con su documento no aprueba: la nota de ese pilar no pasa de 4,9 (como en la foto, donde sale en rojo)
    ['liquidez', 'rentabilidad', 'crecimiento'].forEach((k) => { if (n[k].nota != null && n[k].nota > 4.9 && (o.hechos || []).some((h) => h.pilar === k && h.st === 'stop')) Object.assign(n[k], { nota: 4.9, st: 'stop' }); });
    if (o.mapa === 'fuera') Object.assign(n.societaria, { fuera: true, motivo: 'el mapa societario no entra en su plan' });
    else if (o.mapa === 'cabecera') Object.assign(n.societaria, { fuera: true, motivo: 'se mira en la cabecera del grupo' });
    else if (!mp) n.societaria.motivo = 'no se ha podido leer el mapa societario'; else if (n.societaria.nota == null) n.societaria.motivo = 'el mapa societario está vacío';

    // Documental: áreas esenciales entregadas, sociedades con escrituras y documentos que alguien ha pedido y no han llegado
    const e = o.esenciales || { total: 0, entregadas: 0 }, S = ((o.soc && o.soc.sociedades) || []).filter((s) => s && !s.fuera_grupo && !s.apartado), docu = S.filter((s) => s.documentada).length, F = ((o.soc && o.soc.faltantes) || []).filter((f) => f && f.estado !== 'recibido').length;
    const tot = e.total + S.length + F, hay = e.entregadas + docu, d100 = tot ? Math.round(hay / tot * 100) : null;
    const partes = [e.total ? `${e.entregadas} de ${e.total} áreas esenciales` : '', S.length ? `${docu} de ${pl(S.length, 'sociedad', 'sociedades')} con escrituras` : '', F ? pl(F, 'documento pedido sin recibir', 'documentos pedidos sin recibir') : ''].filter(Boolean);
    n.documental = { k: 'documental', n: N.PREGUNTA.documental[0], pregunta: N.PREGUNTA.documental[1], href: 'estrategia.html#origen', nota: d100 == null ? null : d100 / 10, st: d100 == null ? '' : d100 >= 70 ? 'ok' : d100 >= 50 ? 'warn' : 'stop', hay, tot, detalle: partes.join(' · '), motivo: d100 == null ? 'sin datos todavía' : '', peor: [] };

    n.familia = Object.assign({}, n.societaria, { k: 'familia', n: N.PREGUNTA.familia[0], pregunta: N.PREGUNTA.familia[1] });
    const pil = ['familia', 'liquidez', 'rentabilidad', 'crecimiento'].map((k) => n[k]), con = pil.filter((x) => x.nota != null), base = n.liquidez.nota != null && n.rentabilidad.nota != null;
    let g = null, tope = null;
    if (base) {
      const w = con.reduce((a, x) => a + N.PESO[x.k], 0); g = Math.round(con.reduce((a, x) => a + x.nota * N.PESO[x.k], 0) / w * 10) / 10;
      const cae = ['familia', 'liquidez'].map((k) => n[k]).filter((x) => x.nota != null && x.nota < 5); if (cae.length && g > 4.9) { g = 4.9; tope = cae.map((x) => x.k); }
    }
    const sin = pil.filter((x) => x.nota == null && !x.fuera);
    const faltaB = ['liquidez', 'rentabilidad'].filter((k) => n[k].nota == null);
    return { notas: ['documental', 'societaria', 'gobierno', 'operativa'].map((k) => n[k]), pilares: pil, global: g, st: g == null ? '' : g >= 7 ? 'ok' : g >= 5 ? 'warn' : 'stop', provisional: g != null && sin.length > 0, sin: sin.map((x) => x.k), tope,
      motivo: g == null ? `faltan datos de ${faltaB.join(' y de ')}` : '' };
  };
  // En una frase, para el tablero y la cabecera
  N.frase = (r) => {
    const nom = { familia: 'la protección de la familia', liquidez: 'la liquidez', rentabilidad: 'la rentabilidad', crecimiento: 'el crecimiento' }, L = (l) => l.map((k) => nom[k]).join(' y ');
    if (r.global == null) return `Sin nota global: ${r.motivo}. La documental dice qué falta por entregar.`;
    return `${r.tope ? `No pasa de 4,9 porque ${L(r.tope)} no llega${r.tope.length > 1 ? 'n' : ''} a 5: sin eso, lo demás no se sostiene.` : 'Protección de la familia, liquidez, rentabilidad y crecimiento, por ese orden y peso.'}${r.provisional ? ` Es provisional: falta por valorar ${L(r.sin)}.` : ''}`;
  };
  if (typeof module === 'object' && module && module.exports) module.exports = N;
})();
