/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  LoLChampion,
  LoLBuild,
  DraftState,
  CompAnalysis,
  DraftSuggestion,
  RuneTreeKey,
  CoachDraftDiagnosis,
  LoLRole,
  LoLItem,
} from '../types/lol';
import { riotDataService } from './riotDataService';
import { RUNE_TREES_META, DEFAULT_SHARDS } from '../data/starterRunes';
import { buildEngine } from './buildEngine';
import { coachEngine } from './coachEngine';
import { CHAMPION_THEORIES, generateDynamicExoticTheory } from '../data/championTheories';

const LOCAL_STORAGE_KEY_API_KEY = 'lol_advisor_custom_gemini_key';

const BROKEN_BUILD_CACHE: Record<string, LoLBuild> = {};

function getBuildsCacheKey(championId: string, role: string, enemies: DraftState['enemies']): string {
  const enemyList = Object.values(enemies || {})
    .filter(Boolean)
    .map(c => c?.id)
    .sort()
    .join('_');
  return `broken_${championId}_${role}_${enemyList}`;
}

export class GeminiService {
  getUserCustomApiKey(): string {
    return localStorage.getItem(LOCAL_STORAGE_KEY_API_KEY) || '';
  }

  setUserCustomApiKey(key: string): void {
    if (key.trim()) {
      localStorage.setItem(LOCAL_STORAGE_KEY_API_KEY, key.trim());
    } else {
      localStorage.removeItem(LOCAL_STORAGE_KEY_API_KEY);
    }
  }

  /**
   * Génère le Build #5 : BROKEN IA (déclenché manuellement par l'utilisateur via bouton)
   * Connecté au serveur proxy /api/gemini/exotic-builds avec les sorts et ratios réels Riot.
   */
  async generateBrokenAiBuild(
    champion: LoLChampion,
    role: LoLRole,
    draft: DraftState,
    compAnalysis: CompAnalysis,
    bypassCache: boolean = false
  ): Promise<{ build: LoLBuild; error?: string }> {
    const cacheKey = getBuildsCacheKey(champion.id, role, draft.enemies);

    if (!bypassCache && BROKEN_BUILD_CACHE[cacheKey]) {
      return { build: BROKEN_BUILD_CACHE[cacheKey] };
    }

    // S'assurer que les sorts officiels du champion sont hydratés avant l'envoi à Gemini
    const hydratedChamp = (await riotDataService.fetchChampionDetailedSpells(champion.id)) || champion;

    try {
      const response = await fetch('/api/gemini/exotic-builds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          champion: hydratedChamp,
          role,
          allies: draft.allies,
          enemies: draft.enemies,
          compAnalysis,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !Array.isArray(data.builds) || data.builds.length === 0) {
        const carryVariant = buildEngine.resolveCarryVariant(hydratedChamp, role);
        const skillPriority = hydratedChamp.skillPriorityDefault || riotDataService.inferSkillPriority(hydratedChamp);
        const skillOrder = buildEngine.generateSkillOrderFromPriority(skillPriority);
        const fallback = buildEngine.createBrokenPreviewBuild(
          hydratedChamp,
          role,
          draft,
          compAnalysis,
          carryVariant,
          skillOrder
        );
        return {
          build: fallback,
          error: data.error || 'Clé Gemini serveur indisponible : aperçu theorycraft local conservé.',
        };
      }

      const mapped = this.mapRawBrokenBuildToLoLBuild(hydratedChamp, role, draft, compAnalysis, data.builds[0]);
      BROKEN_BUILD_CACHE[cacheKey] = mapped;
      return { build: mapped };
    } catch (err: any) {
      const carryVariant = buildEngine.resolveCarryVariant(hydratedChamp, role);
      const skillPriority = hydratedChamp.skillPriorityDefault || riotDataService.inferSkillPriority(hydratedChamp);
      const skillOrder = buildEngine.generateSkillOrderFromPriority(skillPriority);
      const fallback = buildEngine.createBrokenPreviewBuild(
        hydratedChamp,
        role,
        draft,
        compAnalysis,
        carryVariant,
        skillOrder
      );
      return {
        build: fallback,
        error: err?.message || 'Serveur Gemini injoignable.',
      };
    }
  }

