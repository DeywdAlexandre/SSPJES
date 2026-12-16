import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, Pencil, Shield, X, Check } from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
    AccessLevel,
    PERMISSION_GROUPS,
    PermissionGroupMeta,
    TabPermissionKey,
    TabPermissionsMap,
    createEmptyPermissions,
    createFullPermissions,
    resolveUserPermissions,
} from '../../../lib/permissions';

interface PermissionsMatrixEditorProps {
    value: TabPermissionsMap;
    onChange: (next: TabPermissionsMap) => void;
    disabled?: boolean;
    scrollable?: boolean;
}

export const PermissionsMatrixEditor: React.FC<PermissionsMatrixEditorProps> = ({
    value,
    onChange,
    disabled = false,
    scrollable = true,
}) => {
    const setTab = (key: TabPermissionKey, level: AccessLevel) => {
        if (disabled) return;
        onChange({ ...value, [key]: level });
    };

    const setGroupLevel = (group: PermissionGroupMeta, mode: 'none' | 'view' | 'edit') => {
        if (disabled) return;
        const next = { ...value };
        for (const item of group.items) {
            if (mode === 'none') next[item.key] = 'none';
            else if (mode === 'view') next[item.key] = 'view';
            else next[item.key] = item.supportsEdit ? 'edit' : 'view';
        }
        onChange(next);
    };

    const setAllViewOnly = () => {
        if (disabled) return;
        const next = createEmptyPermissions();
        for (const group of PERMISSION_GROUPS) {
            for (const item of group.items) {
                next[item.key] = 'view';
            }
        }
        onChange(next);
    };

    return (
        <div className={cn('space-y-3', disabled && 'opacity-60 pointer-events-none')}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                    Permissões por Aba
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => onChange(createEmptyPermissions())}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-surface border border-border text-secondary hover:text-foreground cursor-pointer"
                    >
                        Limpar tudo
                    </button>
                    <button
                        type="button"
                        onClick={setAllViewOnly}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-500/10 border border-blue-500/25 text-blue-500 hover:bg-blue-500/20 cursor-pointer"
                    >
                        Só visualizar tudo
                    </button>
                    <button
                        type="button"
                        onClick={() => onChange(createFullPermissions())}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 hover:bg-emerald-500/20 cursor-pointer"
                    >
                        Editar tudo
                    </button>
                </div>
            </div>

            <div className={cn('space-y-3', scrollable && 'max-h-[46vh] overflow-y-auto pr-1')}>
                {PERMISSION_GROUPS.map((group) => {
                    const hasAnyEditable = group.items.some((i) => i.supportsEdit);
                    return (
                        <div key={group.id} className="rounded-xl border border-border bg-elevated/40 overflow-hidden">
                            <div className="px-3.5 py-2 bg-elevated/80 border-b border-border flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                                    {group.label}
                                </span>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setGroupLevel(group, 'none')}
                                        className="px-2 py-0.5 rounded text-[10px] font-semibold text-secondary hover:text-danger hover:bg-danger/10 cursor-pointer"
                                    >
                                        Bloquear
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setGroupLevel(group, 'view')}
                                        className="px-2 py-0.5 rounded text-[10px] font-semibold text-blue-500 hover:bg-blue-500/10 cursor-pointer"
                                    >
                                        Só Ver
                                    </button>
                                    {hasAnyEditable && (
                                        <button
                                            type="button"
                                            onClick={() => setGroupLevel(group, 'edit')}
                                            className="px-2 py-0.5 rounded text-[10px] font-semibold text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                                        >
                                            Editar Tudo
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="divide-y divide-border/50">
                                {group.items.map((item) => {
                                    const current = value[item.key] || 'none';
                                    return (
                                        <div
                                            key={item.key}
                                            className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-foreground">{item.label}</div>
                                                {item.hint && (
                                                    <div className="text-[10px] text-secondary">{item.hint}</div>
                                                )}
                                            </div>

                                            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 shrink-0 self-start sm:self-auto">
                                                <button
                                                    type="button"
                                                    onClick={() => setTab(item.key, 'none')}
                                                    className={cn(
                                                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                                                        current === 'none'
                                                            ? 'bg-rose-500/15 text-rose-500 shadow-2xs'
                                                            : 'text-secondary hover:text-foreground'
                                                    )}
                                                >
                                                    <EyeOff size={12} />
                                                    Sem acesso
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setTab(item.key, 'view')}
                                                    className={cn(
                                                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                                                        current === 'view'
                                                            ? 'bg-blue-500/15 text-blue-500 shadow-2xs'
                                                            : 'text-secondary hover:text-foreground'
                                                    )}
                                                >
                                                    <Eye size={12} />
                                                    Visualizar
                                                </button>
                                                {item.supportsEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setTab(item.key, 'edit')}
                                                        className={cn(
                                                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                                                            current === 'edit'
                                                                ? 'bg-emerald-500/15 text-emerald-500 shadow-2xs'
                                                                : 'text-secondary hover:text-foreground'
                                                        )}
                                                    >
                                                        <Pencil size={12} />
                                                        Editar
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

interface UserPermissionsModalProps {
    user: any | null;
    isSelf?: boolean;
    isOnlyActiveMaster?: boolean;
    isTargetPrimaryMaster?: boolean;
    canManageMasters?: boolean;
    onClose: () => void;
    onSave: (permissions: TabPermissionsMap, isMaster: boolean) => Promise<void>;
}

export const UserPermissionsModal: React.FC<UserPermissionsModalProps> = ({
    user,
    isSelf = false,
    isOnlyActiveMaster = false,
    isTargetPrimaryMaster = false,
    canManageMasters = true,
    onClose,
    onSave,
}) => {
    const [isMaster, setIsMaster] = useState<boolean>(Boolean(user?.is_master));
    const [permissions, setPermissions] = useState<TabPermissionsMap>(() => resolveUserPermissions(user));
    const [saving, setSaving] = useState(false);

    if (!user) return null;

    const targetLocked = Boolean(
        isTargetPrimaryMaster || (user?.is_master && !canManageMasters)
    );
    const lockMasterDemotion = targetLocked || (isMaster && (isSelf || isOnlyActiveMaster));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (targetLocked) return;
        setSaving(true);
        try {
            const finalPermissions = isMaster ? createFullPermissions() : permissions;
            await onSave(finalPermissions, isMaster);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <form
                onSubmit={handleSubmit}
                className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
            >
                <div className="bg-elevated/80 px-6 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div>
                        <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                            <Shield size={18} className="text-primary" />
                            <span>Permissões por Aba — {user.name || user.email}</span>
                        </h3>
                        <p className="text-xs text-secondary mt-0.5">{user.email}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-secondary hover:text-foreground transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
                    <div className="p-3.5 rounded-xl border border-border bg-elevated/60 flex items-center justify-between gap-4">
                        <div className="space-y-0.5">
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <Shield size={14} className="text-purple-500" />
                                Administrador Master (Acesso Irrestrito)
                            </div>
                            <p className="text-[11px] text-secondary">
                                {lockMasterDemotion
                                    ? 'Você não pode remover o perfil Master da própria conta ou do único Master ativo.'
                                    : 'Libera todas as abas, Lixeira, Auditoria e Gestão de Usuários.'}
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={lockMasterDemotion}
                            onClick={() => setIsMaster(!isMaster)}
                            className={cn(
                                'px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed',
                                isMaster
                                    ? 'bg-purple-500/15 border-purple-500 text-purple-500'
                                    : 'bg-surface border-border text-secondary hover:border-primary'
                            )}
                        >
                            {isMaster && <Check size={13} />}
                            {isMaster ? 'Master Ativo' : 'Operador'}
                        </button>
                    </div>

                    {isMaster ? (
                        <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/25 text-xs text-purple-400 font-medium">
                            Com o perfil <strong>Master</strong> ativado, todas as abas e ações do sistema ficam automaticamente liberadas.
                        </div>
                    ) : (
                        <PermissionsMatrixEditor value={permissions} onChange={setPermissions} scrollable={false} />
                    )}
                </div>

                <div className="px-6 py-4 bg-elevated/50 border-t border-border flex justify-end gap-3 shrink-0">
                    <button type="button" onClick={onClose} className="btn-secondary px-4">
                        Cancelar
                    </button>
                    <button type="submit" disabled={saving || targetLocked} className="btn-primary px-5">
                        {saving ? 'Salvando...' : 'Salvar Permissões'}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
};
