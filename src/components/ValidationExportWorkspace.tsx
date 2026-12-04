import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnalysisSynthesis,
  HumanConditionStatus,
  TestCondition,
  TestPriority,
} from '../types/a1';
import { exportConditionsToExcel } from '../utils/excelService';

interface ValidationExportWorkspaceProps {
  sourceFileName: string;
  conditions: TestCondition[];
  deletedConditions: TestCondition[];
  synthesis: AnalysisSynthesis | null;
  onUpdateCondition: (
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
  ) => void;
  onRevertToAi: (uid: string) => void;
  onDeleteCondition: (uid: string) => void;
  onRestoreCondition: (uid: string) => void;
  onValidateAllProposed: () => void;
  onGoToAnalysis: () => void;
}

type ReviewFilter = 'all' | 'proposed' | 'validated' | 'review' | 'modified';

export const ValidationExportWorkspace: React.FC<ValidationExportWorkspaceProps> = ({
  sourceFileName,
  conditions,
  deletedConditions,
  synthesis,
  onUpdateCondition,
  onRevertToAi,
  onDeleteCondition,
  onRestoreCondition,
  onValidateAllProposed,
  onGoToAnalysis,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [showAiDiffUid, setShowAiDiffUid] = useState<string | null>(null);
  const [exportOnlyValidated, setExportOnlyValidated] = useState(true);
  const [showDeletedDrawer, setShowDeletedDrawer] = useState(false);

  // Draft form state while editing
  const [draftDesc, setDraftDesc] = useState('');
  const [draftJustif, setDraftJustif] = useState('');
  const [draftRisk, setDraftRisk] = useState('');
  const [draftPriority, setDraftPriority] = useState<TestPriority>('Moyenne');
  const [draftComment, setDraftComment] = useState('');

  const counts = useMemo(() => {
    return {
      total: conditions.length,
      proposed: conditions.filter((c) => c.statutValidationHumaine === 'Proposée (IA)').length,
      validated: conditions.filter((c) => c.statutValidationHumaine === 'Validée').length,
      review: conditions.filter((c) => c.statutValidationHumaine === 'À revoir').length,
      modified: conditions.filter((c) => c.origine === 'Modifiée par humain').length,
    };
  }, [conditions]);

  const filteredConditions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conditions.filter((c) => {
      if (filter === 'proposed' && c.statutValidationHumaine !== 'Proposée (IA)') return false;
      if (filter === 'validated' && c.statutValidationHumaine !== 'Validée') return false;
      if (filter === 'review' && c.statutValidationHumaine !== 'À revoir') return false;
      if (filter === 'modified' && c.origine !== 'Modifiée par humain') return false;
      if (!q) return true;
      return (
        c.idCondition.toLowerCase().includes(q) ||
        c.idExigence.toLowerCase().includes(q) ||
        c.descriptionCondition.toLowerCase().includes(q) ||
        c.descriptionExigenceSource.toLowerCase().includes(q)
      );
    });
  }, [conditions, filter, searchQuery]);

  const startEditing = (cond: TestCondition) => {
    setEditingUid(cond.uid);
    setDraftDesc(cond.descriptionCondition);
    setDraftJustif(cond.justification);
    setDraftRisk(cond.risqueIdentifie);
    setDraftPriority(cond.priorite);
    setDraftComment(cond.commentaireHumain);
  };

  const saveEdit = (uid: string) => {
    if (!draftDesc.trim()) return;
    onUpdateCondition(uid, {
      descriptionCondition: draftDesc.trim(),
      justification: draftJustif.trim(),
      risqueIdentifie: draftRisk.trim(),
      priorite: draftPriority,
      commentaireHumain: draftComment.trim(),
    });
    setEditingUid(null);
  };

  const setValidationStatus = (uid: string, status: HumanConditionStatus) => {
    onUpdateCondition(uid, { statutValidationHumaine: status });
  };

  const exportCount = exportOnlyValidated ? counts.validated : counts.total;

  if (!synthesis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900">
          Aucune condition de test à valider
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
          Exécutez d’abord l’analyse des exigences dans l’espace précédent pour examiner,
          ajuster et valider les conditions de test avant l’export vers l’Agent A2.
        </p>
        <button
          type="button"
          onClick={onGoToAnalysis}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          Aller à l’analyse
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Revue humaine, validation & export vers Agent A2
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Vérifiez chaque condition proposée par l’IA en regard de l’exigence source intacte,
            modifiez ou supprimez les éléments non pertinents, puis exportez les conditions validées
            au format Excel (.xlsx).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {counts.proposed > 0 && (
            <button
              type="button"
              onClick={onValidateAllProposed}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-emerald-700" />
              Valider les {counts.proposed} proposée(s)
            </button>
          )}

          <button
            type="button"
            disabled={exportCount === 0}
            onClick={() =>
              exportConditionsToExcel(conditions, synthesis, sourceFileName, exportOnlyValidated)
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exporter en Excel ({exportCount})
          </button>
        </div>
      </div>

      {/* Export & validation summary bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/60">
          <div className="px-4 py-3">
            <p className="text-xs text-slate-500">Conditions actives</p>
            <p className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {counts.total}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-slate-500">Proposées (IA)</p>
            <p className="text-xl font-semibold text-slate-700 tabular-nums mt-0.5">
              {counts.proposed}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-slate-500">Validées (Humain)</p>
            <p className="text-xl font-semibold text-emerald-700 tabular-nums mt-0.5">
              {counts.validated}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-slate-500">Modifiées par humain</p>
            <p className="text-xl font-semibold text-blue-700 tabular-nums mt-0.5">
              {counts.modified}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-slate-500">À revoir</p>
            <p
              className={`text-xl font-semibold tabular-nums mt-0.5 ${
                counts.review > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {counts.review}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={exportOnlyValidated}
              onChange={(e) => setExportOnlyValidated(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span>
              Exporter uniquement les conditions au statut « Validée » (recommandé pour l’Agent A2)
            </span>
          </label>

          {deletedConditions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDeletedDrawer((prev) => !prev)}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer self-start sm:self-auto"
            >
              {showDeletedDrawer
                ? 'Masquer la corbeille'
                : `Voir les ${deletedConditions.length} condition(s) supprimée(s)`}
            </button>
          )}
        </div>

        {exportOnlyValidated && counts.validated === 0 && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Aucune condition n’est encore validée. Validez les conditions pertinentes ci-dessous
              pour débloquer l’export ciblé vers l’Agent A2.
            </span>
          </div>
        )}
      </div>

      {/* Deleted conditions recovery drawer */}
      {showDeletedDrawer && deletedConditions.length > 0 && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 space-y-3">
          <p className="text-xs font-semibold text-slate-800">
            Conditions écartées ({deletedConditions.length})
          </p>
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
            {deletedConditions.map((del) => (
              <div
                key={del.uid}
                className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-slate-900">{del.idCondition}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="font-mono text-slate-600">{del.idExigence}</span>
                  <p className="text-slate-600 truncate mt-0.5">{del.descriptionCondition}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreCondition(del.uid)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurer
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter & search controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto">
          {[
            { id: 'all' as const, label: `Toutes (${counts.total})` },
            { id: 'proposed' as const, label: `Proposées IA (${counts.proposed})` },
            { id: 'validated' as const, label: `Validées (${counts.validated})` },
            { id: 'review' as const, label: `À revoir (${counts.review})` },
            { id: 'modified' as const, label: `Modifiées (${counts.modified})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                filter === tab.id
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
            placeholder="Rechercher condition ou exigence..."
            className="w-full pl-9 pr-3 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Review cards list */}
      <div className="space-y-4">
        {filteredConditions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Aucune condition de test dans cette vue.
          </div>
        ) : (
          filteredConditions.map((cond) => {
            const isEditing = editingUid === cond.uid;
            const showAiDiff = showAiDiffUid === cond.uid;

            return (
              <article
                key={cond.uid}
                className={`bg-white border rounded-xl p-5 transition-colors ${
                  cond.statutValidationHumaine === 'Validée'
                    ? 'border-emerald-300'
                    : cond.statutValidationHumaine === 'À revoir'
                      ? 'border-amber-300'
                      : 'border-slate-200'
                }`}
              >
                {/* Header metadata line (unboxed typography, zero pills) */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3.5 border-b border-slate-200">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900 text-sm">
                      {cond.idCondition}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono font-medium text-blue-800">
                      Source : {cond.idExigence}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`font-semibold ${
                        cond.priorite === 'Haute'
                          ? 'text-red-700'
                          : cond.priorite === 'Moyenne'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      Priorité {cond.priorite}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={
                        cond.origine === 'Modifiée par humain'
                          ? 'font-medium text-blue-700'
                          : 'text-slate-500'
                      }
                    >
                      Origine : {cond.origine}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        cond.statutValidationHumaine === 'Validée'
                          ? 'text-emerald-700'
                          : cond.statutValidationHumaine === 'À revoir'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {cond.statutValidationHumaine === 'Validée' && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {cond.statutValidationHumaine === 'À revoir' && (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {cond.statutValidationHumaine}
                    </span>
                  </div>

                  {/* Human control actions */}
                  {!isEditing && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setValidationStatus(
                            cond.uid,
                            cond.statutValidationHumaine === 'Validée'
                              ? 'Proposée (IA)'
                              : 'Validée'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          cond.statutValidationHumaine === 'Validée'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {cond.statutValidationHumaine === 'Validée' ? 'Validée' : 'Valider'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setValidationStatus(
                            cond.uid,
                            cond.statutValidationHumaine === 'À revoir'
                              ? 'Proposée (IA)'
                              : 'À revoir'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          cond.statutValidationHumaine === 'À revoir'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-300'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        À revoir
                      </button>

                      <button
                        type="button"
                        onClick={() => startEditing(cond)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Modifier
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteCondition(cond.uid)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-300 rounded-lg hover:bg-red-50 hover:border-red-300 transition-colors whitespace-nowrap cursor-pointer"
                        aria-label={`Supprimer ${cond.idCondition}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    </div>
                  )}
                </div>

                {/* Body: Left = Source Requirement (Read-Only), Right = Test Condition (AI or Human Edit) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
                  <div className="lg:col-span-5 space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                      Exigence source originale (lecture seule)
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                      {cond.descriptionExigenceSource}
                    </p>
                    {cond.attentionRequise && cond.noteAttention && (
                      <p className="text-xs text-amber-800 pt-1">
                        <span className="font-semibold">Attention signalée :</span>{' '}
                        {cond.noteAttention}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-7">
                    {isEditing ? (
                      <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-700">
                            Description de la condition de test
                          </span>
                          <textarea
                            rows={2}
                            value={draftDesc}
                            onChange={(e) => setDraftDesc(e.target.value)}
                            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700">
                              Justification ISTQB
                            </span>
                            <textarea
                              rows={2}
                              value={draftJustif}
                              onChange={(e) => setDraftJustif(e.target.value)}
                              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700">
                              Risque identifié
                            </span>
                            <textarea
                              rows={2}
                              value={draftRisk}
                              onChange={(e) => setDraftRisk(e.target.value)}
                              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700">Priorité</span>
                            <select
                              value={draftPriority}
                              onChange={(e) => setDraftPriority(e.target.value as TestPriority)}
                              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            >
                              <option value="Haute">Haute</option>
                              <option value="Moyenne">Moyenne</option>
                              <option value="Basse">Basse</option>
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700">
                              Commentaire de revue humaine (optionnel)
                            </span>
                            <input
                              type="text"
                              value={draftComment}
                              onChange={(e) => setDraftComment(e.target.value)}
                              placeholder="Précision pour l’Agent A2..."
                              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingUid(null)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEdit(cond.uid)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Enregistrer la modification
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div>
                          <p className="text-xs font-semibold text-slate-500 mb-1">
                            Condition de test retenue
                          </p>
                          <p className="text-sm font-medium text-slate-900 leading-relaxed">
                            {cond.descriptionCondition}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 pt-1">
                          <div>
                            <span className="font-semibold text-slate-700">Justification : </span>
                            {cond.justification}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-700">Risque : </span>
                            {cond.risqueIdentifie}
                          </div>
                        </div>

                        {cond.commentaireHumain && (
                          <p className="text-xs text-blue-900 bg-blue-50/60 border border-blue-200 rounded-lg px-3 py-2">
                            <span className="font-semibold">Note humaine : </span>
                            {cond.commentaireHumain}
                          </p>
                        )}

                        {cond.origine === 'Modifiée par humain' && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setShowAiDiffUid(showAiDiff ? null : cond.uid)
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {showAiDiff
                                ? 'Masquer la proposition IA initiale'
                                : 'Comparer avec la proposition IA initiale'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRevertToAi(cond.uid)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Rétablir la proposition IA
                            </button>
                          </div>
                        )}

                        {showAiDiff && (
                          <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1">
                            <p className="font-semibold text-slate-700">
                              Proposition initiale de l’IA (avant modification humaine) :
                            </p>
                            <p>{cond.aiSnapshot.descriptionCondition}</p>
                            <p className="text-slate-500">
                              Priorité IA : {cond.aiSnapshot.priorite} · Justification :{' '}
                              {cond.aiSnapshot.justification}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
