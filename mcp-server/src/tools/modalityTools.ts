import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { McpDataStore } from '../domain/firestoreData.js';
import { normalizeText } from '../domain/search.js';
import {
    DiariaType,
    McpActorContext,
    ShiftType,
    normalizeDriverRequirement,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../types.js';
import { errResult, okJson, resolveModality } from './helpers.js';

const WEEKDAY_NAMES: Record<string, string> = {
    '0': 'Dom',
    '1': 'Seg',
    '2': 'Ter',
    '3': 'Qua',
    '4': 'Qui',
    '5': 'Sex',
    '6': 'Sáb',
};

function describeDriverRule(val: unknown): string {
    const req = normalizeDriverRequirement(val);
    if (req === 2) return 'Todos os integrantes devem ser motoristas';
    if (req === 1) return 'Pelo menos 1 motorista na guarnição';
    return 'Motorista não obrigatório';
}

function describeDaysMask(mask?: string): string[] {
    return String(mask || '0,1,2,3,4,5,6')
        .split(',')
        .map((d) => WEEKDAY_NAMES[d.trim()])
        .filter(Boolean);
}

function formatModalityOutput(m: ShiftType | DiariaType, categoria: 'PJES' | 'DIARIA') {
    return {
        id: m.id,
        month_iso: m.month_iso || '2026-12',
        categoria,
        name: m.name,
        abbreviation: m.abbreviation,
        start_time: m.start_time || (categoria === 'PJES' ? '07:00' : '00:00'),
        end_time: m.end_time || (categoria === 'PJES' ? '19:00' : '23:59'),
        color: m.color,
        personnel_count: m.personnel_count || 1,
        requires_driver: normalizeDriverRequirement(m.requires_driver),
        requires_driver_label: describeDriverRule(m.requires_driver),
        days_mask: m.days_mask || '0,1,2,3,4,5,6',
        dias_semana: describeDaysMask(m.days_mask),
        specific_days: m.specific_days || '',
        custom_quota_limit: m.custom_quota_limit || 0,
        target_group_mode: normalizeTargetGroupMode(m.target_group_mode),
        target_group: normalizeTargetGroup(m.target_group),
        target_service_titles: normalizeTargetServiceTitles(m.target_service_titles),
        ...(categoria === 'DIARIA' ? { value: (m as DiariaType).value || 180 } : {}),
    };
}

export function registerModalityReadTool(server: McpServer, store: McpDataStore) {
    server.registerTool(
        'consultar_modalidades',
        {
            title: 'Consultar Modalidades (PJES & Diárias)',
            description:
                'Lista todas as modalidades cadastradas de PJES e/ou Diárias/OPS com horários, siglas, vagas por turno, regra de motorista (0/1/2), dias ativos, grupo-alvo e valor (Diárias).',
            inputSchema: {
                categoria: z
                    .enum(['TODAS', 'PJES', 'DIARIA'])
                    .optional()
                    .default('TODAS')
                    .describe('Filtrar por categoria: TODAS, PJES ou DIARIA'),
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
                    .optional()
                    .describe('Mês de referência (YYYY-MM). Se omitido, retorna todas.'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ categoria, month_iso }) => {
            const [shiftTypes, diariaTypes] = await Promise.all([
                categoria === 'DIARIA' ? Promise.resolve([]) : store.getShiftTypes(month_iso),
                categoria === 'PJES' ? Promise.resolve([]) : store.getDiariaTypes(month_iso),
            ]);

            return okJson({
                ...(categoria !== 'DIARIA'
                    ? {
                          pjes_count: shiftTypes.length,
                          modalidades_pjes: shiftTypes.map((st) =>
                              formatModalityOutput(st, 'PJES')
                          ),
                      }
                    : {}),
                ...(categoria !== 'PJES'
                    ? {
                          diarias_count: diariaTypes.length,
                          modalidades_diarias: diariaTypes.map((dt) =>
                              formatModalityOutput(dt, 'DIARIA')
                          ),
                      }
                    : {}),
            });
        }
    );
}

export function registerModalityWriteTools(
    server: McpServer,
    store: McpDataStore,
    actor?: McpActorContext
) {
    server.registerTool(
        'criar_modalidade',
        {
            title: 'Criar Modalidade (PJES ou Diária)',
            description:
                'Cria uma nova modalidade de escala PJES ou Diária/OPS. Valida unicidade da sigla (abbreviation), horários HH:mm e regras de motorista/grupo-alvo. Registra auditoria individual em audit_logs.',
            inputSchema: {
                categoria: z
                    .enum(['PJES', 'DIARIA'])
                    .default('PJES')
                    .describe('PJES (padrão) ou DIARIA'),
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
                    .optional()
                    .describe('Mês de referência da modalidade (YYYY-MM). Se omitido, usa o mês atual.'),
                name: z.string().min(2).max(120).describe('Nome da modalidade (ex.: PATRULHA ESCOLAR)'),
                abbreviation: z
                    .string()
                    .min(1)
                    .max(12)
                    .describe('Sigla curta única usada na grade (ex.: PE, FI, FT, OPSA)'),
                start_time: z
                    .string()
                    .regex(/^\d{2}:\d{2}$/, 'Use HH:mm')
                    .optional()
                    .default('07:00'),
                end_time: z
                    .string()
                    .regex(/^\d{2}:\d{2}$/, 'Use HH:mm')
                    .optional()
                    .default('19:00'),
                color: z
                    .string()
                    .regex(/^#[0-9a-fA-F]{6}$/, 'Use cor hex como #4ec9b0')
                    .optional(),
                personnel_count: z
                    .number()
                    .int()
                    .min(1)
                    .max(200)
                    .optional()
                    .default(2)
                    .describe('Quantidade de PMs por turno'),
                requires_driver: z
                    .union([z.literal(0), z.literal(1), z.literal(2)])
                    .optional()
                    .default(0)
                    .describe('0 = não exige, 1 = pelo menos 1 motorista, 2 = todos motoristas'),
                days_mask: z
                    .string()
                    .optional()
                    .default('0,1,2,3,4,5,6')
                    .describe('Dias da semana ativos separados por vírgula (0=Dom..6=Sáb)'),
                specific_days: z
                    .string()
                    .optional()
                    .default('')
                    .describe('Dias específicos do mês separados por vírgula (opcional)'),
                custom_quota_limit: z
                    .number()
                    .int()
                    .min(0)
                    .max(100)
                    .optional()
                    .default(0)
                    .describe('Teto mensal de vagas/cotas da modalidade (0 = sem limite)'),
                target_group_mode: z
                    .enum(['NONE', 'PRIORITY', 'EXCLUSIVE'])
                    .optional()
                    .default('NONE'),
                target_group: z
                    .enum(['ALL', 'EXPEDIENTE', 'OPERACIONAL', 'OFICIAIS'])
                    .optional()
                    .default('ALL'),
                target_service_titles: z
                    .array(z.string())
                    .optional()
                    .default([])
                    .describe('Lista opcional de títulos de serviços ordinários-alvo'),
                value: z
                    .number()
                    .min(0)
                    .max(10000)
                    .optional()
                    .describe('Valor unitário (aplicável apenas quando categoria=DIARIA, padrão 180)'),
            },
        },
        async (args) => {
            const cleanAbbr = args.abbreviation.replace(/\s+/g, '').toUpperCase();
            const cleanName = args.name.trim().toUpperCase();
            const targetMonth =
                args.month_iso || new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 7);

            if (args.categoria === 'PJES') {
                const existing = await store.getShiftTypes(targetMonth);
                const dup = existing.find(
                    (st) => normalizeText(st.abbreviation) === normalizeText(cleanAbbr)
                );
                if (dup) {
                    return errResult(
                        `Já existe uma modalidade PJES com a sigla "${cleanAbbr}" (${dup.name}) em ${targetMonth}. Escolha outra sigla.`
                    );
                }

                const created = await store.createShiftType({
                    month_iso: targetMonth,
                    name: cleanName,
                    abbreviation: cleanAbbr,
                    start_time: args.start_time,
                    end_time: args.end_time,
                    color: args.color || '#4ec9b0',
                    personnel_count: args.personnel_count,
                    requires_driver: args.requires_driver,
                    days_mask: args.days_mask,
                    specific_days: args.specific_days,
                    custom_quota_limit: args.custom_quota_limit,
                    target_group_mode: args.target_group_mode,
                    target_group: args.target_group,
                    target_service_titles: args.target_service_titles,
                });

                await store.recordAudit(
                    'shift_types',
                    created.id,
                    'create',
                    null,
                    created,
                    'Modalidade PJES criada via MCP',
                    actor
                );

                return okJson({
                    status: 'MODALIDADE_CRIADA',
                    modalidade: formatModalityOutput(created, 'PJES'),
                });
            }

            const existingDiarias = await store.getDiariaTypes(targetMonth);
            const dup = existingDiarias.find(
                (dt) => normalizeText(dt.abbreviation) === normalizeText(cleanAbbr)
            );
            if (dup) {
                return errResult(
                    `Já existe uma modalidade de Diária com a sigla "${cleanAbbr}" (${dup.name}) em ${targetMonth}. Escolha outra sigla.`
                );
            }

            const created = await store.createDiariaType({
                month_iso: targetMonth,
                name: cleanName,
                abbreviation: cleanAbbr,
                start_time: args.start_time,
                end_time: args.end_time,
                color: args.color || '#f59e0b',
                value: args.value ?? 180,
                personnel_count: args.personnel_count,
                requires_driver: args.requires_driver,
                days_mask: args.days_mask,
                specific_days: args.specific_days,
                custom_quota_limit: args.custom_quota_limit,
                target_group_mode: args.target_group_mode,
                target_group: args.target_group,
                target_service_titles: args.target_service_titles,
            });

            await store.recordAudit(
                'diaria_types',
                created.id,
                'create',
                null,
                created,
                'Modalidade Diária criada via MCP',
                actor
            );

            return okJson({
                status: 'MODALIDADE_CRIADA',
                modalidade: formatModalityOutput(created, 'DIARIA'),
            });
        }
    );

    server.registerTool(
        'atualizar_modalidade',
        {
            title: 'Atualizar Modalidade (PJES ou Diária)',
            description:
                'Atualiza regras, horários, efetivo, exigência de CNH, dias ou grupo-alvo de uma modalidade PJES ou Diária existente. Não exclui modalidades.',
            inputSchema: {
                categoria: z.enum(['PJES', 'DIARIA']).default('PJES'),
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
                    .optional()
                    .describe('Mês de referência opcional (YYYY-MM)'),
                modalidade_codigo_ou_id: z
                    .string()
                    .min(1)
                    .describe('Sigla, nome ou ID da modalidade a atualizar'),
                name: z.string().min(2).max(120).optional(),
                abbreviation: z.string().min(1).max(12).optional(),
                start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm').optional(),
                end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm').optional(),
                color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use cor hex como #4ec9b0').optional(),
                personnel_count: z.number().int().min(1).max(200).optional(),
                requires_driver: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
                days_mask: z.string().optional(),
                specific_days: z.string().optional(),
                custom_quota_limit: z.number().int().min(0).max(100).optional(),
                target_group_mode: z.enum(['NONE', 'PRIORITY', 'EXCLUSIVE']).optional(),
                target_group: z.enum(['ALL', 'EXPEDIENTE', 'OPERACIONAL', 'OFICIAIS']).optional(),
                target_service_titles: z.array(z.string()).optional(),
                value: z.number().min(0).max(10000).optional(),
            },
        },
        async (args) => {
            const [shiftTypes, diariaTypes] = await Promise.all([
                store.getShiftTypes(args.month_iso),
                store.getDiariaTypes(args.month_iso),
            ]);
            const resolved = resolveModality(
                args.modalidade_codigo_ou_id,
                args.categoria,
                shiftTypes,
                diariaTypes
            );
            if ('error' in resolved) {
                return errResult(resolved.error, { modalidades_disponiveis: resolved.available });
            }

            const targetId = resolved.mode.id;
            const avisos: string[] = [];

            if (args.abbreviation !== undefined) {
                const newAbbr = args.abbreviation.replace(/\s+/g, '').toUpperCase();
                const list = args.categoria === 'PJES' ? shiftTypes : diariaTypes;
                const dup = list.find(
                    (m) =>
                        m.id !== targetId &&
                        normalizeText(m.abbreviation) === normalizeText(newAbbr)
                );
                if (dup) {
                    return errResult(
                        `Outra modalidade já usa a sigla "${newAbbr}" (${dup.name}).`
                    );
                }
                if (
                    args.categoria === 'PJES' &&
                    normalizeText(newAbbr) !== normalizeText(resolved.mode.abbreviation)
                ) {
                    avisos.push(
                        'A sigla PJES foi alterada; escalas já lançadas em meses anteriores mantêm a sigla antiga gravada.'
                    );
                }
            }

            const patch: Record<string, any> = {};
            if (args.name !== undefined) patch.name = args.name.trim().toUpperCase();
            if (args.abbreviation !== undefined) {
                patch.abbreviation = args.abbreviation.replace(/\s+/g, '').toUpperCase();
            }
            if (args.start_time !== undefined) patch.start_time = args.start_time;
            if (args.end_time !== undefined) patch.end_time = args.end_time;
            if (args.color !== undefined) patch.color = args.color;
            if (args.personnel_count !== undefined) patch.personnel_count = args.personnel_count;
            if (args.requires_driver !== undefined) patch.requires_driver = args.requires_driver;
            if (args.days_mask !== undefined) patch.days_mask = args.days_mask;
            if (args.specific_days !== undefined) patch.specific_days = args.specific_days;
            if (args.custom_quota_limit !== undefined) {
                patch.custom_quota_limit = args.custom_quota_limit;
            }
            if (args.target_group_mode !== undefined) {
                patch.target_group_mode = args.target_group_mode;
            }
            if (args.target_group !== undefined) patch.target_group = args.target_group;
            if (args.target_service_titles !== undefined) {
                patch.target_service_titles = args.target_service_titles;
            }
            if (args.categoria === 'DIARIA' && args.value !== undefined) {
                patch.value = args.value;
            }

            if (Object.keys(patch).length === 0) {
                return errResult('Nenhum campo informado para atualização.');
            }

            if (args.categoria === 'PJES') {
                const updated = await store.updateShiftType(targetId, patch);
                if (!updated) return errResult('Modalidade PJES não encontrada para atualização.');
                await store.recordAudit(
                    'shift_types',
                    targetId,
                    'update',
                    updated.before,
                    updated.after,
                    'Modalidade PJES atualizada via MCP',
                    actor
                );
                return okJson({
                    status: 'MODALIDADE_ATUALIZADA',
                    modalidade: formatModalityOutput(updated.after, 'PJES'),
                    avisos,
                });
            }

            const updated = await store.updateDiariaType(targetId, patch);
            if (!updated) return errResult('Modalidade de Diária não encontrada para atualização.');
            await store.recordAudit(
                'diaria_types',
                targetId,
                'update',
                updated.before,
                updated.after,
                'Modalidade Diária atualizada via MCP',
                actor
            );
            return okJson({
                status: 'MODALIDADE_ATUALIZADA',
                modalidade: formatModalityOutput(updated.after, 'DIARIA'),
                avisos,
            });
        }
    );
}
