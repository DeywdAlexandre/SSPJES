import { useState, useEffect } from 'react';
import { boletimService, settingsService, p1Service, p1AbsenceService } from '../../services';
import { Person, MonthlyRoster } from '../../types';
import { ChevronRight, Wand2, Settings2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { filterServicesForBI, formatVacationEntry, formatAbsenceEntry, getFridayBIInterval } from '../../logic/boletimLogic';
import { BoletimOutputView } from './BoletimOutputView';
import { copyElementAsHtml } from '../../lib/copyUtils';
import { Boletim, BoletimSection, BiConfig } from './boletim/types';
import { BoletimListView } from './boletim/BoletimListView';
import { BoletimEditorHeader } from './boletim/BoletimEditorHeader';
import { BoletimSettingsPanel } from './boletim/BoletimSettingsPanel';

interface BoletimManagementViewProps {
    personnel: Person[];
    activeRoster: MonthlyRoster | null;
    currentMonth: string;
}

const PART_TITLES: Record<number, string> = {
    1: 'SERVIÇO',
    2: 'INSTRUÇÃO',
    3: 'ASSUNTOS ADM.',
    4: 'JUSTIÇA E DISCIPLINA',
};

export const BoletimManagementView = ({ activeRoster }: BoletimManagementViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('boletim');
    const [boletins, setBoletins] = useState<Boletim[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [currentBoletim, setCurrentBoletim] = useState<Partial<Boletim>>({});
    const [sections, setSections] = useState<BoletimSection[]>([]);
    const [activePart, setActivePart] = useState<number | 'config'>(1);
    const [loading, setLoading] = useState(true);
    const [isPreview, setIsPreview] = useState(false);
    const [headerInfo, setHeaderInfo] = useState<any>({});
    const [biConfig, setBiConfig] = useState<BiConfig>({
        hierarquia_l1: 'SECRETARIA DE DEFESA SOCIAL',
        hierarquia_l2: 'POLÍCIA MILITAR DE PERNAMBUCO',
        hierarquia_l3: 'QUARTEL DO COMANDO GERAL',
        hierarquia_l4: 'DINTER II – 9ª CIPM',
        unidade_titulo: '9ª COMPANHIA INDEPENDENTE DA POLÍCIA MILITAR',
        comandante_unidade: '',
        mensagem_biblica: '',
        cidade_uf: 'ARARIPINA - PE',
        prefixo_bi: 'D 3.3.10.0',
        numero_sei: '79397751',
        next_bi_number: 1,
        logo_superior: '',
        logo_inferior: '',
    });

    const [isSaving, setIsSaving] = useState(false);
    const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
    const [localContent, setLocalContent] = useState('');

    useEffect(() => {
        if (activePart !== 'config') {
            const content = sections.find(s => s.part_number === activePart as number)?.content || '';
            setLocalContent(content);
        }
    }, [activePart, sections]);

    useEffect(() => {
        loadBoletins();
        loadConfig();
    }, []);

    const loadConfig = async () => {
        const settings = await settingsService.getAll();
        if (settings.p1_report_config) {
            setHeaderInfo(settings.p1_report_config);
        }
        if (settings.p1_bi_config) {
            setBiConfig(prev => ({
                ...prev,
                ...settings.p1_bi_config,
            }));
        } else if (settings.p1_report_config) {
            // Fallback inicial se não houver config de BI
            setBiConfig(prev => ({
                ...prev, // Garante que hierarquia_l1... etc já definidos no state inicial permaneçam
                comandante_unidade: settings.p1_report_config.comandante_unidade || '',
                mensagem_biblica: settings.p1_report_config.mensagem_biblica || '',
                cidade_uf: settings.p1_report_config.cidade || 'ARARIPINA - PE',
                logo_superior: settings.p1_report_config.logo || '',
                logo_inferior: '',
            }));
        }
    };

    const loadBoletins = async () => {
        try {
            const rows = await boletimService.getAll();
            setBoletins(rows);
            setLoading(false);
        } catch (e) {
            console.error('Erro ao carregar BIs:', e);
            setLoading(false);
        }
    };

    const handlePublishBI = async () => {
        if (!editingId) return;
        setIsSaving(true);
        try {
            await boletimService.update(editingId, { status: 'PUBLICADO' });

            // Inserir "SEM ALTERAÇÃO" em seções vazias se for publicação final
            for (let i = 1; i <= 4; i++) {
                const section = sections.find(s => s.part_number === i);
                if (!section || !section.content.trim()) {
                    await handleSaveSection(i, 'Sessão Automática', 'SEM ALTERAÇÃO.');
                }
            }

            setSaveFeedback('Boletim publicado com sucesso!');
            setTimeout(() => setSaveFeedback(null), 3000);

            loadBoletins();
            setCurrentBoletim(prev => ({ ...prev, status: 'PUBLICADO' }));
        } catch (e) {
            console.error('Erro ao publicar BI:', e);
            alert('Erro ao salvar: ' + e);
        } finally {
            setIsSaving(false);
        }
    };

    const handleCopyForSEI = async () => {
        const success = await copyElementAsHtml('boletim-p1-output');
        if (success) {
            setSaveFeedback('Ajustado p/ SEI!');
            setTimeout(() => setSaveFeedback(null), 3000);
        } else {
            alert('Erro ao copiar para o SEI. Verifique se a prévia está aberta.');
        }
    };

    const handleCreateNew = async () => {
        console.log('📝 [handleCreateNew] INICIADO');
        console.log('📝 [handleCreateNew] boletins:', boletins);
        const lastBI = boletins[0];
        console.log('📝 [handleCreateNew] lastBI:', lastBI);
        // Converter para número para evitar concatenação de strings
        const nextNumber = lastBI ? (parseInt(String(lastBI.number)) || 0) + 1 : (biConfig.next_bi_number || 1);
        console.log('📝 [handleCreateNew] nextNumber:', nextNumber);
        const currentYear = new Date().getFullYear();

        let targetDate = format(new Date(), 'yyyy-MM-dd');
        console.log('📝 [handleCreateNew] targetDate inicial:', targetDate);

        // Impedir dois BIs no mesmo dia (comparar apenas a parte da data)
        const biNoMesmoDia = boletins.find(b => b.date_iso.split(' ')[0] === targetDate);
        if (biNoMesmoDia) {
            console.log('📝 [handleCreateNew] Já existe BI na data', targetDate, '- incrementando 1 dia');
            const nextDay = new Date();
            nextDay.setDate(nextDay.getDate() + 1);
            targetDate = format(nextDay, 'yyyy-MM-dd');
            console.log('📝 [handleCreateNew] Nova targetDate:', targetDate);
        }

        const newBI = {
            number: nextNumber,
            year: currentYear,
            date_iso: targetDate,
            status: 'RASCUNHO',
        };
        console.log('📝 [handleCreateNew] newBI:', newBI);

        try {
            const result = await boletimService.create(newBI);
            console.log('✅ [handleCreateNew] BI criado:', result);
            setEditingId(result.id);
            setCurrentBoletim(result);
            setSections([]); // Começa vazio ou com seções padrão
            loadBoletins();
        } catch (e) {
            console.error('❌ [handleCreateNew] Erro:', e);
            alert('Erro ao criar BI: ' + e);
        }
    };

    const loadSections = async (id: string) => {
        try {
            const data = await boletimService.getSections(id);
            setSections(data);
        } catch (e) {
            console.error('Erro ao carregar seções do BI:', e);
        }
    };

    const handleDeleteBI = async (id: string) => {
        if (!await confirm('Tem certeza que deseja excluir este Boletim e todas as suas seções?')) return;
        try {
            await boletimService.delete(id);
            loadBoletins();
        } catch (e) {
            console.error('Erro ao excluir BI:', e);
        }
    };

    useEffect(() => {
        if (editingId) {
            loadSections(editingId);
            // Carregar dados do BI quando editingId muda
            const bi = boletins.find(b => b.id === editingId);
            if (bi) {
                // Extrair apenas a parte da data (yyyy-MM-dd) se vier com timestamp
                const dateOnly = bi.date_iso.split(' ')[0];
                setCurrentBoletim({
                    ...bi,
                    date_iso: dateOnly,
                    number: parseInt(String(bi.number)) || 0, // Garantir que number é inteiro
                });
            }
        }
    }, [editingId, boletins]);

    const handleSaveSection = async (part: number, title: string, content: string, silent = false) => {
        console.log('💾 [handleSaveSection] CHAMADO - part:', part, 'editingId:', editingId, 'content.length:', content.length);
        if (!editingId) {
            console.log('❌ [handleSaveSection] ABORTADO - editingId ausente');
            return;
        }
        try {
            console.log('💾 [handleSaveSection] Salvando seção...');
            await boletimService.upsertSection(editingId, part, title, content);
            console.log('✅ [handleSaveSection] Salvo com sucesso!');
            if (!silent) {
                console.log('💾 [handleSaveSection] Recarregando seções...');
                loadSections(editingId);
            }
        } catch (e) {
            console.error('❌ Erro ao salvar seção:', e);
        }
    };

    const handleSaveBIConfig = async (newConfig: BiConfig) => {
        setBiConfig(newConfig);
        try {
            await settingsService.save('p1_bi_config', newConfig);
        } catch (error: any) {
            console.warn('Falha ao salvar com imagens, tentando sem brasões:', error);
            try {
                const { logo_superior, logo_inferior, ...configWithoutImages } = newConfig;
                await settingsService.save('p1_bi_config', configWithoutImages);
                alert('A imagem do brasão excede o limite de armazenamento local. As demais configurações foram salvas.');
            } catch (innerErr: any) {
                alert(`Erro ao salvar configurações: ${innerErr?.message || 'Erro desconhecido'}`);
            }
        }
    };

    const handleUpdateBoletimNumber = async (val: number) => {
        if (!editingId) return;
        setCurrentBoletim(prev => ({ ...prev, number: val }));
        await boletimService.update(editingId, { number: val });
        loadBoletins();
    };

    const handleUpdateBoletimDate = async (val: string) => {
        if (!editingId) return;
        setCurrentBoletim(prev => ({ ...prev, date_iso: val }));
        await boletimService.update(editingId, { date_iso: val });
        loadBoletins();
    };

    const handleMagicPart1 = async () => {
        console.log('🟢 [handleMagicPart1] INICIADO');
        console.log('🟢 [handleMagicPart1] activeRoster:', activeRoster);
        console.log('🟢 [handleMagicPart1] currentBoletim.date_iso:', currentBoletim.date_iso);

        if (!activeRoster || !currentBoletim.date_iso) {
            console.log('❌ [handleMagicPart1] ABORTADO - activeRoster ou date_iso ausente');
            return;
        }

        let targetDates = [currentBoletim.date_iso];
        const dateObj = parseISO(currentBoletim.date_iso);

        // Se for sexta-feira, buscar feriados e fds (Simulando lógica do usuário)
        if (dateObj.getDay() === 5) {
            targetDates = getFridayBIInterval(currentBoletim.date_iso);
            console.log('🟢 [handleMagicPart1] É sexta-feira, targetDates:', targetDates);
        }

        const allServices: string[] = [];

        targetDates.forEach(date => {
            const dayFormatted = format(parseISO(date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR }).toUpperCase();
            const dayOfWeek = format(parseISO(date), 'EEEE', { locale: ptBR }).toUpperCase();

            const services = filterServicesForBI(activeRoster.services, date);
            console.log('🟢 [handleMagicPart1] Serviços filtrados para', date, ':', services.length);

            if (services.length > 0) {
                allServices.push(`PARA O DIA ${dayFormatted} – ${dayOfWeek}\n`);
                services.forEach(s => {
                    allServices.push(`${s.label}___${s.time}___${s.rank} ${s.warName}`);
                });
                allServices.push('\n');
            }
        });

        console.log('🟢 [handleMagicPart1] Total de linhas geradas:', allServices.length);
        const currentContent = sections.find(s => s.part_number === 1)?.content || '';
        const newContent = currentContent + (currentContent ? '\n\n' : '') + allServices.join('\n');
        console.log('🟢 [handleMagicPart1] Salvando seção com', newContent.length, 'caracteres');

        // Limpar timeout de auto-save para evitar conflito
        const timeoutId = (window as any)._biSaveTimeout;
        if (timeoutId) {
            clearTimeout(timeoutId);
            console.log('🟢 [handleMagicPart1] Timeout de auto-save cancelado');
        }

        // Atualizar localContent ANTES de salvar
        setLocalContent(newContent);

        // Salvar seção
        await handleSaveSection(1, 'SERVIÇOS DIÁRIOS', newContent);

        // Recarregar seções para garantir sincronização
        if (editingId) {
            setTimeout(() => loadSections(editingId), 500);
        }
    };

    const flushPendingSection = async () => {
        const timeoutId = (window as any)._biSaveTimeout;
        if (timeoutId) {
            clearTimeout(timeoutId);
            (window as any)._biSaveTimeout = null;
        }
        if (activePart !== 'config' && editingId) {
            const currentSaved = sections.find(s => s.part_number === (activePart as number))?.content || '';
            if (localContent !== currentSaved) {
                await handleSaveSection(activePart as number, PART_TITLES[activePart as number] || 'Sessão Automática', localContent);
            }
        }
    };

    const handleMagicPart3 = async () => {
        if (!currentBoletim.date_iso || !editingId) return;

        try {
            const biDate = currentBoletim.date_iso;
            const allEntries: string[] = [];

            // 1. Concessão de Férias não publicadas do mês
            const [biYear, biMonth] = biDate.split('-').map(Number);
            const startingVacations = await p1Service.getUnpublishedVacations(biYear, biMonth);

            if (startingVacations.length > 0) {
                allEntries.push('I – FÉRIAS – CONCESSÃO\n');
                for (const v of startingVacations) {
                    const p = v.expand?.personnel;
                    if (!p) continue;
                    allEntries.push(formatVacationEntry(p, 'CONCESSÃO', biDate));
                    await p1Service.markVacationPublished(v.id, editingId);
                }
                allEntries.push('\n');
            }

            // 3. Atestados Médicos
            const newAbsences = await p1AbsenceService.getUnpublished();

            if (newAbsences.length > 0) {
                allEntries.push('III – SAÚDE - AFASTAMENTOS\n');
                for (const abs of (newAbsences as any[])) {
                    const p = abs.expand?.personnel;
                    if (!p) continue;
                    allEntries.push(formatAbsenceEntry(p as any, abs));
                    await p1AbsenceService.markPublished(abs.id, editingId);
                }
            }

            if (allEntries.length === 0) {
                alert('Nenhuma alteração de RH pendente encontrada.');
                return;
            }

            const timeoutId = (window as any)._biSaveTimeout;
            if (timeoutId) {
                clearTimeout(timeoutId);
                (window as any)._biSaveTimeout = null;
            }

            const currentContent = sections.find(s => s.part_number === 3)?.content || '';
            const newContent = currentContent + (currentContent ? '\n\n' : '') + allEntries.join('\n');
            setLocalContent(newContent);
            await handleSaveSection(3, 'MOVIMENTAÇÃO DE PESSOAL', newContent);
        } catch (e) {
            alert('Erro ao importar dados de RH: ' + e);
        }
    };

    if (loading) {
        return (
            <div className="p-6 text-sm text-secondary">
                Carregando boletins internos...
            </div>
        );
    }

    if (editingId) {
        return (
            <div className="flex flex-col h-full bg-background animate-fade-in">
                <BoletimEditorHeader
                    currentBoletim={currentBoletim}
                    canEdit={canEdit}
                    isSaving={isSaving}
                    saveFeedback={saveFeedback}
                    isPreview={isPreview}
                    onBack={async () => {
                        if (canEdit) await flushPendingSection();
                        setEditingId(null);
                    }}
                    onPublish={async () => {
                        if (!canEdit) return;
                        await flushPendingSection();
                        await handlePublishBI();
                    }}
                    onCopyForSEI={handleCopyForSEI}
                    onTogglePreview={async () => {
                        if (canEdit) await flushPendingSection();
                        setIsPreview(!isPreview);
                    }}
                />

                <div className="flex flex-col lg:flex-row flex-1 overflow-hidden">
                    {isPreview ? (
                        <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-surface/30">
                            <div className="max-w-[800px] mx-auto shadow-2xl">
                                <BoletimOutputView
                                    number={currentBoletim.number || 0}
                                    year={currentBoletim.year || 0}
                                    dateISO={currentBoletim.date_iso || ''}
                                    sections={sections}
                                    headerInfo={{ ...headerInfo, ...biConfig }}
                                />
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Menu Lateral de Partes */}
                            <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-border bg-sidebar flex flex-col p-4 gap-2 shrink-0 overflow-y-auto">
                                {[1, 2, 3, 4].map(p => (
                                    <button
                                        key={p}
                                        onClick={async () => {
                                            await flushPendingSection();
                                            setActivePart(p);
                                        }}
                                        className={cn(
                                            'flex items-center justify-between p-3 rounded-xl transition-all font-bold text-sm cursor-pointer',
                                            activePart === p
                                                ? 'bg-primary text-white shadow-md translate-x-1'
                                                : 'text-secondary hover:bg-surface-hover hover:text-foreground'
                                        )}
                                    >
                                        <span>{p}ª PARTE</span>
                                        <ChevronRight size={16} className={activePart === p ? 'opacity-100' : 'opacity-0'} />
                                    </button>
                                ))}

                                {canEdit && (
                                    <div className="mt-6 pt-6 border-t border-border">
                                        <p className="text-[10px] font-bold text-secondary uppercase mb-3 px-2">
                                            Ações Rápidas
                                        </p>
                                        {activePart === 1 && (
                                            <button
                                                onClick={handleMagicPart1}
                                                className="w-full flex items-center gap-2 p-3 bg-emerald-500/10 text-emerald-500 rounded-xl font-bold text-xs hover:bg-emerald-500/20 transition-all border border-emerald-500/20 cursor-pointer"
                                            >
                                                <Wand2 size={16} /> IMPORTAR ESCALAS P1
                                            </button>
                                        )}
                                        {activePart === 3 && (
                                            <button
                                                onClick={handleMagicPart3}
                                                className="w-full flex items-center gap-2 p-3 bg-amber-500/10 text-amber-500 rounded-xl font-bold text-xs hover:bg-amber-500/20 transition-all border border-amber-500/20 cursor-pointer"
                                            >
                                                <Wand2 size={16} /> IMPORTAR RH (FÉRIAS/AT)
                                            </button>
                                        )}
                                    </div>
                                )}

                                {canEdit && (
                                    <button
                                        onClick={async () => {
                                            await flushPendingSection();
                                            setActivePart('config');
                                        }}
                                        className={cn(
                                            'flex items-center justify-between p-3 rounded-xl transition-all font-bold text-sm cursor-pointer mt-2',
                                            activePart === 'config'
                                                ? 'bg-amber-500 text-white shadow-md translate-x-1'
                                                : 'text-secondary hover:bg-surface-hover hover:text-foreground'
                                        )}
                                    >
                                        <div className="flex items-center gap-2">
                                            <Settings2 size={16} />
                                            <span>CONFIGURAR</span>
                                        </div>
                                        <ChevronRight size={16} className={activePart === 'config' ? 'opacity-100' : 'opacity-0'} />
                                    </button>
                                )}
                            </aside>

                            {/* Área de Edição */}
                            <main className="flex-1 overflow-y-auto p-6 sm:p-8 bg-surface/30">
                                <div className="max-w-4xl mx-auto space-y-8">
                                    {activePart === 'config' && canEdit ? (
                                        <BoletimSettingsPanel
                                            biConfig={biConfig}
                                            currentBoletim={currentBoletim}
                                            onSaveBIConfig={handleSaveBIConfig}
                                            onUpdateNumber={handleUpdateBoletimNumber}
                                            onUpdateDate={handleUpdateBoletimDate}
                                        />
                                    ) : (
                                        <div className="card-panel overflow-hidden">
                                            <div className="p-4 bg-primary/5 border-b border-border flex justify-between items-center">
                                                <h3 className="font-bold text-primary">
                                                    {activePart}ª PARTE - {PART_TITLES[activePart as number]}
                                                </h3>
                                            </div>
                                            <div className="p-6">
                                                <textarea
                                                    readOnly={!canEdit}
                                                    value={localContent}
                                                    onChange={(e) => {
                                                        if (!canEdit) return;
                                                        const newVal = e.target.value;
                                                        setLocalContent(newVal);
                                                        // Debounce manual para não travar a UI
                                                        const timeoutId = (window as any)._biSaveTimeout;
                                                        if (timeoutId) clearTimeout(timeoutId);
                                                        (window as any)._biSaveTimeout = setTimeout(() => {
                                                            handleSaveSection(activePart as number, 'Sessão Automática', newVal, true);
                                                        }, 1000);
                                                    }}
                                                    onBlur={() => canEdit && handleSaveSection(activePart as number, 'Sessão Automática', localContent)}
                                                    className="input-field w-full h-[500px] font-mono text-sm resize-none"
                                                    placeholder={canEdit ? `Digite ou importe o conteúdo da ${activePart}ª Parte...` : 'Somente visualização'}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </main>
                        </>
                    )}
                </div>
            </div>
        );
    }

    return (
        <BoletimListView
            boletins={boletins}
            canEdit={canEdit}
            onCreateNew={handleCreateNew}
            onView={(id) => {
                setEditingId(id);
                setIsPreview(true);
            }}
            onEdit={(id) => {
                setEditingId(id);
                setIsPreview(!canEdit);
            }}
            onDelete={handleDeleteBI}
        />
    );
};
