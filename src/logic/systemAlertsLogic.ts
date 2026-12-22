import type { CloudBackupManifest } from '../services/cloudBackupService';
import type {
    DiariaType,
    P1Absence,
    P1Vacation,
    Person,
    ScheduleBlock,
    ScheduleMap,
    ShiftType,
    TabType,
} from '../types';
import type { MaintenanceRecord, Vehicle } from '../types/fleet';
import { checkShiftConflict } from './conflictService';
import { getCcveStatus, getCnhStatus } from './driverLogic';
import { getDaysStopped, getOilChangeStatus } from './fleetLogic';
import { getExpectedQuota, getShiftWeight } from './quotaService';
import { evaluateStatusObsRestriction } from './statusObsRules';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory = 'drivers' | 'fleet' | 'pjes' | 'backup';

export interface SystemAlertItem {
    id: string;
    category: AlertCategory;
    severity: AlertSeverity;
    title: string;
    description: string;
    badge?: string;
    meta?: string;
    targetTab: TabType;
    targetTitle: string;
}

export interface BackupHealthSummary {
    status: 'healthy' | 'warning' | 'critical' | 'unavailable';
    label: string;
    detail: string;
    lastBackupIso?: string;
    hoursSince?: number;
    totalDocuments?: number;
}

export interface VolunteerMonthlyRecord {
    personnel: string | number;
    is_volunteer?: number | boolean;
    quota_limit?: number;
    is_diaria_volunteer?: number | boolean;
    diaria_quota_limit?: number;
}

export interface BuildPjesAlertsParams {
    personnel: Person[];
    schedules: ScheduleMap;
    diarias: Record<string, string>;
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    volunteers: VolunteerMonthlyRecord[] | null;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    scheduleBlocks: Record<string, ScheduleBlock>;
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string;
    allowOfficeConflict?: boolean;
}

function formatPersonLabel(person?: Person | null, fallbackId?: string): string {
    if (!person) return `Policial (${fallbackId || 'ID desconhecido'})`;
    const base = `${person.rank || ''} ${person.war_name || person.full_name || ''}`.trim();
    const ome = person.is_external && person.origin_ome ? ` (${person.origin_ome})` : '';
    return `${base}${ome}` || `Policial (${fallbackId || person.id})`;
}

function parsePersonDayKey(key: string): { personId: string; day: number } | null {
    const lastDash = key.lastIndexOf('-');
    if (lastDash <= 0) return null;
    const personId = key.slice(0, lastDash);
    const day = Number(key.slice(lastDash + 1));
    if (!personId || !Number.isInteger(day) || day < 1 || day > 31) return null;
    return { personId, day };
}

export function buildDriverAlerts(personnel: Person[]): SystemAlertItem[] {
    const alerts: SystemAlertItem[] = [];

    for (const p of personnel) {
        const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
        if (!isDriver || p.is_active === false) continue;

        const name = formatPersonLabel(p, p.id);
        const cnh = getCnhStatus(p.cnh_validity);
        if (cnh.level === 'VENCIDA' || cnh.level === 'ATENCAO') {
            alerts.push({
                id: `driver-cnh-${p.id}`,
                category: 'drivers',
                severity: cnh.level === 'VENCIDA' ? 'critical' : 'warning',
                title: `CNH ${cnh.level === 'VENCIDA' ? 'vencida' : 'a vencer'} — ${name}`,
                description: `${cnh.label} (${cnh.detail}).`,
                badge: cnh.level === 'VENCIDA' ? 'CNH Vencida' : 'CNH Vencendo',
                meta: [
                    p.id_number ? `Mat. ${p.id_number}` : null,
                    p.cnh_category ? `Cat. ${p.cnh_category}` : null,
                ]
                    .filter(Boolean)
                    .join(' • '),
                targetTab: 'drivers',
                targetTitle: 'Motoristas',
            });
        }

        const ccve = getCcveStatus(p.ccve_status, p.ccve_validity);
        if (ccve.level === 'VENCIDA' || ccve.level === 'ATENCAO') {
            alerts.push({
                id: `driver-ccve-${p.id}`,
                category: 'drivers',
                severity: ccve.level === 'VENCIDA' ? 'critical' : 'warning',
                title: `CCVE ${ccve.level === 'VENCIDA' ? 'vencido' : 'a vencer'} — ${name}`,
                description: `${ccve.label} (${ccve.detail}).`,
                badge: ccve.level === 'VENCIDA' ? 'CCVE Vencido' : 'CCVE Vencendo',
                meta: p.id_number ? `Mat. ${p.id_number}` : undefined,
                targetTab: 'drivers',
                targetTitle: 'Motoristas',
            });
        }
    }

    return alerts;
}

