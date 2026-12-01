import React from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface BoletimSection {
    part_number: number;
    section_title: string;
    content: string;
}

interface BoletimOutputViewProps {
    number: number;
    year: number;
    dateISO: string;
    sections: BoletimSection[];
    headerInfo: any;
}

export const BoletimOutputView = ({ number, year, dateISO, sections, headerInfo }: BoletimOutputViewProps) => {
    // Validação de data para evitar crash (Invalid time value)
    let formattedDate = "---";
    let dayOfWeek = "---";
    try {
        if (dateISO && dateISO.trim() !== "") {
            const date = parseISO(dateISO);
            formattedDate = format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
            dayOfWeek = format(date, 'EEEE', { locale: ptBR }).toUpperCase();
        }
    } catch (e) {
        console.error("Erro ao formatar data do BI:", e);
    }

    const parts = [
        { num: 1, title: 'SERVIÇO' },
        { num: 2, title: 'INSTRUÇÃO' },
        { num: 3, title: 'ASSUNTOS GERAIS E ADMINISTRATIVOS' },
        { num: 4, title: 'JUSTIÇA E DISCIPLINA' }
    ];

    const partTitles: Record<number, string> = {
        1: 'I – SERVIÇOS DIÁRIOS',
        2: 'II – INSTRUÇÃO',
        3: 'III – ASSUNTOS GERAIS E ADMINISTRATIVOS',
        4: 'IV – JUSTIÇA E DISCIPLINA'
    };

    return (
        <div id="boletim-p1-output" className="printable-content bg-white p-12 text-black shadow-2xl min-h-[1122px] w-[800px] mx-auto border border-gray-200 font-serif leading-relaxed text-[13px]">
            {/* Cabeçalho Oficial - Novo Padrão */}
            <div className="text-center space-y-1 mb-10">
                {(headerInfo.logo_superior || headerInfo.logo) && (
                    <div className="flex justify-center mb-6">
                        <img
                            src={headerInfo.logo_superior || headerInfo.logo}
                            alt="Brasão Superior"
                            className="h-28 w-auto object-contain"
                        />
                    </div>
                )}

                {/* Bloco de Hierarquia */}
                <div className="space-y-0.5 mb-8">
                    <p className="text-[12px] font-bold uppercase">{headerInfo.hierarquia_l1 || 'SECRETARIA DE DEFESA SOCIAL'}</p>
                    <p className="text-[12px] font-bold uppercase">{headerInfo.hierarquia_l2 || 'POLÍCIA MILITAR DE PERNAMBUCO'}</p>
                    <p className="text-[12px] font-bold uppercase">{headerInfo.hierarquia_l3 || 'QUARTEL DO COMANDO GERAL'}</p>
                    <p className="text-[12px] font-bold uppercase">{headerInfo.hierarquia_l4 || 'DINTER II – 9ª CIPM'}</p>
                </div>

                <div className="space-y-2 mb-8 uppercase font-medium">
                    <p className="text-[13px]">
                        {dayOfWeek}, {headerInfo.cidade || headerInfo.cidade_uf?.split('-')[0].trim() || 'ARARIPINA'}, EM {formattedDate}
                    </p>
                    <p className="text-[13px] font-bold">
                        BOLETIM INTERNO DA {headerInfo.unidade_titulo || '9ª COMPANHIA INDEPENDENTE DA POLÍCIA MILITAR'}
                    </p>
                    <p className="text-[13px] font-bold">
                        Nº {headerInfo.prefixo_bi || 'D 3.3.10.0'} {number.toString().padStart(2, '0')}
                    </p>
                    <p className="text-[13px]">
                        Doc. SEI. {headerInfo.numero_sei || '79397751'}
                    </p>
                </div>

                <p className="text-[13px] text-center max-w-[650px] mx-auto leading-relaxed">
                    Para conhecimento deste {headerInfo.unidade_titulo || '9ª Companhia Independente de Polícia Militar'} e devida execução público o seguinte:
                </p>
            </div>

            {/* Conteúdo das Partes */}
            <div className="space-y-12">
                {parts.map(part => {
                    const partSections = sections.filter(s => s.part_number === part.num);
                    return (
                        <div key={part.num} className="space-y-6">
                            <h2 className="text-center font-bold underline text-[15px] uppercase">
                                {part.num}ª PARTE
                            </h2>
                            <h3 className="text-left font-bold text-[14px] uppercase mb-4">
                                {partTitles[part.num]}
                            </h3>

                            {partSections.length === 0 ? (
                                <p className="text-center font-bold text-[13px] py-4 uppercase">Sem alteração.</p>
                            ) : (
                                partSections.map((sec, idx) => (
                                    <div key={idx} className="whitespace-pre-wrap text-justify leading-relaxed mb-6">
                                        {sec.content}
                                    </div>
                                ))
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Área de Assinatura */}
            <div className="mt-16 pt-8">
                <div className="flex flex-col items-center text-center gap-1">
                    <div className="w-80 border-b border-black mb-2" />
                    <p className="text-[12px] font-black uppercase leading-tight">
                        {headerInfo.comandante_unidade || 'NOME DO COMANDANTE - POSTO/GRAD'}
                    </p>
                    <p className="text-[11px] font-medium text-gray-700">Comandante da 9ª CIPM</p>

                    {headerInfo.logo_inferior && (
                        <div className="mt-6">
                            <img src={headerInfo.logo_inferior} alt="Brasão Inferior" className="h-20 w-auto object-contain" />
                        </div>
                    )}
                </div>
            </div>

            {/* Mensagem Bíblica (Final de tudo) */}
            {headerInfo.mensagem_biblica && (
                <div className="mt-12 text-center italic text-[12px] font-serif border-t border-gray-100 pt-6">
                    <p>"{headerInfo.mensagem_biblica}"</p>
                </div>
            )}

            <style dangerouslySetInnerHTML={{
                __html: `
        @media print {
          @page {
            size: portrait;
            margin: 1.5cm;
          }
          body {
            background: white !important;
            color: black !important;
          }
          .printable-content {
            box-shadow: none !important;
            border: none !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}} />
        </div>
    );
};
