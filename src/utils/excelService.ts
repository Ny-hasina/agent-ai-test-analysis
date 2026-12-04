import * as XLSX from 'xlsx';
import type {
  AnalysisSynthesis,
  ColumnMapping,
  ParsedWorkbookResult,
  RequirementRow,
  TestCondition,
  ValidationClass,
} from '../types/a1';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VALIDATED_EXACT = new Set([
  'validee',
  'valide',
  'validee et acceptee',
  'valide et accepte',
  'acceptee',
  'accepte',
  'approuvee',
  'approuve',
  'ok',
  'oui',
  'yes',
  'validated',
  'accepted',
  'approved',
  'conforme',
  'pret pour analyse',
  'prete pour analyse',
]);

const EXCLUDED_KEYWORDS = [
  'rejet',
  'refus',
  'rejected',
  'attente',
  'pending',
  'clarifier',
  'reformuler',
  'brouillon',
  'draft',
  'non valide',
  'invalide',
  'ko',
  'annule',
  'bloque',
  'suspendu',
];

const VALIDATED_KEYWORDS = [
  'validee',
  'valide',
  'acceptee',
  'accepte',
  'approuvee',
  'approuve',
  'validated',
  'accepted',
  'approved',
];

function classifyStatusToken(raw: string): 'positive' | 'negative' | 'empty' | 'unknown' {
  const norm = normalizeText(raw);
  if (!norm) {
    return 'empty';
  }
  if (norm === 'non' || norm === 'no') {
    return 'negative';
  }
  for (const kw of EXCLUDED_KEYWORDS) {
    if (norm.includes(kw)) {
      return 'negative';
    }
  }
  if (VALIDATED_EXACT.has(norm)) {
    return 'positive';
  }
  for (const kw of VALIDATED_KEYWORDS) {
    if (norm.includes(kw)) {
      return 'positive';
    }
  }
  return 'unknown';
}

