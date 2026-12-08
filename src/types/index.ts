export type UserRole = 'merchant' | 'employee' | 'customer';
export type StoreMemberRole = 'owner' | 'manager' | 'seller' | 'cashier' | 'stockist' | 'attendant' | 'courier';
export type StoreStatus = 'trial' | 'active' | 'suspended' | 'cancelled';
export type PaymentMethod = 'dinheiro' | 'pix' | 'debito' | 'credito' | 'transferencia' | 'outros';
export type OrderStatus =
  | 'received'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'collected'
  | 'on_the_way'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export interface StorePermissions {
  canSell: boolean;
  canManageProducts: boolean;
  canManageStock: boolean;
  canOpenCloseCash: boolean;
  canViewFinance: boolean;
  canViewReports: boolean;
  canManageOrders: boolean;
  canDeliver: boolean;
  canManageEmployees: boolean;
}

export interface PlatformSettings {
  platformName: string;
  slogan: string;
  logoUrl?: string;
  primaryColor: string;
  domain?: string;
  supportEmail?: string;
  supportWhatsapp?: string;
  assistedSetupFirstMonthPrice?: number;
  termsOfUse?: string;
  privacyPolicy?: string;
  maintenanceNotice?: string;
  updatedAt?: unknown;
}

export interface Plan {
  id: string;
  name: string;
  description?: string;
  priceMonthly: number;
  minSales: number;
  maxSales: number;
  trialDays: number;
  isCustomPrice?: boolean;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface Broadcast {
  id: string;
  title: string;
  message: string;
  type: 'announcement' | 'maintenance' | 'promo';
  targetStoreId?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  photoUrl?: string;
  mustChangePassword?: boolean;
  provisionedByAdmin?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  cpf?: string;
  cep?: string;
  state?: string;
  city?: string;
  neighborhood?: string;
  street?: string;
  number?: string;
  complement?: string;
  lgpdAcceptedAt?: string;
  deletionRequestedAt?: string;
  updatedAt?: unknown;
}

export interface UserMembership {
  id: string;
  uid: string;
  storeId: string;
  storeName: string;
  storeSlug: string;
  role: StoreMemberRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
  estimatedMinutes?: number;
}

export interface Store {
  storeId: string;
  slug: string;
  ownerId: string;
  fantasyName: string;
  segment: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  whatsapp?: string;
  city?: string;
  state?: string;
  neighborhood?: string;
  street?: string;
  number?: string;
  openingHours?: string;
  deliveryEnabled?: boolean;
  pickupEnabled?: boolean;
  deliveryFee?: number;
  deliveryZones?: DeliveryZone[];
  freeDeliveryMin?: number;
  minOrderValue?: number;
  allowNegativeStock?: boolean;
  paymentMethods?: string[];
  status: StoreStatus;
  planId: string;
  assistedSetupEnabled?: boolean;
  assistedSetupFirstMonthPrice?: number;
  assistedSetupFeePaid?: boolean;
  trialStartAt?: string;
  trialEndsAt?: string;
  monthlySalesCount: number;
  monthlySalesMonth?: string;
  isPublished: boolean;
  demoSeeded?: boolean;
  lat?: number;
  lng?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StorePrivateDetails {
  storeId: string;
  ownerName: string;
  legalName?: string;
  cpfCnpj: string;
  ownerEmail: string;
  phone?: string;
  cep?: string;
  complement?: string;
  adminNotes?: string;
  updatedAt?: unknown;
}

export interface StoreMember {
  id: string;
  storeId: string;
  uid: string;
  name: string;
  email?: string;
  phone?: string;
  role: StoreMemberRole;
  permissions: StorePermissions;
  isAvailable?: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  storeId: string;
  name: string;
  city: string;
  state: string;
  address: string;
  phone?: string;
  isMain: boolean;
  active: boolean;
  createdAt?: unknown;
}

export interface Category {
  id: string;
  storeId: string;
  name: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
}

export interface ProductVariant {
  label: string;
  attributes: Record<string, string>;
  extraPrice?: number;
  stock?: number;
  sku?: string;
}

export interface Product {
  id: string;
  storeId: string;
  branchId?: string;
  categoryId?: string;
  categoryName?: string;
  name: string;
  description?: string;
  imageUrl?: string;
  sku?: string;
  barcode?: string;
  costPrice: number;
  salePrice: number;
  promoPrice?: number;
  stock: number;
  minStock: number;
  supplierId?: string;
  brand?: string;
  unit?: string;
  isCombo?: boolean;
  comboItems?: { productId: string; name: string; quantity: number }[];
  variants?: ProductVariant[];
  expiryDate?: string;
  batchCode?: string;
  active: boolean;
  deletedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  storeId: string;
  branchId?: string;
  productId: string;
  productName: string;
  type: 'entry' | 'exit' | 'sale' | 'return' | 'adjustment' | 'transfer';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason?: string;
  batchCode?: string;
  expiryDate?: string;
  targetBranchId?: string;
  userId: string;
  userName: string;
  createdAt?: unknown;
}

export interface Supplier {
  id: string;
  storeId: string;
  name: string;
  document?: string;
  phone?: string;
  email?: string;
  category?: string;
  address?: string;
  notes?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface Purchase {
  id: string;
  storeId: string;
  supplierId?: string;
  supplierName: string;
  invoiceNumber?: string;
  totalAmount: number;
  status: 'pending' | 'received' | 'cancelled';
  itemsCount: number;
  notes?: string;
  userId: string;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  storeId: string;
  uid?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  neighborhood?: string;
  city?: string;
  birthDate?: string;
  points: number;
  totalSpent: number;
  ordersCount: number;
  lastOrderAt?: string;
  notes?: string;
  createdAt?: unknown;
}

export interface Coupon {
  id: string;
  storeId: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderValue: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  expiresAt?: string;
  createdAt?: unknown;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  variantLabel?: string;
  addons?: string[];
  notes?: string;
}

export interface Sale {
  id: string;
  storeId: string;
  branchId?: string;
  saleNumber: string;
  channel: 'pdv' | 'storefront' | 'manual';
  customerId?: string;
  customerName?: string;
  employeeId?: string;
  employeeName?: string;
  subtotal: number;
  discount: number;
  surcharge: number;
  deliveryFee: number;
  total: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paymentSplit?: { method: PaymentMethod; amount: number }[];
  installments?: number;
  status: 'completed' | 'cancelled' | 'returned';
  cancelReason?: string;
  items: SaleItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  storeId: string;
  orderNumber: string;
  trackingToken: string;
  customerId?: string;
  customerUid?: string;
  customerName: string;
  customerPhone?: string;
  deliveryType: 'delivery' | 'pickup';
  deliveryAddress?: string;
  deliveryNeighborhood?: string;
  deliveryCity?: string;
  customerLat?: number;
  customerLng?: number;
  storeLat?: number;
  storeLng?: number;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  courierLat?: number;
  courierLng?: number;
  courierSpeedKmh?: number;
  etaMinutes?: number;
  distanceKm?: number;
  routeProgress?: number;
  items: SaleItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  changeFor?: number;
  notes?: string;
  status: OrderStatus;
  rejectReason?: string;
  couponCode?: string;
  dispatchToken?: string;
  collectedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourierDispatch {
  dispatchToken: string;
  storeId: string;
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  status: OrderStatus;
  customerName: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryNeighborhood?: string;
  deliveryCity?: string;
  customerLat?: number;
  customerLng?: number;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  items: SaleItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  changeFor?: number;
  notes?: string;
  collectedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveTracking {
  trackingId: string;
  storeId: string;
  storeName: string;
  storeWhatsapp?: string;
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  status: OrderStatus;
  deliveryType: 'delivery' | 'pickup';
  customerFirstName?: string;
  deliveryNeighborhood?: string;
  deliveryCity?: string;
  storeLat?: number;
  storeLng?: number;
  customerLat?: number;
  customerLng?: number;
  courierName?: string;
  courierPhone?: string;
  courierLat?: number;
  courierLng?: number;
  courierSpeedKmh?: number;
  etaMinutes?: number;
  distanceKm?: number;
  routeProgress?: number;
  itemsSummary?: string;
  total?: number;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface UserOrderSummary {
  id: string;
  uid: string;
  storeId: string;
  storeName: string;
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  deliveryType?: 'delivery' | 'pickup';
  total: number;
  status: OrderStatus;
  itemsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CashRegister {
  id: string;
  storeId: string;
  operatorId: string;
  operatorName: string;
  openingBalance: number;
  closingBalance?: number;
  expectedBalance: number;
  difference?: number;
  cashTotal: number;
  pixTotal: number;
  debitTotal: number;
  creditTotal: number;
  transferTotal: number;
  otherTotal: number;
  status: 'open' | 'closed';
  notes?: string;
  openedAt: string;
  closedAt?: string;
  createdAt?: unknown;
}

export interface CashMovement {
  id: string;
  storeId: string;
  registerId: string;
  type: 'in' | 'out' | 'sangria' | 'reforco' | 'sale';
  paymentMethod: PaymentMethod;
  amount: number;
  description: string;
  operatorId: string;
  operatorName: string;
  createdAt?: unknown;
}

export interface FinancialEntry {
  id: string;
  storeId: string;
  entryType: 'payable' | 'receivable' | 'expense';
  description: string;
  category: string;
  partyName?: string;
  amount: number;
  dueDate: string;
  paidAt?: string;
  status: 'pending' | 'paid' | 'overdue' | 'cancelled';
  paymentMethod?: PaymentMethod;
  userId: string;
  createdAt?: unknown;
}

export interface Subscription {
  id: string;
  storeId: string;
  planId: string;
  planName: string;
  priceMonthly: number;
  assistedSetupEnabled?: boolean;
  assistedSetupFirstMonthPrice?: number;
  assistedSetupFeePaid?: boolean;
  status: 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';
  trialStartAt: string;
  trialEndsAt: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  gatewayProvider?: string;
  externalSubId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  storeId: string;
  subscriptionId: string;
  planId: string;
  amount: number;
  includesAssistedSetupFee?: boolean;
  description?: string;
  method: 'pix' | 'credit_card';
  status: 'pending' | 'confirmed' | 'failed' | 'refunded';
  gatewayTxId: string;
  pixCopyPaste?: string;
  paidAt?: string;
  createdAt?: unknown;
}

export interface StoreNotification {
  id: string;
  storeId: string;
  type: 'order' | 'stock' | 'payment' | 'subscription' | 'limit' | 'admin';
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}
