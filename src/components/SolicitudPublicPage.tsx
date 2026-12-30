import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { AlertCircle, Music } from 'lucide-react';
import { db } from '../lib/firebase';
import { SolicitudForm } from '../types';
import { SolicitudSlideForm } from './SolicitudSlideForm';

interface SolicitudPublicPageProps {
  branchId: string;
  logoUrl?: string;
}

export const SolicitudPublicPage: React.FC<SolicitudPublicPageProps> = ({
  branchId,
  logoUrl = '/assets/aistudio/LOGO_SIN_FONDO_2_f3ff042f.png',
}) => {
  const [form, setForm] = useState<SolicitudForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const snap = await getDoc(doc(db, 'solicitud_forms', branchId));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as SolicitudForm;
          if (data.isPublished) {
            setForm(data);
          } else {
            setNotFound(true);
          }
        } else {
          setNotFound(true);
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [branchId]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#14110F] text-white flex flex-col items-center justify-center gap-3 p-6">
        <Music className="w-8 h-8 text-white/50 animate-pulse" />
        <p className="text-sm text-white/80">Cargando solicitud de inscripción...</p>
      </div>
    );
  }

  if (notFound || !form) {
    return (
      <div className="min-h-[100dvh] bg-[#14110F] text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white/8 border border-white/15 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-300 mx-auto" />
          <h1 className="text-lg font-serif font-semibold">
            Solicitud no disponible
          </h1>
          <p className="text-xs text-white/75 leading-relaxed">
            Este formulario de inscripción aún no ha sido publicado por la sucursal o el enlace no es válido.
          </p>
          <a
            href={typeof window !== 'undefined' ? window.location.origin : '/'}
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold bg-white text-[#14110F] rounded-xl hover:bg-white/90"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-[#120F0D] flex items-center justify-center sm:p-6">
      <div className="w-full sm:max-w-[400px]">
        <SolicitudSlideForm form={form} mode="public" logoUrl={logoUrl} />
      </div>
    </div>
  );
};
