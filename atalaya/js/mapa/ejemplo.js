/* Atalaya 360° · Mapa societario · grupos de ejemplo (todo inventado)
 * Genera los documentos de un mapa societario ficticio («colección/id» → datos) con la misma forma que guarda el mapa.
 * Lo usan la empresa modelo (Valdenorte, en el navegador) y server/generar-semilla-demo.mjs para la cuenta de demostración.
 * Sin NIF ni domicilios: los nombres de personas y sociedades son inventados y todo lleva la marca «(ejemplo)».
 * Las cifras de cuentas e inmuebles son de ejemplo, para enseñar el mapa; no salen de ninguna empresa real.
 * Funciona en el navegador (window.A360) y en Node (globalThis.A360, cargado con vm).
 */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.A360 = G.A360 || {});

  // Página de escritura de ejemplo, dibujada, con el pasaje del riesgo marcado
  function pagina(titulo, pasaje, n) {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const lineas = []; for (let i = 0; i < 26; i++) { const y = 150 + i * 26; if (i >= 11 && i <= 13) continue; lineas.push(`<rect x="70" y="${y}" width="${380 + ((i * 37) % 80)}" height="7" rx="3" fill="#c9c4b8"/>`); }
    const pal = String(pasaje).match(/.{1,58}(\s|$)/g) || [pasaje];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 820"><rect width="600" height="820" fill="#fbfaf6"/><text x="300" y="70" text-anchor="middle" font-family="Georgia" font-size="15" fill="#333">${esc(titulo)}</text><text x="300" y="98" text-anchor="middle" font-family="Georgia" font-size="11" fill="#777">DOCUMENTO DE EJEMPLO · DATOS INVENTADOS</text>${lineas.join('')}<rect x="60" y="430" width="480" height="${pal.length * 20 + 18}" fill="#fff36a" opacity=".55" rx="4"/>${pal.map((l, i) => `<text x="72" y="${452 + i * 20}" font-family="Georgia" font-size="13" fill="#222">${esc(l.trim())}</text>`).join('')}<text x="300" y="790" text-anchor="middle" font-family="Georgia" font-size="11" fill="#777">Página ${n}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* Variantes. Papeles: cab (cabecera o sociedad familiar), op (operativa), co (comercial con socio externo),
     ex (opcional, otra participada) y lo (aparece en las cuentas, sin escrituras). k: escala de las cifras. */
  const VAR = {
    modelo: {
      contexto: 'grupo familiar de la empresa modelo (todos los datos son de ejemplo)',
      personas: [['ramon', 'Ramón', 'Ramón Valdés'], ['javier', 'Javier', 'Javier Valdés'], ['lucia', 'Lucía', 'Lucía Valdés']],
      cab: { id: 'patrimonial', nombre: 'Inmuebles Valdés, S.L.', corto: 'Inmuebles Valdés', capital: 60000, participaciones: 6000, nominal: 10, admin: 'Ramón Valdés', papel: 'Sociedad patrimonial de la familia: tiene la nave', socios: [['ramon', 50], ['javier', 25], ['lucia', 25]] },
      op: { id: 'valdenorte', nombre: 'Valdenorte Estructuras y Montajes, S.L.', corto: 'Valdenorte', capital: 300000, participaciones: 30000, nominal: 10, admin: 'Ramón Valdés', papel: 'Sociedad operativa: estructuras metálicas y montajes', socios: [['ramon', 60], ['javier', 20], ['lucia', 20]] },
      co: { id: 'montajes', nombre: 'Montajes Valdenorte Norte, S.L.', corto: 'Montajes Norte', capital: 30000, participaciones: 3000, nominal: 10, admin: 'Javier Valdés', papel: 'Sociedad comercial y de montaje en el norte', socios: [['@op', 60], ['@cab', 15], ['Tomás Ejemplo', 25]] },
      lo: { id: 'logistica', nombre: 'Valdenorte Logística, S.L.', corto: 'Valdenorte Logística', papel: 'Aparece en las cuentas, pero no hay escrituras', socios: [['@op', null, 'Valdenorte (según la familia)']] },
      k: 1
    },
    teralba: {
      contexto: 'grupo empresarial de demostración (todos los datos son de ejemplo)',
      personas: [['elena', 'Elena', 'Elena Teralba Ejemplo'], ['mario', 'Mario', 'Mario Teralba Ejemplo'], ['sofia', 'Sofía', 'Sofía Teralba Ejemplo']],
      cab: { id: 'holding', nombre: 'Grupo Teralba Industrial, S.L.', corto: 'Grupo Teralba', capital: 240000, participaciones: 24000, nominal: 10, admin: 'Elena Teralba Ejemplo', papel: 'Sociedad dominante del grupo', socios: [['elena', 50], ['mario', 30], ['sofia', 20]] },
      op: { id: 'distribucion', nombre: 'Teralba Distribución, S.L.', corto: 'Teralba Distribución', capital: 120000, participaciones: 12000, nominal: 10, admin: 'Mario Teralba Ejemplo', papel: 'Filial operativa: distribución', socios: [['@cab', 100]] },
      co: { id: 'agro', nombre: 'Teralba Agroalimentaria, S.L.', corto: 'Teralba Agro', capital: 90000, participaciones: 9000, nominal: 10, admin: 'Elena Teralba Ejemplo', papel: 'Filial con un socio externo', socios: [['@cab', 80], ['Cooperativa del Valle (ejemplo)', 20, null, true]] },
      ex: { id: 'turismo', nombre: 'Teralba Turismo Rural, S.L.', corto: 'Teralba Turismo', capital: 60000, participaciones: 6000, nominal: 10, admin: 'Sofía Teralba Ejemplo', papel: 'Filial de turismo rural', socios: [['@cab', 60], ['Rafael Ejemplo', 40]] },
      lo: { id: 'servicios', nombre: 'Teralba Servicios Comunes, S.L.', corto: 'Teralba Servicios', papel: 'Aparece en las cuentas, pero no hay escrituras', socios: [['@cab', null, 'Grupo Teralba (según la familia)']] },
      k: 1.4
    },
    brezovia: {
      contexto: 'grupo familiar de demostración (todos los datos son de ejemplo)',
      personas: [['andres', 'Andrés', 'Andrés Brezo Ejemplo'], ['lucia', 'Lucía', 'Lucía Brezo Ejemplo'], ['marta', 'Marta', 'Marta Brezo Ejemplo'], ['pablo', 'Pablo', 'Pablo Brezo Ejemplo']],
      cab: { id: 'patrimonial', nombre: 'Brezovia Patrimonial, S.L.', corto: 'Brezovia Patrimonial', capital: 120000, participaciones: 12000, nominal: 10, admin: 'Andrés Brezo Ejemplo', papel: 'Cabecera del grupo: tiene las participaciones de la familia', socios: [['andres', 45], ['lucia', 45], ['marta', 5], ['pablo', 5]], valor: [2400000, 3100000] },
      op: { id: 'mecanizados', nombre: 'Mecanizados Brezovia, S.L.', corto: 'Mecanizados Brezovia', capital: 300000, participaciones: 30000, nominal: 10, admin: 'Andrés Brezo Ejemplo', papel: 'Sociedad operativa: mecanizado de precisión', socios: [['@cab', 80], ['andres', 10], ['Inversiones Vega, S.L. (ejemplo)', 10, null, true]] },
      co: { id: 'comercial', nombre: 'Brezovia Comercial, S.L.', corto: 'Brezovia Comercial', capital: 60000, participaciones: 6000, nominal: 10, admin: 'Marta Brezo Ejemplo', papel: 'Sociedad comercial', socios: [['@op', 60], ['@cab', 15], ['Tomás Ruiz Ejemplo', 25]] },
      lo: { id: 'logistica', nombre: 'Brezovia Logística, S.L.', corto: 'Brezovia Logística', papel: 'Aparece en las cuentas, pero no hay escrituras', socios: [['@cab', null, 'Brezovia Patrimonial (según la familia)']] },
      k: 0.6
    }
  };

  A.ejemploMapa = function (clave) {
    const v = VAR[clave] || VAR.modelo, out = {}, put = (ruta, d) => { out[ruta] = d; };
    const r0 = (x) => (x == null ? null : Math.round(x * v.k / 1000) * 1000);
    const per = Object.fromEntries(v.personas.map(([id, n, c]) => [id, c]));
    const roles = ['cab', 'op', 'co', 'ex', 'lo'].filter((r) => v[r]);
    const idDe = (r) => v[r.slice(1)].id, nomDe = (r) => v[r.slice(1)].nombre;
    for (const [id, nombre, completo] of v.personas) put('personas/' + id, { id, nombre, completo, familia: true });
    for (const r of roles) {
      const s = v[r], doc = r !== 'lo', total = s.participaciones || 0;
      const socios = s.socios.map(([q, pct, nota, soc]) => {
        if (String(q).startsWith('@')) return { nombre: nota || nomDe(q), pct, part: pct != null && total ? Math.round(total * pct / 100) : null, tipo: doc ? 'grupo' : 'sin_papel', ref: idDe(q) };
        if (per[q]) return { nombre: per[q], pct, part: total ? Math.round(total * pct / 100) : null, tipo: 'familia', ref: q };
        return { nombre: q, pct, part: total ? Math.round(total * pct / 100) : null, tipo: 'tercero', ref: null, es_sociedad: !!soc };
      });
      put('sociedades/' + s.id, Object.assign({ id: s.id, nombre: s.nombre, corto: s.corto, cif: '', domicilio: '', registro: '', capital: s.capital || null, participaciones: s.participaciones || null, nominal: s.nominal || null, admin: s.admin || '', admin_cargo: s.admin ? 'administración única' : '', papel: s.papel, documentada: doc, socios },
        r === 'cab' ? { patrimonial: clave !== 'teralba' } : {}, s.valor ? { valor: { bajo: s.valor[0], alto: s.valor[1], base: 'Valor orientativo de ejemplo por patrimonio neto ajustado.' } } : {}));
    }
    const C = v.cab, O = v.op, M = v.co, X = v.ex;
    const ext = M.socios.find(([q]) => !String(q).startsWith('@') && !per[q]);
    const R = [
      ['r1', C.id, 'rojo', 'grupo', 'Libro registro de socios sin actualizar', 'La última transmisión de participaciones entre familiares no está anotada en el libro registro de socios.', 'Sin libro al día no se acredita quién es socio (art. 104 LSC) y la transmisión puede discutirse.', 'Completar el libro registro de socios y legalizarlo.', 'libros', 'Titularidad y libro de socios', 'Escritura de transmisión 1.234/2023 (ejemplo)', 3, 'Se transmiten participaciones entre miembros de la familia, numeradas en la escritura.', 88],
      ['r2', O.id, 'ambar', 'fisura', 'Préstamo dentro del grupo sin contrato ni interés', `${O.corto} presta dinero a ${C.corto} sin contrato escrito ni interés pactado.`, 'Operación vinculada que Hacienda puede ajustar a valor de mercado (art. 18 LIS).', 'Firmar un contrato de préstamo con interés de mercado y aprobarlo en junta.', 'vinculadas', 'Operaciones vinculadas', 'Cuentas anuales 2025 (ejemplo)', 12, 'Créditos a empresas del grupo, sin devengo de intereses.', 72],
      ['r3', O.id, 'ambar', 'fisura', 'El administrador cobra y los estatutos dicen que el cargo es gratuito', `${O.admin} cobra una nómina como administrador, pero los estatutos dicen que el cargo es gratuito.`, 'El gasto puede no ser deducible y la retribución no tiene base estatutaria (art. 217 LSC).', 'Modificar los estatutos y fijar el importe máximo en junta.', 'retribucion', 'Estatutos y capital', 'Escritura de constitución 456/2008 (ejemplo)', 5, 'Artículo 12. El cargo de administrador será gratuito.', 66],
      ['r4', M.id, 'rojo', 'fisura', 'Socio externo sin pacto de socios', `${ext ? ext[0] : 'Un socio externo'} tiene el ${ext ? ext[1] : 25} % y no consta pacto de socios sobre salida, valoración o arrastre.`, 'Una salida o un desacuerdo bloquea decisiones que exigen mayoría reforzada.', 'Negociar un pacto de socios y reflejar en estatutos lo que proceda.', 'transmision', 'Estatutos y pactos', 'Escritura de ampliación 789/2021 (ejemplo)', 4, 'El socio externo suscribe las nuevas participaciones numeradas en la escritura.', 80],
      ['r5', M.id, 'ambar', 'fisura', 'Cuentas de 2024 sin depositar', 'No consta el depósito de las cuentas de 2024 en el Registro Mercantil.', 'Cierre de la hoja registral y posible sanción (art. 282 LSC).', 'Aprobar y depositar las cuentas pendientes.', 'cuentas', 'Cuentas y depósito', 'Nota simple de ejemplo', 1, 'Último depósito de cuentas: ejercicio 2023.', 58],
      ['r6', C.id, 'verde', 'fisura', 'Poder general amplio a una persona que ya no trabaja en el grupo', 'Sigue vigente un poder general de 2015 a un antiguo director financiero.', 'Puede seguir obligando a la sociedad aunque ya no trabaje en ella.', 'Revocar el poder ante notario e inscribir la revocación.', 'administracion', 'Poderes y administración', 'Escritura de poder 321/2015 (ejemplo)', 2, 'Se confieren al apoderado las más amplias facultades de administración y disposición.', 35]
    ];
    for (const [id, soc, nivel, alcance, titulo, que, porque, accion, tema, area, doc, pag, pasaje, peso] of R)
      put('riesgos/' + id, { id, soc, nivel, alcance, titulo, que, porque, accion, tema, area, quien: 'Abogado o asesoría', estado: 'abierto', peso, fuente: doc, ev: { nombre: doc, pagina: pag, img: pagina(doc, pasaje, pag) } });
    // Cuentas de ejemplo: la operativa tres años, la comercial dos y la cabecera uno (balance y resultado coherentes entre sí)
    const cta = (soc, ej, o) => put(`cuentas/${soc}_${ej}`, Object.assign({ soc, ejercicio: ej, estado: ej < 2026 ? 'cerrado' : 'provisional', fuente: 'Cuentas de ejemplo' }, Object.fromEntries(Object.entries(o).map(([k, x]) => [k, k === 'empleados' ? Math.max(1, Math.round(x * v.k)) : r0(x)]))));
    [[2023, 6200000, 420000, 274000, 1934000, 48], [2024, 6650000, 500000, 338500, 2272500, 52], [2025, 7100000, 570000, 396000, 2668500, 55]].forEach(([ej, cifra, rex, neto, pn, emp]) => cta(O.id, ej, { cifra_negocios: cifra, aprovisionamientos: -cifra * 0.5, gastos_personal: -cifra * 0.255, otros_gastos: -cifra * 0.127, amortizacion: -220000, resultado_explotacion: rex, gastos_financieros: -55000, resultado_antes_impuestos: rex - 55000, impuesto: -(rex - 55000 - neto), resultado_neto: neto, resultado: neto, activo_total: pn + 1980000, activo_no_corriente: 1950000, existencias: 760000, deudores: 1180000, creditos_grupo: 160000, tesoreria: 300000, capital: O.capital, reserva_legal: O.capital * 0.2, otras_reservas: pn - O.capital * 1.2 - neto, patrimonio_neto: pn, deudas_lp: 820000, deudas_cp: 430000, acreedores: 730000, empleados: emp }));
    [[2024, 1900000, 65000, 44000, 228000, 9], [2025, 2050000, 74000, 51500, 279500, 10]].forEach(([ej, cifra, rex, neto, pn, emp]) => cta(M.id, ej, { cifra_negocios: cifra, aprovisionamientos: -cifra * 0.76, gastos_personal: -cifra * 0.137, otros_gastos: -cifra * 0.058, amortizacion: -15000, resultado_explotacion: rex, gastos_financieros: -8000, resultado_antes_impuestos: rex - 8000, impuesto: -(rex - 8000 - neto), resultado_neto: neto, resultado: neto, activo_total: 870000, tesoreria: 95000, deudores: 450000, existencias: 240000, capital: M.capital, reserva_legal: M.capital * 0.14, otras_reservas: pn - M.capital * 1.14 - neto, patrimonio_neto: pn, deudas_cp: 170000, acreedores: 420500, empleados: emp }));
    cta(C.id, 2025, { cifra_negocios: 310000, otros_gastos: -60000, amortizacion: -45000, resultado_explotacion: 205000, ingresos_financieros: 290000, gastos_financieros: -20000, resultado_antes_impuestos: 475000, impuesto: -40000, resultado_neto: 435000, resultado: 435000, activo_total: 3200000, activo_no_corriente: 2900000, inversiones_inmobiliarias: 1600000, tesoreria: 220000, capital: C.capital, reserva_legal: C.capital * 0.2, otras_reservas: 2879000 - C.capital * 1.2 - 435000, patrimonio_neto: 2879000, deudas_grupo: 160000, deudas_lp: 120000, empleados: 1 });
    // Inmuebles de ejemplo, sin dirección real
    put('inmuebles/nave', { id: 'nave', soc: C.id, nombre: 'Nave industrial (ejemplo)', direccion: 'Polígono industrial (dirección de ejemplo)', superficie: 2400, valor_compra: r0(950000), valor_libros: r0(1100000), valor_catastral: r0(610000), mercado: { bajo: r0(1300000), alto: r0(1550000), fuente: 'Estimación de ejemplo por comparables' } });
    put('inmuebles/local', { id: 'local', soc: C.id, nombre: 'Local comercial (ejemplo)', direccion: 'Centro urbano (dirección de ejemplo)', superficie: 180, valor_compra: null, indicio_compra: { importe: r0(240000), base: 'Impuesto pagado en la escritura de aportación (ejemplo)' }, valor_libros: r0(500000), valor_catastral: r0(160000), mercado: { bajo: r0(380000), alto: r0(430000), fuente: 'Estimación de ejemplo por comparables' } });
    [['f1', v.lo.id, 'Escritura de constitución y estatutos vigentes', 'Incorporar la sociedad al mapa con sus socios reales', 'alta'], ['f2', M.id, 'Pacto de socios, si existe', 'Ver acuerdos sobre transmisión, valoración y salida', 'alta'], ['f3', C.id, 'Libro registro de socios', 'Cuadro de socios oficial', 'alta'], ['f4', O.id, `Contrato del préstamo a ${C.corto}`, 'Documentar la operación vinculada', 'media']]
      .forEach(([id, soc, documento, para, prioridad]) => put('faltantes/' + id, { id, soc, documento, para, prioridad, motivo: 'Ejemplo', estado: 'pendiente' }));
    put('faltantes/f5', { id: 'f5', soc: O.id, documento: 'Escritura de constitución', para: 'Estatutos y socios fundadores', prioridad: 'alta', motivo: 'Ejemplo', estado: 'recibido', archivo: `Constitución ${O.corto} (ejemplo).pdf` });
    [['e1', C.id, `Constitución ${C.corto} (ejemplo)`, '2008-03-10', '111/2008'], ['e2', O.id, `Constitución ${O.corto} (ejemplo)`, '2008-05-20', '456/2008'], ['e3', C.id, 'Transmisión de participaciones 1.234-2023 (ejemplo)', '2023-06-15', '1.234/2023'], ['e4', M.id, 'Ampliación de capital 789-2021 (ejemplo)', '2021-02-02', '789/2021']].concat(X ? [['e5', X.id, `Constitución ${X.corto} (ejemplo)`, '2015-09-01', '222/2015']] : [])
      .forEach(([id, soc, nombre, fecha, protocolo]) => put('escrituras/' + id, { soc, nombre, fecha, protocolo }));
    [['d1', C.id, '10/03/2008', 'Escritura de constitución', '111/2008', `Constitución de ${C.corto} (ejemplo).`], ['d2', O.id, '20/05/2008', 'Escritura de constitución', '456/2008', 'Constitución; el art. 12 dice que el cargo de administrador es gratuito (ejemplo).'], ['d3', M.id, '02/02/2021', 'Ampliación de capital', '789/2021', 'Entra un socio externo (ejemplo).'], ['d4', C.id, '15/06/2023', 'Transmisión de participaciones', '1.234/2023', 'Transmisión de participaciones entre familiares (ejemplo).']]
      .forEach(([id, soc, fecha, tipo, ref, resumen]) => put('docsoc/' + id, { soc, fecha, tipo, ref, resumen }));
    put('movimientos/m1', { id: 'm1', soc: C.id, titulo: 'Poner al día el libro registro de socios', detalle: 'Anotar la transmisión de 2023 y legalizar el libro.', plazo: 'Este mes', estado: 'pendiente', riesgos: ['r1'] });
    put('movimientos/m2', { id: 'm2', soc: O.id, titulo: 'Contrato de préstamo dentro del grupo', detalle: 'Contrato con interés de mercado y aprobación en junta.', plazo: '30 días', estado: 'en marcha', riesgos: ['r2'] });
    put('tributaria/t1', { id: 't1', titulo: 'Operaciones vinculadas sin documentar', calificacion: 'prioridad', estado: 'pendiente', plazo: '60 días', dias: 60, socs: [O.id, C.id], situacion: 'Préstamo dentro del grupo sin contrato ni interés (ejemplo).', porque: 'Es de lo primero que se revisa en una comprobación.', solucion: 'Contrato, interés de mercado y, si procede, modelo 232.', norma: 'Art. 18 LIS', documentos: ['Contrato de préstamo', 'Cálculo del interés'] });
    put('tributaria/t2', { id: 't2', titulo: 'Retribución del administrador sin base estatutaria', calificacion: 'revisar', estado: 'pendiente', plazo: '90 días', dias: 90, socs: [O.id], situacion: 'Nómina de administrador con cargo gratuito en estatutos (ejemplo).', porque: 'Puede discutirse la deducibilidad del gasto.', solucion: 'Modificación estatutaria y acuerdo de junta.', norma: 'Art. 15.e LIS; art. 217 LSC' });
    put('estrategias/es1', { id: 'es1', titulo: `Grupo fiscal entre ${C.corto} y sus participadas (ejemplo)`, objetivo: 'Ahorro fiscal', que: 'Si la cabecera tiene al menos el 75 % de una sociedad, pueden tributar juntas y compensar resultados.', hoy: 'Hipótesis de ejemplo: falta estudiar el efecto con las cuentas de todas las sociedades.', requisitos: ['≥ 75 % durante todo el ejercicio', 'Mismo cierre de ejercicio'], pasos: ['Cálculo con la asesoría', 'Acuerdo de las juntas', 'Comunicación a Hacienda antes del inicio del ejercicio'], ojo: 'Hipótesis de ejemplo: a validar con la asesoría.', cuadro: [{ indicador: 'Sociedades en el grupo fiscal', hoy: '0', con: 'Según participación', dif: '' }], ahorro: 0 });
    put('config/general', { ejemplo: true, contexto: v.contexto, cabecera: C.id, creada: '2026-01-01T00:00:00.000Z' });
    return out;
  };
  A.ejemploMapa.VARIANTES = Object.keys(VAR);
  A.ejemploMapa.pagina = pagina;
})();
