import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  AnalysisSynthesis,
  RequirementRow,
  TestCondition,
  TestPriority,
} from '../types/a1';
import type { AnalysisProgress } from '../utils/analysisService';

interface AnalysisWorkspaceProps {
  hasWorkbook: boolean;
  includedRequirements: RequirementRow[];
  conditions: TestCondition[];
  synthesis: AnalysisSynthesis | null;
  isAnalyzing: boolean;
  progress: AnalysisProgress | null;
  analysisError: string | null;
  onRunAnalysis: () => void;
  onGoToImport: () => void;
  onGoToValidation: () => void;
}

type PriorityFilter = 'all' | TestPriority;

export const AnalysisWorkspace: React.FC<AnalysisWorkspaceProps> = ({
  hasWorkbook,
  includedRequirements,
  conditions,
  synthesis,
  isAnalyzing,
  progress,
  analysisError,
  onRunAnalysis,
  onGoToImport,
  onGoToValidation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [onlyAttention, setOnlyAttention] = useState(false);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);

  const filteredConditions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conditions.filter((c) => {
      if (priorityFilter !== 'all' && c.priorite !== priorityFilter) return false;
      if (onlyAttention && !c.attentionRequise) return false;
      if (!q) return true;
      return (
        c.idCondition.toLowerCase().includes(q) ||
        c.idExigence.toLowerCase().includes(q) ||
        c.descriptionCondition.toLowerCase().includes(q) ||
        c.justification.toLowerCase().includes(q)
      );
    });
  }, [conditions, priorityFilter, onlyAttention, searchQuery]);

  if (!hasWorkbook) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900">
          Aucune exigence importée pour le moment
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
          Importez d’abord un fichier Excel contenant les exigences validées par l’Agent Qualité
          IREB afin de lancer l’analyse ISTQB.
        </p>
        <button
          type="button"
          onClick={onGoToImport}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          Aller à l’importation
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Analyse des exigences & conditions de test (ISTQB)
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            L’Agent A1 déduit les conditions de test vérifiables, évalue les risques documentés et
            propose une priorisation traçable sans modifier les exigences d’origine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={isAnalyzing || includedRequirements.length === 0}
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyse en cours...
              </>
            ) : conditions.length > 0 ? (
              <>
                <RefreshCw className="w-4 h-4" />
                Relancer l’analyse
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Analyser les exigences
              </>
            )}
          </button>

          {conditions.length > 0 && !isAnalyzing && (
            <button
              type="button"
              onClick={onGoToValidation}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Valider & exporter</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {analysisError && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Échec de l’analyse Gemini</p>
              <p className="text-red-800 mt-0.5">{analysisError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="px-3 py-1.5 text-xs font-medium text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {isAnalyzing && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2.5 font-medium text-slate-900">
              <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
              <span>Analyse ISTQB en cours via Google Gemini...</span>
            </div>
            {progress && (
              <span className="text-xs text-slate-500 tabular-nums">
                Lot {progress.completedBatches} / {progress.totalBatches} ·{' '}
                {progress.processedRequirements} / {progress.totalRequirements} exigences
              </span>
            )}
          </div>

          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{
                width: progress
                  ? `${Math.max(12, Math.round((progress.processedRequirements / progress.totalRequirements) * 100))}%`
                  : '18%',
              }}
            />
          </div>

          {/* Matching skeleton table rows */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-11 px-4 flex items-center gap-4 animate-pulse">
                <div className="h-3.5 w-16 bg-slate-200 rounded" />
                <div className="h-3.5 w-24 bg-slate-200 rounded" />
                <div className="h-3.5 flex-1 bg-slate-100 rounded" />
                <div className="h-3.5 w-20 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        </div>
      )}

      {!isAnalyzing && !synthesis && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Prêt pour l’analyse de {includedRequirements.length} exigence(s) validée(s)
            </h2>
            <p className="text-sm text-slate-600">
              Cliquez sur « Analyser les exigences » pour générer les conditions de test et la
              synthèse de couverture.
            </p>
          </div>
          <button
            type="button"
            disabled={includedRequirements.length === 0}
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Lancer l’analyse maintenant
          </button>
        </div>
      )}

      {!isAnalyzing && synthesis && (
        <div className="space-y-6">
          {/* Synthèse */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Synthèse de l’analyse A1
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                Périmètre : {synthesis.nombreExigencesAnalysees} exigence(s) validée(s)
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/60">
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Exigences analysées</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {synthesis.nombreExigencesAnalysees}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Conditions de test identifiées</p>
                <p className="text-xl font-semibold text-blue-700 tabular-nums mt-0.5">
                  {conditions.length}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Répartition par priorité</p>
                <div className="flex items-center gap-3 text-sm font-medium mt-1 tabular-nums">
                  <span className="text-red-700">H : {synthesis.repartitionPriorites.haute}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-amber-700">
                    M : {synthesis.repartitionPriorites.moyenne}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600">B : {synthesis.repartitionPriorites.basse}</span>
                </div>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Alertes & manques détectés</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {synthesis.exigencesSansCondition.length + synthesis.ambiguitesOuManques.length}
                </p>
              </div>
            </div>

            {(synthesis.exigencesSansCondition.length > 0 ||
              synthesis.ambiguitesOuManques.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                {synthesis.exigencesSansCondition.length > 0 && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Exigences sans condition de test identifiable (
                      {synthesis.exigencesSansCondition.length})
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-600">
                      {synthesis.exigencesSansCondition.map((item, i) => (
                        <li key={`${item.idExigence}-${i}`}>
                          <span className="font-mono font-medium text-slate-900">
                            {item.idExigence}
                          </span>{' '}
                          — {item.raison}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {synthesis.ambiguitesOuManques.length > 0 && (
                  <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-lg space-y-2">
                    <p className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                      Ambiguïtés ou informations manquantes ({synthesis.ambiguitesOuManques.length})
                    </p>
                    <ul className="space-y-1.5 text-xs text-amber-900">
                      {synthesis.ambiguitesOuManques.map((item, i) => (
                        <li key={`${item.idExigence}-${i}`}>
                          <span className="font-mono font-medium text-amber-950">
                            {item.idExigence}
                          </span>{' '}
                          — {item.observation}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Tableau structuré des conditions de test */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['all', 'Haute', 'Moyenne', 'Basse'] as const).map((prio) => (
                    <button
                      key={prio}
                      type="button"
                      onClick={() => setPriorityFilter(prio)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        priorityFilter === prio
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {prio === 'all' ? 'Toutes priorités' : prio}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyAttention((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyAttention
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Attention requise uniquement
                </button>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer par ID, condition ou justification..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4 w-28">ID condition</th>
                    <th className="py-2.5 px-4 w-36">ID exigence</th>
                    <th className="py-2.5 px-4">Description de la condition de test</th>
                    <th className="py-2.5 px-4">Justification</th>
                    <th className="py-2.5 px-4 w-28">Priorité</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredConditions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                        Aucune condition de test ne correspond aux filtres actifs.
                      </td>
                    </tr>
                  ) : (
                    filteredConditions.map((cond) => {
                      const isExpanded = expandedUid === cond.uid;
                      return (
                        <React.Fragment key={cond.uid}>
                          <tr
                            onClick={() => setExpandedUid(isExpanded ? null : cond.uid)}
                            className={`align-top cursor-pointer transition-colors ${
                              isExpanded ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {cond.idCondition}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-blue-800 whitespace-nowrap">
                              {cond.idExigence}
                            </td>
                            <td className="py-3 px-4 text-slate-900 leading-relaxed">
                              <p>{cond.descriptionCondition}</p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                                <span>{cond.categorieIstqb}</span>
                                <span aria-hidden="true">·</span>
                                <span>{cond.origine}</span>
                                {cond.attentionRequise && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                      <AlertTriangle className="w-3 h-3" />
                                      Attention requise
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-700 leading-relaxed">
                              <p>{cond.justification}</p>
                              <p className="text-xs text-slate-500 mt-1">
                                <span className="font-medium text-slate-600">Risque :</span>{' '}
                                {cond.risqueIdentifie}
                              </p>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                              <span
                                className={
                                  cond.priorite === 'Haute'
                                    ? 'text-red-700'
                                    : cond.priorite === 'Moyenne'
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                }
                              >
                                {cond.priorite}
                              </span>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={5} className="px-6 py-4 border-t border-slate-200">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                                  <div className="space-y-1">
                                    <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                                      <Info className="w-3.5 h-3.5 text-slate-500" />
                                      Texte original de l’exigence source ({cond.idExigence})
                                    </p>
                                    <p className="text-slate-700 leading-relaxed whitespace-pre-wrap bg-white border border-slate-200 rounded-lg p-3">
                                      {cond.descriptionExigenceSource}
                                    </p>
                                  </div>
                                  <div className="space-y-2">
                                    <div>
                                      <p className="font-semibold text-slate-700">
                                        Justification de la priorité ({cond.priorite})
                                      </p>
                                      <p className="text-slate-600 mt-0.5">
                                        {cond.justificationPriorite}
                                      </p>
                                    </div>
                                    {cond.noteAttention && (
                                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                                        <span className="font-semibold">Note d’attention : </span>
                                        {cond.noteAttention}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
