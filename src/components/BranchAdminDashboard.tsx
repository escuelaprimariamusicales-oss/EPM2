import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileBarChart2,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Printer,
  Search,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AdminAgenda,
  Branch,
  BranchAttendance,
  ClassLog,
  DailyIncome,
  DayOfWeek,
  HourSlot,
  HOUR_SLOTS,
  INSTRUMENTS_LIST,
  InvitationCode,
  MonthlyReport,
  OnlineClassContent,
  OnlineStudentSubmission,
  PaymentSchedule,
  PreEnrollment,
  SlotConfig,
  StudentAttendance,
  StudentProgress,
  StudyPlan,
  UserPrivateInfo,
  UserProfile,
  WeekSchedule,
} from '../types';
import {
  compressImageFileToDataUrl,
  createDefaultSlotConfig,
  evaluateStudentSolvency,
  formatCurrencyUSD,
  generateBranchInviteCode,
  getCurrentMonthKey,
  getTodayDateStr,
  getWeekKey,
  isOnlineBranch,
  LEGACY_HOUR_SLOT_MAP,
  makeBookingKey,
  makeCellKey,
  normalizeSlotConfig,
  normalizeWeekSchedule,
  sanitizeId,
} from '../lib/scheduleUtils';
import { InternalPreEnrollmentModal } from './InternalPreEnrollmentModal';
import { NoticeBell } from './NoticeBell';
import { OnlineContactModal } from './OnlineContactModal';
import { OnlineModulesAdmin } from './OnlineModulesAdmin';
import { OnlineStudentProgressPanel } from './OnlineStudentProgressPanel';
import { BranchSolicitudesBuilder } from './BranchSolicitudesBuilder';
import {
  applyPreEnrollmentSlotsToBatch,
  syncSolicitudAvailableSlots,
} from '../lib/solicitudFormDefaults';
import { ScheduleGrid } from './ScheduleGrid';

interface BranchAdminDashboardProps {
  profile: UserProfile;
  onSignOut: () => Promise<void>;
}

type BranchTab =
  | 'resumen'
  | 'asistencia_gps'
  | 'horario'
  | 'solicitudes'
  | 'modulos'
  | 'expedientes'
  | 'reportes'
  | 'operacion';

