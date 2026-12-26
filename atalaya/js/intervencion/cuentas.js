/* Atalaya 360° · Auditoría integral · Las cuentas del cliente
   La foto 360, «¿Dónde está el dinero?», el diagnóstico y las propuestas leen aquí. Si el cliente es un grupo, son las de TODAS sus
   sociedades, cada una con su documento, y su suma; nunca solo la de su ficha. Nada del simulador ni escrito a mano (foto-datos.js).
   V.cuentas() → { es, modelo, nombre, sector, actividad, soc: [{ id, n, sector, serie, fuente }], sin: [sociedades sin cuentas], sinDoc,
     an: análisis del dinero, porSoc: [{ s, an }], c: cifras (como A.cifras), hechos } */
(function () {
  const A = window.Atalaya, V = A.interv, I = V.int, J = A.conjunto, { $, esc, pl, toast } = I, P = () => A.platform;
  let memo = null;
  const sectorN = (k) => (k && A.SECTORS && A.SECTORS[k] ? A.SECTORS[k].nombre : k || '');
  const leer = async () => {
    const F = A.foto, act = P() && P().empresas ? P().empresas.activa() : null; if (!act || !F || !F.leer) return { es: false, soc: [], sin: [], sinDoc: [], an: null, porSoc: [], c: { sinDatos: true, socs: [] }, hechos: [], nombre: '', sector: '' };
    const x = await F.leer(act.id, { sinRespuestas: true, conjunto: !act.grupo }), r = F.construir(Object.assign({}, x.d, act.grupo ? {} : { solo: null })), sec = (s) => sectorN((x.d.sociedades.find((y) => y.id === s.id) || {}).sector);
    const soc = r.sociedades.filter((s) => (r.series[s.id] || []).length).map((s) => ({ id: s.id, n: s.n, sector: sec(s), serie: r.series[s.id], fuente: s.fuente, anio: s.anio })).sort((a, b) => (b.serie[b.serie.length - 1].activo || 0) - (a.serie[a.serie.length - 1].activo || 0));
    return { es: !act.grupo && (act.tipoCliente === 'grupo' || r.sociedades.length > 1), modelo: x.modelo, id: act.id, nombre: act.nombre, sector: sectorN(act.sector) || [...new Set(soc.map((s) => s.sector).filter(Boolean))].join(' y '), sectorPuesto: !!act.sector, actividad: act.actividad || '', todas: r.sociedades.map((s) => s.n), soc, sin: r.sinCuentas, sinDoc: x.sinDoc, an: J.analisis(soc), porSoc: soc.map((s) => ({ s, an: J.analisis([s]) })), c: J.cifras(soc), hechos: r.hechos, pilares: r.pilares, primero: r.primero };
  };
  V.cuentas = (denuevo) => { const k = P() && P().empresaId ? P().empresaId() : ''; if (!denuevo && memo && memo.k === k && Date.now() - memo.t < 15000) return memo.p; const p = leer(); memo = { k, t: Date.now(), p }; p.catch(() => { memo = null; }); return p; };

  const eur = J.eur, sd = (v) => (v == null ? 'Sin dato' : eur(v)); V.sinDato = sd;
  // La deuda de la suma; si de alguna sociedad no consta, la de las demás y cuál falta
  V.deudaTxt = (c) => (c.deuda != null ? eur(c.deuda) : c.deudaDe ? `${eur(c.deudaDe.v)} (sin ${J.lista(c.deudaDe.sin)})` : 'Sin dato');
  // De dónde salen las cifras, en una frase
  V.deQuien = (K) => { const c = K.c; if (c.sinDatos) return ''; return K.es ? `Suma de ${c.n === 1 ? 'una sociedad' : c.n + ' sociedades'} con cuentas de ${c.anio}: ${J.lista(c.socs)}.${c.otras.length ? ` Con cuentas de otro año y fuera de la suma: ${J.lista(c.otras)}.` : ''}${K.sin.length ? ` Sin cuentas: ${J.lista(K.sin)}.` : ''} No se descuenta lo que se venden o se deben entre ellas.` : `Cuentas de ${c.anio}${K.soc[0] && K.soc[0].fuente ? ' · ' + K.soc[0].fuente : ''}.`; };
  // Las sociedades, una por fila: cinco columnas
  V.filasSociedades = (K) => K.soc.map((s) => { const u = s.serie[s.serie.length - 1], de = u.deudaCP == null || u.deudaLP == null ? null : u.deudaCP + u.deudaLP; return { s, anio: u.anio, v: [sd(u.ventas), sd(u.resultado), sd(u.caja), sd(de)], fuente: u.fuente }; });
  // El sector, siempre a la vista; si falta, se elige aquí
  V.sectorHTML = (K) => `<div class="iv-sector"><span>${K.es ? pl(K.todas.length, 'sociedad', 'sociedades') + ' · ' : ''}Sector: <b>${esc(K.sector || 'sin indicar')}</b>${K.actividad ? ` · ${esc(K.actividad)}` : ''}</span>${K.modelo || K.sectorPuesto || !A.SECTORS ? '' : `<select class="input small" id="ivSector" aria-label="Sector de la empresa"><option value="">Elegir el sector…</option>${Object.keys(A.SECTORS).map((k) => `<option value="${k}">${esc(A.SECTORS[k].nombre)}</option>`).join('')}</select>`}</div>`;
  V.sectorOir = (host) => { const s = $('#ivSector', host); if (s) s.onchange = async () => { const e = P().empresas.lista().find((x) => x.id === P().empresaId()); if (!e || !s.value) return; e.sector = s.value; try { await P().empresas.guardar(); memo = null; I.render(); toast('Sector guardado en la ficha de la empresa.'); } catch (x) { e.sector = ''; toast('No se ha guardado: ' + x.message, 'warn'); } }; };
  V.tablaSociedades = (K) => (K.es && K.soc.length ? `<div class="rp-tw"><table class="sv-tab"><thead><tr><th>Sociedad</th><th>Ventas</th><th>Resultado</th><th>Dinero en bancos</th><th>Deuda</th></tr></thead><tbody>${V.filasSociedades(K).map((x) => `<tr><td title="${esc(x.fuente || '')}"><b>${esc(x.s.n)}</b><br><small class="muted">${[x.s.sector, x.anio].filter(Boolean).map(esc).join(' · ')}</small></td>${x.v.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}${K.c.n > 1 ? `<tr class="iv-suma"><td><b>Las ${K.c.n} de ${K.c.anio}, juntas</b></td>${[sd(K.c.ventas), sd(K.c.resultado), sd(K.c.caja), V.deudaTxt(K.c)].map((v) => `<td><b>${esc(v)}</b></td>`).join('')}</tr>` : ''}</tbody></table></div>` : '');

  /* Lo que necesita el control de calidad de cada informe (js/calidad.js). Se guarda con la auditoría */
  V.calidadDe = (clave, K, extra) => ({ leer: () => (I.st().calidad || {})[clave] || null, guardar: (x) => { const S = I.st(); S.calidad = S.calidad || {}; if (x) S.calidad[clave] = x; else delete S.calidad[clave]; I.guardar(); }, datos: () => Object.assign({ empresa: I.empresa(), sector: K ? K.sector : '', sociedades: K && K.es ? K.todas : [], modelo: !!(P() && P().modelo && P().modelo.activa && P().modelo.activa()) }, extra), aprobado: extra && extra.alAprobar });
})();
