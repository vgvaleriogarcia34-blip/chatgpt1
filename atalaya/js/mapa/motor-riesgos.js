/* Mapa societario · Motor de riesgos: las reglas con las que la Oficina FE calibra un grupo (sin IA)
   A360Motor({ soc, cue, rie, trib, pro, esc, hoy }) →
   · peso(r): el peso de un riesgo. El que puso una persona no se toca; el que salió del modelo 200 baja a 65 como mucho cuando la
     sociedad es una promotora y el problema se explica por el cierre (costes a existencias) o lo cubren sus existencias.
   · promotora(soc, cuentas, caída): esa lectura, con su cobertura de deuda y su explicación.
   · origen(r) y matriz(): riesgos por origen y sociedad, con los puntos de la inspección tributaria.
   · estres({ ventas, activos }): qué sociedades caen y a cuáles arrastran. · vias(soc): por dónde se contagia. */
(function (raiz) {
  const ORIGEN = {
    tributario: ['Inspección tributaria', 'Lo que Hacienda podría regularizar', '#9B74D0'],
    consolidacion: ['Consolidación del grupo', 'Operaciones y saldos entre sociedades, participaciones cruzadas, lo declarado que no cuadra entre ellas', '#5A95D6'],
    solvencia: ['Solvencia y concurso', 'Patrimonio, deuda y riesgo de que una sociedad no pueda pagar', '#D9604E'],
    mercado: ['Mercado y activos', 'Inmuebles, existencias y valor que depende del mercado', '#D29A2E'],
    gobierno: ['Gobierno y socios', 'Mayorías, poderes, bloqueos y salidas de socios', '#4FA06D'],
    societario: ['Societario y documental', 'Escrituras, libros y papeles que faltan o no cuadran', '#8A8F9C']
  };
  const TRIB = { prioridad: 80, revisar: 60, ordenado: 35 };
  const llano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const eur = (n) => (n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('es-ES') + ' €'), eurK = (n) => (n == null || isNaN(n) ? '—' : Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' M€' : eur(n));
  const pc = (n) => (n == null || isNaN(n) ? '—' : (Math.round(n * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %'), dec = (n) => (n == null ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: 2 }));
  const saldoG = (c) => { const d = c.deudas_grupo || 0; return { deb: Math.max(d, 0), cre: (c.creditos_grupo || 0) + Math.max(-d, 0) }; };
  const pos = (v) => Math.max(0, v || 0), REV = (t) => t.vigente !== false && t.estado !== 'resuelto';
  function Motor(D) {
    const soc = D.soc || [], por = new Map(soc.map((c) => [c.id, c])), pro = D.pro || [], hoy = D.hoy ? new Date(D.hoy) : new Date();
    const cuentas = new Map(); (D.cue || []).slice().sort((a, b) => a.ejercicio - b.ejercicio).forEach((x) => cuentas.set(x.soc, x)); const ultima = (id) => cuentas.get(id);
    const corto = (id) => (por.get(id) || {}).corto || id;
    function esPromotora(id) {
      const c = por.get(id) || {}; if (c.promotora != null) return !!c.promotora; if (pro.some((p) => p.soc === id)) return true;
      const u = ultima(id); return !!(u && u.activo_total > 0 && (u.existencias || 0) / u.activo_total >= 0.3);
    }
    // Lo que se espera sacar de las promociones sin vender, después de lo que falta por gastar
    function valorVenta(id) {
      const L = pro.filter((p) => p.soc === id && p.estado !== 'VENDIDO'); if (!L.length) return null;
      return L.reduce((a, p) => a + Math.max(0, (p.venta_est || 0) * 0.96 - Math.max(0, (p.total_gastos || 0) - (p.fee_club || 0) - (((p.real || {}).total || {}).real || 0))), 0);
    }
    const memo = new Map();
    function promotora(id, u0, caida) {
      const k = u0 ? null : id + '|' + (caida || 0); if (k && memo.has(k)) return memo.get(k); const r = promotora1(id, u0 || ultima(id), caida); if (k) memo.set(k, r); return r;
    }
    function promotora1(id, u, caida) {
      if (!u || !esPromotora(id)) return null;
      const c = por.get(id) || {}, cap = u.capital ?? c.capital, ex = u.existencias || 0, vnr = valorVenta(id), valEx = vnr != null ? Math.max(vnr, ex) : ex;
      const liq = pos(u.tesoreria) + pos(u.deudores), deuda = pos(u.deudas_lp) + pos(u.deudas_cp) + pos(u.deudas_grupo) + pos(u.acreedores), cob = deuda ? (valEx * (1 - (caida || 0) / 100) + liq) / deuda : null;
      const res = u.resultado_neto ?? u.resultado ?? 0, gf = Math.abs(u.gastos_financieros || 0), fase = !(u.cifra_negocios > 0), activ = res < 0 ? Math.min(-res, gf + (fase ? Math.abs(u.aprovisionamientos || 0) + Math.abs(u.otros_gastos || 0) : 0)) : 0;
      const pn = u.patrimonio_neto, pnA = pn != null ? pn + activ : null, bajo = pn != null && cap && pn < cap / 2, bajoA = pnA != null && cap && pnA < cap / 2, estado = !bajo ? 'ok' : !bajoA ? 'ajustable' : cob != null && cob >= 1 ? 'cubierto' : 'real';
      let t = '';
      if (estado === 'ajustable') t = `Es una promotora${fase ? ' en fase de obra, todavía sin ventas' : ''}: si los ${eur(activ)} de costes de la promoción${gf ? ' (incluidos los intereses)' : ''} se llevan a existencias al cierre, como prevé la adaptación sectorial para inmobiliarias, el patrimonio neto quedaría en ${eur(pnA)} y la causa desaparece. Lo primero es que la asesoría revise ese cierre.`;
      else if (estado === 'cubierto') t = `Es una promotora: el patrimonio está por debajo de la mitad del capital, pero las existencias por lo que se espera vender, más la tesorería y los cobros, cubren ${dec(cob)} veces la deuda. No es por sí solo una situación de concurso; sí hay que revisar el cierre y regularizar el patrimonio.`;
      else if (estado === 'real' && !(u.activo_total > 0)) t = `En ${u.ejercicio} la sociedad no tenía actividad ni activos: el criterio de promotora no cambia la causa de ese año.`;
      else if (estado === 'real') t = `Aun leyéndola como promotora, ni llevando costes a existencias ni con el valor de venta de las existencias se cubre la deuda (cobertura ${dec(cob)}): la situación es real.`;
      else if (cob != null && deuda > 3 * Math.max(pn || 0, 1)) t = `La deuda es ${dec(Math.round(deuda / Math.max(pn || 1, 1)))} veces el patrimonio. En una promotora con obra en curso es lo normal; lo que importa es que las existencias la cubran: hoy la cubren ${dec(cob)} veces.`;
      return { estado, cob, vnr, valEx, deuda, liq, activ, pnA, fase, txt: t ? t + ' A validar con la asesoría.' : '' };
    }
    const texto = (r) => llano((r.titulo || '') + ' ' + (r.que || '')), SOLV = /disoluci|patrimonio neto|concurso|insolv|perdida/;
    function pesoBase(r) { if (r.clase === 'revisar') return 0; if (r.peso != null) return +r.peso; const b = { rojo: 70, ambar: 45, verde: 20 }[r.nivel] || 30; return Math.min(100, b + (r.alcance === 'grupo' ? 10 : 0)); }
    function peso(r) {
      const p = pesoBase(r); if ((r.peso != null && !/^Sale del modelo 200/.test(r.peso_motivo || '')) || !SOLV.test(texto(r))) return p;
      const l = promotora(r.soc); return l && (l.estado === 'ajustable' || l.estado === 'cubierto') ? Math.min(p, 65) : p;
    }
    const notaPromotora = (r) => { if (!r || !r.soc || !/disoluci|patrimonio neto|concurso|insolv|perdida|deuda/.test(texto(r))) return ''; const l = promotora(r.soc); return l && l.txt ? l.txt : ''; };
    function origen(r) {
      if (r.categoria && ORIGEN[r.categoria]) return r.categoria; const t = ((r.titulo || '') + ' ' + (r.que || '')).toLowerCase();
      if (/disoluci|patrimonio neto|concurso|insolv|pérdidas|perdidas/.test(t)) return 'solvencia';
      if (/con el grupo|del grupo|entre sociedades|vinculad|saldos con|declara .*(con el|al) \d|no declara su participación/.test(t)) return 'consolidacion';
      if (/hacienda|impuesto|\biva\b|fiscal|bases negativas|patrimonial|aplazamiento|el 200|modelo 200|tribut|diferido/.test(t)) return 'tributario';
      if (/inmueble|catastral|tasaci|existencias|mercado|promotora|obra/.test(t)) return 'mercado';
      if (/deuda|deudas|acreedor/.test(t)) return 'solvencia';
      if (/2\/3|mayor|bloque|50\/50|exclusi|poder|administrador|socio|competencia/.test(t)) return 'gobierno';
      return 'societario';
    }
    function puntos() {
      const L = (D.rie || []).filter((r) => r.estado !== 'resuelto' && r.clase !== 'revisar').map((r) => ({ origen: origen(r), socs: [r.soc], peso: peso(r), titulo: r.titulo, tipo: 'riesgo', id: r.id }));
      for (const t of (D.trib || []).filter(REV)) L.push({ origen: (t.socs || []).length > 1 || t.cruce ? 'consolidacion' : 'tributario', socs: t.socs || (t.soc ? [t.soc] : []), peso: TRIB[t.calificacion] || 50, titulo: t.titulo, tipo: 'trib', id: t.id });
      return L;
    }
    function matriz() {
      const P = puntos(), ks = Object.keys(ORIGEN), filas = soc.filter((c) => P.some((x) => x.socs.includes(c.id))).map((c) => ({ soc: c.id, total: P.filter((x) => x.socs.includes(c.id)).length, celdas: ks.map((k) => { const l = P.filter((x) => x.origen === k && x.socs.includes(c.id)); return l.length ? { n: l.length, max: Math.max(...l.map((x) => x.peso)) } : null; }) }));
      return { origenes: ks, filas, total: ks.map((k) => P.filter((x) => x.origen === k).length), n: P.length };
    }
    const cae = (x) => !!(x && !x.sinDatos && x.pnS < 0 && !(x.cobS != null && x.cobS >= 1)), padres = (c) => (c.socios || []).filter((s) => s.ref && s.pct && por.has(s.ref)), hijas = (id) => soc.filter((c) => (c.socios || []).some((s) => s.ref === id && s.pct));
    /* Cada sociedad pierde el 30 % de las ventas que dejan de entrar y la caída de valor de inmuebles y existencias. Si una cae, sus
       socias del grupo pierden su parte y sus acreedoras del grupo, la mitad de lo que les debe. Hasta seis vueltas de arrastre */
    function estres(e) {
      const R = {}, V = (e && e.ventas) || 0, AC = (e && e.activos) || 0;
      for (const c of soc.filter((x) => x.documentada)) {
        const u = ultima(c.id); if (!u) { R[c.id] = { c, sinDatos: true }; continue; }
        const v = ((u.cifra_negocios || 0) * V / 100) * 0.3, a = ((u.existencias || 0) + (u.inversiones_inmobiliarias || 0)) * AC / 100, lp = promotora(c.id, null, AC);
        R[c.id] = { c, u, cap: u.capital ?? c.capital, pn: u.patrimonio_neto, perdida: v + a, pnS: (u.patrimonio_neto || 0) - v - a, arrastre: 0, vias: [], prom: !!lp, cobS: lp ? lp.cob : null };
      }
      let cambio = true, vuelta = 0; const ya = new Set();
      while (cambio && vuelta < 6) {
        cambio = false; vuelta++;
        for (const x of Object.values(R)) {
          if (!cae(x) || ya.has(x.c.id)) continue; ya.add(x.c.id); const P = padres(x.c), acre = P.map((p) => p.ref).filter((id) => R[id] && !R[id].sinDatos);
          for (const p of P) { const y = R[p.ref]; if (!y || y.sinDatos) continue; const perd = Math.max(x.pn || 0, 0) * p.pct / 100; if (perd <= 0) continue; y.pnS -= perd; y.arrastre += perd; y.vias.push(x.c.corto); cambio = true; }
          const dg = saldoG(x.u).deb; if (dg > 0 && acre.length) { const parte = dg * 0.5 / acre.length; for (const id of acre) { R[id].pnS -= parte; R[id].arrastre += parte; R[id].vias.push(x.c.corto); } cambio = true; }
        }
      }
      return R;
    }
    const situacion = (x) => (x.sinDatos ? ['Sin cuentas', 'gris'] : cae(x) ? ['Cae: concurso probable', 'rojo'] : x.pnS < 0 ? ['Patrimonio negativo, cubierto por existencias', 'ambar'] : x.pnS < (x.cap || 0) / 2 ? ['Causa de disolución', 'ambar'] : ['Aguanta', 'verde']);
    // Quién administra, según la ficha: «Ana Ruiz y Luis Pons, solidarios. Poder a Eva» → Ana Ruiz, Luis Pons
    const admins = (c) => String(c.admin || '').split(/poder/i)[0].replace(/\([^)]*\)/g, ' ').split(/[,;.]| y | e /).map((x) => x.trim()).filter((x) => /^[A-ZÁÉÍÓÚÑÀÈÒÇ]/.test(x) && !/escritura|administra|solidari|mancomun|consejo|socio|únic|unic|desde|indefinid|sociedad/i.test(x)).map((x) => llano(x).split(/[^a-z]+/).filter((w) => w.length > 2)).filter((w) => w.length);
    const comun = (a, b) => admins(a).some((x) => admins(b).some((y) => x[0] === y[0] && (!x[1] || !y[1] || x[1] === y[1])));
    function vias(id) {
      const c = por.get(id), u = ultima(id), out = []; if (!c) return out;
      for (const p of padres(c)) out.push({ a: p.ref, via: 'Participación', txt: `Tiene el ${pc(p.pct)}. En un concurso su participación valdría poco o nada: pierde lo invertido${u ? ' (contablemente, hasta ' + eur(Math.max(u.patrimonio_neto || 0, 0) * p.pct / 100) + ')' : ''}.`, g: 2 });
      for (const h of hijas(id)) { const s = h.socios.find((x) => x.ref === id); out.push({ a: h.id, via: 'Es su socia', txt: `${c.corto} tiene el ${pc(s.pct)} de ${h.corto}. El administrador concursal puede vender esa participación: entraría un socio que no elige la familia.`, g: h.patrimonial || /patrimoni/i.test(h.nombre || '') ? 3 : 2 }); }
      if (u && saldoG(u).deb > 0) out.push({ a: 'grupo', via: 'Deuda con el grupo', txt: `Debe ${eurK(saldoG(u).deb)} a sociedades del grupo. En concurso, los créditos de sociedades del mismo grupo son subordinados (arts. 281 y 283 TRLC): cobran los últimos, normalmente casi nada.`, g: 3 });
      if (u && saldoG(u).cre > 0) out.push({ a: 'grupo', via: 'Le deben', txt: `El grupo le debe ${eurK(saldoG(u).cre)}. El administrador concursal lo reclamará a las sociedades deudoras, que tendrían que pagarlo de golpe.`, g: 2 });
      const dos = new Date(hoy); dos.setFullYear(dos.getFullYear() - 2); const H = hijas(id);
      for (const e of (D.esc || []).filter((e) => e.fecha && new Date(e.fecha) >= dos && (e.soc === id || H.some((x) => x.id === e.soc)) && /aportaci|compraventa|ampliaci/i.test(e.acto || e.tipo || ''))) out.push({ a: e.soc, esc: e.id, via: 'Operación de los dos últimos años', txt: `${e.acto || e.tipo} (${new Date(e.fecha).toLocaleDateString('es-ES')}, protocolo ${e.protocolo || '—'}). Las operaciones de los dos años anteriores al concurso que perjudiquen a los acreedores se pueden anular (acción rescisoria, arts. 226–228 TRLC); con sociedades del grupo el perjuicio se presume.`, g: 3 });
      const otras = soc.filter((x) => x.id !== id && x.documentada && comun(c, x)); if (otras.length) out.push({ a: 'admin', via: 'Administrador común', txt: `Si el concurso se califica culpable, quien administra puede quedar inhabilitado de 2 a 15 años y responder del déficit (arts. 455 y 456 TRLC). Tendría que dejar de administrar también ${otras.map((x) => x.corto).join(', ')}.`, g: 3 });
      out.push({ a: 'familia', via: 'Garantías personales', txt: 'Si la familia u otras sociedades han avalado deudas, el acreedor irá contra ellas. Sin el detalle de avales no se puede medir: es lo primero que hay que pedir.', g: 2 });
      return out;
    }
    return { peso, pesoBase, promotora, esPromotora, notaPromotora, origen, puntos, matriz, estres, situacion, cae, vias, corto, saldoG };
  }
  Motor.ORIGEN = ORIGEN; raiz.A360Motor = Motor;
  if (typeof module === 'object' && module && module.exports) module.exports = Motor;
})(typeof window !== 'undefined' ? window : globalThis);
