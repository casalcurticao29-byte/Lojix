import React, { useMemo, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  Copy,
  CreditCard,
  Download,
  KeyRound,
  MessageCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BRAZIL_STATES,
  DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
} from '../../constants/commerce';
import { useApp } from '../../context/AppContext';
import {
  deleteGenericStoreDoc,
  provisionStoreMemberAccount,
  recordSubscriptionPayment,
  saveGenericStoreDoc,
  saveStoreMember,
} from '../../services/firestoreService';
import {
  Branch,
  FinancialEntry,
  Order,
  PaymentRecord,
  Plan,
  Product,
  Purchase,
  Sale,
  Store,
  StoreMember,
  StoreMemberRole,
  StoreNotification,
  StorePermissions,
  Subscription,
  Supplier,
} from '../../types';
import {
  buildWhatsAppUrl,
  currentMonthKey,
  daysRemaining,
  exportToCSV,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  generateId,
  toDate,
} from '../../utils/format';

export const SuppliersPurchasesTab: React.FC<{
  storeId: string;
  suppliers: Supplier[];
  purchases: Purchase[];
  onReload: () => Promise<void>;
}> = ({ storeId, suppliers, purchases, onReload }) => {
  const { user, notify } = useApp();
  const [supForm, setSupForm] = useState({ name: '', document: '', phone: '', email: '', category: '' });
  const [purForm, setPurForm] = useState({
    supplierId: '',
    invoiceNumber: '',
    totalAmount: 0,
    itemsCount: 1,
    notes: '',
  });

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveGenericStoreDoc(storeId, 'suppliers', generateId('forn'), {
              ...supForm,
              active: true,
            });
            setSupForm({ name: '', document: '', phone: '', email: '', category: '' });
            await onReload();
            notify('success', 'Fornecedor cadastrado!');
          }}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <h3 className="text-sm font-bold">Novo Fornecedor</h3>
          <input
            required
            value={supForm.name}
            onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            placeholder="Razão Social / Nome *"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={supForm.document}
              onChange={(e) => setSupForm({ ...supForm, document: e.target.value })}
              placeholder="CNPJ / CPF"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              value={supForm.phone}
              onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
              placeholder="Telefone / WhatsApp"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
            Cadastrar Fornecedor
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          <div className="p-4 font-bold text-sm">Fornecedores ({suppliers.length})</div>
          {suppliers.map((s) => (
            <div key={s.id} className="p-3.5 flex justify-between items-center">
              <div>
                <p className="font-bold">{s.name}</p>
                <p className="text-slate-500">
                  {s.document || 'Sem doc.'} · {s.phone || 'Sem fone'}
                </p>
              </div>
              <button
                onClick={async () => {
                  await deleteGenericStoreDoc(storeId, 'suppliers', s.id);
                  await onReload();
                }}
                className="text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            const sup = suppliers.find((s) => s.id === purForm.supplierId);
            await saveGenericStoreDoc(storeId, 'purchases', generateId('cmp'), {
              supplierId: purForm.supplierId || undefined,
              supplierName: sup?.name || 'Fornecedor Avulso',
              invoiceNumber: purForm.invoiceNumber,
              totalAmount: Number(purForm.totalAmount),
              itemsCount: Number(purForm.itemsCount),
              status: 'received',
              notes: purForm.notes,
              userId: user.uid,
            });
            setPurForm({ supplierId: '', invoiceNumber: '', totalAmount: 0, itemsCount: 1, notes: '' });
            await onReload();
            notify('success', 'Compra / entrada de nota registrada!');
          }}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <h3 className="text-sm font-bold">Registrar Compra / Nota Fiscal</h3>
          <select
            value={purForm.supplierId}
            onChange={(e) => setPurForm({ ...purForm, supplierId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="">Selecione o fornecedor...</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={purForm.invoiceNumber}
              onChange={(e) => setPurForm({ ...purForm, invoiceNumber: e.target.value })}
              placeholder="Nº Nota"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              type="number"
              step="0.01"
              required
              value={purForm.totalAmount}
              onChange={(e) => setPurForm({ ...purForm, totalAmount: Number(e.target.value) })}
              placeholder="Valor R$"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
            />
            <input
              type="number"
              min={1}
              value={purForm.itemsCount}
              onChange={(e) => setPurForm({ ...purForm, itemsCount: Number(e.target.value) })}
              placeholder="Qtd itens"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
            Lançar Compra
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          <div className="p-4 font-bold text-sm">Histórico de Compras ({purchases.length})</div>
          {purchases.map((p) => (
            <div key={p.id} className="p-3.5 flex justify-between items-center">
              <div>
                <p className="font-bold">
                  {p.supplierName} {p.invoiceNumber ? `· NF ${p.invoiceNumber}` : ''}
                </p>
                <p className="text-slate-500">
                  {formatDateTimeBR(p.createdAt)} · {p.itemsCount} item(ns)
                </p>
              </div>
              <span className="font-bold tabular-nums">{formatBRL(p.totalAmount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ReportsAiTab: React.FC<{
  store: Store;
  products: Product[];
  sales: Sale[];
  orders: Order[];
  financials: FinancialEntry[];
}> = ({ store, products, sales, orders, financials }) => {
  const { notify } = useApp();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [question, setQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const filteredSales = useMemo(() => {
    const sTime = new Date(`${startDate}T00:00:00`).getTime();
    const eTime = new Date(`${endDate}T23:59:59`).getTime();
    return sales.filter((s) => {
      if (s.status !== 'completed') return false;
      const d = toDate(s.createdAt);
      if (!d) return true;
      return d.getTime() >= sTime && d.getTime() <= eTime;
    });
  }, [sales, startDate, endDate]);

  const totalRev = filteredSales.reduce((a, b) => a + b.total, 0);
  const totalProfit = filteredSales.reduce((a, b) => a + (b.profit || 0), 0);
  const soldQtyMap = new Map<string, number>();
  filteredSales.forEach((s) =>
    s.items.forEach((it) => soldQtyMap.set(it.productId, (soldQtyMap.get(it.productId) || 0) + it.quantity))
  );
  const stagnantProducts = products.filter((p) => p.active && !soldQtyMap.has(p.id));

  const employeeStats = new Map<string, { name: string; count: number; total: number }>();
  filteredSales.forEach((s) => {
    const k = s.employeeName || 'Operador';
    const cur = employeeStats.get(k) || { name: k, count: 0, total: 0 };
    cur.count += 1;
    cur.total += s.total;
    employeeStats.set(k, cur);
  });

  const askGeminiAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/store-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          storeContext: {
            loja: store.fantasyName,
            segmento: store.segment,
            periodoAnalise: { inicio: startDate, fim: endDate },
            faturamentoPeriodo: totalRev,
            lucroBrutoPeriodo: totalProfit,
            quantidadeVendas: filteredSales.length,
            pedidosPendentes: orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length,
            despesasLancadas: financials.reduce((a, b) => a + b.amount, 0),
            produtosEstoqueBaixo: products
              .filter((p) => p.stock <= p.minStock)
              .slice(0, 15)
              .map((p) => ({ nome: p.name, estoque: p.stock, minimo: p.minStock })),
            produtosSemGiro: stagnantProducts.slice(0, 15).map((p) => p.name),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao consultar assistente.');
      setAiAnswer(data.answer);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro na consulta.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold">Período:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
          />
          <span>até</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportToCSV(
                `relatorio-${store.slug}.csv`,
                ['Venda', 'Data', 'Cliente', 'Canal', 'Pagamento', 'Total', 'Lucro'],
                filteredSales.map((s) => [
                  s.saleNumber,
                  formatDateTimeBR(s.createdAt),
                  s.customerName || '',
                  s.channel,
                  s.paymentMethod,
                  s.total,
                  s.profit,
                ])
              )
            }
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Exportar Excel (CSV)
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Imprimir PDF
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Vendas no Período</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums">{filteredSales.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Faturamento</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums">{formatBRL(totalRev)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Lucro Bruto</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-600">{formatBRL(totalProfit)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Produtos Parados</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-600">{stagnantProducts.length}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-bold">Desempenho por Operador / Vendedor</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {Array.from(employeeStats.values()).map((em) => (
              <div key={em.name} className="py-2.5 flex justify-between">
                <span className="font-semibold">
                  {em.name} ({em.count} vendas)
                </span>
                <span className="font-bold tabular-nums">{formatBRL(em.total)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-600" /> Consultor Inteligente da Loja (Gemini)
          </h3>
          <form onSubmit={askGeminiAdvisor} className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ex: Quais itens devo repor e como melhorar minha margem?"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <button
              type="submit"
              disabled={aiLoading}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" /> {aiLoading ? 'Analisando...' : 'Analisar'}
            </button>
          </form>
          {aiAnswer && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs whitespace-pre-wrap leading-relaxed">
              {aiAnswer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmployeesTab: React.FC<{
  store: Store;
  members: StoreMember[];
  onReload: () => Promise<void>;
}> = ({ store, members, onReload }) => {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [createdAccess, setCreatedAccess] = useState<{
    name: string;
    email: string;
    tempPassword: string;
    phone?: string;
    roleLabel: string;
  } | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'seller' as StoreMemberRole,
    permissions: ROLE_DEFAULT_PERMISSIONS.seller as StorePermissions,
    active: true,
  });

  const handleRoleChange = (role: StoreMemberRole) => {
    setForm((f) => ({
      ...f,
      role,
      permissions: { ...ROLE_DEFAULT_PERMISSIONS[role] },
    }));
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.name.trim() || !form.email.trim()) return;
            setBusy(true);
            try {
              const res = await provisionStoreMemberAccount({
                store,
                name: form.name.trim(),
                email: form.email.trim(),
                phone: form.phone.trim(),
                role: form.role,
                permissions: form.permissions,
                active: form.active,
              });
              setCreatedAccess({
                name: form.name.trim(),
                email: res.email,
                tempPassword: res.tempPassword,
                phone: form.phone.trim() || undefined,
                roleLabel: ROLE_LABELS[form.role],
              });
              setForm({
                name: '',
                email: '',
                phone: '',
                role: 'seller',
                permissions: ROLE_DEFAULT_PERMISSIONS.seller,
                active: true,
              });
              await onReload();
              notify('success', 'Colaborador cadastrado e acesso criado automaticamente!');
            } catch (err: unknown) {
              notify('error', err instanceof Error ? err.message : 'Erro ao cadastrar colaborador.');
            } finally {
              setBusy(false);
            }
          }}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Cadastrar Funcionário
          </h3>
          <p className="text-[11px] text-slate-500">
            Informe os dados do colaborador. O acesso por e-mail e uma senha provisória serão gerados automaticamente.
          </p>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Nome completo *"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="E-mail de acesso *"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="WhatsApp"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Cargo Base</label>
            <select
              value={form.role}
              onChange={(e) => handleRoleChange(e.target.value as StoreMemberRole)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              {(['manager', 'seller', 'cashier', 'stockist', 'attendant', 'courier'] as StoreMemberRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1">
            {(
              [
                ['canSell', 'Vender no PDV'],
                ['canManageProducts', 'Gerenciar Produtos'],
                ['canManageStock', 'Movimentar Estoque'],
                ['canOpenCloseCash', 'Abrir/Fechar Caixa'],
                ['canViewFinance', 'Ver Financeiro'],
                ['canViewReports', 'Ver Relatórios'],
                ['canManageOrders', 'Gerenciar Pedidos'],
                ['canDeliver', 'Entregas / GPS'],
                ['canManageEmployees', 'Gerenciar Equipe'],
              ] as [keyof StorePermissions, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.permissions[key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      permissions: { ...form.permissions, [key]: e.target.checked },
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busy ? 'Gerando acesso...' : 'Cadastrar Colaborador'}
          </button>
        </form>

        {createdAccess && (
          <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2 text-xs">
            <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Acesso criado para {createdAccess.name} ({createdAccess.roleLabel})
            </p>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 space-y-1 font-mono text-[11px]">
              <p>E-mail: {createdAccess.email}</p>
              <p>Senha provisória: {createdAccess.tempPassword}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = `Acesso ${store.fantasyName} (${createdAccess.roleLabel})\nLink: ${window.location.origin}/entrar\nE-mail: ${createdAccess.email}\nSenha provisória: ${createdAccess.tempPassword}`;
                  navigator.clipboard.writeText(text);
                  notify('success', 'Dados de acesso copiados!');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Copiar Acesso
              </button>
              {createdAccess.phone && (
                <a
                  href={buildWhatsAppUrl(
                    createdAccess.phone,
                    `Olá ${createdAccess.name}! Seu acesso à equipe da loja *${store.fantasyName}* (${createdAccess.roleLabel}) foi criado:\n\n🔗 Entrar: ${window.location.origin}/entrar\n📧 E-mail: ${createdAccess.email}\n🔑 Senha provisória: ${createdAccess.tempPassword}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Enviar no WhatsApp
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 h-fit">
        <div className="p-4 font-bold text-sm">Equipe da Loja ({members.length})</div>
        {members.map((m) => (
          <div key={m.uid} className="p-4 flex items-center justify-between text-xs">
            <div>
              <p className="font-bold">
                {m.name} · {ROLE_LABELS[m.role]}
              </p>
              <p className="text-slate-500">
                {m.email || m.phone || 'Sem contato'} · {m.active ? 'Ativo' : 'Desativado'}
              </p>
            </div>
            {m.role !== 'owner' && (
              <button
                onClick={async () => {
                  await saveStoreMember({
                    store,
                    memberUid: m.uid,
                    name: m.name,
                    email: m.email || '',
                    phone: m.phone,
                    role: m.role,
                    permissions: m.permissions,
                    active: !m.active,
                  });
                  await onReload();
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                {m.active ? 'Desativar' : 'Reativar'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const SubscriptionTab: React.FC<{
  store: Store;
  currentPlan: Plan;
  subscription: Subscription | null;
  payments: PaymentRecord[];
  onReload: () => Promise<void>;
}> = ({ store, currentPlan, subscription, payments, onReload }) => {
  const { plans, platformSettings, notify, refreshUserAndStores } = useApp();
  const [selectedPlan, setSelectedPlan] = useState<Plan>(currentPlan);
  const [method, setMethod] = useState<'pix' | 'credit_card'>('pix');
  const [checkoutData, setCheckoutData] = useState<{
    gatewayTxId: string;
    pixCopyPaste: string | null;
    amount: number;
    includesAssistedSetupFee: boolean;
    plan: Plan;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const monthKey = currentMonthKey();
  const usedSales = store.monthlySalesMonth === monthKey ? store.monthlySalesCount : 0;
  const trialDaysLeft = daysRemaining(store.trialEndsAt);

  const hasConfirmedPayments = payments.some((p) => p.status === 'confirmed');
  const assistedFirstMonthPrice =
    typeof store.assistedSetupFirstMonthPrice === 'number'
      ? store.assistedSetupFirstMonthPrice
      : typeof platformSettings.assistedSetupFirstMonthPrice === 'number'
        ? platformSettings.assistedSetupFirstMonthPrice
        : DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE;
  const isAssistedFirstChargePending = Boolean(
    store.assistedSetupEnabled && !store.assistedSetupFeePaid && !hasConfirmedPayments
  );

  const startCheckout = async (plan: Plan) => {
    if (plan.isCustomPrice) {
      notify('info', 'Para o Plano Empresarial (>999 vendas/mês), entre em contato com nosso WhatsApp comercial.');
      return;
    }
    const chargeAmount = isAssistedFirstChargePending ? assistedFirstMonthPrice : plan.priceMonthly;
    setBusy(true);
    try {
      const res = await fetch('/api/billing/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: store.storeId,
          planId: plan.id,
          planName: isAssistedFirstChargePending
            ? `${plan.name} + Criação Assistida (1ª Mensalidade)`
            : plan.name,
          amount: chargeAmount,
          method,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao iniciar cobrança.');
      setCheckoutData({
        gatewayTxId: data.gatewayTxId,
        pixCopyPaste: data.pixCopyPaste,
        amount: chargeAmount,
        includesAssistedSetupFee: isAssistedFirstChargePending,
        plan,
      });
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro no checkout.');
    } finally {
      setBusy(false);
    }
  };

  const confirmWebhookPayment = async () => {
    if (!checkoutData) return;
    setBusy(true);
    try {
      // Validação via webhook no servidor
      const whRes = await fetch('/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-sandbox-webhook': 'multilojas-verified',
        },
        body: JSON.stringify({
          gatewayTxId: checkoutData.gatewayTxId,
          storeId: store.storeId,
          planId: checkoutData.plan.id,
          amount: checkoutData.amount,
          method,
          status: 'confirmed',
        }),
      });
      const whJson = await whRes.json();
      if (!whRes.ok || !whJson.verified) {
        throw new Error(whJson.error || 'Webhook não validado no servidor.');
      }

      const checkRes = await fetch(`/api/billing/webhook-status/${checkoutData.gatewayTxId}`);
      const checkJson = await checkRes.json();
      if (!checkJson.confirmed) throw new Error('Pagamento não confirmado.');

      await recordSubscriptionPayment({
        store,
        plan: checkoutData.plan,
        method,
        gatewayTxId: checkoutData.gatewayTxId,
        pixCopyPaste: checkoutData.pixCopyPaste,
        amount: checkoutData.amount,
        includesAssistedSetupFee: checkoutData.includesAssistedSetupFee,
        description: checkoutData.includesAssistedSetupFee
          ? `1ª Mensalidade com Criação Assistida (${checkoutData.plan.name})`
          : `Mensalidade ${checkoutData.plan.name}`,
      });

      setCheckoutData(null);
      await refreshUserAndStores();
      await onReload();
      notify(
        'success',
        checkoutData.includesAssistedSetupFee
          ? `1ª mensalidade (${formatBRL(checkoutData.amount)}) confirmada! Próximas renovações seguem o valor normal de ${formatBRL(checkoutData.plan.priceMonthly)}/mês.`
          : `Assinatura ${checkoutData.plan.name} confirmada!`
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao confirmar pagamento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid sm:grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-slate-500">Plano Atual</p>
          <p className="text-lg font-extrabold mt-0.5">{currentPlan.name}</p>
          <p className="text-xs text-emerald-600 font-semibold">
            {currentPlan.isCustomPrice ? 'Sob consulta' : `${formatBRL(currentPlan.priceMonthly)}/mês · Zero comissão`}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Vendas Concluídas no Mês</p>
          <p className="text-lg font-extrabold mt-0.5 tabular-nums">
            {usedSales} / {currentPlan.maxSales}
          </p>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-emerald-600"
              style={{ width: `${Math.min(100, Math.round((usedSales / Math.max(1, currentPlan.maxSales)) * 100))}%` }}
            />
          </div>
        </div>
        <div>
          <p className="text-xs text-slate-500">Situação da Assinatura</p>
          <p className="text-lg font-extrabold mt-0.5">
            {store.status === 'trial' ? `Teste (${trialDaysLeft} dias)` : subscription?.status || store.status}
          </p>
          <p className="text-xs text-slate-500">
            Término do teste: {formatDateBR(store.trialEndsAt)}
          </p>
        </div>
      </div>

      {isAssistedFirstChargePending && (
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-400 dark:border-amber-700 space-y-1.5">
          <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            Criação Assistida Inclusa — 1ª Mensalidade por {formatBRL(assistedFirstMonthPrice)} (Taxa Única)
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            Nossa equipe criou a sua loja e cadastrou os primeiros produtos do jeito que você precisa. Esta taxa é cobrada <strong>apenas 1 vez</strong> na sua primeira mensalidade; após este pagamento, o seu plano segue normalmente com o valor padrão ({formatBRL(currentPlan.priceMonthly)}/mês no {currentPlan.name}).
          </p>
        </div>
      )}

      {store.assistedSetupEnabled && !isAssistedFirstChargePending && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Taxa única de criação assistida já quitada. Suas renovações seguem com o valor normal do plano escolhido.
          </span>
        </div>
      )}

      <div className="flex items-center gap-3 text-xs">
        <span className="font-semibold">Método de cobrança recorrente:</span>
        <button
          onClick={() => setMethod('pix')}
          className={`px-3 py-1.5 rounded-lg border font-semibold ${
            method === 'pix' ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          Pix
        </button>
        <button
          onClick={() => setMethod('credit_card')}
          className={`px-3 py-1.5 rounded-lg border font-semibold ${
            method === 'credit_card' ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          Cartão de Crédito
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className={`p-4 rounded-2xl border flex flex-col justify-between ${
              selectedPlan.id === p.id
                ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            <div>
              <h4 className="font-bold text-sm">{p.name}</h4>
              {isAssistedFirstChargePending && !p.isCustomPrice ? (
                <div className="mt-2">
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                    1ª mensalidade (taxa única)
                  </p>
                  <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {formatBRL(assistedFirstMonthPrice)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Depois: {formatBRL(p.priceMonthly)}/mês
                  </p>
                </div>
              ) : (
                <p className="text-xl font-extrabold mt-2 tabular-nums">
                  {p.isCustomPrice ? 'Personalizado' : formatBRL(p.priceMonthly)}
                </p>
              )}
              <p className="text-xs text-slate-500 mt-1">
                {p.minSales} a {p.maxSales > 999 ? '999+' : p.maxSales} vendas/mês
              </p>
            </div>
            <button
              disabled={busy}
              onClick={() => {
                setSelectedPlan(p);
                startCheckout(p);
              }}
              className="mt-4 w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {isAssistedFirstChargePending && !p.isCustomPrice
                ? `Pagar 1ª (${formatBRL(assistedFirstMonthPrice)})`
                : p.id === currentPlan.id
                  ? 'Renovar / Pagar'
                  : 'Escolher Plano'}
            </button>
          </div>
        ))}
      </div>

      {checkoutData && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-600 space-y-3 max-w-xl">
          <h4 className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-600" />
            {checkoutData.includesAssistedSetupFee
              ? `1ª Mensalidade + Criação Assistida (${checkoutData.plan.name}) · ${formatBRL(checkoutData.amount)}`
              : `Pagamento ${checkoutData.plan.name} · ${formatBRL(checkoutData.amount)}`}
          </h4>
          {checkoutData.includesAssistedSetupFee && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Cobrança única de implantação inclusa. Próximas faturas mensais: {formatBRL(checkoutData.plan.priceMonthly)}/mês.
            </p>
          )}
          <p className="text-xs text-slate-500 font-mono">Transação: {checkoutData.gatewayTxId}</p>
          {checkoutData.pixCopyPaste && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold">Pix Copia e Cola</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={checkoutData.pixCopyPaste}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono"
                />
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(checkoutData.pixCopyPaste || '');
                    notify('success', 'Código Pix copiado!');
                  }}
                  className="px-3 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          <button
            disabled={busy}
            onClick={confirmWebhookPayment}
            className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" /> Confirmar Pagamento Validado no Servidor
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
          Histórico de Mensalidades
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {payments.length === 0 ? (
            <p className="p-4 text-slate-500">Nenhuma fatura paga registrada até o momento.</p>
          ) : (
            payments.map((pay) => (
              <div key={pay.id} className="p-3.5 flex justify-between items-center">
                <div>
                  <p className="font-bold">
                    {pay.description || `Plano ${pay.planId}`} · {pay.method.toUpperCase()}
                  </p>
                  <p className="text-slate-500">
                    {formatDateTimeBR(pay.paidAt || pay.createdAt)} · {pay.gatewayTxId}
                  </p>
                </div>
                <span className="font-bold tabular-nums text-emerald-600">{formatBRL(pay.amount)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const SettingsBranchesTab: React.FC<{
  store: Store;
  branches: Branch[];
  notifications: StoreNotification[];
  onReload: () => Promise<void>;
}> = ({ store, branches, notifications, onReload }) => {
  const { memberships, selectStore, navigate, platformSettings, notify } = useApp();
  const [branchForm, setBranchForm] = useState({
    name: '',
    city: store.city || '',
    state: store.state || 'SP',
    address: '',
    phone: '',
  });

  const exportStoreJson = () => {
    const blob = new Blob([JSON.stringify({ store, branches, exportedAt: new Date().toISOString() }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lgpd-${store.slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Multi-lojas */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" /> Minhas Lojas ({memberships.length})
            </h3>
            <button
              onClick={() => navigate('/cadastrar-loja')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              + Nova Loja
            </button>
          </div>
          <div className="space-y-2">
            {memberships.map((m) => (
              <button
                key={m.storeId}
                onClick={() => selectStore(m.storeId)}
                className={`w-full p-3 rounded-xl border text-left text-xs flex justify-between items-center ${
                  m.storeId === store.storeId
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 font-bold'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <span>{m.storeName}</span>
                <span className="text-slate-500">{m.storeId === store.storeId ? 'Selecionada' : 'Alternar'}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Filiais */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-bold">Filiais e Unidades ({branches.length})</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveGenericStoreDoc(store.storeId, 'branches', generateId('fil'), {
                ...branchForm,
                isMain: false,
                active: true,
              });
              setBranchForm({ name: '', city: store.city || '', state: store.state || 'SP', address: '', phone: '' });
              await onReload();
              notify('success', 'Filial adicionada!');
            }}
            className="grid grid-cols-2 gap-2"
          >
            <input
              required
              value={branchForm.name}
              onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
              placeholder="Nome da filial *"
              className="col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              required
              value={branchForm.city}
              onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
              placeholder="Cidade"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <select
              value={branchForm.state}
              onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              {BRAZIL_STATES.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
            <input
              required
              value={branchForm.address}
              onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
              placeholder="Endereço completo *"
              className="col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <button type="submit" className="col-span-2 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
              Adicionar Filial
            </button>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {branches.map((b) => (
              <div key={b.id} className="py-2 flex justify-between">
                <span>
                  <strong>{b.name}</strong> · {b.city}/{b.state}
                </span>
                <span className="text-slate-400">{b.isMain ? 'Matriz' : 'Filial'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Notificações & LGPD / Suporte */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <h3 className="text-sm font-bold">Notificações da Loja ({notifications.length})</h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {notifications.map((n) => (
              <div key={n.id} className="py-2.5 flex justify-between items-start gap-2">
                <div>
                  <p className="font-bold">{n.title}</p>
                  <p className="text-slate-500">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    onClick={async () => {
                      await saveGenericStoreDoc(store.storeId, 'notifications', n.id, { read: true });
                      await onReload();
                    }}
                    className="text-emerald-600 font-semibold shrink-0"
                  >
                    Marcar lida
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h3 className="text-sm font-bold">LGPD, Privacidade e Ajuda</h3>
          <p className="text-slate-600 dark:text-slate-300">{platformSettings.privacyPolicy}</p>
          <p className="text-slate-500">
            Suporte oficial: {platformSettings.supportEmail} · WhatsApp: {platformSettings.supportWhatsapp}
          </p>
          <button
            onClick={exportStoreJson}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Exportar Dados da Loja (LGPD)
          </button>
        </div>
      </div>
    </div>
  );
};
