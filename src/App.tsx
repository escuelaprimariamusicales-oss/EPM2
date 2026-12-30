/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { applySalvadoranThemeToDocument } from './lib/salvadoranThemes';
import { GENERAL_ADMIN_EMAIL, SiteLandingConfig, UserProfile, UserRole } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLanding } from './components/PublicLanding';
import { InviteActivationGate } from './components/InviteActivationGate';
import { GeneralAdminDashboard } from './components/GeneralAdminDashboard';
import { BranchAdminDashboard } from './components/BranchAdminDashboard';
import { PartnerDashboard } from './components/PartnerDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { SolicitudPublicPage } from './components/SolicitudPublicPage';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [intendedRole, setIntendedRole] = useState<UserRole | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string>('');
  const [siteLogoUrl, setSiteLogoUrl] = useState<string>('/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png');
  const intendedRoleRef = useRef<UserRole | null>(null);

  const loadOrBootstrapProfile = useCallback(async (user: User, roleChoice?: UserRole | null) => {
    setProfileLoading(true);
    try {
      const effectiveIntended = roleChoice ?? intendedRoleRef.current;

      // Enforce exclusive General Admin email when General Admin was selected
      if (effectiveIntended === 'general_admin' && user.email !== GENERAL_ADMIN_EMAIL) {
        await signOut(auth);
        setProfile(null);
        setAuthError(
          `Acceso denegado: el perfil de Administrador General es exclusivo para el correo ${GENERAL_ADMIN_EMAIL}.`
        );
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (effectiveIntended && effectiveIntended !== existing.role) {
          const roleLabels: Record<UserRole, string> = {
            general_admin: 'Administrador General',
            branch_admin: 'Administrador de Sucursal',
            partner: 'Socio',
            student: 'Alumno',
          };
          await signOut(auth);
          setProfile(null);
          setAuthError(
            `Tu cuenta está registrada como ${roleLabels[existing.role]}, no como ${roleLabels[effectiveIntended]}.`
          );
          return;
        }
        setProfile(existing);
        return;
      }

      // Only escuelaprimariamusical.es@gmail.com can enter freely without invitation code
      if (user.email === GENERAL_ADMIN_EMAIL && user.emailVerified) {
        const batch = writeBatch(db);
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || 'Administración General EPM',
          role: 'general_admin',
          branchId: '',
          branchName: 'Dirección General EPM',
          branchAdminUid: '',
          instrument: 'Dirección General',
          studyPlanId: '',
          active: true,
          invitationCode: '',
        };
        batch.set(userRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
          uid: user.uid,
          email: user.email,
          phone: '',
          guardianName: '',
          guardianPhone: '',
          birthDate: '',
          academicNotes: '',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setProfile(newProfile);
      } else {
        setProfile(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'site_config', 'landing'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<SiteLandingConfig>;
          applySalvadoranThemeToDocument(data.holidayTheme || 'default');
          if (data.logoUrl && data.logoUrl.trim()) {
            setSiteLogoUrl(data.logoUrl);
          }
        } else {
          applySalvadoranThemeToDocument('default');
        }
      },
      () => {
        applySalvadoranThemeToDocument('default');
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadOrBootstrapProfile(user);
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, [loadOrBootstrapProfile]);

  const handleGoogleSignIn = async (role: UserRole, preEnteredCode?: string) => {
    setAuthError(null);
    intendedRoleRef.current = role;
    setIntendedRole(role);
    setPendingInviteCode(preEnteredCode || '');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'No pudimos iniciar sesión con Google. Verifica las ventanas emergentes.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    intendedRoleRef.current = null;
    setIntendedRole(null);
    setPendingInviteCode('');
    await signOut(auth);
    setProfile(null);
  };

  const solicitudBranchId =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('solicitud') || '').trim()
      : '';

  if (solicitudBranchId) {
    return <SolicitudPublicPage branchId={solicitudBranchId} logoUrl={siteLogoUrl} />;
  }

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <img
            src="/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png"
            alt="Logo Escuela Primaria Musical"
            className="w-14 h-14 object-contain"
            referrerPolicy="no-referrer"
          />
          <p className="text-sm font-medium text-epm-muted">
            Cargando plataforma Escuela Primaria Musical...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <PublicLanding
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (!profile) {
    return (
      <InviteActivationGate
        firebaseUser={firebaseUser}
        expectedRole={
          intendedRole === 'branch_admin' || intendedRole === 'partner' || intendedRole === 'student'
            ? intendedRole
            : null
        }
        initialCode={pendingInviteCode}
        onActivated={() => void loadOrBootstrapProfile(firebaseUser, intendedRole)}
        onSignOut={handleSignOut}
      />
    );
  }

  if (profile.role === 'general_admin') {
    return <GeneralAdminDashboard profile={profile} onSignOut={handleSignOut} />;
  }

  if (profile.role === 'branch_admin') {
    return <BranchAdminDashboard profile={profile} onSignOut={handleSignOut} />;
  }

  if (profile.role === 'partner') {
    return <PartnerDashboard profile={profile} onSignOut={handleSignOut} />;
  }

  return <StudentDashboard profile={profile} logoUrl={siteLogoUrl} onSignOut={handleSignOut} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