export function classifyRequirementStatus(
  statusText: string,
  humanStatusText: string,
  hasStatusCol: boolean,
  hasHumanStatusCol: boolean
): { classification: ValidationClass; reason: string } {
  if (!hasStatusCol && !hasHumanStatusCol) {
    return {
      classification: 'ambiguous',
      reason: 'Aucune colonne « Statut de validation » identifiée dans le fichier.',
    };
  }

  const primary = hasStatusCol ? classifyStatusToken(statusText) : 'empty';
  const human = hasHumanStatusCol ? classifyStatusToken(humanStatusText) : 'empty';

  if (primary === 'negative' || human === 'negative') {
    return {
      classification: 'excluded',
      reason: '',
    };
  }

  if (hasStatusCol && hasHumanStatusCol) {
    if (primary === 'positive' && human === 'positive') {
      return { classification: 'validated', reason: '' };
    }
    if (primary === 'empty' && human === 'empty') {
      return {
        classification: 'ambiguous',
        reason: 'Statuts de validation qualité et humaine absents.',
      };
    }
    if (primary === 'positive' && human === 'empty') {
      return {
        classification: 'ambiguous',
        reason: 'Validée par l’Agent Qualité, mais validation humaine absente.',
      };
    }
    return {
      classification: 'ambiguous',
      reason: `Statut ambigu (Qualité : « ${statusText || 'vide'} » / Humain : « ${humanStatusText || 'vide'} »).`,
    };
  }

  const singleText = hasStatusCol ? statusText : humanStatusText;
  const singleToken = hasStatusCol ? primary : human;

  if (singleToken === 'positive') {
    return { classification: 'validated', reason: '' };
  }
  if (singleToken === 'empty') {
    return {
      classification: 'ambiguous',
      reason: 'Statut de validation absent sur cette ligne.',
    };
  }
  return {
    classification: 'ambiguous',
    reason: `Statut de validation ambigu : « ${singleText} ».`,
  };
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const findBest = (patterns: string[], exclude: Set<string>): string | null => {
    for (const pattern of patterns) {
      for (const h of headers) {
        if (exclude.has(h)) continue;
        const norm = normalizeText(h);
        if (norm === pattern) return h;
      }
    }
    for (const pattern of patterns) {
      for (const h of headers) {
        if (exclude.has(h)) continue;
        const norm = normalizeText(h);
        if (norm.includes(pattern)) return h;
      }
    }
    return null;
  };

  const used = new Set<string>();

  const idCol = findBest(
    [
      'id exigence',
      'identifiant exigence',
      'id req',
      'req id',
      'identifiant',
      'code exigence',
      'reference',
      'ref',
      'cle',
      'key',
      'id',
      'code',
    ],
    used
  );
  if (idCol) used.add(idCol);

  const descriptionCol = findBest(
    [
      'description exigence',
      'description de exigence',
      'description de l exigence',
      'texte exigence',
      'enonce',
      'description',
      'exigence',
      'libelle',
      'contenu',
      'specification',
      'requirement',
      'texte',
    ],
    used
  );
  if (descriptionCol) used.add(descriptionCol);

  const humanStatusCol = findBest(
    [
      'validation humaine',
      'decision humaine',
      'statut humain',
      'porte humaine',
      'revue humaine',
      'acceptation humaine',
      'human validation',
    ],
    used
  );
  if (humanStatusCol) used.add(humanStatusCol);

  const statusCol = findBest(
    [
      'statut de validation',
      'statut validation',
      'statut ireb',
      'statut qualite',
      'validation ireb',
      'statut',
      'validation',
      'etat',
      'status',
      'verdict',
      'decision',
    ],
    used
  );
  if (statusCol) used.add(statusCol);

  const reformulationCol = findBest(
    [
      'reformulation eventuelle',
      'reformulation ireb',
      'exigence reformulee',
      'reformulation',
      'version reformulee',
    ],
    used
  );
  if (reformulationCol) used.add(reformulationCol);

  const priorityCol = findBest(
    ['priorite', 'priority', 'criticite', 'importance', 'niveau'],
    used
  );

  return {
    idCol,
    descriptionCol,
    statusCol,
    humanStatusCol,
    reformulationCol,
    priorityCol,
  };
}

export function buildRequirementsFromRaw(
  rawRows: Record<string, unknown>[],
  headers: string[],
  mapping: ColumnMapping
): RequirementRow[] {
  const mappedSet = new Set(
    [
      mapping.idCol,
      mapping.descriptionCol,
      mapping.statusCol,
      mapping.humanStatusCol,
      mapping.reformulationCol,
      mapping.priorityCol,
    ].filter((v): v is string => Boolean(v))
  );

  const rows: RequirementRow[] = [];

  rawRows.forEach((raw, idx) => {
    const idVal = mapping.idCol ? String(raw[mapping.idCol] ?? '').trim() : '';
    const descVal = mapping.descriptionCol ? String(raw[mapping.descriptionCol] ?? '') : '';

    // Skip completely empty rows
    const hasAnyContent = headers.some((h) => String(raw[h] ?? '').trim().length > 0);
    if (!hasAnyContent) {
      return;
    }

    const statusVal = mapping.statusCol ? String(raw[mapping.statusCol] ?? '').trim() : '';
    const humanStatusVal = mapping.humanStatusCol
      ? String(raw[mapping.humanStatusCol] ?? '').trim()
      : '';
    const reformulationVal = mapping.reformulationCol
      ? String(raw[mapping.reformulationCol] ?? '').trim()
      : '';
    const priorityVal = mapping.priorityCol ? String(raw[mapping.priorityCol] ?? '').trim() : '';

    const additionalInfo: Record<string, string> = {};
    for (const h of headers) {
      if (!mappedSet.has(h)) {
        const val = String(raw[h] ?? '').trim();
        if (val) {
          additionalInfo[h] = val;
        }
      }
    }

    const { classification, reason } = classifyRequirementStatus(
      statusVal,
      humanStatusVal,
      Boolean(mapping.statusCol),
      Boolean(mapping.humanStatusCol)
    );

    const rowNumber = idx + 2;
    const effectiveId = idVal || `LIGNE-${rowNumber}`;
    const effectiveReason = !idVal
      ? reason
        ? `${reason} Identifiant absent (assigné temporairement ${effectiveId}).`
        : `Identifiant absent dans le fichier (assigné temporairement ${effectiveId}).`
      : reason;

    const finalClass: ValidationClass =
      !descVal.trim() && classification === 'validated' ? 'ambiguous' : classification;
    const finalReason =
      !descVal.trim() && classification === 'validated'
        ? 'Description de l’exigence vide.'
        : effectiveReason;

    rows.push({
      rowIndex: rowNumber,
      id: effectiveId,
      description: descVal,
      rawValidationStatus: statusVal,
      rawHumanValidation: humanStatusVal,
      reformulation: reformulationVal,
      priority: priorityVal,
      additionalInfo,
      autoClassification: finalClass,
      clarificationReason: finalReason,
      humanDecision:
        finalClass === 'validated'
          ? 'include'
          : finalClass === 'excluded'
            ? 'exclude'
            : 'pending',
    });
  });

  return rows;
}

