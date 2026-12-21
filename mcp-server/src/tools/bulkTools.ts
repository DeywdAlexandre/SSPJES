import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { evaluateScheduleConflicts } from '../domain/conflicts.js';
import { BulkWriteInput, McpDataStore } from '../domain/firestoreData.js';
import {
    ConflictItem,
    DiariaScheduleDoc,
    MonthlyRoster,
    Person,
    PjesVolunteerDoc,
    ScheduleBlock,
    ScheduleDoc,
} from '../types.js';
import { McpActorContext } from '../types.js';
import { isValidDateIso, okJson, resolveModality } from './helpers.js';

interface MonthContext {
    roster: MonthlyRoster | null;
    shiftTypes: Awaited<ReturnType<McpDataStore['getShiftTypes']>>;
    diariaTypes: Awaited<ReturnType<McpDataStore['getDiariaTypes']>>;
    pjesSchedules: ScheduleDoc[];
    diariaSchedules: DiariaScheduleDoc[];
    scheduleBlocks: ScheduleBlock[];
    volunteers: PjesVolunteerDoc[];
}

interface ConflictAlertEntry {
    index: number;
    policial: string;
    date_iso: string;
    tipo: 'PJES' | 'DIARIA' | 'BLOQUEIO_X';
    modalidade: string;
    gravado: boolean;
    conflitos: ConflictItem[];
    avisos: string[];
}

const BulkItemSchema = z.object({
    tipo: z.enum(['PJES', 'DIARIA', 'BLOQUEIO_X']).describe('Tipo do lançamento'),
    personnel_id: z.string().min(1).describe('ID do policial (obtido via buscar_policial)'),
    date_iso: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD')
        .describe('Data no formato YYYY-MM-DD'),
    modalidade_codigo_ou_id: z
        .string()
        .optional()
        .describe('Obrigatório para PJES ou DIARIA (sigla, nome ou ID)'),
    motivo_bloqueio: z
        .enum(['BLOQUEIO_MANUAL', 'PERMUTA_ENTRA', 'PERMUTA_SAI', 'INDISPONIVEL_PM'])
        .optional()
        .describe('Usado quando tipo=BLOQUEIO_X (padrão: BLOQUEIO_MANUAL)'),
    observacao: z
        .string()
        .optional()
        .describe('Observação do bloqueio X / permuta (opcional)'),
});

