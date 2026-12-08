import React, { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Printer,
  Store as StoreIcon,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import { updateOrderStatusAndTracking } from '../services/firestoreService';
import { CourierDispatch, Order, OrderStatus, PaymentMethod, Store } from '../types';
import { buildWhatsAppUrl, formatBRL, formatDateTimeBR } from '../utils/format';

const PAYMENT_INSTRUCTIONS: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro na entrega',
  pix: 'Pix (conferir comprovante ou QR da loja)',
  debito: 'Cartão de Débito (LEVAR MAQUININHA)',
  credito: 'Cartão de Crédito (LEVAR MAQUININHA)',
  transferencia: 'Transferência bancária',
  outros: 'Outro meio combinado',
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  received: 'Recebido',
  accepted: 'Aceito',
  preparing: 'Em preparo',
  ready: 'Pronto na loja',
  collected: 'Pedido Coletado',
  on_the_way: 'A caminho do cliente',
  delivered: 'Entrega concluída',
  rejected: 'Recusado',
  cancelled: 'Cancelado',
};

export const CourierDispatchView: React.FC<{ dispatchToken: string }> = ({ dispatchToken }) => {
  const { user, memberships, navigate, notify } = useApp();
  const [dispatch, setDispatch] = useState<CourierDispatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!dispatchToken || dispatchToken.length < 12) {
      setError('Link da comanda virtual inválido.');
      setLoading(false);
      return;
    }

    const ref = doc(db, 'courier_dispatches', dispatchToken);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setError('Comanda virtual não encontrada ou expirada.');
          setDispatch(null);
        } else {
          setDispatch({
            dispatchToken: snap.id,
            ...(snap.data() as Omit<CourierDispatch, 'dispatchToken'>),
          });
          setError('');
        }
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Erro ao carregar comanda do entregador.');
        setLoading(false);
      }
    );

    return unsub;
  }, [dispatchToken]);

  const canOperateOrder =
    !!user &&
    !!dispatch &&
    memberships.some((m) => m.storeId === dispatch.storeId && m.active);

  const handleCourierAction = async (nextStatus: 'on_the_way' | 'delivered') => {
    if (!dispatch || !canOperateOrder) return;
    setUpdating(true);
    try {
      const [storeSnap, orderSnap] = await Promise.all([
        getDoc(doc(db, 'stores', dispatch.storeId)),
        getDoc(doc(db, 'stores', dispatch.storeId, 'orders', dispatch.orderId)),
      ]);
      if (!storeSnap.exists() || !orderSnap.exists()) {
        throw new Error('Pedido não encontrado na loja.');
      }
      const store = storeSnap.data() as Store;
      const order = { id: orderSnap.id, ...(orderSnap.data() as Omit<Order, 'id'>) };

      await updateOrderStatusAndTracking({
        store,
        order,
        status: nextStatus,
      });
      notify(
        'success',
        nextStatus === 'on_the_way'
          ? `Pedido #${dispatch.orderNumber} marcado como A CAMINHO!`
          : `Entrega do pedido #${dispatch.orderNumber} concluída!`
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao atualizar status da entrega.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 dark:text-slate-300">Carregando comanda do entregador...</div>
      </div>
    );
  }

  if (error || !dispatch) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
          <Package className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="mt-3 text-lg font-bold">Comanda indisponível</h1>
          <p className="mt-1 text-sm text-slate-500">{error}</p>
          <button
            onClick={() => navigate('/')}
            className="mt-5 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
          >
            Voltar ao início
          </button>
        </div>
      </div>
    );
  }

  const destinationQuery = [dispatch.deliveryAddress, dispatch.deliveryNeighborhood, dispatch.deliveryCity]
    .filter(Boolean)
    .join(', ');
  const mapsUrl = destinationQuery
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationQuery)}`
    : dispatch.customerLat && dispatch.customerLng
      ? `https://www.google.com/maps/dir/?api=1&destination=${dispatch.customerLat},${dispatch.customerLng}`
      : '';

  const changeDue =
    dispatch.paymentMethod === 'dinheiro' && dispatch.changeFor && dispatch.changeFor > dispatch.total
      ? dispatch.changeFor - dispatch.total
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-5 px-4 print:bg-white print:py-0 print:px-0">
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Barra de ações (não sai na impressão) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              COMANDA VIRTUAL DO ENTREGADOR
            </p>
            <h1 className="text-lg font-extrabold">
              Pedido #{dispatch.orderNumber} · {STATUS_LABEL[dispatch.status]}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Imprimir Comanda
            </button>
            <button
              type="button"
              onClick={() => navigate(`/acompanhar/${dispatch.trackingToken}`)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              Rastreio cliente <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Comanda formatada (virtual + layout térmico/A4 para impressão) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 print:border-0 print:rounded-none print:shadow-none print:text-black print:bg-white">
          <div className="border-b border-dashed border-slate-300 dark:border-slate-700 pb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 print:text-black flex items-center gap-1.5">
                <StoreIcon className="w-3.5 h-3.5" /> {dispatch.storeName}
              </p>
              <h2 className="text-2xl font-extrabold font-mono mt-1">
                COMANDA #{dispatch.orderNumber}
              </h2>
              {dispatch.storeAddress && (
                <p className="text-xs text-slate-500 print:text-black mt-0.5">
                  Retirada: {dispatch.storeAddress}
                </p>
              )}
            </div>
            <div className="text-left sm:text-right text-xs font-mono">
              <p className="font-bold text-emerald-700 dark:text-emerald-400 print:text-black">
                {STATUS_LABEL[dispatch.status].toUpperCase()}
              </p>
              <p className="text-slate-500 print:text-black">
                Coletado em: {formatDateTimeBR(dispatch.collectedAt || dispatch.updatedAt)}
              </p>
              <p className="font-semibold mt-0.5">
                Entregador: {dispatch.courierName || 'Entregador da loja'}
              </p>
            </div>
          </div>

          {/* Dados do Cliente e Destino */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 print:bg-white print:border-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500 print:text-black">Destinatário</p>
                <p className="text-base font-extrabold">{dispatch.customerName}</p>
                {dispatch.customerPhone && (
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300 print:text-black">
                    Tel/Whats: {dispatch.customerPhone}
                  </p>
                )}
              </div>
              {dispatch.customerPhone && (
                <div className="no-print flex flex-wrap gap-2">
                  <a
                    href={`tel:${dispatch.customerPhone.replace(/\D/g, '')}`}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" /> Ligar
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      dispatch.customerPhone,
                      `Olá, ${dispatch.customerName}! Sou o entregador da loja *${dispatch.storeName}* com seu pedido #${dispatch.orderNumber}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Cliente
                  </a>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 print:text-black" />
                <div className="text-sm">
                  <p className="font-bold">
                    {dispatch.deliveryAddress || 'Endereço não informado'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 print:text-black">
                    {[dispatch.deliveryNeighborhood, dispatch.deliveryCity].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-print px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5" /> Abrir Rota no Mapa
                </a>
              )}
            </div>
          </div>

          {/* Itens da Comanda */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 print:text-black">
              Itens Conferidos na Coleta
            </h3>
            <div className="border-y border-dashed border-slate-300 dark:border-slate-700 py-3 space-y-2 font-mono text-xs">
              {dispatch.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold">
                      {item.quantity}x {item.name}
                    </p>
                    {item.variantLabel && (
                      <p className="text-[11px] text-slate-500 print:text-black">
                        Variação: {item.variantLabel}
                      </p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 print:text-black">
                        Obs item: {item.notes}
                      </p>
                    )}
                  </div>
                  <span className="tabular-nums font-semibold">
                    {formatBRL(item.quantity * item.unitPrice)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {dispatch.notes && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs print:bg-white print:border-slate-400">
              <span className="font-bold">Observação do cliente:</span> {dispatch.notes}
            </div>
          )}

          {/* Cobrança / Pagamento na Entrega */}
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 space-y-2 print:bg-white print:border-slate-400">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300 print:text-black">
              <Wallet className="w-4 h-4" /> Acerto e Pagamento na Entrega
            </div>
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between">
                <span>Subtotal itens</span>
                <span className="tabular-nums">{formatBRL(dispatch.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Taxa de entrega</span>
                <span className="tabular-nums">{formatBRL(dispatch.deliveryFee)}</span>
              </div>
              {dispatch.discount > 0 && (
                <div className="flex justify-between">
                  <span>Desconto</span>
                  <span className="tabular-nums">-{formatBRL(dispatch.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold pt-2 border-t border-emerald-200 dark:border-emerald-800 print:border-slate-400">
                <span>TOTAL A RECEBER</span>
                <span className="tabular-nums">{formatBRL(dispatch.total)}</span>
              </div>
            </div>
            <div className="pt-1 text-xs space-y-0.5">
              <p className="font-bold">
                Forma de pagamento: {PAYMENT_INSTRUCTIONS[dispatch.paymentMethod] || dispatch.paymentMethod}
              </p>
              {dispatch.paymentMethod === 'dinheiro' && dispatch.changeFor && (
                <p className="font-semibold text-amber-800 dark:text-amber-300 print:text-black">
                  Troco para {formatBRL(dispatch.changeFor)}
                  {changeDue > 0 ? ` — Levar ${formatBRL(changeDue)} de troco` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="text-[11px] font-mono text-center text-slate-500 print:text-black pt-2 border-t border-dashed border-slate-300 dark:border-slate-700">
            LOJIX · Comanda de Entrega #{dispatch.orderNumber} · Código {dispatch.dispatchToken.slice(0, 8)}
          </div>
        </div>

        {/* Ações rápidas quando o entregador está autenticado no sistema */}
        {canOperateOrder && dispatch.status !== 'delivered' && dispatch.status !== 'cancelled' && dispatch.status !== 'rejected' && (
          <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Você está conectado como membro desta loja. Atualize o status em tempo real:
            </p>
            <div className="flex flex-wrap gap-2">
              {dispatch.status === 'collected' && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleCourierAction('on_the_way')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Truck className="w-4 h-4" /> Sair para Entrega (A CAMINHO)
                </button>
              )}
              {(dispatch.status === 'collected' || dispatch.status === 'on_the_way') && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleCourierAction('delivered')}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" /> Confirmar Entrega
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
