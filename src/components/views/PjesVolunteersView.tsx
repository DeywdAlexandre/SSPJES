import React, { useState, useMemo, useEffect } from 'react';
import { Search, ShieldCheck, ShieldAlert, Shield, Save, RotateCcw } from 'lucide-react';
import { Person, P1Vacation, P1Absence, getRankWeight } from '../../types';
import { volunteerService } from '../../services';
import { parseISO, isWithinInterval, startOfMonth, endOfMonth, format } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { PageHeader } from '../ui/PageHeader';
import { resolvePersonReadiness } from '../../logic/personnelStatus';

interface VolData {
    personnel_id: string;
    is_volunteer: boolean;
    quota_limit: number;
    is_diaria_volunteer: boolean;
    diaria_quota_limit: number;
}

interface PjesVolunteersViewProps {
    personnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string; // YYYY-MM
}

export const PjesVolunteersView = ({
    personnel,
    vacations,
    absences,
    currentMonth
}: PjesVolunteersViewProps) => {
    const [volData, setVolData] = useState<Record<string, VolData>>({});
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-volunteers');

    const loadData = async () => {
        setLoading(true);
        try {
            const results = await volunteerService.getByMonth(currentMonth);
            const map: Record<string, VolData> = {};
            results.forEach(r => {
                map[r.personnel] = {
                    personnel_id: r.personnel,
                    is_volunteer: r.is_volunteer,
                    quota_limit: r.quota_limit,
                    is_diaria_volunteer: r.is_diaria_volunteer,
                    diaria_quota_limit: r.diaria_quota_limit || 0
                };
            });
            setVolData(map);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [currentMonth]);

    const handleSave = async () => {
        setSaving(true);
        try {
            for (const id of Object.keys(volData)) {
                const item = volData[id];
                await volunteerService.upsert(id, currentMonth, {
                    is_volunteer: item.is_volunteer,
                    quota_limit: item.quota_limit,
                    is_diaria_volunteer: item.is_diaria_volunteer,
                    diaria_quota_limit: item.diaria_quota_limit
                });
            }
            alert("Dados salvos com sucesso!");
        } catch (err) {
            alert("Erro ao salvar: " + err);
        } finally {
            setSaving(false);
        }
    };

    const getAptitude = (p: Person) => {
        const [year, month] = currentMonth.split('-').map(Number);
        const monthStart = startOfMonth(new Date(year, month - 1, 1));
        const monthEnd = endOfMonth(monthStart);

        // 1. Férias (Mês todo)
        const hasVacation = vacations.some(v => v.personnel_id === p.id && v.month === month && v.year === year);
        if (hasVacation) return { status: 'INAPTO', label: 'FÉRIAS', color: 'text-danger', icon: <ShieldAlert size={14} /> };

        // 2. Afastamentos
        const relevantAbsences = absences.filter(a => {
            if (a.personnel_id !== p.id) return false;
            const start = parseISO(a.start_date);
            const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);

            // Verifica se o afastamento sobrepõe o mês
            return (start <= monthEnd && end >= monthStart);
        });

        if (relevantAbsences.length > 0) {
            // Se o afastamento cobrir o mês todo
            const coversWholeMonth = relevantAbsences.some(a => {
                const start = parseISO(a.start_date);
                const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);
                return (start <= monthStart && end >= monthEnd);
            });

            if (coversWholeMonth) {
                return { status: 'INAPTO', label: 'AFASTADO', color: 'text-danger', icon: <ShieldAlert size={14} /> };
            } else {
                // Parcial - Encontrar a data livre
                const maxEnd = relevantAbsences.reduce((max, a) => {
                    const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);
                    return end > max ? end : max;
                }, new Date(0));

                const nextAvail = new Date(maxEnd);
                nextAvail.setDate(nextAvail.getDate() + 1);

                if (nextAvail > monthEnd) return { status: 'INAPTO', label: 'AFASTADO', color: 'text-danger', icon: <ShieldAlert size={14} /> };

                return {
                    status: 'RESTRICAO',
                    label: `APTO APÓS ${format(nextAvail, 'dd/MM')}`,
                    color: 'text-warning',
                    icon: <Shield size={14} />
                };
            }
        }

        const obsStatus = resolvePersonReadiness(p, [], [], currentMonth);
        if (obsStatus.category === 'FERIAS') {
            return { status: 'INAPTO', label: 'FÉRIAS (OBS)', color: 'text-danger', icon: <ShieldAlert size={14} /> };
        }
        if (obsStatus.category === 'AFASTADO') {
            return { status: 'INAPTO', label: 'INDISPONÍVEL', color: 'text-danger', icon: <ShieldAlert size={14} /> };
        }

        return { status: 'APTO', label: 'APTO', color: 'text-success', icon: <ShieldCheck size={14} /> };
    };

    const filteredPersonnel = useMemo(() => {
        return personnel.filter(p =>
            p.war_name.toLowerCase().includes(search.toLowerCase()) ||
            p.id_number.includes(search)
        ).sort((a, b) => {
            const weightA = getRankWeight(a.rank);
            const weightB = getRankWeight(b.rank);
            if (weightA !== weightB) return weightA - weightB;
            return a.war_name.localeCompare(b.war_name);
        });
    }, [personnel, search]);

    return (
        <div className="space-y-6 flex flex-col h-full animate-fade-in">
            <PageHeader
                icon={<ShieldCheck size={22} />}
                title="Voluntários & Aptidão"
                subtitle="Controle mensal de quem pode concorrer às escalas de PJES."
                actions={
                    <>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" size={16} />
                            <input
                                placeholder="Buscar policial..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="input-field pl-9 w-full sm:w-64"
                            />
                        </div>
                        {canEdit && (
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="btn-primary px-5"
                            >
                                {saving ? <RotateCcw size={16} className="animate-spin" /> : <Save size={16} />}
                                {saving ? 'Salvando...' : 'Salvar Seleção'}
                            </button>
                        )}
                    </>
                }
            />

            <div className="card-panel flex-1 overflow-hidden flex flex-col">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                    <table className="w-full text-sm border-collapse min-w-[760px]">
                        <thead className="sticky top-0 z-10 bg-elevated shadow-sm">
                            <tr>
                                <th className="px-4 py-3 border-b border-border text-center text-secondary font-bold uppercase text-[10px] w-12">M</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Grad.</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Matrícula</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Nome de Guerra</th>
                                <th className="px-4 py-3 border-b border-border text-center text-secondary font-bold uppercase text-[10px]">Aptidão</th>
                                <th className="px-4 py-3 border-b border-border text-center text-primary font-bold uppercase text-[10px]">Voluntário PJES</th>
                                <th className="px-4 py-3 border-b border-border text-center text-primary font-bold uppercase text-[10px]">Min. Cotas PJES</th>
                                <th className="px-4 py-3 border-b border-border text-center text-amber-500 font-bold uppercase text-[10px]">Voluntário Diárias</th>
                                <th className="px-4 py-3 border-b border-border text-center text-amber-500 font-bold uppercase text-[10px]">Cotas Diárias</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                <tr><td colSpan={9} className="p-12 text-center text-secondary italic">Carregando dados...</td></tr>
                            ) : filteredPersonnel.map(p => {
                                const apt = getAptitude(p);
                                const data = volData[p.id] || {
                                    personnel_id: p.id,
                                    is_volunteer: false,
                                    quota_limit: 6,
                                    is_diaria_volunteer: false,
                                    diaria_quota_limit: 0
                                };

                                return (
                                    <tr key={p.id} className="hover:bg-surface-hover/70 transition-colors group">
                                        <td className="px-4 py-3 text-center">
                                            {Boolean(p.is_driver) ? (
                                                <span className="badge-pill bg-blue-500/15 text-blue-500 border border-blue-500/20 text-[10px] uppercase">
                                                    {p.cnh_category?.toUpperCase() || 'CNH'}
                                                </span>
                                            ) : (
                                                <span className="text-secondary/40 text-xs">-</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-secondary font-bold">{p.rank}</td>
                                        <td className="px-4 py-3 text-secondary font-mono text-xs">{p.id_number}</td>
                                        <td className="px-4 py-3 text-foreground font-bold">{p.war_name}</td>
                                        <td className="px-4 py-3">
                                            <div className={cn("flex items-center justify-center gap-1.5 font-bold text-[10px] uppercase", apt.color)}>
                                                {apt.icon}
                                                {apt.label}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <input
                                                type="checkbox"
                                                disabled={!canEdit}
                                                checked={data.is_volunteer}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, is_volunteer: e.target.checked }
                                                }))}
                                                className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <input
                                                type="number"
                                                disabled={!canEdit || !data.is_volunteer}
                                                value={data.quota_limit}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, quota_limit: parseInt(e.target.value) || 0 }
                                                }))}
                                                className={cn(
                                                    "input-field w-20 !px-2 !py-1 text-xs text-center font-mono tabular-nums disabled:cursor-not-allowed",
                                                    !data.is_volunteer && "opacity-35"
                                                )}
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center bg-amber-500/5">
                                            <input
                                                type="checkbox"
                                                disabled={!canEdit}
                                                checked={data.is_diaria_volunteer}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, is_diaria_volunteer: e.target.checked }
                                                }))}
                                                className="w-4 h-4 rounded border-border bg-elevated text-amber-500 focus:ring-amber-500/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center bg-amber-500/5">
                                            <input
                                                type="number"
                                                disabled={!canEdit || !data.is_diaria_volunteer}
                                                value={data.diaria_quota_limit}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, diaria_quota_limit: parseInt(e.target.value) || 0 }
                                                }))}
                                                className={cn(
                                                    "input-field w-20 !px-2 !py-1 text-xs text-center font-mono tabular-nums focus:border-amber-500 focus:ring-amber-500/20 disabled:cursor-not-allowed",
                                                    !data.is_diaria_volunteer && "opacity-35"
                                                )}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
