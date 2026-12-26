/* Atalaya 360° · La foto · de dónde salen sus datos
   REGLA: en una cuenta en la que se trabaja no entra ningún dato del simulador. Cada cifra sale de un documento:
   · las cuentas oficiales de cada sociedad en el mapa societario, con su fuente y su página;
   · o unas cuentas subidas desde un archivo, con el nombre del archivo y la fecha (fila del histórico con «doc»: js/financials.js).
   Lo escrito a mano, lo dictado, lo calculado por el simulador y lo cargado antes de guardar el documento no se usa: se dice
   que falta su documento (sinDoc). La empresa modelo enseña sus cuentas ficticias y lo dice.
   A.foto.leer(id, { sinRespuestas, conjunto: todas las sociedades del grupo aunque se esté en una }) → { d: datos para A.foto.construir, g: respuestas y fotos, dueno, modelo, nombre, grupo, sinDoc } */
(function () {
  const A = window.Atalaya, F = (A.foto = A.foto || {});
  const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, ' ').replace(/[.,]/g, '').replace(/\b(slu|sl|sau|sa|sociedad limitada|sociedad anonima)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  F.LSK = 'atalaya.foto.modelo';
  F.conDocumento = (a) => !!(a && a.doc && !a.doc.mano && a.doc.nombre);
  // ¿Se está dentro de una sociedad de un grupo, y no en su ficha ni en la vista de grupo?
  F.dentro = (e) => { const VG = A.vistaGrupo; if (!e || !e.id || e.modelo || e.virtual || !VG || !VG.disponible(e.id) || VG.esVista(e.id)) return false; const c = VG.cabecera(e.id); return !!c && c.id !== e.id; };
  F.leer = async (id, op) => {
    op = op || {}; const P = A.platform, VG = A.vistaGrupo, act = (id && id !== P.empresaId() ? P.empresas.lista().find((e) => e.id === id) : P.empresas.activa()) || { id: id || 'principal' }, modelo = !!act.modelo;
    const grupo = !modelo && !!(VG && VG.disponible(act.id)), todo = grupo && (VG.esVista(act.id) || !!op.conjunto), cab = grupo ? VG.cabecera(act.id) : null, dueno = cab ? cab.id : act.id, L = todo ? VG.sociedades(act.id) : [cab && cab.id === act.id ? cab : act];
    const mapa = (!P.puede || P.puede('mapa')) && A.nota && A.nota.leerMapa ? await A.nota.leerMapa(dueno) : null, M = ((mapa && mapa.sociedades) || []).map((s) => Object.assign({}, s)), dentro = M.filter((s) => !s.fuera_grupo), sinDoc = []; let solo = null;
    const sims = await Promise.all(L.map((e) => P.loadDataOf('simulador', e.id)));
    L.forEach((e, i) => {
      const h = (sims[i] && sims[i].historico) || null, filas = h && (modelo || !h.ejemplo) ? h.anios || [] : [], con = modelo ? filas.map((a) => Object.assign({}, a, { doc: a.doc || { nombre: `Cuentas ficticias de ${a.anio}` } })) : filas.filter(F.conDocumento), noms = [e.nombre, e.sociedadNombre].map(nrm).filter(Boolean);
      let s = M.find((x) => e.mapaSoc && x.id === e.mapaSoc) || M.find((x) => noms.includes(nrm(x.nombre)) || noms.includes(nrm(x.corto)));
      const oficiales = s && ((mapa && mapa.cuentas) || []).some((c) => c && c.soc === s.id), sueltas = modelo || oficiales ? [] : filas.filter((a) => !F.conDocumento(a) && +a.ventas > 0).map((a) => +a.anio);
      if (sueltas.length) sinDoc.push({ n: e.sociedadNombre || e.nombre, anios: sueltas.sort() });
      if (!s) {
        // Un cliente con mapa que todavía no se ha dado de alta como grupo no es una sociedad más de su propio mapa
        if (dentro.length && !con.length && (!grupo || e.cliente)) return;
        s = { id: 'e-' + e.id, nombre: e.sociedadNombre || e.nombre }; M.push(s);
      }
      s.emp = e.id; if (e.sector) s.sector = e.sector; if (e.actividad) s.actividad = e.actividad; s.historico = con.length ? { anios: con } : null; if (grupo && !todo) solo = s.id;
    });
    if (grupo && !todo && !solo) solo = 'ninguna';
    let g = null; if (!op.sinRespuestas) { if (modelo) { try { g = JSON.parse(localStorage.getItem(F.LSK)); } catch (e) { g = null; } } else g = await P.loadDataOf('foto', dueno, { estricto: true }); }
    g = Object.assign({ v: 1, respuestas: {}, fotos: [] }, g || {});
    return { d: { sociedades: M, cuentas: (mapa && mapa.cuentas) || [], riesgos: (mapa && mapa.riesgos) || [], faltantes: (mapa && mapa.faltantes) || [], solo }, g, dueno, modelo, nombre: todo ? cab.nombreGrupo || VG.nombreGrupo() : (grupo && act.sociedadNombre) || act.nombre, grupo: todo, act, sinDoc };
  };
  // Hechos probados de una empresa, para sus notas (js/notas.js) y sus prioridades: sin declaraciones ni datos sin documento
  F.hechosDe = async (id) => { const x = await F.leer(id, { sinRespuestas: true }); return F.construir(x.d).hechos.filter((h) => !h.declarado && !h.menor); };
})();
