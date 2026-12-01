import { saveAs } from 'file-saver';
import { exportFullSnapshot, importFullSnapshot } from '../services';

/**
 * Exporta todos os dados locais (localStorage) para um arquivo .json no navegador.
 */
export const backupDatabase = async (): Promise<string | null> => {
    const json = exportFullSnapshot();
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName = `backup_escalas_web_${dateTag}.json`;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    saveAs(blob, fileName);
    return fileName;
};

/**
 * Restaura os dados a partir de um arquivo .json selecionado pelo usuário no navegador.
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
                importFullSnapshot(content);
                resolve(true);
            } catch (err) {
                reject(err);
            }
        };

        input.click();
    });
};
