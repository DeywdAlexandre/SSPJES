import React, { useState, useEffect } from 'react';
import { Activity, RotateCcw, Clock, Database, Eye, AlertTriangle } from 'lucide-react';
import { auditService } from '../../services';
import { cn } from '../../lib/utils';
import { PageHeader } from '../ui/PageHeader';
import { confirmDialog, toast } from '../../lib/feedback';

export const MasterAuditView = () => {
    const [logs, setLogs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedLog, setExpandedLog] = useState<string | null>(null);

    const loadLogs = async () => {
        setLoading(true);
        try {
            const records = await auditService.getLogs();
            setLogs(records);
        } catch (error) {
            console.error("Erro ao carregar auditoria", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadLogs();
    }, []);

    const handleRollback = async (log: any) => {
        if (!log.old_data) {
            toast.warning("Não há dados antigos (old_data) para restaurar neste registro.");
            return;
        }

        const confirmRestore = await confirmDialog({
            title: 'Confirmar Rollback de Auditoria',
            message: `Atenção: Isso vai sobrescrever o registro atual (${log.record_id}) na tabela ${log.collection_name} com os dados JSON antigos do momento dessa ação. Tem certeza?`,
            confirmLabel: 'Sobrescrever e Restaurar',
            variant: 'danger',
        });

        if (!confirmRestore) return;

        try {
            await auditService.rollback(log);
            toast.success("Rollback efetuado com sucesso! Dados antigos injetados.");
        } catch (error) {
            console.error("Erro ao fazer rollback:", error);
            toast.error("Falha no rollback. O registro pode ter sido deletado permanentemente ou ocorreu um erro de validação.");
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
        <div className="space-y-6 animate-fade-in pb-10 max-w-6xl mx-auto">
            <PageHeader
                icon={<Activity size={22} />}
                title="Auditoria do Sistema"
                subtitle="Monitore ações críticas, rastreie edições em policiais/viaturas e reverta comandos acidentais."
                badge="Admin Master"
                actions={
                    <button
                        onClick={loadLogs}
                        className="btn-secondary"
                        title="Atualizar Logs"
                    >
                        <RotateCcw size={16} />
                        <span>Atualizar</span>
                    </button>
                }
            />

            <div className="bg-amber-500/10 border border-amber-500/25 p-4 rounded-xl flex items-start gap-3.5">
                <AlertTriangle className="text-amber-500 mt-0.5 shrink-0" size={20} />
                <div className="text-sm text-amber-500 leading-relaxed">
                    <strong>Como funciona o Rollback:</strong> Ao clicar em "Desfazer (Injetar)", o sistema tentará copiar o JSON (estado anterior do banco de dados) listado na ação e colar diretamente no banco em cima do registro atual. Só faça isso se tiver certeza absoluta do que foi perdido.
                </div>
            </div>

            <div className="card-panel overflow-hidden">
                {logs.length === 0 ? (
                    <div className="p-12 text-center text-secondary">
                        <Database size={48} className="mx-auto mb-4 opacity-20" />
                        <p>Nenhum log de auditoria registrado ainda. Quando conectado ao Firebase Firestore/Functions, os eventos críticos aparecerão aqui.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-elevated/80 text-secondary uppercase text-[11px] font-bold tracking-wider border-b border-border">
                                <tr>
                                    <th className="px-4 py-3 text-left">Data/Hora</th>
                                    <th className="px-4 py-3 text-left">Tabela & Registro</th>
                                    <th className="px-4 py-3 text-left">Ação</th>
                                    <th className="px-4 py-3 text-left">Responsável</th>
                                    <th className="px-4 py-3 text-right">Ação Master</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/50">
                                {logs.map(log => (
                                    <React.Fragment key={log.id}>
                                        <tr className="hover:bg-surface-hover transition-colors group">
                                            <td className="px-4 py-3 text-secondary">
                                                <div className="flex items-center gap-2">
                                                    <Clock size={12} className="opacity-60" />
                                                    <span>{new Date(log.created).toLocaleString('pt-BR')}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-foreground uppercase text-xs">{log.collection_name}</div>
                                                <div className="text-[11px] text-secondary font-mono tracking-tighter">ID: {log.record_id}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={cn(
                                                    "badge-pill uppercase",
                                                    log.action === 'update' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                                                    log.action === 'delete' ? "bg-red-500/10 text-red-500 border border-red-500/20" :
                                                    "bg-blue-500/10 text-blue-500 border border-blue-500/20"
                                                )}>
                                                    {log.action}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-secondary">
                                                {log.expand?.admin_id?.name || log.expand?.admin_id?.email || log.admin_id || 'Servidor/Desconhecido'}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                                                        className="btn-secondary py-1.5 px-3 text-xs"
                                                    >
                                                        <Eye size={14} />
                                                        <span>Ver JSON</span>
                                                    </button>
                                                    {log.action === 'update' && (
                                                        <button
                                                            onClick={() => handleRollback(log)}
                                                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg border border-primary/30 text-xs font-semibold transition-colors cursor-pointer"
                                                        >
                                                            <RotateCcw size={14} />
                                                            <span>Desfazer (Injetar)</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                        {expandedLog === log.id && (
                                            <tr>
                                                <td colSpan={5} className="p-0 border-b border-border">
                                                    <div className="bg-surface/60 p-4 text-xs font-mono grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        <div>
                                                            <div className="mb-2 text-secondary font-bold font-sans uppercase text-[11px]">Dados Antigos (Old):</div>
                                                            <pre className="bg-elevated p-4 rounded-lg border border-border border-l-4 border-l-danger text-foreground overflow-x-auto">
                                                                {log.old_data ? JSON.stringify(typeof log.old_data === 'string' ? JSON.parse(log.old_data) : log.old_data, null, 2) : 'Sem dados antigos'}
                                                            </pre>
                                                        </div>
                                                        <div>
                                                            <div className="mb-2 text-secondary font-bold font-sans uppercase text-[11px]">Dados Novos (New):</div>
                                                            <pre className="bg-elevated p-4 rounded-lg border border-border border-l-4 border-l-success text-foreground overflow-x-auto">
                                                                {log.new_data ? JSON.stringify(typeof log.new_data === 'string' ? JSON.parse(log.new_data) : log.new_data, null, 2) : 'Sem dados novos'}
                                                            </pre>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};
