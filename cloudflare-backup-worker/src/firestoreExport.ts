import { FirestoreExportResult } from './types';

export type FirestoreRestValue =
    | { nullValue: null }
    | { booleanValue: boolean }
    | { integerValue: string }
    | { doubleValue: number }
    | { timestampValue: string }
    | { stringValue: string }
    | { bytesValue: string }
    | { referenceValue: string }
    | { geoPointValue: { latitude: number; longitude: number } }
    | { arrayValue: { values?: FirestoreRestValue[] } }
    | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export interface FirestoreRestDocument {
    name: string;
    fields?: Record<string, FirestoreRestValue>;
    createTime?: string;
    updateTime?: string;
}

export function decodeFirestoreValue(val: FirestoreRestValue | undefined): unknown {
    if (!val || typeof val !== 'object') return null;
    if ('nullValue' in val) return null;
    if ('booleanValue' in val) return Boolean(val.booleanValue);
    if ('integerValue' in val) {
        const n = Number(val.integerValue);
        return Number.isSafeInteger(n) ? n : val.integerValue;
    }
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('timestampValue' in val) return String(val.timestampValue);
    if ('stringValue' in val) return String(val.stringValue);
    if ('bytesValue' in val) return String(val.bytesValue);
    if ('referenceValue' in val) return String(val.referenceValue);
    if ('geoPointValue' in val) return val.geoPointValue;
    if ('arrayValue' in val) {
        const vals = val.arrayValue?.values || [];
        return vals.map((item) => decodeFirestoreValue(item));
    }
    if ('mapValue' in val) {
        const fields = val.mapValue?.fields || {};
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(fields)) {
            out[k] = decodeFirestoreValue(v);
        }
        return out;
    }
    return null;
}

export function decodeFirestoreDocument(doc: FirestoreRestDocument): Record<string, unknown> {
    const id = doc.name.split('/').pop() || '';
    const out: Record<string, unknown> = { id };
    const fields = doc.fields || {};
    for (const [key, val] of Object.entries(fields)) {
        out[key] = decodeFirestoreValue(val);
    }
    return out;
}

async function fetchCollectionDocs(
    projectId: string,
    accessToken: string,
    collectionPath: string
): Promise<Array<Record<string, unknown>>> {
    const docs: Array<Record<string, unknown>> = [];
    let pageToken: string | undefined;

    do {
        const url = new URL(
            `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
                projectId
            )}/databases/(default)/documents/${collectionPath}`
        );
        url.searchParams.set('pageSize', '300');
        if (pageToken) {
            url.searchParams.set('pageToken', pageToken);
        }

        const resp = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) {
            const errBody = await resp.text();
            throw new Error(
                `Erro ao ler coleção "${collectionPath}" (${resp.status}): ${errBody}`
            );
        }

        const data = (await resp.json()) as {
            documents?: FirestoreRestDocument[];
            nextPageToken?: string;
        };

        if (Array.isArray(data.documents)) {
            for (const rawDoc of data.documents) {
                docs.push(decodeFirestoreDocument(rawDoc));
            }
        }
        pageToken = data.nextPageToken || undefined;
    } while (pageToken);

    return docs;
}

async function mapInBatches<T, R>(
    items: T[],
    concurrency: number,
    fn: (item: T) => Promise<R>
): Promise<R[]> {
    const results: R[] = [];
    for (let i = 0; i < items.length; i += concurrency) {
        const chunk = items.slice(i, i + concurrency);
        const batchOut = await Promise.all(chunk.map(fn));
        results.push(...batchOut);
    }
    return results;
}

