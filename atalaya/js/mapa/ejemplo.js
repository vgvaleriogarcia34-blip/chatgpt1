/* Atalaya 360° · Mapa societario · grupos de ejemplo (todo inventado)
 * Genera los documentos de un mapa societario ficticio («colección/id» → datos) con la misma forma que guarda el mapa.
 * Lo usan la empresa modelo (Valdenorte, en el navegador: grupoValdenorte, hecho a mano) y server/generar-semilla-demo.mjs
 * para la cuenta de demostración (variantes teralba y brezovia, con el generador por papeles).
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

  // Página de escritura de ejemplo guardada como en el mapa («paginas/<escritura>_<n>»): texto inventado dibujado en SVG y la
  // posición de cada línea (fracciones de la página), para que el visor subraye el pasaje citado como en una escritura leída
  function paginaGuardada(esc, n, titulo, pasaje) {
    const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const relleno = ['Ante mí, el notario autorizante, comparecen las personas que se dirán, con la capacidad legal necesaria.', 'Documento de ejemplo con datos inventados: no corresponde a ninguna sociedad, persona ni notaría.', 'Los comparecientes intervienen en su propio nombre y derecho y me piden que autorice esta escritura.', 'Se incorporan a la matriz los documentos que se citan, que el notario da por reproducidos.'];
    const cuerpo = []; for (let i = 0; i < 18; i++) cuerpo.push(relleno[i % relleno.length]);
    const pal = String(pasaje).match(/.{1,70}(\s|$)/g).map((x) => x.trim());
    cuerpo.splice(8, 0, ...pal);
    const lineas = [], txt = [];
    cuerpo.forEach((t, i) => { const y = 150 + i * 24; txt.push(`<text x="60" y="${y}" font-family="Georgia" font-size="12.5" fill="#222">${esc2(t)}</text>`); lineas.push([0.1, Math.round((y - 12) / 820 * 10000) / 10000, Math.round(Math.min(0.82, t.length * 6.3 / 600) * 10000) / 10000, Math.round(17 / 820 * 10000) / 10000, t]); });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 820" width="600" height="820"><rect width="600" height="820" fill="#fbfaf6"/><text x="300" y="70" text-anchor="middle" font-family="Georgia" font-size="15" fill="#333">${esc2(titulo)}</text><text x="300" y="98" text-anchor="middle" font-family="Georgia" font-size="11" fill="#777">DOCUMENTO DE EJEMPLO · DATOS INVENTADOS</text>${txt.join('')}<text x="300" y="790" text-anchor="middle" font-family="Georgia" font-size="11" fill="#777">Página ${n}</text></svg>`;
    return { esc, n, w: 600, h: 820, img: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), lineas };
  }

  /* Variantes. Papeles: cab (cabecera o sociedad familiar), op (operativa), co (comercial con socio externo),
     ex (opcional, otra participada) y lo (aparece en las cuentas, sin escrituras). k: escala de las cifras. */
  const VAR = {
    teralba: {
      contexto: 'grupo empresarial de demostración (todos los datos son de ejemplo)', grupo: 'Grupo Teralba (ejemplo)', grupoCorto: 'Grupo Teralba',
      personas: [['elena', 'Elena', 'Elena Teralba Ejemplo'], ['mario', 'Mario', 'Mario Teralba Ejemplo'], ['sofia', 'Sofía', 'Sofía Teralba Ejemplo']],
      cab: { id: 'holding', nombre: 'Grupo Teralba Industrial, S.L.', corto: 'Grupo Teralba', capital: 240000, participaciones: 24000, nominal: 10, admin: 'Elena Teralba Ejemplo', papel: 'Sociedad dominante del grupo', socios: [['elena', 50], ['mario', 30], ['sofia', 20]] },
      op: { id: 'distribucion', nombre: 'Teralba Distribución, S.L.', corto: 'Teralba Distribución', capital: 120000, participaciones: 12000, nominal: 10, admin: 'Mario Teralba Ejemplo', papel: 'Filial operativa: distribución', socios: [['@cab', 100]] },
      co: { id: 'agro', nombre: 'Teralba Agroalimentaria, S.L.', corto: 'Teralba Agro', capital: 90000, participaciones: 9000, nominal: 10, admin: 'Elena Teralba Ejemplo', papel: 'Filial con un socio externo', socios: [['@cab', 80], ['Cooperativa del Valle (ejemplo)', 20, null, true]] },
      ex: { id: 'turismo', nombre: 'Teralba Turismo Rural, S.L.', corto: 'Teralba Turismo', capital: 60000, participaciones: 6000, nominal: 10, admin: 'Sofía Teralba Ejemplo', papel: 'Filial de turismo rural', socios: [['@cab', 60], ['Rafael Ejemplo', 40]] },
      lo: { id: 'servicios', nombre: 'Teralba Servicios Comunes, S.L.', corto: 'Teralba Servicios', papel: 'Aparece en las cuentas, pero no hay escrituras', socios: [['@cab', null, 'Grupo Teralba (según la familia)']] },
      k: 1.4
    },
    brezovia: {
      contexto: 'grupo familiar de demostración (todos los datos son de ejemplo)', grupo: 'Grupo Brezovia (ejemplo)', grupoCorto: 'Grupo Brezovia',
      personas: [['andres', 'Andrés', 'Andrés Brezo Ejemplo'], ['lucia', 'Lucía', 'Lucía Brezo Ejemplo'], ['marta', 'Marta', 'Marta Brezo Ejemplo'], ['pablo', 'Pablo', 'Pablo Brezo Ejemplo']],
      cab: { id: 'patrimonial', nombre: 'Brezovia Patrimonial, S.L.', corto: 'Brezovia Patrimonial', capital: 120000, participaciones: 12000, nominal: 10, admin: 'Andrés Brezo Ejemplo', papel: 'Cabecera del grupo: tiene las participaciones de la familia', socios: [['andres', 45], ['lucia', 45], ['marta', 5], ['pablo', 5]], valor: [2400000, 3100000] },
      op: { id: 'mecanizados', nombre: 'Mecanizados Brezovia, S.L.', corto: 'Mecanizados Brezovia', capital: 300000, participaciones: 30000, nominal: 10, admin: 'Andrés Brezo Ejemplo', papel: 'Sociedad operativa: mecanizado de precisión', socios: [['@cab', 80], ['andres', 10], ['Inversiones Vega, S.L. (ejemplo)', 10, null, true]] },
      co: { id: 'comercial', nombre: 'Brezovia Comercial, S.L.', corto: 'Brezovia Comercial', capital: 60000, participaciones: 6000, nominal: 10, admin: 'Marta Brezo Ejemplo', papel: 'Sociedad comercial', socios: [['@op', 60], ['@cab', 15], ['Tomás Ruiz Ejemplo', 25]] },
      lo: { id: 'logistica', nombre: 'Brezovia Logística, S.L.', corto: 'Brezovia Logística', papel: 'Aparece en las cuentas, pero no hay escrituras', socios: [['@cab', null, 'Brezovia Patrimonial (según la familia)']] },
      k: 0.6
    }
  };

  /* ---------- Empresa modelo: Grupo Valdenorte (todo inventado) ----------
     Valdenorte Estructuras y Montajes, S.L. (la empresa modelo de js/modelo/datos.js: 1996, 60/20/20 de la familia Valdés)
     es la cabecera y socia de diez sociedades. No es un peine: filiales casi enteras, una patrimonial compartida con la
     familia, una filial diluida por un fondo en 2025, una empresa conjunta al 50 %, dos minoritarias (35 % y 4,5 %), una
     nieta, una participación cruzada entre filiales, un socio que sale, una sociedad sin actividad y otra sin escrituras.
     Las cuentas de Valdenorte son las de la empresa modelo (Atalaya.modelo.historico(), 2023–2025); las demás cuadran
     balance y resultado con la misma regla (la deuda a corto cierra el balance). Sin NIF, domicilios, notarios ni registros. */
  const VERSION_MODELO = 2;
  function grupoValdenorte() {
    const out = {}, put = (ruta, d) => { out[ruta] = d; };
    const EJ = '(ejemplo)';
    /* Personas: la familia y los socios de fuera que tienen nodo en el mapa (familia: false) */
    const PER = [
      ['ramon', 'Ramón', 'Ramón Valdés', true, 'Fundador', 330, 50],
      ['carmen', 'Carmen', 'Carmen Ordóñez', true, 'Familia', 110, 50],
      ['lucia', 'Lucía', 'Lucía Valdés', true, 'Familia', 600, 50],
      ['javier', 'Javier', 'Javier Valdés', true, 'Familia', 870, 50],
      ['tomas', 'Tomás', 'Tomás Arango Ejemplo', false, 'Socio que sale', 95, 390],
      ['lanzal', 'Lanzal', 'Fondo Lanzal Industrial, FCR ' + EJ, false, 'Fondo', 1100, 190],
      ['nuria', 'Nuria', 'Nuria Ferreiro Ejemplo', false, 'Inversora', 960, 190],
      ['zinkora', 'Zinkora', 'Zinkora Ibérica, S.A. ' + EJ, false, 'Socio industrial', 865, 392],
      ['ing_penaclara', 'Peñaclara', 'Ingeniería Peñaclara, S.L. ' + EJ, false, 'Socio', 1085, 392]
    ];
    const per = Object.fromEntries(PER.map((p) => [p[0], p]));
    for (const [id, nombre, completo, familia, rol, x, y] of PER) put('personas/' + id, { id, nombre, completo, familia, rol, x, y });

    /* Sociedades: [id, nombre, corto, capital, participaciones, admin, cargo, papel, socios [ref o nombre, %, tipo?], x, y, extra] */
    const SOC = [
      ['valdenorte', 'Valdenorte Estructuras y Montajes, S.L.', 'Valdenorte', 300000, 30000, 'Ramón Valdés', 'presidente del consejo de administración (con Javier y Lucía Valdés)', 'Cabecera del grupo y sociedad operativa: fabrica y monta estructuras metálicas desde 1996. Es socia de diez sociedades.', [['ramon', 60], ['javier', 20], ['lucia', 20]], 600, 180, { valor: { bajo: 2600000, alto: 3300000, base: 'Valor orientativo de ejemplo: patrimonio neto ajustado y múltiplo del resultado de explotación.' } }],
      ['inmuebles', 'Inmuebles Valdés, S.L.', 'Inmuebles Valdés', 200000, 20000, 'Ramón Valdés', 'administrador único', 'Patrimonial: tiene la nave donde trabaja Valdenorte y un local alquilado. La compartió Valdenorte con Ramón y Carmen en 2015.', [['valdenorte', 70], ['ramon', 15], ['carmen', 15]], 100, 320, { patrimonial: true }],
      ['mantenimiento', 'Valdenorte Mantenimiento Industrial, S.L.', 'V. Mantenimiento', 60000, 6000, 'Lucía Valdés', 'administradora única (cargo a tres años, vencido)', 'Mantenimiento industrial con contrato anual: la línea de ingresos recurrentes. Dos directivos tienen el 10 % cada uno.', [['valdenorte', 80], ['Andrés Sopeña Ejemplo', 10], ['Marta Quirós Ejemplo', 10]], 300, 320],
      ['modulares', 'Naves Modulares Valdenorte, S.L.', 'Naves Modulares', 142860, 14286, 'Javier Valdés', 'consejero delegado (consejo con Lucía Valdés y una persona del fondo)', 'Naves modulares en kit. En 2025 entró un fondo con el 30 % y diluyó a Valdenorte del 80 % al 56 %.', [['valdenorte', 56], ['lanzal', 30], ['javier', 7], ['nuria', 7]], 900, 320],
      ['helionorte', 'Helionorte Autoconsumo, S.L.', 'Helionorte', 600000, 60000, 'Fondo Lanzal Industrial, FCR ' + EJ, 'administrador único (persona jurídica)', 'Instalaciones de autoconsumo solar. Valdenorte tiene un 4,5 %, justo por debajo del 5 %.', [['lanzal', 60], ['Comunidad energética de vecinos ' + EJ, 20.5, 's'], ['Otros socios minoritarios ' + EJ, 15], ['valdenorte', 4.5]], 1100, 320, { valor: { bajo: 520000, alto: 640000, base: 'Valor orientativo de ejemplo por la última ronda de financiación.' } }],
      ['montajes', 'Montajes Valdenorte Norte, S.L.', 'Montajes Norte', 30000, 3000, 'Javier Valdés', 'administrador único', 'Montaje y venta en el norte. Su socio del 25 % ha pedido salir y aún no hay precio.', [['valdenorte', 65], ['tomas', 25, 'sale'], ['mantenimiento', 10]], 270, 470, { valor: { bajo: 720000, alto: 900000, base: 'Valor orientativo de ejemplo: patrimonio neto ajustado y múltiplo del beneficio.' } }],
      ['logistica', 'Valdenorte Logística, S.L.', 'Valdenorte Logística', null, null, '', '', 'Aparece en las cuentas de Valdenorte (le presta 60.000 €), pero no hay escrituras.', [['valdenorte', null, 'sin_papel']], 450, 470, { documentada: false }],
      ['exteriores', 'Valdenorte Proyectos Exteriores, S.L.', 'Proyectos Exteriores', 60000, 6000, 'Ramón Valdés', 'administrador único', 'Sin actividad desde 2021. Tiene un solar y debe 95.000 € a Valdenorte. Está en causa de disolución.', [['valdenorte', 100]], 630, 470],
      ['galvanizados', 'Valdenorte Galvanizados, S.L.', 'Galvanizados', 200000, 20000, 'Ramón Valdés e Íñigo Larrauri Ejemplo', 'administradores mancomunados', 'Empresa conjunta al 50 % con un socio industrial: la línea de galvanizado que antes dependía de un solo proveedor.', [['valdenorte', 50], ['zinkora', 50]], 810, 470],
      ['penaclara', 'Peñaclara Proyectos de Ingeniería, S.L.', 'Peñaclara Proyectos', 120000, 12000, 'Ingeniería Peñaclara, S.L. ' + EJ, 'administrador único (persona jurídica)', 'Ingeniería de proyectos. Valdenorte tiene el 35 % desde 2020 y no está en su órgano de administración.', [['ing_penaclara', 45], ['valdenorte', 35], ['Luis Ordás Ejemplo', 20]], 990, 470],
      ['eolica', 'Montajes Norte Eólica, S.L.', 'Norte Eólica', 20000, 2000, 'Javier Valdés', 'administrador único', 'Nieta del grupo: mantenimiento de parques eólicos. La tiene Montajes Norte con un socio local.', [['montajes', 75], ['Servicios Eólicos del Puerto, S.L. ' + EJ, 25, 's']], 270, 610]
    ];
    const soc = Object.fromEntries(SOC.map((s) => [s[0], s]));
    const fila = (ref, pct, tipo, total) => {
      const part = pct != null && total ? Math.round(total * pct / 100) : null;
      if (tipo === 'sin_papel') return { nombre: soc[ref][1] + ' (según la familia)', pct: null, part: null, tipo: 'sin_papel', ref };
      if (soc[ref]) return { nombre: soc[ref][1], pct, part, tipo: 'grupo', ref };
      if (per[ref]) { const p = per[ref]; return { nombre: p[2], pct, part, tipo: tipo === 'sale' ? 'sale' : p[3] ? 'familia' : 'tercero', ref, es_sociedad: /S\.[AL]\.|FCR/.test(p[2]) || undefined, nota: tipo === 'sale' ? 'Ha pedido salir (requerimiento notarial de 2025): precio pendiente.' : undefined }; }
      return { nombre: ref, pct, part, tipo: 'tercero', ref: null, es_sociedad: tipo === 's' || undefined };
    };
    for (const [id, nombre, corto, capital, participaciones, admin, cargo, papel, socios, x, y, extra] of SOC) {
      put('sociedades/' + id, Object.assign({ id, nombre, corto, cif: '', domicilio: '', registro: '', capital, participaciones, nominal: capital ? 10 : null, admin, admin_cargo: cargo, papel, documentada: true,
        socios: socios.map(([r, p, t]) => fila(r, p, t, participaciones)), x, y }, extra || {}));
    }

    /* Escrituras y documentos de cada sociedad a lo largo del tiempo (la trazabilidad de socios y cargos) */
    const ESC = [
      // [id, soc, nombre, fecha, protocolo, acto, total de páginas, páginas guardadas]
      ['e1', 'valdenorte', 'Constitución de Valdenorte (ejemplo)', '1996-04-15', '612/1996', 'Constitución', 9, [1]],
      ['e2', 'valdenorte', 'Adaptación de estatutos de Valdenorte (ejemplo)', '2010-09-28', '1.904/2010', 'Modificación de estatutos', 8, [1, 5]],
      ['e3', 'valdenorte', 'Donación de participaciones de Valdenorte (ejemplo)', '2018-12-20', '2.315/2018', 'Donación de participaciones', 6, [3]],
      ['e4', 'valdenorte', 'Fusión por absorción de Carpintería Metálica Valdés (ejemplo)', '2020-11-05', '1.660/2020', 'Fusión por absorción', 24, [1]],
      ['e5', 'valdenorte', 'Nombramiento del consejo de Valdenorte (ejemplo)', '2023-06-30', '988/2023', 'Nombramiento de administradores', 5, [2]],
      ['e6', 'inmuebles', 'Constitución de Inmuebles Valdés (ejemplo)', '2003-02-11', '301/2003', 'Constitución', 7, null],
      ['e7', 'inmuebles', 'Ampliación de capital de Inmuebles Valdés (ejemplo)', '2015-05-14', '845/2015', 'Ampliación de capital', 6, null],
      ['e8', 'montajes', 'Constitución de Montajes Norte (ejemplo)', '2009-03-03', '410/2009', 'Constitución', 8, null],
      ['e9', 'montajes', 'Compraventa de participaciones de Montajes Norte (ejemplo)', '2023-04-19', '702/2023', 'Compraventa de participaciones', 4, [2]],
      ['e10', 'montajes', 'Requerimiento de salida de Tomás Arango (ejemplo)', '2025-10-02', '1.512/2025', 'Acta notarial de requerimiento', 3, [2]],
      ['e11', 'mantenimiento', 'Constitución de Valdenorte Mantenimiento (ejemplo)', '2022-05-10', '733/2022', 'Constitución', 10, [7]],
      ['e12', 'modulares', 'Constitución de Naves Modulares (ejemplo)', '2021-02-22', '256/2021', 'Constitución', 9, null],
      ['e13', 'modulares', 'Ampliación de capital de Naves Modulares (ejemplo)', '2025-03-27', '498/2025', 'Ampliación de capital', 14, [4, 5]],
      ['e14', 'galvanizados', 'Constitución de Valdenorte Galvanizados (ejemplo)', '2019-07-08', '1.130/2019', 'Constitución', 12, [6]],
      ['e15', 'penaclara', 'Compraventa del 35 % de Peñaclara Proyectos (ejemplo)', '2020-01-29', '144/2020', 'Compraventa de participaciones', 5, null],
      ['e16', 'helionorte', 'Suscripción de participaciones de Helionorte (ejemplo)', '2022-10-17', '1.402/2022', 'Ampliación de capital', 11, null],
      ['e17', 'exteriores', 'Constitución de Proyectos Exteriores (ejemplo)', '2016-06-06', '880/2016', 'Constitución', 7, null],
      ['e18', 'eolica', 'Constitución de Montajes Norte Eólica (ejemplo)', '2024-02-15', '231/2024', 'Constitución', 8, null]
    ];
    const escN = Object.fromEntries(ESC.map((e) => [e[0], e[2]]));
    for (const [id, s, nombre, fecha, protocolo, acto, total, ok] of ESC) put('escrituras/' + id, Object.assign({ soc: s, nombre, fecha, protocolo, acto }, ok ? { paginas: { total, ok, motivo: 'largo' } } : {}));
    // Páginas guardadas con su texto (el visor subraya el pasaje citado)
    const PAG = {
      e1_1: 'Comparece don Ramón Valdés, mayor de edad, a quien identifico por su DNI, y constituye la sociedad con doña Carmen Ordóñez.',
      e2_1: 'La junta acuerda adaptar los estatutos a la Ley de Sociedades de Capital y aprobar su nueva redacción (ejemplo).',
      e2_5: 'Artículo 12. El cargo de administrador será gratuito.',
      e3_3: 'Don Ramón Valdés dona las participaciones 18.001 a 24.000 y doña Carmen Ordóñez las 24.001 a 30.000, por mitades, a sus hijos Javier y Lucía Valdés.',
      e4_1: 'Valdenorte Estructuras y Montajes, S.L. absorbe a Carpintería Metálica Valdés, S.L., que se extingue y le transmite en bloque su patrimonio.',
      e5_2: 'Se nombra un consejo de administración de tres miembros: don Ramón Valdés, presidente, y don Javier y doña Lucía Valdés, vocales.',
      e9_2: 'Valdenorte Estructuras y Montajes, S.L. vende a Valdenorte Mantenimiento Industrial, S.L. las participaciones 2.401 a 2.700 de Montajes Norte.',
      e10_2: 'Don Tomás Arango comunica a la sociedad su voluntad de transmitir sus 750 participaciones y pide que se fije su valor razonable.',
      e11_7: 'Artículo 15. Los administradores ejercerán su cargo por un plazo de tres años, pudiendo ser reelegidos.',
      e13_4: 'El Fondo Lanzal Industrial, FCR suscribe 4.286 participaciones nuevas, números 10.001 a 14.286, con una prima de 200 euros por participación.',
      e13_5: 'Los demás socios renuncian de forma expresa a su derecho de suscripción preferente en esta ampliación.',
      e14_6: 'La sociedad se administra por dos administradores mancomunados. Los acuerdos de la junta se adoptan por mayoría del capital.'
    };
    for (const [k, pasaje] of Object.entries(PAG)) { const [e, n] = k.split('_'); put(`paginas/${e}_${n}`, paginaGuardada(e, +n, escN[e], pasaje)); }
    const evE = (e, n) => ({ nombre: escN[e], pagina: n, esc: e, cita: PAG[e + '_' + n] });
    const evI = (nombre, n, cita) => ({ nombre, pagina: n, cita, img: pagina(nombre, cita, n) });

    // Socios y administración a lo largo del tiempo (de las escrituras)
    const hist = { valdenorte: [['1996-04-15', 'Constitución', 'e1', [['Ramón Valdés', 80], ['Carmen Ordóñez', 20]], 'Ramón Valdés (administrador único)'], ['2018-12-20', 'Donación de participaciones', 'e3', [['Ramón Valdés', 60], ['Javier Valdés', 20], ['Lucía Valdés', 20]], null], ['2023-06-30', 'Nombramiento de administradores', 'e5', null, 'Consejo: Ramón Valdés (presidente), Javier y Lucía Valdés']],
      inmuebles: [['2003-02-11', 'Constitución', 'e6', [['Ramón Valdés', 50], ['Carmen Ordóñez', 50]], 'Ramón Valdés'], ['2015-05-14', 'Ampliación de capital', 'e7', [['Valdenorte Estructuras y Montajes, S.L.', 70], ['Ramón Valdés', 15], ['Carmen Ordóñez', 15]], null]],
      montajes: [['2009-03-03', 'Constitución', 'e8', [['Valdenorte Estructuras y Montajes, S.L.', 75], ['Tomás Arango Ejemplo', 25]], 'Tomás Arango Ejemplo'], ['2016-09-12', 'Cese y nombramiento (nota simple)', null, null, 'Javier Valdés'], ['2023-04-19', 'Compraventa de participaciones', 'e9', [['Valdenorte Estructuras y Montajes, S.L.', 65], ['Tomás Arango Ejemplo', 25], ['Valdenorte Mantenimiento Industrial, S.L.', 10]], null], ['2025-10-02', 'Requerimiento de salida', 'e10', [['Valdenorte Estructuras y Montajes, S.L.', 65], ['Tomás Arango Ejemplo (ha pedido salir)', 25], ['Valdenorte Mantenimiento Industrial, S.L.', 10]], null]],
      modulares: [['2021-02-22', 'Constitución', 'e12', [['Valdenorte Estructuras y Montajes, S.L.', 80], ['Javier Valdés', 10], ['Nuria Ferreiro Ejemplo', 10]], 'Javier Valdés (administrador único)'], ['2025-03-27', 'Ampliación de capital', 'e13', [['Valdenorte Estructuras y Montajes, S.L.', 56], ['Fondo Lanzal Industrial, FCR ' + EJ, 30], ['Javier Valdés', 7], ['Nuria Ferreiro Ejemplo', 7]], 'Consejo: Javier Valdés (consejero delegado), Lucía Valdés y una persona del fondo']],
      mantenimiento: [['2022-05-10', 'Constitución', 'e11', [['Valdenorte Estructuras y Montajes, S.L.', 80], ['Andrés Sopeña Ejemplo', 10], ['Marta Quirós Ejemplo', 10]], 'Lucía Valdés (tres años)']],
      galvanizados: [['2019-07-08', 'Constitución', 'e14', [['Valdenorte Estructuras y Montajes, S.L.', 50], ['Zinkora Ibérica, S.A. ' + EJ, 50]], 'Ramón Valdés e Íñigo Larrauri Ejemplo (mancomunados)']] };
    for (const [id, L] of Object.entries(hist)) {
      const s = out['sociedades/' + id];
      s.socios_hist = L.filter((x) => x[3]).map(([fecha, tipo, e, socios]) => ({ fecha, tipo, esc: e, fuente: e ? escN[e] : 'Nota simple ' + EJ, socios: socios.map(([nombre, pct]) => ({ nombre, pct })) }));
      s.admin_hist = L.filter((x) => x[4]).map(([fecha, tipo, e, , admin]) => ({ fecha, tipo, esc: e, fuente: e ? escN[e] : 'Nota simple ' + EJ, admin }));
    }
    out['sociedades/valdenorte'].admin_ev = evE('e5', 2);
    out['sociedades/modulares'].socios.forEach((x) => { x.ev = evE('e13', 4); });
    out['sociedades/montajes'].socios.find((x) => x.tipo === 'sale').ev = evE('e10', 2);

    /* Riesgos: [id, soc, alcance, área, tema, clase, norma, peso, título, qué, por qué, acción, ev, estado]
       Criterio de los tres textos para lo que sale de las escrituras (incumplimiento con artículo; «revisar» si es válido
       pero hay una consecuencia prevista, sin peso). Lo que sale de las cuentas o de otros documentos lleva su norma
       fiscal o ninguna, nunca una inventada. Solo artículos de js/mapa/conocimiento.js. */
    const CTA_V = 'Cuentas anuales 2025 de Valdenorte (ejemplo)';
    const R = [
      ['r1', 'valdenorte', 'grupo', 'Fiscal', 'vinculadas', '', 'Art. 18 LIS', 74, 'Préstamos a tres sociedades del grupo sin contrato ni interés',
        'Valdenorte ha prestado 395.000 € a Inmuebles Valdés (240.000 €), Proyectos Exteriores (95.000 €) y Valdenorte Logística (60.000 €) sin contrato escrito ni interés.',
        'Son operaciones vinculadas: Hacienda puede fijar un interés de mercado y cobrar el impuesto que falte. El préstamo a Proyectos Exteriores, además, difícilmente se devolverá.',
        'Firmar contratos con interés de mercado, aprobarlos en junta con abstención de los interesados y decidir qué se hace con el crédito a Proyectos Exteriores.', evI(CTA_V, 14, 'Créditos a corto plazo a empresas del grupo: 395.000 euros, sin devengo de intereses.')],
      ['r2', 'inmuebles', 'local', 'Mercado y activos', 'vinculadas', '', 'Art. 18 LIS', 52, 'La nave se alquila a Valdenorte sin contrato escrito',
        'Inmuebles Valdés cobra 13.000 € al mes a Valdenorte por la nave, sin contrato de arrendamiento. La nave es la mayor parte de su activo y Valdenorte, su único inquilino.',
        'La renta entre sociedades vinculadas tiene que poder justificarse a precio de mercado. Y si Valdenorte deja la nave, la patrimonial se queda sin ingresos para pagar una hipoteca que avala la familia.',
        'Firmar un contrato de arrendamiento a renta de mercado, con plazo y actualización, y estudiar un segundo inquilino para la parte libre.', evI('Cuentas anuales 2025 de Inmuebles Valdés (ejemplo)', 9, 'Ingresos por arrendamientos a empresas del grupo: 156.000 euros. No consta contrato escrito.')],
      ['r3', 'modulares', 'grupo', 'Grupo y consolidación', '', '', 'Arts. 55–75 LIS', 48, 'La ampliación de 2025 deja a Valdenorte con el 56 % de Naves Modulares',
        'El fondo suscribió el 30 % con prima y Valdenorte pasó del 80 % al 56 %. Javier Valdés y Nuria Ferreiro bajaron del 10 % al 7 %.',
        'Por debajo del 75 % Naves Modulares no puede tributar en un grupo fiscal con la cabecera, y sus bases negativas (346.000 €) no se compensan con los beneficios del resto del grupo. Sigue por encima del 50 %: Valdenorte la controla.',
        'Con la asesoría, valorar si conviene un derecho de recompra al fondo a su salida y planificar el grupo fiscal sin ella.', evE('e13', 4)],
      ['r4', 'modulares', 'local', 'Gobierno', 'transmision', 'revisar', 'Arts. 23 y 28–29 LSC', null, 'El pacto con el fondo da vetos que no están en los estatutos',
        'El pacto de socios de 2025 exige el voto del fondo para las materias reservadas y le permite arrastrar al resto a vender el 100 % a partir de 2030. Los estatutos no lo recogen.',
        'Lo pactado fuera de los estatutos obliga a quienes lo firmaron, pero no se puede oponer a la sociedad. Un desacuerdo con el fondo se resolvería como un pleito entre socios, no en la junta.',
        'Revisar con el abogado qué cláusulas conviene llevar a los estatutos y preparar la posición de la familia ante un arrastre en 2030.', evI('Pacto de socios de Naves Modulares 2025 (ejemplo)', 9, 'Las materias reservadas requieren el voto favorable del socio inversor, que podrá exigir la venta conjunta del 100 % a partir de 2030.')],
      ['r5', 'galvanizados', 'local', 'Gobierno', 'administracion', 'revisar', 'Arts. 198–200 LSC', null, 'Empresa conjunta al 50 % sin forma de desbloquear un desacuerdo',
        'Valdenorte y Zinkora Ibérica tienen la mitad cada una. Los acuerdos se adoptan por mayoría del capital y los dos administradores firman juntos.',
        'Con el 50 % ninguno alcanza la mayoría: si no se ponen de acuerdo, la sociedad no puede aprobar cuentas ni cambiar de administrador. La línea de galvanizado de Valdenorte depende de ella.',
        'Pactar un mecanismo de desbloqueo (mediador, compra o venta a precio fijado) y llevarlo a los estatutos.', evE('e14', 6)],
      ['r6', 'valdenorte', 'local', 'Documentación', 'libros', 'incumplimiento', 'Art. 104 LSC', 78, 'La donación de 2018 no está anotada en el libro registro de socios',
        'Ramón Valdés y Carmen Ordóñez donaron participaciones a Javier y Lucía en 2018. El libro registro de socios sigue con los socios de 1996.',
        'Sin el libro al día la sociedad no puede acreditar quién es socio ni con cuántas participaciones, y cualquier junta o venta se puede discutir.',
        'Anotar la donación en el libro registro de socios y legalizarlo.', evE('e3', 3)],
      ['r7', 'exteriores', 'local', 'Solvencia', '', 'incumplimiento', 'Arts. 363–367 LSC', 88, 'Proyectos Exteriores está en causa de disolución por pérdidas',
        'El patrimonio neto es de 23.500 €, menos de la mitad del capital (60.000 €). La sociedad no tiene actividad desde 2021.',
        'El administrador tiene dos meses para convocar la junta. Si no lo hace, responde con su patrimonio de las deudas posteriores de la sociedad.',
        'Convocar junta para disolver y liquidar la sociedad, o para reequilibrar el patrimonio si se le quiere dar uso.', evI('Cuentas 2025 de Proyectos Exteriores (ejemplo)', 3, 'Patrimonio neto: 23.500 euros. Capital social: 60.000 euros.')],
      ['r8', 'exteriores', 'local', 'Documentación', 'cuentas', 'incumplimiento', 'Arts. 279 y 282 LSC', 64, 'Las cuentas de 2024 de Proyectos Exteriores no están depositadas',
        'En el Registro Mercantil el último depósito de cuentas es el del ejercicio 2023.',
        'La hoja registral se cierra: no se inscribe nada nuevo, ni siquiera la disolución, hasta depositar. Además puede haber sanción.',
        'Aprobar y depositar las cuentas de 2024 y 2025 antes de la junta de disolución.', evI('Nota simple de Proyectos Exteriores (ejemplo)', 1, 'Último depósito de cuentas: ejercicio 2023.')],
      ['r9', 'inmuebles', 'grupo', 'Solvencia', '', '', '', 62, 'La familia avala 1,16 M€ de deuda del grupo con su patrimonio',
        'Ramón Valdés y Carmen Ordóñez avalan la hipoteca de la nave (560.000 €) y el préstamo de Naves Modulares (600.000 €).',
        'Si alguna de las dos sociedades no paga, el banco puede ir contra el patrimonio personal de la familia, que queda fuera de la protección de la sociedad limitada. Naves Modulares todavía pierde dinero.',
        'Hacer la relación de avales, negociar con los bancos cambiarlos por garantías de las sociedades y no firmar avales nuevos sin acuerdo de la familia.', evI('Póliza de préstamo de Naves Modulares 2024 (ejemplo)', 7, 'Los fiadores responden solidariamente con todos sus bienes presentes y futuros.')],
      ['r10', 'valdenorte', 'grupo', 'Gobierno', '', '', '', 56, 'Ramón Valdés administra cinco sociedades y no hay poderes de respaldo',
        'Ramón Valdés preside Valdenorte y administra Inmuebles Valdés, Proyectos Exteriores, Galvanizados (con el socio industrial) y, según la familia, Valdenorte Logística.',
        'Una baja o un imprevisto deja sin firma a la patrimonial, a la empresa conjunta y a la sociedad en disolución a la vez. No hay plan de relevo escrito.',
        'Otorgar poderes de respaldo a Javier o Lucía Valdés en cada sociedad y poner por escrito el plan de relevo.', evI('Notas simples de las sociedades (ejemplo)', 1, 'Administrador único: don Ramón Valdés.')],
      ['r11', 'mantenimiento', 'local', 'Gobierno', 'administracion', 'revisar', 'Arts. 221–224 LSC', null, 'El cargo de Lucía Valdés en Valdenorte Mantenimiento venció en 2025',
        'Lucía Valdés fue nombrada administradora única en mayo de 2022 por tres años, como dicen los estatutos.',
        'El cargo caduca en cuanto pasa la siguiente junta o el plazo para celebrarla. Lo que firme después se puede discutir y el Registro no lo inscribirá.',
        'Junta para renovar el cargo e inscribir el nombramiento. Valorar si conviene un plazo indefinido.', evE('e11', 7), 'en curso'],
      ['r12', 'montajes', 'local', 'Gobierno', 'transmision', 'revisar', 'Arts. 107–112 LSC', null, 'Tomás Arango quiere vender su 25 % de Montajes Norte y no hay precio',
        'El socio fundador comunicó en octubre de 2025 que quiere transmitir sus 750 participaciones y pidió que se fije su valor razonable.',
        'Los estatutos dan preferencia a los demás socios y a la sociedad. Si no se compra en plazo, puede vender a quien quiera, también a un competidor.',
        'Acordar el precio con un experto independiente y decidir quién compra: Valdenorte, para concentrar el control.', evE('e10', 2)],
      ['r13', 'montajes', 'grupo', 'Grupo y consolidación', '', '', 'Art. 42 CCom', 44, 'Participación cruzada: una filial es socia de otra',
        'Valdenorte Mantenimiento tiene el 10 % de Montajes Norte, que es filial de Valdenorte. Montajes Norte, a su vez, tiene el 75 % de Norte Eólica.',
        'La cabecera controla Montajes Norte con un 73 % sumando lo indirecto: se queda fuera del 75 % del grupo fiscal y cualquier valoración o venta pasa por dos sociedades.',
        'Al ordenar la salida de Tomás Arango, concentrar en Valdenorte también el 10 % de Valdenorte Mantenimiento.', evE('e9', 2)],
      ['r14', 'logistica', 'grupo', 'Documentación', '', '', '', 70, 'Valdenorte Logística aparece en las cuentas, pero no hay escrituras',
        'Valdenorte le presta 60.000 € y la familia dice que es suya, pero no hay escritura de constitución ni consta quién es socio.',
        'Sin escrituras no se puede acreditar a quién pertenece ni meterla en el grupo. Si está a nombre de otra persona, el préstamo está expuesto.',
        'Pedir al Registro Mercantil la nota simple y la escritura de constitución.', evI(CTA_V, 15, 'Valdenorte Logística, S.L.: saldo deudor de 60.000 euros.')],
      ['r15', 'penaclara', 'local', 'Mercado y activos', '', '', '', 40, 'Peñaclara Proyectos pierde dinero y la participación vale menos de lo que costó',
        'Valdenorte compró el 35 % en 2020 por 120.000 €; hoy ese 35 % del patrimonio neto son unos 25.000 €. Peñaclara perdió 24.000 € en 2024 y 45.000 € en 2025.',
        'Valdenorte tendrá que reconocer la pérdida de valor y, con el 35 % y sin puesto en el órgano de administración, no tiene voz para cambiar el rumbo.',
        'Pedir el plan de Peñaclara, negociar un puesto en su administración y estudiar la salida.', evI('Cuentas 2025 de Peñaclara Proyectos (ejemplo)', 4, 'Resultado del ejercicio: pérdidas de 45.000 euros.')],
      ['r16', 'helionorte', 'local', 'Fiscal', '', '', 'Art. 21 LIS', 36, 'El 4,5 % de Helionorte se queda por debajo del 5 % de la exención',
        'Valdenorte tiene 2.700 de las 60.000 participaciones de Helionorte: un 4,5 %.',
        'Con menos del 5 %, los dividendos y la ganancia de una venta tributan enteros en Valdenorte, en lugar de quedar casi exentos.',
        'Comprar 300 participaciones más (un 0,5 %) y mantener el 5 % al menos un año.', evI('Cuentas anuales 2025 de Valdenorte (ejemplo)', 12, 'Helionorte Autoconsumo, S.L.: 2.700 participaciones, 4,5 % del capital.')],
      ['r17', 'valdenorte', 'local', 'Fiscal', 'retribucion', 'incumplimiento', 'Art. 217 LSC', 66, 'Los consejeros cobran y los estatutos dicen que el cargo es gratuito',
        'Ramón, Javier y Lucía Valdés cobran como consejeros, pero el artículo 12 de los estatutos dice que el cargo es gratuito.',
        'La retribución no tiene base en los estatutos: el gasto se puede discutir en una inspección y cualquier socio podría reclamarlo.',
        'Modificar los estatutos para que el cargo sea retribuido y fijar en junta el importe máximo anual.', evE('e2', 5)],
      ['r18', 'exteriores', 'local', 'Mercado y activos', '', '', '', 34, 'El solar de Proyectos Exteriores vale menos de lo que figura en libros',
        'El solar está en libros por 120.000 € y la estimación de mercado es de 70.000 a 90.000 €.',
        'Al liquidar la sociedad aflorará una pérdida y no alcanzará para devolver lo que debe a Valdenorte.',
        'Pedir una tasación antes de la junta de disolución y decidir si se vende el solar o se adjudica a Valdenorte.', evI('Cuentas 2025 de Proyectos Exteriores (ejemplo)', 2, 'Terrenos: 120.000 euros, valorados a coste de adquisición.')],
      ['r19', 'valdenorte', 'local', 'Gobierno', 'administracion', 'revisar', 'Art. 94 RRM', null, 'Poder general a un antiguo director financiero',
        'Seguía vigente un poder general de 2015 a un director financiero que dejó Valdenorte en 2022.',
        'Podía seguir obligando a la sociedad aunque ya no trabajaba en ella.',
        'Revocado ante notario e inscrita la revocación en 2026.', evI('Escritura de revocación de poder 2026 (ejemplo)', 1, 'Se revoca el poder general conferido en 2015.'), 'resuelto']
    ];
    for (const [id, s, alcance, area, tema, clase, norma, peso, titulo, que, porque, accion, ev, estado] of R) {
      const nivel = clase === 'revisar' ? 'verde' : peso >= 70 ? 'rojo' : peso >= 45 ? 'ambar' : 'verde';
      put('riesgos/' + id, Object.assign({ id, soc: s, nivel, alcance: alcance === 'grupo' ? 'grupo' : 'fisura', area, tema: tema || undefined, clase: clase || undefined, norma, titulo, que, porque, accion, quien: area === 'Fiscal' ? 'Asesoría fiscal' : area === 'Solvencia' ? 'Abogado y asesoría' : 'Abogado o asesoría', estado: estado || 'abierto', peso: clase === 'revisar' ? null : peso, fuente: ev.nombre, ev }, estado === 'resuelto' ? { nota: 'Revocación inscrita en 2026 (ejemplo).' } : {}));
    }
    // Notas: observaciones sin incumplimiento (sin peso)
    put('notas/nt1', { id: 'nt1', soc: 'valdenorte', titulo: 'Un compareciente se identifica con su DNI', que: 'El notario identifica a un compareciente por su DNI y la escritura consta inscrita en el Registro Mercantil.', motivo: 'El notario lo aceptó y consta inscrita: no incumple ningún artículo de la LSC, el RRM ni el Código de Comercio.', ev: evE('e1', 1), fuente: escN.e1 });
    put('notas/nt2', { id: 'nt2', soc: 'modulares', titulo: 'Los socios renuncian a su derecho de preferencia en la ampliación', que: 'Javier Valdés, Nuria Ferreiro y Valdenorte renuncian por escrito a suscribir participaciones en la ampliación de 2025.', motivo: 'La renuncia expresa es válida y consta en la escritura: explica la dilución, no es un incumplimiento.', ev: evE('e13', 5), fuente: escN.e13 });
    put('notas/nt3', { id: 'nt3', soc: 'valdenorte', titulo: 'La fusión de 2020 se acogió a un régimen fiscal especial', que: 'La escritura de fusión con Carpintería Metálica Valdés indica que la operación se comunicó a Hacienda.', motivo: 'Es una formalidad cumplida. Conviene guardar la comunicación mientras el ejercicio no haya prescrito.', ev: evE('e4', 1), fuente: escN.e4 });

    /* Cuentas. Valdenorte: las de la empresa modelo (js/modelo/datos.js, historico()). Activo no corriente = inmovilizado
       menos los préstamos sin contrato a sociedades del grupo, que van aparte; total, patrimonio y deudas, iguales. */
    const cta = (s, ej, o) => put(`cuentas/${s}_${ej}`, Object.assign({ soc: s, ejercicio: ej, estado: 'cerrado', fuente: 'Cuentas de ejemplo' }, o));
    const CG = { 2023: 300000, 2024: 350000, 2025: 395000 };
    [[2023, 4100000, 2214000, 1180000, 330000, 135000, 30000, 52750, 158250, 30, 1180000, 400340, 864932, 290000, 1596875, 450000, 354781, 333616],
      [2024, 4380000, 2321400, 1270000, 350000, 140000, 34000, 66150, 198450, 31, 1200000, 445200, 972000, 240000, 1705125, 400000, 421355, 330720],
      [2025, 4620000, 2494800, 1360000, 370000, 150000, 41000, 51050, 153150, 33, 1220000, 505795, 1088548, 160000, 1843575, 350000, 439015, 341753]]
      .forEach(([ej, ventas, coste, pers, otros, amort, gf, imp, ben, plantilla, inmov, exist, clientes, tes, pn, dlp, dcp, prov]) => {
        const rex = ventas - coste - pers - otros - amort;
        cta('valdenorte', ej, { cifra_negocios: ventas, aprovisionamientos: -coste, gastos_personal: -pers, otros_gastos: -otros, amortizacion: -amort, resultado_explotacion: rex, gastos_financieros: -gf, resultado_antes_impuestos: rex - gf, impuesto: -imp, resultado_neto: ben, resultado: ben,
          activo_no_corriente: inmov - CG[ej], existencias: exist, deudores: clientes, creditos_grupo: CG[ej], tesoreria: tes, activo_total: inmov + exist + clientes + tes,
          capital: 300000, reserva_legal: 60000, otras_reservas: pn - 360000 - ben, patrimonio_neto: pn, deudas_lp: dlp, deudas_cp: dcp, acreedores: prov, empleados: plantilla });
      });
    /* Las demás: resultado y patrimonio salen de las partidas; la deuda a corto cierra el balance */
    const cuadra = (s, ej, p) => {
      const rex = p.cifra + (p.aprov || 0) + (p.pers || 0) + (p.otros || 0) + (p.amort || 0), bai = rex + (p.ingf || 0) + (p.gf || 0), neto = bai + (p.imp || 0);
      const pn = (p.capital || 0) + (p.rl || 0) + (p.otras || 0) + (p.ant || 0) + neto, act = (p.anc || 0) + (p.exist || 0) + (p.deud || 0) + (p.cgr || 0) + (p.tes || 0);
      const dcp = act - pn - (p.dlp || 0) - (p.dgr || 0) - (p.acre || 0);
      const o = { cifra_negocios: p.cifra, aprovisionamientos: p.aprov || null, gastos_personal: p.pers || null, otros_gastos: p.otros || null, amortizacion: p.amort || null, resultado_explotacion: rex, ingresos_financieros: p.ingf || null, gastos_financieros: p.gf || null, resultado_antes_impuestos: bai, impuesto: p.imp || 0, resultado_neto: neto, resultado: neto,
        activo_no_corriente: p.anc, inversiones_inmobiliarias: p.inm || null, existencias: p.exist || null, deudores: p.deud || null, creditos_grupo: p.cgr || null, tesoreria: p.tes, activo_total: act,
        capital: p.capital, reserva_legal: p.rl || 0, otras_reservas: p.otras || 0, resultados_anteriores: p.ant || null, patrimonio_neto: pn, deudas_lp: p.dlp || null, deudas_cp: dcp, deudas_grupo: p.dgr || null, acreedores: p.acre || null, empleados: p.emp };
      if (p.bins) o.bins = p.bins; if (p.iva) o.iva_a_devolver = p.iva;
      for (const k of Object.keys(o)) if (o[k] === null) delete o[k];
      cta(s, ej, o);
    };
    // Montajes Norte: presta 120.000 € a Norte Eólica con contrato al 4 % desde octubre de 2024
    cuadra('montajes', 2023, { cifra: 1620000, aprov: -1230000, pers: -215000, otros: -92000, amort: -14000, gf: -7000, imp: -15500, capital: 30000, rl: 6000, otras: 150000, anc: 105000, exist: 200000, deud: 380000, tes: 120000, acre: 360000, emp: 8 });
    cuadra('montajes', 2024, { cifra: 1780000, aprov: -1350000, pers: -236000, otros: -98000, amort: -15000, ingf: 1200, gf: -7500, imp: -18675, capital: 30000, rl: 6000, otras: 196500, anc: 100000, exist: 215000, deud: 420000, cgr: 120000, tes: 95000, acre: 390000, emp: 9 });
    cuadra('montajes', 2025, { cifra: 1950000, aprov: -1482000, pers: -258000, otros: -104000, amort: -16000, ingf: 4800, gf: -8000, imp: -21700, capital: 30000, rl: 6000, otras: 252525, anc: 95000, exist: 240000, deud: 455000, cgr: 120000, tes: 110000, acre: 410000, emp: 10 });
    // Inmuebles Valdés: alquila la nave a Valdenorte; hipoteca avalada por la familia; debe a Valdenorte el préstamo sin contrato
    cuadra('inmuebles', 2023, { cifra: 176000, otros: -38000, amort: -40000, gf: -26000, imp: -18000, capital: 200000, rl: 40000, otras: 126750, anc: 1400000, inm: 1400000, deud: 6000, tes: 40000, dlp: 640000, dgr: 180000, acre: 10000, emp: 0 });
    cuadra('inmuebles', 2024, { cifra: 180000, otros: -39000, amort: -40000, gf: -24000, imp: -19250, capital: 200000, rl: 40000, otras: 180750, anc: 1360000, inm: 1360000, deud: 7000, tes: 50000, dlp: 600000, dgr: 210000, acre: 11000, emp: 0 });
    cuadra('inmuebles', 2025, { cifra: 184000, otros: -40000, amort: -40000, gf: -22000, imp: -20500, capital: 200000, rl: 40000, otras: 238500, anc: 1320000, inm: 1320000, deud: 8000, tes: 64000, dlp: 560000, dgr: 240000, acre: 12000, emp: 0 });
    // Valdenorte Mantenimiento: la línea nueva, de pérdidas a beneficio
    cuadra('mantenimiento', 2023, { cifra: 210000, aprov: -60000, pers: -125000, otros: -30000, amort: -5000, capital: 60000, ant: -4000, anc: 70000, exist: 12000, deud: 45000, tes: 25000, acre: 30000, emp: 4, bins: 14000 });
    cuadra('mantenimiento', 2024, { cifra: 430000, aprov: -110000, pers: -245000, otros: -50000, amort: -8000, gf: -1000, imp: -1500, capital: 60000, ant: -14000, anc: 72000, exist: 20000, deud: 95000, tes: 30000, acre: 48000, emp: 8 });
    cuadra('mantenimiento', 2025, { cifra: 690000, aprov: -170000, pers: -390000, otros: -72000, amort: -10000, gf: -2000, imp: -11040, capital: 60000, ant: 500, anc: 70000, exist: 25000, deud: 150000, tes: 40000, acre: 70000, emp: 12 });
    // Naves Modulares: pérdidas de arranque; en 2024 el patrimonio fue negativo y la ampliación del fondo (900.060 €) lo repuso
    cuadra('modulares', 2023, { cifra: 350000, aprov: -230000, pers: -150000, otros: -60000, amort: -25000, gf: -18000, capital: 100000, otras: 150000, ant: -60000, anc: 760000, exist: 90000, deud: 70000, tes: 60000, dlp: 500000, acre: 95000, emp: 5, bins: 193000 });
    cuadra('modulares', 2024, { cifra: 780000, aprov: -480000, pers: -260000, otros: -85000, amort: -30000, gf: -30000, capital: 100000, otras: 150000, ant: -193000, anc: 980000, exist: 140000, deud: 150000, tes: 35000, dlp: 650000, acre: 160000, emp: 9, bins: 298000 });
    cuadra('modulares', 2025, { cifra: 1300000, aprov: -770000, pers: -390000, otros: -110000, amort: -42000, gf: -36000, capital: 142860, otras: 1007200, ant: -298000, anc: 1120000, exist: 210000, deud: 260000, tes: 420000, dlp: 600000, acre: 230000, emp: 14, bins: 346000, iva: 46000 });
    // Galvanizados: empresa conjunta al 50 %
    cuadra('galvanizados', 2024, { cifra: 1480000, aprov: -690000, pers: -420000, otros: -190000, amort: -85000, gf: -14000, imp: -19440, capital: 200000, rl: 12000, otras: 48000, anc: 950000, exist: 110000, deud: 260000, tes: 80000, dlp: 590000, acre: 170000, emp: 13 });
    cuadra('galvanizados', 2025, { cifra: 1620000, aprov: -770000, pers: -450000, otros: -205000, amort: -88000, gf: -12000, imp: -22800, capital: 200000, rl: 18156, otras: 103404, anc: 880000, exist: 120000, deud: 290000, tes: 95000, dlp: 520000, acre: 180000, emp: 14 });
    // Peñaclara Proyectos (35 %): dos años de pérdidas
    cuadra('penaclara', 2024, { cifra: 640000, aprov: -180000, pers: -385000, otros: -90000, amort: -6000, gf: -3000, capital: 120000, rl: 12000, otras: 9000, anc: 35000, deud: 165000, tes: 40000, acre: 70000, emp: 7 });
    cuadra('penaclara', 2025, { cifra: 590000, aprov: -170000, pers: -370000, otros: -86000, amort: -5000, gf: -4000, capital: 120000, rl: 12000, otras: 9000, ant: -24000, anc: 30000, deud: 140000, tes: 25000, acre: 60000, emp: 6, bins: 69000 });
    // Proyectos Exteriores: sin actividad; solo gastos de mantener la sociedad y el solar
    cuadra('exteriores', 2023, { cifra: 0, otros: -9000, amort: -2000, capital: 60000, ant: -12000, anc: 120000, tes: 6000, dgr: 80000, acre: 1000, emp: 0, bins: 23000 });
    cuadra('exteriores', 2024, { cifra: 0, otros: -7000, capital: 60000, ant: -23000, anc: 120000, tes: 2500, dgr: 90000, acre: 1000, emp: 0, bins: 30000 });
    cuadra('exteriores', 2025, { cifra: 0, otros: -6500, capital: 60000, ant: -30000, anc: 120000, tes: 2000, dgr: 95000, acre: 1000, emp: 0, bins: 36500 });
    // Norte Eólica (nieta): primer año completo; debe a Montajes Norte el préstamo con contrato
    cuadra('eolica', 2025, { cifra: 420000, aprov: -150000, pers: -180000, otros: -50000, amort: -14000, gf: -4800, imp: -4240, capital: 20000, ant: -3000, anc: 140000, exist: 10000, deud: 95000, tes: 30000, dgr: 120000, acre: 45000, emp: 5 });

    /* Inmuebles, sin dirección real */
    const inm = (id, s, nombre, superficie, compra, libros, catastral, bajo, alto, extra) => put('inmuebles/' + id, Object.assign({ id, soc: s, nombre: nombre + ' ' + EJ, direccion: 'Dirección de ejemplo', superficie, valor_compra: compra, valor_libros: libros, valor_catastral: catastral, mercado: { bajo, alto, fuente: 'Estimación de ejemplo por comparables' } }, extra || {}));
    inm('nave', 'inmuebles', 'Nave industrial alquilada a Valdenorte', 2400, 950000, 1100000, 610000, 1300000, 1550000);
    inm('local', 'inmuebles', 'Local comercial alquilado a un tercero', 180, null, 220000, 160000, 380000, 430000, { indicio_compra: { importe: 240000, base: 'Impuesto pagado en la escritura de aportación (ejemplo)' } });
    inm('parcela', 'modulares', 'Parcela con nave de montaje en kit', 5200, 410000, 455000, 230000, 470000, 520000);
    inm('galva', 'galvanizados', 'Nave de la línea de galvanizado', 1800, 780000, 690000, 410000, 820000, 900000);
    inm('solar', 'exteriores', 'Solar sin edificar', 3100, 120000, 120000, 64000, 70000, 90000);

    /* Lo que falta */
    [['f1', 'logistica', 'Escritura de constitución y estatutos vigentes', 'Saber quién es socio de Valdenorte Logística e incorporarla al mapa', 'alta'],
      ['f2', 'valdenorte', 'Libro registro de socios legalizado', 'Anotar la donación de 2018 y tener el cuadro de socios oficial', 'alta'],
      ['f3', 'valdenorte', 'Contratos de préstamo con Inmuebles Valdés, Proyectos Exteriores y Valdenorte Logística', 'Documentar las operaciones vinculadas', 'alta'],
      ['f4', 'inmuebles', 'Contrato de arrendamiento de la nave', 'Renta de mercado y plazo con Valdenorte', 'media'],
      ['f5', 'grupo', 'Relación de avales y garantías personales de la familia', 'Saber cuánto patrimonio familiar responde de deudas del grupo', 'alta'],
      ['f6', 'exteriores', 'Justificante de depósito de las cuentas de 2024', 'Reabrir la hoja registral antes de la disolución', 'alta'],
      ['f7', 'montajes', 'Informe de valoración de las participaciones de Tomás Arango', 'Fijar el precio de su salida', 'alta'],
      ['f8', 'galvanizados', 'Pacto de socios con Zinkora Ibérica, si existe', 'Ver si hay forma de desbloquear un desacuerdo', 'media'],
      ['f9', 'helionorte', 'Cuentas anuales de Helionorte de los dos últimos ejercicios', 'Valorar la participación y sus dividendos', 'media']]
      .forEach(([id, s, documento, para, prioridad]) => put('faltantes/' + id, { id, soc: s, documento, para, prioridad, motivo: 'Ejemplo', estado: 'pendiente' }));
    put('faltantes/f10', { id: 'f10', soc: 'valdenorte', documento: 'Escritura de constitución', para: 'Estatutos y socios fundadores', prioridad: 'alta', motivo: 'Ejemplo', estado: 'recibido', archivo: 'Constitución de Valdenorte (ejemplo).pdf', esc: 'e1' });
    put('faltantes/f11', { id: 'f11', soc: 'modulares', documento: 'Pacto de socios con el fondo', para: 'Ver vetos, arrastre y salida del fondo', prioridad: 'alta', motivo: 'Ejemplo', estado: 'recibido', archivo: 'Pacto de socios de Naves Modulares 2025 (ejemplo).pdf' });

    // Documentos de cada sociedad, por fecha (también los que no son escrituras)
    ESC.forEach(([id, s, nombre, fecha, protocolo, acto]) => put('docsoc/d' + id.slice(1), { soc: s, fecha: fecha.split('-').reverse().join('/'), tipo: acto, ref: protocolo, resumen: nombre }));
    put('docsoc/d19', { soc: 'modulares', fecha: '27/03/2025', tipo: 'Pacto de socios', ref: 'Documento privado', resumen: 'Pacto de socios con el fondo: materias reservadas y arrastre a partir de 2030 (ejemplo).' });
    put('docsoc/d20', { soc: 'modulares', fecha: '12/06/2024', tipo: 'Póliza de préstamo', ref: 'Póliza', resumen: 'Préstamo bancario de 600.000 € con aval personal de Ramón Valdés y Carmen Ordóñez (ejemplo).' });
    put('docsoc/d21', { soc: 'eolica', fecha: '01/10/2024', tipo: 'Contrato de préstamo', ref: 'Documento privado', resumen: 'Préstamo de Montajes Norte de 120.000 € al 4 % (ejemplo).' });

    /* Movimientos recomendados */
    [['m1', 'exteriores', 'Disolver y liquidar Proyectos Exteriores', 'Depositar las cuentas pendientes, tasar el solar y convocar la junta de disolución.', 'En 30 días', 'pendiente', ['r7', 'r8', 'r18']],
      ['m2', 'valdenorte', 'Poner al día el libro registro de socios', 'Anotar la donación de 2018 y legalizar el libro.', 'Este mes', 'pendiente', ['r6']],
      ['m3', 'valdenorte', 'Contratos para el dinero que se mueve dentro del grupo', 'Préstamos y alquiler de la nave con contrato, interés y renta de mercado, aprobados en junta.', 'En 60 días', 'en marcha', ['r1', 'r2']],
      ['m4', 'montajes', 'Comprar el 25 % de Tomás Arango y el 10 % de Valdenorte Mantenimiento', 'Valoración independiente; Valdenorte pasa a tener el 100 % de Montajes Norte y puede entrar en el grupo fiscal.', 'En 60–90 días', 'pendiente', ['r12', 'r13']],
      ['m5', 'inmuebles', 'Sustituir los avales personales de la familia', 'Relación de avales y negociación con los bancos para cambiarlos por garantías de las sociedades.', 'En 3–6 meses', 'pendiente', ['r9']],
      ['m6', 'galvanizados', 'Pacto de desbloqueo con Zinkora Ibérica', 'Mediador y cláusula de compra o venta a precio fijado, llevada a los estatutos.', 'En 3–6 meses', 'pendiente', ['r5']],
      ['m7', 'mantenimiento', 'Renovar el cargo de Lucía Valdés', 'Junta de renovación e inscripción en el Registro Mercantil.', 'Este mes', 'en marcha', ['r11']],
      ['m8', 'helionorte', 'Llegar al 5 % de Helionorte', 'Comprar 300 participaciones a los socios minoritarios.', 'En 3–6 meses', 'pendiente', ['r16']],
      ['m9', 'valdenorte', 'Revocar el poder general de 2015', 'Revocación ante notario e inscripción.', 'Hecho', 'hecho', ['r19']]]
      .forEach(([id, s, titulo, detalle, plazo, estado, riesgos]) => put('movimientos/' + id, { id, soc: s, titulo, detalle, plazo, estado, riesgos }));

    /* Inspección tributaria preventiva */
    put('tributaria/t1', { id: 't1', titulo: 'Préstamos y alquiler entre sociedades sin contrato', calificacion: 'prioridad', estado: 'pendiente', plazo: '60 días', dias: 60, socs: ['valdenorte', 'inmuebles', 'exteriores', 'logistica'], situacion: '395.000 € prestados sin contrato ni interés y la nave alquilada sin contrato (ejemplo).', porque: 'Las operaciones entre sociedades del mismo grupo son de lo primero que se revisa en una comprobación.', solucion: 'Contratos, interés y renta de mercado, y la documentación de operaciones vinculadas que corresponda.', norma: 'Art. 18 LIS', documentos: ['Contratos de préstamo', 'Contrato de arrendamiento', 'Cálculo del interés y de la renta'] });
    put('tributaria/t2', { id: 't2', titulo: 'Retribución de los consejeros con el cargo gratuito en estatutos', calificacion: 'prioridad', estado: 'pendiente', plazo: '90 días', dias: 90, socs: ['valdenorte'], situacion: 'Ramón, Javier y Lucía Valdés cobran como consejeros; los estatutos dicen que el cargo es gratuito (ejemplo).', porque: 'Se puede discutir que el gasto sea deducible.', solucion: 'Modificar los estatutos y fijar en junta el importe máximo anual.', norma: 'Art. 15 LIS; arts. 217–220 LSC' });
    put('tributaria/t3', { id: 't3', titulo: 'Crédito a una sociedad sin actividad', calificacion: 'revisar', estado: 'pendiente', plazo: '6 meses', dias: 180, socs: ['valdenorte', 'exteriores'], situacion: 'Valdenorte tiene 95.000 € prestados a Proyectos Exteriores, que no tiene actividad desde 2021 (ejemplo).', porque: 'Hay que justificar el préstamo y, al liquidar la sociedad, cómo se trata lo que no se devuelva.', solucion: 'Documentar el préstamo y decidir su tratamiento con la asesoría antes de la liquidación.', norma: 'Art. 18 LIS' });
    put('tributaria/t4', { id: 't4', titulo: 'Dividendos de Helionorte sin exención', calificacion: 'ordenado', estado: 'pendiente', plazo: '12 meses', dias: 365, socs: ['valdenorte', 'helionorte'], situacion: 'Participación del 4,5 % (ejemplo).', porque: 'Por debajo del 5 % los dividendos tributan enteros.', solucion: 'Llegar al 5 % y mantenerlo al menos un año.', norma: 'Art. 21 LIS' });
    put('tributaria/t5', { id: 't5', titulo: 'Documentación de la fusión de 2020', calificacion: 'ordenado', estado: 'resuelto', plazo: '—', dias: 999, socs: ['valdenorte'], situacion: 'Fusión por absorción de Carpintería Metálica Valdés comunicada a Hacienda (ejemplo).', porque: 'Conviene tenerla localizada mientras el ejercicio no haya prescrito.', solucion: 'Comunicación y escritura archivadas en la carpeta del grupo.', norma: 'Art. 66 LGT' });

    /* Estrategias (hipótesis de ejemplo, a validar con la asesoría) */
    put('estrategias/es1', { id: 'es1', titulo: 'Grupo fiscal con las filiales que lleguen al 75 %', objetivo: 'Ahorro fiscal', que: 'Valdenorte y las sociedades de las que tenga al menos el 75 % tributan juntas: las pérdidas de unas compensan los beneficios de otras.', hoy: 'Entrarían Valdenorte Mantenimiento (80 %) y Proyectos Exteriores (100 %). Montajes Norte se queda en el 73 % y Naves Modulares en el 56 %.', requisitos: ['≥ 75 % durante todo el ejercicio', 'Mismo cierre de ejercicio', 'Ninguna sociedad en causa de disolución al empezar'], pasos: ['Comprar el 25 % de Tomás Arango y el 10 % de Valdenorte Mantenimiento en Montajes Norte', 'Disolver Proyectos Exteriores', 'Acuerdos de las juntas y comunicación a Hacienda antes de empezar el ejercicio'], ojo: 'Proyectos Exteriores está en causa de disolución: mejor liquidarla antes. Hipótesis de ejemplo, a validar con la asesoría.', cuadro: [{ indicador: 'Sociedades en el grupo fiscal', hoy: '0', con: '3 (con Montajes Norte)', dif: '+3' }, { indicador: 'Control de Montajes Norte', hoy: '73 %', con: '100 %', dif: '+27 puntos' }], ahorro: 0 });
    put('estrategias/es2', { id: 'es2', titulo: 'Llegar al 5 % de Helionorte', objetivo: 'Ahorro fiscal', que: 'Con un 5 % o más, los dividendos y la ganancia de una venta quedan casi exentos en Valdenorte.', hoy: 'Valdenorte tiene el 4,5 %.', requisitos: ['≥ 5 % del capital', 'Mantenerlo al menos un año'], pasos: ['Comprar 300 participaciones a los minoritarios', 'Anotar la compra en el libro registro de Helionorte'], ojo: 'El ahorro depende de lo que reparta Helionorte. Cifras de ejemplo.', cuadro: [{ indicador: 'Participación', hoy: '4,5 %', con: '5 %', dif: '+0,5 puntos' }, { indicador: 'Coste estimado de la compra', hoy: '—', con: '2.600 € a 3.200 €', dif: '' }], ahorro: 2100 });
    put('estrategias/es3', { id: 'es3', titulo: 'Ordenar el dinero que se mueve dentro del grupo', objetivo: 'Protección', que: 'Contratos, interés y renta de mercado para préstamos y alquileres entre sociedades.', hoy: '395.000 € prestados sin contrato y la nave alquilada sin contrato.', requisitos: ['Contrato escrito', 'Interés y renta de mercado', 'Aprobación en junta con abstención de los interesados'], pasos: ['Calcular interés y renta con la asesoría', 'Firmar los contratos', 'Aprobarlos en junta'], ojo: 'Exposición estimada de ejemplo: interés de mercado del 4 % sobre 395.000 € durante los cuatro ejercicios no prescritos.', cuadro: [{ indicador: 'Préstamos sin contrato', hoy: '395.000 €', con: '0 €', dif: '-395.000 €' }], ahorro: 0, proteccion: 63200 });
    put('estrategias/es4', { id: 'es4', titulo: 'Separar el patrimonio de la familia del riesgo de las sociedades', objetivo: 'Protección', que: 'Sustituir los avales personales por garantías de las sociedades y no firmar avales nuevos sin acuerdo de la familia.', hoy: 'Ramón Valdés y Carmen Ordóñez avalan 1,16 M€.', requisitos: ['Relación de avales', 'Acuerdo con los bancos'], pasos: ['Relación de avales', 'Negociar con cada banco', 'Protocolo familiar: quién puede avalar y cuándo'], ojo: 'Depende de que los bancos acepten otras garantías. Ejemplo.', cuadro: [{ indicador: 'Avales personales de la familia', hoy: '1.160.000 €', con: '0 €', dif: '-1.160.000 €' }], ahorro: 0, proteccion: 0 });

    /* Supuestos guardados (la salida del socio y la compra para llegar al 5 %) */
    put('supuestos/s1', { nombre: 'Salida de Tomás Arango: Valdenorte compra su 25 %', acciones: [{ tipo: 'compra', soc: 'montajes', vendedor: 'Tomás Arango Ejemplo', comprador: 'valdenorte', pct: 25, precio: 180000 }], creado: '2026-11-20T10:00:00.000Z' });
    put('supuestos/s2', { nombre: 'Montajes Norte al 100 % y Helionorte al 5 %', acciones: [{ tipo: 'compra', soc: 'montajes', vendedor: 'Tomás Arango Ejemplo', comprador: 'valdenorte', pct: 25, precio: 180000 }, { tipo: 'compra', soc: 'montajes', vendedor: 'Valdenorte Mantenimiento Industrial, S.L.', comprador: 'valdenorte', pct: 10, precio: 72000 }, { tipo: 'compra', soc: 'helionorte', vendedor: 'Otros socios minoritarios ' + EJ, comprador: 'valdenorte', pct: 0.5, precio: 2600 }], creado: '2026-11-27T10:00:00.000Z' });

    /* Actas: la junta ordinaria de Valdenorte firmada, la renovación del cargo en Mantenimiento para firmar y la retribución en borrador */
    const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const acta = (id, s, plantilla, titulo, fecha, organo, estado, riesgos, orden, acuerdos) => {
      const S = out['sociedades/' + s], socs = S.socios.filter((x) => x.pct).map((x) => `<tr><td>${escH(x.nombre)}</td><td class="n">${String(x.pct).replace('.', ',')} %</td></tr>`).join('');
      const html = `<div class="ad-cab"><b>${escH(S.nombre.toUpperCase())}</b><span>Documento de ejemplo · datos inventados</span></div><h1>${organo === 'junta' ? 'ACTA DE LA JUNTA GENERAL UNIVERSAL DE SOCIOS' : 'DECISIÓN DEL ÓRGANO DE ADMINISTRACIÓN'}</h1><p>Fecha: ${fecha.split('-').reverse().join('/')}. ${organo === 'junta' ? 'Asisten los socios titulares de la totalidad del capital:' : ''}</p>${organo === 'junta' ? `<table class="ad-tab"><tbody>${socs}</tbody></table>` : ''}<h2>Orden del día</h2><ol>${orden.map((o) => `<li>${escH(o)}</li>`).join('')}</ol><h2>Acuerdos</h2>${acuerdos.map((a, i) => `<h3>${i + 1}. ${escH(a[0])}</h3><p>${escH(a[1])}</p>`).join('')}<p>Ningún acuerdo se antedata: lo anterior se ratifica con efectos desde su fecha.</p>`;
      put('actas/' + id, { soc: s, plantilla, titulo, fecha, organo, estado, firmas: {}, riesgos, valores: { fecha }, html, creada: fecha + 'T10:00:00.000Z' });
    };
    acta('acta-ej1', 'valdenorte', 'cuentas', 'Junta ordinaria: cuentas anuales, aplicación del resultado y depósito', '2026-06-18', 'junta', 'inscrita', [], ['Aprobación de las cuentas anuales de 2025.', 'Aplicación del resultado.', 'Gestión social.'], [['Cuentas', 'Se aprueban las cuentas anuales de 2025, con un resultado de 153.150 €.'], ['Aplicación del resultado', 'Dividendo de 60.000 € y el resto a reservas voluntarias.'], ['Depósito', 'Se faculta al presidente para depositar las cuentas en el Registro Mercantil.']]);
    acta('acta-ej2', 'mantenimiento', 'administracion', 'Cese y nombramiento de administrador', '2026-12-10', 'junta', 'para firmar', ['r11'], ['Renovación del cargo de administradora única.'], [['Renovación', 'Se reelige a Lucía Valdés como administradora única por plazo indefinido, previa modificación del artículo 15 de los estatutos.']]);
    acta('acta-ej3', 'valdenorte', 'retribucion', 'Retribución del cargo de administrador', '2026-12-15', 'junta', 'borrador', ['r17'], ['Modificación del artículo 12 de los estatutos.', 'Importe máximo anual de la retribución de los consejeros.'], [['Estatutos', 'El cargo de consejero pasa a ser retribuido, con una asignación fija anual.'], ['Importe máximo', 'Se fija el importe máximo anual para el conjunto del consejo, a concretar con la asesoría.']]);

    /* Historial de cambios del mapa de ejemplo */
    [['01', '2026-10-06T09:12:00.000Z', 'Mapa creado con 18 escrituras · 11 sociedades · cabecera: Valdenorte (ejemplo)'], ['02', '2026-10-06T09:14:00.000Z', 'Lo que falta según el mapa recién creado: 9 documentos'],
      ['03', '2026-10-20T11:30:00.000Z', 'Riesgo «Poder general a un antiguo director financiero»: resuelto'], ['04', '2026-11-20T10:00:00.000Z', 'Supuesto guardado: salida de Tomás Arango'], ['05', '2026-12-10T12:00:00.000Z', 'Acta generada: Cese y nombramiento de administrador']]
      .forEach(([n, fecha, texto]) => put('historial/ej' + n, { fecha, texto }));

    /* Configuración: grupo, cabecera, versión del ejemplo y el resumen de cómo funciona el grupo */
    put('config/general', { ejemplo: true, ejemplo_version: VERSION_MODELO, ficticio: true, contexto: 'grupo familiar de la empresa modelo (todos los datos son ficticios, creados para la demostración)', grupo: { nombre: 'Grupo Valdenorte (ejemplo)', corto: 'Grupo Valdenorte' }, cabecera: 'valdenorte', cabecera_confirmada: true, cabecera_motivo: 'es socia de diez sociedades del grupo', creada: '2026-10-06T09:12:00.000Z', ultima_actualizacion: '2026-12-15T10:00:00.000Z',
      resumen: {
        titulo: 'Cómo funciona el Grupo Valdenorte',
        parrafos: [
          'Valdenorte Estructuras y Montajes, S.L. es la cabecera: fabrica y monta estructuras metálicas desde 1996 y es socia de diez sociedades. Ramón Valdés tiene el 60 % y sus hijos, Javier y Lucía, el 20 % cada uno.',
          'Debajo no hay una estructura limpia. Dos filiales son casi enteras (Valdenorte Mantenimiento, 80 %, y Proyectos Exteriores, 100 %). Inmuebles Valdés, dueña de la nave donde trabaja Valdenorte, la comparte con Ramón y Carmen. En Naves Modulares entraron en 2025 un fondo (30 %) y una inversora privada. Galvanizados es una empresa conjunta al 50 % con un socio industrial, y hay dos participaciones minoritarias: Peñaclara Proyectos (35 %) y Helionorte (4,5 %).',
          'Montajes Norte tiene tres socios: Valdenorte, Valdenorte Mantenimiento (una filial que es socia de otra) y un socio del 25 % que ha pedido salir. Montajes Norte, a su vez, tiene el 75 % de Norte Eólica, la nieta del grupo.',
          'El dinero se mueve sobre todo con préstamos entre sociedades, tres de ellos sin contrato, y con el alquiler de la nave. Las filiales no reparten dividendos. Ramón y Carmen avalan con su patrimonio 1,16 M€ de deuda de Inmuebles Valdés y de Naves Modulares.',
          'Dos sociedades no encajan con los papeles: Valdenorte Logística aparece en las cuentas pero no tiene escrituras, y Proyectos Exteriores no tiene actividad desde 2021 y está en causa de disolución.'
        ],
        riesgos: [
          'Proyectos Exteriores, en causa de disolución y con las cuentas de 2024 sin depositar.',
          'Préstamos y alquiler dentro del grupo sin contrato ni interés de mercado.',
          'Avales personales de la familia por 1,16 M€.',
          'Montajes Norte: un socio del 25 % quiere salir y no hay precio pactado.',
          'Galvanizados: empresa conjunta al 50 % sin forma de desbloquear un desacuerdo.',
          'Ramón Valdés administra cinco sociedades sin poderes de respaldo ni plan de relevo.'
        ]
      } });
    return out;
  }

  A.ejemploMapa = function (clave) {
    // La empresa modelo (y cualquier clave desconocida) tiene su propio grupo, hecho a mano
    if (clave === 'modelo' || !VAR[clave]) return grupoValdenorte();
    const v = VAR[clave], out = {}, put = (ruta, d) => { out[ruta] = d; };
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
    // Dos escrituras de ejemplo tienen sus páginas guardadas (la del riesgo y, en una, la primera); las demás, no
    const GUARDADAS = { r1: 'e3', r3: 'e2' }, PAGS = { e2: 6, e3: 4 }, okPags = { e2: [1, 5], e3: [3] };
    for (const [id, , , , , , , , , , doc, pag, pasaje] of R) if (GUARDADAS[id]) { const e = GUARDADAS[id]; put(`paginas/${e}_${pag}`, paginaGuardada(e, pag, doc, pasaje)); if (e === 'e2') put('paginas/e2_1', paginaGuardada('e2', 1, doc, 'Comparecen los socios fundadores y constituyen la sociedad (ejemplo).')); }
    /* Criterio de los tres textos (LSC, RRM y Código de Comercio): incumplimiento solo con un artículo que se incumple;
       riesgo a revisar si la escritura es válida pero se prevé una consecuencia; el préstamo dentro del grupo sale de las
       cuentas y es fiscal (art. 18 LIS), no de una escritura. */
    const CLS = { r1: ['incumplimiento', 'Art. 104 LSC'], r2: ['', 'Art. 18 LIS'], r3: ['incumplimiento', 'Art. 217 LSC'], r4: ['revisar', 'Art. 107 LSC'], r5: ['incumplimiento', 'Art. 279 LSC'], r6: ['revisar', 'Art. 94 RRM'] };
    for (const [id, soc, nivel0, alcance, titulo, que, porque, accion, tema, area, doc, pag, pasaje, peso0] of R) {
      const [clase, norma] = CLS[id] || ['', ''], nivel = clase === 'revisar' ? 'verde' : nivel0, peso = clase === 'revisar' ? null : peso0;
      put('riesgos/' + id, Object.assign({ clase: clase || undefined, norma }, { id, soc, nivel, alcance, titulo, que, porque, accion, tema, area, quien: 'Abogado o asesoría', estado: 'abierto', peso, fuente: doc, ev: GUARDADAS[id] ? { nombre: doc, pagina: pag, esc: GUARDADAS[id], cita: pasaje } : { nombre: doc, pagina: pag, img: pagina(doc, pasaje, pag) } }));
    }
    // Una nota (sin incumplimiento): lo aceptó el notario y consta inscrito
    put('notas/nt1', { id: 'nt1', soc: O.id, titulo: 'Un compareciente se identifica con su DNI', que: 'El notario identifica a un compareciente por su DNI y la escritura consta inscrita en el Registro Mercantil.', motivo: 'El notario lo aceptó y consta inscrita: no incumple ningún artículo de la LSC, el RRM ni el Código de Comercio.', ev: { nombre: 'Escritura de constitución 456/2008 (ejemplo)', esc: 'e2', pagina: 1, cita: 'Comparecen los socios fundadores y constituyen la sociedad (ejemplo).' }, fuente: 'Escritura de constitución 456/2008 (ejemplo)' });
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
      .forEach(([id, soc, nombre, fecha, protocolo]) => put('escrituras/' + id, Object.assign({ soc, nombre, fecha, protocolo }, PAGS[id] ? { paginas: { total: PAGS[id], ok: okPags[id], motivo: 'largo' } } : {})));
    [['d1', C.id, '10/03/2008', 'Escritura de constitución', '111/2008', `Constitución de ${C.corto} (ejemplo).`], ['d2', O.id, '20/05/2008', 'Escritura de constitución', '456/2008', 'Constitución; el art. 12 dice que el cargo de administrador es gratuito (ejemplo).'], ['d3', M.id, '02/02/2021', 'Ampliación de capital', '789/2021', 'Entra un socio externo (ejemplo).'], ['d4', C.id, '15/06/2023', 'Transmisión de participaciones', '1.234/2023', 'Transmisión de participaciones entre familiares (ejemplo).']]
      .forEach(([id, soc, fecha, tipo, ref, resumen]) => put('docsoc/' + id, { soc, fecha, tipo, ref, resumen }));
    put('movimientos/m1', { id: 'm1', soc: C.id, titulo: 'Poner al día el libro registro de socios', detalle: 'Anotar la transmisión de 2023 y legalizar el libro.', plazo: 'Este mes', estado: 'pendiente', riesgos: ['r1'] });
    put('movimientos/m2', { id: 'm2', soc: O.id, titulo: 'Contrato de préstamo dentro del grupo', detalle: 'Contrato con interés de mercado y aprobación en junta.', plazo: '30 días', estado: 'en marcha', riesgos: ['r2'] });
    put('tributaria/t1', { id: 't1', titulo: 'Operaciones vinculadas sin documentar', calificacion: 'prioridad', estado: 'pendiente', plazo: '60 días', dias: 60, socs: [O.id, C.id], situacion: 'Préstamo dentro del grupo sin contrato ni interés (ejemplo).', porque: 'Es de lo primero que se revisa en una comprobación.', solucion: 'Contrato, interés de mercado y, si procede, modelo 232.', norma: 'Art. 18 LIS', documentos: ['Contrato de préstamo', 'Cálculo del interés'] });
    put('tributaria/t2', { id: 't2', titulo: 'Retribución del administrador sin base estatutaria', calificacion: 'revisar', estado: 'pendiente', plazo: '90 días', dias: 90, socs: [O.id], situacion: 'Nómina de administrador con cargo gratuito en estatutos (ejemplo).', porque: 'Puede discutirse la deducibilidad del gasto.', solucion: 'Modificación estatutaria y acuerdo de junta.', norma: 'Art. 15.e LIS; art. 217 LSC' });
    put('estrategias/es1', { id: 'es1', titulo: `Grupo fiscal entre ${C.corto} y sus participadas (ejemplo)`, objetivo: 'Ahorro fiscal', que: 'Si la cabecera tiene al menos el 75 % de una sociedad, pueden tributar juntas y compensar resultados.', hoy: 'Hipótesis de ejemplo: falta estudiar el efecto con las cuentas de todas las sociedades.', requisitos: ['≥ 75 % durante todo el ejercicio', 'Mismo cierre de ejercicio'], pasos: ['Cálculo con la asesoría', 'Acuerdo de las juntas', 'Comunicación a Hacienda antes del inicio del ejercicio'], ojo: 'Hipótesis de ejemplo: a validar con la asesoría.', cuadro: [{ indicador: 'Sociedades en el grupo fiscal', hoy: '0', con: 'Según participación', dif: '' }], ahorro: 0 });
    put('config/general', { ejemplo: true, contexto: v.contexto, grupo: { nombre: v.grupo, corto: v.grupoCorto }, cabecera: C.id, cabecera_confirmada: true, cabecera_motivo: `es socia de las sociedades del grupo (${[O, M, X].filter((x) => x && x.socios.some(([q]) => q === '@cab')).map((x) => x.corto).join(', ') || 'ejemplo'})`, creada: '2026-01-01T00:00:00.000Z' });
    return out;
  };
  A.ejemploMapa.VARIANTES = ['modelo'].concat(Object.keys(VAR));
  // Versión del ejemplo de cada variante: el mapa de la empresa modelo guardado en un navegador con una versión anterior se renueva
  A.ejemploMapa.VERSION = { modelo: VERSION_MODELO };
  A.ejemploMapa.pagina = pagina;
})();
