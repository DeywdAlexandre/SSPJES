import React, { useEffect, useState } from 'react';
import { ShiftType, DiariaType, MonthlyRoster, DriverRequirement, normalizeDriverRequirement } from '../../types';
import { Shield, Truck, Calendar, Settings, ChevronRight, Check, Coins, Plus, Pencil, Trash2, Copy } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { DiariaTypeModal } from '../DiariaTypeModal';
import { ModalityTargetGroupCard } from './pjes/ModalityTargetGroupCard';
import { ImportModalitiesModal } from './pjes/ImportModalitiesModal';
import { formatMonthIsoLabel, getPreviousMonthIso } from '../../logic/monthlyModalities';

interface PjesModalitiesViewProps {
    currentMonth: string;
    shiftTypes: ShiftType[];
    onReloadShiftTypes?: () => Promise<void>;
    activeRoster?: MonthlyRoster | null;
    onUpdateRules: (id: string, updates: Partial<ShiftType>) => Promise<void>;
    onDeleteShiftType: (id: string) => Promise<void> | void;
    setEditingShift: (st: ShiftType | null) => void;
    setShowShiftModal: (show: boolean) => void;
    diariaData: {
        diariaTypes: DiariaType[];
        loadDiariaTypes?: () => Promise<void>;
        handleUpdateDiariaRules: (id: string, updates: Partial<DiariaType>) => Promise<void>;
        handleAddDiariaType: (name: string, abbreviation: string, color: string, start?: string, end?: string) => Promise<void>;
        handleUpdateDiariaType: (id: string, name: string, abbreviation: string, color: string, start?: string, end?: string) => Promise<void>;
        handleDeleteDiariaType: (id: string) => Promise<void>;
    };
}

