import {
  DayOfWeek,
  DAYS_OF_WEEK,
  HOUR_SLOTS,
  SlotConfig,
  SolicitudAvailableSlot,
  SolicitudForm,
  WeekSchedule,
} from '../types';
import { getWeekKey, makeBookingKey, makeCellKey } from './scheduleUtils';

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
  const result: SolicitudAvailableSlot[] = [];

  for (const day of DAYS_OF_WEEK) {
    for (const hourSlot of HOUR_SLOTS) {
      const cell = slotConfig?.slots?.[makeCellKey(day.key, hourSlot)] || {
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
        const weeklyBooking = weekSchedule?.bookings?.[makeBookingKey(day.key, hourSlot, slotIndex)];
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
