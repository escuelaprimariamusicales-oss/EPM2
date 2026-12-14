import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  FileCheck2,
  PlayCircle,
  Save,
  Video,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getOnlineClassOrder,
  makeOnlineClassDocId,
  parseVideoEmbedUrl,
} from '../lib/scheduleUtils';
import { OnlineClassContent } from '../types';

interface OnlineModulesAdminProps {
  branchId: string;
  branchAdminUid: string;
  classContents: OnlineClassContent[];
  onSavedFeedback: (msg: string) => void;
}

const MODULES = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKS = [1, 2, 3, 4] as const;

export const OnlineModulesAdmin: React.FC<OnlineModulesAdminProps> = ({
  branchId,
  branchAdminUid,
  classContents,
  onSavedFeedback,
}) => {
  const [selectedModule, setSelectedModule] = useState<number>(1);
  const [selectedWeek, setSelectedWeek] = useState<number>(1);

  const [moduleTitle, setModuleTitle] = useState('');
  const [classTitle, setClassTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [readingTitle, setReadingTitle] = useState('');
  const [readingUrl, setReadingUrl] = useState('');
  const [readingContent, setReadingContent] = useState('');
  const [activityTitle, setActivityTitle] = useState('');
  const [activityInstructions, setActivityInstructions] = useState('');
  const [evaluationTitle, setEvaluationTitle] = useState('');
  const [evaluationInstructions, setEvaluationInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const contentByKey = useMemo(() => {
    const map = new Map<string, OnlineClassContent>();
    for (const item of classContents) {
      map.set(`${item.moduleNumber}_${item.weekNumber}`, item);
    }
    return map;
  }, [classContents]);

  const currentDoc = contentByKey.get(`${selectedModule}_${selectedWeek}`) || null;

  useEffect(() => {
    setLocalError(null);
    const existingModuleTitle =
      currentDoc?.moduleTitle ||
      classContents.find((c) => c.moduleNumber === selectedModule && c.moduleTitle)?.moduleTitle ||
      `Módulo ${selectedModule}`;

    setModuleTitle(existingModuleTitle);
    setClassTitle(currentDoc?.classTitle || `Clase Semana ${selectedWeek}`);
    setVideoUrl(currentDoc?.videoUrl || '');
    setReadingTitle(currentDoc?.readingTitle || '');
    setReadingUrl(currentDoc?.readingUrl || '');
    setReadingContent(currentDoc?.readingContent || '');
    setActivityTitle(currentDoc?.activityTitle || '');
    setActivityInstructions(currentDoc?.activityInstructions || '');
    setEvaluationTitle(currentDoc?.evaluationTitle || '');
    setEvaluationInstructions(currentDoc?.evaluationInstructions || '');
  }, [selectedModule, selectedWeek, currentDoc, classContents]);

  const totalPublishedCount = useMemo(
    () => classContents.filter((c) => c.isPublished).length,
    [classContents]
  );

  const videoPreview = useMemo(() => parseVideoEmbedUrl(videoUrl), [videoUrl]);

  const persistClass = async (publish: boolean) => {
    setLocalError(null);
    if (publish) {
      const hasAnyContent =
        videoUrl.trim().length > 0 ||
        readingContent.trim().length > 0 ||
        readingUrl.trim().length > 0 ||
        activityInstructions.trim().length > 0 ||
        evaluationInstructions.trim().length > 0;
      if (!hasAnyContent) {
        setLocalError(
          'Agrega al menos un video, material de lectura, actividad o evaluación antes de publicar esta semana.'
        );
        return;
      }
    }

    const docId = makeOnlineClassDocId(branchId, selectedModule, selectedWeek);
    const classOrder = getOnlineClassOrder(selectedModule, selectedWeek);

    setSaving(true);
    try {
      await setDoc(doc(db, 'online_class_contents', docId), {
        id: docId,
        branchId,
        branchAdminUid,
        moduleNumber: selectedModule,
        weekNumber: selectedWeek,
        classOrder,
        moduleTitle: (moduleTitle.trim() || `Módulo ${selectedModule}`).slice(0, 100),
        classTitle: (classTitle.trim() || `Clase Semana ${selectedWeek}`).slice(0, 140),
        videoUrl: videoUrl.trim().slice(0, 600),
        readingTitle: readingTitle.trim().slice(0, 140),
        readingUrl: readingUrl.trim().slice(0, 600),
        readingContent: readingContent.trim().slice(0, 4000),
        activityTitle: activityTitle.trim().slice(0, 140),
        activityInstructions: activityInstructions.trim().slice(0, 2500),
        evaluationTitle: evaluationTitle.trim().slice(0, 140),
        evaluationInstructions: evaluationInstructions.trim().slice(0, 2500),
        isPublished: publish,
        updatedAt: serverTimestamp(),
      });
      onSavedFeedback(
        publish
          ? `Módulo ${selectedModule} · Semana ${selectedWeek} guardado y publicado para los alumnos de EPM ONLINE.`
          : `Módulo ${selectedModule} · Semana ${selectedWeek} ocultado ("Contenido exclusivo próximamente").`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo guardar el contenido.');
      handleFirestoreError(err, OperationType.WRITE, `online_class_contents/${docId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-epm-muted">
            Aula Virtual Exclusiva · EPM ONLINE
          </p>
          <h2 className="text-xl sm:text-2xl font-serif font-semibold text-epm-ink mt-0.5">
            Módulos de clases (12 módulos · 4 semanas por módulo)
          </h2>
          <p className="text-xs text-epm-muted mt-1">
            Carga 1 video, 1 material de lectura, 1 actividad y 1 evaluación por cada semana. Las clases sin publicar mostrarán «Contenido exclusivo próximamente».
          </p>
        </div>
        <div className="shrink-0 bg-epm-canvas border border-epm-border rounded-xl px-4 py-3 text-left sm:text-right">
          <p className="text-[11px] text-epm-muted">Clases publicadas</p>
          <p className="text-2xl font-serif font-semibold text-epm-accent tabular-nums">
            {totalPublishedCount} / 48
          </p>
        </div>
      </div>

      {/* 12-Module Selector */}
      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-epm-ink">1. Selecciona el módulo</h3>
          <span className="text-xs text-epm-muted tabular-nums">
            Módulo {selectedModule} de 12
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {MODULES.map((modNum) => {
            const publishedWeeks = WEEKS.filter(
              (w) => contentByKey.get(`${modNum}_${w}`)?.isPublished
            ).length;
            const active = selectedModule === modNum;
            return (
              <button
                key={modNum}
                type="button"
                onClick={() => {
                  setSelectedModule(modNum);
                  setSelectedWeek(1);
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-epm-accent text-white border-epm-accent'
                    : 'bg-epm-canvas text-epm-ink border-epm-border hover:border-epm-accent/50'
                }`}
              >
                <p className="text-xs font-semibold">Módulo {modNum}</p>
                <p
                  className={`text-[11px] mt-1 font-mono tabular-nums ${
                    active ? 'text-white/85' : 'text-epm-muted'
                  }`}
                >
                  {publishedWeeks}/4 semanas
                </p>
              </button>
            );
          })}
        </div>

        {/* 4-Week Selector */}
        <div className="pt-4 border-t border-epm-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-epm-ink">
              2. Semanas del Módulo {selectedModule}
            </h3>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              {WEEKS.map((wk) => {
                const wkDoc = contentByKey.get(`${selectedModule}_${wk}`);
                const isPub = Boolean(wkDoc?.isPublished);
                const active = selectedWeek === wk;
                return (
                  <button
                    key={wk}
                    type="button"
                    onClick={() => setSelectedWeek(wk)}
                    className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-epm-ink text-white border-epm-ink'
                        : 'bg-epm-canvas text-epm-ink border-epm-border hover:bg-white'
                    }`}
                  >
                    {isPub ? (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-emerald-300' : 'text-emerald-700'
                        }`}
                      />
                    ) : (
                      <EyeOff
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-white/70' : 'text-epm-muted'
                        }`}
                      />
                    )}
                    <span>Semana {wk}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Editor for selected Module & Week */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void persistClass(true);
        }}
        className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-epm-border">
          <div>
            <p className="text-xs font-mono text-epm-accent">
              Módulo {selectedModule} · Semana {selectedWeek} (Clase {getOnlineClassOrder(selectedModule, selectedWeek)} de 48)
            </p>
            <h3 className="text-lg font-serif font-semibold text-epm-ink">
              Contenido semanal de la clase
            </h3>
          </div>
          <span
            className={`text-xs font-medium ${
              currentDoc?.isPublished ? 'text-emerald-800' : 'text-epm-muted'
            }`}
          >
            Estado actual: {currentDoc?.isPublished ? 'Publicado para alumnos' : 'Sin publicar (Próximamente)'}
          </span>
        </div>

        {localError && (
          <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-xs">
            {localError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-epm-ink mb-1">
              Nombre del Módulo {selectedModule}
            </label>
            <input
              type="text"
              maxLength={100}
              value={moduleTitle}
              onChange={(e) => setModuleTitle(e.target.value)}
              placeholder={`Módulo ${selectedModule}`}
              className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-epm-ink mb-1">
              Título de la clase (Semana {selectedWeek})
            </label>
            <input
              type="text"
              maxLength={140}
              value={classTitle}
              onChange={(e) => setClassTitle(e.target.value)}
              placeholder={`Ej. Postura, digitación y lectura rítmica`}
              className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
            />
          </div>
        </div>

        {/* 4 Content Boxes: Video, Lectura, Actividad, Evaluación */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Cuadro 1: Video */}
          <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-epm-ink">
              <Video className="w-4 h-4 text-epm-accent" />
              <span>1. Video de la clase</span>
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Enlace del video (YouTube, Vimeo, Google Drive o MP4)
              </label>
              <input
                type="url"
                maxLength={600}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>

            {videoPreview && (
              <div className="rounded-lg overflow-hidden border border-epm-border bg-black aspect-video">
                {videoPreview.type === 'direct' ? (
                  <video controls className="w-full h-full" src={videoPreview.embedUrl} />
                ) : videoPreview.type === 'external' ? (
                  <div className="w-full h-full bg-epm-ink text-white flex flex-col items-center justify-center p-4 text-center gap-2">
                    <PlayCircle className="w-8 h-8 text-white/80" />
                    <p className="text-xs text-white/80">Enlace externo configurado</p>
                    <a
                      href={videoPreview.embedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs underline text-amber-300"
                    >
                      Probar video en nueva pestaña
                    </a>
                  </div>
                ) : (
                  <iframe
                    src={videoPreview.embedUrl}
                    title="Vista previa del video"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                )}
              </div>
            )}
          </div>

          {/* Cuadro 2: Material de lectura */}
          <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-epm-ink">
              <BookOpen className="w-4 h-4 text-epm-accent" />
              <span>2. Material de lectura (1 recurso)</span>
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">Título del material</label>
              <input
                type="text"
                maxLength={140}
                value={readingTitle}
                onChange={(e) => setReadingTitle(e.target.value)}
                placeholder="Ej. Partitura y guía de estudio Semana 1"
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Enlace a PDF / documento (opcional)
              </label>
              <input
                type="url"
                maxLength={600}
                value={readingUrl}
                onChange={(e) => setReadingUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Contenido o resumen de lectura
              </label>
              <textarea
                rows={4}
                maxLength={4000}
                value={readingContent}
                onChange={(e) => setReadingContent(e.target.value)}
                placeholder="Redacta aquí la explicación teórica o las indicaciones de lectura para el alumno..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
          </div>

          {/* Cuadro 3: Actividad */}
          <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-epm-ink">
              <ClipboardCheck className="w-4 h-4 text-epm-accent" />
              <span>3. Actividad práctica (1 entrega)</span>
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">Título de la actividad</label>
              <input
                type="text"
                maxLength={140}
                value={activityTitle}
                onChange={(e) => setActivityTitle(e.target.value)}
                placeholder="Ej. Ejercicio rítmico y práctica de digitación"
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Instrucciones de la actividad para el alumno
              </label>
              <textarea
                rows={4}
                maxLength={2500}
                value={activityInstructions}
                onChange={(e) => setActivityInstructions(e.target.value)}
                placeholder="Describe qué debe practicar o enviar el alumno (por ejemplo: enlace a video corto o descripción del ejercicio)..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
          </div>

          {/* Cuadro 4: Evaluación */}
          <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-epm-ink">
              <FileCheck2 className="w-4 h-4 text-epm-accent" />
              <span>4. Evaluación semanal (1 entrega)</span>
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">Título de la evaluación</label>
              <input
                type="text"
                maxLength={140}
                value={evaluationTitle}
                onChange={(e) => setEvaluationTitle(e.target.value)}
                placeholder="Ej. Evaluación de lectura y repertorio semanal"
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Preguntas o criterios de evaluación
              </label>
              <textarea
                rows={4}
                maxLength={2500}
                value={evaluationInstructions}
                onChange={(e) => setEvaluationInstructions(e.target.value)}
                placeholder="Escribe las preguntas o reto evaluativo que el alumno debe enviar para desbloquear la siguiente clase..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {currentDoc?.isPublished ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistClass(false)}
              className="px-4 py-2.5 text-xs font-medium border border-epm-border text-epm-muted hover:text-epm-ink rounded-lg cursor-pointer"
            >
              Ocultar clase (volver a Próximamente)
            </button>
          ) : (
            <span className="text-xs text-epm-muted">
              Al publicar, esta clase quedará disponible según el avance del alumno.
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? 'Guardando...'
                : `Guardar y publicar Módulo ${selectedModule} · Semana ${selectedWeek}`}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