export const PjesModalitiesView = ({
    currentMonth,
    shiftTypes,
    onReloadShiftTypes,
    activeRoster = null,
    onUpdateRules,
    onDeleteShiftType,
    setEditingShift,
    setShowShiftModal,
    diariaData,
}: PjesModalitiesViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-modalities');
    // selectedKey will be 'shift-{id}' or 'diaria-{id}'
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [showDiariaModal, setShowDiariaModal] = useState(false);
    const [editingDiaria, setEditingDiaria] = useState<DiariaType | null>(null);
    const [showImportModal, setShowImportModal] = useState(false);

    useEffect(() => {
        setSelectedKey(null);
    }, [currentMonth]);

    const monthLabel = formatMonthIsoLabel(currentMonth);
    const prevMonthLabel = formatMonthIsoLabel(getPreviousMonthIso(currentMonth));
    const isMonthEmpty = shiftTypes.length === 0 && diariaData.diariaTypes.length === 0;

    const isShift = selectedKey?.startsWith('shift-');
    const isDiaria = selectedKey?.startsWith('diaria-');
    const selectedId = selectedKey ? selectedKey.replace(/^(shift|diaria)-/, '') : null;

    const selectedType = isShift
        ? shiftTypes.find(st => st.id === selectedId)
        : diariaData.diariaTypes.find(dt => dt.id === selectedId);

    const handleUpdate = async (updates: any) => {
        if (!canEdit) return;
        if (!selectedId) return;
        if (isShift) {
            await onUpdateRules(selectedId, updates);
        } else {
            await diariaData.handleUpdateDiariaRules(selectedId, updates);
        }
    };

    const DAYS = [
        { id: 0, label: 'Dom' }, { id: 1, label: 'Seg' }, { id: 2, label: 'Ter' },
        { id: 3, label: 'Qua' }, { id: 4, label: 'Qui' }, { id: 5, label: 'Sex' },
        { id: 6, label: 'Sáb' }
    ];

    const toggleDay = (dayId: number, currentMask: string | undefined) => {
        const mask = currentMask ? currentMask.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6];
        let newMask: number[];

        if (mask.includes(dayId)) {
            newMask = mask.filter(d => d !== dayId);
        } else {
            newMask = [...mask, dayId].sort((a, b) => a - b);
        }

        return newMask.join(',');
    };

    const openNewShift = () => {
        setEditingShift(null);
        setShowShiftModal(true);
    };

    const openNewDiaria = () => {
        setEditingDiaria(null);
        setShowDiariaModal(true);
    };

    const openEditSelected = () => {
        if (!selectedType) return;
        if (isShift) {
            setEditingShift(selectedType as ShiftType);
            setShowShiftModal(true);
        } else {
            setEditingDiaria(selectedType as DiariaType);
            setShowDiariaModal(true);
        }
    };

    const handleDeleteSelected = async () => {
        if (!selectedType) return;
        if (isShift) {
            await onDeleteShiftType(selectedType.id);
        } else {
            await diariaData.handleDeleteDiariaType(selectedType.id);
        }
    };

    return (
        <div className="space-y-6 flex flex-col h-full animate-fade-in">
            <PageHeader
                icon={<Settings size={22} />}
                title="Modalidades & Regras"
                badge={monthLabel}
                subtitle="Configurações independentes por mês: horários, máscara de dias, efetivo por turno, motorista e grupo-alvo."
                actions={
                    canEdit ? (
                        <>
                            <button
                                type="button"
                                onClick={() => setShowImportModal(true)}
                                className="btn-secondary border-primary/40 text-primary hover:bg-primary/10"
                            >
                                <Copy size={15} />
                                Trazer de outro mês
                            </button>
                            <button
                                type="button"
                                onClick={openNewDiaria}
                                className="btn-secondary border-amber-500/30 hover:border-amber-500/60"
                            >
                                <Coins size={15} className="text-amber-500" />
                                Nova Diária
                            </button>
                            <button
                                type="button"
                                onClick={openNewShift}
                                className="btn-primary"
                            >
                                <Plus size={16} />
                                Nova Modalidade PJES
                            </button>
                        </>
                    ) : undefined
                }
            />

            {isMonthEmpty && canEdit && (
                <div className="card-panel border border-primary/35 bg-primary/[0.07] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 max-w-2xl">
                        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                            <Copy size={17} className="text-primary" />
                            Nenhuma modalidade configurada em {monthLabel}
                        </h3>
                        <p className="text-xs text-secondary leading-relaxed">
                            As modalidades agora são vinculadas ao mês para preservar históricos e permitir regras diferentes a cada ciclo. Você pode importar seletivamente as modalidades de <strong>{prevMonthLabel}</strong> (datas específicas virão zeradas para revisão).
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowImportModal(true)}
                        className="btn-primary shrink-0 px-5 py-2.5 text-xs font-bold shadow-md"
                    >
                        <Copy size={15} />
                        Trazer de {prevMonthLabel}
                    </button>
                </div>
            )}

            <div className="flex flex-col lg:flex-row gap-5 flex-1 min-h-0">
                {/* Left List */}
                <div className="w-full lg:w-80 xl:w-96 card-panel flex flex-col overflow-hidden shrink-0 max-h-[360px] lg:max-h-none">
                    <header className="p-4 bg-elevated/60 border-b border-border">
                        <h3 className="font-bold text-foreground uppercase tracking-wider text-xs flex items-center gap-2">
                            <Settings size={15} className="text-primary" />
                            Modalidades (Regras)
                        </h3>
                    </header>
                    <div className="flex-1 overflow-y-auto p-3 space-y-4">
                        {/* Seção PJES */}
                        <div className="space-y-1.5">
                            <div className="px-2 py-1 flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold text-secondary uppercase tracking-widest flex items-center gap-1.5">
                                    <Shield size={11} className="text-primary" /> Plantões Extras (PJES)
                                </span>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={openNewShift}
                                        className="text-[10px] font-bold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <Plus size={11} /> Nova
                                    </button>
                                )}
                            </div>
                            {shiftTypes.length === 0 ? (
                                <div className="p-3 rounded-lg border border-dashed border-border text-center text-xs text-secondary">
                                    Nenhuma modalidade PJES cadastrada.
                                </div>
                            ) : (
                                shiftTypes.map(st => (
                                    <button
                                        key={`shift-${st.id}`}
                                        onClick={() => setSelectedKey(`shift-${st.id}`)}
                                        className={cn(
                                            "w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between group cursor-pointer",
                                            selectedKey === `shift-${st.id}`
                                                ? "bg-primary/10 border-primary/60"
                                                : "bg-elevated/60 border-border hover:bg-surface-hover hover:border-primary/40"
                                        )}
                                    >
                                        <div className="min-w-0">
                                            <div className="font-bold text-foreground text-sm truncate">{st.name}</div>
                                            <div className="text-[10px] text-secondary font-mono">{st.abbreviation} • {st.start_time}-{st.end_time}</div>
                                        </div>
                                        <ChevronRight size={16} className={cn("text-secondary shrink-0", selectedKey === `shift-${st.id}` && "text-primary")} />
                                    </button>
                                ))
                            )}
                        </div>

                        {/* Divisor Visual */}
                        <div className="h-px bg-border mx-1" />

                        {/* Seção DIÁRIAS */}
                        <div className="space-y-1.5">
                            <div className="px-2 py-1 flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest flex items-center gap-1.5">
                                    <Coins size={11} /> Modalidades de Diárias
                                </span>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={openNewDiaria}
                                        className="text-[10px] font-bold text-amber-500 hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <Plus size={11} /> Nova
                                    </button>
                                )}
                            </div>
                            {diariaData.diariaTypes.length === 0 ? (
                                <div className="p-3 rounded-lg border border-dashed border-border text-center text-xs text-secondary">
                                    Nenhuma diária cadastrada.
                                </div>
                            ) : (
                                diariaData.diariaTypes.map(dt => (
                                    <button
                                        key={`diaria-${dt.id}`}
                                        onClick={() => setSelectedKey(`diaria-${dt.id}`)}
                                        className={cn(
                                            "w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between group cursor-pointer",
                                            selectedKey === `diaria-${dt.id}`
                                                ? "bg-amber-500/10 border-amber-500/60"
                                                : "bg-elevated/60 border-border hover:bg-surface-hover hover:border-amber-500/40"
                                        )}
                                    >
                                        <div className="min-w-0">
                                            <div className="font-bold text-foreground text-sm truncate">{dt.name}</div>
                                            <div className="text-[10px] text-secondary font-mono">{dt.abbreviation} • {dt.start_time || '00:00'}-{dt.end_time || '23:59'}</div>
                                        </div>
                                        <ChevronRight size={16} className={cn("text-secondary shrink-0", selectedKey === `diaria-${dt.id}` && "text-amber-500")} />
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Config Area */}
                <div className="flex-1 card-panel flex flex-col overflow-hidden relative min-w-0">
                    {!selectedType ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-secondary p-10 text-center space-y-4">
                            <Settings size={44} className="opacity-35" />
                            <div className="space-y-1 max-w-sm">
                                <p className="text-sm font-semibold text-foreground">
                                    Selecione uma modalidade ao lado
                                </p>
                                <p className="text-xs text-secondary leading-relaxed">
                                    Clique em qualquer modalidade para editar nome, sigla, horários, dias e metas, ou crie uma nova abaixo.
                                </p>
                            </div>
                            {canEdit && (
                                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                                    <button type="button" onClick={openNewShift} className="btn-primary text-xs">
                                        <Plus size={14} />
                                        Nova Modalidade PJES
                                    </button>
                                    <button type="button" onClick={openNewDiaria} className="btn-secondary text-xs">
                                        <Coins size={14} className="text-amber-500" />
                                        Nova Diária
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col h-full">
                            <header className={cn(
                                "p-5 sm:p-6 border-b border-border bg-elevated/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                                isDiaria && "border-b-amber-500/25"
                            )}>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-3 mb-1">
                                        <h2 className="text-xl font-bold text-foreground">{selectedType.name}</h2>
                                        <span className={cn(
                                            "text-xs bg-elevated border border-border px-2.5 py-0.5 rounded-md font-mono font-bold",
                                            isDiaria ? "text-amber-500 border-amber-500/30" : "text-primary border-primary/25"
                                        )}>
                                            {selectedType.abbreviation}
                                        </span>
                                    </div>
                                    <p className="text-sm text-secondary">
                                        {isDiaria
                                            ? "Regras de controle e auto-geração para diárias administrativas ou operacionais."
                                            : "Defina as regras automáticas para geração de escala desta modalidade de PJES."}
                                    </p>
                                </div>
                                {canEdit && (
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={openEditSelected}
                                            className="btn-secondary text-xs py-1.5 px-3"
                                            title="Editar nome, abreviação e horário"
                                        >
                                            <Pencil size={14} />
                                            Editar Dados
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDeleteSelected}
                                            className="btn-secondary text-xs py-1.5 px-3 text-danger hover:bg-danger/10 hover:border-danger/30"
                                            title="Excluir modalidade"
                                        >
                                            <Trash2 size={14} />
                                            Excluir
                                        </button>
                                    </div>
                                )}
                            </header>

                            <div className="flex-1 p-5 sm:p-8 overflow-y-auto space-y-8">

                                {/* Horários */}
                                <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-[11px] font-bold text-secondary uppercase tracking-wider px-1 block">Horário de Início</label>
                                        <input
                                            type="time"
                                            disabled={!canEdit}
                                            className="input-field w-full font-mono"
                                            value={selectedType.start_time || ''}
                                            onChange={(e) => handleUpdate({ start_time: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[11px] font-bold text-secondary uppercase tracking-wider px-1 block">Horário de Término</label>
                                        <input
                                            type="time"
                                            disabled={!canEdit}
                                            className="input-field w-full font-mono"
                                            value={selectedType.end_time || ''}
                                            onChange={(e) => handleUpdate({ end_time: e.target.value })}
                                        />
                                    </div>
                                </section>

                                {/* 1. Dias de Aplicação */}
                                <section className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                            <Calendar size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                            Máscara de Dias
                                        </div>
                                        <div className="flex bg-elevated border border-border p-1 rounded-lg">
                                            <button
                                                onClick={() => handleUpdate({ specific_days: null })}
                                                disabled={!canEdit}
                                                className={cn(
                                                    "px-3 py-1 text-[10px] uppercase font-bold rounded transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                                    !selectedType.specific_days ? (isDiaria ? "bg-amber-500 text-white shadow-sm" : "bg-primary text-white shadow-sm") : "text-secondary hover:text-foreground"
                                                )}
                                            >
                                                Semanal
                                            </button>
                                            <button
                                                onClick={() => handleUpdate({ specific_days: selectedType.specific_days || "1" })}
                                                disabled={!canEdit}
                                                className={cn(
                                                    "px-3 py-1 text-[10px] uppercase font-bold rounded transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                                    selectedType.specific_days ? (isDiaria ? "bg-amber-500 text-white shadow-sm" : "bg-primary text-white shadow-sm") : "text-secondary hover:text-foreground"
                                                )}
                                            >
                                                Mensal (Específico)
                                            </button>
                                        </div>
                                    </div>

                                    <div className="p-4 bg-elevated/60 rounded-xl border border-border">
                                        {!selectedType.specific_days ? (
                                            <>
                                                <p className="text-xs text-secondary mb-4">Selecione os dias da semana em que esta escala ocorre.</p>
                                                <div className="flex gap-2 flex-wrap">
                                                    {DAYS.map(day => {
                                                        const mask = selectedType.days_mask || "0,1,2,3,4,5,6";
                                                        const isActive = mask.includes(String(day.id));
                                                        return (
                                                            <button
                                                                key={day.id}
                                                                disabled={!canEdit}
                                                                onClick={() => handleUpdate({
                                                                    days_mask: toggleDay(day.id, selectedType.days_mask)
                                                                })}
                                                                className={cn(
                                                                    "w-11 h-10 rounded-lg border flex items-center justify-center text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                                                    isActive
                                                                        ? (isDiaria ? "bg-amber-500 text-white border-amber-500" : "bg-primary text-white border-primary")
                                                                        : "bg-surface text-secondary border-border hover:border-primary/50 hover:text-foreground"
                                                                )}
                                                            >
                                                                {day.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <div className="mt-4 flex flex-wrap gap-2">
                                                    <button
                                                        onClick={() => handleUpdate({ days_mask: "1,2,3,4,5" })}
                                                        disabled={!canEdit}
                                                        className="text-[11px] font-medium bg-elevated border border-border px-3 py-1.5 rounded-lg hover:bg-surface-hover hover:text-foreground text-secondary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                    >
                                                        Apenas Dias Úteis
                                                    </button>
                                                    <button
                                                        onClick={() => handleUpdate({ days_mask: "0,6" })}
                                                        disabled={!canEdit}
                                                        className="text-[11px] font-medium bg-elevated border border-border px-3 py-1.5 rounded-lg hover:bg-surface-hover hover:text-foreground text-secondary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                    >
                                                        Apenas FDS
                                                    </button>
                                                    <button
                                                        onClick={() => handleUpdate({ days_mask: "0,1,2,3,4,5,6" })}
                                                        disabled={!canEdit}
                                                        className="text-[11px] font-medium bg-elevated border border-border px-3 py-1.5 rounded-lg hover:bg-surface-hover hover:text-foreground text-secondary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                    >
                                                        Todos os Dias
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <p className="text-xs text-secondary mb-4">Selecione os dias do mês (1-31) em que haverá escala.</p>
                                                <div className="grid grid-cols-7 gap-2">
                                                    {Array.from({ length: 31 }, (_, i) => i + 1).map(day => {
                                                        const specific = (selectedType.specific_days || '')
                                                            .split(',')
                                                            .map(s => parseInt(s.trim(), 10))
                                                            .filter(n => !isNaN(n) && n > 0);
                                                        const isActive = specific.includes(day);
                                                        return (
                                                            <button
                                                                key={day}
                                                                disabled={!canEdit}
                                                                onClick={() => {
                                                                    let newSpecific;
                                                                    if (isActive) {
                                                                        newSpecific = specific.filter(d => d !== day);
                                                                    } else {
                                                                        newSpecific = [...specific, day].sort((a, b) => a - b);
                                                                    }
                                                                    handleUpdate({ specific_days: newSpecific.length ? newSpecific.join(',') : null });
                                                                }}
                                                                className={cn(
                                                                    "h-8 rounded-lg border flex items-center justify-center text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                                                    isActive
                                                                        ? (isDiaria ? "bg-amber-500 text-white border-amber-500" : "bg-primary text-white border-primary")
                                                                        : "bg-surface text-secondary border-border hover:border-primary/50 hover:text-foreground"
                                                                )}
                                                            >
                                                                {day}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </section>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    {/* 2. Efetivo por Turno */}
                                    <section className="space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                            <Shield size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                            Efetivo (Meta PMs)
                                        </div>
                                        <div className="p-4 bg-elevated/60 rounded-xl border border-border min-h-[120px] flex flex-col justify-center">
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm text-secondary font-medium">Quantidade:</span>
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        disabled={!canEdit}
                                                        onClick={() => {
                                                            const current = selectedType.personnel_count || 1;
                                                            if (current > 1) handleUpdate({ personnel_count: current - 1 });
                                                        }}
                                                        className="btn-secondary !p-0 w-9 h-9 font-bold"
                                                    >
                                                        -
                                                    </button>
                                                    <span className="text-2xl font-bold font-mono tabular-nums text-foreground w-8 text-center">{selectedType.personnel_count || 1}</span>
                                                    <button
                                                        disabled={!canEdit}
                                                        onClick={() => {
                                                            const current = selectedType.personnel_count || 1;
                                                            handleUpdate({ personnel_count: current + 1 });
                                                        }}
                                                        className="btn-secondary !p-0 w-9 h-9 font-bold"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </section>

                                    {/* 3. Exigência de Motorista */}
                                    <section className="space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                            <Truck size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                            Exigência de Motorista
                                        </div>
                                        {(() => {
                                            const currentDriverMode = normalizeDriverRequirement(selectedType.requires_driver);
                                            const driverOptions: Array<{
                                                value: DriverRequirement;
                                                title: string;
                                                description: string;
                                            }> = [
                                                {
                                                    value: 0,
                                                    title: 'Não obrigatório',
                                                    description: 'Qualquer policial pode preencher.',
                                                },
                                                {
                                                    value: 1,
                                                    title: 'Pelo menos 1 motorista',
                                                    description: 'Viatura (4 rodas): garante 1 motorista; demais vagas livres.',
                                                },
                                                {
                                                    value: 2,
                                                    title: 'Todos motoristas',
                                                    description: 'Motos / equipes técnicas: todos os integrantes precisam ser motoristas.',
                                                },
                                            ];

                                            return (
                                                <div className="p-2.5 bg-elevated/60 rounded-xl border border-border space-y-1.5">
                                                    {driverOptions.map((opt) => {
                                                        const isSelected = currentDriverMode === opt.value;
                                                        return (
                                                            <button
                                                                key={opt.value}
                                                                type="button"
                                                                disabled={!canEdit}
                                                                onClick={() => handleUpdate({ requires_driver: opt.value })}
                                                                className={cn(
                                                                    "w-full text-left px-3 py-2.5 rounded-lg border flex items-start gap-3 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
                                                                    isSelected
                                                                        ? isDiaria
                                                                            ? "bg-amber-500/12 border-amber-500/60"
                                                                            : "bg-primary/12 border-primary/60"
                                                                        : "bg-surface/60 border-border hover:bg-surface-hover"
                                                                )}
                                                            >
                                                                <span
                                                                    className={cn(
                                                                        "mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors",
                                                                        isSelected
                                                                            ? isDiaria
                                                                                ? "bg-amber-500 border-amber-500 text-white"
                                                                                : "bg-primary border-primary text-white"
                                                                            : "border-secondary bg-surface"
                                                                    )}
                                                                >
                                                                    {isSelected && <Check size={10} />}
                                                                </span>
                                                                <div className="min-w-0 flex-1">
                                                                    <span
                                                                        className={cn(
                                                                            "block text-xs font-bold leading-tight",
                                                                            isSelected ? "text-foreground" : "text-secondary"
                                                                        )}
                                                                    >
                                                                        {opt.title}
                                                                    </span>
                                                                    <span className="block text-[11px] text-secondary mt-0.5 leading-snug">
                                                                        {opt.description}
                                                                    </span>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })()}
                                    </section>
                                </div>

                                {/* 4. Público-Alvo / Grupo da Escala */}
                                <ModalityTargetGroupCard
                                    targetGroupMode={selectedType.target_group_mode}
                                    targetGroup={selectedType.target_group}
                                    targetServiceTitles={selectedType.target_service_titles}
                                    activeRoster={activeRoster}
                                    isDiaria={Boolean(isDiaria)}
                                    canEdit={canEdit}
                                    onChange={(updates) => handleUpdate(updates)}
                                />

                                {/* 5. Teto Mensal de Diárias / Cotas */}
                                <section className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                            <Settings size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                            Teto de Verba / Cotas
                                        </div>
                                        <span className="badge-pill bg-elevated border border-border text-secondary">Mensal</span>
                                    </div>
                                    <div className="p-4 bg-elevated/60 rounded-xl border border-border">
                                        <div className="flex flex-wrap items-center justify-between gap-4">
                                            <div className="text-xs text-secondary max-w-md">
                                                Limite máximo de {isDiaria ? "diárias" : "cotas"} que o robô pode gerar para esta modalidade no mês.
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <input
                                                    type="number"
                                                    disabled={!canEdit}
                                                    className="input-field w-24 text-center font-bold font-mono tabular-nums"
                                                    value={selectedType.custom_quota_limit || 0}
                                                    onChange={(e) => handleUpdate({ custom_quota_limit: parseInt(e.target.value) || 0 })}
                                                />
                                                <span className="text-[10px] text-secondary mt-1">0 = Sem Limite</span>
                                            </div>
                                        </div>
                                    </div>
                                </section>

                            </div>
                        </div>
                    )}
                </div>
            </div>

            <DiariaTypeModal
                show={showDiariaModal}
                editingDiaria={editingDiaria}
                setShow={setShowDiariaModal}
                onSave={async (name, abbr, start, end) => {
                    if (editingDiaria) {
                        await diariaData.handleUpdateDiariaType(editingDiaria.id, name, abbr, '#f59e0b', start, end);
                    } else {
                        await diariaData.handleAddDiariaType(name, abbr, '#f59e0b', start, end);
                    }
                    setShowDiariaModal(false);
                    setEditingDiaria(null);
                }}
            />

            <ImportModalitiesModal
                isOpen={showImportModal}
                targetMonth={currentMonth}
                existingShiftTypes={shiftTypes}
                existingDiariaTypes={diariaData.diariaTypes}
                onClose={() => setShowImportModal(false)}
                onImported={async () => {
                    await Promise.all([
                        onReloadShiftTypes?.(),
                        diariaData.loadDiariaTypes?.(),
                    ]);
                }}
            />
        </div>
    );
};
