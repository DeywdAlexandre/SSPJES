import React, { useState } from 'react';
import { ShiftType, DiariaType } from '../../types';
import { Shield, Truck, Calendar, Settings, ChevronRight, Check, Coins } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';

interface PjesModalitiesViewProps {
    shiftTypes: ShiftType[];
    onUpdateRules: (id: string, updates: Partial<ShiftType>) => Promise<void>;
    diariaData: {
        diariaTypes: DiariaType[];
        handleUpdateDiariaRules: (id: string, updates: Partial<DiariaType>) => Promise<void>;
    };
}

export const PjesModalitiesView = ({ shiftTypes, onUpdateRules, diariaData }: PjesModalitiesViewProps) => {
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_pjes;
    // selectedKey will be 'shift-{id}' or 'diaria-{id}'
    const [selectedKey, setSelectedKey] = useState<string | null>(null);

    const isShift = selectedKey?.startsWith('shift-');
    const isDiaria = selectedKey?.startsWith('diaria-');
    const selectedId = selectedKey ? selectedKey.split('-')[1] : null;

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

    return (
        <div className="flex h-full gap-6">
            {/* Left List */}
            <div className="w-1/3 bg-background border border-border rounded-xl flex flex-col overflow-hidden">
                <header className="p-4 bg-sidebar border-b border-border">
                    <h3 className="font-bold text-foreground uppercase tracking-wider text-sm flex items-center gap-2">
                        <Settings size={16} className="text-primary" />
                        Modalidades (Regras)
                    </h3>
                </header>
                <div className="flex-1 overflow-y-auto p-2 space-y-4">
                    {/* Seção PJES */}
                    <div className="space-y-1">
                        <div className="px-2 py-1 text-[10px] font-bold text-secondary uppercase tracking-widest flex items-center gap-2">
                            <Shield size={10} /> Plantões Extras (PJES)
                        </div>
                        {shiftTypes.map(st => (
                            <button
                                key={`shift-${st.id}`}
                                onClick={() => setSelectedKey(`shift-${st.id}`)}
                                className={cn(
                                    "w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between group",
                                    selectedKey === `shift-${st.id}`
                                        ? "bg-primary/10 border-primary/50"
                                        : "bg-sidebar border-transparent hover:bg-surface-hover hover:border-border"
                                )}
                            >
                                <div>
                                    <div className="font-bold text-foreground text-sm">{st.name}</div>
                                    <div className="text-[10px] text-secondary font-mono">{st.abbreviation} • {st.start_time}-{st.end_time}</div>
                                </div>
                                <ChevronRight size={16} className={cn("text-secondary", selectedKey === `shift-${st.id}` && "text-primary")} />
                            </button>
                        ))}
                    </div>

                    {/* Divisor Visual */}
                    <div className="h-px bg-border/50 mx-2" />

                    {/* Seção DIÁRIAS */}
                    <div className="space-y-1">
                        <div className="px-2 py-1 text-[10px] font-bold text-amber-500 uppercase tracking-widest flex items-center gap-2">
                            <Coins size={10} /> Modalidades de Diárias
                        </div>
                        {diariaData.diariaTypes.map(dt => (
                            <button
                                key={`diaria-${dt.id}`}
                                onClick={() => setSelectedKey(`diaria-${dt.id}`)}
                                className={cn(
                                    "w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between group",
                                    selectedKey === `diaria-${dt.id}`
                                        ? "bg-amber-500/10 border-amber-500/50"
                                        : "bg-sidebar border-transparent hover:bg-surface-hover hover:border-border"
                                )}
                            >
                                <div>
                                    <div className="font-bold text-foreground text-sm">{dt.name}</div>
                                    <div className="text-[10px] text-secondary font-mono">{dt.abbreviation} • {dt.start_time || '00:00'}-{dt.end_time || '23:59'}</div>
                                </div>
                                <ChevronRight size={16} className={cn("text-secondary", selectedKey === `diaria-${dt.id}` && "text-amber-500")} />
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Right Config Area */}
            <div className="flex-1 bg-background border border-border rounded-xl flex flex-col overflow-hidden relative">
                {!selectedType ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-secondary opacity-50 p-12 text-center">
                        <Settings size={48} className="mb-4" />
                        <p>Selecione uma modalidade ao lado para configurar suas regras.</p>
                    </div>
                ) : (
                    <div className="flex flex-col h-full">
                        <header className={cn(
                            "p-6 border-b border-border bg-sidebar",
                            isDiaria && "border-b-amber-500/20"
                        )}>
                            <div className="flex items-center gap-3 mb-1">
                                <h2 className="text-xl font-bold text-foreground">{selectedType.name}</h2>
                                <span className={cn(
                                    "text-xs bg-black/30 px-2 py-1 rounded font-mono font-bold",
                                    isDiaria ? "text-amber-500 underline decoration-amber-500/50" : "text-primary"
                                )}>
                                    {selectedType.abbreviation}
                                </span>
                            </div>
                            <p className="text-sm text-secondary">
                                {isDiaria
                                    ? "Regras de controle e auto-geração para diárias administrativas ou operacionais."
                                    : "Defina as regras automáticas para geração de escala desta modalidade de PJES."}
                            </p>
                        </header>

                        <div className="flex-1 p-8 overflow-y-auto space-y-8">

                            {/* Horários (Novo para Diárias, já existia implícito no PJES via Grade, mas aqui permitimos ver/editar regras de tempo) */}
                            <section className="grid grid-cols-2 gap-6">
                                <div className="space-y-3">
                                    <label className="text-[10px] font-bold text-secondary uppercase px-1">Horário de Início</label>
                                    <input
                                        type="text"
                                        placeholder="00:00"
                                        disabled={!canEdit}
                                        className="w-full bg-sidebar border border-border rounded-lg p-3 text-foreground focus:border-primary outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                        value={selectedType.start_time || ''}
                                        onChange={(e) => handleUpdate({ start_time: e.target.value })}
                                        onBlur={(e) => {
                                            const val = e.target.value;
                                            if (val && !/^([01]\d|2[0-3]):?([0-5]\d)$/.test(val)) {
                                                alert("Formato inválido. Use HH:MM");
                                                e.target.value = selectedType.start_time || '';
                                            }
                                        }}
                                    />
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-bold text-secondary uppercase px-1">Horário de Término</label>
                                    <input
                                        type="text"
                                        placeholder="23:59"
                                        disabled={!canEdit}
                                        className="w-full bg-sidebar border border-border rounded-lg p-3 text-foreground focus:border-primary outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                        value={selectedType.end_time || ''}
                                        onChange={(e) => handleUpdate({ end_time: e.target.value })}
                                        onBlur={(e) => {
                                            const val = e.target.value;
                                            if (val && !/^([01]\d|2[0-3]):?([0-5]\d)$/.test(val)) {
                                                alert("Formato inválido. Use HH:MM");
                                                e.target.value = selectedType.end_time || '';
                                            }
                                        }}
                                    />
                                </div>
                            </section>

                            {/* 1. Dias de Aplicação */}
                            <section className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                        <Calendar size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                        Máscara de Dias
                                    </div>
                                    <div className="flex bg-black/20 p-1 rounded-lg">
                                        <button
                                            onClick={() => handleUpdate({ specific_days: null })} // Volta para dias da semana
                                            disabled={!canEdit}
                                            className={cn(
                                                "px-3 py-1 text-[10px] uppercase font-bold rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                !selectedType.specific_days ? (isDiaria ? "bg-amber-500 text-white shadow" : "bg-primary text-white shadow") : "text-secondary hover:text-foreground"
                                            )}
                                        >
                                            Semanal
                                        </button>
                                        <button
                                            onClick={() => handleUpdate({ specific_days: selectedType.specific_days || "1" })}
                                            disabled={!canEdit}
                                            className={cn(
                                                "px-3 py-1 text-[10px] uppercase font-bold rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                selectedType.specific_days ? (isDiaria ? "bg-amber-500 text-white shadow" : "bg-primary text-white shadow") : "text-secondary hover:text-foreground"
                                            )}
                                        >
                                            Mensal (Específico)
                                        </button>
                                    </div>
                                </div>

                                <div className="p-4 bg-sidebar rounded-lg border border-border/50">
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
                                                                "w-10 h-10 rounded border flex items-center justify-center text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                                isActive
                                                                    ? (isDiaria ? "bg-amber-500 text-white border-amber-500" : "bg-primary text-white border-primary")
                                                                    : "bg-surface text-secondary border-border hover:border-primary/50"
                                                            )}
                                                        >
                                                            {day.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <div className="mt-4 flex gap-2">
                                                <button
                                                    onClick={() => handleUpdate({ days_mask: "1,2,3,4,5" })}
                                                    disabled={!canEdit}
                                                    className="text-[10px] bg-black/20 px-3 py-1 rounded hover:text-foreground text-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    Apenas Dias Úteis
                                                </button>
                                                <button
                                                    onClick={() => handleUpdate({ days_mask: "0,6" })}
                                                    disabled={!canEdit}
                                                    className="text-[10px] bg-black/20 px-3 py-1 rounded hover:text-foreground text-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    Apenas FDS
                                                </button>
                                                <button
                                                    onClick={() => handleUpdate({ days_mask: "0,1,2,3,4,5,6" })}
                                                    disabled={!canEdit}
                                                    className="text-[10px] bg-black/20 px-3 py-1 rounded hover:text-foreground text-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                                                    const specific = selectedType.specific_days?.split(',').map(Number) || [];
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
                                                                "h-8 rounded border flex items-center justify-center text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                                isActive
                                                                    ? (isDiaria ? "bg-amber-500 text-white border-amber-500" : "bg-primary text-white border-primary")
                                                                    : "bg-surface text-secondary border-border hover:border-primary/50"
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

                            <div className="grid grid-cols-2 gap-6">
                                {/* 2. Efetivo por Turno */}
                                <section className="space-y-3">
                                    <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                        <Shield size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                        Efetivo (Meta PMs)
                                    </div>
                                    <div className="p-4 bg-sidebar rounded-lg border border-border/50 h-32 flex flex-col justify-center">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm text-secondary">Quantidade:</span>
                                            <div className="flex items-center gap-3">
                                                <button
                                                    disabled={!canEdit}
                                                    onClick={() => {
                                                        const current = selectedType.personnel_count || 1;
                                                        if (current > 1) handleUpdate({ personnel_count: current - 1 });
                                                    }}
                                                    className="w-8 h-8 rounded bg-surface border border-border flex items-center justify-center hover:text-foreground text-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    -
                                                </button>
                                                <span className="text-2xl font-bold text-foreground w-8 text-center">{selectedType.personnel_count || 1}</span>
                                                <button
                                                    disabled={!canEdit}
                                                    onClick={() => {
                                                        const current = selectedType.personnel_count || 1;
                                                        handleUpdate({ personnel_count: current + 1 });
                                                    }}
                                                    className="w-8 h-8 rounded bg-surface border border-border flex items-center justify-center hover:text-foreground text-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </section>

                                {/* 3. Motorista / Especialidade */}
                                <section className="space-y-3">
                                    <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                        <Truck size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                        Motorista Obrigatório?
                                    </div>
                                    <div className="p-4 bg-sidebar rounded-lg border border-border/50 h-32 flex items-center cursor-pointer hover:bg-surface-hover transition-colors"
                                        onClick={() => handleUpdate({ requires_driver: selectedType.requires_driver === 1 ? 0 : 1 })}
                                    >
                                        <div className={cn(
                                            "w-6 h-6 rounded border mr-4 flex items-center justify-center transition-colors",
                                            selectedType.requires_driver
                                                ? (isDiaria ? "bg-amber-500 border-amber-500 text-white" : "bg-primary border-primary text-white")
                                                : "border-secondary bg-transparent"
                                        )}>
                                            {selectedType.requires_driver === 1 && <Check size={14} />}
                                        </div>
                                        <div className="flex-1">
                                            <span className={cn("block text-sm font-bold", selectedType.requires_driver ? "text-foreground" : "text-secondary")}>
                                                {selectedType.requires_driver ? "Sim, Obrigatório" : "Não Necessário"}
                                            </span>
                                            <span className="text-[10px] text-secondary opacity-70">
                                                {selectedType.requires_driver
                                                    ? "Sistema exigirá motorista para preencher a vaga."
                                                    : "Qualquer policial pode preencher."}
                                            </span>
                                        </div>
                                    </div>
                                </section>
                            </div>

                            {/* 4. Teto Mensal de Diárias / Cotas */}
                            <section className="space-y-3 opacity-80 hover:opacity-100 transition-opacity">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                        <Settings size={16} className={cn(isDiaria ? "text-amber-500" : "text-primary")} />
                                        Teto de Verba / Cotas
                                    </div>
                                    <span className="text-[10px] text-secondary border border-border px-2 py-0.5 rounded">Mensal</span>
                                </div>
                                <div className="p-4 bg-sidebar rounded-lg border border-border/50">
                                    <div className="flex items-center justify-between">
                                        <div className="text-xs text-secondary max-w-[70%]">
                                            Limite máximo de {isDiaria ? "diárias" : "cotas"} que o robô pode gerar para esta modalidade no mês.
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <input
                                                type="number"
                                                disabled={!canEdit}
                                                className="w-20 bg-surface border border-border rounded px-2 py-1 text-center text-foreground focus:border-primary focus:outline-none font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                                                value={selectedType.custom_quota_limit || 0}
                                                onChange={(e) => handleUpdate({ custom_quota_limit: parseInt(e.target.value) || 0 })}
                                            />
                                            <span className="text-[9px] text-secondary mt-1">0 = Sem Limite</span>
                                        </div>
                                    </div>
                                </div>
                            </section>

                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
