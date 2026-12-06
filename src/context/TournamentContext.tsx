import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmationResult,
  EmailAuthProvider,
  MultiFactorError,
  MultiFactorInfo,
  MultiFactorResolver,
  RecaptchaVerifier,
  TotpMultiFactorGenerator,
  TotpSecret,
  User,
  createUserWithEmailAndPassword,
  getMultiFactorResolver,
  linkWithCredential,
  multiFactor,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  WriteBatch,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_TOURNAMENT_SETTINGS,
  TOURNAMENT_ID,
  buildInitialFixtures,
  buildInitialKnockoutMatches,
  buildInitialSlots,
} from '../data/initialSeed';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  tryMirrorToFirebaseStorage,
} from '../firebase';
import {
  ActivityEvent,
  AdminUserRecord,
  AuditLogEntry,
  ChampionHistoryRecord,
  ConnectionStatus,
  DisciplinaryRecord,
  DisciplinaryRecordType,
  GoalScorerEntry,
  GroupFixture,
  GroupId,
  KnockoutMatch,
  MatchRoom,
  MatchSubmission,
  NotificationCategory,
  ParticipantSlot,
  RegistrationRequest,
  SaveOperationStatus,
  ScorerLeaderboardRow,
  StandingRow,
  TournamentAnnouncement,
  TournamentNotification,
  TournamentSettings,
  UserAccount,
  VerifiedTeam,
} from '../types/tournament';
import {
  TournamentStatisticsSummary,
  computeGroupStandings,
  computeTopScorers,
  computeTournamentStats,
  isGroupCompleted,
  resolveSeedLabelToSlot,
} from '../utils/tournamentEngine';
import {
  maskPhoneForDisplay,
  normalizeUgandanPhone,
  phoneToClaimKey,
} from '../utils/phone';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface TournamentContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isBootstrappedAdmin: boolean;
  adminSessionToken: string | null;
  adminSessionActive: boolean;
  adminSessionRole: 'head_admin' | 'co_admin' | null;
  adminIdleRemainingSec: number;
  adminSessionMfaVerified: boolean;
  mfaResolver: MultiFactorResolver | null;
  mfaHints: MultiFactorInfo[];
  enrolledMfaFactors: MultiFactorInfo[];
  pendingTotpSetup: { secretKey: string; otpauthUrl: string } | null;
  userAccount: UserAccount | null;
  myTeam: VerifiedTeam | null;
  cloudLoaded: boolean;
  cloudSeeded: boolean;
  isMutating: boolean;
  connectionStatus: ConnectionStatus;
  lastSyncedAt: number | null;
  reconnectNow: () => Promise<void>;
  saveStatus: SaveOperationStatus;
  retryLastSave: () => Promise<void>;
  clearSaveStatus: () => void;
  settings: TournamentSettings;
  slots: ParticipantSlot[];
  fixtures: GroupFixture[];
  knockoutMatches: KnockoutMatch[];
  registrations: RegistrationRequest[];
  activity: ActivityEvent[];
  announcements: TournamentAnnouncement[];
  disciplinaryRecords: DisciplinaryRecord[];
  admins: AdminUserRecord[];
  teams: VerifiedTeam[];
  usersList: UserAccount[];
  matchRooms: MatchRoom[];
  matchSubmissions: MatchSubmission[];
  notifications: TournamentNotification[];
  unreadNotificationsCount: number;
  firebaseStorageStatus: 'idle' | 'connected' | 'vault_fallback';
  auditLogs: AuditLogEntry[];
  standings: Record<GroupId, StandingRow[]>;
  topScorers: ScorerLeaderboardRow[];
  stats: TournamentStatisticsSummary;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  pushToast: (type: 'success' | 'error' | 'info', text: string) => void;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  sendTournamentNotification: (
    category: NotificationCategory,
    title: string,
    message: string,
    recipientUid?: string,
    relatedFixtureId?: string,
    visibility?: 'public' | 'private'
  ) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  phoneOtpPendingPhone: string | null;
  playerVerificationReady: boolean;
  sendPhoneOtp: (
    rawPhone: string,
    recaptchaContainerId: string
  ) => Promise<{ ok: boolean; normalizedPhone?: string; error?: string }>;
  confirmPhoneOtpSignup: (params: {
    otpCode: string;
    fullName: string;
    optionalEmail?: string;
    password?: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  confirmPhoneOtpLogin: (otpCode: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  recoverAccountWithPhoneOtp: (params: {
    otpCode: string;
    optionalEmail?: string;
    newPassword?: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  sendAccountPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  resetPhoneOtpFlow: (recaptchaContainerId?: string) => void;
  signInAdminWithEmail: (email: string, password: string) => Promise<boolean>;
  signInAdminWithGoogle: () => Promise<boolean>;
  submitMfaChallenge: (code: string) => Promise<boolean>;
  cancelMfaChallenge: () => void;
  startTotpEnrollment: () => Promise<void>;
  confirmTotpEnrollment: (code: string, label?: string) => Promise<boolean>;
  cancelTotpEnrollment: () => void;
  unenrollMfaFactor: (factorUid: string) => Promise<void>;
  lockAdminSessionNow: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  signOut: () => Promise<void>;
  initializeTournamentInCloud: () => Promise<void>;
  fillOrUpdateSlot: (slotNumber: number, playerName: string, clubName: string) => Promise<void>;
  clearVacantSlot: (slotNumber: number, forceOverride?: boolean) => Promise<void>;
  saveFixtureResult: (
    fixtureId: string,
    homeScore: number,
    awayScore: number,
    scorers: GoalScorerEntry[],
    notes: string
  ) => Promise<void>;
  resetFixtureResult: (fixtureId: string) => Promise<void>;
  createCustomFixture: (
    groupId: GroupId,
    matchday: number,
    homeSlotNumber: number,
    awaySlotNumber: number,
    scheduledDate: string
  ) => Promise<void>;
  updateFixtureMeta: (
    fixtureId: string,
    scheduledDate: string,
    matchPhase: 'upcoming' | 'in_progress' | 'completed',
    deadlineAt?: string
  ) => Promise<void>;
  updateKnockoutMeta: (
    matchId: string,
    scheduledDate: string,
    deadlineAt?: string
  ) => Promise<void>;
  syncKnockoutFromStandings: (allowUnfinishedProjection?: boolean) => Promise<void>;
  saveKnockoutResult: (
    matchId: string,
    homeScore: number,
    awayScore: number,
    homePenalties: number,
    awayPenalties: number,
    scorers: GoalScorerEntry[]
  ) => Promise<void>;
  resetKnockoutResult: (matchId: string) => Promise<void>;
  submitRegistration: (
    entrantName: string,
    clubName: string,
    contactHandle: string,
    preferredGroup: 'ANY' | GroupId
  ) => Promise<void>;
  approveRegistrationAndAllocate: (regId: string, slotNumber?: number) => Promise<void>;
  rejectRegistration: (regId: string) => Promise<void>;
  updateSettings: (partial: Partial<TournamentSettings>) => Promise<void>;
  unlockGroupStandings: (groupId: GroupId) => Promise<void>;
  setTieBreakSlotOrder: (slotOrder: number[]) => Promise<void>;
  createAnnouncement: (
    title: string,
    body: string,
    priority: 'normal' | 'important' | 'urgent',
    pinned: boolean
  ) => Promise<void>;
  updateAnnouncement: (
    id: string,
    patch: Partial<Pick<TournamentAnnouncement, 'title' | 'body' | 'priority' | 'pinned'>>
  ) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  createDisciplinaryRecord: (params: {
    slotNumber: number;
    recordType: DisciplinaryRecordType;
    pointsDeducted: number;
    reason: string;
    fixtureId?: string;
  }) => Promise<void>;
  updateDisciplinaryRecordStatus: (id: string, status: 'active' | 'resolved') => Promise<void>;
  deleteDisciplinaryRecord: (id: string) => Promise<void>;
  addCoAdmin: (uid: string, email: string, displayName: string) => Promise<void>;
  removeCoAdmin: (uid: string) => Promise<void>;
  resetTournamentToInitialSeed: () => Promise<void>;
  // Team Verification & Anti-Cheat
  verifyAndRegisterTeam: (
    fullName: string,
    clubName: string,
    clubProfileImageBase64: string,
    squadImageBase64: string
  ) => Promise<{ aiPassed: boolean; reason: string }>;
  requestTeamUnlock: () => Promise<void>;
  approveTeamVerification: (ownerUid: string, assignSlotNumber?: number) => Promise<void>;
  rejectTeamVerification: (ownerUid: string, reason: string) => Promise<void>;
  unlockTeamIdentity: (ownerUid: string) => Promise<void>;
  linkSlotToOwner: (slotNumber: number, ownerUid: string) => Promise<void>;
  suspendUserAccount: (ownerUid: string, suspended: boolean) => Promise<void>;
  createOrSyncMatchRoom: (fixtureId: string) => Promise<void>;
  createRoomsForAllReadyFixtures: () => Promise<void>;
  regenerateMatchCode: (fixtureId: string) => Promise<void>;
  updateRoomFriendMatchCode: (fixtureId: string, code: string) => Promise<void>;
  confirmOpponentTeamInMatchRoom: (fixtureId: string) => Promise<void>;
  reportOpponentInMatchRoom: (fixtureId: string, reason: string) => Promise<void>;
  submitMatchScoreboard: (
    fixtureId: string,
    scoreboardImageBase64: string
  ) => Promise<{
    aiVerificationStatus: string;
    notes: string;
    extractedScoreOne: number;
    extractedScoreTwo: number;
    extractedClubOne: string;
    extractedClubTwo: string;
    confidence: number;
  }>;
  confirmMatchSubmission: (submissionId: string) => Promise<void>;
  disputeMatchSubmission: (submissionId: string, reason: string) => Promise<void>;
  approveMatchSubmission: (submissionId: string) => Promise<void>;
  rejectMatchSubmission: (submissionId: string, reason: string) => Promise<void>;
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

function sanitizeText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function makeClubSlug(clubName: string): string {
  return clubName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 60);
}

function sanitizeScorers(scorers: GoalScorerEntry[]): GoalScorerEntry[] {
  return scorers
    .filter((s) => s.playerName.trim().length > 0 && s.goals >= 1 && s.slotNumber >= 1 && s.slotNumber <= 32)
    .slice(0, 20)
    .map((s) => ({
      playerName: sanitizeText(s.playerName, 60),
      slotNumber: Math.trunc(s.slotNumber),
      goals: Math.min(30, Math.max(1, Math.trunc(s.goals))),
    }));
}

function toTimestampMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  return 0;
}

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [adminSessionRole, setAdminSessionRole] = useState<'head_admin' | 'co_admin' | null>(null);
  const [adminSessionExpiresAt, setAdminSessionExpiresAt] = useState<number>(0);
  const [adminIdleRemainingSec, setAdminIdleRemainingSec] = useState<number>(0);
  const [adminSessionMfaVerified, setAdminSessionMfaVerified] = useState<boolean>(false);
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(null);
  const [enrolledMfaFactors, setEnrolledMfaFactors] = useState<MultiFactorInfo[]>([]);
  const [pendingTotpSecret, setPendingTotpSecret] = useState<TotpSecret | null>(null);
  const [pendingTotpSetup, setPendingTotpSetup] = useState<{
    secretKey: string;
    otpauthUrl: string;
  } | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [phoneOtpPendingPhone, setPhoneOtpPendingPhone] = useState<string | null>(null);

  const adminSessionTokenRef = useRef<string | null>(null);
  const lastActivityRefreshRef = useRef<number>(0);
  const expiringInProgressRef = useRef<boolean>(false);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostIdRef = useRef<string | null>(null);
  const otpSendInFlightRef = useRef<boolean>(false);
  const recaptchaGenerationRef = useRef<number>(0);
  const legacyCleanupAttemptedRef = useRef<boolean>(false);

  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);
  const [hasLegacySeededCloudData, setHasLegacySeededCloudData] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveOperationStatus>({
    state: 'idle',
    label: '',
    updatedAt: 0,
    canRetry: false,
  });

  const lastRetryOpRef = useRef<(() => Promise<void>) | null>(null);
  const inFlightOpsRef = useRef<Set<string>>(new Set());
  const savedTimerRef = useRef<number | null>(null);

  const [settings, setSettings] = useState<TournamentSettings>(DEFAULT_TOURNAMENT_SETTINGS);
  const [slots, setSlots] = useState<ParticipantSlot[]>(() => buildInitialSlots());
  const [fixtures, setFixtures] = useState<GroupFixture[]>(() => buildInitialFixtures());
  const [knockoutMatches, setKnockoutMatches] = useState<KnockoutMatch[]>(() => buildInitialKnockoutMatches());
  const [registrations, setRegistrations] = useState<RegistrationRequest[]>([]);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [announcements, setAnnouncements] = useState<TournamentAnnouncement[]>([]);
  const [disciplinaryRecords, setDisciplinaryRecords] = useState<DisciplinaryRecord[]>([]);
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [teams, setTeams] = useState<VerifiedTeam[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [matchRooms, setMatchRooms] = useState<MatchRoom[]>([]);
  const [matchSubmissions, setMatchSubmissions] = useState<MatchSubmission[]>([]);
  const [publicNotifications, setPublicNotifications] = useState<TournamentNotification[]>([]);
  const [privateNotifications, setPrivateNotifications] = useState<TournamentNotification[]>([]);
  const [firebaseStorageStatus, setFirebaseStorageStatus] = useState<
    'idle' | 'connected' | 'vault_fallback'
  >('idle');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearSaveStatus = useCallback(() => {
    if (savedTimerRef.current) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setSaveStatus({ state: 'idle', label: '', updatedAt: 0, canRetry: false });
  }, []);

  const runConfirmedWrite = useCallback(
    async <T,>(opKey: string, actionLabel: string, op: () => Promise<T>): Promise<T | undefined> => {
      if (inFlightOpsRef.current.has(opKey)) {
        pushToast('info', `${actionLabel} is already saving...`);
        return undefined;
      }
      const invoke = async (): Promise<T | undefined> => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const offlineMsg = 'You are offline. Reconnect to save changes to Firestore.';
          lastRetryOpRef.current = async () => {
            await invoke();
          };
          setSaveStatus({
            state: 'error',
            label: 'Failed to save.',
            detail: offlineMsg,
            updatedAt: Date.now(),
            canRetry: true,
          });
          throw new Error(offlineMsg);
        }

        if (savedTimerRef.current) {
          window.clearTimeout(savedTimerRef.current);
          savedTimerRef.current = null;
        }
        inFlightOpsRef.current.add(opKey);
        setIsMutating(true);
        setSaveStatus({
          state: 'saving',
          label: 'Saving...',
          detail: actionLabel,
          updatedAt: Date.now(),
          canRetry: false,
        });

        try {
          const result = await op();
          const now = Date.now();
          lastRetryOpRef.current = null;
          setLastSyncedAt(now);
          setConnectionStatus((prev) => (prev === 'offline' ? 'offline' : 'live'));
          setSaveStatus({
            state: 'saved',
            label: 'Saved successfully.',
            detail: actionLabel,
            updatedAt: now,
            canRetry: false,
          });
          savedTimerRef.current = window.setTimeout(() => {
            setSaveStatus((cur) =>
              cur.state === 'saved' && cur.updatedAt === now
                ? { state: 'idle', label: '', updatedAt: 0, canRetry: false }
                : cur
            );
          }, 4500);
          return result;
        } catch (error) {
          const detail = error instanceof Error ? error.message : 'Unable to save to Firestore.';
          lastRetryOpRef.current = async () => {
            await invoke().catch(() => {});
          };
          setSaveStatus({
            state: 'error',
            label: 'Failed to save.',
            detail,
            updatedAt: Date.now(),
            canRetry: true,
          });
          throw error;
        } finally {
          inFlightOpsRef.current.delete(opKey);
          setIsMutating(false);
        }
      };

      return invoke();
    },
    [pushToast]
  );

  const retryLastSave = useCallback(async () => {
    const retryFn = lastRetryOpRef.current;
    if (!retryFn) return;
    await retryFn();
  }, []);

  const reconnectNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setConnectionStatus('offline');
      pushToast('error', 'Device is still offline. Check your internet connection.');
      return;
    }
    setConnectionStatus('syncing');
    try {
      const snap = await getDocFromServer(doc(db, 'tournaments', TOURNAMENT_ID));
      if (snap.exists()) {
        const data = snap.data() as TournamentSettings;
        setSettings({
          ...DEFAULT_TOURNAMENT_SETTINGS,
          ...data,
        });
        setCloudSeeded(true);
      }
      setCloudLoaded(true);
      setLastSyncedAt(Date.now());
      setConnectionStatus('live');
    } catch {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionStatus('offline');
      } else {
        setConnectionStatus('offline');
        pushToast('error', 'Unable to reach Firebase server. Retrying when connection stabilizes.');
      }
    }
  }, [pushToast]);

  const clearAdminSessionState = useCallback(() => {
    adminSessionTokenRef.current = null;
    setAdminSessionToken(null);
    setAdminSessionRole(null);
    setAdminSessionExpiresAt(0);
    setAdminIdleRemainingSec(0);
    setAdminSessionMfaVerified(false);
  }, []);

  const establishServerAdminSession = useCallback(
    async (firebaseUser: User): Promise<boolean> => {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/admin/session', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });
        const data = (await res.json().catch(() => ({}))) as {
          adminSessionToken?: string;
          role?: 'head_admin' | 'co_admin';
          expiresAt?: number;
          idleTimeoutMs?: number;
          mfaVerified?: boolean;
          error?: string;
        };
        if (!res.ok || !data.adminSessionToken) {
          clearAdminSessionState();
          return false;
        }
        adminSessionTokenRef.current = data.adminSessionToken;
        setAdminSessionToken(data.adminSessionToken);
        setAdminSessionRole(data.role || null);
        const expiresAt = data.expiresAt || Date.now() + (data.idleTimeoutMs || 15 * 60 * 1000);
        setAdminSessionExpiresAt(expiresAt);
        setAdminIdleRemainingSec(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
        setAdminSessionMfaVerified(Boolean(data.mfaVerified));
        lastActivityRefreshRef.current = Date.now();
        return true;
      } catch {
        clearAdminSessionState();
        return false;
      }
    },
    [clearAdminSessionState]
  );

  const isBootstrappedAdmin = Boolean(
    user && user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified
  );
  const adminSessionActive = Boolean(isAdmin && adminSessionToken && adminSessionExpiresAt > 0);
  const playerVerificationReady = Boolean(
    user && (user.emailVerified || (typeof user.phoneNumber === 'string' && user.phoneNumber.length >= 10))
  );

  // Sync user account doc & unique phoneClaim on sign-in
  const ensureUserProfile = useCallback(
    async (
      u: User,
      overrides?: {
        fullName?: string;
        optionalEmail?: string;
        authMethod?: UserAccount['authMethod'];
      }
    ) => {
      const userPath = `users/${u.uid}`;
      const verifiedPhone = sanitizeText(u.phoneNumber || '', 24);
      const emailVal = sanitizeText(u.email || overrides?.optionalEmail || '', 120);
      const rawName = sanitizeText(
        overrides?.fullName ||
          u.displayName ||
          (u.email ? u.email.split('@')[0] : '') ||
          'DLS Player',
        80
      );
      const safeFullName = rawName.length >= 2 ? rawName : 'DLS Player';
      const inferredMethod: UserAccount['authMethod'] =
        overrides?.authMethod ||
        (verifiedPhone && emailVal
          ? 'phone_email'
          : verifiedPhone
          ? 'phone'
          : u.providerData?.some((p) => p.providerId === 'google.com')
          ? 'google'
          : 'email');

      try {
        const snap = await getDoc(doc(db, userPath));
        if (!snap.exists()) {
          await setDoc(doc(db, userPath), {
            ownerUid: u.uid,
            fullName: safeFullName,
            email: emailVal,
            ...(verifiedPhone ? { phoneNumber: verifiedPhone, phoneVerified: true } : {}),
            authMethod: inferredMethod,
            accountStatus: 'active',
            assignedSlotNumber: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existing = snap.data() as UserAccount;
          const updates: Record<string, unknown> = {};
          if (overrides?.fullName && safeFullName !== existing.fullName) {
            updates.fullName = safeFullName;
          }
          if (emailVal && emailVal !== existing.email) {
            updates.email = emailVal;
          }
          if (verifiedPhone && (!existing.phoneNumber || existing.phoneNumber !== verifiedPhone || !existing.phoneVerified)) {
            updates.phoneNumber = verifiedPhone;
            updates.phoneVerified = true;
          }
          if (overrides?.authMethod && overrides.authMethod !== existing.authMethod) {
            updates.authMethod = overrides.authMethod;
          }
          if (Object.keys(updates).length > 0) {
            updates.updatedAt = serverTimestamp();
            await updateDoc(doc(db, userPath), updates);
          }
        }

        // Enforce 1-to-1 verified phone ownership claim
        if (verifiedPhone) {
          const claimKey = phoneToClaimKey(verifiedPhone);
          if (claimKey.length >= 10) {
            const claimRef = doc(db, 'phoneClaims', claimKey);
            try {
              const claimSnap = await getDoc(claimRef);
              if (!claimSnap.exists()) {
                await setDoc(claimRef, {
                  ownerUid: u.uid,
                  phoneNumber: verifiedPhone,
                  createdAt: serverTimestamp(),
                });
              }
            } catch {
              // Claim belongs to another UID or creation was blocked cleanly by Firestore rules
            }
          }
        }
      } catch (error) {
        console.error('Unable to sync user profile:', error);
      }
    },
    []
  );

  // 1. Auth State & Server-Controlled Admin Role Resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        clearAdminSessionState();
        setEnrolledMfaFactors([]);
        setPendingTotpSecret(null);
        setPendingTotpSetup(null);
        setUserAccount(null);
        setAuthReady(true);
        return;
      }

      void ensureUserProfile(nextUser);
      try {
        setEnrolledMfaFactors(multiFactor(nextUser).enrolledFactors || []);
      } catch {
        setEnrolledMfaFactors([]);
      }

      if (!nextUser.emailVerified) {
        setIsAdmin(false);
        clearAdminSessionState();
        setAuthReady(true);
        return;
      }

      // Establish server-verified admin session first (server validates head admin & co-admin registry)
      const serverSessionOk = await establishServerAdminSession(nextUser);
      if (serverSessionOk) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      // Fallback Firestore check only for bootstrapped or Firestore-listed admins if session check failed cleanly
      if (nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        const hasFirestoreAdmin = adminDoc.exists();
        setIsAdmin(hasFirestoreAdmin && serverSessionOk);
      } catch (error) {
        console.error('Admin check failed:', error);
        setIsAdmin(false);
        clearAdminSessionState();
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ensureUserProfile, establishServerAdminSession, clearAdminSessionState]);

  // 2. Public Tournament Data Listeners (visibility == 'public')
  useEffect(() => {
    const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
    const unsubTournament = onSnapshot(
      tournamentRef,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as TournamentSettings;
          setSettings({
            ...DEFAULT_TOURNAMENT_SETTINGS,
            ...data,
          });
          setCloudSeeded(true);
        } else {
          setSettings(DEFAULT_TOURNAMENT_SETTINGS);
          setCloudSeeded(false);
        }
        setCloudLoaded(true);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionStatus('offline');
        } else if (!snap.metadata.fromCache) {
          setConnectionStatus('live');
          setLastSyncedAt(Date.now());
        } else {
          setConnectionStatus((prev) => (prev === 'connecting' ? 'syncing' : prev));
        }
      },
      (error) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionStatus('offline');
        }
        handleFirestoreError(error, OperationType.GET, `tournaments/${TOURNAMENT_ID}`);
      }
    );

    const slotsQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'slots'),
      where('visibility', '==', 'public'),
      limit(32)
    );
    const unsubSlots = onSnapshot(
      slotsQuery,
      (snap) => {
        if (!snap.empty) {
          const anyLegacySeeded = snap.docs.some((d) => Boolean(d.data().isSeeded));
          setHasLegacySeededCloudData(anyLegacySeeded);
          const loaded = snap.docs
            .map((d) => {
              const raw = d.data() as Omit<ParticipantSlot, 'id'>;
              if (raw.isSeeded || raw.status === 'vacant') {
                return {
                  id: d.id,
                  ...raw,
                  playerName: 'OPEN SPACE',
                  clubName: '',
                  ownerUid: '',
                  teamRating: 0,
                  verified: false,
                  status: 'vacant' as const,
                  isSeeded: false,
                };
              }
              return { id: d.id, ...raw };
            })
            .sort((a, b) => a.slotNumber - b.slotNumber);
          setSlots(loaded);
        } else {
          setHasLegacySeededCloudData(false);
          setSlots(buildInitialSlots());
        }
        if (!snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
          setConnectionStatus('live');
          setLastSyncedAt(Date.now());
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/slots`);
      }
    );

    const fixturesQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'fixtures'),
      where('visibility', '==', 'public'),
      limit(80)
    );
    const unsubFixtures = onSnapshot(
      fixturesQuery,
      (snap) => {
        if (!snap.empty) {
          const loaded = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<GroupFixture, 'id'>) }))
            .sort((a, b) => a.matchNumber - b.matchNumber);
          setFixtures(loaded);
        } else {
          setFixtures(buildInitialFixtures());
        }
        if (!snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
          setLastSyncedAt(Date.now());
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/fixtures`);
      }
    );

    const knockoutQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'knockout'),
      where('visibility', '==', 'public'),
      limit(16)
    );
    const unsubKnockout = onSnapshot(
      knockoutQuery,
      (snap) => {
        if (!snap.empty) {
          const loaded = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<KnockoutMatch, 'id'>) }))
            .sort((a, b) => a.matchOrder - b.matchOrder);
          setKnockoutMatches(loaded);
        } else {
          setKnockoutMatches(buildInitialKnockoutMatches());
        }
        if (!snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
          setLastSyncedAt(Date.now());
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/knockout`);
      }
    );

    const activityQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'activity'),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const unsubActivity = onSnapshot(
      activityQuery,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityEvent, 'id'>) }))
          .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
        setActivity(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/activity`);
      }
    );

    const announcementsQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'announcements'),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const unsubAnnouncements = onSnapshot(
      announcementsQuery,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TournamentAnnouncement, 'id'>) }))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt);
          });
        setAnnouncements(loaded);
        if (!snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
          setLastSyncedAt(Date.now());
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/announcements`);
      }
    );

    const disciplinaryQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'disciplinaryRecords'),
      where('visibility', '==', 'public'),
      limit(60)
    );
    const unsubDisciplinary = onSnapshot(
      disciplinaryQuery,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DisciplinaryRecord, 'id'>) }))
          .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
        setDisciplinaryRecords(loaded);
        if (!snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) {
          setLastSyncedAt(Date.now());
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/disciplinaryRecords`);
      }
    );

    const teamsQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'teams'),
      where('visibility', '==', 'public'),
      limit(64)
    );
    const unsubTeams = onSnapshot(
      teamsQuery,
      (snap) => {
        const loaded = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VerifiedTeam, 'id'>),
        }));
        setTeams(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/teams`);
      }
    );

    const notifPublicQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'notifications'),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const unsubPublicNotifs = onSnapshot(
      notifPublicQuery,
      (snap) => {
        const loaded = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TournamentNotification, 'id'>),
        }));
        setPublicNotifications(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/notifications`);
      }
    );

    return () => {
      unsubTournament();
      unsubSlots();
      unsubFixtures();
      unsubKnockout();
      unsubActivity();
      unsubAnnouncements();
      unsubDisciplinary();
      unsubTeams();
      unsubPublicNotifs();
    };
  }, []);

  // Network connectivity listener & auto-resync
  useEffect(() => {
    const handleOffline = () => {
      setConnectionStatus('offline');
    };
    const handleOnline = () => {
      void reconnectNow();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setConnectionStatus('offline');
    }
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [reconnectNow]);

  // 3. Auth-gated Private Listeners (User Account, Registrations, Match Rooms, Submissions, Admins, Audit Logs)
  useEffect(() => {
    if (!authReady || !user) {
      setUserAccount(null);
      setRegistrations([]);
      setAdmins([]);
      setMatchRooms([]);
      setMatchSubmissions([]);
      setAuditLogs([]);
      setUsersList([]);
      return;
    }

    const unsubMe = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setUserAccount(snap.data() as UserAccount);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }
    );

    const regRef = collection(db, 'tournaments', TOURNAMENT_ID, 'registrations');
    const regQuery = isAdmin
      ? query(regRef, limit(100))
      : query(regRef, where('submittedByUid', '==', user.uid), limit(25));

    const unsubReg = onSnapshot(
      regQuery,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RegistrationRequest, 'id'>) }))
          .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
        setRegistrations(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/registrations`);
      }
    );

    // Match Rooms (Admin sees all; participant sees rooms where they are P1 or P2)
    let unsubRoomsAll: (() => void) | undefined;
    let unsubRoomsP1: (() => void) | undefined;
    let unsubRoomsP2: (() => void) | undefined;

    const roomsRef = collection(db, 'tournaments', TOURNAMENT_ID, 'matchRooms');
    if (isAdmin) {
      unsubRoomsAll = onSnapshot(
        query(roomsRef, limit(80)),
        (snap) => {
          setMatchRooms(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRoom, 'id'>) }))
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchRooms`);
        }
      );
    } else {
      let p1Docs: MatchRoom[] = [];
      let p2Docs: MatchRoom[] = [];
      const mergeRooms = () => {
        const merged = new Map<string, MatchRoom>();
        [...p1Docs, ...p2Docs].forEach((r) => merged.set(r.id, r));
        setMatchRooms(Array.from(merged.values()));
      };
      unsubRoomsP1 = onSnapshot(
        query(roomsRef, where('participantOneUid', '==', user.uid), limit(25)),
        (snap) => {
          p1Docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRoom, 'id'>) }));
          mergeRooms();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchRooms`);
        }
      );
      unsubRoomsP2 = onSnapshot(
        query(roomsRef, where('participantTwoUid', '==', user.uid), limit(25)),
        (snap) => {
          p2Docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRoom, 'id'>) }));
          mergeRooms();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchRooms`);
        }
      );
    }

    // Match Submissions (Admin sees all; player sees submissions they sent OR received as opponent)
    let unsubSubsAll: (() => void) | undefined;
    let unsubSubsSent: (() => void) | undefined;
    let unsubSubsRecv: (() => void) | undefined;

    const subsRef = collection(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions');
    if (isAdmin) {
      unsubSubsAll = onSnapshot(
        query(subsRef, limit(100)),
        (snap) => {
          const loaded = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchSubmission, 'id'>) }))
            .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
          setMatchSubmissions(loaded);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchSubmissions`);
        }
      );
    } else {
      let sentDocs: MatchSubmission[] = [];
      let recvDocs: MatchSubmission[] = [];
      const mergeSubs = () => {
        const map = new Map<string, MatchSubmission>();
        [...sentDocs, ...recvDocs].forEach((s) => map.set(s.id, s));
        const sorted = Array.from(map.values()).sort(
          (a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt)
        );
        setMatchSubmissions(sorted);
      };
      unsubSubsSent = onSnapshot(
        query(subsRef, where('submittedByUid', '==', user.uid), limit(30)),
        (snap) => {
          sentDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchSubmission, 'id'>) }));
          mergeSubs();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchSubmissions`);
        }
      );
      unsubSubsRecv = onSnapshot(
        query(subsRef, where('opponentUid', '==', user.uid), limit(30)),
        (snap) => {
          recvDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchSubmission, 'id'>) }));
          mergeSubs();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/matchSubmissions`);
        }
      );
    }

    const notifRef = collection(db, 'tournaments', TOURNAMENT_ID, 'notifications');
    const unsubPrivateNotifs = onSnapshot(
      isAdmin ? query(notifRef, limit(60)) : query(notifRef, where('recipientUid', '==', user.uid), limit(30)),
      (snap) => {
        setPrivateNotifications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TournamentNotification, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/notifications`);
      }
    );

    let unsubAdmins: (() => void) | undefined;
    let unsubAudit: (() => void) | undefined;
    let unsubUsers: (() => void) | undefined;
    if (isAdmin) {
      unsubAdmins = onSnapshot(
        query(collection(db, 'admins'), limit(30)),
        (snap) => {
          setAdmins(
            snap.docs.map((d) => ({
              uid: d.id,
              ...(d.data() as Omit<AdminUserRecord, 'uid'>),
            }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'admins')
      );
      unsubAudit = onSnapshot(
        query(collection(db, 'tournaments', TOURNAMENT_ID, 'auditLogs'), limit(60)),
        (snap) => {
          const loaded = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) }))
            .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
          setAuditLogs(loaded);
        },
        (error) =>
          handleFirestoreError(error, OperationType.LIST, `tournaments/${TOURNAMENT_ID}/auditLogs`)
      );
      unsubUsers = onSnapshot(
        query(collection(db, 'users'), limit(100)),
        (snap) => {
          setUsersList(snap.docs.map((d) => d.data() as UserAccount));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'users')
      );
    } else {
      setAdmins([]);
      setAuditLogs([]);
      setUsersList([]);
    }

    return () => {
      unsubMe();
      unsubReg();
      unsubPrivateNotifs();
      if (unsubSubsAll) unsubSubsAll();
      if (unsubSubsSent) unsubSubsSent();
      if (unsubSubsRecv) unsubSubsRecv();
      if (unsubRoomsAll) unsubRoomsAll();
      if (unsubRoomsP1) unsubRoomsP1();
      if (unsubRoomsP2) unsubRoomsP2();
      if (unsubAdmins) unsubAdmins();
      if (unsubAudit) unsubAudit();
      if (unsubUsers) unsubUsers();
    };
  }, [authReady, user, isAdmin]);

  const myTeam = useMemo(() => {
    if (!user) return null;
    return teams.find((t) => t.ownerUid === user.uid) || null;
  }, [teams, user]);

  const actorLabel = useMemo(() => {
    if (!user) return 'Guest';
    return sanitizeText(
      userAccount?.fullName ||
        user.displayName ||
        user.email ||
        (user.phoneNumber ? maskPhoneForDisplay(user.phoneNumber) : 'Player'),
      80
    );
  }, [user, userAccount]);

  const writeAuditLog = useCallback(
    async (category: AuditLogEntry['category'], action: string, details: string) => {
      if (!user) return;
      const logId = `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const logPath = `tournaments/${TOURNAMENT_ID}/auditLogs/${logId}`;
      try {
        await setDoc(doc(db, logPath), {
          category,
          action: sanitizeText(action, 100),
          details: sanitizeText(details, 300),
          actorUid: user.uid,
          actorEmail: sanitizeText(
            user.email || (user.phoneNumber ? maskPhoneForDisplay(user.phoneNumber) : user.uid),
            120
          ),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        console.error('Audit log write skipped:', error);
      }
    },
    [user]
  );

  // Automatic Inactive Administrator Session Expiry (15 minutes)
  useEffect(() => {
    if (!user || !isAdmin || !adminSessionToken || adminSessionExpiresAt <= 0) {
      setAdminIdleRemainingSec(0);
      return;
    }

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityRefreshRef.current < 30_000) return;
      lastActivityRefreshRef.current = now;
      const activeTok = adminSessionTokenRef.current;
      if (!activeTok) return;
      void user
        .getIdToken()
        .then((idToken) =>
          fetch('/api/admin/session/refresh', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Admin-Session': activeTok,
            },
          })
        )
        .then(async (res) => {
          if (res.ok) {
            const payload = (await res.json().catch(() => ({}))) as { expiresAt?: number };
            if (payload.expiresAt) {
              setAdminSessionExpiresAt(payload.expiresAt);
            }
          } else if (res.status === 401 && !expiringInProgressRef.current) {
            expiringInProgressRef.current = true;
            clearAdminSessionState();
            await firebaseSignOut(auth);
            pushToast('info', 'Administrator session expired due to inactivity. Please sign in again.');
            expiringInProgressRef.current = false;
          }
        })
        .catch(() => {});
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'keydown',
      'pointerdown',
      'scroll',
      'touchstart',
    ];
    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));

    const ticker = window.setInterval(async () => {
      const remainingMs = adminSessionExpiresAt - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setAdminIdleRemainingSec(remainingSec);

      if (remainingMs <= 0 && !expiringInProgressRef.current) {
        expiringInProgressRef.current = true;
        const activeTok = adminSessionTokenRef.current;
        try {
          await writeAuditLog(
            'security',
            'Admin Session Timeout',
            `Administrator session automatically expired after inactivity for ${user.email || user.uid}.`
          );
          const idToken = await user.getIdToken().catch(() => null);
          if (idToken && activeTok) {
            await fetch('/api/admin/session/logout', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${idToken}`,
                'X-Admin-Session': activeTok,
              },
            }).catch(() => {});
          }
        } finally {
          clearAdminSessionState();
          await firebaseSignOut(auth);
          pushToast('info', 'Administrator session expired due to inactivity. Please sign in again.');
          expiringInProgressRef.current = false;
        }
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      window.clearInterval(ticker);
    };
  }, [
    user,
    isAdmin,
    adminSessionToken,
    adminSessionExpiresAt,
    clearAdminSessionState,
    writeAuditLog,
    pushToast,
  ]);

  // Auth Methods (including Firebase 2FA MFA Challenge & Enrollment)
  const handleMfaErrorIfNeeded = useCallback(
    (error: unknown): boolean => {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'auth/multi-factor-auth-required') {
        const resolver = getMultiFactorResolver(auth, error as MultiFactorError);
        setMfaResolver(resolver);
        pushToast('info', 'Two-factor verification code required to finish sign-in.');
        return true;
      }
      return false;
    },
    [pushToast]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('success', 'Signed in successfully.');
    } catch (error) {
      if (handleMfaErrorIfNeeded(error)) return;
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled.';
      pushToast('error', msg);
    }
  }, [handleMfaErrorIfNeeded, pushToast]);

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string) => {
      if (!isStrongPassword(password)) {
        pushToast(
          'error',
          'Use a strong password: 8+ characters with uppercase, lowercase, number, and symbol.'
        );
        return;
      }
      setIsMutating(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: sanitizeText(fullName, 80) });
        await ensureUserProfile(cred.user);
        try {
          await sendEmailVerification(cred.user);
          pushToast('success', 'Account created! Verification email sent — check your inbox.');
        } catch {
          pushToast('info', 'Account created. Verify your email address to unlock team actions.');
        }
      } catch (error) {
        const raw = error instanceof Error ? error.message : 'Registration failed.';
        if (raw.includes('auth/operation-not-allowed')) {
          pushToast(
            'error',
            'Email/Password sign-in must be enabled in Firebase Console (Authentication > Sign-in method). You can also use Google Sign-In.'
          );
        } else {
          pushToast('error', raw);
        }
      } finally {
        setIsMutating(false);
      }
    },
    [ensureUserProfile, pushToast]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setIsMutating(true);
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        pushToast('success', 'Signed in with email and password.');
      } catch (error) {
        if (handleMfaErrorIfNeeded(error)) return;
        const raw = error instanceof Error ? error.message : 'Sign-in failed.';
        if (raw.includes('auth/operation-not-allowed')) {
          pushToast(
            'error',
            'Email/Password login is not enabled in Firebase Console yet. Use Google Sign-In or enable Email/Password in Firebase Console.'
          );
        } else {
          pushToast('error', raw);
        }
      } finally {
        setIsMutating(false);
      }
    },
    [handleMfaErrorIfNeeded, pushToast]
  );

  const translatePhoneAuthError = useCallback((error: unknown): string => {
    const code = (error as { code?: string } | null)?.code || '';
    const msg = error instanceof Error ? error.message : 'Phone authentication error.';
    const lower = msg.toLowerCase();
    const activeHost =
      typeof window !== 'undefined' ? window.location.hostname : 'this domain';

    if (code === 'auth/operation-not-allowed') {
      return 'Phone Authentication is not enabled in Firebase Console yet (Authentication > Sign-in method > Phone).';
    }
    if (code === 'auth/billing-not-enabled' || code === 'auth/quota-exceeded') {
      return 'SMS delivery requires Firebase Blaze SMS quota or a configured Test Phone Number in Firebase Console.';
    }
    if (
      code === 'auth/unauthorized-domain' ||
      code === 'auth/app-not-authorized' ||
      code === 'auth/missing-client-identifier'
    ) {
      return `Domain "${activeHost}" is not authorized for Firebase Phone Auth. Add it under Firebase Console > Authentication > Settings > Authorized domains.`;
    }
    if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
      return `reCAPTCHA security check failed on "${activeHost}". Verify Authorized domains in Firebase Console and try again.`;
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while contacting Google SMS verification. Check your internet connection and retry.';
    }
    if (code === 'auth/invalid-phone-number' || code === 'auth/missing-phone-number') {
      return 'Enter a valid Ugandan phone number in +256 format (e.g. +256771234567).';
    }
    if (code === 'auth/invalid-verification-code') {
      return 'Invalid 6-digit SMS verification code. Double-check the SMS and try again.';
    }
    if (code === 'auth/code-expired' || code === 'auth/session-expired') {
      return 'SMS code expired. Tap "Resend Code" to receive a new verification code.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many verification attempts. Wait a moment before requesting another SMS code.';
    }
    if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
      return 'This email or phone number is already linked to another player account.';
    }
    if (code === 'auth/requires-recent-login') {
      return 'Session expired for password update. Verify a fresh SMS code to continue.';
    }
    if (code === 'auth/internal-error') {
      return 'Firebase SMS service encountered a temporary error. Please wait a moment and try again.';
    }
    if (lower.includes('already been rendered')) {
      return 'Security verification widget was reset cleanly. Please tap Send SMS Code again.';
    }
    return msg;
  }, []);

  const disposeRecaptchaVerifier = useCallback((explicitHostId?: string) => {
    const activeVerifier = recaptchaVerifierRef.current;
    recaptchaVerifierRef.current = null;
    if (activeVerifier) {
      try {
        activeVerifier.clear();
      } catch {
        // Ignore cleanup errors if already destroyed or unmounted
      }
    }

    const hostId = explicitHostId || recaptchaHostIdRef.current;
    if (typeof document !== 'undefined' && hostId) {
      const hostEl = document.getElementById(hostId);
      if (hostEl) {
        hostEl.replaceChildren();
      }
    }
  }, []);

  const resetPhoneOtpFlow = useCallback(
    (explicitHostId?: string) => {
      recaptchaGenerationRef.current += 1;
      otpSendInFlightRef.current = false;
      disposeRecaptchaVerifier(explicitHostId);
      if (!explicitHostId || explicitHostId === recaptchaHostIdRef.current) {
        recaptchaHostIdRef.current = null;
      }
      phoneConfirmationRef.current = null;
      setPhoneOtpPendingPhone(null);
      setIsMutating(false);
    },
    [disposeRecaptchaVerifier]
  );

  const sendPhoneOtp = useCallback(
    async (
      rawPhone: string,
      recaptchaContainerId: string
    ): Promise<{ ok: boolean; normalizedPhone?: string; error?: string }> => {
      const parsed = normalizeUgandanPhone(rawPhone);
      if (!parsed.valid) {
        const errMsg = parsed.error || 'Enter a valid Ugandan phone number (+256...).';
        pushToast('error', errMsg);
        return { ok: false, error: errMsg };
      }

      if (otpSendInFlightRef.current) {
        const busyMsg = 'An SMS verification request is already in progress. Please wait a moment.';
        return { ok: false, error: busyMsg };
      }

      otpSendInFlightRef.current = true;
      const opGen = ++recaptchaGenerationRef.current;
      setIsMutating(true);

      let pollTimer: number | null = null;

      try {
        // Dispose any previous verifier and clear its DOM slot before rendering a fresh ephemeral child slot
        disposeRecaptchaVerifier(recaptchaContainerId);
        recaptchaHostIdRef.current = recaptchaContainerId;

        const hostEl =
          typeof document !== 'undefined' ? document.getElementById(recaptchaContainerId) : null;
        if (!hostEl || !hostEl.isConnected) {
          throw new Error('Security check container is not ready. Please try again.');
        }

        const widgetEl = document.createElement('div');
        widgetEl.setAttribute('data-recaptcha-op', String(opGen));
        hostEl.appendChild(widgetEl);

        let rejectExternal: ((err: Error) => void) | null = null;
        const externalCancelPromise = new Promise<never>((_, reject) => {
          rejectExternal = reject;
        });

        const verifier = new RecaptchaVerifier(auth, widgetEl, {
          size: 'invisible',
          'expired-callback': () => {
            disposeRecaptchaVerifier(recaptchaContainerId);
          },
          'error-callback': () => {
            disposeRecaptchaVerifier(recaptchaContainerId);
            rejectExternal?.(new Error('Security verification failed. Please retry sending the SMS code.'));
          },
        });
        recaptchaVerifierRef.current = verifier;

        const widgetId = await verifier.render();
        if (opGen !== recaptchaGenerationRef.current) {
          disposeRecaptchaVerifier(recaptchaContainerId);
          return { ok: false, error: 'Verification request was cancelled.' };
        }

        // Detect if Google opened an interactive reCAPTCHA challenge (bframe) and the user dismissed it without solving
        let sawVisibleChallenge = false;
        let challengeHiddenAt = 0;
        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
          pollTimer = window.setInterval(() => {
            if (opGen !== recaptchaGenerationRef.current) {
              if (pollTimer !== null) window.clearInterval(pollTimer);
              pollTimer = null;
              rejectExternal?.(new Error('Verification request was cancelled.'));
              return;
            }
            const frames = Array.from(
              document.querySelectorAll('iframe[src*="recaptcha/api2/bframe"]')
            );
            const anyVisible = frames.some((frame) => {
              const rect = frame.getBoundingClientRect();
              if (rect.width <= 20 || rect.height <= 20 || rect.bottom <= 0) {
                return false;
              }
              let cur: Element | null = frame;
              while (cur && cur !== document.body) {
                const cs = window.getComputedStyle(cur);
                if (
                  cs.visibility === 'hidden' ||
                  cs.display === 'none' ||
                  parseFloat(cs.opacity || '1') <= 0.05
                ) {
                  return false;
                }
                cur = cur.parentElement;
              }
              return true;
            });

            if (anyVisible) {
              sawVisibleChallenge = true;
              challengeHiddenAt = 0;
            } else if (sawVisibleChallenge) {
              if (challengeHiddenAt === 0) {
                challengeHiddenAt = Date.now();
              } else if (Date.now() - challengeHiddenAt >= 650) {
                const grecaptchaObj = (
                  window as { grecaptcha?: { getResponse?: (id?: number) => string } }
                ).grecaptcha;
                const token = grecaptchaObj?.getResponse?.(widgetId) || '';
                if (!token) {
                  if (pollTimer !== null) window.clearInterval(pollTimer);
                  pollTimer = null;
                  rejectExternal?.(
                    new Error('Security check popup was closed before completion. Tap Send SMS Code to try again.')
                  );
                }
              }
            }
          }, 250);
        }

        const confirmation = await Promise.race([
          signInWithPhoneNumber(auth, parsed.e164, verifier),
          externalCancelPromise,
        ]);

        // If user switched tabs or cancelled while awaiting SMS / reCAPTCHA, discard cleanly
        if (opGen !== recaptchaGenerationRef.current) {
          disposeRecaptchaVerifier(recaptchaContainerId);
          return { ok: false, error: 'Verification request was cancelled.' };
        }

        phoneConfirmationRef.current = confirmation;
        setPhoneOtpPendingPhone(parsed.e164);
        pushToast('success', `SMS verification code sent to ${parsed.e164}.`);
        return { ok: true, normalizedPhone: parsed.e164 };
      } catch (error) {
        disposeRecaptchaVerifier(recaptchaContainerId);
        if (opGen !== recaptchaGenerationRef.current) {
          return { ok: false, error: 'Verification request was cancelled.' };
        }
        const friendly = translatePhoneAuthError(error);
        pushToast('error', friendly);
        return { ok: false, error: friendly };
      } finally {
        if (pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        if (opGen === recaptchaGenerationRef.current) {
          otpSendInFlightRef.current = false;
          setIsMutating(false);
        }
      }
    },
    [disposeRecaptchaVerifier, pushToast, translatePhoneAuthError]
  );

  const confirmPhoneOtpSignup = useCallback(
    async ({
      otpCode,
      fullName,
      optionalEmail,
      password,
    }: {
      otpCode: string;
      fullName: string;
      optionalEmail?: string;
      password?: string;
    }): Promise<{ ok: boolean; error?: string; message?: string }> => {
      if (!phoneConfirmationRef.current) {
        const err = 'Request an SMS verification code first.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanOtp = otpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanOtp)) {
        const err = 'Enter the 6-digit SMS verification code.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanName = sanitizeText(fullName, 80);
      if (cleanName.length < 2) {
        const err = 'Enter your full name (at least 2 characters).';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanEmail = sanitizeText(optionalEmail || '', 120);
      if (cleanEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password || !isStrongPassword(password))) {
        const err =
          'When adding an optional email, enter a valid email and strong password (8+ chars, A-Z, a-z, 0-9, symbol).';
        pushToast('error', err);
        return { ok: false, error: err };
      }

      setIsMutating(true);
      try {
        const cred = await phoneConfirmationRef.current.confirm(cleanOtp);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});

        if (cleanEmail && password && !cred.user.email) {
          try {
            const emailCred = EmailAuthProvider.credential(cleanEmail, password);
            await linkWithCredential(cred.user, emailCred);
            void sendEmailVerification(cred.user).catch(() => {});
          } catch (linkErr) {
            pushToast('info', `Phone verified! Optional email link skipped: ${translatePhoneAuthError(linkErr)}`);
          }
        }

        await ensureUserProfile(cred.user, {
          fullName: cleanName,
          optionalEmail: cleanEmail,
          authMethod: cleanEmail ? 'phone_email' : 'phone',
        });

        resetPhoneOtpFlow();
        const okMsg = `Account verified for ${cleanName}! Your permanent player ID is ready.`;
        pushToast('success', okMsg);
        return { ok: true, message: okMsg };
      } catch (error) {
        const err = translatePhoneAuthError(error);
        pushToast('error', err);
        return { ok: false, error: err };
      } finally {
        setIsMutating(false);
      }
    },
    [ensureUserProfile, pushToast, resetPhoneOtpFlow, translatePhoneAuthError]
  );

  const confirmPhoneOtpLogin = useCallback(
    async (otpCode: string): Promise<{ ok: boolean; error?: string; message?: string }> => {
      if (!phoneConfirmationRef.current) {
        const err = 'Send an SMS verification code first.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanOtp = otpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanOtp)) {
        const err = 'Enter the 6-digit SMS code sent to your phone.';
        pushToast('error', err);
        return { ok: false, error: err };
      }

      setIsMutating(true);
      try {
        const cred = await phoneConfirmationRef.current.confirm(cleanOtp);
        await ensureUserProfile(cred.user);
        resetPhoneOtpFlow();
        const okMsg = `Signed in as ${cred.user.displayName || maskPhoneForDisplay(cred.user.phoneNumber)}.`;
        pushToast('success', okMsg);
        return { ok: true, message: okMsg };
      } catch (error) {
        const err = translatePhoneAuthError(error);
        pushToast('error', err);
        return { ok: false, error: err };
      } finally {
        setIsMutating(false);
      }
    },
    [ensureUserProfile, pushToast, resetPhoneOtpFlow, translatePhoneAuthError]
  );

  const recoverAccountWithPhoneOtp = useCallback(
    async ({
      otpCode,
      optionalEmail,
      newPassword,
    }: {
      otpCode: string;
      optionalEmail?: string;
      newPassword?: string;
    }): Promise<{ ok: boolean; error?: string; message?: string }> => {
      if (!phoneConfirmationRef.current) {
        const err = 'Send an SMS recovery code to your Ugandan phone first.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanOtp = otpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanOtp)) {
        const err = 'Enter the 6-digit SMS recovery code.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      const cleanEmail = sanitizeText(optionalEmail || '', 120);
      if (newPassword && !isStrongPassword(newPassword)) {
        const err =
          'New password must be 8+ characters with uppercase, lowercase, number, and symbol.';
        pushToast('error', err);
        return { ok: false, error: err };
      }

      setIsMutating(true);
      try {
        const cred = await phoneConfirmationRef.current.confirm(cleanOtp);
        if (newPassword) {
          if (cred.user.email) {
            await updatePassword(cred.user, newPassword);
          } else if (cleanEmail) {
            const emailCred = EmailAuthProvider.credential(cleanEmail, newPassword);
            await linkWithCredential(cred.user, emailCred);
          }
        }
        await ensureUserProfile(cred.user, {
          optionalEmail: cleanEmail || undefined,
          authMethod: cleanEmail || cred.user.email ? 'phone_email' : 'phone',
        });
        resetPhoneOtpFlow();
        const okMsg = 'Account recovered and signed in!';
        pushToast('success', okMsg);
        return { ok: true, message: okMsg };
      } catch (error) {
        const err = translatePhoneAuthError(error);
        pushToast('error', err);
        return { ok: false, error: err };
      } finally {
        setIsMutating(false);
      }
    },
    [ensureUserProfile, pushToast, resetPhoneOtpFlow, translatePhoneAuthError]
  );

  const sendAccountPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string; message?: string }> => {
      const cleanEmail = sanitizeText(email, 120);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const err = 'Enter the email address linked to your account.';
        pushToast('error', err);
        return { ok: false, error: err };
      }
      setIsMutating(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        const okMsg = `Password reset link sent to ${cleanEmail}. Check your inbox.`;
        pushToast('success', okMsg);
        return { ok: true, message: okMsg };
      } catch (error) {
        const err = translatePhoneAuthError(error);
        pushToast('error', err);
        return { ok: false, error: err };
      } finally {
        setIsMutating(false);
      }
    },
    [pushToast, translatePhoneAuthError]
  );

  const verifySignedInUserIsAdmin = useCallback(
    async (signedInUser: User): Promise<boolean> => {
      if (!signedInUser.emailVerified) {
        await firebaseSignOut(auth);
        clearAdminSessionState();
        pushToast('error', 'Administrator email address is not verified.');
        return false;
      }
      const ok = await establishServerAdminSession(signedInUser);
      if (!ok) {
        pushToast('error', 'Access denied: this account is not an authorized tournament administrator.');
        return false;
      }
      setIsAdmin(true);
      await setDoc(
        doc(db, 'tournaments', TOURNAMENT_ID, 'auditLogs', `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
        {
          category: 'security',
          action: 'Admin Login Verified',
          details: `Administrator ${signedInUser.email || signedInUser.uid} opened a verified admin session.`,
          actorUid: signedInUser.uid,
          actorEmail: sanitizeText(signedInUser.email || signedInUser.uid, 120),
          createdAt: serverTimestamp(),
        }
      ).catch(() => {});
      pushToast('success', 'Administrator session unlocked.');
      return true;
    },
    [clearAdminSessionState, establishServerAdminSession, pushToast]
  );

  const signInAdminWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setIsMutating(true);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        return await verifySignedInUserIsAdmin(cred.user);
      } catch (error) {
        if (handleMfaErrorIfNeeded(error)) return false;
        const raw = error instanceof Error ? error.message : 'Administrator sign-in failed.';
        if (raw.includes('auth/operation-not-allowed')) {
          pushToast(
            'error',
            'Email/Password sign-in is not enabled in Firebase Authentication yet. Use Google Sign-In or enable Email/Password in Firebase Console.'
          );
        } else {
          pushToast('error', 'Invalid administrator credentials or unauthorized account.');
        }
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [verifySignedInUserIsAdmin, handleMfaErrorIfNeeded, pushToast]
  );

  const signInAdminWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsMutating(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await verifySignedInUserIsAdmin(cred.user);
    } catch (error) {
      if (handleMfaErrorIfNeeded(error)) return false;
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled.';
      pushToast('error', msg);
      return false;
    } finally {
      setIsMutating(false);
    }
  }, [verifySignedInUserIsAdmin, handleMfaErrorIfNeeded, pushToast]);

  const submitMfaChallenge = useCallback(
    async (code: string): Promise<boolean> => {
      if (!mfaResolver) {
        pushToast('error', 'No active two-factor challenge.');
        return false;
      }
      const totpHint = mfaResolver.hints.find(
        (h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID
      );
      if (!totpHint) {
        pushToast(
          'error',
          'Only Authenticator App (TOTP) 2FA codes are supported in this portal.'
        );
        return false;
      }
      const cleanCode = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanCode)) {
        pushToast('error', 'Enter a valid 6-digit authenticator code.');
        return false;
      }
      setIsMutating(true);
      try {
        const assertion = TotpMultiFactorGenerator.assertionForSignIn(totpHint.uid, cleanCode);
        const cred = await mfaResolver.resolveSignIn(assertion);
        setMfaResolver(null);
        return await verifySignedInUserIsAdmin(cred.user);
      } catch (error) {
        pushToast(
          'error',
          error instanceof Error ? error.message : 'Invalid 2FA verification code.'
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [mfaResolver, verifySignedInUserIsAdmin, pushToast]
  );

  const cancelMfaChallenge = useCallback(() => {
    setMfaResolver(null);
  }, []);

  const startTotpEnrollment = useCallback(async () => {
    if (!auth.currentUser) {
      pushToast('error', 'Sign in as administrator first.');
      return;
    }
    setIsMutating(true);
    try {
      const session = await multiFactor(auth.currentUser).getSession();
      const secret = await TotpMultiFactorGenerator.generateSecret(session);
      const otpauthUrl = secret.generateQrCodeUrl(
        auth.currentUser.email || 'admin',
        'DLS Tournament 2027'
      );
      setPendingTotpSecret(secret);
      setPendingTotpSetup({
        secretKey: secret.secretKey,
        otpauthUrl,
      });
      pushToast('info', 'Add the 2FA secret key to your authenticator app, then confirm with a 6-digit code.');
    } catch (error) {
      const code = (error as { code?: string } | null)?.code || '';
      if (code === 'auth/requires-recent-login') {
        pushToast('error', 'Please sign out and sign back in freshly before enrolling 2FA.');
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/unsupported-first-factor') {
        pushToast(
          'error',
          'TOTP Multi-Factor Authentication requires Identity Platform / TOTP MFA enabled in Firebase Console.'
        );
      } else {
        pushToast('error', error instanceof Error ? error.message : 'Unable to start 2FA enrollment.');
      }
    } finally {
      setIsMutating(false);
    }
  }, [pushToast]);

  const confirmTotpEnrollment = useCallback(
    async (code: string, label = 'DLS Admin Authenticator'): Promise<boolean> => {
      if (!auth.currentUser || !pendingTotpSecret) {
        pushToast('error', 'Generate a 2FA secret first.');
        return false;
      }
      const cleanCode = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanCode)) {
        pushToast('error', 'Enter the 6-digit code from your authenticator app.');
        return false;
      }
      setIsMutating(true);
      try {
        const assertion = TotpMultiFactorGenerator.assertionForEnrollment(pendingTotpSecret, cleanCode);
        await multiFactor(auth.currentUser).enroll(assertion, sanitizeText(label, 40) || 'DLS Admin 2FA');
        setEnrolledMfaFactors([...(multiFactor(auth.currentUser).enrolledFactors || [])]);
        setPendingTotpSecret(null);
        setPendingTotpSetup(null);
        await writeAuditLog(
          'security',
          'Enable Admin 2FA',
          `Enrolled TOTP Two-Factor Authentication for ${auth.currentUser.email || auth.currentUser.uid}.`
        );
        pushToast('success', 'Two-Factor Authentication (2FA) enabled for your administrator account!');
        return true;
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Invalid authenticator code.');
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [pendingTotpSecret, writeAuditLog, pushToast]
  );

  const cancelTotpEnrollment = useCallback(() => {
    setPendingTotpSecret(null);
    setPendingTotpSetup(null);
  }, []);

  const unenrollMfaFactor = useCallback(
    async (factorUid: string) => {
      if (!auth.currentUser) return;
      setIsMutating(true);
      try {
        await multiFactor(auth.currentUser).unenroll(factorUid);
        setEnrolledMfaFactors([...(multiFactor(auth.currentUser).enrolledFactors || [])]);
        await writeAuditLog(
          'security',
          'Disable Admin 2FA',
          `Removed 2FA factor ${factorUid} for ${auth.currentUser.email || auth.currentUser.uid}.`
        );
        pushToast('info', '2FA factor removed.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to remove 2FA factor.');
      } finally {
        setIsMutating(false);
      }
    },
    [writeAuditLog, pushToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast('success', 'Verification email resent. Check your inbox.');
    } catch (error) {
      pushToast('error', error instanceof Error ? error.message : 'Could not resend email.');
    }
  }, [pushToast]);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setUser({ ...refreshed } as User);
    if (refreshed.emailVerified) {
      const serverSessionOk = await establishServerAdminSession(refreshed);
      setIsAdmin(serverSessionOk);
      pushToast('success', 'Email verification confirmed.');
    } else {
      pushToast('info', 'Email not yet verified. Please click the link in your inbox.');
    }
  }, [establishServerAdminSession, pushToast]);

  const lockAdminSessionNow = useCallback(async () => {
    const activeTok = adminSessionTokenRef.current;
    if (user) {
      await writeAuditLog(
        'security',
        'Admin Session Locked',
        `Administrator ${user.email || user.uid} locked the Admin Control session.`
      );
      const idToken = await user.getIdToken().catch(() => null);
      if (idToken && activeTok) {
        await fetch('/api/admin/session/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Session': activeTok,
          },
        }).catch(() => {});
      }
    }
    clearAdminSessionState();
    await firebaseSignOut(auth);
    pushToast('info', 'Administrator session locked.');
  }, [user, writeAuditLog, clearAdminSessionState, pushToast]);

  const signOut = useCallback(async () => {
    const activeTok = adminSessionTokenRef.current;
    if (user && isAdmin) {
      await writeAuditLog(
        'security',
        'Admin Sign Out',
        `Administrator ${user.email || user.uid} signed out cleanly.`
      );
      const idToken = await user.getIdToken().catch(() => null);
      if (idToken && activeTok) {
        await fetch('/api/admin/session/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Session': activeTok,
          },
        }).catch(() => {});
      }
    }
    clearAdminSessionState();
    resetPhoneOtpFlow();
    await firebaseSignOut(auth);
    pushToast('info', 'Signed out of tournament session.');
  }, [user, isAdmin, writeAuditLog, clearAdminSessionState, resetPhoneOtpFlow, pushToast]);

  const commitBatchOpsInChunks = useCallback(
    async (ops: Array<(batch: WriteBatch) => void>) => {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const chunk = ops.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((apply) => apply(batch));
        await batch.commit();
      }
    },
    []
  );

  const seedInitialTournamentBatch = useCallback(
    async (forceOverwrite = false) => {
      const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
      if (!forceOverwrite) {
        const existingSnap = await getDoc(tournamentRef);
        if (existingSnap.exists()) return;
      }

      const ops: Array<(batch: WriteBatch) => void> = [];

      ops.push((batch) => {
        batch.set(tournamentRef, {
          ...DEFAULT_TOURNAMENT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
      });

      const initialSlots = buildInitialSlots();
      for (const slot of initialSlots) {
        ops.push((batch) => {
          batch.set(doc(db, 'tournaments', TOURNAMENT_ID, 'slots', slot.id), {
            slotNumber: slot.slotNumber,
            groupId: slot.groupId,
            groupOrder: slot.groupOrder,
            playerName: 'OPEN SPACE',
            clubName: '',
            ownerUid: '',
            teamRating: 0,
            verified: false,
            status: 'vacant',
            isSeeded: false,
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
        });
      }

      const initialFixtures = buildInitialFixtures();
      for (const fix of initialFixtures) {
        ops.push((batch) => {
          batch.set(doc(db, 'tournaments', TOURNAMENT_ID, 'fixtures', fix.id), {
            groupId: fix.groupId,
            matchNumber: fix.matchNumber,
            matchday: fix.matchday,
            homeSlotNumber: fix.homeSlotNumber,
            awaySlotNumber: fix.awaySlotNumber,
            homeScore: -1,
            awayScore: -1,
            scorers: [],
            status: 'scheduled',
            matchPhase: 'upcoming',
            scheduledDate: '',
            notes: '',
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
        });
      }

      const initialKO = buildInitialKnockoutMatches();
      for (const ko of initialKO) {
        ops.push((batch) => {
          batch.set(doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', ko.id), {
            round: ko.round,
            matchOrder: ko.matchOrder,
            label: ko.label,
            homeSeedLabel: ko.homeSeedLabel,
            awaySeedLabel: ko.awaySeedLabel,
            homeSlotNumber: 0,
            awaySlotNumber: 0,
            homeScore: -1,
            awayScore: -1,
            homePenalties: -1,
            awayPenalties: -1,
            winnerSlotNumber: 0,
            loserSlotNumber: 0,
            scorers: [],
            status: 'scheduled',
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
        });
      }

      if (forceOverwrite) {
        // Purge demo/previous tournament subcollections while preserving admins/*, phoneClaims/*, auditLogs/*, and user accounts
        const subcollectionsToClear = [
          'registrations',
          'teams',
          'clubClaims',
          'matchRooms',
          'matchSubmissions',
          'activity',
          'notifications',
          'announcements',
          'disciplinaryRecords',
        ];
        for (const subName of subcollectionsToClear) {
          const snap = await getDocs(
            query(collection(db, 'tournaments', TOURNAMENT_ID, subName), limit(250))
          ).catch(() => null);
          if (snap) {
            snap.docs.forEach((docSnap) => {
              ops.push((batch) => {
                batch.delete(docSnap.ref);
              });
            });
          }
        }

        // Reset assignedSlotNumber on existing user accounts without deleting accounts
        const usersSnap = await getDocs(query(collection(db, 'users'), limit(250))).catch(() => null);
        if (usersSnap) {
          usersSnap.docs.forEach((uDoc) => {
            const uData = uDoc.data() as Partial<UserAccount>;
            if ((uData.assignedSlotNumber || 0) > 0) {
              ops.push((batch) => {
                batch.update(uDoc.ref, {
                  assignedSlotNumber: 0,
                  updatedAt: serverTimestamp(),
                });
              });
            }
          });
        }
      }

      const actId = `act-${Date.now()}`;
      ops.push((batch) => {
        batch.set(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
          category: 'system',
          message: forceOverwrite
            ? 'Tournament opened cleanly with 32 OPEN SPACE slots across Groups A–H.'
            : 'Initialized DLS 2027 tournament database with 32 OPEN SPACE slots.',
          actorName: actorLabel,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      });

      await commitBatchOpsInChunks(ops);
      setHasLegacySeededCloudData(false);
      await writeAuditLog(
        'admin',
        forceOverwrite ? 'Reset Tournament to Open Slots' : 'Initialize Tournament',
        'Synced 8 groups with 32 OPEN SPACE slots, 48 fixtures, and 16 knockout brackets in Firestore.'
      );
    },
    [actorLabel, commitBatchOpsInChunks, writeAuditLog]
  );

  // Automatically clear legacy seeded slots from Firestore once an authorized Admin opens a session
  useEffect(() => {
    if (
      !isAdmin ||
      !adminSessionToken ||
      !cloudLoaded ||
      !hasLegacySeededCloudData ||
      legacyCleanupAttemptedRef.current
    ) {
      return;
    }
    legacyCleanupAttemptedRef.current = true;
    void seedInitialTournamentBatch(true).catch((err) => {
      console.warn('Automatic legacy slot cleanup skipped:', err);
      legacyCleanupAttemptedRef.current = false;
    });
  }, [isAdmin, adminSessionToken, cloudLoaded, hasLegacySeededCloudData, seedInitialTournamentBatch]);

  const requireAdmin = useCallback(() => {
    if (!user) {
      throw new Error('Please sign in through the Administrator Login page to modify tournament data.');
    }
    if (!isAdmin || !adminSessionTokenRef.current) {
      throw new Error('Active server-verified Administrator session is required for this action.');
    }
  }, [user, isAdmin]);

  const initializeTournamentInCloud = useCallback(async () => {
    setIsMutating(true);
    try {
      requireAdmin();
      await seedInitialTournamentBatch(false);
      pushToast('success', 'DLS 2027 tournament initialized in Firestore.');
    } catch (error) {
      if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, `tournaments/${TOURNAMENT_ID}`);
      }
      pushToast('error', error instanceof Error ? error.message : 'Initialization failed.');
    } finally {
      setIsMutating(false);
    }
  }, [requireAdmin, seedInitialTournamentBatch, pushToast]);

  const ensureInitializedThen = useCallback(async () => {
    requireAdmin();
    if (!cloudSeeded) {
      await seedInitialTournamentBatch(false);
    }
  }, [requireAdmin, cloudSeeded, seedInitialTournamentBatch]);

  const logActivity = useCallback(
    async (category: ActivityEvent['category'], message: string) => {
      const actId = `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      try {
        await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
          category,
          message: sanitizeText(message, 240),
          actorName: actorLabel,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `tournaments/${TOURNAMENT_ID}/activity/${actId}`);
      }
    },
    [actorLabel]
  );

  const notifications = useMemo(() => {
    const merged = new Map<string, TournamentNotification>();
    publicNotifications.forEach((n) => merged.set(n.id, n));
    privateNotifications.forEach((n) => merged.set(n.id, n));
    return Array.from(merged.values())
      .filter((n) => {
        if (n.visibility === 'public') return true;
        if (isAdmin && n.recipientUid === 'admin') return true;
        if (user && n.recipientUid === user.uid) return true;
        return isAdmin;
      })
      .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
  }, [publicNotifications, privateNotifications, isAdmin, user]);

  const unreadNotificationsCount = useMemo(() => {
    if (!user) return 0;
    return notifications.filter((n) => !(n.readByUids || []).includes(user.uid)).length;
  }, [notifications, user]);

  const emitNotification = useCallback(
    async (
      category: NotificationCategory,
      title: string,
      message: string,
      recipientUid = 'all',
      relatedFixtureId = '',
      visibility: 'public' | 'private' = 'public'
    ) => {
      if (!user) return;
      const notifId = `notif-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      try {
        await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'notifications', notifId), {
          category,
          title: sanitizeText(title, 100) || 'Tournament Update',
          message: sanitizeText(message, 260) || 'Check the latest DLS TOURNAMENT 2027 update.',
          recipientUid: sanitizeText(recipientUid, 128) || 'all',
          relatedFixtureId: sanitizeText(relatedFixtureId, 60),
          readByUids: [user.uid],
          actorName: actorLabel,
          visibility,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn('Notification emit skipped:', error);
      }
    },
    [user, actorLabel]
  );

  const sendTournamentNotification = useCallback(
    async (
      category: NotificationCategory,
      title: string,
      message: string,
      recipientUid = 'all',
      relatedFixtureId = '',
      visibility: 'public' | 'private' = 'public'
    ) => {
      setIsMutating(true);
      try {
        await ensureInitializedThen();
        await emitNotification(category, title, message, recipientUid, relatedFixtureId, visibility);
        pushToast('success', 'Notification sent.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to send notification.');
      } finally {
        setIsMutating(false);
      }
    },
    [ensureInitializedThen, emitNotification, pushToast]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'notifications', notifId), {
          readByUids: arrayUnion(user.uid),
        });
      } catch (error) {
        console.warn('Mark read skipped:', error);
      }
    },
    [user]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    const unread = notifications.filter((n) => !(n.readByUids || []).includes(user.uid)).slice(0, 20);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'notifications', n.id), {
        readByUids: arrayUnion(user.uid),
      });
    });
    await batch.commit().catch((err) => console.warn('Mark all read skipped:', err));
  }, [user, notifications]);

  const effectiveSettings = useMemo(
    () =>
      hasLegacySeededCloudData
        ? {
            ...settings,
            lockSeededParticipants: false,
            registrationOpen: true,
          }
        : settings,
    [hasLegacySeededCloudData, settings]
  );

  const effectiveFixtures = useMemo(
    () =>
      hasLegacySeededCloudData
        ? fixtures.map((f) => ({
            ...f,
            homeScore: -1,
            awayScore: -1,
            scorers: [],
            status: 'scheduled' as const,
            matchPhase: 'upcoming' as const,
            notes: '',
          }))
        : fixtures,
    [hasLegacySeededCloudData, fixtures]
  );

  const effectiveKnockoutMatches = useMemo(
    () =>
      hasLegacySeededCloudData
        ? buildInitialKnockoutMatches()
        : knockoutMatches,
    [hasLegacySeededCloudData, knockoutMatches]
  );

  const effectiveActivity = useMemo(
    () => (hasLegacySeededCloudData ? [] : activity),
    [hasLegacySeededCloudData, activity]
  );

  const effectiveAnnouncements = useMemo(
    () => (hasLegacySeededCloudData ? [] : announcements),
    [hasLegacySeededCloudData, announcements]
  );

  const effectiveDisciplinaryRecords = useMemo(
    () => (hasLegacySeededCloudData ? [] : disciplinaryRecords),
    [hasLegacySeededCloudData, disciplinaryRecords]
  );

  const standings = useMemo(
    () => computeGroupStandings(slots, effectiveFixtures, effectiveSettings, effectiveDisciplinaryRecords),
    [slots, effectiveFixtures, effectiveSettings, effectiveDisciplinaryRecords]
  );

  const topScorers = useMemo(
    () => computeTopScorers(slots, effectiveFixtures, effectiveKnockoutMatches),
    [slots, effectiveFixtures, effectiveKnockoutMatches]
  );

  const stats = useMemo(
    () => computeTournamentStats(slots, effectiveFixtures, effectiveKnockoutMatches, standings),
    [slots, effectiveFixtures, effectiveKnockoutMatches, standings]
  );

  const autoSyncCompletedGroupToKnockout = useCallback(
    async (groupId: GroupId, updatedFixtures: GroupFixture[], currentSettings: TournamentSettings) => {
      if (!isGroupCompleted(groupId, slots, updatedFixtures)) return false;
      const freshStandings = computeGroupStandings(
        slots,
        updatedFixtures,
        currentSettings,
        effectiveDisciplinaryRecords
      );
      const r16Matches = knockoutMatches.filter((k) => k.round === 'R16');
      const batch = writeBatch(db);
      let updatedCount = 0;

      for (const match of r16Matches) {
        const homeTouches = match.homeSeedLabel.startsWith(groupId);
        const awayTouches = match.awaySeedLabel.startsWith(groupId);
        if (!homeTouches && !awayTouches) continue;
        const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (homeTouches) {
          patch.homeSlotNumber = resolveSeedLabelToSlot(match.homeSeedLabel, freshStandings, false);
        }
        if (awayTouches) {
          patch.awaySlotNumber = resolveSeedLabelToSlot(match.awaySeedLabel, freshStandings, false);
        }
        batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', match.id), patch);
        updatedCount += 1;
      }

      if (updatedCount > 0) {
        await batch.commit();
      }
      return true;
    },
    [slots, knockoutMatches, effectiveDisciplinaryRecords]
  );

  const fillOrUpdateSlot = useCallback(
    async (slotNumber: number, playerName: string, clubName: string) => {
      const cleanName = sanitizeText(playerName, 60);
      const upper = cleanName.toUpperCase();
      if (!cleanName || upper === 'VACANT' || upper === 'OPEN SLOT' || upper === 'OPEN SPACE') {
        pushToast('error', 'Enter a valid participant name.');
        return;
      }

      try {
        await runConfirmedWrite(`slot-${slotNumber}`, 'Save Participant Slot', async () => {
          await ensureInitializedThen();
          const target = slots.find((s) => s.slotNumber === slotNumber);
          if (!target) throw new Error('Slot not found.');
          if (target.isSeeded && settings.lockSeededParticipants) {
            throw new Error(`Slot #${slotNumber} (${target.playerName}) is protected. Unlock locked slots in Settings to rename.`);
          }

          const cleanClub = sanitizeText(clubName, 80) || `${cleanName} FC`;
          const slotPath = `tournaments/${TOURNAMENT_ID}/slots/slot-${slotNumber}`;
          try {
            await updateDoc(doc(db, slotPath), {
              playerName: cleanName,
              clubName: cleanClub,
              status: 'filled',
              isSeeded: false,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, slotPath);
          }

          await logActivity(
            'participant',
            `${target.status === 'vacant' ? 'Allocated' : 'Updated'} ${cleanName} in Group ${target.groupId} (Slot #${slotNumber}).`
          );
          await writeAuditLog(
            'admin',
            'Update Participant Slot',
            `Slot #${slotNumber} (Group ${target.groupId}) set to ${cleanName} (${cleanClub}).`
          );
          pushToast('success', `${cleanName} saved in Group ${target.groupId} · Slot #${slotNumber}.`);
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to update slot.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, slots, settings.lockSeededParticipants, logActivity, writeAuditLog, pushToast]
  );

  const clearVacantSlot = useCallback(
    async (slotNumber: number, forceOverride = false) => {
      try {
        await runConfirmedWrite(`clear-slot-${slotNumber}`, 'Clear Participant Slot', async () => {
          await ensureInitializedThen();
          const target = slots.find((s) => s.slotNumber === slotNumber);
          if (!target) throw new Error('Slot not found.');
          if (target.isSeeded && (settings.lockSeededParticipants || !forceOverride)) {
            throw new Error(`Cannot remove protected slot ${target.playerName} unless lock is off.`);
          }

          const slotPath = `tournaments/${TOURNAMENT_ID}/slots/slot-${slotNumber}`;
          try {
            await updateDoc(doc(db, slotPath), {
              playerName: 'OPEN SPACE',
              clubName: '',
              ownerUid: '',
              teamRating: 0,
              verified: false,
              isSeeded: false,
              status: 'vacant',
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, slotPath);
          }

          await logActivity(
            'participant',
            `Cleared Slot #${slotNumber} in Group ${target.groupId} back to OPEN SPACE.`
          );
          await writeAuditLog('admin', 'Clear Slot', `Reset Slot #${slotNumber} (${target.playerName}) to OPEN SPACE.`);
          pushToast('info', `Slot #${slotNumber} reset to OPEN SPACE.`);
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to clear slot.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, slots, settings.lockSeededParticipants, logActivity, writeAuditLog, pushToast]
  );

  const saveFixtureResult = useCallback(
    async (
      fixtureId: string,
      homeScore: number,
      awayScore: number,
      scorers: GoalScorerEntry[],
      notes: string
    ) => {
      try {
        await runConfirmedWrite(`fixture-result-${fixtureId}`, 'Save Match Result', async () => {
          await ensureInitializedThen();
          const hScore = Math.min(99, Math.max(0, Math.trunc(homeScore)));
          const aScore = Math.min(99, Math.max(0, Math.trunc(awayScore)));
          const cleanScorers = sanitizeScorers(scorers);
          const cleanNotes = sanitizeText(notes, 200);

          const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
          const fixRef = doc(db, 'tournaments', TOURNAMENT_ID, 'fixtures', fixtureId);

          const txOutcome = await runTransaction(db, async (tx) => {
            const [tournamentSnap, fixSnap] = await Promise.all([
              tx.get(tournamentRef),
              tx.get(fixRef),
            ]);
            if (!fixSnap.exists()) throw new Error('Fixture not found.');
            const fixData = { id: fixSnap.id, ...(fixSnap.data() as Omit<GroupFixture, 'id'>) };

            const liveSettings: TournamentSettings = tournamentSnap.exists()
              ? { ...DEFAULT_TOURNAMENT_SETTINGS, ...(tournamentSnap.data() as TournamentSettings) }
              : settings;

            if (liveSettings.lockedGroups?.includes(fixData.groupId)) {
              throw new Error(
                `Group ${fixData.groupId} standings are locked. Unlock the group in Admin Control to edit results.`
              );
            }

            const homeSlotRef = doc(db, 'tournaments', TOURNAMENT_ID, 'slots', `slot-${fixData.homeSlotNumber}`);
            const awaySlotRef = doc(db, 'tournaments', TOURNAMENT_ID, 'slots', `slot-${fixData.awaySlotNumber}`);
            const touchingR16 = knockoutMatches.filter(
              (k) =>
                k.round === 'R16' &&
                (k.homeSeedLabel.startsWith(fixData.groupId) || k.awaySeedLabel.startsWith(fixData.groupId))
            );
            const r16Refs = touchingR16.map((m) => doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', m.id));

            const [homeSlotSnap, awaySlotSnap, ...r16Snaps] = await Promise.all([
              tx.get(homeSlotRef),
              tx.get(awaySlotRef),
              ...r16Refs.map((ref) => tx.get(ref)),
            ]);

            const homeSlotData = homeSlotSnap.exists()
              ? (homeSlotSnap.data() as ParticipantSlot)
              : slots.find((s) => s.slotNumber === fixData.homeSlotNumber);
            const awaySlotData = awaySlotSnap.exists()
              ? (awaySlotSnap.data() as ParticipantSlot)
              : slots.find((s) => s.slotNumber === fixData.awaySlotNumber);

            if (!homeSlotData || homeSlotData.status === 'vacant' || !awaySlotData || awaySlotData.status === 'vacant') {
              throw new Error('Both fixture slots must be filled before recording a match result.');
            }

            const simulatedFixtures = fixtures.map((f) =>
              f.id === fixtureId
                ? { ...f, homeScore: hScore, awayScore: aScore, scorers: cleanScorers, status: 'completed' as const }
                : f
            );
            const completedGroupNow = isGroupCompleted(fixData.groupId, slots, simulatedFixtures);

            tx.update(fixRef, {
              homeScore: hScore,
              awayScore: aScore,
              scorers: cleanScorers,
              status: 'completed',
              matchPhase: 'completed',
              notes: cleanNotes,
              updatedAt: serverTimestamp(),
            });

            if (completedGroupNow) {
              const nextLocked = Array.from(new Set([...(liveSettings.lockedGroups || []), fixData.groupId]));
              tx.update(tournamentRef, {
                lockedGroups: nextLocked,
                updatedAt: serverTimestamp(),
              });
              const freshStandings = computeGroupStandings(
                slots,
                simulatedFixtures,
                { ...liveSettings, lockedGroups: nextLocked },
                effectiveDisciplinaryRecords
              );
              r16Snaps.forEach((r16Snap, idx) => {
                if (!r16Snap.exists()) return;
                const matchMeta = touchingR16[idx];
                const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
                if (matchMeta.homeSeedLabel.startsWith(fixData.groupId)) {
                  patch.homeSlotNumber = resolveSeedLabelToSlot(matchMeta.homeSeedLabel, freshStandings, false);
                }
                if (matchMeta.awaySeedLabel.startsWith(fixData.groupId)) {
                  patch.awaySlotNumber = resolveSeedLabelToSlot(matchMeta.awaySeedLabel, freshStandings, false);
                }
                tx.update(r16Refs[idx], patch);
              });
            }

            return {
              groupId: fixData.groupId,
              homeName: homeSlotData.playerName,
              awayName: awaySlotData.playerName,
              completedGroupNow,
            };
          });

          if (txOutcome.completedGroupNow) {
            await emitNotification(
              'approved_result',
              `Group ${txOutcome.groupId} Completed`,
              `All matches in Group ${txOutcome.groupId} are finished. Top 2 qualifiers advanced automatically to Round of 16.`,
              'all',
              fixtureId,
              'public'
            );
          } else {
            await emitNotification(
              'approved_result',
              `Official Result · Group ${txOutcome.groupId}`,
              `${txOutcome.homeName} ${hScore} - ${aScore} ${txOutcome.awayName} confirmed.`,
              'all',
              fixtureId,
              'public'
            );
          }

          await logActivity(
            'result',
            `Group ${txOutcome.groupId}: ${txOutcome.homeName} ${hScore} - ${aScore} ${txOutcome.awayName}.`
          );
          await writeAuditLog(
            'result',
            'Save Match Result',
            `${fixtureId} (Group ${txOutcome.groupId}): ${txOutcome.homeName} ${hScore} - ${aScore} ${txOutcome.awayName}`
          );
          pushToast('success', `Saved: ${txOutcome.homeName} ${hScore} - ${aScore} ${txOutcome.awayName}. Standings updated!`);
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.WRITE, `tournaments/${TOURNAMENT_ID}/fixtures/${fixtureId}`);
        }
        pushToast('error', error instanceof Error ? error.message : 'Unable to save match result.');
      }
    },
    [
      runConfirmedWrite,
      ensureInitializedThen,
      settings,
      knockoutMatches,
      slots,
      fixtures,
      effectiveDisciplinaryRecords,
      emitNotification,
      logActivity,
      writeAuditLog,
      pushToast,
    ]
  );

  const resetFixtureResult = useCallback(
    async (fixtureId: string) => {
      try {
        await runConfirmedWrite(`reset-fixture-${fixtureId}`, 'Reset Match Result', async () => {
          await ensureInitializedThen();
          const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
          const fixRef = doc(db, 'tournaments', TOURNAMENT_ID, 'fixtures', fixtureId);

          await runTransaction(db, async (tx) => {
            const [tournamentSnap, fixSnap] = await Promise.all([tx.get(tournamentRef), tx.get(fixRef)]);
            if (!fixSnap.exists()) throw new Error('Fixture not found.');
            const fixData = fixSnap.data() as GroupFixture;
            const liveSettings = tournamentSnap.exists()
              ? (tournamentSnap.data() as TournamentSettings)
              : settings;
            if (liveSettings.lockedGroups?.includes(fixData.groupId)) {
              throw new Error(`Group ${fixData.groupId} is locked. Unlock Group ${fixData.groupId} first to delete a score.`);
            }
            tx.update(fixRef, {
              homeScore: -1,
              awayScore: -1,
              scorers: [],
              status: 'scheduled',
              matchPhase: 'upcoming',
              notes: '',
              updatedAt: serverTimestamp(),
            });
          });

          await logActivity('result', `Removed score for fixture ${fixtureId} and recalculated group standings.`);
          await writeAuditLog('result', 'Delete Match Result', `Reverted fixture ${fixtureId} to upcoming.`);
          pushToast('info', 'Fixture score removed and standings recalculated.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to reset fixture.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, settings, logActivity, writeAuditLog, pushToast]
  );

  const createCustomFixture = useCallback(
    async (
      groupId: GroupId,
      matchday: number,
      homeSlotNumber: number,
      awaySlotNumber: number,
      scheduledDate: string
    ) => {
      if (homeSlotNumber === awaySlotNumber) {
        pushToast('error', 'Home and Away players must be different.');
        return;
      }
      const duplicate = fixtures.some(
        (f) =>
          f.groupId === groupId &&
          ((f.homeSlotNumber === homeSlotNumber && f.awaySlotNumber === awaySlotNumber) ||
            (f.homeSlotNumber === awaySlotNumber && f.awaySlotNumber === homeSlotNumber))
      );
      if (duplicate) {
        pushToast('error', 'This matchup already exists in this group.');
        return;
      }

      try {
        await runConfirmedWrite(`create-fixture-${groupId}-${homeSlotNumber}-${awaySlotNumber}`, 'Create Fixture', async () => {
          await ensureInitializedThen();
          const nextMatchNum = Math.min(80, Math.max(49, fixtures.length + 1));
          const fixtureId = `fix-${groupId}-custom-${Date.now()}`;
          const fixPath = `tournaments/${TOURNAMENT_ID}/fixtures/${fixtureId}`;
          await setDoc(doc(db, fixPath), {
            groupId,
            matchNumber: nextMatchNum,
            matchday: Math.min(6, Math.max(1, Math.trunc(matchday))),
            homeSlotNumber,
            awaySlotNumber,
            homeScore: -1,
            awayScore: -1,
            scorers: [],
            status: 'scheduled',
            matchPhase: 'upcoming',
            scheduledDate: sanitizeText(scheduledDate, 40),
            deadlineAt: '',
            notes: '',
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog(
            'admin',
            'Create Fixture',
            `Created ${fixtureId} in Group ${groupId} (Slot #${homeSlotNumber} vs #${awaySlotNumber}).`
          );
          const hName = slots.find((s) => s.slotNumber === homeSlotNumber)?.playerName || `#${homeSlotNumber}`;
          const aName = slots.find((s) => s.slotNumber === awaySlotNumber)?.playerName || `#${awaySlotNumber}`;
          await emitNotification(
            'new_fixture',
            `New Fixture · Group ${groupId}`,
            `${hName} vs ${aName} scheduled for Matchday ${Math.min(6, Math.max(1, Math.trunc(matchday)))}${scheduledDate ? ` (${scheduledDate})` : ''}.`,
            'all',
            fixtureId,
            'public'
          );
          pushToast('success', 'Fixture created.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to create fixture.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, fixtures, slots, emitNotification, writeAuditLog, pushToast]
  );

  const updateFixtureMeta = useCallback(
    async (
      fixtureId: string,
      scheduledDate: string,
      matchPhase: 'upcoming' | 'in_progress' | 'completed',
      deadlineAt = ''
    ) => {
      try {
        await runConfirmedWrite(`fixture-meta-${fixtureId}`, 'Update Fixture Schedule & Deadline', async () => {
          await ensureInitializedThen();
          const cleanSchedule = sanitizeText(scheduledDate, 40);
          const cleanDeadline = sanitizeText(deadlineAt, 40);
          const fixPath = `tournaments/${TOURNAMENT_ID}/fixtures/${fixtureId}`;
          await updateDoc(doc(db, fixPath), {
            scheduledDate: cleanSchedule,
            deadlineAt: cleanDeadline,
            matchPhase,
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog(
            'admin',
            'Update Fixture Schedule',
            `Fixture ${fixtureId} set to ${matchPhase}${cleanSchedule ? ` (${cleanSchedule})` : ''}${cleanDeadline ? ` | Deadline: ${cleanDeadline}` : ''}.`
          );
          if (cleanSchedule.length > 0 || cleanDeadline.length > 0) {
            await emitNotification(
              'deadline',
              'Fixture Schedule & Deadline Updated',
              `${fixtureId}: ${cleanSchedule || 'Schedule updated'}${cleanDeadline ? ` · Deadline ${cleanDeadline}` : ''} (${matchPhase}).`,
              'all',
              fixtureId,
              'public'
            );
          }
          pushToast('success', 'Fixture schedule & deadline updated.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to update fixture.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, emitNotification, writeAuditLog, pushToast]
  );

  const updateKnockoutMeta = useCallback(
    async (matchId: string, scheduledDate: string, deadlineAt = '') => {
      try {
        await runConfirmedWrite(`ko-meta-${matchId}`, 'Update Knockout Deadline', async () => {
          await ensureInitializedThen();
          const cleanSchedule = sanitizeText(scheduledDate, 40);
          const cleanDeadline = sanitizeText(deadlineAt, 40);
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', matchId), {
            scheduledDate: cleanSchedule,
            deadlineAt: cleanDeadline,
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog(
            'admin',
            'Update Knockout Schedule',
            `Knockout ${matchId}: ${cleanSchedule || 'TBD'}${cleanDeadline ? ` | Deadline: ${cleanDeadline}` : ''}.`
          );
          if (cleanDeadline.length > 0) {
            await emitNotification(
              'deadline',
              `Knockout Deadline · ${matchId}`,
              `Deadline set for ${matchId}: ${cleanDeadline}.`,
              'all',
              matchId,
              'public'
            );
          }
          pushToast('success', `${matchId} schedule & deadline saved.`);
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to update knockout deadline.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, emitNotification, writeAuditLog, pushToast]
  );

  const syncKnockoutFromStandings = useCallback(
    async (allowUnfinishedProjection = false) => {
      try {
        await runConfirmedWrite('sync-knockout', 'Sync Knockout Bracket', async () => {
          await ensureInitializedThen();
          const batch = writeBatch(db);
          const r16 = knockoutMatches.filter((k) => k.round === 'R16');
          let assignedPairs = 0;

          for (const match of r16) {
            const homeSlot = resolveSeedLabelToSlot(
              match.homeSeedLabel,
              standings,
              allowUnfinishedProjection
            );
            const awaySlot = resolveSeedLabelToSlot(
              match.awaySeedLabel,
              standings,
              allowUnfinishedProjection
            );
            if (homeSlot > 0 && awaySlot > 0) assignedPairs += 1;
            batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', match.id), {
              homeSlotNumber: homeSlot,
              awaySlotNumber: awaySlot,
              updatedAt: serverTimestamp(),
            });
          }

          const actId = `act-${Date.now()}`;
          batch.set(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
            category: 'knockout',
            message: `Synced Round of 16 bracket (${assignedPairs}/8 ties paired from completed groups).`,
            actorName: actorLabel,
            visibility: 'public',
            createdAt: serverTimestamp(),
          });

          await batch.commit();
          await writeAuditLog(
            'admin',
            'Sync Knockout Qualifiers',
            `Updated Round of 16 pairings (${assignedPairs}/8 ties filled).`
          );
          pushToast(
            assignedPairs > 0 ? 'success' : 'info',
            assignedPairs > 0
              ? `Synced ${assignedPairs} of 8 Round of 16 matchups from completed groups.`
              : 'No groups have completed all 6 matches yet. Players qualify only after all 6 group matches are finished.'
          );
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.WRITE, `tournaments/${TOURNAMENT_ID}/knockout`);
        }
        pushToast('error', error instanceof Error ? error.message : 'Failed to sync knockout bracket.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, knockoutMatches, standings, actorLabel, writeAuditLog, pushToast]
  );

  const saveKnockoutResult = useCallback(
    async (
      matchId: string,
      homeScore: number,
      awayScore: number,
      homePenalties: number,
      awayPenalties: number,
      scorers: GoalScorerEntry[]
    ) => {
      try {
        await runConfirmedWrite(`save-ko-${matchId}`, 'Save Knockout Result', async () => {
          await ensureInitializedThen();
          const hScore = Math.min(99, Math.max(0, Math.trunc(homeScore)));
          const aScore = Math.min(99, Math.max(0, Math.trunc(awayScore)));
          const progressionMap: Record<string, { nextId: string; side: 'home' | 'away' }> = {
            'R16-1': { nextId: 'QF-1', side: 'home' },
            'R16-2': { nextId: 'QF-1', side: 'away' },
            'R16-3': { nextId: 'QF-2', side: 'home' },
            'R16-4': { nextId: 'QF-2', side: 'away' },
            'R16-5': { nextId: 'QF-3', side: 'home' },
            'R16-6': { nextId: 'QF-3', side: 'away' },
            'R16-7': { nextId: 'QF-4', side: 'home' },
            'R16-8': { nextId: 'QF-4', side: 'away' },
            'QF-1': { nextId: 'SF-1', side: 'home' },
            'QF-2': { nextId: 'SF-1', side: 'away' },
            'QF-3': { nextId: 'SF-2', side: 'home' },
            'QF-4': { nextId: 'SF-2', side: 'away' },
            'SF-1': { nextId: 'FINAL', side: 'home' },
            'SF-2': { nextId: 'FINAL', side: 'away' },
          };

          const txOutcome = await runTransaction(db, async (tx) => {
            const matchRef = doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', matchId);
            const prog = progressionMap[matchId];
            const nextRef = prog ? doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', prog.nextId) : null;
            const thirdRef =
              matchId === 'SF-1' || matchId === 'SF-2'
                ? doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', '3RD')
                : null;
            const tournamentRef = matchId === 'FINAL' ? doc(db, 'tournaments', TOURNAMENT_ID) : null;

            const matchSnap = await tx.get(matchRef);
            if (nextRef) await tx.get(nextRef);
            if (thirdRef) await tx.get(thirdRef);
            const tournamentSnap = tournamentRef ? await tx.get(tournamentRef) : null;

            if (!matchSnap.exists()) throw new Error('Knockout match not found.');
            const match = { id: matchSnap.id, ...(matchSnap.data() as Omit<KnockoutMatch, 'id'>) };
            if (match.homeSlotNumber <= 0 || match.awaySlotNumber <= 0) {
              throw new Error('Both teams must qualify before entering knockout scores.');
            }

            let hPen = -1;
            let aPen = -1;
            let winnerSlotNumber = 0;
            let loserSlotNumber = 0;

            if (hScore > aScore) {
              winnerSlotNumber = match.homeSlotNumber;
              loserSlotNumber = match.awaySlotNumber;
            } else if (aScore > hScore) {
              winnerSlotNumber = match.awaySlotNumber;
              loserSlotNumber = match.homeSlotNumber;
            } else {
              if (homePenalties < 0 || awayPenalties < 0 || homePenalties === awayPenalties) {
                throw new Error('Tied knockout matches require a penalty shootout winner.');
              }
              hPen = Math.min(30, Math.max(0, Math.trunc(homePenalties)));
              aPen = Math.min(30, Math.max(0, Math.trunc(awayPenalties)));
              if (hPen > aPen) {
                winnerSlotNumber = match.homeSlotNumber;
                loserSlotNumber = match.awaySlotNumber;
              } else {
                winnerSlotNumber = match.awaySlotNumber;
                loserSlotNumber = match.homeSlotNumber;
              }
            }

            tx.update(matchRef, {
              homeScore: hScore,
              awayScore: aScore,
              homePenalties: hPen,
              awayPenalties: aPen,
              winnerSlotNumber,
              loserSlotNumber,
              scorers: sanitizeScorers(scorers),
              status: 'completed',
              updatedAt: serverTimestamp(),
            });

            if (prog && nextRef) {
              tx.update(nextRef, {
                [prog.side === 'home' ? 'homeSlotNumber' : 'awaySlotNumber']: winnerSlotNumber,
                updatedAt: serverTimestamp(),
              });
            }

            if (thirdRef) {
              tx.update(thirdRef, {
                [matchId === 'SF-1' ? 'homeSlotNumber' : 'awaySlotNumber']: loserSlotNumber,
                updatedAt: serverTimestamp(),
              });
            }

            const homeName =
              slots.find((s) => s.slotNumber === match.homeSlotNumber)?.playerName || `#${match.homeSlotNumber}`;
            const awayName =
              slots.find((s) => s.slotNumber === match.awaySlotNumber)?.playerName || `#${match.awaySlotNumber}`;
            const winnerName =
              slots.find((s) => s.slotNumber === winnerSlotNumber)?.playerName || `#${winnerSlotNumber}`;
            const penText = hPen >= 0 ? ` (${hPen}-${aPen} pens)` : '';

            const actId = `act-${Date.now()}`;
            tx.set(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
              category: 'knockout',
              message: `${match.label}: ${homeName} ${hScore}-${aScore}${penText} ${awayName}. ${winnerName} advances.`,
              actorName: actorLabel,
              visibility: 'public',
              createdAt: serverTimestamp(),
            });

            if (matchId === 'FINAL' && tournamentRef) {
              const liveSettings = tournamentSnap?.exists()
                ? (tournamentSnap.data() as TournamentSettings)
                : settings;
              const champSlot = slots.find((s) => s.slotNumber === winnerSlotNumber);
              const runnerSlot = slots.find((s) => s.slotNumber === loserSlotNumber);
              const champRecord: ChampionHistoryRecord = {
                edition: sanitizeText(liveSettings.season || '2027 Edition', 40),
                championName: sanitizeText(champSlot?.playerName || winnerName, 80),
                clubName: sanitizeText(champSlot?.clubName || 'DLS Champion FC', 80),
                runnerUpName: sanitizeText(runnerSlot?.playerName || 'Runner-up', 80),
                decidedAt: new Date().toISOString().slice(0, 10),
              };
              const filteredHistory = (liveSettings.championHistory || []).filter(
                (h) => h.edition !== champRecord.edition
              );
              tx.update(tournamentRef, {
                tournamentStatusLabel: 'completed',
                championHistory: [champRecord, ...filteredHistory].slice(0, 20),
                updatedAt: serverTimestamp(),
              });
            }

            return { label: match.label, homeName, awayName, winnerName, penText };
          });

          await emitNotification(
            'approved_result',
            matchId === 'FINAL' ? 'DLS TOURNAMENT 2027 Champion Crowned!' : `${txOutcome.label} Result`,
            `${txOutcome.homeName} ${hScore}-${aScore}${txOutcome.penText} ${txOutcome.awayName}. ${txOutcome.winnerName} ${matchId === 'FINAL' ? 'wins the trophy!' : 'advances automatically.'}`,
            'all',
            matchId,
            'public'
          );

          await writeAuditLog(
            'result',
            'Save Knockout Result',
            `${txOutcome.label}: ${txOutcome.homeName} ${hScore}-${aScore}${txOutcome.penText} ${txOutcome.awayName} (Winner: ${txOutcome.winnerName}).`
          );
          pushToast('success', `${txOutcome.label} saved. ${txOutcome.winnerName} advances automatically!`);
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.UPDATE, `tournaments/${TOURNAMENT_ID}/knockout/${matchId}`);
        }
        pushToast('error', error instanceof Error ? error.message : 'Unable to save knockout result.');
      }
    },
    [
      runConfirmedWrite,
      ensureInitializedThen,
      slots,
      settings,
      actorLabel,
      emitNotification,
      writeAuditLog,
      pushToast,
    ]
  );

  const resetKnockoutResult = useCallback(
    async (matchId: string) => {
      try {
        await runConfirmedWrite(`reset-ko-${matchId}`, 'Reset Knockout Match', async () => {
          await ensureInitializedThen();
          const path = `tournaments/${TOURNAMENT_ID}/knockout/${matchId}`;
          await runTransaction(db, async (tx) => {
            const ref = doc(db, path);
            const snap = await tx.get(ref);
            if (!snap.exists()) throw new Error('Knockout match not found.');
            tx.update(ref, {
              homeScore: -1,
              awayScore: -1,
              homePenalties: -1,
              awayPenalties: -1,
              winnerSlotNumber: 0,
              loserSlotNumber: 0,
              scorers: [],
              status: 'scheduled',
              updatedAt: serverTimestamp(),
            });
          });
          await logActivity('knockout', `Reset knockout match ${matchId} to scheduled.`);
          await writeAuditLog('result', 'Reset Knockout Match', `Cleared knockout result for ${matchId}.`);
          pushToast('info', 'Knockout result cleared.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to reset knockout match.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, logActivity, writeAuditLog, pushToast]
  );

  const submitRegistration = useCallback(
    async (
      entrantName: string,
      clubName: string,
      contactHandle: string,
      preferredGroup: 'ANY' | GroupId
    ) => {
      if (!user) {
        pushToast('error', 'Please sign in first to submit a registration request.');
        return;
      }
      if (!user.emailVerified && !user.phoneNumber) {
        pushToast('error', 'Please verify your Ugandan phone number (+256) or email address before registering.');
        return;
      }
      if (!settings.registrationOpen && !isAdmin) {
        pushToast('error', 'Tournament registrations are currently paused.');
        return;
      }

      const cleanEntrant = sanitizeText(entrantName, 60);
      if (cleanEntrant.length < 2) {
        pushToast('error', 'Player name must be at least 2 characters.');
        return;
      }

      setIsMutating(true);
      try {
        if (isAdmin && !cloudSeeded) {
          await seedInitialTournamentBatch(false);
        }
        const regId = `reg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const regPath = `tournaments/${TOURNAMENT_ID}/registrations/${regId}`;
        try {
          await setDoc(doc(db, regPath), {
            entrantName: cleanEntrant,
            clubName: sanitizeText(clubName, 80) || `${cleanEntrant} FC`,
            contactHandle: sanitizeText(contactHandle, 80),
            preferredGroup,
            status: 'pending',
            allocatedSlotNumber: 0,
            submittedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, regPath);
        }

        if (isAdmin) {
          await logActivity('registration', `Added registration request for ${cleanEntrant}.`);
        }
        pushToast('success', `Registration submitted for ${cleanEntrant}.`);
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Failed to submit registration.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, settings.registrationOpen, isAdmin, cloudSeeded, seedInitialTournamentBatch, logActivity, pushToast]
  );

  const authorizeSquadViewersForSlot = useCallback(
    async (slotNumber: number, ownerUid: string) => {
      if (!user || !ownerUid) return;
      const team = teams.find((t) => t.ownerUid === ownerUid);
      if (!team || !team.squadEvidenceId) return;
      const token = await user.getIdToken();

      // Authorize all opposing owners in the same group
      const groupOpponents = slots.filter(
        (s) => s.slotNumber !== slotNumber && s.ownerUid && s.ownerUid !== ownerUid
      );
      for (const opp of groupOpponents) {
        if (!opp.ownerUid) continue;
        await fetch('/api/evidence/authorize-viewer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(adminSessionTokenRef.current ? { 'X-Admin-Session': adminSessionTokenRef.current } : {}),
          },
          body: JSON.stringify({
            evidenceId: team.squadEvidenceId,
            viewerUid: opp.ownerUid,
          }),
        }).catch(() => {});
      }
    },
    [user, teams, slots]
  );

  const approveRegistrationAndAllocate = useCallback(
    async (regId: string, requestedSlotNumber?: number) => {
      try {
        await runConfirmedWrite(`approve-reg-${regId}`, 'Approve Registration', async () => {
          await ensureInitializedThen();
          const reg = registrations.find((r) => r.id === regId);
          if (!reg) throw new Error('Registration request not found.');

          const vacantOrdered = slots
            .filter((s) => s.status === 'vacant')
            .sort((a, b) => a.slotNumber - b.slotNumber);

          let candidateSlot =
            requestedSlotNumber && requestedSlotNumber > 0
              ? slots.find((s) => s.slotNumber === requestedSlotNumber)
              : undefined;

          if (!candidateSlot) {
            candidateSlot =
              (reg.preferredGroup !== 'ANY'
                ? vacantOrdered.find((s) => s.groupId === reg.preferredGroup)
                : undefined) || vacantOrdered[0];
          }

          if (!candidateSlot) throw new Error('No OPEN SPACE slots remain in the tournament.');
          const targetSlotNumber = candidateSlot.slotNumber;
          const targetGroupId = candidateSlot.groupId;
          const linkedTeam = teams.find((t) => t.ownerUid === reg.submittedByUid);

          await runTransaction(db, async (tx) => {
            const regRef = doc(db, 'tournaments', TOURNAMENT_ID, 'registrations', regId);
            const slotRef = doc(db, 'tournaments', TOURNAMENT_ID, 'slots', `slot-${targetSlotNumber}`);
            const userRef = doc(db, 'users', reg.submittedByUid);
            const teamRef = linkedTeam
              ? doc(db, 'tournaments', TOURNAMENT_ID, 'teams', linkedTeam.ownerUid)
              : null;

            const [regSnap, slotSnap, userSnap] = await Promise.all([
              tx.get(regRef),
              tx.get(slotRef),
              tx.get(userRef),
              ...(teamRef ? [tx.get(teamRef)] : []),
            ]);

            if (!regSnap.exists()) throw new Error('Registration request no longer exists.');
            if (!slotSnap.exists()) throw new Error(`Slot #${targetSlotNumber} not found.`);
            const liveSlot = slotSnap.data() as ParticipantSlot;
            if (liveSlot.status !== 'vacant') {
              throw new Error(`Slot #${targetSlotNumber} is already occupied by ${liveSlot.playerName}.`);
            }

            tx.update(regRef, {
              status: 'approved',
              allocatedSlotNumber: targetSlotNumber,
              updatedAt: serverTimestamp(),
            });

            tx.update(slotRef, {
              playerName: sanitizeText(reg.entrantName, 60),
              clubName: sanitizeText(linkedTeam?.clubName || reg.clubName, 80) || `${reg.entrantName} FC`,
              ownerUid: reg.submittedByUid,
              teamRating: linkedTeam?.teamRating || 0,
              verified:
                linkedTeam?.verificationStatus === 'approved' ||
                linkedTeam?.verificationStatus === 'ai_verified',
              isSeeded: false,
              status: 'filled',
              updatedAt: serverTimestamp(),
            });

            if (teamRef) {
              tx.update(teamRef, {
                assignedSlotNumber: targetSlotNumber,
                updatedAt: serverTimestamp(),
              });
            }

            if (userSnap.exists()) {
              tx.update(userRef, {
                assignedSlotNumber: targetSlotNumber,
                updatedAt: serverTimestamp(),
              });
            }

            const actId = `act-${Date.now()}`;
            tx.set(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
              category: 'registration',
              message: `Approved ${reg.entrantName} into Group ${targetGroupId} (Slot #${targetSlotNumber}).`,
              actorName: actorLabel,
              visibility: 'public',
              createdAt: serverTimestamp(),
            });
          });

          if (linkedTeam) {
            await authorizeSquadViewersForSlot(targetSlotNumber, reg.submittedByUid);
          }
          await writeAuditLog(
            'admin',
            'Approve Registration',
            `Allocated ${reg.entrantName} (${reg.submittedByUid}) into Group ${targetGroupId} Slot #${targetSlotNumber}.`
          );
          pushToast('success', `Approved ${reg.entrantName} into Group ${targetGroupId} · Slot #${targetSlotNumber}.`);
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.WRITE, `tournaments/${TOURNAMENT_ID}/registrations/${regId}`);
        }
        pushToast('error', error instanceof Error ? error.message : 'Approval failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, registrations, slots, teams, authorizeSquadViewersForSlot, actorLabel, writeAuditLog, pushToast]
  );

  const rejectRegistration = useCallback(
    async (regId: string) => {
      try {
        await runConfirmedWrite(`reject-reg-${regId}`, 'Decline Registration', async () => {
          await ensureInitializedThen();
          const reg = registrations.find((r) => r.id === regId);
          const path = `tournaments/${TOURNAMENT_ID}/registrations/${regId}`;
          try {
            await updateDoc(doc(db, path), {
              status: 'rejected',
              allocatedSlotNumber: 0,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
          await logActivity('registration', `Declined registration for ${reg?.entrantName || regId}.`);
          await writeAuditLog('admin', 'Reject Registration', `Declined registration ${regId}.`);
          pushToast('info', 'Registration declined.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to reject registration.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, registrations, logActivity, writeAuditLog, pushToast]
  );

  const updateSettings = useCallback(
    async (partial: Partial<TournamentSettings>) => {
      try {
        await runConfirmedWrite('update-settings', 'Save Tournament Settings', async () => {
          await ensureInitializedThen();
          const next: TournamentSettings = {
            ...settings,
            ...partial,
            name: sanitizeText(partial.name ?? settings.name, 100) || 'DLS TOURNAMENT 2027',
            season: sanitizeText(partial.season ?? settings.season, 20) || '2027 Edition',
            pointsForWin: Math.min(10, Math.max(1, Math.trunc(partial.pointsForWin ?? settings.pointsForWin))),
            pointsForDraw: Math.min(5, Math.max(0, Math.trunc(partial.pointsForDraw ?? settings.pointsForDraw))),
            pointsForLoss: Math.min(5, Math.max(0, Math.trunc(partial.pointsForLoss ?? settings.pointsForLoss))),
            qualifiersPerGroup: Math.min(3, Math.max(1, Math.trunc(partial.qualifiersPerGroup ?? settings.qualifiersPerGroup))),
            kickoffDate: sanitizeText(partial.kickoffDate ?? settings.kickoffDate ?? '2026-12-18', 20) || '2026-12-18',
            kickoffTime: sanitizeText(partial.kickoffTime ?? settings.kickoffTime ?? '00:00', 10) || '00:00',
            countdownEnabled: partial.countdownEnabled ?? settings.countdownEnabled ?? true,
            countdownPaused: partial.countdownPaused ?? settings.countdownPaused ?? false,
            tournamentStatusLabel:
              partial.tournamentStatusLabel ?? settings.tournamentStatusLabel ?? 'upcoming',
            championHistory: partial.championHistory ?? settings.championHistory ?? [],
            visibility: 'public',
          };
          const path = `tournaments/${TOURNAMENT_ID}`;
          try {
            await updateDoc(doc(db, path), {
              name: next.name,
              season: next.season,
              pointsForWin: next.pointsForWin,
              pointsForDraw: next.pointsForDraw,
              pointsForLoss: next.pointsForLoss,
              qualifiersPerGroup: next.qualifiersPerGroup,
              registrationOpen: next.registrationOpen,
              tournamentOpen: next.tournamentOpen,
              lockSeededParticipants: next.lockSeededParticipants,
              lockedGroups: next.lockedGroups || [],
              tieBreakSlotOrder: next.tieBreakSlotOrder || [],
              kickoffDate: next.kickoffDate,
              kickoffTime: next.kickoffTime,
              countdownEnabled: next.countdownEnabled,
              countdownPaused: next.countdownPaused,
              tournamentStatusLabel: next.tournamentStatusLabel,
              championHistory: next.championHistory,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
          await logActivity('system', 'Updated tournament configuration and countdown settings.');
          await writeAuditLog('admin', 'Update Settings', `Updated tournament settings (${next.name}).`);
          pushToast('success', 'Tournament settings saved.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Failed to save settings.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, settings, logActivity, writeAuditLog, pushToast]
  );

  const unlockGroupStandings = useCallback(
    async (groupId: GroupId) => {
      const nextLocked = (settings.lockedGroups || []).filter((g) => g !== groupId);
      await updateSettings({ lockedGroups: nextLocked });
    },
    [settings.lockedGroups, updateSettings]
  );

  const setTieBreakSlotOrder = useCallback(
    async (slotOrder: number[]) => {
      await updateSettings({ tieBreakSlotOrder: slotOrder.slice(0, 32) });
    },
    [updateSettings]
  );

  const createAnnouncement = useCallback(
    async (
      title: string,
      body: string,
      priority: 'normal' | 'important' | 'urgent',
      pinned: boolean
    ) => {
      const cleanTitle = sanitizeText(title, 100);
      const cleanBody = sanitizeText(body, 500);
      if (cleanTitle.length < 2 || cleanBody.length < 2) {
        pushToast('error', 'Enter an announcement title and message.');
        return;
      }
      try {
        await runConfirmedWrite('create-announcement', 'Publish Announcement', async () => {
          await ensureInitializedThen();
          const annId = `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'announcements', annId), {
            title: cleanTitle,
            body: cleanBody,
            priority,
            pinned,
            authorName: actorLabel,
            authorUid: user!.uid,
            visibility: 'public',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await emitNotification(
            'deadline',
            `Announcement: ${cleanTitle}`,
            cleanBody.slice(0, 220),
            'all',
            '',
            'public'
          );
          await logActivity('system', `Published announcement: ${cleanTitle}`);
          await writeAuditLog('admin', 'Publish Announcement', `${cleanTitle} (${priority}${pinned ? ', pinned' : ''})`);
          pushToast('success', 'Announcement published live to all players.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to publish announcement.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, actorLabel, user, emitNotification, logActivity, writeAuditLog, pushToast]
  );

  const updateAnnouncement = useCallback(
    async (
      id: string,
      patch: Partial<Pick<TournamentAnnouncement, 'title' | 'body' | 'priority' | 'pinned'>>
    ) => {
      try {
        await runConfirmedWrite(`update-ann-${id}`, 'Update Announcement', async () => {
          await ensureInitializedThen();
          const target = announcements.find((a) => a.id === id);
          if (!target) throw new Error('Announcement not found.');
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'announcements', id), {
            title: sanitizeText(patch.title ?? target.title, 100) || target.title,
            body: sanitizeText(patch.body ?? target.body, 500) || target.body,
            priority: patch.priority ?? target.priority,
            pinned: patch.pinned ?? target.pinned,
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog('admin', 'Update Announcement', `Updated announcement ${id}.`);
          pushToast('success', 'Announcement updated.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to update announcement.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, announcements, writeAuditLog, pushToast]
  );

  const deleteAnnouncement = useCallback(
    async (id: string) => {
      try {
        await runConfirmedWrite(`delete-ann-${id}`, 'Delete Announcement', async () => {
          await ensureInitializedThen();
          await deleteDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'announcements', id));
          await writeAuditLog('admin', 'Delete Announcement', `Deleted announcement ${id}.`);
          pushToast('info', 'Announcement removed.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to delete announcement.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const createDisciplinaryRecord = useCallback(
    async (params: {
      slotNumber: number;
      recordType: DisciplinaryRecordType;
      pointsDeducted: number;
      reason: string;
      fixtureId?: string;
    }) => {
      const cleanReason = sanitizeText(params.reason, 300);
      if (cleanReason.length < 2) {
        pushToast('error', 'Provide a reason for the disciplinary record.');
        return;
      }
      try {
        await runConfirmedWrite('create-disciplinary', 'Record Disciplinary Action', async () => {
          await ensureInitializedThen();
          const slot = params.slotNumber > 0 ? slots.find((s) => s.slotNumber === params.slotNumber) : undefined;
          const playerName = sanitizeText(slot?.playerName || 'General Notice', 80);
          const groupId: 'ALL' | GroupId = slot?.groupId || 'ALL';
          const cleanPts =
            params.recordType === 'point_deduction'
              ? Math.min(15, Math.max(0, Math.trunc(params.pointsDeducted)))
              : 0;
          const recId = `disc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'disciplinaryRecords', recId), {
            slotNumber: slot ? slot.slotNumber : 0,
            playerName,
            groupId,
            recordType: params.recordType,
            pointsDeducted: cleanPts,
            reason: cleanReason,
            fixtureId: sanitizeText(params.fixtureId || '', 60),
            status: 'active',
            issuedByName: actorLabel,
            issuedByUid: user!.uid,
            visibility: 'public',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await logActivity(
            'system',
            `Disciplinary notice for ${playerName}: ${params.recordType.replace(/_/g, ' ')}${cleanPts > 0 ? ` (-${cleanPts} pts)` : ''}.`
          );
          await writeAuditLog(
            'security',
            'Issue Disciplinary Record',
            `${playerName} (${groupId}): ${params.recordType}${cleanPts > 0 ? ` -${cleanPts}pts` : ''} — ${cleanReason}`
          );
          pushToast('success', 'Disciplinary record saved and synced live.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to save disciplinary record.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, slots, actorLabel, user, logActivity, writeAuditLog, pushToast]
  );

  const updateDisciplinaryRecordStatus = useCallback(
    async (id: string, status: 'active' | 'resolved') => {
      try {
        await runConfirmedWrite(`update-disc-${id}`, 'Update Disciplinary Status', async () => {
          await ensureInitializedThen();
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'disciplinaryRecords', id), {
            status,
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog('security', 'Update Disciplinary Status', `Record ${id} marked as ${status}.`);
          pushToast('success', `Disciplinary record marked ${status}.`);
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to update disciplinary record.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const deleteDisciplinaryRecord = useCallback(
    async (id: string) => {
      try {
        await runConfirmedWrite(`delete-disc-${id}`, 'Delete Disciplinary Record', async () => {
          await ensureInitializedThen();
          await deleteDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'disciplinaryRecords', id));
          await writeAuditLog('security', 'Delete Disciplinary Record', `Removed disciplinary record ${id}.`);
          pushToast('info', 'Disciplinary record removed.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to delete disciplinary record.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const addCoAdmin = useCallback(
    async (uid: string, email: string, displayName: string) => {
      const cleanUid = uid.trim();
      const cleanEmail = sanitizeText(email, 120);
      const cleanName = sanitizeText(displayName, 80) || cleanEmail;
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        pushToast('error', 'UID must contain only alphanumeric characters, underscores, or hyphens.');
        return;
      }
      setIsMutating(true);
      try {
        requireAdmin();
        const idToken = await user!.getIdToken();
        const srvRes = await fetch('/api/admin/co-admins', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Session': adminSessionTokenRef.current || '',
          },
          body: JSON.stringify({ uid: cleanUid, email: cleanEmail, displayName: cleanName }),
        });
        const srvJson = (await srvRes.json().catch(() => ({}))) as { error?: string };
        if (!srvRes.ok) {
          throw new Error(srvJson.error || 'Only the Head Administrator can grant admin roles.');
        }

        const path = `admins/${cleanUid}`;
        try {
          await setDoc(doc(db, path), {
            email: cleanEmail,
            displayName: cleanName,
            addedByUid: user!.uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
        await logActivity('system', `Granted co-admin access to ${cleanName}.`);
        await writeAuditLog('security', 'Grant Admin Role', `Granted co-admin access to ${cleanEmail} (${cleanUid}).`);
        pushToast('success', 'Co-admin added and registered on server.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to add co-admin.');
      } finally {
        setIsMutating(false);
      }
    },
    [requireAdmin, user, logActivity, writeAuditLog, pushToast]
  );

  const removeCoAdmin = useCallback(
    async (uid: string) => {
      setIsMutating(true);
      try {
        requireAdmin();
        const idToken = await user!.getIdToken();
        const srvRes = await fetch(`/api/admin/co-admins/${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Session': adminSessionTokenRef.current || '',
          },
        });
        const srvJson = (await srvRes.json().catch(() => ({}))) as { error?: string };
        if (!srvRes.ok) {
          throw new Error(srvJson.error || 'Only the Head Administrator can revoke admin roles.');
        }

        const path = `admins/${uid}`;
        try {
          await deleteDoc(doc(db, path));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
        await logActivity('system', `Revoked co-admin role for UID ${uid}.`);
        await writeAuditLog('security', 'Revoke Admin Role', `Removed co-admin UID ${uid}.`);
        pushToast('info', 'Co-admin removed and active sessions invalidated.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to remove co-admin.');
      } finally {
        setIsMutating(false);
      }
    },
    [requireAdmin, user, logActivity, writeAuditLog, pushToast]
  );

  const resetTournamentToInitialSeed = useCallback(async () => {
    setIsMutating(true);
    try {
      requireAdmin();
      await seedInitialTournamentBatch(true);
      pushToast('success', 'Tournament restored to official initial DLS 2027 seed.');
    } catch (error) {
      if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, `tournaments/${TOURNAMENT_ID}`);
      }
      pushToast('error', error instanceof Error ? error.message : 'Reset failed.');
    } finally {
      setIsMutating(false);
    }
  }, [requireAdmin, seedInitialTournamentBatch, pushToast]);

  // --- Team Identity Verification & Anti-Cheating System ---
  const verifyAndRegisterTeam = useCallback(
    async (
      fullName: string,
      clubName: string,
      clubProfileImageBase64: string,
      squadImageBase64: string
    ) => {
      if (!user) {
        throw new Error('Please sign in first before registering a team.');
      }
      if (userAccount?.accountStatus === 'suspended') {
        throw new Error('Your account is suspended. Contact the tournament administrator.');
      }
      if (myTeam && myTeam.locked) {
        throw new Error('Your club identity is locked. Request an unlock from the administrator first.');
      }
      const cleanFull = sanitizeText(fullName, 80);
      const cleanClub = sanitizeText(clubName, 80);
      const slug = makeClubSlug(cleanClub);
      if (cleanFull.length < 2 || cleanClub.length < 2 || slug.length < 2) {
        throw new Error('Enter your full name and a valid DLS 27 Club Name.');
      }

      setIsMutating(true);
      try {
        // Check duplicate club name claim before calling AI
        const claimRef = doc(db, 'tournaments', TOURNAMENT_ID, 'clubClaims', slug);
        const existingClaim = await getDoc(claimRef);
        if (existingClaim.exists() && existingClaim.data().ownerUid !== user.uid) {
          throw new Error(
            `Club name "${cleanClub}" is already registered by another participant. Contact Admin if this is a dispute.`
          );
        }

        const token = await user.getIdToken();
        const res = await fetch('/api/ai/verify-team', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clubProfileImageBase64,
            squadImageBase64,
            claimedClubName: cleanClub,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error((data as { error?: string }).error || 'AI verification failed.');
        }

        const aiResult = data as {
          clubProfileEvidenceId: string;
          squadEvidenceId: string;
          aiPassed: boolean;
          extractedClubName: string;
          extractedTeamRating: number;
          extractedPlayersSummary: string[];
          confidence: number;
          rejectionReason: string;
        };

        // Attempt real Firebase Storage mirror alongside private vault
        const [profileMirror, squadMirror] = await Promise.all([
          tryMirrorToFirebaseStorage(user.uid, aiResult.clubProfileEvidenceId, clubProfileImageBase64),
          tryMirrorToFirebaseStorage(user.uid, aiResult.squadEvidenceId, squadImageBase64),
        ]);
        setFirebaseStorageStatus(
          profileMirror.uploaded && squadMirror.uploaded ? 'connected' : 'vault_fallback'
        );

        const finalClub = sanitizeText(aiResult.extractedClubName || cleanClub, 80);
        const finalSlug = makeClubSlug(finalClub) || slug;
        const status: VerifiedTeam['verificationStatus'] = aiResult.aiPassed ? 'ai_verified' : 'pending';

        const batch = writeBatch(db);
        const teamRef = doc(db, 'tournaments', TOURNAMENT_ID, 'teams', user.uid);
        const teamSnap = await getDoc(teamRef);

        if (!teamSnap.exists()) {
          batch.set(teamRef, {
            ownerUid: user.uid,
            fullName: cleanFull,
            clubName: finalClub,
            clubNameNormalized: finalSlug,
            teamRating: aiResult.extractedTeamRating,
            clubProfileEvidenceId: aiResult.clubProfileEvidenceId,
            squadEvidenceId: aiResult.squadEvidenceId,
            extractedPlayers: aiResult.extractedPlayersSummary.slice(0, 25),
            verificationStatus: status,
            aiConfidence: aiResult.confidence,
            aiNotes: sanitizeText(
              aiResult.rejectionReason ||
                (aiResult.aiPassed ? 'AI verified genuine DLS 27 Club & Squad screenshots.' : 'Pending manual admin review.'),
              240
            ),
            locked: aiResult.aiPassed,
            assignedSlotNumber: 0,
            visibility: 'public',
            registeredAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(teamRef, {
            fullName: cleanFull,
            clubName: finalClub,
            clubNameNormalized: finalSlug,
            teamRating: aiResult.extractedTeamRating,
            clubProfileEvidenceId: aiResult.clubProfileEvidenceId,
            squadEvidenceId: aiResult.squadEvidenceId,
            extractedPlayers: aiResult.extractedPlayersSummary.slice(0, 25),
            verificationStatus: status,
            aiConfidence: aiResult.confidence,
            aiNotes: sanitizeText(aiResult.rejectionReason || 'Updated verification screenshots.', 240),
            locked: aiResult.aiPassed,
            updatedAt: serverTimestamp(),
          });
        }

        if (!existingClaim.exists()) {
          batch.set(claimRef, {
            ownerUid: user.uid,
            clubName: finalClub,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        await writeAuditLog(
          'verification',
          'Register Team Identity',
          `${cleanFull} registered club "${finalClub}" (Rating ${aiResult.extractedTeamRating}, AI ${status}).`
        );

        if (aiResult.aiPassed) {
          pushToast('success', `Club "${finalClub}" verified and locked!`);
        } else {
          pushToast('info', aiResult.rejectionReason || 'Submitted for Administrator review.');
        }

        return { aiPassed: aiResult.aiPassed, reason: aiResult.rejectionReason || '' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Team verification failed.';
        pushToast('error', msg);
        throw error;
      } finally {
        setIsMutating(false);
      }
    },
    [user, userAccount, myTeam, writeAuditLog, pushToast]
  );

  const requestTeamUnlock = useCallback(async () => {
    if (!user || !myTeam) return;
    setIsMutating(true);
    try {
      await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'teams', user.uid), {
        verificationStatus: 'unlock_requested',
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'verification',
        'Request Team Unlock',
        `${myTeam.fullName} requested unlock for club "${myTeam.clubName}".`
      );
      pushToast('info', 'Unlock request sent to Administrator.');
    } catch (error) {
      pushToast('error', error instanceof Error ? error.message : 'Could not request unlock.');
    } finally {
      setIsMutating(false);
    }
  }, [user, myTeam, writeAuditLog, pushToast]);

  const linkSlotToOwner = useCallback(
    async (slotNumber: number, ownerUid: string) => {
      try {
        await runConfirmedWrite(`link-slot-${slotNumber}`, 'Link Team to Slot', async () => {
          await ensureInitializedThen();
          const slot = slots.find((s) => s.slotNumber === slotNumber);
          const team = teams.find((t) => t.ownerUid === ownerUid);
          if (!slot) throw new Error('Slot not found.');
          if (!team) throw new Error('Verified team not found for this user.');

          const batch = writeBatch(db);
          batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'slots', `slot-${slotNumber}`), {
            playerName: sanitizeText(team.fullName, 60),
            clubName: sanitizeText(team.clubName, 80),
            ownerUid: team.ownerUid,
            teamRating: team.teamRating,
            verified: team.verificationStatus === 'approved' || team.verificationStatus === 'ai_verified',
            isSeeded: false,
            status: 'filled',
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'teams', ownerUid), {
            assignedSlotNumber: slotNumber,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'users', ownerUid), {
            assignedSlotNumber: slotNumber,
            updatedAt: serverTimestamp(),
          });

          await batch.commit();
          await authorizeSquadViewersForSlot(slotNumber, ownerUid);
          await writeAuditLog(
            'admin',
            'Link Team to Slot',
            `Assigned ${team.clubName} (${ownerUid}) to Slot #${slotNumber}.`
          );
          pushToast('success', `Linked ${team.clubName} to Group ${slot.groupId} · Slot #${slotNumber}.`);
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to link slot.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, slots, teams, authorizeSquadViewersForSlot, writeAuditLog, pushToast]
  );

  const approveTeamVerification = useCallback(
    async (ownerUid: string, assignSlotNumber?: number) => {
      try {
        await runConfirmedWrite(`approve-team-${ownerUid}`, 'Approve Team Verification', async () => {
          await ensureInitializedThen();
          const team = teams.find((t) => t.ownerUid === ownerUid);
          if (!team) throw new Error('Team not found.');

          let finalSlot =
            assignSlotNumber && assignSlotNumber > 0
              ? assignSlotNumber
              : team.assignedSlotNumber;

          if (finalSlot === 0) {
            const pendingReg = registrations.find(
              (r) => r.submittedByUid === ownerUid && r.status === 'pending'
            );
            const vacantOrdered = slots
              .filter((s) => s.status === 'vacant')
              .sort((a, b) => a.slotNumber - b.slotNumber);
            const matched =
              (pendingReg && pendingReg.preferredGroup !== 'ANY'
                ? vacantOrdered.find((s) => s.groupId === pendingReg.preferredGroup)
                : undefined) || vacantOrdered[0];
            finalSlot = matched ? matched.slotNumber : 0;
          }

          const targetSlot = finalSlot > 0 ? slots.find((s) => s.slotNumber === finalSlot) : undefined;
          const pendingReg = registrations.find(
            (r) => r.submittedByUid === ownerUid && r.status === 'pending'
          );

          await runTransaction(db, async (tx) => {
            const teamRef = doc(db, 'tournaments', TOURNAMENT_ID, 'teams', ownerUid);
            const slotRef = finalSlot > 0 ? doc(db, 'tournaments', TOURNAMENT_ID, 'slots', `slot-${finalSlot}`) : null;
            const userRef = doc(db, 'users', ownerUid);
            const regRef = pendingReg
              ? doc(db, 'tournaments', TOURNAMENT_ID, 'registrations', pendingReg.id)
              : null;

            const [teamSnap, slotSnap, userSnap, regSnap] = await Promise.all([
              tx.get(teamRef),
              slotRef ? tx.get(slotRef) : Promise.resolve(null),
              tx.get(userRef),
              regRef ? tx.get(regRef) : Promise.resolve(null),
            ]);

            if (!teamSnap.exists()) throw new Error('Team record not found.');
            if (slotSnap && slotSnap.exists()) {
              const liveSlot = slotSnap.data() as ParticipantSlot;
              if (liveSlot.status === 'filled' && liveSlot.ownerUid && liveSlot.ownerUid !== ownerUid) {
                throw new Error(`Slot #${finalSlot} is already occupied by ${liveSlot.playerName}.`);
              }
            }

            tx.update(teamRef, {
              verificationStatus: 'approved',
              locked: true,
              assignedSlotNumber: finalSlot,
              updatedAt: serverTimestamp(),
            });

            if (finalSlot > 0 && slotRef && targetSlot) {
              tx.update(slotRef, {
                playerName: sanitizeText(team.fullName, 60),
                clubName: sanitizeText(team.clubName, 80),
                ownerUid,
                teamRating: team.teamRating,
                verified: true,
                isSeeded: false,
                status: 'filled',
                updatedAt: serverTimestamp(),
              });

              if (userSnap.exists()) {
                tx.update(userRef, {
                  assignedSlotNumber: finalSlot,
                  updatedAt: serverTimestamp(),
                });
              }

              if (regRef && regSnap?.exists()) {
                tx.update(regRef, {
                  status: 'approved',
                  allocatedSlotNumber: finalSlot,
                  updatedAt: serverTimestamp(),
                });
              }

              const actId = `act-${Date.now()}`;
              tx.set(doc(db, 'tournaments', TOURNAMENT_ID, 'activity', actId), {
                category: 'participant',
                message: `${team.fullName} (${team.clubName}) verified and assigned to Group ${targetSlot.groupId} (Slot #${finalSlot}).`,
                actorName: actorLabel,
                visibility: 'public',
                createdAt: serverTimestamp(),
              });
            }
          });

          if (finalSlot > 0) {
            await authorizeSquadViewersForSlot(finalSlot, ownerUid);
          }
          await writeAuditLog(
            'verification',
            'Approve Team',
            `Approved & locked club "${team.clubName}" (UID ${ownerUid})${
              finalSlot > 0 ? ` in Slot #${finalSlot}` : ''
            }.`
          );
          pushToast(
            'success',
            finalSlot > 0 && targetSlot
              ? `Approved "${team.clubName}" and assigned to Group ${targetSlot.groupId} · Slot #${finalSlot}.`
              : `Approved and locked team "${team.clubName}".`
          );
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Approval failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, teams, slots, registrations, actorLabel, authorizeSquadViewersForSlot, writeAuditLog, pushToast]
  );

  const rejectTeamVerification = useCallback(
    async (ownerUid: string, reason: string) => {
      try {
        await runConfirmedWrite(`reject-team-${ownerUid}`, 'Reject Team Verification', async () => {
          await ensureInitializedThen();
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'teams', ownerUid), {
            verificationStatus: 'rejected',
            locked: false,
            aiNotes: sanitizeText(reason || 'Rejected by tournament administrator.', 240),
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog('verification', 'Reject Team', `Rejected team ${ownerUid}: ${reason}`);
          pushToast('info', 'Team verification rejected.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Rejection failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const unlockTeamIdentity = useCallback(
    async (ownerUid: string) => {
      try {
        await runConfirmedWrite(`unlock-team-${ownerUid}`, 'Unlock Team Identity', async () => {
          await ensureInitializedThen();
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'teams', ownerUid), {
            verificationStatus: 'pending',
            locked: false,
            aiNotes: 'Unlocked by Administrator for re-verification.',
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog('verification', 'Unlock Team Identity', `Unlocked team ${ownerUid} for re-verification.`);
          pushToast('info', 'Team unlocked for new verification upload.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unlock failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const suspendUserAccount = useCallback(
    async (ownerUid: string, suspended: boolean) => {
      try {
        await runConfirmedWrite(`suspend-${ownerUid}`, suspended ? 'Suspend Account' : 'Restore Account', async () => {
          await ensureInitializedThen();
          await updateDoc(doc(db, 'users', ownerUid), {
            accountStatus: suspended ? 'suspended' : 'active',
            updatedAt: serverTimestamp(),
          });
          await writeAuditLog(
            'security',
            suspended ? 'Suspend Account' : 'Restore Account',
            `${suspended ? 'Suspended' : 'Restored'} user account ${ownerUid}.`
          );
          pushToast('info', suspended ? 'Account suspended.' : 'Account restored to active.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Account update failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, writeAuditLog, pushToast]
  );

  const createOrSyncMatchRoom = useCallback(
    async (fixtureId: string) => {
      setIsMutating(true);
      try {
        await ensureInitializedThen();
        const fix = fixtures.find((f) => f.id === fixtureId);
        if (!fix) throw new Error('Fixture not found.');
        const homeSlot = slots.find((s) => s.slotNumber === fix.homeSlotNumber);
        const awaySlot = slots.find((s) => s.slotNumber === fix.awaySlotNumber);
        if (!homeSlot?.ownerUid || !awaySlot?.ownerUid) {
          throw new Error('Both participants must have linked user accounts before opening a private Match Room.');
        }

        const token = await user!.getIdToken();
        const codeRes = await fetch('/api/match-room/generate-code', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Admin-Session': adminSessionTokenRef.current || '',
          },
        });
        const codePayload = (await codeRes.json().catch(() => ({}))) as {
          friendMatchCode?: string;
          error?: string;
        };
        if (!codeRes.ok || !codePayload.friendMatchCode) {
          throw new Error(codePayload.error || 'Administrator authorization required to generate match codes.');
        }
        const friendMatchCode = codePayload.friendMatchCode;

        // Authorize both participants to view each other's squad screenshots
        const t1 = teams.find((t) => t.ownerUid === homeSlot.ownerUid);
        const t2 = teams.find((t) => t.ownerUid === awaySlot.ownerUid);
        if (t1?.squadEvidenceId) {
          await fetch('/api/evidence/authorize-viewer', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Admin-Session': adminSessionTokenRef.current || '',
            },
            body: JSON.stringify({ evidenceId: t1.squadEvidenceId, viewerUid: awaySlot.ownerUid }),
          }).catch(() => {});
        }
        if (t2?.squadEvidenceId) {
          await fetch('/api/evidence/authorize-viewer', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Admin-Session': adminSessionTokenRef.current || '',
            },
            body: JSON.stringify({ evidenceId: t2.squadEvidenceId, viewerUid: homeSlot.ownerUid }),
          }).catch(() => {});
        }

        await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), {
          fixtureId,
          roundLabel: `Group ${fix.groupId} · Matchday ${fix.matchday}`,
          participantOneUid: homeSlot.ownerUid,
          participantTwoUid: awaySlot.ownerUid,
          participantOneSlot: homeSlot.slotNumber,
          participantTwoSlot: awaySlot.slotNumber,
          friendMatchCode,
          matchStatus: 'awaiting_check',
          playerOneConfirmed: false,
          playerOneConfirmedAt: '',
          playerTwoConfirmed: false,
          playerTwoConfirmedAt: '',
          reportReason: '',
          reportedByUid: '',
          updatedAt: serverTimestamp(),
        });

        await emitNotification(
          'new_fixture',
          `Match Room Ready · Group ${fix.groupId}`,
          `${homeSlot.playerName} vs ${awaySlot.playerName} private Match Room is open (Code: ${friendMatchCode}).`,
          homeSlot.ownerUid,
          fixtureId,
          'private'
        );
        await emitNotification(
          'new_fixture',
          `Match Room Ready · Group ${fix.groupId}`,
          `${homeSlot.playerName} vs ${awaySlot.playerName} private Match Room is open (Code: ${friendMatchCode}).`,
          awaySlot.ownerUid,
          fixtureId,
          'private'
        );

        await writeAuditLog('match_room', 'Create Match Room', `Opened private Match Room for ${fixtureId}.`);
        pushToast('success', `Private Match Room created for ${homeSlot.playerName} vs ${awaySlot.playerName}.`);
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to create match room.');
      } finally {
        setIsMutating(false);
      }
    },
    [ensureInitializedThen, fixtures, slots, teams, user, emitNotification, writeAuditLog, pushToast]
  );

  const createRoomsForAllReadyFixtures = useCallback(async () => {
    setIsMutating(true);
    try {
      await ensureInitializedThen();
      const readyFixtures = fixtures.filter((f) => {
        if (matchRooms.some((r) => r.fixtureId === f.id)) return false;
        const h = slots.find((s) => s.slotNumber === f.homeSlotNumber);
        const a = slots.find((s) => s.slotNumber === f.awaySlotNumber);
        return Boolean(h?.ownerUid && a?.ownerUid);
      });
      if (readyFixtures.length === 0) {
        pushToast('info', 'All linked fixtures already have active Private Match Rooms.');
        return;
      }
      const token = await user!.getIdToken();
      let createdCount = 0;
      for (const fix of readyFixtures) {
        const homeSlot = slots.find((s) => s.slotNumber === fix.homeSlotNumber)!;
        const awaySlot = slots.find((s) => s.slotNumber === fix.awaySlotNumber)!;
        const codeRes = await fetch('/api/match-room/generate-code', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Admin-Session': adminSessionTokenRef.current || '',
          },
        });
        const codePayload = (await codeRes.json().catch(() => ({}))) as { friendMatchCode?: string };
        if (!codeRes.ok || !codePayload.friendMatchCode) continue;

        const t1 = teams.find((t) => t.ownerUid === homeSlot.ownerUid);
        const t2 = teams.find((t) => t.ownerUid === awaySlot.ownerUid);
        if (t1?.squadEvidenceId && awaySlot.ownerUid) {
          await fetch('/api/evidence/authorize-viewer', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Admin-Session': adminSessionTokenRef.current || '',
            },
            body: JSON.stringify({ evidenceId: t1.squadEvidenceId, viewerUid: awaySlot.ownerUid }),
          }).catch(() => {});
        }
        if (t2?.squadEvidenceId && homeSlot.ownerUid) {
          await fetch('/api/evidence/authorize-viewer', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Admin-Session': adminSessionTokenRef.current || '',
            },
            body: JSON.stringify({ evidenceId: t2.squadEvidenceId, viewerUid: homeSlot.ownerUid }),
          }).catch(() => {});
        }

        await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fix.id), {
          fixtureId: fix.id,
          roundLabel: `Group ${fix.groupId} · Matchday ${fix.matchday}`,
          participantOneUid: homeSlot.ownerUid!,
          participantTwoUid: awaySlot.ownerUid!,
          participantOneSlot: homeSlot.slotNumber,
          participantTwoSlot: awaySlot.slotNumber,
          friendMatchCode: codePayload.friendMatchCode,
          matchStatus: 'awaiting_check',
          playerOneConfirmed: false,
          playerOneConfirmedAt: '',
          playerTwoConfirmed: false,
          playerTwoConfirmedAt: '',
          reportReason: '',
          reportedByUid: '',
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
      await writeAuditLog(
        'match_room',
        'Batch Generate Match Rooms',
        `Opened ${createdCount} Private Match Rooms for linked fixtures.`
      );
      pushToast('success', `Generated ${createdCount} Private Match Room${createdCount === 1 ? '' : 's'}.`);
    } catch (error) {
      pushToast('error', error instanceof Error ? error.message : 'Unable to batch generate rooms.');
    } finally {
      setIsMutating(false);
    }
  }, [ensureInitializedThen, fixtures, matchRooms, slots, teams, user, writeAuditLog, pushToast]);

  const regenerateMatchCode = useCallback(
    async (fixtureId: string) => {
      setIsMutating(true);
      try {
        await ensureInitializedThen();
        const token = await user!.getIdToken();
        const codeRes = await fetch('/api/match-room/generate-code', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Admin-Session': adminSessionTokenRef.current || '',
          },
        });
        const codePayload = (await codeRes.json().catch(() => ({}))) as {
          friendMatchCode?: string;
          error?: string;
        };
        if (!codeRes.ok || !codePayload.friendMatchCode) {
          throw new Error(codePayload.error || 'Administrator authorization required to regenerate codes.');
        }
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), {
          friendMatchCode: codePayload.friendMatchCode,
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog('match_room', 'Regenerate Match Code', `Generated new Friend Match code for ${fixtureId}.`);
        pushToast('success', 'New Friend Match code generated.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to regenerate code.');
      } finally {
        setIsMutating(false);
      }
    },
    [ensureInitializedThen, user, writeAuditLog, pushToast]
  );

  const updateRoomFriendMatchCode = useCallback(
    async (fixtureId: string, code: string) => {
      if (!user) return;
      const cleanCode = sanitizeText(code.toUpperCase(), 32);
      if (cleanCode.length < 4) {
        pushToast('error', 'Enter a valid DLS 27 Friend Match code (at least 4 characters).');
        return;
      }
      const room = matchRooms.find((r) => r.fixtureId === fixtureId);
      if (!room) return;
      if (room.participantOneUid !== user.uid && room.participantTwoUid !== user.uid && !isAdmin) {
        pushToast('error', 'Only assigned players or an administrator can update this match code.');
        return;
      }
      setIsMutating(true);
      try {
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), {
          friendMatchCode: cleanCode,
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          'match_room',
          'Set Friend Match Code',
          `${user.email || user.uid} set DLS Friend Match code ${cleanCode} on ${fixtureId}.`
        );
        pushToast('success', `DLS Friend Match code "${cleanCode}" saved.`);
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to save Friend Match code.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, matchRooms, isAdmin, writeAuditLog, pushToast]
  );

  const confirmOpponentTeamInMatchRoom = useCallback(
    async (fixtureId: string) => {
      if (!user) return;
      const room = matchRooms.find((r) => r.fixtureId === fixtureId);
      if (!room) return;
      const nowIso = new Date().toISOString();
      setIsMutating(true);
      try {
        const isP1 = room.participantOneUid === user.uid;
        const isP2 = room.participantTwoUid === user.uid;
        if (!isP1 && !isP2) throw new Error('You are not assigned to this match room.');

        const bothConfirmed =
          (isP1 && room.playerTwoConfirmed) || (isP2 && room.playerOneConfirmed);

        const patch: Record<string, unknown> = isP1
          ? {
              playerOneConfirmed: true,
              playerOneConfirmedAt: nowIso,
              matchStatus: bothConfirmed ? 'confirmed' : room.matchStatus,
              updatedAt: serverTimestamp(),
            }
          : {
              playerTwoConfirmed: true,
              playerTwoConfirmedAt: nowIso,
              matchStatus: bothConfirmed ? 'confirmed' : room.matchStatus,
              updatedAt: serverTimestamp(),
            };

        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), patch);
        const oppUid = isP1 ? room.participantTwoUid : room.participantOneUid;
        await emitNotification(
          'opponent_confirmation',
          'Opponent Lineup Confirmed',
          `${actorLabel} confirmed your registered squad in ${room.roundLabel}. Ready to play!`,
          oppUid,
          fixtureId,
          'private'
        );
        await writeAuditLog('match_room', 'Pre-Match Team Confirmed', `${user.uid} confirmed opponent in ${fixtureId}.`);
        pushToast('success', 'Opponent team confirmed with timestamp.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Confirmation failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, matchRooms, actorLabel, emitNotification, writeAuditLog, pushToast]
  );

  const reportOpponentInMatchRoom = useCallback(
    async (fixtureId: string, reason: string) => {
      if (!user) return;
      const cleanReason = sanitizeText(reason, 240);
      if (cleanReason.length < 4) {
        pushToast('error', 'Describe what looked suspicious about the opponent squad.');
        return;
      }
      setIsMutating(true);
      try {
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), {
          matchStatus: 'reported',
          reportReason: cleanReason,
          reportedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
        await emitNotification(
          'disputed_match',
          'Pre-Match Lineup Reported',
          `${actorLabel} flagged ${fixtureId}: ${cleanReason}`,
          'admin',
          fixtureId,
          'private'
        );
        await writeAuditLog(
          'match_room',
          'Opponent Team Reported',
          `Match ${fixtureId} reported by ${user.uid}: ${cleanReason}`
        );
        pushToast('info', 'Match flagged for Administrator review.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Report failed.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, actorLabel, emitNotification, writeAuditLog, pushToast]
  );

  const submitMatchScoreboard = useCallback(
    async (fixtureId: string, scoreboardImageBase64: string) => {
      if (!user) throw new Error('Please sign in first.');
      const room = matchRooms.find((r) => r.fixtureId === fixtureId);
      if (!room) throw new Error('Match Room not found.');
      if (room.participantOneUid !== user.uid && room.participantTwoUid !== user.uid && !isAdmin) {
        throw new Error('Only assigned match participants can submit scores.');
      }
      const alreadyApproved = matchSubmissions.some(
        (s) => s.fixtureId === fixtureId && s.adminApprovalStatus === 'approved'
      );
      if (alreadyApproved) {
        throw new Error('An official result has already been approved for this match.');
      }

      const teamOne = teams.find((t) => t.ownerUid === room.participantOneUid);
      const teamTwo = teams.find((t) => t.ownerUid === room.participantTwoUid);
      const slotOne = slots.find((s) => s.slotNumber === room.participantOneSlot);
      const slotTwo = slots.find((s) => s.slotNumber === room.participantTwoSlot);

      const expectedClubOne = teamOne?.clubName || slotOne?.clubName || slotOne?.playerName || '';
      const expectedClubTwo = teamTwo?.clubName || slotTwo?.clubName || slotTwo?.playerName || '';
      const opponentUid =
        room.participantOneUid === user.uid
          ? room.participantTwoUid
          : room.participantTwoUid === user.uid
            ? room.participantOneUid
            : '';

      setIsMutating(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/ai/verify-scoreboard', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            scoreboardImageBase64,
            expectedClubOne,
            expectedClubTwo,
            fixtureId,
            opponentUid,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error((data as { error?: string }).error || 'AI scoreboard verification failed.');
        }

        const result = data as {
          scoreboardEvidenceId: string;
          aiVerificationStatus: 'ai_verified' | 'flagged_suspicious' | 'rejected_unclear';
          confidence: number;
          extractedClubOne: string;
          extractedClubTwo: string;
          extractedScoreOne: number;
          extractedScoreTwo: number;
          notes: string;
        };

        // Mirror scoreboard screenshot to Firebase Storage when configured
        const storageMirror = await tryMirrorToFirebaseStorage(
          user.uid,
          result.scoreboardEvidenceId,
          scoreboardImageBase64
        );
        setFirebaseStorageStatus(storageMirror.uploaded ? 'connected' : 'vault_fallback');

        const subId = `sub-${fixtureId}-${Date.now()}`;
        await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions', subId), {
          fixtureId,
          submittedByUid: user.uid,
          opponentUid,
          scoreboardEvidenceId: result.scoreboardEvidenceId,
          extractedClubOne: sanitizeText(result.extractedClubOne, 80),
          extractedClubTwo: sanitizeText(result.extractedClubTwo, 80),
          extractedScoreOne: result.extractedScoreOne,
          extractedScoreTwo: result.extractedScoreTwo,
          aiVerificationStatus: result.aiVerificationStatus,
          verificationConfidence: result.confidence,
          aiNotes: sanitizeText(result.notes || result.aiVerificationStatus, 240),
          adminApprovalStatus: 'pending_admin',
          opponentConfirmationStatus: 'pending_opponent',
          opponentConfirmedByUid: '',
          opponentConfirmedAt: '',
          disputeReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', fixtureId), {
          matchStatus: 'submitted',
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        if (opponentUid) {
          await emitNotification(
            'submitted_result',
            'Confirm Submitted Match Result',
            `${actorLabel} submitted ${result.extractedScoreOne}-${result.extractedScoreTwo} for ${room.roundLabel}. Confirm or dispute in Match Rooms.`,
            opponentUid,
            fixtureId,
            'private'
          );
        }
        await emitNotification(
          'submitted_result',
          'Scoreboard Submission Pending Review',
          `${actorLabel} submitted ${result.extractedScoreOne}-${result.extractedScoreTwo} (${result.aiVerificationStatus}) for ${fixtureId}.`,
          'admin',
          fixtureId,
          'private'
        );

        await writeAuditLog(
          'result',
          'Scoreboard Submitted',
          `Fixture ${fixtureId}: AI status ${result.aiVerificationStatus} (${result.extractedScoreOne}-${result.extractedScoreTwo}, ${result.confidence}%).`
        );

        if (result.aiVerificationStatus === 'ai_verified') {
          pushToast('success', 'Scoreboard AI VERIFIED! Waiting for opponent confirmation & Admin approval.');
        } else {
          pushToast('error', result.notes || 'Scoreboard flagged. Upload a clearer screenshot or await admin review.');
        }

        return result;
      } finally {
        setIsMutating(false);
      }
    },
    [
      user,
      matchRooms,
      isAdmin,
      matchSubmissions,
      teams,
      slots,
      actorLabel,
      emitNotification,
      writeAuditLog,
      pushToast,
    ]
  );

  const confirmMatchSubmission = useCallback(
    async (submissionId: string) => {
      if (!user) return;
      const sub = matchSubmissions.find((s) => s.id === submissionId);
      if (!sub) return;
      if (sub.submittedByUid === user.uid) {
        pushToast('error', 'The submitting player cannot self-confirm; only the opponent confirms.');
        return;
      }
      setIsMutating(true);
      try {
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions', submissionId), {
          opponentConfirmationStatus: 'confirmed_by_opponent',
          opponentConfirmedByUid: user.uid,
          opponentConfirmedAt: new Date().toISOString(),
          disputeReason: '',
          updatedAt: serverTimestamp(),
        });
        await emitNotification(
          'opponent_confirmation',
          'Opponent Confirmed Match Score',
          `${actorLabel} confirmed ${sub.extractedScoreOne}-${sub.extractedScoreTwo} for ${sub.fixtureId}. Ready for Admin finalization.`,
          'admin',
          sub.fixtureId,
          'private'
        );
        await writeAuditLog(
          'result',
          'Opponent Confirmed Result',
          `${user.email || user.uid} confirmed submission ${submissionId} (${sub.extractedScoreOne}-${sub.extractedScoreTwo}).`
        );
        pushToast('success', 'Match score confirmed! Awaiting Administrator final approval.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to confirm score.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, matchSubmissions, actorLabel, emitNotification, writeAuditLog, pushToast]
  );

  const disputeMatchSubmission = useCallback(
    async (submissionId: string, reason: string) => {
      if (!user) return;
      const sub = matchSubmissions.find((s) => s.id === submissionId);
      if (!sub) return;
      const cleanReason = sanitizeText(reason, 240);
      if (cleanReason.length < 4) {
        pushToast('error', 'Provide a brief reason describing the score dispute.');
        return;
      }
      setIsMutating(true);
      try {
        await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions', submissionId), {
          opponentConfirmationStatus: 'disputed_by_opponent',
          opponentConfirmedByUid: user.uid,
          opponentConfirmedAt: new Date().toISOString(),
          disputeReason: cleanReason,
          updatedAt: serverTimestamp(),
        });
        await emitNotification(
          'disputed_match',
          'Match Score Disputed by Opponent',
          `${actorLabel} disputed ${sub.fixtureId} (${sub.extractedScoreOne}-${sub.extractedScoreTwo}): ${cleanReason}`,
          'admin',
          sub.fixtureId,
          'private'
        );
        await writeAuditLog(
          'result',
          'Dispute Match Result',
          `${user.email || user.uid} disputed ${submissionId}: ${cleanReason}`
        );
        pushToast('info', 'Dispute recorded and sent to Administrator for review.');
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Unable to submit dispute.');
      } finally {
        setIsMutating(false);
      }
    },
    [user, matchSubmissions, actorLabel, emitNotification, writeAuditLog, pushToast]
  );

  const approveMatchSubmission = useCallback(
    async (submissionId: string) => {
      try {
        await runConfirmedWrite(`approve-sub-${submissionId}`, 'Approve Scoreboard Submission', async () => {
          await ensureInitializedThen();
          const sub = matchSubmissions.find((s) => s.id === submissionId);
          if (!sub) throw new Error('Submission not found.');
          if (sub.adminApprovalStatus === 'rejected') {
            throw new Error('Rejected submissions cannot be applied to tournament standings.');
          }
          const fix = fixtures.find((f) => f.id === sub.fixtureId);
          if (!fix) throw new Error('Associated fixture not found.');
          const room = matchRooms.find((r) => r.fixtureId === fix.id);

          const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
          const subRef = doc(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions', submissionId);
          const fixRef = doc(db, 'tournaments', TOURNAMENT_ID, 'fixtures', fix.id);
          const roomRef = room ? doc(db, 'tournaments', TOURNAMENT_ID, 'matchRooms', room.id) : null;

          const touchingR16 = knockoutMatches.filter(
            (k) =>
              k.round === 'R16' &&
              (k.homeSeedLabel.startsWith(fix.groupId) || k.awaySeedLabel.startsWith(fix.groupId))
          );
          const r16Refs = touchingR16.map((m) => doc(db, 'tournaments', TOURNAMENT_ID, 'knockout', m.id));

          await runTransaction(db, async (tx) => {
            const [tournamentSnap, subSnap, fixSnap, roomSnap, ...r16Snaps] = await Promise.all([
              tx.get(tournamentRef),
              tx.get(subRef),
              tx.get(fixRef),
              roomRef ? tx.get(roomRef) : Promise.resolve(null),
              ...r16Refs.map((ref) => tx.get(ref)),
            ]);

            if (!subSnap.exists()) throw new Error('Submission no longer exists.');
            const liveSub = subSnap.data() as MatchSubmission;
            if (liveSub.adminApprovalStatus === 'rejected') {
              throw new Error('Rejected submissions cannot be applied to tournament standings.');
            }
            if (!fixSnap.exists()) throw new Error('Associated fixture not found.');

            const liveSettings = tournamentSnap.exists()
              ? (tournamentSnap.data() as TournamentSettings)
              : settings;

            tx.update(subRef, {
              adminApprovalStatus: 'approved',
              updatedAt: serverTimestamp(),
            });
            tx.update(fixRef, {
              homeScore: liveSub.extractedScoreOne,
              awayScore: liveSub.extractedScoreTwo,
              status: 'completed',
              matchPhase: 'completed',
              notes: `AI Verified (${liveSub.verificationConfidence}%) & Admin Approved`,
              updatedAt: serverTimestamp(),
            });
            if (roomRef && roomSnap?.exists()) {
              tx.update(roomRef, {
                matchStatus: 'completed',
                updatedAt: serverTimestamp(),
              });
            }

            const simulatedFixtures = fixtures.map((f) =>
              f.id === fix.id
                ? {
                    ...f,
                    homeScore: liveSub.extractedScoreOne,
                    awayScore: liveSub.extractedScoreTwo,
                    status: 'completed' as const,
                  }
                : f
            );
            if (isGroupCompleted(fix.groupId, slots, simulatedFixtures)) {
              const nextLocked = Array.from(new Set([...(liveSettings.lockedGroups || []), fix.groupId]));
              tx.update(tournamentRef, {
                lockedGroups: nextLocked,
                updatedAt: serverTimestamp(),
              });
              const freshStandings = computeGroupStandings(
                slots,
                simulatedFixtures,
                { ...liveSettings, lockedGroups: nextLocked },
                effectiveDisciplinaryRecords
              );
              r16Snaps.forEach((r16Snap, idx) => {
                if (!r16Snap.exists()) return;
                const matchMeta = touchingR16[idx];
                const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
                if (matchMeta.homeSeedLabel.startsWith(fix.groupId)) {
                  patch.homeSlotNumber = resolveSeedLabelToSlot(matchMeta.homeSeedLabel, freshStandings, false);
                }
                if (matchMeta.awaySeedLabel.startsWith(fix.groupId)) {
                  patch.awaySlotNumber = resolveSeedLabelToSlot(matchMeta.awaySeedLabel, freshStandings, false);
                }
                tx.update(r16Refs[idx], patch);
              });
            }
          });

          const homeName =
            slots.find((s) => s.slotNumber === fix.homeSlotNumber)?.playerName || sub.extractedClubOne;
          const awayName =
            slots.find((s) => s.slotNumber === fix.awaySlotNumber)?.playerName || sub.extractedClubTwo;

          await emitNotification(
            'approved_result',
            `Verified Result · Group ${fix.groupId}`,
            `${homeName} ${sub.extractedScoreOne} - ${sub.extractedScoreTwo} ${awayName} approved into official standings.`,
            'all',
            fix.id,
            'public'
          );

          await logActivity(
            'result',
            `Verified Group ${fix.groupId} result: ${sub.extractedScoreOne} - ${sub.extractedScoreTwo} (${fix.id}).`
          );
          await writeAuditLog(
            'result',
            'Approve AI Submission',
            `Approved submission ${submissionId} for ${fix.id} (${sub.extractedScoreOne}-${sub.extractedScoreTwo}).`
          );
          pushToast('success', 'Match result approved and standings updated!');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Approval failed.');
      }
    },
    [
      runConfirmedWrite,
      ensureInitializedThen,
      matchSubmissions,
      fixtures,
      matchRooms,
      knockoutMatches,
      slots,
      settings,
      effectiveDisciplinaryRecords,
      emitNotification,
      logActivity,
      writeAuditLog,
      pushToast,
    ]
  );

  const rejectMatchSubmission = useCallback(
    async (submissionId: string, reason: string) => {
      try {
        await runConfirmedWrite(`reject-sub-${submissionId}`, 'Reject Scoreboard Submission', async () => {
          await ensureInitializedThen();
          const sub = matchSubmissions.find((s) => s.id === submissionId);
          await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'matchSubmissions', submissionId), {
            adminApprovalStatus: 'rejected',
            aiNotes: sanitizeText(reason || 'Rejected by Administrator.', 240),
            updatedAt: serverTimestamp(),
          });
          if (sub) {
            await emitNotification(
              'disputed_match',
              'Match Submission Rejected',
              `Scoreboard for ${sub.fixtureId} was rejected (${sanitizeText(reason || 'Requires valid rematch/screenshot', 140)}). Standings unchanged.`,
              sub.submittedByUid,
              sub.fixtureId,
              'private'
            );
          }
          await writeAuditLog('security', 'Reject Match Submission', `Rejected ${submissionId}: ${reason}`);
          pushToast('info', 'Submission rejected. Standings remain unchanged.');
        });
      } catch (error) {
        pushToast('error', error instanceof Error ? error.message : 'Rejection failed.');
      }
    },
    [runConfirmedWrite, ensureInitializedThen, matchSubmissions, emitNotification, writeAuditLog, pushToast]
  );

  const value: TournamentContextValue = {
    user,
    authReady,
    isAdmin,
    isBootstrappedAdmin,
    adminSessionToken,
    adminSessionActive,
    adminSessionRole,
    adminIdleRemainingSec,
    adminSessionMfaVerified,
    mfaResolver,
    mfaHints: mfaResolver?.hints || [],
    enrolledMfaFactors,
    pendingTotpSetup,
    userAccount,
    myTeam,
    cloudLoaded,
    cloudSeeded,
    isMutating,
    connectionStatus,
    lastSyncedAt,
    reconnectNow,
    saveStatus,
    retryLastSave,
    clearSaveStatus,
    settings: effectiveSettings,
    slots,
    fixtures: effectiveFixtures,
    knockoutMatches: effectiveKnockoutMatches,
    registrations,
    activity: effectiveActivity,
    announcements: effectiveAnnouncements,
    disciplinaryRecords: effectiveDisciplinaryRecords,
    admins,
    teams,
    usersList,
    matchRooms,
    matchSubmissions,
    notifications,
    unreadNotificationsCount,
    firebaseStorageStatus,
    auditLogs,
    standings,
    topScorers,
    stats,
    toasts,
    dismissToast,
    pushToast,
    markNotificationRead,
    markAllNotificationsRead,
    sendTournamentNotification,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    phoneOtpPendingPhone,
    playerVerificationReady,
    sendPhoneOtp,
    confirmPhoneOtpSignup,
    confirmPhoneOtpLogin,
    recoverAccountWithPhoneOtp,
    sendAccountPasswordReset,
    resetPhoneOtpFlow,
    signInAdminWithEmail,
    signInAdminWithGoogle,
    submitMfaChallenge,
    cancelMfaChallenge,
    startTotpEnrollment,
    confirmTotpEnrollment,
    cancelTotpEnrollment,
    unenrollMfaFactor,
    lockAdminSessionNow,
    resendVerificationEmail,
    refreshAuthUser,
    signOut,
    initializeTournamentInCloud,
    fillOrUpdateSlot,
    clearVacantSlot,
    saveFixtureResult,
    resetFixtureResult,
    createCustomFixture,
    updateFixtureMeta,
    updateKnockoutMeta,
    syncKnockoutFromStandings,
    saveKnockoutResult,
    resetKnockoutResult,
    submitRegistration,
    approveRegistrationAndAllocate,
    rejectRegistration,
    updateSettings,
    unlockGroupStandings,
    setTieBreakSlotOrder,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    createDisciplinaryRecord,
    updateDisciplinaryRecordStatus,
    deleteDisciplinaryRecord,
    addCoAdmin,
    removeCoAdmin,
    resetTournamentToInitialSeed,
    verifyAndRegisterTeam,
    requestTeamUnlock,
    approveTeamVerification,
    rejectTeamVerification,
    unlockTeamIdentity,
    linkSlotToOwner,
    suspendUserAccount,
    createOrSyncMatchRoom,
    createRoomsForAllReadyFixtures,
    regenerateMatchCode,
    updateRoomFriendMatchCode,
    confirmOpponentTeamInMatchRoom,
    reportOpponentInMatchRoom,
    submitMatchScoreboard,
    confirmMatchSubmission,
    disputeMatchSubmission,
    approveMatchSubmission,
    rejectMatchSubmission,
  };

  return <TournamentContext.Provider value={value}>{children}</TournamentContext.Provider>;
}

export function useTournament() {
  const ctx = useContext(TournamentContext);
  if (!ctx) {
    throw new Error('useTournament must be used within TournamentProvider');
  }
  return ctx;
}
