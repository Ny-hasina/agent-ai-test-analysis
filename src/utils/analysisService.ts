import type {
  AmbiguiteOuManque,
  AnalysisSynthesis,
  AnalyzeBatchRequirementInput,
  AnalyzeBatchResponse,
  ExigenceSansCondition,
  RequirementRow,
  TestCondition,
} from '../types/a1';

const BATCH_SIZE = 10;

export interface AnalysisProgress {
  completedBatches: number;
  totalBatches: number;
  processedRequirements: number;
  totalRequirements: number;
}

export async function runAgentA1Analysis(
  includedRequirements: RequirementRow[],
  onProgress?: (progress: AnalysisProgress) => void
): Promise<{
  conditions: TestCondition[];
  synthesis: AnalysisSynthesis;
}> {
  if (includedRequirements.length === 0) {
    throw new Error('Aucune exigence validée à analyser.');
  }

  const reqMap = new Map<string, RequirementRow>();
  includedRequirements.forEach((r) => {
    reqMap.set(r.id, r);
  });

  const batches: RequirementRow[][] = [];
  for (let i = 0; i < includedRequirements.length; i += BATCH_SIZE) {
    batches.push(includedRequirements.slice(i, i + BATCH_SIZE));
  }

  const allConditions: TestCondition[] = [];
  const allSansCondition: ExigenceSansCondition[] = [];
  const allAmbiguites: AmbiguiteOuManque[] = [];

  let conditionCounter = 1;

  for (let bIdx = 0; bIdx < batches.length; bIdx++) {
    const batch = batches[bIdx];
    const payload: AnalyzeBatchRequirementInput[] = batch.map((r) => ({
      id: r.id,
      description: r.description,
      reformulation: r.reformulation || undefined,
      priority: r.priority || undefined,
      additionalInfo: Object.keys(r.additionalInfo).length > 0 ? r.additionalInfo : undefined,
    }));

    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requirements: payload }),
    });

    const data = (await response.json().catch(() => ({}))) as Partial<AnalyzeBatchResponse> & {
      error?: string;
    };

    if (!response.ok) {
      throw new Error(
        data.error || `Erreur serveur lors de l’analyse (HTTP ${response.status}).`
      );
    }

    const batchConditions = Array.isArray(data.conditions) ? data.conditions : [];
    for (const rawCond of batchConditions) {
      const sourceIds = rawCond.exigencesSourceIds;
      const sourceDescriptions = sourceIds
        .map((id) => {
          const found = reqMap.get(id);
          if (!found) return '';
          return sourceIds.length > 1 ? `[${found.id}] ${found.description}` : found.description;
        })
        .filter(Boolean)
        .join('\n');

      const formattedId = `CT-${String(conditionCounter).padStart(3, '0')}`;
      conditionCounter++;

      const snapshot = {
        descriptionCondition: rawCond.descriptionCondition,
        justification: rawCond.justification,
        risqueIdentifie: rawCond.risqueIdentifie,
        priorite: rawCond.priorite,
        justificationPriorite: rawCond.justificationPriorite,
      };

      allConditions.push({
        uid: `${formattedId}-${crypto.randomUUID().slice(0, 8)}`,
        idCondition: formattedId,
        idExigence: sourceIds.join(', '),
        exigencesSourceIds: sourceIds,
        descriptionExigenceSource: sourceDescriptions,
        descriptionCondition: rawCond.descriptionCondition,
        justification: rawCond.justification,
        risqueIdentifie: rawCond.risqueIdentifie,
        priorite: rawCond.priorite,
        justificationPriorite: rawCond.justificationPriorite,
        categorieIstqb: rawCond.categorieIstqb,
        attentionRequise: rawCond.attentionRequise,
        noteAttention: rawCond.noteAttention,
        origine: 'IA',
        statutValidationHumaine: 'Proposée (IA)',
        aiSnapshot: snapshot,
        commentaireHumain: '',
      });
    }

    if (Array.isArray(data.exigencesSansCondition)) {
      allSansCondition.push(...data.exigencesSansCondition);
    }
    if (Array.isArray(data.ambiguitesOuManques)) {
      allAmbiguites.push(...data.ambiguitesOuManques);
    }

    onProgress?.({
      completedBatches: bIdx + 1,
      totalBatches: batches.length,
      processedRequirements: Math.min((bIdx + 1) * BATCH_SIZE, includedRequirements.length),
      totalRequirements: includedRequirements.length,
    });
  }

  // Verify deterministically if any requirement ended up with 0 conditions and wasn't reported
  const coveredIds = new Set<string>();
  allConditions.forEach((c) => c.exigencesSourceIds.forEach((id) => coveredIds.add(id)));
  const reportedMissingIds = new Set(allSansCondition.map((e) => e.idExigence));

  includedRequirements.forEach((req) => {
    if (!coveredIds.has(req.id) && !reportedMissingIds.has(req.id)) {
      allSansCondition.push({
        idExigence: req.id,
        raison: 'Aucune condition de test vérifiable n’a été générée pour cette exigence.',
      });
    }
  });

  const synthesis = computeSynthesis(
    includedRequirements.length,
    allConditions,
    allSansCondition,
    allAmbiguites
  );

  return {
    conditions: allConditions,
    synthesis,
  };
}

export function computeSynthesis(
  nombreExigencesAnalysees: number,
  conditions: TestCondition[],
  exigencesSansCondition: ExigenceSansCondition[],
  ambiguitesOuManques: AmbiguiteOuManque[]
): AnalysisSynthesis {
  return {
    nombreExigencesAnalysees,
    nombreConditionsIdentifiees: conditions.length,
    repartitionPriorites: {
      haute: conditions.filter((c) => c.priorite === 'Haute').length,
      moyenne: conditions.filter((c) => c.priorite === 'Moyenne').length,
      basse: conditions.filter((c) => c.priorite === 'Basse').length,
    },
    exigencesSansCondition,
    ambiguitesOuManques,
  };
}
