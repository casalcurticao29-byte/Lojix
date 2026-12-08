import React from 'react';
import { Headphones, MessageCircle, ShieldCheck } from 'lucide-react';
import { ADMIN_SUPPORT_WHATSAPP } from '../constants/commerce';
import { useApp } from '../context/AppContext';
import { buildWhatsAppUrl } from '../utils/format';

interface SupportWhatsAppButtonProps {
  variant?: 'header' | 'sidebar' | 'floating' | 'footer';
  contextMessage?: string;
  className?: string;
}

export const SupportWhatsAppButton: React.FC<SupportWhatsAppButtonProps> = ({
  variant = 'header',
  contextMessage,
  className = '',
}) => {
  const { platformSettings } = useApp();
  const phone = platformSettings.supportWhatsapp?.trim() || ADMIN_SUPPORT_WHATSAPP;
  const appName = platformSettings.platformName || 'LOJIX';
  const message =
    contextMessage ||
    `Olá! Preciso de suporte no aplicativo ${appName}.`;
  const href = buildWhatsAppUrl(phone, message);

  if (variant === 'floating') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com suporte no WhatsApp"
        className={`fixed bottom-5 right-4 z-40 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-extrabold tracking-wide shadow-lg border border-emerald-500/40 transition print:hidden whitespace-nowrap ${className}`}
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span>SUPORTE</span>
      </a>
    );
  }

  if (variant === 'sidebar') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2 transition whitespace-nowrap ${className}`}
      >
        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
        <span>SUPORTE WHATSAPP</span>
      </a>
    );
  }

  if (variant === 'footer') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold tracking-wide transition whitespace-nowrap shrink-0 ${className}`}
      >
        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
        <span>SUPORTE</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Suporte direto via WhatsApp do Administrador"
      className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold tracking-wide transition whitespace-nowrap shrink-0 ${className}`}
    >
      <Headphones className="w-3.5 h-3.5 shrink-0" />
      <span>SUPORTE</span>
    </a>
  );
};

interface PlatformFooterProps {
  onOpenTerms?: () => void;
  onOpenPrivacy?: () => void;
  compact?: boolean;
  supportContext?: string;
}

export const PlatformFooter: React.FC<PlatformFooterProps> = ({
  onOpenTerms,
  onOpenPrivacy,
  compact = false,
  supportContext,
}) => {
  const { platformSettings } = useApp();

  return (
    <footer
      className={`border-t border-slate-200 dark:border-slate-800 ${
        compact ? 'py-5 mt-8' : 'py-8 mt-8'
      } print:hidden`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-col sm:flex-row items-center gap-2 text-center sm:text-left">
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {platformSettings.platformName || 'LOJIX'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{platformSettings.slogan}</span>
          </div>
          <span className="hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Desenvolvedor: Fabricio Nogueira · APP Licenciado</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          {onOpenTerms && (
            <button onClick={onOpenTerms} className="hover:underline">
              Termos de Uso
            </button>
          )}
          {onOpenPrivacy && (
            <button onClick={onOpenPrivacy} className="hover:underline">
              Privacidade (LGPD)
            </button>
          )}
          {platformSettings.supportEmail && (
            <span className="hidden sm:inline">{platformSettings.supportEmail}</span>
          )}
          <SupportWhatsAppButton variant="footer" contextMessage={supportContext} />
        </div>
      </div>
    </footer>
  );
};
