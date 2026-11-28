/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { LoLChampion, LoLRole } from '../types/lol';
import { Search, X } from 'lucide-react';
import { LoLImage } from './LoLImage';
import { soundEffects } from '../utils/audio';

const CHAMPION_ALIASES: Record<string, string[]> = {
  AurelionSol: ['asol'],
  MissFortune: ['mf'],
  TwistedFate: ['tf'],
  MasterYi: ['yi'],
  TahmKench: ['tk'],
  Warwick: ['ww'],
  Gangplank: ['gp'],
  DrMundo: ['mundo', 'drmundo', 'doc'],
  JarvanIV: ['j4', 'jarvan', 'jarvan4'],
  Nunu: ['nunuwillump', 'willump'],
  MonkeyKing: ['wukong', 'wu'],
  Renata: ['glasc', 'renataglasc'],
  XinZhao: ['xin'],
  Blitzcrank: ['blitz'],
  Caitlyn: ['cait'],
  Morgana: ['morg'],
  Cassiopeia: ['cass'],
  Fiddlesticks: ['fiddle', 'fidd'],
  Hecarim: ['heca'],
  Heimerdinger: ['heimer', 'donger'],
  Kassadin: ['kassa'],
  Katarina: ['kata'],
  Malphite: ['malph', 'caillou'],
  Malzahar: ['malz'],
  Nautilus: ['naut', 'nau'],
  Nocturne: ['noc'],
  Orianna: ['ori'],
  Pantheon: ['panth'],
  Sejuani: ['seju'],
  Seraphine: ['sera'],
  Tristana: ['trist'],
  Tryndamere: ['trynda', 'trynd'],
  Vladimir: ['vlad'],
  Volibear: ['voli'],
};

const ROLE_FILTERS: { key: 'ALL' | LoLRole; label: string }[] = [
  { key: 'ALL', label: 'Tous' },
  { key: 'TOP', label: 'Top' },
  { key: 'JUNGLE', label: 'Jungle' },
  { key: 'MID', label: 'Mid' },
  { key: 'BOTTOM', label: 'Bot' },
  { key: 'SUPPORT', label: 'Support' },
];

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function matchChampionsQuery(
  champions: LoLChampion[],
  query: string,
  roleFilter: 'ALL' | LoLRole = 'ALL'
): LoLChampion[] {
  const clean = normalizeText(query.trim());
  const pool = roleFilter === 'ALL' ? champions : champions.filter(c => c.roles.includes(roleFilter));
  if (!clean) return pool;

  const scored: { champ: LoLChampion; score: number }[] = [];
  for (const champ of pool) {
    const normName = normalizeText(champ.name);
    const normId = normalizeText(champ.id);
    const aliases = (CHAMPION_ALIASES[champ.id] || []).map(normalizeText);

    let score = -1;
    if (aliases.includes(clean)) score = 0;
    else if (normName.startsWith(clean)) score = 1;
    else if (aliases.some(a => a.startsWith(clean))) score = 2;
    else if (normName.includes(clean)) score = 3;
    else if (normId.startsWith(clean)) score = 4;
    else if (normId.includes(clean)) score = 5;

    if (score !== -1) scored.push({ champ, score });
  }

  scored.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.champ.name.localeCompare(b.champ.name, 'fr')));
  return scored.map(s => s.champ);
}

interface ChampionSelectModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  champions: LoLChampion[];
  selectedChampionId?: string | null;
  defaultRoleFilter?: 'ALL' | LoLRole;
  unavailableIds?: Set<string>;
  onSelectChampion: (champ: LoLChampion) => void;
  onClearChampion?: () => void;
  onClose: () => void;
}

export const ChampionSelectModal: React.FC<ChampionSelectModalProps> = ({
  isOpen,
  title,
  subtitle,
  champions,
  selectedChampionId,
  defaultRoleFilter = 'ALL',
  unavailableIds = new Set(),
  onSelectChampion,
  onClearChampion,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | LoLRole>(defaultRoleFilter);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setRoleFilter(defaultRoleFilter);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen, defaultRoleFilter]);

  const filtered = useMemo(
    () => matchChampionsQuery(champions, query, roleFilter),
    [champions, query, roleFilter]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#091428] border border-[#785A28]/60 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#F0E6D2] font-hextech">{title}</h3>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {onClearChampion && selectedChampionId && (
              <button
                type="button"
                onClick={() => {
                  soundEffects.playSelect();
                  onClearChampion();
                  onClose();
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:text-white bg-rose-950/30 hover:bg-rose-900/40 border border-rose-500/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retirer
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barre de recherche & filtres */}
        <div className="p-4 border-b border-slate-800 bg-[#050B14] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#C8AA6E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && filtered.length > 0) {
                  soundEffects.playLockIn();
                  onSelectChampion(filtered[0]);
                  onClose();
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              placeholder="Rechercher un champion (ex: Yasuo, Lee, Ahri, tf)..."
              className="w-full bg-[#091428] border border-slate-700 focus:border-[#0AC8B9] rounded-lg pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#091428] border border-slate-800 overflow-x-auto">
            {ROLE_FILTERS.map(f => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  soundEffects.playSelect();
                  setRoleFilter(f.key);
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  roleFilter === f.key
                    ? 'bg-[#C8AA6E] text-[#091428]'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grille des champions */}
        <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 gap-2.5">
          {filtered.map(champ => {
            const isSelected = selectedChampionId === champ.id;
            const isUnavailable = unavailableIds.has(champ.id) && !isSelected;
            const mainRole = roleFilter !== 'ALL' ? roleFilter : champ.roles[0];
            const roleRate = mainRole ? champ.globalRoleStats?.[mainRole] : undefined;

            return (
              <button
                key={champ.id}
                type="button"
                onClick={() => {
                  soundEffects.playLockIn();
                  onSelectChampion(champ);
                  onClose();
                }}
                className={`group flex flex-col items-center p-2 rounded-lg border text-center transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#112038] border-[#C8AA6E]'
                    : isUnavailable
                    ? 'bg-[#050B14]/60 border-slate-800/60 opacity-60 hover:opacity-100 hover:border-slate-600'
                    : 'bg-[#050B14] border-slate-800 hover:border-[#0AC8B9]'
                }`}
              >
                <div className="w-12 h-12 rounded-md overflow-hidden border border-slate-700 bg-slate-900">
                  <LoLImage
                    src={champ.iconUrl}
                    alt={champ.name}
                    fallbackIcon="champion"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-xs font-semibold text-[#F0E6D2] truncate w-full mt-1.5">
                  {champ.name}
                </span>
                <span className="text-[10px] font-mono text-slate-400 truncate w-full tabular-nums">
                  {champ.damageProfile || 'AD'}
                  {roleRate?.playRate ? ` · ${roleRate.playRate.toFixed(1)}%` : ''}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs text-slate-400">
              Aucun champion ne correspond à « {query} ».
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
