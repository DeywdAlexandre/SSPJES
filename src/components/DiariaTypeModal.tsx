import React from 'react';
import { Plus } from 'lucide-react';

interface DiariaTypeModalProps {
    show: boolean;
    editingDiaria: any;
    setShow: (show: boolean) => void;
    onSave: (name: string, abbr: string, start: string, end: string) => void;
}

export const DiariaTypeModal = ({ show, editingDiaria, setShow, onSave }: DiariaTypeModalProps) => {
    if (!show) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
            <div className="bg-sidebar border border-border w-full max-w-lg p-6 shadow-2xl rounded-xl">
                <h3 className="text-xl font-bold text-foreground mb-4">
                    {editingDiaria ? "Editar Modalidade de Diária" : "Nova Modalidade de Diária"}
                </h3>

                <form onSubmit={(e) => {
                    e.preventDefault();
                    const formData = new FormData(e.currentTarget);
                    onSave(
                        formData.get('name') as string,
                        formData.get('abbr') as string,
                        formData.get('start_time') as string,
                        formData.get('end_time') as string
                    );
                }} className="space-y-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-secondary uppercase tracking-wider">Nome da Atividade</label>
                        <input
                            name="name"
                            type="text"
                            required
                            defaultValue={editingDiaria?.name || ''}
                            placeholder="Ex: SERVIÇO ADMINISTRATIVO"
                            className="input-field w-full"
                            autoFocus
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-secondary uppercase tracking-wider">Abrev.</label>
                            <input
                                name="abbr"
                                type="text"
                                required
                                maxLength={4}
                                defaultValue={editingDiaria?.abbreviation || ''}
                                placeholder="Ex: ADM"
                                className="input-field w-full uppercase"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-secondary uppercase tracking-wider">Início</label>
                            <input
                                name="start_time"
                                type="time"
                                required
                                defaultValue={editingDiaria?.start_time || '08:00'}
                                className="input-field w-full"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-secondary uppercase tracking-wider">Término</label>
                            <input
                                name="end_time"
                                type="time"
                                required
                                defaultValue={editingDiaria?.end_time || '18:00'}
                                className="input-field w-full"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={() => setShow(false)}
                            className="px-4 py-2 text-sm text-secondary hover:text-foreground transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            className="btn-primary flex items-center gap-2"
                        >
                            <Plus size={16} />
                            {editingDiaria ? "Salvar Alterações" : "Criar Modalidade"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
