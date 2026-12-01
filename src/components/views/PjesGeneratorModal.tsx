import React, { useState, useEffect } from 'react';
import { ShiftType } from '../../types';
import { Bot, Play, X, AlertTriangle, Calendar, CheckCircle, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface PjesGeneratorModalProps {
    isOpen: boolean;
    onClose: () => void;
    shiftTypes: ShiftType[];
    diariaTypes: any[];
    currentMonth: string;
    generatorMode: 'PJES' | 'DIARIAS';
    onGenerate: (selectedIds: string[]) => Promise<void>;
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
        setLogs(prev => [...prev, "Iniciando algoritmo...", "Carregando regras..."]);

        // Simulação visual enquanto não conectamos o algoritmo real
        setTimeout(async () => {
            try {
                setLogs(prev => [...prev, "Analizando voluntários...", "Aplicando nivelamento..."]);
                await onGenerate(selectedIds);
                setLogs(prev => [...prev, "Concluído!"]);
                setStep('done');
            } catch (error) {
                setLogs(prev => [...prev, `Erro: ${error}`]);
            } finally {
                setIsGenerating(false);
            }
        }, 1000);
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-background border border-border w-full max-w-2xl rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-6 bg-sidebar border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                            <Bot size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-foreground">Gerador de Escalas (Robô)</h2>
                            <p className="text-xs text-secondary">Mês de Referência: <span className="text-primary font-mono font-bold">{currentMonth}</span></p>
                        </div>
                    </div>
                    {!isGenerating && (
                        <button onClick={onClose} className="text-secondary hover:text-foreground transition-colors">
                            <X size={24} />
                        </button>
                    )}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-8">

                    {step === 'select' && (
                        <div className="space-y-6">
                            <div className="bg-blue-500/10 border border-blue-500/30 p-4 rounded-lg flex gap-3 text-blue-200 text-sm">
                                <AlertTriangle size={20} className="shrink-0" />
                                <p>Selecione quais modalidades o robô deve processar. Escalas já geradas manual ou automaticamente para estas modalidades poderão ser sobrescritas ou complementadas.</p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                {generatorMode === 'DIARIAS' ? (
                                    diariaTypes.map(dt => (
                                        <div
                                            key={dt.id}
                                            onClick={() => toggleSelection(dt.id)}
                                            className={cn(
                                                "p-4 rounded border cursor-pointer transition-all flex items-center justify-between group",
                                                selectedIds.includes(dt.id)
                                                    ? "bg-amber-500/10 border-amber-500"
                                                    : "bg-sidebar border-border hover:border-amber-500/50"
                                            )}
                                        >
                                            <div>
                                                <span className="font-bold text-foreground block">{dt.name}</span>
                                                <span className="text-xs text-secondary">{dt.abbreviation} • Diária</span>
                                            </div>
                                            <div className={cn(
                                                "w-5 h-5 rounded border flex items-center justify-center transition-colors",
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
                                                "p-4 rounded border cursor-pointer transition-all flex items-center justify-between group",
                                                selectedIds.includes(st.id)
                                                    ? "bg-primary/10 border-primary"
                                                    : "bg-sidebar border-border hover:border-primary/50"
                                            )}
                                        >
                                            <div>
                                                <span className="font-bold text-foreground block">{st.name}</span>
                                                <span className="text-xs text-secondary">{st.abbreviation} • {st.start_time}-{st.end_time}</span>
                                            </div>
                                            <div className={cn(
                                                "w-5 h-5 rounded border flex items-center justify-center transition-colors",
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
                        <div className="space-y-6 animate-in zoom-in-95 duration-300">
                            {/* Ilustração do Robô Trabalhando */}
                            <div className="relative w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-primary/20 bg-black/40">
                                <img
                                    src="/robot_working.png"
                                    alt="Robô Trabalhando"
                                    className={cn(
                                        "w-full h-full object-cover transition-all duration-1000",
                                        step === 'generating' ? "brightness-110 saturate-150" : "grayscale-[0.5] opacity-80"
                                    )}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-[#1e1e1e] via-transparent to-transparent" />

                                {step === 'generating' && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                                        <div className="relative">
                                            <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full animate-pulse" />
                                            <Loader2 size={64} className="text-primary animate-spin relative z-10" />
                                        </div>
                                        <div className="bg-black/60 backdrop-blur-md px-6 py-2 rounded-full border border-primary/30 flex items-center gap-3">
                                            <span className="text-foreground font-bold tracking-widest text-sm animate-pulse">INTELIGÊNCIA PROCESSANDO...</span>
                                        </div>
                                    </div>
                                )}

                                {step === 'done' && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                                        <div className="bg-emerald-500/20 backdrop-blur-md p-4 rounded-full border border-emerald-500/50 animate-in zoom-in duration-500">
                                            <CheckCircle size={64} className="text-emerald-500" />
                                        </div>
                                        <div className="bg-black/60 backdrop-blur-md px-6 py-2 rounded-full border border-emerald-500/30">
                                            <span className="text-emerald-400 font-bold tracking-widest text-sm">GEREÇÃO CONCLUÍDA COM SUCESSO!</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Logs do Terminal */}
                            <div className="space-y-2">
                                <p className="text-[10px] font-bold text-secondary uppercase tracking-widest px-1">Log de Operações</p>
                                <div className="bg-black/80 backdrop-blur-sm p-4 rounded-xl border border-border h-48 overflow-y-auto space-y-1 font-mono text-[10px] shadow-inner custom-scrollbar">
                                    {logs.map((log, i) => (
                                        <div key={i} className={cn(
                                            "flex gap-2",
                                            log.includes("Erro") ? "text-red-400" : log.includes("Concluído") ? "text-emerald-400" : "text-blue-400"
                                        )}>
                                            <span className="opacity-30">[{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]</span>
                                            <span className="opacity-50">#</span>
                                            <span>{log}</span>
                                        </div>
                                    ))}
                                    {step === 'generating' && (
                                        <div className="flex items-center gap-2 text-primary/80 animate-pulse mt-2">
                                            <div className="w-1 h-1 bg-primary rounded-full animate-ping" />
                                            Aguardando resposta do banco de dados...
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="p-6 bg-sidebar border-t border-border flex justify-end gap-3">
                    {step === 'select' && (
                        <>
                            <button onClick={onClose} className="px-6 py-2 rounded text-sm font-bold text-secondary hover:text-foreground transition-colors">
                                Cancelar
                            </button>
                            <button
                                onClick={handleRun}
                                disabled={selectedIds.length === 0}
                                className="px-8 py-2 rounded bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                <Play size={16} />
                                Iniciar Geração
                            </button>
                        </>
                    )}
                    {step === 'done' && (
                        <button
                            onClick={onClose}
                            className="px-8 py-2 rounded bg-green-600 text-white text-sm font-bold hover:bg-green-500 transition-colors"
                        >
                            Fechar
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
