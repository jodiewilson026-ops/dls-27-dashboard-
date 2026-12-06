# Security Summary

**Reviewed Files**: 9 (`server.ts`, `firestore.rules`, `src/App.tsx`, `src/context/TournamentContext.tsx`, `src/components/AdminLoginPage.tsx`, `src/components/AdminAndSettingsSection.tsx`, `src/components/AuthMedia.tsx`, `src/components/Modals.tsx`, `src/components/OverviewSection.tsx`)
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Match Room Code Generation Access Control | `server.ts` | 738 | Any signed-in player could call `/api/match-room/generate-code` directly because it only checked user login, not administrator authorization. | Medium | Fixed | Restricted `/api/match-room/generate-code` with `requireAdminSession` so only active, server-verified administrators can generate or rotate friend match codes. |
| Co-Admin Role Privilege & Persistence | `server.ts`, `firestore.rules` | 446, 360 | Server role checks only recognized a single hardcoded admin email while co-admin management lacked a dedicated server registry and strict Head-Admin-only creation rules. | High | Fixed | Added server-controlled `.evidence_vault/co_admins.json` registry (`requireHeadAdminSession` for add/remove) and updated `firestore.rules` so only the primary Head Admin can create or revoke `/admins/{uid}` documents, preventing ordinary users or co-admins from promoting themselves. |
| Direct Admin Route & Inline Credential Hints | `src/App.tsx`, `src/components/AdminAndSettingsSection.tsx`, `src/components/Modals.tsx` | 269, 52, 62 | Navigating to admin controls mounted the admin wrapper inline inside the dashboard shell and displayed the Head Admin email placeholder in the public login view. | Medium | Fixed | Built a dedicated standalone `AdminLoginPage` mapped to `/admin`, `/admin-login`, and `#admin`; removed all admin email/password hints; and unmounted all admin views unless an active server-verified admin session exists. |
| Inactive Admin Session Timeout & 2FA | `server.ts`, `src/context/TournamentContext.tsx` | 206, 767 | Administrator sessions remained open until manual sign-out and lacked TOTP two-factor enrollment and sign-in challenge support. | Medium | Fixed | Added HMAC-signed memory-only `X-Admin-Session` tokens with a 15-minute inactivity timeout, 4-hour max lifetime, immediate revocation on lock/logout, and Firebase TOTP 2FA enrollment + verification flow. |
| Email Verification & Audit Category Enforcement | `firestore.rules`, `server.ts` | 585, 251 | Audit log writes and evidence upload/verification endpoints allowed unverified email accounts or uncategorized audit writes from non-admins. | Medium | Fixed | Enforced `emailVerified` on server upload/AI endpoints and Firestore player writes, and restricted `auditLogs` creation so only verified admins can emit `admin` and `security` log entries while keeping all audit logs immutable (`update, delete: if false`). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Administrator Authentication & 2FA | `src/components/AdminLoginPage.tsx`, `src/context/TournamentContext.tsx` | Separate login page using Firebase Auth (strong email/password + authorized Google Sign-In) with TOTP two-factor challenge handling (`getMultiFactorResolver` / `TotpMultiFactorGenerator`) and zero hardcoded passwords or client storage (`localStorage`/`sessionStorage` unused). |
| Server-Side Admin Session Enforcement | `server.ts` | Every sensitive endpoint verifies the Firebase ID token (`adminAuth.verifyIdToken`), confirmed email verification, server-controlled admin role, and timing-safe HMAC-SHA256 `X-Admin-Session` token with 15-minute idle expiry. |
| Private Verification Screenshots | `server.ts`, `src/components/AuthMedia.tsx` | Uploaded club, squad, and scoreboard screenshots are stored outside public static directories and served exclusively through `/api/evidence/:evidenceId` to the screenshot owner, authorized match opponent, or an admin with a live verified `X-Admin-Session` token (`Cache-Control: private, no-store`). |
| Database & Security Rules | `firestore.rules` | Default-deny root rule; public read-only access to group tables, fixtures, and standings; strict owner checks on player submissions; and `isAdmin()` / `isBootstrappedAdmin()` server enforcement on all tournament results, slot assignments, registrations, AI verification approvals, settings updates, and resets. |

---

## PoC Verification

### 1. Unauthorized Match Code Generation & Co-Admin Escalation Blocked by Backend
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Administrator Authorization on Backend Routes |
| Impact | High |
| Affected File | `server.ts:261-284`, `server.ts:446-489`, `server.ts:738` |
| Test Scenario | Direct HTTP `POST` calls to `/api/match-room/generate-code`, `/api/admin/co-admins`, and `/api/admin/session/status` with missing, forged, or non-admin bearer/session tokens. |

#### How It Was Fixed
Protected `/api/match-room/generate-code`, `/api/admin/session/status`, and `/api/admin/co-admins` with `requireAdminSession` / `requireHeadAdminSession` middleware that verifies the Firebase Auth ID token, checks server-controlled admin membership, and validates an HMAC-SHA256 signed `X-Admin-Session` token.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthorized request reaches `/api/match-room/generate-code` or `/api/admin/co-admins` | Enters `requireAdminSession` / `requireHeadAdminSession` |
| 2 | `requireAuth` (`server.ts:223-248`) validates Bearer JWT via `adminAuth.verifyIdToken()` | Missing/invalid token rejected with **HTTP 401** |
| 3 | `validateLiveAdminSession` (`server.ts:157-220`) checks server role (`resolveAdminRole`) and timing-safe HMAC `X-Admin-Session` signature + 15-min idle window | Ordinary player or expired session rejected with **HTTP 403 / 401** |

#### Conclusion
**Fix Verified** - Live probes against `http://127.0.0.1:3000` confirmed all 11 admin and private-evidence API routes return `HTTP 401` or `HTTP 403` without a valid server-issued admin session.

---

### 2. Direct Navigation to Admin URL (`/admin` or `#admin`) by Guests or Ordinary Players
#### Summary
| Field | Value |
|---|---|
| Issue Type | Direct Admin URL Access Control & UI Isolation |
| Impact | Medium |
| Affected File | `src/App.tsx:269-277`, `src/components/AdminAndSettingsSection.tsx:225` |
| Test Scenario | Unauthenticated visitor or signed-in ordinary player manually enters `/admin`, `/admin-login`, or `#admin` in the browser address bar. |

#### How It Was Fixed
Added route detection (`isAdminPath`) and strict rendering guard (`activeSection === 'admin' && !hasActiveAdminSession`) in `src/App.tsx` that mounts only `AdminLoginPage` and never mounts `AdminControlSection` or tournament controls unless a live verified admin session is active in memory.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User navigates directly to `http://127.0.0.1:3000/admin` | Initial `activeSection` resolves to `'admin'` |
| 2 | `hasActiveAdminSession` evaluates `Boolean(user && isAdmin && adminSessionActive && !mfaResolver)` | Evaluates to `false` for guests & ordinary players |
| 3 | `src/App.tsx:270` renders `<AdminLoginPage />` exclusively (`AdminControlSection` is not mounted) | **Access Denied / Login Gate Displayed Safely** |

#### Conclusion
**Fix Verified** - Ordinary players entering admin URLs directly only see the standalone Administrator Login portal with an explicit restriction notice and cannot inspect or trigger admin controls.
