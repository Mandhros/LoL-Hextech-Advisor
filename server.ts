/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Client Google GenAI côté serveur uniquement
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

/**
 * Route POST /api/gemini/exotic-builds
 * Génère le Build #5 : BUILD BROKEN IA (abus d'une mécanique, d'un ratio ou d'un combo lié aux sorts réels Riot)
 * avec exactement 1 Botte + 6 Objets complets.
 */
app.post('/api/gemini/exotic-builds', async (req, res) => {
  try {
    const { champion, role, allies, enemies, compAnalysis } = req.body;

    if (!champion || !champion.name) {
      return res.status(400).json({ error: 'Champion requis.' });
    }

    if (!apiKey) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY non configurée sur le serveur. Configurez-la dans Settings > Secrets.',
        fallback: true,
      });
    }

    const enemyList = enemies
      ? Object.entries(enemies)
          .map(([r, c]: [string, any]) => `${r}: ${c ? c.name : 'Inconnu'}`)
          .join(', ')
      : 'Inconnu';
    const allyList = allies
      ? Object.entries(allies)
          .map(([r, c]: [string, any]) => `${r}: ${c ? c.name : 'Inconnu'}`)
          .join(', ')
      : 'Inconnu';

    const spellsSummary = Array.isArray(champion.spells)
      ? champion.spells
          .map(
            (s: any) =>
              `- [${s.key}] ${s.name} (CD: ${s.cooldown || 'N/A'}, Ratios: ${s.ratios || 'Voir description'}): ${s.description}`
          )
          .join('\n')
      : 'Sorts standards';

    const systemPrompt = `Tu es un grand maître du theorycrafting sur League of Legends (patch actuel) et coach esport.

MISSION EXCLUSIVE : Concevoir LE "BUILD 5 : BROKEN IA" pour "${champion.name}" (${champion.title}) au poste de ${role}.
Ce build doit ABUSER D'UNE MÉCANIQUE PRÉCISE, d'un ratio caché, d'une interaction d'objet/sort ou d'un combo dévastateur propre au kit de ${champion.name} (ex: double proc, reset d'animation, conversion de vitesse, ratio AP/HP caché, boucle de CD infinie, interaction on-hit sur un sort).

RÈGLES STRICTES D'INVENTAIRE :
1. 1 Objet Starter adapté à la lane ${role} (${role === 'SUPPORT' ? 'Atlas des mondes' : role === 'JUNGLE' ? 'Bébé saute-nuages ou Bébé écraseur' : 'Lame de Doran / Anneau de Doran / Bouclier de Doran'}).
2. 1 Paire de Bottes dédiée (noms officiels LoL en français : Coques en acier, Sandales de Mercure, Chaussures de sorcier, Jambières du berserker, Bottes de lucidité, Bottes de célérité).
3. EXACTEMENT 6 OBJETS LÉGENDAIRES COMPLETS DISTINCTS (coreItemNames = 3 premiers objets, lateItemNames = 3 derniers objets). Aucun doublon !
4. Rédigé en FRANÇAIS avec les noms exacts officiels en français des objets et runes League of Legends.`;

    const userPrompt = `Champion CIBLE : ${champion.name} (${champion.title})
Rôle / Lane : ${role}
Profil de dégâts : ${champion.damageProfile || 'Standard'}
Stats de base : PV ${champion.stats?.hp}, AD ${champion.stats?.attackdamage}, AS ${champion.stats?.attackspeed}, Armure ${champion.stats?.armor}, MS ${champion.stats?.movespeed}

Kit officiel Riot de ${champion.name} :
${spellsSummary}

Équipe alliée : ${allyList}
Équipe ennemie : ${enemyList}
Analyse ennemie : ${
      compAnalysis
        ? `${compAnalysis.enemyDamageSplit?.adPercentage}% AD, ${compAnalysis.enemyDamageSplit?.apPercentage}% AP | Focus: ${compAnalysis.suggestedFocus}`
        : 'Standard'
    }

Retourne un tableau JSON contenant 1 seul objet (le Build 5 Broken IA) respectant strictement le schéma.`;

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                tagline: { type: Type.STRING },
                mechanicAbused: { type: Type.STRING },
                description: { type: Type.STRING },
                winCondition: { type: Type.STRING },
                powerSpikes: { type: Type.ARRAY, items: { type: Type.STRING } },
                starterItemName: { type: Type.STRING },
                bootsName: { type: Type.STRING },
                coreItemNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                lateItemNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                situationalItemNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                primaryTree: { type: Type.STRING },
                primaryKeystoneName: { type: Type.STRING },
                primarySlotNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                secondaryTree: { type: Type.STRING },
                secondarySlotNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                skillOrder: { type: Type.ARRAY, items: { type: Type.STRING } },
                comboTip: { type: Type.STRING },
                earlyPlan: { type: Type.STRING },
                matchupPlan: { type: Type.STRING },
                teamfightPlan: { type: Type.STRING },
                warningTrap: { type: Type.STRING },
              },
              required: [
                'title',
                'tagline',
                'mechanicAbused',
                'description',
                'winCondition',
                'powerSpikes',
                'starterItemName',
                'bootsName',
                'coreItemNames',
                'lateItemNames',
                'primaryTree',
                'primaryKeystoneName',
                'comboTip',
                'earlyPlan',
                'matchupPlan',
                'teamfightPlan',
                'warningTrap',
              ],
            },
          },
        },
      });
    } catch (modelErr: any) {
      console.warn('Fallback vers gemini-3.1-flash-lite pour Build Broken IA:', modelErr?.message);
      response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
        },
      });
    }

    const rawText = response.text || '[]';
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    const parsedBuilds = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    return res.json({ builds: parsedBuilds });
  } catch (error: any) {
    console.warn('Erreur génération Build Broken IA:', error?.message || error);
    return res.status(502).json({
      builds: [],
      fallback: true,
      error: error?.message || 'Service Gemini temporairement indisponible.',
    });
  }
});

