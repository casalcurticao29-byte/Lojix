import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Megaphone,
  MessageCircle,
  Plus,
  Printer,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { ImagePickerField } from '../../components/ImagePickerField';
import {
  COMMERCIAL_SEGMENTS,
  GENERATED_ASSETS,
  getDefaultLogoForSegment,
  STORE_BANNER_PRESETS,
  STORE_LOGO_PRESETS,
} from '../../constants/commerce';
import { useApp } from '../../context/AppContext';
import { seedDemoStoreCatalog, updateStoreSettings } from '../../services/firestoreService';
import {
  CashRegister,
  DeliveryZone,
  FinancialEntry,
  Order,
  PaymentMethod,
  Plan,
  Product,
  Sale,
  Store,
} from '../../types';
import { buildWhatsAppUrl, currentMonthKey, daysRemaining, formatBRL, generateId, toDate } from '../../utils/format';

interface OverviewProps {
  store: Store;
  plan: Plan;
  products: Product[];
  sales: Sale[];
  orders: Order[];
  registers: CashRegister[];
  financials: FinancialEntry[];
  onReload: () => Promise<void>;
  onJumpTab: (tab: string) => void;
}

const ALL_PAYMENT_OPTIONS: { key: PaymentMethod; label: string }[] = [
  { key: 'pix', label: 'Pix' },
  { key: 'dinheiro', label: 'Dinheiro na entrega' },
  { key: 'debito', label: 'Cartão de Débito' },
  { key: 'credito', label: 'Cartão de Crédito' },
  { key: 'transferencia', label: 'Transferência' },
  { key: 'outros', label: 'Outros / Vale' },
];

