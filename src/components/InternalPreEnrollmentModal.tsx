import React, { useMemo, useState } from 'react';
import { CheckCircle2, UserPlus, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isOnlineBranch, sanitizeId } from '../lib/scheduleUtils';
import { Branch, INSTRUMENTS_LIST } from '../types';

interface InternalPreEnrollmentModalProps {
  /** Available branches for selection (General Admin passes all active branches; Branch Admin passes only their branch). */
  branches: Branch[];
  /** Lock selection to a specific branch (used by Branch Admin). */
  lockedBranch?: Branch | null;
  /** Default shift labels */
  morningShiftLabel?: string;
  afternoonShiftLabel?: string;
  onClose: () => void;
  onCreated?: (studentName: string, branchName: string, folio: string) => void;
}

export const InternalPreEnrollmentModal: React.FC<InternalPreEnrollmentModalProps> = ({
  branches,
  lockedBranch = null,
  morningShiftLabel = 'Matutino (08:00 – 12:00)',
  afternoonShiftLabel = 'Vespertino (13:30 – 16:00)',
  onClose,
  onCreated,
}) => {
  const selectableBranches = useMemo(() => {
    if (lockedBranch) return [lockedBranch];
    const physicalOnly = branches.filter((b) => b.isActive && !isOnlineBranch(b));
    return physicalOnly.length > 0 ? physicalOnly : branches.filter((b) => b.isActive);
  }, [branches, lockedBranch]);

  const [branchId, setBranchId] = useState<string>(
    lockedBranch?.id || selectableBranches[0]?.id || ''
  );
  const [studentName, setStudentName] = useState('');
  const [studentAge, setStudentAge] = useState('8');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [instrument, setInstrument] = useState(INSTRUMENTS_LIST[0]);
  const [preferredShift, setPreferredShift] = useState<'morning' | 'afternoon'>('morning');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdFolio, setCreatedFolio] = useState<string | null>(null);

  const activeBranch =
    lockedBranch || selectableBranches.find((b) => b.id === branchId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!activeBranch) {
      setErrorMsg('Selecciona una sucursal presencial activa para registrar la preinscripción.');
      return;
    }

    const parsedAge = Number(studentAge);
    if (!Number.isFinite(parsedAge) || parsedAge < 3 || parsedAge > 99) {
      setErrorMsg('Ingresa una edad válida entre 3 y 99 años.');
      return;
    }

    if (studentName.trim().length < 2 || guardianName.trim().length < 2) {
      setErrorMsg('Completa el nombre del alumno y del padre, madre o tutor.');
      return;
    }

    if (phone.trim().length < 6) {
      setErrorMsg('Ingresa un teléfono o WhatsApp válido de al menos 6 dígitos.');
      return;
    }

    const safeInstrument = (instrument || 'Piano').trim().slice(0, 80);
    setSubmitting(true);
    const folio = sanitizeId(`PRE_${activeBranch.codePrefix}_${Date.now()}`);
    try {
      await setDoc(doc(db, 'pre_enrollments', folio), {
        id: folio,
        studentName: studentName.trim().slice(0, 100),
        studentAge: parsedAge,
        guardianName: guardianName.trim().slice(0, 100),
        email: email.trim().slice(0, 140),
        phone: phone.trim().slice(0, 30),
        branchId: activeBranch.id,
        branchName: activeBranch.name.slice(0, 100),
        branchAdminUid: activeBranch.adminUid || '',
        instrument: safeInstrument,
        preferredShift,
        notes: notes.trim().slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreatedFolio(folio);
      onCreated?.(studentName.trim(), activeBranch.name, folio);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No pudimos registrar la preinscripción presencial.'
      );
      handleFirestoreError(err, OperationType.CREATE, `pre_enrollments/${folio}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="bg-white border border-epm-border rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
        {createdFolio ? (
          <div className="py-5 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-serif font-semibold text-epm-ink">
                Preinscripción registrada
              </h3>
              <p className="text-sm text-epm-muted">
                Folio: <span className="font-mono font-semibold text-epm-ink">{createdFolio}</span>
              </p>
              <p className="text-xs text-epm-muted max-w-md mx-auto">
                La solicitud quedó guardada en <strong>{activeBranch?.name}</strong> y ya puedes darle seguimiento o cambiar su estado a Inscrito desde tu panel.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-7 py-2.5 text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer"
            >
              Listo
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-epm-border">
              <div>
                <p className="text-xs text-epm-muted">
                  Registro interno · Sucursales presenciales
                </p>
                <h3 className="text-xl font-serif font-semibold text-epm-ink mt-0.5">
                  Nueva preinscripción presencial
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar preinscripción"
                className="p-2 text-epm-muted hover:text-epm-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-xs sm:text-sm">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-epm-ink mb-1">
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
                  <label className="block text-xs font-medium text-epm-ink mb-1">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1">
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
                  <label className="block text-xs font-medium text-epm-ink mb-1">
                    Teléfono / WhatsApp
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1">
                    Correo electrónico (opcional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1">
                    Sucursal presencial
                  </label>
                  {lockedBranch ? (
                    <div className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas/70 border border-epm-border rounded-lg text-epm-ink font-medium">
                      {lockedBranch.name} ({lockedBranch.codePrefix})
                    </div>
                  ) : (
                    <select
                      required
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                    >
                      {selectableBranches.length === 0 ? (
                        <option value="">Sin sucursales activas</option>
                      ) : (
                        selectableBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.codePrefix})
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1">
                    Instrumento o programa
                  </label>
                  <select
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    {['Teclado', ...INSTRUMENTS_LIST].map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1">
                    Turno preferido
                  </label>
                  <select
                    value={preferredShift}
                    onChange={(e) => setPreferredShift(e.target.value as 'morning' | 'afternoon')}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    <option value="morning">{morningShiftLabel}</option>
                    <option value="afternoon">{afternoonShiftLabel}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-epm-ink mb-1">
                  Experiencia previa u observaciones (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Indica si el alumno ya cuenta con instrumento o conocimientos previos."
                  className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="px-4 py-2.5 text-xs font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !activeBranch}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? 'Guardando...' : 'Registrar preinscripción'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
