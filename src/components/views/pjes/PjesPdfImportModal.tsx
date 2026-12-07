import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle,
    CheckCircle2,
    FileText,
    FileUp,
    Info,
    RotateCcw,
    Save,
    ShieldAlert,
    Upload,
    UserCheck,
    UserX,
    X,
} from 'lucide-react';
import { Person, getRankWeight } from '../../../types';
import { cn } from '../../../lib/utils';
import {
    ParsedSeiDeclaration,
    SeiPdfParseResult,
    extractPdfPageTexts,
    parseSeiPjesPages,
} from '../../../logic/pjesPdfParser';

export interface AptitudeSummary {
    status: 'APTO' | 'RESTRICAO' | 'INAPTO';
    label: string;
    color: string;
}

export interface ExistingVolunteerSnapshot {
    is_volunteer: boolean;
    quota_limit: number;
    is_diaria_volunteer: boolean;
    diaria_quota_limit: number;
}

interface PjesPdfImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    personnel: Person[];
    currentMonth: string;
    existingVolData: Record<string, ExistingVolunteerSnapshot>;
    getAptitude: (p: Person) => AptitudeSummary;
    onConfirmImport: (payload: {
        mode: 'replace' | 'merge';
        entries: Array<{ personnelId: string; quotaLimit: number }>;
    }) => Promise<void>;
}

interface ReviewRow {
    uid: string;
    decl: ParsedSeiDeclaration;
    personId: string | null;
    quota: number;
    selected: boolean;
}

type ReviewFilter = 'all' | 'selected' | 'alerts' | 'unmatched';

