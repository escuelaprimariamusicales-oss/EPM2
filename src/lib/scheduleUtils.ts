import {
  DailyIncome,
  DayOfWeek,
  DAYS_OF_WEEK,
  HourSlot,
  HOUR_SLOTS,
  PaymentSchedule,
  PermanentSlotHolder,
  SlotCellConfig,
  SlotConfig,
  UserProfile,
  WeekBookingEntry,
  WeekSchedule,
} from '../types';

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthKey(): string {
  return getTodayDateStr().slice(0, 7);
}

export type PeriodFilterMode = 'all' | 'day' | 'week' | 'month' | 'year' | 'range';

export function getWeekKeyFromDateStr(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return '';
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return getWeekKey(new Date(y, m - 1, d));
}

export function timestampToDateStr(ts: unknown): string {
  if (!ts) return '';
  let d: Date | null = null;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    d = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    d = new Date((ts as { seconds: number }).seconds * 1000);
  } else if (typeof ts === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(ts)) return ts.slice(0, 10);
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function matchesPeriodFilter(
  dateStr: string,
  mode: PeriodFilterMode,
  values: { day: string; week: string; month: string; year: string; rangeStart?: string; rangeEnd?: string }
): boolean {
  if (mode === 'all') return true;
  if (!dateStr) return false;
  const isoDate = dateStr.slice(0, 10);
  if (mode === 'day') return isoDate === values.day;
  if (mode === 'week') return getWeekKeyFromDateStr(dateStr) === values.week;
  if (mode === 'month') return dateStr.slice(0, 7) === values.month;
  if (mode === 'year') return dateStr.slice(0, 4) === values.year;
  if (mode === 'range') {
    const start = values.rangeStart || '';
    const end = values.rangeEnd || '';
    if (start && end) {
      const [lo, hi] = start <= end ? [start, end] : [end, start];
      return isoDate >= lo && isoDate <= hi;
    }
    if (start) return isoDate >= start;
    if (end) return isoDate <= end;
    return true;
  }
  return true;
}

export function getWeekKey(date: Date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMondayOfWeekKey(weekKey: string): Date {
  const [yearStr, weekStr] = weekKey.split('-W');
  const year = Number(yearStr);
  const week = Number(weekStr);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(jan4);
  mondayWeek1.setUTCDate(jan4.getUTCDate() - jan4Day + 1);
  const target = new Date(mondayWeek1);
  target.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7);
  return target;
}

export function shiftWeekKey(weekKey: string, deltaWeeks: number): string {
  const monday = getMondayOfWeekKey(weekKey);
  monday.setUTCDate(monday.getUTCDate() + deltaWeeks * 7);
  return getWeekKey(new Date(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate()));
}

export function formatWeekRangeLabel(weekKey: string): string {
  const monday = getMondayOfWeekKey(weekKey);
  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);
  const fmt = (d: Date) =>
    d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  return `${fmt(monday)} – ${fmt(friday)} (${weekKey})`;
}

