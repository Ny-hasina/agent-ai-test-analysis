export type ValidationClass = 'validated' | 'excluded' | 'ambiguous';

export type HumanClarification = 'pending' | 'include' | 'exclude';

export type TestPriority = 'Haute' | 'Moyenne' | 'Basse';

export type HumanConditionStatus = 'Proposée (IA)' | 'Validée' | 'À revoir';

export interface RequirementRow {
  rowIndex: number;
  id: string;
  description: string;
  rawValidationStatus: string;
  rawHumanValidation: string;
  reformulation: string;
  priority: string;
  additionalInfo: Record<string, string>;
  autoClassification: ValidationClass;
  clarificationReason: string;
  humanDecision: HumanClarification;
}

export interface ColumnMapping {
  idCol: string | null;
  descriptionCol: string | null;
  statusCol: string | null;
  humanStatusCol: string | null;
  reformulationCol: string | null;
  priorityCol: string | null;
}

export interface ParsedWorkbookResult {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rawRows: Record<string, unknown>[];
  mapping: ColumnMapping;
  requirements: RequirementRow[];
}

export interface AiSnapshot {
  descriptionCondition: string;
  justification: string;
  risqueIdentifie: string;
  priorite: TestPriority;
  justificationPriorite: string;
}

export interface TestCondition {
  uid: string;
  idCondition: string;
  idExigence: string;
  exigencesSourceIds: string[];
  descriptionExigenceSource: string;
  descriptionCondition: string;
  justification: string;
  risqueIdentifie: string;
  priorite: TestPriority;
  justificationPriorite: string;
  categorieIstqb: string;
  attentionRequise: boolean;
  noteAttention: string;
  origine: 'IA' | 'Modifiée par humain';
  statutValidationHumaine: HumanConditionStatus;
  aiSnapshot: AiSnapshot;
  commentaireHumain: string;
}

export interface ExigenceSansCondition {
  idExigence: string;
  raison: string;
}

export interface AmbiguiteOuManque {
  idExigence: string;
  observation: string;
}

export interface AnalysisSynthesis {
  nombreExigencesAnalysees: number;
  nombreConditionsIdentifiees: number;
  repartitionPriorites: {
    haute: number;
    moyenne: number;
    basse: number;
  };
  exigencesSansCondition: ExigenceSansCondition[];
  ambiguitesOuManques: AmbiguiteOuManque[];
}

export interface AnalyzeBatchRequirementInput {
  id: string;
  description: string;
  reformulation?: string;
  priority?: string;
  additionalInfo?: Record<string, string>;
}

export interface AnalyzeBatchResponse {
  conditions: Array<{
    exigencesSourceIds: string[];
    descriptionCondition: string;
    justification: string;
    risqueIdentifie: string;
    priorite: TestPriority;
    justificationPriorite: string;
    categorieIstqb: string;
    attentionRequise: boolean;
    noteAttention: string;
  }>;
  exigencesSansCondition: ExigenceSansCondition[];
  ambiguitesOuManques: AmbiguiteOuManque[];
}
