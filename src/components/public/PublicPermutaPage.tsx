import { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowLeftRight,
    CheckCircle2,
    KeyRound,
    Lock,
    Search,
    Send,
    ShieldCheck,
} from 'lucide-react';
import { permutaService } from '../../services';
import { verifyMatriculaInput } from '../../lib/permutaCrypto';
import {
    PermutaCampaign,
    PermutaCampaignVolunteer,
    PermutaSubmission,
    getRankWeight,
} from '../../types';
import { cn } from '../../lib/utils';
import { PublicOpsCard } from './PublicOpsCard';
import { toast } from '../../lib/feedback';

interface PublicPermutaPageProps {
    token: string;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const PublicPermutaPage = ({ token }: PublicPermutaPageProps) => {
    const [campaign, setCampaign] = useState<PermutaCampaign | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [search, setSearch] = useState('');
    const [selectedVol, setSelectedVol] = useState<PermutaCampaignVolunteer | null>(null);
    const [matriculaInput, setMatriculaInput] = useState('');
    const [authError, setAuthError] = useState<string | null>(null);
    const [verifying, setVerifying] = useState(false);

    const [authenticatedVol, setAuthenticatedVol] = useState<PermutaCampaignVolunteer | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<PermutaSubmission | null>(null);
    const [selectedDays, setSelectedDays] = useState<number[]>([]);
    const [opsVolunteer, setOpsVolunteer] = useState<boolean | null>(null);
    const [opsQuota, setOpsQuota] = useState<number>(6);
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submittedResult, setSubmittedResult] = useState<PermutaSubmission | null>(null);

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setLoadError(null);
            try {
                const found = await permutaService.getCampaignByToken(token);
                if (!active) return;
                if (!found) {
                    setLoadError('Link de coleta inválido ou campanha não encontrada.');
                } else {
                    setCampaign(found);
                }
            } catch (err: any) {
                if (!active) return;
                setLoadError(err?.message || 'Não foi possível carregar os dados da coleta.');
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [token]);

