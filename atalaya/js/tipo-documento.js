/* Atalaya 360° · Qué documento es cada archivo (sin IA y sin gastar consultas)
   Una lista cerrada de tipos. Cada tipo dice de qué familia es y para qué sirve al mapa: así solo se leen a fondo los
   documentos que pueden cambiar algo. Primero manda lo que dice el documento por dentro (su encabezamiento); si no tiene texto
   (un escaneo), lo que dice su nombre; y si tampoco, su carpeta. «seguro» es false cuando solo lo dice una pista.
   AtalayaTipos.tipoDe({ ruta, texto }) → { tipo, seguro, por, anio, cif, nombre, familia, mapa, origen } */
(function (raiz) {
  // tipo: [nombre, familia, para qué sirve al mapa: 'socios' (cambia quién tiene qué), 'contraste' (lo confirma), 'sociedad', 'cuentas', '']
  const TIPOS = {
    constitucion: ['Escritura de constitución', 'escritura', 'socios'],
    transmision: ['Compraventa o donación de participaciones', 'escritura', 'socios'],
    capital: ['Ampliación o reducción de capital', 'escritura', 'socios'],
    estructural: ['Fusión, escisión o disolución', 'escritura', 'socios'],
    acuerdos: ['Elevación a público de acuerdos', 'escritura', 'socios'],
    subsanacion: ['Subsanación o aclaración', 'escritura', 'socios'],
    titular_real: ['Acta de titular real', 'escritura', 'contraste'],
    administradores: ['Cese o nombramiento de administradores', 'escritura', 'sociedad'],
    domicilio: ['Cambio de domicilio', 'escritura', 'sociedad'],
    poder: ['Poder', 'escritura', 'sociedad'],
    estatutos: ['Estatutos', 'escritura', 'sociedad'],
    escritura: ['Escritura, tipo por precisar', 'escritura', 'socios'],
    nota_registral: ['Nota del Registro Mercantil', 'registro', 'contraste'],
    pacto_socios: ['Pacto de socios', 'contrato', 'contraste'],
    nota_convertible: ['Nota convertible o préstamo participativo', 'financiacion', 'contraste'],
    impuesto_sociedades: ['Impuesto sobre Sociedades (modelo 200)', 'fiscal', 'cuentas'],
    modelo_fiscal: ['Otro modelo de impuestos', 'fiscal', ''],
    cuentas_anuales: ['Cuentas anuales', 'contable', 'cuentas'],
    balance: ['Balance y cuenta de explotación', 'contable', 'cuentas'],
    sumas_saldos: ['Sumas y saldos', 'contable', 'cuentas'],
    mayor: ['Mayor de una cuenta', 'contable', ''],
    memoria: ['Memoria de las cuentas', 'contable', ''],
    acta_junta: ['Acta o certificación de la junta', 'societario', 'sociedad'],
    deposito_cuentas: ['Justificante del depósito de cuentas', 'registro', ''],
    pool_bancario: ['Deuda con los bancos', 'financiacion', 'cuentas'],
    inversores: ['Inversores por proyecto', 'gestion', 'contraste'],
    presupuesto: ['Presupuesto o previsión', 'gestion', ''],
    listado: ['Listado de ventas, compras, clientes o stock', 'gestion', ''],
    plantilla: ['Personas y nóminas', 'gestion', ''],
    contrato: ['Contrato', 'contrato', ''],
    transcripcion: ['Reunión o conversación', 'gestion', ''],
    informe: ['Informe o documento de trabajo', 'trabajo', ''],
    otro: ['Otro documento', 'otro', ''],
    sin_identificar: ['Sin identificar', 'otro', '']
  };
  const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_.\-,;:()«»"'’/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  const PART = '(de )?(las |los )?(participaciones|accions?|acciones|participacions)';
  // Por el nombre del archivo, de lo más concreto a lo más general (castellano y catalán)
  const NOMBRE = [
    ['impuesto_sociedades', /\b(mod(elo)? ?200|is ?200|200 +is|is +20\d\d|200 +20\d\d|impuesto( sobre| de)? sociedades|impost( sobre| de)? societats)\b/],
    ['modelo_fiscal', /\b(mod(elo)? ?(036|037|100|111|115|123|130|131|180|190|202|216|296|303|347|349|390|720)|iva|irpf|retenciones)\b/],
    ['deposito_cuentas', /\b(justificante|resguardo).*\b(deposito|registro|rm)\b|\bdeposito de cuentas\b/],
    ['acta_junta', /\b(acta|certificacion|certificado|aprobacion)\b.*\b(junta|aprobacion|cuentas|ccaa)\b|\bccaa\b.*\b(acta|certificacion|certificado)\b/],
    ['memoria', /\bmemoria\b/], ['sumas_saldos', /\bsumas y saldos\b|\bsumes i saldos\b/], ['mayor', /\b(libro )?mayor(es)?\b/],
    ['pool_bancario', /\bpool bancario\b|\bcirbe\b|\bdeuda bancaria\b/],
    ['inversores', /\binversor(es|s)?\b/],
    ['cuentas_anuales', /\b(cuentas anuales|ccaa|comptes anuals)\b/],
    ['balance', /\b(balances?|pyg|p y g|perdidas y ganancias|cuenta de (resultados|explotacion)|cta rtdos|resultados)\b/],
    ['nota_convertible', /\b(nota convertible|prestamo (participativo|convertible)|convertible note)\b/],
    ['pacto_socios', /\b(pacto|acuerdo|protocolo) (de |entre )?(socios|familiar|parasocial)|\bpactes? de socis\b/],
    ['titular_real', /\b(titular(idad)? real|manim?i?f?estaci\w*|acta (de )?manifest\w*)\b/],
    ['subsanacion', /\b(subsanaci\w*|aclaratoria|rectificacio\w*|esmena)\b/],
    ['transmision', new RegExp(`\\b(compra ?venta|venta|venda|compra|donacio\\w*|permuta|transmisio\\w*|cesion) ?${PART}\\b`)],
    ['capital', /\b(ampliaci?o?n?s?|aumento|augment|reducci\w*)( de)?( el)? ?capital\b|\bultima ampliacion\b/],
    ['estructural', /\b(fusion|escision|disolucion|liquidacion|transformacion|segregacion)\b/],
    ['constitucion', /\bconstituci\w*\b/],
    ['administradores', /\b(cese|cambio|nombramiento|renuncia|nomenament|cessament)\b.*\badmin\w*|\badministrador(a|es)?\b/],
    ['domicilio', /\b(traslado|cambio|canvi|trasllat)( de)? domicili\w*|\bdomicilio social\b/],
    ['poder', /\bpoder(es)?\b|\bapoderamiento\b/], ['acuerdos', /\belevaci\w*\b/], ['estatutos', /\bestatuto?s\b/],
    ['nota_registral', /\bnota (simple|registral|informativa)\b/],
    ['escritura', /\b(escritura|escriptura|copia (simple|autorizada)|notari\w*|protocolo \d+)\b/],
    ['transcripcion', /\b(transcrip\w*|reunion\w*|entrevista\w*|llamada\w*|grabacion\w*)\b/],
    ['presupuesto', /\b(presupuesto|pressupost|prevision|previsiones|forecast|budget)\b/],
    ['plantilla', /\b(empleados|trabajadores|nominas?|organigrama|rrhh|recursos humanos|plantilla( de personal)?)\b/],
    ['listado', /\b(ventas|compras|clientes|proveedores|stock|existencias|inventario|articulos|facturas|facturacion|cobros|pagos|pedidos|extracto)\b/],
    ['contrato', /\bcontrato\b|\bcontracte\b/],
    ['informe', /\b(informe|diagnostico|analisis|propuesta|presentacion|borrador|resumen|notas?|control)\b/]
  ];
  // Por dentro: solo el encabezamiento de una escritura dice qué se otorga; después, un notario cita muchas otras
  const NOTARIAL = /\b(ante mi|davant meu|notari[oa]?|notario del ilustre colegio|protocolo|comparecen|compareixen|otorgan|atorguen)\b/g;
  const TITULO = [
    ['titular_real', /\bacta de (manifestaci\w*|titular\w*)|\btitular(idad)? real\b/], ['subsanacion', /\bescritura de (subsanaci\w*|rectificaci\w*|aclaraci\w*)/],
    ['transmision', new RegExp(`\\b(compra ?venta|donacion|permuta|transmision|cesion|venda) ${PART}`)],
    ['capital', /\b(ampliacion|aumento|reduccion|augment|ampliacio)( de|del)? capital\b/], ['estructural', /\bescritura de (fusion|escision|disolucion|liquidacion|transformacion)\b/],
    ['constitucion', /\b(escritura|escriptura) (publica )?de constitucio\w*|\bconstitucion de (la )?(sociedad|compania|mercantil)\b|\bfundacion simultanea\b/],
    ['administradores', /\b(cese|nombramiento|renuncia) (y nombramiento )?(de|del) (nuevo )?(administrador|organo|cargo)\w*/], ['domicilio', /\b(traslado|cambio) (de|del) domicilio\b/],
    ['poder', /\b(escritura de )?poder(es)? (general|especial|mercantil|notarial)?\b|\bapoderamiento\b/], ['acuerdos', /\belevacion a publico\b/]
  ];
  const veces = (t, rx) => (t.match(rx) || []).length;
  function porTexto(texto) {
    const t = plano(String(texto).slice(0, 40000)); if (t.length < 60) return null;
    const cab = t.slice(0, 5000);
    if (/\bmodelo 200\b/.test(cab) || (/\bimpuesto sobre sociedades\b/.test(cab) && /\b(declaracion|base imponible|autoliquidacion|ley del impuesto)\b/.test(t)) || (/\bdatos generales de identificacion\b/.test(cab) && /\b(complementaria|ley 49 2002|sociedades)\b/.test(cab))) return ['impuesto_sociedades', true];
    const mf = cab.match(/\bmodelo (036|037|111|115|123|130|131|180|190|202|216|296|303|347|349|390|720)\b/); if (mf) return ['modelo_fiscal', true];
    if (veces(t.slice(0, 15000), NOTARIAL) >= 3) {
      // El título es lo primero que aparece, no lo que se cita después
      let mejor = null; for (const [k, rx] of TITULO) { const i = cab.search(rx); if (i >= 0 && (!mejor || i < mejor[1])) mejor = [k, i]; }
      return mejor ? [mejor[0], true] : ['escritura', false];
    }
    if (/\bnota (simple )?informativa\b|\bregistro mercantil de\b.*\bdatos registrales\b/.test(cab)) return ['nota_registral', true];
    if (/\bnota convertible\b|\bprestamo (participativo|convertible)\b/.test(cab)) return ['nota_convertible', true];
    if (/\bpacto (de|entre) socios\b|\bpacto parasocial\b/.test(cab)) return ['pacto_socios', true];
    if (/\bdeposito de cuentas\b/.test(cab) && /\b(justificante|presentacion|registro mercantil)\b/.test(cab) && t.length < 9000) return ['deposito_cuentas', true];
    if (/\b(acta|certificacion|certifica)\b/.test(cab) && /\bjunta general\b/.test(cab)) return ['acta_junta', true];
    if (/\bsumas y saldos\b/.test(cab)) return ['sumas_saldos', true];
    if (/\bpool bancario\b/.test(cab)) return ['pool_bancario', true];
    const cu = veces(t, /\b(activo no corriente|activo corriente|pasivo corriente|patrimonio neto|perdidas y ganancias|cuenta de resultados|importe neto de la cifra de negocios|amortizacion del inmovilizado)\b/g);
    if (/\bmemoria\b/.test(cab) && /\b(bases de presentacion|normas de registro|actividad de la empresa)\b/.test(t)) return ['memoria', true];
    if (cu >= 2) return [/\bcuentas anuales\b/.test(cab) ? 'cuentas_anuales' : 'balance', true];
    if (/\bcontrato de\b/.test(cab) && /\b(reunidos|estipulaciones|clausulas)\b/.test(t)) return ['contrato', true];
    return null;
  }
  const FAM_CARPETA = [['escritura', /\b(escrituras?|notari\w*|protocolos?|constitucion(es)?|poderes)\b/], ['cuentas_anuales', /\b(cuentas anuales)\b/], ['balance', /\b(balances?|contabilidad|contable|pyg)\b/], ['transcripcion', /\b(transcripciones|reuniones|grabaciones)\b/]];
  // Lo hecho al trabajar con la empresa no es una fuente: se guarda, pero no prueba nada en el mapa
  const TRABAJO = /\b(atalaya|analisis|entregables?|informes|trabajo|diagnosticos?|propuestas|presentaciones|borradores|auditoria|consultoria)\b/;
  function tipoDe(x) {
    const ruta = String((x && x.ruta) || ''), segs = ruta.split('/'), n = plano(segs[segs.length - 1].replace(/\.[a-z0-9]{2,5}$/i, '')), dirs = segs.slice(0, -1).map(plano).reverse();
    const pn = NOMBRE.find(([, rx]) => rx.test(n)), pt = porTexto((x && x.texto) || '');
    let r;
    if (pt && pt[1]) r = [pt[0], true, 'contenido'];
    else if (pn && !(pt && pt[0] === 'escritura' && TIPOS[pn[0]][1] !== 'escritura')) r = [pn[0], pn[0] !== 'escritura', 'nombre'];
    else if (pt) r = [pt[0], false, 'contenido'];
    else {
      // «1234.- NOMBRE.pdf»: un número de protocolo delante es como guardan las notarías y las gestorías sus escrituras
      const f = dirs.map((d) => FAM_CARPETA.find(([, rx]) => rx.test(d))).find(Boolean);
      r = /^\d{2,5} \D/.test(n) && /\.(pdf|jpe?g|png)$/i.test(ruta) ? ['escritura', false, 'numero de protocolo'] : f ? [f[0], false, 'carpeta'] : ['sin_identificar', false, ''];
    }
    const T = TIPOS[r[0]], t0 = String((x && x.texto) || '').slice(0, 20000), aF = n.match(/\b(20[0-4]\d)\b/) || dirs.join(' ').match(/\b(20[0-4]\d)\b/), aT = t0.match(/\bejercicio\D{0,20}(20[0-4]\d)\b/i);
    const cif = [...new Set((t0.match(/\b[ABJNUV][\s-]?\d{2}\.?\d{3}\.?\d{3}\b/g) || []).map((c) => c.replace(/\D/g, '').replace(/^/, c[0])))].slice(0, 4);
    const trabajo = r[0] === 'informe' ? 'trabajo' : !['escritura', 'fiscal', 'registro'].includes(T[1]) && dirs.some((d) => TRABAJO.test(d)) ? 'trabajo' : 'empresa';
    return { tipo: r[0], seguro: r[1], por: r[2], anio: aF ? +aF[1] : aT ? +aT[1] : null, cif, nombre: T[0], familia: T[1], mapa: T[2], origen: trabajo };
  }
  const api = { TIPOS, tipoDe, plano };
  raiz.AtalayaTipos = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
