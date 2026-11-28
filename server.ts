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

// === CACHE MÉMOIRE POUR LES API OUVERTES (SANS COMPTE / SANS CLÉ) ===
interface CachedPayload<T> {
  data: T;
  fetchedAt: number;
}
const OPEN_API_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min
let merakiChampionsCache: CachedPayload<Record<string, any>> | null = null;
let merakiItemsCache: CachedPayload<Record<string, any>> | null = null;
let championRatesCache: CachedPayload<{ source: string; data: Record<string, any> }> | null = null;

function summarizeMerakiAbilities(abilities: any) {
  let adRatioScore = 0;
  let apRatioScore = 0;
  let hpRatioScore = 0;
  let armorRatioScore = 0;
  let mrRatioScore = 0;
  let hspSynergyScore = 0;
  let onHitSynergyScore = 0;
  let critSynergyScore = 0;
  let magicEffects = 0;
  let physicalEffects = 0;

  if (!abilities || typeof abilities !== 'object') {
    return {
      adRatioScore,
      apRatioScore,
      hpRatioScore,
      armorRatioScore,
      mrRatioScore,
      hspSynergyScore,
      onHitSynergyScore,
      critSynergyScore,
      dominantDamage: 'MIXED',
    };
  }

  for (const slotKey of ['P', 'Q', 'W', 'E', 'R']) {
    const list = Array.isArray(abilities[slotKey]) ? abilities[slotKey] : [];
    for (const spell of list) {
      const effects = Array.isArray(spell?.effects) ? spell.effects : [];
      for (const eff of effects) {
        const desc = String(eff?.description || '').toLowerCase();
        if (desc.includes('magic damage')) magicEffects++;
        if (desc.includes('physical damage')) physicalEffects++;
        if (desc.includes('heal') || desc.includes('shield')) hspSynergyScore += 10;
        if (desc.includes('on-hit') || desc.includes('basic attack')) onHitSynergyScore += 8;
        if (desc.includes('critical')) critSynergyScore += 12;

        const levelings = Array.isArray(eff?.leveling) ? eff.leveling : [];
        for (const lvl of levelings) {
          const modifiers = Array.isArray(lvl?.modifiers) ? lvl.modifiers : [];
          for (const mod of modifiers) {
            const units = Array.isArray(mod?.units) ? mod.units : [];
            const values = Array.isArray(mod?.values) ? mod.values : [];
            const maxVal = values.length > 0 ? Math.max(...values.filter((v: any) => typeof v === 'number')) : 0;
            for (const u of units) {
              const unitStr = String(u || '').toLowerCase();
              if (unitStr.includes('ap')) apRatioScore += Math.min(180, maxVal || 40);
              else if (unitStr.includes('ad')) adRatioScore += Math.min(180, maxVal || 40);
              else if (unitStr.includes('health') || unitStr.includes('hp')) hpRatioScore += Math.min(80, maxVal * 3 || 15);
              else if (unitStr.includes('armor')) armorRatioScore += Math.min(80, maxVal || 20);
              else if (unitStr.includes('magic resistance') || unitStr.includes('mr')) mrRatioScore += Math.min(80, maxVal || 20);
            }
          }
        }
      }
    }
  }

  const dominantDamage =
    apRatioScore > adRatioScore * 1.35 || (magicEffects > physicalEffects * 1.5 && apRatioScore > 0)
      ? 'AP'
      : adRatioScore > apRatioScore * 1.35 || (physicalEffects > magicEffects * 1.5 && adRatioScore > 0)
      ? 'AD'
      : 'HYBRID';

  return {
    adRatioScore: Math.round(adRatioScore),
    apRatioScore: Math.round(apRatioScore),
    hpRatioScore: Math.round(hpRatioScore),
    armorRatioScore: Math.round(armorRatioScore),
    mrRatioScore: Math.round(mrRatioScore),
    hspSynergyScore: Math.round(hspSynergyScore),
    onHitSynergyScore: Math.round(onHitSynergyScore),
    critSynergyScore: Math.round(critSynergyScore),
    dominantDamage,
  };
}

