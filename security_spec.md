# Security Specification — پیامک‌یار Firestore Rules

## 1. Data Invariants
- All persisted user data lives strictly under `/users/{userId}/...` and belongs to an authenticated, email-verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`).
- Every document must carry `ownerId == request.auth.uid` (immutable after creation), server-enforced `createdAt == request.time` (immutable after creation), and `updatedAt == request.time`.
- Every path ID (`userId`, `listId`, `templateId`, `reminderId`, `contactId`) must match `^[a-zA-Z0-9_\-]+$` with max length 128.
- Arrays (`recipients`) are strictly bounded (`<= 500` items), and all strings enforce explicit `.size()` bounds.
- Reminders enforce terminal-state locking: once `status` transitions from `'pending'` to `'completed'` or `'dismissed'`, no further updates are permitted.

## 2. Adversarial Payloads Tested ("Dirty Dozen")
1. Unauthenticated read/write to `/users/u1/lists/l1` -> DENIED.
2. Cross-tenant write: User A (`uidA`) creates/reads `/users/uidB/lists/l1` -> DENIED.
3. Identity spoofing: User A writes `/users/uidA/lists/l1` with `ownerId: "uidB"` -> DENIED.
4. Ghost/shadow field injection: Create SavedList with extra `isAdmin: true` -> DENIED (`hasOnly` check).
5. Unverified email spoof: `email_verified: false` -> DENIED.
6. Path ID poisoning: `listId` > 128 chars or containing invalid symbols -> DENIED (`isValidId`).
7. Timestamp forgery: `createdAt` set to past client timestamp instead of `request.time` -> DENIED.
8. Immutable field tampering: Update `ownerId` or `createdAt` -> DENIED.
9. Array exhaustion: `recipients` array > 500 elements -> DENIED.
10. Value type poisoning: `name` as number or string > 120 chars -> DENIED.
11. Terminal state bypass: Update a reminder whose `existing().status == 'completed'` -> DENIED.
12. Blanket list scraping: Query `/users/uidB/lists` by `uidA` -> DENIED (`allow list` enforces `isOwner(userId) && resource.data.ownerId == request.auth.uid`).
