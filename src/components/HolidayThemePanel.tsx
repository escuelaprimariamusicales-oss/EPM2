import React from 'react';
import { Calendar, Check, Palette, RotateCcw, Sparkles } from 'lucide-react';
import {
  getCurrentSalvadoranMonthThemeId,
  getSalvadoranTheme,
  SALVADORAN_THEMES,
  SalvadoranThemeId,
} from '../lib/salvadoranThemes';

interface HolidayThemePanelProps {
  activeThemeId: SalvadoranThemeId;
  busy?: boolean;
  onApplyTheme: (themeId: SalvadoranThemeId) => Promise<void> | void;
  compact?: boolean;
}

export const HolidayThemePanel: React.FC<HolidayThemePanelProps> = ({
  activeThemeId,
  busy = false,
  onApplyTheme,
  compact = false,
}) => {
  const activeTheme = getSalvadoranTheme(activeThemeId);
  const currentMonthThemeId = getCurrentSalvadoranMonthThemeId();
  const currentMonthTheme = getSalvadoranTheme(currentMonthThemeId);

  return (
    <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-epm-border">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-epm-accent">
            <Palette className="w-4 h-4 shrink-0" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Ambientación Global · El Salvador
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-serif font-semibold text-epm-ink">
            Paleta de colores e iconos festivos de toda la plataforma
          </h3>
          <p className="text-xs text-epm-muted leading-relaxed max-w-2xl">
            Cambia al instante los colores y los iconos decorativos del fondo en la web pública y en todos los paneles (Administración, Sucursales, Socios y Alumnos) según las festividades de cada mes en El Salvador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || activeThemeId === currentMonthThemeId}
            onClick={() => void onApplyTheme(currentMonthThemeId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Usar mes actual ({currentMonthTheme.monthLabel})</span>
          </button>
          {activeThemeId !== 'default' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onApplyTheme('default')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-epm-border bg-epm-canvas text-epm-ink rounded-lg hover:bg-white disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Original EPM</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Theme Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-epm-canvas border border-epm-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-lg border border-epm-border shrink-0 flex items-center justify-center"
            style={{
              backgroundColor: activeTheme.palette.canvas,
              backgroundImage: activeTheme.svgPatternUrl,
              backgroundSize: '120px 120px',
            }}
          >
            <span
              className="w-4 h-4 rounded-full border border-white/70"
              style={{ backgroundColor: activeTheme.palette.accent }}
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-epm-ink truncate">
              Tema activo: {activeTheme.monthLabel} · {activeTheme.holidayTitle}
            </p>
            <p className="text-xs text-epm-muted truncate">
              Iconos de fondo: {activeTheme.iconsDescription}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            title="Fondo"
            className="w-5 h-5 rounded border border-epm-border"
            style={{ backgroundColor: activeTheme.palette.canvas }}
          />
          <span
            title="Color principal"
            className="w-5 h-5 rounded border border-black/10"
            style={{ backgroundColor: activeTheme.palette.accent }}
          />
          <span
            title="Acento secundario"
            className="w-5 h-5 rounded border border-black/10"
            style={{ backgroundColor: activeTheme.palette.secondary }}
          />
        </div>
      </div>

      {/* 13 Themes Grid (Original + 12 Salvadoran Months) */}
      <div
        className={`grid grid-cols-1 ${
          compact ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
        } gap-3`}
      >
        {SALVADORAN_THEMES.map((theme) => {
          const isSelected = theme.id === activeThemeId;
          const isCurrentCalendarMonth = theme.id === currentMonthThemeId;

          return (
            <button
              key={theme.id}
              type="button"
              disabled={busy}
              onClick={() => void onApplyTheme(theme.id)}
              className={`group text-left rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 disabled:opacity-60 ${
                isSelected
                  ? 'border-epm-accent bg-epm-accent/5 ring-1 ring-epm-accent/30'
                  : 'border-epm-border bg-white hover:border-epm-accent/60 hover:bg-epm-canvas/40'
              }`}
            >
              {/* Pattern & Swatch Preview Banner */}
              <div className="space-y-2.5 w-full">
                <div
                  className="w-full h-16 rounded-lg border relative overflow-hidden flex items-center justify-between px-3"
                  style={{
                    backgroundColor: theme.palette.canvas,
                    borderColor: theme.palette.border,
                    backgroundImage: theme.svgPatternUrl,
                    backgroundRepeat: 'repeat',
                    backgroundSize: '130px 130px',
                  }}
                >
                  <div className="flex items-center gap-1.5 z-10">
                    <span
                      className="w-6 h-6 rounded-md shadow-xs border border-white/80"
                      style={{ backgroundColor: theme.palette.accent }}
                    />
                    <span
                      className="w-4 h-4 rounded-md border border-white/80"
                      style={{ backgroundColor: theme.palette.secondary }}
                    />
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-white z-10"
                    style={{ backgroundColor: theme.palette.accent }}
                  >
                    {theme.monthLabel}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-epm-ink truncate">
                      {theme.holidayTitle}
                    </span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-epm-accent shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-epm-muted leading-snug line-clamp-2">
                    {theme.description}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-epm-border/70 flex items-center justify-between gap-2 w-full text-[11px]">
                <span className="text-epm-muted truncate">
                  {theme.iconsDescription}
                </span>
                {isSelected ? (
                  <span className="font-semibold text-epm-accent shrink-0">Activo</span>
                ) : isCurrentCalendarMonth ? (
                  <span className="inline-flex items-center gap-1 font-medium text-epm-ink shrink-0">
                    <Sparkles className="w-3 h-3 text-epm-accent" />
                    Mes actual
                  </span>
                ) : (
                  <span className="font-medium text-epm-muted group-hover:text-epm-accent shrink-0">
                    Aplicar
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
