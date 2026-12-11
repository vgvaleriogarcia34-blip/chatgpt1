# Atalaya 360°

Plataforma para que una empresa decida si puede afrontar una inversión **sin romper liquidez y pagándola con su propia rentabilidad**, y para analizar, diagnosticar y evaluar toda la empresa con un sistema integrado de decisiones estratégicas. **Atalaya es una herramienta de diagnóstico, no de gestión**: no sustituye al ERP ni lleva el día a día; trabaja sobre fotos a una fecha de corte para decidir mejor y comparar escenarios. Pensada para empresarios sin formación financiera: cada indicador tiene su horquilla verde, ámbar y roja, las variables que lo mueven y un asistente al que se le puede hablar.

## Páginas

| Página | Para qué |
|---|---|
| `index.html` | Página comercial (con el laboratorio de escenarios de `js/lab.js`: inversión, Lean, impuestos, mercado y «todo a la vez») en un espacio 3D (fondo de galaxias por el que se avanza al bajar, tarjetas y titulares que flotan, se inclinan y se acercan al cursor): propuesta, el ecosistema en 3D (los dos mundos y el abanico de pantallas de cada uno), demo en vivo con el motor real, planes y preguntas. |
| `acceso.html` | Alta con 14 días de prueba (con Stripe configurado, con tarjeta: no se cobra hasta el día 15 y se puede cancelar antes sin coste), inicio de sesión, recuperación de contraseña, «Añadir la tarjeta y seguir» para las pruebas sin tarjeta y pago o solicitud de activación al terminar la prueba. |
| `grupo.html` | Grupo empresarial y cartera de clientes (plan Grupos: dos pestañas, la cartera en `grupo.html?vista=cartera`) o cartera de clientes (plan Consultora): sociedades, consolidado con eliminaciones intragrupo, comparativa, riesgos cruzados, objetivos en cascada e informe. Cada empresa tiene su acción «Mapa societario», que abre su mapa. |
| `portal.html` | Puesto de mando en 3D tras entrar: una galaxia con cuatro mundos (simulador de inversión, sistema estratégico, personas y equipos y auditoría integral) por la que se navega y desde la que se entra en cada herramienta. |
| `app.html` | Simulador de inversión y crecimiento. |
| `estrategia.html` | Sistema estratégico integrado (21 módulos). |
| `personas.html` | Personas y equipos (planes Consultora y Grupos): DISC, aportaciones al equipo, eneagrama, puestos, encaje persona-puesto, organigrama, mapa de talento, equipos, liderazgo a medida, test a distancia, tablillas de entrenamiento e informes. |
| `mapa.html` | Mapa societario (todos los planes, y el único mundo del plan Mapa societario): quién es dueño de qué en el grupo, sacado de las escrituras. Mapa, riesgos, supuestos, documentación, cuentas, inmuebles, movimientos, inspección tributaria, marco legal, informes y actas. |
| `mapa-societario.html` | Página comercial del Mapa societario (segunda puerta a la misma cuenta): sus botones de alta llevan a `acceso.html?destino=mapa&plan=mapa`, que da de alta la cuenta en el plan Mapa societario (prueba de 14 días, precio a consultar) y lleva al mapa; sus planes enseñan ese plan y los completos. |
| `mesa.html` | Mesa de trabajo común a los tres mundos: hoy, bandeja con fecha de acción, prioridades 20/80, agenda semanal con horas reservadas (exportación .ics), metas SMART con plan de acción, repetitivas, semana ideal, reuniones y delegación. |
| `intervencion.html` | Auditoría integral (planes Consultora y Grupos): primera sesión como un triaje, auditoría integral por áreas y plan de intervención con sesiones. |
| `libro.html` | Libro corporativo: los informes de todos los mundos en un libro de la empresa con índice interactivo por secciones y PDF completo o por sección. |
| `test.html` | Página pública de un cuestionario de personas: se abre con un enlace personal, sin cuenta; la persona da su consentimiento y responde una pregunta por pantalla. |
| `reloj.html` | Reloj de tareas en ventana aparte, para tenerlo abierto en el ordenador de cada persona. |
| `manual.html` | Manual de uso completo, con buscador. Es parte del área de clientes: solo se abre con sesión y acceso vigente (o con la sesión de administración). |
| `admin.html` | Gestor de usuarios: acceso, pagos, vencimientos, horas de uso, cambio de contraseña de los usuarios y enlaces de recuperación. Sin enlace visible: se entra por la barra de direcciones (`admin.html` o `#admin` en la página principal). Se entra con una **contraseña de administración propia**, que no pertenece a ninguna cuenta de usuario. |

## Personas y equipos (`personas.html`)

Tercer mundo, de los planes Consultora y Grupos (el resto lo ve y se le ofrece; el servidor rechaza guardar en otros planes). Análisis, auditoría y estructura de las personas: sin control horario, nóminas ni seguimiento del día a día. Datos por empresa (`atalaya.personas.v1`, en el servidor `personas` / `personas--id`).

