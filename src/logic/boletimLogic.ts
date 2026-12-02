import { format, parseISO, eachDayOfInterval, isWeekend, addDays, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Person, ShiftType, ServiceBlock, P1Absence } from '../types';

/**
 * Filtra os serviços da P1 para o BI baseado nos critérios do usuário.
 * Serviços específicos: Oficial de Operações, Fiscalização PE Seguro, Graduado de Operações, Central de Operações.
 */
export const filterServicesForBI = (blocks: ServiceBlock[], targetDateISO: string) => {
    console.log('🔍 [filterServicesForBI] targetDateISO:', targetDateISO);
    const allowedServices = [
        'OFICIAL DE OPERAÇÕES',
        'FISCALIZAÇÃO PE SEGURO',
        'GRADUADO DE OPERAÇÕES',
        'CENTRAL DE OPERAÇÕES'
    ];

    const result: any[] = [];

    blocks.forEach(block => {
        // Verificar se o título do bloco (serviço) é um dos permitidos
        const blockTitleUpper = block.title.toUpperCase();
        if (allowedServices.some(s => blockTitleUpper.includes(s))) {

            block.roster_lines.forEach(line => {
                // Verificar se a data alvo está presente na string de dias (ex: "01, 05, 10")
                const days = line.days.split(',').map(d => d.trim().padStart(2, '0'));
                const targetDay = targetDateISO.split('-')[2];

                console.log('🔍 [filterServicesForBI] block:', blockTitleUpper, 'days:', days, 'targetDay:', targetDay, 'match:', days.includes(targetDay));

                if (days.includes(targetDay)) {
                    line.assignments.forEach(assign => {
                        result.push({
                            label: blockTitleUpper,
                            time: block.shift_time,
                            rank: assign.rank,
                            warName: assign.war_name,
                            date: targetDateISO
                        });
                    });
                }
            });
        }
    });

    console.log('🔍 [filterServicesForBI] result.length:', result.length);
    return result;
};

/**
 * Formata o texto para a 3ª Parte (Administrativa) - Férias
 */
export const formatVacationEntry = (person: Person, type: 'CONCESSÃO' | 'RETORNO', dateISO: string) => {
    const dateFormatted = format(parseISO(dateISO), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    const rankName = `${person.rank} ${person.war_name}`.toUpperCase();

    if (type === 'CONCESSÃO') {
        const parsed = parseISO(dateISO);
        return `Concedo 30 (trinta) dias de férias regulamentares, relativas ao ano de fruição ${parsed.getFullYear()}, ao ${rankName}, Matrícula nº ${person.id_number}, no período de ${dateFormatted} a ${format(addDays(parsed, 29), "dd/MM/yyyy")}.`;
    } else {
        return `Apresentou-se por ter concluído o gozo de férias regulamentares, o ${rankName}, Matrícula nº ${person.id_number}, em ${dateFormatted}.`;
    }
};

/**
 * Formata o texto para a 3ª Parte (Administrativa) - Atestados/Afastamentos
 */
export const formatAbsenceEntry = (person: Person, absence: P1Absence) => {
    const start = format(parseISO(absence.start_date), "dd/MM/yyyy");
    const end = absence.end_date ? format(parseISO(absence.end_date), "dd/MM/yyyy") : 'indeterminado';
    const rankName = `${person.rank} ${person.war_name}`.toUpperCase();

    return `Publico para os devidos fins, que o ${rankName}, Matrícula nº ${person.id_number}, encontra-se afastado por motivo de ${absence.type.toUpperCase()}, conforme atestado médico, no período de ${start} a ${end}. ${absence.observations || ''}`;
};

/**
 * Gera o agrupamento de datas para o BI de Sexta-feira
 */
export const getFridayBIInterval = (fridayDateISO: string) => {
    const friday = parseISO(fridayDateISO);
    return [
        fridayDateISO,
        format(addDays(friday, 1), 'yyyy-MM-dd'), // Sábado
        format(addDays(friday, 2), 'yyyy-MM-dd')  // Domingo
    ];
};
