import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Check, KeyRound, ShieldCheck, X } from 'lucide-react';
import { isPrimaryMasterEmail } from '../../../lib/firebase';
import { cn } from '../../../lib/utils';
import { summarizeUserPermissions } from '../../../lib/permissions';
import { suggestMcpScopesForUser } from '../../../services/mcpTokenService';
import { ALL_MCP_SCOPES, MCP_SCOPE_INFO, McpTokenScope } from '../../../types';

interface McpTokenCreateModalProps {
    isOpen: boolean;
    users: any[];
    canCreateForPrimaryMaster?: boolean;
    onClose: () => void;
    onCreate: (payload: {
        user_uid: string;
        user_name: string;
        user_email: string;
        label: string;
        scopes: McpTokenScope[];
    }) => Promise<void>;
}

export const McpTokenCreateModal: React.FC<McpTokenCreateModalProps> = ({
    isOpen,
    users,
    canCreateForPrimaryMaster = true,
    onClose,
    onCreate,
}) => {
    const [selectedUid, setSelectedUid] = useState('');
    const [label, setLabel] = useState('Meta Muse / IA');
    const [scopes, setScopes] = useState<McpTokenScope[]>(['read']);
    const [saving, setSaving] = useState(false);

    const activeUsers = useMemo(
        () =>
            [...users]
                .filter(
                    (u) =>
                        !u.pending_invite &&
                        !u.is_pending_invite &&
                        (canCreateForPrimaryMaster || !isPrimaryMasterEmail(u.email))
                )
                .sort((a, b) =>
                    String(a.name || a.email || '').localeCompare(
                        String(b.name || b.email || ''),
                        'pt-BR'
                    )
                ),
        [users, canCreateForPrimaryMaster]
    );

    const selectedUser = useMemo(
        () => activeUsers.find((u) => String(u.id || u.uid) === selectedUid) || null,
        [activeUsers, selectedUid]
    );

    useEffect(() => {
        if (!isOpen) return;
        setSaving(false);
        setLabel('Meta Muse / IA');
        if (activeUsers.length > 0) {
            const first = activeUsers[0];
            setSelectedUid(String(first.id || first.uid));
            setScopes(suggestMcpScopesForUser(first));
        } else {
            setSelectedUid('');
            setScopes(['read']);
        }
    }, [isOpen, activeUsers.length]);

    const handleUserChange = (uid: string) => {
        setSelectedUid(uid);
        const found = activeUsers.find((u) => String(u.id || u.uid) === uid);
        if (found) {
            setScopes(suggestMcpScopesForUser(found));
        }
    };

    const toggleScope = (scope: McpTokenScope) => {
        if (scope === 'read') return;
        setScopes((prev) =>
            prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
        );
    };

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUser) return;
        setSaving(true);
        try {
            await onCreate({
                user_uid: String(selectedUser.uid || selectedUser.id),
                user_name: String(selectedUser.name || selectedUser.email || 'Operador'),
                user_email: String(selectedUser.email || ''),
                label: label.trim() || 'Meta Muse / IA',
                scopes,
            });
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => !saving && onClose()}
        >
            <div
                className="card-panel w-full max-w-lg overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary border border-primary/25 flex items-center justify-center shrink-0">
                            <KeyRound size={18} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-foreground">
                                Nova Integração IA (MCP)
                            </h3>
                            <p className="text-xs text-secondary">
                                Gere um token pessoal vinculado a um usuário do sistema
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                    {activeUsers.length === 0 ? (
                        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-400">
                            Nenhum usuário ativo encontrado na aba &ldquo;Usuários &amp; Permissões&rdquo;. Cadastre um usuário primeiro.
                        </div>
                    ) : (
                        <>
                            <div>
                                <label className="text-[11px] font-bold uppercase text-secondary block mb-1.5">
                                    Usuário do Sistema
                                </label>
                                <select
                                    value={selectedUid}
                                    disabled={saving}
                                    onChange={(e) => handleUserChange(e.target.value)}
                                    className="input-field w-full text-xs font-semibold"
                                >
                                    {activeUsers.map((u) => (
                                        <option key={u.id || u.uid} value={String(u.id || u.uid)}>
                                            {u.name || u.email} ({u.email})
                                            {u.is_master ? ' — Master' : ''}
                                        </option>
                                    ))}
                                </select>
                                {selectedUser && (
                                    <p className="text-[11px] text-secondary mt-1.5 flex items-center gap-1.5">
                                        <ShieldCheck size={13} className="text-primary shrink-0" />
                                        <span>
                                            Perfil no site: {summarizeUserPermissions(selectedUser)}
                                        </span>
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="text-[11px] font-bold uppercase text-secondary block mb-1.5">
                                    Identificação do Dispositivo / App
                                </label>
                                <input
                                    type="text"
                                    maxLength={80}
                                    disabled={saving}
                                    value={label}
                                    onChange={(e) => setLabel(e.target.value)}
                                    placeholder="Ex: Meta Muse (Celular), Antigravity Notebook..."
                                    className="input-field w-full text-xs"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[11px] font-bold uppercase text-secondary block">
                                    Permissões desta Integração (RBAC)
                                </label>

                                <div className="space-y-2">
                                    {ALL_MCP_SCOPES.map((scope) => {
                                        const info = MCP_SCOPE_INFO[scope];
                                        const checked = scopes.includes(scope);
                                        const isRequired = scope === 'read';

                                        return (
                                            <label
                                                key={scope}
                                                className={cn(
                                                    'flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer',
                                                    checked
                                                        ? 'border-primary/40 bg-primary/8'
                                                        : 'border-border bg-elevated/40 hover:border-border/80'
                                                )}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    disabled={saving || isRequired}
                                                    onChange={() => toggleScope(scope)}
                                                    className="w-4 h-4 rounded accent-primary mt-0.5 cursor-pointer disabled:opacity-60"
                                                />
                                                <div className="space-y-0.5 text-xs">
                                                    <div className="font-bold text-foreground flex items-center gap-2">
                                                        <span>{info.label}</span>
                                                        {isRequired && (
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-elevated border border-border text-secondary">
                                                                Obrigatório
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-secondary leading-snug">
                                                        {info.description}
                                                    </p>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        </>
                    )}

                    <div className="pt-3 border-t border-border flex justify-end gap-2.5">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={onClose}
                            className="btn-secondary px-4 text-xs"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving || !selectedUser}
                            className="btn-primary px-5 text-xs"
                        >
                            {checkedIcon(saving)}
                            {saving ? 'Gerando...' : 'Gerar Token e Preparar Envio'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

function checkedIcon(saving: boolean) {
    return saving ? <Bot size={15} className="animate-spin" /> : <Check size={15} />;
}
