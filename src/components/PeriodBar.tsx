import React from 'react';
import { Calendar } from 'lucide-react';

interface PeriodBarProps {
    currentMonth: string;
    setCurrentMonth: (month: string) => void;
}

export const PeriodBar = ({ currentMonth, setCurrentMonth }: PeriodBarProps) => {
    return (
        <div className="bg-surface/50 border-b border-border px-6 py-2 flex items-center justify-between no-print">
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                    <Calendar className="text-primary" size={16} />
                    <span className="text-[10px] font-bold uppercase text-secondary tracking-widest">Mês:</span>
                    <input
                        type="month"
                        value={currentMonth}
                        onChange={(e) => setCurrentMonth(e.target.value)}
                        className="bg-transparent border-none text-white text-xs font-bold focus:outline-none cursor-pointer"
                    />
                </div>

                <div className="h-4 w-[1px] bg-border mr-2" />

                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase text-secondary tracking-widest">Ano:</span>
                    <select
                        value={currentMonth.split('-')[0]}
                        onChange={(e) => {
                            const month = currentMonth.split('-')[1];
                            setCurrentMonth(`${e.target.value}-${month}`);
                        }}
                        className="bg-transparent border-none text-white text-xs font-bold focus:outline-none cursor-pointer"
                    >
                        {Array.from({ length: 10 }, (_, i) => {
                            const y = new Date().getFullYear() - 5 + i;
                            return <option key={y} value={y} className="bg-sidebar">{y}</option>;
                        })}
                    </select>
                </div>
            </div>
            <div className="text-[10px] text-secondary italic">
                Configurações e status serão refletidos com base neste mês.
            </div>
        </div>
    );
};
