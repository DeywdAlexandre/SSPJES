import React, { useState, useEffect } from 'react';
import { settingsService } from '../../services';
import { cn } from '../../lib/utils';
import { Save, RefreshCw, FileText, CheckCircle2, ImagePlus } from 'lucide-react';

export const ReportSettingsView = () => {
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
        <div className="max-w-4xl mx-auto p-6 space-y-8 animate-fade-in">
            <header className="flex justify-between items-end border-b border-border pb-4">
                <div>
                    <h2 className="text-2xl font-bold flex items-center gap-2">
                        <FileText className="text-primary" />
                        Configurações de Publicação
                    </h2>
                    <p className="text-secondary text-sm">Personalize o cabeçalho e as assinaturas dos seus relatórios P1.</p>
                </div>
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className={cn(
                        "flex items-center gap-2 px-6 py-2 rounded-lg font-bold transition-all shadow-lg",
                        saved ? "bg-green-600 text-white" : "bg-primary text-white hover:brightness-110 active:scale-95"
                    )}
                >
                    {saving ? <RefreshCw size={18} className="animate-spin" /> : saved ? <CheckCircle2 size={18} /> : <Save size={18} />}
                    {saving ? "Salvando..." : saved ? "Salvo!" : "Salvar Alterações"}
                </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Cabeçalho da Unidade */}
                <section className="space-y-4 bg-surface/30 p-6 rounded-xl border border-border">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-2">Cabeçalho do Relatório</h3>

                    <div className="space-y-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Brasão da Unidade</label>
                            <div className="flex items-center gap-4 bg-background/50 p-3 rounded-lg border border-border/50">
                                <div className="w-16 h-16 bg-background rounded border border-border flex items-center justify-center overflow-hidden">
                                    {config.logo ? (
                                        <img src={config.logo} alt="Preview" className="w-full h-full object-contain" />
                                    ) : (
                                        <ImagePlus size={20} className="text-secondary/30" />
                                    )}
                                </div>
                                <div className="flex-grow space-y-2">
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
                                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-bold rounded cursor-pointer transition-colors"
                                    >
                                        <ImagePlus size={14} />
                                        {config.logo ? 'Alterar Imagem' : 'Carregar Imagem'}
                                    </label>
                                    <p className="text-[9px] text-secondary">Sugestão: PNG com fundo transparente.</p>
                                </div>
                                {config.logo && (
                                    <button
                                        onClick={() => setConfig({ ...config, logo: '' })}
                                        className="text-[10px] text-red-400 hover:underline"
                                    >
                                        Remover
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Governo / Estado</label>
                            <input
                                value={config.gov}
                                onChange={e => setConfig({ ...config, gov: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Secretaria</label>
                            <input
                                value={config.secretaria}
                                onChange={e => setConfig({ ...config, secretaria: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Corporação</label>
                            <input
                                value={config.corporacao}
                                onChange={e => setConfig({ ...config, corporacao: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Diretoria / Comando Regional</label>
                            <input
                                value={config.diretoria}
                                onChange={e => setConfig({ ...config, diretoria: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Nome da Unidade (OME)</label>
                            <input
                                value={config.unidade}
                                onChange={e => setConfig({ ...config, unidade: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm font-bold text-primary focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-bold text-secondary">Nome do Comando (Sub-título)</label>
                            <input
                                value={config.comando}
                                onChange={e => setConfig({ ...config, comando: e.target.value.toUpperCase() })}
                                className="bg-background border border-border px-3 py-2 rounded-lg text-sm italic focus:ring-1 focus:ring-primary outline-none"
                            />
                        </div>
                    </div>
                </section>

                {/* Assinaturas */}
                <section className="space-y-4 bg-surface/30 p-6 rounded-xl border border-border">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest mb-2">Responsáveis e Assinaturas</h3>

                    <div className="space-y-6">
                        <div className="bg-background/50 p-4 rounded-lg border border-border/50">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] uppercase font-bold text-secondary">Chefe da P1 (Nome e Posto/Grad)</label>
                                <input
                                    placeholder="Ex: JOÃO SILVA - MAJ PM"
                                    value={config.chefe_p1}
                                    onChange={e => setConfig({ ...config, chefe_p1: e.target.value.toUpperCase() })}
                                    className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                                />
                                <p className="text-[9px] text-secondary/60">Este nome aparecerá acima da linha de assinatura da esquerda.</p>
                            </div>
                        </div>

                        <div className="bg-background/50 p-4 rounded-lg border border-border/50">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] uppercase font-bold text-secondary">Mensagem Bíblica (Final do BI)</label>
                                <textarea
                                    placeholder="Digite a mensagem que aparecerá ao final de cada BI..."
                                    value={config.mensagem_biblica}
                                    onChange={e => setConfig({ ...config, mensagem_biblica: e.target.value })}
                                    className="bg-background border border-border px-3 py-2 rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none h-20 resize-none font-italic"
                                />

                                <div className="mt-4 space-y-2">
                                    <p className="text-[9px] uppercase font-black text-secondary/40">Sugestões para o Serviço Policial:</p>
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
                                                onClick={() => setConfig({ ...config, mensagem_biblica: `${sug.text} (${sug.ref})` })}
                                                className="text-[10px] bg-primary/5 hover:bg-primary/20 text-primary border border-primary/20 px-2 py-1 rounded transition-all italic text-left"
                                            >
                                                {sug.ref}: "{sug.text.substring(0, 30)}..."
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="mt-8 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                            <p className="text-[10px] text-blue-400 font-medium">
                                <CheckCircle2 size={12} className="inline mr-1 mb-0.5" />
                                DICA: Estas informações serão usadas em todos os tipos de escala e no Boletim Interno.
                            </p>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
};

// Local cn removed as it is now imported from utils