- **Herramientas**: DISC (12 bloques de «más» y «menos», o valores de un test externo), mapa de aportaciones al equipo (27 frases y nueve aportaciones con nombres propios: inventor, explorador, orquestador, motor, analista, conciliador, constructor, garante y experto) y eneagrama (27 frases: tipo, ala y centro). Cuestionarios propios con su lectura: qué aporta, qué necesita, cómo comunicarse, bajo presión, cómo liderarle.
- **Consentimiento**: no se pasa un cuestionario sin marcarlo; aviso de uso responsable (no son diagnósticos ni criterio único para decisiones sobre personas).
- **Estructura**: puestos con perfil ideal (9 plantillas), encaje persona-puesto (60 % DISC + 40 % aportaciones clave) con brechas y ranking por puesto, organigrama con auditoría (amplitud de mando, niveles, áreas de una persona, puestos críticos sin sucesor) y mapa de talento 9-box.
- **Equipos**: rueda de estilos, aportaciones cubiertas, centros del eneagrama, fricciones probables entre estilos y perfil a incorporar.
- **Tablillas de entrenamiento** (28) que se proponen solas según estilo, puesto, eneatipo y equipo; informes de persona, tablillas, equipo y organización.
- **Liderazgo a medida**: estilos Marcar, Entrenar, Acompañar y Confiar según el nivel de preparación por tarea (Inicial, En desarrollo, Capaz con dudas, Autónomo). Test de estilo (12 situaciones: estilo principal y secundario, eficacia y flexibilidad), estilo percibido por el equipo, preparación por tarea (8 frases de capacidad y disposición, del líder y de la persona), mapa de mando con desajustes, acuerdos de liderazgo, plan de desarrollo con 10 tablillas propias e informes del líder, del equipo y de la organización.
- **Perfil de identidad** (`identidad-datos.js`, `identidad.js`): lectura complementaria a partir de la fecha de nacimiento y el nombre completo (identidad de fondo, talento, motivación, expresión, imagen y momento actual), sin mostrar cifras ni el método; aparece en paralelo en DISC, aportaciones y eneagrama, en la ficha y en el informe. Orientativa: no entra en ningún cálculo de encaje ni de decisión.
- **Mapa y recorrido** (`ruta-per.js`): mapa de capas y hoja de ruta por grupos, como en los otros dos mundos; portada con veredicto y semáforos (`js/hero-mundo.js`, compartida con el cuadro de mando del sistema estratégico).
- **Test a distancia**: cada persona responde en `test.html`, sin cuenta y con su propio consentimiento. Con servidor, invitación de un solo uso (14 días) por correo o enlace, con estados, recordar, reenviar y anular, y la respuesta entra sola en la ficha (`/api/invitaciones`, `/api/t/:token`). Sin servidor, el enlace lleva los datos y al terminar da un código de respuesta (`js/personas/codigo.js`) que se pega en la ficha.
- Se puede traer la plantilla del organigrama del sistema estratégico. Código: `js/personas/datos.js` (contenido), `core.js` (cálculos y navegación), `modulos.js` (pantallas e informes), `liderazgo-datos.js` y `liderazgo.js`, `codigo.js` y `envio.js` (test a distancia), y `js/test-publico.js` (página pública).

## Informes con consultor (`js/consultor-informe.js`)

En los planes Consultora y Grupos cada informe tiene dos partes: **para la empresa** (hoja de ruta de implantación en tres fases con la señal de cada paso, pautas y reglas de seguimiento, reparto empresa-consultor) y **cuaderno del consultor**, interno (ficha del encargo, datos clave, plan de trabajo por sesiones, comprobaciones, notas, resistencias y próxima sesión), editable en el propio informe y guardado por empresa (`atalaya.consultor.v1`, en el servidor `consultor--id`). En el resto de planes, los informes del sistema estratégico llevan el apartado «Con su consultor».

## Cifras, triaje y cartera del consultor

- **Fuente única de cifras** (`js/cifras.js`): `A.cifras.leer(id)` y `A.cifras.actual()` devuelven ventas, EBITDA, deuda, deuda neta, caja, meses de caja, plantilla y días de cobro, cada una con su origen y su fecha (simulador, después cuentas cargadas, después ficha). Lo que falta es `null`, nunca 0. La usan simulador, sistema estratégico, tablero, auditoría (Foto 360, cruce) y grupo.
- **Tablero**: «Cifras clave» con origen y fecha, y el **triaje del consultor** (`triajeAreas` de la auditoría) como capa más de las prioridades, con aviso cuando el triaje y los datos no coinciden.
- **Cartera operativa** (grupo, plan Consultora): por cliente, fase y paso del recorrido, próxima sesión, pendientes, triaje y nota con fecha. La auditoría guarda ese resumen en el campo `resumen` de la clave `intervencion`.
- **Calendario según lo contratado**: las sesiones salen de los meses y la frecuencia de la propuesta de acompañamiento (Servicio 3).
- **Plantillas de propuesta y catálogo de honorarios** de la firma: campo `plantillasFirma` de la entrada principal del registro `empresas`, junto a la ficha de la firma (`A.firma`). **Nueva empresa desde plantilla** copia ficha tipo, umbrales, puestos y propuesta base, nunca cifras, personas ni diagnóstico.
- **Importación de la plantilla de personas en CSV** (archivo o texto pegado): nombre, apellidos, puesto, área, responsable y correo; sin duplicados.

## Mesa de trabajo (`mesa.html`)

Un solo sitio para organizar el trabajo que sale del ecosistema y el que apunta el empresario. Datos por empresa en la clave `agenda` (navegador: `atalaya.agenda.v1`), en todos los planes.

- **Hoy**: imperativas (aviso si pasan de 4 h o alguna de más de 1 h), importantes, seguimientos agrupados por contacto, delegadas, horario, repetitivas, logros y «Cerrar el día» (lo pendiente pasa al siguiente laborable; aviso a la segunda vez).
- **Bandeja**: fecha de entrada y de acción, tipo, actividad clave, impacto y esfuerzo; trae las acciones del plan de empresa, los objetivos 360 y las revisiones de acuerdos de liderazgo.
- **Prioridades 20/80**: el 20 % por impacto, esfuerzo y actividad clave; matriz impacto-esfuerzo; porcentaje del tiempo reservado que va a lo clave.
- **Agenda semanal**: reservar tiempo tocando un hueco, semana ideal, exportación `.ics` y enlace a Google Calendar.
- **Metas SMART**: objetivo → meta con indicador, valores, fecha y una sola persona responsable; beneficio, pros y contras, obstáculos, plan de acción y afirmación. Comprobación en vivo de los criterios y de que la meta **depende solo de quien la ejecuta** (detecta dependencias de terceros). El plan baja a la bandeja como actividad clave.
- **Repetitivas y semana ideal**, **reuniones** (orden del día y acta) y **delegación** (beneficios, pasos, seguimiento).
- Informe del plan de trabajo con membrete y PDF.
- Envío desde cada mundo con `Atalaya.mesa.enviar(items)` / `Atalaya.mesa.boton(fn)` (`js/mesa-comun.js`, sin duplicados por `oid`): plan de corrección del simulador, plan de acción 360 del sistema estratégico y plan de desarrollo de liderazgo.

## Carpeta de la empresa (`js/carpeta-empresa.js`)

Cada empresa de la cuenta (la principal, cada cliente de la cartera y cada sociedad) puede tener una carpeta conectada (local con File System Access o, si está configurado, Google Drive; `js/carpeta.js`) de la que Atalaya alimenta todos los mundos. La conexión y el registro de lo ya tratado son de la empresa, no del mundo: se guardan en los documentos del mapa de la empresa (`config/carpeta` y `archivos/<id>` en `/api/mapa/<empresa>`), así que la píldora del Mapa societario usa la misma carpeta.

