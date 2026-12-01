import React, { useMemo } from 'react';
import { Users, Calendar, UserMinus, ShieldCheck, PieChart, Activity, Award, Briefcase, Map } from 'lucide-react';
import { Person, P1Vacation, P1Absence, MonthlyRoster, RANK_ORDER, getRankWeight } from '../../types';
import { startOfDay, parseISO, endOfDay } from 'date-fns';

interface P1DashboardViewProps {
    personnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    activeRoster: MonthlyRoster | null;
    currentMonth: string;
}

export const P1DashboardView = ({
    personnel,
    vacations,
    absences,
    activeRoster,
    currentMonth
}: P1DashboardViewProps) => {

    const [year, month] = currentMonth.split('-').map(Number);
    const monthStart = startOfDay(parseISO(`${currentMonth}-01`));
    const monthEnd = endOfDay(parseISO(`${currentMonth}-31`));

    // Estatísticas de Prontidão e Graduação
    const stats = personnel.reduce((acc, p) => {
        acc.total++;

        // Contagem por Graduação
        const rank = p.rank.toUpperCase().trim();
        acc.byRank[rank] = (acc.byRank[rank] || 0) + 1;

        // Verificar Férias
        const hasVacation = vacations.some(v => v.personnel_id === p.id && v.month === month && v.year === year);
        if (hasVacation) {
            acc.vacation++;
            return acc;
        }

        // Verificar Afastamento
        const activeAbsence = absences.find(a => {
            if (a.personnel_id !== p.id) return false;
            const start = parseISO(a.start_date);
            const end = a.end_date ? parseISO(a.end_date) : null;
            return start.getTime() <= monthEnd.getTime() && (end ? end.getTime() >= monthStart.getTime() : true);
        });

        if (activeAbsence) {
            acc.absent++;
            return acc;
        }

        acc.ready++;
        return acc;
    }, { total: 0, ready: 0, vacation: 0, absent: 0, byRank: {} as Record<string, number> });

    // Estatísticas de Serviço (Expediente vs Operacional)
    const serviceStats = useMemo(() => {
        const result = { exped: 0, oper: 0 };
        if (activeRoster) {
            const assignedIds = new Set<string>();
            activeRoster.services.forEach(service => {
                service.roster_lines.forEach(line => {
                    line.assignments.forEach(assign => {
                        if (assign.personnel_id && !assignedIds.has(assign.personnel_id)) {
                            assignedIds.add(assign.personnel_id);
                            if (service.type === 'EXPEDIENTE') result.exped++;
                            else result.oper++;
                        }
                    });
                });
            });
        }
        return result;
    }, [activeRoster]);

    // Ordenar graduações para exibição
    const sortedRanks = Object.entries(stats.byRank).sort((a, b) => {
        return getRankWeight(a[0]) - getRankWeight(b[0]);
    });

    return (
        <div className="space-y-6">
            <header className="">
                <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                    <Activity className="text-primary" />
                    Dashboard P1 - Prontidão do Efetivo
                </h2>
                <p className="text-secondary text-sm">Visão geral da disponibilidade para o período de {currentMonth}.</p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon={<Users className="text-blue-400" />}
                    label="Efetivo Total"
                    value={stats.total}
                    sub="Policiais Cadastrados"
                />
                <StatCard
                    icon={<ShieldCheck className="text-success" />}
                    label="Prontos"
                    value={stats.ready}
                    sub={`${((stats.ready / stats.total) * 100 || 0).toFixed(1)}% do efetivo`}
                    highlight
                />
                <StatCard
                    icon={<Calendar className="text-warning" />}
                    label="Em Férias"
                    value={stats.vacation}
                    sub="No mês de referência"
                />
                <StatCard
                    icon={<UserMinus className="text-danger" />}
                    label="Afastados"
                    value={stats.absent}
                    sub="LTS, RTS, Licenças, etc."
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Ranking por Graduação */}
                <div className="bg-sidebar border border-border rounded-xl p-6 lg:col-span-1">
                    <h3 className="text-foreground font-bold mb-4 flex items-center gap-2">
                        <Award size={18} className="text-primary" />
                        Distribuição por Graduação
                    </h3>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                        {sortedRanks.map(([rank, count]) => (
                            <div key={rank} className="flex justify-between items-center p-2 bg-surface/30 rounded border border-border/50">
                                <span className="text-[11px] font-bold text-secondary uppercase italic">{rank}</span>
                                <span className="text-sm font-black text-foreground">{count}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Utilização do Efetivo */}
                <div className="bg-sidebar border border-border rounded-xl p-6 lg:col-span-1">
                    <h3 className="text-foreground font-bold mb-4 flex items-center gap-2">
                        <PieChart size={18} className="text-primary" />
                        Prontidão do Efetivo
                    </h3>
                    <div className="space-y-4">
                        <ProgressBar label="Serviço Ativo" value={stats.ready} total={stats.total} color="bg-success" />
                        <ProgressBar label="Férias" value={stats.vacation} total={stats.total} color="bg-warning" />
                        <ProgressBar label="Afastamentos" value={stats.absent} total={stats.total} color="bg-danger" />
                    </div>
                </div>

                {/* Tipos de Serviço */}
                <div className="bg-sidebar border border-border rounded-xl p-6 lg:col-span-1">
                    <h3 className="text-foreground font-bold mb-4 flex items-center gap-2">
                        <Briefcase size={18} className="text-primary" />
                        Emprego Operacional
                    </h3>
                    <div className="space-y-6 flex flex-col justify-center h-[calc(100%-2rem)]">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-surface/50 rounded-xl border border-border/50 text-center">
                                <Briefcase className="mx-auto text-blue-400 mb-2" size={24} />
                                <div className="text-2xl font-black text-foreground">{serviceStats.exped}</div>
                                <div className="text-[9px] font-bold text-secondary uppercase tracking-tighter">Expediente</div>
                            </div>
                            <div className="p-4 bg-surface/50 rounded-xl border border-border/50 text-center">
                                <Map className="mx-auto text-orange-400 mb-2" size={24} />
                                <div className="text-2xl font-black text-foreground">{serviceStats.oper}</div>
                                <div className="text-[9px] font-bold text-secondary uppercase tracking-tighter">Operacional</div>
                            </div>
                        </div>
                        <p className="text-[10px] text-secondary text-center px-4 italic leading-relaxed">
                            Dados baseados na escala ordinária ativa para o mês de {currentMonth}.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

const StatCard = ({ icon, label, value, sub, highlight = false }: any) => (
    <div className={`p-6 rounded-xl border ${highlight ? 'border-primary/50 bg-primary/5' : 'border-border bg-sidebar'} shadow-sm`}>
        <div className="flex justify-between items-start mb-2">
            <div className="p-2 bg-surface rounded-lg">{icon}</div>
            <span className="text-2xl font-black text-foreground">{value}</span>
        </div>
        <div className="text-secondary text-[10px] font-bold uppercase tracking-wider">{label}</div>
        <div className="text-[11px] text-secondary mt-1">{sub}</div>
    </div>
);

const ProgressBar = ({ label, value, total, color }: any) => {
    const percent = (value / total) * 100 || 0;
    return (
        <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
                <span className="text-secondary font-bold uppercase">{label}</span>
                <span className="text-foreground">{value} ({percent.toFixed(1)}%)</span>
            </div>
            <div className="w-full h-2 bg-surface rounded-full overflow-hidden">
                <div
                    className={`h-full ${color} transition-all duration-500`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
};
