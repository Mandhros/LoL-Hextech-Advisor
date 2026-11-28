/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  LoLChampion,
  LoLItem,
  LoLRole,
  RuneTreeKey,
  ItemStatVector,
  ItemThreatTag,
  UniqueItemGroup,
  ChampionRoleStats,
  ChampionScalingProfile,
} from '../types/lol';
import { STARTER_CHAMPIONS } from '../data/starterChampions';
import { STARTER_ITEMS } from '../data/starterItems';
import { RUNE_TREES_META } from '../data/starterRunes';

const CACHE_KEY_VERSION = 'lol_advisor_ddragon_version';
const DEFAULT_PATCH = '14.23.1';
const CDRAGON_BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1';

const SUPPORT_QUEST_EVOLUTION_IDS = new Set(['3869', '3870', '3871', '3876', '3877']);
const SUPPORT_ALL_QUEST_IDS = new Set(['3865', '3866', '3867', '3869', '3870', '3871', '3876', '3877']);
const JUNGLE_PET_IDS = new Set(['1101', '1102', '1103']);

const UNIQUE_GROUP_BY_ID: Record<string, UniqueItemGroup> = {
  // Lifeline
  '3053': 'LIFELINE', // Sterak
  '3156': 'LIFELINE', // Maw
  '6673': 'LIFELINE', // Immortal Shieldbow
  '3040': 'LIFELINE', // Seraph's Embrace
  // Last Whisper / Armor Pen
  '3036': 'LAST_WHISPER', // Dominik
  '3033': 'LAST_WHISPER', // Mortal Reminder
  '6694': 'LAST_WHISPER', // Serylda
  '3071': 'LAST_WHISPER', // Black Cleaver
  '3302': 'LAST_WHISPER', // Terminus
  // Blight / Magic % Pen
  '3135': 'BLIGHT_PEN', // Void Staff
  '3137': 'BLIGHT_PEN', // Cryptbloom
  '8010': 'BLIGHT_PEN', // Bloodletter's Curse
  // Spellblade
  '3078': 'SPELLBLADE', // Trinity Force
  '3100': 'SPELLBLADE', // Lich Bane
  '6662': 'SPELLBLADE', // Iceborn Gauntlet
  '3869': 'SPELLBLADE', // Bloodsong
  // Hydra
  '3074': 'HYDRA', // Ravenous
  '3748': 'HYDRA', // Titanic
  '6698': 'HYDRA', // Profane
  '6631': 'HYDRA', // Stridebreaker
  // Tear
  '3042': 'TEAR', // Muramana
  '3121': 'TEAR', // Fimbulwinter
  '3003': 'TEAR', // Archangel's
  // Immolate
  '3068': 'IMMOLATE', // Sunfire
  '6664': 'IMMOLATE', // Hollow Radiance / Rookern check handled carefully below
  '2504': 'IMMOLATE',
  // Quicksilver
  '3139': 'QUICKSILVER',
  '6035': 'QUICKSILVER',
};

const RANGED_ONLY_ITEMS = new Set(['3085']); // Runaan's Hurricane

/**
 * Constantes officielles de valeur en or par point de statistique (référentiel Riot / Wiki LoL)
 */
export const RIOT_GOLD_VALUES = {
  ad: 35,            // Épée longue: 350 PO / 10 AD
  ap: 20,            // Tome d'amplification: 400 PO / 20 AP
  hp: 2.667,         // Cristal de rubis: 400 PO / 150 PV
  armor: 20,         // Armure d'étoffe: 300 PO / 15 Armure
  mr: 18,            // Cape de néant: 400 PO / ~22 RM
  as: 25,            // Dague: 250 PO / 10% AS
  crit: 40,          // Cape d'agilité: 600 PO / 15% Crit
  ah: 50,            // Granule rayonnant: 250 PO / 5 AH
  lethality: 30,     // Valeur référence par point de Létalité
  armorPen: 41.67,   // Par % de pénétration d'armure
  magicPen: 46.15,   // Par % de pénétration magique
  flatMagicPen: 31.11,
  lifesteal: 37.5,
  msFlat: 12,
  msPct: 80,
  mana: 1.4,
  hsp: 68.75,
} as const;

export function createEmptyStatVector(): ItemStatVector {
  return {
    ad: 0,
    ap: 0,
    hp: 0,
    armor: 0,
    mr: 0,
    as: 0,
    crit: 0,
    ah: 0,
    lethality: 0,
    armorPen: 0,
    magicPen: 0,
    flatMagicPen: 0,
    lifesteal: 0,
    msFlat: 0,
    msPct: 0,
    mana: 0,
    hsp: 0,
  };
}

export function computeGoldValue(v: ItemStatVector): number {
  return Math.round(
    v.ad * RIOT_GOLD_VALUES.ad +
    v.ap * RIOT_GOLD_VALUES.ap +
    v.hp * RIOT_GOLD_VALUES.hp +
    v.armor * RIOT_GOLD_VALUES.armor +
    v.mr * RIOT_GOLD_VALUES.mr +
    v.as * RIOT_GOLD_VALUES.as +
    v.crit * RIOT_GOLD_VALUES.crit +
    v.ah * RIOT_GOLD_VALUES.ah +
    v.lethality * RIOT_GOLD_VALUES.lethality +
    v.armorPen * RIOT_GOLD_VALUES.armorPen +
    v.magicPen * RIOT_GOLD_VALUES.magicPen +
    v.flatMagicPen * RIOT_GOLD_VALUES.flatMagicPen +
    v.lifesteal * RIOT_GOLD_VALUES.lifesteal +
    v.msFlat * RIOT_GOLD_VALUES.msFlat +
    v.msPct * RIOT_GOLD_VALUES.msPct +
    v.mana * RIOT_GOLD_VALUES.mana +
    v.hsp * RIOT_GOLD_VALUES.hsp
  );
}

class RiotDataService {
  private currentVersion: string = DEFAULT_PATCH;
  private champions: LoLChampion[] = STARTER_CHAMPIONS;
  private items: Record<string, LoLItem> = {};
  private cdragonItemsMap: Record<string, any> = {};
  private merakiChampionsMap: Record<string, any> = {};
  private merakiItemsMap: Record<string, any> = {};
  private globalRatesByChampKey: Record<string, Partial<Record<LoLRole, ChampionRoleStats>>> = {};
  private isLoaded: boolean = false;
  private cdragonConnected: boolean = false;
  private ddragonConnected: boolean = false;
  private merakiConnected: boolean = false;
  private globalRatesConnected: boolean = false;

  constructor() {
    const enriched: Record<string, LoLItem> = {};
    for (const item of Object.values(STARTER_ITEMS)) {
      enriched[item.id] = this.enrichItemStats(item);
    }
    this.items = enriched;

    this.champions = STARTER_CHAMPIONS.map(c => {
      const dmg = this.inferChampionDamageProfile(c);
      const meleeMages = new Set(['Sylas', 'Lillia', 'Gragas', 'Mordekaiser', 'Katarina', 'Akali', 'Fizz', 'Ekko', 'Diana', 'Gwen', 'Rumble', 'Amumu', 'Galio', 'Nunu', 'Zac', 'Singed', 'Kassadin']);
      const inferredRanged =
        c.attackType ||
        ((c.stats?.attackrange ?? 0) >= 350 || c.tags.includes('Marksman') || (c.tags.includes('Mage') && !meleeMages.has(c.id))
          ? 'RANGED'
          : 'MELEE');
      const updated = { ...c, damageProfile: dmg, attackType: inferredRanged };
      updated.scalingProfile = this.buildChampionScalingProfile(updated);
      return updated;
    });
  }