- **Reparto**: escrituras → cola del Mapa societario; cuentas y balances → simulador y sistema estratégico; listados → sistema estratégico; plantilla → sistema estratégico y personas; transcripciones y actas de reunión → Escucha de la auditoría (pendientes de «¿Quién es quién?»); otros documentos → documento de contexto; lo demás → «No reconocido». Primero el nombre y la extensión, después el contenido en el navegador y la IA (`/api/mapa/<empresa>/ia`, una consulta por archivo) solo para lo que sigue dudoso. Lo que el plan no abre sale como «No incluido en su plan» y no se apunta.
- **«Actualizar desde la carpeta»**: compara con el registro por huella, enseña el resumen por destino con la IA prevista y solo procesa, tras «Empezar», lo nuevo o modificado. Lo que se termina en otra pantalla (escrituras, transcripciones) queda «pendiente» y se completa en el Mapa societario o en la Documentación de la auditoría. Procedencia: `archivo` en `origen.archivos`, `origen.docs` y en cada transcripción.
- **Dónde**: tarjeta de primer acceso (opción clave en los planes de una empresa; en Consultora y Grupos, tras la ficha del primer cliente), «Configuración» y columna «Carpeta» en la cartera y en el grupo, Origen de datos y Documentación de la auditoría. En la demostración y en la empresa modelo se ve desactivada.
- Servidor: `GET /api/mapa` devuelve además `carpetas` (estado por empresa) y `GET /api/mapa/<empresa>/c/<colección>` lee una colección.

## Mapa societario (`mapa.html`)

Mundo de todos los planes, con la misma sesión y el mismo selector de empresa que el resto. Viene del artefacto «Mapa societario» y funciona sobre Atalaya:

- `js/mapa/mapa.js`: las once pestañas, la lectura de escrituras y cuentas con IA (propuesta que solo se aplica al confirmarla), «Actualizar todo», informes en PDF (html2pdf, a demanda desde cdnjs) y actas con firma digital (VALIDE, AutoFirma, @firma). Las pestañas van con `#` (`mapa.html#riesgos`) y la guía las abre («abre las actas»).
- `js/mapa/plataforma.js`: documentos «colección/id» por empresa en el servidor (`/api/mapa/<empresa>`), IA por `/api/mapa/<empresa>/ia` con la cuota de siempre y el contador del uso real. Los archivos se eligen desde el ordenador (o de la carpeta conectada: local o, si existen `GOOGLE_CLIENT_ID` y `GOOGLE_PICKER_API_KEY`, Google Drive) y se leen en el navegador: se guardan el texto extraído, los datos confirmados y las imágenes JPEG de las páginas de las escrituras (`paginas/<escritura>_<n>`, fuera de la carga inicial); el PDF original no se sube. La empresa modelo usa un grupo de ejemplo guardado solo en el navegador.
- Lectura completa de las escrituras: la IA lee **todas** las páginas. Un PDF escaneado va en partes de 20 páginas como imagen (el máximo del servidor por consulta; peso 6 por parte completa); uno con texto, en partes de páginas enteras de hasta 60.000 caracteres (peso 2 por parte); sus páginas casi sin texto (anexos escaneados, menos de 80 caracteres) van además como imagen en su parte. Cada parte lleva los números de página reales y lo leído antes, y el navegador une además las respuestas (los hallazgos se suman sin repetir). Una escritura a medias se guarda en `config/lectura-<huella>` (`parcial`): sin IA a mitad, al seguir no se relee lo leído. Las imágenes que se **guardan** en el mapa son otra cosa (espacio): de las escrituras de más de 20 páginas, las 3 primeras y las citadas.
- Ayuda «?» (`js/ayuda.js`, `css/ayuda.css`): todo elemento con `data-ayuda="…"` recibe al lado un «?» que enseña el texto al pasar el ratón, con el teclado y al tocarlo; las pestañas lo llevan dibujado dentro.
- `js/mapa/conocimiento.js` (base normativa y fiscal de partida, a validar con la asesoría) y `js/mapa/ejemplo.js` (grupos ficticios para la empresa modelo y la demostración).
- Servidor: documentos en la tabla de datos con la clave `mapa/<empresa>/<colección>/<id>`; la empresa tiene que estar en el registro de la cuenta. Límites `MAPA_MAX_DOC_KB` (512), `MAPA_MAX_EMPRESA_MB` (12), `MAPA_MAX_DOCS` (4.000) y `MAPA_IA_MAX_MB` (12), además de `DATA_MAX_CUENTA_MB`. Pesos de IA: pregunta 1, lectura o redacción a fondo 2, +1 cada cuatro páginas como imagen, +1 si el texto pasa de 100.000 caracteres (máximo 6). Borrar una empresa borra su mapa; «Descargar todos mis datos» lo incluye (`mapa`).
- Demostración: un grupo ficticio por plan en `server/demo-semilla.json` (`node server/generar-semilla-demo.mjs`), con tres vistas que se eligen en el menú de la cuenta: Consultora, Grupos (grupo empresarial y cartera con un cliente con mapa) y Mapa societario (solo el mapa).

## Pruebas (`pruebas/`)

`bash pruebas/todo.sh` comprueba la sintaxis de todos los JS y lanza las pruebas del servidor (`node --test pruebas/servidor-mapa.test.mjs` y `servidor-planes.test.mjs`, qué abre cada plan, y `servidor-creditos.test.mjs`, créditos extra de IA y su compra; `servidor-ia-cubierta.test.mjs`, IA cubierta y registro de costes) y las del navegador con Playwright (`pruebas/navegador/creditos.mjs`, aviso de límite y saldo; `mapa-lectura-completa.mjs`, lectura completa de escrituras largas por partes, ayuda «?» y costes de IA; `pruebas/navegador/humo.mjs`, `mapa.mjs`, `portada.mjs`, `planes.mjs`: plan Mapa societario, cartera con el mapa de cada cliente, Grupos con sus dos vistas y la demostración; y `carpeta-empresa.mjs`: carpeta de la empresa, con `CARPETA_CAPTURAS=<carpeta>` para sus capturas). `PLANES_CAPTURAS=<carpeta>` deja las capturas de los planes. Cada una arranca el servidor real con una base temporal y una API de Anthropic simulada (`pruebas/util/anthropic-falso.mjs`): sin claves ni datos reales. `CAPTURAS=<carpeta> bash pruebas/todo.sh` deja además las capturas del mapa (`pruebas/navegador/capturas.mjs`).

## Manual en el lateral y asistente guía

