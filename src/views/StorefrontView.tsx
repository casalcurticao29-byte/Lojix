import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { COMMERCIAL_SEGMENTS, GENERATED_ASSETS, getDefaultLogoForSegment } from '../constants/commerce';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import {
  createStorefrontOrder,
  fetchCategories,
  fetchProducts,
  fetchStoreBySlug,
} from '../services/firestoreService';
import { Category, Coupon, PaymentMethod, Product, SaleItem, Store } from '../types';
import { buildWhatsAppUrl, formatBRL } from '../utils/format';

interface CartEntry {
  product: Product;
  quantity: number;
  variantLabel?: string;
  notes?: string;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro na entrega',
  debito: 'Cartão de Débito',
  credito: 'Cartão de Crédito',
  transferencia: 'Transferência',
  outros: 'Outros / Vale',
};

export const StorefrontView: React.FC<{ slug: string }> = ({ slug }) => {
  const { user, signInGoogle, navigate, notify } = useApp();
  const [store, setStore] = useState<Store | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout & entrega automática
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNeighborhood, setDeliveryNeighborhood] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [notes, setNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Pós-pedido
  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: string;
    trackingToken: string;
    trackingUrl: string;
  } | null>(null);

  // Detalhe rápido de variações
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null);
  const [chosenVariant, setChosenVariant] = useState('');
  const [itemNote, setItemNote] = useState('');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStoreBySlug(slug)
      .then(async (found) => {
        if (!active) return;
        setStore(found);
        if (found) {
          const allowDelivery = found.deliveryEnabled !== false;
          setDeliveryType(allowDelivery ? 'delivery' : 'pickup');
          setDeliveryCity(found.city || '');

          const firstZone = found.deliveryZones?.[0];
          if (firstZone) {
            setSelectedZoneId(firstZone.id);
            setDeliveryNeighborhood(firstZone.name);
          }

          const accepted = (found.paymentMethods || ['pix', 'dinheiro', 'debito', 'credito']) as PaymentMethod[];
          if (accepted.length > 0) {
            setPaymentMethod(accepted[0]);
          }

          const [cats, prods] = await Promise.all([
            fetchCategories(found.storeId),
            fetchProducts(found.storeId, true),
          ]);
          if (active) {
            setCategories(cats);
            setProducts(prods);
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600 dark:text-slate-300">Carregando app da loja...</p>
      </div>
    );
  }

  if (!store || store.status === 'suspended' || store.status === 'cancelled') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
          <h1 className="text-xl font-bold">Loja não disponível</h1>
          <p className="mt-2 text-sm text-slate-500">
            Este aplicativo da loja não foi encontrado ou está temporariamente indisponível.
          </p>
          <button
            onClick={() => navigate('/')}
            className="mt-5 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
          >
            Voltar ao catálogo LOJIX
          </button>
        </div>
      </div>
    );
  }

  const segInfo = COMMERCIAL_SEGMENTS.find((s) => s.name === store.segment);
  const deliveryEnabled = store.deliveryEnabled !== false;
  const pickupEnabled = store.pickupEnabled !== false;
  const zones = store.deliveryZones || [];
  const selectedZone = zones.find((z) => z.id === selectedZoneId);
  const acceptedPayments = (
    store.paymentMethods && store.paymentMethods.length > 0
      ? store.paymentMethods
      : ['pix', 'dinheiro', 'debito', 'credito']
  ) as PaymentMethod[];

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
    const matchCat = selectedCategory === 'Todas' || p.categoryName === selectedCategory;
    return matchText && matchCat;
  });

  const addToCart = (product: Product, variantLabel?: string, customNote?: string) => {
    setCreatedOrder(null);
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.product.id === product.id && (c.variantLabel || '') === (variantLabel || '')
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1, variantLabel, notes: customNote }];
    });
    notify('success', `${product.name} adicionado ao pedido.`);
  };

  const handleProductAction = (product: Product) => {
    if ((product.variants && product.variants.length > 0) || segInfo?.group === 'food') {
      setVariantModalProduct(product);
      setChosenVariant(product.variants?.[0]?.label || '');
      setItemNote('');
    } else {
      addToCart(product);
    }
  };

  const subtotal = cart.reduce((acc, item) => {
    const price = item.product.promoPrice && item.product.promoPrice > 0 ? item.product.promoPrice : item.product.salePrice;
    return acc + price * item.quantity;
  }, 0);

  const rawDeliveryFee =
    deliveryType === 'delivery' && deliveryEnabled
      ? selectedZone
        ? Number(selectedZone.fee || 0)
        : Number(store.deliveryFee || 0)
      : 0;

  const freeThreshold = Number(store.freeDeliveryMin || 0);
  const deliveryFee =
    deliveryType === 'delivery' && freeThreshold > 0 && subtotal >= freeThreshold && subtotal > 0
      ? 0
      : rawDeliveryFee;

  const couponDiscount = appliedCoupon
    ? appliedCoupon.type === 'percent'
      ? (subtotal * appliedCoupon.value) / 100
      : appliedCoupon.value
    : 0;

  const total = Math.max(0, subtotal + deliveryFee - couponDiscount);
  const totalCount = cart.reduce((a, b) => a + b.quantity, 0);

  const handleZoneChange = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    const z = zones.find((item) => item.id === zoneId);
    if (z) {
      setDeliveryNeighborhood(z.name);
    }
  };

  const handleValidateCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    try {
      const snap = await getDoc(doc(db, 'stores', store.storeId, 'coupons', code));
      if (!snap.exists()) {
        notify('error', 'Cupom não encontrado.');
        return;
      }
      const c = { id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) };
      if (!c.active || subtotal < c.minOrderValue) {
        notify('error', `Cupom inválido ou exige pedido mínimo de ${formatBRL(c.minOrderValue)}.`);
        return;
      }
      setAppliedCoupon(c);
      notify('success', `Cupom ${c.code} aplicado!`);
    } catch {
      notify('error', 'Não foi possível validar o cupom.');
    }
  };

  const handleGetCustomerGPS = () => {
    if (!navigator.geolocation) {
      notify('error', 'Geolocalização não suportada neste dispositivo.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        notify('success', 'Localização GPS capturada para o entregador!');
      },
      () => notify('error', 'Não foi possível obter a localização. Preencha o endereço manualmente.')
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInGoogle('customer');
      return;
    }
    if (cart.length === 0) return;
    if (store.minOrderValue && subtotal < store.minOrderValue) {
      notify('error', `Pedido mínimo desta loja é ${formatBRL(store.minOrderValue)}.`);
      return;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      notify('error', 'Informe o endereço completo para tele-entrega.');
      return;
    }

    setSubmitting(true);
    try {
      const items: SaleItem[] = cart.map((c) => {
        const unitPrice =
          c.product.promoPrice && c.product.promoPrice > 0 ? c.product.promoPrice : c.product.salePrice;
        return {
          productId: c.product.id,
          name: c.product.name,
          quantity: c.quantity,
          unitPrice,
          costPrice: c.product.costPrice,
          variantLabel: c.variantLabel,
          notes: c.notes,
        };
      });

      const res = await createStorefrontOrder({
        store,
        customerUid: user.uid,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        deliveryAddress,
        deliveryNeighborhood: deliveryNeighborhood || selectedZone?.name || '',
        deliveryCity,
        customerLat: customerCoords?.lat,
        customerLng: customerCoords?.lng,
        items,
        deliveryFee,
        discount: couponDiscount,
        paymentMethod,
        changeFor: changeFor ? Number(changeFor) : undefined,
        notes,
        couponCode: appliedCoupon?.code,
      });

      setCreatedOrder(res);
      setCart([]);
      notify('success', `Pedido #${res.orderNumber} enviado para ${store.fantasyName}!`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao finalizar pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      {/* Cabeçalho do App de Pedidos da Loja */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={store.logoUrl || getDefaultLogoForSegment(store.segment)}
              alt={`Logo ${store.fantasyName}`}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold truncate">{store.fantasyName}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                App de Pedidos · {store.segment} · {store.city}/{store.state}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <button
              onClick={() => navigate('/cliente')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold"
            >
              <Package className="w-3.5 h-3.5" /> Meus Pedidos
            </button>
            <button
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Sacola ({totalCount})</span>
              <span className="tabular-nums">· {formatBRL(total)}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner & Informações */}
      <section className="max-w-6xl mx-auto px-4 pt-5 space-y-4">
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="h-44 sm:h-52 w-full relative bg-slate-200 dark:bg-slate-800">
            <img
              src={store.bannerUrl || GENERATED_ASSETS.heroCommerce}
              alt={store.fantasyName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-5">
              <div className="flex items-end gap-4 text-white">
                <img
                  src={store.logoUrl || getDefaultLogoForSegment(store.segment)}
                  alt={`Logo ${store.fantasyName}`}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-white/80 shadow-lg shrink-0 bg-white"
                />
                <div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold">{store.fantasyName}</h2>
                  <p className="text-xs sm:text-sm text-slate-200 mt-1">{store.description}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                {store.street}, {store.number} - {store.neighborhood}, {store.city}/{store.state}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600" />
                {store.openingHours || 'Aberto'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                Aceita: {acceptedPayments.map((m) => PAYMENT_LABELS[m].replace('Cartão de ', '')).join(' · ')}
              </span>
            </div>
            {store.whatsapp && (
              <a
                href={buildWhatsAppUrl(store.whatsapp, `Olá ${store.fantasyName}! Vim pelo App de Pedidos.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp da loja
              </a>
            )}
          </div>
        </div>

        {/* Barra de Escolha Rápida: Tele-entrega (com taxa automática) ou Retirada */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 mr-1">Como deseja receber?</span>
            {deliveryEnabled && (
              <button
                type="button"
                onClick={() => setDeliveryType('delivery')}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                  deliveryType === 'delivery'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <Truck className="w-3.5 h-3.5" /> Tele-entrega ({rawDeliveryFee === 0 ? 'Grátis' : formatBRL(rawDeliveryFee)})
              </button>
            )}
            {pickupEnabled && (
              <button
                type="button"
                onClick={() => setDeliveryType('pickup')}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                  deliveryType === 'pickup'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <StoreIcon className="w-3.5 h-3.5" /> Retirar na loja (Grátis)
              </button>
            )}
          </div>

          {deliveryType === 'delivery' && deliveryEnabled && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {zones.length > 0 ? (
                <>
                  <span className="font-semibold text-slate-500">Seu bairro:</span>
                  <select
                    value={selectedZoneId}
                    onChange={(e) => handleZoneChange(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-semibold"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} · {formatBRL(z.fee)}
                        {z.estimatedMinutes ? ` (~${z.estimatedMinutes} min)` : ''}
                      </option>
                    ))}
                    <option value="">Outro bairro · {formatBRL(store.deliveryFee || 0)}</option>
                  </select>
                </>
              ) : (
                <span className="text-slate-500">
                  Taxa padrão de entrega: <strong className="tabular-nums">{formatBRL(store.deliveryFee || 0)}</strong>
                </span>
              )}
              {freeThreshold > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  · Grátis acima de {formatBRL(freeThreshold)}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Busca e Categorias */}
      <section className="max-w-6xl mx-auto px-4 mt-6">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produtos na loja..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {['Todas', ...categories.map((c) => c.name)].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                  selectedCategory === cat
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Grade de Produtos */}
        {filteredProducts.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
            Nenhum produto disponível nesta categoria no momento.
          </div>
        ) : (
          <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((p) => {
              const effectivePrice = p.promoPrice && p.promoPrice > 0 ? p.promoPrice : p.salePrice;
              const outOfStock = p.stock <= 0 && !store.allowNegativeStock;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative group">
                      <img
                        src={p.imageUrl || segInfo?.sampleImage || GENERATED_ASSETS.heroCommerce}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {p.promoPrice && p.promoPrice > 0 && (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold shadow">
                          Oferta
                        </span>
                      )}
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {p.categoryName || store.segment}
                        {p.brand ? ` · ${p.brand}` : ''}
                      </p>
                      <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">{p.name}</h3>
                      {p.description && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center justify-between gap-3">
                    <div className="tabular-nums">
                      {p.promoPrice && p.promoPrice > 0 && (
                        <p className="text-xs line-through text-slate-400">{formatBRL(p.salePrice)}</p>
                      )}
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {formatBRL(effectivePrice)}
                      </p>
                    </div>
                    <button
                      disabled={outOfStock}
                      onClick={() => handleProductAction(p)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white text-xs font-semibold transition whitespace-nowrap"
                    >
                      {outOfStock ? 'Indisponível' : 'Adicionar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Barra fixa de Sacola no rodapé (mobile e desktop quando há itens) */}
      {cart.length > 0 && !cartOpen && (
        <div className="fixed bottom-4 inset-x-4 z-30 max-w-xl mx-auto">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl flex items-center justify-between text-sm font-bold"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              Ver Sacola ({totalCount} {totalCount === 1 ? 'item' : 'itens'})
            </span>
            <span className="tabular-nums">
              {deliveryType === 'delivery' ? `Entrega + ` : 'Retirada · '}
              {formatBRL(total)}
            </span>
          </button>
        </div>
      )}

      {/* Modal de Variações e Observações */}
      {variantModalProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{variantModalProduct.name}</h3>
              <button onClick={() => setVariantModalProduct(null)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            {variantModalProduct.variants && variantModalProduct.variants.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold mb-2">Selecione a variação:</p>
                <div className="flex flex-wrap gap-2">
                  {variantModalProduct.variants.map((v) => (
                    <button
                      key={v.label}
                      onClick={() => setChosenVariant(v.label)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                        chosenVariant === v.label
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4">
              <label className="block text-xs font-semibold mb-1">Observações / Adicionais</label>
              <input
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="Ex: Sem cebola, tamanho M, embrulho para presente..."
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <button
              onClick={() => {
                addToCart(variantModalProduct, chosenVariant || undefined, itemNote || undefined);
                setVariantModalProduct(null);
              }}
              className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
            >
              Confirmar e adicionar
            </button>
          </div>
        </div>
      )}

      {/* Drawer do Carrinho e Finalização */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full overflow-y-auto p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-lg font-bold">Seu Pedido em {store.fantasyName}</h3>
                <button onClick={() => setCartOpen(false)} className="p-2">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {createdOrder ? (
                <div className="mt-6 p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                  <h4 className="mt-3 text-lg font-bold">Pedido #{createdOrder.orderNumber} recebido!</h4>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Seu link exclusivo de acompanhamento em tempo real foi gerado automaticamente:
                  </p>
                  <div className="mt-3 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono break-all">
                    {createdOrder.trackingUrl}
                  </div>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      onClick={() => {
                        setCartOpen(false);
                        navigate(`/acompanhar/${createdOrder.trackingToken}`);
                      }}
                      className="w-full py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      ACOMPANHE O PEDIDO AGORA
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(createdOrder.trackingUrl);
                        notify('success', 'Link copiado!');
                      }}
                      className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar link
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Sua sacola está vazia. Escolha produtos na vitrine!
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleCheckout} className="mt-4 space-y-4">
                  <div className="space-y-3">
                    {cart.map((c, idx) => {
                      const unit =
                        c.product.promoPrice && c.product.promoPrice > 0
                          ? c.product.promoPrice
                          : c.product.salePrice;
                      return (
                        <div
                          key={`${c.product.id}_${idx}`}
                          className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{c.product.name}</p>
                            {c.variantLabel && <p className="text-xs text-slate-500">{c.variantLabel}</p>}
                            {c.notes && <p className="text-xs text-slate-400">Obs: {c.notes}</p>}
                            <p className="text-xs font-bold tabular-nums mt-0.5">{formatBRL(unit * c.quantity)}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev
                                    .map((it, i) => (i === idx ? { ...it, quantity: it.quantity - 1 } : it))
                                    .filter((it) => it.quantity > 0)
                                )
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-bold tabular-nums">{c.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, quantity: it.quantity + 1 } : it))
                                )
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Cupom */}
                  <div className="flex gap-2">
                    <input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Cupom de desconto"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleValidateCoupon}
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Aplicar
                    </button>
                  </div>

                  {/* Tipo de entrega: Tele-entrega vs Retirada */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold">1. Tipo de pedido</p>
                    <div className="grid grid-cols-2 gap-2">
                      {deliveryEnabled && (
                        <button
                          type="button"
                          onClick={() => setDeliveryType('delivery')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                            deliveryType === 'delivery'
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <Truck className="w-3.5 h-3.5" /> Tele-entrega ({deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)})
                        </button>
                      )}
                      {pickupEnabled && (
                        <button
                          type="button"
                          onClick={() => setDeliveryType('pickup')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                            deliveryType === 'pickup'
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <StoreIcon className="w-3.5 h-3.5" /> Retirar na loja
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <input
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Seu nome completo *"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    <input
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="WhatsApp para receber link ACOMPANHE O PEDIDO *"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    {deliveryType === 'delivery' && (
                      <>
                        {zones.length > 0 && (
                          <div>
                            <label className="block text-xs font-semibold mb-1">
                              Região / Bairro (adiciona entrega automaticamente)
                            </label>
                            <select
                              value={selectedZoneId}
                              onChange={(e) => handleZoneChange(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
                            >
                              {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.name} — {formatBRL(z.fee)}
                                  {z.estimatedMinutes ? ` (~${z.estimatedMinutes} min)` : ''}
                                </option>
                              ))}
                              <option value="">Outro bairro — Taxa padrão ({formatBRL(store.deliveryFee || 0)})</option>
                            </select>
                          </div>
                        )}
                        <input
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Rua, número e complemento *"
                          className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            required
                            value={deliveryNeighborhood}
                            onChange={(e) => setDeliveryNeighborhood(e.target.value)}
                            placeholder="Bairro *"
                            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                          />
                          <button
                            type="button"
                            onClick={handleGetCustomerGPS}
                            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                            {customerCoords ? 'GPS salvo' : 'Marcar GPS'}
                          </button>
                        </div>
                      </>
                    )}

                    {/* Formas de pagamento */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold">2. Forma de pagamento</p>
                      <div className="grid grid-cols-2 gap-2">
                        {acceptedPayments.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPaymentMethod(m)}
                            className={`py-2 px-3 rounded-lg border text-xs font-semibold text-left ${
                              paymentMethod === m
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {PAYMENT_LABELS[m]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {paymentMethod === 'dinheiro' && (
                      <input
                        type="number"
                        value={changeFor}
                        onChange={(e) => setChangeFor(e.target.value)}
                        placeholder="Troco para quanto? (opcional)"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    )}
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Observações do pedido (opcional)"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </form>
              )}
            </div>

            {cart.length > 0 && !createdOrder && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 mt-4">
                <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                  <span>Subtotal</span>
                  <span>{formatBRL(subtotal)}</span>
                </div>
                {deliveryType === 'delivery' && (
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Tele-entrega{selectedZone ? ` (${selectedZone.name})` : ''}
                    </span>
                    <span className={deliveryFee === 0 ? 'text-emerald-600 font-semibold' : ''}>
                      {deliveryFee === 0 ? 'Grátis' : `+ ${formatBRL(deliveryFee)}`}
                    </span>
                  </div>
                )}
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-xs text-emerald-600 tabular-nums">
                    <span>Desconto</span>
                    <span>-{formatBRL(couponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold tabular-nums">
                  <span>Total</span>
                  <span className="text-emerald-600">{formatBRL(total)}</span>
                </div>

                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
                >
                  {!user
                    ? 'Entrar com Google e Finalizar Pedido'
                    : submitting
                      ? 'Enviando pedido...'
                      : 'Confirmar Pedido'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
