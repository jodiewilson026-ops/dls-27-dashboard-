export type GroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export type DashboardSection =
  | 'overview'
  | 'team_registration'
  | 'participants'
  | 'groups'
  | 'standings'
  | 'fixtures'
  | 'results'
  | 'match_room'
  | 'bracket'
  | 'scorers'
  | 'statistics'
  | 'registrations'
  | 'admin'
  | 'settings';

export type KnockoutRound = 'R16' | 'QF' | 'SF' | '3RD' | 'FINAL';

export interface GoalScorerEntry {
  playerName: string;
  slotNumber: number;
  goals: number;
}

export interface ChampionHistoryRecord {
  edition: string;
  championName: string;
  clubName: string;
  runnerUpName: string;
  decidedAt: string;
}

export interface TournamentSettings {
  name: string;
  season: string;
  pointsForWin: number;
  pointsForDraw: number;
  pointsForLoss: number;
  qualifiersPerGroup: number;
  registrationOpen: boolean;
  tournamentOpen: boolean;
  lockSeededParticipants: boolean;
  lockedGroups: GroupId[];
  tieBreakSlotOrder: number[];
  kickoffDate?: string; // YYYY-MM-DD (default 2026-12-18)
  kickoffTime?: string; // HH:mm in Africa/Kampala EAT UTC+3 (default 00:00)
  countdownEnabled?: boolean;
  countdownPaused?: boolean;
  tournamentStatusLabel?: 'upcoming' | 'registration_open' | 'live' | 'knockout' | 'completed';
  championHistory?: ChampionHistoryRecord[];
  visibility: 'public';
  updatedAt?: unknown;
}

