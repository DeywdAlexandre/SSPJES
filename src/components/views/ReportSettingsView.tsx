import React, { useState, useEffect } from 'react';
import { settingsService } from '../../services';
import { cn } from '../../lib/utils';
import { Save, RefreshCw, FileText, CheckCircle2, ImagePlus } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { useAuth } from '../../context/AuthContext';

export const ReportSettingsView = () => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('report-settings');
    const [config, setConfig] = useState<any>({
        gov: "GOVERNO DO ESTADO DE PERNAMBUCO",
        secretaria: "SECRETARIA DE DEFESA SOCIAL",
        corporacao: "POLÍCIA MILITAR DE PERNAMBUCO",
        diretoria: "DIRETORIA INTEGRADA DO INTERIOR - II",
        unidade: "9ª COMPANHIA INDEPENDENTE DE POLÍCIA MILITAR",
        comando: "COMPANHIA INDEPENDENTE GOVERNADOR MIGUEL ARRAES DE ALENCAR",
        chefe_p1: "",
        comandante_unidade: "",
        logo: ""
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        setLoading(true);
        const settings = await settingsService.getAll();
        if (settings.p1_report_config) {
            setConfig(settings.p1_report_config);
        }
        setLoading(false);
    };

    const handleSave = async () => {
        setSaving(true);
        await settingsService.save('p1_report_config', config);
        setSaving(false);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-20 text-secondary">
                <RefreshCw size={24} className="animate-spin mr-2" />
                Carregando configurações...
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-fade-in pb-8">
            <PageHeader
                icon={<FileText size={22} />}
                title="Configurações de Publicação"
                subtitle="Personalize o cabeçalho e as assinaturas dos seus relatórios P1."
                actions={
                    canEdit ? (
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className={cn(
                                saved
                                    ? "inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                                    : "btn-primary"
                            )}
                        >
                            {saving ? <RefreshCw size={16} className="animate-spin" /> : saved ? <CheckCircle2 size={16} /> : <Save size={16} />}
                            <span>{saving ? "Salvando..." : saved ? "Salvo!" : "Salvar Alterações"}</span>
                        </button>
                    ) : undefined
                }
            />

            <fieldset disabled={!canEdit} className="grid grid-cols-1 md:grid-cols-2 gap-6 disabled:opacity-80">
                {/* Cabeçalho da Unidade */}
                <section className="card-panel p-6 space-y-5">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest">Cabeçalho do Relatório</h3>

                    <div className="space-y-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Brasão da Unidade</label>
                            <div className="flex items-center gap-4 bg-elevated p-3.5 rounded-xl border border-border">
                                <div className="w-16 h-16 bg-surface rounded-lg border border-border flex items-center justify-center overflow-hidden shrink-0">
                                    {config.logo ? (
                                        <img src={config.logo} alt="Preview" className="w-full h-full object-contain" />
                                    ) : (
                                        <ImagePlus size={20} className="text-secondary/40" />
                                    )}
                                </div>
                                <div className="flex-grow space-y-1.5">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        id="logo-upload"
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                                const reader = new FileReader();
                                                reader.onload = (ev) => {
                                                    setConfig({ ...config, logo: ev.target?.result as string });
                                                };
                                                reader.readAsDataURL(file);
                                            }
                                        }}
                                    />
                                    <label
                                        htmlFor="logo-upload"
                                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                                    >
                                        <ImagePlus size={14} />
                                        {config.logo ? 'Alterar Imagem' : 'Carregar Imagem'}
                                    </label>
                                    <p className="text-[11px] text-secondary">Sugestão: PNG com fundo transparente.</p>
                                </div>
                                {config.logo && (
                                    <button
                                        onClick={() => setConfig({ ...config, logo: '' })}
                                        className="text-xs font-medium text-danger hover:underline cursor-pointer"
                                    >
                                        Remover
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Governo / Estado</label>
                            <input
                                value={config.gov}
                                onChange={e => setConfig({ ...config, gov: e.target.value.toUpperCase() })}
                                className="input-field w-full"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Secretaria</label>
                            <input
                                value={config.secretaria}
                                onChange={e => setConfig({ ...config, secretaria: e.target.value.toUpperCase() })}
                                className="input-field w-full"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Corporação</label>
                            <input
                                value={config.corporacao}
                                onChange={e => setConfig({ ...config, corporacao: e.target.value.toUpperCase() })}
                                className="input-field w-full"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Diretoria / Comando Regional</label>
                            <input
                                value={config.diretoria}
                                onChange={e => setConfig({ ...config, diretoria: e.target.value.toUpperCase() })}
                                className="input-field w-full"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Nome da Unidade (OME)</label>
                            <input
                                value={config.unidade}
                                onChange={e => setConfig({ ...config, unidade: e.target.value.toUpperCase() })}
                                className="input-field w-full font-bold text-primary"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase font-bold text-secondary">Nome do Comando (Sub-título)</label>
                            <input
                                value={config.comando}
                                onChange={e => setConfig({ ...config, comando: e.target.value.toUpperCase() })}
                                className="input-field w-full italic"
                            />
                        </div>
                    </div>
                </section>

                {/* Assinaturas */}
                <section className="card-panel p-6 space-y-5">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest">Responsáveis e Assinaturas</h3>

                    <div className="space-y-5">
                        <div className="bg-elevated/60 p-4 rounded-xl border border-border">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[11px] uppercase font-bold text-secondary">Chefe da P1 (Nome e Posto/Grad)</label>
                                <input
                                    placeholder="Ex: JOÃO SILVA - MAJ PM"
                                    value={config.chefe_p1}
                                    onChange={e => setConfig({ ...config, chefe_p1: e.target.value.toUpperCase() })}
                                    className="input-field w-full"
                                />
                                <p className="text-[11px] text-secondary">Este nome aparecerá acima da linha de assinatura da esquerda.</p>
                            </div>
                        </div>

                        <div className="bg-elevated/60 p-4 rounded-xl border border-border">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[11px] uppercase font-bold text-secondary">Comandante da Unidade (Nome e Posto/Grad)</label>
                                <input
                                    placeholder="Ex: FABIANO BEZERRA - TEN CEL PM"
                                    value={config.comandante_unidade || ''}
                                    onChange={e => setConfig({ ...config, comandante_unidade: e.target.value.toUpperCase() })}
                                    className="input-field w-full"
                                />
                                <p className="text-[11px] text-secondary">Este nome aparecerá acima da linha de assinatura da direita / homologação.</p>
                            </div>
                        </div>

                        <div className="bg-elevated/60 p-4 rounded-xl border border-border">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[11px] uppercase font-bold text-secondary">Mensagem Bíblica (Final do BI)</label>
                                <textarea
                                    placeholder="Digite a mensagem que aparecerá ao final de cada BI..."
                                    value={config.mensagem_biblica}
                                    onChange={e => setConfig({ ...config, mensagem_biblica: e.target.value })}
                                    className="input-field w-full h-24 resize-none italic"
                                />

                                <div className="mt-3 space-y-2">
                                    <p className="text-[10px] uppercase font-bold text-secondary tracking-wider">Sugestões para o Serviço Policial:</p>
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            { ref: "Salmos 23:1", text: "O Senhor é o meu pastor, nada me faltará." },
                                            { ref: "Josué 1:9", text: "Não to mandei eu? Esforça-te, e tem bom ânimo; não temas, nem te espantes; porque o Senhor teu Deus é contigo, por onde quer que andares." },
                                            { ref: "Salmos 121:8", text: "O Senhor guardará a tua saída e a tua entrada, desde agora e para sempre." },
                                            { ref: "Mateus 5:9", text: "Bem-aventurados os pacificadores, porque eles serão chamados filhos de Deus." },
                                            { ref: "Provérbios 21:31", text: "Prepara-se o cavalo para o dia da batalha, mas do Senhor vem a vitória." }
                                        ].map((sug, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => setConfig({ ...config, mensagem_biblica: `${sug.text} (${sug.ref})` })}
                                                className="text-[11px] bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 px-2.5 py-1 rounded-md transition-colors italic text-left cursor-pointer"
                                            >
                                                {sug.ref}: "{sug.text.substring(0, 30)}..."
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                            <p className="text-xs text-blue-400 font-medium leading-relaxed">
                                <CheckCircle2 size={14} className="inline mr-1.5 mb-0.5" />
                                DICA: Estas informações serão usadas em todos os tipos de escala e no Boletim Interno.
                            </p>
                        </div>
                    </div>
                </section>
            </fieldset>
        </div>
    );
};

// Local cn removed as it is now imported from utils
