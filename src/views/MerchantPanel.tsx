import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ClipboardList,
  CreditCard,
  DollarSign,
  ExternalLink,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Package,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Store as StoreIcon,
  Sun,
  Tags,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { PlatformFooter, SupportWhatsAppButton } from '../components/PlatformBrandUI';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { DEFAULT_PLANS } from '../constants/commerce';
import { useApp } from '../context/AppContext';
import {
  fetchCashMovements,
  fetchCashRegisters,
  fetchCategories,
  fetchCollectionList,
  fetchFinancialEntries,
  fetchInventoryMovements,
  fetchOrders,
  fetchProducts,
  fetchSales,
} from '../services/firestoreService';
import {
  Branch,
  CashMovement,
  CashRegister,
  Category,
  Coupon,
  Customer,
  FinancialEntry,
  InventoryMovement,
  Order,
  PaymentRecord,
  Product,
  Purchase,
  Sale,
  StoreMember,
  StoreNotification,
  Subscription,
  Supplier,
} from '../types';
import { CategoriesTab, InventoryTab, ProductsTab } from './merchant/CatalogAndInventory';
import { MerchantDashboardTab, MyStoreTab } from './merchant/MerchantOverviewAndStore';
import {
  EmployeesTab,
  ReportsAiTab,
  SettingsBranchesTab,
  SubscriptionTab,
  SuppliersPurchasesTab,
} from './merchant/OpsReportsSubscription';
import {
  CustomersTab,
  DeliveryCouriersTab,
  MarketingTab,
  OrdersTab,
} from './merchant/OrdersDeliveryAndCrm';
import { CashRegisterTab, FinanceTab, SalesPosTab } from './merchant/PosCashFinance';

type MerchantTabId =
  | 'inicio'
  | 'loja'
  | 'produtos'
  | 'categorias'
  | 'estoque'
  | 'vendas'
  | 'pedidos'
  | 'clientes'
  | 'fornecedores'
  | 'compras'
  | 'financeiro'
  | 'caixa'
  | 'relatorios'
  | 'funcionarios'
  | 'marketing'
  | 'entregas'
  | 'assinatura'
  | 'configuracoes';