export function buildFleetAlerts(
    vehicles: Vehicle[],
    maintenanceRecords: MaintenanceRecord[]
): SystemAlertItem[] {
    const alerts: SystemAlertItem[] = [];
    const openByVehicle = new Map<string, MaintenanceRecord[]>();

    for (const rec of maintenanceRecords) {
        if (rec.status !== 'ABERTA') continue;
        const list = openByVehicle.get(rec.vehicle_id) || [];
        list.push(rec);
        openByVehicle.set(rec.vehicle_id, list);
    }

    for (const v of vehicles) {
        if (v.is_active === false || v.status === 'BAIXADA') continue;

        const openOrders = openByVehicle.get(v.id) || [];
        const modelSuffix = v.model ? ` (${v.model})` : '';

        if (v.status === 'MANUTENCAO') {
            const daysStopped = getDaysStopped(v.maintenance_since);
            const reasonText = v.maintenance_reason?.trim() || 'Motivo não informado';
            const daysText =
                daysStopped !== null
                    ? `Parada há ${daysStopped} dia${daysStopped === 1 ? '' : 's'}`
                    : null;
            const osText =
                openOrders.length > 0
                    ? `${openOrders.length} OS em aberto`
                    : null;

            alerts.push({
                id: `fleet-maint-${v.id}`,
                category: 'fleet',
                severity: 'critical',
                title: `Viatura ${v.prefix} em manutenção${modelSuffix}`,
                description: [reasonText, daysText, osText].filter(Boolean).join(' • '),
                badge: 'Manutenção',
                meta: v.plate ? `Placa ${v.plate}` : undefined,
                targetTab: 'fleet',
                targetTitle: 'Frota',
            });
        } else if (openOrders.length > 0) {
            const hasLock = openOrders.some((o) => Boolean(o.locks_vehicle));
            const latest = openOrders[0];
            alerts.push({
                id: `fleet-open-os-${v.id}`,
                category: 'fleet',
                severity: hasLock ? 'critical' : 'warning',
                title: `${openOrders.length} manutenção(ões) pendente(s) — ${v.prefix}${modelSuffix}`,
                description: [
                    latest.description || 'Ordem de serviço em aberto',
                    latest.workshop ? `Oficina: ${latest.workshop}` : null,
                    latest.os_number ? `OS ${latest.os_number}` : null,
                ]
                    .filter(Boolean)
                    .join(' • '),
                badge: hasLock ? 'OS Bloqueante' : 'OS Aberta',
                meta: v.plate ? `Placa ${v.plate}` : undefined,
                targetTab: 'fleet',
                targetTitle: 'Frota',
            });
        }

        const oil = getOilChangeStatus(v);
        if (oil.level === 'VENCIDA' || oil.level === 'ATENCAO') {
            alerts.push({
                id: `fleet-oil-${v.id}`,
                category: 'fleet',
                severity: oil.level === 'VENCIDA' ? 'critical' : 'warning',
                title: `Troca de óleo ${oil.level === 'VENCIDA' ? 'vencida' : 'próxima'} — ${v.prefix}${modelSuffix}`,
                description: oil.summary,
                badge: oil.level === 'VENCIDA' ? 'Óleo Vencido' : 'Óleo Próximo',
                meta: `Hodômetro atual: ${(Number(v.km) || 0).toLocaleString('pt-BR')} km`,
                targetTab: 'fleet',
                targetTitle: 'Frota',
            });
        }
    }

    return alerts;
}