  private mapRawBrokenBuildToLoLBuild(
    champion: LoLChampion,
    role: LoLRole,
    draft: DraftState,
    analysis: CompAnalysis,
    raw: any
  ): LoLBuild {
    const carryVariant = buildEngine.resolveCarryVariant(champion, role);
    const profile = buildEngine.analyzeChampionArchetypeProfile(champion, role);
    const enemyLaner = draft.enemies[role];

    // Starter strictement conforme au rôle (Support = Atlas, Jungle = Familier, jamais Doran en Jungle)
    let starter = riotDataService.getItemById(raw.starterItemName);
    if (role === 'SUPPORT') {
      starter = riotDataService.getItemById('3865')!;
    } else if (role === 'JUNGLE') {
      if (!starter || !starter.isJunglePet) {
        starter = buildEngine.selectStarterItem(champion, role, 'BROKEN_AI', carryVariant, enemyLaner);
      }
    } else if (!starter || !starter.isStarter || starter.isJunglePet || starter.id === '3865') {
      starter = buildEngine.selectStarterItem(champion, role, 'BROKEN_AI', carryVariant, enemyLaner);
    }

    // Évolution de quête Support obligatoire si rôle SUPPORT
    let supportQuestItem: LoLItem | undefined;
    if (role === 'SUPPORT') {
      const candidateEvo = raw.supportQuestItemName ? riotDataService.getItemById(raw.supportQuestItemName) : undefined;
      supportQuestItem =
        candidateEvo && candidateEvo.isSupportQuestEvolution
          ? candidateEvo
          : buildEngine.selectSupportQuestEvolution(champion, 'BROKEN_AI', profile, analysis);
    }

    let boots = riotDataService.getItemById(raw.bootsName);
    if (!boots || !boots.isBoots) {
      boots = buildEngine.selectOptimalBoots(champion, role, 'BROKEN_AI', carryVariant, analysis, enemyLaner);
    }

    // Mapper les objets demandés puis valider/normaliser via les garde-fous du buildEngine
    const rawNames = [...(raw.coreItemNames || []), ...(raw.lateItemNames || [])];
    const resolvedRawItems = rawNames
      .map((name: string) => riotDataService.getItemById(name))
      .filter((item): item is LoLItem => Boolean(item));

    const targetCount = role === 'SUPPORT' ? 5 : 6;
    const chosen = buildEngine.validateAndNormalizeBuildItems(
      resolvedRawItems,
      champion,
      role,
      analysis,
      supportQuestItem
    );

    const situationalItems = (raw.situationalItemNames || [])
      .map((n: string) => riotDataService.getItemById(n))
      .filter((i: LoLItem | undefined): i is LoLItem => Boolean(i && !i.isBoots && !i.isStarter && !i.isSupportQuestEvolution))
      .slice(0, 3);

    const primaryTreeKey: RuneTreeKey = (['Precision', 'Domination', 'Sorcery', 'Resolve', 'Inspiration'].includes(
      raw.primaryTree
    )
      ? raw.primaryTree
      : 'Domination') as RuneTreeKey;
    const tree = RUNE_TREES_META[primaryTreeKey] || RUNE_TREES_META.Domination;
    const keystone =
      tree.keystones.find(k => k.name.toLowerCase().includes((raw.primaryKeystoneName || '').toLowerCase())) ||
      tree.keystones[0];

    const secTreeKey: RuneTreeKey = (['Precision', 'Domination', 'Sorcery', 'Resolve', 'Inspiration'].includes(
      raw.secondaryTree
    ) && raw.secondaryTree !== primaryTreeKey
      ? raw.secondaryTree
      : primaryTreeKey === 'Precision'
      ? 'Resolve'
      : 'Precision') as RuneTreeKey;
    const secTree = RUNE_TREES_META[secTreeKey] || RUNE_TREES_META.Resolve;

    const defaultPriority = champion.skillPriorityDefault || riotDataService.inferSkillPriority(champion);
    let skillOrder = buildEngine.generateSkillOrderFromPriority(defaultPriority);
    if (Array.isArray(raw.skillOrder) && raw.skillOrder.length >= 18) {
      skillOrder = raw.skillOrder
        .slice(0, 18)
        .map((k: string) => (['Q', 'W', 'E', 'R'].includes(k) ? k : 'Q') as 'Q' | 'W' | 'E' | 'R');
    }

    const gameSpecificItems = buildEngine.buildGameSpecificItems(champion, 'BROKEN_AI', carryVariant, analysis);
    const buyPriority = buildEngine.buildBuyPriority(starter, boots, chosen, 'BROKEN_AI', analysis, supportQuestItem);

    const title =
      raw.title && raw.title.includes(champion.name) ? raw.title : `${raw.title || 'Build Broken'} (${champion.name})`;

    return {
      id: `${champion.id}-broken-ai-${role.toLowerCase()}`,
      type: 'BROKEN_AI',
      viabilityGroup: 'AI',
      badgeLabel: 'BUILD 6 : BROKEN IA',
      title,
      tagline: raw.tagline || 'Abus mécanique généré sur le kit officiel.',
      mechanicAbused: raw.mechanicAbused || raw.tagline,
      description: raw.description || `Synergie cassée exploitant les ratios et passifs de ${champion.name}.`,
      winCondition: raw.winCondition || 'Déclencher le combo broken dès votre premier pic d\'objet.',
      powerSpikes:
        Array.isArray(raw.powerSpikes) && raw.powerSpikes.length > 0
          ? raw.powerSpikes
          : ['1er Objet Broken', 'Niveau 6', `Full Build ${targetCount} Objets + Botte`],
      starterItems: [starter],
      supportQuestItem,
      boots,
      coreItems: chosen.slice(0, 3),
      lateItems: chosen.slice(3, targetCount),
      fullItems: chosen.slice(0, targetCount),
      situationalItems,
      buyPriority,
      gameSpecificItems,
      runes: {
        primaryTree: primaryTreeKey,
        primaryKeystone: keystone,
        primarySlots: tree.slots.slice(0, 3),
        secondaryTree: secTreeKey,
        secondarySlots: secTree.slots.slice(0, 2),
        shards: DEFAULT_SHARDS,
      },
      skillOrder,
      coachNotes: {
        earlyPlan: raw.earlyPlan || `Sécurisez vos ressources jusqu'au 1er back pour amorcer la mécanique ${title}.`,
        matchupPlan: raw.matchupPlan || `Exploitez l'effet de surprise sur votre vis-à-vis en ${role}.`,
        teamfightPlan: raw.teamfightPlan || `Cherchez l'ouverture qui maximise votre combo principal.`,
        combo: raw.comboTip || `Enchaînez vos sorts pour déclencher le proc d'objet clé.`,
        warningTrap: raw.warningTrap || `Ne forcez pas sans vos délais de récupération critiques.`,
      },
      geminiTips: {
        combo: raw.comboTip || '',
        synergyHook: raw.mechanicAbused || '',
        warningTrap: raw.warningTrap || '',
      },
      isAiGenerated: true,
    };
  }

