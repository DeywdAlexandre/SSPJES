import { FileSpreadsheet, FileText } from 'lucide-react';
import { exportAllScalesToExcel } from '../../logic/excelExport';

interface GeneralReportsViewProps {
    personnel: any[];
    schedules: any;
    shiftTypes: any[];
    currentMonth: string;
}

export const GeneralReportsView = ({ personnel, schedules, shiftTypes, currentMonth }: GeneralReportsViewProps) => {

    const handleExportConsolidated = () => {
        // Converter Array de Personnel para Map
        const pMap: Record<number, any> = {};
        personnel.forEach((p: any) => pMap[p.id] = p);

        const [y, m] = currentMonth.split('-').map(Number);
        const monthLabel = new Date(y, m - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

        exportAllScalesToExcel({
            schedules,
            personnelMap: pMap,
            shiftTypes,
            ome: '9ª CIPM', // Poderia ser dinâmico no futuro
            monthLabel: monthLabel
        });
    };

    return (
        <div className="h-full flex flex-col space-y-4">
            {/* Header */}
            <div className="flex items-center gap-3 bg-surface p-4 rounded-lg border border-border">
                <div className="bg-primary/20 p-2 rounded-lg">
                    <FileText className="text-primary" size={24} />
                </div>
                <div>
                    <h2 className="text-lg font-bold text-foreground">Relatórios Gerais</h2>
                    <p className="text-xs text-secondary">
                        Exportação de escalas consolidadas e outros documentos operacionais.
                    </p>
                </div>
            </div>

            {/* Grid de Opções */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

                {/* Card Exportação Consolidada */}
                <div className="bg-surface border border-border rounded-lg p-6 flex flex-col items-center text-center space-y-4 hover:border-primary/50 transition-colors">
                    <div className="bg-[#217346]/20 p-4 rounded-full">
                        <FileSpreadsheet size={32} className="text-[#217346]" />
                    </div>
                    <div>
                        <h3 className="text-foreground font-bold mb-1">Escalas Consolidadas</h3>
                        <p className="text-secondary text-xs">
                            Gera um arquivo Excel único contendo todas as escalas ativas do mês ({currentMonth}), separadas por abas.
                        </p>
                    </div>
                    <button
                        onClick={handleExportConsolidated}
                        className="w-full flex items-center justify-center gap-2 bg-[#217346] text-white px-4 py-2 rounded-md font-bold text-sm hover:brightness-110 transition-all shadow-md mt-auto"
                    >
                        <FileSpreadsheet size={16} />
                        <span>BAIXAR TODAS</span>
                    </button>
                    <p className="text-[10px] text-secondary/50 italic">
                        * Inclui apenas modalidades com escalas geradas.
                    </p>
                </div>

                {/* Futuros Relatorios (Placeholder) */}
                <div className="bg-surface/30 border border-border border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center space-y-2 opacity-50 cursor-not-allowed">
                    <FileText size={32} className="text-secondary" />
                    <h3 className="text-secondary font-bold">Relatório de Efetivo</h3>
                    <p className="text-[10px] text-secondary">Em breve</p>
                </div>

            </div>
        </div>
    );
};
