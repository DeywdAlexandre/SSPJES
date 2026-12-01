import React from 'react';
import { Car } from 'lucide-react';

export function SSTransFleetView() {
    return (
        <div className="flex flex-col h-full bg-surface rounded-lg border border-border items-center justify-center animate-in fade-in duration-300">
            <div className="p-6 bg-white/5 rounded-full mb-4">
                <Car size={48} className="text-secondary" />
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">Gestão de Frota</h2>
            <p className="text-secondary text-center max-w-sm">
                Em breve você poderá gerenciar viaturas, manutenções e quilometragem por aqui.
            </p>
            <div className="mt-8 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase tracking-widest">
                Em Desenvolvimento
            </div>
        </div>
    );
}
