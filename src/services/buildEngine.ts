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
  UniqueItemGroup,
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
  'Zoe', 'Nidalee', 'Caitlyn', 'KogMaw', 'Corki', 'Teemo', 'Kennen', 'Quinn', 'Vayne',
]);

const ENCHANTER_CHAMPIONS = new Set([
  'Lulu', 'Janna', 'Nami', 'Soraka', 'Sona', 'Milio', 'Yuumi', 'Karma', 'Renata', 'Seraphine', 'Ivern',
]);

const TANK_SUPPORT_CHAMPIONS = new Set([
  'Nautilus', 'Leona', 'Alistar', 'Braum', 'Thresh', 'Rell', 'Taric', 'Blitzcrank', 'TahmKench', 'Poppy', 'Maokai', 'Shen', 'Sett', 'Amumu',
]);

const AP_BRUISER_CHAMPIONS = new Set([
  'Mordekaiser', 'Sylas', 'Gwen', 'Lillia', 'Gragas', 'Rumble', 'Swain', 'Vladimir', 'Singed', 'Diana', 'Amumu', 'Zac', 'Nunu', 'Galio',
]);

const AP_BURN_CHAMPIONS = new Set([
  'Brand', 'Zyra', 'Malzahar', 'Lillia', 'Cassiopeia', 'Karthus', 'Anivia', 'Swain', 'Fiddlesticks', 'AurelionSol', 'Morgana', 'Teemo', 'Hwei',
]);

const TEAR_PRIMARY_CHAMPIONS = new Set([
  'Ryze', 'Cassiopeia', 'Anivia', 'Kassadin', 'Ezreal', 'Jayce', 'Corki', 'Smolder', 'Taric', 'Blitzcrank',
]);

