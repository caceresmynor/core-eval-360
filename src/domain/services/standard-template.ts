import type { QuestionType } from '../../shared/types';

export type StandardCompetencyKey = 'leadership' | 'communication' | 'results' | 'strategy' | 'adaptability';

export interface StandardCompetencySpec {
  readonly key: StandardCompetencyKey;
  readonly name: string;
  readonly description: string;
  readonly displayOrder: number;
}

export interface StandardBehaviorSpec {
  readonly key: string;
  readonly competencyKey: StandardCompetencyKey;
  readonly name: string;
  readonly description: string;
  readonly sortOrder: number;
}

export interface StandardQuestionSpec {
  readonly key: string;
  readonly competencyKey: StandardCompetencyKey;
  readonly behaviorKey: string | null;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore: number | null;
  readonly isRequired: boolean;
  readonly displayOrder: number;
}

/**
 * Standard 360° executive questionnaire template (3 levels):
 * 5 competencies + 10 observable behaviors (2 per competency)
 * + 10 quantitative questions (scale 1–7, targetScore = 6) + 2 open qualitative questions.
 */
export const STANDARD_COMPETENCIES: readonly StandardCompetencySpec[] = [
  {
    key: 'leadership',
    name: 'Liderazgo Colaborativo',
    description: 'Fomenta la colaboración, el desarrollo del equipo y el logro de metas compartidas.',
    displayOrder: 1,
  },
  {
    key: 'communication',
    name: 'Comunicación Efectiva',
    description:
      'Transmite ideas con claridad, practica escucha activa y entrega retroalimentación constructiva.',
    displayOrder: 2,
  },
  {
    key: 'results',
    name: 'Orientación a Resultados',
    description: 'Mantiene foco en objetivos de alto impacto, calidad de entrega y cumplimiento de plazos.',
    displayOrder: 3,
  },
  {
    key: 'strategy',
    name: 'Pensamiento Estratégico',
    description:
      'Anticipa escenarios, conecta decisiones diarias con la visión de negocio y prioriza con criterio.',
    displayOrder: 4,
  },
  {
    key: 'adaptability',
    name: 'Adaptabilidad y Trabajo en Equipo',
    description: 'Responde con agilidad ante el cambio y construye relaciones de confianza interfuncionales.',
    displayOrder: 5,
  },
];

export const STANDARD_BEHAVIORS: readonly StandardBehaviorSpec[] = [
  {
    key: 'b_lead_1',
    competencyKey: 'leadership',
    name: 'Colaboración transversal y respaldo al equipo',
    description: 'Conecta áreas y remueve bloqueos para alcanzar metas comunes.',
    sortOrder: 1,
  },
  {
    key: 'b_lead_2',
    competencyKey: 'leadership',
    name: 'Delegación clara y reconocimiento',
    description: 'Empodera con expectativas nítidas y visibiliza los aportes del equipo.',
    sortOrder: 2,
  },
  {
    key: 'b_comm_1',
    competencyKey: 'communication',
    name: 'Claridad y oportunidad en la comunicación',
    description: 'Informa prioridades, avances y riesgos con transparencia oportuna.',
    sortOrder: 1,
  },
  {
    key: 'b_comm_2',
    competencyKey: 'communication',
    name: 'Escucha activa y construcción de acuerdos',
    description: 'Integra distintas perspectivas para lograr consensos accionables.',
    sortOrder: 2,
  },
  {
    key: 'b_res_1',
    competencyKey: 'results',
    name: 'Cumplimiento con estándares de calidad',
    description: 'Entrega compromisos en tiempo y forma con consistencia.',
    sortOrder: 1,
  },
  {
    key: 'b_res_2',
    competencyKey: 'results',
    name: 'Resolución proactiva de cuellos de botella',
    description: 'Toma iniciativa frente a obstáculos para asegurar resultados medibles.',
    sortOrder: 2,
  },
  {
    key: 'b_str_1',
    competencyKey: 'strategy',
    name: 'Priorización con visión de largo plazo',
    description: 'Evalúa el impacto sostenible antes de asignar esfuerzos.',
    sortOrder: 1,
  },
  {
    key: 'b_str_2',
    competencyKey: 'strategy',
    name: 'Toma de decisiones basada en datos y riesgos',
    description: 'Sustenta propuestas clave con evidencia objetiva y análisis de escenarios.',
    sortOrder: 2,
  },
  {
    key: 'b_adap_1',
    competencyKey: 'adaptability',
    name: 'Agilidad y serenidad ante el cambio',
    description: 'Mantiene enfoque constructivo cuando evolucionan prioridades.',
    sortOrder: 1,
  },
  {
    key: 'b_adap_2',
    competencyKey: 'adaptability',
    name: 'Transferencia de conocimiento y confianza',
    description: 'Comparte aprendizajes abiertamente para fortalecer al equipo.',
    sortOrder: 2,
  },
];

