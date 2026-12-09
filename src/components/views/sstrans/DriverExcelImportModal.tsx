import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle,
    Car,
    CheckCircle2,
    FileSpreadsheet,
    Info,
    RotateCcw,
    Save,
    Upload,
    UserCheck,
    UserX,
    X,
} from 'lucide-react';
import { Person, VEHICLE_TYPE_LABELS, Vehicle, VehicleType, getRankWeight } from '../../../types';
import { cn } from '../../../lib/utils';
import {
    DriverSpreadsheetParseResult,
    ParsedDriverRow,
    extractDriverRowsFromXlsx,
    parseDriverSpreadsheetRows,
} from '../../../logic/driverExcelParser';
import {
    checkDriverVehicleCnhCompatibility,
    inferVehicleTypeFromModel,
} from '../../../logic/driverVehicleLogic';

export interface DriverImportApplyItem {
    personnelId: string;
    patch: Partial<Person>;
}

export interface DriverVehicleImportAssignment {
    personnelId: string;
    vehicleTarget: string | null; // vehicleId, '__CREATE__:<prefix>' ou null p/ desvincular
}

export interface DriverVehicleCreateItem {
    prefix: string;
    model: string;
    vehicle_type: VehicleType;
}

interface DriverExcelImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    personnel: Person[];
    vehicles: Vehicle[];
    onConfirmImport: (payload: {
        mode: 'merge' | 'replace';
        updates: DriverImportApplyItem[];
        vehicleAssignments: DriverVehicleImportAssignment[];
        vehiclesToCreate: DriverVehicleCreateItem[];
        enabledCount: number;
        disabledCount: number;
    }) => Promise<void>;
}

interface ReviewDriverRow {
    uid: string;
    parsed: ParsedDriverRow;
    personId: string | null;
    selected: boolean;
    cnhNumber: string;
    cnhCategory: string;
    cnhValidity: string;
    biDesignation: string;
    ccveStatus: ParsedDriverRow['ccveStatus'];
    ccveValidity: string;
    vehicleTarget: string; // '__KEEP__' | '__UNLINK__' | '__CREATE__:<prefix>' | vehicleId
}

type FilterMode = 'all' | 'active' | 'alerts' | 'dispensados' | 'unmatched';