export interface ChampionArchetypeProfile {
  isManaless: boolean;
  isMelee: boolean;
  isAp: boolean;
  isAd: boolean;
  isHybrid: boolean;
  isEnchanter: boolean;
  isTankSupport: boolean;
  isMageSupport: boolean;
  isAdSupport: boolean;
  isCritCarry: boolean;
  isOnHitCarry: boolean;
  isLethalityAssassin: boolean;
  isSpellbladeUser: boolean;
  isApBruiser: boolean;
  isApBurn: boolean;
  isPureTank: boolean;
  maxCritItems: number;
}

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
   * Profilage complet du champion (Meraki + CommunityDragon + Data Dragon + Rôle)
   */
  analyzeChampionArchetypeProfile(champion: LoLChampion, role: LoLRole): ChampionArchetypeProfile {
    const sp = champion.scalingProfile;
    const isManaless = sp ? sp.isManaless : champion.stats.mp === 0;
    const isMelee = sp
      ? sp.isMelee
      : (champion.attackType || ((champion.stats.attackrange ?? 175) >= 350 ? 'RANGED' : 'MELEE')) === 'MELEE';

    const dmg = champion.damageProfile || (champion.tags.includes('Mage') ? 'AP' : 'AD');
    const isAp = dmg === 'AP';
    const isHybrid = dmg === 'HYBRID';
    const isAd = dmg === 'AD';

    const isEnchanter =
      role === 'SUPPORT' &&
      (ENCHANTER_CHAMPIONS.has(champion.id) || ((sp?.hspSynergyScore || 0) >= 60 && !TANK_SUPPORT_CHAMPIONS.has(champion.id)));
    const isTankSupport =
      role === 'SUPPORT' &&
      (TANK_SUPPORT_CHAMPIONS.has(champion.id) || (champion.tags.includes('Tank') && !isEnchanter));
    const isAdSupport =
      role === 'SUPPORT' &&
      !isEnchanter &&
      !isTankSupport &&
      (isAd || ['Pyke', 'Senna', 'Pantheon', 'Camille', 'Ashe'].includes(champion.id));
    const isMageSupport =
      role === 'SUPPORT' &&
      !isEnchanter &&
      !isTankSupport &&
      !isAdSupport;

    const isOnHitCarry =
      (sp?.onHitSynergyScore || 0) >= 65 ||
      ['KogMaw', 'Vayne', 'Kaisa', 'Varus', 'Kalista', 'MasterYi', 'Belveth', 'Kayle', 'Twitch', 'Teemo'].includes(champion.id);

    const isCritCarry =
      !isOnHitCarry &&
      ((sp?.critSynergyScore || 0) >= 65 ||
        CRIT_CHAMPIONS.has(champion.id) ||
        (champion.tags.includes('Marksman') && isAd && champion.id !== 'Ezreal' && champion.id !== 'Smolder'));

    const isLethalityAssassin =
      isAd &&
      !isCritCarry &&
      !isOnHitCarry &&
      ((sp?.lethalitySynergyScore || 0) >= 70 || (champion.tags.includes('Assassin') && !champion.tags.includes('Fighter')));

    const isSpellbladeUser =
      (sp?.spellbladeSynergyScore || 0) >= 70 ||
      ['Ezreal', 'Camille', 'Jax', 'Fiora', 'Nasus', 'Yorick', 'Gangplank', 'Vi', 'Ekko', 'Fizz', 'Corki', 'Smolder', 'Trundle', 'Hecarim'].includes(champion.id);

    const isApBruiser = isAp && (AP_BRUISER_CHAMPIONS.has(champion.id) || (champion.tags.includes('Fighter') && !champion.tags.includes('Assassin')));
    const isApBurn = isAp && AP_BURN_CHAMPIONS.has(champion.id);
    const isPureTank = champion.tags.includes('Tank') && !champion.tags.includes('Fighter') && !champion.tags.includes('Mage');

    const maxCritItems = ['Yasuo', 'Yone'].includes(champion.id) ? 2 : 4;

    return {
      isManaless,
      isMelee,
      isAp,
      isAd,
      isHybrid,
      isEnchanter,
      isTankSupport,
      isMageSupport,
      isAdSupport,
      isCritCarry,
      isOnHitCarry,
      isLethalityAssassin,
      isSpellbladeUser,
      isApBruiser,
      isApBurn,
      isPureTank,
      maxCritItems,
    };
  }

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

      if (champ.tags.includes('Tank') || (champ.stats.hpperlevel >= 105 && champ.tags.includes('Fighter'))) {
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
        truePercentage:
          tanks.length > 0 || enemyChamps.some(c => ['Vayne', 'Fiora', 'Camille', 'Darius', 'Velkoz', 'Gwen'].includes(c.id))
            ? 8
            : 4,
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
      case 'TOP':
        return 'Toplane';
      case 'JUNGLE':
        return 'Jungle';
      case 'MID':
        return 'Midlane';
      case 'BOTTOM':
        return 'Botlane / ADC';
      case 'SUPPORT':
        return 'Support';
      default:
        return role;
    }
  }

  resolveCarryVariant(champion: LoLChampion, role: LoLRole): 'ADC' | 'APC' {
    if (champion.damageProfile === 'AP') return 'APC';
    if (champion.damageProfile === 'AD') return 'ADC';
    if (champion.tags.includes('Marksman') || role === 'BOTTOM') {
      return champion.id === 'Ziggs' || champion.id === 'Seraphine' || champion.id === 'Veigar' ? 'APC' : 'ADC';
    }
    return champion.tags.includes('Mage') ? 'APC' : 'ADC';
  }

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
   * Garde stricte d'éligibilité d'un objet pour éviter toute génération farfelue
   */
  isItemEligibleForBuild(
    item: LoLItem,
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    profile: ChampionArchetypeProfile
  ): boolean {
    if (item.isBoots || item.isStarter || item.isSupportQuestEvolution || item.isJunglePet) return false;
    const v = item.statVector || createEmptyStatVector();

    // Garde Mêlée vs Distance (ex: jamais d'Ouragan de Runaan sur un mêlée)
    if (item.rangedOnly && profile.isMelee) return false;
    if (item.meleeOnly && !profile.isMelee) return false;

    // Garde Champions sans mana (Yasuo, Yone, Garen, Riven, Akali, Katarina, Aatrox, Mordekaiser, Zed, etc.)
    if (profile.isManaless && v.mana > 0) return false;

    // Garde Support : ne pas mettre d'items d'enchanteur pur sur un non-enchanteur
    if (v.hsp > 0 && !profile.isEnchanter && !['Ivern', 'Karma', 'Lux', 'Seraphine', 'Senna', 'Taric', 'Rakan'].includes(champion.id)) {
      return false;
    }

    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') {
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0 || v.armorPen > 0) return false;
        if (v.ap === 0) return false;
      } else {
        if (v.ap > 0 && !profile.isHybrid) return false;
        if (v.ad === 0 && v.as === 0 && v.crit === 0) return false;
        if (v.hp >= 400 && v.ad < 35) return false;
      }
      return true;
    }

    if (archetype === 'BRUISER') {
      if (profile.isAp) {
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0 || v.armorPen > 0) return false;
        if (v.ap === 0 && v.hp === 0 && v.armor === 0 && v.mr === 0) return false;
      } else {
        if (v.ap > 0 && !profile.isHybrid) return false;
        if (v.crit > 0 && !['Yasuo', 'Yone', 'Tryndamere', 'Garen', 'Gangplank'].includes(champion.id)) return false;
        if (v.lethality > 10 && !['LeeSin', 'Pantheon', 'Aatrox', 'JarvanIV', 'Jayce', 'Riven', 'Kayn', 'Ambessa'].includes(champion.id)) {
          return false;
        }
      }
      return true;
    }

    if (archetype === 'TANK') {
      if (v.crit > 0 || v.lethality > 0 || v.armorPen > 0 || v.magicPen > 0) return false;
      if (v.hp === 0 && v.armor === 0 && v.mr === 0) return false;
      if (v.ad > 45 || v.ap > 50) return false;
      return true;
    }

    // VIABLE_1 / VIABLE_2 : doit correspondre fidèlement au vrai profil du champion
    if (archetype === 'VIABLE_1' || archetype === 'VIABLE_2') {
      if (profile.isEnchanter) {
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0) return false;
        if (item.gold >= 3100 && v.hsp === 0 && v.ah < 15) return false;
      } else if (profile.isTankSupport || profile.isPureTank) {
        if (v.crit > 0 || v.lethality > 0 || v.ad > 45) return false;
        if (v.ap > 60 && !['Malphite', 'Amumu', 'Galio', 'Nunu', 'Zac'].includes(champion.id)) return false;
        if (v.hp === 0 && v.armor === 0 && v.mr === 0) return false;
      } else if (profile.isAp) {
        if (v.ad > 0 || v.crit > 0 || v.lethality > 0 || v.armorPen > 0) return false;
        if (v.ap === 0 && v.hp < 350 && v.armor < 40 && v.mr < 40) return false;
      } else if (profile.isAd) {
        if (v.ap > 0) return false;
        if (v.hsp > 0 && !['Senna'].includes(champion.id)) return false;
      }
    }

    return true;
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
    analysis: CompAnalysis,
    enemyLaner?: LoLChampion | null
  ): ScoredItemDetail {
    const v = item.statVector || createEmptyStatVector();
    const profile = this.analyzeChampionArchetypeProfile(champion, role);

    if (!this.isItemEligibleForBuild(item, champion, role, archetype, carryVariant, profile)) {
      return {
        item,
        total: -999,
        kitAffinity: -999,
        goldEfficiency: 0,
        draftCounter: 0,
        allySynergy: 0,
        roleFit: 0,
      };
    }

    // 1. Kit Affinity
    let kitAffinity = 0;

    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') {
        kitAffinity += v.ap * 0.35 + v.magicPen * 0.55 + v.flatMagicPen * 1.15 + v.ah * 0.35;
        if (v.hp > 0 && v.ap === 0) kitAffinity -= 40;
        if (v.as > 0 && v.ap > 0 && ['Azir', 'Kayle', 'Diana', 'Gwen', 'Teemo', 'Kaisa', 'Ekko', 'Mordekaiser'].includes(champion.id)) {
          kitAffinity += 18;
        }
        if (profile.isSpellbladeUser && item.uniqueGroup === 'SPELLBLADE') kitAffinity += 12;
      } else {
        kitAffinity += v.ad * 0.45 + v.crit * 0.72 + v.as * 0.40 + v.armorPen * 0.50 + v.lifesteal * 0.6;
        if (profile.isLethalityAssassin && v.lethality > 0) kitAffinity += v.lethality * 0.75;
        if ((profile.isCritCarry || profile.isOnHitCarry) && v.lethality > 10 && v.crit === 0) kitAffinity -= 35;
        if (profile.isOnHitCarry && item.synergyTags?.includes('ON_HIT')) kitAffinity += 16;
        if (profile.isSpellbladeUser && item.uniqueGroup === 'SPELLBLADE') kitAffinity += 14;
      }
    } else if (archetype === 'BRUISER') {
      if (profile.isAp) {
        kitAffinity += v.ap * 0.27 + v.hp * 0.048 + v.ah * 0.45 + v.magicPen * 0.25 + v.armor * 0.25 + v.mr * 0.25;
        if (v.ap > 0 && (v.hp > 0 || v.armor > 0 || v.mr > 0)) kitAffinity += 15;
        if (v.ap === 0) kitAffinity -= 20;
        if (v.hp === 0 && v.armor === 0 && v.mr === 0) kitAffinity -= 18;
      } else {
        kitAffinity += v.ad * 0.40 + v.hp * 0.044 + v.ah * 0.45 + v.armor * 0.30 + v.mr * 0.30 + v.lifesteal * 0.48;
        if (v.ad > 0 && (v.hp > 0 || v.armor > 0 || v.mr > 0 || v.lifesteal > 0)) kitAffinity += 16;
        if (v.ad === 0) kitAffinity -= 22;
        if (v.hp === 0 && v.armor === 0 && v.mr === 0 && v.lifesteal === 0) kitAffinity -= 18;
        if (profile.isSpellbladeUser && item.uniqueGroup === 'SPELLBLADE') kitAffinity += 12;
      }
    } else if (archetype === 'TANK') {
      kitAffinity += v.hp * 0.046 + v.armor * 0.58 + v.mr * 0.58 + v.ah * 0.26;
      if ((role === 'TOP' || role === 'JUNGLE') && (item.id === '3068' || item.uniqueGroup === 'IMMOLATE')) {
        kitAffinity += 14;
      }
      if (role === 'SUPPORT' && item.gold <= 2500) {
        kitAffinity += 12;
      }
      if (['Malphite', 'Rammus', 'Ksante', 'Taric', 'Ornn'].includes(champion.id) && v.armor > 0) {
        kitAffinity += v.armor * 0.2;
      }
    } else {
      // VIABLE_1 & VIABLE_2 : affinité experte basée sur Meraki/CDragon + Rôle
      if (profile.isEnchanter) {
        kitAffinity += v.hsp * 1.55 + v.ap * 0.24 + v.ah * 0.58 + v.mana * 0.012 + v.hp * 0.025;
      } else if (profile.isTankSupport) {
        kitAffinity += v.hp * 0.045 + v.armor * 0.56 + v.mr * 0.54 + v.ah * 0.36 + (item.tags.includes('Support') ? 14 : 0);
      } else if (profile.isPureTank) {
        kitAffinity += v.hp * 0.045 + v.armor * 0.56 + v.mr * 0.56 + v.ah * 0.28;
        if ((role === 'TOP' || role === 'JUNGLE') && item.uniqueGroup === 'IMMOLATE') kitAffinity += 12;
      } else if (profile.isApBruiser) {
        kitAffinity += v.ap * 0.28 + v.hp * 0.042 + v.ah * 0.46 + v.magicPen * 0.3 + v.armor * 0.2 + v.mr * 0.2;
      } else if (profile.isApBurn) {
        kitAffinity += v.ap * 0.31 + v.ah * 0.45 + v.magicPen * 0.45 + v.hp * 0.025 + (item.synergyTags?.includes('BURN') ? 16 : 0);
      } else if (profile.isAp) {
        kitAffinity += v.ap * 0.32 + v.magicPen * 0.48 + v.flatMagicPen * 0.9 + v.ah * 0.42 + v.hp * 0.018;
        if (profile.isSpellbladeUser && item.uniqueGroup === 'SPELLBLADE') kitAffinity += 15;
        if (['Azir', 'Kayle', 'Diana', 'Gwen', 'Teemo'].includes(champion.id) && v.as > 0) kitAffinity += 16;
      } else if (profile.isOnHitCarry) {
        kitAffinity += v.ad * 0.38 + v.as * 0.52 + v.lifesteal * 0.45 + v.armorPen * 0.35 + (item.synergyTags?.includes('ON_HIT') ? 18 : 0);
      } else if (profile.isCritCarry) {
        kitAffinity += v.ad * 0.42 + v.crit * 0.72 + v.as * 0.42 + v.armorPen * 0.46 + v.lifesteal * 0.55;
        if (['Yasuo', 'Yone', 'Tryndamere', 'MasterYi'].includes(champion.id)) {
          kitAffinity += v.hp * 0.015 + v.armor * 0.15;
        }
      } else if (profile.isLethalityAssassin) {
        kitAffinity += v.ad * 0.44 + v.lethality * 1.0 + v.ah * 0.46 + v.armorPen * 0.42;
      } else {
        // Fighter / Skirmisher / Spellblade Fighter
        kitAffinity += v.ad * 0.41 + v.hp * 0.036 + v.ah * 0.44 + v.armor * 0.22 + v.mr * 0.2 + v.lifesteal * 0.42;
        if (profile.isSpellbladeUser && item.uniqueGroup === 'SPELLBLADE') kitAffinity += 15;
      }

      // Bonus spécifique VIABLE_2 : variante Counter & Tempo (pen, survie, utilitaire, anti-menace)
      if (archetype === 'VIABLE_2') {
        const tags = item.threatTags || [];
        if (tags.includes('ANTI_BURST') || tags.includes('ANTI_TANK') || tags.includes('ANTI_HEAL') || tags.includes('ANTI_CC')) {
          kitAffinity += 9;
        }
        if (v.hp > 0 || v.armor > 0 || v.mr > 0 || v.lifesteal > 0) kitAffinity += 5;
        if (enemyLaner) {
          const enemyDmg = enemyLaner.damageProfile || 'AD';
          if (enemyDmg === 'AP' && v.mr > 0) kitAffinity += 12;
          if (enemyDmg === 'AD' && v.armor > 0) kitAffinity += 12;
          if (HEALER_CHAMPIONS.has(enemyLaner.id) && tags.includes('ANTI_HEAL')) kitAffinity += 14;
          if (enemyLaner.tags.includes('Tank') && tags.includes('ANTI_TANK')) kitAffinity += 14;
          if (enemyLaner.tags.includes('Assassin') && tags.includes('ANTI_BURST')) kitAffinity += 12;
        }
      }
    }

    // 2. Gold Efficiency (0 - 20)
    const rawEff = item.goldEfficiency ?? 100;
    const goldEfficiency = Math.max(0, Math.min(20, (rawEff / 120) * 18));

    // 3. Draft Counter Score (0 - 28)
    let draftCounter = 0;
    const adShare = analysis.enemyDamageSplit.adPercentage / 100;
    const apShare = analysis.enemyDamageSplit.apPercentage / 100;

    if (v.armor > 0) draftCounter += v.armor * 0.24 * adShare;
    if (v.mr > 0) draftCounter += v.mr * 0.26 * apShare;

    const tags = item.threatTags || [];
    if (analysis.enemyThreats.heavyTank && tags.includes('ANTI_TANK')) draftCounter += 12;
    if (analysis.enemyThreats.heavyHeal && tags.includes('ANTI_HEAL')) draftCounter += 9;
    if (analysis.enemyThreats.heavyShield && tags.includes('ANTI_SHIELD')) draftCounter += 8;
    if (analysis.enemyThreats.assassinBursts && tags.includes('ANTI_BURST')) draftCounter += 9;
    if (analysis.enemyThreats.heavyCrit && tags.includes('ANTI_CRIT')) draftCounter += 9;
    if (enemyLaner) {
      if (HEALER_CHAMPIONS.has(enemyLaner.id) && tags.includes('ANTI_HEAL')) draftCounter += 7;
      if (SHIELDER_CHAMPIONS.has(enemyLaner.id) && tags.includes('ANTI_SHIELD')) draftCounter += 6;
    }

    // 4. Ally Synergy (0 - 10)
    let allySynergy = 4;
    if (role === 'SUPPORT' && (item.tags.includes('Aura') || item.tags.includes('Support') || v.hsp > 0 || ['3190', '3107', '3050', '3109'].includes(item.id))) {
      allySynergy += 7;
    }
    if ((analysis.allyDamageSplit?.adPercentage || 50) >= 65 && (item.id === '3071' || item.id === '6662')) {
      allySynergy += 4;
    }

    // 5. Role Fit (0 - 16)
    let roleFit = 8;
    if (role === 'SUPPORT') {
      if (item.gold <= 2500) roleFit += 10;
      else if (item.gold <= 2700) roleFit += 4;
      else if (item.gold >= 3100) roleFit -= 12;
      if (item.tags.includes('Support') || item.synergyTags?.includes('ENCHANTER')) roleFit += 6;
    } else if (role === 'JUNGLE') {
      if (v.msPct > 0 || v.msFlat > 0 || v.ah > 0 || item.uniqueGroup === 'HYDRA') roleFit += 5;
    } else if (role === 'TOP') {
      if (v.hp > 0 || v.lifesteal > 0 || v.armor > 0 || v.mr > 0) roleFit += 5;
    } else if (role === 'MID') {
      if (v.ah > 0 || v.lethality > 0 || v.flatMagicPen > 0 || v.ap > 0) roleFit += 5;
    } else if (role === 'BOTTOM') {
      if (v.as > 0 || v.crit > 0 || v.ad > 0) roleFit += 5;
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
   * Détermine les préférences d'objets signature selon champion, rôle et archétype
   */
  private getSignatureItemIds(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    profile: ChampionArchetypeProfile,
    analysis: CompAnalysis,
    enemyLaner?: LoLChampion | null
  ): string[] {
    if (archetype === 'TANK') {
      if (role === 'SUPPORT') return ['3190', '3109', '3050', '3002'];
      const antiAp = analysis.enemyDamageSplit.apPercentage >= 55;
      return antiAp ? ['6664', '3084', '6665', '3065'] : ['3068', '3084', '6665', '3143'];
    }

    if (archetype === 'BRUISER') {
      if (profile.isAp) return ['4633', '3151', '4629', '3157'];
      if (role === 'SUPPORT') return ['3190', '3071', '3109'];
      if (['Yasuo', 'Yone', 'Tryndamere'].includes(champion.id)) return ['3153', '6673', '6333', '3053'];
      if (profile.isSpellbladeUser) return ['3078', '6610', '3053', '6333'];
      return ['6610', '3071', '3053', '6333'];
    }

    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') {
        if (profile.isManaless) return ['4646', '4645', '3089', '3135'];
        if (['Azir', 'Kayle', 'Diana', 'Gwen', 'Teemo'].includes(champion.id)) return ['3115', '4645', '3089', '3157'];
        return ['6655', '4645', '3089', '3135'];
      }
      if (profile.isOnHitCarry) return ['3153', '3124', '3302', '3091'];
      if (profile.isLethalityAssassin) return ['3142', '6697', '6694', '6701'];
      if (['Yasuo', 'Yone'].includes(champion.id)) return ['3153', '3031', '6673', '6333'];
      return ['6672', '3031', '3036', '3072'];
    }

    // VIABLE_1 & VIABLE_2
    const isV2 = archetype === 'VIABLE_2';

    if (role === 'SUPPORT') {
      if (profile.isEnchanter) {
        return isV2 ? ['2065', '3222', '3107', '6616'] : ['6617', '3107', '3504', '3222'];
      }
      if (profile.isTankSupport) {
        return isV2 ? ['3002', '3050', '3190', '3075'] : ['3190', '3109', '3050', '3143'];
      }
      if (profile.isAdSupport) {
        if (champion.id === 'Senna') return isV2 ? ['3179', '3071', '3094', '3033'] : ['3179', '6692', '3094', '3036'];
        return isV2 ? ['3179', '6695', '3142', '3026'] : ['3179', '6692', '3142', '6694'];
      }
      // Mage Support
      return isV2 ? ['3116', '3151', '3165', '3157'] : ['2503', '3151', '4645', '3157'];
    }

    if (profile.isPureTank) {
      return isV2 ? ['6662', '3075', '3065', '6665'] : ['3068', '3084', '6665', '3143'];
    }

    if (profile.isAp) {
      if (profile.isManaless) {
        return isV2 ? ['4633', '3151', '3157', '3102'] : ['4646', '4645', '3157', '3089'];
      }
      if (profile.isApBruiser) {
        return isV2 ? ['6657', '4633', '3157', '4629'] : ['4633', '3151', '3157', '3089'];
      }
      if (profile.isApBurn) {
        return isV2 ? ['6657', '3151', '3165', '3137'] : ['2503', '3151', '4645', '3135'];
      }
      if (['Azir', 'Kayle', 'Diana', 'Gwen', 'Teemo'].includes(champion.id)) {
        return isV2 ? ['3115', '4633', '3157', '3137'] : ['3115', '4645', '3089', '3157'];
      }
      if (TEAR_PRIMARY_CHAMPIONS.has(champion.id)) {
        return isV2 ? ['6657', '3040', '3157', '3089'] : ['2503', '3040', '3089', '3135'];
      }
      // Mage classique (Ahri, Lux, Syndra, Orianna, Viktor, etc.)
      return isV2
        ? [enemyLaner?.damageProfile === 'AD' ? '3157' : '3102', '3118', '3137', '3089']
        : ['6655', '4645', '3089', '3157'];
    }

    // AD / HYBRID
    if (profile.isOnHitCarry) {
      return isV2 ? ['3153', '3091', '3302', '3026'] : ['3153', '3124', '3302', '3091'];
    }
    if (['Yasuo', 'Yone'].includes(champion.id)) {
      return isV2 ? ['6672', '3031', '6673', '3091'] : ['3153', '3031', '6673', '6333'];
    }
    if (profile.isCritCarry) {
      if (champion.id === 'Jhin') return isV2 ? ['3142', '6676', '3094', '3036'] : ['6676', '3031', '3094', '3036'];
      return isV2 ? ['3032', '3031', '3033', '3072'] : ['6672', '3031', '3046', '3036'];
    }
    if (profile.isLethalityAssassin) {
      return isV2 ? ['6692', '3071', '6333', '6694'] : ['3142', '6698', '6701', '6694'];
    }
    if (profile.isSpellbladeUser) {
      if (champion.id === 'Ezreal' || champion.id === 'Smolder' || champion.id === 'Corki') {
        return isV2 ? ['3508', '3078', '6694', '3072'] : ['3078', '3042', '3161', '6694'];
      }
      return isV2 ? ['3074', '6610', '6333', '3053'] : ['3078', '6610', '3053', '6333'];
    }

    // Fighter AD standard (Aatrox, Darius, Renekton, Riven, LeeSin, Vi, etc.)
    return isV2 ? ['6692', '3071', '6333', '3156'] : ['6610', '3071', '3053', '6333'];
  }

  /**
   * Sélectionne l'évolution obligatoire d'Atlas des mondes pour le rôle SUPPORT
   */
  selectSupportQuestEvolution(
    champion: LoLChampion,
    archetype: BuildType,
    profile: ChampionArchetypeProfile,
    analysis: CompAnalysis
  ): LoLItem {
    // 3869 Chant de sang, 3870 Traîneau du solstice, 3871 Opposition céleste, 3876 Zaz'Zak, 3877 Faiseur de rêves
    if (archetype === 'TANK') {
      return riotDataService.getItemById('3871') || riotDataService.getItemById('3870')!;
    }
    if (archetype === 'CARRY' && profile.isAp) {
      return riotDataService.getItemById('3876') || riotDataService.getItemById('3877')!;
    }
    if (profile.isEnchanter) {
      return archetype === 'VIABLE_2'
        ? riotDataService.getItemById('3870') || riotDataService.getItemById('3877')!
        : riotDataService.getItemById('3877') || riotDataService.getItemById('3870')!;
    }
    if (profile.isAdSupport) {
      if (champion.id === 'Pyke' || champion.id === 'Camille' || champion.id === 'Pantheon') {
        return archetype === 'VIABLE_2' || analysis.enemyThreats.assassinBursts
          ? riotDataService.getItemById('3871')!
          : riotDataService.getItemById('3869')!;
      }
      return riotDataService.getItemById('3869') || riotDataService.getItemById('3870')!;
    }
    if (profile.isTankSupport) {
      if (archetype === 'VIABLE_2' || analysis.enemyThreats.assassinBursts || analysis.enemyThreats.heavyDive) {
        return riotDataService.getItemById('3871') || riotDataService.getItemById('3870')!;
      }
      return ['Bard', 'Thresh', 'Braum', 'Rakan', 'Maokai'].includes(champion.id)
        ? riotDataService.getItemById('3870')!
        : riotDataService.getItemById('3871')!;
    }
    // Mage Support
    return riotDataService.getItemById('3876') || riotDataService.getItemById('3877')!;
  }

  /**
   * Sélectionne 5 (SUPPORT) ou 6 (autres rôles) objets distincts optimaux avec respect strict des groupes uniques
   */
  private pickOptimalItems(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis,
    preferredIds: string[],
    targetCount: number,
    supportQuestItem?: LoLItem,
    enemyLaner?: LoLChampion | null,
    avoidFirstItemId?: string
  ): { fullItems: LoLItem[]; situational: LoLItem[]; scoreBreakdown: BuildScoreBreakdown } {
    const profile = this.analyzeChampionArchetypeProfile(champion, role);
    const pool = riotDataService.getCompletedLegendaryItems();
    const scored = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, archetype, carryVariant, analysis, enemyLaner))
      .filter(s => s.total > -100)
      .sort((a, b) => b.total - a.total);

    const chosen: ScoredItemDetail[] = [];
    const chosenIds = new Set<string>();
    const usedUniqueGroups = new Set<UniqueItemGroup>();
    let critItemCount = 0;

    // Si Support possède Chant de sang (3869), verrouiller SPELLBLADE pour ne jamais cumuler Trinité/Liche/Gantelet
    if (supportQuestItem?.id === '3869') {
      usedUniqueGroups.add('SPELLBLADE');
    }

    const canAdd = (detail: ScoredItemDetail | undefined): boolean => {
      if (!detail || chosenIds.has(detail.item.id)) return false;
      const item = detail.item;
      const ug = item.uniqueGroup || 'NONE';
      if (ug !== 'NONE' && usedUniqueGroups.has(ug)) return false;

      const v = item.statVector;
      if ((v?.crit || 0) > 0) {
        if (critItemCount >= profile.maxCritItems) return false;
      }
      return true;
    };

    const addItem = (detail: ScoredItemDetail) => {
      chosen.push(detail);
      chosenIds.add(detail.item.id);
      const ug = detail.item.uniqueGroup || 'NONE';
      if (ug !== 'NONE') usedUniqueGroups.add(ug);
      if ((detail.item.statVector?.crit || 0) > 0) critItemCount += 1;
    };

    // 1. Ancrer les objets signature cohérents (en évitant le 1er objet de VIABLE_1 si on construit VIABLE_2)
    for (const prefId of preferredIds) {
      if (chosen.length >= Math.min(3, targetCount)) break;
      if (avoidFirstItemId && prefId === avoidFirstItemId && chosen.length === 0) continue;
      const match = scored.find(s => s.item.id === prefId);
      if (match && match.kitAffinity > -10 && canAdd(match)) {
        addItem(match);
      }
    }

    // 2. Compléter jusqu'à targetCount (5 pour Support, 6 pour autres rôles) par score décroissant
    for (const candidate of scored) {
      if (chosen.length >= targetCount) break;
      if (avoidFirstItemId && candidate.item.id === avoidFirstItemId && chosen.length === 0) continue;
      if (canAdd(candidate)) {
        addItem(candidate);
      }
    }

    // 3. Sécurité absolue si jamais le pool filtré était court
    if (chosen.length < targetCount) {
      const fallbackAll = riotDataService
        .getCompletedLegendaryItems()
        .map(item => this.scoreItemForArchetype(item, champion, role, archetype, carryVariant, analysis, enemyLaner))
        .sort((a, b) => b.total - a.total);
      for (const fb of fallbackAll) {
        if (chosen.length >= targetCount) break;
        if (canAdd(fb)) addItem(fb);
      }
    }

    const situational = scored
      .filter(s => !chosenIds.has(s.item.id) && (s.item.uniqueGroup === 'NONE' || !usedUniqueGroups.has(s.item.uniqueGroup || 'NONE')))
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
      fullItems: chosen.map(c => c.item).slice(0, targetCount),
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
   * Valide et normalise une liste d'objets (utilisé pour le Build 6 BROKEN IA afin d'éliminer toute incohérence)
   */
  validateAndNormalizeBuildItems(
    rawItems: LoLItem[],
    champion: LoLChampion,
    role: LoLRole,
    analysis: CompAnalysis,
    supportQuestItem?: LoLItem
  ): LoLItem[] {
    const profile = this.analyzeChampionArchetypeProfile(champion, role);
    const targetCount = role === 'SUPPORT' ? 5 : 6;
    const valid: LoLItem[] = [];
    const seenIds = new Set<string>();
    const usedGroups = new Set<UniqueItemGroup>();
    let critCount = 0;

    if (supportQuestItem?.id === '3869') {
      usedGroups.add('SPELLBLADE');
    }

    const canAccept = (item: LoLItem): boolean => {
      if (item.isBoots || item.isStarter || item.isSupportQuestEvolution || item.isJunglePet) return false;
      if (seenIds.has(item.id)) return false;
      if (item.rangedOnly && profile.isMelee) return false;
      if (item.meleeOnly && !profile.isMelee) return false;
      const v = item.statVector || createEmptyStatVector();
      if (profile.isManaless && v.mana > 0) return false;
      const ug = item.uniqueGroup || 'NONE';
      if (ug !== 'NONE' && usedGroups.has(ug)) return false;
      if (v.crit > 0 && critCount >= profile.maxCritItems) return false;
      return true;
    };

    const pushItem = (item: LoLItem) => {
      valid.push(item);
      seenIds.add(item.id);
      const ug = item.uniqueGroup || 'NONE';
      if (ug !== 'NONE') usedGroups.add(ug);
      if ((item.statVector?.crit || 0) > 0) critCount += 1;
    };

    for (const item of rawItems) {
      if (valid.length >= targetCount) break;
      if (item && canAccept(item)) {
        pushItem(item);
      }
    }

    if (valid.length < targetCount) {
      const carryVariant = this.resolveCarryVariant(champion, role);
      const pool = riotDataService
        .getCompletedLegendaryItems()
        .map(it => this.scoreItemForArchetype(it, champion, role, 'VIABLE_1', carryVariant, analysis))
        .sort((a, b) => b.total - a.total)
        .map(s => s.item);

      for (const candidate of pool) {
        if (valid.length >= targetCount) break;
        if (canAccept(candidate)) {
          pushItem(candidate);
        }
      }
    }

    return valid.slice(0, targetCount);
  }

  /**
   * Sélectionne la botte optimale (1 botte dédiée) selon le rôle, l'archétype et la composition adverse
   */
  selectOptimalBoots(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    analysis: CompAnalysis,
    enemyLaner?: LoLChampion | null
  ): LoLItem {
    const adPct = analysis.enemyDamageSplit.adPercentage;
    const apPct = analysis.enemyDamageSplit.apPercentage;
    const heavyCc = analysis.enemyThreats.heavyCc;
    const profile = this.analyzeChampionArchetypeProfile(champion, role);

    if (archetype === 'TANK') {
      return heavyCc || apPct > 52
        ? riotDataService.getItemById('3111')!
        : riotDataService.getItemById('3047')!;
    }
    if (archetype === 'BRUISER') {
      if (heavyCc || apPct >= 55 || enemyLaner?.damageProfile === 'AP') return riotDataService.getItemById('3111')!;
      if (adPct >= 58 || enemyLaner?.damageProfile === 'AD') return riotDataService.getItemById('3047')!;
      return riotDataService.getItemById('3158') || riotDataService.getItemById('3047')!;
    }
    if (archetype === 'CARRY') {
      if (carryVariant === 'APC') return riotDataService.getItemById('3020')!;
      return profile.isLethalityAssassin ? riotDataService.getItemById('3158')! : riotDataService.getItemById('3006')!;
    }

    // VIABLE_1 & VIABLE_2
    if (role === 'SUPPORT') {
      if (profile.isMageSupport) return riotDataService.getItemById('3020')!;
      if (archetype === 'VIABLE_2' && (profile.isTankSupport || ['Bard', 'Pyke', 'Janna'].includes(champion.id))) {
        return riotDataService.getItemById('3010') || riotDataService.getItemById('3009')!;
      }
      if (profile.isTankSupport) {
        return heavyCc ? riotDataService.getItemById('3111')! : riotDataService.getItemById('3047')!;
      }
      return riotDataService.getItemById('3158')!;
    }

    if (profile.isPureTank) {
      return heavyCc || apPct >= 52 ? riotDataService.getItemById('3111')! : riotDataService.getItemById('3047')!;
    }
    if (profile.isAp) {
      if (archetype === 'VIABLE_2' && (heavyCc || profile.isApBruiser)) {
        return riotDataService.getItemById('3111') || riotDataService.getItemById('3158')!;
      }
      return riotDataService.getItemById('3020')!;
    }
    if (profile.isCritCarry || profile.isOnHitCarry) {
      if (champion.id === 'Jhin') return riotDataService.getItemById('3009')!;
      return riotDataService.getItemById('3006')!;
    }
    if (archetype === 'VIABLE_2') {
      if (heavyCc || enemyLaner?.damageProfile === 'AP') return riotDataService.getItemById('3111')!;
      if (adPct >= 58 || enemyLaner?.damageProfile === 'AD') return riotDataService.getItemById('3047')!;
    }
    if (heavyCc) return riotDataService.getItemById('3111')!;
    if (adPct >= 62) return riotDataService.getItemById('3047')!;
    return riotDataService.getItemById('3158') || riotDataService.getItemById('3047')!;
  }

  /**
   * Sélectionne le Starter obligatoire adapté à la lane, au rôle et au matchup direct
   */
  selectStarterItem(
    champion: LoLChampion,
    role: LoLRole,
    archetype: BuildType,
    carryVariant: 'ADC' | 'APC',
    enemyLaner?: LoLChampion | null
  ): LoLItem {
    const profile = this.analyzeChampionArchetypeProfile(champion, role);

    // 1. SUPPORT : Atlas des mondes obligatoire
    if (role === 'SUPPORT') {
      return riotDataService.getItemById('3865')!;
    }

    // 2. JUNGLE : Familier de jungle obligatoire (jamais d'objet Doran)
    if (role === 'JUNGLE') {
      if (archetype === 'TANK' || archetype === 'BRUISER' || profile.isPureTank) {
        return riotDataService.getItemById('1102') || riotDataService.getItemById('1103')!; // Bébé écraseur
      }
      if (profile.isAp && !profile.isApBruiser) {
        return riotDataService.getItemById('1101')!; // Bébé saute-nuages (mobilité/tempo)
      }
      if (archetype === 'VIABLE_2') {
        return riotDataService.getItemById('1101')!;
      }
      return riotDataService.getItemById('1103') || riotDataService.getItemById('1101')!; // Bébé flamme-griffe
    }

    // 3. TOP / MID / BOTTOM : Matchup-aware
    const enemyIsRanged =
      enemyLaner?.attackType === 'RANGED' ||
      (enemyLaner?.stats?.attackrange ?? 0) >= 350 ||
      Boolean(enemyLaner?.tags.includes('Marksman'));
    const enemyIsPoke = enemyLaner ? POKE_CHAMPIONS.has(enemyLaner.id) : false;

    if (archetype === 'TANK') return riotDataService.getItemById('1054')!;

    if (profile.isMelee && (enemyIsRanged || enemyIsPoke)) {
      return riotDataService.getItemById('1054')!; // Bouclier de Doran contre poke/ranged
    }

    if (archetype === 'CARRY' && carryVariant === 'APC') {
      return profile.isManaless ? riotDataService.getItemById('1082') || riotDataService.getItemById('1054')! : riotDataService.getItemById('1056')!;
    }

    if (profile.isAp) {
      if (profile.isManaless) {
        return enemyIsRanged ? riotDataService.getItemById('1054')! : riotDataService.getItemById('1082') || riotDataService.getItemById('1054')!;
      }
      if (archetype === 'VIABLE_2' && TEAR_PRIMARY_CHAMPIONS.has(champion.id)) {
        return riotDataService.getItemById('3070')!;
      }
      return riotDataService.getItemById('1056')!;
    }

    if (archetype === 'VIABLE_2' && TEAR_PRIMARY_CHAMPIONS.has(champion.id)) {
      return riotDataService.getItemById('3070')!;
    }

    return riotDataService.getItemById('1055')!;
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
        ? riotDataService.getItemById('3075')!
        : isApBuild
        ? riotDataService.getItemById('3165') || riotDataService.getItemById('3151')!
        : riotDataService.getItemById('3033') || riotDataService.getItemById('6609') || riotDataService.getItemById('3036')!;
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
        ? riotDataService.getItemById('3068')!
        : isApBuild
        ? riotDataService.getItemById('3135') || riotDataService.getItemById('3151')!
        : riotDataService.getItemById('3036') || riotDataService.getItemById('3071') || riotDataService.getItemById('3153')!;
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
        ? riotDataService.getItemById('4645')!
        : riotDataService.getItemById('6695') || riotDataService.getItemById('3071')!;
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
        ? riotDataService.getItemById('3157')!
        : isTankBuild
        ? riotDataService.getItemById('3143') || riotDataService.getItemById('3075')!
        : riotDataService.getItemById('3053') || riotDataService.getItemById('3026') || riotDataService.getItemById('6333')!;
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
        ? riotDataService.getItemById('3102')!
        : isTankBuild
        ? riotDataService.getItemById('3111')!
        : riotDataService.getItemById('3139') || riotDataService.getItemById('3111')!;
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
      const item = riotDataService.getItemById('3143') || riotDataService.getItemById('3110')!;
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
   * Construit l'ordre de priorité d'achat complet (Starter -> Bottes -> [Quête Support] -> Objets complets)
   */
  buildBuyPriority(
    starter: LoLItem,
    boots: LoLItem,
    fullItems: LoLItem[],
    archetype: BuildType,
    analysis: CompAnalysis,
    supportQuestItem?: LoLItem
  ): BuyPriorityStep[] {
    const steps: BuyPriorityStep[] = [];
    let stepNum = 1;

    if (starter) {
      steps.push({
        step: stepNum++,
        phase: starter.isJunglePet ? 'Familier Jungle' : starter.id === '3865' ? 'Objet Quête Support' : 'Départ',
        item: starter,
        reason: starter.isJunglePet
          ? 'Compagnon de jungle obligatoire pour le clear et l\'évolution de Châtiment.'
          : starter.id === '3865'
          ? 'Objet Support obligatoire : génère de l\'or passif et débloque les balises.'
          : 'Tenue de lane et génération de ressources dès 0:00.',
        goldTarget: starter.gold,
      });
    }

    if (boots) {
      steps.push({
        step: stepNum++,
        phase: 'Bottes',
        item: boots,
        reason:
          analysis.enemyThreats.heavyCc && boots.id === '3111'
            ? 'Ténacité vitale dès les premières escarmouches.'
            : 'Mobilité pour dodge, roam et tempo de lane.',
        goldTarget: boots.gold,
      });
    }

    if (supportQuestItem) {
      steps.push({
        step: stepNum++,
        phase: 'Évolution Atlas',
        item: supportQuestItem,
        reason: 'Transformation gratuite de la quête Support à 800 PO accumulées.',
        goldTarget: 0,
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
      'Amplifie vos dégâts ou votre survie avant les combats décisifs.',
      'Finalise le Full Build pour clore la partie.',
    ];

    const maxItems = supportQuestItem ? 5 : 6;
    fullItems.slice(0, maxItems).forEach((item, idx) => {
      steps.push({
        step: stepNum++,
        phase: labels[idx] || `Objet #${idx + 1}`,
        item,
        reason: reasons[idx] || 'Complète le build.',
        goldTarget: item.gold,
      });
    });

    return steps;
  }

  /**
   * Sélectionne les runes optimales selon le rôle, le champion et l'archétype
   */
  private selectRunes(champion: LoLChampion, role: LoLRole, archetype: BuildType, carryVariant: 'ADC' | 'APC') {
    const profile = this.analyzeChampionArchetypeProfile(champion, role);

    if (archetype === 'TANK' || (profile.isTankSupport && (archetype === 'VIABLE_1' || archetype === 'VIABLE_2'))) {
      const tree = RUNE_TREES_META.Resolve;
      const sec = role === 'SUPPORT' ? RUNE_TREES_META.Inspiration : RUNE_TREES_META.Precision;
      return {
        primaryTree: 'Resolve' as const,
        primaryKeystone: role === 'SUPPORT' || role === 'JUNGLE' ? tree.keystones[1] : tree.keystones[0],
        primarySlots: tree.slots.slice(1, 4),
        secondaryTree: role === 'SUPPORT' ? ('Inspiration' as const) : ('Precision' as const),
        secondarySlots: role === 'SUPPORT' ? [sec.slots[0], sec.slots[1]] : [sec.slots[0], sec.slots[5]],
        shards: {
          offense: '+8 Accélération de compétence (ou +10% AS)',
          flex: '+10-180 PV selon niveau',
          defense: '+65 PV de base (+10-180 PV)',
        },
      };
    }

    if (archetype === 'BRUISER') {
      const tree = RUNE_TREES_META.Precision;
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
          primaryKeystone: tree.keystones[0],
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
        primaryKeystone: ['Yasuo', 'Yone', 'Tryndamere', 'MasterYi'].includes(champion.id) ? tree.keystones[3] || tree.keystones[0] : tree.keystones[1],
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

    // VIABLE_1 / VIABLE_2
    if (profile.isEnchanter) {
      const tree = RUNE_TREES_META.Sorcery;
      const sec = RUNE_TREES_META.Resolve;
      return {
        primaryTree: 'Sorcery' as const,
        primaryKeystone: tree.keystones[0], // Aery
        primarySlots: [tree.slots[0], tree.slots[1], tree.slots[3]],
        secondaryTree: 'Resolve' as const,
        secondarySlots: [sec.slots[1], sec.slots[4] || sec.slots[2]],
        shards: DEFAULT_SHARDS,
      };
    }

    if (profile.isLethalityAssassin) {
      const tree = RUNE_TREES_META.Domination;
      const sec = archetype === 'VIABLE_2' ? RUNE_TREES_META.Precision : RUNE_TREES_META.Sorcery;
      return {
        primaryTree: 'Domination' as const,
        primaryKeystone: tree.keystones[0], // Électrocution
        primarySlots: [tree.slots[0], tree.slots[2], tree.slots[4]],
        secondaryTree: archetype === 'VIABLE_2' ? ('Precision' as const) : ('Sorcery' as const),
        secondarySlots: [sec.slots[0], sec.slots[2]],
        shards: DEFAULT_SHARDS,
      };
    }

    if (profile.isAp) {
      const useConq = profile.isApBruiser || archetype === 'VIABLE_2' && ['Sylas', 'Mordekaiser', 'Gwen', 'Diana', 'Cassiopeia', 'Swain'].includes(champion.id);
      if (useConq) {
        const tree = RUNE_TREES_META.Precision;
        const sec = RUNE_TREES_META.Resolve;
        return {
          primaryTree: 'Precision' as const,
          primaryKeystone: tree.keystones[0],
          primarySlots: [tree.slots[0], tree.slots[2], tree.slots[5]],
          secondaryTree: 'Resolve' as const,
          secondarySlots: [sec.slots[1], sec.slots[3]],
          shards: DEFAULT_SHARDS,
        };
      }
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
      primaryKeystone: profile.isCritCarry && !['Yasuo', 'Yone'].includes(champion.id) ? tree.keystones[1] : tree.keystones[0],
      primarySlots: [tree.slots[0], tree.slots[2], tree.slots[4]],
      secondaryTree: 'Resolve' as const,
      secondarySlots: [sec.slots[1], sec.slots[2]],
      shards: DEFAULT_SHARDS,
    };
  }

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
        ? `Prenez le niveau 2 sur la 2e vague (3 mêlés + 3 mages) pour sécuriser les charges d'Atlas des mondes et contrôler la rivière à 2:45.`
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
        : archetype === 'VIABLE_2'
        ? `Exploitez vos objets de contre-draft pour neutraliser la principale condition de victoire adverse en teamfight.`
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
   * Génère les 6 builds cohérents et intelligents :
   * 1) VIABLE 1 : Méta Optimale
   * 2) VIABLE 2 : Variante / Counter-Draft
   * 3) CARRY (ADC / APC)
   * 4) BRUISER
   * 5) TANK EHP
   * 6) BROKEN IA (aperçu local avant clic Gemini)
   */
  generateAllBuilds(champion: LoLChampion, draft: DraftState, role?: LoLRole): LoLBuild[] {
    const effectiveRole = role || draft.playerRole || 'TOP';
    const roleLabel = this.getRoleLabelFr(effectiveRole);
    const analysis = this.analyzeComp(draft);
    const enemyLaner = draft.enemies[effectiveRole];
    const carryVariant = this.resolveCarryVariant(champion, effectiveRole);
    const profile = this.analyzeChampionArchetypeProfile(champion, effectiveRole);
    const skillPriority = champion.skillPriorityDefault || riotDataService.inferSkillPriority(champion);
    const skillOrder = this.generateSkillOrderFromPriority(skillPriority);
    const targetItemCount = effectiveRole === 'SUPPORT' ? 5 : 6;

    const v1Prefs = this.getSignatureItemIds(champion, effectiveRole, 'VIABLE_1', carryVariant, profile, analysis, enemyLaner);
    const v2Prefs = this.getSignatureItemIds(champion, effectiveRole, 'VIABLE_2', carryVariant, profile, analysis, enemyLaner);
    const carryPrefs = this.getSignatureItemIds(champion, effectiveRole, 'CARRY', carryVariant, profile, analysis, enemyLaner);
    const bruiserPrefs = this.getSignatureItemIds(champion, effectiveRole, 'BRUISER', carryVariant, profile, analysis, enemyLaner);
    const tankPrefs = this.getSignatureItemIds(champion, effectiveRole, 'TANK', carryVariant, profile, analysis, enemyLaner);

    const defs: {
      type: BuildType;
      viabilityGroup: 'VIABLE' | 'ARCHETYPE' | 'AI';
      badgeLabel: string;
      title: string;
      tagline: string;
      description: string;
      winCondition: string;
      spikes: string[];
      prefs: string[];
    }[] = [
      {
        type: 'VIABLE_1',
        viabilityGroup: 'VIABLE',
        badgeLabel: 'VIABLE 1 : MÉTA OPTIMALE',
        title: `Méta Optimale · ${champion.name} (${roleLabel})`,
        tagline: `Plan standard le plus performant pour ${champion.name} en ${roleLabel} (Meraki + Gold Efficiency patch ${riotDataService.getVersion()}).`,
        description: `Respecte strictement le kit réel de ${champion.name} (${champion.damageProfile || 'AD'}, ${profile.isMelee ? 'Mêlée' : 'Distance'}${profile.isManaless ? ', Sans mana' : ''}) et les objets obligatoires de ${roleLabel}.`,
        winCondition: `Convertir votre pic de puissance Core 2 items en contrôle d'objectifs jusqu'au Full Build.`,
        spikes:
          effectiveRole === 'SUPPORT'
            ? ['Quête Atlas (Évolution)', '1er & 2e Objets Support', 'Contrôle Vision + Teamfight']
            : ['Niveau 6 (Ultime)', '1er & 2e Objets Core', `Full Build ${targetItemCount} Objets + Botte`],
        prefs: v1Prefs,
      },
      {
        type: 'VIABLE_2',
        viabilityGroup: 'VIABLE',
        badgeLabel: 'VIABLE 2 : COUNTER & VARIANTE',
        title: enemyLaner
          ? `Variante Counter vs ${enemyLaner.name} (${roleLabel})`
          : `Variante Tactique · ${champion.name} (${roleLabel})`,
        tagline: enemyLaner
          ? `Seconde voie viable adaptée au duel contre ${enemyLaner.name} et aux menaces de la draft.`
          : `Chemin d'objets alternatif viable privilégiant tempo, survie et adaptation de draft.`,
        description: `Ajuste le starter, les bottes et les premiers objets pour répondre directement au profil adverse (${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP) tout en gardant une cohérence totale avec ${champion.name}.`,
        winCondition: enemyLaner
          ? `Prendre l'ascendant sur ${enemyLaner.name} dès le 1er back et neutraliser les menaces clés adverses.`
          : `Adapter votre courbe de puissance pour combler les faiblesses de la composition.`,
        spikes: ['Starter & Bottes Matchup', 'Core 2 Objets Counter', 'Scaling Mid/Late Game'],
        prefs: v2Prefs,
      },
      {
        type: 'CARRY',
        viabilityGroup: 'ARCHETYPE',
        badgeLabel: `CARRY : ${carryVariant}`,
        title: `${carryVariant === 'APC' ? 'Carry Magique (APC)' : 'Carry Physique (ADC)'} · ${champion.name}`,
        tagline:
          carryVariant === 'APC'
            ? `Maximise la Puissance, la Pénétration Magique et le burst de sorts de ${champion.name}.`
            : `Maximise le DPS continu, la Pénétration d'Armure et le plafond offensif de ${champion.name}.`,
        description:
          carryVariant === 'APC'
            ? `Profil ${champion.damageProfile || 'AP'} : pousse les ratios AP à leur plafond sans aucune statistique AD/Crit inutile.`
            : `Profil ${champion.damageProfile || 'AD'} : optimise les dégâts bruts d'attaques et compétences sans stat gaspillée.`,
        winCondition: `Générer un différentiel de DPS massif en teamfight sous protection de votre équipe.`,
        spikes: ['1er Objet Carry', '3e Objet (Cap Dégâts)', 'Full Carry Late Game'],
        prefs: carryPrefs,
      },
      {
        type: 'BRUISER',
        viabilityGroup: 'ARCHETYPE',
        badgeLabel: 'ARCHÉTYPE : BRUISER',
        title: `Bruiser & Tenue · ${champion.name}`,
        tagline: `Équilibre combat prolongé : PV, Résistances, Accélération et dégâts soutenus.`,
        description: `Conçu pour absorber la première vague de burst en ${roleLabel} et gagner les escarmouches prolongées tout en respectant le type de dégâts de ${champion.name}.`,
        winCondition: `Dominer les 2v2/3v3 et les combats de rivière grâce à la régénération et aux PV bonus.`,
        spikes: ['Bottes Résistances + 1er Item', '2e Item PV/Dégâts', 'Cap 3-4 Objets Teamfight'],
        prefs: bruiserPrefs,
      },
      {
        type: 'TANK',
        viabilityGroup: 'ARCHETYPE',
        badgeLabel: 'ARCHÉTYPE : TANK EHP',
        title: `Tank & Colosse EHP · ${champion.name}`,
        tagline: `Maximise les PV Effectifs (EHP) face à ${analysis.enemyDamageSplit.adPercentage}% AD / ${analysis.enemyDamageSplit.apPercentage}% AP.`,
        description: `Sélectionne mathématiquement les pièces d'Armure, de Résistance Magique et de PV offrant le plus haut EHP contre la composition ennemie actuelle.`,
        winCondition: `Absorber les sorts clés adverses, contrôler les carrys ennemis et sécuriser les objectifs.`,
        spikes: ['Bottes Défensives', '2 Objets Tank (3500+ EHP)', 'Full Tank Indestructible'],
        prefs: tankPrefs,
      },
    ];

    let viable1FirstItemId: string | undefined;

    const builtFive: LoLBuild[] = defs.map(def => {
      const starter = this.selectStarterItem(champion, effectiveRole, def.type, carryVariant, enemyLaner);
      const supportQuestItem =
        effectiveRole === 'SUPPORT'
          ? this.selectSupportQuestEvolution(champion, def.type, profile, analysis)
          : undefined;
      const boots = this.selectOptimalBoots(champion, effectiveRole, def.type, carryVariant, analysis, enemyLaner);

      const { fullItems, situational, scoreBreakdown } = this.pickOptimalItems(
        champion,
        effectiveRole,
        def.type,
        carryVariant,
        analysis,
        def.prefs,
        targetItemCount,
        supportQuestItem,
        enemyLaner,
        def.type === 'VIABLE_2' ? viable1FirstItemId : undefined
      );

      if (def.type === 'VIABLE_1' && fullItems.length > 0) {
        viable1FirstItemId = fullItems[0].id;
      }

      const gameSpecificItems = this.buildGameSpecificItems(champion, def.type, carryVariant, analysis);
      const buyPriority = this.buildBuyPriority(starter, boots, fullItems, def.type, analysis, supportQuestItem);
      const runes = this.selectRunes(champion, effectiveRole, def.type, carryVariant);
      const coachNotes = this.createCoachNotes(champion, effectiveRole, def.type, carryVariant, draft, analysis);

      return {
        id: `${champion.id}-${def.type.toLowerCase()}-${effectiveRole.toLowerCase()}`,
        type: def.type,
        viabilityGroup: def.viabilityGroup,
        carryVariant: def.type === 'CARRY' ? carryVariant : undefined,
        badgeLabel: def.badgeLabel,
        title: def.title,
        tagline: def.tagline,
        description: def.description,
        winCondition: def.winCondition,
        powerSpikes: def.spikes,
        starterItems: [starter],
        supportQuestItem,
        boots,
        coreItems: fullItems.slice(0, 3),
        lateItems: fullItems.slice(3, targetItemCount),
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

    // Build 6 : Broken IA (aperçu algorithmique avant clic sur le bouton IA)
    const brokenPreview = this.createBrokenPreviewBuild(champion, effectiveRole, draft, analysis, carryVariant, skillOrder);

    const allBuilds = [...builtFive, brokenPreview];
    this.assignRecommendedBuild(allBuilds, champion, effectiveRole, analysis);
    return allBuilds;
  }

  /**
   * Détermine mathématiquement lequel des builds viables/archétypes est RECOMMANDÉ pour cette partie précise
   */
  private assignRecommendedBuild(
    builds: LoLBuild[],
    champion: LoLChampion,
    role: LoLRole,
    analysis: CompAnalysis
  ): void {
    const viable1 = builds[0];
    const viable2 = builds[1];
    const carry = builds[2];
    const bruiser = builds[3];
    const tank = builds[4];

    let winner = viable1;
    let reason = `Optimal pour ${champion.name} en ${this.getRoleLabelFr(role)} : meilleur équilibre Gold Efficiency (${viable1.scoreBreakdown?.avgItemGoldEfficiency || 105}%) et affinité de kit.`;

    if (analysis.allyNeedsFrontline && (champion.tags.includes('Tank') || role === 'TOP' || role === 'SUPPORT' || role === 'JUNGLE')) {
      if (analysis.enemyThreats.assassinBursts || analysis.enemyThreats.heavyDive) {
        winner = champion.tags.includes('Tank') ? tank : role === 'SUPPORT' ? viable2 : bruiser;
        reason = `Votre équipe manque de frontline (${analysis.allyFrontlineCount} tanks) face au burst/dive adverse : la survie prime.`;
      }
    } else if (analysis.enemyThreats.heavyTank && !champion.tags.includes('Tank') && role !== 'SUPPORT') {
      winner = (viable2.scoreBreakdown?.draftCounter || 0) >= (viable1.scoreBreakdown?.draftCounter || 0) ? viable2 : carry;
      reason = `L'ennemi aligne ${analysis.detectedEnemyThreatsDetailed?.tanks.length || 2}+ tanks : la pénétration et le DPS soutenu priment.`;
    } else if ((viable2.scoreBreakdown?.draftCounter || 0) > (viable1.scoreBreakdown?.draftCounter || 0) + 2.5) {
      winner = viable2;
      reason = `Le matchup direct et les menaces adverses favorisent cette variante Counter-Draft.`;
    } else if (champion.tags.includes('Tank') && (analysis.enemyDamageSplit.adPercentage >= 65 || analysis.enemyDamageSplit.apPercentage >= 65)) {
      winner = role === 'SUPPORT' ? viable1 : tank;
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
   * Aperçu local du Build 6 (Broken IA) validé par les mêmes garde-fous de rôle/manaless/mêlée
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
    const enemyLaner = draft.enemies[role];
    const profile = this.analyzeChampionArchetypeProfile(champion, role);
    const theory =
      CHAMPION_THEORIES[champion.name] ||
      CHAMPION_THEORIES[champion.id] ||
      generateDynamicExoticTheory(champion.name, role, champion.tags, champion.stats);

    const t1 = theory.exoticViable;
    const starter = this.selectStarterItem(champion, role, 'BROKEN_AI', carryVariant, enemyLaner);
    const supportQuestItem =
      role === 'SUPPORT' ? this.selectSupportQuestEvolution(champion, 'BROKEN_AI', profile, analysis) : undefined;
    const boots =
      t1.primaryTree === 'Sorcery' || t1.primaryTree === 'Domination'
        ? (profile.isAd && role !== 'SUPPORT' ? riotDataService.getItemById('3158') : riotDataService.getItemById('3020')) || riotDataService.getItemById('3158')!
        : riotDataService.getItemById('3009') || riotDataService.getItemById('3006')!;

    const prefItems = [...(t1.coreItemIds || []), ...(t1.lateItemIds || []), ...(t1.situationalItemIds || [])]
      .map(id => riotDataService.getItemById(id))
      .filter((i): i is LoLItem => Boolean(i));

    const targetCount = role === 'SUPPORT' ? 5 : 6;
    const chosen = this.validateAndNormalizeBuildItems(prefItems, champion, role, analysis, supportQuestItem);

    const tree = RUNE_TREES_META[t1.primaryTree] || RUNE_TREES_META.Domination;
    const keystone = tree.keystones[t1.primaryKeystoneIndex] || tree.keystones[0];
    const secTree = t1.primaryTree === 'Precision' ? RUNE_TREES_META.Resolve : RUNE_TREES_META.Precision;

    const gameSpecificItems = this.buildGameSpecificItems(champion, 'BROKEN_AI', carryVariant, analysis);
    const buyPriority = this.buildBuyPriority(starter, boots, chosen, 'BROKEN_AI', analysis, supportQuestItem);
    const baseCoach = this.createCoachNotes(champion, role, 'BROKEN_AI', carryVariant, draft, analysis);

    return {
      id: `${champion.id}-broken-preview-${role.toLowerCase()}`,
      type: 'BROKEN_AI',
      viabilityGroup: 'AI',
      badgeLabel: 'BUILD 6 : BROKEN IA',
      title: `${t1.title} (${roleLabel})`,
      tagline: t1.tagline,
      description: `${t1.description} (Cliquez sur "Générer Build Broken IA" pour lancer une analyse Gemini personnalisée sur les sorts et cette draft exacte.)`,
      winCondition: t1.winCondition,
      powerSpikes: t1.powerSpikes,
      starterItems: [starter],
      supportQuestItem,
      boots,
      coreItems: chosen.slice(0, 3),
      lateItems: chosen.slice(3, targetCount),
      fullItems: chosen.slice(0, targetCount),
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
    const enemyLaner = draft.enemies[role];
    const pool = riotDataService.getCompletedLegendaryItems();
    const topMetaItems = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, 'VIABLE_1', carryVariant, analysis, enemyLaner))
      .filter(s => s.total > -100)
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    const topCarryItems = pool
      .map(item => this.scoreItemForArchetype(item, champion, role, 'CARRY', carryVariant, analysis, enemyLaner))
      .filter(s => s.total > -100)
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
