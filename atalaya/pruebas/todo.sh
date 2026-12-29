#!/usr/bin/env bash
# Atalaya · todas las pruebas: sintaxis de los JS, escucha (quién es quién), servidor (Mapa societario y planes) y navegador
# (humo, Mapa societario, su página, los planes y la escucha de la auditoría integral).
# Cada suite arranca su propio servidor con una base temporal y la API de Anthropic simulada: no usa red de pago, ni claves,
# ni datos reales. Necesita Node 22 (node:sqlite), las dependencias del servidor (cd server && npm install) y Playwright
# con Chromium. Imprime «TODO OK» o «FALLOS» por suite y sale con 1 si alguna falla.
# Uso: bash pruebas/todo.sh            (CAPTURAS=<carpeta> también deja las capturas del mapa en esa carpeta;
#      PLANES_CAPTURAS=<carpeta> deja las de los planes; OFERTA_CAPTURAS=<carpeta>, las de la página de planes (planes-1440 y planes-390); CREDITOS_CAPTURAS=<carpeta>, las de los créditos de IA; ROLES_CAPTURAS=<carpeta>, las de «¿Quién es quién?»; CARPETAS_CAPTURAS=<carpeta>, las de la carpeta con subcarpetas y el despliegue en un botón)
set -u
cd "$(dirname "$0")/.."
export LANG="${LANG:-C.UTF-8}"
[ -d server/node_modules ] || (cd server && npm install --no-audit --no-fund >/dev/null 2>&1)
fallos=0
suite() {
  local nombre="$1"; shift
  local reg; reg="$(mktemp)"
  if "$@" >"$reg" 2>&1; then echo "TODO OK  · $nombre"; else echo "FALLOS   · $nombre"; sed 's/^/    /' "$reg" | tail -40; fallos=$((fallos + 1)); fi
  rm -f "$reg"
}
sintaxis() {
  local mal=0
  for f in server/server.mjs server/generar-semilla-demo.mjs server/importar-mapa.mjs server/importar-reparto.mjs js/*.js js/*/*.js pruebas/*.mjs pruebas/*/*.mjs; do
    node --check "$f" || { echo "Sintaxis: $f"; mal=1; }
  done
  return $mal
}
suite "Sintaxis de todos los JS" sintaxis
suite "Persona o inmueble (de qué es una tabla, limpieza de la plantilla, equipo sin respuestas sin nota)" node --test pruebas/quien-es.test.mjs
suite "Notas de la empresa (documental, societaria, gobierno, operativa y global: familia, liquidez, rentabilidad, crecimiento)" node --test pruebas/notas.test.mjs
suite "Lectura por partes: unión igual que la lectura seguida (cabecera, socios con cesiones en anexos, administración, hallazgos), orden indiferente, lectura a medias anterior y cupos" node --test pruebas/lectura-partes.test.mjs
suite "Escucha: quién es quién (sin navegador: lectura, papeles y lectura de Claude filtrada)" node --test pruebas/escucha-roles.test.mjs
suite "Servidor: /api/mapa (aislamiento, tamaño, cuota, IA simulada)" node --test pruebas/servidor-mapa.test.mjs
suite "Servidor: lectura de escrituras con fallos de la IA (streaming, reintentos sin cobrar dos veces, respuesta cortada, JSON con texto, rechazo, flujo callado, clave repetida, latido, cuota 429 intacta, registro)" node --test pruebas/servidor-mapa-lectura.test.mjs
suite "Servidor: qué abre cada plan (Mapa societario, Grupos, Consultora, Profesional, Esencial, demostración)" node --test pruebas/servidor-planes.test.mjs
suite "Servidor: oferta (Esencial no se ofrece y las cuentas Esencial siguen igual; Mapa societario desde Consultora, carpeta abierta, tramos 5/10/15, Grupos, demostración y mapa heredado)" node --test pruebas/servidor-oferta.test.mjs
suite "Servidor: créditos extra de IA (solo por encima de las cuotas, devolución, demostración, administración, compra apagada, aviso de Stripe)" node --test pruebas/servidor-creditos.test.mjs
suite "Servidor: IA cubierta por Atalaya (sin cuotas ni créditos, tope en euros, solo administración, nunca la demostración) y registro de costes de IA" node --test pruebas/servidor-ia-cubierta.test.mjs
suite "Importar mapa de la herramienta de oficina: conversión (colecciones, «oficina», transformaciones, referencias, escrituras sin archivo, límites) y plan por identidad (sin duplicar ni borrar)" node --test pruebas/importar-mapa.test.mjs
suite "Servidor: importar mapa (solo administración, simular y aplicar, 72 escrituras reconciliadas, conflictos conservados, huella, deshacer, límites, registro, aislamiento)" node --test pruebas/servidor-importar-mapa.test.mjs
suite "Servidor: parada ordenada (SIGTERM en un despliegue: lo que está en curso termina, se guarda y sale; con tope de espera)" node --test pruebas/servidor-apagado.test.mjs
suite "Rumbo: motor de previsión (sin previsión con pocos datos, margen, comprobación hacia atrás con las cuentas de la empresa modelo, metas, etapas)" node --test pruebas/rumbo.test.mjs
suite "Cuentas oficiales sin IA (modelo 200 y Registro: casillas, balance que cuadra, sociedad inactiva) y reparto por nombre de una carpeta con varias sociedades" node --test pruebas/cuentas-oficiales.test.mjs
suite "Poner al día: qué se trae de una carpeta a otra (cuentas, empresa hoy, plantilla, organigrama, tareas, sin duplicar ni pisar)" node --test pruebas/puesta.test.mjs
suite "Matriz de la empresa: cálculo (enlaces, arrastre, por dónde empezar, lo que se forma, previsión)" node --test pruebas/matriz.test.mjs
suite "Mapa del ecosistema: cálculo (notas por carpeta, regla de áreas, triaje, mapa societario, fotos y tendencia)" node --test pruebas/ecosistema.test.mjs
suite "Recomponer el mapa: motor (ventas parciales, actas de titular real, numeración, porcentajes, holding, familia)" node --test pruebas/reconstruir.test.mjs
suite "Reparto por los mundos y vista de grupo (conversión, unión, vuelta a cada sociedad, simular, aplicar, cuadre, deshacer)" node --test pruebas/reparto.test.mjs
suite "Navegador: reparto y vista de grupo (Grupo o Sociedad en cada pestaña, consolidado, equipo, lo que no se suma, 390 px)" node pruebas/navegador/vista-grupo.mjs
suite "Navegador: humo de todos los mundos y navegación" node pruebas/navegador/humo.mjs
suite "Navegador: sin confusión (inmuebles que no son personas, limpiar y deshacer, sin documento no hay 0, cartera sin la empresa del consultor, 390 px)" node pruebas/navegador/sin-confusion.mjs
suite "Un cliente que es un grupo (un cliente en el plan, cuota de IA común, datos por grupo, reparto en Consultora)" node --test pruebas/grupo-cliente.test.mjs
suite "Navegador: cliente con varias sociedades (alta desde el mapa, selector, grupo sin mezclar clientes, cartera, borrar, 390 px)" node pruebas/navegador/grupo-cliente.mjs
suite "La foto (pilares, sociedad y prueba, preguntas declaradas, rastro de cada cifra, nada simulado en las notas)" node --test pruebas/foto.test.mjs
suite "Navegador: la foto (grupo y sociedad, una pregunta cada vez, cambios, cuentas sin documento, 390 px)" node pruebas/navegador/foto.mjs
suite "Navegador: Mapa societario de principio a fin" node pruebas/navegador/mapa.mjs
suite "Navegador: página del Mapa societario" node pruebas/navegador/portada.mjs
suite "Navegador: planes (Mapa societario suelto, cartera con mapa por cliente, Grupos con grupo y cartera, demostración)" node pruebas/navegador/planes.mjs
suite "Navegador: oferta (Profesional, Consultora 5/10/15 y Grupos a 1440 y 390 px, sin Esencial; mapa desde Consultora con aviso y empresa modelo; cuenta Esencial antigua)" node pruebas/navegador/oferta.mjs
suite "Navegador: escucha de la auditoría integral (quién es quién; lo que dice el consultor no se audita)" node pruebas/navegador/escucha.mjs
suite "Navegador: objetivos SMART solo de lo que dijo la empresa (nunca del consultor)" node pruebas/navegador/objetivos.mjs
suite "Navegador: empresa modelo en el Mapa societario (Grupo Valdenorte ficticio: no es un peine, riesgos por áreas, cuentas de la empresa modelo, aviso de datos ficticios, dibujo legible y seleccionable a 1440 y 390 px, renovación del ejemplo)" node pruebas/navegador/mapa-modelo.mjs
suite "Navegador: escrituras del Mapa societario (cola, páginas guardadas, visor con subrayado, criterio de los tres textos, cabecera)" node pruebas/navegador/mapa-escrituras.mjs
suite "Navegador: carpeta conectada del Mapa societario (local y Google Drive simulado)" node pruebas/navegador/mapa-carpeta.mjs
suite "Navegador: carpetas dentro de carpetas (File System Access, webkitdirectory y soltar; reparto por la ruta, copias por contenido, mismo nombre en carpetas distintas, archivo nuevo a cuatro niveles, archivo ilegible, «Desplegar la estructura desde la carpeta» de principio a fin, pausa por cuota sin duplicar)" node pruebas/navegador/mapa-carpetas-anidadas.mjs
suite "Navegador: lectura en bloque del Mapa societario (Leer todas, pausa sin IA, borrador único, Crear el mapa, líneas a corregir, 390 px)" node pruebas/navegador/mapa-bloque.mjs
suite "Navegador: lectura completa de escrituras largas (por partes, sin perder nada, pausa sin releer), estado de cada escritura, ayuda «?» y costes de IA" node pruebas/navegador/mapa-lectura-completa.mjs
suite "Navegador: crear el mapa sin cortes (sin conexión: reintento, mensaje llano, seguir sin duplicar), «Ver el mapa», gestión interna automática y lectura por partes" node pruebas/navegador/mapa-crear.mjs
suite "Navegador: lectura rápida (8 escrituras, 3 escaneadas largas: varias a la vez, partes a la vez, tope de consultas, más rápida que una tras otra)" node pruebas/navegador/mapa-lectura-rapida.mjs
suite "Navegador: lectura con fallos (IA saturada, corte del proxy sin cobrar dos veces, respuesta cortada, parte rechazada que se reintenta sola, cesión en un anexo, cuota exacta, registro)" node pruebas/navegador/mapa-lectura-fallos.mjs
suite "Navegador: importar mapa desde la ficha (simular, conflicto conservado, aplicar, ver como el cliente) y el mapa importado en todas sus pestañas sin errores" node pruebas/navegador/mapa-importar.mjs
suite "Navegador: carpeta de la empresa (primer acceso, reparto por destino, cartera, plan Mapa, demostración, 390 px)" node pruebas/navegador/carpeta-empresa.mjs
suite "Navegador: créditos extra de IA (saldo, historial, aviso de límite con y sin compra, contador del mapa, administración)" node pruebas/navegador/creditos.mjs
suite "Navegador: mapa del ecosistema (sin datos, con datos, carpetas, mapa societario, tendencia, empresa modelo, planes, 390 px)" node pruebas/navegador/ecosistema.mjs
suite "Navegador: poner al día (botón en todos los mundos, lo que falta, lo que no coincide, foto, deshacer, sociedad, planes, 390 px)" node pruebas/navegador/puesta.mjs
suite "Navegador: Rumbo (etapa, matriz, previsión, metas en la mesa, prueba de ausencia, cuentas, cartera, puesto de mando, planes, 390 px)" node pruebas/navegador/rumbo.mjs
suite "Navegador: de la carpeta a la previsión (escrituras, modelos 200, Registro, balance provisional y PDF vacío; cuentas por sociedad sin IA; Rumbo)" node pruebas/navegador/carpeta-prevision.mjs
suite "Qué documento es cada archivo (por dentro, por su nombre, trabajo o empresa)" node --test pruebas/tipo-documento.test.mjs
suite "Navegador: biblioteca de documentos (una sola vez, enteros, sin IA, historial, tipos, límites, 390 px)" node pruebas/navegador/biblioteca.mjs
suite "Motor de riesgos del mapa (calibración, origen, matriz, arrastre, contagio)" node --test pruebas/motor-riesgos.test.mjs
suite "Contraste del mapa con sus documentos (qué lectura cuenta sola, fuentes, lo que no coincide)" node --test pruebas/contraste.test.mjs
suite "Navegador: actualizar el mapa (un botón, sin ventanas, solo lo nuevo, fuentes, interrogantes, mapa revisado, sin IA, 390 px)" node pruebas/navegador/mapa-actualizar.mjs
suite "Navegador: completar los movimientos (texto o imágenes guardadas, revisar, a mano, sin IA por hoy) y aviso de versión nueva" node pruebas/navegador/mapa-completar.mjs
suite "Hallazgos del mapa (seis orígenes, pesos, sin datos no inventa) y organizar sociedades (parte, orden, sitio, las que faltan)" node --test pruebas/hallazgos.test.mjs
suite "Navegador: hallazgos del mapa y organizar sociedades (orden por %, mover, quitar, recuperar, borrar, las que faltan, 390 px)" node pruebas/navegador/mapa-organizar.mjs
suite "El conjunto de las sociedades y dónde está el dinero (cuadra con el balance, sumas incompletas)" node --test pruebas/conjunto.test.mjs
suite "Control de calidad de los informes (reglas, nota, párrafos nuevos)" node --test pruebas/calidad.test.mjs
suite "Auditoría integral: lo que dice la IA se comprueba (voces, frases, documentos, informe)" node --test pruebas/practica.test.mjs
suite "Navegador: sesión preliminar práctica, foto 360 del grupo y control de calidad de los informes" node pruebas/navegador/practica.mjs
suite "Futuros: motor del dinero (patrón, variables, escenarios, VUCA, normas)" node --test pruebas/futuros.test.mjs
suite "Navegador: futuros del dinero (cinco escenarios, variables, dinero de hoy, grupo, modelo, 390 px)" node pruebas/navegador/futuros.mjs
suite "Navegador: sin supuestos (listados incompletos, fila en blanco, valores de versiones anteriores)" node pruebas/navegador/supuestos.mjs
suite "Navegador: recomponer el mapa (lectura nueva, mapas de versiones anteriores, antes y después, familia, fuera del grupo, volver atrás)" node pruebas/navegador/mapa-recomponer.mjs
if [ -n "${CAPTURAS:-}" ]; then suite "Capturas en $CAPTURAS" node pruebas/navegador/capturas.mjs "$CAPTURAS"; fi
echo
if [ "$fallos" -eq 0 ]; then echo "TODO OK"; else echo "FALLOS: $fallos suite(s)"; exit 1; fi
