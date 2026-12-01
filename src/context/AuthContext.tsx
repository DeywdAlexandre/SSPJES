import React, { createContext, useContext, useState } from 'react';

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
}

interface AuthContextType {
    user: WebUser | null;
    roles: UserRoleStatus;
    login: (email: string, pass: string) => Promise<void>;
    logout: () => void;
    isLoading: boolean;
}

const defaultAdminUser: WebUser = {
    id: 'web_master',
    name: 'Administrador Web',
    email: 'admin@pmpe.local',
    is_master: true,
    module_p1: true,
    module_pjes: true,
    module_sstran: true,
};

const fullRoles: UserRoleStatus = {
    is_master: true,
    module_p1: true,
    module_pjes: true,
    module_sstran: true,
};

const AuthContext = createContext<AuthContextType>({
    user: defaultAdminUser,
    roles: fullRoles,
    login: async () => {},
    logout: () => {},
    isLoading: false,
});

export const useAuth = () => useContext(AuthContext);

/**
 * Provedor de autenticação temporário (modo Web local).
 * Ponto de integração futuro: conectar ao `firebase/auth` (onAuthStateChanged,
 * signInWithEmailAndPassword, signOut) e buscar roles do usuário no Firestore.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<WebUser | null>(defaultAdminUser);

    const login = async (_email: string, _pass: string) => {
        // TODO: substituir por signInWithEmailAndPassword(auth, email, pass)
        setUser(defaultAdminUser);
    };

    const logout = () => {
        // TODO: substituir por signOut(auth)
        setUser(defaultAdminUser);
    };

    return (
        <AuthContext.Provider value={{ user, roles: fullRoles, login, logout, isLoading: false }}>
            {children}
        </AuthContext.Provider>
    );
};
