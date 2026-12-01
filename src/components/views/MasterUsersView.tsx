import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Shield, Check, X, Mail, Fingerprint, Save, RotateCcw, Trash2 } from 'lucide-react';
import { usersService } from '../../services';
import { cn } from '../../lib/utils';

export const MasterUsersView = () => {
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newUser, setNewUser] = useState({
        email: '',
        password: '',
        passwordConfirm: '',
        name: '',
        is_master: false,
        module_p1: false,
        module_pjes: false,
        module_sstran: false
    });

    const loadUsers = async () => {
        setLoading(true);
        try {
            const records = await usersService.getAll();
            setUsers(records);
        } catch (error: any) {
            console.error("Erro ao carregar usuários", error);
            alert("Erro ao carregar lista de usuários: " + (error?.message || error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadUsers();
    }, []);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await usersService.create({
                email: newUser.email,
                name: newUser.name,
                is_master: newUser.is_master,
                module_p1: newUser.module_p1,
                module_pjes: newUser.module_pjes,
                module_sstran: newUser.module_sstran
            });
            setShowCreateModal(false);
            setNewUser({
                email: '', password: '', passwordConfirm: '', name: '',
                is_master: false, module_p1: false, module_pjes: false, module_sstran: false
            });
            loadUsers();
            alert('Usuário criado com sucesso! (No modo local fica salvo no navegador; após conectar o Firebase Auth, o usuário usará senha real.)');
        } catch (error: any) {
            console.error("Erro detalhado ao criar usuário:", error);
            alert('Erro ao criar usuário: ' + (error?.message || 'Verifique os dados'));
        }
    };

    const toggleRole = async (userId: string, role: string, currentValue: boolean) => {
        try {
            await usersService.update(userId, {
                [role]: !currentValue
            });
            setUsers(users.map(u => u.id === userId ? { ...u, [role]: !currentValue } : u));
        } catch (error) {
            console.error("Erro ao atualizar permissão", error);
            alert('Erro ao atualizar permissão.');
        }
    };

    const handleDeleteUser = async (userId: string) => {
        if (!window.confirm('TEM CERTEZA? Isso removerá o acesso deste usuário.')) return;
        try {
            await usersService.delete(userId);
            setUsers(users.filter(u => u.id !== userId));
        } catch (error) {
            console.error("Erro ao deletar usuário", error);
            alert('Erro ao deletar usuário.');
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in p-2 pb-10 max-w-6xl mx-auto">
            <div className="flex items-center justify-between border-b border-border/50 pb-6">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-blue-500/10 rounded-lg text-blue-500">
                            <Users size={24} />
                        </div>
                        <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">Gerenciar Usuários</h2>
                    </div>
                    <p className="text-secondary text-sm">Controle quem pode acessar cada módulo do Batalhão.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={loadUsers}
                        className="p-2 bg-surface text-secondary hover:text-foreground rounded border border-border transition-colors mr-2"
                        title="Sincronizar Usuários"
                    >
                        <RotateCcw size={16} />
                    </button>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg font-bold transition-all shadow-lg"
                    >
                        <UserPlus size={18} />
                        Novo Usuário
                    </button>
                </div>
            </div>

            <div className="bg-sidebar border border-border/50 rounded-xl overflow-hidden shadow-2xl">
                <table className="w-full text-sm">
                    <thead className="bg-sidebar text-secondary uppercase text-[10px] font-bold tracking-widest">
                        <tr>
                            <th className="px-4 py-4 text-left">Identificação</th>
                            <th className="px-4 py-4 text-center">Master</th>
                            <th className="px-4 py-4 text-center">P1 (Pessoal)</th>
                            <th className="px-4 py-4 text-center">PJES (Escalas)</th>
                            <th className="px-4 py-4 text-center">SS-TRAN (Frota)</th>
                            <th className="px-4 py-4 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                        {users.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-4 py-12 text-center text-secondary italic">
                                    Nenhum usuário encontrado ou erro de permissão. 
                                    <br />
                                    <span className="text-[10px] opacity-70">Verifique se as API Rules da coleção "users" permitem "List" para @request.auth.is_master = true</span>
                                </td>
                            </tr>
                        )}
                        {users.map(u => (
                            <tr key={u.id} className="hover:bg-surface-hover transition-colors group">
                                <td className="px-4 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                            <Fingerprint size={16} />
                                        </div>
                                        <div>
                                            <div className="font-bold text-foreground">{u.name || 'Sem Nome'}</div>
                                            <div className="text-[10px] text-secondary">{u.email}</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <button
                                        onClick={() => toggleRole(u.id, 'is_master', u.is_master)}
                                        className={cn(
                                            "w-8 h-8 rounded flex items-center justify-center mx-auto transition-all border",
                                            u.is_master ? "bg-purple-500/20 border-purple-500 text-purple-400" : "bg-surface border-border text-secondary hover:border-primary"
                                        )}
                                    >
                                        <Shield size={16} />
                                    </button>
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <button
                                        onClick={() => toggleRole(u.id, 'module_p1', u.module_p1)}
                                        className={cn(
                                            "w-6 h-6 rounded flex items-center justify-center mx-auto transition-all border",
                                            u.module_p1 ? "bg-green-500/20 border-green-500 text-green-400 shadow-[0_0_8px_rgba(34,197,94,0.3)]" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        {u.module_p1 && <Check size={14} />}
                                    </button>
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <button
                                        onClick={() => toggleRole(u.id, 'module_pjes', u.module_pjes)}
                                        className={cn(
                                            "w-6 h-6 rounded flex items-center justify-center mx-auto transition-all border",
                                            u.module_pjes ? "bg-blue-500/20 border-blue-500 text-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.3)]" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        {u.module_pjes && <Check size={14} />}
                                    </button>
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <button
                                        onClick={() => toggleRole(u.id, 'module_sstran', u.module_sstran)}
                                        className={cn(
                                            "w-6 h-6 rounded flex items-center justify-center mx-auto transition-all border",
                                            u.module_sstran ? "bg-amber-500/20 border-amber-500 text-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.3)]" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        {u.module_sstran && <Check size={14} />}
                                    </button>
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <button
                                        onClick={() => handleDeleteUser(u.id)}
                                        className="p-2 text-secondary hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                        title="Excluir Usuário"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Modal de Criação */}
            {showCreateModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                    <div className="bg-background border border-border w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="bg-sidebar p-6 border-b border-border flex items-center justify-between">
                            <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                                <UserPlus className="text-primary" />
                                NOVO USUÁRIO
                            </h3>
                            <button onClick={() => setShowCreateModal(false)} className="text-secondary hover:text-foreground transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleCreateUser} className="p-6 space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">Nome Completo</label>
                                <input
                                    required
                                    type="text"
                                    className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:border-primary transition-colors outline-none"
                                    placeholder="Ex: Sgt Beltrano"
                                    value={newUser.name}
                                    onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">E-mail (Login do Sistema)</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-2.5 text-secondary" size={16} />
                                    <input
                                        required
                                        type="email"
                                        className="w-full bg-surface border border-border rounded-lg pl-10 pr-3 py-2 text-foreground text-sm focus:border-primary transition-colors outline-none"
                                        placeholder="usuario@pmpe.gov.br"
                                        value={newUser.email}
                                        onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-bold text-secondary uppercase mb-1">Senha</label>
                                    <input
                                        required
                                        type="password"
                                        className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:border-primary transition-colors outline-none"
                                        value={newUser.password}
                                        onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-secondary uppercase mb-1">Confirmar</label>
                                    <input
                                        required
                                        type="password"
                                        className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:border-primary transition-colors outline-none"
                                        value={newUser.passwordConfirm}
                                        onChange={e => setNewUser({ ...newUser, passwordConfirm: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="pt-4 border-t border-border/50">
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-3">Permissões Iniciais</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setNewUser({ ...newUser, module_p1: !newUser.module_p1 })}
                                        className={cn(
                                            "flex items-center gap-2 px-3 py-2 rounded border text-[11px] font-bold transition-all",
                                            newUser.module_p1 ? "bg-green-500/10 border-green-500 text-green-400" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        <div className={cn("w-3 h-3 rounded-full border", newUser.module_p1 ? "bg-green-500 border-green-500" : "border-secondary")} />
                                        Módulo P1
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNewUser({ ...newUser, module_pjes: !newUser.module_pjes })}
                                        className={cn(
                                            "flex items-center gap-2 px-3 py-2 rounded border text-[11px] font-bold transition-all",
                                            newUser.module_pjes ? "bg-blue-500/10 border-blue-500 text-blue-400" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        <div className={cn("w-3 h-3 rounded-full border", newUser.module_pjes ? "bg-blue-500 border-blue-500" : "border-secondary")} />
                                        Módulo PJES
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNewUser({ ...newUser, module_sstran: !newUser.module_sstran })}
                                        className={cn(
                                            "flex items-center gap-2 px-3 py-2 rounded border text-[11px] font-bold transition-all",
                                            newUser.module_sstran ? "bg-amber-500/10 border-amber-500 text-amber-400" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        <div className={cn("w-3 h-3 rounded-full border", newUser.module_sstran ? "bg-amber-500 border-amber-500" : "border-secondary")} />
                                        Módulo SS-TRAN
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNewUser({ ...newUser, is_master: !newUser.is_master })}
                                        className={cn(
                                            "flex items-center gap-2 px-3 py-2 rounded border text-[11px] font-bold transition-all underline decoration-primary/50",
                                            newUser.is_master ? "bg-purple-500/10 border-purple-500 text-purple-400" : "bg-surface border-border text-secondary"
                                        )}
                                    >
                                        <Shield size={14} className={newUser.is_master ? "text-purple-400" : "text-secondary"} />
                                        Admin Master
                                    </button>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-6">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="flex-1 px-4 py-2 bg-surface text-secondary hover:text-foreground border border-border rounded-lg text-sm font-bold transition-all"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-bold transition-all shadow-lg"
                                >
                                    Criar Usuário
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
