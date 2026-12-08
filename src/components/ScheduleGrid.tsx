import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import {
  DayOfWeek,
  DAYS_OF_WEEK,
  HourSlot,
  SCHEDULE_TIMELINE,
  SlotCellConfig,
  SlotConfig,
  UserProfile,
  WeekSchedule,
} from '../types';
import {
  formatWeekRangeLabel,
  getDayDateInWeek,
  makeBookingKey,
  makeCellKey,
  shiftWeekKey,
} from '../lib/scheduleUtils';

interface ScheduleGridProps {
  mode: 'general_admin' | 'branch_admin' | 'partner' | 'student';
  weekKey: string;
  onWeekChange: (newWeekKey: string) => void;
  slotConfig: SlotConfig | null;
  weekSchedule: WeekSchedule | null;
  branchStudents?: UserProfile[];
  currentUserUid?: string;
  onToggleCellCapacity?: (day: DayOfWeek, hour: HourSlot, count: 0 | 1 | 2) => Promise<void>;
  onAssignPermanent?: (
    day: DayOfWeek,
    hour: HourSlot,
    slotIndex: 1 | 2,
    student: UserProfile | null
  ) => Promise<void>;
  onStudentBookSlot?: (day: DayOfWeek, hour: HourSlot, slotIndex: 1 | 2) => Promise<void>;
  onStudentCancelSlot?: (day: DayOfWeek, hour: HourSlot, slotIndex: 1 | 2, bookingId: string) => Promise<void>;
  onAdminClearWeeklyBooking?: (day: DayOfWeek, hour: HourSlot, slotIndex: 1 | 2, bookingId: string) => Promise<void>;
}

