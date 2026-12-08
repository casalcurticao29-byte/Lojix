import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  MapPin,
  Moon,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store as StoreIcon,
  Sun,
  TrendingUp,
  Truck,
} from 'lucide-react';
import {
  ADMIN_SUPPORT_WHATSAPP,
  APP_ICON_URL,
  BRAZIL_STATES,
  COMMERCIAL_SEGMENTS,
  DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  GENERATED_ASSETS,
  getDefaultLogoForSegment,
  STORE_BANNER_PRESETS,
  STORE_LOGO_PRESETS,
} from '../constants/commerce';
import { useApp } from '../context/AppContext';
import { createStoreFull, fetchPublishedStores } from '../services/firestoreService';
import { Store } from '../types';
import { buildWhatsAppUrl, formatBRL } from '../utils/format';
import { ImagePickerField } from '../components/ImagePickerField';
import { PlatformFooter, SupportWhatsAppButton } from '../components/PlatformBrandUI';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const LandingView: React.FC = () => {
  const {
    user,
    isSuperAdmin,
    memberships,
    platformSettings,
    plans,
    theme,
    toggleTheme,
    navigate,
    logout,
  } = useApp();

  const [stores, setStores] = useState<Store[]>([]);
  const [loadingStores, setLoadingStores] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('Todos');
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublishedStores()
      .then((list) => {
        if (active) setStores(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingStores(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredStores = stores.filter((s) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.fantasyName.toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q) ||
      s.segment.toLowerCase().includes(q);
    const matchesSeg = segmentFilter === 'Todos' || s.segment === segmentFilter;
    return matchesSearch && matchesSeg;
  });

  const handlePrimaryCTA = () => {
    if (!user) {
      navigate('/entrar');
    } else if (isSuperAdmin) {
      navigate('/admin');
    } else if (memberships.length > 0) {
      navigate('/painel');
    } else {
      navigate('/cadastrar-loja');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: exatamente 3 zonas */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src={platformSettings.logoUrl || APP_ICON_URL}
              alt={platformSettings.platformName || 'LOJIX'}
              className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-sm"
            />
            <span>{platformSettings.platformName || 'LOJIX'}</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#lojas" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
              Lojas
            </a>
            <a href="#recursos" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
              Recursos
            </a>
            <a href="#planos" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
              Planos
            </a>
            {user && (
              <button
                onClick={() => navigate('/cliente')}
                className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0"
              >
                Meus Pedidos
              </button>
            )}
            {isSuperAdmin && (
              <button
                onClick={() => navigate('/admin')}
                className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Super Admin
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isSuperAdmin && (
              <button
                onClick={() => navigate('/admin')}
                className="md:hidden px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Painel ADM
              </button>
            )}
            <SupportWhatsAppButton variant="header" />
            <button
              onClick={toggleTheme}
              aria-label="Alternar tema claro ou escuro"
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={handlePrimaryCTA}
              className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition whitespace-nowrap shrink-0"
            >
              {!user
                ? 'Entrar / Abrir Loja'
                : isSuperAdmin
                  ? 'Painel ADM'
                  : memberships.length > 0
                    ? 'Acessar Painel'
                    : 'Criar Minha Loja'}
            </button>
          </div>
        </div>
      </header>

      {platformSettings.maintenanceNotice && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 px-4 py-2.5 text-center text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          {platformSettings.maintenanceNotice}
        </div>
      )}

      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-12">
        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-4">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              Plataforma SaaS para o comércio brasileiro · 30 dias grátis
            </p>
            <h1 className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {platformSettings.slogan}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              PDV presencial, loja virtual exclusiva, controle de estoque transacional, caixa diário,
              financeiro e entregas com rastreamento ao vivo — sem cobrar comissão sobre as suas vendas.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={() => navigate(user ? '/cadastrar-loja' : '/entrar')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition whitespace-nowrap shrink-0"
              >
                Começar 30 dias grátis
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#lojas"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-900 transition whitespace-nowrap shrink-0"
              >
                Explorar lojas vitrine
              </a>
              <PWAInstallButton />
            </div>

            {user && (
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>Conectado como {user.email}</span>
                <span aria-hidden="true">·</span>
                <button onClick={() => navigate('/cliente')} className="underline hover:text-slate-900 dark:hover:text-white">
                  Área do cliente
                </button>
                <span aria-hidden="true">·</span>
                <button onClick={() => navigate('/admin')} className="underline hover:text-slate-900 dark:hover:text-white">
                  Painel ADM
                </button>
                <span aria-hidden="true">·</span>
                <button onClick={logout} className="underline hover:text-red-600">
                  Sair
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
              <img
                src={GENERATED_ASSETS.heroCommerce}
                alt="Comerciante operando ponto de venda LOJIX"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Faixa de indicadores abaixo do Hero */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-slate-200 dark:border-slate-800 py-6">
          <div>
            <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">0%</p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">Comissão sobre suas vendas</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">30 dias</p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">Período gratuito sem cartão</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">R$ 14,99</p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">Mensalidade inicial acessível</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">21</p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">Segmentos comerciais adaptados</p>
          </div>
        </div>
      </section>

      {/* Vitrine de Lojas Publicadas */}
      <section id="lojas" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Lojas Virtuais na Plataforma
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Compre diretamente de pequenos e médios negócios locais e acompanhe a entrega em tempo real.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar loja ou cidade..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="Todos">Todos os segmentos</option>
              {COMMERCIAL_SEGMENTS.map((seg) => (
                <option key={seg.name} value={seg.name}>
                  {seg.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingStores ? (
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredStores.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
            <StoreIcon className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="mt-3 text-base font-bold">Nenhuma loja publicada encontrada ainda</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Cadastre a primeira loja agora mesmo em menos de 2 minutos com 30 dias gratuitos.
            </p>
            <button
              onClick={() => navigate(user ? '/cadastrar-loja' : '/entrar')}
              className="mt-5 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              Cadastrar minha loja
            </button>
          </div>
        ) : (
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStores.map((store) => (
              <button
                key={store.storeId}
                onClick={() => navigate(`/loja/${store.slug}`)}
                className="group text-left rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 transition flex flex-col"
              >
                <div className="h-40 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <img
                    src={store.bannerUrl || GENERATED_ASSETS.heroCommerce}
                    alt={store.fantasyName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start gap-3">
                      <img
                        src={store.logoUrl || getDefaultLogoForSegment(store.segment)}
                        alt={`Logo ${store.fantasyName}`}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span>{store.segment}</span>
                          {store.city && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>
                                {store.city}/{store.state}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white truncate">
                          {store.fantasyName}
                        </h3>
                      </div>
                    </div>
                    <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {store.description || `Vitrine oficial de ${store.fantasyName}`}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>{store.deliveryEnabled !== false ? 'Tele-entrega e Retirada' : 'Retirada na loja'}</span>
                    <span className="inline-flex items-center gap-1">
                      Abrir App da Loja <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recursos Principais */}
      <section id="recursos" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Tudo que seu estabelecimento precisa em um único sistema
        </h2>
        <div className="mt-8 grid md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <ShoppingBag className="w-6 h-6 text-emerald-600" />
            <h3 className="mt-4 text-lg font-bold">PDV, Estoque e Caixa Diário</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Venda no balcão ou celular com leitura de código de barras, baixa automática de estoque
              transacional e conferência separada de Dinheiro, Pix e Cartões.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <Truck className="w-6 h-6 text-emerald-600" />
            <h3 className="mt-4 text-lg font-bold">Delivery com Rastreamento ao Vivo</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ao mudar o pedido para A CAMINHO, o sistema gera automaticamente o link ACOMPANHE O PEDIDO
              para enviar no WhatsApp com trajeto e previsão em tempo real.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <TrendingUp className="w-6 h-6 text-emerald-600" />
            <h3 className="mt-4 text-lg font-bold">Financeiro, Filiais e IA Gemini</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Controle contas a pagar, receber, lucro líquido real e consulte o assistente inteligente
              para decisões rápidas baseadas nos dados reais da sua loja.
            </p>
          </div>
        </div>
      </section>

      {/* Planos Comerciais */}
      <section id="planos" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Planos transparentes, sem comissão por venda
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Todos os estabelecimentos começam com 30 dias gratuitos. Sem taxa de adesão e sem cobrança automática sem autorização.
          </p>
        </div>

        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {plans.filter((p) => p.isActive).map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {plan.isCustomPrice ? 'Sob consulta' : formatBRL(plan.priceMonthly)}
                  {!plan.isCustomPrice && (
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> /mês</span>
                  )}
                </p>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  {plan.maxSales >= 99999
                    ? `Acima de ${plan.minSales - 1} vendas concluídas/mês`
                    : `${plan.minSales} a ${plan.maxSales} vendas concluídas/mês`}
                </p>
                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>0% de comissão sobre vendas</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Loja virtual e PDV completo</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{plan.trialDays} dias gratuitos iniciais</span>
                  </li>
                </ul>
              </div>
              <button
                onClick={() => navigate(user ? '/cadastrar-loja' : '/entrar')}
                className="mt-6 w-full py-2.5 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 transition"
              >
                Iniciar teste grátis
              </button>
            </div>
          ))}
        </div>

        {/* Criação Assistida pela Equipe */}
        <div className="mt-8 rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Implantação VIP · Taxa única apenas na 1ª mensalidade
            </p>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Nossa equipe cria a sua loja do jeito que você precisa — 1ª mensalidade por{' '}
              <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatBRL(
                  platformSettings.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
                )}
              </span>
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Não quer perder tempo configurando catálogo, logotipo e taxas de entrega? O administrador cria a sua loja e adiciona os seus primeiros produtos para você começar a vender hoje mesmo. Essa taxa é cobrada <strong>apenas 1 vez</strong>; após o primeiro mês, o plano segue com os valores normais acima.
            </p>
          </div>
          <a
            href={buildWhatsAppUrl(
              platformSettings.supportWhatsapp || ADMIN_SUPPORT_WHATSAPP,
              `Olá! Quero que a equipe crie a minha loja na ${platformSettings.platformName || 'LOJIX'} com os primeiros produtos (1ª mensalidade de ${formatBRL(
                platformSettings.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE
              )}).`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition whitespace-nowrap shrink-0 shadow-sm"
          >
            Solicitar Criação Assistida
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      <PlatformFooter
        onOpenTerms={() => setLegalModal('terms')}
        onOpenPrivacy={() => setLegalModal('privacy')}
      />
      <div className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-3 text-center">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white underline"
        >
          Acesso Administrativo (Super Admin)
        </button>
      </div>
      <SupportWhatsAppButton variant="floating" />

      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-lg font-bold">
              {legalModal === 'terms' ? 'Termos de Uso' : 'Política de Privacidade e LGPD'}
            </h3>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed max-h-80 overflow-y-auto">
              {legalModal === 'terms' ? platformSettings.termsOfUse : platformSettings.privacyPolicy}
            </p>
            <button
              onClick={() => setLegalModal(null)}
              className="mt-5 w-full py-2.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-sm font-semibold"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const AuthView: React.FC = () => {
  const { authReady, signInGoogle, signInEmail, registerEmail, resetPassword, logout, navigate, notify, user, userProfile, memberships, isSuperAdmin, platformSettings } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [role, setRole] = useState<'merchant' | 'customer' | 'admin'>('merchant');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authReady || !user || userProfile?.mustChangePassword) return;
    if (isSuperAdmin) {
      navigate('/admin');
      return;
    }
    if (role === 'admin') {
      return;
    }
    if (user.emailVerified || userProfile?.provisionedByAdmin || memberships.length > 0) {
      if (memberships.length > 0) {
        navigate('/painel');
      } else if (role === 'customer') {
        navigate('/cliente');
      } else if (role === 'merchant') {
        navigate('/cadastrar-loja');
      }
    }
  }, [authReady, user, userProfile, isSuperAdmin, memberships.length, navigate, role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInEmail(email, password);
      } else if (mode === 'register') {
        if (role === 'admin') {
          notify('error', 'Novos administradores devem ser cadastrados dentro do Painel ADM.');
          setMode('login');
          setBusy(false);
          return;
        }
        if (password.length < 6 || password !== confirmPass) {
          setBusy(false);
          return;
        }
        const created = await registerEmail(name, email, password, role);
        if (created && role === 'merchant') {
          navigate('/cadastrar-loja');
        } else if (created) {
          navigate('/cliente');
        }
      } else {
        await resetPassword(email);
        setMode('login');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 text-lg font-extrabold text-slate-900 dark:text-white"
          >
            <img
              src={platformSettings.logoUrl || APP_ICON_URL}
              alt={platformSettings.platformName || 'LOJIX'}
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span>{platformSettings.platformName || 'LOJIX'}</span>
          </button>
          <button onClick={() => navigate('/')} className="text-xs text-slate-500 hover:underline">
            Voltar ao início
          </button>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
          {mode === 'login' ? 'Acessar conta' : mode === 'register' ? 'Criar conta' : 'Recuperar senha'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Entre rapidamente com sua conta Google ou utilize e-mail e senha.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setRole('merchant')}
            className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'merchant'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Lojista / Equipe
          </button>
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'customer'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Cliente
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('admin');
              if (mode === 'register') setMode('login');
            }}
            className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'admin'
                ? 'bg-slate-900 text-white dark:bg-emerald-600 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Super Admin
          </button>
        </div>

        {role === 'admin' && user && !isSuperAdmin && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs space-y-2">
            <p className="text-amber-900 dark:text-amber-200">
              Você está conectado como <strong>{user.email}</strong> (conta sem permissão ADM).
            </p>
            <button
              type="button"
              onClick={() => logout('/admin')}
              className="w-full py-2 rounded-lg bg-slate-900 text-white font-semibold"
            >
              Sair e entrar no Painel ADM
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const u = await signInGoogle(role === 'customer' ? 'customer' : 'merchant');
              if (u && role === 'admin' && u.email?.toLowerCase() !== 'casalcurticao29@gmail.com') {
                notify('info', 'Verificando permissão de Super Administrador...');
              }
            } finally {
              setBusy(false);
            }
          }}
          className="mt-5 w-full py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Continuar com Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          <span>ou com e-mail</span>
          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome completo
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              E-mail
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@empresa.com.br"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Confirmar senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Repita a senha"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              {confirmPass && password !== confirmPass && (
                <p className="text-xs text-red-600 mt-1">As senhas não coincidem.</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition disabled:opacity-50"
          >
            {busy
              ? 'Processando...'
              : mode === 'login'
                ? 'Entrar'
                : mode === 'register'
                  ? 'Criar conta'
                  : 'Enviar link de recuperação'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              {role !== 'admin' ? (
                <button onClick={() => setMode('register')} className="hover:underline font-medium">
                  Não tem conta? Cadastre-se
                </button>
              ) : (
                <span className="text-[11px] text-slate-500">Acesso exclusivo do Super Administrador</span>
              )}
              <button onClick={() => setMode('reset')} className="hover:underline">
                Esqueci a senha
              </button>
            </>
          ) : (
            <button onClick={() => setMode('login')} className="hover:underline font-medium">
              Já possui conta? Entrar
            </button>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Desenvolvedor: Fabricio Nogueira · APP Licenciado</span>
          <SupportWhatsAppButton variant="footer" />
        </div>
      </div>
      <SupportWhatsAppButton variant="floating" />
    </div>
  );
};

export const StoreRegistrationView: React.FC = () => {
  const { user, userProfile, signInGoogle, refreshUserAndStores, navigate, notify, platformSettings } = useApp();
  const [busy, setBusy] = useState(false);
  const [logoCustomized, setLogoCustomized] = useState(false);

  const [form, setForm] = useState({
    ownerName: user?.displayName || '',
    ownerEmail: user?.email || '',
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
    logoUrl: getDefaultLogoForSegment(COMMERCIAL_SEGMENTS[0].name),
    bannerUrl: GENERATED_ASSETS.bannerGastronomia as string,
  });

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        ownerName: prev.ownerName || user.displayName || '',
        ownerEmail: prev.ownerEmail || user.email || '',
      }));
    }
  }, [user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify('info', 'Faça login com Google primeiro para vincular sua loja.');
      return;
    }
    if (!user.emailVerified && !userProfile?.provisionedByAdmin) {
      notify('error', 'Confirme seu e-mail antes de criar o estabelecimento.');
      return;
    }
    setBusy(true);
    try {
      const created = await createStoreFull({
        ownerUid: user.uid,
        ownerName: form.ownerName,
        ownerEmail: form.ownerEmail || user.email || '',
        fantasyName: form.fantasyName,
        legalName: form.legalName,
        cpfCnpj: form.cpfCnpj,
        whatsapp: form.whatsapp,
        phone: form.phone,
        cep: form.cep,
        state: form.state,
        city: form.city,
        neighborhood: form.neighborhood,
        street: form.street,
        number: form.number,
        complement: form.complement,
        segment: form.segment,
        logoUrl: form.logoUrl,
        bannerUrl: form.bannerUrl,
      });
      localStorage.setItem('multilojas_active_store', created.storeId);
      await refreshUserAndStores();
      notify('success', `Loja "${created.fantasyName}" criada com 30 dias gratuitos!`);
      navigate('/painel');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao cadastrar loja.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 text-lg font-extrabold"
          >
            <img
              src={platformSettings.logoUrl || APP_ICON_URL}
              alt={platformSettings.platformName || 'LOJIX'}
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span>{platformSettings.platformName || 'LOJIX'}</span>
          </button>
          <button
            onClick={() => navigate('/painel')}
            className="text-sm text-slate-600 dark:text-slate-300 hover:underline"
          >
            Voltar ao painel
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Building2 className="w-6 h-6 text-emerald-600" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Cadastrar Estabelecimento
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                30 dias gratuitos · Endereço virtual exclusivo · Adaptação automática ao segmento
              </p>
            </div>
          </div>

          {!user ? (
            <div className="mt-6 p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Autentique sua conta de proprietário para gerar sua loja com segurança.
              </p>
              <button
                onClick={() => signInGoogle('merchant')}
                className="mt-3 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                Autenticar com Google
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="mt-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome completo do responsável *</label>
                  <input
                    required
                    value={form.ownerName}
                    onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome fantasia da loja *</label>
                  <input
                    required
                    value={form.fantasyName}
                    onChange={(e) => setForm({ ...form, fantasyName: e.target.value })}
                    placeholder="Ex: Burger da Praça"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Razão social (opcional)</label>
                  <input
                    value={form.legalName}
                    onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">CPF ou CNPJ *</label>
                  <input
                    required
                    value={form.cpfCnpj}
                    onChange={(e) => setForm({ ...form, cpfCnpj: e.target.value })}
                    placeholder="000.000.000-00 ou 00.000.000/0001-00"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={form.ownerEmail}
                    onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">WhatsApp *</label>
                  <input
                    required
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Telefone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Segmento comercial *</label>
                  <select
                    value={form.segment}
                    onChange={(e) => {
                      const seg = e.target.value;
                      setForm((prev) => ({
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
              </div>

              <ImagePickerField
                label="Escolha a Logo da Sua Loja"
                folder="logos"
                value={form.logoUrl}
                onChange={(url) => {
                  setLogoCustomized(true);
                  setForm({ ...form, logoUrl: url });
                }}
                presets={STORE_LOGO_PRESETS}
                helperText="Selecione uma logo da galeria, envie sua própria imagem ou informe uma URL."
              />

              <ImagePickerField
                label="Escolha a Capa da Vitrine"
                folder="banners"
                aspect="landscape"
                value={form.bannerUrl}
                onChange={(url) => setForm({ ...form, bannerUrl: url })}
                presets={STORE_BANNER_PRESETS}
                helperText="Escolha uma capa pronta (como Frango Frito, Lanches, Pizzaria...), envie a foto do seu negócio ou cole uma URL."
              />

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" /> Endereço do Estabelecimento
                </p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">CEP *</label>
                    <input
                      required
                      value={form.cep}
                      onChange={(e) => setForm({ ...form, cep: e.target.value })}
                      placeholder="00000-000"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Estado *</label>
                    <select
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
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
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Bairro *</label>
                    <input
                      required
                      value={form.neighborhood}
                      onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Logradouro / Rua *</label>
                    <input
                      required
                      value={form.street}
                      onChange={(e) => setForm({ ...form, street: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Número *</label>
                    <input
                      required
                      value={form.number}
                      onChange={(e) => setForm({ ...form, number: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Complemento</label>
                    <input
                      value={form.complement}
                      onChange={(e) => setForm({ ...form, complement: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition disabled:opacity-50"
              >
                {busy ? 'Criando estabelecimento...' : 'Criar Loja e Ativar 30 Dias Grátis'}
              </button>
            </form>
          )}
        </div>
        <PlatformFooter compact />
      </div>
      <SupportWhatsAppButton variant="floating" />
    </div>
  );
};
