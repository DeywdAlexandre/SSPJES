export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
    id: string;
    variant: ToastVariant;
    title?: string;
    message: string;
    duration: number;
}

export interface ToastInput {
    title?: string;
    message: string;
    variant?: ToastVariant;
    duration?: number;
}

export type ConfirmVariant = 'default' | 'danger' | 'warning';

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: ConfirmVariant;
}

export interface ChoiceOptions {
    title: string;
    message: string;
    primaryLabel: string;
    secondaryLabel: string;
    cancelLabel?: string;
    primaryVariant?: ConfirmVariant;
}

export interface PromptOptions {
    title: string;
    message?: string;
    defaultValue?: string;
    placeholder?: string;
    inputType?: 'text' | 'number';
    confirmLabel?: string;
    cancelLabel?: string;
    readOnly?: boolean;
}

export type DialogRequest =
    | {
          id: string;
          kind: 'confirm';
          options: ConfirmOptions;
          resolve: (value: boolean) => void;
      }
    | {
          id: string;
          kind: 'choice';
          options: ChoiceOptions;
          resolve: (value: 'primary' | 'secondary' | 'cancel') => void;
      }
    | {
          id: string;
          kind: 'prompt';
          options: PromptOptions;
          resolve: (value: string | null) => void;
      };

type ToastEvent =
    | { type: 'add'; item: ToastItem }
    | { type: 'dismiss'; id: string };

type ToastListener = (event: ToastEvent) => void;
type DialogListener = (request: DialogRequest) => void;

const toastListeners = new Set<ToastListener>();
const dialogListeners = new Set<DialogListener>();

let seq = 0;
const nextId = (prefix: string) => `${prefix}_${Date.now()}_${++seq}`;

function resolveDuration(variant: ToastVariant, message: string, custom?: number): number {
    if (typeof custom === 'number' && custom > 0) return custom;
    const base = variant === 'error' ? 6500 : variant === 'warning' ? 5500 : 4000;
    const isLong = message.length > 140 || message.includes('\n');
    return isLong ? base + 2500 : base;
}

export const toast = {
    show(input: ToastInput): string {
        const variant: ToastVariant = input.variant ?? 'info';
        const message = String(input.message ?? '');
        const item: ToastItem = {
            id: nextId('toast'),
            variant,
            title: input.title,
            message,
            duration: resolveDuration(variant, message, input.duration),
        };

        if (toastListeners.size === 0) {
            console.warn(`[toast:${variant}] ${item.title ? item.title + ' - ' : ''}${message}`);
            return item.id;
        }

        toastListeners.forEach((listener) => listener({ type: 'add', item }));
        return item.id;
    },

    success(message: string, opts?: Omit<ToastInput, 'message' | 'variant'>): string {
        return toast.show({ ...opts, message, variant: 'success' });
    },

    error(message: string, opts?: Omit<ToastInput, 'message' | 'variant'>): string {
        return toast.show({ ...opts, message, variant: 'error' });
    },

    warning(message: string, opts?: Omit<ToastInput, 'message' | 'variant'>): string {
        return toast.show({ ...opts, message, variant: 'warning' });
    },

    info(message: string, opts?: Omit<ToastInput, 'message' | 'variant'>): string {
        return toast.show({ ...opts, message, variant: 'info' });
    },

    dismiss(id: string): void {
        toastListeners.forEach((listener) => listener({ type: 'dismiss', id }));
    },
};

export function confirmDialog(options: string | ConfirmOptions): Promise<boolean> {
    const normalized: ConfirmOptions =
        typeof options === 'string' ? { message: options } : options;

    if (dialogListeners.size === 0) {
        console.warn('[confirmDialog] Nenhum FeedbackProvider montado; cancelado por segurança.');
        return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
        const request: DialogRequest = {
            id: nextId('dlg'),
            kind: 'confirm',
            options: normalized,
            resolve,
        };
        dialogListeners.forEach((listener) => listener(request));
    });
}

export function choiceDialog(options: ChoiceOptions): Promise<'primary' | 'secondary' | 'cancel'> {
    if (dialogListeners.size === 0) {
        console.warn('[choiceDialog] Nenhum FeedbackProvider montado; cancelado por segurança.');
        return Promise.resolve('cancel');
    }

    return new Promise<'primary' | 'secondary' | 'cancel'>((resolve) => {
        const request: DialogRequest = {
            id: nextId('dlg'),
            kind: 'choice',
            options,
            resolve,
        };
        dialogListeners.forEach((listener) => listener(request));
    });
}

export function promptDialog(options: PromptOptions): Promise<string | null> {
    if (dialogListeners.size === 0) {
        console.warn('[promptDialog] Nenhum FeedbackProvider montado; cancelado por segurança.');
        return Promise.resolve(null);
    }

    return new Promise<string | null>((resolve) => {
        const request: DialogRequest = {
            id: nextId('dlg'),
            kind: 'prompt',
            options,
            resolve,
        };
        dialogListeners.forEach((listener) => listener(request));
    });
}

export function subscribeToasts(listener: ToastListener): () => void {
    toastListeners.add(listener);
    return () => {
        toastListeners.delete(listener);
    };
}

export function subscribeDialogs(listener: DialogListener): () => void {
    dialogListeners.add(listener);
    return () => {
        dialogListeners.delete(listener);
    };
}