    const sortedVolunteers = useMemo(() => {
        if (!campaign) return [];
        const q = search.trim().toLowerCase();
        return [...campaign.volunteers]
            .filter((v) => {
                if (!q) return true;
                return `${v.rank} ${v.war_name} ${v.origin_ome || ''}`.toLowerCase().includes(q);
            })
            .sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return a.war_name.localeCompare(b.war_name, 'pt-BR');
            });
    }, [campaign, search]);

    const monthMeta = useMemo(() => {
        if (!campaign?.month_iso) return null;
        const [year, month] = campaign.month_iso.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();
        const firstWeekday = new Date(year, month - 1, 1).getDay();
        const label = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
            month: 'long',
            year: 'numeric',
        });
        return { year, month, daysInMonth, firstWeekday, label };
    }, [campaign?.month_iso]);

    const handleVerifyIdentity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedVol || !campaign) return;
        setAuthError(null);
        setVerifying(true);
        try {
            const ok = await verifyMatriculaInput(
                matriculaInput,
                selectedVol.id_hash_full,
                selectedVol.id_hash_last4
            );
            if (!ok) {
                setAuthError('Matrícula não confere para o policial selecionado. Informe a matrícula completa ou os 4 últimos dígitos.');
                return;
            }
            const prev = await permutaService.getSubmission(campaign.id, selectedVol.personnel_id);
            const ordSet = new Set(selectedVol.ordinary_days);
            const safeDays = prev ? prev.permuta_days.filter((d) => !ordSet.has(d)) : [];
            const maxQ = Math.max(1, Math.min(31, campaign.ops_max_quota || 12));
            const prevOpsVol = prev?.ops_volunteer ?? null;
            const prevOpsQuota =
                prev?.ops_quota && prev.ops_quota >= 1
                    ? Math.min(maxQ, prev.ops_quota)
                    : Math.min(6, maxQ);

            setExistingSubmission(prev);
            setSelectedDays(safeDays);
            setOpsVolunteer(prevOpsVol);
            setOpsQuota(prevOpsQuota);
            setFormError(null);
            setAuthenticatedVol(selectedVol);
            setSubmittedResult(null);
        } catch (err: any) {
            setAuthError(err?.message || 'Erro ao validar identificação.');
        } finally {
            setVerifying(false);
        }
    };

    const toggleDay = (day: number) => {
        if (!authenticatedVol) return;
        if (authenticatedVol.ordinary_days.includes(day)) return;
        setSelectedDays((prev) =>
            prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
        );
    };

    const handleSubmit = async (forceNoPermutas = false) => {
        if (!campaign || !authenticatedVol) return;
        setFormError(null);

        if (campaign.collect_ops && opsVolunteer === null) {
            setFormError('Informe se você é voluntário ou não à OPS (Diárias) antes de enviar.');
            return;
        }

        const maxQ = Math.max(1, Math.min(31, campaign.ops_max_quota || 12));
        const daysToSend = campaign.collect_permutas
            ? forceNoPermutas
                ? []
                : selectedDays
            : existingSubmission?.permuta_days || [];
        const noPermutas = campaign.collect_permutas
            ? daysToSend.length === 0
            : existingSubmission?.no_permutas ?? true;

        const nextOpsVolunteer = campaign.collect_ops
            ? opsVolunteer
            : existingSubmission?.ops_volunteer ?? null;
        const nextOpsQuota = campaign.collect_ops
            ? opsVolunteer
                ? Math.max(1, Math.min(maxQ, opsQuota || 1))
                : 0
            : existingSubmission?.ops_quota ?? null;

        setSubmitting(true);
        try {
            const res = await permutaService.submitByPersonnel(campaign.id, {
                personnel_id: authenticatedVol.personnel_id,
                rank: authenticatedVol.rank,
                war_name: authenticatedVol.war_name,
                permuta_days: daysToSend,
                no_permutas: noPermutas,
                ops_volunteer: nextOpsVolunteer,
                ops_quota: nextOpsQuota,
                ops_max_quota: maxQ,
            });
            setExistingSubmission(res);
            setSubmittedResult(res);
        } catch (err: any) {
            toast.error('Erro ao enviar resposta: ' + (err?.message || err));
        } finally {
            setSubmitting(false);
        }
    };

    const handleResetSelection = () => {
        setAuthenticatedVol(null);
        setSelectedVol(null);
        setMatriculaInput('');
        setAuthError(null);
        setFormError(null);
        setExistingSubmission(null);
        setSubmittedResult(null);
        setSelectedDays([]);
        setOpsVolunteer(null);
        setOpsQuota(6);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
                <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-primary mb-3" />
                <p className="text-sm text-secondary">Carregando coleta de permutas...</p>
            </div>
        );
    }

    if (loadError || !campaign || !monthMeta) {
        return (
            <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
                <div className="card-panel max-w-md w-full p-8 text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-danger/10 text-danger border border-danger/25 flex items-center justify-center mx-auto">
                        <AlertTriangle size={24} />
                    </div>
                    <h1 className="text-lg font-bold text-foreground">Coleta Indisponível</h1>
                    <p className="text-sm text-secondary leading-relaxed">
                        {loadError || 'Não foi possível localizar esta coleta.'}
                    </p>
                </div>
            </div>
        );
    }

    if (campaign.status === 'CLOSED') {
        return (
            <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
                <div className="card-panel max-w-md w-full p-8 text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/25 flex items-center justify-center mx-auto">
                        <Lock size={24} />
                    </div>
                    <h1 className="text-lg font-bold text-foreground">Coleta Encerrada</h1>
                    <p className="text-sm text-secondary leading-relaxed">
                        O prazo de envio de permutas para <strong className="capitalize text-foreground">{monthMeta.label}</strong> já foi encerrado pelo P/3 (PJES). Em caso de alteração urgente, procure o escalante.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-foreground py-6 px-4">
            <div className="max-w-lg mx-auto space-y-5">
                {/* Cabeçalho institucional */}
                <header className="card-panel p-5 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center shrink-0">
                        <ArrowLeftRight size={22} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-primary">
                            9ª CIPM · PJES & Diárias
                        </div>
                        <h1 className="text-lg font-bold text-foreground leading-tight">
                            {campaign.collect_ops && campaign.collect_permutas
                                ? 'Voluntariado OPS & Permutas'
                                : campaign.collect_ops
                                  ? 'Voluntariado OPS (Diárias)'
                                  : 'Declaração de Permutas'}
                        </h1>
                        <p className="text-xs text-secondary capitalize mt-0.5">
                            Referência: <strong className="text-foreground">{monthMeta.label}</strong>
                        </p>
                    </div>
                </header>

                {/* Etapa 1: Identificação */}
                {!authenticatedVol && (
                    <div className="card-panel p-5 space-y-4 animate-fade-in">
                        <div className="space-y-1">
                            <h2 className="text-sm font-bold text-foreground">1. Selecione seu nome</h2>
                            <p className="text-xs text-secondary">
                                {campaign.collect_ops
                                    ? 'Listando os policiais ativos do efetivo da 9ª CIPM.'
                                    : 'Listando apenas os voluntários habilitados neste mês.'}
                            </p>
                        </div>

                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={15} />
                            <input
                                type="text"
                                placeholder="Buscar por graduação ou nome..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="input-field w-full pl-9"
                            />
                        </div>

                        <div className="max-h-60 overflow-y-auto rounded-xl border border-border divide-y divide-border/60 bg-elevated/40">
                            {sortedVolunteers.length === 0 ? (
                                <div className="p-6 text-center text-xs text-secondary">
                                    Nenhum voluntário encontrado.
                                </div>
                            ) : (
                                sortedVolunteers.map((v) => {
                                    const active = selectedVol?.personnel_id === v.personnel_id;
                                    return (
                                        <button
                                            key={v.personnel_id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedVol(v);
                                                setAuthError(null);
                                            }}
                                            className={cn(
                                                'w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                active
                                                    ? 'bg-primary/15 text-foreground'
                                                    : 'hover:bg-surface-hover text-foreground'
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="text-xs font-bold text-primary uppercase shrink-0">
                                                    {v.rank}
                                                </span>
                                                <span className="text-sm font-bold truncate">
                                                    {v.war_name}
                                                </span>
                                                {v.is_external && v.origin_ome && (
                                                    <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold uppercase shrink-0">
                                                        {v.origin_ome}
                                                    </span>
                                                )}
                                            </div>
                                            {active && (
                                                <CheckCircle2 size={16} className="text-primary shrink-0" />
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        {selectedVol && (
                            <form onSubmit={handleVerifyIdentity} className="pt-3 border-t border-border/60 space-y-3 animate-fade-in">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                        <KeyRound size={14} className="text-primary" />
                                        Confirme sua matrícula (completa ou 4 últimos dígitos)
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        required
                                        autoFocus
                                        placeholder="Ex: 1031554 ou 1554"
                                        value={matriculaInput}
                                        onChange={(e) => setMatriculaInput(e.target.value)}
                                        className="input-field w-full font-mono text-base"
                                    />
                                </div>

                                {authError && (
                                    <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-xs text-danger">
                                        {authError}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={verifying}
                                    className="btn-primary w-full py-2.5"
                                >
                                    <ShieldCheck size={16} />
                                    {verifying ? 'Verificando...' : 'Acessar Minha Escala'}
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {/* Etapa 2: Confirmação enviada */}
                {authenticatedVol && submittedResult && (
                    <div className="card-panel p-6 text-center space-y-4 animate-fade-in">
                        <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
                            <CheckCircle2 size={28} />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-lg font-bold text-foreground">
                                Resposta Registrada!
                            </h2>
                            <p className="text-xs text-secondary">
                                {authenticatedVol.rank} {authenticatedVol.war_name}
                                {authenticatedVol.is_external && authenticatedVol.origin_ome
                                    ? ` (${authenticatedVol.origin_ome})`
                                    : ''}{' '}
                                · <span className="capitalize">{monthMeta.label}</span>
                            </p>
                        </div>

                        <div className="space-y-3 text-sm text-left">
                            {campaign.collect_ops && (
                                <div className="p-4 rounded-xl bg-elevated/60 border border-border">
                                    <div className="text-[11px] font-bold uppercase text-secondary mb-1">
                                        Voluntariado OPS (Diárias)
                                    </div>
                                    {submittedResult.ops_volunteer ? (
                                        <span className="text-amber-400 font-bold">
                                            Sim, voluntário para até {submittedResult.ops_quota || 1} cota{(submittedResult.ops_quota || 1) > 1 ? 's' : ''} neste mês.
                                        </span>
                                    ) : (
                                        <span className="text-secondary font-semibold">
                                            Não voluntário à OPS neste mês.
                                        </span>
                                    )}
                                </div>
                            )}

                            {campaign.collect_permutas && (
                                <div className="p-4 rounded-xl bg-elevated/60 border border-border">
                                    {submittedResult.no_permutas || submittedResult.permuta_days.length === 0 ? (
                                        <span className="text-emerald-500 font-semibold">
                                            {authenticatedVol.is_external
                                                ? 'Escala na OME: disponível todos os dias do mês.'
                                                : 'Permutas: sem permutas neste mês.'}
                                        </span>
                                    ) : (
                                        <div className="space-y-2">
                                            <div className="text-[11px] font-bold uppercase text-secondary">
                                                {authenticatedVol.is_external
                                                    ? 'Dias marcados como serviço na OME / indisponível (X):'
                                                    : 'Dias marcados com permuta (X):'}
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {submittedResult.permuta_days.map((d) => (
                                                    <span
                                                        key={d}
                                                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 border border-rose-500/30 font-mono text-xs font-bold"
                                                    >
                                                        Dia {String(d).padStart(2, '0')}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setSubmittedResult(null)}
                                className="btn-primary flex-1"
                            >
                                Alterar Minha Resposta
                            </button>
                            <button
                                type="button"
                                onClick={handleResetSelection}
                                className="btn-secondary flex-1"
                            >
                                Trocar de Policial
                            </button>
                        </div>
                    </div>
                )}

                {/* Etapa 3: Preenchimento (OPS e/ou Permutas) */}
                {authenticatedVol && !submittedResult && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="card-panel p-4 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs text-primary font-bold uppercase truncate">
                                        {authenticatedVol.rank} {authenticatedVol.war_name}
                                    </span>
                                    {authenticatedVol.is_external && authenticatedVol.origin_ome && (
                                        <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold uppercase shrink-0">
                                            {authenticatedVol.origin_ome}
                                        </span>
                                    )}
                                </div>
                                <div className="text-xs text-secondary capitalize">
                                    Referência: <strong className="text-foreground">{monthMeta.label}</strong>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleResetSelection}
                                className="btn-ghost text-xs px-2.5 py-1 shrink-0"
                            >
                                <ArrowLeft size={14} />
                                Trocar
                            </button>
                        </div>

                        {existingSubmission && (
                            <div className="p-3 rounded-xl bg-primary/10 border border-primary/25 text-xs text-foreground">
                                Você já possui uma resposta salva para este mês. Ajuste os campos abaixo se necessário e envie novamente.
                            </div>
                        )}

                        {campaign.collect_ops && (
                            <PublicOpsCard
                                monthLabel={monthMeta.label}
                                maxQuota={campaign.ops_max_quota}
                                opsVolunteer={opsVolunteer}
                                opsQuota={opsQuota}
                                onChangeVolunteer={(val) => {
                                    setOpsVolunteer(val);
                                    setFormError(null);
                                }}
                                onChangeQuota={(q) => setOpsQuota(q)}
                            />
                        )}

                        {campaign.collect_permutas && (
                            <div className="card-panel p-5 space-y-4">
                                <div>
                                    <h2 className="text-sm font-bold text-foreground">
                                        {authenticatedVol.is_external
                                            ? 'Marque com X os dias em que estará de serviço na sua OME de origem ou indisponível'
                                            : 'Marque com X os dias em que você estará de permuta'}
                                    </h2>
                                    <p className="text-xs text-secondary mt-0.5">
                                        {authenticatedVol.is_external
                                            ? 'Se estiver disponível todos os dias do mês, deixe sem marcações.'
                                            : 'Se não houver permutas no mês, basta deixar nenhum dia marcado.'}
                                    </p>
                                </div>

                                {/* Legenda */}
                                <div className="flex flex-wrap gap-3 text-[11px] bg-elevated/60 p-3 rounded-xl border border-border">
                                    {!authenticatedVol.is_external && (
                                        <span className="inline-flex items-center gap-1.5 text-secondary">
                                            <span className="w-4 h-4 rounded bg-surface-hover border border-border text-[9px] font-bold flex items-center justify-center">
                                                X
                                            </span>
                                            Escala Ordinária (travado por lei)
                                        </span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5 text-rose-500 font-semibold">
                                        <span className="w-4 h-4 rounded bg-rose-500/20 border border-rose-500 text-[9px] font-extrabold flex items-center justify-center">
                                            X
                                        </span>
                                        {authenticatedVol.is_external
                                            ? 'Serviço na OME / Indisponível (X)'
                                            : 'Permuta marcada'}
                                    </span>
                                </div>

                                {/* Grade do calendário */}
                                <div className="space-y-1.5">
                                    <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold uppercase text-secondary">
                                        {WEEKDAYS.map((w) => (
                                            <div key={w} className="py-1">
                                                {w}
                                            </div>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-7 gap-1.5">
                                        {Array.from({ length: monthMeta.firstWeekday }, (_, idx) => (
                                            <div key={`empty-${idx}`} className="h-12" />
                                        ))}

                                        {Array.from({ length: monthMeta.daysInMonth }, (_, i) => {
                                            const day = i + 1;
                                            const isOrdinary = authenticatedVol.ordinary_days.includes(day);
                                            const isOffice = authenticatedVol.office_days.includes(day);
                                            const isPermuta = selectedDays.includes(day);

                                            return (
                                                <button
                                                    key={day}
                                                    type="button"
                                                    disabled={isOrdinary || submitting}
                                                    onClick={() => toggleDay(day)}
                                                    className={cn(
                                                        'h-12 rounded-xl border flex flex-col items-center justify-center relative transition-all select-none',
                                                        isOrdinary
                                                            ? 'bg-surface-hover/80 border-border text-secondary/60 cursor-not-allowed'
                                                            : isPermuta
                                                                ? 'bg-rose-500/18 border-rose-500 text-rose-500 shadow-xs cursor-pointer'
                                                                : 'bg-elevated/50 border-border text-foreground hover:border-primary/50 cursor-pointer active:scale-95'
                                                    )}
                                                >
                                                    <span className="text-[11px] font-mono font-bold leading-none">
                                                        {day}
                                                    </span>
                                                    {isOrdinary ? (
                                                        <span className="text-[9px] font-bold uppercase mt-0.5 opacity-75">
                                                            ORD
                                                        </span>
                                                    ) : isPermuta ? (
                                                        <span className="text-xs font-extrabold leading-none mt-0.5">
                                                            X
                                                        </span>
                                                    ) : isOffice ? (
                                                        <span className="text-[8px] font-bold text-primary/70 mt-0.5">
                                                            EXP
                                                        </span>
                                                    ) : null}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}

                        {formError && (
                            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger font-semibold flex items-center gap-2">
                                <AlertTriangle size={15} className="shrink-0" />
                                <span>{formError}</span>
                            </div>
                        )}

                        <div className="card-panel p-4 space-y-2.5">
                            {campaign.collect_ops ? (
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleSubmit(false)}
                                    className="btn-primary w-full py-3 text-sm"
                                >
                                    <Send size={16} />
                                    {submitting
                                        ? 'Enviando...'
                                        : existingSubmission
                                          ? 'Atualizar Resposta'
                                          : 'Enviar Resposta'}
                                </button>
                            ) : selectedDays.length > 0 ? (
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleSubmit(false)}
                                    className="btn-primary w-full py-3 text-sm"
                                >
                                    <Send size={16} />
                                    {submitting
                                        ? 'Enviando...'
                                        : existingSubmission
                                            ? `Atualizar Permutas (${selectedDays.length} ${selectedDays.length === 1 ? 'dia' : 'dias'})`
                                            : `Enviar Permutas (${selectedDays.length} ${selectedDays.length === 1 ? 'dia' : 'dias'})`}
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleSubmit(true)}
                                    className="w-full py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <CheckCircle2 size={16} />
                                    {submitting
                                        ? 'Registrando...'
                                        : authenticatedVol.is_external
                                          ? 'Disponível todos os dias do mês'
                                          : 'Não tenho permutas neste mês'}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
