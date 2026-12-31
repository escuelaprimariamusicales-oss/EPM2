import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  MapPin,
  Music,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SolicitudAvailableSlot, SolicitudForm } from '../types';
import {
  DEFAULT_SOLICITUD_WOMPI_URL,
  formatHourSlotShort,
  getNextClassStartDate,
  getNextClassStartDateLabel,
  getNextPaymentDateLabel,
  resolveSolicitudImage,
  SOLICITUD_LOCATION_PHOTO_LABELS,
} from '../lib/solicitudFormDefaults';
import { sanitizeId } from '../lib/scheduleUtils';

interface SolicitudSlideFormProps {
  form: SolicitudForm;
  mode: 'preview' | 'public';
  activeSlide?: 0 | 1 | 2;
  onSlideChange?: (slide: 0 | 1 | 2) => void;
  logoUrl?: string;
}

interface CompletedEnrollmentInfo {
  folio: string;
  startDateLabel: string;
  hourLabel: string;
  checkoutUrl: string;
}

function buildDirectWompiCheckoutUrl(rawUrl?: string): string {
  const raw = (rawUrl || DEFAULT_SOLICITUD_WOMPI_URL).trim();
  const attrMatch = raw.match(/data-url-pago=["']([^"']+)["']/i);
  const candidate = attrMatch ? attrMatch[1].trim() : raw;
  if (!/^https?:\/\//i.test(candidate)) return DEFAULT_SOLICITUD_WOMPI_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.hostname.includes('wompi.sv') && parsed.searchParams.has('esWidget')) {
      parsed.searchParams.delete('esWidget');
    }
    return parsed.toString();
  } catch {
    return candidate;
  }
}

function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const getCompletionStorageKey = (branchId: string) =>
  `epm_solicitud_completed_${sanitizeId(branchId)}`;

function getNavigationType(): string {
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entries?.[0]?.type || 'navigate';
  } catch {
    return 'navigate';
  }
}

