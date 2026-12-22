import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Facebook,
  Mail,
  MessageCircle,
  Wrench,
} from 'lucide-react';

interface OnlineCustomerServiceProps {
  studentName: string;
  branchName: string;
  onFeedback?: (msg: string) => void;
}

type SupportTopic = 'pagos' | 'plataforma';

const SUPPORT_WHATSAPP_DISPLAY = '73308590';
const SUPPORT_WHATSAPP_E164 = '50373308590';
const SUPPORT_EMAIL = 'escuelaprimariamusical.es@gmail.com';
const SUPPORT_FACEBOOK_NAME = 'Escuela Primaria Musical';

export const OnlineCustomerService: React.FC<OnlineCustomerServiceProps> = ({
  studentName,
  branchName,
  onFeedback,
}) => {
  const [topic, setTopic] = useState<SupportTopic>('pagos');
  const [details, setDetails] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const whatsappMessage = useMemo(() => {
    const cleanName = studentName.trim() || 'Alumno';
    const cleanDetails = details.trim();
    const subjectLine =
      topic === 'pagos'
        ? 'Consulta sobre pagos o comprobantes'
        : 'Reporte de problema con la plataforma';

    return [
      `¡Hola! Soy ${cleanName} (${branchName}).`,
      `Motivo: ${subjectLine}.`,
      ...(cleanDetails ? [`Detalle: ${cleanDetails}`] : []),
    ].join('\n');
  }, [studentName, branchName, topic, details]);

  const whatsappHref = useMemo(() => {
    return `https://wa.me/${SUPPORT_WHATSAPP_E164}?text=${encodeURIComponent(whatsappMessage)}`;
  }, [whatsappMessage]);

  const quickWhatsappHref = useMemo(() => {
    const cleanName = studentName.trim() || 'Alumno';
    const msg = `¡Hola! Soy ${cleanName} (${branchName}) y necesito ayuda de Servicio al cliente.`;
    return `https://wa.me/${SUPPORT_WHATSAPP_E164}?text=${encodeURIComponent(msg)}`;
  }, [studentName, branchName]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = SUPPORT_EMAIL;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedEmail(true);
    onFeedback?.('Correo institucional copiado al portapapeles.');
    window.setTimeout(() => setCopiedEmail(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-epm-border rounded-xl p-5 sm:p-6">
        <p className="text-xs uppercase tracking-wider text-epm-muted">
          Atención y soporte · {branchName}
        </p>
        <h2 className="text-2xl font-serif font-semibold text-epm-ink mt-0.5">
          Servicio al cliente
        </h2>
        <p className="text-sm text-epm-muted mt-1 max-w-2xl">
          Consulta dudas sobre pagos, cuotas o comprobantes, o reporta cualquier inconveniente con la plataforma virtual a través de nuestros canales oficiales.
        </p>
      </div>

      {/* Contact Channels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* WhatsApp */}
        <div className="bg-white border border-epm-border rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-epm-muted">WhatsApp</p>
              <p className="text-xl font-serif font-semibold text-epm-ink tabular-nums mt-0.5">
                {SUPPORT_WHATSAPP_DISPLAY}
              </p>
            </div>
            <p className="text-xs text-epm-muted leading-relaxed">
              Atención directa para consultar pagos, enviar comprobantes o reportar problemas técnicos.
            </p>
          </div>
          <a
            href={quickWhatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Enviar mensaje por WhatsApp</span>
          </a>
        </div>

        {/* Correo institucional */}
        <div className="bg-white border border-epm-border rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-epm-canvas border border-epm-border flex items-center justify-center text-epm-accent">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-epm-muted">Correo institucional</p>
              <p className="text-sm font-semibold text-epm-ink break-all mt-1">
                {SUPPORT_EMAIL}
              </p>
            </div>
            <p className="text-xs text-epm-muted leading-relaxed">
              Ideal para consultas formales, seguimiento de pagos o envío de capturas de pantalla.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-medium bg-white border border-epm-border text-epm-ink rounded-lg hover:border-epm-accent hover:text-epm-accent transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedEmail ? (
              <>
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-emerald-800">Correo copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-epm-accent shrink-0" />
                <span>Copiar correo</span>
              </>
            )}
          </button>
        </div>

        {/* Facebook */}
        <div className="bg-white border border-epm-border rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <Facebook className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-epm-muted">Facebook</p>
              <p className="text-lg font-serif font-semibold text-epm-ink mt-0.5">
                {SUPPORT_FACEBOOK_NAME}
              </p>
            </div>
            <p className="text-xs text-epm-muted leading-relaxed">
              Encuéntranos en Facebook como <strong>{SUPPORT_FACEBOOK_NAME}</strong> para avisos, novedades y eventos institucionales.
            </p>
          </div>
          <div className="px-3.5 py-2.5 bg-epm-canvas border border-epm-border rounded-lg text-center text-xs font-medium text-epm-muted">
            Página oficial: {SUPPORT_FACEBOOK_NAME}
          </div>
        </div>
      </div>

      {/* Quick WhatsApp Topic Composer */}
      <div className="bg-white border border-epm-border rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-serif font-semibold text-epm-ink">
            ¿En qué te podemos ayudar hoy?
          </h3>
          <p className="text-xs text-epm-muted mt-0.5">
            Elige el motivo y escribe brevemente tu consulta para abrir WhatsApp con tu mensaje listo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTopic('pagos')}
            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              topic === 'pagos'
                ? 'bg-epm-accent text-white border-epm-accent'
                : 'bg-epm-canvas text-epm-ink border-epm-border hover:border-epm-accent/50'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">Consultar pagos</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  topic === 'pagos' ? 'text-white/85' : 'text-epm-muted'
                }`}
              >
                Cuotas, enlaces de pago o envío de comprobantes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTopic('plataforma')}
            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              topic === 'plataforma'
                ? 'bg-epm-accent text-white border-epm-accent'
                : 'bg-epm-canvas text-epm-ink border-epm-border hover:border-epm-accent/50'
            }`}
          >
            <Wrench className="w-4 h-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">Reportar problema con la plataforma</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  topic === 'plataforma' ? 'text-white/85' : 'text-epm-muted'
                }`}
              >
                Acceso a clases, videos, archivos o evaluaciones
              </p>
            </div>
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-epm-ink mb-1">
            Describe brevemente tu consulta o problema (opcional)
          </label>
          <textarea
            rows={3}
            maxLength={600}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={
              topic === 'pagos'
                ? 'Ej. Deseo confirmar el enlace de pago o enviar mi comprobante...'
                : 'Ej. No puedo reproducir el video de la Semana 1 o tengo problemas al enviar mi evaluación...'
            }
            className="w-full px-3.5 py-2.5 text-sm bg-epm-canvas border border-epm-border rounded-lg"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-epm-muted">
            Tu mensaje se enviará directamente al WhatsApp <strong className="text-epm-ink tabular-nums">{SUPPORT_WHATSAPP_DISPLAY}</strong>.
          </p>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Enviar mensaje por WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
};
