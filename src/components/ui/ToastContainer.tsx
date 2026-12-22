import React, { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ToastItem, ToastVariant } from '../../lib/feedback';
import { cn } from '../../lib/utils';

interface ToastCardProps {
    item: ToastItem;
    onDismiss: (id: string) => void;
}

const VARIANT_META: Record<
    ToastVariant,
    {
        borderClass: string;
        iconBgClass: string;
        icon: React.ComponentType<{ size?: number }>;
    }
> = {
    success: {
        borderClass: 'border-emerald-500/35 border-l-4 border-l-emerald-500',
        iconBgClass: 'bg-emerald-500/12 text-emerald-500',
        icon: CheckCircle2,
    },
    error: {
        borderClass: 'border-rose-500/35 border-l-4 border-l-rose-500',
        iconBgClass: 'bg-rose-500/12 text-rose-500',
        icon: XCircle,
    },
    warning: {
        borderClass: 'border-amber-500/35 border-l-4 border-l-amber-500',
        iconBgClass: 'bg-amber-500/12 text-amber-500',
        icon: AlertTriangle,
    },
    info: {
        borderClass: 'border-blue-500/35 border-l-4 border-l-blue-500',
        iconBgClass: 'bg-blue-500/12 text-blue-500',
        icon: Info,
    },
};

const ToastCard: React.FC<ToastCardProps> = ({ item, onDismiss }) => {
    const remainingRef = useRef(item.duration);
    const startedAtRef = useRef<number>(Date.now());
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const startTimer = () => {
        clearTimer();
        if (remainingRef.current <= 0) {
            onDismiss(item.id);
            return;
        }
        startedAtRef.current = Date.now();
        timerRef.current = setTimeout(() => {
            onDismiss(item.id);
        }, remainingRef.current);
    };

    useEffect(() => {
        remainingRef.current = item.duration;
        startTimer();
        return clearTimer;
    }, [item.id, item.duration]);

    const handleMouseEnter = () => {
        clearTimer();
        const elapsed = Date.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };

    const handleMouseLeave = () => {
        startTimer();
    };

    const meta = VARIANT_META[item.variant];
    const Icon = meta.icon;

    return (
        <div
            role={item.variant === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={cn(
                'pointer-events-auto card-panel p-3.5 pr-3 flex items-start gap-3 border shadow-lg animate-fade-in',
                meta.borderClass
            )}
        >
            <div className={cn('p-1.5 rounded-lg shrink-0 mt-0.5', meta.iconBgClass)}>
                <Icon size={17} />
            </div>
            <div className="flex-1 min-w-0">
                {item.title && (
                    <div className="text-sm font-semibold text-foreground mb-0.5 leading-snug">
                        {item.title}
                    </div>
                )}
                <div className="whitespace-pre-line text-sm text-foreground leading-relaxed break-words">
                    {item.message}
                </div>
            </div>
            <button
                type="button"
                onClick={() => onDismiss(item.id)}
                className="p-1 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors shrink-0 cursor-pointer"
                aria-label="Fechar notificação"
            >
                <X size={15} />
            </button>
        </div>
    );
};

interface ToastContainerProps {
    toasts: ToastItem[];
    onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
    if (toasts.length === 0) return null;

    return (
        <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-md pointer-events-none no-print">
            {toasts.map((item) => (
                <ToastCard key={item.id} item={item} onDismiss={onDismiss} />
            ))}
        </div>
    );
};
