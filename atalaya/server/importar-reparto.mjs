// Atalaya · Reparto por los mundos de lo que hay en la herramienta de oficina: proyectos, cuentas y equipo.
//
// Va después de importar el mapa societario (importar-mapa.mjs) y usa la misma exportación. Dos partes, sin dependencias:
//  1. convertirReparto(origen): proyectos → productos (ABC y margen) y ventas en camino de su sociedad; cuentas → simulador de
//     su sociedad (los mismos cálculos que al subirlas en la página); perfiles y organigrama → personas, puestos, equipos y
//     organigrama de la cabecera del grupo; objetivos, acciones, líneas, cifras declaradas y reuniones → plan de empresa y
//     mesa de la cabecera. Lo que falta se deja vacío y se dice: nada se inventa ni se estima.
//  2. planificarReparto(estado, lote): qué haría en una cuenta, sin escribir: sociedades que se dan de alta como empresas,
//     filas nuevas, iguales y en conflicto (se conserva la de la cuenta salvo que se marque), y el cuadre con el origen.
// Lo usa el servidor (POST /api/admin/users/<id>/empresas/<cabecera>/importar-reparto) y se puede lanzar a mano:
//   node server/importar-reparto.mjs <exportación> <carpeta de salida> [--matriz <sociedad>] [--sector inmobiliaria]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { leerExportacion, nrm, nrmSoc, huella } from './importar-mapa.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
let VG = null;
const vistaGrupo = () => {
  if (VG) return VG;
  const ctx = { module: { exports: {} } }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.resolve(AQUI, '../js/vista-grupo.js'), 'utf8'), ctx, { filename: 'vista-grupo.js' });
  return (VG = ctx.module.exports);
};

export const FORMATO = 'atalaya-reparto';
const esObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
const cent = (v) => (v == null ? null : Math.round(v * 100) / 100);
const clon = (v) => JSON.parse(JSON.stringify(v));
const vacio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

/* ---------- 1. Conversión ---------- */
const ETAPAS = ['Cerrando compra', 'En obras', 'En venta', 'Con arras', 'Vendida al grupo'];
// Estado del control de proyectos → nombre y, si aún no está vendido a un tercero, su etapa en «Ventas en camino»
function estadoDe(txt, sociedades) {
  const t = nrm(txt), m = /^(?:vta|venta|vendido) a (.+)$/.exec(t);
  if (/^vendid/.test(t) && !m) return { n: 'Vendido' };
  if (m) { const w = m[1].split(' ')[0]; return w.length > 3 && sociedades.some((s) => nrmSoc(s).split(' ').includes(w)) ? { n: 'Vendida al grupo', etapa: 'Vendida al grupo', intragrupo: true } : { n: 'Comprometida', etapa: 'Con arras' }; }
  if (/arras/.test(t)) return { n: 'Con arras', etapa: 'Con arras' };
  if (/en venta/.test(t)) return { n: 'En venta', etapa: 'En venta' };
  if (/obra/.test(t)) return { n: 'En obras', etapa: 'En obras' };
  if (/compra/.test(t)) return { n: 'Cerrando compra', etapa: 'Cerrando compra' };
  const n = String(txt || 'Sin estado'); return { n, etapa: n };
}
const mesesEntre = (a, b) => { const x = new Date(a + 'T00:00:00Z'), y = new Date(b + 'T00:00:00Z'); return isNaN(x) || isNaN(y) || y < x ? null : Math.max(1, Math.round((y - x) / 864e5 / 30.44)); };

function proyectosDe(P, nombres, revisar) {
  const out = {};
  for (const [id, p] of Object.entries(P)) {
    const soc = p.soc; if (!soc) { revisar.push(`Proyecto ${p.nombre || id}: sin sociedad, no se reparte.`); continue; }
    const E = estadoDe(p.estado, nombres), o = (out[soc] = out[soc] || { productos: [], oportunidades: [] });
    const venta = num(p.venta_est), coste = num(p.total_gastos), rv = p.real && p.real.venta ? num(p.real.venta.real) : null, rc = p.real && p.real.total ? num(p.real.total.real) : null;
    if (venta == null || coste == null) revisar.push(`Proyecto ${p.nombre || id}: sin ${venta == null ? 'venta' : 'coste'} previsto.`);
    const ano = num(p.ano_venta) || (p.f_venta ? +String(p.f_venta).slice(0, 4) : null), mes = num(p.mes_venta) || (p.f_venta ? +String(p.f_venta).slice(5, 7) : null), meses = p.f_compra && p.f_venta ? mesesEntre(p.f_compra, p.f_venta) : null;
    // Un cero en lo registrado es que no se ha apuntado, no que se vendiera por nada
    const f = { ref: 'proy-' + id, nombre: String(p.nombre || id), unidades: 1, precio: cent(venta), cv: cent(coste), base: 'previsto', estado: E.n, ano, mes, meses, zona: p.provincia ? String(p.provincia) : '' };
    // Lo que se queda la empresa: su comisión de gestión y su parte del beneficio. El resto es de los inversores
    const pr = num(p.bo_somrie), pi = num(p.bo_inversores); if (pr != null && pi != null) f.propio = cent(pr);
    if (rv > 0) f.ventaReal = cent(rv); if (rc > 0) f.costeReal = cent(rc); if (E.intragrupo) f.intragrupo = true;
    o.productos.push(f);
    if (E.etapa) o.oportunidades.push(Object.assign({ ref: 'proy-' + id, cliente: f.nombre, importe: f.precio, etapa: E.etapa, prob: '', cierre: ano && mes ? `${ano}-${String(mes).padStart(2, '0')}-01` : '', comercial: '' }, E.intragrupo ? { intragrupo: true } : {}));
  }
  return out;
}

/* Cuentas → simulador, con el motor de la página (js/financials.js): el mismo punto de partida que al subirlas a mano */
let FIN = null;
function motor() {
  if (FIN) return FIN;
  const w = {}; w.window = w; w.console = { log() {}, warn() {}, error() {} }; w.Date = Date; vm.createContext(w);
  for (const f of ['sectors.js', 'engine.js', 'financials.js']) vm.runInContext(fs.readFileSync(path.resolve(AQUI, '../js', f), 'utf8'), w, { filename: f });
  return (FIN = w.Atalaya);
}
const SIM = (nombre, sector) => ({ empresaNombre: nombre || '', ejemplo: false, sinDatos: true, proyecto: '', sector,
  empresa: { ventas: 0, margen: 0, personal: 0, plantilla: 0, fijos: 0, caja: 0, deudaViva: 0, cuotaDeuda: 0, fondosPropios: 0, polizaLimite: 0, polizaDispuesta: 0, dso: 0, dio: 0, dpo: 0, crecimiento: 0 },
  inversion: { importe: 0, pctFin: 0, incVentas: 0, contrataciones: 0, fijosNuevos: 0, aportacion: 0, lineas: [] },
  humano: { mandos: 0, mandosFormados: 0, dependencia: 0, procesos: 0, rotacion: 0, clima: 0, polivalencia: 0, absentismo: 0, horasExtra: 0, sucesion: 0 }, opciones: [], hipotesis: [] });
