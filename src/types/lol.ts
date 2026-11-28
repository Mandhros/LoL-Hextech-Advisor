/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type LoLRole = 'TOP' | 'JUNGLE' | 'MID' | 'BOTTOM' | 'SUPPORT';

export type DamageType = 'AD' | 'AP' | 'HYBRID' | 'TRUE';

export interface ChampionSpell {
  id: string;
  key: 'Q' | 'W' | 'E' | 'R' | 'P';
  name: string;
  description: string;
  iconUrl: string;
  cooldown?: string;
  cost?: string;
  range?: string;
  ratios?: string;
  damageType?: string;
}

export interface ChampionStats {
  hp: number;
  hpperlevel: number;
  mp: number;
  armor: number;
  armorperlevel: number;
  spellblock: number;
  attackdamage: number;
  attackdamageperlevel: number;
  attackspeed: number;
  movespeed: number;
  attackrange?: number;
}

export interface ChampionTacticalInfo {
  style: number;
  difficulty: number;
  damageType: 'kPhysical' | 'kMagic' | 'kMixed' | string;
}

export interface ChampionRoleStats {
  playRate: number;   // % e.g. 8.4
  winRate?: number;   // % e.g. 50.8
  banRate?: number;   // % e.g. 12.1
}

export interface ChampionScalingProfile {
  adRatioScore: number;
  apRatioScore: number;
  hpRatioScore: number;
  armorRatioScore: number;
  mrRatioScore: number;
  asSynergyScore: number;
  critSynergyScore: number;
  onHitSynergyScore: number;
  hspSynergyScore: number;
  lethalitySynergyScore: number;
  spellbladeSynergyScore: number;
  isManaless: boolean;
  isMelee: boolean;
  source: 'MERAKI+CDRAGON' | 'CDRAGON+DDRAGON' | 'HEURISTIC';
}

export interface LoLChampion {
  id: string;            // e.g. 'Aatrox', 'Yasuo'
  key: string;           // numeric id e.g. '266'
  name: string;          // Nom affiché e.g. 'Aatrox'
  title: string;         // 'l'Épée des Darkin'
  blurb?: string;
  roles: LoLRole[];
  tags: string[];        // ['Fighter', 'Tank']
  iconUrl: string;
  splashUrl: string;
  stats: ChampionStats;
  spells: ChampionSpell[];
  damageProfile?: 'AD' | 'AP' | 'HYBRID';
  tacticalInfo?: ChampionTacticalInfo;
  skillPriorityDefault?: ('Q' | 'W' | 'E')[];
  resourceType?: string;
  attackType?: 'MELEE' | 'RANGED';
  globalRoleStats?: Partial<Record<LoLRole, ChampionRoleStats>>;
  scalingProfile?: ChampionScalingProfile;
}

export interface ItemStatVector {
  ad: number;
  ap: number;
  hp: number;
  armor: number;
  mr: number;
  as: number;         // % e.g. 35 for +35%
  crit: number;       // % e.g. 25 for +25%
  ah: number;         // Ability Haste
  lethality: number;
  armorPen: number;   // % e.g. 35
  magicPen: number;   // % e.g. 40
  flatMagicPen: number;
  lifesteal: number;  // %
  msFlat: number;
  msPct: number;      // %
  mana: number;
  hsp: number;        // % Heal & Shield Power
}

export type ItemThreatTag =
  | 'ANTI_HEAL'
  | 'ANTI_SHIELD'
  | 'ANTI_TANK'
  | 'ANTI_BURST'
  | 'ANTI_CC'
  | 'ANTI_CRIT'
  | 'ANTI_POKE';

export type UniqueItemGroup =
  | 'NONE'
  | 'LIFELINE'
  | 'LAST_WHISPER'
  | 'BLIGHT_PEN'
  | 'SPELLBLADE'
  | 'HYDRA'
  | 'TEAR'
  | 'IMMOLATE'
  | 'QUICKSILVER'
  | 'SUPPORT_QUEST'
  | 'JUNGLE_PET'
  | 'BOOTS';

export interface LoLItem {
  id: string;
  name: string;
  description: string;
  plainText?: string;
  gold: number;
  tags: string[];
  iconUrl: string;
  stats?: Record<string, string | number>;
  statVector?: ItemStatVector;
  goldValue?: number;
  goldEfficiency?: number;
  threatTags?: ItemThreatTag[];
  cdragonCategories?: string[];
  uniqueGroup?: UniqueItemGroup;
  synergyTags?: string[];
  isBoots?: boolean;
  isStarter?: boolean;
  isSupportQuestEvolution?: boolean;
  isJunglePet?: boolean;
  meleeOnly?: boolean;
  rangedOnly?: boolean;
  depth?: number;
}

export type RuneTreeKey = 'Precision' | 'Domination' | 'Sorcery' | 'Resolve' | 'Inspiration';

export interface RuneSelection {
  primaryTree: RuneTreeKey;
  primaryKeystone: {
    name: string;
    iconUrl: string;
    description: string;
  };
  primarySlots: {
    name: string;
    iconUrl: string;
    description: string;
  }[];
  secondaryTree: RuneTreeKey;
  secondarySlots: {
    name: string;
    iconUrl: string;
    description: string;
  }[];
  shards: {
    offense: string;
    flex: string;
    defense: string;
  };
}

export type BuildType =
  | 'VIABLE_1'
  | 'VIABLE_2'
  | 'CARRY'
  | 'BRUISER'
  | 'TANK'
  | 'BROKEN_AI';