export function buildPjesAndDiariaAlerts({
    personnel,
    schedules,
    diarias,
    shiftTypes,
    diariaTypes,
    volunteers,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    scheduleBlocks,
    vacations,
    absences,
    currentMonth,
    allowOfficeConflict,
}: BuildPjesAlertsParams): SystemAlertItem[] {
    const alerts: SystemAlertItem[] = [];
    const [year, month] = currentMonth.split('-').map(Number);
    if (!year || !month) return alerts;

    const personById = new Map(personnel.map((p) => [String(p.id), p]));

    const shiftByAbbrev = new Map<string, ShiftType>();
    for (const st of shiftTypes) {
        shiftByAbbrev.set(st.abbreviation, st);
        shiftByAbbrev.set(st.abbreviation.trim().toUpperCase(), st);
    }

    const diariaById = new Map<string, DiariaType>();
    for (const dt of diariaTypes) {
        diariaById.set(dt.id, dt);
    }

    const checkPersonDayImpediment = (person: Person | undefined, day: number): string | null => {
        if (!person) return null;

        const hasVacation = vacations.some(
            (v) => String(v.personnel_id) === String(person.id) && v.year === year && v.month === month
        );
        if (hasVacation) {
            return 'Policial em férias no mês';
        }

        const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
        const activeAbsence = absences.find((a) => {
            if (String(a.personnel_id) !== String(person.id)) return false;
            const start = String(a.start_date || '').slice(0, 10);
            const end = a.end_date ? String(a.end_date).slice(0, 10) : null;
            return start <= dateIso && (!end || end >= dateIso);
        });
        if (activeAbsence) {
            return `Afastamento vigente (${activeAbsence.type})`;
        }

        const obsRestriction = evaluateStatusObsRestriction(person.status_obs);
        if (obsRestriction) {
            return obsRestriction.reason;
        }

        return null;
    };

    const usedPjesByPerson = new Map<string, number>();
    const usedDiariaByPerson = new Map<string, number>();
    const countByShiftAbbrev = new Map<string, number>();
    const countByDiariaId = new Map<string, number>();
    const pjesDiariaConflictPairs = new Set<string>();

    // 1. Verificar lançamentos PJES (conflitos, impedimentos e consumo de cotas)
    for (const [key, rawCode] of Object.entries(schedules)) {
        const cleanCode = String(rawCode || '').trim();
        if (!cleanCode) continue;

        const parsed = parsePersonDayKey(key);
        if (!parsed) continue;
        const { personId, day } = parsed;

        const st = shiftByAbbrev.get(cleanCode) || shiftByAbbrev.get(cleanCode.toUpperCase());
        const weight = st ? getShiftWeight(st) : 1;
        usedPjesByPerson.set(personId, (usedPjesByPerson.get(personId) || 0) + weight);

        if (st) {
            countByShiftAbbrev.set(st.abbreviation, (countByShiftAbbrev.get(st.abbreviation) || 0) + 1);
        }

        const person = personById.get(personId);
        const personLabel = formatPersonLabel(person, personId);
        const dayStr = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;

        const reasons: string[] = [];
        if (st) {
            const tempSchedules = { ...schedules };
            delete tempSchedules[key];
            const conflict = checkShiftConflict(
                personId,
                day,
                st.start_time,
                st.end_time,
                tempSchedules,
                diarias,
                shiftTypes,
                diariaTypes,
                ordinaryOperationalDays,
                ordinaryOfficeServices,
                scheduleBlocks,
                { allowOfficeConflict }
            );
            if (conflict.hasConflict) {
                reasons.push(conflict.reason);
                if (conflict.reason.startsWith('Conflito com Diária:')) {
                    pjesDiariaConflictPairs.add(`${personId}-${day}`);
                }
            }
        }

        const impediment = checkPersonDayImpediment(person, day);
        if (impediment) {
            reasons.push(impediment);
        }

        if (reasons.length > 0) {
            alerts.push({
                id: `pjes-conflict-${personId}-${day}`,
                category: 'pjes',
                severity: 'critical',
                title: `Conflito PJES (${cleanCode}) em ${dayStr} — ${personLabel}`,
                description: reasons.join(' • '),
                badge: 'Conflito PJES',
                meta: person?.id_number ? `Mat. ${person.id_number}` : undefined,
                targetTab: 'pjes-grade',
                targetTitle: 'Grade PJES',
            });
        }
    }

    // 2. Verificar lançamentos de Diárias / OPS
    for (const [key, rawTypeId] of Object.entries(diarias)) {
        const typeId = String(rawTypeId || '').trim();
        if (!typeId) continue;

        const parsed = parsePersonDayKey(key);
        if (!parsed) continue;
        const { personId, day } = parsed;

        const dt = diariaById.get(typeId);
        const weight = dt ? getShiftWeight(dt) : 1;
        usedDiariaByPerson.set(personId, (usedDiariaByPerson.get(personId) || 0) + weight);

        if (dt) {
            countByDiariaId.set(dt.id, (countByDiariaId.get(dt.id) || 0) + 1);
        }

        const person = personById.get(personId);
        const personLabel = formatPersonLabel(person, personId);
        const dayStr = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
        const label = dt ? dt.abbreviation || dt.name : typeId;

        const reasons: string[] = [];
        if (dt) {
            const tempDiarias = { ...diarias };
            delete tempDiarias[key];
            const conflict = checkShiftConflict(
                personId,
                day,
                dt.start_time || '00:00',
                dt.end_time || '23:59',
                schedules,
                tempDiarias,
                shiftTypes,
                diariaTypes,
                ordinaryOperationalDays,
                ordinaryOfficeServices,
                scheduleBlocks,
                { allowOfficeConflict }
            );
            if (conflict.hasConflict) {
                const isDuplicatePair =
                    conflict.reason.startsWith('Conflito com outro PJES:') &&
                    pjesDiariaConflictPairs.has(`${personId}-${day}`);
                if (!isDuplicatePair) {
                    reasons.push(conflict.reason);
                }
            }
        }

        const impediment = checkPersonDayImpediment(person, day);
        if (impediment) {
            reasons.push(impediment);
        }

        if (reasons.length > 0) {
            alerts.push({
                id: `diaria-conflict-${personId}-${day}`,
                category: 'pjes',
                severity: 'critical',
                title: `Conflito Diária (${label}) em ${dayStr} — ${personLabel}`,
                description: reasons.join(' • '),
                badge: 'Conflito Diária',
                meta: person?.id_number ? `Mat. ${person.id_number}` : undefined,
                targetTab: 'pjes-grade',
                targetTitle: 'Grade PJES',
            });
        }
    }

    // 3. Cotas individuais excedidas (somente quando lista de voluntários do mês foi carregada)
    if (volunteers !== null) {
        const volMap = new Map(volunteers.map((v) => [String(v.personnel), v]));

        for (const [personId, used] of usedPjesByPerson.entries()) {
            const person = personById.get(personId);
            const vol = volMap.get(personId);
            const isVolunteer = vol ? Boolean(vol.is_volunteer) : Boolean(person?.is_volunteer);
            const limit = vol ? Number(vol.quota_limit) || 0 : Number(person?.quota_limit) || 0;

            if (!isVolunteer && used > 0) {
                alerts.push({
                    id: `quota-pjes-nonvol-${personId}`,
                    category: 'pjes',
                    severity: 'critical',
                    title: `Escalado em PJES sem voluntariado ativo — ${formatPersonLabel(person, personId)}`,
                    description: `Possui ${used} cota(s) PJES lançada(s), mas não está marcado como voluntário neste mês.`,
                    badge: 'Sem Voluntariado',
                    targetTab: 'pjes-volunteers',
                    targetTitle: 'Voluntários (Aptidão)',
                });
            } else if (used > limit) {
                const excess = used - limit;
                alerts.push({
                    id: `quota-pjes-exceeded-${personId}`,
                    category: 'pjes',
                    severity: excess >= 2 ? 'critical' : 'warning',
                    title: `Cota PJES excedida (+${excess}) — ${formatPersonLabel(person, personId)}`,
                    description: `Escalado em ${used} cota(s) PJES, acima do limite declarado de ${limit}.`,
                    badge: 'Cota Excedida',
                    targetTab: 'pjes-volunteers',
                    targetTitle: 'Voluntários (Aptidão)',
                });
            }
        }

        for (const [personId, used] of usedDiariaByPerson.entries()) {
            const person = personById.get(personId);
            const vol = volMap.get(personId);
            const isVolunteer = vol
                ? Boolean(vol.is_diaria_volunteer)
                : Boolean(person?.is_diaria_volunteer);
            const limit = vol
                ? Number(vol.diaria_quota_limit) || 0
                : Number(person?.diaria_quota_limit) || 0;

            if (!isVolunteer && used > 0) {
                alerts.push({
                    id: `quota-diaria-nonvol-${personId}`,
                    category: 'pjes',
                    severity: 'critical',
                    title: `Escalado em OPS/Diária sem voluntariado — ${formatPersonLabel(person, personId)}`,
                    description: `Possui ${used} diária(s) lançada(s), mas não está habilitado para OPS neste mês.`,
                    badge: 'Sem Voluntariado OPS',
                    targetTab: 'pjes-volunteers',
                    targetTitle: 'Voluntários (Aptidão)',
                });
            } else if (used > limit) {
                const excess = used - limit;
                alerts.push({
                    id: `quota-diaria-exceeded-${personId}`,
                    category: 'pjes',
                    severity: excess >= 2 ? 'critical' : 'warning',
                    title: `Cota OPS/Diária excedida (+${excess}) — ${formatPersonLabel(person, personId)}`,
                    description: `Escalado em ${used} diária(s), acima do limite declarado de ${limit}.`,
                    badge: 'Cota OPS Excedida',
                    targetTab: 'pjes-volunteers',
                    targetTitle: 'Voluntários (Aptidão)',
                });
            }
        }
    }

    // 4. Metas mensais por modalidade excedidas
    for (const st of shiftTypes) {
        const scheduledCount = countByShiftAbbrev.get(st.abbreviation) || 0;
        if (scheduledCount === 0) continue;
        const effectiveCotas = scheduledCount * getShiftWeight(st);
        const target = getExpectedQuota(st, year, month);
        if (target > 0 && effectiveCotas > target) {
            const diff = effectiveCotas - target;
            alerts.push({
                id: `modality-pjes-exceeded-${st.id}`,
                category: 'pjes',
                severity: 'warning',
                title: `Meta mensal PJES excedida (+${diff}) — ${st.name}`,
                description: `Efetivado ${effectiveCotas} cota(s) contra meta planejada de ${target}.`,
                badge: 'Meta Excedida',
                meta: `Sigla ${st.abbreviation}`,
                targetTab: 'pjes-compliance',
                targetTitle: 'Conferência de Cotas',
            });
        }
    }

    for (const dt of diariaTypes) {
        const scheduledCount = countByDiariaId.get(dt.id) || 0;
        if (scheduledCount === 0) continue;
        const effectiveCotas = scheduledCount * getShiftWeight(dt);
        const target = getExpectedQuota(dt, year, month);
        if (target > 0 && effectiveCotas > target) {
            const diff = effectiveCotas - target;
            alerts.push({
                id: `modality-diaria-exceeded-${dt.id}`,
                category: 'pjes',
                severity: 'warning',
                title: `Meta mensal de Diárias excedida (+${diff}) — ${dt.name}`,
                description: `Efetivado ${effectiveCotas} diária(s) contra meta planejada de ${target}.`,
                badge: 'Meta OPS Excedida',
                meta: `Sigla ${dt.abbreviation}`,
                targetTab: 'pjes-compliance',
                targetTitle: 'Conferência de Cotas',
            });
        }
    }

    return alerts;
}

