import React, { useState } from 'react';
import { Upload, CheckCircle, XCircle } from 'lucide-react';
import { importPersonnelFromCSV } from '../utils/importService';

interface CSVImporterProps {
    onImportComplete: () => void;
}

export const CSVImporter = ({ onImportComplete }: CSVImporterProps) => {
    const [status, setStatus] = useState<'idle' | 'importing' | 'success' | 'error'>('idle');

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setStatus('importing');
        try {
            const reader = new FileReader();
            reader.onload = async (event) => {
                const content = event.target?.result as string;
                await importPersonnelFromCSV(content);
                setStatus('success');
                onImportComplete();
                setTimeout(() => setStatus('idle'), 3000);
            };
            reader.onerror = () => {
                setStatus('error');
                alert("Erro ao ler o arquivo.");
            };
            reader.readAsText(file, 'ISO-8859-1');
        } catch (err) {
            console.error('Erro na importação:', err);
            setStatus('error');
            alert("Erro durante a importação: " + err);
        }
    };

    return (
        <div className="glass-panel p-6">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="font-bold">Importar Dados</h3>
                    <p className="text-secondary text-sm">Carregue o CSV da escala original.</p>
                </div>
                {status === 'success' ? (
                    <CheckCircle className="text-accent" size={24} />
                ) : status === 'error' ? (
                    <XCircle className="text-danger" size={24} />
                ) : (
                    <Upload className="text-primary" size={24} />
                )}
            </div>

            <label className="btn-primary flex items-center justify-center gap-2 cursor-pointer">
                {status === 'importing' ? 'Importando...' : 'Selecionar Arquivo'}
                <input
                    type="file"
                    className="hidden"
                    accept=".csv"
                    onChange={handleFileUpload}
                    disabled={status === 'importing'}
                />
            </label>
        </div>
    );
};