export const DriverExcelImportModal = ({
    isOpen,
    onClose,
    personnel,
    vehicles,
    onConfirmImport,
}: DriverExcelImportModalProps) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [stage, setStage] = useState<'upload' | 'review'>('upload');
    const [parsing, setParsing] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [parseError, setParseError] = useState<string | null>(null);
    const [fileName, setFileName] = useState('');
    const [parseResult, setParseResult] = useState<DriverSpreadsheetParseResult | null>(null);
    const [rows, setRows] = useState<ReviewDriverRow[]>([]);
    const [mode, setMode] = useState<'merge' | 'replace'>('merge');
    const [autoCreateMissingVehicles, setAutoCreateMissingVehicles] = useState(true);
    const [filter, setFilter] = useState<FilterMode>('all');
    const [saving, setSaving] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const personnelById = useMemo(
        () => new Map(personnel.map((p) => [p.id, p])),
        [personnel]
    );

    const activeVehicles = useMemo(
        () =>
            [...vehicles]
                .filter((v) => v.is_active !== false)
                .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || ''))),
        [vehicles]
    );

    const vehiclesById = useMemo(
        () => new Map(activeVehicles.map((v) => [v.id, v])),
        [activeVehicles]
    );

    const sortedPersonnel = useMemo(() => {
        return [...personnel].sort((a, b) => {
            const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
            if (wDiff !== 0) return wDiff;
            return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
        });
    }, [personnel]);

    const resetState = () => {
        setStage('upload');
        setParsing(false);
        setDragging(false);
        setParseError(null);
        setFileName('');
        setParseResult(null);
        setRows([]);
        setMode('merge');
        setAutoCreateMissingVehicles(true);
        setFilter('all');
        setSaving(false);
        setSubmitError(null);
    };

    useEffect(() => {
        if (isOpen) {
            resetState();
        }
    }, [isOpen]);

    const handleFile = async (file: File | null | undefined) => {
        if (!file) return;
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.xlsx')) {
            setParseError('Selecione um arquivo Excel no formato .xlsx.');
            return;
        }

        setParsing(true);
        setParseError(null);
        setSubmitError(null);
        setFileName(file.name);

        try {
            const extracted = await extractDriverRowsFromXlsx(file);
            const parsed = parseDriverSpreadsheetRows(
                extracted.sheetName,
                extracted.rawRows,
                extracted.ignoredRowsCount,
                personnel,
                undefined,
                vehicles
            );

            if (parsed.rows.length === 0) {
                setParseError(
                    'Nenhum registro de motorista foi encontrado nesta planilha. Verifique se ela possui as colunas MAT e NOME COMPLETO.'
                );
                setParsing(false);
                return;
            }

            const seenSelectedPersonIds = new Set<string>();
            const initialRows: ReviewDriverRow[] = parsed.rows.map((item) => {
                const person = item.matchedPersonId
                    ? personnelById.get(item.matchedPersonId) || null
                    : null;
                const alreadyDriver = Boolean(person?.is_driver);

                let shouldSelect = Boolean(person) && (!item.isDispensado || alreadyDriver);
                if (person && shouldSelect) {
                    if (seenSelectedPersonIds.has(person.id)) {
                        shouldSelect = false;
                    } else {
                        seenSelectedPersonIds.add(person.id);
                    }
                }

                const vehicleTarget = item.isDispensado
                    ? '__UNLINK__'
                    : item.matchedVehicleId
                      ? item.matchedVehicleId
                      : item.vehiclePrefixNormalized
                        ? `__CREATE__:${item.vehiclePrefixNormalized}`
                        : '__KEEP__';

                return {
                    uid: item.uid,
                    parsed: item,
                    personId: person ? person.id : null,
                    selected: shouldSelect,
                    cnhNumber: item.cnhNumber,
                    cnhCategory: item.cnhCategory,
                    cnhValidity: item.cnhValidity,
                    biDesignation: item.biDesignation,
                    ccveStatus: item.ccveStatus,
                    ccveValidity: item.ccveValidity,
                    vehicleTarget,
                };
            });

            setParseResult(parsed);
            setRows(initialRows);
            setStage('review');
        } catch (err: any) {
            console.error('Erro ao ler planilha de motoristas:', err);
            setParseError('Não foi possível ler a planilha .xlsx: ' + (err?.message || String(err)));
        } finally {
            setParsing(false);
        }
    };

    const missingVehiclesList = useMemo(() => {
        const map = new Map<
            string,
            { key: string; prefix: string; model: string; vehicle_type: VehicleType; count: number }
        >();

        for (const r of rows) {
            if (!r.selected || !r.personId || r.parsed.isDispensado) continue;
            if (!r.vehicleTarget.startsWith('__CREATE__:')) continue;
            const prefix = r.vehicleTarget.slice('__CREATE__:'.length);
            const model = r.parsed.vehicleModelNormalized || '';
            const vehicleType = r.parsed.inferredVehicleType || inferVehicleTypeFromModel(model);

            const existing = map.get(r.vehicleTarget);
            if (!existing) {
                map.set(r.vehicleTarget, {
                    key: r.vehicleTarget,
                    prefix,
                    model,
                    vehicle_type: vehicleType,
                    count: 1,
                });
            } else {
                existing.count += 1;
                if (!existing.model && model) {
                    existing.model = model;
                    existing.vehicle_type = inferVehicleTypeFromModel(model);
                }
            }
        }

        return Array.from(map.values()).sort((a, b) => a.prefix.localeCompare(b.prefix));
    }, [rows]);

    const stats = useMemo(() => {
        const activeSelected = rows.filter(
            (r) => r.selected && r.personId && !r.parsed.isDispensado
        );
        const dispensadosSelected = rows.filter(
            (r) => r.selected && r.personId && r.parsed.isDispensado
        );
        const activeIds = new Set(activeSelected.map((r) => r.personId as string));
        const dispensadoIds = new Set(dispensadosSelected.map((r) => r.personId as string));

        const extraReplaceDisableCount =
            mode === 'replace'
                ? personnel.filter(
                      (p) =>
                          Boolean(p.is_driver) &&
                          !activeIds.has(p.id) &&
                          !dispensadoIds.has(p.id)
                  ).length
                : 0;

        const alertsCount = rows.filter(
            (r) => !r.personId || r.parsed.warnings.length > 0
        ).length;
        const dispensadosCount = rows.filter((r) => r.parsed.isDispensado).length;
        const unmatchedCount = rows.filter((r) => !r.personId).length;
        const activeCount = rows.filter((r) => !r.parsed.isDispensado).length;

        return {
            total: rows.length,
            activeCount,
            alertsCount,
            dispensadosCount,
            unmatchedCount,
            enabledCount: activeSelected.length,
            disabledCount: dispensadosSelected.length + extraReplaceDisableCount,
        };
    }, [rows, mode, personnel]);

    const filteredRows = useMemo(() => {
        return rows.filter((r) => {
            if (filter === 'active') return !r.parsed.isDispensado;
            if (filter === 'dispensados') return r.parsed.isDispensado;
            if (filter === 'unmatched') return !r.personId;
            if (filter === 'alerts') return !r.personId || r.parsed.warnings.length > 0;
            return true;
        });
    }, [rows, filter]);

    if (!isOpen) return null;

    const toggleRowSelection = (uid: string, checked: boolean) => {
        setRows((prev) => {
            const target = prev.find((r) => r.uid === uid);
            if (!target || !target.personId) return prev;
            return prev.map((r) => {
                if (r.uid === uid) return { ...r, selected: checked };
                if (checked && r.personId === target.personId && r.selected) {
                    return { ...r, selected: false };
                }
                return r;
            });
        });
    };

    const changeRowPerson = (uid: string, newPersonId: string) => {
        const cleanId = newPersonId || null;
        const person = cleanId ? personnelById.get(cleanId) || null : null;
        setRows((prev) => {
            const target = prev.find((r) => r.uid === uid);
            const shouldSelect =
                Boolean(person) &&
                (!target?.parsed.isDispensado || Boolean(person?.is_driver));

            return prev.map((r) => {
                if (r.uid === uid) {
                    return {
                        ...r,
                        personId: cleanId,
                        selected: shouldSelect,
                    };
                }
                if (shouldSelect && cleanId && r.personId === cleanId && r.selected) {
                    return { ...r, selected: false };
                }
                return r;
            });
        });
    };

    const updateRowField = <K extends keyof ReviewDriverRow>(
        uid: string,
        key: K,
        value: ReviewDriverRow[K]
    ) => {
        setRows((prev) =>
            prev.map((r) => (r.uid === uid ? { ...r, [key]: value } : r))
        );
    };

    const handleSubmit = async () => {
        setSaving(true);
        setSubmitError(null);
        try {
            const updatesMap = new Map<string, Partial<Person>>();
            const activeIds = new Set<string>();
            const disabledIds = new Set<string>();
            const assignmentsMap = new Map<string, string | null>();
            const vehiclesToCreateMap = new Map<string, DriverVehicleCreateItem>();

            for (const row of rows) {
                if (!row.selected || !row.personId) continue;
                const currentPerson = personnelById.get(row.personId);

                if (row.parsed.isDispensado) {
                    disabledIds.add(row.personId);
                    updatesMap.set(row.personId, {
                        is_driver: 0,
                        driver_bi_designation: row.biDesignation || 'DISPENSADO',
                    });
                    assignmentsMap.set(row.personId, null);
                    continue;
                }

                activeIds.add(row.personId);
                // Regra: se a validade veio corrompida e o gestor deixou vazia, preserva a validade atual do sistema
                const finalCnhValidity = row.cnhValidity
                    ? row.cnhValidity
                    : row.parsed.cnhValidityInvalidRaw
                      ? currentPerson?.cnh_validity || ''
                      : currentPerson?.cnh_validity || '';

                updatesMap.set(row.personId, {
                    is_driver: 1,
                    cnh_number: row.cnhNumber.trim(),
                    cnh_category: row.cnhCategory.trim().toUpperCase(),
                    cnh_validity: finalCnhValidity,
                    driver_bi_designation: row.biDesignation.trim(),
                    ccve_status: row.ccveStatus || '',
                    ccve_validity:
                        row.ccveStatus === 'ATIVO' || row.ccveStatus === 'VENCIDO'
                            ? row.ccveValidity
                            : '',
                });

                if (row.vehicleTarget === '__UNLINK__') {
                    assignmentsMap.set(row.personId, null);
                } else if (row.vehicleTarget.startsWith('__CREATE__:')) {
                    if (autoCreateMissingVehicles) {
                        const prefix = row.vehicleTarget.slice('__CREATE__:'.length);
                        const model = row.parsed.vehicleModelNormalized || '';
                        const existingCreate = vehiclesToCreateMap.get(row.vehicleTarget);
                        if (!existingCreate) {
                            vehiclesToCreateMap.set(row.vehicleTarget, {
                                prefix,
                                model,
                                vehicle_type:
                                    row.parsed.inferredVehicleType || inferVehicleTypeFromModel(model),
                            });
                        } else if (!existingCreate.model && model) {
                            existingCreate.model = model;
                            existingCreate.vehicle_type = inferVehicleTypeFromModel(model);
                        }
                        assignmentsMap.set(row.personId, row.vehicleTarget);
                    }
                } else if (row.vehicleTarget && row.vehicleTarget !== '__KEEP__') {
                    assignmentsMap.set(row.personId, row.vehicleTarget);
                }
            }

            if (mode === 'replace') {
                for (const p of personnel) {
                    if (Boolean(p.is_driver) && !activeIds.has(p.id) && !disabledIds.has(p.id)) {
                        disabledIds.add(p.id);
                        updatesMap.set(p.id, { is_driver: 0 });
                        assignmentsMap.set(p.id, null);
                    }
                }
            }

            const updates: DriverImportApplyItem[] = Array.from(updatesMap.entries()).map(
                ([personnelId, patch]) => ({ personnelId, patch })
            );
            const vehicleAssignments: DriverVehicleImportAssignment[] = Array.from(
                assignmentsMap.entries()
            ).map(([personnelId, vehicleTarget]) => ({ personnelId, vehicleTarget }));

            await onConfirmImport({
                mode,
                updates,
                vehicleAssignments,
                vehiclesToCreate: autoCreateMissingVehicles
                    ? Array.from(vehiclesToCreateMap.values())
                    : [],
                enabledCount: activeIds.size,
                disabledCount: disabledIds.size,
            });
            onClose();
        } catch (err: any) {
            console.error('Erro ao aplicar planilha de motoristas:', err);
            setSubmitError('Falha ao salvar motoristas: ' + (err?.message || String(err)));
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
            onClick={() => !saving && !parsing && onClose()}
        >
            <div
                className="card-panel w-full max-w-6xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                            <FileSpreadsheet size={20} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                Importar Planilha de Motoristas (SS-TRANS)
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                Atualiza Motorista?, Nº Registro CNH, Categoria, Validade, BI de Designação e CCVE em lote
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={saving || parsing}
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors disabled:opacity-40"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".xlsx"
                        className="hidden"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            handleFile(file);
                            e.target.value = '';
                        }}
                    />

                    {stage === 'upload' && (
                        <div className="space-y-4">
                            <div
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setDragging(true);
                                }}
                                onDragLeave={() => setDragging(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragging(false);
                                    handleFile(e.dataTransfer.files?.[0]);
                                }}
                                onClick={() => !parsing && fileInputRef.current?.click()}
                                className={cn(
                                    'border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3',
                                    dragging
                                        ? 'border-primary bg-primary/10'
                                        : 'border-border hover:border-primary/60 hover:bg-elevated/40',
                                    parsing && 'pointer-events-none opacity-75'
                                )}
                            >
                                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                                    {parsing ? (
                                        <RotateCcw size={26} className="animate-spin" />
                                    ) : (
                                        <Upload size={26} />
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm font-bold text-foreground">
                                        {parsing
                                            ? `Lendo ${fileName}...`
                                            : 'Clique ou arraste a planilha .xlsx da SS-TRANS aqui'}
                                    </p>
                                    <p className="text-xs text-secondary max-w-md mx-auto">
                                        Leitura 100% local no seu navegador. Você poderá revisar todos os dados e corrigir alertas antes de gravar no banco.
                                    </p>
                                </div>
                                {!parsing && (
                                    <button
                                        type="button"
                                        className="btn-primary px-5 mt-1"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            fileInputRef.current?.click();
                                        }}
                                    >
                                        <FileSpreadsheet size={16} />
                                        Selecionar Planilha (.xlsx)
                                    </button>
                                )}
                            </div>

                            {parseError && (
                                <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-2.5">
                                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                                    <span>{parseError}</span>
                                </div>
                            )}

                            <div className="p-4 rounded-xl bg-elevated/60 border border-border/70 text-xs text-secondary space-y-1.5">
                                <div className="font-bold text-foreground flex items-center gap-1.5">
                                    <Info size={14} className="text-primary" />
                                    O que o leitor automático trata para você:
                                </div>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Ignora totais e rascunhos no rodapé e cruza matrícula ou nome completo (mesmo com espaços extras ou divergência de matrícula).</li>
                                    <li>Detecta policiais marcados como <strong>DISPENSADO</strong> no BI para não habilitá-los (ou desabilitá-los caso já estejam ativos).</li>
                                    <li>Sinaliza datas corrompidas (ex.: <code>10/10/20233</code>) para edição manual sem sobrescrever validades já cadastradas no app.</li>
                                    <li>Lê as colunas <strong>VT</strong> e <strong>MODELO</strong>, corrige variações (ex.: <code>XER 300</code> → <code>XRE 300</code>), alerta CNH incompatível e permite criar automaticamente viaturas faltantes na Frota.</li>
                                </ul>
                            </div>
                        </div>
                    )}

                    {stage === 'review' && parseResult && (
                        <>
                            {/* Mode selector */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setMode('merge')}
                                    className={cn(
                                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer',
                                        mode === 'merge'
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border bg-elevated/40 hover:border-border/90'
                                    )}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-foreground">
                                            Atualizar / habilitar os da planilha (Padrão)
                                        </span>
                                        {mode === 'merge' && (
                                            <CheckCircle2 size={15} className="text-primary shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-[11px] text-secondary mt-1">
                                        Atualiza os ativos da planilha e desabilita os marcados como DISPENSADO, mantendo outros motoristas já cadastrados no app.
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setMode('replace')}
                                    className={cn(
                                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer',
                                        mode === 'replace'
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border bg-elevated/40 hover:border-border/90'
                                    )}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-foreground">
                                            Substituir lista completa de motoristas
                                        </span>
                                        {mode === 'replace' && (
                                            <CheckCircle2 size={15} className="text-primary shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-[11px] text-secondary mt-1">
                                        Além de atualizar os selecionados, desmarca como motorista qualquer policial que não constar ativo nesta seleção.
                                    </p>
                                </button>
                            </div>

                            {missingVehiclesList.length > 0 && (
                                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                                    <label className="flex items-start gap-2.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={autoCreateMissingVehicles}
                                            onChange={(e) =>
                                                setAutoCreateMissingVehicles(e.target.checked)
                                            }
                                            className="w-4 h-4 rounded accent-primary cursor-pointer mt-0.5 shrink-0"
                                        />
                                        <div className="text-xs space-y-0.5">
                                            <div className="font-bold text-foreground flex items-center gap-1.5">
                                                <Car size={14} className="text-amber-400" />
                                                Cadastrar automaticamente {missingVehiclesList.length}{' '}
                                                viatura(s) faltante(s) na Gestão de Frota
                                            </div>
                                            <p className="text-[11px] text-secondary">
                                                {autoCreateMissingVehicles
                                                    ? 'As viaturas abaixo serão criadas na Frota com prefixo, modelo normalizado e tipo (Moto / 4 Rodas) antes de vincular os motoristas.'
                                                    : 'Desmarcado: os motoristas serão salvos, mas o vínculo com as viaturas ainda não cadastradas será ignorado.'}
                                            </p>
                                        </div>
                                    </label>
                                    <div className="flex flex-wrap gap-1.5 pl-6">
                                        {missingVehiclesList.map((mv) => (
                                            <span
                                                key={mv.key}
                                                className="px-2 py-0.5 rounded bg-surface border border-amber-500/30 text-[10px] font-semibold text-foreground"
                                            >
                                                VT {mv.prefix}
                                                {mv.model ? ` • ${mv.model}` : ''} (
                                                {VEHICLE_TYPE_LABELS[mv.vehicle_type]}) • {mv.count}{' '}
                                                mot.
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(
                                        [
                                            { id: 'all', label: `Todas (${stats.total})` },
                                            { id: 'active', label: `Ativos (${stats.activeCount})` },
                                            { id: 'alerts', label: `Com alertas (${stats.alertsCount})` },
                                            { id: 'dispensados', label: `Dispensados (${stats.dispensadosCount})` },
                                            { id: 'unmatched', label: `Não identificados (${stats.unmatchedCount})` },
                                        ] as const
                                    ).map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setFilter(tab.id)}
                                            className={cn(
                                                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer',
                                                filter === tab.id
                                                    ? 'bg-primary text-white border-primary'
                                                    : 'bg-elevated/60 text-secondary border-border hover:text-foreground'
                                            )}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                <span className="text-[11px] text-secondary">
                                    Aba &ldquo;{parseResult.sheetName}&rdquo; • {parseResult.totalParsedRows} linhas lidas
                                    {parseResult.ignoredRowsCount > 0 &&
                                        ` (${parseResult.ignoredRowsCount} rascunho(s) de rodapé ignorado(s))`}
                                </span>
                            </div>

                            {submitError && (
                                <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-2">
                                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                                    <span>{submitError}</span>
                                </div>
                            )}

                            {/* Review Table */}
                            <div className="border border-border rounded-xl overflow-hidden bg-surface">
                                <div className="overflow-x-auto max-h-[46vh]">
                                    <table className="w-full text-xs border-collapse min-w-[1200px]">
                                        <thead className="sticky top-0 z-10 bg-elevated border-b border-border text-[10px] uppercase font-bold text-secondary">
                                            <tr>
                                                <th className="px-3 py-2.5 text-center w-10">Apl.</th>
                                                <th className="px-3 py-2.5 text-left">Linha / Planilha</th>
                                                <th className="px-3 py-2.5 text-left w-56">Policial no Pecúlio</th>
                                                <th className="px-3 py-2.5 text-left">CNH (Registro / Cat. / Val.)</th>
                                                <th className="px-3 py-2.5 text-left">BI &amp; CCVE</th>
                                                <th className="px-3 py-2.5 text-left w-48">Viatura (VT)</th>
                                                <th className="px-3 py-2.5 text-left">Alertas</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/50">
                                            {filteredRows.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={7}
                                                        className="px-4 py-8 text-center text-secondary italic"
                                                    >
                                                        Nenhuma linha neste filtro.
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredRows.map((row) => {
                                                    const person = row.personId
                                                        ? personnelById.get(row.personId) || null
                                                        : null;
                                                    const willDisable =
                                                        row.selected &&
                                                        Boolean(row.personId) &&
                                                        row.parsed.isDispensado;
                                                    const targetVehType: VehicleType | null =
                                                        row.vehicleTarget === '__KEEP__' ||
                                                        row.vehicleTarget === '__UNLINK__'
                                                            ? null
                                                            : row.vehicleTarget.startsWith('__CREATE__:')
                                                              ? row.parsed.inferredVehicleType
                                                              : vehiclesById.get(row.vehicleTarget)
                                                                    ?.vehicle_type || null;
                                                    const liveCompat =
                                                        !row.parsed.isDispensado && targetVehType
                                                            ? checkDriverVehicleCnhCompatibility(
                                                                  row.cnhCategory,
                                                                  targetVehType
                                                              )
                                                            : { compatible: true };

                                                    return (
                                                        <tr
                                                            key={row.uid}
                                                            className={cn(
                                                                'transition-colors',
                                                                row.selected
                                                                    ? 'hover:bg-surface-hover/60'
                                                                    : 'bg-elevated/25 opacity-75'
                                                            )}
                                                        >
                                                            <td className="px-3 py-2.5 text-center align-top">
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={!row.personId}
                                                                    checked={row.selected}
                                                                    onChange={(e) =>
                                                                        toggleRowSelection(
                                                                            row.uid,
                                                                            e.target.checked
                                                                        )
                                                                    }
                                                                    className="w-4 h-4 rounded border-border bg-elevated text-primary cursor-pointer disabled:opacity-40 mt-0.5"
                                                                />
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                <div className="font-semibold text-foreground">
                                                                    {row.parsed.rank} {row.parsed.fullName}
                                                                </div>
                                                                <div className="text-[11px] text-secondary font-mono mt-0.5">
                                                                    Linha {row.parsed.rowNumber} • Mat. {row.parsed.rawMatricula || '—'}
                                                                </div>
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                {person && row.parsed.matchMethod !== 'NAO_ENCONTRADO' ? (
                                                                    <div className="space-y-1">
                                                                        <div className="flex items-center gap-1.5 font-semibold text-foreground">
                                                                            <UserCheck
                                                                                size={13}
                                                                                className="text-success shrink-0"
                                                                            />
                                                                            <span>
                                                                                {person.rank} {person.war_name}
                                                                            </span>
                                                                            <span className="text-[10px] font-mono text-secondary">
                                                                                ({person.id_number})
                                                                            </span>
                                                                        </div>
                                                                        {willDisable && (
                                                                            <span className="inline-block px-1.5 py-0.5 rounded bg-danger/15 text-danger border border-danger/30 text-[10px] font-bold">
                                                                                Desabilitar motorista
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <div className="space-y-1">
                                                                        <div className="flex items-center gap-1 text-danger text-[11px] font-semibold">
                                                                            <UserX size={13} />
                                                                            <span>
                                                                                {person
                                                                                    ? `${person.rank} ${person.war_name}`
                                                                                    : 'Vincular manualmente'}
                                                                            </span>
                                                                        </div>
                                                                        <select
                                                                            value={row.personId || ''}
                                                                            onChange={(e) =>
                                                                                changeRowPerson(
                                                                                    row.uid,
                                                                                    e.target.value
                                                                                )
                                                                            }
                                                                            className="input-field !py-1 !px-2 text-[11px] w-full"
                                                                        >
                                                                            <option value="">
                                                                                Selecionar policial...
                                                                            </option>
                                                                            {sortedPersonnel.map((p) => (
                                                                                <option key={p.id} value={p.id}>
                                                                                    {p.rank} {p.war_name} ({p.id_number})
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    </div>
                                                                )}
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <input
                                                                        type="text"
                                                                        value={row.cnhNumber}
                                                                        onChange={(e) =>
                                                                            updateRowField(
                                                                                row.uid,
                                                                                'cnhNumber',
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        placeholder="Registro CNH"
                                                                        className="input-field !py-1 !px-2 text-[11px] font-mono w-28"
                                                                    />
                                                                    <input
                                                                        type="text"
                                                                        maxLength={4}
                                                                        value={row.cnhCategory}
                                                                        onChange={(e) =>
                                                                            updateRowField(
                                                                                row.uid,
                                                                                'cnhCategory',
                                                                                e.target.value.toUpperCase()
                                                                            )
                                                                        }
                                                                        placeholder="Cat."
                                                                        className="input-field !py-1 !px-1.5 text-[11px] text-center font-bold uppercase w-12"
                                                                    />
                                                                    <input
                                                                        type="date"
                                                                        value={row.cnhValidity}
                                                                        onChange={(e) =>
                                                                            updateRowField(
                                                                                row.uid,
                                                                                'cnhValidity',
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className={cn(
                                                                            'input-field !py-1 !px-2 text-[11px] w-32',
                                                                            !row.cnhValidity &&
                                                                                row.parsed.cnhValidityInvalidRaw &&
                                                                                'border-amber-500/60'
                                                                        )}
                                                                    />
                                                                </div>
                                                                {!row.cnhValidity &&
                                                                    row.parsed.cnhValidityInvalidRaw &&
                                                                    person?.cnh_validity && (
                                                                        <div className="text-[10px] text-amber-300 mt-0.5">
                                                                            Em branco = mantém atual ({person.cnh_validity})
                                                                        </div>
                                                                    )}
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top space-y-1">
                                                                <input
                                                                    type="text"
                                                                    value={row.biDesignation}
                                                                    onChange={(e) =>
                                                                        updateRowField(
                                                                            row.uid,
                                                                            'biDesignation',
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    placeholder="BI Designação"
                                                                    className="input-field !py-1 !px-2 text-[11px] w-full min-w-[150px]"
                                                                />
                                                                <div className="flex items-center gap-1.5">
                                                                    <select
                                                                        value={row.ccveStatus}
                                                                        onChange={(e) =>
                                                                            updateRowField(
                                                                                row.uid,
                                                                                'ccveStatus',
                                                                                e.target.value as ParsedDriverRow['ccveStatus']
                                                                            )
                                                                        }
                                                                        className="input-field !py-1 !px-1.5 text-[11px] w-28"
                                                                    >
                                                                        <option value="">Sem info</option>
                                                                        <option value="ATIVO">CCVE Ativo</option>
                                                                        <option value="VENCIDO">CCVE Vencido</option>
                                                                        <option value="NAO_TEM">Não tem</option>
                                                                        <option value="DESCONHECIDO">Não sabe</option>
                                                                    </select>
                                                                    {(row.ccveStatus === 'ATIVO' ||
                                                                        row.ccveStatus === 'VENCIDO') && (
                                                                        <input
                                                                            type="date"
                                                                            value={row.ccveValidity}
                                                                            onChange={(e) =>
                                                                                updateRowField(
                                                                                    row.uid,
                                                                                    'ccveValidity',
                                                                                    e.target.value
                                                                                )
                                                                            }
                                                                            className="input-field !py-1 !px-1.5 text-[11px] w-32"
                                                                        />
                                                                    )}
                                                                </div>
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top space-y-1">
                                                                <select
                                                                    disabled={row.parsed.isDispensado}
                                                                    value={row.vehicleTarget}
                                                                    onChange={(e) =>
                                                                        updateRowField(
                                                                            row.uid,
                                                                            'vehicleTarget',
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className={cn(
                                                                        'input-field !py-1 !px-2 text-[11px] w-44 disabled:opacity-50',
                                                                        !liveCompat.compatible &&
                                                                            'border-rose-500/60 text-rose-400'
                                                                    )}
                                                                >
                                                                    <option value="__KEEP__">
                                                                        Manter atual / sem VT
                                                                    </option>
                                                                    <option value="__UNLINK__">
                                                                        Sem viatura (desvincular)
                                                                    </option>
                                                                    {row.parsed.vehiclePrefixNormalized &&
                                                                        !row.parsed.matchedVehicleId && (
                                                                            <option
                                                                                value={`__CREATE__:${row.parsed.vehiclePrefixNormalized}`}
                                                                            >
                                                                                + Criar VT{' '}
                                                                                {
                                                                                    row.parsed
                                                                                        .vehiclePrefixNormalized
                                                                                }
                                                                                {row.parsed
                                                                                    .vehicleModelNormalized
                                                                                    ? ` • ${row.parsed.vehicleModelNormalized}`
                                                                                    : ''}
                                                                            </option>
                                                                        )}
                                                                    {activeVehicles.map((v) => (
                                                                        <option key={v.id} value={v.id}>
                                                                            VT {v.prefix}
                                                                            {v.model
                                                                                ? ` • ${v.model}`
                                                                                : ''}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                                {row.parsed.vehiclePrefixRaw && (
                                                                    <div className="text-[10px] text-secondary truncate max-w-[175px]">
                                                                        Planilha: {row.parsed.vehiclePrefixRaw}{' '}
                                                                        {row.parsed.vehicleModelNormalized ||
                                                                            ''}
                                                                    </div>
                                                                )}
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                <div className="flex flex-col gap-1">
                                                                    {!liveCompat.compatible &&
                                                                        liveCompat.reason && (
                                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border w-fit bg-danger/10 text-danger border-danger/30">
                                                                                <AlertTriangle
                                                                                    size={11}
                                                                                    className="shrink-0"
                                                                                />
                                                                                <span>
                                                                                    {liveCompat.reason}
                                                                                </span>
                                                                            </span>
                                                                        )}
                                                                    {row.parsed.warnings.filter(
                                                                        (w) =>
                                                                            w.code !==
                                                                            'CNH_VEHICLE_INCOMPATIBLE'
                                                                    ).length === 0 &&
                                                                    liveCompat.compatible ? (
                                                                        <span className="text-[11px] text-success font-semibold">
                                                                            OK
                                                                        </span>
                                                                    ) : (
                                                                        row.parsed.warnings
                                                                            .filter(
                                                                                (w) =>
                                                                                    w.code !==
                                                                                    'CNH_VEHICLE_INCOMPATIBLE'
                                                                            )
                                                                            .map((w, idx) => (
                                                                            <span
                                                                                key={idx}
                                                                                className={cn(
                                                                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border w-fit',
                                                                                    w.severity === 'danger' &&
                                                                                        'bg-danger/10 text-danger border-danger/30',
                                                                                    w.severity === 'warning' &&
                                                                                        'bg-amber-500/15 text-amber-300 border-amber-500/30',
                                                                                    w.severity === 'info' &&
                                                                                        'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                                                                )}
                                                                            >
                                                                                <AlertTriangle
                                                                                    size={11}
                                                                                    className="shrink-0"
                                                                                />
                                                                                <span>{w.message}</span>
                                                                            </span>
                                                                        ))
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 bg-elevated/80 border-t border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
                    {stage === 'review' ? (
                        <>
                            <div className="text-xs text-secondary">
                                <strong className="text-foreground">{stats.enabledCount}</strong> motorista(s) atualizado(s)/habilitado(s)
                                {stats.disabledCount > 0 && (
                                    <>
                                        {' '}•{' '}
                                        <strong className="text-danger">{stats.disabledCount}</strong>{' '}
                                        desabilitado(s)
                                    </>
                                )}
                            </div>
                            <div className="flex items-center gap-2 ml-auto">
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                        resetState();
                                        setTimeout(() => fileInputRef.current?.click(), 50);
                                    }}
                                    className="px-3 py-2 rounded-lg text-xs font-semibold border border-border bg-surface hover:bg-surface-hover text-secondary hover:text-foreground transition-colors disabled:opacity-50"
                                >
                                    Outra Planilha
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-lg text-xs font-semibold border border-border bg-surface hover:bg-surface-hover text-secondary hover:text-foreground transition-colors disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={
                                        saving ||
                                        (stats.enabledCount === 0 && stats.disabledCount === 0)
                                    }
                                    onClick={handleSubmit}
                                    className="btn-primary px-5 disabled:opacity-50"
                                >
                                    {saving ? (
                                        <RotateCcw size={15} className="animate-spin" />
                                    ) : (
                                        <Save size={15} />
                                    )}
                                    {saving ? 'Salvando...' : 'Aplicar e Salvar em Lote'}
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="ml-auto">
                            <button
                                type="button"
                                disabled={parsing}
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg text-xs font-semibold border border-border bg-surface hover:bg-surface-hover text-secondary hover:text-foreground transition-colors"
                            >
                                Fechar
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};
