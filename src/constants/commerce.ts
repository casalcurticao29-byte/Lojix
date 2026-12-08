import { Plan, PlatformSettings, StoreMemberRole, StorePermissions } from '../types';

export const SUPER_ADMIN_EMAIL = 'casalcurticao29@gmail.com';

export const GENERATED_ASSETS = {
  heroCommerce: '/src/assets/images/hero_multilojas_commerce_1796520948685.jpg',
  bannerGastronomia: '/src/assets/images/store_banner_gastronomia_1796520948183.jpg',
  bannerFrangoFrito: '/src/assets/images/banner_fried_chicken_1796765038769.jpg',
  productBurger: '/src/assets/images/product_combo_burger_1796520947222.jpg',
  productPizza: '/src/assets/images/product_pizza_artisan_1796571427344.jpg',
  productSneaker: '/src/assets/images/product_fashion_sneaker_1796520947852.jpg',
  productCosmetics: '/src/assets/images/product_cosmetics_serum_1796520948603.jpg',
  productElectronics: '/src/assets/images/product_electronics_audio_1796571427553.jpg',
  logoGastro: '/src/assets/images/logo_store_gastro_1796571426591.jpg',
  logoFashion: '/src/assets/images/logo_store_fashion_1796571425537.jpg',
  logoBeauty: '/src/assets/images/logo_store_beauty_1796571425383.jpg',
  logoMarket: '/src/assets/images/logo_store_market_1796571425736.jpg',
  logoTech: '/src/assets/images/logo_store_tech_1796571438841.jpg',
  logoPet: '/src/assets/images/logo_store_pet_1796571439387.jpg',
} as const;

export const STORE_LOGO_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'gastro', label: 'Gastronomia / Lanches', url: GENERATED_ASSETS.logoGastro },
  { id: 'market', label: 'Mercado / Varejo', url: GENERATED_ASSETS.logoMarket },
  { id: 'fashion', label: 'Moda / Calçados', url: GENERATED_ASSETS.logoFashion },
  { id: 'beauty', label: 'Beleza / Cosméticos', url: GENERATED_ASSETS.logoBeauty },
  { id: 'tech', label: 'Eletrônicos / Tech', url: GENERATED_ASSETS.logoTech },
  { id: 'pet', label: 'Pet Shop / Presentes', url: GENERATED_ASSETS.logoPet },
];

export const STORE_BANNER_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'frango', label: 'Frango Frito / Porções', url: GENERATED_ASSETS.bannerFrangoFrito },
  { id: 'gastro', label: 'Lanches / Burger', url: GENERATED_ASSETS.bannerGastronomia },
  { id: 'pizza', label: 'Pizzaria / Massas', url: GENERATED_ASSETS.productPizza },
  { id: 'varejo', label: 'Varejo / Loja Geral', url: GENERATED_ASSETS.heroCommerce },
  { id: 'moda', label: 'Moda / Calçados', url: GENERATED_ASSETS.productSneaker },
  { id: 'beleza', label: 'Beleza / Cosméticos', url: GENERATED_ASSETS.productCosmetics },
];

export const PRODUCT_IMAGE_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'burger', label: 'Hambúrguer / Combo', url: GENERATED_ASSETS.productBurger },
  { id: 'pizza', label: 'Pizza Artesanal', url: GENERATED_ASSETS.productPizza },
  { id: 'sneaker', label: 'Moda / Calçados', url: GENERATED_ASSETS.productSneaker },
  { id: 'cosmetics', label: 'Cosméticos / Beleza', url: GENERATED_ASSETS.productCosmetics },
  { id: 'electronics', label: 'Eletrônicos / Áudio', url: GENERATED_ASSETS.productElectronics },
  { id: 'retail', label: 'Varejo / Geral', url: GENERATED_ASSETS.heroCommerce },
];

