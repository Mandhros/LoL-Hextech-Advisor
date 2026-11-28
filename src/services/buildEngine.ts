/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  LoLChampion,
  LoLBuild,
  DraftState,
  CompAnalysis,
  LoLItem,
  LoLRole,
  BuildType,
  BuyPriorityStep,
  GameSpecificItemRecommendation,
  BuildScoreBreakdown,
  ItemThreatTag,
} from '../types/lol';
import { riotDataService, createEmptyStatVector } from './riotDataService';
import { RUNE_TREES_META, DEFAULT_SHARDS } from '../data/starterRunes';
import { CHAMPION_THEORIES, generateDynamicExoticTheory } from '../data/championTheories';

const HEALER_CHAMPIONS = new Set([
  'Aatrox', 'Briar', 'DrMundo', 'Fiora', 'Illaoi', 'Kayn', 'Maokai', 'Nami',
  'Olaf', 'Renekton', 'Senna', 'Soraka', 'Swain', 'Sylas', 'Vladimir',
  'Warwick', 'Yuumi', 'Zac', 'Milio', 'Sona', 'Seraphine', 'Darius', 'Trundle',
]);

const SHIELDER_CHAMPIONS = new Set([
  'Janna', 'Karma', 'Lulu', 'Lux', 'Milio', 'Mordekaiser', 'Nautilus', 'Orianna',
  'Rell', 'Seraphine', 'Sett', 'Shen', 'Skarner', 'TahmKench', 'Thresh', 'Udyr',
  'Vi', 'Yasuo', 'Yone', 'Ivern', 'Rakan', 'LeeSin',
]);

const HEAVY_CC_CHAMPIONS = new Set([
  'Nautilus', 'Thresh', 'Malphite', 'Zac', 'Leona', 'Morgana', 'Amumu', 'Sejuani',
  'Alistar', 'Maokai', 'Lissandra', 'Malzahar', 'Skarner', 'Rell', 'Galio', 'Vi',
  'Ashe', 'Lux', 'Neeko', 'Braum', 'Annie', 'Veigar',
]);

const CRIT_CHAMPIONS = new Set([
  'Jinx', 'Caitlyn', 'Aphelios', 'Yasuo', 'Yone', 'Tryndamere', 'Tristana',
  'Sivir', 'Xayah', 'Draven', 'Ashe', 'Twitch', 'Kindred', 'Nilah', 'Jhin', 'Lucian',
]);

const POKE_CHAMPIONS = new Set([
  'Xerath', 'Lux', 'Ziggs', 'Velkoz', 'Jayce', 'Ezreal', 'Hwei', 'Varus',
  'Zoe', 'Nidalee', 'Caitlyn', 'KogMaw', 'Corki',
]);

export interface ScoredItemDetail {
  item: LoLItem;
  total: number;
  kitAffinity: number;
  goldEfficiency: number;
  draftCounter: number;
  allySynergy: number;
  roleFit: number;
}

export class BuildEngine {
  /**
   * Analyse complète de la composition alliée et ennemie (dégâts, frontline, menaces spécifiques)
   */
  analyzeComp(draft: DraftState): CompAnalysis {
    const enemyChamps = Object.values(draft.enemies).filter(Boolean) as LoLChampion[];
    const allyChamps = Object.values(draft.allies).filter(Boolean) as LoLChampion[];

    let enemyAd = 0;
    let enemyAp = 0;

    const heals: string[] = [];
    const shields: string[] = [];
    const tanks: string[] = [];
    const burstAssassins: string[] = [];
    const heavyCc: string[] = [];
    const crits: string[] = [];
    const poke: string[] = [];

    for (const champ of enemyChamps) {
      const profile = champ.damageProfile || (champ.tags.includes('Mage') ? 'AP' : 'AD');
      if (profile === 'AP') enemyAp += 1.5;
      else if (profile === 'HYBRID') {
        enemyAd += 0.85;
        enemyAp += 0.85;
      } else {
        enemyAd += 1.5;
      }

      if (champ.tags.includes('Tank') || champ.stats.hpperlevel >= 105 && champ.tags.includes('Fighter')) {
        if (champ.tags.includes('Tank')) tanks.push(champ.name);
      }
      if (champ.tags.includes('Assassin')) burstAssassins.push(champ.name);
      if (HEALER_CHAMPIONS.has(champ.id)) heals.push(champ.name);
      if (SHIELDER_CHAMPIONS.has(champ.id)) shields.push(champ.name);
      if (HEAVY_CC_CHAMPIONS.has(champ.id) || champ.tags.includes('Tank')) heavyCc.push(champ.name);
      if (CRIT_CHAMPIONS.has(champ.id)) crits.push(champ.name);
      if (POKE_CHAMPIONS.has(champ.id)) poke.push(champ.name);
    }

    const totalEnemyDmg = Math.max(1, enemyAd + enemyAp);
    const adPct = Math.round((enemyAd / totalEnemyDmg) * 100);
    const apPct = 100 - adPct;

    let allyAd = 0;
    let allyAp = 0;
    let allyFrontlineCount = 0;
    for (const ally of allyChamps) {
      const profile = ally.damageProfile || (ally.tags.includes('Mage') ? 'AP' : 'AD');
      if (profile === 'AP') allyAp += 1.5;
      else if (profile === 'HYBRID') {
        allyAd += 0.85;
        allyAp += 0.85;
      } else {
        allyAd += 1.5;
      }
      if (ally.tags.includes('Tank')) allyFrontlineCount += 1;
      else if (ally.tags.includes('Fighter')) allyFrontlineCount += 0.5;
    }
    const totalAllyDmg = Math.max(1, allyAd + allyAp);
    const allyAdPct = Math.round((allyAd / totalAllyDmg) * 100);

    const uniqueCc = Array.from(new Set(heavyCc));

    return {
      enemyDamageSplit: {
        adPercentage: adPct,
        apPercentage: apPct,
        truePercentage: tanks.length > 0 || enemyChamps.some(c => ['Vayne', 'Fiora', 'Camille', 'Darius', 'Velkoz', 'Gwen'].includes(c.id)) ? 8 : 4,
      },
      allyDamageSplit: {
        adPercentage: allyAdPct,
        apPercentage: 100 - allyAdPct,
      },
      allyFrontlineCount,
      allyNeedsFrontline: allyFrontlineCount < 1.5,
      enemyThreats: {
        heavyCc: uniqueCc.length >= 2,
        heavyPoke: poke.length >= 2,
        heavyDive: burstAssassins.length >= 2,
        heavyTank: tanks.length >= 2,
        assassinBursts: burstAssassins.length >= 1,
        heavyHeal: heals.length >= 1,
        heavyShield: shields.length >= 2,
        heavyCrit: crits.length >= 2,
      },
      detectedEnemyThreatsDetailed: {
        heals,
        shields,
        tanks,
        burstAssassins,
        heavyCc: uniqueCc,
        crits,
        poke,
      },
      allySynergies: [
        allyAdPct >= 70
          ? 'Équipe très physique : réduisez l\'armure ennemie ou apportez des dégâts magiques hybrides.'
          : allyAdPct <= 30
          ? 'Équipe très magique : punissez les objets RM ennemis ou apportez du DPS physique.'
          : 'Équilibre AD/AP sain : force l\'adversaire à acheter des défenses mixtes.',
        allyFrontlineCount < 1.5
          ? 'Frontline légère : privilégiez les PV, le tempo ou le peel en teamfight.'
          : 'Frontline solide disponible pour absorber l\'engage et protéger les carrys.',
        'Contrôle d\'objectifs neutres (Larves du Néant / Dragons / Baron)',
      ],
      suggestedFocus:
        tanks.length >= 2
          ? `Priorité Pénétration & % PV Max contre ${tanks.slice(0, 2).join(' & ')}.`
          : adPct >= 65
          ? `Équipe adverse à ${adPct}% AD : priorisez Armure et Coques en acier.`
          : apPct >= 65
          ? `Équipe adverse à ${apPct}% AP : priorisez Résistance Magique et Sandales de Mercure.`
          : heals.length >= 2
          ? `Forte régénération adverse (${heals.slice(0, 2).join(', ')}) : prévoir un anti-soin rapide.`
          : 'Composition équilibrée : maximisez votre pic de puissance Core 2 items.',
    };
  }

