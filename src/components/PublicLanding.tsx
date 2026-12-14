import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Music,
  Pause,
  Play,
  Phone,
  CheckCircle2,
  ArrowRight,
  BookOpen,
  Building2,
  GraduationCap,
  Handshake,
  KeyRound,
  MonitorPlay,
  ShieldCheck,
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
  DEFAULT_ACADEMIC_OFFERS,
  DEFAULT_SITE_CONFIG,
  GENERAL_ADMIN_EMAIL,
  INSTRUMENTS_LIST,
  SiteLandingConfig,
  StudyPlan,
  UserRole,
} from '../types';
import { isOnlineBranch, sanitizeId } from '../lib/scheduleUtils';

interface PublicLandingProps {
  onGoogleSignIn: (intendedRole: UserRole, preEnteredCode?: string) => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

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
  const [autoPlay, setAutoPlay] = useState(true);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [branches, setBranches] = useState<Branch[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteLandingConfig>(DEFAULT_SITE_CONFIG);
  const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);

  // Pre-enrollment form state
  const [studentName, setStudentName] = useState('');
  const [studentAge, setStudentAge] = useState('8');
  const [guardianName, setGuardianName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState('');
  const [instrument, setInstrument] = useState(INSTRUMENTS_LIST[0]);
  const [preferredShift, setPreferredShift] = useState<'morning' | 'afternoon'>('morning');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFolio, setSubmitFolio] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Inscripción Online modal state (exclusivo sucursal EPM ONLINE)
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineStudentName, setOnlineStudentName] = useState('');
  const [onlineStudentAge, setOnlineStudentAge] = useState('8');
  const [onlineGuardianName, setOnlineGuardianName] = useState('');
  const [onlineEmail, setOnlineEmail] = useState('');
  const [onlinePhone, setOnlinePhone] = useState('');
  const [onlineInstrument, setOnlineInstrument] = useState(INSTRUMENTS_LIST[0]);
  const [onlineNotes, setOnlineNotes] = useState('');
  const [onlineSubmitting, setOnlineSubmitting] = useState(false);
  const [onlineSubmitFolio, setOnlineSubmitFolio] = useState<string | null>(null);
  const [onlineFormError, setOnlineFormError] = useState<string | null>(null);

  const activeSlides =
    siteConfig.slides && siteConfig.slides.length > 0
      ? siteConfig.slides
      : DEFAULT_SITE_CONFIG.slides;

  useEffect(() => {
    if (!autoPlay || activeSlides.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeSlides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [autoPlay, activeSlides.length]);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'site_config', 'landing'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<SiteLandingConfig>;
          setSiteConfig({
            ...DEFAULT_SITE_CONFIG,
            ...data,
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
          setSiteConfig(DEFAULT_SITE_CONFIG);
        }
      },
      () => {
        setSiteConfig(DEFAULT_SITE_CONFIG);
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
        const physicalOnly = list.filter((b) => !isOnlineBranch(b));
        if (physicalOnly.length > 0) {
          setBranchId((prev) =>
            prev && physicalOnly.some((b) => b.id === prev) ? prev : physicalOnly[0].id
          );
        } else {
          setBranchId('');
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'branches');
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'study_plans'), where('isActive', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: StudyPlan[] = [];
        snap.forEach((d) => list.push(d.data() as StudyPlan));
        setStudyPlans(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'study_plans');
      }
    );
    return () => unsub();
  }, []);

  const safeSlideIdx = slideIndex % activeSlides.length;
  const currentSlide = activeSlides[safeSlideIdx] || DEFAULT_SITE_CONFIG.slides[0];

  const displayedPrograms =
    Array.isArray(siteConfig.academicOffers) && siteConfig.academicOffers.length > 0
      ? siteConfig.academicOffers.map((p) => ({
          ...p,
          isActive: true,
          createdByUid: 'institutional',
        }))
      : studyPlans.length > 0
        ? studyPlans
        : DEFAULT_ACADEMIC_OFFERS.map((p) => ({
            ...p,
            isActive: true,
            createdByUid: 'institutional',
          }));

  const availableInstruments = Array.from(
    new Set([
      ...INSTRUMENTS_LIST,
      ...displayedPrograms.map((p) => p.instrument).filter(Boolean),
    ])
  );

  const physicalBranches = branches.filter((b) => !isOnlineBranch(b));
  const onlineBranch = branches.find((b) => isOnlineBranch(b)) || null;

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

    if (onlineStudentName.trim().length < 2 || onlineGuardianName.trim().length < 2) {
      setOnlineFormError('Completa el nombre del alumno y del padre o tutor.');
      return;
    }

    if (onlinePhone.trim().length < 6) {
      setOnlineFormError('Ingresa un teléfono de contacto válido de al menos 6 dígitos.');
      return;
    }

    const safeInstrument = (onlineInstrument || 'Piano').trim().slice(0, 80);
    setOnlineSubmitting(true);
    try {
      const folio = sanitizeId(`ONL_${onlineBranch.codePrefix}_${Date.now()}`);
      const composedNotes = onlineNotes.trim()
        ? `[INSCRIPCIÓN ONLINE] ${onlineNotes.trim()}`
        : '[INSCRIPCIÓN ONLINE] Solicitud de inscripción virtual EPM ONLINE';
      await setDoc(doc(db, 'pre_enrollments', folio), {
        id: folio,
        studentName: onlineStudentName.trim().slice(0, 100),
        studentAge: parsedAge,
        guardianName: onlineGuardianName.trim().slice(0, 100),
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

  const handlePreEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitFolio(null);

    const selectedBranch = physicalBranches.find((b) => b.id === branchId);
    if (!selectedBranch) {
      setFormError('Por el momento no hay una sucursal presencial activa seleccionada para recibir solicitudes.');
      return;
    }

    const parsedAge = Number(studentAge);
    if (!Number.isFinite(parsedAge) || parsedAge < 3 || parsedAge > 99) {
      setFormError('Ingresa una edad válida entre 3 y 99 años.');
      return;
    }

    if (studentName.trim().length < 2 || guardianName.trim().length < 2) {
      setFormError('Completa el nombre del alumno y del padre o tutor.');
      return;
    }

    if (phone.trim().length < 6) {
      setFormError('Ingresa un teléfono de contacto válido de al menos 6 dígitos.');
      return;
    }

    const safeInstrument = (instrument || 'Piano').trim().slice(0, 80);
    if (safeInstrument.length < 2) {
      setFormError('Selecciona un instrumento o programa válido.');
      return;
    }

    setSubmitting(true);
    try {
      const folio = sanitizeId(`PRE_${selectedBranch.codePrefix}_${Date.now()}`);
      await setDoc(doc(db, 'pre_enrollments', folio), {
        id: folio,
        studentName: studentName.trim().slice(0, 100),
        studentAge: parsedAge,
        guardianName: guardianName.trim().slice(0, 100),
        email: email.trim().slice(0, 140),
        phone: phone.trim().slice(0, 30),
        branchId: selectedBranch.id,
        branchName: selectedBranch.name.slice(0, 100),
        branchAdminUid: selectedBranch.adminUid || '',
        instrument: safeInstrument,
        preferredShift,
        notes: notes.trim().slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitFolio(folio);
      setStudentName('');
      setGuardianName('');
      setEmail('');
      setPhone('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No pudimos registrar la preinscripción.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex flex-col overflow-x-clip">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-40 bg-epm-canvas/95 backdrop-blur-sm border-b border-epm-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-8">
          <a
            href="#inicio"
            className="flex items-center gap-2 sm:gap-3 min-w-0 text-sm sm:text-lg font-serif font-semibold tracking-tight text-epm-ink"
          >
            <img
              src={siteConfig.logoUrl || DEFAULT_SITE_CONFIG.logoUrl}
              alt={`Logo ${siteConfig.brandName}`}
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="truncate">{siteConfig.brandName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-epm-muted">
            <a
              href="#oferta"
              className="hover:text-epm-ink transition-colors whitespace-nowrap shrink-0"
            >
              {siteConfig.navOfferLabel}
            </a>
            <a
              href="#instalaciones"
              className="hover:text-epm-ink transition-colors whitespace-nowrap shrink-0"
            >
              {siteConfig.navFacilitiesLabel}
            </a>
            <a
              href="#sucursales"
              className="hover:text-epm-ink transition-colors whitespace-nowrap shrink-0"
            >
              {siteConfig.navBranchesLabel}
            </a>
            <a
              href="#preinscripcion"
              className="hover:text-epm-ink transition-colors whitespace-nowrap shrink-0"
            >
              {siteConfig.navPreEnrollLabel}
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setRoleModalOpen(true);
              }}
              disabled={signingIn}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-[11px] sm:text-sm font-medium text-white bg-epm-accent rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Conectando...' : siteConfig.loginButtonText}
            </button>
          </div>
        </div>
        <nav className="md:hidden border-t border-epm-border/70 px-4 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar text-xs font-medium text-epm-muted">
          <a href="#oferta" className="hover:text-epm-ink whitespace-nowrap shrink-0">
            {siteConfig.navOfferLabel}
          </a>
          <a href="#instalaciones" className="hover:text-epm-ink whitespace-nowrap shrink-0">
            {siteConfig.navFacilitiesLabel}
          </a>
          <a href="#sucursales" className="hover:text-epm-ink whitespace-nowrap shrink-0">
            {siteConfig.navBranchesLabel}
          </a>
          <a href="#preinscripcion" className="hover:text-epm-ink whitespace-nowrap shrink-0">
            {siteConfig.navPreEnrollLabel}
          </a>
        </nav>
      </header>

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-6 pt-4">
          <div className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-lg text-sm">
            {authError}
          </div>
        </div>
      )}

      {/* Hero + Institutional Photo Slideshow */}
      <section id="inicio" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 sm:pt-12 pb-12 sm:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-1 sm:py-2 min-w-0">
            <div>
              {siteConfig.heroEyebrow && (
                <p className="text-xs uppercase tracking-widest text-epm-muted mb-3 sm:mb-4">
                  {siteConfig.heroEyebrow}
                </p>
              )}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-semibold text-epm-ink leading-[1.1] mb-4 sm:mb-6">
                {siteConfig.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-epm-muted leading-relaxed mb-6 sm:mb-8 max-w-xl">
                {siteConfig.heroSubtitle}
              </p>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setOnlineFormError(null);
                    setOnlineSubmitFolio(null);
                    setOnlineModalOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-between gap-3 px-6 py-4 text-base font-semibold text-white bg-epm-ink border-2 border-epm-accent rounded-xl shadow-lg shadow-epm-accent/20 hover:bg-epm-accent transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3 min-w-0">
                    <MonitorPlay className="w-5 h-5 text-amber-300 shrink-0" />
                    <span className="whitespace-nowrap">Inscripción Online</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 whitespace-nowrap shrink-0">
                    <span>EPM ONLINE</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                  <a
                    href="#preinscripcion"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-epm-accent bg-epm-accent/10 border border-epm-accent/25 rounded-lg hover:bg-epm-accent/15 transition-colors whitespace-nowrap shrink-0"
                  >
                    {siteConfig.heroPrimaryCta}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="#oferta"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-epm-muted bg-white border border-epm-border rounded-lg hover:bg-epm-surface-soft hover:text-epm-ink transition-colors whitespace-nowrap shrink-0"
                  >
                    {siteConfig.heroSecondaryCta}
                  </a>
                </div>
              </div>
            </div>

            <div className="mt-8 sm:mt-10 pt-6 border-t border-epm-border grid grid-cols-3 gap-2 sm:gap-4">
              {siteConfig.heroStats.map((stat, idx) => (
                <div key={idx} className="min-w-0">
                  <p className="text-lg sm:text-2xl font-serif font-semibold text-epm-ink tabular-nums break-words">
                    {stat.value}
                  </p>
                  <p className="text-[11px] sm:text-xs text-epm-muted mt-1 leading-snug break-words">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Institutional Slideshow */}
          <div id="instalaciones" className="lg:col-span-7 flex flex-col min-w-0">
            <div className="relative w-full h-[260px] sm:h-[360px] lg:h-[440px] rounded-2xl overflow-hidden border border-epm-border bg-epm-surface-alt shrink-0">
              {!imgErrors[currentSlide.id] ? (
                <img
                  src={currentSlide.imageUrl}
                  alt={currentSlide.title}
                  className="absolute inset-0 w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgErrors((prev) => ({ ...prev, [currentSlide.id]: true }))
                  }
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-epm-surface-alt text-epm-muted p-8">
                  <Music className="w-10 h-10 mb-3 text-epm-accent" />
                  <p className="text-base font-medium text-epm-ink">{currentSlide.title}</p>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />

              <div className="absolute bottom-0 inset-x-0 p-4 sm:p-6 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
                <div className="max-w-lg min-w-0">
                  <p className="text-[11px] sm:text-xs text-white/80 mb-1 truncate">
                    {currentSlide.location} · Fotografía {safeSlideIdx + 1} de {activeSlides.length}
                  </p>
                  <h2 className="text-lg sm:text-2xl font-serif font-semibold text-white truncate">
                    {currentSlide.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/85 mt-1 leading-relaxed line-clamp-2 sm:line-clamp-3">
                    {currentSlide.caption}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) =>
                        (prev - 1 + activeSlides.length) % activeSlides.length
                      )
                    }
                    aria-label="Foto anterior"
                    className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPlay((p) => !p)}
                    aria-label={autoPlay ? 'Pausar presentación' : 'Reproducir presentación'}
                    className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {autoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev + 1) % activeSlides.length)
                    }
                    aria-label="Siguiente foto"
                    className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Slide Selector Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {activeSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSlideIndex(idx);
                    setAutoPlay(false);
                  }}
                  className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer truncate ${
                    idx === safeSlideIdx
                      ? 'bg-white border-epm-accent text-epm-ink font-semibold'
                      : 'bg-transparent border-epm-border text-epm-muted hover:bg-white/70'
                  }`}
                >
                  0{idx + 1}. {s.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Academic Offerings Section */}
      <section id="oferta" className="border-t border-epm-border bg-white/92 backdrop-blur-[1px] py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
            <div>
              {siteConfig.offerEyebrow && (
                <p className="text-xs uppercase tracking-widest text-epm-muted mb-2">
                  {siteConfig.offerEyebrow}
                </p>
              )}
              <h2 className="text-2xl sm:text-3xl font-serif font-semibold text-epm-ink">
                {siteConfig.offerTitle}
              </h2>
            </div>
            <p className="text-sm text-epm-muted max-w-md">
              {siteConfig.offerDescription}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {displayedPrograms.map((program) => {
              const isExpanded = expandedOfferId === program.id;
              return (
                <article
                  key={program.id}
                  className="bg-epm-canvas border border-epm-border rounded-xl p-5 sm:p-6 flex flex-col justify-between min-w-0"
                >
                  <div>
                    <p className="text-xs text-epm-muted mb-2">
                      {program.instrument} · Nivel {program.level} · {program.ageRange}
                    </p>
                    <h3 className="text-lg sm:text-xl font-serif font-semibold text-epm-ink mb-2">
                      {program.title}
                    </h3>
                    <p className="text-sm text-epm-muted leading-relaxed mb-4">
                      {program.description}
                    </p>

                    {isExpanded && program.modules && program.modules.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-epm-border space-y-3">
                        <p className="text-xs font-semibold text-epm-ink">
                          Módulos del plan ({program.modules.length})
                        </p>
                        {program.modules.map((mod, mIdx) => (
                          <div key={mIdx} className="text-xs text-epm-muted">
                            <p className="font-semibold text-epm-ink">
                              {mIdx + 1}. {mod.title}
                            </p>
                            <p>{mod.objective}</p>
                            {mod.repertoire && (
                              <p className="text-epm-accent mt-0.5">Repertorio: {mod.repertoire}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-epm-border flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOfferId(isExpanded ? null : program.id)
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-epm-ink hover:text-epm-accent cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>{isExpanded ? 'Ocultar plan de estudios' : 'Ver plan de estudios'}</span>
                    </button>
                    <a
                      href="#preinscripcion"
                      onClick={() => setInstrument(program.instrument)}
                      className="text-xs font-semibold text-epm-accent hover:underline"
                    >
                      Preinscribirse en {program.instrument}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Branches & Pre-enrollment Split */}
      <section className="py-12 sm:py-16 max-w-7xl mx-auto w-full px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Active Branches Directory */}
          <div id="sucursales" className="lg:col-span-5 min-w-0">
            {siteConfig.branchesEyebrow && (
              <p className="text-xs uppercase tracking-widest text-epm-muted mb-2">
                {siteConfig.branchesEyebrow}
              </p>
            )}
            <h2 className="text-3xl font-serif font-semibold text-epm-ink mb-3">
              {siteConfig.branchesTitle}
            </h2>
            <p className="text-sm text-epm-muted leading-relaxed mb-6">
              {siteConfig.branchesDescription}
            </p>

            {physicalBranches.length === 0 ? (
              <div className="bg-white border border-epm-border rounded-xl p-6 text-sm text-epm-muted">
                Las sucursales presenciales están siendo habilitadas por Administración General.
              </div>
            ) : (
              <div className="space-y-4">
                {physicalBranches.map((branch) => (
                  <div
                    key={branch.id}
                    className="bg-white border border-epm-border rounded-xl p-5"
                  >
                    <div className="flex items-baseline justify-between gap-3 mb-2">
                      <h3 className="text-base font-semibold text-epm-ink">
                        {branch.name}
                      </h3>
                      <span className="text-xs font-mono text-epm-accent shrink-0">
                        Código {branch.codePrefix}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs text-epm-muted">
                      {branch.address && (
                        <p className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{branch.address}</span>
                        </p>
                      )}
                      {branch.phone && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span className="tabular-nums">{branch.phone}</span>
                        </p>
                      )}
                      <p className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{siteConfig.branchScheduleLabel}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Simple Pre-Enrollment Form */}
          <div id="preinscripcion" className="lg:col-span-7 bg-white border border-epm-border rounded-2xl p-5 sm:p-8 min-w-0">
            {siteConfig.preEnrollEyebrow && (
              <p className="text-xs uppercase tracking-widest text-epm-muted mb-2">
                {siteConfig.preEnrollEyebrow}
              </p>
            )}
            <h2 className="text-3xl font-serif font-semibold text-epm-ink mb-2">
              {siteConfig.preEnrollTitle}
            </h2>
            <p className="text-sm text-epm-muted mb-6">
              {siteConfig.preEnrollDescription}
            </p>

            {submitFolio && (
              <div className="mb-6 bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-sm text-emerald-950">
                  <p className="font-semibold">Preinscripción registrada correctamente</p>
                  <p className="text-xs mt-1">
                    Folio de seguimiento: <span className="font-mono font-semibold">{submitFolio}</span>. Se le contactará por WhatsApp para coordinar la cita diagnóstica y entregar el código de invitación para activar el portal del alumno.
                  </p>
                </div>
              </div>
            )}

            {formError && (
              <div className="mb-6 bg-red-50 border border-red-200 text-red-900 rounded-xl p-4 text-sm">
                {formError}
              </div>
            )}

            <form onSubmit={handlePreEnrollSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Nombre completo del alumno
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Ej. Sofía Hernández López"
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Edad (años)
                  </label>
                  <input
                    type="number"
                    required
                    min={3}
                    max={99}
                    value={studentAge}
                    onChange={(e) => setStudentAge(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Nombre del padre, madre o tutor
                  </label>
                  <input
                    type="text"
                    required
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Ej. Laura López Mendoza"
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Teléfono / WhatsApp de contacto
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ej. 7123 4567"
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Correo electrónico (opcional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="correo@ejemplo.com (opcional)"
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Sucursal de preferencia (presencial)
                  </label>
                  <select
                    required
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    {physicalBranches.length === 0 ? (
                      <option value="">Sin sucursales presenciales registradas</option>
                    ) : (
                      physicalBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.codePrefix})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Instrumento o programa
                  </label>
                  <select
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    {availableInstruments.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Turno preferido
                  </label>
                  <select
                    value={preferredShift}
                    onChange={(e) => setPreferredShift(e.target.value as 'morning' | 'afternoon')}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    <option value="morning">{siteConfig.morningShiftLabel}</option>
                    <option value="afternoon">{siteConfig.afternoonShiftLabel}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-epm-ink mb-1.5">
                  Experiencia previa u observaciones (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Indica si el alumno ya cuenta con instrumento en casa o conocimientos previos."
                  className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-epm-muted">
                  ¿Ya cuentas con código de invitación?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setRoleModalOpen(true);
                    }}
                    className="text-epm-accent font-medium hover:underline cursor-pointer"
                  >
                    Ingresa con Google aquí
                  </button>
                </p>
                <button
                  type="submit"
                  disabled={submitting || physicalBranches.length === 0}
                  className="w-full sm:w-auto px-6 py-2.5 text-sm font-medium text-white bg-epm-accent rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? 'Enviando solicitud...' : siteConfig.preEnrollButtonText}
                </button>
              </div>
              <div className="pt-3 border-t border-epm-border flex flex-wrap items-center justify-between gap-2 text-xs text-epm-muted">
                <span>¿Prefieres cursar tus módulos 100% en línea?</span>
                <button
                  type="button"
                  onClick={() => {
                    setOnlineFormError(null);
                    setOnlineSubmitFolio(null);
                    setOnlineModalOpen(true);
                  }}
                  className="font-semibold text-epm-ink hover:text-epm-accent underline cursor-pointer"
                >
                  Ir a Inscripción Online (EPM ONLINE) →
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-epm-border bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-epm-muted text-center sm:text-left">
          <p>© {new Date().getFullYear()} {siteConfig.footerText}</p>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <a href="#oferta" className="hover:text-epm-ink">
              {siteConfig.navOfferLabel}
            </a>
            <a href="#sucursales" className="hover:text-epm-ink">
              {siteConfig.navBranchesLabel}
            </a>
            <a href="#preinscripcion" className="hover:text-epm-ink">
              {siteConfig.navPreEnrollLabel}
            </a>
          </div>
        </div>
      </footer>

      {/* Pre-Google Role Selection Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-epm-border rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-epm-border">
              <div>
                <p className="text-xs text-epm-muted">Paso previo a Google</p>
                <h3 className="text-xl font-serif font-semibold text-epm-ink">
                  Selecciona tu tipo de usuario
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                aria-label="Cerrar selector"
                className="p-1.5 text-epm-muted hover:text-epm-ink cursor-pointer"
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
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  selectedRole === 'general_admin'
                    ? 'border-epm-accent bg-epm-accent/5'
                    : 'border-epm-border bg-epm-canvas/50 hover:bg-epm-canvas'
                }`}
              >
                <ShieldCheck className="w-5 h-5 text-epm-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-epm-ink">Administrador General</p>
                  <p className="text-xs text-epm-muted mt-0.5">
                    Acceso libre sin código de invitación, exclusivo para el correo{' '}
                    <span className="font-mono text-epm-ink">{GENERAL_ADMIN_EMAIL}</span>.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('branch_admin');
                  setModalError(null);
                }}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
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
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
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
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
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
                            : 'Ej. EPM-CENTRAL-ALU-5678'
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

      {/* Modal Exclusivo Inscripción Online (EPM ONLINE) */}
      {onlineModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-epm-border rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
            {onlineSubmitFolio ? (
              <div className="py-4 sm:py-6 text-center space-y-5">
                <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-2.5 max-w-md mx-auto">
                  <p className="text-xs font-mono uppercase tracking-wider text-epm-accent">
                    Inscripción Online · EPM ONLINE
                  </p>
                  <p className="text-base sm:text-lg font-serif font-semibold text-epm-ink leading-relaxed">
                    Gracias por inscribirse, en breve le contactará personal de nuestra institución para enviarle el LINK DE PAGO e información relacionada a sus clases en línea
                  </p>
                  <p className="text-xs text-epm-muted">
                    Folio de seguimiento: <span className="font-mono font-semibold text-epm-ink">{onlineSubmitFolio}</span>
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineModalOpen(false);
                      setOnlineSubmitFolio(null);
                    }}
                    className="inline-flex items-center justify-center min-w-36 px-8 py-3 text-sm font-semibold bg-epm-accent text-white rounded-xl hover:bg-epm-accent-hover transition-colors cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-epm-border">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-epm-accent">
                      Sucursal Virtual · EPM ONLINE
                    </p>
                    <h3 className="text-2xl font-serif font-semibold text-epm-ink mt-0.5">
                      Inscripción Online
                    </h3>
                    <p className="text-xs text-epm-muted mt-1">
                      Completa tus datos para quedar inscrito en EPM ONLINE y recibir tu acceso al portal «Mis Clases» con 12 módulos virtuales.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlineModalOpen(false)}
                    aria-label="Cerrar inscripción online"
                    className="p-1.5 text-epm-muted hover:text-epm-ink cursor-pointer"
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
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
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
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Nombre del padre, madre o tutor
                      </label>
                      <input
                        type="text"
                        required
                        value={onlineGuardianName}
                        onChange={(e) => setOnlineGuardianName(e.target.value)}
                        placeholder="Ej. Andrea Ramírez"
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      />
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
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg tabular-nums focus:outline-none focus:border-epm-accent"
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
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-epm-ink mb-1">
                        Instrumento o programa
                      </label>
                      <select
                        value={onlineInstrument}
                        onChange={(e) => setOnlineInstrument(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                      >
                        {availableInstruments.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="bg-epm-canvas border border-epm-border rounded-lg px-3.5 py-2.5 text-xs text-epm-muted">
                    Sucursal asignada:{' '}
                    <strong className="text-epm-ink">
                      {onlineBranch ? `${onlineBranch.name} (${onlineBranch.codePrefix})` : 'EPM ONLINE'}
                    </strong>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-epm-ink mb-1">
                      Nivel actual u observaciones (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={440}
                      value={onlineNotes}
                      onChange={(e) => setOnlineNotes(e.target.value)}
                      placeholder="Cuéntanos si ya tienes instrumento o conocimientos previos."
                      className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setOnlineModalOpen(false)}
                      className="px-4 py-2.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      disabled={onlineSubmitting}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer"
                    >
                      <MonitorPlay className="w-4 h-4" />
                      <span>{onlineSubmitting ? 'Inscribiendo...' : 'Confirmar Inscripción Online'}</span>
                    </button>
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
