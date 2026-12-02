import React from 'react';
import { Plus, FileText, Search, Edit3, Trash2, Clock } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '../../../lib/utils';
import { PageHeader } from '../../ui/PageHeader';
import { Boletim } from './types';

interface BoletimListViewProps {
    boletins: Boletim[];
    canEdit: boolean;
    onCreateNew: () => void;
    onView: (id: string) => void;
    onEdit: (id: string) => void;
    onDelete: (id: string) => void;
}

export const BoletimListView: React.FC<BoletimListViewProps> = ({
    boletins,
    canEdit,
    onCreateNew,
    onView,
    onEdit,
    onDelete,
}) => {
    return (
        <div className="p-6 space-y-6 animate-fade-in">
            <PageHeader
                icon={<FileText size={22} />}
                title="Boletim Interno"
                subtitle="Gerenciamento e publicação de BIs da Unidade"
                actions={
                    canEdit ? (
                        <button
                            onClick={onCreateNew}
                            className="btn-primary"
                        >
                            <Plus size={18} />
                            Novo Boletim
                        </button>
                    ) : undefined
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {boletins.length === 0 ? (
                    <div className="col-span-full card-panel border-dashed py-16 px-6 text-center">
                        <FileText size={48} className="mx-auto mb-4 text-secondary/30" />
                        <p className="text-secondary font-medium mb-4">
                            Nenhum Boletim Interno registrado ainda.
                        </p>
                        {canEdit && (
                            <button onClick={onCreateNew} className="btn-primary">
                                <Plus size={16} />
                                Começar agora
                            </button>
                        )}
                    </div>
                ) : (
                    boletins.map((bi) => (
                        <div
                            key={bi.id}
                            className="card-panel p-5 hover:border-primary/50 transition-all group flex flex-col justify-between"
                        >
                            <div>
                                <div className="flex justify-between items-start mb-4">
                                    <div className="bg-primary/10 p-3 rounded-xl border border-primary/20">
                                        <FileText className="text-primary" size={22} />
                                    </div>
                                    <span
                                        className={cn(
                                            'badge-pill uppercase tracking-wider border',
                                            bi.status === 'PUBLICADO'
                                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                                                : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                                        )}
                                    >
                                        {bi.status}
                                    </span>
                                </div>

                                <h3 className="text-lg font-bold text-foreground">
                                    BI nº {bi.number}/{bi.year}
                                </h3>
                                <p className="text-sm text-secondary mb-6 flex items-center gap-2 mt-1">
                                    <Clock size={14} />
                                    {format(parseISO(bi.date_iso), 'dd/MM/yyyy')}
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => onView(bi.id)}
                                    className="btn-primary flex-1 text-xs py-2"
                                >
                                    <Search size={14} />
                                    Visualizar
                                </button>
                                {canEdit && (
                                    <>
                                        <button
                                            onClick={() => onEdit(bi.id)}
                                            className="btn-secondary flex-1 text-xs py-2"
                                        >
                                            <Edit3 size={14} />
                                            Editar
                                        </button>
                                        <button
                                            onClick={() => onDelete(bi.id)}
                                            className="btn-secondary text-danger hover:bg-danger/10 hover:border-danger/30 px-2.5 py-2"
                                            title="Excluir Boletim"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};
