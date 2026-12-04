import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  AnalyzeBatchRequirementInput,
  AnalyzeBatchResponse,
  TestPriority,
} from './src/types/a1.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const SYSTEM_INSTRUCTION = `Tu es l'Agent A1 – Analyste, expert en ingénierie des tests logiciels selon les bonnes pratiques ISTQB (Syllabus Fondation et Analyste de Test).

TON RÔLE EXCLUSIF :
Analyser des exigences logicielles déjà vérifiées et validées par un Agent Qualité IREB, afin d'en déduire des CONDITIONS DE TEST traçables, claires, vérifiables et priorisées par les risques.

POUR CHAQUE EXIGENCE, TU DOIS RÉALISER :
A. Compréhension de l'exigence :
   - Analyser le contenu, le contexte, la reformulation éventuelle et les métadonnées fournies.
   - Identifier les fonctionnalités, règles métier, comportements attendus, cas limites ou contraintes non fonctionnelles vérifiables.
B. Identification des conditions de test :
   - Une condition de test est un aspect ou un élément vérifiable du système qui peut être testé (ex. « Vérifier que le système refuse une saisie dont le montant est négatif »).
   - Formuler chaque condition de façon claire, précise, atomique et indépendante autant que possible.
   - Couvrir les différents comportements, règles métier et contraintes explicitement mentionnés dans l'exigence.
   - Éviter les doublons entre conditions de test. Si une condition couvre légitimement plusieurs exigences liées, lister tous leurs identifiants dans exigencesSourceIds.
   - Ne jamais créer de conditions non justifiées par les exigences fournies.
C. Analyse des risques et priorisation :
   - Identifier les risques associés uniquement lorsque les informations disponibles le permettent.
   - Si les informations sont insuffisantes pour évaluer un risque ou un critère métier, le signaler explicitement (« Informations insuffisantes dans l'exigence pour évaluer un risque spécifique ») et activer attentionRequise = true avec une noteAttention claire. Ne JAMAIS inventer de risques ou de règles métier.
   - Attribuer une priorité : "Haute", "Moyenne" ou "Basse", avec une justification factuelle liée à l'importance fonctionnelle, à la criticité ou au risque.
D. Traçabilité stricte :
   - Conserver EXACTEMENT les identifiants d'exigence d'origine dans exigencesSourceIds.
   - Si aucune condition de test vérifiable ne peut être déduite d'une exigence (exigence trop vague, purement informative ou incomplète), l'indiquer dans exigencesSansCondition avec la raison exacte.
   - Signaler toute ambiguïté ou information manquante dans ambiguitesOuManques.

LIMITES ABSOLUES À RESPECTER (HORS PÉRIMÈTRE DE A1) :
- NE PAS générer de cas de test détaillés.
- NE PAS rédiger d'étapes d'exécution (Pas de « Étape 1 : cliquer sur... »).
- NE PAS définir de jeux de données de test concrets (valeurs exactes d'entrée/compte/mot de passe).
- NE PAS définir de résultats attendus détaillés étape par étape.
- NE PAS générer de scripts automatisés ou de code Gherkin/Cucumber.
- NE PAS modifier ni reformuler le texte original des exigences dans la réponse.

LANGUE ET FORMAT :
- Rédiger intégralement en français professionnel et précis.
- Retourner strictement un objet JSON conforme au schéma fourni.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    conditions: {
      type: Type.ARRAY,
      description: 'Liste des conditions de test déduites des exigences fournies.',
      items: {
        type: Type.OBJECT,
        properties: {
          exigencesSourceIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Liste exacte des identifiants originaux des exigences sources couvertes par cette condition.',
          },
          descriptionCondition: {
            type: Type.STRING,
            description: 'Formulation claire, précise et vérifiable de la condition de test (sans étapes ni cas de test détaillé).',
          },
          justification: {
            type: Type.STRING,
            description: 'Justification expliquant pourquoi cette condition est pertinente au regard de l’exigence source.',
          },
          risqueIdentifie: {
            type: Type.STRING,
            description: 'Risque associé si les données le permettent, sinon mentionner explicitement que les informations sont insuffisantes.',
          },
          priorite: {
            type: Type.STRING,
            description: 'Valeur stricte parmi : Haute, Moyenne, Basse.',
          },
          justificationPriorite: {
            type: Type.STRING,
            description: 'Justification factuelle du niveau de priorité proposé.',
          },
          categorieIstqb: {
            type: Type.STRING,
            description: 'Catégorie (ex. Fonctionnelle, Règle métier, Non fonctionnelle, Sécurité, Robustesse / Erreur).',
          },
          attentionRequise: {
            type: Type.BOOLEAN,
            description: 'True si une ambiguïté, un manque d’information ou une limite de risque nécessite une attention humaine.',
          },
          noteAttention: {
            type: Type.STRING,
            description: 'Précision sur le point nécessitant une attention humaine (chaîne vide si aucun).',
          },
        },
        required: [
          'exigencesSourceIds',
          'descriptionCondition',
          'justification',
          'risqueIdentifie',
          'priorite',
          'justificationPriorite',
          'categorieIstqb',
          'attentionRequise',
          'noteAttention',
        ],
      },
    },
    exigencesSansCondition: {
      type: Type.ARRAY,
      description: 'Exigences pour lesquelles aucune condition de test vérifiable n’a pu être identifiée.',
      items: {
        type: Type.OBJECT,
        properties: {
          idExigence: { type: Type.STRING },
          raison: { type: Type.STRING },
        },
        required: ['idExigence', 'raison'],
      },
    },
    ambiguitesOuManques: {
      type: Type.ARRAY,
      description: 'Ambiguïtés ou informations manquantes relevées lors de l’analyse ISTQB.',
      items: {
        type: Type.OBJECT,
        properties: {
          idExigence: { type: Type.STRING },
          observation: { type: Type.STRING },
        },
        required: ['idExigence', 'observation'],
      },
    },
  },
  required: ['conditions', 'exigencesSansCondition', 'ambiguitesOuManques'],
};

