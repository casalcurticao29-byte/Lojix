import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  Package,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { ImagePickerField } from '../components/ImagePickerField';
import { PlatformFooter } from '../components/PlatformBrandUI';
import {
  APP_ICON_URL,
  BRAZIL_STATES,
  COMMERCIAL_SEGMENTS,
  DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  getDefaultLogoForSegment,
  PRODUCT_IMAGE_PRESETS,
  STORE_BANNER_PRESETS,
  STORE_LOGO_PRESETS,
  SUPER_ADMIN_EMAIL,
} from '../constants/commerce';
import { useApp } from '../context/AppContext';
import {
  adminCreateExtraAdmin,
  adminDeleteStore,
  adminProvisionMerchantAndStore,
  adminUpdateStore,
  fetchAdminsList,
  fetchAllStoresForAdmin,
  fetchStorePrivateDetails,
  InitialAdminProductInput,
  savePlan,
  savePlatformSettings,
  sendBroadcast,
} from '../services/firestoreService';
import { Plan, PlatformSettings, Store, StorePrivateDetails } from '../types';
import { buildWhatsAppUrl, daysRemaining, formatBRL, formatDateBR } from '../utils/format';

export const SuperAdminPanel: React.FC = () => {
  const {
    authReady,
    user,
    isSuperAdmin,
    memberships,
    platformSettings,
    plans,
    broadcasts,
    navigate,
    notify,
    enterSupportView,
    configureAdminPassword,
    signInGoogle,
    signInEmail,
    resetPassword,
    logout,
    refreshPlatform,
    refreshUserAndStores,
  } = useApp();

  const [adminLoginEmail, setAdminLoginEmail] = useState(SUPER_ADMIN_EMAIL);
  const [adminLoginPass, setAdminLoginPass] = useState('');
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);

  const [tab, setTab] = useState<'dashboard' | 'stores' | 'new_store' | 'plans' | 'comms' | 'admin_access' | 'settings'>('dashboard');
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [selectedPrivate, setSelectedPrivate] = useState<StorePrivateDetails | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [selectedLogoDraft, setSelectedLogoDraft] = useState('');
  const [selectedBannerDraft, setSelectedBannerDraft] = useState('');
  const [savingStoreEdit, setSavingStoreEdit] = useState(false);
  const [storeEditDraft, setStoreEditDraft] = useState({
    fantasyName: '',
    slug: '',
    segment: COMMERCIAL_SEGMENTS[0].name,
    whatsapp: '',
    city: '',
    state: 'SP',
    neighborhood: '',
    street: '',
    number: '',
    openingHours: '',
    deliveryFee: 0,
    description: '',
    isPublished: true,
    ownerName: '',
    legalName: '',
    cpfCnpj: '',
    ownerEmail: '',
    phone: '',
    cep: '',
  });
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  const [deletingStore, setDeletingStore] = useState(false);

  // Configuração de acesso e senha do Super Administrador
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [savingAdminPass, setSavingAdminPass] = useState(false);
  const [adminsList, setAdminsList] = useState<{ uid: string; email: string; displayName?: string }[]>([]);
  const [extraAdminForm, setExtraAdminForm] = useState({ name: '', email: '', password: '' });
  const [creatingExtraAdmin, setCreatingExtraAdmin] = useState(false);

  // Ficha de cadastro de loja pelo Super Admin (para lojista ou para o próprio ADM)
  const [provisionMode, setProvisionMode] = useState<'merchant' | 'self_admin'>('merchant');
  const [logoCustomized, setLogoCustomized] = useState(false);
  const [creatingStore, setCreatingStore] = useState(false);
  const [provisionResult, setProvisionResult] = useState<{
    store: Store;
    ownerEmail: string;
    tempPassword: string | null;
    addedProductsCount: number;
  } | null>(null);

  const [newStoreForm, setNewStoreForm] = useState({
    ownerName: '',
    ownerEmail: '',
    fantasyName: '',
    legalName: '',
    cpfCnpj: '',
    whatsapp: '',
    phone: '',
    cep: '',
    state: 'SP',
    city: '',
    neighborhood: '',
    street: '',
    number: '',
    complement: '',
    segment: COMMERCIAL_SEGMENTS[0].name,
    planId: 'micro',
    initialStatus: 'trial' as 'trial' | 'active',
    openingHours: 'Seg a Sáb · 08h às 20h',
    deliveryFee: 6,
    description: '',
    logoUrl: getDefaultLogoForSegment(COMMERCIAL_SEGMENTS[0].name),
    bannerUrl: '',
    assistedSetupEnabled: true,
    assistedSetupFirstMonthPrice:
      platformSettings.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  });
  const [initialProducts, setInitialProducts] = useState<InitialAdminProductInput[]>([]);
  const [draftProduct, setDraftProduct] = useState<InitialAdminProductInput>({
    name: '',
    categoryName: 'Destaques',
    costPrice: 0,
    salePrice: 0,
    stock: 10,
    imageUrl: '',
    description: '',
  });

  // Plan editing
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  // Broadcast form
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgType, setMsgType] = useState<'announcement' | 'maintenance' | 'promo'>('announcement');
  const [targetStoreId, setTargetStoreId] = useState('');

  // Settings form
  const [settingsForm, setSettingsForm] = useState<PlatformSettings>(platformSettings);

  useEffect(() => {
    setSettingsForm(platformSettings);
  }, [platformSettings]);

  const loadStores = async () => {
    setLoading(true);
    try {
      const [list, adms] = await Promise.all([
        fetchAllStoresForAdmin(),
        fetchAdminsList().catch(() => []),
      ]);
      setStores(list);
      setAdminsList(adms);
    } catch {
      notify('error', 'Erro ao carregar lojas da plataforma.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      loadStores();
    }
  }, [isSuperAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <Shield className="w-9 h-9 text-emerald-600 mx-auto animate-pulse" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Verificando acesso de Super Administrador...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-4">
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
              Acesso ao Painel Super Admin
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Entre com sua conta administradora para gerenciar lojas, planos e acessos.
            </p>
          </div>

          <button
            type="button"
            disabled={adminAuthBusy}
            onClick={async () => {
              setAdminAuthBusy(true);
              try {
                await signInGoogle('merchant');
              } finally {
                setAdminAuthBusy(false);
              }
            }}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            Entrar com Google (Super Admin)
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span>ou com e-mail e senha</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAdminAuthBusy(true);
              try {
                await signInEmail(adminLoginEmail, adminLoginPass);
              } finally {
                setAdminAuthBusy(false);
              }
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">E-mail do Administrador</label>
              <input
                type="email"
                required
                value={adminLoginEmail}
                onChange={(e) => setAdminLoginEmail(e.target.value)}
                placeholder="admin@seudominio.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Senha</label>
              <input
                type="password"
                required
                minLength={6}
                value={adminLoginPass}
                onChange={(e) => setAdminLoginPass(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={adminAuthBusy}
              className="w-full py-3 rounded-xl bg-slate-900 dark:bg-slate-800 hover:opacity-90 text-white text-sm font-semibold disabled:opacity-50"
            >
              {adminAuthBusy ? 'Entrando...' : 'Entrar no Painel ADM'}
            </button>
          </form>

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() => resetPassword(adminLoginEmail)}
              className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
            >
              Recuperar senha por e-mail
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-slate-500 hover:underline"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) {
    const isUnverifiedMasterAdmin =
      user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() && !user.emailVerified;

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <Shield className="w-10 h-10 text-amber-500 mx-auto" />
          <div>
            <h1 className="text-xl font-bold">
              {isUnverifiedMasterAdmin ? 'Confirmação de E-mail Pendente' : 'Conta sem Acesso Super Admin'}
            </h1>
            <p className="mt-2 text-xs text-slate-500">
              Conectado atualmente como:{' '}
              <strong className="text-slate-800 dark:text-slate-200">{user.email || user.uid}</strong>
            </p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isUnverifiedMasterAdmin
                ? 'Você entrou com e-mail e senha sem confirmar o link de verificação. Entre usando o botão Google abaixo para liberar imediatamente, ou confirme o e-mail enviado.'
                : 'Você está conectado em uma conta de lojista ou cliente (ex: loja teste). Entre com a conta Google ou e-mail/senha de Super Administrador.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={adminAuthBusy}
              onClick={async () => {
                setAdminAuthBusy(true);
                try {
                  await signInGoogle('merchant');
                } finally {
                  setAdminAuthBusy(false);
                }
              }}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              Entrar com Google (Super Admin)
            </button>

            {isUnverifiedMasterAdmin ? (
              <>
                <button
                  type="button"
                  disabled={adminAuthBusy}
                  onClick={async () => {
                    setAdminAuthBusy(true);
                    try {
                      await user.reload();
                      await refreshUserAndStores();
                      notify('info', 'Status da conta atualizado.');
                    } finally {
                      setAdminAuthBusy(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Já confirmei meu e-mail, atualizar
                </button>
                <button
                  type="button"
                  disabled={adminAuthBusy}
                  onClick={async () => {
                    try {
                      await sendEmailVerification(user);
                      notify('success', 'Link de confirmação reenviado para seu e-mail!');
                    } catch {
                      notify('error', 'Aguarde alguns instantes antes de solicitar outro link.');
                    }
                  }}
                  className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Reenviar link de confirmação
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => logout('/admin')}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sair desta conta e usar Login/Senha ADM
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      </div>
    );
  }

  const openStoreDetails = async (store: Store) => {
    setSelectedStore(store);
    setSelectedLogoDraft(store.logoUrl || getDefaultLogoForSegment(store.segment));
    setSelectedBannerDraft(store.bannerUrl || '');
    setStoreEditDraft({
      fantasyName: store.fantasyName,
      slug: store.slug,
      segment: store.segment,
      whatsapp: store.whatsapp || '',
      city: store.city || '',
      state: store.state || 'SP',
      neighborhood: store.neighborhood || '',
      street: store.street || '',
      number: store.number || '',
      openingHours: store.openingHours || '',
      deliveryFee: Number(store.deliveryFee || 0),
      description: store.description || '',
      isPublished: store.isPublished,
      ownerName: '',
      legalName: '',
      cpfCnpj: '',
      ownerEmail: '',
      phone: '',
      cep: '',
    });
    const priv = await fetchStorePrivateDetails(store.storeId);
    setSelectedPrivate(priv);
    setAdminNotes(priv?.adminNotes || '');
    if (priv) {
      setStoreEditDraft((prev) => ({
        ...prev,
        ownerName: priv.ownerName || '',
        legalName: priv.legalName || '',
        cpfCnpj: priv.cpfCnpj || '',
        ownerEmail: priv.ownerEmail || '',
        phone: priv.phone || '',
        cep: priv.cep || '',
      }));
    }
  };

  const handleSaveFullStoreEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    setSavingStoreEdit(true);
    try {
      const storeUpdates: Partial<Store> = {
        fantasyName: storeEditDraft.fantasyName.trim(),
        slug: storeEditDraft.slug.trim(),
        segment: storeEditDraft.segment,
        whatsapp: storeEditDraft.whatsapp.trim(),
        city: storeEditDraft.city.trim(),
        state: storeEditDraft.state,
        neighborhood: storeEditDraft.neighborhood.trim(),
        street: storeEditDraft.street.trim(),
        number: storeEditDraft.number.trim(),
        openingHours: storeEditDraft.openingHours.trim(),
        deliveryFee: Math.max(0, Number(storeEditDraft.deliveryFee || 0)),
        description: storeEditDraft.description.trim(),
        isPublished: storeEditDraft.isPublished,
        logoUrl: selectedLogoDraft || selectedStore.logoUrl,
        bannerUrl: selectedBannerDraft || selectedStore.bannerUrl,
      };
      const privUpdates: Partial<StorePrivateDetails> = {
        ownerName: storeEditDraft.ownerName.trim() || undefined,
        legalName: storeEditDraft.legalName.trim() || undefined,
        cpfCnpj: storeEditDraft.cpfCnpj.trim() || undefined,
        ownerEmail: storeEditDraft.ownerEmail.trim() || undefined,
        phone: storeEditDraft.phone.trim() || undefined,
        cep: storeEditDraft.cep.trim() || undefined,
      };
      await adminUpdateStore(
        selectedStore.storeId,
        storeUpdates,
        adminNotes,
        user.uid,
        user.email || '',
        'ADMIN_EDIT_STORE_FULL',
        privUpdates
      );
      await loadStores();
      await refreshUserAndStores();
      setSelectedStore(null);
      notify('success', `Dados da loja "${storeUpdates.fantasyName}" atualizados!`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao atualizar dados da loja.');
    } finally {
      setSavingStoreEdit(false);
    }
  };

  const handleConfirmDeleteStore = async () => {
    if (!storeToDelete) return;
    setDeletingStore(true);
    try {
      await adminDeleteStore(
        storeToDelete.storeId,
        storeToDelete.fantasyName,
        user.uid,
        user.email || ''
      );
      if (selectedStore?.storeId === storeToDelete.storeId) {
        setSelectedStore(null);
      }
      const deletedName = storeToDelete.fantasyName;
      setStoreToDelete(null);
      await loadStores();
      await refreshUserAndStores();
      notify('success', `Loja "${deletedName}" excluída permanentemente!`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao excluir loja.');
    } finally {
      setDeletingStore(false);
    }
  };

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingStore(true);
    setProvisionResult(null);
    try {
      const result = await adminProvisionMerchantAndStore({
        mode: provisionMode,
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorName: user.displayName || 'Super Administrador',
        ownerName:
          provisionMode === 'self_admin'
            ? newStoreForm.ownerName || user.displayName || 'Administrador'
            : newStoreForm.ownerName,
        ownerEmail: provisionMode === 'self_admin' ? user.email || '' : newStoreForm.ownerEmail,
        fantasyName: newStoreForm.fantasyName,
        legalName: newStoreForm.legalName,
        cpfCnpj: newStoreForm.cpfCnpj,
        whatsapp: newStoreForm.whatsapp,
        phone: newStoreForm.phone,
        cep: newStoreForm.cep,
        state: newStoreForm.state,
        city: newStoreForm.city,
        neighborhood: newStoreForm.neighborhood,
        street: newStoreForm.street,
        number: newStoreForm.number,
        complement: newStoreForm.complement,
        segment: newStoreForm.segment,
        logoUrl: newStoreForm.logoUrl,
        bannerUrl: newStoreForm.bannerUrl || undefined,
        planId: newStoreForm.planId,
        initialStatus: newStoreForm.initialStatus,
        openingHours: newStoreForm.openingHours,
        deliveryFee: Number(newStoreForm.deliveryFee || 0),
        description: newStoreForm.description,
        assistedSetupEnabled: newStoreForm.assistedSetupEnabled,
        assistedSetupFirstMonthPrice: Number(
          newStoreForm.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
        ),
        initialProducts,
      });

      setProvisionResult({
        store: result.store,
        ownerEmail: result.ownerEmail,
        tempPassword: result.tempPassword,
        addedProductsCount: result.addedProductsCount,
      });
      setInitialProducts([]);
      await loadStores();
      await refreshUserAndStores();
      notify(
        'success',
        provisionMode === 'self_admin'
          ? `Sua loja "${result.store.fantasyName}" foi criada e vinculada à sua conta!`
          : `Loja "${result.store.fantasyName}" criada com senha provisória para ${result.ownerEmail}!`
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao cadastrar estabelecimento.');
    } finally {
      setCreatingStore(false);
    }
  };

  const totalStores = stores.length;
  const activeStores = stores.filter((s) => s.status === 'active').length;
  const trialStores = stores.filter((s) => s.status === 'trial').length;
  const suspendedStores = stores.filter((s) => s.status === 'suspended').length;
  const cancelledStores = stores.filter((s) => s.status === 'cancelled').length;
  const totalSalesPlatform = stores.reduce((acc, s) => acc + (s.monthlySalesCount || 0), 0);
  const mrr = stores
    .filter((s) => s.status === 'active')
    .reduce((acc, s) => acc + (plans.find((p) => p.id === s.planId)?.priceMonthly || 0), 0);
  const arr = mrr * 12;

  const segmentCounts = stores.reduce<Record<string, number>>((acc, s) => {
    acc[s.segment] = (acc[s.segment] || 0) + 1;
    return acc;
  }, {});
  const stateCounts = stores.reduce<Record<string, number>>((acc, s) => {
    const key = `${s.city || '—'}/${s.state || '—'}`;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const filteredStores = stores.filter((s) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      s.fantasyName.toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q) ||
      s.slug.toLowerCase().includes(q) ||
      s.storeId.toLowerCase().includes(q)
    );
  });

  const storefrontUrlForProvisioned = provisionResult
    ? `${window.location.origin}/loja/${provisionResult.store.slug}`
    : '';

  const provisionedPlan = provisionResult
    ? plans.find((p) => p.id === provisionResult.store.planId) || plans[0]
    : null;

  const credentialsMessage = provisionResult
    ? [
        `Olá! Sua loja *${provisionResult.store.fantasyName}* já está ativa na plataforma *${platformSettings.platformName}*!`,
        ``,
        `🌐 *App da sua loja para clientes:*`,
        storefrontUrlForProvisioned,
        ``,
        `🔐 *Acesso ao Painel do Lojista:* ${window.location.origin}/entrar`,
        `📧 *E-mail:* ${provisionResult.ownerEmail}`,
        provisionResult.tempPassword
          ? `🔑 *Senha provisória:* ${provisionResult.tempPassword}\n⚠️ *Importante:* Ao fazer o primeiro login, o sistema solicitará a troca desta senha por uma nova senha sua.`
          : '',
        provisionResult.store.assistedSetupEnabled
          ? `\n✨ *Criação Assistida Inclusa:* Nossa equipe preparou sua loja${
              provisionResult.addedProductsCount > 0
                ? ` com ${provisionResult.addedProductsCount} produto(s) cadastrado(s)`
                : ''
            }. Sua *1ª mensalidade* fica por *${formatBRL(
              provisionResult.store.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
            )}* (taxa única cobrada apenas 1 vez) e, após isso, o ${provisionedPlan?.name || 'plano'} segue com o valor normal de *${formatBRL(
              provisionedPlan?.priceMonthly || 0
            )}/mês*.`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0"
              title="Voltar ao início"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={platformSettings.logoUrl || APP_ICON_URL}
              alt={platformSettings.platformName || 'LOJIX'}
              className="w-9 h-9 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold truncate">
                {platformSettings.platformName || 'LOJIX'} · Super Admin
              </h1>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {memberships.length > 0 && (
              <button
                onClick={() => navigate('/painel')}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <StoreIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Minhas Lojas</span>
              </button>
            )}
            <button
              onClick={logout}
              className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 text-xs font-semibold inline-flex items-center gap-1.5"
              title="Sair da conta"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-3 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'dashboard', label: 'Visão Geral', icon: Building2 },
            { id: 'stores', label: 'Lojas', icon: Search },
            { id: 'new_store', label: 'Nova Loja', icon: PlusCircle },
            { id: 'plans', label: 'Planos', icon: Sliders },
            { id: 'comms', label: 'Comunicados', icon: Megaphone },
            { id: 'admin_access', label: 'Login & Senha', icon: Lock },
            { id: 'settings', label: 'Configurações', icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <item.icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {tab === 'dashboard' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total de Lojas', val: totalStores },
                { label: 'Lojas Ativas', val: activeStores },
                { label: 'Em Teste (30d)', val: trialStores },
                { label: 'Suspensas / Canceladas', val: `${suspendedStores} / ${cancelledStores}` },
                { label: 'Vendas na Plataforma (mês)', val: totalSalesPlatform },
                { label: 'MRR (Receita Mensal)', val: formatBRL(mrr) },
                { label: 'ARR (Receita Anual)', val: formatBRL(arr) },
                { label: 'Planos Configurados', val: plans.length },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                  <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpi.val}</p>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold mb-4">Distribuição por Segmento</h2>
                <div className="space-y-3">
                  {Object.entries(segmentCounts).length === 0 ? (
                    <p className="text-xs text-slate-500">Sem lojas cadastradas ainda.</p>
                  ) : (
                    Object.entries(segmentCounts).map(([seg, count]) => (
                      <div key={seg}>
                        <div className="flex justify-between text-xs mb-1">
                          <span>{seg}</span>
                          <span className="font-bold tabular-nums">{count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${Math.round((count / Math.max(1, totalStores)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold mb-4">Distribuição por Cidade / Estado</h2>
                <div className="space-y-2 text-xs">
                  {Object.entries(stateCounts).length === 0 ? (
                    <p className="text-slate-500">Sem dados geográficos ainda.</p>
                  ) : (
                    Object.entries(stateCounts).map(([loc, count]) => (
                      <div
                        key={loc}
                        className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                      >
                        <span>{loc}</span>
                        <span className="font-bold tabular-nums">{count} loja(s)</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'stores' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar loja por nome, cidade ou slug..."
                className="w-full sm:w-96 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setProvisionResult(null);
                    setTab('new_store');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" /> Cadastrar Nova Loja
                </button>
                <button
                  onClick={loadStores}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold"
                >
                  Atualizar lista
                </button>
              </div>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Carregando lojas...</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Loja</th>
                      <th className="py-3 px-4">Segmento</th>
                      <th className="py-3 px-4">Cidade/UF</th>
                      <th className="py-3 px-4">Plano</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Vendas/mês</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredStores.map((st) => (
                      <tr key={st.storeId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={st.logoUrl || getDefaultLogoForSegment(st.segment)}
                              alt={st.fantasyName}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                            <div>
                              <p className="font-semibold">{st.fantasyName}</p>
                              <p className="text-[11px] text-slate-400">/{st.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">{st.segment}</td>
                        <td className="py-3 px-4">
                          {st.city}/{st.state}
                        </td>
                        <td className="py-3 px-4">{st.planId}</td>
                        <td className="py-3 px-4 font-semibold">{st.status}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{st.monthlySalesCount}</td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => openStoreDetails(st)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" /> Editar
                          </button>
                          <button
                            onClick={() => enterSupportView(st)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> Suporte
                          </button>
                          <button
                            onClick={() => setStoreToDelete(st)}
                            className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 font-semibold inline-flex items-center gap-1 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Excluir loja"
                          >
                            <Trash2 className="w-3 h-3" /> Excluir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedStore && (
              <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                <div className="max-w-2xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-h-[90vh] overflow-y-auto space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={selectedLogoDraft || selectedStore.logoUrl || getDefaultLogoForSegment(selectedStore.segment)}
                        alt={selectedStore.fantasyName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                      <div>
                        <h3 className="text-lg font-bold">{selectedStore.fantasyName}</h3>
                        <p className="text-xs text-slate-500">{selectedPrivate?.ownerEmail || selectedStore.slug}</p>
                      </div>
                    </div>
                    <button onClick={() => setSelectedStore(null)} className="text-xs underline">
                      Fechar
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs p-3 rounded-xl bg-slate-50 dark:bg-slate-950">
                    <div>
                      <span className="text-slate-500 block">Status</span>
                      <strong className="uppercase">{selectedStore.status}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Vendas/mês</span>
                      <strong>{selectedStore.monthlySalesCount}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Cadastro</span>
                      <strong>{formatDateBR(selectedStore.createdAt)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Teste termina</span>
                      <strong>
                        {formatDateBR(selectedStore.trialEndsAt)} ({daysRemaining(selectedStore.trialEndsAt)}d)
                      </strong>
                    </div>
                  </div>

                  <form onSubmit={handleSaveFullStoreEdit} className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                      Editar Dados da Loja
                    </h4>

                    <ImagePickerField
                      label="Logotipo da Loja"
                      folder="logos"
                      value={selectedLogoDraft}
                      onChange={setSelectedLogoDraft}
                      presets={STORE_LOGO_PRESETS}
                      helperText="Escolha um ícone da galeria ou envie a logo oficial do estabelecimento."
                    />

                    <ImagePickerField
                      label="Capa da Vitrine da Loja"
                      folder="banners"
                      aspect="landscape"
                      value={selectedBannerDraft}
                      onChange={setSelectedBannerDraft}
                      presets={STORE_BANNER_PRESETS}
                      helperText="Escolha uma capa pronta (Frango Frito, Lanches, Pizzaria...), envie foto ou cole URL."
                    />

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold mb-1">Nome Fantasia *</label>
                        <input
                          required
                          value={storeEditDraft.fantasyName}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, fantasyName: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Link da Vitrine (slug) *</label>
                        <input
                          required
                          value={storeEditDraft.slug}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, slug: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Segmento</label>
                        <select
                          value={storeEditDraft.segment}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, segment: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        >
                          {COMMERCIAL_SEGMENTS.map((seg) => (
                            <option key={seg.name} value={seg.name}>
                              {seg.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">WhatsApp</label>
                        <input
                          value={storeEditDraft.whatsapp}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, whatsapp: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Cidade</label>
                        <input
                          value={storeEditDraft.city}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, city: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold mb-1">UF</label>
                          <select
                            value={storeEditDraft.state}
                            onChange={(e) => setStoreEditDraft({ ...storeEditDraft, state: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                          >
                            {BRAZIL_STATES.map((uf) => (
                              <option key={uf} value={uf}>
                                {uf}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Taxa Entrega (R$)</label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={storeEditDraft.deliveryFee}
                            onChange={(e) =>
                              setStoreEditDraft({ ...storeEditDraft, deliveryFee: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Bairro</label>
                        <input
                          value={storeEditDraft.neighborhood}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, neighborhood: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Horário de Funcionamento</label>
                        <input
                          value={storeEditDraft.openingHours}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, openingHours: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Rua</label>
                        <input
                          value={storeEditDraft.street}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, street: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold mb-1">Número</label>
                          <input
                            value={storeEditDraft.number}
                            onChange={(e) => setStoreEditDraft({ ...storeEditDraft, number: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">CEP</label>
                          <input
                            value={storeEditDraft.cep}
                            onChange={(e) => setStoreEditDraft({ ...storeEditDraft, cep: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Responsável</label>
                        <input
                          value={storeEditDraft.ownerName}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, ownerName: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">CPF / CNPJ</label>
                        <input
                          value={storeEditDraft.cpfCnpj}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, cpfCnpj: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold mb-1">Descrição da Vitrine</label>
                        <input
                          value={storeEditDraft.description}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, description: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <label className="sm:col-span-2 flex items-center gap-2 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={storeEditDraft.isPublished}
                          onChange={(e) => setStoreEditDraft({ ...storeEditDraft, isPublished: e.target.checked })}
                        />
                        <span>Loja visível e publicada na vitrine da plataforma</span>
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Observações Administrativas</label>
                      <textarea
                        rows={2}
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingStoreEdit}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {savingStoreEdit ? 'Salvando alterações...' : 'Salvar Dados Editados da Loja'}
                    </button>
                  </form>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Alterar Plano</label>
                    <select
                      value={selectedStore.planId}
                      onChange={async (e) => {
                        const newPlan = e.target.value;
                        await adminUpdateStore(
                          selectedStore.storeId,
                          { planId: newPlan },
                          undefined,
                          user.uid,
                          user.email || '',
                          'CHANGE_STORE_PLAN'
                        );
                        setSelectedStore({ ...selectedStore, planId: newPlan });
                        loadStores();
                        notify('success', 'Plano atualizado!');
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatBRL(p.priceMonthly)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        Taxa Única de Criação Assistida (1ª Mensalidade)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {selectedStore.assistedSetupEnabled
                          ? selectedStore.assistedSetupFeePaid
                            ? 'Taxa única já quitada — renovações seguem valor normal do plano.'
                            : `Ativa: 1ª mensalidade será ${formatBRL(
                                selectedStore.assistedSetupFirstMonthPrice ??
                                  platformSettings.assistedSetupFirstMonthPrice ??
                                  DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
                              )} (1x).`
                          : 'Não aplicada — loja segue no valor padrão do plano.'}
                      </p>
                    </div>
                    {!selectedStore.assistedSetupFeePaid && (
                      <button
                        type="button"
                        onClick={async () => {
                          const nextEnabled = !selectedStore.assistedSetupEnabled;
                          const feePrice =
                            platformSettings.assistedSetupFirstMonthPrice ??
                            DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE;
                          await adminUpdateStore(
                            selectedStore.storeId,
                            {
                              assistedSetupEnabled: nextEnabled,
                              assistedSetupFirstMonthPrice: feePrice,
                              assistedSetupFeePaid: false,
                            },
                            undefined,
                            user.uid,
                            user.email || '',
                            nextEnabled ? 'ENABLE_ASSISTED_SETUP_FEE' : 'DISABLE_ASSISTED_SETUP_FEE'
                          );
                          setSelectedStore({
                            ...selectedStore,
                            assistedSetupEnabled: nextEnabled,
                            assistedSetupFirstMonthPrice: feePrice,
                            assistedSetupFeePaid: false,
                          });
                          await loadStores();
                          notify(
                            'success',
                            nextEnabled
                              ? `1ª mensalidade de ${formatBRL(feePrice)} aplicada a esta loja!`
                              : 'Taxa única removida; loja seguirá com mensalidade normal.'
                          );
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          selectedStore.assistedSetupEnabled
                            ? 'border border-slate-300 dark:border-slate-700'
                            : 'bg-amber-600 text-white'
                        }`}
                      >
                        {selectedStore.assistedSetupEnabled ? 'Remover Taxa' : 'Aplicar Taxa (1x)'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <button
                      onClick={async () => {
                        await adminUpdateStore(
                          selectedStore.storeId,
                          { status: 'active' },
                          undefined,
                          user.uid,
                          user.email || '',
                          'ACTIVATE_STORE'
                        );
                        setSelectedStore({ ...selectedStore, status: 'active' });
                        loadStores();
                        notify('success', 'Loja ativada.');
                      }}
                      className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5" /> Ativar
                    </button>
                    <button
                      onClick={async () => {
                        await adminUpdateStore(
                          selectedStore.storeId,
                          { status: 'suspended' },
                          undefined,
                          user.uid,
                          user.email || '',
                          'SUSPEND_STORE'
                        );
                        setSelectedStore({ ...selectedStore, status: 'suspended' });
                        loadStores();
                        notify('info', 'Loja suspensa.');
                      }}
                      className="px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <PauseCircle className="w-3.5 h-3.5" /> Suspender
                    </button>
                    <button
                      onClick={async () => {
                        await adminUpdateStore(
                          selectedStore.storeId,
                          { status: 'cancelled' },
                          undefined,
                          user.uid,
                          user.email || '',
                          'CANCEL_STORE'
                        );
                        setSelectedStore({ ...selectedStore, status: 'cancelled' });
                        loadStores();
                        notify('error', 'Assinatura cancelada.');
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancelar Assinatura
                    </button>
                    <button
                      onClick={() => setStoreToDelete(selectedStore)}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir Loja
                    </button>
                  </div>
                </div>
              </div>
            )}

            {storeToDelete && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950 text-red-600 flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold">Excluir loja permanentemente?</h3>
                      <p className="text-xs text-slate-500">{storeToDelete.fantasyName}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Esta ação remove a loja <strong>{storeToDelete.fantasyName}</strong>, seus produtos, categorias, pedidos e vínculos de acesso. Não é possível desfazer.
                  </p>
                  <div className="flex gap-2 justify-end pt-2">
                    <button
                      type="button"
                      disabled={deletingStore}
                      onClick={() => setStoreToDelete(null)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deletingStore}
                      onClick={handleConfirmDeleteStore}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {deletingStore ? 'Excluindo...' : 'Sim, Excluir Loja'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'new_store' && (
          <div className="max-w-4xl space-y-6">
            {provisionResult && (
              <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-600 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={provisionResult.store.logoUrl || getDefaultLogoForSegment(provisionResult.store.segment)}
                      alt={provisionResult.store.fantasyName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover border border-emerald-300"
                    />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Loja Cadastrada com Sucesso
                      </p>
                      <h3 className="text-lg font-extrabold">{provisionResult.store.fantasyName}</h3>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(credentialsMessage);
                        notify('success', 'Dados de acesso copiados!');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar Credenciais
                    </button>
                    {newStoreForm.whatsapp && (
                      <a
                        href={buildWhatsAppUrl(newStoreForm.whatsapp, credentialsMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Enviar Acesso no WhatsApp
                      </a>
                    )}
                    {!provisionResult.tempPassword && (
                      <button
                        type="button"
                        onClick={() => navigate('/painel')}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <StoreIcon className="w-3.5 h-3.5" /> Abrir Painel da Minha Loja
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-slate-500">E-mail de Login</p>
                    <p className="font-bold mt-0.5 break-all">{provisionResult.ownerEmail}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-slate-500">Senha Provisória Automática</p>
                    <p className="font-mono font-extrabold text-sm mt-0.5 text-emerald-700 dark:text-emerald-400">
                      {provisionResult.tempPassword || 'Mesma conta Google do ADM'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-slate-500">App da Loja (Link Vitrine)</p>
                    <p className="font-mono font-semibold mt-0.5 truncate">{storefrontUrlForProvisioned}</p>
                  </div>
                </div>

                {(provisionResult.store.assistedSetupEnabled || provisionResult.addedProductsCount > 0) && (
                  <p className="text-xs text-amber-800 dark:text-amber-200 flex items-center gap-1.5 font-semibold">
                    <Sparkles className="w-4 h-4 shrink-0 text-amber-600" />
                    {provisionResult.addedProductsCount > 0
                      ? `${provisionResult.addedProductsCount} produto(s) cadastrado(s) na vitrine.`
                      : 'Loja criada pelo ADM.'}{' '}
                    {provisionResult.store.assistedSetupEnabled &&
                      `Taxa única configurada: 1ª mensalidade por ${formatBRL(
                        provisionResult.store.assistedSetupFirstMonthPrice ??
                          DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
                      )} (depois valor normal do plano).`}
                  </p>
                )}

                {provisionResult.tempPassword && (
                  <p className="text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 font-medium">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    Esta senha foi gerada automaticamente e exibida apenas agora. No primeiro login do lojista, o sistema exigirá que ele crie uma nova senha pessoal.
                  </p>
                )}
              </div>
            )}

            <form
              onSubmit={handleProvisionSubmit}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6"
            >
              <div>
                <h2 className="text-lg font-extrabold">Ficha de Cadastro de Loja (Super Admin)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cadastre uma loja pronta para um lojista (com e-mail e senha provisória automática) ou crie a sua própria loja vinculada à sua conta ADM.
                </p>
              </div>

              {/* Seletor de tipo de cadastro */}
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setProvisionMode('merchant');
                    setNewStoreForm((prev) => ({ ...prev, assistedSetupEnabled: true }));
                  }}
                  className={`p-4 rounded-xl border-2 text-left transition ${
                    provisionMode === 'merchant'
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-emerald-600" />
                    Cadastrar para um Lojista (E-mail + Senha Automática)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Gera conta de e-mail com senha provisória automática; exige troca de senha no primeiro login.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProvisionMode('self_admin');
                    setNewStoreForm((prev) => ({ ...prev, assistedSetupEnabled: false }));
                  }}
                  className={`p-4 rounded-xl border-2 text-left transition ${
                    provisionMode === 'self_admin'
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold flex items-center gap-1.5">
                    <StoreIcon className="w-4 h-4 text-emerald-600" />
                    Criar Loja para Mim (Conta Super Admin)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Vincula a nova loja diretamente ao seu usuário ({user.email}) para operar pelo Painel da Loja.
                  </p>
                </button>
              </div>

              {/* Taxa única de Criação Assistida pelo ADM */}
              <div className="p-4 rounded-xl border-2 border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStoreForm.assistedSetupEnabled}
                    onChange={(e) =>
                      setNewStoreForm({ ...newStoreForm, assistedSetupEnabled: e.target.checked })
                    }
                    className="mt-0.5 rounded border-amber-400 text-emerald-600"
                  />
                  <div className="flex-1">
                    <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      Cobrar Criação Assistida na 1ª Mensalidade (Loja + Primeiros Produtos) — Taxa Única
                    </p>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
                      Quando marcado, a <strong>1ª mensalidade</strong> desta loja fica por{' '}
                      <strong>{formatBRL(newStoreForm.assistedSetupFirstMonthPrice)}</strong> (cobrada apenas 1 vez). Após o primeiro pagamento, os meses seguintes seguem com o valor normal do plano selecionado.
                    </p>
                  </div>
                </label>
                {newStoreForm.assistedSetupEnabled && (
                  <div className="pl-7 flex flex-wrap items-center gap-3">
                    <label className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                      Valor da 1ª mensalidade (R$):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={newStoreForm.assistedSetupFirstMonthPrice}
                      onChange={(e) =>
                        setNewStoreForm({
                          ...newStoreForm,
                          assistedSetupFirstMonthPrice: Number(e.target.value),
                        })
                      }
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Logotipo da loja */}
              <ImagePickerField
                label="Logotipo da Loja"
                folder="logos"
                value={newStoreForm.logoUrl}
                onChange={(url) => {
                  setLogoCustomized(true);
                  setNewStoreForm({ ...newStoreForm, logoUrl: url });
                }}
                presets={STORE_LOGO_PRESETS}
                helperText="Selecione uma logo pronta do segmento, envie a imagem do lojista ou informe a URL."
              />

              {/* Capa da vitrine */}
              <ImagePickerField
                label="Capa da Vitrine da Loja"
                folder="banners"
                aspect="landscape"
                value={newStoreForm.bannerUrl}
                onChange={(url) => setNewStoreForm({ ...newStoreForm, bannerUrl: url })}
                presets={STORE_BANNER_PRESETS}
                helperText="Opcional: escolha uma capa (Frango Frito, Lanches, Pizzaria...), envie foto ou cole a URL."
              />

              {/* Dados do responsável e identidade da loja */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome do Responsável *</label>
                  <input
                    required
                    value={newStoreForm.ownerName}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, ownerName: e.target.value })}
                    placeholder={provisionMode === 'self_admin' ? user.displayName || 'Seu nome' : 'Nome completo do lojista'}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {provisionMode === 'self_admin' ? 'E-mail da Conta ADM' : 'E-mail de Acesso do Lojista *'}
                  </label>
                  <input
                    type="email"
                    required={provisionMode === 'merchant'}
                    disabled={provisionMode === 'self_admin'}
                    value={provisionMode === 'self_admin' ? user.email || '' : newStoreForm.ownerEmail}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, ownerEmail: e.target.value })}
                    placeholder="lojista@empresa.com.br"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome Fantasia da Loja *</label>
                  <input
                    required
                    value={newStoreForm.fantasyName}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, fantasyName: e.target.value })}
                    placeholder="Ex: Pizzaria Don Napoli"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Razão Social (opcional)</label>
                  <input
                    value={newStoreForm.legalName}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, legalName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">CPF ou CNPJ *</label>
                  <input
                    required
                    value={newStoreForm.cpfCnpj}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, cpfCnpj: e.target.value })}
                    placeholder="000.000.000-00 ou 00.000.000/0001-00"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">WhatsApp da Loja *</label>
                  <input
                    required
                    value={newStoreForm.whatsapp}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, whatsapp: e.target.value })}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Segmento Comercial *</label>
                  <select
                    value={newStoreForm.segment}
                    onChange={(e) => {
                      const seg = e.target.value;
                      setNewStoreForm((prev) => ({
                        ...prev,
                        segment: seg,
                        logoUrl: logoCustomized ? prev.logoUrl : getDefaultLogoForSegment(seg),
                      }));
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    {COMMERCIAL_SEGMENTS.map((seg) => (
                      <option key={seg.name} value={seg.name}>
                        {seg.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Plano</label>
                    <select
                      value={newStoreForm.planId}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, planId: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Status Inicial</label>
                    <select
                      value={newStoreForm.initialStatus}
                      onChange={(e) =>
                        setNewStoreForm({ ...newStoreForm, initialStatus: e.target.value as 'trial' | 'active' })
                      }
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    >
                      <option value="trial">Teste (30 dias)</option>
                      <option value="active">Ativa</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Horário de Funcionamento</label>
                  <input
                    value={newStoreForm.openingHours}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, openingHours: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Taxa de Entrega Padrão (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={newStoreForm.deliveryFee}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, deliveryFee: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Descrição da Loja (Vitrine)</label>
                  <input
                    value={newStoreForm.description}
                    onChange={(e) => setNewStoreForm({ ...newStoreForm, description: e.target.value })}
                    placeholder="Ex: Lanches artesanais e entregas rápidas na região."
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              {/* Endereço */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" /> Endereço Completo do Estabelecimento
                </p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">CEP *</label>
                    <input
                      required
                      value={newStoreForm.cep}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, cep: e.target.value })}
                      placeholder="00000-000"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Estado *</label>
                    <select
                      value={newStoreForm.state}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, state: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    >
                      {BRAZIL_STATES.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Cidade *</label>
                    <input
                      required
                      value={newStoreForm.city}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, city: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Bairro *</label>
                    <input
                      required
                      value={newStoreForm.neighborhood}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, neighborhood: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Logradouro / Rua *</label>
                    <input
                      required
                      value={newStoreForm.street}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, street: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Número *</label>
                    <input
                      required
                      value={newStoreForm.number}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, number: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Complemento</label>
                    <input
                      value={newStoreForm.complement}
                      onChange={(e) => setNewStoreForm({ ...newStoreForm, complement: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Cadastro opcional dos primeiros produtos pelo ADM */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-emerald-600" /> Primeiros Produtos da Loja (opcional — adicionados pelo ADM)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Adicione os produtos iniciais agora para entregar a vitrine pronta para o lojista. Você também poderá completar depois pelo Modo Suporte.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
                  <div className="grid sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold mb-1">Nome do Produto</label>
                      <input
                        value={draftProduct.name}
                        onChange={(e) => setDraftProduct({ ...draftProduct, name: e.target.value })}
                        placeholder="Ex: Combo Burger Especial"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Preço Venda (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={draftProduct.salePrice}
                        onChange={(e) => setDraftProduct({ ...draftProduct, salePrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Estoque Inicial</label>
                      <input
                        type="number"
                        min={0}
                        value={draftProduct.stock}
                        onChange={(e) => setDraftProduct({ ...draftProduct, stock: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Categoria</label>
                      <input
                        value={draftProduct.categoryName || ''}
                        onChange={(e) => setDraftProduct({ ...draftProduct, categoryName: e.target.value })}
                        placeholder="Ex: Combos"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Custo (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={draftProduct.costPrice}
                        onChange={(e) => setDraftProduct({ ...draftProduct, costPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!draftProduct.name.trim()) {
                            notify('error', 'Informe o nome do produto para adicionar.');
                            return;
                          }
                          setInitialProducts((prev) => [...prev, { ...draftProduct }]);
                          setDraftProduct({
                            name: '',
                            categoryName: draftProduct.categoryName || 'Destaques',
                            costPrice: 0,
                            salePrice: 0,
                            stock: 10,
                            imageUrl: '',
                            description: '',
                          });
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <PlusCircle className="w-3.5 h-3.5" /> Adicionar Produto à Lista
                      </button>
                    </div>
                  </div>
                  <ImagePickerField
                    label="Foto do Produto (1 foto por item)"
                    folder="products"
                    value={draftProduct.imageUrl || ''}
                    onChange={(url) => setDraftProduct({ ...draftProduct, imageUrl: url })}
                    presets={PRODUCT_IMAGE_PRESETS}
                  />
                </div>

                {initialProducts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {initialProducts.length} produto(s) na fila para cadastro:
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      {initialProducts.map((p, idx) => (
                        <div
                          key={`${p.name}-${idx}`}
                          className="p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {p.imageUrl && (
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-lg object-cover shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold truncate">{p.name}</p>
                              <p className="text-[11px] text-slate-500">
                                {p.categoryName || 'Destaques'} · {formatBRL(p.salePrice)} · Estoque: {p.stock}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setInitialProducts((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                            aria-label="Remover produto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={creatingStore}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {creatingStore
                  ? 'Provisionando loja e conta de acesso...'
                  : provisionMode === 'self_admin'
                    ? 'Criar Minha Loja ADM Agora'
                    : 'Cadastrar Loja e Gerar E-mail + Senha Automática'}
              </button>
            </form>
          </div>
        )}

        {tab === 'plans' && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((p) => (
              <div
                key={p.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold">{p.name}</h3>
                    <p className="text-lg font-extrabold tabular-nums mt-1">
                      {p.isCustomPrice ? 'Personalizado' : formatBRL(p.priceMonthly)}
                    </p>
                  </div>
                  <button
                    onClick={() => setEditingPlan({ ...p })}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    Editar
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Vendas/mês: {p.minSales} a {p.maxSales} · Teste: {p.trialDays} dias
                </p>
              </div>
            ))}

            {editingPlan && (
              <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await savePlan(editingPlan, user.uid, user.email || '');
                    await refreshPlatform();
                    setEditingPlan(null);
                    notify('success', 'Plano salvo no Firestore!');
                  }}
                  className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
                >
                  <h3 className="text-lg font-bold">Editar {editingPlan.name}</h3>
                  <input
                    value={editingPlan.name}
                    onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                    placeholder="Nome do plano"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs mb-1">Preço Mensal (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editingPlan.priceMonthly}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, priceMonthly: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">Dias de Teste</label>
                      <input
                        type="number"
                        value={editingPlan.trialDays}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, trialDays: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">Vendas Mínimas</label>
                      <input
                        type="number"
                        value={editingPlan.minSales}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, minSales: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1">Vendas Máximas</label>
                      <input
                        type="number"
                        value={editingPlan.maxSales}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, maxSales: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-3">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Salvar Alterações
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPlan(null)}
                      className="px-4 py-2.5 rounded-lg border text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {tab === 'comms' && (
          <div className="grid md:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await sendBroadcast(
                  {
                    title: msgTitle,
                    message: msgBody,
                    type: msgType,
                    targetStoreId: targetStoreId || undefined,
                    createdBy: user.uid,
                  },
                  user.email || ''
                );
                setMsgTitle('');
                setMsgBody('');
                await refreshPlatform();
                notify('success', 'Comunicado enviado aos lojistas!');
              }}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600" /> Enviar Comunicado / Aviso
              </h2>
              <select
                value={msgType}
                onChange={(e) => setMsgType(e.target.value as typeof msgType)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="announcement">Comunicado Geral</option>
                <option value="maintenance">Aviso de Manutenção</option>
                <option value="promo">Campanha Promocional</option>
              </select>
              <select
                value={targetStoreId}
                onChange={(e) => setTargetStoreId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">Todas as lojas da plataforma</option>
                {stores.map((s) => (
                  <option key={s.storeId} value={s.storeId}>
                    Apenas: {s.fantasyName}
                  </option>
                ))}
              </select>
              <input
                required
                value={msgTitle}
                onChange={(e) => setMsgTitle(e.target.value)}
                placeholder="Título do comunicado"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <textarea
                required
                rows={4}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Mensagem para os lojistas..."
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
              >
                Publicar Comunicado
              </button>
            </form>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-base font-bold">Histórico de Comunicados</h2>
              {broadcasts.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum comunicado enviado ainda.</p>
              ) : (
                broadcasts.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <p className="font-bold">{b.title}</p>
                    <p className="text-slate-600 dark:text-slate-300 mt-1">{b.message}</p>
                    <p className="text-slate-400 mt-1">
                      {b.type} · {formatDateBR(b.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'admin_access' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (adminNewPass.length < 6) {
                  notify('error', 'A nova senha deve ter no mínimo 6 caracteres.');
                  return;
                }
                if (adminNewPass !== adminConfirmPass) {
                  notify('error', 'As senhas digitadas não coincidem.');
                  return;
                }
                setSavingAdminPass(true);
                try {
                  const ok = await configureAdminPassword(
                    adminNewPass,
                    adminCurrentPass || undefined
                  );
                  if (ok) {
                    setAdminCurrentPass('');
                    setAdminNewPass('');
                    setAdminConfirmPass('');
                  }
                } finally {
                  setSavingAdminPass(false);
                }
              }}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold">Login e Senha do Super Admin</h2>
                  <p className="text-xs text-slate-500">Conta atual: {user.email}</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <p className="font-semibold">
                  Login por E-mail/Senha:{' '}
                  <span
                    className={
                      user.providerData.some((p) => p.providerId === 'password')
                        ? 'text-emerald-600'
                        : 'text-amber-600'
                    }
                  >
                    {user.providerData.some((p) => p.providerId === 'password')
                      ? 'Configurado'
                      : 'Ainda não definido (atualmente entra com Google)'}
                  </span>
                </p>
                <p className="text-slate-500 text-[11px]">
                  Defina uma senha abaixo para entrar no Painel ADM usando e-mail e senha além do botão Google.
                </p>
              </div>

              {user.providerData.some((p) => p.providerId === 'password') && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Senha atual (opcional se acabou de entrar com Google)
                  </label>
                  <input
                    type="password"
                    value={adminCurrentPass}
                    onChange={(e) => setAdminCurrentPass(e.target.value)}
                    placeholder="Digite sua senha atual se solicitada"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Nova Senha do Administrador *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={adminNewPass}
                  onChange={(e) => setAdminNewPass(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Confirmar Nova Senha *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={adminConfirmPass}
                  onChange={(e) => setAdminConfirmPass(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={savingAdminPass}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {savingAdminPass ? 'Salvando senha...' : 'Salvar Senha do Super Admin'}
                </button>
                {user.email && (
                  <button
                    type="button"
                    onClick={() => resetPassword(user.email || '')}
                    className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    Enviar link por e-mail
                  </button>
                )}
              </div>
            </form>

            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCreatingExtraAdmin(true);
                  try {
                    const res = await adminCreateExtraAdmin({
                      name: extraAdminForm.name,
                      email: extraAdminForm.email,
                      password: extraAdminForm.password,
                      actorUid: user.uid,
                      actorEmail: user.email || '',
                    });
                    setExtraAdminForm({ name: '', email: '', password: '' });
                    await loadStores();
                    notify(
                      'success',
                      `Admin ${res.email} criado! Peça para confirmar o link enviado no e-mail antes do primeiro login.`
                    );
                  } catch (err: unknown) {
                    notify('error', err instanceof Error ? err.message : 'Erro ao adicionar administrador.');
                  } finally {
                    setCreatingExtraAdmin(false);
                  }
                }}
                className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-600" /> Adicionar Outro E-mail Administrador
                </h3>
                <p className="text-[11px] text-slate-500">
                  Cadastre outro e-mail e senha para acessar o Painel Super Admin (o novo e-mail precisará confirmar o link de verificação enviado na caixa de entrada).
                </p>
                <input
                  required
                  value={extraAdminForm.name}
                  onChange={(e) => setExtraAdminForm({ ...extraAdminForm, name: e.target.value })}
                  placeholder="Nome do administrador *"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
                <input
                  type="email"
                  required
                  value={extraAdminForm.email}
                  onChange={(e) => setExtraAdminForm({ ...extraAdminForm, email: e.target.value })}
                  placeholder="Novo e-mail de acesso *"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={extraAdminForm.password}
                  onChange={(e) => setExtraAdminForm({ ...extraAdminForm, password: e.target.value })}
                  placeholder="Senha de acesso (mín. 6 caracteres) *"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                />
                <button
                  type="submit"
                  disabled={creatingExtraAdmin}
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {creatingExtraAdmin ? 'Cadastrando...' : 'Criar Novo Acesso Admin'}
                </button>
              </form>

              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <h3 className="font-bold">Administradores Cadastrados</h3>
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex justify-between">
                  <span className="font-semibold">{SUPER_ADMIN_EMAIL}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">Principal</span>
                </div>
                {adminsList
                  .filter((a) => a.email.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase())
                  .map((adm) => (
                    <div
                      key={adm.uid}
                      className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between"
                    >
                      <span className="font-semibold">{adm.email}</span>
                      <span className="text-slate-500">{adm.displayName || 'Admin'}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await savePlatformSettings(settingsForm, user.email || '', user.uid);
              await refreshPlatform();
              notify('success', 'Identidade visual e configurações da plataforma salvas!');
            }}
            className="max-w-3xl p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h2 className="text-lg font-bold">Identidade Visual e Configurações Gerais</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Nome da Plataforma</label>
                <input
                  required
                  value={settingsForm.platformName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, platformName: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Cor Primária (Hex)</label>
                <input
                  value={settingsForm.primaryColor}
                  onChange={(e) => setSettingsForm({ ...settingsForm, primaryColor: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Slogan</label>
                <input
                  value={settingsForm.slogan}
                  onChange={(e) => setSettingsForm({ ...settingsForm, slogan: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Domínio</label>
                <input
                  value={settingsForm.domain || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, domain: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">WhatsApp de Suporte</label>
                <input
                  value={settingsForm.supportWhatsapp || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, supportWhatsapp: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  1ª Mensalidade com Criação Assistida (R$) — Taxa Única
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={
                    settingsForm.assistedSetupFirstMonthPrice ??
                    DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
                  }
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      assistedSetupFirstMonthPrice: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Aviso de Manutenção (deixe vazio para ocultar)</label>
              <input
                value={settingsForm.maintenanceNotice || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, maintenanceNotice: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Termos de Uso</label>
              <textarea
                rows={4}
                value={settingsForm.termsOfUse || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, termsOfUse: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Política de Privacidade (LGPD)</label>
              <textarea
                rows={4}
                value={settingsForm.privacyPolicy || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, privacyPolicy: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" /> Salvar Configurações Globais
            </button>
          </form>
        )}
        <PlatformFooter compact />
      </main>
    </div>
  );
};
