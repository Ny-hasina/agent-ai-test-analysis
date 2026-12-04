import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Menu,
  Sparkles,
  X,
} from 'lucide-react';
import { ImportWorkspace } from './components/ImportWorkspace';
import { AnalysisWorkspace } from './components/AnalysisWorkspace';
import { ValidationExportWorkspace } from './components/ValidationExportWorkspace';
import type {
  AnalysisSynthesis,
  ColumnMapping,
  HumanClarification,
  ParsedWorkbookResult,
  TestCondition,
} from './types/a1';
import {
  buildRequirementsFromRaw,
  exportConditionsToExcel,
  parseExcelBuffer,
} from './utils/excelService';
import { computeSynthesis, runAgentA1Analysis } from './utils/analysisService';
import type { AnalysisProgress } from './utils/analysisService';

type WorkspaceTab = 'import' | 'analysis' | 'validation';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('import');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [workbookBuffer, setWorkbookBuffer] = useState<ArrayBuffer | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbookResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [conditions, setConditions] = useState<TestCondition[]>([]);
  const [deletedConditions, setDeletedConditions] = useState<TestCondition[]>([]);
  const [rawSansCondition, setRawSansCondition] = useState<
    AnalysisSynthesis['exigencesSansCondition']
  >([]);
  const [rawAmbiguites, setRawAmbiguites] = useState<AnalysisSynthesis['ambiguitesOuManques']>([]);
  const [analyzedReqCount, setAnalyzedReqCount] = useState(0);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const includedRequirements = useMemo(() => {
    if (!workbook) return [];
    return workbook.requirements.filter((r) => r.humanDecision === 'include');
  }, [workbook]);

  const pendingClarificationsCount = useMemo(() => {
    if (!workbook) return 0;
    return workbook.requirements.filter((r) => r.humanDecision === 'pending').length;
  }, [workbook]);

  const synthesis: AnalysisSynthesis | null = useMemo(() => {
    if (analyzedReqCount === 0 && conditions.length === 0) {
      return null;
    }
    return computeSynthesis(analyzedReqCount, conditions, rawSansCondition, rawAmbiguites);
  }, [analyzedReqCount, conditions, rawSansCondition, rawAmbiguites]);

  const validatedCount = useMemo(
    () => conditions.filter((c) => c.statutValidationHumaine === 'Validée').length,
    [conditions]
  );

  const handleWorkbookLoaded = (parsed: ParsedWorkbookResult, buffer: ArrayBuffer) => {
    setWorkbookBuffer(buffer);
    setWorkbook(parsed);
    setConditions([]);
    setDeletedConditions([]);
    setRawSansCondition([]);
    setRawAmbiguites([]);
    setAnalyzedReqCount(0);
    setAnalysisError(null);
  };

  const handleUpdateMapping = (nextMapping: ColumnMapping) => {
    if (!workbook) return;
    const nextRequirements = buildRequirementsFromRaw(
      workbook.rawRows,
      workbook.headers,
      nextMapping
    );
    setWorkbook({
      ...workbook,
      mapping: nextMapping,
      requirements: nextRequirements,
    });
  };

  const handleSelectSheet = (sheetName: string) => {
    if (!workbookBuffer || !workbook) return;
    try {
      const parsed = parseExcelBuffer(workbookBuffer, workbook.fileName, sheetName);
      setWorkbook(parsed);
      setImportError(null);
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : 'Erreur lors du changement de feuille Excel.'
      );
    }
  };

  const handleClarifyRow = (rowIndex: number, decision: HumanClarification) => {
    if (!workbook) return;
    setWorkbook({
      ...workbook,
      requirements: workbook.requirements.map((r) =>
        r.rowIndex === rowIndex ? { ...r, humanDecision: decision } : r
      ),
    });
  };

  const handleClarifyAllPending = (decision: 'include' | 'exclude') => {
    if (!workbook) return;
    setWorkbook({
      ...workbook,
      requirements: workbook.requirements.map((r) =>
        r.humanDecision === 'pending' ? { ...r, humanDecision: decision } : r
      ),
    });
  };

  const handleLaunchAnalysis = async () => {
    if (includedRequirements.length === 0 || isAnalyzing) return;
    setActiveTab('analysis');
    setIsAnalyzing(true);
    setAnalysisError(null);
    setProgress({
      completedBatches: 0,
      totalBatches: Math.ceil(includedRequirements.length / 10),
      processedRequirements: 0,
      totalRequirements: includedRequirements.length,
    });

    try {
      const result = await runAgentA1Analysis(includedRequirements, (p) => setProgress(p));
      setConditions(result.conditions);
      setDeletedConditions([]);
      setRawSansCondition(result.synthesis.exigencesSansCondition);
      setRawAmbiguites(result.synthesis.ambiguitesOuManques);
      setAnalyzedReqCount(result.synthesis.nombreExigencesAnalysees);
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Une erreur inattendue est survenue pendant l’analyse Gemini.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateCondition = (
    uid: string,
    patch: Partial<
      Pick<
        TestCondition,
        | 'descriptionCondition'
        | 'justification'
        | 'risqueIdentifie'
        | 'priorite'
        | 'commentaireHumain'
        | 'statutValidationHumaine'
      >
    >
  ) => {
    setConditions((prev) =>
      prev.map((c) => {
        if (c.uid !== uid) return c;
        const next = { ...c, ...patch };
        const hasContentEdit =
          next.descriptionCondition !== c.aiSnapshot.descriptionCondition ||
          next.justification !== c.aiSnapshot.justification ||
          next.risqueIdentifie !== c.aiSnapshot.risqueIdentifie ||
          next.priorite !== c.aiSnapshot.priorite;

        return {
          ...next,
          origine: hasContentEdit ? 'Modifiée par humain' : 'IA',
        };
      })
    );
  };

  const handleRevertToAi = (uid: string) => {
    setConditions((prev) =>
      prev.map((c) => {
        if (c.uid !== uid) return c;
        return {
          ...c,
          descriptionCondition: c.aiSnapshot.descriptionCondition,
          justification: c.aiSnapshot.justification,
          risqueIdentifie: c.aiSnapshot.risqueIdentifie,
          priorite: c.aiSnapshot.priorite,
          justificationPriorite: c.aiSnapshot.justificationPriorite,
          origine: 'IA',
        };
      })
    );
  };

  const handleDeleteCondition = (uid: string) => {
    const target = conditions.find((c) => c.uid === uid);
    if (!target) return;
    setConditions((prev) => prev.filter((c) => c.uid !== uid));
    setDeletedConditions((prev) => [target, ...prev]);
  };

  const handleRestoreCondition = (uid: string) => {
    const target = deletedConditions.find((c) => c.uid === uid);
    if (!target) return;
    setDeletedConditions((prev) => prev.filter((c) => c.uid !== uid));
    setConditions((prev) => [...prev, target]);
  };

  const handleValidateAllProposed = () => {
    setConditions((prev) =>
      prev.map((c) =>
        c.statutValidationHumaine === 'Proposée (IA)'
          ? { ...c, statutValidationHumaine: 'Validée' }
          : c
      )
    );
  };

  const navItems: Array<{
    id: WorkspaceTab;
    index: string;
    label: string;
    subtitle: string;
    icon: typeof FileSpreadsheet;
  }> = [
    {
      id: 'import',
      index: '01.',
      label: 'Importation des exigences',
      subtitle: workbook
        ? `${includedRequirements.length} / ${workbook.requirements.length} retenues`
        : 'Fichier Excel IREB',
      icon: FileSpreadsheet,
    },
    {
      id: 'analysis',
      index: '02.',
      label: 'Analyse des exigences',
      subtitle: synthesis
        ? `${conditions.length} condition(s)`
        : isAnalyzing
          ? 'Analyse en cours...'
          : 'Déduction ISTQB',
      icon: Sparkles,
    },
    {
      id: 'validation',
      index: '03.',
      label: 'Validation et export',
      subtitle: synthesis ? `${validatedCount} / ${conditions.length} validées` : 'Revue & .xlsx A2',
      icon: ClipboardCheck,
    },
  ];

  const breadcrumbLabel =
    activeTab === 'import'
      ? '01. Importation des exigences'
      : activeTab === 'analysis'
        ? '02. Analyse des exigences'
        : '03. Validation et export';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile drawer backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar navigation (260px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[264px] bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Agent A1
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              aria-label="Fermer la navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Espaces de travail">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-3 cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 text-blue-900'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-snug truncate">
                      {item.index} {item.label}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>

          {workbook && (
            <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
              <p className="font-semibold text-slate-700">Classeur actif</p>
              <p className="text-slate-600 truncate" title={workbook.fileName}>
                {workbook.fileName}
              </p>
              <div className="text-slate-500 tabular-nums space-y-0.5">
                <p>Exigences retenues : {includedRequirements.length}</p>
                {pendingClarificationsCount > 0 && (
                  <p className="text-amber-700 font-medium">
                    Clarifications en attente : {pendingClarificationsCount}
                  </p>
                )}
                {synthesis && (
                  <p className="text-emerald-700 font-medium">
                    Conditions validées : {validatedCount} / {conditions.length}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
          <p className="font-medium text-slate-700 mb-1">Périmètre strict Agent A1</p>
          <p>
            Déduction de conditions de test ISTQB avec traçabilité IREB. Sans génération de cas
            de test ni modification des exigences sources.
          </p>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar contract */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Ouvrir la navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Analyste ISTQB
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab === 'import' && (
              <button
                type="button"
                disabled={
                  !workbook ||
                  !workbook.mapping.descriptionCol ||
                  includedRequirements.length === 0 ||
                  pendingClarificationsCount > 0 ||
                  isAnalyzing
                }
                onClick={() => void handleLaunchAnalysis()}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Analyser les exigences
              </button>
            )}
            {activeTab === 'analysis' && synthesis && !isAnalyzing && (
              <button
                type="button"
                onClick={() => setActiveTab('validation')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valider & exporter
              </button>
            )}
            {activeTab === 'validation' && synthesis && (
              <button
                type="button"
                disabled={validatedCount === 0}
                onClick={() =>
                  exportConditionsToExcel(
                    conditions,
                    synthesis,
                    workbook?.fileName || 'exigences.xlsx',
                    true
                  )
                }
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Exporter validées ({validatedCount})
              </button>
            )}
          </div>
        </header>

        {/* Main content viewport */}
        <main className="flex-1 p-5 lg:p-8">
          <div className="max-w-[1200px] mx-auto">
            {activeTab === 'import' && (
              <ImportWorkspace
                workbook={workbook}
                importError={importError}
                onWorkbookLoaded={handleWorkbookLoaded}
                onImportError={setImportError}
                onUpdateMapping={handleUpdateMapping}
                onSelectSheet={handleSelectSheet}
                onClarifyRow={handleClarifyRow}
                onClarifyAllPending={handleClarifyAllPending}
                onLaunchAnalysis={() => void handleLaunchAnalysis()}
                isAnalyzing={isAnalyzing}
              />
            )}

            {activeTab === 'analysis' && (
              <AnalysisWorkspace
                hasWorkbook={Boolean(workbook)}
                includedRequirements={includedRequirements}
                conditions={conditions}
                synthesis={synthesis}
                isAnalyzing={isAnalyzing}
                progress={progress}
                analysisError={analysisError}
                onRunAnalysis={() => void handleLaunchAnalysis()}
                onGoToImport={() => setActiveTab('import')}
                onGoToValidation={() => setActiveTab('validation')}
              />
            )}

            {activeTab === 'validation' && (
              <ValidationExportWorkspace
                sourceFileName={workbook?.fileName || 'exigences.xlsx'}
                conditions={conditions}
                deletedConditions={deletedConditions}
                synthesis={synthesis}
                onUpdateCondition={handleUpdateCondition}
                onRevertToAi={handleRevertToAi}
                onDeleteCondition={handleDeleteCondition}
                onRestoreCondition={handleRestoreCondition}
                onValidateAllProposed={handleValidateAllProposed}
                onGoToAnalysis={() => setActiveTab('analysis')}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
