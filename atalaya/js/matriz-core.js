/* Atalaya 360° · Rumbo · matriz de la empresa (cálculo, sin pantalla)
   Cruza cada carpeta con lo que sostiene: cómo está hoy, hacia dónde va y a qué partes de la empresa arrastra. Parte del mapa
   del ecosistema (js/ecosistema-core.js): las mismas notas, sin otro criterio.
   · Hoy: la nota de la carpeta. Lo que no tiene nota no entra en la matriz (se cuenta aparte): no se supone que esté mal.
   · Hacia dónde va: con fotos de tres semanas se dice si mejora o empeora; con tres fotos comparables en ocho semanas, la nota
     prevista a tres meses con su margen (la misma previsión del Rumbo, R.inercia). Antes, «faltan semanas».
   · Arrastra a: ENLACES es la lista de qué carpeta depende de cuál y por qué. Es una regla de gestión escrita aquí, igual para
     todas las empresas; no es una correlación calculada con sus datos, y en pantalla se dice.
   · Se está formando: una carpeta que hoy no está en rojo pero depende de una que sí lo está, o que va a peor.
   A.matriz.construir({ arbol, serie, hoy, ver, inercia }) */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const Z = (A.matriz = A.matriz || {});
  // Las cinco columnas: lo que una carpeta en mal estado acaba tocando
  Z.CAMPOS = [['caja', 'Caja'], ['margen', 'Margen'], ['equipo', 'Equipo y gestión'], ['crecer', 'Crecimiento'], ['familia', 'Patrimonio']];
  const CAMPO = {
    caja: ['est.tesoreria', 'est.cobros', 'est.dinero', 'est.impuestos', 'est.presupuesto', 'sim.riesgos', 'sim.puente', 'iv.fin'],
    margen: ['est.margen', 'est.ventas', 'est.compras', 'est.logistica', 'est.lean', 'iv.com', 'iv.ope'],
    equipo: ['est.personas', 'est.tiempos', 'est.plan', 'sim.humano', 'iv.gob', 'iv.per', 'iv.inf', 'iv.tie'],
    crecer: ['est.comercial', 'est.marketing', 'est.expansion', 'est.mercado', 'sim.inversion'],
    familia: ['est.valoracion', 'iv.leg']
  };
  const campoDe = (cl) => Object.keys(CAMPO).find((k) => CAMPO[k].includes(cl)) || (/^(per|mesa)\./.test(cl) ? 'equipo' : /^mapa\./.test(cl) ? 'familia' : null);
  // [de, a, por qué]: si «de» está mal, «a» lo nota
  Z.ENLACES = [
    ['sim.historia', 'sim.empresa', 'las cifras de hoy salen de las cuentas'],
    ['sim.historia', 'est.valoracion', 'el valor se calcula con las cuentas'],
    ['sim.empresa', 'sim.riesgos', 'los semáforos se calculan con las cifras de hoy'],
    ['sim.riesgos', 'sim.inversion', 'sin caja que la sostenga, la inversión no cabe'],
    ['sim.inversion', 'est.tesoreria', 'sus cuotas salen de la caja'],
    ['sim.humano', 'sim.inversion', 'un equipo sin preparar no absorbe el crecimiento'],
    ['est.origen', 'est.tablero', 'los indicadores valen lo que valen sus datos'],
    ['est.cobros', 'est.tesoreria', 'lo que se cobra tarde no está en la caja'],
    ['est.dinero', 'est.tesoreria', 'el beneficio que no llega a caja falta para pagar'],
    ['est.impuestos', 'est.tesoreria', 'un impuesto sin prever vacía la caja de golpe'],
    ['est.presupuesto', 'est.tesoreria', 'sin presupuesto no se ve venir el mes flojo'],
    ['est.tesoreria', 'sim.riesgos', 'la caja corta pone en rojo la liquidez'],
    ['est.tesoreria', 'est.expansion', 'no se crece con la caja en rojo'],
    ['est.ventas', 'est.cobros', 'depender de pocos clientes concentra el riesgo de impago'],
    ['est.ventas', 'est.margen', 'los clientes que no dejan margen lo bajan'],
    ['est.margen', 'est.dinero', 'sin margen no hay dinero que llegue a la caja'],
    ['est.margen', 'est.valoracion', 'menos beneficio, menos valor'],
    ['est.compras', 'est.margen', 'comprar caro se come el margen'],
    ['est.logistica', 'est.margen', 'mover y guardar caro se come el margen'],
    ['est.lean', 'est.margen', 'el desperdicio es coste'],
    ['est.tiempos', 'est.lean', 'sin saber en qué se va el tiempo no se quita el desperdicio'],
    ['est.personas', 'est.lean', 'la rotación y el absentismo frenan los procesos'],
    ['est.marketing', 'est.comercial', 'sin contactos no hay ventas en camino'],
    ['est.comercial', 'est.tesoreria', 'las ventas que no entran hoy son caja que falta mañana'],
    ['est.mercado', 'est.expansion', 'crecer sin mirar el mercado es apostar'],
    ['est.plan', 'mesa.metas', 'sin plan, las metas no llevan a ningún sitio'],
    ['per.personas', 'per.disc', 'sin plantilla dada de alta no hay perfiles'],
    ['per.disc', 'per.equipos', 'sin perfiles no se sabe si un equipo está equilibrado'],
    ['per.puestos', 'est.lean', 'sin puestos definidos el trabajo se repite o se cae'],
    ['per.equipos', 'est.lean', 'un equipo descompensado trabaja peor'],
    ['per.lid-estilo', 'per.lid-mapa', 'sin conocer el estilo de quien dirige no se delega bien'],
    ['per.lid-mapa', 'mesa.hoy', 'lo que no se delega acaba en la agenda del empresario'],
    ['mesa.bandeja', 'mesa.hoy', 'lo que no tiene fecha se acumula'],
    ['mesa.agenda', 'mesa.metas', 'sin tiempo reservado las metas no avanzan'],
    ['mesa.prioridades', 'mesa.metas', 'el tiempo se va en lo que no da resultado'],
    ['mesa.hoy', 'mesa.metas', 'las tareas atrasadas retrasan las metas'],
    ['mesa.metas', 'est.plan', 'si las metas no se cumplen, el plan se queda en papel'],
    ['mapa.docs', 'mapa.riesgos', 'lo que no está documentado no se puede defender'],
    ['mapa.mapa', 'mapa.riesgos', 'sin saber quién tiene qué no se protege el control'],
    ['mapa.riesgos', 'est.valoracion', 'un riesgo societario baja el precio de la empresa']
  ];
  const SEV = { stop: 2, warn: 1, ok: 0 };
  Z.construir = (o) => {
    const todas = o.arbol.mundos.flatMap((w) => w.areas.flatMap((a) => a.modulos.map((x) => Object.assign({ mundo: w.k, mundoN: w.n, areaN: a.n }, x)))), por = new Map(todas.map((x) => [x.clave, x]));
    const serie = (o.serie || []).filter((s) => !o.ver || !s.v || s.v === o.ver), sale = (cl) => Z.ENLACES.filter((e) => e[0] === cl && por.has(e[1])), llega = (cl) => Z.ENLACES.filter((e) => e[1] === cl && por.has(e[0]));
    // Hasta tres pasos, sin volver sobre lo ya visto
    const alcance = (cl) => { const v = new Map([[cl, 0]]); let cola = [cl]; for (let n = 1; n <= 3 && cola.length; n++) { const s = []; cola.forEach((c) => sale(c).forEach((e) => { if (!v.has(e[1])) { v.set(e[1], n); s.push(e[1]); } })); cola = s; } v.delete(cl); return v; };
    const futuro = (x) => {
      const l = serie.filter((s) => s.m && s.m[x.clave] != null).map((s) => ({ f: s.f, a: s.m[x.clave], va: 'm', ve: 'm' }));
      const p = o.inercia && x.nota != null ? o.inercia(l, 'a', o.hoy) : null;
      if (p && p.ok) { const q = p.en(Math.min(90, p.max)), y = Math.round(q.y), d = y - x.nota; return { tipo: 'prevision', st: d <= -5 ? 'baja' : d >= 5 ? 'sube' : 'igual', y, min: Math.round(q.min), max: Math.round(q.max), f: q.f }; } // a tres meses
      return x.tendencia ? { tipo: 'tendencia', st: x.tendencia.st, antes: x.tendencia.antes, f: x.tendencia.f } : { tipo: 'nada', st: '' };
    };
    const filas = todas.filter((x) => x.st).map((x) => {
      const al = alcance(x.clave), propio = campoDe(x.clave), campos = {}; if (propio) campos[propio] = 'propio';
      const destinos = [...al.keys()].map((k) => por.get(k)); destinos.forEach((d) => { const c = campoDe(d.clave); if (c && !campos[c]) campos[c] = 'arrastra'; });
      const directos = sale(x.clave).map((e) => ({ c: por.get(e[1]), por: e[2] })), causas = llega(x.clave).map((e) => ({ c: por.get(e[0]), por: e[2] })).filter((e) => e.c.st === 'stop' || e.c.st === 'warn'), va = futuro(x);
      return Object.assign({}, x, { campos, directos, causas, alcance: al.size, va, orden: SEV[x.st] * 10 + (SEV[x.st] ? Math.min(al.size, 9) : 0) + (va.st === 'baja' ? 6 : 0) });
    }).sort((a, b) => b.orden - a.orden || Object.keys(b.campos).length - Object.keys(a.campos).length || (a.nota == null ? 50 : a.nota) - (b.nota == null ? 50 : b.nota));
    // Lo que hoy no está en rojo y puede acabar estándolo
    const formando = filas.filter((f) => f.st !== 'stop').map((f) => ({ f, por: f.causas.filter((c) => c.c.st === 'stop'), baja: f.va.st === 'baja' })).filter((x) => x.por.length || x.baja).sort((a, b) => (b.baja - a.baja) || b.por.length - a.por.length || (a.f.nota || 0) - (b.f.nota || 0));
    /* Por dónde empezar: la misma regla que las prioridades del tablero (js/prioridad.js). Primero la caja, después el margen y
       luego lo demás; dentro de cada parte, la que más arrastra. Una carpeta en rojo que no arrastra a nada no abre la matriz */
    const TURNO = { caja: 0, margen: 1, familia: 2, equipo: 3, crecer: 4 }, turno = (f) => { const t = TURNO[campoDe(f.clave)]; return t == null ? 5 : t; };
    const pend = filas.filter((f) => f.st !== 'ok'), raiz = pend.filter((f) => f.st === 'stop' && f.alcance).sort((a, b) => turno(a) - turno(b) || b.alcance - a.alcance || (a.nota || 0) - (b.nota || 0))[0] || null;
    if (raiz) [filas, pend].forEach((l) => { l.splice(l.indexOf(raiz), 1); l.unshift(raiz); });
    // Carpetas esenciales sin documento: no están en rojo, no se sabe. Primero las de la caja y las que más partes tocan
    const faltan = todas.filter((x) => !x.st && x.falta).map((x) => ({ clave: x.clave, n: x.n, href: x.href, falta: x.falta, campo: campoDe(x.clave), alcance: alcance(x.clave).size })).sort((a, b) => turno(a) - turno(b) || b.alcance - a.alcance);
    return { faltan, filas, pend, formando, raiz, regla: raiz ? campoDe(raiz.clave) : null, sinNota: todas.length - filas.length, campos: Z.CAMPOS.map(([k, n]) => ({ k, n, mal: pend.filter((f) => f.st === 'stop' && f.campos[k]).length })), conPrevision: filas.some((f) => f.va.tipo === 'prevision'), conTendencia: filas.some((f) => f.va.tipo !== 'nada') };
  };
  if (typeof module === 'object' && module && module.exports) module.exports = Z;
})();
