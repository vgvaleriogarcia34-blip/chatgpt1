/* Atalaya 360° · Mapa societario · base normativa y fiscal común.
 * Es el punto de partida de cada empresa: el mapa la usa mientras la empresa no tenga la suya guardada, y se guarda en la
 * empresa en cuanto se cambia un dato (por ejemplo, un tipo del impuesto). Todo lo legal y fiscal, a validar con la asesoría.
 * Funciona en el navegador (window) y en Node (generar-semilla-demo.mjs lo carga con vm).
 */
(typeof window !== 'undefined' ? window : globalThis).A360_CONOCIMIENTO = {
  NORMAS: [
    { id: 'lsc', norma: 'Ley de Sociedades de Capital', ref: 'Real Decreto Legislativo 1/2010', articulos: [
      { art: 'Arts. 23 y 28–29', que: 'Contenido de los estatutos y su modificación.', efecto: 'El objeto social, el órgano de administración y el régimen de transmisión salen de los estatutos vigentes.' },
      { art: 'Arts. 104–106', que: 'Libro registro de socios y documentación de las transmisiones.', efecto: 'Sin libro al día no se puede acreditar quién es socio ni con cuántas participaciones.' },
      { art: 'Arts. 107–108', que: 'Transmisión voluntaria de participaciones y sus límites.', efecto: 'Una venta a un tercero sin seguir el procedimiento de los estatutos puede ser inoponible a la sociedad.' },
      { art: 'Arts. 159–164', que: 'Junta general: competencias, junta ordinaria y universal.', efecto: 'Las cuentas se aprueban en los seis meses siguientes al cierre.' },
      { art: 'Arts. 190 y 228–231', que: 'Conflicto de interés, deber de lealtad y personas vinculadas.', efecto: 'Las operaciones con socios o administradores y sus familiares necesitan dispensa o acuerdo con abstención.' },
      { art: 'Arts. 217–220', que: 'Retribución de los administradores.', efecto: 'Si los estatutos dicen que el cargo es gratuito, cualquier pago al administrador por serlo es un riesgo fiscal y mercantil.' },
      { art: 'Arts. 253 y 272–279', que: 'Formulación, aprobación, aplicación del resultado y depósito de las cuentas.', efecto: 'Sin depósito en plazo la hoja registral se cierra y hay sanción.' },
      { art: 'Art. 274', que: 'Reserva legal: el 10 % del beneficio hasta llegar al 20 % del capital.', efecto: 'Se comprueba cada ejercicio en la pestaña de cuentas.' },
      { art: 'Arts. 363 y 367', que: 'Causas de disolución y responsabilidad de los administradores.', efecto: 'Patrimonio neto por debajo de la mitad del capital: hay dos meses para convocar junta.' }
    ] },
    { id: 'ccom', norma: 'Código de Comercio', ref: 'Real Decreto de 22 de agosto de 1885', articulos: [
      { art: 'Arts. 25–27', que: 'Contabilidad ordenada y legalización de libros.', efecto: 'Los libros se legalizan en los cuatro meses siguientes al cierre.' },
      { art: 'Art. 30', que: 'Conservación de libros y justificantes durante seis años.', efecto: 'Base del expediente ante una inspección.' },
      { art: 'Art. 42', que: 'Grupo de sociedades y obligación de consolidar.', efecto: 'Se activa cuando una sociedad controla a otras y se superan los límites de tamaño.' }
    ] },
    { id: 'rrm', norma: 'Reglamento del Registro Mercantil', ref: 'Real Decreto 1784/1996', articulos: [
      { art: 'Arts. 94 y 192', que: 'Inscripción de nombramientos y ceses de administradores.', efecto: 'Un cargo no inscrito no se puede oponer a terceros de buena fe.' },
      { art: 'Arts. 365–378', que: 'Depósito de cuentas y cierre registral.', efecto: 'Sin depósito no se inscribe nada más, salvo excepciones.' }
    ] },
    { id: 'lis', norma: 'Ley del Impuesto sobre Sociedades', ref: 'Ley 27/2014', articulos: [
      { art: 'Art. 15', que: 'Gastos que no son deducibles (liberalidades, retribuciones de fondos propios…).', efecto: 'Pagos personales con dinero de la sociedad se discuten en una inspección.' },
      { art: 'Art. 18', que: 'Operaciones vinculadas a valor de mercado.', efecto: 'Préstamos entre sociedades del grupo y con socios, con contrato e interés de mercado.' },
      { art: 'Art. 21', que: 'Exención de dividendos y plusvalías de participaciones (≥ 5 %).', efecto: 'Lo calcula la tabla «Test de estructura».' },
      { art: 'Art. 25', que: 'Reserva de capitalización.', efecto: 'Reduce la base si se dota la reserva y se mantiene el patrimonio.' },
      { art: 'Arts. 55–75', que: 'Régimen de consolidación fiscal (≥ 75 %).', efecto: 'Compensa resultados entre sociedades del grupo.' }
    ] },
    { id: 'lgt', norma: 'Ley General Tributaria', ref: 'Ley 58/2003', articulos: [
      { art: 'Art. 27', que: 'Recargos por presentar fuera de plazo sin requerimiento.', efecto: 'Regularizar por iniciativa propia cuesta menos que esperar a la inspección.' },
      { art: 'Art. 66', que: 'Prescripción a los cuatro años.', efecto: 'Marca qué ejercicios hay que tener documentados.' }
    ] }
  ],
  /* Criterio para juzgar lo que se lee en las escrituras: SOLO los tres textos mercantiles (Ley de Sociedades de Capital,
     Reglamento del Registro Mercantil y Código de Comercio). Las leyes fiscales (LIS, LGT) son para las pestañas fiscales y
     la inspección tributaria, nunca para llamar irregular algo de una escritura. Tres clases:
      · incumplimiento: se incumple un artículo concreto de estos textos, el Registro lo rechazaría (calificación negativa)
        o es ilegal o no pertinente. Cita norma y artículo y el pasaje. Es la única clase que es un riesgo con peso.
      · revisar: la escritura es válida, pero con estos textos se prevé una consecuencia concreta (p. ej. un cargo con plazo
        vencido que hay que renovar, art. 221 LSC). Cita el artículo.
      · nota: observación sin incumplimiento (lo aceptó el notario y lo inscribió el Registro, una formalidad, una redacción
        poco habitual). Sin peso, aparte, nunca en rojo.
     Una conclusión sin un artículo válido de esta lista no puede ser incumplimiento ni riesgo a revisar: se queda en nota.
     Lista orientativa de artículos, a validar con la asesoría. */
  ESCRITURAS: {
    libros: {
      lsc: { norma: 'Ley de Sociedades de Capital', ref: 'Real Decreto Legislativo 1/2010', sigla: 'LSC' },
      rrm: { norma: 'Reglamento del Registro Mercantil', ref: 'Real Decreto 1784/1996', sigla: 'RRM' },
      ccom: { norma: 'Código de Comercio', ref: 'Real Decreto de 22 de agosto de 1885', sigla: 'CCom' }
    },
    articulos: [
      ['lsc', '20–22', 'Constitución en escritura pública, inscripción y contenido de la escritura de constitución.'],
      ['lsc', '23 y 28–29', 'Contenido de los estatutos; pactos reservados no oponibles a la sociedad.'],
      ['lsc', '58–59 y 78', 'Aportaciones y desembolso íntegro de las participaciones de la limitada.'],
      ['lsc', '90–91', 'Participaciones sociales: no son valores ni se representan en títulos.'],
      ['lsc', '104–106', 'Libro registro de socios; la transmisión de participaciones consta en documento público.'],
      ['lsc', '107–112', 'Transmisión voluntaria de participaciones; cláusulas estatutarias prohibidas (art. 108).'],
      ['lsc', '159–160 y 164', 'Junta general: competencias y junta ordinaria en los seis meses siguientes al cierre.'],
      ['lsc', '166–178', 'Convocatoria de la junta, plazos, forma y junta universal.'],
      ['lsc', '198–200', 'Mayorías en la sociedad limitada (ordinaria, legal reforzada y estatutaria reforzada).'],
      ['lsc', '209–214', 'Órgano de administración: modos de organizarlo, requisitos y nombramiento por la junta.'],
      ['lsc', '215', 'Inscripción del nombramiento de administradores.'],
      ['lsc', '217–220', 'Retribución de los administradores según los estatutos.'],
      ['lsc', '221–224', 'Duración del cargo (indefinido o con plazo; en la anónima, como mucho seis años), caducidad y cese.'],
      ['lsc', '233–234', 'Representación de la sociedad y ámbito del poder de representación.'],
      ['lsc', '253, 272 y 279', 'Formulación, aprobación y depósito de las cuentas anuales.'],
      ['lsc', '282', 'Cierre de la hoja registral por falta de depósito de cuentas.'],
      ['lsc', '285–290', 'Modificación de estatutos: acuerdo, escritura e inscripción.'],
      ['lsc', '295–316', 'Aumento de capital; derecho de preferencia (arts. 304–308).'],
      ['lsc', '317–342', 'Reducción de capital.'],
      ['lsc', '363–367', 'Causas de disolución y responsabilidad de los administradores.'],
      ['rrm', '4, 6 y 7', 'Inscripción obligatoria, legalidad y legitimación (el contenido del Registro se presume exacto y válido).'],
      ['rrm', '58–62 y 64', 'Calificación del registrador y subsanación de defectos.'],
      ['rrm', '94', 'Qué se inscribe en la hoja de la sociedad (nombramientos, ceses, poderes y su revocación).'],
      ['rrm', '138–148', 'Nombramiento, aceptación, plazo, caducidad, dimisión, cese y separación de administradores; inscripción.'],
      ['rrm', '175–178', 'Primera inscripción de la limitada: circunstancias, contenido de los estatutos, denominación y objeto social.'],
      ['rrm', '191–193', 'Nombramiento de administradores de la limitada y circunstancias de su inscripción.'],
      ['rrm', '365–378', 'Depósito de cuentas y cierre registral.'],
      ['ccom', '16–24', 'Registro Mercantil: inscripción, calificación, presunción de exactitud y oponibilidad.'],
      ['ccom', '25–30', 'Contabilidad ordenada, libros, legalización y conservación seis años.'],
      ['ccom', '34–41', 'Cuentas anuales.'],
      ['ccom', '42', 'Grupo de sociedades y consolidación.']
    ]
  },
  // Política fiscal por año (tipos del impuesto sobre sociedades). Hipótesis de trabajo según la reforma de la Ley 7/2024: a validar con la asesoría.
  FISCAL: [
    { ano: 2024, general: 25, reducida: 25, micro1: 23, micro2: 23, micro_tramo: 50000, umbral_micro: 1e6, umbral_reducida: 1e7, bins_pct: 70, bins_min: 1e6, gf_pct: 30, gf_min: 1e6, div_exencion: 95, nota: 'A validar con la asesoría' },
    { ano: 2025, general: 25, reducida: 24, micro1: 21, micro2: 22, micro_tramo: 50000, umbral_micro: 1e6, umbral_reducida: 1e7, bins_pct: 70, bins_min: 1e6, gf_pct: 30, gf_min: 1e6, div_exencion: 95, nota: 'A validar con la asesoría' },
    { ano: 2026, general: 25, reducida: 23, micro1: 19, micro2: 21, micro_tramo: 50000, umbral_micro: 1e6, umbral_reducida: 1e7, bins_pct: 70, bins_min: 1e6, gf_pct: 30, gf_min: 1e6, div_exencion: 95, nota: 'A validar con la asesoría' }
  ]
};