function simuladorDe(nombre, sector, cuentas, revisar) {
  const anios = cuentas.slice().sort((a, b) => a.ejercicio - b.ejercicio).map((c) => {
    const g = (k) => num(c[k]), gasto = (k) => (g(k) == null ? null : Math.abs(g(k)));
    // Un saldo negativo en el balance no se puede usar: se deja sin dato y se dice
    const saldo = (k, t) => { const v = g(k); if (v != null && v < 0) { revisar.push(`${nombre}, cuentas de ${c.ejercicio}: ${t} con importe negativo (${Math.round(v).toLocaleString('es-ES')} €); se deja sin dato.`); return null; } return v; };
    const a = { anio: +c.ejercicio, ventas: g('cifra_negocios'), costeVentas: g('aprovisionamientos') == null && g('variacion_existencias') == null ? null : (gasto('aprovisionamientos') || 0) - (g('variacion_existencias') || 0),
      personal: gasto('gastos_personal'), otrosGastos: gasto('otros_gastos'), amortizacion: gasto('amortizacion'), gastosFinancieros: gasto('gastos_financieros'), impuestos: gasto('impuesto'), beneficio: g('resultado') != null ? g('resultado') : g('resultado_neto'), plantilla: g('empleados'),
      inmovilizado: saldo('activo_no_corriente', 'activo no corriente'), existencias: saldo('existencias', 'existencias'), clientes: saldo('deudores', 'deudores'), tesoreria: saldo('tesoreria', 'tesorería'), fondosPropios: g('patrimonio_neto'), deudaLP: saldo('deudas_lp', 'deudas a largo plazo'), deudaCP: saldo('deudas_cp', 'deudas a corto plazo'), proveedores: saldo('acreedores', 'acreedores') };
    Object.keys(a).forEach((k) => { if (a[k] == null) delete a[k]; }); if (c.fuente) a.doc = { nombre: String(c.fuente).slice(0, 300), oficial: true }; return a;
  });
  const sim = SIM(nombre, sector), A = motor(); sim.historico = { anios, ejemplo: false };
  try { A.fin.applyToState(sim, A.fin.analyze(sim.historico)); } catch (e) { /* cuentas sin ventas: se guardan igualmente */ }
  // Los parámetros que la inversión no trae, los del motor: sin proyecto (importes a cero) no cambian nada
  sim.inversion = Object.assign({}, A.defaultState().inversion, sim.inversion);
  if (sim.empresa.ventas > 0) sim.sinDatos = false; else revisar.push(`${nombre}: las cuentas guardadas no tienen ventas; el simulador se queda sin punto de partida.`);
  return clon(sim);
}

/* Equipo. Se traen puestos (misión, funciones, tareas, decisiones, objetivos e indicadores), quién ocupa cada uno y de quién
   depende. Se queda fuera lo que se opina de las personas: notas, citas, relevos o salidas previstas y qué hacen «hoy». */