function buildBranchPreEnrollmentWhatsAppHref(pre: PreEnrollment, branchName: string): string {
  let digits = (pre.phone || '').replace(/\D/g, '');
  if (digits.length === 8) {
    digits = `503${digits}`;
  }
  const slotMatch = (pre.notes || '').match(/Horario elegido:\s*([^·]+)/i);
  const slotPart =
    slotMatch && !slotMatch[1].toLowerCase().includes('por confirmar')
      ? ` Horario elegido: ${slotMatch[1].trim()}.`
      : '';
  const greetingName =
    pre.guardianName && pre.guardianName !== 'Por confirmar'
      ? pre.guardianName
      : pre.studentName;
  const message = `¡Hola ${greetingName}! Le saludamos de Escuela Primaria Musical (${branchName}) para dar seguimiento a la preinscripción de ${pre.studentName} en ${pre.instrument}.${slotPart} ¿En qué le podemos ayudar para confirmar su horario e inscripción?`;
  const encoded = encodeURIComponent(message);
  return digits.length >= 8
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export const BranchAdminDashboard: React.FC<BranchAdminDashboardProps> = ({
  profile,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<BranchTab>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [branchInfo, setBranchInfo] = useState<Branch | null>(null);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<InvitationCode[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [preEnrollments, setPreEnrollments] = useState<PreEnrollment[]>([]);
  const [myCheckIns, setMyCheckIns] = useState<BranchAttendance[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<StudentAttendance[]>([]);
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [dailyIncome, setDailyIncome] = useState<DailyIncome[]>([]);
  const [classLogs, setClassLogs] = useState<ClassLog[]>([]);
  const [agendas, setAgendas] = useState<AdminAgenda[]>([]);

  const [weekKey, setWeekKey] = useState<string>(() => getWeekKey());
  const [slotConfig, setSlotConfig] = useState<SlotConfig | null>(null);
  const [weekSchedule, setWeekSchedule] = useState<WeekSchedule | null>(null);
  const [onlineClassContents, setOnlineClassContents] = useState<OnlineClassContent[]>([]);
  const [onlineSubmissions, setOnlineSubmissions] = useState<OnlineStudentSubmission[]>([]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactModalPre, setContactModalPre] = useState<PreEnrollment | null>(null);
  const [preEnrollModalOpen, setPreEnrollModalOpen] = useState(false);

  // GPS + Selfie state
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string>('');
  const [checkInNotes, setCheckInNotes] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const migratedSlotConfigBranchRef = useRef<string>('');
  const migratedWeekScheduleIdsRef = useRef<Set<string>>(new Set());

  // Student Dossier & Academic Assignment
  const [selectedStudentUid, setSelectedStudentUid] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentPrivateMap, setStudentPrivateMap] = useState<Record<string, UserPrivateInfo>>({});
  const [studentPrivate, setStudentPrivate] = useState<UserPrivateInfo | null>(null);
  const [studentProgress, setStudentProgress] = useState<StudentProgress | null>(null);
  const [displayNameEdit, setDisplayNameEdit] = useState('');
  const [instrumentEdit, setInstrumentEdit] = useState('Piano');
  const [studentActiveEdit, setStudentActiveEdit] = useState(true);
  const [paymentScheduleEdit, setPaymentScheduleEdit] = useState<PaymentSchedule>('biweekly_15_30');
  const [emailEdit, setEmailEdit] = useState('');
  const [phoneEdit, setPhoneEdit] = useState('');
  const [birthDateEdit, setBirthDateEdit] = useState('');
  const [assignPlanId, setAssignPlanId] = useState('');
  const [stageNote, setStageNote] = useState('');
  const [privateNotesEdit, setPrivateNotesEdit] = useState('');
  const [guardianEdit, setGuardianEdit] = useState('');
  const [guardianPhoneEdit, setGuardianPhoneEdit] = useState('');
  const [quickPayAmount, setQuickPayAmount] = useState('0');
  const [quickPayDate, setQuickPayDate] = useState(() => getTodayDateStr());
  const [quickPayConcept, setQuickPayConcept] = useState('');
  const [confirmDeleteStudentUid, setConfirmDeleteStudentUid] = useState<string | null>(null);

  // Mark student attendance form
  const [attDate, setAttDate] = useState(() => getTodayDateStr());
  const [attHour, setAttHour] = useState<HourSlot>(HOUR_SLOTS[0]);
  const [attStatus, setAttStatus] = useState<'present' | 'late' | 'absent' | 'excused'>('present');
  const [attNotes, setAttNotes] = useState('');

  // Monthly Report form
  const [repStudentUid, setRepStudentUid] = useState('');
  const [repMonthKey, setRepMonthKey] = useState(() => getCurrentMonthKey());
  const [repTechnical, setRepTechnical] = useState('90');
  const [repRhythm, setRepRhythm] = useState('88');
  const [repAttendanceRate, setRepAttendanceRate] = useState('95');
  const [repRepertoire, setRepRepertoire] = useState('');
  const [repObservations, setRepObservations] = useState('');

  // Daily Operation: Class log, Income, Branch Notice
  const [logDate, setLogDate] = useState(() => getTodayDateStr());
  const [logHour, setLogHour] = useState<HourSlot>(HOUR_SLOTS[0]);
  const [logInstrument, setLogInstrument] = useState('Piano');
  const [logStudents, setLogStudents] = useState('');
  const [logTopic, setLogTopic] = useState('');
  const [logNotes, setLogNotes] = useState('');

  const [incDate, setIncDate] = useState(() => getTodayDateStr());
  const [incAmount, setIncAmount] = useState('');
  const [incConcept, setIncConcept] = useState('');
  const [incCategory, setIncCategory] = useState<'tuition' | 'enrollment' | 'materials' | 'other'>('tuition');
  const [incLinkedStudent, setIncLinkedStudent] = useState<{ uid: string; name: string } | null>(null);

  const [branchNoticeTitle, setBranchNoticeTitle] = useState('');
  const [branchNoticeMsg, setBranchNoticeMsg] = useState('');

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        doc(db, 'branches', profile.branchId),
        (snap) => setBranchInfo(snap.exists() ? (snap.data() as Branch) : null),
        (e) => handleFirestoreError(e, OperationType.GET, `branches/${profile.branchId}`)
      ),
      onSnapshot(
        query(collection(db, 'users'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: UserProfile[] = [];
          snap.forEach((d) => {
            const u = d.data() as UserProfile;
            if (u.role === 'student') list.push(u);
          });
          setStudents(list);
          if (list.length > 0) {
            setSelectedStudentUid((p) => (p && list.some((s) => s.uid === p) ? p : list[0].uid));
            setRepStudentUid((p) => (p && list.some((s) => s.uid === p) ? p : list[0].uid));
          }
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'users')
      ),
      onSnapshot(
        query(collection(db, 'invitation_codes'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: InvitationCode[] = [];
          snap.forEach((d) => list.push(d.data() as InvitationCode));
          setInvites(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'invitation_codes')
      ),
      onSnapshot(
        query(collection(db, 'study_plans'), where('isActive', '==', true)),
        (snap) => {
          const list: StudyPlan[] = [];
          snap.forEach((d) => list.push(d.data() as StudyPlan));
          setStudyPlans(list);
          if (list.length > 0) {
            setAssignPlanId((p) => (p && list.some((sp) => sp.id === p) ? p : list[0].id));
          }
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'study_plans')
      ),
      onSnapshot(
        query(collection(db, 'pre_enrollments'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: PreEnrollment[] = [];
          snap.forEach((d) => list.push(d.data() as PreEnrollment));
          const getTs = (item: PreEnrollment) => {
            const c = item.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
            if (c && typeof c.toMillis === 'function') return c.toMillis();
            if (c && typeof c.seconds === 'number') return c.seconds * 1000;
            return 0;
          };
          list.sort((a, b) => getTs(b) - getTs(a));
          setPreEnrollments(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'pre_enrollments')
      ),
      onSnapshot(
        query(collection(db, 'branch_attendance'), where('adminUid', '==', profile.uid)),
        (snap) => {
          const list: BranchAttendance[] = [];
          snap.forEach((d) => list.push(d.data() as BranchAttendance));
          list.sort((a, b) => `${b.date} ${b.checkInTime}`.localeCompare(`${a.date} ${a.checkInTime}`));
          setMyCheckIns(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'branch_attendance')
      ),
      onSnapshot(
        query(collection(db, 'student_attendance'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: StudentAttendance[] = [];
          snap.forEach((d) => list.push(d.data() as StudentAttendance));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setStudentAttendance(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'student_attendance')
      ),
      onSnapshot(
        query(collection(db, 'monthly_reports'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: MonthlyReport[] = [];
          snap.forEach((d) => list.push(d.data() as MonthlyReport));
          list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
          setReports(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'monthly_reports')
      ),
      onSnapshot(
        query(collection(db, 'daily_income'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: DailyIncome[] = [];
          snap.forEach((d) => list.push(d.data() as DailyIncome));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setDailyIncome(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'daily_income')
      ),
      onSnapshot(
        query(collection(db, 'class_logs'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: ClassLog[] = [];
          snap.forEach((d) => list.push(d.data() as ClassLog));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setClassLogs(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'class_logs')
      ),
      onSnapshot(
        query(collection(db, 'admin_agendas'), where('branchAdminUid', '==', profile.uid)),
        (snap) => {
          const list: AdminAgenda[] = [];
          snap.forEach((d) => list.push(d.data() as AdminAgenda));
          list.sort((a, b) => b.targetDate.localeCompare(a.targetDate));
          setAgendas(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'admin_agendas')
      ),
      onSnapshot(
        doc(db, 'slot_configs', profile.branchId),
        (snap) => {
          if (!snap.exists()) {
            setSlotConfig(null);
            return;
          }
          const { config: normalized, migrated } = normalizeSlotConfig(snap.data() as SlotConfig);
          setSlotConfig(normalized);
          if (migrated && migratedSlotConfigBranchRef.current !== profile.branchId) {
            migratedSlotConfigBranchRef.current = profile.branchId;
            void (async () => {
              try {
                await setDoc(doc(db, 'slot_configs', profile.branchId), {
                  branchId: normalized.branchId,
                  branchAdminUid: normalized.branchAdminUid || profile.uid,
                  slots: normalized.slots,
                  updatedAt: serverTimestamp(),
                });
                const bookingsSnap = await getDocs(
                  query(collection(db, 'slot_bookings'), where('branchAdminUid', '==', profile.uid))
                );
                const legacyUpdates: Promise<unknown>[] = [];
                bookingsSnap.forEach((bDoc) => {
                  const data = bDoc.data() as { hourSlot?: string };
                  const mapped = data.hourSlot ? LEGACY_HOUR_SLOT_MAP[data.hourSlot] : undefined;
                  if (mapped) {
                    legacyUpdates.push(
                      updateDoc(bDoc.ref, { hourSlot: mapped, updatedAt: serverTimestamp() })
                    );
                  }
                });
                if (legacyUpdates.length > 0) {
                  await Promise.all(legacyUpdates);
                }
                void syncSolicitudAvailableSlots(profile.branchId, normalized);
              } catch (migErr) {
                console.warn('No se pudo persistir migración de horario:', migErr);
              }
            })();
          }
        },
        (e) => handleFirestoreError(e, OperationType.GET, `slot_configs/${profile.branchId}`)
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [profile.uid, profile.branchId]);

  const isOnlineBranchAccount =
    isOnlineBranch(branchInfo) || isOnlineBranch(profile.branchName);

  useEffect(() => {
    if (!isOnlineBranchAccount) {
      setOnlineClassContents([]);
      setOnlineSubmissions([]);
      return;
    }
    const unsubContents = onSnapshot(
      query(collection(db, 'online_class_contents'), where('branchId', '==', profile.branchId)),
      (snap) => {
        const list: OnlineClassContent[] = [];
        snap.forEach((d) => list.push(d.data() as OnlineClassContent));
        list.sort((a, b) => a.classOrder - b.classOrder);
        setOnlineClassContents(list);
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'online_class_contents')
    );
    const unsubSubs = onSnapshot(
      query(collection(db, 'online_student_submissions'), where('branchId', '==', profile.branchId)),
      (snap) => {
        const list: OnlineStudentSubmission[] = [];
        snap.forEach((d) => list.push(d.data() as OnlineStudentSubmission));
        setOnlineSubmissions(list);
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'online_student_submissions')
    );
    return () => {
      unsubContents();
      unsubSubs();
    };
  }, [isOnlineBranchAccount, profile.branchId]);

  useEffect(() => {
    const sId = `${profile.branchId}_${weekKey}`;
    const unsub = onSnapshot(
      doc(db, 'week_schedules', sId),
      (snap) => {
        if (!snap.exists()) {
          setWeekSchedule(null);
          return;
        }
        const { schedule: normalizedWs, migrated } = normalizeWeekSchedule(
          snap.data() as WeekSchedule
        );
        setWeekSchedule(normalizedWs);
        if (migrated && !migratedWeekScheduleIdsRef.current.has(sId)) {
          migratedWeekScheduleIdsRef.current.add(sId);
          void setDoc(doc(db, 'week_schedules', sId), {
            id: normalizedWs.id,
            branchId: normalizedWs.branchId,
            weekKey: normalizedWs.weekKey,
            bookings: normalizedWs.bookings,
            updatedAt: serverTimestamp(),
          }).catch((migErr) => {
            console.warn('No se pudo persistir migración semanal:', migErr);
          });
        }
      },
      (e) => handleFirestoreError(e, OperationType.GET, `week_schedules/${sId}`)
    );
    return () => unsub();
  }, [profile.branchId, weekKey]);

  // Keep published public Solicitudes form slots aligned with live branch schedule
  useEffect(() => {
    if (!slotConfig) return;
    if (weekKey !== getWeekKey()) return;
    void syncSolicitudAvailableSlots(profile.branchId, slotConfig, weekSchedule);
  }, [profile.branchId, weekKey, slotConfig, weekSchedule]);

  // Load private info map for all branch students (for left table view)
  useEffect(() => {
    if (students.length === 0) {
      setStudentPrivateMap({});
      return;
    }
    let cancelled = false;
    const loadAllPrivate = async () => {
      const entries = await Promise.all(
        students.map(async (st) => {
          try {
            const snap = await getDoc(doc(db, 'users', st.uid, 'private', 'info'));
            return snap.exists() ? ([st.uid, snap.data() as UserPrivateInfo] as const) : null;
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      const nextMap: Record<string, UserPrivateInfo> = {};
      for (const entry of entries) {
        if (entry) nextMap[entry[0]] = entry[1];
      }
      setStudentPrivateMap(nextMap);
    };
    void loadAllPrivate();
    return () => {
      cancelled = true;
    };
  }, [students]);

  // Load selected student's private info & progress into right-hand profile editor
  useEffect(() => {
    if (!selectedStudentUid) {
      setStudentPrivate(null);
      setStudentProgress(null);
      return;
    }
    const stObj = students.find((s) => s.uid === selectedStudentUid);
    if (stObj) {
      setDisplayNameEdit(stObj.displayName || '');
      setInstrumentEdit(stObj.instrument || 'Piano');
      setStudentActiveEdit(stObj.active !== false);
      setPaymentScheduleEdit(stObj.paymentSchedule || 'biweekly_15_30');
      setQuickPayAmount('0');
      setQuickPayConcept(`Colegiatura - ${stObj.displayName}`);
      if (stObj.studyPlanId) setAssignPlanId(stObj.studyPlanId);
    }

    const load = async () => {
      try {
        const privSnap = await getDoc(doc(db, 'users', selectedStudentUid, 'private', 'info'));
        if (privSnap.exists()) {
          const p = privSnap.data() as UserPrivateInfo;
          setStudentPrivate(p);
          setStudentPrivateMap((prev) => ({ ...prev, [selectedStudentUid]: p }));
          setEmailEdit(p.email || '');
          setPhoneEdit(p.phone || '');
          setBirthDateEdit(p.birthDate || '');
          setPrivateNotesEdit(p.academicNotes || '');
          setGuardianEdit(p.guardianName || '');
          setGuardianPhoneEdit(p.guardianPhone || '');
        } else {
          setStudentPrivate(null);
          setEmailEdit('');
          setPhoneEdit('');
          setBirthDateEdit('');
          setPrivateNotesEdit('');
          setGuardianEdit('');
          setGuardianPhoneEdit('');
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, `users/${selectedStudentUid}/private/info`);
      }
    };
    void load();

    const unsubProg = onSnapshot(
      doc(db, 'student_progress', selectedStudentUid),
      (snap) => {
        if (snap.exists()) {
          const pr = snap.data() as StudentProgress;
          setStudentProgress(pr);
          setStageNote(pr.currentStageNote || '');
          if (pr.studyPlanId) setAssignPlanId(pr.studyPlanId);
        } else {
          setStudentProgress(null);
          setStageNote('');
        }
      },
      (e) => handleFirestoreError(e, OperationType.GET, `student_progress/${selectedStudentUid}`)
    );
    return () => unsubProg();
  }, [selectedStudentUid, students]);

  // Stop webcam stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleCaptureGps = () => {
    setErrorMsg(null);
    if (!navigator.geolocation) {
      setErrorMsg('Este dispositivo o navegador no soporta geolocalización GPS.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setErrorMsg(`No pudimos obtener la ubicación GPS (${err.message}). Permite el acceso a ubicación.`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleStartCamera = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setErrorMsg('No se pudo activar la cámara en vivo. Usa el botón de subir selfie desde tu cámara o galería.');
    }
  };

  const handleSnapSelfie = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const maxDim = 340;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 340, video.videoHeight || 340));
    canvas.width = Math.round((video.videoWidth || 340) * scale);
    canvas.height = Math.round((video.videoHeight || 340) * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    setSelfieDataUrl(dataUrl);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleSelfieFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 340, 0.65);
      setSelfieDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error procesando imagen.');
    }
  };

  const handleSubmitGpsAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    if (!gpsCoords) {
      setErrorMsg('Debes capturar tu ubicación GPS actual antes de registrar asistencia.');
      return;
    }
    if (!selfieDataUrl || selfieDataUrl.length < 20) {
      setErrorMsg('Debes tomar o subir una selfie en las instalaciones para constatar asistencia.');
      return;
    }
    const now = new Date();
    const checkInTime = now.toTimeString().slice(0, 5);
    const id = sanitizeId(`ATT_${profile.branchId}_${Date.now()}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'branch_attendance', id), {
        id,
        branchId: profile.branchId,
        branchName: profile.branchName,
        adminUid: profile.uid,
        adminName: profile.displayName,
        date: getTodayDateStr(),
        checkInTime,
        latitude: gpsCoords.lat,
        longitude: gpsCoords.lng,
        accuracyMeters: gpsCoords.accuracy,
        selfieDataUrl,
        notes: checkInNotes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
      setSelfieDataUrl('');
      setCheckInNotes('');
      setFeedback('Asistencia con ubicación GPS y selfie registrada correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la asistencia.');
    } finally {
      setBusy(false);
    }
  };

  // Schedule Grid Actions
  const handleToggleCellCapacity = async (day: DayOfWeek, hour: HourSlot, count: 0 | 1 | 2) => {
    const base = slotConfig || createDefaultSlotConfig(profile.branchId, profile.uid);
    const cellKey = makeCellKey(day, hour);
    const existingCell = base.slots[cellKey] || { enabledCount: 2, permanent1: null, permanent2: null };
    const updatedSlots = {
      ...base.slots,
      [cellKey]: {
        ...existingCell,
        enabledCount: count,
      },
    };
    const nextConfig: SlotConfig = {
      branchId: profile.branchId,
      branchAdminUid: profile.uid,
      slots: updatedSlots,
    };
    await setDoc(doc(db, 'slot_configs', profile.branchId), {
      ...nextConfig,
      updatedAt: serverTimestamp(),
    });
    void syncSolicitudAvailableSlots(profile.branchId, nextConfig);
  };

  const handleAssignPermanent = async (
    day: DayOfWeek,
    hour: HourSlot,
    slotIndex: 1 | 2,
    student: UserProfile | null
  ) => {
    const base = slotConfig || createDefaultSlotConfig(profile.branchId, profile.uid);
    const cellKey = makeCellKey(day, hour);
    const existingCell = base.slots[cellKey] || { enabledCount: 2, permanent1: null, permanent2: null };
    const holder = student
      ? {
          studentUid: student.uid,
          studentName: student.displayName,
          instrument: student.instrument || 'Instrumento',
        }
      : null;

    const updatedCell = {
      ...existingCell,
      enabledCount: student && existingCell.enabledCount < slotIndex ? slotIndex : existingCell.enabledCount,
      permanent1: slotIndex === 1 ? holder : existingCell.permanent1 || null,
      permanent2: slotIndex === 2 ? holder : existingCell.permanent2 || null,
    };

    const nextConfig: SlotConfig = {
      branchId: profile.branchId,
      branchAdminUid: profile.uid,
      slots: {
        ...base.slots,
        [cellKey]: updatedCell,
      },
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'slot_configs', profile.branchId), {
      ...nextConfig,
      updatedAt: serverTimestamp(),
    });

    if (student) {
      const bookingId = sanitizeId(`PERM_${profile.branchId}_${day}_${hour}_${slotIndex}_${Date.now()}`);
      batch.set(doc(db, 'slot_bookings', bookingId), {
        id: bookingId,
        branchId: profile.branchId,
        branchAdminUid: profile.uid,
        weekKey: 'PERMANENT',
        dayOfWeek: day,
        hourSlot: hour,
        slotIndex,
        isPermanent: true,
        studentUid: student.uid,
        studentName: student.displayName,
        instrument: student.instrument || 'Instrumento',
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    void syncSolicitudAvailableSlots(profile.branchId, nextConfig);
    setFeedback(
      student
        ? `Cupo permanente asignado a ${student.displayName} (${day} ${hour}).`
        : `Espacio permanente liberado (${day} ${hour}).`
    );
  };

  const handleAdminClearWeeklyBooking = async (
    day: DayOfWeek,
    hour: HourSlot,
    slotIndex: 1 | 2,
    bookingId: string
  ) => {
    const sId = `${profile.branchId}_${weekKey}`;
    const bKey = makeBookingKey(day, hour, slotIndex);
    const batch = writeBatch(db);
    batch.update(doc(db, 'week_schedules', sId), {
      [`bookings.${bKey}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'slot_bookings', bookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    if (weekKey === getWeekKey()) {
      void syncSolicitudAvailableSlots(profile.branchId, slotConfig);
    }
    setFeedback('Reserva semanal liberada.');
  };

  // Student Dossier & Academic Actions
  const createInviteCodeForStudent = async (rawName: string) => {
    const prefix = branchInfo?.codePrefix || 'SUC';
    const code = generateBranchInviteCode(prefix, 'student');
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await setDoc(doc(db, 'invitation_codes', code), {
        code,
        role: 'student',
        branchId: profile.branchId,
        branchName: profile.branchName,
        branchCodePrefix: prefix,
        targetName: rawName.trim().slice(0, 100) || 'Alumno nuevo',
        createdByUid: profile.uid,
        branchAdminUid: profile.uid,
        status: 'active',
        usedByUid: '',
        createdAt: serverTimestamp(),
      });
      setFeedback(`Código de alumno generado para ${profile.branchName}: ${code}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invitation_codes/${code}`);
    } finally {
      setBusy(false);
    }
  };

  const handleStudentPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStudentUid) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 0.65);
      if (dataUrl.length > 120000) {
        setErrorMsg('La fotografía supera el límite permitido. Elige una imagen más ligera.');
        return;
      }
      await updateDoc(doc(db, 'users', selectedStudentUid), {
        photoDataUrl: dataUrl,
        updatedAt: serverTimestamp(),
      });
      setFeedback('Foto del perfil del alumno actualizada.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${selectedStudentUid}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSaveStudentDossierAndPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentUid) return;
    const plan = studyPlans.find((p) => p.id === assignPlanId);
    const student = students.find((s) => s.uid === selectedStudentUid);
    if (!student) return;

    const cleanName = displayNameEdit.trim().slice(0, 100);
    if (cleanName.length < 2) {
      setErrorMsg('El nombre del alumno debe tener al menos 2 caracteres.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      const userUpdate: Record<string, unknown> = {
        displayName: cleanName,
        instrument: instrumentEdit.slice(0, 80),
        active: studentActiveEdit,
        paymentSchedule: paymentScheduleEdit,
        updatedAt: serverTimestamp(),
      };
      if (plan) {
        const completed = studentProgress?.completedModuleIndices || [];
        const pct =
          plan.modules.length > 0
            ? Math.round((completed.length / plan.modules.length) * 100)
            : 0;
        userUpdate.studyPlanId = plan.id;
        batch.set(doc(db, 'student_progress', student.uid), {
          studentUid: student.uid,
          branchId: profile.branchId,
          branchAdminUid: profile.uid,
          studyPlanId: plan.id,
          studyPlanTitle: plan.title,
          completedModuleIndices: completed,
          currentStageNote: stageNote.trim().slice(0, 500),
          overallPercentage: pct,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', student.uid), userUpdate);

      const updatedPrivate: UserPrivateInfo = {
        uid: student.uid,
        email: emailEdit.trim().slice(0, 160),
        phone: phoneEdit.trim().slice(0, 40),
        guardianName: guardianEdit.trim().slice(0, 120),
        guardianPhone: guardianPhoneEdit.trim().slice(0, 40),
        birthDate: birthDateEdit.trim().slice(0, 20),
        academicNotes: privateNotesEdit.trim().slice(0, 1000),
      };
      batch.set(doc(db, 'users', student.uid, 'private', 'info'), {
        ...updatedPrivate,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setStudentPrivate(updatedPrivate);
      setStudentPrivateMap((prev) => ({ ...prev, [student.uid]: updatedPrivate }));
      setFeedback(`Perfil y expediente actualizados para ${cleanName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${student.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudentCascade = async (student: UserProfile) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const nameLower = student.displayName.trim().toLowerCase();

      // 1. Free permanent schedule slots in slot_configs/{branchId}
      let nextSlotConfig: SlotConfig | null = null;
      let freedPermanentCount = 0;
      const slotConfigRef = doc(db, 'slot_configs', profile.branchId);
      const slotSnap = await getDoc(slotConfigRef);
      if (slotSnap.exists()) {
        const cfg = slotSnap.data() as SlotConfig;
        const updatedSlots: SlotConfig['slots'] = { ...(cfg.slots || {}) };
        let changedSlots = false;

        for (const [cellKey, cell] of Object.entries(updatedSlots)) {
          let nextP1 = cell.permanent1 || null;
          let nextP2 = cell.permanent2 || null;
          let cellChanged = false;
          if (nextP1?.studentUid === student.uid) {
            nextP1 = null;
            freedPermanentCount += 1;
            cellChanged = true;
          }
          if (nextP2?.studentUid === student.uid) {
            nextP2 = null;
            freedPermanentCount += 1;
            cellChanged = true;
          }
          if (cellChanged) {
            updatedSlots[cellKey] = {
              ...cell,
              permanent1: nextP1,
              permanent2: nextP2,
            };
            changedSlots = true;
          }
        }

        if (changedSlots) {
          nextSlotConfig = {
            branchId: profile.branchId,
            branchAdminUid: cfg.branchAdminUid || profile.uid,
            slots: updatedSlots,
          };
          await setDoc(slotConfigRef, {
            ...nextSlotConfig,
            updatedAt: serverTimestamp(),
          });
        } else {
          nextSlotConfig = cfg;
        }
      }

      // 2. Collect all student-linked records safely using authorized branch queries
      const refsToDelete: DocumentReference[] = [];
      const affectedWeekKeys = new Set<string>([getWeekKey(), weekKey]);
      let deletedPaymentsCount = 0;

      const [
        bookingsSnap,
        incomeSnap,
        attendanceSnap,
        reportsSnap,
        invitesSnap,
        preEnrollSnap,
        progressSnap,
        submissionsSnap,
      ] = await Promise.all([
        getDocs(
          query(collection(db, 'slot_bookings'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'daily_income'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'student_attendance'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'monthly_reports'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'invitation_codes'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'pre_enrollments'), where('branchAdminUid', '==', profile.uid))
        ),
        getDocs(
          query(collection(db, 'student_progress'), where('branchAdminUid', '==', profile.uid))
        ),
        isOnlineBranchAccount
          ? getDocs(
              query(
                collection(db, 'online_student_submissions'),
                where('branchId', '==', profile.branchId)
              )
            )
          : Promise.resolve(null),
      ]);

      bookingsSnap.forEach((d) => {
        const data = d.data() as { studentUid?: string; weekKey?: string };
        if (data.studentUid === student.uid) {
          refsToDelete.push(d.ref);
          if (data.weekKey && data.weekKey !== 'PERMANENT') {
            affectedWeekKeys.add(data.weekKey);
          }
        }
      });

      incomeSnap.forEach((d) => {
        const inc = d.data() as DailyIncome;
        const matchedByUid = inc.studentUid === student.uid;
        const matchedLegacy =
          !inc.studentUid &&
          (inc.category === 'tuition' || inc.category === 'enrollment') &&
          nameLower.length >= 3 &&
          (inc.concept || '').toLowerCase().includes(nameLower);
        if (matchedByUid || matchedLegacy) {
          refsToDelete.push(d.ref);
          deletedPaymentsCount += 1;
        }
      });

      attendanceSnap.forEach((d) => {
        const data = d.data() as StudentAttendance;
        if (data.studentUid === student.uid) refsToDelete.push(d.ref);
      });

      reportsSnap.forEach((d) => {
        const data = d.data() as MonthlyReport;
        if (data.studentUid === student.uid) refsToDelete.push(d.ref);
      });

      invitesSnap.forEach((d) => {
        const data = d.data() as InvitationCode;
        if (
          data.role === 'student' &&
          (data.usedByUid === student.uid ||
            (student.invitationCode && data.code === student.invitationCode))
        ) {
          refsToDelete.push(d.ref);
        }
      });

      preEnrollSnap.forEach((d) => {
        const pe = d.data() as PreEnrollment;
        if (student.uid === sanitizeId(`STU_${pe.id}`)) {
          refsToDelete.push(d.ref);
        }
      });

      progressSnap.forEach((d) => {
        if (d.id === student.uid) {
          refsToDelete.push(d.ref);
        }
      });

      if (submissionsSnap) {
        submissionsSnap.forEach((d) => {
          const data = d.data() as OnlineStudentSubmission;
          if (data.studentUid === student.uid) refsToDelete.push(d.ref);
        });
      }

      // 3. Free any weekly bookings in week_schedules/{branchId}_{wk}
      let freedWeeklyCount = 0;
      for (const wk of affectedWeekKeys) {
        const wsRef = doc(db, 'week_schedules', `${profile.branchId}_${wk}`);
        let wsSnap;
        try {
          wsSnap = await getDoc(wsRef);
        } catch (wsErr) {
          const code = (wsErr as { code?: string })?.code || '';
          // Missing week_schedules docs trigger permission-denied because allow get reads existing().branchId
          if (code === 'permission-denied') continue;
          throw wsErr;
        }
        if (!wsSnap.exists()) continue;
        const ws = wsSnap.data() as WeekSchedule;
        const patch: Record<string, unknown> = {};
        let foundInWeek = false;
        for (const [bKey, entry] of Object.entries(ws.bookings || {})) {
          if (entry?.studentUid === student.uid) {
            patch[`bookings.${bKey}`] = deleteField();
            foundInWeek = true;
            freedWeeklyCount += 1;
          }
        }
        if (foundInWeek) {
          patch.updatedAt = serverTimestamp();
          await updateDoc(wsRef, patch);
        }
      }

      // 4. Only queue private/info if it exists (allow get safely checks parent users/{uid} doc)
      const privateRef = doc(db, 'users', student.uid, 'private', 'info');
      const privateSnap = await getDoc(privateRef);
      if (privateSnap.exists()) {
        refsToDelete.push(privateRef);
      }
      refsToDelete.push(doc(db, 'users', student.uid));

      // Commit deletions in safe chunks (users/{uid} is last so private/info rule check always passes)
      const CHUNK_SIZE = 380;
      for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
        const chunk = refsToDelete.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
      }

      // 5. Sync public Solicitudes form availability immediately
      void syncSolicitudAvailableSlots(profile.branchId, nextSlotConfig);

      setConfirmDeleteStudentUid(null);
      setStudentPrivateMap((prev) => {
        const next = { ...prev };
        delete next[student.uid];
        return next;
      });
      const remaining = students.filter((s) => s.uid !== student.uid);
      setSelectedStudentUid(remaining[0]?.uid || '');

      const totalFreed = freedPermanentCount + freedWeeklyCount;
      setFeedback(
        `Alumno "${student.displayName}" eliminado definitivamente (${deletedPaymentsCount} pago${
          deletedPaymentsCount === 1 ? '' : 's'
        } borrado${deletedPaymentsCount === 1 ? '' : 's'} · ${totalFreed} horario${
          totalFreed === 1 ? '' : 's'
        } liberado${totalFreed === 1 ? '' : 's'}).`
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('Error deleting student cascade:', detail);
      setErrorMsg(
        detail.toLowerCase().includes('permission')
          ? 'Permiso denegado al eliminar uno de los registros del alumno. Recarga la página e intenta nuevamente.'
          : `No se pudo eliminar al alumno: ${detail}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePreEnrollmentStatusChange = async (
    pe: PreEnrollment,
    nextStatus: PreEnrollment['status'],
    openStudentProfile = true
  ) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (nextStatus === 'enrolled') {
        const studentDocId = sanitizeId(`STU_${pe.id}`);
        const alreadyExists = students.some((s) => s.uid === studentDocId);
        const batch = writeBatch(db);
        batch.update(doc(db, 'pre_enrollments', pe.id), {
          status: 'enrolled',
          updatedAt: serverTimestamp(),
        });
        if (!alreadyExists) {
          batch.set(doc(db, 'users', studentDocId), {
            uid: studentDocId,
            displayName: pe.studentName.trim().slice(0, 100),
            role: 'student',
            branchId: profile.branchId,
            branchName: profile.branchName,
            branchAdminUid: profile.uid,
            instrument: pe.instrument || 'Piano',
            studyPlanId: '',
            active: true,
            invitationCode: '',
            paymentSchedule: 'biweekly_15_30',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', studentDocId, 'private', 'info'), {
            uid: studentDocId,
            email: (pe.email || '').slice(0, 160),
            phone: (pe.phone || '').slice(0, 40),
            guardianName: (pe.guardianName || '').slice(0, 120),
            guardianPhone: (pe.phone || '').slice(0, 40),
            birthDate: '',
            academicNotes: `Preinscripción (${pe.studentAge} años · turno ${
              pe.preferredShift === 'morning' ? 'matutino' : 'vespertino'
            })${pe.notes ? ': ' + pe.notes : ''}`.slice(0, 1000),
            updatedAt: serverTimestamp(),
          });
        }
        const { assignedLabels, skippedLabels, updatedSlotConfig } =
          await applyPreEnrollmentSlotsToBatch({
            batch,
            branchId: profile.branchId,
            branchAdminUid: profile.uid,
            studentUid: studentDocId,
            studentName: pe.studentName,
            instrument: pe.instrument || 'Piano',
            notes: pe.notes,
          });
        await batch.commit();
        if (updatedSlotConfig) {
          void syncSolicitudAvailableSlots(profile.branchId, updatedSlotConfig);
        }
        setSelectedStudentUid(studentDocId);
        if (openStudentProfile) {
          setActiveTab('expedientes');
        }
        const scheduleSummary =
          assignedLabels.length > 0
            ? ` Horario fijado permanentemente: ${assignedLabels.join(' y ')}.`
            : '';
        const skippedSummary =
          skippedLabels.length > 0
            ? ` Nota: no se pudo fijar ${skippedLabels.join(' y ')} porque ya no había cupo libre.`
            : '';
        setFeedback(
          `${pe.studentName} pasó a ser alumno activo en ${profile.branchName}.${scheduleSummary}${skippedSummary} Selecciona "Realizar primer pago" en su perfil para registrar su colegiatura en USD.`
        );
        return;
      }

      await updateDoc(doc(db, 'pre_enrollments', pe.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Estado de preinscripción de ${pe.studentName} actualizado.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `pre_enrollments/${pe.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRedirectToInitialIncome = (student: UserProfile) => {
    setIncDate(getTodayDateStr());
    setIncAmount('8');
    setIncCategory('enrollment');
    setIncConcept(`Matrícula inicial - ${student.displayName}`);
    setIncLinkedStudent({ uid: student.uid, name: student.displayName });
    jumpToSection('operacion', 'branch-income-form');
  };

  const handleRecordStudentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.uid === selectedStudentUid);
    if (!student) return;
    const isFirst = evaluateStudentSolvency(student, dailyIncome).lastPayment === null;
    const amount = isFirst ? 8 : Number(quickPayAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMsg('Ingresa un monto válido en USD mayor a 0.');
      return;
    }
    const defaultConcept = isFirst
      ? `Matrícula inicial - ${student.displayName}`
      : `Colegiatura - ${student.displayName}`;
    const resolvedConcept =
      isFirst && quickPayConcept.trim().startsWith('Colegiatura - ')
        ? defaultConcept
        : quickPayConcept.trim() || defaultConcept;

    const id = sanitizeId(`INC_${profile.branchId}_${student.uid}_${Date.now()}`);
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await setDoc(doc(db, 'daily_income', id), {
        id,
        branchId: profile.branchId,
        branchName: profile.branchName,
        branchAdminUid: profile.uid,
        date: quickPayDate,
        amount,
        concept: resolvedConcept.slice(0, 160),
        category: isFirst ? 'enrollment' : 'tuition',
        recordedByUid: profile.uid,
        recordedByName: profile.displayName,
        studentUid: student.uid,
        studentName: student.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
      setQuickPayAmount('0');
      setFeedback(
        `${isFirst ? 'Matrícula inicial' : 'Pago'} de ${formatCurrencyUSD(amount)} registrada para ${student.displayName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `daily_income/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStudentModule = async (moduleIndex: number) => {
    if (!selectedStudentUid || !studentProgress) return;
    const plan = studyPlans.find((p) => p.id === studentProgress.studyPlanId);
    const total = plan?.modules.length || 1;
    const exists = studentProgress.completedModuleIndices.includes(moduleIndex);
    const updatedIndices = exists
      ? studentProgress.completedModuleIndices.filter((i) => i !== moduleIndex)
      : [...studentProgress.completedModuleIndices, moduleIndex].sort((a, b) => a - b);
    const pct = Math.min(100, Math.round((updatedIndices.length / total) * 100));

    await setDoc(doc(db, 'student_progress', selectedStudentUid), {
      ...studentProgress,
      completedModuleIndices: updatedIndices,
      overallPercentage: pct,
      updatedAt: serverTimestamp(),
    });
  };

  const handleQuickStudentAttendance = async (
    student: UserProfile,
    status: 'present' | 'late' | 'absent' | 'excused'
  ) => {
    const existingDayRec = studentAttendance.find(
      (sa) => sa.studentUid === student.uid && sa.date === attDate
    );
    const statusLabels: Record<'present' | 'late' | 'absent' | 'excused', string> = {
      present: 'Presente',
      late: 'Tardanza',
      absent: 'Ausente',
      excused: 'Justificado',
    };
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (existingDayRec) {
        await updateDoc(doc(db, 'student_attendance', existingDayRec.id), {
          status,
          hourSlot: attHour,
          notes: attNotes.trim().slice(0, 400) || existingDayRec.notes || '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = sanitizeId(`SA_${profile.branchId}_${student.uid}_${attDate}_${Date.now()}`);
        await setDoc(doc(db, 'student_attendance', id), {
          id,
          branchId: profile.branchId,
          branchAdminUid: profile.uid,
          studentUid: student.uid,
          studentName: student.displayName,
          date: attDate,
          hourSlot: attHour,
          status,
          notes: attNotes.trim().slice(0, 400),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setAttNotes('');
      setFeedback(`Asistencia del ${attDate} marcada para ${student.displayName}: ${statusLabels[status]}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'student_attendance');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkStudentAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.uid === selectedStudentUid);
    if (!student) return;
    await handleQuickStudentAttendance(student, attStatus);
  };

  const handleCreateMonthlyReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.uid === repStudentUid);
    if (!student) return;
    const id = sanitizeId(`REP_${student.uid}_${repMonthKey}_${Date.now()}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'monthly_reports', id), {
        id,
        branchId: profile.branchId,
        branchName: profile.branchName,
        branchAdminUid: profile.uid,
        studentUid: student.uid,
        studentName: student.displayName,
        monthKey: repMonthKey,
        instrument: student.instrument || 'Instrumento',
        technicalScore: Number(repTechnical),
        rhythmReadingScore: Number(repRhythm),
        attendanceRate: Number(repAttendanceRate),
        repertoireSummary: repRepertoire.trim().slice(0, 500),
        observations: repObservations.trim().slice(0, 1000),
        createdByUid: profile.uid,
        createdAt: serverTimestamp(),
      });
      setRepRepertoire('');
      setRepObservations('');
      setFeedback(`Reporte mensual ${repMonthKey} generado para ${student.displayName}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateClassLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = sanitizeId(`CL_${profile.branchId}_${Date.now()}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'class_logs', id), {
        id,
        branchId: profile.branchId,
        branchName: profile.branchName,
        branchAdminUid: profile.uid,
        date: logDate,
        hourSlot: logHour,
        instrument: logInstrument,
        teacherName: profile.displayName,
        studentsSummary: logStudents.trim().slice(0, 200),
        topicCovered: logTopic.trim().slice(0, 180),
        contentNotes: logNotes.trim().slice(0, 800),
        createdAt: serverTimestamp(),
      });
      setLogStudents('');
      setLogTopic('');
      setLogNotes('');
      setFeedback('Bitácora de clase impartida registrada.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(incAmount);
    if (!Number.isFinite(amount) || amount < 0) return;
    const id = sanitizeId(`INC_${profile.branchId}_${Date.now()}`);
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, unknown> = {
        id,
        branchId: profile.branchId,
        branchName: profile.branchName,
        branchAdminUid: profile.uid,
        date: incDate,
        amount,
        concept: incConcept.trim().slice(0, 160),
        category: incCategory,
        recordedByUid: profile.uid,
        recordedByName: profile.displayName,
        createdAt: serverTimestamp(),
      };
      if (incLinkedStudent) {
        payload.studentUid = incLinkedStudent.uid;
        payload.studentName = incLinkedStudent.name.slice(0, 120);
      }
      await setDoc(doc(db, 'daily_income', id), payload);
      setIncAmount('');
      setIncConcept('');
      setIncLinkedStudent(null);
      setFeedback('Ingreso diario registrado correctamente.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `daily_income/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handlePublishBranchNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = sanitizeId(`BN_${profile.branchId}_${Date.now()}`);
    const nowIso = new Date().toISOString();
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'branch_bulletins', profile.branchId),
        {
          branchId: profile.branchId,
          items: arrayUnion({
            id,
            title: branchNoticeTitle.trim().slice(0, 120),
            message: branchNoticeMsg.trim().slice(0, 800),
            targetRole: 'student',
            branchId: profile.branchId,
            branchAdminUid: profile.uid,
            priority: 'normal',
            authorName: profile.displayName,
            createdByUid: profile.uid,
            createdAtIso: nowIso,
          }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setBranchNoticeTitle('');
      setBranchNoticeMsg('');
      setFeedback('Aviso enviado a la campana de los alumnos de esta sucursal.');
    } finally {
      setBusy(false);
    }
  };

  const selectedStudent = students.find((s) => s.uid === selectedStudentUid) || null;
  const activePlanForStudent = studyPlans.find(
    (p) => p.id === (studentProgress?.studyPlanId || selectedStudent?.studyPlanId || '')
  );

  const navItems: { id: BranchTab; label: string; icon: React.ReactNode }[] = [
    { id: 'resumen', label: 'Resumen de Sucursal', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'asistencia_gps', label: 'Asistencia GPS + Selfie', icon: <Camera className="w-4 h-4" /> },
    { id: 'horario', label: 'Horario general', icon: <Calendar className="w-4 h-4" /> },
    { id: 'solicitudes', label: 'Solicitudes', icon: <Smartphone className="w-4 h-4" /> },
    ...(isOnlineBranchAccount
      ? [{ id: 'modulos' as BranchTab, label: 'Módulos de clases', icon: <Video className="w-4 h-4" /> }]
      : []),
    { id: 'expedientes', label: 'Alumnos y expedientes', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'reportes', label: 'Reportes mensuales', icon: <FileBarChart2 className="w-4 h-4" /> },
    { id: 'operacion', label: 'Clases e ingresos', icon: <ClipboardCheck className="w-4 h-4" /> },
  ];

  const jumpToSection = (tab: BranchTab, elementId: string) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex overflow-x-clip">
      <aside className="hidden lg:flex flex-col w-68 bg-white border-r border-epm-border p-5 shrink-0 no-print">
        <div className="flex items-center gap-3 pb-5 mb-5 border-b border-epm-border">
          <img
            src="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
            alt="Logo EPM"
            className="w-9 h-9 object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-serif font-semibold truncate">Admin de Sucursal</p>
            <p className="text-xs text-epm-muted truncate">{profile.branchName}</p>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-epm-accent text-white'
                  : 'text-epm-muted hover:bg-epm-canvas hover:text-epm-ink'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <div className="pt-2 mt-2 border-t border-epm-border">
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-epm-accent hover:bg-epm-accent/5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </nav>

        <div className="pt-4 border-t border-epm-border">
          <div className="text-xs">
            <p className="font-semibold text-epm-ink truncate">{profile.displayName}</p>
            <p className="text-epm-muted truncate">
              Prefijo: {branchInfo?.codePrefix || '...'} · {students.length} alumnos
            </p>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-epm-border px-4 sm:px-6 py-3 sm:py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
          <div className="flex items-center justify-between gap-3 min-w-0 w-full lg:w-auto">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 border border-epm-border rounded-lg cursor-pointer shrink-0"
                aria-label="Abrir menú"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-epm-muted truncate">
                  {profile.branchName} · {profile.displayName}
                </p>
                <h1 className="text-base sm:text-lg font-serif font-semibold truncate">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
              </div>
            </div>
            <div className="lg:hidden shrink-0">
              <NoticeBell
                uid={profile.uid}
                role="branch_admin"
                branchId={profile.branchId}
                onManageClick={() => setActiveTab('operacion')}
              />
            </div>
          </div>

          <div className="w-full lg:w-auto flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar lg:overflow-visible lg:flex-wrap pb-0.5 lg:pb-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('resumen');
                setMobileMenuOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'resumen'
                  ? 'bg-epm-accent text-white'
                  : 'border border-epm-border bg-epm-canvas text-epm-ink hover:bg-white'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Resumen de Sucursal</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('operacion', 'branch-income-form')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Registrar Ingreso</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('operacion', 'branch-class-form')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Registrar Clase Impartida</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('resumen', 'branch-agenda-section')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-epm-border bg-epm-canvas text-epm-ink rounded-lg hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ListChecks className="w-3.5 h-3.5 text-epm-accent" />
              <span>Agenda diaria asignada</span>
            </button>
            <div className="hidden lg:block shrink-0">
              <NoticeBell
                uid={profile.uid}
                role="branch_admin"
                branchId={profile.branchId}
                onManageClick={() => setActiveTab('operacion')}
              />
            </div>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-epm-border p-4 space-y-1 no-print">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                  activeTab === item.id ? 'bg-epm-accent text-white' : 'text-epm-muted'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void onSignOut();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-epm-accent hover:bg-epm-accent/5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6 min-w-0">
          {feedback && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-sm no-print">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm no-print">
              {errorMsg}
            </div>
          )}

          {/* TAB 0: Resumen de Sucursal */}
          {activeTab === 'resumen' && (() => {
            const todayStr = getTodayDateStr();
            const currentMonth = getCurrentMonthKey();
            const todayCheckIn = myCheckIns.find((c) => c.date === todayStr) || null;
            const todayIncomeTotal = dailyIncome
              .filter((d) => d.date === todayStr)
              .reduce((sum, d) => sum + Number(d.amount || 0), 0);
            const monthIncomeTotal = dailyIncome
              .filter((d) => d.date.startsWith(currentMonth))
              .reduce((sum, d) => sum + Number(d.amount || 0), 0);
            const pendingPreEnrollments = preEnrollments.filter(
              (p) => p.status === 'pending' || p.status === 'contacted'
            );
            const pendingAgendas = agendas.filter((a) => a.status !== 'completed');

            const cellValues = Object.values(slotConfig?.slots || {});
            const totalEnabledSpots = cellValues.reduce((acc, cell) => acc + (cell.enabledCount || 0), 0);
            const permanentCount = cellValues.reduce(
              (acc, cell) => acc + (cell.permanent1 ? 1 : 0) + (cell.permanent2 ? 1 : 0),
              0
            );
            const weekBookingsCount = Object.keys(weekSchedule?.bookings || {}).length;

            return (
              <div className="space-y-6">
                {/* Executive KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Alumnos activos</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 text-epm-ink break-words">
                      {students.length}
                    </p>
                    <p className="text-[11px] text-epm-muted mt-1 tabular-nums">
                      {reports.filter((r) => r.monthKey === currentMonth).length} reportes este mes
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Ingresos del mes / hoy</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 text-epm-ink break-words">
                      {formatCurrencyUSD(monthIncomeTotal)}
                    </p>
                    <p className="text-[11px] text-epm-muted mt-1 tabular-nums">
                      Hoy: {formatCurrencyUSD(todayIncomeTotal)}
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Preinscripciones pendientes</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 text-epm-ink break-words">
                      {pendingPreEnrollments.length}
                    </p>
                    <p className="text-[11px] text-epm-muted mt-1 tabular-nums">
                      {preEnrollments.length} solicitudes totales
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Agendas por atender</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 text-epm-ink break-words">
                      {pendingAgendas.length}
                    </p>
                    <p className="text-[11px] text-epm-muted mt-1 tabular-nums">
                      {classLogs.filter((c) => c.date === todayStr).length} clases registradas hoy
                    </p>
                  </div>
                </div>

                {/* Operational Snapshot */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-serif font-semibold">
                          Estado operativo de {branchInfo?.name || profile.branchName}
                        </h2>
                        <p className="text-xs text-epm-muted mt-0.5 font-mono tabular-nums">
                          Prefijo {branchInfo?.codePrefix || '—'} · Corte {todayStr}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('asistencia_gps')}
                        className="px-3 py-1.5 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {todayCheckIn ? 'Ver chequeo GPS' : 'Registrar GPS hoy'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-epm-border text-xs">
                      <div className="space-y-1">
                        <p className="text-epm-muted font-medium">Asistencia de administrador hoy</p>
                        {todayCheckIn ? (
                          <>
                            <p className="font-semibold text-emerald-800">
                              Confirmada · {todayCheckIn.checkInTime}
                            </p>
                            <p className="font-mono tabular-nums text-epm-muted">
                              {todayCheckIn.latitude.toFixed(4)}, {todayCheckIn.longitude.toFixed(4)}
                            </p>
                          </>
                        ) : (
                          <p className="text-epm-accent font-medium">
                            Pendiente de registrar entrada con GPS y selfie hoy.
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <p className="text-epm-muted font-medium">Ocupación semanal ({weekKey})</p>
                        <p className="font-semibold text-epm-ink tabular-nums">
                          {totalEnabledSpots || 50} espacios habilitados · {permanentCount} permanentes
                        </p>
                        <p className="text-epm-muted tabular-nums">
                          {weekBookingsCount} reservas semanales ·{' '}
                          <button
                            type="button"
                            onClick={() => setActiveTab('horario')}
                            className="text-epm-accent hover:underline cursor-pointer"
                          >
                            Abrir horario
                          </button>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-serif font-semibold">
                          Preinscripciones recientes
                        </h2>
                        <p className="text-xs text-epm-muted mt-0.5">
                          Nuevas familias interesadas en inscribirse en {profile.branchName}.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isOnlineBranchAccount && (
                          <button
                            type="button"
                            onClick={() => setPreEnrollModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Preinscribir</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('expedientes')}
                          className="px-3 py-1.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Ir a expedientes
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-epm-border text-xs">
                      {pendingPreEnrollments.slice(0, 6).map((pre) => {
                        const isContacted = pre.status === 'contacted';
                        return (
                          <div key={pre.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="font-semibold text-epm-ink truncate">
                                {pre.studentName}
                              </p>
                              <p className="text-epm-muted truncate">
                                {pre.instrument} · Tutor: {pre.guardianName} · Tel: {pre.phone}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center sm:justify-end gap-1.5 shrink-0">
                              {isOnlineBranchAccount ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setContactModalPre(pre)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    isContacted
                                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                                      : 'bg-[#15803D] text-white hover:bg-[#166534]'
                                  }`}
                                >
                                  {isContacted ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <MessageCircle className="w-3 h-3" />
                                  )}
                                  <span>{isContacted ? 'CONTACTADO' : 'CONTACTAR'}</span>
                                </button>
                              ) : (
                                <a
                                  href={buildBranchPreEnrollmentWhatsAppHref(
                                    pre,
                                    branchInfo?.name || profile.branchName
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    if (!isContacted && !busy) {
                                      void handlePreEnrollmentStatusChange(pre, 'contacted', false);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    isContacted
                                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                                      : 'bg-[#15803D] text-white hover:bg-[#166534]'
                                  }`}
                                >
                                  {isContacted ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <MessageCircle className="w-3 h-3" />
                                  )}
                                  <span>{isContacted ? 'Contactado' : 'Contactar por WhatsApp'}</span>
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePreEnrollmentStatusChange(pre, 'enrolled', true)}
                                className="px-2.5 py-1 bg-epm-accent text-white rounded hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap"
                              >
                                Inscribir
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveTab('expedientes')}
                                className="text-epm-accent hover:underline cursor-pointer"
                              >
                                Ver
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {pendingPreEnrollments.length === 0 && (
                        <p className="py-3 text-epm-muted">
                          Sin preinscripciones pendientes en esta sucursal.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assigned Daily Agenda from General Admin (Moved here from Clases e ingresos) */}
                <div
                  id="branch-agenda-section"
                  className="bg-white border border-epm-border rounded-xl overflow-hidden scroll-mt-6"
                >
                  <div className="px-4 sm:px-6 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-serif font-semibold">
                        Agenda diaria asignada por Administración General
                      </h2>
                      <p className="text-xs text-epm-muted mt-0.5 tabular-nums">
                        {pendingAgendas.length} tareas activas · {agendas.length} asignadas en total
                      </p>
                    </div>
                  </div>
                  {agendas.length === 0 ? (
                    <div className="p-4 sm:p-6 text-sm text-epm-muted">
                      No tienes tareas asignadas en tu agenda por el momento.
                    </div>
                  ) : (
                    <div className="divide-y divide-epm-border">
                      {agendas.map((ag) => (
                        <div
                          key={ag.id}
                          className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="font-mono tabular-nums text-epm-muted">
                              {ag.targetDate} · Prioridad {ag.priority === 'high' ? 'Alta' : 'Normal'}
                            </p>
                            <p className="text-sm font-semibold text-epm-ink">{ag.title}</p>
                            <p className="text-epm-muted">{ag.description}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={ag.status}
                              onChange={async (e) => {
                                try {
                                  await updateDoc(doc(db, 'admin_agendas', ag.id), {
                                    status: e.target.value,
                                    updatedAt: serverTimestamp(),
                                  });
                                } catch (err) {
                                  handleFirestoreError(
                                    err,
                                    OperationType.UPDATE,
                                    `admin_agendas/${ag.id}`
                                  );
                                }
                              }}
                              className="px-3 py-1.5 bg-epm-canvas border border-epm-border rounded-lg"
                            >
                              <option value="pending">Pendiente</option>
                              <option value="in_progress">En proceso</option>
                              <option value="completed">Completada</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Classes & Daily Income */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                    <div className="px-4 sm:px-6 py-4 border-b border-epm-border flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">Últimas clases impartidas</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('operacion')}
                        className="text-xs text-epm-accent hover:underline cursor-pointer shrink-0"
                      >
                        Registrar clase
                      </button>
                    </div>
                    {classLogs.length === 0 ? (
                      <div className="p-4 sm:p-6 text-xs text-epm-muted">
                        No hay clases registradas todavía en esta sucursal.
                      </div>
                    ) : (
                      <div className="divide-y divide-epm-border">
                        {classLogs.slice(0, 4).map((cls) => (
                          <div key={cls.id} className="px-4 sm:px-6 py-3 text-xs space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-epm-ink">{cls.topicCovered}</span>
                              <span className="font-mono tabular-nums text-epm-muted shrink-0">
                                {cls.date} · {cls.hourSlot}
                              </span>
                            </div>
                            <p className="text-epm-muted">
                              {cls.instrument} · Prof. {cls.teacherName}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                    <div className="px-4 sm:px-6 py-4 border-b border-epm-border flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">Ingresos recientes de sucursal</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('operacion')}
                        className="text-xs text-epm-accent hover:underline cursor-pointer shrink-0"
                      >
                        Registrar ingreso
                      </button>
                    </div>
                    {dailyIncome.length === 0 ? (
                      <div className="p-4 sm:p-6 text-xs text-epm-muted">
                        No hay movimientos de ingreso registrados todavía.
                      </div>
                    ) : (
                      <div className="divide-y divide-epm-border">
                        {dailyIncome.slice(0, 4).map((inc) => (
                          <div key={inc.id} className="px-4 sm:px-6 py-3 text-xs flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-epm-ink truncate">{inc.concept}</p>
                              <p className="font-mono tabular-nums text-epm-muted">
                                {inc.date} · {inc.recordedByName}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-epm-ink shrink-0">
                              {formatCurrencyUSD(inc.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: Asistencia GPS + Selfie */}
          {activeTab === 'asistencia_gps' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSubmitGpsAttendance}
                className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5"
              >
                <div>
                  <h2 className="text-xl font-serif font-semibold">
                    Registrar asistencia en instalaciones
                  </h2>
                  <p className="text-xs text-epm-muted mt-1">
                    Captura tu ubicación GPS en tiempo real y adjunta una selfie tomada en la sucursal.
                  </p>
                </div>

                {/* Step 1: GPS */}
                <div className="p-4 bg-epm-canvas border border-epm-border rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold">1. Ubicación GPS del dispositivo</span>
                    <button
                      type="button"
                      disabled={gpsLoading}
                      onClick={handleCaptureGps}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      {gpsLoading ? 'Localizando...' : 'Capturar GPS'}
                    </button>
                  </div>
                  {gpsCoords ? (
                    <div className="text-xs space-y-1">
                      <p className="font-mono tabular-nums text-emerald-800 font-semibold">
                        Lat: {gpsCoords.lat.toFixed(6)} · Lng: {gpsCoords.lng.toFixed(6)}
                      </p>
                      <p className="text-epm-muted">
                        Precisión aproximada: ±{Math.round(gpsCoords.accuracy)} metros
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-epm-muted">
                      Presiona "Capturar GPS" para registrar las coordenadas de tu llegada.
                    </p>
                  )}
                </div>

                {/* Step 2: Selfie */}
                <div className="p-4 bg-epm-canvas border border-epm-border rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold">2. Selfie en las instalaciones</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleStartCamera()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-epm-border rounded-lg hover:bg-epm-surface-alt cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Usar cámara
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-epm-border rounded-lg hover:bg-epm-surface-alt cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Subir selfie
                        <input
                          type="file"
                          accept="image/*"
                          capture="user"
                          onChange={(e) => void handleSelfieFileChange(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {cameraActive && (
                    <div className="space-y-2">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full max-h-64 rounded-lg bg-black object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleSnapSelfie}
                        className="w-full py-2 bg-epm-accent text-white text-xs font-medium rounded-lg cursor-pointer"
                      >
                        Tomar fotografía ahora
                      </button>
                    </div>
                  )}

                  {selfieDataUrl && !cameraActive && (
                    <div className="flex items-center gap-4">
                      <img
                        src={selfieDataUrl}
                        alt="Vista previa selfie"
                        className="w-24 h-24 rounded-lg object-cover border border-epm-border"
                        referrerPolicy="no-referrer"
                      />
                      <div className="text-xs">
                        <p className="font-semibold text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Selfie lista para envío
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelfieDataUrl('')}
                          className="text-red-700 hover:underline mt-1 cursor-pointer"
                        >
                          Cambiar fotografía
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Observaciones de apertura</label>
                  <input
                    type="text"
                    value={checkInNotes}
                    onChange={(e) => setCheckInNotes(e.target.value)}
                    placeholder="Ej. Aulas preparadas e instrumentos afinados"
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Guardando...' : 'Confirmar entrada con GPS y selfie'}
                </button>
              </form>

              <div className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">Historial de registros GPS y selfie</h2>
                </div>
                {myCheckIns.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Aún no registras entradas en esta sucursal.
                  </div>
                ) : (
                  <div className="divide-y divide-epm-border">
                    {myCheckIns.map((rec) => (
                      <div key={rec.id} className="p-4 flex gap-4 items-start text-xs">
                        <img
                          src={rec.selfieDataUrl}
                          alt="Selfie asistencia"
                          className="w-16 h-16 rounded-lg object-cover border border-epm-border shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="space-y-1">
                          <p className="font-mono tabular-nums font-semibold">
                            {rec.date} · {rec.checkInTime}
                          </p>
                          <p className="font-mono tabular-nums text-epm-muted">
                            {rec.latitude.toFixed(5)}, {rec.longitude.toFixed(5)} (±
                            {Math.round(rec.accuracyMeters)}m)
                          </p>
                          {rec.notes && <p className="text-epm-muted">{rec.notes}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Horario General */}
          {activeTab === 'horario' && (
            <ScheduleGrid
              mode="branch_admin"
              weekKey={weekKey}
              onWeekChange={setWeekKey}
              slotConfig={slotConfig}
              weekSchedule={weekSchedule}
              branchStudents={students}
              onToggleCellCapacity={handleToggleCellCapacity}
              onAssignPermanent={handleAssignPermanent}
              onAdminClearWeeklyBooking={handleAdminClearWeeklyBooking}
            />
          )}

          {/* TAB EPM ONLINE: Módulos de clases (12 módulos x 4 semanas) */}
          {activeTab === 'modulos' && isOnlineBranchAccount && (
            <OnlineModulesAdmin
              branchId={profile.branchId}
              branchAdminUid={profile.uid}
              classContents={onlineClassContents}
              onSavedFeedback={(msg) => {
                setErrorMsg(null);
                setFeedback(msg);
              }}
            />
          )}

          {/* TAB 3: Alumnos y expedientes (Diseño de dos columnas) */}
          {activeTab === 'expedientes' && (() => {
            const q = studentSearch.trim().toLowerCase();
            const filteredStudents = students.filter((st) => {
              if (!q) return true;
              const priv = studentPrivateMap[st.uid];
              return (
                st.displayName.toLowerCase().includes(q) ||
                (st.instrument || '').toLowerCase().includes(q) ||
                (st.invitationCode || '').toLowerCase().includes(q) ||
                (priv?.guardianName || '').toLowerCase().includes(q) ||
                (priv?.email || '').toLowerCase().includes(q)
              );
            });
            const activeInvites = invites.filter((i) => i.status === 'active');
            const pendingPre = preEnrollments.filter(
              (pe) => pe.status !== 'enrolled' && pe.status !== 'archived'
            );
            const selectedSolvency = selectedStudent
              ? evaluateStudentSolvency(
                  { ...selectedStudent, paymentSchedule: paymentScheduleEdit },
                  dailyIncome
                )
              : null;

            return (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* COLUMNA IZQUIERDA: Tabla de alumnos activos, vinculación, códigos y asistencia del día */}
                <div className="xl:col-span-7 min-w-0 space-y-6">
                  <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-epm-border space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-lg font-serif font-semibold">
                            Alumnos activos de {profile.branchName}
                          </h2>
                          <p className="text-xs text-epm-muted mt-0.5 tabular-nums">
                            {students.length} alumnos activos · {pendingPre.length} preinscripciones pendientes
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="date"
                            value={attDate}
                            onChange={(e) => setAttDate(e.target.value)}
                            aria-label="Fecha de asistencia"
                            className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                          />
                          <select
                            value={attHour}
                            onChange={(e) => setAttHour(e.target.value as HourSlot)}
                            aria-label="Horario de asistencia"
                            className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                          >
                            {HOUR_SLOTS.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-epm-muted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Buscar por nombre, instrumento, tutor, correo o código..."
                          className="w-full pl-9 pr-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                        />
                      </div>
                    </div>

                    {filteredStudents.length === 0 ? (
                      <div className="p-6 text-sm text-epm-muted">
                        {students.length === 0
                          ? 'Aún no hay alumnos vinculados en esta sucursal. Genera un código abajo o desde una preinscripción.'
                          : 'No se encontraron alumnos que coincidan con la búsqueda.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-epm-border bg-epm-canvas text-epm-muted">
                              <th className="py-3 px-4 font-semibold">Alumno e información</th>
                              <th className="py-3 px-4 font-semibold">Contacto y plan</th>
                              <th className="py-3 px-4 font-semibold">Vinculación / Solvencia</th>
                              <th className="py-3 px-4 font-semibold text-right">
                                Asistencia ({attDate})
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-epm-border">
                            {filteredStudents.map((st) => {
                              const priv = studentPrivateMap[st.uid];
                              const planTitle =
                                studyPlans.find((p) => p.id === st.studyPlanId)?.title ||
                                'Sin plan asignado';
                              const solvency = evaluateStudentSolvency(st, dailyIncome);
                              const dayAtt = studentAttendance.find(
                                (sa) => sa.studentUid === st.uid && sa.date === attDate
                              );
                              const isSelected = st.uid === selectedStudentUid;
                              const isLinked = Boolean(st.invitationCode);
                              const initials = st.displayName
                                .split(' ')
                                .slice(0, 2)
                                .map((n) => n[0]?.toUpperCase() || '')
                                .join('');

                              return (
                                <tr
                                  key={st.uid}
                                  onClick={() => setSelectedStudentUid(st.uid)}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected ? 'bg-epm-canvas' : 'hover:bg-epm-canvas/70'
                                  }`}
                                >
                                  <td className="py-3.5 px-4 align-top">
                                    <div className="flex items-start gap-2.5">
                                      {st.photoDataUrl ? (
                                        <img
                                          src={st.photoDataUrl}
                                          alt={st.displayName}
                                          className="w-9 h-9 rounded-lg object-cover border border-epm-border shrink-0"
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : (
                                        <div className="w-9 h-9 rounded-lg bg-epm-border/60 text-epm-ink flex items-center justify-center font-serif font-semibold text-xs shrink-0">
                                          {initials || 'AL'}
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <p className="font-semibold text-epm-ink flex items-center gap-1.5">
                                          <span>{st.displayName}</span>
                                          {isSelected && (
                                            <span className="text-[10px] font-mono text-epm-accent">
                                              ● Perfil abierto
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-epm-muted">
                                          {st.instrument || 'Sin instrumento'} ·{' '}
                                          {st.active ? 'Activo' : 'Inactivo'}
                                        </p>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="py-3.5 px-4 align-top space-y-0.5">
                                    <p className="text-epm-ink truncate max-w-[180px]">
                                      {planTitle}
                                    </p>
                                    <p className="text-epm-muted truncate max-w-[180px]">
                                      Tutor: {priv?.guardianName || 'Por registrar'}
                                    </p>
                                    <p className="font-mono tabular-nums text-[11px] text-epm-muted">
                                      {priv?.guardianPhone || priv?.phone || priv?.email || 'Sin contacto'}
                                    </p>
                                  </td>

                                  <td className="py-3.5 px-4 align-top space-y-1">
                                    {(() => {
                                      const pendingInvite = !isLinked
                                        ? activeInvites.find(
                                            (inv) =>
                                              inv.targetName.trim().toLowerCase() ===
                                              st.displayName.trim().toLowerCase()
                                          )
                                        : undefined;
                                      if (isLinked) {
                                        return (
                                          <p className="text-emerald-800 font-medium">
                                            Vinculado ·{' '}
                                            <span className="font-mono text-[11px]">
                                              {st.invitationCode}
                                            </span>
                                          </p>
                                        );
                                      }
                                      if (pendingInvite) {
                                        return (
                                          <div className="space-y-1">
                                            <p className="text-amber-800 font-medium font-mono text-[11px]">
                                              {pendingInvite.code}
                                            </p>
                                            <button
                                              type="button"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                await navigator.clipboard.writeText(
                                                  pendingInvite.code
                                                );
                                                setFeedback(
                                                  `Código ${pendingInvite.code} copiado.`
                                                );
                                              }}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium border border-epm-border rounded hover:bg-epm-canvas cursor-pointer"
                                            >
                                              <Copy className="w-2.5 h-2.5" />
                                              Copiar código
                                            </button>
                                          </div>
                                        );
                                      }
                                      return (
                                        <div className="space-y-1">
                                          <p className="text-epm-accent font-medium">
                                            Necesita código
                                          </p>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              void createInviteCodeForStudent(st.displayName);
                                            }}
                                            className="px-2 py-0.5 text-[10px] font-medium bg-epm-ink text-white rounded hover:bg-black cursor-pointer"
                                          >
                                            Generar código
                                          </button>
                                        </div>
                                      );
                                    })()}
                                    {solvency.status === 'initial' ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRedirectToInitialIncome(st);
                                        }}
                                        className="text-epm-accent font-semibold hover:underline cursor-pointer text-left"
                                      >
                                        {solvency.label} →
                                      </button>
                                    ) : (
                                      <p
                                        className={`font-medium ${
                                          solvency.status === 'overdue'
                                            ? 'text-epm-accent'
                                            : solvency.status === 'upcoming'
                                              ? 'text-amber-800'
                                              : 'text-emerald-800'
                                        }`}
                                      >
                                        {solvency.label}
                                      </p>
                                    )}
                                  </td>

                                  <td
                                    className="py-3.5 px-4 align-top text-right whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex items-center gap-1">
                                      {(
                                        [
                                          { code: 'P', status: 'present', title: 'Presente' },
                                          { code: 'T', status: 'late', title: 'Tardanza' },
                                          { code: 'A', status: 'absent', title: 'Ausente' },
                                          { code: 'J', status: 'excused', title: 'Justificado' },
                                        ] as const
                                      ).map((opt) => {
                                        const active = dayAtt?.status === opt.status;
                                        return (
                                          <button
                                            key={opt.status}
                                            type="button"
                                            disabled={busy}
                                            title={opt.title}
                                            onClick={() =>
                                              void handleQuickStudentAttendance(st, opt.status)
                                            }
                                            className={`w-7 h-7 rounded-md text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                                              active
                                                ? opt.status === 'absent'
                                                  ? 'bg-epm-accent text-white border-epm-accent'
                                                  : opt.status === 'late'
                                                    ? 'bg-amber-700 text-white border-amber-700'
                                                    : 'bg-emerald-800 text-white border-emerald-800'
                                                : 'bg-white text-epm-muted border-epm-border hover:border-epm-ink hover:text-epm-ink'
                                            }`}
                                          >
                                            {opt.code}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <p className="text-[10px] text-epm-muted mt-1 font-mono tabular-nums">
                                      {dayAtt
                                        ? `${dayAtt.status === 'present' ? 'Presente' : dayAtt.status === 'late' ? 'Tardanza' : dayAtt.status === 'absent' ? 'Ausente' : 'Justificado'} · ${dayAtt.hourSlot}`
                                        : 'Sin registro hoy'}
                                    </p>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Preinscripciones pendientes */}
                  {(pendingPre.length > 0 || !isOnlineBranchAccount) && (
                    <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                      <div className="p-5 border-b border-epm-border flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-serif font-semibold">
                            Preinscripciones pendientes
                          </h3>
                          <p className="text-xs text-epm-muted mt-0.5">
                            Cambia el estado a Inscrito para activar al alumno en la tabla superior.
                          </p>
                        </div>
                        {!isOnlineBranchAccount && (
                          <button
                            type="button"
                            onClick={() => setPreEnrollModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Nueva preinscripción</span>
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-epm-border text-xs">
                        {pendingPre.length === 0 && (
                          <p className="px-5 py-4 text-epm-muted">
                            Aún no hay preinscripciones pendientes en {profile.branchName}. Usa «Nueva preinscripción» para registrar un alumno presencial.
                          </p>
                        )}
                        {pendingPre.map((pe) => (
                          <div
                            key={pe.id}
                            className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div>
                              <p className="font-semibold text-epm-ink">
                                {pe.notes?.startsWith('[INSCRIPCIÓN ONLINE]') && (
                                  <span className="text-epm-accent font-mono mr-1.5">
                                    [INSCRIPCIÓN ONLINE]
                                  </span>
                                )}
                                {pe.studentName} ({pe.studentAge} años) · {pe.instrument}
                              </p>
                              <p className="text-epm-muted">
                                Tutor: {pe.guardianName} · {pe.phone}
                                {pe.email ? ` · ${pe.email}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {isOnlineBranchAccount ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setContactModalPre(pe)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    pe.status === 'contacted'
                                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                                      : 'bg-[#15803D] text-white hover:bg-[#166534]'
                                  }`}
                                >
                                  {pe.status === 'contacted' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <MessageCircle className="w-3 h-3" />
                                  )}
                                  <span>{pe.status === 'contacted' ? 'CONTACTADO' : 'CONTACTAR'}</span>
                                </button>
                              ) : (
                                <a
                                  href={buildBranchPreEnrollmentWhatsAppHref(
                                    pe,
                                    branchInfo?.name || profile.branchName
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    if (pe.status === 'pending' && !busy) {
                                      void handlePreEnrollmentStatusChange(pe, 'contacted', false);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    pe.status === 'contacted'
                                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                                      : 'bg-[#15803D] text-white hover:bg-[#166534]'
                                  }`}
                                >
                                  {pe.status === 'contacted' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <MessageCircle className="w-3 h-3" />
                                  )}
                                  <span>
                                    {pe.status === 'contacted'
                                      ? 'Contactado'
                                      : 'Contactar por WhatsApp'}
                                  </span>
                                </a>
                              )}
                              <select
                                value={pe.status}
                                disabled={busy}
                                onChange={(e) =>
                                  void handlePreEnrollmentStatusChange(
                                    pe,
                                    e.target.value as PreEnrollment['status'],
                                    false
                                  )
                                }
                                className="px-2 py-1 bg-epm-canvas border border-epm-border rounded"
                              >
                                <option value="pending">Pendiente</option>
                                <option value="contacted">Contactado</option>
                                <option value="enrolled">Inscrito</option>
                                <option value="archived">Archivado</option>
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* COLUMNA DERECHA: Perfil completo del alumno */}
                <div className="xl:col-span-5 min-w-0 xl:sticky xl:top-6 space-y-6">
                  {!selectedStudent || !selectedSolvency ? (
                    <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 text-sm text-epm-muted">
                      Selecciona un alumno en la tabla de la izquierda para ver su perfil, cargar fotografía, editar su expediente y revisar su solvencia.
                    </div>
                  ) : (
                    <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-6">
                      {/* Profile Header + Photo Upload */}
                      <div className="space-y-4 pb-5 border-b border-epm-border">
                        <div className="flex items-start gap-3 sm:gap-4">
                          <div className="shrink-0 space-y-2 text-center">
                            {selectedStudent.photoDataUrl ? (
                              <img
                                src={selectedStudent.photoDataUrl}
                                alt={selectedStudent.displayName}
                                className="w-20 h-20 rounded-xl object-cover border border-epm-border"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-20 h-20 rounded-xl bg-epm-canvas border border-epm-border flex items-center justify-center font-serif text-xl font-semibold text-epm-muted">
                                {selectedStudent.displayName
                                  .split(' ')
                                  .slice(0, 2)
                                  .map((n) => n[0]?.toUpperCase() || '')
                                  .join('')}
                              </div>
                            )}
                            <label className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-epm-border bg-epm-canvas rounded-lg hover:bg-white cursor-pointer w-full">
                              <Camera className="w-3 h-3" />
                              <span>{selectedStudent.photoDataUrl ? 'Cambiar' : 'Agregar foto'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleStudentPhotoUpload(e)}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[11px] font-mono uppercase tracking-wider text-epm-muted pt-0.5">
                                Perfil del alumno
                              </p>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteStudentUid(selectedStudent.uid)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                                title="Eliminar alumno y todos sus registros"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Eliminar</span>
                              </button>
                            </div>
                            <h2 className="text-xl font-serif font-semibold text-epm-ink truncate">
                              {selectedStudent.displayName}
                            </h2>
                            <p className="text-xs text-epm-muted">
                              {selectedStudent.instrument} ·{' '}
                              {selectedStudent.active ? 'Alumno activo' : 'Inactivo'}
                            </p>
                            <p className="text-xs font-mono text-epm-ink">
                              {selectedStudent.invitationCode
                                ? `Vinculado · ${selectedStudent.invitationCode}`
                                : 'Sin código vinculado'}
                            </p>
                          </div>
                        </div>

                        {confirmDeleteStudentUid === selectedStudent.uid && (
                          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-2.5">
                            <p className="text-xs text-red-900 leading-relaxed">
                              ¿Eliminar definitivamente a{' '}
                              <strong>{selectedStudent.displayName}</strong>? Se borrarán todos sus
                              pagos, asistencias, reportes, preinscripciones y códigos, y se
                              liberarán todas sus horas de clase fijadas.
                            </p>
                            {errorMsg && (
                              <p className="text-[11px] font-medium text-red-800 bg-white/80 border border-red-300 rounded-lg px-2.5 py-1.5">
                                {errorMsg}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setErrorMsg(null);
                                  setConfirmDeleteStudentUid(null);
                                }}
                                className="px-3 py-1.5 text-xs font-medium bg-white border border-epm-border rounded-lg text-epm-ink hover:bg-epm-canvas cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteStudentCascade(selectedStudent)}
                                className="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer disabled:opacity-60"
                              >
                                {busy ? 'Eliminando...' : 'Sí, eliminar alumno'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Estado de Solvencia y Alertas 15 / 30 */}
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold">Estado de solvencia y pagos</h3>
                          <select
                            value={paymentScheduleEdit}
                            onChange={async (e) => {
                              const nextSched = e.target.value as PaymentSchedule;
                              setPaymentScheduleEdit(nextSched);
                              try {
                                await updateDoc(doc(db, 'users', selectedStudent.uid), {
                                  paymentSchedule: nextSched,
                                  updatedAt: serverTimestamp(),
                                });
                              } catch (err) {
                                handleFirestoreError(
                                  err,
                                  OperationType.UPDATE,
                                  `users/${selectedStudent.uid}`
                                );
                              }
                            }}
                            aria-label="Esquema de fechas de pago"
                            className="w-full sm:w-auto px-2.5 py-1 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                          >
                            <option value="biweekly_15_30">Cortes 15 y 30 del mes</option>
                            <option value="day_15">Corte día 15 mensual</option>
                            <option value="day_30">Corte día 30 mensual</option>
                          </select>
                        </div>

                        {selectedSolvency.status === 'initial' ? (
                          <button
                            type="button"
                            onClick={() => handleRedirectToInitialIncome(selectedStudent)}
                            className="w-full text-left rounded-xl p-3.5 sm:p-4 border bg-rose-50 border-rose-200 hover:border-epm-accent text-epm-ink text-xs flex items-start gap-3 transition-colors cursor-pointer"
                          >
                            <AlertTriangle className="w-4 h-4 text-epm-accent shrink-0 mt-0.5" />
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-sm text-epm-accent">
                                  {selectedSolvency.label}
                                </p>
                                <span className="text-[11px] font-medium text-epm-accent underline shrink-0">
                                  Ir a Registrar Ingreso →
                                </span>
                              </div>
                              <p className="text-epm-muted">{selectedSolvency.detail}</p>
                            </div>
                          </button>
                        ) : (
                          <div
                            className={`rounded-xl p-4 border text-xs flex items-start gap-3 ${
                              selectedSolvency.status === 'overdue'
                                ? 'bg-red-50 border-red-200 text-red-950'
                                : selectedSolvency.status === 'upcoming'
                                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            }`}
                          >
                            {selectedSolvency.status === 'overdue' ? (
                              <AlertTriangle className="w-4 h-4 text-epm-accent shrink-0 mt-0.5" />
                            ) : selectedSolvency.status === 'upcoming' ? (
                              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            )}
                            <div className="space-y-1">
                              <p className="font-semibold text-sm">{selectedSolvency.label}</p>
                              <p>{selectedSolvency.detail}</p>
                            </div>
                          </div>
                        )}

                        {/* Quick Payment Record linked to DB daily_income */}
                        {(() => {
                          const isFirstPayment = selectedSolvency.lastPayment === null;
                          return (
                            <form
                              onSubmit={handleRecordStudentPayment}
                              className="p-3.5 bg-epm-canvas border border-epm-border rounded-xl space-y-2.5"
                            >
                              <div className="space-y-0.5">
                                <p className="text-xs font-semibold text-epm-ink">
                                  {isFirstPayment
                                    ? 'Realizar primer pago'
                                    : 'Registrar pago de colegiatura (USD)'}
                                </p>
                                {isFirstPayment && (
                                  <p className="text-[11px] text-epm-muted">
                                    Monto fijo de matrícula inicial: $8.00 USD.
                                  </p>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="date"
                                  required
                                  value={quickPayDate}
                                  onChange={(e) => setQuickPayDate(e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-epm-border rounded-lg"
                                />
                                {isFirstPayment ? (
                                  <div className="px-2.5 py-1.5 text-xs font-mono font-semibold bg-epm-surface-alt/60 border border-epm-border rounded-lg text-epm-ink flex items-center justify-between">
                                    <span>$8.00</span>
                                    <span className="text-[10px] text-epm-muted">USD fijo</span>
                                  </div>
                                ) : (
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    required
                                    value={quickPayAmount}
                                    onChange={(e) => setQuickPayAmount(e.target.value)}
                                    placeholder="Monto USD ($)"
                                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-epm-border rounded-lg"
                                  />
                                )}
                              </div>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  required
                                  value={
                                    isFirstPayment && quickPayConcept.startsWith('Colegiatura - ')
                                      ? `Matrícula inicial - ${selectedStudent.displayName}`
                                      : quickPayConcept
                                  }
                                  onChange={(e) => setQuickPayConcept(e.target.value)}
                                  placeholder="Concepto de pago (USD)"
                                  className="w-full sm:flex-1 px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                                />
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className={`px-3 py-1.5 text-xs font-medium text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                                    isFirstPayment
                                      ? 'bg-epm-accent hover:bg-epm-accent-hover'
                                      : 'bg-epm-ink hover:bg-black'
                                  }`}
                                >
                                  {isFirstPayment ? 'Matricular' : 'Registrar pago'}
                                </button>
                              </div>

                              {selectedSolvency.monthPayments.length > 0 && (
                                <div className="pt-2 border-t border-epm-border space-y-1 text-[11px]">
                                  <p className="text-epm-muted font-medium">Pagos del mes en BD:</p>
                                  {selectedSolvency.monthPayments.map((pay) => (
                                    <div key={pay.id} className="flex justify-between gap-2">
                                      <span className="truncate">
                                        <span className="font-mono">{pay.date}</span> · {pay.concept}
                                      </span>
                                      <span className="font-mono tabular-nums font-semibold shrink-0">
                                        {formatCurrencyUSD(pay.amount)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </form>
                          );
                        })()}
                      </div>

                      {/* Editar información del alumno */}
                      <form
                        onSubmit={handleSaveStudentDossierAndPlan}
                        className="pt-4 border-t border-epm-border space-y-3"
                      >
                        <h3 className="text-sm font-semibold">Editar información del expediente</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Nombre completo
                            </label>
                            <input
                              type="text"
                              required
                              value={displayNameEdit}
                              onChange={(e) => setDisplayNameEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">Instrumento</label>
                            <select
                              value={instrumentEdit}
                              onChange={(e) => setInstrumentEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                            >
                              {INSTRUMENTS_LIST.map((inst) => (
                                <option key={inst} value={inst}>
                                  {inst}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">Correo</label>
                            <input
                              type="email"
                              value={emailEdit}
                              onChange={(e) => setEmailEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Teléfono alumno
                            </label>
                            <input
                              type="tel"
                              value={phoneEdit}
                              onChange={(e) => setPhoneEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Padre / Tutor
                            </label>
                            <input
                              type="text"
                              value={guardianEdit}
                              onChange={(e) => setGuardianEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Teléfono tutor
                            </label>
                            <input
                              type="tel"
                              value={guardianPhoneEdit}
                              onChange={(e) => setGuardianPhoneEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Fecha de nacimiento
                            </label>
                            <input
                              type="date"
                              value={birthDateEdit}
                              onChange={(e) => setBirthDateEdit(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">Estado</label>
                            <select
                              value={studentActiveEdit ? 'active' : 'inactive'}
                              onChange={(e) => setStudentActiveEdit(e.target.value === 'active')}
                              className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                            >
                              <option value="active">Activo</option>
                              <option value="inactive">Inactivo</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-1">
                            Plan de estudio asignado
                          </label>
                          <select
                            value={assignPlanId}
                            onChange={(e) => setAssignPlanId(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                          >
                            {studyPlans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title} ({p.instrument} · {p.level})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-1">
                            Observación de progreso
                          </label>
                          <input
                            type="text"
                            value={stageNote}
                            onChange={(e) => setStageNote(e.target.value)}
                            placeholder="Ej. Excelente lectura en clave de Sol"
                            className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-1">
                            Notas confidenciales del expediente
                          </label>
                          <textarea
                            rows={2}
                            value={privateNotesEdit}
                            onChange={(e) => setPrivateNotesEdit(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                        >
                          Guardar información y plan de estudio
                        </button>
                      </form>

                      {activePlanForStudent && studentProgress && (
                        <div className="pt-4 border-t border-epm-border space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold">Módulos del plan</span>
                            <span className="font-mono tabular-nums text-epm-accent">
                              {studentProgress.overallPercentage}%
                            </span>
                          </div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {activePlanForStudent.modules.map((mod, idx) => {
                              const done = studentProgress.completedModuleIndices.includes(idx);
                              return (
                                <label
                                  key={idx}
                                  className="flex items-center gap-2.5 text-xs p-2 bg-epm-canvas border border-epm-border rounded-lg cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={done}
                                    onChange={() => void handleToggleStudentModule(idx)}
                                  />
                                  <span>
                                    {idx + 1}. {mod.title}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {isOnlineBranchAccount && (
                        <OnlineStudentProgressPanel
                          student={selectedStudent}
                          branchId={profile.branchId}
                          branchAdminUid={profile.uid}
                          classContents={onlineClassContents}
                          submissions={onlineSubmissions}
                          onFeedback={(msg) => {
                            setErrorMsg(null);
                            setFeedback(msg);
                          }}
                        />
                      )}

                      {/* Recent attendance history for selected student */}
                      <div className="pt-4 border-t border-epm-border space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">Historial reciente de asistencia</span>
                          <span className="font-mono tabular-nums text-epm-muted">
                            {
                              studentAttendance.filter(
                                (sa) => sa.studentUid === selectedStudent.uid
                              ).length
                            }{' '}
                            registros
                          </span>
                        </div>
                        <div className="divide-y divide-epm-border border border-epm-border rounded-xl max-h-40 overflow-y-auto">
                          {studentAttendance
                            .filter((sa) => sa.studentUid === selectedStudent.uid)
                            .slice(0, 6)
                            .map((sa) => (
                              <div
                                key={sa.id}
                                className="px-3 py-2 text-xs flex justify-between gap-2"
                              >
                                <span className="font-mono tabular-nums text-epm-muted">
                                  {sa.date} · {sa.hourSlot}
                                </span>
                                <span className="font-medium">
                                  {sa.status === 'present'
                                    ? 'Presente'
                                    : sa.status === 'late'
                                      ? 'Tardanza'
                                      : sa.status === 'absent'
                                        ? 'Ausente'
                                        : 'Justificado'}
                                </span>
                              </div>
                            ))}
                          {studentAttendance.filter((sa) => sa.studentUid === selectedStudent.uid)
                            .length === 0 && (
                            <p className="p-3 text-xs text-epm-muted">
                              Sin asistencias registradas aún; márcala directo en la tabla izquierda.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB 4: Reportes Mensuales de Desempeño */}
          {activeTab === 'reportes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateMonthlyReport}
                className="lg:col-span-5 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 h-fit no-print"
              >
                <h2 className="text-lg font-serif font-semibold">
                  Generar reporte mensual de desempeño
                </h2>
                <div>
                  <label className="block text-xs font-medium mb-1">Alumno</label>
                  <select
                    required
                    value={repStudentUid}
                    onChange={(e) => setRepStudentUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  >
                    {students.map((st) => (
                      <option key={st.uid} value={st.uid}>
                        {st.displayName} ({st.instrument})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mes evaluado</label>
                  <input
                    type="month"
                    required
                    value={repMonthKey}
                    onChange={(e) => setRepMonthKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Técnica (0-100)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={repTechnical}
                      onChange={(e) => setRepTechnical(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Solfeo (0-100)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={repRhythm}
                      onChange={(e) => setRepRhythm(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Asistencia %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={repAttendanceRate}
                      onChange={(e) => setRepAttendanceRate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Repertorio trabajado</label>
                  <input
                    type="text"
                    required
                    value={repRepertoire}
                    onChange={(e) => setRepRepertoire(e.target.value)}
                    placeholder="Obras o estudios abordados en el mes"
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Observaciones</label>
                  <textarea
                    rows={3}
                    required
                    value={repObservations}
                    onChange={(e) => setRepObservations(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || students.length === 0}
                  className="w-full py-2.5 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                >
                  Emitir reporte mensual
                </button>
              </form>

              <div className="lg:col-span-7 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">Reportes emitidos</h2>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir / PDF
                  </button>
                </div>

                {reports.length === 0 ? (
                  <p className="text-sm text-epm-muted">Aún no hay reportes mensuales emitidos.</p>
                ) : (
                  <div className="space-y-4">
                    {reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-4 bg-epm-canvas border border-epm-border rounded-xl space-y-2 text-xs"
                      >
                        <div className="flex items-baseline justify-between">
                          <span className="text-sm font-semibold text-epm-ink">
                            {rep.studentName} · {rep.instrument}
                          </span>
                          <span className="font-mono text-epm-accent">{rep.monthKey}</span>
                        </div>
                        <p className="font-mono tabular-nums">
                          Técnica: {rep.technicalScore}/100 · Solfeo: {rep.rhythmReadingScore}/100 ·
                          Asistencia: {rep.attendanceRate}%
                        </p>
                        <p>
                          <strong>Repertorio:</strong> {rep.repertoireSummary}
                        </p>
                        <p className="text-epm-muted">{rep.observations}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: Clases, Ingresos y Avisos */}
          {activeTab === 'operacion' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Daily Class Log */}
                <form
                  id="branch-class-form"
                  onSubmit={handleCreateClassLog}
                  className="min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-3 scroll-mt-6"
                >
                  <h2 className="text-base font-semibold">Registrar clase impartida y contenido</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="date"
                      required
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                    <select
                      value={logHour}
                      onChange={(e) => setLogHour(e.target.value as HourSlot)}
                      className="px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      {HOUR_SLOTS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={logInstrument}
                      onChange={(e) => setLogInstrument(e.target.value)}
                      placeholder="Instrumento"
                      className="px-2.5 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={logStudents}
                    onChange={(e) => setLogStudents(e.target.value)}
                    placeholder="Alumnos participantes"
                    className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={logTopic}
                    onChange={(e) => setLogTopic(e.target.value)}
                    placeholder="Tema o contenido visto en clase"
                    className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                  />
                  <textarea
                    rows={2}
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="Notas pedagógicas y tarea asignada"
                    className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg cursor-pointer"
                  >
                    Guardar bitácora de clase
                  </button>

                  {classLogs.length > 0 && (
                    <div className="pt-3 border-t border-epm-border space-y-2 max-h-48 overflow-y-auto">
                      {classLogs.slice(0, 6).map((cl) => (
                        <div key={cl.id} className="text-xs">
                          <span className="font-mono">{cl.date} {cl.hourSlot}</span> ·{' '}
                          <strong>{cl.topicCovered}</strong> ({cl.studentsSummary})
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                {/* Daily Income & Branch Notices */}
                <div className="space-y-6 min-w-0">
                  <form
                    id="branch-income-form"
                    onSubmit={handleCreateIncome}
                    className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-3 scroll-mt-6"
                  >
                    <h2 className="text-base font-semibold">Registrar ingreso diario</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="date"
                        required
                        value={incDate}
                        onChange={(e) => setIncDate(e.target.value)}
                        className="px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        required
                        value={incAmount}
                        onChange={(e) => setIncAmount(e.target.value)}
                        placeholder="Monto USD ($)"
                        className="px-2.5 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                      <select
                        value={incCategory}
                        onChange={(e) =>
                          setIncCategory(
                            e.target.value as 'tuition' | 'enrollment' | 'materials' | 'other'
                          )
                        }
                        className="px-2.5 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                      >
                        <option value="tuition">Colegiatura</option>
                        <option value="enrollment">Inscripción</option>
                        <option value="materials">Materiales</option>
                        <option value="other">Otro</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      value={incConcept}
                      onChange={(e) => setIncConcept(e.target.value)}
                      placeholder="Concepto del pago"
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg cursor-pointer"
                    >
                      Registrar ingreso
                    </button>

                    {dailyIncome.length > 0 && (
                      <div className="pt-2 border-t border-epm-border space-y-1 text-xs max-h-32 overflow-y-auto">
                        {dailyIncome.slice(0, 5).map((inc) => (
                          <div key={inc.id} className="flex justify-between">
                            <span>
                              <span className="font-mono">{inc.date}</span> · {inc.concept}
                            </span>
                            <span className="font-mono tabular-nums font-semibold">
                              {formatCurrencyUSD(inc.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>

                  <form
                    onSubmit={handlePublishBranchNotice}
                    className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-3"
                  >
                    <h2 className="text-base font-semibold">Enviar aviso a alumnos de sucursal</h2>
                    <input
                      type="text"
                      required
                      value={branchNoticeTitle}
                      onChange={(e) => setBranchNoticeTitle(e.target.value)}
                      placeholder="Título del aviso"
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                    <textarea
                      rows={2}
                      required
                      value={branchNoticeMsg}
                      onChange={(e) => setBranchNoticeMsg(e.target.value)}
                      placeholder="Mensaje para la campana de avisos de tus alumnos"
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg cursor-pointer"
                    >
                      Publicar aviso de sucursal
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Solicitudes (9:16 slide form builder) */}
          {activeTab === 'solicitudes' && (
            <BranchSolicitudesBuilder
              branchId={profile.branchId}
              branchName={branchInfo?.name || profile.branchName}
              branchAdminUid={profile.uid}
              slotConfig={slotConfig}
              weekSchedule={weekSchedule}
              weekKey={weekKey}
            />
          )}
        </main>
      </div>

      {contactModalPre && (
        <OnlineContactModal
          preEnrollment={contactModalPre}
          busy={busy}
          onClose={() => setContactModalPre(null)}
          onMarkContacted={async (pre) => {
            await handlePreEnrollmentStatusChange(pre, 'contacted', false);
            setContactModalPre(null);
          }}
        />
      )}

      {preEnrollModalOpen && !isOnlineBranchAccount && (
        <InternalPreEnrollmentModal
          branches={[]}
          lockedBranch={
            branchInfo || {
              id: profile.branchId,
              name: profile.branchName,
              codePrefix: sanitizeId(profile.branchId).slice(0, 12).toUpperCase() || 'EPM',
              address: '',
              phone: '',
              adminName: profile.displayName,
              adminUid: profile.uid,
              isActive: true,
            }
          }
          onClose={() => setPreEnrollModalOpen(false)}
          onCreated={(name, branchName, folio) => {
            setFeedback(
              `Preinscripción presencial registrada para ${name} en ${branchName} (folio ${folio}).`
            );
          }}
        />
      )}
    </div>
  );
};
