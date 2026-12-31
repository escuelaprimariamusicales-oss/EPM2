import { doc, getDoc, serverTimestamp, updateDoc, WriteBatch } from 'firebase/firestore';
import {
  DayOfWeek,
  DAYS_OF_WEEK,
  HourSlot,
  HOUR_SLOTS,
  SlotConfig,
  SolicitudAvailableSlot,
  SolicitudForm,
  WeekSchedule,
} from '../types';
import { db } from './firebase';
import {
  createDefaultSlotConfig,
  getWeekKey,
  LEGACY_HOUR_SLOT_MAP,
  makeBookingKey,
  makeCellKey,
  normalizeSlotConfig,
  normalizeWeekSchedule,
  sanitizeId,
} from './scheduleUtils';

import slideInstrumentsImg from '../assets/images/solicitud_slide_instruments_1798662505308.jpg';
import slideScheduleImg from '../assets/images/solicitud_slide_schedule_1798662508730.jpg';
import slideEnrollImg from '../assets/images/solicitud_slide_enroll_1798662506537.jpg';

export const DEFAULT_SOLICITUD_WOMPI_URL =
  'https://pagos.wompi.sv/IntentoPago/Redirect?id=8e7b2bac-6f5e-4bf2-aabc-de170cf2d370&esWidget=1';

export const BUILTIN_SOLICITUD_IMAGES: Record<string, string> = {
  'builtin:solicitud_slide1': slideInstrumentsImg,
  'builtin:solicitud_slide2': slideScheduleImg,
  'builtin:solicitud_slide3': slideEnrollImg,
};

export const SOLICITUD_LOCATION_PHOTO_LABELS = [
  'Fachada o entrada',
  'Espacio de práctica',
  'Referencia de la cuadra',
] as const;

export const SOLICITUD_LOCATION_PHOTO_HINTS = [
  'Fachada o entrada de la plaza/local',
  'Espacio de práctica o instrumentos',
  'Vista de referencia de la cuadra',
] as const;

export const MAX_SOLICITUD_LOCATION_PHOTO_LENGTH = 108000;

export async function compressSolicitudPhotoToDataUrl(
  file: File | Blob,
  maxSize = 720,
  quality = 0.68
): Promise<string> {
  const encodeOnce = (
    img: HTMLImageElement,
    targetMax: number,
    q: number,
    mime: string
  ): string => {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, targetMax / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el lienzo de compresión.');
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, q);
  };

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const attempts: Array<[number, number]> = [
            [maxSize, quality],
            [640, 0.62],
            [560, 0.56],
            [480, 0.5],
          ];
          const preferredMimes = ['image/webp', 'image/jpeg'];
          for (const [size, q] of attempts) {
            for (const mime of preferredMimes) {
              const out = encodeOnce(img, size, q, mime);
              if (mime === 'image/webp' && !out.startsWith('data:image/webp')) {
                continue;
              }
              if (out.length <= MAX_SOLICITUD_LOCATION_PHOTO_LENGTH) {
                resolve(out);
                return;
              }
            }
          }
          reject(
            new Error('La imagen es demasiado pesada. Intenta con otra foto o pega un enlace URL.')
          );
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Error al leer la imagen seleccionada.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });
}

export function resolveSolicitudImage(imageUrl?: string, fallbackSlide: 1 | 2 | 3 = 1): string {
  const clean = (imageUrl || '').trim();
  if (!clean) {
    return BUILTIN_SOLICITUD_IMAGES[`builtin:solicitud_slide${fallbackSlide}`];
  }
  return BUILTIN_SOLICITUD_IMAGES[clean] || clean;
}

export function computeAvailableSlotsFromSchedule(
  slotConfig: SlotConfig | null,
  weekSchedule: WeekSchedule | null
): SolicitudAvailableSlot[] {
  const normalizedConfig = slotConfig ? normalizeSlotConfig(slotConfig).config : null;
  const normalizedWeek = weekSchedule ? normalizeWeekSchedule(weekSchedule).schedule : null;
  const result: SolicitudAvailableSlot[] = [];

  for (const day of DAYS_OF_WEEK) {
    for (const hourSlot of HOUR_SLOTS) {
      const cell = normalizedConfig?.slots?.[makeCellKey(day.key, hourSlot)] || {
        enabledCount: 2 as const,
        permanent1: null,
        permanent2: null,
      };
      const enabledCount = cell.enabledCount ?? 2;
      if (enabledCount <= 0) continue;

      let freeCount = 0;
      for (const slotIndex of [1, 2] as const) {
        if (slotIndex > enabledCount) continue;
        const permHolder = slotIndex === 1 ? cell.permanent1 : cell.permanent2;
        const weeklyBooking =
          normalizedWeek?.bookings?.[makeBookingKey(day.key, hourSlot, slotIndex)];
        if (!permHolder && !weeklyBooking) {
          freeCount += 1;
        }
      }

      if (freeCount > 0) {
        result.push({
          day: day.key,
          dayLabel: day.label,
          hourSlot,
          freeCount,
        });
      }
    }
  }

  return result;
}