function filtroTexto(cols) {
  const org = (cols.config && cols.config.organigrama) || {}, G = Array.isArray(org.personas) ? org.personas : [], perf = Object.values(cols.org_perfiles || {}), corto = (n) => String(n || '').replace(/\s*\(.*$/, '').trim();
  // Nombres de persona: los que nunca salen en minúscula en los perfiles («Apoyo» o «Fiscalista» no lo son)
  const corpus = ' ' + JSON.stringify(perf.map((o) => [o.perfil, o.mision, o.funciones, o.tareas, o.decide, o.objetivos, o.responsabilidades, o.kpis])).replace(/[^\p{L}]+/gu, ' ') + ' ', palabras = G.flatMap((p) => { const m = /\(([^)]*,[^)]*)\)/.exec(p.nombre || ''); return (m ? m[1] : corto(p.nombre)).split(/[\s,]+/); });
  const nombres = palabras.filter((w) => /^\p{Lu}/u.test(w) && w.length > 2 && !corpus.includes(` ${w.toLowerCase()} `)).map(nrm), delicado = /[«»"]|\bhoy\b|relevo|salida|sustitu|despid|decidir si|su propuesta/i, conNombre = (t) => nrm(t).split(' ').some((w) => nombres.includes(w));
  let nQuita = 0;
  const texto = (t) => { let s = String(t || '').replace(/^Propuesta \w{1,4}:\s*/i, 'Propuesta: ').replace(/\(propuesta \w{1,4}\)/gi, '(propuesta)'); s = s.replace(/\s*\(([^)]*)\)/g, (x, d) => (conNombre(d) || /verificar|provisional/i.test(d) ? '' : x)).trim(); if (delicado.test(s) || conNombre(s)) { nQuita++; return ''; } return s; };
  return { texto, conNombre, quitadas: () => nQuita };
}
function equipoDe(cols, omitido, filtro) {
  const org = (cols.config && cols.config.organigrama) || {}, G = Array.isArray(org.personas) ? org.personas : [], Q = Array.isArray(org.equipos) ? org.equipos : [];
  const perf = Object.entries(cols.org_perfiles || {}).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => (a.orden || 99) - (b.orden || 99)); if (!perf.length && !G.length) return null;
  const fuera = new Set(Q.filter((q) => /extern|famil/.test(nrm(q.nombre))).map((q) => q.id)), corto = (n) => String(n || '').replace(/\s*\(.*$/, '').trim();
  const quien = {}; // id de la herramienta → personas de Atalaya (una entrada puede reunir a varias: «Jefes de obra (A, B)»)
  const personas = [], puestos = [];
  G.forEach((p) => {
    if (fuera.has(p.equipo)) { omitido.push(`Fuera de la plantilla (${(Q.find((q) => q.id === p.equipo) || {}).nombre}): ${corto(p.nombre)}.`); return; }
    const m = /^([^(]+)\(([^)]*,[^)]*)\)/.exec(p.nombre || ''); const l = m ? m[2].split(',').map((x) => x.trim()).filter(Boolean) : [corto(p.nombre)];
    quien[p.id] = l.map((n, i) => { const x = { id: 'p-' + p.id + (m ? '-' + (i + 1) : ''), nombre: n, puestoId: '', area: '', responsable: '', consentimiento: false, _de: p }; personas.push(x); return x; });
    if (m) { const q = { id: 'q-' + p.id, nombre: m[1].trim(), area: '', mision: '', disc: null, roles: [], critico: false, sucesor: '', cobertura: 'cubierto', dependeDe: '' }; q._grupo = quien[p.id]; puestos.push(q); quien[p.id].forEach((x) => { x.puestoId = q.id; }); }
  });
  const { texto, quitadas } = filtro, q0 = quitadas();
  const lista = (l) => (Array.isArray(l) ? l.map(texto).filter(Boolean) : []);
  perf.forEach((o) => {
    const q = { id: 'q-' + o.id, nombre: String(o.perfil || o.id), area: String(o.area || ''), mision: texto(o.mision), disc: null, roles: [], critico: false, sucesor: '', cobertura: o.estado || '', dependeDe: o.reporta_a ? 'q-' + o.reporta_a : '', funciones: lista(o.funciones), tareas: lista(o.tareas), decide: lista(o.decide), objetivos: lista(o.objetivos), kpis: (o.kpis || []).filter(esObj).map((k) => ({ nombre: texto(k.nombre), meta: texto(k.meta), frecuencia: k.frecuencia || '' })).filter((k) => k.nombre) };
    q._ids = (o.personas || []).filter((id) => quien[id]); puestos.push(q);
  });
  puestos.sort((a, b) => !!a._grupo - !!b._grupo); // los grupos sin ficha, al final
  if (quitadas() > q0) omitido.push(`${quitadas() - q0} frases de los perfiles con nombres, citas, relevos o situaciones personales.`);
  omitido.push('Notas y observaciones sobre las personas, situaciones de equipo, DAFO y citas de entrevistas.');
  // Puesto principal de cada persona: el que encabeza y está cubierto; los demás, como otros puestos
  personas.forEach((x) => {
    const suyos = puestos.filter((q) => q._ids && q._ids.includes(x._de.id)), peso = (q) => (q._ids[0] === x._de.id ? 0 : 2) + (q.cobertura === 'propuesto' ? 3 : 0);
    suyos.sort((a, b) => peso(a) - peso(b)); if (!x.puestoId && suyos[0]) x.puestoId = suyos[0].id;
    const otros = suyos.filter((q) => q.id !== x.puestoId).map((q) => q.id); if (otros.length && !quien[x._de.id][1]) x.otrosPuestos = otros;
    const q = puestos.find((y) => y.id === x.puestoId), a = q && q.area ? q.area : (suyos[0] || {}).area || ''; x.area = a; if (q && !q.area) q.area = a;
    const j = x._de.reporta_a && quien[x._de.reporta_a]; if (j) x.responsable = j[0].id;
    if (q && q._grupo && !q.dependeDe && suyos.length) { const s = suyos.find((y) => y.id !== q.id); if (s) q.dependeDe = s.id; }
  });
  const equipos = Q.filter((q) => !fuera.has(q.id)).map((q) => ({ id: 't-' + q.id, nombre: String(q.nombre || q.id), objetivo: '', miembros: G.filter((p) => p.equipo === q.id).flatMap((p) => (quien[p.id] || []).map((x) => x.id)) })).filter((q) => q.miembros.length);
  // El mismo organigrama para el sistema estratégico: un recuadro por puesto y, debajo, su equipo
  const nodos = [], nombre = (id) => (personas.find((x) => x.id === id) || {}).nombre;
  puestos.forEach((q) => {
    const l = q._grupo ? q._grupo.map((x) => x.id) : personas.filter((x) => q._ids.includes(x._de.id)).sort((a, b) => q._ids.indexOf(a._de.id) - q._ids.indexOf(b._de.id)).map((x) => x.id), dep = q.dependeDe ? 'og-' + q.dependeDe.slice(2) : null;
    if (q._grupo) { nodos.push({ id: 'og-' + q.id.slice(2), puesto: q.nombre, persona: `${l.length} personas`, equipo: l.length, area: q.area, jefe: dep }); return; }
    nodos.push({ id: 'og-' + q.id.slice(2), puesto: q.nombre, persona: l[0] ? nombre(l[0]) : '', area: q.area, jefe: dep });
    l.slice(1).forEach((id) => { const x = personas.find((y) => y.id === id); if (x.puestoId === q.id) nodos.push({ id: 'og-' + q.id.slice(2) + '-' + id.slice(2), puesto: 'Equipo de ' + q.nombre.toLowerCase(), persona: x.nombre, area: q.area, jefe: 'og-' + q.id.slice(2) }); });
  });
  const areas = [...new Set(puestos.map((q) => q.area).filter(Boolean))].map((a) => ({ area: a, personas: personas.filter((x) => x.area === a).length, vacantes: puestos.filter((q) => q.area === a && q.cobertura === 'sin_cubrir').length }));
  personas.forEach((x) => delete x._de); puestos.forEach((q) => { delete q._ids; delete q._grupo; });
  return { personas, puestos, equipos, areas, nodos };
}

/* Plan de empresa y mesa de la cabecera: objetivos del grupo, del equipo y de quien lleva el club; acciones; líneas de negocio
   y departamentos; cifras dichas en las entrevistas (sin contrastar) y reuniones fijas. Cada fila lleva su origen. Fuera: las
   citas, lo que se opina de personas con nombre y las condiciones ofrecidas a los inversores. */
