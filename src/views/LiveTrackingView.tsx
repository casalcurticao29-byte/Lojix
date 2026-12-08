import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Store as StoreIcon,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import { LiveTracking, OrderStatus } from '../types';
import { buildWhatsAppUrl, formatBRL, formatDateTimeBR } from '../utils/format';

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'received', label: 'Recebido' },
  { key: 'accepted', label: 'Aceito' },
  { key: 'preparing', label: 'Preparando' },
  { key: 'ready', label: 'Pronto' },
  { key: 'collected', label: 'Coletado' },
  { key: 'on_the_way', label: 'A Caminho' },
  { key: 'delivered', label: 'Entregue' },
];

export const LiveTrackingView: React.FC<{ trackingToken: string }> = ({ trackingToken }) => {
  const { navigate } = useApp();
  const [tracking, setTracking] = useState<LiveTracking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!trackingToken || trackingToken.length < 12) {
      setError('Link de rastreamento inválido.');
      setLoading(false);
      return;
    }

    const ref = doc(db, 'tracking', trackingToken);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setError('Pedido não encontrado ou link expirado.');
          setTracking(null);
        } else {
          setTracking({ trackingId: snap.id, ...(snap.data() as Omit<LiveTracking, 'trackingId'>) });
          setError('');
        }
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Erro ao acompanhar pedido.');
        setLoading(false);
      }
    );

    return unsub;
  }, [trackingToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 dark:text-slate-300">Carregando trajeto ao vivo...</div>
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
          <Package className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="mt-3 text-lg font-bold">Rastreamento indisponível</h1>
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

  const currentIdx = STEPS.findIndex((s) => s.key === tracking.status);
  const progress = tracking.routeProgress ?? (tracking.status === 'delivered' ? 100 : tracking.status === 'on_the_way' ? 45 : 0);

  // Projeção do trajeto em SVG proporcional às coordenadas reais de Loja -> Entregador -> Cliente
  const sLat = tracking.storeLat ?? -23.5505;
  const sLng = tracking.storeLng ?? -46.6333;
  const cLat = tracking.customerLat ?? sLat + 0.018;
  const cLng = tracking.customerLng ?? sLng + 0.022;
  const dLat = tracking.courierLat ?? sLat;
  const dLng = tracking.courierLng ?? sLng;

  const minLat = Math.min(sLat, cLat, dLat) - 0.004;
  const maxLat = Math.max(sLat, cLat, dLat) + 0.004;
  const minLng = Math.min(sLng, cLng, dLng) - 0.004;
  const maxLng = Math.max(sLng, cLng, dLng) + 0.004;

  const projectX = (lng: number) => 45 + ((lng - minLng) / Math.max(0.001, maxLng - minLng)) * 310;
  const projectY = (lat: number) => 175 - ((lat - minLat) / Math.max(0.001, maxLat - minLat)) * 130;

  const sx = projectX(sLng);
  const sy = projectY(sLat);
  const cx = projectX(cLng);
  const cy = projectY(cLat);
  const dx = projectX(dLng);
  const dy = projectY(dLat);

  const isCancelled = tracking.status === 'cancelled' || tracking.status === 'rejected';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              ACOMPANHE O PEDIDO · TEMPO REAL
            </p>
            <h1 className="text-2xl font-extrabold mt-0.5">
              Pedido #{tracking.orderNumber} — {tracking.storeName}
            </h1>
          </div>
          <button
            onClick={() => navigate('/')}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          >
            Início
          </button>
        </div>

        {/* Cartão de Rota ao Vivo */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  {isCancelled
                    ? 'Pedido cancelado ou recusado'
                    : tracking.status === 'delivered'
                      ? 'Pedido entregue!'
                      : tracking.status === 'on_the_way'
                        ? 'Entregador a caminho do seu endereço'
                        : tracking.status === 'collected'
                          ? 'Pedido coletado pelo entregador'
                          : `Status atual: ${STEPS.find((s) => s.key === tracking.status)?.label || tracking.status}`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Atualizado em {formatDateTimeBR(tracking.updatedAt)}
                  {tracking.deliveryNeighborhood && ` · Destino: ${tracking.deliveryNeighborhood}`}
                </p>
              </div>
            </div>

            {!isCancelled && tracking.deliveryType === 'delivery' && (
              <div className="flex items-center gap-5 tabular-nums">
                <div>
                  <p className="text-xs text-slate-500">Distância restante</p>
                  <p className="text-base font-bold">{(tracking.distanceKm ?? 0).toFixed(2)} km</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Previsão</p>
                  <p className="text-base font-bold text-emerald-600">
                    {tracking.status === 'delivered' ? 'Chegou' : `${tracking.etaMinutes ?? 10} min`}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Visualizador de Trajeto GPS em Tempo Real */}
          {tracking.deliveryType === 'delivery' && !isCancelled && (
            <div className="p-5 bg-slate-50 dark:bg-slate-950/60">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <svg viewBox="0 0 400 215" className="w-full h-56 sm:h-64" role="img" aria-label="Mapa de trajeto em tempo real">
                  <defs>
                    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="400" height="215" fill="url(#grid)" rx="12" />

                  {/* Rota planejada */}
                  <line x1={sx} y1={sy} x2={cx} y2={cy} stroke="#94A3B8" strokeWidth="3" strokeDasharray="6 6" />
                  {/* Trecho percorrido */}
                  <line x1={sx} y1={sy} x2={dx} y2={dy} stroke="#059669" strokeWidth="4" strokeLinecap="round" />

                  {/* Origem: Loja */}
                  <g transform={`translate(${sx}, ${sy})`}>
                    <circle r="11" fill="#0F172A" />
                    <text y="4" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="bold">
                      L
                    </text>
                    <text y="24" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize="10" fontWeight="600">
                      Loja
                    </text>
                  </g>

                  {/* Destino: Cliente */}
                  <g transform={`translate(${cx}, ${cy})`}>
                    <circle r="11" fill="#0284C7" />
                    <text y="4" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="bold">
                      C
                    </text>
                    <text y="24" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize="10" fontWeight="600">
                      {tracking.customerFirstName || 'Cliente'}
                    </text>
                  </g>

                  {/* Entregador ao vivo */}
                  <g transform={`translate(${dx}, ${dy})`}>
                    <circle r="18" fill="#10B981" fillOpacity="0.22" />
                    <circle r="11" fill="#059669" stroke="#FFFFFF" strokeWidth="2.5" />
                    <text y="-16" textAnchor="middle" fill="#059669" fontSize="10" fontWeight="700">
                      Entregador ({progress}%)
                    </text>
                  </g>
                </svg>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                    GPS: {dLat.toFixed(5)}, {dLng.toFixed(5)}
                  </span>
                  <span className="tabular-nums">
                    Velocidade média: {tracking.courierSpeedKmh ?? 28} km/h · Progresso: {progress}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Linha do tempo do pedido */}
          <div className="p-5">
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
              {STEPS.map((st, idx) => {
                const done = !isCancelled && currentIdx >= idx;
                const active = !isCancelled && currentIdx === idx;
                return (
                  <div
                    key={st.key}
                    className={`p-3 rounded-xl border text-center transition ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                        : done
                          ? 'border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900'
                          : 'border-slate-200 dark:border-slate-800 opacity-50'
                    }`}
                  >
                    <div className="flex justify-center mb-1.5">
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Clock className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <p className="text-xs font-semibold">{st.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detalhes da entrega e contato */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <StoreIcon className="w-4 h-4 text-emerald-600" />
              Resumo do Pedido
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {tracking.itemsSummary || 'Itens do pedido'}
            </p>
            <p className="mt-3 text-base font-extrabold tabular-nums">
              Total: {formatBRL(tracking.total)}
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-600" />
                Entregador Responsável
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {tracking.courierName || 'Aguardando atribuição pela loja'}
              </p>
            </div>
            {(tracking.courierPhone || tracking.storeWhatsapp) && (
              <a
                href={buildWhatsAppUrl(
                  tracking.courierPhone || tracking.storeWhatsapp,
                  `Olá! Estou acompanhando o pedido #${tracking.orderNumber} pelo LOJIX.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <MessageCircle className="w-4 h-4" />
                Falar no WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
