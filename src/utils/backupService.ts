import { saveAs } from 'file-saver';
import { format } from 'date-fns';
import { isFirebaseConfigured } from '../lib/firebase';
import {
    exportFirestoreSnapshot,
    exportFullSnapshot,
    importFirestoreSnapshot,
    importFullSnapshot,
} from '../services';

/**
 * Exporta todos os dados atuais (Cloud Firestore ou localStorage) para um arquivo .json.
 */
export const backupDatabase = async (): Promise<string | null> => {
    const json = isFirebaseConfigured ? await exportFirestoreSnapshot() : exportFullSnapshot();
    const dateTag = format(new Date(), 'yyyy-MM-dd');
    const fileName = `backup_escalas_${isFirebaseConfigured ? '9cipm_cloud' : 'web'}_${dateTag}.json`;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    saveAs(blob, fileName);
    return fileName;
};

/**
 * Restaura os dados a partir de um arquivo .json selecionado pelo usuário.
 */
export const restoreDatabase = async (): Promise<boolean> => {
    return new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';

        input.onchange = async (e: Event) => {
            const target = e.target as HTMLInputElement;
            const file = target.files?.[0];
            if (!file) {
                resolve(false);
                return;
            }
            try {
                const content = await file.text();
                if (isFirebaseConfigured) {
                    await importFirestoreSnapshot(content);
                } else {
                    importFullSnapshot(content);
                }
                resolve(true);
            } catch (err) {
                reject(err);
            }
        };

        input.click();
    });
};