export function createDefaultSolicitudForm(
  branchId: string,
  branchName: string,
  branchAdminUid: string,
  slotConfig: SlotConfig | null = null,
  weekSchedule: WeekSchedule | null = null,
  weekKey: string = getWeekKey()
): SolicitudForm {
  return {
    branchId,
    branchName,
    branchAdminUid,
    isPublished: false,
    wompiUrl: DEFAULT_SOLICITUD_WOMPI_URL,
    slide1: {
      imageUrl: 'builtin:solicitud_slide1',
      eyebrow: 'Inscripción Electrónica',
      title: 'Elige tu instrumento',
      locationTitle: 'Ubicación',
      locationText:
        'La Plaza Nueva Santiago Nonualco (en la cuadra entre Iglesia El Calvario y La Despensa Familiar)',
      instruments: ['Guitarra', 'Teclado'],
      locationPhotos: ['', '', ''],
    },
    slide2: {
      imageUrl: 'builtin:solicitud_slide2',
      eyebrow: 'Horarios Disponibles',
      title: 'Elige tu horario de clases',
      subtitle: 'Selecciona uno de los espacios libres de la sucursal para apartar tu turno.',
      weekKey,
      availableSlots: computeAvailableSlotsFromSchedule(slotConfig, weekSchedule),
    },
    slide3: {
      imageUrl: 'builtin:solicitud_slide3',
      eyebrow: 'Inversión y Registro',
      title: 'Completa tu inscripción',
      initialPaymentText:
        'Para iniciar cancelas $24, eso cubre la matrícula + las primeras clases.',
      monthlyDetailText:
        'Luego los pagos quedan $16 cada 15 y 30 de mes.',
      totalMonthlyText: 'Haciendo un total de $32 en el mes',
      noteText:
        'Completa tus datos y presiona el botón de pago con Wompi para enviar tu preinscripción.',
    },
  };
}

export function buildSolicitudShareUrl(branchId: string): string {
  if (typeof window === 'undefined') return `/?solicitud=${encodeURIComponent(branchId)}`;
  return `${window.location.origin}/?solicitud=${encodeURIComponent(branchId)}`;
}