function formatMonthLabel(monthIso: string): string {
    const [y, m] = monthIso.split('-').map(Number);
    if (!y || !m) return monthIso;
    const label = new Date(y, m - 1, 1).toLocaleString('pt-BR', {
        month: 'long',
        year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export const PjesPdfImportModal = ({
    isOpen,
    onClose,
    personnel,
    currentMonth,
    existingVolData,
    getAptitude,
    onConfirmImport,
}: PjesPdfImportModalProps) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [stage, setStage] = useState<'upload' | 'review'>('upload');
    const [parsing, setParsing] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [parseError, setParseError] = useState<string | null>(null);
    const [fileName, setFileName] = useState('');
    const [parseResult, setParseResult] = useState<SeiPdfParseResult | null>(null);
    const [rows, setRows] = useState<ReviewRow[]>([]);
    const [mode, setMode] = useState<'replace' | 'merge'>('replace');
    const [filter, setFilter] = useState<ReviewFilter>('all');
    const [saving, setSaving] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const personnelById = useMemo(
        () => new Map(personnel.map((p) => [p.id, p])),
        [personnel]
    );

    const sortedPersonnel = useMemo(() => {
        return [...personnel].sort((a, b) => {
            const wA = getRankWeight(a.rank);
            const wB = getRankWeight(b.rank);
            if (wA !== wB) return wA - wB;
            return (a.war_name || '').localeCompare(b.war_name || '');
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
        setMode('replace');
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
        const lowerName = file.name.toLowerCase();
        if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
            setParseError('Selecione um arquivo PDF válido gerado pelo SEI.');
            return;
        }

        setParsing(true);
        setParseError(null);
        setSubmitError(null);
        setFileName(file.name);

        try {
            const pages = await extractPdfPageTexts(file);
            const parsed = parseSeiPjesPages(pages, personnel, currentMonth);

            if (parsed.declarations.length === 0) {
                setParseError(
                    'Nenhuma declaração "Habilitação ao PJES" foi encontrada neste PDF. Verifique se o arquivo é o PDF de declarações do SEI.'
                );
                setParsing(false);
                return;
            }

            const initialRows: ReviewRow[] = parsed.declarations.map((decl) => {
                const person = decl.matchedPersonId
                    ? personnelById.get(decl.matchedPersonId) || null
                    : null;
                const apt = person ? getAptitude(person) : null;
                const selected =
                    Boolean(person) &&
                    !decl.isDuplicateSuperseded &&
                    apt?.status !== 'INAPTO';

                return {
                    uid: decl.uid,
                    decl,
                    personId: person ? person.id : null,
                    quota: decl.quota,
                    selected,
                };
            });

            setParseResult(parsed);
            setRows(initialRows);
            setStage('review');
        } catch (err: any) {
            console.error('Erro ao ler PDF do SEI:', err);
            setParseError(
                'Não foi possível ler este arquivo PDF. ' + (err?.message || String(err))
            );
        } finally {
            setParsing(false);
        }
    };

    const stats = useMemo(() => {
        const selectedCount = rows.filter((r) => r.selected && r.personId).length;
        const unmatchedCount = rows.filter((r) => !r.personId).length;
        const alertCount = rows.filter((r) => {
            if (!r.personId) return true;
            if (r.decl.warnings.length > 0) return true;
            const p = personnelById.get(r.personId);
            if (!p) return false;
            return getAptitude(p).status !== 'APTO';
        }).length;

        const selectedPersonIds = new Set(
            rows.filter((r) => r.selected && r.personId).map((r) => r.personId as string)
        );
        const unmarkedCount =
            mode === 'replace'
                ? Object.entries(existingVolData).filter(
                      ([id, v]) => v.is_volunteer && !selectedPersonIds.has(id)
                  ).length
                : 0;

        return {
            total: rows.length,
            selectedCount,
            unmatchedCount,
            alertCount,
            unmarkedCount,
        };
    }, [rows, personnelById, getAptitude, mode, existingVolData]);

    const filteredRows = useMemo(() => {
        return rows.filter((r) => {
            if (filter === 'selected') return r.selected && Boolean(r.personId);
            if (filter === 'unmatched') return !r.personId;
            if (filter === 'alerts') {
                if (!r.personId) return true;
                if (r.decl.warnings.length > 0) return true;
                const p = personnelById.get(r.personId);
                return p ? getAptitude(p).status !== 'APTO' : false;
            }
            return true;
        });
    }, [rows, filter, personnelById, getAptitude]);

    if (!isOpen) return null;

    const toggleRowSelection = (uid: string, checked: boolean) => {
        setRows((prev) => {
            const target = prev.find((r) => r.uid === uid);
            if (!target || !target.personId) return prev;
            return prev.map((r) => {
                if (r.uid === uid) return { ...r, selected: checked };
                // Evita duplicidade caso duas linhas apontem para o mesmo policial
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
        const apt = person ? getAptitude(person) : null;
        const shouldSelect = Boolean(person) && apt?.status !== 'INAPTO';

        setRows((prev) =>
            prev.map((r) => {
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
            })
        );
    };

    const changeRowQuota = (uid: string, rawVal: string) => {
        const parsed = parseInt(rawVal, 10);
        const clamped = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(100, parsed));
        setRows((prev) =>
            prev.map((r) => (r.uid === uid ? { ...r, quota: clamped } : r))
        );
    };

    const handleSubmit = async () => {
        setSaving(true);
        setSubmitError(null);
        try {
            const entryMap = new Map<string, number>();
            for (const row of rows) {
                if (!row.selected || !row.personId) continue;
                entryMap.set(row.personId, row.quota);
            }
            const entries = Array.from(entryMap.entries()).map(([personnelId, quotaLimit]) => ({
                personnelId,
                quotaLimit,
            }));

            await onConfirmImport({ mode, entries });
            onClose();
        } catch (err: any) {
            console.error('Erro ao aplicar importação de PDF:', err);
            setSubmitError('Falha ao salvar voluntários no banco: ' + (err?.message || String(err)));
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
                className="card-panel w-full max-w-5xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                            <FileUp size={20} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                Importar Declarações PJES (PDF do SEI)
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                Mês de destino: <strong className="text-foreground">{formatMonthLabel(currentMonth)}</strong> • Atualiza somente voluntários e cotas de PJES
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
                        accept=".pdf,application/pdf"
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
                                    const file = e.dataTransfer.files?.[0];
                                    handleFile(file);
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
                                <div className="w-14 h-14 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
                                    {parsing ? (
                                        <RotateCcw size={26} className="animate-spin" />
                                    ) : (
                                        <Upload size={26} />
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm font-bold text-foreground">
                                        {parsing
                                            ? `Lendo declarações de ${fileName}...`
                                            : 'Clique ou arraste o PDF do SEI aqui'}
                                    </p>
                                    <p className="text-xs text-secondary max-w-md mx-auto">
                                        Aceita o PDF consolidado do processo &ldquo;Voluntário ao PJES&rdquo; gerado pelo SEI-PE. A leitura acontece 100% no seu navegador antes de salvar.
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
                                        <FileText size={16} />
                                        Selecionar PDF do SEI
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
                                    O que o leitor automático confere para você:
                                </div>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Cruza matrícula e assinatura eletrônica do SEI com o Pecúlio (inclusive quando o corpo vem com campos em branco).</li>
                                    <li>Alerta divergências entre número e extenso (ex.: <code>06 (DOZE)</code>) e duplicidades/retificações no mesmo PDF.</li>
                                    <li>Sinaliza quem está <strong>Inapto</strong> (Férias/Afastado) no mês já desmarcado por padrão, preservando suas marcações de <strong>Diárias</strong>.</li>
                                </ul>
                            </div>
                        </div>
                    )}

                    {stage === 'review' && parseResult && (
                        <>
                            {parseResult.monthMismatch && (
                                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5">
                                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                                    <div>
                                        <strong>Atenção ao mês do processo:</strong> o rodapé do PDF indica{' '}
                                        <strong>{parseResult.detectedMonthLabel || parseResult.detectedMonthIso}</strong>, mas a aba está em{' '}
                                        <strong>{formatMonthLabel(currentMonth)}</strong>. Confira antes de aplicar.
                                    </div>
                                </div>
                            )}

                            {/* Mode selector */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setMode('replace')}
                                    className={cn(
                                        'p-3.5 rounded-xl border text-left transition-all',
                                        mode === 'replace'
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border bg-elevated/40 hover:border-border/90'
                                    )}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-foreground">
                                            Substituir lista PJES do mês (Padrão)
                                        </span>
                                        {mode === 'replace' && (
                                            <CheckCircle2 size={15} className="text-primary shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-[11px] text-secondary mt-1">
                                        Mantém como voluntários PJES apenas os selecionados abaixo; desmarca os demais deste mês.
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setMode('merge')}
                                    className={cn(
                                        'p-3.5 rounded-xl border text-left transition-all',
                                        mode === 'merge'
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border bg-elevated/40 hover:border-border/90'
                                    )}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-foreground">
                                            Apenas somar / atualizar
                                        </span>
                                        {mode === 'merge' && (
                                            <CheckCircle2 size={15} className="text-primary shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-[11px] text-secondary mt-1">
                                        Adiciona ou atualiza as cotas dos PMs do PDF sem desmarcar quem já estava marcado manualmente.
                                    </p>
                                </button>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                {/* Quick filters */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(
                                        [
                                            { id: 'all', label: `Todas (${stats.total})` },
                                            { id: 'selected', label: `Selecionadas (${stats.selectedCount})` },
                                            { id: 'alerts', label: `Com alertas (${stats.alertCount})` },
                                            { id: 'unmatched', label: `Não identificados (${stats.unmatchedCount})` },
                                        ] as const
                                    ).map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setFilter(tab.id)}
                                            className={cn(
                                                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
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
                                    {fileName} • {parseResult.totalPages} págs.
                                    {parseResult.ignoredPages.length > 0 &&
                                        ` (${parseResult.ignoredPages.length} pág. de rodapé ignorada${parseResult.ignoredPages.length > 1 ? 's' : ''})`}
                                    {' '}• <strong className="text-amber-400">Diárias preservadas</strong>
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
                                <div className="overflow-x-auto max-h-[44vh]">
                                    <table className="w-full text-xs border-collapse min-w-[760px]">
                                        <thead className="sticky top-0 z-10 bg-elevated border-b border-border text-[10px] uppercase font-bold text-secondary">
                                            <tr>
                                                <th className="px-3 py-2.5 text-center w-10">Imp.</th>
                                                <th className="px-3 py-2.5 text-left">SEI / Declarante no PDF</th>
                                                <th className="px-3 py-2.5 text-left">Policial no Pecúlio</th>
                                                <th className="px-3 py-2.5 text-center w-28">Cotas PJES</th>
                                                <th className="px-3 py-2.5 text-left">Aptidão & Alertas</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/50">
                                            {filteredRows.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={5}
                                                        className="px-4 py-8 text-center text-secondary italic"
                                                    >
                                                        Nenhuma declaração neste filtro.
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredRows.map((row) => {
                                                    const person = row.personId
                                                        ? personnelById.get(row.personId) || null
                                                        : null;
                                                    const apt = person ? getAptitude(person) : null;
                                                    const existing = person
                                                        ? existingVolData[person.id]
                                                        : undefined;

                                                    return (
                                                        <tr
                                                            key={row.uid}
                                                            className={cn(
                                                                'transition-colors',
                                                                row.selected
                                                                    ? 'hover:bg-surface-hover/60'
                                                                    : 'bg-elevated/25 opacity-80'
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
                                                                    className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed mt-0.5"
                                                                />
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                <div className="font-semibold text-foreground">
                                                                    {row.decl.signerName ||
                                                                        row.decl.bodyName ||
                                                                        'Nome não identificado'}
                                                                </div>
                                                                <div className="text-[11px] text-secondary font-mono mt-0.5">
                                                                    p. {row.decl.pageNumber}
                                                                    {row.decl.seiCode
                                                                        ? ` • #${row.decl.seiCode}`
                                                                        : ''}
                                                                    {row.decl.matriculaDigits
                                                                        ? ` • Mat. ${row.decl.rawMatricula || row.decl.matriculaDigits}`
                                                                        : ' • Sem mat.'}
                                                                </div>
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                {person && row.decl.matchMethod !== 'NAO_ENCONTRADO' ? (
                                                                    <div className="flex flex-col gap-1">
                                                                        <div className="flex items-center gap-1.5 text-foreground font-semibold">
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
                                                                        {row.decl.warnings.some(
                                                                            (w) =>
                                                                                w.code ===
                                                                                'NAME_MATRICULA_MISMATCH'
                                                                        ) && (
                                                                            <select
                                                                                value={row.personId || ''}
                                                                                onChange={(e) =>
                                                                                    changeRowPerson(
                                                                                        row.uid,
                                                                                        e.target.value
                                                                                    )
                                                                                }
                                                                                className="input-field !py-1 !px-2 text-[11px]"
                                                                            >
                                                                                <option value="">
                                                                                    — Não vincular —
                                                                                </option>
                                                                                {sortedPersonnel.map((p) => (
                                                                                    <option
                                                                                        key={p.id}
                                                                                        value={p.id}
                                                                                    >
                                                                                        {p.rank} {p.war_name} ({p.id_number})
                                                                                    </option>
                                                                                ))}
                                                                            </select>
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

                                                            <td className="px-3 py-2.5 text-center align-top">
                                                                <input
                                                                    type="number"
                                                                    min={0}
                                                                    max={100}
                                                                    value={row.quota}
                                                                    onChange={(e) =>
                                                                        changeRowQuota(
                                                                            row.uid,
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className="input-field w-20 !px-2 !py-1 text-xs text-center font-mono tabular-nums mx-auto"
                                                                />
                                                                {existing?.is_volunteer &&
                                                                    existing.quota_limit !== row.quota && (
                                                                        <div className="text-[10px] text-secondary mt-0.5">
                                                                            era {existing.quota_limit}
                                                                        </div>
                                                                    )}
                                                            </td>

                                                            <td className="px-3 py-2.5 align-top">
                                                                <div className="flex flex-col gap-1">
                                                                    {apt && (
                                                                        <span
                                                                            className={cn(
                                                                                'inline-flex items-center gap-1 font-bold text-[10px] uppercase',
                                                                                apt.color
                                                                            )}
                                                                        >
                                                                            {apt.status === 'INAPTO' && (
                                                                                <ShieldAlert size={12} />
                                                                            )}
                                                                            {apt.label}
                                                                        </span>
                                                                    )}
                                                                    {row.decl.warnings.map((w, idx) => (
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
                                                                            <AlertTriangle size={11} className="shrink-0" />
                                                                            <span>{w.message}</span>
                                                                        </span>
                                                                    ))}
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
                                <strong className="text-foreground">{stats.selectedCount}</strong> voluntário(s) PJES será(ão) salvo(s)
                                {mode === 'replace' && stats.unmarkedCount > 0 && (
                                    <>
                                        {' '}•{' '}
                                        <strong className="text-amber-400">
                                            {stats.unmarkedCount}
                                        </strong>{' '}
                                        atuais serão desmarcado(s)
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
                                    Outro PDF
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
                                    disabled={saving || (stats.selectedCount === 0 && stats.unmarkedCount === 0)}
                                    onClick={handleSubmit}
                                    className="btn-primary px-5 disabled:opacity-50"
                                >
                                    {saving ? (
                                        <RotateCcw size={15} className="animate-spin" />
                                    ) : (
                                        <Save size={15} />
                                    )}
                                    {saving ? 'Aplicando...' : 'Aplicar e Salvar'}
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