- `js/manual-lateral.js`: pestaña en el borde derecho que abre `manual.html?embed=1` en un panel, en el apartado de la zona actual (capítulo, módulo, herramienta o pestaña), con menú de apartados y buscador. Intercepta los enlaces a `manual.html` (Ctrl o Cmd los abre aparte).
- `js/assistant.js`: en los cuatro mundos. Conversación por voz continua (botón junto al asistente; se recuerda en `atalaya.voz`), lectura frase a frase y escucha en pausa mientras habla. Herramientas de guía para los tres cerebros: `donde_estoy`, `ir_a_mundo`, `ir_a_zona`, `cerrar` y `abrir_manual`; las órdenes claras («llévame a…», «abre…», «cierra…») se resuelven al momento en el navegador. La conversación continúa al cambiar de mundo (`sessionStorage`).

## Nota de la empresa (`js/nota.js`)

Nota del 1 al 10 en la cabecera de cada mundo: global (media de los mundos del plan) y del mundo actual. Comprobaciones con peso y estado (verde 1, ámbar 0,5, rojo 0) por mundo; el simulador y el sistema estratégico se calculan con su motor al abrirlos y se guardan por empresa (clave `nota`); personas y mesa se calculan siempre con sus datos. El desplegable lista los puntos a tratar y lleva a cada zona (en la mesa, a la meta concreta).

## Auditoría integral (`intervencion.html`, planes Consultora y Grupos)

- `js/intervencion/datos.js`: áreas, constantes vitales, los siete huecos que delata el lenguaje (señales, vacío, coste y artefacto), léxico, resignificaciones, guion de 60 minutos, causas tipo, fases, líneas de trabajo con acciones y verificaciones por área.
- `js/intervencion/escucha.js`: lectura de transcripciones (texto, SRT, VTT, Word y PDF; hablantes), análisis local del lenguaje y lectura en profundidad con Claude (`/api/escucha` en el servidor o el visor).
- `js/intervencion/core.js`: estado por empresa (clave `intervencion`), recorrido en tres capas y doce pasos (Paso N de 12 con Anterior/Siguiente), recuadros ampliables (⤢, Esc), portada, guion con reloj y objetivos SMART del empresario (a la mesa como meta), constantes (monitor y radar) y escucha (cifras con «?» y salto a su sección, captura en directo con dictado).
- `js/intervencion/vistas.js`: síntomas y causas con Pareto 20/80, triaje y hoja de ruta, verificación por áreas y volcado de desviaciones del ecosistema (`A.nota.calcular`).
- `js/intervencion/plan.js`: plan de intervención por fases y líneas con detalle por acción (pasos, KPI, entregable, notas), hoja de ruta visual A→B, envío a la mesa (tareas y metas), sesiones con ritmo configurable por fase, día y hora y enlace a Google Calendar u Outlook (o .ics), e informes (guía del auditor con hoja de preguntas; plan con resumen, matriz de responsables y fechas orientativas).
- `js/intervencion/propuesta.js` y `css/propuesta.css`: propuesta comercial desde la primera sesión (llave en mano por hitos o programa con cuotas y variable por objetivos que dependen al 100 % de la empresa), cálculo del retorno y precio recomendado por valor, editor por bloques, ficha de la firma y dossier en hojas A4.
- `js/intervencion/cruce.js`: varias transcripciones a la vez (primera sesión o intervención) con vista conjunta y medias; síntomas, constantes por el lenguaje y respuestas del guion desde las transcripciones; documentación de la cuenta (simulador, estrategia, personas, documentos y notas) en el triaje; acta, acuerdos y avances de las sesiones de intervención; orden del día desde los objetivos e informe de seguimiento.
- `js/intervencion/integral.js`: objetivos SMART sacados de las transcripciones del día (sin las condiciones del contrato), clasificados por las cinco letras, e informe integral con la foto completa de todos los mundos, que se rehace al abrirlo.
- `js/intervencion/primera.js`: informe de la primera sesión razonado (consultor y empresa separados, solo las transcripciones de la sesión, síntomas como carencias con su contexto y fuente, constantes con su porqué, prioridad por liquidez, rentabilidad y crecimiento, hipótesis con fuentes, plantilla SMART) e hitos de cada objetivo.
- `js/intervencion/documentacion.js`: pestaña Documentación: recibe todo junto y lo reparte (conversaciones a Escucha por fase; cuentas, listados y documentos al simulador y al sistema estratégico con `S.origenCargar` en un marco oculto; la plantilla, también a personas), con «Qué tienes y qué falta» y el registro de cada carga.
- `js/intervencion/recorrido.js`: ficha de recorrido fija al lado y plegable (dónde estás, qué significa lo que ves, siguiente paso con su foco —consultoría, mentoría o coaching ejecutivo—, qué pedir y cómo medirlo), niveles básico y experto por consultor y «Cómo decírselo» en usted junto a constantes, síntomas, causas y hallazgos.
- Informes para la empresa sin contenido interno (en usted, sin la voz del consultor, sin métricas de lenguaje ni la conversación comercial); lo interno va a la guía del auditor.
- `js/inmo.js`: sector de inversión inmobiliaria en el simulador: operaciones por tipología, capital de inversores y reparto, cartera, apalancamiento, diversificación y escenarios del sector.
- Datos reales por empresa (`P.modoReal`, botón en el menú de la cuenta): sin datos de ejemplo; se activa al subir transcripciones en la auditoría.
- `js/conexiones.js`: conexiones comunes (`A.ia`, `A.calendario`, `A.conexiones`). Claude por el servidor (`ANTHROPIC_API_KEY`), el visor o una clave propia guardada solo en el navegador; aviso «Falta la conexión con la API de Claude» con guía la primera vez; guía de la grabadora y elección de calendario. También en el menú de la cuenta.

## Empresa modelo y paseo virtual