export interface ParticipantSlot {
  id: string;
  slotNumber: number;
  groupId: GroupId;
  groupOrder: number;
  playerName: string;
  clubName: string;
  ownerUid?: string;
  teamRating?: number;
  verified?: boolean;
  status: 'vacant' | 'filled';
  isSeeded: boolean;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface GroupFixture {
  id: string;
  groupId: GroupId;
  matchNumber: number;
  matchday: number;
  homeSlotNumber: number;
  awaySlotNumber: number;
  homeScore: number; // -1 when scheduled
  awayScore: number; // -1 when scheduled
  scorers: GoalScorerEntry[];
  status: 'scheduled' | 'completed';
  matchPhase?: 'upcoming' | 'in_progress' | 'completed';
  scheduledDate?: string;
  deadlineAt?: string;
  notes: string;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface KnockoutMatch {
  id: string;
  round: KnockoutRound;
  matchOrder: number;
  label: string;
  homeSeedLabel: string;
  awaySeedLabel: string;
  homeSlotNumber: number; // 0 if TBD
  awaySlotNumber: number; // 0 if TBD
  homeScore: number; // -1 if unplayed
  awayScore: number; // -1 if unplayed
  homePenalties: number; // -1 if N/A
  awayPenalties: number; // -1 if N/A
  winnerSlotNumber: number; // 0 if undecided
  loserSlotNumber: number; // 0 if undecided
  scorers: GoalScorerEntry[];
  status: 'scheduled' | 'completed';
  scheduledDate?: string;
  deadlineAt?: string;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface RegistrationRequest {
  id: string;
  entrantName: string;
  clubName: string;
  contactHandle: string;
  preferredGroup: 'ANY' | GroupId;
  status: 'pending' | 'approved' | 'rejected';
  allocatedSlotNumber: number;
  submittedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityEvent {
  id: string;
  category: 'result' | 'participant' | 'registration' | 'knockout' | 'system';
  message: string;
  actorName: string;
  visibility: 'public';
  createdAt?: unknown;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt?: unknown;
}

export interface UserAccount {
  ownerUid: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
  authMethod?: 'phone' | 'email' | 'google' | 'phone_email';
  accountStatus: 'active' | 'suspended';
  assignedSlotNumber: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerifiedTeam {
  id: string;
  ownerUid: string;
  fullName: string;
  clubName: string;
  clubNameNormalized: string;
  teamRating: number;
  clubProfileEvidenceId: string;
  squadEvidenceId: string;
  extractedPlayers: string[];
  verificationStatus: 'pending' | 'ai_verified' | 'approved' | 'rejected' | 'unlock_requested';
  aiConfidence: number;
  aiNotes: string;
  locked: boolean;
  assignedSlotNumber: number;
  visibility: 'public';
  registeredAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchRoom {
  id: string;
  fixtureId: string;
  roundLabel: string;
  participantOneUid: string;
  participantTwoUid: string;
  participantOneSlot: number;
  participantTwoSlot: number;
  friendMatchCode: string;
  matchStatus: 'awaiting_check' | 'confirmed' | 'reported' | 'submitted' | 'completed';
  playerOneConfirmed: boolean;
  playerOneConfirmedAt: string;
  playerTwoConfirmed: boolean;
  playerTwoConfirmedAt: string;
  reportReason: string;
  reportedByUid: string;
  updatedAt?: unknown;
}

export interface MatchSubmission {
  id: string;
  fixtureId: string;
  submittedByUid: string;
  opponentUid?: string;
  scoreboardEvidenceId: string;
  extractedClubOne: string;
  extractedClubTwo: string;
  extractedScoreOne: number;
  extractedScoreTwo: number;
  aiVerificationStatus: 'ai_verified' | 'flagged_suspicious' | 'rejected_unclear';
  verificationConfidence: number;
  aiNotes: string;
  adminApprovalStatus: 'pending_admin' | 'approved' | 'rejected';
  opponentConfirmationStatus?: 'pending_opponent' | 'confirmed_by_opponent' | 'disputed_by_opponent';
  opponentConfirmedByUid?: string;
  opponentConfirmedAt?: string;
  disputeReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationCategory =
  | 'new_fixture'
  | 'deadline'
  | 'submitted_result'
  | 'opponent_confirmation'
  | 'approved_result'
  | 'disputed_match';

export interface TournamentNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  recipientUid: string; // 'all' or specific Firebase Auth UID
  relatedFixtureId: string;
  readByUids: string[];
  actorName: string;
  visibility: 'public' | 'private';
  createdAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  category: 'admin' | 'verification' | 'match_room' | 'result' | 'security';
  action: string;
  details: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface StandingRow {
  pos: number;
  slotNumber: number;
  groupId: GroupId;
  playerName: string;
  clubName: string;
  isVacant: boolean;
  isSeeded: boolean;
  verified: boolean;
  teamRating: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  pointsDeducted?: number;
  qualified: boolean;
  inTopTwo: boolean;
  groupCompleted: boolean;
}

export interface TournamentAnnouncement {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent';
  pinned: boolean;
  authorName: string;
  authorUid: string;
  visibility: 'public';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DisciplinaryRecordType =
  | 'warning'
  | 'yellow_card'
  | 'red_card'
  | 'suspension'
  | 'point_deduction'
  | 'forfeit';

export interface DisciplinaryRecord {
  id: string;
  slotNumber: number;
  playerName: string;
  groupId: 'ALL' | GroupId;
  recordType: DisciplinaryRecordType;
  pointsDeducted: number;
  reason: string;
  fixtureId: string;
  status: 'active' | 'resolved';
  issuedByName: string;
  issuedByUid: string;
  visibility: 'public';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ConnectionStatus = 'connecting' | 'live' | 'syncing' | 'offline';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveOperationStatus {
  state: SaveState;
  label: string;
  detail?: string;
  updatedAt: number;
  canRetry: boolean;
}

export interface ScorerLeaderboardRow {
  rank: number;
  playerName: string;
  slotNumber: number;
  participantName: string;
  groupId: GroupId;
  goals: number;
  matchesPlayed: number;
  goalsPerMatch: number;
}
