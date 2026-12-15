/**
 * Utilitário central de persistência local (localStorage) para o modo Web.
 * Quando o Firebase (Firestore) for conectado, basta substituir as implementações
 * de cada serviço em `src/services/` pelas chamadas do SDK do Firebase.
 */

export const STORAGE_KEYS = {
    PERSONNEL: 'pmpe_web_personnel',
    EXTERNAL_PERSONNEL: 'adm_pmpe_external_personnel',
    SHIFT_TYPES: 'pmpe_web_shift_types',
    SCHEDULES: 'pmpe_web_schedules',
    PJES_VOLUNTEERS: 'pmpe_web_pjes_volunteers',
    DIARIA_TYPES: 'pmpe_web_diaria_types',
    DIARIA_SCHEDULES: 'pmpe_web_diaria_schedules',
    SCHEDULE_BLOCKS: 'pmpe_web_schedule_blocks',
    PERMUTA_CAMPAIGNS: 'pmpe_web_permuta_campaigns',
    PERMUTA_SUBMISSIONS: 'pmpe_web_permuta_submissions',
    P1_VACATIONS: 'pmpe_web_p1_vacations',
    P1_ABSENCES: 'pmpe_web_p1_absences',
    P1_SERVICE_BLOCKS: 'pmpe_web_p1_service_blocks',
    P1_ROSTER_LINES: 'pmpe_web_p1_roster_lines',
    P1_ROSTER_ASSIGNMENTS: 'pmpe_web_p1_roster_assignments',
    P1_BOLETINS: 'pmpe_web_p1_boletins',
    P1_BOLETIN_SECTIONS: 'pmpe_web_p1_boletin_sections',
    VEHICLES: 'pmpe_web_vehicles',
    RENTAL_COMPANIES: 'pmpe_web_rental_companies',
    VEHICLE_LOGS: 'pmpe_web_vehicle_logs',
    MAINTENANCE_NOTES: 'pmpe_web_maintenance_notes',
    ROBOT_SETTINGS: 'pmpe_web_robot_settings',
    AUDIT_LOGS: 'pmpe_web_audit_logs',
    USERS: 'pmpe_web_users',
    MCP_TOKENS: 'pmpe_web_mcp_tokens',
} as const;

export const generateId = (prefix = 'rec'): string =>
    `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

let seeded = false;

export function ensureInitialSeed(): void {
    if (seeded || typeof window === 'undefined') return;
    seeded = true;

    try {
        if (localStorage.getItem(STORAGE_KEYS.SHIFT_TYPES) === null) {
            const defaultShiftTypes = [
                {
                    id: 'st_default_mp',
                    name: 'MINISTÉRIO PÚBLICO',
                    abbreviation: 'MP',
                    start_time: '07:00',
                    end_time: '19:00',
                    color: '#4ec9b0',
                    personnel_count: 1,
                    requires_driver: 0,
                    days_mask: '1,2,3,4,5',
                    specific_days: '',
                    custom_quota_limit: 0,
                },
                {
                    id: 'st_default_rur',
                    name: 'RURAL',
                    abbreviation: 'RUR',
                    start_time: '07:00',
                    end_time: '19:00',
                    color: '#4ec9b0',
                    personnel_count: 1,
                    requires_driver: 0,
                    days_mask: '0,1,2,3,4,5,6',
                    specific_days: '',
                    custom_quota_limit: 0,
                },
                {
                    id: 'st_default_ops',
                    name: 'OPERACIONAL',
                    abbreviation: 'OPS',
                    start_time: '07:00',
                    end_time: '19:00',
                    color: '#4ec9b0',
                    personnel_count: 1,
                    requires_driver: 0,
                    days_mask: '0,1,2,3,4,5,6',
                    specific_days: '',
                    custom_quota_limit: 0,
                },
            ];
            localStorage.setItem(STORAGE_KEYS.SHIFT_TYPES, JSON.stringify(defaultShiftTypes));
        }

        if (localStorage.getItem(STORAGE_KEYS.ROBOT_SETTINGS) === null) {
            localStorage.setItem(
                STORAGE_KEYS.ROBOT_SETTINGS,
                JSON.stringify({ pjes_quota_value: JSON.stringify(200) })
            );
        }

        if (localStorage.getItem(STORAGE_KEYS.USERS) === null) {
            localStorage.setItem(
                STORAGE_KEYS.USERS,
                JSON.stringify([
                    {
                        id: 'web_master',
                        name: 'Administrador Local',
                        email: 'admin@pmpe.local',
                        username: 'admin',
                        is_master: true,
                        module_p1: true,
                        module_pjes: true,
                        module_sstran: true,
                        created: new Date().toISOString(),
                    },
                ])
            );
        }
    } catch (err) {
        console.error('Erro ao inicializar dados locais:', err);
    }
}

export function readStore<T>(key: string, fallback: T): T {
    ensureInitialSeed();
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) as T;
    } catch (err) {
        console.error(`Erro ao ler chave ${key}:`, err);
        return fallback;
    }
}

export function writeStore<T>(key: string, data: T): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (err) {
        console.error(`Erro ao salvar chave ${key}:`, err);
        throw err;
    }
}

export function recordAuditLog(
    collectionName: string,
    recordId: string,
    action: 'create' | 'update' | 'delete',
    oldData: any,
    newData: any
): void {
    if (typeof window === 'undefined') return;
    try {
        let adminName = 'Sistema Local';
        let adminId = 'web_master';
        const sessionRaw = localStorage.getItem('pmpe_web_session');
        if (sessionRaw && sessionRaw !== 'null') {
            const session = JSON.parse(sessionRaw);
            adminName = session?.name || session?.email || adminName;
            adminId = session?.id || adminId;
        }

        const logs = readStore<any[]>(STORAGE_KEYS.AUDIT_LOGS, []);
        logs.unshift({
            id: generateId('aud'),
            collection_name: collectionName,
            record_id: String(recordId),
            action,
            old_data: oldData ?? null,
            new_data: newData ?? null,
            admin_id: adminId,
            expand: { admin_id: { name: adminName } },
            created: new Date().toISOString(),
        });
        writeStore(STORAGE_KEYS.AUDIT_LOGS, logs.slice(0, 200));
    } catch (err) {
        console.error('Erro ao gravar log de auditoria:', err);
    }
}

export function exportFullSnapshot(): string {
    ensureInitialSeed();
    const collections: Record<string, unknown> = {};
    Object.entries(STORAGE_KEYS).forEach(([name, storageKey]) => {
        const raw = localStorage.getItem(storageKey);
        collections[name] = raw ? JSON.parse(raw) : null;
    });
    return JSON.stringify(
        {
            version: '1.0',
            exportedAt: new Date().toISOString(),
            collections,
        },
        null,
        2
    );
}

export function importFullSnapshot(jsonText: string): void {
    const parsed = JSON.parse(jsonText);
    const collections = parsed?.collections;
    if (!collections || typeof collections !== 'object') {
        throw new Error('Arquivo de backup inválido.');
    }

    Object.entries(STORAGE_KEYS).forEach(([name, storageKey]) => {
        if (name in collections && collections[name] !== null) {
            localStorage.setItem(storageKey, JSON.stringify(collections[name]));
        }
    });
}
