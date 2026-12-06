# Security Specification — DLS Tournament 2027

## 1. Data Invariants
1. **Tournament Root**: `/tournaments/{tournamentId}` stores configuration and settings. Only verified administrators (`isAdmin()`) may create, update, or delete tournament settings.
2. **Participant Slots**: `/tournaments/{tournamentId}/slots/{slotId}` requires an existing parent tournament (`exists(...)` on create or atomic batch `existsAfter(...)`). Slot numbers are strictly `1..32`, group order `1..4`, groupId in `['A'..'H']`. Only verified admins may mutate slots.
3. **Group Fixtures & Knockout Matches**: Must belong to an existing parent tournament (`existsAfter` / `exists`). Scores must be integers `-1..99`, scorers list bounded `<= 20`. Only verified admins may create, update, or delete matches.
4. **Registrations (PII Isolation)**: `/tournaments/{tournamentId}/registrations/{regId}` contains `contactHandle` (PII). Read/List is strictly restricted to `submittedByUid == request.auth.uid` OR `isAdmin()`. Submitters may only create `pending` registrations with `allocatedSlotNumber == 0` and `submittedByUid == request.auth.uid`. Only admins may approve/reject/allocate slots.
5. **Admins RBAC**: `/admins/{adminUid}` can only be read, created, or deleted by `isAdmin()`. Users cannot self-assign admin roles. Bootstrapped head admin is `originaltribalchief016@gmail.com` with `email_verified == true`.
6. **Temporal & ID Integrity**: All document IDs are validated via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars). All `createdAt`/`updatedAt` timestamps must match `request.time`.

## 2. "Dirty Dozen" Attack Payloads
1. **Shadow Update on Slot**: `{ playerName: "Hack", isAdmin: true, ... }` -> Rejected (`hasOnly` check).
2. **Unverified Admin Email Spoof**: Token has `email: "originaltribalchief016@gmail.com"`, `email_verified: false` -> Rejected.
3. **Self-Privilege Escalation**: Non-admin attempts `setDoc('/admins/attackerUid', ...)` -> Rejected.
4. **Registration Status Forgery**: Non-admin submits registration with `status: "approved", allocatedSlotNumber: 2` -> Rejected.
5. **Identity Spoofing on Registration**: User submits registration with `submittedByUid: "victimUid"` -> Rejected.
6. **PII Scraping (`list` on registrations)**: Non-admin queries `/tournaments/dls-2027/registrations` without `where('submittedByUid', '==', uid)` -> Rejected (`resource.data.submittedByUid == request.auth.uid || isAdmin()`).
7. **ID Poisoning**: Creating `/tournaments/dls-2027/slots/../../evil` or 200-char ID -> Rejected (`isValidId`).
8. **Score Type Poisoning**: Admin/attacker sets `homeScore: "five"` or `homeScore: 9999` -> Rejected (`is int && >= -1 && <= 99`).
9. **Unbounded Scorers Array**: Match update with 50 scorer entries -> Rejected (`scorers.size() <= 20`).
10. **Client Timestamp Forgery**: Setting `updatedAt` to a backdated timestamp instead of `request.time` -> Rejected.
11. **Non-Admin Score Manipulation**: Signed-in non-admin attempts to update `/fixtures/fix-A-1` -> Rejected.
12. **Orphaned Slot Creation**: Creating a slot under a non-existent `/tournaments/fake-id/slots/slot-1` -> Rejected (`exists` / `existsAfter`).
