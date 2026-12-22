import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    Activity,
    Bot,
    CheckCircle2,
    KeyRound,
    Lock,
    Plus,
    Power,
    RefreshCw,
    RotateCcw,
    Shield,
    Sliders,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isFirebaseConfigured, isPrimaryMasterEmail } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import { confirmDialog, toast } from '../../lib/feedback';
import { mcpTokenService, usersService } from '../../services';
import {
    ALL_MCP_SCOPES,
    MCP_HEALTH_URL,
    MCP_SCOPE_INFO,
    MCP_SERVER_URL,
    McpTokenRecord,
    McpTokenScope,
    TROPA_COLLECTIVE_UID,
} from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { McpTokenCreateModal } from './master/McpTokenCreateModal';
import { McpTokenShareModal } from './master/McpTokenShareModal';

export const MasterMcpView: React.FC = () => {
    const { user: currentUser } = useAuth();
    const [tokens, setTokens] = useState<McpTokenRecord[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const isCurrentPrimaryMaster = !isFirebaseConfigured || isPrimaryMasterEmail(currentUser?.email);
    const isProtectedPrimaryToken = (rec: McpTokenRecord) =>
        !isCurrentPrimaryMaster && isPrimaryMasterEmail(rec.user_email);
    const [healthState, setHealthState] = useState<{
        checking: boolean;
        ok: boolean | null;
        detail: string;
    }>({ checking: false, ok: null, detail: '' });

    const [createOpen, setCreateOpen] = useState(false);
    const [shareState, setShareState] = useState<{
        record: McpTokenRecord | null;
        rawToken: string | null;
    }>({ record: null, rawToken: null });
    const [editingScopesRecord, setEditingScopesRecord] = useState<McpTokenRecord | null>(null);
    const [scopesDraft, setScopesDraft] = useState<McpTokenScope[]>(['read']);
    const [savingScopes, setSavingScopes] = useState(false);

    const loadAll = async () => {
        setLoading(true);
        try {
            const [tokenList, userList] = await Promise.all([
                mcpTokenService.getAll(),
                usersService.getAll(),
            ]);
            setTokens(tokenList);
            setUsers(userList);
        } catch (err: any) {
            console.error('Erro ao carregar integrações MCP:', err);
            toast.error('Erro ao carregar integrações IA (MCP): ' + (err?.message || err));
        } finally {
            setLoading(false);
        }
    };

    const checkServerHealth = async () => {
        setHealthState({ checking: true, ok: null, detail: 'Verificando servidor...' });
        try {
            const res = await fetch(MCP_HEALTH_URL);
            const data = await res.json();
            if (res.ok && data?.ok) {
                setHealthState({
                    checking: false,
                    ok: true,
                    detail: 'Servidor MCP online e conectado ao Firestore',
                });
            } else {
                setHealthState({
                    checking: false,
                    ok: false,
                    detail: `Servidor respondeu com alerta (${res.status})`,
                });
            }
        } catch {
            setHealthState({
                checking: false,
                ok: false,
                detail: 'Não foi possível alcançar o servidor MCP',
            });
        }
    };

    useEffect(() => {
        loadAll();
        checkServerHealth();
    }, []);

    const [tropaBusy, setTropaBusy] = useState(false);

    const tropaToken = useMemo(
        () => tokens.find((t) => t.user_uid === TROPA_COLLECTIVE_UID) || null,
        [tokens]
    );

    const individualTokens = useMemo(
        () => tokens.filter((t) => t.user_uid !== TROPA_COLLECTIVE_UID),
        [tokens]
    );

    const summary = useMemo(() => {
        const activeCount = tokens.filter((t) => t.is_active).length;
        const totalCalls = tokens.reduce((acc, t) => acc + (t.usage_count || 0), 0);
        const uniqueUsers = new Set(
            individualTokens.filter((t) => t.is_active).map((t) => t.user_uid)
        ).size;
        return { activeCount, totalCalls, uniqueUsers };
    }, [tokens, individualTokens]);

    const handleGenerateOrRotateTropa = async () => {
        if (tropaToken) {
            const ok = await confirmDialog({
                title: 'Regerar Token Coletivo da Tropa',
                message: 'Gerar um novo Token Coletivo para o grupo da tropa? O código anterior deixará de funcionar imediatamente para todos os policiais.',
                confirmLabel: 'Regerar Token',
                variant: 'warning',
            });
            if (!ok) return;
        }
        setTropaBusy(true);
        try {
            const { record, rawToken } = tropaToken
                ? await mcpTokenService.regenerateToken(tropaToken.id)
                : await mcpTokenService.createCollectiveTropaToken();
            await loadAll();
            setShareState({ record, rawToken });
        } catch (err: any) {
            toast.error('Erro ao gerar token coletivo da tropa: ' + (err?.message || err));
        } finally {
            setTropaBusy(false);
        }
    };

    const handleCreateToken = async (payload: {
        user_uid: string;
        user_name: string;
        user_email: string;
        label: string;
        scopes: McpTokenScope[];
    }) => {
        const { record, rawToken } = await mcpTokenService.createToken(payload);
        await loadAll();
        setShareState({ record, rawToken });
    };

    const handleRegenerate = async (rec: McpTokenRecord) => {
        if (isProtectedPrimaryToken(rec)) {
            toast.warning('Os tokens de IA do Administrador Master Principal são protegidos e só podem ser regerados por ele.');
            return;
        }
        const ok = await confirmDialog({
            title: 'Regerar Token MCP',
            message: `Gerar um novo token para "${rec.user_name}" (${rec.label})? O token anterior deixará de funcionar imediatamente.`,
            confirmLabel: 'Regerar Token',
            variant: 'warning',
        });
        if (!ok) return;
        const { record, rawToken } = await mcpTokenService.regenerateToken(rec.id);
        await loadAll();
        setShareState({ record, rawToken });
    };

    const handleToggleActive = async (rec: McpTokenRecord) => {
        if (isProtectedPrimaryToken(rec)) {
            toast.warning('Os tokens de IA do Administrador Master Principal são protegidos e só podem ser alterados por ele.');
            return;
        }
        const next = !rec.is_active;
        const msg = next
            ? `Reativar a integração de ${rec.user_name}?`
            : `Revogar o acesso IA de ${rec.user_name} (${rec.label})?`;
        const confirmed = await confirmDialog({
            title: next ? 'Reativar Integração IA' : 'Revogar Acesso IA',
            message: msg,
            confirmLabel: next ? 'Reativar' : 'Revogar',
            variant: next ? 'default' : 'warning',
        });
        if (!confirmed) return;
        await mcpTokenService.toggleActive(rec.id, next);
        await loadAll();
    };

    const handleDelete = async (rec: McpTokenRecord) => {
        if (isProtectedPrimaryToken(rec)) {
            toast.warning('Os tokens de IA do Administrador Master Principal são protegidos e não podem ser excluídos pela sua conta.');
            return;
        }
        const confirmed = await confirmDialog({
            title: 'Excluir Integração MCP',
            message: `Excluir definitivamente o registro da integração de ${rec.user_name} (${rec.label})?`,
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) {
            return;
        }
        await mcpTokenService.deleteToken(rec.id);
        await loadAll();
    };

    const openEditScopes = (rec: McpTokenRecord) => {
        if (isProtectedPrimaryToken(rec)) {
            toast.warning('As permissões do token do Administrador Master Principal são protegidas.');
            return;
        }
        setEditingScopesRecord(rec);
        setScopesDraft(rec.scopes);
    };

    const handleSaveScopes = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingScopesRecord) return;
        setSavingScopes(true);
        try {
            await mcpTokenService.updateScopes(editingScopesRecord.id, scopesDraft);
            setEditingScopesRecord(null);
            await loadAll();
        } finally {
            setSavingScopes(false);
        }
    };

    const formatDateTime = (iso?: string | null) => {
        if (!iso) return 'Nunca usado';
        try {
            return new Date(iso).toLocaleString('pt-BR');
        } catch {
            return iso;
        }
    };

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 animate-fade-in">
            <PageHeader
                icon={<Bot size={22} />}
                title="Integrações IA (MCP)"
                badge={`${summary.activeCount} ativa${summary.activeCount === 1 ? '' : 's'}`}
                subtitle={`Controle tokens individuais para Meta Muse, Antigravity e outros clientes conectados em ${MCP_SERVER_URL}`}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={healthState.checking}
                            onClick={checkServerHealth}
                            className={cn(
                                'btn-secondary text-xs py-2 px-3',
                                healthState.ok === true && 'border-emerald-500/35 text-emerald-400',
                                healthState.ok === false && 'border-rose-500/35 text-rose-400'
                            )}
                            title={healthState.detail}
                        >
                            <RefreshCw
                                size={14}
                                className={healthState.checking ? 'animate-spin' : ''}
                            />
                            {healthState.checking
                                ? 'Testando...'
                                : healthState.ok === true
                                  ? 'MCP Online'
                                  : healthState.ok === false
                                    ? 'MCP Offline'
                                    : 'Testar Servidor'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="btn-primary text-xs py-2 px-4"
                        >
                            <Plus size={16} />
                            Nova Integração
                        </button>
                    </div>
                }
            />

            {/* KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                    tone="blue"
                    icon={<KeyRound size={20} />}
                    label="Integrações Ativas"
                    value={summary.activeCount}
                    hint={`${tokens.length} registrada(s) no total`}
                />
                <StatCard
                    tone="emerald"
                    icon={<Users size={20} />}
                    label="Usuários Integrados"
                    value={summary.uniqueUsers}
                    hint="Operadores com acesso via IA"
                />
                <StatCard
                    tone="amber"
                    icon={<Activity size={20} />}
                    label="Chamadas Registradas"
                    value={summary.totalCalls}
                    hint="Uso acumulado via tokens individuais"
                />
            </div>

            {/* Token Coletivo da Tropa */}
            <div
                className={cn(
                    'card-panel p-5 border flex flex-col lg:flex-row lg:items-center justify-between gap-4',
                    tropaToken && !tropaToken.is_active
                        ? 'border-rose-500/30 bg-rose-500/[0.03]'
                        : 'border-cyan-500/30 bg-cyan-500/[0.04]'
                )}
            >
                <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                            <Users size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-extrabold text-foreground">
                                    Token Coletivo da Tropa (Somente Consulta Sanitizada)
                                </h3>
                                <span
                                    className={cn(
                                        'badge-pill border text-[10px] uppercase font-bold',
                                        !tropaToken
                                            ? 'bg-elevated text-secondary border-border'
                                            : tropaToken.is_active
                                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                    )}
                                >
                                    {!tropaToken
                                        ? 'Não gerado'
                                        : tropaToken.is_active
                                          ? 'Ativo no Grupo'
                                          : 'Desativado'}
                                </span>
                            </div>
                            <p className="text-xs text-secondary mt-0.5">
                                Envie no grupo do WhatsApp para toda a tropa consultar a própria escala (Ordinária, PJES, Diárias, Férias, Cotas e Permutas) pela matrícula e ativar alertas de mudança no Meta Muse — sem CNH, telefone ou observações internas.
                            </p>
                        </div>
                    </div>

                    {tropaToken && (
                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-secondary pl-11">
                            <span>
                                Preview:{' '}
                                <code className="font-mono font-bold text-cyan-300">
                                    {tropaToken.token_preview}
                                </code>
                            </span>
                            <span>
                                Consultas:{' '}
                                <strong className="text-foreground">
                                    {tropaToken.usage_count || 0}
                                </strong>
                            </span>
                            <span>Último uso: {formatDateTime(tropaToken.last_used_at)}</span>
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-11 lg:pl-0">
                    <button
                        type="button"
                        disabled={tropaBusy}
                        onClick={handleGenerateOrRotateTropa}
                        className="btn-primary text-xs py-2 px-3.5 bg-cyan-600 hover:bg-cyan-500 text-white"
                    >
                        <RotateCcw size={14} className={cn(tropaBusy && 'animate-spin')} />
                        {tropaToken
                            ? 'Rotacionar & Enviar p/ Grupo'
                            : 'Gerar Token Coletivo da Tropa'}
                    </button>
                    {tropaToken && (
                        <button
                            type="button"
                            onClick={() => handleToggleActive(tropaToken)}
                            className={cn(
                                'btn-secondary text-xs py-2 px-3',
                                tropaToken.is_active
                                    ? 'text-rose-400 hover:border-rose-500/40'
                                    : 'text-emerald-400 hover:border-emerald-500/40'
                            )}
                        >
                            <Power size={14} />
                            {tropaToken.is_active ? 'Desativar' : 'Reativar'}
                        </button>
                    )}
                </div>
            </div>

            {/* Lista de Integrações Individuais */}
            {loading ? (
                <div className="card-panel p-14 text-center text-sm text-secondary">
                    Carregando integrações MCP...
                </div>
            ) : individualTokens.length === 0 ? (
                <div className="card-panel border-dashed p-14 text-center space-y-3">
                    <Bot size={44} className="mx-auto text-secondary/30" />
                    <div className="text-base font-bold text-foreground">
                        Nenhuma integração individual criada ainda
                    </div>
                    <p className="text-xs text-secondary max-w-lg mx-auto">
                        Crie um token exclusivo para qualquer usuário cadastrado no sistema, escolha as permissões que a IA dele poderá usar e envie as instruções prontas direto pelo WhatsApp.
                    </p>
                    <button
                        type="button"
                        onClick={() => setCreateOpen(true)}
                        className="btn-primary text-xs px-5 mt-2"
                    >
                        <Plus size={15} />
                        Criar 1ª Integração IA
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {individualTokens.map((rec) => (
                        <div
                            key={rec.id}
                            className={cn(
                                'card-panel p-5 flex flex-col justify-between gap-4 transition-all',
                                !rec.is_active && 'opacity-70 border-rose-500/30 bg-rose-500/[0.03]'
                            )}
                        >
                            <div className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div
                                            className={cn(
                                                'w-10 h-10 rounded-xl flex items-center justify-center border shrink-0',
                                                rec.is_active
                                                    ? 'bg-primary/10 border-primary/25 text-primary'
                                                    : 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                                            )}
                                        >
                                            <Shield size={19} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-extrabold text-foreground truncate">
                                                {rec.user_name}
                                            </h3>
                                            <p className="text-[11px] text-secondary truncate">
                                                {rec.user_email} • {rec.label}
                                            </p>
                                        </div>
                                    </div>

                                    <span
                                        className={cn(
                                            'badge-pill border text-[10px] uppercase shrink-0 font-bold',
                                            rec.is_active
                                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                        )}
                                    >
                                        {rec.is_active ? 'Ativa' : 'Revogada'}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    {rec.scopes.map((scope) => {
                                        const info = MCP_SCOPE_INFO[scope];
                                        return (
                                            <span
                                                key={scope}
                                                className={cn(
                                                    'px-2 py-0.5 rounded-md text-[10px] font-bold border',
                                                    info?.badgeClass ||
                                                        'bg-elevated text-secondary border-border'
                                                )}
                                            >
                                                {info?.shortLabel || scope}
                                            </span>
                                        );
                                    })}
                                </div>

                                <div className="p-3 rounded-xl bg-elevated/50 border border-border grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                                    <div>
                                        <span className="text-secondary block text-[10px] uppercase font-bold">
                                            Token (Preview)
                                        </span>
                                        <code className="font-mono font-semibold text-foreground">
                                            {rec.token_preview}
                                        </code>
                                    </div>
                                    <div>
                                        <span className="text-secondary block text-[10px] uppercase font-bold">
                                            Uso ({rec.usage_count || 0} chamadas)
                                        </span>
                                        <span className="text-foreground">
                                            {formatDateTime(rec.last_used_at)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-border/70 flex flex-wrap items-center gap-2">
                                {isProtectedPrimaryToken(rec) ? (
                                    <span className="badge-pill bg-amber-500/10 text-amber-400 border border-amber-500/25 text-[11px] py-1 px-2.5">
                                        <Lock size={12} />
                                        Token do Master Principal (Protegido)
                                    </span>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => openEditScopes(rec)}
                                            className="btn-secondary text-[11px] py-1.5 px-2.5"
                                        >
                                            <Sliders size={13} />
                                            Permissões
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleRegenerate(rec)}
                                            className="btn-secondary text-[11px] py-1.5 px-2.5 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                                            title="Gera um novo token para este usuário e abre as instruções de WhatsApp"
                                        >
                                            <RotateCcw size={13} />
                                            Regerar &amp; Enviar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleActive(rec)}
                                            className="btn-secondary text-[11px] py-1.5 px-2.5 ml-auto"
                                        >
                                            <Power size={13} />
                                            {rec.is_active ? 'Revogar' : 'Reativar'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(rec)}
                                            className="p-1.5 rounded-lg border border-border text-secondary hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                            title="Excluir registro"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <McpTokenCreateModal
                isOpen={createOpen}
                users={users}
                canCreateForPrimaryMaster={isCurrentPrimaryMaster}
                onClose={() => setCreateOpen(false)}
                onCreate={handleCreateToken}
            />

            <McpTokenShareModal
                isOpen={Boolean(shareState.record && shareState.rawToken)}
                record={shareState.record}
                rawToken={shareState.rawToken}
                onClose={() => setShareState({ record: null, rawToken: null })}
            />

            {/* Modal editar escopos */}
            {editingScopesRecord &&
                createPortal(
                    <div
                        className="fixed inset-0 z-[125] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                        onClick={() => !savingScopes && setEditingScopesRecord(null)}
                    >
                        <div
                            className="card-panel w-full max-w-md overflow-hidden animate-fade-in"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-4 bg-elevated/90 border-b border-border flex items-center justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-foreground">
                                        Permissões MCP — {editingScopesRecord.user_name}
                                    </h3>
                                    <p className="text-[11px] text-secondary">
                                        Alterações entram em vigor na próxima chamada da IA sem trocar o token.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setEditingScopesRecord(null)}
                                    className="p-1 text-secondary hover:text-foreground cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveScopes} className="p-5 space-y-3">
                                {ALL_MCP_SCOPES.map((scope) => {
                                    const info = MCP_SCOPE_INFO[scope];
                                    const checked = scopesDraft.includes(scope);
                                    const isRequired = scope === 'read';
                                    return (
                                        <label
                                            key={scope}
                                            className={cn(
                                                'flex items-start gap-3 p-3 rounded-xl border cursor-pointer',
                                                checked
                                                    ? 'border-primary/40 bg-primary/8'
                                                    : 'border-border bg-elevated/40'
                                            )}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={savingScopes || isRequired}
                                                onChange={() => {
                                                    if (isRequired) return;
                                                    setScopesDraft((prev) =>
                                                        prev.includes(scope)
                                                            ? prev.filter((s) => s !== scope)
                                                            : [...prev, scope]
                                                    );
                                                }}
                                                className="w-4 h-4 rounded accent-primary mt-0.5 cursor-pointer"
                                            />
                                            <div className="text-xs space-y-0.5">
                                                <div className="font-bold text-foreground">
                                                    {info.label}
                                                </div>
                                                <p className="text-[11px] text-secondary">
                                                    {info.description}
                                                </p>
                                            </div>
                                        </label>
                                    );
                                })}

                                <div className="pt-2 flex justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={savingScopes}
                                        onClick={() => setEditingScopesRecord(null)}
                                        className="btn-secondary text-xs px-4"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingScopes}
                                        className="btn-primary text-xs px-4"
                                    >
                                        <CheckCircle2 size={14} />
                                        {savingScopes ? 'Salvando...' : 'Salvar Permissões'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};
