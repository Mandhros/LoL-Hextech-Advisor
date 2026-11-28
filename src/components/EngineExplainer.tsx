/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { LoLChampion, LoLBuild, DraftState, CompAnalysis, LoLRole } from '../types/lol';
import { RIOT_GOLD_VALUES, riotDataService } from '../services/riotDataService';
import { buildEngine } from '../services/buildEngine';
import { LoLImage } from './LoLImage';
import { Calculator, Cpu, GitBranch, Database, ShieldCheck, ArrowRight } from 'lucide-react';

interface EngineExplainerProps {
  champion: LoLChampion | null;
  role: LoLRole;
  draft: DraftState;
  compAnalysis: CompAnalysis;
  builds: LoLBuild[];
}

/**
 * Formule officielle Riot Games de croissance des statistiques par niveau (1 à 18) :
 * Stat(L) = Base + Croissance × (L - 1) × (0.7025 + 0.0175 × (L - 1))
 */
function calcRiotStatAtLevel(base: number, growth: number, level: number): number {
  const n = Math.max(0, level - 1);
  const multiplier = n * (0.7025 + 0.0175 * n);
  return Math.round((base + growth * multiplier) * 10) / 10;
}

export const EngineExplainer: React.FC<EngineExplainerProps> = ({
  champion,
  role,
  draft,
  compAnalysis,
  builds,
}) => {
  const [simLevel, setSimLevel] = useState<number>(11);

  const sourceStatus = riotDataService.getDataSourceStatus();
  const activeChamp = champion || riotDataService.getAllChampions()[0];

  const liveMath = useMemo(() => {
    if (!activeChamp) return null;
    return buildEngine.getLiveMathSnapshot(activeChamp, role, draft);
  }, [activeChamp, role, draft]);

  const lvlStats = useMemo(() => {
    if (!activeChamp) return null;
    const hp = calcRiotStatAtLevel(activeChamp.stats.hp, activeChamp.stats.hpperlevel, simLevel);
    const ad = calcRiotStatAtLevel(activeChamp.stats.attackdamage, activeChamp.stats.attackdamageperlevel, simLevel);
    const armor = calcRiotStatAtLevel(activeChamp.stats.armor, activeChamp.stats.armorperlevel, simLevel);
    const mr = calcRiotStatAtLevel(activeChamp.stats.spellblock, 1.3, simLevel);

    const physReduction = Math.round((armor / (100 + armor)) * 1000) / 10;
    const magReduction = Math.round((mr / (100 + mr)) * 1000) / 10;
    const ehpPhys = Math.round(hp * (1 + armor / 100));
    const ehpMag = Math.round(hp * (1 + mr / 100));

    return { hp, ad, armor, mr, physReduction, magReduction, ehpPhys, ehpMag };
  }, [activeChamp, simLevel]);

  const threats = compAnalysis.detectedEnemyThreatsDetailed;

  const decisionRules = [
    {
      rule: 'Polarisation Dégâts Adverses',
      condition: `AD >= 60% ou AP >= 60%`,
      currentValue: `${compAnalysis.enemyDamageSplit.adPercentage}% AD / ${compAnalysis.enemyDamageSplit.apPercentage}% AP`,
      triggered: compAnalysis.enemyDamageSplit.adPercentage >= 60 || compAnalysis.enemyDamageSplit.apPercentage >= 60,
      action:
        compAnalysis.enemyDamageSplit.adPercentage >= 60
          ? 'Poids Armure ×1.35 + Coques en acier'
          : compAnalysis.enemyDamageSplit.apPercentage >= 60
          ? 'Poids RM ×1.35 + Sandales de Mercure'
          : 'Poids équilibré Armure / RM',
    },
    {
      rule: 'Détection Régénération (Anti-Soin)',
      condition: 'Ennemis avec soin massif >= 1',
      currentValue: threats?.heals?.length ? threats.heals.join(', ') : 'Aucun détecté',
      triggered: Boolean(threats?.heals && threats.heals.length > 0),
      action: 'Injecte Hémorragie (+8 pts DraftCounter) dans Objets Spécifiques',
    },
    {
      rule: 'Détection Frontline Adverse (Anti-Tank)',
      condition: 'Tanks ennemis >= 1',
      currentValue: threats?.tanks?.length ? threats.tanks.join(', ') : 'Aucun détecté',
      triggered: Boolean(threats?.tanks && threats.tanks.length > 0),
      action: 'Active % Pénétration / % PV Max (+11 pts DraftCounter)',
    },
    {
      rule: 'Détection Boucliers (Anti-Shield)',
      condition: 'Enchanteurs / Boucliers >= 1',
      currentValue: threats?.shields?.length ? threats.shields.join(', ') : 'Aucun détecté',
      triggered: Boolean(threats?.shields && threats.shields.length > 0),
      action: 'Ajoute Crochet de serpent / Flamme-ombre en priorité situationnelle',
    },
    {
      rule: 'Déficit de Frontline Alliée',
      condition: 'Frontline alliée < 1.5 + Burst ennemi',
      currentValue: `${compAnalysis.allyFrontlineCount ?? 0} frontline alliée`,
      triggered: Boolean(compAnalysis.allyNeedsFrontline && compAnalysis.enemyThreats.assassinBursts),
      action: 'Bascule la recommandation de game vers Bruiser ou Tank',
    },
  ];

  const goldConstantsList = [
    { stat: '1 Dégâts d\'Attaque (AD)', value: `${RIOT_GOLD_VALUES.ad} PO`, ref: 'Épée longue (350 / 10)' },
    { stat: '1 Puissance (AP)', value: `${RIOT_GOLD_VALUES.ap} PO`, ref: 'Tome d\'amplification (400 / 20)' },
    { stat: '1 Point de Vie (PV)', value: `${RIOT_GOLD_VALUES.hp} PO`, ref: 'Cristal de rubis (400 / 150)' },
    { stat: '1 Armure', value: `${RIOT_GOLD_VALUES.armor} PO`, ref: 'Armure d\'étoffe (300 / 15)' },
    { stat: '1 Résistance Magique', value: `${RIOT_GOLD_VALUES.mr} PO`, ref: 'Cape de néant' },
    { stat: '1% Vitesse d\'Attaque', value: `${RIOT_GOLD_VALUES.as} PO`, ref: 'Dague (250 / 10%)' },
    { stat: '1% Coup Critique', value: `${RIOT_GOLD_VALUES.crit} PO`, ref: 'Cape d\'agilité (600 / 15%)' },
    { stat: '1 Accélération (AH)', value: `${RIOT_GOLD_VALUES.ah} PO`, ref: 'Granule rayonnant (250 / 5)' },
  ];

  return (
    <div className="space-y-6">
      {/* === EN-TÊTE PIPELINE DE DONNÉES RIOT === */}
      <section className="bg-[#091428] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-[#0AC8B9]">
              Transparence Algorithmique & Mathématiques
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-[#F0E6D2] font-hextech mt-1">
              Moteur de Génération de Builds & Arbre de Décision
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Chaque fiche de build est calculée en direct à partir des données Data Dragon, CommunityDragon,
              Meraki Analytics ({sourceStatus.merakiConnected ? 'connecté' : 'repli local'}) et des taux globaux par
              rôle ({sourceStatus.globalRatesConnected ? 'actifs' : 'heuristique'}) pour {activeChamp?.name || 'le champion actif'} ({role}).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums shrink-0">
            <div className="px-3 py-2 rounded-lg bg-[#050B14] border border-slate-800">
              <div className="text-[10px] text-slate-400">Patch Riot</div>
              <div className="text-[#C8AA6E] font-bold mt-0.5">{sourceStatus.patch}</div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-[#050B14] border border-slate-800">
              <div className="text-[10px] text-slate-400">Champions</div>
              <div className="text-[#0AC8B9] font-bold mt-0.5">{sourceStatus.championCount}</div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-[#050B14] border border-slate-800">
              <div className="text-[10px] text-slate-400">Objets Rift</div>
              <div className="text-emerald-400 font-bold mt-0.5">{sourceStatus.itemCount}</div>
            </div>
          </div>
        </div>

        {/* Pipeline en 4 étapes */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-[#0AC8B9] font-mono font-bold">
              <Database className="w-4 h-4" />
              <span>01. Extraction Ouverte</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Récupération sans clé de <span className="font-mono text-slate-100">Data Dragon</span>,{' '}
              <span className="font-mono text-slate-100">CommunityDragon</span> et{' '}
              <span className="font-mono text-slate-100">Meraki Analytics</span> (ratios de sorts, portée, taux par rôle).
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-[#C8AA6E] font-mono font-bold">
              <Calculator className="w-4 h-4" />
              <span>02. Règles Rôles &amp; Groupes</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Impose <span className="text-slate-100 font-semibold">Atlas + Évolution</span> en Support,{' '}
              <span className="text-slate-100 font-semibold">Familier</span> en Jungle, bloque le mana sur les sans-mana et évite les doublons uniques.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-300 font-mono font-bold">
              <Cpu className="w-4 h-4" />
              <span>03. Scoring Multi-Axes</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Les {liveMath?.totalEvaluatedItems || 90}+ objets complets sont classés pour 5 builds algorithmiques
              (Viable 1, Viable 2, {liveMath?.carryVariant || 'ADC'}, Bruiser, Tank).
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-purple-300 font-mono font-bold">
              <GitBranch className="w-4 h-4" />
              <span>04. Décision &amp; Broken IA</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              L'arbre de décision recommande la meilleure voie selon la draft. Gemini génère et valide le Build 6 à la demande.
            </p>
          </div>
        </div>
      </section>

      {/* === SECTION 2 : FORMULES RIOT (CROISSANCE NIVEAU 1-18 & EHP) + CONSTANTES OR === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Simulateur Croissance & EHP en direct sur le champion actif */}
        {activeChamp && lvlStats && (
          <section className="lg:col-span-7 bg-[#091428] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <LoLImage
                  src={activeChamp.iconUrl}
                  alt={activeChamp.name}
                  fallbackIcon="champion"
                  className="w-10 h-10 rounded-lg border border-[#C8AA6E]/60"
                />
                <div>
                  <h3 className="text-sm font-bold text-[#F0E6D2] font-hextech">
                    Formule Officielle Riot de Croissance · {activeChamp.name}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Stat(L) = Base + Growth × (L - 1) × (0.7025 + 0.0175 × (L - 1))
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-[#050B14] px-3 py-1.5 rounded-lg border border-slate-800">
                <label htmlFor="lvl-slider" className="text-xs font-mono text-[#0AC8B9] font-bold">
                  Niv. {simLevel}
                </label>
                <input
                  id="lvl-slider"
                  type="range"
                  min={1}
                  max={18}
                  value={simLevel}
                  onChange={e => setSimLevel(Number(e.target.value))}
                  className="w-28 accent-[#C8AA6E] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-[#050B14] border border-slate-800">
                <div className="text-[10px] text-emerald-400">PV au Niv. {simLevel}</div>
                <div className="text-lg font-bold text-[#F0E6D2] mt-0.5">{lvlStats.hp}</div>
                <div className="text-[10px] text-slate-500">Base {activeChamp.stats.hp}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#050B14] border border-slate-800">
                <div className="text-[10px] text-amber-400">AD au Niv. {simLevel}</div>
                <div className="text-lg font-bold text-[#F0E6D2] mt-0.5">{lvlStats.ad}</div>
                <div className="text-[10px] text-slate-500">Base {activeChamp.stats.attackdamage}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#050B14] border border-slate-800">
                <div className="text-[10px] text-sky-400">Armure ({lvlStats.physReduction}% réd.)</div>
                <div className="text-lg font-bold text-[#F0E6D2] mt-0.5">{lvlStats.armor}</div>
                <div className="text-[10px] text-slate-500">EHP Phys: {lvlStats.ehpPhys}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#050B14] border border-slate-800">
                <div className="text-[10px] text-purple-400">RM ({lvlStats.magReduction}% réd.)</div>
                <div className="text-lg font-bold text-[#F0E6D2] mt-0.5">{lvlStats.mr}</div>
                <div className="text-[10px] text-slate-500">EHP Mag: {lvlStats.ehpMag}</div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#050B14] border border-slate-800 text-xs space-y-1">
              <div className="font-mono text-[11px] text-[#C8AA6E] font-bold">
                Équation de Survivabilité Effective (EHP) utilisée pour le Build 4 Tank :
              </div>
              <div className="font-mono text-slate-200">
                EHP = PV × (1 + Résistance / 100) · Réduction = Résistance / (100 + Résistance)
              </div>
              <p className="text-slate-400 text-[11px]">
                Le moteur pondère la valeur d'Armure par {compAnalysis.enemyDamageSplit.adPercentage}% (part AD ennemie) et la RM par{' '}
                {compAnalysis.enemyDamageSplit.apPercentage}% (part AP ennemie) afin de maximiser l'EHP réel contre cette draft.
              </p>
            </div>
          </section>
        )}

        {/* Constantes de Gold Efficiency Riot */}
        <section className="lg:col-span-5 bg-[#091428] border border-slate-800 rounded-xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[#F0E6D2] font-hextech">
              Référentiel Gold Efficiency (%)
            </h3>
            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
              GoldEfficiency = (Σ Stat_i × ValeurOr_i) / PrixObjet × 100
            </p>
          </div>

          <div className="divide-y divide-slate-800/80 text-xs">
            {goldConstantsList.map(row => (
              <div key={row.stat} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-200 font-medium">{row.stat}</span>
                  <span className="block text-[10px] text-slate-500">{row.ref}</span>
                </div>
                <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">{row.value}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* === SECTION 3 : FONCTION DE SCORE MULTI-CRITÈRES & CLASSEMENT EN DIRECT === */}
      {liveMath && (
        <section className="bg-[#091428] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#F0E6D2] font-hextech">
                Matrice de Scoring en Direct · Top Objets pour {activeChamp?.name} ({role})
              </h3>
              <p className="text-[11px] font-mono text-[#0AC8B9] mt-0.5">
                Score(Item) = KitAffinity + GoldEfficiency + DraftCounter + AllySynergy + RoleFit
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {liveMath.totalEvaluatedItems} objets complets évalués
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400">
                  <th className="py-2 pr-3">Objet Riot</th>
                  <th className="py-2 px-2 text-right">Coût</th>
                  <th className="py-2 px-2 text-right">Gold Eff.</th>
                  <th className="py-2 px-2 text-right">Kit</th>
                  <th className="py-2 px-2 text-right">Effic.</th>
                  <th className="py-2 px-2 text-right">Counter</th>
                  <th className="py-2 px-2 text-right">Synergie</th>
                  <th className="py-2 px-2 text-right">Rôle</th>
                  <th className="py-2 pl-2 text-right text-[#C8AA6E]">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {liveMath.topMetaItems.map((row, idx) => (
                  <tr key={row.item.id} className="hover:bg-[#050B14]/70">
                    <td className="py-2 pr-3 font-sans">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] font-mono text-slate-500 w-4">{idx + 1}.</span>
                        <LoLImage
                          src={row.item.iconUrl}
                          alt={row.item.name}
                          fallbackIcon="item"
                          className="w-7 h-7 rounded border border-slate-700 shrink-0"
                        />
                        <span className="font-semibold text-[#F0E6D2] truncate max-w-[200px]">
                          {row.item.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right text-amber-400">{row.item.gold} PO</td>
                    <td className="py-2 px-2 text-right text-[#0AC8B9]">{row.item.goldEfficiency || 100}%</td>
                    <td className="py-2 px-2 text-right text-slate-200">{row.kitAffinity}</td>
                    <td className="py-2 px-2 text-right text-slate-300">{row.goldEfficiency}</td>
                    <td className="py-2 px-2 text-right text-emerald-400">{row.draftCounter}</td>
                    <td className="py-2 px-2 text-right text-slate-300">{row.allySynergy}</td>
                    <td className="py-2 px-2 text-right text-slate-300">{row.roleFit}</td>
                    <td className="py-2 pl-2 text-right font-bold text-[#C8AA6E]">{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* === SECTION 4 : ARBRE DE DÉCISION DES MENACES DE DRAFT & COMPARAISON DES ARCHÉTYPES === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-[#091428] border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#F0E6D2] font-hextech flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#0AC8B9]" />
            <span>Arbre de Décision Évalué sur la Draft Actuelle</span>
          </h3>

          <div className="space-y-2 text-xs">
            {decisionRules.map(rule => (
              <div
                key={rule.rule}
                className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  rule.triggered
                    ? 'bg-[#0C1F2B] border-[#0AC8B9]/50'
                    : 'bg-[#050B14] border-slate-800'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        rule.triggered ? 'text-[#0AC8B9]' : 'text-slate-500'
                      }`}
                    >
                      {rule.triggered ? 'ACTIF' : 'INACTIF'}
                    </span>
                    <span className="font-bold text-[#F0E6D2]">{rule.rule}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Condition : <span className="font-mono">{rule.condition}</span> · Constat :{' '}
                    <span className="text-slate-200">{rule.currentValue}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#C8AA6E] font-medium shrink-0">
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  <span>{rule.action}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Comparaison des 5 Builds algorithmiques générés */}
        <section className="lg:col-span-5 bg-[#091428] border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#F0E6D2] font-hextech flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C8AA6E]" />
            <span>Comparatif des 5 Builds Algorithmiques</span>
          </h3>

          <div className="space-y-2.5 text-xs">
            {builds.slice(0, 5).map(b => (
              <div
                key={b.id}
                className={`p-3 rounded-lg border ${
                  b.isRecommendedForGame
                    ? 'bg-[#112038] border-[#C8AA6E]'
                    : 'bg-[#050B14] border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#F0E6D2]">{b.badgeLabel}</span>
                  <span className="font-mono text-xs font-bold text-[#C8AA6E] tabular-nums">
                    {b.isRecommendedForGame
                      ? 'RECOMMANDÉ'
                      : `Score ${b.scoreBreakdown?.totalScore ?? '-'}`}
                  </span>
                </div>
                {b.scoreBreakdown && (
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[10px] font-mono text-slate-300 tabular-nums">
                    <span>Kit: {b.scoreBreakdown.kitAffinity}</span>
                    <span>Counter: {b.scoreBreakdown.draftCounter}</span>
                    <span>GoldEff: {b.scoreBreakdown.avgItemGoldEfficiency}%</span>
                  </div>
                )}
                {b.isRecommendedForGame && b.recommendationReason && (
                  <p className="text-[11px] text-[#0AC8B9] mt-1.5">{b.recommendationReason}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