export const ScheduleGrid: React.FC<ScheduleGridProps> = ({
  mode,
  weekKey,
  onWeekChange,
  slotConfig,
  weekSchedule,
  branchStudents = [],
  currentUserUid,
  onToggleCellCapacity,
  onAssignPermanent,
  onStudentBookSlot,
  onStudentCancelSlot,
  onAdminClearWeeklyBooking,
}) => {
  const [assignModal, setAssignModal] = useState<{
    day: DayOfWeek;
    hour: HourSlot;
    slotIndex: 1 | 2;
  } | null>(null);
  const [selectedStudentUid, setSelectedStudentUid] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const getCell = (day: DayOfWeek, hour: HourSlot): SlotCellConfig => {
    const key = makeCellKey(day, hour);
    return (
      slotConfig?.slots?.[key] || {
        enabledCount: 2,
        permanent1: null,
        permanent2: null,
      }
    );
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal || !onAssignPermanent) return;
    const student = branchStudents.find((s) => s.uid === selectedStudentUid) || null;
    if (!student) return;
    const k = `${assignModal.day}_${assignModal.hour}_${assignModal.slotIndex}`;
    setBusyKey(k);
    try {
      await onAssignPermanent(assignModal.day, assignModal.hour, assignModal.slotIndex, student);
      setAssignModal(null);
      setSelectedStudentUid('');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
      {/* Week Header Bar */}
      <div className="px-4 sm:px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[#1C1917]">
            Horario general · Lunes a Viernes (08:00 – 16:00)
          </h3>
          <p className="text-xs text-[#5C564F] mt-0.5">
            2 cupos por sesión · 30 min libres entre sesiones · Almuerzo libre 12:00 – 13:30
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onWeekChange(shiftWeekKey(weekKey, -1))}
            className="p-2 border border-[#E5E0D8] bg-white rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
            aria-label="Semana anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#E5E0D8] rounded-lg whitespace-nowrap">
            {formatWeekRangeLabel(weekKey)}
          </span>
          <button
            type="button"
            onClick={() => onWeekChange(shiftWeekKey(weekKey, 1))}
            className="p-2 border border-[#E5E0D8] bg-white rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
            aria-label="Semana siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Responsive Grid */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E5E0D8] bg-[#FAF8F4]/60 text-xs text-[#5C564F]">
              <th className="py-3 px-4 font-semibold w-44">Bloque horario</th>
              {DAYS_OF_WEEK.map((d, idx) => (
                <th key={d.key} className="py-3 px-3 font-semibold border-l border-[#E5E0D8]">
                  <span className="text-[#1C1917]">{d.label}</span>
                  <span className="ml-2 font-mono tabular-nums text-[11px] text-[#5C564F]">
                    {getDayDateInWeek(weekKey, idx)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E0D8]">
            {SCHEDULE_TIMELINE.map((row) => {
              if (row.type === 'break' || row.type === 'lunch') {
                return (
                  <tr
                    key={row.id}
                    className={row.type === 'lunch' ? 'bg-amber-50/50' : 'bg-[#FAF8F4]/70'}
                  >
                    <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-[#5C564F]">
                      {row.timeRange}
                    </td>
                    <td
                      colSpan={5}
                      className="py-2.5 px-4 border-l border-[#E5E0D8] text-xs font-medium text-[#5C564F] text-center"
                    >
                      {row.label}
                    </td>
                  </tr>
                );
              }

              const hour = row.hourSlot!;
              return (
                <tr key={row.id} className="align-top">
                  <td className="py-4 px-4 bg-[#FAF8F4]/30">
                    <p className="text-xs font-mono tabular-nums font-semibold text-[#1C1917]">
                      {row.timeRange}
                    </p>
                    <p className="text-[11px] text-[#5C564F] mt-0.5">{row.label}</p>
                  </td>

                  {DAYS_OF_WEEK.map((d) => {
                    const cell = getCell(d.key, hour);
                    const slotIndexes: (1 | 2)[] = [1, 2];

                    return (
                      <td
                        key={d.key}
                        className="py-3 px-3 border-l border-[#E5E0D8] space-y-2 min-w-[140px]"
                      >
                        {mode === 'branch_admin' && onToggleCellCapacity && (
                          <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-[#E5E0D8]/70">
                            <span className="text-[11px] text-[#5C564F] flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              Cupos:
                            </span>
                            <div className="flex items-center gap-1">
                              {([0, 1, 2] as const).map((cap) => (
                                <button
                                  key={cap}
                                  type="button"
                                  disabled={busyKey === `${d.key}_${hour}_cap`}
                                  onClick={async () => {
                                    setBusyKey(`${d.key}_${hour}_cap`);
                                    try {
                                      await onToggleCellCapacity(d.key, hour, cap);
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className={`px-1.5 py-0.5 text-[11px] font-mono rounded cursor-pointer transition-colors ${
                                    cell.enabledCount === cap
                                      ? 'bg-[#1C1917] text-white'
                                      : 'bg-[#FAF8F4] text-[#5C564F] hover:bg-[#EBE6DF]'
                                  }`}
                                >
                                  {cap}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {slotIndexes.map((idx) => {
                          const isEnabled = idx <= cell.enabledCount;
                          const perm = idx === 1 ? cell.permanent1 : cell.permanent2;
                          const bookingKey = makeBookingKey(d.key, hour, idx);
                          const weeklyBooking = weekSchedule?.bookings?.[bookingKey];
                          const actionKey = `${d.key}_${hour}_${idx}`;

                          if (!isEnabled && !perm) {
                            return (
                              <div
                                key={idx}
                                className="px-2.5 py-2 rounded-lg border border-dashed border-[#E5E0D8] bg-[#FAF8F4]/50 text-[11px] text-[#5C564F]"
                              >
                                Espacio {idx} deshabilitado
                              </div>
                            );
                          }

                          if (perm) {
                            const isMine = currentUserUid === perm.studentUid;
                            return (
                              <div
                                key={idx}
                                className={`px-2.5 py-2 rounded-lg border text-xs ${
                                  isMine
                                    ? 'bg-[#9F1239]/5 border-[#9F1239]/30'
                                    : 'bg-[#FAF8F4] border-[#E5E0D8]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C564F] mb-0.5">
                                  <span className="inline-flex items-center gap-1 font-medium text-[#1C1917]">
                                    <Lock className="w-3 h-3 text-[#9F1239]" />
                                    Permanente
                                  </span>
                                  {mode === 'branch_admin' && onAssignPermanent && (
                                    <button
                                      type="button"
                                      disabled={busyKey === actionKey}
                                      onClick={async () => {
                                        setBusyKey(actionKey);
                                        try {
                                          await onAssignPermanent(d.key, hour, idx, null);
                                        } finally {
                                          setBusyKey(null);
                                        }
                                      }}
                                      title="Liberar espacio permanente"
                                      className="text-[#5C564F] hover:text-red-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <p className="font-medium text-[#1C1917] truncate">
                                  {mode === 'student' && !isMine ? 'Cupo ocupado' : perm.studentName}
                                </p>
                                <p className="text-[11px] text-[#5C564F] truncate">
                                  {perm.instrument}
                                </p>
                              </div>
                            );
                          }

                          if (weeklyBooking) {
                            const isMine = currentUserUid === weeklyBooking.studentUid;
                            return (
                              <div
                                key={idx}
                                className={`px-2.5 py-2 rounded-lg border text-xs ${
                                  isMine
                                    ? 'bg-emerald-50 border-emerald-200'
                                    : 'bg-[#FAF8F4] border-[#E5E0D8]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[11px] text-[#5C564F] mb-0.5">
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                                    <UserCheck className="w-3 h-3" />
                                    {isMine ? 'Tu reserva' : 'Reservado'}
                                  </span>
                                  {mode === 'student' && isMine && onStudentCancelSlot && (
                                    <button
                                      type="button"
                                      disabled={busyKey === actionKey}
                                      onClick={async () => {
                                        setBusyKey(actionKey);
                                        try {
                                          await onStudentCancelSlot(
                                            d.key,
                                            hour,
                                            idx,
                                            weeklyBooking.bookingId
                                          );
                                        } finally {
                                          setBusyKey(null);
                                        }
                                      }}
                                      className="text-[11px] text-red-700 hover:underline cursor-pointer"
                                    >
                                      Cancelar
                                    </button>
                                  )}
                                  {mode === 'branch_admin' && onAdminClearWeeklyBooking && (
                                    <button
                                      type="button"
                                      disabled={busyKey === actionKey}
                                      onClick={async () => {
                                        setBusyKey(actionKey);
                                        try {
                                          await onAdminClearWeeklyBooking(
                                            d.key,
                                            hour,
                                            idx,
                                            weeklyBooking.bookingId
                                          );
                                        } finally {
                                          setBusyKey(null);
                                        }
                                      }}
                                      title="Liberar reserva semanal"
                                      className="text-[#5C564F] hover:text-red-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <p className="font-medium text-[#1C1917] truncate">
                                  {mode === 'student' && !isMine
                                    ? 'Cupo ocupado'
                                    : weeklyBooking.studentName}
                                </p>
                                <p className="text-[11px] text-[#5C564F] truncate">
                                  {weeklyBooking.instrument}
                                </p>
                              </div>
                            );
                          }

                          // Slot is FREE
                          return (
                            <div
                              key={idx}
                              className="px-2.5 py-2 rounded-lg border border-[#E5E0D8] bg-white flex flex-col gap-1.5"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-emerald-700 font-medium">
                                  Cupo {idx} libre
                                </span>
                              </div>
                              {mode === 'student' && onStudentBookSlot && (
                                <button
                                  type="button"
                                  disabled={busyKey === actionKey}
                                  onClick={async () => {
                                    setBusyKey(actionKey);
                                    try {
                                      await onStudentBookSlot(d.key, hour, idx);
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="w-full py-1 px-2 text-[11px] font-medium bg-[#9F1239] text-white rounded hover:bg-[#881337] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {busyKey === actionKey ? 'Reservando...' : 'Reservar cupo'}
                                </button>
                              )}
                              {mode === 'branch_admin' && onAssignPermanent && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignModal({ day: d.key, hour, slotIndex: idx });
                                    if (branchStudents.length > 0) {
                                      setSelectedStudentUid(branchStudents[0].uid);
                                    }
                                  }}
                                  className="inline-flex items-center justify-center gap-1 w-full py-1 px-2 text-[11px] font-medium border border-[#E5E0D8] text-[#1C1917] rounded hover:bg-[#FAF8F4] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  Fijar permanente
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Assign Permanent Student Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E5E0D8] rounded-2xl max-w-md w-full p-6">
            <h4 className="text-lg font-serif font-semibold text-[#1C1917] mb-1">
              Asignar cupo permanente
            </h4>
            <p className="text-xs text-[#5C564F] mb-4">
              Día {assignModal.day} · {assignModal.hour} · Espacio {assignModal.slotIndex}
            </p>

            {branchStudents.length === 0 ? (
              <div className="text-sm text-[#5C564F] mb-5">
                Aún no hay alumnos registrados en esta sucursal. Genera un código de invitación para alumno primero.
              </div>
            ) : (
              <form onSubmit={handleAssignSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                    Seleccionar alumno activo
                  </label>
                  <select
                    required
                    value={selectedStudentUid}
                    onChange={(e) => setSelectedStudentUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg"
                  >
                    {branchStudents.map((st) => (
                      <option key={st.uid} value={st.uid}>
                        {st.displayName} ({st.instrument})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignModal(null)}
                    className="px-4 py-2 text-xs font-medium border border-[#E5E0D8] rounded-lg cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyKey !== null}
                    className="px-4 py-2 text-xs font-medium bg-[#9F1239] text-white rounded-lg hover:bg-[#881337] cursor-pointer"
                  >
                    Confirmar cupo permanente
                  </button>
                </div>
              </form>
            )}

            {branchStudents.length === 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#E5E0D8] rounded-lg cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
