import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileBarChart2,
  Headset,
  LogOut,
  Menu,
  Video,
  X,
} from 'lucide-react';
import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DayOfWeek,
  HourSlot,
  MonthlyReport,
  OnlineClassContent,
  OnlineStudentSubmission,
  SlotBooking,
  SlotConfig,
  StudentAttendance,
  StudentProgress,
  StudyPlan,
  UserProfile,
  WeekSchedule,
} from '../types';
import {
  getWeekKey,
  isOnlineBranch,
  makeBookingKey,
  normalizeSlotConfig,
  normalizeWeekSchedule,
  sanitizeId,
} from '../lib/scheduleUtils';
import { NoticeBell } from './NoticeBell';
import { OnlineCustomerService } from './OnlineCustomerService';
import { OnlineStudentClasses } from './OnlineStudentClasses';
import { ScheduleGrid } from './ScheduleGrid';

interface StudentDashboardProps {
  profile: UserProfile;
  logoUrl?: string;
  onSignOut: () => Promise<void>;
}

type StudentTab =
  | 'mis_clases'
  | 'horario'
  | 'progreso'
  | 'asistencia'
  | 'reportes'
  | 'servicio_cliente';

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  profile,
  logoUrl = '/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png',
  onSignOut,
}) => {
  const isOnlineStudent = isOnlineBranch(profile.branchName);
  const [activeTab, setActiveTab] = useState<StudentTab>(() =>
    isOnlineBranch(profile.branchName) ? 'mis_clases' : 'horario'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [weekKey, setWeekKey] = useState<string>(() => getWeekKey());
  const [slotConfig, setSlotConfig] = useState<SlotConfig | null>(null);
  const [weekSchedule, setWeekSchedule] = useState<WeekSchedule | null>(null);
  const [myBookings, setMyBookings] = useState<SlotBooking[]>([]);
  const [attendanceList, setAttendanceList] = useState<StudentAttendance[]>([]);
  const [progress, setProgress] = useState<StudentProgress | null>(null);
  const [assignedPlan, setAssignedPlan] = useState<StudyPlan | null>(null);
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [onlineClassContents, setOnlineClassContents] = useState<OnlineClassContent[]>([]);
  const [onlineSubmissions, setOnlineSubmissions] = useState<OnlineStudentSubmission[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOnlineStudent) return;
    const unsub = onSnapshot(
      doc(db, 'slot_configs', profile.branchId),
      (snap) => {
        setSlotConfig(
          snap.exists() ? normalizeSlotConfig(snap.data() as SlotConfig).config : null
        );
      },
      (err) => handleFirestoreError(err, OperationType.GET, `slot_configs/${profile.branchId}`)
    );
    return () => unsub();
  }, [isOnlineStudent, profile.branchId]);

  useEffect(() => {
    if (isOnlineStudent) return;
    const scheduleId = `${profile.branchId}_${weekKey}`;
    const unsub = onSnapshot(
      doc(db, 'week_schedules', scheduleId),
      (snap) => {
        setWeekSchedule(
          snap.exists() ? normalizeWeekSchedule(snap.data() as WeekSchedule).schedule : null
        );
      },
      (err) => handleFirestoreError(err, OperationType.GET, `week_schedules/${scheduleId}`)
    );
    return () => unsub();
  }, [isOnlineStudent, profile.branchId, weekKey]);

  useEffect(() => {
    if (isOnlineStudent) return;
    const q = query(collection(db, 'slot_bookings'), where('studentUid', '==', profile.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SlotBooking[] = [];
        snap.forEach((d) => list.push(d.data() as SlotBooking));
        setMyBookings(list.filter((b) => b.status === 'confirmed'));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'slot_bookings')
    );
    return () => unsub();
  }, [isOnlineStudent, profile.uid]);

  useEffect(() => {
    if (isOnlineStudent) return;
    const q = query(collection(db, 'student_attendance'), where('studentUid', '==', profile.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: StudentAttendance[] = [];
        snap.forEach((d) => list.push(d.data() as StudentAttendance));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setAttendanceList(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'student_attendance')
    );
    return () => unsub();
  }, [isOnlineStudent, profile.uid]);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'student_progress', profile.uid),
      (snap) => {
        setProgress(snap.exists() ? (snap.data() as StudentProgress) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `student_progress/${profile.uid}`)
    );
    return () => unsub();
  }, [profile.uid]);

  useEffect(() => {
    const planId = progress?.studyPlanId || profile.studyPlanId;
    if (!planId) {
      setAssignedPlan(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'study_plans', planId),
      (snap) => {
        setAssignedPlan(snap.exists() ? (snap.data() as StudyPlan) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `study_plans/${planId}`)
    );
    return () => unsub();
  }, [progress?.studyPlanId, profile.studyPlanId]);

  useEffect(() => {
    if (isOnlineStudent) return;
    const q = query(collection(db, 'monthly_reports'), where('studentUid', '==', profile.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MonthlyReport[] = [];
        snap.forEach((d) => list.push(d.data() as MonthlyReport));
        list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
        setReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'monthly_reports')
    );
    return () => unsub();
  }, [isOnlineStudent, profile.uid]);

  useEffect(() => {
    if (!isOnlineStudent) {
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'online_class_contents')
    );
    const unsubSubs = onSnapshot(
      query(collection(db, 'online_student_submissions'), where('studentUid', '==', profile.uid)),
      (snap) => {
        const list: OnlineStudentSubmission[] = [];
        snap.forEach((d) => list.push(d.data() as OnlineStudentSubmission));
        list.sort((a, b) => a.classOrder - b.classOrder);
        setOnlineSubmissions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'online_student_submissions')
    );
    return () => {
      unsubContents();
      unsubSubs();
    };
  }, [isOnlineStudent, profile.branchId, profile.uid]);

  const handleBookSlot = async (day: DayOfWeek, hour: HourSlot, slotIndex: 1 | 2) => {
    setFeedback(null);
    const scheduleId = `${profile.branchId}_${weekKey}`;
    const bKey = makeBookingKey(day, hour, slotIndex);
    const bookingId = sanitizeId(`BK_${profile.branchId}_${weekKey}_${day}_${hour}_${slotIndex}_${Date.now()}`);

    const batch = writeBatch(db);
    const weekRef = doc(db, 'week_schedules', scheduleId);
    const entry = {
      studentUid: profile.uid,
      studentName: profile.displayName,
      instrument: profile.instrument || 'Instrumento',
      bookingId,
    };

    if (!weekSchedule) {
      batch.set(weekRef, {
        id: scheduleId,
        branchId: profile.branchId,
        weekKey,
        bookings: { [bKey]: entry },
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(weekRef, {
        [`bookings.${bKey}`]: entry,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'slot_bookings', bookingId), {
      id: bookingId,
      branchId: profile.branchId,
      branchAdminUid: profile.branchAdminUid || '',
      weekKey,
      dayOfWeek: day,
      hourSlot: hour,
      slotIndex,
      isPermanent: false,
      studentUid: profile.uid,
      studentName: profile.displayName,
      instrument: profile.instrument || 'Instrumento',
      status: 'confirmed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    setFeedback(`Cupo reservado para el ${day} de ${hour} (${weekKey}).`);
  };

  const handleCancelSlot = async (
    day: DayOfWeek,
    hour: HourSlot,
    slotIndex: 1 | 2,
    bookingId: string
  ) => {
    setFeedback(null);
    const scheduleId = `${profile.branchId}_${weekKey}`;
    const bKey = makeBookingKey(day, hour, slotIndex);
    const batch = writeBatch(db);

    batch.update(doc(db, 'week_schedules', scheduleId), {
      [`bookings.${bKey}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'slot_bookings', bookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    setFeedback('Reserva semanal cancelada correctamente.');
  };

  const attendanceSummary = useMemo(() => {
    return {
      present: attendanceList.filter((a) => a.status === 'present').length,
      late: attendanceList.filter((a) => a.status === 'late').length,
      absent: attendanceList.filter((a) => a.status === 'absent').length,
      excused: attendanceList.filter((a) => a.status === 'excused').length,
    };
  }, [attendanceList]);

  const navItems: { id: StudentTab; label: string; icon: React.ReactNode }[] = isOnlineStudent
    ? [
        { id: 'mis_clases', label: 'Mis Clases', icon: <Video className="w-4 h-4" /> },
        { id: 'progreso', label: 'Plan de estudio', icon: <BookOpen className="w-4 h-4" /> },
        {
          id: 'servicio_cliente',
          label: 'Servicio al cliente',
          icon: <Headset className="w-4 h-4" />,
        },
      ]
    : [
        { id: 'horario', label: 'Horario y reservas', icon: <Calendar className="w-4 h-4" /> },
        { id: 'progreso', label: 'Plan de estudio', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'asistencia', label: 'Mi asistencia', icon: <ClipboardList className="w-4 h-4" /> },
        { id: 'reportes', label: 'Reportes mensuales', icon: <FileBarChart2 className="w-4 h-4" /> },
      ];

  const statusLabels: Record<StudentAttendance['status'], string> = {
    present: 'Presente',
    late: 'Tardanza',
    absent: 'Ausente',
    excused: 'Justificado',
  };

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex overflow-x-clip">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-white border-r border-epm-border p-5 shrink-0">
        <div className="flex items-center gap-3 pb-5 mb-5 border-b border-epm-border">
          <img
            src={logoUrl}
            alt="Logo EPM"
            className="w-9 h-9 object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-serif font-semibold truncate">Alumno Activo</p>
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
            <p className="text-epm-muted truncate">{profile.instrument}</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-epm-border px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 border border-epm-border rounded-lg cursor-pointer"
              aria-label="Abrir menú"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <p className="text-xs text-epm-muted truncate">
                Portal del Alumno · {profile.branchName}
              </p>
              <h1 className="text-lg font-serif font-semibold truncate">{profile.displayName}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <NoticeBell uid={profile.uid} role="student" branchId={profile.branchId} />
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
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {activeTab === 'mis_clases' && isOnlineStudent && (
            <OnlineStudentClasses
              profile={profile}
              logoUrl={logoUrl}
              classContents={onlineClassContents}
              submissions={onlineSubmissions}
              onFeedback={(msg) => setFeedback(msg)}
            />
          )}

          {activeTab === 'servicio_cliente' && isOnlineStudent && (
            <OnlineCustomerService
              studentName={profile.displayName}
              branchName={profile.branchName}
              onFeedback={(msg) => setFeedback(msg)}
            />
          )}

          {activeTab === 'horario' && !isOnlineStudent && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Instrumento</p>
                  <p className="text-xl font-serif font-semibold mt-1">{profile.instrument}</p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Reservas activas registradas</p>
                  <p className="text-xl font-serif font-semibold mt-1 tabular-nums">
                    {myBookings.length}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-5">
                  <p className="text-xs text-epm-muted">Avance del plan de estudio</p>
                  <p className="text-xl font-serif font-semibold mt-1 tabular-nums">
                    {progress ? `${progress.overallPercentage}%` : 'Por asignar'}
                  </p>
                </div>
              </div>

              <ScheduleGrid
                mode="student"
                weekKey={weekKey}
                onWeekChange={setWeekKey}
                slotConfig={slotConfig}
                weekSchedule={weekSchedule}
                currentUserUid={profile.uid}
                onStudentBookSlot={handleBookSlot}
                onStudentCancelSlot={handleCancelSlot}
              />
            </div>
          )}

          {activeTab === 'progreso' && (
            <div className="bg-white border border-epm-border rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-epm-border">
                <div>
                  <p className="text-xs text-epm-muted">Seguimiento académico</p>
                  <h2 className="text-2xl font-serif font-semibold">
                    {assignedPlan ? assignedPlan.title : 'Plan de estudio por asignar'}
                  </h2>
                  {assignedPlan && (
                    <p className="text-xs text-epm-muted mt-1">
                      {assignedPlan.instrument} · Nivel {assignedPlan.level} · {assignedPlan.ageRange}
                    </p>
                  )}
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-epm-muted">Progreso acumulado</p>
                  <p className="text-3xl font-serif font-semibold text-epm-accent tabular-nums">
                    {progress?.overallPercentage ?? 0}%
                  </p>
                </div>
              </div>

              {!assignedPlan ? (
                <p className="text-sm text-epm-muted">
                  El administrador de tu sucursal asignará tu plan de estudio oficial en cuanto complete tu expediente inicial.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="w-full h-2.5 bg-epm-canvas border border-epm-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-epm-accent transition-all"
                      style={{ width: `${progress?.overallPercentage ?? 0}%` }}
                    />
                  </div>

                  {progress?.currentStageNote && (
                    <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 text-sm">
                      <p className="text-xs font-semibold text-epm-ink mb-1">
                        Observación actual de tu maestro
                      </p>
                      <p className="text-epm-muted">{progress.currentStageNote}</p>
                    </div>
                  )}

                  <div className="divide-y divide-epm-border border border-epm-border rounded-xl overflow-hidden">
                    {assignedPlan.modules.map((mod, idx) => {
                      const done = progress?.completedModuleIndices?.includes(idx) ?? false;
                      return (
                        <div key={idx} className="p-4 flex items-start justify-between gap-4 bg-white">
                          <div>
                            <p className="text-sm font-semibold text-epm-ink">
                              {idx + 1}. {mod.title}
                            </p>
                            <p className="text-xs text-epm-muted mt-1">{mod.objective}</p>
                            {mod.repertoire && (
                              <p className="text-xs text-epm-accent mt-1">
                                Repertorio: {mod.repertoire}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-xs font-medium shrink-0 ${
                              done ? 'text-emerald-700' : 'text-epm-muted'
                            }`}
                          >
                            {done ? 'Completado' : 'En curso'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'asistencia' && !isOnlineStudent && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white border border-epm-border rounded-xl p-4">
                  <p className="text-xs text-epm-muted">Presentes</p>
                  <p className="text-2xl font-serif font-semibold tabular-nums text-emerald-700 mt-1">
                    {attendanceSummary.present}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-4">
                  <p className="text-xs text-epm-muted">Tardanzas</p>
                  <p className="text-2xl font-serif font-semibold tabular-nums text-amber-700 mt-1">
                    {attendanceSummary.late}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-4">
                  <p className="text-xs text-epm-muted">Ausencias</p>
                  <p className="text-2xl font-serif font-semibold tabular-nums text-red-700 mt-1">
                    {attendanceSummary.absent}
                  </p>
                </div>
                <div className="bg-white border border-epm-border rounded-xl p-4">
                  <p className="text-xs text-epm-muted">Justificados</p>
                  <p className="text-2xl font-serif font-semibold tabular-nums text-epm-ink mt-1">
                    {attendanceSummary.excused}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-epm-border rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-epm-border">
                  <h2 className="text-base font-semibold">Historial de asistencia</h2>
                  <p className="text-xs text-epm-muted">
                    Registro verificado y administrado por el Administrador de Sucursal.
                  </p>
                </div>
                {attendanceList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-epm-muted">
                    Aún no hay registros de asistencia capturados.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-epm-canvas border-b border-epm-border text-xs text-epm-muted">
                          <th className="py-3 px-4">Fecha</th>
                          <th className="py-3 px-4">Horario</th>
                          <th className="py-3 px-4">Estado</th>
                          <th className="py-3 px-4">Observaciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-epm-border">
                        {attendanceList.map((rec) => (
                          <tr key={rec.id} className="hover:bg-epm-canvas/50">
                            <td className="py-3 px-4 font-mono tabular-nums text-xs">{rec.date}</td>
                            <td className="py-3 px-4 font-mono tabular-nums text-xs">{rec.hourSlot}</td>
                            <td className="py-3 px-4 text-xs font-semibold">
                              {statusLabels[rec.status]}
                            </td>
                            <td className="py-3 px-4 text-xs text-epm-muted">
                              {rec.notes || 'Sin observaciones'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'reportes' && !isOnlineStudent && (
            <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
              <div>
                <h2 className="text-xl font-serif font-semibold">Reportes mensuales de desempeño</h2>
                <p className="text-xs text-epm-muted">
                  Evaluaciones emitidas por tu Administrador de Sucursal.
                </p>
              </div>
              {reports.length === 0 ? (
                <p className="text-sm text-epm-muted">
                  Todavía no tienes reportes mensuales publicados.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="border border-epm-border bg-epm-canvas rounded-xl p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold">{rep.instrument}</p>
                        <span className="text-xs font-mono tabular-nums text-epm-accent shrink-0">
                          {rep.monthKey}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-epm-muted">Técnica</p>
                          <p className="font-mono tabular-nums font-semibold text-sm">
                            {rep.technicalScore}/100
                          </p>
                        </div>
                        <div>
                          <p className="text-epm-muted">Solfeo/Ritmo</p>
                          <p className="font-mono tabular-nums font-semibold text-sm">
                            {rep.rhythmReadingScore}/100
                          </p>
                        </div>
                        <div>
                          <p className="text-epm-muted">Asistencia</p>
                          <p className="font-mono tabular-nums font-semibold text-sm">
                            {rep.attendanceRate}%
                          </p>
                        </div>
                      </div>
                      {rep.repertoireSummary && (
                        <p className="text-xs text-epm-ink">
                          <strong>Repertorio:</strong> {rep.repertoireSummary}
                        </p>
                      )}
                      {rep.observations && (
                        <p className="text-xs text-epm-muted leading-relaxed">
                          {rep.observations}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