export function registerBulkWriteTool(
    server: McpServer,
    store: McpDataStore,
    actor?: McpActorContext
) {
    server.registerTool(
        'importar_lancamentos_em_lote',
        {
            title: 'Importar Lançamentos em Lote (PJES, Diárias e X)',
            description:
                'Lança até 250 itens (PJES, Diárias/OPS e bloqueios X/permutas) de uma única vez usando gravação em lote no Firestore e apenas 1 leitura do mês. Sempre prefira esta ferramenta ao lançar vários registros ou importar escalas inteiras. Por padrão (permitir_conflitos_e_excesso_cota=true), grava todos os registros mesmo com conflito ou excesso de cota (como escalas legadas de planilha) e devolve o relatório de alertas para conferência no site.',
            inputSchema: {
                itens: z
                    .array(BulkItemSchema)
                    .min(1)
                    .max(250)
                    .describe('Lista com até 250 lançamentos PJES, DIARIA ou BLOQUEIO_X'),
                permitir_conflitos_e_excesso_cota: z
                    .boolean()
                    .optional()
                    .default(true)
                    .describe(
                        'Se true (padrão), grava mesmo se houver conflito/estouro de cota e apenas reporta no resumo; se false, bloqueia os conflitantes.'
                    ),
                motivo_lote: z
                    .string()
                    .optional()
                    .describe('Motivo/origem para registro consolidado em auditoria'),
            },
        },
        async ({ itens, permitir_conflitos_e_excesso_cota, motivo_lote }) => {
            const months = new Set<string>();
            const years = new Set<number>();

            for (const item of itens) {
                if (isValidDateIso(item.date_iso)) {
                    months.add(item.date_iso.slice(0, 7));
                    years.add(Number(item.date_iso.slice(0, 4)));
                }
            }

            const sortedMonths = Array.from(months).sort();
            const minMonth = sortedMonths[0] || new Date().toISOString().slice(0, 7);

            const [allPersonnel, vacations, absences, monthEntries] =
                await Promise.all([
                    store.getAllPersonnel(true),
                    years.size === 1
                        ? store.getVacations(Array.from(years)[0])
                        : store.getVacations(),
                    store.getAbsences(`${minMonth}-01`),
                    Promise.all(
                        sortedMonths.map(async (m): Promise<[string, MonthContext]> => {
                            const [
                                roster,
                                shiftTypes,
                                diariaTypes,
                                pjesSchedules,
                                diariaSchedules,
                                scheduleBlocks,
                                volunteers,
                            ] = await Promise.all([
                                store.getRosterByMonth(m),
                                store.getShiftTypes(m),
                                store.getDiariaTypes(m),
                                store.getSchedulesByMonth(m),
                                store.getDiariaSchedulesByMonth(m),
                                store.getScheduleBlocksByMonth(m),
                                store.getVolunteersByMonth(m),
                            ]);
                            return [
                                m,
                                {
                                    roster,
                                    shiftTypes,
                                    diariaTypes,
                                    pjesSchedules: [...pjesSchedules],
                                    diariaSchedules: [...diariaSchedules],
                                    scheduleBlocks: [...scheduleBlocks],
                                    volunteers: [...volunteers],
                                },
                            ];
                        })
                    ),
                ]);

            const personMap = new Map<string, Person>(allPersonnel.map((p) => [p.id, p]));
            const monthContextMap = new Map<string, MonthContext>(monthEntries);

            const toWrite: BulkWriteInput = {
                pjes: [],
                diarias: [],
                blocks: [],
            };

            const alertasConflito: ConflictAlertEntry[] = [];
            const bloqueadosPorConflito: ConflictAlertEntry[] = [];
            const avisosCnhOuLeves: Array<{
                index: number;
                policial: string;
                date_iso: string;
                avisos: string[];
            }> = [];
            const ignoradosInvalidos: Array<{
                index: number;
                personnel_id: string;
                date_iso: string;
                motivo: string;
            }> = [];

            for (let index = 0; index < itens.length; index++) {
                const item = itens[index];
                if (!isValidDateIso(item.date_iso)) {
                    ignoradosInvalidos.push({
                        index,
                        personnel_id: item.personnel_id,
                        date_iso: item.date_iso,
                        motivo: `Data inválida "${item.date_iso}".`,
                    });
                    continue;
                }

                const person = personMap.get(item.personnel_id);
                if (!person) {
                    ignoradosInvalidos.push({
                        index,
                        personnel_id: item.personnel_id,
                        date_iso: item.date_iso,
                        motivo: `Policial "${item.personnel_id}" não encontrado no efetivo.`,
                    });
                    continue;
                }

                const monthIso = item.date_iso.slice(0, 7);
                const ctx = monthContextMap.get(monthIso);
                if (!ctx) continue;

                const personLabel = `${person.rank} ${person.war_name} (${person.id_number})`;
                const docId = `${person.id}_${item.date_iso}`;

                if (item.tipo === 'BLOQUEIO_X') {
                    const reason = item.motivo_bloqueio || 'BLOQUEIO_MANUAL';
                    const existingPjes = ctx.pjesSchedules.find(
                        (s) => s.personnel === person.id && s.date_iso === item.date_iso
                    );
                    const existingDiaria = ctx.diariaSchedules.find(
                        (d) => d.personnel === person.id && d.date_iso === item.date_iso
                    );

                    const blockConflicts: ConflictItem[] = [];
                    if (reason !== 'PERMUTA_SAI' && existingPjes) {
                        blockConflicts.push({
                            code: 'DUPLICIDADE_PJES',
                            message: `Bloqueio X lançado em dia que já possui PJES (${existingPjes.shift_code}).`,
                        });
                    }
                    if (reason !== 'PERMUTA_SAI' && existingDiaria) {
                        blockConflicts.push({
                            code: 'DUPLICIDADE_DIARIA',
                            message: `Bloqueio X lançado em dia que já possui Diária/OPS.`,
                        });
                    }

                    if (blockConflicts.length > 0 && !permitir_conflitos_e_excesso_cota) {
                        bloqueadosPorConflito.push({
                            index,
                            policial: personLabel,
                            date_iso: item.date_iso,
                            tipo: 'BLOQUEIO_X',
                            modalidade: reason,
                            gravado: false,
                            conflitos: blockConflicts,
                            avisos: [],
                        });
                        continue;
                    }

                    if (blockConflicts.length > 0) {
                        alertasConflito.push({
                            index,
                            policial: personLabel,
                            date_iso: item.date_iso,
                            tipo: 'BLOQUEIO_X',
                            modalidade: reason,
                            gravado: true,
                            conflitos: blockConflicts,
                            avisos: [],
                        });
                    }

                    toWrite.blocks.push({
                        personnelId: person.id,
                        dateIso: item.date_iso,
                        reason,
                        note: item.observacao || null,
                    });
                    ctx.scheduleBlocks = [
                        ...ctx.scheduleBlocks.filter((b) => b.id !== docId),
                        {
                            id: docId,
                            personnel_id: person.id,
                            date_iso: item.date_iso,
                            reason,
                            source: 'ADMIN',
                            note: item.observacao ? item.observacao.trim() : null,
                        },
                    ];
                    continue;
                }

                const modalityRaw = (item.modalidade_codigo_ou_id || '').trim();
                if (!modalityRaw) {
                    ignoradosInvalidos.push({
                        index,
                        personnel_id: item.personnel_id,
                        date_iso: item.date_iso,
                        motivo: `modalidade_codigo_ou_id é obrigatório para tipo ${item.tipo}.`,
                    });
                    continue;
                }

                const resolved = resolveModality(
                    modalityRaw,
                    item.tipo,
                    ctx.shiftTypes,
                    ctx.diariaTypes
                );
                if ('error' in resolved) {
                    ignoradosInvalidos.push({
                        index,
                        personnel_id: item.personnel_id,
                        date_iso: item.date_iso,
                        motivo: resolved.error,
                    });
                    continue;
                }

                const check = evaluateScheduleConflicts({
                    person,
                    dateIso: item.date_iso,
                    category: item.tipo,
                    targetMode: resolved.mode,
                    shiftTypes: ctx.shiftTypes,
                    diariaTypes: ctx.diariaTypes,
                    pjesSchedules: ctx.pjesSchedules,
                    diariaSchedules: ctx.diariaSchedules,
                    scheduleBlocks: ctx.scheduleBlocks,
                    vacations,
                    absences,
                    roster: ctx.roster,
                    volunteers: ctx.volunteers,
                });

                if (check.hasConflicts && !permitir_conflitos_e_excesso_cota) {
                    bloqueadosPorConflito.push({
                        index,
                        policial: personLabel,
                        date_iso: item.date_iso,
                        tipo: item.tipo,
                        modalidade: resolved.mode.name,
                        gravado: false,
                        conflitos: check.conflicts,
                        avisos: check.warnings,
                    });
                    continue;
                }

                if (check.hasConflicts) {
                    alertasConflito.push({
                        index,
                        policial: personLabel,
                        date_iso: item.date_iso,
                        tipo: item.tipo,
                        modalidade: resolved.mode.name,
                        gravado: true,
                        conflitos: check.conflicts,
                        avisos: check.warnings,
                    });
                } else if (check.warnings.length > 0) {
                    avisosCnhOuLeves.push({
                        index,
                        policial: personLabel,
                        date_iso: item.date_iso,
                        avisos: check.warnings,
                    });
                }

                if (item.tipo === 'PJES') {
                    toWrite.pjes.push({
                        personnelId: person.id,
                        dateIso: item.date_iso,
                        shiftCode: resolved.codeOrId,
                    });
                    ctx.pjesSchedules = [
                        ...ctx.pjesSchedules.filter((s) => s.id !== docId),
                        {
                            id: docId,
                            personnel: person.id,
                            date_iso: item.date_iso,
                            shift_code: resolved.codeOrId.trim().toUpperCase(),
                        },
                    ];
                } else {
                    toWrite.diarias.push({
                        personnelId: person.id,
                        dateIso: item.date_iso,
                        diariaTypeId: resolved.codeOrId,
                    });
                    ctx.diariaSchedules = [
                        ...ctx.diariaSchedules.filter((d) => d.id !== docId),
                        {
                            id: docId,
                            personnel: person.id,
                            date_iso: item.date_iso,
                            diaria_type: resolved.codeOrId,
                        },
                    ];
                }
            }

            const totalToWrite =
                toWrite.pjes.length + toWrite.diarias.length + toWrite.blocks.length;
            const written =
                totalToWrite > 0
                    ? await store.applyBulkImport(toWrite)
                    : { pjesWritten: 0, diariasWritten: 0, blocksWritten: 0 };

            const gravadosTotal =
                written.pjesWritten + written.diariasWritten + written.blocksWritten;

            const resumo = {
                recebidos: itens.length,
                gravados_total: gravadosTotal,
                pjes_gravados: written.pjesWritten,
                diarias_gravadas: written.diariasWritten,
                bloqueios_x_gravados: written.blocksWritten,
                gravados_com_alerta_conflito: alertasConflito.length,
                bloqueados_por_conflito: bloqueadosPorConflito.length,
                avisos_leves: avisosCnhOuLeves.length,
                ignorados_invalidos: ignoradosInvalidos.length,
            };

            if (gravadosTotal > 0) {
                await store.recordAudit(
                    'bulk_import',
                    `${sortedMonths.join(',') || 'lote'}_${Date.now()}`,
                    'create',
                    null,
                    resumo,
                    motivo_lote ||
                        `Importação em lote via MCP (${gravadosTotal} gravados, ${alertasConflito.length} com alerta de conflito)`,
                    actor
                );
            }

            return okJson({
                status: 'LOTE_PROCESSADO',
                resumo,
                alertas_de_conflito_total: alertasConflito.length,
                alertas_de_conflito: alertasConflito.slice(0, 100),
                bloqueados_por_conflito: bloqueadosPorConflito.slice(0, 100),
                avisos_leves: avisosCnhOuLeves.slice(0, 50),
                ignorados_invalidos: ignoradosInvalidos.slice(0, 100),
                mensagem_operador:
                    alertasConflito.length > 0
                        ? `${gravadosTotal} lançamentos gravados com sucesso. Atenção: ${alertasConflito.length} item(ns) entraram com alerta de conflito ou cota excedida — confira e ajuste na Grade PJES / Conferência de Cotas no site.`
                        : `${gravadosTotal} lançamentos gravados em lote sem conflitos detectados.`,
            });
        }
    );
}
