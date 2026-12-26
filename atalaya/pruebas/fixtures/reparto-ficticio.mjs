// Atalaya · pruebas · exportación FICTICIA de la herramienta de oficina con proyectos, cuentas y equipo de un grupo inventado
// (Grupo Alcor), para probar el reparto por los mundos y la vista de grupo. Nada corresponde a ninguna empresa real.
const Y = new Date().getFullYear();
const proy = (id, soc, estado, nombre, venta, coste, ano, mas) => ({ id, soc, estado, nombre, venta_est: venta, total_gastos: coste, compra: coste / 2, reforma: coste / 4, ano_venta: ano, mes_venta: 5, f_compra: `${ano - 1}-04-30`, f_venta: `${ano}-04-30`, provincia: 'ZARAGOZA', inv_inversores: 1000, real: { venta: { prev: venta, real: 0 }, total: { prev: coste, real: null } }, unidades_det: [], ...mas });
const cta = (soc, ejercicio, v, mas) => ({ id: `${soc}_${ejercicio}`, soc, ejercicio, cifra_negocios: v, aprovisionamientos: -v * 0.6, variacion_existencias: 0, gastos_personal: -v * 0.1, otros_gastos: -v * 0.1, amortizacion: 0, resultado: v * 0.15, tesoreria: v * 0.05, deudas_lp: v * 0.5, deudas_cp: 0, deudores: v * 0.1, acreedores: v * 0.05, existencias: v * 0.2, patrimonio_neto: v * 0.3, empleados: 4, ...mas });
export function exportacionReparto() {
  const porId = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
  return {
    sociedades: porId([
      { id: 'cartera', nombre: 'Cartera Alcor (ficticia), S.L.', corto: 'Cartera Alcor', cif: 'B00000001', socios: [{ nombre: 'Persona Uno', ref: 'p1', pct: 100, tipo: 'familia' }] },
      { id: 'norte', nombre: 'Alcor Norte (ficticia), S.L.', corto: 'Alcor Norte', cif: 'B00000002', socios: [{ nombre: 'Cartera Alcor', ref: 'cartera', pct: 80 }] },
      { id: 'sur', nombre: 'Alcor Sur (ficticia), S.L.', corto: 'Alcor Sur', cif: 'B00000003', socios: [{ nombre: 'Alcor Norte', ref: 'norte', pct: 50 }] },
      { id: 'dormida', nombre: 'Alcor Dormida (ficticia), S.L.', corto: 'Alcor Dormida', socios: [] },
      { id: 'ajena', nombre: 'Ajena (ficticia), S.L.', fuera_grupo: true, socios: [] }
    ]),
    proyectos: porId([
      proy('001', 'norte', 'VENDIDO', 'Casa Ficticia A', 300000, 200000, Y, { real: { venta: { real: 280000 }, total: { real: 210000 } }, bo_somrie: 40000, bo_inversores: 70000 }), proy('002', 'norte', 'EN OBRAS', 'Casa Ficticia B', 500000, 450000, Y),
      proy('003', 'norte', 'VTA A ALCOR', 'Local Ficticio C', 120000, 100000, Y), proy('004', 'norte', 'VENDIDO', 'Casa Ficticia D', 250000, 180000, Y - 1),
      proy('005', 'sur', 'VTA CON ARRAS', 'Edificio Ficticio E', 900000, 700000, Y), proy('006', 'cartera', 'EN VENTA', 'Nave Ficticia F', 400000, 390000, Y + 1), proy('007', 'ajena', 'VENDIDO', 'De otra sociedad', 1, 1, Y)
    ]),
    cuentas: porId([cta('norte', Y - 2, 800000), cta('norte', Y - 1, 1000000), cta('sur', Y - 1, 400000, { deudas_cp: -500, existencias: 240000 }), cta('cartera', Y - 1, 100000)]),
    org_perfiles: porId([
      { id: 'dir', orden: 1, perfil: 'Dirección general', persona: 'Aurelia', personas: ['aurelia'], area: 'Dirección', reporta_a: null, estado: 'cubierto', mision: 'Fijar el rumbo del grupo ficticio.', funciones: ['Estrategia', 'Hoy, además, lleva la caja'], tareas: ['Aprobar el presupuesto (con Bruno)'], decide: ['Inversiones'], objetivos: ['Propuesta FE: Antes de marzo, plan escrito', 'Propuesta FE: decidir el relevo de Bruno'], kpis: [{ nombre: 'Plan cumplido', meta: '≥ 80 % (propuesta FE)', frecuencia: 'mensual' }] },
      { id: 'ven', orden: 2, perfil: 'Responsable de ventas', persona: 'Bruno (salida prevista)', personas: ['bruno', 'carla'], area: 'Comercial', reporta_a: 'dir', estado: 'cubierto', mision: 'Vender en plazo.', funciones: ['Vender'], tareas: ['Informe semanal'], decide: [], objetivos: [], kpis: [] },
      { id: 'pos', orden: 3, perfil: 'Posventa', persona: 'Sin cubrir', personas: [], area: 'Comercial', reporta_a: 'ven', estado: 'sin_cubrir', mision: 'Atender incidencias.', funciones: ['Incidencias'], tareas: [], decide: [], objetivos: [], kpis: [] },
      { id: 'mkt', orden: 4, perfil: 'Marketing', persona: 'Carla', personas: ['carla'], area: 'Marketing', reporta_a: 'dir', estado: 'propuesto', mision: 'Dar a conocer.', funciones: ['Campañas'], tareas: [], decide: [], objetivos: [], kpis: [] }
    ]),
    devoluciones: { d1: { id: 'd1', inversor: 'Inversora Ficticia', capital: 1000 } },
    plan_acciones: porId([{ id: 'a01', titulo: 'Una ficha por producto', area: 'Marketing', quien: 'Carla (con la asesoría)', plazo: '30 días', prioridad: 'alta', estado: 'pendiente', detalle: 'Retirar las versiones antiguas.' }, { id: 'a02', titulo: 'Contratos entre sociedades', area: 'Legal', quien: 'Asesoría', plazo: '60 días', prioridad: 'media', estado: 'pendiente', detalle: 'Lo pidió «Bruno» en la entrevista.' }]),
    plan_lineas: porId([{ id: 'club', orden: 1, nombre: 'Club Ficticio (compra y venta)', que_hace: 'Compra, reforma y vende (DOC p.3).', cliente: 'Particulares.', como_gana: 'Comisión de gestión.', condiciones: 'Un 99 % garantizado', responsable: 'Carla (dos cargos)', riesgos: ['Sin cuenta de resultados'] }]),
    config: {
      marta: { objetivos: [{ de: 'Grupo', plazo: 'Largo', texto: 'Ganar 100.000 € al año («esos cien mil»)' }, { de: 'Carla', plazo: 'Corto', texto: 'Vender lo acumulado' }], cifras_marta: [{ dato: 'Coste de estructura', valor: '≈ 50.000 € («de memoria»)', nota: 'Cree que es poco' }], reuniones: [{ con: 'Dirección · caja', frecuencia: 'Semanal', seCumple: false, nota: 'Casi nunca se hace' }, { con: 'Ventas', frecuencia: 'Prevista' }], bloqueos: ['Bloqueo reservado'] },
      plan: { mision: { texto: 'Dar casa ficticia a quien la busca (DOC p.1).' }, vision: { texto: 'Sin aprobar' }, propuesta_valor: { texto: '«Todo en casa.»' }, objetivos_grupo: [{ texto: 'Poner 30 viviendas en el mercado', cifra: '30', plazo: '2027–2029', fuente: 'DOC p.7' }], funciones_por_empresa: [{ empresa: 'Club Ficticio', responsable: 'Carla', funciones: ['Relación con inversores'] }, { empresa: 'Finanzas (transversal)', responsable: 'Aurelia (equipo de 2)', funciones: ['Presupuestos'] }] },
      vision_equipo: { objetivos: [{ id: 'O1', titulo: 'Caja prevista', kpi: 'Semanas sobre el suelo', meta: 'Antes del 31/01/2027', lidera: 'dir', detalle: 'Previsión semanal.' }, { id: 'O2', titulo: 'Que no pase todo por Aurelia', kpi: 'x', meta: 'y' }] },
      organigrama: {
      personas: [{ id: 'aurelia', nombre: 'Aurelia', equipo: 'e1', reporta_a: null, nota: 'Nota reservada sobre Aurelia.' }, { id: 'bruno', nombre: 'Bruno', equipo: 'e2', reporta_a: 'aurelia', nota: 'Nota reservada.' }, { id: 'carla', nombre: 'Carla', equipo: 'e2', reporta_a: 'bruno' }, { id: 'jefes', nombre: 'Jefes de obra (Darío, Elsa)', equipo: 'e2', reporta_a: 'bruno' }, { id: 'gest', nombre: 'Gestoría', equipo: 'e3', reporta_a: 'aurelia' }],
      equipos: [{ id: 'e1', nombre: 'Dirección', responsable: 'aurelia' }, { id: 'e2', nombre: 'Comercial', responsable: 'bruno' }, { id: 'e3', nombre: 'Colaboradores externos' }]
    } }
  };
}
