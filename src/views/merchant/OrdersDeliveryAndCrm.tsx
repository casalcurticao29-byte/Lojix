import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Plus,
  Printer,
  Send,
  Ticket,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { ROLE_DEFAULT_PERMISSIONS } from '../../constants/commerce';
import { useApp } from '../../context/AppContext';
import {
  buildCourierDispatchWhatsAppText,
  deleteGenericStoreDoc,
  provisionStoreMemberAccount,
  saveGenericStoreDoc,
  saveStoreMember,
  updateOrderStatusAndTracking,
} from '../../services/firestoreService';
import { Coupon, Customer, Order, OrderStatus, Store, StoreMember } from '../../types';
import { buildWhatsAppUrl, formatBRL, formatDateTimeBR, generateId } from '../../utils/format';

const STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Recebido',
  accepted: 'Aceito',
  preparing: 'Em preparo',
  ready: 'Pronto',
  collected: 'Pedido coletado',
  on_the_way: 'A caminho',
  delivered: 'Entregue',
  rejected: 'Recusado',
  cancelled: 'Cancelado',
};

export const OrdersTab: React.FC<{
  store: Store;
  orders: Order[];
  couriers: StoreMember[];
  onReload: () => Promise<void>;
}> = ({ store, orders, couriers, onReload }) => {
  const { notify, navigate } = useApp();
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [selectedCourierByOrder, setSelectedCourierByOrder] = useState<Record<string, string>>({});
  const [rejectOrder, setRejectOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [comandaModal, setComandaModal] = useState<{
    order: Order;
    dispatchToken: string;
    courierName: string;
    courierPhone: string;
  } | null>(null);
  const [justDispatchedOrderId, setJustDispatchedOrderId] = useState<string | null>(null);

  const filtered = orders.filter((o) => filter === 'all' || o.status === filter);

  const buildOnTheWayWhatsApp = (o: Order) => {
    const trackingUrl = `${window.location.origin}/acompanhar/${o.trackingToken}`;
    const msg = `Olá, ${o.customerName}! Seu pedido #${o.orderNumber} da loja *${store.fantasyName}* já está *A CAMINHO*.\n\nACOMPANHE O PEDIDO em tempo real pelo link:\n${trackingUrl}`;
    return buildWhatsAppUrl(o.customerPhone, msg);
  };

  const buildCourierWhatsApp = (o: Order, dispatchToken: string, courierName?: string, courierPhone?: string) => {
    const dispatchUrl = `${window.location.origin}/comanda/${dispatchToken}`;
    const msg = buildCourierDispatchWhatsAppText(
      {
        storeName: store.fantasyName,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        deliveryAddress: o.deliveryAddress,
        deliveryNeighborhood: o.deliveryNeighborhood || store.neighborhood,
        deliveryCity: o.deliveryCity || store.city,
        courierName: courierName || o.courierName,
        items: o.items,
        deliveryFee: o.deliveryFee,
        total: o.total,
        paymentMethod: o.paymentMethod,
        changeFor: o.changeFor,
        notes: o.notes,
      },
      dispatchUrl
    );
    return buildWhatsAppUrl(courierPhone, msg);
  };

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus, reason?: string) => {
    try {
      const chosenCourierId = selectedCourierByOrder[order.id];
      const chosenCourier =
        couriers.find((c) => c.uid === chosenCourierId) ||
        couriers.find((c) => c.uid === order.courierId) ||
        couriers.find((c) => c.isAvailable !== false) ||
        couriers[0];

      const needsCourier = nextStatus === 'collected' || nextStatus === 'on_the_way';
      const resolvedCourier = needsCourier
        ? chosenCourier
          ? { id: chosenCourier.uid, name: chosenCourier.name, phone: chosenCourier.phone }
          : order.courierName
            ? { id: order.courierId || store.ownerId, name: order.courierName, phone: order.courierPhone }
            : { id: store.ownerId, name: 'Entregador da Loja', phone: store.whatsapp }
        : undefined;

      const res = await updateOrderStatusAndTracking({
        store,
        order,
        status: nextStatus,
        rejectReason: reason,
        courier: resolvedCourier,
      });

      if (nextStatus === 'on_the_way') {
        setJustDispatchedOrderId(order.id);
      }
      if (nextStatus === 'collected' && res.dispatchToken) {
        setComandaModal({
          order: {
            ...order,
            status: 'collected',
            dispatchToken: res.dispatchToken,
            collectedAt: res.collectedAt,
            courierId: resolvedCourier?.id,
            courierName: resolvedCourier?.name,
            courierPhone: resolvedCourier?.phone,
          },
          dispatchToken: res.dispatchToken,
          courierName: resolvedCourier?.name || 'Entregador da Loja',
          courierPhone: resolvedCourier?.phone || '',
        });
      }

      await onReload();
      notify(
        'success',
        nextStatus === 'collected'
          ? `Pedido #${order.orderNumber} coletado! Comanda virtual e impressa gerada para o entregador.`
          : `Pedido #${order.orderNumber} atualizado para: ${STATUS_LABELS[nextStatus]}`
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao atualizar pedido.');
    }
  };

  const openExistingComandaModal = (o: Order) => {
    if (!o.dispatchToken) {
      setPrintOrder(o);
      return;
    }
    setComandaModal({
      order: o,
      dispatchToken: o.dispatchToken,
      courierName: o.courierName || 'Entregador da Loja',
      courierPhone: o.courierPhone || '',
    });
  };

  const handlePrintComanda = () => {
    document.body.classList.add('printing-portal');
    const cleanup = () => {
      document.body.classList.remove('printing-portal');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { k: 'all', l: `Todos (${orders.length})` },
            { k: 'received', l: 'Recebidos' },
            { k: 'accepted', l: 'Aceitos' },
            { k: 'preparing', l: 'Em preparo' },
            { k: 'ready', l: 'Prontos' },
            { k: 'collected', l: 'Coletados' },
            { k: 'on_the_way', l: 'A caminho' },
            { k: 'delivered', l: 'Entregues' },
          ] as { k: 'all' | OrderStatus; l: string }[]
        ).map((t) => (
          <button
            key={t.k}
            onClick={() => setFilter(t.k)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              filter === t.k
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
          Nenhum pedido encontrado nesta etapa.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((o) => {
            const trackingUrl = `${window.location.origin}/acompanhar/${o.trackingToken}`;
            const waUrl = buildOnTheWayWhatsApp(o);
            const dispatchUrl = o.dispatchToken ? `${window.location.origin}/comanda/${o.dispatchToken}` : '';
            const courierWaUrl = o.dispatchToken
              ? buildCourierWhatsApp(o, o.dispatchToken, o.courierName, o.courierPhone)
              : '';
            const isDispatchedNow =
              justDispatchedOrderId === o.id || o.status === 'on_the_way' || o.status === 'collected';

            return (
              <div
                key={o.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold">
                      Pedido #{o.orderNumber} · {o.customerName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateTimeBR(o.createdAt)} · {o.deliveryType === 'delivery' ? 'Entrega' : 'Retirada'} ·{' '}
                      {o.customerPhone || 'Sem telefone'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {STATUS_LABELS[o.status]}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 text-xs space-y-1">
                  {o.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {it.quantity}x {it.name}
                      </span>
                      <span className="tabular-nums font-semibold">{formatBRL(it.quantity * it.unitPrice)}</span>
                    </div>
                  ))}
                  <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex justify-between font-extrabold">
                    <span>Total ({o.paymentMethod})</span>
                    <span className="tabular-nums">{formatBRL(o.total)}</span>
                  </div>
                </div>

                {o.deliveryType === 'delivery' && o.deliveryAddress && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      {o.deliveryAddress}
                      {o.deliveryNeighborhood ? ` — ${o.deliveryNeighborhood}` : ''}
                    </span>
                  </p>
                )}

                {o.notes && <p className="text-xs text-amber-700 dark:text-amber-400">Obs: {o.notes}</p>}

                {/* Comanda Virtual + Impressa + WhatsApp para o Entregador (gerada no PEDIDO COLETADO) */}
                {o.deliveryType === 'delivery' && o.dispatchToken && (o.status === 'collected' || o.status === 'on_the_way') && (
                  <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300 inline-flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" /> Comanda do Entregador · {o.courierName || 'Entregador'}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/comanda/${o.dispatchToken}`)}
                        className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
                      >
                        Abrir Virtual <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        value={dispatchUrl}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[11px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(dispatchUrl);
                          notify('success', 'Link da Comanda Virtual copiado!');
                        }}
                        className="p-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900"
                        title="Copiar link da comanda"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <a
                        href={courierWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Enviar Whats Entregador
                      </a>
                      <button
                        type="button"
                        onClick={() => openExistingComandaModal(o)}
                        className="py-2 px-3 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" /> Comanda Impressa
                      </button>
                    </div>
                  </div>
                )}

                {/* Link ACOMPANHE O PEDIDO automático + envio WhatsApp no comando A CAMINHO */}
                {(isDispatchedNow || o.status === 'ready') && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        Link ACOMPANHE O PEDIDO (cliente)
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/acompanhar/${o.trackingToken}`)}
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                      >
                        Abrir <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        value={trackingUrl}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(trackingUrl);
                          notify('success', 'Link ACOMPANHE O PEDIDO copiado!');
                        }}
                        className="p-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900"
                        title="Copiar link"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {o.status === 'on_the_way' && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4" /> Enviar A CAMINHO + ACOMPANHE O PEDIDO no WhatsApp
                      </a>
                    )}
                  </div>
                )}

                {/* Controles de status */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 items-center justify-between">
                  <button
                    type="button"
                    onClick={() => (o.dispatchToken ? openExistingComandaModal(o) : setPrintOrder(o))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Comanda
                  </button>

                  <div className="flex flex-wrap gap-2 items-center">
                    {o.status === 'received' && (
                      <>
                        <button
                          onClick={() => {
                            setRejectOrder(o);
                            setRejectReason('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold"
                        >
                          Recusar
                        </button>
                        <button
                          onClick={() => handleStatusChange(o, 'accepted')}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                        >
                          Aceitar Pedido
                        </button>
                      </>
                    )}
                    {o.status === 'accepted' && (
                      <button
                        onClick={() => handleStatusChange(o, 'preparing')}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Iniciar Preparo
                      </button>
                    )}
                    {o.status === 'preparing' && (
                      <button
                        onClick={() => handleStatusChange(o, 'ready')}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Marcar Pronto
                      </button>
                    )}
                    {o.status === 'ready' && o.deliveryType === 'delivery' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {couriers.length > 0 && (
                          <select
                            value={selectedCourierByOrder[o.id] || ''}
                            onChange={(e) =>
                              setSelectedCourierByOrder({ ...selectedCourierByOrder, [o.id]: e.target.value })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                          >
                            <option value="">Selecionar entregador</option>
                            {couriers.map((c) => (
                              <option key={c.uid} value={c.uid}>
                                {c.name} {c.phone ? `(${c.phone})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          onClick={() => handleStatusChange(o, 'collected')}
                          className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <PackageCheck className="w-3.5 h-3.5" /> PEDIDO COLETADO
                        </button>
                        <button
                          onClick={() => handleStatusChange(o, 'on_the_way')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Truck className="w-3.5 h-3.5" /> A CAMINHO
                        </button>
                      </div>
                    )}
                    {o.status === 'collected' && o.deliveryType === 'delivery' && (
                      <button
                        onClick={() => handleStatusChange(o, 'on_the_way')}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Truck className="w-3.5 h-3.5" /> A CAMINHO
                      </button>
                    )}
                    {(o.status === 'on_the_way' || o.status === 'collected' || (o.status === 'ready' && o.deliveryType === 'pickup')) && (
                      <button
                        onClick={() => handleStatusChange(o, 'delivered')}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Concluir Entrega
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {rejectOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await handleStatusChange(rejectOrder, 'rejected', rejectReason || 'Indisponibilidade no momento');
              setRejectOrder(null);
            }}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Recusar Pedido #{rejectOrder.orderNumber}</h3>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Informe o motivo ao cliente..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold">
                Confirmar Recusa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Comanda Virtual & Impressa gerada no comando PEDIDO COLETADO */}
      {comandaModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 print:border-0 print:rounded-none print:shadow-none print:max-w-none print:text-black">
            <div className="flex justify-between items-center no-print">
              <div>
                <p className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-400">
                  PEDIDO COLETADO · COMANDA GERADA
                </p>
                <h3 className="text-base font-extrabold">
                  Comanda Virtual e Impressa — #{comandaModal.order.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComandaModal(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bloco imprimível da Comanda de Entrega */}
            <div className="font-mono text-xs space-y-2.5 border border-dashed border-slate-300 dark:border-slate-700 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 print:bg-white print:border-black print:text-black">
              <div className="flex justify-between items-start border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                <div>
                  <p className="font-extrabold text-sm">{store.fantasyName}</p>
                  <p className="font-bold">COMANDA DE ENTREGA #{comandaModal.order.orderNumber}</p>
                </div>
                <div className="text-right text-[11px]">
                  <p>{formatDateTimeBR(comandaModal.order.collectedAt || new Date().toISOString())}</p>
                  <p className="font-bold">Entregador: {comandaModal.courierName}</p>
                </div>
              </div>

              <div className="space-y-0.5">
                <p className="font-bold">CLIENTE: {comandaModal.order.customerName}</p>
                {comandaModal.order.customerPhone && <p>TEL/WHATS: {comandaModal.order.customerPhone}</p>}
                <p>
                  ENDEREÇO: {comandaModal.order.deliveryAddress || 'Não informado'}
                  {comandaModal.order.deliveryNeighborhood ? ` — ${comandaModal.order.deliveryNeighborhood}` : ''}
                  {comandaModal.order.deliveryCity ? ` (${comandaModal.order.deliveryCity})` : ''}
                </p>
              </div>

              <div className="border-y border-dashed border-slate-300 dark:border-slate-700 py-2 space-y-1">
                {comandaModal.order.items.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {it.quantity}x {it.name}
                    </span>
                    <span className="tabular-nums">{formatBRL(it.quantity * it.unitPrice)}</span>
                  </div>
                ))}
              </div>

              {comandaModal.order.notes && <p className="font-semibold">OBS: {comandaModal.order.notes}</p>}

              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span>Taxa de entrega:</span>
                  <span className="tabular-nums">{formatBRL(comandaModal.order.deliveryFee)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm">
                  <span>TOTAL A RECEBER:</span>
                  <span className="tabular-nums">{formatBRL(comandaModal.order.total)}</span>
                </div>
                <p>
                  PAGAMENTO: {comandaModal.order.paymentMethod.toUpperCase()}
                  {comandaModal.order.paymentMethod === 'dinheiro' && comandaModal.order.changeFor
                    ? ` (Troco p/ ${formatBRL(comandaModal.order.changeFor)})`
                    : ''}
                </p>
              </div>

              <p className="text-[10px] pt-1 border-t border-dashed border-slate-300 dark:border-slate-700 break-all">
                Comanda Virtual: {`${window.location.origin}/comanda/${comandaModal.dispatchToken}`}
              </p>
            </div>

            {/* Envio via WhatsApp para o entregador cadastrado + Link Comanda Virtual */}
            <div className="no-print space-y-3 p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-900 dark:text-sky-200">
                  Enviar ao Entregador via WhatsApp
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const url = `/comanda/${comandaModal.dispatchToken}`;
                    setComandaModal(null);
                    navigate(url);
                  }}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 inline-flex items-center gap-1 hover:underline"
                >
                  Abrir Comanda Virtual <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Entregador</label>
                  <select
                    value={couriers.find((c) => c.name === comandaModal.courierName)?.uid || ''}
                    onChange={(e) => {
                      const found = couriers.find((c) => c.uid === e.target.value);
                      if (found) {
                        setComandaModal({
                          ...comandaModal,
                          courierName: found.name,
                          courierPhone: found.phone || '',
                        });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">{comandaModal.courierName}</option>
                    {couriers.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">WhatsApp do Entregador</label>
                  <input
                    value={comandaModal.courierPhone}
                    onChange={(e) => setComandaModal({ ...comandaModal, courierPhone: e.target.value })}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={`${window.location.origin}/comanda/${comandaModal.dispatchToken}`}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[11px] font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `${window.location.origin}/comanda/${comandaModal.dispatchToken}`
                    );
                    notify('success', 'Link da Comanda Virtual copiado!');
                  }}
                  className="px-3 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <a
                  href={buildCourierWhatsApp(
                    comandaModal.order,
                    comandaModal.dispatchToken,
                    comandaModal.courierName,
                    comandaModal.courierPhone
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" /> Enviar WhatsApp Entregador
                </a>
                <button
                  type="button"
                  onClick={handlePrintComanda}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4" /> Imprimir Comanda
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {printOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-center no-print">
              <h3 className="text-sm font-bold">Comanda de Preparo</h3>
              <button onClick={() => setPrintOrder(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="font-mono text-xs space-y-2 border border-dashed p-4 rounded-xl">
              <p className="font-bold text-sm">COMANDA #{printOrder.orderNumber}</p>
              <p>Cliente: {printOrder.customerName}</p>
              <p>Tipo: {printOrder.deliveryType === 'delivery' ? 'ENTREGA' : 'RETIRADA'}</p>
              <div className="border-y border-dashed py-2 space-y-1">
                {printOrder.items.map((it, i) => (
                  <p key={i}>
                    {it.quantity}x {it.name}
                  </p>
                ))}
              </div>
              {printOrder.notes && <p>OBS: {printOrder.notes}</p>}
              <p className="font-bold">TOTAL: {formatBRL(printOrder.total)}</p>
            </div>
            <button
              onClick={handlePrintComanda}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold no-print"
            >
              Imprimir Comanda
            </button>
          </div>
        </div>
      )}

      {(comandaModal || printOrder) &&
        createPortal(
          <div className="hidden print:block print-portal-sheet font-mono text-xs space-y-2">
            {comandaModal ? (
              <>
                <div className="border-b border-dashed border-black pb-2">
                  <p className="font-extrabold text-sm">{store.fantasyName}</p>
                  <p className="font-bold">COMANDA DE ENTREGA #{comandaModal.order.orderNumber}</p>
                  <p>{formatDateTimeBR(comandaModal.order.collectedAt || new Date().toISOString())}</p>
                  <p className="font-bold">Entregador: {comandaModal.courierName}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold">CLIENTE: {comandaModal.order.customerName}</p>
                  {comandaModal.order.customerPhone && <p>TEL/WHATS: {comandaModal.order.customerPhone}</p>}
                  <p>
                    ENDERECO: {comandaModal.order.deliveryAddress || 'Nao informado'}
                    {comandaModal.order.deliveryNeighborhood ? ` - ${comandaModal.order.deliveryNeighborhood}` : ''}
                    {comandaModal.order.deliveryCity ? ` (${comandaModal.order.deliveryCity})` : ''}
                  </p>
                </div>
                <div className="border-y border-dashed border-black py-2 space-y-1">
                  {comandaModal.order.items.map((it, i) => (
                    <div key={i} className="flex justify-between">
                      <span>
                        {it.quantity}x {it.name}
                      </span>
                      <span>{formatBRL(it.quantity * it.unitPrice)}</span>
                    </div>
                  ))}
                </div>
                {comandaModal.order.notes && <p className="font-bold">OBS: {comandaModal.order.notes}</p>}
                <div className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Taxa entrega:</span>
                    <span>{formatBRL(comandaModal.order.deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between font-extrabold text-sm">
                    <span>TOTAL A RECEBER:</span>
                    <span>{formatBRL(comandaModal.order.total)}</span>
                  </div>
                  <p>
                    PAGAMENTO: {comandaModal.order.paymentMethod.toUpperCase()}
                    {comandaModal.order.paymentMethod === 'dinheiro' && comandaModal.order.changeFor
                      ? ` (Troco p/ ${formatBRL(comandaModal.order.changeFor)})`
                      : ''}
                  </p>
                </div>
                <p className="text-[10px] pt-2 border-t border-dashed border-black break-all">
                  Comanda Virtual: {`${window.location.origin}/comanda/${comandaModal.dispatchToken}`}
                </p>
              </>
            ) : printOrder ? (
              <>
                <p className="font-extrabold text-sm">{store.fantasyName}</p>
                <p className="font-bold">COMANDA #{printOrder.orderNumber}</p>
                <p>Cliente: {printOrder.customerName}</p>
                <p>Tipo: {printOrder.deliveryType === 'delivery' ? 'ENTREGA' : 'RETIRADA'}</p>
                <div className="border-y border-dashed border-black py-2 space-y-1">
                  {printOrder.items.map((it, i) => (
                    <p key={i}>
                      {it.quantity}x {it.name}
                    </p>
                  ))}
                </div>
                {printOrder.notes && <p>OBS: {printOrder.notes}</p>}
                <p className="font-bold">TOTAL: {formatBRL(printOrder.total)}</p>
              </>
            ) : null}
          </div>,
          document.body
        )}
    </div>
  );
};

export const DeliveryCouriersTab: React.FC<{
  store: Store;
  orders: Order[];
  members: StoreMember[];
  onReload: () => Promise<void>;
}> = ({ store, orders, members, onReload }) => {
  const { notify, navigate } = useApp();
  const [broadcastingOrderId, setBroadcastingOrderId] = useState<string | null>(null);
  const [courierForm, setCourierForm] = useState({ name: '', phone: '', email: '' });
  const [courierBusy, setCourierBusy] = useState(false);
  const [courierAccess, setCourierAccess] = useState<{
    name: string;
    phone: string;
    email: string;
    tempPassword: string;
  } | null>(null);
  const watchRef = useRef<number | null>(null);

  const couriers = members.filter((m) => m.role === 'courier' && m.active);
  const activeDeliveries = orders.filter((o) => o.status === 'collected' || o.status === 'on_the_way');

  useEffect(() => {
    return () => {
      if (watchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchRef.current);
      }
    };
  }, []);

  const stopGps = () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    setBroadcastingOrderId(null);
  };

  const startLiveGps = (order: Order) => {
    if (!navigator.geolocation) {
      notify('error', 'Geolocalização não disponível neste dispositivo.');
      return;
    }
    stopGps();
    setBroadcastingOrderId(order.id);
    notify('info', `Transmissão GPS ao vivo iniciada para o pedido #${order.orderNumber}`);
    watchRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const speedKmh = pos.coords.speed ? Math.max(12, Math.round(pos.coords.speed * 3.6)) : 28;
        await updateOrderStatusAndTracking({
          store,
          order,
          status: 'on_the_way',
          courierLat: pos.coords.latitude,
          courierLng: pos.coords.longitude,
          courierSpeedKmh: speedKmh,
        });
        await onReload();
      },
      (err) => {
        notify('error', `Erro GPS: ${err.message}`);
        stopGps();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  const advanceRouteStep = async (order: Order) => {
    const sLat = order.storeLat ?? store.lat ?? -23.55052;
    const sLng = order.storeLng ?? store.lng ?? -46.633308;
    const cLat = order.customerLat ?? sLat + 0.018;
    const cLng = order.customerLng ?? sLng + 0.022;
    const curLat = order.courierLat ?? sLat;
    const curLng = order.courierLng ?? sLng;
    const nextLat = curLat + (cLat - curLat) * 0.25;
    const nextLng = curLng + (cLng - curLng) * 0.25;

    await updateOrderStatusAndTracking({
      store,
      order,
      status: 'on_the_way',
      courierLat: nextLat,
      courierLng: nextLng,
      courierSpeedKmh: 32,
    });
    await onReload();
    notify('success', `Posição do entregador atualizada no link ACOMPANHE O PEDIDO (#${order.orderNumber}).`);
  };

  const handleRegisterCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courierForm.name.trim() || !courierForm.phone.trim()) return;
    setCourierBusy(true);
    try {
      const cleanEmail = courierForm.email.trim().toLowerCase();
      if (cleanEmail) {
        const res = await provisionStoreMemberAccount({
          store,
          name: courierForm.name.trim(),
          email: cleanEmail,
          phone: courierForm.phone.trim(),
          role: 'courier',
          permissions: ROLE_DEFAULT_PERMISSIONS.courier,
          active: true,
          isAvailable: true,
        });
        setCourierAccess({
          name: courierForm.name.trim(),
          phone: courierForm.phone.trim(),
          email: res.email,
          tempPassword: res.tempPassword,
        });
        notify('success', 'Entregador cadastrado com WhatsApp e acesso GPS automático!');
      } else {
        const memberUid = generateId('ent');
        await saveStoreMember({
          store,
          memberUid,
          name: courierForm.name.trim(),
          email: '',
          phone: courierForm.phone.trim(),
          role: 'courier',
          permissions: ROLE_DEFAULT_PERMISSIONS.courier,
          active: true,
          isAvailable: true,
        });
        setCourierAccess(null);
        notify('success', 'Entregador cadastrado com WhatsApp para recebimento de comandas!');
      }
      setCourierForm({ name: '', phone: '', email: '' });
      await onReload();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Não foi possível cadastrar o entregador.');
    } finally {
      setCourierBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Navigation className="w-4 h-4 text-emerald-600" /> Entregas Coletadas e em Rota (Comanda & GPS)
        </h2>
        {activeDeliveries.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhuma entrega coletada ou em rota no momento. Use <strong>PEDIDO COLETADO</strong> ou <strong>A CAMINHO</strong> na aba Pedidos.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeDeliveries.map((o) => {
              const dispatchUrl = o.dispatchToken ? `${window.location.origin}/comanda/${o.dispatchToken}` : '';
              const waCourierUrl = o.dispatchToken
                ? buildWhatsAppUrl(
                    o.courierPhone,
                    buildCourierDispatchWhatsAppText(
                      {
                        storeName: store.fantasyName,
                        orderNumber: o.orderNumber,
                        customerName: o.customerName,
                        customerPhone: o.customerPhone,
                        deliveryAddress: o.deliveryAddress,
                        deliveryNeighborhood: o.deliveryNeighborhood || store.neighborhood,
                        deliveryCity: o.deliveryCity || store.city,
                        courierName: o.courierName,
                        items: o.items,
                        deliveryFee: o.deliveryFee,
                        total: o.total,
                        paymentMethod: o.paymentMethod,
                        changeFor: o.changeFor,
                        notes: o.notes,
                      },
                      dispatchUrl
                    )
                  )
                : '';

              return (
                <div key={o.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="text-sm font-bold">
                        Pedido #{o.orderNumber} · {o.customerName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {STATUS_LABELS[o.status]} · Entregador: {o.courierName || 'Padrão'} · Progresso: {o.routeProgress ?? 0}% · ETA:{' '}
                        {o.etaMinutes ?? 10} min
                      </p>
                    </div>
                    <button
                      onClick={() => navigate(`/acompanhar/${o.trackingToken}`)}
                      className="text-xs font-semibold text-emerald-600 hover:underline inline-flex items-center gap-1"
                    >
                      Ver mapa <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  {o.dispatchToken && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/comanda/${o.dispatchToken}`)}
                        className="px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" /> Comanda Virtual
                      </button>
                      <a
                        href={waCourierUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Whats Entregador
                      </a>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {o.status === 'collected' && (
                      <button
                        onClick={async () => {
                          await updateOrderStatusAndTracking({ store, order: o, status: 'on_the_way' });
                          await onReload();
                          notify('success', `Pedido #${o.orderNumber} saiu para entrega (A CAMINHO)!`);
                        }}
                        className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Truck className="w-3.5 h-3.5" /> Iniciar Rota (A CAMINHO)
                      </button>
                    )}
                    {broadcastingOrderId === o.id ? (
                      <button
                        onClick={stopGps}
                        className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
                      >
                        Pausar GPS Real
                      </button>
                    ) : (
                      <button
                        onClick={() => startLiveGps(o)}
                        className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Navigation className="w-3.5 h-3.5" /> Transmitir GPS do Dispositivo
                      </button>
                    )}
                    <button
                      onClick={() => advanceRouteStep(o)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      Avançar Trajeto (+25%)
                    </button>
                    <button
                      onClick={async () => {
                        await updateOrderStatusAndTracking({ store, order: o, status: 'delivered' });
                        stopGps();
                        await onReload();
                        notify('success', `Pedido #${o.orderNumber} entregue!`);
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                    >
                      Confirmar Entrega
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleRegisterCourier}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-600" /> Cadastrar Entregador (WhatsApp)
            </h3>
            <p className="text-[11px] text-slate-500">
              Cadastre seus motoboys ou entregadores para enviar automaticamente a comanda virtual no comando PEDIDO COLETADO.
            </p>
            <input
              required
              value={courierForm.name}
              onChange={(e) => setCourierForm({ ...courierForm, name: e.target.value })}
              placeholder="Nome do entregador *"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              required
              value={courierForm.phone}
              onChange={(e) => setCourierForm({ ...courierForm, phone: e.target.value })}
              placeholder="WhatsApp (ex: 11999999999) *"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              type="email"
              value={courierForm.email}
              onChange={(e) => setCourierForm({ ...courierForm, email: e.target.value })}
              placeholder="E-mail (opcional, gera login GPS automático)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <button
              type="submit"
              disabled={courierBusy}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {courierBusy ? 'Cadastrando...' : 'Cadastrar Entregador'}
            </button>
          </form>

          {courierAccess && (
            <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2 text-xs">
              <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4" /> Acesso GPS criado para {courierAccess.name}
              </p>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 space-y-1 font-mono text-[11px]">
                <p>E-mail: {courierAccess.email}</p>
                <p>Senha provisória: {courierAccess.tempPassword}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Acesso Entregador - ${store.fantasyName}\nLink: ${window.location.origin}/entrar\nE-mail: ${courierAccess.email}\nSenha provisória: ${courierAccess.tempPassword}`
                    );
                    notify('success', 'Dados de acesso do entregador copiados!');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar Acesso
                </button>
                <a
                  href={buildWhatsAppUrl(
                    courierAccess.phone,
                    `Olá ${courierAccess.name}! Seu acesso de entregador na *${store.fantasyName}* está pronto:\n\n🔗 Entrar: ${window.location.origin}/entrar\n📧 E-mail: ${courierAccess.email}\n🔑 Senha provisória: ${courierAccess.tempPassword}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Enviar no WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-bold">Entregadores da Loja ({couriers.length})</h3>
          {couriers.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum entregador cadastrado ainda. Preencha ao lado ou vincule um colaborador com cargo <strong>Entregador</strong> na aba Funcionários.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {couriers.map((c) => (
                <div key={c.uid} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold">{c.name}</p>
                    <p className="text-slate-500">{c.phone || c.email || 'Sem WhatsApp cadastrado'}</p>
                  </div>
                  <button
                    onClick={async () => {
                      await saveStoreMember({
                        store,
                        memberUid: c.uid,
                        name: c.name,
                        email: c.email || '',
                        phone: c.phone,
                        role: c.role,
                        permissions: c.permissions,
                        active: c.active,
                        isAvailable: c.isAvailable === false,
                      });
                      await onReload();
                    }}
                    className={`px-3 py-1.5 rounded-lg border font-semibold ${
                      c.isAvailable !== false
                        ? 'border-emerald-600 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    {c.isAvailable !== false ? 'Disponível' : 'Em pausa'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CustomersTab: React.FC<{
  storeId: string;
  customers: Customer[];
  onReload: () => Promise<void>;
}> = ({ storeId, customers, onReload }) => {
  const { notify } = useApp();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    neighborhood: '',
    city: '',
    birthDate: '',
  });

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const id = generateId('cli');
          await saveGenericStoreDoc(storeId, 'customers', id, {
            ...form,
            points: 0,
            totalSpent: 0,
            ordersCount: 0,
          });
          setForm({ name: '', phone: '', email: '', address: '', neighborhood: '', city: '', birthDate: '' });
          await onReload();
          notify('success', 'Cliente cadastrado!');
        }}
        className="lg:col-span-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-emerald-600" /> Cadastrar Cliente
        </h3>
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Nome completo *"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
        />
        <input
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          placeholder="WhatsApp / Telefone"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
        />
        <input
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="E-mail"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
        />
        <input
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          placeholder="Endereço"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={form.neighborhood}
            onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
            placeholder="Bairro"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <input
            type="date"
            value={form.birthDate}
            onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
          Salvar Cliente
        </button>
      </form>

      <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
          Base de Clientes ({customers.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Cliente</th>
                <th className="py-2.5 px-4">Contato</th>
                <th className="py-2.5 px-4 text-right">Compras</th>
                <th className="py-2.5 px-4 text-right">Total Gasto</th>
                <th className="py-2.5 px-4 text-right">Pontos</th>
                <th className="py-2.5 px-4 text-right">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-bold">{c.name}</td>
                  <td className="py-2.5 px-4">{c.phone || c.email || '—'}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{c.ordersCount || 0}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatBRL(c.totalSpent || 0)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-emerald-600 font-bold">{c.points || 0} pts</td>
                  <td className="py-2.5 px-4 text-right">
                    {c.phone && (
                      <a
                        href={buildWhatsAppUrl(c.phone, `Olá, ${c.name}! Temos novidades para você.`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 font-semibold hover:underline"
                      >
                        Conversar
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const MarketingTab: React.FC<{
  store: Store;
  coupons: Coupon[];
  customers: Customer[];
  onReload: () => Promise<void>;
}> = ({ store, coupons, customers, onReload }) => {
  const { notify } = useApp();
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState(10);
  const [minOrderValue, setMinOrderValue] = useState(0);
  const [maxUses, setMaxUses] = useState(100);
  const [campaignText, setCampaignText] = useState(
    `Olá! Confira as ofertas de hoje na *${store.fantasyName}*:\n${window.location.origin}/loja/${store.slug}`
  );

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          if (!cleanCode) return;
          // Documento salvo com o código em maiúsculo como ID para consulta direta na vitrine
          await saveGenericStoreDoc(store.storeId, 'coupons', cleanCode, {
            code: cleanCode,
            type,
            value: Number(value),
            minOrderValue: Number(minOrderValue),
            maxUses: Number(maxUses),
            usedCount: 0,
            active: true,
          });
          setCode('');
          await onReload();
          notify('success', `Cupom ${cleanCode} criado!`);
        }}
        className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Ticket className="w-4 h-4 text-emerald-600" /> Criar Cupom de Desconto
        </h3>
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Código (ex: BEMVINDO10)"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono uppercase"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'percent' | 'fixed')}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="percent">Percentual (%)</option>
            <option value="fixed">Valor Fixo (R$)</option>
          </select>
          <input
            type="number"
            step="0.01"
            required
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            placeholder="Desconto"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Pedido mínimo (R$)</label>
            <input
              type="number"
              value={minOrderValue}
              onChange={(e) => setMinOrderValue(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Limite de usos</label>
            <input
              type="number"
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" /> Ativar Cupom na Vitrine
        </button>
      </form>

      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          <div className="p-4 font-bold text-sm">Cupons Ativos ({coupons.length})</div>
          {coupons.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between text-xs">
              <div>
                <p className="font-mono font-extrabold text-sm text-emerald-700 dark:text-emerald-400">{c.code}</p>
                <p className="text-slate-500">
                  {c.type === 'percent' ? `${c.value}% OFF` : `${formatBRL(c.value)} OFF`} · Mínimo {formatBRL(c.minOrderValue)} · Usos: {c.usedCount}/{c.maxUses}
                </p>
              </div>
              <button
                onClick={async () => {
                  await deleteGenericStoreDoc(store.storeId, 'coupons', c.id);
                  await onReload();
                }}
                className="p-2 text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-600" /> Campanha de Divulgação no WhatsApp
          </h3>
          <textarea
            rows={3}
            value={campaignText}
            onChange={(e) => setCampaignText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            {customers
              .filter((c) => c.phone)
              .slice(0, 6)
              .map((c) => (
                <a
                  key={c.id}
                  href={buildWhatsAppUrl(c.phone, campaignText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> {c.name.split(' ')[0]}
                </a>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
