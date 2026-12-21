import React, { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    Calendar,
    Check,
    Coins,
    Copy,
    RefreshCw,
    Shield,
    Truck,
    X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { DiariaType, ShiftType, normalizeDriverRequirement } from '../../../types';
import { diariaTypeService, shiftTypeService } from '../../../services';
import {
    formatMonthIsoLabel,
    getPreviousMonthIso,
    parseAndValidateSpecificDays,
} from '../../../logic/monthlyModalities';

interface ImportModalitiesModalProps {
    isOpen: boolean;
    targetMonth: string;
    existingShiftTypes: ShiftType[];
    existingDiariaTypes: DiariaType[];
    onClose: () => void;
    onImported: () => Promise<void>;
}

type UnifiedItem = {
    key: string;
    kind: 'PJES' | 'DIARIA';
    data: ShiftType | DiariaType;
    hasSpecificDays: boolean;
    duplicateAbbr: boolean;
};

interface SpecificConfig {
    mode: 'new_dates' | 'weekday_mask';
    rawDays: string;
}

const DRIVER_LABEL: Record<number, string> = {
    0: 'Motorista opcional',
    1: '≥ 1 motorista',
    2: 'Todos motoristas',
};

export const ImportModalitiesModal: React.FC<ImportModalitiesModalProps> = ({
    isOpen,
    targetMonth,
    existingShiftTypes,
    existingDiariaTypes,
    onClose,
    onImported,
}) => {
    const [availableMonths, setAvailableMonths] = useState<string[]>([]);
    const [sourceMonth, setSourceMonth] = useState<string>('');
    const [sourceShifts, setSourceShifts] = useState<ShiftType[]>([]);
    const [sourceDiarias, setSourceDiarias] = useState<DiariaType[]>([]);
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [specificConfigs, setSpecificConfigs] = useState<Record<string, SpecificConfig>>({});
    const [loadingMonths, setLoadingMonths] = useState(false);
    const [loadingItems, setLoadingItems] = useState(false);
    const [importing, setImporting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const existingShiftAbbrs = useMemo(
        () => new Set(existingShiftTypes.map((s) => s.abbreviation.trim().toUpperCase())),
        [existingShiftTypes]
    );
    const existingDiariaAbbrs = useMemo(
        () => new Set(existingDiariaTypes.map((d) => d.abbreviation.trim().toUpperCase())),
        [existingDiariaTypes]
    );

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        setErrorMsg(null);
        setLoadingMonths(true);

        (async () => {
            try {
                const [shiftMonths, diariaMonths] = await Promise.all([
                    shiftTypeService.getAvailableMonths(),
                    diariaTypeService.getAvailableMonths(),
                ]);
                if (cancelled) return;
                const merged = Array.from(new Set([...shiftMonths, ...diariaMonths]))
                    .filter((m) => m !== targetMonth)
                    .sort((a, b) => b.localeCompare(a));

                setAvailableMonths(merged);
                const previousBeforeTarget = merged.find((m) => m < targetMonth);
                const fallbackPrev = getPreviousMonthIso(targetMonth);
                const chosen =
                    previousBeforeTarget ||
                    merged[0] ||
                    (fallbackPrev !== targetMonth ? fallbackPrev : '');
                setSourceMonth(chosen);
            } catch (err: any) {
                if (!cancelled) {
                    setErrorMsg(`Erro ao listar meses disponíveis: ${err?.message || err}`);
                }
            } finally {
                if (!cancelled) setLoadingMonths(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isOpen, targetMonth]);

    useEffect(() => {
        if (!isOpen || !sourceMonth) {
            setSourceShifts([]);
            setSourceDiarias([]);
            setSelectedKeys(new Set());
            setSpecificConfigs({});
            return;
        }
        let cancelled = false;
        setLoadingItems(true);
        setErrorMsg(null);

        (async () => {
            try {
                const [shifts, diarias] = await Promise.all([
                    shiftTypeService.getAll(sourceMonth),
                    diariaTypeService.getAll(sourceMonth),
                ]);
                if (cancelled) return;
                setSourceShifts(shifts);
                setSourceDiarias(diarias);

                const nextSelected = new Set<string>();
                const nextSpecific: Record<string, SpecificConfig> = {};

                for (const st of shifts) {
                    const key = `shift-${st.id}`;
                    const dup = existingShiftAbbrs.has(st.abbreviation.trim().toUpperCase());
                    if (!dup) nextSelected.add(key);
                    if ((st.specific_days || '').trim()) {
                        nextSpecific[key] = { mode: 'new_dates', rawDays: '' };
                    }
                }
                for (const dt of diarias) {
                    const key = `diaria-${dt.id}`;
                    const dup = existingDiariaAbbrs.has(dt.abbreviation.trim().toUpperCase());
                    if (!dup) nextSelected.add(key);
                    if ((dt.specific_days || '').trim()) {
                        nextSpecific[key] = { mode: 'new_dates', rawDays: '' };
                    }
                }

                setSelectedKeys(nextSelected);
                setSpecificConfigs(nextSpecific);
            } catch (err: any) {
                if (!cancelled) {
                    setErrorMsg(`Erro ao carregar modalidades de ${formatMonthIsoLabel(sourceMonth)}: ${err?.message || err}`);
                }
            } finally {
                if (!cancelled) setLoadingItems(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isOpen, sourceMonth, existingShiftAbbrs, existingDiariaAbbrs]);

    const unifiedItems = useMemo<UnifiedItem[]>(() => {
        const list: UnifiedItem[] = [];
        for (const st of sourceShifts) {
            list.push({
                key: `shift-${st.id}`,
                kind: 'PJES',
                data: st,
                hasSpecificDays: Boolean((st.specific_days || '').trim()),
                duplicateAbbr: existingShiftAbbrs.has(st.abbreviation.trim().toUpperCase()),
            });
        }
        for (const dt of sourceDiarias) {
            list.push({
                key: `diaria-${dt.id}`,
                kind: 'DIARIA',
                data: dt,
                hasSpecificDays: Boolean((dt.specific_days || '').trim()),
                duplicateAbbr: existingDiariaAbbrs.has(dt.abbreviation.trim().toUpperCase()),
            });
        }
        return list;
    }, [sourceShifts, sourceDiarias, existingShiftAbbrs, existingDiariaAbbrs]);

    const validationByKey = useMemo(() => {
        const map = new Map<string, { valid: boolean; normalized: string; error?: string }>();
        for (const item of unifiedItems) {
            if (!selectedKeys.has(item.key) || !item.hasSpecificDays) continue;
            const cfg = specificConfigs[item.key] || { mode: 'new_dates', rawDays: '' };
            if (cfg.mode === 'weekday_mask') {
                map.set(item.key, { valid: true, normalized: '' });
            } else {
                map.set(item.key, parseAndValidateSpecificDays(cfg.rawDays, targetMonth));
            }
        }
        return map;
    }, [unifiedItems, selectedKeys, specificConfigs, targetMonth]);

    const selectedItems = unifiedItems.filter((i) => selectedKeys.has(i.key));
    const hasValidationErrors = selectedItems.some((item) => {
        const v = validationByKey.get(item.key);
        return v && !v.valid;
    });

    const toggleKey = (key: string) => {
        setSelectedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const handleSelectAll = () => {
        const nonDuplicates = unifiedItems.filter((i) => !i.duplicateAbbr).map((i) => i.key);
        setSelectedKeys(new Set(nonDuplicates));
    };

    const handleClearAll = () => setSelectedKeys(new Set());

    const handleConfirm = async () => {
        if (selectedItems.length === 0 || hasValidationErrors) return;
        setImporting(true);
        setErrorMsg(null);
        try {
            const shiftsToClone = selectedItems
                .filter((i) => i.kind === 'PJES')
                .map((i) => {
                    const validation = validationByKey.get(i.key);
                    return {
                        source: i.data as ShiftType,
                        specific_days: i.hasSpecificDays ? validation?.normalized || '' : '',
                    };
                });

            const diariasToClone = selectedItems
                .filter((i) => i.kind === 'DIARIA')
                .map((i) => {
                    const validation = validationByKey.get(i.key);
                    return {
                        source: i.data as DiariaType,
                        specific_days: i.hasSpecificDays ? validation?.normalized || '' : '',
                    };
                });

            await Promise.all([
                shiftTypeService.cloneToMonth(targetMonth, shiftsToClone),
                diariaTypeService.cloneToMonth(targetMonth, diariasToClone),
            ]);

            await onImported();
            onClose();
        } catch (err: any) {
            setErrorMsg(`Falha ao importar modalidades: ${err?.message || err}`);
        } finally {
            setImporting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div className="card-panel w-full max-w-2xl max-h-[90vh] flex flex-col border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 bg-elevated/60 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-primary/15 text-primary shrink-0">
                            <Copy size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-foreground">
                                Trazer Modalidades para {formatMonthIsoLabel(targetMonth)}
                            </h3>
                            <p className="text-xs text-secondary">
                                Escolha quais modalidades copiar. Datas específicas vêm zeradas para preenchimento obrigatório.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={importing}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover"
                        aria-label="Fechar"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5 border-b border-border bg-surface/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <label className="text-xs font-bold text-secondary uppercase">
                            Mês de origem:
                        </label>
                        {loadingMonths ? (
                            <span className="text-xs text-secondary">Buscando...</span>
                        ) : availableMonths.length === 0 ? (
                            <span className="text-xs text-amber-400">Nenhum outro mês encontrado</span>
                        ) : (
                            <select
                                value={sourceMonth}
                                onChange={(e) => setSourceMonth(e.target.value)}
                                disabled={importing}
                                className="input-field py-1.5 text-xs font-semibold min-w-[180px]"
                            >
                                {availableMonths.map((m) => (
                                    <option key={m} value={m}>
                                        {formatMonthIsoLabel(m)} ({m})
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    {unifiedItems.length > 0 && (
                        <div className="flex items-center gap-2 text-[11px]">
                            <button
                                type="button"
                                onClick={handleSelectAll}
                                className="text-primary font-semibold hover:underline cursor-pointer"
                            >
                                Marcar novas
                            </button>
                            <span className="text-border">•</span>
                            <button
                                type="button"
                                onClick={handleClearAll}
                                className="text-secondary font-semibold hover:text-foreground cursor-pointer"
                            >
                                Desmarcar todas
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {loadingItems ? (
                        <div className="py-12 text-center text-xs text-secondary flex flex-col items-center gap-2">
                            <RefreshCw size={20} className="animate-spin text-primary" />
                            Carregando modalidades...
                        </div>
                    ) : unifiedItems.length === 0 ? (
                        <div className="py-12 text-center text-xs text-secondary border border-dashed border-border rounded-xl">
                            Nenhuma modalidade encontrada no mês de origem selecionado.
                        </div>
                    ) : (
                        unifiedItems.map((item) => {
                            const isChecked = selectedKeys.has(item.key);
                            const isDiaria = item.kind === 'DIARIA';
                            const driverMode = normalizeDriverRequirement(item.data.requires_driver);
                            const specificCfg = specificConfigs[item.key] || {
                                mode: 'new_dates',
                                rawDays: '',
                            };
                            const validation = validationByKey.get(item.key);

                            return (
                                <div
                                    key={item.key}
                                    className={cn(
                                        'rounded-xl border p-3.5 transition-colors space-y-2.5',
                                        isChecked
                                            ? isDiaria
                                                ? 'border-amber-500/50 bg-amber-500/[0.06]'
                                                : 'border-primary/50 bg-primary/[0.06]'
                                            : 'border-border bg-elevated/40'
                                    )}
                                >
                                    <label className="flex items-start gap-3 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => toggleKey(item.key)}
                                            className="mt-1 h-4 w-4 rounded accent-primary cursor-pointer"
                                        />
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={cn(
                                                        'badge-pill text-[9px] font-bold border uppercase',
                                                        isDiaria
                                                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                                            : 'bg-primary/15 text-primary border-primary/30'
                                                    )}
                                                >
                                                    {isDiaria ? (
                                                        <Coins size={10} />
                                                    ) : (
                                                        <Shield size={10} />
                                                    )}
                                                    {item.kind}
                                                </span>
                                                <span className="text-sm font-bold text-foreground truncate">
                                                    {item.data.name}
                                                </span>
                                                <span className="text-xs font-mono font-bold text-secondary">
                                                    ({item.data.abbreviation})
                                                </span>
                                                {item.duplicateAbbr && (
                                                    <span className="badge-pill text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                                        Sigla já existe neste mês
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-secondary font-mono">
                                                <span>
                                                    {item.data.start_time || '00:00'}–{item.data.end_time || '23:59'}
                                                </span>
                                                <span>• {item.data.personnel_count || 1} PM(s)/turno</span>
                                                <span className="inline-flex items-center gap-1 font-sans">
                                                    • <Truck size={11} /> {DRIVER_LABEL[driverMode]}
                                                </span>
                                                {item.hasSpecificDays && (
                                                    <span className="inline-flex items-center gap-1 font-sans text-amber-400 font-semibold">
                                                        • <Calendar size={11} /> Datas específicas
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </label>

                                    {isChecked && item.hasSpecificDays && (
                                        <div className="ml-7 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
                                            <div className="text-amber-300 font-semibold flex items-start gap-2">
                                                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                                                <span>
                                                    Em {formatMonthIsoLabel(sourceMonth)} usava dias específicos:{' '}
                                                    <strong className="font-mono">
                                                        {item.data.specific_days}
                                                    </strong>
                                                    . Defina os dias para {formatMonthIsoLabel(targetMonth)}:
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-4 text-[11px]">
                                                <label className="inline-flex items-center gap-1.5 cursor-pointer text-foreground font-medium">
                                                    <input
                                                        type="radio"
                                                        name={`spec-mode-${item.key}`}
                                                        checked={specificCfg.mode === 'new_dates'}
                                                        onChange={() =>
                                                            setSpecificConfigs((prev) => ({
                                                                ...prev,
                                                                [item.key]: {
                                                                    ...specificCfg,
                                                                    mode: 'new_dates',
                                                                },
                                                            }))
                                                        }
                                                    />
                                                    Informar novas datas (obrigatório)
                                                </label>
                                                <label className="inline-flex items-center gap-1.5 cursor-pointer text-foreground font-medium">
                                                    <input
                                                        type="radio"
                                                        name={`spec-mode-${item.key}`}
                                                        checked={specificCfg.mode === 'weekday_mask'}
                                                        onChange={() =>
                                                            setSpecificConfigs((prev) => ({
                                                                ...prev,
                                                                [item.key]: {
                                                                    ...specificCfg,
                                                                    mode: 'weekday_mask',
                                                                },
                                                            }))
                                                        }
                                                    />
                                                    Usar máscara semanal (limpar datas fixas)
                                                </label>
                                            </div>

                                            {specificCfg.mode === 'new_dates' && (
                                                <div className="space-y-1">
                                                    <input
                                                        type="text"
                                                        value={specificCfg.rawDays}
                                                        onChange={(e) =>
                                                            setSpecificConfigs((prev) => ({
                                                                ...prev,
                                                                [item.key]: {
                                                                    mode: 'new_dates',
                                                                    rawDays: e.target.value,
                                                                },
                                                            }))
                                                        }
                                                        placeholder="Ex.: 5, 12, 19, 26"
                                                        className={cn(
                                                            'input-field w-full text-xs font-mono',
                                                            validation && !validation.valid && 'border-rose-500/60'
                                                        )}
                                                    />
                                                    {validation && !validation.valid ? (
                                                        <p className="text-[11px] text-rose-400 font-medium">
                                                            {validation.error}
                                                        </p>
                                                    ) : validation?.normalized ? (
                                                        <p className="text-[11px] text-emerald-400 font-medium">
                                                            Dias validados: {validation.normalized}
                                                        </p>
                                                    ) : null}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                <div className="px-5 py-3.5 border-t border-border bg-elevated/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="text-xs text-secondary">
                        <strong className="text-foreground">{selectedItems.length}</strong>{' '}
                        modalidade(s) selecionada(s)
                        {hasValidationErrors && (
                            <span className="text-rose-400 font-semibold ml-2">
                                • Preencha as datas específicas pendentes
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={importing}
                            className="btn-secondary text-xs py-2 px-3.5"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            disabled={importing || selectedItems.length === 0 || hasValidationErrors}
                            onClick={handleConfirm}
                            className="btn-primary text-xs py-2 px-4 disabled:opacity-50"
                        >
                            {importing ? (
                                <RefreshCw size={14} className="animate-spin" />
                            ) : (
                                <Check size={14} />
                            )}
                            {importing
                                ? 'Importando...'
                                : `Importar ${selectedItems.length} modalidade(s)`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