export function formatHourSlotShort(hourSlot: string): string {
  const [start, end] = hourSlot.split('-');
  if (!start || !end) return hourSlot;
  const fmt = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${mStr || '00'} ${suffix}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

const DAY_TO_JS_INDEX: Record<DayOfWeek, number> = {
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
};

function formatSpanishDateLabel(date: Date): string {
  const formatted = date.toLocaleDateString('es-SV', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/**
 * Returns the nearest upcoming Date matching the chosen weekday and hour slot.
 * If today matches the weekday and the slot start time has already passed,
 * advances to the following week.
 */
export function getNextClassStartDate(
  day: DayOfWeek,
  hourSlot: string,
  now: Date = new Date()
): Date {
  const targetDow = DAY_TO_JS_INDEX[day];
  let daysAhead = (targetDow - now.getDay() + 7) % 7;

  if (daysAhead === 0) {
    const startPart = (hourSlot.split('-')[0] || '08:00').trim();
    const [hStr, mStr] = startPart.split(':');
    const slotMinutes = Number(hStr || 8) * 60 + Number(mStr || 0);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    if (nowMinutes >= slotMinutes) {
      daysAhead = 7;
    }
  }

  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
}

export function getNextClassStartDateLabel(
  day: DayOfWeek,
  hourSlot: string,
  now: Date = new Date()
): string {
  return formatSpanishDateLabel(getNextClassStartDate(day, hourSlot, now));
}

/**
 * Returns the nearest upcoming 15th or 30th (28th/29th in February) strictly
 * after the provided class start date.
 */
export function getNextPaymentDateLabel(startDate: Date): string {
  const year = startDate.getFullYear();
  const month = startDate.getMonth();
  const dayOfMonth = startDate.getDate();

  let target: Date;
  if (dayOfMonth < 15) {
    target = new Date(year, month, 15);
  } else {
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    const secondCutoff = Math.min(30, lastDayOfMonth);
    if (dayOfMonth < secondCutoff) {
      target = new Date(year, month, secondCutoff);
    } else {
      target = new Date(year, month + 1, 15);
    }
  }

  return formatSpanishDateLabel(target);
}

export interface ParsedScheduleSlot {
  day: DayOfWeek;
  dayLabel: string;
  hourSlot: HourSlot;
}

function normalizeSlotText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseHourTokenTo24(hourStr: string, minStr: string, meridiem?: string): string {
  let h = Number(hourStr);
  const m = minStr || '00';
  if (meridiem) {
    const upper = meridiem.toUpperCase();
    if (upper === 'PM' && h < 12) h += 12;
    if (upper === 'AM' && h === 12) h = 0;
  }
  return `${String(h).padStart(2, '0')}:${m}`;
}

/**
 * Extracts up to 2 requested schedule slots from a pre-enrollment notes string
 * generated by the 9:16 Solicitudes form (e.g. "Horario elegido: Lunes 8:00 AM – 9:00 AM y Miércoles 3:00 PM – 4:00 PM").
 */
export function parseRequestedSlotsFromNotes(notes?: string): ParsedScheduleSlot[] {
  if (!notes) return [];
  const match = notes.match(/Horario elegido:\s*([^·]+)/i);
  const segment = match ? match[1].trim() : '';
  if (!segment || normalizeSlotText(segment).includes('por confirmar')) return [];

  const parts = segment.split(/\s+y\s+|,\s*/i);
  const results: ParsedScheduleSlot[] = [];

  for (const part of parts) {
    const cleanPart = normalizeSlotText(part.trim());
    const dayEntry = DAYS_OF_WEEK.find((d) => cleanPart.includes(normalizeSlotText(d.label)));
    if (!dayEntry) continue;

    const timeMatch = part.match(
      /(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i
    );
    if (!timeMatch) continue;

    const start24 = parseHourTokenTo24(timeMatch[1], timeMatch[2], timeMatch[3]);
    const end24 = parseHourTokenTo24(timeMatch[4], timeMatch[5], timeMatch[6]);
    const rawCandidate = `${start24}-${end24}`;
    const candidate = (LEGACY_HOUR_SLOT_MAP[rawCandidate] || rawCandidate) as HourSlot;
    if (!HOUR_SLOTS.includes(candidate)) continue;

    if (!results.some((r) => r.day === dayEntry.key && r.hourSlot === candidate)) {
      results.push({
        day: dayEntry.key,
        dayLabel: dayEntry.label,
        hourSlot: candidate,
      });
    }
  }

  return results.slice(0, 2);
}

/**
 * Reads the latest slot_configs/{branchId} and queues permanent slot assignments
 * (slot_configs + slot_bookings) into the provided WriteBatch for each free
 * slot requested in a pre-enrollment's notes.
 */
export async function applyPreEnrollmentSlotsToBatch(params: {
  batch: WriteBatch;
  branchId: string;
  branchAdminUid: string;
  studentUid: string;
  studentName: string;
  instrument: string;
  notes?: string;
}): Promise<{
  assignedLabels: string[];
  skippedLabels: string[];
  updatedSlotConfig: SlotConfig | null;
}> {
  const requestedSlots = parseRequestedSlotsFromNotes(params.notes);
  if (requestedSlots.length === 0) {
    return { assignedLabels: [], skippedLabels: [], updatedSlotConfig: null };
  }

  const slotConfigRef = doc(db, 'slot_configs', params.branchId);
  const snap = await getDoc(slotConfigRef);
  const rawBase: SlotConfig = snap.exists()
    ? (snap.data() as SlotConfig)
    : createDefaultSlotConfig(params.branchId, params.branchAdminUid);
  const { config: base } = normalizeSlotConfig(rawBase);

  const updatedSlots: SlotConfig['slots'] = { ...(base.slots || {}) };
  const assignedLabels: string[] = [];
  const skippedLabels: string[] = [];
  let changedConfig = false;
  const nowTs = Date.now();

  const holder = {
    studentUid: params.studentUid,
    studentName: params.studentName.trim().slice(0, 100),
    instrument: (params.instrument || 'Instrumento').slice(0, 80),
  };

  requestedSlots.forEach((slot, idx) => {
    const label = `${slot.dayLabel} ${formatHourSlotShort(slot.hourSlot)}`;
    const cellKey = makeCellKey(slot.day, slot.hourSlot);
    const cell = updatedSlots[cellKey] || {
      enabledCount: 2 as const,
      permanent1: null,
      permanent2: null,
    };

    // Idempotent check: student already holds a permanent spot in this cell
    if (
      cell.permanent1?.studentUid === params.studentUid ||
      cell.permanent2?.studentUid === params.studentUid
    ) {
      assignedLabels.push(label);
      return;
    }

    const enabledCount = cell.enabledCount ?? 2;
    let slotIndex: 1 | 2 | null = null;
    if (enabledCount >= 1 && !cell.permanent1) {
      slotIndex = 1;
    } else if (enabledCount >= 2 && !cell.permanent2) {
      slotIndex = 2;
    }

    if (!slotIndex) {
      skippedLabels.push(label);
      return;
    }

    updatedSlots[cellKey] = {
      ...cell,
      enabledCount,
      permanent1: slotIndex === 1 ? holder : cell.permanent1 || null,
      permanent2: slotIndex === 2 ? holder : cell.permanent2 || null,
    };
    changedConfig = true;

    const bookingId = sanitizeId(
      `PERM_${params.branchId}_${slot.day}_${slot.hourSlot}_${slotIndex}_${nowTs}_${idx}`
    );
    params.batch.set(doc(db, 'slot_bookings', bookingId), {
      id: bookingId,
      branchId: params.branchId,
      branchAdminUid: (base.branchAdminUid || params.branchAdminUid || '').slice(0, 128),
      weekKey: 'PERMANENT',
      dayOfWeek: slot.day,
      hourSlot: slot.hourSlot,
      slotIndex,
      isPermanent: true,
      studentUid: params.studentUid,
      studentName: holder.studentName,
      instrument: holder.instrument,
      status: 'confirmed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    assignedLabels.push(label);
  });

  let nextSlotConfig: SlotConfig | null = null;
  if (changedConfig) {
    nextSlotConfig = {
      branchId: params.branchId,
      branchAdminUid: (base.branchAdminUid || params.branchAdminUid || '').slice(0, 128),
      slots: updatedSlots,
    };
    params.batch.set(slotConfigRef, {
      ...nextSlotConfig,
      updatedAt: serverTimestamp(),
    });
  }

  return { assignedLabels, skippedLabels, updatedSlotConfig: nextSlotConfig };
}

/**
 * Keeps solicitud_forms/{branchId}.slide2.availableSlots synchronized with the
 * latest live slot_configs and current-week week_schedules. Skips writes when
 * availability is unchanged to save Firestore quota. Zero student PII is written.
 */
export async function syncSolicitudAvailableSlots(
  branchId: string,
  slotConfigOverride?: SlotConfig | null,
  weekScheduleOverride?: WeekSchedule | null
): Promise<void> {
  if (!branchId) return;
  try {
    const formRef = doc(db, 'solicitud_forms', branchId);
    const formSnap = await getDoc(formRef);
    if (!formSnap.exists()) return;

    const currentWeekKey = getWeekKey();
    const [slotSnap, weekSnap] = await Promise.all([
      slotConfigOverride !== undefined
        ? Promise.resolve(null)
        : getDoc(doc(db, 'slot_configs', branchId)),
      weekScheduleOverride !== undefined
        ? Promise.resolve(null)
        : getDoc(doc(db, 'week_schedules', `${branchId}_${currentWeekKey}`)),
    ]);

    const effectiveSlotConfig =
      slotConfigOverride !== undefined
        ? slotConfigOverride
        : slotSnap && slotSnap.exists()
          ? (slotSnap.data() as SlotConfig)
          : null;
    const effectiveWeekSchedule =
      weekScheduleOverride !== undefined
        ? weekScheduleOverride
        : weekSnap && weekSnap.exists()
          ? (weekSnap.data() as WeekSchedule)
          : null;

    const freshSlots = computeAvailableSlotsFromSchedule(
      effectiveSlotConfig,
      effectiveWeekSchedule
    ).slice(0, 40);

    const existingData = formSnap.data() as SolicitudForm;
    const prevSlots = Array.isArray(existingData.slide2?.availableSlots)
      ? existingData.slide2.availableSlots
      : [];

    const sameWeek = existingData.slide2?.weekKey === currentWeekKey;
    const sameSlots =
      prevSlots.length === freshSlots.length &&
      prevSlots.every(
        (p, i) =>
          p.day === freshSlots[i].day &&
          p.hourSlot === freshSlots[i].hourSlot &&
          p.freeCount === freshSlots[i].freeCount
      );
    if (sameWeek && sameSlots) return;

    await updateDoc(formRef, {
      'slide2.weekKey': currentWeekKey.slice(0, 20),
      'slide2.availableSlots': freshSlots,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('No se pudieron sincronizar los horarios del formulario público:', err);
  }
}