  getRoleLabelFr(role: LoLRole): string {
    switch (role) {
      case 'TOP': return 'Toplane';
      case 'JUNGLE': return 'Jungle';
      case 'MID': return 'Midlane';
      case 'BOTTOM': return 'Botlane / ADC';
      case 'SUPPORT': return 'Support';
      default: return role;
    }
  }

  /**
   * Détermine si le Build 2 (Carry) doit être ADC (AD/Crit/On-hit) ou APC (AP/Burst/Mage)
   */
  resolveCarryVariant(champion: LoLChampion, role: LoLRole): 'ADC' | 'APC' {
    if (champion.damageProfile === 'AP') return 'APC';
    if (champion.damageProfile === 'AD') return 'ADC';
    if (champion.tags.includes('Marksman') || role === 'BOTTOM') {
      return champion.id === 'Ziggs' || champion.id === 'Seraphine' || champion.id === 'Veigar' ? 'APC' : 'ADC';
    }
    return champion.tags.includes('Mage') ? 'APC' : 'ADC';
  }

  /**
   * Génère un ordre de montée de sorts exact de niveau 1 à 18 depuis la priorité [1er, 2e, 3e]
   */
  generateSkillOrderFromPriority(priority: ('Q' | 'W' | 'E')[]): ('Q' | 'W' | 'E' | 'R')[] {
    const [p1 = 'Q', p2 = 'E', p3 = 'W'] = priority;
    return [
      p1, p2, p3,
      p1, p1, 'R',
      p1, p2, p1,
      p2, 'R', p2,
      p2, p3, p3,
      'R', p3, p3,
    ];
  }

