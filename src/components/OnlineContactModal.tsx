import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import { PreEnrollment } from '../types';

interface OnlineContactModalProps {
  preEnrollment: PreEnrollment;
  busy?: boolean;
  onClose: () => void;
  onMarkContacted: (pre: PreEnrollment) => Promise<void>;
}

const STORAGE_KEY = 'epm_online_payment_settings_v1';

const DEFAULT_PROMO_TITLE = 'Condiciones incluidas en el mensaje de pago:';
const DEFAULT_PROMO_TEXT =
  'Precio regular antes ~$130.00~ · Promoción: *12 cuotas de $5.99* · Total anual *$71.88* · *Pago a plazos TASA CERO con el banco de su preferencia.*';

interface PaymentDraftDefaults {
  paymentLink: string;
  debitPaymentLink: string;
  bankAccount1: string;
  bankAccount2: string;
  promoTitle: string;
  promoText: string;
}

function loadSavedDefaults(): PaymentDraftDefaults {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PaymentDraftDefaults>;
      return {
        paymentLink: typeof parsed.paymentLink === 'string' ? parsed.paymentLink : '',
        debitPaymentLink:
          typeof parsed.debitPaymentLink === 'string' ? parsed.debitPaymentLink : '',
        bankAccount1: typeof parsed.bankAccount1 === 'string' ? parsed.bankAccount1 : '',
        bankAccount2: typeof parsed.bankAccount2 === 'string' ? parsed.bankAccount2 : '',
        promoTitle:
          typeof parsed.promoTitle === 'string' && parsed.promoTitle.trim()
            ? parsed.promoTitle
            : DEFAULT_PROMO_TITLE,
        promoText:
          typeof parsed.promoText === 'string' && parsed.promoText.trim()
            ? parsed.promoText
            : DEFAULT_PROMO_TEXT,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    paymentLink: '',
    debitPaymentLink: '',
    bankAccount1: '',
    bankAccount2: '',
    promoTitle: DEFAULT_PROMO_TITLE,
    promoText: DEFAULT_PROMO_TEXT,
  };
}

