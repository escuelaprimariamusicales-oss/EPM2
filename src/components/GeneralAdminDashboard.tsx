import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Copy,
  Crop,
  FileDown,
  Globe,
  ImagePlus,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
  MapPin,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  DocumentReference,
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
  applySalvadoranThemeToDocument,
  getSalvadoranTheme,
  SalvadoranThemeId,
} from '../lib/salvadoranThemes';
import { HolidayThemePanel } from './HolidayThemePanel';
import {
  AcademicOfferItem,
  AdminAgenda,
  Branch,
  BranchAttendance,
  ClassLog,
  DailyIncome,
  DEFAULT_ACADEMIC_OFFERS,
  DEFAULT_SITE_CONFIG,
  InstitutionSlide,
  INSTRUMENTS_LIST,
  InvitationCode,
  Notice,
  PreEnrollment,
  SiteLandingConfig,
  SlotConfig,
  StudentAttendance,
  StudyPlan,
  StudyPlanModule,
  UserProfile,
  WeekSchedule,
} from '../types';
import {
  compressImageFileToDataUrl,
  formatCurrencyUSD,
  generateBranchInviteCode,
  getCurrentMonthKey,
  getMondayOfWeekKey,
  getTodayDateStr,
  getWeekKey,
  matchesPeriodFilter,
  PeriodFilterMode,
  sanitizeId,
  timestampToDateStr,
} from '../lib/scheduleUtils';
import { exportFundDistributionPdf } from '../lib/pdfExport';
import { NoticeBell } from './NoticeBell';
import { ScheduleGrid } from './ScheduleGrid';
import { SlideImageAdjustModal } from './SlideImageAdjustModal';

interface GeneralAdminDashboardProps {
  profile: UserProfile;
  onSignOut: () => Promise<void>;
}

type AdminTab =
  | 'resumen'
  | 'observacion'
  | 'sucursales'
  | 'agendas'
  | 'horarios'
  | 'planes'
  | 'avisos'
  | 'fondo'
  | 'editar_web';

