/**
 * Spanish UI strings. All user-facing text lives here so a future i18n layer
 * can swap dictionaries without touching components.
 */
export const es = {
  app: {
    productName: 'Evaluación 360°',
    tagline: 'Plataforma de evaluaciones de desempeño',
    loadingSession: 'Verificando tu sesión…',
  },
  nav: {
    evaluations: 'Mis Evaluaciones',
    admin: 'Administración',
    status: 'Estado',
    logout: 'Cerrar sesión',
    loggingOut: 'Saliendo…',
  },
  roles: {
    ADMIN: 'Administrador',
    MANAGER: 'Líder',
    EMPLOYEE: 'Colaborador',
  },
  relationships: {
    SELF: 'Autoevaluación',
    MANAGER: 'Jefe',
    PEER: 'Par',
    DIRECT_REPORT: 'Colaborador',
    OTHER: 'Otro',
  },
  auth: {
    title: 'Inicia sesión',
    subtitle: 'Accede de forma segura a tu portal de evaluaciones 360°.',
    tabMagicLink: 'Acceso con Magic Link',
    tabPassword: 'Contraseña (Admin)',
    emailLabel: 'Correo corporativo',
    emailPlaceholder: 'nombre@organizacion.example',
    passwordLabel: 'Contraseña',
    passwordPlaceholder: '••••••••',
    sendMagicLink: 'Enviar enlace de acceso',
    sendingMagicLink: 'Generando enlace…',
    loginButton: 'Iniciar sesión',
    loggingIn: 'Ingresando…',
    previewCardTitle: 'Enlace de acceso (Modo Demo)',
    previewCardHint: 'En modo demostración puedes ingresar directamente sin esperar correo.',
    enterDirectly: 'Entrar ahora',
    copyLink: 'Copiar enlace',
    copied: 'Enlace copiado',
    demoTitle: 'Acceso rápido (Modo Demo)',
    demoSubtitle: 'Selecciona cualquier perfil para probar la plataforma con un clic.',
    demoEmpty: 'Aún no hay datos de demostración cargados en la base de datos.',
    seedButton: 'Cargar datos de demostración',
    seedingButton: 'Cargando datos…',
    enterOneClick: 'Entrar',
    enteringOneClick: 'Entrando…',
    verifyTitle: 'Verificando enlace de acceso',
    verifyLoading: 'Validando tu enlace de un solo uso…',
    verifyMissingToken: 'El enlace de acceso no incluye un token válido.',
    verifyErrorTitle: 'No se pudo iniciar sesión',
    verifyBackToLogin: 'Volver al inicio de sesión',
    statusLink: 'Ver estado del servicio',
  },
  evaluations: {
    title: 'Mis Evaluaciones',
    subtitle: 'Responde a tu ritmo; tus cambios se guardan automáticamente como borrador.',
    projectLabel: 'Proyecto activo',
    globalProgress: (completed: number, total: number) =>
      `${String(completed)} de ${String(total)} evaluaciones completadas`,
    viewMatrix: 'Vista Matriz',
    viewIndividual: 'Vista Individual',
    saveDraft: 'Guardar borrador',
    saving: 'Guardando…',
    saved: 'Borrador guardado',
    saveError: 'Error al guardar borrador',
    unsavedChanges: 'Cambios sin guardar',
    statusPending: 'Pendiente',
    statusCompleted: 'Completada',
    submitButton: 'Enviar',
    submitEvaluation: 'Enviar evaluación',
    submitting: 'Enviando…',
    questionHeader: 'Pregunta',
    requiredMark: '*',
    requiredLabel: 'Obligatoria',
    typeRating: 'Escala',
    typeOpen: 'Abierta',
    openPlaceholder: 'Escribe tu retroalimentación constructiva…',
    openPlaceholderShort: 'Comentario…',
    prevEvaluatee: 'Anterior',
    nextEvaluatee: 'Siguiente',
    missingRequiredAlert: (count: number) =>
      count === 1
        ? 'Falta 1 pregunta obligatoria por responder antes de enviar.'
        : `Faltan ${String(count)} preguntas obligatorias por responder antes de enviar.`,
    confirmSubmitTitle: '¿Enviar evaluación definitiva?',
    confirmSubmitBody: (name: string) =>
      `Al confirmar, tu evaluación para ${name} quedará marcada como completada y ya no podrá editarse.`,
    confirmCancel: 'Cancelar',
    confirmProceed: 'Confirmar envío',
    submittedToast: (name: string) => `Evaluación para ${name} enviada correctamente.`,
    advanceToNext: 'Continuar con el siguiente evaluado',
    readOnlyBadge: 'Solo lectura — Enviada',
    emptyTitle: 'Sin evaluaciones asignadas',
    emptyDescription:
      'Por el momento no tienes evaluaciones pendientes en proyectos activos de tu organización.',
    allDoneTitle: '¡Completaste todas tus evaluaciones!',
    allDoneDescription:
      'Gracias por tu participación. Puedes revisar tus respuestas enviadas en modo solo lectura.',
    loading: 'Cargando tus evaluaciones…',
    loadError: 'No fue posible cargar tus evaluaciones.',
    retry: 'Reintentar',
    scaleLowLabel: (min: number) => `${String(min)} · Muy bajo`,
    scaleHighLabel: (max: number) => `${String(max)} · Sobresaliente`,
    scaleLegendTitle: 'Escala de evaluación',
    behaviorBadgeLabel: 'Comportamiento',
    matrixEvaluateesStrip: 'Evaluados y envío',
  },
  theme: {
    switchToDark: 'Cambiar a modo oscuro',
    switchToLight: 'Cambiar a modo claro',
  },
  help: {
    headerButtonLabel: 'Ayuda',
    headerButtonAriaLabel: 'Guía rápida y recorrido interactivo',
    closeModalAriaLabel: 'Cerrar guía rápida',
    guideModalTitle: 'Guía rápida de la plataforma',
    guideModalSubtitle: 'Manual de bolsillo con las acciones clave según tu rol.',
    adminSectionTitle: 'Panel de Administración y Consultora',
    evaluatorSectionTitle: 'Portal del Evaluador',
    startAdminTour: 'Iniciar recorrido Admin',
    repeatAdminTour: 'Repetir recorrido Admin',
    startEvaluatorTour: 'Iniciar recorrido Evaluador',
    repeatEvaluatorTour: 'Repetir recorrido Evaluador',
    openEvaluationsHint: 'Al iniciarlo desde aquí, te llevaremos automáticamente a Mis Evaluaciones.',
    openAdminHint: 'Al iniciarlo desde aquí, te llevaremos automáticamente a Administración.',
    tourCompletedBadge: 'Visto',
    resetTours: 'Restablecer avisos de bienvenida',
    welcomeTitle: '¿Primera vez aquí? Conoce la plataforma en 60 segundos',
    welcomeAdminBody:
      'Recorre en pocos pasos cómo gestionar proyectos 360°, cuestionarios, carga Excel, reportes ejecutivos y marca propia.',
    welcomeEvaluatorBody:
      'Descubre cómo ubicar tu autoevaluación, alternar entre vista individual o matriz y enviar con anonimato.',
    welcomeStart: 'Iniciar recorrido',
    welcomeDismiss: 'Ahora no',
    stepCounter: (current: number, total: number) => `Paso ${String(current)} de ${String(total)}`,
    prev: 'Anterior',
    next: 'Siguiente',
    finish: 'Finalizar',
    closeTour: 'Cerrar recorrido',
    keyboardHint: 'Atajos: ← Anterior · → Siguiente · Esc Cerrar',
    guideCards: {
      admin: [
        {
          id: 'consultancy',
          superadminOnly: true,
          title: 'Modo Consultora',
          description:
            'Cambia de empresa cliente en 1 clic con marca propia y clona cuestionarios entre ellas.',
        },
        {
          id: 'projects',
          superadminOnly: false,
          title: 'Proyectos y Distribución',
          description:
            'Define estado, pesos 360°/270°, etiquetas de escala y envía invitaciones por Correo o WhatsApp.',
        },
        {
          id: 'questionnaire',
          superadminOnly: false,
          title: 'Cuestionario en 3 Niveles',
          description:
            'Organiza Competencia → Comportamiento → Pregunta con escalas 1–5 o 1–7 y metas mínimas.',
        },
        {
          id: 'import',
          superadminOnly: false,
          title: 'Ingesta Masiva Excel',
          description:
            'Descarga la plantilla .xlsx, carga asignaciones sin duplicados y usa usuarios Solo WhatsApp.',
        },
        {
          id: 'reports',
          superadminOnly: false,
          title: 'Reportes y PDF Ejecutivo',
          description:
            'Consulta filtros por área, k-Anonymity, Dot Plot P25–P75, Ventana de Johari y descarga PDF.',
        },
        {
          id: 'branding',
          superadminOnly: false,
          title: 'Identidad White-Label',
          description: 'Personaliza nombre, subtítulo, sigla y paleta corporativa en toda la app y sus PDFs.',
        },
      ],
      evaluator: [
        {
          id: 'assignments',
          title: 'Evaluaciones y Autoevaluación',
          description: 'Ubica tus evaluaciones pendientes y distingue la insignia de Autoevaluación.',
        },
        {
          id: 'dualView',
          title: 'Vista Dual: Individual o Matriz',
          description: 'Responde persona por persona o compara en matriz rápida sin perder tu avance.',
        },
        {
          id: 'anonymity',
          title: 'Anonimato y Envío Seguro',
          description: 'Guarda borradores y envía tranquilo: k-Anonymity protege tu confidencialidad.',
        },
      ],
    },
    tours: {
      admin: {
        consultancy: {
          title: 'Modo Consultora Multi-Empresa',
          description:
            'Cambia de empresa cliente en un clic desde este selector o la pestaña Clientes, aplicando su marca propia y clonando cuestionarios entre organizaciones.',
        },
        projects: {
          title: 'Proyectos, Ponderación y Distribución',
          description:
            'Administra el ciclo de vida, clonación, pesos 360°/270°, etiquetas de escala y recordatorios por Correo, WhatsApp 1-Clic o Solo WhatsApp.',
        },
        questionnaire: {
          title: 'Cuestionario en 3 Niveles',
          description:
            'Estructura Competencia → Comportamiento → Pregunta con escalas 1–5 o 1–7, meta mínima esperada y protección automática si ya existen respuestas.',
        },
        import: {
          title: 'Ingesta Masiva Excel',
          description:
            'Descarga la plantilla .xlsx, realiza cargas idempotentes con detección de Autoevaluación y soporta evaluadores Solo WhatsApp con departamento y puesto.',
        },
        reports: {
          title: 'Reportes Ejecutivos, Benchmark y PDF',
          description:
            'Filtra por área, ajusta k-Anonymity y explora el Dot Plot con Zona de Favorabilidad P25–P75, Ventana de Johari, desglose por comportamientos y exportación PDF.',
        },
        branding: {
          title: 'Identidad White-Label en Vivo',
          description:
            'Configura nombre, subtítulo, insignia y paleta corporativa; los cambios se aplican al instante en pantalla, correos y encabezados de PDF.',
        },
      },
      evaluator: {
        assignments: {
          title: 'Tus Evaluaciones y Autoevaluación',
          description:
            'Aquí ves tu avance global y las personas asignadas. Identifica tu propia Autoevaluación por su insignia dedicada antes de comenzar.',
        },
        dualView: {
          title: 'Vista Dual: Individual o Matriz',
          description:
            'Alterna en cualquier momento entre responder persona por persona (con etiquetas de escala) o usar la vista Matriz rápida sin perder progreso.',
        },
        anonymity: {
          title: 'Anonimato y Envío Seguro',
          description:
            'Tus respuestas se guardan como borrador automáticamente. Al enviar, el umbral k-Anonymity protege la confidencialidad de puntajes y comentarios.',
        },
      },
    },
  },
  admin: {
    title: 'Panel de Administración',
    subtitle: 'Gestiona proyectos de evaluación 360°, avance del equipo, ingesta Excel y enlaces de acceso.',
    managerNotice:
      'Tu rol de Líder permite consultar proyectos, métricas de avance y exportar resultados en Excel. Los Reportes 360°, la ingesta masiva y la emisión de Magic Links son exclusivos de Administradores.',
    tabs: {
      projects: 'Proyectos',
      questionnaire: 'Cuestionario',
      reports: 'Reportes',
      import: 'Excel',
      branding: 'Marca',
      consultancy: 'Clientes',
    },
    demo: {
      seedButton: 'Cargar demo',
      seeding: 'Cargando…',
      seedSuccess: (createdUsers: number, createdProjects: number, createdAssignments: number) =>
        createdUsers === 0 && createdProjects === 0 && createdAssignments === 0
          ? 'Datos demo verificados: todos los registros ya existían (idempotente).'
          : `Datos demo cargados: +${String(createdUsers)} usuarios, +${String(createdProjects)} proyectos y +${String(createdAssignments)} asignaciones.`,
      seedError: 'No fue posible ejecutar la carga de datos demo.',
      resetButton: 'Reiniciar demo',
      resetting: 'Reiniciando…',
      resetError: 'No fue posible reiniciar los datos demo.',
      resetModalTitle: '¿Reiniciar datos de demostración?',
      resetModalBody:
        'Esta acción eliminará todos los usuarios, proyectos, asignaciones, respuestas y registros de auditoría de la organización demo (demo-org), y cerrará tu sesión actual para volver a la pantalla inicial de carga de datos en /login.',
      resetCancel: 'Cancelar',
      resetConfirm: 'Sí, reiniciar y salir',
    },
    kpis: {
      projects: 'Proyectos',
      activeProjects: (count: number) => `${String(count)} activos`,
      totalAssignments: 'Asignaciones totales',
      completed: 'Completadas',
      pending: 'Pendientes',
      completionRate: 'Avance global',
    },
    projects: {
      listTitle: 'Proyectos de tu organización',
      newProjectButton: 'Nuevo proyecto',
      createModalTitle: 'Crear nuevo proyecto 360°',
      createModalSubtitle:
        'Configura un nuevo ciclo de evaluación para tu organización y opcionalmente precarga el cuestionario estándar.',
      nameLabel: 'Nombre del proyecto',
      namePlaceholder: 'Ej. Evaluación Liderazgo Q3 2026',
      descriptionLabel: 'Descripción (opcional)',
      descriptionPlaceholder: 'Objetivo o alcance del ciclo de evaluación…',
      initialStatusLabel: 'Estado inicial',
      loadStandardTemplateLabel: 'Incluir plantilla estándar 360°',
      loadStandardTemplateHint:
        'Precarga 5 competencias ejecutivas, 10 preguntas en escala 1–7 y 2 preguntas abiertas si aún no existen en tu organización.',
      createSubmit: 'Crear proyecto',
      creating: 'Creando…',
      cancel: 'Cancelar',
      createSuccess: (name: string, compCount: number, qCount: number) =>
        compCount > 0 || qCount > 0
          ? `Proyecto "${name}" creado (+${String(compCount)} competencias y +${String(qCount)} preguntas precargadas).`
          : `Proyecto "${name}" creado correctamente.`,
      createError: 'No fue posible crear el proyecto.',
      statusControlLabel: 'Ciclo de vida del proyecto',
      statusUpdated: (statusLabel: string) => `Estado del proyecto actualizado a "${statusLabel}".`,
      statusUpdateError: 'No fue posible actualizar el estado del proyecto.',
      closedNotice: 'Proyecto cerrado: los evaluadores ya no pueden registrar ni enviar respuestas nuevas.',
      loading: 'Cargando proyectos…',
      loadError: 'No fue posible cargar los proyectos.',
      retry: 'Reintentar',
      emptyTitle: 'Aún no hay proyectos registrados',
      emptyDescription:
        'Crea un proyecto nuevo con el botón "Nuevo proyecto", importa un archivo Excel o carga los datos de demostración.',
      statusLabels: {
        DRAFT: 'Borrador',
        ACTIVE: 'Activo',
        CLOSED: 'Cerrado',
      },
      assignmentsRatio: (completed: number, total: number) =>
        `${String(completed)} / ${String(total)} completadas`,
      selectHint: 'Selecciona un proyecto para ver el detalle de asignaciones y acciones.',
      detailTitle: 'Detalle del proyecto',
      detailLoading: 'Cargando asignaciones…',
      detailError: 'No fue posible cargar el detalle del proyecto.',
      exportButton: 'Exportar Excel (.xlsx)',
      exporting: 'Exportando…',
      exportSuccess: (filename: string) => `Archivo descargado: ${filename}`,
      exportError: 'No fue posible exportar el archivo Excel.',
      assignmentsHeader: (total: number) => `Asignaciones (${String(total)})`,
      assignmentsShow: 'Mostrar',
      assignmentsHide: 'Ocultar',
      filterAll: 'Todas',
      filterPending: 'Pendientes',
      filterCompleted: 'Completadas',
      tableEvaluator: 'Evaluador',
      tableEvaluatee: 'Evaluado',
      tableRelationship: 'Relación',
      tableStatus: 'Estado',
      tableCompletedAt: 'Fecha de cierre',
      noAssignmentsMatch: 'No hay asignaciones que coincidan con este filtro.',
      notCompletedYet: '—',
      weights: {
        title: 'Ponderación por tipo de evaluador',
        subtitle:
          'Define el peso porcentual de cada perspectiva externa en el Promedio Ponderado 360°. Si falta alguna perspectiva, el sistema renormaliza automáticamente (270°).',
        presetsLabel: 'Plantillas rápidas',
        presetBalanced: '50 / 30 / 20',
        presetManagerHeavy: '70 / 20 / 10',
        presetEqual: 'Equitativo',
        managerLabel: 'Jefe directo',
        directReportLabel: 'Colaboradores',
        peerLabel: 'Pares',
        selfZeroNote: 'Autoevaluación: siempre 0% (solo contraste en Ventana de Johari y Dot Plot).',
        sumLabel: (sum: number) => `Suma total: ${String(sum)}%`,
        sumInvalid: 'Los pesos deben sumar exactamente 100% y ser mayores o iguales a 0.',
        saveButton: 'Guardar ponderación',
        saving: 'Guardando pesos…',
        saveSuccess: 'Ponderación por perspectiva guardada y aplicada a los reportes 360°.',
        saveError: 'No fue posible guardar la ponderación del proyecto.',
      },
      clone: {
        button: 'Clonar proyecto',
        modalTitle: 'Clonar proyecto y cuestionario',
        modalSubtitle:
          'Duplica pesos, etiquetas de escala y la estructura completa (competencias, comportamientos y preguntas) con nuevos identificadores, sin copiar asignaciones ni respuestas.',
        nameLabel: 'Nombre del nuevo proyecto',
        namePlaceholder: 'Ej. Evaluación Anual 360° 2027',
        descriptionLabel: 'Descripción (opcional)',
        initialStatusLabel: 'Estado inicial',
        submit: 'Clonar ahora',
        cloning: 'Clonando…',
        success: (name: string, comps: number, behs: number, qs: number) =>
          `Proyecto "${name}" clonado (${String(comps)} competencias, ${String(behs)} comportamientos y ${String(qs)} preguntas, sin asignaciones).`,
        error: 'No fue posible clonar el proyecto.',
      },
      scaleLabels: {
        title: 'Etiquetas de escala',
        subtitle:
          'Asigna significado descriptivo a cada valor numérico de la escala para guiar a los evaluadores en el portal.',
        presetsLabel: 'Presets rápidos',
        presetFrequency7: 'Frecuencia 1–7 (Nunca → Siempre)',
        presetAgreement5: 'Acuerdo 1–5 (Desacuerdo → Acuerdo)',
        clearPreset: 'Sin etiquetas',
        levelLabel: (level: string) => `Nivel ${level}`,
        placeholder: 'Etiqueta descriptiva…',
        saveButton: 'Guardar etiquetas',
        saving: 'Guardando etiquetas…',
        saveSuccess: 'Etiquetas de escala guardadas correctamente.',
        saveError: 'No fue posible guardar las etiquetas de escala.',
        emptyHint: 'Usa un preset rápido o escribe las etiquetas que verán los evaluadores.',
      },
      benchmarkGroup: {
        title: 'Grupo de Benchmark Histórico',
        subtitle:
          'Agrupa proyectos con el mismo modelo de competencias para calcular la Zona de Favorabilidad (P25–P75) anónima entre ciclos o empresas cliente. Déjalo vacío para excluir este proyecto del benchmark.',
        inputLabel: 'Nombre del grupo',
        placeholder: 'Ej. Liderazgo Estándar',
        presetStandard: 'Liderazgo Estándar',
        clearButton: 'Excluir del benchmark',
        saveButton: 'Guardar grupo',
        saving: 'Guardando…',
        saveSuccess: 'Grupo de benchmark histórico actualizado.',
        saveError: 'No fue posible actualizar el grupo de benchmark.',
        activeBadge: (group: string) => `Benchmark: ${group}`,
      },
    },
    questionnaire: {
      title: 'Constructor de Cuestionario 360°',
      subtitle:
        'Organiza el modelo en 3 niveles (Competencia → Comportamiento → Pregunta) o en formato simple de 2 niveles.',
      projectSelectorLabel: 'Proyecto de referencia',
      noProjects: 'Crea un proyecto primero en la pestaña "Proyectos" para gestionar su cuestionario.',
      loading: 'Cargando estructura del cuestionario…',
      loadError: 'No fue posible cargar el cuestionario.',
      summaryBadge: (comps: number, behaviors: number, questions: number) =>
        behaviors > 0
          ? `${String(comps)} competencias · ${String(behaviors)} comportamientos · ${String(questions)} preguntas`
          : `${String(comps)} competencias · ${String(questions)} preguntas`,
      addCompetencyButton: 'Nueva competencia',
      newCompetencyTitle: 'Nueva competencia',
      editCompetencyTitle: 'Editar competencia',
      competencyNameLabel: 'Nombre de la competencia',
      competencyNamePlaceholder: 'Ej. Innovación y Mejora Continua',
      competencyDescriptionLabel: 'Descripción (opcional)',
      competencyDescriptionPlaceholder: 'Conductas observables asociadas a esta competencia…',
      competencyOrderLabel: 'Orden',
      saveCompetency: 'Guardar competencia',
      saving: 'Guardando…',
      cancel: 'Cancelar',
      edit: 'Editar',
      delete: 'Eliminar',
      behaviorsSectionTitle: 'Comportamientos observables (Nivel 2)',
      addBehaviorButton: 'Agregar comportamiento',
      newBehaviorTitle: 'Nuevo comportamiento',
      editBehaviorTitle: 'Editar comportamiento',
      behaviorNameLabel: 'Nombre del comportamiento',
      behaviorNamePlaceholder: 'Ej. Escucha activa y construcción de acuerdos',
      behaviorDescriptionLabel: 'Descripción (opcional)',
      behaviorDescriptionPlaceholder: 'Detalle breve de la conducta observable esperada…',
      behaviorOrderLabel: 'Orden',
      saveBehavior: 'Guardar comportamiento',
      emptyBehaviors:
        'Sin comportamientos configurados (modo simple de 2 niveles). Agrega comportamientos para habilitar desglose Nivel 2.',
      behaviorProtectedHint: 'No se puede eliminar porque tiene preguntas con respuestas registradas.',
      confirmDeleteBehavior: (name: string) =>
        `¿Eliminar el comportamiento "${name}"? Sus preguntas sin respuestas quedarán desvinculadas.`,
      behaviorQuestionsCount: (count: number) => (count === 1 ? '1 pregunta' : `${String(count)} preguntas`),
      questionBehaviorLabel: 'Comportamiento (Nivel 2, opcional)',
      questionBehaviorNone: 'Sin comportamiento asignado (Nivel directo)',
      questionTargetScoreLabel: 'Nivel mínimo esperado (opcional)',
      questionTargetScorePlaceholder: 'Ej. 6',
      questionTargetScoreHint: (min: number, max: number) =>
        `Meta de perfil objetivo dentro del rango ${String(min)}–${String(max)}. Déjalo vacío si no aplica.`,
      targetBadge: (score: number) => `Meta ≥ ${Number.isInteger(score) ? String(score) : score.toFixed(1)}`,
      unassignedQuestionsTitle: 'Preguntas directas de la competencia (sin comportamiento)',
      addQuestionButton: 'Agregar pregunta',
      newQuestionTitle: 'Nueva pregunta',
      editQuestionTitle: 'Editar pregunta',
      questionPromptLabel: 'Texto de la pregunta',
      questionPromptPlaceholder: 'Ej. Fomenta un entorno seguro para proponer ideas y aprender de errores.',
      questionTypeLabel: 'Tipo de pregunta',
      typeScale: 'Escala numérica',
      typeText: 'Texto abierto',
      scaleRangeLabel: 'Rango de escala',
      scale1to7: 'Escala 1–7',
      scale1to5: 'Escala 1–5',
      requiredLabel: 'Pregunta obligatoria',
      requiredBadge: 'Obligatoria',
      optionalBadge: 'Opcional',
      textBadge: 'Texto abierto',
      scaleBadge: (min: number, max: number) => `Escala ${String(min)}–${String(max)}`,
      protectedBadge: (count: number) =>
        count === 1 ? 'Protegida · 1 respuesta' : `Protegida · ${String(count)} respuestas`,
      protectedScaleHint:
        'Esta pregunta ya tiene respuestas registradas: puedes ajustar el texto, comportamiento, meta o si es obligatoria, pero su tipo y escala están bloqueados para proteger la integridad del reporte.',
      protectedDeleteHint: 'No se puede eliminar porque ya tiene respuestas registradas.',
      emptyCompetenciesTitle: 'Este cuestionario aún no tiene competencias',
      emptyCompetenciesBody:
        'Agrega tu primera competencia arriba o crea un proyecto con la plantilla estándar 360°.',
      emptyQuestions:
        'Esta competencia aún no tiene preguntas. Agrega al menos una para activarla en el portal.',
      confirmDeleteCompetency: (name: string) =>
        `¿Eliminar la competencia "${name}" y sus comportamientos/preguntas sin respuestas?`,
      confirmDeleteQuestion: '¿Eliminar esta pregunta del cuestionario?',
      feedbackCreatedCompetency: 'Competencia creada correctamente.',
      feedbackUpdatedCompetency: 'Competencia actualizada.',
      feedbackDeletedCompetency: 'Competencia eliminada.',
      feedbackCreatedBehavior: 'Comportamiento creado correctamente.',
      feedbackUpdatedBehavior: 'Comportamiento actualizado.',
      feedbackDeletedBehavior: 'Comportamiento eliminado.',
      feedbackCreatedQuestion: 'Pregunta agregada correctamente.',
      feedbackUpdatedQuestion: 'Pregunta actualizada.',
      feedbackDeletedQuestion: 'Pregunta eliminada.',
      actionError: 'No fue posible completar la operación en el cuestionario.',
    },
    branding: {
      title: 'Personalización White-Label en Vivo',
      subtitle:
        'Adapta la identidad visual de tu organización: nombre visible, subtítulo, insignia y paleta corporativa en toda la app, reportes PDF y correos.',
      loading: 'Cargando identidad de marca…',
      loadError: 'No fue posible cargar la configuración de marca.',
      previewTitle: 'Vista previa en tiempo real',
      previewHeaderHint: 'Así lucirá la cabecera de la plataforma y tus reportes ejecutivos 360°:',
      previewButtonSample: 'Acción principal',
      previewBadgeSample: 'Evaluación activa',
      organizationNameLabel: 'Nombre de la organización',
      organizationNamePlaceholder: 'Ej. Corporación Horizonte',
      subtitleLabel: 'Subtítulo de la plataforma',
      subtitlePlaceholder: 'Ej. Evaluación 360° · Talento Humano',
      badgeTextLabel: 'Insignia corta (1–4 caracteres)',
      badgeTextPlaceholder: 'Ej. 360 o HR',
      badgeTextHint: 'Solo letras o números (1 a 4 caracteres).',
      paletteLabel: 'Paleta corporativa',
      palettes: {
        blue: { name: 'Azul corporativo', hint: 'Clásico empresarial' },
        indigo: { name: 'Índigo ejecutivo', hint: 'Consultoría y tecnología' },
        emerald: { name: 'Esmeralda', hint: 'Crecimiento y bienestar' },
        teal: { name: 'Turquesa', hint: 'Salud e innovación' },
        slate: { name: 'Pizarra', hint: 'Sobrio minimalista' },
        rose: { name: 'Rosa coral', hint: 'Dinámico y moderno' },
      },
      saveButton: 'Guardar identidad de marca',
      saving: 'Aplicando cambios…',
      saveSuccess: 'Identidad White-Label guardada y aplicada en toda la plataforma.',
      saveError: 'No fue posible guardar la configuración de marca.',
    },
    consultancy: {
      title: 'Modo Consultora · Empresas Cliente',
      subtitle:
        'Gestiona múltiples organizaciones cliente desde una misma cuenta SuperAdmin, cambia el espacio activo en vivo y clona cuestionarios base entre empresas.',
      switcherLabel: 'Empresa cliente activa',
      switcherManageButton: 'Gestionar clientes',
      switching: 'Cambiando empresa…',
      switchSuccess: (name: string) => `Espacio de trabajo cambiado a "${name}".`,
      switchError: 'No fue posible cambiar de empresa cliente.',
      loading: 'Cargando empresas cliente…',
      loadError: 'No fue posible cargar la lista de empresas cliente.',
      activeBadge: 'Activa ahora',
      switchButton: 'Trabajar en esta empresa',
      statsSummary: (projects: number, users: number, completed: number, total: number) => {
        const projectsLabel = projects === 1 ? '1 proyecto' : `${String(projects)} proyectos`;
        const usersLabel = users === 1 ? '1 usuario' : `${String(users)} usuarios`;
        const evalsLabel =
          total === 1
            ? `${String(completed)}/1 evaluación`
            : `${String(completed)}/${String(total)} evaluaciones`;
        return `${projectsLabel} · ${usersLabel} · ${evalsLabel}`;
      },
      newClientButton: 'Nueva empresa cliente',
      newClientTitle: 'Crear nueva empresa cliente',
      newClientSubtitle:
        'Configura la identidad White-Label del nuevo cliente y opcionalmente clona de inmediato un cuestionario base desde tu empresa activa.',
      clientNameLabel: 'Nombre de la empresa cliente',
      clientNamePlaceholder: 'Ej. Grupo Industrial Andino S.A.',
      clientSubtitleLabel: 'Subtítulo (opcional)',
      clientSubtitlePlaceholder: 'Ej. Evaluación 360°',
      clientBadgeLabel: 'Insignia corta (1–4 chars)',
      clientPaletteLabel: 'Paleta corporativa',
      cloneSourceLabel: 'Clonar cuestionario base desde (opcional)',
      cloneSourceNone: 'Crear empresa sin proyecto inicial',
      initialProjectNameLabel: 'Nombre del proyecto inicial',
      initialProjectNamePlaceholder: 'Ej. Evaluación de Liderazgo 360° 2026',
      createSubmit: 'Crear empresa cliente',
      creating: 'Creando empresa…',
      createSuccess: (name: string, cloned: boolean) =>
        cloned
          ? `Empresa "${name}" creada con su cuestionario base clonado (0 asignaciones).`
          : `Empresa "${name}" creada correctamente.`,
      createError: 'No fue posible crear la empresa cliente.',
      cloneCrossTitle: 'Clonar cuestionario hacia otra empresa cliente',
      cloneCrossSubtitle:
        'Copia competencias, comportamientos, preguntas, pesos y grupo de benchmark desde la empresa activa hacia cualquier otro cliente (sin copiar usuarios ni asignaciones).',
      cloneCrossProjectLabel: 'Proyecto origen (empresa activa)',
      cloneCrossProjectPlaceholder: 'Selecciona un proyecto origen…',
      cloneCrossTargetLabel: 'Empresa destino',
      cloneCrossTargetPlaceholder: 'Selecciona la empresa destino…',
      cloneCrossNewNameLabel: 'Nombre en la empresa destino',
      cloneCrossSubmit: 'Clonar a empresa destino',
      cloneCrossSuccess: (projectName: string, targetTenant: string) =>
        `Cuestionario "${projectName}" clonado hacia "${targetTenant}" (0 asignaciones).`,
      cloneCrossError: 'No fue posible clonar el cuestionario hacia la empresa destino.',
      noOtherTenants: 'Crea al menos dos empresas cliente para clonar cuestionarios entre organizaciones.',
      noSourceProjects: 'La empresa activa no tiene proyectos disponibles para clonar.',
    },
    magicLinks: {
      title: 'Centro de Distribución y Recordatorios',
      subtitle:
        'Envía invitaciones o recordatorios por correo HTML y WhatsApp 1-Clic con enlaces personales de un solo uso (válidos 72 horas).',
      pendingSummary: (count: number) =>
        count === 1
          ? '1 evaluador con evaluaciones pendientes'
          : `${String(count)} evaluadores con evaluaciones pendientes`,
      sendRemindersEmailAll: 'Enviar recordatorio por correo a pendientes',
      sendRemindersSelected: (count: number) =>
        count === 1 ? 'Enviar correo a 1 seleccionado' : `Enviar correo a ${String(count)} seleccionados`,
      selectAllEmail: 'Seleccionar todos con correo',
      selectedCountLabel: (selected: number, total: number) =>
        `${String(selected)} de ${String(total)} seleccionados para correo`,
      whatsappOnlyBadge: 'Solo WhatsApp',
      whatsappOnlyEmailDisabled: 'Sin correo corporativo (usar WhatsApp o copiar enlace)',
      sendingReminders: 'Enviando recordatorios…',
      whatsappAction: 'WhatsApp',
      openWhatsappReady: 'Abrir WhatsApp',
      emailAction: 'Correo',
      copyAction: 'Copiar enlace',
      copiedAction: 'Copiado',
      openAction: 'Abrir enlace',
      noPhoneBadge: 'Sin teléfono (selector WhatsApp)',
      noAssignmentsLoaded: 'Aún no hay asignaciones cargadas en este proyecto.',
      noPendingEvaluators: 'Todos los evaluadores ya completaron sus asignaciones en este proyecto.',
      pendingCount: (count: number) => (count === 1 ? '1 pendiente' : `${String(count)} pendientes`),
      statusSent: 'Enviado',
      statusPreview: 'Vista previa',
      statusFailed: 'Error de entrega',
      resultSummaryEmail: (sent: number, preview: number, failed: number, skippedWhatsappOnly = 0) => {
        const parts: string[] = [];
        if (sent > 0) parts.push(`${String(sent)} enviados`);
        if (preview > 0) parts.push(`${String(preview)} en vista previa`);
        if (failed > 0) parts.push(`${String(failed)} con error`);
        if (skippedWhatsappOnly > 0) {
          parts.push(
            skippedWhatsappOnly === 1
              ? '1 omitido (Solo WhatsApp)'
              : `${String(skippedWhatsappOnly)} omitidos (Solo WhatsApp)`,
          );
        }
        return parts.length > 0 ? `Resultado de envío: ${parts.join(' · ')}.` : 'Proceso completado.';
      },
      resultSummaryWhatsapp: (name: string) =>
        `Enlace de WhatsApp generado para ${name} (válido 72h, un solo uso).`,
      resultSummaryCopied: (name: string) =>
        `Enlace de acceso de ${name} copiado al portapapeles (válido 72h).`,
      previewBadge: 'Modo Demo — Enlaces listos para probar',
      issueError: 'No fue posible emitir los enlaces de acceso.',
    },
    import: {
      title: 'Ingesta masiva desde Excel (.xlsx)',
      subtitle:
        'Crea o actualiza usuarios, proyectos y asignaciones de forma idempotente dentro de tu organización.',
      templateButton: 'Descargar plantilla .xlsx',
      downloadingTemplate: 'Descargando plantilla…',
      templateError: 'No fue posible descargar la plantilla.',
      headersTitle: 'Encabezados obligatorios en la Fila 1',
      optionalHeadersLabel: 'Columnas opcionales (WhatsApp 1-Clic, relación y demografía):',
      headersHint:
        'Respeta el nombre exacto de las columnas. TenantName debe coincidir con tu organización, EvaluatorEmail o EvaluateeEmail pueden ir vacíos si incluyes teléfono válido (modo Solo WhatsApp), y las columnas de departamento/puesto habilitan cortes organizacionales en reportes y Excel.',
      tenantHint: (tenantName: string) => `Organización actual (TenantName): ${tenantName}`,
      dropzoneTitle: 'Selecciona o arrastra tu archivo .xlsx',
      dropzoneHintPrefix: 'Formato permitido: .xlsx · Tamaño máximo:',
      dropzoneHintMaxSize: '10 MB',
      chooseFile: 'Elegir archivo',
      selectedFile: 'Archivo seleccionado',
      removeFile: 'Quitar',
      uploadButton: 'Importar archivo Excel',
      uploading: 'Procesando importación…',
      resultSuccessTitle: 'Importación completada sin errores (HTTP 200)',
      resultPartialTitle: 'Importación parcial completada con advertencias (HTTP 207 Multi-Status)',
      resultPartialHint:
        'Las filas válidas se procesaron correctamente. Corrige las filas listadas abajo y vuelve a subir el archivo (la carga es idempotente y no duplicará registros existentes).',
      resultErrorTitle: 'No se pudo procesar el archivo (Error de estructura)',
      metricProcessed: 'Filas procesadas',
      metricCreated: 'Asignaciones creadas',
      metricSkipped: 'Omitidas (existentes)',
      metricUsers: 'Usuarios nuevos',
      metricProjects: 'Proyectos nuevos',
      errorsTitle: (count: number) =>
        count === 1 ? '1 fila con error' : `${String(count)} filas con errores`,
      colRow: 'Fila',
      colField: 'Campo',
      colCode: 'Código',
      colMessage: 'Detalle',
    },
    reports: {
      title: 'Analítica Psicométrica y Reportes 360°',
      subtitle:
        'Panorama organizacional por competencia, mapa de calor de personas evaluadas y reportes ejecutivos individuales listos para PDF.',
      orgHeaderBadge: 'Resumen Ejecutivo Organizacional 360°',
      projectSelectorLabel: 'Proyecto de evaluación',
      departmentFilterLabel: 'Filtrar por área / departamento',
      departmentFilterAll: 'Todas las áreas',
      departmentActiveBadge: (dept: string) => `Área: ${dept}`,
      anonymityLabel: 'Umbral de anonimato (k-Anonymity)',
      anonymityOptions: {
        3: 'Estándar: ≥3 evaluadores',
        2: 'Equipos pequeños: ≥2 evaluadores',
        1: 'Desagregado: ≥1 evaluador',
      },
      anonymityLowWarning:
        'Umbral reducido (<3): algunos grupos pequeños podrían permitir inferir al evaluador. Úsalo únicamente para demostraciones o equipos reducidos con consentimiento.',
      anonymityAppliedBanner: (threshold: number) =>
        `Protección k-Anonymity activa (k ≥ ${String(threshold)}): los grupos no directivos con menos de ${String(threshold)} respuestas fueron consolidados u ocultados para proteger la confidencialidad.`,
      loadingProject: 'Calculando analítica organizacional…',
      loadingIndividual: 'Generando reporte ejecutivo individual…',
      loadError: 'No fue posible cargar el reporte 360°.',
      retry: 'Reintentar',
      noProjects: 'No hay proyectos disponibles para generar reportes.',
      noCompletedTitle: 'Aún no hay evaluaciones completadas en este proyecto',
      noCompletedDescription:
        'Las gráficas organizacionales, el mapa de calor y los reportes individuales se habilitarán automáticamente en cuanto se complete al menos una evaluación.',
      kpiParticipation: 'Participación',
      kpiParticipationSub: (completed: number, total: number) =>
        `${String(completed)} de ${String(total)} evaluaciones`,
      kpiOrgMean: 'Promedio Global',
      kpiOrgScale: (min: number, max: number) => `Escala ${String(min)}–${String(max)}`,
      kpiConsensus: 'Consenso Organizacional',
      kpiStrongest: 'Competencia Líder',
      kpiPriority: 'Brecha Prioritaria',
      noDataDash: '—',
      consensusLabels: {
        HIGH: 'Alto consenso',
        MODERATE: 'Consenso moderado',
        POLARIZED: 'Polarizado',
      },
      bandLabels: {
        OUTSTANDING: 'Sobresaliente',
        SOLID: 'Sólido',
        DEVELOPING: 'En desarrollo',
        PRIORITY: 'Prioritario',
      },
      orgChartTitle: 'Desempeño Organizacional por Competencia',
      orgChartSubtitle: 'Promedio global y dispersión (σ) sobre respuestas completadas.',
      heatmapTitle: 'Mapa de Calor por Persona Evaluada',
      heatmapSubtitle: 'Compara el rendimiento por competencia frente a la media organizacional.',
      heatmapColEvaluatee: 'Evaluado',
      heatmapColCompleted: 'Evaluaciones',
      heatmapColOverall: 'Promedio',
      heatmapColDelta: 'vs. Org',
      heatmapColAction: 'Reporte',
      viewReportButton: 'Ver reporte',
      viewReportLink: 'Ver reporte →',
      pendingEvaluationsOnly: 'Sin respuestas',
      backToSummary: 'Volver al resumen',
      printPdfButton: 'Imprimir / Guardar PDF',
      individualHeaderBadge: 'Reporte Ejecutivo 360°',
      generatedAtLabel: 'Fecha de emisión',
      completedEvaluationsLabel: (completed: number, total: number) =>
        `${String(completed)} de ${String(total)} evaluaciones completadas`,
      noIndividualResponsesTitle: 'Esta persona aún no tiene evaluaciones completadas',
      noIndividualResponsesBody:
        'Cuando al menos un evaluador envíe su evaluación en este proyecto, el perfil psicométrico y las gráficas se mostrarán automáticamente.',
      kpiIndividualOverall: 'Promedio General',
      kpiIndividualWeighted: 'Promedio Ponderado 360°',
      kpiIndividualWeightedHint: 'Sin autoevaluación (peso 0%)',
      kpiIndividualSelf: 'Autoevaluación',
      kpiIndividualSelfNA: 'Sin autoevaluación',
      kpiIndividualSelfDelta: (delta: number) => `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} vs. 360°`,
      scope360Badge: '360° completo',
      scope270Badge: '270° (pesos renormalizados)',
      scopePartialBadge: 'Cobertura parcial (pesos renormalizados)',
      effectiveWeightsNotice: (breakdown: string) => `Pesos efectivos aplicados: ${breakdown}`,
      historicalBenchmarkTitle: 'Benchmark Histórico (Zona de Favorabilidad P25–P75)',
      historicalBenchmarkZones: {
        ABOVE_ZONE: 'Sobre zona de favorabilidad',
        IN_ZONE: 'En zona de favorabilidad',
        BELOW_ZONE: 'Bajo zona de favorabilidad',
      },
      historicalBenchmarkSample: (evaluatees: number, projects: number) =>
        `Base anónima: ${String(evaluatees)} evaluados en ${String(projects)} ${projects === 1 ? 'proyecto' : 'proyectos'}`,
      historicalBenchmarkRange: (min: number, max: number, mean: number) =>
        `Zona P25–P75: ${min.toFixed(2)}–${max.toFixed(2)} · Media histórica ${mean.toFixed(2)}`,
      kpiIndividualBalanced: 'Promedio Equilibrado',
      kpiIndividualBalancedHint: 'Mismo peso por perspectiva',
      kpiIndividualOrgDelta: 'Brecha vs. Organización',
      kpiIndividualPercentile: 'Percentil en Proyecto',
      kpiIndividualPercentileNA: 'Requiere ≥2 evaluados',
      kpiIndividualConsensus: 'Consenso',
      dotPlotTitle: 'Comparativo de Percepciones por Competencia (Gráfica de Puntos)',
      dotPlotSubtitle:
        'Contrasta cada perspectiva visible (Autoevaluación, Jefe, Pares, Colaboradores) frente al Promedio Ponderado 360° y la Zona de Favorabilidad histórica.',
      dotPlotFavorabilityLegend: 'Zona de favorabilidad (P25–P75)',
      dotPlotFavorabilityPill: (min: number, max: number) => `P25–P75: ${min.toFixed(2)}–${max.toFixed(2)}`,
      dotPlotWeightedLegend: 'Ponderado 360°',
      dotPlotTargetLegend: 'Perfil esperado',
      behaviorsBreakdownTitle: 'Desglose por Comportamientos (Nivel 2)',
      behaviorsBreakdownSubtitle:
        'Resultados agregados por conducta observable agrupados por competencia, contrastados frente al benchmark organizacional y la meta esperada.',
      behaviorsColBehavior: 'Comportamiento',
      behaviorsColScore360: '360°',
      behaviorsColSelf: 'Auto',
      behaviorsColOrg: 'Org',
      behaviorsColTarget: 'Meta',
      behaviorsColStatus: 'Estado meta',
      behaviorMeetsTarget: 'Cumple',
      behaviorBelowTarget: 'Bajo meta',
      johariTitle: 'Ventana de Johari: Autopercepción vs. Percepción 360°',
      johariSubtitle:
        'Compara la autoevaluación contra el promedio ponderado de terceros (Δ ≥ 0.75 identifica brechas de autoconciencia).',
      johariBlindSpot: 'Punto Ciego (Autoevaluación > 360°)',
      johariHiddenStrength: 'Fortaleza Oculta (360° > Autoevaluación)',
      johariAligned: 'Percepción Alineada',
      johariDetail: (selfMean: number, othersMean: number, delta: number) =>
        `Autoevaluación: ${selfMean.toFixed(2)} · Terceros 360°: ${othersMean.toFixed(2)} (Δ ${delta >= 0 ? '+' : ''}${delta.toFixed(2)})`,
      radarTitle: 'Perfil de Competencias vs. Benchmark Organizacional',
      radarSubtitle: 'Línea sólida: evaluado · Línea punteada: promedio organizacional.',
      polarSubtitle: 'Cada sector refleja la banda de desempeño · Anillo punteado: promedio organizacional.',
      chartModeLabel: 'Tipo de gráfica de competencias',
      chartModeRadar: 'Radar',
      chartModePolar: 'Rueda Polar',
      radarFallbackNote:
        'Vista de barras comparativas (se requieren al menos 3 competencias para el gráfico de radar).',
      radarOverlayLabel: 'Capa de perspectiva',
      radarOverlayNone: 'Solo promedio vs. Organización',
      radarLegendEvaluatee: 'Evaluado',
      radarLegendOrg: 'Organización',
      polarLegendOrg: 'Benchmark Org.',
      gapChartTitle: 'Brechas frente a la Organización (Δ) y Consenso (σ)',
      gapChartSubtitle: 'Valores positivos indican fortaleza por encima de la media del proyecto.',
      perspectivesTitle: 'Resumen por Perspectiva Visible',
      perspectivesEvaluators: (count: number) =>
        count === 1 ? '1 evaluador' : `${String(count)} evaluadores`,
      divergenceTitle: 'Alertas de Divergencia de Perspectivas',
      divergenceSubtitle: 'Diferencias ≥ 1.0 punto entre la visión del Jefe y el resto del equipo.',
      divergenceUpwardBiasTitle: 'Sesgo hacia arriba (Jefe > Equipo)',
      divergenceHiddenTalentTitle: 'Talento oculto (Equipo > Jefe)',
      divergenceDetail: (managerMean: number, teamMean: number, delta: number) =>
        `Jefe: ${managerMean.toFixed(2)} · Equipo/Pares: ${teamMean.toFixed(2)} (Δ ${delta >= 0 ? '+' : ''}${delta.toFixed(2)})`,
      pdiTitle: 'Sugerencias Determinísticas para Plan de Desarrollo Individual (PDI)',
      pdiSubtitle: 'Recomendaciones generadas únicamente a partir de brechas y dispersión observadas.',
      pdiInsightText: {
        PRIORITY_GAP: (comp: string, mean: number, delta: number | null) =>
          `Priorizar desarrollo en "${comp}" (promedio ${mean.toFixed(2)}${delta !== null ? `, ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} vs. organización` : ''}) mediante objetivos trimestrales medibles y acompañamiento práctico.`,
        CONSENSUS_POLARIZED: (comp: string, sigma: number) =>
          `Alinear expectativas en "${comp}" (dispersión alta σ = ${sigma.toFixed(2)}): las percepciones varían significativamente entre evaluadores; conviene una sesión de calibración de conductas observables.`,
        PERSPECTIVE_UPWARD_BIAS: (comp: string, diff: number) =>
          `Revisar brecha de percepción en "${comp}" (+${diff.toFixed(2)} puntos mayor desde Jefatura que desde Equipo/Pares): validar impacto cotidiano en colaboración horizontal y retroalimentación directa.`,
        PERSPECTIVE_HIDDEN_TALENT: (comp: string, diff: number) =>
          `Visibilizar fortalezas en "${comp}" (+${diff.toFixed(2)} puntos mayor desde Equipo/Pares que desde Jefatura): documentar logros clave y aumentar visibilidad estratégica ante dirección.`,
        JOHARI_BLIND_SPOT: (comp: string, diff: number, selfMean?: number, othersMean?: number) => {
          const comparison =
            selfMean !== undefined && othersMean !== undefined
              ? ` — ${selfMean.toFixed(2)} vs. ${othersMean.toFixed(2)}`
              : '';
          return `Trabajar punto ciego en "${comp}" (autoevaluación +${Math.abs(diff).toFixed(2)} puntos por encima de terceros${comparison}): solicitar retroalimentación conductual específica para cerrar la brecha de autoconciencia.`;
        },
        JOHARI_HIDDEN_STRENGTH: (comp: string, diff: number, othersMean?: number, selfMean?: number) => {
          const comparison =
            othersMean !== undefined && selfMean !== undefined
              ? ` — ${othersMean.toFixed(2)} vs. ${selfMean.toFixed(2)}`
              : '';
          return `Reconocer fortaleza oculta en "${comp}" (terceros +${Math.abs(diff).toFixed(2)} puntos por encima de tu autoevaluación${comparison}): capitalizar esta capacidad asumiendo mayor protagonismo y confianza.`;
        },
        CONSOLIDATE_STRENGTH: (comp: string, mean: number) =>
          `Consolidar la fortaleza sobresaliente en "${comp}" (promedio ${mean.toFixed(2)}) asignando mentoría a pares o liderazgo de iniciativas transversales.`,
      },
      topStrengthsTitle: 'Top 3 Conductas Fortaleza',
      topOpportunitiesTitle: 'Top 3 Oportunidades de Mejora',
      behaviorOrgCompare: (orgMean: number, delta: number) =>
        `Org: ${orgMean.toFixed(2)} (${delta >= 0 ? '+' : ''}${delta.toFixed(2)})`,
      qualitativeTitle: 'Comentarios Cualitativos Anónimos',
      qualitativeSubtitle:
        'Presentados sin autor, relación ni orden cronológico para preservar el anonimato.',
      qualitativeEmpty: 'No se registraron comentarios escritos para esta pregunta.',
      confidentialFooter:
        'Documento confidencial de desarrollo profesional · Generado por Plataforma White-Label de Evaluación 360°.',
    },
  },
  status: {
    title: 'Estado del servicio',
    subtitle: 'Verificación en tiempo real de los componentes de la plataforma.',
    refresh: 'Actualizar',
    refreshing: 'Verificando…',
    api: 'API',
    database: 'Base de datos',
    version: 'Versión',
    requestId: 'Request ID',
    copyRequestId: 'Copiar Request ID',
    copiedRequestId: 'Request ID copiado',
    checkedAt: 'Última verificación',
    operational: 'Operativa',
    unavailable: 'No disponible',
    dbReady: 'Conectada (Esquema listo)',
    dbPendingMigration: 'Conectada (Pendiente de migración)',
    dbPendingBinding: 'Pendiente de enlace',
    dbDisconnected: 'Sin conexión',
    loading: 'Consultando el estado del servicio…',
    errorTitle: 'No fue posible contactar la API',
    errorHint: 'Revisa tu conexión e intenta nuevamente.',
    overallOk: 'Todos los sistemas críticos operativos',
    overallDegraded: 'Servicio operativo con componentes pendientes',
    overallDown: 'Servicio no disponible',
  },
  footer: {
    environment: 'Plataforma White-Label de Evaluación 360°',
  },
} as const;

export type Dictionary = typeof es;
