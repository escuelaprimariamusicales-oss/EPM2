import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  File as FileIcon,
  FileText,
  Loader2,
  Music,
  PlayCircle,
  Video,
} from 'lucide-react';
import {
  classifyFileKind,
  isEpmFileRef,
  ResolvedClassFile,
  resolveOnlineFileUrl,
} from '../lib/onlineFileStorage';
import { parseVideoEmbedUrl } from '../lib/scheduleUtils';

interface OnlineClassFilePreviewProps {
  url?: string;
  fileName?: string;
  mimeType?: string;
  emptyLabel?: string;
  compact?: boolean;
}

export const OnlineClassFilePreview: React.FC<OnlineClassFilePreviewProps> = ({
  url,
  fileName,
  mimeType,
  emptyLabel,
  compact = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedClassFile | null>(null);

  const cleanUrl = (url || '').trim();
  const isLocalRef = isEpmFileRef(cleanUrl);
  const legacyEmbed = !isLocalRef && cleanUrl ? parseVideoEmbedUrl(cleanUrl) : null;

  useEffect(() => {
    let cancelled = false;
    if (!cleanUrl) {
      setResolved(null);
      setError(null);
      setLoading(false);
      return;
    }

    if (!isLocalRef) {
      setResolved({
        objectUrl: cleanUrl,
        fileName: fileName || 'Archivo adjunto',
        mimeType: mimeType || '',
        isObjectUrl: false,
      });
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    resolveOnlineFileUrl(cleanUrl, fileName, mimeType)
      .then((res) => {
        if (!cancelled) {
          setResolved(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cleanUrl, isLocalRef, fileName, mimeType]);

  if (!cleanUrl) {
    return emptyLabel ? (
      <p className="text-xs text-epm-muted">{emptyLabel}</p>
    ) : null;
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-epm-border bg-white px-3.5 py-3 flex items-center gap-2 text-xs text-epm-muted">
        <Loader2 className="w-4 h-4 animate-spin text-epm-accent shrink-0" />
        <span>Cargando archivo {fileName || ''}...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
        {error}
      </div>
    );
  }

  // Legacy YouTube / Vimeo / Google Drive embeds if already present in DB
  if (
    !fileName &&
    legacyEmbed &&
    (legacyEmbed.type === 'youtube' ||
      legacyEmbed.type === 'vimeo' ||
      legacyEmbed.type === 'drive')
  ) {
    return (
      <div className="rounded-lg overflow-hidden border border-epm-border bg-black aspect-video">
        <iframe
          src={legacyEmbed.embedUrl}
          title="Video de la clase"
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (!resolved) return null;

  const effectiveName = resolved.fileName || fileName || 'Archivo adjunto';
  const kind = classifyFileKind(effectiveName, resolved.mimeType || mimeType, cleanUrl);

  if (kind === 'video') {
    return (
      <div className="space-y-2">
        <div className="rounded-lg overflow-hidden border border-epm-border bg-black aspect-video">
          <video controls className="w-full h-full" src={resolved.objectUrl} />
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-epm-muted">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Video className="w-3.5 h-3.5 text-epm-accent shrink-0" />
            <span className="truncate">{effectiveName}</span>
          </span>
          <a
            href={resolved.objectUrl}
            download={effectiveName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-epm-accent hover:underline shrink-0"
          >
            <Download className="w-3 h-3" />
            Descargar
          </a>
        </div>
      </div>
    );
  }

  if (kind === 'audio') {
    return (
      <div className="rounded-lg border border-epm-border bg-white p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-epm-ink truncate">
            <Music className="w-4 h-4 text-epm-accent shrink-0" />
            <span className="truncate">{effectiveName}</span>
          </span>
          <a
            href={resolved.objectUrl}
            download={effectiveName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-epm-accent hover:underline shrink-0"
          >
            <Download className="w-3 h-3" />
            Descargar
          </a>
        </div>
        <audio controls className="w-full" src={resolved.objectUrl} />
      </div>
    );
  }

  if (kind === 'image') {
    return (
      <div className="space-y-2">
        <div className="rounded-lg overflow-hidden border border-epm-border bg-white">
          <img
            src={resolved.objectUrl}
            alt={effectiveName}
            className="w-full max-h-72 object-contain mx-auto"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-epm-muted">
          <span className="truncate">{effectiveName}</span>
          <a
            href={resolved.objectUrl}
            download={effectiveName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-epm-accent hover:underline shrink-0"
          >
            <Download className="w-3 h-3" />
            Descargar
          </a>
        </div>
      </div>
    );
  }

  if (kind === 'pdf') {
    return (
      <div className="space-y-2">
        {!compact && (
          <div className="rounded-lg overflow-hidden border border-epm-border bg-white h-64">
            <iframe
              src={resolved.objectUrl}
              title={effectiveName}
              className="w-full h-full"
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-epm-border bg-white px-3 py-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-epm-ink truncate min-w-0">
            <FileText className="w-4 h-4 text-epm-accent shrink-0" />
            <span className="truncate">{effectiveName}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={resolved.objectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-epm-canvas border border-epm-border rounded-md text-epm-ink hover:bg-white"
            >
              <ExternalLink className="w-3 h-3" />
              Abrir PDF
            </a>
            <a
              href={resolved.objectUrl}
              download={effectiveName}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-epm-accent text-white rounded-md hover:bg-epm-accent-hover"
            >
              <Download className="w-3 h-3" />
              Descargar
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-epm-border bg-white px-3 py-2.5">
      <span className="inline-flex items-center gap-2 text-xs font-medium text-epm-ink truncate min-w-0">
        {legacyEmbed ? (
          <PlayCircle className="w-4 h-4 text-epm-accent shrink-0" />
        ) : (
          <FileIcon className="w-4 h-4 text-epm-accent shrink-0" />
        )}
        <span className="truncate">{effectiveName}</span>
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={resolved.objectUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-epm-canvas border border-epm-border rounded-md text-epm-ink hover:bg-white"
        >
          <ExternalLink className="w-3 h-3" />
          Abrir
        </a>
        <a
          href={resolved.objectUrl}
          download={effectiveName}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-epm-accent text-white rounded-md hover:bg-epm-accent-hover"
        >
          <Download className="w-3 h-3" />
          Descargar
        </a>
      </div>
    </div>
  );
};