  /**
   * Calcule le score mathématique détaillé d'un objet Riot pour un archétype, un champion et la draft en cours
   */
  scoreItemForArchetype(
    item: LoLItem,
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis
  ): ScoredItemDetail {
    const v = item.statVector || createEmptyStatVector();
    const isManaless = champion.stats.mp === 0;
    const isApChamp = champion.damageProfile === 'AP' || (archetype === 'CARRY' && carryVariant === 'APC');
    const isHybridChamp = champion.damageProfile === 'HYBRID';
    const isMarksman = champion.tags.includes('Marksman') || (archetype === 'CARRY' && carryVariant === 'ADC');
    const isAssassin = champion.tags.includes('Assassin');
    const isEnchanter = champion.tags.includes('Support') && !champion.tags.includes('Tank') && role === 'SUPPORT';

    // 1. Kit Affinity (0 - 45)
    let kitAffinity = 0;

    // Pénalité stricte pour les stats inutilisables
    if (isManaless && v.mana > 0) kitAffinity -= 35;
    if (role !== 'SUPPORT' && v.hsp > 0 && !['Ivern', 'Karma', 'Lux', 'Seraphine'].includes(champion.id)) {
      kitAffinity -= 20;
    }

    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') {
        kitAffinity += v.ap * 0.34 + v.magicPen * 0.55 + v.flatMagicPen * 1.1 + v.ah * 0.35;
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0) kitAffinity -= 45;
        if (v.hp > 0 && v.ap === 0) kitAffinity -= 40;
        if (v.as > 0 && v.ap > 0 && ['Azir', 'Kayle', 'Diana', 'Gwen', 'Teemo', 'Kaisa', 'Ekko', 'Mordekaiser'].includes(champion.id)) {
          kitAffinity += 14;
        }
      } else {
        // ADC
        kitAffinity += v.ad * 0.45 + v.crit * 0.72 + v.as * 0.38 + v.armorPen * 0.48 + v.lifesteal * 0.6;
        if (isAssassin && v.lethality > 0) kitAffinity += v.lethality * 0.7;
        if (v.ap > 0 && !isHybridChamp) kitAffinity -= 45;
        if (v.hp > 250 && v.ad < 35) kitAffinity -= 30;
      }
    } else if (archetype === 'BRUISER') {
      if (isApChamp) {
        kitAffinity += v.ap * 0.25 + v.hp * 0.045 + v.ah * 0.45 + v.magicPen * 0.25;
        if (v.hp === 0 && v.armor === 0 && v.mr === 0) kitAffinity -= 18;
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0) kitAffinity -= 45;
      } else {
        kitAffinity += v.ad * 0.38 + v.hp * 0.045 + v.ah * 0.45 + v.armor * 0.28 + v.mr * 0.28 + v.lifesteal * 0.4;
        if (v.crit > 0 && !['Yasuo', 'Yone', 'Tryndamere', 'Garen'].includes(champion.id)) kitAffinity -= 22;
        if (v.hp === 0 && v.armor === 0 && v.mr === 0 && v.lifesteal === 0) kitAffinity -= 18;
        if (v.ap > 0 && !isHybridChamp) kitAffinity -= 45;
      }
    } else if (archetype === 'TANK') {
      kitAffinity += v.hp * 0.045 + v.armor * 0.55 + v.mr * 0.55 + v.ah * 0.25;
      if (v.armor === 0 && v.mr === 0 && v.hp < 350) kitAffinity -= 45;
      if (v.crit > 0 || v.lethality > 0) kitAffinity -= 50;
      if (v.ad > 30 || v.ap > 40) kitAffinity -= 35;
      // Prioriser un objet de waveclear Sunfire/Hollow en jungle/top
      if ((role === 'TOP' || role === 'JUNGLE') && (item.id === '3068' || item.id === '6664' || item.description.toLowerCase().includes('immolation'))) {
        kitAffinity += 12;
      }
    } else {
      // META PURE : score adapté au vrai profil naturel du champion
      if (isEnchanter) {
        kitAffinity += v.hsp * 1.4 + v.ap * 0.22 + v.ah * 0.55 + v.mana * 0.015;
        if (v.ad > 0 || v.crit > 0) kitAffinity -= 45;
      } else if (champion.tags.includes('Tank') && !champion.tags.includes('Fighter')) {
        kitAffinity += v.hp * 0.042 + v.armor * 0.52 + v.mr * 0.52 + v.ah * 0.28;
        if (v.ad > 35 || v.ap > 60) kitAffinity -= 30;
      } else if (isApChamp) {
        kitAffinity += v.ap * 0.30 + v.magicPen * 0.45 + v.flatMagicPen * 0.8 + v.ah * 0.42 + v.hp * 0.02;
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0) kitAffinity -= 45;
      } else if (isMarksman) {
        kitAffinity += v.ad * 0.42 + v.crit * 0.65 + v.as * 0.4 + v.armorPen * 0.45 + v.lifesteal * 0.5;
        if (v.ap > 0 && !isHybridChamp) kitAffinity -= 40;
      } else if (isAssassin && !champion.tags.includes('Fighter')) {
        kitAffinity += v.ad * 0.44 + v.lethality * 0.95 + v.ah * 0.45 + v.armorPen * 0.4;
        if (v.ap > 0 || v.crit > 0) kitAffinity -= 30;
      } else {
        // Fighter / Bruiser / Skirmisher
        if (['Yasuo', 'Yone', 'Tryndamere', 'MasterYi'].includes(champion.id)) {
          kitAffinity += v.ad * 0.42 + v.crit * 0.72 + v.as * 0.45 + v.lifesteal * 0.55 + v.hp * 0.02;
          if (v.ap > 0) kitAffinity -= 40;
        } else {
          kitAffinity += v.ad * 0.40 + v.hp * 0.036 + v.ah * 0.42 + v.armor * 0.2 + v.lifesteal * 0.4;
          if (v.ap > 0 && !isHybridChamp) kitAffinity -= 45;
        }
      }
    }

    // 2. Gold Efficiency (0 - 20)
    const rawEff = item.goldEfficiency ?? 100;
    const goldEfficiency = Math.max(0, Math.min(20, (rawEff / 120) * 18));

    // 3. Draft Counter Score (0 - 25)
    let draftCounter = 0;
    const adShare = analysis.enemyDamageSplit.adPercentage / 100;
    const apShare = analysis.enemyDamageSplit.apPercentage / 100;

    if (v.armor > 0) draftCounter += v.armor * 0.22 * adShare;
    if (v.mr > 0) draftCounter += v.mr * 0.24 * apShare;

    const tags = item.threatTags || [];
    if (analysis.enemyThreats.heavyTank && tags.includes('ANTI_TANK')) draftCounter += 11;
    if (analysis.enemyThreats.heavyHeal && tags.includes('ANTI_HEAL')) draftCounter += 8;
    if (analysis.enemyThreats.heavyShield && tags.includes('ANTI_SHIELD')) draftCounter += 7;
    if (analysis.enemyThreats.assassinBursts && tags.includes('ANTI_BURST')) draftCounter += 8;
    if (analysis.enemyThreats.heavyCrit && tags.includes('ANTI_CRIT')) draftCounter += 8;

    // 4. Ally Synergy (0 - 10)
    let allySynergy = 4;
    if (role === 'SUPPORT' && (item.tags.includes('Aura') || v.hsp > 0 || item.id === '3190' || item.id === '3107')) {
      allySynergy += 6;
    }
    if ((analysis.allyDamageSplit?.adPercentage || 50) >= 65 && (item.id === '3071' || item.id === '3025')) {
      allySynergy += 4;
    }

    // 5. Role Fit (0 - 15)
    let roleFit = 8;
    if (role === 'SUPPORT') {
      if (item.gold <= 2600) roleFit += 6;
      else if (item.gold >= 3200) roleFit -= 6;
    } else if (role === 'JUNGLE') {
      if (v.msPct > 0 || v.msFlat > 0 || v.ah > 0) roleFit += 4;
    } else if (role === 'TOP') {
      if (v.hp > 0 || v.lifesteal > 0 || v.armor > 0 || v.mr > 0) roleFit += 4;
    } else if (role === 'MID') {
      if (v.ah > 0 || v.lethality > 0 || v.flatMagicPen > 0 || v.ap > 0) roleFit += 4;
    } else if (role === 'BOTTOM') {
      if (v.as > 0 || v.crit > 0 || v.ad > 0) roleFit += 4;
    }

    const total = Math.round((kitAffinity + goldEfficiency + draftCounter + allySynergy + roleFit) * 10) / 10;

    return {
      item,
      total,
      kitAffinity: Math.round(kitAffinity * 10) / 10,
      goldEfficiency: Math.round(goldEfficiency * 10) / 10,
      draftCounter: Math.round(draftCounter * 10) / 10,
      allySynergy: Math.round(allySynergy * 10) / 10,
      roleFit: Math.round(roleFit * 10) / 10,
    };
  }

  /**
   * Sélectionne 6 objets distincts optimaux + calcule le breakdown de score moyen du build
   */
  private pickSixOptimalItems(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis,
    preferredIds: string[] = []
  ): { fullItems: LoLItem[]; situational: LoLItem[]; scoreBreakdown: BuildScoreBreakdown } {
    const pool = riotDataService.getCompletedLegendaryItems();
    const scored = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, archetype, carryVariant, analysis))
      .sort((a, b) => b.total - a.total);

    const chosen: ScoredItemDetail[] = [];
    const chosenIds = new Set<string>();
    let hasPenItem = false;

    const tryAdd = (detail: ScoredItemDetail | undefined) => {
      if (!detail || chosenIds.has(detail.item.id)) return false;
      const v = detail.item.statVector;
      // Éviter de cumuler 2 items % pénétration d'armure/magique incompatibles
      const isPctPen = (v?.armorPen || 0) >= 25 || (v?.magicPen || 0) >= 25;
      if (isPctPen && hasPenItem) return false;

      chosen.push(detail);
      chosenIds.add(detail.item.id);
      if (isPctPen) hasPenItem = true;
      return true;
    };

    // 1. Respecter les items signature si leur score reste cohérent pour l'archétype
    for (const prefId of preferredIds) {
      const match = scored.find(s => s.item.id === prefId);
      if (match && match.kitAffinity > 0) {
        tryAdd(match);
      }
      if (chosen.length >= 3) break;
    }

    // 2. Compléter jusqu'à exactement 6 objets complets par score décroissant
    for (const candidate of scored) {
      if (chosen.length >= 6) break;
      tryAdd(candidate);
    }

    // Sécurité si catalogue restreint
    const fallbackAll = riotDataService.getAllItems().filter(i => !i.isBoots && !i.isStarter && i.gold >= 1500);
    for (const fb of fallbackAll) {
      if (chosen.length >= 6) break;
      if (!chosenIds.has(fb.id)) {
        chosenIds.add(fb.id);
        chosen.push(this.scoreItemForArchetype(fb, champion, role, archetype, carryVariant, analysis));
      }
    }

    const situational = scored
      .filter(s => !chosenIds.has(s.item.id))
      .slice(0, 3)
      .map(s => s.item);

    const count = Math.max(1, chosen.length);
    const sum = chosen.reduce(
      (acc, c) => ({
        total: acc.total + c.total,
        kit: acc.kit + c.kitAffinity,
        goldEff: acc.goldEff + c.goldEfficiency,
        counter: acc.counter + c.draftCounter,
        ally: acc.ally + c.allySynergy,
        role: acc.role + c.roleFit,
        rawEff: acc.rawEff + (c.item.goldEfficiency || 100),
      }),
      { total: 0, kit: 0, goldEff: 0, counter: 0, ally: 0, role: 0, rawEff: 0 }
    );

    return {
      fullItems: chosen.map(c => c.item).slice(0, 6),
      situational,
      scoreBreakdown: {
        totalScore: Math.round((sum.total / count) * 10) / 10,
        kitAffinity: Math.round((sum.kit / count) * 10) / 10,
        goldEfficiency: Math.round((sum.goldEff / count) * 10) / 10,
        draftCounter: Math.round((sum.counter / count) * 10) / 10,
        allySynergy: Math.round((sum.ally / count) * 10) / 10,
        roleFit: Math.round((sum.role / count) * 10) / 10,
        avgItemGoldEfficiency: Math.round(sum.rawEff / count),
      },
    };
  }

  /**
   * Sélectionne la botte optimale (1 botte dédiée) selon l'archétype et la composition adverse
   */
  selectOptimalBoots(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis
  ): LoLItem {
    const adPct = analysis.enemyDamageSplit.adPercentage;
    const heavyCc = analysis.enemyThreats.heavyCc;

    if (archetype === 'TANK') {
      return heavyCc || adPct < 52
        ? riotDataService.getItemById('3111')! // Mercures
        : riotDataService.getItemById('3047')!; // Coques en acier
    }
    if (archetype === 'BRUISER') {
      if (heavyCc || adPct < 45) return riotDataService.getItemById('3111')!;
      if (adPct >= 58) return riotDataService.getItemById('3047')!;
      return riotDataService.getItemById('3158') || riotDataService.getItemById('3047')!;
    }
    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') return riotDataService.getItemById('3020')!; // Sorcier
      return riotDataService.getItemById('3006')!; // Berserker
    }
    // META
    if (role === 'SUPPORT') {
      return champion.tags.includes('Tank')
        ? riotDataService.getItemById('3047')!
        : riotDataService.getItemById('3158')!;
    }
    if (champion.damageProfile === 'AP') return riotDataService.getItemById('3020')!;
    if (champion.tags.includes('Marksman') || ['Yasuo', 'Yone', 'Tryndamere', 'MasterYi'].includes(champion.id)) {
      return riotDataService.getItemById('3006')!;
    }
    if (heavyCc) return riotDataService.getItemById('3111')!;
    if (adPct >= 60) return riotDataService.getItemById('3047')!;
    return riotDataService.getItemById('3158') || riotDataService.getItemById('3047')!;
  }

  /**
   * Sélectionne le Starter adapté à la lane et au profil du champion
   */
  selectStarterItem(champion: LoLChampion, role: LoLRole, archetype: BuildType, carryVariant: 'ADC' | 'APC'): LoLItem {
    if (role === 'SUPPORT') {
      return riotDataService.getItemById('3865') || riotDataService.getItemById('1054')!;
    }
    if (role === 'JUNGLE') {
      return archetype === 'TANK' || archetype === 'BRUISER'
        ? riotDataService.getItemById('1102') || riotDataService.getItemById('1101')!
        : riotDataService.getItemById('1101') || riotDataService.getItemById('1102')!;
    }
    if (archetype === 'TANK') return riotDataService.getItemById('1054')!; // Bouclier de Doran
    if ((archetype === 'CARRY' && carryVariant === 'APC') || (archetype === 'META' && champion.damageProfile === 'AP')) {
      return riotDataService.getItemById('1056')!; // Anneau de Doran
    }
    return riotDataService.getItemById('1055')!; // Lame de Doran
  }

  /**
   * Génère la catégorie "Objets Spécifiques à cette Game" selon les champions adverses présents dans la draft
   */
  buildGameSpecificItems(
    champion: LoLChampion,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis
  ): GameSpecificItemRecommendation[] {
    const threats = analysis.detectedEnemyThreatsDetailed;
    const isApBuild =
      archetype === 'CARRY'
        ? carryVariant === 'APC'
        : archetype === 'TANK'
        ? false
        : champion.damageProfile === 'AP';
    const isTankBuild = archetype === 'TANK';

    const recs: GameSpecificItemRecommendation[] = [];

    if (threats?.heals && threats.heals.length > 0) {
      const item = isTankBuild
        ? riotDataService.getItemById('3075')! // Cotte épineuse
        : isApBuild
        ? riotDataService.getItemById('3165') || riotDataService.getItemById('3916') || riotDataService.getItemById('3151')! // Morellonomicon
        : riotDataService.getItemById('3033') || riotDataService.getItemById('6609') || riotDataService.getItemById('3036')!; // Rappel mortel / Épée dentelée
      if (item) {
        recs.push({
          category: 'Anti-Soin (Hémorragie)',
          threatTag: 'ANTI_HEAL',
          item,
          triggeredBy: threats.heals,
          reason: `Réduit de 40% la régénération de ${threats.heals.join(', ')}.`,
          priority: threats.heals.length >= 2 ? 'CRITIQUE' : 'HAUTE',
        });
      }
    }

    if (threats?.tanks && threats.tanks.length > 0) {
      const item = isTankBuild
        ? riotDataService.getItemById('3068')! // Cape solaire (% PV)
        : isApBuild
        ? riotDataService.getItemById('3135') || riotDataService.getItemById('3151')! // Bâton du vide / Liandry
        : riotDataService.getItemById('3036') || riotDataService.getItemById('3071') || riotDataService.getItemById('3153')!; // Dominik / Cleaver / BotRK
      if (item) {
        recs.push({
          category: 'Anti-Tank (% Pénétration / PV)',
          threatTag: 'ANTI_TANK',
          item,
          triggeredBy: threats.tanks,
          reason: `Indispensable pour percer l'armure et les PV massifs de ${threats.tanks.join(', ')}.`,
          priority: threats.tanks.length >= 2 ? 'CRITIQUE' : 'HAUTE',
        });
      }
    }

    if (threats?.shields && threats.shields.length > 0) {
      const item = isApBuild
        ? riotDataService.getItemById('4645')! // Flamme-ombre
        : riotDataService.getItemById('6695') || riotDataService.getItemById('3071')!; // Crochet de serpent / Cleaver
      if (item) {
        recs.push({
          category: 'Anti-Boucliers',
          threatTag: 'ANTI_SHIELD',
          item,
          triggeredBy: threats.shields,
          reason: `Casse ou punit les boucliers répétés de ${threats.shields.join(', ')}.`,
          priority: threats.shields.length >= 2 ? 'HAUTE' : 'SITUATIONNELLE',
        });
      }
    }

    if (threats?.burstAssassins && threats.burstAssassins.length > 0) {
      const item = isApBuild
        ? riotDataService.getItemById('3157')! // Zhonya
        : isTankBuild
        ? riotDataService.getItemById('3143') || riotDataService.getItemById('3075')!
        : riotDataService.getItemById('3053') || riotDataService.getItemById('3026') || riotDataService.getItemById('6333')!; // Sterak / Ange Gardien / Danse de la mort
      if (item) {
        recs.push({
          category: 'Survie Anti-Burst',
          threatTag: 'ANTI_BURST',
          item,
          triggeredBy: threats.burstAssassins,
          reason: `Empêche l'exécution instantanée par ${threats.burstAssassins.join(', ')}.`,
          priority: 'CRITIQUE',
        });
      }
    }

    if (threats?.heavyCc && threats.heavyCc.length >= 2) {
      const item = isApBuild
        ? riotDataService.getItemById('3102')! // Voile de la banshee
        : isTankBuild
        ? riotDataService.getItemById('3111')! // Sandales de Mercure
        : riotDataService.getItemById('3139') || riotDataService.getItemById('3111')!; // Cimeterre mercuriel / Mercures
      if (item) {
        recs.push({
          category: 'Anti-CC / Purge',
          threatTag: 'ANTI_CC',
          item,
          triggeredBy: threats.heavyCc.slice(0, 3),
          reason: `Neutralise les chaînes de contrôles initiées par ${threats.heavyCc.slice(0, 3).join(', ')}.`,
          priority: 'HAUTE',
        });
      }
    }

    if (threats?.crits && threats.crits.length >= 1) {
      const item = riotDataService.getItemById('3143') || riotDataService.getItemById('3110')!; // Randuin / Coeur gelé
      if (item && (isTankBuild || archetype === 'BRUISER')) {
        recs.push({
          category: 'Anti-Critiques',
          threatTag: 'ANTI_CRIT',
          item,
          triggeredBy: threats.crits,
          reason: `Réduit de 30% les coups critiques infligés par ${threats.crits.join(', ')}.`,
          priority: threats.crits.length >= 2 ? 'CRITIQUE' : 'HAUTE',
        });
      }
    }

    // Garantir au moins 2 recommandations contextuelles même si la draft ennemie est partielle
    if (recs.length === 0) {
      const defItem =
        analysis.enemyDamageSplit.apPercentage >= 55
          ? riotDataService.getItemById('6664') || riotDataService.getItemById('3102')!
          : riotDataService.getItemById('6333') || riotDataService.getItemById('3157')!;
      if (defItem) {
        recs.push({
          category: 'Adaptation Profil Dégâts',
          threatTag: 'ANTI_BURST',
          item: defItem,
          triggeredBy: ['Composition Adverse'],
          reason: `Sécurise votre survie contre le profil ${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP.`,
          priority: 'SITUATIONNELLE',
        });
      }
    }

    return recs.slice(0, 4);
  }

  /**
   * Construit l'ordre de priorité d'achat complet (Starter -> Bottes -> 6 Objets complets)
   */
  buildBuyPriority(
    starter: LoLItem,
    boots: LoLItem,
    fullItems: LoLItem[],
    archetype: BuildType,
    analysis: CompAnalysis
  ): BuyPriorityStep[] {
    const steps: BuyPriorityStep[] = [];
    if (starter) {
      steps.push({
        step: 1,
        phase: 'Départ',
        item: starter,
        reason: 'Tenue de lane et génération de ressources dès 0:00.',
        goldTarget: starter.gold,
      });
    }
    if (boots) {
      steps.push({
        step: 2,
        phase: 'Bottes',
        item: boots,
        reason:
          analysis.enemyThreats.heavyCc && boots.id === '3111'
            ? 'Ténacité vitale dès les premières escarmouches.'
            : 'Mobilité pour dodge, roam et tempo de lane.',
        goldTarget: boots.gold,
      });
    }
    const labels = [
      'Core #1 (1er Spike)',
      'Core #2 (Synergie)',
      'Core #3 (Pic Mid-Game)',
      'Slot #4 (Adaptation)',
      'Slot #5 (Scaling)',
      'Slot #6 (Cap Late Game)',
    ];
    const reasons = [
      'Premier pic de puissance majeur : change l\'issue des 1v1 et 2v2.',
      'Multiplie l\'efficacité du premier objet et sécurise les objectifs neutres.',
      archetype === 'TANK'
        ? 'Verrouille votre tenue en teamfight face aux carrys ennemis.'
        : 'Complète votre cœur offensif pour dominer les teamfights mid-game.',
      'Répond directement aux résistances ou soins adverses.',
      'Amplifie vos dégâts ou votre survie avant les combats de Baron.',
      'Finalise le Full Build 6 objets + 1 botte pour clore la partie.',
    ];

    fullItems.slice(0, 6).forEach((item, idx) => {
      steps.push({
        step: idx + 3,
        phase: labels[idx] || `Objet #${idx + 1}`,
        item,
        reason: reasons[idx] || 'Complète le build.',
        goldTarget: item.gold,
      });
    });

    return steps;
  }

  /**
   * Sélectionne les runes optimales selon l'archétype
   */
  private selectRunes(champion: LoLChampion, role: LoLRole, archetype: BuildType, carryVariant: 'ADC' | 'APC') {
    if (archetype === 'TANK') {
      const tree = RUNE_TREES_META.Resolve;
      const sec = RUNE_TREES_META.Precision;
      return {
        primaryTree: 'Resolve' as const,
        primaryKeystone: role === 'SUPPORT' || role === 'JUNGLE' ? tree.keystones[1] : tree.keystones[0],
        primarySlots: tree.slots.slice(1, 4),
        secondaryTree: 'Precision' as const,
        secondarySlots: [sec.slots[0], sec.slots[5]],
        shards: {
          offense: '+8 Accélération de compétence (ou +10% AS)',
          flex: '+10-180 PV selon niveau',
          defense: '+65 PV de base (+10-180 PV)',
        },
      };
    }

    if (archetype === 'BRUISER') {
      const isAp = champion.damageProfile === 'AP';
      const tree = isAp ? RUNE_TREES_META.Precision : RUNE_TREES_META.Precision;
      const sec = RUNE_TREES_META.Resolve;
      return {
        primaryTree: 'Precision' as const,
        primaryKeystone: tree.keystones[0], // Conquérant
        primarySlots: [tree.slots[0], tree.slots[2], tree.slots[5]],
        secondaryTree: 'Resolve' as const,
        secondarySlots: [sec.slots[1], sec.slots[3]],
        shards: DEFAULT_SHARDS,
      };
    }

    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') {
        const tree = RUNE_TREES_META.Sorcery;
        const sec = RUNE_TREES_META.Inspiration;
        return {
          primaryTree: 'Sorcery' as const,
          primaryKeystone: tree.keystones[0], // Comète
          primarySlots: [tree.slots[0], tree.slots[1], tree.slots[3]],
          secondaryTree: 'Inspiration' as const,
          secondarySlots: [sec.slots[1], sec.slots[2]],
          shards: DEFAULT_SHARDS,
        };
      }
      const tree = RUNE_TREES_META.Precision;
      const sec = RUNE_TREES_META.Inspiration;
      return {
        primaryTree: 'Precision' as const,
        primaryKeystone: tree.keystones[1], // PTA
        primarySlots: [tree.slots[0], tree.slots[2], tree.slots[4]],
        secondaryTree: 'Inspiration' as const,
        secondarySlots: [sec.slots[0], sec.slots[1]],
        shards: {
          offense: '+10% Vitesse d\'attaque',
          flex: '+9 Force Adaptative',
          defense: '+65 PV de base (+10-180 PV)',
        },
      };
    }

    // META
    if (champion.damageProfile === 'AP') {
      const tree = RUNE_TREES_META.Sorcery;
      const sec = RUNE_TREES_META.Inspiration;
      return {
        primaryTree: 'Sorcery' as const,
        primaryKeystone: role === 'SUPPORT' ? tree.keystones[2] : tree.keystones[0],
        primarySlots: [tree.slots[0], tree.slots[1], tree.slots[2]],
        secondaryTree: 'Inspiration' as const,
        secondarySlots: [sec.slots[1], sec.slots[2]],
        shards: DEFAULT_SHARDS,
      };
    }
    const tree = RUNE_TREES_META.Precision;
    const sec = RUNE_TREES_META.Resolve;
    return {
      primaryTree: 'Precision' as const,
      primaryKeystone: champion.tags.includes('Marksman') ? tree.keystones[1] : tree.keystones[0],
      primarySlots: [tree.slots[0], tree.slots[2], tree.slots[4]],
      secondaryTree: 'Resolve' as const,
      secondarySlots: [sec.slots[1], sec.slots[2]],
      shards: DEFAULT_SHARDS,
    };
  }

  /**
   * Génère les conseils Coach structurés pour un affichage second écran ultra-rapide
   */
  private createCoachNotes(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    draft: DraftState,
    analysis: CompAnalysis
  ) {
    const enemyLaner = draft.enemies[role];
    const theory =
      CHAMPION_THEORIES[champion.name] ||
      CHAMPION_THEORIES[champion.id] ||
      generateDynamicExoticTheory(champion.name, role, champion.tags, champion.stats);

    const earlyPlan =
      role === 'JUNGLE'
        ? `Clear optimisé vers le côté de votre carry prioritaire, contestez le Carapateur à 3:30 et surveillez les Larves à 6:00.`
        : role === 'SUPPORT'
        ? `Prenez le niveau 2 sur la 2e vague (3 mêlés + 3 mages) pour zoner la botlane adverse et poser la vision rivière à 2:45.`
        : `Jouez le push contrôlé sur les 3 premières vagues, gardez la vision rivière contre le gank à 3:15 et préparez votre 1er back vers 1100-1300 PO.`;

    const matchupPlan = enemyLaner
      ? `Face à ${enemyLaner.name} (${enemyLaner.damageProfile || enemyLaner.tags[0]}), punissez ses temps de recharge clés et adaptez vos échanges autour de son niveau 6.`
      : `Adversaire de ${this.getRoleLabelFr(role)} non révélé : gérez la vague au centre de la lane et priorisez le farm sans prise de risque inutile.`;

    const teamfightPlan =
      archetype === 'TANK'
        ? `Engagez ou peelez vos carrys en absorbant le focus (${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP).`
        : archetype === 'BRUISER'
        ? `Flanquez ou jouez la deuxième vague d'engage pour verrouiller les cibles prioritaires sans vous isoler.`
        : archetype === 'CARRY'
        ? `Positionnement strict derrière votre frontline : frappez la menace la plus proche avec votre DPS ${carryVariant} maximal.`
        : `Capitalisez sur votre pic 2 items lors des dragons et utilisez votre priorité de vague pour tourner le premier.`;

    const combo =
      archetype === 'TANK'
        ? theory.defenseCombo
        : archetype === 'CARRY'
        ? theory.offensiveCombo
        : theory.metaCombo;

    return {
      earlyPlan,
      matchupPlan,
      teamfightPlan,
      combo,
      warningTrap: theory.metaWarning,
    };
  }

  /**
   * Génère les 4 builds algorithmiques (1: Méta Pure, 2: ADC/APC, 3: Bruiser, 4: Tank)
   * + le Build 5 Broken IA (aperçu local avant clic Gemini) et marque le Build Recommandé pour la game
   */
  generateAllBuilds(champion: LoLChampion, draft: DraftState, role?: LoLRole): LoLBuild[] {
    const effectiveRole = role || draft.playerRole || 'TOP';
    const roleLabel = this.getRoleLabelFr(effectiveRole);
    const analysis = this.analyzeComp(draft);
    const carryVariant = this.resolveCarryVariant(champion, effectiveRole);
    const skillPriority = champion.skillPriorityDefault || riotDataService.inferSkillPriority(champion);
    const skillOrder = this.generateSkillOrderFromPriority(skillPriority);

    // Signatures d'items légendaires courants comme ancres si pertinentes
    const metaPrefs =
      champion.damageProfile === 'AP'
        ? ['6655', '4645', '3089']
        : champion.tags.includes('Marksman')
        ? ['6672', '3031', '3036']
        : ['6610', '3078', '3053'];

    const carryPrefs =
      carryVariant === 'APC' ? ['6655', '4645', '3089'] : ['6672', '3031', '3036'];
    const bruiserPrefs =
      champion.damageProfile === 'AP' ? ['4633', '3151', '4629'] : ['6610', '3071', '3053'];
    const tankPrefs = ['3084', '3068', '6665'];

    const defs: {
      type: BuildType;
      badgeLabel: string;
      title: string;
      tagline: string;
      description: string;
      winCondition: string;
      spikes: string[];
      prefs: string[];
    }[] = [
      {
        type: 'META',
        badgeLabel: 'BUILD 1 : MÉTA PURE',
        title: `Méta Pure · ${champion.name} (${roleLabel})`,
        tagline: `Optimisation statistique globale sur les ratios et la Gold Efficiency du patch ${riotDataService.getVersion()}.`,
        description: `Score composite maximal combinant l'affinité directe avec le kit de ${champion.name}, la rentabilité en or des objets Riot et l'équilibre de la draft en ${roleLabel}.`,
        winCondition: `Convertir votre pic de puissance Core 2 items en prise d'objectifs neutres jusqu'au Full Build 6+1.`,
        spikes: ['Niveau 6 (Ultime)', '1er & 2e Objets Core', 'Full Build 6 Objets + Botte'],
        prefs: metaPrefs,
      },
      {
        type: 'CARRY',
        badgeLabel: `BUILD 2 : ${carryVariant}`,
        title: `${carryVariant === 'APC' ? 'APC · Carry Magique' : 'ADC · Carry Physique'} (${champion.name})`,
        tagline:
          carryVariant === 'APC'
            ? `Maximise la Puissance, la Pénétration Magique et le burst de sorts de ${champion.name}.`
            : `Maximise le DPS continu, les Coups Critiques et la Pénétration d'Armure de ${champion.name}.`,
        description:
          carryVariant === 'APC'
            ? `Profil détecté : ${champion.damageProfile || 'AP'}. Ce build pousse les ratios AP de ${champion.name} à leur plafond pour pulvériser les cibles prioritaires.`
            : `Profil détecté : ${champion.damageProfile || 'AD'}. Ce build optimise les dégâts d'attaque, la vitesse d'attaque et le multiplicateur critique.`,
        winCondition: `Générer un différentiel de DPS massif en teamfight sous protection de votre équipe.`,
        spikes: ['1er Objet Carry', '3e Objet (Multiplicateur Crit/Rabadon)', 'Late Game 6 Objets'],
        prefs: carryPrefs,
      },
      {
        type: 'BRUISER',
        badgeLabel: 'BUILD 3 : BRUISER',
        title: `Bruiser & Tenue de Combat · ${champion.name}`,
        tagline: `Équilibre entre dégâts soutenus, Points de Vie et Accélération de compétence.`,
        description: `Conçu pour tenir les combats prolongés en ${roleLabel}, absorber une première vague de burst et punir la frontline ou les plongeons adverses.`,
        winCondition: `Dominer les escarmouches 2v2/3v3 et le split-push grâce à la régénération et aux PV bonus.`,
        spikes: ['Bottes Défensives + 1er Item', '2e Item PV/Dégâts', 'Cap 3-4 Objets Teamfight'],
        prefs: bruiserPrefs,
      },
      {
        type: 'TANK',
        badgeLabel: 'BUILD 4 : TANK',
        title: `Tank & Colosse EHP · ${champion.name}`,
        tagline: `Maximise les PV Effectifs (EHP) face à ${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP.`,
        description: `Sélectionne mathématiquement les pièces d'Armure, de Résistance Magique et de PV offrant le plus haut EHP contre la composition ennemie actuelle.`,
        winCondition: `Absorber les sorts clés adverses, contrôler les carrys ennemis et sécuriser les combats de Baron/Dragon.`,
        spikes: ['Bottes Résistances', '2 Objets Tank (3500+ EHP)', 'Full Tank 6+1 Indestructible'],
        prefs: tankPrefs,
      },
    ];

    const builtFour: LoLBuild[] = defs.map(def => {
      const starter = this.selectStarterItem(champion, effectiveRole, def.type, carryVariant);
      const boots = this.selectOptimalBoots(champion, effectiveRole, def.type, carryVariant, analysis);
      const { fullItems, situational, scoreBreakdown } = this.pickSixOptimalItems(
        champion,
        effectiveRole,
        def.type,
        carryVariant,
        analysis,
        def.prefs
      );
      const gameSpecificItems = this.buildGameSpecificItems(champion, def.type, carryVariant, analysis);
      const buyPriority = this.buildBuyPriority(starter, boots, fullItems, def.type, analysis);
      const runes = this.selectRunes(champion, effectiveRole, def.type, carryVariant);
      const coachNotes = this.createCoachNotes(champion, effectiveRole, def.type, carryVariant, draft, analysis);

      return {
        id: `${champion.id}-${def.type.toLowerCase()}-${effectiveRole.toLowerCase()}`,
        type: def.type,
        carryVariant: def.type === 'CARRY' ? carryVariant : undefined,
        badgeLabel: def.badgeLabel,
        title: def.title,
        tagline: def.tagline,
        description: def.description,
        winCondition: def.winCondition,
        powerSpikes: def.spikes,
        starterItems: [starter],
        boots,
        coreItems: fullItems.slice(0, 3),
        lateItems: fullItems.slice(3, 6),
        fullItems,
        situationalItems: situational,
        buyPriority,
        gameSpecificItems,
        scoreBreakdown,
        runes,
        skillOrder,
        coachNotes,
        geminiTips: {
          combo: coachNotes.combo,
          synergyHook: coachNotes.matchupPlan,
          warningTrap: coachNotes.warningTrap,
        },
        isAiGenerated: false,
      };
    });

    // Build 5 : Broken IA (aperçu algorithmique avant clic sur le bouton IA)
    const brokenPreview = this.createBrokenPreviewBuild(champion, effectiveRole, draft, analysis, carryVariant, skillOrder);

    const allBuilds = [...builtFour, brokenPreview];
    this.assignRecommendedBuild(allBuilds, champion, effectiveRole, analysis);
    return allBuilds;
  }

  /**
   * Détermine mathématiquement lequel des 4 builds de base est RECOMMANDÉ pour cette partie précise
   */
  private assignRecommendedBuild(
    builds: LoLBuild[],
    champion: LoLChampion,
    role: LoLRole,
    analysis: CompAnalysis
  ): void {
    const meta = builds[0];
    const carry = builds[1];
    const bruiser = builds[2];
    const tank = builds[3];

    let winner = meta;
    let reason = `Optimal pour ${champion.name} en ${this.getRoleLabelFr(role)} : meilleur équilibre Gold Efficiency (${meta.scoreBreakdown?.avgItemGoldEfficiency || 105}%) et affinité de kit.`;

    if (analysis.allyNeedsFrontline && (champion.tags.includes('Tank') || role === 'TOP' || role === 'SUPPORT' || role === 'JUNGLE')) {
      if (analysis.enemyThreats.assassinBursts || analysis.enemyThreats.heavyDive) {
        winner = champion.tags.includes('Tank') ? tank : bruiser;
        reason = `Votre équipe manque de frontline (${analysis.allyFrontlineCount} tanks) face au burst/dive adverse : la survie prime.`;
      }
    } else if (analysis.enemyThreats.heavyTank && !champion.tags.includes('Tank')) {
      winner = carry;
      reason = `L'ennemi aligne ${analysis.detectedEnemyThreatsDetailed?.tanks.length || 2}+ tanks : le DPS ${carry.carryVariant} maximise l'élimination de frontline.`;
    } else if (analysis.enemyThreats.assassinBursts && analysis.enemyThreats.heavyDive && !champion.tags.includes('Marksman')) {
      winner = bruiser;
      reason = `Menace de burst/assassins détectée (${analysis.detectedEnemyThreatsDetailed?.burstAssassins.join(', ')}) : le build Bruiser évite le one-shot.`;
    } else if (champion.tags.includes('Tank') && (analysis.enemyDamageSplit.adPercentage >= 65 || analysis.enemyDamageSplit.apPercentage >= 65)) {
      winner = tank;
      reason = `Dégâts adverses très polarisés (${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP) : le stack EHP Tank devient ultra-rentable.`;
    }

    for (const b of builds) {
      b.isRecommendedForGame = b.id === winner.id;
      if (b.isRecommendedForGame) {
        b.recommendationReason = reason;
      }
    }
  }

  /**
   * Aperçu local du Build 5 (Broken / Abus de Mécanique) avant que l'utilisateur ne déclenche Gemini manuellement
   */
  createBrokenPreviewBuild(
    champion: LoLChampion,
    role: LoLRole,
    draft: DraftState,
    analysis: CompAnalysis,
    carryVariant: 'ADC' | 'APC',
    skillOrder: ('Q' | 'W' | 'E' | 'R')[]
  ): LoLBuild {
    const roleLabel = this.getRoleLabelFr(role);
    const theory =
      CHAMPION_THEORIES[champion.name] ||
      CHAMPION_THEORIES[champion.id] ||
      generateDynamicExoticTheory(champion.name, role, champion.tags, champion.stats);

    const t1 = theory.exoticViable;
    const starter = this.selectStarterItem(champion, role, 'BROKEN_AI', carryVariant);
    const boots =
      t1.primaryTree === 'Sorcery' || t1.primaryTree === 'Domination'
        ? riotDataService.getItemById('3020') || riotDataService.getItemById('3158')!
        : riotDataService.getItemById('3009') || riotDataService.getItemById('3006')!;

    // Mapper les IDs de théorie + compléter avec les meilleurs items scorés pour garantir 6 objets complets uniques
    const prefIds = [...(t1.coreItemIds || []), ...(t1.lateItemIds || []), ...(t1.situationalItemIds || [])];
    const pool = riotDataService.getCompletedLegendaryItems();
    const chosen: LoLItem[] = [];
    const seen = new Set<string>();

    for (const id of prefIds) {
      if (chosen.length >= 6) break;
      const item = riotDataService.getItemById(id);
      if (item && !item.isBoots && !item.isStarter && !seen.has(item.id)) {
        seen.add(item.id);
        chosen.push(item);
      }
    }
    for (const item of pool) {
      if (chosen.length >= 6) break;
      if (!seen.has(item.id) && (item.goldEfficiency || 0) >= 95) {
        seen.add(item.id);
        chosen.push(item);
      }
    }

    const tree = RUNE_TREES_META[t1.primaryTree] || RUNE_TREES_META.Domination;
    const keystone = tree.keystones[t1.primaryKeystoneIndex] || tree.keystones[0];
    const secTree = t1.primaryTree === 'Precision' ? RUNE_TREES_META.Resolve : RUNE_TREES_META.Precision;

    const gameSpecificItems = this.buildGameSpecificItems(champion, 'BROKEN_AI', carryVariant, analysis);
    const buyPriority = this.buildBuyPriority(starter, boots, chosen, 'BROKEN_AI', analysis);
    const baseCoach = this.createCoachNotes(champion, role, 'BROKEN_AI', carryVariant, draft, analysis);

    return {
      id: `${champion.id}-broken-preview-${role.toLowerCase()}`,
      type: 'BROKEN_AI',
      badgeLabel: 'BUILD 5 : BROKEN IA',
      title: `${t1.title} (${roleLabel})`,
      tagline: t1.tagline,
      description: `${t1.description} (Cliquez sur "Générer Build Broken IA" pour lancer une analyse Gemini personnalisée sur les sorts et cette draft exacte.)`,
      winCondition: t1.winCondition,
      powerSpikes: t1.powerSpikes,
      starterItems: [starter],
      boots,
      coreItems: chosen.slice(0, 3),
      lateItems: chosen.slice(3, 6),
      fullItems: chosen.slice(0, 6),
      situationalItems: gameSpecificItems.map(g => g.item).slice(0, 2),
      buyPriority,
      gameSpecificItems,
      runes: {
        primaryTree: t1.primaryTree,
        primaryKeystone: keystone,
        primarySlots: tree.slots.slice(0, 3),
        secondaryTree: secTree.name === 'Précision' ? 'Precision' : 'Resolve',
        secondarySlots: secTree.slots.slice(0, 2),
        shards: DEFAULT_SHARDS,
      },
      skillOrder,
      coachNotes: {
        ...baseCoach,
        combo: t1.comboTip,
        warningTrap: t1.warningTrap,
      },
      geminiTips: {
        combo: t1.comboTip,
        synergyHook: t1.synergyHook,
        warningTrap: t1.warningTrap,
      },
      mechanicAbused: t1.tagline,
      isAiGenerated: false,
    };
  }

  /**
   * Exposé pour la page Moteur & Décision : retourne les calculs intermédiaires en direct
   */
  getLiveMathSnapshot(champion: LoLChampion, role: LoLRole, draft: DraftState) {
    const analysis = this.analyzeComp(draft);
    const carryVariant = this.resolveCarryVariant(champion, role);
    const pool = riotDataService.getCompletedLegendaryItems();
    const topMetaItems = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, 'META', carryVariant, analysis))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    const topCarryItems = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, 'CARRY', carryVariant, analysis))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return {
      analysis,
      carryVariant,
      topMetaItems,
      topCarryItems,
      totalEvaluatedItems: pool.length,
    };
  }
}

export const buildEngine = new BuildEngine();
