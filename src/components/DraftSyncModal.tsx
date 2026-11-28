/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { LoLChampion, LoLRole, DraftState, CompAnalysis } from '../types/lol';
import { ActiveSlotType } from './DraftArena';
import { X, Shield, Swords, Ban, Trash2, Sparkles, Search, Check } from 'lucide-react';
import { LoLImage } from './LoLImage';
import { matchChampionsQuery } from './ChampionSelectModal';
import { soundEffects } from '../utils/audio';

const ROLES: { key: LoLRole; label: string }[] = [
  { key: 'TOP', label: 'Top' },
  { key: 'JUNGLE', label: 'Jungle' },
  { key: 'MID', label: 'Mid' },
  { key: 'BOTTOM', label: 'Bot' },
  { key: 'SUPPORT', label: 'Support' },
];

interface DraftSyncModalProps {
  isOpen: boolean;
  draft: DraftState;
  compAnalysis: CompAnalysis;
  allChampions: LoLChampion[];
  pickedChampionIds: Set<string>;
  bannedChampionIds: Set<string>;
  onAssignChampion: (champ: LoLChampion, slot: ActiveSlotType) => void;
  onClearPickSlot: (team: 'allies' | 'enemies', role: LoLRole, e: React.MouseEvent) => void;
  onClearBanSlot: (team: 'blue' | 'red', index: number, e: React.MouseEvent) => void;
  onChangePlayerRole: (role: LoLRole) => void;
  onResetDraft: () => void;
  onOpenLcuModal: () => void;
  onClose: () => void;
}

