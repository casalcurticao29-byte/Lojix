import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CreditCard,
  DollarSign,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../../constants/commerce';
import { useApp } from '../../context/AppContext';
import {
  addCashMovement,
  cancelOrReturnSale,
  closeCashRegister,
  completeSaleTransaction,
  markFinancialPaid,
  openCashRegister,
  saveFinancialEntry,
} from '../../services/firestoreService';
import {
  CashMovement,
  CashRegister,
  Customer,
  FinancialEntry,
  PaymentMethod,
  Plan,
  Product,
  Sale,
  SaleItem,
  Store,
} from '../../types';
import { formatBRL, formatDateBR, formatDateTimeBR } from '../../utils/format';

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Cartão de Débito',
  credito: 'Cartão de Crédito',
  transferencia: 'Transferência',
  outros: 'Outros',
};

export const SalesPosTab: React.FC<{
  store: Store;
  plan: Plan;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  registers: CashRegister[];
  onReload: () => Promise<void>;
}> = ({ store, plan, products, customers, sales, registers, onReload }) => {
  const { user, notify } = useApp();
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [channel, setChannel] = useState<'pdv' | 'manual'>('pdv');
  const [discount, setDiscount] = useState(0);
  const [surcharge, setSurcharge] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [secondMethod, setSecondMethod] = useState<PaymentMethod>('dinheiro');
  const [secondAmount, setSecondAmount] = useState(0);
  const [installments, setInstallments] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [cancelModalSale, setCancelModalSale] = useState<Sale | null>(null);
  const [cancelType, setCancelType] = useState<'cancelled' | 'returned'>('cancelled');
  const [cancelReason, setCancelReason] = useState('');

  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const openRegister = registers.find((r) => r.status === 'open');
  const activeProducts = products.filter((p) => p.active);
  const filteredProducts = activeProducts.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q)
    );
  });

  const subtotal = useMemo(
    () => cart.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0),
    [cart]
  );
  const total = Math.max(0, subtotal - discount + surcharge + deliveryFee);

  const addToCart = (p: Product, variantLabel?: string) => {
    const price = p.promoPrice && p.promoPrice > 0 ? p.promoPrice : p.salePrice;
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.productId === p.id && (c.variantLabel || '') === (variantLabel || '')
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: variantLabel ? `${p.name} (${variantLabel})` : p.name,
          quantity: 1,
          unitPrice: price,
          costPrice: p.costPrice || 0,
          variantLabel,
        },
      ];
    });
  };

  const handleBarcodeCamera = async () => {
    try {
      setScanning(true);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const Detector = (
        window as unknown as {
          BarcodeDetector?: new () => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
        }
      ).BarcodeDetector;
      if (!Detector) {
        notify('info', 'Câmera ativa. Digite o código na busca caso seu navegador não suporte leitura automática.');
        return;
      }
      const detector = new Detector();
      const timer = window.setInterval(async () => {
        if (!videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0) {
            const code = codes[0].rawValue;
            const found = activeProducts.find((p) => p.barcode === code || p.sku === code);
            if (found) {
              addToCart(found);
              notify('success', `${found.name} adicionado ao PDV.`);
            } else {
              setSearch(code);
              notify('info', `Código lido: ${code}`);
            }
            window.clearInterval(timer);
            stream.getTracks().forEach((t) => t.stop());
            setScanning(false);
          }
        } catch {
          // aguarda próximo quadro
        }
      }, 450);
    } catch {
      setScanning(false);
      notify('error', 'Não foi possível abrir a câmera.');
    }
  };

  const handleCompleteSale = async () => {
    if (!user || cart.length === 0) return;
    if (splitEnabled && (secondAmount <= 0 || secondAmount >= total)) {
      notify('error', 'No pagamento combinado, o valor da segunda forma deve ser maior que zero e menor que o total.');
      return;
    }

    setSubmitting(true);
    try {
      const chosenCustomer = customers.find((c) => c.id === customerId);
      const paymentSplit = splitEnabled
        ? [
            { method: paymentMethod, amount: Math.round((total - secondAmount) * 100) / 100 },
            { method: secondMethod, amount: Math.round(secondAmount * 100) / 100 },
          ]
        : undefined;

      const res = await completeSaleTransaction({
        store,
        plan,
        items: cart,
        discount,
        surcharge,
        deliveryFee,
        paymentMethod,
        paymentSplit,
        installments: paymentMethod === 'credito' ? installments : undefined,
        channel,
        customerId: chosenCustomer?.id,
        customerName: chosenCustomer?.name,
        employeeId: user.uid,
        employeeName: user.displayName || user.email || 'Operador',
        openRegisterId: openRegister?.id,
      });

      const createdSaleSnapshot: Sale = {
        id: res.saleId,
        storeId: store.storeId,
        saleNumber: res.saleNumber,
        channel,
        customerId: chosenCustomer?.id,
        customerName: chosenCustomer?.name || 'Consumidor Final',
        employeeId: user.uid,
        employeeName: user.displayName || user.email || 'Operador',
        subtotal,
        discount,
        surcharge,
        deliveryFee,
        total,
        totalCost: cart.reduce((a, b) => a + (b.costPrice || 0) * b.quantity, 0),
        profit: total - cart.reduce((a, b) => a + (b.costPrice || 0) * b.quantity, 0),
        paymentMethod,
        paymentSplit,
        installments: paymentMethod === 'credito' ? installments : undefined,
        status: 'completed',
        items: cart,
        createdAt: new Date(),
      };

      setCart([]);
      setDiscount(0);
      setSurcharge(0);
      setDeliveryFee(0);
      setSecondAmount(0);
      setSplitEnabled(false);
      await onReload();
      setReceiptSale(createdSaleSnapshot);
      notify('success', `Venda ${res.saleNumber} concluída! ${res.limitWarning || ''}`.trim());
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao concluir venda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {!openRegister && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
          Nenhum caixa aberto no momento. Você ainda pode registrar vendas, ou abrir o caixa na aba <strong>Caixa</strong> para conciliar valores automaticamente.
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Catálogo rápido PDV */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    const exact = activeProducts.find(
                      (p) => p.barcode === search.trim() || p.sku?.toLowerCase() === search.trim().toLowerCase()
                    );
                    if (exact) {
                      addToCart(exact);
                      setSearch('');
                    }
                  }
                }}
                placeholder="Buscar produto por nome, SKU ou bipar código de barras..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleBarcodeCamera}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" /> Ler Código
            </button>
          </div>

          {scanning && (
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 relative">
              <video ref={videoRef} className="w-full h-44 object-cover" />
              <button
                type="button"
                onClick={() => setScanning(false)}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs"
              >
                Fechar câmera
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-1">
            {filteredProducts.map((p) => {
              const price = p.promoPrice && p.promoPrice > 0 ? p.promoPrice : p.salePrice;
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-xs text-slate-400">{p.categoryName || 'Geral'}</p>
                    <p className="text-sm font-bold leading-snug mt-0.5 line-clamp-2">{p.name}</p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      Estoque: {p.stock} {p.unit || 'un'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatBRL(price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(p)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    {p.variants && p.variants.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {p.variants.slice(0, 4).map((v) => (
                          <button
                            key={v.label}
                            type="button"
                            onClick={() => addToCart(p, v.label)}
                            className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:border-emerald-500"
                          >
                            + {v.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="sm:col-span-2 xl:col-span-3 p-8 text-center text-xs text-slate-500 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
                Nenhum produto encontrado para o PDV.
              </div>
            )}
          </div>
        </div>

        {/* Carrinho / Cupom de Venda */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-600" /> Frente de Caixa (PDV)
            </h2>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'pdv' | 'manual')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="pdv">Balcão / PDV</option>
              <option value="manual">Venda Manual / Telefone</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cliente (opcional)</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="">Consumidor Final</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `· ${c.phone}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Adicione itens à esquerda para iniciar a venda.
              </p>
            ) : (
              cart.map((item, idx) => (
                <div key={`${item.productId}_${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{item.name}</p>
                    <p className="text-slate-400 tabular-nums">{formatBRL(item.unitPrice)} un</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c))
                            .filter((c) => c.quantity > 0)
                        )
                      }
                      className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      -
                    </button>
                    <span className="w-6 text-center tabular-nums font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c))
                        )
                      }
                      className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Desconto R$</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Acréscimo R$</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={surcharge}
                onChange={(e) => setSurcharge(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Entrega R$</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
          </div>

          {store.deliveryZones && store.deliveryZones.length > 0 && (
            <div className="text-xs">
              <select
                value=""
                onChange={(e) => {
                  const z = store.deliveryZones?.find((item) => item.id === e.target.value);
                  if (z) setDeliveryFee(z.fee);
                }}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                <option value="">Aplicar taxa de entrega cadastrada (opcional)...</option>
                {store.deliveryZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    Tele-entrega {z.name} — {formatBRL(z.fee)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2 text-xs">
            <label className="block font-semibold">Forma de Pagamento Principal</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 px-2 rounded-lg border text-[11px] font-semibold ${
                    paymentMethod === m
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {PAYMENT_METHOD_LABELS[m].replace('Cartão de ', '')}
                </button>
              ))}
            </div>

            {paymentMethod === 'credito' && (
              <div className="flex items-center justify-between pt-1">
                <span>Parcelamento</span>
                <select
                  value={installments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  {[1, 2, 3, 4, 5, 6, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n}x de {formatBRL(total / n)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={splitEnabled}
                onChange={(e) => setSplitEnabled(e.target.checked)}
              />
              <span>Combinar duas formas de pagamento</span>
            </label>

            {splitEnabled && (
              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <select
                  value={secondMethod}
                  onChange={(e) => setSecondMethod(e.target.value as PaymentMethod)}
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                >
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={secondAmount}
                  onChange={(e) => setSecondAmount(Number(e.target.value) || 0)}
                  placeholder="Valor 2ª forma"
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatBRL(subtotal)}</span>
            </div>
            <div className="flex justify-between text-lg font-extrabold">
              <span>Total</span>
              <span className="tabular-nums text-emerald-600">{formatBRL(total)}</span>
            </div>
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCompleteSale}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold"
            >
              {submitting ? 'Processando...' : 'Finalizar Venda'}
            </button>
          </div>
        </div>
      </div>

      {/* Histórico de vendas com comprovante e cancelamento/devolução */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold">Histórico de Vendas</h3>
          <span className="text-xs text-slate-500">{sales.length} registro(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Venda</th>
                <th className="py-2.5 px-4">Data</th>
                <th className="py-2.5 px-4">Cliente / Canal</th>
                <th className="py-2.5 px-4">Pagamento</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4">Situação</th>
                <th className="py-2.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-bold">{s.saleNumber}</td>
                  <td className="py-2.5 px-4 tabular-nums">{formatDateTimeBR(s.createdAt)}</td>
                  <td className="py-2.5 px-4">
                    {s.customerName || 'Consumidor Final'} · {s.channel.toUpperCase()}
                  </td>
                  <td className="py-2.5 px-4">
                    {PAYMENT_METHOD_LABELS[s.paymentMethod]}
                    {s.installments && s.installments > 1 ? ` (${s.installments}x)` : ''}
                  </td>
                  <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatBRL(s.total)}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={
                        s.status === 'completed'
                          ? 'text-emerald-600 font-semibold'
                          : 'text-red-600 font-semibold'
                      }
                    >
                      {s.status === 'completed' ? 'Concluída' : s.status === 'cancelled' ? 'Cancelada' : 'Devolvida'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => setReceiptSale(s)}
                      className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" /> Cupom
                    </button>
                    {s.status === 'completed' && (
                      <button
                        onClick={() => {
                          setCancelModalSale(s);
                          setCancelReason('');
                        }}
                        className="text-xs font-semibold text-red-600 hover:underline inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Cancelar/Devolver
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Comprovante */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-center no-print">
              <h3 className="text-base font-bold">Comprovante de Venda</h3>
              <button onClick={() => setReceiptSale(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 font-mono text-xs space-y-2">
              <div className="text-center border-b border-dashed pb-2">
                <p className="font-bold text-sm">{store.fantasyName}</p>
                <p>
                  {store.city}/{store.state} · {store.whatsapp}
                </p>
                <p>COMPROVANTE NÃO FISCAL · {receiptSale.saleNumber}</p>
              </div>
              <p>Cliente: {receiptSale.customerName || 'Consumidor Final'}</p>
              <p>Atendente: {receiptSale.employeeName}</p>
              <div className="border-y border-dashed py-2 space-y-1">
                {receiptSale.items.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {it.quantity}x {it.name}
                    </span>
                    <span>{formatBRL(it.quantity * it.unitPrice)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL</span>
                <span>{formatBRL(receiptSale.total)}</span>
              </div>
              <p>Pagamento: {PAYMENT_METHOD_LABELS[receiptSale.paymentMethod]}</p>
            </div>
            <button
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold no-print inline-flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" /> Imprimir Comprovante
            </button>
          </div>
        </div>
      )}

      {/* Modal Cancelamento / Devolução com justificativa */}
      {cancelModalSale && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user || !cancelReason.trim()) return;
              try {
                await cancelOrReturnSale(
                  store.storeId,
                  cancelModalSale,
                  cancelType,
                  cancelReason.trim(),
                  user.uid,
                  user.displayName || user.email || 'Operador'
                );
                setCancelModalSale(null);
                await onReload();
                notify('success', 'Operação registrada e estoque estornado.');
              } catch (err: unknown) {
                notify('error', err instanceof Error ? err.message : 'Erro ao estornar venda.');
              }
            }}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Estornar Venda {cancelModalSale.saleNumber}</h3>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCancelType('cancelled')}
                className={`flex-1 py-2 rounded-lg border font-semibold ${
                  cancelType === 'cancelled' ? 'border-red-600 bg-red-50 text-red-700' : 'border-slate-200'
                }`}
              >
                Cancelamento
              </button>
              <button
                type="button"
                onClick={() => setCancelType('returned')}
                className={`flex-1 py-2 rounded-lg border font-semibold ${
                  cancelType === 'returned' ? 'border-amber-600 bg-amber-50 text-amber-700' : 'border-slate-200'
                }`}
              >
                Devolução
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Informe a justificativa obrigatória para o estorno..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancelModalSale(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Voltar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                Confirmar Estorno
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const CashRegisterTab: React.FC<{
  storeId: string;
  registers: CashRegister[];
  movements: CashMovement[];
  onReload: () => Promise<void>;
}> = ({ storeId, registers, movements, onReload }) => {
  const { user, notify } = useApp();
  const [openingBalance, setOpeningBalance] = useState(100);
  const [movType, setMovType] = useState<'sangria' | 'reforco'>('sangria');
  const [movMethod, setMovMethod] = useState<PaymentMethod>('dinheiro');
  const [movAmount, setMovAmount] = useState(0);
  const [movDesc, setMovDesc] = useState('');
  const [countedBalance, setCountedBalance] = useState(0);
  const [closeNotes, setCloseNotes] = useState('');

  const openReg = registers.find((r) => r.status === 'open');

  return (
    <div className="space-y-6">
      {!openReg ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            await openCashRegister(
              storeId,
              Number(openingBalance),
              user.uid,
              user.displayName || user.email || 'Operador'
            );
            await onReload();
            notify('success', 'Caixa aberto com sucesso!');
          }}
          className="max-w-md p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <h2 className="text-base font-bold">Abertura de Caixa</h2>
          <div>
            <label className="block text-xs font-semibold mb-1">Valor Inicial em Dinheiro (Fundo de Troco)</label>
            <input
              type="number"
              step="0.01"
              min={0}
              required
              value={openingBalance}
              onChange={(e) => setOpeningBalance(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
          >
            Abrir Caixa Agora
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Dinheiro Esperado', val: openReg.expectedBalance },
              { label: 'Vendas Dinheiro', val: openReg.cashTotal },
              { label: 'Pix', val: openReg.pixTotal },
              { label: 'Débito', val: openReg.debitTotal },
              { label: 'Crédito', val: openReg.creditTotal },
              { label: 'Transferência', val: openReg.transferTotal },
              { label: 'Outros', val: openReg.otherTotal },
            ].map((c) => (
              <div
                key={c.label}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <p className="text-[11px] text-slate-500">{c.label}</p>
                <p className="mt-1 text-base font-extrabold tabular-nums">{formatBRL(c.val)}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || movAmount <= 0) return;
                await addCashMovement({
                  storeId,
                  registerId: openReg.id,
                  type: movType,
                  paymentMethod: movMethod,
                  amount: Number(movAmount),
                  description: movDesc || (movType === 'sangria' ? 'Retirada de caixa' : 'Reforço de caixa'),
                  operatorId: user.uid,
                  operatorName: user.displayName || user.email || 'Operador',
                });
                setMovAmount(0);
                setMovDesc('');
                await onReload();
                notify('success', 'Movimentação de caixa registrada!');
              }}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-sm font-bold">Sangria / Reforço de Caixa</h3>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as 'sangria' | 'reforco')}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  <option value="sangria">Sangria (Retirada)</option>
                  <option value="reforco">Reforço (Entrada)</option>
                </select>
                <select
                  value={movMethod}
                  onChange={(e) => setMovMethod(e.target.value as PaymentMethod)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                >
                  <option value="dinheiro">Dinheiro</option>
                  <option value="pix">Pix</option>
                  <option value="transferencia">Transferência</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  required
                  value={movAmount}
                  onChange={(e) => setMovAmount(Number(e.target.value))}
                  placeholder="Valor R$"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
                />
                <input
                  required
                  value={movDesc}
                  onChange={(e) => setMovDesc(e.target.value)}
                  placeholder="Motivo / Descrição"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold"
              >
                Lançar no Caixa
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await closeCashRegister(storeId, openReg, Number(countedBalance), closeNotes);
                setCountedBalance(0);
                setCloseNotes('');
                await onReload();
                notify('success', 'Caixa encerrado e conferido!');
              }}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-sm font-bold">Fechamento e Conferência de Caixa</h3>
              <p className="text-xs text-slate-500">
                Esperado em dinheiro: <strong className="tabular-nums">{formatBRL(openReg.expectedBalance)}</strong> · Diferença:{' '}
                <strong
                  className={`tabular-nums ${
                    countedBalance - openReg.expectedBalance === 0
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`}
                >
                  {formatBRL(countedBalance - openReg.expectedBalance)}
                </strong>
              </p>
              <input
                type="number"
                step="0.01"
                required
                value={countedBalance}
                onChange={(e) => setCountedBalance(Number(e.target.value))}
                placeholder="Valor contado na gaveta (R$)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
              />
              <input
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                placeholder="Observações do fechamento"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                Encerrar Caixa Atual
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Histórico de movimentações e caixas */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
            Movimentações do Caixa
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {movements.map((m) => (
              <div key={m.id} className="p-3 flex justify-between items-center">
                <div>
                  <p className="font-semibold">
                    {m.type.toUpperCase()} · {m.description}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {formatDateTimeBR(m.createdAt)} · {m.operatorName}
                  </p>
                </div>
                <span className="font-bold tabular-nums">{formatBRL(m.amount)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
            Caixas Encerrados
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {registers
              .filter((r) => r.status === 'closed')
              .map((r) => (
                <div key={r.id} className="p-3 flex justify-between items-center">
                  <div>
                    <p className="font-semibold">Operador: {r.operatorName}</p>
                    <p className="text-[11px] text-slate-400">
                      Fechado em {formatDateTimeBR(r.closedAt)} · Diferença: {formatBRL(r.difference || 0)}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums">{formatBRL(r.closingBalance || 0)}</span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const FinanceTab: React.FC<{
  storeId: string;
  sales: Sale[];
  entries: FinancialEntry[];
  onReload: () => Promise<void>;
}> = ({ storeId, sales, entries, onReload }) => {
  const { user, notify } = useApp();
  const [filterType, setFilterType] = useState<'all' | 'payable' | 'receivable' | 'expense'>('all');
  const [form, setForm] = useState({
    entryType: 'expense' as FinancialEntry['entryType'],
    description: '',
    category: EXPENSE_CATEGORIES[0],
    partyName: '',
    amount: 0,
    dueDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'pix' as PaymentMethod,
    status: 'pending' as FinancialEntry['status'],
  });

  const validSales = sales.filter((s) => s.status === 'completed');
  const totalSalesRev = validSales.reduce((a, b) => a + b.total, 0);
  const grossProfit = validSales.reduce((a, b) => a + (b.profit || 0), 0);
  const totalOutflows = entries
    .filter((e) => (e.entryType === 'payable' || e.entryType === 'expense') && e.status !== 'cancelled')
    .reduce((a, b) => a + b.amount, 0);
  const totalReceivables = entries
    .filter((e) => e.entryType === 'receivable' && e.status === 'pending')
    .reduce((a, b) => a + b.amount, 0);
  const netProfitEst = grossProfit - totalOutflows;

  const filtered = entries.filter((e) => filterType === 'all' || e.entryType === filterType);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> Receita de Vendas
          </p>
          <p className="mt-1.5 text-xl font-extrabold tabular-nums">{formatBRL(totalSalesRev)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Lucro Bruto Real</p>
          <p className="mt-1.5 text-xl font-extrabold tabular-nums text-emerald-600">{formatBRL(grossProfit)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Despesas & Contas a Pagar</p>
          <p className="mt-1.5 text-xl font-extrabold tabular-nums text-red-600">{formatBRL(totalOutflows)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5" /> Lucro Líquido Estimado
          </p>
          <p className={`mt-1.5 text-xl font-extrabold tabular-nums ${netProfitEst >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {formatBRL(netProfitEst)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">A receber pendente: {formatBRL(totalReceivables)}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            await saveFinancialEntry(storeId, {
              ...form,
              amount: Number(form.amount),
              paidAt: form.status === 'paid' ? new Date().toISOString() : undefined,
              userId: user.uid,
            });
            setForm({ ...form, description: '', partyName: '', amount: 0 });
            await onReload();
            notify('success', 'Lançamento financeiro salvo!');
          }}
          className="lg:col-span-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold">Novo Lançamento Financeiro</h3>
          <select
            value={form.entryType}
            onChange={(e) => setForm({ ...form, entryType: e.target.value as FinancialEntry['entryType'] })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="expense">Despesa Operacional</option>
            <option value="payable">Conta a Pagar</option>
            <option value="receivable">Conta a Receber</option>
          </select>
          <input
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Descrição (ex: Aluguel, Energia, Boleto fornecedor)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              value={form.partyName}
              onChange={(e) => setForm({ ...form, partyName: e.target.value })}
              placeholder="Favorecido / Pagador"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              placeholder="Valor R$"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
            />
            <input
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as FinancialEntry['status'] })}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="pending">Pendente</option>
            <option value="paid">Já Pago / Recebido</option>
          </select>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
          >
            Salvar Lançamento
          </button>
        </form>

        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 justify-between items-center">
            <h3 className="text-sm font-bold">Fluxo de Contas e Despesas</h3>
            <div className="flex gap-1.5 text-xs">
              {[
                { k: 'all', l: 'Todos' },
                { k: 'expense', l: 'Despesas' },
                { k: 'payable', l: 'A Pagar' },
                { k: 'receivable', l: 'A Receber' },
              ].map((t) => (
                <button
                  key={t.k}
                  onClick={() => setFilterType(t.k as typeof filterType)}
                  className={`px-2.5 py-1 rounded-lg border ${
                    filterType === t.k ? 'border-emerald-600 bg-emerald-50 text-emerald-700 font-semibold' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Descrição</th>
                  <th className="py-2.5 px-4">Tipo / Categoria</th>
                  <th className="py-2.5 px-4">Vencimento</th>
                  <th className="py-2.5 px-4 text-right">Valor</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold">{f.description}</p>
                      {f.partyName && <p className="text-[11px] text-slate-400">{f.partyName}</p>}
                    </td>
                    <td className="py-2.5 px-4">
                      {f.entryType === 'payable' ? 'A Pagar' : f.entryType === 'receivable' ? 'A Receber' : 'Despesa'} ·{' '}
                      {f.category}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">{formatDateBR(f.dueDate)}</td>
                    <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatBRL(f.amount)}</td>
                    <td className="py-2.5 px-4">
                      <span className={f.status === 'paid' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                        {f.status === 'paid' ? 'Quitado' : 'Pendente'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {f.status !== 'paid' && (
                        <button
                          onClick={async () => {
                            await markFinancialPaid(storeId, f.id);
                            await onReload();
                            notify('success', 'Lançamento marcado como quitado.');
                          }}
                          className="text-emerald-600 font-semibold hover:underline"
                        >
                          Baixar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
