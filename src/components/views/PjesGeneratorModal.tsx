import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShiftType } from '../../types';
import { Bot, Play, X, AlertTriangle, CheckCircle, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface PjesGeneratorModalProps {
    isOpen: boolean;
    onClose: () => void;
    shiftTypes: ShiftType[];
    diariaTypes: any[];
    currentMonth: string;
    generatorMode: 'PJES' | 'DIARIAS';
    onGenerate: (selectedIds: string[]) => Promise<string[] | void>;
}

export const PjesGeneratorModal = ({ isOpen, onClose, shiftTypes, diariaTypes, currentMonth, generatorMode, onGenerate }: PjesGeneratorModalProps) => {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [step, setStep] = useState<'select' | 'confirm' | 'generating' | 'done'>('select');
    const [logs, setLogs] = useState<string[]>([]);

    useEffect(() => {
        if (isOpen) {
            // Select all by default based on mode
            const initialIds = generatorMode === 'DIARIAS'
                ? diariaTypes.map(dt => dt.id)
                : shiftTypes.map(st => st.id);
            setSelectedIds(initialIds);
            setStep('select');
            setLogs([]);
        }
    }, [isOpen, shiftTypes, diariaTypes, generatorMode]);

    if (!isOpen) return null;

    const toggleSelection = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleRun = async () => {
        setStep('generating');
        setIsGenerating(true);
        setLogs(['Iniciando algoritmo...', 'Carregando regras...']);

        setTimeout(async () => {
            try {
                setLogs(prev => [...prev, 'Analisando voluntários...', 'Aplicando nivelamento...']);
                const extraLogs = await onGenerate(selectedIds);
                if (Array.isArray(extraLogs) && extraLogs.length > 0) {
                    setLogs(prev => [...prev, ...extraLogs, 'Concluído!']);
                } else {
                    setLogs(prev => [...prev, 'Concluído!']);
                }
                setStep('done');
            } catch (error) {
                setLogs(prev => [...prev, `❌ Erro: ${error}`]);
                setStep('done');
            } finally {
                setIsGenerating(false);
            }
        }, 600);
    };

    const getLogColor = (log: string) => {
        if (log.includes('Erro') || log.includes('❌')) return '#fb7185';
        if (log.includes('⚠️')) return '#fbbf24';
        if (log.includes('📋')) return '#a78bfa';
        if (log.includes('Concluído') || log.includes('✅')) return '#34d399';
        return '#93c5fd';
    };

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
            <div className="card-panel bg-sidebar border border-border w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-6 bg-elevated/60 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
                            <Bot size={22} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-foreground">Gerador de Escalas (Robô)</h2>
                            <p className="text-xs text-secondary">Mês de Referência: <span className="text-primary font-mono font-bold">{currentMonth}</span></p>
                        </div>
                    </div>
                    {!isGenerating && (
                        <button onClick={onClose} className="btn-ghost !p-2 text-secondary hover:text-foreground">
                            <X size={20} />
                        </button>
                    )}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 sm:p-8">

                    {step === 'select' && (
                        <div className="space-y-6">
                            <div className="bg-primary/10 border border-primary/25 p-4 rounded-xl flex gap-3 text-foreground text-sm">
                                <AlertTriangle size={20} className="shrink-0 text-primary mt-0.5" />
                                <p>Selecione quais modalidades o robô deve processar. Escalas já geradas manual ou automaticamente para estas modalidades poderão ser sobrescritas ou complementadas.</p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {generatorMode === 'DIARIAS' ? (
                                    diariaTypes.map(dt => (
                                        <div
                                            key={dt.id}
                                            onClick={() => toggleSelection(dt.id)}
                                            className={cn(
                                                "p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between group",
                                                selectedIds.includes(dt.id)
                                                    ? "bg-amber-500/10 border-amber-500"
                                                    : "bg-elevated border-border hover:border-amber-500/50"
                                            )}
                                        >
                                            <div>
                                                <span className="font-bold text-foreground block">{dt.name}</span>
                                                <span className="text-xs text-secondary">{dt.abbreviation} • Diária</span>
                                            </div>
                                            <div className={cn(
                                                "w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0",
                                                selectedIds.includes(dt.id) ? "bg-amber-500 border-amber-500 text-white" : "border-secondary"
                                            )}>
                                                {selectedIds.includes(dt.id) && <CheckCircle size={14} />}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    shiftTypes.map(st => (
                                        <div
                                            key={st.id}
                                            onClick={() => toggleSelection(st.id)}
                                            className={cn(
                                                "p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between group",
                                                selectedIds.includes(st.id)
                                                    ? "bg-primary/10 border-primary"
                                                    : "bg-elevated border-border hover:border-primary/50"
                                            )}
                                        >
                                            <div>
                                                <span className="font-bold text-foreground block">{st.name}</span>
                                                <span className="text-xs text-secondary">{st.abbreviation} • {st.start_time}-{st.end_time}</span>
                                            </div>
                                            <div className={cn(
                                                "w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0",
                                                selectedIds.includes(st.id) ? "bg-primary border-primary text-white" : "border-secondary"
                                            )}>
                                                {selectedIds.includes(st.id) && <CheckCircle size={14} />}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {(step === 'generating' || step === 'done') && (
                        <div className="space-y-6 animate-fade-in">
                            {/* Ilustração do Robô Trabalhando */}
                            <div className="relative w-full aspect-video rounded-xl overflow-hidden shadow-lg border border-primary/25 bg-slate-950">
                                <img
                                    src="/robot_working.png"
                                    alt="Robô Trabalhando"
                                    className={cn(
                                        "w-full h-full object-cover transition-all duration-1000",
                                        step === 'generating' ? "brightness-110 saturate-150" : "grayscale-[0.5] opacity-80"
                                    )}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />

                                {step === 'generating' && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                                        <div className="relative">
                                            <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full animate-pulse" />
                                            <Loader2 size={64} className="text-primary animate-spin relative z-10" />
                                        </div>
                                        <div className="bg-slate-950/80 backdrop-blur-md px-6 py-2 rounded-full border border-primary/40 flex items-center gap-3">
                                            <span className="text-white font-bold tracking-widest text-sm animate-pulse">INTELIGÊNCIA PROCESSANDO...</span>
                                        </div>
                                    </div>
                                )}

                                {step === 'done' && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 animate-fade-in">
                                        <div className="bg-emerald-500/20 backdrop-blur-md p-4 rounded-full border border-emerald-500/50">
                                            <CheckCircle size={64} style={{ color: '#34d399' }} />
                                        </div>
                                        <div className="bg-slate-950/80 backdrop-blur-md px-6 py-2 rounded-full border border-emerald-500/40">
                                            <span className="font-bold tracking-widest text-sm" style={{ color: '#34d399' }}>GERAÇÃO CONCLUÍDA COM SUCESSO!</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Logs do Terminal */}
                            <div className="space-y-2">
                                <p className="text-[10px] font-bold text-secondary uppercase tracking-widest px-1">Log de Operações</p>
                                <div className="bg-slate-950 text-slate-200 border border-border p-4 rounded-xl h-48 overflow-y-auto space-y-1.5 font-mono text-[11px] shadow-inner">
                                    {logs.map((log, i) => (
                                        <div
                                            key={i}
                                            className="flex gap-2"
                                            style={{ color: getLogColor(log) }}
                                        >
                                            <span className="opacity-50">[{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]</span>
                                            <span className="opacity-60">#</span>
                                            <span>{log}</span>
                                        </div>
                                    ))}
                                    {step === 'generating' && (
                                        <div className="flex items-center gap-2 animate-pulse mt-2" style={{ color: '#60a5fa' }}>
                                            <div className="w-1.5 h-1.5 rounded-full animate-ping" style={{ backgroundColor: '#60a5fa' }} />
                                            Aguardando resposta do banco de dados...
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="p-5 bg-elevated/60 border-t border-border flex justify-end gap-3">
                    {step === 'select' && (
                        <>
                            <button onClick={onClose} className="btn-secondary">
                                Cancelar
                            </button>
                            <button
                                onClick={handleRun}
                                disabled={selectedIds.length === 0}
                                className="btn-primary px-6"
                            >
                                <Play size={16} />
                                Iniciar Geração
                            </button>
                        </>
                    )}
                    {step === 'done' && (
                        <button
                            onClick={onClose}
                            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer"
                        >
                            Fechar
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};
