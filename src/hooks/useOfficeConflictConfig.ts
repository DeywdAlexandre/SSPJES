import { useCallback, useEffect, useState } from 'react';
import {
    OFFICE_CONFLICT_EVENT,
    OFFICE_CONFLICT_SETTINGS_KEY,
    OFFICE_CONFLICT_STORAGE_KEY,
    OfficeConflictConfig,
    loadLocalOfficeConflictConfig,
    normalizeOfficeConflictConfig,
    saveLocalOfficeConflictConfig,
} from '../logic/officeConflictConfig';
import { settingsService } from '../services';

export function useOfficeConflictConfig() {
    const [config, setConfig] = useState<OfficeConflictConfig>(() =>
        loadLocalOfficeConflictConfig()
    );

    useEffect(() => {
        const handleCustomEvent = (event: Event) => {
            const custom = event as CustomEvent<OfficeConflictConfig>;
            if (custom.detail) {
                setConfig(normalizeOfficeConflictConfig(custom.detail));
            } else {
                setConfig(loadLocalOfficeConflictConfig());
            }
        };

        const handleStorage = (event: StorageEvent) => {
            if (event.key === OFFICE_CONFLICT_STORAGE_KEY) {
                setConfig(loadLocalOfficeConflictConfig());
            }
        };

        window.addEventListener(OFFICE_CONFLICT_EVENT, handleCustomEvent);
        window.addEventListener('storage', handleStorage);

        let cancelled = false;
        settingsService
            .getAll()
            .then((settings) => {
                if (cancelled) return;
                const remoteRaw = settings?.[OFFICE_CONFLICT_SETTINGS_KEY];
                if (remoteRaw === undefined || remoteRaw === null) return;
                const remoteConfig = normalizeOfficeConflictConfig(remoteRaw);
                const localConfig = loadLocalOfficeConflictConfig();
                const remoteTime = remoteConfig.updatedAt ?? 0;
                const localTime = localConfig.updatedAt ?? 0;

                if (localConfig.updatedAt === undefined || remoteTime > localTime) {
                    const saved = saveLocalOfficeConflictConfig(remoteConfig);
                    setConfig(saved);
                }
            })
            .catch(() => {
                // Sem acesso remoto ou offline: mantém configuração local silenciosamente
            });

        return () => {
            cancelled = true;
            window.removeEventListener(OFFICE_CONFLICT_EVENT, handleCustomEvent);
            window.removeEventListener('storage', handleStorage);
        };
    }, []);

    const setAllowOfficeConflict = useCallback(
        async (
            enabled: boolean,
            persistToCloud = true
        ): Promise<{ syncedToCloud: boolean }> => {
            const stamped = saveLocalOfficeConflictConfig({
                allowOfficeConflict: enabled,
                updatedAt: Date.now(),
            });
            setConfig(stamped);

            if (!persistToCloud) {
                return { syncedToCloud: false };
            }

            try {
                await settingsService.save(OFFICE_CONFLICT_SETTINGS_KEY, stamped);
                return { syncedToCloud: true };
            } catch {
                return { syncedToCloud: false };
            }
        },
        []
    );

    return {
        config,
        allowOfficeConflict: config.allowOfficeConflict,
        setAllowOfficeConflict,
    };
}
