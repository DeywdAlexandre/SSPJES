import React from 'react';
import { cn } from '../../lib/utils';

type Tone = 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'slate';

interface StatCardProps {
    icon: React.ReactNode;
    label: string;
    value: string | number;
    hint?: string;
    tone?: Tone;
    className?: string;
    onClick?: () => void;
}

const toneStyles: Record<Tone, { iconBg: string; valueText: string; ring: string }> = {
    blue: {
        iconBg: 'bg-blue-500/12 text-blue-500 border-blue-500/20',
        valueText: 'text-foreground',
        ring: 'hover:border-blue-500/40',
    },
    emerald: {
        iconBg: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/20',
        valueText: 'text-emerald-500',
        ring: 'hover:border-emerald-500/40',
    },
    amber: {
        iconBg: 'bg-amber-500/12 text-amber-500 border-amber-500/20',
        valueText: 'text-amber-500',
        ring: 'hover:border-amber-500/40',
    },
    rose: {
        iconBg: 'bg-rose-500/12 text-rose-500 border-rose-500/20',
        valueText: 'text-rose-500',
        ring: 'hover:border-rose-500/40',
    },
    purple: {
        iconBg: 'bg-purple-500/12 text-purple-500 border-purple-500/20',
        valueText: 'text-purple-500',
        ring: 'hover:border-purple-500/40',
    },
    slate: {
        iconBg: 'bg-surface-hover text-secondary border-border',
        valueText: 'text-foreground',
        ring: 'hover:border-primary/40',
    },
};

export const StatCard: React.FC<StatCardProps> = ({
    icon,
    label,
    value,
    hint,
    tone = 'slate',
    className,
    onClick,
}) => {
    const style = toneStyles[tone];
    const isInteractive = typeof onClick === 'function';

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!isInteractive) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
        }
    };

    return (
        <div
            onClick={onClick}
            onKeyDown={handleKeyDown}
            role={isInteractive ? 'button' : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            className={cn(
                'card-panel p-5 transition-all duration-200 hover:-translate-y-0.5',
                isInteractive && 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30',
                style.ring,
                className
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div className={cn('p-2.5 rounded-xl border shrink-0', style.iconBg)}>
                    {icon}
                </div>
                <span className={cn('font-mono tabular-nums text-2xl font-bold tracking-tight', style.valueText)}>
                    {value}
                </span>
            </div>
            <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-secondary">
                    {label}
                </div>
                {hint && <div className="text-[11px] text-secondary/80 mt-0.5">{hint}</div>}
            </div>
        </div>
    );
};
