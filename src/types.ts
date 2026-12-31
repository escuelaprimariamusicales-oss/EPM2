import type { SalvadoranThemeId } from './lib/salvadoranThemes';

export type UserRole = 'general_admin' | 'branch_admin' | 'partner' | 'student';

export type DayOfWeek = 'lunes' | 'martes' | 'miercoles' | 'jueves' | 'viernes';

export type HourSlot =
  | '08:00-09:00'
  | '09:30-10:30'
  | '11:00-12:00'
  | '13:30-14:30'
  | '15:00-16:00';

export interface ScheduleRowMeta {
  id: string;
  timeRange: string;
  type: 'class' | 'break' | 'lunch';
  label: string;
  hourSlot?: HourSlot;
}

export const DAYS_OF_WEEK: { key: DayOfWeek; label: string; short: string }[] = [
  { key: 'lunes', label: 'Lunes', short: 'Lun' },
  { key: 'martes', label: 'Martes', short: 'Mar' },
  { key: 'miercoles', label: 'Miércoles', short: 'Mié' },
  { key: 'jueves', label: 'Jueves', short: 'Jue' },
  { key: 'viernes', label: 'Viernes', short: 'Vie' },
];

export const HOUR_SLOTS: HourSlot[] = [
  '08:00-09:00',
  '09:30-10:30',
  '11:00-12:00',
  '13:30-14:30',
  '15:00-16:00',
];

export const SCHEDULE_TIMELINE: ScheduleRowMeta[] = [
  { id: 'c1', timeRange: '08:00 – 09:00', type: 'class', label: 'Sesión Matutina I', hourSlot: '08:00-09:00' },
  { id: 'b1', timeRange: '09:00 – 09:30', type: 'break', label: 'Descanso entre sesiones (30 min)' },
  { id: 'c2', timeRange: '09:30 – 10:30', type: 'class', label: 'Sesión Matutina II', hourSlot: '09:30-10:30' },
  { id: 'b2', timeRange: '10:30 – 11:00', type: 'break', label: 'Descanso entre sesiones (30 min)' },
  { id: 'c3', timeRange: '11:00 – 12:00', type: 'class', label: 'Sesión Matutina III', hourSlot: '11:00-12:00' },
  { id: 'l1', timeRange: '12:00 – 13:30', type: 'lunch', label: 'Almuerzo Libre Institucional' },
  { id: 'c4', timeRange: '13:30 – 14:30', type: 'class', label: 'Sesión Vespertina I', hourSlot: '13:30-14:30' },
  { id: 'b3', timeRange: '14:30 – 15:00', type: 'break', label: 'Descanso entre sesiones (30 min)' },
  { id: 'c5', timeRange: '15:00 – 16:00', type: 'class', label: 'Sesión Vespertina II', hourSlot: '15:00-16:00' },
];

export interface InstitutionSlide {
  id: string;
  imageUrl: string;
  title: string;
  caption: string;
  location: string;
  mode?: 'online_course';
  summaryLine?: string;
  highlights?: { value: string; label: string }[];
  imagePositionClass?: string;
}

export const INSTITUTION_SLIDES: InstitutionSlide[] = [
  {
    id: 'slide-piano',
    imageUrl: '/src/assets/images/slide_piano_studio_1795747562538.jpg',
    title: 'Aulas de Piano y Solfeo',
    caption: 'Sesiones personalizadas de hasta dos alumnos por bloque con piano acústico vertical y de cola.',
    location: 'Conservatorio Principal',
  },
  {
    id: 'slide-strings',
    imageUrl: '/src/assets/images/slide_strings_ensemble_1795747564249.jpg',
    title: 'Ensamble de Cuerdas Infantiles',
    caption: 'Formación auditiva, postura y lectura musical progresiva para edades entre 6 y 12 años.',
    location: 'Sala de Ensamble',
  },
  {
    id: 'slide-guitar',
    imageUrl: '/src/assets/images/slide_guitar_percussion_1795747564108.jpg',
    title: 'Estudio de Guitarra e Instrumentos Orff',
    caption: 'Metodología activa con marimbas, percusión afinada y guitarra clásica adaptada a cada etapa.',
    location: 'Taller Rítmico',
  },
  {
    id: 'slide-recital',
    imageUrl: '/src/assets/images/slide_recital_hall_1795747563970.jpg',
    title: 'Auditorio de Recitales Mensuales',
    caption: 'Presentaciones periódicas ante familias para fortalecer la seguridad escénica y el repertorio.',
    location: 'Auditorio EPM',
  },
];