export const DraftSyncModal: React.FC<DraftSyncModalProps> = ({
  isOpen,
  draft,
  compAnalysis,
  allChampions,
  pickedChampionIds,
  bannedChampionIds,
  onAssignChampion,
  onClearPickSlot,
  onClearBanSlot,
  onChangePlayerRole,
  onResetDraft,
  onOpenLcuModal,
  onClose,
}) => {
  const [editingSlot, setEditingSlot] = useState<ActiveSlotType>({
    type: 'pick',
    team: 'enemies',
    role: draft.playerRole,
  });
  const [query, setQuery] = useState('');

  const unavailableIds = useMemo(() => {
    const combined = new Set<string>();
    pickedChampionIds.forEach(id => combined.add(id));
    bannedChampionIds.forEach(id => combined.add(id));
    return combined;
  }, [pickedChampionIds, bannedChampionIds]);

  const searchResults = useMemo(() => {
    const pool = matchChampionsQuery(allChampions, query, 'ALL');
    return pool.filter(c => !unavailableIds.has(c.id)).slice(0, 14);
  }, [allChampions, query, unavailableIds]);

  if (!isOpen) return null;

  const slotLabel =
    editingSlot.type === 'pick'
      ? `${editingSlot.team === 'allies' ? 'Allié' : 'Ennemi'} · ${editingSlot.role}`
      : `Ban ${editingSlot.team === 'blue' ? 'Bleu' : 'Rouge'} #${editingSlot.index + 1}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#091428] border border-[#785A28]/70 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#F0E6D2] font-hextech">
              Composition 5v5 &amp; Bans (Synchronisé avec Draft Coach)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Profil ennemi actuel : {compAnalysis.enemyDamageSplit.adPercentage}% AD ·{' '}
              {compAnalysis.enemyDamageSplit.apPercentage}% AP · {compAnalysis.suggestedFocus}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEffects.playSelect();
                onOpenLcuModal();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0AC8B9] bg-[#0AC8B9]/10 hover:bg-[#0AC8B9]/20 border border-[#0AC8B9]/40 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sync LoL (LCU)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEffects.playSelect();
                onResetDraft();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-rose-300 bg-[#050B14] border border-slate-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vider</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#091428] bg-[#C8AA6E] hover:brightness-110 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Valider</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Sélecteur rapide pour le slot ciblé */}
          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-mono text-[#C8AA6E]">
                Slot actif : <span className="text-[#F0E6D2] font-bold">{slotLabel}</span>
              </div>
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && searchResults.length > 0) {
                      onAssignChampion(searchResults[0], editingSlot);
                      setQuery('');
                    }
                  }}
                  placeholder="Taper le nom du champion + Entrée..."
                  className="w-full bg-[#091428] border border-slate-700 focus:border-[#0AC8B9] rounded-md pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Raccourcis de résultats instantanés */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {searchResults.map(champ => (
                <button
                  key={champ.id}
                  type="button"
                  onClick={() => {
                    onAssignChampion(champ, editingSlot);
                    setQuery('');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#091428] border border-slate-800 hover:border-[#0AC8B9] shrink-0 cursor-pointer transition-colors"
                >
                  <LoLImage
                    src={champ.iconUrl}
                    alt={champ.name}
                    fallbackIcon="champion"
                    className="w-6 h-6 rounded object-cover"
                  />
                  <span className="text-xs font-medium text-[#F0E6D2] whitespace-nowrap">{champ.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 5v5 Équipes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Alliés */}
            <div className="space-y-2">
              <div className="text-xs font-mono font-bold text-[#0AC8B9] uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Équipe Bleue (Alliés)</span>
              </div>
              {ROLES.map(({ key, label }) => {
                const champ = draft.allies[key];
                const isPlayer = draft.playerRole === key;
                const isActive =
                  editingSlot.type === 'pick' && editingSlot.team === 'allies' && editingSlot.role === key;

                return (
                  <div
                    key={`modal-ally-${key}`}
                    onClick={() => {
                      soundEffects.playSelect();
                      setEditingSlot({ type: 'pick', team: 'allies', role: key });
                    }}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#0AC8B9]/15 border-[#0AC8B9]'
                        : isPlayer
                        ? 'bg-[#112038] border-[#C8AA6E]/60'
                        : 'bg-[#050B14] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded bg-slate-900 border border-slate-700 overflow-hidden shrink-0">
                        {champ ? (
                          <LoLImage
                            src={champ.iconUrl}
                            alt={champ.name}
                            fallbackIcon="champion"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-500">
                            {label.slice(0, 3).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono text-slate-400">
                          {label} {isPlayer ? '· Vous' : ''}
                        </div>
                        <div className="text-xs font-bold text-[#F0E6D2] truncate">
                          {champ ? champ.name : 'Vide'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isPlayer && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onChangePlayerRole(key);
                          }}
                          className="px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-[#C8AA6E] border border-slate-800 rounded cursor-pointer"
                          title="Définir comme votre rôle actif"
                        >
                          Mon rôle
                        </button>
                      )}
                      {champ && (
                        <button
                          type="button"
                          onClick={e => onClearPickSlot('allies', key, e)}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Ennemis */}
            <div className="space-y-2">
              <div className="text-xs font-mono font-bold text-[#E84057] uppercase tracking-wider flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" />
                <span>Équipe Rouge (Ennemis)</span>
              </div>
              {ROLES.map(({ key, label }) => {
                const champ = draft.enemies[key];
                const isDirectOpp = draft.playerRole === key;
                const isActive =
                  editingSlot.type === 'pick' && editingSlot.team === 'enemies' && editingSlot.role === key;

                return (
                  <div
                    key={`modal-enemy-${key}`}
                    onClick={() => {
                      soundEffects.playSelect();
                      setEditingSlot({ type: 'pick', team: 'enemies', role: key });
                    }}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#E84057]/15 border-[#E84057]'
                        : isDirectOpp
                        ? 'bg-[#1A1019] border-rose-500/50'
                        : 'bg-[#050B14] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded bg-slate-900 border border-slate-700 overflow-hidden shrink-0">
                        {champ ? (
                          <LoLImage
                            src={champ.iconUrl}
                            alt={champ.name}
                            fallbackIcon="champion"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-500">
                            {label.slice(0, 3).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono text-slate-400">
                          {label} {isDirectOpp ? '· Opposant direct' : ''}
                        </div>
                        <div className="text-xs font-bold text-[#F0E6D2] truncate">
                          {champ ? champ.name : 'Vide'}
                        </div>
                      </div>
                    </div>

                    {champ && (
                      <button
                        type="button"
                        onClick={e => onClearPickSlot('enemies', key, e)}
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bans 5 + 5 */}
          <div className="p-3.5 rounded-lg bg-[#050B14] border border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['blue', 'red'] as const).map(team => (
              <div key={team} className="flex items-center gap-2">
                <span
                  className={`text-[11px] font-mono font-bold w-20 shrink-0 ${
                    team === 'blue' ? 'text-[#0AC8B9]' : 'text-[#E84057]'
                  }`}
                >
                  Bans {team === 'blue' ? 'Bleus' : 'Rouges'}
                </span>
                <div className="flex items-center gap-2">
                  {(draft.bans[team] || [null, null, null, null, null]).map((champ, idx) => {
                    const isActive =
                      editingSlot.type === 'ban' && editingSlot.team === team && editingSlot.index === idx;
                    return (
                      <div
                        key={`modal-ban-${team}-${idx}`}
                        onClick={() => setEditingSlot({ type: 'ban', team, index: idx })}
                        className={`relative w-9 h-9 rounded border flex items-center justify-center overflow-hidden cursor-pointer ${
                          isActive
                            ? 'border-red-500 bg-red-950/30'
                            : 'border-slate-800 bg-[#091428] hover:border-slate-600'
                        }`}
                      >
                        {champ ? (
                          <>
                            <LoLImage
                              src={champ.iconUrl}
                              alt={champ.name}
                              fallbackIcon="champion"
                              className="w-full h-full object-cover grayscale opacity-75"
                            />
                            <Ban className="w-4 h-4 text-red-500 absolute pointer-events-none" />
                            <button
                              type="button"
                              onClick={e => onClearBanSlot(team, idx, e)}
                              className="absolute top-0 right-0 bg-black/80 text-slate-300 hover:text-red-400 p-0.5 cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
