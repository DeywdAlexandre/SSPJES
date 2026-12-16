import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
    User as FirebaseUser,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import {
    BOOTSTRAP_MASTER_EMAIL,
    auth,
    db,
    ensureFirestoreSeed,
    googleProvider,
    isFirebaseConfigured,
} from '../lib/firebase';
import {
    DomainReadFlags,
    TabPermissionKey,
    TabPermissionsMap,
    canEditTab as checkCanEditTab,
    canViewTab as checkCanViewTab,
    canViewTabType as checkCanViewTabType,
    createEmptyPermissions,
    createFullPermissions,
    getDomainReadFlags,
    resolveUserPermissions,
} from '../lib/permissions';
import { usersService } from '../services';
import { clearAllServiceCache } from '../services/memoryCache';

export interface UserRoleStatus {
    is_master: boolean;
    module_p1: boolean;
    module_pjes: boolean;
    module_sstran: boolean;
}

export interface WebUser {
    id: string;
    name: string;
    email: string;
    is_master: boolean;
    module_p1: boolean;
    module_pjes: boolean;
    module_sstran: boolean;
    permissions: TabPermissionsMap;
}

interface AuthContextType {
    user: WebUser | null;
    roles: UserRoleStatus;
    permissions: TabPermissionsMap;
    domainReads: DomainReadFlags;
    canViewTab: (key: TabPermissionKey) => boolean;
    canEditTab: (key: TabPermissionKey) => boolean;
    canViewTabType: (tabType: string) => boolean;
    login: (email: string, pass: string) => Promise<void>;
    loginWithGoogle: () => Promise<void>;
    logout: () => Promise<void> | void;
    isLoading: boolean;
    authError: string | null;
}

const SESSION_KEY = 'pmpe_web_session';

const defaultAdminUser: WebUser = {
    id: 'web_master',
    name: 'Administrador Web',
    email: 'admin@pmpe.local',
    is_master: true,
    module_p1: true,
    module_pjes: true,
    module_sstran: true,
    permissions: createFullPermissions(),
};

const toRoles = (u: WebUser | null): UserRoleStatus => ({
    is_master: Boolean(u?.is_master),
    module_p1: Boolean(u?.module_p1),
    module_pjes: Boolean(u?.module_pjes),
    module_sstran: Boolean(u?.module_sstran),
});

const buildWebUser = (id: string, raw: Record<string, any>): WebUser => ({
    id,
    name: String(raw.name || 'Operador'),
    email: String(raw.email || ''),
    is_master: Boolean(raw.is_master),
    module_p1: Boolean(raw.module_p1),
    module_pjes: Boolean(raw.module_pjes),
    module_sstran: Boolean(raw.module_sstran),
    permissions: resolveUserPermissions(raw),
});

const getInitialLocalUser = (): WebUser | null => {
    if (isFirebaseConfigured) return null;
    if (typeof window === 'undefined') return defaultAdminUser;
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (raw === 'null') return null;
        if (raw) {
            const parsed = JSON.parse(raw);
            return buildWebUser(String(parsed.id || 'web_master'), parsed);
        }
    } catch {
        // fallback para sessão padrão
    }
    return defaultAdminUser;
};

const AuthContext = createContext<AuthContextType>({
    user: null,
    roles: toRoles(null),
    permissions: createEmptyPermissions(),
    domainReads: getDomainReadFlags(null),
    canViewTab: () => false,
    canEditTab: () => false,
    canViewTabType: () => false,
    login: async () => {},
    loginWithGoogle: async () => {},
    logout: () => {},
    isLoading: isFirebaseConfigured,
    authError: null,
});

export const useAuth = () => useContext(AuthContext);