export interface Branch {
  id: string;
  name: string;
  codePrefix: string;
  address: string;
  phone: string;
  adminName: string;
  adminUid: string;
  isActive: boolean;
  partnerName?: string;
  deductOperatingCosts?: boolean;
  operatingCostsMode?: 'monthly' | 'daily';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvitationCode {
  code: string;
  role: 'branch_admin' | 'partner' | 'student';
  branchId: string;
  branchName: string;
  branchCodePrefix: string;
  targetName: string;
  createdByUid: string;
  branchAdminUid: string;
  status: 'active' | 'used' | 'revoked';
  usedByUid: string;
  createdAt?: unknown;
  usedAt?: unknown;
}

export type PaymentSchedule = 'day_15' | 'day_30' | 'biweekly_15_30';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  instrument: string;
  studyPlanId: string;
  active: boolean;
  invitationCode: string;
  photoDataUrl?: string;
  paymentSchedule?: PaymentSchedule;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  birthDate: string;
  academicNotes: string;
  updatedAt?: unknown;
}

export interface PreEnrollment {
  id: string;
  studentName: string;
  studentAge: number;
  guardianName: string;
  email: string;
  phone: string;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  instrument: string;
  preferredShift: 'morning' | 'afternoon';
  notes: string;
  status: 'pending' | 'contacted' | 'enrolled' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyPlanModule {
  title: string;
  objective: string;
  repertoire: string;
}

export interface StudyPlan {
  id: string;
  title: string;
  instrument: string;
  level: 'Iniciación' | 'Básico' | 'Intermedio' | 'Avanzado';
  ageRange: string;
  description: string;
  modules: StudyPlanModule[];
  isActive: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Notice {
  id: string;
  title: string;
  message: string;
  targetRole: 'all' | 'branch_admin' | 'partner' | 'student';
  branchId: string;
  branchAdminUid: string;
  priority: 'normal' | 'important';
  authorName: string;
  createdByUid: string;
  createdAt?: unknown;
  createdAtIso?: string;
}

export interface PermanentSlotHolder {
  studentUid: string;
  studentName: string;
  instrument: string;
}

export interface SlotCellConfig {
  enabledCount: 0 | 1 | 2;
  permanent1?: PermanentSlotHolder | null;
  permanent2?: PermanentSlotHolder | null;
}

export interface SlotConfig {
  branchId: string;
  branchAdminUid: string;
  slots: Record<string, SlotCellConfig>; // key: `${dayOfWeek}__${hourSlot}`
  updatedAt?: unknown;
}

export interface WeekBookingEntry {
  studentUid: string;
  studentName: string;
  instrument: string;
  bookingId: string;
}

export interface WeekSchedule {
  id: string; // `${branchId}_${weekKey}`
  branchId: string;
  weekKey: string;
  bookings: Record<string, WeekBookingEntry>; // key: `${dayOfWeek}__${hourSlot}__${slotIndex}`
  updatedAt?: unknown;
}

export interface SlotBooking {
  id: string;
  branchId: string;
  branchAdminUid: string;
  weekKey: string;
  dayOfWeek: DayOfWeek;
  hourSlot: HourSlot;
  slotIndex: 1 | 2;
  isPermanent: boolean;
  studentUid: string;
  studentName: string;
  instrument: string;
  status: 'confirmed' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BranchAttendance {
  id: string;
  branchId: string;
  branchName: string;
  adminUid: string;
  adminName: string;
  date: string;
  checkInTime: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  selfieDataUrl: string;
  notes: string;
  createdAt?: unknown;
}

export interface StudentAttendance {
  id: string;
  branchId: string;
  branchAdminUid: string;
  studentUid: string;
  studentName: string;
  date: string;
  hourSlot: string;
  status: 'present' | 'late' | 'absent' | 'excused';
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyIncome {
  id: string;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  date: string;
  amount: number;
  concept: string;
  category: 'tuition' | 'enrollment' | 'materials' | 'other';
  recordedByUid: string;
  recordedByName: string;
  studentUid?: string;
  studentName?: string;
  createdAt?: unknown;
}

export interface ClassLog {
  id: string;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  date: string;
  hourSlot: string;
  instrument: string;
  teacherName: string;
  studentsSummary: string;
  topicCovered: string;
  contentNotes: string;
  createdAt?: unknown;
}

export interface AdminAgenda {
  id: string;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  targetDate: string;
  title: string;
  description: string;
  priority: 'normal' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  adminReport: string;
  assignedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentProgress {
  studentUid: string;
  branchId: string;
  branchAdminUid: string;
  studyPlanId: string;
  studyPlanTitle: string;
  completedModuleIndices: number[];
  currentStageNote: string;
  overallPercentage: number;
  updatedAt?: unknown;
}

export interface MonthlyReport {
  id: string;
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  studentUid: string;
  studentName: string;
  monthKey: string;
  instrument: string;
  technicalScore: number;
  rhythmReadingScore: number;
  attendanceRate: number;
  repertoireSummary: string;
  observations: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface OnlineClassContent {
  id: string; // `${branchId}_M${pad2(moduleNumber)}_W${weekNumber}`
  branchId: string;
  branchAdminUid: string;
  moduleNumber: number; // 1..12
  weekNumber: number; // 1..4
  classOrder: number; // 1..48
  moduleTitle: string;
  classTitle: string;
  videoUrl: string;
  videoFileName?: string;
  videoFileMime?: string;
  readingTitle: string;
  readingUrl: string;
  readingFileName?: string;
  readingFileMime?: string;
  readingContent: string;
  activityTitle: string;
  activityInstructions: string;
  activityFileUrl?: string;
  activityFileName?: string;
  activityFileMime?: string;
  evaluationTitle: string;
  evaluationInstructions: string;
  evaluationFileUrl?: string;
  evaluationFileName?: string;
  evaluationFileMime?: string;
  isPublished: boolean;
  updatedAt?: unknown;
}

export interface OnlineFileMeta {
  id: string;
  branchId: string;
  uploadedByUid: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount: number;
  createdAt?: unknown;
}

export interface OnlineFileChunk {
  index: number;
  data: string;
}

export interface OnlineModuleNotices {
  branchId: string;
  subtitles: Record<string, string>; // keys: "1".."12", values: max 240 chars
  updatedAt?: unknown;
}

export type OnlineSubmissionStatus =
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'needs_revision';

export interface OnlineStudentSubmission {
  id: string; // `${studentUid}_M${pad2(moduleNumber)}_W${weekNumber}`
  branchId: string;
  branchAdminUid: string;
  studentUid: string;
  studentName: string;
  moduleNumber: number; // 1..12
  weekNumber: number; // 1..4
  classOrder: number; // 1..48
  activitySubmitted: boolean;
  activityResponse: string;
  activityAttachmentUrl: string;
  activityGrade: number; // -1 = sin calificar, 0..100
  activityFeedback: string;
  evaluationSubmitted: boolean;
  evaluationResponse: string;
  evaluationAttachmentUrl: string;
  evaluationGrade: number; // -1 = sin calificar, 0..100
  evaluationFeedback: string;
  status: OnlineSubmissionStatus;
  submittedAtIso: string;
  gradedAtIso: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const INSTRUMENTS_LIST = [
  'Piano',
  'Violín',
  'Guitarra Clásica',
  'Percusión y Orff',
  'Canto Coral',
  'Iniciación Musical',
];

export interface AcademicOfferItem {
  id: string;
  instrument: string;
  title: string;
  level: 'Iniciación' | 'Básico' | 'Intermedio' | 'Avanzado';
  ageRange: string;
  description: string;
  modules: StudyPlanModule[];
}

export const DEFAULT_ACADEMIC_OFFERS: AcademicOfferItem[] = [
  {
    id: 'offer-iniciacion',
    instrument: 'Iniciación Musical',
    title: 'Despertar Auditivo y Rítmico',
    level: 'Iniciación',
    ageRange: '4 a 6 años',
    description: 'Exploración sensorial del ritmo, entonación vocal temprana y coordinación motriz mediante metodología Orff y Dalcroze.',
    modules: [
      { title: 'Pulso y acento corporal', objective: 'Interiorizar el pulso constante mediante juegos rítmicos.', repertoire: 'Rondas tradicionales y ostinatos' },
      { title: 'Altura e intervalos básicos', objective: 'Diferenciar sonidos agudos, medios y graves.', repertoire: 'Cantos pentatónicos' },
      { title: 'Pre-lectura rítmica', objective: 'Asociar figuras de negra, corchea y silencio.', repertoire: 'Ensamble de placas' },
    ],
  },
  {
    id: 'offer-piano',
    instrument: 'Piano',
    title: 'Piano Formativo Primaria',
    level: 'Básico',
    ageRange: '6 a 12 años',
    description: 'Técnica pianística saludable, lectura en clave de Sol y Fa, independencia de manos y repertorio clásico-contemporáneo.',
    modules: [
      { title: 'Posición de mano y articulación', objective: 'Desarrollar curvatura natural y legato controlado.', repertoire: 'Mikrokosmos Vol. 1 · Bartók' },
      { title: 'Lectura simultánea en dos claves', objective: 'Leer melodías con acompañamiento sencillo.', repertoire: 'Álbum de Anna Magdalena Bach' },
      { title: 'Dinámicas y fraseo', objective: 'Interpretar contrastes expresivos y pedal básico.', repertoire: 'Sonatinas de Clementi' },
    ],
  },
  {
    id: 'offer-violin',
    instrument: 'Violín',
    title: 'Violín y Ensamble de Cuerdas',
    level: 'Básico',
    ageRange: '6 a 12 años',
    description: 'Construcción de postura ergonómica, control del arco, afinación auditiva precisa y práctica en pequeños ensambles.',
    modules: [
      { title: 'Toma del arco y cuerdas al aire', objective: 'Lograr sonido limpio y estable en todo el arco.', repertoire: 'Ejercicios de cuerdas sueltas' },
      { title: 'Primera posición y digitación', objective: 'Afinar intervalos mayores y menores con oído activo.', repertoire: 'Método Suzuki Vol. 1' },
      { title: 'Ensamble a dos voces', objective: 'Tocar en sincronía escuchando al compañero.', repertoire: 'Dúos de Bartók y Mozart' },
    ],
  },
  {
    id: 'offer-guitarra',
    instrument: 'Guitarra Clásica',
    title: 'Guitarra Acústica y Solfeo',
    level: 'Intermedio',
    ageRange: '7 a 12 años',
    description: 'Técnica de mano derecha (apoyado y tirando), lectura en pentagrama, acordes funcionales y repertorio latinoamericano.',
    modules: [
      { title: 'Pulsación alternada i-m', objective: 'Coordinar mano derecha sobre cuerdas agudas y graves.', repertoire: 'Estudios de Sagreras' },
      { title: 'Arpegios y polifonía inicial', objective: 'Mantener bajo continuo con melodía superior.', repertoire: 'Estudios simples de Brouwer' },
      { title: 'Repertorio de recital', objective: 'Preparar obra solista con memoria musical.', repertoire: 'Piezas de Carulli y Tárrega' },
    ],
  },
];

export const GENERAL_ADMIN_EMAIL = 'escuelaprimariamusical.es@gmail.com';

export interface HeroStatItem {
  value: string;
  label: string;
}

export interface SiteLandingConfig {
  id: string;
  brandName: string;
  logoUrl: string;
  loginButtonText: string;
  navOfferLabel: string;
  navFacilitiesLabel: string;
  navBranchesLabel: string;
  navPreEnrollLabel: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroStats: HeroStatItem[];
  slides: InstitutionSlide[];
  offerEyebrow: string;
  offerTitle: string;
  offerDescription: string;
  academicOffers?: AcademicOfferItem[];
  branchesEyebrow: string;
  branchesTitle: string;
  branchesDescription: string;
  branchScheduleLabel: string;
  preEnrollEyebrow: string;
  preEnrollTitle: string;
  preEnrollDescription: string;
  preEnrollButtonText: string;
  morningShiftLabel: string;
  afternoonShiftLabel: string;
  footerText: string;
  holidayTheme?: SalvadoranThemeId;
  updatedAt?: unknown;
}

export const DEFAULT_SITE_CONFIG: SiteLandingConfig = {
  id: 'landing',
  brandName: 'Escuela Primaria Musical',
  logoUrl: '/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png',
  loginButtonText: 'Iniciar sesión con Google',
  navOfferLabel: 'Oferta académica',
  navFacilitiesLabel: 'Instalaciones',
  navBranchesLabel: 'Sucursales',
  navPreEnrollLabel: 'Preinscripción',
  heroEyebrow: 'Educación Musical Infantil · Lunes a Viernes 08:00 – 16:00',
  heroTitle: 'Formación musical con rigor humano y calidez de conservatorio',
  heroSubtitle:
    'Acompañamos el crecimiento musical en etapa primaria mediante sesiones de una hora con máximo dos alumnos por bloque, pausas pedagógicas de treinta minutos y seguimiento continuo de su plan de estudios.',
  heroPrimaryCta: 'Solicitar preinscripción',
  heroSecondaryCta: 'Explorar oferta académica',
  heroStats: [
    { value: '2', label: 'Cupos máx. por sesión' },
    { value: '30 min', label: 'Pausa entre cada clase' },
    { value: 'L–V', label: '08:00 a 16:00 horas' },
  ],
  slides: INSTITUTION_SLIDES,
  offerEyebrow: 'Plan Institucional',
  offerTitle: 'Oferta académica',
  offerDescription:
    'Programas diseñados para educación primaria con evaluaciones mensuales de desempeño y seguimiento por módulos.',
  academicOffers: DEFAULT_ACADEMIC_OFFERS,
  branchesEyebrow: 'Red Institucional',
  branchesTitle: 'Sucursales y horarios',
  branchesDescription:
    'Cada sucursal opera con horarios estructurados de lunes a viernes de 08:00 a 16:00 horas, reservando de 12:00 a 13:30 para almuerzo institucional.',
  branchScheduleLabel: 'Lunes a Viernes · 08:00 – 16:00',
  preEnrollEyebrow: 'Primer paso para visitantes',
  preEnrollTitle: 'Preinscripción sencilla',
  preEnrollDescription:
    'Envía los datos del aspirante. El equipo de la sucursal seleccionada le contactará por WhatsApp y le entregará su código de invitación institucional.',
  preEnrollButtonText: 'Enviar preinscripción',
  morningShiftLabel: 'Matutino (08:00 – 12:00)',
  afternoonShiftLabel: 'Vespertino (13:30 – 16:00)',
  footerText: 'Escuela Primaria Musical · Gestión Académica',
  holidayTheme: 'default',
};

export interface SolicitudAvailableSlot {
  day: DayOfWeek;
  dayLabel: string;
  hourSlot: HourSlot;
  freeCount: number;
}

export interface SolicitudSlide1Config {
  imageUrl: string;
  eyebrow: string;
  title: string;
  locationTitle: string;
  locationText: string;
  instruments: string[];
  locationPhotos?: string[];
}

export interface SolicitudSlide2Config {
  imageUrl: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  weekKey: string;
  availableSlots: SolicitudAvailableSlot[];
}

export interface SolicitudSlide3Config {
  imageUrl: string;
  eyebrow: string;
  title: string;
  initialPaymentText: string;
  monthlyDetailText: string;
  totalMonthlyText: string;
  noteText: string;
}

export interface SolicitudForm {
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  isPublished: boolean;
  wompiUrl: string;
  slide1: SolicitudSlide1Config;
  slide2: SolicitudSlide2Config;
  slide3: SolicitudSlide3Config;
  updatedAt?: unknown;
}