export async function exportAllFirestoreCollections(
    projectId: string,
    accessToken: string
): Promise<FirestoreExportResult> {
    const [
        personnel,
        external_personnel,
        shift_types,
        schedules,
        pjes_volunteers,
        diaria_types,
        diaria_schedules,
        schedule_blocks,
        p1_vacations,
        p1_absences,
        p1_rosters,
        rawBoletins,
        rawCampaigns,
        vehicles,
        rental_companies,
        vehicle_logs,
        maintenance_notes,
        rawSettings,
        users,
        user_invites,
    ] = await Promise.all([
        fetchCollectionDocs(projectId, accessToken, 'personnel'),
        fetchCollectionDocs(projectId, accessToken, 'external_personnel'),
        fetchCollectionDocs(projectId, accessToken, 'shift_types'),
        fetchCollectionDocs(projectId, accessToken, 'schedules'),
        fetchCollectionDocs(projectId, accessToken, 'pjes_volunteers'),
        fetchCollectionDocs(projectId, accessToken, 'diaria_types'),
        fetchCollectionDocs(projectId, accessToken, 'diaria_schedules'),
        fetchCollectionDocs(projectId, accessToken, 'schedule_blocks'),
        fetchCollectionDocs(projectId, accessToken, 'p1_vacations'),
        fetchCollectionDocs(projectId, accessToken, 'p1_absences'),
        fetchCollectionDocs(projectId, accessToken, 'p1_rosters'),
        fetchCollectionDocs(projectId, accessToken, 'p1_boletins'),
        fetchCollectionDocs(projectId, accessToken, 'permuta_campaigns'),
        fetchCollectionDocs(projectId, accessToken, 'vehicles'),
        fetchCollectionDocs(projectId, accessToken, 'rental_companies'),
        fetchCollectionDocs(projectId, accessToken, 'vehicle_logs'),
        fetchCollectionDocs(projectId, accessToken, 'maintenance_notes'),
        fetchCollectionDocs(projectId, accessToken, 'robot_settings'),
        fetchCollectionDocs(projectId, accessToken, 'users'),
        fetchCollectionDocs(projectId, accessToken, 'user_invites'),
    ]);

    const p1_boletins = await mapInBatches(rawBoletins, 10, async (b) => {
        const sections = await fetchCollectionDocs(
            projectId,
            accessToken,
            `p1_boletins/${String(b.id)}/sections`
        );
        return { ...b, sections };
    });

    const permuta_campaigns = await mapInBatches(rawCampaigns, 10, async (c) => {
        const submissions = await fetchCollectionDocs(
            projectId,
            accessToken,
            `permuta_campaigns/${String(c.id)}/submissions`
        );
        return { ...c, submissions };
    });

    const robot_settings: Record<string, unknown> = {};
    for (const row of rawSettings) {
        if (row.id) {
            robot_settings[String(row.id)] = row.value;
        }
    }

    const exportedAt = new Date().toISOString();
    const collections = {
        personnel,
        external_personnel,
        shift_types,
        schedules,
        pjes_volunteers,
        diaria_types,
        diaria_schedules,
        schedule_blocks,
        p1_vacations,
        p1_absences,
        p1_rosters,
        p1_boletins,
        permuta_campaigns,
        vehicles,
        rental_companies,
        vehicle_logs,
        maintenance_notes,
        robot_settings,
        users,
        user_invites,
    };

    const counts: Record<string, number> = {
        personnel: personnel.length,
        external_personnel: external_personnel.length,
        shift_types: shift_types.length,
        schedules: schedules.length,
        pjes_volunteers: pjes_volunteers.length,
        diaria_types: diaria_types.length,
        diaria_schedules: diaria_schedules.length,
        schedule_blocks: schedule_blocks.length,
        p1_vacations: p1_vacations.length,
        p1_absences: p1_absences.length,
        p1_rosters: p1_rosters.length,
        p1_boletins: p1_boletins.length,
        permuta_campaigns: permuta_campaigns.length,
        vehicles: vehicles.length,
        rental_companies: rental_companies.length,
        vehicle_logs: vehicle_logs.length,
        maintenance_notes: maintenance_notes.length,
        robot_settings: Object.keys(robot_settings).length,
        users: users.length,
        user_invites: user_invites.length,
    };

    const totalDocuments = Object.values(counts).reduce((acc, n) => acc + n, 0);

    const jsonText = JSON.stringify(
        {
            version: '2.1',
            source: 'firestore-cloudflare-r2',
            projectId,
            exportedAt,
            counts,
            collections,
        },
        null,
        2
    );

    return {
        jsonText,
        exportedAt,
        totalDocuments,
        counts,
    };
}