function readStoredCompletion(branchId: string): CompletedEnrollmentInfo | null {
  try {
    const histState = window.history.state as { epmSolicitudDone?: CompletedEnrollmentInfo } | null;
    if (histState?.epmSolicitudDone?.folio) {
      return histState.epmSolicitudDone;
    }
    const raw = window.sessionStorage.getItem(getCompletionStorageKey(branchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompletedEnrollmentInfo;
    return parsed?.folio ? parsed : null;
  } catch {
    return null;
  }
}

function clearStoredCompletion(branchId: string) {
  try {
    window.sessionStorage.removeItem(getCompletionStorageKey(branchId));
    const histState = window.history.state as Record<string, unknown> | null;
    if (histState && 'epmSolicitudDone' in histState) {
      const next = { ...histState };
      delete next.epmSolicitudDone;
      window.history.replaceState(next, '', window.location.href);
    }
  } catch {
    // ignore storage errors
  }
}

function saveStoredCompletion(branchId: string, info: CompletedEnrollmentInfo) {
  try {
    window.sessionStorage.setItem(getCompletionStorageKey(branchId), JSON.stringify(info));
    const histState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.replaceState(
      { ...histState, epmSolicitudDone: info },
      '',
      window.location.href
    );
  } catch {
    // ignore storage errors
  }
}

export const SolicitudSlideForm: React.FC<SolicitudSlideFormProps> = ({
  form,
  mode,
  activeSlide,
  onSlideChange,
  logoUrl = '/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png',
}) => {
  const [internalSlide, setInternalSlide] = useState<0 | 1 | 2>(0);
  const currentSlide = activeSlide ?? internalSlide;

  const goToSlide = (next: 0 | 1 | 2) => {
    if (onSlideChange) onSlideChange(next);
    else setInternalSlide(next);
  };

  const instruments =
    Array.isArray(form.slide1.instruments) && form.slide1.instruments.length > 0
      ? form.slide1.instruments
      : ['Guitarra', 'Teclado'];

  const [selectedInstrument, setSelectedInstrument] = useState<string>(instruments[0] || 'Guitarra');
  const [selectedSlots, setSelectedSlots] = useState<SolicitudAvailableSlot[]>([]);
  const [slotWarning, setSlotWarning] = useState<string | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const [studentName, setStudentName] = useState('');
  const [studentAge, setStudentAge] = useState('');
  const [phone, setPhone] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedEnrollment, setCompletedEnrollment] = useState<CompletedEnrollmentInfo | null>(
    () => {
      if (mode !== 'public' || typeof window === 'undefined') return null;
      const navType = getNavigationType();
      if (navType === 'back_forward') {
        return readStoredCompletion(form.branchId);
      }
      clearStoredCompletion(form.branchId);
      return null;
    }
  );

  useEffect(() => {
    if (mode !== 'public') return;
    const handlePageShow = (event: PageTransitionEvent) => {
      setSubmitting(false);
      if (event.persisted) {
        const stored = readStoredCompletion(form.branchId);
        if (stored) setCompletedEnrollment(stored);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [mode, form.branchId]);

  const effectiveInstrument = instruments.includes(selectedInstrument)
    ? selectedInstrument
    : instruments[0];

  const availableSlots = Array.isArray(form.slide2.availableSlots)
    ? form.slide2.availableSlots.filter((s) => s.freeCount > 0)
    : [];

  const locationPhotoItems = (Array.isArray(form.slide1.locationPhotos)
    ? form.slide1.locationPhotos
    : []
  )
    .map((src, idx) => ({
      src: (src || '').trim(),
      label: SOLICITUD_LOCATION_PHOTO_LABELS[idx] || `Foto ${idx + 1}`,
    }))
    .filter((item) => item.src.length > 0);

  useEffect(() => {
    if (lightboxIndex === null) return;
    if (locationPhotoItems.length === 0) {
      setLightboxIndex(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowLeft' && locationPhotoItems.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + locationPhotoItems.length) % locationPhotoItems.length
        );
      } else if (e.key === 'ArrowRight' && locationPhotoItems.length > 1) {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % locationPhotoItems.length));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, locationPhotoItems.length]);

  useEffect(() => {
    if (selectedSlots.length === 0) return;
    const validKeys = new Set(availableSlots.map((s) => `${s.day}_${s.hourSlot}`));
    const filtered = selectedSlots.filter((s) => validKeys.has(`${s.day}_${s.hourSlot}`));
    if (filtered.length !== selectedSlots.length) {
      setSelectedSlots(filtered);
      setSlotWarning(
        'Uno de los horarios que habías elegido acaba de ocuparse. Por favor selecciona otro espacio libre.'
      );
    }
  }, [availableSlots, selectedSlots]);

  const getEarliestSelectedSlot = (
    slots: SolicitudAvailableSlot[]
  ): { slot: SolicitudAvailableSlot; date: Date } | null => {
    if (slots.length === 0) return null;
    const toStartMinutes = (hourSlot: string) => {
      const startPart = (hourSlot.split('-')[0] || '08:00').trim();
      const [hStr, mStr] = startPart.split(':');
      return Number(hStr || 8) * 60 + Number(mStr || 0);
    };
    let best = {
      slot: slots[0],
      date: getNextClassStartDate(slots[0].day, slots[0].hourSlot),
      mins: toStartMinutes(slots[0].hourSlot),
    };
    for (let i = 1; i < slots.length; i += 1) {
      const s = slots[i];
      const d = getNextClassStartDate(s.day, s.hourSlot);
      const m = toStartMinutes(s.hourSlot);
      if (d.getTime() < best.date.getTime() || (d.getTime() === best.date.getTime() && m < best.mins)) {
        best = { slot: s, date: d, mins: m };
      }
    }
    return { slot: best.slot, date: best.date };
  };

  const earliestSelected = getEarliestSelectedSlot(selectedSlots);

  const handleToggleSlot = (slot: SolicitudAvailableSlot) => {
    const key = `${slot.day}_${slot.hourSlot}`;
    const alreadySelected = selectedSlots.some((s) => `${s.day}_${s.hourSlot}` === key);

    if (alreadySelected) {
      setSelectedSlots((prev) => prev.filter((s) => `${s.day}_${s.hourSlot}` !== key));
      setSlotWarning(null);
      return;
    }

    if (selectedSlots.length >= 2) {
      setSlotWarning('Solo puedes elegir un máximo de 2 horas por semana. Quita una para cambiarla.');
      return;
    }

    const next = [...selectedSlots, slot];
    setSelectedSlots(next);
    setSlotWarning(null);

    if (next.length === 1) {
      window.requestAnimationFrame(() => {
        nextButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        nextButtonRef.current?.focus({ preventScroll: true });
      });
    }
  };

  const handleNextFromSchedule = () => {
    if (selectedSlots.length === 1 && availableSlots.length >= 2) {
      setSlotWarning('Elije tu otra hora, cada alumno recibe 2 horas por semana');
      return;
    }
    if (selectedSlots.length === 0 && mode === 'public' && availableSlots.length >= 2) {
      setSlotWarning('Elige tus 2 horas por semana para continuar.');
      return;
    }
    setSlotWarning(null);
    goToSlide(2);
  };

  const handleRegisterAndUnlockPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const nextStartLabel = earliestSelected
      ? getNextClassStartDateLabel(earliestSelected.slot.day, earliestSelected.slot.hourSlot)
      : '';
    const nextHourLabel = earliestSelected
      ? formatHourSlotShort(earliestSelected.slot.hourSlot)
      : '';

    const checkoutUrl = buildDirectWompiCheckoutUrl(form.wompiUrl);

    if (mode === 'preview') {
      setCompletedEnrollment({
        folio: 'VISTA-PREVIA',
        startDateLabel: nextStartLabel,
        hourLabel: nextHourLabel,
        checkoutUrl,
      });
      return;
    }

    const cleanName = studentName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Ingresa el nombre completo del alumno.');
      return;
    }

    const parsedAge = Number(studentAge);
    if (!Number.isFinite(parsedAge) || parsedAge < 3 || parsedAge > 99) {
      setErrorMsg('Ingresa una edad válida entre 3 y 99 años.');
      return;
    }

    const cleanPhoneRaw = phone.trim();
    const phoneDigits = cleanPhoneRaw.replace(/\D/g, '');
    if (cleanPhoneRaw.length < 6 || phoneDigits.length < 6) {
      setErrorMsg('Ingresa un número de teléfono o WhatsApp válido (mínimo 6 dígitos).');
      return;
    }
    const safePhone = cleanPhoneRaw.slice(0, 30);

    const slotLabel =
      selectedSlots.length > 0
        ? selectedSlots.map((s) => `${s.dayLabel} ${formatHourSlotShort(s.hourSlot)}`).join(' y ')
        : 'Por confirmar';
    const nextPaymentLabel = earliestSelected
      ? getNextPaymentDateLabel(earliestSelected.date)
      : '';
    const isAfternoon = earliestSelected
      ? Number(earliestSelected.slot.hourSlot.split(':')[0]) >= 12
      : false;
    const prefix = sanitizeId(form.branchId).slice(0, 8).toUpperCase() || 'EPM';
    const folio = sanitizeId(`SOL_${prefix}_${Date.now()}`);
    const composedNotes = `[SOLICITUD 9:16] Horario elegido: ${slotLabel}${
      nextStartLabel ? ` · INICIO DE CLASES: ${nextStartLabel}` : ''
    }${nextPaymentLabel ? ` · Próximo pago: ${nextPaymentLabel}` : ''} · Pago inicial $24 ($16 quincenal / $32 mes)`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'pre_enrollments', folio), {
        id: folio,
        studentName: cleanName.slice(0, 100),
        studentAge: parsedAge,
        guardianName: (parsedAge >= 18 ? cleanName : 'Por confirmar').slice(0, 100),
        email: '',
        phone: safePhone,
        branchId: form.branchId,
        branchName: (form.branchName || 'Sucursal EPM').slice(0, 100),
        branchAdminUid: (form.branchAdminUid || '').slice(0, 128),
        instrument: effectiveInstrument.slice(0, 80),
        preferredShift: isAfternoon ? 'afternoon' : 'morning',
        notes: composedNotes.slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const completion: CompletedEnrollmentInfo = {
        folio,
        startDateLabel: nextStartLabel,
        hourLabel: nextHourLabel,
        checkoutUrl,
      };
      saveStoredCompletion(form.branchId, completion);
      setCompletedEnrollment(completion);
      setSubmitting(false);

      if (!isRunningInIframe()) {
        window.location.href = checkoutUrl;
      } else {
        try {
          if (window.top && window.top !== window.self) {
            window.top.location.href = checkoutUrl;
          }
        } catch {
          // Cross-origin iframe blocks top navigation; user can tap the visible Wompi link below
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos registrar tu solicitud. Intenta nuevamente.'
      );
      setSubmitting(false);
    }
  };

  const bgImage =
    currentSlide === 0
      ? resolveSolicitudImage(form.slide1.imageUrl, 1)
      : currentSlide === 1
        ? resolveSolicitudImage(form.slide2.imageUrl, 2)
        : resolveSolicitudImage(form.slide3.imageUrl, 3);

  return (
    <div
      className={`relative w-full aspect-[9/16] overflow-hidden bg-[#14110F] text-white flex flex-col justify-between shadow-2xl ${
        mode === 'preview' ? 'rounded-[28px] border border-epm-border' : 'rounded-none sm:rounded-[28px] sm:border sm:border-white/15'
      }`}
    >
      {/* Background Photo */}
      <img
        src={bgImage}
        alt={`Slide ${currentSlide + 1}`}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-500 saturate-[1.35] contrast-[1.12] brightness-[1.06]"
      />

      {/* Measured contrast scrims */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/62 via-black/28 to-black/82" />
      {currentSlide === 2 && (
        <div className="pointer-events-none absolute inset-0 bg-black/18" />
      )}

      {/* Top Story Progress Bars & Brand Header */}
      <div className="relative z-20 px-4 pt-3.5 pb-2 space-y-3 shrink-0">
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Pasos de inscripción">
          {([0, 1, 2] as const).map((idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === currentSlide}
              aria-label={`Ir al slide ${idx + 1}`}
              onClick={() => goToSlide(idx)}
              className="py-1 cursor-pointer focus-visible:outline-none"
            >
              <span
                className={`block h-1 rounded-full transition-all duration-300 ${
                  idx < currentSlide
                    ? 'bg-white'
                    : idx === currentSlide
                      ? 'bg-epm-accent'
                      : 'bg-white/30'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={logoUrl}
              alt="Logo EPM"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] font-serif font-semibold text-white truncate">
                Escuela Primaria Musical
              </p>
              <p className="text-[10px] text-white/75 truncate">
                {form.branchName}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-white/80 px-2 py-0.5 rounded-full bg-white/12 backdrop-blur-xs shrink-0">
            {currentSlide + 1} / 3
          </span>
        </div>
      </div>

      {/* Slide Body */}
      <div className="relative z-20 flex-1 min-h-0 px-4 sm:px-5 pb-4 pt-1 flex flex-col justify-end overflow-y-auto">
        {completedEnrollment ? (
          <div className="my-auto rounded-3xl bg-black/68 backdrop-blur-md border border-emerald-400/55 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 border border-emerald-300/60 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-300" />
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-widest text-emerald-300">
                Inscripción registrada
              </p>
              <h2 className="text-[22px] leading-snug font-serif font-semibold text-white">
                {completedEnrollment.startDateLabel ? (
                  <>
                    Gracias por inscribirte te esperamos este{' '}
                    <span className="text-amber-200">
                      {completedEnrollment.startDateLabel}
                    </span>
                  </>
                ) : (
                  'Gracias por inscribirte, te esperamos pronto en tu primera clase'
                )}
              </h2>
              {completedEnrollment.hourLabel && (
                <p className="text-xs text-white/85 font-mono tabular-nums">
                  {completedEnrollment.hourLabel}
                </p>
              )}
            </div>
            <div className="space-y-2 pt-1">
              <a
                href={completedEnrollment.checkoutUrl || buildDirectWompiCheckoutUrl(form.wompiUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#2B5BFF] hover:bg-[#1E47E6] text-white shadow-lg transition-colors whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>
                  {mode === 'preview'
                    ? 'Abrir pasarela Wompi (prueba)'
                    : 'Ir a pagar con Wompi'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>
              <p className="text-[11px] text-white/75 leading-snug">
                Folio:{' '}
                <span className="font-mono font-semibold text-white">
                  {completedEnrollment.folio}
                </span>
                <br />
                {mode === 'preview'
                  ? 'En vista previa no se guarda ni redirige automáticamente.'
                  : 'Si deseas realizar una nueva inscripción, actualiza esta página.'}
              </p>
            </div>
            {mode === 'preview' && (
              <button
                type="button"
                onClick={() => {
                  setCompletedEnrollment(null);
                  goToSlide(0);
                }}
                className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl bg-white text-[#181412] hover:bg-white/92 cursor-pointer"
              >
                Volver a vista previa
              </button>
            )}
          </div>
        ) : (
          <>
            {currentSlide === 0 && (
              <div className="space-y-2.5 sm:space-y-3 my-auto pt-1">
                <div className="space-y-1">
                  {form.slide1.eyebrow && (
                    <p className="text-[10.5px] font-medium uppercase tracking-widest text-white/80">
                      {form.slide1.eyebrow}
                    </p>
                  )}
                  <h2 className="text-[24px] sm:text-[27px] leading-[1.06] font-serif font-semibold text-white tracking-tight">
                    {form.slide1.title}
                  </h2>
                </div>

                {/* Instrument selection */}
                <div className="grid grid-cols-1 gap-2">
                  {instruments.map((inst) => {
                    const selected = effectiveInstrument === inst;
                    return (
                      <button
                        key={inst}
                        type="button"
                        onClick={() => setSelectedInstrument(inst)}
                        className={`w-full px-3.5 py-2.5 sm:py-3 rounded-2xl border backdrop-blur-md flex items-center justify-between gap-3 transition-all cursor-pointer text-left ${
                          selected
                            ? 'bg-epm-accent/95 border-white/70 text-white shadow-lg shadow-black/30'
                            : 'bg-black/45 border-white/25 text-white hover:bg-black/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              selected ? 'bg-white/20' : 'bg-white/12'
                            }`}
                          >
                            <Music className="w-4 h-4 text-white" />
                          </span>
                          <span className="text-[15px] font-semibold truncate">{inst}</span>
                        </div>
                        <span
                          className={`w-5.5 h-5.5 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-white text-epm-accent border-white'
                              : 'border-white/40 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Location Card */}
                <div className="rounded-2xl bg-black/52 backdrop-blur-md border border-white/20 p-2.5 sm:p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
                        {form.slide1.locationTitle || 'Ubicación'}
                      </p>
                      <p className="text-[11.5px] text-white/95 leading-snug mt-0.5">
                        {form.slide1.locationText}
                      </p>
                    </div>
                  </div>

                  {locationPhotoItems.length > 0 ? (
                    <div className="space-y-1 pl-6">
                      <div className="flex items-center gap-2">
                        {locationPhotoItems.map((item, idx) => (
                          <button
                            key={`${idx}_${item.label}`}
                            type="button"
                            onClick={() => setLightboxIndex(idx)}
                            aria-label={`Ampliar foto: ${item.label}`}
                            className="w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-xl overflow-hidden border border-white/35 hover:border-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 shrink-0 cursor-pointer transition-transform active:scale-95 bg-black/40"
                          >
                            <img
                              src={item.src}
                              alt={item.label}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover saturate-[1.35] contrast-[1.12] brightness-[1.06]"
                            />
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-white/65 tracking-wide">
                        Toca para ampliar
                      </p>
                    </div>
                  ) : (
                    mode === 'preview' && (
                      <div className="space-y-1 pl-6">
                        <div className="flex items-center gap-2">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="w-14 h-14 rounded-xl border border-dashed border-white/25 bg-white/6 flex items-center justify-center shrink-0"
                            >
                              <Camera className="w-4 h-4 text-white/40" />
                            </div>
                          ))}
                        </div>
                        <p className="text-[10px] text-white/55">
                          Sube hasta 3 fotos en Slide 1 · Toca para ampliar
                        </p>
                      </div>
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => goToSlide(1)}
                  className="w-full min-h-[44px] sm:min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-white text-[#181412] hover:bg-white/92 active:scale-[0.99] transition-all cursor-pointer shadow-lg"
                >
                  <span>Ver horarios disponibles</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}

            {currentSlide === 1 && (
              <div className="flex flex-col h-full min-h-0 pt-2 gap-3">
                <div className="space-y-1 shrink-0">
                  {form.slide2.eyebrow && (
                    <p className="text-[11px] font-medium uppercase tracking-widest text-white/80">
                      {form.slide2.eyebrow}
                    </p>
                  )}
                  <h2 className="text-[24px] leading-[1.1] font-serif font-semibold text-white tracking-tight">
                    {form.slide2.title}
                  </h2>
                  {form.slide2.subtitle && (
                    <p className="text-[11.5px] text-white/85 leading-snug">
                      {form.slide2.subtitle}
                    </p>
                  )}
                </div>

                {/* Dedicated Selection Counter */}
                <div className="px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] text-white/90 font-medium">
                    Horas seleccionadas por semana
                  </span>
                  <span
                    className={`text-[11px] font-semibold tabular-nums px-2.5 py-0.5 rounded-full border shrink-0 ${
                      selectedSlots.length === 2
                        ? 'bg-emerald-500/30 text-emerald-100 border-emerald-300/50'
                        : selectedSlots.length === 1
                          ? 'bg-amber-500/30 text-amber-100 border-amber-300/50'
                          : 'bg-white/12 text-white/85 border-white/20'
                    }`}
                  >
                    {selectedSlots.length} de 2
                  </span>
                </div>

                {/* Available Slots Table */}
                <div className="flex-1 min-h-0 rounded-2xl bg-black/58 backdrop-blur-md border border-white/20 overflow-hidden flex flex-col">
                  <div className="grid grid-cols-12 px-3 py-2 bg-white/10 border-b border-white/15 text-[10px] font-semibold uppercase tracking-wider text-white/80 shrink-0 items-center">
                    <span className="col-span-4">Día</span>
                    <span className="col-span-6">Horario libre</span>
                    <span className="col-span-2 text-right">Cupos</span>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-white/10">
                    {availableSlots.length === 0 ? (
                      <div className="p-5 text-center text-xs text-white/80 space-y-1.5">
                        <Calendar className="w-6 h-6 mx-auto text-white/50" />
                        <p className="font-medium text-white">
                          No hay espacios libres cargados todavía
                        </p>
                        <p className="text-[11px] text-white/70">
                          Puedes continuar y confirmar tu horario con la sucursal.
                        </p>
                      </div>
                    ) : (
                      availableSlots.map((slot) => {
                        const key = `${slot.day}_${slot.hourSlot}`;
                        const selectedIdx = selectedSlots.findIndex(
                          (s) => `${s.day}_${s.hourSlot}` === key
                        );
                        const isSelected = selectedIdx !== -1;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleToggleSlot(slot)}
                            className={`w-full grid grid-cols-12 items-center px-3 py-2.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-epm-accent text-white'
                                : 'hover:bg-white/10 text-white/95'
                            }`}
                          >
                            <span className="col-span-4 text-xs font-semibold truncate flex items-center gap-1.5">
                              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                              <span className="truncate">{slot.dayLabel}</span>
                            </span>
                            <span className="col-span-6 text-[11px] font-mono tabular-nums truncate">
                              {formatHourSlotShort(slot.hourSlot)}
                            </span>
                            <span className="col-span-2 text-right text-[11px] font-semibold tabular-nums">
                              {isSelected ? `#${selectedIdx + 1}` : slot.freeCount}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {slotWarning && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-xl bg-amber-500/25 border border-amber-300/60 text-[11px] font-medium text-amber-50 flex items-start gap-2 shrink-0 leading-snug"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
                    <span>{slotWarning}</span>
                  </div>
                )}

                {selectedSlots.length > 0 && (
                  <div className="space-y-1 shrink-0">
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSlots.map((slot, idx) => (
                        <button
                          key={`${slot.day}_${slot.hourSlot}`}
                          type="button"
                          onClick={() => handleToggleSlot(slot)}
                          className="px-2.5 py-1 rounded-xl bg-emerald-500/25 border border-emerald-300/45 text-[10.5px] text-emerald-50 inline-flex items-center gap-1.5 cursor-pointer hover:bg-emerald-500/35"
                        >
                          <span className="truncate">
                            <strong>{idx + 1}. {slot.dayLabel}</strong> · {formatHourSlotShort(slot.hourSlot)}
                          </span>
                          <X className="w-3 h-3 shrink-0 text-emerald-200" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-5 gap-2 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSlotWarning(null);
                      goToSlide(0);
                    }}
                    className="col-span-2 min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-xl bg-white/15 border border-white/25 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Atrás</span>
                  </button>
                  <button
                    ref={nextButtonRef}
                    type="button"
                    onClick={handleNextFromSchedule}
                    className={`col-span-3 min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-white text-[#181412] hover:bg-white/92 cursor-pointer transition-all focus-visible:outline-none ${
                      selectedSlots.length === 1
                        ? 'ring-2 ring-amber-300 shadow-lg shadow-amber-400/25'
                        : ''
                    }`}
                  >
                    <span>Siguiente</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {currentSlide === 2 && (
              <div className="flex flex-col justify-between gap-2.5 pt-1 my-auto">
                <div className="space-y-1">
                  {form.slide3.eyebrow && (
                    <p className="text-[10.5px] font-medium uppercase tracking-widest text-white/80">
                      {form.slide3.eyebrow}
                    </p>
                  )}
                  <h2 className="text-[22px] leading-[1.1] font-serif font-semibold text-white tracking-tight">
                    {form.slide3.title}
                  </h2>
                </div>

                {/* Pricing Info Card */}
                <div className="rounded-2xl bg-black/58 backdrop-blur-md border border-white/20 p-3 space-y-1 text-[11.5px] leading-snug">
                  <p className="text-white font-semibold">
                    {(() => {
                      const text = form.slide3.initialPaymentText || '';
                      const match = text.match(/(Para iniciar cancelas\s*\$\d+(?:\.\d+)?)/i);
                      if (!match || match.index === undefined) return text;
                      const start = match.index;
                      const end = start + match[1].length;
                      return (
                        <>
                          {text.slice(0, start)}
                          <span className="text-amber-200">{match[1]}</span>
                          {text.slice(end)}
                        </>
                      );
                    })()}
                  </p>
                  <p className="text-white/90">
                    {form.slide3.monthlyDetailText}
                  </p>
                  <p className="text-white font-semibold text-xs">
                    {form.slide3.totalMonthlyText}
                  </p>
                  <div className="pt-1.5 mt-1.5 border-t border-white/15 space-y-1">
                    {earliestSelected ? (
                      <>
                        <p className="text-[11px] font-semibold text-emerald-300 leading-snug">
                          INICIO DE CLASES:{' '}
                          <span className="text-white">
                            {getNextClassStartDateLabel(
                              earliestSelected.slot.day,
                              earliestSelected.slot.hourSlot
                            )}
                          </span>
                          <span className="text-emerald-200/90 font-normal">
                            {' '}· {formatHourSlotShort(earliestSelected.slot.hourSlot)}
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-amber-200 leading-snug">
                          Próximo pago:{' '}
                          <span className="text-white">
                            {getNextPaymentDateLabel(earliestSelected.date)}
                          </span>
                        </p>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => goToSlide(1)}
                        className="w-full text-left space-y-1 cursor-pointer group"
                      >
                        <p className="text-[11px] font-semibold text-emerald-300/90 group-hover:text-emerald-200 leading-snug">
                          INICIO DE CLASES:{' '}
                          <span className="underline font-normal text-white/85">
                            elige tu horario en el Slide 2
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-amber-200/90 group-hover:text-amber-100 leading-snug">
                          Próximo pago:{' '}
                          <span className="font-normal text-white/75">
                            se calculará al elegir horario (15 o 30)
                          </span>
                        </p>
                      </button>
                    )}
                  </div>
                </div>

                {/* Selection Pills Summary */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => goToSlide(0)}
                    className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 cursor-pointer"
                  >
                    {effectiveInstrument}
                  </button>
                  {selectedSlots.length > 0 ? (
                    selectedSlots.map((slot) => (
                      <button
                        key={`${slot.day}_${slot.hourSlot}`}
                        type="button"
                        onClick={() => goToSlide(1)}
                        className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 cursor-pointer"
                      >
                        {slot.dayLabel} · {formatHourSlotShort(slot.hourSlot)}
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={() => goToSlide(1)}
                      className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 cursor-pointer"
                    >
                      Elegir horario
                    </button>
                  )}
                </div>

                <form onSubmit={handleRegisterAndUnlockPayment} className="space-y-2.5">
                  {errorMsg && (
                    <div className="bg-red-950/85 border border-red-400/50 text-red-50 rounded-xl px-3 py-2 text-[11px]">
                      {errorMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10.5px] font-medium text-white/90 mb-0.5">
                        Nombre del alumno
                      </label>
                      <input
                        type="text"
                        required={mode === 'public'}
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="Ej. Sofía López"
                        className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl bg-white/95 text-[#181412] placeholder:text-[#78716C] border border-white/40 focus:outline-none focus:ring-2 focus:ring-epm-accent"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10.5px] font-medium text-white/90 mb-0.5">
                        Edad
                      </label>
                      <input
                        type="number"
                        required={mode === 'public'}
                        min={3}
                        max={99}
                        value={studentAge}
                        onChange={(e) => setStudentAge(e.target.value)}
                        placeholder="Ej. 10"
                        className="w-full min-h-[40px] px-2.5 py-2 text-xs rounded-xl bg-white/95 text-[#181412] placeholder:text-[#78716C] border border-white/40 tabular-nums focus:outline-none focus:ring-2 focus:ring-epm-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-medium text-white/90 mb-0.5">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      type="tel"
                      required={mode === 'public'}
                      minLength={6}
                      maxLength={30}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ej. 7123 4567"
                      className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl bg-white/95 text-[#181412] placeholder:text-[#78716C] border border-white/40 tabular-nums focus:outline-none focus:ring-2 focus:ring-epm-accent"
                    />
                  </div>

                  {form.slide3.noteText && (
                    <p className="text-[10.5px] text-white/80 leading-snug">
                      {form.slide3.noteText}
                    </p>
                  )}

                  <div className="grid grid-cols-5 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => goToSlide(1)}
                      className="col-span-1 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-white/15 border border-white/25 text-white hover:bg-white/25 cursor-pointer"
                      aria-label="Volver a horarios"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="col-span-4 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#2B5BFF] hover:bg-[#1E47E6] disabled:opacity-60 text-white shadow-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>
                        {submitting
                          ? 'Registrando y abriendo pago...'
                          : mode === 'preview'
                            ? 'Pagar con Wompi (Vista previa)'
                            : 'Pagar con Wompi'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}
      </div>

      {/* Location Photo Lightbox Viewer */}
      {lightboxIndex !== null && locationPhotoItems[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visor de fotos de ubicación"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
        >
          <div
            className="flex items-center justify-between gap-3 max-w-2xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-mono tabular-nums text-white/70">
                {lightboxIndex + 1} / {locationPhotoItems.length}
              </p>
              <p className="text-sm font-semibold text-white truncate">
                {locationPhotoItems[lightboxIndex].label}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Cerrar visor"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="relative flex-1 min-h-0 flex items-center justify-center my-4 max-w-3xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {locationPhotoItems.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + locationPhotoItems.length) % locationPhotoItems.length
                  )
                }
                aria-label="Foto anterior"
                className="absolute left-1 sm:left-3 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/30 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={locationPhotoItems[lightboxIndex].src}
              alt={locationPhotoItems[lightboxIndex].label}
              referrerPolicy="no-referrer"
              className="max-h-[72dvh] max-w-full rounded-2xl object-contain shadow-2xl saturate-[1.35] contrast-[1.12] brightness-[1.06]"
            />

            {locationPhotoItems.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % locationPhotoItems.length)
                }
                aria-label="Foto siguiente"
                className="absolute right-1 sm:right-3 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/30 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {locationPhotoItems.length > 1 && (
            <div
              className="flex items-center justify-center gap-2 max-w-md mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {locationPhotoItems.map((item, idx) => (
                <button
                  key={`${idx}_${item.label}`}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  aria-label={`Ver ${item.label}`}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 cursor-pointer transition-opacity ${
                    idx === lightboxIndex
                      ? 'border-white opacity-100'
                      : 'border-white/25 opacity-60 hover:opacity-90'
                  }`}
                >
                  <img
                    src={item.src}
                    alt={item.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover saturate-[1.35] contrast-[1.12] brightness-[1.06]"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
