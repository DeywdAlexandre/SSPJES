import { Users, Calendar, List, Award, Briefcase, Map, Clock, ShieldCheck, UserMinus, ChevronRight } from 'lucide-react';
import { Person, P1Vacation, P1Absence } from '../../types';
import { startOfDay, parseISO, endOfDay } from 'date-fns';

interface DashboardViewProps {
    personnelCount: number;
    personnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string;
    onImportComplete: () => void;
    onNavigate: (tab: string, subTab?: string) => void;
}

export const DashboardView = ({
    personnel,
    vacations,
    absences,
    currentMonth,
    onNavigate
}: DashboardViewProps) => {

    const [year, month] = currentMonth.split('-').map(Number);
    const monthStart = startOfDay(parseISO(`${currentMonth}-01`));
    const monthEnd = endOfDay(parseISO(`${currentMonth}-31`));

    // Estatísticas de Prontidão (Mesma lógica da P1)
    const stats = personnel.reduce((acc, p) => {
        acc.total++;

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
    }, { total: 0, ready: 0, vacation: 0, absent: 0 });

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <header className="flex justify-between items-end">
                <div>
                    <h2 className="text-3xl font-black text-white tracking-tight">RESUMO OPERACIONAL</h2>
                    <p className="text-secondary text-sm font-medium">Status geral do efetivo e escalas para <span className="text-primary uppercase">{currentMonth}</span></p>
                </div>
            </header>

            {/* Métricas de Prontidão */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon={<Users size={20} className="text-blue-400" />}
                    label="Efetivo Total"
                    value={stats.total}
                    color="border-blue-500/20 bg-blue-500/5"
                />
                <StatCard
                    icon={<ShieldCheck size={20} className="text-emerald-400" />}
                    label="Prontos"
                    value={stats.ready}
                    color="border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
                />
                <StatCard
                    icon={<Clock size={20} className="text-amber-400" />}
                    label="Em Férias"
                    value={stats.vacation}
                    color="border-amber-500/20 bg-amber-500/5 text-amber-400"
                />
                <StatCard
                    icon={<UserMinus size={20} className="text-rose-400" />}
                    label="Afastados"
                    value={stats.absent}
                    color="border-rose-500/20 bg-rose-500/5 text-rose-400"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Grupo P1 */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                        <Award size={18} className="text-primary" />
                        <h3 className="text-sm font-black text-white uppercase tracking-widest">Sessão de Pessoal (P1)</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ShortcutCard
                            icon={<Users size={20} />}
                            title="Pecúlio (RH)"
                            desc="Gestão completa do efetivo e dados pessoais."
                            onClick={() => onNavigate('personnel', 'peculio')}
                        />
                        <ShortcutCard
                            icon={<Calendar size={20} />}
                            title="Plano de Férias"
                            desc="Escalonação anual de férias do pessoal."
                            onClick={() => onNavigate('personnel', 'vacations')}
                        />
                        <ShortcutCard
                            icon={<UserMinus size={20} />}
                            title="Afastados"
                            desc="Controle de licenças, LTS e outros afastamentos."
                            onClick={() => onNavigate('personnel', 'absences')}
                        />
                        <ShortcutCard
                            icon={<Users size={20} />}
                            title="Operacional"
                            desc="Escala operacional de rua (24/72)."
                            onClick={() => onNavigate('personnel', 'scales-operacional')}
                        />
                        <ShortcutCard
                            icon={<Briefcase size={20} />}
                            title="Expediente"
                            desc="Escala administrativa e seções."
                            onClick={() => onNavigate('personnel', 'scales-expediente')}
                        />
                        <ShortcutCard
                            icon={<ShieldCheck size={20} />}
                            title="Escala de Oficiais"
                            desc="Supervisão diária (Manhã/Noite)."
                            onClick={() => onNavigate('personnel', 'scales-oficiais')}
                        />
                    </div>
                </div>

                {/* Grupo PJES */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                        <Briefcase size={18} className="text-primary" />
                        <h3 className="text-sm font-black text-white uppercase tracking-widest">SS-PPGJ / PJES</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ShortcutCard
                            icon={<Map size={20} />}
                            title="Grade PJES"
                            desc="Visualização e edição da grade de 31 dias."
                            onClick={() => onNavigate('pjes', 'grade')}
                        />
                        <ShortcutCard
                            icon={<Award size={20} />}
                            title="Gestão de Cotas"
                            desc="Distribuição e controle de cotas mensais."
                            onClick={() => onNavigate('pjes', 'quotas')}
                        />
                    </div>

                    <div className="mt-8 p-6 bg-primary/5 border border-primary/20 rounded-2xl relative overflow-hidden group">
                        <div className="relative z-10">
                            <h4 className="text-white font-bold mb-1">Módulo de Inteligência</h4>
                            <p className="text-secondary text-xs leading-relaxed max-w-[200px]">
                                Selecione um atalho ao lado para gerenciar as atividades da unidade.
                            </p>
                        </div>
                        <ShieldCheck size={80} className="absolute -right-4 -bottom-4 text-primary/10 group-hover:text-primary/20 transition-colors" />
                    </div>
                </div>
            </div>
        </div>
    );
};

const StatCard = ({ icon, label, value, color }: any) => (
    <div className={`p-5 rounded-2xl border ${color} shadow-sm backdrop-blur-sm transition-transform hover:scale-[1.02]`}>
        <div className="flex justify-between items-center mb-3">
            <div className="p-2 bg-surface rounded-xl border border-border/50">{icon}</div>
            <span className="text-2xl font-black tracking-tight">{value}</span>
        </div>
        <div className="text-[10px] font-black text-secondary uppercase tracking-[0.2em]">{label}</div>
    </div>
);

const ShortcutCard = ({ icon, title, desc, onClick }: any) => (
    <button
        onClick={onClick}
        className="flex items-start gap-4 p-4 bg-sidebar border border-border rounded-2xl text-left hover:border-primary/50 hover:bg-surface/50 transition-all group"
    >
        <div className="p-3 bg-surface rounded-xl text-secondary group-hover:text-primary transition-colors border border-border/50">
            {icon}
        </div>
        <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-0.5">
                <h4 className="text-sm font-bold text-white group-hover:text-primary transition-colors truncate">{title}</h4>
                <ChevronRight size={14} className="text-secondary opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
            </div>
            <p className="text-[10px] text-secondary leading-normal line-clamp-2">{desc}</p>
        </div>
    </button>
);
