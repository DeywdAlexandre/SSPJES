import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, Info, X } from 'lucide-react';
import { ConfirmVariant, DialogRequest } from '../../lib/feedback';
import { cn } from '../../lib/utils';

interface ConfirmDialogProps {
    request: DialogRequest | null;
    onCloseCurrent: () => void;
}

function getActionButtonClass(variant: ConfirmVariant = 'default'): string {
    if (variant === 'danger') {
        return 'inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer active:scale-[0.99]';
    }
    if (variant === 'warning') {
        return 'inline-flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer active:scale-[0.99]';
    }
    return 'btn-primary';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ request, onCloseCurrent }) => {
    const [promptValue, setPromptValue] = useState('');
    const resolvedIdRef = useRef<string | null>(null);
    const confirmBtnRef = useRef<HTMLButtonElement>(null);
    const promptInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!request) return;
        resolvedIdRef.current = null;
        if (request.kind === 'prompt') {
            setPromptValue(request.options.defaultValue ?? '');
            requestAnimationFrame(() => {
                const input = promptInputRef.current;
                if (input) {
                    input.focus();
                    if (request.options.readOnly) {
                        input.select();
                    }
                }
            });
        } else {
            requestAnimationFrame(() => {
                confirmBtnRef.current?.focus();
            });
        }
    }, [request]);

    const resolveCancel = () => {
        if (!request || resolvedIdRef.current === request.id) return;
        resolvedIdRef.current = request.id;
        if (request.kind === 'confirm') request.resolve(false);
        else if (request.kind === 'choice') request.resolve('cancel');
        else request.resolve(null);
        onCloseCurrent();
    };

    const resolveConfirmValue = () => {
        if (!request || resolvedIdRef.current === request.id) return;
        resolvedIdRef.current = request.id;
        if (request.kind === 'confirm') request.resolve(true);
        else if (request.kind === 'choice') request.resolve('primary');
        else request.resolve(promptValue);
        onCloseCurrent();
    };

    const resolveSecondaryChoice = () => {
        if (!request || request.kind !== 'choice' || resolvedIdRef.current === request.id) return;
        resolvedIdRef.current = request.id;
        request.resolve('secondary');
        onCloseCurrent();
    };

    useEffect(() => {
        if (!request) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                resolveCancel();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

    if (!request) return null;

    const variant: ConfirmVariant =
        request.kind === 'confirm'
            ? request.options.variant ?? 'default'
            : request.kind === 'choice'
              ? request.options.primaryVariant ?? 'default'
              : 'default';

    const title =
        request.kind === 'confirm'
            ? request.options.title || 'Confirmar ação'
            : request.options.title;

    const message = request.options.message;

    const iconWrapClass =
        variant === 'danger'
            ? 'bg-rose-500/12 text-rose-500 border-rose-500/25'
            : variant === 'warning'
              ? 'bg-amber-500/12 text-amber-500 border-amber-500/25'
              : 'bg-primary/12 text-primary border-primary/25';

    const HeaderIcon = variant === 'danger' || variant === 'warning' ? AlertTriangle : request.kind === 'prompt' ? Info : HelpCircle;

    const showSingleCloseForReadOnlyPrompt =
        request.kind === 'prompt' &&
        Boolean(request.options.readOnly) &&
        request.options.confirmLabel &&
        request.options.confirmLabel === request.options.cancelLabel;

    return (
        <div
            className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 no-print animate-fade-in"
            onClick={resolveCancel}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="global-dialog-title"
                className="card-panel max-w-md w-full p-6 space-y-4 border border-border shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className={cn('p-2 rounded-xl border shrink-0', iconWrapClass)}>
                            <HeaderIcon size={18} />
                        </div>
                        <div className="min-w-0 pt-0.5">
                            <h2
                                id="global-dialog-title"
                                className="text-base font-bold text-foreground leading-snug"
                            >
                                {title}
                            </h2>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={resolveCancel}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors shrink-0 cursor-pointer"
                        aria-label="Fechar diálogo"
                    >
                        <X size={16} />
                    </button>
                </div>

                {message && (
                    <div className="text-sm text-text whitespace-pre-line max-h-64 overflow-y-auto leading-relaxed">
                        {message}
                    </div>
                )}

                {request.kind === 'prompt' && (
                    <div>
                        <input
                            ref={promptInputRef}
                            type={request.options.inputType || 'text'}
                            value={promptValue}
                            readOnly={request.options.readOnly}
                            placeholder={request.options.placeholder}
                            onChange={(e) => {
                                if (!request.options.readOnly) setPromptValue(e.target.value);
                            }}
                            onFocus={(e) => {
                                if (request.options.readOnly) e.currentTarget.select();
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    resolveConfirmValue();
                                }
                            }}
                            className="input-field w-full"
                        />
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border/60">
                    {request.kind === 'confirm' && (
                        <>
                            <button
                                type="button"
                                onClick={resolveCancel}
                                className="btn-secondary"
                            >
                                {request.options.cancelLabel || 'Cancelar'}
                            </button>
                            <button
                                ref={confirmBtnRef}
                                type="button"
                                onClick={resolveConfirmValue}
                                className={getActionButtonClass(variant)}
                            >
                                {request.options.confirmLabel || 'Confirmar'}
                            </button>
                        </>
                    )}

                    {request.kind === 'choice' && (
                        <>
                            <button
                                type="button"
                                onClick={resolveCancel}
                                className="btn-ghost"
                            >
                                {request.options.cancelLabel || 'Cancelar'}
                            </button>
                            <button
                                type="button"
                                onClick={resolveSecondaryChoice}
                                className="btn-secondary"
                            >
                                {request.options.secondaryLabel}
                            </button>
                            <button
                                ref={confirmBtnRef}
                                type="button"
                                onClick={resolveConfirmValue}
                                className={getActionButtonClass(variant)}
                            >
                                {request.options.primaryLabel}
                            </button>
                        </>
                    )}

                    {request.kind === 'prompt' && (
                        <>
                            {!showSingleCloseForReadOnlyPrompt && (
                                <button
                                    type="button"
                                    onClick={resolveCancel}
                                    className="btn-secondary"
                                >
                                    {request.options.cancelLabel || 'Cancelar'}
                                </button>
                            )}
                            <button
                                ref={confirmBtnRef}
                                type="button"
                                onClick={resolveConfirmValue}
                                className="btn-primary"
                            >
                                {request.options.confirmLabel || 'Confirmar'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
