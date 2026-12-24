import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Handshake,
  KeyRound,
  MonitorPlay,
  Music,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Branch,
  DEFAULT_SITE_CONFIG,
  GENERAL_ADMIN_EMAIL,
  SiteLandingConfig,
  UserRole,
} from '../types';
import { isOnlineBranch, sanitizeId } from '../lib/scheduleUtils';

import {
  DEFAULT_ONLINE_COPY,
  DEFAULT_ONLINE_COURSE_SLIDES,
  DEFAULT_ONLINE_SITE_CONFIG,
  extractOnlineLandingState,
  resolveCourseSlideImage,
} from '../lib/onlineCourseSlides';

interface PublicLandingProps {
  onGoogleSignIn: (intendedRole: UserRole, preEnteredCode?: string) => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

const ONLINE_INSTRUMENTS = ['Teclado'] as const;

const WOMPI_ANNUAL_PAYMENT_URL =
  'https://pagos.wompi.sv/IntentoPago/Redirect?id=085f2269-7f45-41d9-8001-05cb8671f32b&esWidget=1';
const WOMPI_MONTHLY_PAYMENT_URL =
  'https://pagos.wompi.sv/IntentoPago/Redirect?id=e4b67a35-305d-4c07-8d0a-c9d9179faa64&esWidget=1';

const MONTHLY_FEATURES = [
  'Matrícula: $8',
  'Colegiatura mensual: $8',
  'Acceso mes a mes',
  'Módulos desbloqueables paso a paso',
  'Sin contratos a largo plazo',
];

const ANNUAL_FEATURES = [
  'Matrícula: $5 (¡Ahorra!)',
  'Colegiatura mensual: equivalente a $5/mes',
  'Pago único de $65 (Tasa Cero disponible)',
  'Acceso completo a los 12 módulos por 1 año',
  'Acceso 24/7 permanente',
];

const WompiPaymentOptions: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const monthlyWidgetRef = useRef<HTMLDivElement | null>(null);
  const annualWidgetRef = useRef<HTMLDivElement | null>(null);
  const [monthlyFallback, setMonthlyFallback] = useState(false);
  const [annualFallback, setAnnualFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Remove previously injected re-init scripts so one shared script scans both widgets together
    const previousScripts = document.querySelectorAll('script[data-epm-wompi-reinit="true"]');
    previousScripts.forEach((node) => node.remove());

    const script = document.createElement('script');
    script.src = 'https://pagos.wompi.sv/js/wompi.pagos.js';
    script.async = true;
    script.setAttribute('data-epm-wompi-reinit', 'true');
    container.appendChild(script);

    const timer = window.setTimeout(() => {
      if (monthlyWidgetRef.current && monthlyWidgetRef.current.childElementCount === 0) {
        setMonthlyFallback(true);
      }
      if (annualWidgetRef.current && annualWidgetRef.current.childElementCount === 0) {
        setAnnualFallback(true);
      }
    }, 2800);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={containerRef} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
      {/* Plan Mensual */}
      <div className="order-2 md:order-1 flex flex-col justify-between bg-epm-canvas border border-epm-border rounded-2xl p-4 sm:p-5">
        <div className="space-y-3">
          <div className="pb-3 border-b border-epm-border">
            <p className="text-xs font-semibold uppercase tracking-wider text-epm-muted">
              Plan Mensual
            </p>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-3xl font-serif font-semibold text-epm-ink tabular-nums">
                $8
              </span>
              <span className="text-sm text-epm-muted">/ mes</span>
            </div>
            <p className="text-xs text-epm-muted mt-0.5">
              Pago mensual flexible
            </p>
          </div>

          <ul className="space-y-2 text-xs sm:text-[13px] text-epm-ink/90">
            {MONTHLY_FEATURES.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-epm-muted shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-4 mt-4 border-t border-epm-border flex flex-col items-center gap-2">
          <div
            ref={monthlyWidgetRef}
            className="wompi_button_widget"
            data-url-pago={WOMPI_MONTHLY_PAYMENT_URL}
            data-render="widget"
          />
          {monthlyFallback && (
            <a
              href={WOMPI_MONTHLY_PAYMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-epm-ink text-white rounded-lg hover:bg-black transition-colors whitespace-nowrap"
            >
              <span>Pagar plan mensual</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
          )}
        </div>
      </div>

      {/* Plan Anual - Pago Único (Opción recomendada / Más conveniente) */}
      <div className="order-1 md:order-2 relative flex flex-col justify-between bg-white border-2 border-epm-accent rounded-2xl p-4 sm:p-5 shadow-md shadow-epm-accent/10">
        <div className="space-y-3">
          <div className="pb-3 border-b border-epm-accent/25">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-epm-accent">
                Plan Anual
              </p>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-epm-accent text-white px-2.5 py-0.5 rounded-full whitespace-nowrap">
                Más conveniente
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
              <span className="text-3xl font-serif font-semibold text-epm-ink tabular-nums">
                $65
              </span>
              <span className="text-xs font-semibold text-epm-accent">
                pago único
              </span>
            </div>
            <p className="text-xs font-medium text-epm-ink/80 mt-0.5">
              Tasa Cero / Facilidades de pago
            </p>
          </div>

          <ul className="space-y-2 text-xs sm:text-[13px] text-epm-ink">
            {ANNUAL_FEATURES.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-epm-accent shrink-0 mt-0.5" />
                <span className="font-medium">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-4 mt-4 border-t border-epm-accent/25 flex flex-col items-center gap-2">
          <p className="text-[11px] font-semibold text-epm-accent text-center">
            Mejor opción · Un solo pago con Tasa Cero disponible
          </p>
          <div
            ref={annualWidgetRef}
            className="wompi_button_widget"
            data-url-pago={WOMPI_ANNUAL_PAYMENT_URL}
            data-render="widget"
          />
          {annualFallback && (
            <a
              href={WOMPI_ANNUAL_PAYMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover transition-colors whitespace-nowrap"
            >
              <span>Pagar plan anual ($65)</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export const PublicLanding: React.FC<PublicLandingProps> = ({
  onGoogleSignIn,
  signingIn,
  authError,
}) => {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [preInviteCode, setPreInviteCode] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [slideIndex, setSlideIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteLandingConfig>(DEFAULT_ONLINE_SITE_CONFIG);

  // Inscripción Online modal state (exclusivo sucursal EPM ONLINE)
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineStudentName, setOnlineStudentName] = useState('');
  const [onlineStudentAge, setOnlineStudentAge] = useState('12');
  const [onlineGuardianName, setOnlineGuardianName] = useState('');
  const [onlineEmail, setOnlineEmail] = useState('');
  const [onlinePhone, setOnlinePhone] = useState('');
  const [onlineInstrument, setOnlineInstrument] = useState('Teclado');
  const [onlineNotes, setOnlineNotes] = useState('');
  const [onlineSubmitting, setOnlineSubmitting] = useState(false);
  const [onlineSubmitFolio, setOnlineSubmitFolio] = useState<string | null>(null);
  const [onlineSavedSummary, setOnlineSavedSummary] = useState<{
    studentName: string;
    instrument: string;
    phone: string;
  } | null>(null);
  const [onlineFormError, setOnlineFormError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'site_config', 'landing'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<SiteLandingConfig>;
          setSiteConfig(extractOnlineLandingState(data));
        } else {
          setSiteConfig(extractOnlineLandingState(null));
        }
      },
      () => {
        setSiteConfig(extractOnlineLandingState(null));
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'branches'), where('isActive', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Branch[] = [];
        snap.forEach((d) => list.push(d.data() as Branch));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setBranches(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'branches');
      }
    );
    return () => unsub();
  }, []);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const activeSlides =
    siteConfig.slides && siteConfig.slides.length > 0
      ? siteConfig.slides
      : DEFAULT_ONLINE_COURSE_SLIDES;
  const safeSlideIndex = slideIndex % activeSlides.length;

  useEffect(() => {
    if (userPaused || prefersReducedMotion || roleModalOpen || onlineModalOpen) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeSlides.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [userPaused, prefersReducedMotion, roleModalOpen, onlineModalOpen, activeSlides.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (roleModalOpen || onlineModalOpen) return;
      if (e.key === 'ArrowRight') {
        setUserPaused(true);
        setSlideIndex((prev) => (prev + 1) % activeSlides.length);
      } else if (e.key === 'ArrowLeft') {
        setUserPaused(true);
        setSlideIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [roleModalOpen, onlineModalOpen, activeSlides.length]);

  const onlineBranch = branches.find((b) => isOnlineBranch(b)) || null;
  const currentSlide = activeSlides[safeSlideIndex] || activeSlides[0];

  const goPrev = () => {
    setUserPaused(true);
    setSlideIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  };

  const goNext = () => {
    setUserPaused(true);
    setSlideIndex((prev) => (prev + 1) % activeSlides.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchEndX.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return;
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 48) {
      if (diff > 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  const openOnlineModal = () => {
    setOnlineFormError(null);
    setOnlineSubmitFolio(null);
    setOnlineSavedSummary(null);
    setOnlineInstrument('Teclado');
    setOnlineModalOpen(true);
  };

  const handleOnlineEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnlineFormError(null);
    setOnlineSubmitFolio(null);

    if (!onlineBranch) {
      setOnlineFormError(
        'La sucursal EPM ONLINE aún no está habilitada por Administración General.'
      );
      return;
    }

    const parsedAge = Number(onlineStudentAge);
    if (!Number.isFinite(parsedAge) || parsedAge < 3 || parsedAge > 99) {
      setOnlineFormError('Ingresa una edad válida entre 3 y 99 años.');
      return;
    }

    if (onlineStudentName.trim().length < 2) {
      setOnlineFormError('Completa el nombre completo del alumno.');
      return;
    }

    const isAdult = parsedAge >= 18;
    const trimmedGuardian = isAdult ? '' : onlineGuardianName.trim();
    if (trimmedGuardian.length === 1) {
      setOnlineFormError('Ingresa al menos 2 caracteres en el nombre del responsable o déjalo vacío.');
      return;
    }

    if (onlinePhone.trim().length < 6) {
      setOnlineFormError('Ingresa un teléfono de contacto válido de al menos 6 dígitos.');
      return;
    }

    const safeGuardianName = (
      isAdult
        ? onlineStudentName.trim()
        : trimmedGuardian.length >= 2
          ? trimmedGuardian
          : 'No especificado'
    ).slice(0, 100);

    const safeInstrument = 'Teclado';
    setOnlineSubmitting(true);
    try {
      const folio = sanitizeId(`ONL_${onlineBranch.codePrefix}_${Date.now()}`);
      const composedNotes = onlineNotes.trim()
        ? `[INSCRIPCIÓN ONLINE] ${onlineNotes.trim()}`
        : '[INSCRIPCIÓN ONLINE] Curso Online de Teclado · EPM ONLINE';
      await setDoc(doc(db, 'pre_enrollments', folio), {
        id: folio,
        studentName: onlineStudentName.trim().slice(0, 100),
        studentAge: parsedAge,
        guardianName: safeGuardianName,
        email: onlineEmail.trim().slice(0, 140),
        phone: onlinePhone.trim().slice(0, 30),
        branchId: onlineBranch.id,
        branchName: onlineBranch.name.slice(0, 100),
        branchAdminUid: onlineBranch.adminUid || '',
        instrument: safeInstrument,
        preferredShift: 'morning',
        notes: composedNotes.slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setOnlineSavedSummary({
        studentName: onlineStudentName.trim(),
        instrument: safeInstrument,
        phone: onlinePhone.trim(),
      });
      setOnlineSubmitFolio(folio);
      setOnlineStudentName('');
      setOnlineGuardianName('');
      setOnlineEmail('');
      setOnlinePhone('');
      setOnlineNotes('');
    } catch (err) {
      setOnlineFormError(
        err instanceof Error ? err.message : 'No pudimos completar tu inscripción online.'
      );
    } finally {
      setOnlineSubmitting(false);
    }
  };

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col overflow-x-clip bg-[#14110F] text-white select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Background Slides (cross-fade opacity only for compositor performance) */}
      {activeSlides.map((slide, idx) => {
        const isActive = idx === safeSlideIndex;
        const resolvedSrc = resolveCourseSlideImage(slide.imageUrl);
        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              isActive ? 'opacity-100 z-0' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            {!imgErrors[slide.id] ? (
              <img
                src={resolvedSrc}
                alt={slide.title || 'Curso Online de Teclado'}
                referrerPolicy="no-referrer"
                onError={() => setImgErrors((prev) => ({ ...prev, [slide.id]: true }))}
                className={`w-full h-full object-cover ${slide.imagePositionClass || 'object-center'}`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#231915] via-[#171311] to-[#0E0B0A] flex items-center justify-center">
                <Music className="w-16 h-16 text-white/15" />
              </div>
            )}
          </div>
        );
      })}

      {/* Measured contrast scrims for mobile vertical & desktop left-aligned legibility */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/90 via-black/45 to-black/55 md:bg-gradient-to-r md:from-black/88 md:via-black/52 md:to-black/20" />
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-transparent to-black/35 md:from-black/55 md:via-transparent md:to-black/30" />

      {/* Minimal Overlay Header: Brand on left, simple User icon button for Iniciar sesión on right */}
      <header className="relative z-30 shrink-0 w-full px-4 sm:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={siteConfig.logoUrl || DEFAULT_SITE_CONFIG.logoUrl}
            alt={`Logo ${siteConfig.brandName}`}
            className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <span className="text-sm sm:text-base font-serif font-semibold tracking-tight text-white whitespace-nowrap truncate">
            {siteConfig.brandName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setRoleModalOpen(true);
          }}
          disabled={signingIn}
          aria-label="Iniciar sesión"
          title="Iniciar sesión"
          className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/22 active:scale-[0.97] backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <User className="w-5 h-5" />
        </button>
      </header>

      {/* Auth error banner if sign-in fails */}
      {authError && (
        <div className="relative z-20 px-4 sm:px-8 pt-3 max-w-2xl">
          <div className="bg-red-950/90 border border-red-400/40 text-red-50 px-4 py-2.5 rounded-xl text-xs sm:text-sm backdrop-blur-sm">
            {authError}
          </div>
        </div>
      )}

      {/* Main Full-Screen Slide Content */}
      <main className="relative z-20 flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-8 sm:pt-10 pb-6 sm:pb-8 flex flex-col justify-end md:justify-between gap-6">
        <div className="max-w-xl lg:max-w-2xl space-y-4 sm:space-y-5 md:my-auto">
          <div key={currentSlide.id} className="space-y-2.5 sm:space-y-3.5">
            {currentSlide.location && (
              <p className="text-xs sm:text-sm font-medium tracking-wider uppercase text-white/80">
                {currentSlide.location}
              </p>
            )}

            <h1 className="font-serif font-semibold text-white text-[clamp(1.95rem,4.5vw,3.75rem)] leading-[1.08] tracking-tight">
              {currentSlide.title}
            </h1>

            {currentSlide.caption && (
              <p className="text-[15px] sm:text-base lg:text-lg text-white/90 leading-relaxed max-w-xl">
                {currentSlide.caption}
              </p>
            )}

            {currentSlide.highlights && currentSlide.highlights.length > 0 && (
              <div className="pt-2 grid grid-cols-3 gap-3 sm:gap-6 border-t border-white/20 max-w-lg">
                {currentSlide.highlights
                  .filter((h) => h.value.trim() || h.label.trim())
                  .map((item, hIdx) => (
                    <div key={`${item.value}-${hIdx}`} className="min-w-0">
                      <p className="text-base sm:text-xl font-serif font-semibold text-white tabular-nums">
                        {item.value}
                      </p>
                      <p className="text-[11px] sm:text-xs text-white/75 mt-0.5 leading-snug">
                        {item.label}
                      </p>
                    </div>
                  ))}
              </div>
            )}

            {currentSlide.summaryLine && (
              <p className="text-xs sm:text-sm text-white/75 font-medium tracking-wide pt-0.5">
                {currentSlide.summaryLine}
              </p>
            )}
          </div>

          {/* Single Dominant Primary CTA */}
          <div className="pt-1 sm:pt-2">
            <button
              type="button"
              onClick={openOnlineModal}
              className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-3 px-8 py-3.5 text-base font-semibold text-white bg-epm-accent hover:bg-epm-accent-hover active:scale-[0.98] rounded-xl shadow-xl shadow-black/35 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <MonitorPlay className="w-5 h-5 shrink-0" />
              <span>{siteConfig.heroPrimaryCta || DEFAULT_ONLINE_COPY.heroPrimaryCta}</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Slide Progress, Navigation & Quiet Copyright Row */}
        <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="flex items-center justify-between gap-4 w-full sm:max-w-xl">
            <div className="flex items-center gap-2 flex-1 max-w-[220px]" role="tablist" aria-label="Diapositivas del curso">
              {activeSlides.map((s, idx) => {
                const active = idx === safeSlideIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Ver diapositiva ${idx + 1}: ${s.title}`}
                    onClick={() => {
                      setUserPaused(true);
                      setSlideIndex(idx);
                    }}
                    className="flex-1 py-2.5 cursor-pointer group focus-visible:outline-none"
                  >
                    <span
                      className={`block h-1 rounded-full transition-all duration-300 ${
                        active
                          ? 'bg-white'
                          : 'bg-white/35 group-hover:bg-white/60'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono tabular-nums text-white/75 mr-1">
                {String(safeSlideIndex + 1).padStart(2, '0')} / {String(activeSlides.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Diapositiva anterior"
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Siguiente diapositiva"
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <p className="text-[11px] text-white/55 hidden sm:block whitespace-nowrap shrink-0">
            © {new Date().getFullYear()} {siteConfig.brandName}
          </p>
        </div>
      </main>

      {/* Pre-Google Role Selection Modal (triggered from User Icon) */}
      {roleModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 select-text"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRoleModalOpen(false);
          }}
        >
          <div className="bg-white text-epm-ink border border-epm-border rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-epm-border">
              <div>
                <p className="text-xs text-epm-muted">Acceso con Google</p>
                <h3 className="text-xl font-serif font-semibold text-epm-ink">
                  Selecciona tu tipo de usuario
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                aria-label="Cerrar selector"
                className="p-2 text-epm-muted hover:text-epm-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-900 rounded-lg px-3.5 py-2.5 text-xs">
                {modalError}
              </div>
            )}

            <div className="space-y-2.5 mb-5">
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('general_admin');
                  setModalError(null);
                }}
                className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  selectedRole === 'general_admin'
                    ? 'border-epm-accent bg-epm-accent/5'
                    : 'border-epm-border bg-epm-canvas/50 hover:bg-epm-canvas'
                }`}
              >
                <ShieldCheck className="w-5 h-5 text-epm-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-epm-ink">Administrador General</p>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Acceso exclusivo para el correo{' '}
                    <span className="font-mono text-epm-ink break-all">{GENERAL_ADMIN_EMAIL}</span>.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('branch_admin');
                  setModalError(null);
                }}
                className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  selectedRole === 'branch_admin'
                    ? 'border-epm-accent bg-epm-accent/5'
                    : 'border-epm-border bg-epm-canvas/50 hover:bg-epm-canvas'
                }`}
              >
                <Building2 className="w-5 h-5 text-epm-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-epm-ink">Administrador de Sucursal</p>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Para registrarte por primera vez necesitas un código de invitación emitido por Administración General.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('partner');
                  setModalError(null);
                }}
                className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  selectedRole === 'partner'
                    ? 'border-epm-accent bg-epm-accent/5'
                    : 'border-epm-border bg-epm-canvas/50 hover:bg-epm-canvas'
                }`}
              >
                <Handshake className="w-5 h-5 text-epm-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-epm-ink">Socios</p>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Para registrarte por primera vez necesitas un código de invitación de Socio emitido por Administración General.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('student');
                  setModalError(null);
                }}
                className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  selectedRole === 'student'
                    ? 'border-epm-accent bg-epm-accent/5'
                    : 'border-epm-border bg-epm-canvas/50 hover:bg-epm-canvas'
                }`}
              >
                <GraduationCap className="w-5 h-5 text-epm-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-epm-ink">Alumno</p>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Para registrarte por primera vez necesitas un código de invitación de tu sucursal.
                  </p>
                </div>
              </button>
            </div>

            {selectedRole !== 'general_admin' && (
              <div className="mb-5 p-4 bg-epm-canvas border border-epm-border rounded-xl space-y-3">
                <label className="flex items-center gap-2 text-xs text-epm-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alreadyRegistered}
                    onChange={(e) => {
                      setAlreadyRegistered(e.target.checked);
                      setModalError(null);
                    }}
                  />
                  <span>Ya tengo una cuenta activada anteriormente (ingresar directo)</span>
                </label>

                {!alreadyRegistered && (
                  <div>
                    <label className="block text-xs font-medium text-epm-ink mb-1.5">
                      Código de invitación de sucursal
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-epm-muted absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={preInviteCode}
                        onChange={(e) => setPreInviteCode(e.target.value.toUpperCase())}
                        placeholder={
                          selectedRole === 'branch_admin'
                            ? 'Ej. EPM-CENTRAL-ADM-1234'
                            : selectedRole === 'partner'
                            ? 'Ej. EPM-CENTRAL-SOC-5678'
                            : 'Ej. EPM-ONLINE-ALU-5678'
                        }
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase bg-white border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="px-4 py-2.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={signingIn}
                onClick={async () => {
                  setModalError(null);
                  if (
                    selectedRole !== 'general_admin' &&
                    !alreadyRegistered &&
                    preInviteCode.trim().length < 6
                  ) {
                    setModalError(
                      'Ingresa tu código de invitación antes de conectar con Google, o marca que ya tienes cuenta activada.'
                    );
                    return;
                  }
                  setRoleModalOpen(false);
                  await onGoogleSignIn(
                    selectedRole,
                    selectedRole === 'general_admin' || alreadyRegistered
                      ? undefined
                      : preInviteCode.trim().toUpperCase()
                  );
                }}
                className="px-5 py-2.5 text-xs sm:text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                {signingIn ? 'Conectando...' : 'Continuar con Google'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Exclusivo Inscripción Online (EPM ONLINE · Curso Online de Teclado) */}
      {onlineModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 select-text"
          onClick={(e) => {
            if (e.target === e.currentTarget && !onlineSubmitting) {
              setOnlineModalOpen(false);
            }
          }}
        >
          <div
            className={`bg-white text-epm-ink border border-epm-border rounded-t-2xl sm:rounded-2xl ${
              onlineSubmitFolio ? 'max-w-3xl' : 'max-w-xl'
            } w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 shadow-2xl`}
          >
            {onlineSubmitFolio ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-epm-border">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-emerald-700">
                      Paso 2 de 2 · Realizar pago
                    </p>
                    <h3 className="text-2xl font-serif font-semibold text-epm-ink">
                      Datos registrados
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineModalOpen(false);
                      setOnlineSubmitFolio(null);
                      setOnlineSavedSummary(null);
                    }}
                    aria-label="Cerrar inscripción online"
                    className="p-2 text-epm-muted hover:text-epm-ink cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs sm:text-sm min-w-0">
                    <p className="font-semibold text-emerald-950">
                      Tu solicitud quedó guardada en EPM ONLINE
                    </p>
                    {onlineSavedSummary && (
                      <p className="text-emerald-900">
                        Alumno: <span className="font-medium">{onlineSavedSummary.studentName}</span> · Instrumento: <span className="font-medium">{onlineSavedSummary.instrument}</span> · Tel: <span className="font-mono">{onlineSavedSummary.phone}</span>
                      </p>
                    )}
                    <p className="text-emerald-800">
                      Folio de seguimiento:{' '}
                      <span className="font-mono font-semibold text-emerald-950">
                        {onlineSubmitFolio}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-epm-ink">
                      Elige tu opción de pago en Wompi
                    </p>
                    <p className="text-xs text-epm-muted">
                      Ahorra más eligiendo el <span className="font-semibold text-epm-ink">Plan Anual de un solo pago ($65)</span> con acceso completo y opción a Tasa Cero.
                    </p>
                  </div>

                  <WompiPaymentOptions />
                </div>

                <p className="text-[11px] text-epm-muted leading-relaxed">
                  Al completar tu pago en Wompi, el equipo de EPM ONLINE validará tu comprobante y se pondrá en contacto contigo para enviarte tu acceso al curso.
                </p>

                <div className="pt-3 border-t border-epm-border flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineModalOpen(false);
                      setOnlineSubmitFolio(null);
                      setOnlineSavedSummary(null);
                    }}
                    className="min-h-[44px] px-5 py-2.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-epm-border">
                  <div>
                    <p className="text-xs font-medium text-epm-accent">
                      Paso 1 de 2 · {siteConfig.heroEyebrow || DEFAULT_ONLINE_COPY.heroEyebrow}
                    </p>
                    <h3 className="text-2xl font-serif font-semibold text-epm-ink mt-0.5">
                      {siteConfig.heroTitle || DEFAULT_ONLINE_COPY.heroTitle}
                    </h3>
                    {siteConfig.heroSubtitle && (
                      <p className="text-xs text-epm-muted mt-1">
                        {siteConfig.heroSubtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlineModalOpen(false)}
                    aria-label="Cerrar inscripción online"
                    className="p-2 text-epm-muted hover:text-epm-ink cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {onlineFormError && (
                  <div className="mb-5 bg-red-50 border border-red-200 text-red-900 rounded-xl p-3.5 text-xs sm:text-sm">
                    {onlineFormError}
                  </div>
                )}

                <form onSubmit={handleOnlineEnrollSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Nombre completo del alumno
                      </label>
                      <input
                        type="text"
                        required
                        value={onlineStudentName}
                        onChange={(e) => setOnlineStudentName(e.target.value)}
                        placeholder="Ej. Mateo Ramírez"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Edad (años)
                      </label>
                      <input
                        type="number"
                        required
                        min={3}
                        max={99}
                        value={onlineStudentAge}
                        onChange={(e) => setOnlineStudentAge(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      {(() => {
                        const parsedAgeNum = Number(onlineStudentAge);
                        const isAdultStudent =
                          onlineStudentAge.trim() !== '' &&
                          Number.isFinite(parsedAgeNum) &&
                          parsedAgeNum >= 18;
                        return (
                          <>
                            <label className="block text-xs font-medium text-epm-ink mb-1">
                              Nombre del responsable (opcional)
                            </label>
                            <input
                              type="text"
                              disabled={isAdultStudent}
                              value={isAdultStudent ? '' : onlineGuardianName}
                              onChange={(e) => setOnlineGuardianName(e.target.value)}
                              placeholder={
                                isAdultStudent
                                  ? 'No requerido (mayor de edad)'
                                  : 'Ej. Andrea Ramírez'
                              }
                              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent disabled:opacity-60 disabled:bg-epm-border/30 disabled:cursor-not-allowed"
                            />
                          </>
                        );
                      })()}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Teléfono / WhatsApp de contacto
                      </label>
                      <input
                        type="tel"
                        required
                        value={onlinePhone}
                        onChange={(e) => setOnlinePhone(e.target.value)}
                        placeholder="Ej. 7123 4567"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Correo electrónico (opcional)
                      </label>
                      <input
                        type="email"
                        value={onlineEmail}
                        onChange={(e) => setOnlineEmail(e.target.value)}
                        placeholder="correo@ejemplo.com"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Instrumento
                      </label>
                      <select
                        value={onlineInstrument}
                        onChange={(e) => setOnlineInstrument(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      >
                        {ONLINE_INSTRUMENTS.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-epm-ink mb-1">
                      Experiencia previa u observaciones (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={440}
                      value={onlineNotes}
                      onChange={(e) => setOnlineNotes(e.target.value)}
                      placeholder="Cuéntanos si ya tienes teclado en casa o conocimientos previos."
                      className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                    />
                  </div>

                  <div className="pt-3 border-t border-epm-border space-y-3">
                    <p className="text-xs text-epm-muted">
                      Primero guardaremos tus datos en <span className="font-medium text-epm-ink">EPM ONLINE</span> y en el siguiente paso aparecerá el botón seguro de Wompi para realizar el pago.
                    </p>

                    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3">
                      <button
                        type="button"
                        disabled={onlineSubmitting}
                        onClick={() => setOnlineModalOpen(false)}
                        className="min-h-[44px] px-4 py-2.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas disabled:opacity-60 cursor-pointer shrink-0"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={onlineSubmitting}
                        className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <span>
                          {onlineSubmitting
                            ? 'Guardando datos...'
                            : 'Registrar datos y continuar al pago'}
                        </span>
                        {!onlineSubmitting && <ArrowRight className="w-4 h-4 shrink-0" />}
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