export const STANDARD_QUESTIONS: readonly StandardQuestionSpec[] = [
  {
    key: 'q_lead_1',
    competencyKey: 'leadership',
    behaviorKey: 'b_lead_1',
    prompt: 'Promueve la colaboración entre áreas y apoya al equipo para superar obstáculos.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 1,
  },
  {
    key: 'q_lead_2',
    competencyKey: 'leadership',
    behaviorKey: 'b_lead_2',
    prompt: 'Delega responsabilidades con claridad y reconoce los logros de sus colegas.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 2,
  },
  {
    key: 'q_comm_1',
    competencyKey: 'communication',
    behaviorKey: 'b_comm_1',
    prompt: 'Comunica expectativas, avances y riesgos de forma clara y oportuna.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 3,
  },
  {
    key: 'q_comm_2',
    competencyKey: 'communication',
    behaviorKey: 'b_comm_2',
    prompt: 'Escucha activamente distintos puntos de vista y facilita acuerdos constructivos.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 4,
  },
  {
    key: 'q_res_1',
    competencyKey: 'results',
    behaviorKey: 'b_res_1',
    prompt: 'Cumple consistentemente sus compromisos con altos estándares de calidad.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 5,
  },
  {
    key: 'q_res_2',
    competencyKey: 'results',
    behaviorKey: 'b_res_2',
    prompt: 'Toma iniciativa para resolver cuellos de botella y asegurar resultados medibles.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 6,
  },
  {
    key: 'q_str_1',
    competencyKey: 'strategy',
    behaviorKey: 'b_str_1',
    prompt: 'Prioriza iniciativas considerando el impacto de mediano y largo plazo.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 7,
  },
  {
    key: 'q_str_2',
    competencyKey: 'strategy',
    behaviorKey: 'b_str_2',
    prompt: 'Analiza datos y riesgos antes de proponer decisiones clave para el negocio.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 8,
  },
  {
    key: 'q_adap_1',
    competencyKey: 'adaptability',
    behaviorKey: 'b_adap_1',
    prompt: 'Se adapta con serenidad y enfoque positivo ante cambios de prioridades.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 9,
  },
  {
    key: 'q_adap_2',
    competencyKey: 'adaptability',
    behaviorKey: 'b_adap_2',
    prompt: 'Comparte conocimiento abiertamente y fortalece la confianza dentro del equipo.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: 6,
    isRequired: true,
    displayOrder: 10,
  },
  {
    key: 'q_open_1',
    competencyKey: 'communication',
    behaviorKey: null,
    prompt: '¿Qué fortalezas destacarías en su desempeño diario y forma de colaborar?',
    type: 'OPEN',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: null,
    isRequired: true,
    displayOrder: 11,
  },
  {
    key: 'q_open_2',
    competencyKey: 'adaptability',
    behaviorKey: null,
    prompt: '¿Qué acciones concretas recomendarías para potenciar su impacto en el próximo ciclo?',
    type: 'OPEN',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: null,
    isRequired: true,
    displayOrder: 12,
  },
];
