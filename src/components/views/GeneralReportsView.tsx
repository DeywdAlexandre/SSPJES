import { FileSpreadsheet, FileText } from 'lucide-react';
import { exportAllScalesToExcel } from '../../logic/excelExport';
import { PageHeader } from '../ui/PageHeader';

interface GeneralReportsViewProps {
    personnel: any[];
    schedules: any;
    shiftTypes: any[];
    currentMonth: string;
}

export const GeneralReportsView = ({ personnel, schedules, shiftTypes, currentMonth }: GeneralReportsViewProps) => {

    const handleExportConsolidated = () => {
        // Converter Array de Personnel para Map
        const pMap: Record<string, any> = {};
        personnel.forEach((p: any) => { pMap[p.id] = p; });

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
        <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
            <PageHeader
                icon={<FileText size={22} />}
                title="Relatórios Gerais"
                subtitle="Exportação de escalas consolidadas e outros documentos operacionais."
            />

            {/* Grid de Opções */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">

                {/* Card Exportação Consolidada */}
                <div className="card-panel p-6 flex flex-col items-center text-center space-y-4 hover:border-primary/40 transition-colors">
                    <div className="bg-emerald-500/12 border border-emerald-500/20 text-emerald-500 p-4 rounded-2xl">
                        <FileSpreadsheet size={32} />
                    </div>
                    <div>
                        <h3 className="text-foreground font-bold mb-1">Escalas Consolidadas</h3>
                        <p className="text-secondary text-xs leading-relaxed">
                            Gera um arquivo Excel único contendo todas as escalas ativas do mês ({currentMonth}), separadas por abas.
                        </p>
                    </div>
                    <button
                        onClick={handleExportConsolidated}
                        className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg font-semibold text-sm transition-all shadow-sm cursor-pointer active:scale-[0.99] mt-auto"
                    >
                        <FileSpreadsheet size={16} />
                        <span>BAIXAR TODAS</span>
                    </button>
                    <p className="text-[11px] text-secondary italic">
                        * Inclui apenas modalidades com escalas geradas.
                    </p>
                </div>

                {/* Futuros Relatorios (Placeholder) */}
                <div className="card-panel border-dashed p-6 flex flex-col items-center justify-center text-center space-y-2 opacity-60 cursor-not-allowed">
                    <FileText size={32} className="text-secondary" />
                    <h3 className="text-secondary font-bold">Relatório de Efetivo</h3>
                    <p className="text-xs text-secondary">Em breve</p>
                </div>

            </div>
        </div>
    );
};