  /**
   * Recommandations de draft complètes avec diagnostic de niveau Coach des Worlds
   */
  async getDraftSuggestionsWithDiagnosis(
    playerRole: LoLRole,
    allies: DraftState['allies'],
    enemies: DraftState['enemies'],
    bans: DraftState['bans']
  ): Promise<{ suggestions: DraftSuggestion[]; diagnosis: CoachDraftDiagnosis }> {
    const unavailableIds = new Set<string>();
    Object.values(allies).forEach(c => {
      if (c) unavailableIds.add(c.id);
    });
    Object.values(enemies).forEach(c => {
      if (c) unavailableIds.add(c.id);
    });
    (bans.blue || []).forEach(c => {
      if (c) unavailableIds.add(c.id);
    });
    (bans.red || []).forEach(c => {
      if (c) unavailableIds.add(c.id);
    });

    try {
      const response = await fetch('/api/gemini/draft-recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerRole, allies, enemies, bans }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.suggestions && Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          const mapped = this.mapRawSuggestions(data.suggestions, unavailableIds, playerRole, enemies, allies);
          if (mapped.length >= 3) {
            const diagnosis: CoachDraftDiagnosis =
              data.diagnosis || coachEngine.generateWorldsDraftAnalysis(playerRole, allies, enemies, bans).diagnosis;
            return { suggestions: mapped, diagnosis };
          }
        }
      }
    } catch (err) {
      console.warn('Draft suggestions proxy indisponible, fallback Coach Worlds:', err);
    }

    return coachEngine.generateWorldsDraftAnalysis(playerRole, allies, enemies, bans);
  }

  async getDraftSuggestions(
    playerRole: string,
    allies: DraftState['allies'],
    enemies: DraftState['enemies'],
    bans: DraftState['bans']
  ): Promise<DraftSuggestion[]> {
    const result = await this.getDraftSuggestionsWithDiagnosis(playerRole as LoLRole, allies, enemies, bans);
    return result.suggestions;
  }

  private mapRawSuggestions(
    rawList: any[],
    unavailableIds: Set<string>,
    playerRole: string,
    enemies?: DraftState['enemies'],
    allies?: DraftState['allies']
  ): DraftSuggestion[] {
    const suggestions: DraftSuggestion[] = [];
    for (const item of rawList) {
      const champ = riotDataService.getChampionById(item.championName);
      if (champ && !unavailableIds.has(champ.id)) {
        let hook = item.exoticBuildHook;
        if (!hook || hook.toLowerCase() === 'none' || hook.length < 5) {
          const theory =
            CHAMPION_THEORIES[champ.name] ||
            CHAMPION_THEORIES[champ.id] ||
            generateDynamicExoticTheory(champ.name, playerRole as any, champ.tags, champ.stats);
          hook = item.synergyType === 'EXOTIC_CHEESE' ? theory.signatureCheese.title : theory.exoticViable.title;
        }

        suggestions.push({
          champion: champ,
          score: item.score || 95,
          tier: item.tier || (item.score >= 96 ? 'S+' : 'S'),
          reason: item.reason || 'Pick d\'élite recommandé par le Head Coach.',
          synergyType: item.synergyType || 'COUNTER',
          winCondition: item.winCondition,
          lanePhasePlan: item.lanePhasePlan,
          teamfightRole: item.teamfightRole,
          coachWarning: item.coachWarning,
          exoticBuildHook: hook,
          keyMatchupAdvantage: item.keyMatchupAdvantage,
        });
      }
    }
    return suggestions.length >= 3
      ? suggestions
      : coachEngine.generateWorldsDraftAnalysis(
          playerRole as LoLRole,
          allies || { TOP: null, JUNGLE: null, MID: null, BOTTOM: null, SUPPORT: null },
          enemies || { TOP: null, JUNGLE: null, MID: null, BOTTOM: null, SUPPORT: null },
          { blue: [], red: [] }
        ).suggestions;
  }
}

export const geminiService = new GeminiService();
