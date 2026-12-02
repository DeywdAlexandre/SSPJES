import React, { useState } from 'react';
import { Shield, Mail, Lock, Sun, Moon, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { isFirebaseConfigured } from '../lib/firebase';

const mapAuthErrorMessage = (error: any): string => {
    const code = String(error?.code || '');
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return 'Credenciais inválidas. Verifique seu e-mail e senha.';
        case 'auth/too-many-requests':
            return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
            return 'Login com Google cancelado.';
        case 'auth/unauthorized-domain':
            return 'Domínio não autorizado no Firebase Authentication. Adicione este endereço nos Domínios Autorizados do Console Firebase.';
        case 'auth/operation-not-allowed':
            return 'Este método de login ainda não está habilitado no Firebase Authentication.';
        default:
            return error?.message || 'Não foi possível autenticar. Verifique suas credenciais.';
    }
};

export const LoginScreen: React.FC = () => {
    const { login, loginWithGoogle, authError } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [erro, setErro] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSub = async (e: React.FormEvent) => {
        e.preventDefault();
        setErro('');
        setLoading(true);
        try {
            await login(email, senha);
        } catch (error) {
            setErro(mapAuthErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setErro('');
        setLoading(true);
        try {
            await loginWithGoogle();
        } catch (error) {
            setErro(mapAuthErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    const displayedError = erro || authError || '';

    return (
        <div className="min-h-screen bg-background text-text flex items-center justify-center p-4 relative overflow-hidden">
            {/* Subtle background decoration */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-accent/10 blur-3xl" />
            </div>

            <button
                onClick={toggleTheme}
                className="absolute top-5 right-5 p-2.5 rounded-xl bg-sidebar border border-border text-secondary hover:text-foreground hover:bg-surface-hover transition-colors shadow-sm cursor-pointer z-10"
                title={theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
                type="button"
            >
                {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-primary" />}
            </button>

            <div className="relative z-10 max-w-md w-full card-panel overflow-hidden">
                <div className="h-1.5 w-full bg-gradient-to-r from-primary via-blue-500 to-accent" />
                <div className="p-8">
                    <div className="flex flex-col items-center text-center mb-8">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-blue-700 text-white flex items-center justify-center shadow-lg shadow-primary/25 mb-4 relative">
                            <Shield size={28} />
                            <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-accent border-2 border-sidebar" />
                        </div>
                        <h1 className="font-display text-2xl font-extrabold text-foreground tracking-tight">
                            ADM PMPE — 9ª CIPM
                        </h1>
                        <p className="text-sm text-secondary mt-1">
                            Sistema Integrado de Escalas e Pessoal
                        </p>
                    </div>

                    {displayedError && (
                        <div className="mb-6 p-3.5 bg-danger/10 border border-danger/30 rounded-xl">
                            <p className="text-danger text-xs text-center font-semibold">{displayedError}</p>
                        </div>
                    )}

                    <form onSubmit={handleSub} className="space-y-4">
                        <div className="space-y-1.5">
                            <label className="block text-xs font-semibold uppercase tracking-wider text-secondary">
                                E-mail Institucional
                            </label>
                            <div className="relative">
                                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="input-field w-full pl-10 py-2.5"
                                    placeholder="usuario@pm.pe.gov.br"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-xs font-semibold uppercase tracking-wider text-secondary">
                                Senha de Acesso
                            </label>
                            <div className="relative">
                                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                                <input
                                    type="password"
                                    value={senha}
                                    onChange={(e) => setSenha(e.target.value)}
                                    className="input-field w-full pl-10 py-2.5"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-primary w-full py-3 mt-2 shadow-md shadow-primary/20"
                        >
                            {loading ? 'Autenticando...' : 'Entrar no Sistema'}
                            {!loading && <ArrowRight size={16} />}
                        </button>
                    </form>

                    {isFirebaseConfigured && (
                        <>
                            <div className="relative my-6">
                                <div className="absolute inset-0 flex items-center">
                                    <div className="w-full border-t border-border" />
                                </div>
                                <div className="relative flex justify-center text-[11px] uppercase">
                                    <span className="bg-sidebar px-3 text-secondary font-semibold tracking-wider">
                                        ou acesse com sua conta Google
                                    </span>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleGoogle}
                                disabled={loading}
                                className="btn-secondary w-full py-2.5 justify-center font-semibold"
                            >
                                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                    <path
                                        fill="#4285F4"
                                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                                    />
                                    <path
                                        fill="#34A853"
                                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                                    />
                                    <path
                                        fill="#FBBC05"
                                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                                    />
                                    <path
                                        fill="#EA4335"
                                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                                    />
                                </svg>
                                Entrar com Google
                            </button>
                        </>
                    )}
                </div>

                <div className="bg-elevated border-t border-border px-6 py-3.5 text-center">
                    <p className="text-[11px] text-secondary font-medium">
                        Gestão P1 • PJES • Diárias • Boletim Interno • SS-TRANS
                    </p>
                </div>
            </div>
        </div>
    );
};