export const MerchantPanel: React.FC = () => {
  const {
    authReady,
    user,
    isSuperAdmin,
    memberships,
    activeStore,
    activePermissions,
    activeRoleLabel,
    supportModeStore,
    plans,
    theme,
    toggleTheme,
    navigate,
    selectStore,
    exitSupportView,
    logout,
    notify,
  } = useApp();

  const [tab, setTab] = useState<MerchantTabId>('inicio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [financials, setFinancials] = useState<FinancialEntry[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [members, setMembers] = useState<StoreMember[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<StoreNotification[]>([]);

  const storeId = activeStore?.storeId;
  const isOwner = Boolean(activeStore && user && (activeStore.ownerId === user.uid || supportModeStore));

  const loadAllStoreData = useCallback(async () => {
    if (!storeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        prods,
        cats,
        movs,
        sls,
        ords,
        regs,
        cmovs,
        fins,
        custs,
        sups,
        purs,
        cpns,
        mems,
        brs,
        subs,
        pays,
        ntfs,
      ] = await Promise.all([
        fetchProducts(storeId, false),
        fetchCategories(storeId),
        fetchInventoryMovements(storeId),
        fetchSales(storeId),
        fetchOrders(storeId),
        fetchCashRegisters(storeId),
        fetchCashMovements(storeId),
        fetchFinancialEntries(storeId),
        fetchCollectionList<Customer>(storeId, 'customers'),
        fetchCollectionList<Supplier>(storeId, 'suppliers'),
        fetchCollectionList<Purchase>(storeId, 'purchases'),
        fetchCollectionList<Coupon>(storeId, 'coupons'),
        fetchCollectionList<StoreMember>(storeId, 'members'),
        fetchCollectionList<Branch>(storeId, 'branches'),
        fetchCollectionList<Subscription>(storeId, 'subscriptions', 5),
        fetchCollectionList<PaymentRecord>(storeId, 'payments'),
        fetchCollectionList<StoreNotification>(storeId, 'notifications', 40),
      ]);
      setProducts(prods);
      setCategories(cats);
      setMovements(movs);
      setSales(sls);
      setOrders(ords);
      setRegisters(regs);
      setCashMovements(cmovs);
      setFinancials(fins);
      setCustomers(custs);
      setSuppliers(sups);
      setPurchases(purs);
      setCoupons(cpns);
      setMembers(mems);
      setBranches(brs);
      setSubscriptions(subs);
      setPayments(pays);
      setNotifications(ntfs);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao carregar dados da loja.');
    } finally {
      setLoading(false);
    }
  }, [notify, storeId]);

  useEffect(() => {
    loadAllStoreData();
  }, [loadAllStoreData]);

  const activePlan = useMemo(() => {
    const list = plans.length > 0 ? plans : DEFAULT_PLANS;
    return list.find((p) => p.id === activeStore?.planId) || list[0];
  }, [activeStore?.planId, plans]);

  const navItems: {
    id: MerchantTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    allowed: boolean;
    badge?: number;
  }[] = useMemo(() => {
    const pendingOrd = orders.filter((o) =>
      ['received', 'accepted', 'preparing', 'ready', 'collected', 'on_the_way'].includes(o.status)
    ).length;
    const unreadNotif = notifications.filter((n) => !n.read).length;

    return [
      { id: 'inicio', label: 'Início', icon: Home, allowed: true },
      { id: 'loja', label: 'Minha loja', icon: StoreIcon, allowed: isOwner },
      { id: 'produtos', label: 'Produtos', icon: Package, allowed: activePermissions.canManageProducts },
      { id: 'categorias', label: 'Categorias', icon: Tags, allowed: activePermissions.canManageProducts },
      { id: 'estoque', label: 'Estoque', icon: Boxes, allowed: activePermissions.canManageStock },
      { id: 'vendas', label: 'Vendas (PDV)', icon: ShoppingBag, allowed: activePermissions.canSell },
      {
        id: 'pedidos',
        label: 'Pedidos',
        icon: ClipboardList,
        allowed: activePermissions.canManageOrders,
        badge: pendingOrd > 0 ? pendingOrd : undefined,
      },
      {
        id: 'clientes',
        label: 'Clientes',
        icon: Users,
        allowed: activePermissions.canSell || activePermissions.canManageOrders,
      },
      {
        id: 'fornecedores',
        label: 'Fornecedores',
        icon: Building2,
        allowed: activePermissions.canManageStock || activePermissions.canViewFinance,
      },
      {
        id: 'compras',
        label: 'Compras',
        icon: ClipboardList,
        allowed: activePermissions.canManageStock || activePermissions.canViewFinance,
      },
      { id: 'financeiro', label: 'Financeiro', icon: DollarSign, allowed: activePermissions.canViewFinance },
      { id: 'caixa', label: 'Caixa', icon: Wallet, allowed: activePermissions.canOpenCloseCash },
      { id: 'relatorios', label: 'Relatórios & IA', icon: BarChart3, allowed: activePermissions.canViewReports },
      { id: 'funcionarios', label: 'Funcionários', icon: UserCheck, allowed: activePermissions.canManageEmployees },
      {
        id: 'marketing',
        label: 'Marketing',
        icon: Megaphone,
        allowed: isOwner || activePermissions.canManageProducts,
      },
      {
        id: 'entregas',
        label: 'Entregas & GPS',
        icon: Truck,
        allowed: activePermissions.canDeliver || activePermissions.canManageOrders,
      },
      { id: 'assinatura', label: 'Assinatura', icon: CreditCard, allowed: isOwner },
      {
        id: 'configuracoes',
        label: 'Configurações',
        icon: Settings,
        allowed: isOwner,
        badge: unreadNotif > 0 ? unreadNotif : undefined,
      },
    ];
  }, [activePermissions, isOwner, notifications, orders]);

  const visibleNav = navItems.filter((n) => n.allowed);
  const couriers = members.filter((m) => m.role === 'courier' && m.active);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Carregando painel comercial...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <h1 className="text-lg font-bold">Acesso restrito ao painel da loja</h1>
          <p className="text-sm text-slate-500">Entre com sua conta de lojista ou funcionário para continuar.</p>
          <button
            onClick={() => navigate('/entrar')}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
          >
            Ir para Login
          </button>
        </div>
      </div>
    );
  }

  if (!activeStore) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-lg w-full p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <StoreIcon className="w-10 h-10 text-emerald-600 mx-auto" />
          <h1 className="text-xl font-extrabold">Você ainda não possui uma loja vinculada</h1>
          <p className="text-sm text-slate-500">
            Cadastre seu estabelecimento agora com 30 dias gratuitos ou acesse sua conta de cliente final.
          </p>
          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <button
              onClick={() => navigate('/cadastrar-loja')}
              className="px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
            >
              Cadastrar minha loja grátis
            </button>
            <button
              onClick={() => navigate('/cliente')}
              className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              Área do Cliente
            </button>
            {isSuperAdmin && (
              <button
                onClick={() => navigate('/admin')}
                className="px-5 py-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold"
              >
                Painel Super Admin
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-sm truncate">{activeStore.fantasyName}</span>
            <button
              onClick={() => navigate(`/loja/${activeStore.slug}`)}
              title="Ver vitrine pública"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-600"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            {activeRoleLabel} · {activePlan.name}
          </p>
          {memberships.length > 1 && (
            <select
              value={activeStore.storeId}
              onChange={(e) => selectStore(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              {memberships.map((m) => (
                <option key={m.storeId} value={m.storeId}>
                  {m.storeName}
                </option>
              ))}
            </select>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <SupportWhatsAppButton
            variant="sidebar"
            contextMessage={`Olá! Sou da loja "${activeStore.fantasyName}" na LOJIX e preciso de suporte.`}
          />
          <PWAInstallButton compact />
          <div className="flex gap-2">
            <button
              onClick={toggleTheme}
              className="flex-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Claro' : 'Escuro'}
            </button>
            <button
              onClick={logout}
              className="flex-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-red-600 inline-flex items-center justify-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Sair
            </button>
          </div>
          {isSuperAdmin && !supportModeStore ? (
            <button
              onClick={() => navigate('/admin')}
              className="w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
            >
              Voltar ao Super Admin
            </button>
          ) : !supportModeStore ? (
            <div className="pt-1 space-y-1.5">
              <p className="text-[11px] text-slate-500 truncate px-1" title={user.email || ''}>
                Conta: {user.email}
              </p>
              <button
                onClick={() => logout('/admin')}
                className="w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
              >
                Trocar conta / Painel ADM
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {supportModeStore && (
          <div className="bg-amber-600 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" /> Modo Suporte Super Admin ativo em: {supportModeStore.fantasyName} (ações registradas em auditoria)
            </span>
            <button
              onClick={exitSupportView}
              className="px-3 py-1 rounded-lg bg-white text-amber-800 font-bold"
            >
              Sair do Suporte
            </button>
          </div>
        )}

        {/* Header Mobile / Superior */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              aria-label="Abrir menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-extrabold truncate">
              {visibleNav.find((n) => n.id === tab)?.label || 'Painel da Loja'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && !supportModeStore && (
              <button
                onClick={() => navigate('/admin')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                title="Ir para o Painel Super Admin"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Painel ADM</span>
              </button>
            )}
            <SupportWhatsAppButton
              variant="header"
              contextMessage={`Olá! Sou da loja "${activeStore.fantasyName}" na LOJIX e preciso de suporte.`}
            />
            <button
              onClick={() => setTab('configuracoes')}
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              title="Notificações"
            >
              <Bell className="w-4 h-4" />
              {notifications.some((n) => !n.read) && (
                <span className="w-2 h-2 rounded-full bg-emerald-600 absolute top-1.5 right-1.5" />
              )}
            </button>
            <button
              onClick={toggleTheme}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              title="Alternar tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Sincronizando dados da loja...</div>
          ) : (
            <>
              {tab === 'inicio' && (
                <MerchantDashboardTab
                  store={activeStore}
                  plan={activePlan}
                  products={products}
                  sales={sales}
                  orders={orders}
                  registers={registers}
                  financials={financials}
                  onReload={loadAllStoreData}
                  onJumpTab={(t) => setTab(t as MerchantTabId)}
                />
              )}
              {tab === 'loja' && <MyStoreTab store={activeStore} onReload={loadAllStoreData} />}
              {tab === 'produtos' && (
                <ProductsTab
                  storeId={activeStore.storeId}
                  segment={activeStore.segment}
                  products={products}
                  categories={categories}
                  suppliers={suppliers}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'categorias' && (
                <CategoriesTab
                  storeId={activeStore.storeId}
                  categories={categories}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'estoque' && (
                <InventoryTab
                  store={activeStore}
                  products={products}
                  movements={movements}
                  branches={branches}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'vendas' && (
                <SalesPosTab
                  store={activeStore}
                  plan={activePlan}
                  products={products}
                  customers={customers}
                  sales={sales}
                  registers={registers}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'pedidos' && (
                <OrdersTab
                  store={activeStore}
                  orders={orders}
                  couriers={couriers}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'clientes' && (
                <CustomersTab
                  storeId={activeStore.storeId}
                  customers={customers}
                  onReload={loadAllStoreData}
                />
              )}
              {(tab === 'fornecedores' || tab === 'compras') && (
                <SuppliersPurchasesTab
                  storeId={activeStore.storeId}
                  suppliers={suppliers}
                  purchases={purchases}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'financeiro' && (
                <FinanceTab
                  storeId={activeStore.storeId}
                  sales={sales}
                  entries={financials}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'caixa' && (
                <CashRegisterTab
                  storeId={activeStore.storeId}
                  registers={registers}
                  movements={cashMovements}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'relatorios' && (
                <ReportsAiTab
                  store={activeStore}
                  products={products}
                  sales={sales}
                  orders={orders}
                  financials={financials}
                />
              )}
              {tab === 'funcionarios' && (
                <EmployeesTab store={activeStore} members={members} onReload={loadAllStoreData} />
              )}
              {tab === 'marketing' && (
                <MarketingTab
                  store={activeStore}
                  coupons={coupons}
                  customers={customers}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'entregas' && (
                <DeliveryCouriersTab
                  store={activeStore}
                  orders={orders}
                  members={members}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'assinatura' && (
                <SubscriptionTab
                  store={activeStore}
                  currentPlan={activePlan}
                  subscription={subscriptions[0] || null}
                  payments={payments}
                  onReload={loadAllStoreData}
                />
              )}
              {tab === 'configuracoes' && (
                <SettingsBranchesTab
                  store={activeStore}
                  branches={branches}
                  notifications={notifications}
                  onReload={loadAllStoreData}
                />
              )}
            </>
          )}
          <PlatformFooter
            compact
            supportContext={`Olá! Sou da loja "${activeStore.fantasyName}" na LOJIX e preciso de suporte.`}
          />
        </main>
      </div>

      {/* Barra inferior compacta para celular */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {(
          [
            { id: 'inicio', label: 'Início', icon: Home },
            { id: 'vendas', label: 'PDV', icon: ShoppingBag },
            { id: 'pedidos', label: 'Pedidos', icon: ClipboardList },
            { id: 'produtos', label: 'Produtos', icon: Package },
          ] as { id: MerchantTabId; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center text-[10px] font-semibold ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              {item.label}
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center text-[10px] font-semibold text-slate-500"
        >
          <Menu className="w-4 h-4 mb-0.5" />
          Menu
        </button>
      </nav>

      {/* Drawer Mobile Completo */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex">
          <div className="w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col p-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-bold text-sm truncate">{activeStore.fantasyName}</span>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold ${
                      tab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 truncate px-1">{user.email}</p>
              {isSuperAdmin && !supportModeStore ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/admin');
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5" /> Ir para Painel Super Admin
                </button>
              ) : !supportModeStore ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout('/admin');
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5" /> Trocar conta / Painel ADM
                </button>
              ) : null}
              <button
                onClick={logout}
                className="w-full py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold"
              >
                Sair da Conta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
