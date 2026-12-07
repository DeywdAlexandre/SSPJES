import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ArrowLeftRight,
    Check,
    CheckCheck,
    CheckCircle2,
    Clock,
    Copy,
    Edit2,
    Lock,
    MessageCircle,
    Play,
    RefreshCw,
    Search,
    Unlock,
    Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hashMatricula } from '../../lib/permutaCrypto';
import { cn } from '../../lib/utils';
import { permutaService, volunteerService } from '../../services';
import {
    PermutaCampaign,
    PermutaCampaignVolunteer,
    PermutaSubmission,
    Person,
    ScheduleBlock,
    ScheduleBlockReason,
    ScheduleBlockSource,
    ScheduleMap,
    getRankWeight,
} from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { PermutaEditModal } from './pjes/PermutaEditModal';

interface ScheduleBlockMethods {
    blocks: Record<string, ScheduleBlock>;
    setBlock: (
        personnelId: string,
        day: number,
        reason?: ScheduleBlockReason,
        note?: string | null,
        source?: ScheduleBlockSource
    ) => Promise<void>;
    removeBlock: (personnelId: string, day: number) => Promise<void>;
}

interface PjesPermutasViewProps {
    personnel: Person[];
    currentMonth: string;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    schedules: ScheduleMap;
    diariaSchedules: {
        diarias: Record<string, string>;
        handleUpdateDiaria: (personnelId: any, day: number, typeId: string | null) => Promise<void>;
    };
    handleUpdateSchedule: (personnelId: string, day: number, value: string) => Promise<void>;
    scheduleBlockMethods?: ScheduleBlockMethods;
}

type FilterMode = 'ALL' | 'PENDING_APPLY' | 'RESPONDED' | 'WAITING' | 'APPLIED';

const sameDaysArray = (a?: number[] | null, b?: number[] | null): boolean => {
    const arrA = a || [];
    const arrB = b || [];
    if (arrA.length !== arrB.length) return false;
    return arrA.every((val, idx) => val === arrB[idx]);
};

