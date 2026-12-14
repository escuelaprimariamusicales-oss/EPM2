import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeMaxUnlockedOnlineClassOrder,
  getOnlineClassOrder,
  getTodayDateStr,
  makeOnlineSubmissionDocId,
} from '../lib/scheduleUtils';
import {
  OnlineClassContent,
  OnlineStudentSubmission,
  OnlineSubmissionStatus,
  UserProfile,
} from '../types';

interface OnlineStudentProgressPanelProps {
  student: UserProfile;
  branchId: string;
  branchAdminUid: string;
  classContents: OnlineClassContent[];
  submissions: OnlineStudentSubmission[];
  onFeedback: (msg: string) => void;
}

const MODULES = Array.from({ length: 12 }, (_, i) => i + 1);
const WEEKS = [1, 2, 3, 4] as const;

export const OnlineStudentProgressPanel: React.FC<OnlineStudentProgressPanelProps> = ({
  student,
  branchId,
  branchAdminUid,
  classContents,
  submissions,
  onFeedback,
}) => {
  const [selectedModule, setSelectedModule] = useState(1);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [activityGradeInput, setActivityGradeInput] = useState('');
  const [activityFeedbackInput, setActivityFeedbackInput] = useState('');
  const [evaluationGradeInput, setEvaluationGradeInput] = useState('');
  const [evaluationFeedbackInput, setEvaluationFeedbackInput] = useState('');
  const [saving, setSaving] = useState(false);

  const submissionsByOrder = useMemo(() => {
    const map = new Map<number, OnlineStudentSubmission>();
    for (const sub of submissions) {
      if (sub.studentUid === student.uid) {
        map.set(sub.classOrder, sub);
      }
    }
    return map;
  }, [submissions, student.uid]);

  const contentsByOrder = useMemo(() => {
    const map = new Map<number, OnlineClassContent>();
    for (const c of classContents) {
      map.set(c.classOrder, c);
    }
    return map;
  }, [classContents]);

  const maxUnlockedOrder = useMemo(
    () => computeMaxUnlockedOnlineClassOrder(submissionsByOrder),
    [submissionsByOrder]
  );

  const selectedOrder = getOnlineClassOrder(selectedModule, selectedWeek);
  const currentSub = submissionsByOrder.get(selectedOrder) || null;
  const currentClassContent = contentsByOrder.get(selectedOrder) || null;

  useEffect(() => {
    setActivityGradeInput(
      currentSub && currentSub.activityGrade >= 0 ? String(currentSub.activityGrade) : ''
    );
    setActivityFeedbackInput(currentSub?.activityFeedback || '');
    setEvaluationGradeInput(
      currentSub && currentSub.evaluationGrade >= 0 ? String(currentSub.evaluationGrade) : ''
    );
    setEvaluationFeedbackInput(currentSub?.evaluationFeedback || '');
  }, [selectedModule, selectedWeek, student.uid, currentSub]);

  const completedCount = useMemo(() => {
    let count = 0;
    for (const sub of submissionsByOrder.values()) {
      if ((sub.activitySubmitted && sub.evaluationSubmitted) || sub.status === 'approved') {
        count++;
      }
    }
    return count;
  }, [submissionsByOrder]);

  const pendingReviewList = useMemo(
    () =>
      Array.from(submissionsByOrder.values())
        .filter((s) => s.status === 'submitted')
        .sort((a, b) => a.classOrder - b.classOrder),
    [submissionsByOrder]
  );

  const handleSaveGrade = async (nextStatus: OnlineSubmissionStatus) => {
    const docId = makeOnlineSubmissionDocId(student.uid, selectedModule, selectedWeek);
    const parsedActGrade =
      activityGradeInput.trim() === ''
        ? nextStatus === 'approved'
          ? 100
          : -1
        : Math.max(0, Math.min(100, Number(activityGradeInput)));
    const parsedEvalGrade =
      evaluationGradeInput.trim() === ''
        ? nextStatus === 'approved'
          ? 100
          : -1
        : Math.max(0, Math.min(100, Number(evaluationGradeInput)));

    setSaving(true);
    try {
      const payload: OnlineStudentSubmission = {
        id: docId,
        branchId,
        branchAdminUid,
        studentUid: student.uid,
        studentName: student.displayName.trim().slice(0, 100) || 'Alumno EPM ONLINE',
        moduleNumber: selectedModule,
        weekNumber: selectedWeek,
        classOrder: selectedOrder,
        activitySubmitted:
          nextStatus === 'approved' ? true : currentSub?.activitySubmitted ?? false,
        activityResponse:
          currentSub?.activityResponse ||
          (nextStatus === 'approved' ? 'Aprobado por el administrador de sucursal.' : ''),
        activityAttachmentUrl: currentSub?.activityAttachmentUrl || '',
        activityGrade: Number.isFinite(parsedActGrade) ? parsedActGrade : -1,
        activityFeedback: activityFeedbackInput.trim().slice(0, 800),
        evaluationSubmitted:
          nextStatus === 'approved' ? true : currentSub?.evaluationSubmitted ?? false,
        evaluationResponse:
          currentSub?.evaluationResponse ||
          (nextStatus === 'approved' ? 'Aprobado por el administrador de sucursal.' : ''),
        evaluationAttachmentUrl: currentSub?.evaluationAttachmentUrl || '',
        evaluationGrade: Number.isFinite(parsedEvalGrade) ? parsedEvalGrade : -1,
        evaluationFeedback: evaluationFeedbackInput.trim().slice(0, 800),
        status: nextStatus,
        submittedAtIso: currentSub?.submittedAtIso || getTodayDateStr(),
        gradedAtIso: getTodayDateStr(),
        createdAt: currentSub?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'online_student_submissions', docId), payload);
      onFeedback(
        nextStatus === 'approved'
          ? `Semana ${selectedWeek} del Módulo ${selectedModule} calificada y aprobada para ${student.displayName}.`
          : `Revisión enviada a ${student.displayName} para Módulo ${selectedModule} · Semana ${selectedWeek}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `online_student_submissions/${docId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-4 border-t border-epm-border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-epm-ink">
            Avance en Módulos de clases (EPM ONLINE)
          </h3>
          <p className="text-[11px] text-epm-muted">
            Revisa actividades y evaluaciones por semana o aprueba módulos superados.
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs font-mono tabular-nums font-semibold text-epm-accent">
            {completedCount}/48 semanas
          </span>
          <p className="text-[10px] text-epm-muted font-mono tabular-nums">
            Habilitado hasta clase #{maxUnlockedOrder}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 bg-epm-canvas border border-epm-border rounded-full overflow-hidden">
        <div
          className="h-full bg-epm-accent transition-all"
          style={{ width: `${Math.round((completedCount / 48) * 100)}%` }}
        />
      </div>

      {/* Pending submissions quick alert */}
      {pendingReviewList.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
          <p className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-700" />
            <span>Entregas pendientes de calificación ({pendingReviewList.length})</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {pendingReviewList.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedModule(item.moduleNumber);
                  setSelectedWeek(item.weekNumber);
                }}
                className="px-2.5 py-1 text-[11px] font-medium bg-white border border-amber-300 rounded-lg text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                M{item.moduleNumber} · S{item.weekNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 12 modules compact grid */}
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
        {MODULES.map((mod) => {
          const doneWeeks = WEEKS.filter((wk) => {
            const sub = submissionsByOrder.get(getOnlineClassOrder(mod, wk));
            return (
              sub &&
              ((sub.activitySubmitted && sub.evaluationSubmitted) || sub.status === 'approved')
            );
          }).length;
          const hasPending = WEEKS.some(
            (wk) => submissionsByOrder.get(getOnlineClassOrder(mod, wk))?.status === 'submitted'
          );
          const active = selectedModule === mod;
          return (
            <button
              key={mod}
              type="button"
              onClick={() => {
                setSelectedModule(mod);
                setSelectedWeek(1);
              }}
              className={`px-2 py-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                active
                  ? 'bg-epm-accent text-white border-epm-accent'
                  : hasPending
                    ? 'bg-amber-50 text-amber-950 border-amber-300'
                    : doneWeeks === 4
                      ? 'bg-emerald-50 text-emerald-950 border-emerald-200'
                      : 'bg-epm-canvas text-epm-ink border-epm-border'
              }`}
            >
              <p className="text-[11px] font-semibold">M{mod}</p>
              <p
                className={`text-[10px] font-mono tabular-nums ${
                  active ? 'text-white/85' : 'text-epm-muted'
                }`}
              >
                {doneWeeks}/4
              </p>
            </button>
          );
        })}
      </div>

      {/* 4 weeks selector inside module */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {WEEKS.map((wk) => {
          const order = getOnlineClassOrder(selectedModule, wk);
          const sub = submissionsByOrder.get(order);
          const active = selectedWeek === wk;
          const statusLabel = !sub
            ? 'Sin entrega'
            : sub.status === 'approved'
              ? 'Aprobado'
              : sub.status === 'submitted'
                ? 'Enviado'
                : sub.status === 'needs_revision'
                  ? 'Corrección'
                  : 'En curso';
          return (
            <button
              key={wk}
              type="button"
              onClick={() => setSelectedWeek(wk)}
              className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-epm-ink text-white border-epm-ink'
                  : 'bg-epm-canvas text-epm-ink border-epm-border hover:bg-white'
              }`}
            >
              <p className="text-[11px] font-semibold">Semana {wk}</p>
              <p
                className={`text-[10px] truncate ${
                  active ? 'text-white/80' : 'text-epm-muted'
                }`}
              >
                {statusLabel}
              </p>
            </button>
          );
        })}
      </div>

      {/* Grading & Review Card for selected module + week */}
      <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-epm-border pb-2.5">
          <div>
            <p className="text-xs font-semibold text-epm-ink">
              Módulo {selectedModule} · Semana {selectedWeek}
              {currentClassContent?.classTitle ? ` — ${currentClassContent.classTitle}` : ''}
            </p>
            <p className="text-[11px] text-epm-muted">
              {currentSub?.submittedAtIso
                ? `Última entrega: ${currentSub.submittedAtIso}`
                : 'El alumno aún no ha enviado evidencia en esta semana.'}
            </p>
          </div>
          {currentSub?.status === 'approved' && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aprobado
            </span>
          )}
          {currentSub?.status === 'needs_revision' && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-epm-accent">
              <AlertTriangle className="w-3.5 h-3.5" />
              Corrección solicitada
            </span>
          )}
        </div>

        {/* Activity Review */}
        <div className="bg-white border border-epm-border rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-epm-ink">
              Actividad{currentClassContent?.activityTitle ? `: ${currentClassContent.activityTitle}` : ''}
            </p>
            <span className="text-[11px] font-medium text-epm-muted">
              {currentSub?.activitySubmitted ? 'Enviada' : 'Sin enviar'}
            </span>
          </div>
          {currentSub?.activityResponse ? (
            <p className="text-xs text-epm-ink bg-epm-canvas p-2.5 rounded border border-epm-border whitespace-pre-wrap">
              {currentSub.activityResponse}
            </p>
          ) : (
            <p className="text-[11px] text-epm-muted">Sin respuesta escrita del alumno.</p>
          )}
          {currentSub?.activityAttachmentUrl && (
            <a
              href={currentSub.activityAttachmentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-epm-accent hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              Ver enlace adjunto de actividad
            </a>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <div>
              <label className="block text-[10px] font-medium text-epm-muted mb-1">
                Nota actividad (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={activityGradeInput}
                onChange={(e) => setActivityGradeInput(e.target.value)}
                placeholder="100"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-medium text-epm-muted mb-1">
                Retroalimentación de actividad
              </label>
              <input
                type="text"
                maxLength={800}
                value={activityFeedbackInput}
                onChange={(e) => setActivityFeedbackInput(e.target.value)}
                placeholder="Comentarios sobre la práctica..."
                className="w-full px-2.5 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Evaluation Review */}
        <div className="bg-white border border-epm-border rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-epm-ink">
              Evaluación{currentClassContent?.evaluationTitle ? `: ${currentClassContent.evaluationTitle}` : ''}
            </p>
            <span className="text-[11px] font-medium text-epm-muted">
              {currentSub?.evaluationSubmitted ? 'Enviada' : 'Sin enviar'}
            </span>
          </div>
          {currentSub?.evaluationResponse ? (
            <p className="text-xs text-epm-ink bg-epm-canvas p-2.5 rounded border border-epm-border whitespace-pre-wrap">
              {currentSub.evaluationResponse}
            </p>
          ) : (
            <p className="text-[11px] text-epm-muted">Sin respuesta escrita del alumno.</p>
          )}
          {currentSub?.evaluationAttachmentUrl && (
            <a
              href={currentSub.evaluationAttachmentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-epm-accent hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              Ver enlace adjunto de evaluación
            </a>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <div>
              <label className="block text-[10px] font-medium text-epm-muted mb-1">
                Nota evaluación (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={evaluationGradeInput}
                onChange={(e) => setEvaluationGradeInput(e.target.value)}
                placeholder="100"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-medium text-epm-muted mb-1">
                Retroalimentación de evaluación
              </label>
              <input
                type="text"
                maxLength={800}
                value={evaluationFeedbackInput}
                onChange={(e) => setEvaluationFeedbackInput(e.target.value)}
                placeholder="Observaciones finales de la evaluación..."
                className="w-full px-2.5 py-1.5 text-xs bg-epm-canvas border border-epm-border rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveGrade('approved')}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black disabled:opacity-50 cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            <span>
              {currentSub
                ? 'Calificar y aprobar semana'
                : 'Marcar superada (alumno recurrente)'}
            </span>
          </button>
          <button
            type="button"
            disabled={saving || !currentSub}
            onClick={() => void handleSaveGrade('needs_revision')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-epm-border bg-white text-epm-accent rounded-lg hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Solicitar corrección</span>
          </button>
        </div>
      </div>
    </div>
  );
};
