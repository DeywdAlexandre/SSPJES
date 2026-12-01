import React from 'react';
import {
    Users,
    Calendar,
    Award,
    Briefcase,
    Map,
    Clock,
    ShieldCheck,
    UserMinus,
    ChevronRight,
    FileText,
    DollarSign,
    Bot,
    Upload,
} from 'lucide-react';
import { Person, P1Vacation, P1Absence, TabType } from '../../types';
import { startOfDay, parseISO, endOfMonth, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { useTabs } from '../../context/TabContext';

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
    onNavigate,
}: DashboardViewProps) => {
    const { openTab } = useTabs();

    const [year, month] = currentMonth.split('-').map(Number);
    const monthStart = startOfDay(parseISO(`${currentMonth}-01`));
    const monthEnd = endOfMonth(monthStart);
    const monthLabel = format(monthStart, "MMMM 'de' yyyy", { locale: ptBR });

    const stats = personnel.reduce(
        (acc, p) => {
            acc.total++;
            const hasVacation = vacations.some(
                (v) => v.personnel_id === p.id && v.month === month && v.year === year
            );
            if (hasVacation) {
                acc.vacation++;
                return acc;
            }

            const activeAbsence = absences.find((a) => {
                if (a.personnel_id !== p.id) return false;
                const start = parseISO(a.start_date);
                const end = a.end_date ? parseISO(a.end_date) : null;
                return (
                    start.getTime() <= monthEnd.getTime() &&
                    (end ? end.getTime() >= monthStart.getTime() : true)
                );
            });

            if (activeAbsence) {
                acc.absent++;
                return acc;
            }

            acc.ready++;
            return acc;
        },
        { total: 0, ready: 0, vacation: 0, absent: 0 }
    );

    const readyRate = stats.total > 0 ? Math.round((stats.ready / stats.total) * 100) : 0;

    const go = (id: string, type: TabType, title: string, legacyTab?: string, legacySub?: string) => {
        if (legacyTab) onNavigate(legacyTab, legacySub);
        openTab({ id, type, title });
    };

    return (
        <div className="space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
            <PageHeader
                icon={<ShieldCheck size={22} />}
                title="Resumo Operacional"
                badge={monthLabel}
                subtitle="Panorama de prontidão do efetivo e atalhos diretos para os módulos da unidade."
                actions={
                    <button
                        onClick={() => go('p1-peculio', 'p1-peculio', 'Pecúlio (RH)', 'personnel', 'peculio')}
                        className="btn-primary"
                    >
                        <Users size={16} />
                        Gerenciar Efetivo
                    </button>
                }
            />

            {/* Empty-state notice for fresh Web session */}
            {stats.total === 0 && (
                <div className="card-panel p-5 border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/15 text-primary shrink-0">
                            <Upload size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-foreground">Base web pronta para iniciar</h3>
                            <p className="text-xs text-secondary mt-0.5 leading-relaxed">
                                Ainda não há policiais cadastrados neste navegador. Importe uma planilha CSV no Pecúlio ou restaure um backup JSON em Configurações.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            onClick={() => go('p1-peculio', 'p1-peculio', 'Pecúlio (RH)', 'personnel', 'peculio')}
                            className="btn-primary text-xs"
                        >
                            Ir para Pecúlio
                        </button>
                        <button
                            onClick={() => go('settings', 'settings', 'Configurações')}
                            className="btn-secondary text-xs"
                        >
                            Restaurar Backup
                        </button>
                    </div>
                </div>
            )}

            {/* Métricas de Prontidão */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon={<Users size={20} />}
                    label="Efetivo Total"
                    value={stats.total}
                    hint="Policiais ativos no Pecúlio"
                    tone="blue"
                />
                <StatCard
                    icon={<ShieldCheck size={20} />}
                    label="Prontos"
                    value={stats.ready}
                    hint={`${readyRate}% disponíveis no mês`}
                    tone="emerald"
                />
                <StatCard
                    icon={<Clock size={20} />}
                    label="Em Férias"
                    value={stats.vacation}
                    hint="Planejamento anual P1"
                    tone="amber"
                />
                <StatCard
                    icon={<UserMinus size={20} />}
                    label="Afastados"
                    value={stats.absent}
                    hint="LTS, RTS e licenças vigentes"
                    tone="rose"
                />
            </div>

            {/* Barra de Taxa de Prontidão */}
            {stats.total > 0 && (
                <div className="card-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="text-xs font-semibold uppercase tracking-wider text-secondary">
                            Índice de Prontidão do Efetivo
                        </div>
                        <div className="text-sm font-medium text-foreground mt-0.5">
                            <span className="font-mono font-bold text-emerald-500">{readyRate}%</span> da tropa apta para emprego ordinário e extra em{' '}
                            <span className="capitalize font-semibold">{monthLabel}</span>.
                        </div>
                    </div>
                    <div className="w-full sm:w-72 h-2.5 bg-surface-hover rounded-full overflow-hidden flex shrink-0 border border-border/60">
                        <div
                            className="bg-emerald-500 h-full transition-all duration-500"
                            style={{ width: `${(stats.ready / stats.total) * 100}%` }}
                            title={`Prontos: ${stats.ready}`}
                        />
                        <div
                            className="bg-amber-500 h-full transition-all duration-500"
                            style={{ width: `${(stats.vacation / stats.total) * 100}%` }}
                            title={`Férias: ${stats.vacation}`}
                        />
                        <div
                            className="bg-rose-500 h-full transition-all duration-500"
                            style={{ width: `${(stats.absent / stats.total) * 100}%` }}
                            title={`Afastados: ${stats.absent}`}
                        />
                    </div>
                </div>
            )}

            {/* Grade de Atalhos por Módulo */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Grupo P1 */}
                <section className="space-y-3">
                    <div className="flex items-center gap-2 px-1">
                        <Award size={16} className="text-primary" />
                        <h2 className="text-xs font-bold text-secondary uppercase tracking-widest">
                            Sessão de Pessoal (P1)
                        </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ShortcutCard
                            icon={<Users size={18} />}
                            title="Pecúlio (RH)"
                            desc="Cadastro mestre, edição e importação CSV."
                            onClick={() => go('p1-peculio', 'p1-peculio', 'Pecúlio (RH)', 'personnel', 'peculio')}
                        />
                        <ShortcutCard
                            icon={<Calendar size={18} />}
                            title="Plano de Férias"
                            desc="Escalonação anual de férias do efetivo."
                            onClick={() => go('p1-vacations', 'p1-vacations', 'Plano de Férias', 'personnel', 'vacations')}
                        />
                        <ShortcutCard
                            icon={<UserMinus size={18} />}
                            title="Afastamentos"
                            desc="Controle de licenças, LTS e RTS."
                            onClick={() => go('p1-absences', 'p1-absences', 'Afastados', 'personnel', 'absences')}
                        />
                        <ShortcutCard
                            icon={<ShieldCheck size={18} />}
                            title="Escala Operacional"
                            desc="Ordinária de rua (24/72) e ciclos."
                            onClick={() => go('p1-roster', 'p1-roster', 'Escalas P1', 'personnel', 'scales-operacional')}
                        />
                        <ShortcutCard
                            icon={<Briefcase size={18} />}
                            title="Expediente"
                            desc="Escala administrativa e seções."
                            onClick={() => go('p1-roster', 'p1-roster', 'Escalas P1', 'personnel', 'scales-expediente')}
                        />
                        <ShortcutCard
                            icon={<FileText size={18} />}
                            title="Boletins Internos (BI)"
                            desc="Geração das 4 partes e publicações."
                            onClick={() => go('boletim', 'boletim', 'Boletins Internos', 'publications', 'bulletins')}
                        />
                    </div>
                </section>

                {/* Grupo PJES, Operacional & Financeiro */}
                <section className="space-y-3">
                    <div className="flex items-center gap-2 px-1">
                        <Briefcase size={16} className="text-primary" />
                        <h2 className="text-xs font-bold text-secondary uppercase tracking-widest">
                            PJES, Diárias & Operações
                        </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ShortcutCard
                            icon={<Calendar size={18} />}
                            title="Grade PJES & Diárias"
                            desc="Escala mensal de 31 dias e conflitos."
                            onClick={() => go('pjes-grade', 'pjes-grade', 'Grade PJES', 'pjes', 'grade')}
                        />
                        <ShortcutCard
                            icon={<Users size={18} />}
                            title="Voluntários & Cotas"
                            desc="Habilitação mensal e tetos por policial."
                            onClick={() => go('pjes-volunteers', 'pjes-volunteers', 'Voluntários (Aptidão)', 'pjes', 'volunteers')}
                        />
                        <ShortcutCard
                            icon={<Bot size={18} />}
                            title="Regras do Robô"
                            desc="Heurísticas de folga, noite e localidade."
                            onClick={() => go('pjes-rules', 'pjes-rules', 'Regras de Escalonamento', 'pjes', 'rules')}
                        />
                        <ShortcutCard
                            icon={<Map size={18} />}
                            title="Mapa de Força"
                            desc="Efetivo diário cruzando P1, PJES e Diárias."
                            onClick={() => go('force-map', 'force-map', 'Mapa de Força', 'force-map')}
                        />
                        <ShortcutCard
                            icon={<DollarSign size={18} />}
                            title="Relatório Financeiro"
                            desc="Apuração de cotas PJES e Diárias."
                            onClick={() => go('financial', 'financial', 'Financeiro', 'reports', 'financial')}
                        />
                        <ShortcutCard
                            icon={<Award size={18} />}
                            title="Conferência de Cotas"
                            desc="Comparativo entre meta prevista e executada."
                            onClick={() => go('pjes-compliance', 'pjes-compliance', 'Conferência de Cotas', 'pjes', 'compliance')}
                        />
                    </div>
                </section>
            </div>
        </div>
    );
};

const ShortcutCard = ({ icon, title, desc, onClick }: any) => (
    <button
        onClick={onClick}
        className="card-panel p-4 flex items-start gap-3.5 text-left hover:border-primary/40 hover:bg-surface-hover/60 transition-all group cursor-pointer"
    >
        <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/15 group-hover:bg-primary group-hover:text-white transition-colors shrink-0">
            {icon}
        </div>
        <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                    {title}
                </h3>
                <ChevronRight
                    size={15}
                    className="text-secondary opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all shrink-0"
                />
            </div>
            <p className="text-xs text-secondary leading-relaxed mt-0.5 line-clamp-2">{desc}</p>
        </div>
    </button>
);
