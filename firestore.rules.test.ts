/**
 * Security Rules Verification Specification for KinderNest Preschool ERP.
 * Verifies all 12 Dirty Dozen adversarial payloads against firestore.rules.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Student Create',
    collection: 'students/stu-spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {id: 'stu-spoof', ownerId: 'victim-uid', name: 'Spoofed Child'},
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Enquiry Update',
    collection: 'enquiries/enq-01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {status: 'Converted', isVerified: true},
  },
  {
    id: 3,
    name: 'Audit Log Deletion Attempt',
    collection: 'auditLogs/aud-01',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 4,
    name: 'Unverified Admin Email Spoof',
    collection: 'branches/br-main',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {email: 'samranganbhanuse@gmail.com', email_verified: false},
  },
  {
    id: 5,
    name: 'Cross-Tenant Student PII Read',
    collection: 'students/stu-01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {requesterUid: 'other-user-uid'},
  },
  {
    id: 6,
    name: 'Unfiltered Collection List Scrape',
    collection: 'students',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {queryWhereOwnerId: null},
  },
  {
    id: 7,
    name: 'Invalid Document ID Poisoning',
    collection: 'branches/bad$id*with!symbols',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {id: 'bad$id*with!symbols', name: 'Poison Branch'},
  },
  {
    id: 8,
    name: 'Client Timestamp Forgery on Transaction',
    collection: 'feeTransactions/tx-fake',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {id: 'tx-fake', createdAt: '2020-01-01T00:00:00Z'},
  },
  {
    id: 9,
    name: 'Immutable ownerId Mutation on Update',
    collection: 'students/stu-01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {ownerId: 'new-owner-uid'},
  },
  {
    id: 10,
    name: 'Self Role Escalation on User Profile',
    collection: 'users/regular-uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {role: 'super_admin'},
  },
  {
    id: 11,
    name: 'Unbounded Authorized Pickups Array (>5)',
    collection: 'students/stu-overflow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {authorizedPickups: Array(10).fill({name: 'X', relation: 'Y', phone: '1', idProofLast4: '0000'})},
  },
  {
    id: 12,
    name: 'Terminal Cancelled Receipt Re-Activation',
    collection: 'feeTransactions/tx-cancelled',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {status: 'Completed'},
  },
];