const ESTADOS_ACC = { hecha: 'Hecha', hecho: 'Hecha', en_curso: 'En marcha', 'en curso': 'En marcha', bloqueada: 'Bloqueada' };
function planDe(cols, revisar, omitido, filtro) {
  const C = cols.config || {}, M = esObj(C.marta) ? C.marta : {}, G = esObj(C.plan) ? C.plan : {}, E = esObj(C.vision_equipo) ? C.vision_equipo : {}, { texto, conNombre } = filtro, perf = cols.org_perfiles || {}, lista = (l) => (Array.isArray(l) ? l.filter(esObj) : []);
  // Texto de un documento de la empresa: sin las referencias a páginas ni las comillas; las frases con nombres, fuera
  const doc = (x) => String(x || '').replace(/\s*\([^()]*(?:p\.\s?\d|\b[A-Z]{2,6}\d*\b)[^()]*\)/g, '').replace(/\s*\([^()]{80,}\)/g, '').replace(/[«»]/g, '').split(/(?<=[.;])\s+/).filter((s) => s && !conNombre(s)).join(' ').replace(/\s+([.,;])/g, '$1').trim();
  const sinCita = (x) => String(x || '').replace(/\s*\([^()]*«[^()]*\)/g, '').trim(), clave = (s) => huella(nrm(s)).slice(0, 8);
  const quien = (x) => String(x || '').replace(/\s*\([^()]*\)/g, '').trim();
  const P = { mision: doc(esObj(G.mision) ? G.mision.texto : G.mision), propuesta: doc(esObj(G.propuesta_valor) ? G.propuesta_valor.texto : G.propuesta_valor), vision: '', objetivos: [], acciones: [], lineas: [], declaradas: [] }; let fuera = 0;
  if (G.vision || E.vision) revisar.push('Visión: no hay una aprobada por la propiedad; se deja vacía para que la escriba.');
  if (/rentab/i.test(P.mision) && /segur|garant/i.test(P.mision)) revisar.push('Misión: habla de una rentabilidad segura; que la revise la asesoría antes de usarla fuera.');
  const obj = (id, o) => { if (o.nombre) P.objetivos.push(Object.assign({ id, indicador: '', actual: '', meta: '', fecha: '' }, o)); else fuera++; };
  lista(E.objetivos).forEach((o) => obj('eq-' + (o.id || clave(o.titulo)), { nombre: texto(o.titulo), indicador: texto(o.kpi), cifra: texto(o.meta), detalle: texto(o.detalle), responsable: perf[o.lidera] ? String(perf[o.lidera].perfil || '') : '', origen: 'Plan de trabajo con el equipo' }));
  const nombreClub = (Object.values(perf).find((p) => /club/i.test(p.perfil || '')) || {}).perfil || 'Dirección';
  lista(M.objetivos).forEach((o) => { const g = /^grupo$/i.test(o.de || ''); obj('cl-' + clave(o.texto), { nombre: texto(sinCita(o.texto)), plazo: String(o.plazo || ''), responsable: g ? '' : nombreClub, origen: g ? 'Meta del grupo dicha en la reunión con el club' : 'Reunión con la responsable del club' }); });
  lista(G.objetivos_grupo).forEach((o) => obj('gr-' + clave(o.texto), { nombre: doc(o.texto), cifra: doc(o.cifra), plazo: /no consta/i.test(o.plazo || '') ? '' : doc(o.plazo), origen: 'Presentaciones del grupo' }));
  const rent = P.objetivos.filter((o) => /rentabilidad|contractual|TIR/i.test(o.nombre)).length; if (rent) revisar.push(`${rent} objetivos hablan de rentabilidad: antes de enseñarlos fuera, que los revise la asesoría.`);
  Object.entries(cols.plan_acciones || {}).filter(([, a]) => esObj(a)).sort(([a], [b]) => a.localeCompare(b)).forEach(([id, a]) => { const x = doc(a.titulo); if (!x) { fuera++; return; } P.acciones.push({ id: 'acc-' + id, area: String(a.area || 'Dirección'), accion: x, responsable: quien(a.quien), inicio: '', fin: '', estado: ESTADOS_ACC[nrm(a.estado)] || 'Pendiente', plazo: String(a.plazo || ''), prioridad: a.prioridad ? String(a.prioridad)[0].toUpperCase() + String(a.prioridad).slice(1) : '', detalle: texto(a.detalle) }); });
  // Líneas de negocio, con las funciones y el responsable que dice el reparto por empresa; los departamentos, aparte
  const palabras = (s) => nrm(s).split(' ').filter((w) => w.length > 3), L = Object.entries(cols.plan_lineas || {}).filter(([, l]) => esObj(l)).sort(([, a], [, b]) => (a.orden || 99) - (b.orden || 99)), F = lista(G.funciones_por_empresa), veces = {}; L.forEach(([, l]) => new Set(palabras(l.nombre)).forEach((w) => { veces[w] = (veces[w] || 0) + 1; })); const usadas = new Set();
  L.forEach(([id, l]) => { const ws = palabras(l.nombre).filter((w) => veces[w] === 1), f = F.find((x) => !usadas.has(x) && !/transversal|direccion general/.test(nrm(x.empresa)) && palabras(x.empresa).some((w) => ws.includes(w))); if (f) usadas.add(f); P.lineas.push({ id: 'lin-' + id, nombre: doc(l.nombre) || id, que: doc(l.que_hace), cliente: doc(l.cliente), ingresos: doc(l.como_gana), responsable: quien((f || l).responsable), funciones: f ? (f.funciones || []).map(doc).filter(Boolean) : [], riesgos: (l.riesgos || []).map(doc).filter(Boolean) }); });
  F.filter((f) => !usadas.has(f)).forEach((f) => P.lineas.push({ id: 'dep-' + clave(f.empresa), nombre: quien(f.empresa), que: '', cliente: '', ingresos: '', responsable: quien(f.responsable), funciones: (f.funciones || []).map(doc).filter(Boolean), riesgos: [] }));
  if (L.length) omitido.push('Condiciones, plazos y rentabilidades que se ofrecen a los inversores en cada línea.');
  lista(M.cifras_marta).forEach((c) => { const m = /de memoria|≈|\bcree\b/i.test(`${c.valor} ${c.nota}`), v = sinCita(c.valor); P.declaradas.push({ id: 'dec-' + clave(c.dato), dato: String(c.dato || ''), valor: v, nota: /[«»]|\bcree\b/i.test(c.nota || '') ? '' : texto(c.nota), memoria: m, fuente: 'Reunión con la responsable del club' }); });
  if (fuera) omitido.push(`${fuera} objetivos o acciones cuyo texto nombra a una persona o recoge una cita.`);
  // Mesa: las acciones del plan como tareas (la misma acción, enlazada) y las reuniones fijas con su frecuencia
  const FR = [[/diari/i, 'diaria'], [/seman/i, 'semanal'], [/mensual/i, 'mensual'], [/trimes/i, 'trimestral'], [/anual/i, 'anual']];
  const tareas = P.acciones.filter((a) => a.estado !== 'Hecha').map((a) => ({ id: 't-' + a.id, oid: 'estrategia:plan:' + a.id, t: a.accion, area: a.area, resp: a.responsable, fecha: '', tipo: 'importante', estado: 'pendiente', impacto: a.prioridad === 'Alta' ? 5 : 3, esfuerzo: 3, clave: false, mundo: 'estrategia', origen: 'Plan de empresa', notas: [a.plazo ? 'Plazo: ' + a.plazo : '', a.detalle].filter(Boolean).join('\n') })), repetitivas = []; let sinF = 0;
  lista(M.reuniones).forEach((x) => { const f = FR.find(([re]) => re.test(x.frecuencia || '')); if (!f) { sinF++; return; } repetitivas.push({ id: 'reu-' + clave(x.con), t: 'Reunión: ' + String(x.con).replace(/\s*·\s*/g, ', '), freq: f[1], hora: '', clave: false, resp: nombreClub, sinDia: f[1] !== 'diaria' }); });
  if (repetitivas.some((x) => x.sinDia)) revisar.push('Reuniones fijas: el origen dice cada cuánto, no qué día. Se fija en la mesa de trabajo.'); if (sinF) omitido.push(`${sinF === 1 ? 'Una reunión' : sinF + ' reuniones'} sin una frecuencia fija.`); if (lista(M.reuniones).some((x) => x.nota || x.seCumple != null)) omitido.push('Si cada reunión se celebra o no y los comentarios sobre ellas.');
  [['bloqueos', 'Bloqueos que cuenta la responsable del club.', M], ['necesidades', 'Necesidades del equipo, con sus citas.', E], ['alineamiento', 'Alineamiento de cada persona con el plan.', E], ['contradicciones', 'Contradicciones entre documentos y puntos para la asesoría.', G], ['criterios_inversion', 'Criterios de inversión y procesos internos: no hay todavía una pestaña para ellos.', G]].forEach(([k, s, o]) => { if (o[k] && (Array.isArray(o[k]) ? o[k].length : Object.keys(o[k]).length)) omitido.push(s); });
  const hay = P.mision || P.propuesta || P.objetivos.length || P.acciones.length || P.lineas.length || P.declaradas.length || repetitivas.length; return hay ? { plan: P, agenda: { tareas, repetitivas } } : null;
}

