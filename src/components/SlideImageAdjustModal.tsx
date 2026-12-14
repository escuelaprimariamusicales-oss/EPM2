import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, RotateCw, Check, X, ZoomIn, ZoomOut, Move } from 'lucide-react';

interface SlideImageAdjustModalProps {
  imageSrc: string;
  slideTitle?: string;
  onApply: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

const TARGET_W = 800;
const TARGET_H = 500; // 16:10 — coincide con el cuadro del carrusel público

export const SlideImageAdjustModal: React.FC<SlideImageAdjustModalProps> = ({
  imageSrc,
  slideTitle,
  onApply,
  onCancel,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [frameDomW, setFrameDomW] = useState<number>(560);
  const [saving, setSaving] = useState(false);

  const dragState = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
  });

  useEffect(() => {
    const updateSize = () => {
      if (frameRef.current) {
        setFrameDomW(frameRef.current.clientWidth || 560);
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setImgSize(null);
    setLoadError(null);
    setRotation(0);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImgSize({
        w: img.naturalWidth || 800,
        h: img.naturalHeight || 500,
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadError(
        'No se pudo cargar la imagen para ajustarla. Si es una URL externa, descarga la foto y súbela desde tu dispositivo.'
      );
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  const rotW = imgSize ? (rotation === 90 || rotation === 270 ? imgSize.h : imgSize.w) : TARGET_W;
  const rotH = imgSize ? (rotation === 90 || rotation === 270 ? imgSize.w : imgSize.h) : TARGET_H;

  const coverScale = Math.max(TARGET_W / rotW, TARGET_H / rotH);
  const containScale = Math.min(TARGET_W / rotW, TARGET_H / rotH);
  const minZoom = Math.max(0.25, Math.min(1, Math.floor((containScale / coverScale) * 100) / 100));
  const maxZoom = 3;

  const effectiveScale = coverScale * zoom;
  const domRatio = frameDomW / TARGET_W;

  const clampOffset = (nextX: number, nextY: number, targetZoom: number) => {
    const s = coverScale * targetZoom;
    const scaledW = rotW * s;
    const scaledH = rotH * s;
    const maxOffsetX = Math.max(0, (scaledW - TARGET_W) / 2) + (scaledW < TARGET_W ? (TARGET_W - scaledW) / 2 : 0);
    const maxOffsetY = Math.max(0, (scaledH - TARGET_H) / 2) + (scaledH < TARGET_H ? (TARGET_H - scaledH) / 2 : 0);
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clamped = Math.max(minZoom, Math.min(maxZoom, nextZoom));
    setZoom(clamped);
    setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const dxDom = e.clientX - dragState.current.startClientX;
    const dyDom = e.clientY - dragState.current.startClientY;
    const dxLogical = dxDom / (domRatio || 1);
    const dyLogical = dyDom / (domRatio || 1);
    setOffset(
      clampOffset(
        dragState.current.startOffsetX + dxLogical,
        dragState.current.startOffsetY + dyLogical,
        zoom
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragState.current.active) {
      dragState.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
    }
  };

  const handleRotate = () => {
    const nextRot = ((rotation + 90) % 360) as 0 | 90 | 180 | 270;
    setRotation(nextRot);
    setOffset({ x: 0, y: 0 });
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !imgSize) return;
    setSaving(true);
    setLoadError(null);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = TARGET_W;
      canvas.height = TARGET_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoadError('No se pudo inicializar el editor de imagen.');
        setSaving(false);
        return;
      }

      // Base fill
      ctx.fillStyle = '#1C1917';
      ctx.fillRect(0, 0, TARGET_W, TARGET_H);

      const scaledW = rotW * effectiveScale;
      const scaledH = rotH * effectiveScale;
      const hasEmptyArea =
        scaledW < TARGET_W - 1 ||
        scaledH < TARGET_H - 1 ||
        Math.abs(offset.x) > Math.max(0, (scaledW - TARGET_W) / 2) + 1 ||
        Math.abs(offset.y) > Math.max(0, (scaledH - TARGET_H) / 2) + 1;

      // Soft blurred backdrop when image doesn't cover the full frame
      if (hasEmptyArea) {
        ctx.save();
        ctx.filter = 'blur(18px) brightness(0.42)';
        ctx.translate(TARGET_W / 2, TARGET_H / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        const bgScale = coverScale * 1.1;
        ctx.scale(bgScale, bgScale);
        ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2);
        ctx.restore();
      }

      // Main positioned & zoomed image
      ctx.save();
      ctx.translate(TARGET_W / 2 + offset.x, TARGET_H / 2 + offset.y);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(effectiveScale, effectiveScale);
      ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2);
      ctx.restore();

      // Compress to stay cleanly under Firestore limits even with multiple slides
      const qualities = [0.82, 0.74, 0.66, 0.56, 0.46];
      let outputUrl = canvas.toDataURL('image/jpeg', qualities[0]);
      for (let i = 1; i < qualities.length && outputUrl.length > 95000; i++) {
        outputUrl = canvas.toDataURL('image/jpeg', qualities[i]);
      }

      onApply(outputUrl);
    } catch {
      setLoadError(
        'El servidor de esta imagen bloquea el recorte automático. Descarga la imagen y súbela desde tu dispositivo para ajustarla.'
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustar fotografía en el cuadro del carrusel"
    >
      <div className="bg-white border border-epm-border rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-auto">
        <div className="px-4 sm:px-6 py-4 border-b border-epm-border flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-serif font-semibold text-epm-ink truncate">
              Ajustar fotografía en el cuadro
            </h3>
            <p className="text-xs text-epm-muted truncate">
              {slideTitle ? `${slideTitle} · ` : ''}Arrastra la imagen y ajusta el zoom para encuadrarla en el carrusel.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg border border-epm-border text-epm-muted hover:text-epm-ink hover:bg-epm-canvas cursor-pointer shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {loadError && (
            <div className="bg-red-50 border border-red-200 text-red-900 px-3.5 py-2.5 rounded-lg text-xs">
              {loadError}
            </div>
          )}

          {/* Live 16:10 Fixed Frame */}
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border-2 border-epm-accent bg-epm-ink select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {imgSize ? (
              <>
                {/* Blurred backdrop when zooming out to fit full image */}
                {(rotW * effectiveScale < TARGET_W - 1 ||
                  rotH * effectiveScale < TARGET_H - 1 ||
                  Math.abs(offset.x) > Math.max(0, (rotW * effectiveScale - TARGET_W) / 2) + 1 ||
                  Math.abs(offset.y) > Math.max(0, (rotH * effectiveScale - TARGET_H) / 2) + 1) && (
                  <img
                    src={imageSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-cover blur-md brightness-50 scale-110 pointer-events-none"
                    style={{
                      transform: rotation ? `rotate(${rotation}deg) scale(1.1)` : 'scale(1.1)',
                    }}
                  />
                )}

                <img
                  src={imageSrc}
                  alt="Vista previa de recorte"
                  draggable={false}
                  className="pointer-events-none max-w-none max-h-none absolute left-1/2 top-1/2"
                  style={{
                    width: `${imgSize.w}px`,
                    height: `${imgSize.h}px`,
                    transform: `translate(calc(-50% + ${offset.x * domRatio}px), calc(-50% + ${offset.y * domRatio}px)) rotate(${rotation}deg) scale(${effectiveScale * domRatio})`,
                    transformOrigin: 'center center',
                  }}
                />
              </>
            ) : !loadError ? (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-white/75">
                Cargando fotografía...
              </div>
            ) : null}

            {/* Rule of thirds alignment grid */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
              <div className="border-r border-b border-white/50" />
              <div className="border-r border-b border-white/50" />
              <div className="border-b border-white/50" />
              <div className="border-r border-b border-white/50" />
              <div className="border-r border-b border-white/50" />
              <div className="border-b border-white/50" />
              <div className="border-r border-white/50" />
              <div className="border-r border-white/50" />
              <div />
            </div>

            <div className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/60 text-[11px] text-white backdrop-blur-xs">
              <Move className="w-3 h-3" />
              Arrastra para encuadrar
            </div>
          </div>

          {/* Controls */}
          <div className="bg-epm-canvas border border-epm-border rounded-xl p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.15)}
                disabled={!imgSize || zoom <= minZoom}
                className="p-1.5 bg-white border border-epm-border rounded-lg disabled:opacity-40 cursor-pointer"
                title="Alejar"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={minZoom}
                max={maxZoom}
                step={0.01}
                value={zoom}
                disabled={!imgSize}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                aria-label="Zoom de la fotografía"
                className="flex-1 accent-epm-accent cursor-pointer"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.15)}
                disabled={!imgSize || zoom >= maxZoom}
                className="p-1.5 bg-white border border-epm-border rounded-lg disabled:opacity-40 cursor-pointer"
                title="Acercar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums text-epm-muted w-12 text-right">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!imgSize}
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  Math.abs(zoom - 1) < 0.03
                    ? 'bg-epm-ink text-white border-epm-ink'
                    : 'bg-white text-epm-ink border-epm-border hover:bg-epm-surface-soft'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Llenar cuadro
              </button>

              <button
                type="button"
                disabled={!imgSize}
                onClick={() => {
                  const fitZoom = Math.max(minZoom, Math.min(1, containScale / coverScale));
                  setZoom(fitZoom);
                  setOffset({ x: 0, y: 0 });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                  zoom < 0.98
                    ? 'bg-epm-ink text-white border-epm-ink'
                    : 'bg-white text-epm-ink border-epm-border hover:bg-epm-surface-soft'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Ver foto completa
              </button>

              <button
                type="button"
                disabled={!imgSize}
                onClick={handleRotate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-epm-ink border border-epm-border rounded-lg hover:bg-epm-surface-soft cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Rotar 90°
              </button>

              <button
                type="button"
                disabled={!imgSize}
                onClick={() => setOffset({ x: 0, y: 0 })}
                className="px-3 py-1.5 text-xs text-epm-muted bg-white border border-epm-border rounded-lg hover:bg-epm-surface-soft cursor-pointer"
              >
                Centrar
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-epm-border bg-epm-canvas flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium border border-epm-border bg-white rounded-lg hover:bg-epm-surface-soft cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!imgSize || saving}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Aplicando...' : 'Aplicar ajuste al cuadro'}
          </button>
        </div>
      </div>
    </div>
  );
};
