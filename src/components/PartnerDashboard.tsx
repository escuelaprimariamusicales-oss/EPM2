import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Filter,
  GraduationCap,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Branch,
  DAYS_OF_WEEK,
  DailyIncome,
  HOUR_SLOTS,
  PaymentSchedule,
  SlotConfig,
  UserProfile,
  WeekSchedule,
} from '../types';
import {
  formatCurrencyUSD,
  getCurrentMonthKey,
  getTodayDateStr,
  getWeekKey,
  makeBookingKey,
  makeCellKey,
  normalizeSlotConfig,
  normalizeWeekSchedule,
} from '../lib/scheduleUtils';
import { ScheduleGrid } from './ScheduleGrid';
import { NoticeBell } from './NoticeBell';

interface PartnerDashboardProps {
  profile: UserProfile;
  onSignOut: () => Promise<void>;
}

type PartnerTab = 'resumen' | 'horario' | 'alumnos' | 'ingresos';
type DatePreset = 'all' | 'month' | 'today' | 'last7' | 'last30' | 'custom';

function shiftDateStr(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getCategoryLabel(cat: DailyIncome['category']): string {
  if (cat === 'tuition') return 'Colegiatura';
  if (cat === 'enrollment') return 'Matrícula';
  if (cat === 'materials') return 'Materiales';
  return 'Otro ingreso';
}

function getPartnerRate(cat: DailyIncome['category']): number {
  if (cat === 'tuition') return 0.35;
  if (cat === 'enrollment') return 0.5;
  return 0;
}

function getPaymentScheduleLabel(sched?: PaymentSchedule): string {
  if (sched === 'day_15') return 'Día 15 mensual';
  if (sched === 'day_30') return 'Día 30 mensual';
  return 'Quincenal (15 y 30)';
}

function matchesStudentPayment(inc: DailyIncome, student: UserProfile): boolean {
  if (inc.studentUid && inc.studentUid === student.uid) return true;
  const nameLower = student.displayName.trim().toLowerCase();
  if (
    !inc.studentUid &&
    (inc.category === 'tuition' || inc.category === 'enrollment') &&
    nameLower.length >= 3 &&
    inc.concept.toLowerCase().includes(nameLower)
  ) {
    return true;
  }
  return false;
}

function matchesDateRange(dateStr: string, startDate: string, endDate: string): boolean {
  const iso = (dateStr || '').slice(0, 10);
  if (!startDate && !endDate) return true;
  if (!iso) return false;
  if (startDate && endDate) {
    const [lo, hi] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
    return iso >= lo && iso <= hi;
  }
  if (startDate) return iso >= startDate;
  if (endDate) return iso <= endDate;
  return true;
}

export const PartnerDashboard: React.FC<PartnerDashboardProps> = ({ profile, onSignOut }) => {
  const [activeTab, setActiveTab] = useState<PartnerTab>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [branchInfo, setBranchInfo] = useState<Branch | null>(null);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [dailyIncome, setDailyIncome] = useState<DailyIncome[]>([]);
  const [slotConfig, setSlotConfig] = useState<SlotConfig | null>(null);
  const [weekKey, setWeekKey] = useState<string>(() => getWeekKey());
  const [weekSchedule, setWeekSchedule] = useState<WeekSchedule | null>(null);

  // Date range filters: Students & Payments tab
  const [studentFilterPreset, setStudentFilterPreset] = useState<DatePreset>('all');
  const [studentStartDate, setStudentStartDate] = useState('');
  const [studentEndDate, setStudentEndDate] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentUid, setSelectedStudentUid] = useState<string>('');

  // Date range filters: Partner Income (%) tab
  const todayStr = getTodayDateStr();
  const currentMonth = getCurrentMonthKey();
  const [incomeFilterPreset, setIncomeFilterPreset] = useState<DatePreset>('month');
  const [incomeStartDate, setIncomeStartDate] = useState(() => `${currentMonth}-01`);
  const [incomeEndDate, setIncomeEndDate] = useState(() => todayStr);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        doc(db, 'branches', profile.branchId),
        (snap) => setBranchInfo(snap.exists() ? (snap.data() as Branch) : null),
        (e) => handleFirestoreError(e, OperationType.GET, `branches/${profile.branchId}`)
      ),
      onSnapshot(
        query(
          collection(db, 'users'),
          where('branchId', '==', profile.branchId),
          where('role', '==', 'student')
        ),
        (snap) => {
          const list: UserProfile[] = [];
          snap.forEach((d) => list.push(d.data() as UserProfile));
          list.sort((a, b) => a.displayName.localeCompare(b.displayName));
          setStudents(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'users')
      ),
      onSnapshot(
        query(collection(db, 'daily_income'), where('branchId', '==', profile.branchId)),
        (snap) => {
          const list: DailyIncome[] = [];
          snap.forEach((d) => list.push(d.data() as DailyIncome));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setDailyIncome(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'daily_income')
      ),
      onSnapshot(
        doc(db, 'slot_configs', profile.branchId),
        (snap) =>
          setSlotConfig(
            snap.exists() ? normalizeSlotConfig(snap.data() as SlotConfig).config : null
          ),
        (e) => handleFirestoreError(e, OperationType.GET, `slot_configs/${profile.branchId}`)
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [profile.branchId]);

  useEffect(() => {
    const sId = `${profile.branchId}_${weekKey}`;
    const unsub = onSnapshot(
      doc(db, 'week_schedules', sId),
      (snap) =>
        setWeekSchedule(
          snap.exists() ? normalizeWeekSchedule(snap.data() as WeekSchedule).schedule : null
        ),
      (e) => handleFirestoreError(e, OperationType.GET, `week_schedules/${sId}`)
    );
    return () => unsub();
  }, [profile.branchId, weekKey]);

  const applyStudentPreset = (preset: DatePreset) => {
    setStudentFilterPreset(preset);
    if (preset === 'all') {
      setStudentStartDate('');
      setStudentEndDate('');
    } else if (preset === 'month') {
      setStudentStartDate(`${currentMonth}-01`);
      setStudentEndDate(todayStr);
    } else if (preset === 'today') {
      setStudentStartDate(todayStr);
      setStudentEndDate(todayStr);
    } else if (preset === 'last7') {
      setStudentStartDate(shiftDateStr(todayStr, -6));
      setStudentEndDate(todayStr);
    } else if (preset === 'last30') {
      setStudentStartDate(shiftDateStr(todayStr, -29));
      setStudentEndDate(todayStr);
    }
  };

  const applyIncomePreset = (preset: DatePreset) => {
    setIncomeFilterPreset(preset);
    if (preset === 'all') {
      setIncomeStartDate('');
      setIncomeEndDate('');
    } else if (preset === 'month') {
      setIncomeStartDate(`${currentMonth}-01`);
      setIncomeEndDate(todayStr);
    } else if (preset === 'today') {
      setIncomeStartDate(todayStr);
      setIncomeEndDate(todayStr);
    } else if (preset === 'last7') {
      setIncomeStartDate(shiftDateStr(todayStr, -6));
      setIncomeEndDate(todayStr);
    } else if (preset === 'last30') {
      setIncomeStartDate(shiftDateStr(todayStr, -29));
      setIncomeEndDate(todayStr);
    }
  };

  // Executive KPIs (Current Month & All-Time)
  const executiveMetrics = useMemo(() => {
    const activeStudents = students.filter((s) => s.active !== false);
    const monthEntries = dailyIncome.filter((inc) => inc.date.startsWith(currentMonth));

    const calcBreakdown = (items: DailyIncome[]) => {
      const tuition = items
        .filter((i) => i.category === 'tuition')
        .reduce((s, i) => s + Number(i.amount || 0), 0);
      const enrollment = items
        .filter((i) => i.category === 'enrollment')
        .reduce((s, i) => s + Number(i.amount || 0), 0);
      const other = items
        .filter((i) => i.category !== 'tuition' && i.category !== 'enrollment')
        .reduce((s, i) => s + Number(i.amount || 0), 0);
      const gross = tuition + enrollment + other;
      const partnerTuition = tuition * 0.35;
      const partnerEnrollment = enrollment * 0.5;
      const partnerTotal = partnerTuition + partnerEnrollment;
      return { tuition, enrollment, other, gross, partnerTuition, partnerEnrollment, partnerTotal };
    };

    const monthStats = calcBreakdown(monthEntries);
    const totalStats = calcBreakdown(dailyIncome);

    // Weekly slot occupancy for current week
    let enabledSlots = 0;
    let occupiedSlots = 0;
    for (const d of DAYS_OF_WEEK) {
      for (const h of HOUR_SLOTS) {
        const cell = slotConfig?.slots?.[makeCellKey(d.key, h)] || {
          enabledCount: 2 as const,
          permanent1: null,
          permanent2: null,
        };
        for (const idx of [1, 2] as const) {
          const perm = idx === 1 ? cell.permanent1 : cell.permanent2;
          const weekly = weekSchedule?.bookings?.[makeBookingKey(d.key, h, idx)];
          if (idx <= cell.enabledCount || perm) {
            enabledSlots += 1;
            if (perm || weekly) occupiedSlots += 1;
          }
        }
      }
    }

    return {
      totalStudents: students.length,
      activeStudentsCount: activeStudents.length,
      monthStats,
      totalStats,
      enabledSlots,
      occupiedSlots,
      recentIncomes: dailyIncome.slice(0, 6),
    };
  }, [students, dailyIncome, currentMonth, slotConfig, weekSchedule]);

  // Filtered incomes for "Alumnos y pagos"
  const rangeStudentIncomes = useMemo(
    () => dailyIncome.filter((inc) => matchesDateRange(inc.date, studentStartDate, studentEndDate)),
    [dailyIncome, studentStartDate, studentEndDate]
  );

  const studentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students
      .filter((st) => {
        if (!q) return true;
        return (
          st.displayName.toLowerCase().includes(q) ||
          (st.instrument || '').toLowerCase().includes(q)
        );
      })
      .map((st) => {
        const paymentsInRange = rangeStudentIncomes.filter((inc) => matchesStudentPayment(inc, st));
        const allPayments = dailyIncome.filter((inc) => matchesStudentPayment(inc, st));
        const totalPaidInRange = paymentsInRange.reduce((s, p) => s + Number(p.amount || 0), 0);
        const latestPayment = paymentsInRange[0] || allPayments[0] || null;
        return {
          student: st,
          paymentsInRange,
          countInRange: paymentsInRange.length,
          totalPaidInRange,
          latestPayment,
        };
      });
  }, [students, studentSearch, rangeStudentIncomes, dailyIncome]);

  const displayedStudentPayments = useMemo(() => {
    const selectedStudent = selectedStudentUid
      ? students.find((s) => s.uid === selectedStudentUid) || null
      : null;

    if (selectedStudent) {
      return rangeStudentIncomes.filter((inc) => matchesStudentPayment(inc, selectedStudent));
    }

    // Show payments belonging to any student in the search or all student-related incomes in range
    const q = studentSearch.trim().toLowerCase();
    return rangeStudentIncomes.filter((inc) => {
      const linked = students.find((st) => matchesStudentPayment(inc, st));
      const isStudentCategory =
        Boolean(linked) ||
        Boolean(inc.studentUid) ||
        inc.category === 'tuition' ||
        inc.category === 'enrollment';
      if (!isStudentCategory) return false;
      if (!q) return true;
      const targetName = (linked?.displayName || inc.studentName || inc.concept || '').toLowerCase();
      return targetName.includes(q);
    });
  }, [selectedStudentUid, students, rangeStudentIncomes, studentSearch]);

  // Filtered incomes & share calculation for "Mis ingresos (%)"
  const incomeAnalytics = useMemo(() => {
    const filtered = dailyIncome.filter((inc) =>
      matchesDateRange(inc.date, incomeStartDate, incomeEndDate)
    );
    const tuitionGross = filtered
      .filter((i) => i.category === 'tuition')
      .reduce((s, i) => s + Number(i.amount || 0), 0);
    const enrollmentGross = filtered
      .filter((i) => i.category === 'enrollment')
      .reduce((s, i) => s + Number(i.amount || 0), 0);
    const otherGross = filtered
      .filter((i) => i.category !== 'tuition' && i.category !== 'enrollment')
      .reduce((s, i) => s + Number(i.amount || 0), 0);
    const grossTotal = tuitionGross + enrollmentGross + otherGross;

    const tuitionPartner = tuitionGross * 0.35;
    const enrollmentPartner = enrollmentGross * 0.5;
    const partnerTotal = tuitionPartner + enrollmentPartner;
    const effectivePct = grossTotal > 0 ? (partnerTotal / grossTotal) * 100 : 0;

    return {
      filtered,
      tuitionGross,
      enrollmentGross,
      otherGross,
      grossTotal,
      tuitionPartner,
      enrollmentPartner,
      partnerTotal,
      effectivePct,
    };
  }, [dailyIncome, incomeStartDate, incomeEndDate]);

  const navItems: { id: PartnerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'resumen', label: 'Resumen ejecutivo', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'horario', label: 'Horario general', icon: <Calendar className="w-4 h-4" /> },
    { id: 'alumnos', label: 'Alumnos y pagos', icon: <Users className="w-4 h-4" /> },
    { id: 'ingresos', label: 'Mis ingresos (%)', icon: <Percent className="w-4 h-4" /> },
  ];

  const selectedStudentObj = selectedStudentUid
    ? students.find((s) => s.uid === selectedStudentUid) || null
    : null;

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-epm-border p-5 shrink-0 no-print">
        <div className="flex items-center gap-3 pb-5 mb-5 border-b border-epm-border">
          <img
            src="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
            alt="Logo EPM"
            className="w-9 h-9 object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-serif font-semibold truncate">Portal de Socios</p>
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

          <div className="pt-3 mt-3 border-t border-epm-border">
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
              Socio · {branchInfo?.codePrefix || '...'} · {students.length} alumnos
            </p>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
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
                  {profile.branchName} · Socio: {profile.displayName}
                </p>
                <h1 className="text-base sm:text-lg font-serif font-semibold truncate">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
              </div>
            </div>
            <div className="lg:hidden shrink-0">
              <NoticeBell uid={profile.uid} role="partner" branchId={profile.branchId} />
            </div>
          </div>

          <div className="w-full lg:w-auto flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar lg:overflow-visible lg:flex-wrap pb-0.5 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'bg-epm-accent text-white'
                    : 'border border-epm-border bg-epm-canvas text-epm-ink hover:bg-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
            <div className="hidden lg:block shrink-0">
              <NoticeBell uid={profile.uid} role="partner" branchId={profile.branchId} />
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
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

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {/* TAB 1: Resumen Ejecutivo */}
          {activeTab === 'resumen' && (
            <div className="space-y-6">
              {/* Branch Identity Banner */}
              <div className="bg-white border border-epm-border rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-epm-accent/10 text-epm-accent flex items-center justify-center shrink-0">
                    <Handshake className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-serif font-semibold text-epm-ink">
                        {branchInfo?.name || profile.branchName}
                      </h2>
                      {branchInfo?.codePrefix && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-epm-canvas border border-epm-border rounded">
                          {branchInfo.codePrefix}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                          branchInfo?.isActive !== false
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {branchInfo?.isActive !== false ? 'Sede Activa' : 'Inactiva'}
                      </span>
                    </div>
                    <p className="text-xs text-epm-muted mt-1">
                      Administrador de sede:{' '}
                      <strong className="text-epm-ink">
                        {branchInfo?.adminName || 'Por asignar'}
                      </strong>
                      {branchInfo?.address ? ` · ${branchInfo.address}` : ''}
                      {branchInfo?.phone ? ` · Tel. ${branchInfo.phone}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-epm-muted md:text-right shrink-0">
                  <p>Esquema de participación vigente</p>
                  <p className="font-semibold text-epm-ink mt-0.5">
                    35% Colegiaturas · 50% Matrículas
                  </p>
                </div>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs text-epm-muted mb-2">
                    <span>Alumnos en sucursal</span>
                    <GraduationCap className="w-4 h-4 text-epm-accent" />
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-ink">
                    {executiveMetrics.activeStudentsCount}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">
                    {executiveMetrics.totalStudents} registrados en total
                  </p>
                </div>

                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs text-epm-muted mb-2">
                    <span>Ocupación semanal ({weekKey})</span>
                    <Calendar className="w-4 h-4 text-epm-accent" />
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-ink">
                    {executiveMetrics.occupiedSlots} / {executiveMetrics.enabledSlots}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">Cupos asignados o reservados</p>
                </div>

                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs text-epm-muted mb-2">
                    <span>Ingresos brutos ({currentMonth})</span>
                    <Building2 className="w-4 h-4 text-epm-ink" />
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-ink">
                    {formatCurrencyUSD(executiveMetrics.monthStats.gross)}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">
                    Acumulado total: {formatCurrencyUSD(executiveMetrics.totalStats.gross)}
                  </p>
                </div>

                <div className="bg-epm-accent text-white rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs text-white/80 mb-2">
                    <span>Mi participación ({currentMonth})</span>
                    <Wallet className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold">
                    {formatCurrencyUSD(executiveMetrics.monthStats.partnerTotal)}
                  </p>
                  <p className="text-xs text-white/80 mt-1">
                    Histórico: {formatCurrencyUSD(executiveMetrics.totalStats.partnerTotal)}
                  </p>
                </div>
              </div>

              {/* Executive Detail Split */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Current Month Participation Summary */}
                <div className="bg-white border border-epm-border rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-serif font-semibold">
                        Distribución de ingresos ({currentMonth})
                      </h3>
                      <p className="text-xs text-epm-muted">
                        Porcentaje correspondiente al Socio sobre ingresos de la sede
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ingresos')}
                      className="text-xs font-medium text-epm-accent hover:underline cursor-pointer shrink-0"
                    >
                      Filtrar fechas →
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-epm-canvas border border-epm-border">
                      <div>
                        <p className="font-semibold text-epm-ink">Colegiaturas (35% Socio)</p>
                        <p className="text-epm-muted">
                          Bruto del mes: {formatCurrencyUSD(executiveMetrics.monthStats.tuition)}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-sm text-epm-ink">
                        {formatCurrencyUSD(executiveMetrics.monthStats.partnerTuition)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg bg-epm-canvas border border-epm-border">
                      <div>
                        <p className="font-semibold text-epm-ink">Matrículas (50% Socio)</p>
                        <p className="text-epm-muted">
                          Bruto del mes: {formatCurrencyUSD(executiveMetrics.monthStats.enrollment)}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-sm text-epm-ink">
                        {formatCurrencyUSD(executiveMetrics.monthStats.partnerEnrollment)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg bg-epm-canvas/60 border border-epm-border">
                      <div>
                        <p className="font-semibold text-epm-ink">Materiales y otros (0% Socio)</p>
                        <p className="text-epm-muted">
                          Bruto del mes: {formatCurrencyUSD(executiveMetrics.monthStats.other)}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-sm text-epm-muted">
                        {formatCurrencyUSD(0)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-epm-border text-sm">
                      <span className="font-semibold text-epm-ink">Total correspondiente al Socio</span>
                      <span className="font-mono font-bold text-epm-accent">
                        {formatCurrencyUSD(executiveMetrics.monthStats.partnerTotal)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recent Payments Summary */}
                <div className="bg-white border border-epm-border rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-serif font-semibold">
                        Movimientos recientes de la sede
                      </h3>
                      <p className="text-xs text-epm-muted">
                        Últimos pagos registrados por administración de sucursal
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('alumnos')}
                      className="text-xs font-medium text-epm-accent hover:underline cursor-pointer shrink-0"
                    >
                      Ver alumnos y pagos →
                    </button>
                  </div>

                  {executiveMetrics.recentIncomes.length === 0 ? (
                    <div className="py-8 text-center text-xs text-epm-muted">
                      Aún no se registran ingresos en esta sucursal.
                    </div>
                  ) : (
                    <div className="divide-y divide-epm-border">
                      {executiveMetrics.recentIncomes.map((inc) => {
                        const rate = getPartnerRate(inc.category);
                        const share = Number(inc.amount || 0) * rate;
                        return (
                          <div
                            key={inc.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-epm-ink truncate">
                                {inc.studentName ? `${inc.studentName} · ` : ''}
                                {inc.concept}
                              </p>
                              <p className="text-[11px] text-epm-muted font-mono">
                                {inc.date} · {getCategoryLabel(inc.category)} ({Math.round(rate * 100)}%)
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono font-semibold text-epm-ink">
                                {formatCurrencyUSD(Number(inc.amount || 0))}
                              </p>
                              <p className="text-[11px] font-mono text-epm-accent">
                                Socio: {formatCurrencyUSD(share)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Horario General de la Sede (Solo lectura) */}
          {activeTab === 'horario' && (
            <div className="space-y-4">
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-epm-muted">
                <p>
                  Vista de consulta del horario general de <strong className="text-epm-ink">{profile.branchName}</strong>. Incluye asignaciones permanentes y reservas semanales vigentes.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-epm-accent" /> Permanente
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> Reserva semanal
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm border border-epm-border bg-white" /> Cupo libre
                  </span>
                </div>
              </div>

              <ScheduleGrid
                mode="partner"
                weekKey={weekKey}
                onWeekChange={setWeekKey}
                slotConfig={slotConfig}
                weekSchedule={weekSchedule}
                branchStudents={students}
              />
            </div>
          )}

          {/* TAB 3: Alumnos y Pagos Efectuados */}
          {activeTab === 'alumnos' && (
            <div className="space-y-6">
              {/* Filter Controls */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-epm-accent" />
                    <h2 className="text-base font-serif font-semibold">
                      Filtro de alumnos y pagos por rango de fechas
                    </h2>
                  </div>
                  <span className="text-xs text-epm-muted">
                    {studentStartDate || studentEndDate
                      ? `Mostrando del ${studentStartDate || 'inicio'} al ${studentEndDate || 'hoy'}`
                      : 'Mostrando todo el historial'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['all', 'Todo el historial'],
                      ['month', 'Mes actual'],
                      ['last30', 'Últimos 30 días'],
                      ['today', 'Hoy'],
                      ['custom', 'Rango personalizado'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyStudentPreset(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        studentFilterPreset === key
                          ? 'bg-epm-accent text-white border-epm-accent'
                          : 'bg-epm-canvas text-epm-ink border-epm-border hover:bg-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-epm-muted mb-1">
                      Fecha inicial (Desde)
                    </label>
                    <input
                      type="date"
                      value={studentStartDate}
                      onChange={(e) => {
                        setStudentStartDate(e.target.value);
                        setStudentFilterPreset('custom');
                      }}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-epm-muted mb-1">
                      Fecha final (Hasta)
                    </label>
                    <input
                      type="date"
                      value={studentEndDate}
                      onChange={(e) => {
                        setStudentEndDate(e.target.value);
                        setStudentFilterPreset('custom');
                      }}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-epm-muted mb-1">
                      Buscar alumno o instrumento
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-epm-muted absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Nombre o instrumento..."
                        className="w-full pl-8 pr-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Students Table */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">
                      Alumnos de {profile.branchName} ({studentRows.length})
                    </h3>
                    <p className="text-xs text-epm-muted">
                      Total acumulado por alumno dentro del rango de fechas seleccionado
                    </p>
                  </div>
                  {selectedStudentUid && (
                    <button
                      type="button"
                      onClick={() => setSelectedStudentUid('')}
                      className="px-3 py-1.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                    >
                      Mostrar pagos de todos los alumnos
                    </button>
                  )}
                </div>

                {studentRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-epm-muted">
                    No se encontraron alumnos en esta sucursal con el criterio actual.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                          <th className="py-3 px-4">Alumno</th>
                          <th className="py-3 px-4">Instrumento</th>
                          <th className="py-3 px-4">Modalidad</th>
                          <th className="py-3 px-4">Estado</th>
                          <th className="py-3 px-4 text-right">Pagos en rango</th>
                          <th className="py-3 px-4 text-right">Total pagado</th>
                          <th className="py-3 px-4 text-right">Detalle</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {studentRows.map(
                          ({ student, countInRange, totalPaidInRange, latestPayment }) => {
                            const isSelected = selectedStudentUid === student.uid;
                            return (
                              <tr
                                key={student.uid}
                                className={isSelected ? 'bg-epm-accent/5' : 'hover:bg-epm-canvas/50'}
                              >
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-epm-ink">
                                    {student.displayName}
                                  </p>
                                  {latestPayment && (
                                    <p className="text-[11px] text-epm-muted font-mono">
                                      Último: {latestPayment.date} (
                                      {formatCurrencyUSD(Number(latestPayment.amount || 0))})
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-4">{student.instrument || 'General'}</td>
                                <td className="py-3 px-4 text-epm-muted">
                                  {getPaymentScheduleLabel(student.paymentSchedule)}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                      student.active !== false
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-neutral-100 text-neutral-600'
                                    }`}
                                  >
                                    {student.active !== false ? 'Activo' : 'Inactivo'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums">
                                  {countInRange}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                  {formatCurrencyUSD(totalPaidInRange)}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedStudentUid(isSelected ? '' : student.uid)
                                    }
                                    className="text-xs font-medium text-epm-accent hover:underline cursor-pointer"
                                  >
                                    {isSelected ? 'Quitar filtro' : 'Ver pagos'}
                                  </button>
                                </td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Payments List in Selected Date Range */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">
                      Pagos efectuados{' '}
                      {selectedStudentObj ? `· ${selectedStudentObj.displayName}` : 'por alumnos'}
                    </h3>
                    <p className="text-xs text-epm-muted">
                      {displayedStudentPayments.length} pago(s) encontrado(s) en el rango de fechas
                    </p>
                  </div>
                  <div className="text-sm font-mono font-bold text-epm-accent">
                    Total:{' '}
                    {formatCurrencyUSD(
                      displayedStudentPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
                    )}
                  </div>
                </div>

                {displayedStudentPayments.length === 0 ? (
                  <div className="p-8 text-center text-xs text-epm-muted">
                    No hay pagos registrados en este rango de fechas.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                          <th className="py-3 px-4">Fecha</th>
                          <th className="py-3 px-4">Alumno</th>
                          <th className="py-3 px-4">Concepto</th>
                          <th className="py-3 px-4">Categoría</th>
                          <th className="py-3 px-4">Registrado por</th>
                          <th className="py-3 px-4 text-right">Monto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {displayedStudentPayments.map((inc) => {
                          const linkedStudent = students.find((st) =>
                            matchesStudentPayment(inc, st)
                          );
                          return (
                            <tr key={inc.id} className="hover:bg-epm-canvas/50">
                              <td className="py-3 px-4 font-mono tabular-nums">{inc.date}</td>
                              <td className="py-3 px-4 font-medium text-epm-ink">
                                {inc.studentName || linkedStudent?.displayName || '—'}
                              </td>
                              <td className="py-3 px-4">{inc.concept}</td>
                              <td className="py-3 px-4">{getCategoryLabel(inc.category)}</td>
                              <td className="py-3 px-4 text-epm-muted">{inc.recordedByName}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                {formatCurrencyUSD(Number(inc.amount || 0))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Mis Ingresos (%) con Filtro por Rango de Fechas */}
          {activeTab === 'ingresos' && (
            <div className="space-y-6">
              {/* Date Range Selector */}
              <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-epm-accent" />
                    <h2 className="text-base font-serif font-semibold">
                      Participación del Socio por rango de fechas
                    </h2>
                  </div>
                  <span className="text-xs text-epm-muted">
                    {incomeStartDate || incomeEndDate
                      ? `Periodo: ${incomeStartDate || 'inicio'} al ${incomeEndDate || 'hoy'}`
                      : 'Todo el historial acumulado'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['month', 'Mes actual'],
                      ['today', 'Hoy'],
                      ['last7', 'Últimos 7 días'],
                      ['last30', 'Últimos 30 días'],
                      ['all', 'Todo el historial'],
                      ['custom', 'Rango personalizado'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyIncomePreset(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        incomeFilterPreset === key
                          ? 'bg-epm-accent text-white border-epm-accent'
                          : 'bg-epm-canvas text-epm-ink border-epm-border hover:bg-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                  <div>
                    <label className="block text-xs font-medium text-epm-muted mb-1">
                      Fecha inicial (Desde)
                    </label>
                    <input
                      type="date"
                      value={incomeStartDate}
                      onChange={(e) => {
                        setIncomeStartDate(e.target.value);
                        setIncomeFilterPreset('custom');
                      }}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-epm-muted mb-1">
                      Fecha final (Hasta)
                    </label>
                    <input
                      type="date"
                      value={incomeEndDate}
                      onChange={(e) => {
                        setIncomeEndDate(e.target.value);
                        setIncomeFilterPreset('custom');
                      }}
                      className="w-full px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Percentage Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Colegiaturas · 35% Socio</p>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-ink mt-1">
                    {formatCurrencyUSD(incomeAnalytics.tuitionPartner)}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">
                    Sobre bruto: {formatCurrencyUSD(incomeAnalytics.tuitionGross)}
                  </p>
                </div>

                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Matrículas · 50% Socio</p>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-ink mt-1">
                    {formatCurrencyUSD(incomeAnalytics.enrollmentPartner)}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">
                    Sobre bruto: {formatCurrencyUSD(incomeAnalytics.enrollmentGross)}
                  </p>
                </div>

                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Materiales y otros · 0% Socio</p>
                  <p className="text-2xl font-mono tabular-nums font-bold text-epm-muted mt-1">
                    {formatCurrencyUSD(0)}
                  </p>
                  <p className="text-xs text-epm-muted mt-1">
                    Bruto sede: {formatCurrencyUSD(incomeAnalytics.otherGross)}
                  </p>
                </div>

                <div className="bg-epm-accent text-white rounded-xl p-5">
                  <p className="text-xs text-white/80">Total correspondiente al Socio</p>
                  <p className="text-2xl font-mono tabular-nums font-bold mt-1">
                    {formatCurrencyUSD(incomeAnalytics.partnerTotal)}
                  </p>
                  <p className="text-xs text-white/80 mt-1">
                    {incomeAnalytics.effectivePct.toFixed(1)}% de{' '}
                    {formatCurrencyUSD(incomeAnalytics.grossTotal)} bruto
                  </p>
                </div>
              </div>

              {/* Visual Distribution Bar */}
              {incomeAnalytics.grossTotal > 0 && (
                <div className="bg-white border border-epm-border rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-epm-ink">
                      Proporción sobre el ingreso bruto del periodo
                    </span>
                    <span className="font-mono text-epm-muted">
                      Socio {incomeAnalytics.effectivePct.toFixed(1)}% · Institución{' '}
                      {(100 - incomeAnalytics.effectivePct).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-3 w-full bg-epm-surface-alt rounded-full overflow-hidden flex">
                    <div
                      className="bg-epm-accent h-full"
                      style={{
                        width: `${(incomeAnalytics.tuitionPartner / incomeAnalytics.grossTotal) * 100}%`,
                      }}
                      title={`35% Colegiaturas: ${formatCurrencyUSD(incomeAnalytics.tuitionPartner)}`}
                    />
                    <div
                      className="bg-amber-600 h-full"
                      style={{
                        width: `${(incomeAnalytics.enrollmentPartner / incomeAnalytics.grossTotal) * 100}%`,
                      }}
                      title={`50% Matrículas: ${formatCurrencyUSD(incomeAnalytics.enrollmentPartner)}`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 text-[11px] text-epm-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-epm-accent" /> 35% Colegiaturas
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-600" /> 50% Matrículas
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-epm-surface-alt" /> Remanente institucional EPM
                    </span>
                  </div>
                </div>
              )}

              {/* Itemized Income & Partner Share Table */}
              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-epm-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">
                      Detalle de ingresos y porcentaje correspondiente
                    </h3>
                    <p className="text-xs text-epm-muted">
                      {incomeAnalytics.filtered.length} movimiento(s) en el rango seleccionado
                    </p>
                  </div>
                </div>

                {incomeAnalytics.filtered.length === 0 ? (
                  <div className="p-8 text-center text-xs text-epm-muted">
                    No existen ingresos registrados en el rango de fechas seleccionado.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-epm-muted">
                          <th className="py-3 px-4">Fecha</th>
                          <th className="py-3 px-4">Concepto</th>
                          <th className="py-3 px-4">Alumno</th>
                          <th className="py-3 px-4">Categoría</th>
                          <th className="py-3 px-4 text-right">Ingreso bruto</th>
                          <th className="py-3 px-4 text-right">% Socio</th>
                          <th className="py-3 px-4 text-right">Monto Socio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {incomeAnalytics.filtered.map((inc) => {
                          const rate = getPartnerRate(inc.category);
                          const amount = Number(inc.amount || 0);
                          const share = amount * rate;
                          return (
                            <tr key={inc.id} className="hover:bg-epm-canvas/50">
                              <td className="py-3 px-4 font-mono tabular-nums">{inc.date}</td>
                              <td className="py-3 px-4 font-medium text-epm-ink">
                                {inc.concept}
                              </td>
                              <td className="py-3 px-4 text-epm-muted">
                                {inc.studentName || '—'}
                              </td>
                              <td className="py-3 px-4">{getCategoryLabel(inc.category)}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {formatCurrencyUSD(amount)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    rate > 0
                                      ? 'bg-epm-accent/10 text-epm-accent'
                                      : 'bg-epm-canvas text-epm-muted'
                                  }`}
                                >
                                  {Math.round(rate * 100)}%
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-epm-accent">
                                {formatCurrencyUSD(share)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-epm-canvas border-t-2 border-epm-border font-semibold">
                          <td colSpan={4} className="py-3 px-4 text-epm-ink">
                            Totales del periodo seleccionado
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-epm-ink">
                            {formatCurrencyUSD(incomeAnalytics.grossTotal)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-epm-muted">
                            {incomeAnalytics.effectivePct.toFixed(1)}%
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-epm-accent">
                            {formatCurrencyUSD(incomeAnalytics.partnerTotal)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
