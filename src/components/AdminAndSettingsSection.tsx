import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  GitBranch,
  KeyRound,
  Lock,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import {
  DisciplinaryRecordType,
  GoalScorerEntry,
  GroupFixture,
  GroupId,
  KnockoutMatch,
  NotificationCategory,
  ParticipantSlot,
  TournamentSettings,
} from '../types/tournament';
import { AuthEvidenceImage } from './AuthMedia';
import { SaveStatusBanner } from './SaveStatusBanner';
import { formatUgandanPhonePretty } from '../utils/phone';

type AdminTab =
  | 'participants'
  | 'results'
  | 'fixtures'
  | 'knockout'
  | 'anticheat'
  | 'announcements_discipline'
  | 'tournament';

interface AdminControlSectionProps {
  onEditSlot?: (slot: ParticipantSlot) => void;
  onSelectKnockout?: (ko: KnockoutMatch) => void;
}

function formatIdleCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AdminControlSection({ onEditSlot, onSelectKnockout }: AdminControlSectionProps) {
  const {
    user,
    isAdmin,
    isBootstrappedAdmin,
    adminSessionActive,
    adminIdleRemainingSec,
    adminSessionMfaVerified,
    enrolledMfaFactors,
    pendingTotpSetup,
    cloudSeeded,
    isMutating,
    settings,
    admins,
    slots,
    fixtures,
    knockoutMatches,
    registrations,
    standings,
    teams,
    usersList,
    matchRooms,
    matchSubmissions,
    auditLogs,
    announcements,
    disciplinaryRecords,
    signOut,
    lockAdminSessionNow,
    startTotpEnrollment,
    confirmTotpEnrollment,
    cancelTotpEnrollment,
    unenrollMfaFactor,
    initializeTournamentInCloud,
    fillOrUpdateSlot,
    clearVacantSlot,
    approveRegistrationAndAllocate,
    rejectRegistration,
    saveFixtureResult,
    resetFixtureResult,
    createCustomFixture,
    updateFixtureMeta,
    updateKnockoutMeta,
    syncKnockoutFromStandings,
    saveKnockoutResult,
    unlockGroupStandings,
    setTieBreakSlotOrder,
    updateSettings,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    createDisciplinaryRecord,
    updateDisciplinaryRecordStatus,
    deleteDisciplinaryRecord,
    addCoAdmin,
    removeCoAdmin,
    resetTournamentToInitialSeed,
    approveTeamVerification,
    rejectTeamVerification,
    unlockTeamIdentity,
    linkSlotToOwner,
    suspendUserAccount,
    createOrSyncMatchRoom,
    createRoomsForAllReadyFixtures,
    regenerateMatchCode,
    approveMatchSubmission,
    rejectMatchSubmission,
    sendTournamentNotification,
  } = useTournament();

  const [activeTab, setActiveTab] = useState<AdminTab>('results');
  const [totpEnrollCode, setTotpEnrollCode] = useState('');

  // Tab 1: Participant Control
  const [quickSlotNumber, setQuickSlotNumber] = useState<number>(2);
  const [quickPlayerName, setQuickPlayerName] = useState('');
  const [quickClubName, setQuickClubName] = useState('');
  const [linkTeamUid, setLinkTeamUid] = useState('');
  const [linkSlotNum, setLinkSlotNum] = useState<number>(2);
  const [selectedSlotByReg, setSelectedSlotByReg] = useState<Record<string, number>>({});

  // Tab 2: 5-Step Results Control Wizard
  const [wizGroup, setWizGroup] = useState<GroupId>('A');
  const [wizFixtureId, setWizFixtureId] = useState<string>('');
  const [wizHomeScore, setWizHomeScore] = useState<number>(0);
  const [wizAwayScore, setWizAwayScore] = useState<number>(0);
  const [wizNotes, setWizNotes] = useState<string>('');
  const [wizScorers, setWizScorers] = useState<GoalScorerEntry[]>([]);
  const [wizNewScorerSlot, setWizNewScorerSlot] = useState<number>(0);
  const [wizNewScorerName, setWizNewScorerName] = useState<string>('');
  const [wizNewScorerGoals, setWizNewScorerGoals] = useState<number>(1);
  const [wizCompletedStep5, setWizCompletedStep5] = useState(false);

  // Tab 3: Fixture Control
  const [newFixGroup, setNewFixGroup] = useState<GroupId>('A');
  const [newFixMatchday, setNewFixMatchday] = useState<number>(1);
  const [newFixHome, setNewFixHome] = useState<number>(1);
  const [newFixAway, setNewFixAway] = useState<number>(2);
  const [newFixDate, setNewFixDate] = useState<string>('');
  const [editDateByFix, setEditDateByFix] = useState<Record<string, string>>({});
  const [editDeadlineByFix, setEditDeadlineByFix] = useState<Record<string, string>>({});
  const [editPhaseByFix, setEditPhaseByFix] = useState<Record<string, 'upcoming' | 'in_progress' | 'completed'>>({});
  const [fixViewFilter, setFixViewFilter] = useState<'pending' | 'completed' | 'all'>('pending');

  // Tab 4: Knockout quick edit
  const [koScoreEdits, setKoScoreEdits] = useState<
    Record<string, { h: number; a: number; hp: number; ap: number }>
  >({});
  const [koMetaEdits, setKoMetaEdits] = useState<
    Record<string, { scheduledDate: string; deadlineAt: string }>
  >({});

  // Tab 5: Anti-Cheating evidence modal/drawer
  const [inspectEvidenceId, setInspectEvidenceId] = useState<{ title: string; id: string } | null>(
    null
  );
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});
  const [assignSlotByTeam, setAssignSlotByTeam] = useState<Record<string, number>>({});

  // Tab 6: Announcements & Discipline
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [annPinned, setAnnPinned] = useState(false);
  const [discSlotNumber, setDiscSlotNumber] = useState<number>(0);
  const [discType, setDiscType] = useState<DisciplinaryRecordType>('warning');
  const [discPoints, setDiscPoints] = useState<number>(3);
  const [discFixtureId, setDiscFixtureId] = useState<string>('');
  const [discReason, setDiscReason] = useState<string>('');

  // Tab 7: Tournament Control
  const [coAdminUid, setCoAdminUid] = useState('');
  const [coAdminEmail, setCoAdminEmail] = useState('');
  const [coAdminName, setCoAdminName] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmPhrase, setResetConfirmPhrase] = useState('');
  const [notifCategory, setNotifCategory] = useState<NotificationCategory>('deadline');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);
  const vacantSlots = useMemo(
    () => slots.filter((s) => s.status === 'vacant').sort((a, b) => a.slotNumber - b.slotNumber),
    [slots]
  );

  // Sync wizard fixture defaults when group changes
  const groupFixtures = useMemo(
    () => fixtures.filter((f) => f.groupId === wizGroup),
    [fixtures, wizGroup]
  );

  useEffect(() => {
    const firstValid =
      groupFixtures.find((f) => {
        const h = slotMap.get(f.homeSlotNumber);
        const a = slotMap.get(f.awaySlotNumber);
        return h?.status === 'filled' && a?.status === 'filled';
      }) || groupFixtures[0];
    if (firstValid) {
      setWizFixtureId(firstValid.id);
      setWizHomeScore(firstValid.homeScore >= 0 ? firstValid.homeScore : 0);
      setWizAwayScore(firstValid.awayScore >= 0 ? firstValid.awayScore : 0);
      setWizNotes(firstValid.notes || '');
      setWizScorers(firstValid.scorers || []);
      setWizNewScorerSlot(firstValid.homeSlotNumber);
      setWizNewScorerName('');
      setWizNewScorerGoals(1);
      setWizCompletedStep5(false);
    }
  }, [wizGroup, groupFixtures, slotMap]);

  // Sync new fixture home/away defaults when newFixGroup changes
  useEffect(() => {
    const gSlots = slots.filter((s) => s.groupId === newFixGroup);
    if (gSlots.length >= 2) {
      setNewFixHome(gSlots[0].slotNumber);
      setNewFixAway(gSlots[1].slotNumber);
    }
  }, [newFixGroup, slots]);

  const handleExportCsv = () => {
    const headers = ['Group', 'Pos', 'Player', 'Slot', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'PTS'];
    const lines = [headers.join(',')];
    GROUP_IDS.forEach((gId) => {
      standings[gId]?.forEach((r) => {
        lines.push(
          [
            gId,
            r.pos,
            `"${r.playerName.replace(/"/g, '""')}"`,
            r.slotNumber,
            r.played,
            r.won,
            r.drawn,
            r.lost,
            r.goalsFor,
            r.goalsAgainst,
            r.goalDifference,
            r.points,
          ].join(',')
        );
      });
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dls-tournament-2027-standings.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  // Defense-in-depth guard: never render Admin Control panels without an active server-verified admin session
  if (!user || !isAdmin || !adminSessionActive) {
    return null;
  }

  const selectedWizardFixture: GroupFixture | undefined = fixtures.find(
    (f) => f.id === wizFixtureId
  );
  const wizHomeSlot = selectedWizardFixture ? slotMap.get(selectedWizardFixture.homeSlotNumber) : undefined;
  const wizAwaySlot = selectedWizardFixture ? slotMap.get(selectedWizardFixture.awaySlotNumber) : undefined;

  const pendingRegistrations = registrations.filter((r) => r.status === 'pending');
  const pendingSubmissions = matchSubmissions.filter((s) => s.adminApprovalStatus === 'pending_admin');
  const reportedRooms = matchRooms.filter((r) => r.matchStatus === 'reported');

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: 'results', label: 'Results Control' },
    { id: 'participants', label: 'Participants', count: pendingRegistrations.length },
    { id: 'fixtures', label: 'Fixtures Control' },
    { id: 'knockout', label: 'Knockout Control' },
    {
      id: 'anticheat',
      label: 'Anti-Cheating',
      count: pendingSubmissions.length + reportedRooms.length,
    },
    {
      id: 'announcements_discipline',
      label: 'News & Discipline',
      count: announcements.length + disciplinaryRecords.filter((d) => d.status === 'active').length,
    },
    { id: 'tournament', label: 'Security & Settings' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Bar with Live Idle Expiry Timer & Lock Session */}
      <div className="dls-metallic-panel rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#FFD700]/15 border border-[#FFD700]/45 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#FFD700]" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-wide text-[#FFD700] uppercase">
              Admin Control Center
            </h1>
            <p className="text-xs text-[#B8B8B8]">
              {user.email} · {isBootstrappedAdmin ? 'Head Administrator' : 'Co-Administrator'} · Cloud:{' '}
              <strong className="text-[#FFD700]">{cloudSeeded ? 'Synced' : 'Ready to Initialize'}</strong>
              {adminSessionMfaVerified && (
                <span className="ml-2 text-emerald-400 font-semibold">· 2FA Verified</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono ${
              adminIdleRemainingSec <= 120
                ? 'bg-rose-950/50 border-rose-500/45 text-rose-200'
                : 'bg-[#080808] border-[#D4AF37]/30 text-[#FFD700]'
            }`}
            title="Admin session automatically locks after 15 minutes of inactivity"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Auto-lock {formatIdleCountdown(adminIdleRemainingSec)}</span>
          </div>

          {!cloudSeeded && (
            <button
              type="button"
              disabled={isMutating}
              onClick={initializeTournamentInCloud}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              Initialize Database
            </button>
          )}
          <button
            type="button"
            onClick={() => void lockAdminSessionNow()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/35 text-[#FFD700] text-xs font-semibold hover:bg-[#1f1f1f] cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Lock Session
          </button>
          <button
            type="button"
            onClick={signOut}
            className="px-3.5 py-2 rounded-lg bg-[#181818] border border-[#D4AF37]/25 text-white text-xs font-semibold hover:bg-[#242424] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* 6 Admin Control Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#0d0d0d] border border-[#D4AF37]/25">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === tab.id ? 'dls-gold-button' : 'text-[#B8B8B8] hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count && tab.count > 0 ? (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === tab.id ? 'bg-[#080808] text-[#FFD700]' : 'bg-[#FFD700] text-[#080808]'
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <SaveStatusBanner />

      {/* ================= TAB 2: RESULTS CONTROL (5-STEP WIZARD + TIE-BREAK + UNLOCK) ================= */}
      {activeTab === 'results' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-6 items-start">
          <div className="dls-metallic-panel rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#FFD700] uppercase">
                Guided Score Entry (5 Steps)
              </h2>
              <p className="text-xs text-[#B8B8B8]">
                Just pick the group, pick the match, enter the goals, and save. Standings recalculate automatically.
              </p>
            </div>

            {/* Step 1: Select Group */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#FFD700] uppercase">Step 1 · Select Group</div>
              <div className="flex flex-wrap gap-1.5">
                {GROUP_IDS.map((gId) => (
                  <button
                    key={gId}
                    type="button"
                    onClick={() => setWizGroup(gId)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      wizGroup === gId
                        ? 'dls-gold-button'
                        : 'bg-[#080808] border border-[#D4AF37]/25 text-white hover:border-[#FFD700]'
                    }`}
                  >
                    Group {gId}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Select Fixture */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#FFD700] uppercase">Step 2 · Select Match</div>
              <select
                value={wizFixtureId}
                onChange={(e) => {
                  const id = e.target.value;
                  setWizFixtureId(id);
                  const found = fixtures.find((f) => f.id === id);
                  if (found) {
                    setWizHomeScore(found.homeScore >= 0 ? found.homeScore : 0);
                    setWizAwayScore(found.awayScore >= 0 ? found.awayScore : 0);
                    setWizNotes(found.notes || '');
                    setWizScorers(found.scorers || []);
                    setWizNewScorerSlot(found.homeSlotNumber);
                    setWizNewScorerName('');
                    setWizNewScorerGoals(1);
                    setWizCompletedStep5(false);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
              >
                {groupFixtures.map((fix) => {
                  const h = slotMap.get(fix.homeSlotNumber);
                  const a = slotMap.get(fix.awaySlotNumber);
                  const hName = h?.status === 'filled' ? h.playerName : 'OPEN SPACE';
                  const aName = a?.status === 'filled' ? a.playerName : 'OPEN SPACE';
                  return (
                    <option key={fix.id} value={fix.id}>
                      Match #{fix.matchNumber} (Round {fix.matchday}): {hName} vs {aName}{' '}
                      {fix.status === 'completed' ? `[${fix.homeScore}-${fix.awayScore}]` : '[Pending]'}
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedWizardFixture && (
              <>
                {/* Step 3: Enter Home & Away Scores */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#FFD700] uppercase">
                    Step 3 · Enter Home & Away Scores
                  </div>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 p-4 rounded-xl bg-[#080808] border border-[#D4AF37]/30">
                    <div className="text-center space-y-2">
                      <div className="text-sm font-bold text-white truncate">
                        {wizHomeSlot?.status === 'filled' ? wizHomeSlot.playerName : 'OPEN SPACE'}
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={wizHomeScore}
                        onChange={(e) => setWizHomeScore(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                        className="w-20 mx-auto block text-center font-mono text-2xl font-bold py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/40 text-[#FFD700]"
                      />
                    </div>
                    <span className="font-display text-xl font-bold text-[#9C7925]">VS</span>
                    <div className="text-center space-y-2">
                      <div className="text-sm font-bold text-white truncate">
                        {wizAwaySlot?.status === 'filled' ? wizAwaySlot.playerName : 'OPEN SPACE'}
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={wizAwayScore}
                        onChange={(e) => setWizAwayScore(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                        className="w-20 mx-auto block text-center font-mono text-2xl font-bold py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/40 text-[#FFD700]"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={wizNotes}
                    onChange={(e) => setWizNotes(e.target.value)}
                    placeholder="Optional match note"
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                  />

                  {/* Optional Quick Goal Scorers Entry */}
                  <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#D4AF37] uppercase tracking-wide">
                        Goal Scorers (Optional · Updates Top Scorers Live)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_60px_auto] gap-2">
                      <select
                        value={wizNewScorerSlot || selectedWizardFixture.homeSlotNumber}
                        onChange={(e) => setWizNewScorerSlot(Number(e.target.value))}
                        className="px-2.5 py-1.5 rounded bg-[#141414] border border-[#D4AF37]/25 text-white"
                        aria-label="Scoring team"
                      >
                        <option value={selectedWizardFixture.homeSlotNumber}>
                          {wizHomeSlot?.status === 'filled' ? wizHomeSlot.playerName : `Slot #${selectedWizardFixture.homeSlotNumber}`}
                        </option>
                        <option value={selectedWizardFixture.awaySlotNumber}>
                          {wizAwaySlot?.status === 'filled' ? wizAwaySlot.playerName : `Slot #${selectedWizardFixture.awaySlotNumber}`}
                        </option>
                      </select>
                      <input
                        type="text"
                        maxLength={60}
                        value={wizNewScorerName}
                        onChange={(e) => setWizNewScorerName(e.target.value)}
                        placeholder="Scorer name"
                        className="px-2.5 py-1.5 rounded bg-[#141414] border border-[#D4AF37]/25 text-white placeholder:text-[#666666]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={wizNewScorerGoals}
                        onChange={(e) => setWizNewScorerGoals(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                        className="px-2 py-1.5 rounded bg-[#141414] border border-[#D4AF37]/25 text-center font-mono text-white"
                        aria-label="Goals scored"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const chosenSlot = wizNewScorerSlot || selectedWizardFixture.homeSlotNumber;
                          const fallbackName =
                            chosenSlot === selectedWizardFixture.homeSlotNumber
                              ? wizHomeSlot?.playerName || ''
                              : wizAwaySlot?.playerName || '';
                          const finalName = (wizNewScorerName.trim() || fallbackName).slice(0, 60);
                          if (!finalName || chosenSlot <= 0) return;
                          setWizScorers((prev) => {
                            const idx = prev.findIndex(
                              (s) =>
                                s.slotNumber === chosenSlot &&
                                s.playerName.toLowerCase() === finalName.toLowerCase()
                            );
                            if (idx >= 0) {
                              const copy = [...prev];
                              copy[idx] = {
                                ...copy[idx],
                                goals: Math.min(30, copy[idx].goals + Math.max(1, wizNewScorerGoals)),
                              };
                              return copy;
                            }
                            return [
                              ...prev.slice(0, 19),
                              { playerName: finalName, slotNumber: chosenSlot, goals: Math.max(1, wizNewScorerGoals) },
                            ];
                          });
                          setWizNewScorerName('');
                          setWizNewScorerGoals(1);
                        }}
                        className="px-3 py-1.5 rounded bg-[#1a1a1a] border border-[#D4AF37]/35 text-[#FFD700] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                    {wizScorers.length > 0 && (
                      <div className="divide-y divide-[#D4AF37]/15 rounded border border-[#D4AF37]/20 bg-[#101010]">
                        {wizScorers.map((sc, idx) => (
                          <div key={`${sc.slotNumber}-${sc.playerName}-${idx}`} className="flex items-center justify-between px-3 py-1.5">
                            <span className="text-white">
                              {sc.playerName} <span className="text-[#FFD700] font-mono">({sc.goals}G)</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setWizScorers((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                              aria-label={`Remove ${sc.playerName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 4: Save Result */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs font-bold text-[#FFD700] uppercase">
                    Step 4 · Confirm & Save Score
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedWizardFixture.status === 'completed' && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={async () => {
                          try {
                            await resetFixtureResult(selectedWizardFixture.id);
                            setWizCompletedStep5(true);
                          } catch {
                            // SaveStatusBanner handles error
                          }
                        }}
                        className="px-3 py-2 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
                      >
                        Delete Score
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isMutating || settings.lockedGroups?.includes(wizGroup)}
                      onClick={async () => {
                        try {
                          await saveFixtureResult(
                            selectedWizardFixture.id,
                            wizHomeScore,
                            wizAwayScore,
                            wizScorers,
                            wizNotes
                          );
                          setWizCompletedStep5(true);
                        } catch {
                          // SaveStatusBanner handles error
                        }
                      }}
                      className="px-5 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Save Match Result
                    </button>
                  </div>
                </div>

                {settings.lockedGroups?.includes(wizGroup) && (
                  <div className="p-3 rounded-lg bg-[#141414] border border-[#FFD700]/40 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#FFD700]">
                      Group {wizGroup} completed all 6 matches and is locked.
                    </span>
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => unlockGroupStandings(wizGroup)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#FFD700] text-[#080808] font-bold cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock Group {wizGroup}
                    </button>
                  </div>
                )}

                {wizCompletedStep5 && (
                  <div className="p-3 rounded-lg bg-[#D4AF37]/15 border border-[#FFD700]/45 text-xs text-[#FFD700] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Step 5 Complete: Group {wizGroup} standings have recalculated automatically!</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Live Group Standings Preview & Admin Tie-Breaker */}
          <div className="dls-metallic-panel rounded-xl overflow-hidden">
            <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Group {wizGroup} Live Standings
              </h3>
              <span className="text-xs text-[#B8B8B8]">PTS → GD → GF → H2H → Tie-Break</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#080808] border-b border-[#D4AF37]/20 text-[#D4AF37] uppercase">
                    <th className="py-2.5 px-3">Pos</th>
                    <th className="py-2.5 px-3">Player</th>
                    <th className="py-2.5 px-2 text-right">P</th>
                    <th className="py-2.5 px-2 text-right">GD</th>
                    <th className="py-2.5 px-3 text-right">PTS</th>
                    <th className="py-2.5 px-3 text-right">Tie-Break</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/15">
                  {(standings[wizGroup] || []).map((row) => (
                    <tr key={row.slotNumber} className={row.inTopTwo && !row.isVacant ? 'bg-[#D4AF37]/[0.06]' : ''}>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#FFD700]">{row.pos}</td>
                      <td className="py-2.5 px-3 font-semibold text-white">
                        {row.isVacant ? 'OPEN SPACE' : row.playerName}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8]">{row.played}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#B8B8B8]">
                        {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#FFD700]">{row.points}</td>
                      <td className="py-2.5 px-3 text-right">
                        {!row.isVacant && (
                          <button
                            type="button"
                            onClick={() => {
                              const current = (settings.tieBreakSlotOrder || []).filter(
                                (n) => n !== row.slotNumber
                              );
                              setTieBreakSlotOrder([row.slotNumber, ...current]);
                            }}
                            className="px-2 py-1 rounded bg-[#181818] border border-[#D4AF37]/25 text-[11px] text-[#FFD700] hover:bg-[#242424] cursor-pointer"
                          >
                            Prioritize
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 1: PARTICIPANT CONTROL ================= */}
      {activeTab === 'participants' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Add / Edit Slot Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fillOrUpdateSlot(quickSlotNumber, quickPlayerName, quickClubName);
                setQuickPlayerName('');
                setQuickClubName('');
              }}
              className="dls-metallic-panel rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#FFD700]" />
                <h2 className="font-display text-lg font-bold text-white uppercase">
                  Add or Update Player in Slot
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={quickSlotNumber}
                  onChange={(e) => setQuickSlotNumber(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                >
                  {slots.map((s) => (
                    <option key={s.slotNumber} value={s.slotNumber}>
                      #{s.slotNumber} (Grp {s.groupId}): {s.status === 'vacant' ? 'OPEN SPACE' : s.playerName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={quickPlayerName}
                  onChange={(e) => setQuickPlayerName(e.target.value)}
                  placeholder="Player name"
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                />
                <input
                  type="text"
                  value={quickClubName}
                  onChange={(e) => setQuickClubName(e.target.value)}
                  placeholder="Club name (optional)"
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Save Player to Slot
              </button>
            </form>

            {/* Link Verified User Account to Slot */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!linkTeamUid) return;
                await linkSlotToOwner(linkSlotNum, linkTeamUid);
              }}
              className="dls-metallic-panel rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#FFD700]" />
                <h2 className="font-display text-lg font-bold text-white uppercase">
                  Link Verified Team Account to Slot
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={linkTeamUid}
                  onChange={(e) => setLinkTeamUid(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                >
                  <option value="">Select verified player account...</option>
                  {teams.map((t) => (
                    <option key={t.ownerUid} value={t.ownerUid}>
                      {t.fullName} — {t.clubName} ({t.verificationStatus})
                    </option>
                  ))}
                </select>
                <select
                  value={linkSlotNum}
                  onChange={(e) => setLinkSlotNum(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                >
                  {slots.map((s) => (
                    <option key={s.slotNumber} value={s.slotNumber}>
                      #{s.slotNumber} (Grp {s.groupId}): {s.status === 'vacant' ? 'OPEN SPACE' : s.playerName}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={isMutating || !linkTeamUid}
                className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Link Account & Enable Match Rooms
              </button>
            </form>
          </div>

          {/* Pending Registration Approvals */}
          {pendingRegistrations.length > 0 && (
            <div className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/25 text-sm font-bold text-[#FFD700] uppercase">
                Pending Applications ({pendingRegistrations.length})
              </div>
              <div className="divide-y divide-[#D4AF37]/15">
                {pendingRegistrations.map((reg) => {
                  const chosen =
                    selectedSlotByReg[reg.id] ??
                    vacantSlots.find((s) => s.groupId === reg.preferredGroup)?.slotNumber ??
                    vacantSlots[0]?.slotNumber ??
                    0;
                  return (
                    <div key={reg.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-white">{reg.entrantName} ({reg.clubName})</div>
                        <div className="text-[#B8B8B8]">Preferred Group: {reg.preferredGroup}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={chosen}
                          onChange={(e) =>
                            setSelectedSlotByReg((p) => ({ ...p, [reg.id]: Number(e.target.value) }))
                          }
                          className="px-2.5 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/30 text-white"
                        >
                          {vacantSlots.map((s) => (
                            <option key={s.slotNumber} value={s.slotNumber}>
                              Grp {s.groupId} · Slot #{s.slotNumber}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isMutating || chosen <= 0}
                          onClick={() => approveRegistrationAndAllocate(reg.id, chosen)}
                          className="px-3 py-1.5 rounded dls-gold-button font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => rejectRegistration(reg.id)}
                          className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Registered Player Accounts Directory (Admin-Only Private View) */}
          <div className="dls-metallic-panel rounded-xl overflow-hidden">
            <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-base sm:text-lg font-bold text-[#FFD700] uppercase">
                Player Accounts & Verified Phones ({usersList.length})
              </span>
              <span className="text-[11px] text-[#B8B8B8]">
                Private Admin Directory · Phone numbers hidden from public
              </span>
            </div>
            {usersList.length === 0 ? (
              <div className="p-5 text-xs text-[#B8B8B8]">
                No registered player accounts yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#080808] border-b border-[#D4AF37]/20 text-[#D4AF37] uppercase">
                      <th className="py-2.5 px-3">Player Name</th>
                      <th className="py-2.5 px-3">Verified Phone</th>
                      <th className="py-2.5 px-3">Optional Email</th>
                      <th className="py-2.5 px-3">Account</th>
                      <th className="py-2.5 px-3">Registered Club</th>
                      <th className="py-2.5 px-3">Team Status</th>
                      <th className="py-2.5 px-3 text-right">Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/15">
                    {usersList.map((u) => {
                      const uTeam = teams.find((t) => t.ownerUid === u.ownerUid);
                      const isSusp = u.accountStatus === 'suspended';
                      return (
                        <tr key={u.ownerUid} className="hover:bg-[#141414]/60">
                          <td className="py-2.5 px-3 font-semibold text-white">
                            {u.fullName}
                            {u.assignedSlotNumber > 0 && (
                              <span className="ml-1.5 text-[10px] font-mono text-[#FFD700]">
                                #{u.assignedSlotNumber}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#FFD700] whitespace-nowrap">
                            {u.phoneNumber ? (
                              <span>
                                {formatUgandanPhonePretty(u.phoneNumber)}
                                {u.phoneVerified && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                                    Verified
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-[#777]">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[#B8B8B8]">
                            {u.email || <span className="text-[#777]">Phone-only</span>}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                isSusp
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/35'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                              }`}
                            >
                              {u.accountStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-white font-medium">
                            {uTeam?.clubName || <span className="text-[#777]">Unregistered</span>}
                          </td>
                          <td className="py-2.5 px-3 uppercase font-semibold text-[#D4AF37]">
                            {uTeam?.verificationStatus || 'No Upload'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => suspendUserAccount(u.ownerUid, !isSusp)}
                              className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                isSusp
                                  ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'
                                  : 'border-rose-500/40 text-rose-300 hover:bg-rose-500/10'
                              }`}
                            >
                              {isSusp ? 'Restore' : 'Suspend'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* All 8 Groups Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {GROUP_IDS.map((gId) => {
              const gSlots = slots.filter((s) => s.groupId === gId);
              return (
                <div key={gId} className="dls-metallic-panel rounded-xl overflow-hidden">
                  <div className="dls-silver-strip px-4 py-2.5 border-b border-[#D4AF37]/20 flex items-center justify-between">
                    <span className="font-display font-bold text-[#FFD700] uppercase">Group {gId}</span>
                    <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </div>
                  <div className="divide-y divide-[#D4AF37]/15 text-xs">
                    {gSlots.map((slot) => (
                      <div key={slot.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            #{slot.slotNumber} · {slot.status === 'vacant' ? 'OPEN SPACE' : slot.playerName}
                          </div>
                          {slot.ownerUid && (
                            <div className="text-[10px] text-[#FFD700]">Linked Account</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onEditSlot && (
                            <button
                              type="button"
                              onClick={() => onEditSlot(slot)}
                              className="px-2 py-1 rounded bg-[#181818] text-[#B8B8B8] hover:text-white cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                          {slot.status === 'filled' && !slot.isSeeded && (
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => clearVacantSlot(slot.slotNumber)}
                              className="p-1 text-rose-400 hover:bg-rose-500/10 rounded cursor-pointer"
                              aria-label={`Remove ${slot.playerName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: FIXTURE CONTROL ================= */}
      {activeTab === 'fixtures' && (
        <div className="space-y-6">
          {/* Create Fixture Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await createCustomFixture(newFixGroup, newFixMatchday, newFixHome, newFixAway, newFixDate);
              setNewFixDate('');
            }}
            className="dls-metallic-panel rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold text-white uppercase">
                Create Custom Match Fixture (Duplicate Protected)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <select
                value={newFixGroup}
                onChange={(e) => setNewFixGroup(e.target.value as GroupId)}
                className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
              >
                {GROUP_IDS.map((g) => (
                  <option key={g} value={g}>Group {g}</option>
                ))}
              </select>
              <select
                value={newFixHome}
                onChange={(e) => setNewFixHome(Number(e.target.value))}
                className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
              >
                {slots.filter((s) => s.groupId === newFixGroup).map((s) => (
                  <option key={s.slotNumber} value={s.slotNumber}>
                    Home #{s.slotNumber}: {s.playerName}
                  </option>
                ))}
              </select>
              <select
                value={newFixAway}
                onChange={(e) => setNewFixAway(Number(e.target.value))}
                className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
              >
                {slots.filter((s) => s.groupId === newFixGroup).map((s) => (
                  <option key={s.slotNumber} value={s.slotNumber}>
                    Away #{s.slotNumber}: {s.playerName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newFixDate}
                onChange={(e) => setNewFixDate(e.target.value)}
                placeholder="Match Date (e.g. May 18)"
                className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
              />
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Fixture
              </button>
            </div>
          </form>

          {/* Pending vs Completed Filter */}
          <div className="dls-metallic-panel rounded-xl overflow-hidden">
            <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-3">
              <span className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Manage Dates, Match Status & Private Rooms
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void createRoomsForAllReadyFixtures()}
                  className="px-3 py-1.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Generate All Ready Match Rooms
                </button>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080808] border border-[#D4AF37]/25">
                {(['pending', 'completed', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFixViewFilter(f)}
                    className={`px-3 py-1 rounded text-xs font-semibold capitalize cursor-pointer ${
                      fixViewFilter === f ? 'dls-gold-button' : 'text-[#B8B8B8]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#D4AF37]/15 max-h-[540px] overflow-y-auto">
              {fixtures
                .filter((f) =>
                  fixViewFilter === 'all'
                    ? true
                    : fixViewFilter === 'completed'
                    ? f.status === 'completed'
                    : f.status !== 'completed'
                )
                .map((fix) => {
                  const h = slotMap.get(fix.homeSlotNumber);
                  const a = slotMap.get(fix.awaySlotNumber);
                  const hasRoom = matchRooms.some((r) => r.fixtureId === fix.id);
                  const currentDate = editDateByFix[fix.id] ?? fix.scheduledDate ?? '';
                  const currentDeadline = editDeadlineByFix[fix.id] ?? fix.deadlineAt ?? '';
                  const currentPhase =
                    editPhaseByFix[fix.id] ??
                    fix.matchPhase ??
                    (fix.status === 'completed' ? 'completed' : 'upcoming');
                  const canRoom = Boolean(h?.ownerUid && a?.ownerUid);

                  return (
                    <div
                      key={fix.id}
                      className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[#D4AF37]">
                          Group {fix.groupId} · Match #{fix.matchNumber}
                        </div>
                        <div className="font-bold text-white truncate">
                          {h?.playerName || 'OPEN SPACE'} vs {a?.playerName || 'OPEN SPACE'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={currentDate}
                          onChange={(e) =>
                            setEditDateByFix((p) => ({ ...p, [fix.id]: e.target.value }))
                          }
                          placeholder="Kick-off Date"
                          className="w-28 px-2.5 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/25 text-white"
                        />
                        <input
                          type="text"
                          maxLength={40}
                          value={currentDeadline}
                          onChange={(e) =>
                            setEditDeadlineByFix((p) => ({ ...p, [fix.id]: e.target.value }))
                          }
                          placeholder="Deadline (e.g. Dec 22, 20:00)"
                          className="w-40 px-2.5 py-1.5 rounded bg-[#080808] border border-amber-500/30 text-amber-200 placeholder:text-[#666666]"
                        />
                        <select
                          value={currentPhase}
                          onChange={(e) =>
                            setEditPhaseByFix((p) => ({
                              ...p,
                              [fix.id]: e.target.value as 'upcoming' | 'in_progress' | 'completed',
                            }))
                          }
                          className="px-2.5 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/25 text-white"
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            void updateFixtureMeta(
                              fix.id,
                              currentDate,
                              currentPhase,
                              currentDeadline
                            ).catch(() => {})
                          }
                          className="px-3 py-1.5 rounded dls-gold-button font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        {!hasRoom && canRoom && (
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => void createOrSyncMatchRoom(fix.id).catch(() => {})}
                            className="px-3 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/35 text-[#FFD700] font-semibold cursor-pointer"
                          >
                            Open Room
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: KNOCKOUT CONTROL ================= */}
      {activeTab === 'knockout' && (
        <div className="space-y-6">
          <div className="dls-metallic-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#FFD700] uppercase flex items-center gap-2">
                <GitBranch className="w-5 h-5" />
                Knockout Bracket Management
              </h2>
              <p className="text-xs text-[#B8B8B8] mt-0.5">
                Only groups with all 6 matches completed qualify top 2 players into the Round of 16.
              </p>
            </div>
            <button
              type="button"
              disabled={isMutating}
              onClick={() => syncKnockoutFromStandings(false)}
              className="px-4 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Generate / Sync Qualified R16 Ties
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {knockoutMatches.map((ko) => {
              const h = slotMap.get(ko.homeSlotNumber);
              const a = slotMap.get(ko.awaySlotNumber);
              const ready = ko.homeSlotNumber > 0 && ko.awaySlotNumber > 0;
              const ed = koScoreEdits[ko.id] || {
                h: ko.homeScore >= 0 ? ko.homeScore : 0,
                a: ko.awayScore >= 0 ? ko.awayScore : 0,
                hp: ko.homePenalties >= 0 ? ko.homePenalties : 4,
                ap: ko.awayPenalties >= 0 ? ko.awayPenalties : 3,
              };
              const metaEd = koMetaEdits[ko.id] || {
                scheduledDate: ko.scheduledDate || '',
                deadlineAt: ko.deadlineAt || '',
              };

              return (
                <div key={ko.id} className="dls-metallic-panel rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#FFD700] uppercase">{ko.label}</span>
                    <span className="text-[#B8B8B8]">
                      {ko.status === 'completed' ? 'Completed' : ready ? 'Ready' : 'Awaiting Qualifiers'}
                    </span>
                  </div>
                  <div className="font-semibold text-white">
                    {h?.playerName || ko.homeSeedLabel} vs {a?.playerName || ko.awaySeedLabel}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={40}
                      value={metaEd.scheduledDate}
                      onChange={(e) =>
                        setKoMetaEdits((p) => ({
                          ...p,
                          [ko.id]: { ...metaEd, scheduledDate: e.target.value },
                        }))
                      }
                      placeholder="Match Date"
                      className="w-28 px-2.5 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/25 text-white"
                    />
                    <input
                      type="text"
                      maxLength={40}
                      value={metaEd.deadlineAt}
                      onChange={(e) =>
                        setKoMetaEdits((p) => ({
                          ...p,
                          [ko.id]: { ...metaEd, deadlineAt: e.target.value },
                        }))
                      }
                      placeholder="Deadline (e.g. Dec 28, 21:00)"
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded bg-[#080808] border border-amber-500/30 text-amber-200 placeholder:text-[#666666]"
                    />
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() =>
                        void updateKnockoutMeta(ko.id, metaEd.scheduledDate, metaEd.deadlineAt).catch(
                          () => {}
                        )
                      }
                      className="px-2.5 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/35 text-[#FFD700] font-semibold cursor-pointer"
                    >
                      Save Deadline
                    </button>
                  </div>
                  {ready && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={ed.h}
                        onChange={(e) =>
                          setKoScoreEdits((p) => ({ ...p, [ko.id]: { ...ed, h: Number(e.target.value) || 0 } }))
                        }
                        className="w-14 px-2 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/30 text-center font-mono text-white"
                      />
                      <span className="text-[#9C7925]">-</span>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={ed.a}
                        onChange={(e) =>
                          setKoScoreEdits((p) => ({ ...p, [ko.id]: { ...ed, a: Number(e.target.value) || 0 } }))
                        }
                        className="w-14 px-2 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/30 text-center font-mono text-white"
                      />
                      {ed.h === ed.a && (
                        <>
                          <span className="text-[#8f8f8f]">Pens:</span>
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={ed.hp}
                            onChange={(e) =>
                              setKoScoreEdits((p) => ({
                                ...p,
                                [ko.id]: { ...ed, hp: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-12 px-2 py-1.5 rounded bg-[#080808] border border-[#FFD700]/35 text-center font-mono text-[#FFD700]"
                          />
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={ed.ap}
                            onChange={(e) =>
                              setKoScoreEdits((p) => ({
                                ...p,
                                [ko.id]: { ...ed, ap: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-12 px-2 py-1.5 rounded bg-[#080808] border border-[#FFD700]/35 text-center font-mono text-[#FFD700]"
                          />
                        </>
                      )}
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          void saveKnockoutResult(
                            ko.id,
                            ed.h,
                            ed.a,
                            ed.h === ed.a ? ed.hp : -1,
                            ed.h === ed.a ? ed.ap : -1,
                            []
                          ).catch(() => {})
                        }
                        className="px-3 py-1.5 rounded dls-gold-button font-bold cursor-pointer"
                      >
                        Save & Advance
                      </button>
                      {onSelectKnockout && (
                        <button
                          type="button"
                          onClick={() => onSelectKnockout(ko)}
                          className="px-2.5 py-1.5 rounded bg-[#181818] text-[#B8B8B8] hover:text-white cursor-pointer"
                        >
                          Scorers
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 5: ANTI-CHEATING CONTROL PANEL ================= */}
      {activeTab === 'anticheat' && (
        <div className="space-y-6">
          {/* Private Screenshot Viewer Modal if inspecting */}
          {inspectEvidenceId && (
            <div className="dls-gold-panel rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                  Inspect Screenshot: {inspectEvidenceId.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setInspectEvidenceId(null)}
                  className="px-3 py-1 rounded bg-[#141414] text-white text-xs font-semibold cursor-pointer"
                >
                  Close Viewer
                </button>
              </div>
              <AuthEvidenceImage
                evidenceId={inspectEvidenceId.id}
                alt={inspectEvidenceId.title}
                className="max-h-96 mx-auto"
              />
            </div>
          )}

          {/* 1. AI Scoreboard Submissions Queue */}
          <div className="dls-metallic-panel rounded-xl overflow-hidden">
            <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/25 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Post-Match AI Scoreboard Submissions ({matchSubmissions.length})
              </span>
            </div>
            {matchSubmissions.length === 0 ? (
              <div className="p-6 text-xs text-[#B8B8B8]">No scoreboard screenshots submitted yet.</div>
            ) : (
              <div className="divide-y divide-[#D4AF37]/15">
                {matchSubmissions.map((sub) => {
                  const oppStatus = sub.opponentConfirmationStatus || 'pending_opponent';
                  return (
                    <div key={sub.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="font-bold text-white">
                          {sub.fixtureId} · {sub.extractedClubOne} {sub.extractedScoreOne} - {sub.extractedScoreTwo}{' '}
                          {sub.extractedClubTwo}
                        </div>
                        <div className="text-[#FFD700]">
                          AI Result: {sub.aiVerificationStatus.replace(/_/g, ' ').toUpperCase()} ({sub.verificationConfidence}%) ·{' '}
                          <span
                            className={
                              oppStatus === 'confirmed_by_opponent'
                                ? 'text-emerald-400'
                                : oppStatus === 'disputed_by_opponent'
                                ? 'text-rose-400'
                                : 'text-[#D4AF37]'
                            }
                          >
                            Opponent: {oppStatus.replace(/_/g, ' ').toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[#B8B8B8]">{sub.aiNotes}</div>
                        {sub.disputeReason && (
                          <div className="p-2 rounded bg-rose-500/10 border border-rose-500/35 text-rose-200">
                            <strong>Opponent Dispute:</strong> {sub.disputeReason}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectEvidenceId({
                              title: `Scoreboard (${sub.fixtureId})`,
                              id: sub.scoreboardEvidenceId,
                            })
                          }
                          className="px-3 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] font-semibold cursor-pointer"
                        >
                          View Screenshot
                        </button>

                        {sub.adminApprovalStatus === 'pending_admin' ? (
                          <>
                            <input
                              type="text"
                              value={rejectReasonById[sub.id] || ''}
                              onChange={(e) =>
                                setRejectReasonById((p) => ({ ...p, [sub.id]: e.target.value }))
                              }
                              placeholder="Optional rejection reason"
                              className="w-40 px-2.5 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/25 text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => approveMatchSubmission(sub.id)}
                              className="px-3 py-1.5 rounded dls-gold-button font-bold cursor-pointer"
                            >
                              Approve Result
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() =>
                                rejectMatchSubmission(
                                  sub.id,
                                  rejectReasonById[sub.id] || 'Disputed or invalid scoreboard submission.'
                                )
                              }
                              className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span
                            className={`font-bold uppercase ${
                              sub.adminApprovalStatus === 'rejected' ? 'text-rose-400' : 'text-[#D4AF37]'
                            }`}
                          >
                            {sub.adminApprovalStatus}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Verified Teams Registry & Unlock Controls */}
          <div className="dls-metallic-panel rounded-xl overflow-hidden">
            <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/25">
              <span className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Registered Teams & Verification Locks ({teams.length})
              </span>
            </div>
            {teams.length === 0 ? (
              <div className="p-6 text-xs text-[#B8B8B8]">No player teams registered yet.</div>
            ) : (
              <div className="divide-y divide-[#D4AF37]/15">
                {teams.map((team) => {
                  const uAccount = usersList.find((u) => u.ownerUid === team.ownerUid);
                  const isSuspended = uAccount?.accountStatus === 'suspended';
                  const chosenSlot = assignSlotByTeam[team.ownerUid] ?? team.assignedSlotNumber;

                  return (
                    <div key={team.id} className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm">{team.clubName}</span>
                          <span className="text-[#FFD700]">OVR {team.teamRating || '—'}</span>
                          <span className="text-[#B8B8B8]">· Owner: {team.fullName}</span>
                          <span className="font-mono text-[#8f8f8f]">UID: {team.ownerUid}</span>
                        </div>
                        <div className="text-[#B8B8B8]">
                          Status: <strong className="text-[#FFD700] uppercase">{team.verificationStatus}</strong> ·{' '}
                          {team.locked ? 'Identity Locked' : 'Unlocked'} ·{' '}
                          {team.assignedSlotNumber > 0 ? `Slot #${team.assignedSlotNumber}` : 'Unassigned'}
                          {uAccount?.phoneNumber && (
                            <>
                              {' · '}Phone:{' '}
                              <span className="font-mono text-white">
                                {formatUgandanPhonePretty(uAccount.phoneNumber)}
                              </span>
                            </>
                          )}
                          {uAccount?.accountStatus && (
                            <>
                              {' · '}Account:{' '}
                              <span
                                className={
                                  uAccount.accountStatus === 'suspended'
                                    ? 'text-rose-400 font-semibold uppercase'
                                    : 'text-emerald-400 font-semibold uppercase'
                                }
                              >
                                {uAccount.accountStatus}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectEvidenceId({
                              title: `${team.clubName} Profile`,
                              id: team.clubProfileEvidenceId,
                            })
                          }
                          className="px-2.5 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/30 text-white cursor-pointer"
                        >
                          Profile Img
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setInspectEvidenceId({
                              title: `${team.clubName} Squad`,
                              id: team.squadEvidenceId,
                            })
                          }
                          className="px-2.5 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/30 text-white cursor-pointer"
                        >
                          Squad Img
                        </button>

                        <select
                          value={chosenSlot}
                          onChange={(e) =>
                            setAssignSlotByTeam((p) => ({
                              ...p,
                              [team.ownerUid]: Number(e.target.value),
                            }))
                          }
                          className="px-2 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/25 text-white"
                        >
                          <option value={0}>
                            {team.assignedSlotNumber > 0
                              ? `Keep Slot #${team.assignedSlotNumber}`
                              : 'Auto-Assign Next OPEN SPACE'}
                          </option>
                          {slots.map((s) => (
                            <option key={s.slotNumber} value={s.slotNumber}>
                              Slot #{s.slotNumber} ({s.groupId}) · {s.status === 'vacant' ? 'OPEN SPACE' : s.playerName}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => approveTeamVerification(team.ownerUid, chosenSlot)}
                          className="px-3 py-1.5 rounded dls-gold-button font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => unlockTeamIdentity(team.ownerUid)}
                          className="px-3 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] cursor-pointer"
                        >
                          Unlock
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            rejectTeamVerification(
                              team.ownerUid,
                              rejectReasonById[team.ownerUid] || 'Screenshots unclear or mismatching.'
                            )
                          }
                          className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => suspendUserAccount(team.ownerUid, !isSuspended)}
                          className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 cursor-pointer"
                        >
                          {isSuspended ? 'Restore Account' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Reported Match Rooms + Audit Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span className="font-display text-base font-bold text-white uppercase">
                  Match Room Reports & Codes
                </span>
              </div>
              <div className="divide-y divide-[#D4AF37]/15 max-h-80 overflow-y-auto text-xs">
                {matchRooms.length === 0 ? (
                  <div className="p-5 text-[#B8B8B8]">No Match Rooms active yet.</div>
                ) : (
                  matchRooms.map((room) => (
                    <div key={room.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">
                          {room.roundLabel} · Code: <span className="font-mono text-[#FFD700]">{room.friendMatchCode}</span>
                        </div>
                        <div className={room.matchStatus === 'reported' ? 'text-rose-300' : 'text-[#8f8f8f]'}>
                          {room.matchStatus === 'reported'
                            ? `REPORTED: ${room.reportReason}`
                            : `Status: ${room.matchStatus}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => regenerateMatchCode(room.fixtureId)}
                        className="px-2.5 py-1.5 rounded bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] cursor-pointer"
                      >
                        New Code
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25">
                <span className="font-display text-base font-bold text-[#FFD700] uppercase">
                  Admin & Security Audit Log
                </span>
              </div>
              <div className="divide-y divide-[#D4AF37]/15 max-h-80 overflow-y-auto text-xs">
                {auditLogs.length === 0 ? (
                  <div className="p-5 text-[#B8B8B8]">No audit entries recorded yet.</div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="p-3 space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] text-[#D4AF37]">
                        <span className="font-bold uppercase">{log.action}</span>
                        <span className="text-[#8f8f8f]">{log.actorEmail}</span>
                      </div>
                      <div className="text-white">{log.details}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 6: ANNOUNCEMENTS & DISCIPLINARY RECORDS ================= */}
      {activeTab === 'announcements_discipline' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Official Announcements Manager */}
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createAnnouncement(annTitle, annBody, annPriority, annPinned);
                  setAnnTitle('');
                  setAnnBody('');
                  setAnnPriority('normal');
                  setAnnPinned(false);
                } catch {
                  // SaveStatusBanner handles error
                }
              }}
              className="dls-metallic-panel rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#FFD700]" />
                <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                  Publish Official Announcement
                </h2>
              </div>
              <input
                type="text"
                required
                maxLength={120}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline (e.g. Round 2 Kick-Off Rules)"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white focus:outline-none focus:border-[#FFD700]"
              />
              <textarea
                required
                rows={3}
                maxLength={1000}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write announcement details visible to all players immediately..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white focus:outline-none focus:border-[#FFD700]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={annPriority}
                    onChange={(e) =>
                      setAnnPriority(e.target.value as 'normal' | 'important' | 'urgent')
                    }
                    className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  >
                    <option value="normal">Normal Priority</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent Notice</option>
                  </select>
                  <label className="inline-flex items-center gap-2 text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                      className="w-4 h-4 accent-[#FFD700]"
                    />
                    <span>Pin to top</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="px-4 py-2 rounded-lg dls-gold-button font-bold cursor-pointer disabled:opacity-50"
                >
                  Publish Live
                </button>
              </div>
            </form>

            <div className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between">
                <span className="font-display text-base font-bold text-white uppercase">
                  Published Bulletins ({announcements.length})
                </span>
              </div>
              {announcements.length === 0 ? (
                <div className="p-5 text-xs text-[#B8B8B8]">No announcements published yet.</div>
              ) : (
                <div className="divide-y divide-[#D4AF37]/15 max-h-96 overflow-y-auto text-xs">
                  {announcements.map((ann) => (
                    <div key={ann.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white flex items-center gap-2">
                            <span>{ann.title}</span>
                            {ann.pinned && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] text-[10px] uppercase">
                                Pinned
                              </span>
                            )}
                            <span className="text-[10px] text-[#D4AF37] uppercase">
                              {ann.priority}
                            </span>
                          </div>
                          <p className="text-[#B8B8B8] mt-1">{ann.body}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() =>
                              void updateAnnouncement(ann.id, { pinned: !ann.pinned }).catch(() => {})
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] cursor-pointer"
                          >
                            <Pin className="w-3 h-3" />
                            {ann.pinned ? 'Unpin' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => void deleteAnnouncement(ann.id).catch(() => {})}
                            className="p-1.5 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                            aria-label={`Delete announcement ${ann.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Disciplinary Records Manager */}
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createDisciplinaryRecord({
                    slotNumber: discSlotNumber,
                    recordType: discType,
                    pointsDeducted: discType === 'point_deduction' ? discPoints : 0,
                    reason: discReason,
                    fixtureId: discFixtureId,
                  });
                  setDiscReason('');
                  setDiscFixtureId('');
                } catch {
                  // SaveStatusBanner handles error
                }
              }}
              className="dls-metallic-panel rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                  Issue Disciplinary Record
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#B8B8B8] mb-1">Player / Scope</label>
                  <select
                    value={discSlotNumber}
                    onChange={(e) => setDiscSlotNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  >
                    <option value={0}>General Tournament Notice</option>
                    {slots
                      .filter((s) => s.status === 'filled')
                      .map((s) => (
                        <option key={s.slotNumber} value={s.slotNumber}>
                          Slot #{s.slotNumber} (Grp {s.groupId}): {s.playerName}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#B8B8B8] mb-1">Ruling Type</label>
                  <select
                    value={discType}
                    onChange={(e) => setDiscType(e.target.value as DisciplinaryRecordType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  >
                    <option value="warning">Official Warning</option>
                    <option value="yellow_card">Yellow Card</option>
                    <option value="red_card">Red Card</option>
                    <option value="suspension">Match Suspension</option>
                    <option value="point_deduction">Point Deduction (Auto-Standings)</option>
                    <option value="forfeit">Forfeit Ruling</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {discType === 'point_deduction' && (
                  <div>
                    <label className="block text-[#B8B8B8] mb-1">Points Deducted (1–15)</label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={discPoints}
                      onChange={(e) =>
                        setDiscPoints(Math.max(1, Math.min(15, Number(e.target.value) || 1)))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-rose-500/40 font-mono text-rose-200"
                    />
                  </div>
                )}
                <div className={discType === 'point_deduction' ? '' : 'sm:col-span-2'}>
                  <label className="block text-[#B8B8B8] mb-1">Fixture ID (Optional)</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={discFixtureId}
                    onChange={(e) => setDiscFixtureId(e.target.value)}
                    placeholder="e.g. A-M1 (optional)"
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#B8B8B8] mb-1">Reason / Fair-Play Summary</label>
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={discReason}
                  onChange={(e) => setDiscReason(e.target.value)}
                  placeholder="Describe the rule infraction or disciplinary ruling..."
                  className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                />
              </div>

              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg dls-gold-button font-bold cursor-pointer disabled:opacity-50"
              >
                Save Disciplinary Record
              </button>
            </form>

            <div className="dls-metallic-panel rounded-xl overflow-hidden">
              <div className="dls-silver-strip px-5 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between">
                <span className="font-display text-base font-bold text-white uppercase">
                  Disciplinary Log ({disciplinaryRecords.length})
                </span>
              </div>
              {disciplinaryRecords.length === 0 ? (
                <div className="p-5 text-xs text-[#B8B8B8]">No disciplinary records issued yet.</div>
              ) : (
                <div className="divide-y divide-[#D4AF37]/15 max-h-96 overflow-y-auto text-xs">
                  {disciplinaryRecords.map((rec) => (
                    <div key={rec.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{rec.playerName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#D4AF37]/30 text-[10px] font-bold text-[#FFD700] uppercase">
                            {rec.recordType.replace(/_/g, ' ')}
                          </span>
                          {rec.recordType === 'point_deduction' && rec.pointsDeducted > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px] font-bold">
                              -{rec.pointsDeducted} pts
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold uppercase ${
                              rec.status === 'active' ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </div>
                        <p className="text-[#B8B8B8]">{rec.reason}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            void updateDisciplinaryRecordStatus(
                              rec.id,
                              rec.status === 'active' ? 'resolved' : 'active'
                            ).catch(() => {})
                          }
                          className="px-2.5 py-1 rounded bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] cursor-pointer"
                        >
                          {rec.status === 'active' ? 'Resolve' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void deleteDisciplinaryRecord(rec.id).catch(() => {})}
                          className="p-1.5 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                          aria-label={`Delete record for ${rec.playerName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 7: SECURITY & TOURNAMENT CONTROL ================= */}
      {activeTab === 'tournament' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-6">
            {/* Registration & Tournament Open/Close Controls */}
            <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Tournament Controls & Exports
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => updateSettings({ registrationOpen: !settings.registrationOpen })}
                  className="p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-left hover:border-[#FFD700] cursor-pointer"
                >
                  <div className="text-xs text-[#B8B8B8]">Registration Gate</div>
                  <div className="text-sm font-bold text-[#FFD700] mt-0.5">
                    {settings.registrationOpen ? 'Open (Click to Pause)' : 'Paused (Click to Open)'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => updateSettings({ tournamentOpen: !settings.tournamentOpen })}
                  className="p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-left hover:border-[#FFD700] cursor-pointer"
                >
                  <div className="text-xs text-[#B8B8B8]">Tournament State</div>
                  <div className="text-sm font-bold text-[#FFD700] mt-0.5">
                    {settings.tournamentOpen ? 'Open / Active (Click to Close)' : 'Closed (Click to Open)'}
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4AF37]/20 text-xs">
                <div>
                  <label className="block text-[#B8B8B8] mb-1">Kick-off Date (EAT UTC+3)</label>
                  <input
                    type="date"
                    disabled={isMutating}
                    value={settings.kickoffDate || '2026-12-18'}
                    onChange={(e) => updateSettings({ kickoffDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#B8B8B8] mb-1">Kick-off Time (EAT UTC+3)</label>
                  <input
                    type="time"
                    disabled={isMutating}
                    value={settings.kickoffTime || '00:00'}
                    onChange={(e) => updateSettings({ kickoffTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#B8B8B8] mb-1">Tournament Status Banner</label>
                  <select
                    disabled={isMutating}
                    value={settings.tournamentStatusLabel || 'upcoming'}
                    onChange={(e) =>
                      updateSettings({
                        tournamentStatusLabel: e.target.value as TournamentSettings['tournamentStatusLabel'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                  >
                    <option value="upcoming">Tournament Kick-Off Approaching</option>
                    <option value="registration_open">Open Registration Active</option>
                    <option value="live">Group Stage Live</option>
                    <option value="knockout">Knockout Cup Live</option>
                    <option value="completed">Championship Completed</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => updateSettings({ countdownEnabled: settings.countdownEnabled === false })}
                    className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-[#FFD700] font-semibold cursor-pointer"
                  >
                    {settings.countdownEnabled === false ? 'Show Countdown' : 'Hide Countdown'}
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => updateSettings({ countdownPaused: !settings.countdownPaused })}
                    className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white font-semibold cursor-pointer"
                  >
                    {settings.countdownPaused ? 'Resume Timer' : 'Pause Timer'}
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() =>
                      updateSettings({
                        kickoffDate: '2026-12-18',
                        kickoffTime: '00:00',
                        countdownEnabled: true,
                        countdownPaused: false,
                      })
                    }
                    className="px-3 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/25 text-[#B8B8B8] hover:text-white cursor-pointer"
                  >
                    Reset to Dec 18
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#181818] border border-[#D4AF37]/35 text-white text-xs font-semibold hover:border-[#FFD700] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FFD700]" />
                  Export Standings CSV
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setResetConfirmPhrase('');
                    setResetModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-500/45 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Tournament...
                </button>
              </div>
            </div>

            {/* Broadcast Deadline / Fixture Announcement */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendTournamentNotification(notifCategory, notifTitle, notifMessage, 'all', '', 'public');
                setNotifTitle('');
                setNotifMessage('');
              }}
              className="dls-metallic-panel rounded-xl p-5 space-y-3 text-xs"
            >
              <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                Broadcast Tournament Notification
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={notifCategory}
                  onChange={(e) => setNotifCategory(e.target.value as NotificationCategory)}
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                >
                  <option value="deadline">Upcoming Match Deadline</option>
                  <option value="new_fixture">New Fixture Notice</option>
                </select>
                <input
                  type="text"
                  required
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="Headline (e.g. Matchday 1 Deadline)"
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
                />
              </div>
              <input
                type="text"
                required
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                placeholder="Message to all players..."
                className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-white"
              />
              <button
                type="submit"
                disabled={isMutating}
                className="px-4 py-2 rounded-lg dls-gold-button font-bold cursor-pointer disabled:opacity-50"
              >
                Send Public Notification
              </button>
            </form>

            {/* Two-Factor Authentication (TOTP 2FA) */}
            <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#FFD700]" />
                  <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
                    Two-Factor Authentication (2FA)
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase ${
                    enrolledMfaFactors.length > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                      : 'bg-[#141414] text-[#B8B8B8] border border-[#D4AF37]/25'
                  }`}
                >
                  {enrolledMfaFactors.length > 0 ? 'Enabled' : 'Optional'}
                </span>
              </div>

              <p className="text-xs text-[#B8B8B8] leading-relaxed">
                Protect your administrator login with an Authenticator App (TOTP 6-digit code) in addition to your password or Google account.
              </p>

              {enrolledMfaFactors.length > 0 && (
                <div className="divide-y divide-[#D4AF37]/15 rounded-lg border border-[#D4AF37]/25 bg-[#080808]">
                  {enrolledMfaFactors.map((factor) => (
                    <div key={factor.uid} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-white">
                          {factor.displayName || 'Authenticator App'}
                        </div>
                        <div className="text-[#8f8f8f] font-mono">
                          Type: {factor.factorId.toUpperCase()}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => unenrollMfaFactor(factor.uid)}
                        className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {!pendingTotpSetup ? (
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void startTotpEnrollment()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Set Up Authenticator App (2FA)
                </button>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await confirmTotpEnrollment(totpEnrollCode);
                    if (ok) setTotpEnrollCode('');
                  }}
                  className="p-4 rounded-xl bg-[#080808] border border-[#FFD700]/40 space-y-3 text-xs"
                >
                  <div className="font-bold text-[#FFD700] uppercase">
                    Step 1: Add Secret Key to Authenticator App
                  </div>
                  <div className="p-2.5 rounded bg-[#141414] border border-[#D4AF37]/25 font-mono text-white break-all select-all">
                    {pendingTotpSetup.secretKey}
                  </div>
                  <div className="text-[11px] text-[#8f8f8f] break-all">
                    Setup URI: <span className="font-mono">{pendingTotpSetup.otpauthUrl}</span>
                  </div>
                  <div className="font-bold text-[#FFD700] uppercase pt-1">
                    Step 2: Enter 6-Digit Verification Code
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={totpEnrollCode}
                      onChange={(e) => setTotpEnrollCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      className="w-36 px-3 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/35 font-mono text-center text-[#FFD700] tracking-widest"
                    />
                    <button
                      type="submit"
                      disabled={isMutating || totpEnrollCode.length !== 6}
                      className="px-4 py-2 rounded-lg dls-gold-button font-bold cursor-pointer disabled:opacity-50"
                    >
                      Verify & Enable 2FA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTotpEnrollCode('');
                        cancelTotpEnrollment();
                      }}
                      className="px-3 py-2 rounded-lg bg-[#181818] text-[#B8B8B8] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Server-Controlled Co-Administrators (Head Admin Only) */}
          <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#FFD700] uppercase">
              Authorized Administrators
            </h2>
            <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/25 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-white">{BOOTSTRAPPED_ADMIN_EMAIL}</div>
                <div className="text-[#B8B8B8]">Primary Head Administrator (Server-Locked)</div>
              </div>
              <Lock className="w-4 h-4 text-[#FFD700]" />
            </div>

            {isBootstrappedAdmin ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await addCoAdmin(coAdminUid, coAdminEmail, coAdminName);
                  setCoAdminUid('');
                  setCoAdminEmail('');
                  setCoAdminName('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  required
                  value={coAdminUid}
                  onChange={(e) => setCoAdminUid(e.target.value)}
                  placeholder="Firebase Auth UID"
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                />
                <input
                  type="email"
                  required
                  value={coAdminEmail}
                  onChange={(e) => setCoAdminEmail(e.target.value)}
                  placeholder="Admin Email"
                  className="px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={coAdminName}
                    onChange={(e) => setCoAdminName(e.target.value)}
                    placeholder="Name"
                    className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={isMutating}
                    className="px-3 py-2 rounded-lg dls-gold-button text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 text-xs text-[#8f8f8f]">
                Only the Primary Head Administrator can grant or revoke administrator roles.
              </div>
            )}

            {admins.length > 0 && (
              <div className="divide-y divide-[#D4AF37]/15 rounded-lg border border-[#D4AF37]/20 bg-[#080808]">
                {admins.map((adm) => (
                  <div key={adm.uid} className="px-3 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">{adm.displayName}</div>
                      <div className="text-[#8f8f8f] font-mono">{adm.email} · {adm.uid}</div>
                    </div>
                    {isBootstrappedAdmin && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => removeCoAdmin(adm.uid)}
                        className="p-1.5 text-[#B8B8B8] hover:text-rose-400 cursor-pointer"
                        aria-label={`Remove ${adm.email}`}
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Separate Tournament Reset Confirmation Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md dls-metallic-panel rounded-xl p-6 border-rose-500/50 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display text-xl font-bold uppercase">
                Confirm Tournament Reset
              </h3>
            </div>
            <p className="text-xs text-[#B8B8B8] leading-relaxed">
              This erases all entered scores and demo entries, restoring 32 OPEN SPACE slots across Groups A–H, 48 group fixtures, and 16 knockout rounds while keeping administrator accounts intact. Type <strong className="text-white">RESET DLS 2027</strong> to continue.
            </p>
            <input
              type="text"
              value={resetConfirmPhrase}
              onChange={(e) => setResetConfirmPhrase(e.target.value)}
              placeholder="Type RESET DLS 2027"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-rose-500/40 text-sm text-white focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#181818] text-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating || resetConfirmPhrase.trim() !== 'RESET DLS 2027'}
                onClick={async () => {
                  await resetTournamentToInitialSeed();
                  setResetModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer disabled:opacity-40"
              >
                Confirm Full Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsSection({ onOpenAdminLogin }: { onOpenAdminLogin?: () => void }) {
  const { settings, isAdmin, adminSessionActive, isMutating, updateSettings } = useTournament();

  const [name, setName] = useState(settings.name);
  const [season, setSeason] = useState(settings.season);
  const [pointsForWin, setPointsForWin] = useState(settings.pointsForWin);
  const [pointsForDraw, setPointsForDraw] = useState(settings.pointsForDraw);
  const [pointsForLoss, setPointsForLoss] = useState(settings.pointsForLoss);
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState(settings.qualifiersPerGroup);
  const [registrationOpen, setRegistrationOpen] = useState(settings.registrationOpen);
  const [lockSeededParticipants, setLockSeededParticipants] = useState(settings.lockSeededParticipants);
  const [kickoffDate, setKickoffDate] = useState(settings.kickoffDate || '2026-12-18');
  const [kickoffTime, setKickoffTime] = useState(settings.kickoffTime || '00:00');
  const [countdownEnabled, setCountdownEnabled] = useState(settings.countdownEnabled !== false);
  const [countdownPaused, setCountdownPaused] = useState(Boolean(settings.countdownPaused));
  const [tournamentStatusLabel, setTournamentStatusLabel] = useState<TournamentSettings['tournamentStatusLabel']>(
    settings.tournamentStatusLabel || 'upcoming'
  );

  const hasUserEditedRef = useRef(false);

  useEffect(() => {
    hasUserEditedRef.current = false;
    setName(settings.name);
    setSeason(settings.season);
    setPointsForWin(settings.pointsForWin);
    setPointsForDraw(settings.pointsForDraw);
    setPointsForLoss(settings.pointsForLoss);
    setQualifiersPerGroup(settings.qualifiersPerGroup);
    setRegistrationOpen(settings.registrationOpen);
    setLockSeededParticipants(settings.lockSeededParticipants);
    setKickoffDate(settings.kickoffDate || '2026-12-18');
    setKickoffTime(settings.kickoffTime || '00:00');
    setCountdownEnabled(settings.countdownEnabled !== false);
    setCountdownPaused(Boolean(settings.countdownPaused));
    setTournamentStatusLabel(settings.tournamentStatusLabel || 'upcoming');
  }, [settings]);

  const canModifySettings = isAdmin && adminSessionActive;

  // Debounced auto-save for Admin edits (1200ms), skipping initial remote hydration
  useEffect(() => {
    if (!canModifySettings || !hasUserEditedRef.current) return;
    const isDirty =
      name !== settings.name ||
      season !== settings.season ||
      pointsForWin !== settings.pointsForWin ||
      pointsForDraw !== settings.pointsForDraw ||
      pointsForLoss !== settings.pointsForLoss ||
      qualifiersPerGroup !== settings.qualifiersPerGroup ||
      registrationOpen !== settings.registrationOpen ||
      lockSeededParticipants !== settings.lockSeededParticipants ||
      kickoffDate !== (settings.kickoffDate || '2026-12-18') ||
      kickoffTime !== (settings.kickoffTime || '00:00') ||
      countdownEnabled !== (settings.countdownEnabled !== false) ||
      countdownPaused !== Boolean(settings.countdownPaused) ||
      tournamentStatusLabel !== (settings.tournamentStatusLabel || 'upcoming');

    if (!isDirty) return;

    const timer = window.setTimeout(() => {
      hasUserEditedRef.current = false;
      void updateSettings({
        name,
        season,
        pointsForWin,
        pointsForDraw,
        pointsForLoss,
        qualifiersPerGroup,
        registrationOpen,
        lockSeededParticipants,
        kickoffDate,
        kickoffTime,
        countdownEnabled,
        countdownPaused,
        tournamentStatusLabel,
      }).catch(() => {});
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    canModifySettings,
    name,
    season,
    pointsForWin,
    pointsForDraw,
    pointsForLoss,
    qualifiersPerGroup,
    registrationOpen,
    lockSeededParticipants,
    kickoffDate,
    kickoffTime,
    countdownEnabled,
    countdownPaused,
    tournamentStatusLabel,
    settings,
    updateSettings,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    hasUserEditedRef.current = false;
    try {
      await updateSettings({
        name,
        season,
        pointsForWin,
        pointsForDraw,
        pointsForLoss,
        qualifiersPerGroup,
        registrationOpen,
        lockSeededParticipants,
        kickoffDate,
        kickoffTime,
        countdownEnabled,
        countdownPaused,
        tournamentStatusLabel,
      });
    } catch {
      // SaveStatusBanner handles retry UI
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
          Tournament Settings
        </h1>
        <p className="text-xs text-[#B8B8B8] mt-0.5">
          Set points rules, qualification spots, countdown, and player protections (auto-saves live)
        </p>
      </div>

      <SaveStatusBanner />

      <form onSubmit={handleSave} className="dls-metallic-panel rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#D4AF37]/20">
          <Sliders className="w-4 h-4 text-[#FFD700]" />
          <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
            Rules & Points System
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Tournament Name
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={100}
              disabled={!canModifySettings}
              value={name}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setName(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700] disabled:opacity-60"
            />
          </div>
          <div>
            <label htmlFor="set-season" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Season / Edition
            </label>
            <input
              id="set-season"
              type="text"
              required
              maxLength={20}
              disabled={!canModifySettings}
              value={season}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setSeason(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700] disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="set-win" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Win Points
            </label>
            <input
              id="set-win"
              type="number"
              min={1}
              max={10}
              disabled={!canModifySettings}
              value={pointsForWin}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setPointsForWin(Number(e.target.value) || 3);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-[#FFD700] tabular-nums disabled:opacity-60"
            />
          </div>
          <div>
            <label htmlFor="set-draw" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Draw Points
            </label>
            <input
              id="set-draw"
              type="number"
              min={0}
              max={5}
              disabled={!canModifySettings}
              value={pointsForDraw}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setPointsForDraw(Number(e.target.value) || 0);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-white tabular-nums disabled:opacity-60"
            />
          </div>
          <div>
            <label htmlFor="set-loss" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Loss Points
            </label>
            <input
              id="set-loss"
              type="number"
              min={0}
              max={5}
              disabled={!canModifySettings}
              value={pointsForLoss}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setPointsForLoss(Number(e.target.value) || 0);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-white tabular-nums disabled:opacity-60"
            />
          </div>
          <div>
            <label htmlFor="set-qual" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
              Qualifiers / Group
            </label>
            <input
              id="set-qual"
              type="number"
              min={1}
              max={3}
              disabled={!canModifySettings}
              value={qualifiersPerGroup}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setQualifiersPerGroup(Number(e.target.value) || 2);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-[#FFD700] tabular-nums disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <label className="flex items-center justify-between p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/25 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Accept New Player Registrations</div>
              <div className="text-xs text-[#8f8f8f]">
                Allow players to apply for OPEN SPACES
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canModifySettings}
              checked={registrationOpen}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setRegistrationOpen(e.target.checked);
              }}
              className="w-4 h-4 accent-[#FFD700]"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/25 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Protect Locked Slots</div>
              <div className="text-xs text-[#8f8f8f]">
                Prevent accidental edits to admin-locked participant slots
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!canModifySettings}
              checked={lockSeededParticipants}
              onChange={(e) => {
                hasUserEditedRef.current = true;
                setLockSeededParticipants(e.target.checked);
              }}
              className="w-4 h-4 accent-[#FFD700]"
            />
          </label>

          {/* Kick-off Countdown Settings (EAT UTC+3) */}
          <div className="p-4 rounded-lg bg-[#080808] border border-[#D4AF37]/25 space-y-4">
            <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider">
              Homepage Countdown & Status (Africa/Kampala · EAT UTC+3)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="set-ko-date" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Kick-off Date
                </label>
                <input
                  id="set-ko-date"
                  type="date"
                  disabled={!canModifySettings}
                  value={kickoffDate}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setKickoffDate(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-[#D4AF37]/30 text-xs text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="set-ko-time" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Kick-off Time (EAT)
                </label>
                <input
                  id="set-ko-time"
                  type="time"
                  disabled={!canModifySettings}
                  value={kickoffTime}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setKickoffTime(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-[#D4AF37]/30 text-xs text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="set-status-lbl" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Tournament Status
                </label>
                <select
                  id="set-status-lbl"
                  disabled={!canModifySettings}
                  value={tournamentStatusLabel || 'upcoming'}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setTournamentStatusLabel(
                      e.target.value as TournamentSettings['tournamentStatusLabel']
                    );
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-[#D4AF37]/30 text-xs text-white disabled:opacity-60"
                >
                  <option value="upcoming">Kick-Off Approaching</option>
                  <option value="registration_open">Registration Active</option>
                  <option value="live">Group Stage Live</option>
                  <option value="knockout">Knockout Cup Live</option>
                  <option value="completed">Championship Completed</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-white">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canModifySettings}
                  checked={countdownEnabled}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setCountdownEnabled(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#FFD700]"
                />
                <span>Show Countdown on Homepage</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canModifySettings}
                  checked={countdownPaused}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setCountdownPaused(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#FFD700]"
                />
                <span>Pause Countdown Timer</span>
              </label>
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          {!canModifySettings ? (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer"
            >
              Open Administrator Login
            </button>
          ) : (
            <button
              type="submit"
              disabled={isMutating}
              className="px-5 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Save Settings
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