  async init(forceRefresh: boolean = false): Promise<void> {
    if (this.isLoaded && !forceRefresh) return;

    try {
      const versionResp = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', {
        cache: forceRefresh ? 'no-cache' : 'default',
      })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null);

      if (versionResp && Array.isArray(versionResp) && versionResp.length > 0) {
        this.currentVersion = versionResp[0];
        this.ddragonConnected = true;
        localStorage.setItem(CACHE_KEY_VERSION, this.currentVersion);
      } else {
        const cachedVersion = localStorage.getItem(CACHE_KEY_VERSION);
        if (cachedVersion) this.currentVersion = cachedVersion;
      }

      // Synchronisation parallèle Riot Data Dragon + CommunityDragon + Meraki Analytics + Global Role Rates
      await Promise.allSettled([
        this.syncCDragonItems(forceRefresh),
        this.syncMerakiData(forceRefresh),
        this.syncGlobalChampionRates(forceRefresh),
        this.syncRunesFromDDragon(forceRefresh),
      ]);

      await Promise.allSettled([
        this.syncChampionsFromDDragon(forceRefresh),
        this.syncItemsFromDDragon(forceRefresh),
      ]);
    } catch (e) {
      console.warn('RiotDataService: Utilisation du catalogue local de secours.', e);
    } finally {
      this.isLoaded = true;
    }
  }

  getDataSourceStatus(): {
    patch: string;
    ddragonConnected: boolean;
    cdragonConnected: boolean;
    merakiConnected: boolean;
    globalRatesConnected: boolean;
    championCount: number;
    itemCount: number;
  } {
    return {
      patch: this.currentVersion,
      ddragonConnected: this.ddragonConnected,
      cdragonConnected: this.cdragonConnected,
      merakiConnected: this.merakiConnected,
      globalRatesConnected: this.globalRatesConnected,
      championCount: this.champions.length,
      itemCount: Object.keys(this.items).length,
    };
  }

  /**
   * Cartographie experte des rôles méta compétitifs
   */
  private static readonly META_ROLE_MAPPING: Record<string, LoLRole[]> = {
    Aatrox: ['TOP'], Camille: ['TOP', 'SUPPORT'], Chogath: ['TOP', 'MID'], Darius: ['TOP'],
    DrMundo: ['TOP', 'JUNGLE'], Fiora: ['TOP'], Gangplank: ['TOP', 'MID'], Garen: ['TOP'],
    Gnar: ['TOP'], Gwen: ['TOP', 'JUNGLE'], Illaoi: ['TOP'], Irelia: ['TOP', 'MID'],
    Jax: ['TOP', 'JUNGLE'], Jayce: ['TOP', 'MID'], Kayle: ['TOP', 'MID'], Kennen: ['TOP'],
    Kled: ['TOP', 'MID'], Ksante: ['TOP'], Malphite: ['TOP', 'SUPPORT'], Mordekaiser: ['TOP', 'JUNGLE'],
    Nasus: ['TOP'], Olaf: ['TOP', 'JUNGLE'], Ornn: ['TOP'], Pantheon: ['TOP', 'MID', 'SUPPORT', 'JUNGLE'],
    Poppy: ['TOP', 'JUNGLE', 'SUPPORT'], Quinn: ['TOP'], Renekton: ['TOP'], Riven: ['TOP'],
    Rumble: ['TOP', 'MID', 'JUNGLE'], Sett: ['TOP', 'SUPPORT'], Shen: ['TOP', 'SUPPORT'],
    Sion: ['TOP'], TahmKench: ['TOP', 'SUPPORT'], Teemo: ['TOP', 'SUPPORT'], Trundle: ['TOP', 'JUNGLE'],
    Tryndamere: ['TOP', 'MID'], Urgot: ['TOP'], Volibear: ['TOP', 'JUNGLE'], Warwick: ['TOP', 'JUNGLE'],
    Yorick: ['TOP'], Ambessa: ['TOP', 'JUNGLE'], Aurora: ['TOP', 'MID'],
    Amumu: ['JUNGLE', 'SUPPORT'], Belveth: ['JUNGLE'], Briar: ['JUNGLE'], Diana: ['JUNGLE', 'MID'],
    Ekko: ['JUNGLE', 'MID'], Elise: ['JUNGLE', 'SUPPORT'], Evelynn: ['JUNGLE'], Fiddlesticks: ['JUNGLE', 'SUPPORT'],
    Gragas: ['JUNGLE', 'TOP', 'MID'], Graves: ['JUNGLE'], Hecarim: ['JUNGLE'], Ivern: ['JUNGLE'],
    JarvanIV: ['JUNGLE'], Karthus: ['JUNGLE', 'BOTTOM'], Kayn: ['JUNGLE'], KhaZix: ['JUNGLE'],
    Kindred: ['JUNGLE'], LeeSin: ['JUNGLE'], Lillia: ['JUNGLE', 'TOP'], MasterYi: ['JUNGLE'],
    Nidalee: ['JUNGLE'], Nocturne: ['JUNGLE'], Nunu: ['JUNGLE'], Rammus: ['JUNGLE'],
    RekSai: ['JUNGLE', 'TOP'], Rengar: ['JUNGLE', 'TOP'], Sejuani: ['JUNGLE', 'TOP'], Shaco: ['JUNGLE', 'SUPPORT'],
    Shyvana: ['JUNGLE'], Skarner: ['JUNGLE', 'TOP'], Taliyah: ['JUNGLE', 'MID'], Udyr: ['JUNGLE', 'TOP'],
    Vi: ['JUNGLE'], Viego: ['JUNGLE'], MonkeyKing: ['JUNGLE', 'TOP'], XinZhao: ['JUNGLE'], Zac: ['JUNGLE', 'TOP', 'SUPPORT'],
    Ahri: ['MID'], Akali: ['MID', 'TOP'], Akshan: ['MID', 'TOP'], Anivia: ['MID'],
    Annie: ['MID', 'SUPPORT'], AurelionSol: ['MID'], Azir: ['MID'], Cassiopeia: ['MID', 'TOP'],
    Corki: ['MID', 'BOTTOM'], Fizz: ['MID'], Galio: ['MID', 'SUPPORT'], Hwei: ['MID', 'SUPPORT'],
    Kassadin: ['MID'], Katarina: ['MID'], LeBlanc: ['MID'], Lissandra: ['MID'],
    Lux: ['MID', 'SUPPORT'], Malzahar: ['MID'], Neeko: ['MID', 'SUPPORT'], Orianna: ['MID'],
    Qiyana: ['MID'], Ryze: ['MID', 'TOP'], Swain: ['MID', 'SUPPORT', 'BOTTOM'],
    Sylas: ['MID', 'TOP', 'JUNGLE'], Syndra: ['MID'], Talon: ['MID', 'JUNGLE'], TwistedFate: ['MID', 'TOP'],
    Veigar: ['MID', 'BOTTOM'], Velkoz: ['MID', 'SUPPORT'], Vex: ['MID'], Viktor: ['MID'],
    Vladimir: ['MID', 'TOP'], Xerath: ['MID', 'SUPPORT'], Yasuo: ['MID', 'TOP'], Yone: ['MID', 'TOP'],
    Zed: ['MID', 'JUNGLE'], Zoe: ['MID'], Mel: ['MID', 'SUPPORT'],
    Aphelios: ['BOTTOM'], Ashe: ['BOTTOM', 'SUPPORT'], Caitlyn: ['BOTTOM'], Draven: ['BOTTOM'],
    Ezreal: ['BOTTOM'], Jhin: ['BOTTOM'], Jinx: ['BOTTOM'], Kaisa: ['BOTTOM'],
    Kalista: ['BOTTOM'], KogMaw: ['BOTTOM'], Lucian: ['BOTTOM', 'MID'], MissFortune: ['BOTTOM'],
    Nilah: ['BOTTOM'], Samira: ['BOTTOM'], Sivir: ['BOTTOM'], Smolder: ['BOTTOM', 'MID'],
    Tristana: ['BOTTOM', 'MID'], Twitch: ['BOTTOM', 'SUPPORT'], Varus: ['BOTTOM', 'MID'],
    Vayne: ['BOTTOM', 'TOP'], Xayah: ['BOTTOM'], Zeri: ['BOTTOM'], Ziggs: ['BOTTOM', 'MID'],
    Alistar: ['SUPPORT'], Bard: ['SUPPORT'], Blitzcrank: ['SUPPORT'], Brand: ['SUPPORT', 'JUNGLE', 'MID'],
    Braum: ['SUPPORT'], Janna: ['SUPPORT'], Karma: ['SUPPORT', 'MID'], Leona: ['SUPPORT'],
    Lulu: ['SUPPORT'], Milio: ['SUPPORT'], Morgana: ['SUPPORT', 'JUNGLE'],
    Nami: ['SUPPORT'], Nautilus: ['SUPPORT'], Pyke: ['SUPPORT', 'MID'], Rakan: ['SUPPORT'],
    Rell: ['SUPPORT', 'JUNGLE'], Renata: ['SUPPORT'], Senna: ['SUPPORT', 'BOTTOM'], Seraphine: ['SUPPORT', 'BOTTOM', 'MID'],
    Sona: ['SUPPORT'], Soraka: ['SUPPORT'], Taric: ['SUPPORT'], Thresh: ['SUPPORT'], Yuumi: ['SUPPORT'],
    Zyra: ['SUPPORT', 'JUNGLE'],
  };

  /**
   * Charge Meraki Analytics champions & items via le proxy serveur sans clé (ou cache)
   */
  private async syncMerakiData(forceRefresh: boolean): Promise<void> {
    const suffix = forceRefresh ? '?refresh=1' : '';
    const [champRes, itemRes] = await Promise.allSettled([
      fetch(`/api/lol-data/meraki-champions${suffix}`).then(r => (r.ok ? r.json() : null)),
      fetch(`/api/lol-data/meraki-items${suffix}`).then(r => (r.ok ? r.json() : null)),
    ]);

    if (champRes.status === 'fulfilled' && champRes.value?.champions && Object.keys(champRes.value.champions).length > 0) {
      this.merakiChampionsMap = champRes.value.champions;
      this.merakiConnected = true;
    }
    if (itemRes.status === 'fulfilled' && itemRes.value?.items && Object.keys(itemRes.value.items).length > 0) {
      this.merakiItemsMap = itemRes.value.items;
      this.merakiConnected = true;
    }
  }

  /**
   * Charge les taux globaux de jeu/victoire par rôle (Meraki championrates + CDragon stats)
   */
  private async syncGlobalChampionRates(forceRefresh: boolean): Promise<void> {
    try {
      const suffix = forceRefresh ? '?refresh=1' : '';
      const res = await fetch(`/api/lol-data/champion-rates${suffix}`);
      if (!res.ok) return;
      const json = await res.json();
      if (json?.data && Object.keys(json.data).length > 0) {
        this.globalRatesByChampKey = json.data;
        this.globalRatesConnected = true;
      }
    } catch {
      // Fallback silencieux sur META_ROLE_MAPPING
    }
  }

  /**
   * Charge les métadonnées CommunityDragon pour les objets (catégories & flags Riot officiels)
   */
  private async syncCDragonItems(forceRefresh: boolean): Promise<void> {
    try {
      const res = await fetch(`${CDRAGON_BASE}/items.json`, {
        cache: forceRefresh ? 'no-cache' : 'default',
      });
      if (!res.ok) return;
      const arr = await res.json();
      if (!Array.isArray(arr)) return;
      const map: Record<string, any> = {};
      for (const it of arr) {
        if (it?.id) map[String(it.id)] = it;
      }
      this.cdragonItemsMap = map;
      this.cdragonConnected = true;
    } catch (err) {
      console.warn('CommunityDragon items indisponibles, poursuite via Data Dragon:', err);
    }
  }

  /**
   * Synchronisation des champions officiels depuis Data Dragon + enrichissement Meraki & Rates
   */
  private async syncChampionsFromDDragon(forceRefresh: boolean): Promise<void> {
    try {
      const url = `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/data/fr_FR/champion.json`;
      const res = await fetch(url, { cache: forceRefresh ? 'no-cache' : 'default' });
      if (!res.ok) return;

      const data = await res.json();
      if (!data?.data) return;

      this.ddragonConnected = true;
      const remoteChampsMap: Record<string, any> = data.data;
      const starterById = new Map(STARTER_CHAMPIONS.map(c => [c.id, c]));
      const mergedList: LoLChampion[] = [];

      for (const [id, raw] of Object.entries(remoteChampsMap)) {
        const starter = starterById.get(id);
        const meraki = this.merakiChampionsMap[id] || this.merakiChampionsMap[raw.name] || null;
        const rateEntry = this.globalRatesByChampKey[String(raw.key)] || this.globalRatesByChampKey[id] || undefined;

        let roles = RiotDataService.META_ROLE_MAPPING[id] || starter?.roles || this.inferRolesFromTags(raw.tags || []);
        if (rateEntry) {
          const validGlobalRoles = (Object.entries(rateEntry) as [LoLRole, ChampionRoleStats][])
            .filter(([, st]) => (st?.playRate || 0) >= 0.8)
            .sort((a, b) => (b[1]?.playRate || 0) - (a[1]?.playRate || 0))
            .map(([r]) => r);
          if (validGlobalRoles.length > 0) {
            roles = Array.from(new Set([...validGlobalRoles, ...roles])).slice(0, 4);
          }
        }

        const attackrange = raw.stats?.attackrange ?? meraki?.attackRange ?? 175;
        const attackType: 'MELEE' | 'RANGED' =
          meraki?.attackType || (attackrange >= 350 ? 'RANGED' : 'MELEE');

        const champ: LoLChampion = {
          id: raw.id,
          key: raw.key,
          name: raw.name,
          title: raw.title,
          blurb: raw.blurb,
          roles,
          tags: raw.tags || starter?.tags || ['Fighter'],
          iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
          splashUrl: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${raw.id}_0.jpg`,
          stats: {
            hp: raw.stats.hp,
            hpperlevel: raw.stats.hpperlevel,
            mp: raw.stats.mp,
            armor: raw.stats.armor,
            armorperlevel: raw.stats.armorperlevel,
            spellblock: raw.stats.spellblock,
            attackdamage: raw.stats.attackdamage,
            attackdamageperlevel: raw.stats.attackdamageperlevel,
            attackspeed: raw.stats.attackspeed,
            movespeed: raw.stats.movespeed,
            attackrange,
          },
          resourceType: meraki?.resource || (raw.partype || (raw.stats.mp === 0 ? 'Sans mana' : 'Mana')),
          attackType,
          globalRoleStats: rateEntry,
          spells: starter?.spells || [
            {
              id: `${id}P`,
              key: 'P',
              name: `Passif : ${raw.name}`,
              description: `Compétence passive de ${raw.name}.`,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
              cooldown: 'Passif permanent',
              cost: 'Sans coût',
            },
            {
              id: `${id}Q`,
              key: 'Q',
              name: 'Sort A (Q)',
              description: `Compétence primaire de ${raw.name}.`,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
            },
            {
              id: `${id}W`,
              key: 'W',
              name: 'Sort Z (W)',
              description: `Compétence utilitaire de ${raw.name}.`,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
            },
            {
              id: `${id}E`,
              key: 'E',
              name: 'Sort E',
              description: `Compétence de mobilité ou contrôle de ${raw.name}.`,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
            },
            {
              id: `${id}R`,
              key: 'R',
              name: 'Ultime (R)',
              description: `Compétence ultime de ${raw.name}.`,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/champion/${raw.image.full}`,
            },
          ],
        };

        champ.damageProfile = this.inferChampionDamageProfile(champ, meraki);
        champ.scalingProfile = this.buildChampionScalingProfile(champ, meraki);
        champ.skillPriorityDefault = this.inferSkillPriority(champ);
        mergedList.push(champ);
      }

      if (mergedList.length > 0) {
        this.champions = mergedList.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      }
    } catch (err) {
      console.warn('Erreur de parsing des champions DDragon:', err);
    }
  }

  /**
   * Hydrate à la demande les sorts officiels (Data Dragon) ET le profil tactique CommunityDragon + Meraki
   */
  async fetchChampionDetailedSpells(championId: string): Promise<LoLChampion | undefined> {
    const champ = this.getChampionById(championId);
    if (!champ) return undefined;

    const alreadyHydrated =
      champ.spells &&
      champ.spells.length >= 5 &&
      !champ.spells[0].name.startsWith('Passif :') &&
      Boolean(champ.tacticalInfo);

    if (alreadyHydrated) {
      return champ;
    }

    try {
      const [ddRes, cdRes] = await Promise.allSettled([
        fetch(`https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/data/fr_FR/champion/${champ.id}.json`).then(r =>
          r.ok ? r.json() : null
        ),
        fetch(`${CDRAGON_BASE}/champions/${champ.key}.json`).then(r => (r.ok ? r.json() : null)),
      ]);

      const ddData = ddRes.status === 'fulfilled' ? ddRes.value : null;
      const cdData = cdRes.status === 'fulfilled' ? cdRes.value : null;
      const meraki = this.merakiChampionsMap[champ.id] || this.merakiChampionsMap[champ.name] || null;

      if (cdData) {
        this.cdragonConnected = true;
        if (cdData.tacticalInfo) {
          champ.tacticalInfo = {
            style: cdData.tacticalInfo.style,
            difficulty: cdData.tacticalInfo.difficulty,
            damageType: cdData.tacticalInfo.damageType,
          };
        }
      }

      const detailed = ddData?.data?.[champ.id];
      if (detailed) {
        const keys: ('Q' | 'W' | 'E' | 'R')[] = ['Q', 'W', 'E', 'R'];
        const realSpells = [
          {
            id: `${champ.id}P`,
            key: 'P' as const,
            name: detailed.passive?.name || `Passif : ${champ.name}`,
            description: this.cleanRiotItemDescription(detailed.passive?.description || ''),
            iconUrl: detailed.passive?.image?.full
              ? `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/passive/${detailed.passive.image.full}`
              : champ.iconUrl,
            cooldown: 'Passif permanent',
            cost: 'Sans coût',
          },
          ...detailed.spells.map((s: any, idx: number) => {
            const cdSpell = cdData?.spells?.[idx];
            const ratioHints: string[] = [];
            if (cdSpell?.coefficients) {
              Object.entries(cdSpell.coefficients).forEach(([k, val]: [string, any]) => {
                if (typeof val === 'number' && val > 0) {
                  ratioHints.push(`${k}: ${Math.round(val * 100)}%`);
                }
              });
            }
            const desc = this.cleanRiotItemDescription(s.description || '');
            return {
              id: `${champ.id}${keys[idx] || 'Q'}`,
              key: keys[idx] || ('Q' as const),
              name: s.name,
              description: desc,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/spell/${s.image.full}`,
              cooldown: s.cooldownBurn ? `${s.cooldownBurn} s` : undefined,
              cost: s.costBurn && s.costBurn !== '0' ? `${s.costBurn} ${champ.stats.mp > 0 ? 'Mana' : ''}`.trim() : 'Sans coût',
              range: s.rangeBurn && s.rangeBurn !== '0' ? `${s.rangeBurn}` : undefined,
              ratios: ratioHints.length > 0 ? ratioHints.join(' · ') : undefined,
            };
          }),
        ];
        champ.spells = realSpells;
      }

      champ.damageProfile = this.inferChampionDamageProfile(champ, meraki);
      champ.scalingProfile = this.buildChampionScalingProfile(champ, meraki);
      champ.skillPriorityDefault = this.inferSkillPriority(champ);
      return champ;
    } catch (e) {
      console.warn(`Impossible de charger les détails complets de ${champ.name}:`, e);
      return champ;
    }
  }

  /**
   * Synchronisation complète des objets officiels (Data Dragon + CommunityDragon + Meraki Analytics)
   */
  private async syncItemsFromDDragon(forceRefresh: boolean): Promise<void> {
    try {
      const url = `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/data/fr_FR/item.json`;
      const res = await fetch(url, { cache: forceRefresh ? 'no-cache' : 'default' });
      if (!res.ok) return;

      const data = await res.json();
      if (!data?.data) return;

      this.ddragonConnected = true;
      const remoteItems: Record<string, any> = data.data;
      const newItemsMap: Record<string, LoLItem> = { ...this.items };

      for (const [id, itemData] of Object.entries(remoteItems)) {
        const isSupportEvo = SUPPORT_QUEST_EVOLUTION_IDS.has(id);
        const isJunglePet = JUNGLE_PET_IDS.has(id);
        const isWorldAtlas = id === '3865';

        // Support evolutions ont parfois purchasable=false dans item.json car elles évoluent depuis Atlas des mondes!
        if (!isSupportEvo && !isJunglePet && !isWorldAtlas) {
          if (!itemData.gold?.purchasable || itemData.gold.total < 300) continue;
        }
        if (itemData.maps && !itemData.maps['11']) continue;
        if (itemData.requiredChampion || itemData.requiredAlly) continue;

        const cdragonMeta = this.cdragonItemsMap[id];
        const merakiMeta = this.merakiItemsMap[id];
        const cleanDesc = this.cleanRiotItemDescription(itemData.description || itemData.plaintext || '');
        const existingStarter = Object.values(STARTER_ITEMS).find(s => s.id === id);

        const baseItem: LoLItem = {
          id,
          name: itemData.name || existingStarter?.name || `Objet #${id}`,
          description: cleanDesc || existingStarter?.description || itemData.plaintext || 'Objet League of Legends.',
          plainText: itemData.plaintext,
          gold: itemData.gold?.total ?? existingStarter?.gold ?? 400,
          tags: itemData.tags || existingStarter?.tags || ['Damage'],
          iconUrl: `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/img/item/${id}.png`,
          stats: itemData.stats || {},
          isBoots: itemData.tags?.includes('Boots') || existingStarter?.isBoots,
          isStarter:
            isJunglePet ||
            isWorldAtlas ||
            (!isSupportEvo && (itemData.gold?.total <= 500 || existingStarter?.isStarter)),
          isSupportQuestEvolution: isSupportEvo,
          isJunglePet,
          depth: itemData.depth || (Array.isArray(itemData.from) ? 2 : 1),
          cdragonCategories: cdragonMeta?.categories || [],
        };

        newItemsMap[id] = this.enrichItemStats(baseItem, itemData.description || '', merakiMeta);
      }

      this.items = newItemsMap;
    } catch (err) {
      console.warn('Erreur sync items DDragon:', err);
    }
  }

  /**
   * Extrait les vecteurs de statistiques exacts (fusion DDragon + Meraki + Regex), les groupes uniques et la Gold Efficiency (%)
   */
  private enrichItemStats(item: LoLItem, rawXmlDescription: string = '', merakiMeta?: any): LoLItem {
    const v = createEmptyStatVector();
    const s = item.stats || {};
    const ms = merakiMeta?.stats;
    const text = `${item.description} ${rawXmlDescription} ${merakiMeta?.passiveEffects || ''} ${merakiMeta?.activeEffects || ''}`.toLowerCase();

    // 1. Prioriser Meraki quand disponible car les stats comme AH / Létalité / HSP / %Pen y sont exactes
    if (ms) {
      v.ad = ms.ad || 0;
      v.ap = ms.ap || 0;
      v.hp = ms.hp || 0;
      v.armor = ms.armor || 0;
      v.mr = ms.mr || 0;
      v.as = ms.as || 0;
      v.crit = ms.crit || 0;
      v.ah = ms.ah || 0;
      v.lethality = ms.lethality || 0;
      v.armorPen = ms.armorPen || 0;
      v.magicPen = ms.magicPen || 0;
      v.flatMagicPen = ms.flatMagicPen || 0;
      v.lifesteal = ms.lifesteal || 0;
      v.msFlat = ms.msFlat || 0;
      v.msPct = ms.msPct || 0;
      v.mana = ms.mana || 0;
      v.hsp = ms.hsp || 0;
    } else {
      if (typeof s.FlatPhysicalDamageMod === 'number') v.ad += s.FlatPhysicalDamageMod;
      if (typeof s.FlatMagicDamageMod === 'number') v.ap += s.FlatMagicDamageMod;
      if (typeof s.FlatHPPoolMod === 'number') v.hp += s.FlatHPPoolMod;
      if (typeof s.FlatArmorMod === 'number') v.armor += s.FlatArmorMod;
      if (typeof s.FlatSpellBlockMod === 'number') v.mr += s.FlatSpellBlockMod;
      if (typeof s.PercentAttackSpeedMod === 'number') v.as += Math.round(s.PercentAttackSpeedMod * 100);
      if (typeof s.FlatCritChanceMod === 'number') v.crit += Math.round(s.FlatCritChanceMod * 100);
      if (typeof s.PercentLifeStealMod === 'number') v.lifesteal += Math.round(s.PercentLifeStealMod * 100);
      if (typeof s.FlatMovementSpeedMod === 'number') v.msFlat += s.FlatMovementSpeedMod;
      if (typeof s.PercentMovementSpeedMod === 'number') v.msPct += Math.round(s.PercentMovementSpeedMod * 100);
      if (typeof s.FlatMPPoolMod === 'number') v.mana += s.FlatMPPoolMod;
    }

    // 2. Compléter via parsing XML/texte français & anglais si un champ est à 0
    const extractNum = (regex: RegExp): number => {
      const m = text.match(regex);
      return m ? parseFloat(m[1].replace(',', '.')) || 0 : 0;
    };

    if (v.ad === 0) v.ad = extractNum(/\+(\d+(?:[.,]\d+)?)\s*(?:dégâts d'attaque|attack damage|ad\b)/i);
    if (v.ap === 0) v.ap = extractNum(/\+(\d+(?:[.,]\d+)?)\s*(?:puissance|ability power|ap\b)/i);
    if (v.hp === 0) v.hp = extractNum(/\+(\d+(?:[.,]\d+)?)\s*(?:pv|points de vie|health)/i);
    if (v.armor === 0) v.armor = extractNum(/\+(\d+(?:[.,]\d+)?)\s*(?:armure|armor)/i);
    if (v.mr === 0) v.mr = extractNum(/\+(\d+(?:[.,]\d+)?)\s*(?:résistance magique|magic resist)/i);
    if (v.as === 0) v.as = extractNum(/\+(\d+(?:[.,]\d+)?)%\s*(?:vitesse d'attaque|attack speed)/i);
    if (v.crit === 0) v.crit = extractNum(/\+(\d+(?:[.,]\d+)?)%\s*(?:chance de coup critique|coups critiques|crit)/i);
    if (v.msFlat === 0) v.msFlat = extractNum(/\+(\d+)\s*vitesse de déplacement(?!\s*%)/i);
    if (v.msPct === 0) v.msPct = extractNum(/\+(\d+(?:[.,]\d+)?)%\s*vitesse de déplacement/i);

    if (v.ah === 0) v.ah = extractNum(/\+(\d+)\s*(?:accélération de compétence|ability haste|accélération)/i);
    if (v.lethality === 0) v.lethality = extractNum(/\+(\d+)\s*(?:létalité|lethality)/i);
    if (v.armorPen === 0) v.armorPen = extractNum(/\+(\d+)%\s*(?:de\s*)?(?:pénétration d'armure|armor penetration)/i);
    if (v.magicPen === 0) v.magicPen = extractNum(/\+(\d+)%\s*(?:de\s*)?(?:pénétration magique|magic penetration)/i);
    if (v.flatMagicPen === 0) v.flatMagicPen = extractNum(/\+(\d+)\s*(?:de\s*)?(?:pénétration magique|magic penetration)(?!\s*%)/i);
    if (v.hsp === 0) v.hsp = extractNum(/\+(\d+)%\s*(?:d'efficacité des\s*)?(?:soins et boucliers|heal and shield)/i);
    if (v.lifesteal === 0) v.lifesteal = extractNum(/\+(\d+(?:[.,]\d+)?)%\s*(?:vol de vie|omnivampirisme|life steal|omnivamp)/i);
    if (v.mana === 0) v.mana = extractNum(/\+(\d+)\s*mana(?!\s*regen|regén|régén)/i);

    // 3. Détection des groupes uniques & contraintes de jeu
    let uniqueGroup: UniqueItemGroup = item.uniqueGroup || UNIQUE_GROUP_BY_ID[item.id] || 'NONE';
    if (uniqueGroup === 'NONE') {
      if (item.isBoots) uniqueGroup = 'BOOTS';
      else if (SUPPORT_ALL_QUEST_IDS.has(item.id)) uniqueGroup = 'SUPPORT_QUEST';
      else if (JUNGLE_PET_IDS.has(item.id)) uniqueGroup = 'JUNGLE_PET';
      else if (text.includes('lien vital') || text.includes('lifeline')) uniqueGroup = 'LIFELINE';
      else if (text.includes('lame enchantée') || text.includes('spellblade')) uniqueGroup = 'SPELLBLADE';
      else if (text.includes('immolation') || text.includes('immolate')) uniqueGroup = 'IMMOLATE';
      else if (v.armorPen >= 25) uniqueGroup = 'LAST_WHISPER';
      else if (v.magicPen >= 25) uniqueGroup = 'BLIGHT_PEN';
    }

    // Cas spécial 6664 (Rookern kaénique vs Hollow Radiance selon patch)
    if (item.id === '6664' && !text.includes('immolat')) {
      uniqueGroup = 'NONE';
    }

    // 4. Tags de contre-menace
    const threatTags: ItemThreatTag[] = [];
    if (text.includes('hémorragie') || text.includes('grievous wounds') || text.includes('soins réduits')) {
      threatTags.push('ANTI_HEAL');
    }
    if (text.includes('réduit les boucliers') || text.includes('shield reaver') || item.id === '6695') {
      threatTags.push('ANTI_SHIELD');
    }
    if (
      v.armorPen >= 20 ||
      v.magicPen >= 25 ||
      text.includes('pv max') ||
      text.includes('max health') ||
      text.includes('réduit l\'armure') ||
      text.includes('réduit la résistance magique') ||
      ['3153', '3151', '3071', '3036', '3033', '3135', '3137', '4633', '3302'].includes(item.id)
    ) {
      threatTags.push('ANTI_TANK');
    }
    if (
      text.includes('stase') ||
      text.includes('stasis') ||
      text.includes('résurrection') ||
      text.includes('resurrect') ||
      text.includes('lien vital') ||
      text.includes('lifeline') ||
      text.includes('bouclier anti-sorts') ||
      ['3157', '3026', '3053', '3156', '3102', '6333', '6673', '3040'].includes(item.id)
    ) {
      threatTags.push('ANTI_BURST');
    }
    if (
      text.includes('ténacité') ||
      text.includes('tenacity') ||
      text.includes('dissipe tous les contrôles') ||
      ['3111', '3139', '3140', '3222'].includes(item.id)
    ) {
      threatTags.push('ANTI_CC');
    }
    if (
      (text.includes('coups critiques') && text.includes('réduit')) ||
      (text.includes('critical strike') && text.includes('reduce')) ||
      ['3143', '3110'].includes(item.id)
    ) {
      threatTags.push('ANTI_CRIT');
    }

    // 5. Synergy Tags pour le moteur intelligent
    const synergyTags: string[] = [];
    if (v.crit > 0) synergyTags.push('CRIT');
    if (text.includes('à l\'impact') || text.includes('on-hit') || ['3124', '3153', '6672', '3091', '3302', '3115'].includes(item.id)) {
      synergyTags.push('ON_HIT');
    }
    if (uniqueGroup === 'SPELLBLADE') synergyTags.push('SPELLBLADE');
    if (v.lethality > 0) synergyTags.push('LETHALITY');
    if (v.hsp > 0 || ['3107', '6617', '3504', '6616', '6620', '3222', '2065'].includes(item.id)) {
      synergyTags.push('ENCHANTER');
    }
    if (text.includes('brûl') || text.includes('burn') || ['3151', '2503', '3118', '3068'].includes(item.id)) {
      synergyTags.push('BURN');
    }

    const goldValue = computeGoldValue(v);
    const goldEfficiency = item.gold > 0 ? Math.round((goldValue / item.gold) * 100) : 100;

    return {
      ...item,
      statVector: v,
      goldValue,
      goldEfficiency,
      threatTags: Array.from(new Set(threatTags)),
      uniqueGroup,
      synergyTags,
      isSupportQuestEvolution: item.isSupportQuestEvolution || SUPPORT_QUEST_EVOLUTION_IDS.has(item.id),
      isJunglePet: item.isJunglePet || JUNGLE_PET_IDS.has(item.id),
      rangedOnly: item.rangedOnly || RANGED_ONLY_ITEMS.has(item.id),
    };
  }

  /**
   * Construit le profil de scaling détaillé d'un champion (Meraki + CDragon + Stats)
   */
  private buildChampionScalingProfile(champ: LoLChampion, meraki?: any): ChampionScalingProfile {
    const isManaless = champ.stats.mp === 0;
    const isMelee = (champ.attackType || ((champ.stats.attackrange ?? 175) >= 350 ? 'RANGED' : 'MELEE')) === 'MELEE';
    const ms = meraki?.scaling;

    const critChamps = new Set([
      'Yasuo', 'Yone', 'Tryndamere', 'Jinx', 'Caitlyn', 'Aphelios', 'Sivir', 'Tristana',
      'Xayah', 'Draven', 'Ashe', 'Jhin', 'Lucian', 'Samira', 'Nilah', 'Gangplank', 'Kindred', 'Yunara',
    ]);
    const onHitChamps = new Set([
      'KogMaw', 'Vayne', 'Kaisa', 'Varus', 'Kalista', 'MasterYi', 'Belveth', 'Kayle',
      'Azir', 'Teemo', 'Gwen', 'Twitch', 'Irelia', 'Jax', 'Warwick', 'Shyvana',
    ]);
    const spellbladeChamps = new Set([
      'Ezreal', 'Camille', 'Jax', 'Fiora', 'Nasus', 'Yorick', 'Gangplank', 'Vi',
      'MonkeyKing', 'Ekko', 'Fizz', 'Corki', 'Smolder', 'Hecarim', 'Trundle', 'Viktor', 'TwistedFate', 'Kassadin',
    ]);
    const hspChamps = new Set([
      'Lulu', 'Janna', 'Nami', 'Soraka', 'Sona', 'Milio', 'Yuumi', 'Karma', 'Renata', 'Seraphine', 'Ivern', 'Taric', 'Rakan',
    ]);
    const lethalityChamps = new Set([
      'Zed', 'Talon', 'Qiyana', 'KhaZix', 'Rengar', 'Kayn', 'Pyke', 'Naafiri', 'Pantheon', 'Jayce', 'Graves', 'MissFortune', 'Draven', 'Jhin', 'Varus',
    ]);

    const isAp = champ.damageProfile === 'AP';
    const isHybrid = champ.damageProfile === 'HYBRID';

    return {
      adRatioScore: ms?.adRatioScore ?? (isAp ? 10 : 140),
      apRatioScore: ms?.apRatioScore ?? (isAp ? 160 : isHybrid ? 110 : 15),
      hpRatioScore: ms?.hpRatioScore ?? (champ.tags.includes('Tank') ? 45 : 10),
      armorRatioScore: ms?.armorRatioScore ?? (['Malphite', 'Rammus', 'Ksante', 'Taric', 'Ornn'].includes(champ.id) ? 60 : 0),
      mrRatioScore: ms?.mrRatioScore ?? (['Galio', 'Ornn', 'Ksante'].includes(champ.id) ? 45 : 0),
      asSynergyScore: (champ.tags.includes('Marksman') || onHitChamps.has(champ.id) || critChamps.has(champ.id)) ? 85 : 20,
      critSynergyScore: critChamps.has(champ.id) ? 95 : (ms?.critSynergyScore ?? (champ.tags.includes('Marksman') ? 70 : 0)),
      onHitSynergyScore: onHitChamps.has(champ.id) ? 90 : (ms?.onHitSynergyScore ?? 0),
      hspSynergyScore: hspChamps.has(champ.id) ? 95 : (ms?.hspSynergyScore ?? 0),
      lethalitySynergyScore: lethalityChamps.has(champ.id)
        ? 90
        : (champ.tags.includes('Assassin') && !isAp && !critChamps.has(champ.id) && !onHitChamps.has(champ.id) && !champ.tags.includes('Fighter') ? 85 : 0),
      spellbladeSynergyScore: spellbladeChamps.has(champ.id) ? 90 : 15,
      isManaless,
      isMelee,
      source: meraki ? 'MERAKI+CDRAGON' : champ.tacticalInfo ? 'CDRAGON+DDRAGON' : 'HEURISTIC',
    };
  }

  /**
   * Détermine automatiquement si le champion est AD, AP ou HYBRID à partir de Meraki + CommunityDragon + DDragon
   */
  private inferChampionDamageProfile(champ: LoLChampion, meraki?: any): 'AD' | 'AP' | 'HYBRID' {
    const dt = champ.tacticalInfo?.damageType;
    if (dt === 'kMagic') return 'AP';
    if (dt === 'kPhysical') return 'AD';
    if (dt === 'kMixed') return 'HYBRID';

    const AP_ASSASSIN_FIGHTERS = new Set([
      'Akali', 'Diana', 'Ekko', 'Elise', 'Evelynn', 'Fizz', 'Gragas', 'Gwen',
      'Katarina', 'Kennen', 'Lillia', 'Mordekaiser', 'Nidalee', 'Rumble',
      'Shyvana', 'Singed', 'Sylas', 'Teemo', 'Vladimir', 'Amumu', 'Galio',
      'Malphite', 'Maokai', 'Nunu', 'Zac', 'Aurora', 'Mel', 'Swain', 'Fiddlesticks',
      'Zyra', 'Brand', 'Morgana', 'Karma', 'Seraphine', 'Lulu', 'Janna', 'Nami', 'Soraka', 'Sona', 'Milio', 'Yuumi', 'Renata',
    ]);
    const HYBRID_CHAMPS = new Set([
      'Kaisa', 'Kayle', 'KogMaw', 'Jax', 'Shaco', 'Twitch', 'Udyr', 'Varus',
      'Volibear', 'Ezreal', 'Corki', 'Smolder', 'Akshan', 'Katarina',
    ]);

    if (HYBRID_CHAMPS.has(champ.id)) return 'HYBRID';
    if (AP_ASSASSIN_FIGHTERS.has(champ.id)) return 'AP';
    if (meraki?.scaling?.dominantDamage && ['AD', 'AP', 'HYBRID'].includes(meraki.scaling.dominantDamage)) {
      return meraki.scaling.dominantDamage;
    }
    if (champ.tags.includes('Marksman')) return 'AD';
    if (champ.tags.includes('Mage') && !champ.tags.includes('Fighter')) return 'AP';
    if (champ.tags.includes('Support') && !champ.tags.includes('Tank') && !champ.tags.includes('Fighter')) return 'AP';

    const spellText = champ.spells.map(s => `${s.description} ${s.ratios || ''}`).join(' ').toLowerCase();
    const apHits = (spellText.match(/puissance|dégâts magiques|ap/g) || []).length;
    const adHits = (spellText.match(/dégâts d'attaque|dégâts physiques|ad/g) || []).length;
    if (apHits > adHits * 1.6) return 'AP';
    if (apHits > 2 && adHits > 2) return 'HYBRID';
    return 'AD';
  }

  /**
   * Infère la priorité de montée de sorts (Q/W/E) depuis les sorts officiels + archétypes
   */
  inferSkillPriority(champ: LoLChampion): ('Q' | 'W' | 'E')[] {
    const OVERRIDES: Record<string, ('Q' | 'W' | 'E')[]> = {
      Aatrox: ['Q', 'E', 'W'], Ahri: ['Q', 'W', 'E'], Akali: ['Q', 'E', 'W'], Alistar: ['Q', 'W', 'E'],
      Amumu: ['E', 'Q', 'W'], Anivia: ['E', 'Q', 'W'], Annie: ['Q', 'W', 'E'], Ashe: ['W', 'Q', 'E'],
      AurelionSol: ['Q', 'E', 'W'], Azir: ['W', 'Q', 'E'], Bard: ['Q', 'W', 'E'], Blitzcrank: ['Q', 'E', 'W'],
      Brand: ['W', 'E', 'Q'], Braum: ['Q', 'E', 'W'], Caitlyn: ['Q', 'W', 'E'], Camille: ['Q', 'E', 'W'],
      Cassiopeia: ['E', 'Q', 'W'], Chogath: ['Q', 'W', 'E'], Darius: ['Q', 'E', 'W'], Diana: ['Q', 'W', 'E'],
      Draven: ['Q', 'W', 'E'], DrMundo: ['Q', 'E', 'W'], Ekko: ['Q', 'E', 'W'], Elise: ['Q', 'W', 'E'],
      Evelynn: ['Q', 'E', 'W'], Ezreal: ['Q', 'E', 'W'], Fiddlesticks: ['W', 'Q', 'E'], Fiora: ['Q', 'E', 'W'],
      Fizz: ['E', 'W', 'Q'], Galio: ['Q', 'W', 'E'], Gangplank: ['Q', 'E', 'W'], Garen: ['E', 'Q', 'W'],
      Gnar: ['Q', 'W', 'E'], Gragas: ['Q', 'E', 'W'], Graves: ['Q', 'E', 'W'], Gwen: ['Q', 'E', 'W'],
      Hecarim: ['Q', 'E', 'W'], Hwei: ['Q', 'E', 'W'], Illaoi: ['Q', 'E', 'W'], Irelia: ['Q', 'E', 'W'],
      Janna: ['W', 'E', 'Q'], JarvanIV: ['Q', 'E', 'W'], Jax: ['W', 'E', 'Q'], Jayce: ['Q', 'W', 'E'],
      Jhin: ['Q', 'W', 'E'], Jinx: ['Q', 'W', 'E'], Kaisa: ['Q', 'E', 'W'], Karma: ['Q', 'E', 'W'],
      Karthus: ['Q', 'E', 'W'], Kassadin: ['E', 'Q', 'W'], Katarina: ['Q', 'E', 'W'], Kayle: ['E', 'Q', 'W'],
      Kayn: ['Q', 'W', 'E'], Kennen: ['Q', 'W', 'E'], KhaZix: ['Q', 'W', 'E'], Kindred: ['Q', 'W', 'E'],
      LeBlanc: ['W', 'Q', 'E'], LeeSin: ['Q', 'W', 'E'], Leona: ['W', 'E', 'Q'], Lillia: ['Q', 'W', 'E'],
      Lissandra: ['Q', 'W', 'E'], Lucian: ['Q', 'E', 'W'], Lulu: ['E', 'W', 'Q'], Lux: ['E', 'Q', 'W'],
      Malphite: ['Q', 'E', 'W'], Malzahar: ['E', 'Q', 'W'], MasterYi: ['Q', 'E', 'W'], MissFortune: ['Q', 'W', 'E'],
      Mordekaiser: ['Q', 'E', 'W'], Morgana: ['W', 'Q', 'E'], Nami: ['W', 'E', 'Q'], Nasus: ['Q', 'E', 'W'],
      Nautilus: ['Q', 'W', 'E'], Neeko: ['Q', 'E', 'W'], Nocturne: ['Q', 'E', 'W'], Nunu: ['Q', 'E', 'W'],
      Olaf: ['Q', 'E', 'W'], Orianna: ['Q', 'W', 'E'], Ornn: ['W', 'Q', 'E'], Pantheon: ['Q', 'W', 'E'],
      Poppy: ['Q', 'E', 'W'], Pyke: ['Q', 'E', 'W'], Qiyana: ['Q', 'W', 'E'], Quinn: ['Q', 'W', 'E'],
      Rakan: ['W', 'E', 'Q'], Rammus: ['Q', 'E', 'W'], Renekton: ['Q', 'E', 'W'], Rengar: ['Q', 'E', 'W'],
      Riven: ['Q', 'E', 'W'], Rumble: ['Q', 'E', 'W'], Ryze: ['Q', 'E', 'W'], Samira: ['Q', 'E', 'W'],
      Sejuani: ['W', 'Q', 'E'], Senna: ['Q', 'W', 'E'], Seraphine: ['Q', 'E', 'W'], Sett: ['W', 'Q', 'E'],
      Shaco: ['E', 'Q', 'W'], Shen: ['Q', 'E', 'W'], Sion: ['Q', 'W', 'E'], Sivir: ['Q', 'W', 'E'],
      Smolder: ['Q', 'W', 'E'], Sona: ['Q', 'W', 'E'], Soraka: ['W', 'Q', 'E'], Swain: ['Q', 'E', 'W'],
      Sylas: ['W', 'Q', 'E'], Syndra: ['Q', 'E', 'W'], TahmKench: ['Q', 'W', 'E'], Talon: ['W', 'Q', 'E'],
      Teemo: ['E', 'Q', 'W'], Thresh: ['Q', 'E', 'W'], Tristana: ['E', 'Q', 'W'], Trundle: ['Q', 'W', 'E'],
      Tryndamere: ['Q', 'E', 'W'], TwistedFate: ['Q', 'W', 'E'], Twitch: ['E', 'Q', 'W'], Udyr: ['Q', 'W', 'E'],
      Urgot: ['W', 'Q', 'E'], Varus: ['Q', 'W', 'E'], Vayne: ['W', 'Q', 'E'], Veigar: ['Q', 'W', 'E'],
      Velkoz: ['Q', 'W', 'E'], Vex: ['Q', 'W', 'E'], Vi: ['Q', 'E', 'W'], Viego: ['Q', 'W', 'E'],
      Viktor: ['E', 'Q', 'W'], Vladimir: ['Q', 'E', 'W'], Volibear: ['W', 'Q', 'E'], Warwick: ['W', 'Q', 'E'],
      MonkeyKing: ['Q', 'E', 'W'], Xayah: ['E', 'Q', 'W'], Xerath: ['Q', 'W', 'E'], XinZhao: ['W', 'Q', 'E'],
      Yasuo: ['Q', 'E', 'W'], Yone: ['Q', 'E', 'W'], Yorick: ['Q', 'E', 'W'], Yuumi: ['E', 'Q', 'W'],
      Zac: ['E', 'W', 'Q'], Zed: ['Q', 'E', 'W'], Zeri: ['Q', 'E', 'W'], Ziggs: ['Q', 'E', 'W'],
      Zoe: ['Q', 'E', 'W'], Zyra: ['E', 'Q', 'W'],
    };
    if (OVERRIDES[champ.id]) return OVERRIDES[champ.id];

    const qwe = (['Q', 'W', 'E'] as const).map(k => {
      const s = champ.spells.find(sp => sp.key === k);
      const text = (s?.description || '').toLowerCase();
      let score = k === 'Q' ? 10 : k === 'W' ? 5 : 4;
      if (text.includes('dégâts')) score += 6;
      if (text.includes('bouclier') || text.includes('soigne')) score += 3;
      return { k, score };
    });
    qwe.sort((a, b) => b.score - a.score);
    return qwe.map(x => x.k);
  }

  private async syncRunesFromDDragon(forceRefresh: boolean): Promise<void> {
    try {
      const url = `https://ddragon.leagueoflegends.com/cdn/${this.currentVersion}/data/fr_FR/runesReforged.json`;
      const res = await fetch(url, { cache: forceRefresh ? 'no-cache' : 'default' });
      if (!res.ok) return;

      const data = await res.json();
      if (!Array.isArray(data)) return;

      for (const tree of data) {
        const key = tree.key as RuneTreeKey;
        if (RUNE_TREES_META[key]) {
          RUNE_TREES_META[key].iconUrl = `https://ddragon.leagueoflegends.com/cdn/img/${tree.icon}`;

          if (tree.slots?.[0]?.runes) {
            RUNE_TREES_META[key].keystones = tree.slots[0].runes.map((r: any) => ({
              name: r.name,
              iconUrl: `https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`,
              description: (r.shortDesc || r.longDesc || '').replace(/<[^>]*>/g, ' ').trim(),
            }));
          }

          const allMinorSlots: { name: string; iconUrl: string; description: string }[] = [];
          for (let i = 1; i < tree.slots.length; i++) {
            if (tree.slots[i]?.runes) {
              for (const r of tree.slots[i].runes) {
                allMinorSlots.push({
                  name: r.name,
                  iconUrl: `https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`,
                  description: (r.shortDesc || r.longDesc || '').replace(/<[^>]*>/g, ' ').trim(),
                });
              }
            }
          }
          if (allMinorSlots.length > 0) {
            RUNE_TREES_META[key].slots = allMinorSlots;
          }
        }
      }
    } catch (err) {
      console.warn('Erreur sync runes DDragon:', err);
    }
  }

  private cleanRiotItemDescription(raw: string): string {
    if (!raw) return '';
    return raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<li>/gi, ' • ')
      .replace(/<\/li>/gi, '\n')
      .replace(/<stats>/gi, '')
      .replace(/<\/stats>/gi, '\n')
      .replace(/<attention>/gi, '')
      .replace(/<\/attention>/gi, '')
      .replace(/<passive>/gi, 'Passif : ')
      .replace(/<\/passive>/gi, ' ')
      .replace(/<active>/gi, 'Actif : ')
      .replace(/<\/active>/gi, ' ')
      .replace(/<rules>/gi, '(')
      .replace(/<\/rules>/gi, ')')
      .replace(/<scaleAP>/gi, '(+AP)')
      .replace(/<\/scaleAP>/gi, '')
      .replace(/<scaleAD>/gi, '(+AD)')
      .replace(/<\/scaleAD>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\n\s*\n+/g, '\n')
      .trim();
  }

  private inferRolesFromTags(tags: string[]): LoLRole[] {
    const roles: LoLRole[] = [];
    if (tags.includes('Marksman')) roles.push('BOTTOM');
    if (tags.includes('Support')) roles.push('SUPPORT');
    if (tags.includes('Mage')) roles.push('MID');
    if (tags.includes('Assassin')) roles.push('MID', 'JUNGLE');
    if (tags.includes('Tank')) roles.push('TOP', 'SUPPORT');
    if (tags.includes('Fighter')) roles.push('TOP', 'JUNGLE');
    if (roles.length === 0) roles.push('TOP');
    return Array.from(new Set(roles));
  }

  getVersion(): string {
    return this.currentVersion;
  }

  getAllChampions(): LoLChampion[] {
    return this.champions;
  }

  getChampionById(id: string | number): LoLChampion | undefined {
    if (id === undefined || id === null || id === 0 || id === '0') return undefined;
    const strId = String(id).toLowerCase();
    return this.champions.find(
      c => c.id.toLowerCase() === strId || c.name.toLowerCase() === strId || c.key === String(id)
    );
  }

  getAllItems(): LoLItem[] {
    return Object.values(this.items);
  }

  getSupportQuestEvolutions(): LoLItem[] {
    return Array.from(SUPPORT_QUEST_EVOLUTION_IDS)
      .map(id => this.items[id])
      .filter((i): i is LoLItem => Boolean(i));
  }

  getJunglePets(): LoLItem[] {
    return Array.from(JUNGLE_PET_IDS)
      .map(id => this.items[id])
      .filter((i): i is LoLItem => Boolean(i));
  }

  /**
   * Retourne uniquement les objets légendaires/complétés achetables sur la Faille (hors bottes, starters, familiers et évolutions Atlas)
   */
  getCompletedLegendaryItems(): LoLItem[] {
    return Object.values(this.items).filter(
      item =>
        !item.isBoots &&
        !item.isStarter &&
        !item.isSupportQuestEvolution &&
        !item.isJunglePet &&
        item.gold >= 2100 &&
        !SUPPORT_ALL_QUEST_IDS.has(item.id)
    );
  }

  getItemById(idOrName: string): LoLItem | undefined {
    if (!idOrName) return undefined;
    const direct = this.items[idOrName];
    if (direct) return direct;
    const norm = idOrName.toLowerCase().trim();
    const all = Object.values(this.items);
    return (
      all.find(i => i.id === idOrName || i.name.toLowerCase() === norm) ||
      all.find(i => i.name.toLowerCase().includes(norm) || norm.includes(i.name.toLowerCase()))
    );
  }
}

export const riotDataService = new RiotDataService();
