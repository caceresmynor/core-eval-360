import type { QuestionType } from '../../shared/types';

export type StandardCompetencyKey = 'leadership' | 'communication' | 'results' | 'strategy' | 'adaptability';

export interface StandardCompetencySpec {
  readonly key: StandardCompetencyKey;
  readonly name: string;
  readonly description: string;
  readonly displayOrder: number;
}

export interface StandardQuestionSpec {
  readonly key: string;
  readonly competencyKey: StandardCompetencyKey;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly isRequired: boolean;
  readonly displayOrder: number;
}

/**
 * Standard 360° executive questionnaire template:
 * 5 competencies + 10 quantitative questions (1-7) + 2 open qualitative questions.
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

export const STANDARD_QUESTIONS: readonly StandardQuestionSpec[] = [
  {
    key: 'q_lead_1',
    competencyKey: 'leadership',
    prompt: 'Promueve la colaboración entre áreas y apoya al equipo para superar obstáculos.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 1,
  },
  {
    key: 'q_lead_2',
    competencyKey: 'leadership',
    prompt: 'Delega responsabilidades con claridad y reconoce los logros de sus colegas.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 2,
  },
  {
    key: 'q_comm_1',
    competencyKey: 'communication',
    prompt: 'Comunica expectativas, avances y riesgos de forma clara y oportuna.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 3,
  },
  {
    key: 'q_comm_2',
    competencyKey: 'communication',
    prompt: 'Escucha activamente distintos puntos de vista y facilita acuerdos constructivos.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 4,
  },
  {
    key: 'q_res_1',
    competencyKey: 'results',
    prompt: 'Cumple consistentemente sus compromisos con altos estándares de calidad.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 5,
  },
  {
    key: 'q_res_2',
    competencyKey: 'results',
    prompt: 'Toma iniciativa para resolver cuellos de botella y asegurar resultados medibles.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 6,
  },
  {
    key: 'q_str_1',
    competencyKey: 'strategy',
    prompt: 'Prioriza iniciativas considerando el impacto de mediano y largo plazo.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 7,
  },
  {
    key: 'q_str_2',
    competencyKey: 'strategy',
    prompt: 'Analiza datos y riesgos antes de proponer decisiones clave para el negocio.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 8,
  },
  {
    key: 'q_adap_1',
    competencyKey: 'adaptability',
    prompt: 'Se adapta con serenidad y enfoque positivo ante cambios de prioridades.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 9,
  },
  {
    key: 'q_adap_2',
    competencyKey: 'adaptability',
    prompt: 'Comparte conocimiento abiertamente y fortalece la confianza dentro del equipo.',
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 10,
  },
  {
    key: 'q_open_1',
    competencyKey: 'communication',
    prompt: '¿Qué fortalezas destacarías en su desempeño diario y forma de colaborar?',
    type: 'OPEN',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 11,
  },
  {
    key: 'q_open_2',
    competencyKey: 'adaptability',
    prompt: '¿Qué acciones concretas recomendarías para potenciar su impacto en el próximo ciclo?',
    type: 'OPEN',
    scaleMin: 1,
    scaleMax: 7,
    isRequired: true,
    displayOrder: 12,
  },
];
