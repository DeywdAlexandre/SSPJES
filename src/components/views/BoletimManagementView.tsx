import React, { useState, useEffect } from 'react';
import { boletimService, settingsService, p1Service, p1AbsenceService } from '../../services';
import { Person, MonthlyRoster } from '../../types';
import {
    Plus,
    FileText,
    Search,
    Trash2,
    Edit3,
    ChevronRight,
    Save,
    Printer,
    ChevronLeft,
    Wand2,
    Calendar,
    Clock,
    Settings2,
    ImagePlus,
    CheckCircle2,
    Copy
} from 'lucide-react';
import { format, parseISO, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '../../lib/utils';
import { filterServicesForBI, formatVacationEntry, formatAbsenceEntry, getFridayBIInterval } from '../../logic/boletimLogic';
import { BoletimOutputView } from './BoletimOutputView';
import { copyElementAsHtml } from '../../lib/copyUtils';

interface Boletim {
    id: string;
    number: number;
    year: number;
    date_iso: string;
    status: 'RASCUNHO' | 'PUBLICADO';
    created_at: string;
}

interface BoletimSection {
    id?: string;
    part_number: number;
    section_title: string;
    content: string;
}

interface BoletimManagementViewProps {
    personnel: Person[];
    activeRoster: MonthlyRoster | null;
    currentMonth: string;
}

export const BoletimManagementView = ({ personnel, activeRoster, currentMonth }: BoletimManagementViewProps) => {
    const [boletins, setBoletins] = useState<Boletim[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [currentBoletim, setCurrentBoletim] = useState<Partial<Boletim>>({});
    const [sections, setSections] = useState<BoletimSection[]>([]);
    const [activePart, setActivePart] = useState<number | 'config'>(1);
    const [loading, setLoading] = useState(true);
    const [isPreview, setIsPreview] = useState(false);
    const [headerInfo, setHeaderInfo] = useState<any>({});
    const [biConfig, setBiConfig] = useState<any>({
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
        logo_inferior: ''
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
            setBiConfig({
                ...biConfig,
                ...settings.p1_bi_config
            });
        } else if (settings.p1_report_config) {
            // Fallback inicial se não houver config de BI
            setBiConfig({
                ...biConfig, // Garante que hierarquia_l1... etc já definidos no state inicial permaneçam
                comandante_unidade: settings.p1_report_config.comandante_unidade || '',
                mensagem_biblica: settings.p1_report_config.mensagem_biblica || '',
                cidade_uf: settings.p1_report_config.cidade || 'ARARIPINA - PE',
                logo_superior: settings.p1_report_config.logo || '',
                logo_inferior: ''
            });
        }
    };

    const loadBoletins = async () => {
        try {
            const rows = await boletimService.getAll();
            setBoletins(rows);
            setLoading(false);
        } catch (e) {
            console.error("Erro ao carregar BIs:", e);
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

            setSaveFeedback("Boletim publicado com sucesso!");
            setTimeout(() => setSaveFeedback(null), 3000);

            loadBoletins();
            setCurrentBoletim(prev => ({ ...prev, status: 'PUBLICADO' }));
        } catch (e) {
            console.error("Erro ao publicar BI:", e);
            alert("Erro ao salvar: " + e);
        } finally {
            setIsSaving(false);
        }
    };

    const handleCopyForSEI = async () => {
        const success = await copyElementAsHtml('boletim-p1-output');
        if (success) {
            setSaveFeedback("Ajustado p/ SEI!");
            setTimeout(() => setSaveFeedback(null), 3000);
        } else {
            alert("Erro ao copiar para o SEI. Verifique se a prévia está aberta.");
        }
    };

    const handleCreateNew = async () => {
        console.log('📝 [handleCreateNew] INICIADO');
        console.log('📝 [handleCreateNew] boletins:', boletins);
        const lastBI = boletins[0];
        console.log('📝 [handleCreateNew] lastBI:', lastBI);
        // Converter para número para evitar concatenação de strings
        let nextNumber = lastBI ? (parseInt(String(lastBI.number)) || 0) + 1 : (biConfig.next_bi_number || 1);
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
            status: 'RASCUNHO'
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
            alert("Erro ao criar BI: " + e);
        }
    };

    const loadSections = async (id: string) => {
        try {
            const data = await boletimService.getSections(id);
            setSections(data);
        } catch (e) {
            console.error("Erro ao carregar seções do BI:", e);
        }
    };

    const handleDeleteBI = async (id: string) => {
        if (!await confirm("Tem certeza que deseja excluir este Boletim e todas as suas seções?")) return;
        try {
            await boletimService.delete(id);
            loadBoletins();
        } catch (e) {
            console.error("Erro ao excluir BI:", e);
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
                    number: parseInt(String(bi.number)) || 0 // Garantir que number é inteiro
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
            console.error("❌ Erro ao salvar seção:", e);
        }
    };

    const handleSaveBIConfig = async (newConfig: any) => {
        setBiConfig(newConfig);
        try {
            // Remover imagens antes de salvar (muito grandes para persistência de texto)
            const { logo_superior, logo_inferior, ...configWithoutImages } = newConfig;
            await settingsService.save('p1_bi_config', configWithoutImages);
            console.log('✅ Configurações salvas (sem imagens)');
        } catch (error: any) {
            console.error('❌ Erro ao salvar configurações do BI:', error);
            alert(`Erro ao salvar configurações: ${error.message || 'Erro desconhecido'}`);
        }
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

        let allServices: string[] = [];

        targetDates.forEach(date => {
            const dayFormatted = format(parseISO(date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR }).toUpperCase();
            const dayOfWeek = format(parseISO(date), "EEEE", { locale: ptBR }).toUpperCase();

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

    const handleMagicPart3 = async () => {
        if (!currentBoletim.date_iso || !editingId) return;

        try {
            const biDate = currentBoletim.date_iso;
            let allEntries: string[] = [];

            // 1. Concessão de Férias
            const [biYear, biMonth] = biDate.split('-').map(Number);
            const startingVacations = await p1Service.getUnpublishedVacations(biYear, biMonth);

            if (biDate.endsWith('-01')) {
                if (startingVacations.length > 0) {
                    allEntries.push("I – FÉRIAS – CONCESSÃO\n");
                    for (const v of startingVacations) {
                        const p = v.expand?.personnel;
                        if (!p) continue;
                        allEntries.push(formatVacationEntry(p, 'CONCESSÃO', biDate));
                        await p1Service.markVacationPublished(v.id, editingId);
                    }
                    allEntries.push('\n');
                }
            }

            // 3. Atestados Médicos
            const newAbsences = await p1AbsenceService.getUnpublished();

            if (newAbsences.length > 0) {
                allEntries.push("III – SAÚDE - AFASTAMENTOS\n");
                for (const abs of (newAbsences as any[])) {
                    const p = abs.expand?.personnel;
                    if (!p) continue;
                    allEntries.push(formatAbsenceEntry(p as any, abs));
                    await p1AbsenceService.markPublished(abs.id, editingId);
                }
            }

            if (allEntries.length === 0) {
                alert("Nenhuma alteração de RH pendente encontrada.");
                return;
            }

            const currentContent = sections.find(s => s.part_number === 3)?.content || '';
            const newContent = currentContent + (currentContent ? '\n\n' : '') + allEntries.join('\n');
            handleSaveSection(3, 'MOVIMENTAÇÃO DE PESSOAL', newContent);

        } catch (e) {
            alert("Erro ao importar dados de RH: " + e);
        }
    };

    if (editingId) {
        return (
            <div className="flex flex-col h-full bg-background animate-in fade-in slide-in-from-right duration-300">
                {/* Header do Editor */}
                <header className="flex items-center justify-between p-4 border-b border-border bg-sidebar sticky top-0 z-20">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setEditingId(null)}
                            className="p-2 hover:bg-surface rounded-full transition-colors"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div>
                            <h2 className="text-lg font-bold">Editando BI nº {currentBoletim.number}/{currentBoletim.year}</h2>
                            <p className="text-xs text-secondary flex items-center gap-2">
                                <Calendar size={12} /> {currentBoletim.date_iso}
                            </p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={handlePublishBI}
                            disabled={isSaving}
                            className={cn(
                                "flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm shadow-lg transition-all",
                                isSaving ? "bg-secondary cursor-not-allowed" : "bg-primary text-white hover:brightness-110 active:scale-95"
                            )}
                        >
                            {isSaving ? <Clock className="animate-spin" size={16} /> : <Save size={16} />}
                            {isSaving ? 'SALVANDO...' : 'SALVAR BI'}
                        </button>
                        {saveFeedback && (
                            <div className="absolute top-20 right-4 bg-emerald-500 text-white px-4 py-2 rounded-lg shadow-xl animate-in fade-in slide-in-from-top duration-300 font-bold text-sm z-50">
                                {saveFeedback}
                            </div>
                        )}
                        {isPreview && (
                            <button
                                onClick={handleCopyForSEI}
                                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-95 transition-all shadow-lg"
                            >
                                <Copy size={16} />
                                COPIAR P/ SEI
                            </button>
                        )}
                        <button
                            onClick={() => setIsPreview(!isPreview)}
                            className="flex items-center gap-2 px-4 py-2 bg-surface border border-border rounded-lg font-bold text-sm hover:bg-border/50"
                        >
                            {isPreview ? <Edit3 size={16} /> : <Printer size={16} />}
                            {isPreview ? 'VOLTAR AO EDITOR' : 'PRÉVIA PDF'}
                        </button>
                    </div>
                </header>

                <div className="flex flex-1 overflow-hidden">
                    {isPreview ? (
                        <div className="flex-1 overflow-y-auto p-8 bg-surface/30">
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
                            <aside className="w-64 border-r border-border bg-sidebar flex flex-col p-4 gap-2">
                                {[1, 2, 3, 4].map(p => (
                                    <button
                                        key={p}
                                        onClick={() => setActivePart(p)}
                                        className={cn(
                                            "flex items-center justify-between p-3 rounded-xl transition-all font-bold text-sm",
                                            activePart === p
                                                ? "bg-primary text-white shadow-lg translate-x-1"
                                                : "text-secondary hover:bg-surface"
                                        )}
                                    >
                                        <span>{p}ª PARTE</span>
                                        <ChevronRight size={16} className={activePart === p ? "opacity-100" : "opacity-0"} />
                                    </button>
                                ))}

                                <div className="mt-8 pt-8 border-t border-border">
                                    <p className="text-[10px] font-bold text-secondary uppercase mb-4 px-2">Ações Rápidas</p>
                                    {activePart === 1 && (
                                        <button
                                            onClick={handleMagicPart1}
                                            className="w-full flex items-center gap-2 p-3 bg-emerald-500/10 text-emerald-500 rounded-xl font-bold text-xs hover:bg-emerald-500/20 transition-all border border-emerald-500/20"
                                        >
                                            <Wand2 size={16} /> IMPORTAR ESCALAS P1
                                        </button>
                                    )}
                                    {activePart === 3 && (
                                        <button
                                            onClick={handleMagicPart3}
                                            className="w-full flex items-center gap-2 p-3 bg-amber-500/10 text-amber-500 rounded-xl font-bold text-xs hover:bg-amber-500/20 transition-all border border-amber-500/20"
                                        >
                                            <Wand2 size={16} /> IMPORTAR RH (FÉRIAS/AT)
                                        </button>
                                    )}
                                </div>
                                <button
                                    onClick={() => setActivePart('config')}
                                    className={cn(
                                        "flex items-center justify-between p-3 rounded-xl transition-all font-bold text-sm",
                                        activePart === 'config'
                                            ? "bg-amber-500 text-white shadow-lg translate-x-1"
                                            : "text-secondary hover:bg-surface"
                                    )}
                                >
                                    <div className="flex items-center gap-2">
                                        <Settings2 size={16} />
                                        <span>CONFIGURAR</span>
                                    </div>
                                    <ChevronRight size={16} className={activePart === 'config' ? "opacity-100" : "opacity-0"} />
                                </button>
                            </aside>

                            {/* Área de Edição */}
                            <main className="flex-1 overflow-y-auto p-8 bg-surface/30">
                                <div className="max-w-4xl mx-auto space-y-8">
                                    {activePart === 'config' ? (
                                        <div className="bg-sidebar rounded-2xl border border-border shadow-xl p-8 space-y-8">
                                            <h3 className="text-xl font-bold flex items-center gap-2">
                                                <Settings2 className="text-amber-500" />
                                                Configurações deste BI
                                            </h3>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                                <div className="space-y-4">
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Órgão Superior (Cabeçalho L1)</label>
                                                        <input
                                                            value={biConfig.hierarquia_l1}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, hierarquia_l1: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                            placeholder="EX: SECRETARIA DE DEFESA SOCIAL"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Instituição (Cabeçalho L2)</label>
                                                        <input
                                                            value={biConfig.hierarquia_l2}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, hierarquia_l2: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                            placeholder="EX: POLÍCIA MILITAR DE PERNAMBUCO"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Grande Comando (Cabeçalho L3)</label>
                                                        <input
                                                            value={biConfig.hierarquia_l3}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, hierarquia_l3: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                            placeholder="EX: QUARTEL DO COMANDO GERAL"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Unidade / DINTER (Cabeçalho L4)</label>
                                                        <input
                                                            value={biConfig.hierarquia_l4}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, hierarquia_l4: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                            placeholder="EX: DINTER II – 9ª CIPM"
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Nome da Unidade (Título do BI)</label>
                                                        <input
                                                            value={biConfig.unidade_titulo}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, unidade_titulo: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold uppercase"
                                                            placeholder="EX: 9ª COMPANHIA INDEPENDENTE DA POLÍCIA MILITAR"
                                                        />
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="flex flex-col gap-1.5">
                                                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">Cidade - UF</label>
                                                            <input
                                                                value={biConfig.cidade_uf}
                                                                onChange={e => handleSaveBIConfig({ ...biConfig, city: e.target.value.toUpperCase(), cidade_uf: e.target.value.toUpperCase() })}
                                                                className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                                placeholder="EX: ARARIPINA - PE"
                                                            />
                                                        </div>
                                                        <div className="flex flex-col gap-1.5 bg-amber-500/5 p-2 rounded-lg border border-amber-500/20">
                                                            <label className="text-xs font-bold text-amber-600 uppercase tracking-tight flex items-center gap-1">
                                                                <FileText size={10} /> Nº deste Boletim
                                                            </label>
                                                            <input
                                                                type="number"
                                                                value={currentBoletim.number || ''}
                                                                onChange={async (e) => {
                                                                    const val = parseInt(e.target.value) || 0;
                                                                    setCurrentBoletim(prev => ({ ...prev, number: val }));
                                                                    await boletimService.update(editingId, { number: val });
                                                                    loadBoletins();
                                                                }}
                                                                className="w-full bg-transparent border-none p-1 text-sm focus:ring-0 outline-none font-black text-amber-700"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="flex flex-col gap-1.5">
                                                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">Data deste Boletim</label>
                                                            <input
                                                                type="date"
                                                                value={currentBoletim.date_iso || ''}
                                                                onChange={async (e) => {
                                                                    const val = e.target.value;
                                                                    setCurrentBoletim(prev => ({ ...prev, date_iso: val }));
                                                                    await boletimService.update(editingId, { date_iso: val });
                                                                    loadBoletins();
                                                                }}
                                                                className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                            />
                                                        </div>
                                                        <div className="flex flex-col gap-1.5">
                                                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">Próximo Nº (Global)</label>
                                                            <input
                                                                type="number"
                                                                value={biConfig.next_bi_number}
                                                                onChange={e => handleSaveBIConfig({ ...biConfig, next_bi_number: parseInt(e.target.value) || 1 })}
                                                                className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                                placeholder="EX: 40"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="flex flex-col gap-1.5">
                                                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">Prefixo do BI</label>
                                                            <input
                                                                value={biConfig.prefixo_bi}
                                                                onChange={e => handleSaveBIConfig({ ...biConfig, prefixo_bi: e.target.value.toUpperCase() })}
                                                                className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                                placeholder="EX: D 3.3.10.0"
                                                            />
                                                            <p className="text-[10px] text-amber-500/80 font-medium">
                                                                Exemplo no BI: <span className="underline">Nº {biConfig.prefixo_bi || 'D 3.3.10.0'} {biConfig.next_bi_number?.toString().padStart(2, '0') || '01'}</span>
                                                            </p>
                                                        </div>
                                                        <div className="flex flex-col gap-1.5">
                                                            <label className="text-xs font-bold text-secondary uppercase tracking-tight">Documento SEI</label>
                                                            <input
                                                                value={biConfig.numero_sei}
                                                                onChange={e => handleSaveBIConfig({ ...biConfig, numero_sei: e.target.value })}
                                                                className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none font-bold"
                                                                placeholder="EX: 79397751"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Nome Completo do Comandante</label>
                                                        <input
                                                            value={biConfig.comandante_unidade}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, comandante_unidade: e.target.value.toUpperCase() })}
                                                            className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none"
                                                            placeholder="NOME COMPLETO - POSTO"
                                                        />
                                                    </div>

                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Mensagem Bíblica</label>
                                                        <textarea
                                                            value={biConfig.mensagem_biblica}
                                                            onChange={e => handleSaveBIConfig({ ...biConfig, mensagem_biblica: e.target.value })}
                                                            className="w-full h-32 bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 ring-primary outline-none resize-none italic"
                                                            placeholder="Digite a mensagem..."
                                                        />
                                                        <div className="flex flex-wrap gap-2 mt-2">
                                                            {[
                                                                "O Senhor é o meu pastor, nada me faltará. (Salmo 23:1)",
                                                                "Bem-aventurados os pacificadores... (Mateus 5:9)",
                                                                "Prepara-se o cavalo para o dia da batalha, mas do Senhor vem a vitória. (Provérbios 21:31)"
                                                            ].map((sug, i) => (
                                                                <button
                                                                    key={i}
                                                                    onClick={() => handleSaveBIConfig({ ...biConfig, mensagem_biblica: sug })}
                                                                    className="text-[10px] bg-surface border border-border px-2 py-1 rounded-lg text-secondary hover:text-primary transition-colors"
                                                                >
                                                                    Sugestão {i + 1}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="space-y-6">
                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Brasão Superior (Topo)</label>
                                                        <div className="bg-background rounded-xl border border-border p-4 flex items-center gap-4">
                                                            <div className="w-16 h-16 border border-dashed border-border rounded flex items-center justify-center overflow-hidden shrink-0">
                                                                {biConfig.logo_superior ? (
                                                                    <img src={biConfig.logo_superior} className="w-full h-full object-contain" />
                                                                ) : (
                                                                    <ImagePlus className="text-secondary/20" size={24} />
                                                                )}
                                                            </div>
                                                            <div className="flex-grow flex flex-col gap-2">
                                                                <input
                                                                    type="file" id="bi-logo-sup" className="hidden"
                                                                    onChange={e => {
                                                                        const file = e.target.files?.[0];
                                                                        if (file) {
                                                                            const reader = new FileReader();
                                                                            reader.onload = (ev) => handleSaveBIConfig({ ...biConfig, logo_superior: ev.target?.result as string });
                                                                            reader.readAsDataURL(file);
                                                                        }
                                                                    }}
                                                                />
                                                                <label htmlFor="bi-logo-sup" className="cursor-pointer bg-primary/10 text-primary px-3 py-1.5 rounded text-[10px] font-bold hover:bg-primary/20 transition-colors w-fit">
                                                                    CARREGAR SUPERIOR
                                                                </label>
                                                                {biConfig.logo_superior && (
                                                                    <button onClick={() => handleSaveBIConfig({ ...biConfig, logo_superior: '' })} className="text-[10px] text-red-500 hover:underline w-fit">Remover</button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col gap-1.5">
                                                        <label className="text-xs font-bold text-secondary uppercase tracking-tight">Brasão Inferior (Assinatura)</label>
                                                        <div className="bg-background rounded-xl border border-border p-4 flex items-center gap-4">
                                                            <div className="w-16 h-16 border border-dashed border-border rounded flex items-center justify-center overflow-hidden shrink-0">
                                                                {biConfig.logo_inferior ? (
                                                                    <img src={biConfig.logo_inferior} className="w-full h-full object-contain" />
                                                                ) : (
                                                                    <ImagePlus className="text-secondary/20" size={24} />
                                                                )}
                                                            </div>
                                                            <div className="flex-grow flex flex-col gap-2">
                                                                <input
                                                                    type="file" id="bi-logo-inf" className="hidden"
                                                                    onChange={e => {
                                                                        const file = e.target.files?.[0];
                                                                        if (file) {
                                                                            const reader = new FileReader();
                                                                            reader.onload = (ev) => handleSaveBIConfig({ ...biConfig, logo_inferior: ev.target?.result as string });
                                                                            reader.readAsDataURL(file);
                                                                        }
                                                                    }}
                                                                />
                                                                <label htmlFor="bi-logo-inf" className="cursor-pointer bg-primary/10 text-primary px-3 py-1.5 rounded text-[10px] font-bold hover:bg-primary/20 transition-colors w-fit">
                                                                    CARREGAR INFERIOR
                                                                </label>
                                                                {biConfig.logo_inferior && (
                                                                    <button onClick={() => handleSaveBIConfig({ ...biConfig, logo_inferior: '' })} className="text-[10px] text-red-500 hover:underline w-fit">Remover</button>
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
                                    ) : (
                                        <div className="bg-sidebar rounded-2xl border border-border shadow-xl overflow-hidden">
                                            <div className="p-4 bg-primary/5 border-b border-border flex justify-between items-center">
                                                <h3 className="font-bold text-primary">{activePart}ª PARTE - {activePart === 1 ? 'SERVIÇO' : activePart === 2 ? 'INSTRUÇÃO' : activePart === 3 ? 'ASSUNTOS ADM.' : 'JUSTIÇA E DISCIPLINA'}</h3>
                                            </div>
                                            <div className="p-6">
                                                <textarea
                                                    value={localContent}
                                                    onChange={(e) => {
                                                        const newVal = e.target.value;
                                                        setLocalContent(newVal);
                                                        // Debounce manual para não travar a UI
                                                        const timeoutId = (window as any)._biSaveTimeout;
                                                        if (timeoutId) clearTimeout(timeoutId);
                                                        (window as any)._biSaveTimeout = setTimeout(() => {
                                                            handleSaveSection(activePart as number, 'Sessão Automática', newVal, true);
                                                        }, 1000);
                                                    }}
                                                    onBlur={() => handleSaveSection(activePart as number, 'Sessão Automática', localContent)}
                                                    className="w-full h-[500px] bg-background border border-border rounded-xl p-4 font-mono text-sm resize-none focus:ring-2 ring-primary focus:border-transparent outline-none"
                                                    placeholder={`Digite ou importe o conteúdo da ${activePart}ª Parte...`}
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
        <div className="p-6 space-y-6 animate-in fade-in duration-500">
            <header className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-black tracking-tight text-foreground uppercase">Boletim Interno</h1>
                    <p className="text-secondary text-sm">Gerenciamento e publicação de BIs da Unidade</p>
                </div>
                <button
                    onClick={handleCreateNew}
                    className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg hover:brightness-110 active:scale-95 transition-all"
                >
                    <Plus size={20} /> NOVO BOLETIM
                </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {boletins.length === 0 ? (
                    <div className="col-span-full py-20 text-center border-2 border-dashed border-border rounded-2xl bg-sidebar/50">
                        <FileText size={48} className="mx-auto mb-4 text-secondary opacity-20" />
                        <p className="text-secondary font-medium">Nenhum Boletim Interno registrado ainda.</p>
                        <button onClick={handleCreateNew} className="text-primary font-bold text-sm mt-2 hover:underline">Começar agora</button>
                    </div>
                ) : (
                    boletins.map(bi => (
                        <div key={bi.id} className="bg-sidebar border border-border p-5 rounded-2xl hover:border-primary/50 transition-all group shadow-sm hover:shadow-xl">
                            <div className="flex justify-between items-start mb-4">
                                <div className="bg-primary/10 p-3 rounded-xl">
                                    <FileText className="text-primary" size={24} />
                                </div>
                                <span className={cn(
                                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                                    bi.status === 'PUBLICADO' ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500"
                                )}>
                                    {bi.status}
                                </span>
                            </div>
                            <h3 className="text-lg font-black text-foreground">BI nº {bi.number}/{bi.year}</h3>
                            <p className="text-sm text-secondary mb-6 flex items-center gap-2"><Clock size={14} /> {format(parseISO(bi.date_iso), 'dd/MM/yyyy')}</p>

                            <div className="flex gap-2">
                                <button
                                    onClick={() => {
                                        setEditingId(bi.id);
                                        setIsPreview(true);
                                    }}
                                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:brightness-110 transition-all shadow-md active:scale-95"
                                >
                                    <Search size={14} /> VISUALIZAR
                                </button>
                                <button
                                    onClick={() => {
                                        setEditingId(bi.id);
                                        setIsPreview(false);
                                    }}
                                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-background border border-border rounded-xl text-xs font-bold hover:bg-surface transition-colors"
                                >
                                    <Edit3 size={14} /> EDITAR
                                </button>
                                <button
                                    onClick={() => handleDeleteBI(bi.id)}
                                    className="p-2.5 bg-background border border-border rounded-xl text-red-500 hover:bg-red-500/10 transition-colors"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};
