import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { SlotConfig, SolicitudForm, WeekSchedule } from '../types';
import {
  buildSolicitudShareUrl,
  compressSolicitudPhotoToDataUrl,
  computeAvailableSlotsFromSchedule,
  createDefaultSolicitudForm,
  DEFAULT_SOLICITUD_WOMPI_URL,
  formatHourSlotShort,
  MAX_SOLICITUD_LOCATION_PHOTO_LENGTH,
  resolveSolicitudImage,
  SOLICITUD_LOCATION_PHOTO_HINTS,
  SOLICITUD_LOCATION_PHOTO_LABELS,
} from '../lib/solicitudFormDefaults';
import { compressImageFileToDataUrl } from '../lib/scheduleUtils';
import { SolicitudSlideForm } from './SolicitudSlideForm';

interface BranchSolicitudesBuilderProps {
  branchId: string;
  branchName: string;
  branchAdminUid: string;
  slotConfig: SlotConfig | null;
  weekSchedule: WeekSchedule | null;
  weekKey: string;
  logoUrl?: string;
}

export const BranchSolicitudesBuilder: React.FC<BranchSolicitudesBuilderProps> = ({
  branchId,
  branchName,
  branchAdminUid,
  slotConfig,
  weekSchedule,
  weekKey,
  logoUrl,
}) => {
  const [form, setForm] = useState<SolicitudForm>(() =>
    createDefaultSolicitudForm(branchId, branchName, branchAdminUid, slotConfig, weekSchedule, weekKey)
  );
  const [activeSlide, setActiveSlide] = useState<0 | 1 | 2>(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [newInstrument, setNewInstrument] = useState('');

  const liveFreeSlots = useMemo(
    () => computeAvailableSlotsFromSchedule(slotConfig, weekSchedule),
    [slotConfig, weekSchedule]
  );

  useEffect(() => {
    let active = true;
    const loadSavedForm = async () => {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'solicitud_forms', branchId));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as SolicitudForm;
          setForm({
            ...data,
            branchId,
            branchName: data.branchName || branchName,
            branchAdminUid: data.branchAdminUid || branchAdminUid,
            wompiUrl: data.wompiUrl || DEFAULT_SOLICITUD_WOMPI_URL,
            slide1: {
              ...data.slide1,
              locationPhotos: [0, 1, 2].map((i) => data.slide1?.locationPhotos?.[i] || ''),
            },
            slide2: {
              ...data.slide2,
              weekKey,
              availableSlots: computeAvailableSlotsFromSchedule(slotConfig, weekSchedule),
            },
          });
        } else {
          setForm(
            createDefaultSolicitudForm(
              branchId,
              branchName,
              branchAdminUid,
              slotConfig,
              weekSchedule,
              weekKey
            )
          );
        }
      } catch (err) {
        if (active) handleFirestoreError(err, OperationType.GET, `solicitud_forms/${branchId}`);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadSavedForm();
    return () => {
      active = false;
    };
  }, [branchId, branchName, branchAdminUid]);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      slide2: {
        ...prev.slide2,
        weekKey,
        availableSlots: liveFreeSlots,
      },
    }));
  }, [liveFreeSlots, weekKey]);

  const handleUploadSlideImage = async (slideNum: 1 | 2 | 3, file: File) => {
    setErrorMsg(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 720, 0.72);
      if (dataUrl.length > 145000) {
        const tighter = await compressImageFileToDataUrl(file, 560, 0.62);
        if (tighter.length > 145000) {
          setErrorMsg('La imagen seleccionada es demasiado pesada. Intenta con una foto más ligera o pega un enlace URL.');
          return;
        }
        setForm((prev) => ({
          ...prev,
          [`slide${slideNum}`]: { ...prev[`slide${slideNum}`], imageUrl: tighter },
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          [`slide${slideNum}`]: { ...prev[`slide${slideNum}`], imageUrl: dataUrl },
        }));
      }
      setFeedback(`Imagen del Slide ${slideNum} cargada. Presiona "Publicar" para actualizar el enlace.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    }
  };

  const handleUploadLocationPhoto = async (slotIdx: 0 | 1 | 2, file: File) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      const dataUrl = await compressSolicitudPhotoToDataUrl(file, 720, 0.68);
      setForm((prev) => {
        const current = [0, 1, 2].map((i) => prev.slide1.locationPhotos?.[i] || '');
        current[slotIdx] = dataUrl;
        return {
          ...prev,
          slide1: {
            ...prev.slide1,
            locationPhotos: current,
          },
        };
      });
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      const fmt = dataUrl.startsWith('data:image/webp') ? 'WebP' : 'JPEG';
      setFeedback(
        `Foto de ubicación #${slotIdx + 1} (${SOLICITUD_LOCATION_PHOTO_LABELS[slotIdx]}) comprimida en ${fmt} (~${kb} KB). Presiona "Publicar" para guardar.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la foto de ubicación.');
    }
  };

  const handleUpdateLocationPhotoUrl = (slotIdx: 0 | 1 | 2, url: string) => {
    setForm((prev) => {
      const current = [0, 1, 2].map((i) => prev.slide1.locationPhotos?.[i] || '');
      current[slotIdx] = url;
      return {
        ...prev,
        slide1: {
          ...prev.slide1,
          locationPhotos: current,
        },
      };
    });
  };

  const handleSyncSlots = () => {
    setForm((prev) => ({
      ...prev,
      slide2: {
        ...prev.slide2,
        weekKey,
        availableSlots: liveFreeSlots,
      },
    }));
    setFeedback(
      `Horarios libres sincronizados (${liveFreeSlots.length} espacio${liveFreeSlots.length === 1 ? '' : 's'} disponible${liveFreeSlots.length === 1 ? '' : 's'} en ${weekKey}).`
    );
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    setFeedback(null);

    const cleanInstruments = form.slide1.instruments
      .map((i) => i.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 6);

    if (cleanInstruments.length === 0) {
      setErrorMsg('Debes mantener al menos 1 instrumento en el Slide 1.');
      return;
    }

    const syncedSlots = liveFreeSlots.slice(0, 40);

    const rawLocationPhotos = Array.isArray(form.slide1.locationPhotos)
      ? form.slide1.locationPhotos
      : [];
    const cleanLocationPhotos = [0, 1, 2].map((i) =>
      (rawLocationPhotos[i] || '').trim().slice(0, MAX_SOLICITUD_LOCATION_PHOTO_LENGTH)
    );
    const hasLocationPhotos = cleanLocationPhotos.some((p) => p.length > 0);

    const payload = {
      branchId,
      branchName: (branchName || form.branchName || 'Sucursal EPM').trim().slice(0, 100),
      branchAdminUid: (branchAdminUid || form.branchAdminUid || '').trim().slice(0, 128),
      isPublished: true,
      wompiUrl: (form.wompiUrl || DEFAULT_SOLICITUD_WOMPI_URL).trim().slice(0, 500),
      slide1: {
        imageUrl: (form.slide1.imageUrl || 'builtin:solicitud_slide1').trim().slice(0, 148000),
        eyebrow: (form.slide1.eyebrow || '').trim().slice(0, 80),
        title: (form.slide1.title || 'Elige tu instrumento').trim().slice(0, 120),
        locationTitle: (form.slide1.locationTitle || 'Ubicación').trim().slice(0, 100),
        locationText: (form.slide1.locationText || '').trim().slice(0, 240),
        instruments: cleanInstruments,
        ...(hasLocationPhotos ? { locationPhotos: cleanLocationPhotos } : {}),
      },
      slide2: {
        imageUrl: (form.slide2.imageUrl || 'builtin:solicitud_slide2').trim().slice(0, 148000),
        eyebrow: (form.slide2.eyebrow || '').trim().slice(0, 80),
        title: (form.slide2.title || 'Elige tu horario de clases').trim().slice(0, 120),
        subtitle: (form.slide2.subtitle || '').trim().slice(0, 240),
        weekKey: weekKey.slice(0, 20),
        availableSlots: syncedSlots,
      },
      slide3: {
        imageUrl: (form.slide3.imageUrl || 'builtin:solicitud_slide3').trim().slice(0, 148000),
        eyebrow: (form.slide3.eyebrow || '').trim().slice(0, 80),
        title: (form.slide3.title || 'Completa tu inscripción').trim().slice(0, 120),
        initialPaymentText: (form.slide3.initialPaymentText || '').trim().slice(0, 260),
        monthlyDetailText: (form.slide3.monthlyDetailText || '').trim().slice(0, 260),
        totalMonthlyText: (form.slide3.totalMonthlyText || '').trim().slice(0, 120),
        noteText: (form.slide3.noteText || '').trim().slice(0, 240),
      },
    };

    const estimatedBytes = new Blob([JSON.stringify(payload)]).size;
    if (estimatedBytes > 880000) {
      setErrorMsg('Las imágenes superan el tamaño máximo permitido. Usa fotos más ligeras o enlaces URL.');
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, 'solicitud_forms', branchId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      setForm({ ...payload });
      setFeedback('Formulario publicado correctamente. Ya puedes compartir el enlace por WhatsApp.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `solicitud_forms/${branchId}`);
    } finally {
      setSaving(false);
    }
  };

  const shareUrl = buildSolicitudShareUrl(branchId);
  const waShareHref = `https://wa.me/?text=${encodeURIComponent(
    `¡Hola! Te compartimos el enlace de inscripción electrónica de ${branchName} (Escuela Primaria Musical). Elige tu instrumento, horario disponible y completa tu registro aquí:\n\n${shareUrl}`
  )}`;

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-epm-border rounded-xl p-8 text-center text-sm text-epm-muted">
        Cargando editor de solicitudes...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Publish Action Bar */}
      <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-serif font-semibold text-epm-ink">
            Solicitudes · Formulario Slide 9:16
          </h2>
          <p className="text-xs text-epm-muted mt-0.5">
            Diseña tu formulario de 3 diapositivas con vista previa en vivo y compártelo por WhatsApp.{' '}
            <span className="font-medium text-epm-ink">
              Estado: {form.isPublished ? 'Publicado' : 'Borrador sin publicar'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncSlots}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-epm-border bg-epm-canvas text-epm-ink rounded-lg hover:bg-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sincronizar horarios ({liveFreeSlots.length})
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {saving ? 'Publicando...' : 'Publicar'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-xs sm:text-sm">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-xs sm:text-sm">
          {feedback}
        </div>
      )}

      {/* Share Link Card when Published */}
      {form.isPublished && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-emerald-950">
              Enlace listo para compartir con clientes por WhatsApp
            </p>
            <p className="text-xs font-mono text-emerald-900 truncate select-all">
              {shareUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyShareUrl()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-emerald-300 text-emerald-900 rounded-lg hover:bg-emerald-50 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Enlace copiado' : 'Copiar enlace'}</span>
            </button>
            <a
              href={waShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Compartir por WhatsApp</span>
            </a>
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-epm-border text-epm-ink rounded-lg hover:bg-epm-canvas"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir</span>
            </a>
          </div>
        </div>
      )}

      {/* Main Editor + Side-by-Side 9:16 Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editor Column */}
        <div className="xl:col-span-7 space-y-5 min-w-0">
          {/* Slide Selector Tabs */}
          <div className="grid grid-cols-3 gap-2 bg-white border border-epm-border rounded-xl p-1.5">
            {[
              { idx: 0 as const, label: 'Slide 1 · Instrumento' },
              { idx: 1 as const, label: 'Slide 2 · Horario' },
              { idx: 2 as const, label: 'Slide 3 · Pago y Registro' },
            ].map((tab) => (
              <button
                key={tab.idx}
                type="button"
                onClick={() => setActiveSlide(tab.idx)}
                className={`px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer truncate ${
                  activeSlide === tab.idx
                    ? 'bg-epm-accent text-white'
                    : 'text-epm-muted hover:text-epm-ink hover:bg-epm-canvas'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Slide 1 Editor */}
          {activeSlide === 0 && (
            <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
              <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                Slide 1: Instrumento y Ubicación
              </h3>

              {/* Image Uploader */}
              <div className="flex flex-wrap items-center gap-4 bg-epm-canvas border border-epm-border rounded-xl p-3.5">
                <img
                  src={resolveSolicitudImage(form.slide1.imageUrl, 1)}
                  alt="Fondo Slide 1"
                  className="w-14 aspect-[9/16] object-cover rounded-lg border border-epm-border shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-epm-ink">Imagen de fondo (formato 9:16)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      Subir imagen
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadSlideImage(1, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {form.slide1.imageUrl !== 'builtin:solicitud_slide1' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            slide1: { ...p.slide1, imageUrl: 'builtin:solicitud_slide1' },
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-epm-border bg-white rounded-lg hover:bg-epm-canvas cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Original
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={form.slide1.imageUrl}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide1: { ...p.slide1, imageUrl: e.target.value },
                      }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.slide1.eyebrow}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide1: { ...p.slide1, eyebrow: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Título principal</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.slide1.title}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide1: { ...p.slide1, title: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              {/* Instruments list */}
              <div className="space-y-2">
                <label className="block text-xs font-medium">Opciones de instrumento</label>
                <div className="space-y-2">
                  {form.slide1.instruments.map((inst, idx) => (
                    <div key={`${inst}_${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={inst}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            slide1: {
                              ...p.slide1,
                              instruments: p.slide1.instruments.map((item, i) =>
                                i === idx ? e.target.value : item
                              ),
                            },
                          }))
                        }
                        className="flex-1 px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                      />
                      {form.slide1.instruments.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              slide1: {
                                ...p.slide1,
                                instruments: p.slide1.instruments.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          aria-label="Eliminar instrumento"
                          className="p-2 border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {form.slide1.instruments.length < 6 && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={40}
                      value={newInstrument}
                      onChange={(e) => setNewInstrument(e.target.value)}
                      placeholder="Agregar otro instrumento..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-epm-border rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newInstrument.trim();
                        if (!val) return;
                        setForm((p) => ({
                          ...p,
                          slide1: { ...p.slide1, instruments: [...p.slide1.instruments, val] },
                        }));
                        setNewInstrument('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Título de ubicación</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.slide1.locationTitle}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide1: { ...p.slide1, locationTitle: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Dirección / referencia</label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={form.slide1.locationText}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide1: { ...p.slide1, locationText: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              {/* 3 Location Reference Photos */}
              <div className="bg-epm-canvas border border-epm-border rounded-xl p-3.5 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-epm-ink">
                    Fotos de referencia de ubicación (hasta 3)
                  </p>
                  <p className="text-[11px] text-epm-muted mt-0.5">
                    Aparecen como miniaturas cuadradas dentro de la tarjeta de UBICACIÓN con efecto vívido. Se comprimen automáticamente en WebP/JPEG ligero.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const photoVal = (form.slide1.locationPhotos?.[slotIdx] || '').trim();
                    return (
                      <div
                        key={slotIdx}
                        className="bg-white border border-epm-border rounded-xl p-2.5 space-y-2 flex flex-col"
                      >
                        <div className="flex items-center gap-2">
                          {photoVal ? (
                            <img
                              src={photoVal}
                              alt={SOLICITUD_LOCATION_PHOTO_LABELS[slotIdx]}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-lg object-cover border border-epm-border shrink-0 saturate-[1.35] contrast-[1.12] brightness-[1.06]"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-epm-canvas border border-dashed border-epm-border flex items-center justify-center shrink-0 text-[10px] font-semibold text-epm-muted">
                              #{slotIdx + 1}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-epm-ink leading-tight truncate">
                              {SOLICITUD_LOCATION_PHOTO_LABELS[slotIdx]}
                            </p>
                            <p className="text-[10px] text-epm-muted leading-tight mt-0.5">
                              {SOLICITUD_LOCATION_PHOTO_HINTS[slotIdx]}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 mt-auto">
                          <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer">
                            <ImagePlus className="w-3 h-3 shrink-0" />
                            <span>{photoVal ? 'Cambiar' : 'Subir'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadLocationPhoto(slotIdx, f);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {photoVal && (
                            <button
                              type="button"
                              onClick={() => handleUpdateLocationPhotoUrl(slotIdx, '')}
                              aria-label={`Quitar foto ${slotIdx + 1}`}
                              className="p-1.5 border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={photoVal.startsWith('data:') ? '' : photoVal}
                          onChange={(e) => handleUpdateLocationPhotoUrl(slotIdx, e.target.value)}
                          placeholder={photoVal.startsWith('data:') ? 'Imagen comprimida cargada' : 'O pega URL https://...'}
                          className="w-full px-2 py-1 text-[10.5px] bg-epm-canvas border border-epm-border rounded-lg"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Slide 2 Editor */}
          {activeSlide === 1 && (
            <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
              <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                Slide 2: Horarios Disponibles
              </h3>

              {/* Image Uploader */}
              <div className="flex flex-wrap items-center gap-4 bg-epm-canvas border border-epm-border rounded-xl p-3.5">
                <img
                  src={resolveSolicitudImage(form.slide2.imageUrl, 2)}
                  alt="Fondo Slide 2"
                  className="w-14 aspect-[9/16] object-cover rounded-lg border border-epm-border shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-epm-ink">Imagen de fondo (formato 9:16)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      Subir imagen
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadSlideImage(2, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {form.slide2.imageUrl !== 'builtin:solicitud_slide2' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            slide2: { ...p.slide2, imageUrl: 'builtin:solicitud_slide2' },
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-epm-border bg-white rounded-lg hover:bg-epm-canvas cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Original
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={form.slide2.imageUrl}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide2: { ...p.slide2, imageUrl: e.target.value },
                      }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.slide2.eyebrow}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide2: { ...p.slide2, eyebrow: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Título principal</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.slide2.title}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide2: { ...p.slide2, title: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Subtítulo / indicación</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.slide2.subtitle}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, slide2: { ...p.slide2, subtitle: e.target.value } }))
                  }
                  className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                />
              </div>

              <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-epm-ink">
                      Espacios libres cargados del horario ({form.slide2.availableSlots.length})
                    </p>
                    <p className="text-[11px] text-epm-muted">
                      Solo se muestran bloques disponibles (sin exponer nombres de alumnos inscritos).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncSlots}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-epm-border rounded-lg hover:bg-epm-canvas cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Actualizar ahora
                  </button>
                </div>

                {form.slide2.availableSlots.length > 0 && (
                  <div className="max-h-48 overflow-y-auto border border-epm-border bg-white rounded-lg divide-y divide-epm-border/60 text-xs">
                    {form.slide2.availableSlots.map((slot) => (
                      <div
                        key={`${slot.day}_${slot.hourSlot}`}
                        className="px-3 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-epm-ink">{slot.dayLabel}</span>
                        <span className="font-mono text-epm-muted tabular-nums">
                          {formatHourSlotShort(slot.hourSlot)}
                        </span>
                        <span className="text-emerald-700 font-semibold tabular-nums">
                          {slot.freeCount} libre{slot.freeCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Slide 3 Editor */}
          {activeSlide === 2 && (
            <div className="bg-white border border-epm-border rounded-xl p-4 sm:p-6 space-y-5">
              <h3 className="text-base font-serif font-semibold border-b border-epm-border pb-3">
                Slide 3: Pagos, Registro y Botón Wompi
              </h3>

              {/* Image Uploader */}
              <div className="flex flex-wrap items-center gap-4 bg-epm-canvas border border-epm-border rounded-xl p-3.5">
                <img
                  src={resolveSolicitudImage(form.slide3.imageUrl, 3)}
                  alt="Fondo Slide 3"
                  className="w-14 aspect-[9/16] object-cover rounded-lg border border-epm-border shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-epm-ink">Imagen de fondo (formato 9:16)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-epm-ink text-white rounded-lg hover:bg-black cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      Subir imagen
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadSlideImage(3, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {form.slide3.imageUrl !== 'builtin:solicitud_slide3' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            slide3: { ...p.slide3, imageUrl: 'builtin:solicitud_slide3' },
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-epm-border bg-white rounded-lg hover:bg-epm-canvas cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Original
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={form.slide3.imageUrl}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide3: { ...p.slide3, imageUrl: e.target.value },
                      }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Etiqueta superior</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.slide3.eyebrow}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide3: { ...p.slide3, eyebrow: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Título principal</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.slide3.title}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, slide3: { ...p.slide3, title: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Texto de pago inicial</label>
                <textarea
                  rows={2}
                  maxLength={260}
                  value={form.slide3.initialPaymentText}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      slide3: { ...p.slide3, initialPaymentText: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Detalle de cuotas</label>
                  <input
                    type="text"
                    maxLength={260}
                    value={form.slide3.monthlyDetailText}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide3: { ...p.slide3, monthlyDetailText: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Total mensual destacado</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.slide3.totalMonthlyText}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        slide3: { ...p.slide3, totalMonthlyText: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Indicación sobre el botón de pago</label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.slide3.noteText}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, slide3: { ...p.slide3, noteText: e.target.value } }))
                  }
                  className="w-full px-3 py-2 text-sm bg-epm-canvas border border-epm-border rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  Enlace de pago Wompi (data-url-pago)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={form.wompiUrl}
                  onChange={(e) => setForm((p) => ({ ...p, wompiUrl: e.target.value }))}
                  placeholder={DEFAULT_SOLICITUD_WOMPI_URL}
                  className="w-full px-3 py-2 text-xs font-mono bg-epm-canvas border border-epm-border rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Bottom Publish Bar */}
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {saving ? 'Publicando...' : 'Publicar formulario'}
            </button>
          </div>
        </div>

        {/* Live 9:16 Preview Column */}
        <div className="xl:col-span-5 xl:sticky xl:top-6 flex flex-col items-center gap-3">
          <div className="w-full max-w-[340px] flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-epm-ink">
              Vista previa en vivo (9:16)
            </p>
            <span className="text-[11px] font-mono text-epm-muted">
              Slide {activeSlide + 1} de 3
            </span>
          </div>
          <div className="w-full max-w-[340px]">
            <SolicitudSlideForm
              form={form}
              mode="preview"
              activeSlide={activeSlide}
              onSlideChange={setActiveSlide}
              logoUrl={logoUrl}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
