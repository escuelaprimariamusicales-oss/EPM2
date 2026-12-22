import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  FileCheck2,
  Loader2,
  Save,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  deleteOnlineClassFilesBatch,
  uploadOnlineClassFile,
} from '../lib/onlineFileStorage';
import {
  getOnlineClassOrder,
  makeOnlineClassDocId,
} from '../lib/scheduleUtils';
import { OnlineClassContent } from '../types';
import { OnlineClassFilePreview } from './OnlineClassFilePreview';

interface OnlineModulesAdminProps {
  branchId: string;
  branchAdminUid: string;
  classContents: OnlineClassContent[];
  onSavedFeedback: (msg: string) => void;
}

type UploadSlotKey = 'video' | 'reading' | 'activity' | 'evaluation';

const MODULES = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKS = [1, 2, 3, 4] as const;

function getDocFileUrls(item: OnlineClassContent | null): string[] {
  if (!item) return [];
  return [
    item.videoUrl,
    item.readingUrl,
    item.activityFileUrl,
    item.evaluationFileUrl,
  ]
    .map((u) => (u || '').trim())
    .filter(Boolean);
}

function getDocVersionKey(item: OnlineClassContent | null): string {
  if (!item) return 'none';
  const ts = item.updatedAt as { seconds?: number; nanoseconds?: number } | null | undefined;
  const tsKey =
    ts && typeof ts === 'object' && typeof ts.seconds === 'number'
      ? `${ts.seconds}_${ts.nanoseconds ?? 0}`
      : String(item.isPublished);
  return `${item.id}_${tsKey}`;
}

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
  const [videoFileName, setVideoFileName] = useState('');
  const [videoFileMime, setVideoFileMime] = useState('');

  const [readingTitle, setReadingTitle] = useState('');
  const [readingUrl, setReadingUrl] = useState('');
  const [readingFileName, setReadingFileName] = useState('');
  const [readingFileMime, setReadingFileMime] = useState('');
  const [readingContent, setReadingContent] = useState('');

  const [activityTitle, setActivityTitle] = useState('');
  const [activityInstructions, setActivityInstructions] = useState('');
  const [activityFileUrl, setActivityFileUrl] = useState('');
  const [activityFileName, setActivityFileName] = useState('');
  const [activityFileMime, setActivityFileMime] = useState('');

  const [evaluationTitle, setEvaluationTitle] = useState('');
  const [evaluationInstructions, setEvaluationInstructions] = useState('');
  const [evaluationFileUrl, setEvaluationFileUrl] = useState('');
  const [evaluationFileName, setEvaluationFileName] = useState('');
  const [evaluationFileMime, setEvaluationFileMime] = useState('');

  const [uploadingSlot, setUploadingSlot] = useState<UploadSlotKey | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteWeek, setConfirmDeleteWeek] = useState(false);
  const [confirmDeleteModule, setConfirmDeleteModule] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [moduleSubtitles, setModuleSubtitles] = useState<Record<string, string>>({});
  const [comingSoonSubtitleInput, setComingSoonSubtitleInput] = useState('');
  const [savingSubtitle, setSavingSubtitle] = useState(false);

  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const readingInputRef = useRef<HTMLInputElement | null>(null);
  const activityInputRef = useRef<HTMLInputElement | null>(null);
  const evaluationInputRef = useRef<HTMLInputElement | null>(null);

  const contentByKey = useMemo(() => {
    const map = new Map<string, OnlineClassContent>();
    for (const item of classContents) {
      map.set(`${item.moduleNumber}_${item.weekNumber}`, item);
    }
    return map;
  }, [classContents]);

  const currentDoc = contentByKey.get(`${selectedModule}_${selectedWeek}`) || null;
  const currentDocVersion = getDocVersionKey(currentDoc);
  const moduleSavedDocs = useMemo(
    () =>
      WEEKS.map((w) => contentByKey.get(`${selectedModule}_${w}`)).filter(
        (d): d is OnlineClassContent => Boolean(d)
      ),
    [contentByKey, selectedModule]
  );

  useEffect(() => {
    setLocalError(null);
    setConfirmDeleteWeek(false);
    setConfirmDeleteModule(false);
    const existingModuleTitle =
      currentDoc?.moduleTitle ||
      classContents.find((c) => c.moduleNumber === selectedModule && c.moduleTitle)?.moduleTitle ||
      `Módulo ${selectedModule}`;

    setModuleTitle(existingModuleTitle);
    setClassTitle(currentDoc?.classTitle || `Clase Semana ${selectedWeek}`);

    setVideoUrl(currentDoc?.videoUrl || '');
    setVideoFileName(currentDoc?.videoFileName || '');
    setVideoFileMime(currentDoc?.videoFileMime || '');

    setReadingTitle(currentDoc?.readingTitle || '');
    setReadingUrl(currentDoc?.readingUrl || '');
    setReadingFileName(currentDoc?.readingFileName || '');
    setReadingFileMime(currentDoc?.readingFileMime || '');
    setReadingContent(currentDoc?.readingContent || '');

    setActivityTitle(currentDoc?.activityTitle || '');
    setActivityInstructions(currentDoc?.activityInstructions || '');
    setActivityFileUrl(currentDoc?.activityFileUrl || '');
    setActivityFileName(currentDoc?.activityFileName || '');
    setActivityFileMime(currentDoc?.activityFileMime || '');

    setEvaluationTitle(currentDoc?.evaluationTitle || '');
    setEvaluationInstructions(currentDoc?.evaluationInstructions || '');
    setEvaluationFileUrl(currentDoc?.evaluationFileUrl || '');
    setEvaluationFileName(currentDoc?.evaluationFileName || '');
    setEvaluationFileMime(currentDoc?.evaluationFileMime || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModule, selectedWeek, currentDocVersion]);

  useEffect(() => {
    if (!branchId) return;
    const noticesRef = doc(db, 'online_module_notices', branchId);
    const unsub = onSnapshot(
      noticesRef,
      (snap) => {
        if (!snap.exists()) {
          setModuleSubtitles({});
          return;
        }
        const raw = snap.data()?.subtitles;
        const clean: Record<string, string> = {};
        if (raw && typeof raw === 'object') {
          for (const m of MODULES) {
            const key = String(m);
            const val = (raw as Record<string, unknown>)[key];
            if (typeof val === 'string' && val.trim().length > 0) {
              clean[key] = val.trim().slice(0, 240);
            }
          }
        }
        setModuleSubtitles(clean);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `online_module_notices/${branchId}`);
      }
    );
    return () => unsub();
  }, [branchId]);

  const savedModuleSubtitle = moduleSubtitles[String(selectedModule)] || '';

  useEffect(() => {
    setComingSoonSubtitleInput(savedModuleSubtitle);
  }, [selectedModule, savedModuleSubtitle]);

  const saveComingSoonSubtitle = async (nextRaw: string) => {
    if (!branchId) return;
    const key = String(selectedModule);
    const trimmed = nextRaw.trim().slice(0, 240);
    const nextSubtitles: Record<string, string> = {};
    for (const m of MODULES) {
      const mKey = String(m);
      if (mKey === key) {
        if (trimmed) nextSubtitles[mKey] = trimmed;
      } else if (moduleSubtitles[mKey]?.trim()) {
        nextSubtitles[mKey] = moduleSubtitles[mKey].trim().slice(0, 240);
      }
    }

    setLocalError(null);
    setSavingSubtitle(true);
    try {
      await setDoc(doc(db, 'online_module_notices', branchId), {
        branchId,
        subtitles: nextSubtitles,
        updatedAt: serverTimestamp(),
      });
      setComingSoonSubtitleInput(trimmed);
      onSavedFeedback(
        trimmed
          ? `Subtítulo del Módulo ${selectedModule} guardado. Los alumnos lo verán debajo de «Contenido exclusivo próximamente».`
          : `Subtítulo del Módulo ${selectedModule} eliminado.`
      );
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudo guardar el subtítulo del módulo.'
      );
      handleFirestoreError(err, OperationType.WRITE, `online_module_notices/${branchId}`);
    } finally {
      setSavingSubtitle(false);
    }
  };

  const totalPublishedCount = useMemo(
    () => classContents.filter((c) => c.isPublished).length,
    [classContents]
  );

  const handleFileUpload = async (slot: UploadSlotKey, file: File | null | undefined) => {
    if (!file) return;
    setLocalError(null);
    setUploadingSlot(slot);
    setUploadProgress(5);

    try {
      const uploaded = await uploadOnlineClassFile(file, branchId, (pct) => {
        setUploadProgress(pct);
      });

      if (slot === 'video') {
        setVideoUrl(uploaded.url);
        setVideoFileName(uploaded.fileName);
        setVideoFileMime(uploaded.mimeType);
      } else if (slot === 'reading') {
        setReadingUrl(uploaded.url);
        setReadingFileName(uploaded.fileName);
        setReadingFileMime(uploaded.mimeType);
      } else if (slot === 'activity') {
        setActivityFileUrl(uploaded.url);
        setActivityFileName(uploaded.fileName);
        setActivityFileMime(uploaded.mimeType);
      } else {
        setEvaluationFileUrl(uploaded.url);
        setEvaluationFileName(uploaded.fileName);
        setEvaluationFileMime(uploaded.mimeType);
      }
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'No pudimos subir el archivo seleccionado. Inténtalo de nuevo.'
      );
    } finally {
      setUploadingSlot(null);
      setUploadProgress(0);
    }
  };

  const hasAnyContent =
    videoUrl.trim().length > 0 ||
    readingContent.trim().length > 0 ||
    readingUrl.trim().length > 0 ||
    activityInstructions.trim().length > 0 ||
    activityFileUrl.trim().length > 0 ||
    evaluationInstructions.trim().length > 0 ||
    evaluationFileUrl.trim().length > 0;

  const deleteCurrentWeekContent = async () => {
    const docId = currentDoc?.id || makeOnlineClassDocId(branchId, selectedModule, selectedWeek);
    const previousFileUrls = getDocFileUrls(currentDoc);
    setLocalError(null);
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'online_class_contents', docId));
      await deleteOnlineClassFilesBatch(previousFileUrls);
      setVideoUrl('');
      setVideoFileName('');
      setVideoFileMime('');
      setReadingTitle('');
      setReadingUrl('');
      setReadingFileName('');
      setReadingFileMime('');
      setReadingContent('');
      setActivityTitle('');
      setActivityInstructions('');
      setActivityFileUrl('');
      setActivityFileName('');
      setActivityFileMime('');
      setEvaluationTitle('');
      setEvaluationInstructions('');
      setEvaluationFileUrl('');
      setEvaluationFileName('');
      setEvaluationFileMime('');
      setConfirmDeleteWeek(false);
      onSavedFeedback(
        `Contenido de Módulo ${selectedModule} · Semana ${selectedWeek} eliminado también para los alumnos («Contenido exclusivo próximamente»).`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo eliminar el contenido de esta semana.');
      handleFirestoreError(err, OperationType.DELETE, `online_class_contents/${docId}`);
    } finally {
      setDeleting(false);
    }
  };

  const deleteCurrentModuleContent = async () => {
    if (moduleSavedDocs.length === 0) return;
    setLocalError(null);
    setDeleting(true);
    try {
      const filesToDelete: string[] = [];
      for (const weekDoc of moduleSavedDocs) {
        filesToDelete.push(...getDocFileUrls(weekDoc));
        await deleteDoc(doc(db, 'online_class_contents', weekDoc.id));
      }
      await deleteOnlineClassFilesBatch(filesToDelete);
      setConfirmDeleteModule(false);
      setConfirmDeleteWeek(false);
      onSavedFeedback(
        `Se eliminó todo el contenido del Módulo ${selectedModule} (${moduleSavedDocs.length} semana${moduleSavedDocs.length === 1 ? '' : 's'}) tanto para administración como para los alumnos.`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo eliminar el contenido del módulo.');
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `online_class_contents/module_${selectedModule}`
      );
    } finally {
      setDeleting(false);
    }
  };

  const persistClass = async (publish: boolean) => {
    setLocalError(null);
    // If the admin cleared all files and text from an existing class and clicks Save, remove it for students too
    if (!hasAnyContent) {
      if (currentDoc) {
        await deleteCurrentWeekContent();
        return;
      }
      if (publish) {
        setLocalError(
          'Sube o redacta al menos un video, material de lectura, actividad o evaluación para publicar esta semana.'
        );
        return;
      }
      return;
    }

    const docId = makeOnlineClassDocId(branchId, selectedModule, selectedWeek);
    const classOrder = getOnlineClassOrder(selectedModule, selectedWeek);
    const nextFileUrls = new Set(
      [videoUrl, readingUrl, activityFileUrl, evaluationFileUrl]
        .map((u) => u.trim())
        .filter(Boolean)
    );
    const removedFileUrls = getDocFileUrls(currentDoc).filter((u) => !nextFileUrls.has(u));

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
        videoFileName: videoFileName.trim().slice(0, 200),
        videoFileMime: videoFileMime.trim().slice(0, 120),
        readingTitle: readingTitle.trim().slice(0, 140),
        readingUrl: readingUrl.trim().slice(0, 600),
        readingFileName: readingFileName.trim().slice(0, 200),
        readingFileMime: readingFileMime.trim().slice(0, 120),
        readingContent: readingContent.trim().slice(0, 4000),
        activityTitle: activityTitle.trim().slice(0, 140),
        activityInstructions: activityInstructions.trim().slice(0, 2500),
        activityFileUrl: activityFileUrl.trim().slice(0, 600),
        activityFileName: activityFileName.trim().slice(0, 200),
        activityFileMime: activityFileMime.trim().slice(0, 120),
        evaluationTitle: evaluationTitle.trim().slice(0, 140),
        evaluationInstructions: evaluationInstructions.trim().slice(0, 2500),
        evaluationFileUrl: evaluationFileUrl.trim().slice(0, 600),
        evaluationFileName: evaluationFileName.trim().slice(0, 200),
        evaluationFileMime: evaluationFileMime.trim().slice(0, 120),
        isPublished: publish,
        updatedAt: serverTimestamp(),
      });
      if (removedFileUrls.length > 0) {
        void deleteOnlineClassFilesBatch(removedFileUrls);
      }
      onSavedFeedback(
        publish
          ? `Módulo ${selectedModule} · Semana ${selectedWeek} guardado y publicado para los alumnos de EPM ONLINE.`
          : `Módulo ${selectedModule} · Semana ${selectedWeek} ocultado («Contenido exclusivo próximamente»).`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo guardar el contenido.');
      handleFirestoreError(err, OperationType.WRITE, `online_class_contents/${docId}`);
    } finally {
      setSaving(false);
    }
  };

  const renderUploadControls = (params: {
    slot: UploadSlotKey;
    inputRef: React.RefObject<HTMLInputElement | null>;
    buttonLabel: string;
    url: string;
    fileName: string;
    mimeType: string;
    onClear: () => void;
  }) => {
    const isThisUploading = uploadingSlot === params.slot;
    const isAnyUploading = uploadingSlot !== null;

    return (
      <div className="space-y-2.5">
        <input
          ref={params.inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void handleFileUpload(params.slot, file);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isAnyUploading || saving || deleting}
            onClick={() => params.inputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-epm-border text-epm-ink rounded-lg hover:border-epm-accent hover:text-epm-accent disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isThisUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-epm-accent" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-epm-accent" />
            )}
            <span>
              {isThisUploading
                ? `Subiendo archivo (${uploadProgress}%)...`
                : params.url
                  ? 'Reemplazar archivo'
                  : params.buttonLabel}
            </span>
          </button>

          {params.url && !isThisUploading && (
            <button
              type="button"
              disabled={saving || deleting}
              onClick={params.onClear}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Quitar archivo</span>
            </button>
          )}
        </div>

        {isThisUploading && (
          <div className="w-full h-1.5 bg-white border border-epm-border rounded-full overflow-hidden">
            <div
              className="h-full bg-epm-accent transition-all"
              style={{ width: `${Math.max(8, uploadProgress)}%` }}
            />
          </div>
        )}

        {params.url && (
          <OnlineClassFilePreview
            url={params.url}
            fileName={params.fileName}
            mimeType={params.mimeType}
            compact
          />
        )}
      </div>
    );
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
            Sube archivos (MP4, MP3, PDF o cualquier otro formato) para el video, material de lectura, actividad y evaluación de cada semana.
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

          {moduleSavedDocs.length > 0 && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-epm-border/70">
              {!confirmDeleteModule ? (
                <>
                  <span className="text-[11px] text-epm-muted">
                    Este módulo tiene {moduleSavedDocs.length} semana{moduleSavedDocs.length === 1 ? '' : 's'} con contenido guardado.
                  </span>
                  <button
                    type="button"
                    disabled={saving || deleting || uploadingSlot !== null}
                    onClick={() => setConfirmDeleteModule(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar contenido del Módulo {selectedModule}</span>
                  </button>
                </>
              ) : (
                <div className="w-full bg-red-50 border border-red-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <p className="text-xs text-red-950">
                    ¿Eliminar todo el contenido y archivos de las {moduleSavedDocs.length} semana{moduleSavedDocs.length === 1 ? '' : 's'} del Módulo {selectedModule}? También se eliminará para los alumnos.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmDeleteModule(false)}
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-epm-border text-epm-ink rounded-lg hover:bg-epm-canvas cursor-pointer whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void deleteCurrentModuleContent()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      <span>{deleting ? 'Eliminando...' : 'Sí, eliminar módulo'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional subtitle beneath "Contenido exclusivo próximamente" for selected module */}
          <div className="pt-3 border-t border-epm-border/70 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-epm-ink">
              <CalendarClock className="w-3.5 h-3.5 text-epm-accent shrink-0" />
              <span>
                Subtítulo bajo «Contenido exclusivo próximamente» (Módulo {selectedModule})
              </span>
            </div>
            <p className="text-[11px] text-epm-muted">
              Opcional. Se mostrará a los alumnos debajo de «Contenido exclusivo próximamente» en las semanas sin publicar de este módulo (por ejemplo, una fecha de lanzamiento).
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                maxLength={240}
                value={comingSoonSubtitleInput}
                onChange={(e) => setComingSoonSubtitleInput(e.target.value)}
                placeholder="Ej. Disponible a partir del 15 de enero de 2027"
                className="flex-1 px-3 py-2 text-xs bg-epm-canvas border border-epm-border rounded-lg"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingSubtitle || saving || deleting}
                  onClick={() => void saveComingSoonSubtitle(comingSoonSubtitleInput)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {savingSubtitle ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{savingSubtitle ? 'Guardando...' : 'Guardar subtítulo'}</span>
                </button>
                {savedModuleSubtitle && (
                  <button
                    type="button"
                    disabled={savingSubtitle || saving || deleting}
                    onClick={() => void saveComingSoonSubtitle('')}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Quitar</span>
                  </button>
                )}
              </div>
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
            Estado actual: {currentDoc?.isPublished ? 'Publicado para alumnos' : 'Sin publicar'}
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
              placeholder="Ej. Postura, digitación y lectura rítmica"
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
              <span>1. Video o multimedia de la clase</span>
            </div>
            <p className="text-xs text-epm-muted">
              Sube el archivo de la clase (MP4, MP3, PDF o cualquier formato compatible).
            </p>
            {renderUploadControls({
              slot: 'video',
              inputRef: videoInputRef,
              buttonLabel: 'Subir archivo de video / audio',
              url: videoUrl,
              fileName: videoFileName,
              mimeType: videoFileMime,
              onClear: () => {
                setVideoUrl('');
                setVideoFileName('');
                setVideoFileMime('');
              },
            })}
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
              <label className="block text-xs text-epm-muted mb-1.5">
                Archivo de material de lectura (PDF, MP3, documento, etc.)
              </label>
              {renderUploadControls({
                slot: 'reading',
                inputRef: readingInputRef,
                buttonLabel: 'Subir archivo de lectura',
                url: readingUrl,
                fileName: readingFileName,
                mimeType: readingFileMime,
                onClear: () => {
                  setReadingUrl('');
                  setReadingFileName('');
                  setReadingFileMime('');
                },
              })}
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Contenido o resumen de lectura
              </label>
              <textarea
                rows={3}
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
              <label className="block text-xs text-epm-muted mb-1.5">
                Archivo adjunto de la actividad (PDF, MP4, MP3, etc.)
              </label>
              {renderUploadControls({
                slot: 'activity',
                inputRef: activityInputRef,
                buttonLabel: 'Subir archivo de actividad',
                url: activityFileUrl,
                fileName: activityFileName,
                mimeType: activityFileMime,
                onClear: () => {
                  setActivityFileUrl('');
                  setActivityFileName('');
                  setActivityFileMime('');
                },
              })}
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Instrucciones de la actividad para el alumno
              </label>
              <textarea
                rows={3}
                maxLength={2500}
                value={activityInstructions}
                onChange={(e) => setActivityInstructions(e.target.value)}
                placeholder="Describe qué debe practicar o enviar el alumno..."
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
              <label className="block text-xs text-epm-muted mb-1.5">
                Archivo adjunto de la evaluación (PDF, MP4, MP3, etc.)
              </label>
              {renderUploadControls({
                slot: 'evaluation',
                inputRef: evaluationInputRef,
                buttonLabel: 'Subir archivo de evaluación',
                url: evaluationFileUrl,
                fileName: evaluationFileName,
                mimeType: evaluationFileMime,
                onClear: () => {
                  setEvaluationFileUrl('');
                  setEvaluationFileName('');
                  setEvaluationFileMime('');
                },
              })}
            </div>
            <div>
              <label className="block text-xs text-epm-muted mb-1">
                Preguntas o criterios de evaluación
              </label>
              <textarea
                rows={3}
                maxLength={2500}
                value={evaluationInstructions}
                onChange={(e) => setEvaluationInstructions(e.target.value)}
                placeholder="Escribe las preguntas o reto evaluativo que el alumno debe enviar para desbloquear la siguiente clase..."
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-3">
          {confirmDeleteWeek && currentDoc && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-red-950">
                ¿Eliminar todo el contenido y archivos de Módulo {selectedModule} · Semana {selectedWeek}? Desaparecerá de inmediato para los alumnos.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteWeek(false)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-epm-border text-epm-ink rounded-lg hover:bg-epm-canvas cursor-pointer whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void deleteCurrentWeekContent()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{deleting ? 'Eliminando...' : 'Sí, eliminar semana'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {currentDoc?.isPublished && (
                <button
                  type="button"
                  disabled={saving || deleting || uploadingSlot !== null}
                  onClick={() => void persistClass(false)}
                  className="px-4 py-2.5 text-xs font-medium border border-epm-border text-epm-muted hover:text-epm-ink rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Ocultar clase (volver a Próximamente)
                </button>
              )}
              {currentDoc && !confirmDeleteWeek && (
                <button
                  type="button"
                  disabled={saving || deleting || uploadingSlot !== null}
                  onClick={() => setConfirmDeleteWeek(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar contenido de la semana</span>
                </button>
              )}
              {!currentDoc && (
                <span className="text-xs text-epm-muted">
                  Al publicar, esta clase quedará disponible según el avance del alumno.
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || deleting || uploadingSlot !== null}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 ${
                !hasAnyContent && currentDoc
                  ? 'bg-red-700 text-white hover:bg-red-800'
                  : 'bg-epm-accent text-white hover:bg-epm-accent-hover'
              }`}
            >
              {saving || deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !hasAnyContent && currentDoc ? (
                <Trash2 className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? 'Guardando...'
                  : deleting
                    ? 'Eliminando...'
                    : !hasAnyContent && currentDoc
                      ? 'Guardar cambios y eliminar de alumnos'
                      : `Guardar y publicar Módulo ${selectedModule} · Semana ${selectedWeek}`}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