export function getDefaultLogoForSegment(segmentName: string): string {
  const lower = segmentName.toLowerCase();
  if (lower.includes('roupa') || lower.includes('calçado') || lower.includes('acessório')) {
    return GENERATED_ASSETS.logoFashion;
  }
  if (lower.includes('cosmético') || lower.includes('perfumaria')) {
    return GENERATED_ASSETS.logoBeauty;
  }
  if (lower.includes('eletrônico')) {
    return GENERATED_ASSETS.logoTech;
  }
  if (lower.includes('pet') || lower.includes('presente') || lower.includes('floricultura')) {
    return GENERATED_ASSETS.logoPet;
  }
  if (lower.includes('mercado') || lower.includes('conveniência') || lower.includes('hortifruti') || lower.includes('açougue')) {
    return GENERATED_ASSETS.logoMarket;
  }
  return GENERATED_ASSETS.logoGastro;
}

export const APP_ICON_URL = '/assets/aistudio/file_0000000067a0820e83bf4307bf79d425_b2de62b9.png';
export const ADMIN_SUPPORT_WHATSAPP = '5548991180616';
export const DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE = 99.9;

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  platformName: 'LOJIX',
  slogan: 'Seu negócio, suas vendas, seu lucro.',
  logoUrl: APP_ICON_URL,
  primaryColor: '#059669',
  domain: 'lojix.com.br',
  supportEmail: 'suporte@lojix.com.br',
  supportWhatsapp: ADMIN_SUPPORT_WHATSAPP,
  assistedSetupFirstMonthPrice: DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  termsOfUse:
    'Termos de Uso LOJIX: Plataforma SaaS sem comissão sobre vendas e sem taxa de adesão. Cada lojista é responsável pelo conteúdo, estoque, emissão fiscal e entregas de sua loja virtual.',
  privacyPolicy:
    'Política de Privacidade (LGPD): Seus dados pessoais são armazenados com isolamento por estabelecimento e criptografia em trânsito. Você pode exportar ou solicitar a exclusão de seus dados a qualquer momento.',
  maintenanceNotice: '',
};

export const DEFAULT_PLANS: Plan[] = [
  {
    id: 'micro',
    name: 'Plano Micro',
    description: 'Ideal para quem está começando com operação enxuta.',
    priceMonthly: 14.99,
    minSales: 1,
    maxSales: 100,
    trialDays: 30,
    isCustomPrice: false,
    isActive: true,
  },
  {
    id: 'basico',
    name: 'Plano Básico',
    description: 'Para lojas em crescimento com fluxo diário constante.',
    priceMonthly: 24.99,
    minSales: 101,
    maxSales: 200,
    trialDays: 30,
    isCustomPrice: false,
    isActive: true,
  },
  {
    id: 'intermediario',
    name: 'Plano Intermediário',
    description: 'Equipe multi-operador, delivery e controle financeiro completo.',
    priceMonthly: 34.99,
    minSales: 201,
    maxSales: 300,
    trialDays: 30,
    isCustomPrice: false,
    isActive: true,
  },
  {
    id: 'profissional',
    name: 'Plano Profissional',
    description: 'Alta demanda, múltiplas filiais e inteligência comercial.',
    priceMonthly: 54.99,
    minSales: 301,
    maxSales: 999,
    trialDays: 30,
    isCustomPrice: false,
    isActive: true,
  },
  {
    id: 'empresarial',
    name: 'Plano Empresarial',
    description: 'Operações acima de 999 vendas/mês com atendimento dedicado.',
    priceMonthly: 0,
    minSales: 1000,
    maxSales: 999999,
    trialDays: 30,
    isCustomPrice: true,
    isActive: true,
  },
];

export interface SegmentDefinition {
  name: string;
  group: 'food' | 'fashion' | 'beauty' | 'grocery' | 'retail';
  supportsDeliveryFocus: boolean;
  variantLabels: string[];
  defaultCategories: string[];
  sampleImage: string;
}

