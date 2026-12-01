import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Calendar, List, Plus, Trash2, Search, Save, RotateCcw, Copy } from 'lucide-react';
import { Person, MonthlyRoster, ServiceBlock, RosterLine, RosterAssignment, RosterRole, P1Vacation, P1Absence } from '../../types';
import { parseISO, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { AlertCircle, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';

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
    saveRoster,
    loadRoster,
    getPreviousMonthISO
}: OrdinaryScheduleViewProps) => {

    const [searchState, setSearchState] = useState<{
        blockId: string;
        lineId: string;
        assignmentId: string;
        field: 'warName' | 'matricula';
        query: string
    } | null>(null);

    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
    const editorRef = useRef<HTMLDivElement>(null);
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_p1;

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
        const ids = activeRoster.services.flatMap(s => s.roster_lines.flatMap(l => l.assignments))
            .map(a => a.personnel_id)
            .filter((id): id is string => id !== null);
        return new Set(ids);
    }, [activeRoster]);

    const searchResults = useMemo(() => {
        if (!searchState || !searchState.query) return [];
        const lowerQuery = searchState.query.toLowerCase();

        return personnel.filter(p => {
            const matchesQuery = p.war_name.toLowerCase().includes(lowerQuery) || p.id_number.includes(lowerQuery);
            if (!matchesQuery) return false;

            // Na escala de oficiais, permitimos qualquer um (pode estar no expediente e no oficial)
            if (activeType === 'OFICIAIS') return true;

            // Para outras escalas, mantemos a restrição original
            return !assignedPersonnelIds.has(p.id);
        }).slice(0, 5);
    }, [searchState, personnel, assignedPersonnelIds]);

    const handleCreateNewRoster = () => {
        setActiveRoster({ id: currentMonth, services: [] });
        setIsDirty(true);
    };

    const handleCopyFromPrevious = async () => {
        const prevISO = getPreviousMonthISO(currentMonth);
        const prevRoster = await loadRoster(prevISO);

        if (!prevRoster || prevRoster.services.length === 0) {
            alert("Nenhuma escala encontrada no mês anterior.");
            return;
        }

        const [year, month] = currentMonth.split('-').map(Number);
        const daysInCurrentMonth = new Date(year, month, 0).getDate();

        const [pYear, pMonth] = prevISO.split('-').map(Number);
        const daysInPrevMonth = new Date(pYear, pMonth, 0).getDate();

        const projectDays = (daysStr: string, pattern: string, totalLines: number): string => {
            const prevDays = daysStr.split(',').map(d => parseInt(d.trim())).filter(d => !isNaN(d)).sort((a, b) => a - b);
            if (prevDays.length === 0) return "";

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
            let isStandard = true;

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
                isStandard = false;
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
                        id: String(Date.now() + Math.random())
                    }))
                }))
            }))
        };

        setActiveRoster(newRoster);
        setIsDirty(true);
    };

    const handleAddServiceBlock = () => {
        const newBlock: ServiceBlock = {
            id: String(Date.now()),
            roster_id: currentMonth,
            type: activeType,
            title: activeType === 'EXPEDIENTE' ? 'NOVA SEÇÃO / EXPEDIENTE' :
                activeType === 'OFICIAIS' ? 'NOVA SUPERVISÃO / OFICIAIS' : 'NOVO PELOTÃO / SERVIÇO',
            shift_pattern: activeType === 'EXPEDIENTE' ? 'EXP' :
                activeType === 'OFICIAIS' ? 'DIÁRIO' : '24/72',
            shift_time: activeType === 'EXPEDIENTE' ? '07h00 às 15h00' :
                activeType === 'OFICIAIS' ? '08h00 às 08h00' : '07h00 as 07h00',
            sort_order: (activeRoster?.services.length || 0),
            roster_lines: []
        };
        setActiveRoster(prev => prev ? { ...prev, services: [...prev.services, newBlock] } : { id: currentMonth, services: [newBlock] });
        setIsDirty(true);
    };

    const updateServiceBlock = (blockId: string, updater: (block: ServiceBlock) => ServiceBlock) => {
        setActiveRoster(prev => prev ? {
            ...prev,
            services: prev.services.map(s => s.id === blockId ? updater(s) : s)
        } : null);
        setIsDirty(true);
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
                days: days,
                assignments: []
            };
            updateServiceBlock(blockId, service => ({
                ...service,
                shift_time: '07h00 às 15h00',
                roster_lines: [newLine]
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
                        { id: String(Date.now() + d + 200), line_id: lineId, personnel_id: null, role: '20h às 08h', sort_order: 1 }
                    ]
                });
            }
            updateServiceBlock(blockId, service => ({ ...service, roster_lines: newLines }));
            return;
        }

        // Padrões Operacionais
        const newLines: RosterLine[] = [];
        const [year, month] = currentMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        if (pattern === '24/72') {
            // 4 Equipes, Ciclo de 4 dias.
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                for (let d = 1 + team; d <= daysInMonth; d += 4) {
                    days.push(d);
                }
                newLines.push({
                    id: String(Date.now() + team),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: []
                });
            }
        } else if (pattern === '12/36') {
            // 12/36 gera 4 equipes para cobrir 24h. 
            // Equipe A: Dia 1, 3, 5... (07-19)
            // Equipe B: Dia 1, 3, 5... (19-07)
            // Equipe C: Dia 2, 4, 6... (07-19)
            // Equipe D: Dia 2, 4, 6... (19-07)
            const pairs = [
                { start: 1, role: '08h às 20h' as any },
                { start: 1, role: '20h às 08h' as any },
                { start: 2, role: '08h às 20h' as any },
                { start: 2, role: '20h às 08h' as any }
            ];
            pairs.forEach((p, idx) => {
                const days: number[] = [];
                for (let d = p.start; d <= daysInMonth; d += 2) {
                    days.push(d);
                }
                newLines.push({
                    id: String(Date.now() + idx),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: [{ id: String(Date.now() + idx + 100), line_id: String(0), personnel_id: null, role: p.role, sort_order: 0 }]
                });
            });
        } else if (pattern === '48/144') {
            // 4 Equipes, Ciclo de 8 dias (2 on, 6 off).
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                const startDay = 1 + (team * 2);
                for (let d = startDay; d <= daysInMonth; d += 8) {
                    days.push(d);
                    if (d + 1 <= daysInMonth) days.push(d + 1);
                }
                newLines.push({
                    id: String(Date.now() + team),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: []
                });
            }
        } else if (pattern === '72/216') {
            // 4 Equipes, Ciclo de 12 dias (3 on, 9 off).
            for (let team = 0; team < 4; team++) {
                const days: number[] = [];
                const startDay = 1 + (team * 3);
                for (let d = startDay; d <= daysInMonth; d += 12) {
                    days.push(d);
                    if (d + 1 <= daysInMonth) days.push(d + 1);
                    if (d + 2 <= daysInMonth) days.push(d + 2);
                }
                newLines.push({
                    id: String(Date.now() + team),
                    block_id: String(blockId),
                    days: days.join(','),
                    assignments: []
                });
            }
        }

        updateServiceBlock(blockId, service => ({ ...service, roster_lines: newLines }));
    };

    const handleAddAssignment = (blockId: string, lineId: string) => {
        const newAssignment: RosterAssignment = {
            id: String(Date.now()),
            line_id: lineId,
            personnel_id: null,
            role: '',
            sort_order: 0
        };
        updateServiceBlock(blockId, service => ({
            ...service,
            roster_lines: service.roster_lines.map(l => l.id === lineId ? { ...l, assignments: [...l.assignments, newAssignment] } : l)
        }));
    };

    const handleSelectPersonnel = (blockId: string, lineId: string, assignmentId: string, p: Person) => {
        setActiveRoster(prev => {
            if (!prev) return null;
            return {
                ...prev,
                services: prev.services.map(s => s.id === blockId ? {
                    ...s,
                    roster_lines: s.roster_lines.map(l => l.id === lineId ? {
                        ...l,
                        assignments: l.assignments.map(a => a.id === assignmentId ? {
                            ...a,
                            personnel_id: p.id,
                            rank: p.rank,
                            matricula: p.id_number,
                            war_name: p.war_name
                        } : a)
                    } : l)
                } : s)
            };
        });
        setSearchState(null);
        setIsDirty(true);
    };

    const handleSave = async () => {
        if (!activeRoster) return;
        setSaveStatus('saving');
        const success = await saveRoster(activeRoster);
        if (success) {
            setSaveStatus('saved');
            setTimeout(() => setSaveStatus('idle'), 2000);
        } else {
            setSaveStatus('idle');
            alert("Erro ao salvar a escala.");
        }
    };

    if (loading) return <div className="flex items-center justify-center h-full"><RotateCcw className="animate-spin text-primary" /></div>;

    const filteredServices = activeRoster?.services.filter(s => s.type === activeType) || [];

    return (
        <div ref={editorRef} className="space-y-6 h-full flex flex-col animate-fade-in">
            <header className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-foreground uppercase tracking-tight">Escalas Ordinárias</h2>
                    <p className="text-secondary text-sm">Organize as equipes e plantões fixos do mês <span className="text-primary font-bold">{currentMonth}</span>.</p>
                </div>
                <div className="flex gap-2">
                    <div className="flex bg-elevated p-1 rounded-lg mr-4 border border-border">
                        <button
                            onClick={() => setActiveType('OPERACIONAL')}
                            className={cn(
                                "px-4 py-1.5 rounded-md text-[11px] font-bold transition-all uppercase tracking-wider",
                                activeType === 'OPERACIONAL' ? "bg-primary text-white shadow-lg" : "text-secondary hover:text-foreground"
                            )}
                        >
                            Operacional
                        </button>
                        <button
                            onClick={() => setActiveType('EXPEDIENTE')}
                            className={cn(
                                "px-4 py-1.5 rounded-md text-[11px] font-bold transition-all uppercase tracking-wider",
                                activeType === 'EXPEDIENTE' ? "bg-primary text-white shadow-lg" : "text-secondary hover:text-foreground"
                            )}
                        >
                            Expediente
                        </button>
                        <button
                            onClick={() => setActiveType('OFICIAIS')}
                            className={cn(
                                "px-4 py-1.5 rounded-md text-[11px] font-bold transition-all uppercase tracking-wider",
                                activeType === 'OFICIAIS' ? "bg-primary text-white shadow-lg" : "text-secondary hover:text-foreground"
                            )}
                        >
                            Oficiais
                        </button>
                    </div>
                    {activeRoster && canEdit && (
                        <button
                            onClick={handleSave}
                            disabled={!isDirty || saveStatus === 'saving'}
                            className={cn(
                                "btn-primary flex items-center gap-2 px-6",
                                !isDirty && "opacity-50 cursor-not-allowed",
                                saveStatus === 'saved' && "bg-success hover:bg-success"
                            )}
                        >
                            {saveStatus === 'saving' ? <RotateCcw size={16} className="animate-spin" /> :
                                saveStatus === 'saved' ? <Save size={16} /> : <Save size={16} />}
                            {saveStatus === 'saving' ? 'Salvando...' : saveStatus === 'saved' ? 'Salvo!' : 'Salvar Escala'}
                        </button>
                    )}
                </div>
            </header>

            <div className="flex-1 overflow-y-auto pr-2 space-y-8">
                {!activeRoster ? (
                    <div className="bg-sidebar border border-dashed border-border rounded-xl flex flex-col items-center justify-center p-12 text-center">
                        <List className="text-primary/20 mb-4" size={48} />
                        <h3 className="text-xl font-bold text-foreground mb-2">Mês sem Escala Planejada</h3>
                        <p className="text-secondary max-w-md mx-auto mb-6">
                            Você pode iniciar uma nova escala do zero ou tentar copiar a base do mês anterior para manter a continuidade.
                        </p>
                        {canEdit && (
                            <div className="flex gap-3">
                                <button onClick={handleCreateNewRoster} className="btn-primary flex items-center gap-2">
                                    <Plus size={16} />
                                    Iniciar Nova Escala
                                </button>
                                <button onClick={handleCopyFromPrevious} className="bg-surface hover:bg-surface/80 text-foreground px-4 py-2 rounded-lg flex items-center gap-2 transition-all">
                                    <Copy size={16} />
                                    Gerar a partir do Mês Anterior
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-8">
                        {filteredServices.length === 0 ? (
                            <div className="bg-sidebar border border-dashed border-border rounded-xl flex flex-col items-center justify-center p-12 text-center">
                                <Plus className="text-primary/20 mb-4" size={48} />
                                <h3 className="text-xl font-bold text-foreground mb-2">Nenhum Serviço em {activeType}</h3>
                                <p className="text-secondary max-w-md mx-auto mb-6">
                                    Adicione blocos de serviço para começar a montar sua escala de {activeType.toLowerCase()}.
                                </p>
                                {canEdit && (
                                    <button onClick={handleAddServiceBlock} className="btn-primary flex items-center gap-2">
                                        <Plus size={16} />
                                        Adicionar {activeType === 'OPERACIONAL' ? 'Pelotão' :
                                            activeType === 'OFICIAIS' ? 'Escala de Oficiais' : 'Seção'}
                                    </button>
                                )}
                            </div>
                        ) : (
                            filteredServices.map(block => (
                                <div key={block.id} className="bg-sidebar border border-border rounded-xl shadow-lg overflow-hidden transition-all hover:border-primary/30">
                                    <div className="bg-elevated p-4 border-b border-border flex flex-col md:flex-row items-center justify-between gap-4">
                                        <div className="flex-1 w-full">
                                            <input
                                                value={block.title}
                                                onChange={e => updateServiceBlock(block.id, b => ({ ...b, title: e.target.value.toUpperCase() }))}
                                                disabled={!canEdit}
                                                className="bg-transparent border-none text-foreground font-bold text-lg focus:outline-none focus:ring-1 focus:ring-primary/30 rounded px-2 w-full uppercase disabled:opacity-70"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={block.shift_pattern}
                                                onChange={e => updateServiceBlock(block.id, b => ({ ...b, shift_pattern: e.target.value }))}
                                                disabled={!canEdit}
                                                className="bg-surface text-secondary text-xs border-none rounded p-1.5 focus:ring-1 focus:ring-primary/30 disabled:opacity-70 appearance-none text-center"
                                            >
                                                {SHIFT_PATTERNS.map(p => <option key={p} value={p}>{p}</option>)}
                                            </select>
                                            <input
                                                value={block.shift_time}
                                                onChange={e => updateServiceBlock(block.id, b => ({ ...b, shift_time: e.target.value }))}
                                                disabled={!canEdit}
                                                className="bg-surface text-secondary text-xs border-none rounded p-1.5 w-32 text-center focus:ring-1 focus:ring-primary/30 disabled:opacity-70"
                                            />
                                            {canEdit && (
                                                <button
                                                    onClick={async () => {
                                                        if (await confirm('Deseja excluir este serviço?')) {
                                                            setActiveRoster(prev => prev ? {
                                                                ...prev,
                                                                services: prev.services.filter(s => s.id !== block.id)
                                                            } : null);
                                                            setIsDirty(true);
                                                        }
                                                    }}
                                                    className="text-danger hover:bg-danger/10 p-2 rounded-lg transition-colors"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="p-4 space-y-4">
                                        {block.roster_lines.map(line => (
                                            <div key={line.id} className="bg-surface/30 rounded-lg border border-border/50 overflow-hidden">
                                                <div className="bg-surface p-2 border-b border-border/50 flex items-center gap-3">
                                                    <span className="text-[10px] font-bold text-primary uppercase min-w-[30px]">DIAS:</span>
                                                    <input
                                                        value={line.days}
                                                        onChange={e => updateServiceBlock(block.id, b => ({
                                                            ...b,
                                                            roster_lines: b.roster_lines.map(l => l.id === line.id ? { ...l, days: e.target.value } : l)
                                                        }))}
                                                        disabled={!canEdit}
                                                        className="flex-1 bg-transparent border-none text-sm font-mono text-foreground focus:outline-none focus:ring-0 disabled:opacity-70"
                                                        placeholder="Ex: 1, 5, 9, 13..."
                                                    />
                                                </div>
                                                <div className="p-2 space-y-2">
                                                    {line.assignments.map(assign => {
                                                        const status = getPersonnelStatusOnLine(assign.personnel_id, line.days);
                                                        return (
                                                            <div key={assign.id} className={cn(
                                                                "grid grid-cols-12 gap-2 group transition-all",
                                                                status && "bg-danger/5 border border-danger/20 rounded-lg p-1 -mx-1"
                                                            )}>
                                                                <div className="col-span-2 bg-background border border-border/30 rounded px-2 py-1.5 text-[11px] text-secondary">
                                                                    {assign.rank || <span className="opacity-30">GRAD</span>}
                                                                </div>
                                                                <div className="col-span-3 relative">
                                                                    <input
                                                                        placeholder="Matrícula"
                                                                        value={searchState?.assignmentId === assign.id && searchState.field === 'matricula' ? searchState.query : assign.matricula || ''}
                                                                        onFocus={() => { if (canEdit) setSearchState({ blockId: block.id, lineId: line.id, assignmentId: assign.id, field: 'matricula', query: assign.matricula || '' })}}
                                                                        onChange={e => setSearchState(s => s ? { ...s, query: e.target.value } : null)}
                                                                        readOnly={!canEdit}
                                                                        className="w-full bg-background border border-border/30 rounded px-2 py-1.5 text-[11px] text-foreground focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-70 read-only:cursor-default"
                                                                    />
                                                                </div>
                                                                <div className="col-span-4 relative">
                                                                    <input
                                                                        placeholder="Policial..."
                                                                        value={searchState?.assignmentId === assign.id && searchState.field === 'warName' ? searchState.query : assign.war_name || ''}
                                                                        onFocus={() => { if (canEdit) setSearchState({ blockId: block.id, lineId: line.id, assignmentId: assign.id, field: 'warName', query: assign.war_name || '' })}}
                                                                        onChange={e => setSearchState(s => s ? { ...s, query: e.target.value } : null)}
                                                                        readOnly={!canEdit}
                                                                        className="w-full bg-background border border-border/30 rounded px-2 py-1.5 text-[11px] text-foreground focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-70 read-only:cursor-default"
                                                                    />
                                                                    {status && (
                                                                        <div className={cn(
                                                                            "absolute -top-6 right-0 text-[9px] font-bold flex items-center gap-1 bg-sidebar border border-border px-1.5 py-0.5 rounded shadow-sm z-10 animate-pulse",
                                                                            status.color
                                                                        )}>
                                                                            {status.icon}
                                                                            {status.type}
                                                                        </div>
                                                                    )}
                                                                    {searchState?.assignmentId === assign.id && searchResults.length > 0 && canEdit && (
                                                                        <div className="absolute top-full left-0 w-full bg-sidebar border border-border rounded-lg mt-1 z-50 shadow-2xl overflow-hidden divide-y divide-border">
                                                                            {searchResults.map(p => (
                                                                                <div
                                                                                    key={p.id}
                                                                                    onClick={() => handleSelectPersonnel(block.id, line.id, assign.id, p)}
                                                                                    className="px-3 py-2 hover:bg-primary/10 cursor-pointer flex flex-col gap-0.5"
                                                                                >
                                                                                    <span className="text-[11px] font-bold text-foreground">{p.rank} {p.war_name}</span>
                                                                                    <span className="text-[10px] text-secondary font-mono">{p.id_number}</span>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                <div className="col-span-2">
                                                                    <select
                                                                        value={assign.role}
                                                                        onChange={e => updateServiceBlock(block.id, b => ({
                                                                            ...b,
                                                                            roster_lines: b.roster_lines.map(l => l.id === line.id ? {
                                                                                ...l,
                                                                                assignments: l.assignments.map(a => a.id === assign.id ? { ...a, role: e.target.value as RosterRole } : a)
                                                                            } : l)
                                                                        }))}
                                                                        disabled={!canEdit}
                                                                        className="w-full bg-background border border-border/30 rounded px-1 py-1.5 text-[10px] text-secondary font-bold uppercase focus:outline-none focus:border-primary/50 disabled:opacity-70 appearance-none text-center"
                                                                    >
                                                                        <option value="">FUNÇÃO</option>
                                                                        <option value="CMD">CMD</option>
                                                                        <option value="MOTORISTA">MOT</option>
                                                                        <option value="PATRULHEIRO">PAT</option>
                                                                        <option value="GUARDA">GUA</option>
                                                                        <option value="PERMANÊNCIA">PER</option>
                                                                        <option value="EXPED">EXP</option>
                                                                        <option value="FISCAL">FISCAL</option>
                                                                        <option value="RONDA">RONDA</option>
                                                                        <option value="08h às 20h">08h às 20h</option>
                                                                        <option value="20h às 08h">20h às 08h</option>
                                                                        <option value="08h às 08h">08h às 08h</option>
                                                                    </select>
                                                                </div>
                                                                <div className="col-span-1 flex items-center justify-center">
                                                                    {canEdit && (
                                                                        <button
                                                                            onClick={() => updateServiceBlock(block.id, b => ({
                                                                                ...b,
                                                                                roster_lines: b.roster_lines.map(l => l.id === line.id ? {
                                                                                    ...l,
                                                                                    assignments: l.assignments.filter(a => a.id !== assign.id)
                                                                                } : l)
                                                                            }))}
                                                                            className="text-secondary opacity-20 group-hover:opacity-100 hover:text-danger p-1 transition-all"
                                                                        >
                                                                            <Trash2 size={12} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => handleAddAssignment(block.id, line.id)}
                                                            className="w-full text-center text-[10px] text-secondary hover:text-foreground py-1.5 border border-dashed border-border/50 rounded hover:bg-surface/50 transition-all font-bold uppercase"
                                                        >
                                                            + Adicionar Policial
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                        {block.roster_lines.length === 0 && (
                                            <div className="text-center py-4">
                                                <button
                                                    onClick={() => handleGenerateStandardLines(block.id, block.shift_pattern)}
                                                    className="btn-primary-outline text-[11px] py-1.5 px-4"
                                                >
                                                    Gerar Linhas Padrão ({block.shift_pattern})
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}

                        {canEdit && (
                            <div className="flex justify-center pb-12">
                                <button
                                    onClick={handleAddServiceBlock}
                                    className="bg-sidebar border border-border text-foreground px-8 py-3 rounded-xl flex items-center gap-2 hover:bg-surface transition-all shadow-lg font-bold"
                                >
                                    <Plus size={18} />
                                    Adicionar {activeType === 'OPERACIONAL' ? 'Novo Pelotão / Serviço' :
                                        activeType === 'OFICIAIS' ? 'Nova Supervisão / Oficiais' : 'Nova Seção / Expediente'}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
