/* Atalaya 360° · ¿Es una persona o es un inmueble?
   Una lista de proyectos o de pisos tiene las mismas columnas que una plantilla (nombre, categoría, coste). Aquí están las
   señales que las distinguen, iguales para quien lee los archivos (js/strategy/origen.js, js/carpeta-empresa.js) y para quien
   limpia lo que se guardó mal (js/personas/limpieza.js). Son reglas escritas, sin IA: ante la duda no se da de alta a nadie.
   A.quienEs.raro(nombre) · A.quienEs.deTabla({ cabecera, nombres, porPersona }) · A.quienEs.dudosas(personas) */
(function () {
  const G = typeof window !== 'undefined' ? window : globalThis;
  const A = (G.Atalaya = G.Atalaya || {});
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%². ]/g, ' ').replace(/\s+/g, ' ').trim();
  // Palabras de inmueble que no son apellidos corrientes («plaza», «calle» o «solar» sí lo son: no cuentan)
  const COSA = /\b(casa|piso|pisos|vivienda|viviendas|local|locales|edificio|nave|parking|garaje|garajes|trastero|chalet|finca|parcela|terreno|promocion|reforma|atico|duplex|apartamento|apartamentos|hotel|residencia|residencial|bloque|unifamiliar|adosado|inmueble|suelo)\b/;
  // Nombre que no puede ser de una persona: vacío, solo cifras, con números dentro o con una palabra de inmueble
  const raro = (n) => { const t = norm(n); return !t || /^[\d\s.%]+$/.test(t) || /\d/.test(t) || COSA.test(t); };
  // Columnas que solo tiene una lista de proyectos o de inmuebles: una de las primeras basta; de las segundas, dos
  const FUERTE = /\b(proyecto|proyectos|inmueble|inmuebles|promocion|promociones|vivienda|referencia catastral|catastral|venta estimada|precio de venta|itp|reforma)\b/;
  const DEBIL = [/\bcompra\b/, /\bventa\b/, /\bobra\b/, /\bprovincia\b/, /\bsuperficie\b/, /\bm2\b|m²/, /\bdireccion\b/, /\blicencia\b/, /\barras\b/, /\bescritura\b/, /\binversor(es)?\b/, /\bbeneficio\b/, /\brentabilidad\b/, /\bnotaria\b/, /\barquitecto\b/];
  const LABORAL = /\b(salario|sueldo|nomina|bruto anual|retribucion|coste empresa|empleado|empleada|trabajador|trabajadora|puesto|cargo|antiguedad|seguridad social|categoria profesional|jornada|contrato)\b/;
  const parte = (l) => (l.length ? l.filter(raro).length / l.length : 0);

  /* cabecera: textos de la fila de títulos · nombres: la columna que se ha tomado como nombre (vacía si no la hay)
     Devuelve 'personas', 'activos' o '' (no se sabe: no se da de alta a nadie) */
  const deTabla = (o) => {
    const C = (o.cabecera || []).map(norm), junta = C.join(' | '), nom = (o.nombres || []).filter((x) => String(x == null ? '' : x).trim() !== '');
    const laboral = LABORAL.test(junta), activo = FUERTE.test(junta) || DEBIL.filter((r) => r.test(junta)).length >= 2, p = parte(nom);
    if (nom.length && p >= 0.5) return 'activos';
    if (activo && !laboral) return 'activos';
    if (activo && p >= 0.25) return 'activos';
    if (laboral) return 'personas';
    // Sin una columna laboral, «nombre y coste» puede ser cualquier cosa: solo si casi todos parecen nombre y apellidos
    if (nom.length) return nom.filter((x) => !raro(x) && norm(x).split(' ').length >= 2).length / nom.length >= 0.7 ? 'personas' : '';
    return 'personas'; // áreas con su número de personas o su coste, sin nombres
  };

  /* Personas ya guardadas que parecen inmuebles. Quien tiene algo trabajado (perfil, consentimiento, tareas, gente a su cargo)
     nunca sale. Si buena parte de lo que entró el mismo día son inmuebles, se propone todo lo de ese día: era la misma lista */
  const dudosas = (personas, vistas) => {
    const P = (personas || []).filter(Boolean), ya = new Set(vistas || []), manda = new Set(P.map((p) => p.responsable).filter(Boolean));
    const libre = (p) => !p.disc && !p.roles && !p.enea && !p.lid && !p.consentimiento && !(p.tareas || []).length && !p.email && !p.correo && !p.responsable && !manda.has(p.id) && !ya.has(p.id);
    const L = P.filter(libre), dias = {}; L.forEach((p) => { (dias[p.alta || ''] = dias[p.alta || ''] || []).push(p); });
    return Object.values(dias).flatMap((l) => { const n = l.filter((p) => raro(p.nombre)).length; if (!n) return []; const lista = l.length >= 5 && n / l.length >= 0.3; return l.filter((p) => lista || raro(p.nombre)).map((p) => ({ id: p.id, nombre: p.nombre, seguro: raro(p.nombre) })); });
  };
  A.quienEs = { raro, deTabla, dudosas, norm };
  if (typeof module === 'object' && module && module.exports) module.exports = A.quienEs;
})();
