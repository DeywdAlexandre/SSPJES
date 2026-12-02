import React from 'react';
import { Settings2, FileText, ImagePlus, CheckCircle2 } from 'lucide-react';
import { BiConfig, Boletim } from './types';

interface BoletimSettingsPanelProps {
    biConfig: BiConfig;
    currentBoletim: Partial<Boletim>;
    onSaveBIConfig: (newConfig: BiConfig) => void;
    onUpdateNumber: (numberVal: number) => void;
    onUpdateDate: (dateIso: string) => void;
}

const BIBLICAL_SUGGESTIONS = [
    'O Senhor é o meu pastor, nada me faltará. (Salmo 23:1)',
    'Bem-aventurados os pacificadores... (Mateus 5:9)',
    'Prepara-se o cavalo para o dia da batalha, mas do Senhor vem a vitória. (Provérbios 21:31)',
];

export const BoletimSettingsPanel: React.FC<BoletimSettingsPanelProps> = ({
    biConfig,
    currentBoletim,
    onSaveBIConfig,
    onUpdateNumber,
    onUpdateDate,
}) => {
    const handleImageUpload = (field: 'logo_superior' | 'logo_inferior', file?: File) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            onSaveBIConfig({
                ...biConfig,
                [field]: (ev.target?.result as string) || '',
            });
        };
        reader.readAsDataURL(file);
    };

    return (
        <div className="card-panel p-6 sm:p-8 space-y-8">
            <h3 className="text-xl font-bold text-foreground flex items-center gap-2.5">
                <Settings2 className="text-amber-500" size={22} />
                Configurações deste BI
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Órgão Superior (Cabeçalho L1)
                        </label>
                        <input
                            value={biConfig.hierarquia_l1}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    hierarquia_l1: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full font-bold"
                            placeholder="EX: SECRETARIA DE DEFESA SOCIAL"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Instituição (Cabeçalho L2)
                        </label>
                        <input
                            value={biConfig.hierarquia_l2}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    hierarquia_l2: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full font-bold"
                            placeholder="EX: POLÍCIA MILITAR DE PERNAMBUCO"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Grande Comando (Cabeçalho L3)
                        </label>
                        <input
                            value={biConfig.hierarquia_l3}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    hierarquia_l3: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full font-bold"
                            placeholder="EX: QUARTEL DO COMANDO GERAL"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Unidade / DINTER (Cabeçalho L4)
                        </label>
                        <input
                            value={biConfig.hierarquia_l4}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    hierarquia_l4: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full font-bold"
                            placeholder="EX: DINTER II – 9ª CIPM"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Nome da Unidade (Título do BI)
                        </label>
                        <input
                            value={biConfig.unidade_titulo}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    unidade_titulo: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full font-bold uppercase"
                            placeholder="EX: 9ª COMPANHIA INDEPENDENTE DA POLÍCIA MILITAR"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                                Cidade - UF
                            </label>
                            <input
                                value={biConfig.cidade_uf}
                                onChange={(e) =>
                                    onSaveBIConfig({
                                        ...biConfig,
                                        city: e.target.value.toUpperCase(),
                                        cidade_uf: e.target.value.toUpperCase(),
                                    })
                                }
                                className="input-field w-full font-bold"
                                placeholder="EX: ARARIPINA - PE"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5 bg-amber-500/5 p-2.5 rounded-lg border border-amber-500/20">
                            <label className="text-xs font-bold text-amber-500 uppercase tracking-tight flex items-center gap-1">
                                <FileText size={11} /> Nº deste Boletim
                            </label>
                            <input
                                type="number"
                                value={currentBoletim.number || ''}
                                onChange={(e) => onUpdateNumber(parseInt(e.target.value) || 0)}
                                className="input-field w-full font-black text-amber-500 py-1.5"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                                Data deste Boletim
                            </label>
                            <input
                                type="date"
                                value={currentBoletim.date_iso || ''}
                                onChange={(e) => onUpdateDate(e.target.value)}
                                className="input-field w-full font-bold"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                                Próximo Nº (Global)
                            </label>
                            <input
                                type="number"
                                value={biConfig.next_bi_number}
                                onChange={(e) =>
                                    onSaveBIConfig({
                                        ...biConfig,
                                        next_bi_number: parseInt(e.target.value) || 1,
                                    })
                                }
                                className="input-field w-full font-bold"
                                placeholder="EX: 40"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                                Prefixo do BI
                            </label>
                            <input
                                value={biConfig.prefixo_bi}
                                onChange={(e) =>
                                    onSaveBIConfig({
                                        ...biConfig,
                                        prefixo_bi: e.target.value.toUpperCase(),
                                    })
                                }
                                className="input-field w-full font-bold"
                                placeholder="EX: D 3.3.10.0"
                            />
                            <p className="text-[11px] text-amber-500/80 font-medium">
                                Exemplo no BI:{' '}
                                <span className="underline">
                                    Nº {biConfig.prefixo_bi || 'D 3.3.10.0'}{' '}
                                    {biConfig.next_bi_number?.toString().padStart(2, '0') || '01'}
                                </span>
                            </p>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                                Documento SEI
                            </label>
                            <input
                                value={biConfig.numero_sei}
                                onChange={(e) =>
                                    onSaveBIConfig({
                                        ...biConfig,
                                        numero_sei: e.target.value,
                                    })
                                }
                                className="input-field w-full font-bold"
                                placeholder="EX: 79397751"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Nome Completo do Comandante
                        </label>
                        <input
                            value={biConfig.comandante_unidade}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    comandante_unidade: e.target.value.toUpperCase(),
                                })
                            }
                            className="input-field w-full"
                            placeholder="NOME COMPLETO - POSTO"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Mensagem Bíblica
                        </label>
                        <textarea
                            value={biConfig.mensagem_biblica}
                            onChange={(e) =>
                                onSaveBIConfig({
                                    ...biConfig,
                                    mensagem_biblica: e.target.value,
                                })
                            }
                            className="input-field w-full h-32 resize-none italic"
                            placeholder="Digite a mensagem..."
                        />
                        <div className="flex flex-wrap gap-2 mt-1">
                            {BIBLICAL_SUGGESTIONS.map((sug, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() =>
                                        onSaveBIConfig({
                                            ...biConfig,
                                            mensagem_biblica: sug,
                                        })
                                    }
                                    className="btn-secondary text-[11px] px-2.5 py-1"
                                >
                                    Sugestão {i + 1}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="space-y-6">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Brasão Superior (Topo)
                        </label>
                        <div className="card-panel p-4 flex items-center gap-4">
                            <div className="w-16 h-16 border border-dashed border-border rounded-lg flex items-center justify-center overflow-hidden shrink-0 bg-elevated">
                                {biConfig.logo_superior ? (
                                    <img
                                        src={biConfig.logo_superior}
                                        alt="Brasão Superior"
                                        className="w-full h-full object-contain"
                                    />
                                ) : (
                                    <ImagePlus className="text-secondary/30" size={24} />
                                )}
                            </div>
                            <div className="flex-grow flex flex-col gap-2">
                                <input
                                    type="file"
                                    id="bi-logo-sup"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload('logo_superior', e.target.files?.[0])}
                                />
                                <label
                                    htmlFor="bi-logo-sup"
                                    className="btn-secondary text-[11px] px-3 py-1.5 w-fit"
                                >
                                    Carregar Superior
                                </label>
                                {biConfig.logo_superior && (
                                    <button
                                        type="button"
                                        onClick={() => onSaveBIConfig({ ...biConfig, logo_superior: '' })}
                                        className="text-[11px] text-danger hover:underline w-fit cursor-pointer"
                                    >
                                        Remover
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">
                            Brasão Inferior (Assinatura)
                        </label>
                        <div className="card-panel p-4 flex items-center gap-4">
                            <div className="w-16 h-16 border border-dashed border-border rounded-lg flex items-center justify-center overflow-hidden shrink-0 bg-elevated">
                                {biConfig.logo_inferior ? (
                                    <img
                                        src={biConfig.logo_inferior}
                                        alt="Brasão Inferior"
                                        className="w-full h-full object-contain"
                                    />
                                ) : (
                                    <ImagePlus className="text-secondary/30" size={24} />
                                )}
                            </div>
                            <div className="flex-grow flex flex-col gap-2">
                                <input
                                    type="file"
                                    id="bi-logo-inf"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload('logo_inferior', e.target.files?.[0])}
                                />
                                <label
                                    htmlFor="bi-logo-inf"
                                    className="btn-secondary text-[11px] px-3 py-1.5 w-fit"
                                >
                                    Carregar Inferior
                                </label>
                                {biConfig.logo_inferior && (
                                    <button
                                        type="button"
                                        onClick={() => onSaveBIConfig({ ...biConfig, logo_inferior: '' })}
                                        className="text-[11px] text-danger hover:underline w-fit cursor-pointer"
                                    >
                                        Remover
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl flex gap-3 items-start">
                <CheckCircle2 className="text-blue-500 shrink-0" size={18} />
                <p className="text-xs text-blue-400">
                    Estas configurações são específicas para o módulo de BI. As configurações de escalas gerais não serão afetadas.
                </p>
            </div>
        </div>
    );
};
