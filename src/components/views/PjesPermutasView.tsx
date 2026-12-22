import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowLeftRight,
    CalendarCheck2,
    Check,
    CheckCheck,
    CheckCircle2,
    Clock,
    Copy,
    Edit2,
    Lock,
    MessageCircle,
    RefreshCw,
    Search,
    ShieldAlert,
    Unlock,
    Users,
    X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hashMatricula } from '../../lib/permutaCrypto';
import { cn } from '../../lib/utils';
import { confirmDialog, promptDialog, toast } from '../../lib/feedback';
import { evaluateMonthlyAptitude } from '../../logic/aptitudeLogic';
import { permutaService, volunteerService } from '../../services';
import {
    P1Absence,
    P1Vacation,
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
import { PermutaCampaignConfigBar } from './pjes/PermutaCampaignConfigBar';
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
    vacations: P1Vacation[];
    absences: P1Absence[];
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

type FilterMode =
    | 'ALL'
    | 'OPS_VOLUNTEERS'
    | 'OPS_PENDING'
    | 'PENDING_APPLY'
    | 'RESPONDED'
    | 'WAITING';

const sameDaysArray = (a?: number[] | null, b?: number[] | null): boolean => {
    const arrA = a || [];
    const arrB = b || [];
    if (arrA.length !== arrB.length) return false;
    return arrA.every((val, idx) => val === arrB[idx]);
};

const isOpsSubApplied = (sub: PermutaSubmission): boolean => {
    if (sub.ops_volunteer === null || sub.ops_volunteer === undefined) return false;
    if (!sub.ops_applied_at) return false;
    const expectedVol = Boolean(sub.ops_volunteer);
    const expectedQuota = expectedVol ? Math.max(1, Math.min(31, Number(sub.ops_quota) || 1)) : 0;
    return sub.ops_applied_volunteer === expectedVol && sub.ops_applied_quota === expectedQuota;
};

export const PjesPermutasView = ({
    personnel,
    vacations,
    absences,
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
    const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

    const [draftCollectOps, setDraftCollectOps] = useState(true);
    const [draftCollectPermutas, setDraftCollectPermutas] = useState(true);
    const [draftOpsMaxQuota, setDraftOpsMaxQuota] = useState(12);

    const personnelMap = useMemo(
        () => new Map(personnel.map((p) => [p.id, p])),
        [personnel]
    );

    const monthLabel = useMemo(() => {
        const [y, m] = currentMonth.split('-').map(Number);
        if (!y || !m) return currentMonth;
        return new Date(y, m - 1, 1).toLocaleString('pt-BR', {
            month: 'long',
            year: 'numeric',
        });
    }, [currentMonth]);

    const loadCampaignAndSubmissions = useCallback(async () => {
        setLoading(true);
        try {
            const found = await permutaService.getCampaignByMonth(currentMonth);
            setCampaign(found);
            if (found) {
                setDraftCollectOps(found.collect_ops);
                setDraftCollectPermutas(found.collect_permutas);
                setDraftOpsMaxQuota(found.ops_max_quota);
                const subs = await permutaService.getSubmissionsByCampaign(found.id);
                setSubmissions(subs);
            } else {
                setDraftCollectOps(true);
                setDraftCollectPermutas(true);
                setDraftOpsMaxQuota(12);
                setSubmissions([]);
            }
        } catch (err: any) {
            console.error('Erro ao carregar coleta OPS & Permutas:', err);
        } finally {
            setLoading(false);
        }
    }, [currentMonth]);

    useEffect(() => {
        setFeedbackBanner(null);
        loadCampaignAndSubmissions();
    }, [loadCampaignAndSubmissions]);

    const buildVolunteerSnapshots = useCallback(
        async (
            collectOpsFlag: boolean,
            existingSubs: PermutaSubmission[]
        ): Promise<PermutaCampaignVolunteer[]> => {
            let activePersonnel: Person[];

            if (collectOpsFlag) {
                activePersonnel = personnel.filter((p) => p.is_active !== false);
            } else {
                const monthlyVols = await volunteerService.getByMonth(currentMonth);
                const volIdSet = new Set(
                    monthlyVols
                        .filter((v) => v.is_volunteer || v.is_diaria_volunteer)
                        .map((v) => String(v.personnel))
                );
                for (const s of existingSubs) {
                    volIdSet.add(s.personnel_id);
                }
                activePersonnel = personnel.filter((p) => volIdSet.has(p.id));
            }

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
                        ordinary_days: p.is_external ? [] : ordinaryDays,
                        office_days: p.is_external ? [] : officeDays,
                        is_external: Boolean(p.is_external),
                        origin_ome: p.origin_ome || null,
                    };
                })
            );

            return list.sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return a.war_name.localeCompare(b.war_name, 'pt-BR');
            });
        },
        [currentMonth, personnel, ordinaryOperationalDays, ordinaryOfficeServices]
    );

    const handleOpenOrSyncCampaign = async () => {
        if (!canEdit) return;
        if (!draftCollectOps && !draftCollectPermutas) {
            toast.warning('Ative pelo menos uma opção: Voluntariado OPS ou Dias de Permuta.');
            return;
        }

        setBusyAction(true);
        try {
            const volunteers = await buildVolunteerSnapshots(draftCollectOps, submissions);
            if (volunteers.length === 0) {
                toast.warning(
                    draftCollectOps
                        ? 'Nenhum policial ativo encontrado no Pecúlio.'
                        : 'Nenhum voluntário PJES ou Diária habilitado neste mês. Habilite o efetivo em "Voluntários & Cotas" primeiro ou ative a coleta de OPS.'
                );
                return;
            }
            const saved = await permutaService.openOrRefreshCampaign(
                currentMonth,
                volunteers,
                campaign?.id,
                {
                    collect_ops: draftCollectOps,
                    collect_permutas: draftCollectPermutas,
                    ops_max_quota: draftOpsMaxQuota,
                }
            );
            setCampaign(saved);
            const subs = await permutaService.getSubmissionsByCampaign(saved.id);
            setSubmissions(subs);
            setFeedbackBanner(
                campaign
                    ? `Configuração e lista atualizadas (${saved.volunteers.length} policiais no link).`
                    : `Coleta aberta com ${saved.volunteers.length} policiais incluídos no link.`
            );
        } catch (err: any) {
            toast.error('Erro ao abrir/atualizar coleta: ' + (err?.message || err));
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
            toast.error('Erro ao alterar status da coleta: ' + (err?.message || err));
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
            await promptDialog({
                title: 'Copiar Link da Coleta',
                message: 'Não foi possível copiar automaticamente. Selecione e copie o link abaixo:',
                defaultValue: shareUrl,
                readOnly: true,
                confirmLabel: 'Fechar',
                cancelLabel: 'Fechar',
            });
        }
    };

    const handleShareWhatsApp = () => {
        if (!shareUrl || !campaign) return;
        let text: string;
        if (campaign.collect_ops && campaign.collect_permutas) {
            text = `9ª CIPM · Voluntariado OPS & Permutas (${monthLabel})\n\nPoliciais da 9ª CIPM, acessem o link abaixo para informar se são voluntários à OPS (Diárias), definir a quantidade de cotas e marcar eventuais permutas do mês:\n${shareUrl}`;
        } else if (campaign.collect_ops) {
            text = `9ª CIPM · Voluntariado OPS / Diárias (${monthLabel})\n\nPoliciais interessados em concorrer à OPS neste mês, acessem o link abaixo para informar seu voluntariado e quantidade de cotas:\n${shareUrl}`;
        } else {
            text = `9ª CIPM · Coleta de Permutas (${monthLabel})\n\nVoluntários ao PJES/Diárias, acessem o link abaixo para informar os dias em que estarão de permuta no mês:\n${shareUrl}`;
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const submissionMap = useMemo(() => {
        const map = new Map<string, PermutaSubmission>();
        for (const s of submissions) {
            map.set(s.personnel_id, s);
        }
        return map;
    }, [submissions]);

    const hasUnsavedConfig = Boolean(
        campaign &&
            (campaign.collect_ops !== draftCollectOps ||
                campaign.collect_permutas !== draftCollectPermutas ||
                campaign.ops_max_quota !== draftOpsMaxQuota)
    );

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
                const person = personnelMap.get(vol.personnel_id) || null;
                const aptitude = person
                    ? evaluateMonthlyAptitude(person, vacations, absences, currentMonth)
                    : null;

                const isPermutasApplied =
                    Boolean(sub?.applied_at) &&
                    sameDaysArray(sub?.permuta_days, sub?.applied_days);
                const needsPermutasApply =
                    Boolean(sub) &&
                    !isPermutasApplied &&
                    (campaign.collect_permutas || (sub?.permuta_days.length || 0) > 0);

                const hasOpsAnswer =
                    sub !== null &&
                    sub.ops_volunteer !== null &&
                    sub.ops_volunteer !== undefined;
                const isOpsApplied = sub ? isOpsSubApplied(sub) : false;
                const needsOpsApply = hasOpsAnswer && !isOpsApplied;

                return {
                    vol,
                    sub,
                    aptitude,
                    isPermutasApplied,
                    needsPermutasApply,
                    hasOpsAnswer,
                    isOpsApplied,
                    needsOpsApply,
                };
            })
            .filter(
                ({
                    vol,
                    sub,
                    needsPermutasApply,
                    needsOpsApply,
                }) => {
                    if (q && !`${vol.rank} ${vol.war_name} ${vol.origin_ome || ''}`.toLowerCase().includes(q)) {
                        return false;
                    }
                    if (filterMode === 'OPS_VOLUNTEERS') return sub?.ops_volunteer === true;
                    if (filterMode === 'OPS_PENDING') return needsOpsApply;
                    if (filterMode === 'PENDING_APPLY') return needsPermutasApply;
                    if (filterMode === 'RESPONDED') return Boolean(sub);
                    if (filterMode === 'WAITING') return !sub;
                    return true;
                }
            );
    }, [campaign, submissionMap, personnelMap, vacations, absences, currentMonth, search, filterMode]);

    const stats = useMemo(() => {
        const totalVols = campaign?.volunteers.length || 0;
        let responded = 0;
        let pendingApply = 0;
        let totalX = 0;
        let opsVolunteersCount = 0;
        let opsTotalQuotas = 0;
        let opsPendingApply = 0;

        for (const vol of campaign?.volunteers || []) {
            const sub = submissionMap.get(vol.personnel_id);
            if (!sub) continue;

            responded++;
            totalX += sub.permuta_days.length;

            const permApplied =
                Boolean(sub.applied_at) && sameDaysArray(sub.permuta_days, sub.applied_days);
            if (!permApplied && (campaign?.collect_permutas || sub.permuta_days.length > 0)) {
                pendingApply++;
            }

            if (sub.ops_volunteer === true) {
                opsVolunteersCount++;
                opsTotalQuotas += Math.max(1, Math.min(31, Number(sub.ops_quota) || 1));
            }
            if (
                sub.ops_volunteer !== null &&
                sub.ops_volunteer !== undefined &&
                !isOpsSubApplied(sub)
            ) {
                opsPendingApply++;
            }
        }

        return {
            totalVols,
            responded,
            waiting: Math.max(0, totalVols - responded),
            pendingApply,
            totalX,
            opsVolunteersCount,
            opsTotalQuotas,
            opsPendingApply,
        };
    }, [campaign, submissionMap]);

    const applySubmissionToGrade = async (sub: PermutaSubmission) => {
        if (!campaign || !scheduleBlockMethods) return;
        const [year, month] = currentMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        const targetSet = new Set(sub.permuta_days);
        const volInfo = campaign.volunteers.find((v) => v.personnel_id === sub.personnel_id);
        const isExternal = Boolean(volInfo?.is_external || personnelMap.get(sub.personnel_id)?.is_external);
        const blockReason: ScheduleBlockReason = isExternal ? 'INDISPONIVEL_PM' : 'PERMUTA_ENTRA';
        const source: ScheduleBlockSource = sub.updated_by_admin ? 'ADMIN' : 'PM_SELF';
        const note = isExternal
            ? 'Serviço na OME de origem / indisponível (PM externo)'
            : sub.updated_by_admin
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
                        blockReason,
                        note,
                        source
                    )
                );
            } else if (
                existingBlock &&
                (existingBlock.reason === 'PERMUTA_ENTRA' || existingBlock.reason === 'INDISPONIVEL_PM')
            ) {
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
            setFeedbackBanner(`Permutas de ${sub.rank} ${sub.war_name} aplicadas na Grade.`);
        } catch (err: any) {
            toast.error('Erro ao aplicar permutas na Grade: ' + (err?.message || err));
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
                const permApplied =
                    Boolean(s.applied_at) && sameDaysArray(s.permuta_days, s.applied_days);
                return !permApplied && (campaign.collect_permutas || s.permuta_days.length > 0);
            });

        if (pendingSubs.length === 0) return;

        setBusyAction(true);
        try {
            for (const sub of pendingSubs) {
                await applySubmissionToGrade(sub);
            }
            setFeedbackBanner(`${pendingSubs.length} declaração(ões) de permuta aplicada(s) na Grade.`);
        } catch (err: any) {
            toast.error('Erro ao aplicar lote na Grade: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const applyOpsSubmissions = async (targetSubs: PermutaSubmission[], skipInaptos: boolean) => {
        if (!campaign) return;

        const existingVols = await volunteerService.getByMonth(currentMonth);
        const volMap = new Map(existingVols.map((v) => [String(v.personnel), v]));

        const subsToApply: PermutaSubmission[] = [];
        const skippedNames: string[] = [];

        for (const sub of targetSubs) {
            if (sub.ops_volunteer === null || sub.ops_volunteer === undefined) continue;
            const person = personnelMap.get(sub.personnel_id);
            const apt = person
                ? evaluateMonthlyAptitude(person, vacations, absences, currentMonth)
                : null;

            if (skipInaptos && sub.ops_volunteer === true && apt?.status === 'INAPTO') {
                skippedNames.push(`${sub.rank} ${sub.war_name} (${apt.label})`);
                continue;
            }
            subsToApply.push(sub);
        }

        if (subsToApply.length === 0) {
            if (skippedNames.length > 0) {
                toast.warning(
                    `Nenhum registro foi aplicado porque todos os selecionados estão INAPTOS no mês:\n\n• ${skippedNames.join('\n• ')}`
                );
            }
            return;
        }

        const batchItems = subsToApply.map((sub) => {
            const existing = volMap.get(sub.personnel_id);
            const opsVol = Boolean(sub.ops_volunteer);
            const opsQuota = opsVol ? Math.max(1, Math.min(31, Number(sub.ops_quota) || 1)) : 0;

            return {
                personnelId: sub.personnel_id,
                // Preserva 100% os dados de PJES existentes
                is_volunteer: existing ? Boolean(existing.is_volunteer) : false,
                quota_limit: existing ? Number(existing.quota_limit) || 0 : 0,
                // Atualiza somente OPS (Diárias)
                is_diaria_volunteer: opsVol,
                diaria_quota_limit: opsQuota,
            };
        });

        await volunteerService.upsertBatch(currentMonth, batchItems);
        const markedList = await permutaService.markOpsApplied(campaign.id, subsToApply);
        const markedMap = new Map(markedList.map((m) => [m.personnel_id, m]));

        setSubmissions((prev) =>
            prev.map((item) => markedMap.get(item.personnel_id) || item)
        );

        const parts = [
            `${subsToApply.length} voluntariado(s) OPS aplicado(s) em "Voluntários & Cotas" (PJES preservado)`,
        ];
        if (skippedNames.length > 0) {
            parts.push(`${skippedNames.length} inapto(s) ignorado(s)`);
        }
        setFeedbackBanner(parts.join(' • ') + '.');
    };

    const handleApplySingleOps = async (sub: PermutaSubmission) => {
        if (!canEdit || !campaign) return;
        const person = personnelMap.get(sub.personnel_id);
        const apt = person
            ? evaluateMonthlyAptitude(person, vacations, absences, currentMonth)
            : null;

        if (sub.ops_volunteer === true && apt?.status === 'INAPTO') {
            const proceed = await confirmDialog({
                title: 'Policial Inapto no Mês',
                message: `${sub.rank} ${sub.war_name} consta como ${apt.label} neste mês.\n\nDeseja habilitá-lo(a) como voluntário OPS mesmo assim?`,
                confirmLabel: 'Habilitar Mesmo Assim',
                variant: 'warning',
            });
            if (!proceed) return;
        }

        setBusyAction(true);
        try {
            await applyOpsSubmissions([sub], false);
        } catch (err: any) {
            toast.error('Erro ao aplicar OPS em Voluntários & Cotas: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const handleApplyAllOpsPending = async () => {
        if (!canEdit || !campaign) return;
        const pendingSubs = (campaign.volunteers || [])
            .map((v) => submissionMap.get(v.personnel_id))
            .filter(
                (s): s is PermutaSubmission =>
                    Boolean(
                        s &&
                            s.ops_volunteer !== null &&
                            s.ops_volunteer !== undefined &&
                            !isOpsSubApplied(s)
                    )
            );

        if (pendingSubs.length === 0) return;

        const inaptos = pendingSubs.filter((s) => {
            if (s.ops_volunteer !== true) return false;
            const p = personnelMap.get(s.personnel_id);
            if (!p) return false;
            return evaluateMonthlyAptitude(p, vacations, absences, currentMonth).status === 'INAPTO';
        });

        if (inaptos.length > 0) {
            const names = inaptos.map((s) => `• ${s.rank} ${s.war_name}`).join('\n');
            const confirmed = await confirmDialog({
                title: 'Voluntários Inaptos no Lote OPS',
                message: `Atenção: ${inaptos.length} policial(is) respondeu(ram) "Sim" para OPS, mas consta(m) como INAPTO(S) (Férias/Afastamento) no mês:\n\n${names}\n\nEles serão PULADOS automaticamente nesta aplicação em lote (e permanecerão pendentes caso queira liberar individualmente). Deseja continuar?`,
                confirmLabel: 'Continuar Aplicação',
                variant: 'warning',
            });
            if (!confirmed) return;
        }

        setBusyAction(true);
        try {
            await applyOpsSubmissions(pendingSubs, true);
        } catch (err: any) {
            toast.error('Erro ao aplicar lote OPS: ' + (err?.message || err));
        } finally {
            setBusyAction(false);
        }
    };

    const handleSaveEditModal = async (payload: {
        days: number[];
        noPermutas: boolean;
        opsVolunteer: boolean | null;
        opsQuota: number | null;
    }) => {
        if (!campaign || !editingVol) return;
        const saved = await permutaService.saveByAdmin(campaign.id, {
            personnel_id: editingVol.personnel_id,
            rank: editingVol.rank,
            war_name: editingVol.war_name,
            permuta_days: payload.days,
            no_permutas: payload.noPermutas,
            ops_volunteer: payload.opsVolunteer,
            ops_quota: payload.opsQuota,
            ops_max_quota: campaign.ops_max_quota,
        });
        setSubmissions((prev) => {
            const exists = prev.some((s) => s.personnel_id === saved.personnel_id);
            return exists
                ? prev.map((s) => (s.personnel_id === saved.personnel_id ? saved : s))
                : [...prev, saved];
        });
    };

    const showOpsColumn = Boolean(campaign?.collect_ops || stats.opsVolunteersCount > 0 || stats.opsPendingApply > 0);
    const showPermutasColumn = Boolean(campaign?.collect_permutas || stats.totalX > 0 || stats.pendingApply > 0);

    return (
        <div className="space-y-6 pb-10 animate-fade-in">
            <PageHeader
                icon={<ArrowLeftRight size={22} />}
                title="Coleta OPS & Permutas"
                badge={currentMonth}
                subtitle="Link único para a tropa informar voluntariado à OPS (Diárias + cotas) e dias de permuta."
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

                        {canEdit && campaign && (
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
                        )}
                    </div>
                }
            />

            {feedbackBanner && (
                <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>{feedbackBanner}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setFeedbackBanner(null)}
                        className="p-1 rounded hover:bg-emerald-500/15 transition-colors"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Configuração de O Que Coletar no Mês */}
            {!loading && (
                <PermutaCampaignConfigBar
                    monthLabel={monthLabel}
                    hasCampaign={Boolean(campaign)}
                    collectOps={draftCollectOps}
                    collectPermutas={draftCollectPermutas}
                    opsMaxQuota={draftOpsMaxQuota}
                    hasUnsavedConfig={hasUnsavedConfig}
                    canEdit={canEdit}
                    busy={busyAction}
                    onChangeCollectOps={setDraftCollectOps}
                    onChangeCollectPermutas={setDraftCollectPermutas}
                    onChangeOpsMaxQuota={setDraftOpsMaxQuota}
                    onApplyConfigAndSync={handleOpenOrSyncCampaign}
                />
            )}

            {!loading && !campaign ? (
                <div className="card-panel p-8 text-center space-y-2 max-w-2xl mx-auto">
                    <h2 className="text-base font-bold text-foreground">
                        Nenhuma coleta aberta para {currentMonth}
                    </h2>
                    <p className="text-xs text-secondary leading-relaxed">
                        Escolha acima se deseja coletar <strong>Voluntariado OPS (Diárias)</strong>, <strong>Dias de Permuta</strong> ou os dois juntos, e clique em <strong>Abrir Coleta</strong> para gerar o link do mês.
                    </p>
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
                                {campaign.collect_ops && (
                                    <span className="badge-pill text-[10px] border bg-amber-500/15 text-amber-400 border-amber-500/30">
                                        OPS ativa (até {campaign.ops_max_quota} cotas)
                                    </span>
                                )}
                                {campaign.collect_permutas && (
                                    <span className="badge-pill text-[10px] border bg-rose-500/15 text-rose-400 border-rose-500/30">
                                        Permutas ativas
                                    </span>
                                )}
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
                            {canEdit && stats.opsPendingApply > 0 && (
                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={handleApplyAllOpsPending}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <CalendarCheck2 size={15} />
                                    Aplicar OPS ({stats.opsPendingApply})
                                </button>
                            )}
                            {canEdit && stats.pendingApply > 0 && (
                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={handleApplyAllPending}
                                    className="btn-primary text-xs py-2 px-4"
                                >
                                    <CheckCheck size={15} />
                                    Aplicar Permutas ({stats.pendingApply})
                                </button>
                            )}
                        </div>
                    </div>

                    {/* KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <StatCard
                            icon={<Users size={20} />}
                            label="Policiais no Link"
                            value={stats.totalVols}
                            hint={campaign.collect_ops ? 'Efetivo ativo do Pecúlio' : 'Voluntários no mês'}
                            tone="blue"
                        />
                        <StatCard
                            icon={<CheckCircle2 size={20} />}
                            label="Responderam"
                            value={stats.responded}
                            hint={`${stats.waiting} aguardando`}
                            tone="emerald"
                        />
                        <StatCard
                            icon={<CalendarCheck2 size={20} />}
                            label="Voluntários OPS"
                            value={stats.opsVolunteersCount}
                            hint={`${stats.opsTotalQuotas} cota(s) solicitada(s)`}
                            tone="amber"
                        />
                        <StatCard
                            icon={<AlertTriangle size={20} />}
                            label="OPS Pendente"
                            value={stats.opsPendingApply}
                            hint="Aplicar em Voluntários & Cotas"
                            tone="amber"
                        />
                        <StatCard
                            icon={<ArrowLeftRight size={20} />}
                            label="Permutas Pendentes"
                            value={stats.pendingApply}
                            hint={`${stats.totalX} dia(s) X declarado(s)`}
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
                                        ...(showOpsColumn
                                            ? ([
                                                  ['OPS_VOLUNTEERS', `Voluntários OPS (${stats.opsVolunteersCount})`],
                                                  ['OPS_PENDING', `OPS Pendente (${stats.opsPendingApply})`],
                                              ] as Array<[FilterMode, string]>)
                                            : []),
                                        ...(showPermutasColumn
                                            ? ([['PENDING_APPLY', `Permutas Pendentes (${stats.pendingApply})`]] as Array<
                                                  [FilterMode, string]
                                              >)
                                            : []),
                                        ['RESPONDED', `Responderam (${stats.responded})`],
                                        ['WAITING', `Aguardando (${stats.waiting})`],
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
                            <table className="w-full text-left text-sm border-collapse min-w-[780px]">
                                <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold sticky top-0 z-10 border-b border-border">
                                    <tr>
                                        <th className="px-5 py-3">Policial & Aptidão</th>
                                        <th className="px-5 py-3">Situação do Envio</th>
                                        {showOpsColumn && <th className="px-5 py-3">OPS (Diárias)</th>}
                                        {showPermutasColumn && <th className="px-5 py-3">Permutas (X)</th>}
                                        <th className="px-5 py-3 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/60">
                                    {rows.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={3 + (showOpsColumn ? 1 : 0) + (showPermutasColumn ? 1 : 0)}
                                                className="px-6 py-10 text-center text-secondary text-sm"
                                            >
                                                Nenhum registro encontrado para o filtro atual.
                                            </td>
                                        </tr>
                                    ) : (
                                        rows.map(
                                            ({
                                                vol,
                                                sub,
                                                aptitude,
                                                isPermutasApplied,
                                                needsPermutasApply,
                                                hasOpsAnswer,
                                                isOpsApplied,
                                                needsOpsApply,
                                            }) => (
                                                <tr key={vol.personnel_id} className="hover:bg-surface-hover transition-colors">
                                                    <td className="px-5 py-3">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-xs font-bold text-primary uppercase">
                                                                {vol.rank}
                                                            </span>
                                                            <span className="font-bold text-foreground">
                                                                {vol.war_name}
                                                            </span>
                                                            {vol.is_external && vol.origin_ome && (
                                                                <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold uppercase">
                                                                    {vol.origin_ome}
                                                                </span>
                                                            )}
                                                            {aptitude && aptitude.status !== 'APTO' && (
                                                                <span
                                                                    className={cn(
                                                                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border',
                                                                        aptitude.status === 'INAPTO'
                                                                            ? 'bg-danger/10 text-danger border-danger/30'
                                                                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                                                    )}
                                                                >
                                                                    {aptitude.status === 'INAPTO' && (
                                                                        <ShieldAlert size={11} />
                                                                    )}
                                                                    {aptitude.label}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-secondary mt-0.5">
                                                            {vol.is_external
                                                                ? `Efetivo Externo (${vol.origin_ome || 'Outra OME'})`
                                                                : vol.ordinary_days.length > 0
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

                                                    {showOpsColumn && (
                                                        <td className="px-5 py-3">
                                                            {!hasOpsAnswer ? (
                                                                <span className="text-xs text-secondary italic">—</span>
                                                            ) : (
                                                                <div className="space-y-1">
                                                                    {sub?.ops_volunteer ? (
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="badge-pill bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold">
                                                                                Sim • {sub.ops_quota || 1} cota{(sub.ops_quota || 1) > 1 ? 's' : ''}
                                                                            </span>
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-xs text-secondary font-semibold">
                                                                            Não voluntário
                                                                        </span>
                                                                    )}
                                                                    <div>
                                                                        {isOpsApplied ? (
                                                                            <span className="text-[10px] text-primary font-semibold">
                                                                                ✓ Aplicado em Voluntários
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-[10px] text-amber-400 font-semibold">
                                                                                {sub?.ops_applied_at
                                                                                    ? 'Alterado (Reaplicar)'
                                                                                    : 'Pendente aplicar'}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </td>
                                                    )}

                                                    {showPermutasColumn && (
                                                        <td className="px-5 py-3">
                                                            {!sub ? (
                                                                <span className="text-xs text-secondary italic">—</span>
                                                            ) : (
                                                                <div className="space-y-1">
                                                                    {sub.no_permutas || sub.permuta_days.length === 0 ? (
                                                                        <span className="text-xs text-emerald-500 font-semibold">
                                                                            Sem permutas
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
                                                                    <div>
                                                                        {isPermutasApplied ? (
                                                                            <span className="text-[10px] text-primary font-semibold">
                                                                                ✓ Aplicado na Grade
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-[10px] text-rose-400 font-semibold">
                                                                                {sub.applied_at
                                                                                    ? 'Alterado (Reaplicar)'
                                                                                    : 'Pendente aplicar'}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </td>
                                                    )}

                                                    <td className="px-5 py-3 text-right">
                                                        {canEdit ? (
                                                            <div className="inline-flex flex-wrap items-center gap-1.5 justify-end">
                                                                <button
                                                                    type="button"
                                                                    disabled={busyAction}
                                                                    onClick={() => setEditingVol(vol)}
                                                                    className="btn-secondary text-xs py-1.5 px-2.5"
                                                                    title="Editar OPS e dias de permuta"
                                                                >
                                                                    <Edit2 size={13} />
                                                                    Editar
                                                                </button>
                                                                {sub && needsOpsApply && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={busyAction}
                                                                        onClick={() => handleApplySingleOps(sub)}
                                                                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                                                        title="Salvar voluntariado e cotas de Diárias em Voluntários & Cotas"
                                                                    >
                                                                        Aplicar OPS
                                                                    </button>
                                                                )}
                                                                {sub && needsPermutasApply && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={busyAction}
                                                                        onClick={() => handleApplySingle(sub)}
                                                                        className="btn-primary text-xs py-1.5 px-3"
                                                                        title="Gravar X vermelhos na Grade PJES"
                                                                    >
                                                                        Aplicar Grade
                                                                    </button>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[11px] text-secondary italic">Somente leitura</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        )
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
                collectOps={Boolean(campaign?.collect_ops)}
                collectPermutas={campaign ? campaign.collect_permutas : true}
                opsMaxQuota={campaign?.ops_max_quota || 12}
                initialDays={editingVol ? submissionMap.get(editingVol.personnel_id)?.permuta_days || [] : []}
                initialOpsVolunteer={
                    editingVol ? submissionMap.get(editingVol.personnel_id)?.ops_volunteer ?? null : null
                }
                initialOpsQuota={
                    editingVol ? submissionMap.get(editingVol.personnel_id)?.ops_quota ?? null : null
                }
                onClose={() => setEditingVol(null)}
                onSave={handleSaveEditModal}
            />
        </div>
    );
};