// Parte de la cabecera en cada sociedad: multiplicando los porcentajes conocidos por los caminos del mapa. Sin dato, sin dato.
function participaciones(S, matriz) {
  const de = (id, vistos) => { if (id === matriz) return 100; if (vistos.has(id)) return 0; const s = S[id]; if (!s || !(s.socios || []).length) return null; let t = 0, algo = false; const v = new Set(vistos).add(id);
    for (const x of s.socios || []) { if (!x || !x.ref || !S[x.ref]) continue; const a = de(x.ref, v); if (a === 0) continue; if (a == null || num(x.pct) == null) return null; t += a * x.pct / 100; algo = true; } return algo ? t : 0; };
  return Object.fromEntries(Object.keys(S).map((id) => { const p = de(id, new Set()); return [id, p == null ? null : Math.round(p * 100) / 100]; }));
}
function cabeceraDe(S) {
  const manda = (id) => Object.values(S).filter((s) => (s.socios || []).some((x) => x && x.ref === id && num(x.pct) !== 0)).length;
  return Object.keys(S).filter((id) => !(S[id].socios || []).some((x) => x && S[x.ref])).sort((a, b) => manda(b) - manda(a))[0] || Object.keys(S)[0];
}

export function convertirReparto(origen, op = {}) {
  const cols = typeof origen === 'string' ? leerExportacion(origen).cols : origen, revisar = [], omitido = [];
  const S = Object.fromEntries(Object.entries(cols.sociedades || {}).filter(([, s]) => esObj(s) && !s.fuera_grupo)); if (!Object.keys(S).length) throw new Error('La exportación no trae sociedades del grupo.');
  const matriz = op.matriz || cabeceraDe(S); if (!S[matriz]) throw new Error(`La sociedad «${matriz}» no está en la exportación.`);
  const nombres = Object.values(S).flatMap((s) => [s.nombre, s.corto]).filter(Boolean), P = cols.proyectos || {}, pr = proyectosDe(P, nombres, revisar), part = participaciones(S, matriz);
  const sector = op.sector || (Object.values(P).some((p) => p.compra && p.reforma) ? 'inmobiliaria' : 'servicios');
  const C = {}; Object.values(cols.cuentas || {}).forEach((c) => { if (c && c.soc && num(+c.ejercicio)) (C[c.soc] = C[c.soc] || []).push(c); });
  [...new Set([...Object.keys(pr), ...Object.keys(C)])].filter((s) => !S[s]).forEach((s) => { revisar.push(`«${s}» tiene proyectos o cuentas y no está entre las sociedades del grupo: no se reparte.`); delete pr[s]; delete C[s]; });
  const empresas = {}; Object.keys(S).forEach((s) => { const e = {}; if (pr[s]) e.comercial = Object.assign({ etapas: ETAPAS.slice() }, pr[s]); if (C[s]) e.simulador = simuladorDe(S[s].nombre || s, sector, C[s], revisar); if (Object.keys(e).length) empresas[s] = e; });
  const filtro = filtroTexto(cols), equipo = equipoDe(cols, omitido, filtro), dir = planDe(cols, revisar, omitido, filtro);
  if ((cols.devoluciones && Object.keys(cols.devoluciones).length) || Object.values(P).some((p) => p.inv_inversores)) omitido.push('Inversores y devoluciones: datos personales de terceros, pendientes de decidir.');
  if (Object.values(P).some((p) => (p.unidades_det || []).length)) omitido.push('Detalle por unidad de los proyectos y sus comentarios.');
  Object.entries(part).filter(([s, v]) => v == null && s !== matriz && empresas[s]).forEach(([s]) => revisar.push(`${S[s].corto || S[s].nombre}: no se conoce qué parte es de la cabecera; el atribuible del grupo no es fiable hasta completarla.`));
  const lote = { formato: FORMATO, version: 1, creado: new Date().toISOString(), matriz, sector,
    sociedades: Object.entries(S).map(([id, s]) => ({ id, nombre: String(s.nombre || s.corto || id), corto: String(s.corto || s.nombre || id), cif: s.cif || s.nif || '', participacion: part[id], datos: !!empresas[id] || id === matriz })), empresas, equipo, direccion: dir, revisar, omitido };
  lote.cuadre = cuadreLote(P, lote); return lote;
}
// Lo que dice el origen, contado directamente sobre los proyectos (no sobre lo convertido)
function cuadreLote(P, lote) {
  const o = {}; Object.values(P).forEach((p) => { if (!p.soc || !lote.sociedades.some((s) => s.id === p.soc)) return; const x = (o[p.soc] = o[p.soc] || { n: 0, venta: 0, coste: 0 }); x.n++; x.venta += num(p.venta_est) || 0; x.coste += num(p.total_gastos) || 0; });
  Object.values(o).forEach((x) => { x.venta = cent(x.venta); x.coste = cent(x.coste); }); return { proyectos: o, personas: lote.equipo ? lote.equipo.personas.length : 0, puestos: lote.equipo ? lote.equipo.puestos.length : 0, objetivos: lote.direccion ? lote.direccion.plan.objetivos.length : 0, acciones: lote.direccion ? lote.direccion.plan.acciones.length : 0 };
}

/* ---------- 2. Plan sobre una cuenta ----------
   estado: { registro: lista de empresas, dato(clave) → valor guardado } · op: { cabecera, usar: [ids], crear: [sociedades sin datos], fecha } */
