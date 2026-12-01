import React, { useState } from 'react';
import { Save, Upload, ShieldCheck, Database, AlertTriangle, RefreshCw, Cloud } from 'lucide-react';
import { backupDatabase, restoreDatabase } from '../../utils/backupService';
import { RobotHeuristicsSettings } from '../RobotHeuristicsSettings';

interface SettingsViewProps {
    onRestoreComplete: () => void;
}

export const SettingsView = ({ onRestoreComplete }: SettingsViewProps) => {
    const [status, setStatus] = useState<'idle' | 'working' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const handleBackup = async () => {
        setStatus('working');
        setMessage('Gerando arquivo de backup JSON...');
        try {
            const fileName = await backupDatabase();
            if (fileName) {
                setStatus('success');
                setMessage(`Backup concluído com sucesso!\nArquivo baixado: ${fileName}`);
            } else {
                setStatus('idle');
            }
        } catch (error: any) {
            setStatus('error');
            setMessage(`Falha no backup: ${error.message}`);
        }
    };

    const handleRestore = async () => {
        if (!confirm('ATENÇÃO: Restaurar um backup substituirá os dados atuais no navegador. Esta ação não pode ser desfeita. Deseja continuar?')) {
            return;
        }

        setStatus('working');
        setMessage('Restaurando dados do arquivo JSON...');
        try {
            const success = await restoreDatabase();
            if (success) {
                setStatus('success');
                setMessage('Restauração concluída com sucesso! Recarregando os dados...');
                onRestoreComplete();
            } else {
                setStatus('idle');
            }
        } catch (error: any) {
            setStatus('error');
            setMessage(`Falha na restauração: ${error.message}`);
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
            <header>
                <h2 className="text-3xl font-black text-white tracking-tight uppercase">Configurações do Sistema</h2>
                <p className="text-secondary text-sm font-medium">Gerencie armazenamento web, heurísticas e backups dos dados.</p>
            </header>

            {/* Status da Arquitetura Web / Firebase */}
            <section className="bg-sidebar border border-border rounded-2xl overflow-hidden shadow-2xl">
                <div className="bg-gradient-to-r from-primary/10 to-transparent p-6 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-primary/20 rounded-xl text-primary">
                            <Cloud size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-white tracking-tight">Modo Web — Armazenamento Local</h3>
                            <p className="text-xs text-secondary font-medium uppercase tracking-widest">
                                Pronto para conectar Firebase (Auth + Firestore)
                            </p>
                        </div>
                    </div>
                    <span className="px-3 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold rounded-full border border-emerald-500/20 uppercase">
                        Web Ready
                    </span>
                </div>

                <div className="p-6 text-sm text-secondary leading-relaxed">
                    Os dados desta sessão estão sendo persistidos localmente no navegador (<code className="text-primary">localStorage</code>) através da camada modular em <code className="text-primary">src/services/</code>. Quando o projeto for vinculado ao Firebase, os serviços poderão ser migrados domínio a domínio para o Firestore sem alterar as telas.
                </div>
            </section>

            {/* Heurísticas do Robô */}
            <section className="bg-sidebar border border-border rounded-2xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-4 duration-500 delay-100">
                <div className="p-8">
                    <RobotHeuristicsSettings />
                </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Card de Backup */}
                <div className="bg-sidebar border border-border rounded-2xl p-6 space-y-4 hover:border-primary/30 transition-all group">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform">
                            <Save size={24} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white">Exportar Backup JSON</h3>
                            <p className="text-[11px] text-secondary font-medium uppercase tracking-wider">Cópia de Segurança Local</p>
                        </div>
                    </div>
                    <button
                        onClick={handleBackup}
                        disabled={status === 'working'}
                        className="w-full bg-surface hover:bg-primary/10 text-white border border-border hover:border-primary/50 flex items-center justify-center gap-2 py-3 rounded-xl transition-all"
                    >
                        {status === 'working' ? <RefreshCw className="animate-spin" size={18} /> : <Database size={18} />}
                        Baixar Backup (.json)
                    </button>
                </div>

                {/* Card de Restauração */}
                <div className="bg-sidebar border border-border rounded-2xl p-6 space-y-4 hover:border-rose-500/30 transition-all group">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-rose-500/10 rounded-xl text-rose-500 group-hover:scale-110 transition-transform">
                            <Upload size={24} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white">Restaurar Backup JSON</h3>
                            <p className="text-[11px] text-rose-500/70 font-medium uppercase tracking-wider">Importação Rápida</p>
                        </div>
                    </div>
                    <button
                        onClick={handleRestore}
                        disabled={status === 'working'}
                        className="w-full bg-surface hover:bg-rose-500/10 text-white border border-border hover:border-rose-500/50 flex items-center justify-center gap-2 py-3 rounded-xl transition-all"
                    >
                        {status === 'working' ? <RefreshCw className="animate-spin" size={18} /> : <Upload size={18} />}
                        Importar Arquivo (.json)
                    </button>
                </div>
            </div>

            {/* Status Feedback */}
            {status !== 'idle' && (
                <div className={`p-6 rounded-2xl border flex items-start gap-4 animate-in zoom-in-95 duration-300 shadow-2xl ${status === 'success' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400' :
                    status === 'error' ? 'bg-rose-500/5 border-rose-500/20 text-rose-400' :
                        'bg-blue-500/5 border-blue-500/20 text-blue-400'
                    }`}>
                    <div className="mt-1">
                        {status === 'success' ? <ShieldCheck size={24} /> :
                            status === 'error' ? <AlertTriangle size={24} /> :
                                <RefreshCw className="animate-spin" size={24} />}
                    </div>
                    <div>
                        <h4 className="font-bold text-white mb-1 uppercase tracking-tight">
                            {status === 'success' ? 'Operação Concluída' :
                                status === 'error' ? 'Erro na Operação' :
                                    'Processando...'}
                        </h4>
                        <p className="text-sm whitespace-pre-wrap leading-relaxed opacity-90">{message}</p>
                    </div>
                </div>
            )}
        </div>
    );
};
