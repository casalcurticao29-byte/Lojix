import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, MapPin, Package, ShieldAlert, Trash2 } from 'lucide-react';
import { PlatformFooter, SupportWhatsAppButton } from '../components/PlatformBrandUI';
import { useApp } from '../context/AppContext';
import { fetchCustomerOrders, syncUserAccount } from '../services/firestoreService';
import { UserOrderSummary } from '../types';
import { formatBRL, formatDateTimeBR } from '../utils/format';

export const CustomerPortal: React.FC = () => {
  const { user, userPrivateInfo, signInGoogle, navigate, notify, refreshUserAndStores } = useApp();
  const [orders, setOrders] = useState<UserOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState(userPrivateInfo?.phone || '');
  const [city, setCity] = useState(userPrivateInfo?.city || '');
  const [street, setStreet] = useState(userPrivateInfo?.street || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setPhone(userPrivateInfo?.phone || '');
    setCity(userPrivateInfo?.city || '');
    setStreet(userPrivateInfo?.street || '');

    fetchCustomerOrders(user.uid)
      .then(setOrders)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [user, userPrivateInfo]);

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
          <h1 className="text-xl font-bold">Área do Cliente</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Acesse seus pedidos, links de rastreamento em tempo real e dados pessoais (LGPD).
          </p>
          <button
            onClick={() => signInGoogle('customer')}
            className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
          >
            Entrar com Google
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncUserAccount(user.uid, user.displayName || 'Cliente', user.email || '', 'customer', user.photoURL || undefined, {
      phone,
      city,
      street,
      lgpdAcceptedAt: new Date().toISOString(),
    });
    await refreshUserAndStores();
    notify('success', 'Dados salvos com segurança.');
  };

  const handleExportLGPD = () => {
    const payload = {
      uid: user.uid,
      nome: user.displayName,
      email: user.email,
      dadosPrivados: userPrivateInfo,
      historicoPedidos: orders,
      exportadoEm: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meus-dados-lojix-${user.uid.slice(0, 6)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Arquivo de portabilidade LGPD baixado.');
  };

  const handleRequestDeletion = async () => {
    await syncUserAccount(user.uid, user.displayName || 'Cliente', user.email || '', 'customer', undefined, {
      deletionRequestedAt: new Date().toISOString(),
    });
    setConfirmDelete(false);
    notify('info', 'Solicitação de exclusão de conta registrada conforme LGPD.');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold">Minha Conta & Compras</h1>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SupportWhatsAppButton variant="header" />
            <button
              onClick={() => navigate('/cadastrar-loja')}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Abrir minha loja
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Package className="w-4 h-4 text-emerald-600" />
              Histórico de Pedidos
            </h2>
            {loading ? (
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
                Carregando pedidos...
              </div>
            ) : orders.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <p className="text-sm text-slate-500">Você ainda não realizou pedidos na plataforma.</p>
                <button
                  onClick={() => navigate('/')}
                  className="mt-4 px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold"
                >
                  Explorar lojas
                </button>
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {ord.storeName} · {formatDateTimeBR(ord.createdAt)}
                    </p>
                    <p className="text-base font-bold mt-0.5">
                      Pedido #{ord.orderNumber} — <span className="tabular-nums">{formatBRL(ord.total)}</span>
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
                      Status: {ord.status}
                    </p>
                  </div>
                  <button
                    onClick={() => navigate(`/acompanhar/${ord.trackingToken}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    ACOMPANHE O PEDIDO
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleSaveProfile}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h2 className="text-base font-bold">Meus Dados de Entrega</h2>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Telefone / WhatsApp"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Cidade"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="Endereço padrão"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold"
              >
                Salvar Dados
              </button>
            </form>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-emerald-600" />
                Privacidade e LGPD
              </h2>
              <button
                onClick={handleExportLGPD}
                className="w-full py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Exportar meus dados (JSON)
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                className="w-full py-2.5 px-3 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" /> Solicitar exclusão da conta
              </button>
              {confirmDelete && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs space-y-2">
                  <p>Confirmar solicitação formal de exclusão conforme LGPD?</p>
                  <div className="flex gap-2">
                    <button onClick={handleRequestDeletion} className="px-3 py-1.5 rounded bg-red-600 text-white font-semibold">
                      Confirmar
                    </button>
                    <button onClick={() => setConfirmDelete(false)} className="px-3 py-1.5 rounded border">
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <PlatformFooter compact />
      </div>
    </div>
  );
};
