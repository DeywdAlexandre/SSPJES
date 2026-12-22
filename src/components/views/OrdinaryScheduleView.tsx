import { useState, useMemo, useEffect, useRef } from 'react';
import { Calendar, List, Plus, Save, RotateCcw, Copy, AlertCircle, Clock, Check, Cloud } from 'lucide-react';
import { Person, MonthlyRoster, ServiceBlock, RosterLine, RosterAssignment, P1Vacation, P1Absence } from '../../types';
import { parseISO, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { confirmDialog, toast } from '../../lib/feedback';
import { ServiceBlockCard, OrdinarySearchState } from './ordinary/ServiceBlockCard';
import type { RosterSaveStatus } from '../../hooks/useOrdinarySchedules';

interface OrdinaryScheduleViewProps {
    personnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string; // YYYY-MM
    activeRoster: MonthlyRoster | null;
    setActiveRoster: (roster: MonthlyRoster | ((prev: MonthlyRoster | null) => MonthlyRoster | null) | null) => void;
    activeType: 'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS';
    setActiveType: (type: 'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS') => void;
    loading: boolean;
    isDirty: boolean;
    setIsDirty: (dirty: boolean) => void;
    saveStatus?: RosterSaveStatus;
    lastSavedAt?: Date | null;
    saveRoster: (roster: MonthlyRoster) => Promise<boolean>;
    loadRoster: (iso?: string) => Promise<MonthlyRoster | null>;
    getPreviousMonthISO: (iso: string) => string;
}

const SHIFT_PATTERNS = ['24/72', '12/36', '48/144', '72/216', 'EXP', 'DIÁRIO', '1/7', '1/15', '1/30'];

export const OrdinaryScheduleView = ({
    personnel,
    vacations,
    absences,
    currentMonth,
    activeRoster,
    setActiveRoster,
    activeType,
    setActiveType,
    loading,
    isDirty,
    setIsDirty,
    saveStatus = 'idle',
    lastSavedAt = null,
    saveRoster,
    loadRoster,
    getPreviousMonthISO,
}: OrdinaryScheduleViewProps) => {
    const [searchState, setSearchState] = useState<OrdinarySearchState | null>(null);
    const prevSaveStatusRef = useRef<RosterSaveStatus>(saveStatus);
    const editorRef = useRef<HTMLDivElement>(null);
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('p1-roster');

    useEffect(() => {
        if (saveStatus === 'error' && prevSaveStatusRef.current !== 'error') {
            toast.error('Falha no salvamento automático. Clique em "Salvar Escala" para tentar novamente.');
        }
        prevSaveStatusRef.current = saveStatus;
    }, [saveStatus]);

    // Fechar busca ao clicar fora
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (editorRef.current && !editorRef.current.contains(event.target as Node)) {
                setSearchState(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const getPersonnelStatusOnLine = (personId: string | null, daysStr: string) => {
        if (!personId) return null;
        const [year, month] = currentMonth.split('-').map(Number);
        const days = daysStr.split(',').map(d => parseInt(d.trim())).filter(d => !isNaN(d));

        // 1. Verificar Férias no mês
        const hasVacation = vacations.some(v => v.personnel_id === personId && v.month === month && v.year === year);
        if (hasVacation) return { type: 'FÉRIAS', color: 'text-warning', icon: <Clock size={12} /> };

        // 2. Verificar Afastamentos nos dias específicos
        for (const day of days) {
            const checkDate = new Date(year, month - 1, day);
            const activeAbsence = absences.find(a => {
                if (a.personnel_id !== personId) return false;
                const start = startOfDay(parseISO(a.start_date));
                const end = a.end_date ? endOfDay(parseISO(a.end_date)) : null;
                return isWithinInterval(checkDate, { start, end: end || new Date(2100, 0, 1) });
            });
            if (activeAbsence) return { type: activeAbsence.type, color: 'text-danger', icon: <AlertCircle size={12} /> };
        }

        return null;
    };

    const assignedPersonnelIds = useMemo(() => {
        if (!activeRoster) return new Set<string>();
        const ids = activeRoster.services
            .flatMap(s => s.roster_lines.flatMap(l => l.assignments))
            .map(a => a.personnel_id)
            .filter((id): id is string => id !== null);
        return new Set(ids);
    }, [activeRoster]);

    const searchResults = useMemo(() => {
        if (!searchState || !searchState.query) return [];
        const lowerQuery = searchState.query.toLowerCase();

        return personnel.filter(p => {
            const matchesQuery =
                p.war_name.toLowerCase().includes(lowerQuery) ||
                (p.full_name || '').toLowerCase().includes(lowerQuery) ||
                p.id_number.toLowerCase().includes(lowerQuery) ||
                p.rank.toLowerCase().includes(lowerQuery);
            if (!matchesQuery) return false;

            // Na escala de oficiais, permitimos qualquer um (pode estar no expediente e no oficial)
            if (activeType === 'OFICIAIS') return true;

            // Para outras escalas, mantemos a restrição original
            return !assignedPersonnelIds.has(p.id);
        }).slice(0, 6);
    }, [searchState, personnel, assignedPersonnelIds, activeType]);

    const handleCreateNewRoster = () => {
        setActiveRoster({ id: currentMonth, services: [] });
        setIsDirty(true);
    };

    const handleCopyFromPrevious = async () => {
        const prevISO = getPreviousMonthISO(currentMonth);
        const prevRoster = await loadRoster(prevISO);

        if (!prevRoster || prevRoster.services.length === 0) {
            toast.info('Nenhuma escala encontrada no mês anterior.');
            return;
        }

        const [year, month] = currentMonth.split('-').map(Number);
        const daysInCurrentMonth = new Date(year, month, 0).getDate();

        const [pYear, pMonth] = prevISO.split('-').map(Number);
        const daysInPrevMonth = new Date(pYear, pMonth, 0).getDate();

        const projectDays = (daysStr: string, pattern: string, totalLines: number): string => {
            const prevDays = daysStr.split(',').map(d => parseInt(d.trim())).filter(d => !isNaN(d)).sort((a, b) => a - b);
            if (prevDays.length === 0) return '';

            if (pattern === 'EXP') {
                const businessDays: number[] = [];
                for (let d = 1; d <= daysInCurrentMonth; d++) {
                    const date = new Date(year, month - 1, d);
                    const dow = date.getDay(); // 0 = Sun, 6 = Sat
                    if (dow !== 0 && dow !== 6) businessDays.push(d);
                }
                return businessDays.join(',');
            }

            let cycle = 4; // Def padrão
            let blockDays = 1;

            if (pattern === '12/36') { cycle = 2; blockDays = 1; }
            else if (pattern === '48/144') { cycle = 8; blockDays = 2; }
            else if (pattern === '72/216') { cycle = 12; blockDays = 3; }
            else if (pattern === 'DIÁRIO') { cycle = 1; blockDays = 1; }
            else if (pattern === '1/7') { cycle = 7; blockDays = 1; }
            else if (pattern === '1/15') { cycle = 15; blockDays = 1; }
            else if (pattern === '1/30') { cycle = 30; blockDays = 1; }
            else {
                // Se o padrão não for reconhecido, tentamos usar o número de linhas como ciclo
                // (Escala Rodízio: 1 por dia)
                cycle = totalLines > 0 ? totalLines : 4;
                blockDays = 1;
            }

            // Encontrar o início do último bloco trabalhado no mês anterior
            let lastBlockStart = prevDays[0];
            for (let i = 1; i < prevDays.length; i++) {
                if (prevDays[i] > prevDays[i - 1] + 1) {
                    lastBlockStart = prevDays[i];
                }
            }

            const newDays: number[] = [];

            // 1. Verificar se o último bloco do mês anterior transborda para o atual
            const overflow = (lastBlockStart + blockDays - 1) - daysInPrevMonth;
            if (overflow > 0) {
                for (let d = 1; d <= overflow; d++) {
                    if (d <= daysInCurrentMonth) newDays.push(d);
                }
            }

            // 2. Projetar os próximos blocos completos
            const nextBlockStartInPrev = lastBlockStart + cycle;
            let firstDayInCurrent = nextBlockStartInPrev - daysInPrevMonth;

            // Avançar o ciclo até entrar no mês atual
            while (firstDayInCurrent <= 0) {
                firstDayInCurrent += cycle;
            }

            for (let d = firstDayInCurrent; d <= daysInCurrentMonth; d += cycle) {
                for (let b = 0; b < blockDays; b++) {
                    if (d + b <= daysInCurrentMonth) {
                        newDays.push(d + b);
                    }
                }
            }

            return Array.from(new Set(newDays)).sort((a, b) => a - b).join(',');
        };

        const newRoster: MonthlyRoster = {
            id: currentMonth,
            services: prevRoster.services.map(s => ({
                ...s,
                id: String(Date.now() + Math.random()),
                roster_id: currentMonth,
                roster_lines: s.roster_lines.map(l => ({
                    ...l,
                    id: String(Date.now() + Math.random()),
                    days: projectDays(l.days, s.shift_pattern, s.roster_lines.length),
                    assignments: l.assignments.map(a => ({
                        ...a,
                        id: String(Date.now() + Math.random()),
                    })),
                })),
            })),
        };

        setActiveRoster(newRoster);
        setIsDirty(true);
    };

    const handleAddServiceBlock = () => {
        const newBlock: ServiceBlock = {
            id: String(Date.now()),
            roster_id: currentMonth,
            type: activeType,
            title: activeType === 'EXPEDIENTE'
                ? 'NOVA SEÇÃO / EXPEDIENTE'
                : activeType === 'OFICIAIS'
                    ? 'NOVA SUPERVISÃO / OFICIAIS'
                    : 'NOVO PELOTÃO / SERVIÇO',
            shift_pattern: activeType === 'EXPEDIENTE' ? 'EXP' : activeType === 'OFICIAIS' ? 'DIÁRIO' : '24/72',
            shift_time: activeType === 'EXPEDIENTE' ? '07h00 às 15h00' : activeType === 'OFICIAIS' ? '08h00 às 08h00' : '07h00 as 07h00',
            sort_order: activeRoster?.services.length || 0,
            roster_lines: [],
        };
        setActiveRoster(prev => (prev ? { ...prev, services: [...prev.services, newBlock] } : { id: currentMonth, services: [newBlock] }));
        setIsDirty(true);
    };

    const updateServiceBlock = (blockId: string, updater: (block: ServiceBlock) => ServiceBlock) => {
        setActiveRoster(prev => (prev ? {
            ...prev,
            services: prev.services.map(s => (s.id === blockId ? updater(s) : s)),
        } : null));
        setIsDirty(true);
    };

    const handleDeleteServiceBlock = async (blockId: string) => {
        const confirmed = await confirmDialog({
            title: 'Excluir Serviço da Escala',
            message: 'Deseja excluir este serviço?',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (confirmed) {
            setActiveRoster(prev => (prev ? {
                ...prev,
                services: prev.services.filter(s => s.id !== blockId),
            } : null));
            setIsDirty(true);
        }
    };

    const handleAddLine = (blockId: string) => {
        const newLine: RosterLine = {
            id: String(Date.now() + Math.random()),
            block_id: String(blockId),
            days: '',
            assignments: [],
        };
        updateServiceBlock(blockId, service => ({
            ...service,
            roster_lines: [...service.roster_lines, newLine],
        }));
    };

    const getBusinessDays = (iso: string) => {
        const [year, month] = iso.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();
        const businessDays: number[] = [];

        for (let d = 1; d <= daysInMonth; d++) {
            const date = new Date(year, month - 1, d);
            const dayOfWeek = date.getDay();
            if (dayOfWeek >= 1 && dayOfWeek <= 5) {
                businessDays.push(d);
            }
        }
        return businessDays.join(',');
    };

    const handleGenerateStandardLines = (blockId: string, pattern: string) => {
        if (pattern === 'EXP') {
            const days = getBusinessDays(currentMonth);
            const newLine: RosterLine = {
                id: String(Date.now()),
                block_id: String(blockId),
                days,
                assignments: [],
            };
            updateServiceBlock(blockId, service => ({
                ...service,
                shift_time: '07h00 às 15h00',
                roster_lines: [newLine],
            }));
            return;
        }

        if (pattern === 'DIÁRIO') {
            const [year, month] = currentMonth.split('-').map(Number);
            const daysInMonth = new Date(year, month, 0).getDate();
            const newLines: RosterLine[] = [];

            for (let d = 1; d <= daysInMonth; d++) {
                const lineId = String(Date.now() + d);
                newLines.push({
                    id: lineId,
                    block_id: String(blockId),
                    days: d.toString(),
                    assignments: [
                        { id: String(Date.now() + d + 100), line_id: lineId, personnel_id: null, role: '08h às 20h', sort_order: 0 },
                        { id: String(Date.now() + d + 200), line_id: lineId, personnel_id: null, role: '20h às 08h', sort_order: 1 },
                    ],
                });
            }
            updateServiceBlock(blockId, service => ({ ...service, roster_lines: newLines }));
            return;
        }

        // Padrões Operacionais
        const newLines: RosterLine[] = [];
        const [year, month] = currentMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();
        const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        if (pattern === '24/72') {
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                for (let d = 1 + team; d <= daysInMonth; d += 4) {
                    days.push(d);
                }
                newLines.push({
                    id: uid(),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: [],
                });
            }
        } else if (pattern === '12/36') {
            const pairs = [
                { start: 1, role: '08h às 20h' as any },
                { start: 1, role: '20h às 08h' as any },
                { start: 2, role: '08h às 20h' as any },
                { start: 2, role: '20h às 08h' as any },
            ];
            pairs.forEach((p) => {
                const days: number[] = [];
                for (let d = p.start; d <= daysInMonth; d += 2) {
                    days.push(d);
                }
                const lineId = uid();
                newLines.push({
                    id: lineId,
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: [{ id: uid(), line_id: lineId, personnel_id: null, role: p.role, sort_order: 0 }],
                });
            });
        } else if (pattern === '48/144') {
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                const startDay = 1 + team * 2;
                for (let d = startDay; d <= daysInMonth; d += 8) {
                    days.push(d);
                    if (d + 1 <= daysInMonth) days.push(d + 1);
                }
                newLines.push({
                    id: uid(),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: [],
                });
            }
        } else if (pattern === '72/216') {
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                const startDay = 1 + team * 3;
                for (let d = startDay; d <= daysInMonth; d += 12) {
                    days.push(d);
                    if (d + 1 <= daysInMonth) days.push(d + 1);
                    if (d + 2 <= daysInMonth) days.push(d + 2);
                }
                newLines.push({
                    id: uid(),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: [],
                });
            }
        }

        updateServiceBlock(blockId, service => ({ ...service, roster_lines: newLines }));
    };

    const handleAddAssignment = (blockId: string, lineId: string) => {
        updateServiceBlock(blockId, service => ({
            ...service,
            roster_lines: service.roster_lines.map(l => {
                if (l.id !== lineId) return l;
                const newAssignment: RosterAssignment = {
                    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                    line_id: lineId,
                    personnel_id: null,
                    role: '',
                    sort_order: l.assignments.length,
                };
                return { ...l, assignments: [...l.assignments, newAssignment] };
            }),
        }));
    };

    const handleSelectPersonnel = (blockId: string, lineId: string, assignmentId: string, p: Person) => {
        setActiveRoster(prev => {
            if (!prev) return null;
            return {
                ...prev,
                services: prev.services.map(s => (s.id === blockId ? {
                    ...s,
                    roster_lines: s.roster_lines.map(l => (l.id === lineId ? {
                        ...l,
                        assignments: l.assignments.map(a => (a.id === assignmentId ? {
                            ...a,
                            personnel_id: p.id,
                            rank: p.rank,
                            matricula: p.id_number,
                            war_name: p.war_name,
                        } : a)),
                    } : l)),
                } : s)),
            };
        });
        setSearchState(null);
        setIsDirty(true);
    };

    const handleSave = async () => {
        if (!activeRoster) return;
        const success = await saveRoster(activeRoster);
        if (success) {
            toast.success('Escala salva com sucesso!');
        } else {
            toast.error('Erro ao salvar a escala.');
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full">
                <RotateCcw className="animate-spin text-primary" />
            </div>
        );
    }

    const filteredServices = activeRoster?.services.filter(s => s.type === activeType) || [];

    return (
        <div ref={editorRef} className="space-y-6 h-full flex flex-col animate-fade-in">
            <PageHeader
                icon={<Calendar size={22} />}
                title="Escalas Ordinárias"
                badge={currentMonth}
                subtitle={
                    <>
                        Organize as equipes e plantões fixos do mês{' '}
                        <span className="text-primary font-bold">{currentMonth}</span>.
                    </>
                }
                actions={
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex bg-elevated border border-border rounded-xl p-0.5">
                            {(['OPERACIONAL', 'EXPEDIENTE', 'OFICIAIS'] as const).map(type => (
                                <button
                                    key={type}
                                    onClick={() => setActiveType(type)}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all uppercase tracking-wide cursor-pointer',
                                        activeType === type
                                            ? 'bg-primary text-white shadow-2xs'
                                            : 'text-secondary hover:text-foreground'
                                    )}
                                >
                                    {type === 'OPERACIONAL' ? 'Operacional' : type === 'EXPEDIENTE' ? 'Expediente' : 'Oficiais'}
                                </button>
                            ))}
                        </div>

                        {activeRoster && canEdit && (
                            <>
                                <span
                                    className={cn(
                                        'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold',
                                        saveStatus === 'error'
                                            ? 'border-danger/30 bg-danger/10 text-danger'
                                            : saveStatus === 'saving'
                                            ? 'border-primary/25 bg-primary/10 text-primary'
                                            : saveStatus === 'saved' && !isDirty
                                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-500'
                                            : 'border-border bg-elevated text-secondary'
                                    )}
                                    title="As alterações nas Escalas Ordinárias são salvas automaticamente."
                                >
                                    {saveStatus === 'saving' ? (
                                        <>
                                            <RotateCcw size={13} className="animate-spin shrink-0" />
                                            <span>Salvando...</span>
                                        </>
                                    ) : saveStatus === 'error' ? (
                                        <>
                                            <AlertCircle size={13} className="shrink-0" />
                                            <span>Erro ao salvar</span>
                                        </>
                                    ) : isDirty ? (
                                        <>
                                            <Clock size={13} className="shrink-0" />
                                            <span>Salvando em instantes...</span>
                                        </>
                                    ) : saveStatus === 'saved' ? (
                                        <>
                                            <Check size={13} className="shrink-0" />
                                            <span>
                                                Salvo automaticamente
                                                {lastSavedAt
                                                    ? ` às ${lastSavedAt.toLocaleTimeString('pt-BR', {
                                                          hour: '2-digit',
                                                          minute: '2-digit',
                                                      })}`
                                                    : ''}
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <Cloud size={13} className="shrink-0" />
                                            <span>Auto-save ativo</span>
                                        </>
                                    )}
                                </span>

                                <button
                                    onClick={handleAddServiceBlock}
                                    className="btn-secondary text-xs py-2 px-3"
                                >
                                    <Plus size={15} />
                                    Novo Serviço
                                </button>

                                <button
                                    onClick={handleSave}
                                    disabled={saveStatus === 'saving'}
                                    className={cn(
                                        saveStatus === 'error' ? 'btn-primary' : 'btn-secondary',
                                        'text-xs py-2 px-4'
                                    )}
                                    title="Salvar imediatamente (opcional — o salvamento automático já está ativo)"
                                >
                                    {saveStatus === 'saving' ? (
                                        <RotateCcw size={15} className="animate-spin" />
                                    ) : (
                                        <Save size={15} />
                                    )}
                                    {saveStatus === 'saving' ? 'Salvando...' : 'Salvar Escala'}
                                </button>
                            </>
                        )}
                    </div>
                }
            />

            <div className="flex-1 overflow-y-auto pr-1 space-y-6">
                {!activeRoster ? (
                    <div className="card-panel border-dashed flex flex-col items-center justify-center p-12 text-center">
                        <List className="text-primary/25 mb-4" size={48} />
                        <h3 className="text-xl font-bold text-foreground mb-2">Mês sem Escala Planejada</h3>
                        <p className="text-secondary max-w-md mx-auto mb-6 text-sm">
                            Você pode iniciar uma nova escala do zero ou tentar copiar a base do mês anterior para manter a continuidade.
                        </p>
                        {canEdit && (
                            <div className="flex flex-wrap justify-center gap-3">
                                <button onClick={handleCreateNewRoster} className="btn-primary">
                                    <Plus size={16} />
                                    Iniciar Nova Escala
                                </button>
                                <button onClick={handleCopyFromPrevious} className="btn-secondary">
                                    <Copy size={16} />
                                    Gerar a partir do Mês Anterior
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {filteredServices.length === 0 ? (
                            <div className="card-panel border-dashed flex flex-col items-center justify-center p-12 text-center">
                                <Plus className="text-primary/25 mb-4" size={48} />
                                <h3 className="text-xl font-bold text-foreground mb-2">
                                    Nenhum Serviço em {activeType}
                                </h3>
                                <p className="text-secondary max-w-md mx-auto mb-6 text-sm">
                                    Adicione blocos de serviço para começar a montar sua escala de {activeType.toLowerCase()}.
                                </p>
                                {canEdit && (
                                    <button onClick={handleAddServiceBlock} className="btn-primary">
                                        <Plus size={16} />
                                        Adicionar{' '}
                                        {activeType === 'OPERACIONAL'
                                            ? 'Pelotão'
                                            : activeType === 'OFICIAIS'
                                                ? 'Escala de Oficiais'
                                                : 'Seção'}
                                    </button>
                                )}
                            </div>
                        ) : (
                            filteredServices.map(block => (
                                <ServiceBlockCard
                                    key={block.id}
                                    block={block}
                                    shiftPatterns={SHIFT_PATTERNS}
                                    canEdit={canEdit}
                                    searchState={searchState}
                                    searchResults={searchResults}
                                    setSearchState={setSearchState}
                                    getPersonnelStatusOnLine={getPersonnelStatusOnLine}
                                    onUpdateBlock={updateServiceBlock}
                                    onDeleteBlock={handleDeleteServiceBlock}
                                    onAddLine={handleAddLine}
                                    onAddAssignment={handleAddAssignment}
                                    onSelectPersonnel={handleSelectPersonnel}
                                    onGenerateStandardLines={handleGenerateStandardLines}
                                />
                            ))
                        )}

                        {canEdit && (
                            <div className="flex justify-center pb-10">
                                <button
                                    onClick={handleAddServiceBlock}
                                    className="btn-secondary px-6 py-2.5"
                                >
                                    <Plus size={17} />
                                    Adicionar{' '}
                                    {activeType === 'OPERACIONAL'
                                        ? 'Novo Pelotão / Serviço'
                                        : activeType === 'OFICIAIS'
                                            ? 'Nova Supervisão / Oficiais'
                                            : 'Nova Seção / Expediente'}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
