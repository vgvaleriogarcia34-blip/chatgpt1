/* Atalaya 360° · Futuros · motor (sin pantalla y sin IA; también desde Node: pruebas/futuros.test.mjs)
   Lleva la foto de cada sociedad a tres años en cinco escenarios. Primer mundo: el dinero.
   · La FOTO sale de documentos: el último cierre y lo que cambió de un cierre a otro (js/conjunto-core.js). El dinero de hoy puede
     declararlo una persona, con su nombre y su fecha.
   · Lo que se mueve es HIPÓTESIS (ESCENARIOS y VARIABLES): se ve, se cambia y nunca se guarda con los datos de la empresa.
   · «Si nada cambia» repite el patrón: cada año entra y sale lo mismo que en los últimos cierres (la media de los dos últimos cambios).
   · Sin lo imprescindible (dos cierres seguidos, ventas, beneficio del negocio, personal y otros gastos) una sociedad NO se simula: se dice qué falta.
   · Las cuentas no dicen en qué día vence cada deuda: los pagos se reparten por igual en el año, así que el mes es aproximado.
   · Impuesto de sociedades: el que dan las cuentas y, si cambia el resultado, el tipo general sobre lo que cambia, pagado en julio del
     año siguiente. No tiene en cuenta pérdidas de otros años. A validar con la asesoría.
   VUCA: volátil, sube y baja el dinero dentro del año · incierto, abre la franja · complejo, una caída de ventas retrasa cobros y cierra
   financiación · ambiguo, abre la franja según lo que no se sabe de la empresa.
   A.futuros: base(sociedad) · simular(b, h, vuca) · conjunto(bases, h, vuca, desconocido) · causas(bases, h, vuca) */
