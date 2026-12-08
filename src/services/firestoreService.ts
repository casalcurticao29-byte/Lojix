import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  COMMERCIAL_SEGMENTS,
  DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  GENERATED_ASSETS,
  getDefaultLogoForSegment,
  ROLE_DEFAULT_PERMISSIONS,
} from '../constants/commerce';
import {
  db,
  generateTemporaryPassword,
  handleFirestoreError,
  OperationType,
  provisionSecondaryEmailAccount,
} from '../lib/firebase';
import {
  Branch,
  Broadcast,
  CashMovement,
  CashRegister,
  Category,
  Coupon,
  CourierDispatch,
  Customer,
  FinancialEntry,
  InventoryMovement,
  LiveTracking,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  Plan,
  PlatformSettings,
  Product,
  Purchase,
  Sale,
  SaleItem,
  Store,
  StoreMember,
  StoreMemberRole,
  StoreNotification,
  StorePrivateDetails,
  Subscription,
  Supplier,
  UserMembership,
  UserOrderSummary,
  UserPrivateInfo,
  UserProfile,
} from '../types';
import {
  calculateEtaMinutes,
  currentMonthKey,
  generateId,
  generateTrackingToken,
  haversineKm,
  slugify,
} from '../utils/format';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as T;
}

// ==================== PLATAFORMA & SUPER ADMIN ====================

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  const path = 'platform_settings/global';
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (snap.exists()) {
      const data = snap.data() as PlatformSettings;
      const isLegacy = data.platformName === 'MULTILOJAS';
      const normalizedWhatsapp =
        !data.supportWhatsapp?.trim() || data.supportWhatsapp === '5511999999999'
          ? DEFAULT_PLATFORM_SETTINGS.supportWhatsapp
          : data.supportWhatsapp;
      return {
        ...DEFAULT_PLATFORM_SETTINGS,
        ...data,
        platformName: isLegacy ? 'LOJIX' : data.platformName || 'LOJIX',
        logoUrl: data.logoUrl?.trim() || DEFAULT_PLATFORM_SETTINGS.logoUrl,
        domain: data.domain === 'multilojas.com.br' ? 'lojix.com.br' : data.domain,
        supportEmail: data.supportEmail === 'suporte@multilojas.com.br' ? 'suporte@lojix.com.br' : data.supportEmail,
        supportWhatsapp: normalizedWhatsapp,
        assistedSetupFirstMonthPrice:
          typeof data.assistedSetupFirstMonthPrice === 'number'
            ? data.assistedSetupFirstMonthPrice
            : DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE,
      };
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlatformSettings(settings: PlatformSettings, actorEmail: string, actorUid: string) {
  const path = 'platform_settings/global';
  try {
    await setDoc(
      doc(db, 'platform_settings', 'global'),
      stripUndefined({
        ...settings,
        updatedAt: serverTimestamp(),
      })
    );
    await logPlatformAudit(actorUid, actorEmail, 'UPDATE_PLATFORM_SETTINGS', undefined, 'Configurações globais atualizadas.');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlans(): Promise<Plan[]> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, 'plans'), limit(20)));
    if (snap.empty) {
      return DEFAULT_PLANS;
    }
    const list = snap.docs.map((d) => d.data() as Plan);
    return list.sort((a, b) => a.minSales - b.minSales);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePlan(plan: Plan, actorUid: string, actorEmail: string) {
  const path = `plans/${plan.id}`;
  try {
    await setDoc(
      doc(db, 'plans', plan.id),
      stripUndefined({
        ...plan,
        updatedAt: serverTimestamp(),
      })
    );
    await logPlatformAudit(actorUid, actorEmail, 'SAVE_PLAN', undefined, `Plano ${plan.name} atualizado (R$ ${plan.priceMonthly}).`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bootstrapDefaultPlatformDocs(actorUid: string, actorEmail: string) {
  try {
    const settingsSnap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (!settingsSnap.exists()) {
      await setDoc(doc(db, 'platform_settings', 'global'), {
        ...DEFAULT_PLATFORM_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    } else {
      const current = settingsSnap.data() as PlatformSettings;
      const needsWhatsappFix =
        !current.supportWhatsapp?.trim() || current.supportWhatsapp === '5511999999999';
      if (current.platformName === 'MULTILOJAS' || !current.logoUrl || needsWhatsappFix) {
        await setDoc(
          doc(db, 'platform_settings', 'global'),
          stripUndefined({
            platformName: current.platformName === 'MULTILOJAS' ? 'LOJIX' : current.platformName,
            logoUrl: current.logoUrl || DEFAULT_PLATFORM_SETTINGS.logoUrl,
            domain: current.domain === 'multilojas.com.br' ? 'lojix.com.br' : current.domain,
            supportEmail:
              current.supportEmail === 'suporte@multilojas.com.br'
                ? 'suporte@lojix.com.br'
                : current.supportEmail,
            supportWhatsapp: needsWhatsappFix
              ? DEFAULT_PLATFORM_SETTINGS.supportWhatsapp
              : current.supportWhatsapp,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
    }
    const plansSnap = await getDocs(query(collection(db, 'plans'), limit(5)));
    if (plansSnap.empty) {
      const batch = writeBatch(db);
      for (const p of DEFAULT_PLANS) {
        batch.set(doc(db, 'plans', p.id), { ...p, updatedAt: serverTimestamp() });
      }
      await batch.commit();
    }
    await setDoc(
      doc(db, 'admins', actorUid),
      {
        uid: actorUid,
        email: actorEmail,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Bootstrap de plataforma aguardando permissões:', error);
  }
}

export async function logPlatformAudit(
  actorId: string,
  actorEmail: string,
  action: string,
  storeId?: string,
  details?: string
) {
  const logId = generateId('paud');
  try {
    await setDoc(
      doc(db, 'platform_audit_logs', logId),
      stripUndefined({
        actorId,
        actorEmail,
        action,
        storeId,
        details: details || '',
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    console.warn('Falha ao registrar auditoria global:', error);
  }
}

export async function fetchAllStoresForAdmin(): Promise<Store[]> {
  const path = 'stores';
  try {
    const snap = await getDocs(query(collection(db, 'stores'), limit(200)));
    return snap.docs.map((d) => d.data() as Store);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedStores(): Promise<Store[]> {
  const path = 'stores';
  try {
    const snap = await getDocs(
      query(collection(db, 'stores'), where('isPublished', '==', true), limit(60))
    );
    return snap.docs
      .map((d) => d.data() as Store)
      .filter((s) => s.status !== 'suspended' && s.status !== 'cancelled');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreBySlug(slug: string): Promise<Store | null> {
  const path = 'stores';
  try {
    const snap = await getDocs(query(collection(db, 'stores'), where('slug', '==', slug), limit(1)));
    if (snap.empty) return null;
    return snap.docs[0].data() as Store;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreById(storeId: string): Promise<Store | null> {
  const path = `stores/${storeId}`;
  try {
    const snap = await getDoc(doc(db, 'stores', storeId));
    return snap.exists() ? (snap.data() as Store) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchStorePrivateDetails(storeId: string): Promise<StorePrivateDetails | null> {
  const path = `stores/${storeId}/private/legal`;
  try {
    const snap = await getDoc(doc(db, 'stores', storeId, 'private', 'legal'));
    return snap.exists() ? (snap.data() as StorePrivateDetails) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function adminUpdateStore(
  storeId: string,
  updates: Partial<Store>,
  adminNotes: string | undefined,
  actorUid: string,
  actorEmail: string,
  auditAction: string,
  privateUpdates?: Partial<StorePrivateDetails>
) {
  const path = `stores/${storeId}`;
  try {
    if (updates.slug) {
      const cleanSlug = slugify(updates.slug);
      if (cleanSlug.length < 2) {
        throw new Error('O identificador (slug) da loja deve ter pelo menos 2 caracteres.');
      }
      const existingSlugSnap = await getDocs(
        query(collection(db, 'stores'), where('slug', '==', cleanSlug), limit(2))
      );
      const conflict = existingSlugSnap.docs.find((d) => d.id !== storeId);
      if (conflict) {
        throw new Error(`Já existe outra loja utilizando o link "/loja/${cleanSlug}".`);
      }
      updates = { ...updates, slug: cleanSlug };
    }

    if (Object.keys(updates).length > 0) {
      await updateDoc(
        doc(db, 'stores', storeId),
        stripUndefined({
          ...updates,
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (updates.fantasyName || updates.slug) {
      const memSnap = await getDocs(
        query(collection(db, 'user_memberships'), where('storeId', '==', storeId), limit(50))
      );
      if (!memSnap.empty) {
        const batch = writeBatch(db);
        memSnap.docs.forEach((mDoc) => {
          batch.update(
            mDoc.ref,
            stripUndefined({
              storeName: updates.fantasyName,
              storeSlug: updates.slug,
              updatedAt: serverTimestamp(),
            })
          );
        });
        await batch.commit();
      }
    }

    const privPayload = stripUndefined({
      ...(privateUpdates || {}),
      ...(adminNotes !== undefined ? { adminNotes } : {}),
    });
    if (Object.keys(privPayload).length > 0) {
      await setDoc(
        doc(db, 'stores', storeId, 'private', 'legal'),
        stripUndefined({
          storeId,
          ...privPayload,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    await logPlatformAudit(actorUid, actorEmail, auditAction, storeId, `Alteração: ${JSON.stringify(updates)}`);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Já existe outra loja') || error.message.includes('identificador (slug)'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteStore(
  storeId: string,
  storeName: string,
  actorUid: string,
  actorEmail: string
) {
  const path = `stores/${storeId}`;
  const subcollections = [
    'members',
    'products',
    'categories',
    'orders',
    'coupons',
    'branches',
    'inventory_movements',
    'suppliers',
    'purchases',
    'customers',
    'sales',
    'cash_registers',
    'cash_movements',
    'financial_entries',
    'subscriptions',
    'payments',
    'notifications',
    'audit_logs',
    'private',
  ];

  try {
    // 1. Remover vínculos de usuário primeiro enquanto store ainda existe (regras validam storeId)
    const memSnap = await getDocs(
      query(collection(db, 'user_memberships'), where('storeId', '==', storeId), limit(100))
    );
    if (!memSnap.empty) {
      const batch = writeBatch(db);
      memSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    // 2. Remover documentos das subcoleções da loja
    for (const sub of subcollections) {
      const snap = await getDocs(query(collection(db, 'stores', storeId, sub), limit(300)));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // 3. Excluir o documento principal da loja
    await deleteDoc(doc(db, 'stores', storeId));

    await logPlatformAudit(
      actorUid,
      actorEmail,
      'DELETE_STORE',
      storeId,
      `Loja "${storeName}" (${storeId}) excluída permanentemente pelo Super Admin.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdminsList(): Promise<{ uid: string; email: string; displayName?: string }[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(30)));
    return snap.docs.map((d) => {
      const data = d.data() as { uid: string; email: string; displayName?: string };
      return { uid: data.uid || d.id, email: data.email || '', displayName: data.displayName };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function adminCreateExtraAdmin(params: {
  name: string;
  email: string;
  password: string;
  actorUid: string;
  actorEmail: string;
}): Promise<{ uid: string; email: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.name.trim() || 'Administrador';
  if (!cleanEmail || params.password.length < 6) {
    throw new Error('Informe um e-mail válido e senha com pelo menos 6 caracteres.');
  }
  const uid = await provisionSecondaryEmailAccount(cleanEmail, params.password, cleanName);
  await setDoc(
    doc(db, 'admins', uid),
    stripUndefined({
      uid,
      email: cleanEmail,
      displayName: cleanName,
      createdAt: serverTimestamp(),
    })
  );
  await setDoc(
    doc(db, 'users', uid),
    stripUndefined({
      uid,
      displayName: cleanName,
      role: 'merchant',
      provisionedByAdmin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await setDoc(
    doc(db, 'users', uid, 'private', 'info'),
    stripUndefined({
      uid,
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );
  await logPlatformAudit(
    params.actorUid,
    params.actorEmail,
    'CREATE_EXTRA_ADMIN',
    undefined,
    `Novo Super Admin cadastrado: ${cleanEmail}`
  );
  return { uid, email: cleanEmail };
}

export async function fetchBroadcasts(): Promise<Broadcast[]> {
  const path = 'broadcasts';
  try {
    const snap = await getDocs(query(collection(db, 'broadcasts'), orderBy('createdAt', 'desc'), limit(25)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Broadcast, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendBroadcast(
  payload: Omit<Broadcast, 'id' | 'createdAt'>,
  actorEmail: string
) {
  const id = generateId('msg');
  const path = `broadcasts/${id}`;
  try {
    await setDoc(
      doc(db, 'broadcasts', id),
      stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
      })
    );
    await logPlatformAudit(payload.createdBy, actorEmail, 'SEND_BROADCAST', payload.targetStoreId, payload.title);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==================== USUÁRIOS & CADASTRO ====================

export async function syncUserAccount(
  uid: string,
  displayName: string,
  email: string,
  role: 'merchant' | 'employee' | 'customer',
  photoUrl?: string,
  privateExtra?: Partial<UserPrivateInfo>
) {
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(
        userRef,
        stripUndefined({
          uid,
          displayName: displayName || 'Usuário',
          role,
          photoUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        userRef,
        stripUndefined({
          displayName: displayName || snap.data().displayName,
          role: snap.data().role || role,
          photoUrl: photoUrl || snap.data().photoUrl,
          updatedAt: serverTimestamp(),
        })
      );
    }

    const privRef = doc(db, 'users', uid, 'private', 'info');
    await setDoc(
      privRef,
      stripUndefined({
        uid,
        email,
        ...privateExtra,
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchUserMemberships(uid: string): Promise<UserMembership[]> {
  const path = 'user_memberships';
  try {
    const snap = await getDocs(
      query(collection(db, 'user_memberships'), where('uid', '==', uid), limit(30))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserMembership, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfileAndPrivate(uid: string): Promise<{
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
}> {
  try {
    const [pSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'users', uid, 'private', 'info')),
    ]);
    return {
      profile: pSnap.exists() ? (pSnap.data() as UserProfile) : null,
      privateInfo: privSnap.exists() ? (privSnap.data() as UserPrivateInfo) : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

// ==================== CADASTRO COMPLETO DE ESTABELECIMENTO ====================

export interface CreateStoreInput {
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  fantasyName: string;
  legalName?: string;
  cpfCnpj: string;
  whatsapp: string;
  phone?: string;
  cep: string;
  state: string;
  city: string;
  neighborhood: string;
  street: string;
  number: string;
  complement?: string;
  segment: string;
  logoUrl?: string;
  bannerUrl?: string;
  planId?: string;
  initialStatus?: 'trial' | 'active';
  description?: string;
  openingHours?: string;
  deliveryFee?: number;
  assistedSetupEnabled?: boolean;
  assistedSetupFirstMonthPrice?: number;
}

export async function createStoreFull(input: CreateStoreInput): Promise<Store> {
  const storeId = generateId('loja');
  const baseSlug = slugify(input.fantasyName);
  const uniqueSlug = `${baseSlug}-${storeId.slice(-4)}`;
  const now = new Date();
  const chosenPlan = DEFAULT_PLANS.find((p) => p.id === input.planId) || DEFAULT_PLANS[0];
  const trialEnd = new Date(now.getTime() + (chosenPlan.trialDays || 30) * 24 * 60 * 60 * 1000);
  const segDef = COMMERCIAL_SEGMENTS.find((s) => s.name === input.segment) || COMMERCIAL_SEGMENTS[0];
  const resolvedLogo = input.logoUrl?.trim() || getDefaultLogoForSegment(input.segment);
  const resolvedDeliveryFee =
    typeof input.deliveryFee === 'number' && !Number.isNaN(input.deliveryFee)
      ? Math.max(0, input.deliveryFee)
      : segDef.supportsDeliveryFocus
        ? 6.0
        : 8.0;

  const storeDoc: Record<string, unknown> = stripUndefined({
    storeId,
    slug: uniqueSlug,
    ownerId: input.ownerUid,
    fantasyName: input.fantasyName.trim(),
    segment: input.segment,
    description:
      input.description?.trim() ||
      `${input.fantasyName.trim()} — ${input.segment} em ${input.city}/${input.state}.`,
    logoUrl: resolvedLogo,
    bannerUrl:
      input.bannerUrl?.trim() ||
      (segDef.group === 'food' ? GENERATED_ASSETS.bannerGastronomia : GENERATED_ASSETS.heroCommerce),
    accentColor: '#059669',
    whatsapp: input.whatsapp,
    city: input.city,
    state: input.state,
    neighborhood: input.neighborhood,
    street: input.street,
    number: input.number,
    openingHours: input.openingHours?.trim() || 'Seg a Sáb · 08h às 20h',
    deliveryEnabled: true,
    pickupEnabled: true,
    deliveryFee: resolvedDeliveryFee,
    deliveryZones: [
      {
        id: 'zona_principal',
        name: input.neighborhood || 'Centro',
        fee: resolvedDeliveryFee,
        estimatedMinutes: 35,
      },
    ],
    freeDeliveryMin: segDef.supportsDeliveryFocus ? 80 : 0,
    minOrderValue: 0,
    allowNegativeStock: false,
    paymentMethods: ['pix', 'dinheiro', 'debito', 'credito'],
    status: input.initialStatus || 'trial',
    planId: chosenPlan.id,
    assistedSetupEnabled: Boolean(input.assistedSetupEnabled),
    assistedSetupFirstMonthPrice: input.assistedSetupEnabled
      ? Number(input.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE)
      : undefined,
    assistedSetupFeePaid: input.assistedSetupEnabled ? false : undefined,
    trialStartAt: now.toISOString(),
    trialEndsAt: trialEnd.toISOString(),
    monthlySalesCount: 0,
    monthlySalesMonth: currentMonthKey(),
    isPublished: true,
    demoSeeded: false,
    lat: -23.55052,
    lng: -46.633308,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    // 1. Criar estabelecimento raiz primeiro para que as subcoleções validem isStoreOwner()
    await setDoc(doc(db, 'stores', storeId), storeDoc);

    // 2. Criar dados privados, membro proprietário, vínculo de usuário, matriz, assinatura e categorias do segmento
    const batch = writeBatch(db);

    batch.set(
      doc(db, 'stores', storeId, 'private', 'legal'),
      stripUndefined({
        storeId,
        ownerName: input.ownerName,
        legalName: input.legalName || input.fantasyName,
        cpfCnpj: input.cpfCnpj,
        ownerEmail: input.ownerEmail,
        phone: input.phone || input.whatsapp,
        cep: input.cep,
        complement: input.complement || '',
        adminNotes: '',
        updatedAt: serverTimestamp(),
      })
    );

    batch.set(doc(db, 'stores', storeId, 'members', input.ownerUid), {
      storeId,
      uid: input.ownerUid,
      name: input.ownerName,
      email: input.ownerEmail,
      phone: input.whatsapp,
      role: 'owner',
      permissions: ROLE_DEFAULT_PERMISSIONS.owner,
      isAvailable: true,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'user_memberships', `${input.ownerUid}_${storeId}`), {
      uid: input.ownerUid,
      storeId,
      storeName: input.fantasyName.trim(),
      storeSlug: uniqueSlug,
      role: 'owner',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'stores', storeId, 'branches', 'matriz'), {
      storeId,
      name: 'Matriz',
      city: input.city,
      state: input.state,
      address: `${input.street}, ${input.number} - ${input.neighborhood}`,
      phone: input.whatsapp,
      isMain: true,
      active: true,
      createdAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'stores', storeId, 'subscriptions', 'current'),
      stripUndefined({
        storeId,
        planId: chosenPlan.id,
        planName: chosenPlan.name,
        priceMonthly: chosenPlan.priceMonthly,
        assistedSetupEnabled: Boolean(input.assistedSetupEnabled),
        assistedSetupFirstMonthPrice: input.assistedSetupEnabled
          ? Number(input.assistedSetupFirstMonthPrice ?? DEFAULT_ASSISTED_SETUP_FIRST_MONTH_PRICE)
          : undefined,
        assistedSetupFeePaid: input.assistedSetupEnabled ? false : undefined,
        status: input.initialStatus === 'active' ? 'active' : 'trial',
        trialStartAt: now.toISOString(),
        trialEndsAt: trialEnd.toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    segDef.defaultCategories.forEach((catName, idx) => {
      const catId = generateId('cat');
      batch.set(doc(db, 'stores', storeId, 'categories', catId), {
        storeId,
        name: catName,
        description: `Categoria padrão para ${input.segment}`,
        sortOrder: idx + 1,
        active: true,
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();

    const created = await getDoc(doc(db, 'stores', storeId));
    return created.data() as Store;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${storeId}`);
  }
}

export interface InitialAdminProductInput {
  name: string;
  categoryName?: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  imageUrl?: string;
  description?: string;
}

export interface AdminProvisionStoreInput extends Omit<CreateStoreInput, 'ownerUid'> {
  mode: 'merchant' | 'self_admin';
  actorUid: string;
  actorEmail: string;
  actorName: string;
  initialProducts?: InitialAdminProductInput[];
}

export async function adminProvisionMerchantAndStore(input: AdminProvisionStoreInput): Promise<{
  store: Store;
  ownerUid: string;
  ownerEmail: string;
  tempPassword: string | null;
  addedProductsCount: number;
}> {
  const isSelf = input.mode === 'self_admin';
  const resolvedEmail = (isSelf ? input.actorEmail : input.ownerEmail).trim().toLowerCase();
  const resolvedOwnerName = (input.ownerName || input.actorName || 'Proprietário').trim();

  let targetUid = input.actorUid;
  let tempPassword: string | null = null;

  if (!isSelf) {
    if (!resolvedEmail) {
      throw new Error('Informe o e-mail de acesso do lojista.');
    }
    tempPassword = generateTemporaryPassword();
    targetUid = await provisionSecondaryEmailAccount(resolvedEmail, tempPassword, resolvedOwnerName);
  }

  // Criar / atualizar perfil público e privado do proprietário (sem salvar senha no banco!)
  const userRef = doc(db, 'users', targetUid);
  const existingUserSnap = await getDoc(userRef);
  if (!existingUserSnap.exists()) {
    await setDoc(
      userRef,
      stripUndefined({
        uid: targetUid,
        displayName: resolvedOwnerName,
        role: 'merchant',
        mustChangePassword: !isSelf,
        provisionedByAdmin: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } else if (!isSelf) {
    await updateDoc(userRef, {
      displayName: resolvedOwnerName,
      mustChangePassword: true,
      provisionedByAdmin: true,
      updatedAt: serverTimestamp(),
    });
  }

  await setDoc(
    doc(db, 'users', targetUid, 'private', 'info'),
    stripUndefined({
      uid: targetUid,
      email: resolvedEmail,
      phone: input.phone || input.whatsapp,
      whatsapp: input.whatsapp,
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );

  const store = await createStoreFull({
    ...input,
    ownerUid: targetUid,
    ownerName: resolvedOwnerName,
    ownerEmail: resolvedEmail,
  });

  const validInitialProducts = (input.initialProducts || []).filter((p) => p.name.trim().length > 0);
  if (validInitialProducts.length > 0) {
    const prodBatch = writeBatch(db);
    for (const item of validInitialProducts) {
      const productId = generateId('prod');
      const initialStock = Math.max(0, Number(item.stock || 0));
      prodBatch.set(
        doc(db, 'stores', store.storeId, 'products', productId),
        stripUndefined({
          storeId: store.storeId,
          categoryName: item.categoryName?.trim() || 'Destaques',
          name: item.name.trim(),
          description: item.description?.trim() || '',
          imageUrl: item.imageUrl?.trim() || undefined,
          costPrice: Math.max(0, Number(item.costPrice || 0)),
          salePrice: Math.max(0, Number(item.salePrice || 0)),
          stock: initialStock,
          minStock: 3,
          unit: 'un',
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      if (initialStock > 0) {
        const movId = generateId('mov');
        prodBatch.set(doc(db, 'stores', store.storeId, 'inventory_movements', movId), {
          storeId: store.storeId,
          productId,
          productName: item.name.trim(),
          type: 'entry',
          quantity: initialStock,
          previousStock: 0,
          newStock: initialStock,
          reason: 'Cadastro inicial pela equipe administrativa',
          userId: input.actorUid,
          userName: input.actorName || 'Super Administrador',
          createdAt: serverTimestamp(),
        });
      }
    }
    await prodBatch.commit();
  }

  await logPlatformAudit(
    input.actorUid,
    input.actorEmail,
    isSelf ? 'ADMIN_CREATE_OWN_STORE' : 'ADMIN_PROVISION_MERCHANT_STORE',
    store.storeId,
    `${
      isSelf
        ? `Super Admin cadastrou a própria loja ${store.fantasyName}`
        : `Super Admin cadastrou a loja ${store.fantasyName} para ${resolvedEmail}`
    }${validInitialProducts.length > 0 ? ` com ${validInitialProducts.length} produto(s) inicial(is)` : ''}${
      input.assistedSetupEnabled ? ` e taxa única na 1ª mensalidade` : ''
    }.`
  );

  return {
    store,
    ownerUid: targetUid,
    ownerEmail: resolvedEmail,
    tempPassword,
    addedProductsCount: validInitialProducts.length,
  };
}

export async function updateStoreSettings(storeId: string, updates: Partial<Store>) {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(
      doc(db, 'stores', storeId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedDemoStoreCatalog(store: Store, actorUid: string, actorName: string) {
  if (store.demoSeeded) return;
  const seg = COMMERCIAL_SEGMENTS.find((s) => s.name === store.segment) || COMMERCIAL_SEGMENTS[0];
  const samples =
    seg.group === 'food'
      ? [
          { name: 'Combo Artesanal Clássico (Demo)', cost: 14.5, sale: 34.9, stock: 45, img: GENERATED_ASSETS.productBurger },
          { name: 'Combo Duplo Bacon & Fritas (Demo)', cost: 19.0, sale: 44.9, stock: 30, img: GENERATED_ASSETS.productBurger },
          { name: 'Refrigerante Lata 350ml (Demo)', cost: 2.8, sale: 7.0, stock: 120, img: GENERATED_ASSETS.heroCommerce },
        ]
      : seg.group === 'fashion'
        ? [
            { name: 'Tênis Urbano Couro Branco/Marinho (Demo)', cost: 110.0, sale: 239.9, stock: 18, img: GENERATED_ASSETS.productSneaker },
            { name: 'Camiseta Algodão Pima Premium (Demo)', cost: 35.0, sale: 89.9, stock: 40, img: GENERATED_ASSETS.heroCommerce },
            { name: 'Boné Minimalista Sarja (Demo)', cost: 22.0, sale: 59.9, stock: 25, img: GENERATED_ASSETS.productSneaker },
          ]
        : [
            { name: 'Sérum Facial Ácido Hialurônico 30ml (Demo)', cost: 38.0, sale: 94.9, stock: 24, img: GENERATED_ASSETS.productCosmetics },
            { name: 'Creme Hidratante Calmante 50ml (Demo)', cost: 32.0, sale: 79.9, stock: 20, img: GENERATED_ASSETS.productCosmetics },
            { name: 'Kit Rotina Essencial (Demo)', cost: 64.0, sale: 159.9, stock: 12, img: GENERATED_ASSETS.productCosmetics },
          ];

  try {
    const batch = writeBatch(db);
    samples.forEach((item, idx) => {
      const pid = generateId('prod');
      batch.set(doc(db, 'stores', store.storeId, 'products', pid), {
        storeId: store.storeId,
        categoryName: seg.defaultCategories[0] || 'Destaques',
        name: item.name,
        description: 'Item demonstrativo criado pelo assistente inicial. Edite ou substitua pelos seus produtos reais.',
        imageUrl: item.img,
        sku: `DEMO-00${idx + 1}`,
        costPrice: item.cost,
        salePrice: item.sale,
        stock: item.stock,
        minStock: 5,
        unit: 'un',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const movId = generateId('mov');
      batch.set(doc(db, 'stores', store.storeId, 'inventory_movements', movId), {
        storeId: store.storeId,
        productId: pid,
        productName: item.name,
        type: 'entry',
        quantity: item.stock,
        previousStock: 0,
        newStock: item.stock,
        reason: 'Carga inicial demonstrativa',
        userId: actorUid,
        userName: actorName,
        createdAt: serverTimestamp(),
      });
    });

    batch.update(doc(db, 'stores', store.storeId), {
      demoSeeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.storeId}/products`);
  }
}

// ==================== PRODUTOS, CATEGORIAS & ESTOQUE ====================

export async function fetchCategories(storeId: string): Promise<Category[]> {
  const path = `stores/${storeId}/categories`;
  try {
    const snap = await getDocs(query(collection(db, 'stores', storeId, 'categories'), limit(80)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCategory(storeId: string, cat: Partial<Category> & { name: string }) {
  const id = cat.id || generateId('cat');
  const path = `stores/${storeId}/categories/${id}`;
  try {
    await setDoc(
      doc(db, 'stores', storeId, 'categories', id),
      stripUndefined({
        storeId,
        name: cat.name.trim(),
        description: cat.description || '',
        sortOrder: cat.sortOrder ?? 1,
        active: cat.active ?? true,
        createdAt: cat.createdAt || serverTimestamp(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategory(storeId: string, categoryId: string) {
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/categories/${categoryId}`);
  }
}

export async function fetchProducts(storeId: string, onlyActive = false): Promise<Product[]> {
  const path = `stores/${storeId}/products`;
  try {
    const q = onlyActive
      ? query(collection(db, 'stores', storeId, 'products'), where('active', '==', true), limit(150))
      : query(collection(db, 'stores', storeId, 'products'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .filter((p) => !p.deletedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProduct(storeId: string, product: Omit<Product, 'id' | 'storeId' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: unknown }) {
  const id = product.id || generateId('prod');
  const path = `stores/${storeId}/products/${id}`;
  try {
    const isNew = !product.id;
    await setDoc(
      doc(db, 'stores', storeId, 'products', id),
      stripUndefined({
        ...product,
        id: undefined,
        storeId,
        createdAt: isNew ? serverTimestamp() : product.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function softDeleteProduct(storeId: string, product: Product) {
  const path = `stores/${storeId}/products/${product.id}`;
  try {
    await updateDoc(doc(db, 'stores', storeId, 'products', product.id), {
      active: false,
      deletedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchInventoryMovements(storeId: string): Promise<InventoryMovement[]> {
  const path = `stores/${storeId}/inventory_movements`;
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'inventory_movements'), orderBy('createdAt', 'desc'), limit(120))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryMovement, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordInventoryMovement(params: {
  store: Store;
  productId: string;
  type: InventoryMovement['type'];
  quantity: number;
  reason: string;
  batchCode?: string;
  expiryDate?: string;
  targetBranchId?: string;
  userId: string;
  userName: string;
}) {
  const { store, productId, type, quantity, reason, batchCode, expiryDate, targetBranchId, userId, userName } = params;
  const prodRef = doc(db, 'stores', store.storeId, 'products', productId);
  const movRef = doc(db, 'stores', store.storeId, 'inventory_movements', generateId('mov'));

  try {
    await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Produto não encontrado no estoque.');
      }
      const prod = prodSnap.data() as Product;
      const delta = type === 'entry' || type === 'return' ? Math.abs(quantity) : type === 'adjustment' ? quantity : -Math.abs(quantity);
      const nextStock = Number(prod.stock) + delta;

      if (nextStock < 0 && !store.allowNegativeStock) {
        throw new Error(`Estoque insuficiente para ${prod.name}. Disponível: ${prod.stock}.`);
      }

      tx.update(prodRef, {
        stock: nextStock,
        ...(batchCode ? { batchCode } : {}),
        ...(expiryDate ? { expiryDate } : {}),
        updatedAt: serverTimestamp(),
      });

      tx.set(
        movRef,
        stripUndefined({
          storeId: store.storeId,
          productId,
          productName: prod.name,
          type,
          quantity: delta,
          previousStock: prod.stock,
          newStock: nextStock,
          reason,
          batchCode,
          expiryDate,
          targetBranchId,
          userId,
          userName,
          createdAt: serverTimestamp(),
        })
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Estoque insuficiente')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.storeId}/products/${productId}`);
  }
}

// ==================== PDV & TRANSAÇÃO DE VENDA ====================

export async function fetchSales(storeId: string): Promise<Sale[]> {
  const path = `stores/${storeId}/sales`;
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'sales'), orderBy('createdAt', 'desc'), limit(150))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function completeSaleTransaction(params: {
  store: Store;
  plan: Plan;
  items: SaleItem[];
  discount: number;
  surcharge: number;
  deliveryFee: number;
  paymentMethod: PaymentMethod;
  paymentSplit?: { method: PaymentMethod; amount: number }[];
  installments?: number;
  channel: 'pdv' | 'storefront' | 'manual';
  customerId?: string;
  customerName?: string;
  employeeId: string;
  employeeName: string;
  openRegisterId?: string;
}): Promise<{ saleId: string; saleNumber: string; limitWarning?: string }> {
  const {
    store,
    plan,
    items,
    discount,
    surcharge,
    deliveryFee,
    paymentMethod,
    paymentSplit,
    installments,
    channel,
    customerId,
    customerName,
    employeeId,
    employeeName,
    openRegisterId,
  } = params;

  const monthKey = currentMonthKey();
  const currentCount = store.monthlySalesMonth === monthKey ? store.monthlySalesCount : 0;

  if (currentCount >= plan.maxSales) {
    throw new Error(
      `Limite mensal de ${plan.maxSales} vendas concluídas do ${plan.name} atingido. Faça upgrade de plano em Assinatura para continuar vendendo.`
    );
  }

  const saleId = generateId('vda');
  const saleNumber = `V${Date.now().toString().slice(-6)}`;
  const subtotal = items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
  const totalCost = items.reduce((acc, it) => acc + (it.costPrice || 0) * it.quantity, 0);
  const total = Math.max(0, subtotal - discount + surcharge + deliveryFee);
  const profit = total - totalCost;

  try {
    await runTransaction(db, async (tx) => {
      const storeRef = doc(db, 'stores', store.storeId);
      const storeSnap = await tx.get(storeRef);
      if (!storeSnap.exists()) throw new Error('Loja não encontrada.');
      const liveStore = storeSnap.data() as Store;
      const liveCount = liveStore.monthlySalesMonth === monthKey ? liveStore.monthlySalesCount : 0;

      if (liveCount >= plan.maxSales) {
        throw new Error(`Limite mensal do ${plan.name} (${plan.maxSales} vendas) atingido.`);
      }

      const prodSnapshots: { ref: ReturnType<typeof doc>; data: Product; item: SaleItem }[] = [];
      for (const item of items) {
        const pRef = doc(db, 'stores', store.storeId, 'products', item.productId);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) throw new Error(`Produto ${item.name} não encontrado.`);
        const pData = pSnap.data() as Product;
        if (pData.stock < item.quantity && !liveStore.allowNegativeStock) {
          throw new Error(`Estoque insuficiente para "${pData.name}" (disponível: ${pData.stock}).`);
        }
        prodSnapshots.push({ ref: pRef, data: pData, item });
      }

      for (const { ref, data, item } of prodSnapshots) {
        const newStock = data.stock - item.quantity;
        tx.update(ref, { stock: newStock, updatedAt: serverTimestamp() });

        const movRef = doc(db, 'stores', store.storeId, 'inventory_movements', generateId('mov'));
        tx.set(movRef, {
          storeId: store.storeId,
          productId: item.productId,
          productName: item.name,
          type: 'sale',
          quantity: -item.quantity,
          previousStock: data.stock,
          newStock,
          reason: `Venda ${saleNumber} (${channel.toUpperCase()})`,
          userId: employeeId,
          userName: employeeName,
          createdAt: serverTimestamp(),
        });

        if (newStock <= data.minStock) {
          const notifRef = doc(db, 'stores', store.storeId, 'notifications', generateId('ntf'));
          tx.set(notifRef, {
            storeId: store.storeId,
            type: 'stock',
            title: 'Estoque baixo',
            message: `${data.name} atingiu ${newStock} unidades (mínimo: ${data.minStock}).`,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      }

      tx.set(
        doc(db, 'stores', store.storeId, 'sales', saleId),
        stripUndefined({
          storeId: store.storeId,
          saleNumber,
          channel,
          customerId,
          customerName: customerName || 'Consumidor Final',
          employeeId,
          employeeName,
          subtotal,
          discount,
          surcharge,
          deliveryFee,
          total,
          totalCost,
          profit,
          paymentMethod,
          paymentSplit,
          installments,
          status: 'completed',
          items,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      const nextCount = liveCount + 1;
      tx.update(storeRef, {
        monthlySalesCount: nextCount,
        monthlySalesMonth: monthKey,
        updatedAt: serverTimestamp(),
      });

      if (nextCount >= Math.floor(plan.maxSales * 0.8) && liveCount < Math.floor(plan.maxSales * 0.8)) {
        tx.set(doc(db, 'stores', store.storeId, 'notifications', generateId('ntf')), {
          storeId: store.storeId,
          type: 'limit',
          title: '80% do limite mensal atingido',
          message: `Você realizou ${nextCount} de ${plan.maxSales} vendas permitidas no ${plan.name}.`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      if (openRegisterId) {
        const regRef = doc(db, 'stores', store.storeId, 'cash_registers', openRegisterId);
        const fieldMap: Record<PaymentMethod, string> = {
          dinheiro: 'cashTotal',
          pix: 'pixTotal',
          debito: 'debitTotal',
          credito: 'creditTotal',
          transferencia: 'transferTotal',
          outros: 'otherTotal',
        };
        const targetField = fieldMap[paymentMethod] || 'otherTotal';
        tx.update(regRef, {
          [targetField]: increment(total),
          expectedBalance: increment(paymentMethod === 'dinheiro' ? total : 0),
        });
        tx.set(doc(db, 'stores', store.storeId, 'cash_movements', generateId('cmov')), {
          storeId: store.storeId,
          registerId: openRegisterId,
          type: 'sale',
          paymentMethod,
          amount: total,
          description: `Venda ${saleNumber}`,
          operatorId: employeeId,
          operatorName: employeeName,
          createdAt: serverTimestamp(),
        });
      }
    });

    const nextCount = currentCount + 1;
    let limitWarning: string | undefined;
    if (nextCount >= plan.maxSales) {
      limitWarning = `Você atingiu 100% do limite do ${plan.name} (${plan.maxSales} vendas).`;
    } else if (nextCount >= Math.floor(plan.maxSales * 0.8)) {
      limitWarning = `Atenção: você atingiu ${Math.round((nextCount / plan.maxSales) * 100)}% do limite do ${plan.name}.`;
    }

    return { saleId, saleNumber, limitWarning };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Limite') || error.message.includes('Estoque'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.storeId}/sales/${saleId}`);
  }
}

export async function cancelOrReturnSale(
  storeId: string,
  sale: Sale,
  newStatus: 'cancelled' | 'returned',
  reason: string,
  userId: string,
  userName: string
) {
  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'stores', storeId, 'sales', sale.id);
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists() || saleSnap.data().status !== 'completed') {
        throw new Error('Somente vendas concluídas podem ser canceladas ou devolvidas.');
      }

      for (const item of sale.items) {
        const pRef = doc(db, 'stores', storeId, 'products', item.productId);
        const pSnap = await tx.get(pRef);
        if (pSnap.exists()) {
          const prev = (pSnap.data() as Product).stock;
          const next = prev + item.quantity;
          tx.update(pRef, { stock: next, updatedAt: serverTimestamp() });
          tx.set(doc(db, 'stores', storeId, 'inventory_movements', generateId('mov')), {
            storeId,
            productId: item.productId,
            productName: item.name,
            type: 'return',
            quantity: item.quantity,
            previousStock: prev,
            newStock: next,
            reason: `${newStatus === 'cancelled' ? 'Cancelamento' : 'Devolução'} ${sale.saleNumber}: ${reason}`,
            userId,
            userName,
            createdAt: serverTimestamp(),
          });
        }
      }

      tx.update(saleRef, {
        status: newStatus,
        cancelReason: reason,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Somente vendas')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}/sales/${sale.id}`);
  }
}

// ==================== PEDIDOS ONLINE & RASTREAMENTO (ACOMPANHE O PEDIDO) ====================

export async function fetchOrders(storeId: string): Promise<Order[]> {
  const path = `stores/${storeId}/orders`;
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'orders'), orderBy('createdAt', 'desc'), limit(120))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<UserOrderSummary[]> {
  const path = `users/${uid}/orders`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'orders'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserOrderSummary, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStorefrontOrder(params: {
  store: Store;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup';
  deliveryAddress?: string;
  deliveryNeighborhood?: string;
  deliveryCity?: string;
  customerLat?: number;
  customerLng?: number;
  items: SaleItem[];
  deliveryFee: number;
  discount: number;
  paymentMethod: PaymentMethod;
  changeFor?: number;
  notes?: string;
  couponCode?: string;
}): Promise<{ orderId: string; orderNumber: string; trackingToken: string; trackingUrl: string }> {
  const {
    store,
    customerUid,
    customerName,
    customerPhone,
    deliveryType,
    deliveryAddress,
    deliveryNeighborhood,
    deliveryCity,
    customerLat,
    customerLng,
    items,
    deliveryFee,
    discount,
    paymentMethod,
    changeFor,
    notes,
    couponCode,
  } = params;

  const orderId = generateId('ped');
  const orderNumber = `P${Date.now().toString().slice(-5)}`;
  const trackingToken = generateTrackingToken();
  const subtotal = items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
  const total = Math.max(0, subtotal + deliveryFee - discount);
  const sLat = store.lat ?? -23.55052;
  const sLng = store.lng ?? -46.633308;
  const cLat = customerLat ?? sLat + 0.018;
  const cLng = customerLng ?? sLng + 0.022;
  const dist = haversineKm(sLat, sLng, cLat, cLng);
  const eta = calculateEtaMinutes(dist);

  try {
    const batch = writeBatch(db);

    batch.set(
      doc(db, 'stores', store.storeId, 'orders', orderId),
      stripUndefined({
        storeId: store.storeId,
        orderNumber,
        trackingToken,
        customerUid,
        customerName,
        customerPhone,
        deliveryType,
        deliveryAddress: deliveryAddress || '',
        deliveryNeighborhood: deliveryNeighborhood || store.neighborhood || 'Centro',
        deliveryCity: deliveryCity || store.city || '',
        customerLat: cLat,
        customerLng: cLng,
        storeLat: sLat,
        storeLng: sLng,
        courierLat: sLat,
        courierLng: sLng,
        distanceKm: dist,
        etaMinutes: eta,
        routeProgress: 0,
        items,
        subtotal,
        deliveryFee,
        discount,
        total,
        paymentMethod,
        changeFor,
        notes: notes || '',
        status: 'received',
        couponCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    batch.set(
      doc(db, 'tracking', trackingToken),
      stripUndefined({
        storeId: store.storeId,
        storeName: store.fantasyName,
        storeWhatsapp: store.whatsapp || '',
        orderId,
        orderNumber,
        trackingToken,
        status: 'received',
        deliveryType,
        customerFirstName: customerName.split(' ')[0],
        deliveryNeighborhood: deliveryNeighborhood || store.neighborhood || 'Centro',
        deliveryCity: deliveryCity || store.city || '',
        storeLat: sLat,
        storeLng: sLng,
        customerLat: cLat,
        customerLng: cLng,
        courierLat: sLat,
        courierLng: sLng,
        distanceKm: dist,
        etaMinutes: eta,
        routeProgress: 0,
        itemsSummary: items.map((i) => `${i.quantity}x ${i.name}`).join(', ').slice(0, 220),
        total,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    batch.set(doc(db, 'users', customerUid, 'orders', orderId), {
      uid: customerUid,
      storeId: store.storeId,
      storeName: store.fantasyName,
      orderId,
      orderNumber,
      trackingToken,
      deliveryType,
      total,
      status: 'received',
      itemsCount: items.reduce((a, b) => a + b.quantity, 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Notificar loja e registrar/atualizar cliente sem travar fluxo principal
    try {
      await setDoc(doc(db, 'stores', store.storeId, 'notifications', generateId('ntf')), {
        storeId: store.storeId,
        type: 'order',
        title: `Novo pedido #${orderNumber}`,
        message: `${customerName} realizou um pedido de ${items.length} item(ns).`,
        read: false,
        createdAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'stores', store.storeId, 'customers', customerUid),
        stripUndefined({
          storeId: store.storeId,
          uid: customerUid,
          name: customerName,
          phone: customerPhone,
          address: deliveryAddress || '',
          neighborhood: deliveryNeighborhood || '',
          city: deliveryCity || '',
          points: Math.floor(total / 10),
          totalSpent: total,
          ordersCount: 1,
          lastOrderAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );
    } catch {
      // ignora erro secundário de cliente se usuário não for membro
    }

    const trackingUrl = `${window.location.origin}/acompanhar/${trackingToken}`;
    return { orderId, orderNumber, trackingToken, trackingUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${store.storeId}/orders/${orderId}`);
  }
}

export async function updateOrderStatusAndTracking(params: {
  store: Store;
  order: Order;
  status: OrderStatus;
  rejectReason?: string;
  courier?: { id: string; name: string; phone?: string };
  courierLat?: number;
  courierLng?: number;
  courierSpeedKmh?: number;
}): Promise<{ dispatchToken?: string; collectedAt?: string }> {
  const { store, order, status, rejectReason, courier, courierLat, courierLng, courierSpeedKmh } = params;
  const sLat = order.storeLat ?? store.lat ?? -23.55052;
  const sLng = order.storeLng ?? store.lng ?? -46.633308;
  const cLat = order.customerLat ?? sLat + 0.018;
  const cLng = order.customerLng ?? sLng + 0.022;

  const activeLat =
    courierLat ??
    (status === 'delivered' ? cLat : status === 'on_the_way' ? order.courierLat ?? sLat : sLat);
  const activeLng =
    courierLng ??
    (status === 'delivered' ? cLng : status === 'on_the_way' ? order.courierLng ?? sLng : sLng);

  const totalDist = Math.max(0.1, haversineKm(sLat, sLng, cLat, cLng));
  const remainingDist = status === 'delivered' ? 0 : haversineKm(activeLat, activeLng, cLat, cLng);
  const progress =
    status === 'delivered'
      ? 100
      : status === 'on_the_way'
        ? Math.min(96, Math.max(8, Math.round(((totalDist - remainingDist) / totalDist) * 100)))
        : status === 'collected'
          ? 8
          : status === 'ready'
            ? 5
            : 0;
  const eta = status === 'delivered' ? 0 : calculateEtaMinutes(remainingDist, courierSpeedKmh ?? 28);

  const dispatchToken =
    order.dispatchToken ||
    (status === 'collected' || status === 'on_the_way' ? generateTrackingToken() : undefined);
  const collectedAt =
    order.collectedAt ||
    (status === 'collected' || status === 'on_the_way' ? new Date().toISOString() : undefined);

  const resolvedCourierId = courier?.id ?? order.courierId;
  const resolvedCourierName = courier?.name ?? order.courierName;
  const resolvedCourierPhone = courier?.phone ?? order.courierPhone;

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'stores', store.storeId, 'orders', order.id);
    batch.update(
      orderRef,
      stripUndefined({
        status,
        rejectReason: rejectReason ?? order.rejectReason,
        courierId: resolvedCourierId,
        courierName: resolvedCourierName,
        courierPhone: resolvedCourierPhone,
        courierLat: activeLat,
        courierLng: activeLng,
        courierSpeedKmh: courierSpeedKmh ?? order.courierSpeedKmh ?? 28,
        distanceKm: remainingDist,
        etaMinutes: eta,
        routeProgress: progress,
        dispatchToken,
        collectedAt,
        updatedAt: serverTimestamp(),
      })
    );

    const trackRef = doc(db, 'tracking', order.trackingToken);
    batch.set(
      trackRef,
      stripUndefined({
        storeId: store.storeId,
        storeName: store.fantasyName,
        storeWhatsapp: store.whatsapp || '',
        orderId: order.id,
        orderNumber: order.orderNumber,
        trackingToken: order.trackingToken,
        status,
        deliveryType: order.deliveryType,
        customerFirstName: order.customerName.split(' ')[0],
        deliveryNeighborhood: order.deliveryNeighborhood || store.neighborhood || 'Centro',
        deliveryCity: order.deliveryCity || store.city || '',
        storeLat: sLat,
        storeLng: sLng,
        customerLat: cLat,
        customerLng: cLng,
        courierName: resolvedCourierName ?? 'Entregador da loja',
        courierPhone: resolvedCourierPhone ?? store.whatsapp ?? '',
        courierLat: activeLat,
        courierLng: activeLng,
        courierSpeedKmh: courierSpeedKmh ?? order.courierSpeedKmh ?? 28,
        distanceKm: remainingDist,
        etaMinutes: eta,
        routeProgress: progress,
        itemsSummary: order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ').slice(0, 220),
        total: order.total,
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );

    if (dispatchToken) {
      const storeAddressParts = [
        store.street ? `${store.street}${store.number ? `, ${store.number}` : ''}` : '',
        store.neighborhood || '',
        store.city ? `${store.city}${store.state ? `/${store.state}` : ''}` : '',
      ].filter(Boolean);

      batch.set(
        doc(db, 'courier_dispatches', dispatchToken),
        stripUndefined({
          dispatchToken,
          storeId: store.storeId,
          storeName: store.fantasyName,
          storeAddress: storeAddressParts.join(' - '),
          storePhone: store.whatsapp || '',
          orderId: order.id,
          orderNumber: order.orderNumber,
          trackingToken: order.trackingToken,
          status,
          customerName: order.customerName,
          customerPhone: order.customerPhone || '',
          deliveryAddress: order.deliveryAddress || '',
          deliveryNeighborhood: order.deliveryNeighborhood || store.neighborhood || '',
          deliveryCity: order.deliveryCity || store.city || '',
          customerLat: cLat,
          customerLng: cLng,
          courierId: resolvedCourierId,
          courierName: resolvedCourierName ?? 'Entregador da loja',
          courierPhone: resolvedCourierPhone ?? '',
          items: order.items,
          subtotal: order.subtotal,
          deliveryFee: order.deliveryFee,
          discount: order.discount,
          total: order.total,
          paymentMethod: order.paymentMethod,
          changeFor: order.changeFor,
          notes: order.notes || '',
          collectedAt,
          createdAt: order.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    if (order.customerUid) {
      batch.set(
        doc(db, 'users', order.customerUid, 'orders', order.id),
        stripUndefined({
          uid: order.customerUid,
          storeId: store.storeId,
          storeName: store.fantasyName,
          orderId: order.id,
          orderNumber: order.orderNumber,
          trackingToken: order.trackingToken,
          deliveryType: order.deliveryType,
          total: order.total,
          status,
          itemsCount: order.items.reduce((a, b) => a + b.quantity, 0),
          createdAt: order.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    await batch.commit();
    return { dispatchToken, collectedAt };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${store.storeId}/orders/${order.id}`);
  }
}

export async function fetchTrackingByToken(trackingToken: string): Promise<LiveTracking | null> {
  const path = `tracking/${trackingToken}`;
  try {
    const snap = await getDoc(doc(db, 'tracking', trackingToken));
    if (!snap.exists()) return null;
    return { trackingId: snap.id, ...(snap.data() as Omit<LiveTracking, 'trackingId'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCourierDispatchByToken(dispatchToken: string): Promise<CourierDispatch | null> {
  const path = `courier_dispatches/${dispatchToken}`;
  try {
    const snap = await getDoc(doc(db, 'courier_dispatches', dispatchToken));
    if (!snap.exists()) return null;
    return { dispatchToken: snap.id, ...(snap.data() as Omit<CourierDispatch, 'dispatchToken'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function buildCourierDispatchWhatsAppText(
  data: {
    storeName: string;
    orderNumber: string;
    customerName: string;
    customerPhone?: string;
    deliveryAddress?: string;
    deliveryNeighborhood?: string;
    deliveryCity?: string;
    courierName?: string;
    items: SaleItem[];
    deliveryFee: number;
    total: number;
    paymentMethod: PaymentMethod;
    changeFor?: number;
    notes?: string;
  },
  dispatchUrl: string
): string {
  const payMap: Record<PaymentMethod, string> = {
    dinheiro: 'Dinheiro',
    pix: 'Pix',
    debito: 'Cartão de Débito (levar maquininha)',
    credito: 'Cartão de Crédito (levar maquininha)',
    transferencia: 'Transferência',
    outros: 'Outros',
  };
  const totalFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(data.total || 0);
  const feeFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(data.deliveryFee || 0);
  const itemsLines = data.items
    .map((it) => `• ${it.quantity}x ${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ''}`)
    .join('\n');
  const addressFull = [
    data.deliveryAddress || 'Endereço não informado',
    data.deliveryNeighborhood ? `Bairro: ${data.deliveryNeighborhood}` : '',
    data.deliveryCity || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const lines = [
    `🛵 *COMANDA DE ENTREGA — PEDIDO COLETADO #${data.orderNumber}*`,
    `🏪 Loja: *${data.storeName}*`,
    data.courierName ? `👤 Entregador: ${data.courierName}` : '',
    '',
    `📦 *CLIENTE:* ${data.customerName}`,
    data.customerPhone ? `📞 Telefone/Whats: ${data.customerPhone}` : '',
    `📍 *ENDEREÇO:* ${addressFull}`,
    '',
    '🧾 *ITENS DO PEDIDO:*',
    itemsLines,
    '',
    `🚚 Taxa de entrega: ${feeFmt}`,
    `💰 *TOTAL A COBRAR:* *${totalFmt}*`,
    `💳 Pagamento: ${payMap[data.paymentMethod] || data.paymentMethod}`,
    data.paymentMethod === 'dinheiro' && data.changeFor
      ? `💵 Troco para: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(data.changeFor)}`
      : '',
    data.notes ? `📝 Obs: ${data.notes}` : '',
    '',
    `📄 *COMANDA VIRTUAL COMPLETA (com GPS e impressão):*`,
    dispatchUrl,
  ];

  return lines.filter((l) => l !== '').join('\n');
}

// ==================== CAIXA & FINANCEIRO ====================

export async function fetchCashRegisters(storeId: string): Promise<CashRegister[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'cash_registers'), orderBy('createdAt', 'desc'), limit(40))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashRegister, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `stores/${storeId}/cash_registers`);
  }
}

export async function fetchCashMovements(storeId: string): Promise<CashMovement[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'cash_movements'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashMovement, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `stores/${storeId}/cash_movements`);
  }
}

export async function openCashRegister(storeId: string, openingBalance: number, operatorId: string, operatorName: string) {
  const id = generateId('cx');
  try {
    await setDoc(doc(db, 'stores', storeId, 'cash_registers', id), {
      storeId,
      operatorId,
      operatorName,
      openingBalance,
      expectedBalance: openingBalance,
      cashTotal: 0,
      pixTotal: 0,
      debitTotal: 0,
      creditTotal: 0,
      transferTotal: 0,
      otherTotal: 0,
      status: 'open',
      openedAt: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${storeId}/cash_registers/${id}`);
  }
}

export async function addCashMovement(params: {
  storeId: string;
  registerId: string;
  type: 'sangria' | 'reforco' | 'in' | 'out';
  paymentMethod: PaymentMethod;
  amount: number;
  description: string;
  operatorId: string;
  operatorName: string;
}) {
  const { storeId, registerId, type, paymentMethod, amount, description, operatorId, operatorName } = params;
  const movId = generateId('cmov');
  const delta = type === 'sangria' || type === 'out' ? -Math.abs(amount) : Math.abs(amount);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stores', storeId, 'cash_movements', movId), {
      storeId,
      registerId,
      type,
      paymentMethod,
      amount: Math.abs(amount),
      description,
      operatorId,
      operatorName,
      createdAt: serverTimestamp(),
    });
    if (paymentMethod === 'dinheiro') {
      batch.update(doc(db, 'stores', storeId, 'cash_registers', registerId), {
        expectedBalance: increment(delta),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${storeId}/cash_movements/${movId}`);
  }
}

export async function closeCashRegister(storeId: string, register: CashRegister, countedBalance: number, notes: string) {
  const difference = countedBalance - register.expectedBalance;
  try {
    await updateDoc(doc(db, 'stores', storeId, 'cash_registers', register.id), {
      closingBalance: countedBalance,
      difference,
      notes,
      status: 'closed',
      closedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}/cash_registers/${register.id}`);
  }
}

export async function fetchFinancialEntries(storeId: string): Promise<FinancialEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', storeId, 'financial_entries'), orderBy('createdAt', 'desc'), limit(150))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `stores/${storeId}/financial_entries`);
  }
}

export async function saveFinancialEntry(storeId: string, entry: Omit<FinancialEntry, 'id' | 'storeId' | 'createdAt'> & { id?: string }) {
  const id = entry.id || generateId('fin');
  try {
    await setDoc(
      doc(db, 'stores', storeId, 'financial_entries', id),
      stripUndefined({
        ...entry,
        id: undefined,
        storeId,
        createdAt: serverTimestamp(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${storeId}/financial_entries/${id}`);
  }
}

export async function markFinancialPaid(storeId: string, entryId: string) {
  try {
    await updateDoc(doc(db, 'stores', storeId, 'financial_entries', entryId), {
      status: 'paid',
      paidAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}/financial_entries/${entryId}`);
  }
}

// ==================== FORNECEDORES, COMPRAS, CLIENTES, CUPONS, EQUIPE, FILIAIS ====================

export async function fetchCollectionList<T>(storeId: string, colName: string, maxItems = 120): Promise<T[]> {
  const path = `stores/${storeId}/${colName}`;
  try {
    const snap = await getDocs(query(collection(db, 'stores', storeId, colName), limit(maxItems)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGenericStoreDoc(storeId: string, colName: string, id: string, data: Record<string, unknown>) {
  const path = `stores/${storeId}/${colName}/${id}`;
  try {
    await setDoc(
      doc(db, 'stores', storeId, colName, id),
      stripUndefined({
        ...data,
        storeId,
        createdAt: data.createdAt || serverTimestamp(),
      }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGenericStoreDoc(storeId: string, colName: string, id: string) {
  try {
    await deleteDoc(doc(db, 'stores', storeId, colName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/${colName}/${id}`);
  }
}

export async function saveStoreMember(params: {
  store: Store;
  memberUid: string;
  name: string;
  email: string;
  phone?: string;
  role: StoreMemberRole;
  permissions: StoreMember['permissions'];
  active: boolean;
  isAvailable?: boolean;
}) {
  const { store, memberUid, name, email, phone, role, permissions, active, isAvailable } = params;
  const cleanId = memberUid.replace(/[^a-zA-Z0-9_\-]/g, '_');
  try {
    const existingMember = await getDoc(doc(db, 'stores', store.storeId, 'members', cleanId));
    await setDoc(
      doc(db, 'stores', store.storeId, 'members', cleanId),
      stripUndefined({
        storeId: store.storeId,
        uid: cleanId,
        name,
        email,
        phone,
        role,
        permissions,
        isAvailable: isAvailable ?? true,
        active,
        createdAt: existingMember.exists() ? existingMember.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await setDoc(
      doc(db, 'user_memberships', `${cleanId}_${store.storeId}`),
      {
        uid: cleanId,
        storeId: store.storeId,
        storeName: store.fantasyName,
        storeSlug: store.slug,
        role,
        active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.storeId}/members/${cleanId}`);
  }
}

export async function provisionStoreMemberAccount(params: {
  store: Store;
  name: string;
  email: string;
  phone?: string;
  role: StoreMemberRole;
  permissions: StoreMember['permissions'];
  active: boolean;
  isAvailable?: boolean;
}): Promise<{
  memberUid: string;
  email: string;
  tempPassword: string;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.name.trim();
  if (!cleanEmail) {
    throw new Error('Informe o e-mail de acesso do colaborador.');
  }
  const tempPassword = generateTemporaryPassword();
  const memberUid = await provisionSecondaryEmailAccount(cleanEmail, tempPassword, cleanName);
  await saveStoreMember({
    store: params.store,
    memberUid,
    name: cleanName,
    email: cleanEmail,
    phone: params.phone?.trim(),
    role: params.role,
    permissions: params.permissions,
    active: params.active,
    isAvailable: params.isAvailable,
  });
  return {
    memberUid,
    email: cleanEmail,
    tempPassword,
  };
}

export async function recordSubscriptionPayment(params: {
  store: Store;
  plan: Plan;
  method: 'pix' | 'credit_card';
  gatewayTxId: string;
  pixCopyPaste?: string | null;
  amount?: number;
  includesAssistedSetupFee?: boolean;
  description?: string;
}) {
  const { store, plan, method, gatewayTxId, pixCopyPaste, amount, includesAssistedSetupFee, description } = params;
  const resolvedAmount = typeof amount === 'number' && amount >= 0 ? amount : plan.priceMonthly;
  const paymentId = generateId('pag');
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  try {
    await setDoc(
      doc(db, 'stores', store.storeId, 'payments', paymentId),
      stripUndefined({
        storeId: store.storeId,
        subscriptionId: 'current',
        planId: plan.id,
        amount: resolvedAmount,
        includesAssistedSetupFee: Boolean(includesAssistedSetupFee),
        description:
          description ||
          (includesAssistedSetupFee
            ? `1ª Mensalidade com Criação Assistida (${plan.name})`
            : `Mensalidade ${plan.name}`),
        method,
        status: 'confirmed',
        gatewayTxId,
        pixCopyPaste: pixCopyPaste || undefined,
        paidAt: now.toISOString(),
        createdAt: serverTimestamp(),
      })
    );
    await setDoc(
      doc(db, 'stores', store.storeId, 'subscriptions', 'current'),
      stripUndefined({
        storeId: store.storeId,
        planId: plan.id,
        planName: plan.name,
        priceMonthly: plan.priceMonthly,
        assistedSetupFeePaid: includesAssistedSetupFee ? true : store.assistedSetupFeePaid,
        status: 'active',
        currentPeriodStart: now.toISOString(),
        currentPeriodEnd: nextMonth.toISOString(),
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      }),
      { merge: true }
    );
    await updateDoc(
      doc(db, 'stores', store.storeId),
      stripUndefined({
        planId: plan.id,
        status: 'active',
        assistedSetupFeePaid: includesAssistedSetupFee ? true : store.assistedSetupFeePaid,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${store.storeId}/payments/${paymentId}`);
  }
}

export type { Supplier, Purchase, Customer, Coupon, Branch, Subscription, PaymentRecord, StoreNotification };
