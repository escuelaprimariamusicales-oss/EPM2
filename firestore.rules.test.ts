/**
 * Phase 0 / Phase 5 Security Rules Verification Spec
 * Verifies payload shape invariants matching firestore-blueprint.json & firestore.rules.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collection: string;
  expectedOutcome: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Self-assigned general_admin role by non-bootstrapped user',
    collection: 'users',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { uid: 'attacker123', role: 'general_admin', active: true, invitationCode: '' }
  },
  {
    id: 'DD-02',
    description: 'Student attempting to escalate own role via update',
    collection: 'users',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { role: 'branch_admin' }
  },
  {
    id: 'DD-03',
    description: 'Shadow field injection on visitor pre-enrollment',
    collection: 'pre_enrollments',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { id: 'pe1', studentName: 'Test', status: 'pending', isApproved: true }
  },
  {
    id: 'DD-04',
    description: 'Unverified email spoofing bootstrapped admin check',
    collection: 'branches',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { email: 'escuelaprimariamusical.es@gmail.com', email_verified: false }
  },
  {
    id: 'DD-05',
    description: 'Cross-branch student attendance listing without matching branchAdminUid',
    collection: 'student_attendance',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { branchId: 'other_branch', branchAdminUid: 'other_admin' }
  },
  {
    id: 'DD-06',
    description: 'Code-free student registration bypassing invitation_codes',
    collection: 'users',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { uid: 'u99', role: 'student', branchId: 'b1', invitationCode: 'INVALID' }
  },
  {
    id: 'DD-07',
    description: 'Reusing an already consumed invitation code',
    collection: 'invitation_codes',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { code: 'EPM-NORTE-ALU-1001', status: 'used', usedByUid: 'u100' }
  },
  {
    id: 'DD-08',
    description: 'Student attempting to create a permanent weekly slot booking',
    collection: 'slot_bookings',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { studentUid: 's1', isPermanent: true, status: 'confirmed' }
  },
  {
    id: 'DD-09',
    description: 'Spoofing another admin UID in GPS + selfie attendance',
    collection: 'branch_attendance',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { adminUid: 'someone_else', latitude: 19.43, longitude: -99.13 }
  },
  {
    id: 'DD-10',
    description: 'Oversized 1MB string resource poisoning in class_logs',
    collection: 'class_logs',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { contentNotes: 'x'.repeat(10000) }
  },
  {
    id: 'DD-11',
    description: 'Backdated client-supplied timestamp in daily_income',
    collection: 'daily_income',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { amount: 500, createdAt: '2020-01-01T00:00:00Z' }
  },
  {
    id: 'DD-12',
    description: 'Unauthenticated read attempt on pre_enrollments PII',
    collection: 'pre_enrollments',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { auth: null }
  }
];