export function getDayDateInWeek(weekKey: string, dayIndex: number): string {
  const monday = getMondayOfWeekKey(weekKey);
  const target = new Date(monday);
  target.setUTCDate(monday.getUTCDate() + dayIndex);
  return target.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

export function makeCellKey(day: DayOfWeek, hourSlot: HourSlot): string {
  return `${day}__${hourSlot}`;
}

export function makeBookingKey(day: DayOfWeek, hourSlot: HourSlot, slotIndex: 1 | 2): string {
  return `${day}__${hourSlot}__${slotIndex}`;
}

export function createDefaultSlotConfig(branchId: string, branchAdminUid: string): SlotConfig {
  const slots: Record<string, SlotCellConfig> = {};
  for (const d of DAYS_OF_WEEK) {
    for (const h of HOUR_SLOTS) {
      slots[makeCellKey(d.key, h)] = {
        enabledCount: 2,
        permanent1: null,
        permanent2: null,
      };
    }
  }
  return {
    branchId,
    branchAdminUid,
    slots,
    updatedAt: null,
  };
}

export const LEGACY_HOUR_SLOT_MAP: Record<string, HourSlot> = {
  '09:30-10:30': '09:00-10:00',
  '13:30-14:30': '13:00-14:00',
};

const MORNING_SLOTS: HourSlot[] = ['08:00-09:00', '09:00-10:00', '10:00-11:00', '11:00-12:00'];
const AFTERNOON_SLOTS: HourSlot[] = ['13:00-14:00', '14:00-15:00', '15:00-16:00'];

function getCandidateHoursForMigration(targetHour: HourSlot): HourSlot[] {
  const sameShift = MORNING_SLOTS.includes(targetHour) ? MORNING_SLOTS : AFTERNOON_SLOTS;
  const otherShift = MORNING_SLOTS.includes(targetHour) ? AFTERNOON_SLOTS : MORNING_SLOTS;
  return [
    targetHour,
    ...sameShift.filter((h) => h !== targetHour),
    ...otherShift,
  ];
}

/**
 * Reorganizes any legacy 30-min-break schedule slots (09:30-10:30, 13:30-14:30)
 * into the new continuous 7-hour daily schedule (08:00-12:00, 13:00-16:00)
 * without dropping or overwriting a single assigned permanent student.
 */
export function normalizeSlotConfig(raw: SlotConfig): { config: SlotConfig; migrated: boolean } {
  const rawSlots = raw.slots || {};
  const nextSlots: Record<string, SlotCellConfig> = {};
  let migrated = false;

  // 1. Seed all 5x7 valid cells, copying any existing non-legacy data verbatim
  for (const d of DAYS_OF_WEEK) {
    for (const h of HOUR_SLOTS) {
      const key = makeCellKey(d.key, h);
      const existing = rawSlots[key];
      if (existing) {
        nextSlots[key] = {
          enabledCount: existing.enabledCount ?? 2,
          permanent1: existing.permanent1 || null,
          permanent2: existing.permanent2 || null,
        };
      } else {
        nextSlots[key] = {
          enabledCount: 2,
          permanent1: null,
          permanent2: null,
        };
      }
    }
  }

  // 2. Migrate any legacy keys safely without overwriting existing holders
  const validHourSet = new Set<string>(HOUR_SLOTS);
  const validDaySet = new Set<string>(DAYS_OF_WEEK.map((d) => d.key));

  const placeHolder = (day: DayOfWeek, preferredHour: HourSlot, holder: PermanentSlotHolder) => {
    const candidates = getCandidateHoursForMigration(preferredHour);
    // Skip duplicate placement if student already occupies preferred cell
    const prefKey = makeCellKey(day, preferredHour);
    const prefCell = nextSlots[prefKey];
    if (
      prefCell?.permanent1?.studentUid === holder.studentUid ||
      prefCell?.permanent2?.studentUid === holder.studentUid
    ) {
      return;
    }

    for (const h of candidates) {
      const cKey = makeCellKey(day, h);
      const cell = nextSlots[cKey];
      if (!cell) continue;
      if (!cell.permanent1) {
        nextSlots[cKey] = {
          ...cell,
          enabledCount: cell.enabledCount < 1 ? 1 : cell.enabledCount,
          permanent1: holder,
        };
        return;
      }
      if (!cell.permanent2) {
        nextSlots[cKey] = {
          ...cell,
          enabledCount: cell.enabledCount < 2 ? 2 : cell.enabledCount,
          permanent2: holder,
        };
        return;
      }
    }
  };

  for (const [key, cell] of Object.entries(rawSlots)) {
    const [dayStr, hourStr] = key.split('__');
    if (!dayStr || !hourStr) continue;
    if (validHourSet.has(hourStr) && validDaySet.has(dayStr)) continue;

    migrated = true;
    if (!validDaySet.has(dayStr)) continue;
    const day = dayStr as DayOfWeek;
    const targetHour = LEGACY_HOUR_SLOT_MAP[hourStr];
    if (!targetHour) continue;

    const targetKey = makeCellKey(day, targetHour);
    const targetExisted = Boolean(rawSlots[targetKey]);
    if (!targetExisted && typeof cell?.enabledCount === 'number') {
      nextSlots[targetKey] = {
        ...nextSlots[targetKey],
        enabledCount: cell.enabledCount,
      };
    }

    if (cell?.permanent1) placeHolder(day, targetHour, cell.permanent1);
    if (cell?.permanent2) placeHolder(day, targetHour, cell.permanent2);
  }

  return {
    config: {
      branchId: raw.branchId,
      branchAdminUid: raw.branchAdminUid,
      slots: nextSlots,
      ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
    },
    migrated,
  };
}

/**
 * Reorganizes any legacy 30-min-break weekly bookings (09:30-10:30, 13:30-14:30)
 * into the new 7-hour daily schedule without losing any booked student.
 */
export function normalizeWeekSchedule(
  raw: WeekSchedule
): { schedule: WeekSchedule; migrated: boolean } {
  const rawBookings = raw.bookings || {};
  const nextBookings: Record<string, WeekBookingEntry> = {};
  const validHourSet = new Set<string>(HOUR_SLOTS);
  const validDaySet = new Set<string>(DAYS_OF_WEEK.map((d) => d.key));
  const legacyEntries: Array<{
    day: DayOfWeek;
    targetHour: HourSlot;
    slotIndex: 1 | 2;
    entry: WeekBookingEntry;
  }> = [];
  let migrated = false;

  // 1. Copy valid entries first
  for (const [key, entry] of Object.entries(rawBookings)) {
    if (!entry) continue;
    const [dayStr, hourStr, idxStr] = key.split('__');
    const slotIndex: 1 | 2 = idxStr === '2' ? 2 : 1;
    if (validDaySet.has(dayStr) && validHourSet.has(hourStr)) {
      nextBookings[key] = entry;
      continue;
    }

    migrated = true;
    const targetHour = LEGACY_HOUR_SLOT_MAP[hourStr];
    if (validDaySet.has(dayStr) && targetHour) {
      legacyEntries.push({
        day: dayStr as DayOfWeek,
        targetHour,
        slotIndex,
        entry,
      });
    }
  }

  // 2. Move legacy entries into target hour (or nearest free spot same day if occupied)
  for (const item of legacyEntries) {
    const preferredKey = makeBookingKey(item.day, item.targetHour, item.slotIndex);
    if (!nextBookings[preferredKey]) {
      nextBookings[preferredKey] = item.entry;
      continue;
    }
    const candidates = getCandidateHoursForMigration(item.targetHour);
    let placed = false;
    for (const h of candidates) {
      for (const idx of [1, 2] as const) {
        const bKey = makeBookingKey(item.day, h, idx);
        if (!nextBookings[bKey]) {
          nextBookings[bKey] = item.entry;
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
  }

  return {
    schedule: {
      id: raw.id,
      branchId: raw.branchId,
      weekKey: raw.weekKey,
      bookings: nextBookings,
      ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
    },
    migrated,
  };
}

export function generateBranchInviteCode(
  branchCodePrefix: string,
  role: 'branch_admin' | 'partner' | 'student'
): string {
  const cleanPrefix = branchCodePrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'EPM';
  const roleTag = role === 'branch_admin' ? 'ADM' : role === 'partner' ? 'SOC' : 'ALU';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `EPM-${cleanPrefix}-${roleTag}-${suffix}`;
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function formatCurrencyUSD(amount: number): string {
  return `${new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount)} USD`;
}

export async function compressImageFileToDataUrl(file: File | Blob, maxSize = 360, quality = 0.65): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el lienzo de compresión.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Error al leer la imagen seleccionada.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });
}

export interface StudentSolvencyResult {
  status: 'solvent' | 'upcoming' | 'overdue' | 'initial';
  label: string;
  detail: string;
  schedule: PaymentSchedule;
  monthPayments: DailyIncome[];
  lastPayment: DailyIncome | null;
}

export function evaluateStudentSolvency(
  student: UserProfile,
  incomes: DailyIncome[],
  now: Date = new Date()
): StudentSolvencyResult {
  const schedule: PaymentSchedule = student.paymentSchedule || 'biweekly_15_30';
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const cut30 = Math.min(30, lastDayOfMonth);
  const nameLower = student.displayName.trim().toLowerCase();

  const studentPayments = incomes
    .filter((inc) => {
      if (inc.studentUid && inc.studentUid === student.uid) return true;
      if (
        !inc.studentUid &&
        (inc.category === 'tuition' || inc.category === 'enrollment') &&
        nameLower.length >= 3 &&
        inc.concept.toLowerCase().includes(nameLower)
      ) {
        return true;
      }
      return false;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const monthPayments = studentPayments.filter((inc) => inc.date.startsWith(ym));
  const lastPayment = studentPayments[0] || null;

  if (!lastPayment) {
    return {
      status: 'initial',
      label: 'Pago INICIAL',
      detail:
        'Sin pagos registrados en la base de datos. Haz clic aquí para ir a Registrar Ingreso ($8.00 USD).',
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  if (schedule === 'day_15') {
    if (monthPayments.length >= 1) {
      const latest = monthPayments[0];
      return {
        status: 'solvent',
        label: 'Solvente',
        detail: `Pago registrado el ${latest.date} (${formatCurrencyUSD(latest.amount)}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day > 15) {
      return {
        status: 'overdue',
        label: 'Alerta de impago',
        detail: `Ya pasó la fecha de corte (${ym}-15) y no existe registro de pago en la base de datos.`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day >= 10) {
      const daysLeft = 15 - day;
      return {
        status: 'upcoming',
        label: 'Alerta de pago próximo',
        detail:
          daysLeft === 0
            ? `Hoy vence el corte del día 15 (${ym}-15) y aún no hay pago registrado.`
            : `Corte próximo el ${ym}-15 (faltan ${daysLeft} día${daysLeft === 1 ? '' : 's'}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    return {
      status: 'solvent',
      label: 'Vigente',
      detail: `Sin adeudos vencidos; próximo corte mensual el ${ym}-15.`,
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  if (schedule === 'day_30') {
    if (monthPayments.length >= 1) {
      const latest = monthPayments[0];
      return {
        status: 'solvent',
        label: 'Solvente',
        detail: `Pago registrado el ${latest.date} (${formatCurrencyUSD(latest.amount)}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day > cut30) {
      return {
        status: 'overdue',
        label: 'Alerta de impago',
        detail: `Ya pasó la fecha de corte (${ym}-${cut30}) y no existe registro de pago en la base de datos.`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day >= cut30 - 5) {
      const daysLeft = cut30 - day;
      return {
        status: 'upcoming',
        label: 'Alerta de pago próximo',
        detail:
          daysLeft === 0
            ? `Hoy vence el corte del día ${cut30} (${ym}-${cut30}) y aún no hay pago registrado.`
            : `Corte próximo el ${ym}-${cut30} (faltan ${daysLeft} día${daysLeft === 1 ? '' : 's'}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    return {
      status: 'solvent',
      label: 'Vigente',
      detail: `Sin adeudos vencidos; próximo corte mensual el ${ym}-${cut30}.`,
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  // Quincenal: 15 y 30 de cada mes
  if (day <= 15) {
    if (monthPayments.length >= 1) {
      const latest = monthPayments[0];
      return {
        status: 'solvent',
        label: 'Solvente',
        detail: `1ª quincena cubierta el ${latest.date} (${formatCurrencyUSD(latest.amount)}). Siguiente corte: ${ym}-${cut30}.`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day >= 10) {
      const daysLeft = 15 - day;
      return {
        status: 'upcoming',
        label: 'Alerta de pago próximo',
        detail:
          daysLeft === 0
            ? `Hoy es fecha de corte quincenal (${ym}-15) y no hay pago registrado.`
            : `Próximo pago el ${ym}-15 (faltan ${daysLeft} día${daysLeft === 1 ? '' : 's'}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    return {
      status: 'solvent',
      label: 'Vigente',
      detail: `Al corriente; primer corte del mes el ${ym}-15.`,
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  // day > 15
  if (monthPayments.length === 0) {
    return {
      status: 'overdue',
      label: 'Alerta de impago',
      detail: `Ya pasó el corte del ${ym}-15 y no hay ningún pago registrado en la base de datos este mes.`,
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  if (monthPayments.length === 1) {
    if (day > cut30) {
      return {
        status: 'overdue',
        label: 'Alerta de impago',
        detail: `Ya pasó el corte del ${ym}-${cut30} y falta registrar el segundo pago quincenal.`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    if (day >= cut30 - 5) {
      const daysLeft = cut30 - day;
      return {
        status: 'upcoming',
        label: 'Alerta de pago próximo',
        detail:
          daysLeft === 0
            ? `Hoy vence el corte del ${ym}-${cut30} y falta registrar el pago de segunda quincena.`
            : `Próximo pago de fin de mes el ${ym}-${cut30} (faltan ${daysLeft} día${daysLeft === 1 ? '' : 's'}).`,
        schedule,
        monthPayments,
        lastPayment,
      };
    }
    return {
      status: 'solvent',
      label: 'Solvente',
      detail: `1ª quincena pagada el ${monthPayments[0].date}. Siguiente corte: ${ym}-${cut30}.`,
      schedule,
      monthPayments,
      lastPayment,
    };
  }

  const latest = monthPayments[0];
  return {
    status: 'solvent',
    label: 'Solvente',
    detail: `Pagos del mes al día (${monthPayments.length} registros; último el ${latest.date}).`,
    schedule,
    monthPayments,
    lastPayment,
  };
}

export function isOnlineBranch(
  branchOrName?: { name?: string; codePrefix?: string } | string | null
): boolean {
  if (!branchOrName) return false;
  if (typeof branchOrName === 'string') {
    const clean = branchOrName.trim().toUpperCase().replace(/\s+/g, ' ');
    return clean.includes('EPM ONLINE') || clean === 'EPMONLINE';
  }
  const nameClean = (branchOrName.name || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const prefixClean = (branchOrName.codePrefix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (
    nameClean.includes('EPM ONLINE') ||
    prefixClean === 'EPMONLINE' ||
    prefixClean === 'ONLINE'
  );
}

export function getOnlineClassOrder(moduleNumber: number, weekNumber: number): number {
  return (moduleNumber - 1) * 4 + weekNumber;
}

export function makeOnlineClassDocId(
  branchId: string,
  moduleNumber: number,
  weekNumber: number
): string {
  return sanitizeId(`${branchId}_M${String(moduleNumber).padStart(2, '0')}_W${weekNumber}`);
}

export function makeOnlineSubmissionDocId(
  studentUid: string,
  moduleNumber: number,
  weekNumber: number
): string {
  return `${studentUid}_M${String(moduleNumber).padStart(2, '0')}_W${weekNumber}`.slice(0, 150);
}

export function computeMaxUnlockedOnlineClassOrder(
  submissionsByOrder: Map<
    number,
    { activitySubmitted: boolean; evaluationSubmitted: boolean; status: string }
  >
): number {
  let maxUnlocked = 1;
  for (let order = 1; order <= 47; order++) {
    const sub = submissionsByOrder.get(order);
    const completed =
      !!sub &&
      ((sub.activitySubmitted && sub.evaluationSubmitted) || sub.status === 'approved');
    if (!completed) break;
    maxUnlocked = order + 1;
  }
  for (const [order, sub] of submissionsByOrder.entries()) {
    const completed =
      (sub.activitySubmitted && sub.evaluationSubmitted) || sub.status === 'approved';
    if (completed && order + 1 > maxUnlocked) {
      maxUnlocked = Math.min(48, order + 1);
    }
  }
  return maxUnlocked;
}

export function parseVideoEmbedUrl(
  rawUrl: string
): { type: 'youtube' | 'vimeo' | 'drive' | 'direct' | 'external'; embedUrl: string } | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;

  // YouTube
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
  );
  if (ytMatch && ytMatch[1]) {
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
    };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  // Google Drive preview
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return {
      type: 'drive',
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
    };
  }

  // Direct MP4 / WebM / Ogg
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return { type: 'direct', embedUrl: url };
  }

  return { type: 'external', embedUrl: url };
}


