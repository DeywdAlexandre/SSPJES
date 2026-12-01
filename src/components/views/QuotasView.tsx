import { Calendar } from 'lucide-react';

export const QuotasView = () => {
    return (
        <div className="space-y-6">
            <header>
                <h2 className="text-2xl font-bold text-foreground">Cotas Mês</h2>
                <p className="text-secondary text-sm">Definição de limites de cotas mensais por modalidade.</p>
            </header>

            <div className="border border-border bg-sidebar/50 p-12 flex flex-col items-center justify-center min-h-[400px] border-dashed">
                <Calendar className="text-border mb-4 opacity-20" size={64} />
                <h3 className="text-xl font-bold text-foreground mb-2">Gestão de Cotas em Breve</h3>
                <p className="text-secondary text-sm max-w-md text-center">
                    Esta funcionalidade permitirá definir limites específicos de cotas para Fóruns, MP e outras modalidades por localidade.
                </p>
            </div>
        </div>
    );
};
