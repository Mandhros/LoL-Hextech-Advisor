/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { LoLBuild, LoLChampion, LoLItem, LoLRole, DraftState, CompAnalysis } from '../types/lol';
import {
  Sparkles,
  Trophy,
  Shield,
  Swords,
  Zap,
  Copy,
  Check,
  Download,
  RefreshCw,
  Award,
  AlertTriangle,
  Crosshair,
  TrendingUp,
  Layers,
  Users,
  ChevronDown,
  X,
  GitBranch,
} from 'lucide-react';
import { RUNE_TREES_META } from '../data/starterRunes';
import { LoLImage } from './LoLImage';
import { ChampionSelectModal } from './ChampionSelectModal';
import { soundEffects } from '../utils/audio';

const ROLES: { key: LoLRole; label: string }[] = [
  { key: 'TOP', label: 'Top' },
  { key: 'JUNGLE', label: 'Jungle' },
  { key: 'MID', label: 'Mid' },
  { key: 'BOTTOM', label: 'Bot' },
  { key: 'SUPPORT', label: 'Support' },
];

interface BuildsViewerProps {
  champion: LoLChampion;
  allChampions: LoLChampion[];
  currentRole: LoLRole;
  draft: DraftState;
  compAnalysis: CompAnalysis;
  onSelectRole: (role: LoLRole) => void;
  onSelectPlayerChampion: (champ: LoLChampion) => void;
  onSelectEnemyLaner: (champ: LoLChampion | null) => void;
  onOpenDraftSyncModal: () => void;
  builds: LoLBuild[];
  isGeneratingAi: boolean;
  aiError?: string | null;
  onGenerateBrokenAiBuild: () => void;
}

