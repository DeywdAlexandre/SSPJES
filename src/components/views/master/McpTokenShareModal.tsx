import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle,
    Check,
    Copy,
    ExternalLink,
    KeyRound,
    MessageCircle,
    Terminal,
    X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { toast } from '../../../lib/feedback';
import {
    buildAntigravityConfigSnippet,
    buildMuseCodeConfigSnippet,
    buildWhatsAppMuseMessage,
    buildWhatsAppShareUrl,
    buildWhatsAppTropaGroupMessage,
} from '../../../logic/mcpShareTemplates';
import { MCP_SCOPE_INFO, McpTokenRecord } from '../../../types';

interface McpTokenShareModalProps {
    isOpen: boolean;
    record: McpTokenRecord | null;
    rawToken: string | null;
    onClose: () => void;
}

type ShareTab = 'whatsapp' | 'antigravity' | 'musecode';

export const McpTokenShareModal: React.FC<McpTokenShareModalProps> = ({
    isOpen,
    record,
    rawToken,
    onClose,
}) => {
    const [tab, setTab] = useState<ShareTab>('whatsapp');
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const isCollectiveTropa = Boolean(
        record && record.scopes.length === 1 && record.scopes[0] === 'tropa_read'
    );

    const whatsappText = useMemo(() => {
        if (!record || !rawToken) return '';
        if (record.scopes.length === 1 && record.scopes[0] === 'tropa_read') {
            return buildWhatsAppTropaGroupMessage({ rawToken });
        }
        return buildWhatsAppMuseMessage({
            userName: record.user_name,
            rawToken,
            scopes: record.scopes,
        });
    }, [record, rawToken]);

    const antigravityJson = useMemo(
        () => (rawToken ? buildAntigravityConfigSnippet(rawToken) : ''),
        [rawToken]
    );

    const museCodeJson = useMemo(
        () => (rawToken ? buildMuseCodeConfigSnippet(rawToken) : ''),
        [rawToken]
    );

    if (!isOpen || !record || !rawToken) return null;

    const copyText = async (key: string, value: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedKey(key);
            setTimeout(() => {
                setCopiedKey((curr) => (curr === key ? null : curr));
            }, 2200);
        } catch {
            toast.warning('Não foi possível copiar automaticamente. Selecione e copie manualmente.');
        }
    };

    const whatsappHref = buildWhatsAppShareUrl(whatsappText);

    return createPortal(
        <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={onClose}
        >
            <div
                className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                            <KeyRound size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                {isCollectiveTropa
                                    ? 'Token Coletivo da Tropa — Grupo WhatsApp'
                                    : `Token Gerado — ${record.user_name}`}
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                {record.label} • {record.scopes.map((s) => MCP_SCOPE_INFO[s]?.shortLabel || s).join(', ')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-6 space-y-4 overflow-y-auto">
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
                        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                        <div className="space-y-1">
                            <div className="font-bold">
                                Copie ou envie este token agora — por segurança, ele não é armazenado em texto aberto no banco.
                            </div>
                            <p className="text-[11px] text-amber-200/80">
                                {isCollectiveTropa
                                    ? 'Este token coletivo pode ser compartilhado no grupo da tropa: ele é somente leitura sanitizada pela matrícula (sem dados sensíveis) e inclui comando pronto de alerta diário no Meta Muse.'
                                    : 'Se o usuário perder, você poderá clicar em “Regerar” a qualquer momento para emitir um novo código e invalidar o anterior.'}
                            </p>
                        </div>
                    </div>

                    {/* Token isolado */}
                    <div className="p-3 rounded-xl bg-elevated border border-border flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase text-secondary">
                                {isCollectiveTropa ? 'Token Coletivo da Tropa (Somente Leitura)' : 'Token Pessoal MCP'}
                            </div>
                            <code className="text-xs font-mono font-bold text-emerald-400 break-all">
                                {rawToken}
                            </code>
                        </div>
                        <button
                            type="button"
                            onClick={() => copyText('token', rawToken)}
                            className="btn-secondary text-xs py-1.5 px-3 shrink-0"
                        >
                            {copiedKey === 'token' ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                            {copiedKey === 'token' ? 'Copiado!' : 'Copiar Token'}
                        </button>
                    </div>

                    {/* Seletor de canal */}
                    <div className="flex flex-wrap items-center gap-1.5 bg-elevated border border-border rounded-xl p-1">
                        <button
                            type="button"
                            onClick={() => setTab('whatsapp')}
                            className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all',
                                tab === 'whatsapp'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground'
                            )}
                        >
                            <MessageCircle size={14} />
                            WhatsApp (Meta Muse)
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('antigravity')}
                            className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all',
                                tab === 'antigravity'
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground'
                            )}
                        >
                            <Terminal size={14} />
                            Antigravity (JSON)
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('musecode')}
                            className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all',
                                tab === 'musecode'
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground'
                            )}
                        >
                            <Terminal size={14} />
                            Muse Code (CLI)
                        </button>
                    </div>

                    {tab === 'whatsapp' && (
                        <div className="space-y-3">
                            <textarea
                                readOnly
                                rows={11}
                                value={whatsappText}
                                className="input-field w-full font-sans text-xs leading-relaxed resize-none"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => copyText('wa', whatsappText)}
                                    className="btn-secondary text-xs px-4 py-2"
                                >
                                    {copiedKey === 'wa' ? (
                                        <Check size={14} className="text-emerald-400" />
                                    ) : (
                                        <Copy size={14} />
                                    )}
                                    {copiedKey === 'wa' ? 'Texto Copiado!' : 'Copiar Texto'}
                                </button>
                                <a
                                    href={buildWhatsAppShareUrl(rawToken)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-secondary text-xs px-3.5 py-2 inline-flex items-center gap-1.5"
                                    title="Abre o WhatsApp apenas com o código do token puro (fácil de copiar no celular)"
                                >
                                    <KeyRound size={14} />
                                    Só Token (WhatsApp)
                                </a>
                                <a
                                    href={whatsappHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs px-4 py-2 inline-flex items-center gap-1.5"
                                >
                                    <MessageCircle size={15} />
                                    Enviar pelo WhatsApp
                                    <ExternalLink size={13} />
                                </a>
                            </div>
                        </div>
                    )}

                    {tab === 'antigravity' && (
                        <div className="space-y-3">
                            <p className="text-xs text-secondary">
                                Cole no arquivo <code>~/.gemini/config/mcp_config.json</code> dentro de <code>mcpServers</code>:
                            </p>
                            <pre className="p-3.5 rounded-xl bg-elevated border border-border text-xs font-mono overflow-x-auto text-foreground">
                                {antigravityJson}
                            </pre>
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => copyText('agy', antigravityJson)}
                                    className="btn-primary text-xs px-4 py-2"
                                >
                                    {copiedKey === 'agy' ? <Check size={14} /> : <Copy size={14} />}
                                    {copiedKey === 'agy' ? 'JSON Copiado!' : 'Copiar JSON'}
                                </button>
                            </div>
                        </div>
                    )}

                    {tab === 'musecode' && (
                        <div className="space-y-3">
                            <p className="text-xs text-secondary">
                                Cole no arquivo <code>~/.config/muse/settings.json</code>:
                            </p>
                            <pre className="p-3.5 rounded-xl bg-elevated border border-border text-xs font-mono overflow-x-auto text-foreground">
                                {museCodeJson}
                            </pre>
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => copyText('mc', museCodeJson)}
                                    className="btn-primary text-xs px-4 py-2"
                                >
                                    {copiedKey === 'mc' ? <Check size={14} /> : <Copy size={14} />}
                                    {copiedKey === 'mc' ? 'JSON Copiado!' : 'Copiar JSON'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="px-6 py-3.5 bg-elevated/80 border-t border-border flex justify-end">
                    <button type="button" onClick={onClose} className="btn-secondary text-xs px-5">
                        Concluir
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