/**
 * GET /api/lol-data/meraki-champions
 * Données statiques enrichies (ratios réels de sorts, portée, ressource, rôles) via Meraki Analytics CDN (sans clé).
 */
app.get('/api/lol-data/meraki-champions', async (req, res) => {
  try {
    const force = req.query.refresh === '1';
    if (!force && merakiChampionsCache && Date.now() - merakiChampionsCache.fetchedAt < OPEN_API_CACHE_TTL_MS) {
      return res.json({ source: 'meraki-cache', champions: merakiChampionsCache.data });
    }

    const resp = await fetch('https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/champions.json');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const raw = await resp.json();

    const compact: Record<string, any> = {};
    for (const [key, champ] of Object.entries<any>(raw || {})) {
      const range = champ?.stats?.attackRange?.flat ?? 175;
      const summary = summarizeMerakiAbilities(champ?.abilities);
      compact[key] = {
        id: champ.id,
        key: champ.key || key,
        name: champ.name,
        resource: champ.resource || 'MANA',
        attackType: range >= 350 ? 'RANGED' : 'MELEE',
        attackRange: range,
        roles: Array.isArray(champ.roles) ? champ.roles : [],
        attributeRatings: champ.attributeRatings || {},
        scaling: summary,
      };
    }

    merakiChampionsCache = { data: compact, fetchedAt: Date.now() };
    return res.json({ source: 'meraki-live', champions: compact });
  } catch (err: any) {
    console.warn('Meraki champions indisponible:', err?.message);
    return res.status(200).json({ source: 'unavailable', champions: {} });
  }
});

/**
 * GET /api/lol-data/meraki-items
 * Statistiques exactes (AH, Létalité, %Pen, HSP, On-Hit, Passifs) via Meraki Analytics CDN (sans clé).
 */
app.get('/api/lol-data/meraki-items', async (req, res) => {
  try {
    const force = req.query.refresh === '1';
    if (!force && merakiItemsCache && Date.now() - merakiItemsCache.fetchedAt < OPEN_API_CACHE_TTL_MS) {
      return res.json({ source: 'meraki-cache', items: merakiItemsCache.data });
    }

    const resp = await fetch('https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/items.json');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const raw = await resp.json();

    const compact: Record<string, any> = {};
    for (const [id, item] of Object.entries<any>(raw || {})) {
      if (!item || item.removed) continue;
      const s = item.stats || {};
      const readFlat = (obj: any) => (obj?.flat || 0);
      const readPct = (obj: any) => (obj?.percent || 0);

      compact[id] = {
        id: String(item.id || id),
        name: item.name,
        tier: item.tier,
        rank: Array.isArray(item.rank) ? item.rank : [],
        gold: item.shop?.prices?.total ?? 0,
        purchasable: item.shop?.purchasable ?? true,
        maps: item.maps || [],
        stats: {
          ad: readFlat(s.attackDamage),
          ap: readFlat(s.abilityPower),
          hp: readFlat(s.health),
          armor: readFlat(s.armor),
          mr: readFlat(s.magicResistance),
          as: readPct(s.attackSpeed) || readFlat(s.attackSpeed),
          crit: readPct(s.criticalStrikeChance) || readFlat(s.criticalStrikeChance),
          ah: readFlat(s.abilityHaste),
          lethality: readFlat(s.lethality),
          armorPen: readPct(s.armorPenetration),
          magicPen: readPct(s.magicPenetration),
          flatMagicPen: readFlat(s.magicPenetration),
          lifesteal: readPct(s.lifesteal) || readPct(s.omnivamp),
          msFlat: readFlat(s.movespeed),
          msPct: readPct(s.movespeed),
          mana: readFlat(s.mana),
          hsp: readPct(s.healAndShieldPower),
        },
        passiveNames: Array.isArray(item.passives) ? item.passives.map((p: any) => String(p?.name || '')).filter(Boolean) : [],
        passiveEffects: Array.isArray(item.passives) ? item.passives.map((p: any) => String(p?.effects || '')).join(' ') : '',
        activeEffects: Array.isArray(item.active) ? item.active.map((a: any) => String(a?.effects || '')).join(' ') : '',
        simpleDescription: item.simpleDescription || '',
      };
    }

    merakiItemsCache = { data: compact, fetchedAt: Date.now() };
    return res.json({ source: 'meraki-live', items: compact });
  } catch (err: any) {
    console.warn('Meraki items indisponible:', err?.message);
    return res.status(200).json({ source: 'unavailable', items: {} });
  }
});

