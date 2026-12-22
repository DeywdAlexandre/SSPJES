import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Users, UserPlus, Shield, X, Mail, Fingerprint, RotateCcw, Trash2, Sliders, Crown, Lock } from 'lucide-react';
import { usersService } from '../../services';
import { cn } from '../../lib/utils';
import { PageHeader } from '../ui/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { confirmDialog, toast } from '../../lib/feedback';
import { isFirebaseConfigured, isPrimaryMasterEmail } from '../../lib/firebase';
import {
    TabPermissionsMap,
    createEmptyPermissions,
    createFullPermissions,
    deriveLegacyModules,
    summarizeUserPermissions,
} from '../../lib/permissions';
import { PermissionsMatrixEditor, UserPermissionsModal } from './master/UserPermissionsModal';

export const MasterUsersView = () => {
    const { user: currentUser } = useAuth();
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [editingPermissionsUser, setEditingPermissionsUser] = useState<any | null>(null);
    const [authMethod, setAuthMethod] = useState<'google' | 'password'>('google');
    const [newUser, setNewUser] = useState({
        email: '',
        password: '',
        passwordConfirm: '',
        name: '',
        is_master: false,
    });
    const [newPermissions, setNewPermissions] = useState<TabPermissionsMap>(() => createEmptyPermissions());

    const loadUsers = async () => {
        setLoading(true);
        try {
            const records = await usersService.getAll();
            setUsers(records);
        } catch (error: any) {
            console.error('Erro ao carregar usuários', error);
            toast.error('Erro ao carregar lista de usuários: ' + (error?.message || error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadUsers();
    }, []);

    const resetForm = () => {
        setAuthMethod(isFirebaseConfigured ? 'google' : 'password');
        setNewUser({
            email: '',
            password: '',
            passwordConfirm: '',
            name: '',
            is_master: false,
        });
        setNewPermissions(createEmptyPermissions());
    };

    const isCurrentPrimaryMaster = !isFirebaseConfigured || isPrimaryMasterEmail(currentUser?.email);

    const isTargetPrimary = (u: any) => isPrimaryMasterEmail(u?.email);

    const canEditUser = (u: any) => {
        if (!u) return false;
        if (isTargetPrimary(u)) return false;
        if (u.is_master && !isCurrentPrimaryMaster) return false;
        return true;
    };

    const canDeleteUser = (u: any) => {
        if (!u) return false;
        if (currentUser && String(currentUser.id) === String(u.id)) return false;
        if (isTargetPrimary(u)) return false;
        if (u.is_master && !isCurrentPrimaryMaster) return false;
        return true;
    };

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!isCurrentPrimaryMaster && isPrimaryMasterEmail(newUser.email)) {
            toast.warning('Este e-mail é reservado ao Administrador Master Principal.');
            return;
        }

        const usePassword = !isFirebaseConfigured || authMethod === 'password';
        if (usePassword) {
            if (newUser.password !== newUser.passwordConfirm) {
                toast.warning('As senhas digitadas não conferem.');
                return;
            }
            if (isFirebaseConfigured && newUser.password.trim().length < 6) {
                toast.warning('No Firebase Auth a senha deve ter no mínimo 6 caracteres.');
                return;
            }
        }

        const effectivePermissions = newUser.is_master ? createFullPermissions() : newPermissions;
        const legacyModules = deriveLegacyModules(effectivePermissions);

        setSaving(true);
        try {
            await usersService.create({
                email: newUser.email,
                name: newUser.name,
                password: usePassword ? newUser.password : undefined,
                is_master: newUser.is_master,
                module_p1: newUser.is_master || legacyModules.module_p1,
                module_pjes: newUser.is_master || legacyModules.module_pjes,
                module_sstran: newUser.is_master || legacyModules.module_sstran,
                permissions: effectivePermissions,
            });
            setShowCreateModal(false);
            resetForm();
            await loadUsers();
            toast.success(
                isFirebaseConfigured
                    ? usePassword
                        ? 'Usuário criado com sucesso no Firebase Auth!'
                        : 'Convite criado com sucesso! O usuário já pode entrar usando "Entrar com Google" com este e-mail.'
                    : 'Usuário criado com sucesso no modo local!'
            );
        } catch (error: any) {
            console.error('Erro detalhado ao criar usuário:', error);
            toast.error('Erro ao criar usuário: ' + (error?.message || 'Verifique os dados'));
        } finally {
            setSaving(false);
        }
    };

    const handleSavePermissions = async (userId: string, permissions: TabPermissionsMap, isMaster: boolean) => {
        const target = users.find((u) => u.id === userId);
        if (target && !canEditUser(target)) {
            toast.warning('Este perfil Master é protegido e não pode ser alterado pela sua conta.');
            return;
        }
        const legacyModules = deriveLegacyModules(permissions);
        const patch = {
            is_master: isMaster,
            module_p1: isMaster || legacyModules.module_p1,
            module_pjes: isMaster || legacyModules.module_pjes,
            module_sstran: isMaster || legacyModules.module_sstran,
            permissions,
        };
        try {
            await usersService.update(userId, patch);
            setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...patch } : u)));
        } catch (error: any) {
            console.error('Erro ao salvar permissões do usuário:', error);
            toast.error('Erro ao atualizar permissões: ' + (error?.message || error));
            throw error;
        }
    };

    const handleDeleteUser = async (userId: string) => {
        if (currentUser && String(currentUser.id) === String(userId)) {
            toast.warning('Você não pode excluir o usuário que está logado no momento.');
            return;
        }
        const target = users.find((u) => u.id === userId);
        if (target && !canDeleteUser(target)) {
            toast.warning(
                isTargetPrimary(target)
                    ? 'O Administrador Master Principal é intocável e não pode ser excluído.'
                    : 'Apenas o Administrador Master Principal pode excluir outro Master.'
            );
            return;
        }
        const activeMasters = users.filter((u) => !u.pending_invite && u.is_master).length;
        if (!target?.pending_invite && target?.is_master && activeMasters <= 1) {
            toast.warning('Não é possível excluir o único Administrador Master ativo do sistema.');
            return;
        }
        const confirmed = await confirmDialog({
            title: 'Remover Acesso do Usuário',
            message: 'TEM CERTEZA? Isso removerá o acesso deste usuário.',
            confirmLabel: 'Remover Acesso',
            variant: 'danger',
        });
        if (!confirmed) return;
        try {
            await usersService.delete(userId);
            setUsers(users.filter((u) => u.id !== userId));
        } catch (error) {
            console.error('Erro ao deletar usuário', error);
            toast.error('Erro ao deletar usuário.');
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    const activeMastersCount = users.filter((u) => !u.pending_invite && u.is_master).length;

    return (
        <div className="space-y-6 animate-fade-in pb-10 max-w-6xl mx-auto">
            <PageHeader
                icon={<Users size={22} />}
                title="Gerenciar Usuários & Permissões"
                subtitle="Defina exatamente quais abas cada usuário pode visualizar ou editar (acesso fechado)."
                actions={
                    <>
                        <button
                            onClick={loadUsers}
                            className="btn-secondary"
                            title="Sincronizar Usuários"
                        >
                            <RotateCcw size={16} />
                            <span>Sincronizar</span>
                        </button>
                        <button
                            onClick={() => {
                                resetForm();
                                setShowCreateModal(true);
                            }}
                            className="btn-primary"
                        >
                            <UserPlus size={16} />
                            <span>Novo Usuário</span>
                        </button>
                    </>
                }
            />

            <div className="card-panel overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-elevated/80 text-secondary uppercase text-[11px] font-bold tracking-wider border-b border-border">
                            <tr>
                                <th className="px-4 py-3.5 text-left">Identificação</th>
                                <th className="px-4 py-3.5 text-left">Perfil & Permissões</th>
                                <th className="px-4 py-3.5 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {users.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-4 py-12 text-center text-secondary italic">
                                        Nenhum usuário encontrado ou erro de permissão.
                                        <br />
                                        <span className="text-[11px] opacity-80">
                                            Verifique se o perfil autenticado possui permissão Master no Firestore (`users/{'{uid}'}`).
                                        </span>
                                    </td>
                                </tr>
                            )}
                            {users.map((u) => {
                                const targetPrimary = isTargetPrimary(u);
                                const editable = canEditUser(u);
                                const deletable = canDeleteUser(u);
                                const editBlockedTitle = targetPrimary
                                    ? 'Master Principal intocável'
                                    : 'Apenas o Master Principal pode alterar ou excluir outro Master';

                                return (
                                <tr key={u.id} className="hover:bg-surface-hover transition-colors group">
                                    <td className="px-4 py-3.5">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0">
                                                <Fingerprint size={16} />
                                            </div>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-bold text-foreground">{u.name || 'Sem Nome'}</span>
                                                    {targetPrimary && (
                                                        <span className="badge-pill bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px]">
                                                            <Crown size={11} />
                                                            Master Principal
                                                        </span>
                                                    )}
                                                    {u.pending_invite && (
                                                        <span className="badge-pill bg-amber-500/15 text-amber-500 border border-amber-500/25 text-[10px]">
                                                            Convite Google (aguardando 1º login)
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-secondary">{u.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3.5">
                                        {u.is_master ? (
                                            <span className="badge-pill bg-purple-500/15 text-purple-500 border border-purple-500/25 text-xs">
                                                <Shield size={12} />
                                                Acesso Total (Master)
                                            </span>
                                        ) : (
                                            <span className="badge-pill bg-primary/10 text-primary border border-primary/20 text-xs">
                                                {summarizeUserPermissions(u)}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3.5 text-right">
                                        <div className="inline-flex items-center gap-2 justify-end">
                                            {editable ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingPermissionsUser(u)}
                                                    className="btn-secondary text-xs py-1.5 px-3"
                                                >
                                                    <Sliders size={13} />
                                                    Configurar Abas
                                                </button>
                                            ) : (
                                                <span
                                                    title={editBlockedTitle}
                                                    className="badge-pill bg-elevated text-secondary border border-border text-[11px] py-1 px-2.5"
                                                >
                                                    <Lock size={12} />
                                                    Protegido
                                                </span>
                                            )}
                                            {deletable && (
                                                <button
                                                    onClick={() => handleDeleteUser(u.id)}
                                                    className="p-2 text-secondary hover:text-danger transition-colors opacity-70 group-hover:opacity-100 cursor-pointer"
                                                    title="Excluir Usuário"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal de Edição Granular por Aba */}
            {editingPermissionsUser && (
                <UserPermissionsModal
                    user={editingPermissionsUser}
                    isSelf={Boolean(currentUser && String(currentUser.id) === String(editingPermissionsUser.id))}
                    isOnlyActiveMaster={!editingPermissionsUser.pending_invite && editingPermissionsUser.is_master && activeMastersCount <= 1}
                    isTargetPrimaryMaster={isTargetPrimary(editingPermissionsUser)}
                    canManageMasters={isCurrentPrimaryMaster}
                    onClose={() => setEditingPermissionsUser(null)}
                    onSave={(perms, isMaster) => handleSavePermissions(editingPermissionsUser.id, perms, isMaster)}
                />
            )}

            {/* Modal de Criação */}
            {showCreateModal && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <form
                        onSubmit={handleCreateUser}
                        className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
                    >
                        <div className="bg-elevated/70 px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
                            <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                                <UserPlus size={20} className="text-primary" />
                                <span>Novo Usuário</span>
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="text-secondary hover:text-foreground transition-colors cursor-pointer"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4 overflow-y-auto flex-1 min-h-0">
                            {isFirebaseConfigured && (
                                <div className="space-y-1.5">
                                    <label className="block text-[11px] font-bold text-secondary uppercase">Método de Acesso</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setAuthMethod('google')}
                                            className={cn(
                                                'px-3 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                                authMethod === 'google'
                                                    ? 'bg-primary/15 border-primary text-primary'
                                                    : 'bg-surface border-border text-secondary hover:border-primary'
                                            )}
                                        >
                                            Convite Google
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setAuthMethod('password')}
                                            className={cn(
                                                'px-3 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                                authMethod === 'password'
                                                    ? 'bg-primary/15 border-primary text-primary'
                                                    : 'bg-surface border-border text-secondary hover:border-primary'
                                            )}
                                        >
                                            E-mail e Senha
                                        </button>
                                    </div>
                                    <p className="text-[11px] text-secondary">
                                        {authMethod === 'google'
                                            ? 'Libera o e-mail para o usuário entrar clicando em "Entrar com Google".'
                                            : 'Cria conta no Firebase Authentication com senha definida agora.'}
                                    </p>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[11px] font-bold text-secondary uppercase mb-1">Nome Completo</label>
                                    <input
                                        required
                                        type="text"
                                        className="input-field w-full"
                                        placeholder="Ex: Sgt Beltrano"
                                        value={newUser.name}
                                        onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-secondary uppercase mb-1">E-mail (Login do Sistema)</label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={16} />
                                        <input
                                            required
                                            type="email"
                                            className="input-field w-full pl-10"
                                            placeholder="usuario@gmail.com"
                                            value={newUser.email}
                                            onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            {(!isFirebaseConfigured || authMethod === 'password') && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-[11px] font-bold text-secondary uppercase mb-1">Senha</label>
                                        <input
                                            required
                                            minLength={isFirebaseConfigured ? 6 : 1}
                                            type="password"
                                            className="input-field w-full"
                                            placeholder="Mín. 6 dígitos"
                                            value={newUser.password}
                                            onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-secondary uppercase mb-1">Confirmar</label>
                                        <input
                                            required
                                            minLength={isFirebaseConfigured ? 6 : 1}
                                            type="password"
                                            className="input-field w-full"
                                            value={newUser.passwordConfirm}
                                            onChange={e => setNewUser({ ...newUser, passwordConfirm: e.target.value })}
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="pt-3 border-t border-border/60 space-y-3">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-[11px] font-bold text-secondary uppercase">Tipo de Perfil</span>
                                    <button
                                        type="button"
                                        onClick={() => setNewUser({ ...newUser, is_master: !newUser.is_master })}
                                        className={cn(
                                            'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                            newUser.is_master
                                                ? 'bg-purple-500/15 border-purple-500 text-purple-500'
                                                : 'bg-surface border-border text-secondary hover:border-primary'
                                        )}
                                    >
                                        <Shield size={14} />
                                        {newUser.is_master ? 'Admin Master (Acesso Total)' : 'Operador Personalizado'}
                                    </button>
                                </div>

                                {!newUser.is_master && (
                                    <PermissionsMatrixEditor
                                        value={newPermissions}
                                        onChange={setNewPermissions}
                                        scrollable={false}
                                    />
                                )}
                            </div>
                        </div>

                        <div className="px-6 py-4 bg-elevated/50 border-t border-border flex gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="btn-secondary flex-1"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="btn-primary flex-1"
                            >
                                {saving ? 'Salvando...' : 'Criar Usuário'}
                            </button>
                        </div>
                    </form>
                </div>,
                document.body
            )}
        </div>
    );
};
