import React from 'react';
import { ArrowRight, Award, Calendar, CheckCircle2, Clock, Cloud, Megaphone, ShieldCheck, ShieldAlert } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { DashboardSection, GroupFixture } from '../types/tournament';
import { TournamentCountdown } from './TournamentCountdown';

interface OverviewSectionProps {
  onNavigate: (section: DashboardSection) => void;
  onSelectFixture: (fixture: GroupFixture) => void;
  onOpenPlayerProfile?: (slotNumber: number) => void;
}

export function OverviewSection({ onNavigate, onSelectFixture, onOpenPlayerProfile }: OverviewSectionProps) {
  const {
    settings,
    slots,
    fixtures,
    knockoutMatches,
    standings,
    stats,
    activity,
    cloudSeeded,
    isAdmin,
    adminSessionActive,
    myTeam,
    isMutating,
    announcements,
    connectionStatus,
    initializeTournamentInCloud,
  } = useTournament();
  const hasActiveAdmin = isAdmin && adminSessionActive;

  const slotMap = new Map(slots.map((s) => [s.slotNumber, s]));

  const latestResults = fixtures
    .filter((f) => f.status === 'completed')
    .slice(-5)
    .reverse();

  const upcomingReadyFixtures = fixtures
    .filter((f) => {
      if (f.status === 'completed') return false;
      const h = slotMap.get(f.homeSlotNumber);
      const a = slotMap.get(f.awaySlotNumber);
      return h?.status === 'filled' && a?.status === 'filled';
    })
    .slice(0, 5);

  const finalMatch = knockoutMatches.find((k) => k.id === 'FINAL');
  const championSlot =
    finalMatch && finalMatch.winnerSlotNumber > 0
      ? slotMap.get(finalMatch.winnerSlotNumber)
      : null;

  const kpis = [
    { label: 'Players Registered', value: `${stats.totalParticipants} / 32`, sub: 'Active players', accent: 'text-white' },
    { label: 'Available Spaces', value: String(stats.vacantSlots), sub: 'OPEN SPACES left', accent: 'text-[#FFD700]' },
    { label: 'Matches Completed', value: String(stats.completedGroupMatches), sub: `${stats.completedKnockoutMatches} knockout done`, accent: 'text-[#FFD700]' },
    { label: 'Matches Remaining', value: String(stats.upcomingGroupMatches), sub: 'Group matches left', accent: 'text-white' },
  ];

  return (
    <div className="space-y-6">
      {/* Cloud Sync Banner if not yet saved in Firestore */}
      {!cloudSeeded && (
        <div className="dls-metallic-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#FFD700]/45">
          <div className="flex items-start gap-3">
            <Cloud className="w-5 h-5 text-[#FFD700] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Save Tournament Data Online
              </h2>
              <p className="text-xs text-[#B8B8B8] mt-0.5">
                {hasActiveAdmin
                  ? 'Click Initialize Database to store all 8 groups, 32 slots, 48 matches, and the knockout stage online.'
                  : 'Admin login is needed once to publish the live tournament database.'}
              </p>
            </div>
          </div>
          {hasActiveAdmin ? (
            <button
              type="button"
              disabled={isMutating}
              onClick={initializeTournamentInCloud}
              className="px-4 py-2.5 rounded-lg dls-gold-button font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Initialize Database
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-4 py-2.5 rounded-lg dls-gold-button font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin Login
            </button>
          )}
        </div>
      )}

      {/* Live Africa/Kampala EAT Championship Countdown */}
      <TournamentCountdown />

      {/* Hero Championship Welcome Card */}
      <div className="relative rounded-xl overflow-hidden dls-gold-panel">
        <div className="relative z-10 p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="text-xs font-semibold tracking-widest text-[#D4AF37] uppercase">
              {settings.season} · 8 Groups · 48 Group Matches · Knockout Cup
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-wide dls-gold-text uppercase text-balance">
              WELCOME TO {settings.name}
            </h1>
            <p className="text-sm text-[#B8B8B8] leading-relaxed max-w-xl">
              Check your group, follow live league tables, verify your DLS 27 team, play in private match rooms, and track every match to the Grand Final.
            </p>

            {/* Clear Simple Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('groups')}
                className="px-4 py-2.5 rounded-lg dls-gold-button font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                VIEW GROUPS
              </button>
              <button
                type="button"
                onClick={() => onNavigate('standings')}
                className="px-4 py-2.5 rounded-lg bg-[#141414] border border-[#D4AF37]/45 text-[#FFD700] font-semibold text-xs hover:bg-[#1d1a11] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                CHECK STANDINGS
              </button>
              <button
                type="button"
                onClick={() => onNavigate('fixtures')}
                className="px-4 py-2.5 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-white font-semibold text-xs hover:border-[#FFD700]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                VIEW FIXTURES
              </button>
              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="px-4 py-2.5 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-white font-semibold text-xs hover:border-[#FFD700]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                VIEW RESULTS
              </button>
            </div>
          </div>

          {/* Championship Trophy Spotlight */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-black/55 border border-[#D4AF37]/45 shrink-0">
            <div className="w-20 h-20 rounded-lg overflow-hidden bg-black/70 border border-[#FFD700]/45 shrink-0">
              <img
                src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
                alt="DLS 2027 Championship Trophy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1 min-w-[155px]">
              <div className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                {championSlot ? '2027 Champion' : 'Championship Trophy'}
              </div>
              <div className="font-display text-2xl font-bold text-white">
                {championSlot ? championSlot.playerName : 'Grand Final TBD'}
              </div>
              <div className="text-xs text-[#B8B8B8] tabular-nums">
                {stats.totalGoalsScored} goals · {stats.totalMatchesPlayed} matches played
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Official Live Tournament Announcements */}
      {announcements.length > 0 && (
        <div className="dls-metallic-panel rounded-xl overflow-hidden border-[#FFD700]/35">
          <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-white uppercase">
                Official Announcements
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('statistics')}
              className="text-xs font-medium text-[#FFD700] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              News & Discipline <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#D4AF37]/15">
            {announcements.slice(0, 3).map((ann) => (
              <div key={ann.id} className="px-5 py-3.5 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{ann.title}</span>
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
                <p className="text-xs text-[#B8B8B8] leading-relaxed">{ann.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Team Verification Quick Prompt */}
      <div className="dls-metallic-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {myTeam && (myTeam.verificationStatus === 'approved' || myTeam.verificationStatus === 'ai_verified') ? (
            <ShieldCheck className="w-5 h-5 text-[#FFD700] shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-[#D4AF37] shrink-0" />
          )}
          <div>
            <div className="text-sm font-semibold text-white">
              {myTeam
                ? `Your Registered Club: ${myTeam.clubName} (${myTeam.locked ? 'Verified & Locked' : myTeam.verificationStatus})`
                : 'Fair-Play Team Verification Required for Players'}
            </div>
            <p className="text-xs text-[#B8B8B8]">
              {myTeam
                ? `Team Rating: ${myTeam.teamRating || '—'} · Open Match Rooms before kick-off to check your opponent.`
                : 'Register your real DLS 27 Club Name and squad screenshots once so your team is verified for every match.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(myTeam ? 'match_room' : 'team_registration')}
          className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {myTeam ? 'Open Match Rooms' : 'Verify My Team'}
        </button>
      </div>

      {/* 4 Essential Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="dls-metallic-panel rounded-xl p-4 space-y-1.5">
            <div className="text-xs font-medium text-[#B8B8B8]">{kpi.label}</div>
            <div className={`font-display text-3xl font-bold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </div>
            <div className="text-xs text-[#8f8f8f]">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Group Stage Progress Bar */}
      <div className="dls-metallic-panel rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Group Stage Progress
            </h2>
            <p className="text-xs text-[#B8B8B8]">
              {stats.completedGroupMatches} played · {stats.upcomingGroupMatches} remaining out of 48 matches
            </p>
          </div>
          <span className="font-mono text-sm font-bold text-[#FFD700] tabular-nums">
            {stats.groupStageProgressPct}%
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-[#080808] overflow-hidden border border-[#D4AF37]/25">
          <div
            className="h-full bg-gradient-to-r from-[#9C7925] via-[#D4AF37] to-[#FFD700] transition-all duration-300"
            style={{ width: `${stats.groupStageProgressPct}%` }}
          />
        </div>
      </div>

      {/* Simple Guide to Standings Letters */}
      <div className="dls-metallic-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#B8B8B8]">
        <span className="font-semibold text-[#FFD700] uppercase tracking-wider">Table Guide:</span>
        <span><strong className="text-white">P</strong> = Played</span>
        <span><strong className="text-white">W</strong> = Wins</span>
        <span><strong className="text-white">D</strong> = Draws</span>
        <span><strong className="text-white">L</strong> = Losses</span>
        <span><strong className="text-white">GF</strong> = Goals Scored</span>
        <span><strong className="text-white">GA</strong> = Goals Conceded</span>
        <span><strong className="text-white">GD</strong> = Goal Difference</span>
        <span><strong className="text-[#FFD700]">PTS</strong> = Total Points</span>
      </div>

      {/* Three-column operational grid: Latest Results, Upcoming Matches, Tournament News */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Latest Match Results */}
        <div className="dls-metallic-panel rounded-xl overflow-hidden flex flex-col">
          <div className="dls-silver-strip flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/20">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Latest Results
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="text-xs font-medium text-[#FFD700] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              See All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#D4AF37]/15 flex-1">
            {latestResults.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-white">No match results yet.</p>
                <p className="text-xs text-[#B8B8B8]">
                  Scores appear here as soon as matches are completed.
                </p>
              </div>
            ) : (
              latestResults.map((fix) => {
                const home = slotMap.get(fix.homeSlotNumber);
                const away = slotMap.get(fix.awaySlotNumber);
                return (
                  <button
                    key={fix.id}
                    type="button"
                    onClick={() => onSelectFixture(fix)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#1a1812] transition-colors text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#D4AF37]">
                        Group {fix.groupId} · Matchday {fix.matchday}
                      </div>
                      <div className="text-sm font-medium text-white truncate">
                        {home?.playerName || 'OPEN SPACE'} vs {away?.playerName || 'OPEN SPACE'}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#FFD700] tabular-nums shrink-0">
                      {fix.homeScore} - {fix.awayScore}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Upcoming Matches */}
        <div className="dls-metallic-panel rounded-xl overflow-hidden flex flex-col">
          <div className="dls-silver-strip flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/20">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Next Matches
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fixtures')}
              className="text-xs font-medium text-[#FFD700] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              All 48 <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#D4AF37]/15 flex-1">
            {upcomingReadyFixtures.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-white">No upcoming matches waiting.</p>
                <p className="text-xs text-[#B8B8B8]">
                  Add players to OPEN SPACES to unlock more matches.
                </p>
              </div>
            ) : (
              upcomingReadyFixtures.map((fix) => {
                const home = slotMap.get(fix.homeSlotNumber);
                const away = slotMap.get(fix.awaySlotNumber);
                return (
                  <div
                    key={fix.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#D4AF37] flex flex-wrap items-center gap-1.5">
                        <span>Group {fix.groupId} · Matchday {fix.matchday}</span>
                        {fix.deadlineAt && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                            · <Clock className="w-3 h-3" /> {fix.deadlineAt}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-medium text-white truncate">
                        {home?.playerName} vs {away?.playerName}
                      </div>
                    </div>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => onSelectFixture(fix)}
                        className="px-3 py-1.5 rounded-md dls-gold-button text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Enter Score
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate('match_room')}
                        className="px-3 py-1.5 rounded-md bg-[#141414] border border-[#D4AF37]/30 text-[#FFD700] text-xs font-semibold hover:bg-[#1e1b11] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Match Room
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Updates */}
        <div className="dls-metallic-panel rounded-xl overflow-hidden flex flex-col">
          <div className="dls-silver-strip flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/20">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                Recent Updates
              </h2>
            </div>
            <span className="text-xs text-[#B8B8B8]">
              {connectionStatus === 'live'
                ? 'Live Sync'
                : connectionStatus === 'offline'
                ? 'Offline Cache'
                : 'Syncing...'}
            </span>
          </div>
          <div className="divide-y divide-[#D4AF37]/15 flex-1 max-h-72 overflow-y-auto">
            {activity.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-white">Tournament ready for action.</p>
                <p className="text-xs text-[#B8B8B8]">
                  New players, match scores, and knockout updates appear here.
                </p>
              </div>
            ) : (
              activity.slice(0, 8).map((ev) => (
                <div key={ev.id} className="px-5 py-3 space-y-0.5">
                  <div className="text-xs text-[#B8B8B8] flex items-center gap-2">
                    <span className="capitalize text-[#FFD700] font-medium">{ev.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.actorName}</span>
                  </div>
                  <p className="text-xs text-white leading-relaxed">{ev.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Group Leaders Snapshot */}
      <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#FFD700]" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Group Leaders (Groups A–H)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="text-xs font-medium text-[#FFD700] hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            Full Standings <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {GROUP_IDS.map((gId) => {
            const leader = standings[gId]?.[0];
            return (
              <button
                key={gId}
                type="button"
                onClick={() => {
                  if (leader && !leader.isVacant && onOpenPlayerProfile) {
                    onOpenPlayerProfile(leader.slotNumber);
                  } else {
                    onNavigate('standings');
                  }
                }}
                className="p-3 rounded-lg bg-black/55 border border-[#D4AF37]/25 hover:border-[#FFD700]/70 transition-colors text-left cursor-pointer"
              >
                <div className="text-xs font-bold text-[#D4AF37]">Group {gId}</div>
                <div className="text-sm font-semibold text-white truncate mt-1">
                  {leader && !leader.isVacant ? leader.playerName : 'OPEN SPACE'}
                </div>
                <div className="text-xs font-mono text-[#B8B8B8] tabular-nums mt-0.5">
                  {leader ? `${leader.points} pts · ${leader.played}P` : '0 pts'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