export interface BuyPriorityStep {
  step: number;
  phase: string;
  item: LoLItem;
  reason: string;
  goldTarget: number;
}

export interface GameSpecificItemRecommendation {
  category: string;
  threatTag: ItemThreatTag;
  item: LoLItem;
  triggeredBy: string[];
  reason: string;
  priority: 'CRITIQUE' | 'HAUTE' | 'SITUATIONNELLE';
}

export interface BuildScoreBreakdown {
  totalScore: number;
  kitAffinity: number;
  goldEfficiency: number;
  draftCounter: number;
  allySynergy: number;
  roleFit: number;
  avgItemGoldEfficiency: number;
}

export interface LoLBuild {
  id: string;
  type: BuildType;
  carryVariant?: 'ADC' | 'APC';
  viabilityGroup?: 'VIABLE' | 'ARCHETYPE' | 'AI';
  badgeLabel: string;
  title: string;
  tagline: string;
  description: string;
  winCondition: string;
  powerSpikes: string[];
  starterItems: LoLItem[];
  supportQuestItem?: LoLItem;  // Évolution obligatoire d'Atlas des mondes pour SUPPORT
  boots: LoLItem;              // 1 Botte dédiée
  coreItems: LoLItem[];        // 3 premiers objets majeurs
  lateItems: LoLItem[];        // 2 ou 3 derniers objets majeurs
  fullItems: LoLItem[];        // 5 objets (Support avec quête) ou 6 objets (autres rôles)
  situationalItems: LoLItem[]; // Options alternatives
  buyPriority: BuyPriorityStep[];
  gameSpecificItems: GameSpecificItemRecommendation[];
  isRecommendedForGame?: boolean;
  recommendationReason?: string;
  scoreBreakdown?: BuildScoreBreakdown;
  runes: RuneSelection;
  skillOrder: ('Q' | 'W' | 'E' | 'R')[]; // 18 éléments pour les niveaux 1 à 18
  coachNotes: {
    earlyPlan: string;
    matchupPlan: string;
    teamfightPlan: string;
    combo: string;
    warningTrap: string;
  };
  geminiTips: {
    combo: string;
    synergyHook: string;
    warningTrap: string;
  };
  mechanicAbused?: string;
  isAiGenerated?: boolean;
}

export interface DraftState {
  playerRole: LoLRole;
  playerChampion: LoLChampion | null;
  allies: Record<LoLRole, LoLChampion | null>;
  enemies: Record<LoLRole, LoLChampion | null>;
  bans: {
    blue: (LoLChampion | null)[]; // 5 bans alliés
    red: (LoLChampion | null)[];  // 5 bans ennemis
  };
}

export interface CompAnalysis {
  enemyDamageSplit: {
    adPercentage: number;
    apPercentage: number;
    truePercentage: number;
  };
  allyDamageSplit?: {
    adPercentage: number;
    apPercentage: number;
  };
  allyFrontlineCount?: number;
  allyNeedsFrontline?: boolean;
  enemyThreats: {
    heavyCc: boolean;
    heavyPoke: boolean;
    heavyDive: boolean;
    heavyTank: boolean;
    assassinBursts: boolean;
    heavyHeal?: boolean;
    heavyShield?: boolean;
    heavyCrit?: boolean;
  };
  detectedEnemyThreatsDetailed?: {
    heals: string[];
    shields: string[];
    tanks: string[];
    burstAssassins: string[];
    heavyCc: string[];
    crits: string[];
    poke: string[];
  };
  allySynergies: string[];
  suggestedFocus: string;
}

export type CoachSuggestionType = 'COUNTER' | 'SYNERGY' | 'BLIND_SAFE' | 'EXOTIC_CHEESE';

export interface DraftSuggestion {
  champion: LoLChampion;
  score: number;
  tier?: 'S+' | 'S' | 'A+' | 'A';
  synergyType: CoachSuggestionType;
  reason: string;
  winCondition?: string;
  lanePhasePlan?: string;
  teamfightRole?: string;
  coachWarning?: string;
  exoticBuildHook?: string;
  keyMatchupAdvantage?: string;
  dpmMetrics?: ChampionDpmMetrics;
}

export interface CoachDraftDiagnosis {
  verdict: string;
  damageAssessment: string;
  missingNeeds: string[];
  teamfightIdentity: string;
  priorityGamePlan: string;
}

// === METRIQUES STYLE DPM.LOL ===
export type ScalingCurve = 'EARLY' | 'MID' | 'LATE' | 'HYPER' | 'BALANCED';

export interface ChampionDpmMetrics {
  championId: string;
  role: LoLRole;
  expectedDpm: number;
  gd15: number;
  csd15: number;
  winrate: number;
  damageShare: number;
  earlyDominanceScore: number;
  killPressureLv3: number;
  killPressureLv6: number;
  scalingProfile: ScalingCurve;
  powerSpikes: string[];
  keyStrengths: string[];
  counterMatchups: Record<string, number>;
}

export interface MatchupDpmComparison {
  playerChamp: LoLChampion;
  enemyChamp: LoLChampion;
  role: LoLRole;
  playerMetrics: ChampionDpmMetrics;
  enemyMetrics: ChampionDpmMetrics;
  deltaDpm: number;
  deltaGd15: number;
  deltaCsd15: number;
  laneAdvantagePercent: number;
  laneFavorite: 'PLAYER' | 'ENEMY' | 'EVEN';
  tacticalKey: string;
  dangerWindow: string;
  winCondition: string;
}
