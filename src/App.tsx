/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, KeyRound, Lock, LogOut, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AppProvider, useApp } from './context/AppContext';
import { CourierDispatchView } from './views/CourierDispatchView';
import { CustomerPortal } from './views/CustomerPortal';
import { AuthView, LandingView, StoreRegistrationView } from './views/LandingAndAuth';
import { LiveTrackingView } from './views/LiveTrackingView';
import { MerchantPanel } from './views/MerchantPanel';
import { StorefrontView } from './views/StorefrontView';
import { SuperAdminPanel } from './views/SuperAdminPanel';

const FirstLoginPasswordModal: React.FC = () => {
  const { user, userProfile, completeFirstLoginPasswordChange, logout, notify } = useApp();
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || !userProfile?.mustChangePassword) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      notify('error', 'A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPass !== confirmPass) {
      notify('error', 'As senhas digitadas não coincidem.');
      return;
    }
    setBusy(true);
    try {
      await completeFirstLoginPasswordChange(newPass, currentPass || undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Primeiro Acesso — Defina sua Senha
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Sua conta foi criada com uma senha provisória pelo administrador. Por segurança, escolha sua nova senha definitiva antes de operar a loja.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Senha provisória atual (opcional se acabou de entrar)
            </label>
            <input
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              placeholder="Digite se solicitado"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nova senha definitiva *</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Confirmar nova senha *</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="Repita a nova senha"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {busy ? 'Atualizando senha...' : 'Salvar Nova Senha e Acessar Loja'}
          </button>
        </form>

        <button
          type="button"
          onClick={logout}
          className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" /> Entrar com outra conta
        </button>
      </div>
    </div>
  );
};

const AppRouter: React.FC = () => {
  const { routePath, toasts, dismissToast } = useApp();
  const cleanPath = routePath.split('?')[0].replace(/\/+$/, '') || '/';

  let screen: React.ReactNode = <LandingView />;

  if (cleanPath === '/entrar') {
    screen = <AuthView />;
  } else if (cleanPath === '/cadastrar-loja') {
    screen = <StoreRegistrationView />;
  } else if (cleanPath === '/painel') {
    screen = <MerchantPanel />;
  } else if (cleanPath === '/admin') {
    screen = <SuperAdminPanel />;
  } else if (cleanPath === '/cliente') {
    screen = <CustomerPortal />;
  } else if (cleanPath.startsWith('/loja/')) {
    const slug = cleanPath.replace('/loja/', '').split('/')[0];
    screen = <StorefrontView slug={slug} />;
  } else if (cleanPath.startsWith('/acompanhar/')) {
    const token = cleanPath.replace('/acompanhar/', '').split('/')[0];
    screen = <LiveTrackingView trackingToken={token} />;
  } else if (cleanPath.startsWith('/comanda/')) {
    const token = cleanPath.replace('/comanda/', '').split('/')[0];
    screen = <CourierDispatchView dispatchToken={token} />;
  }

  return (
    <>
      <OfflineIndicator />
      {screen}
      <FirstLoginPasswordModal />

      {/* Notificações Toast */}
      {toasts.length > 0 && (
        <div className="fixed bottom-16 lg:bottom-5 right-4 z-50 space-y-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto p-3.5 rounded-xl border shadow-lg text-xs flex items-start justify-between gap-2.5 ${
                t.type === 'success'
                  ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
                  : t.type === 'error'
                    ? 'bg-red-950 text-red-50 border-red-800'
                    : 'bg-slate-900 text-slate-50 border-slate-700'
              }`}
            >
              <div className="flex items-start gap-2">
                {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />}
                <span>{t.message}</span>
              </div>
              <button onClick={() => dismissToast(t.id)} className="opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
