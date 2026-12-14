import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { KeyRound, LogOut, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Branch, InvitationCode, INSTRUMENTS_LIST } from '../types';

interface InviteActivationGateProps {
  firebaseUser: User;
  expectedRole?: 'branch_admin' | 'partner' | 'student' | null;
  initialCode?: string;
  onActivated: () => void;
  onSignOut: () => Promise<void>;
}

export const InviteActivationGate: React.FC<InviteActivationGateProps> = ({
  firebaseUser,
  expectedRole = null,
  initialCode = '',
  onActivated,
  onSignOut,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [validatedInvite, setValidatedInvite] = useState<InvitationCode | null>(null);
  const [displayName, setDisplayName] = useState(firebaseUser.displayName || '');
  const [instrument, setInstrument] = useState(INSTRUMENTS_LIST[0]);
  const [phone, setPhone] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [checking, setChecking] = useState(false);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verifyCodeValue = useCallback(
    async (rawCode: string) => {
      setError(null);
      const normalized = rawCode.trim().toUpperCase();
      if (normalized.length < 6) {
        setError('Ingresa un código de invitación válido emitido por tu sucursal.');
        return;
      }

      setChecking(true);
      try {
        const snap = await getDoc(doc(db, 'invitation_codes', normalized));
        if (!snap.exists()) {
          setError('El código ingresado no existe. Verifica las letras y guiones con tu administrador.');
          setValidatedInvite(null);
          return;
        }
        const invite = snap.data() as InvitationCode;
        if (invite.status !== 'active') {
          setError('Este código de invitación ya fue utilizado o revocado.');
          setValidatedInvite(null);
          return;
        }
        if (expectedRole && invite.role !== expectedRole) {
          const roleLabels: Record<'branch_admin' | 'partner' | 'student', string> = {
            branch_admin: 'Administrador de Sucursal',
            partner: 'Socio',
            student: 'Alumno',
          };
          setError(
            `Seleccionaste ingresar como ${roleLabels[expectedRole]}, pero este código corresponde a ${roleLabels[invite.role]}.`
          );
          setValidatedInvite(null);
          return;
        }
        setValidatedInvite(invite);
        if (invite.targetName && !displayName) {
          setDisplayName(invite.targetName);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `invitation_codes/${normalized}`);
      } finally {
        setChecking(false);
      }
    },
    [displayName, expectedRole]
  );

  useEffect(() => {
    if (initialCode && initialCode.trim().length >= 6) {
      void verifyCodeValue(initialCode);
    }
  }, [initialCode, verifyCodeValue]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCodeValue(codeInput);
  };

  const handleActivateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatedInvite) return;
    setError(null);

    if (displayName.trim().length < 2) {
      setError('Ingresa tu nombre completo.');
      return;
    }

    setActivating(true);
    try {
      const branchSnap = await getDoc(doc(db, 'branches', validatedInvite.branchId));
      const branchData = branchSnap.exists() ? (branchSnap.data() as Branch) : null;

      const resolvedBranchAdminUid =
        validatedInvite.role === 'branch_admin'
          ? firebaseUser.uid
          : branchData?.adminUid || validatedInvite.branchAdminUid || '';

      const resolvedInstrument =
        validatedInvite.role === 'student'
          ? instrument
          : validatedInvite.role === 'partner'
          ? 'Socio de Sucursal'
          : 'Dirección de Sucursal';

      const batch = writeBatch(db);

      const userRef = doc(db, 'users', firebaseUser.uid);
      batch.set(userRef, {
        uid: firebaseUser.uid,
        displayName: displayName.trim().slice(0, 100),
        role: validatedInvite.role,
        branchId: validatedInvite.branchId,
        branchName: validatedInvite.branchName,
        branchAdminUid: resolvedBranchAdminUid,
        instrument: resolvedInstrument,
        studyPlanId: '',
        active: true,
        invitationCode: validatedInvite.code,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
      batch.set(privateRef, {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || '').slice(0, 160),
        phone: phone.trim().slice(0, 40),
        guardianName: guardianName.trim().slice(0, 120),
        guardianPhone: guardianPhone.trim().slice(0, 40),
        birthDate: '',
        academicNotes: '',
        updatedAt: serverTimestamp(),
      });

      const inviteRef = doc(db, 'invitation_codes', validatedInvite.code);
      batch.update(inviteRef, {
        status: 'used',
        usedByUid: firebaseUser.uid,
        usedAt: serverTimestamp(),
      });

      if (validatedInvite.role === 'branch_admin' && branchData && branchData.adminUid === '') {
        const branchRef = doc(db, 'branches', validatedInvite.branchId);
        batch.update(branchRef, {
          adminUid: firebaseUser.uid,
          adminName: displayName.trim().slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      } else if (
        validatedInvite.role === 'partner' &&
        branchData &&
        (!branchData.partnerName || branchData.partnerName.trim() === '')
      ) {
        const branchRef = doc(db, 'branches', validatedInvite.branchId);
        batch.update(branchRef, {
          partnerName: displayName.trim().slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      onActivated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el registro con el código de invitación.'
      );
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex flex-col justify-center items-center p-4 sm:p-6 overflow-x-clip">
      <div className="max-w-lg w-full bg-white border border-epm-border rounded-2xl p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3 pb-5 sm:pb-6 mb-5 sm:mb-6 border-b border-epm-border">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
              alt="Logo EPM"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-serif font-semibold truncate">
                Activación con código
              </h1>
              <p className="text-xs text-epm-muted truncate">{firebaseUser.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-epm-muted hover:text-epm-ink cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Salir
          </button>
        </div>

        <p className="text-sm text-epm-muted leading-relaxed mb-6">
          Para ingresar como <strong className="text-epm-ink">Administrador de Sucursal</strong>,{' '}
          <strong className="text-epm-ink">Socio</strong> o{' '}
          <strong className="text-epm-ink">Alumno Activo</strong> es obligatorio ingresar el código de invitación asignado a tu sucursal.
        </p>

        {error && (
          <div className="mb-5 bg-red-50 border border-red-200 text-red-900 rounded-xl p-3.5 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!validatedInvite ? (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-epm-ink mb-1.5">
                Código de invitación por sucursal
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-epm-muted absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Ej. EPM-CENTRAL-ALU-4K92"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={checking}
              className="w-full py-2.5 px-4 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              {checking ? 'Verificando código...' : 'Validar código de invitación'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleActivateProfile} className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-950 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Código válido ·{' '}
                  {validatedInvite.role === 'branch_admin'
                    ? 'Administrador de Sucursal'
                    : validatedInvite.role === 'partner'
                    ? 'Socio de Sucursal'
                    : 'Alumno Activo'}
                </p>
                <p className="mt-0.5">
                  Sucursal: {validatedInvite.branchName} ({validatedInvite.branchCodePrefix})
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-epm-ink mb-1.5">
                Nombre completo
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
              />
            </div>

            {validatedInvite.role === 'student' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-epm-ink mb-1.5">
                    Instrumento principal
                  </label>
                  <select
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                  >
                    {INSTRUMENTS_LIST.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-epm-ink mb-1.5">
                      Nombre de padre / tutor
                    </label>
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      placeholder="Nombre del tutor"
                      className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-epm-ink mb-1.5">
                      Teléfono de contacto
                    </label>
                    <input
                      type="tel"
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      placeholder="55 0000 0000"
                      className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                    />
                  </div>
                </div>
              </>
            )}

            {(validatedInvite.role === 'branch_admin' || validatedInvite.role === 'partner') && (
              <div>
                <label className="block text-xs font-medium text-epm-ink mb-1.5">
                  {validatedInvite.role === 'partner'
                    ? 'Teléfono de contacto del socio (opcional)'
                    : 'Teléfono de contacto de sucursal'}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="55 0000 0000"
                  className="w-full px-3.5 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                />
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setValidatedInvite(null)}
                className="px-4 py-2.5 text-sm font-medium border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
              >
                Cambiar código
              </button>
              <button
                type="submit"
                disabled={activating}
                className="sm:flex-1 py-2.5 px-4 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                {activating ? 'Activando cuenta...' : 'Completar registro'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