export const COMMERCIAL_SEGMENTS: SegmentDefinition[] = [
  { name: 'Restaurantes', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Tamanho', 'Adicionais', 'Observações'], defaultCategories: ['Pratos Executivos', 'Porções', 'Bebidas', 'Sobremesas'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Hamburguerias', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Ponto da Carne', 'Adicionais', 'Combo'], defaultCategories: ['Artesanais', 'Combos', 'Porções', 'Bebidas'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Pizzarias', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Tamanho', 'Borda', 'Adicionais'], defaultCategories: ['Pizzas Tradicionais', 'Pizzas Especiais', 'Pizzas Doces', 'Bebidas'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Lanchonetes', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Tamanho', 'Complementos', 'Observações'], defaultCategories: ['Lanches', 'Salgados', 'Sucos e Refrigerantes'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Açaí e sorveterias', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Tamanho (ml)', 'Complementos', 'Cobertura'], defaultCategories: ['Copos de Açaí', 'Barcas', 'Sorvetes', 'Adicionais'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Mercados', group: 'grocery', supportsDeliveryFocus: true, variantLabels: ['Peso/Unidade', 'Lote'], defaultCategories: ['Mercearia', 'Bebidas', 'Limpeza', 'Higiene'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Conveniências', group: 'grocery', supportsDeliveryFocus: true, variantLabels: ['Volume', 'Temperatura'], defaultCategories: ['Bebidas Geladas', 'Snacks', 'Tabacaria e Conveniência'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Padarias', group: 'food', supportsDeliveryFocus: true, variantLabels: ['Tamanho', 'Recheio'], defaultCategories: ['Pães e Massas', 'Confeitaria', 'Cafeteria', 'Frios'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Açougues', group: 'grocery', supportsDeliveryFocus: true, variantLabels: ['Corte', 'Peso (kg)', 'Embalagem'], defaultCategories: ['Bovinos', 'Suínos', 'Aves', 'Kit Churrasco'], sampleImage: GENERATED_ASSETS.productBurger },
  { name: 'Hortifrutis', group: 'grocery', supportsDeliveryFocus: true, variantLabels: ['Peso', 'Maturação'], defaultCategories: ['Frutas', 'Verduras', 'Legumes', 'Orgânicos'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Roupas', group: 'fashion', supportsDeliveryFocus: false, variantLabels: ['Tamanho', 'Cor', 'Modelo'], defaultCategories: ['Camisetas', 'Calças', 'Vestidos', 'Conjuntos'], sampleImage: GENERATED_ASSETS.productSneaker },
  { name: 'Calçados', group: 'fashion', supportsDeliveryFocus: false, variantLabels: ['Numeração', 'Cor', 'Modelo'], defaultCategories: ['Tênis', 'Sandálias', 'Botas', 'Casuais'], sampleImage: GENERATED_ASSETS.productSneaker },
  { name: 'Cosméticos', group: 'beauty', supportsDeliveryFocus: false, variantLabels: ['Marca', 'Volume', 'Fragrância', 'Validade'], defaultCategories: ['Skincare', 'Cabelos', 'Maquiagem', 'Corpo'], sampleImage: GENERATED_ASSETS.productCosmetics },
  { name: 'Perfumarias', group: 'beauty', supportsDeliveryFocus: false, variantLabels: ['Marca', 'Volume (ml)', 'Fragrância'], defaultCategories: ['Perfumes Femininos', 'Perfumes Masculinos', 'Kits Presente'], sampleImage: GENERATED_ASSETS.productCosmetics },
  { name: 'Eletrônicos', group: 'retail', supportsDeliveryFocus: false, variantLabels: ['Cor', 'Capacidade', 'Voltagem'], defaultCategories: ['Acessórios Mobile', 'Áudio', 'Informática', 'Cabos e Fontes'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Acessórios', group: 'fashion', supportsDeliveryFocus: false, variantLabels: ['Cor', 'Material', 'Tamanho'], defaultCategories: ['Bolsas', 'Relógios', 'Óculos', 'Semijoias'], sampleImage: GENERATED_ASSETS.productSneaker },
  { name: 'Pet shops', group: 'retail', supportsDeliveryFocus: true, variantLabels: ['Porte', 'Peso (kg)', 'Sabor'], defaultCategories: ['Rações', 'Petiscos', 'Higiene Pet', 'Brinquedos'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Papelarias', group: 'retail', supportsDeliveryFocus: false, variantLabels: ['Cor', 'Gramatura', 'Modelo'], defaultCategories: ['Escolar', 'Escritório', 'Cadernos e Agendas'], sampleImage: GENERATED_ASSETS.heroCommerce },
  { name: 'Presentes', group: 'retail', supportsDeliveryFocus: true, variantLabels: ['Embalagem', 'Mensagem'], defaultCategories: ['Cestas', 'Canecas', 'Decoração', 'Kits'], sampleImage: GENERATED_ASSETS.productCosmetics },
  { name: 'Floriculturas', group: 'retail', supportsDeliveryFocus: true, variantLabels: ['Tamanho do Buquê', 'Cor'], defaultCategories: ['Buquês', 'Orquídeas', 'Arranjos', 'Presentes'], sampleImage: GENERATED_ASSETS.productCosmetics },
  { name: 'Outros segmentos', group: 'retail', supportsDeliveryFocus: false, variantLabels: ['Modelo', 'Cor', 'Unidade'], defaultCategories: ['Destaques', 'Mais Vendidos', 'Promoções'], sampleImage: GENERATED_ASSETS.heroCommerce },
];

export const ROLE_DEFAULT_PERMISSIONS: Record<StoreMemberRole, StorePermissions> = {
  owner: {
    canSell: true,
    canManageProducts: true,
    canManageStock: true,
    canOpenCloseCash: true,
    canViewFinance: true,
    canViewReports: true,
    canManageOrders: true,
    canDeliver: true,
    canManageEmployees: true,
  },
  manager: {
    canSell: true,
    canManageProducts: true,
    canManageStock: true,
    canOpenCloseCash: true,
    canViewFinance: true,
    canViewReports: true,
    canManageOrders: true,
    canDeliver: false,
    canManageEmployees: true,
  },
  seller: {
    canSell: true,
    canManageProducts: false,
    canManageStock: false,
    canOpenCloseCash: false,
    canViewFinance: false,
    canViewReports: false,
    canManageOrders: true,
    canDeliver: false,
    canManageEmployees: false,
  },
  cashier: {
    canSell: true,
    canManageProducts: false,
    canManageStock: false,
    canOpenCloseCash: true,
    canViewFinance: false,
    canViewReports: false,
    canManageOrders: true,
    canDeliver: false,
    canManageEmployees: false,
  },
  stockist: {
    canSell: false,
    canManageProducts: true,
    canManageStock: true,
    canOpenCloseCash: false,
    canViewFinance: false,
    canViewReports: false,
    canManageOrders: false,
    canDeliver: false,
    canManageEmployees: false,
  },
  attendant: {
    canSell: true,
    canManageProducts: false,
    canManageStock: false,
    canOpenCloseCash: false,
    canViewFinance: false,
    canViewReports: false,
    canManageOrders: true,
    canDeliver: false,
    canManageEmployees: false,
  },
  courier: {
    canSell: false,
    canManageProducts: false,
    canManageStock: false,
    canOpenCloseCash: false,
    canViewFinance: false,
    canViewReports: false,
    canManageOrders: true,
    canDeliver: true,
    canManageEmployees: false,
  },
};

export const ROLE_LABELS: Record<StoreMemberRole, string> = {
  owner: 'Proprietário',
  manager: 'Gerente',
  seller: 'Vendedor',
  cashier: 'Caixa',
  stockist: 'Estoquista',
  attendant: 'Atendente',
  courier: 'Entregador',
};

export const EXPENSE_CATEGORIES = [
  'Aluguel',
  'Água',
  'Energia',
  'Internet',
  'Funcionários',
  'Fornecedores',
  'Marketing',
  'Transporte',
  'Outros',
];

export const BRAZIL_STATES = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
  'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
];
