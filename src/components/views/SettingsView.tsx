import React, { useMemo, useState } from 'react';
import {
    Save,
    Upload,
    ShieldCheck,
    AlertTriangle,
    RefreshCw,
    Cloud,
    Sun,
    Moon,
    Settings,
    DatabaseBackup,
} from 'lucide-react';
import {
    backupDatabase,
    pickBackupJsonFile,
    restoreDatabaseFromJson,
    SelectedBackupFile,
} from '../../utils/backupService';
import { RobotHeuristicsSettings } from '../RobotHeuristicsSettings';
import { CloudflareBackupCard } from './settings/CloudflareBackupCard';
import { BackupRestoreModeModal } from './settings/BackupRestoreModeModal';
import { GradeDisplaySettingsCard } from './settings/GradeDisplaySettingsCard';
import { OfficeConflictSettingsCard } from './settings/OfficeConflictSettingsCard';
import type { BackupRestoreMode } from '../../services';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { cn } from '../../lib/utils';
import { firebaseProjectId, isFirebaseConfigured, isPrimaryMasterEmail } from '../../lib/firebase';
import { getLocalStorageSummary, migrateLocalStorageToFirestore } from '../../services';
import { confirmDialog } from '../../lib/feedback';

interface SettingsViewProps {
    onRestoreComplete: () => void;
}

