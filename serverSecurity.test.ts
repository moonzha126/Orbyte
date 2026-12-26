import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createAiRateLimiter,
  evaluateFileDeleteAccess,
  evaluateFileReadAccess,
  evaluateMediaDeleteAccess,
  evaluateMediaReadAccess,
  getFirestoreStringField,
  parseOrgMembershipDoc,
  readPositiveIntEnv,
} from './serverSecurity.ts';

const ROOT = process.cwd();
const RULES_TEXT = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const SERVER_TEXT = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
const FIREBASE_INIT_TEXT = fs.readFileSync(path.join(ROOT, 'src/lib/firebase.ts'), 'utf8');
const BLUEPRINT_TEXT = fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8');

const NON_MEMBER = { isMember: false, role: '', isOwner: false, isCoreOfficer: false };
const MEMBER = { isMember: true, role: 'Organization Member', isOwner: false, isCoreOfficer: false };
const DIV_COORD = { isMember: true, role: 'Division Coordinator', isOwner: false, isCoreOfficer: false };
const VICE_CHAIR = { isMember: true, role: 'Vice Chair', isOwner: false, isCoreOfficer: true };
const OWNER = { isMember: true, role: 'Organization Owner', isOwner: true, isCoreOfficer: true };

describe('Phase 0 — Server Authorization Decisions', () => {
  it('1. Blocks member from accessing or deleting another organization file', () => {
    const readOtherOrg = evaluateFileReadAccess({
      callerUid: 'alice',
      recordOrgId: 'org-b',
      requestedOrgId: 'org-a',
      uploaderUid: 'bob',
      membership: MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: true,
      boundDocReadableByRules: true,
      boundDocFileIdMatches: true,
    });
    assert.equal(readOtherOrg.allowed, false);
    assert.equal(readOtherOrg.status, 403);

    const readWithoutMembership = evaluateFileReadAccess({
      callerUid: 'alice',
      recordOrgId: 'org-b',
      uploaderUid: 'bob',
      membership: NON_MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: true,
      boundDocReadableByRules: true,
      boundDocFileIdMatches: true,
    });
    assert.equal(readWithoutMembership.allowed, false);
    assert.equal(readWithoutMembership.status, 403);

    const deleteOtherOrg = evaluateFileDeleteAccess({
      callerUid: 'alice',
      recordOrgId: 'org-b',
      requestedOrgId: 'org-a',
      uploaderUid: 'alice',
      membership: OWNER,
      isPlatformAdmin: false,
    });
    assert.equal(deleteOtherOrg.allowed, false);
    assert.equal(deleteOtherOrg.status, 403);
  });

  it('2. Fails closed for unbound/legacy files and allows owner cleanup', () => {
    const otherMemberRead = evaluateFileReadAccess({
      callerUid: 'charlie',
      recordOrgId: 'org-a',
      uploaderUid: 'alice',
      membership: MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: false,
      boundDocReadableByRules: false,
    });
    assert.equal(otherMemberRead.allowed, false);

    const ownerRead = evaluateFileReadAccess({
      callerUid: 'owner-1',
      recordOrgId: 'org-a',
      uploaderUid: 'alice',
      membership: OWNER,
      isPlatformAdmin: false,
      hasBoundDoc: false,
      boundDocReadableByRules: false,
    });
    assert.equal(ownerRead.allowed, true);

    const ownerDelete = evaluateFileDeleteAccess({
      callerUid: 'owner-1',
      recordOrgId: 'org-a',
      uploaderUid: 'alice',
      membership: OWNER,
      isPlatformAdmin: false,
    });
    assert.equal(ownerDelete.allowed, true);
  });

  it('3. Blocks unauthorized access to Committee Only files when rules deny read', () => {
    const res = evaluateFileReadAccess({
      callerUid: 'outsider',
      recordOrgId: 'org-a',
      uploaderUid: 'evt-lead',
      membership: MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: true,
      boundDocReadableByRules: false,
      boundDocFileIdMatches: true,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.status, 403);

    const spoofedDocId = evaluateFileReadAccess({
      callerUid: 'outsider',
      recordOrgId: 'org-a',
      uploaderUid: 'evt-lead',
      membership: MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: true,
      boundDocReadableByRules: true,
      boundDocFileIdMatches: false,
    });
    assert.equal(spoofedDocId.allowed, false);
    assert.equal(spoofedDocId.status, 403);
  });

  it('4. Protects Private (Host Only) and unbound draft recordings from Division Coordinators and Core Officers', () => {
    const divCoordDraftRead = evaluateMediaReadAccess({
      callerUid: 'coord-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: DIV_COORD,
      isPlatformAdmin: false,
      hasBoundDoc: false,
      boundDocReadableByRules: false,
    });
    assert.equal(divCoordDraftRead.allowed, false);

    const ownerDraftRead = evaluateMediaReadAccess({
      callerUid: 'owner-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: OWNER,
      isPlatformAdmin: false,
      hasBoundDoc: false,
      boundDocReadableByRules: false,
    });
    assert.equal(ownerDraftRead.allowed, false);

    const hostDraftRead = evaluateMediaReadAccess({
      callerUid: 'host-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: MEMBER,
      isPlatformAdmin: false,
      hasBoundDoc: false,
      boundDocReadableByRules: false,
    });
    assert.equal(hostDraftRead.allowed, true);

    const ownerDeletePrivate = evaluateMediaDeleteAccess({
      callerUid: 'owner-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: OWNER,
      isPlatformAdmin: false,
      meetingVisibility: 'Private (Host Only)',
    });
    assert.equal(ownerDeletePrivate.allowed, false);

    const coreDeletePublic = evaluateMediaDeleteAccess({
      callerUid: 'vc-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: VICE_CHAIR,
      isPlatformAdmin: false,
      meetingVisibility: 'All Members',
    });
    assert.equal(coreDeletePublic.allowed, true);

    const divCoordDeletePublic = evaluateMediaDeleteAccess({
      callerUid: 'coord-1',
      recordOrgId: 'org-a',
      uploaderUid: 'host-1',
      membership: DIV_COORD,
      isPlatformAdmin: false,
      meetingVisibility: 'All Members',
    });
    assert.equal(divCoordDeletePublic.allowed, false);
  });

  it('5. Parses Firestore REST membership documents without elevating Division Coordinator to core officer', () => {
    assert.deepEqual(parseOrgMembershipDoc(null), NON_MEMBER);

    const divCoordParsed = parseOrgMembershipDoc({
      fields: { organizationRole: { stringValue: 'Division Coordinator' } },
    });
    assert.equal(divCoordParsed.isMember, true);
    assert.equal(divCoordParsed.isOwner, false);
    assert.equal(divCoordParsed.isCoreOfficer, false);

    const vcParsed = parseOrgMembershipDoc({
      fields: { organizationRole: { stringValue: 'Vice Chair' } },
    });
    assert.equal(vcParsed.isMember, true);
    assert.equal(vcParsed.isOwner, false);
    assert.equal(vcParsed.isCoreOfficer, true);

    assert.equal(
      getFirestoreStringField({ fields: { fileId: { stringValue: 'fil-123' } } }, 'fileId'),
      'fil-123',
    );
  });

  it('6. Enforces per-user AI rate limiting (burst + hourly)', () => {
    const limiter = createAiRateLimiter({
      transcribePerHour: 2,
      summarizePerHour: 2,
      infographicPerHour: 1,
      burstPerMinute: 2,
    });
    const t0 = 1_700_000_000_000;
    assert.equal(limiter.check('u1', 'transcribe', t0).allowed, true);
    assert.equal(limiter.check('u1', 'transcribe', t0 + 1000).allowed, true);
    // 3rd request within 1 minute hits burst limit
    const burstBlocked = limiter.check('u1', 'summarize', t0 + 2000);
    assert.equal(burstBlocked.allowed, false);
    assert.ok(burstBlocked.retryAfterSeconds > 0);
    // Different user is unaffected
    assert.equal(limiter.check('u2', 'transcribe', t0 + 2000).allowed, true);
    // After 1 minute, burst resets, hourly transcribe limit still blocks u1
    const hourlyBlocked = limiter.check('u1', 'transcribe', t0 + 61_000);
    assert.equal(hourlyBlocked.allowed, false);
    assert.ok(hourlyBlocked.retryAfterSeconds > 0);
    // Summarize still works for u1 after burst window
    assert.equal(limiter.check('u1', 'summarize', t0 + 61_000).allowed, true);

    assert.equal(readPositiveIntEnv('15', 5), 15);
    assert.equal(readPositiveIntEnv('-3', 5), 5);
    assert.equal(readPositiveIntEnv('abc', 5), 5);
  });
});

describe('Phase 0 — Static Security Invariants (firestore.rules, server.ts, firebase.ts, blueprint)', () => {
  it('Removes all hardcoded bootstrap admin emails and test/connection reads', () => {
    assert.equal(RULES_TEXT.includes('moon.zha126@gmail.com'), false);
    assert.equal(SERVER_TEXT.includes('moon.zha126@gmail.com'), false);
    assert.equal(FIREBASE_INIT_TEXT.includes('moon.zha126@gmail.com'), false);
    assert.equal(FIREBASE_INIT_TEXT.includes('BOOTSTRAP_ADMIN_EMAIL'), false);
    assert.equal(SERVER_TEXT.includes('BOOTSTRAP_ADMIN_EMAIL'), false);
    assert.equal(FIREBASE_INIT_TEXT.includes('getDocFromServer'), false);
    assert.equal(FIREBASE_INIT_TEXT.includes("doc(db, 'test', 'connection')"), false);
  });

  it('Replaces over-privileged isOrgManager() with scoped helpers and aligns /admins/{adminUid}', () => {
    assert.equal(RULES_TEXT.includes('isOrgManager'), false);
    for (const fn of [
      'function isOrgOwner(orgId)',
      'function isCoreOfficer(orgId)',
      'function isDivisionCoordinator(orgId, divisionId)',
      'function isEventLeader(orgId, eventId)',
      'function isProgramChair(orgId, programId)',
      'function isOrgMember(orgId)',
      'function isEventCommitteeMember(orgId, eventId)',
    ]) {
      assert.ok(RULES_TEXT.includes(fn), `Missing scoped helper: ${fn}`);
    }
    assert.ok(RULES_TEXT.includes('match /admins/{adminUid}'));
    assert.ok(BLUEPRINT_TEXT.includes('PlatformAdmin'));
    assert.ok(BLUEPRINT_TEXT.includes('/admins/{adminUid}'));
    // Admin check must not grant access based on email claim
    const adminFnMatch = RULES_TEXT.match(/function isAdmin\(\) \{[\s\S]*?\}/);
    assert.ok(adminFnMatch, 'Missing isAdmin()');
    assert.equal(adminFnMatch[0].includes('token.email'), false);
  });

  it('Prevents members from self-modifying divisionName, restricts task updates, join codes, docs, meetings, and notifications', () => {
    // Tier 2 self-update on members must only allow display fields (no divisionName)
    assert.ok(
      RULES_TEXT.includes(
        "isOwner(memberUid) && incoming().diff(existing()).affectedKeys().hasOnly(['fullName', 'initials', 'updatedAt'])",
      ),
    );
    // divisionInvites list scoped to core officers or coordinator of that division
    assert.ok(
      RULES_TEXT.includes(
        'allow list: if isCoreOfficer(orgId) || (isOrgMember(orgId) && isDivisionCoordinator(orgId, resource.data.divisionId)) || isAdmin();',
      ),
    );
    // Tasks Tier 3 restricted strictly to assigned PIC
    assert.ok(RULES_TEXT.includes('existing().picUid == request.auth.uid'));
    // Committee Only documents scoped to event committee members
    assert.ok(
      RULES_TEXT.includes(
        "existing().visibility == 'Committee Only' && hasOptId(existing(), 'eventId') && isEventCommitteeMember(orgId, existing().eventId)",
      ),
    );
    // Private (Host Only) meetings excluded from Core Officer update/delete
    assert.ok(
      RULES_TEXT.includes("existing().visibility != 'Private (Host Only)' && isCoreOfficer(orgId)"),
    );
    // Notifications enforce audienceScope for org, core, division, event, direct
    for (const scope of ['org', 'core', 'division', 'event', 'direct']) {
      assert.ok(
        RULES_TEXT.includes(`audienceScope == '${scope}'`),
        `Missing notification scope rule: ${scope}`,
      );
    }
    // Blueprint includes audienceScope on OrgNotification
    assert.ok(BLUEPRINT_TEXT.includes('"audienceScope"'));
  });
});
