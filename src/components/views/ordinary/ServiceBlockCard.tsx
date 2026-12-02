import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Person, RosterRole, ServiceBlock } from '../../../types';
import { cn } from '../../../lib/utils';

export interface OrdinarySearchState {
    blockId: string;
    lineId: string;
    assignmentId: string;
    field: 'warName' | 'matricula';
    query: string;
}

interface PersonnelLineStatus {
    type: string;
    color: string;
    icon: React.ReactNode;
}

interface ServiceBlockCardProps {
    block: ServiceBlock;
    shiftPatterns: string[];
    canEdit: boolean;
    searchState: OrdinarySearchState | null;
    searchResults: Person[];
    setSearchState: React.Dispatch<React.SetStateAction<OrdinarySearchState | null>>;
    getPersonnelStatusOnLine: (personId: string | null, daysStr: string) => PersonnelLineStatus | null;
    onUpdateBlock: (blockId: string, updater: (block: ServiceBlock) => ServiceBlock) => void;
    onDeleteBlock: (blockId: string) => void;
    onAddLine: (blockId: string) => void;
    onAddAssignment: (blockId: string, lineId: string) => void;
    onSelectPersonnel: (blockId: string, lineId: string, assignmentId: string, person: Person) => void;
    onGenerateStandardLines: (blockId: string, pattern: string) => void;
}

