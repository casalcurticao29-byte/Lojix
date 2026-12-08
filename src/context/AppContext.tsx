import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  ROLE_DEFAULT_PERMISSIONS,
  SUPER_ADMIN_EMAIL,
} from '../constants/commerce';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  bootstrapDefaultPlatformDocs,
  fetchBroadcasts,
  fetchPlans,
  fetchPlatformSettings,
  fetchStoreById,
  fetchUserMemberships,
  fetchUserProfileAndPrivate,
  logPlatformAudit,
  syncUserAccount,
} from '../services/firestoreService';
import {
  Broadcast,
  Plan,
  PlatformSettings,
  Store,
  StoreMember,
  StorePermissions,
  UserMembership,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  userPrivateInfo: UserPrivateInfo | null;
  isSuperAdmin: boolean;
  memberships: UserMembership[];
  activeStore: Store | null;
  activePermissions: StorePermissions;
  activeRoleLabel: string;
  supportModeStore: Store | null;
  platformSettings: PlatformSettings;
  plans: Plan[];
  broadcasts: Broadcast[];
  theme: 'light' | 'dark';
  routePath: string;
  toasts: ToastItem[];
  toggleTheme: () => void;
  navigate: (path: string) => void;
  notify: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  signInGoogle: (preferredRole?: UserRole) => Promise<User | null>;
  signInEmail: (email: string, pass: string) => Promise<User | null>;
  registerEmail: (name: string, email: string, pass: string, role: UserRole) => Promise<User | null>;
  resetPassword: (email: string) => Promise<void>;
  completeFirstLoginPasswordChange: (newPassword: string, currentTempPassword?: string) => Promise<boolean>;
  configureAdminPassword: (newPassword: string, currentPassword?: string) => Promise<boolean>;
  logout: (redirectPath?: unknown) => Promise<void>;
  selectStore: (storeId: string) => Promise<void>;
  enterSupportView: (store: Store) => Promise<void>;
  exitSupportView: () => void;
  refreshUserAndStores: () => Promise<void>;
  refreshPlatform: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userPrivateInfo, setUserPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const [activePermissions, setActivePermissions] = useState<StorePermissions>(ROLE_DEFAULT_PERMISSIONS.owner);
  const [activeRoleLabel, setActiveRoleLabel] = useState<string>('Proprietário');
  const [supportModeStore, setSupportModeStore] = useState<Store | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [plans, setPlans] = useState<Plan[]>(DEFAULT_PLANS);
  const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('multilojas_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [routePath, setRoutePath] = useState<string>(() => {
    return window.location.pathname + window.location.search;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('multilojas_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
      setRoutePath(path);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshPlatform = useCallback(async () => {
    try {
      const [settings, planList] = await Promise.all([fetchPlatformSettings(), fetchPlans()]);
      setPlatformSettings(settings);
      setPlans(planList);
      if (auth.currentUser) {
        const bList = await fetchBroadcasts();
        setBroadcasts(bList);
      }
    } catch (err) {
      console.warn('Erro ao carregar configurações da plataforma:', err);
    }
  }, []);

  const loadStoreMemberContext = useCallback(async (storeId: string, uid: string) => {
    const store = await fetchStoreById(storeId);
    if (!store) return;
    setActiveStore(store);
    localStorage.setItem('multilojas_active_store', storeId);

    if (store.ownerId === uid) {
      setActivePermissions(ROLE_DEFAULT_PERMISSIONS.owner);
      setActiveRoleLabel('Proprietário');
      return;
    }

    try {
      const memSnap = await getDoc(doc(db, 'stores', storeId, 'members', uid));
      if (memSnap.exists()) {
        const mem = memSnap.data() as StoreMember;
        setActivePermissions(mem.permissions || ROLE_DEFAULT_PERMISSIONS[mem.role]);
        setActiveRoleLabel(mem.role);
      }
    } catch {
      setActivePermissions(ROLE_DEFAULT_PERMISSIONS.attendant);
    }
  }, []);

  const refreshUserAndStores = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setUserProfile(null);
      setUserPrivateInfo(null);
      setIsSuperAdmin(false);
      setMemberships([]);
      setActiveStore(null);
      return;
    }

    const adminCheck =
      current.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() && current.emailVerified;
    let isAdm = adminCheck;
    if (!isAdm && !current.isAnonymous) {
      try {
        const admSnap = await getDoc(doc(db, 'admins', current.uid));
        isAdm = admSnap.exists();
      } catch {
        isAdm = false;
      }
    }
    setIsSuperAdmin(isAdm);

    if (isAdm && current.email) {
      await bootstrapDefaultPlatformDocs(current.uid, current.email);
    }

    try {
      const [{ profile, privateInfo }, memList] = await Promise.all([
        fetchUserProfileAndPrivate(current.uid),
        fetchUserMemberships(current.uid),
      ]);
      setUserProfile(profile);
      setUserPrivateInfo(privateInfo);
      setMemberships(memList.filter((m) => m.active));

      const preferredStoreId = localStorage.getItem('multilojas_active_store');
      const targetMem =
        memList.find((m) => m.active && m.storeId === preferredStoreId) ||
        memList.find((m) => m.active);
      if (targetMem) {
        await loadStoreMemberContext(targetMem.storeId, current.uid);
      } else {
        setActiveStore(null);
      }
    } catch (err) {
      console.warn('Erro ao carregar perfil e lojas:', err);
    }
  }, [loadStoreMemberContext]);

  useEffect(() => {
    refreshPlatform();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        await refreshUserAndStores();
        await refreshPlatform();
      } else {
        setUserProfile(null);
        setUserPrivateInfo(null);
        setIsSuperAdmin(false);
        setMemberships([]);
        setActiveStore(null);
        setSupportModeStore(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshPlatform, refreshUserAndStores]);

  const signInGoogle = async (preferredRole: UserRole = 'merchant'): Promise<User | null> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      try {
        await syncUserAccount(
          cred.user.uid,
          cred.user.displayName || 'Usuário',
          cred.user.email || '',
          preferredRole,
          cred.user.photoURL || undefined
        );
      } catch (syncErr) {
        console.warn('Aviso ao sincronizar perfil Google:', syncErr);
      }
      await refreshUserAndStores();
      notify('success', `Bem-vindo(a), ${cred.user.displayName || cred.user.email}!`);
      return cred.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        notify(
          'error',
          'Este domínio precisa estar em Domínios Autorizados no Firebase Console (Authentication > Configurações > Domínios autorizados).'
        );
      } else if (code === 'auth/popup-blocked') {
        notify(
          'error',
          'O navegador bloqueou a janela do Google. Libere pop-ups para este site ou use e-mail e senha.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        notify('info', 'Login com Google cancelado.');
      } else {
        const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
        notify('error', msg);
      }
      return null;
    }
  };

  const signInEmail = async (email: string, pass: string): Promise<User | null> => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
      const [{ profile }, memList] = await Promise.all([
        fetchUserProfileAndPrivate(cred.user.uid),
        fetchUserMemberships(cred.user.uid),
      ]);
      if (!profile) {
        const defaultRole: UserRole = memList.some((m) => m.active) ? 'employee' : 'customer';
        await syncUserAccount(
          cred.user.uid,
          cred.user.displayName || 'Usuário',
          cred.user.email || email.trim(),
          defaultRole
        ).catch(() => undefined);
      }
      if (!cred.user.emailVerified && !profile?.provisionedByAdmin && memList.length === 0) {
        notify('info', 'Seu e-mail ainda não foi verificado. Verifique sua caixa de entrada ou entre com Google.');
      } else {
        notify('success', 'Login realizado com sucesso!');
      }
      await refreshUserAndStores();
      return cred.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        notify('error', 'Login por e-mail/senha não habilitado no Firebase Console. Utilize "Entrar com Google" ou ative Email/Password em Authentication.');
      } else {
        notify('error', 'E-mail ou senha inválidos.');
      }
      return null;
    }
  };

  const registerEmail = async (
    name: string,
    email: string,
    pass: string,
    role: UserRole
  ): Promise<User | null> => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user).catch(() => undefined);
      await syncUserAccount(cred.user.uid, name.trim(), email.trim(), role);
      notify(
        'success',
        'Conta criada! Enviamos um link de confirmação para o seu e-mail para liberar todas as gravações.'
      );
      await refreshUserAndStores();
      return cred.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        notify(
          'error',
          'Provedor E-mail/Senha desativado no Firebase Console (Authentication > Sign-in method). Use "Entrar com Google" para acesso imediato.'
        );
      } else if (code === 'auth/email-already-in-use') {
        notify('error', 'Este e-mail já está cadastrado.');
      } else {
        notify('error', err instanceof Error ? err.message : 'Não foi possível criar a conta.');
      }
      return null;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      notify('success', 'E-mail de recuperação de senha enviado!');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Erro ao enviar recuperação de senha.');
    }
  };

  const completeFirstLoginPasswordChange = async (
    newPassword: string,
    currentTempPassword?: string
  ): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    try {
      try {
        await updatePassword(current, newPassword);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login' && current.email && currentTempPassword) {
          const cred = EmailAuthProvider.credential(current.email, currentTempPassword);
          await reauthenticateWithCredential(current, cred);
          await updatePassword(current, newPassword);
        } else {
          throw err;
        }
      }

      await updateDoc(doc(db, 'users', current.uid), {
        mustChangePassword: false,
        updatedAt: serverTimestamp(),
      });

      await refreshUserAndStores();
      notify('success', 'Nova senha definida! Seu painel da loja está liberado.');
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        notify('error', 'Informe a senha provisória atual para confirmar a troca da senha.');
      } else if (code === 'auth/weak-password') {
        notify('error', 'Escolha uma senha mais forte com pelo menos 6 caracteres.');
      } else {
        notify('error', err instanceof Error ? err.message : 'Não foi possível atualizar a senha.');
      }
      return false;
    }
  };

  const configureAdminPassword = async (
    newPassword: string,
    currentPassword?: string
  ): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current || !current.email) return false;
    if (newPassword.length < 6) {
      notify('error', 'A senha deve ter pelo menos 6 caracteres.');
      return false;
    }

    const hasPasswordProvider = current.providerData.some((p) => p.providerId === 'password');
    const hasGoogleProvider = current.providerData.some((p) => p.providerId === 'google.com');

    try {
      if (!hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(current.email, newPassword);
        try {
          await linkWithCredential(current, cred);
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code || '';
          if (code === 'auth/requires-recent-login' && hasGoogleProvider) {
            await reauthenticateWithPopup(current, googleProvider);
            await linkWithCredential(current, cred);
          } else {
            throw err;
          }
        }
        await current.reload().catch(() => undefined);
        setUser(auth.currentUser);
        notify('success', 'Senha configurada! Agora você pode entrar com e-mail e senha ou com Google.');
        return true;
      }

      try {
        await updatePassword(current, newPassword);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login') {
          if (currentPassword) {
            const cred = EmailAuthProvider.credential(current.email, currentPassword);
            await reauthenticateWithCredential(current, cred);
            await updatePassword(current, newPassword);
          } else if (hasGoogleProvider) {
            await reauthenticateWithPopup(current, googleProvider);
            await updatePassword(current, newPassword);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
      notify('success', 'Senha do administrador atualizada com sucesso!');
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        notify(
          'error',
          'Ative o provedor E-mail/senha no Firebase Console (Authentication > Método de login) para habilitar login com senha.'
        );
      } else if (code === 'auth/requires-recent-login') {
        notify('error', 'Informe sua senha atual para confirmar a alteração.');
      } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        notify('error', 'A senha atual informada está incorreta.');
      } else if (code === 'auth/weak-password') {
        notify('error', 'Escolha uma senha mais forte (mínimo 6 caracteres).');
      } else {
        notify('error', err instanceof Error ? err.message : 'Não foi possível salvar a senha.');
      }
      return false;
    }
  };

  const logout = async (redirectPath?: unknown) => {
    await signOut(auth);
    setSupportModeStore(null);
    setActiveStore(null);
    const target = typeof redirectPath === 'string' ? redirectPath : '/';
    navigate(target);
    notify('info', 'Você saiu da sua conta.');
  };

  const selectStore = async (storeId: string) => {
    if (!user) return;
    setSupportModeStore(null);
    await loadStoreMemberContext(storeId, user.uid);
  };

  const enterSupportView = async (store: Store) => {
    if (!isSuperAdmin || !user) return;
    setSupportModeStore(store);
    setActiveStore(store);
    setActivePermissions(ROLE_DEFAULT_PERMISSIONS.owner);
    setActiveRoleLabel('Suporte Super Admin');
    await logPlatformAudit(
      user.uid,
      user.email || '',
      'SUPPORT_VIEW_ENTER',
      store.storeId,
      `Acesso de suporte ao painel da loja ${store.fantasyName}`
    );
    navigate('/painel');
    notify('info', `Modo suporte ativo para: ${store.fantasyName}`);
  };

  const exitSupportView = () => {
    setSupportModeStore(null);
    refreshUserAndStores();
    navigate('/admin');
  };

  return (
    <AppContext.Provider
      value={{
        authReady,
        user,
        userProfile,
        userPrivateInfo,
        isSuperAdmin,
        memberships,
        activeStore,
        activePermissions,
        activeRoleLabel,
        supportModeStore,
        platformSettings,
        plans,
        broadcasts,
        theme,
        routePath,
        toasts,
        toggleTheme,
        navigate,
        notify,
        dismissToast,
        signInGoogle,
        signInEmail,
        registerEmail,
        resetPassword,
        completeFirstLoginPasswordChange,
        configureAdminPassword,
        logout,
        selectStore,
        enterSupportView,
        exitSupportView,
        refreshUserAndStores,
        refreshPlatform,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