export const SettingsView = ({ onRestoreComplete }: SettingsViewProps) => {
    const { theme, setTheme } = useTheme();
    const { user, roles, canEditTab } = useAuth();
    const canEdit = canEditTab('settings');
    const isPrimaryMaster = isFirebaseConfigured && isPrimaryMasterEmail(user?.email);
    const [status, setStatus] = useState<'idle' | 'working' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');
    const [migratingLocal, setMigratingLocal] = useState(false);
    const [pendingFile, setPendingFile] = useState<SelectedBackupFile | null>(null);
    const [restoringFile, setRestoringFile] = useState(false);

    const localSummary = useMemo(() => getLocalStorageSummary(), [status]);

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
        try {
            const picked = await pickBackupJsonFile();
            if (!picked) return;
            setPendingFile(picked);
        } catch (error: any) {
            setStatus('error');
            setMessage(`Arquivo inválido: ${error.message}`);
        }
    };

    const handleConfirmRestoreFile = async (mode: BackupRestoreMode) => {
        if (!pendingFile) return;
        setRestoringFile(true);
        setStatus('working');
        setMessage(
            mode === 'replace'
                ? 'Executando restauração limpa a partir do arquivo JSON...'
                : 'Executando restauração aditiva a partir do arquivo JSON...'
        );
        try {
            const result = await restoreDatabaseFromJson(pendingFile.jsonText, mode);
            setPendingFile(null);
            setStatus('success');
            setMessage(
                isFirebaseConfigured
                    ? mode === 'replace'
                        ? `Restauração limpa concluída! ${result.restoredCount} registros aplicados e ${result.prunedCount} posteriores removidos. Recarregando os dados...`
                        : `Restauração aditiva concluída! ${result.restoredCount} registros aplicados preservando dados posteriores. Recarregando os dados...`
                    : 'Restauração concluída com sucesso! Recarregando os dados...'
            );
            onRestoreComplete();
        } catch (error: any) {
            setStatus('error');
            setMessage(`Falha na restauração: ${error.message}`);
        } finally {
            setRestoringFile(false);
        }
    };

    const handleMigrateLocalToCloud = async () => {
        if (localSummary.totalRecords === 0) {
            setStatus('error');
            setMessage('Nenhum dado local encontrado no navegador para enviar.');
            return;
        }

        const confirmed = await confirmDialog({
            title: 'Migrar Dados Locais para a Nuvem',
            message: `Deseja enviar ${localSummary.totalRecords} registro(s) salvos localmente neste navegador para o Cloud Firestore (${firebaseProjectId})?`,
            confirmLabel: 'Enviar Dados',
            variant: 'warning',
        });
        if (!confirmed) {
            return;
        }

        setMigratingLocal(true);
        setStatus('working');
        setMessage('Enviando dados locais do navegador para o Cloud Firestore...');
        try {
            const { migratedCount } = await migrateLocalStorageToFirestore();
            setStatus('success');
            setMessage(
                `Migração concluída com sucesso!\n${migratedCount} registro(s) sincronizados com o projeto ${firebaseProjectId}.`
            );
            onRestoreComplete();
        } catch (error: any) {
            setStatus('error');
            setMessage(`Falha na migração para o Firebase: ${error.message}`);
        } finally {
            setMigratingLocal(false);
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

            {/* Grade PJES — Agrupamento e Cores */}
            <GradeDisplaySettingsCard canSyncCloud={canEdit} />

            {/* Autorização de Choque com Expediente */}
            <OfficeConflictSettingsCard canSyncCloud={canEdit} />

            {/* Status da Arquitetura Web / Firebase */}
            <section className="card-panel overflow-hidden">
                <div className="p-5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-primary/5">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-primary/15 rounded-xl text-primary">
                            <Cloud size={20} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-foreground">
                                {isFirebaseConfigured
                                    ? `Conectado ao Firebase — Projeto ${firebaseProjectId}`
                                    : 'Modo Web — Armazenamento Local'}
                            </h2>
                            <p className="text-xs text-secondary">
                                {isFirebaseConfigured
                                    ? 'Firebase Authentication + Cloud Firestore ativos em southamerica-east1 (9ª CIPM)'
                                    : 'Pronto para conectar Firebase Auth + Cloud Firestore'}
                            </p>
                        </div>
                    </div>
                    <span
                        className={cn(
                            'badge-pill uppercase border',
                            isFirebaseConfigured
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                                : 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                        )}
                    >
                        {isFirebaseConfigured ? 'Cloud Ativo' : 'Modo Local'}
                    </span>
                </div>
                <div className="p-5 text-sm text-secondary leading-relaxed space-y-4">
                    {isFirebaseConfigured ? (
                        <p>
                            Todos os módulos (Efetivo, Escalas PJES, Diárias, P1/BI e Frota SS-TRANS) estão
                            sincronizados com o banco em nuvem <code className="font-mono text-primary">{firebaseProjectId}</code>.
                        </p>
                    ) : (
                        <p>
                            Os dados desta sessão estão sendo persistidos localmente no navegador (<code className="font-mono text-primary">localStorage</code>) pela camada modular em <code className="font-mono text-primary">src/services/</code>. Consulte <code className="font-mono text-primary">docs/DATABASE_FIREBASE.md</code> para conectar ao Firebase.
                        </p>
                    )}

                    {isFirebaseConfigured && roles.is_master && (
                        <div className="p-4 rounded-xl bg-elevated border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                                    <DatabaseBackup size={17} className="text-primary" />
                                    <span>Enviar Dados Locais do Navegador para o Firebase</span>
                                </div>
                                <p className="text-xs text-secondary">
                                    {localSummary.totalRecords > 0 ? (
                                        <>
                                            Detectados <strong>{localSummary.totalRecords}</strong> registro(s) locais:{' '}
                                            {localSummary.personnelCount} policial(is), {localSummary.schedulesCount} plantão(ões) PJES,{' '}
                                            {localSummary.diariasCount} diária(s), {localSummary.rostersCount} escala(s) ordinária(s),{' '}
                                            {localSummary.boletinsCount} BI(s) e {localSummary.vehiclesCount} viatura(s).
                                        </>
                                    ) : (
                                        'Nenhum dado operacional pendente encontrado no armazenamento local deste navegador.'
                                    )}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleMigrateLocalToCloud}
                                disabled={migratingLocal || localSummary.totalRecords === 0}
                                className="btn-primary shrink-0 px-4 py-2 text-xs disabled:opacity-50"
                            >
                                {migratingLocal ? (
                                    <RefreshCw size={15} className="animate-spin" />
                                ) : (
                                    <Cloud size={15} />
                                )}
                                {migratingLocal ? 'Enviando...' : 'Migrar para Nuvem'}
                            </button>
                        </div>
                    )}
                </div>
            </section>

            {/* Heurísticas do Robô */}
            <section className="card-panel p-6">
                <RobotHeuristicsSettings />
            </section>

            {/* Backup Automático na Cloudflare R2 (Exclusivo Master Principal) */}
            {isPrimaryMaster && <CloudflareBackupCard onRestoreComplete={onRestoreComplete} />}

            {/* Backup e Restauração */}
            {canEdit && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="card-panel p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
                                <Save size={20} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-foreground">Exportar Backup JSON</h3>
                                <p className="text-xs text-secondary">
                                    {isFirebaseConfigured
                                        ? 'Baixa cópia completa das coleções do Cloud Firestore'
                                        : 'Baixa todos os dados atuais em um arquivo único'}
                                </p>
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
                                <p className="text-xs text-secondary">
                                    {isFirebaseConfigured
                                        ? 'Importa um backup JSON diretamente para o Cloud Firestore'
                                        : 'Substitui os dados atuais pelos do arquivo importado'}
                                </p>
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
            )}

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
                    {status === 'success' ? (
                        <ShieldCheck size={22} className="shrink-0" />
                    ) : status === 'error' ? (
                        <AlertTriangle size={22} className="shrink-0" />
                    ) : (
                        <RefreshCw size={22} className="animate-spin shrink-0" />
                    )}
                    <div className="whitespace-pre-line text-sm font-medium">{message}</div>
                </div>
            )}

            <BackupRestoreModeModal
                isOpen={Boolean(pendingFile)}
                sourceLabel={pendingFile?.fileName || ''}
                busy={restoringFile}
                onClose={() => !restoringFile && setPendingFile(null)}
                onConfirm={handleConfirmRestoreFile}
            />
        </div>
    );
};
