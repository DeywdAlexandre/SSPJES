import { saveAs } from 'file-saver';
import { format } from 'date-fns';
import { isFirebaseConfigured } from '../lib/firebase';
import {
    BackupRestoreMode,
    BackupRestoreResult,
    exportFirestoreSnapshot,
    exportFullSnapshot,
    importFirestoreSnapshot,
    importFullSnapshot,
} from '../services';

export interface SelectedBackupFile {
    fileName: string;
    jsonText: string;
}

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
 * Abre o seletor de arquivos para ler um backup `.json` antes de escolher o modo de restauração.
 */
export const pickBackupJsonFile = async (): Promise<SelectedBackupFile | null> => {
    return new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';

        input.onchange = async (e: Event) => {
            const target = e.target as HTMLInputElement;
            const file = target.files?.[0];
            if (!file) {
                resolve(null);
                return;
            }
            try {
                const jsonText = await file.text();
                const parsed = JSON.parse(jsonText);
                if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
                    throw new Error('Arquivo JSON não possui a estrutura de backup esperada.');
                }
                resolve({ fileName: file.name, jsonText });
            } catch (err) {
                reject(err);
            }
        };

        input.click();
    });
};

/**
 * Aplica a restauração de um JSON já validado usando o modo escolhido (`merge` ou `replace`).
 */
export const restoreDatabaseFromJson = async (
    jsonText: string,
    mode: BackupRestoreMode = 'merge'
): Promise<BackupRestoreResult> => {
    if (isFirebaseConfigured) {
        return importFirestoreSnapshot(jsonText, mode);
    }
    importFullSnapshot(jsonText);
    return { restoredCount: 0, prunedCount: 0 };
};

/**
 * Compatibilidade: abre seletor de arquivo e restaura direto no modo informado.
 */
export const restoreDatabase = async (
    mode: BackupRestoreMode = 'merge'
): Promise<boolean> => {
    const picked = await pickBackupJsonFile();
    if (!picked) return false;
    await restoreDatabaseFromJson(picked.jsonText, mode);
    return true;
};
