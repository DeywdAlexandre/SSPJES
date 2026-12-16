export interface BackupEnv {
    BACKUP_BUCKET: R2Bucket;
    FIREBASE_SERVICE_ACCOUNT_JSON: string;
    PRIMARY_MASTER_EMAIL: string;
    FIREBASE_PROJECT_ID: string;
    ALLOWED_ORIGINS?: string;
}

export interface BackupRunSummary {
    ok: true;
    trigger: 'cron' | 'manual';
    createdAt: string;
    dateTag: string;
    dailyKey: string;
    monthlyKey: string | null;
    totalDocuments: number;
    counts: Record<string, number>;
    uncompressedBytes: number;
    compressedBytes: number;
    sha256: string;
    prunedKeys: string[];
}

export interface BackupListItem {
    key: string;
    kind: 'daily' | 'monthly';
    dateLabel: string;
    sizeBytes: number;
    uploadedAt: string;
    trigger?: string;
    totalDocuments?: number;
    uncompressedBytes?: number;
    sha256?: string;
}

export interface BackupManifest {
    updatedAt: string;
    schedule: string;
    retention: {
        daily: number;
        monthly: number;
    };
    lastBackup: BackupRunSummary | null;
}

export interface FirestoreExportResult {
    jsonText: string;
    exportedAt: string;
    totalDocuments: number;
    counts: Record<string, number>;
}
