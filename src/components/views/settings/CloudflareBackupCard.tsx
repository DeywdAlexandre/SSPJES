import React, { useCallback, useEffect, useState } from 'react';
import { saveAs } from 'file-saver';
import {
    AlertTriangle,
    CalendarClock,
    Cloud,
    Download,
    HardDrive,
    Lock,
    RefreshCw,
    RotateCcw,
    ShieldCheck,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
    CLOUDFLARE_BACKUP_URL,
    CloudBackupListItem,
    CloudBackupManifest,
    cloudBackupService,
} from '../../../services/cloudBackupService';
import {
    BackupRestoreMode,
    importFirestoreSnapshot,
} from '../../../services';
import { BackupRestoreModeModal } from './BackupRestoreModeModal';

interface CloudflareBackupCardProps {
    onRestoreComplete: () => void;
}

function formatBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso?: string): string {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('pt-BR');
    } catch {
        return iso;
    }
}

export const CloudflareBackupCard: React.FC<CloudflareBackupCardProps> = ({
    onRestoreComplete,
}) => {
    const [loading, setLoading] = useState(false);
    const [runningNow, setRunningNow] = useState(false);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [restoreTarget, setRestoreTarget] = useState<CloudBackupListItem | null>(null);
    const [restoring, setRestoring] = useState(false);
    const [manifest, setManifest] = useState<CloudBackupManifest | null>(null);
    const [backups, setBackups] = useState<CloudBackupListItem[]>([]);
    const [feedback, setFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    const configured = cloudBackupService.isConfigured();

    const loadList = useCallback(async () => {
        if (!configured) return;
        setLoading(true);
        try {
            const data = await cloudBackupService.listBackups();
            setManifest(data.manifest);
            setBackups(data.backups);
        } catch (err: any) {
            setFeedback({
                type: 'error',
                text: `Não foi possível listar os backups na Cloudflare: ${err?.message || err}`,
            });
        } finally {
            setLoading(false);
        }
    }, [configured]);

    useEffect(() => {
        loadList();
    }, [loadList]);

    const handleRunNow = async () => {
        setRunningNow(true);
        setFeedback(null);
        try {
            const res = await cloudBackupService.triggerBackupNow();
            await loadList();
            setFeedback({
                type: 'success',
                text: `Backup salvo no Cloudflare R2 com sucesso! (${res.totalDocuments} documentos • ${formatBytes(res.compressedBytes)} compactado).`,
            });
        } catch (err: any) {
            setFeedback({
                type: 'error',
                text: `Falha ao gerar backup na Cloudflare: ${err?.message || err}`,
            });
        } finally {
            setRunningNow(false);
        }
    };

    const handleDownload = async (item: CloudBackupListItem) => {
        setBusyKey(item.key);
        setFeedback(null);
        try {
            const jsonText = await cloudBackupService.downloadBackupJson(item.key);
            const fileName =
                item.key.split('/').pop()?.replace(/\.gz$/, '') ||
                `backup_9cipm_${item.dateLabel}.json`;
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            saveAs(blob, fileName);
            setFeedback({
                type: 'success',
                text: `Backup ${fileName} baixado com sucesso.`,
            });
        } catch (err: any) {
            setFeedback({
                type: 'error',
                text: `Erro ao baixar backup: ${err?.message || err}`,
            });
        } finally {
            setBusyKey(null);
        }
    };

    const handleRestoreFromCloud = async (mode: BackupRestoreMode) => {
        if (!restoreTarget) return;
        const target = restoreTarget;
        setRestoring(true);
        setBusyKey(target.key);
        setFeedback(null);
        try {
            const jsonText = await cloudBackupService.downloadBackupJson(target.key);
            const result = await importFirestoreSnapshot(jsonText, mode);
            setRestoreTarget(null);
            setFeedback({
                type: 'success',
                text:
                    mode === 'replace'
                        ? `Restauração limpa concluída ("${target.dateLabel}"): ${result.restoredCount} registros aplicados e ${result.prunedCount} posteriores removidos. Recarregando...`
                        : `Restauração aditiva concluída ("${target.dateLabel}"): ${result.restoredCount} registros aplicados sem apagar dados posteriores. Recarregando...`,
            });
            onRestoreComplete();
        } catch (err: any) {
            setFeedback({
                type: 'error',
                text: `Falha na restauração pela Cloudflare: ${err?.message || err}`,
            });
        } finally {
            setRestoring(false);
            setBusyKey(null);
        }
    };

    return (
        <section className="card-panel overflow-hidden border border-orange-500/25">
            <div className="p-5 border-b border-border bg-orange-500/[0.06] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-orange-500/15 text-orange-400 border border-orange-500/30 shrink-0">
                        <Cloud size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-foreground">
                                Backup Automático na Cloudflare R2
                            </h2>
                            <span className="badge-pill bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px]">
                                <Lock size={11} />
                                Master Principal
                            </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                                <CalendarClock size={12} />
                                Rotina diária às 03:00 (Recife)
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                                <HardDrive size={12} />
                                Retenção: 30 diários + 12 mensais
                            </span>
                        </p>
                    </div>
                </div>

                {configured && (
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={loadList}
                            disabled={loading || runningNow}
                            className="btn-secondary text-xs py-2 px-3"
                        >
                            <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
                            Atualizar
                        </button>
                        <button
                            type="button"
                            onClick={handleRunNow}
                            disabled={runningNow}
                            className="btn-primary text-xs py-2 px-3.5 bg-orange-600 hover:bg-orange-500 text-white"
                        >
                            <Cloud size={14} className={cn(runningNow && 'animate-pulse')} />
                            {runningNow ? 'Salvando no R2...' : 'Fazer Backup Agora'}
                        </button>
                    </div>
                )}
            </div>

            <div className="p-5 space-y-4">
                {!configured ? (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 space-y-1.5">
                        <div className="font-bold">
                            Worker `backup-9cipm` pronto em `cloudflare-backup-worker/`, aguardando publicação na sua conta Cloudflare.
                        </div>
                        <p className="text-amber-200/80">
                            Assim que o bucket R2 (`backups-9cipm`) e o Worker forem publicados e a URL for definida em{' '}
                            <code className="font-mono">VITE_CLOUDFLARE_BACKUP_URL</code>, a lista de snapshots diários e mensais aparecerá aqui.
                        </p>
                    </div>
                ) : (
                    <>
                        {manifest?.lastBackup && (
                            <div className="p-3.5 rounded-xl bg-elevated/70 border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div className="space-y-0.5">
                                    <div className="text-secondary text-[11px] uppercase font-bold">
                                        Último Backup Registrado
                                    </div>
                                    <div className="font-semibold text-foreground">
                                        {formatDateTime(manifest.lastBackup.createdAt)} •{' '}
                                        {manifest.lastBackup.totalDocuments} registros
                                    </div>
                                </div>
                                <div className="text-right text-[11px] text-secondary">
                                    <div>
                                        Compactado:{' '}
                                        <strong className="text-emerald-400">
                                            {formatBytes(manifest.lastBackup.compressedBytes)}
                                        </strong>
                                    </div>
                                    <div>
                                        Origem: {manifest.lastBackup.trigger === 'cron' ? 'Automático (03h)' : 'Manual'}
                                    </div>
                                </div>
                            </div>
                        )}

                        {loading && backups.length === 0 ? (
                            <div className="py-8 text-center text-xs text-secondary">
                                Consultando snapshots no bucket R2...
                            </div>
                        ) : backups.length === 0 ? (
                            <div className="py-8 text-center text-xs text-secondary border border-dashed border-border rounded-xl">
                                Nenhum snapshot salvo no R2 ainda. Clique em <strong>Fazer Backup Agora</strong> para testar o primeiro envio.
                            </div>
                        ) : (
                            <div className="divide-y divide-border/60 rounded-xl border border-border overflow-hidden">
                                {backups.map((item) => {
                                    const isBusy = busyKey === item.key;
                                    return (
                                        <div
                                            key={item.key}
                                            className="px-4 py-3 bg-surface hover:bg-surface-hover transition-colors flex flex-wrap items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={cn(
                                                            'badge-pill border text-[10px] font-bold uppercase',
                                                            item.kind === 'monthly'
                                                                ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                                                                : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                                                        )}
                                                    >
                                                        {item.kind === 'monthly' ? 'Mensal' : 'Diário'}
                                                    </span>
                                                    <span className="text-xs font-bold text-foreground font-mono">
                                                        {item.dateLabel}
                                                    </span>
                                                    {item.totalDocuments !== undefined && (
                                                        <span className="text-[11px] text-secondary">
                                                            • {item.totalDocuments} docs
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-secondary">
                                                    {formatDateTime(item.uploadedAt)} •{' '}
                                                    {formatBytes(item.sizeBytes)} (.json.gz)
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    disabled={Boolean(busyKey)}
                                                    onClick={() => handleDownload(item)}
                                                    className="btn-secondary text-[11px] py-1.5 px-2.5"
                                                >
                                                    <Download size={13} />
                                                    {isBusy ? 'Baixando...' : 'Baixar (.json)'}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={Boolean(busyKey)}
                                                    onClick={() => setRestoreTarget(item)}
                                                    className="btn-secondary text-[11px] py-1.5 px-2.5 text-rose-400 hover:border-rose-500/40"
                                                >
                                                    <RotateCcw size={13} />
                                                    Restaurar
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div className="text-[11px] text-secondary">
                            Endpoint configurado:{' '}
                            <code className="font-mono text-primary">{CLOUDFLARE_BACKUP_URL}</code>
                        </div>
                    </>
                )}

                {feedback && (
                    <div
                        className={cn(
                            'p-3.5 rounded-xl border flex items-start gap-2.5 text-xs',
                            feedback.type === 'success'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                        )}
                    >
                        {feedback.type === 'success' ? (
                            <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                        ) : (
                            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                )}
            </div>

            <BackupRestoreModeModal
                isOpen={Boolean(restoreTarget)}
                sourceLabel={
                    restoreTarget
                        ? `${restoreTarget.kind === 'monthly' ? 'MENSAL' : 'DIÁRIO'} ${restoreTarget.dateLabel} (${restoreTarget.key})`
                        : ''
                }
                busy={restoring}
                onClose={() => !restoring && setRestoreTarget(null)}
                onConfirm={handleRestoreFromCloud}
            />
        </section>
    );
};
