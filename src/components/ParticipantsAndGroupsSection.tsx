import React, { useMemo, useState } from 'react';
import { Lock, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { GroupId, ParticipantSlot } from '../types/tournament';

interface ParticipantsSectionProps {
  onEditSlot: (slot: ParticipantSlot) => void;
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function ParticipantsSection({ onEditSlot, onOpenPlayerProfile }: ParticipantsSectionProps) {
  const { slots, standings, settings, isAdmin: hasAdminRole, adminSessionActive } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'filled' | 'vacant'>('ALL');

  const standingMap = useMemo(() => {
    const map = new Map<number, { pts: number; played: number; gd: number; pos: number }>();
    GROUP_IDS.forEach((gId) => {
      standings[gId]?.forEach((r) => {
        map.set(r.slotNumber, {
          pts: r.points,
          played: r.played,
          gd: r.goalDifference,
          pos: r.pos,
        });
      });
    });
    return map;
  }, [standings]);

  const filtered = useMemo(() => {
    return slots.filter((slot) => {
      if (groupFilter !== 'ALL' && slot.groupId !== groupFilter) return false;
      if (statusFilter !== 'ALL' && slot.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const label = slot.status === 'vacant' ? 'open space vacant' : slot.playerName.toLowerCase();
        return (
          label.includes(q) ||
          slot.clubName.toLowerCase().includes(q) ||
          String(slot.slotNumber) === q ||
          `group ${slot.groupId.toLowerCase()}`.includes(q)
        );
      }
      return true;
    });
  }, [slots, groupFilter, statusFilter, search]);

  const filledCount = slots.filter((s) => s.status === 'filled').length;
  const openCount = slots.length - filledCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            All Players
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            {filledCount} players registered · {openCount} OPEN {openCount === 1 ? 'SPACE' : 'SPACES'} left across 8 groups
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or slot..."
              className="pl-8 pr-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'ALL' | GroupId)}
            aria-label="Filter by group"
            className="px-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white focus:outline-none focus:border-[#FFD700]"
          >
            <option value="ALL">All Groups</option>
            {GROUP_IDS.map((g) => (
              <option key={g} value={g}>
                Group {g}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/25">
            {(['ALL', 'filled', 'vacant'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab
                    ? 'dls-gold-button'
                    : 'text-[#B8B8B8] hover:text-white'
                }`}
              >
                {tab === 'ALL' ? 'All (32)' : tab === 'filled' ? `Players (${filledCount})` : `Open (${openCount})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="dls-metallic-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D4AF37]/25 bg-[#080808] text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                <th className="py-3 px-4">Slot</th>
                <th className="py-3 px-4">Group</th>
                <th className="py-3 px-4">Player</th>
                <th className="py-3 px-4">DLS 27 Club</th>
                <th className="py-3 px-4 text-right">Pos</th>
                <th className="py-3 px-4 text-right">P</th>
                <th className="py-3 px-4 text-right">GD</th>
                <th className="py-3 px-4 text-right">PTS</th>
                {isAdmin && <th className="py-3 px-4 text-right">Manage</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/15 text-sm">
              {filtered.map((slot) => {
                const st = standingMap.get(slot.slotNumber);
                const isVacant = slot.status === 'vacant';
                const locked = slot.isSeeded && settings.lockSeededParticipants;

                return (
                  <tr key={slot.id} className="hover:bg-[#16140e] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#B8B8B8] tabular-nums">
                      #{String(slot.slotNumber).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-4 font-display font-bold text-[#FFD700]">
                      Group {slot.groupId}
                    </td>
                    <td className="py-2.5 px-4">
                      {isVacant ? (
                        <span className="font-mono text-xs font-semibold text-[#D4AF37] tracking-wide">
                          OPEN SPACE
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenPlayerProfile?.(slot.slotNumber)}
                            className="font-semibold text-white hover:text-[#FFD700] transition-colors text-left cursor-pointer"
                          >
                            {slot.playerName}
                          </button>
                          {slot.verified && (
                            <span title="Verified DLS 27 Club" className="inline-flex items-center text-[#FFD700]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {locked && (
                            <Lock className="w-3.5 h-3.5 text-[#9C7925]" aria-label="Protected player" />
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#B8B8B8]">
                      {isVacant ? 'Available' : (
                        <span>
                          {slot.clubName || `${slot.playerName} FC`}
                          {slot.teamRating && slot.teamRating > 0 ? ` · OVR ${slot.teamRating}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#B8B8B8] tabular-nums">
                      {st ? st.pos : slot.groupOrder}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#B8B8B8] tabular-nums">
                      {st ? st.played : 0}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#B8B8B8] tabular-nums">
                      {st ? (st.gd > 0 ? `+${st.gd}` : st.gd) : 0}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-bold text-[#FFD700] tabular-nums">
                      {st ? st.pts : 0}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-4 text-right">
                        {isVacant ? (
                          <button
                            type="button"
                            onClick={() => onEditSlot(slot)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md dls-gold-button text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Assign
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEditSlot(slot)}
                            className="px-3 py-1.5 rounded-md bg-[#181818] border border-[#D4AF37]/25 hover:border-[#FFD700]/60 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                          >
                            {locked ? 'View' : 'Edit'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface GroupManagementSectionProps {
  onEditSlot: (slot: ParticipantSlot) => void;
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function GroupManagementSection({ onEditSlot, onOpenPlayerProfile }: GroupManagementSectionProps) {
  const { slots, settings, isAdmin: hasAdminRole, adminSessionActive } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Tournament Groups (A–H)
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            8 groups with 4 players each · Top 2 players from each group reach the Round of 16
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#B8B8B8]">
          <Users className="w-4 h-4 text-[#FFD700]" />
          <span>8 Groups · 32 Total Spots</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {GROUP_IDS.map((groupId) => {
          const groupSlots = slots
            .filter((s) => s.groupId === groupId)
            .sort((a, b) => a.groupOrder - b.groupOrder);
          const filled = groupSlots.filter((s) => s.status === 'filled').length;
          const openCount = groupSlots.length - filled;

          return (
            <div key={groupId} className="dls-metallic-panel rounded-xl overflow-hidden flex flex-col">
              <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between gap-2">
                <span className="font-display text-lg font-bold tracking-wider text-[#FFD700] uppercase">
                  Group {groupId}
                </span>
                <span className="font-mono text-xs text-[#B8B8B8] tabular-nums">
                  {openCount === groupSlots.length
                    ? `${openCount} OPEN SPACES`
                    : openCount > 0
                    ? `${filled}/4 · ${openCount} OPEN`
                    : '4 / 4 Players'}
                </span>
              </div>

              <div className="divide-y divide-[#D4AF37]/15 flex-1">
                {groupSlots.map((slot) => {
                  const isVacant = slot.status === 'vacant';
                  const locked = slot.isSeeded && settings.lockSeededParticipants;

                  return (
                    <div
                      key={slot.id}
                      className="px-4 py-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs text-[#9C7925] tabular-nums w-6 shrink-0">
                          {String(slot.slotNumber).padStart(2, '0')}.
                        </span>
                        <div className="min-w-0">
                          {isVacant ? (
                            <div className="font-mono text-xs font-semibold text-[#D4AF37] tracking-wide">
                              OPEN SPACE
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenPlayerProfile?.(slot.slotNumber)}
                                className="text-sm font-semibold text-white hover:text-[#FFD700] transition-colors truncate text-left cursor-pointer"
                              >
                                {slot.playerName}
                              </button>
                              {slot.verified && (
                                <ShieldCheck className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />
                              )}
                              {locked && <Lock className="w-3 h-3 text-[#9C7925] shrink-0" />}
                            </div>
                          )}
                          <div className="text-xs text-[#8f8f8f] truncate">
                            {isVacant
                              ? 'Available space'
                              : `${slot.clubName || `${slot.playerName} FC`}${
                                  slot.teamRating && slot.teamRating > 0 ? ` · ${slot.teamRating}` : ''
                                }`}
                          </div>
                        </div>
                      </div>

                      {isAdmin && (
                        isVacant ? (
                          <button
                            type="button"
                            onClick={() => onEditSlot(slot)}
                            className="px-2.5 py-1.5 rounded-md dls-gold-button text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Add
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEditSlot(slot)}
                            className="px-2.5 py-1.5 rounded-md text-xs text-[#B8B8B8] hover:text-white hover:bg-[#1c1c1c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {locked ? 'Locked' : 'Edit'}
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
