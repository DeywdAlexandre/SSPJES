import React, { useState, useEffect } from 'react';
import { RobotWeights } from '../types';
import { settingsService } from '../services';
import { Save, RotateCcw, HelpCircle, Zap, MapPin, Users, Moon, UserCheck, ShieldCheck, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { confirmDialog, toast } from '../lib/feedback';

const DEFAULT_WEIGHTS: RobotWeights = {
    general_leveling: -100,
    quota_hunger: 10,
    day_off_first: 500,
    day_off_second: 500,
    spacing_penalty: -1000,
    consecutive_bonus: 300,
    driver_required: 1000,
    driver_preservation: -500,
    location_match: 1500,
    proximity_match: 2500,
    night_shift_penalty: -500,
};

export const RobotHeuristicsSettings = () => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('settings');
    const [weights, setWeights] = useState<RobotWeights>(DEFAULT_WEIGHTS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        loadWeights();
    }, []);

    const loadWeights = async () => {
        setLoading(true);
        const settings = await settingsService.getAll();
        if (settings.algorithm_weights) {
            setWeights({ ...DEFAULT_WEIGHTS, ...settings.algorithm_weights });
        }
        setLoading(false);
    };

    const handleSave = async () => {
        setSaving(true);
        await settingsService.save('algorithm_weights', weights);
        setSaving(false);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    const handleReset = async () => {
        const ok = await confirmDialog({
            title: 'Restaurar Pesos Padrão',
            message: 'Deseja restaurar todos os pesos para os valores padrões de fábrica?',
            confirmLabel: 'Restaurar',
            variant: 'warning',
        });
        if (ok) {
            setWeights(DEFAULT_WEIGHTS);
            toast.info('Pesos restaurados para o padrão de fábrica. Clique em Salvar para persistir.');
        }
    };

    const WeightControl = ({
        label,
        value,
        onChange,
        min = -3000,
        max = 3000,
        step = 50,
        icon: Icon,
        description
    }: {
        label: string,
        value: number,
        onChange: (val: number) => void,
        min?: number,
        max?: number,
        step?: number,
        icon: any,
        description: string
    }) => (
        <div className="card-panel p-4 flex flex-col gap-3 group hover:border-primary/40 transition-all">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-primary/10 border border-primary/20 rounded-lg text-primary group-hover:bg-primary group-hover:text-white transition-all">
                        <Icon size={16} />
                    </div>
                    <div>
                        <span className="text-xs font-bold uppercase tracking-tight text-foreground group-hover:text-primary transition-colors">{label}</span>
                        <div className="flex items-center gap-1 mt-0.5">
                            <span className={cn(
                                "text-lg font-black font-mono tabular-nums",
                                value > 0 ? "text-emerald-500" : value < 0 ? "text-rose-500" : "text-secondary"
                            )}>
                                {value > 0 ? `+${value}` : value}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="relative group/help">
                    <HelpCircle size={15} className="text-secondary hover:text-primary cursor-help transition-colors" />
                    <div className="absolute bottom-full right-0 mb-2 w-64 p-3 bg-sidebar border border-border rounded-lg shadow-xl opacity-0 group-hover/help:opacity-100 pointer-events-none transition-all z-30 text-xs leading-relaxed text-text">
                        {description}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    disabled={!canEdit}
                    onChange={(e) => onChange(parseInt(e.target.value))}
                    className="flex-grow accent-primary h-1.5 bg-surface-hover border border-border rounded-lg appearance-none cursor-pointer disabled:opacity-50"
                />
                <input
                    type="number"
                    value={value}
                    disabled={!canEdit}
                    onChange={(e) => onChange(parseInt(e.target.value) || 0)}
                    className="input-field w-20 !px-2 !py-1 text-center text-xs font-mono tabular-nums disabled:opacity-60"
                />
            </div>
        </div>
    );

    if (loading) {
        return (
            <div className="flex items-center justify-center p-12 text-secondary">
                <RefreshCw size={24} className="animate-spin mr-2" />
                Carregando heurísticas...
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <header className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Zap className="text-primary fill-primary/20" />
                        Inteligência Artificial (Pesos)
                    </h3>
                    <p className="text-xs text-secondary">Ajuste a prioridade e o "temperamento" do robô escalador.</p>
                </div>
                {canEdit && (
                    <div className="flex gap-2.5">
                        <button
                            onClick={handleReset}
                            className="btn-secondary text-xs font-bold uppercase tracking-wider"
                        >
                            <RotateCcw size={14} />
                            Padrão
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className={cn(
                                saved
                                    ? "inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                                    : "btn-primary px-5 text-xs font-bold uppercase tracking-wider"
                            )}
                        >
                            {saving ? <RefreshCw size={14} className="animate-spin" /> : saved ? <CheckCircle2 size={14} /> : <Save size={14} />}
                            {saving ? "Salvando..." : saved ? "Salvo!" : "Salvar Pesos"}
                        </button>
                    </div>
                )}
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Nivelamento e Cotas */}
                <div className="md:col-span-2 lg:col-span-3 pb-2 border-b border-border mt-2">
                    <h4 className="text-[11px] font-black text-primary uppercase tracking-widest">Nivelamento e Cotas</h4>
                </div>
                <WeightControl
                    label="Nivelamento Geral"
                    value={weights.general_leveling}
                    onChange={(val) => setWeights({ ...weights, general_leveling: val })}
                    icon={Users}
                    description="Penalidade aplicada por cada escala já realizada no período. Um valor mais negativo (ex: -500) faz o robô forçar a distribuição entre todos antes de repetir alguém."
                />
                <WeightControl
                    label="Fome de Cota"
                    value={weights.quota_hunger}
                    onChange={(val) => setWeights({ ...weights, quota_hunger: val })}
                    icon={Zap}
                    description="Bônus para policiais que ainda têm muitas vagas sobrando no seu limite de voluntariado. Ajuda a priorizar quem quer mais escalas."
                />

                {/* Ciclo de Trabalho */}
                <div className="md:col-span-2 lg:col-span-3 pb-2 border-b border-border mt-4">
                    <h4 className="text-[11px] font-black text-primary uppercase tracking-widest">Ciclo de Trabalho (Folgas P1)</h4>
                </div>
                <WeightControl
                    label="Prioridade 1ª Folga"
                    value={weights.day_off_first}
                    onChange={(val) => setWeights({ ...weights, day_off_first: val })}
                    icon={UserCheck}
                    description="Bônus dado a policiais que estão no seu primeiro dia de folga após o serviço ordinário. Usado quando a regra global é 'Priorizar 1ª Folga'."
                />
                <WeightControl
                    label="Prioridade 2ª Folga"
                    value={weights.day_off_second}
                    onChange={(val) => setWeights({ ...weights, day_off_second: val })}
                    icon={ShieldCheck}
                    description="Bônus dado ao segundo dia de folga. Útil para manter o policial descansado um dia antes de escalá-lo."
                />
                <WeightControl
                    label="Manter Sequência"
                    value={weights.consecutive_bonus}
                    onChange={(val) => setWeights({ ...weights, consecutive_bonus: val })}
                    icon={RotateCcw}
                    description="Bônus para escalas consecutivas quando a regra 'Dias Seguidos' está ativa. Valor positivo ajuda a manter o mesmo policial em dias adjacentes."
                />
                <WeightControl
                    label="Penalidade Espaçamento"
                    value={weights.spacing_penalty}
                    onChange={(val) => setWeights({ ...weights, spacing_penalty: val })}
                    icon={AlertTriangle}
                    description="Penalidade forte aplicada quando o robô precisa quebrar a regra de 'Distribuir' e escalar alguém em dias seguidos no modo relaxado."
                />

                {/* Especialidades */}
                <div className="md:col-span-2 lg:col-span-3 pb-2 border-b border-border mt-4">
                    <h4 className="text-[11px] font-black text-primary uppercase tracking-widest">Especialidades (Motoristas)</h4>
                </div>
                <WeightControl
                    label="Urgência Motorista"
                    value={weights.driver_required}
                    onChange={(val) => setWeights({ ...weights, driver_required: val })}
                    icon={Zap}
                    description="Prioridade máxima para motoristas em vagas que EXIGEM CNH. Se o valor for baixo, o robô pode escalar um motorista em vaga comum e faltar para a vaga obrigatória."
                />
                <WeightControl
                    label="Preservação de Motorista"
                    value={weights.driver_preservation}
                    onChange={(val) => setWeights({ ...weights, driver_preservation: val })}
                    icon={ShieldCheck}
                    description="Penalidade (valor negativo) aplicada a motoristas em vagas comuns. Serve para 'guardar' o motorista para quando ele for realmente necessário."
                />

                {/* Preferências e Geografia */}
                <div className="md:col-span-2 lg:col-span-3 pb-2 border-b border-border mt-4">
                    <h4 className="text-[11px] font-black text-primary uppercase tracking-widest">Geografia e Preferências</h4>
                </div>
                <WeightControl
                    label="Casamento de Cidade"
                    value={weights.location_match}
                    onChange={(val) => setWeights({ ...weights, location_match: val })}
                    icon={MapPin}
                    description="Bônus fortíssimo para policiais que moram ou trabalham na mesma cidade da escala. Reduz deslocamentos e custos."
                />
                <WeightControl
                    label="Vizinhança Diária/PJES"
                    value={weights.proximity_match}
                    onChange={(val) => setWeights({ ...weights, proximity_match: val })}
                    icon={Zap}
                    description="Bônus ou Penalidade para quando o policial já tem Diária no mesmo dia do PJES. Controlado pelas regras 'Concentrar' ou 'Evitar'."
                />
                <WeightControl
                    label="Nivelamento Noturno"
                    value={weights.night_shift_penalty}
                    onChange={(val) => setWeights({ ...weights, night_shift_penalty: val })}
                    icon={Moon}
                    description="Penalidade aplicada por cada turno noturno (após 18h) já realizado. Garante que os turnos cansativos sejam distribuídos entre todos."
                />
            </div>

            <div className="p-4 bg-elevated border border-primary/25 rounded-xl flex gap-3 items-start">
                <HelpCircle className="text-primary shrink-0 mt-0.5" size={16} />
                <div className="text-xs text-text leading-relaxed">
                    <p className="font-bold text-primary mb-1 uppercase">Como funcionam os pesos?</p>
                    O robô calcula uma pontuação para cada candidato. Candidatos com a maior pontuação ganham a vaga.
                    Valores <span className="text-emerald-500 font-bold">positivos</span> são atalhos para priorizar,
                    enquanto valores <span className="text-rose-500 font-bold">negativos</span> são barreiras que o robô tenta evitar.
                    Um peso de 1000 equivale a "furar o olho" de 10 pessoas que já tenham 1 escala cada (se o nivelamento for -100).
                </div>
            </div>
        </div>
    );
};