function renderFormattedPromoText(text: string): React.ReactNode {
  const parts = text.split(/(\*[^*\n]+\*|~[^~\n]+~)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <strong key={idx} className="text-epm-ink font-semibold">
          {part.slice(1, -1)}
        </strong>
      );
    }
    if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
      return (
        <span key={idx} className="line-through tabular-nums">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function buildDefaultMessage(
  pre: PreEnrollment,
  paymentLink: string,
  debitPaymentLink: string,
  bankAccount1: string,
  bankAccount2: string,
  promoText: string
): string {
  const cleanInstallmentLink = paymentLink.trim() || '[Coloca aquí el LINK DE PAGO a plazos]';
  const cleanDebitLink =
    debitPaymentLink.trim() || '[Coloca aquí el LINK DE PAGO de contado con tarjeta de débito]';
  const cleanBank1 = bankAccount1.trim() || '[Banco 1 · Tipo y N° de cuenta · Titular]';
  const cleanBank2 = bankAccount2.trim() || '[Banco 2 · Tipo y N° de cuenta · Titular]';

  return [
    `¡Hola ${pre.guardianName}! Le saludamos de Escuela Primaria Musical (Sucursal Virtual EPM ONLINE) para dar seguimiento a la inscripción de ${pre.studentName} en el programa de ${pre.instrument}.`,
    '',
    '*Promoción especial de inscripción anual:*',
    promoText.trim() || DEFAULT_PROMO_TEXT,
    '',
    `*LINK DE PAGO (Cuotas Tasa Cero):* ${cleanInstallmentLink}`,
    `*LINK DE PAGO DE CONTADO (Tarjeta de Débito):* ${cleanDebitLink}`,
    '',
    '*Cuentas bancarias disponibles de EPM (Transferencia o Depósito):*',
    `• Cuenta 1: ${cleanBank1}`,
    `• Cuenta 2: ${cleanBank2}`,
    '',
    '*Información breve sobre sus clases en línea:*',
    'El programa se cursa desde nuestra plataforma virtual «Mis Clases» y consta de 12 módulos progresivos (4 semanas por módulo). Cada clase incluye video explicativo, material de lectura, actividad práctica y evaluación semanal con seguimiento y calificación de su docente.',
    '',
    'Una vez realizado su pago, por favor envíenos su comprobante por este mismo medio para activar de inmediato su acceso. ¡Será un gusto acompañarlos!',
  ].join('\n');
}

function buildWhatsAppHref(rawPhone: string, message: string): string {
  let digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length === 8) {
    digits = `503${digits}`;
  }
  const encoded = encodeURIComponent(message);
  return digits.length >= 8
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export const OnlineContactModal: React.FC<OnlineContactModalProps> = ({
  preEnrollment,
  busy = false,
  onClose,
  onMarkContacted,
}) => {
  const [initialDefaults] = useState<PaymentDraftDefaults>(() => loadSavedDefaults());
  const [paymentLink, setPaymentLink] = useState(initialDefaults.paymentLink);
  const [debitPaymentLink, setDebitPaymentLink] = useState(initialDefaults.debitPaymentLink);
  const [bankAccount1, setBankAccount1] = useState(initialDefaults.bankAccount1);
  const [bankAccount2, setBankAccount2] = useState(initialDefaults.bankAccount2);
  const [promoTitle, setPromoTitle] = useState(initialDefaults.promoTitle);
  const [promoText, setPromoText] = useState(initialDefaults.promoText);
  const [editingPromo, setEditingPromo] = useState(false);
  const [promoTitleDraft, setPromoTitleDraft] = useState(initialDefaults.promoTitle);
  const [promoTextDraft, setPromoTextDraft] = useState(initialDefaults.promoText);

  const [message, setMessage] = useState(() =>
    buildDefaultMessage(
      preEnrollment,
      initialDefaults.paymentLink,
      initialDefaults.debitPaymentLink,
      initialDefaults.bankAccount1,
      initialDefaults.bankAccount2,
      initialDefaults.promoText
    )
  );
  const [manuallyEdited, setManuallyEdited] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          paymentLink,
          debitPaymentLink,
          bankAccount1,
          bankAccount2,
          promoTitle,
          promoText,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [paymentLink, debitPaymentLink, bankAccount1, bankAccount2, promoTitle, promoText]);

  useEffect(() => {
    if (!manuallyEdited) {
      setMessage(
        buildDefaultMessage(
          preEnrollment,
          paymentLink,
          debitPaymentLink,
          bankAccount1,
          bankAccount2,
          promoText
        )
      );
    }
  }, [
    preEnrollment,
    paymentLink,
    debitPaymentLink,
    bankAccount1,
    bankAccount2,
    promoText,
    manuallyEdited,
  ]);

  const handleOpenPromoEditor = () => {
    setPromoTitleDraft(promoTitle);
    setPromoTextDraft(promoText);
    setEditingPromo(true);
  };

  const handleSavePromo = () => {
    const nextTitle = promoTitleDraft.trim() || DEFAULT_PROMO_TITLE;
    const nextText = promoTextDraft.trim() || DEFAULT_PROMO_TEXT;
    setPromoTitle(nextTitle);
    setPromoText(nextText);
    setEditingPromo(false);
  };

  const handleRestorePromo = () => {
    setPromoTitleDraft(DEFAULT_PROMO_TITLE);
    setPromoTextDraft(DEFAULT_PROMO_TEXT);
  };

  const handleResetTemplate = () => {
    setManuallyEdited(false);
    setMessage(
      buildDefaultMessage(
        preEnrollment,
        paymentLink,
        debitPaymentLink,
        bankAccount1,
        bankAccount2,
        promoText
      )
    );
  };

  const handleCopyAndMark = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard might be restricted; still proceed to mark contacted
    }
    await onMarkContacted(preEnrollment);
  };

  const waHref = buildWhatsAppHref(preEnrollment.phone, message);
  const isAlreadyContacted = preEnrollment.status === 'contacted';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-epm-border rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-epm-border">
          <div className="min-w-0">
            <p className="text-xs font-mono uppercase tracking-wider text-epm-accent">
              Seguimiento · EPM ONLINE
            </p>
            <h3 className="text-xl font-serif font-semibold text-epm-ink mt-0.5 truncate">
              Contactar a {preEnrollment.studentName}
            </h3>
            <p className="text-xs text-epm-muted mt-1">
              Tutor: <strong className="text-epm-ink">{preEnrollment.guardianName}</strong> · Tel/WhatsApp:{' '}
              <span className="font-mono text-epm-ink">{preEnrollment.phone}</span> ·{' '}
              {preEnrollment.instrument}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de contacto"
            className="p-1.5 border border-epm-border rounded-lg text-epm-muted hover:text-epm-ink cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Commercial Summary Card (editable by EPM ONLINE admin) */}
        <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-2.5 text-xs">
          {editingPromo ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-epm-ink">
                  Editar condiciones del mensaje de pago
                </p>
                <button
                  type="button"
                  onClick={handleRestorePromo}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-epm-accent hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar original
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-epm-ink mb-1">
                  Título del bloque
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={promoTitleDraft}
                  onChange={(e) => setPromoTitleDraft(e.target.value)}
                  placeholder={DEFAULT_PROMO_TITLE}
                  className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-epm-ink mb-1">
                  Texto de condiciones
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={promoTextDraft}
                  onChange={(e) => setPromoTextDraft(e.target.value)}
                  placeholder={DEFAULT_PROMO_TEXT}
                  className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg leading-relaxed focus:outline-none focus:border-epm-accent"
                />
                <p className="text-[11px] text-epm-muted mt-1">
                  Puedes usar <span className="font-mono">*negrita*</span> y{' '}
                  <span className="font-mono">~tachado~</span>. Se guarda automáticamente en este equipo y se refleja en el mensaje.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPromo(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-epm-border bg-white text-epm-ink rounded-lg hover:bg-epm-canvas cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSavePromo}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold bg-epm-accent text-white rounded-lg hover:bg-epm-accent-hover cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Guardar cambios
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-epm-ink leading-snug">
                  {promoTitle}
                </p>
                <button
                  type="button"
                  onClick={handleOpenPromoEditor}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-epm-border bg-white text-epm-ink rounded-lg hover:bg-epm-canvas shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  Editar
                </button>
              </div>
              <p className="text-epm-muted leading-relaxed whitespace-pre-line">
                {renderFormattedPromoText(promoText)}
              </p>
            </>
          )}
        </div>

        {/* Payment Links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-epm-ink mb-1.5">
              LINK DE PAGO (cuotas tasa cero)
            </label>
            <input
              type="url"
              value={paymentLink}
              onChange={(e) => setPaymentLink(e.target.value)}
              placeholder="https://enlace-cuotas-tasa-cero.com/..."
              className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-epm-ink mb-1.5">
              LINK DE PAGO DE CONTADO (tarjeta de débito)
            </label>
            <input
              type="url"
              value={debitPaymentLink}
              onChange={(e) => setDebitPaymentLink(e.target.value)}
              placeholder="https://enlace-contado-debito.com/..."
              className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
            />
          </div>
        </div>

        {/* Two EPM Bank Accounts */}
        <div className="bg-epm-canvas border border-epm-border rounded-xl p-4 space-y-3">
          <div>
            <p className="text-xs font-semibold text-epm-ink">
              Datos de las 2 cuentas bancarias disponibles de EPM
            </p>
            <p className="text-[11px] text-epm-muted mt-0.5">
              Se guardan automáticamente en este equipo para tus próximos envíos.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-epm-ink mb-1">
                Cuenta bancaria EPM 1
              </label>
              <input
                type="text"
                value={bankAccount1}
                onChange={(e) => setBankAccount1(e.target.value)}
                placeholder="Ej. Banco Agrícola · Corriente 123456-7 · EPM"
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-epm-ink mb-1">
                Cuenta bancaria EPM 2
              </label>
              <input
                type="text"
                value={bankAccount2}
                onChange={(e) => setBankAccount2(e.target.value)}
                placeholder="Ej. BAC Credomatic · Ahorro 987654-3 · EPM"
                className="w-full px-3 py-2 text-xs bg-white border border-epm-border rounded-lg focus:outline-none focus:border-epm-accent"
              />
            </div>
          </div>
        </div>

        {/* Message Preview / Editor */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-medium text-epm-ink">
              Mensaje para enviar al preinscrito
            </label>
            {manuallyEdited && (
              <button
                type="button"
                onClick={handleResetTemplate}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-epm-accent hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Restablecer plantilla
              </button>
            )}
          </div>
          <textarea
            rows={12}
            value={message}
            onChange={(e) => {
              setManuallyEdited(true);
              setMessage(e.target.value);
            }}
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-epm-canvas border border-epm-border rounded-xl leading-relaxed focus:outline-none focus:border-epm-accent"
          />
        </div>

        {/* Footer Actions */}
        <div className="pt-2 border-t border-epm-border flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-medium border border-epm-border rounded-lg text-epm-muted hover:text-epm-ink hover:bg-epm-canvas cursor-pointer"
          >
            Cancelar
          </button>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCopyAndMark()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-epm-border bg-epm-canvas text-epm-ink rounded-lg hover:bg-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Mensaje copiado' : 'Copiar mensaje y marcar CONTACTADO'}</span>
            </button>

            {!isAlreadyContacted && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onMarkContacted(preEnrollment)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Solo marcar CONTACTADO</span>
              </button>
            )}

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void onMarkContacted(preEnrollment);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Enviar por WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
