export type SalvadoranThemeId =
  | 'default'
  | 'enero'
  | 'febrero'
  | 'marzo'
  | 'abril'
  | 'mayo'
  | 'junio'
  | 'julio'
  | 'agosto'
  | 'septiembre'
  | 'octubre'
  | 'noviembre'
  | 'diciembre';

export const SALVADORAN_THEME_IDS: SalvadoranThemeId[] = [
  'default',
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export interface SalvadoranPalette {
  canvas: string;
  surface: string;
  surfaceAlt: string;
  surfaceSoft: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  secondary: string;
}

export interface SalvadoranTheme {
  id: SalvadoranThemeId;
  monthNumber: number; // 0 = Institucional, 1..12 = Enero..Diciembre
  monthLabel: string;
  holidayTitle: string;
  description: string;
  iconsDescription: string;
  palette: SalvadoranPalette;
  svgPatternUrl: string;
}

function makePatternDataUri(innerSvg: string, accent: string, secondary: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240" fill="none"><g stroke="${accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.11" fill="${secondary}" fill-opacity="0.045">${innerSvg}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const SALVADORAN_THEMES: SalvadoranTheme[] = [
  {
    id: 'default',
    monthNumber: 0,
    monthLabel: 'Original EPM',
    holidayTitle: 'Estética Institucional de Conservatorio',
    description: 'Paleta clásica marfil y carmesí sin iconos festivos en el fondo.',
    iconsDescription: 'Fondo liso limpio',
    palette: {
      canvas: '#FAF8F4',
      surface: '#FFFFFF',
      surfaceAlt: '#EBE6DF',
      surfaceSoft: '#F3EFE8',
      border: '#E5E0D8',
      ink: '#1C1917',
      muted: '#5C564F',
      accent: '#9F1239',
      accentHover: '#881337',
      secondary: '#1C1917',
    },
    svgPatternUrl: 'none',
  },
  {
    id: 'enero',
    monthNumber: 1,
    monthLabel: 'Enero',
    holidayTitle: 'Año Nuevo y Acuerdos de Paz (16 de Enero)',
    description: 'Tonos verde paz y dorado sobrio conmemorativos de la concordia nacional.',
    iconsDescription: 'Paloma de la paz, rama de olivo, estrella y nota musical',
    palette: {
      canvas: '#F5F9F8',
      surface: '#FFFFFF',
      surfaceAlt: '#E4EFEA',
      surfaceSoft: '#EEF5F2',
      border: '#D5E4DD',
      ink: '#132420',
      muted: '#495F5A',
      accent: '#0F766E',
      accentHover: '#115E59',
      secondary: '#B45309',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Paloma de la paz -->
      <path d="M36 52c8-12 22-14 32-6 4-8 12-10 18-6-5 6-5 12-2 17 8 2 14 8 15 15-12 2-22 0-30-6-8 6-20 8-33 2 4-5 4-11 0-16z"/>
      <circle cx="77" cy="44" r="1.5"/>
      <!-- Rama de olivo -->
      <path d="M150 76c14-14 28-24 44-30"/>
      <ellipse cx="163" cy="57" rx="5" ry="2.5" transform="rotate(-35 163 57)"/>
      <ellipse cx="176" cy="51" rx="5" ry="2.5" transform="rotate(-25 176 51)"/>
      <ellipse cx="168" cy="70" rx="5" ry="2.5" transform="rotate(20 168 70)"/>
      <ellipse cx="182" cy="63" rx="5" ry="2.5" transform="rotate(25 182 63)"/>
      <!-- Estrella de Año Nuevo -->
      <path d="M62 152l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/>
      <!-- Nota musical -->
      <path d="M174 176v-26l18-5v24"/>
      <circle cx="169" cy="176" r="5"/>
      <circle cx="187" cy="169" r="5"/>
      `,
      '#0F766E',
      '#B45309'
    ),
  },
  {
    id: 'febrero',
    monthNumber: 2,
    monthLabel: 'Febrero',
    holidayTitle: 'Mes del Amor y la Amistad',
    description: 'Paleta rosa cálido y carmesí festivo dedicada a la amistad y la música.',
    iconsDescription: 'Corazones musicales, flor de amistad y corcheas',
    palette: {
      canvas: '#FDF5F7',
      surface: '#FFFFFF',
      surfaceAlt: '#F7E4EA',
      surfaceSoft: '#FAEEF2',
      border: '#F0D7DF',
      ink: '#261217',
      muted: '#6C4B54',
      accent: '#BE123C',
      accentHover: '#9F1239',
      secondary: '#DB2777',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Corazón doble -->
      <path d="M56 76C42 66 34 55 34 45c0-7 5-12 12-12 4 0 8 2 10 6 2-4 6-6 10-6 7 0 12 5 12 12 0 10-8 21-22 31z"/>
      <!-- Corchea con corazón -->
      <path d="M178 44v28"/>
      <path d="M178 44c8 2 14 7 14 13"/>
      <path d="M170 76c-6-4-10-9-10-14 0-3 3-6 6-6 2 0 3 1 4 3 1-2 2-3 4-3 3 0 6 3 6 6 0 5-4 10-10 14z"/>
      <!-- Flor de amistad -->
      <circle cx="62" cy="172" r="5"/>
      <circle cx="62" cy="158" r="6"/>
      <circle cx="75" cy="167" r="6"/>
      <circle cx="70" cy="182" r="6"/>
      <circle cx="54" cy="182" r="6"/>
      <circle cx="49" cy="167" r="6"/>
      <!-- Corazón pequeño + estrella -->
      <path d="M180 184c-10-7-16-15-16-22 0-5 4-9 9-9 3 0 5 2 7 4 2-2 4-4 7-4 5 0 9 4 9 9 0 7-6 15-16 22z"/>
      `,
      '#BE123C',
      '#DB2777'
    ),
  },
  {
    id: 'marzo',
    monthNumber: 3,
    monthLabel: 'Marzo',
    holidayTitle: 'Cuaresma, Semana Santa y Verano',
    description: 'Púrpura ceremonial con matices cálidos de verano y palmas tradicionales.',
    iconsDescription: 'Palmas de Domingo de Ramos, cruz ceremonial y sol de verano',
    palette: {
      canvas: '#F8F6FC',
      surface: '#FFFFFF',
      surfaceAlt: '#EDE8F7',
      surfaceSoft: '#F3EFFA',
      border: '#E1D9F0',
      ink: '#1E162B',
      muted: '#5B4F70',
      accent: '#6D28D9',
      accentHover: '#5B21B6',
      secondary: '#B45309',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Cruz ceremonial -->
      <path d="M58 34v46M42 50h32"/>
      <circle cx="58" cy="50" r="9"/>
      <!-- Palmas -->
      <path d="M162 82c4-20 12-34 26-44"/>
      <path d="M168 64l-12-6M173 54l-12-6M180 46l-10-7M172 68l13-2M178 58l13-1"/>
      <!-- Sol de verano salvadoreño -->
      <circle cx="62" cy="170" r="11"/>
      <path d="M62 148v6M62 186v6M40 170h6M78 170h6M47 155l4 4M73 181l4 4M77 155l-4 4M51 181l-4 4"/>
      <!-- Nota musical -->
      <path d="M174 184v-28l16-4v24"/>
      <circle cx="169" cy="184" r="5"/>
      <circle cx="185" cy="178" r="5"/>
      `,
      '#6D28D9',
      '#B45309'
    ),
  },
  {
    id: 'abril',
    monthNumber: 4,
    monthLabel: 'Abril',
    holidayTitle: 'Pascua y Flor de Izote (Flor Nacional)',
    description: 'Verde botánico fresco inspirado en la primavera y la Flor de Izote salvadoreña.',
    iconsDescription: 'Flor de izote, brotes botánicos y armonía primaveral',
    palette: {
      canvas: '#F4F9F5',
      surface: '#FFFFFF',
      surfaceAlt: '#E2F1E6',
      surfaceSoft: '#ECF6EE',
      border: '#D2E6D7',
      ink: '#12241A',
      muted: '#486353',
      accent: '#047857',
      accentHover: '#065F46',
      secondary: '#0D9488',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Ramillete Flor de Izote -->
      <path d="M58 84V44"/>
      <ellipse cx="58" cy="40" rx="6" ry="8"/>
      <ellipse cx="47" cy="52" rx="6" ry="7" transform="rotate(-25 47 52)"/>
      <ellipse cx="69" cy="52" rx="6" ry="7" transform="rotate(25 69 52)"/>
      <ellipse cx="46" cy="68" rx="6" ry="7" transform="rotate(-30 46 68)"/>
      <ellipse cx="70" cy="68" rx="6" ry="7" transform="rotate(30 70 68)"/>
      <!-- Hojas primaverales -->
      <path d="M156 78c6-18 20-30 36-34-4 18-16 30-36 34z"/>
      <path d="M156 78l24-22"/>
      <!-- Flor de 6 pétalos -->
      <circle cx="62" cy="172" r="5"/>
      <ellipse cx="62" cy="158" rx="4" ry="7"/>
      <ellipse cx="62" cy="186" rx="4" ry="7"/>
      <ellipse cx="48" cy="172" rx="7" ry="4"/>
      <ellipse cx="76" cy="172" rx="7" ry="4"/>
      <!-- Clave / corchea -->
      <path d="M174 184v-28l16-4v24"/>
      <circle cx="169" cy="184" r="5"/>
      <circle cx="185" cy="178" r="5"/>
      `,
      '#047857',
      '#0D9488'
    ),
  },
  {
    id: 'mayo',
    monthNumber: 5,
    monthLabel: 'Mayo',
    holidayTitle: 'Día de la Cruz (3 de Mayo) y Día de la Madre',
    description: 'Terracota floral y verde huerta evocando las cruces adornadas con frutas y flores.',
    iconsDescription: 'Cruz de mayo con banderines, frutas tropicales y flores',
    palette: {
      canvas: '#FCF6F2',
      surface: '#FFFFFF',
      surfaceAlt: '#F7E9DF',
      surfaceSoft: '#FAF0E8',
      border: '#ECDAD0',
      ink: '#261710',
      muted: '#6C5245',
      accent: '#C2410C',
      accentHover: '#9A3412',
      secondary: '#15803D',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Cruz de Mayo con adornos -->
      <path d="M58 34v46M40 50h36"/>
      <path d="M40 50l6 6 6-6 6 6 6-6 6 6 6-6"/>
      <circle cx="48" cy="76" r="4"/>
      <circle cx="68" cy="76" r="4"/>
      <!-- Mango / fruta tropical -->
      <path d="M174 42c10 0 18 8 16 20-2 10-12 18-20 14-7-3-8-14-5-22 2-6 5-12 9-12z"/>
      <path d="M174 42c2-4 6-6 10-5"/>
      <!-- Flor de mayo -->
      <circle cx="62" cy="172" r="4.5"/>
      <circle cx="62" cy="159" r="5.5"/>
      <circle cx="74" cy="168" r="5.5"/>
      <circle cx="69" cy="182" r="5.5"/>
      <circle cx="55" cy="182" r="5.5"/>
      <circle cx="50" cy="168" r="5.5"/>
      <!-- Corazón Día de la Madre -->
      <path d="M178 184c-11-7-17-15-17-22 0-5 4-9 9-9 3 0 6 2 8 4 2-2 5-4 8-4 5 0 9 4 9 9 0 7-6 15-17 22z"/>
      `,
      '#C2410C',
      '#15803D'
    ),
  },
  {
    id: 'junio',
    monthNumber: 6,
    monthLabel: 'Junio',
    holidayTitle: 'Día del Maestro (22 de Junio) y Día del Padre',
    description: 'Azul académico y pizarra institucional en homenaje a docentes y padres.',
    iconsDescription: 'Birrete de maestro, libro de partituras, medalla y pluma',
    palette: {
      canvas: '#F4F7FC',
      surface: '#FFFFFF',
      surfaceAlt: '#E4ECF8',
      surfaceSoft: '#ECF2FA',
      border: '#D5E0F0',
      ink: '#111B33',
      muted: '#4B5B7C',
      accent: '#1D4ED8',
      accentHover: '#1E40AF',
      secondary: '#0F172A',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Birrete -->
      <path d="M36 52l24-11 24 11-24 11z"/>
      <path d="M44 57v12c0 5 32 5 32 0V57"/>
      <path d="M84 52v18"/>
      <!-- Libro abierto -->
      <path d="M150 48c8-4 18-4 26 2 8-6 18-6 26-2v26c-8-4-18-4-26 2-8-6-18-6-26-2z"/>
      <path d="M176 50v26"/>
      <!-- Medalla de honor -->
      <circle cx="60" cy="176" r="11"/>
      <path d="M52 152l8 13 8-13M60 170l2 4 4 .5-3 3 .8 4-3.8-2-3.8 2 .8-4-3-3 4-.5z"/>
      <!-- Nota musical -->
      <path d="M174 184v-28l16-4v24"/>
      <circle cx="169" cy="184" r="5"/>
      <circle cx="185" cy="178" r="5"/>
      `,
      '#1D4ED8',
      '#0F172A'
    ),
  },
  {
    id: 'julio',
    monthNumber: 7,
    monthLabel: 'Julio',
    holidayTitle: 'Previas Agostinas y Día del Estudiante',
    description: 'Dorado solar y ámbar cálido celebrando a la niñez estudiantil y el preludio de feria.',
    iconsDescription: 'Sol salvadoreño, banderines, diploma estudiantil y notas musicales',
    palette: {
      canvas: '#FCF9F1',
      surface: '#FFFFFF',
      surfaceAlt: '#F5ECD8',
      surfaceSoft: '#FAF3E4',
      border: '#EBDFC4',
      ink: '#241B0D',
      muted: '#6A5A40',
      accent: '#B45309',
      accentHover: '#92400E',
      secondary: '#9F1239',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Sol radiante -->
      <circle cx="58" cy="56" r="12"/>
      <path d="M58 34v6M58 72v6M36 56h6M74 56h6M42 40l4 4M70 68l4 4M74 40l-4 4M46 68l-4 4"/>
      <!-- Banderines -->
      <path d="M148 44c16 8 34 8 50 0"/>
      <path d="M154 47l6 12 6-10M170 50l6 12 6-12M186 47l6 12 4-11"/>
      <!-- Pergamino estudiantil -->
      <rect x="44" y="156" width="32" height="24" rx="4"/>
      <path d="M52 164h16M52 172h12"/>
      <!-- Trompeta / notas -->
      <path d="M174 182v-26l18-5v23"/>
      <circle cx="169" cy="182" r="5"/>
      <circle cx="187" cy="175" r="5"/>
      `,
      '#B45309',
      '#9F1239'
    ),
  },
  {
    id: 'agosto',
    monthNumber: 8,
    monthLabel: 'Agosto',
    holidayTitle: 'Fiestas Agostinas (Divino Salvador del Mundo)',
    description: 'Azul feria agostina y rojo festivo en honor al patrono de El Salvador.',
    iconsDescription: 'Rueda de chicago, banderines de feria, farolito y estrella patronal',
    palette: {
      canvas: '#F5F7FC',
      surface: '#FFFFFF',
      surfaceAlt: '#E6ECF7',
      surfaceSoft: '#EEF2FA',
      border: '#D6E0F0',
      ink: '#141B30',
      muted: '#4E5A78',
      accent: '#1E40AF',
      accentHover: '#1E3A8A',
      secondary: '#B91C1C',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Rueda de Chicago -->
      <circle cx="60" cy="56" r="20"/>
      <circle cx="60" cy="56" r="4"/>
      <path d="M60 36v40M40 56h40M46 42l28 28M74 42L46 70M48 76h24"/>
      <!-- Banderines agostinos -->
      <path d="M148 44h52"/>
      <path d="M150 44l8 16 8-16 8 16 8-16 8 16 8-16"/>
      <!-- Farolito -->
      <path d="M62 146v6"/>
      <rect x="50" y="152" width="24" height="26" rx="8"/>
      <path d="M50 165h24M62 152v26"/>
      <!-- Estrella festiva -->
      <path d="M178 152l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z"/>
      `,
      '#1E40AF',
      '#B91C1C'
    ),
  },
  {
    id: 'septiembre',
    monthNumber: 9,
    monthLabel: 'Septiembre',
    holidayTitle: 'Mes Cívico e Independencia Patria (15 de Septiembre)',
    description: 'Azul cobalto de la bandera salvadoreña y blanco puro en homenaje patrio.',
    iconsDescription: 'Bandera salvadoreña, ave nacional Torogoz, antorcha y laureles',
    palette: {
      canvas: '#F2F7FD',
      surface: '#FFFFFF',
      surfaceAlt: '#E0ECFA',
      surfaceSoft: '#EBF3FC',
      border: '#CFE0F5',
      ink: '#0E1C36',
      muted: '#475B7D',
      accent: '#0F47AF',
      accentHover: '#0B368A',
      secondary: '#0A2A66',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Bandera de El Salvador -->
      <path d="M38 38v44"/>
      <rect x="38" y="40" width="40" height="26" rx="2"/>
      <path d="M38 49h40M38 58h40"/>
      <circle cx="58" cy="53.5" r="2.2"/>
      <!-- Antorcha de la libertad -->
      <path d="M172 82l4-24h12l4 24z"/>
      <path d="M178 58c-4-7 2-15 4-18 4 5 8 10 4 18"/>
      <!-- Ave Torogoz estilizada -->
      <path d="M44 166c8-8 20-8 28 0 4 4 4 10 0 14l-14 4-8-6z"/>
      <path d="M72 174l12 14M74 172l14 10"/>
      <circle cx="52" cy="166" r="1.4"/>
      <!-- Escarapela / laureles -->
      <circle cx="178" cy="168" r="13"/>
      <circle cx="178" cy="168" r="6"/>
      <path d="M172 180l-4 12M184 180l4 12"/>
      `,
      '#0F47AF',
      '#0A2A66'
    ),
  },
  {
    id: 'octubre',
    monthNumber: 10,
    monthLabel: 'Octubre',
    holidayTitle: 'Día del Niño (1 de Octubre) y Flor de Maquilishuat',
    description: 'Magenta maquilishuat y tonos festivos celebrando la niñez y el árbol nacional.',
    iconsDescription: 'Piscucha tradicional (cometa), globos, flor de maquilishuat y música',
    palette: {
      canvas: '#FBF4FA',
      surface: '#FFFFFF',
      surfaceAlt: '#F4E3F3',
      surfaceSoft: '#F8ECF7',
      border: '#EBD6E9',
      ink: '#27132A',
      muted: '#684C6B',
      accent: '#A21CAF',
      accentHover: '#86198F',
      secondary: '#4C1D95',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Piscucha (cometa salvadoreña) -->
      <path d="M58 34l18 20-18 22-18-22z"/>
      <path d="M58 34v42M40 54h36M58 76c4 6-4 10 2 14"/>
      <!-- Globos Día del Niño -->
      <ellipse cx="166" cy="52" rx="10" ry="13"/>
      <ellipse cx="186" cy="58" rx="9" ry="12"/>
      <path d="M166 65v18M186 70v16"/>
      <!-- Flor de Maquilishuat (5 pétalos) -->
      <circle cx="62" cy="172" r="4"/>
      <circle cx="62" cy="158" r="6"/>
      <circle cx="75" cy="168" r="6"/>
      <circle cx="70" cy="183" r="6"/>
      <circle cx="54" cy="183" r="6"/>
      <circle cx="49" cy="168" r="6"/>
      <!-- Nota musical -->
      <path d="M174 184v-28l16-4v24"/>
      <circle cx="169" cy="184" r="5"/>
      <circle cx="185" cy="178" r="5"/>
      `,
      '#A21CAF',
      '#4C1D95'
    ),
  },
  {
    id: 'noviembre',
    monthNumber: 11,
    monthLabel: 'Noviembre',
    holidayTitle: 'Día de los Santos (2 Nov) y Primer Grito (5 Nov)',
    description: 'Cempasúchil ámbar y violeta conmemorando tradiciones familiares e historia patria.',
    iconsDescription: 'Flor de cempasúchil, Campana de La Merced (5 Nov) y vela tradicional',
    palette: {
      canvas: '#FDF8F0',
      surface: '#FFFFFF',
      surfaceAlt: '#F6EBD8',
      surfaceSoft: '#FAF2E4',
      border: '#EDE0CA',
      ink: '#261A0E',
      muted: '#6B5542',
      accent: '#B45309',
      accentHover: '#92400E',
      secondary: '#5B21B6',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Campana de La Merced (5 de Noviembre) -->
      <path d="M44 70h32l-4-18c-1-9-6-14-12-14s-11 5-12 14z"/>
      <circle cx="60" cy="75" r="3.5"/>
      <path d="M60 34v4"/>
      <!-- Flor de Cempasúchil -->
      <circle cx="176" cy="58" r="12"/>
      <circle cx="176" cy="58" r="6"/>
      <path d="M176 40v6M176 70v6M158 58h6M188 58h6M163 45l4 4M185 67l4 4M189 45l-4 4M167 67l-4 4"/>
      <!-- Vela conmemorativa -->
      <rect x="52" y="160" width="16" height="24" rx="2"/>
      <path d="M60 156c-4-4 0-10 0-12 0 2 4 8 0 12z"/>
      <!-- Corona floral -->
      <circle cx="176" cy="172" r="14"/>
      <circle cx="176" cy="172" r="7"/>
      `,
      '#B45309',
      '#5B21B6'
    ),
  },
  {
    id: 'diciembre',
    monthNumber: 12,
    monthLabel: 'Diciembre',
    holidayTitle: 'Navidad y Fin de Año Salvadoreño',
    description: 'Verde pino y carmesí navideño para celebrar el cierre del año lectivo.',
    iconsDescription: 'Pino navideño, estrella de Belén, campanas y esfera festiva',
    palette: {
      canvas: '#F4F9F5',
      surface: '#FFFFFF',
      surfaceAlt: '#E4F0E7',
      surfaceSoft: '#EDF5EF',
      border: '#D4E4D8',
      ink: '#132219',
      muted: '#4A6153',
      accent: '#15803D',
      accentHover: '#166534',
      secondary: '#9F1239',
    },
    svgPatternUrl: makePatternDataUri(
      `
      <!-- Pino navideño -->
      <path d="M60 36l-16 20h10l-14 18h40L66 56h10z"/>
      <path d="M56 74v8h8v-8"/>
      <!-- Estrella de Belén -->
      <path d="M176 38l4 12 12 4-12 4-4 12-4-12-12-4 12-4z"/>
      <path d="M176 34v40M156 54h40" stroke-opacity="0.06"/>
      <!-- Campanas navideñas -->
      <path d="M46 174h28l-4-14c-1-7-5-11-10-11s-9 4-10 11z"/>
      <circle cx="60" cy="178" r="3"/>
      <!-- Esfera navideña -->
      <circle cx="176" cy="172" r="13"/>
      <path d="M172 156h8M176 152v4M164 172h24"/>
      `,
      '#15803D',
      '#9F1239'
    ),
  },
];

export function getSalvadoranTheme(themeId?: string | null): SalvadoranTheme {
  const found = SALVADORAN_THEMES.find((t) => t.id === themeId);
  return found || SALVADORAN_THEMES[0];
}

export function getCurrentSalvadoranMonthThemeId(): SalvadoranThemeId {
  const monthIdx = new Date().getMonth() + 1; // 1..12
  const found = SALVADORAN_THEMES.find((t) => t.monthNumber === monthIdx);
  return found ? found.id : 'default';
}

export function applySalvadoranThemeToDocument(themeId?: string | null): SalvadoranTheme {
  const theme = getSalvadoranTheme(themeId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--epm-canvas', theme.palette.canvas);
    root.style.setProperty('--epm-surface', theme.palette.surface);
    root.style.setProperty('--epm-surface-alt', theme.palette.surfaceAlt);
    root.style.setProperty('--epm-surface-soft', theme.palette.surfaceSoft);
    root.style.setProperty('--epm-border', theme.palette.border);
    root.style.setProperty('--epm-ink', theme.palette.ink);
    root.style.setProperty('--epm-muted', theme.palette.muted);
    root.style.setProperty('--epm-accent', theme.palette.accent);
    root.style.setProperty('--epm-accent-hover', theme.palette.accentHover);
    root.style.setProperty('--epm-secondary', theme.palette.secondary);
    root.style.setProperty('--epm-bg-pattern', theme.svgPatternUrl);
    root.setAttribute('data-epm-theme', theme.id);
  }
  return theme;
}
