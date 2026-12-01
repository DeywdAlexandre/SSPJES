import React, { useState } from 'react';
import { Shield, Mail, Lock, Sun, Moon, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export const LoginScreen: React.FC = () => {
    const { login } = useAuth();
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
        } catch {
            setErro('Credenciais inválidas. Verifique seu e-mail e senha.');
        } finally {
            setLoading(false);
        }
    };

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
                            ADM PMPE
                        </h1>
                        <p className="text-sm text-secondary mt-1">
                            Sistema Integrado de Escalas e Pessoal
                        </p>
                    </div>

                    {erro && (
                        <div className="mb-6 p-3.5 bg-danger/10 border border-danger/30 rounded-xl">
                            <p className="text-danger text-xs text-center font-semibold">{erro}</p>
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
