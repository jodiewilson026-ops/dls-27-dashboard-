import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const VAULT_DIR = path.resolve(ROOT_DIR, '.evidence_vault');
const CO_ADMINS_FILE = path.resolve(VAULT_DIR, 'co_admins.json');
const PLAYER_CREDS_FILE = path.resolve(VAULT_DIR, 'player_credentials.json');
const PLAYER_SESSIONS_FILE = path.resolve(VAULT_DIR, 'player_sessions.json');
const TEAM_LOCKS_FILE = path.resolve(VAULT_DIR, 'team_locks.json');
const SERVER_AUDIT_FILE = path.resolve(VAULT_DIR, 'server_audit.json');
const SESSION_SECRET_FILE = path.resolve(VAULT_DIR, '.session_secret');

const BOOTSTRAPPED_ADMIN_EMAIL = 'originaltribalchief016@gmail.com';
const PLAYER_COOKIE_NAME = 'dls27_player_session';
const PLAYER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const ADMIN_RESET_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const BCRYPT_ROUNDS = 12;

const ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes inactivity timeout
const ADMIN_MAX_SESSION_MS = 4 * 60 * 60 * 1000; // 4 hours absolute max session
const ADMIN_MAX_AUTH_AGE_SEC = 12 * 60 * 60; // Require Firebase auth within last 12 hours

if (!fs.existsSync(VAULT_DIR)) {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
}

function loadOrCreateSigningSecret(): string {
  const envSecret = process.env.ADMIN_SESSION_SECRET || process.env.PLAYER_SESSION_SECRET;
  if (envSecret && envSecret.trim().length >= 32) {
    return envSecret.trim();
  }
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SIGNING_SECRET = loadOrCreateSigningSecret();

const firebaseConfigPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface AuthedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string;
  username?: string;
  authMethod: 'firebase' | 'username';
  signInProvider?: string;
  authTime: number;
  mfaFactor: string | null;
}

interface AdminSessionRecord {
  jti: string;
  uid: string;
  email: string;
  role: 'head_admin' | 'co_admin';
  issuedAt: number;
  lastActivityAt: number;
  absoluteExpiresAt: number;
  mfaVerified: boolean;
}

interface CoAdminEntry {
  uid: string;
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt: string;
}

interface PlayerCredentialRecord {
  ownerUid: string;
  fullName: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  recoveryCodeHash: string;
  adminResetCodeHash: string | null;
  adminResetExpiresAt: number | null;
  mustChangePassword: boolean;
  accountStatus: 'active' | 'suspended';
  assignedSlotNumber: number;
  createdAt: string;
  updatedAt: string;
}

interface SafePlayerProfile {
  ownerUid: string;
  fullName: string;
  username: string;
  accountStatus: 'active' | 'suspended';
  mustChangePassword: boolean;
  assignedSlotNumber: number;
  createdAt: string;
  updatedAt: string;
}

interface PlayerSessionRecord {
  sid: string;
  ownerUid: string;
  username: string;
  issuedAt: number;
  expiresAt: number;
}

interface ServerTeamLockRecord {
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
  createdAt: string;
  updatedAt: string;
}

interface ServerAuditEntry {
  id: string;
  category: 'security' | 'admin' | 'verification' | 'recovery';
  action: string;
  details: string;
  actorUid: string;
  actorLabel: string;
  createdAt: string;
}

interface AuthedRequest extends Request {
  auth?: AuthedUser;
  adminSession?: AdminSessionRecord;
  playerSession?: PlayerSessionRecord;
}

interface EvidenceMeta {
  evidenceId: string;
  ownerUid: string;
  allowedUids: string[];
  kind: 'club_profile' | 'squad' | 'scoreboard';
  mimeType: string;
  ext: string;
  createdAt: string;
}

const activeAdminSessions = new Map<string, AdminSessionRecord>();
const revokedSessionIds = new Set<string>();
const failedAuthAttempts = new Map<string, { count: number; resetAt: number }>();

