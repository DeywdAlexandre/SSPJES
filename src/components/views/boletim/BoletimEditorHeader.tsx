import React from 'react';
import { ChevronLeft, Calendar, Clock, Save, Copy, Edit3, Printer } from 'lucide-react';
import { Boletim } from './types';

interface BoletimEditorHeaderProps {
    currentBoletim: Partial<Boletim>;
    canEdit: boolean;
    isSaving: boolean;
    saveFeedback: string | null;
    isPreview: boolean;
    onBack: () => void;
    onPublish: () => void;
    onCopyForSEI: () => void;
    onTogglePreview: () => void;
}

export const BoletimEditorHeader: React.FC<BoletimEditorHeaderProps> = ({
    currentBoletim,
    canEdit,
    isSaving,
    saveFeedback,
    isPreview,
    onBack,
    onPublish,
    onCopyForSEI,
    onTogglePreview,
}) => {
    return (
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border bg-sidebar sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
                <button
                    onClick={onBack}
                    className="btn-secondary p-2 rounded-full"
                    title="Voltar para a listagem"
                >
                    <ChevronLeft size={18} />
                </button>
                <div className="min-w-0">
                    <h2 className="text-lg font-bold text-foreground truncate">
                        Editando BI nº {currentBoletim.number}/{currentBoletim.year}
                    </h2>
                    <p className="text-xs text-secondary flex items-center gap-1.5">
                        <Calendar size={12} /> {currentBoletim.date_iso}
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                    <button
                        onClick={onPublish}
                        disabled={isSaving}
                        className="btn-primary text-xs sm:text-sm"
                    >
                        {isSaving ? <Clock className="animate-spin" size={16} /> : <Save size={16} />}
                        {isSaving ? 'Salvando...' : 'Salvar BI'}
                    </button>
                )}

                {saveFeedback && (
                    <div className="fixed top-20 right-4 bg-emerald-600 text-white px-4 py-2 rounded-lg shadow-lg animate-fade-in font-semibold text-sm z-50">
                        {saveFeedback}
                    </div>
                )}

                {isPreview && (
                    <button
                        onClick={onCopyForSEI}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer active:scale-[0.99] bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                        <Copy size={16} />
                        Copiar p/ SEI
                    </button>
                )}

                {(canEdit || !isPreview) && (
                    <button
                        onClick={onTogglePreview}
                        className="btn-secondary text-xs sm:text-sm"
                    >
                        {isPreview ? <Edit3 size={16} /> : <Printer size={16} />}
                        {isPreview ? 'Voltar ao Editor' : 'Prévia PDF'}
                    </button>
                )}
            </div>
        </header>
    );
};