- `js/modelo/datos.js`: Valdenorte Estructuras y Montajes, S.L., empresa ficticia con cinco años de cuentas (2021-2025, balance cuadrado), clientes, líneas de negocio (dos nuevas), proveedores, 33 personas con puestos, equipos y organigrama, impuestos, tesorería, plan de empresa y plan de crecimiento (láser, plegadora y nave). Un generador por mundo (`A.modelo.generar(key)`) y las cifras del paseo (`A.modelo.cifras()`). Plan detallado en `PLAN-EMPRESA-MODELO.md`.
- En `js/platform.js` (`P.modelo`): la empresa modelo está siempre en la lista con el id `modelo`, no se guarda en el servidor ni cuenta para el límite del plan; sus datos viven en el navegador (se generan la primera vez y se restablecen desde su ficha). La ficha (`P.fichaModelo`) conecta o desconecta cada mundo y la enseña como cualquier plan (`P.puede` usa ese plan mientras la empresa modelo está activa).
- `js/modelo/interv.js`: la auditoría lee las tres conversaciones de la empresa modelo con la escucha real (síntomas, constantes, guion, objetivos, actas), enlaza causas y genera el plan.
- `js/intervencion/servicios.js` y `js/intervencion/formacion.js`: recorrido del consultor en cinco fases (ver `PLAN-RECORRIDO-CONSULTOR.md`; menú en el archivador común, con la fase 3 en un bloque por producto): análisis previo al contrato con foto inicial, propuesta integral y aceptación, Servicio 1 «¿Dónde está el dinero?» (documentación, análisis del beneficio frente a caja con las cuentas del simulador, informe), Servicio 2 Auditoría 360 (foto en seis bloques), Servicio 3 acompañamiento (arranque con la regla base, normalizar el desafío y SMART por capas; objetivos con piedra diaria; sesiones con acta y manual), propuestas encadenadas de cada servicio, catálogo de 14 manuales de formación y autoevaluación del consultor. El estado vive en `ST.recorrido` y la auditoría se reabre donde se quedó el consultor.
- `js/intervencion/contrato.js` y `js/intervencion/contrato-plantilla.js`: módulo «Contrato» de la fase 2 (lo que falta, condiciones, vista previa A4, PDF, Word y marca de firmado). La plantilla se escribe en `legal/CONTRATO-PLANTILLA.md` y se copia con `node legal/generar-plantilla.mjs`; `python3 legal/generar-docx.py --pdf` hace el documento para el abogado (`legal/CONTRATO-PARA-REVISION.docx` y `.pdf`).
- `video.html` y `media/video/atalaya-promo.mp4`: vídeo de presentación «Anticiparse y decidir mejor» (1:06, 1080p, con rótulos), montado con capturas reales y escenas en movimiento (planetas del puesto de mando, vuelo a un planeta, mapas en abanico y hoja de ruta). Recorre todos los mundos: inversión y crecimiento, liquidez y escenarios, cartera de productos y clientes, plan y marketing, personas, el ecosistema del consultor con IA sobre las transcripciones, la mesa de trabajo y la integración 360°. En el puesto de mando se abre en ventana flotante (`Atalaya.platform.verVideo()`) desde el botón pequeño de la esquina inferior izquierda, junto al paseo virtual; también desde la ficha de la empresa modelo y al final del paseo. Lo produce la skill `.claude/skills/atalaya-video-promocional` (guion, capturas con Playwright, voz clonada con Chatterbox multilingüe a partir de una grabación del fundador, o Kokoro, y montaje); `media/video/atalaya-video-promocional.skill` es su paquete instalable.
- `js/paseo.js`: paseo virtual de 17 paradas por todos los mundos, con lo que hace cada uno y lo que gana Valdenorte, activado desde el mapa (botón del puesto de mando, mapa de empresas y ficha de la empresa modelo). Al salir se vuelve a la empresa y a las conexiones de antes.

## Libro corporativo (`libro.html`)

- `js/libro-comun.js` (en los cuatro mundos): botón «Añadir al libro» en cualquier informe abierto (vigila `#report`), captura silenciosa de informes (`A.informe.open` envuelto) y recogida automática por mundos con una cola en `sessionStorage` (`?libro=1`). Datos por empresa en la clave `libro` (máx. 3,6 MB).
- `js/libro.js`: índice por secciones (renombrar, ordenar, crear, incluir, mover), lector y composición del libro (portada, introducción, índice con enlaces, portadas de sección, capítulos).
- `js/informe.js`: los documentos largos se pasan a PDF por trozos (secciones, capítulos u hojas) para no superar el tamaño máximo de lienzo del navegador.

## Simulador (`app.html`)

- **Mapa de capas y hoja de ruta**: al entrar, los capítulos aparecen como ventanas flotantes en 3D (pila, abanico, círculo o línea) con un fragmento real y su estado; dentro se trabaja un capítulo cada vez, guiado por seis fases. «Ver todo seguido» recupera la página completa.

- **Ficha de la empresa y punto cero** en el puente (nombre, proyecto, sector y vehículo editables, aviso de datos de ejemplo, empezar de cero) y **preguntas guiadas** en lenguaje llano para la empresa, la inversión y el equipo (`js/preguntas-sim.js`): cada respuesta marca sus datos y lo que no se sabe queda con el valor típico del sector.
- **Carga de cuentas desde «La empresa hoy»** con la lista de documentos a subir; sector en desplegable que no pisa las cifras propias.
- **Mapa de la inversión por líneas** (maquinaria, vehículos, nave, obra, tecnología…) con importe, mes, vida útil y financiación propia por línea: el motor simula un préstamo por línea. **Opciones de inversión** guardadas y comparadas (también en el pesimista).
- **Punto de equilibrio** por volumen y mes a mes (gasto fijo, costes totales, costes con cuotas, ventas, zona de beneficio) y paisaje 3D guiado por preguntas, con modo experto.
- Semáforos con **qué mover para subir de escalón**: valor exacto de cada dato para pasar a ámbar y a verde. Escenario propio con preguntas «¿y si…?» y leyenda completa del gráfico de liquidez.
- «La empresa que serás» explicada tarjeta a tarjeta (de dónde sale cada cifra y qué hacer); estructuras con encaje desglosado, control, tamaño pleno, metas y «en tu caso» con cifras; metas con referencias del sector y palancas explicadas en llano.
- Proyección mensual a 60 meses con y sin la inversión, en cinco escenarios (estrés, pesimista, base, optimista, hipótesis) y sucesos activables (pérdida de cliente, tipos, cobros, convenio…).
- **Pólizas de crédito** en la tesorería: se disponen solas cuando la caja baja de medio mes de gastos, con intereses y comisión de no disposición. Liquidez = caja + póliza libre.
- **Meses de colchón** mes a mes, con mínimo, máximo, caja máxima y uso de la póliza.
- **Diez semáforos con horquilla** por color y sus variables directas e indirectas; al tocar uno se ve el efecto de mover cada variable un 10 %.
- Horizonte 3D con lectura automática del terreno («camino más corto al verde»).
- Sistema operativo humano: nueve dimensiones y catorce variables explicadas; el absentismo, el coste de selección y la curva de aprendizaje afectan a los números.
- Estructuras societarias con ficha completa (cómo funciona, flujo entre sociedades, ventajas, fiscalidad orientativa, requisitos, pasos y relaciones dentro del grupo).
- **Historia**: balances y cuentas de varios años desde PDF, Word, Excel, CSV, Markdown, pegado o dictado; ratios, proyección a tres años, políticas de gobierno y **auditoría del flujo del dinero** (dónde está cada euro del beneficio).
- Diccionario corporativo con variables directas e indirectas de cada término.
- Plan de corrección hacia la posición meta e informe de decisión.

