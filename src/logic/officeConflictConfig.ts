export interface OfficeConflictConfig {
    allowOfficeConflict: boolean;
    updatedAt?: number;
}

export const OFFICE_CONFLICT_STORAGE_KEY = 'pmpe_allow_office_schedule_conflict';
export const OFFICE_CONFLICT_SETTINGS_KEY = 'allow_office_schedule_conflict';
export const OFFICE_CONFLICT_EVENT = 'pmpe:office-conflict-config-changed';

export const DEFAULT_OFFICE_CONFLICT_CONFIG: OfficeConflictConfig = {
    allowOfficeConflict: false,
};

export function normalizeOfficeConflictConfig(raw: unknown): OfficeConflictConfig {
    if (typeof raw === 'boolean') {
        return { allowOfficeConflict: raw };
    }
    if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        return {
            allowOfficeConflict: Boolean(obj.allowOfficeConflict),
            updatedAt:
                typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
                    ? obj.updatedAt
                    : undefined,
        };
    }
    return { ...DEFAULT_OFFICE_CONFLICT_CONFIG };
}

export function loadLocalOfficeConflictConfig(): OfficeConflictConfig {
    try {
        const raw = localStorage.getItem(OFFICE_CONFLICT_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_OFFICE_CONFLICT_CONFIG };
        return normalizeOfficeConflictConfig(JSON.parse(raw));
    } catch {
        return { ...DEFAULT_OFFICE_CONFLICT_CONFIG };
    }
}

export function saveLocalOfficeConflictConfig(next: OfficeConflictConfig): OfficeConflictConfig {
    const normalized = normalizeOfficeConflictConfig(next);
    try {
        localStorage.setItem(OFFICE_CONFLICT_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
        // Ignora falhas de gravação no localStorage (ex.: modo privado restrito)
    }
    try {
        window.dispatchEvent(
            new CustomEvent<OfficeConflictConfig>(OFFICE_CONFLICT_EVENT, {
                detail: normalized,
            })
        );
    } catch {
        // Ignora em ambientes sem CustomEvent/window
    }
    return normalized;
}

/**
 * Resolve o estado efetivo da autorização de choque com Expediente,
 * comparando o carimbo remoto (settings) com o local.
 */
export function resolveAllowOfficeConflict(settings?: Record<string, any> | null): boolean {
    const localConfig = loadLocalOfficeConflictConfig();
    const remoteRaw = settings?.[OFFICE_CONFLICT_SETTINGS_KEY];
    if (remoteRaw === undefined || remoteRaw === null) {
        return localConfig.allowOfficeConflict;
    }

    const remoteConfig = normalizeOfficeConflictConfig(remoteRaw);
    const remoteTime = remoteConfig.updatedAt ?? 0;
    const localTime = localConfig.updatedAt ?? 0;

    if (localConfig.updatedAt === undefined || remoteTime > localTime) {
        return remoteConfig.allowOfficeConflict;
    }
    return localConfig.allowOfficeConflict;
}