async function resolveFirebaseUserProfile(fbUser: FirebaseUser): Promise<WebUser | null> {
    if (!db) return null;

    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
        const data = snap.data();
        return buildWebUser(fbUser.uid, {
            ...data,
            name: data.name || fbUser.displayName || 'Operador',
            email: data.email || fbUser.email || '',
        });
    }

    const emailLower = (fbUser.email || '').trim().toLowerCase();
    if (!emailLower || !fbUser.emailVerified) {
        return null;
    }

    // Bootstrap seguro do administrador master inicial
    if (emailLower === BOOTSTRAP_MASTER_EMAIL) {
        const masterProfile = {
            name: fbUser.displayName || 'Administrador Master (9 CIPM)',
            email: emailLower,
            username: emailLower.split('@')[0],
            is_master: true,
            module_p1: true,
            module_pjes: true,
            module_sstran: true,
            permissions: createFullPermissions(),
            created: new Date().toISOString(),
        };
        await setDoc(userRef, masterProfile);
        return buildWebUser(fbUser.uid, masterProfile);
    }

    // Autocadastro fechado via convite previamente criado pelo Master
    const inviteRef = doc(db, 'user_invites', emailLower);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
        return null;
    }

    const invite = inviteSnap.data();
    const invitedProfile: Record<string, any> = {
        name: fbUser.displayName || String(invite.name || emailLower),
        email: emailLower,
        username: String(invite.username || emailLower.split('@')[0]),
        is_master: Boolean(invite.is_master),
        module_p1: Boolean(invite.module_p1),
        module_pjes: Boolean(invite.module_pjes),
        module_sstran: Boolean(invite.module_sstran),
        created: new Date().toISOString(),
    };
    if (invite.permissions && typeof invite.permissions === 'object') {
        invitedProfile.permissions = invite.permissions;
    }

    await setDoc(userRef, invitedProfile);
    await deleteDoc(inviteRef).catch((err) => {
        console.warn('Convite consumido não pôde ser removido automaticamente:', err);
    });

    return buildWebUser(fbUser.uid, invitedProfile);
}

/**
 * Provedor de autenticação (Firebase Auth em produção / fallback local sem .env.local).
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<WebUser | null>(getInitialLocalUser);
    const [isLoading, setIsLoading] = useState<boolean>(isFirebaseConfigured);
    const [authError, setAuthError] = useState<string | null>(null);

    useEffect(() => {
        if (!isFirebaseConfigured || !auth) {
            setIsLoading(false);
            return;
        }

        const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
            if (!fbUser) {
                setUser(null);
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            try {
                const profile = await resolveFirebaseUserProfile(fbUser);
                if (!profile) {
                    await signOut(auth!);
                    setUser(null);
                    setAuthError('Acesso não autorizado. Solicite ao Administrador Master o cadastro do seu e-mail.');
                } else {
                    setAuthError(null);
                    setUser(profile);
                    if (
                        profile.is_master ||
                        checkCanEditTab(profile, 'pjes-modalities') ||
                        checkCanEditTab(profile, 'pjes-grade')
                    ) {
                        ensureFirestoreSeed().catch(() => {});
                    }
                }
            } catch (error: any) {
                console.error('Erro ao validar perfil no Firestore:', error);
                await signOut(auth!).catch(() => {});
                setUser(null);
                setAuthError('Não foi possível validar suas permissões de acesso no Firebase.');
            } finally {
                setIsLoading(false);
            }
        });

        return () => unsubscribe();
    }, []);

    const login = async (email: string, pass: string) => {
        const normalizedEmail = email.trim().toLowerCase();
        if (!normalizedEmail || !pass.trim()) {
            throw new Error('Informe e-mail e senha.');
        }

        if (isFirebaseConfigured && auth) {
            setAuthError(null);
            await signInWithEmailAndPassword(auth, normalizedEmail, pass);
            return;
        }

        const users = await usersService.getAll();
        const found = users.find((u) => String(u.email || '').trim().toLowerCase() === normalizedEmail);

        if (found) {
            const logged = buildWebUser(String(found.id), found);
            setUser(logged);
            localStorage.setItem(SESSION_KEY, JSON.stringify(logged));
            return;
        }

        if (normalizedEmail === defaultAdminUser.email) {
            setUser(defaultAdminUser);
            localStorage.setItem(SESSION_KEY, JSON.stringify(defaultAdminUser));
            return;
        }

        throw new Error('Usuário não encontrado. Verifique o e-mail ou cadastre em Usuários.');
    };

    const loginWithGoogle = async () => {
        if (!isFirebaseConfigured || !auth || !googleProvider) {
            throw new Error('Login com Google requer o Firebase configurado.');
        }
        setAuthError(null);
        await signInWithPopup(auth, googleProvider);
    };

    const logout = async () => {
        setAuthError(null);
        clearAllServiceCache();
        if (isFirebaseConfigured && auth) {
            await signOut(auth);
            setUser(null);
            return;
        }
        setUser(null);
        localStorage.setItem(SESSION_KEY, 'null');
    };

    const permissions = useMemo(() => resolveUserPermissions(user), [user]);
    const domainReads = useMemo(() => getDomainReadFlags(user), [user]);

    return (
        <AuthContext.Provider
            value={{
                user,
                roles: toRoles(user),
                permissions,
                domainReads,
                canViewTab: (key) => checkCanViewTab(user, key),
                canEditTab: (key) => checkCanEditTab(user, key),
                canViewTabType: (tabType) => checkCanViewTabType(user, tabType),
                login,
                loginWithGoogle,
                logout,
                isLoading,
                authError,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};