export function evaluateBackupHealth(
    manifest: CloudBackupManifest | null,
    error: string | null,
    referenceDate: Date = new Date()
): { summary: BackupHealthSummary; alerts: SystemAlertItem[] } {
    if (error) {
        return {
            summary: {
                status: 'critical',
                label: 'Falha na verificação',
                detail: error,
            },
            alerts: [
                {
                    id: 'backup-r2-error',
                    category: 'backup',
                    severity: 'critical',
                    title: 'Falha ao verificar Backup Cloudflare R2',
                    description: error,
                    badge: 'Backup R2',
                    targetTab: 'settings',
                    targetTitle: 'Configurações',
                },
            ],
        };
    }

    if (!manifest?.lastBackup?.createdAt) {
        return {
            summary: {
                status: 'critical',
                label: 'Sem registros',
                detail: 'Nenhum snapshot automático encontrado no Cloudflare R2.',
            },
            alerts: [
                {
                    id: 'backup-r2-missing',
                    category: 'backup',
                    severity: 'critical',
                    title: 'Nenhum backup automático registrado no R2',
                    description: 'Não foi encontrado nenhum snapshot recente no bucket backups-9cipm.',
                    badge: 'Backup Ausente',
                    targetTab: 'settings',
                    targetTitle: 'Configurações',
                },
            ],
        };
    }

    const lastDate = new Date(manifest.lastBackup.createdAt);
    const hoursSince = Math.max(0, (referenceDate.getTime() - lastDate.getTime()) / 3600000);
    const roundedHours = Math.round(hoursSince);
    const totalDocs = manifest.lastBackup.totalDocuments;
    const formattedTime = Number.isNaN(lastDate.getTime())
        ? manifest.lastBackup.createdAt
        : lastDate.toLocaleString('pt-BR');

    if (hoursSince > 36) {
        return {
            summary: {
                status: 'critical',
                label: `Atrasado (${roundedHours}h)`,
                detail: `Último snapshot em ${formattedTime} • ${totalDocs} documentos.`,
                lastBackupIso: manifest.lastBackup.createdAt,
                hoursSince,
                totalDocuments: totalDocs,
            },
            alerts: [
                {
                    id: 'backup-r2-overdue',
                    category: 'backup',
                    severity: 'critical',
                    title: 'Backup automático atrasado',
                    description: `O último backup na Cloudflare R2 foi realizado há ${roundedHours} horas (${formattedTime}).`,
                    badge: 'Backup Atrasado',
                    meta: `${totalDocs} documentos no último snapshot`,
                    targetTab: 'settings',
                    targetTitle: 'Configurações',
                },
            ],
        };
    }

    if (hoursSince > 26) {
        return {
            summary: {
                status: 'warning',
                label: `Atenção (${roundedHours}h)`,
                detail: `Último snapshot em ${formattedTime} • ${totalDocs} documentos.`,
                lastBackupIso: manifest.lastBackup.createdAt,
                hoursSince,
                totalDocuments: totalDocs,
            },
            alerts: [
                {
                    id: 'backup-r2-warning',
                    category: 'backup',
                    severity: 'warning',
                    title: 'Backup automático próximo de atrasar',
                    description: `O último backup na Cloudflare R2 ocorreu há ${roundedHours} horas (${formattedTime}).`,
                    badge: 'Atenção R2',
                    meta: `${totalDocs} documentos no último snapshot`,
                    targetTab: 'settings',
                    targetTitle: 'Configurações',
                },
            ],
        };
    }

    return {
        summary: {
            status: 'healthy',
            label: 'Em dia',
            detail: `Último snapshot em ${formattedTime} (${roundedHours}h atrás) • ${totalDocs} documentos.`,
            lastBackupIso: manifest.lastBackup.createdAt,
            hoursSince,
            totalDocuments: totalDocs,
        },
        alerts: [],
    };
}

const SEVERITY_WEIGHT: Record<AlertSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
};

const CATEGORY_WEIGHT: Record<AlertCategory, number> = {
    backup: 0,
    pjes: 1,
    drivers: 2,
    fleet: 3,
};

export function sortSystemAlerts(alerts: SystemAlertItem[]): SystemAlertItem[] {
    return [...alerts].sort((a, b) => {
        const sevDiff = SEVERITY_WEIGHT[a.severity] - SEVERITY_WEIGHT[b.severity];
        if (sevDiff !== 0) return sevDiff;
        const catDiff = CATEGORY_WEIGHT[a.category] - CATEGORY_WEIGHT[b.category];
        if (catDiff !== 0) return catDiff;
        return a.title.localeCompare(b.title, 'pt-BR');
    });
}
