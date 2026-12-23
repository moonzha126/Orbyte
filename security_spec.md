# CampusOS Security Specification

## 1. Data Invariants
1. A document inside `/organizations/{orgId}/*` can only be read or written by a verified Google-authenticated user who holds a current membership record at `/organizations/{orgId}/members/{request.auth.uid}` (or the platform admin).
2. A user creating a new organization MUST atomically create their own owner membership record at `/organizations/{orgId}/members/{uid}` and membership index at `/users/{uid}/memberships/{orgId}`.
3. A user joining an organization via an invite code MUST hold an active invite at `/orgInvites/{inviteCode}` whose `orgId` matches the target organization, and may ONLY assign themselves the lowest role (`Organization Member`).
4. Raw email addresses (PII) are isolated inside `/users/{uid}/private/info` and `/organizations/{orgId}/members/{uid}/private/contact`, readable only by the owner, the organization owner, or the platform admin.
5. Every document write validates required keys, disallows shadow fields (`hasOnly`), enforces string `.size()` bounds, verifies `request.time` on `createdAt`/`updatedAt`, and preserves immutable fields (`ownerUid`, `organizationId`, `createdBy`, `uploadedByUid`, `createdAt`).
6. Non-managers cannot modify other users' documents, elevate their own role, or delete files/tasks they do not own.
7. Terminal statuses (`completed` for programs/events, `done` for tasks) block unauthorized updates unless performed by an org owner/manager or platform admin.

## 2. Dirty Dozen Malicious Payloads
1. **Unverified Admin Spoof**: Write to `/organizations/org-1` with token `{ email: "moon.zha126@gmail.com", email_verified: false }` → `PERMISSION_DENIED`.
2. **Self-Assigned Owner on Join**: Create `/organizations/org-1/members/attackerUid` with `{ organizationRole: "Organization Owner", inviteCode: "VALIDCODE" }` → `PERMISSION_DENIED`.
3. **Self-Role Escalation**: Update own `/organizations/org-1/members/memberUid` changing `organizationRole` to `"Organization Owner"` → `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create task with extra key `{ isAdmin: true }` → `PERMISSION_DENIED`.
5. **Cross-Org Read**: Non-member reads `/organizations/org-1/documents/doc-1` → `PERMISSION_DENIED`.
6. **Cross-Org List Scraping**: Non-member queries `collection("organizations/org-1/tasks")` → `PERMISSION_DENIED`.
7. **PII Leak Attempt**: Org member reads another member's `/users/otherUid/private/info` or `/organizations/org-1/members/otherUid/private/contact` → `PERMISSION_DENIED`.
8. **ID Poisoning**: Create task at `/organizations/org-1/tasks/${"a".repeat(200)}` or containing `$/` → `PERMISSION_DENIED`.
9. **Spoofed Author UID**: Create document metadata with `uploadedByUid: "someone-else"` → `PERMISSION_DENIED`.
10. **Forged Timestamp**: Create task with `createdAt: new Date("2020-01-01")` instead of `serverTimestamp()` → `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update task `title` with a 5,000-character string or non-string → `PERMISSION_DENIED`.
12. **Terminal State Overwrite**: Regular member tries to mutate a `done` task back to `todo` or alter its `title` → `PERMISSION_DENIED`.