function extractSheetRows(sheet: XLSX.WorkSheet): {
  headers: string[];
  rawRows: Record<string, unknown>[];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    return { headers: [], rawRows: [] };
  }

  // Find the most likely header row among the first 5 rows (first row with >= 2 non-empty cells)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i++) {
    const row = matrix[i];
    const nonEmptyCount = Array.isArray(row)
      ? row.filter((cell) => String(cell ?? '').trim().length > 0).length
      : 0;
    if (nonEmptyCount >= 2) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaderCells = (matrix[headerRowIdx] || []) as unknown[];
  const headers: string[] = [];
  const seen = new Map<string, number>();

  rawHeaderCells.forEach((cell, colIdx) => {
    let base = String(cell ?? '').trim();
    if (!base) {
      base = `Colonne_${colIdx + 1}`;
    }
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    headers.push(count > 0 ? `${base} (${count + 1})` : base);
  });

  const rawRows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = (matrix[r] || []) as unknown[];
    const obj: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      obj[h] = rowArr[cIdx] ?? '';
    });
    rawRows.push(obj);
  }

  return { headers, rawRows };
}

export function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  preferredSheet?: string
): ParsedWorkbookResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;

  if (sheetNames.length === 0) {
    throw new Error('Le classeur Excel ne contient aucune feuille.');
  }

  let activeSheet = preferredSheet && sheetNames.includes(preferredSheet) ? preferredSheet : '';
  if (!activeSheet) {
    activeSheet =
      sheetNames.find((name) => {
        const ws = workbook.Sheets[name];
        const { rawRows } = extractSheetRows(ws);
        return rawRows.length > 0;
      }) || sheetNames[0];
  }

  const worksheet = workbook.Sheets[activeSheet];
  const { headers, rawRows } = extractSheetRows(worksheet);

  if (headers.length === 0 || rawRows.length === 0) {
    throw new Error(`La feuille « ${activeSheet} » ne contient aucune donnée exploitable.`);
  }

  const mapping = detectColumnMapping(headers);
  const requirements = buildRequirementsFromRaw(rawRows, headers, mapping);

  if (requirements.length === 0) {
    throw new Error('Aucune ligne d’exigence valide détectée dans cette feuille.');
  }

  return {
    fileName,
    sheetNames,
    activeSheet,
    headers,
    rawRows,
    mapping,
    requirements,
  };
}

