import { useCallback, useEffect, useState } from 'react';
import {
    DEFAULT_GRADE_DISPLAY_CONFIG,
    DEFAULT_GRADE_GROUP_COLORS,
    GRADE_DISPLAY_EVENT,
    GRADE_DISPLAY_SETTINGS_KEY,
    GRADE_DISPLAY_STORAGE_KEY,
    GradeDisplayConfig,
    loadLocalGradeDisplayConfig,
    normalizeGradeDisplayConfig,
    saveLocalGradeDisplayConfig,
} from '../logic/gradeDisplayConfig';
import { settingsService } from '../services';

export function useGradeDisplayConfig() {
    const [config, setConfig] = useState<GradeDisplayConfig>(() => loadLocalGradeDisplayConfig());

    useEffect(() => {
        const handleCustomEvent = (event: Event) => {
            const custom = event as CustomEvent<GradeDisplayConfig>;
            if (custom.detail) {
                setConfig(normalizeGradeDisplayConfig(custom.detail));
            } else {
                setConfig(loadLocalGradeDisplayConfig());
            }
        };

        const handleStorage = (event: StorageEvent) => {
            if (event.key === GRADE_DISPLAY_STORAGE_KEY) {
                setConfig(loadLocalGradeDisplayConfig());
            }
        };

        window.addEventListener(GRADE_DISPLAY_EVENT, handleCustomEvent);
        window.addEventListener('storage', handleStorage);

        let cancelled = false;
        settingsService
            .getAll()
            .then((settings) => {
                if (cancelled) return;
                const remoteRaw = settings?.[GRADE_DISPLAY_SETTINGS_KEY];
                if (!remoteRaw) return;
                const remoteConfig = normalizeGradeDisplayConfig(remoteRaw);
                const localConfig = loadLocalGradeDisplayConfig();
                const remoteTime = remoteConfig.updatedAt ?? 0;
                const localTime = localConfig.updatedAt ?? 0;

                if (localConfig.updatedAt === undefined || remoteTime > localTime) {
                    const saved = saveLocalGradeDisplayConfig(remoteConfig);
                    setConfig(saved);
                }
            })
            .catch(() => {
                // Sem acesso remoto ou offline: mantém configuração local silenciosamente
            });

        return () => {
            cancelled = true;
            window.removeEventListener(GRADE_DISPLAY_EVENT, handleCustomEvent);
            window.removeEventListener('storage', handleStorage);
        };
    }, []);

    const updateConfig = useCallback(
        async (
            next: GradeDisplayConfig,
            persistToCloud = false
        ): Promise<{ syncedToCloud: boolean }> => {
            const stamped = saveLocalGradeDisplayConfig({
                ...next,
                updatedAt: Date.now(),
            });
            setConfig(stamped);

            if (!persistToCloud) {
                return { syncedToCloud: false };
            }

            try {
                await settingsService.save(GRADE_DISPLAY_SETTINGS_KEY, stamped);
                return { syncedToCloud: true };
            } catch {
                return { syncedToCloud: false };
            }
        },
        []
    );

    const resetConfig = useCallback(
        async (persistToCloud = false): Promise<{ syncedToCloud: boolean }> => {
            return updateConfig(
                {
                    ...DEFAULT_GRADE_DISPLAY_CONFIG,
                    groupColors: { ...DEFAULT_GRADE_GROUP_COLORS },
                },
                persistToCloud
            );
        },
        [updateConfig]
    );

    return { config, updateConfig, resetConfig };
}