## Sistema estratégico (`estrategia.html`)

**Zona de origen de datos**: se suben a la vez listados de ventas, compras, productos, plantilla, oportunidades, partes de horas, extractos, balances y cuentas, e informes; se reconocen por sus columnas y se reparten a los módulos (y al simulador). Cada módulo dice qué datos le faltan.

**Diagnóstico e informe 360 por módulo**: propósito, máxima expresión, lo que añade un consultor, preguntas al empresario, objetivos, plan de acción a 30/60/90 días y cadencia de seguimiento (`js/strategy/consultor-data.js`), con su informe 360.

**Universo 3D** detrás de cada módulo y capítulo (`js/cosmos.js`).

**Mapa de capas y recorrido por áreas**: las cinco áreas son las fases y los 21 módulos, ventanas flotantes en 3D con un fragmento real y su estado en vivo (abanico, pila, círculo o línea). Dentro se trabaja un módulo cada vez con hoja de ruta, anterior y siguiente; «Ver pestañas» vuelve a la barra clásica.

| Grupo | Módulos |
|---|---|
| Visión | Cuadro de mando cruzado · Plan de empresa (misión, visión, valores con peso, DAFO contextualizado con tus datos, CAME, filtro de valores, riesgos ponderados por valores y cascada de objetivos macro → micro) · Informe de auditoría completo · Evolución (corte del diagnóstico automático cada mes y manual; compara dos cortes: qué mejora, qué empeora, salud por área) |
| Finanzas | Flujo del dinero (con carga manual por años) · Impuestos (calendario de pagos, marco legal de reducción por escenario y escenarios fiscales de la inversión) · Tesorería por semanas · Presupuesto (generador con cuatro métodos, partidas detalladas, versiones, reales por partida y desviaciones en €, % y peso sobre ventas) · Cobros y morosidad (auditoría de la cartera a una fecha de corte: antigüedad de saldos, pago real frente a pactado, caja atrapada y deterioro) |
| Comercial | ABC y concentración de clientes, productos y proveedores (HHI explicado) · Margen de contribución sobre la demanda con palancas y escenarios guardados · Pipeline · Marketing (CAC, LTV) |
| Operaciones | Compras (Kraljic) · Logística (OTIF, coste por pedido) · Gestor de tiempos (facturable frente a sistema interno, con reloj de tareas flotante y ventana siempre visible fuera del navegador) · Lean por sector (takt, OEE, flujo de valor, desperdicios, 5S, kaizen) · Personas (con organigrama dibujable) |
| Estrategia | Expansión territorial (enviable al simulador) · Valoración de la empresa (múltiplo de EBITDA del sector con ajustes y flujos descontados, puente de hoy al valor con el plan, calculadoras de socio y participación; `js/valoracion-core.js`, que usa también el grupo empresarial) · Mercado y riesgos 360 con datos macro de referencia 2026 y agente sobre fuentes oficiales |

Cada indicador con «?» abre una ficha que explica qué es, cómo se calcula, cómo leer tu dato y cómo mejorarlo (se cierra con la X, Escape o tocando fuera). Todas las tablas admiten importar documentos (PDF, Word, Excel, CSV, Markdown), pegar desde Excel y, donde tiene sentido, dictar por voz. Los riesgos, indicadores y hallazgos de cada módulo se suman al cuadro de mando y al informe de auditoría, que incluye un plan de trabajo de los objetivos a las acciones (macro → micro) y de los hallazgos al resultado (micro → macro).

## Asistente

Chat con micrófono y lectura en voz alta (Web Speech API: Chrome, Edge y Safari recientes; requiere https o localhost). Explica conceptos, revisa la situación, dice cómo poner en verde un semáforo y hace cambios («pon la financiación al 80 %», «simula perder un cliente del 10 % en el mes 14», «sube el precio un 3 %»). Con el servidor y una clave de la API de Claude responde con Claude y usa las mismas herramientas; sin ella funciona en modo básico con un intérprete local.

## Puesta en marcha

### Demostración sin servidor
Abre `index.html` (o sirve la carpeta con `python3 -m http.server`). Todo funciona, pero las cuentas y los datos se guardan solo en ese navegador: es un modo de demostración y no protege nada.