export const ServiceBlockCard: React.FC<ServiceBlockCardProps> = ({
    block,
    shiftPatterns,
    canEdit,
    searchState,
    searchResults,
    setSearchState,
    getPersonnelStatusOnLine,
    onUpdateBlock,
    onDeleteBlock,
    onAddLine,
    onAddAssignment,
    onSelectPersonnel,
    onGenerateStandardLines,
}) => {
    return (
        <div className="card-panel transition-all hover:border-primary/30">
            <div className="bg-elevated p-4 border-b border-border rounded-t-[0.875rem] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                    <input
                        value={block.title}
                        onChange={(e) =>
                            onUpdateBlock(block.id, (b) => ({
                                ...b,
                                title: e.target.value.toUpperCase(),
                            }))
                        }
                        disabled={!canEdit}
                        className="input-field w-full font-bold text-base uppercase py-1.5 disabled:opacity-70"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={block.shift_pattern}
                        onChange={(e) =>
                            onUpdateBlock(block.id, (b) => ({
                                ...b,
                                shift_pattern: e.target.value,
                            }))
                        }
                        disabled={!canEdit}
                        className="input-field text-xs py-1.5 text-center disabled:opacity-70"
                    >
                        {shiftPatterns.map((p) => (
                            <option key={p} value={p}>
                                {p}
                            </option>
                        ))}
                    </select>

                    <input
                        value={block.shift_time}
                        onChange={(e) =>
                            onUpdateBlock(block.id, (b) => ({
                                ...b,
                                shift_time: e.target.value,
                            }))
                        }
                        disabled={!canEdit}
                        className="input-field text-xs py-1.5 w-32 text-center disabled:opacity-70"
                    />

                    {canEdit && (
                        <>
                            <button
                                type="button"
                                onClick={() => onAddLine(block.id)}
                                className="btn-secondary text-xs py-1.5 px-3"
                                title="Adicionar nova linha de dias"
                            >
                                <Plus size={14} />
                                Linha
                            </button>
                            <button
                                type="button"
                                onClick={() => onDeleteBlock(block.id)}
                                className="btn-secondary text-danger hover:bg-danger/10 hover:border-danger/30 p-2"
                                title="Excluir bloco de serviço"
                            >
                                <Trash2 size={15} />
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className="p-4 space-y-4">
                {block.roster_lines.map((line) => (
                    <div
                        key={line.id}
                        className="bg-surface/40 rounded-xl border border-border"
                    >
                        <div className="bg-elevated px-3 py-2 border-b border-border rounded-t-xl flex items-center gap-3">
                            <span className="text-[11px] font-bold text-primary uppercase shrink-0">
                                DIAS:
                            </span>
                            <input
                                value={line.days}
                                onChange={(e) =>
                                    onUpdateBlock(block.id, (b) => ({
                                        ...b,
                                        roster_lines: b.roster_lines.map((l) =>
                                            l.id === line.id ? { ...l, days: e.target.value } : l
                                        ),
                                    }))
                                }
                                disabled={!canEdit}
                                className="input-field flex-1 text-sm font-mono py-1 disabled:opacity-70"
                                placeholder="Ex: 1, 5, 9, 13..."
                            />
                        </div>

                        <div className="p-3 space-y-2">
                            {line.assignments.map((assign) => {
                                const status = getPersonnelStatusOnLine(assign.personnel_id, line.days);

                                return (
                                    <div
                                        key={assign.id}
                                        className={cn(
                                            'grid grid-cols-12 gap-2 group transition-all items-center',
                                            status && 'bg-danger/5 border border-danger/20 rounded-lg p-1.5 -mx-1'
                                        )}
                                    >
                                        <div className="col-span-2 bg-elevated border border-border rounded-lg px-2 py-1.5 text-[11px] text-secondary truncate">
                                            {assign.rank || <span className="opacity-40">GRAD</span>}
                                        </div>

                                        <div className="col-span-3 relative">
                                            <input
                                                placeholder="Matrícula"
                                                value={
                                                    searchState?.assignmentId === assign.id &&
                                                    searchState.field === 'matricula'
                                                        ? searchState.query
                                                        : assign.matricula || ''
                                                }
                                                onFocus={() => {
                                                    if (canEdit) {
                                                        setSearchState({
                                                            blockId: block.id,
                                                            lineId: line.id,
                                                            assignmentId: assign.id,
                                                            field: 'matricula',
                                                            query: assign.matricula || '',
                                                        });
                                                    }
                                                }}
                                                onChange={(e) =>
                                                    setSearchState((s) =>
                                                        s ? { ...s, query: e.target.value } : null
                                                    )
                                                }
                                                readOnly={!canEdit}
                                                className="input-field w-full text-[11px] py-1.5 px-2.5 read-only:cursor-default"
                                            />
                                        </div>

                                        <div className="col-span-4 relative">
                                            <input
                                                placeholder="Policial..."
                                                value={
                                                    searchState?.assignmentId === assign.id &&
                                                    searchState.field === 'warName'
                                                        ? searchState.query
                                                        : assign.war_name || ''
                                                }
                                                onFocus={() => {
                                                    if (canEdit) {
                                                        setSearchState({
                                                            blockId: block.id,
                                                            lineId: line.id,
                                                            assignmentId: assign.id,
                                                            field: 'warName',
                                                            query: assign.war_name || '',
                                                        });
                                                    }
                                                }}
                                                onChange={(e) =>
                                                    setSearchState((s) =>
                                                        s ? { ...s, query: e.target.value } : null
                                                    )
                                                }
                                                readOnly={!canEdit}
                                                className="input-field w-full text-[11px] py-1.5 px-2.5 read-only:cursor-default"
                                            />

                                            {status && (
                                                <div
                                                    className={cn(
                                                        'absolute -top-6 right-0 text-[9px] font-bold flex items-center gap-1 bg-sidebar border border-border px-1.5 py-0.5 rounded shadow-sm z-10 animate-pulse',
                                                        status.color
                                                    )}
                                                >
                                                    {status.icon}
                                                    {status.type}
                                                </div>
                                            )}

                                            {searchState?.assignmentId === assign.id &&
                                                searchResults.length > 0 &&
                                                canEdit && (
                                                    <div className="absolute top-full left-0 w-full bg-sidebar border border-border rounded-lg mt-1 z-50 shadow-2xl overflow-hidden divide-y divide-border">
                                                        {searchResults.map((p) => (
                                                            <div
                                                                key={p.id}
                                                                onClick={() =>
                                                                    onSelectPersonnel(
                                                                        block.id,
                                                                        line.id,
                                                                        assign.id,
                                                                        p
                                                                    )
                                                                }
                                                                className="px-3 py-2 hover:bg-primary/10 cursor-pointer flex flex-col gap-0.5"
                                                            >
                                                                <span className="text-[11px] font-bold text-foreground">
                                                                    {p.rank} {p.war_name}
                                                                </span>
                                                                <span className="text-[10px] text-secondary font-mono">
                                                                    {p.id_number}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                        </div>

                                        <div className="col-span-2">
                                            <select
                                                value={assign.role}
                                                onChange={(e) =>
                                                    onUpdateBlock(block.id, (b) => ({
                                                        ...b,
                                                        roster_lines: b.roster_lines.map((l) =>
                                                            l.id === line.id
                                                                ? {
                                                                      ...l,
                                                                      assignments: l.assignments.map((a) =>
                                                                          a.id === assign.id
                                                                              ? {
                                                                                    ...a,
                                                                                    role: e.target.value as RosterRole,
                                                                                }
                                                                              : a
                                                                      ),
                                                                  }
                                                                : l
                                                        ),
                                                    }))
                                                }
                                                disabled={!canEdit}
                                                className="input-field w-full text-[10px] font-bold uppercase py-1.5 px-1 text-center disabled:opacity-70"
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
                                                    type="button"
                                                    onClick={() =>
                                                        onUpdateBlock(block.id, (b) => ({
                                                            ...b,
                                                            roster_lines: b.roster_lines.map((l) =>
                                                                l.id === line.id
                                                                    ? {
                                                                          ...l,
                                                                          assignments: l.assignments.filter(
                                                                              (a) => a.id !== assign.id
                                                                          ),
                                                                      }
                                                                    : l
                                                            ),
                                                        }))
                                                    }
                                                    className="text-secondary opacity-30 group-hover:opacity-100 hover:text-danger p-1 transition-all cursor-pointer"
                                                    title="Remover policial"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => onAddAssignment(block.id, line.id)}
                                    className="btn-secondary w-full text-[11px] py-1.5 border-dashed uppercase font-bold"
                                >
                                    + Adicionar Policial
                                </button>
                            )}
                        </div>
                    </div>
                ))}

                {block.roster_lines.length === 0 && (
                    <div className="text-center py-4 flex flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => onGenerateStandardLines(block.id, block.shift_pattern)}
                            className="btn-secondary text-xs py-1.5 px-4"
                        >
                            Gerar Linhas Padrão ({block.shift_pattern})
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
