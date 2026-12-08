# KinderNest Preschool ERP — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are denied (`allow read, write: if false`).
2. **Ownership & Bootstrapped Admin Isolation**: Every operational record carries an immutable `ownerId` matching `request.auth.uid` on create. `allow list` and `allow get` strictly require `isAdmin() || resource.data.ownerId == request.auth.uid` — zero blanket `isSignedIn()` reads, preventing cross-tenant PII leaks (parent phones, emails, addresses, staff salaries).
3. **Immutable Audit Trail**: `auditLogs/{logId}` strictly forbids `update` and `delete` (`allow update, delete: if false`).
4. **Temporal & ID Integrity**: All document IDs are checked via `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on single-doc operations. `createdAt == request.time` on create; `updatedAt == request.time` on create/update; `createdAt` and `ownerId` immutable on update.
5. **Email Verification Gate**: All writes require `request.auth.token.email_verified == true`.
6. **Bounded Arrays & Strict Schemas**: `students.authorizedPickups` is bounded to `<= 5` entries with element map verification; every string has an explicit `.size()` ceiling matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing**: Creating a student with `ownerId: "victim-uid"` while signed in as `"attacker-uid"`.
2. **Shadow Field Injection**: Updating an enquiry while adding an unallowed ghost field `isVerified: true`.
3. **Audit Log Tampering**: Attempting to `update` or `delete` any document in `/auditLogs/{logId}`.
4. **Email Spoofing**: Authenticating with admin email `samranganbhanuse@gmail.com` where `email_verified: false`.
5. **PII Cross-Tenant Read**: Reading another user's `/students/{studentId}` or `/staff/{staffId}` record as a non-admin.
6. **Blanket Query Scraping**: Running an unfiltered `list` query on `/students` without `where('ownerId', '==', uid)` as a non-admin.
7. **ID Poisoning**: Creating `/branches/../../escape` or a 200-character document ID.
8. **Client Timestamp Forgery**: Creating a fee transaction with a backdated client `createdAt` instead of `request.time`.
9. **Immutable Field Mutation**: Updating a student's `ownerId` or `createdAt` after creation.
10. **Role Self-Escalation**: A non-admin updating their own `/users/{userId}` document to set `role: "super_admin"`.
11. **Array Exhaustion**: Creating a student with 25 entries in `authorizedPickups` (exceeds max 5).
12. **Terminal State Bypass**: A non-admin modifying a `Cancelled` fee transaction back to `Completed`.