const EJ_AREAS = [['Producción', 16, 31000], ['Comercial', 4, 42000], ['Oficina técnica', 3, 38000], ['Administración', 3, 29000], ['Logística', 2, 27000]];
const claveDato = (k, emp) => (emp === 'principal' ? k : `${k}--${emp}`);
const COMERCIAL = () => ({ ejemplo: false, clientes: [], productos: [], palancas: { precio: 0, volumen: 0, costeVariable: 0, fijos: 0, mix: 0 }, escenariosGuardados: [], oportunidades: [], objetivoAnual: 0, canales: [], zonas: [] });
export function validarReparto(l) {
  if (!esObj(l) || l.formato !== FORMATO || l.version !== 1 || !Array.isArray(l.sociedades) || !esObj(l.empresas)) throw Object.assign(new Error('El archivo no es un reparto de Atalaya.'), { code: 400 });
  if (l.sociedades.length > 200 || l.sociedades.some((s) => !esObj(s) || !/^[\w-]{1,40}$/.test(s.id || '')) || !l.sociedades.some((s) => s.id === l.matriz)) throw Object.assign(new Error('Las sociedades del reparto no son válidas.'), { code: 400 });
}
export function planificarReparto(estado, lote, op = {}) {
  validarReparto(lote);
  const usar = new Set(op.usar || []), crear = new Set(op.crear || []), fecha = op.fecha || new Date().toISOString(), filas = [], escribir = {}, reg = clon(estado.registro), cab = reg.find((e) => e.id === op.cabecera);
  if (!cab) throw Object.assign(new Error('Esa empresa no está en la cuenta.'), { code: 404 });
  // En Consultora el grupo es un cliente: su ficha hace de cabecera y sus sociedades cuelgan de ella («grupo»). Nunca se mira fuera
  const cli = !!op.cliente;
  if (!cli && (cab.rol === 'cliente' || cab.grupo)) throw Object.assign(new Error('La cabecera del grupo no puede ser una empresa cliente.'), { code: 400 });
  if (cli && (cab.id === 'principal' || cab.grupo)) throw Object.assign(new Error(cab.grupo ? 'Elija el cliente, no una de sus sociedades.' : 'Su propia empresa no es un cliente: elija el cliente al que pertenece el reparto.'), { code: 400 });
  const suya = (x) => (cli ? x.grupo === cab.id : x.rol !== 'cliente' && !x.grupo);
  const fila = (emp, que, id, nombre, est, det) => filas.push({ id: `${emp}/${que}/${id}`, empresa: emp, que, nombre, estado: est, detalle: det || '' });
  const deSoc = {}, altas = [], cif = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const real = (e) => { if (!e.datosReales) Object.assign(e, { datosReales: true, datosRealesDesde: fecha.slice(0, 10), datosRealesTs: fecha, datosRealesOrigen: 'importacion' }); };
  /* En un cliente, la cabecera es la sociedad que se eligió al darlo de alta como grupo: si no es la matriz del reparto (u optó
     por «ninguna»), las cuentas de la matriz van a su propia sociedad. El equipo y el plan van siempre a la ficha del cliente */
  const enCab = !cli ? lote.matriz : cab.mapaSoc ? cab.mapaSoc : reg.some((x) => x.grupo === cab.id && x.mapaSoc === lote.matriz) ? null : lote.matriz;
  if (cli) real(cab);
  for (const s of lote.sociedades) {
    let e = s.id === enCab ? cab : reg.find((x) => x !== cab && suya(x) && !x.modelo && (x.mapaSoc === s.id || (!x.mapaSoc && ((cif(s.cif) && cif(x.cif) === cif(s.cif)) || nrmSoc(x.nombre) === nrmSoc(s.nombre) || nrmSoc(x.nombre) === nrmSoc(s.corto)))));
    if (!e) {
      if (!s.datos && !crear.has(s.id)) continue;
      let id = 's-' + s.id.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 36); while (reg.some((x) => x.id === id)) id = id.slice(0, 37) + 'x';
      e = { id, nombre: s.nombre, sociedadNombre: s.corto, cif: s.cif || '', rol: 'filial', participacion: s.participacion, mapaSoc: s.id, sector: lote.sector, alta: fecha }; if (cli) e.grupo = cab.id; reg.push(e); altas.push({ id, nombre: s.nombre });
    }
    if (!e.mapaSoc) e.mapaSoc = s.id; if (!e.sociedadNombre) e.sociedadNombre = s.corto; if (!e.sector) e.sector = lote.sector; if (e === cab && !cli && e.rol !== 'holding') e.rol = 'holding';
    if (lote.empresas[s.id] || e === cab || altas.some((a) => a.id === e.id)) real(e);
    deSoc[s.id] = e.id;
  }
  const leer = (k, emp) => { const c = claveDato(k, emp); return clon(c in escribir ? escribir[c] : estado.dato(c) || null) ?? null; };
  // Une una lista: por «id de origen» o por nombre. Completa lo vacío; si hay algo distinto, manda la cuenta salvo que se marque.
  const unir = (emp, que, L, N, nom, idK, soloVacio) => N.map((f) => {
    const x = L.find((y) => y && y[idK] != null && y[idK] === f[idK]) || L.find((y) => y && nrm(y[nom]) && nrm(y[nom]) === nrm(f[nom]));
    if (!x) { L.push(clon(f)); fila(emp, que, f[idK] || nrm(f[nom]), f[nom], 'nuevo'); return f[idK]; }
    const ig = (a, b) => JSON.stringify(a) === JSON.stringify(b), ks = Object.keys(f).filter((k) => k !== idK && !ig(x[k], f[k]) && !vacio(f[k]) && !(soloVacio || []).includes(k)), falta = ks.filter((k) => vacio(x[k])), choca = ks.filter((k) => !vacio(x[k])), id = `${emp}/${que}/${f[idK] || nrm(f[nom])}`;
    falta.forEach((k) => { x[k] = clon(f[k]); }); if (vacio(x[idK])) x[idK] = f[idK];
    if (choca.length && usar.has(id)) choca.forEach((k) => { x[k] = clon(f[k]); });
    fila(emp, que, f[idK] || nrm(f[nom]), f[nom], choca.length ? (usar.has(id) ? 'sustituye' : 'conflicto') : falta.length ? 'completa' : 'igual', choca.map((k) => `${k}: ${String(typeof x[k] === 'object' ? '…' : x[k]).slice(0, 60)} → ${String(typeof f[k] === 'object' ? '…' : f[k]).slice(0, 60)}`).join(' · ')); return x[idK];
  });
  for (const [s, D] of Object.entries(lote.empresas)) {
    const emp = deSoc[s]; if (!emp) continue;
    if (D.comercial) {
      const v = leer('estrategia', emp) || {}, c = !v.comercial || v.comercial.ejemplo === true ? COMERCIAL() : Object.assign(COMERCIAL(), v.comercial); v.comercial = c;
      unir(emp, 'productos', c.productos, D.comercial.productos || [], 'nombre', 'ref'); unir(emp, 'oportunidades', c.oportunidades, D.comercial.oportunidades || [], 'cliente', 'ref');
      c.etapas = [...new Set((c.etapas || []).concat(D.comercial.etapas || []))]; escribir[claveDato('estrategia', emp)] = v;
    }
    if (D.simulador) {
      const v = leer('simulador', emp), libre = !v || !v.empresa || (v.ejemplo !== false && !v.sinDatos) || !(+v.empresa.ventas > 0), id = `${emp}/simulador/cuentas`, sinDoc = (h) => (h && Array.isArray(h.anios) ? Object.assign({}, h, { anios: h.anios.map(({ doc, ...x }) => x) }) : h), igualC = v && v.empresa && huella([v.empresa, sinDoc(v.historico)]) === huella([D.simulador.empresa, sinDoc(D.simulador.historico)]), faltaDoc = igualC && (D.simulador.historico.anios || []).some((x, i) => x.doc && !(v.historico.anios[i] || {}).doc), mismo = igualC && !faltaDoc, n = `Cuentas de ${D.simulador.historico.anios.map((a) => a.anio).join(', ')}`;
      // Las mismas cuentas de un reparto anterior con otro crecimiento automático: se corrige solo si nadie lo ha tocado
      const sinC = (e) => { const x = Object.assign({}, e); delete x.crecimiento; return x; }, auto = !mismo && v && v.empresa && v.dados && v.dados['empresa.crecimiento'] === 'cuentas' && huella([sinC(v.empresa), sinDoc(v.historico)]) === huella([sinC(D.simulador.empresa), sinDoc(D.simulador.historico)]);
      if (mismo) fila(emp, 'simulador', 'cuentas', n, 'igual');
      else if (faltaDoc) { escribir[claveDato('simulador', emp)] = Object.assign(v, { historico: clon(D.simulador.historico) }); fila(emp, 'simulador', 'cuentas', n, 'completa', 'se añade de qué documento sale cada ejercicio'); }
      else if (auto) { const d = Object.assign({}, v.dados); delete d['empresa.crecimiento']; escribir[claveDato('simulador', emp)] = Object.assign(v, { empresa: Object.assign({}, v.empresa, { crecimiento: D.simulador.empresa.crecimiento }), historico: clon(D.simulador.historico), dados: d }); fila(emp, 'simulador', 'cuentas', n, 'completa', `crecimiento anual: ${v.empresa.crecimiento} % → ${D.simulador.empresa.crecimiento} %`); }
      else if (libre || usar.has(id)) { const ej = !v || !v.empresa || (v.ejemplo !== false && !v.sinDatos); escribir[claveDato('simulador', emp)] = ej ? clon(D.simulador) : Object.assign(v, clon({ empresa: D.simulador.empresa, historico: D.simulador.historico, dados: D.simulador.dados || {}, ejemplo: false, sinDatos: D.simulador.sinDatos })); fila(emp, 'simulador', 'cuentas', n, libre ? 'nuevo' : 'sustituye'); }
      else fila(emp, 'simulador', 'cuentas', n, 'conflicto', `ventas: ${Math.round(+v.empresa.ventas)} → ${D.simulador.empresa.ventas}`);
    }
  }
  /* Los mismos proyectos cargados antes sin sociedad (desde la carpeta, todos en la cabecera) saldrían dos veces en el grupo:
     se quitan de la cabecera solo los que no tienen referencia y llegan ahora, con el mismo nombre, a otra sociedad */
  {
    const v = leer('estrategia', cab.id), L = v && v.comercial && v.comercial.ejemplo !== true ? v.comercial.productos || [] : [], van = {};
    for (const [s, D] of Object.entries(lote.empresas)) if (deSoc[s] && deSoc[s] !== cab.id) ((D.comercial && D.comercial.productos) || []).forEach((p) => { if (nrm(p.nombre)) van[nrm(p.nombre)] = deSoc[s]; });
    const rep = L.filter((p) => p && vacio(p.ref) && van[nrm(p.nombre)]);
    if (rep.length) { rep.forEach((p) => fila(cab.id, 'repetidos', nrm(p.nombre), p.nombre, 'mueve', `estaba en la cabecera y pasa a ${(reg.find((e) => e.id === van[nrm(p.nombre)]) || {}).nombre}`)); v.comercial.productos = L.filter((p) => !rep.includes(p)); escribir[claveDato('estrategia', cab.id)] = v; }
  }
  if (lote.equipo) {
    const E = clon(lote.equipo), emp = cab.id, v = Object.assign({ v: 1, personas: [], puestos: [], equipos: [] }, leer('personas', emp) || {});
    // Quien ya estaba con otro identificador lo conserva: las referencias se cambian por el suyo
    const cambia = {}, casa = (L, N) => N.forEach((f) => { const x = L.find((y) => y.id === f.id) || L.find((y) => nrm(y.nombre) && nrm(y.nombre) === nrm(f.nombre)); if (x && x.id !== f.id) cambia[f.id] = x.id; });
    casa(v.personas, E.personas); casa(v.puestos, E.puestos); casa(v.equipos, E.equipos); const r = (x) => cambia[x] || x;
    E.personas.forEach((p) => { p.id = r(p.id); p.puestoId = r(p.puestoId); p.responsable = r(p.responsable); if (p.otrosPuestos) p.otrosPuestos = p.otrosPuestos.map(r); p.alta = fecha.slice(0, 10); }); E.puestos.forEach((q) => { q.id = r(q.id); q.dependeDe = r(q.dependeDe); }); E.equipos.forEach((q) => { q.id = r(q.id); q.miembros = q.miembros.map(r); });
    unir(emp, 'puestos', v.puestos, E.puestos, 'nombre', 'id', ['critico']); unir(emp, 'personas', v.personas, E.personas, 'nombre', 'id', ['alta', 'consentimiento']); unir(emp, 'equipos', v.equipos, E.equipos, 'nombre', 'id'); escribir[claveDato('personas', emp)] = v;
    const st = leer('estrategia', emp) || {}, pe = (st.personas = Object.assign({ areas: [] }, st.personas)); pe.areas = (pe.areas || []).filter((a) => !EJ_AREAS.some((x) => x[0] === a.area && x[1] === a.personas && x[2] === a.coste));
    unir(emp, 'areas', pe.areas, E.areas, 'area', 'ref');
    const og = pe.organigrama || {}, propios = (og.nodos || []).filter((x) => x.persona && !/^\d+ persona/.test(x.persona)), sinPos = (l) => l.map((x) => { const { x: a, y: b, ...z } = x; return z; }), id = `${emp}/organigrama/organigrama`;
    if (huella(sinPos(og.nodos || [])) === huella(E.nodos)) fila(emp, 'organigrama', 'organigrama', 'Organigrama', 'igual');
    else if (!propios.length || usar.has(id)) { pe.organigrama = { nodos: E.nodos, trazos: [] }; fila(emp, 'organigrama', 'organigrama', 'Organigrama', propios.length ? 'sustituye' : 'nuevo'); }
    else fila(emp, 'organigrama', 'organigrama', 'Organigrama', 'conflicto', `la cuenta tiene otro, con ${propios.length} puestos con persona`);
    escribir[claveDato('estrategia', emp)] = st;
  }
  if (lote.direccion) {
    const D = clon(lote.direccion), emp = cab.id, st = leer('estrategia', emp) || {}, ej = !st.plan || nrm(st.plan.mision).startsWith('fabricar soluciones fiables'), p = (st.plan = Object.assign({ mision: '', vision: '', propuesta: '', valores: [], dafoItems: { d: [], a: [], f: [], o: [] }, came: [], objetivos: [], areas: [], acciones: [] }, ej ? {} : st.plan));
    [['mision', 'Misión'], ['propuesta', 'Propuesta de valor']].forEach(([k, n]) => { const v = D.plan[k], id = `${emp}/identidad/${k}`; if (!v) return; if (p[k] === v) fila(emp, 'identidad', k, n, 'igual'); else if (vacio(p[k]) || usar.has(id)) { fila(emp, 'identidad', k, n, vacio(p[k]) ? 'nuevo' : 'sustituye'); p[k] = v; } else fila(emp, 'identidad', k, n, 'conflicto', `${String(p[k]).slice(0, 60)} → ${v.slice(0, 60)}`); });
    ['lineas', 'declaradas'].forEach((k) => { if (!Array.isArray(p[k])) p[k] = []; });
    // Lo que ya se ha trabajado en la cuenta (estado, fechas, medición) no lo toca una importación
    unir(emp, 'objetivos', p.objetivos, D.plan.objetivos, 'nombre', 'id'); unir(emp, 'acciones', p.acciones, D.plan.acciones, 'accion', 'id', ['estado']); unir(emp, 'lineas', p.lineas, D.plan.lineas, 'nombre', 'id'); unir(emp, 'declaradas', p.declaradas, D.plan.declaradas, 'dato', 'id');
    if (!p.lineas.length) delete p.lineas; if (!p.declaradas.length) delete p.declaradas; delete p.__vacio; escribir[claveDato('estrategia', emp)] = st;
    const v0 = leer('agenda', emp), v = Object.assign({ v: 1, tareas: [], repetitivas: [], metas: [], semana: [], reuniones: [], delegaciones: [], descartadas: [], logros: {} }, v0 || {}), desc = new Set(v.descartadas || []);
    // Una acción que ya estaba en el plan con otro identificador: su tarea se enlaza a la que había
    D.agenda.tareas.forEach((t) => { const id = t.oid.slice(16), a = p.acciones.find((x) => x.id === id) || p.acciones.find((x) => nrm(x.accion) === nrm(t.t)); if (a) t.oid = 'estrategia:plan:' + a.id; });
    const nuevas = D.agenda.tareas.filter((t) => !desc.has(t.oid)); if (nuevas.length < D.agenda.tareas.length) D.agenda.tareas.filter((t) => desc.has(t.oid)).forEach((t) => fila(emp, 'tareas', t.id, t.t, 'igual', 'la cuenta la quitó de la mesa'));
    nuevas.forEach((t) => { const x = v.tareas.find((y) => y && (y.oid === t.oid || y.id === t.id)); if (x) fila(emp, 'tareas', t.id, t.t, 'igual'); else { v.tareas.push(Object.assign({ entrada: fecha.slice(0, 10) }, t)); fila(emp, 'tareas', t.id, t.t, 'nuevo'); } });
    unir(emp, 'reuniones', v.repetitivas, D.agenda.repetitivas, 't', 'id', ['sinDia', 'freq', 'hora']); escribir[claveDato('agenda', emp)] = v;
  }
  Object.keys(escribir).forEach((k) => { if (huella(escribir[k]) === huella(estado.dato(k))) delete escribir[k]; });
  const cambiaReg = huella(reg) !== huella(estado.registro), cuenta = (e) => filas.filter((f) => f.estado === e).length;
  return { filas, escribir, registro: cambiaReg ? reg : null, altas, enlaces: deSoc, sinDatos: lote.sociedades.filter((s) => !deSoc[s.id]).map((s) => ({ id: s.id, nombre: s.nombre })),
    resumen: { nuevo: cuenta('nuevo'), completa: cuenta('completa'), igual: cuenta('igual'), conflicto: cuenta('conflicto'), sustituye: cuenta('sustituye'), mueve: cuenta('mueve'), altas: altas.length },
    cuadre: cuadrar(lote, deSoc, (k) => (k in escribir ? escribir[k] : estado.dato(k))), revisar: lote.revisar || [], omitido: lote.omitido || [] };
}
/* Cuadre: lo que quedará en cada sociedad frente al origen, y lo que enseñará la vista de grupo (su misma unión): la suma
   de las sociedades menos las ventas al propio grupo. */
