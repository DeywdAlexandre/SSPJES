import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { evaluateScheduleConflicts } from '../domain/conflicts.js';
import { McpDataStore } from '../domain/firestoreData.js';
import { McpActorContext } from '../types.js';
import {
    errResult,
    findPersonOrError,
    isValidDateIso,
    okJson,
    resolveModality,
} from './helpers.js';

export function registerWriteTools(
    server: McpServer,
    store: McpDataStore,
    actor?: McpActorContext
) {
    const audit = (
        collectionName: string,
        recordId: string,
        action: 'create' | 'update' | 'delete',
        oldData: unknown,
        newData: unknown,
        note?: string
    ) => store.recordAudit(collectionName, recordId, action, oldData, newData, note, actor);
    server.registerTool(
        'escalar_policial_pjes_ou_diaria',
        {
            title: 'Escalar Policial (PJES ou Diária)',
            description:
                'Escala um policial em uma modalidade de PJES ou Diária/OPS em uma data (YYYY-MM-DD). Verifica férias, afastamentos, escala ordinária, permutas/bloqueios, cota e exigência de CNH. Bloqueia automaticamente se houver conflito, permitindo sobrescrever com force=true se o usuário mandar explicitamente. Grava log em audit_logs.',
            inputSchema: {
                personnel_id: z.string().min(1).describe('ID do policial'),
                date_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD')
                    .describe('Data da escala (YYYY-MM-DD)'),
                categoria: z.enum(['PJES', 'DIARIA']).describe('PJES ou DIARIA'),
                modalidade_codigo_ou_id: z
                    .string()
                    .min(1)
                    .describe('Abreviação (ex.: FI, OPSA), nome ou ID da modalidade'),
                force: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Se true, ignora conflitos detectados (usar somente quando autorizado pelo usuário)'),
                motivo: z.string().optional().describe('Motivo/observação para registro em auditoria'),
            },
        },
        async ({
            personnel_id,
            date_iso,
            categoria,
            modalidade_codigo_ou_id,
            force,
            motivo,
        }) => {
            if (!isValidDateIso(date_iso)) {
                return errResult(`Data inválida: "${date_iso}".`);
            }

            const found = await findPersonOrError(store, personnel_id);
            if ('error' in found) return found.error;
            const { person } = found;

            const monthIso = date_iso.slice(0, 7);
            const [year, month] = monthIso.split('-').map(Number);
            const [shiftTypes, diariaTypes, roster, slice] = await Promise.all([
                store.getShiftTypes(monthIso),
                store.getDiariaTypes(monthIso),
                store.getRosterByMonth(monthIso),
                store.getPersonMonthScheduleSlice(person.id, monthIso),
            ]);

            const resolved = resolveModality(
                modalidade_codigo_ou_id,
                categoria,
                shiftTypes,
                diariaTypes
            );
            if ('error' in resolved) {
                return errResult(resolved.error, { modalidades_disponiveis: resolved.available });
            }

            const pjesSchedules = slice.pjesSchedules;
            const diariaSchedules = slice.diariaSchedules;

            const check = evaluateScheduleConflicts({
                person,
                dateIso: date_iso,
                category: categoria,
                targetMode: resolved.mode,
                shiftTypes,
                diariaTypes,
                pjesSchedules,
                diariaSchedules,
                scheduleBlocks: slice.scheduleBlocks,
                vacations: slice.onVacation
                    ? [{ id: `${year}_${month}_${person.id}`, personnel_id: person.id, year, month }]
                    : [],
                absences: slice.absences,
                roster,
                volunteers: slice.volunteerDoc ? [slice.volunteerDoc] : [],
            });

            if (check.hasConflicts && !force) {
                return okJson({
                    status: 'BLOQUEADO_POR_CONFLITO',
                    mensagem:
                        'Escalação bloqueada pelos guardrails. Se o operador confirmar explicitamente que deseja sobrescrever, chame novamente com force=true.',
                    policial: `${person.rank} ${person.war_name} (${person.id_number})`,
                    date_iso,
                    categoria,
                    modalidade: resolved.mode.name,
                    conflitos: check.conflicts,
                    avisos: check.warnings,
                });
            }

            if (categoria === 'PJES') {
                const prev =
                    pjesSchedules.find(
                        (s) => s.personnel === person.id && s.date_iso === date_iso
                    ) || null;
                const created = await store.setPjesSchedule(
                    person.id,
                    date_iso,
                    resolved.codeOrId
                );
                await audit(
                    'schedules',
                    created.id,
                    prev ? 'update' : 'create',
                    prev,
                    created,
                    motivo || (force && check.hasConflicts ? 'Escalação forçada via MCP' : undefined)
                );

                return okJson({
                    status: 'ESCALADO',
                    categoria: 'PJES',
                    policial: `${person.rank} ${person.war_name}`,
                    date_iso,
                    modalidade: {
                        abbreviation: resolved.mode.abbreviation,
                        name: resolved.mode.name,
                    },
                    forcado_com_conflitos: force && check.hasConflicts,
                    conflitos_ignorados: force ? check.conflicts : [],
                    avisos: check.warnings,
                    registro: created,
                });
            }

            const prev =
                diariaSchedules.find(
                    (d) => d.personnel === person.id && d.date_iso === date_iso
                ) || null;
            const created = await store.setDiariaSchedule(
                person.id,
                date_iso,
                resolved.codeOrId
            );
            await audit(
                'diaria_schedules',
                created.id,
                prev ? 'update' : 'create',
                prev,
                created,
                motivo || (force && check.hasConflicts ? 'Escalação forçada via MCP' : undefined)
            );

            return okJson({
                status: 'ESCALADO',
                categoria: 'DIARIA',
                policial: `${person.rank} ${person.war_name}`,
                date_iso,
                modalidade: {
                    id: resolved.mode.id,
                    abbreviation: resolved.mode.abbreviation,
                    name: resolved.mode.name,
                },
                forcado_com_conflitos: force && check.hasConflicts,
                conflitos_ignorados: force ? check.conflicts : [],
                avisos: check.warnings,
                registro: created,
            });
        }
    );

    server.registerTool(
        'mover_ou_trocar_escala',
        {
            title: 'Mover ou Trocar Escala',
            description:
                'Move a escala de um policial da data_origem para data_destino (acao="MOVER") ou troca dois policiais entre data_origem e data_destino (acao="TROCAR"). Valida conflitos antes de gravar.',
            inputSchema: {
                acao: z.enum(['MOVER', 'TROCAR']).describe('MOVER um policial de data ou TROCAR dois policiais'),
                categoria: z.enum(['PJES', 'DIARIA']).describe('PJES ou DIARIA'),
                personnel_id: z.string().min(1).describe('ID do policial principal'),
                data_origem: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Data de origem (YYYY-MM-DD)'),
                data_destino: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Data de destino (YYYY-MM-DD)'),
                modalidade_destino: z
                    .string()
                    .optional()
                    .describe('Opcional em MOVER: muda para outra modalidade no destino'),
                outro_personnel_id: z
                    .string()
                    .optional()
                    .describe('Obrigatório quando acao="TROCAR": ID do segundo policial na data_destino'),
                force: z.boolean().optional().default(false),
                motivo: z.string().optional(),
            },
        },
        async ({
            acao,
            categoria,
            personnel_id,
            data_origem,
            data_destino,
            modalidade_destino,
            outro_personnel_id,
            force,
            motivo,
        }) => {
            if (!isValidDateIso(data_origem) || !isValidDateIso(data_destino)) {
                return errResult('data_origem ou data_destino inválida. Use YYYY-MM-DD.');
            }
            if (acao === 'TROCAR' && !outro_personnel_id) {
                return errResult('Para acao="TROCAR", informe outro_personnel_id.');
            }

            const p1Res = await findPersonOrError(store, personnel_id);
            if ('error' in p1Res) return p1Res.error;
            const p1 = p1Res.person;

            let p2 = null;
            if (acao === 'TROCAR' && outro_personnel_id) {
                const p2Res = await findPersonOrError(store, outro_personnel_id);
                if ('error' in p2Res) return p2Res.error;
                p2 = p2Res.person;
            }

            const monthOrig = data_origem.slice(0, 7);
            const monthDest = data_destino.slice(0, 7);
            const [origYear, origMonth] = monthOrig.split('-').map(Number);
            const [destYear, destMonth] = monthDest.split('-').map(Number);

            const [
                shiftTypes,
                diariaTypes,
                rosterOrig,
                rosterDest,
                p1OrigSlice,
                p1DestSlice,
                p2OrigSlice,
                p2DestSlice,
            ] = await Promise.all([
                store.getShiftTypes(monthDest),
                store.getDiariaTypes(monthDest),
                store.getRosterByMonth(monthOrig),
                monthOrig === monthDest
                    ? Promise.resolve(null)
                    : store.getRosterByMonth(monthDest),
                store.getPersonMonthScheduleSlice(p1.id, monthOrig),
                monthOrig === monthDest
                    ? Promise.resolve(null)
                    : store.getPersonMonthScheduleSlice(p1.id, monthDest),
                p2 ? store.getPersonMonthScheduleSlice(p2.id, monthOrig) : Promise.resolve(null),
                p2 && monthOrig !== monthDest
                    ? store.getPersonMonthScheduleSlice(p2.id, monthDest)
                    : Promise.resolve(null),
            ]);

            const effRosterDest = rosterOrig && monthOrig === monthDest ? rosterOrig : rosterDest;
            const effP1DestSlice = p1DestSlice ?? p1OrigSlice;
            const effP2DestSlice = p2DestSlice ?? p2OrigSlice;

            const toVacations = (onVac: boolean, pid: string, y: number, m: number) =>
                onVac ? [{ id: `${y}_${m}_${pid}`, personnel_id: pid, year: y, month: m }] : [];

            if (categoria === 'PJES') {
                const src1 = p1OrigSlice.pjesSchedules.find(
                    (s) => s.personnel === p1.id && s.date_iso === data_origem
                );
                if (!src1) {
                    return errResult(
                        `${p1.rank} ${p1.war_name} não possui escala PJES em ${data_origem}.`
                    );
                }

                const destCode1 = modalidade_destino || src1.shift_code;
                const mod1Res = resolveModality(destCode1, 'PJES', shiftTypes, diariaTypes);
                if ('error' in mod1Res) {
                    return errResult(mod1Res.error, { modalidades_disponiveis: mod1Res.available });
                }

                // Ao mover para outro dia no mesmo mês, remove virtualmente a origem para não contar cota em dobro
                const simulatedPjesDest1 = effP1DestSlice.pjesSchedules.filter(
                    (s) => !(s.personnel === p1.id && s.date_iso === data_origem)
                );

                const check1 = evaluateScheduleConflicts({
                    person: p1,
                    dateIso: data_destino,
                    category: 'PJES',
                    targetMode: mod1Res.mode,
                    shiftTypes,
                    diariaTypes,
                    pjesSchedules: simulatedPjesDest1,
                    diariaSchedules: effP1DestSlice.diariaSchedules,
                    scheduleBlocks: effP1DestSlice.scheduleBlocks,
                    vacations: toVacations(effP1DestSlice.onVacation, p1.id, destYear, destMonth),
                    absences: effP1DestSlice.absences,
                    roster: effRosterDest,
                    volunteers: effP1DestSlice.volunteerDoc ? [effP1DestSlice.volunteerDoc] : [],
                });

                if (acao === 'MOVER') {
                    if (check1.hasConflicts && !force) {
                        return okJson({
                            status: 'BLOQUEADO_POR_CONFLITO',
                            acao: 'MOVER',
                            policial: `${p1.rank} ${p1.war_name}`,
                            data_origem,
                            data_destino,
                            conflitos: check1.conflicts,
                            avisos: check1.warnings,
                        });
                    }

                    await store.deletePjesSchedule(p1.id, data_origem);
                    const created = await store.setPjesSchedule(
                        p1.id,
                        data_destino,
                        mod1Res.codeOrId
                    );
                    await audit(
                        'schedules',
                        `${p1.id}_${data_origem}->${data_destino}`,
                        'update',
                        src1,
                        created,
                        motivo || `Movido de ${data_origem} para ${data_destino} via MCP`
                    );

                    return okJson({
                        status: 'MOVIDO',
                        categoria: 'PJES',
                        policial: `${p1.rank} ${p1.war_name}`,
                        de: { date_iso: data_origem, shift_code: src1.shift_code },
                        para: created,
                        avisos: check1.warnings,
                    });
                }

                // TROCAR (PJES)
                if (!p2 || !p2OrigSlice || !effP2DestSlice) {
                    return errResult('Segundo policial inválido.');
                }
                const src2 = effP2DestSlice.pjesSchedules.find(
                    (s) => s.personnel === p2.id && s.date_iso === data_destino
                );
                if (!src2) {
                    return errResult(
                        `${p2.rank} ${p2.war_name} não possui escala PJES em ${data_destino} para trocar.`
                    );
                }
                const mod2Res = resolveModality(src2.shift_code, 'PJES', shiftTypes, diariaTypes);
                if ('error' in mod2Res) {
                    return errResult(mod2Res.error);
                }

                const simulatedPjesOrig2 = p2OrigSlice.pjesSchedules.filter(
                    (s) => !(s.personnel === p2.id && s.date_iso === data_destino)
                );

                const check2 = evaluateScheduleConflicts({
                    person: p2,
                    dateIso: data_origem,
                    category: 'PJES',
                    targetMode: mod2Res.mode,
                    shiftTypes,
                    diariaTypes,
                    pjesSchedules: simulatedPjesOrig2,
                    diariaSchedules: p2OrigSlice.diariaSchedules,
                    scheduleBlocks: p2OrigSlice.scheduleBlocks,
                    vacations: toVacations(p2OrigSlice.onVacation, p2.id, origYear, origMonth),
                    absences: p2OrigSlice.absences,
                    roster: rosterOrig,
                    volunteers: p2OrigSlice.volunteerDoc ? [p2OrigSlice.volunteerDoc] : [],
                });

                if ((check1.hasConflicts || check2.hasConflicts) && !force) {
                    return okJson({
                        status: 'BLOQUEADO_POR_CONFLITO',
                        acao: 'TROCAR',
                        conflitos_p1: check1.conflicts,
                        conflitos_p2: check2.conflicts,
                        avisos: [...check1.warnings, ...check2.warnings],
                    });
                }

                await Promise.all([
                    store.deletePjesSchedule(p1.id, data_origem),
                    store.deletePjesSchedule(p2.id, data_destino),
                ]);
                const [new1, new2] = await Promise.all([
                    store.setPjesSchedule(p1.id, data_destino, mod1Res.codeOrId),
                    store.setPjesSchedule(p2.id, data_origem, mod2Res.codeOrId),
                ]);
                await audit(
                    'schedules',
                    `${p1.id}_${data_origem}_SWAP_${p2.id}_${data_destino}`,
                    'update',
                    { src1, src2 },
                    { new1, new2 },
                    motivo || 'Troca entre policiais via MCP'
                );

                return okJson({
                    status: 'TROCADO',
                    categoria: 'PJES',
                    novos_registros: [new1, new2],
                });
            }

            // DIARIA
            const src1 = p1OrigSlice.diariaSchedules.find(
                (d) => d.personnel === p1.id && d.date_iso === data_origem
            );
            if (!src1) {
                return errResult(
                    `${p1.rank} ${p1.war_name} não possui Diária/OPS em ${data_origem}.`
                );
            }

            const destId1 = modalidade_destino || src1.diaria_type;
            const mod1Res = resolveModality(destId1, 'DIARIA', shiftTypes, diariaTypes);
            if ('error' in mod1Res) {
                return errResult(mod1Res.error, { modalidades_disponiveis: mod1Res.available });
            }

            const simulatedDiariaDest1 = effP1DestSlice.diariaSchedules.filter(
                (d) => !(d.personnel === p1.id && d.date_iso === data_origem)
            );

            const check1 = evaluateScheduleConflicts({
                person: p1,
                dateIso: data_destino,
                category: 'DIARIA',
                targetMode: mod1Res.mode,
                shiftTypes,
                diariaTypes,
                pjesSchedules: effP1DestSlice.pjesSchedules,
                diariaSchedules: simulatedDiariaDest1,
                scheduleBlocks: effP1DestSlice.scheduleBlocks,
                vacations: toVacations(effP1DestSlice.onVacation, p1.id, destYear, destMonth),
                absences: effP1DestSlice.absences,
                roster: effRosterDest,
                volunteers: effP1DestSlice.volunteerDoc ? [effP1DestSlice.volunteerDoc] : [],
            });

            if (acao === 'MOVER') {
                if (check1.hasConflicts && !force) {
                    return okJson({
                        status: 'BLOQUEADO_POR_CONFLITO',
                        acao: 'MOVER',
                        policial: `${p1.rank} ${p1.war_name}`,
                        data_origem,
                        data_destino,
                        conflitos: check1.conflicts,
                        avisos: check1.warnings,
                    });
                }
                await store.deleteDiariaSchedule(p1.id, data_origem);
                const created = await store.setDiariaSchedule(
                    p1.id,
                    data_destino,
                    mod1Res.codeOrId
                );
                await audit(
                    'diaria_schedules',
                    `${p1.id}_${data_origem}->${data_destino}`,
                    'update',
                    src1,
                    created,
                    motivo || `Diária movida de ${data_origem} para ${data_destino} via MCP`
                );
                return okJson({
                    status: 'MOVIDO',
                    categoria: 'DIARIA',
                    policial: `${p1.rank} ${p1.war_name}`,
                    de: src1,
                    para: created,
                });
            }

            if (!p2 || !p2OrigSlice || !effP2DestSlice) {
                return errResult('Segundo policial inválido.');
            }
            const src2 = effP2DestSlice.diariaSchedules.find(
                (d) => d.personnel === p2.id && d.date_iso === data_destino
            );
            if (!src2) {
                return errResult(
                    `${p2.rank} ${p2.war_name} não possui Diária/OPS em ${data_destino} para trocar.`
                );
            }
            const mod2Res = resolveModality(src2.diaria_type, 'DIARIA', shiftTypes, diariaTypes);
            if ('error' in mod2Res) {
                return errResult(mod2Res.error);
            }

            const simulatedDiariaOrig2 = p2OrigSlice.diariaSchedules.filter(
                (d) => !(d.personnel === p2.id && d.date_iso === data_destino)
            );
            const check2 = evaluateScheduleConflicts({
                person: p2,
                dateIso: data_origem,
                category: 'DIARIA',
                targetMode: mod2Res.mode,
                shiftTypes,
                diariaTypes,
                pjesSchedules: p2OrigSlice.pjesSchedules,
                diariaSchedules: simulatedDiariaOrig2,
                scheduleBlocks: p2OrigSlice.scheduleBlocks,
                vacations: toVacations(p2OrigSlice.onVacation, p2.id, origYear, origMonth),
                absences: p2OrigSlice.absences,
                roster: rosterOrig,
                volunteers: p2OrigSlice.volunteerDoc ? [p2OrigSlice.volunteerDoc] : [],
            });

            if ((check1.hasConflicts || check2.hasConflicts) && !force) {
                return okJson({
                    status: 'BLOQUEADO_POR_CONFLITO',
                    acao: 'TROCAR',
                    conflitos_p1: check1.conflicts,
                    conflitos_p2: check2.conflicts,
                    avisos: [...check1.warnings, ...check2.warnings],
                });
            }

            await Promise.all([
                store.deleteDiariaSchedule(p1.id, data_origem),
                store.deleteDiariaSchedule(p2.id, data_destino),
            ]);
            const [new1, new2] = await Promise.all([
                store.setDiariaSchedule(p1.id, data_destino, mod1Res.codeOrId),
                store.setDiariaSchedule(p2.id, data_origem, mod2Res.codeOrId),
            ]);
            await audit(
                'diaria_schedules',
                `${p1.id}_${data_origem}_SWAP_${p2.id}_${data_destino}`,
                'update',
                { src1, src2 },
                { new1, new2 },
                motivo || 'Troca de Diária entre policiais via MCP'
            );

            return okJson({
                status: 'TROCADO',
                categoria: 'DIARIA',
                novos_registros: [new1, new2],
            });
        }
    );

    server.registerTool(
        'remover_escala_pjes_ou_diaria',
        {
            title: 'Remover Escala (PJES ou Diária)',
            description:
                'Remove a escala de PJES, Diária/OPS ou ambas de um policial em determinada data (YYYY-MM-DD) e registra auditoria.',
            inputSchema: {
                personnel_id: z.string().min(1),
                date_iso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                categoria: z.enum(['PJES', 'DIARIA', 'AMBAS']).default('AMBAS'),
                motivo: z.string().optional(),
            },
        },
        async ({ personnel_id, date_iso, categoria, motivo }) => {
            if (!isValidDateIso(date_iso)) {
                return errResult(`Data inválida: "${date_iso}".`);
            }
            const found = await findPersonOrError(store, personnel_id);
            if ('error' in found) return found.error;
            const { person } = found;

            const removed: Record<string, unknown> = {};

            if (categoria === 'PJES' || categoria === 'AMBAS') {
                const prev = await store.deletePjesSchedule(person.id, date_iso);
                if (prev) {
                    removed.pjes = prev;
                    await audit(
                        'schedules',
                        prev.id,
                        'delete',
                        prev,
                        null,
                        motivo || 'Remoção de PJES via MCP'
                    );
                }
            }

            if (categoria === 'DIARIA' || categoria === 'AMBAS') {
                const prev = await store.deleteDiariaSchedule(person.id, date_iso);
                if (prev) {
                    removed.diaria = prev;
                    await audit(
                        'diaria_schedules',
                        prev.id,
                        'delete',
                        prev,
                        null,
                        motivo || 'Remoção de Diária via MCP'
                    );
                }
            }

            if (Object.keys(removed).length === 0) {
                return okJson({
                    status: 'NADA_A_REMOVER',
                    mensagem: `${person.rank} ${person.war_name} não tinha escala em ${date_iso} na categoria ${categoria}.`,
                });
            }

            return okJson({
                status: 'REMOVIDO',
                policial: `${person.rank} ${person.war_name}`,
                date_iso,
                removidos: removed,
            });
        }
    );

    server.registerTool(
        'gerenciar_bloqueio_permuta',
        {
            title: 'Marcar ou Remover Bloqueio/Permuta',
            description:
                'Marca ou remove o "X" de bloqueio ou permuta na grade de PJES/Diárias para um policial em uma data específica.',
            inputSchema: {
                acao: z.enum(['MARCAR', 'REMOVER']),
                personnel_id: z.string().min(1),
                date_iso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                reason: z
                    .enum([
                        'BLOQUEIO_MANUAL',
                        'PERMUTA_ENTRA',
                        'PERMUTA_SAI',
                        'INDISPONIVEL_PM',
                    ])
                    .optional()
                    .default('BLOQUEIO_MANUAL'),
                note: z.string().max(300).optional(),
            },
        },
        async ({ acao, personnel_id, date_iso, reason, note }) => {
            if (!isValidDateIso(date_iso)) {
                return errResult(`Data inválida: "${date_iso}".`);
            }
            const found = await findPersonOrError(store, personnel_id);
            if ('error' in found) return found.error;
            const { person } = found;

            if (acao === 'REMOVER') {
                const prev = await store.deleteScheduleBlock(person.id, date_iso);
                if (!prev) {
                    return okJson({
                        status: 'NADA_A_REMOVER',
                        mensagem: 'Não havia bloqueio/permuta nesta data.',
                    });
                }
                await audit('schedule_blocks', prev.id, 'delete', prev, null);
                return okJson({
                    status: 'BLOQUEIO_REMOVIDO',
                    policial: `${person.rank} ${person.war_name}`,
                    date_iso,
                    removido: prev,
                });
            }

            const monthIso = date_iso.slice(0, 7);
            const slice = await store.getPersonMonthScheduleSlice(person.id, monthIso);
            const existingPjes = slice.pjesSchedules.find(
                (s) => s.personnel === person.id && s.date_iso === date_iso
            );
            const existingDiaria = slice.diariaSchedules.find(
                (d) => d.personnel === person.id && d.date_iso === date_iso
            );

            const saved = await store.setScheduleBlock(
                person.id,
                date_iso,
                reason,
                note || null
            );
            await audit('schedule_blocks', saved.id, 'update', null, saved);

            const avisos: string[] = [];
            if (existingPjes) {
                avisos.push(
                    `Atenção: o policial já estava escalado no PJES (${existingPjes.shift_code}) neste dia.`
                );
            }
            if (existingDiaria) {
                avisos.push(
                    `Atenção: o policial já possui Diária (${existingDiaria.diaria_type}) neste dia.`
                );
            }

            return okJson({
                status: 'BLOQUEIO_MARCADO',
                policial: `${person.rank} ${person.war_name}`,
                bloqueio: saved,
                avisos,
            });
        }
    );

    server.registerTool(
        'ajustar_cota_voluntario',
        {
            title: 'Ajustar Voluntariado e Cotas',
            description:
                'Ativa/desativa voluntariado e ajusta a quantidade de cotas de PJES ou Diárias/OPS de um policial para determinado mês (YYYY-MM).',
            inputSchema: {
                personnel_id: z.string().min(1),
                month_iso: z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM'),
                is_volunteer: z.boolean().optional(),
                quota_limit: z.number().int().min(0).max(100).optional(),
                is_diaria_volunteer: z.boolean().optional(),
                diaria_quota_limit: z.number().int().min(0).max(100).optional(),
            },
        },
        async ({
            personnel_id,
            month_iso,
            is_volunteer,
            quota_limit,
            is_diaria_volunteer,
            diaria_quota_limit,
        }) => {
            const found = await findPersonOrError(store, personnel_id);
            if ('error' in found) return found.error;
            const { person } = found;

            const { before, after } = await store.upsertVolunteer(
                person.id,
                month_iso,
                {
                    is_volunteer,
                    quota_limit,
                    is_diaria_volunteer,
                    diaria_quota_limit,
                },
                person
            );

            await audit(
                'pjes_volunteers',
                after.id,
                before ? 'update' : 'create',
                before,
                after
            );

            return okJson({
                status: 'COTA_ATUALIZADA',
                policial: `${person.rank} ${person.war_name}`,
                month_iso,
                antes: before,
                depois: after,
            });
        }
    );
}
