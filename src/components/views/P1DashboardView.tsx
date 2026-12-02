import { useMemo } from 'react';
import { Users, Calendar, UserMinus, ShieldCheck, PieChart, Activity, Award, Briefcase, Map } from 'lucide-react';
import { Person, P1Vacation, P1Absence, MonthlyRoster, getRankWeight } from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { resolvePersonReadiness } from '../../logic/personnelStatus';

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

    // Estatísticas de Prontidão e Graduação
    const stats = personnel.reduce((acc, p) => {
        acc.total++;

        // Contagem por Graduação
        const rank = p.rank.toUpperCase().trim();
        acc.byRank[rank] = (acc.byRank[rank] || 0) + 1;

        const status = resolvePersonReadiness(p, vacations, absences, currentMonth);
        if (status.category === 'FERIAS') acc.vacation++;
        else if (status.category === 'AFASTADO') acc.absent++;
        else acc.ready++;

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
        <div className="space-y-6 animate-fade-in">
            <PageHeader
                icon={<Activity size={22} />}
                title="Dashboard P1 - Prontidão do Efetivo"
                subtitle={`Visão geral da disponibilidade para o período de ${currentMonth}.`}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon={<Users size={20} />}
                    label="Efetivo Total"
                    value={stats.total}
                    hint="Policiais Cadastrados"
                    tone="blue"
                />
                <StatCard
                    icon={<ShieldCheck size={20} />}
                    label="Prontos"
                    value={stats.ready}
                    hint={`${((stats.ready / stats.total) * 100 || 0).toFixed(1)}% do efetivo`}
                    tone="emerald"
                />
                <StatCard
                    icon={<Calendar size={20} />}
                    label="Em Férias"
                    value={stats.vacation}
                    hint="No mês de referência"
                    tone="amber"
                />
                <StatCard
                    icon={<UserMinus size={20} />}
                    label="Afastados"
                    value={stats.absent}
                    hint="LTS, RTS, Licenças, etc."
                    tone="rose"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Ranking por Graduação */}
                <div className="card-panel p-6 lg:col-span-1">
                    <h3 className="text-foreground font-bold mb-4 flex items-center gap-2">
                        <Award size={18} className="text-primary" />
                        Distribuição por Graduação
                    </h3>
                    <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-2">
                        {sortedRanks.map(([rank, count]) => (
                            <div key={rank} className="flex justify-between items-center px-3 py-2 bg-elevated rounded-lg border border-border">
                                <span className="text-[11px] font-bold text-secondary uppercase italic">{rank}</span>
                                <span className="text-sm font-mono tabular-nums font-bold text-foreground">{count}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Utilização do Efetivo */}
                <div className="card-panel p-6 lg:col-span-1">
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
                <div className="card-panel p-6 lg:col-span-1">
                    <h3 className="text-foreground font-bold mb-4 flex items-center gap-2">
                        <Briefcase size={18} className="text-primary" />
                        Emprego Operacional
                    </h3>
                    <div className="space-y-6 flex flex-col justify-center h-[calc(100%-2rem)]">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-elevated rounded-xl border border-border text-center">
                                <Briefcase className="mx-auto text-blue-500 mb-2" size={24} />
                                <div className="text-2xl font-mono tabular-nums font-bold text-foreground">{serviceStats.exped}</div>
                                <div className="text-[10px] font-bold text-secondary uppercase tracking-wider mt-1">Expediente</div>
                            </div>
                            <div className="p-4 bg-elevated rounded-xl border border-border text-center">
                                <Map className="mx-auto text-amber-500 mb-2" size={24} />
                                <div className="text-2xl font-mono tabular-nums font-bold text-foreground">{serviceStats.oper}</div>
                                <div className="text-[10px] font-bold text-secondary uppercase tracking-wider mt-1">Operacional</div>
                            </div>
                        </div>
                        <p className="text-[11px] text-secondary text-center px-4 italic leading-relaxed">
                            Dados baseados na escala ordinária ativa para o mês de {currentMonth}.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ProgressBar = ({ label, value, total, color }: { label: string; value: number; total: number; color: string }) => {
    const percent = (value / total) * 100 || 0;
    return (
        <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
                <span className="text-secondary font-bold uppercase">{label}</span>
                <span className="text-foreground font-mono tabular-nums font-semibold">{value} ({percent.toFixed(1)}%)</span>
            </div>
            <div className="w-full h-2 bg-elevated rounded-full overflow-hidden border border-border/50">
                <div
                    className={`h-full ${color} transition-all duration-500`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
};