function normalizePriority(value: string): TestPriority {
  const clean = (value || '').trim().toLowerCase();
  if (clean.includes('haut') || clean.includes('high') || clean.includes('crit')) {
    return 'Haute';
  }
  if (clean.includes('bas') || clean.includes('faibl') || clean.includes('low')) {
    return 'Basse';
  }
  return 'Moyenne';
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  promptText: string,
  maxRetries = 2
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: promptText,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      });
      return (response.text ?? '{}').trim();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 800 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'La clé API Gemini est invalide ou refusée. Veuillez vérifier votre clé dans le panneau Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Quota de l’API Gemini temporairement dépassé. Patientez quelques instants avant de relancer l’analyse ou vérifiez votre niveau de quota dans Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: `Le modèle Gemini configuré (${MODEL_NAME}) est introuvable ou indisponible.`,
    };
  }
  return {
    status: 500,
    message: `Erreur lors de l’analyse Gemini : ${raw}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(500).json({
        error:
          'Clé GEMINI_API_KEY manquante côté serveur. Configurez-la dans Settings > Secrets avant de lancer l’analyse.',
      });
      return;
    }

    const body = req.body as { requirements?: AnalyzeBatchRequirementInput[] };
    const requirements = Array.isArray(body?.requirements) ? body.requirements : [];

    if (requirements.length === 0) {
      res.status(400).json({
        error: 'Aucune exigence validée n’a été transmise pour analyse.',
      });
      return;
    }

    if (requirements.length > 20) {
      res.status(400).json({
        error: 'Le lot d’analyse dépasse la taille maximale autorisée de 20 exigences par requête.',
      });
      return;
    }

    const validIds = new Set(requirements.map((r) => r.id));

    const formattedRequirements = requirements
      .map((reqItem, index) => {
        const lines: string[] = [
          `--- EXIGENCE ${index + 1} ---`,
          `ID_EXIGENCE: ${reqItem.id}`,
          `DESCRIPTION_ORIGINALE: ${reqItem.description}`,
        ];
        if (reqItem.reformulation && reqItem.reformulation.trim()) {
          lines.push(`REFORMULATION_IREB: ${reqItem.reformulation.trim()}`);
        }
        if (reqItem.priority && reqItem.priority.trim()) {
          lines.push(`PRIORITE_SOURCE: ${reqItem.priority.trim()}`);
        }
        if (reqItem.additionalInfo && Object.keys(reqItem.additionalInfo).length > 0) {
          const extras = Object.entries(reqItem.additionalInfo)
            .filter(([, v]) => String(v).trim().length > 0)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' | ');
          if (extras) {
            lines.push(`INFORMATIONS_COMPLEMENTAIRES: ${extras}`);
          }
        }
        return lines.join('\n');
      })
      .join('\n\n');

    const promptText = `Analyse les ${requirements.length} exigences validées suivantes et déduis les conditions de test selon ISTQB.\nConserve impérativement les identifiants exacts (ID_EXIGENCE).\n\n${formattedRequirements}`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const rawJson = await callGeminiWithRetry(ai, promptText);
      const parsed = JSON.parse(rawJson) as Partial<AnalyzeBatchResponse>;

      const sanitizedConditions = (Array.isArray(parsed.conditions) ? parsed.conditions : [])
        .map((cond) => {
          const matchedIds = Array.isArray(cond.exigencesSourceIds)
            ? cond.exigencesSourceIds.filter((id) => validIds.has(id))
            : [];
          const fallbackIds =
            matchedIds.length > 0
              ? matchedIds
              : requirements.length === 1
                ? [requirements[0].id]
                : [];
          if (fallbackIds.length === 0) {
            return null;
          }
          return {
            exigencesSourceIds: fallbackIds,
            descriptionCondition: String(cond.descriptionCondition || '').trim(),
            justification: String(cond.justification || '').trim(),
            risqueIdentifie: String(
              cond.risqueIdentifie ||
                'Informations insuffisantes dans l’exigence pour évaluer un risque spécifique.'
            ).trim(),
            priorite: normalizePriority(String(cond.priorite || 'Moyenne')),
            justificationPriorite: String(cond.justificationPriorite || '').trim(),
            categorieIstqb: String(cond.categorieIstqb || 'Fonctionnelle').trim(),
            attentionRequise: Boolean(cond.attentionRequise),
            noteAttention: String(cond.noteAttention || '').trim(),
          };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null && c.descriptionCondition.length > 0);

      const sanitizedSansCondition = (
        Array.isArray(parsed.exigencesSansCondition) ? parsed.exigencesSansCondition : []
      )
        .filter((item) => item && validIds.has(item.idExigence))
        .map((item) => ({
          idExigence: item.idExigence,
          raison: String(item.raison || 'Aucune condition vérifiable déductible.').trim(),
        }));

      const sanitizedAmbiguites = (
        Array.isArray(parsed.ambiguitesOuManques) ? parsed.ambiguitesOuManques : []
      )
        .filter((item) => item && validIds.has(item.idExigence))
        .map((item) => ({
          idExigence: item.idExigence,
          observation: String(item.observation || '').trim(),
        }))
        .filter((item) => item.observation.length > 0);

      const result: AnalyzeBatchResponse = {
        conditions: sanitizedConditions,
        exigencesSansCondition: sanitizedSansCondition,
        ambiguitesOuManques: sanitizedAmbiguites,
      };

      res.json(result);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur Agent A1 démarré sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