export const BuildsViewer: React.FC<BuildsViewerProps> = ({
  champion,
  allChampions,
  currentRole,
  draft,
  compAnalysis,
  onSelectRole,
  onSelectPlayerChampion,
  onSelectEnemyLaner,
  onOpenDraftSyncModal,
  builds,
  isGeneratingAi,
  aiError,
  onGenerateBrokenAiBuild,
}) => {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const [inspectedItem, setInspectedItem] = useState<LoLItem | null>(null);
  const [pickerTarget, setPickerTarget] = useState<'player' | 'opponent' | null>(null);

  if (!builds || builds.length === 0) {
    return null;
  }

  const safeTab = activeTab < builds.length ? activeTab : 0;
  const currentBuild = builds[safeTab] || builds[0];
  const recommendedIndex = builds.findIndex(b => b.isRecommendedForGame);
  const recommendedBuild = recommendedIndex >= 0 ? builds[recommendedIndex] : builds[0];

  const isSupportBuild = Boolean(currentBuild.supportQuestItem);
  const expectedItemCount = isSupportBuild ? 5 : 6;
  const legendaries = (
    currentBuild.fullItems && currentBuild.fullItems.length > 0
      ? currentBuild.fullItems
      : [...(currentBuild.coreItems || []), ...(currentBuild.lateItems || [])]
  ).slice(0, expectedItemCount);

  const totalGold =
    (currentBuild.boots?.gold || 0) +
    (currentBuild.supportQuestItem?.gold || 0) +
    legendaries.reduce((acc, item) => acc + (item?.gold || 0), 0);

  const primaryTreeMeta = RUNE_TREES_META[currentBuild.runes.primaryTree] || RUNE_TREES_META.Precision;
  const secondaryTreeMeta = RUNE_TREES_META[currentBuild.runes.secondaryTree] || RUNE_TREES_META.Resolve;

  const enemyLaner = draft.enemies[currentRole];
  const roleStats = champion.globalRoleStats?.[currentRole];

  const pickedCount =
    Object.values(draft.allies).filter(Boolean).length +
    Object.values(draft.enemies).filter(Boolean).length;

  const unavailableIds = new Set<string>();
  Object.values(draft.allies).forEach(c => { if (c) unavailableIds.add(c.id); });
  Object.values(draft.enemies).forEach(c => { if (c) unavailableIds.add(c.id); });
  (draft.bans.blue || []).forEach(c => { if (c) unavailableIds.add(c.id); });
  (draft.bans.red || []).forEach(c => { if (c) unavailableIds.add(c.id); });

  const counts: Record<'Q' | 'W' | 'E', number[]> = { Q: [], W: [], E: [] };
  currentBuild.skillOrder.forEach((k, idx) => {
    if (k !== 'R') counts[k].push(idx + 1);
  });
  const sortedMaxOrder: ('Q' | 'W' | 'E')[] = (['Q', 'W', 'E'] as ('Q' | 'W' | 'E')[]).sort((a, b) => {
    const lastA = counts[a][counts[a].length - 1] ?? 99;
    const lastB = counts[b][counts[b].length - 1] ?? 99;
    return lastA - lastB;
  });

  const getTabIcon = (build: LoLBuild) => {
    switch (build.type) {
      case 'VIABLE_1':
        return <Trophy className="w-4 h-4 text-[#C8AA6E] shrink-0" />;
      case 'VIABLE_2':
        return <GitBranch className="w-4 h-4 text-emerald-400 shrink-0" />;
      case 'CARRY':
        return <Crosshair className="w-4 h-4 text-[#E84057] shrink-0" />;
      case 'BRUISER':
        return <Swords className="w-4 h-4 text-amber-400 shrink-0" />;
      case 'TANK':
        return <Shield className="w-4 h-4 text-[#0AC8B9] shrink-0" />;
      case 'BROKEN_AI':
        return <Zap className="w-4 h-4 text-purple-400 shrink-0" />;
      default:
        return null;
    }
  };

  const handleCopyBuild = () => {
    soundEffects.playSelect();
    const questLine = currentBuild.supportQuestItem
      ? `\nÉvolution Atlas (Quête Support) : ${currentBuild.supportQuestItem.name}`
      : '';
    const text = `=== ${currentBuild.title} ===
Type : ${currentBuild.badgeLabel}
Recommandé pour la game : ${currentBuild.isRecommendedForGame ? 'OUI' : 'Optionnel'}
Starter : ${currentBuild.starterItems?.[0]?.name || 'Standard'}${questLine}
Botte dédiée : ${currentBuild.boots?.name}
Objets complets (${legendaries.length}) : ${legendaries.map((it, i) => `${i + 1}. ${it.name}`).join(' > ')} (Total: ${totalGold} PO)
Runes : ${primaryTreeMeta.name} (${currentBuild.runes.primaryKeystone.name}) / ${secondaryTreeMeta.name}
Ordre des Sorts : R > ${sortedMaxOrder.join(' > ')}
Combo : ${currentBuild.coachNotes?.combo || currentBuild.geminiTips.combo}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportJson = () => {
    soundEffects.playSelect();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(currentBuild, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `lol-build-${champion.id}-${currentBuild.type.toLowerCase()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const brokenTabIdx = builds.findIndex(b => b.type === 'BROKEN_AI');
  const resolvedBrokenIdx = brokenTabIdx >= 0 ? brokenTabIdx : builds.length - 1;

  return (
    <div className="bg-[#091428] border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
      {/* === 1. COCKPIT SUPÉRIEUR : SÉLECTION CHAMPION DIRECTE + RÔLE + OPPOSANT DIRECT + POPUP 5V5 === */}
      <div className="space-y-4 pb-4 border-b border-slate-800">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Sélecteur Champion Joueur + Opposant Direct */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {/* Bouton Champion Actif (Ouvre le sélecteur direct sur Tab 1) */}
            <button
              type="button"
              onClick={() => {
                soundEffects.playSelect();
                setPickerTarget('player');
              }}
              className="group flex items-center gap-3.5 p-2 pr-3.5 rounded-lg bg-[#050B14] border border-[#C8AA6E]/60 hover:border-[#C8AA6E] transition-colors text-left cursor-pointer min-w-0"
              title="Cliquer pour changer votre champion directement"
            >
              <div className="w-12 h-12 rounded-md overflow-hidden bg-slate-900 border border-[#C8AA6E]/70 shrink-0">
                <LoLImage
                  src={champion.iconUrl}
                  alt={champion.name}
                  fallbackIcon="champion"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-lg sm:text-xl font-bold text-[#F0E6D2] font-hextech tracking-wide truncate">
                    {champion.name}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#C8AA6E] group-hover:translate-y-0.5 transition-transform shrink-0" />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 tabular-nums flex-wrap">
                  <span className="text-[#0AC8B9] font-semibold">
                    {champion.damageProfile || 'AD'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{champion.attackType === 'RANGED' ? 'Distance' : 'Mêlée'}</span>
                  {champion.stats.mp === 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Sans mana</span>
                    </>
                  )}
                  {roleStats?.playRate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">
                        Pick {roleStats.playRate.toFixed(1)}%
                        {roleStats.winRate ? ` · Win ${roleStats.winRate.toFixed(1)}%` : ''}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </button>

            <span className="text-xs font-hextech font-bold text-[#C8AA6E] hidden sm:inline">VS</span>

            {/* Slot Visuel Direct Opposant de Lane */}
            <div
              onClick={() => {
                soundEffects.playSelect();
                setPickerTarget('opponent');
              }}
              className={`group flex items-center gap-3 p-2 pr-3 rounded-lg border transition-colors cursor-pointer ${
                enemyLaner
                  ? 'bg-[#160D15] border-[#E84057]/60 hover:border-[#E84057]'
                  : 'bg-[#050B14] border-dashed border-slate-700 hover:border-[#E84057]/70'
              }`}
              title={`Cliquer pour choisir ou modifier votre opposant direct en ${currentRole}`}
            >
              <div className="w-11 h-11 rounded-md overflow-hidden bg-slate-900 border border-slate-700 shrink-0 flex items-center justify-center">
                {enemyLaner ? (
                  <LoLImage
                    src={enemyLaner.iconUrl}
                    alt={enemyLaner.name}
                    fallbackIcon="champion"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Swords className="w-5 h-5 text-slate-500" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-rose-400">
                  Opposant {currentRole}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-[#F0E6D2] truncate">
                    {enemyLaner ? enemyLaner.name : 'Choisir opposant...'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                {enemyLaner && (
                  <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                    {enemyLaner.damageProfile || 'AD'} ·{' '}
                    {enemyLaner.attackType === 'RANGED' ? 'Distance' : 'Mêlée'}
                  </div>
                )}
              </div>

              {enemyLaner && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    soundEffects.playSelect();
                    onSelectEnemyLaner(null);
                  }}
                  className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                  title="Retirer l'opposant direct"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Bouton Popup Draft 5v5 & Bans */}
            <button
              type="button"
              onClick={() => {
                soundEffects.playSelect();
                onOpenDraftSyncModal();
              }}
              className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-[#050B14] hover:bg-slate-800/80 border border-slate-700 hover:border-[#0AC8B9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Configurer les 10 champions et les bans (synchronisé avec Draft Coach)"
            >
              <Users className="w-4 h-4 text-[#0AC8B9]" />
              <span className="tabular-nums">Draft 5v5 ({pickedCount}/10)</span>
            </button>
          </div>

          {/* Sélecteur de Rôle + Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#050B14] border border-slate-800">
              {ROLES.map(({ key, label }) => {
                const isSelected = currentRole === key;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      soundEffects.playSelect();
                      onSelectRole(key);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#C8AA6E] text-[#091428]'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleCopyBuild}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#050B14] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copié' : 'Copier'}</span>
            </button>

            <button
              onClick={handleExportJson}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#050B14] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>

            <button
              onClick={() => {
                soundEffects.playSelect();
                setActiveTab(resolvedBrokenIdx);
                onGenerateBrokenAiBuild();
              }}
              disabled={isGeneratingAi}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#091428] bg-[#0AC8B9] hover:brightness-110 rounded-lg transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              title="Déclencher manuellement Gemini pour générer le Build 6 Broken IA"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingAi ? 'animate-spin' : ''}`} />
              <span>{isGeneratingAi ? 'Analyse IA...' : 'Générer Build Broken IA'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* === 2. BANDEAU BUILD RECOMMANDÉ POUR LA GAME === */}
      {recommendedBuild && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#050B14] border border-[#C8AA6E]/40">
          <div className="flex items-start sm:items-center gap-3">
            <Award className="w-5 h-5 text-[#C8AA6E] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs leading-relaxed">
              <span className="font-bold text-[#C8AA6E] mr-2">
                Recommandé pour cette partie : {recommendedBuild.badgeLabel}
              </span>
              <span className="text-slate-300">
                {recommendedBuild.recommendationReason ||
                  `Adapté à la composition adverse (${compAnalysis.enemyDamageSplit.adPercentage}% AD / ${compAnalysis.enemyDamageSplit.apPercentage}% AP).`}
              </span>
            </div>
          </div>

          {safeTab !== recommendedIndex && recommendedIndex >= 0 && (
            <button
              onClick={() => {
                soundEffects.playSelect();
                setActiveTab(recommendedIndex);
              }}
              className="px-3 py-1.5 text-xs font-bold text-[#091428] bg-[#C8AA6E] hover:brightness-110 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Afficher le recommandé
            </button>
          )}
        </div>
      )}

      {/* === 3. SÉLECTEUR DES 6 BUILDS COHÉRENTS === */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {builds.map((b, idx) => {
          const isActive = safeTab === idx;
          const isBroken = b.type === 'BROKEN_AI';
          const groupLabel = b.isRecommendedForGame
            ? 'Recommandé'
            : b.viabilityGroup === 'VIABLE'
            ? `Viable #${idx + 1}`
            : b.viabilityGroup === 'AI'
            ? 'IA Gemini'
            : 'Archétype';

          return (
            <button
              key={b.id || idx}
              onClick={() => {
                soundEffects.playSelect();
                setActiveTab(idx);
              }}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                isActive
                  ? isBroken
                    ? 'bg-[#16122E] border-purple-400'
                    : 'bg-[#112038] border-[#C8AA6E]'
                  : 'bg-[#050B14] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    b.isRecommendedForGame ? 'text-[#C8AA6E] font-bold' : 'text-slate-400'
                  }`}
                >
                  {groupLabel}
                </span>
                {getTabIcon(b)}
              </div>
              <div className={`text-xs font-bold truncate ${isActive ? 'text-[#F0E6D2]' : 'text-slate-200'}`}>
                {b.badgeLabel}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{b.title}</div>
            </button>
          );
        })}
      </div>

      {/* Message d'information si l'IA serveur est indisponible lors d'un clic manuel */}
      {safeTab === resolvedBrokenIdx && aiError && (
        <div className="px-3.5 py-2.5 rounded-lg bg-amber-950/30 border border-amber-600/40 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* === 4. EN-TÊTE SYNTHÉTIQUE DU BUILD ACTIF === */}
      <div className="p-4 rounded-lg bg-[#050B14] border border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base sm:text-lg font-bold text-[#F0E6D2] font-hextech">
              {currentBuild.title}
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              · {currentBuild.isAiGenerated ? 'Généré par Gemini IA' : 'Moteur Meraki + Riot'}
            </span>
          </div>
          {currentBuild.scoreBreakdown && (
            <div className="text-xs font-mono text-slate-300 tabular-nums">
              Rentabilité Or Moy.{' '}
              <span className="text-[#0AC8B9] font-bold">
                {currentBuild.scoreBreakdown.avgItemGoldEfficiency}%
              </span>
            </div>
          )}
        </div>

        <p className="text-xs text-[#0AC8B9] font-medium">
          {currentBuild.mechanicAbused ? `Mécanique exploitée : ${currentBuild.mechanicAbused}` : currentBuild.tagline}
        </p>
        <p className="text-xs text-slate-300 leading-relaxed">{currentBuild.description}</p>

        <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-slate-400">Condition de victoire : </span>
            <span className="text-slate-200">{currentBuild.winCondition}</span>
          </div>
          <div className="font-mono text-[11px] text-amber-300">
            {currentBuild.powerSpikes.join(' · ')}
          </div>
        </div>
      </div>

      {/* === 5. INVENTAIRE COMPLET : BOTTE + [ÉVOLUTION ATLAS] + 5 OU 6 OBJETS LÉGENDAIRES === */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-[#C8AA6E] uppercase tracking-wider font-mono flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#C8AA6E]" />
            <span>
              {isSupportBuild
                ? 'Équipement Final Support : 1 Botte + Évolution Atlas + 5 Objets Légendaires'
                : 'Équipement Final : 1 Botte Dédiée + 6 Objets Complets'}
            </span>
          </h4>
          <div className="text-xs font-mono text-amber-400 tabular-nums">
            Coût Total : {totalGold.toLocaleString('fr-FR')} PO
          </div>
        </div>

        {/* Grille 7 slots */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 p-3 bg-[#050B14] border border-slate-800 rounded-xl">
          {currentBuild.boots && (
            <ItemSlotCard
              item={currentBuild.boots}
              slotTag="Botte"
              isBoots
              isInspected={inspectedItem?.id === currentBuild.boots.id}
              onInspect={setInspectedItem}
            />
          )}
          {currentBuild.supportQuestItem && (
            <ItemSlotCard
              item={currentBuild.supportQuestItem}
              slotTag="Quête Support"
              isQuest
              isInspected={inspectedItem?.id === currentBuild.supportQuestItem.id}
              onInspect={setInspectedItem}
            />
          )}
          {legendaries.map((item, idx) => (
            <ItemSlotCard
              key={`full-${idx}-${item.id}`}
              item={item}
              slotTag={`Objet #${idx + 1}`}
              isCore={idx < 3}
              isInspected={inspectedItem?.id === item.id}
              onInspect={setInspectedItem}
            />
          ))}
        </div>

        {/* Inspecteur d'objet au clic */}
        {inspectedItem && (
          <div className="p-3 bg-[#050B14] border border-[#0AC8B9]/50 rounded-lg flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-3">
              <LoLImage
                src={inspectedItem.iconUrl}
                alt={inspectedItem.name}
                fallbackIcon="item"
                className="w-10 h-10 rounded border border-slate-700 shrink-0"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#F0E6D2]">{inspectedItem.name}</span>
                  <span className="text-amber-400 font-mono tabular-nums">{inspectedItem.gold} PO</span>
                  {inspectedItem.goldEfficiency && (
                    <span className="text-[#0AC8B9] font-mono tabular-nums">
                      · Gold Efficiency {inspectedItem.goldEfficiency}%
                    </span>
                  )}
                </div>
                <p className="text-slate-300 text-[11px] mt-1 leading-relaxed whitespace-pre-line">
                  {inspectedItem.description}
                </p>
              </div>
            </div>
            <button
              onClick={() => setInspectedItem(null)}
              className="text-slate-400 hover:text-white text-xs px-2 py-1 cursor-pointer shrink-0"
            >
              Fermer
            </button>
          </div>
        )}
      </div>

      {/* === 6. ORDRE DE PRIORITÉ D'ACHAT & OBJETS SPÉCIFIQUES À CETTE GAME === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#050B14] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#C8AA6E] uppercase tracking-wider font-mono flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#C8AA6E]" />
              <span>Ordre de Priorité d'Achat</span>
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {isSupportBuild ? 'Atlas → Botte → Évolution → #1 à #5' : 'Starter → Botte → #1 à #6'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {currentBuild.buyPriority.map(step => (
              <button
                key={`${step.step}-${step.item.id}`}
                onClick={() => setInspectedItem(step.item)}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-[#091428] border border-slate-800 hover:border-slate-600 text-left transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded bg-[#112038] text-[#C8AA6E] font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {step.step}
                </span>
                <LoLImage
                  src={step.item.iconUrl}
                  alt={step.item.name}
                  fallbackIcon="item"
                  className="w-8 h-8 rounded border border-slate-700 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F0E6D2] truncate">{step.item.name}</span>
                    <span className="text-[11px] font-mono text-amber-400 tabular-nums shrink-0">
                      {step.goldTarget > 0 ? `${step.goldTarget} PO` : 'Quête'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {step.phase} · {step.reason}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#050B14] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#0AC8B9] uppercase tracking-wider font-mono flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-[#0AC8B9]" />
              <span>Objets Spécifiques à cette Game</span>
            </h4>
            <span className="text-[11px] font-mono text-slate-400">Basé sur la draft</span>
          </div>

          <div className="space-y-2">
            {currentBuild.gameSpecificItems.map((rec, idx) => (
              <button
                key={`${rec.threatTag}-${rec.item.id}-${idx}`}
                onClick={() => setInspectedItem(rec.item)}
                className="w-full flex items-start gap-3 p-2.5 rounded-lg bg-[#091428] border border-slate-800 hover:border-[#0AC8B9]/60 text-left transition-colors cursor-pointer"
              >
                <LoLImage
                  src={rec.item.iconUrl}
                  alt={rec.item.name}
                  fallbackIcon="item"
                  className="w-9 h-9 rounded border border-slate-700 shrink-0 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F0E6D2] truncate">
                      {rec.item.name}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold shrink-0 ${
                        rec.priority === 'CRITIQUE'
                          ? 'text-rose-400'
                          : rec.priority === 'HAUTE'
                          ? 'text-amber-300'
                          : 'text-[#0AC8B9]'
                      }`}
                    >
                      {rec.priority}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#0AC8B9] font-medium truncate">
                    {rec.category} · Cible : {rec.triggeredBy.join(', ')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{rec.reason}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* === 7. ORDRE DES SORTS (MATRICE 4×18) + RUNES === */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#050B14] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#C8AA6E] uppercase tracking-wider font-mono">
              Ordre des Sorts · Lecture Rapide (Niveaux 1 à 18)
            </h4>
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold">
              <span className="text-slate-400 font-normal">Priorité :</span>
              <span className="text-amber-300">R</span>
              <span className="text-slate-500">&gt;</span>
              {sortedMaxOrder.map((k, idx) => (
                <React.Fragment key={k}>
                  <span
                    className={
                      k === 'Q' ? 'text-sky-300' : k === 'W' ? 'text-emerald-300' : 'text-violet-300'
                    }
                  >
                    {k}
                  </span>
                  {idx < sortedMaxOrder.length - 1 && <span className="text-slate-500">&gt;</span>}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[540px] space-y-1.5">
              <div className="grid grid-cols-[120px_repeat(18,minmax(0,1fr))] gap-1 items-center text-[10px] font-mono text-slate-500 tabular-nums">
                <span className="pl-1">Compétence</span>
                {Array.from({ length: 18 }, (_, i) => i + 1).map(lvl => (
                  <span key={lvl} className="text-center">
                    {lvl}
                  </span>
                ))}
              </div>

              {(['Q', 'W', 'E', 'R'] as const).map(spellKey => {
                const spellInfo = champion.spells.find(s => s.key === spellKey);
                const activeBg =
                  spellKey === 'R'
                    ? 'bg-amber-400 text-[#091428] border-amber-300'
                    : spellKey === 'Q'
                    ? 'bg-sky-400 text-[#091428] border-sky-300'
                    : spellKey === 'W'
                    ? 'bg-emerald-400 text-[#091428] border-emerald-300'
                    : 'bg-violet-400 text-[#091428] border-violet-300';

                return (
                  <div
                    key={spellKey}
                    className="grid grid-cols-[120px_repeat(18,minmax(0,1fr))] gap-1 items-center"
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-1">
                      {spellInfo?.iconUrl && (
                        <LoLImage
                          src={spellInfo.iconUrl}
                          alt={spellInfo.name}
                          fallbackIcon="champion"
                          className="w-6 h-6 rounded border border-slate-700 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#F0E6D2] truncate">
                          {spellKey} · {spellInfo?.name || spellKey}
                        </div>
                      </div>
                    </div>

                    {Array.from({ length: 18 }, (_, idx) => {
                      const picked = currentBuild.skillOrder[idx] === spellKey;
                      return (
                        <div
                          key={idx}
                          className={`h-7 rounded flex items-center justify-center text-[11px] font-mono font-bold border ${
                            picked
                              ? activeBg
                              : 'bg-[#091428] border-slate-800/80 text-transparent'
                          }`}
                          title={`Niveau ${idx + 1} : Monter ${spellKey}`}
                        >
                          {picked ? spellKey : '·'}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {champion.spells
              .filter(s => s.key !== 'P')
              .map(spell => (
                <div key={spell.id} className="p-2 rounded bg-[#091428] border border-slate-800 min-w-0">
                  <div className="font-bold text-[#F0E6D2] truncate">
                    {spell.key} · {spell.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                    CD: {spell.cooldown || 'N/A'}
                  </div>
                </div>
              ))}
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#050B14] border border-slate-800 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-[#C8AA6E] uppercase tracking-wider font-mono">
            Page de Runes Complète
          </h4>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <LoLImage
                  src={primaryTreeMeta.iconUrl}
                  alt={primaryTreeMeta.name}
                  fallbackIcon="rune"
                  className="w-5 h-5"
                />
                <span className="text-xs font-bold text-[#F0E6D2]">{primaryTreeMeta.name}</span>
              </div>

              <div className="flex items-center gap-2 p-2 rounded bg-[#112038] border border-[#C8AA6E]/40">
                <LoLImage
                  src={currentBuild.runes.primaryKeystone.iconUrl}
                  alt={currentBuild.runes.primaryKeystone.name}
                  fallbackIcon="rune"
                  className="w-8 h-8 rounded shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#C8AA6E] block truncate">
                    {currentBuild.runes.primaryKeystone.name}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                {currentBuild.runes.primarySlots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-[11px] text-slate-300">
                    <LoLImage
                      src={slot.iconUrl}
                      alt={slot.name}
                      fallbackIcon="rune"
                      className="w-4 h-4 rounded-full shrink-0 object-contain"
                    />
                    <span className="truncate">{slot.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 flex flex-col justify-between gap-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <LoLImage
                    src={secondaryTreeMeta.iconUrl}
                    alt={secondaryTreeMeta.name}
                    fallbackIcon="rune"
                    className="w-5 h-5"
                  />
                  <span className="text-xs font-bold text-[#F0E6D2]">{secondaryTreeMeta.name}</span>
                </div>

                <div className="space-y-1">
                  {currentBuild.runes.secondarySlots.map((slot, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[11px] text-slate-300">
                      <LoLImage
                        src={slot.iconUrl}
                        alt={slot.name}
                        fallbackIcon="rune"
                        className="w-4 h-4 rounded-full shrink-0 object-contain"
                      />
                      <span className="truncate">{slot.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 space-y-0.5">
                <div className="truncate">
                  <span className="text-[#C8AA6E]">Attaque :</span> {currentBuild.runes.shards.offense}
                </div>
                <div className="truncate">
                  <span className="text-[#0AC8B9]">Flex :</span> {currentBuild.runes.shards.flex}
                </div>
                <div className="truncate">
                  <span className="text-emerald-400">Défense :</span> {currentBuild.runes.shards.defense}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* === 8. CONSEILS COACH SECOND ÉCRAN POUR LA GAME === */}
      <div className="bg-[#050B14] border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h4 className="text-xs font-bold text-[#0AC8B9] uppercase tracking-wider font-mono flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0AC8B9]" />
            <span>Plan de Jeu &amp; Conseils Coach pour cette Game</span>
          </h4>
          <span className="text-[11px] font-mono text-slate-400">
            Lecture rapide second écran · {champion.name} ({currentRole})
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 space-y-1">
            <div className="text-[11px] font-mono font-bold text-[#0AC8B9] uppercase">
              01 · Phase de Lane (Lv 1-5)
            </div>
            <p className="text-slate-200 text-xs leading-relaxed">
              {currentBuild.coachNotes?.earlyPlan}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 space-y-1">
            <div className="text-[11px] font-mono font-bold text-[#C8AA6E] uppercase">
              02 · Plan Matchup Direct
            </div>
            <p className="text-slate-200 text-xs leading-relaxed">
              {currentBuild.coachNotes?.matchupPlan}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 space-y-1">
            <div className="text-[11px] font-mono font-bold text-amber-300 uppercase">
              03 · Combo &amp; Exécution
            </div>
            <p className="text-slate-200 text-xs leading-relaxed">
              {currentBuild.coachNotes?.combo || currentBuild.geminiTips.combo}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-[#091428] border border-slate-800 space-y-1">
            <div className="text-[11px] font-mono font-bold text-rose-400 uppercase">
              04 · Teamfight &amp; Piège à Éviter
            </div>
            <p className="text-slate-200 text-xs leading-relaxed">
              {currentBuild.coachNotes?.teamfightPlan}{' '}
              <span className="text-rose-300">
                Attention : {currentBuild.coachNotes?.warningTrap || currentBuild.geminiTips.warningTrap}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Modal Directe de Sélection Champion / Opposant sur l'onglet 1 */}
      <ChampionSelectModal
        isOpen={pickerTarget !== null}
        title={
          pickerTarget === 'opponent'
            ? `Sélectionner votre opposant direct (${currentRole})`
            : `Sélectionner votre champion (${currentRole})`
        }
        subtitle={
          pickerTarget === 'opponent'
            ? 'Le moteur recalcule instantanément les 6 builds, starters et contre-objets pour ce duel.'
            : 'Synchronisé automatiquement avec votre slot joueur dans Draft Coach.'
        }
        champions={allChampions}
        selectedChampionId={pickerTarget === 'opponent' ? enemyLaner?.id : champion.id}
        defaultRoleFilter={currentRole}
        unavailableIds={unavailableIds}
        onSelectChampion={selected => {
          if (pickerTarget === 'opponent') {
            onSelectEnemyLaner(selected);
          } else {
            onSelectPlayerChampion(selected);
          }
        }}
        onClearChampion={
          pickerTarget === 'opponent' && enemyLaner ? () => onSelectEnemyLaner(null) : undefined
        }
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
};

interface ItemSlotCardProps {
  item: LoLItem;
  slotTag: string;
  isCore?: boolean;
  isBoots?: boolean;
  isQuest?: boolean;
  isInspected?: boolean;
  onInspect: (item: LoLItem) => void;
}

const ItemSlotCard: React.FC<ItemSlotCardProps> = ({
  item,
  slotTag,
  isCore,
  isBoots,
  isQuest,
  isInspected,
  onInspect,
}) => {
  return (
    <button
      onClick={() => onInspect(item)}
      className={`group flex flex-col items-center p-2.5 rounded-lg border transition-colors text-center w-full cursor-pointer ${
        isInspected
          ? 'bg-[#13294B] border-[#0AC8B9]'
          : isQuest
          ? 'bg-[#15221B] border-emerald-500/60 hover:border-emerald-400'
          : isBoots
          ? 'bg-[#0C1D2E] border-[#0AC8B9]/60 hover:border-[#0AC8B9]'
          : isCore
          ? 'bg-[#112038] border-[#C8AA6E]/70 hover:border-[#C8AA6E]'
          : 'bg-[#091428] border-slate-800 hover:border-slate-600'
      }`}
      title={`${item.name} (${item.gold} PO)`}
    >
      <div className="w-11 h-11 rounded overflow-hidden bg-slate-900 border border-slate-700">
        <LoLImage
          src={item.iconUrl}
          alt={item.name}
          fallbackIcon="item"
          fallbackText={item.name}
          className="w-full h-full object-cover"
        />
      </div>
      <span className="text-[10px] text-slate-400 font-mono mt-1.5 block truncate w-full">
        {slotTag}
      </span>
      <span className="text-xs font-bold text-[#F0E6D2] truncate w-full mt-0.5">{item.name}</span>
      <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono tabular-nums mt-0.5">
        <span className="text-amber-400">{isQuest ? 'Quête' : `${item.gold} PO`}</span>
        {item.goldEfficiency && (
          <span className="text-slate-400">· {item.goldEfficiency}%</span>
        )}
      </div>
    </button>
  );
};
