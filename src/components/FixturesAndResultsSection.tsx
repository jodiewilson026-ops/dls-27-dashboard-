import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, DoorOpen, Edit3, Search, Trophy } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { GroupFixture, GroupId, KnockoutMatch } from '../types/tournament';

interface FixturesSectionProps {
  onSelectFixture: (fixture: GroupFixture) => void;
  onOpenMatchRoom?: (fixtureId: string) => void;
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function FixturesSection({ onSelectFixture, onOpenMatchRoom, onOpenPlayerProfile }: FixturesSectionProps) {
  const { fixtures, slots, isAdmin: hasAdminRole, adminSessionActive, user } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>('ALL');
  const [matchdayFilter, setMatchdayFilter] = useState<0 | 1 | 2 | 3>(0);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ready' | 'completed' | 'awaiting'>('ALL');

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);

  const filtered = useMemo(() => {
    return fixtures.filter((fix) => {
      if (groupFilter !== 'ALL' && fix.groupId !== groupFilter) return false;
      if (matchdayFilter !== 0 && fix.matchday !== matchdayFilter) return false;
      const home = slotMap.get(fix.homeSlotNumber);
      const away = slotMap.get(fix.awaySlotNumber);
      const bothFilled = home?.status === 'filled' && away?.status === 'filled';

      if (statusFilter === 'completed' && fix.status !== 'completed') return false;
      if (statusFilter === 'ready' && (fix.status === 'completed' || !bothFilled)) return false;
      if (statusFilter === 'awaiting' && bothFilled) return false;
      return true;
    });
  }, [fixtures, groupFilter, matchdayFilter, statusFilter, slotMap]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Match Fixtures
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            48 group matches · Every player meets each opponent in their group once
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'ALL' | GroupId)}
            aria-label="Filter fixtures by group"
            className="px-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white focus:outline-none focus:border-[#FFD700]"
          >
            <option value="ALL">All Groups ({fixtures.length})</option>
            {GROUP_IDS.map((g) => (
              <option key={g} value={g}>
                Group {g}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/25">
            {([0, 1, 2, 3] as const).map((md) => (
              <button
                key={md}
                type="button"
                onClick={() => setMatchdayFilter(md)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  matchdayFilter === md
                    ? 'dls-gold-button'
                    : 'text-[#B8B8B8] hover:text-white'
                }`}
              >
                {md === 0 ? 'All Rounds' : `Round ${md}`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/25">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'ready', label: 'Upcoming' },
                { id: 'completed', label: 'Completed' },
                { id: 'awaiting', label: 'Open Space' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#080808]'
                    : 'text-[#B8B8B8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="dls-metallic-panel rounded-xl p-10 text-center space-y-2">
          <Calendar className="w-8 h-8 text-[#9C7925] mx-auto" />
          <p className="text-sm text-white">No matches fit your selected filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((fix) => {
            const home = slotMap.get(fix.homeSlotNumber);
            const away = slotMap.get(fix.awaySlotNumber);
            const homeName = home && home.status === 'filled' ? home.playerName : 'OPEN SPACE';
            const awayName = away && away.status === 'filled' ? away.playerName : 'OPEN SPACE';
            const bothFilled = home?.status === 'filled' && away?.status === 'filled';
            const isCompleted = fix.status === 'completed';
            const isInProgress = !isCompleted && fix.matchPhase === 'in_progress';
            const isParticipant = Boolean(
              user && ((home?.ownerUid && home.ownerUid === user.uid) || (away?.ownerUid && away.ownerUid === user.uid))
            );

            return (
              <div
                key={fix.id}
                className="dls-metallic-panel rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between text-xs text-[#B8B8B8]">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-[#FFD700] uppercase">
                      Group {fix.groupId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Round {fix.matchday}</span>
                    {fix.scheduledDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-white">{fix.scheduledDate}</span>
                      </>
                    )}
                  </div>
                  <span
                    className={`font-semibold ${
                      isCompleted
                        ? 'text-[#FFD700]'
                        : isInProgress
                        ? 'text-white'
                        : bothFilled
                        ? 'text-[#D4AF37]'
                        : 'text-[#8f8f8f]'
                    }`}
                  >
                    {isCompleted
                      ? 'Completed'
                      : isInProgress
                      ? 'In Progress'
                      : bothFilled
                      ? 'Upcoming'
                      : 'Open Space'}
                  </span>
                </div>

                {/* Football Match Card */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2.5 px-3 rounded-lg bg-black/55 border border-[#D4AF37]/25">
                  <div className="min-w-0">
                    {home?.status === 'filled' ? (
                      <button
                        type="button"
                        onClick={() => onOpenPlayerProfile?.(home.slotNumber)}
                        className="text-sm font-semibold text-white hover:text-[#FFD700] transition-colors truncate block max-w-full text-left cursor-pointer"
                      >
                        {homeName}
                      </button>
                    ) : (
                      <div className="font-mono text-xs font-semibold text-[#D4AF37] truncate">
                        {homeName}
                      </div>
                    )}
                    <div className="text-[11px] text-[#8f8f8f] truncate">
                      {home?.status === 'filled' ? home.clubName : `Slot #${fix.homeSlotNumber}`}
                    </div>
                  </div>

                  <div className="px-2.5 py-1 rounded bg-[#141414] border border-[#D4AF37]/35 font-mono text-sm font-bold text-[#FFD700] tabular-nums">
                    {isCompleted ? `${fix.homeScore} - ${fix.awayScore}` : 'VS'}
                  </div>

                  <div className="min-w-0 text-right">
                    {away?.status === 'filled' ? (
                      <button
                        type="button"
                        onClick={() => onOpenPlayerProfile?.(away.slotNumber)}
                        className="text-sm font-semibold text-white hover:text-[#FFD700] transition-colors truncate block ml-auto max-w-full text-right cursor-pointer"
                      >
                        {awayName}
                      </button>
                    ) : (
                      <div className="font-mono text-xs font-semibold text-[#D4AF37] truncate">
                        {awayName}
                      </div>
                    )}
                    <div className="text-[11px] text-[#8f8f8f] truncate">
                      {away?.status === 'filled' ? away.clubName : `Slot #${fix.awaySlotNumber}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8f8f8f]">
                    <span className="truncate">
                      {fix.notes ? fix.notes : `Match #${String(fix.matchNumber).padStart(2, '0')}`}
                    </span>
                    {fix.deadlineAt && !isCompleted && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 whitespace-nowrap">
                        <Clock className="w-3 h-3" />
                        Deadline: {fix.deadlineAt}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(isParticipant || isAdmin) && onOpenMatchRoom && bothFilled && (
                      <button
                        type="button"
                        onClick={() => onOpenMatchRoom(fix.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#161616] border border-[#D4AF37]/35 text-[#FFD700] hover:bg-[#221d12] text-xs font-semibold cursor-pointer"
                      >
                        <DoorOpen className="w-3.5 h-3.5" />
                        Room
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onSelectFixture(fix)}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isCompleted
                            ? 'bg-[#181818] border border-[#D4AF37]/25 text-white hover:bg-[#242424]'
                            : bothFilled
                            ? 'dls-gold-button'
                            : 'bg-[#121212] text-[#8f8f8f] border border-[#D4AF37]/15'
                        }`}
                      >
                        {isCompleted ? 'Edit Score' : bothFilled ? 'Enter Score' : 'Details'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface MatchResultsSectionProps {
  onSelectFixture: (fixture: GroupFixture) => void;
  onSelectKnockout: (match: KnockoutMatch) => void;
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function MatchResultsSection({
  onSelectFixture,
  onSelectKnockout,
  onOpenPlayerProfile,
}: MatchResultsSectionProps) {
  const { fixtures, knockoutMatches, slots, isAdmin: hasAdminRole, adminSessionActive } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);
  const [search, setSearch] = useState('');
  const [stageTab, setStageTab] = useState<'completed' | 'pending' | 'knockout'>('completed');

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);

  const readyFixtures = useMemo(() => {
    return fixtures.filter((f) => {
      if (f.status === 'completed') return false;
      const h = slotMap.get(f.homeSlotNumber);
      const a = slotMap.get(f.awaySlotNumber);
      if (h?.status !== 'filled' || a?.status !== 'filled') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          h.playerName.toLowerCase().includes(q) ||
          a.playerName.toLowerCase().includes(q) ||
          `group ${f.groupId.toLowerCase()}`.includes(q)
        );
      }
      return true;
    });
  }, [fixtures, slotMap, search]);

  const completedFixtures = useMemo(() => {
    return fixtures
      .filter((f) => {
        if (f.status !== 'completed') return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const h = slotMap.get(f.homeSlotNumber);
          const a = slotMap.get(f.awaySlotNumber);
          return (
            (h?.playerName.toLowerCase().includes(q) ?? false) ||
            (a?.playerName.toLowerCase().includes(q) ?? false) ||
            `group ${f.groupId.toLowerCase()}`.includes(q)
          );
        }
        return true;
      })
      .reverse();
  }, [fixtures, slotMap, search]);

  const readyOrPlayedKnockout = useMemo(() => {
    return knockoutMatches.filter((k) => k.homeSlotNumber > 0 && k.awaySlotNumber > 0);
  }, [knockoutMatches]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Match Results
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            Official scores from group and knockout matches · Group standings update automatically
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or group..."
              className="pl-8 pr-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/25">
            <button
              type="button"
              onClick={() => setStageTab('completed')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageTab === 'completed'
                  ? 'dls-gold-button'
                  : 'text-[#B8B8B8] hover:text-white'
              }`}
            >
              Completed ({completedFixtures.length})
            </button>
            <button
              type="button"
              onClick={() => setStageTab('pending')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageTab === 'pending'
                  ? 'dls-gold-button'
                  : 'text-[#B8B8B8] hover:text-white'
              }`}
            >
              Ready to Play ({readyFixtures.length})
            </button>
            <button
              type="button"
              onClick={() => setStageTab('knockout')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageTab === 'knockout'
                  ? 'dls-gold-button'
                  : 'text-[#B8B8B8] hover:text-white'
              }`}
            >
              Knockout ({readyOrPlayedKnockout.length})
            </button>
          </div>
        </div>
      </div>

      <div className="dls-metallic-panel rounded-xl overflow-hidden">
        {stageTab === 'completed' && (
          <div className="divide-y divide-[#D4AF37]/15">
            {completedFixtures.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Trophy className="w-8 h-8 text-[#9C7925] mx-auto" />
                <p className="text-sm text-white">No match results entered yet.</p>
                <p className="text-xs text-[#B8B8B8]">
                  Completed matches and final scores appear here immediately.
                </p>
              </div>
            ) : (
              completedFixtures.map((fix) => {
                const home = slotMap.get(fix.homeSlotNumber);
                const away = slotMap.get(fix.awaySlotNumber);
                return (
                  <div
                    key={fix.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17140d] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-mono text-xs text-[#D4AF37] shrink-0 w-24">
                        GRP {fix.groupId} · R{fix.matchday}
                      </span>
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => home && onOpenPlayerProfile?.(home.slotNumber)}
                          className="text-sm font-bold text-white hover:text-[#FFD700] uppercase truncate cursor-pointer"
                        >
                          {home?.playerName}
                        </button>
                        <span className="px-3 py-1 rounded bg-black/60 border border-[#D4AF37]/40 font-mono text-sm font-bold text-[#FFD700] tabular-nums shrink-0">
                          {fix.homeScore} - {fix.awayScore}
                        </span>
                        <button
                          type="button"
                          onClick={() => away && onOpenPlayerProfile?.(away.slotNumber)}
                          className="text-sm font-bold text-white hover:text-[#FFD700] uppercase truncate cursor-pointer"
                        >
                          {away?.playerName}
                        </button>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onSelectFixture(fix)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181818] border border-[#D4AF37]/25 hover:border-[#FFD700] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Score
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {stageTab === 'pending' && (
          <div className="divide-y divide-[#D4AF37]/15">
            {readyFixtures.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#FFD700] mx-auto" />
                <p className="text-sm text-white">No upcoming filled matches right now.</p>
              </div>
            ) : (
              readyFixtures.map((fix) => {
                const home = slotMap.get(fix.homeSlotNumber);
                const away = slotMap.get(fix.awaySlotNumber);
                return (
                  <div
                    key={fix.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17140d] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-mono text-xs text-[#D4AF37] shrink-0 w-24">
                        GRP {fix.groupId} · R{fix.matchday}
                      </span>
                      <span className="text-sm font-semibold text-white truncate">
                        {home?.playerName} <span className="text-[#9C7925] font-normal">vs</span> {away?.playerName}
                      </span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onSelectFixture(fix)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg dls-gold-button text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Enter Score
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {stageTab === 'knockout' && (
          <div className="divide-y divide-[#D4AF37]/15">
            {readyOrPlayedKnockout.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Trophy className="w-8 h-8 text-[#D4AF37] mx-auto" />
                <p className="text-sm text-white">No knockout matches qualified yet.</p>
                <p className="text-xs text-[#B8B8B8]">
                  Top 2 players enter the Round of 16 once all 6 matches in a group finish.
                </p>
              </div>
            ) : (
              readyOrPlayedKnockout.map((ko) => {
                const home = slotMap.get(ko.homeSlotNumber);
                const away = slotMap.get(ko.awaySlotNumber);
                const done = ko.status === 'completed';
                return (
                  <div
                    key={ko.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17140d] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="shrink-0 w-32 truncate">
                        <span className="font-mono text-xs text-[#FFD700] block truncate">
                          {ko.label}
                        </span>
                        {(ko.scheduledDate || ko.deadlineAt) && (
                          <span className="text-[10px] text-[#B8B8B8] block truncate">
                            {[ko.scheduledDate, ko.deadlineAt ? `DL: ${ko.deadlineAt}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">
                          {home?.playerName || ko.homeSeedLabel}
                        </span>
                        <span className="px-2.5 py-1 rounded bg-[#080808] border border-[#D4AF37]/40 font-mono text-xs font-bold text-[#FFD700] tabular-nums shrink-0">
                          {done
                            ? `${ko.homeScore} - ${ko.awayScore}${
                                ko.homePenalties >= 0 ? ` (${ko.homePenalties}-${ko.awayPenalties}p)` : ''
                              }`
                            : 'VS'}
                        </span>
                        <span className="text-sm font-semibold text-white truncate">
                          {away?.playerName || ko.awaySeedLabel}
                        </span>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onSelectKnockout(ko)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg dls-gold-button text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {done ? 'Edit Score' : 'Enter Score'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
