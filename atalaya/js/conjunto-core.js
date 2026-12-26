/* Atalaya 360° · El conjunto de las sociedades (sin pantalla y sin IA; también desde Node: pruebas/conjunto.test.mjs)
   Las cuentas de cada sociedad, una al lado de otra, y su suma. Reglas:
   · Solo cuentas con documento (js/foto-datos.js). Lo que no consta es null y se dice; nunca un cero.
   · La suma es de las sociedades con cuentas del mismo ejercicio y dice cuáles son. No es una cuenta consolidada: no quita lo que
     se venden o se deben entre ellas ni ajusta las que solo son suyas en parte.
   · Dónde está el dinero: lo que cambia la caja de un cierre al siguiente, explicado con el balance entero. Cuadra siempre: lo
     que el documento no desglosa va a «Otros movimientos», no se reparte.
   A.conjunto.flujo(a, u) · analisis(sociedades) · cifras(sociedades). sociedades: [{ id, n, sector, serie: [ejercicios de A.foto] }] */
(function (raiz) {
  const eur = (x) => (x < 0 ? '−' : '') + Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const lista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || '');
  const mas = (...v) => (v.some((x) => x == null) ? null : v.reduce((s, x) => s + x, 0)), neg = (x) => (x == null ? null : -x || 0);
  // Los apartados: qué dice cuando se lleva dinero y qué dice cuando lo trae
  const LINEAS = [
    ['beneficio', 'Beneficio del año', 'Pérdidas del año', 'Beneficio del año'],
    ['amortizacion', 'Amortizaciones', 'Amortizaciones', 'Amortizaciones (gasto que no sale del banco)'],
    ['cobrar', 'Clientes y cobros pendientes', 'Clientes y otros que aún no han pagado', 'Cobros de clientes y otros que debían dinero'],
    ['existencias', 'Existencias', 'Existencias e inmuebles por vender', 'Venta de existencias e inmuebles'],
    ['fijo', 'Inversión', 'Inversión en inmuebles, equipos y otros activos', 'Venta de activos'],
    ['pagar', 'Proveedores y pagos pendientes', 'Pago de facturas y otros pendientes', 'Facturas y otros pagos que se han aplazado'],
    ['deuda', 'Deuda', 'Devolución de deuda', 'Más deuda con bancos, inversores y otros'],
    ['grupo', 'Préstamos entre sociedades', 'Préstamos a otras sociedades del grupo', 'Préstamos de otras sociedades del grupo'],
    ['patrimonio', 'Socios', 'Dividendos y otras salidas del patrimonio', 'Aportaciones de socios y otras entradas del patrimonio'],
    ['resto', 'Otros movimientos', 'Otros movimientos del balance', 'Otros movimientos del balance']
  ];
  const nombre = (k, v) => { const L = LINEAS.find((x) => x[0] === k); return v < 0 ? L[2] : L[3]; };

  /* De un cierre al siguiente. Cada línea es su efecto en la caja: positivo, trae dinero; negativo, se lo lleva */
  const flujo = (a, u) => {
    if (!a || !u || u.anio !== a.anio + 1 || a.caja == null || u.caja == null || u.resultado == null) return null;
    // Con los saldos tal como vienen: un cliente o una deuda en negativo es raro como cifra, pero lo que cambia de un cierre a otro es exacto
    const s = (x, k) => (x.saldos && k in x.saldos ? x.saldos[k] : x[k]), d = (k) => (s(a, k) == null || s(u, k) == null ? null : s(u, k) - s(a, k)), raros = ['cobrar', 'pagar', 'deudaCP', 'deudaLP', 'existencias'].filter((k) => s(u, k) < 0 || s(a, k) < 0), am = u.amortizacion, caja = d('caja');
    const V = { beneficio: u.resultado, amortizacion: am, cobrar: neg(d('cobrar')), existencias: neg(d('existencias')), fijo: neg(mas(d('fijo'), am)), pagar: d('pagar'), deuda: mas(d('deudaCP'), d('deudaLP')), grupo: d('grupo'), patrimonio: mas(d('patrimonio'), -u.resultado) };
    if (V.fijo == null) V.amortizacion = null; // sin el activo fijo de los dos años no se sabe cuánto se invirtió: va todo a «Otros»
    const falta = Object.keys(V).filter((k) => V[k] == null); V.resto = caja - Object.values(V).reduce((s, x) => s + (x || 0), 0); if (Math.abs(V.resto) < 1) V.resto = 0;
    return { anio: u.anio, caja, v: V, falta, raros, ventas: u.ventas, cobrar: u.cobrar };
  };
  // Enteros que suman 100: los que faltan, a los de más decimales
  const a100 = (l) => { const b = l.map(Math.floor); let f = 100 - b.reduce((s, x) => s + x, 0); l.map((x, i) => [x - b[i], i]).sort((p, q) => q[0] - p[0]).forEach(([, i]) => { if (f > 0) { b[i]++; f--; } }); return b; };

  /* El dinero de una sociedad o de varias juntas. Solo entran las que tienen los dos últimos cierres seguidos, y siempre las mismas en todos los años */
  const analisis = (S) => {
    const C = (S || []).map((s) => { const f = {}; (s.serie || []).forEach((u, i, l) => { const x = i && flujo(l[i - 1], u); if (x) f[u.anio] = x; }); return { s, f }; }).filter((x) => Object.keys(x.f).length); if (!C.length) return null;
    const Y = Math.max(...C.flatMap((x) => Object.keys(x.f).map(Number))), M = C.filter((x) => x.f[Y]), F = [];
    for (let y = Y; M.every((x) => x.f[y]); y--) {
      const l = M.map((x) => x.f[y]), v = {}; LINEAS.forEach(([k]) => { const w = l.map((x) => x.v[k]).filter((x) => x != null); v[k] = w.length ? w.reduce((a, b) => a + b, 0) : null; });
      const caja = l.reduce((a, x) => a + x.caja, 0), ventas = l.reduce((a, x) => a + (x.ventas || 0), 0), cob = l.every((x) => x.cobrar != null) ? l.reduce((a, x) => a + x.cobrar, 0) : null;
      const usos = LINEAS.map(([k]) => ({ k, n: nombre(k, -1), v: -(v[k] || 0) })).filter((x) => x.v > 0.5), org = LINEAS.map(([k]) => ({ k, n: nombre(k, 1), v: v[k] || 0 })).filter((x) => x.v > 0.5);
      if (caja > 0) usos.push({ k: 'caja', n: 'Más dinero en el banco', v: caja }); else if (caja < 0) org.push({ k: 'caja', n: 'Dinero que había en el banco', v: -caja });
      [usos, org].forEach((q) => { q.sort((a, b) => b.v - a.v); const t = q.reduce((s, x) => s + x.v, 0), c = q.length ? a100(q.map((x) => x.v / t * 100)) : []; q.forEach((x, i) => { x.pct = x.v / t * 100; x.e = c[i]; }); });
      F.unshift({ anio: y, bn: v.beneficio, caja, v, usos, origenes: org, ventas, dso: ventas > 0 && cob != null ? cob / ventas * 365 : null, atrapado: neg(v.cobrar) == null && neg(v.existencias) == null ? null : -(v.cobrar || 0) - (v.existencias || 0), inversion: neg(v.fijo), deuda: v.deuda, falta: [...new Set(l.flatMap((x) => x.falta))], sin: Object.fromEntries(LINEAS.map(([k]) => [k, M.filter((x) => x.f[y].falta.includes(k)).map((x) => x.s.n)])) });
    }
    const sum = (k) => { const w = F.map((f) => (k in f ? f[k] : f.v[k])); return w.some((x) => x == null) ? null : w.reduce((a, b) => a + b, 0); };
    // De quién falta cada dato: toda suma que no es de todas lo dice
    const sin = (...k) => [...new Set(F.flatMap((f) => k.flatMap((x) => f.sin[x] || [])))], P = { atr: sin('cobrar', 'existencias'), inv: sin('fijo'), deu: sin('deuda'), soc: sin('patrimonio') }, ex = (l) => (l.length ? ` (sin el dato de ${lista(l)})` : ''), mayor = Math.max(...F.flatMap((f) => f.usos.map((x) => x.v)), 1);
    const T = { benAc: sum('bn'), cajaAc: sum('caja'), atrAc: sum('atrapado'), invAc: sum('inversion'), deuAc: sum('deuda'), socAc: sum('patrimonio') }, n = M.length, a0 = F[0].anio, quien = n > 1 ? `las ${n} sociedades con dos cierres seguidos` : 'la empresa', per = a0 === Y ? `En ${Y}` : `Entre ${a0} y ${Y}`;
    const lect = [`${per}, ${quien} ${T.benAc >= 0 ? (n > 1 ? 'ganaron' : 'ganó') : n > 1 ? 'perdieron' : 'perdió'} ${eur(Math.abs(T.benAc))} y ${n > 1 ? 'su dinero en el banco' : 'el dinero en el banco'} ${T.cajaAc >= 0 ? 'subió' : 'bajó'} ${eur(Math.abs(T.cajaAc))}.`];
    if (T.atrAc > 0) lect.push(`${eur(T.atrAc)} están en cobros pendientes y en existencias o inmuebles por vender: todavía no son dinero${ex(P.atr)}.`);
    if (T.invAc > 0) lect.push(`${eur(T.invAc)} se han invertido en inmuebles, equipos y otros activos${ex(P.inv)}.`);
    if (T.deuAc > 0) lect.push(`La deuda ha subido ${eur(T.deuAc)}${ex(P.deu)}${T.benAc > 0 && T.deuAc > T.benAc * 3 ? `, ${Math.round(T.deuAc / T.benAc)} veces lo que se ha ganado: la actividad se está pagando sobre todo con dinero de otros` : ''}.`); else if (T.deuAc < 0) lect.push(`Se han devuelto ${eur(-T.deuAc)} de deuda.`);
    if (T.socAc < -mayor / 100) lect.push(`${eur(-T.socAc)} han salido hacia los socios o por otros cambios del patrimonio.`); else if (T.socAc > mayor / 100) lect.push(`Los socios han aportado ${eur(T.socAc)}, contando otros cambios del patrimonio.`);
    const raros = M.filter((x) => Object.values(x.f).some((f) => f.raros.length)).map((x) => x.s.n), ajeno = T.deuAc > 0 && T.deuAc > Math.max(0, T.benAc) * 3; if (raros.length) lect.push(`En las cuentas de ${lista(raros)} hay saldos con el signo cambiado: conviene que la asesoría los revise.`);
    const st = T.cajaAc < 0 && T.benAc > 0 ? 'stop' : T.benAc < 0 || (T.deuAc > 0 && T.deuAc > Math.max(0, T.benAc) * 3) ? 'warn' : 'ok';
    return Object.assign({ F, lect, st, n, sin: P, ajeno, raros, desde: a0 - 1, hasta: Y, socs: M.map((x) => x.s.n), fuera: (S || []).filter((s) => !M.some((x) => x.s.id === s.id)).map((s) => s.n) }, T);
  };

  /* Las cifras del último ejercicio, con los mismos nombres que A.cifras. parcial: de qué sociedad falta cada dato */
  const cifras = (S) => {
    const con = (S || []).filter((s) => (s.serie || []).length); if (!con.length) return { sinDatos: true, socs: [] };
    const Y = Math.max(...con.map((s) => s.serie[s.serie.length - 1].anio)), M = con.map((s) => ({ s, u: s.serie.find((x) => x.anio === Y) })).filter((x) => x.u), parcial = {};
    const t = (k) => { const v = M.map((x) => x.u[k]), no = M.filter((x) => x.u[k] == null).map((x) => x.s.n); if (no.length) parcial[k] = no; return no.length === M.length ? null : v.reduce((a, b) => a + (b || 0), 0); };
    // Un cociente solo se calcula si están todas las cifras que lo forman
    const ok = (...k) => k.every((x) => !parcial[x]), o = { sinDatos: false, anio: Y, n: M.length, socs: M.map((x) => x.s.n), otras: con.filter((s) => !M.some((x) => x.s.id === s.id)).map((s) => s.n), parcial, plantilla: null, margen: null, ventas: t('ventas'), ebitda: t('ebitda'), resultado: t('resultado'), personal: t('personal'), fijos: t('otros'), caja: t('caja'), deudaCP: t('deudaCP'), deudaLP: t('deudaLP'), patrimonio: t('patrimonio'), activo: t('activo'), existencias: t('existencias') };
    o.deuda = ok('deudaCP', 'deudaLP') ? o.deudaCP + o.deudaLP : null;
    // La deuda de las que la dan entera, cuando de alguna no se sabe: nunca pasa por la de todas
    const cd = M.filter((x) => x.u.deudaCP != null && x.u.deudaLP != null); o.deudaDe = o.deuda != null ? null : cd.length ? { v: cd.reduce((a, x) => a + x.u.deudaCP + x.u.deudaLP, 0), sin: M.filter((x) => !cd.includes(x)).map((x) => x.s.n) } : null; o.deudaNeta = o.deuda != null && ok('caja') ? o.deuda - o.caja : null;
    o.ebitdaPct = o.ventas > 0 && ok('ventas', 'ebitda') ? o.ebitda / o.ventas * 100 : null; if (o.ventas > 0 && o.ebitda != null && ok('ventas', 'ebitda', 'personal', 'otros')) o.margen = (o.ebitda + o.personal + o.fijos) / o.ventas * 100;
    o.costeMes = ok('personal', 'otros') ? (o.personal + o.fijos) / 12 : null; o.mesesCaja = o.costeMes > 0 && ok('caja') ? o.caja / o.costeMes : null; o.deudaEbitda = o.deudaNeta != null && o.ebitda > 0 ? o.deudaNeta / o.ebitda : null;
    return o;
  };
  const X = { eur, lista, flujo, analisis, cifras, nombre, LINEAS };
  (raiz.Atalaya = raiz.Atalaya || {}).conjunto = X;
  if (typeof module === 'object' && module && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