/**
 * GET /api/lol-data/champion-rates
 * Taux globaux par champion et rôle (playRate, winRate, banRate) via Meraki championrates.json
 * avec repli automatique sur CommunityDragon rcp-fe-lol-champion-statistics.
 */
app.get('/api/lol-data/champion-rates', async (req, res) => {
  try {
    const force = req.query.refresh === '1';
    if (!force && championRatesCache && Date.now() - championRatesCache.fetchedAt < OPEN_API_CACHE_TTL_MS) {
      return res.json(championRatesCache.data);
    }

    const normalizeRole = (r: string) => {
      const up = r.toUpperCase();
      if (up === 'MIDDLE') return 'MID';
      if (up === 'UTILITY') return 'SUPPORT';
      return up;
    };

    // 1. Essayer Meraki championrates.json (sans clé)
    try {
      const mResp = await fetch('https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/championrates.json');
      if (mResp.ok) {
        const mJson = await mResp.json();
        const rawData = mJson?.data || mJson;
        if (rawData && typeof rawData === 'object' && Object.keys(rawData).length > 20) {
          const normalized: Record<string, Record<string, any>> = {};
          for (const [champKey, rolesMap] of Object.entries<any>(rawData)) {
            normalized[String(champKey)] = {};
            for (const [roleKey, metrics] of Object.entries<any>(rolesMap || {})) {
              const r = normalizeRole(roleKey);
              normalized[String(champKey)][r] = {
                playRate: Number(metrics?.playRate ?? metrics?.pickRate ?? 0),
                winRate: metrics?.winRate ? Number(metrics.winRate) : undefined,
                banRate: metrics?.banRate ? Number(metrics.banRate) : undefined,
              };
            }
          }
          const payload = { source: 'meraki-championrates', data: normalized };
          championRatesCache = { data: payload, fetchedAt: Date.now() };
          return res.json(payload);
        }
      }
    } catch {
      // Poursuivre vers CommunityDragon
    }

    // 2. Fallback CommunityDragon client stats JS
    const cdResp = await fetch(
      'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-champion-statistics/global/default/rcp-fe-lol-champion-statistics.js'
    );
    if (cdResp.ok) {
      const text = await cdResp.text();
      const jsonMatch = text.match(/JSON\.parse\('([\s\S]*?)'\)/) || text.match(/exports\s*=\s*(\{[\s\S]*\})/);
      if (jsonMatch?.[1]) {
        const parsed = JSON.parse(jsonMatch[1].replace(/\\"/g, '"'));
        const normalized: Record<string, Record<string, any>> = {};
        for (const [roleKey, champMap] of Object.entries<any>(parsed || {})) {
          const r = normalizeRole(roleKey);
          for (const [champId, pct] of Object.entries<any>(champMap || {})) {
            if (!normalized[champId]) normalized[champId] = {};
            const val = typeof pct === 'number' ? pct : Number(pct?.playRate || 0);
            normalized[champId][r] = {
              playRate: Math.round(val * 1000) / 10,
            };
          }
        }
        const payload = { source: 'cdragon-statistics', data: normalized };
        championRatesCache = { data: payload, fetchedAt: Date.now() };
        return res.json(payload);
      }
    }

    return res.json({ source: 'unavailable', data: {} });
  } catch (err: any) {
    console.warn('Champion rates indisponibles:', err?.message);
    return res.json({ source: 'unavailable', data: {} });
  }
});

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
 * Génère le Build #6 : BUILD BROKEN IA (abus d'une mécanique, d'un ratio ou d'un combo lié aux sorts réels Riot)
 * avec respect strict des objets obligatoires par rôle (Atlas des mondes + évolution en Support, Familier Jungle, groupes uniques).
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

    const isManaless = champion?.stats?.mp === 0 || champion?.scalingProfile?.isManaless;

    const systemPrompt = `Tu es un grand maître du theorycrafting sur League of Legends (patch actuel) et coach esport.

MISSION EXCLUSIVE : Concevoir LE "BUILD 6 : BROKEN IA" pour "${champion.name}" (${champion.title}) au poste de ${role}.
Ce build doit ABUSER D'UNE MÉCANIQUE PRÉCISE, d'un ratio caché, d'une interaction d'objet/sort ou d'un combo dévastateur propre au kit de ${champion.name} tout en restant 100% LÉGAL dans les règles du jeu.

RÈGLES STRICTES D'INVENTAIRE :
1. Starter OBLIGATOIRE selon le rôle ${role} :
   - Si SUPPORT : "Atlas des mondes" (et choisis l'évolution support dans supportQuestItemName parmi : "Chant de sang", "Traîneau du solstice", "Opposition céleste", "Pique des royaumes de Zaz'Zak", "Faiseur de rêves"). Dans ce cas, coreItemNames = 3 objets, lateItemNames = 2 objets (5 légendaires au total + l'évolution Support + 1 Botte).
   - Si JUNGLE : "Bébé saute-nuages", "Bébé écraseur" ou "Bébé flamme-griffe" (JAMAIS d'objet Doran en Jungle).
   - Si TOP/MID/BOTTOM : Lame de Doran / Anneau de Doran / Bouclier de Doran / Larme de la déesse.
2. 1 Paire de Bottes dédiée (Coques en acier, Sandales de Mercure, Chaussures de sorcier, Jambières du berserker, Bottes de lucidité, Bottes de célérité, Semelles symbiotiques).
3. Aucun doublon et RESPECT DES GROUPES UNIQUES : max 1 Lien vital (Sterak/Malmortius/Arc-bouclier/Séraphin), max 1 % Pénétration d'armure (Dominik/Rappel mortel/Serylda/Couperet noir/Terminus), max 1 % Pénétration magique (Bâton du vide/Cryptofleur), max 1 Lame enchantée (Trinité/Fléau de liche/Gantelet givrant/Chant de sang), max 1 Hydre.
4. ${isManaless ? `${champion.name} n'a PAS de mana : INTERDICTION stricte d'objets avec Mana (Luden, Séraphin, Muramana, Torche noire, Malfaisance, Cœur gelé).` : 'Respecte le profil de mana du champion.'}
5. Rédigé en FRANÇAIS avec les noms exacts officiels en français des objets et runes League of Legends.`;

    const userPrompt = `Champion CIBLE : ${champion.name} (${champion.title})
Rôle / Lane : ${role}
Profil de dégâts : ${champion.damageProfile || 'Standard'} (${champion.attackType || 'Standard'})
Stats de base : PV ${champion.stats?.hp}, Mana ${champion.stats?.mp}, AD ${champion.stats?.attackdamage}, AS ${champion.stats?.attackspeed}, Armure ${champion.stats?.armor}, MS ${champion.stats?.movespeed}

Kit officiel Riot de ${champion.name} :
${spellsSummary}

Équipe alliée : ${allyList}
Équipe ennemie : ${enemyList}
Analyse ennemie : ${
      compAnalysis
        ? `${compAnalysis.enemyDamageSplit?.adPercentage}% AD, ${compAnalysis.enemyDamageSplit?.apPercentage}% AP | Focus: ${compAnalysis.suggestedFocus}`
        : 'Standard'
    }

Retourne un tableau JSON contenant 1 seul objet (le Build 6 Broken IA) respectant strictement le schéma.`;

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
                supportQuestItemName: { type: Type.STRING },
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