/**
 * Route POST /api/gemini/draft-recommendations
 * Recommande des champions et contre-picks de niveau Coach des Worlds
 */
app.post('/api/gemini/draft-recommendations', async (req, res) => {
  try {
    const { playerRole, allies, enemies, bans } = req.body;

    if (!apiKey) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY non configurée.',
        fallback: true,
      });
    }

    const allyNames: string[] = allies ? Object.values(allies).filter(Boolean).map((c: any) => c.name) : [];
    const enemyNames: string[] = enemies ? Object.values(enemies).filter(Boolean).map((c: any) => c.name) : [];
    const banBlueNames: string[] = bans?.blue ? bans.blue.filter(Boolean).map((c: any) => c.name) : [];
    const banRedNames: string[] = bans?.red ? bans.red.filter(Boolean).map((c: any) => c.name) : [];

    const forbiddenNames = Array.from(new Set([...allyNames, ...enemyNames, ...banBlueNames, ...banRedNames]));
    const forbiddenListStr = forbiddenNames.length > 0 ? forbiddenNames.join(', ') : 'Aucun';

    const enemyList = enemies ? Object.entries(enemies).map(([r, c]: [string, any]) => `${r}: ${c ? c.name : 'Vide'}`).join(', ') : 'Aucun';
    const allyList = allies ? Object.entries(allies).map(([r, c]: [string, any]) => `${r}: ${c ? c.name : 'Vide'}`).join(', ') : 'Aucun';
    const directOpponent = enemies && enemies[playerRole] ? enemies[playerRole].name : null;

    const systemPrompt = `Tu es le Head Coach d'une équipe championne du monde de League of Legends.
RÈGLE ABSOLUE :
Les champions suivants sont DÉJÀ SÉLECTIONNÉS OU BANNIS : [${forbiddenListStr}].
IL EST STRICTEMENT INTERDIT DE RECOMMANDER UN CHAMPION DE CETTE LISTE.
Propose uniquement des champions DISPONIBLES pour le rôle : ${playerRole}.`;

    const userPrompt = `Rôle du joueur : ${playerRole}
Adversaire direct : ${directOpponent || 'Non révélé (Blind-Pick)'}
Alliés : ${allyList}
Ennemis : ${enemyList}
Interdits : [${forbiddenListStr}]

Fournis coachDiagnosis et 4 propositions DISPONIBLES : COUNTER, SYNERGY, BLIND_SAFE, EXOTIC_CHEESE.`;

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              coachDiagnosis: {
                type: Type.OBJECT,
                properties: {
                  verdict: { type: Type.STRING },
                  damageAssessment: { type: Type.STRING },
                  missingNeeds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  teamfightIdentity: { type: Type.STRING },
                  priorityGamePlan: { type: Type.STRING },
                },
                required: ['verdict', 'damageAssessment', 'missingNeeds', 'teamfightIdentity', 'priorityGamePlan'],
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    championName: { type: Type.STRING },
                    synergyType: { type: Type.STRING },
                    tier: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                    winCondition: { type: Type.STRING },
                    lanePhasePlan: { type: Type.STRING },
                    teamfightRole: { type: Type.STRING },
                    coachWarning: { type: Type.STRING },
                    exoticBuildHook: { type: Type.STRING },
                  },
                  required: ['championName', 'synergyType', 'score', 'reason', 'winCondition', 'lanePhasePlan', 'teamfightRole', 'coachWarning'],
                },
              },
            },
            required: ['coachDiagnosis', 'suggestions'],
          },
        },
      });
    } catch (modelErr: any) {
      console.warn('Fallback vers gemini-3.1-flash-lite pour draft-recommendations:', modelErr?.message);
      response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
        },
      });
    }

    const rawText = response.text || '{}';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsedData = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);

    const rawSuggestions = Array.isArray(parsedData.suggestions) ? parsedData.suggestions : [];
    const forbiddenLower = new Set(forbiddenNames.map(n => n.toLowerCase()));
    const validSuggestions = rawSuggestions.filter(
      (s: any) => s.championName && !forbiddenLower.has(s.championName.toLowerCase())
    );

    return res.json({
      suggestions: validSuggestions,
      diagnosis: parsedData.coachDiagnosis || null,
    });
  } catch (error: any) {
    console.warn('Mode fallback activé pour draft-recommendations:', error?.message || error);
    return res.json({ suggestions: [], diagnosis: null, fallback: true, error: error?.message || 'Fallback local actif' });
  }
});

// Middleware Vite en développement
async function startServer() {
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
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`LoL Hextech Advisor backend actif sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
