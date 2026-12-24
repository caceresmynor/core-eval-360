/**
 * Spanish UI strings. All user-facing text lives here so a future i18n layer
 * can swap dictionaries without touching components.
 */
export const es = {
  app: {
    productName: 'Evaluación 360°',
    tagline: 'Plataforma de evaluaciones de desempeño',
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
    environment: 'Entorno de validación',
  },
} as const;

export type Dictionary = typeof es;
