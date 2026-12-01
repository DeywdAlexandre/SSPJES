import React, { useState } from 'react';
import { Save, Upload, ShieldCheck, AlertTriangle, RefreshCw, Cloud, Sun, Moon, Settings } from 'lucide-react';
import { backupDatabase, restoreDatabase } from '../../utils/backupService';
import { RobotHeuristicsSettings } from '../RobotHeuristicsSettings';
import { useTheme } from '../../context/ThemeContext';
import { PageHeader } from '../ui/PageHeader';
import { cn } from '../../lib/utils';

interface SettingsViewProps {
    onRestoreComplete: () => void;
}

export const SettingsView = ({ onRestoreComplete }: SettingsViewProps) => {
    const { theme, setTheme } = useTheme();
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
        if (
            !confirm(
                'ATENÇÃO: Restaurar um backup substituirá os dados atuais no navegador. Esta ação não pode ser desfeita. Deseja continuar?'
            )
        ) {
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
        <div className="max-w-5xl mx-auto space-y-6 pb-16">
            <PageHeader
                icon={<Settings size={22} />}
                title="Configurações do Sistema"
                subtitle="Personalize aparência, pesos do robô gerador e cópias de segurança."
            />

            {/* Aparência / Tema */}
            <section className="card-panel p-6 space-y-4">
                <div>
                    <h2 className="text-base font-bold text-foreground">Aparência da Interface</h2>
                    <p className="text-xs text-secondary mt-0.5">
                        Escolha entre o modo escuro tático ou o modo claro corporativo para uso diurno.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => setTheme('dark')}
                        className={cn(
                            'p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer',
                            theme === 'dark'
                                ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                                : 'border-border bg-elevated hover:bg-surface-hover'
                        )}
                    >
                        <div className="p-2.5 rounded-xl bg-slate-900 text-amber-400 border border-slate-700 shrink-0">
                            <Moon size={20} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm font-bold text-foreground">Modo Escuro</div>
                            <div className="text-xs text-secondary">Slate profundo com alto conforto noturno</div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setTheme('light')}
                        className={cn(
                            'p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer',
                            theme === 'light'
                                ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                                : 'border-border bg-elevated hover:bg-surface-hover'
                        )}
                    >
                        <div className="p-2.5 rounded-xl bg-white text-blue-600 border border-slate-200 shrink-0">
                            <Sun size={20} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm font-bold text-foreground">Modo Claro</div>
                            <div className="text-xs text-secondary">Fundo claro corporativo para escritório</div>
                        </div>
                    </button>
                </div>
            </section>

            {/* Status da Arquitetura Web / Firebase */}
            <section className="card-panel overflow-hidden">
                <div className="p-5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-primary/5">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-primary/15 rounded-xl text-primary">
                            <Cloud size={20} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-foreground">Modo Web — Armazenamento Local</h2>
                            <p className="text-xs text-secondary">
                                Pronto para conectar Firebase Auth + Cloud Firestore
                            </p>
                        </div>
                    </div>
                    <span className="badge-pill bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 uppercase">
                        Web Ready
                    </span>
                </div>
                <div className="p-5 text-sm text-secondary leading-relaxed">
                    Os dados desta sessão estão sendo persistidos localmente no navegador (<code className="font-mono text-primary">localStorage</code>) pela camada modular em <code className="font-mono text-primary">src/services/</code>. Consulte <code className="font-mono text-primary">docs/DATABASE_FIREBASE.md</code> para conectar ao Firebase.
                </div>
            </section>

            {/* Heurísticas do Robô */}
            <section className="card-panel p-6">
                <RobotHeuristicsSettings />
            </section>

            {/* Backup e Restauração */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="card-panel p-6 space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
                            <Save size={20} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-foreground">Exportar Backup JSON</h3>
                            <p className="text-xs text-secondary">Baixa todos os dados atuais em um arquivo único</p>
                        </div>
                    </div>
                    <button
                        onClick={handleBackup}
                        disabled={status === 'working'}
                        className="btn-secondary w-full py-2.5"
                    >
                        {status === 'working' ? <RefreshCw className="animate-spin" size={16} /> : <Save size={16} />}
                        Baixar Backup (.json)
                    </button>
                </div>

                <div className="card-panel p-6 space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-rose-500/10 rounded-xl text-rose-500">
                            <Upload size={20} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-foreground">Restaurar Backup JSON</h3>
                            <p className="text-xs text-secondary">Substitui os dados atuais pelos do arquivo importado</p>
                        </div>
                    </div>
                    <button
                        onClick={handleRestore}
                        disabled={status === 'working'}
                        className="btn-secondary w-full py-2.5 hover:border-rose-500/40"
                    >
                        {status === 'working' ? <RefreshCw className="animate-spin" size={16} /> : <Upload size={16} />}
                        Importar Arquivo (.json)
                    </button>
                </div>
            </div>

            {/* Status Feedback */}
            {status !== 'idle' && (
                <div
                    className={cn(
                        'p-5 rounded-xl border flex items-start gap-3.5',
                        status === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500'
                            : status === 'error'
                            ? 'bg-rose-500/10 border-rose-500/25 text-rose-500'
                            : 'bg-blue-500/10 border-blue-500/25 text-blue-500'
                    )}
                >
                    <div className="mt-0.5">
                        {status === 'success' ? (
                            <ShieldCheck size={20} />
                        ) : status === 'error' ? (
                            <AlertTriangle size={20} />
                        ) : (
                            <RefreshCw className="animate-spin" size={20} />
                        )}
                    </div>
                    <div>
                        <h4 className="font-bold text-foreground text-sm">
                            {status === 'success'
                                ? 'Operação Concluída'
                                : status === 'error'
                                ? 'Erro na Operação'
                                : 'Processando...'}
                        </h4>
                        <p className="text-xs whitespace-pre-wrap leading-relaxed mt-0.5">{message}</p>
                    </div>
                </div>
            )}
        </div>
    );
};