export function buildSampleWorkbookBuffer(): ArrayBuffer {
  const sampleData = [
    {
      'ID exigence': 'EXG-AUTH-01',
      "Description de l'exigence":
        "L'utilisateur doit pouvoir s'authentifier avec son adresse e-mail professionnelle et son mot de passe. Après 5 tentatives de connexion échouées consécutives, le compte doit être temporairement verrouillé pendant 15 minutes et un message d'information doit être affiché.",
      'Statut de validation': 'Validée et acceptée',
      'Reformulation éventuelle': '',
      Priorité: 'Haute',
      Domaine: 'Sécurité / Authentification',
    },
    {
      'ID exigence': 'EXG-CMD-02',
      "Description de l'exigence":
        "Lors de la validation d'une commande, le montant total TTC doit être recalculé automatiquement en fonction des remises actives et de la TVA applicable (20 % standard ou 5,5 % réduite). Aucune commande d'un montant inférieur à 10 € HT ne peut être soumise.",
      'Statut de validation': 'Validée et acceptée',
      'Reformulation éventuelle':
        "Recalcul automatique du total TTC avec remises et taux de TVA (20 % / 5,5 %) et blocage des commandes sous 10 € HT.",
      Priorité: 'Haute',
      Domaine: 'Règles métier / Commande',
    },
    {
      'ID exigence': 'EXG-EXPORT-03',
      "Description de l'exigence":
        "Le responsable qualité doit pouvoir exporter l'historique mensuel des transactions au format CSV en moins de 5 secondes pour un volume allant jusqu'à 10 000 lignes.",
      'Statut de validation': 'Validée et acceptée',
      'Reformulation éventuelle': '',
      Priorité: 'Moyenne',
      Domaine: 'Performance / Reporting',
    },
    {
      'ID exigence': 'EXG-NOTIF-04',
      "Description de l'exigence":
        "Le système doit envoyer une notification appropriée à l'utilisateur lorsqu'un changement important intervient sur son dossier.",
      'Statut de validation': 'Validée et acceptée',
      'Reformulation éventuelle': '',
      Priorité: 'Moyenne',
      Domaine: 'Notifications',
    },
    {
      'ID exigence': 'EXG-PWD-05',
      "Description de l'exigence":
        "Lors de la création ou modification du mot de passe, celui-ci doit contenir au minimum 12 caractères incluant au moins une majuscule, une minuscule, un chiffre et un caractère spécial.",
      'Statut de validation': 'Acceptée',
      'Reformulation éventuelle': '',
      Priorité: 'Haute',
      Domaine: 'Sécurité',
    },
    {
      'ID exigence': 'EXG-LEGACY-06',
      "Description de l'exigence":
        "L'application doit conserver la compatibilité avec l'ancien module d'impression Fax.",
      'Statut de validation': 'Rejetée',
      'Reformulation éventuelle': '',
      Priorité: 'Basse',
      Domaine: 'Obsolète',
    },
    {
      'ID exigence': 'EXG-AUDIT-07',
      "Description de l'exigence":
        "Les journaux d'audit doivent être archivés selon la politique légale de l'entreprise.",
      'Statut de validation': 'En attente de validation',
      'Reformulation éventuelle': 'Préciser la durée exacte de rétention légale.',
      Priorité: 'Moyenne',
      Domaine: 'Conformité',
    },
    {
      'ID exigence': 'EXG-API-08',
      "Description de l'exigence":
        "L'API de synchronisation partenaire doit rejeter toute requête non signée par un jeton HMAC-SHA256 valide et journaliser l'adresse IP appelante.",
      'Statut de validation': 'À confirmer',
      'Reformulation éventuelle': '',
      Priorité: 'Haute',
      Domaine: 'Intégration',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleData);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 68 },
    { wch: 24 },
    { wch: 44 },
    { wch: 12 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Exigences_IREB');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function downloadSampleExcelFile(): void {
  const buffer = buildSampleWorkbookBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'exemple_exigences_ireb.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportConditionsToExcel(
  conditions: TestCondition[],
  synthesis: AnalysisSynthesis,
  sourceFileName: string,
  includeOnlyValidated: boolean
): void {
  const targetConditions = includeOnlyValidated
    ? conditions.filter((c) => c.statutValidationHumaine === 'Validée')
    : conditions;

  const conditionRows = targetConditions.map((c) => ({
    'ID exigence source': c.idExigence,
    "Description originale de l'exigence": c.descriptionExigenceSource,
    'ID condition de test': c.idCondition,
    'Description de la condition de test': c.descriptionCondition,
    Justification: c.justification,
    'Risque identifié': c.risqueIdentifie,
    Priorité: c.priorite,
    'Justification de la priorité': c.justificationPriorite,
    'Catégorie ISTQB': c.categorieIstqb,
    Origine: c.origine,
    'Statut de validation humaine': c.statutValidationHumaine,
    'Commentaire humain': c.commentaireHumain || '',
  }));

  const wb = XLSX.utils.book_new();
  const wsConditions = XLSX.utils.json_to_sheet(conditionRows);
  wsConditions['!cols'] = [
    { wch: 18 },
    { wch: 52 },
    { wch: 16 },
    { wch: 52 },
    { wch: 44 },
    { wch: 38 },
    { wch: 12 },
    { wch: 34 },
    { wch: 20 },
    { wch: 22 },
    { wch: 24 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsConditions, 'Conditions_de_Test');

  const nowStr = new Date().toLocaleString('fr-FR');
  const validatedCount = conditions.filter((c) => c.statutValidationHumaine === 'Validée').length;
  const reviewCount = conditions.filter((c) => c.statutValidationHumaine === 'À revoir').length;
  const proposedCount = conditions.filter(
    (c) => c.statutValidationHumaine === 'Proposée (IA)'
  ).length;

  const synthesisRows: Array<Record<string, string | number>> = [
    { Rubrique: 'Fichier source importé', Valeur: sourceFileName },
    { Rubrique: "Date d'export (Agent A1)", Valeur: nowStr },
    { Rubrique: "Nombre d'exigences analysées", Valeur: synthesis.nombreExigencesAnalysees },
    { Rubrique: 'Nombre total de conditions générées', Valeur: conditions.length },
    { Rubrique: 'Conditions validées par humain', Valeur: validatedCount },
    { Rubrique: 'Conditions en attente / proposées IA', Valeur: proposedCount },
    { Rubrique: 'Conditions marquées à revoir', Valeur: reviewCount },
    { Rubrique: 'Priorité Haute (périmètre exporté)', Valeur: targetConditions.filter((c) => c.priorite === 'Haute').length },
    { Rubrique: 'Priorité Moyenne (périmètre exporté)', Valeur: targetConditions.filter((c) => c.priorite === 'Moyenne').length },
    { Rubrique: 'Priorité Basse (périmètre exporté)', Valeur: targetConditions.filter((c) => c.priorite === 'Basse').length },
  ];

  if (synthesis.exigencesSansCondition.length > 0) {
    synthesisRows.push({ Rubrique: '--- EXIGENCES SANS CONDITION ---', Valeur: '' });
    synthesis.exigencesSansCondition.forEach((item) => {
      synthesisRows.push({
        Rubrique: `Exigence ${item.idExigence}`,
        Valeur: item.raison,
      });
    });
  }

  if (synthesis.ambiguitesOuManques.length > 0) {
    synthesisRows.push({ Rubrique: '--- AMBIGUÏTÉS / INFORMATIONS MANQUANTES ---', Valeur: '' });
    synthesis.ambiguitesOuManques.forEach((item) => {
      synthesisRows.push({
        Rubrique: `Exigence ${item.idExigence}`,
        Valeur: item.observation,
      });
    });
  }

  const wsSynth = XLSX.utils.json_to_sheet(synthesisRows);
  wsSynth['!cols'] = [{ wch: 42 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsSynth, 'Synthese_A1');

  const baseName = sourceFileName.replace(/\.(xlsx|xls)$/i, '') || 'exigences';
  XLSX.writeFile(wb, `${baseName}_conditions_test_A1.xlsx`);
}
