import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { GroupId } from '../types/tournament';

interface StandingsSectionProps {
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function StandingsSection({ onOpenPlayerProfile }: StandingsSectionProps = {}) {
  const { standings, settings, fixtures } = useTournament();
  const [selectedGroup, setSelectedGroup] = useState<'ALL' | GroupId>('ALL');

  const visibleGroups = selectedGroup === 'ALL' ? GROUP_IDS : [selectedGroup];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Group Standings
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            Win = {settings.pointsForWin} pts · Draw = {settings.pointsForDraw} pt · Loss = {settings.pointsForLoss} pts · Top {settings.qualifiersPerGroup} qualify once all 6 matches finish
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#D4AF37]/25">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedGroup === 'ALL'
                ? 'dls-gold-button'
                : 'text-[#B8B8B8] hover:text-white'
            }`}
          >
            All Groups
          </button>
          {GROUP_IDS.map((gId) => (
            <button
              key={gId}
              type="button"
              onClick={() => setSelectedGroup(gId)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedGroup === gId
                  ? 'dls-gold-button'
                  : 'text-[#B8B8B8] hover:text-white'
              }`}
            >
              {gId}
            </button>
          ))}
        </div>
      </div>

      {/* Simple Abbreviation Helper */}
      <div className="dls-metallic-panel rounded-xl p-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#B8B8B8]">
        <span><strong className="text-[#FFD700]">P</strong> = Played</span>
        <span><strong className="text-[#FFD700]">W</strong> = Won</span>
        <span><strong className="text-[#FFD700]">D</strong> = Drawn</span>
        <span><strong className="text-[#FFD700]">L</strong> = Lost</span>
        <span><strong className="text-[#FFD700]">GF</strong> = Goals For</span>
        <span><strong className="text-[#FFD700]">GA</strong> = Goals Against</span>
        <span><strong className="text-[#FFD700]">GD</strong> = Goal Difference</span>
        <span><strong className="text-[#FFD700]">PTS</strong> = Points</span>
      </div>

      <div className={`grid gap-5 ${selectedGroup === 'ALL' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
        {visibleGroups.map((groupId) => {
          const rows = standings[groupId] || [];
          const completedCount = fixtures.filter(
            (f) => f.groupId === groupId && f.status === 'completed'
          ).length;
          const groupCompleted = rows[0]?.groupCompleted || false;
          const isLocked = settings.lockedGroups?.includes(groupId);

          return (
            <div key={groupId} className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-bold tracking-wider text-[#FFD700] uppercase">
                    Group {groupId}
                  </h2>
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#FFD700]" title="Group standings locked">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-[#B8B8B8] tabular-nums">
                  {groupCompleted
                    ? '6/6 Finished · Top 2 Qualified'
                    : `${completedCount}/6 Played · Top ${settings.qualifiersPerGroup} Qualify`}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D4AF37]/20 bg-black/55 text-[11px] font-semibold text-[#D4AF37] uppercase tracking-wider">
                      <th className="py-2.5 px-3 w-10">POS</th>
                      <th className="py-2.5 px-3">PLAYER</th>
                      <th className="py-2.5 px-2 text-right">P</th>
                      <th className="py-2.5 px-2 text-right">W</th>
                      <th className="py-2.5 px-2 text-right">D</th>
                      <th className="py-2.5 px-2 text-right">L</th>
                      <th className="py-2.5 px-2 text-right">GF</th>
                      <th className="py-2.5 px-2 text-right">GA</th>
                      <th className="py-2.5 px-2 text-right">GD</th>
                      <th className="py-2.5 px-3 text-right">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/15 text-xs">
                    {rows.map((row, idx) => {
                      const isQualificationBoundary = idx === settings.qualifiersPerGroup - 1;
                      const topTwoHighlight = row.inTopTwo && !row.isVacant;
                      return (
                        <tr
                          key={row.slotNumber}
                          className={`hover:bg-[#18150e] transition-colors ${
                            topTwoHighlight ? 'bg-[#D4AF37]/[0.06]' : ''
                          } ${
                            isQualificationBoundary ? 'border-b-2 border-[#FFD700]/45' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-bold tabular-nums">
                            <span
                              className={
                                row.qualified
                                  ? 'text-[#FFD700]'
                                  : topTwoHighlight
                                  ? 'text-[#D4AF37]'
                                  : 'text-[#8f8f8f]'
                              }
                            >
                              {row.pos}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            {row.isVacant ? (
                              <span className="font-mono text-[#D4AF37]/80 font-semibold">
                                OPEN SPACE
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenPlayerProfile?.(row.slotNumber)}
                                  className={`font-semibold hover:text-[#FFD700] transition-colors text-left cursor-pointer ${topTwoHighlight ? 'text-white' : 'text-[#e0e0e0]'}`}
                                >
                                  {row.playerName}
                                </button>
                                {row.verified && (
                                  <ShieldCheck className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />
                                )}
                                {row.qualified && (
                                  <span className="text-[10px] font-bold text-[#FFD700] uppercase tracking-wider">
                                    Q
                                  </span>
                                )}
                                {(row.pointsDeducted ?? 0) > 0 && (
                                  <span
                                    title={`${row.pointsDeducted} point(s) deducted via disciplinary ruling`}
                                    className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-300"
                                  >
                                    -{row.pointsDeducted} pts
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.played}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.won}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.drawn}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.lost}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.goalsFor}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.goalsAgainst}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8] tabular-nums">
                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#FFD700] tabular-nums">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