export const MerchantDashboardTab: React.FC<OverviewProps> = ({
  store,
  plan,
  products,
  sales,
  orders,
  registers,
  financials,
  onReload,
  onJumpTab,
}) => {
  const { user, broadcasts, navigate, notify } = useApp();
  const [seeding, setSeeding] = useState(false);

  const now = new Date();
  const todayStr = now.toDateString();
  const monthKey = currentMonthKey();
  const storeAppUrl = `${window.location.origin}/loja/${store.slug}`;
  const shareAppMessage = `Peça online no App da *${store.fantasyName}*! Escolha Tele-entrega ou Retirada na loja, selecione sua forma de pagamento e acompanhe o pedido ao vivo:\n${storeAppUrl}`;

  const validSales = sales.filter((s) => s.status === 'completed');
  const todaySales = validSales.filter((s) => {
    const d = toDate(s.createdAt);
    return d && d.toDateString() === todayStr;
  });
  const monthSales = validSales.filter((s) => {
    const d = toDate(s.createdAt);
    if (!d) return false;
    const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return mk === monthKey;
  });

  const revenueToday = todaySales.reduce((a, b) => a + b.total, 0);
  const revenueMonth = monthSales.reduce((a, b) => a + b.total, 0);
  const grossProfitMonth = monthSales.reduce((a, b) => a + (b.profit || 0), 0);
  const avgTicket = monthSales.length > 0 ? revenueMonth / monthSales.length : 0;

  const expensesMonth = financials
    .filter((f) => f.entryType === 'expense' || f.entryType === 'payable')
    .filter((f) => f.status !== 'cancelled')
    .reduce((a, b) => a + b.amount, 0);

  const openReg = registers.find((r) => r.status === 'open');
  const cashBalance = openReg ? openReg.expectedBalance : 0;

  const pendingOrders = orders.filter((o) =>
    ['received', 'accepted', 'preparing', 'ready', 'collected', 'on_the_way'].includes(o.status)
  ).length;
  const completedOrders = orders.filter((o) => o.status === 'delivered').length;

  const lowStockProducts = products.filter((p) => p.active && p.stock <= p.minStock);

  const productQtyMap = new Map<string, { name: string; qty: number; rev: number }>();
  for (const s of monthSales) {
    for (const it of s.items || []) {
      const prev = productQtyMap.get(it.productId) || { name: it.name, qty: 0, rev: 0 };
      prev.qty += it.quantity;
      prev.rev += it.quantity * it.unitPrice;
      productQtyMap.set(it.productId, prev);
    }
  }
  const topProducts = Array.from(productQtyMap.values())
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - i));
    const ds = d.toDateString();
    const dayTotal = validSales
      .filter((s) => toDate(s.createdAt)?.toDateString() === ds)
      .reduce((a, b) => a + b.total, 0);
    return {
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      total: dayTotal,
    };
  });
  const maxDay = Math.max(100, ...last7Days.map((d) => d.total));

  const trialDaysLeft = daysRemaining(store.trialEndsAt);
  const usedSales = store.monthlySalesMonth === monthKey ? store.monthlySalesCount : 0;
  const limitPct = Math.min(100, Math.round((usedSales / Math.max(1, plan.maxSales)) * 100));

  const relevantBroadcasts = broadcasts.filter(
    (b) => !b.targetStoreId || b.targetStoreId === store.storeId
  );

  const onboardingSteps = [
    { done: true, label: 'Conta e estabelecimento cadastrados', tab: 'inicio' },
    { done: products.length > 0, label: 'Adicionar primeiros produtos', tab: 'produtos' },
    { done: Boolean(store.openingHours && store.whatsapp), label: 'Configurar App, entregas e pagamentos', tab: 'loja' },
    { done: registers.length > 0, label: 'Abrir primeiro caixa diário', tab: 'caixa' },
    { done: validSales.length > 0 || orders.length > 0, label: 'Realizar primeira venda ou pedido', tab: 'vendas' },
  ];
  const onboardingDoneCount = onboardingSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-6">
      {/* Card de divulgação do App de Pedidos Online para Clientes */}
      <div className="p-5 rounded-2xl bg-slate-900 dark:bg-emerald-950/50 border border-slate-800 dark:border-emerald-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
            <Smartphone className="w-4 h-4" />
            App de Pedidos Online para seus Clientes
          </div>
          <h2 className="text-base sm:text-lg font-extrabold">
            Divulgue o link do seu App para receber pedidos por Tele-entrega ou Retirada
          </h2>
          <p className="text-xs text-slate-300 font-mono truncate">{storeAppUrl}</p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => {
              navigator.clipboard?.writeText(storeAppUrl);
              notify('success', 'Link do App de Pedidos copiado!');
            }}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Copiar Link
          </button>
          <a
            href={buildWhatsAppUrl('', shareAppMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" /> Divulgar no WhatsApp
          </a>
          <button
            onClick={() => navigate(`/loja/${store.slug}`)}
            className="px-3.5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Abrir App do Cliente
          </button>
          <button
            onClick={() => onJumpTab('loja')}
            className="px-3.5 py-2.5 rounded-xl border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Truck className="w-3.5 h-3.5" /> Taxas de Entrega
          </button>
        </div>
      </div>

      {/* Avisos de teste gratuito, limite do plano e comunicados */}
      {store.status === 'trial' && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
              Período de experimentação gratuito: {trialDaysLeft} dia(s) restante(s)
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
              Sem cobrança automática. Escolha seu plano quando estiver pronto para continuar sem interrupções.
            </p>
          </div>
          <button
            onClick={() => onJumpTab('assinatura')}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            Ver planos
          </button>
        </div>
      )}

      {limitPct >= 80 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div className="text-xs sm:text-sm">
              <strong>{limitPct >= 100 ? 'Limite de vendas atingido!' : 'Atenção ao limite mensal:'}</strong>{' '}
              {usedSales} de {plan.maxSales} vendas concluídas usadas no {plan.name}.
            </div>
          </div>
          <button
            onClick={() => onJumpTab('assinatura')}
            className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
          >
            Fazer upgrade
          </button>
        </div>
      )}

      {relevantBroadcasts.slice(0, 2).map((b) => (
        <div
          key={b.id}
          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3"
        >
          <Megaphone className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-bold">{b.title}</p>
            <p className="text-slate-600 dark:text-slate-300 mt-0.5">{b.message}</p>
          </div>
        </div>
      ))}

      {/* Assistente de primeiro acesso */}
      {onboardingDoneCount < onboardingSteps.length && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">
                Primeiros passos da loja ({onboardingDoneCount}/{onboardingSteps.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure seu estabelecimento ou carregue itens de demonstração para testar o PDV e o App de pedidos imediatamente.
              </p>
            </div>
            {!store.demoSeeded && (
              <button
                disabled={seeding}
                onClick={async () => {
                  if (!user) return;
                  setSeeding(true);
                  await seedDemoStoreCatalog(store, user.uid, user.displayName || 'Lojista');
                  await onReload();
                  setSeeding(false);
                  notify('success', 'Catálogo demonstrativo adicionado!');
                }}
                className="px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seeding ? 'Carregando...' : 'Carregar catálogo demonstrativo'}
              </button>
            )}
          </div>
          <div className="mt-4 grid sm:grid-cols-5 gap-2">
            {onboardingSteps.map((st) => (
              <button
                key={st.label}
                onClick={() => onJumpTab(st.tab)}
                className={`p-3 rounded-xl border text-left text-xs transition ${
                  st.done
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 mb-1.5 ${st.done ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-700'}`}
                />
                <span className="font-medium block">{st.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPIs Comerciais */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Vendas Hoje', val: `${todaySales.length} (${formatBRL(revenueToday)})` },
          { label: 'Faturamento do Mês', val: formatBRL(revenueMonth) },
          { label: 'Vendas no Mês', val: `${monthSales.length} / ${plan.maxSales}` },
          { label: 'Ticket Médio', val: formatBRL(avgTicket) },
          { label: 'Lucro Bruto Est.', val: formatBRL(grossProfitMonth) },
          { label: 'Despesas Lançadas', val: formatBRL(expensesMonth) },
          { label: 'Saldo em Caixa', val: formatBRL(cashBalance) },
          { label: 'Pedidos Pendentes', val: String(pendingOrders) },
          { label: 'Pedidos Concluídos', val: String(completedOrders) },
          { label: 'Estoque Baixo', val: `${lowStockProducts.length} item(ns)` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-1.5 text-lg sm:text-xl font-extrabold tabular-nums truncate">{kpi.val}</p>
          </div>
        ))}
      </div>

      {/* Gráfico de Desempenho + Mais Vendidos / Estoque Baixo */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              Desempenho dos Últimos 7 Dias
            </h2>
            <button
              onClick={() => navigate(`/loja/${store.slug}`)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
            >
              Abrir App da Loja <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {last7Days.map((d) => {
              const hPct = Math.max(6, Math.round((d.total / maxDay) * 100));
              return (
                <div key={d.label} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="text-[10px] tabular-nums text-slate-500">
                    {d.total > 0 ? formatBRL(d.total).replace('R$', '') : '0'}
                  </span>
                  <div className="w-full max-w-[34px] bg-slate-100 dark:bg-slate-800 rounded-t-lg h-full flex items-end overflow-hidden">
                    <div
                      className="w-full bg-emerald-600 rounded-t-lg transition-all"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 tabular-nums">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold mb-3">Produtos Mais Vendidos (Mês)</h2>
            {topProducts.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma venda registrada neste mês ainda.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {topProducts.map((tp) => (
                  <div key={tp.name} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-medium truncate pr-2">{tp.name}</span>
                    <span className="tabular-nums font-bold shrink-0">
                      {tp.qty} un · {formatBRL(tp.rev)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold mb-3">Alertas de Estoque Baixo</h2>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-emerald-600 font-medium">Todos os produtos estão acima do estoque mínimo.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {lowStockProducts.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="truncate pr-2">{p.name}</span>
                    <span className="tabular-nums font-bold text-amber-600 shrink-0">
                      {p.stock} / mín {p.minStock}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const MyStoreTab: React.FC<{ store: Store; onReload: () => Promise<void> }> = ({
  store,
  onReload,
}) => {
  const { notify, navigate } = useApp();
  const [form, setForm] = useState({
    fantasyName: store.fantasyName,
    segment: store.segment,
    description: store.description || '',
    logoUrl: store.logoUrl || getDefaultLogoForSegment(store.segment),
    bannerUrl: store.bannerUrl || GENERATED_ASSETS.heroCommerce,
    whatsapp: store.whatsapp || '',
    openingHours: store.openingHours || '',
    city: store.city || '',
    state: store.state || '',
    neighborhood: store.neighborhood || '',
    street: store.street || '',
    number: store.number || '',
    deliveryEnabled: store.deliveryEnabled !== false,
    pickupEnabled: store.pickupEnabled !== false,
    deliveryFee: Number(store.deliveryFee || 0),
    freeDeliveryMin: Number(store.freeDeliveryMin || 0),
    minOrderValue: Number(store.minOrderValue || 0),
    allowNegativeStock: Boolean(store.allowNegativeStock),
    isPublished: store.isPublished,
    paymentMethods:
      store.paymentMethods && store.paymentMethods.length > 0
        ? store.paymentMethods
        : ['pix', 'dinheiro', 'debito', 'credito'],
  });
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>(
    store.deliveryZones || []
  );
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneFee, setNewZoneFee] = useState<number>(6);
  const [newZoneMinutes, setNewZoneMinutes] = useState<number>(35);
  const [saving, setSaving] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);

  const storefrontUrl = `${window.location.origin}/loja/${store.slug}`;
  const shareText = `Peça online no App da *${store.fantasyName}*! Escolha Tele-entrega ou Retirada na loja, pague como preferir e acompanhe em tempo real:\n${storefrontUrl}`;

  const togglePaymentMethod = (method: PaymentMethod) => {
    setForm((prev) => {
      const exists = prev.paymentMethods.includes(method);
      const next = exists
        ? prev.paymentMethods.filter((m) => m !== method)
        : [...prev.paymentMethods, method];
      return { ...prev, paymentMethods: next.length > 0 ? next : [method] };
    });
  };

  const handleAddZone = () => {
    if (!newZoneName.trim()) {
      notify('error', 'Informe o nome do bairro ou região.');
      return;
    }
    setDeliveryZones((prev) => [
      ...prev,
      {
        id: generateId('zn'),
        name: newZoneName.trim(),
        fee: Math.max(0, Number(newZoneFee) || 0),
        estimatedMinutes: Math.max(5, Number(newZoneMinutes) || 30),
      },
    ]);
    setNewZoneName('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateStoreSettings(store.storeId, {
        ...form,
        deliveryZones,
      });
      await onReload();
      notify('success', 'App da loja, valores de entrega e formas de pagamento salvos!');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao atualizar loja.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Divulgação do App do Cliente */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <img
              src={form.logoUrl || getDefaultLogoForSegment(store.segment)}
              alt={`Logo ${store.fantasyName}`}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" /> App Exclusivo de Pedidos para seus Clientes
              </p>
              <p className="text-sm font-mono truncate mt-1">{storefrontUrl}</p>
              <p className="text-xs text-slate-500 mt-1">
                Envie este link no Instagram, WhatsApp ou imprima o cartaz para o balcão. Seus clientes compram online e escolhem tele-entrega ou retirada.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(storefrontUrl);
                notify('success', 'Link do App copiado!');
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copiar Link
            </button>
            <a
              href={buildWhatsAppUrl('', shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Divulgar no WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setPosterOpen(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Cartaz Balcão
            </button>
            <button
              type="button"
              onClick={() => navigate(`/loja/${store.slug}`)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir App da Loja
            </button>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6"
      >
        <div>
          <h2 className="text-lg font-bold">Personalização do App, Entregas e Pagamentos</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Defina a logo da sua loja, como os clientes compram pelo App, os valores das entregas por bairro/região e os meios de pagamento aceitos.
          </p>
        </div>

        <ImagePickerField
          label="Logo da Sua Loja"
          folder="logos"
          value={form.logoUrl}
          onChange={(url) => setForm({ ...form, logoUrl: url })}
          presets={STORE_LOGO_PRESETS}
          helperText="Escolha um ícone pronto, envie a logo da sua marca ou cole o link da imagem."
        />

        <ImagePickerField
          label="Capa da Sua Loja / Vitrine"
          folder="banners"
          aspect="landscape"
          value={form.bannerUrl}
          onChange={(url) => setForm({ ...form, bannerUrl: url })}
          presets={STORE_BANNER_PRESETS}
          helperText="Escolha uma capa pronta (Frango Frito, Lanches, Pizzaria, Moda...), envie sua própria foto de capa ou cole um link."
        />

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Nome Fantasia</label>
            <input
              required
              value={form.fantasyName}
              onChange={(e) => setForm({ ...form, fantasyName: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Segmento</label>
            <select
              value={form.segment}
              onChange={(e) => setForm({ ...form, segment: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              {COMMERCIAL_SEGMENTS.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Descrição do App / Vitrine</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">WhatsApp da Loja</label>
            <input
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Horário de Funcionamento</label>
            <input
              value={form.openingHours}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
        </div>

        {/* Configuração de Valores de Entrega e Taxas por Região */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" /> Valores de Entrega (Tele-entrega) e Retirada
              </h3>
              <p className="text-xs text-slate-500">
                Os valores cadastrados aqui são somados automaticamente ao total do pedido quando o cliente escolhe Tele-entrega.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Taxa de Entrega Padrão (R$)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.deliveryFee}
                onChange={(e) => setForm({ ...form, deliveryFee: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Entrega Grátis a partir de (R$)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.freeDeliveryMin}
                onChange={(e) => setForm({ ...form, freeDeliveryMin: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Pedido Mínimo (R$)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.minOrderValue}
                onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Tabela de Bairros / Regiões */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold">Tabela de Taxas por Bairro / Região</p>
              {deliveryZones.length === 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setDeliveryZones([
                      { id: generateId('zn'), name: store.neighborhood || 'Centro', fee: 5, estimatedMinutes: 25 },
                      { id: generateId('zn'), name: 'Bairros Próximos', fee: 8, estimatedMinutes: 35 },
                      { id: generateId('zn'), name: 'Bairros Afastados', fee: 12, estimatedMinutes: 50 },
                    ])
                  }
                  className="text-xs font-semibold text-emerald-600 hover:underline"
                >
                  + Preencher sugestão de faixas
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-slate-500 mb-1">Bairro / Região</label>
                <input
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder="Ex: Centro, Zona Sul, Até 5km"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-500 mb-1">Valor da Entrega (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={newZoneFee}
                  onChange={(e) => setNewZoneFee(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">Tempo (min)</label>
                <input
                  type="number"
                  min={5}
                  value={newZoneMinutes}
                  onChange={(e) => setNewZoneMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddZone}
                  className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Incluir
                </button>
              </div>
            </div>

            {deliveryZones.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {deliveryZones.map((z) => (
                  <div key={z.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="font-bold truncate">{z.name}</span>
                      {z.estimatedMinutes && (
                        <span className="text-slate-400">· ~{z.estimatedMinutes} min</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={z.fee}
                        onChange={(e) =>
                          setDeliveryZones((prev) =>
                            prev.map((item) =>
                              item.id === z.id ? { ...item, fee: Math.max(0, Number(e.target.value) || 0) } : item
                            )
                          )
                        }
                        className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-right font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setDeliveryZones((prev) => prev.filter((item) => item.id !== z.id))}
                        className="p-1.5 text-red-600"
                        title="Remover região"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Formas de pagamento aceitas no App do cliente */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-sm font-bold">Formas de Pagamento Disponíveis para o Cliente no App</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {ALL_PAYMENT_OPTIONS.map((opt) => (
              <label
                key={opt.key}
                className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer ${
                  form.paymentMethods.includes(opt.key)
                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 font-semibold'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={form.paymentMethods.includes(opt.key)}
                  onChange={() => togglePaymentMethod(opt.key)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.deliveryEnabled}
              onChange={(e) => setForm({ ...form, deliveryEnabled: e.target.checked })}
            />
            <span>Habilitar Tele-entrega (Delivery)</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.pickupEnabled}
              onChange={(e) => setForm({ ...form, pickupEnabled: e.target.checked })}
            />
            <span>Habilitar Retirada no local</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
            />
            <span>App da loja publicado para clientes</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.allowNegativeStock}
              onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
            />
            <span>Autorizar estoque negativo (sob encomenda)</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
        >
          {saving ? 'Salvando...' : 'Salvar Configurações do App e Entregas'}
        </button>
      </form>

      {/* Modal Cartaz de Divulgação para Balcão / Impressão */}
      {posterOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between no-print">
              <h3 className="text-sm font-bold">Material de Divulgação da Loja</h3>
              <button onClick={() => setPosterOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 rounded-2xl border-2 border-dashed border-emerald-600 text-center space-y-3">
              <img
                src={form.logoUrl || getDefaultLogoForSegment(store.segment)}
                alt={store.fantasyName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-emerald-200 mx-auto"
              />
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Peça Online pelo Nosso App
              </p>
              <h4 className="text-2xl font-extrabold">{store.fantasyName}</h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Faça seu pedido sem filas, escolha <strong>Tele-entrega</strong> ou <strong>Retirada</strong>, pague com{' '}
                {form.paymentMethods.join(', ').toUpperCase()} e acompanhe a entrega ao vivo!
              </p>
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs break-all font-bold">
                {storefrontUrl}
              </div>
              <p className="text-[11px] text-slate-500">
                WhatsApp: {store.whatsapp || 'Consulte na loja'} · {store.openingHours}
              </p>
            </div>
            <button
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold no-print inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Imprimir Cartaz
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
