import type { InstitutionSlide, SiteLandingConfig } from '../types';
import { DEFAULT_SITE_CONFIG } from '../types';

import heroDesktopImg from '../assets/images/keyboard_hero_desktop_1798085954848.jpg';
import modulesSlideImg from '../assets/images/keyboard_modules_slide_1798085954819.jpg';
import scalesSlideImg from '../assets/images/keyboard_scales_slide_1798085954987.jpg';
import feedbackSlideImg from '../assets/images/keyboard_feedback_slide_1798085955882.jpg';

export const BUILTIN_SLIDE_IMAGES: Record<string, string> = {
  'builtin:hero': heroDesktopImg,
  'builtin:modules': modulesSlideImg,
  'builtin:scales': scalesSlideImg,
  'builtin:feedback': feedbackSlideImg,
};

export const DEFAULT_ONLINE_COPY = {
  heroPrimaryCta: 'Inscripción Online',
  heroEyebrow: 'EPM ONLINE · Curso Online de Teclado',
  heroTitle: 'Inscripción Online',
  heroSubtitle:
    'Completa tus datos para reservar tu lugar en los 12 módulos (48 clases) con revisiones personalizadas de nuestros maestros.',
  offerTitle: 'Para confirmar tu inscripción online',
  offerDescription:
    'Completa tus datos en el formulario superior y realiza tu pago directamente desde el botón de Wompi.',
} as const;

export const DEFAULT_ONLINE_COURSE_SLIDES: InstitutionSlide[] = [
  {
    id: 'curso-online-inicio',
    mode: 'online_course',
    imageUrl: 'builtin:hero',
    imagePositionClass: 'object-[78%_35%] md:object-center',
    location: 'EPM ONLINE · Curso virtual',
    title: 'Curso Online de Teclado',
    caption:
      'Aprende a tocar teclado desde la comodidad de tu casa. Solo necesitas el teclado y la pasión por aprender.',
    summaryLine: '48 clases · 12 módulos · Calificación personalizada',
  },
  {
    id: 'curso-online-modulos',
    mode: 'online_course',
    imageUrl: 'builtin:modules',
    imagePositionClass: 'object-center',
    location: 'Estructura del programa',
    title: '48 clases divididas en 12 módulos',
    caption:
      'Avanza paso a paso con 4 semanas por módulo. Repasa cada clase superada las veces que necesites desde tu celular, tableta o computadora.',
    summaryLine: 'Progreso gradual · Acceso desde cualquier lugar',
  },
  {
    id: 'curso-online-contenido',
    mode: 'online_course',
    imageUrl: 'builtin:scales',
    imagePositionClass: 'object-center',
    location: 'Aprendizaje práctico',
    title: 'En cada clase aprenderás',
    caption:
      'Cada lección combina técnica, armonía y lectura musical desde el primer día para que toques con seguridad.',
    highlights: [
      { value: '1 escala', label: 'técnica y digitación' },
      { value: '2 acordes', label: 'armonía y práctica' },
      { value: 'Solfeo', label: 'bases de lectura musical' },
    ],
  },
  {
    id: 'curso-online-evaluaciones',
    mode: 'online_course',
    imageUrl: 'builtin:feedback',
    imagePositionClass: 'object-[center_25%] md:object-[center_30%]',
    location: 'Acompañamiento docente',
    title: 'Actividades y evaluaciones en cada clase',
    caption:
      'Recibe revisiones y calificaciones personalizadas por maestros de nuestra escuela para guiar tu progreso real.',
    summaryLine: 'Seguimiento real · Maestros de Escuela Primaria Musical',
  },
];

export const DEFAULT_ONLINE_SITE_CONFIG: SiteLandingConfig = {
  ...DEFAULT_SITE_CONFIG,
  ...DEFAULT_ONLINE_COPY,
  slides: DEFAULT_ONLINE_COURSE_SLIDES,
};

export function resolveCourseSlideImage(imageUrl?: string): string {
  const value = (imageUrl || '').trim();
  if (!value) return heroDesktopImg;
  return BUILTIN_SLIDE_IMAGES[value] || value;
}