### Producción con servidor
```bash
cd atalaya/server
npm install
ANTHROPIC_API_KEY=sk-ant-... ADMIN_PASSWORD='una-clave-larga' APP_URL=https://atalaya.tudominio.es COOKIE_SECURE=1 PORT=8080 node server.mjs
```
- Sirve la web y la API en el mismo puerto. Ponlo detrás de un proxy con HTTPS (necesario para el micrófono y para la cookie segura).
- Datos en `server/data/db.json` (cámbialo con `ATALAYA_DATA`). Haz copias de seguridad de esa carpeta.
- Contraseñas con scrypt, sesiones con cookie `HttpOnly` y `SameSite=Lax`, límite de intentos de acceso.
- **Administración**: el gestor de usuarios usa una contraseña propia (mínimo 10 caracteres), separada de las cuentas de cliente. Fíjala con `ADMIN_PASSWORD` o, si no, el servidor muestra al arrancar un código de un solo uso para crearla en `admin.html`. Para cambiarla si la olvidas, arranca con `ADMIN_PASSWORD=nueva`. La sesión de administración dura 12 horas.
- **Recuperación de contraseña**: el usuario pide un enlace en «¿Has olvidado tu contraseña?». Con correo configurado (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE=1` para el puerto 465) se le envía; sin correo, la solicitud aparece en el gestor de usuarios, que genera el enlace para enviárselo. Los enlaces son de un solo uso y caducan en 60 minutos. `APP_URL` es la dirección pública que se pone en los enlaces.
- Las cuentas que eran administradoras en versiones anteriores pasan a ser clientes con acceso sin vencimiento.
- `MERCADO_AUTO_DIAS=7`: refresca el análisis de mercado de cada cliente con acceso cada 7 días.
- Modelo de IA: `claude-opus-5-5` por defecto (`ATALAYA_MODEL` para cambiarlo).

### Pagos
El control de acceso es real en el servidor: prueba de 14 días, acceso pagado con fecha de vencimiento y bloqueo. El cobro se registra desde el gestor de usuarios («Registrar pago») o, con Stripe configurado, lo hace el propio servidor (Checkout, portal del cliente y aviso firmado), con la prueba de 14 días con tarjeta: ver `PUESTA-EN-MARCHA.md`, apartados 5 y 5.1. Los precios de los planes son de ejemplo: cámbialos en `js/platform.js`.

### Créditos extra de IA
- Cada cuenta tiene un saldo de créditos extra (`creditosIA`; 1 crédito = 1 unidad de peso de la cuota: una consulta del asistente, 1; la guía, 0,25; el agente de mercado, 5; el Mapa societario, de 1 a 6). El saldo **solo** se gasta cuando una cuota pararía la consulta: la diaria de la cuenta (número de consultas o volumen de texto) o, en Consultora y Grupos, la mensual o la diaria de la empresa. Se cobra la parte que pasa del límite; el exceso de texto, a 1 crédito por cada 50.000 caracteres (`IA_CARACTERES_POR_CREDITO`). Si pasa varios límites a la vez, se cobra el mayor exceso. Si la consulta falla, se devuelve. La cuenta de demostración nunca usa créditos.
- La administración añade o quita créditos desde el gestor de usuarios (botón «Créditos» de cada fila o la ficha), con motivo; queda en el historial de la cuenta (últimos 200 movimientos) y en el registro de actividad (`ia.creditos`). El cliente ve su saldo e historial en el menú de su cuenta («Uso de IA · Créditos extra») y en el contador de IA del Mapa societario; al llegar a un límite, un aviso le dice qué se ha agotado, cuándo se renueva y su saldo.
- **Compra en línea, apagada por defecto.** Solo se activa con la variable de entorno `CREDITOS_PAQUETES` (y Stripe configurado con `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`, sin el que el pago no se confirmaría): un JSON con los paquetes, por ejemplo `CREDITOS_PAQUETES='[{"id":"c100","creditos":100,"eur":25}]'` (importes en euros sin IVA; los precios no están en el código). Es un pago único de Stripe Checkout con el importe del paquete (no hace falta crear precios en Stripe). Con `STRIPE_IMPUESTOS=1` Stripe suma el IVA; sin ella, la aplicación indica «IVA no incluido». El aviso firmado (`checkout.session.completed` con `metadata.tipo = creditos`) suma los créditos una sola vez por sesión de pago y avisa al equipo («Compra de créditos»); estas compras van a `comprasCreditos` de la cuenta, nunca a sus pagos del plan, y no cambian el plan, el acceso ni la prueba.

### IA cubierta por Atalaya y coste de IA
- **IA cubierta**: desde la ficha de un usuario («IA cubierta por Atalaya»), la administración puede cubrir el uso de IA de una cuenta (por ejemplo, un consultor en prueba): sus consultas no se paran por las cuotas diarias ni mensuales y no gastan créditos extra, hasta un **tope de gasto en euros al mes** que es obligatorio al activarla. La cuenta solo ve «IA cubierta» en el contador, nunca el tope. La demostración no puede tenerla. Queda en el registro de actividad (`ia.cubierta`). API: `POST /api/admin/users/<id>/ia-cubierta` con `{ activa, topeEurMes, nota }`.
- **Cómputo para los topes** (sin cambios): cada llamada suma su coste prudente en euros (`IA_USD_MTOK_ENTRADA`, `IA_USD_MTOK_SALIDA`, los del modelo de guía y `EUR_USD`) en `iaCostes`, que usan el tope diario de la demostración y el tope mensual de la IA cubierta. `GET /api/admin/ia-costes` lo sigue sirviendo. No es el coste de IA de abajo.
- **Coste de IA** (lo que cobra Anthropic; no son los créditos de los clientes): el cliente de Anthropic del servidor usa un `fetch` instrumentado (`server/ia-registro.mjs`), así que cada respuesta de `POST /v1/messages` (con o sin flujo, reintentos incluidos) queda registrada una vez por su `request-id`: fecha UTC, empresa (o «uso interno»), función, cuenta, modelo que devuelve Anthropic, tokens reales (entrada sin caché, salida, lectura y escritura de caché con su reparto a 5 min y 1 h) y búsquedas web; nunca preguntas, respuestas ni claves. El coste en dólares sale de la tabla de tarifas con fechas de `server/ia-registro.mjs` (fuente: página de precios de Anthropic); sin uso en la respuesta o sin tarifa para ese modelo ese día queda «pendiente de valorar» (nunca 0). SQLite: tablas `ia_llamadas` (detalle, 180 días) e `ia_dias` (totales por día, empresa, función y modelo, 1.100 días). El gestor de usuarios lo enseña en «Coste de IA» (`GET /api/admin/ia-coste?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`): total, desglose por empresa, función y modelo, pendientes, y la comparación por día UTC con lo que reporta Anthropic (API de administración o cifras a mano, `POST/DELETE /api/admin/ia-coste/manual`), con las referencias de la auditoría sembradas una vez y lo no atribuible como «sin atribuir».
- La única tarea programada que llama a la IA (actualización automática del agente de mercado, `MERCADO_AUTO_DIAS`) apunta su coste a la cuenta (función «mercado-auto») sin gastar cuota, como siempre. Las rutas nuevas son solo de la administración (una cuenta con sesión recibe 403). Variables nuevas (solo nombres; ver `PUESTA-EN-MARCHA.md`): `ANTHROPIC_ADMIN_KEY` (secreta), `ANTHROPIC_API_KEY_NOMBRE`, `ANTHROPIC_API_KEY_ID`, `ANTHROPIC_ADMIN_BASE_URL`, `IA_PROVEEDOR_HORAS`, `IA_PROVEEDOR_DIAS`, `IA_PROVEEDOR_MIN_SEG`, `IA_TARIFAS_JSON`, `IA_COSTE_DIAS_DETALLE`, `IA_COSTE_MAX_DETALLE`, `IA_COSTE_DIAS_RESUMEN` y, para las pruebas, `MERCADO_AUTO_REVISAR_SEG`.

## Legal y protección de datos
**Borradores pendientes de validación jurídica.** Cada página lo indica arriba y lleva entre corchetes los datos que faltan ([RAZÓN SOCIAL], [NIF], [DOMICILIO], [DATOS REGISTRALES], [EMAIL DE CONTACTO], [DELEGADO DE PROTECCIÓN DE DATOS, si procede], proveedores de alojamiento, correo y pagos).
- Páginas públicas: `aviso-legal.html` (LSSI art. 10), `privacidad.html` (RGPD arts. 13 y 14), `cookies.html` (solo cookies técnicas de sesión y almacenamiento local) y `condiciones.html` (servicio, prueba, planes y pago, baja, exportación de datos y responsabilidad). Enlazadas desde el pie de `index.html`, de `test.html` y del manual.
- `RGPD.md`: registro de actividades de tratamiento, subencargados, plantilla de contrato de encargo del tratamiento (art. 28) para los clientes del plan Consultora, notas para la evaluación de impacto de los cuestionarios de personas, plazos de conservación implementados y pendientes.
- En la aplicación: el cuestionario por enlace muestra la información del art. 13 antes del consentimiento; «Cómo le ve su equipo» solo se muestra agregado y con al menos tres respuestas; la lectura complementaria de identidad viene desactivada en cada empresa y se activa en Personas › Herramientas › Perfil de identidad.

## Avisos
- Las cifras son estimaciones a partir de los datos introducidos. La fiscalidad y las decisiones societarias deben confirmarse con los asesores de la empresa; los porcentajes legales cambian con cada reforma.
- El agente de mercado necesita el servidor con la API de Claude: consulta fuentes oficiales (INE, Banco de España, BCE, Eurostat, FMI, OCDE, ministerios…) y cita fecha y fuente de cada dato. Sin servidor, «Cargar datos macro 2026» rellena los indicadores con datos de referencia consultados el 1 de octubre de 2026 (con su fuente), y se pueden editar a mano.
- Los escenarios fiscales de la inversión son una simplificación orientativa de la Ley del Impuesto sobre Sociedades (tablas de amortización, arts. 35, 102, 103 y 106): sirven para preparar la conversación con el asesor, no para liquidar.
- Los PDF escaneados (imágenes) no se pueden leer: hace falta un PDF con texto o la hoja de cálculo original.

## Archivos

```
atalaya/
├── index.html · acceso.html · app.html · estrategia.html · admin.html
├── css/atalaya.css · css/site.css · css/landing.css · css/eco.css · css/space.css · css/ruta.css · css/portal.css
├── js/
│   ├── platform.js     cuentas, acceso, uso y datos (servidor o demo local)
│   ├── sectors.js      perfiles sectoriales y datos de ejemplo
│   ├── engine.js       motor financiero, semáforos, riesgos, estructuras y plan
│   ├── content.js      diccionario, escenarios y fichas societarias
│   ├── docs.js         lectura de PDF, Word, Excel, CSV, Markdown y dictado
│   ├── financials.js   cuentas de varios años y flujo del dinero
│   ├── charts.js · scene3d.js · report.js · assistant.js · app.js · site.js · admin.js
│   ├── ruta.js         mapa de capas y hoja de ruta del simulador
│   ├── eco.js          el ecosistema en 3D de la página comercial
│   ├── space.js        espacio 3D de la página comercial: fondo, piezas flotantes y titulares con volumen
│   ├── portal.js       puesto de mando en 3D tras entrar
│   ├── cosmos.js       universo 3D detrás de cada pantalla de la aplicación
│   ├── grupo.js        grupo empresarial y cartera de clientes
│   ├── reloj.js        reloj de tareas (módulo, flotante, ventana aparte)
│   └── strategy/       core · finance · commercial · operations · orgchart · plan · market · diagnostico · consultor-data · origen · consultor · ruta-est
├── manual.html         manual de uso
├── PLAN-GRUPOS.md      plan Grupos, precios por tramos, pago anual y lo construido
├── PUESTA-EN-MARCHA.md comprobaciones al subir al servidor y opciones de cobro
├── AUDITORIA-MODULOS.md hoja de ruta de diagnóstico: auditoría de consultor de cada módulo, hecho y aprobado
├── ECOSISTEMA.md       coherencia de los planes: qué da cada uno, recorrido y cambio de plan
├── PLAN-MONETIZACION.md propuesta de packs de diagnóstico y crecimiento de ingresos
└── server/             server.mjs · package.json
```

## Planes y varias empresas

Esencial 49 €/mes y Profesional 129 €/mes (una empresa), Consultora por tramos de empresas cliente (349 €/mes hasta 5, 549 € de 6 a 10 y 749 € de 11 a 15; máximo 15 y sin contar la empresa propia) y Grupos por tramos de sociedades: 690 € (1-5), 970 € (6-10) y 1.790 € (más de 10), a medida. Pago anual con un 30 % de descuento.

**Grupos lo incluye todo**: lo de Consultora (personas y equipos, auditoría integral con su lectura con IA, cuaderno del consultor, test por enlace y cartera de clientes) y el grupo empresarial con su consolidado. Las empresas cliente llevan `rol: 'cliente'` en el registro de empresas (las sociedades, `holding` o `filial`): no entran en el consolidado y se ven en la pestaña «Cartera de clientes» de `grupo.html`. Grupos no tiene límite de empresas; sociedades y clientes cuentan en el mismo número, y los tramos de referencia siguen siendo de sociedades (la cuota de Grupos se pacta).

**Plan Mapa societario** (`mapa`): el producto suelto de `mapa-societario.html`. La cuenta solo abre el Mapa societario (más la cuenta, el acceso y su empresa): una empresa, que es el grupo familiar con todas sus sociedades dentro del mismo mapa. El servidor rechaza los datos de los demás mundos (`PUT /api/data/*` salvo `empresas`), su IA (extracción, escucha, mercado, test por enlace) y el asistente fuera del mapa (`/api/chat` solo con `page: 'mapa'`); la lectura de los datos propios sigue permitida para «Descargar todos mis datos». En el navegador, `P.soloMapa()` deja en los menús solo el mapa, la guía no ofrece otros mundos y cualquier otra página (`P.guard`) lleva a `mapa.html` con un aviso que ofrece los planes completos. No tiene precio público: alta con la prueba de 14 días; al terminar, «Solicitar la activación» avisa al equipo y la administración usa «Conceder acceso» con la cuota pactada. Si algún día tiene precio en Stripe: `STRIPE_PRECIO_MAPA_MENSUAL` y `STRIPE_PRECIO_MAPA_ANUAL`. Al pasar a un plan completo, el mapa se conserva (sus documentos van por empresa, no por plan). Cada empresa guarda sus datos aparte: en el servidor, las claves `simulador` y `estrategia` llevan el sufijo `--<id>` salvo la empresa principal; el registro de empresas es la clave `empresas` y los datos del grupo, `grupo`. Detalle en `PLAN-GRUPOS.md`.
