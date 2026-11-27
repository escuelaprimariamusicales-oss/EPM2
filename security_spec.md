# Security Specification — Escuela Primaria Musical (Phase 0)

## 1. Data Invariants
1. **Zero Self-Escalation**: No user may create a `users/{uid}` document with `role == 'general_admin'` unless their verified token email matches the bootstrapped General Admin (`escuelaprimariamusical.es@gmail.com`).
2. **Invitation-Gated Onboarding**: A `branch_admin` or `student` profile can only be created atomically alongside redeeming an `active` document in `invitation_codes/{code}` matching the exact `role` and `branchId`.
3. **Branch Isolation**: A `branch_admin` can only read/write operational records (`student_attendance`, `monthly_reports`, `student_progress`, `daily_income`, `class_logs`, `branch_attendance`, `slot_configs`, `week_schedules`) belonging to their own `branchId`.
4. **Student Isolation**: A `student` can only read their own `student_attendance`, `monthly_reports`, `student_progress`, `users/{uid}/private/info`, and can only create/cancel non-permanent `slot_bookings` for their own `studentUid` within their assigned `branchId`.
5. **PII Isolation**: Student/user contact details (`email`, `phone`, `guardianName`, `guardianPhone`) are stored exclusively in `users/{uid}/private/info` and `pre_enrollments`, never exposed via blanket list queries.
6. **Strict Timestamp & Boundary Integrity**: All `createdAt`/`updatedAt` timestamps must equal `request.time`; all strings and arrays are bounded.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Assigned General Admin**: `{ uid: "attacker", role: "general_admin", ... }` -> DENIED (email mismatch).
2. **Role Escalation on Update**: Student updates `users/{uid}` with `{ role: "branch_admin" }` -> DENIED (`affectedKeys` guard).
3. **Shadow Field Injection**: Create `pre_enrollments` with extra field `{ isApproved: true }` -> DENIED (`keys().hasOnly()`).
4. **Unverified Email Spoof**: Request with `email == 'kevlas2012@gmail.com'` and `email_verified == false` -> DENIED (`isEmailVerified()`).
5. **Cross-Branch Student Read**: Branch A admin lists `student_attendance` for Branch B -> DENIED (`branchAdminUid` mismatch).
6. **Code-Free Registration**: Create `users/{uid}` with `role: "student"` and fake `invitationCode: "FAKE"` -> DENIED (`exists` + `getAfter` check).
7. **Reuse Consumed Code**: Redeem `invitation_codes/{code}` where `status == "used"` -> DENIED (`existing().status == 'active'`).
8. **Student Creating Permanent Slot**: Student creates `slot_bookings` with `isPermanent: true` -> DENIED (`incoming().isPermanent == false`).
9. **Spoofed GPS Attendance Author**: Branch admin submits `branch_attendance` with `adminUid: "otherUid"` -> DENIED (`incoming().adminUid == request.auth.uid`).
10. **Oversized String DoS**: Submit `class_logs` with 1MB `contentNotes` -> DENIED (`.size() <= 800`).
11. **Backdated Timestamp Forgery**: Create `daily_income` with `createdAt` set to past date -> DENIED (`createdAt == request.time`).
12. **Visitor Reading Pre-Enrollments**: Unauthenticated `list` on `pre_enrollments` -> DENIED (`isSignedIn()` required for reads).
