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
}

export interface ChampionTacticalInfo {
  style: number;
  difficulty: number;
  damageType: 'kPhysical' | 'kMagic' | 'kMixed' | string;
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
  isBoots?: boolean;
  isStarter?: boolean;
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
  | 'META'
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
  badgeLabel: string;
  title: string;
  tagline: string;
  description: string;
  winCondition: string;
  powerSpikes: string[];
  starterItems: LoLItem[];
  boots: LoLItem;              // 1 Botte dédiée
  coreItems: LoLItem[];        // 3 premiers objets majeurs
  lateItems: LoLItem[];        // 3 derniers objets majeurs (= 6 objets complets au total)
  fullItems: LoLItem[];        // 6 objets complets ordonnés (core + late)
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

// === IN-GAME COMPANION & SECOND SCREEN STATE ===
export type SummonerSpellKey =
  | 'FLASH'
  | 'TELEPORT'
  | 'IGNITE'
  | 'CLEANSE'
  | 'GHOST'
  | 'EXHAUST'
  | 'HEAL'
  | 'BARRIER'
  | 'SMITE';

export interface SummonerSpellData {
  key: SummonerSpellKey;
  name: string;
  baseCooldown: number;
  iconUrl: string;
}

export interface SummonerSpellTimer {
  id: string;
  spellKey: SummonerSpellKey;
  role: LoLRole;
  enemyChampionId: string;
  baseCooldown: number;
  hasLucidityBoots: boolean;
  hasCosmicInsight: boolean;
  currentCooldown: number;
  endsAtGameSec: number | null;
  remainingSec: number;
  isActive: boolean;
}

export type NeutralObjectiveKey = 'VOIDGRUBS' | 'HERALD' | 'DRAGON' | 'BARON' | 'ELDER';

export interface ObjectiveTimer {
  key: NeutralObjectiveKey;
  name: string;
  spawnTimeSec: number;
  respawnTimeSec: number;
  despawnTimeSec?: number;
  nextSpawnSec: number;
  isAlive: boolean;
  iconUrl: string;
  tacticalNote: string;
}

export interface InGameMatchState {
  gameTimeSec: number;
  isRunning: boolean;
  gameMode: 'MANUAL' | 'LIVE_API_SYNC';
  summonerTimers: Record<string, SummonerSpellTimer>;
  objectives: Record<NeutralObjectiveKey, ObjectiveTimer>;
  playerRole: LoLRole;
  playerChampion: LoLChampion | null;
  enemyChampion: LoLChampion | null;
  adaptiveItemNotes: string[];
}
