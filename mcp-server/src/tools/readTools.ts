import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
    evaluateStatusObsRestriction,
    isCnhExpiredOn,
    parseRosterForMonth,
} from '../domain/conflicts.js';
import { McpDataStore } from '../domain/firestoreData.js';
import { searchPersonnel } from '../domain/search.js';
import { getRankWeight, normalizeDriverRequirement } from '../types.js';
import { errResult, findPersonOrError, isValidDateIso, okJson } from './helpers.js';

export function registerReadTools(server: McpServer, store: McpDataStore) {
    server.registerTool(
        'buscar_policial',
        {
            title: 'Buscar Policial',
            description:
                'Busca policiais no efetivo da 9ª CIPM (orgânico e externo) por nome de guerra, nome completo, apelido aproximado (ex.: "Deivid" acha "DEYWD", "Zé" acha "JOSÉ") ou matrícula. Retorna dados completos incluindo telefone, CNH, BI de designação, CCVE e status P1.',
            inputSchema: {
                query: z
                    .string()
                    .describe('Nome de guerra, nome completo, apelido ou matrícula (vazio lista os primeiros por antiguidade)'),
                incluir_externos: z
                    .boolean()
                    .optional()
                    .default(true)
                    .describe('Incluir policiais externos de outras OMEs (padrão: true)'),
                limite: z
                    .number()
                    .int()
                    .min(1)
                    .max(50)
                    .optional()
                    .default(15)
                    .describe('Máximo de resultados (1 a 50)'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ query, incluir_externos, limite }) => {
            const all = await store.getAllPersonnel(incluir_externos);
            const hits = searchPersonnel(query, all, limite);

            return okJson({
                total_encontrados: hits.length,
                resultados: hits.map((h) => ({
                    personnel_id: h.person.id,
                    rank: h.person.rank,
                    war_name: h.person.war_name,
                    full_name: h.person.full_name,
                    matricula: h.person.id_number,
                    role: h.person.role,
                    phone: h.person.phone,
                    is_external: Boolean(h.person.is_external),
                    origin_ome: h.person.origin_ome || (h.person.is_external ? 'EXTERNA' : '9ª CIPM'),
                    current_status: h.person.current_status,
                    status_start_date: h.person.status_start_date,
                    status_end_date: h.person.status_end_date,
                    status_obs: h.person.status_obs,
                    is_driver: Boolean(h.person.is_driver),
                    cnh_number: h.person.cnh_number,
                    cnh_category: h.person.cnh_category,
                    cnh_validity: h.person.cnh_validity,
                    driver_bi_designation: h.person.driver_bi_designation || null,
                    ccve_status: h.person.ccve_status || null,
                    ccve_validity: h.person.ccve_validity || null,
                    notes: h.person.notes || null,
                    match_reason: h.matchReason,
                    match_score: h.score,
                })),
            });
        }
    );

    server.registerTool(
        'consultar_escala_policial',
        {
            title: 'Consultar Escala Mensal do Policial',
            description:
                'Retorna o raio-X completo de um policial em determinado mês (YYYY-MM): dados funcionais, férias, afastamentos, serviços na escala ordinária, permutas/bloqueios, escalas de PJES, escalas de Diárias/OPS, saldo de cotas e viatura titular vinculada.',
            inputSchema: {
                personnel_id: z.string().min(1).describe('ID do policial (obtido via buscar_policial)'),
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
                    .describe('Mês de referência no formato YYYY-MM (ex.: 2026-12)'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ personnel_id, month_iso }) => {
            const found = await findPersonOrError(store, personnel_id);
            if ('error' in found) return found.error;
            const { person } = found;

            const [year, month] = month_iso.split('-').map(Number);
            const [
                vacations,
                absences,
                roster,
                shiftTypes,
                diariaTypes,
                pjesSchedules,
                diariaSchedules,
                blocks,
                volunteers,
                vehicles,
            ] = await Promise.all([
                store.getVacations(),
                store.getAbsences(),
                store.getRosterByMonth(month_iso),
                store.getShiftTypes(),
                store.getDiariaTypes(),
                store.getSchedulesByMonth(month_iso),
                store.getDiariaSchedulesByMonth(month_iso),
                store.getScheduleBlocksByMonth(month_iso),
                store.getVolunteersByMonth(month_iso),
                store.getVehicles(),
            ]);

            const parsedRoster = parseRosterForMonth(roster);
            const monthStart = `${month_iso}-01`;
            const monthEnd = `${month_iso}-31`;

            const onVacation = vacations.some(
                (v) => v.personnel_id === person.id && v.year === year && v.month === month
            );
            const personAbsences = absences.filter(
                (a) =>
                    a.personnel_id === person.id &&
                    a.start_date <= monthEnd &&
                    (!a.end_date || a.end_date >= monthStart)
            );

            const shiftTypeByAbbr = new Map(
                shiftTypes.map((st) => [st.abbreviation.toUpperCase(), st])
            );
            const diariaTypeById = new Map(diariaTypes.map((dt) => [dt.id, dt]));

            const myPjes = pjesSchedules
                .filter((s) => s.personnel === person.id)
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((s) => {
                    const st = shiftTypeByAbbr.get(s.shift_code.toUpperCase());
                    return {
                        date_iso: s.date_iso,
                        day: Number(s.date_iso.slice(8, 10)),
                        shift_code: s.shift_code,
                        modality_name: st?.name || s.shift_code,
                        time: st ? `${st.start_time}-${st.end_time}` : null,
                    };
                });

            const myDiarias = diariaSchedules
                .filter((d) => d.personnel === person.id)
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((d) => {
                    const dt = diariaTypeById.get(d.diaria_type);
                    return {
                        date_iso: d.date_iso,
                        day: Number(d.date_iso.slice(8, 10)),
                        diaria_type_id: d.diaria_type,
                        abbreviation: dt?.abbreviation || d.diaria_type,
                        modality_name: dt?.name || d.diaria_type,
                        time: dt ? `${dt.start_time || '00:00'}-${dt.end_time || '23:59'}` : null,
                    };
                });

            const myBlocks = blocks
                .filter((b) => b.personnel_id === person.id)
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((b) => ({
                    date_iso: b.date_iso,
                    day: Number(b.date_iso.slice(8, 10)),
                    reason: b.reason,
                    source: b.source,
                    note: b.note,
                }));

            const ordinaryDays: Array<{
                day: number;
                date_iso: string;
                services: Array<{ type: string; title: string; shift_time: string }>;
            }> = [];
            for (let d = 1; d <= 31; d++) {
                const entries = parsedRoster.ordinaryEntriesByPersonDay[`${person.id}-${d}`];
                if (entries && entries.length > 0) {
                    ordinaryDays.push({
                        day: d,
                        date_iso: `${month_iso}-${String(d).padStart(2, '0')}`,
                        services: entries,
                    });
                }
            }

            const vol = volunteers.find((v) => v.personnel === person.id);
            const pjesIsVol = vol ? Boolean(vol.is_volunteer) : Boolean(person.is_volunteer);
            const pjesQuota = vol ? vol.quota_limit : person.quota_limit || 0;
            const diariaIsVol = vol
                ? Boolean(vol.is_diaria_volunteer)
                : Boolean(person.is_diaria_volunteer);
            const diariaQuota = vol ? vol.diaria_quota_limit : person.diaria_quota_limit || 0;

            const assignedVehicle =
                vehicles.find(
                    (v) =>
                        v.is_active !== false &&
                        Array.isArray(v.assigned_driver_ids) &&
                        v.assigned_driver_ids.includes(person.id)
                ) || null;

            return okJson({
                month_iso,
                policial: {
                    id: person.id,
                    rank: person.rank,
                    war_name: person.war_name,
                    full_name: person.full_name,
                    matricula: person.id_number,
                    phone: person.phone,
                    is_external: Boolean(person.is_external),
                    origin_ome: person.origin_ome || (person.is_external ? 'EXTERNA' : '9ª CIPM'),
                    current_status: person.current_status,
                    is_driver: Boolean(person.is_driver),
                    cnh_category: person.cnh_category,
                    cnh_validity: person.cnh_validity,
                    viatura_titular: assignedVehicle
                        ? {
                              id: assignedVehicle.id,
                              prefix: assignedVehicle.prefix,
                              model: assignedVehicle.model,
                              plate: assignedVehicle.plate,
                              vehicle_type: assignedVehicle.vehicle_type,
                              status: assignedVehicle.status,
                          }
                        : null,
                },
                p1_situacao: {
                    status_obs: person.status_obs || null,
                    restricao_peculio: evaluateStatusObsRestriction(person.status_obs),
                    ferias_no_mes: onVacation,
                    afastamentos_no_mes: personAbsences,
                    funcoes_na_ordinaria: parsedRoster.personnelAssignments[person.id] || [],
                    dias_escala_ordinaria: ordinaryDays,
                },
                cotas: {
                    pjes: {
                        voluntario: pjesIsVol,
                        cota_solicitada: pjesQuota,
                        escaladas: myPjes.length,
                        saldo: pjesIsVol ? Math.max(0, pjesQuota - myPjes.length) : 0,
                    },
                    diarias_ops: {
                        voluntario: diariaIsVol,
                        cota_solicitada: diariaQuota,
                        escaladas: myDiarias.length,
                        saldo: diariaIsVol ? Math.max(0, diariaQuota - myDiarias.length) : 0,
                    },
                },
                escalas_pjes: myPjes,
                escalas_diarias: myDiarias,
                bloqueios_e_permutas: myBlocks,
            });
        }
    );

    server.registerTool(
        'consultar_escala_dia',
        {
            title: 'Consultar Escala de um Dia',
            description:
                'Mostra todos os policiais escalados em uma data (YYYY-MM-DD): PJES, Diárias/OPS, Escala Ordinária e Permutas/Bloqueios, além do preenchimento vs meta por modalidade e alerta de falta de motorista.',
            inputSchema: {
                date_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD')
                    .describe('Data no formato YYYY-MM-DD (ex.: 2026-12-15)'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ date_iso }) => {
            if (!isValidDateIso(date_iso)) {
                return errResult(`Data inválida: "${date_iso}". Use YYYY-MM-DD válido.`);
            }

            const monthIso = date_iso.slice(0, 7);
            const day = Number(date_iso.slice(8, 10));

            const [
                allPersonnel,
                shiftTypes,
                diariaTypes,
                pjesSchedules,
                diariaSchedules,
                blocks,
                roster,
            ] = await Promise.all([
                store.getAllPersonnel(true),
                store.getShiftTypes(),
                store.getDiariaTypes(),
                store.getSchedulesByMonth(monthIso),
                store.getDiariaSchedulesByMonth(monthIso),
                store.getScheduleBlocksByMonth(monthIso),
                store.getRosterByMonth(monthIso),
            ]);

            const personMap = new Map(allPersonnel.map((p) => [p.id, p]));
            const formatPerson = (pid: string) => {
                const p = personMap.get(pid);
                if (!p) return { id: pid, label: pid, is_driver: false, is_external: false };
                return {
                    id: p.id,
                    rank: p.rank,
                    war_name: p.war_name,
                    matricula: p.id_number,
                    is_driver: Boolean(p.is_driver),
                    cnh_category: p.cnh_category,
                    is_external: Boolean(p.is_external),
                    origin_ome: p.origin_ome || null,
                };
            };

            const dayPjes = pjesSchedules.filter((s) => s.date_iso === date_iso);
            const dayDiarias = diariaSchedules.filter((d) => d.date_iso === date_iso);
            const dayBlocks = blocks.filter((b) => b.date_iso === date_iso);

            const pjesPorModalidade = shiftTypes.map((st) => {
                const assigned = dayPjes
                    .filter((s) => s.shift_code.toUpperCase() === st.abbreviation.toUpperCase())
                    .map((s) => formatPerson(s.personnel))
                    .sort((a, b) => getRankWeight(a.rank || '') - getRankWeight(b.rank || ''));
                const meta = st.personnel_count || 1;
                const reqDriver = normalizeDriverRequirement(st.requires_driver);
                const driversCount = assigned.filter((a) => a.is_driver).length;
                return {
                    id: st.id,
                    abbreviation: st.abbreviation,
                    name: st.name,
                    horario: `${st.start_time}-${st.end_time}`,
                    meta_efetivo: meta,
                    escalados_count: assigned.length,
                    vagas_abertas: Math.max(0, meta - assigned.length),
                    requires_driver: reqDriver,
                    motoristas_na_equipe: driversCount,
                    alerta_motorista:
                        (reqDriver === 1 && assigned.length > 0 && driversCount === 0) ||
                        (reqDriver === 2 && driversCount < assigned.length),
                    escalados: assigned,
                };
            });

            const diariasPorModalidade = diariaTypes.map((dt) => {
                const assigned = dayDiarias
                    .filter((d) => d.diaria_type === dt.id)
                    .map((d) => formatPerson(d.personnel))
                    .sort((a, b) => getRankWeight(a.rank || '') - getRankWeight(b.rank || ''));
                const meta = dt.personnel_count || 1;
                const reqDriver = normalizeDriverRequirement(dt.requires_driver);
                const driversCount = assigned.filter((a) => a.is_driver).length;
                return {
                    id: dt.id,
                    abbreviation: dt.abbreviation,
                    name: dt.name,
                    horario: `${dt.start_time || '00:00'}-${dt.end_time || '23:59'}`,
                    meta_efetivo: meta,
                    escalados_count: assigned.length,
                    vagas_abertas: Math.max(0, meta - assigned.length),
                    requires_driver: reqDriver,
                    motoristas_na_equipe: driversCount,
                    alerta_motorista:
                        (reqDriver === 1 && assigned.length > 0 && driversCount === 0) ||
                        (reqDriver === 2 && driversCount < assigned.length),
                    escalados: assigned,
                };
            });

            const parsedRoster = parseRosterForMonth(roster);
            const ordinariaNoDia: Array<{
                policial: ReturnType<typeof formatPerson>;
                services: Array<{ type: string; title: string; shift_time: string }>;
            }> = [];

            for (const [key, services] of Object.entries(parsedRoster.ordinaryEntriesByPersonDay)) {
                const lastDash = key.lastIndexOf('-');
                const pid = key.slice(0, lastDash);
                const dNum = Number(key.slice(lastDash + 1));
                if (dNum === day) {
                    ordinariaNoDia.push({
                        policial: formatPerson(pid),
                        services,
                    });
                }
            }

            return okJson({
                date_iso,
                pjes: pjesPorModalidade,
                diarias_ops: diariasPorModalidade,
                bloqueios_e_permutas: dayBlocks.map((b) => ({
                    policial: formatPerson(b.personnel_id),
                    reason: b.reason,
                    source: b.source,
                    note: b.note,
                })),
                ordinaria: ordinariaNoDia,
            });
        }
    );

    server.registerTool(
        'listar_modalidades_e_cotas',
        {
            title: 'Listar Modalidades e Cotas do Mês',
            description:
                'Lista todas as modalidades de PJES e Diárias/OPS configuradas e o ranking de voluntários no mês (YYYY-MM) com cotas solicitadas, realizadas e saldo disponível.',
            inputSchema: {
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM')
                    .describe('Mês de referência no formato YYYY-MM'),
                apenas_com_saldo: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Se true, retorna apenas voluntários com saldo > 0 em PJES ou Diárias'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ month_iso, apenas_com_saldo }) => {
            const [
                allPersonnel,
                shiftTypes,
                diariaTypes,
                pjesSchedules,
                diariaSchedules,
                volunteers,
            ] = await Promise.all([
                store.getAllPersonnel(true),
                store.getShiftTypes(),
                store.getDiariaTypes(),
                store.getSchedulesByMonth(month_iso),
                store.getDiariaSchedulesByMonth(month_iso),
                store.getVolunteersByMonth(month_iso),
            ]);

            const pjesCounts = new Map<string, number>();
            for (const s of pjesSchedules) {
                pjesCounts.set(s.personnel, (pjesCounts.get(s.personnel) || 0) + 1);
            }
            const diariaCounts = new Map<string, number>();
            for (const d of diariaSchedules) {
                diariaCounts.set(d.personnel, (diariaCounts.get(d.personnel) || 0) + 1);
            }
            const volMap = new Map(volunteers.map((v) => [v.personnel, v]));

            const listaVoluntarios = allPersonnel
                .map((p) => {
                    const v = volMap.get(p.id);
                    const pjesVol = v ? Boolean(v.is_volunteer) : Boolean(p.is_volunteer);
                    const pjesQuota = v ? v.quota_limit : p.quota_limit || 0;
                    const pjesUsed = pjesCounts.get(p.id) || 0;
                    const pjesSaldo = pjesVol ? Math.max(0, pjesQuota - pjesUsed) : 0;

                    const diariaVol = v
                        ? Boolean(v.is_diaria_volunteer)
                        : Boolean(p.is_diaria_volunteer);
                    const diariaQuota = v ? v.diaria_quota_limit : p.diaria_quota_limit || 0;
                    const diariaUsed = diariaCounts.get(p.id) || 0;
                    const diariaSaldo = diariaVol ? Math.max(0, diariaQuota - diariaUsed) : 0;

                    return {
                        personnel_id: p.id,
                        rank: p.rank,
                        war_name: p.war_name,
                        matricula: p.id_number,
                        is_external: Boolean(p.is_external),
                        origin_ome: p.origin_ome || null,
                        is_driver: Boolean(p.is_driver),
                        pjes: {
                            voluntario: pjesVol,
                            cota: pjesQuota,
                            escalado: pjesUsed,
                            saldo: pjesSaldo,
                        },
                        diarias_ops: {
                            voluntario: diariaVol,
                            cota: diariaQuota,
                            escalado: diariaUsed,
                            saldo: diariaSaldo,
                        },
                    };
                })
                .filter((item) => {
                    const hasAnyVol = item.pjes.voluntario || item.diarias_ops.voluntario;
                    if (!hasAnyVol) return false;
                    if (apenas_com_saldo) {
                        return item.pjes.saldo > 0 || item.diarias_ops.saldo > 0;
                    }
                    return true;
                });

            return okJson({
                month_iso,
                modalidades_pjes: shiftTypes,
                modalidades_diarias: diariaTypes,
                total_voluntarios: listaVoluntarios.length,
                voluntarios: listaVoluntarios,
            });
        }
    );

    server.registerTool(
        'consultar_frota_e_motoristas',
        {
            title: 'Consultar Frota e Motoristas (SS-TRANS)',
            description:
                'Lista viaturas da frota com seus motoristas titulares vinculados, status (disponível/em uso/manutenção/baixada) e alertas de CNH vencida ou incompatível com o tipo da viatura.',
            inputSchema: {
                filtro_status: z
                    .enum(['TODAS', 'DISPONIVEL', 'EM_USO', 'MANUTENCAO', 'BAIXADA'])
                    .optional()
                    .default('TODAS'),
                apenas_alertas: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Se true, retorna apenas viaturas ou motoristas com algum alerta de manutenção ou CNH'),
            },
            annotations: { readOnlyHint: true },
        },
        async ({ filtro_status, apenas_alertas }) => {
            const todayIso = new Date().toISOString().slice(0, 10);
            const [vehicles, allPersonnel] = await Promise.all([
                store.getVehicles(),
                store.getAllPersonnel(false),
            ]);
            const pMap = new Map(allPersonnel.map((p) => [p.id, p]));

            const viaturas = vehicles
                .filter((v) => filtro_status === 'TODAS' || v.status === filtro_status)
                .map((v) => {
                    const drivers = (v.assigned_driver_ids || [])
                        .map((id) => pMap.get(id))
                        .filter((p): p is NonNullable<typeof p> => Boolean(p))
                        .map((p) => {
                            const cat = String(p.cnh_category || '').toUpperCase();
                            const isMoto = v.vehicle_type === 'MOTOCICLETA';
                            const cnhCompat = isMoto
                                ? cat.includes('A')
                                : cat.includes('B') ||
                                  cat.includes('C') ||
                                  cat.includes('D') ||
                                  cat.includes('E');
                            const cnhExpired = isCnhExpiredOn(p.cnh_validity, todayIso);
                            return {
                                id: p.id,
                                rank: p.rank,
                                war_name: p.war_name,
                                matricula: p.id_number,
                                phone: p.phone,
                                cnh_number: p.cnh_number,
                                cnh_category: p.cnh_category,
                                cnh_validity: p.cnh_validity,
                                ccve_status: p.ccve_status || null,
                                ccve_validity: p.ccve_validity || null,
                                cnh_vencida: cnhExpired,
                                cnh_compativel_com_vt: cnhCompat,
                            };
                        });

                    const hasAlert =
                        v.status === 'MANUTENCAO' ||
                        drivers.some((d) => d.cnh_vencida || !d.cnh_compativel_com_vt);

                    return {
                        id: v.id,
                        prefix: v.prefix,
                        plate: v.plate,
                        model: v.model,
                        vehicle_type: v.vehicle_type || 'VIATURA',
                        status: v.status,
                        km: v.km,
                        sector: v.sector || null,
                        ownership: v.ownership || 'PROPRIA',
                        rental_company_name: v.rental_company_name || null,
                        maintenance_reason: v.maintenance_reason || null,
                        motoristas_titulares: drivers,
                        possui_alerta: hasAlert,
                    };
                })
                .filter((v) => !apenas_alertas || v.possui_alerta);

            const motoristasSemViatura = allPersonnel
                .filter(
                    (p) =>
                        Boolean(p.is_driver) &&
                        !vehicles.some((v) => (v.assigned_driver_ids || []).includes(p.id))
                )
                .map((p) => ({
                    id: p.id,
                    rank: p.rank,
                    war_name: p.war_name,
                    matricula: p.id_number,
                    cnh_category: p.cnh_category,
                    cnh_validity: p.cnh_validity,
                    cnh_vencida: isCnhExpiredOn(p.cnh_validity, todayIso),
                }));

            return okJson({
                total_viaturas: viaturas.length,
                viaturas,
                motoristas_ativos_sem_viatura: motoristasSemViatura,
            });
        }
    );
}