export function cuadrar(lote, deSoc, dato) {
  const V = vistaGrupo(), src = (lote.cuadre && lote.cuadre.proyectos) || {}, soc = {}, suma = (l) => ({ n: l.length, venta: cent(l.reduce((a, p) => a + (+p.unidades || 0) * (+p.precio || 0), 0)), coste: cent(l.reduce((a, p) => a + (+p.unidades || 0) * (+p.cv || 0), 0)) }), ig = (a, b) => a.n === b.n && Math.abs(a.venta - b.venta) < 1 && Math.abs(a.coste - b.coste) < 1;
  const partes = [], todos = []; let igual = true;
  for (const [s, emp] of Object.entries(deSoc)) {
    const v = dato(claveDato('estrategia', emp)), mios = ((v && v.comercial && v.comercial.ejemplo !== true && v.comercial.productos) || []).filter((p) => /^proy-/.test(p.ref || '')); partes.push({ id: emp, nombre: s, v: { comercial: { ejemplo: false, productos: mios } } }); todos.push(...mios);
    if (src[s] || mios.length) { const a = suma(mios), o = src[s] || { n: 0, venta: 0, coste: 0 }; soc[s] = { origen: o, aqui: a, igual: ig(a, o) }; if (!soc[s].igual) igual = false; }
  }
  const g = V.fundir('estrategia', partes).datos.comercial, t = suma(todos), internas = suma(todos.filter((p) => p.intragrupo)), grupo = suma(g.productos), esperado = { n: t.n - internas.n, venta: cent(t.venta - internas.venta), coste: cent(t.coste - internas.coste) };
  if (!ig(grupo, esperado)) igual = false;
  return { igual, sociedades: soc, total: t, internas, grupo };
}

/* ---------- uso desde la línea de órdenes ---------- */
function cli(argv) {
  const pos = [], op = {}; for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) op[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]); }
  if (pos.length < 2) { console.error('Uso: node server/importar-reparto.mjs <exportación (carpeta o JSON)> <carpeta de salida> [--matriz <sociedad>] [--sector <sector>]'); process.exit(2); }
  const lote = convertirReparto(pos[0], op); fs.mkdirSync(pos[1], { recursive: true, mode: 0o700 });
  const p = path.join(pos[1], 'reparto.json'); fs.writeFileSync(p, JSON.stringify(lote), { mode: 0o600 }); fs.chmodSync(p, 0o600);
  console.log(`Reparto: ${lote.sociedades.length} sociedades (${lote.sociedades.filter((s) => s.datos).length} con datos), ${Object.values(lote.cuadre.proyectos).reduce((a, x) => a + x.n, 0)} proyectos, ${lote.cuadre.personas} personas y ${lote.cuadre.puestos} puestos.`);
  [['Para revisar', lote.revisar], ['Fuera del reparto', lote.omitido]].forEach(([t, l]) => { if (l.length) console.log(`${t}:\n${l.map((x) => '  · ' + x).join('\n')}`); });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli(process.argv.slice(2));
