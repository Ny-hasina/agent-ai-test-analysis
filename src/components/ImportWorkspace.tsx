import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  Filter,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type {
  ColumnMapping,
  HumanClarification,
  ParsedWorkbookResult,
  RequirementRow,
} from '../types/a1';
import {
  buildRequirementsFromRaw,
  buildSampleWorkbookBuffer,
  downloadSampleExcelFile,
  parseExcelBuffer,
} from '../utils/excelService';

interface ImportWorkspaceProps {
  workbook: ParsedWorkbookResult | null;
  importError: string | null;
  onWorkbookLoaded: (wb: ParsedWorkbookResult, buffer: ArrayBuffer) => void;
  onImportError: (err: string | null) => void;
  onUpdateMapping: (mapping: ColumnMapping) => void;
  onSelectSheet: (sheetName: string) => void;
  onClarifyRow: (rowIndex: number, decision: HumanClarification) => void;
  onClarifyAllPending: (decision: 'include' | 'exclude') => void;
  onLaunchAnalysis: () => void;
  isAnalyzing: boolean;
}

type ImportFilter = 'all' | 'included' | 'excluded' | 'pending';

export const ImportWorkspace: React.FC<ImportWorkspaceProps> = ({
  workbook,
  importError,
  onWorkbookLoaded,
  onImportError,
  onUpdateMapping,
  onSelectSheet,
  onClarifyRow,
  onClarifyAllPending,
  onLaunchAnalysis,
  isAnalyzing,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ImportFilter>('all');
  const [showMapping, setShowMapping] = useState(false);

  const handleFile = async (file: File) => {
    onImportError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      onImportError(
        'Format de fichier non pris en charge. Veuillez importer un fichier Excel (.xlsx ou .xls).'
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelBuffer(buffer, file.name);
      onWorkbookLoaded(parsed, buffer);
      setStatusFilter('all');
      setSearchQuery('');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible de lire ce fichier Excel. Vérifiez que le classeur n’est pas corrompu.';
      onImportError(msg);
    }
  };

  const handleLoadSample = () => {
    onImportError(null);
    try {
      const buffer = buildSampleWorkbookBuffer();
      const parsed = parseExcelBuffer(buffer, 'exemple_exigences_ireb.xlsx');
      onWorkbookLoaded(parsed, buffer);
      setStatusFilter('all');
      setSearchQuery('');
    } catch (err: unknown) {
      onImportError(
        err instanceof Error ? err.message : 'Erreur lors du chargement du jeu d’exemple.'
      );
    }
  };

  const stats = useMemo(() => {
    if (!workbook) {
      return { total: 0, included: 0, excluded: 0, pending: 0 };
    }
    const reqs = workbook.requirements;
    return {
      total: reqs.length,
      included: reqs.filter((r) => r.humanDecision === 'include').length,
      excluded: reqs.filter((r) => r.humanDecision === 'exclude').length,
      pending: reqs.filter((r) => r.humanDecision === 'pending').length,
    };
  }, [workbook]);

  const filteredRequirements = useMemo(() => {
    if (!workbook) return [];
    const q = searchQuery.trim().toLowerCase();
    return workbook.requirements.filter((r) => {
      if (statusFilter === 'included' && r.humanDecision !== 'include') return false;
      if (statusFilter === 'excluded' && r.humanDecision !== 'exclude') return false;
      if (statusFilter === 'pending' && r.humanDecision !== 'pending') return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.rawValidationStatus.toLowerCase().includes(q)
      );
    });
  }, [workbook, searchQuery, statusFilter]);

  const handleMappingChange = (field: keyof ColumnMapping, colValue: string) => {
    if (!workbook) return;
    const nextMapping: ColumnMapping = {
      ...workbook.mapping,
      [field]: colValue === '' ? null : colValue,
    };
    onUpdateMapping(nextMapping);
  };

  const canAnalyze = Boolean(
    workbook &&
      workbook.mapping.descriptionCol &&
      stats.included > 0 &&
      stats.pending === 0 &&
      !isAnalyzing
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Importation des exigences validées (IREB)
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Importez le classeur Excel issu de l’Agent Qualité IREB. Seules les exigences validées
            et acceptées humainement sont transmises à l’Agent A1 ; les données sources restent
            strictement inchangées.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={downloadSampleExcelFile}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Modèle Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-700" />
            Charger l’exemple IREB
          </button>
        </div>
      </div>

      {importError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Erreur lors de l’importation</p>
              <p className="text-red-800 mt-0.5">{importError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onImportError(null)}
            className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
            aria-label="Fermer le message d'erreur"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleFile(file);
          }
          e.target.value = '';
        }}
      />

      {!workbook ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) {
              void handleFile(file);
            }
          }}
          className={`flex flex-col items-center justify-center text-center px-6 py-16 bg-white border border-dashed rounded-xl transition-colors ${
            isDragging ? 'border-blue-600 bg-blue-50/40' : 'border-slate-300'
          }`}
        >
          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mb-4">
            <Upload className="w-5 h-5 text-slate-700" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Déposez votre fichier d’exigences Excel (.xlsx ou .xls)
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-md">
            Les colonnes identifiant, description, statut de validation, reformulation et priorité
            sont détectées automatiquement.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Sélectionner un fichier Excel
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tester avec l’exemple IREB
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* File summary & actions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5 text-blue-700" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {workbook.fileName}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                    <span>Feuille : {workbook.activeSheet}</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.total} exigence(s) détectée(s)</span>
                    <span aria-hidden="true">·</span>
                    <span>{workbook.headers.length} colonne(s)</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {workbook.sheetNames.length > 1 && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <span>Feuille :</span>
                    <select
                      value={workbook.activeSheet}
                      onChange={(e) => onSelectSheet(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {workbook.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setShowMapping((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Correspondance des colonnes
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Changer de fichier
                </button>
              </div>
            </div>

            {showMapping && (
              <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { key: 'idCol' as const, label: 'Identifiant exigence (ID)' },
                  { key: 'descriptionCol' as const, label: 'Description originale *' },
                  { key: 'statusCol' as const, label: 'Statut de validation (IREB)' },
                  {
                    key: 'humanStatusCol' as const,
                    label: 'Validation humaine (si colonne séparée)',
                  },
                  { key: 'reformulationCol' as const, label: 'Reformulation éventuelle' },
                  { key: 'priorityCol' as const, label: 'Priorité source' },
                ].map((field) => (
                  <label key={field.key} className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">{field.label}</span>
                    <select
                      value={workbook.mapping[field.key] ?? ''}
                      onChange={(e) => handleMappingChange(field.key, e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="">— Non associée —</option>
                      {workbook.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}

            {/* Metrics grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/60">
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Total extrait</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {stats.total}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Validées pour analyse</p>
                <p className="text-xl font-semibold text-emerald-700 tabular-nums mt-0.5">
                  {stats.included}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">Exclues (rejet / attente)</p>
                <p className="text-xl font-semibold text-slate-600 tabular-nums mt-0.5">
                  {stats.excluded}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-xs text-slate-500">À clarifier</p>
                <p
                  className={`text-xl font-semibold tabular-nums mt-0.5 ${
                    stats.pending > 0 ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {stats.pending}
                </p>
              </div>
            </div>
          </div>

          {/* Missing description column guard */}
          {!workbook.mapping.descriptionCol && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">Colonne de description introuvable</p>
                <p className="text-red-800 mt-0.5">
                  Ouvrez « Correspondance des colonnes » ci-dessus pour associer la colonne
                  contenant l’énoncé des exigences.
                </p>
              </div>
            </div>
          )}

          {/* Clarification prompt for ambiguous or missing validation statuses */}
          {stats.pending > 0 && (
            <div className="p-4 bg-amber-50/80 border border-amber-300 rounded-xl flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-amber-950">
                    Clarification requise pour {stats.pending} exigence(s)
                  </p>
                  <p className="text-amber-900 mt-0.5">
                    Le statut de validation est absent ou ambigu sur certaines lignes. Indiquez
                    pour chacune s’il s’agit d’une exigence validée et acceptée à analyser, ou s’il
                    faut l’exclure.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setStatusFilter('pending')}
                  className="px-3 py-1.5 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Filtrer les ambiguës
                </button>
                <button
                  type="button"
                  onClick={() => onClarifyAllPending('include')}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Tout inclure
                </button>
                <button
                  type="button"
                  onClick={() => onClarifyAllPending('exclude')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Tout exclure
                </button>
              </div>
            </div>
          )}

          {/* Table toolbar + preview table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit overflow-x-auto">
                {[
                  { id: 'all' as const, label: `Toutes (${stats.total})` },
                  { id: 'included' as const, label: `Incluses (${stats.included})` },
                  { id: 'excluded' as const, label: `Exclues (${stats.excluded})` },
                  { id: 'pending' as const, label: `À clarifier (${stats.pending})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      statusFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par ID ou texte..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4 w-36">ID exigence</th>
                    <th className="py-2.5 px-4">Description originale</th>
                    <th className="py-2.5 px-4 w-44">Statut source</th>
                    <th className="py-2.5 px-4 w-64">Périmètre Agent A1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredRequirements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 px-4 text-center text-slate-500">
                        <Filter className="w-4 h-4 mx-auto mb-2 text-slate-400" />
                        Aucune exigence ne correspond aux critères sélectionnés.
                      </td>
                    </tr>
                  ) : (
                    filteredRequirements.map((req: RequirementRow) => (
                      <tr
                        key={`${req.rowIndex}-${req.id}`}
                        className={`align-top transition-colors ${
                          req.humanDecision === 'exclude'
                            ? 'bg-slate-50/70 text-slate-500'
                            : req.humanDecision === 'pending'
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                          {req.id}
                          {req.priority && (
                            <span className="block text-[11px] font-sans font-normal text-slate-500 mt-1">
                              Priorité : {req.priority}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-800 leading-relaxed">
                          <p className="whitespace-pre-wrap">{req.description || '—'}</p>
                          {req.reformulation && (
                            <p className="mt-1.5 text-xs text-slate-500">
                              <span className="font-medium text-slate-600">
                                Reformulation IREB :
                              </span>{' '}
                              {req.reformulation}
                            </p>
                          )}
                          {req.clarificationReason && req.humanDecision === 'pending' && (
                            <p className="mt-1.5 text-xs font-medium text-amber-800">
                              {req.clarificationReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{req.rawValidationStatus || 'Absent'}</div>
                          {req.rawHumanValidation && (
                            <div className="text-slate-500 mt-0.5">
                              Humain : {req.rawHumanValidation}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-medium">
                              {req.humanDecision === 'include' && (
                                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                                  <Check className="w-3.5 h-3.5" />
                                  Incluse pour analyse
                                </span>
                              )}
                              {req.humanDecision === 'exclude' && (
                                <span className="inline-flex items-center gap-1.5 text-slate-500">
                                  <X className="w-3.5 h-3.5" />
                                  Exclue du périmètre
                                </span>
                              )}
                              {req.humanDecision === 'pending' && (
                                <span className="inline-flex items-center gap-1.5 text-amber-800">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Clarification requise
                                </span>
                              )}
                            </div>

                            {req.autoClassification === 'ambiguous' && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onClarifyRow(req.rowIndex, 'include')}
                                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                                    req.humanDecision === 'include'
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                                  }`}
                                >
                                  Inclure
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onClarifyRow(req.rowIndex, 'exclude')}
                                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                                    req.humanDecision === 'exclude'
                                      ? 'bg-slate-700 text-white border-slate-700'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  Exclure
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Action footer */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
            <p className="text-xs text-slate-500">
              {stats.pending > 0
                ? `Résolvez les ${stats.pending} clarification(s) en attente avant de lancer l’analyse.`
                : stats.included === 0
                  ? 'Aucune exigence validée sélectionnée pour l’analyse.'
                  : `${stats.included} exigence(s) validée(s) prête(s) pour la déduction des conditions de test ISTQB.`}
            </p>
            <button
              type="button"
              disabled={!canAnalyze}
              onClick={onLaunchAnalysis}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Analyser les exigences</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