export const PjesPermutasView = ({
    personnel,
    currentMonth,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    schedules,
    diariaSchedules,
    handleUpdateSchedule,
    scheduleBlockMethods,
}: PjesPermutasViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-permutas');

    const [campaign, setCampaign] = useState<PermutaCampaign | null>(null);
    const [submissions, setSubmissions] = useState<PermutaSubmission[]>([]);
    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(false);
    const [copied, setCopied] = useState(false);
    const [search, setSearch] = useState('');
    const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
    const [editingVol, setEditingVol] = useState<PermutaCampaignVolunteer | null>(null);

    const loadCampaignAndSubmissions = useCallback(async () => {
        setLoading(true);
        try {
            const found = await permutaService.getCampaignByMonth(currentMonth);
            setCampaign(found);
            if (found) {
                const subs = await permutaService.getSubmissionsByCampaign(found.id);
                setSubmissions(subs);
            } else {
                setSubmissions([]);
            }
        } catch (err: any) {
            console.error('Erro ao carregar coleta de permutas:', err);
        } finally {
            setLoading(false);
        }
    }, [currentMonth]);

    useEffect(() => {
        loadCampaignAndSubmissions();
    }, [loadCampaignAndSubmissions]);

    const buildVolunteerSnapshots = useCallback(async (): Promise<PermutaCampaignVolunteer[]> => {
        const monthlyVols = await volunteerService.getByMonth(currentMonth);
        const volIdSet = new Set(
            monthlyVols
                .filter((v) => v.is_volunteer || v.is_diaria_volunteer)
                .map((v) => String(v.personnel))
        );

        const activePersonnel = personnel.filter((p) => volIdSet.has(p.id));
        const list = await Promise.all(
            activePersonnel.map(async (p) => {
                const hashes = await hashMatricula(p.id_number);
                const ordinaryDays = [...(ordinaryOperationalDays[p.id] || [])]
                    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
                    .sort((a, b) => a - b);
                const officeDays = Object.keys(ordinaryOfficeServices[p.id] || {})
                    .map(Number)
                    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
                    .sort((a, b) => a - b);

                return {
                    personnel_id: p.id,
                    rank: p.rank,
                    war_name: p.war_name,
                    id_hash_full: hashes.fullHash,
                    id_hash_last4: hashes.last4Hash,
                    ordinary_days: ordinaryDays,
                    office_days: officeDays,
                };
            })
        );

        return list.sort((a, b) => {
            const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
            if (wDiff !== 0) return wDiff;
            return a.war_name.localeCompare(b.war_name, 'pt-BR');
        });
    }, [currentMonth, personnel, ordinaryOperationalDays, ordinaryOfficeServices]);

    const handleOpenOrSyncCampaign = async () => {
        if (!canEdit) return;
        setBusyAction(true);
        try {
            const volunteers = await buildVolunteerSnapshots();
            if (volunteers.length === 0) {
                alert('Nenhum voluntário PJES ou Diária habilitado neste mês. Habilite o efetivo em "Voluntários & Cotas" primeiro.');
                return;
            }
            const saved = await permutaService.openOrRefreshCampaign(
                currentMonth,
                volunteers,
                campaign?.id
            );
            setCampaign(saved);
            const subs = await permutaService.getSubmissionsByCampaign(saved.id);
            setSubmissions(subs);
        } catch (err: any) {
            alert('Erro ao abrir/atualizar coleta: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const handleToggleStatus = async () => {
        if (!canEdit || !campaign) return;
        const nextStatus = campaign.status === 'OPEN' ? 'CLOSED' : 'OPEN';
        setBusyAction(true);
        try {
            await permutaService.setCampaignStatus(campaign.id, nextStatus);
            setCampaign({ ...campaign, status: nextStatus });
        } catch (err: any) {
            alert('Erro ao alterar status da coleta: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const shareUrl = useMemo(() => {
        if (!campaign || typeof window === 'undefined') return '';
        return `${window.location.origin}/permutas/${campaign.id}`;
    }, [campaign]);

    const handleCopyLink = async () => {
        if (!shareUrl) return;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            prompt('Copie o link abaixo:', shareUrl);
        }
    };

    const handleShareWhatsApp = () => {
        if (!shareUrl || !campaign) return;
        const [year, month] = campaign.month_iso.split('-').map(Number);
        const monthName = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
            month: 'long',
            year: 'numeric',
        });
        const text = `9ª CIPM · Coleta de Permutas (${monthName})\n\nVoluntários ao PJES/Diárias, acessem o link abaixo para informar os dias em que estarão de permuta no mês:\n${shareUrl}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const submissionMap = useMemo(() => {
        const map = new Map<string, PermutaSubmission>();
        for (const s of submissions) {
            map.set(s.personnel_id, s);
        }
        return map;
    }, [submissions]);

    const rows = useMemo(() => {
        if (!campaign) return [];
        const q = search.trim().toLowerCase();
        return [...campaign.volunteers]
            .sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return a.war_name.localeCompare(b.war_name, 'pt-BR');
            })
            .map((vol) => {
                const sub = submissionMap.get(vol.personnel_id) || null;
                const isApplied =
                    Boolean(sub?.applied_at) &&
                    sameDaysArray(sub?.permuta_days, sub?.applied_days);
                const needsApply = Boolean(sub) && !isApplied;
                return { vol, sub, isApplied, needsApply };
            })
            .filter(({ vol, sub, isApplied, needsApply }) => {
                if (q && !`${vol.rank} ${vol.war_name}`.toLowerCase().includes(q)) {
                    return false;
                }
                if (filterMode === 'PENDING_APPLY') return needsApply;
                if (filterMode === 'RESPONDED') return Boolean(sub);
                if (filterMode === 'WAITING') return !sub;
                if (filterMode === 'APPLIED') return isApplied;
                return true;
            });
    }, [campaign, submissionMap, search, filterMode]);

    const stats = useMemo(() => {
        const totalVols = campaign?.volunteers.length || 0;
        let responded = 0;
        let pendingApply = 0;
        let totalX = 0;

        for (const vol of campaign?.volunteers || []) {
            const sub = submissionMap.get(vol.personnel_id);
            if (sub) {
                responded++;
                totalX += sub.permuta_days.length;
                const applied =
                    Boolean(sub.applied_at) &&
                    sameDaysArray(sub.permuta_days, sub.applied_days);
                if (!applied) pendingApply++;
            }
        }

        return {
            totalVols,
            responded,
            waiting: Math.max(0, totalVols - responded),
            pendingApply,
            totalX,
        };
    }, [campaign, submissionMap]);

    const applySubmissionToGrade = async (sub: PermutaSubmission) => {
        if (!campaign || !scheduleBlockMethods) return;
        const [year, month] = currentMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        const targetSet = new Set(sub.permuta_days);
        const source: ScheduleBlockSource = sub.updated_by_admin ? 'ADMIN' : 'PM_SELF';
        const note = sub.updated_by_admin
            ? 'Permuta ajustada pelo gestor'
            : 'Permuta declarada pelo policial';

        const tasks: Promise<void>[] = [];

        for (let day = 1; day <= daysInMonth; day++) {
            const key = `${sub.personnel_id}-${day}`;
            const existingBlock = scheduleBlockMethods.blocks[key];

            if (targetSet.has(day)) {
                if (schedules[key]) {
                    tasks.push(handleUpdateSchedule(sub.personnel_id, day, ''));
                }
                if (diariaSchedules.diarias[key]) {
                    tasks.push(diariaSchedules.handleUpdateDiaria(sub.personnel_id, day, null));
                }
                tasks.push(
                    scheduleBlockMethods.setBlock(
                        sub.personnel_id,
                        day,
                        'PERMUTA_ENTRA',
                        note,
                        source
                    )
                );
            } else if (existingBlock && existingBlock.reason === 'PERMUTA_ENTRA') {
                // Remove apenas antigos bloqueios de permuta desmarcados, preservando BLOQUEIO_MANUAL da Grade
                tasks.push(scheduleBlockMethods.removeBlock(sub.personnel_id, day));
            }
        }

        await Promise.all(tasks);
        const marked = await permutaService.markSubmissionApplied(campaign.id, sub);
        setSubmissions((prev) =>
            prev.map((item) => (item.personnel_id === marked.personnel_id ? marked : item))
        );
    };

    const handleApplySingle = async (sub: PermutaSubmission) => {
        if (!canEdit) return;
        setBusyAction(true);
        try {
            await applySubmissionToGrade(sub);
        } catch (err: any) {
            alert('Erro ao aplicar permutas na Grade: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const handleApplyAllPending = async () => {
        if (!canEdit || !campaign) return;
        const pendingSubs = (campaign.volunteers || [])
            .map((v) => submissionMap.get(v.personnel_id))
            .filter((s): s is PermutaSubmission => {
                if (!s) return false;
                return !(
                    Boolean(s.applied_at) &&
                    sameDaysArray(s.permuta_days, s.applied_days)
                );
            });

        if (pendingSubs.length === 0) return;

        setBusyAction(true);
        try {
            for (const sub of pendingSubs) {
                await applySubmissionToGrade(sub);
            }
        } catch (err: any) {
            alert('Erro ao aplicar lote na Grade: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const handleSaveEditModal = async (days: number[], noPermutas: boolean) => {
        if (!campaign || !editingVol) return;
        const saved = await permutaService.saveByAdmin(campaign.id, {
            personnel_id: editingVol.personnel_id,
            rank: editingVol.rank,
            war_name: editingVol.war_name,
            permuta_days: days,
            no_permutas: noPermutas,
        });
        setSubmissions((prev) => {
            const exists = prev.some((s) => s.personnel_id === saved.personnel_id);
            return exists
                ? prev.map((s) => (s.personnel_id === saved.personnel_id ? saved : s))
                : [...prev, saved];
        });
    };

    return (
        <div className="space-y-6 pb-10 animate-fade-in">
            <PageHeader
                icon={<ArrowLeftRight size={22} />}
                title="Coleta de Permutas"
                badge={currentMonth}
                subtitle="Link externo para a tropa informar permutas do mês e sincronização dos X vermelhos na Grade."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={loadCampaignAndSubmissions}
                            disabled={loading || busyAction}
                            className="btn-secondary text-xs py-2 px-3"
                            title="Atualizar respostas"
                        >
                            <RefreshCw size={14} className={cn((loading || busyAction) && 'animate-spin')} />
                            Atualizar
                        </button>

                        {canEdit && !campaign && (
                            <button
                                type="button"
                                disabled={busyAction}
                                onClick={handleOpenOrSyncCampaign}
                                className="btn-primary text-xs py-2 px-4"
                            >
                                <Play size={15} />
                                Abrir Coleta do Mês
                            </button>
                        )}

                        {canEdit && campaign && (
                            <>
                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={handleOpenOrSyncCampaign}
                                    className="btn-secondary text-xs py-2 px-3"
                                    title="Atualizar lista de voluntários e dias ordinários mantendo o mesmo link"
                                >
                                    <RefreshCw size={14} />
                                    Sincronizar Lista/Escala
                                </button>
                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={handleToggleStatus}
                                    className={cn(
                                        'btn-secondary text-xs py-2 px-3',
                                        campaign.status === 'OPEN'
                                            ? 'text-amber-500 border-amber-500/30 hover:bg-amber-500/10'
                                            : 'text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/10'
                                    )}
                                >
                                    {campaign.status === 'OPEN' ? (
                                        <>
                                            <Lock size={14} />
                                            Encerrar Coleta
                                        </>
                                    ) : (
                                        <>
                                            <Unlock size={14} />
                                            Reabrir Coleta
                                        </>
                                    )}
                                </button>
                            </>
                        )}
                    </div>
                }
            />

            {!loading && !campaign ? (
                <div className="card-panel p-10 text-center space-y-4 max-w-xl mx-auto">
                    <div className="w-14 h-14 rounded-2xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center mx-auto">
                        <ArrowLeftRight size={26} />
                    </div>
                    <h2 className="text-lg font-bold text-foreground">
                        Nenhuma coleta aberta para {currentMonth}
                    </h2>
                    <p className="text-sm text-secondary leading-relaxed">
                        Abra a coleta para gerar um link seguro para os voluntários de PJES e Diárias deste mês. Os policiais poderão confirmar a matrícula e marcar apenas os dias de permuta (sem alterar os dias da Escala Ordinária).
                    </p>
                    {canEdit && (
                        <button
                            type="button"
                            disabled={busyAction}
                            onClick={handleOpenOrSyncCampaign}
                            className="btn-primary px-6 py-2.5 mx-auto"
                        >
                            <Play size={16} />
                            Abrir Coleta de {currentMonth}
                        </button>
                    )}
                </div>
            ) : campaign && (
                <>
                    {/* Barra do Link Público */}
                    <div className="card-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <span
                                    className={cn(
                                        'badge-pill text-[10px] border',
                                        campaign.status === 'OPEN'
                                            ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                                            : 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                                    )}
                                >
                                    {campaign.status === 'OPEN' ? 'Coleta Aberta' : 'Coleta Encerrada'}
                                </span>
                                <span className="text-xs text-secondary">
                                    Token: <code className="font-mono text-foreground">{campaign.id}</code>
                                </span>
                            </div>
                            <div className="text-xs font-mono text-primary truncate" title={shareUrl}>
                                {shareUrl}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={handleCopyLink}
                                className="btn-secondary text-xs py-2 px-3"
                            >
                                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                                {copied ? 'Link Copiado!' : 'Copiar Link'}
                            </button>
                            <button
                                type="button"
                                onClick={handleShareWhatsApp}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                                <MessageCircle size={14} />
                                Enviar no WhatsApp
                            </button>
                            {canEdit && stats.pendingApply > 0 && (
                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={handleApplyAllPending}
                                    className="btn-primary text-xs py-2 px-4"
                                >
                                    <CheckCheck size={15} />
                                    Aplicar Todos na Grade ({stats.pendingApply})
                                </button>
                            )}
                        </div>
                    </div>

                    {/* KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <StatCard
                            icon={<Users size={20} />}
                            label="Voluntários no Mês"
                            value={stats.totalVols}
                            hint="PJES e Diárias incluídos no link"
                            tone="blue"
                        />
                        <StatCard
                            icon={<CheckCircle2 size={20} />}
                            label="Responderam"
                            value={stats.responded}
                            hint={`${stats.totalX} dia(s) X declarado(s)`}
                            tone="emerald"
                        />
                        <StatCard
                            icon={<Clock size={20} />}
                            label="Aguardando PM"
                            value={stats.waiting}
                            hint="Ainda não enviaram"
                            tone="amber"
                        />
                        <StatCard
                            icon={<ArrowLeftRight size={20} />}
                            label="Pendentes na Grade"
                            value={stats.pendingApply}
                            hint="Aguardando aplicar os X"
                            tone="rose"
                        />
                    </div>

                    {/* Filtros + Tabela */}
                    <div className="card-panel overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-border bg-elevated/60 flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[220px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={15} />
                                <input
                                    type="text"
                                    placeholder="Buscar policial..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="input-field w-full pl-9"
                                />
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-xs">
                                {(
                                    [
                                        ['ALL', 'Todos'],
                                        ['PENDING_APPLY', `Pendentes (${stats.pendingApply})`],
                                        ['RESPONDED', `Responderam (${stats.responded})`],
                                        ['WAITING', `Aguardando (${stats.waiting})`],
                                        ['APPLIED', 'Aplicados'],
                                    ] as Array<[FilterMode, string]>
                                ).map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setFilterMode(key)}
                                        className={cn(
                                            'px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer',
                                            filterMode === key
                                                ? 'bg-primary text-white border-primary'
                                                : 'bg-surface border-border text-secondary hover:text-foreground'
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="overflow-x-auto max-h-[60vh]">
                            <table className="w-full text-left text-sm border-collapse">
                                <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold sticky top-0 z-10 border-b border-border">
                                    <tr>
                                        <th className="px-5 py-3">Policial</th>
                                        <th className="px-5 py-3">Situação do Envio</th>
                                        <th className="px-5 py-3">Dias de Permuta (X)</th>
                                        <th className="px-5 py-3 text-center">Status na Grade</th>
                                        <th className="px-5 py-3 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/60">
                                    {rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-10 text-center text-secondary text-sm">
                                                Nenhum registro encontrado para o filtro atual.
                                            </td>
                                        </tr>
                                    ) : (
                                        rows.map(({ vol, sub, isApplied, needsApply }) => (
                                            <tr key={vol.personnel_id} className="hover:bg-surface-hover transition-colors">
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold text-primary uppercase">
                                                            {vol.rank}
                                                        </span>
                                                        <span className="font-bold text-foreground">
                                                            {vol.war_name}
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] text-secondary mt-0.5">
                                                        {vol.ordinary_days.length > 0
                                                            ? `Ordinária: dias ${vol.ordinary_days.join(', ')}`
                                                            : vol.office_days.length > 0
                                                                ? 'Regime: Expediente'
                                                                : 'Sem escala ordinária vinculada'}
                                                    </div>
                                                </td>

                                                <td className="px-5 py-3">
                                                    {!sub ? (
                                                        <span className="badge-pill bg-amber-500/15 text-amber-500 border border-amber-500/25">
                                                            Aguardando PM
                                                        </span>
                                                    ) : (
                                                        <div className="space-y-0.5">
                                                            <span className="badge-pill bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                                                                {sub.updated_by_admin ? 'Editado pelo Gestor' : 'Respondido pelo PM'}
                                                            </span>
                                                            <div className="text-[10px] text-secondary">
                                                                {new Date(sub.submitted_at).toLocaleString('pt-BR', {
                                                                    day: '2-digit',
                                                                    month: '2-digit',
                                                                    hour: '2-digit',
                                                                    minute: '2-digit',
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="px-5 py-3">
                                                    {!sub ? (
                                                        <span className="text-xs text-secondary italic">—</span>
                                                    ) : sub.no_permutas || sub.permuta_days.length === 0 ? (
                                                        <span className="text-xs text-emerald-500 font-semibold">
                                                            Sem permutas no mês
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1 max-w-xs">
                                                            {sub.permuta_days.map((d) => (
                                                                <span
                                                                    key={d}
                                                                    className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/25 font-mono text-[11px] font-bold"
                                                                >
                                                                    {String(d).padStart(2, '0')}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="px-5 py-3 text-center">
                                                    {!sub ? (
                                                        <span className="text-xs text-secondary">—</span>
                                                    ) : isApplied ? (
                                                        <span className="badge-pill bg-primary/15 text-primary border border-primary/25">
                                                            Aplicado
                                                        </span>
                                                    ) : (
                                                        <span className="badge-pill bg-rose-500/15 text-rose-500 border border-rose-500/25">
                                                            {sub.applied_at ? 'Alterado (Reaplicar)' : 'Pendente Aplicar'}
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="px-5 py-3 text-right">
                                                    {canEdit ? (
                                                        <div className="inline-flex items-center gap-2 justify-end">
                                                            <button
                                                                type="button"
                                                                disabled={busyAction}
                                                                onClick={() => setEditingVol(vol)}
                                                                className="btn-secondary text-xs py-1.5 px-2.5"
                                                                title="Editar dias de permuta"
                                                            >
                                                                <Edit2 size={13} />
                                                                Editar
                                                            </button>
                                                            {sub && needsApply && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busyAction}
                                                                    onClick={() => handleApplySingle(sub)}
                                                                    className="btn-primary text-xs py-1.5 px-3"
                                                                    title="Gravar X vermelhos na Grade PJES"
                                                                >
                                                                    Aplicar na Grade
                                                                </button>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="text-[11px] text-secondary italic">Somente leitura</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            <PermutaEditModal
                isOpen={Boolean(editingVol)}
                monthIso={currentMonth}
                volunteer={editingVol}
                initialDays={editingVol ? submissionMap.get(editingVol.personnel_id)?.permuta_days || [] : []}
                onClose={() => setEditingVol(null)}
                onSave={handleSaveEditModal}
            />
        </div>
    );
};