(function (raiz) {
  const J = raiz.Atalaya && raiz.Atalaya.conjunto ? raiz.Atalaya.conjunto : typeof require === 'function' ? require('./conjunto-core.js') : null;
  const N = 36, TIPO = 25, lim = (x, a, b) => Math.max(a, Math.min(b, x));
  /* [clave, nombre, grupo, mín, máx, paso, unidad, neutro, qué hace] */
  const VARIABLES = [
    ['demanda', 'Ventas', 'entorno', -60, 60, 1, '%', 0, 'Se vende más o menos que hoy.'],
    ['precio', 'Precios de venta', 'entorno', -20, 20, 1, '%', 0, 'Lo mismo vendido, a otro precio.'],
    ['costes', 'Costes de compra y gastos', 'entorno', -10, 25, 1, '%', 0, 'Lo que cuesta comprar y mantener la empresa.'],
    ['interes', 'Tipos de interés', 'entorno', -3, 8, 0.25, 'puntos', 0, 'Sobre toda la deuda que dan las cuentas, tenga hoy interés o no.'],
    ['cobro', 'Días de cobro', 'flujo', -60, 120, 5, 'días', 0, 'Los clientes pagan antes o más tarde.'],
    ['compras', 'Compras e inversión', 'flujo', 0, 200, 5, '% de lo de siempre', 100, 'Inmuebles, existencias y activos que se siguen comprando.'],
    ['financiacion', 'Dinero nuevo de bancos e inversores', 'recursos', 0, 200, 5, '% de lo de siempre', 100, 'Cuánto sigue entrando frente a los últimos años.'],
    ['noRenueva', 'Deuda a corto que no se renueva', 'recursos', 0, 100, 5, '%', 0, 'Lo que hay que devolver en los próximos doce meses.'],
    ['personal', 'Coste de personal', 'normas', -10, 25, 1, '%', 0, 'Subidas por convenio, jornada o cotizaciones.'],
    ['tipo', 'Impuesto de sociedades', 'normas', -5, 10, 1, 'puntos', 0, 'Sobre el tipo general del 25 %.']
  ].map(([k, n, g, min, max, paso, u, neutro, d]) => ({ k, n, g, min, max, paso, u, neutro, d }));
  const GRUPOS = [['entorno', 'Entorno'], ['flujo', 'Flujo'], ['recursos', 'Recursos'], ['normas', 'Normas']];
  const NEUTRO = Object.fromEntries(VARIABLES.map((v) => [v.k, v.neutro]));
  const e = (k, n, d, h) => ({ k, n, d, h: Object.assign({}, NEUTRO, h) });
  const ESCENARIOS = [
    e('muyfav', 'Muy favorable', 'Se vende más y más caro, se cobra antes y el dinero es barato.', { demanda: 15, precio: 3, costes: 2, interes: -0.5, cobro: -10 }),
    e('fav', 'Favorable', 'Un poco mejor que hoy en casi todo.', { demanda: 7, precio: 2, costes: 2, cobro: -5 }),
    e('igual', 'Si nada cambia', 'Se repite lo de los últimos cierres.', {}),
    e('adverso', 'Adverso', 'Se vende menos, se cobra más tarde y entra menos dinero nuevo.', { demanda: -12, costes: 4, interes: 1, cobro: 15, compras: 75, financiacion: 60, noRenueva: 15, personal: 3 }),
    e('ruptura', 'Ruptura', 'Todo a la vez: caen las ventas y los precios, y se cierra la financiación.', { demanda: -30, precio: -5, costes: 8, interes: 2.5, cobro: 40, compras: 40, financiacion: 20, noRenueva: 40, personal: 6 })
  ];
  const VUCA = [['v', 'Volátil', 'El dinero sube y baja dentro del año.'], ['u', 'Incierto', 'La franja de lo que puede pasar se abre.'], ['c', 'Complejo', 'Un problema arrastra a otros.'], ['a', 'Ambiguo', 'Pesa más lo que no se sabe de la empresa.']].map(([k, n, d]) => ({ k, n, d }));
  const VUCA0 = { v: 2, u: 3, c: 3, a: 3 };

  /* Punto de partida de una sociedad: { ok, … } o { ok: false, falta: [qué] }. s: { id, n, serie }; caja: la de hoy, si se ha declarado */
  const base = (s, caja) => {
    const L = s.serie || [], u = L[L.length - 1], falta = [], no = () => ({ ok: false, id: s.id, n: s.n, anio: u ? u.anio : null, falta });
    if (!u) { falta.push('sus cuentas'); return no(); }
    const an = J.analisis([s]), F = an && an.hasta === u.anio ? an.F.slice(-2) : []; if (!F.length) falta.push(`las cuentas de ${u.anio - 1}, para saber su patrón`);
    [['ventas', 'las ventas'], ['ebitda', 'el resultado de explotación'], ['personal', 'el gasto de personal'], ['otros', 'los otros gastos'], ['caja', 'el dinero en bancos'], ['resultado', 'el resultado']].forEach(([k, n]) => { if (u[k] == null) falta.push(n); });
    if (falta.length) return no();
    const v = {}; J.LINEAS.forEach(([k]) => { v[k] = F.reduce((a, f) => a + (f.v[k] || 0), 0) / F.length; });
    const s0 = u.saldos || {}, deu = (k) => (u[k] != null ? u[k] : Math.max(0, s0[k] || 0)), avisos = [];
    if (u.deudaCP == null) avisos.push('la deuda a corto viene con el signo cambiado o sin dato: no se simula que no se renueve');
    const imp = u.impuesto != null ? u.impuesto : u.resultado > 0 ? u.resultado * TIPO / (100 - TIPO) : 0;
    return { ok: true, id: s.id, n: s.n, anio: u.anio, fuente: u.fuente, anios: F.map((f) => f.anio), avisos, ventas: u.ventas, mc: u.ventas > 0 ? (u.ebitda + u.personal + u.otros) / u.ventas : 0, personal: u.personal, otros: u.otros, resultado: u.resultado, imp, impSupuesto: u.impuesto == null, caja: caja != null ? caja : u.caja, cajaDe: caja != null ? 'hoy' : 'cierre', cajaCierre: u.caja, deudaCP: u.deudaCP, deuda: deu('deudaCP') + deu('deudaLP'), patrimonio: u.patrimonio, capital: u.capital, v };
  };

  // Complejo: con menos ventas, además se cobra más tarde y entra menos dinero nuevo
  const conArrastre = (h, vuca) => { const k = (vuca.c || 0) / 10, mal = Math.max(0, -h.demanda); return k && mal ? Object.assign({}, h, { cobro: h.cobro + k * mal * 0.5, financiacion: Math.max(0, h.financiacion - k * mal) }) : h; };

  /* Mes a mes desde hoy. mes1: mes natural (1 a 12) del primer mes simulado, para saber cuándo cae julio */
  const simular = (b, h0, vuca, mes1) => {
    mes1 = mes1 || 1; const h = conArrastre(h0, vuca), V = b.ventas, v = b.v, d = h.demanda / 100, com = h.compras / 100, caja = [b.caja], res = [], imp = [], deuda = [b.deuda], cv = V * (1 - b.mc);
    // Lo de siempre, al mes. Las compras y la financiación que ENTRA siguen su propia variable; lo que se devolvía se sigue devolviendo
    const giro = (x) => (x < 0 ? x * com : x * (1 + d)), fin = v.deuda > 0 ? v.deuda * h.financiacion / 100 : v.deuda;
    const fijo = v.amortizacion + v.cobrar + giro(v.existencias) + (v.fijo < 0 ? v.fijo * com : v.fijo) + (v.pagar > 0 ? v.pagar * com : v.pagar) + v.grupo + v.patrimonio + v.resto;
    const bai0 = b.resultado + b.imp; let base = b.caja, D = b.deuda, ac = 0; const pagos = {};
    for (let m = 1; m <= N; m++) {
      const r = Math.min(1, m / 6), dd = d * r; // los cambios llegan en seis meses, no de golpe
      const op = V * dd * b.mc + V * (1 + dd) * (h.precio / 100) * r - (cv * (1 + dd) + b.otros) * (h.costes / 100) * r - b.personal * (h.personal / 100) * r - D * (h.interes / 100) * r;
      let x = (v.beneficio + op + fijo + fin) / 12;
      if (m <= 6 && h.cobro) x -= V * (1 + dd) * h.cobro / 365 / 6; const nr = m <= 12 && b.deudaCP != null ? b.deudaCP * h.noRenueva / 100 / 12 : 0; x -= nr; D = Math.max(0, D + fin / 12 - nr);
      ac += (bai0 + op) / 12;
      if (m % 12 === 0) { const y = m / 12, bai = ac, t = Math.max(0, bai) * (TIPO + h.tipo) / 100, dif = Math.abs(bai - bai0) < 1 && !h.tipo ? b.imp : b.impSupuesto || bai0 <= 0 ? t : lim(b.imp + (Math.max(0, bai) - Math.max(0, bai0)) * TIPO / 100 + Math.max(0, bai) * h.tipo / 100, 0, Infinity); imp.push(dif); res.push(bai - dif); ac = 0; let j = m + 1; while ((mes1 + j - 2) % 12 + 1 !== 7) j++; /* el julio siguiente */ pagos[j] = (pagos[j] || 0) + dif - b.imp; }
      if (pagos[m]) x -= pagos[m];
      base += x; deuda.push(D); caja.push(base + V / 12 * 0.3 * (vuca.v || 0) / 10 * -Math.sin(2 * Math.PI * m / 6));
    }
    const im = caja.reduce((a, x, i) => (x < caja[a] ? i : a), 0), rompe = caja.findIndex((x, i) => i > 0 && x < 0), pn = []; if (b.patrimonio != null) { let p = b.patrimonio; res.forEach((x) => { p += x + v.patrimonio; pn.push(p); }); }
    const dis = b.capital && pn.length ? pn.findIndex((p) => p < b.capital / 2) : -1;
    return { id: b.id, n: b.n, caja, min: caja[im], mesMin: im, rompe: b.caja < 0 ? 0 : rompe, fin: caja[N], res, imp, deuda, deudaFin: D, pn, disolucion: dis, yaDis: !!(b.capital && b.patrimonio != null && b.patrimonio < b.capital / 2) };
  };
  const suma = (l) => l[0].map((_, i) => l.reduce((a, x) => a + x[i], 0));
  // Cuánto se abre la franja: lo incierto, más lo ambiguo por la parte de la empresa que no se conoce (0 a 1)
  const apertura = (vuca, desc) => (vuca.u || 0) / 10 + (vuca.a || 0) / 10 * lim(desc || 0, 0, 1);
  const mueve = (h, w) => { const o = Object.assign({}, h); [['demanda', 10], ['precio', 2], ['costes', -3], ['cobro', -15], ['financiacion', 20]].forEach(([k, x]) => { const V = VARIABLES.find((y) => y.k === k); o[k] = lim(h[k] + x * w, Math.min(V.min, h[k]), Math.max(V.max, h[k])); }); return o; };
  const conjunto = (B, h, vuca, desc, mes1) => {
    const S = B.map((b) => simular(b, h, vuca, mes1)); if (!S.length) return null; const caja = suma(S.map((x) => x.caja)), w = apertura(vuca, desc), sin = Object.assign({}, vuca, { v: vuca.v });
    const borde = (s) => (w ? suma(B.map((b) => simular(b, mueve(h, s * w), sin, mes1).caja)) : caja), a = borde(-1), c = borde(1), im = caja.reduce((q, x, i) => (x < caja[q] ? i : q), 0), r = caja.findIndex((x, i) => i > 0 && x < 0);
    const y = (k) => [0, 1, 2].map((i) => S.reduce((q, x) => q + x[k][i], 0));
    return { S, caja, bajo: caja.map((x, i) => Math.min(x, a[i], c[i])), alto: caja.map((x, i) => Math.max(x, a[i], c[i])), min: caja[im], mesMin: im, rompe: caja[0] < 0 ? 0 : r, fin: caja[N], res: y('res'), imp: y('imp'), deuda: suma(S.map((x) => x.deuda)), rotas: S.filter((x) => x.rompe >= 0), rompeBajo: caja.map((x, i) => Math.min(x, a[i], c[i])).findIndex((x, i) => i > 0 && x < 0) };
  };
  /* Qué pesa más: cuánto dinero quita o pone cada variable a los tres años, quitándola de una en una */
  const causas = (B, h, vuca, mes1) => { const f = (q) => B.reduce((a, b) => a + simular(b, q, vuca, mes1).fin, 0), t = f(h); return VARIABLES.filter((x) => h[x.k] !== x.neutro).map((x) => ({ k: x.k, n: x.n, v: t - f(Object.assign({}, h, { [x.k]: x.neutro })) })).filter((x) => Math.abs(x.v) >= 1).sort((a, b) => a.v - b.v); };
  /* Hasta dónde se puede llegar moviendo solo una variable sin que se acabe el dinero (juntas). Compras: el máximo; financiación: el mínimo.
     { ok, v }: ok falso si ni en su extremo bueno (0 % de compras, 200 % de dinero nuevo) alcanza */
  const tope = (B, h, vuca, k, mes1) => { const sube = k === 'financiacion', f = (x) => Math.min(...suma(B.map((b) => simular(b, Object.assign({}, h, { [k]: x }), vuca, mes1).caja))) >= 0, bueno = sube ? 200 : 0, malo = sube ? 0 : 200; if (!f(bueno)) return { ok: false }; if (f(malo)) return { ok: true, v: malo }; let a = bueno, b = malo; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (f(m)) a = m; else b = m; } return { ok: true, v: sube ? Math.ceil(a) : Math.floor(a) }; };
  const X = { tope, N, TIPO, VARIABLES, GRUPOS, ESCENARIOS, VUCA, VUCA0, NEUTRO, base, simular, conjunto, causas };
  (raiz.Atalaya = raiz.Atalaya || {}).futuros = X;
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
