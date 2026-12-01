import React, { useState, useEffect } from 'react';
import { Activity, RotateCcw, Clock, Database, Eye, AlertTriangle } from 'lucide-react';
import { auditService } from '../../services';
import { cn } from '../../lib/utils';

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
            alert("Não há dados antigos (old_data) para restaurar neste registro.");
            return;
        }

        const confirmRestore = window.confirm(`Atenção: Isso vai sobrescrever o registro atual (${log.record_id}) na tabela ${log.collection_name} com os dados JSON antigos do momento dessa ação. Tem certeza?`);
        
        if (!confirmRestore) return;

        try {
            await auditService.rollback(log);
            alert("Rollback efetuado com sucesso! Dados antigos injetados.");
        } catch (error) {
            console.error("Erro ao fazer rollback:", error);
            alert("Falha no rollback. O registro pode ter sido deletado permanentemente ou ocorreu um erro de validação.");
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
                        <div className="p-2 bg-primary/10 rounded-lg text-primary">
                            <Activity size={24} />
                        </div>
                        <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">Auditoria do Sistema</h2>
                        <span className="px-2 py-0.5 rounded bg-primary bg-opacity-20 text-primary text-[10px] font-bold uppercase tracking-widest border border-primary/30">Admin Master</span>
                    </div>
                    <p className="text-secondary text-sm">Monitore ações críticas, rastreie edições em policiais/viaturas e reverta comandos acidentais.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={loadLogs}
                        className="p-2 bg-surface text-secondary hover:text-foreground rounded border border-border transition-colors"
                        title="Atualizar Logs"
                    >
                        <RotateCcw size={16} />
                    </button>
                </div>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex items-start gap-4 shadow-lg mb-6">
                <AlertTriangle className="text-amber-500 mt-0.5 shrink-0" size={20} />
                <div className="text-sm text-amber-500/90 leading-relaxed">
                    <strong>Como funciona o Rollback:</strong> Ao clicar em "Desfazer (Injetar)", o sistema tentará copiar o JSON (estado anterior do banco de dados) listado na ação e colar diretamente no banco em cima do registro atual. Só faça isso se tiver certeza absoluta do que foi perdido.
                </div>
            </div>

            <div className="bg-sidebar border border-border/50 rounded-xl overflow-hidden shadow-2xl">
                {logs.length === 0 ? (
                    <div className="p-12 text-center text-secondary">
                        <Database size={48} className="mx-auto mb-4 opacity-20" />
                        <p>Nenhum log de auditoria registrado ainda. Quando conectado ao Firebase Firestore/Functions, os eventos críticos aparecerão aqui.</p>
                    </div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-sidebar text-secondary uppercase text-[10px] font-bold tracking-widest">
                            <tr>
                                <th className="px-4 py-3 text-left">Data/Hora</th>
                                <th className="px-4 py-3 text-left">Tabela & Registro</th>
                                <th className="px-4 py-3 text-left">Ação</th>
                                <th className="px-4 py-3 text-left">Responsável</th>
                                <th className="px-4 py-3 text-right">Ação Master</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/20">
                            {logs.map(log => (
                                <React.Fragment key={log.id}>
                                    <tr className="hover:bg-surface-hover transition-colors group">
                                        <td className="px-4 py-3 text-secondary">
                                            <div className="flex items-center gap-2">
                                                <Clock size={12} className="opacity-50" />
                                                <span>{new Date(log.created).toLocaleString('pt-BR')}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-foreground uppercase text-xs">{log.collection_name}</div>
                                            <div className="text-[10px] text-secondary font-mono tracking-tighter">ID: {log.record_id}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={cn(
                                                "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                                                log.action === 'update' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                                                log.action === 'delete' ? "bg-red-500/10 text-red-400 border border-red-500/20" :
                                                "bg-blue-500/10 text-blue-400 border border-blue-500/20"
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
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface hover:bg-surface-hover text-secondary hover:text-foreground rounded border border-border text-xs font-bold transition-colors"
                                                >
                                                    <Eye size={14} />
                                                    Ver JSON
                                                </button>
                                                {log.action === 'update' && (
                                                    <button
                                                        onClick={() => handleRollback(log)}
                                                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded border border-primary/30 text-xs font-bold transition-colors"
                                                    >
                                                        <RotateCcw size={14} />
                                                        Desfazer (Injetar)
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                    {expandedLog === log.id && (
                                        <tr>
                                            <td colSpan={5} className="p-0 border-b border-border">
                                                <div className="bg-background p-4 text-xs font-mono grid grid-cols-2 gap-4">
                                                    <div>
                                                        <div className="mb-2 text-secondary font-bold font-sans uppercase text-[10px]">Dados Antigos (Old):</div>
                                                        <pre className="bg-black/50 p-4 rounded border border-border/50 text-red-300 overflow-x-auto">
                                                            {log.old_data ? JSON.stringify(typeof log.old_data === 'string' ? JSON.parse(log.old_data) : log.old_data, null, 2) : 'Sem dados antigos'}
                                                        </pre>
                                                    </div>
                                                    <div>
                                                        <div className="mb-2 text-secondary font-bold font-sans uppercase text-[10px]">Dados Novos (New):</div>
                                                        <pre className="bg-black/50 p-4 rounded border border-border/50 text-green-300 overflow-x-auto">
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
                )}
            </div>
        </div>
    );
};
