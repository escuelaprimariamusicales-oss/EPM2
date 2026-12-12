import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileCheck2,
  Lock,
  PlayCircle,
  Send,
  Sparkles,
  Video,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeMaxUnlockedOnlineClassOrder,
  getOnlineClassOrder,
  getTodayDateStr,
  makeOnlineSubmissionDocId,
  parseVideoEmbedUrl,
} from '../lib/scheduleUtils';
import {
  OnlineClassContent,
  OnlineStudentSubmission,
  UserProfile,
} from '../types';

interface OnlineStudentClassesProps {
  profile: UserProfile;
  classContents: OnlineClassContent[];
  submissions: OnlineStudentSubmission[];
  onFeedback: (msg: string) => void;
}

const MODULES = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKS = [1, 2, 3, 4] as const;

export const OnlineStudentClasses: React.FC<OnlineStudentClassesProps> = ({
  profile,
  classContents,
  submissions,
  onFeedback,
}) => {
  const [selectedModule, setSelectedModule] = useState(1);
  const [selectedWeek, setSelectedWeek] = useState(1);

  const [activityResponse, setActivityResponse] = useState('');
  const [activityAttachmentUrl, setActivityAttachmentUrl] = useState('');
  const [evaluationResponse, setEvaluationResponse] = useState('');
  const [evaluationAttachmentUrl, setEvaluationAttachmentUrl] = useState('');
  const [submittingType, setSubmittingType] = useState<'activity' | 'evaluation' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const contentsByOrder = useMemo(() => {
    const map = new Map<number, OnlineClassContent>();
    for (const c of classContents) {
      map.set(c.classOrder, c);
    }
    return map;
  }, [classContents]);

  const submissionsByOrder = useMemo(() => {
    const map = new Map<number, OnlineStudentSubmission>();
    for (const s of submissions) {
      map.set(s.classOrder, s);
    }
    return map;
  }, [submissions]);

  const maxUnlockedOrder = useMemo(
    () => computeMaxUnlockedOnlineClassOrder(submissionsByOrder),
    [submissionsByOrder]
  );

  // Jump once on initial load to the student's current active class if they are a recurring student
  const [initializedPosition, setInitializedPosition] = useState(false);
  useEffect(() => {
    if (initializedPosition) return;
    if (submissions.length > 0 || classContents.length > 0) {
      const targetOrder = Math.min(48, maxUnlockedOrder);
      const targetModule = Math.ceil(targetOrder / 4);
      const targetWeek = ((targetOrder - 1) % 4) + 1;
      setSelectedModule(targetModule);
      setSelectedWeek(targetWeek);
      setInitializedPosition(true);
    }
  }, [submissions.length, classContents.length, maxUnlockedOrder, initializedPosition]);

  const selectedOrder = getOnlineClassOrder(selectedModule, selectedWeek);
  const currentContent = contentsByOrder.get(selectedOrder) || null;
  const currentSub = submissionsByOrder.get(selectedOrder) || null;

  useEffect(() => {
    setLocalError(null);
    setActivityResponse(currentSub?.activityResponse || '');
    setActivityAttachmentUrl(currentSub?.activityAttachmentUrl || '');
    setEvaluationResponse(currentSub?.evaluationResponse || '');
    setEvaluationAttachmentUrl(currentSub?.evaluationAttachmentUrl || '');
  }, [selectedModule, selectedWeek, currentSub]);

  const isPublished = Boolean(currentContent?.isPublished);
  const isUnlocked = selectedOrder <= maxUnlockedOrder;
  const videoEmbed = useMemo(
    () => parseVideoEmbedUrl(currentContent?.videoUrl || ''),
    [currentContent?.videoUrl]
  );

  const completedClassesCount = useMemo(() => {
    let count = 0;
    for (const sub of submissionsByOrder.values()) {
      if ((sub.activitySubmitted && sub.evaluationSubmitted) || sub.status === 'approved') {
        count++;
      }
    }
    return count;
  }, [submissionsByOrder]);

  const handleSubmitPart = async (part: 'activity' | 'evaluation') => {
    setLocalError(null);
    if (part === 'activity' && activityResponse.trim().length < 3 && !activityAttachmentUrl.trim()) {
      setLocalError('Escribe tu respuesta o adjunta un enlace antes de enviar la actividad.');
      return;
    }
    if (
      part === 'evaluation' &&
      evaluationResponse.trim().length < 3 &&
      !evaluationAttachmentUrl.trim()
    ) {
      setLocalError('Escribe tu respuesta o adjunta un enlace antes de enviar la evaluación.');
      return;
    }

    const docId = makeOnlineSubmissionDocId(profile.uid, selectedModule, selectedWeek);
    const nextActivitySubmitted =
      part === 'activity' ? true : currentSub?.activitySubmitted ?? false;
    const nextEvaluationSubmitted =
      part === 'evaluation' ? true : currentSub?.evaluationSubmitted ?? false;
    const bothSubmitted = nextActivitySubmitted && nextEvaluationSubmitted;

    setSubmittingType(part);
    try {
      const payload: OnlineStudentSubmission = {
        id: docId,
        branchId: profile.branchId,
        branchAdminUid: profile.branchAdminUid || currentContent?.branchAdminUid || '',
        studentUid: profile.uid,
        studentName: profile.displayName.trim().slice(0, 100) || 'Alumno EPM ONLINE',
        moduleNumber: selectedModule,
        weekNumber: selectedWeek,
        classOrder: selectedOrder,
        activitySubmitted: nextActivitySubmitted,
        activityResponse:
          part === 'activity'
            ? activityResponse.trim().slice(0, 3000)
            : currentSub?.activityResponse || activityResponse.trim().slice(0, 3000),
        activityAttachmentUrl:
          part === 'activity'
            ? activityAttachmentUrl.trim().slice(0, 600)
            : currentSub?.activityAttachmentUrl || activityAttachmentUrl.trim().slice(0, 600),
        activityGrade: currentSub?.activityGrade ?? -1,
        activityFeedback: currentSub?.activityFeedback || '',
        evaluationSubmitted: nextEvaluationSubmitted,
        evaluationResponse:
          part === 'evaluation'
            ? evaluationResponse.trim().slice(0, 3000)
            : currentSub?.evaluationResponse || evaluationResponse.trim().slice(0, 3000),
        evaluationAttachmentUrl:
          part === 'evaluation'
            ? evaluationAttachmentUrl.trim().slice(0, 600)
            : currentSub?.evaluationAttachmentUrl || evaluationAttachmentUrl.trim().slice(0, 600),
        evaluationGrade: currentSub?.evaluationGrade ?? -1,
        evaluationFeedback: currentSub?.evaluationFeedback || '',
        status: bothSubmitted ? 'submitted' : 'in_progress',
        submittedAtIso: getTodayDateStr(),
        gradedAtIso: currentSub?.gradedAtIso || '',
        createdAt: currentSub?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'online_student_submissions', docId), payload);
      if (bothSubmitted) {
        onFeedback(
          selectedOrder < 48
            ? `¡Excelente! Enviaste la actividad y evaluación de la Semana ${selectedWeek} (Módulo ${selectedModule}). La siguiente clase ha quedado desbloqueada.`
            : `¡Felicidades! Completaste el Módulo 12 · Semana 4.`
        );
      } else {
        onFeedback(
          part === 'activity'
            ? 'Actividad enviada. Ahora envía la evaluación semanal para desbloquear la siguiente clase.'
            : 'Evaluación enviada. Ahora envía la actividad práctica para desbloquear la siguiente clase.'
        );
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No pudimos guardar tu entrega en este momento.'
      );
      handleFirestoreError(err, OperationType.WRITE, `online_student_submissions/${docId}`);
    } finally {
      setSubmittingType(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Progress Overview */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#5C564F]">
            EPM ONLINE · Módulos de clases
          </p>
          <h2 className="text-2xl font-serif font-semibold text-[#1C1917] mt-0.5">
            Mis Clases Virtuales
          </h2>
          <p className="text-xs text-[#5C564F] mt-1">
            Avanza semana a semana: envía tu actividad y evaluación para desbloquear la siguiente clase. Puedes volver a ver cualquier clase superada las veces que quieras.
          </p>
        </div>
        <div className="shrink-0 bg-[#FAF8F4] border border-[#E5E0D8] rounded-xl px-4 py-3 text-left sm:text-right">
          <p className="text-[11px] text-[#5C564F]">Clases completadas</p>
          <p className="text-2xl font-serif font-semibold text-[#9F1239] tabular-nums">
            {completedClassesCount} / 48
          </p>
        </div>
      </div>

      {/* 12 Modules & 4 Weeks Navigator */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#1C1917]">Módulos (12 módulos)</h3>
          <span className="text-xs text-[#5C564F] font-mono tabular-nums">
            Desbloqueado hasta clase #{maxUnlockedOrder}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {MODULES.map((modNum) => {
            const modStartOrder = getOnlineClassOrder(modNum, 1);
            const modUnlocked = modStartOrder <= maxUnlockedOrder;
            const modPublishedCount = WEEKS.filter(
              (w) => contentsByOrder.get(getOnlineClassOrder(modNum, w))?.isPublished
            ).length;
            const modDoneCount = WEEKS.filter((w) => {
              const s = submissionsByOrder.get(getOnlineClassOrder(modNum, w));
              return s && ((s.activitySubmitted && s.evaluationSubmitted) || s.status === 'approved');
            }).length;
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
                    ? 'bg-[#9F1239] text-white border-[#9F1239]'
                    : modDoneCount === 4
                      ? 'bg-emerald-50 text-emerald-950 border-emerald-200'
                      : modUnlocked
                        ? 'bg-[#FAF8F4] text-[#1C1917] border-[#E5E0D8] hover:border-[#9F1239]/50'
                        : 'bg-[#FAF8F4]/60 text-[#5C564F] border-[#E5E0D8]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">Módulo {modNum}</span>
                  {modDoneCount === 4 ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    />
                  ) : !modUnlocked && modPublishedCount > 0 ? (
                    <Lock
                      className={`w-3 h-3 shrink-0 ${active ? 'text-white/80' : 'text-[#5C564F]'}`}
                    />
                  ) : null}
                </div>
                <p
                  className={`text-[11px] mt-1 font-mono tabular-nums ${
                    active ? 'text-white/85' : 'text-[#5C564F]'
                  }`}
                >
                  {modPublishedCount === 0
                    ? 'Próximamente'
                    : `${modDoneCount}/4 completadas`}
                </p>
              </button>
            );
          })}
        </div>

        {/* 4 Weeks inside selected Module */}
        <div className="pt-4 border-t border-[#E5E0D8] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {WEEKS.map((wk) => {
            const ord = getOnlineClassOrder(selectedModule, wk);
            const wkContent = contentsByOrder.get(ord);
            const wkSub = submissionsByOrder.get(ord);
            const wkPublished = Boolean(wkContent?.isPublished);
            const wkUnlocked = ord <= maxUnlockedOrder;
            const wkCompleted =
              Boolean(wkSub) &&
              ((wkSub!.activitySubmitted && wkSub!.evaluationSubmitted) ||
                wkSub!.status === 'approved');
            const active = selectedWeek === wk;

            return (
              <button
                key={wk}
                type="button"
                onClick={() => setSelectedWeek(wk)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1C1917] text-white border-[#1C1917]'
                    : 'bg-[#FAF8F4] text-[#1C1917] border-[#E5E0D8] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">Semana {wk}</span>
                  {!wkPublished ? (
                    <Sparkles
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-amber-300' : 'text-[#5C564F]'
                      }`}
                    />
                  ) : !wkUnlocked ? (
                    <Lock
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-white/75' : 'text-[#5C564F]'
                      }`}
                    />
                  ) : wkCompleted ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    />
                  ) : (
                    <PlayCircle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-rose-300' : 'text-[#9F1239]'
                      }`}
                    />
                  )}
                </div>
                <p
                  className={`text-[11px] mt-1 truncate ${
                    active ? 'text-white/80' : 'text-[#5C564F]'
                  }`}
                >
                  {!wkPublished
                    ? 'Próximamente'
                    : !wkUnlocked
                      ? 'Bloqueada'
                      : wkCompleted
                        ? 'Superada (ver)'
                        : 'Disponible'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Class Viewport */}
      {!isPublished ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-8 sm:p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#FAF8F4] border border-[#E5E0D8] flex items-center justify-center text-[#9F1239]">
            <Sparkles className="w-6 h-6" />
          </div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#5C564F]">
            Módulo {selectedModule} · Semana {selectedWeek}
          </p>
          <h3 className="text-2xl font-serif font-semibold text-[#1C1917]">
            Contenido exclusivo próximamente
          </h3>
          <p className="text-sm text-[#5C564F] max-w-md mx-auto">
            El administrador de EPM ONLINE aún está preparando esta clase. En cuanto sea publicada aparecerá aquí lista para tu estudio.
          </p>
        </div>
      ) : !isUnlocked ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-8 sm:p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#FAF8F4] border border-[#E5E0D8] flex items-center justify-center text-[#5C564F]">
            <Lock className="w-6 h-6" />
          </div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#5C564F]">
            Módulo {selectedModule} · Semana {selectedWeek}
          </p>
          <h3 className="text-2xl font-serif font-semibold text-[#1C1917]">
            Clase bloqueada
          </h3>
          <p className="text-sm text-[#5C564F] max-w-md mx-auto">
            Esta clase se desbloqueará automáticamente cuando envíes tu actividad y evaluación de la clase anterior.
          </p>
          <button
            type="button"
            onClick={() => {
              const targetOrder = Math.min(48, maxUnlockedOrder);
              setSelectedModule(Math.ceil(targetOrder / 4));
              setSelectedWeek(((targetOrder - 1) % 4) + 1);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#9F1239] text-white rounded-lg hover:bg-[#881337] cursor-pointer"
          >
            Ir a mi clase actual habilitada
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Class Header */}
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-mono text-[#9F1239]">
                {currentContent?.moduleTitle || `Módulo ${selectedModule}`} · Semana {selectedWeek}
              </p>
              <h3 className="text-xl sm:text-2xl font-serif font-semibold text-[#1C1917]">
                {currentContent?.classTitle || `Clase Semana ${selectedWeek}`}
              </h3>
            </div>
            {currentSub?.status === 'approved' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <Award className="w-4 h-4" />
                Clase aprobada · Disponible para repaso
              </span>
            ) : currentSub?.status === 'submitted' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <Clock className="w-4 h-4" />
                Entregada · Pendiente de calificación
              </span>
            ) : currentSub?.status === 'needs_revision' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9F1239]">
                <ClipboardCheck className="w-4 h-4" />
                El maestro solicitó corrección
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564F]">
                <PlayCircle className="w-4 h-4 text-[#9F1239]" />
                Clase habilitada
              </span>
            )}
          </div>

          {localError && (
            <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm">
              {localError}
            </div>
          )}

          {/* Video + Reading Material */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Video Player */}
            <div className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#1C1917] flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#9F1239]" />
                  <span>Video de la clase</span>
                </h4>
                {currentContent?.videoUrl && (
                  <a
                    href={currentContent.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#9F1239] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir enlace
                  </a>
                )}
              </div>

              {videoEmbed ? (
                <div className="rounded-xl overflow-hidden border border-[#E5E0D8] bg-black aspect-video">
                  {videoEmbed.type === 'direct' ? (
                    <video controls className="w-full h-full" src={videoEmbed.embedUrl} />
                  ) : videoEmbed.type === 'external' ? (
                    <div className="w-full h-full bg-[#1C1917] text-white flex flex-col items-center justify-center p-6 text-center gap-3">
                      <PlayCircle className="w-10 h-10 text-amber-300" />
                      <p className="text-sm font-medium">Video alojado en plataforma externa</p>
                      <a
                        href={videoEmbed.embedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#9F1239] text-white rounded-lg hover:bg-[#881337]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Ver video ahora
                      </a>
                    </div>
                  ) : (
                    <iframe
                      src={videoEmbed.embedUrl}
                      title={currentContent?.classTitle || 'Clase EPM ONLINE'}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-8 text-center text-xs text-[#5C564F]">
                  Esta clase no incluye video; revisa el material de lectura y las asignaciones.
                </div>
              )}
            </div>

            {/* Reading Material */}
            <div className="lg:col-span-5 bg-white border border-[#E5E0D8] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#9F1239]" />
                <h4 className="text-sm font-semibold text-[#1C1917]">
                  {currentContent?.readingTitle || 'Material de lectura'}
                </h4>
              </div>

              {currentContent?.readingContent ? (
                <div className="bg-[#FAF8F4] border border-[#E5E0D8] rounded-xl p-4 text-xs sm:text-sm text-[#1C1917] leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                  {currentContent.readingContent}
                </div>
              ) : (
                <p className="text-xs text-[#5C564F]">
                  Sin texto adicional de lectura para esta semana.
                </p>
              )}

              {currentContent?.readingUrl && (
                <a
                  href={currentContent.readingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1C1917] text-white rounded-lg hover:bg-black"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir material de lectura
                </a>
              )}
            </div>
          </div>

          {/* Activity & Evaluation Submission Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Actividad */}
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E0D8]">
                <div>
                  <p className="text-[11px] font-mono uppercase text-[#5C564F]">
                    1. Actividad práctica
                  </p>
                  <h4 className="text-base font-serif font-semibold text-[#1C1917]">
                    {currentContent?.activityTitle || 'Actividad de la semana'}
                  </h4>
                </div>
                {currentSub?.activitySubmitted && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    Enviada
                  </span>
                )}
              </div>

              <div className="bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg p-3.5 text-xs sm:text-sm text-[#1C1917] whitespace-pre-wrap">
                {currentContent?.activityInstructions ||
                  'Realiza la práctica explicada en el video y comparte tu evidencia o comentarios.'}
              </div>

              {currentSub && currentSub.activityGrade >= 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs space-y-1">
                  <p className="font-semibold text-emerald-950 font-mono tabular-nums">
                    Calificación de actividad: {currentSub.activityGrade}/100
                  </p>
                  {currentSub.activityFeedback && (
                    <p className="text-emerald-900">{currentSub.activityFeedback}</p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tu respuesta / notas de práctica
                  </label>
                  <textarea
                    rows={3}
                    maxLength={3000}
                    disabled={currentSub?.status === 'approved'}
                    value={activityResponse}
                    onChange={(e) => setActivityResponse(e.target.value)}
                    placeholder="Escribe cómo te fue con el ejercicio o describe tu entrega..."
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Enlace de video o archivo (opcional)
                  </label>
                  <input
                    type="url"
                    maxLength={600}
                    disabled={currentSub?.status === 'approved'}
                    value={activityAttachmentUrl}
                    onChange={(e) => setActivityAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/... o https://youtu.be/..."
                    className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg disabled:opacity-70"
                  />
                </div>
                {currentSub?.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={submittingType !== null}
                    onClick={() => void handleSubmitPart('activity')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#9F1239] text-white rounded-lg hover:bg-[#881337] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submittingType === 'activity'
                        ? 'Enviando...'
                        : currentSub?.activitySubmitted
                          ? 'Actualizar actividad'
                          : 'Enviar actividad'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Evaluación */}
            <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E0D8]">
                <div>
                  <p className="text-[11px] font-mono uppercase text-[#5C564F]">
                    2. Evaluación semanal
                  </p>
                  <h4 className="text-base font-serif font-semibold text-[#1C1917]">
                    {currentContent?.evaluationTitle || 'Evaluación de la semana'}
                  </h4>
                </div>
                {currentSub?.evaluationSubmitted && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 shrink-0">
                    <FileCheck2 className="w-4 h-4" />
                    Enviada
                  </span>
                )}
              </div>

              <div className="bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg p-3.5 text-xs sm:text-sm text-[#1C1917] whitespace-pre-wrap">
                {currentContent?.evaluationInstructions ||
                  'Responde o adjunta la demostración evaluativa de esta semana.'}
              </div>

              {currentSub && currentSub.evaluationGrade >= 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs space-y-1">
                  <p className="font-semibold text-emerald-950 font-mono tabular-nums">
                    Calificación de evaluación: {currentSub.evaluationGrade}/100
                  </p>
                  {currentSub.evaluationFeedback && (
                    <p className="text-emerald-900">{currentSub.evaluationFeedback}</p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tu respuesta de evaluación
                  </label>
                  <textarea
                    rows={3}
                    maxLength={3000}
                    disabled={currentSub?.status === 'approved'}
                    value={evaluationResponse}
                    onChange={(e) => setEvaluationResponse(e.target.value)}
                    placeholder="Redacta tus respuestas o comentarios de la evaluación..."
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Enlace de video o archivo (opcional)
                  </label>
                  <input
                    type="url"
                    maxLength={600}
                    disabled={currentSub?.status === 'approved'}
                    value={evaluationAttachmentUrl}
                    onChange={(e) => setEvaluationAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/... o https://youtu.be/..."
                    className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E5E0D8] rounded-lg disabled:opacity-70"
                  />
                </div>
                {currentSub?.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={submittingType !== null}
                    onClick={() => void handleSubmitPart('evaluation')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1C1917] text-white rounded-lg hover:bg-black disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submittingType === 'evaluation'
                        ? 'Enviando...'
                        : currentSub?.evaluationSubmitted
                          ? 'Actualizar evaluación'
                          : 'Enviar evaluación'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