export const GeneralAdminDashboard: React.FC<GeneralAdminDashboardProps> = ({
  profile,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Core collections
  const [branches, setBranches] = useState<Branch[]>([]);
  const [invites, setInvites] = useState<InvitationCode[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [preEnrollments, setPreEnrollments] = useState<PreEnrollment[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [dailyIncome, setDailyIncome] = useState<DailyIncome[]>([]);
  const [branchAttendance, setBranchAttendance] = useState<BranchAttendance[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<StudentAttendance[]>([]);
  const [classLogs, setClassLogs] = useState<ClassLog[]>([]);
  const [agendas, setAgendas] = useState<AdminAgenda[]>([]);

  // Filters
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateStr());
  const [scheduleBranchId, setScheduleBranchId] = useState<string>('');
  const [weekKey, setWeekKey] = useState<string>(() => getWeekKey());
  const [slotConfig, setSlotConfig] = useState<SlotConfig | null>(null);
  const [weekSchedule, setWeekSchedule] = useState<WeekSchedule | null>(null);

  // Consolidated Summary Period Filters
  const [summaryPeriodMode, setSummaryPeriodMode] = useState<PeriodFilterMode>('all');
  const [summaryDay, setSummaryDay] = useState<string>(() => getTodayDateStr());
  const [summaryWeek, setSummaryWeek] = useState<string>(() => getWeekKey());
  const [summaryMonth, setSummaryMonth] = useState<string>(() => getCurrentMonthKey());
  const [summaryYear, setSummaryYear] = useState<string>(() => getTodayDateStr().slice(0, 4));

  // Fondo General EPM Filters & Drafts
  const [fundPeriodMode, setFundPeriodMode] = useState<PeriodFilterMode>('all');
  const [fundDay, setFundDay] = useState<string>(() => getTodayDateStr());
  const [fundWeek, setFundWeek] = useState<string>(() => getWeekKey());
  const [fundMonth, setFundMonth] = useState<string>(() => getCurrentMonthKey());
  const [fundYear, setFundYear] = useState<string>(() => getTodayDateStr().slice(0, 4));
  const [fundRangeStart, setFundRangeStart] = useState<string>(() => `${getCurrentMonthKey()}-01`);
  const [fundRangeEnd, setFundRangeEnd] = useState<string>(() => getTodayDateStr());
  const [fundChartBranchId, setFundChartBranchId] = useState<string>('all');
  const [showFundPdfPanel, setShowFundPdfPanel] = useState(false);
  const [pdfBranchId, setPdfBranchId] = useState<string>('all');
  const [pdfDateMode, setPdfDateMode] = useState<'single' | 'range'>('range');
  const [pdfSingleDate, setPdfSingleDate] = useState<string>(() => getTodayDateStr());
  const [pdfStartDate, setPdfStartDate] = useState<string>(() => `${getCurrentMonthKey()}-01`);
  const [pdfEndDate, setPdfEndDate] = useState<string>(() => getTodayDateStr());
  const [partnerDrafts, setPartnerDrafts] = useState<Record<string, string>>({});

  // Editar Web (Public Landing Config)
  const [webForm, setWebForm] = useState<SiteLandingConfig>(DEFAULT_SITE_CONFIG);
  const [hasCustomWebConfig, setHasCustomWebConfig] = useState(false);
  const [confirmResetWeb, setConfirmResetWeb] = useState(false);
  const [expandedOfferEditorIdx, setExpandedOfferEditorIdx] = useState<number | null>(null);
  const [slideCropDraft, setSlideCropDraft] = useState<{
    index: number;
    imageSrc: string;
    title: string;
  } | null>(null);
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  // Feedback & Delete Confirmations
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteStudentUid, setConfirmDeleteStudentUid] = useState<string | null>(null);
  const [confirmDeleteIncomeId, setConfirmDeleteIncomeId] = useState<string | null>(null);
  const [confirmDeleteInviteCode, setConfirmDeleteInviteCode] = useState<string | null>(null);
  const [confirmDeleteBranchId, setConfirmDeleteBranchId] = useState<string | null>(null);

  // Forms: New Branch
  const [branchName, setBranchName] = useState('');
  const [branchPrefix, setBranchPrefix] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchAdminName, setBranchAdminName] = useState('');

  // Forms: Edit Registered Branch
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchPrefix, setEditBranchPrefix] = useState('');
  const [editBranchAddress, setEditBranchAddress] = useState('');
  const [editBranchPhone, setEditBranchPhone] = useState('');
  const [editBranchAdminName, setEditBranchAdminName] = useState('');

  // Forms: New Invitation Code
  const [invBranchId, setInvBranchId] = useState('');
  const [invRole, setInvRole] = useState<'branch_admin' | 'partner'>('branch_admin');
  const [invTargetName, setInvTargetName] = useState('');

  // Forms: Daily Agenda
  const [agendaBranchId, setAgendaBranchId] = useState('');
  const [agendaDate, setAgendaDate] = useState(() => getTodayDateStr());
  const [agendaTitle, setAgendaTitle] = useState('');
  const [agendaDesc, setAgendaDesc] = useState('');
  const [agendaPriority, setAgendaPriority] = useState<'normal' | 'high'>('normal');

  // Forms: Study Plan
  const [planTitle, setPlanTitle] = useState('');
  const [planInstrument, setPlanInstrument] = useState(INSTRUMENTS_LIST[0]);
  const [planLevel, setPlanLevel] = useState<'Iniciación' | 'Básico' | 'Intermedio' | 'Avanzado'>('Básico');
  const [planAgeRange, setPlanAgeRange] = useState('6 a 12 años');
  const [planDesc, setPlanDesc] = useState('');
  const [planModules, setPlanModules] = useState<StudyPlanModule[]>([
    { title: '', objective: '', repertoire: '' },
  ]);

  // Forms: Notice
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeBranchId, setNoticeBranchId] = useState('all');
  const [noticeTargetRole, setNoticeTargetRole] = useState<'all' | 'branch_admin' | 'partner' | 'student'>('all');
  const [noticePriority, setNoticePriority] = useState<'normal' | 'important'>('normal');

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        collection(db, 'branches'),
        (snap) => {
          const list: Branch[] = [];
          snap.forEach((d) => list.push(d.data() as Branch));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setBranches(list);
          if (list.length > 0) {
            setScheduleBranchId((p) => (p && list.some((b) => b.id === p) ? p : list[0].id));
            setInvBranchId((p) => (p && list.some((b) => b.id === p) ? p : list[0].id));
            setAgendaBranchId((p) => (p && list.some((b) => b.id === p) ? p : list[0].id));
          }
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'branches')
      ),
      onSnapshot(
        collection(db, 'invitation_codes'),
        (snap) => {
          const list: InvitationCode[] = [];
          snap.forEach((d) => list.push(d.data() as InvitationCode));
          setInvites(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'invitation_codes')
      ),
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          const list: UserProfile[] = [];
          snap.forEach((d) => list.push(d.data() as UserProfile));
          setUsersList(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'users')
      ),
      onSnapshot(
        collection(db, 'pre_enrollments'),
        (snap) => {
          const list: PreEnrollment[] = [];
          snap.forEach((d) => list.push(d.data() as PreEnrollment));
          setPreEnrollments(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'pre_enrollments')
      ),
      onSnapshot(
        collection(db, 'study_plans'),
        (snap) => {
          const list: StudyPlan[] = [];
          snap.forEach((d) => list.push(d.data() as StudyPlan));
          setStudyPlans(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'study_plans')
      ),
      onSnapshot(
        collection(db, 'daily_income'),
        (snap) => {
          const list: DailyIncome[] = [];
          snap.forEach((d) => list.push(d.data() as DailyIncome));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setDailyIncome(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'daily_income')
      ),
      onSnapshot(
        collection(db, 'branch_attendance'),
        (snap) => {
          const list: BranchAttendance[] = [];
          snap.forEach((d) => list.push(d.data() as BranchAttendance));
          list.sort((a, b) => `${b.date} ${b.checkInTime}`.localeCompare(`${a.date} ${a.checkInTime}`));
          setBranchAttendance(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'branch_attendance')
      ),
      onSnapshot(
        collection(db, 'student_attendance'),
        (snap) => {
          const list: StudentAttendance[] = [];
          snap.forEach((d) => list.push(d.data() as StudentAttendance));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setStudentAttendance(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'student_attendance')
      ),
      onSnapshot(
        collection(db, 'class_logs'),
        (snap) => {
          const list: ClassLog[] = [];
          snap.forEach((d) => list.push(d.data() as ClassLog));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setClassLogs(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'class_logs')
      ),
      onSnapshot(
        collection(db, 'admin_agendas'),
        (snap) => {
          const list: AdminAgenda[] = [];
          snap.forEach((d) => list.push(d.data() as AdminAgenda));
          list.sort((a, b) => b.targetDate.localeCompare(a.targetDate));
          setAgendas(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'admin_agendas')
      ),
      onSnapshot(
        doc(db, 'site_config', 'landing'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<SiteLandingConfig>;
            setHasCustomWebConfig(true);
            setWebForm({
              ...DEFAULT_SITE_CONFIG,
              ...data,
              holidayTheme: data.holidayTheme || 'default',
              heroStats:
                Array.isArray(data.heroStats) && data.heroStats.length === 3
                  ? data.heroStats
                  : DEFAULT_SITE_CONFIG.heroStats,
              slides:
                Array.isArray(data.slides) && data.slides.length > 0
                  ? data.slides
                  : DEFAULT_SITE_CONFIG.slides,
              academicOffers:
                Array.isArray(data.academicOffers) && data.academicOffers.length > 0
                  ? data.academicOffers
                  : undefined,
            });
          } else {
            setHasCustomWebConfig(false);
            setWebForm({ ...DEFAULT_SITE_CONFIG, holidayTheme: 'default', academicOffers: undefined });
          }
        },
        (e) => handleFirestoreError(e, OperationType.GET, 'site_config/landing')
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => {
    if (!scheduleBranchId) return;
    const unsub1 = onSnapshot(
      doc(db, 'slot_configs', scheduleBranchId),
      (snap) => setSlotConfig(snap.exists() ? (snap.data() as SlotConfig) : null),
      (e) => handleFirestoreError(e, OperationType.GET, `slot_configs/${scheduleBranchId}`)
    );
    const sId = `${scheduleBranchId}_${weekKey}`;
    const unsub2 = onSnapshot(
      doc(db, 'week_schedules', sId),
      (snap) => setWeekSchedule(snap.exists() ? (snap.data() as WeekSchedule) : null),
      (e) => handleFirestoreError(e, OperationType.GET, `week_schedules/${sId}`)
    );
    return () => {
      unsub1();
      unsub2();
    };
  }, [scheduleBranchId, weekKey]);

  const filteredIncome = useMemo(
    () =>
      dailyIncome.filter(
        (item) =>
          (selectedBranchId === 'all' || item.branchId === selectedBranchId) &&
          (!selectedDate || item.date === selectedDate)
      ),
    [dailyIncome, selectedBranchId, selectedDate]
  );

  const totalFilteredIncome = useMemo(
    () => filteredIncome.reduce((acc, i) => acc + Number(i.amount || 0), 0),
    [filteredIncome]
  );

  const filteredBranchAttendance = useMemo(
    () =>
      branchAttendance.filter(
        (item) =>
          (selectedBranchId === 'all' || item.branchId === selectedBranchId) &&
          (!selectedDate || item.date === selectedDate)
      ),
    [branchAttendance, selectedBranchId, selectedDate]
  );

  const filteredStudentAttendance = useMemo(
    () =>
      studentAttendance.filter(
        (item) =>
          (selectedBranchId === 'all' || item.branchId === selectedBranchId) &&
          (!selectedDate || item.date === selectedDate)
      ),
    [studentAttendance, selectedBranchId, selectedDate]
  );

  const filteredClassLogs = useMemo(
    () =>
      classLogs.filter(
        (item) =>
          (selectedBranchId === 'all' || item.branchId === selectedBranchId) &&
          (!selectedDate || item.date === selectedDate)
      ),
    [classLogs, selectedBranchId, selectedDate]
  );

  const filteredBranchStudents = useMemo(
    () =>
      usersList
        .filter(
          (u) =>
            u.role === 'student' &&
            (selectedBranchId === 'all' || u.branchId === selectedBranchId)
        )
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [usersList, selectedBranchId]
  );

  const handleDeleteStudent = async (student: UserProfile) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', student.uid));
      batch.delete(doc(db, 'users', student.uid, 'private', 'info'));
      batch.delete(doc(db, 'student_progress', student.uid));
      const matchingAtt = studentAttendance
        .filter((att) => att.studentUid === student.uid)
        .slice(0, 400);
      for (const att of matchingAtt) {
        batch.delete(doc(db, 'student_attendance', att.id));
      }
      await batch.commit();
      setConfirmDeleteStudentUid(null);
      setFeedback(
        `Alumno "${student.displayName}" eliminado de ${student.branchName || 'la sucursal'}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${student.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteIncome = async (inc: DailyIncome) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'daily_income', inc.id));
      setConfirmDeleteIncomeId(null);
      setFeedback(
        `Ingreso "${inc.concept}" (${formatCurrencyUSD(inc.amount)}) eliminado de ${inc.branchName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `daily_income/${inc.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const refsToDelete: DocumentReference[] = [];

      const usersSnap = await getDocs(
        query(collection(db, 'users'), where('branchId', '==', branch.id))
      );
      usersSnap.forEach((d) => {
        const data = d.data() as UserProfile;
        if (data.role !== 'general_admin') {
          refsToDelete.push(doc(db, 'users', d.id));
          refsToDelete.push(doc(db, 'users', d.id, 'private', 'info'));
        }
      });

      const branchCollections = [
        'invitation_codes',
        'pre_enrollments',
        'notices',
        'week_schedules',
        'slot_bookings',
        'branch_attendance',
        'student_attendance',
        'daily_income',
        'class_logs',
        'admin_agendas',
        'student_progress',
        'monthly_reports',
      ] as const;

      for (const colName of branchCollections) {
        const snap = await getDocs(
          query(collection(db, colName), where('branchId', '==', branch.id))
        );
        snap.forEach((d) => {
          refsToDelete.push(doc(db, colName, d.id));
        });
      }

      refsToDelete.push(doc(db, 'branch_bulletins', branch.id));
      refsToDelete.push(doc(db, 'slot_configs', branch.id));
      refsToDelete.push(doc(db, 'branches', branch.id));

      for (let i = 0; i < refsToDelete.length; i += 450) {
        const chunk = refsToDelete.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
      }

      if (selectedBranchId === branch.id) setSelectedBranchId('all');
      if (scheduleBranchId === branch.id) setScheduleBranchId('');
      if (invBranchId === branch.id) setInvBranchId('');
      if (agendaBranchId === branch.id) setAgendaBranchId('');
      if (fundChartBranchId === branch.id) setFundChartBranchId('all');
      setConfirmDeleteBranchId(null);
      setFeedback(
        `Sucursal "${branch.name}" y todos sus registros asociados (${refsToDelete.length} documentos) fueron eliminados.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `branches/${branch.id}`);
    } finally {
      setBusy(false);
    }
  };

  const startEditBranch = (branch: Branch) => {
    setConfirmDeleteBranchId(null);
    setEditingBranchId(branch.id);
    setEditBranchName(branch.name);
    setEditBranchPrefix(branch.codePrefix || '');
    setEditBranchAdminName(branch.adminName || '');
    setEditBranchAddress(branch.address || '');
    setEditBranchPhone(branch.phone || '');
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleUpdateBranch = async (branch: Branch) => {
    setErrorMsg(null);
    setFeedback(null);
    const cleanName = editBranchName.trim().slice(0, 100);
    if (cleanName.length < 2) {
      setErrorMsg('El nombre de la sucursal debe tener al menos 2 caracteres.');
      return;
    }
    const cleanPrefix = editBranchPrefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16);
    if (cleanPrefix.length < 2) {
      setErrorMsg('El prefijo único debe tener al menos 2 caracteres alfanuméricos.');
      return;
    }
    if (
      branches.some(
        (b) => b.id !== branch.id && b.codePrefix.toUpperCase() === cleanPrefix
      )
    ) {
      setErrorMsg(`El prefijo único "${cleanPrefix}" ya está en uso por otra sucursal.`);
      return;
    }
    const cleanAddress = editBranchAddress.trim().slice(0, 200);
    const cleanPhone = editBranchPhone.trim().slice(0, 30);
    const cleanAdminName = editBranchAdminName.trim().slice(0, 100) || 'Por asignar';

    setBusy(true);
    try {
      await updateDoc(doc(db, 'branches', branch.id), {
        name: cleanName,
        codePrefix: cleanPrefix,
        address: cleanAddress,
        phone: cleanPhone,
        adminName: cleanAdminName,
        updatedAt: serverTimestamp(),
      });

      if (cleanName !== branch.name) {
        const refsToSync = [
          ...usersList
            .filter((u) => u.branchId === branch.id)
            .map((u) => doc(db, 'users', u.uid)),
          ...preEnrollments
            .filter((pe) => pe.branchId === branch.id)
            .map((pe) => doc(db, 'pre_enrollments', pe.id)),
          ...agendas
            .filter((ag) => ag.branchId === branch.id)
            .map((ag) => doc(db, 'admin_agendas', ag.id)),
        ];
        for (let i = 0; i < refsToSync.length; i += 400) {
          const batch = writeBatch(db);
          refsToSync.slice(i, i + 400).forEach((ref) => {
            batch.update(ref, { branchName: cleanName, updatedAt: serverTimestamp() });
          });
          await batch.commit();
        }
      }

      setEditingBranchId(null);
      setFeedback(`Información de la sucursal "${cleanName}" actualizada correctamente.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branch.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleOperatingCosts = async (branch: Branch) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    const nextVal = !branch.deductOperatingCosts;
    const effectiveMode: 'monthly' | 'daily' = branch.operatingCostsMode || 'monthly';
    try {
      await updateDoc(doc(db, 'branches', branch.id), {
        deductOperatingCosts: nextVal,
        ...(nextVal ? { operatingCostsMode: effectiveMode } : {}),
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        nextVal
          ? `Costos operativos (${
              effectiveMode === 'daily' ? 'equivalente diario' : '$800.00 USD mensuales'
            }) activados para ${branch.name}.`
          : `Costos operativos desactivados para ${branch.name}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branch.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeOperatingCostsMode = async (
    branch: Branch,
    mode: 'monthly' | 'daily'
  ) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'branches', branch.id), {
        deductOperatingCosts: true,
        operatingCostsMode: mode,
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        mode === 'daily'
          ? `Costos operativos configurados en equivalente diario para ${branch.name}.`
          : `Costos operativos configurados en monto mensual completo ($800.00 USD) para ${branch.name}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branch.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBranchPartner = async (branch: Branch, rawName: string) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    const cleanName = rawName.trim().slice(0, 100);
    try {
      await updateDoc(doc(db, 'branches', branch.id), {
        partnerName: cleanName,
        updatedAt: serverTimestamp(),
      });
      setPartnerDrafts((prev) => {
        const next = { ...prev };
        delete next[branch.id];
        return next;
      });
      setFeedback(
        cleanName
          ? `Socio "${cleanName}" asignado a ${branch.name} (35% colegiaturas · 50% matrículas).`
          : `Socio removido de ${branch.name}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branch.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSeedInitialData = async () => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      const b1Id = 'SUC_CENTRAL';
      const b2Id = 'SUC_NORTE';
      if (!branches.some((b) => b.id === b1Id)) {
        batch.set(doc(db, 'branches', b1Id), {
          id: b1Id,
          name: 'Sede Central',
          codePrefix: 'CENTRAL',
          address: 'Av. Conservatorio 240, Col. Centro',
          phone: '55 4120 8800',
          adminName: 'Por asignar',
          adminUid: '',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!branches.some((b) => b.id === b2Id)) {
        batch.set(doc(db, 'branches', b2Id), {
          id: b2Id,
          name: 'Sede Norte',
          codePrefix: 'NORTE',
          address: 'Calz. de las Artes 115, Zona Norte',
          phone: '55 4120 9910',
          adminName: 'Por asignar',
          adminUid: '',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const offer of DEFAULT_ACADEMIC_OFFERS) {
        const planId = sanitizeId(`PLAN_${offer.id}`);
        if (!studyPlans.some((p) => p.id === planId)) {
          batch.set(doc(db, 'study_plans', planId), {
            id: planId,
            title: offer.title,
            instrument: offer.instrument,
            level: offer.level,
            ageRange: offer.ageRange,
            description: offer.description,
            modules: offer.modules,
            isActive: true,
            createdByUid: profile.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      setFeedback('Sucursales base y planes de estudio institucionales cargados correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar datos iniciales.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const cleanName = branchName.trim().slice(0, 100);
    if (cleanName.length < 2) {
      setErrorMsg('Escribe el nombre de la sucursal (al menos 2 caracteres).');
      return;
    }
    const cleanPrefix = branchPrefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16);
    if (cleanPrefix.length < 2) {
      setErrorMsg('Escribe un prefijo único de al menos 2 letras o números (ej. POLANCO).');
      return;
    }
    if (branches.some((b) => b.codePrefix.toUpperCase() === cleanPrefix)) {
      setErrorMsg(`El prefijo único "${cleanPrefix}" ya existe en otra sucursal. Elige uno distinto.`);
      return;
    }
    const id = sanitizeId(`SUC_${cleanPrefix}_${Date.now().toString().slice(-4)}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'branches', id), {
        id,
        name: cleanName,
        codePrefix: cleanPrefix,
        address: branchAddress.trim().slice(0, 200),
        phone: branchPhone.trim().slice(0, 30),
        adminName: branchAdminName.trim().slice(0, 100) || 'Por asignar',
        adminUid: '',
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBranchName('');
      setBranchPrefix('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchAdminName('');
      setFeedback(`Sucursal "${cleanName}" registrada con prefijo único ${cleanPrefix}. Ahora puedes emitir su código de invitación.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la sucursal.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const branch = branches.find((b) => b.id === invBranchId);
    if (!branch) {
      setErrorMsg('Selecciona una sucursal válida.');
      return;
    }
    const code = generateBranchInviteCode(branch.codePrefix, invRole);
    setBusy(true);
    try {
      await setDoc(doc(db, 'invitation_codes', code), {
        code,
        role: invRole,
        branchId: branch.id,
        branchName: branch.name,
        branchCodePrefix: branch.codePrefix,
        targetName:
          invTargetName.trim().slice(0, 100) ||
          (invRole === 'partner' ? 'Socio invitado' : 'Administrador invitado'),
        createdByUid: profile.uid,
        branchAdminUid: branch.adminUid || '',
        status: 'active',
        usedByUid: '',
        createdAt: serverTimestamp(),
      });
      setInvTargetName('');
      setFeedback(
        `Código de ${invRole === 'partner' ? 'Socio' : 'Administrador'} generado para ${branch.name}: ${code}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar el código.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (code: string) => {
    try {
      await updateDoc(doc(db, 'invitation_codes', code), { status: 'revoked' });
      setFeedback(`Código ${code} revocado.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo revocar el código.');
    }
  };

  const handleDeleteInvite = async (code: string) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'invitation_codes', code));
      setConfirmDeleteInviteCode(null);
      setFeedback(`Código ${code} eliminado del historial.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invitation_codes/${code}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignAgenda = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const branch = branches.find((b) => b.id === agendaBranchId);
    if (!branch) {
      setErrorMsg('Selecciona una sucursal.');
      return;
    }
    const id = sanitizeId(`AG_${branch.codePrefix}_${Date.now()}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'admin_agendas', id), {
        id,
        branchId: branch.id,
        branchName: branch.name,
        branchAdminUid: branch.adminUid || '',
        targetDate: agendaDate,
        title: agendaTitle.trim().slice(0, 140),
        description: agendaDesc.trim().slice(0, 800),
        priority: agendaPriority,
        status: 'pending',
        adminReport: '',
        assignedByUid: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAgendaTitle('');
      setAgendaDesc('');
      setFeedback(`Agenda diaria asignada a ${branch.name} para el ${agendaDate}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al asignar agenda.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateStudyPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const cleanModules = planModules
      .filter((m) => m.title.trim().length > 0)
      .slice(0, 20)
      .map((m) => ({
        title: m.title.trim().slice(0, 120),
        objective: m.objective.trim().slice(0, 250) || 'Dominio técnico progresivo',
        repertoire: m.repertoire.trim().slice(0, 150) || 'Repertorio asignado',
      }));
    if (cleanModules.length === 0) {
      setErrorMsg('Agrega al menos 1 módulo en el plan de estudio.');
      return;
    }
    const id = sanitizeId(`PLAN_${Date.now()}`);
    setBusy(true);
    try {
      await setDoc(doc(db, 'study_plans', id), {
        id,
        title: planTitle.trim().slice(0, 120),
        instrument: planInstrument,
        level: planLevel,
        ageRange: planAgeRange.trim().slice(0, 40) || '6 a 12 años',
        description: planDesc.trim().slice(0, 600),
        modules: cleanModules,
        isActive: true,
        createdByUid: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPlanTitle('');
      setPlanDesc('');
      setPlanModules([{ title: '', objective: '', repertoire: '' }]);
      setFeedback('Plan de estudio creado y publicado.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al crear el plan de estudio.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const id = sanitizeId(`NOT_${Date.now()}`);
    const nowIso = new Date().toISOString();
    const branch = branches.find((b) => b.id === noticeBranchId);
    const noticeObj: Notice & { createdAtIso: string } = {
      id,
      title: noticeTitle.trim().slice(0, 120),
      message: noticeMessage.trim().slice(0, 800),
      targetRole: noticeTargetRole,
      branchId: noticeBranchId,
      branchAdminUid: branch?.adminUid || '',
      priority: noticePriority,
      authorName: 'Administración General EPM',
      createdByUid: profile.uid,
      createdAtIso: nowIso,
    };

    setBusy(true);
    try {
      if (noticeBranchId === 'all') {
        await setDoc(doc(db, 'notices', id), {
          ...noticeObj,
          createdAt: serverTimestamp(),
        });
      } else {
        const bRef = doc(db, 'branch_bulletins', noticeBranchId);
        await setDoc(
          bRef,
          {
            branchId: noticeBranchId,
            items: arrayUnion({ ...noticeObj, createdAt: nowIso }),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setNoticeTitle('');
      setNoticeMessage('');
      setFeedback('Aviso publicado en la campana de notificaciones.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo publicar el aviso.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback(`Código ${code} copiado al portapapeles.`);
    } catch {
      setFeedback(`Código listo: ${code}`);
    }
  };

  const handleUploadSiteLogo = async (file: File) => {
    setErrorMsg(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 260, 0.78);
      if (dataUrl.length > 145000) {
        setErrorMsg('El logo es demasiado pesado. Selecciona una imagen más pequeña.');
        return;
      }
      setWebForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el logo.');
    }
  };

  const handleUploadSlideImage = (index: number, file: File) => {
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setErrorMsg('No se pudo leer la fotografía seleccionada.');
        return;
      }
      setSlideCropDraft({
        index,
        imageSrc: reader.result,
        title: webForm.slides[index]?.title || `Fotografía ${index + 1}`,
      });
    };
    reader.onerror = () => {
      setErrorMsg('No se pudo cargar la fotografía seleccionada.');
    };
    reader.readAsDataURL(file);
  };

  const activeStudyPlansAsOffers: AcademicOfferItem[] = useMemo(
    () =>
      studyPlans
        .filter((p) => p.isActive)
        .map((p) => ({
          id: p.id,
          instrument: p.instrument,
          title: p.title,
          level: p.level,
          ageRange: p.ageRange,
          description: p.description,
          modules: Array.isArray(p.modules) ? p.modules : [],
        })),
    [studyPlans]
  );

  const editableAcademicOffers: AcademicOfferItem[] = useMemo(() => {
    if (Array.isArray(webForm.academicOffers) && webForm.academicOffers.length > 0) {
      return webForm.academicOffers;
    }
    return activeStudyPlansAsOffers.length > 0
      ? activeStudyPlansAsOffers
      : DEFAULT_ACADEMIC_OFFERS;
  }, [webForm.academicOffers, activeStudyPlansAsOffers]);

  const updateWebOffers = (updater: (prev: AcademicOfferItem[]) => AcademicOfferItem[]) => {
    setWebForm((prev) => {
      const base =
        Array.isArray(prev.academicOffers) && prev.academicOffers.length > 0
          ? prev.academicOffers
          : activeStudyPlansAsOffers.length > 0
            ? activeStudyPlansAsOffers
            : DEFAULT_ACADEMIC_OFFERS;
      return {
        ...prev,
        academicOffers: updater(base),
      };
    });
  };

  const buildValidSiteConfigPayload = (overrideThemeId?: SalvadoranThemeId) => {
    const cleanSlides: InstitutionSlide[] = webForm.slides
      .slice(0, 8)
      .map((s, idx) => ({
        id: sanitizeId(s.id || `slide_${idx + 1}_${Date.now()}`),
        title: (s.title || `Instalación ${idx + 1}`).trim().slice(0, 100),
        location: (s.location || 'Sede EPM').trim().slice(0, 80),
        caption: (s.caption || '').trim().slice(0, 260),
        imageUrl: (s.imageUrl || DEFAULT_SITE_CONFIG.slides[0].imageUrl).trim().slice(0, 140000),
      }))
      .filter((s) => s.title.length >= 2);

    if (cleanSlides.length === 0) {
      return { error: 'Debes mantener al menos 1 fotografía en el carrusel de instalaciones.' };
    }

    const cleanStats = [0, 1, 2].map((i) => ({
      value: (webForm.heroStats[i]?.value || DEFAULT_SITE_CONFIG.heroStats[i].value)
        .trim()
        .slice(0, 24),
      label: (webForm.heroStats[i]?.label || DEFAULT_SITE_CONFIG.heroStats[i].label)
        .trim()
        .slice(0, 60),
    }));

    const cleanOffers: AcademicOfferItem[] = editableAcademicOffers
      .slice(0, 12)
      .map((o, idx) => ({
        id: sanitizeId(o.id || `offer_${idx + 1}_${Date.now()}`),
        instrument: (o.instrument || 'Piano').trim().slice(0, 80) || 'Piano',
        title: (o.title || `Programa Musical ${idx + 1}`).trim().slice(0, 120),
        level: (['Iniciación', 'Básico', 'Intermedio', 'Avanzado'].includes(o.level)
          ? o.level
          : 'Básico') as AcademicOfferItem['level'],
        ageRange: (o.ageRange || '6 a 12 años').trim().slice(0, 40) || '6 a 12 años',
        description: (o.description || '').trim().slice(0, 600),
        modules: (Array.isArray(o.modules) ? o.modules : [])
          .slice(0, 20)
          .filter((m) => m.title.trim().length > 0 || m.objective.trim().length > 0)
          .map((m, mIdx) => ({
            title: (m.title || `Módulo ${mIdx + 1}`).trim().slice(0, 120),
            objective: (m.objective || '').trim().slice(0, 250),
            repertoire: (m.repertoire || '').trim().slice(0, 150),
          })),
      }))
      .filter((o) => o.title.length >= 2);

    if (cleanOffers.length === 0) {
      return { error: 'Debes mantener al menos 1 tarjeta de programa en Oferta académica.' };
    }

    const ensureMin2 = (val: string | undefined, fallback: string, maxLen: number) => {
      const cleaned = (val || '').trim().slice(0, maxLen);
      return cleaned.length >= 2 ? cleaned : fallback;
    };

    const payload = {
      id: 'landing',
      brandName: ensureMin2(webForm.brandName, DEFAULT_SITE_CONFIG.brandName, 100),
      logoUrl: (webForm.logoUrl || DEFAULT_SITE_CONFIG.logoUrl).trim().slice(0, 145000),
      loginButtonText: ensureMin2(webForm.loginButtonText, DEFAULT_SITE_CONFIG.loginButtonText, 60),
      navOfferLabel:
        (webForm.navOfferLabel || DEFAULT_SITE_CONFIG.navOfferLabel).trim().slice(0, 40) ||
        DEFAULT_SITE_CONFIG.navOfferLabel,
      navFacilitiesLabel:
        (webForm.navFacilitiesLabel || DEFAULT_SITE_CONFIG.navFacilitiesLabel)
          .trim()
          .slice(0, 40) || DEFAULT_SITE_CONFIG.navFacilitiesLabel,
      navBranchesLabel:
        (webForm.navBranchesLabel || DEFAULT_SITE_CONFIG.navBranchesLabel).trim().slice(0, 40) ||
        DEFAULT_SITE_CONFIG.navBranchesLabel,
      navPreEnrollLabel:
        (webForm.navPreEnrollLabel || DEFAULT_SITE_CONFIG.navPreEnrollLabel)
          .trim()
          .slice(0, 40) || DEFAULT_SITE_CONFIG.navPreEnrollLabel,
      heroEyebrow: webForm.heroEyebrow.trim().slice(0, 140),
      heroTitle: ensureMin2(webForm.heroTitle, DEFAULT_SITE_CONFIG.heroTitle, 200),
      heroSubtitle: webForm.heroSubtitle.trim().slice(0, 600),
      heroPrimaryCta:
        (webForm.heroPrimaryCta || DEFAULT_SITE_CONFIG.heroPrimaryCta).trim().slice(0, 60) ||
        DEFAULT_SITE_CONFIG.heroPrimaryCta,
      heroSecondaryCta:
        (webForm.heroSecondaryCta || DEFAULT_SITE_CONFIG.heroSecondaryCta)
          .trim()
          .slice(0, 60) || DEFAULT_SITE_CONFIG.heroSecondaryCta,
      heroStats: cleanStats,
      slides: cleanSlides,
      offerEyebrow: webForm.offerEyebrow.trim().slice(0, 80),
      offerTitle: ensureMin2(webForm.offerTitle, DEFAULT_SITE_CONFIG.offerTitle, 120),
      offerDescription: webForm.offerDescription.trim().slice(0, 400),
      academicOffers: cleanOffers,
      branchesEyebrow: webForm.branchesEyebrow.trim().slice(0, 80),
      branchesTitle: ensureMin2(webForm.branchesTitle, DEFAULT_SITE_CONFIG.branchesTitle, 120),
      branchesDescription: webForm.branchesDescription.trim().slice(0, 400),
      branchScheduleLabel: webForm.branchScheduleLabel.trim().slice(0, 120),
      preEnrollEyebrow: webForm.preEnrollEyebrow.trim().slice(0, 80),
      preEnrollTitle: ensureMin2(webForm.preEnrollTitle, DEFAULT_SITE_CONFIG.preEnrollTitle, 120),
      preEnrollDescription: webForm.preEnrollDescription.trim().slice(0, 400),
      preEnrollButtonText:
        (webForm.preEnrollButtonText || DEFAULT_SITE_CONFIG.preEnrollButtonText)
          .trim()
          .slice(0, 60) || DEFAULT_SITE_CONFIG.preEnrollButtonText,
      morningShiftLabel: ensureMin2(
        webForm.morningShiftLabel,
        DEFAULT_SITE_CONFIG.morningShiftLabel,
        80
      ),
      afternoonShiftLabel: ensureMin2(
        webForm.afternoonShiftLabel,
        DEFAULT_SITE_CONFIG.afternoonShiftLabel,
        80
      ),
      footerText: webForm.footerText.trim().slice(0, 160),
      holidayTheme: (overrideThemeId ?? webForm.holidayTheme ?? 'default') as SalvadoranThemeId,
    };

    const estimatedBytes = new Blob([JSON.stringify(payload)]).size;
    if (estimatedBytes > 900000) {
      return {
        error:
          'Las imágenes cargadas superan el límite de almacenamiento web (900 KB). Reduce la cantidad o usa enlaces de imagen.',
      };
    }

    return { payload };
  };

  const handleApplyHolidayTheme = async (themeId: SalvadoranThemeId) => {
    setErrorMsg(null);
    setFeedback(null);
    const result = buildValidSiteConfigPayload(themeId);
    if (!('payload' in result) || !result.payload) {
      setErrorMsg(result.error ?? 'Error al validar la configuración del sitio.');
      return;
    }

    applySalvadoranThemeToDocument(themeId);
    setWebForm((prev) => ({ ...prev, holidayTheme: themeId }));

    setBusy(true);
    try {
      await setDoc(doc(db, 'site_config', 'landing'), {
        ...result.payload,
        updatedAt: serverTimestamp(),
      });
      const themeObj = getSalvadoranTheme(themeId);
      setFeedback(
        `Paleta "${themeObj.monthLabel} · ${themeObj.holidayTitle}" aplicada en toda la plataforma.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'site_config/landing');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const result = buildValidSiteConfigPayload();
    if (!('payload' in result) || !result.payload) {
      setErrorMsg(result.error ?? 'Error al validar la configuración del sitio.');
      return;
    }

    setBusy(true);
    try {
      await setDoc(doc(db, 'site_config', 'landing'), {
        ...result.payload,
        updatedAt: serverTimestamp(),
      });
      setFeedback('Página web pública actualizada correctamente.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'site_config/landing');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSiteConfig = async () => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'site_config', 'landing'));
      applySalvadoranThemeToDocument('default');
      setWebForm({ ...DEFAULT_SITE_CONFIG, holidayTheme: 'default' });
      setHasCustomWebConfig(false);
      setConfirmResetWeb(false);
      setFeedback('La página web pública y la paleta institucional fueron restauradas.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'site_config/landing');
    } finally {
      setBusy(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'resumen', label: 'Resumen de Sucursal', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'observacion', label: 'Observación sucursales', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'sucursales', label: 'Sucursales y códigos', icon: <Building2 className="w-4 h-4" /> },
    { id: 'agendas', label: 'Agendas diarias', icon: <Users className="w-4 h-4" /> },
    { id: 'horarios', label: 'Horarios por sede', icon: <Calendar className="w-4 h-4" /> },
    { id: 'planes', label: 'Planes de estudio', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'avisos', label: 'Avisos y preinscripciones', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'fondo', label: 'Fondo general EPM', icon: <Landmark className="w-4 h-4" /> },
    { id: 'editar_web', label: 'Editar Web', icon: <Globe className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex overflow-x-clip">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-68 bg-white border-r border-epm-border p-5 shrink-0">
        <div className="flex items-center gap-3 pb-5 mb-5 border-b border-epm-border">
          <img
            src="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
            alt="Logo EPM"
            className="w-9 h-9 object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-serif font-semibold truncate">Administración General</p>
            <p className="text-xs text-epm-muted truncate">Dirección EPM</p>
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
            <p className="text-epm-muted truncate">Control Institucional</p>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-epm-border px-4 sm:px-6 py-3 sm:py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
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
                  Administración General EPM · {branches.length} sucursales · {usersList.length} usuarios
                </p>
                <h1 className="text-base sm:text-lg font-serif font-semibold truncate">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
              </div>
            </div>
            <div className="lg:hidden shrink-0">
              <NoticeBell
                uid={profile.uid}
                role="general_admin"
                branchId=""
                onManageClick={() => setActiveTab('avisos')}
              />
            </div>
          </div>

          <div className="w-full lg:w-auto flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar lg:overflow-visible lg:flex-wrap pb-0.5 lg:pb-0">
            {(
              [
                { id: 'resumen', label: 'Resumen de Sucursal', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
                { id: 'observacion', label: 'Observación de sucursales', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
                { id: 'sucursales', label: 'Sucursales y códigos', icon: <Building2 className="w-3.5 h-3.5" /> },
                { id: 'agendas', label: 'Agendas diarias', icon: <Users className="w-3.5 h-3.5" /> },
                { id: 'horarios', label: 'Horarios por sedes', icon: <Calendar className="w-3.5 h-3.5" /> },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setActiveTab(btn.id);
                  setMobileMenuOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === btn.id
                    ? 'bg-epm-accent text-white'
                    : 'border border-epm-border bg-epm-canvas text-epm-ink hover:bg-white'
                }`}
              >
                {btn.icon}
                <span>{btn.label}</span>
              </button>
            ))}
            {branches.length === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSeedInitialData()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Cargar sucursales base
              </button>
            )}
            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-epm-border bg-epm-canvas text-epm-ink hover:border-epm-accent hover:text-epm-accent transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Palette className="w-3.5 h-3.5 text-epm-accent" />
              <span>Paleta festiva</span>
            </button>
            <div className="hidden lg:block shrink-0">
              <NoticeBell
                uid={profile.uid}
                role="general_admin"
                branchId=""
                onManageClick={() => setActiveTab('avisos')}
              />
            </div>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-epm-border p-4 space-y-1">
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
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-sm">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm">
              {errorMsg}
            </div>
          )}

          {/* TAB 0: Resumen de Sucursal */}
          {activeTab === 'resumen' && (() => {
            const totalStudentsCount = usersList.filter((u) => u.role === 'student' && u.active).length;
            const totalGlobalIncome = dailyIncome.reduce((sum, item) => sum + Number(item.amount || 0), 0);
            const pendingPreTotal = preEnrollments.filter((p) => p.status === 'pending').length;

            return (
              <div className="space-y-6">
                {branches.length === 0 && (
                  <div className="bg-white border border-epm-border rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold">Inicializa tu red de sucursales</h2>
                      <p className="text-xs text-epm-muted mt-1">
                        Puedes cargar las sucursales y planes de estudio base con un clic o crear tus propias sedes.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSeedInitialData()}
                      className="px-4 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cargar datos iniciales
                    </button>
                  </div>
                )}

                {/* Institutional KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Sucursales activas</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                      {branches.filter((b) => b.isActive).length}
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Alumnos activos</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                      {totalStudentsCount}
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Ingresos acumulados</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                      {formatCurrencyUSD(totalGlobalIncome)}
                    </p>
                  </div>
                  <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-5 min-w-0">
                    <p className="text-xs text-epm-muted">Preinscripciones pendientes</p>
                    <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                      {pendingPreTotal}
                    </p>
                  </div>
                </div>

                {/* Branch-by-Branch Executive Table */}
                <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-serif font-semibold">
                        Resumen consolidado por sucursal
                      </h2>
                      <p className="text-xs text-epm-muted mt-0.5">
                        Comparativa rápida de alumnado, ingresos, clases impartidas y última asistencia GPS.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 max-w-full">
                      <div className="inline-flex flex-wrap rounded-lg border border-epm-border bg-epm-canvas p-0.5 max-w-full">
                        {(
                          [
                            { key: 'all', label: 'Todo' },
                            { key: 'day', label: 'Día' },
                            { key: 'week', label: 'Semana' },
                            { key: 'month', label: 'Mes' },
                            { key: 'year', label: 'Año' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setSummaryPeriodMode(opt.key)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                              summaryPeriodMode === opt.key
                                ? 'bg-epm-accent text-white'
                                : 'text-epm-muted hover:text-epm-ink'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {summaryPeriodMode === 'day' && (
                        <input
                          type="date"
                          value={summaryDay}
                          onChange={(e) => setSummaryDay(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      )}
                      {summaryPeriodMode === 'week' && (
                        <input
                          type="week"
                          value={summaryWeek}
                          onChange={(e) => setSummaryWeek(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      )}
                      {summaryPeriodMode === 'month' && (
                        <input
                          type="month"
                          value={summaryMonth}
                          onChange={(e) => setSummaryMonth(e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      )}
                      {summaryPeriodMode === 'year' && (
                        <input
                          type="number"
                          min={2020}
                          max={2040}
                          value={summaryYear}
                          onChange={(e) => setSummaryYear(e.target.value)}
                          className="w-24 px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('sucursales')}
                        className="px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer whitespace-nowrap"
                      >
                        Administrar sucursales
                      </button>
                    </div>
                  </div>

                  {branches.length === 0 ? (
                    <div className="p-6 text-sm text-epm-muted">
                      Aún no hay sucursales creadas en la plataforma.
                    </div>
                  ) : (() => {
                    const summaryFilterVals = {
                      day: summaryDay,
                      week: summaryWeek,
                      month: summaryMonth,
                      year: summaryYear,
                    };
                    let sumStudents = 0;
                    let sumPendingPre = 0;
                    let sumIncome = 0;
                    let sumClasses = 0;

                    return (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-epm-border bg-epm-canvas text-epm-muted">
                              <th className="py-3 px-4 font-semibold">Sucursal</th>
                              <th className="py-3 px-4 font-semibold">Administrador</th>
                              <th className="py-3 px-4 font-semibold">Alumnos</th>
                              <th className="py-3 px-4 font-semibold">Preinscripciones</th>
                              <th className="py-3 px-4 font-semibold">Ingresos</th>
                              <th className="py-3 px-4 font-semibold">Clases</th>
                              <th className="py-3 px-4 font-semibold">Último GPS Admin</th>
                              <th className="py-3 px-4 font-semibold text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-epm-border">
                            {branches.map((branch) => {
                              const bStudents = usersList.filter(
                                (u) => u.branchId === branch.id && u.role === 'student' && u.active
                              ).length;
                              const bAttInPeriod = studentAttendance.filter(
                                (att) =>
                                  att.branchId === branch.id &&
                                  matchesPeriodFilter(att.date, summaryPeriodMode, summaryFilterVals)
                              ).length;
                              const bPendingPre = preEnrollments.filter(
                                (p) =>
                                  p.branchId === branch.id &&
                                  p.status === 'pending' &&
                                  (summaryPeriodMode === 'all' ||
                                    matchesPeriodFilter(
                                      timestampToDateStr(p.createdAt),
                                      summaryPeriodMode,
                                      summaryFilterVals
                                    ))
                              ).length;
                              const bIncome = dailyIncome
                                .filter(
                                  (d) =>
                                    d.branchId === branch.id &&
                                    matchesPeriodFilter(d.date, summaryPeriodMode, summaryFilterVals)
                                )
                                .reduce((sum, d) => sum + Number(d.amount || 0), 0);
                              const bClasses = classLogs.filter(
                                (c) =>
                                  c.branchId === branch.id &&
                                  matchesPeriodFilter(c.date, summaryPeriodMode, summaryFilterVals)
                              ).length;
                              const bLastGps = branchAttendance.find(
                                (a) =>
                                  a.branchId === branch.id &&
                                  matchesPeriodFilter(a.date, summaryPeriodMode, summaryFilterVals)
                              );
                              const bPendingAgendas = agendas.filter(
                                (a) =>
                                  a.branchId === branch.id &&
                                  a.status !== 'completed' &&
                                  matchesPeriodFilter(a.targetDate, summaryPeriodMode, summaryFilterVals)
                              ).length;

                              sumStudents += bStudents;
                              sumPendingPre += bPendingPre;
                              sumIncome += bIncome;
                              sumClasses += bClasses;

                              return (
                                <tr key={branch.id} className="hover:bg-epm-canvas/70">
                                  <td className="py-3.5 px-4">
                                    <p className="font-semibold text-epm-ink">{branch.name}</p>
                                    <p className="font-mono text-[11px] text-epm-muted">
                                      EPM-{branch.codePrefix} · {bPendingAgendas} agendas abiertas
                                    </p>
                                  </td>
                                  <td className="py-3.5 px-4 text-epm-ink">
                                    {branch.adminName || 'Por asignar'}
                                  </td>
                                  <td className="py-3.5 px-4 font-mono tabular-nums">
                                    <span>{bStudents}</span>
                                    {summaryPeriodMode !== 'all' && (
                                      <p className="text-[10px] text-epm-muted">
                                        {bAttInPeriod} asist. período
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-4 font-mono tabular-nums">{bPendingPre}</td>
                                  <td className="py-3.5 px-4 font-mono tabular-nums font-semibold">
                                    {formatCurrencyUSD(bIncome)}
                                  </td>
                                  <td className="py-3.5 px-4 font-mono tabular-nums">{bClasses}</td>
                                  <td className="py-3.5 px-4 font-mono tabular-nums text-epm-muted">
                                    {bLastGps ? `${bLastGps.date} · ${bLastGps.checkInTime}` : 'Sin registro'}
                                  </td>
                                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedBranchId(branch.id);
                                        setSelectedDate('');
                                        setActiveTab('observacion');
                                      }}
                                      className="text-epm-accent font-medium hover:underline cursor-pointer"
                                    >
                                      Observación
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScheduleBranchId(branch.id);
                                        setActiveTab('horarios');
                                      }}
                                      className="text-epm-ink font-medium hover:underline cursor-pointer"
                                    >
                                      Horario
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-epm-canvas border-t border-epm-border font-semibold text-epm-ink">
                              <td className="py-3 px-4" colSpan={2}>
                                Total consolidado ({summaryPeriodMode === 'all' ? 'Histórico completo' : 'Período filtrado'})
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums">{sumStudents}</td>
                              <td className="py-3 px-4 font-mono tabular-nums">{sumPendingPre}</td>
                              <td className="py-3 px-4 font-mono tabular-nums text-epm-accent">
                                {formatCurrencyUSD(sumIncome)}
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums">{sumClasses}</td>
                              <td className="py-3 px-4" colSpan={2} />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}

          {/* TAB 1: Observación por Sucursal */}
          {activeTab === 'observacion' && (
            <div className="space-y-6">
              {branches.length === 0 && (
                <div className="bg-white border border-epm-border rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold">Inicializa tu red de sucursales</h2>
                    <p className="text-xs text-epm-muted mt-1">
                      Puedes cargar las sucursales y planes de estudio base con un clic o crear tus propias sedes.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSeedInitialData()}
                    className="px-4 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cargar datos iniciales
                  </button>
                </div>
              )}

              {/* Filters */}
              <div className="bg-white border border-epm-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <label className="block text-[11px] text-epm-muted mb-1">Sucursal</label>
                    <select
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      <option value="all">Todas las sucursales</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.codePrefix})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-epm-muted mb-1">Fecha de corte</label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="px-3 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  {selectedDate && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate('')}
                      className="mt-4 text-xs text-epm-accent hover:underline cursor-pointer"
                    >
                      Ver todas las fechas
                    </button>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-xs text-epm-muted">Ingresos del filtro</p>
                  <p className="text-xl font-serif font-semibold tabular-nums text-epm-ink">
                    {formatCurrencyUSD(totalFilteredIncome)}
                  </p>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-4 min-w-0">
                  <p className="text-xs text-epm-muted">Ingresos registrados</p>
                  <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                    {formatCurrencyUSD(totalFilteredIncome)}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-4 min-w-0">
                  <p className="text-xs text-epm-muted">Chequeos GPS Admin</p>
                  <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                    {filteredBranchAttendance.length}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-4 min-w-0">
                  <p className="text-xs text-epm-muted">Asistencias de alumnos</p>
                  <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                    {filteredStudentAttendance.length}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-3.5 sm:p-4 min-w-0">
                  <p className="text-xs text-epm-muted">Total de alumnos activos</p>
                  <p className="text-lg sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                    {filteredBranchStudents.filter((u) => u.active).length}
                  </p>
                </div>
              </div>

              {/* Admin GPS + Selfie Attendance Verification */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">
                    Asistencia verificada de Administradores de Sucursal (GPS + Selfie)
                  </h2>
                </div>
                {filteredBranchAttendance.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Sin registros de entrada con GPS y selfie para el filtro seleccionado.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
                    {filteredBranchAttendance.map((att) => (
                      <div
                        key={att.id}
                        className="border border-epm-border bg-epm-canvas rounded-xl p-4 flex gap-4 items-start"
                      >
                        <img
                          src={att.selfieDataUrl}
                          alt={`Selfie de ${att.adminName}`}
                          className="w-20 h-20 rounded-lg object-cover border border-epm-border shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0 text-xs space-y-1">
                          <p className="font-semibold text-epm-ink truncate">{att.adminName}</p>
                          <p className="text-epm-muted">{att.branchName}</p>
                          <p className="font-mono tabular-nums text-epm-ink">
                            {att.date} · {att.checkInTime}
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-epm-muted">
                            {att.latitude.toFixed(5)}, {att.longitude.toFixed(5)} (±
                            {Math.round(att.accuracyMeters)}m)
                          </p>
                          <a
                            href={`https://maps.google.com/?q=${att.latitude},${att.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-epm-accent font-medium hover:underline"
                          >
                            <MapPin className="w-3 h-3" />
                            Verificar ubicación GPS
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Daily Income + Classes Taught */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                    <h2 className="text-base font-semibold">Ingresos diarios por sucursal</h2>
                  </div>
                  {filteredIncome.length === 0 ? (
                    <div className="p-6 text-sm text-epm-muted">Sin ingresos registrados en este filtro.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                            <th className="py-2.5 px-4">Fecha</th>
                            <th className="py-2.5 px-4">Sucursal</th>
                            <th className="py-2.5 px-4">Concepto</th>
                            <th className="py-2.5 px-4 text-right">Monto</th>
                            <th className="py-2.5 px-4 text-right">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-epm-border">
                          {filteredIncome.map((inc) => (
                            <tr key={inc.id}>
                              <td className="py-2.5 px-4 font-mono tabular-nums">{inc.date}</td>
                              <td className="py-2.5 px-4">{inc.branchName}</td>
                              <td className="py-2.5 px-4">{inc.concept}</td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                {formatCurrencyUSD(inc.amount)}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                {confirmDeleteIncomeId === inc.id ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleDeleteIncome(inc)}
                                      className="px-2 py-1 bg-epm-accent text-white rounded text-[11px] font-medium hover:bg-epm-accent-hover cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setConfirmDeleteIncomeId(null)}
                                      className="px-2 py-1 border border-epm-border rounded text-[11px] hover:bg-epm-canvas cursor-pointer"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteIncomeId(inc.id)}
                                    className="inline-flex items-center gap-1 text-epm-accent hover:underline font-medium cursor-pointer"
                                    title="Eliminar ingreso de prueba"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Eliminar
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                    <h2 className="text-base font-semibold">Clases impartidas por día y contenido</h2>
                  </div>
                  {filteredClassLogs.length === 0 ? (
                    <div className="p-6 text-sm text-epm-muted">Sin bitácoras de clase en este filtro.</div>
                  ) : (
                    <div className="divide-y divide-epm-border">
                      {filteredClassLogs.map((log) => (
                        <div key={log.id} className="p-4 text-xs space-y-1">
                          <div className="flex items-center justify-between text-epm-muted">
                            <span>
                              {log.branchName} · {log.instrument} · {log.teacherName}
                            </span>
                            <span className="font-mono tabular-nums">
                              {log.date} {log.hourSlot}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-epm-ink">{log.topicCovered}</p>
                          <p className="text-epm-muted">Alumnos: {log.studentsSummary}</p>
                          {log.contentNotes && (
                            <p className="text-epm-muted leading-relaxed">{log.contentNotes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Students Management (Delete test / fictitious student records) */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">Alumnos de la sucursal</h2>
                    <p className="text-xs text-epm-muted mt-0.5">
                      Depura alumnos ficticios o de prueba de la sucursal seleccionada.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-epm-muted">
                    {filteredBranchStudents.length} alumnos
                  </span>
                </div>
                {filteredBranchStudents.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Sin alumnos registrados en el filtro de sucursal seleccionado.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                          <th className="py-2.5 px-4">Alumno</th>
                          <th className="py-2.5 px-4">Sucursal</th>
                          <th className="py-2.5 px-4">Instrumento</th>
                          <th className="py-2.5 px-4">Vinculación</th>
                          <th className="py-2.5 px-4">Estado</th>
                          <th className="py-2.5 px-4 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {filteredBranchStudents.map((st) => (
                          <tr key={st.uid}>
                            <td className="py-2.5 px-4 font-semibold text-epm-ink">
                              {st.displayName}
                            </td>
                            <td className="py-2.5 px-4">{st.branchName}</td>
                            <td className="py-2.5 px-4">{st.instrument || 'Sin instrumento'}</td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-epm-muted">
                              {st.invitationCode || 'Registro directo'}
                            </td>
                            <td className="py-2.5 px-4">
                              {st.active ? 'Activo' : 'Inactivo'}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              {confirmDeleteStudentUid === st.uid ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteStudent(st)}
                                    className="px-2 py-1 bg-epm-accent text-white rounded text-[11px] font-medium hover:bg-epm-accent-hover cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteStudentUid(null)}
                                    className="px-2 py-1 border border-epm-border rounded text-[11px] hover:bg-epm-canvas cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteStudentUid(st.uid)}
                                  className="inline-flex items-center gap-1 text-epm-accent hover:underline font-medium cursor-pointer"
                                  title="Eliminar alumno de prueba"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Eliminar
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Student Attendance Observation */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">Asistencia de alumnos</h2>
                </div>
                {filteredStudentAttendance.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Sin registros de asistencia de alumnos para este filtro.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                          <th className="py-2.5 px-4">Fecha</th>
                          <th className="py-2.5 px-4">Horario</th>
                          <th className="py-2.5 px-4">Alumno</th>
                          <th className="py-2.5 px-4">Estado</th>
                          <th className="py-2.5 px-4">Observaciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {filteredStudentAttendance.map((st) => (
                          <tr key={st.id}>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{st.date}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{st.hourSlot}</td>
                            <td className="py-2.5 px-4 font-medium">{st.studentName}</td>
                            <td className="py-2.5 px-4 font-semibold">{st.status}</td>
                            <td className="py-2.5 px-4 text-epm-muted">{st.notes || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Sucursales y Códigos de Invitación */}
          {activeTab === 'sucursales' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Create Branch */}
                <form
                  onSubmit={handleCreateBranch}
                  className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 min-w-0"
                >
                  <h2 className="text-lg font-serif font-semibold">Agregar nueva sucursal</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Nombre de la sucursal</label>
                      <input
                        type="text"
                        required
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        placeholder="Ej. Sede Polanco"
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Prefijo único</label>
                      <input
                        type="text"
                        required
                        value={branchPrefix}
                        onChange={(e) =>
                          setBranchPrefix(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16)
                          )
                        }
                        placeholder="Ej. POLANCO"
                        className="w-full px-3 py-2 text-sm font-mono uppercase bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Dirección completa (opcional)
                    </label>
                    <input
                      type="text"
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder="Calle, número y colonia (opcional)"
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Teléfono (opcional)</label>
                      <input
                        type="tel"
                        value={branchPhone}
                        onChange={(e) => setBranchPhone(e.target.value)}
                        placeholder="Ej. 55 0000 0000 (opcional)"
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Nombre del administrador (opcional)
                      </label>
                      <input
                        type="text"
                        value={branchAdminName}
                        onChange={(e) => setBranchAdminName(e.target.value)}
                        placeholder="Se completará al activar"
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                  >
                    Registrar sucursal
                  </button>
                </form>

                {/* Generate Invitation Code */}
                <form
                  onSubmit={handleGenerateInvite}
                  className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 min-w-0"
                >
                  <h2 className="text-lg font-serif font-semibold">
                    Emitir código de invitación por sucursal
                  </h2>
                  <p className="text-xs text-epm-muted">
                    Genera un código de invitación único para habilitar al Administrador o Socio de la sucursal seleccionada.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Sucursal</label>
                      <select
                        required
                        value={invBranchId}
                        onChange={(e) => setInvBranchId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.codePrefix})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Rol asignado</label>
                      <select
                        value={invRole}
                        onChange={(e) => setInvRole(e.target.value as 'branch_admin' | 'partner')}
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg text-epm-ink font-medium"
                      >
                        <option value="branch_admin">Administrador de Sucursal</option>
                        <option value="partner">Socio</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {invRole === 'partner'
                        ? 'Nombre de referencia del socio'
                        : 'Nombre de referencia del administrador'}
                    </label>
                    <input
                      type="text"
                      required
                      value={invTargetName}
                      onChange={(e) => setInvTargetName(e.target.value)}
                      placeholder={
                        invRole === 'partner'
                          ? 'Nombre del socio de sucursal'
                          : 'Nombre del administrador de sucursal'
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || branches.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    Generar código de invitación
                  </button>
                </form>
              </div>

              {/* Branches Table */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">Sucursales registradas</h2>
                    <p className="text-xs text-epm-muted mt-0.5">
                      Al eliminar una sucursal se borran también todos sus registros (alumnos, ingresos, asistencias, clases, agendas, horarios, códigos y preinscripciones).
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                        <th className="py-3 px-4">Sucursal</th>
                        <th className="py-3 px-4">Prefijo único</th>
                        <th className="py-3 px-4">Administrador</th>
                        <th className="py-3 px-4">Dirección</th>
                        <th className="py-3 px-4">Teléfono</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-epm-border">
                      {branches.map((b) =>
                        editingBranchId === b.id ? (
                          <tr key={b.id} className="bg-epm-canvas">
                            <td colSpan={6} className="p-4">
                              <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-epm-ink">
                                    Editar sucursal: {b.name}
                                  </p>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setEditingBranchId(null)}
                                    className="text-xs text-epm-muted hover:text-epm-ink cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                  <div>
                                    <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                      Nombre de la sucursal *
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={editBranchName}
                                      onChange={(e) => setEditBranchName(e.target.value)}
                                      placeholder="Ej. Sede Polanco"
                                      className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                      Prefijo único *
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      value={editBranchPrefix}
                                      onChange={(e) =>
                                        setEditBranchPrefix(
                                          e.target.value
                                            .toUpperCase()
                                            .replace(/[^A-Z0-9]/g, '')
                                            .slice(0, 16)
                                        )
                                      }
                                      placeholder="Ej. POLANCO"
                                      className="w-full px-3 py-1.5 text-xs font-mono uppercase bg-white border border-epm-border rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                      Administrador
                                    </label>
                                    <input
                                      type="text"
                                      value={editBranchAdminName}
                                      onChange={(e) => setEditBranchAdminName(e.target.value)}
                                      placeholder="Por asignar"
                                      className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                      Dirección (opcional)
                                    </label>
                                    <input
                                      type="text"
                                      value={editBranchAddress}
                                      onChange={(e) => setEditBranchAddress(e.target.value)}
                                      placeholder="Calle, número y colonia"
                                      className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                      Teléfono (opcional)
                                    </label>
                                    <input
                                      type="tel"
                                      value={editBranchPhone}
                                      onChange={(e) => setEditBranchPhone(e.target.value)}
                                      placeholder="Ej. 55 0000 0000"
                                      className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                                    />
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setEditingBranchId(null)}
                                    className="px-3 py-1.5 text-xs border border-epm-border bg-white rounded-lg hover:bg-epm-surface-alt/50 cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleUpdateBranch(b)}
                                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    Guardar cambios
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          <tr key={b.id}>
                            <td className="py-3 px-4 font-semibold">{b.name}</td>
                            <td className="py-3 px-4 font-mono text-epm-accent">{b.codePrefix}</td>
                            <td className="py-3 px-4">{b.adminName || 'Por asignar'}</td>
                            <td className="py-3 px-4 text-epm-muted">{b.address || '—'}</td>
                            <td className="py-3 px-4 font-mono tabular-nums">{b.phone || '—'}</td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {confirmDeleteBranchId === b.id ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteBranch(b)}
                                    className="px-2.5 py-1 bg-epm-accent text-white rounded text-[11px] font-medium hover:bg-epm-accent-hover cursor-pointer"
                                  >
                                    Confirmar borrado total
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteBranchId(null)}
                                    className="px-2.5 py-1 border border-epm-border rounded text-[11px] hover:bg-epm-canvas cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => startEditBranch(b)}
                                    className="inline-flex items-center gap-1 text-epm-ink hover:underline font-medium cursor-pointer"
                                    title="Editar información de la sucursal"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteBranchId(b.id)}
                                    className="inline-flex items-center gap-1 text-epm-accent hover:underline font-medium cursor-pointer"
                                    title="Eliminar sucursal y todos sus registros"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Eliminar
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Invitation Codes Table */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">Historial de códigos de invitación</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                        <th className="py-3 px-4">Código</th>
                        <th className="py-3 px-4">Sucursal</th>
                        <th className="py-3 px-4">Rol</th>
                        <th className="py-3 px-4">Invitado</th>
                        <th className="py-3 px-4">Estado</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-epm-border">
                      {invites.map((inv) => (
                        <tr key={inv.code}>
                          <td className="py-3 px-4 font-mono font-semibold">{inv.code}</td>
                          <td className="py-3 px-4">{inv.branchName}</td>
                          <td className="py-3 px-4">
                            {inv.role === 'branch_admin'
                              ? 'Admin Sucursal'
                              : inv.role === 'partner'
                              ? 'Socio'
                              : 'Alumno'}
                          </td>
                          <td className="py-3 px-4">{inv.targetName}</td>
                          <td className="py-3 px-4 font-semibold">
                            {inv.status === 'active'
                              ? 'Disponible'
                              : inv.status === 'used'
                              ? 'Canjeado'
                              : 'Revocado'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(inv.code)}
                              className="inline-flex items-center gap-1 text-epm-ink hover:text-epm-accent cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copiar
                            </button>
                            {inv.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => void handleRevokeInvite(inv.code)}
                                className="text-amber-800 hover:underline cursor-pointer"
                              >
                                Revocar
                              </button>
                            )}
                            {confirmDeleteInviteCode === inv.code ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteInvite(inv.code)}
                                  className="px-2 py-0.5 bg-epm-accent text-white rounded text-[11px] font-medium hover:bg-epm-accent-hover cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteInviteCode(null)}
                                  className="px-2 py-0.5 border border-epm-border rounded text-[11px] hover:bg-epm-canvas cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteInviteCode(inv.code)}
                                className="inline-flex items-center gap-1 text-epm-accent hover:underline font-medium cursor-pointer"
                                title="Eliminar código del historial"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Agendas Diarias de Administradores */}
          {activeTab === 'agendas' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAssignAgenda}
                className="lg:col-span-5 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 h-fit"
              >
                <h2 className="text-lg font-serif font-semibold">
                  Asignar agenda diaria a sucursal
                </h2>
                <div>
                  <label className="block text-xs font-medium mb-1">Sucursal destino</label>
                  <select
                    required
                    value={agendaBranchId}
                    onChange={(e) => setAgendaBranchId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.adminName || 'Sin admin'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Fecha objetivo</label>
                    <input
                      type="date"
                      required
                      value={agendaDate}
                      onChange={(e) => setAgendaDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Prioridad</label>
                    <select
                      value={agendaPriority}
                      onChange={(e) => setAgendaPriority(e.target.value as 'normal' | 'high')}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">Alta</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Actividad o instrucción</label>
                  <input
                    type="text"
                    required
                    value={agendaTitle}
                    onChange={(e) => setAgendaTitle(e.target.value)}
                    placeholder="Ej. Inventario de pianos y reporte de inscripciones"
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Detalle operativo</label>
                  <textarea
                    rows={3}
                    required
                    value={agendaDesc}
                    onChange={(e) => setAgendaDesc(e.target.value)}
                    placeholder="Indicaciones específicas para el administrador de sucursal."
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || branches.length === 0}
                  className="w-full py-2.5 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                >
                  Asignar a agenda diaria
                </button>
              </form>

              <div className="lg:col-span-7 min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">Agendas asignadas y seguimiento</h2>
                </div>
                {agendas.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Aún no hay actividades asignadas en agenda.
                  </div>
                ) : (
                  <div className="divide-y divide-epm-border">
                    {agendas.map((ag) => (
                      <div key={ag.id} className="p-5 space-y-2">
                        <div className="flex items-center justify-between text-xs text-epm-muted">
                          <span>
                            {ag.branchName} · Prioridad {ag.priority === 'high' ? 'Alta' : 'Normal'}
                          </span>
                          <span className="font-mono tabular-nums">{ag.targetDate}</span>
                        </div>
                        <div className="flex items-baseline justify-between gap-4">
                          <h3 className="text-sm font-semibold text-epm-ink">{ag.title}</h3>
                          <span className="text-xs font-semibold text-epm-accent shrink-0">
                            {ag.status === 'completed'
                              ? 'Completada'
                              : ag.status === 'in_progress'
                              ? 'En proceso'
                              : 'Pendiente'}
                          </span>
                        </div>
                        <p className="text-xs text-epm-muted">{ag.description}</p>
                        {ag.adminReport && (
                          <div className="bg-epm-canvas border border-epm-border rounded-lg p-3 text-xs">
                            <strong>Reporte de sucursal:</strong> {ag.adminReport}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Horarios Generales de cada Sucursal */}
          {activeTab === 'horarios' && (
            <div className="space-y-4">
              <div className="bg-white border border-epm-border rounded-xl p-4 flex flex-wrap items-center gap-3 sm:gap-4">
                <label className="text-xs font-medium text-epm-ink">Sucursal:</label>
                <select
                  value={scheduleBranchId}
                  onChange={(e) => setScheduleBranchId(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.codePrefix})
                    </option>
                  ))}
                </select>
              </div>
              {scheduleBranchId ? (
                <ScheduleGrid
                  mode="general_admin"
                  weekKey={weekKey}
                  onWeekChange={setWeekKey}
                  slotConfig={slotConfig}
                  weekSchedule={weekSchedule}
                />
              ) : (
                <div className="bg-white border border-epm-border rounded-xl p-6 text-sm text-epm-muted">
                  Crea o carga una sucursal para inspeccionar su horario general.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Planes de Estudio */}
          {activeTab === 'planes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateStudyPlan}
                className="lg:col-span-6 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4"
              >
                <h2 className="text-lg font-serif font-semibold">Crear plan de estudio</h2>
                <div>
                  <label className="block text-xs font-medium mb-1">Título del plan</label>
                  <input
                    type="text"
                    required
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                    placeholder="Ej. Piano Infantil Nivel I"
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Instrumento</label>
                    <select
                      value={planInstrument}
                      onChange={(e) => setPlanInstrument(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      {INSTRUMENTS_LIST.map((inst) => (
                        <option key={inst} value={inst}>
                          {inst}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Nivel</label>
                    <select
                      value={planLevel}
                      onChange={(e) =>
                        setPlanLevel(
                          e.target.value as 'Iniciación' | 'Básico' | 'Intermedio' | 'Avanzado'
                        )
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      <option value="Iniciación">Iniciación</option>
                      <option value="Básico">Básico</option>
                      <option value="Intermedio">Intermedio</option>
                      <option value="Avanzado">Avanzado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Edades</label>
                    <input
                      type="text"
                      value={planAgeRange}
                      onChange={(e) => setPlanAgeRange(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Descripción general</label>
                  <textarea
                    rows={2}
                    required
                    value={planDesc}
                    onChange={(e) => setPlanDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Módulos / Unidades</span>
                    {planModules.length < 20 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPlanModules((prev) => [
                            ...prev,
                            { title: '', objective: '', repertoire: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-epm-accent hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar módulo
                      </button>
                    )}
                  </div>
                  {planModules.map((mod, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-epm-canvas border border-epm-border rounded-lg space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono">Módulo {idx + 1}</span>
                        {planModules.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPlanModules((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="Título del módulo"
                        value={mod.title}
                        onChange={(e) =>
                          setPlanModules((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, title: e.target.value } : m))
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded"
                      />
                      <input
                        type="text"
                        placeholder="Objetivo pedagógico"
                        value={mod.objective}
                        onChange={(e) =>
                          setPlanModules((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, objective: e.target.value } : m
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded"
                      />
                      <input
                        type="text"
                        placeholder="Repertorio o ejercicios"
                        value={mod.repertoire}
                        onChange={(e) =>
                          setPlanModules((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, repertoire: e.target.value } : m
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded"
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                >
                  Guardar plan de estudio
                </button>
              </form>

              <div className="lg:col-span-6 min-w-0 space-y-4">
                {studyPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="bg-white border border-epm-border rounded-xl p-5 space-y-2"
                  >
                    <p className="text-xs text-epm-muted">
                      {plan.instrument} · Nivel {plan.level} · {plan.ageRange}
                    </p>
                    <h3 className="text-base font-serif font-semibold">{plan.title}</h3>
                    <p className="text-xs text-epm-muted">{plan.description}</p>
                    <div className="pt-2 border-t border-epm-border space-y-1">
                      {plan.modules.map((m, idx) => (
                        <p key={idx} className="text-xs">
                          <span className="font-semibold">{idx + 1}. {m.title}</span> — {m.objective}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: Avisos y Preinscripciones */}
          {activeTab === 'avisos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handlePublishNotice}
                className="lg:col-span-5 min-w-0 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 h-fit"
              >
                <h2 className="text-lg font-serif font-semibold">Publicar aviso institucional</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Alcance por sede</label>
                    <select
                      value={noticeBranchId}
                      onChange={(e) => setNoticeBranchId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      <option value="all">Todas las sucursales</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Destinatarios</label>
                    <select
                      value={noticeTargetRole}
                      onChange={(e) =>
                        setNoticeTargetRole(e.target.value as 'all' | 'branch_admin' | 'partner' | 'student')
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    >
                      <option value="all">Todos</option>
                      <option value="branch_admin">Solo Administradores</option>
                      <option value="partner">Solo Socios</option>
                      <option value="student">Solo Alumnos</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Prioridad</label>
                  <select
                    value={noticePriority}
                    onChange={(e) => setNoticePriority(e.target.value as 'normal' | 'important')}
                    className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Importante</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Título del aviso</label>
                  <input
                    type="text"
                    required
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="Ej. Recital de cierre mensual"
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mensaje</label>
                  <textarea
                    rows={3}
                    required
                    value={noticeMessage}
                    onChange={(e) => setNoticeMessage(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                >
                  Enviar a campana de avisos
                </button>
              </form>

              <div className="lg:col-span-7 min-w-0 bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">
                    Preinscripciones de visitantes ({preEnrollments.length})
                  </h2>
                </div>
                {preEnrollments.length === 0 ? (
                  <div className="p-6 text-sm text-epm-muted">
                    Aún no hay solicitudes de preinscripción registradas.
                  </div>
                ) : (
                  <div className="divide-y divide-epm-border">
                    {preEnrollments.map((pe) => (
                      <div key={pe.id} className="p-4 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-epm-ink">
                            {pe.notes?.startsWith('[INSCRIPCIÓN ONLINE]') && (
                              <span className="text-epm-accent font-mono text-xs mr-1.5">
                                [INSCRIPCIÓN ONLINE]
                              </span>
                            )}
                            {pe.studentName} ({pe.studentAge} años)
                          </span>
                          <span className="font-mono text-epm-muted">{pe.id}</span>
                        </div>
                        <p className="text-epm-muted">
                          Tutor: {pe.guardianName} · Tel: {pe.phone} · {pe.email}
                        </p>
                        <p className="text-epm-ink">
                          {pe.branchName} · {pe.instrument} · Turno{' '}
                          {pe.preferredShift === 'morning' ? 'Matutino' : 'Vespertino'}
                        </p>
                        <div className="flex items-center justify-between pt-2">
                          <select
                            value={pe.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value as PreEnrollment['status'];
                              try {
                                if (nextStatus === 'enrolled') {
                                  const studentDocId = sanitizeId(`STU_${pe.id}`);
                                  const alreadyExists = usersList.some(
                                    (u) => u.uid === studentDocId
                                  );
                                  if (!alreadyExists) {
                                    const branchAdminUid =
                                      branches.find((b) => b.id === pe.branchId)?.adminUid ||
                                      pe.branchAdminUid ||
                                      '';
                                    const batch = writeBatch(db);
                                    batch.update(doc(db, 'pre_enrollments', pe.id), {
                                      status: 'enrolled',
                                      updatedAt: serverTimestamp(),
                                    });
                                    batch.set(doc(db, 'users', studentDocId), {
                                      uid: studentDocId,
                                      displayName: pe.studentName.trim().slice(0, 100),
                                      role: 'student',
                                      branchId: pe.branchId,
                                      branchName: pe.branchName,
                                      branchAdminUid,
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
                                    await batch.commit();
                                    setFeedback(
                                      `${pe.studentName} fue inscrito y activado en ${pe.branchName}.`
                                    );
                                    return;
                                  }
                                }
                                await updateDoc(doc(db, 'pre_enrollments', pe.id), {
                                  status: nextStatus,
                                  updatedAt: serverTimestamp(),
                                });
                              } catch (err) {
                                handleFirestoreError(
                                  err,
                                  OperationType.UPDATE,
                                  `pre_enrollments/${pe.id}`
                                );
                              }
                            }}
                            className="px-2.5 py-1 bg-epm-canvas border border-epm-border rounded text-xs"
                          >
                            <option value="pending">Pendiente</option>
                            <option value="contacted">Contactado</option>
                            <option value="enrolled">Inscrito</option>
                            <option value="archived">Archivado</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBranchId(pe.branchId);
                              setActiveTab('observacion');
                            }}
                            className="text-epm-accent font-medium hover:underline cursor-pointer"
                          >
                            Ver en sucursal
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: Fondo General EPM */}
          {activeTab === 'fondo' && (() => {
            const filterVals = {
              day: fundDay,
              week: fundWeek,
              month: fundMonth,
              year: fundYear,
              rangeStart: fundRangeStart,
              rangeEnd: fundRangeEnd,
            };

            const refMonthKey =
              fundPeriodMode === 'day' && /^\d{4}-\d{2}/.test(fundDay)
                ? fundDay.slice(0, 7)
                : fundPeriodMode === 'month' && /^\d{4}-\d{2}$/.test(fundMonth)
                ? fundMonth
                : fundPeriodMode === 'range' && /^\d{4}-\d{2}/.test(fundRangeStart)
                ? fundRangeStart.slice(0, 7)
                : fundPeriodMode === 'week' && /^\d{4}-W\d{2}$/.test(fundWeek)
                ? (() => {
                    const d = getMondayOfWeekKey(fundWeek);
                    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
                  })()
                : getCurrentMonthKey();
            const [refYearNum, refMonthNum] = refMonthKey.split('-').map(Number);
            const daysInMonth =
              refYearNum && refMonthNum ? new Date(refYearNum, refMonthNum, 0).getDate() : 30;
            const dailyOperatingCost = Math.round((800 / daysInMonth) * 100) / 100;

            const branchFundRows = branches.map((branch) => {
              const bIncomes = dailyIncome.filter(
                (inc) =>
                  inc.branchId === branch.id &&
                  matchesPeriodFilter(inc.date, fundPeriodMode, filterVals)
              );
              const tuitionIncome = bIncomes
                .filter((i) => i.category === 'tuition')
                .reduce((sum, i) => sum + Number(i.amount || 0), 0);
              const enrollmentIncome = bIncomes
                .filter((i) => i.category === 'enrollment')
                .reduce((sum, i) => sum + Number(i.amount || 0), 0);
              const otherIncome = bIncomes
                .filter((i) => i.category !== 'tuition' && i.category !== 'enrollment')
                .reduce((sum, i) => sum + Number(i.amount || 0), 0);
              const grossIncome = tuitionIncome + enrollmentIncome + otherIncome;
              const operatingCostsApplied = Boolean(branch.deductOperatingCosts);
              const operatingCostsMode: 'monthly' | 'daily' =
                branch.operatingCostsMode === 'daily' ? 'daily' : 'monthly';
              const operatingCostsAmount = operatingCostsApplied
                ? operatingCostsMode === 'daily'
                  ? dailyOperatingCost
                  : 800
                : 0;
              const partnerName = (branch.partnerName || '').trim();
              const hasPartner = partnerName.length > 0;
              const partnerTuitionShare = hasPartner ? tuitionIncome * 0.35 : 0;
              const partnerEnrollmentShare = hasPartner ? enrollmentIncome * 0.5 : 0;
              const partnerAmount = partnerTuitionShare + partnerEnrollmentShare;
              const generalAdminNet = grossIncome - operatingCostsAmount - partnerAmount;

              return {
                branch,
                tuitionIncome,
                enrollmentIncome,
                otherIncome,
                grossIncome,
                operatingCostsApplied,
                operatingCostsMode,
                operatingCostsAmount,
                partnerName,
                hasPartner,
                partnerTuitionShare,
                partnerEnrollmentShare,
                partnerAmount,
                generalAdminNet,
              };
            });

            const totals = branchFundRows.reduce(
              (acc, row) => ({
                grossIncome: acc.grossIncome + row.grossIncome,
                tuitionIncome: acc.tuitionIncome + row.tuitionIncome,
                enrollmentIncome: acc.enrollmentIncome + row.enrollmentIncome,
                otherIncome: acc.otherIncome + row.otherIncome,
                operatingCostsAmount: acc.operatingCostsAmount + row.operatingCostsAmount,
                partnerAmount: acc.partnerAmount + row.partnerAmount,
                generalAdminNet: acc.generalAdminNet + row.generalAdminNet,
              }),
              {
                grossIncome: 0,
                tuitionIncome: 0,
                enrollmentIncome: 0,
                otherIncome: 0,
                operatingCostsAmount: 0,
                partnerAmount: 0,
                generalAdminNet: 0,
              }
            );

            const selectedRow =
              fundChartBranchId === 'all'
                ? null
                : branchFundRows.find((r) => r.branch.id === fundChartBranchId) || null;

            const chartGross = selectedRow ? selectedRow.grossIncome : totals.grossIncome;
            const chartOp = selectedRow
              ? selectedRow.operatingCostsAmount
              : totals.operatingCostsAmount;
            const chartPartner = selectedRow ? selectedRow.partnerAmount : totals.partnerAmount;
            const chartAdminRaw = selectedRow
              ? selectedRow.generalAdminNet
              : totals.generalAdminNet;
            const chartAdminPos = Math.max(0, chartAdminRaw);
            const chartDenom =
              chartGross > 0 && chartAdminRaw >= 0
                ? chartGross
                : chartOp + chartPartner + chartAdminPos;

            const opPct = chartDenom > 0 ? (chartOp / chartDenom) * 100 : 0;
            const partnerPct = chartDenom > 0 ? (chartPartner / chartDenom) * 100 : 0;
            const adminPct = chartDenom > 0 ? (chartAdminPos / chartDenom) * 100 : 0;

            const radius = 56;
            const circumference = 2 * Math.PI * radius;
            const opLen = (opPct / 100) * circumference;
            const partnerLen = (partnerPct / 100) * circumference;
            const adminLen = (adminPct / 100) * circumference;

            return (
              <div className="space-y-6">
                {/* Period Filter Header */}
                <div className="bg-white border border-epm-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-serif font-semibold">
                      Fondo general EPM · Distribución y socios por sucursal
                    </h2>
                    <p className="text-xs text-epm-muted mt-0.5">
                      Controla los costos operativos ($800.00 USD mensuales o su equivalente diario por sucursal), participación de socios (35% colegiaturas · 50% matrículas) y fondo neto del Administrador General.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 max-w-full">
                    <div className="inline-flex flex-wrap rounded-lg border border-epm-border bg-epm-canvas p-0.5 max-w-full">
                      {(
                        [
                          { key: 'all', label: 'Todo' },
                          { key: 'day', label: 'Día' },
                          { key: 'week', label: 'Semana' },
                          { key: 'month', label: 'Mes' },
                          { key: 'year', label: 'Año' },
                          { key: 'range', label: 'Rango' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setFundPeriodMode(opt.key)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            fundPeriodMode === opt.key
                              ? 'bg-epm-accent text-white'
                              : 'text-epm-muted hover:text-epm-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {fundPeriodMode === 'day' && (
                      <input
                        type="date"
                        value={fundDay}
                        onChange={(e) => setFundDay(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    )}
                    {fundPeriodMode === 'week' && (
                      <input
                        type="week"
                        value={fundWeek}
                        onChange={(e) => setFundWeek(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    )}
                    {fundPeriodMode === 'month' && (
                      <input
                        type="month"
                        value={fundMonth}
                        onChange={(e) => setFundMonth(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    )}
                    {fundPeriodMode === 'year' && (
                      <input
                        type="number"
                        min={2020}
                        max={2040}
                        value={fundYear}
                        onChange={(e) => setFundYear(e.target.value)}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    )}
                    {fundPeriodMode === 'range' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="date"
                          value={fundRangeStart}
                          onChange={(e) => setFundRangeStart(e.target.value)}
                          aria-label="Fecha inicial"
                          className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                        <span className="text-xs text-epm-muted">a</span>
                        <input
                          type="date"
                          value={fundRangeEnd}
                          onChange={(e) => setFundRangeEnd(e.target.value)}
                          aria-label="Fecha final"
                          className="px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Two Columns */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* LEFT COLUMN: Distribution Percentage Chart + Branch Income & Controls */}
                  <div className="lg:col-span-6 min-w-0 space-y-6">
                    {/* Percentage Distribution Chart */}
                    <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-serif font-semibold">
                            Distribución porcentual del fondo
                          </h3>
                          <p className="text-xs text-epm-muted">
                            Costos operativos vs. Socio vs. Administrador General
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                          <select
                            value={fundChartBranchId}
                            onChange={(e) => setFundChartBranchId(e.target.value)}
                            className="flex-1 sm:flex-initial sm:w-auto max-w-full px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                          >
                            <option value="all">Consolidado todas las sucursales</option>
                            {branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              if (!showFundPdfPanel) {
                                setPdfBranchId(fundChartBranchId);
                                if (fundPeriodMode === 'day') {
                                  setPdfDateMode('single');
                                  setPdfSingleDate(fundDay);
                                } else if (fundPeriodMode === 'range') {
                                  setPdfDateMode('range');
                                  setPdfStartDate(fundRangeStart);
                                  setPdfEndDate(fundRangeEnd);
                                } else if (fundPeriodMode === 'month' && /^\d{4}-\d{2}$/.test(fundMonth)) {
                                  const [yy, mm] = fundMonth.split('-').map(Number);
                                  const lastD = new Date(yy, mm, 0).getDate();
                                  setPdfDateMode('range');
                                  setPdfStartDate(`${fundMonth}-01`);
                                  setPdfEndDate(`${fundMonth}-${String(lastD).padStart(2, '0')}`);
                                } else if (fundPeriodMode === 'week' && /^\d{4}-W\d{2}$/.test(fundWeek)) {
                                  const mon = getMondayOfWeekKey(fundWeek);
                                  const sun = new Date(mon);
                                  sun.setUTCDate(mon.getUTCDate() + 6);
                                  const fmtIso = (d: Date) =>
                                    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
                                  setPdfDateMode('range');
                                  setPdfStartDate(fmtIso(mon));
                                  setPdfEndDate(fmtIso(sun));
                                } else if (fundPeriodMode === 'year' && /^\d{4}$/.test(fundYear)) {
                                  setPdfDateMode('range');
                                  setPdfStartDate(`${fundYear}-01-01`);
                                  setPdfEndDate(`${fundYear}-12-31`);
                                } else {
                                  setPdfDateMode('range');
                                  setPdfStartDate(`${getCurrentMonthKey()}-01`);
                                  setPdfEndDate(getTodayDateStr());
                                }
                              }
                              setShowFundPdfPanel((v) => !v);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black transition-colors cursor-pointer shrink-0"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            Exportar PDF
                          </button>
                        </div>
                      </div>

                      {showFundPdfPanel && (
                        <div className="bg-epm-canvas border border-epm-border rounded-lg p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-epm-ink">
                              Exportar reporte PDF por sede y fecha
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowFundPdfPanel(false)}
                              className="text-xs text-epm-muted hover:text-epm-ink cursor-pointer"
                            >
                              Cerrar
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                Sede a exportar
                              </label>
                              <select
                                value={pdfBranchId}
                                onChange={(e) => setPdfBranchId(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                              >
                                <option value="all">Todas las sucursales (consolidado)</option>
                                {branches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                Tipo de período
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPdfDateMode('single')}
                                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                                    pdfDateMode === 'single'
                                      ? 'bg-epm-accent text-white border-epm-accent'
                                      : 'bg-white text-epm-ink border-epm-border'
                                  }`}
                                >
                                  Fecha única
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPdfDateMode('range')}
                                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                                    pdfDateMode === 'range'
                                      ? 'bg-epm-accent text-white border-epm-accent'
                                      : 'bg-white text-epm-ink border-epm-border'
                                  }`}
                                >
                                  Rango de fechas
                                </button>
                              </div>
                            </div>
                          </div>

                          {pdfDateMode === 'single' ? (
                            <div>
                              <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                Fecha del reporte
                              </label>
                              <input
                                type="date"
                                value={pdfSingleDate}
                                onChange={(e) => setPdfSingleDate(e.target.value)}
                                className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-mono bg-white border border-epm-border rounded-lg"
                              />
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                  Desde
                                </label>
                                <input
                                  type="date"
                                  value={pdfStartDate}
                                  onChange={(e) => setPdfStartDate(e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-epm-border rounded-lg"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-epm-muted mb-1">
                                  Hasta
                                </label>
                                <input
                                  type="date"
                                  value={pdfEndDate}
                                  onChange={(e) => setPdfEndDate(e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-epm-border rounded-lg"
                                />
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const fileName = exportFundDistributionPdf({
                                    branches,
                                    dailyIncome,
                                    branchId: pdfBranchId,
                                    dateMode: pdfDateMode,
                                    singleDate: pdfSingleDate,
                                    startDate: pdfStartDate,
                                    endDate: pdfEndDate,
                                  });
                                  setFeedback(`PDF descargado: ${fileName}`);
                                  setErrorMsg(null);
                                } catch (err) {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? `Error al generar PDF: ${err.message}`
                                      : 'No se pudo generar el archivo PDF.'
                                  );
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover transition-colors cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              Descargar PDF
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row items-center gap-6">
                        {/* SVG Donut Chart */}
                        <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                          <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                            <circle
                              cx="70"
                              cy="70"
                              r={radius}
                              fill="transparent"
                              stroke="var(--epm-border)"
                              strokeWidth="18"
                            />
                            {chartDenom > 0 && opLen > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r={radius}
                                fill="transparent"
                                stroke="#334155"
                                strokeWidth="18"
                                strokeDasharray={`${opLen} ${circumference}`}
                                strokeDashoffset={0}
                              />
                            )}
                            {chartDenom > 0 && partnerLen > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r={radius}
                                fill="transparent"
                                stroke="#B45309"
                                strokeWidth="18"
                                strokeDasharray={`${partnerLen} ${circumference}`}
                                strokeDashoffset={-opLen}
                              />
                            )}
                            {chartDenom > 0 && adminLen > 0 && (
                              <circle
                                cx="70"
                                cy="70"
                                r={radius}
                                fill="transparent"
                                stroke="var(--epm-accent)"
                                strokeWidth="18"
                                strokeDasharray={`${adminLen} ${circumference}`}
                                strokeDashoffset={-(opLen + partnerLen)}
                              />
                            )}
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                            <span className="text-[10px] uppercase tracking-wider text-epm-muted">
                              Ingreso bruto
                            </span>
                            <span className="text-sm font-serif font-semibold tabular-nums text-epm-ink">
                              {formatCurrencyUSD(chartGross)}
                            </span>
                          </div>
                        </div>

                        {/* Legend & Exact Percentages */}
                        <div className="flex-1 w-full space-y-3">
                          <div className="border border-epm-border bg-epm-canvas rounded-lg p-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-2 font-medium text-epm-ink">
                                <span className="w-2.5 h-2.5 rounded-sm bg-[#334155] shrink-0" />
                                Costos operativos de la sucursal
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-[#334155]">
                                {opPct.toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-[11px] font-mono tabular-nums text-epm-muted mt-1">
                              {formatCurrencyUSD(chartOp)}
                            </p>
                          </div>

                          <div className="border border-epm-border bg-epm-canvas rounded-lg p-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-2 font-medium text-epm-ink">
                                <span className="w-2.5 h-2.5 rounded-sm bg-[#B45309] shrink-0" />
                                Socio (35% coleg. · 50% mat.)
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-[#B45309]">
                                {partnerPct.toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-[11px] font-mono tabular-nums text-epm-muted mt-1">
                              {formatCurrencyUSD(chartPartner)}
                            </p>
                          </div>

                          <div className="border border-epm-accent/30 bg-epm-accent/5 rounded-lg p-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-2 font-semibold text-epm-ink">
                                <span className="w-2.5 h-2.5 rounded-sm bg-epm-accent shrink-0" />
                                Administrador General EPM
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-epm-accent">
                                {adminPct.toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-[11px] font-mono tabular-nums font-semibold text-epm-accent mt-1">
                              {formatCurrencyUSD(chartAdminRaw)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Stacked Proportional Bar */}
                      <div className="space-y-1.5">
                        <div className="h-3 w-full rounded-full overflow-hidden bg-epm-surface-alt flex">
                          {opPct > 0 && (
                            <div
                              style={{ width: `${opPct}%` }}
                              className="bg-[#334155] h-full transition-all"
                              title={`Costos operativos: ${opPct.toFixed(1)}%`}
                            />
                          )}
                          {partnerPct > 0 && (
                            <div
                              style={{ width: `${partnerPct}%` }}
                              className="bg-[#B45309] h-full transition-all"
                              title={`Socio: ${partnerPct.toFixed(1)}%`}
                            />
                          )}
                          {adminPct > 0 && (
                            <div
                              style={{ width: `${adminPct}%` }}
                              className="bg-epm-accent h-full transition-all"
                              title={`Administrador General: ${adminPct.toFixed(1)}%`}
                            />
                          )}
                        </div>
                        {chartAdminRaw < 0 && (
                          <p className="text-[11px] text-epm-accent">
                            Nota: Los costos operativos aplicados ({formatCurrencyUSD(chartOp)}) superan el ingreso actual disponible en este período ({formatCurrencyUSD(chartAdminRaw)}).
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Branch Incomes + $800 Operating Cost Toggle + Partner Setup */}
                    <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                      <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                        <h3 className="text-base font-serif font-semibold">
                          Ingresos por sucursal, costos operativos y socio
                        </h3>
                        <p className="text-xs text-epm-muted mt-0.5">
                          Activa la deducción de costos operativos (mensual $800.00 USD o equivalente diario) y asigna el socio de cada sede.
                        </p>
                      </div>

                      {branchFundRows.length === 0 ? (
                        <div className="p-4 sm:p-6 text-sm text-epm-muted">
                          No hay sucursales registradas todavía.
                        </div>
                      ) : (
                        <div className="divide-y divide-epm-border">
                          {branchFundRows.map((row) => {
                            const draftVal =
                              partnerDrafts[row.branch.id] !== undefined
                                ? partnerDrafts[row.branch.id]
                                : row.branch.partnerName || '';

                            return (
                              <div key={row.branch.id} className="p-4 sm:p-5 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-semibold text-epm-ink">
                                      {row.branch.name}
                                    </p>
                                    <p className="text-[11px] font-mono text-epm-muted">
                                      EPM-{row.branch.codePrefix}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-[11px] text-epm-muted">Ingresos brutos</p>
                                    <p className="text-base font-serif font-semibold tabular-nums">
                                      {formatCurrencyUSD(row.grossIncome)}
                                    </p>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                                  <div className="bg-epm-canvas border border-epm-border rounded-lg p-2.5">
                                    <p className="text-[10px] text-epm-muted">Colegiaturas</p>
                                    <p className="font-mono font-semibold tabular-nums mt-0.5">
                                      {formatCurrencyUSD(row.tuitionIncome)}
                                    </p>
                                  </div>
                                  <div className="bg-epm-canvas border border-epm-border rounded-lg p-2.5">
                                    <p className="text-[10px] text-epm-muted">Matrículas</p>
                                    <p className="font-mono font-semibold tabular-nums mt-0.5">
                                      {formatCurrencyUSD(row.enrollmentIncome)}
                                    </p>
                                  </div>
                                  <div className="bg-epm-canvas border border-epm-border rounded-lg p-2.5">
                                    <p className="text-[10px] text-epm-muted">Materiales / Otros</p>
                                    <p className="font-mono font-semibold tabular-nums mt-0.5">
                                      {formatCurrencyUSD(row.otherIncome)}
                                    </p>
                                  </div>
                                </div>

                                {/* Operating Cost Toggle ($800 monthly or daily equivalent) */}
                                <div className="bg-epm-canvas border border-epm-border rounded-lg px-3.5 py-2.5 space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <label className="inline-flex items-center gap-2.5 text-xs font-medium text-epm-ink cursor-pointer">
                                      <input
                                        type="checkbox"
                                        disabled={busy}
                                        checked={row.operatingCostsApplied}
                                        onChange={() => void handleToggleOperatingCosts(row.branch)}
                                        className="w-4 h-4 accent-epm-accent rounded cursor-pointer"
                                      />
                                      <span>Restar costos operativos ($800.00 USD/mes)</span>
                                    </label>
                                    <span className="text-xs font-mono tabular-nums font-semibold text-[#334155]">
                                      {row.operatingCostsApplied
                                        ? `-${formatCurrencyUSD(row.operatingCostsAmount)}`
                                        : '$0.00 USD'}
                                    </span>
                                  </div>
                                  {row.operatingCostsApplied && (
                                    <div className="pt-2 border-t border-epm-border space-y-1.5">
                                      <p className="text-[11px] text-epm-muted">
                                        Elige cómo restar el costo operativo de esta sucursal:
                                      </p>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void handleChangeOperatingCostsMode(row.branch, 'monthly')
                                          }
                                          className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                            row.operatingCostsMode === 'monthly'
                                              ? 'bg-epm-ink text-white border-epm-ink'
                                              : 'bg-white text-epm-ink border-epm-border hover:border-epm-accent'
                                          }`}
                                        >
                                          <span className="block text-xs font-semibold">
                                            Todo el mes
                                          </span>
                                          <span
                                            className={`block text-[11px] font-mono tabular-nums ${
                                              row.operatingCostsMode === 'monthly'
                                                ? 'text-white/80'
                                                : 'text-epm-muted'
                                            }`}
                                          >
                                            -$800.00 USD
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void handleChangeOperatingCostsMode(row.branch, 'daily')
                                          }
                                          className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                            row.operatingCostsMode === 'daily'
                                              ? 'bg-epm-accent text-white border-epm-accent'
                                              : 'bg-white text-epm-ink border-epm-border hover:border-epm-accent'
                                          }`}
                                        >
                                          <span className="block text-xs font-semibold">
                                            Solo equivalente diario
                                          </span>
                                          <span
                                            className={`block text-[11px] font-mono tabular-nums ${
                                              row.operatingCostsMode === 'daily'
                                                ? 'text-white/85'
                                                : 'text-epm-muted'
                                            }`}
                                          >
                                            -{formatCurrencyUSD(dailyOperatingCost)} (÷ {daysInMonth} días)
                                          </span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Partner Input per Branch */}
                                <div className="space-y-2">
                                  <label className="block text-xs font-medium text-epm-ink">
                                    Socio de la sucursal (35% colegiaturas · 50% matrículas)
                                  </label>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      value={draftVal}
                                      onChange={(e) =>
                                        setPartnerDrafts((prev) => ({
                                          ...prev,
                                          [row.branch.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Nombre del socio de esta sucursal"
                                      className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleSaveBranchPartner(row.branch, draftVal)}
                                      className="px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                                    >
                                      Guardar socio
                                    </button>
                                    {row.hasPartner && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleSaveBranchPartner(row.branch, '')}
                                        className="px-2.5 py-1.5 text-xs text-epm-accent border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                                      >
                                        Quitar
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-epm-muted">
                                    <span>
                                      {row.hasPartner
                                        ? `Socio: ${row.partnerName} · 35% col (${formatCurrencyUSD(
                                            row.partnerTuitionShare
                                          )}) + 50% mat (${formatCurrencyUSD(
                                            row.partnerEnrollmentShare
                                          )})`
                                        : 'Sin socio asignado (agrega un nombre para calcular 35% colegiaturas y 50% matrículas)'}
                                    </span>
                                    <span className="font-mono font-semibold text-[#B45309] tabular-nums">
                                      Socio: {formatCurrencyUSD(row.partnerAmount)}
                                    </span>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-epm-border flex items-center justify-between text-xs">
                                  <span className="font-medium text-epm-muted">
                                    Neto Administrador General (esta sede):
                                  </span>
                                  <span
                                    className={`font-mono font-semibold tabular-nums ${
                                      row.generalAdminNet < 0 ? 'text-red-700' : 'text-epm-accent'
                                    }`}
                                  >
                                    {formatCurrencyUSD(row.generalAdminNet)}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Consolidated Fondo General EPM & Partner Ledger */}
                  <div className="lg:col-span-6 min-w-0 space-y-6">
                    {/* Summary KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 min-w-0">
                        <p className="text-xs text-epm-muted">Ingresos brutos del período</p>
                        <p className="text-xl sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                          {formatCurrencyUSD(totals.grossIncome)}
                        </p>
                      </div>
                      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 min-w-0">
                        <p className="text-xs text-epm-muted">Costos operativos aplicados</p>
                        <p className="text-xl sm:text-2xl font-serif font-semibold tabular-nums text-[#334155] mt-1 break-words">
                          {formatCurrencyUSD(totals.operatingCostsAmount)}
                        </p>
                      </div>
                      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 min-w-0">
                        <p className="text-xs text-epm-muted">Total participación socios</p>
                        <p className="text-xl sm:text-2xl font-serif font-semibold tabular-nums text-[#B45309] mt-1 break-words">
                          {formatCurrencyUSD(totals.partnerAmount)}
                        </p>
                      </div>
                      <div className="bg-epm-accent text-white rounded-xl p-4 sm:p-5 min-w-0">
                        <p className="text-xs text-white/80">Fondo neto Administrador General EPM</p>
                        <p className="text-xl sm:text-2xl font-serif font-semibold tabular-nums mt-1 break-words">
                          {formatCurrencyUSD(totals.generalAdminNet)}
                        </p>
                      </div>
                    </div>

                    {/* Consolidated Ledger by Branch */}
                    <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                      <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                        <h3 className="text-base font-serif font-semibold">
                          Liquidación consolidada por sucursal
                        </h3>
                      </div>
                      {branchFundRows.length === 0 ? (
                        <div className="p-6 text-sm text-epm-muted">
                          Sin sucursales para calcular el fondo general.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                                <th className="py-3 px-4">Sucursal</th>
                                <th className="py-3 px-4 text-right">Bruto</th>
                                <th className="py-3 px-4 text-right">Costos Op.</th>
                                <th className="py-3 px-4 text-right">Socio</th>
                                <th className="py-3 px-4 text-right">Admin General</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-epm-border">
                              {branchFundRows.map((row) => (
                                <tr key={row.branch.id} className="hover:bg-epm-canvas/70">
                                  <td className="py-3 px-4">
                                    <p className="font-semibold text-epm-ink">{row.branch.name}</p>
                                    <p className="text-[11px] text-epm-muted">
                                      {row.hasPartner ? `Socio: ${row.partnerName}` : 'Sin socio'}
                                    </p>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                                    {formatCurrencyUSD(row.grossIncome)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                                    {row.operatingCostsApplied ? (
                                      <>
                                        <span>-{formatCurrencyUSD(row.operatingCostsAmount)}</span>
                                        <span className="block text-[10px] font-sans text-epm-muted">
                                          {row.operatingCostsMode === 'daily'
                                            ? `Diario (÷${daysInMonth}d)`
                                            : 'Todo el mes'}
                                        </span>
                                      </>
                                    ) : (
                                      '$0.00 USD'
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B45309]">
                                    {formatCurrencyUSD(row.partnerAmount)}
                                  </td>
                                  <td
                                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                                      row.generalAdminNet < 0 ? 'text-red-700' : 'text-epm-accent'
                                    }`}
                                  >
                                    {formatCurrencyUSD(row.generalAdminNet)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="bg-epm-canvas border-t border-epm-border font-semibold">
                                <td className="py-3 px-4">Totales</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums">
                                  {formatCurrencyUSD(totals.grossIncome)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                                  -{formatCurrencyUSD(totals.operatingCostsAmount)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B45309]">
                                  {formatCurrencyUSD(totals.partnerAmount)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-epm-accent">
                                  {formatCurrencyUSD(totals.generalAdminNet)}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Partner Share Detail */}
                    <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                      <div className="px-4 sm:px-6 py-4 border-b border-epm-border">
                        <h3 className="text-base font-serif font-semibold">
                          Participación de socios (35% colegiaturas · 50% matrículas)
                        </h3>
                      </div>
                      {branchFundRows.filter((r) => r.hasPartner).length === 0 ? (
                        <div className="p-4 sm:p-6 text-sm text-epm-muted">
                          Aún no has asignado socios a ninguna sucursal en la columna izquierda.
                        </div>
                      ) : (
                        <div className="divide-y divide-epm-border">
                          {branchFundRows
                            .filter((r) => r.hasPartner)
                            .map((row) => (
                              <div
                                key={row.branch.id}
                                className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                              >
                                <div>
                                  <p className="text-sm font-semibold text-epm-ink">
                                    {row.partnerName}
                                  </p>
                                  <p className="text-epm-muted">
                                    {row.branch.name} · 35% de{' '}
                                    {formatCurrencyUSD(row.tuitionIncome)} (
                                    {formatCurrencyUSD(row.partnerTuitionShare)}) + 50% de{' '}
                                    {formatCurrencyUSD(row.enrollmentIncome)} (
                                    {formatCurrencyUSD(row.partnerEnrollmentShare)})
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className="text-[11px] text-epm-muted">Total socio</p>
                                  <p className="text-base font-serif font-semibold tabular-nums text-[#B45309]">
                                    {formatCurrencyUSD(row.partnerAmount)}
                                  </p>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 8: Editar Web */}
          {activeTab === 'editar_web' && (
            <form onSubmit={handleSaveSiteConfig} className="space-y-6">
              {/* Top Action Bar */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-serif font-semibold">
                    Editor de la Página Web Inicial (pública)
                  </h2>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Personaliza todos los textos, logo, galería de instalaciones, oferta académica y formulario visibles antes de iniciar sesión.{' '}
                    <span className="font-medium text-epm-ink">
                      Estado: {hasCustomWebConfig ? 'Configuración personalizada publicada' : 'Textos originales institucionales'}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {confirmResetWeb ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResetSiteConfig()}
                        className="px-3 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                      >
                        Confirmar restauración
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmResetWeb(false)}
                        className="px-3 py-2 text-xs border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmResetWeb(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-epm-border bg-epm-canvas text-epm-ink rounded-lg hover:bg-white cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar originales
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {busy ? 'Guardando...' : 'Guardar cambios en la Web'}
                  </button>
                </div>
              </div>

              {/* Section 0: Paleta de Colores y Festividades de El Salvador */}
              <HolidayThemePanel
                activeThemeId={webForm.holidayTheme || 'default'}
                busy={busy}
                onApplyTheme={handleApplyHolidayTheme}
              />

              {/* Section 1: Header & Brand */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
                <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                  1. Encabezado, Marca y Menú Superior
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Nombre de la institución</label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={webForm.brandName}
                      onChange={(e) => setWebForm((p) => ({ ...p, brandName: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Texto del botón de acceso</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={webForm.loginButtonText}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, loginButtonText: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>

                {/* Logo preview + upload */}
                <div className="flex flex-wrap items-center gap-4 bg-epm-canvas border border-epm-border rounded-xl p-4">
                  <img
                    src={webForm.logoUrl || DEFAULT_SITE_CONFIG.logoUrl}
                    alt="Vista previa logo"
                    className="w-14 h-14 object-contain bg-white border border-epm-border rounded-lg p-1.5 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-2">
                    <label className="block text-xs font-medium">
                      Logo institucional (URL o subir archivo)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={145000}
                        value={webForm.logoUrl}
                        onChange={(e) => setWebForm((p) => ({ ...p, logoUrl: e.target.value }))}
                        placeholder="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
                        className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        Subir logo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadSiteLogo(f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setWebForm((p) => ({ ...p, logoUrl: DEFAULT_SITE_CONFIG.logoUrl }))
                        }
                        className="px-2.5 py-1.5 text-xs border border-epm-border bg-white rounded-lg hover:bg-epm-canvas cursor-pointer"
                      >
                        Logo original
                      </button>
                    </div>
                  </div>
                </div>

                {/* Top Menu Labels */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Enlace 1 (Oferta)</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={webForm.navOfferLabel}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, navOfferLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Enlace 2 (Galería)</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={webForm.navFacilitiesLabel}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, navFacilitiesLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Enlace 3 (Sucursales)</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={webForm.navBranchesLabel}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, navBranchesLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Enlace 4 (Preinscripción)</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={webForm.navPreEnrollLabel}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, navPreEnrollLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Hero & Metrics */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
                <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                  2. Portada Principal (Inicio) y Métricas Destacadas
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Etiqueta superior (subtítulo corto)</label>
                    <input
                      type="text"
                      maxLength={140}
                      value={webForm.heroEyebrow}
                      onChange={(e) => setWebForm((p) => ({ ...p, heroEyebrow: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Título principal de portada</label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={webForm.heroTitle}
                      onChange={(e) => setWebForm((p) => ({ ...p, heroTitle: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Descripción de bienvenida</label>
                    <textarea
                      rows={3}
                      maxLength={600}
                      value={webForm.heroSubtitle}
                      onChange={(e) => setWebForm((p) => ({ ...p, heroSubtitle: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Botón primario (Preinscripción)</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={webForm.heroPrimaryCta}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, heroPrimaryCta: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Botón secundario (Oferta)</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={webForm.heroSecondaryCta}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, heroSecondaryCta: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium mb-2">3 Bloques de Métricas en Portada</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className="bg-epm-canvas border border-epm-border rounded-lg p-3 space-y-2"
                      >
                        <input
                          type="text"
                          required
                          maxLength={24}
                          value={webForm.heroStats[idx]?.value || ''}
                          onChange={(e) =>
                            setWebForm((p) => {
                              const nextStats = [...p.heroStats];
                              nextStats[idx] = {
                                value: e.target.value,
                                label: nextStats[idx]?.label || '',
                              };
                              return { ...p, heroStats: nextStats };
                            })
                          }
                          placeholder="Dato (ej. 2, 30 min, L-V)"
                          className="w-full px-2.5 py-1.5 text-sm font-serif font-semibold bg-white border border-epm-border rounded"
                        />
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={webForm.heroStats[idx]?.label || ''}
                          onChange={(e) =>
                            setWebForm((p) => {
                              const nextStats = [...p.heroStats];
                              nextStats[idx] = {
                                value: nextStats[idx]?.value || '',
                                label: e.target.value,
                              };
                              return { ...p, heroStats: nextStats };
                            })
                          }
                          placeholder="Descripción corta"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 3: Slideshow / Instalaciones */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-epm-border pb-3">
                  <div>
                    <h3 className="text-base font-serif font-semibold">
                      3. Carrusel de Instalaciones y Fotografías ({webForm.slides.length}/8)
                    </h3>
                    <p className="text-xs text-epm-muted">
                      Edita las fotografías, títulos y descripciones que rotan en la portada inicial.
                    </p>
                  </div>
                  {webForm.slides.length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWebForm((p) => ({
                          ...p,
                          slides: [
                            ...p.slides,
                            {
                              id: `slide_${Date.now()}`,
                              title: 'Nueva aula o actividad',
                              location: 'Sede EPM',
                              caption: 'Descripción de la fotografía institucional.',
                              imageUrl: DEFAULT_SITE_CONFIG.slides[0].imageUrl,
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar fotografía
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {webForm.slides.map((slide, idx) => (
                    <div
                      key={slide.id || idx}
                      className="border border-epm-border bg-epm-canvas rounded-xl p-4 flex flex-col md:flex-row gap-4 items-start"
                    >
                      <div className="w-full md:w-48 shrink-0 space-y-2">
                        <img
                          src={slide.imageUrl || DEFAULT_SITE_CONFIG.slides[0].imageUrl}
                          alt={slide.title}
                          className="w-full aspect-[16/10] object-cover rounded-lg border border-epm-border bg-white"
                          referrerPolicy="no-referrer"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-white border border-epm-border rounded-lg hover:bg-epm-surface-soft cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5 text-epm-accent shrink-0" />
                            <span>Subir foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadSlideImage(idx, f);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setSlideCropDraft({
                                index: idx,
                                imageSrc: slide.imageUrl || DEFAULT_SITE_CONFIG.slides[0].imageUrl,
                                title: slide.title || `Fotografía ${idx + 1}`,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-white border border-epm-border rounded-lg hover:bg-epm-surface-soft cursor-pointer"
                            title="Ajustar encuadre en el cuadro"
                          >
                            <Crop className="w-3.5 h-3.5 text-epm-ink shrink-0" />
                            <span>Ajustar</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 w-full space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium mb-0.5">
                              Título de la diapositiva
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={100}
                              value={slide.title}
                              onChange={(e) =>
                                setWebForm((p) => ({
                                  ...p,
                                  slides: p.slides.map((item, i) =>
                                    i === idx ? { ...item, title: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-0.5">
                              Ubicación / etiqueta
                            </label>
                            <input
                              type="text"
                              maxLength={80}
                              value={slide.location}
                              onChange={(e) =>
                                setWebForm((p) => ({
                                  ...p,
                                  slides: p.slides.map((item, i) =>
                                    i === idx ? { ...item, location: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-0.5">
                            Descripción breve
                          </label>
                          <input
                            type="text"
                            maxLength={260}
                            value={slide.caption}
                            onChange={(e) =>
                              setWebForm((p) => ({
                                ...p,
                                slides: p.slides.map((item, i) =>
                                  i === idx ? { ...item, caption: e.target.value } : item
                                ),
                              }))
                            }
                            className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={140000}
                            value={slide.imageUrl}
                            onChange={(e) =>
                              setWebForm((p) => ({
                                ...p,
                                slides: p.slides.map((item, i) =>
                                  i === idx ? { ...item, imageUrl: e.target.value } : item
                                ),
                              }))
                            }
                            placeholder="Ruta o URL de la imagen"
                            className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 text-[11px] font-mono bg-white border border-epm-border rounded-lg"
                          />
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setWebForm((p) => {
                                const next = [...p.slides];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                return { ...p, slides: next };
                              })
                            }
                            className="p-1.5 bg-white border border-epm-border rounded-lg disabled:opacity-40 cursor-pointer"
                            title="Subir orden"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === webForm.slides.length - 1}
                            onClick={() =>
                              setWebForm((p) => {
                                const next = [...p.slides];
                                [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                return { ...p, slides: next };
                              })
                            }
                            className="p-1.5 bg-white border border-epm-border rounded-lg disabled:opacity-40 cursor-pointer"
                            title="Bajar orden"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {webForm.slides.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setWebForm((p) => ({
                                  ...p,
                                  slides: p.slides.filter((_, i) => i !== idx),
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-epm-accent bg-white border border-epm-border rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Quitar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 4: Oferta Académica y Tarjetas de Programas */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-epm-border pb-3">
                  <div>
                    <h3 className="text-base font-serif font-semibold">
                      4. Sección Oferta Académica y Programas ({editableAcademicOffers.length}/12)
                    </h3>
                    <p className="text-xs text-epm-muted">
                      Edita el encabezado, las tarjetas de instrumentos/programas y los módulos de su plan de estudios visibles al visitante.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeStudyPlansAsOffers.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWebForm((p) => ({
                            ...p,
                            academicOffers: activeStudyPlansAsOffers,
                          }))
                        }
                        className="px-3 py-1.5 text-xs border border-epm-border bg-epm-canvas rounded-lg hover:bg-white cursor-pointer"
                      >
                        Sincronizar con Planes de estudio
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setWebForm((p) => ({
                          ...p,
                          academicOffers: DEFAULT_ACADEMIC_OFFERS,
                        }))
                      }
                      className="px-3 py-1.5 text-xs border border-epm-border bg-epm-canvas rounded-lg hover:bg-white cursor-pointer"
                    >
                      Restaurar 4 tarjetas base
                    </button>
                    {editableAcademicOffers.length < 12 && (
                      <button
                        type="button"
                        onClick={() => {
                          const newIdx = editableAcademicOffers.length;
                          updateWebOffers((prev) => [
                            ...prev,
                            {
                              id: `offer_${Date.now()}`,
                              instrument: 'Piano',
                              title: 'Nuevo Programa Musical',
                              level: 'Básico',
                              ageRange: '6 a 12 años',
                              description: 'Descripción general del programa y objetivos formativos.',
                              modules: [
                                {
                                  title: 'Módulo inicial',
                                  objective: 'Fundamentos técnicos y lectura musical.',
                                  repertoire: 'Repertorio formativo',
                                },
                              ],
                            },
                          ]);
                          setExpandedOfferEditorIdx(newIdx);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar programa
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={webForm.offerEyebrow}
                      onChange={(e) => setWebForm((p) => ({ ...p, offerEyebrow: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Título de sección</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={webForm.offerTitle}
                      onChange={(e) => setWebForm((p) => ({ ...p, offerTitle: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Descripción general</label>
                    <input
                      type="text"
                      maxLength={400}
                      value={webForm.offerDescription}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, offerDescription: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>

                <datalist id="epm-instruments-datalist">
                  {INSTRUMENTS_LIST.map((inst) => (
                    <option key={inst} value={inst} />
                  ))}
                </datalist>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-epm-border">
                  {editableAcademicOffers.map((offer, idx) => {
                    const modulesExpanded = expandedOfferEditorIdx === idx;
                    return (
                      <div
                        key={offer.id || idx}
                        className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3 min-w-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-epm-border">
                          <span className="text-xs font-semibold text-epm-ink">
                            Tarjeta {idx + 1} · {offer.instrument || 'Programa'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateWebOffers((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                })
                              }
                              className="p-1 bg-white border border-epm-border rounded disabled:opacity-40 cursor-pointer"
                              title="Subir orden"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === editableAcademicOffers.length - 1}
                              onClick={() =>
                                updateWebOffers((prev) => {
                                  const next = [...prev];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return next;
                                })
                              }
                              className="p-1 bg-white border border-epm-border rounded disabled:opacity-40 cursor-pointer"
                              title="Bajar orden"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {editableAcademicOffers.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateWebOffers((prev) => prev.filter((_, i) => i !== idx));
                                  if (expandedOfferEditorIdx === idx) {
                                    setExpandedOfferEditorIdx(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-epm-accent bg-white border border-epm-border rounded hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Quitar
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium mb-0.5">
                              Instrumento / Área
                            </label>
                            <input
                              type="text"
                              required
                              list="epm-instruments-datalist"
                              maxLength={80}
                              value={offer.instrument}
                              onChange={(e) =>
                                updateWebOffers((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, instrument: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-0.5">Nivel</label>
                            <select
                              value={offer.level}
                              onChange={(e) =>
                                updateWebOffers((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          level: e.target.value as AcademicOfferItem['level'],
                                        }
                                      : item
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                            >
                              <option value="Iniciación">Iniciación</option>
                              <option value="Básico">Básico</option>
                              <option value="Intermedio">Intermedio</option>
                              <option value="Avanzado">Avanzado</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-0.5">Edades</label>
                            <input
                              type="text"
                              required
                              maxLength={40}
                              value={offer.ageRange}
                              onChange={(e) =>
                                updateWebOffers((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, ageRange: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Ej. 6 a 12 años"
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-0.5">
                            Título del programa
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={offer.title}
                            onChange={(e) =>
                              updateWebOffers((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, title: e.target.value } : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-epm-border rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium mb-0.5">
                            Descripción de la tarjeta
                          </label>
                          <textarea
                            rows={2}
                            maxLength={600}
                            value={offer.description}
                            onChange={(e) =>
                              updateWebOffers((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, description: e.target.value } : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                          />
                        </div>

                        <div className="pt-2 border-t border-epm-border flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedOfferEditorIdx(modulesExpanded ? null : idx)
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-epm-accent hover:underline cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            {modulesExpanded
                              ? `Ocultar módulos (${offer.modules.length})`
                              : `Editar módulos de "Ver plan de estudios" (${offer.modules.length})`}
                          </button>
                          <span className="text-[11px] text-epm-muted">
                            Preinscribirse en {offer.instrument || '...'}
                          </span>
                        </div>

                        {modulesExpanded && (
                          <div className="pt-2 space-y-2 border-t border-epm-border">
                            {offer.modules.map((mod, mIdx) => (
                              <div
                                key={mIdx}
                                className="bg-white border border-epm-border rounded-lg p-2.5 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-mono text-epm-muted">
                                    Módulo {mIdx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateWebOffers((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? {
                                                ...item,
                                                modules: item.modules.filter((_, mi) => mi !== mIdx),
                                              }
                                            : item
                                        )
                                      )
                                    }
                                    className="text-red-700 hover:text-red-900 cursor-pointer"
                                    title="Eliminar módulo"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={mod.title}
                                  onChange={(e) =>
                                    updateWebOffers((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              modules: item.modules.map((m, mi) =>
                                                mi === mIdx ? { ...m, title: e.target.value } : m
                                              ),
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  placeholder="Título del módulo"
                                  className="w-full px-2 py-1 text-xs bg-epm-canvas border border-epm-border rounded"
                                />
                                <input
                                  type="text"
                                  maxLength={250}
                                  value={mod.objective}
                                  onChange={(e) =>
                                    updateWebOffers((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              modules: item.modules.map((m, mi) =>
                                                mi === mIdx
                                                  ? { ...m, objective: e.target.value }
                                                  : m
                                              ),
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  placeholder="Objetivo pedagógico"
                                  className="w-full px-2 py-1 text-xs bg-epm-canvas border border-epm-border rounded"
                                />
                                <input
                                  type="text"
                                  maxLength={150}
                                  value={mod.repertoire}
                                  onChange={(e) =>
                                    updateWebOffers((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              modules: item.modules.map((m, mi) =>
                                                mi === mIdx
                                                  ? { ...m, repertoire: e.target.value }
                                                  : m
                                              ),
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  placeholder="Repertorio"
                                  className="w-full px-2 py-1 text-xs bg-epm-canvas border border-epm-border rounded"
                                />
                              </div>
                            ))}
                            {offer.modules.length < 20 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateWebOffers((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            modules: [
                                              ...item.modules,
                                              { title: '', objective: '', repertoire: '' },
                                            ],
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-epm-accent hover:underline cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Agregar módulo
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sections 5, 6, 7 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Sucursales y Horarios */}
                <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-epm-border pb-3">
                    <h3 className="text-base font-serif font-semibold">
                      5. Sección Sucursales y Horarios
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('sucursales')}
                      className="text-xs text-epm-accent font-medium hover:underline cursor-pointer"
                    >
                      Editar sedes en Sucursales →
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={webForm.branchesEyebrow}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, branchesEyebrow: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Título de sección</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={webForm.branchesTitle}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, branchesTitle: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Descripción general</label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={webForm.branchesDescription}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, branchesDescription: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Horario mostrado en tarjetas de sucursal
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={webForm.branchScheduleLabel}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, branchScheduleLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>

                {/* Preinscripción */}
                <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 min-w-0">
                  <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                    6. Sección Preinscripción
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={webForm.preEnrollEyebrow}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, preEnrollEyebrow: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Texto del botón</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={webForm.preEnrollButtonText}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, preEnrollButtonText: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Título del formulario</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={webForm.preEnrollTitle}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, preEnrollTitle: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Instrucciones al visitante</label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={webForm.preEnrollDescription}
                      onChange={(e) =>
                        setWebForm((p) => ({ ...p, preEnrollDescription: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Etiqueta Turno Matutino</label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={webForm.morningShiftLabel}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, morningShiftLabel: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Etiqueta Turno Vespertino</label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={webForm.afternoonShiftLabel}
                        onChange={(e) =>
                          setWebForm((p) => ({ ...p, afternoonShiftLabel: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Pie de página */}
                <div className="lg:col-span-2 bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4 flex flex-col justify-between min-w-0">
                  <div className="space-y-4">
                    <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                      7. Pie de Página (Footer)
                    </h3>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Texto institucional junto al año (© {new Date().getFullYear()})
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={webForm.footerText}
                        onChange={(e) => setWebForm((p) => ({ ...p, footerText: e.target.value }))}
                        className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                    <div className="bg-epm-canvas border border-epm-border rounded-lg p-3 text-xs text-epm-muted">
                      Vista previa: © {new Date().getFullYear()} {webForm.footerText}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-epm-border flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {busy ? 'Guardando...' : 'Publicar cambios en la Web'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </main>
      </div>

      {slideCropDraft && (
        <SlideImageAdjustModal
          imageSrc={slideCropDraft.imageSrc}
          slideTitle={slideCropDraft.title}
          onCancel={() => setSlideCropDraft(null)}
          onApply={(croppedDataUrl) => {
            const targetIdx = slideCropDraft.index;
            setWebForm((prev) => ({
              ...prev,
              slides: prev.slides.map((s, i) =>
                i === targetIdx ? { ...s, imageUrl: croppedDataUrl } : s
              ),
            }));
            setSlideCropDraft(null);
            setFeedback('Fotografía ajustada al cuadro del carrusel. Recuerda guardar los cambios en la Web.');
          }}
        />
      )}
      {themeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setThemeModalOpen(false);
          }}
        >
          <div className="max-w-5xl w-full max-h-[92vh] overflow-y-auto bg-epm-canvas border border-epm-border rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-serif font-semibold text-epm-ink">
                  Festividades de El Salvador · Selector de Paleta
                </h2>
                <p className="text-xs text-epm-muted">
                  Selecciona un mes para aplicar su paleta e iconos de fondo en toda la plataforma.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setThemeModalOpen(false)}
                aria-label="Cerrar selector de paleta"
                className="p-2 border border-epm-border bg-white rounded-lg text-epm-muted hover:text-epm-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <HolidayThemePanel
              activeThemeId={webForm.holidayTheme || 'default'}
              busy={busy}
              compact
              onApplyTheme={handleApplyHolidayTheme}
            />
          </div>
        </div>
      )}
    </div>
  );
};