let cachedCustomTokenCheck: { supported: boolean; checkedAt: number; note: string } | null = null;

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as unknown;
    return Array.isArray(raw) ? (raw as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function readCoAdmins(): CoAdminEntry[] {
  return readJsonArray<CoAdminEntry>(CO_ADMINS_FILE);
}

function writeCoAdmins(entries: CoAdminEntry[]): void {
  writeJsonAtomic(CO_ADMINS_FILE, entries);
}

function readPlayerCredentials(): PlayerCredentialRecord[] {
  return readJsonArray<PlayerCredentialRecord>(PLAYER_CREDS_FILE);
}

function writePlayerCredentials(entries: PlayerCredentialRecord[]): void {
  writeJsonAtomic(PLAYER_CREDS_FILE, entries);
}

function readPlayerSessions(): PlayerSessionRecord[] {
  const now = Date.now();
  return readJsonArray<PlayerSessionRecord>(PLAYER_SESSIONS_FILE).filter((s) => s.expiresAt > now);
}

function writePlayerSessions(entries: PlayerSessionRecord[]): void {
  const now = Date.now();
  writeJsonAtomic(
    PLAYER_SESSIONS_FILE,
    entries.filter((s) => s.expiresAt > now)
  );
}

function readTeamLocks(): ServerTeamLockRecord[] {
  return readJsonArray<ServerTeamLockRecord>(TEAM_LOCKS_FILE);
}

function writeTeamLocks(entries: ServerTeamLockRecord[]): void {
  writeJsonAtomic(TEAM_LOCKS_FILE, entries);
}

function appendServerAudit(
  category: ServerAuditEntry['category'],
  action: string,
  details: string,
  actorUid: string,
  actorLabel: string
): void {
  const entries = readJsonArray<ServerAuditEntry>(SERVER_AUDIT_FILE);
  entries.unshift({
    id: `srv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    category,
    action: action.slice(0, 100),
    details: details.slice(0, 300),
    actorUid: actorUid.slice(0, 128),
    actorLabel: actorLabel.slice(0, 120),
    createdAt: new Date().toISOString(),
  });
  writeJsonAtomic(SERVER_AUDIT_FILE, entries.slice(0, 300));
}

function toSafePlayerProfile(record: PlayerCredentialRecord): SafePlayerProfile {
  return {
    ownerUid: record.ownerUid,
    fullName: record.fullName,
    username: record.username,
    accountStatus: record.accountStatus,
    mustChangePassword: Boolean(record.mustChangePassword),
    assignedSlotNumber: Number(record.assignedSlotNumber) || 0,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9_.-]{3,24}$/.test(username);
}

function isStrongPasswordServer(password: string): boolean {
  return (
    typeof password === 'string' &&
    password.length >= 8 &&
    password.length <= 128 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSegmentCode(prefix: string, groups = 3, groupLen = 4): string {
  const parts: string[] = [prefix];
  for (let g = 0; g < groups; g += 1) {
    let seg = '';
    for (let i = 0; i < groupLen; i += 1) {
      seg += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    }
    parts.push(seg);
  }
  return parts.join('-');
}

function normalizeRecoveryCodeInput(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function getPlayerCookieOptions(req: Request) {
  const protoHeader = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isHttps = Boolean(req.secure || protoHeader === 'https');
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
    maxAge: PLAYER_SESSION_TTL_MS,
  };
}

function signHmacToken(payloadObj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyHmacToken<T>(token: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, providedSig] = parts;
  if (!payload || !/^[0-9a-f]{64}$/i.test(providedSig)) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('hex');

  const bufProvided = Buffer.from(providedSig, 'hex');
  const bufExpected = Buffer.from(expectedSig, 'hex');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}

function createPlayerSessionCookie(req: Request, res: Response, account: PlayerCredentialRecord): PlayerSessionRecord {
  const now = Date.now();
  const sid = crypto.randomUUID();
  const record: PlayerSessionRecord = {
    sid,
    ownerUid: account.ownerUid,
    username: account.username,
    issuedAt: now,
    expiresAt: now + PLAYER_SESSION_TTL_MS,
  };
  const sessions = readPlayerSessions();
  sessions.push(record);
  writePlayerSessions(sessions);

  const signedCookie = signHmacToken({
    sid: record.sid,
    uid: record.ownerUid,
    iat: record.issuedAt,
  });
  res.cookie(PLAYER_COOKIE_NAME, signedCookie, getPlayerCookieOptions(req));
  return record;
}

function clearPlayerSessionCookie(req: Request, res: Response): void {
  const opts = getPlayerCookieOptions(req);
  res.clearCookie(PLAYER_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    ...(opts.partitioned ? { partitioned: true } : {}),
    path: '/',
  });
}

function revokeAllPlayerSessionsForUid(ownerUid: string): void {
  const sessions = readPlayerSessions().filter((s) => s.ownerUid !== ownerUid);
  writePlayerSessions(sessions);
}

function resolveCookiePlayerSession(
  req: Request
): { session: PlayerSessionRecord; account: PlayerCredentialRecord } | null {
  const cookies = parseCookies(req);
  const raw = cookies[PLAYER_COOKIE_NAME];
  if (!raw) return null;
  const parsed = verifyHmacToken<{ sid?: string; uid?: string; iat?: number }>(raw);
  if (!parsed?.sid || !parsed?.uid) return null;

  const sessions = readPlayerSessions();
  const sess = sessions.find((s) => s.sid === parsed.sid && s.ownerUid === parsed.uid);
  if (!sess || sess.expiresAt <= Date.now()) return null;

  const account = readPlayerCredentials().find((a) => a.ownerUid === sess.ownerUid);
  if (!account) return null;
  return { session: sess, account };
}

function verifySameOriginForCookieMutation(req: Request, res: Response): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const reqHost = req.headers.host;
    if (reqHost && originHost === reqHost) return true;
    if (process.env.APP_URL) {
      const appHost = new URL(process.env.APP_URL).host;
      if (originHost === appHost) return true;
    }
  } catch {
    // fall through to rejection
  }
  res.status(403).json({ error: 'Cross-origin request rejected.' });
  return false;
}

function checkRateLimit(bucketKey: string, maxAttempts = 25, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = failedAuthAttempts.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    return true;
  }
  return entry.count < maxAttempts;
}

function recordFailedAttempt(bucketKey: string, windowMs = 5 * 60 * 1000): void {
  const now = Date.now();
  const entry = failedAuthAttempts.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    failedAuthAttempts.set(bucketKey, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(bucketKey: string): void {
  failedAuthAttempts.delete(bucketKey);
}

async function tryMintFirebaseCustomToken(
  ownerUid: string,
  username: string
): Promise<{
  firebaseCustomToken: string | null;
  customTokenSupported: boolean;
  customTokenNote: string;
}> {
  const now = Date.now();
  if (
    cachedCustomTokenCheck &&
    !cachedCustomTokenCheck.supported &&
    now - cachedCustomTokenCheck.checkedAt < 5 * 60 * 1000
  ) {
    return {
      firebaseCustomToken: null,
      customTokenSupported: false,
      customTokenNote: cachedCustomTokenCheck.note,
    };
  }

  try {
    const token = await adminAuth.createCustomToken(ownerUid, {
      authMethod: 'username',
      username,
    });
    cachedCustomTokenCheck = {
      supported: true,
      checkedAt: now,
      note: 'Firebase Custom Token minted cleanly.',
    };
    return {
      firebaseCustomToken: token,
      customTokenSupported: true,
      customTokenNote: 'Firebase Auth Custom Token active.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const note = message.includes('signBlob') || message.includes('insufficient-permission')
      ? 'Firebase Custom Token signing requires IAM iam.serviceAccounts.signBlob on a user-owned Firebase project or Service Account backend. Express HttpOnly player session is active.'
      : 'Firebase Custom Token unavailable on current runtime; Express HttpOnly player session is active.';
    cachedCustomTokenCheck = {
      supported: false,
      checkedAt: now,
      note,
    };
    return {
      firebaseCustomToken: null,
      customTokenSupported: false,
      customTokenNote: note,
    };
  }
}

function resolveAdminRole(user: AuthedUser): 'head_admin' | 'co_admin' | null {
  if (user.authMethod !== 'firebase') return null;
  if (!user.emailVerified || !user.email) return null;
  const normalizedEmail = user.email.trim().toLowerCase();
  if (normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return 'head_admin';
  }
  const coAdmins = readCoAdmins();
  const match = coAdmins.find(
    (entry) => entry.uid === user.uid && entry.email.trim().toLowerCase() === normalizedEmail
  );
  return match ? 'co_admin' : null;
}

function signAdminSessionToken(jti: string, uid: string, issuedAt: number): string {
  return signHmacToken({ jti, uid, issuedAt });
}

function verifyAdminSessionToken(
  token: string
): { jti: string; uid: string; issuedAt: number } | null {
  const parsed = verifyHmacToken<{ jti?: string; uid?: string; issuedAt?: number }>(token);
  if (!parsed?.jti || !parsed?.uid || typeof parsed.issuedAt !== 'number') return null;
  return { jti: parsed.jti, uid: parsed.uid, issuedAt: parsed.issuedAt };
}

function validateLiveAdminSession(
  req: AuthedRequest
): { ok: true; session: AdminSessionRecord } | { ok: false; status: number; code: string; error: string } {
  const user = req.auth;
  if (!user || user.authMethod !== 'firebase') {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', error: 'Administrator Firebase authentication required.' };
  }

  const role = resolveAdminRole(user);
  if (!role) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      error: 'Administrator privileges are required for this action.',
    };
  }

  const sessionToken = String(req.headers['x-admin-session'] || '').trim();
  const parsed = verifyAdminSessionToken(sessionToken);
  if (!parsed || parsed.uid !== user.uid) {
    return {
      ok: false,
      status: 401,
      code: 'ADMIN_SESSION_REQUIRED',
      error: 'Active administrator session required. Please sign in through the Admin Login portal.',
    };
  }

  if (revokedSessionIds.has(parsed.jti)) {
    return {
      ok: false,
      status: 401,
      code: 'ADMIN_SESSION_REVOKED',
      error: 'Administrator session has been locked or signed out.',
    };
  }

  const record = activeAdminSessions.get(parsed.jti);
  if (!record || record.uid !== user.uid) {
    return {
      ok: false,
      status: 401,
      code: 'ADMIN_SESSION_EXPIRED',
      error: 'Administrator session expired. Please sign in again.',
    };
  }

  const now = Date.now();
  if (now > record.absoluteExpiresAt || now - record.lastActivityAt > ADMIN_IDLE_TIMEOUT_MS) {
    activeAdminSessions.delete(parsed.jti);
    revokedSessionIds.add(parsed.jti);
    return {
      ok: false,
      status: 401,
      code: 'ADMIN_SESSION_EXPIRED',
      error: 'Administrator session expired due to inactivity. Please sign in again.',
    };
  }

  record.lastActivityAt = now;
  record.role = role;
  return { ok: true, session: record };
}

async function requireFirebaseBearerAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = header.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Missing authentication token.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(token);
    const firebaseMeta = (decoded as unknown as {
      firebase?: { sign_in_second_factor?: string; sign_in_provider?: string };
    }).firebase;
    req.auth = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      phoneNumber: typeof decoded.phone_number === 'string' ? decoded.phone_number : '',
      authMethod: 'firebase',
      signInProvider: firebaseMeta?.sign_in_provider,
      authTime: typeof decoded.auth_time === 'number' ? decoded.auth_time : Math.floor(Date.now() / 1000),
      mfaFactor: firebaseMeta?.sign_in_second_factor || null,
    };
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

async function requireAnyAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    await requireFirebaseBearerAuth(req, res, next);
    return;
  }

  const cookieMatch = resolveCookiePlayerSession(req);
  if (!cookieMatch) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (cookieMatch.account.accountStatus === 'suspended') {
    res.status(403).json({ error: 'Account is suspended by the Tournament Administrator.' });
    return;
  }

  req.playerSession = cookieMatch.session;
  req.auth = {
    uid: cookieMatch.account.ownerUid,
    email: '',
    emailVerified: false,
    phoneNumber: '',
    username: cookieMatch.account.username,
    authMethod: 'username',
    authTime: Math.floor(cookieMatch.session.issuedAt / 1000),
    mfaFactor: null,
  };
  next();
}

async function requirePlayerCookieSession(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!verifySameOriginForCookieMutation(req, res)) return;
  const cookieMatch = resolveCookiePlayerSession(req);
  if (!cookieMatch) {
    res.status(401).json({ error: 'Player sign-in required.' });
    return;
  }
  if (cookieMatch.account.accountStatus === 'suspended') {
    res.status(403).json({ error: 'Your account has been suspended by the Tournament Administrator.' });
    return;
  }
  req.playerSession = cookieMatch.session;
  req.auth = {
    uid: cookieMatch.account.ownerUid,
    email: '',
    emailVerified: false,
    phoneNumber: '',
    username: cookieMatch.account.username,
    authMethod: 'username',
    authTime: Math.floor(cookieMatch.session.issuedAt / 1000),
    mfaFactor: null,
  };
  next();
}

async function requireVerifiedPlayer(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!verifySameOriginForCookieMutation(req, res)) return;
  await requireAnyAuth(req, res, () => {
    const u = req.auth!;
    if (u.authMethod === 'username') {
      next();
      return;
    }
    if (!u.emailVerified && !u.phoneNumber && u.signInProvider !== 'custom') {
      res.status(403).json({
        error: 'Verified player account is required.',
      });
      return;
    }
    next();
  });
}

async function requireAdminSession(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  await requireFirebaseBearerAuth(req, res, () => {
    const check = validateLiveAdminSession(req);
    if (check.ok === false) {
      res.status(check.status).json({ error: check.error, code: check.code });
      return;
    }
    req.adminSession = check.session;
    next();
  });
}

async function requireHeadAdminSession(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  await requireAdminSession(req, res, () => {
    if (req.adminSession?.role !== 'head_admin') {
      res.status(403).json({
        error: 'Only the primary Head Administrator can manage administrator roles.',
        code: 'HEAD_ADMIN_REQUIRED',
      });
      return;
    }
    next();
  });
}

function parseBase64Image(input: string): { mimeType: string; data: string; ext: string } {
  const trimmed = (input || '').trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) {
    throw new Error('Unsupported image format. Please upload a clear PNG, JPG, or WebP screenshot.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const data = match[2];
  const byteLength = Buffer.byteLength(data, 'base64');
  if (byteLength > 4 * 1024 * 1024) {
    throw new Error('Screenshot file is too large (maximum 4 MB).');
  }
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return { mimeType, data, ext };
}

function saveEvidenceToVault(
  ownerUid: string,
  kind: EvidenceMeta['kind'],
  parsed: { mimeType: string; data: string; ext: string }
): string {
  const evidenceId = `${kind}_${crypto.randomUUID().replace(/-/g, '')}`;
  const imgPath = path.resolve(VAULT_DIR, `${evidenceId}.${parsed.ext}`);
  const metaPath = path.resolve(VAULT_DIR, `${evidenceId}.json`);
  if (!imgPath.startsWith(VAULT_DIR + path.sep) || !metaPath.startsWith(VAULT_DIR + path.sep)) {
    throw new Error('Invalid evidence storage path.');
  }
  fs.writeFileSync(imgPath, Buffer.from(parsed.data, 'base64'));
  const meta: EvidenceMeta = {
    evidenceId,
    ownerUid,
    allowedUids: [ownerUid],
    kind,
    mimeType: parsed.mimeType,
    ext: parsed.ext,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta));
  return evidenceId;
}

function readEvidenceMeta(evidenceId: string): EvidenceMeta | null {
  if (!/^[a-zA-Z0-9_]+$/.test(evidenceId)) return null;
  const metaPath = path.resolve(VAULT_DIR, `${evidenceId}.json`);
  if (!metaPath.startsWith(VAULT_DIR + path.sep) || !fs.existsSync(metaPath)) return null;
  return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as EvidenceMeta;
}

function normalizeClubName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function clubsMatch(extracted: string, expected: string): boolean {
  const a = normalizeClubName(extracted);
  const b = normalizeClubName(expected);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return true;
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // =========================================================================
  // PLAYER USERNAME & PASSWORD AUTHENTICATION SYSTEM
  // =========================================================================

  app.post('/api/player-auth/register', async (req: Request, res: Response) => {
    if (!verifySameOriginForCookieMutation(req, res)) return;
    try {
      const { fullName, username, password, confirmPassword } = req.body as {
        fullName?: string;
        username?: string;
        password?: string;
        confirmPassword?: string;
      };

      const cleanFullName = String(fullName || '').trim().slice(0, 80);
      const cleanUsername = String(username || '').trim();
      const usernameLower = cleanUsername.toLowerCase();
      const rawPassword = String(password || '');
      const rawConfirm = String(confirmPassword || '');

      if (cleanFullName.length < 2) {
        res.status(400).json({ error: 'Enter your full player name (at least 2 characters).' });
        return;
      }
      if (!isValidUsername(cleanUsername)) {
        res.status(400).json({
          error: 'Username must be 3–24 characters using only letters, numbers, underscores (_), hyphens (-), or dots (.).',
        });
        return;
      }
      if (!isStrongPasswordServer(rawPassword)) {
        res.status(400).json({
          error: 'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.',
        });
        return;
      }
      if (rawPassword !== rawConfirm) {
        res.status(400).json({ error: 'Password and confirm password do not match.' });
        return;
      }

      const accounts = readPlayerCredentials();
      if (accounts.some((a) => a.usernameLower === usernameLower)) {
        res.status(409).json({
          error: 'This username is already taken. Please choose a different username.',
          code: 'USERNAME_TAKEN',
        });
        return;
      }

      const ownerUid = `usr_${crypto.randomBytes(12).toString('hex')}`;
      const recoveryCode = generateSegmentCode('DLS27', 3, 4);
      const passwordHash = await bcrypt.hash(rawPassword, BCRYPT_ROUNDS);
      const recoveryCodeHash = await bcrypt.hash(normalizeRecoveryCodeInput(recoveryCode), BCRYPT_ROUNDS);
      const nowIso = new Date().toISOString();

      const newAccount: PlayerCredentialRecord = {
        ownerUid,
        fullName: cleanFullName,
        username: cleanUsername,
        usernameLower,
        passwordHash,
        recoveryCodeHash,
        adminResetCodeHash: null,
        adminResetExpiresAt: null,
        mustChangePassword: false,
        accountStatus: 'active',
        assignedSlotNumber: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      accounts.push(newAccount);
      writePlayerCredentials(accounts);
      createPlayerSessionCookie(req, res, newAccount);
      appendServerAudit(
        'security',
        'Player Account Registered',
        `Created username account "${cleanUsername}" (${ownerUid}).`,
        ownerUid,
        cleanUsername
      );

      const tokenResult = await tryMintFirebaseCustomToken(ownerUid, cleanUsername);

      res.status(201).json({
        ok: true,
        user: toSafePlayerProfile(newAccount),
        recoveryCode,
        ...tokenResult,
      });
    } catch (error) {
      console.error('Player registration error:', error);
      res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
    }
  });

  app.post('/api/player-auth/login', async (req: Request, res: Response) => {
    if (!verifySameOriginForCookieMutation(req, res)) return;
    try {
      const { username, password } = req.body as {
        username?: string;
        password?: string;
      };
      const cleanUsername = String(username || '').trim();
      const usernameLower = cleanUsername.toLowerCase();
      const rawPassword = String(password || '');

      if (!cleanUsername || !rawPassword) {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }

      const rateKey = `login:${req.ip || 'local'}:${usernameLower}`;
      if (!checkRateLimit(rateKey)) {
        res.status(429).json({
          error: 'Too many failed login attempts. Please wait a few minutes or use Forgot Password.',
        });
        return;
      }

      const accounts = readPlayerCredentials();
      const idx = accounts.findIndex((a) => a.usernameLower === usernameLower);
      if (idx < 0) {
        recordFailedAttempt(rateKey);
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      const account = accounts[idx];
      if (account.accountStatus === 'suspended') {
        res.status(403).json({
          error: 'This account has been suspended by the Tournament Administrator.',
          code: 'ACCOUNT_SUSPENDED',
        });
        return;
      }

      let authenticated = await bcrypt.compare(rawPassword, account.passwordHash);
      let usedAdminResetCode = false;

      if (!authenticated && account.adminResetCodeHash) {
        const notExpired =
          typeof account.adminResetExpiresAt === 'number' && account.adminResetExpiresAt > Date.now();
        if (notExpired) {
          const resetMatches = await bcrypt.compare(
            normalizeRecoveryCodeInput(rawPassword),
            account.adminResetCodeHash
          );
          if (resetMatches) {
            authenticated = true;
            usedAdminResetCode = true;
          }
        }
      }

      if (!authenticated) {
        recordFailedAttempt(rateKey);
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      clearFailedAttempts(rateKey);

      if (usedAdminResetCode) {
        account.adminResetCodeHash = null;
        account.adminResetExpiresAt = null;
        account.mustChangePassword = true;
        account.updatedAt = new Date().toISOString();
        accounts[idx] = account;
        writePlayerCredentials(accounts);
      }

      createPlayerSessionCookie(req, res, account);
      const tokenResult = await tryMintFirebaseCustomToken(account.ownerUid, account.username);

      res.json({
        ok: true,
        user: toSafePlayerProfile(account),
        mustChangePassword: Boolean(account.mustChangePassword),
        ...tokenResult,
      });
    } catch (error) {
      console.error('Player login error:', error);
      res.status(500).json({ error: 'Sign-in failed. Please try again.' });
    }
  });

  app.get('/api/player-auth/session', async (req: Request, res: Response) => {
    const match = resolveCookiePlayerSession(req);
    if (!match) {
      res.json({ authenticated: false, user: null });
      return;
    }
    if (match.account.accountStatus === 'suspended') {
      clearPlayerSessionCookie(req, res);
      res.json({ authenticated: false, user: null, suspended: true });
      return;
    }
    const tokenResult = await tryMintFirebaseCustomToken(match.account.ownerUid, match.account.username);
    res.json({
      authenticated: true,
      user: toSafePlayerProfile(match.account),
      mustChangePassword: Boolean(match.account.mustChangePassword),
      ...tokenResult,
    });
  });

  app.post('/api/player-auth/logout', (req: Request, res: Response) => {
    if (!verifySameOriginForCookieMutation(req, res)) return;
    const match = resolveCookiePlayerSession(req);
    if (match) {
      const remaining = readPlayerSessions().filter((s) => s.sid !== match.session.sid);
      writePlayerSessions(remaining);
    }
    clearPlayerSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/player-auth/change-password', requirePlayerCookieSession, async (req: AuthedRequest, res: Response) => {
    try {
      const { currentPassword, newPassword, confirmPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
        confirmPassword?: string;
      };
      const rawNew = String(newPassword || '');
      const rawConfirm = String(confirmPassword || '');

      if (!isStrongPasswordServer(rawNew)) {
        res.status(400).json({
          error: 'New password must be 8+ characters with uppercase, lowercase, number, and symbol.',
        });
        return;
      }
      if (rawNew !== rawConfirm) {
        res.status(400).json({ error: 'New password and confirmation do not match.' });
        return;
      }

      const accounts = readPlayerCredentials();
      const idx = accounts.findIndex((a) => a.ownerUid === req.auth!.uid);
      if (idx < 0) {
        res.status(404).json({ error: 'Player account not found.' });
        return;
      }
      const account = accounts[idx];

      if (!account.mustChangePassword) {
        const curMatches = await bcrypt.compare(String(currentPassword || ''), account.passwordHash);
        if (!curMatches) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
      }

      account.passwordHash = await bcrypt.hash(rawNew, BCRYPT_ROUNDS);
      account.mustChangePassword = false;
      account.adminResetCodeHash = null;
      account.adminResetExpiresAt = null;
      account.updatedAt = new Date().toISOString();
      accounts[idx] = account;
      writePlayerCredentials(accounts);

      // Rotate session tokens after password change
      revokeAllPlayerSessionsForUid(account.ownerUid);
      createPlayerSessionCookie(req, res, account);
      appendServerAudit(
        'security',
        'Player Password Changed',
        `Player "${account.username}" updated their account password.`,
        account.ownerUid,
        account.username
      );

      res.json({ ok: true, user: toSafePlayerProfile(account) });
    } catch (error) {
      console.error('Password change error:', error);
      res.status(500).json({ error: 'Unable to update password.' });
    }
  });

  app.post('/api/player-auth/recover-with-code', async (req: Request, res: Response) => {
    if (!verifySameOriginForCookieMutation(req, res)) return;
    try {
      const { username, recoveryCode, newPassword, confirmPassword } = req.body as {
        username?: string;
        recoveryCode?: string;
        newPassword?: string;
        confirmPassword?: string;
      };

      const cleanUsername = String(username || '').trim();
      const usernameLower = cleanUsername.toLowerCase();
      const normalizedCode = normalizeRecoveryCodeInput(recoveryCode || '');
      const rawNew = String(newPassword || '');
      const rawConfirm = String(confirmPassword || '');

      if (!cleanUsername || !normalizedCode) {
        res.status(400).json({ error: 'Username and recovery code are required.' });
        return;
      }
      if (!isStrongPasswordServer(rawNew)) {
        res.status(400).json({
          error: 'New password must be 8+ characters with uppercase, lowercase, number, and symbol.',
        });
        return;
      }
      if (rawNew !== rawConfirm) {
        res.status(400).json({ error: 'New password and confirmation do not match.' });
        return;
      }

      const rateKey = `recover:${req.ip || 'local'}:${usernameLower}`;
      if (!checkRateLimit(rateKey)) {
        res.status(429).json({
          error: 'Too many recovery attempts. Please wait a few minutes or contact the Tournament Administrator.',
        });
        return;
      }

      const accounts = readPlayerCredentials();
      const idx = accounts.findIndex((a) => a.usernameLower === usernameLower);
      if (idx < 0) {
        recordFailedAttempt(rateKey);
        res.status(401).json({ error: 'Invalid username or recovery code.' });
        return;
      }

      const account = accounts[idx];
      if (account.accountStatus === 'suspended') {
        res.status(403).json({ error: 'This account is suspended. Contact the Tournament Administrator.' });
        return;
      }

      const codeValid = await bcrypt.compare(normalizedCode, account.recoveryCodeHash);
      if (!codeValid) {
        recordFailedAttempt(rateKey);
        res.status(401).json({ error: 'Invalid or already-used recovery code.' });
        return;
      }

      clearFailedAttempts(rateKey);

      // Invalidate old recovery code immediately and mint a brand-new single-use recovery code
      const newRecoveryCode = generateSegmentCode('DLS27', 3, 4);
      account.passwordHash = await bcrypt.hash(rawNew, BCRYPT_ROUNDS);
      account.recoveryCodeHash = await bcrypt.hash(
        normalizeRecoveryCodeInput(newRecoveryCode),
        BCRYPT_ROUNDS
      );
      account.adminResetCodeHash = null;
      account.adminResetExpiresAt = null;
      account.mustChangePassword = false;
      account.updatedAt = new Date().toISOString();
      accounts[idx] = account;
      writePlayerCredentials(accounts);

      revokeAllPlayerSessionsForUid(account.ownerUid);
      createPlayerSessionCookie(req, res, account);
      appendServerAudit(
        'recovery',
        'Recovery Code Password Reset',
        `Player "${account.username}" reset password using single-use recovery code (new code issued).`,
        account.ownerUid,
        account.username
      );

      const tokenResult = await tryMintFirebaseCustomToken(account.ownerUid, account.username);

      res.json({
        ok: true,
        user: toSafePlayerProfile(account),
        newRecoveryCode,
        ...tokenResult,
      });
    } catch (error) {
      console.error('Recovery code reset error:', error);
      res.status(500).json({ error: 'Unable to recover account.' });
    }
  });

  app.get('/api/player-auth/my-team', requirePlayerCookieSession, (req: AuthedRequest, res: Response) => {
    const team = readTeamLocks().find((t) => t.ownerUid === req.auth!.uid) || null;
    res.json({ team });
  });

  // =========================================================================
  // SERVER-CONTROLLED ADMINISTRATOR SESSIONS & ADMIN-ASSISTED RECOVERY
  // =========================================================================

  app.post('/api/admin/session', requireFirebaseBearerAuth, (req: AuthedRequest, res: Response) => {
    const authUser = req.auth!;
    if (!authUser.emailVerified) {
      res.status(403).json({
        error: 'Verified email address required for administrator access.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }

    const role = resolveAdminRole(authUser);
    if (!role) {
      res.status(403).json({
        error: 'This account does not have administrator authorization.',
        code: 'NOT_ADMIN',
      });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - authUser.authTime > ADMIN_MAX_AUTH_AGE_SEC) {
      res.status(401).json({
        error: 'Authentication is older than allowed. Please sign in again.',
        code: 'REAUTH_REQUIRED',
      });
      return;
    }

    const now = Date.now();
    const jti = crypto.randomUUID();
    const record: AdminSessionRecord = {
      jti,
      uid: authUser.uid,
      email: authUser.email,
      role,
      issuedAt: now,
      lastActivityAt: now,
      absoluteExpiresAt: now + ADMIN_MAX_SESSION_MS,
      mfaVerified: Boolean(authUser.mfaFactor),
    };
    activeAdminSessions.set(jti, record);

    const adminSessionToken = signAdminSessionToken(jti, authUser.uid, now);
    res.json({
      adminSessionToken,
      role,
      idleTimeoutMs: ADMIN_IDLE_TIMEOUT_MS,
      expiresAt: Math.min(now + ADMIN_IDLE_TIMEOUT_MS, record.absoluteExpiresAt),
      mfaVerified: record.mfaVerified,
      mfaFactor: authUser.mfaFactor,
    });
  });

  app.get('/api/admin/session/status', requireAdminSession, (req: AuthedRequest, res: Response) => {
    const sess = req.adminSession!;
    res.json({
      active: true,
      role: sess.role,
      expiresAt: Math.min(sess.lastActivityAt + ADMIN_IDLE_TIMEOUT_MS, sess.absoluteExpiresAt),
      idleTimeoutMs: ADMIN_IDLE_TIMEOUT_MS,
      mfaVerified: sess.mfaVerified,
    });
  });

  app.post('/api/admin/session/refresh', requireAdminSession, (req: AuthedRequest, res: Response) => {
    const sess = req.adminSession!;
    res.json({
      active: true,
      role: sess.role,
      expiresAt: Math.min(sess.lastActivityAt + ADMIN_IDLE_TIMEOUT_MS, sess.absoluteExpiresAt),
    });
  });

  app.post('/api/admin/session/logout', requireFirebaseBearerAuth, (req: AuthedRequest, res: Response) => {
    const sessionToken = String(req.headers['x-admin-session'] || '').trim();
    const parsed = verifyAdminSessionToken(sessionToken);
    if (parsed && parsed.uid === req.auth!.uid) {
      activeAdminSessions.delete(parsed.jti);
      revokedSessionIds.add(parsed.jti);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/player-accounts', requireAdminSession, (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const teamLocks = readTeamLocks();
    const accounts = readPlayerCredentials()
      .filter((a) => {
        if (!q) return true;
        return (
          a.usernameLower.includes(q) ||
          a.fullName.toLowerCase().includes(q) ||
          a.ownerUid.toLowerCase().includes(q)
        );
      })
      .map((a) => {
        const t = teamLocks.find((lock) => lock.ownerUid === a.ownerUid);
        return {
          ...toSafePlayerProfile(a),
          hasRecoveryCode: Boolean(a.recoveryCodeHash),
          hasPendingAdminReset: Boolean(
            a.adminResetCodeHash && a.adminResetExpiresAt && a.adminResetExpiresAt > Date.now()
          ),
          clubName: t?.clubName || '',
          teamLocked: Boolean(t?.locked),
        };
      });
    res.json({ accounts });
  });

  app.post('/api/admin/player-recovery', requireAdminSession, async (req: AuthedRequest, res: Response) => {
    try {
      const { ownerUid, verificationSummary } = req.body as {
        ownerUid?: string;
        verificationSummary?: string;
      };
      const cleanUid = String(ownerUid || '').trim();
      const cleanSummary = String(verificationSummary || '').trim().slice(0, 200);

      if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
        res.status(400).json({ error: 'Valid player ownerUid is required.' });
        return;
      }
      if (cleanSummary.length < 6) {
        res.status(400).json({
          error: 'Record how you verified this player’s tournament identity before resetting their password.',
        });
        return;
      }

      const accounts = readPlayerCredentials();
      const idx = accounts.findIndex((a) => a.ownerUid === cleanUid);
      if (idx < 0) {
        res.status(404).json({ error: 'Username player account not found.' });
        return;
      }

      const account = accounts[idx];
      const temporaryResetCode = generateSegmentCode('RST', 3, 4);
      const expiresAt = Date.now() + ADMIN_RESET_TTL_MS;

      account.adminResetCodeHash = await bcrypt.hash(
        normalizeRecoveryCodeInput(temporaryResetCode),
        BCRYPT_ROUNDS
      );
      account.adminResetExpiresAt = expiresAt;
      account.mustChangePassword = true;
      account.updatedAt = new Date().toISOString();
      accounts[idx] = account;
      writePlayerCredentials(accounts);

      // Force logout any active sessions so an admin cannot piggyback on an old cookie
      revokeAllPlayerSessionsForUid(account.ownerUid);

      appendServerAudit(
        'admin',
        'Admin-Assisted Password Recovery',
        `Admin ${req.adminSession!.email} issued a one-time temporary reset password for "${account.username}" (${account.ownerUid}). Verification: ${cleanSummary}`,
        req.adminSession!.uid,
        req.adminSession!.email
      );

      res.json({
        ok: true,
        ownerUid: account.ownerUid,
        username: account.username,
        temporaryResetCode,
        expiresAt,
      });
    } catch (error) {
      console.error('Admin player recovery error:', error);
      res.status(500).json({ error: 'Unable to initiate player password recovery.' });
    }
  });

  app.post('/api/admin/player-status', requireAdminSession, (req: AuthedRequest, res: Response) => {
    const { ownerUid, suspended } = req.body as { ownerUid?: string; suspended?: boolean };
    const cleanUid = String(ownerUid || '').trim();
    const accounts = readPlayerCredentials();
    const idx = accounts.findIndex((a) => a.ownerUid === cleanUid);
    if (idx < 0) {
      res.status(404).json({ error: 'Player account not found.' });
      return;
    }
    accounts[idx].accountStatus = suspended ? 'suspended' : 'active';
    accounts[idx].updatedAt = new Date().toISOString();
    writePlayerCredentials(accounts);
    if (suspended) {
      revokeAllPlayerSessionsForUid(cleanUid);
    }
    appendServerAudit(
      'security',
      suspended ? 'Suspend Player Account' : 'Restore Player Account',
      `Admin ${req.adminSession!.email} set "${accounts[idx].username}" (${cleanUid}) status to ${accounts[idx].accountStatus}.`,
      req.adminSession!.uid,
      req.adminSession!.email
    );
    res.json({ ok: true, user: toSafePlayerProfile(accounts[idx]) });
  });

  app.post('/api/admin/team-unlock', requireAdminSession, (req: AuthedRequest, res: Response) => {
    const { ownerUid } = req.body as { ownerUid?: string };
    const cleanUid = String(ownerUid || '').trim();
    const locks = readTeamLocks();
    const idx = locks.findIndex((t) => t.ownerUid === cleanUid);
    if (idx >= 0) {
      locks[idx].locked = false;
      locks[idx].verificationStatus = 'pending';
      locks[idx].aiNotes = 'Unlocked by Administrator for re-verification.';
      locks[idx].updatedAt = new Date().toISOString();
      writeTeamLocks(locks);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', requireAdminSession, (_req: AuthedRequest, res: Response) => {
    res.json({ logs: readJsonArray<ServerAuditEntry>(SERVER_AUDIT_FILE) });
  });

  app.get('/api/admin/co-admins', requireAdminSession, (_req: AuthedRequest, res: Response) => {
    res.json({ coAdmins: readCoAdmins() });
  });

  app.post('/api/admin/co-admins', requireHeadAdminSession, (req: AuthedRequest, res: Response) => {
    const { uid, email, displayName } = req.body as {
      uid?: string;
      email?: string;
      displayName?: string;
    };
    const cleanUid = String(uid || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || cleanEmail).trim().slice(0, 80);

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid) || !cleanEmail.includes('@') || cleanEmail.length > 120) {
      res.status(400).json({ error: 'Valid Firebase Auth UID and email address are required.' });
      return;
    }

    const existing = readCoAdmins().filter((entry) => entry.uid !== cleanUid);
    existing.push({
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName || cleanEmail,
      addedByUid: req.auth!.uid,
      createdAt: new Date().toISOString(),
    });
    writeCoAdmins(existing);
    res.json({ ok: true, coAdmins: existing });
  });

  app.delete('/api/admin/co-admins/:uid', requireHeadAdminSession, (req: AuthedRequest, res: Response) => {
    const targetUid = String(req.params.uid || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      res.status(400).json({ error: 'Valid UID required.' });
      return;
    }
    const next = readCoAdmins().filter((entry) => entry.uid !== targetUid);
    writeCoAdmins(next);
    for (const [jti, sess] of activeAdminSessions.entries()) {
      if (sess.uid === targetUid) {
        activeAdminSessions.delete(jti);
        revokedSessionIds.add(jti);
      }
    }
    res.json({ ok: true, coAdmins: next });
  });

  // =========================================================================
  // EVIDENCE VAULT & GEMINI VISION ANTI-CHEAT ENDPOINTS
  // =========================================================================

  app.post('/api/evidence/upload', requireVerifiedPlayer, (req: AuthedRequest, res: Response) => {
    try {
      const { imageBase64, kind } = req.body as {
        imageBase64?: string;
        kind?: EvidenceMeta['kind'];
      };
      if (!imageBase64 || !kind || !['club_profile', 'squad', 'scoreboard'].includes(kind)) {
        res.status(400).json({ error: 'Valid screenshot image and evidence kind are required.' });
        return;
      }
      const parsed = parseBase64Image(imageBase64);
      const evidenceId = saveEvidenceToVault(req.auth!.uid, kind, parsed);
      res.json({ evidenceId });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Upload failed.' });
    }
  });

  app.post('/api/evidence/authorize-viewer', requireVerifiedPlayer, (req: AuthedRequest, res: Response) => {
    try {
      const { evidenceId, viewerUid } = req.body as { evidenceId?: string; viewerUid?: string };
      if (!evidenceId || !viewerUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(viewerUid)) {
        res.status(400).json({ error: 'Valid evidenceId and viewerUid required.' });
        return;
      }
      const meta = readEvidenceMeta(evidenceId);
      if (!meta) {
        res.status(404).json({ error: 'Evidence not found.' });
        return;
      }
      const adminCheck = req.auth?.authMethod === 'firebase' ? validateLiveAdminSession(req) : null;
      if (meta.ownerUid !== req.auth!.uid && !(adminCheck && adminCheck.ok)) {
        res.status(403).json({
          error: 'Only the evidence owner or an active administrator can authorize viewers.',
        });
        return;
      }
      if (!meta.allowedUids.includes(viewerUid)) {
        meta.allowedUids.push(viewerUid);
        const metaPath = path.resolve(VAULT_DIR, `${evidenceId}.json`);
        fs.writeFileSync(metaPath, JSON.stringify(meta));
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Authorization update failed.' });
    }
  });

  app.get('/api/evidence/:evidenceId', requireAnyAuth, (req: AuthedRequest, res: Response) => {
    try {
      const evidenceId = String(req.params.evidenceId || '');
      const meta = readEvidenceMeta(evidenceId);
      if (!meta) {
        res.status(404).json({ error: 'Screenshot not found.' });
        return;
      }
      const isParticipantAllowed =
        meta.ownerUid === req.auth!.uid || meta.allowedUids.includes(req.auth!.uid);
      const adminCheck =
        !isParticipantAllowed && req.auth!.authMethod === 'firebase'
          ? validateLiveAdminSession(req)
          : null;
      const isAllowed = isParticipantAllowed || Boolean(adminCheck && adminCheck.ok);

      if (!isAllowed) {
        res.status(adminCheck && !adminCheck.ok && adminCheck.status === 401 ? 401 : 403).json({
          error: 'Access denied for this private screenshot. Administrator or owner authorization required.',
        });
        return;
      }

      const imgPath = path.resolve(VAULT_DIR, `${meta.evidenceId}.${meta.ext}`);
      if (!imgPath.startsWith(VAULT_DIR + path.sep) || !fs.existsSync(imgPath)) {
        res.status(404).json({ error: 'Screenshot file missing.' });
        return;
      }
      res.setHeader('Content-Type', meta.mimeType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(imgPath);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load screenshot.' });
    }
  });

  app.post('/api/ai/verify-team', requireVerifiedPlayer, async (req: AuthedRequest, res: Response) => {
    try {
      const { clubProfileImageBase64, squadImageBase64, claimedClubName, fullName } = req.body as {
        clubProfileImageBase64?: string;
        squadImageBase64?: string;
        claimedClubName?: string;
        fullName?: string;
      };

      if (!clubProfileImageBase64 || !squadImageBase64 || !claimedClubName) {
        res.status(400).json({
          error: 'Both Club Profile screenshot, Squad screenshot, and Club Name are required.',
        });
        return;
      }

      const locks = readTeamLocks();
      const ownLock = locks.find((t) => t.ownerUid === req.auth!.uid);
      if (ownLock && ownLock.locked) {
        res.status(409).json({
          error: 'One player = one team: your account already has a locked DLS 27 club. Request an Administrator unlock to change it.',
          code: 'TEAM_ALREADY_LOCKED',
        });
        return;
      }

      const slug = normalizeClubName(claimedClubName).slice(0, 60);
      if (slug.length < 2) {
        res.status(400).json({ error: 'Enter a valid DLS 27 Club Name.' });
        return;
      }
      const duplicateClub = locks.find(
        (t) => t.clubNameNormalized === slug && t.ownerUid !== req.auth!.uid
      );
      if (duplicateClub) {
        res.status(409).json({
          error: `Club name "${claimedClubName.trim()}" is already claimed by another participant.`,
          code: 'DUPLICATE_CLUB_NAME',
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const parsedProfile = parseBase64Image(clubProfileImageBase64);
      const parsedSquad = parseBase64Image(squadImageBase64);

      const clubProfileEvidenceId = saveEvidenceToVault(req.auth!.uid, 'club_profile', parsedProfile);
      const squadEvidenceId = saveEvidenceToVault(req.auth!.uid, 'squad', parsedSquad);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: parsedProfile.mimeType, data: parsedProfile.data } },
            { inlineData: { mimeType: parsedSquad.mimeType, data: parsedSquad.data } },
            {
              text: `Inspect these two uploaded images for a Dream League Soccer (DLS 27 / DLS) tournament team registration.
Image 1 is submitted as the DLS Club Profile screenshot.
Image 2 is submitted as the DLS Squad / Team Management screenshot.
The participant claimed the club name: "${claimedClubName.trim()}".

Tasks:
1. Determine if Image 1 appears to be a genuine Dream League Soccer club profile / club overview screen.
2. Determine if Image 2 appears to be a genuine Dream League Soccer squad / lineup / team management screen.
3. Extract the visible Club Name from Image 1.
4. Extract the numeric Team Rating (overall rating, 0-100) if visible on either screenshot (return 0 if unreadable).
5. Extract up to 15 visible player names/ratings from the squad screenshot as short strings like "Mbappe 86".
6. Provide confidence (0-100) and a clear rejectionReason if either screenshot is fake, unrelated, cropped/unreadable, or does not match the claimed club name.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isGenuineDlsClubProfile: { type: Type.BOOLEAN },
              isGenuineDlsSquad: { type: Type.BOOLEAN },
              extractedClubName: { type: Type.STRING },
              extractedTeamRating: { type: Type.NUMBER },
              extractedPlayersSummary: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              confidence: { type: Type.NUMBER },
              rejectionReason: { type: Type.STRING },
            },
            required: [
              'isGenuineDlsClubProfile',
              'isGenuineDlsSquad',
              'extractedClubName',
              'extractedTeamRating',
              'extractedPlayersSummary',
              'confidence',
              'rejectionReason',
            ],
          },
        },
      });

      const parsedJson = JSON.parse((response.text ?? '{}').trim()) as {
        isGenuineDlsClubProfile: boolean;
        isGenuineDlsSquad: boolean;
        extractedClubName: string;
        extractedTeamRating: number;
        extractedPlayersSummary: string[];
        confidence: number;
        rejectionReason: string;
      };

      const extractedClub = (parsedJson.extractedClubName || '').trim();
      const clubMatchesClaim = clubsMatch(extractedClub, claimedClubName);

      const aiPassed =
        Boolean(parsedJson.isGenuineDlsClubProfile) &&
        Boolean(parsedJson.isGenuineDlsSquad) &&
        clubMatchesClaim &&
        Number(parsedJson.confidence) >= 60;

      let rejectionReason = (parsedJson.rejectionReason || '').trim();
      if (!aiPassed && !rejectionReason) {
        if (!parsedJson.isGenuineDlsClubProfile || !parsedJson.isGenuineDlsSquad) {
          rejectionReason =
            'Uploaded images must be clear, authentic Dream League Soccer 27 Club Profile and Squad screenshots.';
        } else if (!clubMatchesClaim) {
          rejectionReason = `Claimed club "${claimedClubName}" does not match screenshot club "${extractedClub || 'Unreadable'}".`;
        } else {
          rejectionReason = 'Verification confidence too low. Please upload clearer, uncropped screenshots.';
        }
      }

      const finalClub = (extractedClub || claimedClubName).slice(0, 80);
      const finalSlug = normalizeClubName(finalClub).slice(0, 60) || slug;
      const finalRating = Math.max(0, Math.min(100, Math.round(Number(parsedJson.extractedTeamRating) || 0)));
      const finalPlayers = Array.isArray(parsedJson.extractedPlayersSummary)
        ? parsedJson.extractedPlayersSummary.slice(0, 20).map((s) => String(s).slice(0, 60))
        : [];
      const finalConf = Math.max(0, Math.min(100, Math.round(Number(parsedJson.confidence) || 0)));
      const nowIso = new Date().toISOString();

      const updatedLocks = readTeamLocks().filter((t) => t.ownerUid !== req.auth!.uid);
      updatedLocks.push({
        ownerUid: req.auth!.uid,
        fullName: String(fullName || req.auth!.username || 'DLS Player').slice(0, 80),
        clubName: finalClub,
        clubNameNormalized: finalSlug,
        teamRating: finalRating,
        clubProfileEvidenceId,
        squadEvidenceId,
        extractedPlayers: finalPlayers,
        verificationStatus: aiPassed ? 'ai_verified' : 'pending',
        aiConfidence: finalConf,
        aiNotes: (rejectionReason || (aiPassed ? 'AI verified genuine DLS 27 screenshots.' : 'Pending manual admin review.')).slice(0, 240),
        locked: aiPassed,
        assignedSlotNumber: ownLock?.assignedSlotNumber || 0,
        createdAt: ownLock?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      writeTeamLocks(updatedLocks);

      res.json({
        clubProfileEvidenceId,
        squadEvidenceId,
        aiPassed,
        isGenuineDlsClubProfile: Boolean(parsedJson.isGenuineDlsClubProfile),
        isGenuineDlsSquad: Boolean(parsedJson.isGenuineDlsSquad),
        extractedClubName: finalClub,
        extractedTeamRating: finalRating,
        extractedPlayersSummary: finalPlayers,
        confidence: finalConf,
        rejectionReason: rejectionReason.slice(0, 240),
      });
    } catch (error) {
      console.error('Gemini team verification error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Team verification failed.',
      });
    }
  });

  app.post('/api/ai/verify-scoreboard', requireVerifiedPlayer, async (req: AuthedRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const { scoreboardImageBase64, expectedClubOne, expectedClubTwo, fixtureId, opponentUid } = req.body as {
        scoreboardImageBase64?: string;
        expectedClubOne?: string;
        expectedClubTwo?: string;
        fixtureId?: string;
        opponentUid?: string;
      };

      if (!scoreboardImageBase64 || !expectedClubOne || !expectedClubTwo || !fixtureId) {
        res.status(400).json({
          error: 'Scoreboard screenshot, fixture ID, and both registered club names are required.',
        });
        return;
      }

      const parsedImg = parseBase64Image(scoreboardImageBase64);
      const scoreboardEvidenceId = saveEvidenceToVault(req.auth!.uid, 'scoreboard', parsedImg);
      if (opponentUid && /^[a-zA-Z0-9_-]{1,128}$/.test(opponentUid)) {
        const meta = readEvidenceMeta(scoreboardEvidenceId);
        if (meta && !meta.allowedUids.includes(opponentUid)) {
          meta.allowedUids.push(opponentUid);
          fs.writeFileSync(path.resolve(VAULT_DIR, `${scoreboardEvidenceId}.json`), JSON.stringify(meta));
        }
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } },
            {
              text: `Inspect this uploaded Dream League Soccer (DLS 27) post-match scoreboard screenshot for fixture "${fixtureId}".
Expected registered clubs in this match (may appear on left/home or right/away in either order):
- Registered Club A: "${expectedClubOne}"
- Registered Club B: "${expectedClubTwo}"

Tasks:
1. Verify if this image is a clear, readable football post-match scoreboard showing two team names and a final score.
2. Extract the exact Home/Left Club Name and Away/Right Club Name visible on the scoreboard.
3. Extract the exact Home/Left Score and Away/Right Score as integers.
4. Determine whether the two visible clubs strictly correspond to "${expectedClubOne}" and "${expectedClubTwo}" (do NOT accept unrelated clubs or merely similar-looking names).
5. Provide verification confidence (0-100) and clear notes explaining any mismatch, blurriness, or discrepancy.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isReadableScoreboard: { type: Type.BOOLEAN },
              extractedClubOne: { type: Type.STRING },
              extractedClubTwo: { type: Type.STRING },
              extractedScoreOne: { type: Type.INTEGER },
              extractedScoreTwo: { type: Type.INTEGER },
              clubsMatchExpected: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              notes: { type: Type.STRING },
            },
            required: [
              'isReadableScoreboard',
              'extractedClubOne',
              'extractedClubTwo',
              'extractedScoreOne',
              'extractedScoreTwo',
              'clubsMatchExpected',
              'confidence',
              'notes',
            ],
          },
        },
      });

      const parsedJson = JSON.parse((response.text ?? '{}').trim()) as {
        isReadableScoreboard: boolean;
        extractedClubOne: string;
        extractedClubTwo: string;
        extractedScoreOne: number;
        extractedScoreTwo: number;
        clubsMatchExpected: boolean;
        confidence: number;
        notes: string;
      };

      const c1 = (parsedJson.extractedClubOne || '').trim();
      const c2 = (parsedJson.extractedClubTwo || '').trim();

      const directOrder = clubsMatch(c1, expectedClubOne) && clubsMatch(c2, expectedClubTwo);
      const swappedOrder = clubsMatch(c1, expectedClubTwo) && clubsMatch(c2, expectedClubOne);
      const verifiedOrderMatch = directOrder || swappedOrder;

      const confidence = Math.max(0, Math.min(100, Math.round(Number(parsedJson.confidence) || 0)));
      const readable = Boolean(parsedJson.isReadableScoreboard);

      let aiVerificationStatus: 'ai_verified' | 'flagged_suspicious' | 'rejected_unclear' = 'rejected_unclear';
      if (!readable || confidence < 50) {
        aiVerificationStatus = 'rejected_unclear';
      } else if (verifiedOrderMatch && parsedJson.clubsMatchExpected && confidence >= 65) {
        aiVerificationStatus = 'ai_verified';
      } else {
        aiVerificationStatus = 'flagged_suspicious';
      }

      const mappedScoreOne = swappedOrder
        ? Math.max(0, Math.min(99, Math.trunc(parsedJson.extractedScoreTwo || 0)))
        : Math.max(0, Math.min(99, Math.trunc(parsedJson.extractedScoreOne || 0)));
      const mappedScoreTwo = swappedOrder
        ? Math.max(0, Math.min(99, Math.trunc(parsedJson.extractedScoreOne || 0)))
        : Math.max(0, Math.min(99, Math.trunc(parsedJson.extractedScoreTwo || 0)));

      res.json({
        scoreboardEvidenceId,
        aiVerificationStatus,
        confidence,
        extractedClubOne: c1.slice(0, 80),
        extractedClubTwo: c2.slice(0, 80),
        extractedScoreOne: mappedScoreOne,
        extractedScoreTwo: mappedScoreTwo,
        verifiedOrderMatch,
        swappedOrder,
        notes: (parsedJson.notes || '').slice(0, 240),
      });
    } catch (error) {
      console.error('Gemini scoreboard verification error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Scoreboard verification failed.',
      });
    }
  });

  app.post('/api/match-room/generate-code', requireAdminSession, (_req: AuthedRequest, res: Response) => {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    res.json({ friendMatchCode: `DLS27-${part1}-${part2}` });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DLS Tournament 2027 server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
