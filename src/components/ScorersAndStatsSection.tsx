import React, { useMemo, useState } from 'react';
import { Award, BarChart3, Flame, Megaphone, Search, ShieldAlert, Trophy } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { GroupId } from '../types/tournament';

interface ScorersOrStatsProps {
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function TopScorersSection({ onOpenPlayerProfile }: ScorersOrStatsProps = {}) {
  const { topScorers } = useTournament();
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | GroupId>('ALL');

  const filtered = useMemo(() => {
    return topScorers.filter((row) => {
      if (groupFilter !== 'ALL' && row.groupId !== groupFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          row.playerName.toLowerCase().includes(q) ||
          row.participantName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [topScorers, groupFilter, search]);

  const goldenBootLeader = topScorers[0] || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Top Players & Goal Scorers
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            Automatically updated whenever match scores and goal scorers are saved
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player..."
              className="pl-8 pr-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'ALL' | GroupId)}
            aria-label="Filter scorers by group"
            className="px-3 py-2 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/30 text-xs text-white focus:outline-none focus:border-[#FFD700]"
          >
            <option value="ALL">All Groups</option>
            {GROUP_IDS.map((g) => (
              <option key={g} value={g}>
                Group {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {goldenBootLeader && (
        <div className="dls-gold-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-[#D4AF37]/20 border border-[#FFD700]/50 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-[#FFD700]" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#FFD700] uppercase tracking-wider">
                Golden Boot Leader
              </div>
              <button
                type="button"
                onClick={() => onOpenPlayerProfile?.(goldenBootLeader.slotNumber)}
                className="font-display text-3xl font-bold text-white hover:text-[#FFD700] transition-colors text-left cursor-pointer"
              >
                {goldenBootLeader.playerName}
              </button>
              <div className="text-xs text-[#B8B8B8]">
                Team {goldenBootLeader.participantName} · Group {goldenBootLeader.groupId}
              </div>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="font-display text-4xl font-extrabold text-[#FFD700] tabular-nums">
              {goldenBootLeader.goals}
            </div>
            <div className="text-xs text-[#B8B8B8] tabular-nums">
              {goldenBootLeader.goalsPerMatch.toFixed(2)} goals / match
            </div>
          </div>
        </div>
      )}

      <div className="dls-metallic-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-[#9C7925] mx-auto" />
            <p className="text-sm text-white">No goals scored yet.</p>
            <p className="text-xs text-[#B8B8B8]">
              Top scorers appear automatically once match results are recorded.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D4AF37]/25 bg-black/55 text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                  <th className="py-3 px-4 w-16">Rank</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4">Participant</th>
                  <th className="py-3 px-4">Group</th>
                  <th className="py-3 px-4 text-right">Matches</th>
                  <th className="py-3 px-4 text-right">G / Match</th>
                  <th className="py-3 px-4 text-right">Goals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4AF37]/15 text-sm">
                {filtered.map((row) => (
                  <tr key={`${row.slotNumber}-${row.playerName}`} className="hover:bg-[#17140d] transition-colors">
                    <td className="py-3 px-4 font-mono font-bold tabular-nums">
                      <span className={row.rank === 1 ? 'text-[#FFD700]' : 'text-[#B8B8B8]'}>
                        #{row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">{row.playerName}</td>
                    <td className="py-3 px-4 text-xs text-[#B8B8B8]">
                      <button
                        type="button"
                        onClick={() => onOpenPlayerProfile?.(row.slotNumber)}
                        className="hover:text-[#FFD700] transition-colors text-left cursor-pointer"
                      >
                        {row.participantName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#D4AF37]">Group {row.groupId}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B8B8B8] tabular-nums">
                      {row.matchesPlayed}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B8B8B8] tabular-nums">
                      {row.goalsPerMatch.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-base font-bold text-[#FFD700] tabular-nums">
                      {row.goals}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function StatisticsSection({ onOpenPlayerProfile }: ScorersOrStatsProps = {}) {
  const {
    stats,
    topScorers,
    standings,
    knockoutMatches,
    slots,
    settings,
    announcements,
    disciplinaryRecords,
  } = useTournament();
  const leader = topScorers[0] || null;
  const maxGroupGoals = Math.max(1, ...stats.goalsByGroup.map((g) => g.goals));
  const totalDecidedOutcomes = Math.max(1, stats.winsCount + stats.drawsCount);
  const winPct = Math.round((stats.winsCount / totalDecidedOutcomes) * 100);
  const drawPct = stats.totalMatchesPlayed > 0 ? 100 - winPct : 0;

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);
  const finalMatch = knockoutMatches.find((k) => k.round === 'FINAL');
  const thirdMatch = knockoutMatches.find((k) => k.round === '3RD');
  const champion = finalMatch && finalMatch.winnerSlotNumber > 0 ? slotMap.get(finalMatch.winnerSlotNumber) : null;
  const thirdWinner = thirdMatch && thirdMatch.winnerSlotNumber > 0 ? slotMap.get(thirdMatch.winnerSlotNumber) : null;
  const championHistory = settings.championHistory || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
          Tournament News & Stats
        </h1>
        <p className="text-xs text-[#B8B8B8] mt-0.5">
          Live match counts, goals scored, winners, and group-stage breakdowns
        </p>
      </div>

      {/* Primary Statistical Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="dls-metallic-panel rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B8B8B8]">Matches Played</div>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {stats.totalMatchesPlayed}
          </div>
          <div className="text-xs text-[#8f8f8f]">
            {stats.completedGroupMatches} group · {stats.completedKnockoutMatches} KO
          </div>
        </div>
        <div className="dls-metallic-panel rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B8B8B8]">Goals Scored</div>
          <div className="font-display text-3xl font-bold text-[#FFD700] tabular-nums">
            {stats.totalGoalsScored}
          </div>
          <div className="text-xs text-[#8f8f8f]">All finished matches</div>
        </div>
        <div className="dls-metallic-panel rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B8B8B8]">Avg Goals / Match</div>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {stats.averageGoalsPerMatch.toFixed(2)}
          </div>
          <div className="text-xs text-[#8f8f8f]">Scoring rate</div>
        </div>
        <div className="dls-metallic-panel rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B8B8B8]">Wins</div>
          <div className="font-display text-3xl font-bold text-[#FFD700] tabular-nums">
            {stats.winsCount}
          </div>
          <div className="text-xs text-[#8f8f8f]">{stats.totalMatchesPlayed > 0 ? `${winPct}% won` : 'No matches yet'}</div>
        </div>
        <div className="dls-metallic-panel rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#B8B8B8]">Draws</div>
          <div className="font-display text-3xl font-bold text-[#D4AF37] tabular-nums">
            {stats.drawsCount}
          </div>
          <div className="text-xs text-[#8f8f8f]">{stats.totalMatchesPlayed > 0 ? `${drawPct}% drawn` : 'No matches yet'}</div>
        </div>
      </div>

      {/* Podium Summary if Champion or Third Place Decided */}
      {(champion || thirdWinner) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="dls-gold-panel rounded-xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider">2027 Champion</div>
              <div className="font-display text-2xl font-extrabold text-white mt-1">
                {champion ? champion.playerName : 'Grand Final TBD'}
              </div>
            </div>
            <Trophy className="w-8 h-8 text-[#FFD700]" />
          </div>
          <div className="dls-metallic-panel rounded-xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">Third-Place Winner</div>
              <div className="font-display text-2xl font-extrabold text-white mt-1">
                {thirdWinner ? thirdWinner.playerName : 'Playoff TBD'}
              </div>
            </div>
            <Award className="w-8 h-8 text-[#D4AF37]" />
          </div>
        </div>
      )}

      {/* Extended Performance Leaders: Most Wins, Best Goal Difference, Highest Team Rating */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dls-metallic-panel rounded-xl p-5 space-y-2">
          <div className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">Most Wins</div>
          {stats.mostWinsLeader ? (
            <button
              type="button"
              onClick={() => onOpenPlayerProfile?.(stats.mostWinsLeader!.slotNumber)}
              className="w-full text-left flex items-center justify-between gap-3 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="text-lg font-bold text-white group-hover:text-[#FFD700] transition-colors truncate">
                  {stats.mostWinsLeader.playerName}
                </div>
                <div className="text-xs text-[#B8B8B8] truncate">
                  Group {stats.mostWinsLeader.groupId} · {stats.mostWinsLeader.detail}
                </div>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#FFD700] tabular-nums shrink-0">
                {stats.mostWinsLeader.value}
              </div>
            </button>
          ) : (
            <p className="text-xs text-[#8f8f8f]">Awaiting decided matches.</p>
          )}
        </div>

        <div className="dls-metallic-panel rounded-xl p-5 space-y-2">
          <div className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">Best Goal Difference</div>
          {stats.bestGoalDifferenceLeader ? (
            <button
              type="button"
              onClick={() => onOpenPlayerProfile?.(stats.bestGoalDifferenceLeader!.slotNumber)}
              className="w-full text-left flex items-center justify-between gap-3 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="text-lg font-bold text-white group-hover:text-[#FFD700] transition-colors truncate">
                  {stats.bestGoalDifferenceLeader.playerName}
                </div>
                <div className="text-xs text-[#B8B8B8] truncate">
                  Group {stats.bestGoalDifferenceLeader.groupId} · {stats.bestGoalDifferenceLeader.detail}
                </div>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#FFD700] tabular-nums shrink-0">
                {stats.bestGoalDifferenceLeader.value > 0
                  ? `+${stats.bestGoalDifferenceLeader.value}`
                  : stats.bestGoalDifferenceLeader.value}
              </div>
            </button>
          ) : (
            <p className="text-xs text-[#8f8f8f]">Awaiting match scores.</p>
          )}
        </div>

        <div className="dls-metallic-panel rounded-xl p-5 space-y-2">
          <div className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">Highest Team Rating</div>
          {stats.highestRatedTeam ? (
            <button
              type="button"
              onClick={() => onOpenPlayerProfile?.(stats.highestRatedTeam!.slotNumber)}
              className="w-full text-left flex items-center justify-between gap-3 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="text-lg font-bold text-white group-hover:text-[#FFD700] transition-colors truncate">
                  {stats.highestRatedTeam.playerName}
                </div>
                <div className="text-xs text-[#B8B8B8] truncate">
                  {stats.highestRatedTeam.clubName} · {stats.highestRatedTeam.detail}
                </div>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#FFD700] tabular-nums shrink-0">
                {stats.highestRatedTeam.value}
              </div>
            </button>
          ) : (
            <p className="text-xs text-[#8f8f8f]">No verified OVR team ratings recorded yet.</p>
          )}
        </div>
      </div>

      {/* Champion History */}
      <div className="dls-metallic-panel rounded-xl overflow-hidden">
        <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FFD700]" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Champion History
            </h2>
          </div>
          <span className="text-xs text-[#B8B8B8]">DLS TOURNAMENT 2027 Roll of Honour</span>
        </div>
        {championHistory.length === 0 ? (
          <div className="p-5 text-xs text-[#B8B8B8] flex flex-wrap items-center justify-between gap-2">
            <span>
              {champion
                ? `Crowned Champion: ${champion.playerName} (${champion.clubName || champion.playerName})`
                : 'No Grand Final champion recorded yet. Winning the Grand Final adds the champion here automatically.'}
            </span>
            <span className="font-mono text-[#FFD700]">2027 Edition</span>
          </div>
        ) : (
          <div className="divide-y divide-[#D4AF37]/15">
            {championHistory.map((rec, idx) => (
              <div key={`${rec.edition}-${idx}`} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[#FFD700] uppercase">{rec.edition} Champion</div>
                  <div className="text-sm font-bold text-white">{rec.championName}</div>
                  <div className="text-[#B8B8B8]">
                    Club: {rec.clubName} · Runner-up: {rec.runnerUpName}
                  </div>
                </div>
                <div className="font-mono text-[#8f8f8f]">
                  {new Date(rec.decidedAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Highlights: Highest-Scoring Match + Top Scorer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="dls-metallic-panel rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#FFD700]">
            <Flame className="w-4 h-4" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Highest-Scoring Match
            </h2>
          </div>
          {stats.highestScoringMatch ? (
            <div className="p-4 rounded-lg bg-black/55 border border-[#D4AF37]/25 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#D4AF37]">{stats.highestScoringMatch.label}</div>
                <div className="text-base font-bold text-white mt-1">
                  {stats.highestScoringMatch.homeName} vs {stats.highestScoringMatch.awayName}
                </div>
                <div className="text-xs text-[#B8B8B8] mt-0.5 tabular-nums">
                  {stats.highestScoringMatch.totalGoals} total goals
                </div>
              </div>
              <div className="font-mono text-2xl font-bold text-[#FFD700] tabular-nums shrink-0">
                {stats.highestScoringMatch.homeScore} - {stats.highestScoringMatch.awayScore}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#B8B8B8] py-4">
              Finish at least one match to show the highest-scoring fixture.
            </p>
          )}
        </div>

        <div className="dls-metallic-panel rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#FFD700]">
            <Award className="w-4 h-4" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Top Scorer
            </h2>
          </div>
          {leader ? (
            <div className="p-4 rounded-lg bg-[#080808] border border-[#FFD700]/35 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#FFD700]">Group {leader.groupId} · {leader.participantName}</div>
                <div className="text-lg font-bold text-white mt-1">{leader.playerName}</div>
                <div className="text-xs text-[#B8B8B8] tabular-nums mt-0.5">
                  {leader.matchesPlayed} played · {leader.goalsPerMatch.toFixed(2)} goals/match
                </div>
              </div>
              <div className="font-mono text-3xl font-bold text-[#FFD700] tabular-nums shrink-0">
                {leader.goals}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#B8B8B8] py-4">
              No goals recorded yet. Stats update automatically after every match.
            </p>
          )}
        </div>
      </div>

      {/* Goals per Group Chart + Group Leaders Table */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Goals Scored by Group
              </h2>
            </div>
            <span className="text-xs text-[#B8B8B8]">Groups A–H</span>
          </div>

          <div className="space-y-3">
            {stats.goalsByGroup.map((item) => {
              const widthPct = stats.totalGoalsScored > 0 ? Math.round((item.goals / maxGroupGoals) * 100) : 0;
              return (
                <div key={item.groupId} className="grid grid-cols-[64px_1fr_72px] items-center gap-3 text-xs">
                  <span className="font-display font-bold text-white uppercase">
                    Group {item.groupId}
                  </span>
                  <div className="h-3 rounded bg-[#080808] border border-[#D4AF37]/25 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#9C7925] via-[#D4AF37] to-[#FFD700] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <span className="text-right font-mono text-[#B8B8B8] tabular-nums">
                    {item.goals} ({item.completed}P)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="dls-metallic-panel rounded-xl overflow-hidden">
          <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/20">
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Group Leaders Summary
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D4AF37]/20 bg-black/55 text-[#D4AF37] uppercase">
                  <th className="py-2.5 px-4">Group</th>
                  <th className="py-2.5 px-4">Leader</th>
                  <th className="py-2.5 px-4 text-right">P</th>
                  <th className="py-2.5 px-4 text-right">GD</th>
                  <th className="py-2.5 px-4 text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4AF37]/15">
                {GROUP_IDS.map((gId) => {
                  const leaderRow = standings[gId]?.[0];
                  return (
                    <tr key={gId} className="hover:bg-[#17140d]">
                      <td className="py-2.5 px-4 font-display font-bold text-[#FFD700]">Group {gId}</td>
                      <td className="py-2.5 px-4 font-semibold text-white">
                        {leaderRow && !leaderRow.isVacant ? (
                          <button
                            type="button"
                            onClick={() => onOpenPlayerProfile?.(leaderRow.slotNumber)}
                            className="hover:text-[#FFD700] transition-colors text-left cursor-pointer"
                          >
                            {leaderRow.playerName}
                          </button>
                        ) : (
                          'OPEN SPACE'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#B8B8B8] tabular-nums">
                        {leaderRow?.played ?? 0}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#B8B8B8] tabular-nums">
                        {leaderRow ? (leaderRow.goalDifference > 0 ? `+${leaderRow.goalDifference}` : leaderRow.goalDifference) : 0}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#FFD700] tabular-nums">
                        {leaderRow?.points ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Live Official Announcements & Disciplinary Records */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="dls-metallic-panel rounded-xl overflow-hidden">
          <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Official Announcements ({announcements.length})
              </h2>
            </div>
            <span className="text-xs text-[#B8B8B8]">Admin Bulletins</span>
          </div>
          {announcements.length === 0 ? (
            <div className="p-6 text-xs text-[#B8B8B8]">
              No official announcements published yet.
            </div>
          ) : (
            <div className="divide-y divide-[#D4AF37]/15 max-h-96 overflow-y-auto">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-white">{ann.title}</span>
                      {ann.pinned && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FFD700]/15 border border-[#FFD700]/40 text-[10px] font-bold text-[#FFD700] uppercase">
                          Pinned
                        </span>
                      )}
                      {ann.priority !== 'normal' && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            ann.priority === 'urgent'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                          }`}
                        >
                          {ann.priority}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#8f8f8f]">By {ann.authorName}</span>
                  </div>
                  <p className="text-[#B8B8B8] leading-relaxed">{ann.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="dls-metallic-panel rounded-xl overflow-hidden">
          <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Disciplinary Records ({disciplinaryRecords.length})
              </h2>
            </div>
            <span className="text-xs text-[#B8B8B8]">Fair-Play Rulings</span>
          </div>
          {disciplinaryRecords.length === 0 ? (
            <div className="p-6 text-xs text-[#B8B8B8]">
              Clean tournament record — no disciplinary sanctions issued.
            </div>
          ) : (
            <div className="divide-y divide-[#D4AF37]/15 max-h-96 overflow-y-auto">
              {disciplinaryRecords.map((rec) => (
                <div key={rec.id} className="p-4 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {rec.slotNumber > 0 ? (
                        <button
                          type="button"
                          onClick={() => onOpenPlayerProfile?.(rec.slotNumber)}
                          className="font-bold text-white hover:text-[#FFD700] cursor-pointer"
                        >
                          {rec.playerName}
                        </button>
                      ) : (
                        <span className="font-bold text-white">{rec.playerName}</span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#D4AF37]/30 text-[10px] font-bold text-[#FFD700] uppercase">
                        {rec.recordType.replace(/_/g, ' ')}
                      </span>
                      {rec.recordType === 'point_deduction' && rec.pointsDeducted > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-300">
                          -{rec.pointsDeducted} pts
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        rec.status === 'active'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/35'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                  <p className="text-[#B8B8B8]">{rec.reason}</p>
                  <div className="text-[10px] text-[#8f8f8f]">
                    {rec.groupId !== 'ALL' ? `Group ${rec.groupId} · ` : ''}Issued by {rec.issuedByName}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
