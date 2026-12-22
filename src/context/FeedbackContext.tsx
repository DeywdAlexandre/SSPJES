import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ToastContainer } from '../components/ui/ToastContainer';
import {
    DialogRequest,
    ToastItem,
    choiceDialog,
    confirmDialog,
    promptDialog,
    subscribeDialogs,
    subscribeToasts,
    toast,
} from '../lib/feedback';

const MAX_VISIBLE_TOASTS = 5;

interface FeedbackContextValue {
    toast: typeof toast;
    confirmDialog: typeof confirmDialog;
    choiceDialog: typeof choiceDialog;
    promptDialog: typeof promptDialog;
}

const FeedbackContext = createContext<FeedbackContextValue>({
    toast,
    confirmDialog,
    choiceDialog,
    promptDialog,
});

export const useToast = () => useContext(FeedbackContext).toast;

export const useConfirm = () => {
    const ctx = useContext(FeedbackContext);
    return {
        confirmDialog: ctx.confirmDialog,
        choiceDialog: ctx.choiceDialog,
        promptDialog: ctx.promptDialog,
    };
};

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const [dialogQueue, setDialogQueue] = useState<DialogRequest[]>([]);

    useEffect(() => {
        const unsubToasts = subscribeToasts((event) => {
            if (event.type === 'add') {
                setToasts((prev) => [...prev.slice(-(MAX_VISIBLE_TOASTS - 1)), event.item]);
            } else {
                setToasts((prev) => prev.filter((t) => t.id !== event.id));
            }
        });

        const unsubDialogs = subscribeDialogs((request) => {
            setDialogQueue((prev) => [...prev, request]);
        });

        return () => {
            unsubToasts();
            unsubDialogs();
        };
    }, []);

    const handleDismissToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const handleCloseCurrentDialog = useCallback(() => {
        setDialogQueue((prev) => prev.slice(1));
    }, []);

    return (
        <FeedbackContext.Provider value={{ toast, confirmDialog, choiceDialog, promptDialog }}>
            {children}
            <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
            <ConfirmDialog
                request={dialogQueue[0] || null}
                onCloseCurrent={handleCloseCurrentDialog}
            />
        </FeedbackContext.Provider>
    );
};