export function getDefaultSlideImageToken(slideId?: string): string | null {
  if (!slideId) return null;
  const match = DEFAULT_ONLINE_COURSE_SLIDES.find((s) => s.id === slideId);
  return match ? match.imageUrl : null;
}

export function hasOnlineCourseSlides(slides: unknown): slides is InstitutionSlide[] {
  return (
    Array.isArray(slides) &&
    slides.length > 0 &&
    slides.some(
      (s) =>
        s &&
        typeof s === 'object' &&
        (s as Partial<InstitutionSlide>).mode === 'online_course'
    )
  );
}

/**
 * Normalizes a Firestore `site_config/landing` document for the current public web.
 * Preserves brand, logo, holidayTheme, and Section 6 pre-enrollment labels on legacy
 * documents while falling back to the current Curso Online de Teclado slides & copy.
 */
export function extractOnlineLandingState(
  data?: Partial<SiteLandingConfig> | null
): SiteLandingConfig {
  if (!data) {
    return {
      ...DEFAULT_ONLINE_SITE_CONFIG,
      slides: DEFAULT_ONLINE_COURSE_SLIDES.map((s) => ({
        ...s,
        highlights: s.highlights ? s.highlights.map((h) => ({ ...h })) : undefined,
      })),
    };
  }

  const isOnlineFormat = hasOnlineCourseSlides(data.slides);

  const resolvedSlides: InstitutionSlide[] = isOnlineFormat
    ? (data.slides as InstitutionSlide[]).map((s, idx) => ({
        id: s.id || `slide-online-${idx + 1}`,
        mode: 'online_course',
        imageUrl: s.imageUrl || DEFAULT_ONLINE_COURSE_SLIDES[0].imageUrl,
        imagePositionClass: s.imagePositionClass || 'object-center',
        location: s.location ?? '',
        title: s.title ?? '',
        caption: s.caption ?? '',
        summaryLine: s.summaryLine ?? '',
        highlights: Array.isArray(s.highlights)
          ? s.highlights.map((h) => ({ value: h.value || '', label: h.label || '' }))
          : undefined,
      }))
    : DEFAULT_ONLINE_COURSE_SLIDES.map((s) => ({
        ...s,
        highlights: s.highlights ? s.highlights.map((h) => ({ ...h })) : undefined,
      }));

  return {
    ...DEFAULT_SITE_CONFIG,
    ...data,
    holidayTheme: data.holidayTheme || 'default',
    brandName: data.brandName || DEFAULT_SITE_CONFIG.brandName,
    logoUrl: data.logoUrl || DEFAULT_SITE_CONFIG.logoUrl,
    heroPrimaryCta: isOnlineFormat
      ? data.heroPrimaryCta || DEFAULT_ONLINE_COPY.heroPrimaryCta
      : DEFAULT_ONLINE_COPY.heroPrimaryCta,
    heroEyebrow: isOnlineFormat
      ? data.heroEyebrow ?? DEFAULT_ONLINE_COPY.heroEyebrow
      : DEFAULT_ONLINE_COPY.heroEyebrow,
    heroTitle: isOnlineFormat
      ? data.heroTitle || DEFAULT_ONLINE_COPY.heroTitle
      : DEFAULT_ONLINE_COPY.heroTitle,
    heroSubtitle: isOnlineFormat
      ? data.heroSubtitle ?? DEFAULT_ONLINE_COPY.heroSubtitle
      : DEFAULT_ONLINE_COPY.heroSubtitle,
    offerTitle: isOnlineFormat
      ? data.offerTitle || DEFAULT_ONLINE_COPY.offerTitle
      : DEFAULT_ONLINE_COPY.offerTitle,
    offerDescription: isOnlineFormat
      ? data.offerDescription ?? DEFAULT_ONLINE_COPY.offerDescription
      : DEFAULT_ONLINE_COPY.offerDescription,
    slides: resolvedSlides,
    heroStats:
      Array.isArray(data.heroStats) && data.heroStats.length === 3
        ? data.heroStats
        : DEFAULT_SITE_CONFIG.heroStats,
    academicOffers:
      Array.isArray(data.academicOffers) && data.academicOffers.length > 0
        ? data.academicOffers
        : undefined,
  };
}
